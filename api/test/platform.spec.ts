import '../src/env';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createApp } from '../src/main';
import { PrismaService } from '../src/common/prisma.service';

/** Sign-up, carrier portal, notifications, location, rating and payments. */
describe('platform features (e2e)', () => {
  let app: INestApplication;
  let http: any;
  let prisma: PrismaService;
  const tok: Record<string, string> = {};
  const rnd = () => String(Math.floor(10_000_000 + Math.random() * 89_999_999));

  const login = async (phone: string) => {
    await request(http).post('/api/v1/auth/otp/request').send({ phone });
    return (await request(http).post('/api/v1/auth/otp/verify').send({ phone, code: '123456' }).expect(201)).body.token;
  };
  const as = (k: string) => ({ Authorization: `Bearer ${tok[k]}` });

  beforeAll(async () => {
    app = await createApp();
    await app.init();
    http = app.getHttpServer();
    prisma = app.get(PrismaService);
    tok.shipper = await login('+96890000010');
    tok.dispatcher = await login('+96890000001');
    tok.admin = await login('+96890000002');
    tok.carrier = await login('+96890000030');
    tok.driver = await login('+96890000020');
  });
  afterAll(() => app.close());

  it('lets a new shipper and a new carrier sign up', async () => {
    const shipperPhone = `+968${rnd()}`;
    await request(http).post('/api/v1/auth/otp/verify').send({ phone: shipperPhone, code: '123456' }).expect(401);
    await request(http).post('/api/v1/auth/otp/request').send({ phone: shipperPhone, purpose: 'register' }).expect(201);
    const s = await request(http).post('/api/v1/auth/register').send({
      phone: shipperPhone, code: '123456', type: 'SHIPPER', name: 'Test Person', companyName: 'Test Trading', city: 'Muscat',
    }).expect(201);
    expect(s.body.user.role).toBe('SHIPPER');
    expect(s.body.user.company.status).toBe('APPROVED');
    // Same number cannot register twice.
    await request(http).post('/api/v1/auth/otp/request').send({ phone: shipperPhone, purpose: 'register' });
    await request(http).post('/api/v1/auth/register').send({ phone: shipperPhone, code: '123456', type: 'SHIPPER', name: 'x y', companyName: 'zz', city: 'Muscat' }).expect(400);

    const carrierPhone = `+968${rnd()}`;
    await request(http).post('/api/v1/auth/otp/request').send({ phone: carrierPhone, purpose: 'register' });
    const c = await request(http).post('/api/v1/auth/register').send({
      phone: carrierPhone, code: '123456', type: 'CARRIER', name: 'Fleet Owner', companyName: `Test Fleet ${rnd()}`, city: 'Sohar',
    }).expect(201);
    expect(c.body.user.role).toBe('CARRIER_ADMIN');
    expect(c.body.user.company.status).toBe('PENDING');
    const docs = await request(http).get('/api/v1/carrier/documents').set({ Authorization: `Bearer ${c.body.token}` }).expect(200);
    expect(docs.body.map((d: any) => d.kind).sort()).toEqual(['CR', 'INSURANCE', 'NAQL_CARD']);
  });

  it('carrier admin manages fleet, drivers and documents', async () => {
    const plate = `T${rnd().slice(0, 4)} MS`;
    const v = await request(http).post('/api/v1/carrier/vehicles').set(as('carrier')).send({ truckType: 'CAR_CARRIER', plate, capacityT: 20 }).expect(201);
    await request(http).post('/api/v1/carrier/vehicles').set(as('carrier')).send({ truckType: 'CAR_CARRIER', plate, capacityT: 20 }).expect(400);
    await request(http).patch(`/api/v1/carrier/vehicles/${v.body.id}`).set(as('carrier')).send({ active: false }).expect(200);
    const d = await request(http).post('/api/v1/carrier/drivers').set(as('carrier')).send({ name: 'New Driver', phone: `+968${rnd()}` }).expect(201);
    expect(d.body.role).toBe('DRIVER');
    const doc = await request(http).post('/api/v1/carrier/documents').set(as('carrier'))
      .send({ kind: 'INSURANCE', number: 'POL-1', expiresAt: new Date(Date.now() + 300 * 86_400_000).toISOString() }).expect(201);
    expect(doc.body.status).toBe('PENDING');
    const o = await request(http).get('/api/v1/carrier/overview').set(as('carrier')).expect(200);
    expect(o.body.company.name).toBe('Al Hajar Transport');
    // Other roles cannot use the carrier portal.
    await request(http).get('/api/v1/carrier/overview').set(as('shipper')).expect(403);
    await request(http).get('/api/v1/carrier/overview').set(as('driver')).expect(403);
  });

  it('notifies, tracks location, rates and takes payment through the booking', async () => {
    const pickupAt = new Date(Date.now() + 86_400_000).toISOString();
    // PRD FR-015: weight must fit the vehicle category.
    await request(http).post('/api/v1/shipments').set(as('shipper')).send({
      pickupAddress: 'Plot 1', pickupCity: 'Barka', dropAddress: 'Gate 3', dropCity: 'Sohar', cargoType: 'STEEL', weightT: 5, truckType: 'PICKUP', pickupAt,
    }).expect(400);
    const s = (await request(http).post('/api/v1/shipments').set(as('shipper')).send({
      pickupAddress: 'Plot 1', pickupCity: 'Barka', dropAddress: 'Gate 3', dropCity: 'Sohar', cargoType: 'STEEL', weightT: 5, truckType: 'DYNA', pickupAt,
      consigneeName: 'Gate 3 stores', cargoDescription: 'Steel beams', packages: 6, packageType: 'beams', declaredValue: 2000,
    }).expect(201)).body;
    const hajar = await prisma.company.findFirstOrThrow({ where: { name: 'Al Hajar Transport' } });
    await request(http).post(`/api/v1/ops/shipments/${s.id}/quote`).set(as('dispatcher')).send({
      carrierId: hajar.id, carrierCost: 200, takeRate: 0.12, arrivalFrom: pickupAt, arrivalTo: pickupAt,
    }).expect(201);
    await new Promise((r) => setTimeout(r, 300));
    // The quote also goes out by WhatsApp (log provider in tests), and is recorded.
    const texted = await prisma.messageLog.findFirst({ where: { phone: '+96890000010', kind: 'update' }, orderBy: { createdAt: 'desc' } });
    expect(texted).toMatchObject({ channel: 'whatsapp', provider: 'log', status: 'SENT' });
    // Users can opt out of message updates.
    await request(http).post('/api/v1/auth/me/messaging').set(as('shipper')).send({ enabled: false }).expect(201);
    expect((await prisma.user.findUniqueOrThrow({ where: { phone: '+96890000010' } })).messaging).toBe(false);
    await request(http).post('/api/v1/auth/me/messaging').set(as('shipper')).send({ enabled: true }).expect(201);
    const n = await request(http).get('/api/v1/notifications').set(as('shipper')).expect(200);
    expect(n.body.items[0].title).toBe('Your quote is ready');
    expect(n.body.unread).toBeGreaterThan(0);
    await request(http).post('/api/v1/notifications/read-all').set(as('shipper')).expect(201);
    expect((await request(http).get('/api/v1/notifications').set(as('shipper'))).body.unread).toBe(0);

    await request(http).post(`/api/v1/shipments/${s.id}/quote/accept`).set(as('shipper')).expect(201);
    // Carrier admin assigns through the portal.
    const drivers = (await request(http).get('/api/v1/carrier/drivers').set(as('carrier'))).body;
    const saif = drivers.find((d: any) => d.phone === '+96890000020');
    const flat = (await request(http).get('/api/v1/carrier/vehicles').set(as('carrier'))).body.find((v: any) => v.truckType === 'DYNA' && v.active);
    await request(http).post(`/api/v1/carrier/jobs/${s.id}/assign`).set(as('carrier')).send({ driverId: saif.id, vehicleId: flat.id }).expect(201);

    await request(http).post('/api/v1/driver/location').set(as('driver')).send({ lat: 10, lng: 57 }).expect(400); // outside Oman
    const loc = await request(http).post('/api/v1/driver/location').set(as('driver')).send({ lat: 23.7, lng: 57.6 }).expect(201);
    expect(loc.body.updated).toBeGreaterThan(0);
    const tracked = await request(http).get(`/api/v1/shipments/${s.id}`).set(as('shipper')).expect(200);
    expect(tracked.body.lastLat).toBe(23.7);

    for (const st of ['AT_PICKUP', 'LOADED', 'IN_TRANSIT', 'AT_DROPOFF']) {
      await request(http).post(`/api/v1/driver/jobs/${s.id}/milestones`).set(as('driver')).send({ status: st, photoUrls: ['/uploads/x.jpg'] }).expect(201);
    }
    await request(http).post(`/api/v1/shipments/${s.id}/rate`).set(as('shipper')).send({ rating: 5 }).expect(400); // not delivered yet
    await request(http).post(`/api/v1/driver/jobs/${s.id}/pod`).set(as('driver')).send({ receivedBy: 'Store' }).expect(201);
    await request(http).post(`/api/v1/shipments/${s.id}/rate`).set(as('shipper')).send({ rating: 4, comment: 'Good' }).expect(201);
    await request(http).post(`/api/v1/shipments/${s.id}/rate`).set(as('shipper')).send({ rating: 4 }).expect(400);

    const inv = (await request(http).get('/api/v1/invoices').set(as('shipper'))).body.find((i: any) => i.shipment.id === s.id);
    const paid = await request(http).post(`/api/v1/invoices/${inv.id}/pay`).set(as('shipper')).send({ method: 'card' }).expect(201);
    expect(paid.body.status).toBe('SUCCEEDED');
    await request(http).post(`/api/v1/invoices/${inv.id}/pay`).set(as('shipper')).send({ method: 'card' }).expect(400);
    const payout = await prisma.payout.findUniqueOrThrow({ where: { shipmentId: s.id } });
    await request(http).post(`/api/v1/ops/payouts/${payout.id}/mark-paid`).set(as('dispatcher')).send({ ref: 'TRX-1' }).expect(201);
    const carrierPayouts = (await request(http).get('/api/v1/carrier/payouts').set(as('carrier'))).body;
    expect(carrierPayouts.find((p: any) => p.id === payout.id).status).toBe('PAID');
  });

  it('ops: reports, audit, staff and website leads', async () => {
    const r = await request(http).get('/api/v1/ops/reports').set(as('dispatcher')).expect(200);
    expect(r.body.months).toHaveLength(6);
    expect(r.body.lanes.length).toBeGreaterThan(0);
    await request(http).get('/api/v1/ops/audit').set(as('dispatcher')).expect(200);
    await request(http).post('/api/v1/ops/users').set(as('dispatcher')).send({ name: 'X Y', phone: `+968${rnd()}`, role: 'DISPATCHER' }).expect(403);
    await request(http).post('/api/v1/ops/users').set(as('admin')).send({ name: 'New Dispatcher', phone: `+968${rnd()}`, role: 'DISPATCHER' }).expect(201);
    await request(http).post('/api/v1/public/leads').send({ name: 'Ali', company: 'Ali Steel', phone: '+96891112222', interest: 'shipper' }).expect(201);
  });
});
