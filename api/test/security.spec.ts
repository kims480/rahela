import '../src/env';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';
import { createApp } from '../src/main';
import { PrismaService } from '../src/common/prisma.service';
import { AuditService } from '../src/common/audit.service';
import { SettingsService } from '../src/settings/settings.service';
import { hotp, stepAt } from '../src/auth/totp';
import { signFile, signLinks, plainLinks, verifyFile } from '../src/common/file-links';
import { uploadDir } from '../src/files/files.controller';

/** Security phase: refresh tokens, staff two-step sign-in, signed file links, audit chain, rate limits. */
describe('security (e2e)', () => {
  let app: INestApplication;
  let http: any;
  let prisma: PrismaService;
  const SHIPPER = '+96890009921';
  const STAFF = '+96890009922';

  const signIn = async (phone: string, refresh = true) => {
    await request(http).post('/api/v1/auth/otp/request').send({ phone });
    const r = request(http).post('/api/v1/auth/otp/verify');
    if (refresh) r.set('X-Session', 'refresh');
    return (await r.send({ phone, code: '123456' }).expect(201)).body;
  };
  const bearer = (t: string) => ({ Authorization: `Bearer ${t}` });

  beforeAll(async () => {
    app = await createApp();
    await app.init();
    http = app.getHttpServer();
    prisma = app.get(PrismaService);
    await prisma.user.deleteMany({ where: { phone: { in: [SHIPPER, STAFF] } } });
    await prisma.user.create({ data: { phone: SHIPPER, name: 'Sec Shipper', role: 'SHIPPER' } });
    await prisma.user.create({ data: { phone: STAFF, name: 'Sec Dispatcher', role: 'DISPATCHER' } });
  });
  afterAll(async () => {
    await app.get(SettingsService).save({ STAFF_MFA: 'optional' }, 'test').catch(() => undefined);
    await prisma.user.deleteMany({ where: { phone: { in: [SHIPPER, STAFF] } } });
    await app.close();
  });

  describe('sessions', () => {
    it('old apps get one long token, new apps a short token plus a refresh token', async () => {
      const legacy = await signIn(SHIPPER, false);
      expect(legacy.refreshToken).toBeUndefined();
      const r = await signIn(SHIPPER);
      expect(r.refreshToken).toBeTruthy();
      expect(r.expiresIn).toBe(900);
      const exp = JSON.parse(Buffer.from(r.token.split('.')[1], 'base64url').toString()).exp;
      expect(exp - Date.now() / 1000).toBeLessThanOrEqual(901);
    });

    it('rotates refresh tokens and signs the device out when an old one is replayed', async () => {
      const r = await signIn(SHIPPER);
      const a = (await request(http).post('/api/v1/auth/refresh').send({ refreshToken: r.refreshToken }).expect(201)).body;
      expect(a.refreshToken).not.toBe(r.refreshToken);
      await request(http).get('/api/v1/auth/me').set(bearer(a.token)).expect(200);
      // Pretend the first token was used long ago, then replay it: the whole device is signed out.
      await prisma.refreshToken.updateMany({ where: { usedAt: { not: null } }, data: { usedAt: new Date(Date.now() - 60_000) } });
      await request(http).post('/api/v1/auth/refresh').send({ refreshToken: r.refreshToken }).expect(401);
      await request(http).post('/api/v1/auth/refresh').send({ refreshToken: a.refreshToken }).expect(401);
      await request(http).get('/api/v1/auth/me').set(bearer(a.token)).expect(401);
    });

    it('sign-out ends the session at once, and lists devices', async () => {
      const r = await signIn(SHIPPER);
      const list = (await request(http).get('/api/v1/auth/sessions').set(bearer(r.token)).expect(200)).body;
      expect(list.some((s: any) => s.current)).toBe(true);
      await request(http).post('/api/v1/auth/logout').set(bearer(r.token)).send({ refreshToken: r.refreshToken }).expect(201);
      await request(http).get('/api/v1/auth/me').set(bearer(r.token)).expect(401);
      await request(http).post('/api/v1/auth/refresh').send({ refreshToken: r.refreshToken }).expect(401);
    });

    it('a deactivated user cannot refresh', async () => {
      const r = await signIn(SHIPPER);
      await prisma.user.update({ where: { phone: SHIPPER }, data: { active: false } });
      await request(http).post('/api/v1/auth/refresh').send({ refreshToken: r.refreshToken }).expect(401);
      await prisma.user.update({ where: { phone: SHIPPER }, data: { active: true } });
    });
  });

  describe('two-step sign-in for staff', () => {
    let secret = '';
    const code = (offset = 0) => hotp(secret, stepAt() + offset);

    it('when required, a new staff session can only set up the authenticator', async () => {
      await app.get(SettingsService).save({ STAFF_MFA: 'required' }, 'test');
      const r = await signIn(STAFF);
      expect(r.mfaSetupRequired).toBe(true);
      const blocked = await request(http).get('/api/v1/ops/users').set(bearer(r.token)).expect(403);
      expect(blocked.body.code).toBe('MFA_SETUP_REQUIRED');
      await request(http).get('/api/v1/auth/me').set(bearer(r.token)).expect(200);
      const setup = (await request(http).post('/api/v1/auth/mfa/setup').set(bearer(r.token)).expect(201)).body;
      expect(setup.otpauth).toMatch(/^otpauth:\/\/totp\//);
      secret = setup.secret;
      await request(http).post('/api/v1/auth/mfa/enable').set(bearer(r.token)).send({ code: '000000' }).expect(401);
      const on = (await request(http).post('/api/v1/auth/mfa/enable').set(bearer(r.token)).send({ code: code() }).expect(201)).body;
      expect(on.recoveryCodes).toHaveLength(10);
      expect(on.mfaSetupRequired).toBeUndefined();
      await request(http).get('/api/v1/ops/users').set(bearer(on.token)).expect(200);
      // The secret is stored encrypted.
      const f = await prisma.mfaFactor.findFirstOrThrow({ where: { user: { phone: STAFF } } });
      expect(f.secret).not.toContain(secret);
      (global as any).__recovery = on.recoveryCodes;
    });

    it('next sign-in asks for a code; a code works once; recovery codes work once', async () => {
      const first = await signIn(STAFF);
      expect(first.token).toBeUndefined();
      expect(first.mfaRequired).toBe(true);
      await request(http).get('/api/v1/auth/me').set(bearer(first.mfaToken)).expect(401); // challenge is not a session
      await request(http).post('/api/v1/auth/mfa/verify').send({ mfaToken: first.mfaToken, code: '123456' }).expect(401);
      // The code used at enable time cannot be used again; the next step's code can.
      const ok = (await request(http).post('/api/v1/auth/mfa/verify').set('X-Session', 'refresh').send({ mfaToken: first.mfaToken, code: code(1) }).expect(201)).body;
      expect(ok.token).toBeTruthy();
      expect(ok.user.phone).toBe(STAFF);
      await request(http).post('/api/v1/auth/mfa/verify').send({ mfaToken: first.mfaToken, code: code(1) }).expect(401);
      const rc = (global as any).__recovery[0];
      await request(http).post('/api/v1/auth/mfa/verify').send({ mfaToken: first.mfaToken, code: rc.toLowerCase() }).expect(201);
      await request(http).post('/api/v1/auth/mfa/verify').send({ mfaToken: first.mfaToken, code: rc }).expect(401);
    });
  });

  describe('private files', () => {
    it('signs links in responses and strips signatures from requests', () => {
      const out = signLinks({ a: '/uploads/abc-1.jpg', b: ['x /uploads/def.pdf y'], c: '/uploads/social-1.jpg', n: 5, d: new Date(0) });
      expect(out.a).toMatch(/^\/uploads\/abc-1\.jpg\?e=\d+&s=[\w-]+$/);
      expect(out.b[0]).toMatch(/^x \/uploads\/def\.pdf\?e=\d+&s=[\w-]+ y$/);
      expect(out.c).toBe('/uploads/social-1.jpg');
      expect(out.d).toBeInstanceOf(Date);
      expect(plainLinks({ u: [out.a] }).u[0]).toBe('/uploads/abc-1.jpg');
      const later = Date.now() + 3 * 3600_000;
      const [, e, s] = /e=(\d+)&s=([\w-]+)/.exec(signFile('abc.jpg'))!;
      expect(verifyFile('abc.jpg', e, s)).toBe(true);
      expect(verifyFile('abd.jpg', e, s)).toBe(false);
      expect(verifyFile('abc.jpg', e, s, later)).toBe(false);
    });

    it('serves an upload only with a valid signature', async () => {
      mkdirSync(uploadDir(), { recursive: true });
      writeFileSync(join(uploadDir(), 'sec-test.png'), Buffer.from('89504e470d0a1a0a', 'hex'));
      await request(http).get('/uploads/sec-test.png').expect(403);
      await request(http).get('/uploads/sec-test.png?e=9999999999&s=forged').expect(403);
      await request(http).get(signFile('sec-test.png')).expect(200);
      await request(http).get('/uploads/..%2F.env').expect(404);
    });

    it('upload responses come back signed', async () => {
      const r = await signIn(SHIPPER);
      const up = (await request(http).post('/api/v1/files').set(bearer(r.token)).attach('file', Buffer.from('89504e470d0a1a0a', 'hex'), { filename: 'x.png', contentType: 'image/png' }).expect(201)).body;
      expect(up.url).toMatch(/^\/uploads\/[\w-]+\.png\?e=\d+&s=/);
      await request(http).get(up.url).expect(200);
    });
  });

  describe('ownership and roles', () => {
    it('every ops and admin route refuses a shipper', async () => {
      const r = await signIn(SHIPPER);
      const ex = app.getHttpAdapter().getInstance();
      const stack = (ex.router ?? ex._router).stack as any[]; // Express 5: app.router
      const routes = stack.filter((l) => l.route).flatMap((l) => Object.keys(l.route.methods).map((m) => [m, l.route.path as string]))
        .filter(([, p]) => /^\/api\/v1\/(ops|admin)\//.test(p));
      expect(routes.length).toBeGreaterThan(50);
      const open: string[] = [];
      for (const [m, p] of routes) {
        const res = await (request(http) as any)[m](p.replace(/:(\w+)/g, 'x1')).set(bearer(r.token)).send({});
        if (res.status !== 403) open.push(`${m.toUpperCase()} ${p} -> ${res.status}`);
      }
      expect(open).toEqual([]);
    });

    it('a shipper cannot read another company\'s shipment, invoice or waybill', async () => {
      const r = await signIn(SHIPPER);
      const other = await prisma.shipment.findFirst({ where: { shipper: { users: { none: { phone: SHIPPER } } } }, include: { invoice: true } });
      if (!other) return;
      await request(http).get(`/api/v1/shipments/${other.id}`).set(bearer(r.token)).expect(403);
      await request(http).get(`/api/v1/shipments/${other.id}/waybill`).set(bearer(r.token)).expect(403);
      if (other.invoice) await request(http).get(`/api/v1/invoices/${other.invoice.id}`).set(bearer(r.token)).expect(403);
      await request(http).get('/api/v1/shipments/does-not-exist').set(bearer(r.token)).expect(404);
    });
  });

  describe('audit chain', () => {
    it('verifies, and finds an edited entry', async () => {
      const audit = app.get(AuditService);
      const a = await audit.log(null, 'test.one', 'Test', 'x1', { b: 2, a: { z: 1, y: [1, 'two'] } });
      await audit.log(null, 'test.two', 'Test', 'x2');
      const good = await audit.verify();
      expect(good.ok).toBe(true);
      expect(good.checked).toBeGreaterThan(1);
      await prisma.auditLog.update({ where: { id: a.id }, data: { action: 'test.edited' } });
      const bad = await audit.verify();
      expect(bad.ok).toBe(false);
      expect(bad.brokenAt?.id).toBe(a.id);
      await prisma.auditLog.update({ where: { id: a.id }, data: { action: 'test.one' } });
      expect((await audit.verify()).ok).toBe(true);
    });
  });

  describe('rate limits', () => {
    it('limits sign-in attempts per address', async () => {
      process.env.RATE_LIMIT = 'on';
      try {
        let last = 0;
        for (let i = 0; i < 32; i++) last = (await request(http).post('/api/v1/auth/login').send({ login: 'nobody-here', password: 'x' })).status;
        expect(last).toBe(429);
      } finally {
        process.env.RATE_LIMIT = 'off';
      }
    });
  });
});
