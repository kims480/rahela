'use client';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import ConsignmentFields, { Consignment, consignmentBody, fromShipment } from '../../../components/ConsignmentFields';
import { Icon } from '../../../components/Shell';
import { CARGO, TRUCK, api, fileUrl, getToken } from '../../../lib/api';
import { useLang } from '../../../lib/i18n';

const n3 = (v: number | null | undefined) => (v == null ? '—' : Number(v).toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 }));
const dt = (s?: string | null, time = true) => (s ? new Date(s).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', ...(time ? { hour: '2-digit', minute: '2-digit' } : {}), timeZone: 'Asia/Muscat' }) : '—');
const HOLDER: [string, string][] = [['Sender', 'المرسل'], ['Carrier', 'الناقل'], ['Recipient', 'المرسل إليه']];

/** Transport document (وثيقة النقل), Article 20 bis: printed as numbered originals (at least three). */
export default function Waybill() {
  const { id } = useParams<{ id: string }>();
  const { t } = useLang();
  const [me, setMe] = useState<any>(null);
  const [d, setD] = useState<any>(null);
  const [cg, setCg] = useState<Consignment | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [charge, setCharge] = useState({ label: '', amount: '' });
  const load = useCallback(async () => {
    const u = me ?? (await api('/auth/me')); setMe(u);
    const doc = await api(`/shipments/${id}/waybill`); setD(doc);
    const editor = u.role === 'SHIPPER' || u.role === 'ADMIN' || u.role === 'DISPATCHER';
    if (!doc.issued && editor) setCg(fromShipment(await api(u.role === 'SHIPPER' ? `/shipments/${id}` : `/ops/shipments/${id}`)));
  }, [id, me]);
  useEffect(() => { if (!getToken()) { window.location.href = '/login'; return; } load().catch((e) => setErr(e.message)); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const ops = me?.role === 'ADMIN' || me?.role === 'DISPATCHER';
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(null); setMsg(null);
    try { await api(`/shipments/${id}/consignment`, { method: 'PATCH', body: consignmentBody(cg!) }); setMsg(t('Saved. The document will be issued when the goods are loaded.')); await load(); }
    catch (x: any) { setErr(x.message); }
  };
  const addCharge = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(null);
    try { await api(`/ops/shipments/${id}/charges`, { method: 'POST', body: { label: charge.label, amount: Number(charge.amount) } }); setCharge({ label: '', amount: '' }); await load(); }
    catch (x: any) { setErr(x.message); }
  };
  if (!d) return <div className="inv-page"><p className={err ? 'err' : 'sub'}>{err ? t(err) : t('Loading…')}</p></div>;
  const copies = Math.max(3, d.copies ?? 3);
  return (
    <div className="inv-page">
      <div className="inv-tools no-print">
        <button className="btn" onClick={() => (history.length > 1 ? history.back() : window.close())}><Icon n="arrow_back" />{t('Back')}</button>
        <span style={{ flex: 1 }} />
        {d.issued ? <span className="sub"><Icon n="verified" className="ok" /> {t('Issued and frozen · prints {n} originals', { n: copies })}</span>
          : <span className="sub"><Icon n="pending" /> {t('Draft · issued automatically when the goods are loaded')}</span>}
        <button className="btn primary" onClick={() => window.print()}><Icon n="print" />{t('Print or save as PDF')}</button>
      </div>

      {!d.issued && (
        <div className="inv-tools no-print" style={{ display: 'block' }}>
          {d.missing?.length > 0 && <div className="banner" role="status" style={{ marginBottom: 12 }}>{t('Needed before loading')}: {d.missing.map((m: string) => t(m)).join('، ')}</div>}
          {cg && <form onSubmit={save} className="card panel" style={{ maxWidth: '100%' }}>
            <ConsignmentFields c={cg} set={setCg} />
            {err && <span className="err" role="alert">{t(err)}</span>}{msg && <span className="sub">{msg}</span>}
            <div><button className="btn primary">{t('Save details')}</button></div>
          </form>}
        </div>
      )}

      {ops && d.issued && (
        <form onSubmit={addCharge} className="inv-tools no-print card" style={{ padding: 12 }}>
          <b>{t('Additional transport expenses')}</b>
          <input aria-label={t('Expense')} placeholder={t('e.g. waiting 2 h, extra loading, toll')} value={charge.label} onChange={(e) => setCharge({ ...charge, label: e.target.value })} required style={{ flex: '1 1 220px', height: 40 }} />
          <input aria-label={t('Amount (OMR)')} type="number" min="0.001" step="0.001" placeholder={t('Amount (OMR)')} value={charge.amount} onChange={(e) => setCharge({ ...charge, amount: e.target.value })} required style={{ width: 140, height: 40 }} />
          <button className="btn">{t('Add')}</button>{err && <span className="err">{t(err)}</span>}
        </form>
      )}

      {Array.from({ length: copies }, (_, i) => <Copy key={i} d={d} k={i + 1} n={copies} />)}
    </div>
  );
}

function Copy({ d, k, n }: { d: any; k: number; n: number }) {
  const holder = HOLDER[k - 1] ?? ['Additional copy', 'نسخة إضافية'];
  const tr = d.transporter, cargo = d.cargo, ch = d.charges;
  return (
    <article className="inv wb" dir="ltr">
      <header className="inv-head">
        <div className="inv-brand"><img src="/logo.png" alt="" width={50} height={50} /><div><b>Rahelah</b><span dir="rtl">راحلة</span></div></div>
        <div className="inv-title"><h1>Transport document <span dir="rtl">وثيقة النقل</span></h1>
          <div className="inv-no">{d.number ?? 'DRAFT · مسودة'}</div>
          <div className="wb-orig">Original {k} of {n} · {holder[0]} <span dir="rtl">الأصل {k} من {n} · {holder[1]}</span></div></div>
      </header>
      <div className="wb-meta">
        <span><i>Issued at · مكان الإصدار</i><b>{d.place}</b></span>
        <span><i>Date and time · التاريخ والوقت</i><b>{d.issuedAt ? dt(d.issuedAt) : '—'}</b></span>
        <span><i>Shipment · الشحنة</i><b>{d.ref}</b></span>
        <span><i>Naql reference · مرجع نقل</i><b>{d.naql?.documentNo ?? (d.issued ? 'Pending registration' : '—')}</b></span>
      </div>
      <section className="wb-grid">
        <Box t="Sender" a="المرسل"><b>{d.sender.name}</b>{d.sender.cr && <p>CR {d.sender.cr}</p>}<p>{d.sender.address}</p></Box>
        <Box t="Recipient" a="المرسل إليه"><b>{d.recipient.name}</b>{d.recipient.phone && <p>{d.recipient.phone}</p>}<p>{d.recipient.address}</p></Box>
        <Box t="Transporter" a="الناقل">{tr ? <><b>{tr.name}</b><p>Licence no. {tr.licenseNo ?? '—'}{tr.licenseExpiry ? ` (exp. ${dt(tr.licenseExpiry, false)})` : ''}</p>{tr.cr && <p>CR {tr.cr}</p>}<p>{TRUCK[tr.vehicleType] ?? tr.vehicleType}{tr.vehiclePlate ? ` · ${tr.vehiclePlate}` : ''}{tr.driver ? ` · ${tr.driver}` : ''}</p></> : <p>—</p>}</Box>
        <Box t="Pickup" a="الاستلام"><p>{d.pickup.place}</p><p>{dt(d.pickup.at)}</p></Box>
        <Box t="Delivery place and date" a="مكان وتاريخ التسليم"><p>{d.delivery.place}</p><p>Expected {dt(d.delivery.expectedAt)}</p>{d.delivered && <p><b>Delivered {dt(d.delivered.at)}</b></p>}</Box>
        <Box t="Charges paid by" a="الملتزم بالدفع"><b>{ch.payer === 'RECIPIENT' ? 'Recipient · المرسل إليه' : 'Sender · المرسل'}</b></Box>
      </section>
      <table className="inv-lines">
        <thead><tr><th>Cargo <i dir="rtl">البضاعة</i></th><th>Marks <i dir="rtl">العلامات</i></th><th className="r">Quantity <i dir="rtl">الكمية</i></th><th className="r">Weight <i dir="rtl">الوزن</i></th><th className="r">Value (OMR) <i dir="rtl">القيمة</i></th></tr></thead>
        <tbody><tr>
          <td><b>{CARGO[cargo.type] ?? cargo.type}</b><br />{cargo.description ?? '—'}</td><td>{cargo.marks ?? '—'}</td>
          <td className="r">{cargo.packages ?? '—'} {cargo.packageType ?? ''}</td><td className="r">{cargo.weightTonnes} t</td><td className="r">{n3(cargo.declaredValue)}</td>
        </tr></tbody>
      </table>
      <div className={`wb-haz ${d.hazardous.declared ? 'yes' : ''}`}>
        {d.hazardous.declared ? <>HAZARDOUS GOODS DECLARED · بضائع خطرة: UN {String(d.hazardous.unNumber ?? '').replace(/^UN/i, '')} · Class {d.hazardous.hazardClass}</>
          : <>No hazardous goods declared by the sender · لم يصرّح المرسل بوجود بضائع خطرة</>}
      </div>
      <table className="inv-lines wb-charges">
        <tbody>
          <tr><td>Transport charges (excl. VAT) <i dir="rtl">أجرة النقل</i></td><td className="r">{n3(ch.freight)}</td></tr>
          <tr><td>VAT {Math.round((ch.vatRate ?? 0.05) * 100)}% <i dir="rtl">الضريبة</i></td><td className="r">{n3(ch.vat)}</td></tr>
          {ch.additional?.map((c: any, i: number) => <tr key={i}><td>Additional: {c.label} <i dir="rtl">مصاريف إضافية</i></td><td className="r">{n3(c.amount)}</td></tr>)}
          <tr className="inv-total"><td>Total transport charges <i dir="rtl">إجمالي أجور النقل</i></td><td className="r">{ch.total == null ? 'On the carrier’s settlement' : `${n3(ch.total + (ch.additionalTotal ?? 0))} OMR`}</td></tr>
        </tbody>
      </table>
      <section className="wb-grid two">
        <Box t="Carrier reservations or objections" a="تحفظات الناقل أو اعتراضاته">{d.reservations?.text ? <p className="wb-res">{d.reservations.text}</p> : <p>None recorded at loading · لا توجد تحفظات</p>}
          {d.reservations?.photos?.length > 0 && <p className="no-print">{d.reservations.photos.map((u: string, i: number) => <a key={u} className="link" href={fileUrl(u)} target="_blank" rel="noreferrer">Photo {i + 1} </a>)}</p>}</Box>
        <Box t="Information for authorities" a="معلومات للجهات الحكومية"><p>{d.authorityNotes ?? '—'}</p></Box>
      </section>
      <section className="wb-sign">
        <div><i>Sender · المرسل</i><span /></div><div><i>Carrier · الناقل</i><span>{d.issued ? 'Accepted at loading in the Rahelah app' : ''}</span></div>
        <div><i>Recipient · المرسل إليه</i><span>{d.delivered ? `Received by ${d.delivered.receivedBy}` : ''}</span></div>
      </section>
      <footer className="inv-foot">
        <p>This document is legal evidence that responsibility for the goods passed to the carrier, subject to the reservations recorded above (Article 20 bis).
          <span dir="rtl"> تُعد هذه الوثيقة دليلاً على انتقال المسؤولية عن البضاعة إلى الناقل مع مراعاة التحفظات المدونة أعلاه (المادة ٢٠ مكرراً).</span></p>
      </footer>
    </article>
  );
}
const Box = ({ t, a, children }: { t: string; a: string; children: React.ReactNode }) => <div className="wb-box"><h4>{t} <span dir="rtl">{a}</span></h4>{children}</div>;
