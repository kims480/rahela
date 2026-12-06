import { Body, Controller, Get, NotFoundException, Param, Post, Query } from '@nestjs/common';
import { Role, ShipmentStatus, VerificationStatus } from '@prisma/client';
import { IsEnum, IsOptional, IsString } from 'class-validator';
import { AuditService } from '../common/audit.service';
import { AuthUser, CurrentUser, Roles } from '../common/auth';
import { priceQuote } from '../common/pricing';
import { PrismaService } from '../common/prisma.service';
import { AssignDto, SendQuoteDto } from '../shipments/dto';
import { ShipmentsService, shipmentInclude } from '../shipments/shipments.service';

class VerifyDto {
  @IsEnum(VerificationStatus) status: VerificationStatus;
  @IsOptional() @IsString() note?: string;
}

const ACTIVE: ShipmentStatus[] = ['ASSIGNED', 'AT_PICKUP', 'LOADED', 'IN_TRANSIT', 'AT_DROPOFF'];

/** Operations console endpoints (dispatchers and admins). */
@Roles(Role.DISPATCHER)
@Controller('ops')
export class OpsController {
  constructor(private prisma: PrismaService, private svc: ShipmentsService, private audit: AuditService) {}

  @Get('shipments')
  shipments(@Query('status') status?: string, @Query('view') view?: 'queue' | 'live' | 'all') {
    const where =
      status ? { status: { in: status.split(',') as ShipmentStatus[] } }
      : view === 'queue' ? { status: { in: ['REQUESTED', 'QUOTED', 'BOOKED'] as ShipmentStatus[] } }
      : view === 'live' ? { status: { in: ACTIVE } }
      : {};
    return this.prisma.shipment.findMany({ where, include: shipmentInclude, orderBy: { pickupAt: 'asc' }, take: 200 });
  }

  @Get('shipments/:id')
  shipment(@Param('id') id: string, @CurrentUser() u: AuthUser) {
    return this.svc.get(id, u);
  }

  /** Preview the quote maths without saving (used live by the quote builder). */
  @Get('pricing')
  pricing(@Query('carrierCost') cost: string, @Query('takeRate') rate: string) {
    return priceQuote(Number(cost), Number(rate));
  }

  @Post('shipments/:id/quote')
  quote(@Param('id') id: string, @CurrentUser() u: AuthUser, @Body() dto: SendQuoteDto) {
    return this.svc.sendQuote(id, u, dto);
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
    return this.prisma.invoice.findMany({ include: { shipment: { select: { ref: true, shipper: { select: { name: true } } } } }, orderBy: { issuedAt: 'desc' } });
  }

  @Get('payouts')
  payouts() {
    return this.prisma.payout.findMany({ include: { carrier: { select: { name: true } }, shipment: { select: { ref: true } } }, orderBy: { scheduledOn: 'asc' } });
  }

  /** Operations KPIs from the strategy report's dashboard. */
  @Get('kpis')
  async kpis() {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const delivered = await this.prisma.shipment.findMany({
      where: { status: 'DELIVERED', updatedAt: { gte: monthStart } },
      include: { quotes: { where: { status: 'ACCEPTED' } }, events: true },
    });
    let onTime = 0, contribution = 0;
    for (const s of delivered) {
      const q = s.quotes[0];
      const arrived = s.events.find((e) => e.status === 'AT_PICKUP');
      if (q && arrived && arrived.at <= q.arrivalTo) onTime++;
      if (q) contribution += Number(q.price) - Number(q.carrierCost) - 5;
    }
    const [quotesSent, quotesAccepted, openInvoices, activeShippers, queue, live] = await Promise.all([
      this.prisma.quote.count({ where: { createdAt: { gte: monthStart } } }),
      this.prisma.quote.count({ where: { createdAt: { gte: monthStart }, status: 'ACCEPTED' } }),
      this.prisma.invoice.aggregate({ _sum: { total: true }, where: { status: { in: ['ISSUED', 'OVERDUE'] } } }),
      this.prisma.shipment.groupBy({ by: ['shipperId'], where: { createdAt: { gte: monthStart } } }),
      this.prisma.shipment.count({ where: { status: { in: ['REQUESTED', 'QUOTED', 'BOOKED'] } } }),
      this.prisma.shipment.count({ where: { status: { in: ACTIVE } } }),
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
    };
  }
}

/** Invoices visible to the shipper that owes them. */
@Controller('invoices')
export class InvoicesController {
  constructor(private prisma: PrismaService) {}

  @Roles(Role.SHIPPER)
  @Get()
  list(@CurrentUser() u: AuthUser) {
    return this.prisma.invoice.findMany({
      where: { shipment: { shipperId: u.companyId! } },
      include: { shipment: { select: { ref: true, pickupCity: true, dropCity: true } } },
      orderBy: { issuedAt: 'desc' },
    });
  }
}
