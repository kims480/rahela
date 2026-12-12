import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { CargoType, Prisma, Role, ShipmentStatus as S, TruckType } from '@prisma/client';
import { AuditService } from '../common/audit.service';
import { AuthUser } from '../common/auth';
import { priceQuote } from '../common/pricing';
import { PromotionsService } from '../marketing/promotions';
import { PrismaService } from '../common/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ComplianceService } from '../compliance/compliance.service';
import { WaybillService } from '../waybill/waybill.service';

/** Allowed status moves. Anything else is rejected. */
export const FLOW: Record<S, S[]> = {
  REQUESTED: [S.QUOTED, S.NO_CARRIER, S.EXPIRED, S.CANCELLED],
  NO_CARRIER: [S.REQUESTED, S.QUOTED, S.EXPIRED, S.CANCELLED],
  QUOTED: [S.BOOKED, S.REQUESTED, S.EXPIRED, S.CANCELLED],
  BOOKED: [S.ASSIGNED, S.CANCELLED],
  // Back to BOOKED when the driver declines; ASSIGNED -> AT_PICKUP stays for app versions without "On my way".
  ASSIGNED: [S.EN_ROUTE, S.AT_PICKUP, S.BOOKED, S.CANCELLED],
  EN_ROUTE: [S.AT_PICKUP, S.BOOKED, S.CANCELLED],
  AT_PICKUP: [S.LOADED, S.CANCELLED],
  LOADED: [S.IN_TRANSIT],
  IN_TRANSIT: [S.AT_DROPOFF],
  AT_DROPOFF: [S.DELIVERED],
  // A damage, shortage or refusal case after delivery; back to DELIVERED when every such case is closed.
  DELIVERED: [S.DISPUTED],
  DISPUTED: [S.DELIVERED],
  CANCELLED: [],
  EXPIRED: [],
};

/** Milestones a driver may record, in order. DELIVERED needs a POD (see deliver()). */
export const DRIVER_STEPS: S[] = [S.EN_ROUTE, S.AT_PICKUP, S.LOADED, S.IN_TRANSIT, S.AT_DROPOFF];
/** A driver is on the job (GPS kept, counted as live). */
export const ACTIVE_STATUSES: S[] = [S.ASSIGNED, S.EN_ROUTE, S.AT_PICKUP, S.LOADED, S.IN_TRANSIT, S.AT_DROPOFF];
/** Completed jobs for revenue and reports (a dispute does not undo the delivery). */
export const DONE_STATUSES: S[] = [S.DELIVERED, S.DISPUTED];
/** Requests not booked this long after their pickup time expire. */
const EXPIRE_AFTER_H = 24;

export interface CreateShipmentInput {
  pickupAddress: string; pickupCity: string; pickupLat?: number; pickupLng?: number;
  dropAddress: string; dropCity: string; dropLat?: number; dropLng?: number;
  cargoType: CargoType; cargoNotes?: string; weightT: number; truckType: TruckType;
  pickupAt: string; photoUrls?: string[]; contactName?: string; contactPhone?: string; promoCode?: string;
}

export const shipmentInclude = {
  shipper: { select: { id: true, name: true } },
  carrier: { select: { id: true, name: true, rating: true } },
  driver: { select: { id: true, name: true, phone: true } },
  vehicle: { select: { id: true, plate: true, truckType: true } },
  dispatcher: { select: { id: true, name: true, phone: true } },
  quotes: { orderBy: { createdAt: 'desc' as const } },
  events: { orderBy: { at: 'asc' as const } },
  pod: true,
  invoice: true,
  incidents: { orderBy: { createdAt: 'desc' as const }, select: { id: true, ref: true, type: true, severity: true, status: true, dispute: true,
    description: true, photoUrls: true, raisedByRole: true, outcome: true, resolution: true, createdAt: true, resolvedAt: true } },
} satisfies Prisma.ShipmentInclude;

/** PRD FR-013/FR-015: maximum load per vehicle category, in tonnes. */
export const TRUCK_MAX_T: Record<TruckType, number> = { PICKUP: 1.5, DYNA: 7, CAR_CARRIER: 20 };

const PAYOUT_DAYS = 7;
const INVOICE_TERMS_DAYS = 7;
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);

