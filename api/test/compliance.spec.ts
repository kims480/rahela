import '../src/env';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createApp } from '../src/main';
import { PrismaService } from '../src/common/prisma.service';

/** MTCIT > Policies and Registrations, provider records and enforcement (MD 114/2021). */
describe('MTCIT compliance (e2e)', () => {
  let app: INestApplication;
  let http: any;
  let prisma: PrismaService;
  const tok: Record<string, string> = {};
  const login = async (phone: string) => {
    await request(http).post('/api/v1/auth/otp/request').send({ phone });
    return (await request(http).post('/api/v1/auth/otp/verify').send({ phone, code: '123456' }).expect(201)).body.token;
  };
  const as = (k: string) => ({ Authorization: `Bearer ${tok[k]}` });
  const setMode = (v: string) => request(http).put('/api/v1/admin/settings').set(as('admin')).send({ values: { MTCIT_ENFORCEMENT: v } }).expect(200);

  beforeAll(async () => {
    app = await createApp();
    await app.init();
    http = app.getHttpServer();
    prisma = app.get(PrismaService);
    tok.admin = await login('+96890000002');
    tok.dispatcher = await login('+96890000001');
    tok.shipper = await login('+96890000010');
  });
  afterAll(async () => {
    await setMode('warn');
    await prisma.compliancePolicy.deleteMany({ where: { id: 'REG-011' } });
    await app.close();
  });

  it('lists every regulation with a live assessment, for admins only', async () => {
    await request(http).get('/api/v1/ops/mtcit/policies').set(as('dispatcher')).expect(403);
    const r = await request(http).get('/api/v1/ops/mtcit/policies').set(as('admin')).expect(200);
    const ids = r.body.items.map((i: any) => i.id);
    for (let n = 1; n <= 24; n++) expect(ids).toContain(`REG-${String(n).padStart(3, '0')}`);
    expect(Object.values(r.body.summary).reduce((a: number, b: any) => a + b, 0)).toBe(r.body.total);
    const by = (id: string) => r.body.items.find((i: any) => i.id === id);
    expect(by('REG-008').status).toBe('NOT_MET');
    expect(by('REG-004').live.text).toMatch(/1 of \d+ active vehicles without a valid operating card/);
    expect(by('REG-005').status).toBe('PARTIAL');
    expect(r.body.fees.schedule.find((f: any) => f.omr === 300)).toBeTruthy();
    expect(r.body.transfers.some((t: any) => t.service.startsWith('Map tiles'))).toBe(true);
  });

  it('admin overrides a status with owner and note, and can reset it', async () => {
    await request(http).patch('/api/v1/ops/mtcit/policies/REG-011').set(as('admin')).send({ status: 'PARTIAL', owner: 'IT security', note: 'Draft procedure' }).expect(200);
    let r = await request(http).get('/api/v1/ops/mtcit/policies').set(as('admin')).expect(200);
    const item = r.body.items.find((i: any) => i.id === 'REG-011');
    expect(item.status).toBe('PARTIAL');
    expect(item.assessed).toBe('NOT_YET');
    expect(item.override.owner).toBe('IT security');
    await request(http).patch('/api/v1/ops/mtcit/policies/REG-011').set(as('admin')).send({ status: '' }).expect(200);
    r = await request(http).get('/api/v1/ops/mtcit/policies').set(as('admin')).expect(200);
    expect(r.body.items.find((i: any) => i.id === 'REG-011').status).toBe('NOT_YET');
    await request(http).patch('/api/v1/ops/mtcit/policies/NOPE').set(as('admin')).send({ status: 'PARTIAL' }).expect(404);
  });

  it('manages registrations with documents and history', async () => {
    const list = (await request(http).get('/api/v1/ops/mtcit/registrations').set(as('admin')).expect(200)).body;
    const lic = list.find((x: any) => x.key === 'MTCIT_LICENCE');
    expect(lic.state).toBe('NOT_STARTED');
    expect(Number(lic.fee)).toBe(300);
    await request(http).patch(`/api/v1/ops/mtcit/registrations/${lic.id}`).set(as('admin'))
      .send({ status: 'APPROVED', referenceNo: 'MTCIT-SA-0001', expiresAt: new Date(Date.now() + 20 * 86_400_000).toISOString(), feePaid: true }).expect(200);
    await request(http).post(`/api/v1/ops/mtcit/registrations/${lic.id}/documents`).set(as('admin')).send({ name: 'Licence', fileUrl: '/uploads/x.pdf' }).expect(201);
    await request(http).post(`/api/v1/ops/mtcit/registrations/${lic.id}/documents`).set(as('admin')).send({ name: 'Bad', fileUrl: 'https://evil/x.pdf' }).expect(400);
    const again = (await request(http).get('/api/v1/ops/mtcit/registrations').set(as('admin')).expect(200)).body.find((x: any) => x.id === lic.id);
    expect(again.state).toBe('APPROVED');
    expect(again.daysLeft).toBe(20);
    expect(again.documents).toHaveLength(1);
    const hist = (await request(http).get(`/api/v1/ops/mtcit/registrations/${lic.id}/history`).set(as('admin')).expect(200)).body;
    expect(hist.map((h: any) => h.action)).toEqual(expect.arrayContaining(['updated', 'document added']));
    const pol = (await request(http).get('/api/v1/ops/mtcit/policies').set(as('admin')).expect(200)).body.items.find((i: any) => i.id === 'ART13-1');
    expect(pol.status).toBe('COMPLIANT');
    await request(http).delete(`/api/v1/ops/mtcit/registrations/${lic.id}`).set(as('admin')).expect(400);
    const extra = await request(http).post('/api/v1/ops/mtcit/registrations').set(as('admin')).send({ title: 'Municipality permit', authority: 'Muscat Municipality' }).expect(201);
    await request(http).delete(`/api/v1/ops/mtcit/registrations/${extra.body.id}`).set(as('admin')).expect(200);
    await prisma.registrationDocument.deleteMany({ where: { registrationId: lic.id } });
    await prisma.registration.update({ where: { id: lic.id }, data: { status: 'NOT_STARTED', referenceNo: null, expiresAt: null, feePaid: false } });
  });

  it('keeps contracts within the licence and blocks expired records when enforcement is on', async () => {
    const prov = (await request(http).get('/api/v1/ops/mtcit/providers').set(as('admin')).expect(200)).body;
    const hajar = prov.carriers.find((c: any) => c.name === 'Al Hajar Transport');
    const sur = prov.carriers.find((c: any) => c.name === 'Sur Line Carriers');
    expect(hajar.issues).toEqual([]);
    expect(sur.issues).toContain('No contract recorded');
    const late = new Date(Date.parse(hajar.licenseExpiry) + 86_400_000).toISOString();
    await request(http).patch(`/api/v1/ops/mtcit/carriers/${hajar.id}`).set(as('admin')).send({ contractEnd: late }).expect(400);

    const pickupAt = new Date(Date.now() + 2 * 86_400_000).toISOString();
    const s = await request(http).post('/api/v1/shipments').set(as('shipper')).send({
      pickupAddress: 'Ghala', pickupCity: 'Muscat', dropAddress: 'Barka', dropCity: 'Barka', cargoType: 'PALLETISED', weightT: 1, truckType: 'PICKUP', pickupAt,
    }).expect(201);
    const quote = { carrierId: sur.id, carrierCost: 40, takeRate: 0.12, arrivalFrom: pickupAt, arrivalTo: new Date(Date.parse(pickupAt) + 7_200_000).toISOString() };
    await setMode('block');
    const refused = await request(http).post(`/api/v1/ops/shipments/${s.body.id}/quote`).set(as('dispatcher')).send(quote).expect(400);
    expect(refused.body.message).toMatch(/MTCIT requirements not met: Sur Line Carriers: No contract recorded/);
    await setMode('warn');
    await request(http).post(`/api/v1/ops/shipments/${s.body.id}/quote`).set(as('dispatcher')).send(quote).expect(201);

    const vehicle = prov.vehicles.find((v: any) => v.carrier.id === sur.id);
    expect(vehicle.issues).toEqual(['Operating card expired']);
    const old = vehicle.card;
    await request(http).patch(`/api/v1/ops/mtcit/vehicles/${vehicle.id}/card`).set(as('admin')).send({ number: 'OC-NEW', expiresAt: new Date(Date.now() + 90 * 86_400_000).toISOString() }).expect(200);
    const after = (await request(http).get('/api/v1/ops/mtcit/providers').set(as('admin')).expect(200)).body.vehicles.find((v: any) => v.id === vehicle.id);
    expect(after.issues).toEqual([]);
    await prisma.document.update({ where: { id: old.id }, data: { number: old.number, expiresAt: old.expiresAt } });
    await prisma.shipment.update({ where: { id: s.body.id }, data: { status: 'CANCELLED' } });
  });
});
