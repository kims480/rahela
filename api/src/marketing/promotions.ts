import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma, Promotion, TruckType } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';

type Tx = Prisma.TransactionClient | PrismaService;
export interface PromoContext { companyId?: string | null; truckType?: TruckType | string | null; from?: string | null; to?: string | null; shipmentId?: string }

const r3 = (n: number) => Math.round(n * 1000) / 1000;
export const normCode = (c: string) => c.trim().toUpperCase().replace(/\s+/g, '');

/** Discount in OMR (before VAT) that a promotion gives on a list price. Pure, for tests and previews. */
export function promoDiscount(p: Pick<Promotion, 'kind' | 'value' | 'maxDiscount' | 'minSubtotal'>, listPrice: number) {
  if (p.minSubtotal != null && listPrice < Number(p.minSubtotal)) return 0;
  let d = p.kind === 'PERCENT' ? (listPrice * Number(p.value)) / 100 : Number(p.value);
  if (p.maxDiscount != null) d = Math.min(d, Number(p.maxDiscount));
  return r3(Math.max(0, Math.min(d, listPrice)));
}

/** Promo codes: checked when the shipper enters one, priced into the quote, redeemed when the quote is accepted. */
@Injectable()
export class PromotionsService {
  constructor(private prisma: PrismaService) {}

  /** Why a code cannot be used here, or the promotion. Reasons are short user-facing sentences. */
  async evaluate(code: string, ctx: PromoContext, db: Tx = this.prisma): Promise<{ ok: true; promo: Promotion } | { ok: false; reason: string }> {
    const promo = await db.promotion.findUnique({ where: { code: normCode(code) } });
    const now = new Date();
    if (!promo || !promo.active) return { ok: false, reason: 'This promo code is not valid.' };
    if (promo.startsAt && promo.startsAt > now) return { ok: false, reason: 'This promo code is not active yet.' };
    if (promo.endsAt && promo.endsAt < now) return { ok: false, reason: 'This promo code has expired.' };
    if (promo.maxUses != null && promo.usedCount >= promo.maxUses) return { ok: false, reason: 'This promo code has been fully used.' };
    if (promo.truckTypes.length && ctx.truckType && !promo.truckTypes.includes(ctx.truckType as TruckType)) return { ok: false, reason: 'This promo code is not for this vehicle type.' };
    if (promo.lanes.length && ctx.from && ctx.to) {
      const lane = `${ctx.from}>${ctx.to}`.toLowerCase();
      if (!promo.lanes.some((l) => l.toLowerCase() === lane || l.toLowerCase() === `${ctx.to}>${ctx.from}`.toLowerCase())) return { ok: false, reason: 'This promo code is not for this route.' };
    }
    if (ctx.companyId) {
      const mine = await db.promotionRedemption.count({ where: { promotionId: promo.id, companyId: ctx.companyId, ...(ctx.shipmentId ? { NOT: { shipmentId: ctx.shipmentId } } : {}) } });
      if (mine >= promo.perCustomer) return { ok: false, reason: 'You have already used this promo code.' };
      if (promo.newCustomersOnly) {
        const booked = await db.shipment.count({ where: { shipperId: ctx.companyId, status: { notIn: ['REQUESTED', 'QUOTED', 'CANCELLED'] }, ...(ctx.shipmentId ? { NOT: { id: ctx.shipmentId } } : {}) } });
        if (booked > 0) return { ok: false, reason: 'This promo code is for new customers only.' };
      }
    }
    return { ok: true, promo };
  }

  /** Shipper-facing check: returns what the code gives, in words. */
  async check(code: string, ctx: PromoContext) {
    const r = await this.evaluate(code, ctx);
    if (!r.ok) return { ok: false, reason: r.reason };
    const p = r.promo;
    return { ok: true, code: p.code, name: p.name, kind: p.kind, value: Number(p.value), maxDiscount: p.maxDiscount == null ? null : Number(p.maxDiscount), endsAt: p.endsAt };
  }

  /** Discount for a shipment's code at quote time; an invalid code gives 0 with the reason. */
  async forQuote(shipment: { id: string; promoCode: string | null; shipperId: string; truckType: string; pickupCity: string; dropCity: string }, listPrice: number) {
    if (!shipment.promoCode) return { discount: 0, code: null as string | null, reason: null as string | null };
    const r = await this.evaluate(shipment.promoCode, { companyId: shipment.shipperId, truckType: shipment.truckType, from: shipment.pickupCity, to: shipment.dropCity, shipmentId: shipment.id });
    if (!r.ok) return { discount: 0, code: null, reason: r.reason };
    return { discount: promoDiscount(r.promo, listPrice), code: r.promo.code, reason: null };
  }

  /** Record the use when the shipper accepts a discounted quote. The quote is a promise, so it is honoured even if the limit was reached meanwhile. */
  async redeem(tx: Prisma.TransactionClient, q: { promoCode: string | null; discount: Prisma.Decimal | number }, shipmentId: string, companyId: string) {
    if (!q.promoCode || !(Number(q.discount) > 0)) return;
    const promo = await tx.promotion.findUnique({ where: { code: q.promoCode } });
    if (!promo) return;
    await tx.promotionRedemption.upsert({
      where: { shipmentId },
      create: { promotionId: promo.id, companyId, shipmentId, discount: q.discount },
      update: { promotionId: promo.id, discount: q.discount },
    });
    await tx.promotion.update({ where: { id: promo.id }, data: { usedCount: await tx.promotionRedemption.count({ where: { promotionId: promo.id } }) } });
  }

  validate(dto: { kind: string; value: number; maxDiscount?: number | null }) {
    if (dto.kind === 'PERCENT' && !(dto.value > 0 && dto.value <= 100)) throw new BadRequestException('A percentage must be between 1 and 100');
    if (dto.kind === 'FIXED' && !(dto.value > 0)) throw new BadRequestException('The amount must be more than zero');
  }
}
