/* Removes the sample data that demo-seed.ts loaded (fictional companies, people, shipments, invoices, GPS logs...)
   and keeps everything real. Dry run by default: it only prints what it would delete.

     npx ts-node prisma/purge-demo.ts           # dry run, prints counts
     npx ts-node prisma/purge-demo.ts --apply   # deletes, in one transaction

   Demo rows are found by the exact phone numbers and company names/CR numbers the demo seed uses. Any shipment that
   touches a demo company, driver or truck goes too (it cannot exist without them); the dry run lists those that belong
   to a real company so they can be checked first. It refuses to run if no real admin account would be left. */
import { Prisma, PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const APPLY = process.argv.includes('--apply');

const DEMO_PHONES = ['+96890000001', '+96890000002', '+96890000010', '+96890000011', '+96890000012',
  '+96890000020', '+96890000021', '+96890000022', '+96890000023', '+96890000030', '+96890000031', '+96890000032'];
const DEMO_COMPANIES: [string, string | null][] = [
  ['Al Noor Building Materials', '1023456'], ['Gulf Pipe Trading', '1123456'], ['Majan Blocks', '1223456'],
  ['Al Hajar Transport', '2023456'], ['Batinah Haulage', '2123456'], ['Sur Line Carriers', '2223456'], ['Nizwa Dyna Services', null],
];

async function main() {
  const companies = await prisma.company.findMany({ where: { OR: DEMO_COMPANIES.map(([name, crNumber]) => ({ name, crNumber })) }, select: { id: true, name: true } });
  const coIds = companies.map((c) => c.id);
  const users = await prisma.user.findMany({ where: { OR: [{ phone: { in: DEMO_PHONES } }, { companyId: { in: coIds } }] }, select: { id: true, phone: true, role: true } });
  const userIds = users.map((u) => u.id);
  const vehicles = await prisma.vehicle.findMany({ where: { carrierId: { in: coIds } }, select: { id: true } });
  const vIds = vehicles.map((v) => v.id);
  const shipments = await prisma.shipment.findMany({
    where: { OR: [{ shipperId: { in: coIds } }, { carrierId: { in: coIds } }, { driverId: { in: userIds } }, { vehicleId: { in: vIds } }] },
    select: { id: true, ref: true, shipperId: true },
  });
  const shIds = shipments.map((s) => s.id);
  const mixed = shipments.filter((s) => !coIds.includes(s.shipperId));
  const invoices = await prisma.invoice.findMany({ where: { shipmentId: { in: shIds } }, select: { id: true } });
  const invIds = invoices.map((i) => i.id);

  const realAdmins = await prisma.user.count({ where: { role: 'ADMIN', active: true, id: { notIn: userIds } } });
  console.log(`Demo companies: ${companies.length} (${companies.map((c) => c.name).join(', ') || 'none'})`);
  console.log(`Demo users: ${users.length} · vehicles: ${vehicles.length} · shipments: ${shipments.length} · invoices: ${invoices.length}`);
  if (mixed.length) console.log(`Real shippers' shipments that used a demo carrier/driver and will be removed: ${mixed.map((s) => s.ref).join(', ')}`);
  console.log(`Active admin accounts that stay: ${realAdmins}`);
  if (!companies.length && !users.length) return console.log('No demo data found.');
  if (!APPLY) return console.log('Dry run only. Run again with --apply to delete.');
  if (realAdmins === 0) throw new Error('Stopped: no real admin account would remain. Create your own admin first (Ops > Data manager > Users, or BOOTSTRAP_ADMIN_* + prisma db seed).');

  const inS = { shipmentId: { in: shIds } };
  const ops: Prisma.PrismaPromise<unknown>[] = [
    prisma.payment.deleteMany({ where: { invoiceId: { in: invIds } } }),
    prisma.invoice.deleteMany({ where: inS }),
    prisma.payout.deleteMany({ where: { OR: [inS, { carrierId: { in: coIds } }] } }),
    prisma.incidentUpdate.deleteMany({ where: { incident: inS } }),
    prisma.incident.deleteMany({ where: inS }),
    prisma.proofOfDelivery.deleteMany({ where: inS }),
    prisma.shipmentCharge.deleteMany({ where: inS }),
    prisma.shipmentEvent.deleteMany({ where: inS }),
    prisma.quote.deleteMany({ where: { OR: [inS, { carrierId: { in: coIds } }] } }),
    prisma.promotionRedemption.deleteMany({ where: { OR: [inS, { companyId: { in: coIds } }] } }),
    prisma.locationPing.deleteMany({ where: { OR: [inS, { driverId: { in: userIds } }, { vehicleId: { in: vIds } }] } }),
    prisma.shipment.deleteMany({ where: { id: { in: shIds } } }),
    prisma.document.deleteMany({ where: { OR: [{ companyId: { in: coIds } }, { userId: { in: userIds } }, { vehicleId: { in: vIds } }] } }),
    prisma.vehicle.deleteMany({ where: { id: { in: vIds } } }),
    // Records that only point at a demo person keep their history but lose the link.
    prisma.shipmentEvent.updateMany({ where: { actorId: { in: userIds } }, data: { actorId: null } }),
    prisma.shipment.updateMany({ where: { dispatcherId: { in: userIds } }, data: { dispatcherId: null } }),
    prisma.incident.updateMany({ where: { raisedById: { in: userIds } }, data: { raisedById: null } }),
    prisma.incident.updateMany({ where: { ownerId: { in: userIds } }, data: { ownerId: null } }),
    prisma.incidentUpdate.updateMany({ where: { authorId: { in: userIds } }, data: { authorId: null } }),
    prisma.notification.deleteMany({ where: { userId: { in: userIds } } }),
    prisma.device.deleteMany({ where: { userId: { in: userIds } } }),
    prisma.broadcastMessage.deleteMany({ where: { userId: { in: userIds } } }),
    prisma.otpCode.deleteMany({ where: { phone: { in: users.map((u) => u.phone) } } }),
    prisma.user.deleteMany({ where: { id: { in: userIds } } }),
    prisma.company.deleteMany({ where: { id: { in: coIds } } }),
  ];
  await prisma.$transaction(ops);
  console.log('Demo data removed.');
}

main().catch((e) => { console.error(e.message ?? e); process.exit(1); }).finally(() => prisma.$disconnect());
