'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Shell, { Badge, Icon } from '../../../components/Shell';
import { CARGO, STATUS, TRUCK, api, city, cur, omr, when, route, money } from '../../../lib/api';
import { locale, tr, useLang } from '../../../lib/i18n';

const pct = (v: number | null) => (v == null ? '—' : `${Math.round(v * 100)}%`);

export default function DispatchBoard() {
  const { t } = useLang();
  const [kpis, setKpis] = useState<any>(null);
  const [rows, setRows] = useState<any[]>([]);
  const [carriers, setCarriers] = useState<any[]>([]);
  const [selId, setSelId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [k, q, c] = await Promise.all([api('/ops/kpis'), api('/ops/shipments?view=queue'), api('/ops/carriers?status=APPROVED')]);
    setKpis(k); setRows(q); setCarriers(c);
    setSelId((cur) => cur && q.some((r: any) => r.id === cur) ? cur : q[0]?.id ?? null);
  }, []);
  useEffect(() => { load(); const t = setInterval(load, 30_000); return () => clearInterval(t); }, [load]);

  const sel = rows.find((r) => r.id === selId);
  const today = new Date().toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <Shell area="ops" title="Dispatch board" sub={`${today} · ${t('refreshes every 30 s')}`}
      actions={<><button className="btn" onClick={load}>{t('Refresh')}</button><a className="btn primary" href="/ops/new">{t('New manual RFQ')}</a></>}>
      <div className="kpis">
        <Kpi l="Completed jobs · this month" v={kpis?.completedJobsThisMonth ?? '—'} n="Target 140 / month by month 12" />
        <Kpi l="On-time arrival" v={pct(kpis?.onTimeRate ?? null)} n="Target 95%+" />
        <Kpi l="Contribution / job" v={kpis?.contributionPerJob == null ? '—' : money(kpis.contributionPerJob.toFixed(1))} n="Target OMR 20–25" />
        <Kpi l="Quote acceptance" v={pct(kpis?.quoteAcceptanceRate ?? null)} n="Target 25%+" />
        <Kpi l="Open receivables" v={kpis ? omr(kpis.openReceivables).replace('.000', '') : '—'} n={t('{n} trucks on the road now', { n: kpis?.live ?? 0 })} />
      </div>
      <div className="row">
        <section className="card grow">
          <div className="sec-h"><span>{t('Requests needing action ({n})', { n: rows.length })}</span><span className="sub">{t('Select a row')}</span></div>
          <div className="scroll">
            {rows.length === 0 ? <div className="empty">{t('Queue is clear.')}</div> : (
              <table>
                <thead><tr><th>{t('RFQ')}</th><th>{t('Shipper')}</th><th>{t('Route')}</th><th>{t('Cargo / truck')}</th><th>{t('Pickup')}</th><th>{t('Status')}</th></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className={`click ${r.id === selId ? 'sel' : ''}`} onClick={() => setSelId(r.id)}>
                      <td><button onClick={() => setSelId(r.id)} style={{ border: 0, background: 'none', padding: 0, fontWeight: 700, color: 'var(--navy)' }}>{r.ref}</button></td>
                      <td>{r.shipper.name}</td>
                      <td>{route(r.pickupCity, r.dropCity)}</td>
                      <td style={{ color: 'var(--muted)' }}>{t(CARGO[r.cargoType])} {Number(r.weightT)} {t('t')} · {t(TRUCK[r.truckType])}</td>
                      <td>{when(r.pickupAt)}</td>
                      <td><Badge status={r.status} map={STATUS} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
        {sel && <ActionPanel key={sel.id + sel.status} s={sel} carriers={carriers} onDone={load} />}
      </div>
    </Shell>
  );
}

function Kpi({ l, v, n }: { l: string; v: any; n: string }) {
  const { t } = useLang();
  return <div className="card kpi"><span className="l">{t(l)}</span><span className="v">{v}</span><span className="n">{t(n)}</span></div>;
}

