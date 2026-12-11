import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ApiClient, Prisma, ShipmentStatus, TruckType } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { VAT_RATE } from '../common/pricing';
import { TRUCK_MAX_T } from '../shipments/shipments.service';

export interface ListQuery { from?: string; to?: string; page?: number; limit?: number; status?: string; plate?: string; after?: string }

/** City centres and service level (same as the web portal). */
export const COVERAGE: Record<string, { lat: number; lng: number; governorate: string; service: string }> = {
  Muscat: { lat: 23.588, lng: 58.383, governorate: 'Muscat', service: 'Daily, verified carriers' },
  Barka: { lat: 23.679, lng: 57.886, governorate: 'South Al Batinah', service: 'Daily, verified carriers' },
  Sohar: { lat: 24.347, lng: 56.709, governorate: 'North Al Batinah', service: 'Daily, verified carriers' },
  Nizwa: { lat: 22.933, lng: 57.533, governorate: 'Ad Dakhiliyah', service: 'Scheduled where supply is confirmed' },
  Ibri: { lat: 23.226, lng: 56.515, governorate: 'Ad Dhahirah', service: 'Quoted on request' },
  Sur: { lat: 22.566, lng: 59.529, governorate: 'South Ash Sharqiyah', service: 'Quoted on request' },
  Duqm: { lat: 19.662, lng: 57.704, governorate: 'Al Wusta', service: 'Pre-planned, manual quotation' },
  Salalah: { lat: 17.019, lng: 54.089, governorate: 'Dhofar', service: 'Pre-booked with local partner' },
};
export const VEHICLES = [
  { type: 'PICKUP', name: 'Pickup truck', maxTonnes: TRUCK_MAX_T.PICKUP, use: 'Small loads, parcels, tools' },
  { type: 'DYNA', name: 'Dyna (light truck)', maxTonnes: TRUCK_MAX_T.DYNA, use: 'Building materials, pallets, pipes' },
  { type: 'CAR_CARRIER', name: 'Car carrier', maxTonnes: TRUCK_MAX_T.CAR_CARRIER, use: 'Vehicles' },
];

const km = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
};
const num = (d: Prisma.Decimal | null | undefined) => (d == null ? null : Number(d));
const range = (q: ListQuery, field = 'createdAt') => {
  const f: any = {};
  if (q.from) { const d = new Date(q.from); if (isNaN(+d)) throw new BadRequestException('from must be an ISO date'); f.gte = d; }
  if (q.to) { const d = new Date(q.to); if (isNaN(+d)) throw new BadRequestException('to must be an ISO date'); f.lte = d; }
  return Object.keys(f).length ? { [field]: f } : {};
};
const paging = (q: ListQuery) => {
  const limit = Math.min(Math.max(Number(q.limit) || 100, 1), 500);
  const page = Math.max(Number(q.page) || 1, 1);
  return { limit, page, skip: (page - 1) * limit };
};
const envelope = (data: unknown[], total: number, p: { page: number; limit: number }) =>
  ({ data, page: p.page, limit: p.limit, total, hasMore: p.page * p.limit < total });

/**
 * Read-only data for government bodies, partners and AI agents.
 * Personal data (driver and contact names and phones) is only included when the key allows it (PDPL).
 */
@Injectable()
export class GovService {
  constructor(private prisma: PrismaService) {}

