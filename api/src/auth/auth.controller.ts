import { BadRequestException, Body, Controller, Delete, Get, HttpException, HttpStatus, Param, Post, Req, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { SessionsService } from './sessions.service';
import { AccountDeletionService } from './account-deletion.service';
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
import { AllowEnroll, AuthUser, CurrentUser, Public, Roles } from '../common/auth';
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

class RefreshDto {
  @IsString() @MaxLength(200) refreshToken: string;
}
class LogoutDto {
  @IsOptional() @IsString() @MaxLength(200) refreshToken?: string;
  /** Also sign out every other device. */
  @IsOptional() @IsBoolean() everywhere?: boolean;
}
class MfaCodeDto {
  @IsString() @MaxLength(20) code: string;
}
class MfaVerifyDto extends MfaCodeDto {
  @IsString() @MaxLength(1000) mfaToken: string;
}

class MessagingPrefDto {
  @IsBoolean() enabled: boolean;
}

const hash = (s: string) => createHash('sha256').update(s).digest('hex');
const DEV_CODE = '123456';

@Controller('auth')
export class AuthController {
  constructor(private prisma: PrismaService, private jwt: JwtService, private audit: AuditService, private notify: NotificationsService, private messaging: MessagingService, private settings: SettingsService, private cache: CacheService, private sessions: SessionsService, private deletion: AccountDeletionService) {}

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

  @Public()
  @Post('otp/verify')
  async verify(@Body() dto: VerifyOtpDto, @Req() req: Request) {
    await this.checkOtp(dto);
    const user = await this.prisma.user.findUnique({ where: { phone: dto.phone }, include: { company: true } });
    if (!user || !user.active) throw new BadRequestException('Account not found. Sign up first.');
    return { ...(await this.sessions.start(user, req, 'mobile code')), user };
  }

  /** Self sign-up for a business. Shippers can book at once; carriers wait for verification. */
  @Public()
  @Post('register')
  async register(@Body() dto: RegisterDto, @Req() req: Request) {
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
    return { ...(await this.sessions.issue(user, req, 'sign-up')), user };
  }

  @AllowEnroll()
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
  async login(@Body() dto: PasswordLoginDto, @Req() req: Request) {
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
    return { ...(await this.sessions.start(user, req, 'password')), user: rest };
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
    // A new password signs out every other device.
    if (dto.newPassword) await this.sessions.revokeUser(u.sub, u.sid);
    return this.me(u);
  }

  /** Forgot password: prove the phone with a code, then set a new password. */
  @Public()
  @Post('password/reset')
  async resetPassword(@Body() dto: ResetPasswordDto, @Req() req: Request) {
    await this.checkOtp(dto);
    const user = await this.prisma.user.findUnique({ where: { phone: dto.phone }, include: { company: true } });
    if (!user || !user.active) throw new BadRequestException('Account not found');
    const passwordHash = await hashPassword(dto.newPassword);
    await this.prisma.credential.upsert({ where: { userId: user.id }, create: { userId: user.id, passwordHash }, update: { passwordHash, failed: 0, lockedUntil: null } });
    await this.audit.log(user.id, 'password.reset', 'User', user.id, {});
    await this.sessions.revokeUser(user.id);
    return { ...(await this.sessions.start(user, req, 'password reset')), user };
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

  /** Erase the signed-in user's account and personal data. Cannot be undone. */
  @Delete('me')
  deleteMe(@CurrentUser() u: AuthUser) {
    return this.deletion.deleteMe(u);
  }

  // ---- sessions ----

  /** Swap a refresh token for a new pair (the old one stops working). */
  @Public()
  @Post('refresh')
  refresh(@Body() dto: RefreshDto, @Req() req: Request) {
    return this.sessions.refresh(dto.refreshToken, req);
  }

  @Public()
  @Post('logout')
  async logout(@Body() dto: LogoutDto, @Req() req: Request) {
    // The access token is optional here: an expired one must still be able to sign out.
    let u: AuthUser | null = null;
    const h = req.headers.authorization;
    if (h?.startsWith('Bearer ')) { try { u = this.jwt.verify<AuthUser>(h.slice(7), { ignoreExpiration: true }); } catch { /* ignore */ } }
    await this.sessions.logout({ refreshToken: dto.refreshToken, sid: u?.sid });
    if (dto.everywhere && u) await this.sessions.revokeUser(u.sub);
    if (u) await this.audit.log(u.sub, dto.everywhere ? 'session.end-all' : 'session.end', 'User', u.sub, {});
    return { ok: true };
  }

  /** Devices signed in to this account. */
  @AllowEnroll()
  @Get('sessions')
  listSessions(@CurrentUser() u: AuthUser) {
    return this.sessions.list(u.sub, u.sid);
  }

  @AllowEnroll()
  @Delete('sessions/:id')
  async endSession(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    const own = await this.prisma.refreshToken.findFirst({ where: { family: id, userId: u.sub }, select: { id: true } });
    if (own) await this.sessions.revokeFamily(id);
    await this.audit.log(u.sub, 'session.end', 'User', u.sub, { device: id });
    return { ok: true };
  }

  /** Sign out every other device, keep this one. */
  @AllowEnroll()
  @Post('sessions/others/end')
  async endOthers(@CurrentUser() u: AuthUser) {
    const n = await this.sessions.revokeUser(u.sub, u.sid);
    await this.audit.log(u.sub, 'session.end-others', 'User', u.sub, { devices: n });
    return { ended: n };
  }

  // ---- two-step sign-in (authenticator app) ----

  /** Second step of sign-in for accounts with an authenticator. */
  @Public()
  @Post('mfa/verify')
  mfaVerify(@Body() dto: MfaVerifyDto, @Req() req: Request) {
    return this.sessions.completeMfa(dto.mfaToken, dto.code, req);
  }

  @AllowEnroll()
  @Get('mfa')
  mfaStatus(@CurrentUser() u: AuthUser) {
    return this.sessions.mfaStatus(u.sub, u.role);
  }

  /** Start adding an authenticator: returns the secret and the otpauth:// link for the QR code. */
  @AllowEnroll()
  @Post('mfa/setup')
  mfaSetup(@CurrentUser() u: AuthUser) {
    return this.sessions.mfaSetup(u);
  }

  /** Confirm with the first code. Returns one-time recovery codes (shown once) and a fresh session. */
  @AllowEnroll()
  @Post('mfa/enable')
  mfaEnable(@CurrentUser() u: AuthUser, @Body() dto: MfaCodeDto, @Req() req: Request) {
    return this.sessions.mfaEnable(u, dto.code, req);
  }

  @Post('mfa/disable')
  mfaDisable(@CurrentUser() u: AuthUser, @Body() dto: MfaCodeDto) {
    return this.sessions.mfaDisable(u, dto.code);
  }

  /** Admin: remove a staff member's authenticator (lost phone) and sign them out everywhere. */
  @Roles(Role.ADMIN)
  @Post('mfa/reset/:userId')
  mfaReset(@CurrentUser() u: AuthUser, @Param('userId') userId: string) {
    return this.sessions.mfaReset(u.sub, userId);
  }
}
