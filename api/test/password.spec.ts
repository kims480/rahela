import '../src/env';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createApp } from '../src/main';
import { PrismaService } from '../src/common/prisma.service';

/** Username / email + password sign-in, as an alternative to phone + code. */
describe('password sign-in (e2e)', () => {
  let app: INestApplication;
  let http: any;
  let prisma: PrismaService;
  let token: string;
  let userId: string;
  const PHONE = '+96890009911';

  beforeAll(async () => {
    app = await createApp();
    await app.init();
    http = app.getHttpServer();
    prisma = app.get(PrismaService);
    await prisma.user.deleteMany({ where: { phone: PHONE } });
    await prisma.user.create({ data: { phone: PHONE, name: 'Password Test', role: 'SHIPPER' } });
    await request(http).post('/api/v1/auth/otp/request').send({ phone: PHONE });
    const r = (await request(http).post('/api/v1/auth/otp/verify').send({ phone: PHONE, code: '123456' }).expect(201)).body;
    token = r.token; userId = r.user.id;
    await prisma.credential.deleteMany({ where: { userId } });
    await prisma.user.update({ where: { id: userId }, data: { username: null, email: null } });
  });
  afterAll(async () => {
    await prisma.user.deleteMany({ where: { phone: PHONE } });
    await app.close();
  });
  const auth = () => ({ Authorization: `Bearer ${token}` });
  const login = (login: string, password: string) => request(http).post('/api/v1/auth/login').send({ login, password });

  it('has no password until one is set', async () => {
    expect((await request(http).get('/api/v1/auth/me').set(auth()).expect(200)).body.hasPassword).toBe(false);
    await login(PHONE, 'whatever123').expect(401);
  });

  it('rejects weak passwords and bad usernames', async () => {
    await request(http).post('/api/v1/auth/me/credentials').set(auth()).send({ newPassword: 'short' }).expect(400);
    await request(http).post('/api/v1/auth/me/credentials').set(auth()).send({ username: 'Has Space' }).expect(400);
  });

  it('sets username, email and password, never returning the hash', async () => {
    const r = await request(http).post('/api/v1/auth/me/credentials').set(auth())
      .send({ username: 'gulf.steel', email: 'Ops@Example.com', newPassword: 'Camel2026' }).expect(201);
    expect(r.body).toMatchObject({ username: 'gulf.steel', email: 'ops@example.com', hasPassword: true });
    expect(JSON.stringify(r.body)).not.toContain('scrypt');
    const audit = await prisma.auditLog.findFirst({ where: { action: 'credentials.updated', entityId: userId }, orderBy: { at: 'desc' } });
    expect(JSON.stringify(audit)).not.toContain('Camel2026');
  });

  it('signs in by username, email or phone', async () => {
    for (const id of ['gulf.steel', 'OPS@example.com', '90009911', '968 9000 9911', PHONE]) {
      const r = await login(id, 'Camel2026').expect(201);
      expect(r.body.token).toBeTruthy();
      expect(r.body.user.credential).toBeUndefined();
    }
    await login('gulf.steel', 'wrong12345').expect(401);
  });

  it('needs the current password to change it', async () => {
    await request(http).post('/api/v1/auth/me/credentials').set(auth()).send({ newPassword: 'Another2026' }).expect(400);
    await request(http).post('/api/v1/auth/me/credentials').set(auth()).send({ newPassword: 'Another2026', currentPassword: 'Camel2026' }).expect(201);
    await login('gulf.steel', 'Another2026').expect(201);
  });

  it('locks after 5 wrong tries', async () => {
    for (let i = 0; i < 5; i++) await login('gulf.steel', 'nope12345').expect(401);
    const r = await login('gulf.steel', 'Another2026').expect(401);
    expect(r.body.message).toMatch(/Too many attempts/);
  });

  it('resets a forgotten password with a phone code', async () => {
    await request(http).post('/api/v1/auth/otp/request').send({ phone: PHONE });
    const r = await request(http).post('/api/v1/auth/password/reset').send({ phone: PHONE, code: '123456', newPassword: 'Reset2026x' }).expect(201);
    expect(r.body.token).toBeTruthy();
    await login('gulf.steel', 'Reset2026x').expect(201); // reset also clears the lock
    // A reset signs out every earlier session; the new one works.
    await request(http).get('/api/v1/auth/me').set(auth()).expect(401);
    token = r.body.token;
  });

  it('refuses a username someone else has', async () => {
    const other = await prisma.user.findUniqueOrThrow({ where: { phone: '+96890000001' } });
    await prisma.user.update({ where: { id: other.id }, data: { username: 'taken.name' } });
    await request(http).post('/api/v1/auth/me/credentials').set(auth()).send({ username: 'taken.name' }).expect(400);
    await prisma.user.update({ where: { id: other.id }, data: { username: null } });
  });
});
