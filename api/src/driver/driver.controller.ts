import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuthUser, CurrentUser, Roles } from '../common/auth';
import { PrismaService } from '../common/prisma.service';
import { AcceptJobDto, LocationDto, MilestoneDto, PodDto } from '../shipments/dto';
import { ShipmentsService, shipmentInclude } from '../shipments/shipments.service';

/** Driver-facing endpoints (mobile app, driver role). */
@Roles(Role.DRIVER)
@Controller('driver')
export class DriverController {
  constructor(private prisma: PrismaService, private svc: ShipmentsService) {}

  /** Offers = booked jobs for my carrier with no driver yet. Active = jobs assigned to me. */
  @Get('jobs')
  async jobs(@CurrentUser() u: AuthUser) {
    const [offers, active, done] = await Promise.all([
      this.prisma.shipment.findMany({ where: { status: 'BOOKED', carrierId: u.companyId!, driverId: null }, include: shipmentInclude, orderBy: { pickupAt: 'asc' } }),
      this.prisma.shipment.findMany({ where: { driverId: u.sub, status: { in: ['ASSIGNED', 'AT_PICKUP', 'LOADED', 'IN_TRANSIT', 'AT_DROPOFF'] } }, include: shipmentInclude, orderBy: { pickupAt: 'asc' } }),
      this.prisma.shipment.findMany({ where: { driverId: u.sub, status: 'DELIVERED' }, include: { payout: true }, orderBy: { updatedAt: 'desc' }, take: 20 }),
    ]);
    // Drivers see what the carrier is paid, never the customer price.
    const strip = (s: any) => ({ ...s, quotes: s.quotes?.filter((q: any) => q.status === 'ACCEPTED').map((q: any) => ({ carrierCost: q.carrierCost, arrivalFrom: q.arrivalFrom, arrivalTo: q.arrivalTo })), invoice: undefined });
    return { offers: offers.map(strip), active: active.map(strip), done };
  }

  @Get('vehicles')
  vehicles(@CurrentUser() u: AuthUser) {
    return this.prisma.vehicle.findMany({ where: { carrierId: u.companyId!, active: true } });
  }

  @Post('jobs/:id/accept')
  accept(@Param('id') id: string, @CurrentUser() u: AuthUser, @Body() dto: AcceptJobDto) {
    return this.svc.acceptJob(id, u, dto.vehicleId);
  }

  @Post('jobs/:id/milestones')
  milestone(@Param('id') id: string, @CurrentUser() u: AuthUser, @Body() dto: MilestoneDto) {
    return this.svc.recordMilestone(id, u, dto.status, dto);
  }

  @Post('jobs/:id/pod')
  pod(@Param('id') id: string, @CurrentUser() u: AuthUser, @Body() dto: PodDto) {
    return this.svc.deliver(id, u, dto);
  }

  @Post('location')
  location(@CurrentUser() u: AuthUser, @Body() dto: LocationDto) {
    return this.svc.updateLocation(u, dto.lat, dto.lng, dto);
  }
}
