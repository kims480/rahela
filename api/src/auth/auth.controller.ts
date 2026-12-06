import { BadRequestException, Body, Controller, Get, Post, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { IsString, Matches } from 'class-validator';
import { createHash, randomInt } from 'crypto';
import { AuthUser, CurrentUser, Public } from '../common/auth';
import { PrismaService } from '../common/prisma.service';

class RequestOtpDto {
  @Matches(/^\+968\d{8}$/, { message: 'phone must be an Omani number like +96891234567' })
  phone: string;
}
class VerifyOtpDto extends RequestOtpDto {
  @IsString() code: string;
}

const hash = (s: string) => createHash('sha256').update(s).digest('hex');
const DEV_CODE = '123456';

@Controller('auth')
export class AuthController {
  constructor(private prisma: PrismaService, private jwt: JwtService) {}

  private get devMode() {
    return process.env.OTP_DEV_MODE === 'true';
  }

  @Public()
  @Post('otp/request')
  async request(@Body() dto: RequestOtpDto) {
    const user = await this.prisma.user.findUnique({ where: { phone: dto.phone } });
    // Do not reveal whether the number is registered.
    if (user?.active) {
      const code = this.devMode ? DEV_CODE : String(randomInt(100000, 999999));
      await this.prisma.otpCode.create({
        data: { phone: dto.phone, codeHash: hash(code), expiresAt: new Date(Date.now() + 5 * 60_000) },
      });
      // TODO(production): send `code` through the licensed SMS / WhatsApp provider.
    }
    return { sent: true, devHint: this.devMode ? `Use code ${DEV_CODE}` : undefined };
  }

  @Public()
  @Post('otp/verify')
  async verify(@Body() dto: VerifyOtpDto) {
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
    const user = await this.prisma.user.findUnique({ where: { phone: dto.phone }, include: { company: true } });
    if (!user) throw new BadRequestException();
    const payload: AuthUser = { sub: user.id, role: user.role, companyId: user.companyId, name: user.name };
    return { token: this.jwt.sign(payload), user };
  }

  @Get('me')
  me(@CurrentUser() u: AuthUser) {
    return this.prisma.user.findUnique({ where: { id: u.sub }, include: { company: true } });
  }
}
