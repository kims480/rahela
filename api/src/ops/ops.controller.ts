import { BadRequestException, Body, Controller, ForbiddenException, Get, NotFoundException, Param, Post, Query } from '@nestjs/common';
import { Role, ShipmentStatus, VerificationStatus } from '@prisma/client';
import { IsEnum, IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { PaymentsService } from '../payments/payments';
import { NotificationsService } from '../notifications/notifications.service';
import { Public } from '../common/auth';
import { AuditService } from '../common/audit.service';
import { AuthUser, CurrentUser, Roles } from '../common/auth';
import { priceQuote } from '../common/pricing';
import { PromotionsService } from '../marketing/promotions';
import { InvoiceDocService } from '../admin/invoice-doc.service';
import { CacheService } from '../common/cache.service';
import { PrismaService } from '../common/prisma.service';
import { AssignDto, IncidentUpdateDto, OpsCreateShipmentDto, ReasonDto, SendQuoteDto } from '../shipments/dto';
import { IncidentsService } from '../shipments/incidents.service';
import { ComplianceService } from '../compliance/compliance.service';
import { InsightsService } from './insights';
import { ACTIVE_STATUSES, DONE_STATUSES, ShipmentsService, shipmentInclude } from '../shipments/shipments.service';

class StaffDto {
  @IsString() @MinLength(2) @MaxLength(80) name: string;
  @Matches(/^\+968\d{8}$/) phone: string;
  @IsIn(['DISPATCHER', 'ADMIN']) role: 'DISPATCHER' | 'ADMIN';
}
class RefDto {
  @IsOptional() @IsString() @MaxLength(80) ref?: string;
}
class LeadDto {
  @IsString() @MinLength(2) @MaxLength(80) name: string;
  @IsString() @MinLength(2) @MaxLength(120) company: string;
  @Matches(/^\+968\d{8}$/) phone: string;
  @IsIn(['shipper', 'carrier']) interest: string;
  @IsOptional() @IsString() @MaxLength(600) message?: string;
}

class VerifyDto {
  @IsEnum(VerificationStatus) status: VerificationStatus;
  @IsOptional() @IsString() note?: string;
}

const ACTIVE: ShipmentStatus[] = ACTIVE_STATUSES;

export const OPS_CACHE = ['ops:reports', 'ops:dashboard', 'ops:kpis', 'ops:attention'];

/** Operations console endpoints (dispatchers and admins). */
@Roles(Role.DISPATCHER)
@Controller('ops')
export class OpsController {
  constructor(private prisma: PrismaService, private svc: ShipmentsService, private audit: AuditService, private payments: PaymentsService, private cache: CacheService, private promos: PromotionsService,
    private incidents: IncidentsService, private compliance: ComplianceService, private insights: InsightsService) {}

  @Get('shipments')
  shipments(@Query('status') status?: string, @Query('view') view?: 'queue' | 'live' | 'all' | 'board') {
    if (view === 'board') {
      // Dispatch board: everything open, plus deliveries from the last 14 days.
      const since = new Date(Date.now() - 14 * 86_400_000);
      return this.prisma.shipment.findMany({
        where: { OR: [{ status: { notIn: ['DELIVERED', 'CANCELLED', 'EXPIRED'] as ShipmentStatus[] } }, { status: 'DELIVERED', updatedAt: { gte: since } }] },
        include: shipmentInclude, orderBy: { pickupAt: 'asc' }, take: 300,
      });
    }
    const where =
      status ? { status: { in: status.split(',') as ShipmentStatus[] } }
      : view === 'queue' ? { status: { in: ['REQUESTED', 'QUOTED', 'BOOKED'] as ShipmentStatus[] } }
      : view === 'live' ? { status: { in: ACTIVE } }
      : {};
    // The full order book shows the newest pickups first; queues show the next pickup first.
    return this.prisma.shipment.findMany({ where, include: shipmentInclude, orderBy: { pickupAt: view === 'all' && !status ? 'desc' : 'asc' }, take: 200 });
  }

  /** Dispatcher books on behalf of a shipper (phone or WhatsApp orders). */
  @Post('shipments')
  createForShipper(@CurrentUser() u: AuthUser, @Body() dto: OpsCreateShipmentDto) {
    const { shipperId, ...rest } = dto;
    return this.svc.create(u, rest, shipperId);
  }

  @Post('shipments/:id/cancel')
  cancel(@Param('id') id: string, @CurrentUser() u: AuthUser, @Body() dto: RefDto) {
    return this.svc.cancel(id, u, dto.ref);
  }

  @Get('shipments/:id')
  shipment(@Param('id') id: string, @CurrentUser() u: AuthUser) {
    return this.svc.get(id, u);
  }

  /** Preview the quote maths without saving (used live by the quote builder). */
  @Get('pricing')
  async pricing(@Query('carrierCost') cost: string, @Query('takeRate') rate: string, @Query('shipmentId') shipmentId?: string) {
    const base = priceQuote(Number(cost), Number(rate));
    const ship = shipmentId ? await this.prisma.shipment.findUnique({ where: { id: shipmentId } }) : null;
    if (!ship?.promoCode) return base;
    const promo = await this.promos.forQuote(ship, base.listPrice);
    return { ...priceQuote(Number(cost), Number(rate), promo.discount), promoCode: ship.promoCode, promoApplied: !!promo.code, promoReason: promo.reason };
  }

  @Post('shipments/:id/quote')
  quote(@Param('id') id: string, @CurrentUser() u: AuthUser, @Body() dto: SendQuoteDto) {
    return this.svc.sendQuote(id, u, dto);
  }

  /** Who can take this job: drivers and trucks of the booked carrier, or every approved carrier before booking. */
  @Get('shipments/:id/eligibility')
  async eligibility(@Param('id') id: string) {
    const s = await this.prisma.shipment.findUniqueOrThrow({ where: { id } });
    if (s.carrierId) return this.compliance.fleetEligibility(s.carrierId, s.truckType);
    const carriers = await this.prisma.company.findMany({ where: { type: 'CARRIER', status: 'APPROVED' }, orderBy: { name: 'asc' }, select: { id: true, name: true } });
    return { carriers: await Promise.all(carriers.map(async (c) => {
      const r = await this.compliance.check({ carrierId: c.id });
      return { ...c, eligible: !r.blocks.length, blocks: r.blocks, warnings: r.warnings };
    })) };
  }

  @Post('shipments/:id/no-carrier')
  noCarrier(@Param('id') id: string, @CurrentUser() u: AuthUser, @Body() dto: ReasonDto) {
    return this.svc.noCarrier(id, u, dto.reason);
  }

  @Post('shipments/:id/reopen')
  reopen(@Param('id') id: string, @CurrentUser() u: AuthUser) {
    return this.svc.reopen(id, u);
  }

  /** Needs action: everything operations should do next, most urgent first. */
  @Get('attention')
  attention() { return this.insights.attention(); }

  /** Contribution per completed job after gateway, messaging, incident and ops costs. */
  @Get('margins')
  margins(@Query('days') days?: string) {
    const d = Math.min(366, Math.max(1, Number(days) || 30));
    return this.insights.margins(d);
  }

  @Get('incidents')
  incidentList(@Query('filter') filter?: 'open' | 'all' | 'disputes') { return this.incidents.list(filter ?? 'open'); }

  @Get('incidents/:id')
  incident(@Param('id') id: string) { return this.incidents.one(id); }

  @Post('incidents/:id')
  updateIncident(@Param('id') id: string, @CurrentUser() u: AuthUser, @Body() dto: IncidentUpdateDto) {
    return this.incidents.update(id, u, dto);
  }

  @Post('shipments/:id/assign')
  assign(@Param('id') id: string, @CurrentUser() u: AuthUser, @Body() dto: AssignDto) {
    return this.svc.assign(id, u, dto.driverId, dto.vehicleId);
  }

  @Get('carriers')
  carriers(@Query('status') status?: VerificationStatus) {
    return this.prisma.company.findMany({
      where: { type: 'CARRIER', ...(status ? { status } : {}) },
      include: {
        vehicles: true,
        documents: true,
        users: { where: { role: 'DRIVER' }, select: { id: true, name: true, phone: true } },
        _count: { select: { carrierJobs: true } },
      },
      orderBy: { name: 'asc' },
    });
  }

  @Post('carriers/:id/verify')
  async verifyCarrier(@Param('id') id: string, @CurrentUser() u: AuthUser, @Body() dto: VerifyDto) {
    const c = await this.prisma.company.findUnique({ where: { id }, include: { documents: true } });
    if (!c || c.type !== 'CARRIER') throw new NotFoundException();
    await this.prisma.company.update({ where: { id }, data: { status: dto.status } });
    await this.audit.log(u.sub, `verify:${dto.status}`, 'Company', id, { note: dto.note });
    return this.prisma.company.findUnique({ where: { id }, include: { documents: true, vehicles: true } });
  }

  @Post('documents/:id/verify')
  async verifyDocument(@Param('id') id: string, @CurrentUser() u: AuthUser, @Body() dto: VerifyDto) {
    const d = await this.prisma.document.update({ where: { id }, data: { status: dto.status, reviewedAt: new Date() } });
    await this.audit.log(u.sub, `verify:${dto.status}`, 'Document', id, { note: dto.note });
    return d;
  }

  @Get('shippers')
  shippers() {
    return this.prisma.company.findMany({
      where: { type: 'SHIPPER' },
      include: { _count: { select: { shipments: true } } },
      orderBy: { name: 'asc' },
    });
  }

  @Get('invoices')
  invoices() {
    return this.prisma.invoice.findMany({ include: { shipment: { select: { id: true, ref: true, pickupCity: true, dropCity: true, shipper: { select: { name: true } }, carrier: { select: { name: true } } } }, payments: true }, orderBy: { issuedAt: 'desc' } });
  }

  @Post('invoices/:id/mark-paid')
  markInvoicePaid(@Param('id') id: string, @CurrentUser() u: AuthUser, @Body() dto: RefDto) {
    return this.payments.markInvoicePaid(id, u.sub, dto.ref);
  }

  @Post('payouts/:id/mark-paid')
  async markPayoutPaid(@Param('id') id: string, @CurrentUser() u: AuthUser, @Body() dto: RefDto) {
    const cur = await this.prisma.payout.findUnique({ where: { id } });
    if (!cur) throw new NotFoundException();
    if (cur.status === 'ON_HOLD') throw new BadRequestException('This payout is on hold for an open dispute. Close the dispute first.');
    const p = await this.prisma.payout.update({ where: { id }, data: { status: 'PAID', paidAt: new Date() } });
    await this.audit.log(u.sub, 'paid', 'Payout', id, { ref: dto.ref });
    return p;
  }

  @Get('users')
  users() {
    return this.prisma.user.findMany({ where: { role: { in: ['DISPATCHER', 'ADMIN'] } }, orderBy: { name: 'asc' } })
      .then(async (us) => {
        const f = await this.prisma.mfaFactor.findMany({ where: { userId: { in: us.map((x) => x.id) }, enabledAt: { not: null } }, select: { userId: true } });
        const on = new Set(f.map((x) => x.userId));
        return us.map((x) => ({ ...x, mfa: on.has(x.id) }));
      });
  }

  @Post('users')
  async addUser(@CurrentUser() u: AuthUser, @Body() dto: StaffDto) {
    if (u.role !== Role.ADMIN) throw new ForbiddenException('Only admins can add staff');
    if (await this.prisma.user.findUnique({ where: { phone: dto.phone } })) throw new BadRequestException('Number already registered');
    const user = await this.prisma.user.create({ data: dto });
    await this.audit.log(u.sub, 'create', 'User', user.id, { role: dto.role });
    return user;
  }

  /** Walk the tamper-evident chain and report the first broken entry, if any. */
  @Roles(Role.ADMIN)
  @Get('audit/verify')
  verifyAudit() {
    return this.audit.verify();
  }

  @Get('audit')
  auditLog(@Query('entityId') entityId?: string) {
    return this.prisma.auditLog.findMany({ where: entityId ? { entityId } : {}, orderBy: { at: 'desc' }, take: 200 });
  }

  /** Monthly volume, GMV and revenue for the last 6 months, plus top lanes. */
  /** Heavy aggregates are cached in Redis for 20 s and dropped whenever a shipment changes. */
  @Get('reports')
  reports() { return this.cache.wrap(OPS_CACHE[0], 20, () => this.reportsLive()); }

  private async reportsLive() {
    const since = new Date(new Date().getFullYear(), new Date().getMonth() - 5, 1);
    const rows = await this.prisma.shipment.findMany({
      where: { status: { in: DONE_STATUSES }, updatedAt: { gte: since } },
      include: { quotes: { where: { status: 'ACCEPTED' } } },
    });
    const months = new Map<string, { month: string; jobs: number; gmv: number; revenue: number; contribution: number }>();
    for (let i = 0; i < 6; i++) {
      const d = new Date(since.getFullYear(), since.getMonth() + i, 1);
      const k = d.toISOString().slice(0, 7);
      months.set(k, { month: k, jobs: 0, gmv: 0, revenue: 0, contribution: 0 });
    }
    const lanes = new Map<string, { lane: string; jobs: number; gmv: number }>();
    for (const s of rows) {
      const q = s.quotes[0];
      if (!q) continue;
      const m = months.get(s.updatedAt.toISOString().slice(0, 7));
      const price = Number(q.price), rev = price - Number(q.carrierCost);
      if (m) { m.jobs++; m.gmv += price; m.revenue += rev; m.contribution += rev - 5; }
      const lk = `${s.pickupCity} → ${s.dropCity}`;
      const l = lanes.get(lk) ?? { lane: lk, jobs: 0, gmv: 0 };
      l.jobs++; l.gmv += price; lanes.set(lk, l);
    }
    return { months: [...months.values()], lanes: [...lanes.values()].sort((a, b) => b.jobs - a.jobs).slice(0, 8) };
  }

  @Get('payouts')
  payouts() {
    return this.prisma.payout.findMany({ include: { carrier: { select: { name: true } }, shipment: { select: { ref: true } } }, orderBy: { scheduledOn: 'asc' } });
  }

  /** Executive dashboard: KPIs, trends, funnel, lanes, fleet mix and daily activity in one call. */
  @Get('dashboard')
  dashboard() { return this.cache.wrap(OPS_CACHE[1], 20, () => this.dashboardLive()); }

  private async dashboardLive() {
    const day = 86_400_000;
    const now = new Date();
    const since84 = new Date(now.getTime() - 83 * day); since84.setHours(0, 0, 0, 0);
    const since30 = new Date(now.getTime() - 30 * day);
    const since14 = new Date(now.getTime() - 13 * day); since14.setHours(0, 0, 0, 0);
    const [kpis, reports, recent, mix, waitingQuote, awaitingShipper, carriers, shippers, delivered14, delivered30, pod30] = await Promise.all([
      this.kpis(), this.reports(),
      this.prisma.shipment.findMany({ where: { createdAt: { gte: since84 } }, select: { createdAt: true, updatedAt: true, status: true } }),
      this.prisma.shipment.groupBy({ by: ['truckType'], _count: { _all: true }, where: { createdAt: { gte: new Date(now.getTime() - 183 * day) }, status: { not: 'CANCELLED' } } }),
      this.prisma.shipment.count({ where: { status: 'REQUESTED' } }),
      this.prisma.shipment.count({ where: { status: 'QUOTED' } }),
      this.prisma.company.count({ where: { type: 'CARRIER', status: 'APPROVED' } }),
      this.prisma.company.count({ where: { type: 'SHIPPER' } }),
      this.prisma.shipment.findMany({ where: { status: 'DELIVERED', updatedAt: { gte: since14 } }, select: { updatedAt: true, quotes: { where: { status: 'ACCEPTED' }, select: { price: true } } } }),
      this.prisma.shipment.count({ where: { status: 'DELIVERED', updatedAt: { gte: since30 } } }),
      this.prisma.shipment.count({ where: { status: 'DELIVERED', updatedAt: { gte: since30 }, pod: { isNot: null } } }),
    ]);
    // Freight value delivered per day, last 14 days (this week against the one before).
    const value = new Map<string, number>();
    for (let i = 0; i < 14; i++) value.set(new Date(since14.getTime() + i * day).toISOString().slice(0, 10), 0);
    for (const s of delivered14) {
      const k = s.updatedAt.toISOString().slice(0, 10);
      if (value.has(k)) value.set(k, value.get(k)! + Number(s.quotes[0]?.price ?? 0));
    }
    // Daily requests and deliveries for the last 12 weeks.
    const daily = new Map<string, { date: string; requests: number; delivered: number }>();
    for (let i = 0; i < 84; i++) {
      const d = new Date(since84.getTime() + i * day);
      const k = d.toISOString().slice(0, 10);
      daily.set(k, { date: k, requests: 0, delivered: 0 });
    }
    const ORDER = ['REQUESTED', 'QUOTED', 'BOOKED', 'ASSIGNED', 'EN_ROUTE', 'AT_PICKUP', 'LOADED', 'IN_TRANSIT', 'AT_DROPOFF', 'DELIVERED'];
    const funnel = { requested: 0, quoted: 0, booked: 0, delivered: 0 };
    for (const s of recent) {
      const a = daily.get(s.createdAt.toISOString().slice(0, 10)); if (a) a.requests++;
      if (s.status === 'DELIVERED' || s.status === 'DISPUTED') { const b = daily.get(s.updatedAt.toISOString().slice(0, 10)); if (b) b.delivered++; }
      if (s.createdAt >= since30) {
        const i = ORDER.indexOf(s.status === 'DISPUTED' ? 'DELIVERED' : s.status);
        funnel.requested++;
        if (i >= 1) funnel.quoted++;
        if (i >= 2) funnel.booked++;
        if (i >= 9) funnel.delivered++;
      }
    }
    const lanes = reports.lanes.map((l) => { const [from, to] = l.lane.split(' → '); return { from, to, jobs: l.jobs, gmv: Math.round(l.gmv * 1000) / 1000 }; });
    return {
      kpis, months: reports.months, lanes, funnel,
      truckMix: mix.map((m) => ({ type: m.truckType, jobs: m._count._all })).sort((a, b) => b.jobs - a.jobs),
      daily: [...daily.values()],
      now: { moving: kpis.live, waitingQuote, awaitingShipper, carriers, shippers },
      value: [...value.entries()].map(([date, gmv]) => ({ date, gmv: Math.round(gmv * 1000) / 1000 })),
      pod: { delivered: delivered30, signed: pod30 },
    };
  }

  /** Operations KPIs from the strategy report's dashboard. */
  @Get('kpis')
  kpis() { return this.cache.wrap(OPS_CACHE[2], 20, () => this.kpisLive()); }

  private async kpisLive() {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const delivered = await this.prisma.shipment.findMany({
      where: { status: { in: DONE_STATUSES }, updatedAt: { gte: monthStart } },
      include: { quotes: { where: { status: 'ACCEPTED' } }, events: true },
    });
    let onTime = 0, contribution = 0;
    for (const s of delivered) {
      const q = s.quotes[0];
      const arrived = s.events.find((e) => e.status === 'AT_PICKUP');
      if (q && arrived && arrived.at <= q.arrivalTo) onTime++;
    }
    // Contribution uses the same costs as Finance > Margin per job.
    const days = Math.max(1, Math.ceil((now.getTime() - monthStart.getTime()) / 86_400_000));
    contribution = (await this.insights.margins(days, now)).totals.contribution;
    const [quotesSent, quotesAccepted, openInvoices, activeShippers, queue, live, needsQuote, toAssign] = await Promise.all([
      this.prisma.quote.count({ where: { createdAt: { gte: monthStart } } }),
      this.prisma.quote.count({ where: { createdAt: { gte: monthStart }, status: 'ACCEPTED' } }),
      this.prisma.invoice.aggregate({ _sum: { total: true }, where: { status: { in: ['ISSUED', 'OVERDUE'] } } }),
      this.prisma.shipment.groupBy({ by: ['shipperId'], where: { createdAt: { gte: monthStart } } }),
      this.prisma.shipment.count({ where: { status: { in: ['REQUESTED', 'QUOTED', 'BOOKED'] } } }),
      this.prisma.shipment.count({ where: { status: { in: ACTIVE } } }),
      this.prisma.shipment.count({ where: { status: 'REQUESTED' } }),
      this.prisma.shipment.count({ where: { status: 'BOOKED' } }),
    ]);
    const n = delivered.length;
    return {
      completedJobsThisMonth: n,
      onTimeRate: n ? onTime / n : null,
      contributionPerJob: n ? contribution / n : null,
      quoteAcceptanceRate: quotesSent ? quotesAccepted / quotesSent : null,
      openReceivables: Number(openInvoices._sum.total ?? 0),
      activeShippers: activeShippers.length,
      queue,
      live,
      needsQuote,
      toAssign,
    };
  }
}

/** Invoices visible to the shipper that owes them. */
@Controller('invoices')
export class InvoicesController {
  constructor(private prisma: PrismaService, private docs: InvoiceDocService) {}

  @Roles(Role.SHIPPER)
  @Get(':id')
  one(@Param('id') id: string, @CurrentUser() u: AuthUser) {
    return this.docs.detail(id, u.companyId ?? '-');
  }

  @Roles(Role.SHIPPER)
  @Get()
  list(@CurrentUser() u: AuthUser) {
    return this.prisma.invoice.findMany({
      where: { shipment: { shipperId: u.companyId! } },
      include: { shipment: { select: { id: true, ref: true, pickupCity: true, dropCity: true } }, payments: true },
      orderBy: { issuedAt: 'desc' },
    });
  }
}

/** Contact form on the public website. */
@Controller('public')
export class PublicController {
  constructor(private notify: NotificationsService, private prisma: PrismaService, private audit: AuditService) {}

  @Public()
  @Post('leads')
  async lead(@Body() dto: LeadDto) {
    const staff = await this.prisma.user.findMany({ where: { role: { in: ['DISPATCHER', 'ADMIN'] } }, select: { id: true } });
    await this.notify.send(staff.map((x) => x.id), `Website enquiry (${dto.interest})`, `${dto.name}, ${dto.company}, ${dto.phone}${dto.message ? ': ' + dto.message : ''}`);
    await this.audit.log(null, 'lead', 'Lead', dto.phone, dto);
    return { ok: true };
  }

  /** Load-balancer health check: this API copy is up and can reach the database. */
  @Public()
  @Get('health')
  async health() {
    await this.prisma.$queryRaw`SELECT 1`;
    return { ok: true, at: new Date().toISOString() };
  }
}
