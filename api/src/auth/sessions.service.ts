import { HttpException, HttpStatus, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@prisma/client';
import { createHash, randomBytes, randomUUID } from 'crypto';
import type { Request } from 'express';
import { AuditService } from '../common/audit.service';
import { AuthUser } from '../common/auth';
import { CacheService } from '../common/cache.service';
import { PrismaService } from '../common/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { hashRecovery, matchStep, newSecret, otpauthUrl, recoveryCodes } from './totp';

/** Access tokens are short; the refresh token (kept by the app) gets a new one silently. */
export const ACCESS_TTL = 15 * 60;
/** Apps from before 12 Dec 2026 cannot refresh: they get a 12-hour token instead of the old 30 days. */
export const LEGACY_TTL = 12 * 3600;
const STAFF: Role[] = [Role.ADMIN, Role.DISPATCHER];
/** How long a signed-in device stays signed in without use: staff 7 days, customers and drivers 30. */
const refreshDays = (role: Role) => (STAFF.includes(role) ? 7 : 30);
/** Two tabs refreshing at the same moment is not theft. */
const REUSE_GRACE_MS = 30_000;

type SessionUser = { id: string; role: Role; companyId: string | null; name: string; phone?: string; email?: string | null };
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

@Injectable()
export class SessionsService {
  constructor(private prisma: PrismaService, private jwt: JwtService, private audit: AuditService, private settings: SettingsService, private cache: CacheService) {}

  static canRefresh(req?: Request) {
    return String(req?.headers?.['x-session'] ?? '').toLowerCase() === 'refresh';
  }

  private device(req?: Request) {
    return { device: String(req?.headers?.['user-agent'] ?? '').slice(0, 160) || null, ip: req?.ip ?? null };
  }

  private access(user: SessionUser, sid: string, ttl: number, enroll = false) {
    // ims: issue time in ms, so "sign out everywhere" can tell tokens from the same second apart.
    const payload: AuthUser & { ims: number } = { sub: user.id, role: user.role, companyId: user.companyId, name: user.name, sid, ims: Date.now(), ...(enroll ? { enroll: true } : {}) };
    return this.jwt.sign(payload, { expiresIn: ttl });
  }

  private async newRefresh(user: SessionUser, family: string, req?: Request) {
    const token = `${randomUUID()}.${randomBytes(32).toString('base64url')}`;
    await this.prisma.refreshToken.create({
      data: { userId: user.id, family, tokenHash: sha(token), expiresAt: new Date(Date.now() + refreshDays(user.role) * 86400_000), ...this.device(req) },
    });
    return token;
  }

  /** Does this staff member need to add an authenticator before using the console? */
  private async mustEnroll(user: SessionUser) {
    if (!STAFF.includes(user.role)) return false;
    if ((await this.settings.get('STAFF_MFA')) !== 'required') return false;
    const f = await this.prisma.mfaFactor.findUnique({ where: { userId: user.id }, select: { enabledAt: true } });
    return !f?.enabledAt;
  }

  /** Full session after every first step has passed (and the second step, if needed). */
  async issue(user: SessionUser, req?: Request, how = 'sign-in') {
    const family = randomUUID();
    const enroll = await this.mustEnroll(user);
    const refresh = SessionsService.canRefresh(req);
    await this.audit.log(user.id, 'session.start', 'User', user.id, { how, ip: req?.ip ?? null, mfaSetupRequired: enroll || undefined });
    return {
      token: this.access(user, family, refresh ? ACCESS_TTL : LEGACY_TTL, enroll),
      ...(refresh ? { refreshToken: await this.newRefresh(user, family, req), expiresIn: ACCESS_TTL } : {}),
      ...(enroll ? { mfaSetupRequired: true } : {}),
    };
  }

  /**
   * First step passed. Staff with an authenticator get a 5-minute challenge instead of a session.
   * Returns the body for the sign-in response (the caller adds `user`).
   */
  async start(user: SessionUser, req?: Request, how = 'sign-in') {
    const f = await this.prisma.mfaFactor.findUnique({ where: { userId: user.id }, select: { enabledAt: true } });
    if (f?.enabledAt) {
      const mfaToken = this.jwt.sign({ sub: user.id, mfa: 'challenge', how }, { expiresIn: 300 });
      return { mfaRequired: true as const, mfaToken };
    }
    return this.issue(user, req, how);
  }

  /** Second step: a code from the authenticator app, or a one-time recovery code. */
  async completeMfa(mfaToken: string, code: string, req?: Request) {
    let claim: { sub: string; mfa: string; how?: string };
    try { claim = this.jwt.verify(mfaToken); } catch { throw new UnauthorizedException('The sign-in took too long. Start again.'); }
    if (claim.mfa !== 'challenge') throw new UnauthorizedException();
    if ((await this.cache.hit(`mfa:${claim.sub}`, 900)) > 8) throw new HttpException('Too many attempts. Try again in 15 minutes.', HttpStatus.TOO_MANY_REQUESTS);
    const user = await this.prisma.user.findUnique({ where: { id: claim.sub }, include: { company: true, mfa: true } });
    if (!user?.active || !user.mfa?.enabledAt || !user.mfa.secret) throw new UnauthorizedException();
    const ok = await this.checkCode(user.id, user.mfa, code);
    if (!ok) {
      await this.audit.log(user.id, 'mfa.failed', 'User', user.id, { ip: req?.ip ?? null });
      throw new UnauthorizedException('Wrong code');
    }
    const { mfa, ...rest } = user;
    return { ...(await this.issue(user, req, `${claim.how ?? 'sign-in'}+authenticator${ok === 'recovery' ? ' (recovery code)' : ''}`)), user: rest };
  }

  private async checkCode(userId: string, f: { secret: string | null; lastStep: number; recovery: string[] }, code: string): Promise<false | 'totp' | 'recovery'> {
    const step = f.secret ? matchStep(this.settings.unseal(f.secret), code) : null;
    if (step != null) {
      // Each code works once: only a later step than the last one used.
      const r = await this.prisma.mfaFactor.updateMany({ where: { userId, lastStep: { lt: step } }, data: { lastStep: step } });
      return r.count ? 'totp' : false;
    }
    const h = hashRecovery(code);
    if (f.recovery.includes(h)) {
      await this.prisma.mfaFactor.update({ where: { userId }, data: { recovery: f.recovery.filter((x) => x !== h) } });
      return 'recovery';
    }
    return false;
  }

  /** Rotate: the old refresh token is spent, a new one and a fresh access token come back. */
  async refresh(token: string, req?: Request) {
    const row = await this.prisma.refreshToken.findUnique({ where: { tokenHash: sha(token) }, include: { user: true } });
    const fail = new UnauthorizedException('Your session has ended. Please sign in again.');
    if (!row || row.revokedAt || row.expiresAt < new Date() || !row.user.active) throw fail;
    if (row.usedAt && Date.now() - row.usedAt.getTime() > REUSE_GRACE_MS) {
      // An old token came back: someone may have copied it. Sign that device out.
      await this.revokeFamily(row.family);
      await this.audit.log(row.userId, 'session.reuse-detected', 'User', row.userId, { ip: req?.ip ?? null });
      throw fail;
    }
    const claimed = await this.prisma.refreshToken.updateMany({ where: { id: row.id, revokedAt: null }, data: { usedAt: row.usedAt ?? new Date() } });
    if (!claimed.count) throw fail;
    const user = row.user;
    const enroll = await this.mustEnroll(user);
    return {
      token: this.access(user, row.family, ACCESS_TTL, enroll),
      refreshToken: await this.newRefresh(user, row.family, req),
      expiresIn: ACCESS_TTL,
      ...(enroll ? { mfaSetupRequired: true } : {}),
    };
  }

  async revokeFamily(family: string) {
    await this.prisma.refreshToken.updateMany({ where: { family, revokedAt: null }, data: { revokedAt: new Date() } });
    await this.cache.set(`rv:${family}`, 1, ACCESS_TTL + 60);
  }

  /** Sign out this device (by refresh token or by the current access token's session). */
  async logout(opts: { refreshToken?: string; sid?: string }) {
    let family = opts.sid;
    if (opts.refreshToken) family = (await this.prisma.refreshToken.findUnique({ where: { tokenHash: sha(opts.refreshToken) }, select: { family: true } }))?.family ?? family;
    if (family) await this.revokeFamily(family);
    return { ok: true };
  }

  /** Sign a user out everywhere (password change, deactivation, role change, "sign out other devices"). */
  async revokeUser(userId: string, keepFamily?: string) {
    const fams = await this.prisma.refreshToken.findMany({ where: { userId, revokedAt: null, ...(keepFamily ? { family: { not: keepFamily } } : {}) }, distinct: ['family'], select: { family: true } });
    for (const f of fams) await this.revokeFamily(f.family);
    if (!keepFamily) await this.cache.set(`rvu:${userId}`, Date.now(), ACCESS_TTL + 60);
    return fams.length;
  }

  async list(userId: string, currentSid?: string) {
    const rows = await this.prisma.refreshToken.findMany({ where: { userId, revokedAt: null, usedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: 'desc' } });
    const firsts = await this.prisma.refreshToken.groupBy({ by: ['family'], where: { family: { in: rows.map((r) => r.family) } }, _min: { createdAt: true } });
    const since = new Map(firsts.map((f) => [f.family, f._min.createdAt]));
    return rows.map((r) => ({ id: r.family, device: r.device, ip: r.ip, signedInAt: since.get(r.family), lastActiveAt: r.createdAt, current: r.family === currentSid }));
  }

  // ---- authenticator setup ----

  async mfaStatus(userId: string, role: Role) {
    const f = await this.prisma.mfaFactor.findUnique({ where: { userId } });
    return { enabled: !!f?.enabledAt, enabledAt: f?.enabledAt ?? null, recoveryLeft: f?.recovery.length ?? 0, required: STAFF.includes(role) && (await this.settings.get('STAFF_MFA')) === 'required', staff: STAFF.includes(role) };
  }

  async mfaSetup(u: AuthUser) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: u.sub } });
    const secret = newSecret();
    await this.prisma.mfaFactor.upsert({ where: { userId: u.sub }, create: { userId: u.sub, pendingSecret: this.settings.seal(secret) }, update: { pendingSecret: this.settings.seal(secret) } });
    return { secret, otpauth: otpauthUrl(secret, user.email || user.username || user.phone) };
  }

  async mfaEnable(u: AuthUser, code: string, req?: Request) {
    const f = await this.prisma.mfaFactor.findUnique({ where: { userId: u.sub } });
    if (!f?.pendingSecret) throw new UnauthorizedException('Start the setup again.');
    const secret = this.settings.unseal(f.pendingSecret);
    const step = matchStep(secret, code);
    if (step == null) throw new UnauthorizedException('That code did not match. Check the time on your phone and try the newest code.');
    const { codes, hashes } = recoveryCodes();
    await this.prisma.mfaFactor.update({ where: { userId: u.sub }, data: { secret: f.pendingSecret, pendingSecret: null, enabledAt: new Date(), lastStep: step, recovery: hashes } });
    await this.audit.log(u.sub, 'mfa.enabled', 'User', u.sub, {});
    // Replace the setup-only session with a normal one.
    if (u.sid) await this.revokeFamily(u.sid);
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: u.sub } });
    return { recoveryCodes: codes, ...(await this.issue(user, req, 'authenticator added')) };
  }

  async mfaDisable(u: AuthUser, code: string) {
    const f = await this.prisma.mfaFactor.findUnique({ where: { userId: u.sub } });
    if (!f?.enabledAt) return { enabled: false };
    if ((await this.mfaStatus(u.sub, u.role)).required) throw new UnauthorizedException('Two-step sign-in is required for your role. Ask an admin to reset it if you changed phones.');
    if (!(await this.checkCode(u.sub, f, code))) throw new UnauthorizedException('Wrong code');
    await this.prisma.mfaFactor.delete({ where: { userId: u.sub } });
    await this.audit.log(u.sub, 'mfa.disabled', 'User', u.sub, {});
    return { enabled: false };
  }

  /** Admin: a staff member lost their phone. They set it up again at next sign-in. */
  async mfaReset(adminId: string, userId: string) {
    await this.prisma.mfaFactor.deleteMany({ where: { userId } });
    const n = await this.revokeUser(userId);
    await this.audit.log(adminId, 'mfa.reset', 'User', userId, { signedOutDevices: n });
    return { ok: true };
  }
}
