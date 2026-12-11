import { Injectable, Logger } from '@nestjs/common';
import { Role, ShipmentStatus as S } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { CacheService } from '../common/cache.service';
import { MessageQueue } from './message-queue.service';

/**
 * In-app notifications, plus WhatsApp/SMS for the key shipment moments (through
 * MessagingService), plus a push hook. Push is logged in development; set up
 * Firebase Cloud Messaging (FCM) and implement `push()` for production.
 */
@Injectable()
export class NotificationsService {
  private log = new Logger('Notify');
  constructor(private prisma: PrismaService, private queue: MessageQueue, private cache: CacheService) {}

  async send(userIds: string[], title: string, body: string, link?: string) {
    const ids = [...new Set(userIds)];
    if (!ids.length) return;
    await this.prisma.notification.createMany({ data: ids.map((userId) => ({ userId, title, body, link })) });
    await this.push(ids, title, body);
  }

  private async push(userIds: string[], title: string, body: string) {
    const devices = await this.prisma.device.findMany({ where: { userId: { in: userIds } } });
    if (devices.length) this.log.log(`push x${devices.length}: ${title} - ${body}`);
  }

  /** WhatsApp/SMS to users who have not opted out. Failures never block the workflow. */
  async text(userIds: string[], ref: string, en: string, ar: string) {
    const ids = [...new Set(userIds)];
    if (!ids.length) return;
    const users = await this.prisma.user.findMany({ where: { id: { in: ids }, active: true, messaging: true }, select: { phone: true, language: true } });
    await Promise.all(users.map((u) => this.queue.update(u.phone, ref, u.language === 'ar' ? ar : en, u.language).catch(() => null)));
  }

  private async usersOf(companyId: string | null | undefined, roles?: Role[]) {
    if (!companyId) return [];
    const u = await this.prisma.user.findMany({ where: { companyId, active: true, ...(roles ? { role: { in: roles } } : {}) }, select: { id: true } });
    return u.map((x) => x.id);
  }

  private async staff() {
    const u = await this.prisma.user.findMany({ where: { role: { in: [Role.DISPATCHER, Role.ADMIN] }, active: true }, select: { id: true } });
    return u.map((x) => x.id);
  }

  /** Called after every shipment status change. */
  async shipmentChanged(shipmentId: string, status: S) {
    await this.cache.del('ops:reports', 'ops:dashboard', 'ops:kpis');
    const s = await this.prisma.shipment.findUnique({ where: { id: shipmentId }, include: { driver: true } });
    if (!s) return;
    const route = `${s.pickupCity} → ${s.dropCity}`;
    const link = `/shipments/${s.id}`;
    const shipper = () => this.usersOf(s.shipperId);
    const carrier = (roles?: Role[]) => this.usersOf(s.carrierId, roles);
    switch (status) {
      case S.REQUESTED:
        return this.send(await this.staff(), `New request ${s.ref}`, `${route}, needs a quote`, `/ops/dispatch?select=${s.id}`);
      case S.QUOTED: {
        const to = await shipper();
        await this.send(to, 'Your quote is ready', `${s.ref} ${route}. Review and approve to book.`, link);
        return this.text(to, s.ref, `Your quote for ${route} is ready. Open the app to approve it.`, `عرض السعر لرحلة ${route} جاهز. افتح التطبيق للموافقة.`);
      }
      case S.BOOKED: {
        await this.send(await this.staff(), `Quote accepted ${s.ref}`, `${route} is booked`, `/ops/dispatch?select=${s.id}`);
        const to = await carrier([Role.DRIVER, Role.CARRIER_ADMIN]);
        await this.send(to, `New job offer ${s.ref}`, `${route}. Accept it in the app.`, `/jobs/${s.id}`);
        return this.text(to, s.ref, `New job offer ${route}. Accept it in the app.`, `عرض مهمة جديد ${route}. اقبله من التطبيق.`);
      }
      case S.ASSIGNED: {
        const name = s.driver?.name ?? 'driver';
        const to = await shipper();
        await this.send(to, 'Truck confirmed', `${s.ref}: ${name} is assigned`, link);
        await this.text(to, s.ref, `Truck confirmed. Your driver is ${name}.`, `تم تأكيد الشاحنة. السائق: ${name}.`);
        const d = s.driverId ? [s.driverId] : [];
        await this.send(d, `Job ${s.ref} assigned to you`, route, `/jobs/${s.id}`);
        return this.text(d, s.ref, `Job ${route} is assigned to you.`, `تم إسناد مهمة ${route} إليك.`);
      }
      case S.AT_PICKUP: {
        const to = await shipper();
        await this.send(to, 'Truck at pickup', `${s.ref} driver has arrived`, link);
        return this.text(to, s.ref, 'The truck has arrived at pickup.', 'وصلت الشاحنة إلى موقع الاستلام.');
      }
      case S.LOADED: return this.send(await shipper(), 'Cargo loaded', `${s.ref} loaded with photos`, link);
      case S.IN_TRANSIT: {
        const to = await shipper();
        await this.send(to, 'On the way', `${s.ref} ${route} is in transit`, link);
        return this.text(to, s.ref, `Your cargo is on the way to ${s.dropCity}.`, `شحنتك في الطريق إلى ${s.dropCity}.`);
      }
      case S.AT_DROPOFF: return this.send(await shipper(), 'Arrived at drop-off', `${s.ref} truck is at the destination`, link);
      case S.DELIVERED: {
        await this.send(await carrier([Role.CARRIER_ADMIN]), `Delivered ${s.ref}`, 'Payout scheduled within 7 days', `/carrier/payouts`);
        const to = await shipper();
        await this.send(to, 'Delivered', `${s.ref} delivered with signed proof. Invoice issued.`, link);
        return this.text(to, s.ref, 'Delivered with signed proof. Your invoice is in the app.', 'تم التسليم بتوقيع المستلم. الفاتورة في التطبيق.');
      }
      case S.CANCELLED: {
        await this.send([...(await shipper()), ...(await carrier()), ...(await this.staff())], `Cancelled ${s.ref}`, route, link);
        return this.text([...(await shipper()), ...(s.driverId ? [s.driverId] : [])], s.ref, `Shipment ${route} was cancelled.`, `تم إلغاء الشحنة ${route}.`);
      }
    }
  }
}
