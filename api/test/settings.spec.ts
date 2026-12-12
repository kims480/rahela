import '../src/env';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createApp } from '../src/main';
import { PrismaService } from '../src/common/prisma.service';

/** Admin Settings > Integrations. */
describe('integration settings (e2e)', () => {
  let app: INestApplication;
  let http: any;
  let prisma: PrismaService;
  const tok: Record<string, string> = {};
  const login = async (phone: string) => {
    await request(http).post('/api/v1/auth/otp/request').send({ phone });
    return (await request(http).post('/api/v1/auth/otp/verify').send({ phone, code: '123456' }).expect(201)).body.token;
  };
  const as = (k: string) => ({ Authorization: `Bearer ${tok[k]}` });
  const KEYS = ['TWILIO_AUTH_TOKEN', 'TWILIO_ACCOUNT_SID', 'MESSAGING_PROVIDER', 'WHATSAPP_PROVIDER', 'SMS_PROVIDER', 'UNIFONIC_APP_SID', 'BANK_IBAN', 'OTP_DEV_MODE'];

  beforeAll(async () => {
    app = await createApp();
    await app.init();
    http = app.getHttpServer();
    prisma = app.get(PrismaService);
    await prisma.setting.deleteMany({ where: { key: { in: KEYS } } });
    tok.admin = await login('+96890000002');
    tok.dispatcher = await login('+96890000001');
  });
  afterAll(async () => {
    await prisma.setting.deleteMany({ where: { key: { in: KEYS } } });
    await app.close();
  });

  it('is for admins only', async () => {
    await request(http).get('/api/v1/admin/settings').set(as('dispatcher')).expect(403);
    const r = await request(http).get('/api/v1/admin/settings').set(as('admin')).expect(200);
    expect(r.body.groups.map((g: any) => g.id)).toEqual(['messaging', 'signin', 'security', 'payments', 'email', 'github', 'naql', 'mtcit', 'economics', 'social', 'push']);
    expect(r.body.status.messaging).toBe('off');
  });

  it('encrypts secrets, never returns them, and audits only the keys', async () => {
    const r = await request(http).put('/api/v1/admin/settings').set(as('admin'))
      .send({ values: { TWILIO_AUTH_TOKEN: 'supersecret9876', TWILIO_ACCOUNT_SID: 'AC1', MESSAGING_PROVIDER: 'nonsense' } }).expect(200);
    expect(r.body.changed).toEqual(['TWILIO_AUTH_TOKEN', 'TWILIO_ACCOUNT_SID']); // invalid select ignored
    const f = r.body.groups[0].fields.find((x: any) => x.key === 'TWILIO_AUTH_TOKEN');
    expect(f).toMatchObject({ value: '', isSet: true, hint: '•••• 9876', source: 'saved' });
    expect(JSON.stringify(r.body)).not.toContain('supersecret');
    const row = await prisma.setting.findUniqueOrThrow({ where: { key: 'TWILIO_AUTH_TOKEN' } });
    expect(row.secret).toBe(true);
    expect(row.value).not.toContain('supersecret');
    // An empty secret leaves it unchanged; null clears it.
    await request(http).put('/api/v1/admin/settings').set(as('admin')).send({ values: { TWILIO_AUTH_TOKEN: '' } }).expect(200);
    expect((await prisma.setting.findUnique({ where: { key: 'TWILIO_AUTH_TOKEN' } }))?.value).toBe(row.value);
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { action: 'settings.updated' }, orderBy: { at: 'desc' } });
    expect(JSON.stringify(audit)).not.toContain('supersecret');
    await request(http).put('/api/v1/admin/settings').set(as('admin')).send({ values: { TWILIO_AUTH_TOKEN: null } }).expect(200);
    expect(await prisma.setting.findUnique({ where: { key: 'TWILIO_AUTH_TOKEN' } })).toBeNull();
  });

  it('switches demo sign-in codes and bank details live', async () => {
    await request(http).put('/api/v1/admin/settings').set(as('admin')).send({ values: { OTP_DEV_MODE: false } }).expect(200);
    // Demo mode off: real code generated and handed to the messaging layer (log provider in tests).
    const off = await request(http).post('/api/v1/auth/otp/request').send({ phone: '+96890000010' }).expect(201);
    expect(off.body.devHint).toBeUndefined();
    await request(http).put('/api/v1/admin/settings').set(as('admin')).send({ values: { OTP_DEV_MODE: true } }).expect(200);
    const on = await request(http).post('/api/v1/auth/otp/request').send({ phone: '+96890000010' }).expect(201);
    expect(on.body.devHint).toContain('123456');
  });

  it('sends a test message with the current settings', async () => {
    const r = await request(http).post('/api/v1/admin/settings/test/messaging').set(as('admin')).send({ phone: '+96890000002', channel: 'sms' }).expect(201);
    expect(r.body).toMatchObject({ ok: true, channel: 'sms', provider: 'log' });
    await request(http).post('/api/v1/admin/settings/test/messaging').set(as('dispatcher')).send({ phone: '+96890000002' }).expect(403);
  });

  it('picks a provider per channel and never lets a log-only channel swallow a code', async () => {
    const r = await request(http).put('/api/v1/admin/settings').set(as('admin'))
      .send({ values: { WHATSAPP_PROVIDER: 'log', SMS_PROVIDER: 'unifonic' } }).expect(200);
    expect(r.body.status.messaging).toBe('incomplete'); // Unifonic chosen but no App SID yet
    const f = r.body.groups[0].fields.find((x: any) => x.key === 'UNIFONIC_APP_SID');
    expect(f.when).toEqual([['SMS_PROVIDER', ['unifonic']]]);
    const t = await request(http).post('/api/v1/admin/settings/test/messaging').set(as('admin')).send({ phone: '+96890000002' }).expect(400);
    expect(t.body.message).toMatch(/sms is not set up in unifonic/);
    await request(http).put('/api/v1/admin/settings').set(as('admin')).send({ values: { WHATSAPP_PROVIDER: null, SMS_PROVIDER: null } }).expect(200);
  });
});