function ActionPanel({ s, carriers, onDone }: { s: any; carriers: any[]; onDone: () => void }) {
  const { t } = useLang();
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (f: () => Promise<unknown>) => {
    setBusy(true); setErr(null);
    try { await f(); onDone(); } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <section className="card panel">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <span className="sub">{s.ref} · {s.shipper.name}</span>
        <h3 style={{ fontSize: 18 }}>{route(s.pickupCity, s.dropCity)}</h3>
        <span className="sub">{t(CARGO[s.cargoType])} {Number(s.weightT)} {t('t')} · {t(TRUCK[s.truckType])} · {t('pickup')} {when(s.pickupAt)}</span>
        {s.cargoNotes && <span className="sub">“{s.cargoNotes}”</span>}
        <a className="link" href={`/waybill/${s.id}`} target="_blank" rel="noreferrer"><Icon n="description" /> {t(s.waybillNo ? 'Transport document {n}' : 'Transport document (draft)', { n: s.waybillNo ?? '' })}</a>
      </div>
      {(s.status === 'REQUESTED' || s.status === 'QUOTED') && <QuoteBuilder s={s} carriers={carriers} busy={busy} run={run} />}
      {s.status === 'BOOKED' && <Assign s={s} carriers={carriers} busy={busy} run={run} />}
      {err && <span className="err">{t(err)}</span>}
      <button className="link" style={{ alignSelf: 'flex-start', color: '#B5470B' }} disabled={busy}
        onClick={() => window.confirm(tr('Cancel {ref}?', { ref: s.ref })) && run(() => api(`/ops/shipments/${s.id}/cancel`, { method: 'POST', body: { ref: 'Cancelled by dispatcher' } }))}>{t('Cancel this shipment')}</button>
    </section>
  );
}

