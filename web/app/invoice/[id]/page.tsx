'use client';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import Dialog from '../../../components/Dialog';
import { Icon } from '../../../components/Shell';
import { CARGO, TRUCK, api, getToken } from '../../../lib/api';
import { useLang } from '../../../lib/i18n';

const n3 = (v: number) => v.toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const d = (s?: string | null) => (s ? new Date(s).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Muscat' }) : '—');
const STATUS: Record<string, [string, string]> = { ISSUED: ['Issued', 'صادرة'], PAID: ['Paid', 'مدفوعة'], OVERDUE: ['Overdue', 'متأخرة'], VOID: ['Void', 'ملغاة'] };

/** Bilingual tax invoice, A4 print-ready. Ops can also email it; shippers can print their own. */
export default function InvoicePrint() {
  const { id } = useParams<{ id: string }>();
  const { t } = useLang();
  const [me, setMe] = useState<any>(null);
  const [inv, setInv] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  const [mail, setMail] = useState(false);
  const [to, setTo] = useState('');
  const [note, setNote] = useState('');
  const [sent, setSent] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!getToken()) { window.location.href = '/login'; return; }
    api('/auth/me').then((u) => {
      setMe(u);
      const ops = u.role === 'ADMIN' || u.role === 'DISPATCHER';
      return api(ops ? `/ops/invoices/${id}` : `/invoices/${id}`).then((x) => { setInv(x); setTo(x.emails?.[0]?.email ?? ''); });
    }).catch((e) => setErr(e.message));
  }, [id]);
  const ops = me?.role === 'ADMIN' || me?.role === 'DISPATCHER';
  const send = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(null);
    try { await api(`/ops/invoices/${id}/email`, { method: 'POST', body: { to, message: note || undefined } }); setSent(to); setMail(false); }
    catch (x: any) { setErr(x.message); } finally { setBusy(false); }
  };
  if (err && !inv) return <div className="inv-page"><p className="err">{t(err)}</p></div>;
  if (!inv) return <div className="inv-page"><p className="sub">{t('Loading…')}</p></div>;
  const s = inv.shipment;
  return (
    <div className="inv-page" dir="ltr">
      <div className="inv-tools no-print">
        <button className="btn" onClick={() => history.length > 1 ? history.back() : window.close()}><Icon n="arrow_back" />{t('Back')}</button>
        <span style={{ flex: 1 }} />
        {sent && <span className="sub"><Icon n="check_circle" className="ok" /> {t('Sent to {e}', { e: sent })}</span>}
        {ops && <button className="btn" onClick={() => { setErr(null); setMail(true); }}><Icon n="mail" />{t('Email')}</button>}
        <button className="btn primary" onClick={() => window.print()}><Icon n="print" />{t('Print or save as PDF')}</button>
      </div>
      <article className="inv">
        <header className="inv-head">
          <div className="inv-brand"><img src="/logo.png" alt="" width={54} height={54} /><div><b>{inv.seller.name}</b><span dir="rtl">راحلة</span></div></div>
          <div className="inv-title"><h1>Tax invoice <span dir="rtl">فاتورة ضريبية</span></h1><div className="inv-no">{inv.number}</div>
            <span className={`inv-stamp s-${inv.status}`}>{STATUS[inv.status]?.[0]} · <span dir="rtl">{STATUS[inv.status]?.[1]}</span></span></div>
        </header>
        <section className="inv-parties">
          <div><h4>From <span dir="rtl">من</span></h4><b>{inv.seller.name}</b><p>{inv.seller.address}</p>
            {inv.seller.vatNo && <p>VAT no. {inv.seller.vatNo}</p>}{inv.seller.cr && <p>CR {inv.seller.cr}</p>}{inv.seller.phone && <p>{inv.seller.phone}</p>}</div>
          <div><h4>Bill to <span dir="rtl">إلى</span></h4><b>{inv.buyer.name}</b><p>{inv.buyer.city}</p>{inv.buyer.cr && <p>CR {inv.buyer.cr}</p>}</div>
          <div className="inv-dates">
            <p><span>Issued <i dir="rtl">تاريخ الإصدار</i></span><b>{d(inv.issuedAt)}</b></p>
            <p><span>Due <i dir="rtl">تاريخ الاستحقاق</i></span><b>{d(inv.dueDate)}</b></p>
            {inv.paidAt && <p><span>Paid <i dir="rtl">تاريخ الدفع</i></span><b>{d(inv.paidAt)}</b></p>}
          </div>
        </section>
        <table className="inv-lines">
          <thead><tr><th>Description <i dir="rtl">الوصف</i></th><th>Qty</th><th className="r">Amount (OMR)</th></tr></thead>
          <tbody>
            <tr><td><b>Freight service · {s.ref}</b><br />{s.from} → {s.to}{s.distanceKm ? ` · ${s.distanceKm} km` : ''}<br />
              <span className="sub">{TRUCK[s.truckType] ?? s.truckType} · {CARGO[s.cargoType] ?? s.cargoType} · {s.weightT} t{s.plate ? ` · ${s.plate}` : ''}</span><br />
              <span className="sub">Pickup {d(s.pickupAt)}{s.deliveredAt ? ` · Delivered ${d(s.deliveredAt)}${s.receivedBy ? `, received by ${s.receivedBy}` : ''}` : ''}</span></td>
              <td>1</td><td className="r">{n3(inv.subtotal + (inv.discount ?? 0))}</td></tr>
            {inv.discount > 0 && <tr><td>Discount · {inv.promoCode} <i dir="rtl">خصم</i></td><td>1</td><td className="r">−{n3(inv.discount)}</td></tr>}
          </tbody>
          <tfoot>
            <tr><td colSpan={2}>{inv.discount > 0 ? 'Taxable amount' : 'Subtotal'} <i dir="rtl">المجموع قبل الضريبة</i></td><td className="r">{n3(inv.subtotal)}</td></tr>
            <tr><td colSpan={2}>VAT {Math.round(inv.vatRate * 100)}% <i dir="rtl">ضريبة القيمة المضافة</i></td><td className="r">{n3(inv.vat)}</td></tr>
            <tr className="inv-total"><td colSpan={2}>Total due <i dir="rtl">الإجمالي المستحق</i></td><td className="r">{n3(inv.total)} OMR</td></tr>
          </tfoot>
        </table>
        {inv.payments?.length > 0 && <section className="inv-pay"><h4>Payments <span dir="rtl">المدفوعات</span></h4>
          {inv.payments.map((p: any, i: number) => <p key={i}>{d(p.at)} · {p.method} · {n3(p.amount)} OMR · {p.status}{p.ref ? ` · ${p.ref}` : ''}</p>)}</section>}
        <footer className="inv-foot">
          <p>Please pay by bank transfer quoting <b>{inv.number}</b>, or by card in the Rahelah portal. <span dir="rtl">يرجى ذكر رقم الفاتورة عند التحويل البنكي.</span></p>
          <p className="sub">{inv.seller.name} · {inv.seller.address}{inv.seller.email ? ` · ${inv.seller.email}` : ''}</p>
        </footer>
      </article>
      <Dialog open={mail} onClose={() => setMail(false)} title={t('Email invoice {n}', { n: inv.number })}>
        <form onSubmit={send} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {inv.emails?.length > 0 && <div className="chips">{inv.emails.map((x: any) => <button type="button" key={x.email} className={`chip ${to === x.email ? 'on' : ''}`} onClick={() => setTo(x.email)}>{x.name}</button>)}</div>}
          <label className="field"><span className="lbl">{t('To')}</span><input type="email" dir="ltr" value={to} onChange={(e) => setTo(e.target.value)} required /></label>
          <label className="field"><span className="lbl">{t('Message (optional)')}</span><textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} style={{ height: 'auto', padding: 12 }} /></label>
          <span className="sub" style={{ fontSize: 12.5 }}>{t('Sent from the mail account in Settings > Email and invoices, with the invoice attached.')}</span>
          {err && <span className="err" role="alert">{t(err)}</span>}
          <div className="dlg-actions"><button type="button" className="btn" onClick={() => setMail(false)}>{t('Cancel')}</button><button className="btn primary" disabled={busy}>{t(busy ? 'Sending…' : 'Send')}</button></div>
        </form>
      </Dialog>
    </div>
  );
}