  async trucks(q: ListQuery) {
    const p = paging(q);
    const where: Prisma.VehicleWhereInput = q.plate ? { plate: { contains: q.plate, mode: 'insensitive' } } : {};
    const [rows, total] = await Promise.all([
      this.prisma.vehicle.findMany({ where, skip: p.skip, take: p.limit, orderBy: { plate: 'asc' },
        include: { carrier: true, documents: true, _count: { select: { shipments: true } } } }),
      this.prisma.vehicle.count({ where }),
    ]);
    const last = rows.length ? await this.prisma.$queryRaw<{ vehicleId: string; lat: number; lng: number; at: Date }[]>`
      SELECT DISTINCT ON ("vehicleId") "vehicleId", lat, lng, at FROM "LocationPing"
      WHERE "vehicleId" IN (${Prisma.join(rows.map((r) => r.id))}) ORDER BY "vehicleId", at DESC` : [];
    const pos = new Map(last.map((l) => [l.vehicleId, l]));
    return envelope(rows.map((v) => ({
      plate: v.plate, truckType: v.truckType, capacityTonnes: num(v.capacityT), active: v.active,
      owner: { name: v.carrier.name, crNumber: v.carrier.crNumber, city: v.carrier.city, verification: v.carrier.status },
      permits: v.documents.map((d) => ({ kind: d.kind, number: d.number, expiresAt: d.expiresAt, status: d.status })),
      jobs: v._count.shipments,
      lastPosition: pos.has(v.id) ? { lat: pos.get(v.id)!.lat, lng: pos.get(v.id)!.lng, at: pos.get(v.id)!.at } : null,
    })), total, p);
  }

  /** GPS points, oldest first. Page with `after` (the last id you received) for exports of any size. */
  async tracking(q: ListQuery) {
    const limit = Math.min(Math.max(Number(q.limit) || 500, 1), 5000);
    let vehicleId: string | undefined;
    if (q.plate) {
      const v = await this.prisma.vehicle.findUnique({ where: { plate: q.plate } });
      if (!v) throw new NotFoundException(`No truck with plate ${q.plate}`);
      vehicleId = v.id;
    }
    const where: Prisma.LocationPingWhereInput = { ...range(q, 'at'), ...(vehicleId ? { vehicleId } : {}),
      ...(q.after ? { id: { gt: BigInt(q.after) } } : {}) };
    const rows = await this.prisma.locationPing.findMany({ where, take: limit, orderBy: { id: 'asc' } });
    const ids = [...new Set(rows.flatMap((r) => [r.vehicleId, r.shipmentId]).filter(Boolean) as string[])];
    const [vehicles, ships] = await Promise.all([
      this.prisma.vehicle.findMany({ where: { id: { in: ids } }, select: { id: true, plate: true } }),
      this.prisma.shipment.findMany({ where: { id: { in: ids } }, select: { id: true, ref: true } }),
    ]);
    const plate = new Map(vehicles.map((v) => [v.id, v.plate])), ref = new Map(ships.map((s) => [s.id, s.ref]));
    const data = rows.map((r) => ({ id: r.id.toString(), plate: r.vehicleId ? plate.get(r.vehicleId) ?? null : null,
      shipmentRef: r.shipmentId ? ref.get(r.shipmentId) ?? null : null, lat: r.lat, lng: r.lng,
      speedKmh: r.speedKmh, heading: r.heading, accuracyM: r.accuracyM, at: r.at }));
    return { data, limit, next: rows.length === limit ? rows[rows.length - 1].id.toString() : null };
  }

  private shipmentRow(s: any, client: ApiClient) {
    const personal = client.personalData;
    return {
      ref: s.ref, status: s.status, createdAt: s.createdAt, pickupAt: s.pickupAt,
      pickup: { city: s.pickupCity, address: s.pickupAddress, lat: s.pickupLat, lng: s.pickupLng },
      dropoff: { city: s.dropCity, address: s.dropAddress, lat: s.dropLat, lng: s.dropLng },
      distanceKm: s.distanceKm, cargoType: s.cargoType, weightTonnes: num(s.weightT), truckType: s.truckType,
      shipper: { name: s.shipper?.name, crNumber: s.shipper?.crNumber },
      carrier: s.carrier ? { name: s.carrier.name, crNumber: s.carrier.crNumber } : null,
      truckPlate: s.vehicle?.plate ?? null,
      driver: s.driver ? (personal ? { name: s.driver.name, phone: s.driver.phone } : { id: s.driver.id }) : null,
      contact: personal && s.contactName ? { name: s.contactName, phone: s.contactPhone } : undefined,
      deliveredAt: s.pod?.signedAt ?? null,
      transportDocument: s.waybillNo ? { number: s.waybillNo, issuedAt: s.waybillIssuedAt, naqlDocumentNo: s.naqlDocumentNo } : null,
      invoice: s.invoice ? { number: s.invoice.number, total: num(s.invoice.total), status: s.invoice.status } : null,
      milestones: s.events?.map((e: any) => ({ status: e.status, at: e.at, lat: e.lat, lng: e.lng })),
    };
  }

