import '../src/env';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createApp } from '../src/main';
import { PrismaService } from '../src/common/prisma.service';

/** Full booking workflow from the strategy report, against the seeded database. */
describe('booking workflow (e2e)', () => {
  let app: INestApplication;
  let http: any;
  const tokens: Record<string, string> = {};

  const login = async (phone: string) => {
    await request(http).post('/api/v1/auth/otp/request').send({ phone }).expect(201);
    const res = await request(http).post('/api/v1/auth/otp/verify').send({ phone, code: '123456' }).expect(201);
    return res.body.token as string;
  };
  const as = (who: string) => ({ Authorization: `Bearer ${tokens[who]}` });

  beforeAll(async () => {
    app = await createApp();
    await app.init();
    http = app.getHttpServer();
    tokens.shipper = await login('+96890000010');
    tokens.dispatcher = await login('+96890000001');
    tokens.driver = await login('+96890000020');
    tokens.otherDriver = await login('+96890000022');
  });
  afterAll(() => app.close());

  it('rejects wrong OTP and missing token', async () => {
    await request(http).post('/api/v1/auth/otp/request').send({ phone: '+96890000010' });
    await request(http).post('/api/v1/auth/otp/verify').send({ phone: '+96890000010', code: '000000' }).expect(401);
    await request(http).get('/api/v1/shipments').expect(401);
  });

  it('runs RFQ -> quote -> booking -> milestones -> POD -> invoice and payout', async () => {
    const pickupAt = new Date(Date.now() + 2 * 86_400_000).toISOString();
    const created = await request(http).post('/api/v1/shipments').set(as('shipper')).send({
      pickupAddress: 'Barka Plot 214', pickupCity: 'Barka', dropAddress: 'Sohar Gate 3', dropCity: 'Sohar',
      cargoType: 'STEEL', weightT: 6, truckType: 'DYNA', pickupAt,
    }).expect(201);
    const id = created.body.id;
    expect(created.body.status).toBe('REQUESTED');

    // A shipper cannot quote, a driver cannot see someone else's RFQ.
    await request(http).post(`/api/v1/ops/shipments/${id}/quote`).set(as('shipper')).send({}).expect(403);
    await request(http).get(`/api/v1/shipments/${id}`).set(as('driver')).expect(403);

    const carriers = await request(http).get('/api/v1/ops/carriers').set(as('dispatcher')).expect(200);
    const hajar = carriers.body.find((c: any) => c.name === 'Al Hajar Transport');
    const q = await request(http).post(`/api/v1/ops/shipments/${id}/quote`).set(as('dispatcher')).send({
      carrierId: hajar.id, carrierCost: 220, takeRate: 0.12, arrivalFrom: pickupAt,
      arrivalTo: new Date(Date.parse(pickupAt) + 7_200_000).toISOString(),
    }).expect(201);
    expect(q.body.breakdown.total).toBe(262.5);
    expect(q.body.shipment.status).toBe('QUOTED');

    const booked = await request(http).post(`/api/v1/shipments/${id}/quote/accept`).set(as('shipper')).expect(201);
    expect(booked.body.status).toBe('BOOKED');

    // Offer goes to the booked carrier's drivers only.
    const jobs = await request(http).get('/api/v1/driver/jobs').set(as('driver')).expect(200);
    const offer = jobs.body.offers.find((s: any) => s.id === id);
    expect(offer).toBeTruthy();
    expect(offer.quotes[0].price).toBeUndefined(); // customer price hidden from carrier
    const other = await request(http).get('/api/v1/driver/jobs').set(as('otherDriver')).expect(200);
    expect(other.body.offers.find((s: any) => s.id === id)).toBeFalsy();

    const vehicles = await request(http).get('/api/v1/driver/vehicles').set(as('driver')).expect(200);
    const rigid = vehicles.body.find((v: any) => v.truckType === 'PICKUP');
    const flat = vehicles.body.find((v: any) => v.truckType === 'DYNA');
    await request(http).post(`/api/v1/driver/jobs/${id}/accept`).set(as('driver')).send({ vehicleId: rigid.id }).expect(400);
    await request(http).post(`/api/v1/driver/jobs/${id}/accept`).set(as('driver')).send({ vehicleId: flat.id }).expect(201);

    const step = (status: string, extra: object = {}) =>
      request(http).post(`/api/v1/driver/jobs/${id}/milestones`).set(as('driver')).send({ status, ...extra });
    await step('IN_TRANSIT').expect(400); // cannot skip steps
    await step('AT_PICKUP').expect(201);
    await step('LOADED').expect(400); // photo required
    // Article 20 bis: no loading without a complete transport document
    const blocked = await step('LOADED', { photoUrls: ['/uploads/demo.jpg'] }).expect(400);
    expect(blocked.body.message).toContain('recipient name');
    await request(http).patch(`/api/v1/shipments/${id}/consignment`).set(as('shipper')).send({
      consigneeName: 'Sohar Steel Stores', cargoDescription: 'Rebar bundles', cargoMarks: 'Blue paint', packages: 10, packageType: 'bundles',
      declaredValue: 3500, payer: 'SENDER', hazardous: true }).expect(200);
    expect((await step('LOADED', { photoUrls: ['/uploads/demo.jpg'] }).expect(400)).body.message).toContain('UN number');
    await request(http).patch(`/api/v1/shipments/${id}/consignment`).set(as('shipper')).send({ hazardous: false }).expect(200);
    await step('LOADED', { photoUrls: ['/uploads/demo.jpg'], reservations: 'One bundle bent at the end' }).expect(201);
    const doc = await request(http).get(`/api/v1/shipments/${id}/waybill`).set(as('shipper')).expect(200);
    expect(doc.body.issued).toBe(true);
    expect(doc.body.number).toMatch(/^TD-\d{4}-\d{6}$/);
    expect(doc.body.copies).toBeGreaterThanOrEqual(3);
    expect(doc.body.place).toBe('Barka');
    expect(doc.body.reservations.text).toBe('One bundle bent at the end');
    expect(doc.body.charges.total).toBe(262.5);
    const driverDoc = await request(http).get(`/api/v1/shipments/${id}/waybill`).set(as('driver')).expect(200);
    expect(driverDoc.body.charges.total).toBeNull(); // carriers never see the customer price
    await request(http).patch(`/api/v1/shipments/${id}/consignment`).set(as('shipper')).send({ packages: 11 }).expect(400); // frozen
    await request(http).post(`/api/v1/ops/shipments/${id}/charges`).set(as('dispatcher')).send({ label: 'Waiting 1 h', amount: 5 }).expect(201);
    await step('IN_TRANSIT', { lat: 24.0, lng: 57.0 }).expect(201);
    await step('AT_DROPOFF').expect(201);

    const done = await request(http).post(`/api/v1/driver/jobs/${id}/pod`).set(as('driver'))
      .send({ receivedBy: 'K. Al Hinai', quantityNote: '6 t received' }).expect(201);
    expect(done.body.status).toBe('DELIVERED');

    const full = await request(http).get(`/api/v1/shipments/${id}`).set(as('shipper')).expect(200);
    expect(full.body.events.map((e: any) => e.status)).toEqual(
      ['REQUESTED', 'QUOTED', 'BOOKED', 'ASSIGNED', 'AT_PICKUP', 'LOADED', 'IN_TRANSIT', 'AT_DROPOFF', 'DELIVERED']);
    expect(Number(full.body.invoice.total)).toBe(262.5);

    const prisma = app.get(PrismaService);
    const payout = await prisma.payout.findUnique({ where: { shipmentId: id } });
    expect(Number(payout!.amount)).toBe(220);

    const kpis = await request(http).get('/api/v1/ops/kpis').set(as('dispatcher')).expect(200);
    expect(kpis.body.completedJobsThisMonth).toBeGreaterThan(0);
  });
});
