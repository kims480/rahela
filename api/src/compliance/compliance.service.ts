import { BadRequestException, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Role } from '@prisma/client';
import { CacheService } from '../common/cache.service';
import { PrismaService } from '../common/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { SettingsService } from '../settings/settings.service';
import { FEES, POLICIES, Policy, REGISTRATIONS, SECTIONS, STATUSES, Status } from './catalogue';

const DAY = 86_400_000;
const REMIND = [60, 30, 7, 0];
export const OPERATING_CARD = 'OPERATING_CARD';

export const DOC_LABEL: Record<string, string> = {
  CR: 'Commercial registration', NAQL_CARD: 'Naql card', VEHICLE_REG: 'Vehicle registration (Mulkiya)', INSURANCE: 'Insurance',
  DRIVER_LICENSE: 'Driving licence', ID: 'ID card', OPERATING_CARD: 'Operating card',
};
type Doc = { kind: string; expiresAt: Date | null; status: string; createdAt: Date };
/** Newest document of a list (a renewal replaces the older copy). */
const newest = <T extends Doc>(docs: T[]) => docs.slice().sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
/** "Insurance expired 3 Dec 2026" for every kind whose newest copy is past its date. */
function expiredDocs(docs: Doc[], now: Date) {
  const kinds = [...new Set(docs.map((d) => d.kind))];
  return kinds.flatMap((k) => {
    const d = newest(docs.filter((x) => x.kind === k));
    if (!d?.expiresAt || d.status === 'REJECTED' || d.expiresAt >= now) return [];
    return [`${DOC_LABEL[k] ?? k} expired ${d.expiresAt.toISOString().slice(0, 10)}`];
  });
}

type Live = { text: string; textAr?: string; tone: 'ok' | 'warn' | 'bad' | 'muted'; status?: Status };

/**
 * MTCIT compliance (Ministerial Decision 114/2021): live checks behind MTCIT > Policies,
 * provider record checks used when quoting and assigning, and expiry reminders for registrations.
 */
@Injectable()
export class ComplianceService implements OnModuleInit, OnModuleDestroy {
  private log = new Logger('MTCIT');
  private timer?: NodeJS.Timeout;
  constructor(private prisma: PrismaService, private settings: SettingsService, private cache: CacheService, private notify: NotificationsService) {}

