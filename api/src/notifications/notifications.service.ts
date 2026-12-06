import { Injectable, Logger } from '@nestjs/common';
import { Role, ShipmentStatus as S } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';

/**
 * In-app notifications, plus a push hook. Push is logged in development;
 * set up Firebase Cloud Messaging (FCM) and implement `push()` for production.
 */
@Injectable()
export class NotificationsService {
  private log = new Logger('Notify');
  constructor(private prisma: PrismaService) {}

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
    const s = await this.prisma.shipment.findUnique({ where: { id: shipmentId }, include: { driver: true } });
    if (!s) return;
    const route = `${s.pickupCity} → ${s.dropCity}`;
    const link = `/shipments/${s.id}`;
    const shipper = () => this.usersOf(s.shipperId);
    const carrier = (roles?: Role[]) => this.usersOf(s.carrierId, roles);
    switch (status) {
      case S.REQUESTED:
        return this.send(await this.staff(), `New request ${s.ref}`, `${route}, needs a quote`, `/ops?select=${s.id}`);
      case S.QUOTED:
        return this.send(await shipper(), 'Your quote is ready', `${s.ref} ${route}. Review and approve to book.`, link);
      case S.BOOKED:
        await this.send(await this.staff(), `Quote accepted ${s.ref}`, `${route} is booked`, `/ops?select=${s.id}`);
        return this.send(await carrier([Role.DRIVER, Role.CARRIER_ADMIN]), `New job offer ${s.ref}`, `${route}. Accept it in the app.`, `/jobs/${s.id}`);
      case S.ASSIGNED:
        await this.send(await shipper(), 'Truck confirmed', `${s.ref}: ${s.driver?.name ?? 'driver'} is assigned`, link);
        return this.send(s.driverId ? [s.driverId] : [], `Job ${s.ref} assigned to you`, route, `/jobs/${s.id}`);
      case S.AT_PICKUP: return this.send(await shipper(), 'Truck at pickup', `${s.ref} driver has arrived`, link);
      case S.LOADED: return this.send(await shipper(), 'Cargo loaded', `${s.ref} loaded with photos`, link);
      case S.IN_TRANSIT: return this.send(await shipper(), 'On the way', `${s.ref} ${route} is in transit`, link);
      case S.AT_DROPOFF: return this.send(await shipper(), 'Arrived at drop-off', `${s.ref} truck is at the destination`, link);
      case S.DELIVERED:
        await this.send(await carrier([Role.CARRIER_ADMIN]), `Delivered ${s.ref}`, 'Payout scheduled within 7 days', `/carrier/payouts`);
        return this.send(await shipper(), 'Delivered', `${s.ref} delivered with signed proof. Invoice issued.`, link);
      case S.CANCELLED:
        return this.send([...(await shipper()), ...(await carrier()), ...(await this.staff())], `Cancelled ${s.ref}`, route, link);
    }
  }
}