@Injectable()
export class ShipmentsService implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  onModuleInit() {
    if (process.env.NODE_ENV === 'test') return;
    const run = () => this.expireStale().then((n) => n && new Logger('Shipments').log(`${n} unbooked requests expired`)).catch(() => undefined);
    setTimeout(run, 90_000).unref();
    this.timer = setInterval(run, 3_600_000);
    this.timer.unref();
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  constructor(private promos: PromotionsService, private compliance: ComplianceService, private waybill: WaybillService, private prisma: PrismaService, private audit: AuditService, private notify: NotificationsService) {}

  async get(id: string, user: AuthUser) {
    const s = await this.prisma.shipment.findUnique({ where: { id }, include: shipmentInclude });
    if (!s) throw new NotFoundException();
    this.assertCanSee(s, user);
    if (user.role === Role.DRIVER || user.role === Role.CARRIER_ADMIN) {
      // Carriers see their payment, never the customer price or invoice.
      return {
        ...s,
        invoice: null,
        quotes: s.quotes.filter((q) => q.status === 'ACCEPTED')
          .map((q) => ({ ...q, price: null, vat: null, total: null, takeRate: null })),
      };
    }
    return s;
  }

  assertCanSee(s: { shipperId: string; carrierId: string | null; driverId: string | null; status: S }, u: AuthUser) {
    if (u.role === Role.ADMIN || u.role === Role.DISPATCHER) return;
    if (u.role === Role.SHIPPER && s.shipperId === u.companyId) return;
    if (u.role === Role.CARRIER_ADMIN && s.carrierId === u.companyId) return;
    if (u.role === Role.DRIVER && (s.driverId === u.sub || (s.status === S.BOOKED && s.carrierId === u.companyId))) return;
    throw new ForbiddenException();
  }

  async move(id: string, to: S, actorId: string | null, extra: Partial<Prisma.ShipmentEventUncheckedCreateInput> = {},
    data: Prisma.ShipmentUncheckedUpdateInput = {}, tx: Prisma.TransactionClient = this.prisma) {
    const s = await tx.shipment.findUniqueOrThrow({ where: { id } });
    if (!FLOW[s.status].includes(to)) {
      throw new BadRequestException(`Cannot move shipment from ${s.status} to ${to}`);
    }
    // Optimistic check: only update if status is still what we read.
    const res = await tx.shipment.updateMany({ where: { id, status: s.status }, data: { ...data, status: to } as any });
    if (res.count !== 1) throw new BadRequestException('Shipment changed meanwhile, reload and retry');
    await tx.shipmentEvent.create({ data: { shipmentId: id, status: to, actorId, ...extra } as any });
    await this.audit.log(actorId, `status:${to}`, 'Shipment', id, extra);
    // Notify after the surrounding transaction commits.
    setTimeout(() => this.notify.shipmentChanged(id, to).catch(() => undefined), 50);
    return s;
  }

  // ---------- Shipper ----------
  async create(u: AuthUser, dto: CreateShipmentInput, shipperId = u.companyId) {
    if (!shipperId) throw new BadRequestException('User has no company');
    const pickupAt = new Date(dto.pickupAt);
    if (isNaN(pickupAt.getTime()) || pickupAt < new Date()) throw new BadRequestException('pickupAt must be in the future');
    const max = TRUCK_MAX_T[dto.truckType];
    if (max && dto.weightT > max) throw new BadRequestException(`${dto.weightT} t is over the ${max} t limit for this vehicle`);
    if (dto.promoCode?.trim()) {
      const r = await this.promos.evaluate(dto.promoCode, { companyId: shipperId, truckType: dto.truckType, from: dto.pickupCity, to: dto.dropCity });
      if (!r.ok) throw new BadRequestException(r.reason);
      dto = { ...dto, promoCode: r.promo.code };
    } else dto = { ...dto, promoCode: undefined };
    for (let attempt = 0; attempt < 3; attempt++) {
      const count = await this.prisma.shipment.count();
      const ref = `RHL-${1001 + count + attempt}`;
      try {
        const s = await this.prisma.shipment.create({
          data: { ...dto, pickupAt, photoUrls: dto.photoUrls ?? [], ref, shipperId,
            events: { create: { status: S.REQUESTED, actorId: u.sub } } },
          include: shipmentInclude,
        });
        await this.audit.log(u.sub, 'create', 'Shipment', s.id);
        this.notify.shipmentChanged(s.id, S.REQUESTED).catch(() => undefined);
        return s;
      } catch (e: any) {
        if (e?.code !== 'P2002') throw e;
      }
    }
    throw new BadRequestException('Could not allocate reference, retry');
  }

