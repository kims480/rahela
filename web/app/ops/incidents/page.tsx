'use client';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Shell, { Badge, Icon, Kpi } from '../../../components/Shell';
import { FilterChips, KV, SearchField, Toolbar } from '../../../components/ui';
import { INCIDENT_STATUS, INCIDENT_TYPE, OUTCOME, SEVERITY } from '../../../components/Incidents';
import { api, city, fileUrl, omr, when } from '../../../lib/api';
import { arrow, useLang } from '../../../lib/i18n';

const ROLE: Record<string, string> = { SHIPPER: 'Shipper', DRIVER: 'Driver', CARRIER_ADMIN: 'Carrier', DISPATCHER: 'Operations', ADMIN: 'Operations' };
const PAYOUT: Record<string, [string, string]> = { SCHEDULED: ['Scheduled', 'info'], PAID: ['Paid', 'ok'], ON_HOLD: ['On hold', 'warn'] };

/** Incident and dispute board: every problem on a job, owned by someone in operations until it is closed. */
export default function Incidents() {
  const { t } = useLang();
  const [rows, setRows] = useState<any[] | null>(null);
  const [filter, setFilter] = useState<'open' | 'disputes' | 'all'>('open');
  const [q, setQ] = useState('');
  const [selId, setSelId] = useState<string | null>(null);
  const [staff, setStaff] = useState<any[]>([]);
  const load = useCallback(() => api(`/ops/incidents?filter=${filter}`).then((r: any[]) => {
    setRows(r);
    setSelId((cur) => {
      const want = cur ?? new URLSearchParams(location.search).get('id');
      return want && r.some((x) => x.id === want) ? want : r[0]?.id ?? null;
    });
  }), [filter]);
  useEffect(() => { load(); const i = setInterval(load, 30_000); return () => clearInterval(i); }, [load]);
  useEffect(() => { api('/ops/users').then(setStaff).catch(() => undefined); }, []);
  const all = rows ?? [];
  const list = useMemo(() => all.filter((i) => !q || `${i.ref} ${i.shipment.ref} ${i.description} ${i.shipment.carrier?.name ?? ''} ${i.shipment.shipper.name}`.toLowerCase().includes(q.toLowerCase())), [all, q]);
  const sel = all.find((i) => i.id === selId) ?? null;
  const open = all.filter((i) => i.status === 'OPEN' || i.status === 'IN_REVIEW');
  const held = all.filter((i) => i.dispute && i.shipment.payout?.status === 'ON_HOLD').reduce((s, i) => s + Number(i.shipment.payout.amount), 0);
  const age = (d: string) => Math.round((Date.now() - new Date(d).getTime()) / 3_600_000);
  return (
    <Shell area="ops" title="Incidents and disputes" sub="Breakdowns, accidents, delays, damage and missing items. Disputes hold the carrier payout until closed; nothing is deducted automatically.">
      <div className="kpis row-kpi">
        <Kpi l="Open cases" v={rows ? open.length : '—'} i="report" tone={open.length ? 'warn' : undefined} />
        <Kpi l="Urgent" v={rows ? open.filter((i) => i.severity === 'HIGH').length : '—'} i="priority_high" tone="bad" />
        <Kpi l="Without an owner" v={rows ? open.filter((i) => !i.owner).length : '—'} i="person_search" />
        <Kpi l="Payouts on hold" v={rows ? omr(held) : '—'} i="pause_circle" n="until disputes close" />
        <Kpi l="Oldest open" v={rows && open.length ? `${Math.max(...open.map((i) => age(i.createdAt)))} ${t('h')}` : '—'} i="schedule" />
      </div>
      <Toolbar end={<SearchField value={q} onChange={setQ} placeholder="Search by case, shipment, carrier…" />}>
        <FilterChips items={[{ k: 'open', label: 'Open' }, { k: 'disputes', label: 'Disputes' }, { k: 'all', label: 'All' }] as const as any} value={filter} onChange={(k: any) => { setFilter(k); setSelId(null); }} />
      </Toolbar>
      <div className="board">
        <section className="card flush" style={{ minWidth: 0 }}>
          <div className="scroll">
            {!rows ? <div className="empty">{t('Loading…')}</div> : list.length === 0 ? <div className="empty"><Icon n="task_alt" className="ok" /> {t('No cases here.')}</div> : (
              <table>
                <thead><tr><th>{t('Case')}</th><th>{t('Shipment')}</th><th>{t('Problem')}</th><th>{t('Raised by')}</th><th>{t('Owner')}</th><th>{t('Severity')}</th><th>{t('Status')}</th></tr></thead>
                <tbody>{list.map((i) => (
                  <tr key={i.id} className={`click ${i.id === selId ? 'sel' : ''}`} onClick={() => setSelId(i.id)}>
                    <td><span className="two"><span className="idlink">{i.ref}</span><small>{when(i.createdAt)}</small></span></td>
                    <td><span className="two"><span>{i.shipment.ref}</span><small>{city(i.shipment.pickupCity)} {arrow()} {city(i.shipment.dropCity)}</small></span></td>
                    <td className="inc-prob"><span className="two"><span className="inc-ttl">{t(INCIDENT_TYPE[i.type])}{i.dispute ? <span className="badge b-bad" style={{ marginInlineStart: 6 }}>{t('Dispute')}</span> : null}</span><small className="clip">{i.description}</small></span></td>
                    <td>{t(ROLE[i.raisedByRole] ?? i.raisedByRole)}</td>
                    <td>{i.owner?.name ?? <span className="warnline">{t('Unassigned')}</span>}</td>
                    <td><Badge status={i.severity} map={SEVERITY} /></td>
                    <td><Badge status={i.status} map={INCIDENT_STATUS} /></td>
                  </tr>))}</tbody>
              </table>
            )}
          </div>
        </section>
        {sel && <CasePanel key={sel.id + sel.updatedAt} i={sel} staff={staff} onDone={load} />}
      </div>
    </Shell>
  );
}

