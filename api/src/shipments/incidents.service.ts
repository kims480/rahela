import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { IncidentStatus, IncidentType, Prisma, Role, ShipmentStatus as S } from '@prisma/client';
import { AuditService } from '../common/audit.service';
import { AuthUser } from '../common/auth';
import { PrismaService } from '../common/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ShipmentsService } from './shipments.service';

/** Types that dispute the delivered goods; raised at or after delivery they hold the carrier payout. */
const DISPUTE_TYPES: IncidentType[] = ['DAMAGE', 'SHORTAGE', 'REFUSED'];
const DEFAULT_SEVERITY: Record<IncidentType, string> = { ACCIDENT: 'HIGH', BREAKDOWN: 'HIGH', DAMAGE: 'MEDIUM', SHORTAGE: 'MEDIUM', REFUSED: 'MEDIUM', DELAY: 'LOW', OTHER: 'LOW' };
/** Shippers may dispute a delivery for this long. */
const DISPUTE_WINDOW_DAYS = 7;
const OPEN: IncidentStatus[] = ['OPEN', 'IN_REVIEW'];

export interface RaiseIncident { type: IncidentType; description: string; severity?: string; photoUrls?: string[]; lat?: number; lng?: number }
export interface UpdateIncident { status?: IncidentStatus; ownerId?: string | null; note?: string; outcome?: string; resolution?: string; severity?: string }

export const incidentInclude = {
  shipment: { select: { id: true, ref: true, status: true, pickupCity: true, dropCity: true, pickupAt: true,
    shipper: { select: { id: true, name: true } }, carrier: { select: { id: true, name: true } },
    driver: { select: { id: true, name: true, phone: true } }, vehicle: { select: { plate: true } }, payout: { select: { id: true, status: true, amount: true } } } },
  raisedBy: { select: { id: true, name: true, role: true } },
  owner: { select: { id: true, name: true } },
  updates: { orderBy: { at: 'asc' as const }, include: { author: { select: { id: true, name: true, role: true } } } },
} satisfies Prisma.IncidentInclude;

/**
 * Incidents and disputes (blueprint §6 Incident, §9 guards):
 * anyone on the job can report a problem with photos; operations own it to a resolution.
 * A dispute after delivery moves the shipment to DISPUTED and holds the payout. Resolving records the outcome only:
 * no deduction or refund happens automatically.
 */
@Injectable()
export class IncidentsService {
  constructor(private prisma: PrismaService, private shipments: ShipmentsService, private audit: AuditService, private notify: NotificationsService) {}

