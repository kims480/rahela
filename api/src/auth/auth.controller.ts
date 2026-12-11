import { BadRequestException, Body, Controller, Get, Post, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { IsBoolean, IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { CompanyType, Role } from '@prisma/client';
import { AuditService } from '../common/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { MessagingService } from '../notifications/messaging.service';
import { SettingsService } from '../settings/settings.service';
import { createHash, randomInt } from 'crypto';
import { AuthUser, CurrentUser, Public } from '../common/auth';
import { PrismaService } from '../common/prisma.service';

class PhoneDto {
  @Matches(/^\+968\d{8}$/, { message: 'phone must be an Omani number like +96891234567' })
  phone: string;
}
class RequestOtpDto extends PhoneDto {
  @IsOptional() @IsIn(['login', 'register']) purpose?: 'login' | 'register';
}
class VerifyOtpDto extends PhoneDto {
  @IsString() code: string;
}
class RegisterDto extends VerifyOtpDto {
  @IsIn(['SHIPPER', 'CARRIER']) type: CompanyType;
  @IsString() @MinLength(2) @MaxLength(80) name: string;
  @IsString() @MinLength(2) @MaxLength(120) companyName: string;
  @IsOptional() @IsString() @MaxLength(30) crNumber?: string;
  @IsString() @MaxLength(60) city: string;
}

class MessagingPrefDto {
  @IsBoolean() enabled: boolean;
}

const hash = (s: string) => createHash('sha256').update(s).digest('hex');
const DEV_CODE = '123456';

@Controller('auth')
export class AuthController {
  constructor(private prisma: PrismaService, private jwt: JwtService, private audit: AuditService, private notify: NotificationsService, private messaging: MessagingService, private settings: SettingsService) {}

  /** Demo codes (123456), switchable by admins under Settings. */
  private async devMode() {
    return (await this.settings.get('OTP_DEV_MODE')) === 'true';
  }

  @Public()
  @Post('otp/request')
  async request(@Body() dto: RequestOtpDto) {
    const user = await this.prisma.user.findUnique({ where: { phone: dto.phone } });
    // Do not reveal whether the number is registered.
    const allowed = dto.purpose === 'register' ? !user : !!user?.active;
    const dev = await this.devMode();
    if (allowed) {
      const code = dev ? DEV_CODE : String(randomInt(100000, 999999));
      await this.prisma.otpCode.create({
        data: { phone: dto.phone, codeHash: hash(code), expiresAt: new Date(Date.now() + 5 * 60_000) },
      });
      if (!dev) {
        const ok = await this.messaging.otp(dto.phone, code, user?.language);
        if (!ok) throw new BadRequestException('Could not send the code. Please try again shortly.');
      }
    }
    return { sent: true, devHint: dev ? `Use code ${DEV_CODE}` : undefined };
  }

  private async checkOtp(dto: VerifyOtpDto) {
    const otp = await this.prisma.otpCode.findFirst({
      where: { phone: dto.phone, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
    });
    if (!otp || otp.attempts >= 5) throw new UnauthorizedException('Code expired, request a new one');
    if (otp.codeHash !== hash(dto.code)) {
      await this.prisma.otpCode.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
      throw new UnauthorizedException('Wrong code');
    }
    await this.prisma.otpCode.deleteMany({ where: { phone: dto.phone } });
  }

  private session(user: { id: string; role: Role; companyId: string | null; name: string }) {
    const payload: AuthUser = { sub: user.id, role: user.role, companyId: user.companyId, name: user.name };
    return this.jwt.sign(payload);
  }

  @Public()
  @Post('otp/verify')
  async verify(@Body() dto: VerifyOtpDto) {
    await this.checkOtp(dto);
    const user = await this.prisma.user.findUnique({ where: { phone: dto.phone }, include: { company: true } });
    if (!user || !user.active) throw new BadRequestException('Account not found. Sign up first.');
    return { token: this.session(user), user };
  }

  /** Self sign-up for a business. Shippers can book at once; carriers wait for verification. */
  @Public()
  @Post('register')
  async register(@Body() dto: RegisterDto) {
    if (await this.prisma.user.findUnique({ where: { phone: dto.phone } })) throw new BadRequestException('This number already has an account. Sign in instead.');
    if (dto.crNumber && await this.prisma.company.findUnique({ where: { crNumber: dto.crNumber } })) {
      throw new BadRequestException('A company with this CR number is already registered. Ask its admin to add you.');
    }
    await this.checkOtp(dto);
    const isCarrier = dto.type === 'CARRIER';
    const company = await this.prisma.company.create({
      data: {
        type: dto.type, name: dto.companyName, crNumber: dto.crNumber || null, city: dto.city,
        status: isCarrier ? 'PENDING' : 'APPROVED',
        users: { create: { phone: dto.phone, name: dto.name, role: isCarrier ? Role.CARRIER_ADMIN : Role.SHIPPER } },
        ...(isCarrier ? { documents: { create: [{ kind: 'CR', number: dto.crNumber }, { kind: 'NAQL_CARD' }, { kind: 'INSURANCE' }] } } : {}),
      },
      include: { users: true },
    });
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: company.users[0].id }, include: { company: true } });
    await this.audit.log(user.id, 'register', 'Company', company.id, { type: dto.type });
    const staff = await this.prisma.user.findMany({ where: { role: { in: [Role.DISPATCHER, Role.ADMIN] } }, select: { id: true } });
    await this.notify.send(staff.map((x) => x.id), `New ${isCarrier ? 'carrier' : 'shipper'} sign-up`, `${company.name} · ${dto.city}`, isCarrier ? '/ops/carriers' : '/ops/shippers');
    return { token: this.session(user), user };
  }

  @Get('me')
  me(@CurrentUser() u: AuthUser) {
    return this.prisma.user.findUnique({ where: { id: u.sub }, include: { company: true } });
  }

  /** Opt in or out of WhatsApp/SMS shipment updates (sign-in codes are always sent). */
  @Post('me/messaging')
  setMessaging(@CurrentUser() u: AuthUser, @Body() dto: MessagingPrefDto) {
    return this.prisma.user.update({ where: { id: u.sub }, data: { messaging: dto.enabled }, select: { id: true, messaging: true } });
  }
}
