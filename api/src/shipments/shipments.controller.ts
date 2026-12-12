import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuthUser, CurrentUser, Roles } from '../common/auth';
import { PrismaService } from '../common/prisma.service';
import { CreateShipmentDto, IncidentDto, RateDto, ReasonDto } from './dto';
import { IncidentsService } from './incidents.service';
import { ShipmentsService } from './shipments.service';

/** Shipper-facing endpoints (mobile app, shipper role). */
@Controller('shipments')
export class ShipmentsController {
  constructor(private svc: ShipmentsService, private prisma: PrismaService, private incidents: IncidentsService) {}

  @Roles(Role.SHIPPER)
  @Post()
  create(@CurrentUser() u: AuthUser, @Body() dto: CreateShipmentDto) {
    return this.svc.create(u, dto);
  }

  @Roles(Role.SHIPPER)
  @Get()
  list(@CurrentUser() u: AuthUser) {
    return this.svc.listForShipper(u);
  }

  @Roles(Role.SHIPPER)
  @Get('summary')
  async summary(@CurrentUser() u: AuthUser) {
    const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    const where = { shipperId: u.companyId!, createdAt: { gte: monthStart } };
    const [loads, delivered, spend] = await Promise.all([
      this.prisma.shipment.count({ where }),
      this.prisma.shipment.count({ where: { ...where, status: { in: ['DELIVERED', 'DISPUTED'] } } }),
      this.prisma.invoice.aggregate({ _sum: { total: true }, where: { shipment: where } }),
    ]);
    return { loadsThisMonth: loads, deliveredThisMonth: delivered, spendThisMonth: Number(spend._sum.total ?? 0) };
  }

  @Get(':id')
  get(@Param('id') id: string, @CurrentUser() u: AuthUser) {
    return this.svc.get(id, u);
  }

  /** Report a problem on a job: shipper, assigned driver, carrier admin or operations. */
  @Post(':id/incidents')
  incident(@Param('id') id: string, @CurrentUser() u: AuthUser, @Body() dto: IncidentDto) {
    return this.incidents.raise(id, u, dto);
  }

  @Roles(Role.SHIPPER)
  @Post(':id/quote/accept')
  accept(@Param('id') id: string, @CurrentUser() u: AuthUser) {
    return this.svc.acceptQuote(id, u);
  }

  @Roles(Role.SHIPPER)
  @Post(':id/quote/decline')
  decline(@Param('id') id: string, @CurrentUser() u: AuthUser, @Body() dto: ReasonDto) {
    return this.svc.declineQuote(id, u, dto.reason);
  }

  @Roles(Role.SHIPPER, Role.DISPATCHER)
  @Post(':id/cancel')
  cancel(@Param('id') id: string, @CurrentUser() u: AuthUser, @Body() dto: ReasonDto) {
    return this.svc.cancel(id, u, dto.reason);
  }

  @Roles(Role.SHIPPER)
  @Post(':id/rate')
  rate(@Param('id') id: string, @CurrentUser() u: AuthUser, @Body() dto: RateDto) {
    return this.svc.rate(id, u, dto.rating, dto.comment);
  }
}