function QuoteBuilder({ s, carriers, busy, run }: { s: any; carriers: any[]; busy: boolean; run: (f: () => Promise<unknown>) => void }) {
  const { t } = useLang();
  const fit = useMemo(() => carriers.filter((c) => c.vehicles.some((v: any) => v.truckType === s.truckType)), [carriers, s.truckType]);
  const [carrierId, setCarrierId] = useState<string>(fit[0]?.id ?? '');
  const [cost, setCost] = useState('');
  const [rate, setRate] = useState(0.12);
  const [p, setP] = useState<any>(null);
  const open = s.quotes?.find((q: any) => q.status === 'SENT');

  useEffect(() => {
    const c = Number(cost);
    if (!(c > 0)) { setP(null); return; }
    const t = setTimeout(() => api(`/ops/pricing?carrierCost=${c}&takeRate=${rate}&shipmentId=${s.id}`).then(setP).catch(() => setP(null)), 200);
    return () => clearTimeout(t);
  }, [cost, rate]);

  const insuranceSoon = (c: any) => c.documents.some((d: any) => d.kind === 'INSURANCE' && d.expiresAt && new Date(d.expiresAt).getTime() - Date.now() < 45 * 86_400_000);
  const send = () => {
    const from = new Date(s.pickupAt);
    return api(`/ops/shipments/${s.id}/quote`, { method: 'POST', body: {
      carrierId, carrierCost: Number(cost), takeRate: rate,
      arrivalFrom: from.toISOString(), arrivalTo: new Date(from.getTime() + 2 * 3_600_000).toISOString(),
    } });
  };

  return (<>
    {open && <div className="calc"><div><span>{t('Current quote sent')}</span><b>{omr(open.total)}</b></div><div><span>{t('Waiting for shipper since')}</span><b>{when(open.createdAt)}</b></div></div>}
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <span className="lbl">{t('Verified carrier with a {truck}', { truck: t(TRUCK[s.truckType]) })}</span>
      {fit.length === 0 && <span className="err">{t('No approved carrier has this truck type.')}</span>}
      {fit.map((c) => (
        <button key={c.id} className={`opt ${carrierId === c.id ? 'on' : ''}`} onClick={() => setCarrierId(c.id)}>
          <span><b style={{ fontSize: 13 }}>{c.name}</b>
            <small>{t('{n} trucks', { n: c.vehicles.length })} · {t('rating')} {c.rating ?? '—'} · {t('{n} jobs', { n: c._count.carrierJobs })}{insuranceSoon(c) && <span className="warnline"> · {t('insurance expires soon')}</span>}</small></span>
        </button>
      ))}
    </div>
    <label className="lbl" htmlFor="cost">{t('Carrier cost (OMR, agreed with carrier)')}</label>
    <input id="cost" inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} placeholder={t('e.g. 220')} />
    <span className="lbl">{t('Take rate')}</span>
    <div className="seg">{[0.08, 0.12, 0.15].map((r) => <button key={r} className={rate === r ? 'on' : ''} onClick={() => setRate(r)}>{Math.round(r * 100)}%</button>)}</div>
    <div className="calc">
      <div><span>{t('Customer price = cost ÷ (1 − rate)')}</span><b>{omr(p?.listPrice ?? p?.price)}</b></div>
      {p?.promoCode && (p.promoApplied
        ? <div><span>{t('Promo code {code}', { code: p.promoCode })}</span><b>−{omr(p.discount)}</b></div>
        : <div className="warnline" style={{ fontSize: 12 }}>{t('Promo code {code} does not apply: {why}', { code: p.promoCode, why: t(p.promoReason ?? '') })}</div>)}
      <div><span>{t('VAT 5%')}</span><b>{omr(p?.vat)}</b></div>
      <div><span>{t('Shipper pays')}</span><b>{omr(p?.total)}</b></div>
      <hr />
      <div><span>{t('Platform revenue')}</span><b>{omr(p?.platformRevenue)}</b></div>
      <div><span>{t('Contribution (after OMR 5 cost)')}</span><b className={p?.belowFloor ? 'warnline' : ''}>{omr(p?.contribution)}</b></div>
      {p?.belowFloor && <div className="warnline" style={{ fontSize: 12 }}>{t('Below the OMR 20 contribution floor. Check pricing before sending.')}</div>}
    </div>
    <button className="btn amber" disabled={busy || !p || !carrierId} onClick={() => run(send)}>
      {open ? t('Send revised quote') : t('Send quote to {name}', { name: s.shipper.name })}
    </button>
  </>);
}

function Assign({ s, carriers, busy, run }: { s: any; carriers: any[]; busy: boolean; run: (f: () => Promise<unknown>) => void }) {
  const { t } = useLang();
  const c = carriers.find((x) => x.id === s.carrierId);
  const vehicles = c?.vehicles.filter((v: any) => v.truckType === s.truckType) ?? [];
  const [driverId, setDriverId] = useState(c?.users[0]?.id ?? '');
  const [vehicleId, setVehicleId] = useState(vehicles[0]?.id ?? '');
  if (!c) return <span className="sub">{t('Carrier not found.')}</span>;
  return (<>
    <div className="calc"><div><span>{t('Booked with')}</span><b>{c.name}</b></div><div><span>{t('Status')}</span><b>{t('Offer sent to carrier drivers')}</b></div></div>
    <span className="sub">{t('If no driver accepts in the app, assign one directly:')}</span>
    <label className="lbl" htmlFor="drv">{t('Driver')}</label>
    <select id="drv" value={driverId} onChange={(e) => setDriverId(e.target.value)}>{c.users.map((u: any) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
    <label className="lbl" htmlFor="veh">{t('Vehicle')}</label>
    <select id="veh" value={vehicleId} onChange={(e) => setVehicleId(e.target.value)}>{vehicles.map((v: any) => <option key={v.id} value={v.id}>{v.plate} · {t(TRUCK[v.truckType])}</option>)}</select>
    <button className="btn amber" disabled={busy || !driverId || !vehicleId}
      onClick={() => run(() => api(`/ops/shipments/${s.id}/assign`, { method: 'POST', body: { driverId, vehicleId } }))}>{t('Assign and notify driver')}</button>
  </>);
}
