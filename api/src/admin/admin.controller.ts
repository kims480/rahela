import { BadRequestException, Body, Controller, Delete, Get, NotFoundException, Param, Post, Query } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { IsEmail, IsOptional, IsString, MaxLength } from 'class-validator';
import { existsSync, readdirSync, statSync, unlinkSync } from 'fs';
import { basename, extname, join } from 'path';
import { AuditService } from '../common/audit.service';
import { AuthUser, CurrentUser, Roles } from '../common/auth';
import { PrismaService } from '../common/prisma.service';
import { uploadDir } from '../files/files.controller';
import { MailService } from '../notifications/mail.service';
import { InvoiceDocService } from './invoice-doc.service';

class EmailInvoiceDto {
  @IsEmail() to: string;
  @IsOptional() @IsString() @MaxLength(600) message?: string;
}

const TYPE: Record<string, string> = { '.jpg': 'image', '.jpeg': 'image', '.png': 'image', '.webp': 'image', '.pdf': 'pdf' };

/** Files manager and invoice print / email for the operations team. */
@ApiExcludeController()
@Roles(Role.DISPATCHER)
@Controller('ops')
export class AdminController {
  constructor(private prisma: PrismaService, private audit: AuditService, private mail: MailService, private docs: InvoiceDocService) {}

  /** Where each uploaded file is used, so nothing in use gets deleted. */
  private async links() {
    const map = new Map<string, { kind: string; label: string; href: string }[]>();
    const add = (url: string | null | undefined, kind: string, label: string, href: string) => {
      if (!url) return;
      const name = basename(url.split('?')[0]);
      map.set(name, [...(map.get(name) ?? []), { kind, label, href }]);
    };
    const [docs, pods, events, ships] = await Promise.all([
      this.prisma.document.findMany({ where: { fileUrl: { not: null } }, include: { company: true, vehicle: true, user: true } }),
      this.prisma.proofOfDelivery.findMany({ include: { shipment: { select: { id: true, ref: true } } } }),
      this.prisma.shipmentEvent.findMany({ where: { photoUrls: { isEmpty: false } }, include: { shipment: { select: { id: true, ref: true } } } }),
      this.prisma.shipment.findMany({ where: { photoUrls: { isEmpty: false } }, select: { id: true, ref: true, photoUrls: true } }),
    ]);
    for (const d of docs) add(d.fileUrl, 'document', `${d.kind} · ${d.vehicle?.plate ?? d.company?.name ?? d.user?.name ?? ''}`, '/ops/carriers');
    for (const p of pods) {
      add(p.signatureUrl, 'pod', `${p.shipment.ref} · signature`, `/ops/shipments/${p.shipment.id}`);
      p.photoUrls.forEach((u) => add(u, 'pod', `${p.shipment.ref} · delivery photo`, `/ops/shipments/${p.shipment.id}`));
    }
    for (const e of events) e.photoUrls.forEach((u) => add(u, 'milestone', `${e.shipment.ref} · ${e.status}`, `/ops/shipments/${e.shipment.id}`));
    for (const s of ships) s.photoUrls.forEach((u) => add(u, 'cargo', `${s.ref} · cargo photo`, `/ops/shipments/${s.id}`));
    return map;
  }

  @Get('files')
  async files(@Query('q') q?: string, @Query('kind') kind?: string) {
    const dir = uploadDir();
    const names = existsSync(dir) ? readdirSync(dir).filter((n) => !n.startsWith('.')) : [];
    const links = await this.links();
    let files = names.map((name) => {
      const st = statSync(join(dir, name));
      return { name, url: `/uploads/${name}`, size: st.size, type: TYPE[extname(name).toLowerCase()] ?? 'other',
        modifiedAt: st.mtime, linkedTo: links.get(name) ?? [] };
    }).filter((f) => !!f);
    const totals = { count: files.length, bytes: files.reduce((a, f) => a + f.size, 0), unlinked: files.filter((f) => !f.linkedTo.length).length };
    if (kind === 'unlinked') files = files.filter((f) => !f.linkedTo.length);
    else if (kind) files = files.filter((f) => f.linkedTo.some((l) => l.kind === kind));
    if (q) { const s = q.toLowerCase(); files = files.filter((f) => f.name.includes(s) || f.linkedTo.some((l) => l.label.toLowerCase().includes(s))); }
    files.sort((a, b) => +b.modifiedAt - +a.modifiedAt);
    return { totals, files };
  }

  @Delete('files/:name')
  async deleteFile(@Param('name') name: string, @CurrentUser() u: AuthUser) {
    if (name !== basename(name) || name.startsWith('.')) throw new BadRequestException('Bad file name');
    const path = join(uploadDir(), name);
    if (!existsSync(path)) throw new NotFoundException('File not found');
    if ((await this.links()).has(name)) throw new BadRequestException('This file is used by a record and cannot be deleted.');
    unlinkSync(path);
    await this.audit.log(u.sub, 'file.delete', 'File', name);
    return { ok: true };
  }

  @Get('invoices/:id')
  invoice(@Param('id') id: string) { return this.docs.detail(id); }

  @Post('invoices/:id/email')
  async emailInvoice(@Param('id') id: string, @Body() dto: EmailInvoiceDto, @CurrentUser() u: AuthUser) {
    const d = await this.docs.detail(id);
    const note = dto.message ? `<div style="max-width:640px;margin:24px auto 0;font-family:Arial,sans-serif;white-space:pre-wrap">${dto.message.replace(/[<>&]/g, '')}</div>` : '';
    const html = this.docs.html(d).replace('<body style="', `<body style="`).replace(/(<body[^>]*>)/, `$1${note}`);
    const r = await this.mail.send({ to: dto.to, subject: `Invoice ${d.number} · ${d.shipment.ref} · ${d.total.toFixed(3)} OMR`, html,
      text: `Invoice ${d.number} for ${d.shipment.ref} (${d.shipment.from} to ${d.shipment.to}). Total ${d.total.toFixed(3)} OMR incl. VAT, due ${new Date(d.dueDate).toDateString()}.`,
      attachments: [{ filename: `${d.number}.html`, content: html, contentType: 'text/html' }] });
    await this.audit.log(u.sub, 'invoice.email', 'Invoice', id, { to: dto.to });
    return r;
  }
}
