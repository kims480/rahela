import { BadRequestException, Body, Controller, Delete, Get, NotFoundException, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { AuditService } from '../common/audit.service';
import { AuthUser, CurrentUser, Roles } from '../common/auth';
import { PrismaService } from '../common/prisma.service';
import { ENTITIES, Entity, Field } from './crud';
import { CONSIGNMENT_FIELDS } from '../waybill/waybill.service';
import { SessionsService } from '../auth/sessions.service';

const entity = (id: string): Entity => {
  const e = ENTITIES.find((x) => x.id === id);
  if (!e) throw new NotFoundException(`Unknown data set ${id}`);
  return e;
};

function coerce(f: Field, v: unknown) {
  if (v === '' || v === null || v === undefined) return f.type === 'bool' ? false : null;
  switch (f.type) {
    case 'number': case 'decimal': { const n = Number(v); if (!isFinite(n)) throw new BadRequestException(`${f.label} must be a number`); return n; }
    case 'int': { const n = Number(v); if (!Number.isInteger(n)) throw new BadRequestException(`${f.label} must be a whole number`); return n; }
    case 'bool': return v === true || v === 'true';
    case 'date': { const d = new Date(String(v)); if (isNaN(+d)) throw new BadRequestException(`${f.label} must be a date`); return d; }
    case 'enum': if (!f.options!.includes(String(v))) throw new BadRequestException(`${f.label} must be one of ${f.options!.join(', ')}`); return String(v);
    case 'phone': { const p = String(v).replace(/\s/g, ''); if (!/^\+\d{8,15}$/.test(p)) throw new BadRequestException(`${f.label} must look like +96890000000`); return p; }
    case 'email': { const e = String(v).trim().toLowerCase(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) throw new BadRequestException(`${f.label} is not a valid email`); return e; }
    default: return String(v).slice(0, 2000);
  }
}

/** Super-admin data manager: list, create, edit and delete (or archive) every core record. Every change is audited. */
@ApiExcludeController()
@Roles(Role.ADMIN)
@Controller('ops/data')
export class DataController {
  constructor(private prisma: PrismaService, private audit: AuditService, private sessions: SessionsService) {}
  private repo(e: Entity) { return (this.prisma as any)[e.model]; }

  @Get()
  schema() {
    return ENTITIES.map(({ id, label, plural, icon, fields, canCreate, remove, blockedSoft }) =>
      ({ id, label, plural, icon, fields, canCreate, remove: remove.mode === 'soft' ? { mode: 'soft', label: remove.label } : { mode: remove.mode }, blockedSoft: blockedSoft?.label ?? null }));
  }

  @Get(':entity')
  async list(@Param('entity') id: string, @Query('q') q?: string, @Query('page') page = '1', @Query('limit') limit = '25') {
    const e = entity(id);
    const take = Math.min(Number(limit) || 25, 200), skip = (Math.max(Number(page) || 1, 1) - 1) * take;
    const where = q && e.search.length ? { OR: e.search.map((k) => ({ [k]: { contains: q, mode: 'insensitive' } })) } : {};
    const [rows, total] = await Promise.all([
      this.repo(e).findMany({ where, skip, take, orderBy: e.orderBy, include: e.include }),
      this.repo(e).count({ where }),
    ]);
    return { rows: rows.map((r: any) => this.view(e, r)), total, page: Number(page) || 1, limit: take };
  }

  /** Choices for a reference field (e.g. pick a company). */
  @Get(':entity/options')
  async options(@Param('entity') id: string, @Query('q') q?: string) {
    const e = entity(id);
    const where = q && e.search.length ? { OR: e.search.map((k) => ({ [k]: { contains: q, mode: 'insensitive' } })) } : {};
    const rows = await this.repo(e).findMany({ where, take: 50, orderBy: e.orderBy, include: e.include });
    return rows.map((r: any) => ({ id: r.id, label: e.display(r) }));
  }

  private view(e: Entity, r: any) {
    const labels: Record<string, string> = {};
    for (const f of e.fields.filter((x) => x.type === 'ref')) {
      const rel = f.key.replace(/Id$/, '');
      const o = r[rel];
      if (o) labels[f.key] = o.name ?? o.plate ?? o.ref ?? o.number ?? '';
    }
    const out: any = { id: r.id, _label: e.display(r), _refs: labels };
    for (const f of e.fields) out[f.key] = r[f.key] != null && typeof r[f.key] === 'object' && 'toFixed' in r[f.key] ? Number(r[f.key]) : r[f.key];
    return out;
  }

  private data(e: Entity, body: Record<string, unknown>, creating: boolean) {
    const out: Record<string, unknown> = {};
    for (const f of e.fields) {
      if (creating ? f.create === false : f.edit === false) continue;
      if (!(f.key in body)) { if (creating && f.required) throw new BadRequestException(`${f.label} is required`); continue; }
      const v = coerce(f, body[f.key]);
      if (v === null && f.required) throw new BadRequestException(`${f.label} is required`);
      out[f.key] = v;
    }
    return out;
  }

  @Post(':entity')
  async create(@Param('entity') id: string, @Body() body: Record<string, unknown>, @CurrentUser() u: AuthUser) {
    const e = entity(id);
    if (!e.canCreate) throw new BadRequestException(`${e.plural} are created through their normal flow, not here.`);
    const r = await this.repo(e).create({ data: this.data(e, body, true), include: e.include }).catch((x: any) => this.fail(x));
    await this.audit.log(u.sub, 'admin.create', e.label, r.id, { label: e.display(r) });
    return this.view(e, r);
  }

  @Patch(':entity/:rid')
  async update(@Param('entity') id: string, @Param('rid') rid: string, @Body() body: Record<string, unknown>, @CurrentUser() u: AuthUser) {
    const e = entity(id);
    const data = this.data(e, body, false);
    if (e.id === 'users' && rid === u.sub && (data.active === false || (data.role && data.role !== Role.ADMIN))) {
      throw new BadRequestException('You cannot deactivate or demote your own account.');
    }
    const before = await this.repo(e).findUnique({ where: { id: rid } });
    if (!before) throw new NotFoundException();
    if (e.id === 'shipments' && before.waybillNo && CONSIGNMENT_FIELDS.some((k) => k in data && String(data[k]) !== String(before[k]))) {
      throw new BadRequestException('The transport document has been issued; its details are frozen. Add extra expenses as charges instead.');
    }
    const r = await this.repo(e).update({ where: { id: rid }, data, include: e.include }).catch((x: any) => this.fail(x));
    const changed = Object.fromEntries(Object.keys(data).filter((k) => String(before[k]) !== String(r[k])).map((k) => [k, { from: before[k], to: r[k] }]));
    await this.audit.log(u.sub, 'admin.update', e.label, rid, changed);
    // Deactivated or moved to another role/company: end their sessions now, not in 15 minutes.
    if (e.id === 'users' && ['active', 'role', 'companyId'].some((k) => k in changed)) await this.sessions.revokeUser(rid);
    return this.view(e, r);
  }

  @Delete(':entity/:rid')
  async remove(@Param('entity') id: string, @Param('rid') rid: string, @CurrentUser() u: AuthUser) {
    const e = entity(id);
    if (e.id === 'users' && rid === u.sub) throw new BadRequestException('You cannot remove your own account.');
    const rec = await this.repo(e).findUnique({ where: { id: rid },
      ...(e.blockers ? { include: { _count: { select: Object.fromEntries(e.blockers.map((b) => [b, true])) } } } : {}) });
    if (!rec) throw new NotFoundException();
    const linked = e.blockers?.some((b) => rec._count?.[b] > 0);
    if (e.remove.mode === 'hard' && !linked) {
      await this.repo(e).delete({ where: { id: rid } }).catch((x: any) => this.fail(x));
      await this.audit.log(u.sub, 'admin.delete', e.label, rid, { label: e.display(rec) });
      return { result: 'deleted' };
    }
    const soft = e.remove.mode === 'soft' ? e.remove : e.blockedSoft;
    if (!soft) throw new BadRequestException(`This ${e.label.toLowerCase()} is linked to other records and cannot be deleted.`);
    await this.repo(e).update({ where: { id: rid }, data: soft.data });
    if (e.id === 'users') await this.sessions.revokeUser(rid);
    await this.audit.log(u.sub, 'admin.archive', e.label, rid, { label: e.display(rec), state: soft.label });
    return { result: soft.label };
  }

  private fail(x: any): never {
    if (x?.code === 'P2002') throw new BadRequestException(`That ${x.meta?.target ?? 'value'} is already used.`);
    if (x?.code === 'P2003') throw new BadRequestException('A linked record does not exist.');
    throw new BadRequestException(x?.message?.split('\n').pop() ?? 'Could not save');
  }
}
