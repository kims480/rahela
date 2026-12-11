import { BadRequestException, Body, Controller, Delete, Get, NotFoundException, Param, Patch, Post } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsIn, IsNumber, IsOptional, IsString, Matches, MaxLength, Min } from 'class-validator';
import { AuditService } from '../common/audit.service';
import { AuthUser, CurrentUser, Roles } from '../common/auth';
import { PrismaService } from '../common/prisma.service';
import { POLICIES, STATUSES } from './catalogue';
import { ComplianceService, OPERATING_CARD } from './compliance.service';

const REG_STATUSES = ['NOT_STARTED', 'PREPARING', 'APPLIED', 'APPROVED', 'REJECTED'];
const FILE = /^\/uploads\/[\w-]+\.(png|jpe?g|webp|pdf)$/;

class PolicyDto {
  @IsIn([...STATUSES, '']) status: string;
  @IsOptional() @IsString() @MaxLength(120) owner?: string;
  @IsOptional() @IsString() @MaxLength(600) nextAction?: string;
  @IsOptional() @IsString() @MaxLength(2000) note?: string;
  @IsOptional() @IsDateString() dueDate?: string | null;
}
class RegistrationDto {
  @IsOptional() @IsString() @MaxLength(200) title?: string;
  @IsOptional() @IsString() @MaxLength(200) titleAr?: string;
  @IsOptional() @IsString() @MaxLength(200) authority?: string;
  @IsOptional() @IsString() @MaxLength(60) article?: string;
  @IsOptional() @IsString() @MaxLength(1000) requirement?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) required?: string[];
  @IsOptional() @IsIn(REG_STATUSES) status?: string;
  @IsOptional() @IsString() @MaxLength(120) referenceNo?: string;
  @IsOptional() @IsDateString() appliedAt?: string | null;
  @IsOptional() @IsDateString() issuedAt?: string | null;
  @IsOptional() @IsDateString() expiresAt?: string | null;
  @IsOptional() @IsNumber() @Min(0) fee?: number | null;
  @IsOptional() @IsBoolean() feePaid?: boolean;
  @IsOptional() @IsString() @MaxLength(300) contact?: string;
  @IsOptional() @IsString() @MaxLength(120) owner?: string;
  @IsOptional() @IsString() @MaxLength(4000) notes?: string;
}
class RegDocDto {
  @IsString() @MaxLength(160) name: string;
  @IsString() @Matches(FILE) fileUrl: string;
}
class CarrierDto {
  @IsOptional() @IsString() @MaxLength(60) licenseNo?: string;
  @IsOptional() @IsDateString() licenseExpiry?: string | null;
  @IsOptional() @IsString() @MaxLength(60) contractNo?: string;
  @IsOptional() @IsDateString() contractStart?: string | null;
  @IsOptional() @IsDateString() contractEnd?: string | null;
}
class CardDto {
  @IsString() @MaxLength(60) number: string;
  @IsDateString() expiresAt: string;
  @IsOptional() @Matches(FILE) fileUrl?: string;
}
class TrainingDto {
  @IsOptional() @IsDateString() trainingCompletedAt?: string | null;
  @IsOptional() @IsString() @MaxLength(80) trainingRef?: string;
}

const date = (v?: string | null) => (v === undefined ? undefined : v ? new Date(v) : null);
const text = (v?: string) => (v === undefined ? undefined : v.trim() || null);

/** MTCIT > Policies and MTCIT > Registrations (super admin). */
@ApiExcludeController()
@Roles(Role.ADMIN)
@Controller('ops/mtcit')
export class ComplianceController {
  constructor(private prisma: PrismaService, private audit: AuditService, private svc: ComplianceService) {}

  @Get('policies')
  policies() { return this.svc.policies(); }

