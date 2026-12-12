import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuthUser, CurrentUser, Roles } from '../common/auth';
import { PrismaService } from '../common/prisma.service';
import { AcceptJobDto, DeclineJobDto, LocationDto, MilestoneDto, PodDto } from '../shipments/dto';
import { IncidentsService } from '../shipments/incidents.service';
import { ACTIVE_STATUSES, DONE_STATUSES, ShipmentsService, shipmentInclude } from '../shipments/shipments.service';

/** Driver-facing endpoints (mobile app, driver role). */
@Roles(Role.DRIVER)
@Controller('driver')
export class DriverController {
  constructor(private prisma: PrismaService, private svc: ShipmentsService, private incidents: IncidentsService) {}

  /** Offers = booked jobs for my carrier with no driver yet. Active = jobs assigned to me. */
  @Get('jobs')
  async jobs(@CurrentUser() u: AuthUser) {
    const [offers, active, done] = await Promise.all([
      this.prisma.shipment.findMany({ where: { status: 'BOOKED', carrierId: u.companyId!, driverId: null }, include: shipmentInclude, orderBy: { pickupAt: 'asc' } }),
      this.prisma.shipment.findMany({ where: { driverId: u.sub, status: { in: ACTIVE_STATUSES } }, include: shipmentInclude, orderBy: { pickupAt: 'asc' } }),
      this.prisma.shipment.findMany({ where: { driverId: u.sub, status: { in: DONE_STATUSES } }, include: { payout: true }, orderBy: { updatedAt: 'desc' }, take: 20 }),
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

  /** Hand an assigned job back before pickup (reason required); operations reassign it. */
  @Post('jobs/:id/decline')
  decline(@Param('id') id: string, @CurrentUser() u: AuthUser, @Body() dto: DeclineJobDto) {
    return this.svc.declineJob(id, u, dto.reason);
  }

  @Post('jobs/:id/milestones')
  milestone(@Param('id') id: string, @CurrentUser() u: AuthUser, @Body() dto: MilestoneDto) {
    return this.svc.recordMilestone(id, u, dto.status, dto);
  }

  @Post('jobs/:id/pod')
  async pod(@Param('id') id: string, @CurrentUser() u: AuthUser, @Body() dto: PodDto) {
    const out = await this.svc.deliver(id, u, dto);
    // Damage recorded on the proof of delivery opens a dispute: the delivery is recorded, liability is not accepted.
    // (quantityNote stays a plain remark: older apps send their free-text note there.)
    if (dto.damageNote?.trim()) {
      await this.incidents.raise(id, u, { type: 'DAMAGE', description: `Noted at delivery by ${dto.receivedBy}: ${dto.damageNote.trim()}`, photoUrls: dto.photoUrls });
      return this.svc.get(id, u);
    }
    return out;
  }

  @Post('location')
  location(@CurrentUser() u: AuthUser, @Body() dto: LocationDto) {
    return this.svc.updateLocation(u, dto.lat, dto.lng, dto);
  }
}
