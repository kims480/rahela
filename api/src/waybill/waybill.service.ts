import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { AuditService } from '../common/audit.service';
import { AuthUser } from '../common/auth';
import { PrismaService } from '../common/prisma.service';
import { VAT_RATE } from '../common/pricing';
import { SettingsService } from '../settings/settings.service';

/** Fields the sender may complete until the goods are loaded (after that the document is frozen). */
export const CONSIGNMENT_FIELDS = ['consigneeName', 'consigneePhone', 'expectedDeliveryAt', 'cargoDescription', 'cargoMarks', 'packages',
  'packageType', 'declaredValue', 'hazardous', 'unNumber', 'hazardClass', 'payer', 'authorityNotes'] as const;

const include = {
  shipper: true, carrier: true, vehicle: true, driver: { select: { id: true, name: true } },
  quotes: { where: { status: 'ACCEPTED' as const } }, pod: true, charges: { orderBy: { createdAt: 'asc' as const } },
} satisfies Prisma.ShipmentInclude;
type Full = Prisma.ShipmentGetPayload<{ include: typeof include }>;
const n = (d: Prisma.Decimal | null | undefined) => (d == null ? null : Number(d));

/**
 * Transport document (وثيقة النقل), Article 20 bis: issued for every goods transport at loading,
 * at least three numbered originals, frozen once issued, and the legal evidence that the carrier took
 * responsibility for the goods subject to any reservations it recorded.
 */
@Injectable()
export class WaybillService {
  private log = new Logger('Waybill');
  constructor(private prisma: PrismaService, private audit: AuditService, private settings: SettingsService) {}

  /** The document content. `issued` sections come from the frozen snapshot; delivery and extra charges stay live. */
  build(s: Full) {
    const q = s.quotes[0];
    return {
      title: { en: 'Transport document', ar: 'وثيقة النقل' }, legalBasis: 'Article 20 bis',
      ref: s.ref, number: s.waybillNo, issuedAt: s.waybillIssuedAt, place: s.waybillPlace ?? s.pickupCity, copies: s.waybillCopies,
      naql: { documentNo: s.naqlDocumentNo, status: s.naqlStatus },
      sender: { name: s.shipper.name, cr: s.shipper.crNumber, address: `${s.pickupAddress}, ${s.pickupCity}` },
      recipient: { name: s.consigneeName ?? s.shipper.name, phone: s.consigneePhone, address: `${s.dropAddress}, ${s.dropCity}` },
      transporter: s.carrier ? { name: s.carrier.name, cr: s.carrier.crNumber, licenseNo: s.carrier.licenseNo, licenseExpiry: s.carrier.licenseExpiry,
        vehiclePlate: s.vehicle?.plate ?? null, vehicleType: s.vehicle?.truckType ?? s.truckType, driver: s.driver?.name ?? null } : null,
      pickup: { place: `${s.pickupAddress}, ${s.pickupCity}`, at: s.pickupAt },
      delivery: { place: `${s.dropAddress}, ${s.dropCity}`, expectedAt: s.expectedDeliveryAt },
      cargo: { type: s.cargoType, description: s.cargoDescription, weightTonnes: n(s.weightT), marks: s.cargoMarks,
        packages: s.packages, packageType: s.packageType, declaredValue: n(s.declaredValue), currency: 'OMR' },
      hazardous: { declared: s.hazardous, unNumber: s.unNumber, hazardClass: s.hazardClass },
      charges: { freight: n(q?.price), vat: n(q?.vat), vatRate: VAT_RATE, total: n(q?.total), payer: s.payer },
      reservations: { text: s.carrierReservations, photos: s.reservationPhotos },
      authorityNotes: s.authorityNotes,
    };
  }

  /** Everything that must be on the note before it can be issued. */
  missing(s: Full) {
    const m: string[] = [];
    if (!s.consigneeName) m.push('recipient name');
    if (!s.cargoDescription) m.push('cargo description');
    if (!s.packages) m.push('quantity');
    if (s.declaredValue == null) m.push('declared value');
    if (s.hazardous && (!s.unNumber || !s.hazardClass)) m.push('UN number and hazard class');
    if (!s.carrierId) m.push('transporter');
    return m;
  }

  /** Issues the document inside the LOADED transaction. Called by the driver's loading step. */
  async issue(tx: Prisma.TransactionClient, id: string, actorId: string, reservations?: { text?: string; photos?: string[] }) {
    const s = await tx.shipment.findUniqueOrThrow({ where: { id }, include });
    if (s.waybillNo) return s.waybillNo;
    const missing = this.missing(s);
    if (missing.length) throw new BadRequestException(`The transport document cannot be issued yet. Missing: ${missing.join(', ')}. The sender or dispatcher completes these in the shipment.`);
    const year = new Date().getFullYear();
    const count = await tx.shipment.count({ where: { waybillNo: { startsWith: `TD-${year}-` } } });
    const number = `TD-${year}-${String(count + 1).padStart(6, '0')}`;
    const now = new Date();
    const data = { waybillNo: number, waybillIssuedAt: now, waybillPlace: s.pickupCity, carrierReservations: reservations?.text?.trim() || null,
      reservationPhotos: reservations?.photos ?? [], naqlStatus: 'PENDING' };
    const issued = { ...s, ...data } as Full;
    await tx.shipment.update({ where: { id }, data: { ...data, waybillSnapshot: JSON.parse(JSON.stringify(this.build(issued))) } });
    await this.audit.log(actorId, 'waybill.issued', 'Shipment', id, { number, reservations: !!data.carrierReservations });
    return number;
  }

