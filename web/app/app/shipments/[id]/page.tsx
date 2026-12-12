'use client';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import RouteMap from '../../../../components/RouteMap';
import Shell, { Badge, Icon } from '../../../../components/Shell';
import Timeline from '../../../../components/Timeline';
import { IncidentList, ReportProblem } from '../../../../components/Incidents';
import { CARGO, STATUS, TRUCK, api, city, clock, cur, fileUrl, omr, when, route } from '../../../../lib/api';
import { tr, useLang } from '../../../../lib/i18n';

export default function ShipmentDetail() {
  const { id } = useParams<{ id: string }>();
  const { t } = useLang();
  const [s, setS] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => api(`/shipments/${id}`).then(setS).catch((e) => setErr(e.message)), [id]);
  useEffect(() => { load(); const t = setInterval(load, 30_000); return () => clearInterval(t); }, [load]);
  const act = async (f: () => Promise<any>) => { setBusy(true); setErr(null); try { await f(); await load(); } catch (e: any) { setErr(e.message); } finally { setBusy(false); } };

  if (!s) return <Shell area="app" title="Shipment">{err ? <span className="err">{t(err)}</span> : <span className="sub">{t('Loading…')}</span>}</Shell>;
  const open = s.quotes?.find((q: any) => q.status === 'SENT');
  const accepted = s.quotes?.find((q: any) => q.status === 'ACCEPTED');
  const cancellable = ['REQUESTED', 'QUOTED', 'BOOKED', 'ASSIGNED'].includes(s.status);
  return (
    <Shell area="app" title={route(s.pickupCity, s.dropCity)} sub={<>{s.ref} · {t(CARGO[s.cargoType])} {Number(s.weightT)} {t('t')} · {t(TRUCK[s.truckType])} · {t('pickup')} {when(s.pickupAt)}</>}
      actions={<><a className="link" href={`/waybill/${s.id}`} target="_blank" rel="noreferrer"><Icon n="description" /> {t(s.waybillNo ? 'Transport document {n}' : 'Transport document (draft)', { n: s.waybillNo ?? '' })}</a><Badge status={s.status} map={{ ...STATUS, QUOTED: ['Quote ready', 'warn'], REQUESTED: ['Waiting for quote', 'muted'] }} /></>}>
      {err && <span className="err">{t(err)}</span>}
      <div className="row">
        <div className="grow" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {s.status === 'REQUESTED' && <div className="card panel" style={{ flex: 'unset' }}><b>{t('Waiting for your quote')}</b><span className="sub">{t('A dispatcher is checking verified carriers on this lane. You will get a notification when the quote is ready.')}</span></div>}
          {open && (
            <div className="card panel" style={{ flex: 'unset' }}>
              <div className="quote"><span className="sub">{t('Fixed price · incl. 5% VAT')}</span><span className="big">{omr(open.total)}</span><span className="sub">{t('Valid until')} {when(open.validUntil)}</span></div>
              <div className="calc">
                <div><span>{t('Freight')} · {t(TRUCK[s.truckType])}</span><b>{omr(Number(open.price) + Number(open.discount ?? 0))}</b></div>
                {Number(open.discount) > 0 && <div><span>{t('Promo code {code}', { code: open.promoCode })}</span><b>−{omr(open.discount)}</b></div>}
                <div><span>{t('VAT 5%')}</span><b>{omr(open.vat)}</b></div><hr />
                <div><span>{t('Arrival window')}</span><b>{when(open.arrivalFrom)} – {clock(open.arrivalTo)}</b></div>
                <div><span>{t('Free loading time')}</span><b>{t('{h} h, then {cur} {rate}/h', { h: open.freeLoadingH, cur: cur(), rate: Number(open.waitingRate) })}</b></div>
                <div><span>{t('Carrier')}</span><b>{t('Verified · rating {r}', { r: s.carrier?.rating ?? '—' })}</b></div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <button className="btn" style={{ height: 46 }} disabled={busy} onClick={() => act(() => api(`/shipments/${id}/quote/decline`, { method: 'POST', body: {} }))}>{t('Decline')}</button>
                <button className="btn amber" disabled={busy} onClick={() => act(() => api(`/shipments/${id}/quote/accept`, { method: 'POST' }))}>{t('Approve & book')}</button>
              </div>
            </div>
          )}
          {!['REQUESTED', 'QUOTED'].includes(s.status) && <RouteMap shipments={[s]} />}
          {s.driver && (
            <div className="card panel" style={{ flex: 'unset', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
              <span><b>{s.driver.name}</b><br /><span className="sub">{s.carrier?.name} · {s.vehicle?.plate} · {t(TRUCK[s.truckType])}</span></span>
              <a className="btn primary" href={`tel:${s.driver.phone}`}>{t('Call driver')}</a>
            </div>
          )}
          {s.pod && (
            <div className="card panel" style={{ flex: 'unset' }}>
              <b>{t('Proof of delivery')}</b>
              <span className="sub">{t('Received by')} {s.pod.receivedBy} · {when(s.pod.signedAt)}{s.pod.quantityNote ? ` · ${s.pod.quantityNote}` : ''}</span>
              <div className="thumbs">
                {s.pod.signatureUrl && <a href={fileUrl(s.pod.signatureUrl)} target="_blank"><img src={fileUrl(s.pod.signatureUrl)} alt={t('Receiver signature')} /></a>}
                {s.events.flatMap((e: any) => e.photoUrls ?? []).map((u: string) => <a key={u} href={fileUrl(u)} target="_blank"><img src={fileUrl(u)} alt={t('Cargo photo')} /></a>)}
              </div>
            </div>
          )}
          {s.status === 'NO_CARRIER' && <div className="card panel" style={{ flex: 'unset' }}><b>{t('No truck available yet')}</b><span className="sub">{t('We could not find a verified truck for this time. Our team will call you with options.')}</span></div>}
          {s.status === 'EXPIRED' && <div className="card panel" style={{ flex: 'unset' }}><b>{t('This request expired')}</b><span className="sub">{t('It was not booked before the pickup time. Send a new request if you still need a truck.')}</span></div>}
          {s.incidents?.length > 0 && <div className="card panel" style={{ flex: 'unset' }}><b>{t('Problems reported')}</b><IncidentList items={s.incidents} /></div>}
          {(s.status === 'DELIVERED' || s.status === 'DISPUTED') && <Rate s={s} onDone={load} />}
        </div>
        <section className="card panel">
          <b>{t('Progress')}</b>
          <Timeline s={s} />
          <div className="calc">
            <div><span>{t('Pickup')}</span><b>{s.pickupAddress}</b></div>
            <div><span>{t('Drop-off')}</span><b>{s.dropAddress}</b></div>
            {accepted && <div><span>{t('Agreed price')}</span><b>{omr(accepted.total)}</b></div>}
            {s.invoice && <div><span>{t('Invoice')} {s.invoice.number}</span><b>{s.invoice.status === 'PAID' ? t('Paid') : `${t('Due')} ${when(s.invoice.dueDate)}`}</b></div>}
          </div>
          {s.invoice && s.invoice.status !== 'PAID' && <a className="btn amber" href="/app/invoices">{t('Pay invoice')}</a>}
          <ReportProblem s={s} onDone={load} />
          {cancellable && <button className="btn" disabled={busy} onClick={() => confirmCancel() && act(() => api(`/shipments/${id}/cancel`, { method: 'POST', body: { reason: 'Cancelled by shipper' } }))}>{t('Cancel shipment')}</button>}
        </section>
      </div>
    </Shell>
  );
}

const confirmCancel = () => typeof window !== 'undefined' && window.confirm(tr('Cancel this shipment? Free cancellation applies until 12 hours before pickup.'));

function Rate({ s, onDone }: { s: any; onDone: () => void }) {
  const { t } = useLang();
  const [r, setR] = useState(0);
  const [c, setC] = useState('');
  if (s.rating) return <div className="card panel" style={{ flex: 'unset' }}><b>{t('Your rating')}</b><span className="stars">{[1, 2, 3, 4, 5].map((i) => <button key={i} className={i <= s.rating ? 'on' : ''} disabled aria-label={t('{n} stars', { n: i })}>★</button>)}</span>{s.ratingComment && <span className="sub">“{s.ratingComment}”</span>}</div>;
  return (
    <div className="card panel" style={{ flex: 'unset' }}>
      <b>{t('How was this delivery?')}</b>
      <span className="stars" role="radiogroup" aria-label={t('Rating')}>{[1, 2, 3, 4, 5].map((i) => <button key={i} role="radio" aria-checked={r === i} aria-label={t('{n} stars', { n: i })} className={i <= r ? 'on' : ''} onClick={() => setR(i)}>★</button>)}</span>
      <textarea rows={2} placeholder={t('Comment (optional)')} aria-label={t('Comment')} value={c} onChange={(e) => setC(e.target.value)} />
      <button className="btn primary" disabled={!r} onClick={() => api(`/shipments/${s.id}/rate`, { method: 'POST', body: { rating: r, comment: c || undefined } }).then(onDone)}>{t('Submit rating')}</button>
    </div>
  );
}
