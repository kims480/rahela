import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { VAT_RATE } from '../common/pricing';
import { SettingsService } from '../settings/settings.service';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const omr = (n: unknown) => `${Number(n).toFixed(3)} OMR`;
const day = (d: Date | null | undefined) => (d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Muscat' }) : '');

/** Everything a printed or emailed invoice needs, in one place. */
@Injectable()
export class InvoiceDocService {
  constructor(private prisma: PrismaService, private settings: SettingsService) {}

  async detail(id: string, shipperCompanyId?: string) {
    const inv = await this.prisma.invoice.findUnique({ where: { id }, include: {
      payments: { orderBy: { createdAt: 'desc' } },
      shipment: { include: { shipper: { include: { users: { where: { active: true }, select: { name: true, email: true, role: true } } } },
        carrier: true, vehicle: true, quotes: { where: { status: 'ACCEPTED' } }, pod: true } },
    } });
    if (!inv) throw new NotFoundException('Invoice not found');
    if (shipperCompanyId && inv.shipment.shipperId !== shipperCompanyId) throw new ForbiddenException();
    const keys = ['COMPANY_LEGAL_NAME', 'COMPANY_VAT_NO', 'COMPANY_CR', 'COMPANY_ADDRESS', 'COMPANY_PHONE', 'MAIL_FROM'];
    const seller = Object.fromEntries(await Promise.all(keys.map(async (k) => [k, (await this.settings.get(k)) ?? ''])));
    const s = inv.shipment;
    const { users, ...shipper } = s.shipper;
    return {
      id: inv.id, number: inv.number, status: inv.status, issuedAt: inv.issuedAt, dueDate: inv.dueDate, paidAt: inv.paidAt,
      subtotal: Number(inv.subtotal), discount: Number(inv.discount ?? 0), promoCode: inv.promoCode ?? null, vat: Number(inv.vat), total: Number(inv.total), vatRate: VAT_RATE, currency: 'OMR',
      seller: { name: seller.COMPANY_LEGAL_NAME || 'Rahelah', vatNo: seller.COMPANY_VAT_NO, cr: seller.COMPANY_CR,
        address: seller.COMPANY_ADDRESS, phone: seller.COMPANY_PHONE, email: seller.MAIL_FROM },
      buyer: { name: shipper.name, cr: shipper.crNumber, city: shipper.city },
      emails: shipperCompanyId ? [] : users.filter((u) => u.email).map((u) => ({ name: u.name, email: u.email })),
      shipment: { id: s.id, ref: s.ref, from: s.pickupCity, to: s.dropCity, pickupAddress: s.pickupAddress, dropAddress: s.dropAddress,
        truckType: s.truckType, cargoType: s.cargoType, weightT: Number(s.weightT), distanceKm: s.distanceKm, pickupAt: s.pickupAt,
        deliveredAt: s.pod?.signedAt ?? null, receivedBy: s.pod?.receivedBy ?? null, plate: s.vehicle?.plate ?? null, carrier: s.carrier?.name ?? null },
      payments: inv.payments.map((p) => ({ amount: Number(p.amount), status: p.status, method: p.method, ref: p.providerRef, at: p.completedAt ?? p.createdAt })),
    };
  }

  /** Email-safe bilingual HTML (inline styles only). */
  html(d: Awaited<ReturnType<InvoiceDocService['detail']>>) {
    const row = (en: string, ar: string, v: string, strong = false) =>
      `<tr><td style="padding:8px 0;color:#5b6b63">${en} <span style="color:#98a59e">· ${ar}</span></td><td style="padding:8px 0;text-align:right;${strong ? 'font-weight:700;font-size:18px;color:#104B35' : ''}">${v}</td></tr>`;
    return `<!doctype html><html><body style="margin:0;background:#F7F9F7;font-family:Inter,Arial,sans-serif;color:#17231d">
<div style="max-width:640px;margin:24px auto;background:#fff;border:1px solid #e3e9e5;border-radius:14px;overflow:hidden">
 <div style="background:#104B35;color:#fff;padding:22px 28px"><div style="font-size:22px;font-weight:700">${esc(d.seller.name)} <span style="opacity:.8">| راحلة</span></div>
  <div style="opacity:.85;margin-top:4px">Tax invoice · فاتورة ضريبية &nbsp; <b>${esc(d.number)}</b></div></div>
 <div style="padding:22px 28px">
  <table style="width:100%;font-size:14px;border-collapse:collapse"><tr>
   <td style="vertical-align:top;width:50%"><div style="color:#5b6b63;font-size:12px">From · من</div><b>${esc(d.seller.name)}</b><br>${esc(d.seller.address)}<br>
    ${d.seller.vatNo ? `VAT no. ${esc(d.seller.vatNo)}<br>` : ''}${d.seller.cr ? `CR ${esc(d.seller.cr)}` : ''}</td>
   <td style="vertical-align:top"><div style="color:#5b6b63;font-size:12px">Bill to · إلى</div><b>${esc(d.buyer.name)}</b><br>${esc(d.buyer.city)}<br>${d.buyer.cr ? `CR ${esc(d.buyer.cr)}` : ''}</td>
  </tr></table>
  <div style="margin:18px 0;padding:14px 16px;background:#F7F9F7;border-radius:10px;font-size:14px">
   <b>${esc(d.shipment.ref)}</b> · ${esc(d.shipment.from)} → ${esc(d.shipment.to)} · ${esc(d.shipment.truckType)} · ${d.shipment.weightT} t<br>
   <span style="color:#5b6b63">Issued ${day(d.issuedAt)} · Due ${day(d.dueDate)}${d.shipment.deliveredAt ? ` · Delivered ${day(d.shipment.deliveredAt)}` : ''}</span></div>
  <table style="width:100%;font-size:14px;border-collapse:collapse;border-top:1px solid #e3e9e5">
   ${d.discount > 0 ? `${row('Freight service', 'خدمة النقل', omr(d.subtotal + d.discount))}${row(`Discount (${esc(d.promoCode ?? 'promotion')})`, 'خصم', `−${omr(d.discount)}`)}${row('Taxable amount', 'المبلغ الخاضع للضريبة', omr(d.subtotal))}` : row('Freight service', 'خدمة النقل', omr(d.subtotal))}
   ${row(`VAT ${Math.round(d.vatRate * 100)}%`, 'ضريبة القيمة المضافة', omr(d.vat))}
   ${row('Total due', 'الإجمالي المستحق', omr(d.total), true)}
  </table>
  <p style="font-size:13px;color:#5b6b63;margin-top:18px">Status: <b>${esc(d.status)}</b>. Pay by bank transfer quoting ${esc(d.number)}, or by card in the Rahelah app.</p>
 </div>
 <div style="padding:14px 28px;border-top:1px solid #e3e9e5;font-size:12px;color:#98a59e">${esc(d.seller.name)} · ${esc(d.seller.phone)} · ${esc(d.seller.email)}</div>
</div></body></html>`;
  }
}
