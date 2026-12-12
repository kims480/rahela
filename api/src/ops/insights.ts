import { Injectable } from '@nestjs/common';
import { Prisma, ShipmentStatus as S } from '@prisma/client';
import { CacheService } from '../common/cache.service';
import { PrismaService } from '../common/prisma.service';
import { ComplianceService } from '../compliance/compliance.service';
import { SettingsService } from '../settings/settings.service';
import { DONE_STATUSES } from '../shipments/shipments.service';

const H = 3_600_000;
const DAY = 24 * H;
export type Severity = 'high' | 'medium' | 'low';
export interface AttentionItem {
  kind: string; severity: Severity; title: string; detail: string; ref?: string; shipmentId?: string; link: string; at: string;
}
const RANK: Record<Severity, number> = { high: 0, medium: 1, low: 2 };
const r3 = (n: number) => Math.round(n * 1000) / 1000;
const ago = (d: Date, now: Date) => {
  const m = Math.round((now.getTime() - d.getTime()) / 60_000);
  return m < 60 ? `${m} min` : m < 48 * 60 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} days`;
};
const when = (d: Date) => d.toLocaleString('en-GB', { timeZone: 'Asia/Muscat', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/**
 * Operations "needs action" queue and the margin per job (blueprint §16 daily ops and §11 viability guard).
 */
@Injectable()
export class InsightsService {
  constructor(private prisma: PrismaService, private compliance: ComplianceService, private settings: SettingsService, private cache: CacheService) {}

  attention() { return this.cache.wrap('ops:attention', 20, () => this.attentionLive()); }

  async attentionLive(now = new Date()) {
    const sel = { id: true, ref: true, status: true, pickupAt: true, createdAt: true, pickupCity: true, dropCity: true, lastLocationAt: true,
      shipper: { select: { name: true } }, carrier: { select: { name: true } }, driver: { select: { name: true } } } satisfies Prisma.ShipmentSelect;
    const [requests, noCarrier, quoted, booked, active, incidents, docs, invoices, held, due, carriers, docReview] = await Promise.all([
      this.prisma.shipment.findMany({ where: { status: S.REQUESTED }, select: sel }),
      this.prisma.shipment.findMany({ where: { status: S.NO_CARRIER }, select: sel }),
      this.prisma.shipment.findMany({ where: { status: S.QUOTED }, select: { ...sel, quotes: { where: { status: 'SENT' }, select: { validUntil: true, total: true } } } }),
      this.prisma.shipment.findMany({ where: { status: S.BOOKED }, select: { ...sel, events: { where: { kind: 'DRIVER_DECLINED' }, orderBy: { at: 'desc' }, take: 1, select: { note: true, at: true } } } }),
      this.prisma.shipment.findMany({ where: { status: { in: [S.ASSIGNED, S.EN_ROUTE, S.AT_PICKUP, S.LOADED, S.IN_TRANSIT, S.AT_DROPOFF] } }, select: sel }),
      this.prisma.incident.findMany({ where: { status: { in: ['OPEN', 'IN_REVIEW'] } }, include: { shipment: { select: { id: true, ref: true } }, owner: { select: { name: true } } } }),
      this.compliance.expiring(30, now),
      this.prisma.invoice.findMany({ where: { status: { in: ['ISSUED', 'OVERDUE'] }, dueDate: { lt: now } }, include: { shipment: { select: { id: true, ref: true, shipper: { select: { name: true } } } } } }),
      this.prisma.payout.findMany({ where: { status: 'ON_HOLD' }, include: { shipment: { select: { id: true, ref: true } }, carrier: { select: { name: true } } } }),
      this.prisma.payout.findMany({ where: { status: 'SCHEDULED', scheduledOn: { lt: now } }, include: { shipment: { select: { id: true, ref: true } }, carrier: { select: { name: true } } } }),
      this.prisma.company.findMany({ where: { type: 'CARRIER', status: 'PENDING' }, select: { id: true, name: true, createdAt: true } }),
      this.prisma.document.count({ where: { status: 'PENDING', fileUrl: { not: null } } }),
    ]);
    const items: AttentionItem[] = [];
    const push = (i: Omit<AttentionItem, 'at'> & { at: Date }) => items.push({ ...i, at: i.at.toISOString() });
    const lane = (s: { pickupCity: string; dropCity: string }) => `${s.pickupCity} → ${s.dropCity}`;
    const board = (id: string) => `/ops/dispatch?select=${id}`;

    for (const s of requests) {
      const soon = s.pickupAt.getTime() - now.getTime() < DAY;
      const waited = now.getTime() - s.createdAt.getTime();
      if (!soon && waited < 2 * H) continue;
      push({ kind: 'QUOTE_NEEDED', severity: soon ? 'high' : 'medium', title: `${s.ref} needs a quote`, detail: `${lane(s)} · ${s.shipper.name} · waiting ${ago(s.createdAt, now)} · pickup ${when(s.pickupAt)}`, ref: s.ref, shipmentId: s.id, link: board(s.id), at: s.createdAt });
    }
    for (const s of noCarrier) push({ kind: 'NO_CARRIER', severity: 'medium', title: `${s.ref} has no carrier`, detail: `${lane(s)} · ${s.shipper.name} · pickup ${when(s.pickupAt)}. Source a carrier or cancel.`, ref: s.ref, shipmentId: s.id, link: board(s.id), at: s.pickupAt });
    for (const s of quoted) {
      const q = s.quotes[0];
      if (!q) continue;
      const left = q.validUntil.getTime() - now.getTime();
      if (left < 0) push({ kind: 'QUOTE_EXPIRED', severity: 'medium', title: `Quote for ${s.ref} expired`, detail: `${lane(s)} · ${s.shipper.name} did not answer. Call them or send a new quote.`, ref: s.ref, shipmentId: s.id, link: board(s.id), at: q.validUntil });
      else if (left < 2 * H) push({ kind: 'QUOTE_EXPIRING', severity: 'low', title: `Quote for ${s.ref} expires in ${Math.max(1, Math.round(left / 60_000))} min`, detail: `${lane(s)} · OMR ${Number(q.total).toFixed(3)} · ${s.shipper.name}`, ref: s.ref, shipmentId: s.id, link: board(s.id), at: q.validUntil });
    }
    for (const s of booked) {
      const left = s.pickupAt.getTime() - now.getTime();
      const declined = s.events[0];
      if (left > DAY && !declined) continue;
      push({ kind: declined ? 'DRIVER_DECLINED' : 'UNASSIGNED', severity: left < 6 * H || declined ? 'high' : 'medium',
        title: declined ? `${s.ref} handed back by the driver` : `${s.ref} has no driver yet`,
        detail: `${lane(s)} · ${s.carrier?.name ?? '-'} · pickup ${when(s.pickupAt)}${declined?.note ? ` · ${declined.note}` : ''}`,
        ref: s.ref, shipmentId: s.id, link: board(s.id), at: declined?.at ?? s.pickupAt });
    }
    for (const s of active) {
      if ((s.status === S.ASSIGNED || s.status === S.EN_ROUTE) && s.pickupAt.getTime() < now.getTime() - 30 * 60_000) {
        push({ kind: 'LATE_PICKUP', severity: 'high', title: `${s.ref} is late for pickup`, detail: `${lane(s)} · ${s.driver?.name ?? '-'} · due ${when(s.pickupAt)} (${ago(s.pickupAt, now)} ago)`, ref: s.ref, shipmentId: s.id, link: board(s.id), at: s.pickupAt });
      } else if ([S.EN_ROUTE, S.LOADED, S.IN_TRANSIT].includes(s.status as any) && (!s.lastLocationAt || now.getTime() - s.lastLocationAt.getTime() > 30 * 60_000)) {
        push({ kind: 'NO_GPS', severity: 'medium', title: `No location from ${s.ref}`, detail: `${lane(s)} · ${s.driver?.name ?? '-'} · ${s.lastLocationAt ? `last seen ${ago(s.lastLocationAt, now)} ago` : 'no location yet'}. Call the driver.`, ref: s.ref, shipmentId: s.id, link: board(s.id), at: s.lastLocationAt ?? s.pickupAt });
      }
    }
    for (const i of incidents) {
      const sev: Severity = i.severity === 'HIGH' ? 'high' : i.severity === 'LOW' ? 'low' : 'medium';
      push({ kind: i.dispute ? 'DISPUTE' : 'INCIDENT', severity: sev, title: `${i.dispute ? 'Dispute' : i.type.charAt(0) + i.type.slice(1).toLowerCase()} on ${i.shipment.ref}`,
        detail: `${i.ref} · ${i.description.slice(0, 120)} · ${i.owner ? `owner ${i.owner.name}` : 'no owner yet'}`, ref: i.shipment.ref, shipmentId: i.shipment.id, link: `/ops/incidents?select=${i.id}`, at: i.createdAt });
    }
    for (const d of docs) {
      const days = Math.ceil((d.expiresAt.getTime() - now.getTime()) / DAY);
      push({ kind: 'DOC_EXPIRY', severity: d.expired ? 'high' : days <= 7 ? 'medium' : 'low',
        title: d.expired ? `${d.label} expired: ${d.owner}` : `${d.label} expires in ${days} days: ${d.owner}`,
        detail: d.expired ? 'Blocked from new jobs until a renewed document is uploaded and approved.' : `Expires ${d.expiresAt.toISOString().slice(0, 10)}. Ask for the renewal now.`,
        link: '/ops/carriers', at: d.expiresAt });
    }
    for (const v of invoices) push({ kind: 'INVOICE_OVERDUE', severity: 'medium', title: `Invoice ${v.number} overdue`, detail: `${v.shipment.shipper.name} · OMR ${Number(v.total).toFixed(3)} · due ${v.dueDate.toISOString().slice(0, 10)}`, ref: v.shipment.ref, shipmentId: v.shipment.id, link: '/ops/finance', at: v.dueDate });
    for (const p of held) push({ kind: 'PAYOUT_HELD', severity: 'low', title: `Payout held for ${p.shipment.ref}`, detail: `${p.carrier.name} · OMR ${Number(p.amount).toFixed(3)} · waiting for the dispute to close`, ref: p.shipment.ref, shipmentId: p.shipment.id, link: '/ops/incidents', at: p.scheduledOn });
    for (const p of due) push({ kind: 'PAYOUT_DUE', severity: 'medium', title: `Payout due for ${p.shipment.ref}`, detail: `${p.carrier.name} · OMR ${Number(p.amount).toFixed(3)} · due ${p.scheduledOn.toISOString().slice(0, 10)}`, ref: p.shipment.ref, shipmentId: p.shipment.id, link: '/ops/finance', at: p.scheduledOn });
    for (const c of carriers) push({ kind: 'CARRIER_REVIEW', severity: 'low', title: `${c.name} waiting for approval`, detail: `Applied ${ago(c.createdAt, now)} ago. Check documents and approve or reject.`, link: '/ops/carriers', at: c.createdAt });
    if (docReview) push({ kind: 'DOC_REVIEW', severity: 'low', title: `${docReview} document${docReview === 1 ? '' : 's'} to review`, detail: 'Uploaded by carriers and drivers, waiting for approval.', link: '/ops/carriers', at: now });

    items.sort((a, b) => RANK[a.severity] - RANK[b.severity] || a.at.localeCompare(b.at));
    const count = (s: Severity) => items.filter((i) => i.severity === s).length;
    const kinds: Record<string, number> = {};
    for (const i of items) kinds[i.kind] = (kinds[i.kind] ?? 0) + 1;
    return { generatedAt: now.toISOString(), counts: { high: count('high'), medium: count('medium'), low: count('low'), total: items.length }, kinds, items };
  }

  /** Planning costs from Settings > Unit economics. */
  async costs() {
    const n = async (k: string) => Number(await this.settings.get(k)) || 0;
    return { gatewayPercent: await n('GATEWAY_FEE_PERCENT'), gatewayFixed: await n('GATEWAY_FEE_FIXED'), sms: await n('COST_SMS'),
      whatsapp: await n('COST_WHATSAPP'), perIncident: await n('COST_PER_INCIDENT'), opsPerJob: await n('OPS_COST_PER_JOB') };
  }

  /**
   * Contribution per completed job: the platform fee (customer price before VAT minus carrier cost)
   * less gateway fees, WhatsApp/SMS sent for the job, incident handling and the ops cost per job.
   */
  async margins(days = 30, now = new Date()) {
    const since = new Date(now.getTime() - days * DAY);
    const c = await this.costs();
    const jobs = await this.prisma.shipment.findMany({
      where: { status: { in: DONE_STATUSES }, OR: [{ pod: { signedAt: { gte: since } } }, { pod: null, updatedAt: { gte: since } }] },
      select: { id: true, ref: true, status: true, pickupCity: true, dropCity: true, truckType: true, updatedAt: true,
        pod: { select: { signedAt: true } }, carrier: { select: { name: true } }, shipper: { select: { name: true } },
        quotes: { where: { status: 'ACCEPTED' }, select: { price: true, carrierCost: true, total: true, discount: true } },
        _count: { select: { incidents: true } } },
    });
    const refs = jobs.map((j) => j.ref);
    const msgs = refs.length ? await this.prisma.messageLog.groupBy({ by: ['ref', 'channel'], where: { ref: { in: refs }, status: 'SENT' }, _count: { _all: true } }) : [];
    const msgCost = new Map<string, { count: number; cost: number }>();
    for (const m of msgs) {
      const cur = msgCost.get(m.ref!) ?? { count: 0, cost: 0 };
      cur.count += m._count._all; cur.cost += m._count._all * (m.channel === 'whatsapp' ? c.whatsapp : c.sms);
      msgCost.set(m.ref!, cur);
    }
    const rows = jobs.filter((j) => j.quotes[0]).map((j) => {
      const q = j.quotes[0];
      const price = Number(q.price), carrierCost = Number(q.carrierCost), total = Number(q.total);
      const fee = price - carrierCost;
      const gateway = total * c.gatewayPercent / 100 + c.gatewayFixed;
      const m = msgCost.get(j.ref) ?? { count: 0, cost: 0 };
      const incidents = j._count.incidents * c.perIncident;
      const contribution = fee - gateway - m.cost - incidents - c.opsPerJob;
      return { id: j.id, ref: j.ref, status: j.status, lane: `${j.pickupCity} → ${j.dropCity}`, truckType: j.truckType, carrier: j.carrier?.name ?? '-', shipper: j.shipper.name,
        completedAt: (j.pod?.signedAt ?? j.updatedAt).toISOString(), price: r3(price), carrierCost: r3(carrierCost), discount: r3(Number(q.discount)), fee: r3(fee),
        gateway: r3(gateway), messages: m.count, messaging: r3(m.cost), incidents: j._count.incidents, incidentCost: r3(incidents), ops: r3(c.opsPerJob),
        contribution: r3(contribution), marginPct: price ? Math.round(contribution / price * 1000) / 10 : 0 };
    }).sort((a, b) => a.contribution - b.contribution);
    const sum = (k: keyof (typeof rows)[number]) => r3(rows.reduce((t, r) => t + (r[k] as number), 0));
    const n = rows.length;
    const totals = { jobs: n, revenue: sum('price'), carrierCost: sum('carrierCost'), fee: sum('fee'), gateway: sum('gateway'), messaging: sum('messaging'),
      incidents: sum('incidentCost'), ops: sum('ops'), contribution: sum('contribution'), lossMaking: rows.filter((r) => r.contribution < 0).length };
    const perJob = n ? { fee: r3(totals.fee / n), costs: r3((totals.gateway + totals.messaging + totals.incidents + totals.ops) / n), contribution: r3(totals.contribution / n) } : null;
    // Break-even: the platform fee a job needs to cover its average costs.
    return { days, since: since.toISOString(), costs: c, totals, perJob, marginPct: totals.revenue ? Math.round(totals.contribution / totals.revenue * 1000) / 10 : null,
      breakEvenFee: perJob ? perJob.costs : null, rows };
  }
}
