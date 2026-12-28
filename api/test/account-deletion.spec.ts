import '../src/env';
import { INestApplication } from '@nestjs/common';
import { existsSync, mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';
import request from 'supertest';
import { PrismaService } from '../src/common/prisma.service';
import { uploadDir } from '../src/files/files.controller';
import { createApp } from '../src/main';

/** Google Play: a user can erase their own account, in the app and on /delete-account. */
describe('account deletion (e2e)', () => {
  let app: INestApplication;
  let http: any;
  let prisma: PrismaService;
  const PHONE = '+96890009931';
  const COLLEAGUE = '+96890009932';
  const STAFF = '+96890009933';
  const bearer = (t: string) => ({ Authorization: `Bearer ${t}` });
  const signIn = async (phone: string) => {
    await request(http).post('/api/v1/auth/otp/request').send({ phone });
    return (await request(http).post('/api/v1/auth/otp/verify').set('X-Session', 'refresh').send({ phone, code: '123456' }).expect(201)).body;
  };
  const register = async (phone: string) => {
    await request(http).post('/api/v1/auth/otp/request').send({ phone, purpose: 'register' });
    return (await request(http).post('/api/v1/auth/register').set('X-Session', 'refresh')
      .send({ phone, code: '123456', type: 'SHIPPER', name: 'Delete Me', companyName: 'Delete Me LLC', city: 'Muscat' }).expect(201)).body;
  };

  beforeAll(async () => {
    app = await createApp();
    await app.init();
    http = app.getHttpServer();
    prisma = app.get(PrismaService);
    await prisma.user.updateMany({ where: { phone: { in: [PHONE, COLLEAGUE, STAFF] } }, data: { active: false } });
    for (const phone of [PHONE, COLLEAGUE, STAFF]) await prisma.user.updateMany({ where: { phone }, data: { phone: `old-${phone}-${Date.now()}` } });
  });
  afterAll(() => app.close());

  it('needs a session, and refuses staff', async () => {
    await request(http).delete('/api/v1/auth/me').expect(401);
    await prisma.user.create({ data: { phone: STAFF, name: 'Staff', role: 'DISPATCHER' } });
    const s = await signIn(STAFF);
    await request(http).delete('/api/v1/auth/me').set(bearer(s.token)).expect(403);
  });

  it('waits for open shipments, then erases personal data, files and sessions', async () => {
    const s = await register(PHONE);
    const { id, companyId } = s.user;
    mkdirSync(uploadDir(), { recursive: true });
    const file = join(uploadDir(), 'delete-me-test.pdf');
    writeFileSync(file, 'x');
    await prisma.document.create({ data: { kind: 'ID', userId: id, fileUrl: '/uploads/delete-me-test.pdf' } });
    const load = await prisma.shipment.create({ data: { ref: `DEL-${Date.now()}`, shipperId: companyId, pickupAddress: 'a', pickupCity: 'Muscat', dropAddress: 'b', dropCity: 'Sohar', cargoType: 'STEEL', weightT: 1, truckType: 'DYNA', pickupAt: new Date() } });

    await request(http).delete('/api/v1/auth/me').set(bearer(s.token)).expect(400);
    expect((await prisma.user.findUniqueOrThrow({ where: { id } })).phone).toBe(PHONE);

    await prisma.shipment.update({ where: { id: load.id }, data: { status: 'DELIVERED' } });
    await request(http).delete('/api/v1/auth/me').set(bearer(s.token)).expect(200);

    const gone = await prisma.user.findUniqueOrThrow({ where: { id } });
    expect(gone).toMatchObject({ name: 'Deleted user', email: null, username: null, active: false });
    expect(gone.phone).not.toContain(PHONE);
    expect(existsSync(file)).toBe(false);
    expect(await prisma.document.count({ where: { userId: id } })).toBe(0);
    expect(await prisma.refreshToken.count({ where: { userId: id } })).toBe(0);
    // The delivered load, and the company it names, stay for the record.
    expect(await prisma.shipment.count({ where: { id: load.id } })).toBe(1);
    expect(await prisma.company.findUniqueOrThrow({ where: { id: companyId } })).toMatchObject({ name: 'Delete Me LLC', status: 'SUSPENDED' });

    await request(http).get('/api/v1/auth/me').set(bearer(s.token)).expect(401);
    await request(http).post('/api/v1/auth/refresh').send({ refreshToken: s.refreshToken }).expect(401);
    // The number is free again.
    expect((await register(PHONE)).user.id).not.toBe(id);
  });

  it('leaves the company alone while a colleague still uses it', async () => {
    const s = await signIn(PHONE);
    const companyId = s.user.companyId;
    await prisma.user.create({ data: { phone: COLLEAGUE, name: 'Colleague', role: 'SHIPPER', companyId } });
    await request(http).delete('/api/v1/auth/me').set(bearer(s.token)).expect(200);
    expect(await prisma.company.findUniqueOrThrow({ where: { id: companyId } })).toMatchObject({ name: 'Delete Me LLC', status: 'APPROVED' });
    // The last one out: nothing was ever shipped, so the company is erased too.
    const c = await signIn(COLLEAGUE);
    await request(http).delete('/api/v1/auth/me').set(bearer(c.token)).expect(200);
    expect(await prisma.company.findUniqueOrThrow({ where: { id: companyId } })).toMatchObject({ name: 'Deleted company', crNumber: null });
  });
});
