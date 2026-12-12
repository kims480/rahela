import { BadRequestException, Body, Controller, Get, HttpException, HttpStatus, Post, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { IsBoolean, IsEmail, IsIn, IsOptional, IsString, Matches, MaxLength, MinLength, ValidateIf } from 'class-validator';
import { asOmanPhone, hashPassword, PASSWORD_RULE, USERNAME_RULE, verifyPassword } from './password';
import { CompanyType, Role } from '@prisma/client';
import { CacheService } from '../common/cache.service';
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
  /** Tracked-link campaign (utm_campaign) the visitor arrived from. */
  @IsOptional() @IsString() @MaxLength(40) campaign?: string;
  /** Explicit opt-in to offers by WhatsApp. */
  @IsOptional() @IsBoolean() marketing?: boolean;
}

const PW_MSG = 'Password needs at least 8 characters, with a letter and a number';

class PasswordLoginDto {
  /** Username, email or mobile number. */
  @IsString() @MinLength(3) @MaxLength(120) login: string;
  @IsString() @MaxLength(128) password: string;
}
class CredentialsDto {
  @IsOptional() @ValidateIf((_, v) => v !== null) @Matches(USERNAME_RULE, { message: 'Username: 3 to 30 lower-case letters, numbers, dots, dashes or underscores' }) username?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsEmail({}, { message: 'Enter a valid email address' }) @MaxLength(120) email?: string | null;
  @IsOptional() @Matches(PASSWORD_RULE, { message: PW_MSG }) newPassword?: string;
  @IsOptional() @IsString() @MaxLength(128) currentPassword?: string;
}
class ResetPasswordDto extends VerifyOtpDto {
  @Matches(PASSWORD_RULE, { message: PW_MSG }) newPassword: string;
}

class MessagingPrefDto {
  @IsBoolean() enabled: boolean;
}

const hash = (s: string) => createHash('sha256').update(s).digest('hex');
const DEV_CODE = '123456';