  @Patch('policies/:id')
  async policy(@Param('id') id: string, @Body() dto: PolicyDto, @CurrentUser() u: AuthUser) {
    if (!POLICIES.some((p) => p.id === id)) throw new NotFoundException();
    if (!dto.status) { // back to the built-in assessment
      await this.prisma.compliancePolicy.deleteMany({ where: { id } });
      await this.audit.log(u.sub, 'mtcit:policy:reset', 'CompliancePolicy', id);
      return { ok: true };
    }
    const data = { status: dto.status, owner: text(dto.owner), nextAction: text(dto.nextAction), note: text(dto.note), dueDate: date(dto.dueDate), reviewedAt: new Date(), reviewedById: u.sub };
    const row = await this.prisma.compliancePolicy.upsert({ where: { id }, create: { id, ...data }, update: data });
    await this.audit.log(u.sub, 'mtcit:policy', 'CompliancePolicy', id, { status: dto.status, note: data.note });
    return row;
  }

  // ---------- Registrations ----------
  @Get('registrations')
  async registrations() {
    await this.svc.ensureRegistrations();
    const now = new Date();
    const rows = await this.prisma.registration.findMany({ include: { documents: { orderBy: { createdAt: 'desc' } } }, orderBy: [{ sort: 'asc' }, { createdAt: 'asc' }] });
    return rows.map((r) => ({ ...r, state: this.svc.regState(r, now), daysLeft: r.expiresAt ? Math.ceil((r.expiresAt.getTime() - now.getTime()) / 86_400_000) : null }));
  }

  @Get('registrations/:id/history')
  async history(@Param('id') id: string) {
    const rows = await this.prisma.auditLog.findMany({ where: { entity: 'Registration', entityId: id }, orderBy: { at: 'desc' }, take: 100 });
    const users = await this.prisma.user.findMany({ where: { id: { in: rows.map((r) => r.actorId!).filter(Boolean) } }, select: { id: true, name: true } });
    const name = new Map(users.map((x) => [x.id, x.name]));
    return rows.map((r) => ({ ...r, actor: r.actorId ? name.get(r.actorId) ?? null : null }));
  }

  @Post('registrations')
  async create(@Body() dto: RegistrationDto, @CurrentUser() u: AuthUser) {
    if (!dto.title || !dto.authority) throw new BadRequestException('Title and authority are required');
    const r = await this.prisma.registration.create({ data: this.regData(dto) as any });
    await this.audit.log(u.sub, 'created', 'Registration', r.id, { title: r.title });
    return r;
  }

  @Patch('registrations/:id')
  async update(@Param('id') id: string, @Body() dto: RegistrationDto, @CurrentUser() u: AuthUser) {
    const cur = await this.prisma.registration.findUnique({ where: { id } });
    if (!cur) throw new NotFoundException();
    const data: any = this.regData(dto);
    if (data.expiresAt !== undefined && String(data.expiresAt) !== String(cur.expiresAt)) data.remindedAt = null;
    const r = await this.prisma.registration.update({ where: { id }, data });
    const changed = Object.keys(data).filter((k) => k !== 'remindedAt' && String((cur as any)[k]) !== String(data[k]));
    await this.audit.log(u.sub, 'updated', 'Registration', id, Object.fromEntries(changed.map((k) => [k, data[k]])));
    return r;
  }

  @Delete('registrations/:id')
  async remove(@Param('id') id: string, @CurrentUser() u: AuthUser) {
    const r = await this.prisma.registration.findUnique({ where: { id } });
    if (!r) throw new NotFoundException();
    if (r.key) throw new BadRequestException('Mandatory registrations cannot be deleted. Set the status instead.');
    await this.prisma.registration.delete({ where: { id } });
    await this.audit.log(u.sub, 'deleted', 'Registration', id, { title: r.title });
    return { ok: true };
  }

  @Post('registrations/:id/documents')
  async addDoc(@Param('id') id: string, @Body() dto: RegDocDto, @CurrentUser() u: AuthUser) {
    if (!(await this.prisma.registration.findUnique({ where: { id } }))) throw new NotFoundException();
    const d = await this.prisma.registrationDocument.create({ data: { registrationId: id, name: dto.name.trim(), fileUrl: dto.fileUrl, uploadedById: u.sub } });
    await this.audit.log(u.sub, 'document added', 'Registration', id, { name: d.name, file: d.fileUrl });
    return d;
  }