  onModuleInit() {
    if (process.env.NODE_ENV === 'test') return;
    const run = () => this.sweep().catch((e) => this.log.warn(`reminder sweep failed: ${e.message}`));
    setTimeout(run, 60_000).unref();
    this.timer = setInterval(run, 6 * 3_600_000);
    this.timer.unref();
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  // ---------- Provider records ----------
  carrierIssues(c: { licenseNo: string | null; licenseExpiry: Date | null; contractNo: string | null; contractEnd: Date | null }, now = new Date()) {
    const out: string[] = [];
    if (!c.licenseNo) out.push('Licence number missing');
    if (!c.licenseExpiry) out.push('Licence expiry missing');
    else if (c.licenseExpiry < now) out.push('Licence expired');
    if (!c.contractNo || !c.contractEnd) out.push('No contract recorded');
    else if (c.contractEnd < now) out.push('Contract ended');
    else if (c.licenseExpiry && c.contractEnd > c.licenseExpiry) out.push('Contract runs past the licence');
    return out;
  }
  vehicleIssues(card: { number: string | null; expiresAt: Date | null; status: string } | undefined, now = new Date()) {
    if (!card || !card.number) return ['No operating card'];
    if (card.status === 'REJECTED') return ['Operating card rejected'];
    if (card.status === 'PENDING') return ['Operating card awaiting review'];
    if (!card.expiresAt) return ['Operating card expiry missing'];
    return card.expiresAt < now ? ['Operating card expired'] : [];
  }
  driverIssues(d: { trainingCompletedAt: Date | null }) {
    return d.trainingCompletedAt ? [] : ['Training not recorded'];
  }

  async mode() { return (await this.settings.get('MTCIT_ENFORCEMENT')) ?? 'warn'; }

  /** What stops this carrier / vehicle / driver from working under MD 114/2021. */
  async issues(ids: { carrierId?: string | null; vehicleId?: string | null; driverId?: string | null }) {
    const out: string[] = [];
    if (ids.carrierId) {
      const c = await this.prisma.company.findUnique({ where: { id: ids.carrierId } });
      if (c) out.push(...this.carrierIssues(c).map((x) => `${c.name}: ${x}`));
    }
    if (ids.vehicleId) {
      const v = await this.prisma.vehicle.findUnique({ where: { id: ids.vehicleId }, include: { documents: { where: { kind: OPERATING_CARD }, orderBy: { createdAt: 'desc' }, take: 1 } } });
      if (v) out.push(...this.vehicleIssues(v.documents[0]).map((x) => `${v.plate}: ${x}`));
    }
    if (ids.driverId) {
      const d = await this.prisma.user.findUnique({ where: { id: ids.driverId } });
      if (d) out.push(...this.driverIssues(d).map((x) => `${d.name}: ${x}`));
    }
    return out;
  }

  /**
   * Eligibility for a quote, an assignment or the start of a trip (blueprint: re-check before quote, assignment and trip).
   * - blocks: a credential past its expiry date, a rejected or suspended record, an inactive truck or driver.
   *   These stop only the element they belong to (one truck or one driver), never a compliant fleet, whatever the
   *   MTCIT mode, unless an admin switched MTCIT checks Off.
   * - Missing or unreviewed records follow the MTCIT mode: Block refuses, Warn only reports them.
   */
  async check(ids: { carrierId?: string | null; vehicleId?: string | null; driverId?: string | null }, now = new Date()) {
    const mode = await this.mode();
    const hard: string[] = [];
    const soft: string[] = [];
    const isHard = (x: string) => / expired| ended|rejected/i.test(x);
    const split = (who: string, list: string[]) => list.forEach((x) => (isHard(x) ? hard : soft).push(`${who}: ${x}`));
    if (ids.carrierId) {
      const c = await this.prisma.company.findUnique({ where: { id: ids.carrierId }, include: { documents: { where: { vehicleId: null, userId: null } } } });
      if (c) {
        if (c.status !== 'APPROVED') hard.push(`${c.name}: Carrier is ${c.status.toLowerCase()}`);
        split(c.name, [...this.carrierIssues(c, now), ...expiredDocs(c.documents, now)]);
      }
    }
    if (ids.vehicleId) {
      const v = await this.prisma.vehicle.findUnique({ where: { id: ids.vehicleId }, include: { documents: true } });
      if (v) {
        if (!v.active) hard.push(`${v.plate}: Vehicle is switched off`);
        const card = newest(v.documents.filter((d) => d.kind === OPERATING_CARD));
        split(v.plate, [...this.vehicleIssues(card, now), ...expiredDocs(v.documents.filter((d) => d.kind !== OPERATING_CARD), now)]);
      }
    }
    if (ids.driverId) {
      const d = await this.prisma.user.findUnique({ where: { id: ids.driverId }, include: { documents: true } });
      if (d) {
        if (!d.active) hard.push(`${d.name}: Driver account is switched off`);
        split(d.name, [...this.driverIssues(d), ...expiredDocs(d.documents, now)]);
      }
    }
    if (mode === 'off') return { blocks: [] as string[], warnings: [] as string[], mode };
    return mode === 'block' ? { blocks: [...hard, ...soft], warnings: [] as string[], mode } : { blocks: hard, warnings: soft, mode };
  }

  /** Throws when a record blocks the work; returns the warnings otherwise. */
  async enforce(ids: { carrierId?: string | null; vehicleId?: string | null; driverId?: string | null }) {
    const r = await this.check(ids);
    if (r.blocks.length) throw new BadRequestException(`MTCIT requirements not met: ${r.blocks.join('; ')}`);
    return r.warnings;
  }

  /** Drivers and trucks of a carrier, each with what blocks it, for the assignment pickers. */
  async fleetEligibility(carrierId: string, truckType?: string) {
    const [vehicles, drivers, carrier] = await Promise.all([
      this.prisma.vehicle.findMany({ where: { carrierId }, orderBy: { plate: 'asc' } }),
      this.prisma.user.findMany({ where: { companyId: carrierId, role: Role.DRIVER }, orderBy: { name: 'asc' } }),
      this.check({ carrierId }),
    ]);
    const vs = await Promise.all(vehicles.map(async (v) => {
      const r = await this.check({ vehicleId: v.id });
      const blocks = [...r.blocks];
      if (truckType && v.truckType !== truckType) blocks.unshift(`${v.plate}: ${v.truckType} does not match the requested ${truckType}`);
      return { id: v.id, plate: v.plate, truckType: v.truckType, capacityT: v.capacityT, eligible: !blocks.length, blocks, warnings: r.warnings };
    }));
    const ds = await Promise.all(drivers.map(async (d) => {
      const r = await this.check({ driverId: d.id });
      return { id: d.id, name: d.name, phone: d.phone, eligible: !r.blocks.length, blocks: r.blocks, warnings: r.warnings };
    }));
    return { carrier: { eligible: !carrier.blocks.length, blocks: carrier.blocks, warnings: carrier.warnings }, vehicles: vs, drivers: ds, mode: carrier.mode };
  }

  /** Credentials expiring within `days` (or already expired) on active carriers, trucks and drivers: feeds Needs action. */
  async expiring(days = 30, now = new Date()) {
    const until = new Date(now.getTime() + days * DAY);
    const docs = await this.prisma.document.findMany({
      where: { expiresAt: { not: null, lte: until }, status: { not: 'REJECTED' } },
      include: { company: { select: { id: true, name: true, status: true, type: true } }, vehicle: { select: { id: true, plate: true, active: true } }, user: { select: { id: true, name: true, active: true } } },
      orderBy: { expiresAt: 'asc' },
    });
    // Only the newest document of each kind per owner counts: a renewed card hides the old one.
    const all = await this.prisma.document.findMany({ where: { kind: { in: [...new Set(docs.map((d) => d.kind))] } }, select: { id: true, kind: true, companyId: true, vehicleId: true, userId: true, createdAt: true } });
    const owner = (d: { kind: string; companyId: string | null; vehicleId: string | null; userId: string | null }) => `${d.kind}|${d.vehicleId ?? ''}|${d.userId ?? ''}|${d.vehicleId || d.userId ? '' : d.companyId ?? ''}`;
    const latest = new Map<string, { id: string; createdAt: Date }>();
    for (const d of all) { const k = owner(d); const cur = latest.get(k); if (!cur || d.createdAt > cur.createdAt) latest.set(k, d); }
    return docs.filter((d) => latest.get(owner(d))?.id === d.id)
      .filter((d) => d.vehicle ? d.vehicle.active : d.user ? d.user.active : d.company?.type === 'CARRIER' && d.company.status === 'APPROVED')
      .map((d) => ({ id: d.id, kind: d.kind, label: DOC_LABEL[d.kind] ?? d.kind, expiresAt: d.expiresAt!, expired: d.expiresAt! < now,
        owner: d.vehicle?.plate ?? d.user?.name ?? d.company?.name ?? '-', carrierId: d.companyId }));
  }

  async providers() {
    const now = new Date();
    const [carriers, vehicles, drivers] = await Promise.all([
      this.prisma.company.findMany({ where: { type: 'CARRIER', status: { not: 'REJECTED' } }, orderBy: { name: 'asc' } }),
      this.prisma.vehicle.findMany({ include: { carrier: { select: { id: true, name: true, status: true } }, documents: { where: { kind: OPERATING_CARD }, orderBy: { createdAt: 'desc' }, take: 1 } }, orderBy: { plate: 'asc' } }),
      this.prisma.user.findMany({ where: { role: Role.DRIVER }, include: { company: { select: { id: true, name: true, status: true } } }, orderBy: { name: 'asc' } }),
    ]);
    return {
      carriers: carriers.map((c) => ({ id: c.id, name: c.name, status: c.status, crNumber: c.crNumber, licenseNo: c.licenseNo, licenseExpiry: c.licenseExpiry,
        contractNo: c.contractNo, contractStart: c.contractStart, contractEnd: c.contractEnd, issues: this.carrierIssues(c, now) })),
      vehicles: vehicles.map((v) => {
        const card = v.documents[0];
        return { id: v.id, plate: v.plate, truckType: v.truckType, active: v.active, carrier: v.carrier,
          card: card ? { id: card.id, number: card.number, expiresAt: card.expiresAt, fileUrl: card.fileUrl, status: card.status } : null,
          issues: this.vehicleIssues(card, now) };
      }),
      drivers: drivers.map((d) => ({ id: d.id, name: d.name, phone: d.phone, active: d.active, carrier: d.company,
        trainingCompletedAt: d.trainingCompletedAt, trainingRef: d.trainingRef, issues: this.driverIssues(d) })),
    };
  }

  // ---------- Registrations ----------
  async ensureRegistrations() {
    const have = new Set((await this.prisma.registration.findMany({ where: { key: { not: null } }, select: { key: true } })).map((r) => r.key));
    const missing = REGISTRATIONS.filter((r) => !have.has(r.key));
    if (!missing.length) return;
    await this.prisma.registration.createMany({ skipDuplicates: true, data: missing.map((r) => ({
      key: r.key, title: r.title, titleAr: r.titleAr, authority: r.authority, article: r.article ?? null, requirement: r.requirement,
      required: r.required, fee: r.fee ?? null, sort: REGISTRATIONS.findIndex((x) => x.key === r.key),
    })) });
  }

  /** Approved and in date, or past its expiry. */
  regState(r: { status: string; expiresAt: Date | null }, now = new Date()) {
    if (r.expiresAt && r.expiresAt < now) return 'EXPIRED';
    return r.status;
  }

  async sweep() {
    if ((await this.cache.hit(`mtcit:sweep:${Math.floor(Date.now() / 3_600_000)}`, 3600)) > 1) return; // one API copy per hour
    const now = Date.now();
    const regs = await this.prisma.registration.findMany({ where: { expiresAt: { not: null } } });
    const admins = (await this.prisma.user.findMany({ where: { role: Role.ADMIN, active: true }, select: { id: true } })).map((u) => u.id);
    for (const r of regs) {
      const days = Math.ceil((r.expiresAt!.getTime() - now) / DAY);
      const due = REMIND.find((t) => days <= t && (r.remindedAt == null || r.remindedAt > t));
      if (due === undefined) continue;
      const body = days < 0 ? `${r.title} expired ${-days} days ago.` : days === 0 ? `${r.title} expires today.` : `${r.title} expires in ${days} days.`;
      await this.notify.send(admins, 'MTCIT registration expiring', body, '/ops/mtcit/registrations');
      await this.prisma.registration.update({ where: { id: r.id }, data: { remindedAt: Math.min(...REMIND.filter((t) => days <= t)) } });
    }
  }

  // ---------- Policies ----------
  private async transfers() {
    const s = (k: string) => this.settings.get(k);
    const [wa, sms, gh, smtp, fcm, pay] = await Promise.all([s('WHATSAPP_PROVIDER'), s('SMS_PROVIDER'), s('GITHUB_ISSUES'), s('SMTP_HOST'), s('FCM_PROJECT_ID'), s('PAYMENT_PROVIDER')]);
    const abroad = (p?: string) => !!p && !['log', 'http'].includes(p);
    return [
      { service: `WhatsApp messages (${wa ?? 'log'})`, data: 'Phone numbers, sign-in codes, shipment updates', location: abroad(wa) ? 'Outside Oman' : 'Not sending', active: abroad(wa), personal: true },
      { service: `SMS messages (${sms ?? 'log'})`, data: 'Phone numbers, sign-in codes, shipment updates', location: sms === 'http' ? 'Local Omani gateway' : abroad(sms) ? 'Outside Oman' : 'Not sending', active: abroad(sms), personal: true },
      { service: 'Map tiles (OpenStreetMap)', data: 'Viewer IP address and map area; no shipment data', location: 'Outside Oman', active: true, personal: false },
      { service: 'Bug reports to GitHub', data: 'Bug text with phone numbers and emails removed', location: 'Outside Oman', active: gh === 'on', personal: false },
      { service: 'Invoice email (SMTP)', data: 'Customer email address and invoice', location: smtp ? `Depends on ${smtp}` : 'Not set up', active: !!smtp, personal: true },
      { service: 'Push notifications (Firebase)', data: 'Device token and notification text', location: 'Outside Oman', active: !!fcm, personal: true },
      { service: `Payments (${pay ?? 'demo'})`, data: 'Payment amount and reference', location: pay === 'thawani' ? 'Oman (Thawani)' : 'Demo, no transfer', active: false, personal: false },
      { service: 'Web fonts and icons', data: 'None (served from Rahelah)', location: 'Self-hosted', active: false, personal: false },
    ];
  }

  async policies() {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const yearStart = new Date(now.getFullYear(), 0, 1);
    await this.ensureRegistrations();
    const [overrides, regs, prov, docsAll, docsMonth, docsYear, moved, hazardous, rated, openFeedback, apiClients, mode, hosting, naqlMode, naqlUrl, naqlKey, pay, feeRaw, transfers] = await Promise.all([
      this.prisma.compliancePolicy.findMany(),
      this.prisma.registration.findMany(),
      this.providers(),
      this.prisma.shipment.count({ where: { waybillNo: { not: null } } }),
      this.prisma.shipment.count({ where: { waybillIssuedAt: { gte: monthStart } } }),
      this.prisma.shipment.count({ where: { waybillIssuedAt: { gte: yearStart } } }),
      this.prisma.shipment.count({ where: { waybillNo: null, status: { in: ['LOADED', 'IN_TRANSIT', 'AT_DROPOFF', 'DELIVERED', 'DISPUTED'] } } }),
      this.prisma.shipment.count({ where: { hazardous: true, waybillNo: { not: null } } }),
      this.prisma.shipment.aggregate({ where: { rating: { not: null } }, _count: true, _avg: { rating: true } }),
      this.prisma.feedback.count({ where: { status: { in: ['NEW', 'TRIAGED'] } } }),
      this.prisma.apiClient.count({ where: { active: true } }),
      this.mode(), this.settings.get('HOSTING_IN_OMAN'), this.settings.get('NAQL_MODE'), this.settings.get('NAQL_API_URL'), this.settings.get('NAQL_API_KEY'),
      this.settings.get('PAYMENT_PROVIDER'), this.settings.get('MTCIT_DOC_FEE'), this.transfers(),
    ]);
    const fee = Number(feeRaw ?? 1) || 1;
    const regBy = new Map(regs.filter((r) => r.key).map((r) => [r.key!, r]));
    const regOk = (key: string) => { const r = regBy.get(key); return !!r && this.regState(r, now) === 'APPROVED'; };
    const activeCarriers = prov.carriers.filter((c) => c.status === 'APPROVED');
    const badCarriers = activeCarriers.filter((c) => c.issues.some((i) => i.startsWith('Licence')));
    const badContracts = activeCarriers.filter((c) => c.issues.some((i) => !i.startsWith('Licence')));
    const activeVehicles = prov.vehicles.filter((v) => v.active && v.carrier.status === 'APPROVED');
    const badVehicles = activeVehicles.filter((v) => v.issues.length);
    const activeDrivers = prov.drivers.filter((d) => d.active && d.carrier?.status === 'APPROVED');
    const badDrivers = activeDrivers.filter((d) => d.issues.length);
    const blocked = badCarriers.length + badContracts.length + badVehicles.length + badDrivers.length;
    const personal = transfers.filter((t) => t.active && t.personal);
    const n = (x: number, one: string, many = `${one}s`) => `${x} ${x === 1 ? one : many}`;

    const L = (text: string, textAr: string, tone: Live['tone'], status?: Status): Live => ({ text, textAr, tone, status });
    const live: Record<string, Live> = {
      'REG-001': naqlMode === 'on' && naqlUrl && naqlKey ? L('Sending documents to Naql', 'الوثائق تُرسل إلى منصة نقل', 'ok', 'COMPLIANT')
        : naqlMode === 'on' ? L('Switched on, details missing', 'مفعّل لكن البيانات ناقصة', 'warn') : L('Switched off until access is granted', 'متوقف حتى منح الصلاحية', 'warn'),
      'REG-002': moved ? L(`${n(moved, 'shipment')} moved without a document (before this rule)`, `${moved} شحنة نُقلت دون وثيقة (قبل تطبيق القاعدة)`, 'warn', 'PARTIAL')
        : L(`${n(docsAll, 'document')} issued, ${docsMonth} this month`, `${docsAll} وثيقة صادرة، ${docsMonth} هذا الشهر`, 'ok'),
      'REG-003': activeCarriers.length ? L(`${badCarriers.length} of ${n(activeCarriers.length, 'approved carrier')} missing or expired licence`, `${badCarriers.length} من ${activeCarriers.length} ناقل معتمد بترخيص ناقص أو منتهٍ`, badCarriers.length ? 'warn' : 'ok', badCarriers.length ? 'PARTIAL' : 'COMPLIANT')
        : L('No approved carriers yet', 'لا يوجد ناقلون معتمدون بعد', 'muted', 'PARTIAL'),
      'REG-004': activeVehicles.length ? L(`${badVehicles.length} of ${n(activeVehicles.length, 'active vehicle')} without a valid operating card`, `${badVehicles.length} من ${activeVehicles.length} مركبة نشطة دون بطاقة تشغيل سارية`, badVehicles.length ? 'warn' : 'ok', badVehicles.length ? 'PARTIAL' : 'COMPLIANT')
        : L('No active vehicles', 'لا توجد مركبات نشطة', 'muted', 'PARTIAL'),
      'REG-005': L(`Mode: ${mode}. ${n(blocked, 'record')} would be blocked`, `الوضع: ${mode === 'block' ? 'منع' : mode === 'warn' ? 'تنبيه فقط' : 'متوقف'}. ${blocked} سجل سيُمنع`, mode === 'block' ? 'ok' : 'warn', mode === 'block' ? 'COMPLIANT' : mode === 'warn' ? 'PARTIAL' : 'NOT_YET'),
      'REG-006': L(`${badContracts.length} of ${n(activeCarriers.length, 'approved carrier')} without a valid contract`, `${badContracts.length} من ${activeCarriers.length} ناقل معتمد دون عقد ساري`, badContracts.length ? 'warn' : 'ok', activeCarriers.length && !badContracts.length ? 'COMPLIANT' : 'PARTIAL'),
      'REG-007': L(`${badDrivers.length} of ${n(activeDrivers.length, 'active driver')} without training recorded`, `${badDrivers.length} من ${activeDrivers.length} سائق نشط دون تدريب مسجل`, badDrivers.length ? 'warn' : 'ok', activeDrivers.length && !badDrivers.length ? 'COMPLIANT' : 'PARTIAL'),
      'REG-008': hosting === 'yes' ? L('Hosted in an Oman data centre', 'مستضاف في مركز بيانات داخل عُمان', 'ok', 'COMPLIANT') : L('Hosted outside Oman', 'مستضاف خارج عُمان', 'bad', 'NOT_MET'),
      'REG-009': personal.length ? L(`${n(personal.length, 'active service')} sending personal data abroad`, `${personal.length} خدمة نشطة ترسل بيانات شخصية للخارج`, 'bad', 'NOT_MET')
        : L('No personal data sent abroad; map tiles only', 'لا تُرسل بيانات شخصية للخارج؛ الخرائط فقط', 'warn', 'PARTIAL'),
      'REG-013': L(`${n(openFeedback, 'open item')} in Feedback`, `${openFeedback} بند مفتوح في الملاحظات`, openFeedback ? 'warn' : 'ok'),
      'REG-014': rated._count ? L(`${n(rated._count, 'rating')}, average ${Number(rated._avg.rating ?? 0).toFixed(1)} / 5`, `${rated._count} تقييم، المتوسط ${Number(rated._avg.rating ?? 0).toFixed(1)} من ٥`, 'ok') : L('No ratings yet', 'لا توجد تقييمات بعد', 'muted'),
      'REG-016': pay === 'thawani' && regOk('EPAYMENT_APPROVAL') ? L('Live gateway, approval on file', 'بوابة فعلية والاعتماد محفوظ', 'ok', 'COMPLIANT')
        : pay === 'thawani' ? L('Thawani set up, approval not on file', 'ثواني مُعد والاعتماد غير محفوظ', 'warn') : L('Demo payments', 'مدفوعات تجريبية', 'warn'),
      'REG-017': L(`OMR ${(docsMonth * fee).toFixed(3)} owed this month (${docsMonth} × ${fee.toFixed(3)})`, `${(docsMonth * fee).toFixed(3)} ر.ع مستحقة هذا الشهر (${docsMonth} × ${fee.toFixed(3)})`, 'muted'),
      'REG-018': L(`${n(apiClients, 'active API key')}`, `${apiClients} مفتاح واجهة نشط`, apiClients ? 'ok' : 'muted'),
      'REG-020': L(`${n(hazardous, 'hazardous load')} declared on documents`, `${hazardous} حمولة خطرة مصرح بها في الوثائق`, 'ok'),
    };
    for (const p of POLICIES) {
      if (live[p.id] || !p.registration || !(p.id.startsWith('ART') || p.id === 'REG-010' || p.id === 'REG-019')) continue;
      const r = regBy.get(p.registration);
      if (!r) continue;
      const st = this.regState(r, now);
      const refNo = r.referenceNo ? ` · ${r.referenceNo}` : '';
      live[p.id] = st === 'APPROVED' ? L(`Approved${refNo}`, `معتمد${refNo}`, 'ok', 'COMPLIANT')
        : st === 'EXPIRED' ? L('Registration expired', 'انتهت صلاحية التسجيل', 'bad', 'NOT_MET')
        : st === 'APPLIED' ? L('Applied, awaiting decision', 'تم التقديم بانتظار القرار', 'warn', 'PARTIAL')
        : st === 'PREPARING' ? L('Being prepared', 'قيد الإعداد', 'warn', 'PARTIAL')
        : L('Not started', 'لم يبدأ', 'muted');
    }

    const ov = new Map(overrides.map((o) => [o.id, o]));
    const items = POLICIES.map((p: Policy) => {
      const assessed = live[p.id]?.status ?? p.status;
      const o = ov.get(p.id);
      return { ...p, assessed, status: (o?.status as Status) ?? assessed, live: live[p.id] ?? null,
        override: o ? { status: o.status, owner: o.owner, nextAction: o.nextAction, note: o.note, dueDate: o.dueDate, reviewedAt: o.reviewedAt } : null };
    });
    const summary = Object.fromEntries(STATUSES.map((s) => [s, items.filter((i) => i.status === s).length]));
    return {
      source: 'Ministerial Decision 114/2021 (Official Gazette 1410, 5 Oct 2021), Articles 13, 14 and 20 bis',
      summary, total: items.length, sections: SECTIONS, items, transfers,
      fees: { perDocument: fee, documentsMonth: docsMonth, documentsYear: docsYear, owedMonth: docsMonth * fee, owedYear: docsYear * fee, schedule: FEES },
      enforcement: mode,
    };
  }
}
