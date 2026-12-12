/* DEMO data for local development and CI tests only. Never run it on production: it wipes every table first.
   Pilot corridor (Muscat · Barka · Sohar). All names are fictional. Run: npm run seed:demo */
import { Company, PrismaClient, ShipmentStatus as S, User, Vehicle } from '@prisma/client';
import { priceQuote } from '../src/common/pricing';
import { WaybillService } from '../src/waybill/waybill.service';

const prisma = new PrismaClient();
const day = 86_400_000;
const at = (days: number, hour = 8) => { const d = new Date(Date.now() + days * day); d.setHours(hour, 0, 0, 0); return d; };

async function main() {
  await prisma.$transaction([
    prisma.shipmentCharge.deleteMany(), prisma.registrationDocument.deleteMany(), prisma.registration.deleteMany(), prisma.compliancePolicy.deleteMany(), prisma.locationPing.deleteMany(), prisma.apiCall.deleteMany(), prisma.apiClient.deleteMany(),
    prisma.auditLog.deleteMany(), prisma.notification.deleteMany(), prisma.device.deleteMany(), prisma.payment.deleteMany(), prisma.payout.deleteMany(), prisma.invoice.deleteMany(),
    prisma.incidentUpdate.deleteMany(), prisma.incident.deleteMany(), prisma.proofOfDelivery.deleteMany(), prisma.shipmentEvent.deleteMany(), prisma.quote.deleteMany(),
    prisma.shipment.deleteMany(), prisma.document.deleteMany(), prisma.vehicle.deleteMany(),
    prisma.otpCode.deleteMany(), prisma.user.deleteMany(), prisma.company.deleteMany(),
  ]);

  await prisma.user.create({ data: { phone: '+96890000001', name: 'Huda Al Rawahi', role: 'DISPATCHER' } });
  await prisma.user.create({ data: { phone: '+96890000002', name: 'Platform Admin', role: 'ADMIN' } });

  const shippers = await Promise.all([
    ['Al Noor Building Materials', 'Barka', '+96890000010', 'Ahmed Al Hinai'],
    ['Gulf Pipe Trading', 'Sohar', '+96890000011', 'Rashid Al Kindi'],
    ['Majan Blocks', 'Muscat', '+96890000012', 'Salim Al Amri'],
  ].map(([name, city, phone, person], i) => prisma.company.create({ data: {
    type: 'SHIPPER', name, city, crNumber: `1${i}23456`, status: 'APPROVED', creditLimit: 2000,
    users: { create: { phone, name: person, role: 'SHIPPER' } },
  } })));

  const carrierDefs = [
    { name: 'Al Hajar Transport', city: 'Barka', rating: 4.8, drivers: [['+96890000020', 'Saif Al Balushi'], ['+96890000021', 'Imran Khan']],
      vehicles: [['DYNA', '4521 MA', 7], ['DYNA', '7710 MA', 7], ['PICKUP', '3302 BR', 1.5]], insuranceDays: 200 },
    { name: 'Batinah Haulage', city: 'Sohar', rating: 4.6, drivers: [['+96890000022', 'Yousuf Al Maqbali']],
      vehicles: [['CAR_CARRIER', '9001 SH', 20], ['DYNA', '9002 SH', 7]], insuranceDays: 120 },
    { name: 'Sur Line Carriers', city: 'Muscat', rating: 4.5, drivers: [['+96890000023', 'Ravi Menon']],
      vehicles: [['PICKUP', '5150 MS', 1.5]], insuranceDays: 25 },
  ] as const;
  const carriers: (Company & { users: User[]; vehicles: Vehicle[] })[] = [];
  for (const [i, c] of carrierDefs.entries()) {
    const co = await prisma.company.create({ data: {
      type: 'CARRIER', name: c.name, city: c.city, crNumber: `2${i}23456`, rating: c.rating, status: 'APPROVED',
      licenseNo: `LTL-${4410 + i}`, licenseExpiry: new Date(Date.now() + (300 + i * 40) * day),
      // MD 114/2021: contracts within licence validity (the third carrier has none yet, to show the warning).
      ...(i < 2 ? { contractNo: `RHL-C-${2026}-${String(i + 1).padStart(3, '0')}`, contractStart: new Date(Date.now() - 60 * day), contractEnd: new Date(Date.now() + 280 * day) } : {}),
      users: { create: [{ phone: `+9689000003${i}`, name: `${c.name} Admin`, role: 'CARRIER_ADMIN' },
        ...c.drivers.map(([phone, name], k) => ({ phone, name, role: 'DRIVER' as const,
          ...(i === 2 ? {} : { trainingCompletedAt: new Date(Date.now() - (40 + k * 9) * day), trainingRef: `TRN-${100 + i * 10 + k}` }) }))] },
      vehicles: { create: c.vehicles.map(([truckType, plate, capacityT]) => ({ truckType, plate, capacityT })) },
      documents: { create: [
        { kind: 'CR', status: 'APPROVED', number: `2${i}23456` },
        { kind: 'INSURANCE', status: 'APPROVED', expiresAt: at(c.insuranceDays) },
        { kind: 'NAQL_CARD', status: 'APPROVED', expiresAt: at(300) },
      ] },
    }, include: { users: true, vehicles: true } });
    // Vehicle operating cards (the Sur Line pickup's card has expired, to show the check).
    for (const [k, v] of co.vehicles.entries()) await prisma.document.create({ data: { kind: 'OPERATING_CARD', vehicleId: v.id, companyId: co.id, status: 'APPROVED',
      number: `OC-${v.plate.replace(/\D/g, '')}`, expiresAt: at(i === 2 ? -12 : 150 + k * 30) } });
    carriers.push(co);
  }
  // One applicant waiting for verification.
  await prisma.company.create({ data: { type: 'CARRIER', name: 'Nizwa Dyna Services', city: 'Nizwa', status: 'PENDING',
    documents: { create: [{ kind: 'CR' }, { kind: 'INSURANCE', expiresAt: at(180) }, { kind: 'NAQL_CARD' }] } } });

  const dispatcher = (await prisma.user.findUnique({ where: { phone: '+96890000001' } }))!;
  const routes = [
    ['Barka Industrial Area, Plot 214', 'Barka', 'Sohar Industrial Estate, Gate 3', 'Sohar', 168, 'STEEL', 6, 'DYNA', 140],
    ['Sohar Auto Yard, Unit 12', 'Sohar', 'Ghala Showroom District', 'Muscat', 220, 'VEHICLES', 12, 'CAR_CARRIER', 240],
    ['Barka Industrial Area, Plot 90', 'Barka', 'Nizwa Industrial Area', 'Nizwa', 190, 'BUILDING_MATERIALS', 5, 'DYNA', 130],
    ['Ghala Industrial Area', 'Muscat', 'Barka Industrial Area', 'Barka', 75, 'PALLETISED', 1.2, 'PICKUP', 45],
  ] as const;

  const GPS: Record<string, [number, number]> = { Muscat: [23.588, 58.383], Barka: [23.679, 57.886], Sohar: [24.347, 56.709], Nizwa: [22.933, 57.533] };
  const CONSIGN: Record<string, object> = {
    STEEL: { cargoDescription: 'Rebar bundles, 12 m', cargoMarks: 'Mill tags, blue paint mark', packages: 12, packageType: 'bundles', declaredValue: 4200 },
    VEHICLES: { cargoDescription: 'Passenger cars, new', cargoMarks: 'VIN on windscreen', packages: 4, packageType: 'vehicles', declaredValue: 38000 },
    BUILDING_MATERIALS: { cargoDescription: 'Cement bags 50 kg on pallets', cargoMarks: 'Supplier label, pallet no.', packages: 8, packageType: 'pallets', declaredValue: 900 },
    PALLETISED: { cargoDescription: 'Boxed fittings on pallets', cargoMarks: 'Carton labels', packages: 2, packageType: 'pallets', declaredValue: 650 },
  };
  const RECIPIENT: Record<string, string> = { Sohar: 'Sohar Industrial Estate Stores', Muscat: 'Ghala Showroom', Nizwa: 'Nizwa Builders Depot', Barka: 'Barka Warehouse' };
  const docs = new WaybillService(null as any, null as any, null as any);
  let docNo = 0;
  let ref = 1001;
  const mk = async (r: (typeof routes)[number], shipperIdx: number, status: S, dayOffset: number) => {
    const [pa, pc, da, dc, km, cargo, w, truck, cost] = r;
    const carrier = carriers.find((c) => c.vehicles.some((v) => v.truckType === truck))!;
    const vehicle = carrier.vehicles.find((v) => v.truckType === truck)!;
    const driver = carrier.users.find((u) => u.role === 'DRIVER')!;
    const shipperUser = await prisma.user.findFirst({ where: { companyId: shippers[shipperIdx].id } });
    const order: S[] = ['REQUESTED', 'QUOTED', 'BOOKED', 'ASSIGNED', 'AT_PICKUP', 'LOADED', 'IN_TRANSIT', 'AT_DROPOFF', 'DELIVERED'];
    const reached = order.slice(0, order.indexOf(status) + 1);
    const pickupAt = at(dayOffset, 7);
    const p = priceQuote(cost, 0.12);
    const s = await prisma.shipment.create({ data: {
      ref: `RHL-${ref++}`, status, shipperId: shippers[shipperIdx].id, pickupAddress: pa, pickupCity: pc,
      dropAddress: da, dropCity: dc, distanceKm: km, cargoType: cargo, weightT: w, truckType: truck, pickupAt,
      contactName: shipperUser!.name, contactPhone: shipperUser!.phone, createdAt: new Date(pickupAt.getTime() - 2 * day),
      ...CONSIGN[cargo], consigneeName: RECIPIENT[dc] ?? 'Site store', consigneePhone: '+96891000000', expectedDeliveryAt: new Date(pickupAt.getTime() + 6 * 3600_000), payer: 'SENDER',
      dispatcherId: reached.includes('QUOTED') ? dispatcher.id : null,
      carrierId: reached.includes('BOOKED') ? carrier.id : null,
      driverId: reached.includes('ASSIGNED') ? driver.id : null,
      vehicleId: reached.includes('ASSIGNED') ? vehicle.id : null,
      ...(status === 'IN_TRANSIT' ? { lastLat: 23.95, lastLng: 57.38, lastLocationAt: new Date() } : {}),
      ...(status === 'DELIVERED' && dayOffset < -2 ? { rating: 5 - (dayOffset % 2 === 0 ? 1 : 0) } : {}),
    } });
    const eventTimes: Record<string, Date> = {
      REQUESTED: new Date(pickupAt.getTime() - 2 * day), QUOTED: new Date(pickupAt.getTime() - 2 * day + 1800_000),
      BOOKED: new Date(pickupAt.getTime() - 1.5 * day), ASSIGNED: new Date(pickupAt.getTime() - day),
      AT_PICKUP: new Date(pickupAt.getTime() + 18 * 60_000), LOADED: new Date(pickupAt.getTime() + 65 * 60_000),
      IN_TRANSIT: new Date(pickupAt.getTime() + 80 * 60_000), AT_DROPOFF: new Date(pickupAt.getTime() + 4 * 3600_000),
      DELIVERED: new Date(pickupAt.getTime() + 4.5 * 3600_000),
    };
    for (const st of reached) await prisma.shipmentEvent.create({ data: { shipmentId: s.id, status: st, at: eventTimes[st] } });
    // Tracking log: a GPS point every 6 minutes from loading to drop-off (or to now, for live jobs).
    if (reached.includes('IN_TRANSIT')) {
      const a = GPS[pc], b = GPS[dc];
      const t0 = eventTimes.LOADED.getTime(), t1 = status === 'IN_TRANSIT' ? Math.min(Date.now(), t0 + 3 * 3600_000) : eventTimes.AT_DROPOFF.getTime();
      const span = eventTimes.AT_DROPOFF.getTime() - t0, pts = [];
      for (let t = t0; t <= t1; t += 6 * 60_000) {
        const f = Math.min(1, (t - t0) / span), wob = Math.sin(f * Math.PI * 3) * 0.02;
        pts.push({ driverId: driver.id, vehicleId: vehicle.id, shipmentId: s.id, lat: a[0] + (b[0] - a[0]) * f + wob, lng: a[1] + (b[1] - a[1]) * f - wob,
          speedKmh: f > 0 && f < 1 ? 70 + Math.round(Math.sin(t / 7e5) * 15) : 0, at: new Date(t) });
      }
      await prisma.locationPing.createMany({ data: pts });
      if (status === 'IN_TRANSIT' && pts.length) {
        const l = pts[pts.length - 1];
        await prisma.shipment.update({ where: { id: s.id }, data: { lastLat: l.lat, lastLng: l.lng, lastLocationAt: l.at } });
      }
    }
    if (reached.includes('QUOTED')) {
      await prisma.quote.create({ data: { shipmentId: s.id, carrierId: carrier.id, carrierCost: p.carrierCost, takeRate: p.takeRate,
        price: p.price, vat: p.vat, total: p.total, arrivalFrom: pickupAt, arrivalTo: new Date(pickupAt.getTime() + 2 * 3600_000),
        validUntil: new Date(Date.now() + 8 * 3600_000), status: reached.includes('BOOKED') ? 'ACCEPTED' : 'SENT' } });
    }
    // Transport document (Article 20 bis), issued at loading and frozen.
    if (reached.includes('LOADED')) {
      const no = `TD-${eventTimes.LOADED.getFullYear()}-${String(++docNo).padStart(6, '0')}`;
      await prisma.shipment.update({ where: { id: s.id }, data: { waybillNo: no, waybillIssuedAt: eventTimes.LOADED, waybillPlace: pc, naqlStatus: 'NOT_CONNECTED',
        carrierReservations: docNo % 5 === 0 ? 'Two pallets with torn shrink-wrap; contents not checked.' : null } });
      const full = await prisma.shipment.findUniqueOrThrow({ where: { id: s.id }, include: { shipper: true, carrier: true, vehicle: true, driver: { select: { id: true, name: true } }, quotes: { where: { status: 'ACCEPTED' } }, pod: true, charges: true } });
      await prisma.shipment.update({ where: { id: s.id }, data: { waybillSnapshot: JSON.parse(JSON.stringify(docs.build(full))) } });
      if (docNo % 4 === 0) await prisma.shipmentCharge.create({ data: { shipmentId: s.id, label: 'Waiting time (2 h)', amount: 10 } });
    }
    if (status === 'DELIVERED') {
      await prisma.shipment.update({ where: { id: s.id }, data: { updatedAt: eventTimes.DELIVERED } });
      await prisma.proofOfDelivery.create({ data: { shipmentId: s.id, receivedBy: 'Store keeper', signedAt: eventTimes.DELIVERED } });
      await prisma.invoice.create({ data: { number: `INV-2026-${String(ref).padStart(5, '0')}`, shipmentId: s.id, subtotal: p.price, vat: p.vat, total: p.total,
        dueDate: new Date(eventTimes.DELIVERED.getTime() + 7 * day), status: dayOffset < -7 ? 'PAID' : 'ISSUED', paidAt: dayOffset < -7 ? new Date(eventTimes.DELIVERED.getTime() + 6 * day) : null, issuedAt: eventTimes.DELIVERED } });
      await prisma.payout.create({ data: { shipmentId: s.id, carrierId: carrier.id, amount: p.carrierCost,
        scheduledOn: new Date(eventTimes.DELIVERED.getTime() + 7 * day), status: dayOffset < -7 ? 'PAID' : 'SCHEDULED', paidAt: dayOffset < -7 ? new Date(eventTimes.DELIVERED.getTime() + 7 * day) : null } });
    }
  };

  // Earlier months (illustrative growth curve for the demo), then this month, live jobs and a queue.
  const perMonth = [3, 5, 7, 10, 14];
  for (let m = 5; m >= 1; m--) {
    for (let i = 0; i < perMonth[5 - m]; i++) {
      const now = new Date();
      const target = new Date(now.getFullYear(), now.getMonth() - m, 2 + ((i * 2) % 24), 7);
      await mk(routes[i % 4], i % 3, 'DELIVERED', Math.round((target.getTime() - now.getTime()) / day));
    }
  }
  for (let i = 0; i < 8; i++) await mk(routes[i % 4], i % 3, 'DELIVERED', -1 - i);
  await mk(routes[0], 0, 'IN_TRANSIT', 0);
  await mk(routes[1], 1, 'ASSIGNED', 1);
  await mk(routes[2], 2, 'BOOKED', 2);
  await mk(routes[0], 0, 'QUOTED', 2);
  await mk(routes[3], 2, 'REQUESTED', 2);
  await mk(routes[1], 1, 'REQUESTED', 3);
  const shipperUser = await prisma.user.findUnique({ where: { phone: '+96890000010' } });
  await prisma.notification.createMany({ data: [
    { userId: shipperUser!.id, title: 'Your quote is ready', body: 'RHL-1012 Barka → Sohar. Review and approve to book.' },
    { userId: shipperUser!.id, title: 'On the way', body: 'RHL-1009 Barka → Sohar is in transit', readAt: new Date() },
  ] });
  console.log('Seeded demo data. Log in with OTP 123456:');
  console.log('  Dispatcher +96890000001 · Admin +96890000002 · Shipper +96890000010 · Carrier admin +96890000030 · Driver +96890000020');
}

main().finally(() => prisma.$disconnect());