  @Delete('registrations/:id/documents/:docId')
  async removeDoc(@Param('id') id: string, @Param('docId') docId: string, @CurrentUser() u: AuthUser) {
    const d = await this.prisma.registrationDocument.findFirst({ where: { id: docId, registrationId: id } });
    if (!d) throw new NotFoundException();
    await this.prisma.registrationDocument.delete({ where: { id: docId } });
    await this.audit.log(u.sub, 'document removed', 'Registration', id, { name: d.name, file: d.fileUrl });
    return { ok: true };
  }

  private regData(dto: RegistrationDto) {
    const out: Record<string, unknown> = {
      title: text(dto.title), titleAr: text(dto.titleAr), authority: text(dto.authority), article: text(dto.article), requirement: text(dto.requirement),
      required: dto.required?.map((s) => s.trim()).filter(Boolean), status: dto.status, referenceNo: text(dto.referenceNo),
      appliedAt: date(dto.appliedAt), issuedAt: date(dto.issuedAt), expiresAt: date(dto.expiresAt),
      fee: dto.fee === undefined ? undefined : dto.fee, feePaid: dto.feePaid, contact: text(dto.contact), owner: text(dto.owner), notes: text(dto.notes),
    };
    if (out.title === null || out.authority === null) throw new BadRequestException('Title and authority cannot be empty');
    return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined));
  }

  // ---------- Providers: carriers, vehicles, drivers ----------
  @Get('providers')
  providers() { return this.svc.providers(); }

  @Patch('carriers/:id')
  async carrier(@Param('id') id: string, @Body() dto: CarrierDto, @CurrentUser() u: AuthUser) {
    const c = await this.prisma.company.findUnique({ where: { id } });
    if (!c || c.type !== 'CARRIER') throw new NotFoundException();
    const data: any = Object.fromEntries(Object.entries({ licenseNo: text(dto.licenseNo), licenseExpiry: date(dto.licenseExpiry), contractNo: text(dto.contractNo),
      contractStart: date(dto.contractStart), contractEnd: date(dto.contractEnd) }).filter(([, v]) => v !== undefined));
    const next = { ...c, ...data };
    if (next.contractStart && next.contractEnd && next.contractEnd < next.contractStart) throw new BadRequestException('The contract ends before it starts');
    if (next.contractEnd && next.licenseExpiry && next.contractEnd > next.licenseExpiry) throw new BadRequestException('The contract cannot run past the carrier licence expiry (Article 14)');
    const r = await this.prisma.company.update({ where: { id }, data });
    await this.audit.log(u.sub, 'mtcit:carrier', 'Company', id, data);
    return r;
  }

  @Patch('vehicles/:id/card')
  async card(@Param('id') id: string, @Body() dto: CardDto, @CurrentUser() u: AuthUser) {
    const v = await this.prisma.vehicle.findUnique({ where: { id }, include: { documents: { where: { kind: OPERATING_CARD }, orderBy: { createdAt: 'desc' }, take: 1 } } });
    if (!v) throw new NotFoundException();
    const data = { number: dto.number.trim(), expiresAt: new Date(dto.expiresAt), status: 'APPROVED' as const, reviewedAt: new Date(), ...(dto.fileUrl ? { fileUrl: dto.fileUrl } : {}) };
    const d = v.documents[0]
      ? await this.prisma.document.update({ where: { id: v.documents[0].id }, data })
      : await this.prisma.document.create({ data: { kind: OPERATING_CARD, vehicleId: id, companyId: v.carrierId, ...data } });
    await this.audit.log(u.sub, 'mtcit:operating-card', 'Vehicle', id, { number: d.number, expiresAt: d.expiresAt });
    return d;
  }

  @Patch('drivers/:id')
  async driver(@Param('id') id: string, @Body() dto: TrainingDto, @CurrentUser() u: AuthUser) {
    const d = await this.prisma.user.findUnique({ where: { id } });
    if (!d || d.role !== Role.DRIVER) throw new NotFoundException();
    const data: any = Object.fromEntries(Object.entries({ trainingCompletedAt: date(dto.trainingCompletedAt), trainingRef: text(dto.trainingRef) }).filter(([, v]) => v !== undefined));
    const r = await this.prisma.user.update({ where: { id }, data, select: { id: true, name: true, trainingCompletedAt: true, trainingRef: true } });
    await this.audit.log(u.sub, 'mtcit:training', 'User', id, data);
    return r;
  }
}
