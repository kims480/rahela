import '../src/env';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createApp } from '../src/main';
import { PrismaService } from '../src/common/prisma.service';
import { ShipmentsService } from '../src/shipments/shipments.service';

/** Blueprint rules: eligibility at dispatch, extra job states, incidents and disputes, needs-action queue, margin per job. */
describe('blueprint rules (e2e)', () => {
  let app: INestApplication;
  let http: any;
  let prisma: PrismaService;
  const tokens: Record<string, string> = {};
  const DAY = 86_400_000;

  const login = async (phone: string) => {
    await request(http).post('/api/v1/auth/otp/request').send({ phone }).expect(201);
    return (await request(http).post('/api/v1/auth/otp/verify').send({ phone, code: '123456' }).expect(201)).body.token as string;
  };
  const as = (who: string) => ({ Authorization: `Bearer ${tokens[who]}` });

  /** A DYNA load booked with Al Hajar Transport, ready to assign. */
  const booked = async (pickupInMs = 2 * DAY) => {
    const pickupAt = new Date(Date.now() + pickupInMs).toISOString();
    const s = await request(http).post('/api/v1/shipments').set(as('shipper')).send({
      pickupAddress: 'Barka Plot 9', pickupCity: 'Barka', dropAddress: 'Sohar Gate 1', dropCity: 'Sohar', cargoType: 'STEEL', weightT: 5, truckType: 'DYNA', pickupAt,
    }).expect(201);
    const hajar = await prisma.company.findFirstOrThrow({ where: { name: 'Al Hajar Transport' } });
    await request(http).post(`/api/v1/ops/shipments/${s.body.id}/quote`).set(as('dispatcher')).send({
      carrierId: hajar.id, carrierCost: 100, takeRate: 0.12, arrivalFrom: pickupAt, arrivalTo: new Date(Date.parse(pickupAt) + 7_200_000).toISOString(),
    }).expect(201);
    await request(http).post(`/api/v1/shipments/${s.body.id}/quote/accept`).set(as('shipper')).expect(201);
    return { id: s.body.id as string, ref: s.body.ref as string, hajar };
  };
  const plate = (p: string) => prisma.vehicle.findUniqueOrThrow({ where: { plate: p } });
  const saif = () => prisma.user.findUniqueOrThrow({ where: { phone: '+96890000020' } });

  beforeAll(async () => {
    app = await createApp();
    await app.init();
    http = app.getHttpServer();
    prisma = app.get(PrismaService);
    tokens.shipper = await login('+96890000010');
    tokens.dispatcher = await login('+96890000001');
    tokens.admin = await login('+96890000002');
    tokens.driver = await login('+96890000020');
    tokens.carrier = await login('+96890000030');
  });
  afterAll(() => app.close());

  it('blocks only the truck whose registration expired, even in warn mode, and explains why', async () => {
    const { id } = await booked();
    const bad = await plate('4521 MA');
    const good = await plate('7710 MA');
    const driver = await saif();
    const doc = await prisma.document.create({ data: { kind: 'VEHICLE_REG', vehicleId: bad.id, companyId: bad.carrierId, status: 'APPROVED', number: 'M-1', expiresAt: new Date(Date.now() - 3 * DAY) } });
    try {
      const el = await request(http).get(`/api/v1/ops/shipments/${id}/eligibility`).set(as('dispatcher')).expect(200);
      const v = el.body.vehicles.find((x: any) => x.id === bad.id);
      expect(v.eligible).toBe(false);
      expect(v.blocks.join()).toMatch(/Vehicle registration \(Mulkiya\) expired/);
      expect(el.body.vehicles.find((x: any) => x.id === good.id).eligible).toBe(true);
      expect(el.body.vehicles.find((x: any) => x.plate === '3302 BR').blocks.join()).toMatch(/does not match/);
      expect(el.body.drivers.find((x: any) => x.id === driver.id).eligible).toBe(true);
      const refused = await request(http).post(`/api/v1/ops/shipments/${id}/assign`).set(as('dispatcher')).send({ driverId: driver.id, vehicleId: bad.id }).expect(400);
      expect(refused.body.message).toMatch(/4521 MA: Vehicle registration \(Mulkiya\) expired/);
      // The rest of the compliant fleet keeps working.
      await request(http).post(`/api/v1/ops/shipments/${id}/assign`).set(as('dispatcher')).send({ driverId: driver.id, vehicleId: good.id }).expect(201);
      // The carrier admin sees the same picker.
      const mine = await request(http).get(`/api/v1/carrier/jobs/${id}/eligibility`).set(as('carrier')).expect(200);
      expect(mine.body.vehicles.find((x: any) => x.id === bad.id).eligible).toBe(false);
      // A licence that expires after assignment is caught when the trip starts.
      const lic = await prisma.document.create({ data: { kind: 'DRIVER_LICENSE', userId: driver.id, status: 'APPROVED', number: 'DL-1', expiresAt: new Date(Date.now() - DAY) } });
      const start = await request(http).post(`/api/v1/driver/jobs/${id}/milestones`).set(as('driver')).send({ status: 'EN_ROUTE' }).expect(400);
      expect(start.body.message).toMatch(/Driving licence expired/);
      // A renewed licence (newer document) replaces the expired one.
      await prisma.document.create({ data: { kind: 'DRIVER_LICENSE', userId: driver.id, status: 'APPROVED', number: 'DL-2', expiresAt: new Date(Date.now() + 300 * DAY) } });
      await request(http).post(`/api/v1/driver/jobs/${id}/milestones`).set(as('driver')).send({ status: 'EN_ROUTE' }).expect(201);
      await prisma.document.deleteMany({ where: { userId: driver.id, kind: 'DRIVER_LICENSE' } });
      void lic;
    } finally {
      await prisma.document.delete({ where: { id: doc.id } });
      await prisma.shipment.update({ where: { id }, data: { status: 'CANCELLED' } });
    }
  });

  it('lets a driver head to pickup or hand the job back, and tracks no-carrier and expiry', async () => {
    const { id } = await booked();
    const driver = await saif();
    const v = await plate('7710 MA');
    await request(http).post(`/api/v1/ops/shipments/${id}/assign`).set(as('dispatcher')).send({ driverId: driver.id, vehicleId: v.id }).expect(201);
    await request(http).post(`/api/v1/driver/jobs/${id}/decline`).set(as('driver')).send({ reason: 'ok' }).expect(400); // reason too short
    await request(http).post(`/api/v1/driver/jobs/${id}/decline`).set(as('driver')).send({ reason: 'Truck has a flat tyre' }).expect(201);
    let s = (await request(http).get(`/api/v1/shipments/${id}`).set(as('dispatcher')).expect(200)).body;
    expect(s.status).toBe('BOOKED');
    expect(s.driver).toBeNull();
    expect(s.events.at(-1).kind).toBe('DRIVER_DECLINED');
    const att = (await request(http).get('/api/v1/ops/attention').set(as('dispatcher')).expect(200)).body;
    expect(att.items.find((i: any) => i.shipmentId === id && i.kind === 'DRIVER_DECLINED')?.severity).toBe('high');

    await request(http).post(`/api/v1/driver/jobs/${id}/accept`).set(as('driver')).send({ vehicleId: v.id }).expect(201);
    await request(http).post(`/api/v1/driver/jobs/${id}/milestones`).set(as('driver')).send({ status: 'EN_ROUTE' }).expect(201);
    await request(http).post('/api/v1/driver/location').set(as('driver')).send({ lat: 23.6, lng: 57.9 }).expect(201);
    s = (await request(http).get(`/api/v1/shipments/${id}`).set(as('shipper')).expect(200)).body;
    expect(s.status).toBe('EN_ROUTE');
    expect(s.lastLat).toBe(23.6);
    await request(http).post(`/api/v1/driver/jobs/${id}/milestones`).set(as('driver')).send({ status: 'AT_PICKUP' }).expect(201);
    await request(http).post(`/api/v1/driver/jobs/${id}/decline`).set(as('driver')).send({ reason: 'Too late to hand back' }).expect(400);
    await prisma.shipment.update({ where: { id }, data: { status: 'CANCELLED' } });

    // No carrier, then reopened.
    const r = await request(http).post('/api/v1/shipments').set(as('shipper')).send({
      pickupAddress: 'Ibri souq', pickupCity: 'Ibri', dropAddress: 'Duqm port', dropCity: 'Duqm', cargoType: 'OTHER', weightT: 1, truckType: 'PICKUP', pickupAt: new Date(Date.now() + DAY).toISOString(),
    }).expect(201);
    expect((await request(http).post(`/api/v1/ops/shipments/${r.body.id}/no-carrier`).set(as('dispatcher')).send({ reason: 'No pickups near Ibri' }).expect(201)).body.status).toBe('NO_CARRIER');
    expect((await request(http).post(`/api/v1/ops/shipments/${r.body.id}/reopen`).set(as('dispatcher')).expect(201)).body.status).toBe('REQUESTED');

    // A request still unbooked a day after its pickup time expires.
    await prisma.shipment.update({ where: { id: r.body.id }, data: { pickupAt: new Date(Date.now() - 2 * DAY) } });
    await app.get(ShipmentsService).expireStale();
    expect((await prisma.shipment.findUniqueOrThrow({ where: { id: r.body.id } })).status).toBe('EXPIRED');
  });

  it('turns damage at delivery into a dispute that holds the payout until operations close it', async () => {
    const { id } = await booked();
    const driver = await saif();
    const v = await plate('7710 MA');
    await request(http).post(`/api/v1/ops/shipments/${id}/assign`).set(as('dispatcher')).send({ driverId: driver.id, vehicleId: v.id }).expect(201);
    await request(http).post(`/api/v1/driver/jobs/${id}/milestones`).set(as('driver')).send({ status: 'EN_ROUTE' }).expect(201);

    // On the road: a breakdown is an incident, not a dispute.
    const bd = await request(http).post(`/api/v1/shipments/${id}/incidents`).set(as('driver')).send({ type: 'BREAKDOWN', description: 'Engine warning light, waiting at Al Khaburah', photoUrls: ['/uploads/x.jpg'] }).expect(201);
    expect(bd.body.dispute).toBe(false);
    expect(bd.body.severity).toBe('HIGH');
    await request(http).post(`/api/v1/shipments/${id}/incidents`).set(as('carrier')).send({ type: 'DELAY', description: 'Replacement truck needed' }).expect(201);
    let att = (await request(http).get('/api/v1/ops/attention').set(as('dispatcher')).expect(200)).body;
    expect(att.items[0].severity).toBe('high');
    expect(att.items.some((i: any) => i.kind === 'INCIDENT' && i.shipmentId === id)).toBe(true);

    await prisma.shipment.update({ where: { id }, data: { status: 'AT_DROPOFF' } });
    const pod = await request(http).post(`/api/v1/driver/jobs/${id}/pod`).set(as('driver')).send({ receivedBy: 'Store keeper', damageNote: 'Two bundles bent' }).expect(201);
    expect(pod.body.status).toBe('DISPUTED');
    expect((await prisma.payout.findUniqueOrThrow({ where: { shipmentId: id } })).status).toBe('ON_HOLD');
    const list = (await request(http).get('/api/v1/ops/incidents?filter=disputes').set(as('dispatcher')).expect(200)).body;
    const dispute = list.find((i: any) => i.shipment.id === id);
    expect(dispute.type).toBe('DAMAGE');

    // Shippers cannot touch the case; operations must write a resolution to close it.
    await request(http).post(`/api/v1/ops/incidents/${dispute.id}`).set(as('shipper')).send({ status: 'RESOLVED' }).expect(403);
    const staff = await prisma.user.findUniqueOrThrow({ where: { phone: '+96890000001' } });
    await request(http).post(`/api/v1/ops/incidents/${dispute.id}`).set(as('dispatcher')).send({ ownerId: staff.id, status: 'IN_REVIEW', note: 'Called the store' }).expect(201);
    await request(http).post(`/api/v1/ops/incidents/${dispute.id}`).set(as('dispatcher')).send({ status: 'RESOLVED' }).expect(400);
    const closed = await request(http).post(`/api/v1/ops/incidents/${dispute.id}`).set(as('dispatcher'))
      .send({ status: 'RESOLVED', outcome: 'CARRIER', resolution: 'Carrier replaces the two bundles next trip' }).expect(201);
    expect(closed.body.updates.length).toBe(3);
    expect((await prisma.shipment.findUniqueOrThrow({ where: { id } })).status).toBe('DELIVERED');
    expect((await prisma.payout.findUniqueOrThrow({ where: { shipmentId: id } })).status).toBe('SCHEDULED');

    // The shipper can also dispute within 7 days of delivery.
    const late = await request(http).post(`/api/v1/shipments/${id}/incidents`).set(as('shipper')).send({ type: 'SHORTAGE', description: 'One pallet missing on recount' }).expect(201);
    expect(late.body.dispute).toBe(true);
    expect((await prisma.shipment.findUniqueOrThrow({ where: { id } })).status).toBe('DISPUTED');
    await request(http).post(`/api/v1/ops/incidents/${late.body.id}`).set(as('dispatcher')).send({ status: 'REJECTED', outcome: 'NO_FAULT', resolution: 'Found in the store' }).expect(201);
    const s = (await request(http).get(`/api/v1/shipments/${id}`).set(as('shipper')).expect(200)).body;
    expect(s.status).toBe('DELIVERED');
    expect(s.incidents.length).toBe(4);
  });

  it('reports the margin per job after gateway, messaging, incident and ops costs', async () => {
    const m = (await request(http).get('/api/v1/ops/margins?days=60').set(as('dispatcher')).expect(200)).body;
    expect(m.totals.jobs).toBeGreaterThan(0);
    const r = m.rows[0];
    const expected = r.fee - r.gateway - r.messaging - r.incidentCost - r.ops;
    expect(Math.abs(r.contribution - expected)).toBeLessThan(0.002);
    expect(m.costs.opsPerJob).toBe(5);
    // Rows come loss-makers first.
    expect(m.rows.every((x: any, i: number) => i === 0 || m.rows[i - 1].contribution <= x.contribution)).toBe(true);
    await request(http).get('/api/v1/ops/margins').set(as('shipper')).expect(403);
  });
});