  listForShipper(u: AuthUser) {
    return this.prisma.shipment.findMany({ where: { shipperId: u.companyId! }, include: shipmentInclude, orderBy: { createdAt: 'desc' } });
  }

  async acceptQuote(id: string, u: AuthUser) {
    const s = await this.get(id, u);
    if (u.role !== Role.SHIPPER) throw new ForbiddenException();
    const q = s.quotes.find((x) => x.status === 'SENT');
    if (!q) throw new BadRequestException('No open quote');
    if (q.validUntil < new Date()) {
      await this.prisma.quote.update({ where: { id: q.id }, data: { status: 'EXPIRED' } });
      throw new BadRequestException('Quote expired, ask the dispatcher for a new one');
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.quote.update({ where: { id: q.id }, data: { status: 'ACCEPTED' } });
      await this.promos.redeem(tx, q, id, s.shipperId);
      await this.move(id, S.BOOKED, u.sub, {}, { carrierId: q.carrierId }, tx);
    });
    return this.get(id, u);
  }

  async declineQuote(id: string, u: AuthUser, reason?: string) {
    const s = await this.get(id, u);
    const q = s.quotes.find((x) => x.status === 'SENT');
    if (!q) throw new BadRequestException('No open quote');
    await this.prisma.$transaction(async (tx) => {
      await tx.quote.update({ where: { id: q.id }, data: { status: 'DECLINED' } });
      await this.move(id, S.REQUESTED, u.sub, { note: reason ?? 'Quote declined' }, {}, tx);
    });
    return this.get(id, u);
  }

  async cancel(id: string, u: AuthUser, reason?: string) {
    await this.get(id, u);
    await this.move(id, S.CANCELLED, u.sub, { note: reason });
    return this.get(id, u);
  }

  async rate(id: string, u: AuthUser, rating: number, comment?: string) {
    const s = await this.get(id, u);
    if (s.status !== S.DELIVERED) throw new BadRequestException('You can rate after delivery');
    if (s.rating) throw new BadRequestException('Already rated');
    await this.prisma.shipment.update({ where: { id }, data: { rating, ratingComment: comment } });
    if (s.carrierId) {
      const agg = await this.prisma.shipment.aggregate({ _avg: { rating: true }, where: { carrierId: s.carrierId, rating: { not: null } } });
      await this.prisma.company.update({ where: { id: s.carrierId }, data: { rating: Math.round((agg._avg.rating ?? rating) * 10) / 10 } });
    }
    return this.get(id, u);
  }

  /** Driver phone reports its position; stored on the driver's active shipments. */
  /**
   * Latest position on the job (shown on maps) plus one row in the tracking log per point.
   * Points are only kept while the driver is on an active job (PDPL: no off-duty tracking).
   */
  async updateLocation(u: AuthUser, lat: number, lng: number, extra: { speedKmh?: number; heading?: number; accuracyM?: number } = {}) {
    const where = { driverId: u.sub, status: { in: ACTIVE_STATUSES } };
    const jobs = await this.prisma.shipment.findMany({ where, select: { id: true, vehicleId: true } });
    if (!jobs.length) return { updated: 0 };
    const at = new Date();
    await this.prisma.$transaction([
      this.prisma.shipment.updateMany({ where: { id: { in: jobs.map((j) => j.id) } }, data: { lastLat: lat, lastLng: lng, lastLocationAt: at } }),
      this.prisma.locationPing.createMany({ data: jobs.map((j) => ({
        driverId: u.sub, vehicleId: j.vehicleId, shipmentId: j.id, lat, lng, at,
        speedKmh: extra.speedKmh ?? null, heading: extra.heading ?? null, accuracyM: extra.accuracyM ?? null,
      })) }),
    ]);
    return { updated: jobs.length };
  }

  // ---------- Dispatcher ----------
  async sendQuote(id: string, u: AuthUser, input: { carrierId: string; carrierCost: number; takeRate: number;
    arrivalFrom: string; arrivalTo: string; validHours?: number }) {
    const carrier = await this.prisma.company.findUnique({ where: { id: input.carrierId } });
    if (!carrier || carrier.type !== 'CARRIER' || carrier.status !== 'APPROVED') {
      throw new BadRequestException('Carrier must be an approved carrier company');
    }
    await this.compliance.enforce({ carrierId: carrier.id });
    const ship = await this.prisma.shipment.findUniqueOrThrow({ where: { id } });
    const promo = await this.promos.forQuote(ship, priceQuote(input.carrierCost, input.takeRate).listPrice);
    const p = priceQuote(input.carrierCost, input.takeRate, promo.discount);
    await this.prisma.$transaction(async (tx) => {
      await tx.quote.updateMany({ where: { shipmentId: id, status: 'SENT' }, data: { status: 'EXPIRED' } });
      await tx.quote.create({ data: {
        shipmentId: id, carrierId: carrier.id, carrierCost: p.carrierCost, takeRate: p.takeRate,
        price: p.price, vat: p.vat, total: p.total, discount: p.discount, promoCode: promo.code,
        arrivalFrom: new Date(input.arrivalFrom), arrivalTo: new Date(input.arrivalTo),
        validUntil: new Date(Date.now() + (input.validHours ?? 8) * 3_600_000),
      } });
      await this.move(id, S.QUOTED, u.sub, { note: `Quote OMR ${p.total.toFixed(3)} incl. VAT${promo.code ? ` · ${promo.code} −${p.discount.toFixed(3)}` : ''}` }, { dispatcherId: u.sub }, tx);
    });
    return { shipment: await this.get(id, u), breakdown: p, promo: { code: promo.code, reason: promo.reason } };
  }

  async assign(id: string, u: AuthUser, driverId: string, vehicleId: string) {
    const s = await this.prisma.shipment.findUniqueOrThrow({ where: { id } });
    const [driver, vehicle] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: driverId } }),
      this.prisma.vehicle.findUnique({ where: { id: vehicleId } }),
    ]);
    if (!driver || driver.role !== Role.DRIVER || driver.companyId !== s.carrierId) throw new BadRequestException('Driver must belong to the booked carrier');
    if (!vehicle || vehicle.carrierId !== s.carrierId) throw new BadRequestException('Vehicle must belong to the booked carrier');
    if (vehicle.truckType !== s.truckType) throw new BadRequestException(`Vehicle type ${vehicle.truckType} does not match requested ${s.truckType}`);
    const warnings = await this.compliance.enforce({ carrierId: s.carrierId, vehicleId, driverId });
    await this.move(id, S.ASSIGNED, u.sub, { note: `${driver.name} · ${vehicle.plate}${warnings.length ? ` · warning: ${warnings.join('; ')}` : ''}` }, { driverId, vehicleId });
    return this.get(id, u);
  }

  /** Driver hands an assigned job back before pickup; it returns to the carrier's offers and operations are told. */
  async declineJob(id: string, u: AuthUser, reason: string) {
    const s = await this.prisma.shipment.findUniqueOrThrow({ where: { id } });
    if (s.driverId !== u.sub) throw new ForbiddenException();
    if (s.status !== S.ASSIGNED && s.status !== S.EN_ROUTE) throw new BadRequestException('You can only hand back a job before reaching the pickup. Report a problem instead.');
    await this.move(id, S.BOOKED, u.sub, { note: `Driver declined: ${reason}`, kind: 'DRIVER_DECLINED' }, { driverId: null, vehicleId: null });
    this.notify.driverDeclined(id, reason).catch(() => undefined);
    return { ok: true };
  }

  /** Operations found no carrier: the shipper is told and the request can be reopened later. */
  async noCarrier(id: string, u: AuthUser, reason?: string) {
    await this.move(id, S.NO_CARRIER, u.sub, { note: reason ?? 'No carrier available for this date' });
    return this.get(id, u);
  }

  async reopen(id: string, u: AuthUser) {
    const s = await this.prisma.shipment.findUniqueOrThrow({ where: { id } });
    if (s.pickupAt < new Date()) throw new BadRequestException('The pickup time has passed. Ask the shipper for a new date first.');
    await this.move(id, S.REQUESTED, u.sub, { note: 'Reopened by operations' });
    return this.get(id, u);
  }

  /** Requests whose pickup time passed a day ago without a booking expire (runs hourly). */
  async expireStale(now = new Date()) {
    const cutoff = new Date(now.getTime() - EXPIRE_AFTER_H * 3_600_000);
    const stale = await this.prisma.shipment.findMany({ where: { status: { in: [S.REQUESTED, S.QUOTED, S.NO_CARRIER] }, pickupAt: { lt: cutoff } }, select: { id: true } });
    let n = 0;
    for (const s of stale) {
      try {
        await this.prisma.$transaction(async (tx) => {
          await tx.quote.updateMany({ where: { shipmentId: s.id, status: 'SENT' }, data: { status: 'EXPIRED' } });
          await this.move(s.id, S.EXPIRED, null as any, { note: `Not booked within ${EXPIRE_AFTER_H} h of the pickup time` }, {}, tx);
        });
        n++;
      } catch { /* changed meanwhile */ }
    }
    return n;
  }

  // ---------- Driver ----------
  async acceptJob(id: string, u: AuthUser, vehicleId: string) {
    const s = await this.prisma.shipment.findUniqueOrThrow({ where: { id } });
    if (s.status !== S.BOOKED || s.carrierId !== u.companyId) throw new ForbiddenException('Job not offered to you');
    return this.assign(id, u, u.sub, vehicleId);
  }

  async recordMilestone(id: string, u: AuthUser, to: S, input: { note?: string; lat?: number; lng?: number; photoUrls?: string[]; reservations?: string; reservationPhotos?: string[] }) {
    const { reservations, reservationPhotos, ...extra } = input;
    const s = await this.prisma.shipment.findUniqueOrThrow({ where: { id } });
    if (s.driverId !== u.sub) throw new ForbiddenException();
    if (!DRIVER_STEPS.includes(to)) throw new BadRequestException('Use the POD endpoint to complete delivery');
    if (to === S.LOADED && !(extra.photoUrls?.length)) throw new BadRequestException('Loading needs at least one cargo photo');
    // Blueprint: eligibility is checked again when the trip starts (a card may have expired since assignment).
    if (s.status === S.ASSIGNED) await this.compliance.enforce({ carrierId: s.carrierId, vehicleId: s.vehicleId, driverId: s.driverId });
    // Article 20 bis: no goods move without a transport document. It is issued at loading (or before departure for older jobs).
    const needsDoc = (to === S.LOADED || to === S.IN_TRANSIT) && !s.waybillNo;
    await this.prisma.$transaction(async (tx) => {
      if (needsDoc) await this.waybill.issue(tx, id, u.sub, { text: reservations, photos: reservationPhotos });
      await this.move(id, to, u.sub, { ...extra, photoUrls: extra.photoUrls ?? [] }, {}, tx);
    });
    if (needsDoc) this.waybill.toNaql(id).catch(() => undefined);
    return this.get(id, u);
  }

  async deliver(id: string, u: AuthUser, pod: { receivedBy: string; signatureUrl?: string; quantityNote?: string; damageNote?: string; photoUrls?: string[] }) {
    const s = await this.prisma.shipment.findUniqueOrThrow({ where: { id }, include: { quotes: { where: { status: 'ACCEPTED' } } } });
    if (s.driverId !== u.sub) throw new ForbiddenException();
    const q = s.quotes[0];
    if (!q) throw new BadRequestException('No accepted quote');
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.proofOfDelivery.create({ data: { shipmentId: id, ...pod, photoUrls: pod.photoUrls ?? [] } });
      await this.move(id, S.DELIVERED, u.sub, { note: `Received by ${pod.receivedBy}` }, {}, tx);
      const n = await tx.invoice.count();
      await tx.invoice.create({ data: {
        number: `INV-${now.getFullYear()}-${String(n + 1).padStart(5, '0')}`, shipmentId: id,
        subtotal: q.price, discount: q.discount, promoCode: q.promoCode, vat: q.vat, total: q.total, dueDate: addDays(now, INVOICE_TERMS_DAYS),
      } });
      await tx.payout.create({ data: { shipmentId: id, carrierId: q.carrierId, amount: q.carrierCost, scheduledOn: addDays(now, PAYOUT_DAYS) } });
    });
    return this.get(id, u);
  }
}
