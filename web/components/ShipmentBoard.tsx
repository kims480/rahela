'use client';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Shell, { Badge, Icon, Kpi } from './Shell';
import { FilterChips, KV, RowMenu, SearchField, Tabs, Toolbar } from './ui';
import { CARGO, STATUS, TRUCK, api, city, omr, money, when } from '../lib/api';
import { arrow, locale, tr, useLang } from '../lib/i18n';
import { IncidentList, ReportProblem } from './Incidents';

export type BoardMode = 'dispatch' | 'requests' | 'orders';
const ROAD = ['ASSIGNED', 'EN_ROUTE', 'AT_PICKUP', 'LOADED', 'IN_TRANSIT', 'AT_DROPOFF'];
const ISSUES = ['NO_CARRIER', 'DISPUTED'];
/** Chips per page: [key, label, statuses]. */
const CHIPS: Record<BoardMode, [string, string, string[] | null][]> = {
  dispatch: [['all', 'All', null], ['quote', 'To quote', ['REQUESTED']], ['shipper', 'With shipper', ['QUOTED']], ['assign', 'To assign', ['BOOKED']], ['road', 'On the road', ROAD], ['issues', 'Issues', ISSUES], ['done', 'Delivered', ['DELIVERED']]],
  requests: [['all', 'All', null], ['quote', 'To quote', ['REQUESTED']], ['shipper', 'With shipper', ['QUOTED']], ['none', 'No carrier', ['NO_CARRIER']], ['expired', 'Expired', ['EXPIRED']]],
  orders: [['all', 'All', null], ['assign', 'Booked', ['BOOKED']], ['road', 'On the road', ROAD], ['done', 'Delivered', ['DELIVERED']], ['dispute', 'Disputed', ['DISPUTED']], ['cancel', 'Cancelled', ['CANCELLED']]],
};
const SOURCE: Record<BoardMode, string> = { dispatch: '/ops/shipments?view=board', requests: '/ops/shipments?status=REQUESTED,QUOTED,NO_CARRIER,EXPIRED', orders: '/ops/shipments?status=BOOKED,ASSIGNED,EN_ROUTE,AT_PICKUP,LOADED,IN_TRANSIT,AT_DROPOFF,DELIVERED,DISPUTED,CANCELLED' };
const TITLE: Record<BoardMode, string> = { dispatch: 'Dispatch Board', requests: 'Requests', orders: 'Orders' };
const SUB: Record<BoardMode, string> = { dispatch: '', requests: 'New freight requests and quotes waiting for the shipper.', orders: 'Booked loads from confirmation to proof of delivery.' };

const dayKey = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'Asia/Muscat' });
const dt = (d: string) => new Date(d);
const dShort = (d: string) => dt(d).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' });
const tShort = (d: string) => dt(d).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
/** Latest quote that still counts (sent or accepted). */
const quoteOf = (s: any) => s.quotes?.find((q: any) => q.status === 'ACCEPTED') ?? s.quotes?.find((q: any) => q.status === 'SENT');