@Controller('auth')
export class AuthController {
  constructor(private prisma: PrismaService, private jwt: JwtService, private audit: AuditService, private notify: NotificationsService, private messaging: MessagingService, private settings: SettingsService, private cache: CacheService) {}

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
    // Real codes cost money and can be abused: at most 5 per number per 15 minutes, across all API copies.
    if (!dev && (await this.cache.hit(`otp:${dto.phone}`, 900)) > 5) throw new HttpException('Too many codes requested. Try again in 15 minutes.', HttpStatus.TOO_MANY_REQUESTS);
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
    const campaign = dto.campaign ? await this.prisma.campaign.findUnique({ where: { slug: dto.campaign }, select: { id: true } }) : null;
    const company = await this.prisma.company.create({
      data: {
        type: dto.type, name: dto.companyName, crNumber: dto.crNumber || null, city: dto.city, campaignId: campaign?.id ?? null,
        status: isCarrier ? 'PENDING' : 'APPROVED',
        users: { create: { phone: dto.phone, name: dto.name, role: isCarrier ? Role.CARRIER_ADMIN : Role.SHIPPER, ...(dto.marketing ? { marketingOptIn: true, marketingOptInAt: new Date() } : {}) } },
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
  async me(@CurrentUser() u: AuthUser) {
    const user = await this.prisma.user.findUnique({ where: { id: u.sub }, include: { company: true, credential: { select: { updatedAt: true } } } });
    if (!user) return null;
    const { credential, ...rest } = user;
    return { ...rest, hasPassword: !!credential, passwordUpdatedAt: credential?.updatedAt ?? null };
  }

  /** Sign in with username, email or mobile number plus password (alternative to phone + code). */
  @Public()
  @Post('login')
  async login(@Body() dto: PasswordLoginDto) {
    const id = dto.login.trim().toLowerCase();
    const phone = asOmanPhone(id);
    const user = await this.prisma.user.findFirst({
      where: { OR: [{ username: id }, { email: id }, ...(phone ? [{ phone }] : [])] },
      include: { company: true, credential: true },
    });
    const fail = new UnauthorizedException('Wrong username or password');
    if (!user?.credential || !user.active) { await hashPassword(dto.password); throw fail; } // same timing either way
    const c = user.credential;
    if (c.lockedUntil && c.lockedUntil > new Date()) throw new UnauthorizedException('Too many attempts. Try again in 15 minutes or sign in with a code.');
    if (!(await verifyPassword(dto.password, c.passwordHash))) {
      const failed = c.failed + 1;
      await this.prisma.credential.update({ where: { userId: user.id }, data: failed >= 5 ? { failed: 0, lockedUntil: new Date(Date.now() + 15 * 60_000) } : { failed } });
      throw fail;
    }
    await this.prisma.credential.update({ where: { userId: user.id }, data: { failed: 0, lockedUntil: null } });
    const { credential, ...rest } = user;
    return { token: this.session(user), user: rest };
  }

  /** Set username, email and password for the signed-in user. Changing an existing password needs the current one. */
  @Post('me/credentials')
  async setCredentials(@CurrentUser() u: AuthUser, @Body() dto: CredentialsDto) {
    const cred = await this.prisma.credential.findUnique({ where: { userId: u.sub } });
    if (dto.newPassword && cred && !(dto.currentPassword && await verifyPassword(dto.currentPassword, cred.passwordHash))) {
      throw new BadRequestException('Current password is wrong');
    }
    const data: { username?: string | null; email?: string | null } = {};
    if (dto.username !== undefined) data.username = dto.username?.trim().toLowerCase() || null;
    if (dto.email !== undefined) data.email = dto.email?.trim().toLowerCase() || null;
    for (const k of ['username', 'email'] as const) {
      const v = data[k];
      if (v && await this.prisma.user.findFirst({ where: { [k]: v, NOT: { id: u.sub } } })) throw new BadRequestException(`This ${k} is already in use`);
    }
    await this.prisma.user.update({ where: { id: u.sub }, data });
    if (dto.newPassword) {
      const passwordHash = await hashPassword(dto.newPassword);
      await this.prisma.credential.upsert({ where: { userId: u.sub }, create: { userId: u.sub, passwordHash }, update: { passwordHash, failed: 0, lockedUntil: null } });
    }
    await this.audit.log(u.sub, 'credentials.updated', 'User', u.sub, { fields: [...Object.keys(data), ...(dto.newPassword ? ['password'] : [])] });
    return this.me(u);
  }

  /** Forgot password: prove the phone with a code, then set a new password. */
  @Public()
  @Post('password/reset')
  async resetPassword(@Body() dto: ResetPasswordDto) {
    await this.checkOtp(dto);
    const user = await this.prisma.user.findUnique({ where: { phone: dto.phone }, include: { company: true } });
    if (!user || !user.active) throw new BadRequestException('Account not found');
    const passwordHash = await hashPassword(dto.newPassword);
    await this.prisma.credential.upsert({ where: { userId: user.id }, create: { userId: user.id, passwordHash }, update: { passwordHash, failed: 0, lockedUntil: null } });
    await this.audit.log(user.id, 'password.reset', 'User', user.id, {});
    return { token: this.session(user), user };
  }

  /** Opt in or out of WhatsApp/SMS shipment updates (sign-in codes are always sent). */
  @Post('me/messaging')
  setMessaging(@CurrentUser() u: AuthUser, @Body() dto: MessagingPrefDto) {
    return this.prisma.user.update({ where: { id: u.sub }, data: { messaging: dto.enabled }, select: { id: true, messaging: true } });
  }

  /** Opt in or out of offers and news by WhatsApp (marketing). Off unless the user turns it on. */
  @Post('me/marketing')
  setMarketing(@CurrentUser() u: AuthUser, @Body() dto: MessagingPrefDto) {
    return this.prisma.user.update({ where: { id: u.sub }, data: { marketingOptIn: dto.enabled, marketingOptInAt: dto.enabled ? new Date() : null }, select: { id: true, marketingOptIn: true } });
  }
}