  async shipments(q: ListQuery, client: ApiClient) {
    const p = paging(q);
    if (q.status && !(q.status in ShipmentStatus)) throw new BadRequestException(`status must be one of ${Object.keys(ShipmentStatus).join(', ')}`);
    const where: Prisma.ShipmentWhereInput = { ...range(q), ...(q.status ? { status: q.status as ShipmentStatus } : {}) };
    const include = { shipper: true, carrier: true, vehicle: true, driver: true, pod: true, invoice: true };
    const [rows, total] = await Promise.all([
      this.prisma.shipment.findMany({ where, include, skip: p.skip, take: p.limit, orderBy: { createdAt: 'desc' } }),
      this.prisma.shipment.count({ where }),
    ]);
    return envelope(rows.map((s) => this.shipmentRow(s, client)), total, p);
  }

  async shipment(ref: string, client: ApiClient) {
    const s = await this.prisma.shipment.findUnique({ where: { ref: ref.toUpperCase() },
      include: { shipper: true, carrier: true, vehicle: true, driver: true, pod: true, invoice: true, events: { orderBy: { at: 'asc' } } } });
    if (!s) throw new NotFoundException(`No shipment ${ref}`);
    return { data: { ...this.shipmentRow(s, client), lastPosition: s.lastLat != null ? { lat: s.lastLat, lng: s.lastLng, at: s.lastLocationAt } : null } };
  }

  /**
   * Transport documents (Article 20 bis) issued in a period: the frozen document as issued at loading,
   * plus additional charges and the delivery record. Driver and recipient phone only for personal-data keys.
   */
  async transportDocuments(q: ListQuery, client: ApiClient) {
    const p = paging(q);
    const where: Prisma.ShipmentWhereInput = { waybillNo: { not: null }, ...range(q, 'waybillIssuedAt'), ...(q.plate ? { vehicle: { plate: q.plate } } : {}) };
    const [rows, total] = await Promise.all([
      this.prisma.shipment.findMany({ where, skip: p.skip, take: p.limit, orderBy: { waybillIssuedAt: 'desc' }, include: { charges: true, pod: true } }),
      this.prisma.shipment.count({ where }),
    ]);
    return envelope(rows.map((s) => {
      const d: any = JSON.parse(JSON.stringify(s.waybillSnapshot ?? {}));
      if (!client.personalData) { if (d.recipient) delete d.recipient.phone; if (d.transporter) delete d.transporter.driver; }
      return { ...d, status: s.status, naql: { documentNo: s.naqlDocumentNo, status: s.naqlStatus },
        additionalCharges: s.charges.map((c) => ({ label: c.label, amount: Number(c.amount) })),
        delivered: s.pod ? { at: s.pod.signedAt, receivedBy: client.personalData ? s.pod.receivedBy : undefined, damageNote: s.pod.damageNote, quantityNote: s.pod.quantityNote } : null };
    }), total, p);
  }

  /** Public-safe tracking view (for track-by-reference agents): no prices, no people, no exact addresses. */
  async track(ref: string) {
    const s = await this.prisma.shipment.findUnique({ where: { ref: ref.toUpperCase() },
      include: { events: { orderBy: { at: 'asc' } }, vehicle: true } });
    if (!s) throw new NotFoundException(`No shipment ${ref}`);
    return { data: { ref: s.ref, status: s.status, from: s.pickupCity, to: s.dropCity, truckType: s.truckType, pickupAt: s.pickupAt,
      lastPosition: s.lastLat != null ? { lat: s.lastLat, lng: s.lastLng, at: s.lastLocationAt } : null,
      milestones: s.events.map((e) => ({ status: e.status, at: e.at })) } };
  }