export default function ShipmentBoard({ mode }: { mode: BoardMode }) {
  const { t } = useLang();
  const [rows, setRows] = useState<any[] | null>(null);
  const [carriers, setCarriers] = useState<any[]>([]);
  const [chip, setChip] = useState('all');
  const [q, setQ] = useState('');
  const [truck, setTruck] = useState('');
  const [showFilter, setShowFilter] = useState(false);
  const [selId, setSelId] = useState<string | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [tab, setTab] = useState<'details' | 'quote' | 'docs' | 'history'>('details');

  const load = useCallback(async () => {
    const [raw, c] = await Promise.all([api(SOURCE[mode]), api('/ops/carriers?status=APPROVED')]);
    // Newest first, like the reference board.
    const r = [...raw].sort((a: any, b: any) => (a.ref < b.ref ? 1 : -1));
    setRows(r); setCarriers(c);
    setSelId((cur) => {
      const want = cur ?? new URLSearchParams(location.search).get('id');
      return want && r.some((x: any) => x.id === want) ? want : (r.find((x: any) => ['REQUESTED', 'BOOKED', 'QUOTED'].includes(x.status)) ?? r[0])?.id ?? null;
    });
  }, [mode]);
  useEffect(() => { load(); const i = setInterval(load, 30_000); return () => clearInterval(i); }, [load]);

  const all = rows ?? [];
  const chips = CHIPS[mode];
  const count = (st: string[] | null) => (st ? all.filter((r) => st.includes(r.status)).length : all.length);
  const list = useMemo(() => {
    const st = chips.find((c) => c[0] === chip)?.[2] ?? null;
    const s = q.trim().toLowerCase();
    return all.filter((r) => (!st || st.includes(r.status)) && (!truck || r.truckType === truck)
      && (!s || `${r.ref} ${r.shipper?.name} ${tr(r.pickupCity)} ${tr(r.dropCity)} ${r.pickupCity} ${r.dropCity} ${r.carrier?.name ?? ''}`.toLowerCase().includes(s)));
  }, [all, chip, q, truck, chips]);
  const sel = all.find((r) => r.id === selId) ?? null;
  useEffect(() => { setTab('details'); }, [selId]);

  // KPI row
  const open = all.filter((r) => !['DELIVERED', 'CANCELLED', 'EXPIRED'].includes(r.status));
  const today = dayKey(new Date());
  const kpis = mode === 'dispatch' ? [
    { l: 'Total requests', v: open.length, i: 'local_shipping' },
    { l: 'Requiring action', v: all.filter((r) => ['REQUESTED', 'BOOKED', 'NO_CARRIER', 'DISPUTED'].includes(r.status)).length, i: 'bolt', tone: 'warn' as const },
    { l: "Today's loads", v: all.filter((r) => dayKey(dt(r.pickupAt)) === today && r.status !== 'CANCELLED').length, i: 'calendar_month' },
    { l: 'Total weight', v: `${open.reduce((s, r) => s + Number(r.weightT), 0).toFixed(1)} ${t('t')}`, i: 'weight' },
    { l: 'Estimated revenue', v: money(Math.round(open.reduce((s, r) => s + Number(quoteOf(r)?.price ?? 0), 0)).toLocaleString('en')), i: 'paid' },
  ] : mode === 'requests' ? [
    { l: 'Open requests', v: all.length, i: 'request_quote' },
    { l: 'To quote', v: count(['REQUESTED']), i: 'bolt', tone: 'warn' as const },
    { l: 'With shipper', v: count(['QUOTED']), i: 'hourglass_top', tone: 'info' as const },
    { l: 'Quoted value', v: money(Math.round(all.reduce((s, r) => s + Number(quoteOf(r)?.total ?? 0), 0)).toLocaleString('en')), i: 'paid' },
    { l: 'Oldest waiting', v: all.length ? ago(Math.min(...all.map((r) => +dt(r.createdAt)))) : '—', i: 'schedule' },
  ] : [
    { l: 'Orders', v: all.length, i: 'inventory_2' },
    { l: 'On the road', v: count(ROAD), i: 'route' },
    { l: 'Delivered', v: count(['DELIVERED']), i: 'task_alt' },
    { l: 'Cancelled', v: count(['CANCELLED']), i: 'block', tone: 'warn' as const },
    { l: 'Freight value', v: money(Math.round(all.filter((r) => r.status !== 'CANCELLED').reduce((s, r) => s + Number(quoteOf(r)?.price ?? 0), 0)).toLocaleString('en')), i: 'paid' },
  ];

  /** Select a row; on narrow screens the panel sits under the table, so bring it into view. */
  const pick = (id: string) => {
    setSelId(id);
    if (window.innerWidth <= 1100) setTimeout(() => document.querySelector('.dpanel')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  };
  const toggle = (id: string) => { const n = new Set(checked); if (n.has(id)) n.delete(id); else n.add(id); setChecked(n); };
  const exportCsv = () => {
    const pick = all.filter((r) => checked.has(r.id));
    const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = [['Ref', 'Shipper', 'From', 'To', 'Cargo', 'Weight t', 'Truck', 'Pickup', 'Status', 'Price OMR'].join(','),
      ...pick.map((r) => [r.ref, r.shipper?.name, r.pickupCity, r.dropCity, r.cargoType, Number(r.weightT), r.truckType, r.pickupAt, r.status, quoteOf(r)?.price ?? ''].map(esc).join(','))].join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' })); a.download = `rahelah-${mode}-${today}.csv`; a.click();
  };
  const cancel = async (s: any) => {
    if (!window.confirm(tr('Cancel {ref}?', { ref: s.ref }))) return;
    await api(`/ops/shipments/${s.id}/cancel`, { method: 'POST', body: { ref: 'Cancelled by dispatcher' } }).catch(() => undefined); load();
  };

  return (
    <Shell area="ops" title={TITLE[mode]} sub={SUB[mode] || undefined}>
      <Toolbar end={<>
        <SearchField value={q} onChange={setQ} placeholder="Search by ID, shipper, route…" />
        <button type="button" className={`tbtn sq ${showFilter || truck ? 'on' : ''}`} onClick={() => setShowFilter(!showFilter)} aria-label={t('Filter')} title={t('Filter')}><Icon n="filter_alt" /></button>
        <Link href="/ops/live" className="tbtn"><Icon n="map" />{t('Map')}</Link>
      </>}>
        <FilterChips items={chips.map(([k, l, st]) => ({ k, label: l, n: count(st) }))} value={chip} onChange={setChip} />
      </Toolbar>
      {showFilter && (
        <div className="fchips" aria-label={t('Truck type')}>
          <span className="sub" style={{ alignSelf: 'center' }}>{t('Truck type')}:</span>
          {[['', 'Any truck'], ...Object.entries(TRUCK)].map(([k, l]) => <button key={k} className={`fchip ${truck === k ? 'on' : ''}`} onClick={() => setTruck(k)}>{t(l)}</button>)}
        </div>
      )}
      <div className="kpis row-kpi">
        {kpis.map((k) => <Kpi key={k.l} l={k.l} v={rows ? k.v : '—'} i={k.i} tone={(k as any).tone} />)}
      </div>
      <div className="board">
        <section className="card flush" style={{ minWidth: 0 }}>
          {checked.size > 0 && (
            <div className="bulk"><b>{t('{n} selected', { n: checked.size })}</b>
              <button className="tbtn" onClick={exportCsv}><Icon n="download" />{t('Export CSV')}</button>
              <button className="link" onClick={() => setChecked(new Set())}>{t('Clear')}</button></div>
          )}
          <div className="scroll">
            {rows && list.length === 0 ? <div className="empty">{t(q || truck ? 'Nothing matches these filters.' : 'Queue is clear.')}</div> : (
              <table>
                <thead><tr>
                  <th className="chk"><input type="checkbox" aria-label={t('Select all')} checked={list.length > 0 && list.every((r) => checked.has(r.id))}
                    onChange={(e) => setChecked(e.target.checked ? new Set(list.map((r) => r.id)) : new Set())} /></th>
                  <th>{t('ID')}</th><th>{t('Shipper')}</th><th>{t('Route')}</th><th>{t('Cargo / Truck')}</th><th>{t('Pickup')}</th><th>{t('Status')}</th><th style={{ textAlign: 'end' }}>{t('Actions')}</th>
                </tr></thead>
                <tbody>
                  {list.map((r) => (
                    <tr key={r.id} className={`click ${r.id === selId ? 'sel' : ''}`} onClick={() => pick(r.id)}>
                      <td className="chk" onClick={(e) => e.stopPropagation()}><input type="checkbox" aria-label={r.ref} checked={checked.has(r.id)} onChange={() => toggle(r.id)} /></td>
                      <td><button className="idlink" onClick={() => setSelId(r.id)}>{r.ref}</button></td>
                      <td>{r.shipper.name}</td>
                      <td><span className="routec"><Icon n="location_on" />{city(r.pickupCity)} {arrow()} {city(r.dropCity)}</span></td>
                      <td><span className="two"><span>{t(CARGO[r.cargoType])} · {Number(r.weightT)} {t('t')}</span><small>{t(TRUCK[r.truckType])}</small></span></td>
                      <td><span className="two"><span>{dShort(r.pickupAt)}</span><small>{tShort(r.pickupAt)}</small></span></td>
                      <td><Badge status={r.status} map={BOARD_STATUS} /></td>
                      <td style={{ textAlign: 'end' }}>
                        <RowMenu items={[
                          { icon: 'open_in_new', label: 'Open details', onClick: () => setSelId(r.id) },
                          ...(['REQUESTED', 'QUOTED'].includes(r.status) ? [{ icon: 'request_quote', label: 'Build quote', onClick: () => { setSelId(r.id); setTimeout(() => setTab('quote'), 0); } }] : []),
                          ...(r.status === 'BOOKED' ? [{ icon: 'local_shipping', label: 'Assign truck', onClick: () => { setSelId(r.id); setTimeout(() => setTab('quote'), 0); } }] : []),
                          { icon: 'description', label: 'Transport document', href: `/waybill/${r.id}` },
                          ...(!['DELIVERED', 'DISPUTED', 'CANCELLED', 'EXPIRED'].includes(r.status) ? [{ icon: 'cancel', label: 'Cancel this shipment', danger: true, onClick: () => cancel(r) }] : []),
                        ]} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {!rows && <div className="empty">{t('Loading…')}</div>}
          </div>
        </section>
        {sel && <DetailPanel key={sel.id + sel.status} s={sel} carriers={carriers} tab={tab} setTab={setTab} onDone={load} />}
      </div>
    </Shell>
  );
}

/** Ops wording for the board (matches the reference: To quote, With shipper, To assign, On the road). */
export const BOARD_STATUS: Record<string, [string, string]> = {
  ...STATUS, REQUESTED: ['To quote', 'warn'], QUOTED: ['With shipper', 'info'], BOOKED: ['To assign', 'muted'], ASSIGNED: ['Assigned', 'purple'],
  EN_ROUTE: ['To pickup', 'road'], AT_PICKUP: ['At pickup', 'road'], LOADED: ['Loaded', 'road'], IN_TRANSIT: ['On the road', 'road'], AT_DROPOFF: ['At drop-off', 'road'],
  NO_CARRIER: ['No carrier', 'bad'], DISPUTED: ['Disputed', 'bad'], EXPIRED: ['Expired', 'muted'],
};
const EVENT: Record<string, string> = { REQUESTED: 'Requested', QUOTED: 'Quoted', BOOKED: 'Booked', ASSIGNED: 'Truck confirmed', EN_ROUTE: 'On the way to pickup', AT_PICKUP: 'Arrived at pickup',
  LOADED: 'Loaded', IN_TRANSIT: 'Departed', AT_DROPOFF: 'Arrived at drop-off', DELIVERED: 'Delivered', CANCELLED: 'Cancelled', NO_CARRIER: 'No carrier found', EXPIRED: 'Expired', DISPUTED: 'Dispute opened' };
const EVENT_KIND: Record<string, string> = { DRIVER_DECLINED: 'Driver handed the job back', INCIDENT: 'Problem reported' };

function ago(ms: number) {
  const m = Math.max(1, Math.round((Date.now() - ms) / 60_000));
  return m < 60 ? tr('{n} min', { n: m }) : m < 2880 ? tr('{n} h', { n: Math.round(m / 60) }) : tr('{n} days', { n: Math.round(m / 1440) });
}

function DetailPanel({ s, carriers, tab, setTab, onDone }: { s: any; carriers: any[]; tab: string; setTab: (t: any) => void; onDone: () => void }) {
  const { t } = useLang();
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (f: () => Promise<unknown>) => {
    setBusy(true); setErr(null);
    try { await f(); onDone(); } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  const canQuote = s.status === 'REQUESTED' || s.status === 'QUOTED' || s.status === 'NO_CARRIER';
  const canAssign = s.status === 'BOOKED';
  const q = quoteOf(s);
  const photos = [...(s.photoUrls ?? []), ...(s.pod?.photoUrls ?? []), ...s.events.flatMap((e: any) => e.photoUrls ?? [])];
  return (
    <aside className="card dpanel" aria-label={t('Shipment details')}>
      <div className="dp-head">
        <span className="dp-ic"><Icon n="deployed_code" /></span>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <h3>{s.ref}</h3>
          <span className="routec"><Icon n="location_on" />{city(s.pickupCity)} {arrow()} {city(s.dropCity)}</span>
        </div>
        <Badge status={s.status} map={BOARD_STATUS} />
      </div>
      <Tabs items={[['details', 'Details'], ['quote', canAssign ? 'Assign' : 'Quote'], ['docs', 'Documents'], ['history', 'History']]} value={tab as any} onChange={setTab} />

      {tab === 'details' && <KV rows={[
        ['Shipper', s.shipper.name],
        ['Contact', s.contactName || s.contactPhone ? <span style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>{s.contactName}{s.contactPhone && <a href={`tel:${s.contactPhone}`} className="link" dir="ltr">{s.contactPhone} <Icon n="call" /></a>}</span> : null],
        ['Cargo', <>{t(CARGO[s.cargoType])}{s.cargoNotes ? ` · ${s.cargoNotes}` : ''}</>],
        ['Weight', `${Number(s.weightT)} ${t('t')} · ${t(TRUCK[s.truckType])}`],
        ['Pickup', when(s.pickupAt)],
        ['Locations', <span className="loc"><span><Icon n="location_on" /><span><b>{city(s.pickupCity)}</b> – {s.pickupAddress}</span></span><span><Icon n="location_on" /><span><b>{city(s.dropCity)}</b> – {s.dropAddress}</span></span></span>],
        ['Carrier', s.carrier ? `${s.carrier.name}${s.driver ? ` · ${s.driver.name}` : ''}${s.vehicle ? ` · ${s.vehicle.plate}` : ''}` : null],
        ['Price', q ? `${omr(q.total)} ${t('incl. VAT')}` : null],
      ]} />}
      {tab === 'details' && s.incidents?.length > 0 && <IncidentList items={s.incidents} linkOps />}

      {tab === 'quote' && (canQuote ? <QuoteBuilder s={s} carriers={carriers} busy={busy} run={run} />
        : canAssign ? <Assign s={s} carriers={carriers} busy={busy} run={run} />
        : <div className="calc">{q ? <><div><span>{t('Carrier cost')}</span><b>{omr(q.carrierCost)}</b></div><div><span>{t('Shipper pays')}</span><b>{omr(q.total)}</b></div><div><span>{t('Platform revenue')}</span><b>{omr(Number(q.price) - Number(q.carrierCost))}</b></div></> : <span>{t('No quote on this shipment.')}</span>}</div>)}

      {tab === 'docs' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <a className="opt" href={`/waybill/${s.id}`} target="_blank" rel="noreferrer"><span><b style={{ fontSize: 13 }}>{t(s.waybillNo ? 'Transport document {n}' : 'Transport document (draft)', { n: s.waybillNo ?? '' })}</b><small>{t('Consignment note for the Ministry of Transport')}</small></span><Icon n="open_in_new" /></a>
          {s.invoice && <a className="opt" href={`/invoice/${s.invoice.id}`} target="_blank" rel="noreferrer"><span><b style={{ fontSize: 13 }}>{t('Invoice')} {s.invoice.number}</b><small>{omr(s.invoice.total)}</small></span><Icon n="open_in_new" /></a>}
          {s.pod && <div className="opt"><span><b style={{ fontSize: 13 }}>{t('Proof of delivery')}</b><small>{t('Received by {name}', { name: s.pod.receivedBy })} · {when(s.pod.signedAt)}</small></span><Icon n="task_alt" className="ok" /></div>}
          {photos.length > 0 ? <span className="sub">{t('{n} photo(s)', { n: photos.length })}</span> : !s.pod && <span className="sub">{t('Photos and the signed delivery note appear here after pickup and delivery.')}</span>}
        </div>
      )}

      {tab === 'history' && (
        <ol className="timeline">
          {s.events.map((e: any) => (
            <li key={e.id} className={e.kind ? 'now' : 'done'}><i /><div><b>{t(e.kind ? EVENT_KIND[e.kind] ?? e.kind : EVENT[e.status] ?? e.status)}</b><span className="sub">{when(e.at)}{e.note ? ` · ${e.note}` : ''}</span></div></li>
          ))}
        </ol>
      )}

      {err && <span className="err">{t(err)}</span>}
      {tab === 'details' && <ReportProblem s={s} onDone={onDone} compact />}
      {tab !== 'quote' && (canQuote || canAssign) && (
        <div className="dp-actions">
          {canQuote && <button className="btn primary" onClick={() => setTab('quote')}><Icon n="request_quote" />{t(s.status === 'QUOTED' ? 'Revise quote' : 'Build quote')}</button>}
          {canAssign && <button className="btn primary" onClick={() => setTab('quote')}><Icon n="local_shipping" />{t('Assign truck')}</button>}
          {s.status === 'REQUESTED' && <button className="btn outline2" disabled={busy} onClick={() => { const r = window.prompt(tr('Why is there no carrier? The shipper is told.'), tr('No verified truck available on this date')); if (r !== null) run(() => api(`/ops/shipments/${s.id}/no-carrier`, { method: 'POST', body: { reason: r || undefined } })); }}><Icon n="block" />{t('No carrier found')}</button>}
          {s.status === 'NO_CARRIER' && <button className="btn outline2" disabled={busy} onClick={() => run(() => api(`/ops/shipments/${s.id}/reopen`, { method: 'POST' }))}><Icon n="replay" />{t('Reopen request')}</button>}
          <button className="btn outline2" disabled={busy} onClick={() => window.confirm(tr('Cancel {ref}?', { ref: s.ref })) && run(() => api(`/ops/shipments/${s.id}/cancel`, { method: 'POST', body: { ref: 'Cancelled by dispatcher' } }))}><Icon n="cancel" />{t('Cancel this shipment')}</button>
        </div>
      )}
    </aside>
  );
}

function QuoteBuilder({ s, carriers, busy, run }: { s: any; carriers: any[]; busy: boolean; run: (f: () => Promise<unknown>) => void }) {
  const { t } = useLang();
  const [elig, setElig] = useState<Record<string, any>>({});
  useEffect(() => { api(`/ops/shipments/${s.id}/eligibility`).then((r) => setElig(Object.fromEntries((r.carriers ?? []).map((c: any) => [c.id, c])))).catch(() => undefined); }, [s.id]);
  const fit = useMemo(() => carriers.filter((c) => c.vehicles.some((v: any) => v.truckType === s.truckType)), [carriers, s.truckType]);
  const [carrierId, setCarrierId] = useState<string>(fit[0]?.id ?? '');
  const blocked = (id: string) => elig[id] && !elig[id].eligible;
  useEffect(() => { if (blocked(carrierId)) setCarrierId(fit.find((c) => !blocked(c.id))?.id ?? ''); }, [elig]); // eslint-disable-line react-hooks/exhaustive-deps
  const [cost, setCost] = useState('');
  const [rate, setRate] = useState(0.12);
  const [p, setP] = useState<any>(null);
  const open = s.quotes?.find((q: any) => q.status === 'SENT');

  useEffect(() => {
    const c = Number(cost);
    if (!(c > 0)) { setP(null); return; }
    const t = setTimeout(() => api(`/ops/pricing?carrierCost=${c}&takeRate=${rate}&shipmentId=${s.id}`).then(setP).catch(() => setP(null)), 200);
    return () => clearTimeout(t);
  }, [cost, rate]); // eslint-disable-line react-hooks/exhaustive-deps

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
        <button key={c.id} className={`opt ${carrierId === c.id ? 'on' : ''} ${blocked(c.id) ? 'blocked' : ''}`} disabled={blocked(c.id)} onClick={() => setCarrierId(c.id)}>
          <span><b style={{ fontSize: 13 }}>{c.name}</b>
            <small>{t('{n} trucks', { n: c.vehicles.length })} · {t('rating')} {c.rating ?? '—'} · {t('{n} jobs', { n: c._count.carrierJobs })}{insuranceSoon(c) && <span className="warnline"> · {t('insurance expires soon')}</span>}</small>
            {elig[c.id]?.blocks?.length > 0 && <small className="errline"><Icon n="block" /> {elig[c.id].blocks.join(' · ')}</small>}
            {elig[c.id]?.warnings?.length > 0 && <small className="warnline">{elig[c.id].warnings.join(' · ')}</small>}</span>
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
    <button className="btn primary dp-btn" disabled={busy || !p || !carrierId} onClick={() => run(send)}>
      <Icon n="send" className="flip" />{open ? t('Send revised quote') : t('Send quote to {name}', { name: s.shipper.name })}
    </button>
  </>);
}

function Assign({ s, carriers, busy, run }: { s: any; carriers: any[]; busy: boolean; run: (f: () => Promise<unknown>) => void }) {
  const { t } = useLang();
  const c = carriers.find((x) => x.id === s.carrierId);
  const [el, setEl] = useState<any>(null);
  const [driverId, setDriverId] = useState('');
  const [vehicleId, setVehicleId] = useState('');
  useEffect(() => {
    api(`/ops/shipments/${s.id}/eligibility`).then((r) => {
      setEl(r);
      setDriverId(r.drivers.find((d: any) => d.eligible)?.id ?? '');
      setVehicleId(r.vehicles.find((v: any) => v.eligible)?.id ?? '');
    }).catch(() => undefined);
  }, [s.id]);
  if (!c) return <span className="sub">{t('Carrier not found.')}</span>;
  if (!el) return <span className="sub">{t('Checking licences, cards and insurance…')}</span>;
  const drv = el.drivers.find((d: any) => d.id === driverId);
  const veh = el.vehicles.find((v: any) => v.id === vehicleId);
  const notes = [...(el.carrier.blocks ?? []), ...(drv?.warnings ?? []), ...(veh?.warnings ?? []), ...(el.carrier.warnings ?? [])];
  const ready = (x: any[]) => x.filter((v) => v.eligible).length;
  return (<>
    <div className="calc"><div><span>{t('Booked with')}</span><b>{c.name}</b></div><div><span>{t('Status')}</span><b>{t('Offer sent to carrier drivers')}</b></div></div>
    <span className="sub">{t('If no driver accepts in the app, assign one directly:')}</span>
    <label className="lbl" htmlFor="drv">{t('Driver')} <small className="sub">{t('{a} of {b} eligible', { a: ready(el.drivers), b: el.drivers.length })}</small></label>
    <select id="drv" value={driverId} onChange={(e) => setDriverId(e.target.value)}>
      <option value="">{t('Choose a driver')}</option>
      {el.drivers.map((u: any) => <option key={u.id} value={u.id} disabled={!u.eligible}>{u.name}{u.eligible ? '' : ` · ${t('blocked')}: ${u.blocks.map((b: string) => b.split(': ').slice(1).join(': ')).join(', ')}`}</option>)}
    </select>
    <label className="lbl" htmlFor="veh">{t('Vehicle')} <small className="sub">{t('{a} of {b} eligible', { a: ready(el.vehicles), b: el.vehicles.length })}</small></label>
    <select id="veh" value={vehicleId} onChange={(e) => setVehicleId(e.target.value)}>
      <option value="">{t('Choose a truck')}</option>
      {el.vehicles.map((v: any) => <option key={v.id} value={v.id} disabled={!v.eligible}>{v.plate} · {t(TRUCK[v.truckType])}{v.eligible ? '' : ` · ${t('blocked')}: ${v.blocks.map((b: string) => b.split(': ').slice(1).join(': ')).join(', ')}`}</option>)}
    </select>
    {notes.length > 0 && <div className="elig-notes">{notes.map((n: string) => <span key={n} className={el.carrier.blocks?.includes(n) ? 'errline' : 'warnline'}><Icon n={el.carrier.blocks?.includes(n) ? 'block' : 'warning'} /> {n}</span>)}</div>}
    <span className="sub">{t('Expired registration, insurance, licence or operating card blocks only that truck or driver.')}</span>
    <button className="btn primary dp-btn" disabled={busy || !driverId || !vehicleId || !el.carrier.eligible}
      onClick={() => run(() => api(`/ops/shipments/${s.id}/assign`, { method: 'POST', body: { driverId, vehicleId } }))}><Icon n="local_shipping" />{t('Assign and notify driver')}</button>
  </>);
}