  /** Sends an issued document to the Ministry's Naql platform when that integration is switched on. */
  async toNaql(id: string) {
    const mode = await this.settings.get('NAQL_MODE');
    if (mode !== 'on') { await this.prisma.shipment.update({ where: { id }, data: { naqlStatus: 'NOT_CONNECTED' } }); return; }
    const url = await this.settings.get('NAQL_API_URL'), key = await this.settings.get('NAQL_API_KEY');
    const s = await this.prisma.shipment.findUniqueOrThrow({ where: { id } });
    try {
      if (!url || !key) throw new Error('Naql URL or key missing in Settings');
      const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` }, body: JSON.stringify(s.waybillSnapshot) });
      const j: any = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.message ?? `Naql answered ${r.status}`);
      await this.prisma.shipment.update({ where: { id }, data: { naqlStatus: 'REGISTERED', naqlDocumentNo: String(j.documentNo ?? j.number ?? j.id ?? '') || null } });
    } catch (e: any) {
      this.log.warn(`Naql registration failed for ${s.ref}: ${e.message}`);
      await this.prisma.shipment.update({ where: { id }, data: { naqlStatus: `FAILED: ${String(e.message).slice(0, 120)}` } });
    }
  }

  /** The document for anyone involved in the shipment (sender, carrier, driver, operations). */
  async view(id: string, u: AuthUser) {
    const s = await this.prisma.shipment.findUnique({ where: { id }, include });
    if (!s) throw new NotFoundException();
    const ops = u.role === Role.ADMIN || u.role === Role.DISPATCHER;
    const mine = (u.role === Role.SHIPPER && s.shipperId === u.companyId) || (u.role === Role.CARRIER_ADMIN && s.carrierId === u.companyId) || (u.role === Role.DRIVER && s.driverId === u.sub);
    if (!ops && !mine) throw new ForbiddenException();
    const doc: any = s.waybillSnapshot ?? this.build(s);
    const extra = s.charges.map((c) => ({ label: c.label, amount: Number(c.amount), at: c.createdAt }));
    const carrierView = u.role === Role.CARRIER_ADMIN || u.role === Role.DRIVER;
    return {
      ...doc, issued: !!s.waybillNo, missing: s.waybillNo ? [] : this.missing(s), status: s.status, shipmentId: s.id,
      naql: { documentNo: s.naqlDocumentNo, status: s.naqlStatus },
      charges: { ...doc.charges, ...(carrierView ? { freight: null, vat: null, total: null } : {}), additional: extra,
        additionalTotal: extra.reduce((a, c) => a + c.amount, 0) },
      delivered: s.pod ? { at: s.pod.signedAt, receivedBy: s.pod.receivedBy, signatureUrl: s.pod.signatureUrl, quantityNote: s.pod.quantityNote, damageNote: s.pod.damageNote } : null,
    };
  }

  /** Sender (own shipment) or operations complete the consignment details until the document is issued. */
  async updateDetails(id: string, u: AuthUser, body: Record<string, unknown>) {
    const s = await this.prisma.shipment.findUnique({ where: { id } });
    if (!s) throw new NotFoundException();
    const ops = u.role === Role.ADMIN || u.role === Role.DISPATCHER;
    if (!ops && !(u.role === Role.SHIPPER && s.shipperId === u.companyId)) throw new ForbiddenException();
    if (s.waybillNo) throw new BadRequestException('The transport document has been issued and can no longer be changed.');
    const data: Record<string, unknown> = {};
    for (const k of CONSIGNMENT_FIELDS) if (k in body) data[k] = body[k];
    if (data.expectedDeliveryAt) data.expectedDeliveryAt = new Date(String(data.expectedDeliveryAt));
    const r = await this.prisma.shipment.update({ where: { id }, data });
    await this.audit.log(u.sub, 'consignment.update', 'Shipment', id, { fields: Object.keys(data) });
    return r;
  }

  async addCharge(id: string, u: AuthUser, label: string, amount: number) {
    const c = await this.prisma.shipmentCharge.create({ data: { shipmentId: id, label, amount, addedById: u.sub } });
    await this.audit.log(u.sub, 'charge.add', 'Shipment', id, { label, amount });
    return c;
  }
  async removeCharge(id: string, chargeId: string, u: AuthUser) {
    await this.prisma.shipmentCharge.deleteMany({ where: { id: chargeId, shipmentId: id } });
    await this.audit.log(u.sub, 'charge.remove', 'Shipment', id, { chargeId });
    return { ok: true };
  }
}
