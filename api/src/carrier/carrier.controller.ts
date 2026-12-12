import { BadRequestException, Body, Controller, ForbiddenException, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { Role, ShipmentStatus, TruckType } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsBoolean, IsDateString, IsEnum, IsIn, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import { AuditService } from '../common/audit.service';
import { AuthUser, CurrentUser, Roles } from '../common/auth';
import { PrismaService } from '../common/prisma.service';
import { AssignDto } from '../shipments/dto';
import { ACTIVE_STATUSES, DONE_STATUSES, ShipmentsService, shipmentInclude } from '../shipments/shipments.service';
import { ComplianceService } from '../compliance/compliance.service';
import { SessionsService } from '../auth/sessions.service';

class VehicleDto {
  @IsEnum(TruckType) truckType: TruckType;
  @IsString() @MinLength(3) @MaxLength(20) plate: string;
  @Type(() => Number) @IsNumber() @Min(1) @Max(60) capacityT: number;
}
class VehiclePatchDto {
  @IsOptional() @IsBoolean() active?: boolean;
}
class DriverDto {
  @IsString() @MinLength(2) @MaxLength(80) name: string;
  @Matches(/^\+968\d{8}$/) phone: string;
}
export const DOC_KINDS = ['CR', 'NAQL_CARD', 'INSURANCE', 'VEHICLE_REG', 'OPERATING_CARD', 'DRIVER_LICENSE', 'ID'] as const;
class DocumentDto {
  @IsIn(DOC_KINDS as unknown as string[]) kind: string;
  @IsOptional() @IsString() @MaxLength(60) number?: string;
  @IsOptional() @IsDateString() expiresAt?: string;
  @IsOptional() @IsString() fileUrl?: string;
  @IsOptional() @IsString() vehicleId?: string;
  @IsOptional() @IsString() userId?: string;
}

const ACTIVE: ShipmentStatus[] = ACTIVE_STATUSES;

/** Carrier web portal: fleet, drivers, documents, jobs and payouts for the carrier company admin. */
@Roles(Role.CARRIER_ADMIN)
@Controller('carrier')
export class CarrierController {
  constructor(private prisma: PrismaService, private svc: ShipmentsService, private audit: AuditService, private sessions: SessionsService, private compliance: ComplianceService) {}

  @Get('overview')
  async overview(@CurrentUser() u: AuthUser) {
    const cid = u.companyId!;
    const [company, offers, active, delivered, pending, docs] = await Promise.all([
      this.prisma.company.findUniqueOrThrow({ where: { id: cid } }),
      this.prisma.shipment.count({ where: { carrierId: cid, status: 'BOOKED', driverId: null } }),
      this.prisma.shipment.count({ where: { carrierId: cid, status: { in: ACTIVE } } }),
      this.prisma.shipment.count({ where: { carrierId: cid, status: { in: DONE_STATUSES } } }),
      this.prisma.payout.aggregate({ _sum: { amount: true }, where: { carrierId: cid, status: 'SCHEDULED' } }),
      this.prisma.document.findMany({ where: { companyId: cid } }),
    ]);
    const soon = Date.now() + 45 * 86_400_000;
    return {
      company, offers, active, delivered,
      pendingPayout: Number(pending._sum.amount ?? 0),
      documentsMissing: docs.filter((d) => d.status !== 'APPROVED').length,
      documentsExpiring: docs.filter((d) => d.expiresAt && d.expiresAt.getTime() < soon).length,
    };
  }

  @Get('jobs')
  jobs(@CurrentUser() u: AuthUser, @Query('view') view: 'offers' | 'active' | 'done' = 'active') {
    const cid = u.companyId!;
    const where =
      view === 'offers' ? { carrierId: cid, status: ShipmentStatus.BOOKED, driverId: null }
      : view === 'done' ? { carrierId: cid, status: { in: [ShipmentStatus.DELIVERED, ShipmentStatus.DISPUTED, ShipmentStatus.CANCELLED] } }
      : { carrierId: cid, status: { in: ACTIVE } };
    return this.prisma.shipment.findMany({ where, include: { ...shipmentInclude, invoice: false, payout: true }, orderBy: { pickupAt: view === 'done' ? 'desc' : 'asc' }, take: 100 })
      .then((rows) => rows.map((s) => ({ ...s, quotes: s.quotes.filter((q) => q.status === 'ACCEPTED').map((q) => ({ carrierCost: q.carrierCost, arrivalFrom: q.arrivalFrom, arrivalTo: q.arrivalTo })) })));
  }

  /** Drivers and trucks with what blocks each of them, for the assign picker. */
  @Get('jobs/:id/eligibility')
  async eligibility(@Param('id') id: string, @CurrentUser() u: AuthUser) {
    const s = await this.prisma.shipment.findUniqueOrThrow({ where: { id } });
    if (!s.carrierId || s.carrierId !== u.companyId) throw new ForbiddenException();
    return this.compliance.fleetEligibility(s.carrierId, s.truckType);
  }

  @Post('jobs/:id/assign')
  async assign(@Param('id') id: string, @CurrentUser() u: AuthUser, @Body() dto: AssignDto) {
    const s = await this.prisma.shipment.findUniqueOrThrow({ where: { id } });
    if (s.carrierId !== u.companyId) throw new ForbiddenException();
    return this.svc.assign(id, u, dto.driverId, dto.vehicleId);
  }

  @Get('vehicles')
  vehicles(@CurrentUser() u: AuthUser) {
    return this.prisma.vehicle.findMany({ where: { carrierId: u.companyId! }, include: { documents: true }, orderBy: { plate: 'asc' } });
  }

  @Post('vehicles')
  async addVehicle(@CurrentUser() u: AuthUser, @Body() dto: VehicleDto) {
    const plate = dto.plate.toUpperCase().trim();
    if (await this.prisma.vehicle.findUnique({ where: { plate } })) throw new BadRequestException('This plate is already registered');
    const v = await this.prisma.vehicle.create({ data: { ...dto, plate, carrierId: u.companyId! } });
    await this.prisma.document.create({ data: { kind: 'VEHICLE_REG', vehicleId: v.id, companyId: u.companyId } });
    await this.audit.log(u.sub, 'create', 'Vehicle', v.id);
    return v;
  }

  @Patch('vehicles/:id')
  async patchVehicle(@Param('id') id: string, @CurrentUser() u: AuthUser, @Body() dto: VehiclePatchDto) {
    const v = await this.prisma.vehicle.findUnique({ where: { id } });
    if (!v || v.carrierId !== u.companyId) throw new ForbiddenException();
    return this.prisma.vehicle.update({ where: { id }, data: dto });
  }

  @Get('drivers')
  drivers(@CurrentUser() u: AuthUser) {
    return this.prisma.user.findMany({
      where: { companyId: u.companyId!, role: Role.DRIVER },
      select: { id: true, name: true, phone: true, active: true, documents: true, _count: { select: { driverJobs: true } } },
      orderBy: { name: 'asc' },
    });
  }

  @Post('drivers')
  async addDriver(@CurrentUser() u: AuthUser, @Body() dto: DriverDto) {
    if (await this.prisma.user.findUnique({ where: { phone: dto.phone } })) throw new BadRequestException('This number already has an account');
    const d = await this.prisma.user.create({ data: { ...dto, role: Role.DRIVER, companyId: u.companyId } });
    await this.prisma.document.create({ data: { kind: 'DRIVER_LICENSE', userId: d.id, companyId: u.companyId } });
    await this.audit.log(u.sub, 'create', 'Driver', d.id);
    return d;
  }

  @Post('drivers/:id/active')
  async setDriverActive(@Param('id') id: string, @CurrentUser() u: AuthUser, @Body() dto: VehiclePatchDto) {
    const d = await this.prisma.user.findUnique({ where: { id } });
    if (!d || d.companyId !== u.companyId || d.role !== Role.DRIVER) throw new ForbiddenException();
    const r = await this.prisma.user.update({ where: { id }, data: { active: dto.active ?? true }, select: { id: true, active: true } });
    if (!r.active) await this.sessions.revokeUser(id);
    await this.audit.log(u.sub, r.active ? 'driver.activated' : 'driver.deactivated', 'User', id);
    return r;
  }

  @Get('documents')
  documents(@CurrentUser() u: AuthUser) {
    return this.prisma.document.findMany({
      where: { companyId: u.companyId! },
      include: { vehicle: { select: { plate: true } }, user: { select: { name: true } } },
      orderBy: { createdAt: 'asc' },
    });
  }

  /** Upload or replace a document. It goes back to PENDING for ops review. */
  @Post('documents')
  async upsertDocument(@CurrentUser() u: AuthUser, @Body() dto: DocumentDto) {
    const cid = u.companyId!;
    if (dto.vehicleId && !(await this.prisma.vehicle.findFirst({ where: { id: dto.vehicleId, carrierId: cid } }))) throw new ForbiddenException();
    if (dto.userId && !(await this.prisma.user.findFirst({ where: { id: dto.userId, companyId: cid } }))) throw new ForbiddenException();
    const existing = await this.prisma.document.findFirst({ where: { companyId: cid, kind: dto.kind, vehicleId: dto.vehicleId ?? null, userId: dto.userId ?? null } });
    const data = { number: dto.number, fileUrl: dto.fileUrl, expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null, status: 'PENDING' as const, reviewedAt: null };
    const doc = existing
      ? await this.prisma.document.update({ where: { id: existing.id }, data })
      : await this.prisma.document.create({ data: { ...data, kind: dto.kind, companyId: cid, vehicleId: dto.vehicleId, userId: dto.userId } });
    await this.audit.log(u.sub, 'upload', 'Document', doc.id, { kind: dto.kind });
    return doc;
  }

  @Get('payouts')
  payouts(@CurrentUser() u: AuthUser) {
    return this.prisma.payout.findMany({ where: { carrierId: u.companyId! }, include: { shipment: { select: { ref: true, pickupCity: true, dropCity: true } } }, orderBy: { scheduledOn: 'desc' } });
  }
}