  async raise(shipmentId: string, u: AuthUser, input: RaiseIncident, tx?: Prisma.TransactionClient) {
    const s = await this.prisma.shipment.findUnique({ where: { id: shipmentId }, include: { pod: true } });
    if (!s) throw new NotFoundException();
    this.shipments.assertCanSee(s, u);
    if (u.role === Role.DRIVER && s.driverId !== u.sub) throw new ForbiddenException('Only the assigned driver can report on this job');
    if ([S.REQUESTED, S.QUOTED, S.NO_CARRIER, S.EXPIRED, S.CANCELLED].includes(s.status as any)) {
      throw new BadRequestException('Problems can be reported once the job is booked. Cancel the request instead.');
    }
    const delivered = s.status === S.DELIVERED || s.status === S.DISPUTED;
    const dispute = delivered && DISPUTE_TYPES.includes(input.type);
    if (dispute && u.role === Role.SHIPPER && s.pod && Date.now() - s.pod.signedAt.getTime() > DISPUTE_WINDOW_DAYS * 86_400_000) {
      throw new BadRequestException(`Disputes can be raised within ${DISPUTE_WINDOW_DAYS} days of delivery. Contact support.`);
    }
    const severity = input.severity ?? DEFAULT_SEVERITY[input.type];
    const run = async (t: Prisma.TransactionClient) => {
      const n = await t.incident.count();
      const inc = await t.incident.create({ data: {
        ref: `INC-${String(n + 1).padStart(4, '0')}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
        shipmentId, type: input.type, severity, dispute, description: input.description, photoUrls: input.photoUrls ?? [],
        lat: input.lat ?? null, lng: input.lng ?? null, raisedById: u.sub, raisedByRole: u.role,
        updates: { create: { authorId: u.sub, status: 'OPEN', note: input.description } },
      } });
      await t.shipmentEvent.create({ data: { shipmentId, status: s.status, kind: 'INCIDENT', note: `${inc.ref} ${input.type.toLowerCase()}: ${input.description}`, photoUrls: input.photoUrls ?? [], actorId: u.sub, lat: input.lat, lng: input.lng } });
      if (dispute) {
        if (s.status === S.DELIVERED) await this.shipments.move(shipmentId, S.DISPUTED, u.sub, { note: `Dispute ${inc.ref}`, kind: 'INCIDENT' }, {}, t);
        await t.payout.updateMany({ where: { shipmentId, status: 'SCHEDULED' }, data: { status: 'ON_HOLD' } });
      }
      return inc;
    };
    const inc = tx ? await run(tx) : await this.prisma.$transaction(run);
    await this.audit.log(u.sub, 'incident:open', 'Incident', inc.id, { shipmentId, type: input.type, severity, dispute });
    setTimeout(() => this.notify.incidentOpened(inc.id).catch(() => undefined), 50);
    return inc;
  }

  list(filter: 'open' | 'all' | 'disputes' = 'open') {
    const where: Prisma.IncidentWhereInput = filter === 'all' ? {} : filter === 'disputes' ? { dispute: true } : { status: { in: OPEN } };
    return this.prisma.incident.findMany({ where, include: incidentInclude, orderBy: [{ createdAt: 'desc' }], take: 300 });
  }

  async one(id: string) {
    const i = await this.prisma.incident.findUnique({ where: { id }, include: incidentInclude });
    if (!i) throw new NotFoundException();
    return i;
  }

  async update(id: string, u: AuthUser, input: UpdateIncident) {
    const inc = await this.prisma.incident.findUnique({ where: { id } });
    if (!inc) throw new NotFoundException();
    const closing = input.status === 'RESOLVED' || input.status === 'REJECTED';
    if (closing && !input.resolution?.trim()) throw new BadRequestException('Write how it was resolved before closing the case');
    if (!OPEN.includes(inc.status) && input.status && OPEN.includes(input.status) && u.role !== Role.ADMIN) {
      throw new ForbiddenException('Only an admin can reopen a closed case');
    }
    if (input.ownerId) {
      const owner = await this.prisma.user.findUnique({ where: { id: input.ownerId } });
      if (!owner || (owner.role !== Role.DISPATCHER && owner.role !== Role.ADMIN)) throw new BadRequestException('Owner must be operations staff');
    }
    const parts = [
      input.status && input.status !== inc.status ? `Status ${inc.status.toLowerCase().replace('_', ' ')} → ${input.status.toLowerCase().replace('_', ' ')}` : null,
      input.ownerId !== undefined && input.ownerId !== inc.ownerId ? 'Owner changed' : null,
      input.severity && input.severity !== inc.severity ? `Severity ${input.severity.toLowerCase()}` : null,
      input.outcome ? `Outcome: ${input.outcome.toLowerCase().replace('_', ' ')}` : null,
      input.resolution ? `Resolution: ${input.resolution}` : null,
      input.note?.trim() || null,
    ].filter(Boolean);
    if (!parts.length) throw new BadRequestException('Nothing to update');
    await this.prisma.$transaction(async (tx) => {
      await tx.incident.update({ where: { id }, data: {
        status: input.status, ownerId: input.ownerId === undefined ? undefined : input.ownerId, severity: input.severity,
        outcome: input.outcome, resolution: input.resolution,
        resolvedAt: closing ? new Date() : input.status && OPEN.includes(input.status) ? null : undefined,
      } });
      await tx.incidentUpdate.create({ data: { incidentId: id, authorId: u.sub, status: input.status ?? null, note: parts.join(' · ') } });
      // Last open dispute closed: the delivery stands again and the payout is released for finance.
      if (closing && inc.dispute) {
        const others = await tx.incident.count({ where: { shipmentId: inc.shipmentId, dispute: true, status: { in: OPEN }, id: { not: id } } });
        if (!others) {
          const s = await tx.shipment.findUniqueOrThrow({ where: { id: inc.shipmentId } });
          if (s.status === S.DISPUTED) await this.shipments.move(inc.shipmentId, S.DELIVERED, u.sub, { note: `Dispute ${inc.ref} closed`, kind: 'INCIDENT' }, {}, tx);
          await tx.payout.updateMany({ where: { shipmentId: inc.shipmentId, status: 'ON_HOLD' }, data: { status: 'SCHEDULED' } });
        }
      }
    });
    await this.audit.log(u.sub, `incident:${input.status ?? 'note'}`, 'Incident', id, input);
    return this.one(id);
  }
}