function CasePanel({ i, staff, onDone }: { i: any; staff: any[]; onDone: () => void }) {
  const { t } = useLang();
  const closed = i.status === 'RESOLVED' || i.status === 'REJECTED';
  const [ownerId, setOwnerId] = useState(i.owner?.id ?? '');
  const [note, setNote] = useState('');
  const [outcome, setOutcome] = useState(i.outcome ?? '');
  const [resolution, setResolution] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const send = async (body: any) => {
    setBusy(true); setErr(null);
    try { await api(`/ops/incidents/${i.id}`, { method: 'POST', body }); setNote(''); setResolution(''); onDone(); } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  const s = i.shipment;
  return (
    <aside className="card dpanel" aria-label={t('Case details')}>
      <div className="dp-head">
        <span className="dp-ic"><Icon n={i.dispute ? 'gavel' : 'report'} /></span>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <h3>{i.ref} · {t(INCIDENT_TYPE[i.type])}</h3>
          <Link className="routec link" href={`/ops/dispatch?id=${s.id}`}><Icon n="location_on" />{s.ref} · {city(s.pickupCity)} {arrow()} {city(s.dropCity)}</Link>
        </div>
        <Badge status={i.status} map={INCIDENT_STATUS} />
      </div>
      <p className="inc-desc">{i.description}</p>
      {i.photoUrls?.length > 0 && <div className="thumbs">{i.photoUrls.map((u: string) => <a key={u} href={fileUrl(u)} target="_blank" rel="noreferrer"><img src={fileUrl(u)} alt={t('Photo')} /></a>)}</div>}
      <KV rows={[
        ['Raised by', `${i.raisedBy?.name ?? '—'} · ${t(ROLE[i.raisedByRole] ?? i.raisedByRole)}`],
        ['Shipper', s.shipper.name],
        ['Carrier', s.carrier ? `${s.carrier.name}${s.driver ? ` · ${s.driver.name}` : ''}${s.vehicle ? ` · ${s.vehicle.plate}` : ''}` : null],
        ['Driver phone', s.driver?.phone ? <a className="link" dir="ltr" href={`tel:${s.driver.phone}`}>{s.driver.phone} <Icon n="call" /></a> : null],
        ['Carrier payout', s.payout ? <span>{omr(s.payout.amount)} <Badge status={s.payout.status} map={PAYOUT} /></span> : null],
        ['Outcome', i.outcome ? t(OUTCOME[i.outcome] ?? i.outcome) : null],
        ['Resolution', i.resolution],
      ]} />
      <ol className="timeline">
        {i.updates.map((u: any) => <li key={u.id} className="done"><i /><div><b>{u.author?.name ?? t('System')}</b><span className="sub">{when(u.at)} · {u.note}</span></div></li>)}
      </ol>
      {!closed ? (<>
        <label className="lbl" htmlFor="own">{t('Owner')}</label>
        <div style={{ display: 'flex', gap: 8 }}>
          <select id="own" value={ownerId} onChange={(e) => setOwnerId(e.target.value)} style={{ flex: 1 }}>
            <option value="">{t('Unassigned')}</option>{staff.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
          <button className="btn" disabled={busy || ownerId === (i.owner?.id ?? '')} onClick={() => send({ ownerId: ownerId || undefined, status: i.status === 'OPEN' ? 'IN_REVIEW' : undefined })}>{t('Save')}</button>
        </div>
        <label className="lbl" htmlFor="note">{t('Add a note')}</label>
        <div style={{ display: 'flex', gap: 8 }}>
          <input id="note" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('Called the driver, replacement truck on the way…')} style={{ flex: 1 }} />
          <button className="btn" disabled={busy || !note.trim()} onClick={() => send({ note, status: i.status === 'OPEN' ? 'IN_REVIEW' : undefined })}>{t('Add')}</button>
        </div>
        <div className="inc-form">
          <b>{t('Close the case')}</b>
          <select value={outcome} onChange={(e) => setOutcome(e.target.value)} aria-label={t('Outcome')}>
            <option value="">{t('Outcome')}…</option>{Object.entries(OUTCOME).map(([k, l]) => <option key={k} value={k}>{t(l)}</option>)}
          </select>
          <textarea rows={2} value={resolution} onChange={(e) => setResolution(e.target.value)} placeholder={t('How it was resolved (shared with the audit log)')} aria-label={t('Resolution')} />
          {i.dispute && <span className="sub">{t('Closing the last dispute releases the carrier payout to Finance. Any refund or deduction is agreed and paid separately.')}</span>}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn primary" disabled={busy || !resolution.trim() || !outcome} onClick={() => send({ status: 'RESOLVED', outcome, resolution })}><Icon n="task_alt" />{t('Resolve')}</button>
            <button className="btn outline2" disabled={busy || !resolution.trim()} onClick={() => send({ status: 'REJECTED', outcome: outcome || 'NO_FAULT', resolution })}>{t('Close, no action')}</button>
          </div>
        </div>
      </>) : <span className="sub">{t('Closed {d}', { d: when(i.resolvedAt) })}</span>}
      {err && <span className="err">{t(err)}</span>}
    </aside>
  );
}