  async invoices(q: ListQuery) {
    const p = paging(q);
    const where: Prisma.InvoiceWhereInput = { ...range(q, 'issuedAt'), ...(q.status ? { status: q.status as any } : {}) };
    const [rows, total] = await Promise.all([
      this.prisma.invoice.findMany({ where, skip: p.skip, take: p.limit, orderBy: { issuedAt: 'desc' },
        include: { shipment: { include: { shipper: true, carrier: true } } } }),
      this.prisma.invoice.count({ where }),
    ]);
    return envelope(rows.map((i) => ({
      number: i.number, shipmentRef: i.shipment.ref, status: i.status, currency: 'OMR',
      subtotal: num(i.subtotal), vat: num(i.vat), vatRate: VAT_RATE, total: num(i.total),
      issuedAt: i.issuedAt, dueDate: i.dueDate, paidAt: i.paidAt,
      shipper: { name: i.shipment.shipper.name, crNumber: i.shipment.shipper.crNumber },
      carrier: i.shipment.carrier ? { name: i.shipment.carrier.name, crNumber: i.shipment.carrier.crNumber } : null,
    })), total, p);
  }

  /**
   * Indicative price from accepted quotes on similar trips (OMR per km by vehicle type), ±15 %.
   * The binding price is the dispatcher's quote.
   */
  async estimate(from: string, to: string, truckType: string, weightT?: number) {
    const a = COVERAGE[from], b = COVERAGE[to];
    if (!a || !b) throw new BadRequestException(`Cities must be one of ${Object.keys(COVERAGE).join(', ')}`);
    if (!(truckType in TruckType)) throw new BadRequestException(`truckType must be one of ${Object.keys(TruckType).join(', ')}`);
    const max = TRUCK_MAX_T[truckType as TruckType];
    if (weightT && weightT > max) throw new BadRequestException(`${truckType} carries up to ${max} t`);
    const distanceKm = Math.max(10, Math.round(km(a, b) * 1.25));
    const hist = await this.prisma.$queryRaw<{ perkm: number | null; n: bigint }[]>`
      SELECT AVG(q.price / NULLIF(s."distanceKm", 0))::float AS perkm, COUNT(*) AS n FROM "Quote" q JOIN "Shipment" s ON s.id = q."shipmentId"
      WHERE q.status = 'ACCEPTED' AND s."truckType"::text = ${truckType} AND s."distanceKm" > 0`;
    const fallback: Record<string, number> = { PICKUP: 0.45, DYNA: 0.8, CAR_CARRIER: 1.6 };
    const perKm = hist[0]?.perkm ?? fallback[truckType];
    const base = Math.max(perKm * distanceKm, { PICKUP: 25, DYNA: 45, CAR_CARRIER: 90 }[truckType]!);
    const r = (x: number) => Math.round(x * 1000) / 1000;
    return { data: { from, to, truckType, distanceKm, currency: 'OMR', vatRate: VAT_RATE,
      low: r(base * 0.85 * (1 + VAT_RATE)), high: r(base * 1.15 * (1 + VAT_RATE)),
      basis: Number(hist[0]?.n ?? 0) > 0 ? `${hist[0].n} accepted quotes for this vehicle type` : 'standard rate card',
      note: 'Indicative only, including 5% VAT. A dispatcher confirms the final fixed price.',
      service: { from: a.service, to: b.service } } };
  }

  coverage() {
    return { data: Object.entries(COVERAGE).map(([city, c]) => ({ city, ...c })) };
  }
  vehicles() { return { data: VEHICLES }; }
}
