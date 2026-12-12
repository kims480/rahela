'use client';
import { useEffect, useState } from 'react';
import Shell, { Badge, Icon, Kpi } from '../../../components/Shell';
import { FilterChips, KV, SearchField, Tabs, Toolbar } from '../../../components/ui';
import { TRUCK, api, city, fileUrl } from '../../../lib/api';
import { useLang } from '../../../lib/i18n';

const V: Record<string, [string, string]> = { PENDING: ['Pending review', 'warn'], APPROVED: ['Approved', 'ok'], REJECTED: ['Rejected', 'muted'], SUSPENDED: ['Suspended', 'purple'] };
const DOC: Record<string, string> = { CR: 'Commercial registration', INSURANCE: 'Insurance', NAQL_CARD: 'Naql operating card', VEHICLE_REG: 'Vehicle registration', OPERATING_CARD: 'Vehicle operating card', DRIVER_LICENSE: 'Driver licence', ID: 'ID' };

export default function Carriers() {
  const { t } = useLang();
  const [rows, setRows] = useState<any[]>([]);
  const [sel, setSel] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  const [f, setF] = useState('all');
  const [q, setQ] = useState('');
  const [tab, setTab] = useState<'docs' | 'fleet' | 'drivers'>('docs');
  const load = () => api('/ops/carriers').then((r) => {
    setRows(r);
    setSel((s: any) => r.find((x: any) => x.id === (s?.id ?? new URLSearchParams(location.search).get('id'))) ?? r.find((x: any) => x.status === 'PENDING') ?? r[0]);
  });
  useEffect(() => { load(); }, []);
  const act = async (path: string, status: string) => {
    setErr(null);
    try { await api(path, { method: 'POST', body: { status } }); await load(); } catch (e: any) { setErr(e.message); }
  };
  const days = (d?: string) => (d ? Math.round((new Date(d).getTime() - Date.now()) / 86_400_000) : null);
  return (
    <Shell area="ops" title="Carriers" sub="Verification follows the carrier acceptance checklist: CR, Naql card, insurance, vehicle and driver documents.">
      <div className="kpis row-kpi">
        <Kpi l="Carriers" v={rows.length} i="local_shipping" />
        <Kpi l="Approved" v={rows.filter((c) => c.status === 'APPROVED').length} i="verified" />
        <Kpi l="Pending review" v={rows.filter((c) => c.status === 'PENDING').length} i="pending_actions" tone="warn" />
        <Kpi l="Trucks" v={rows.reduce((n, c) => n + c.vehicles.length, 0)} i="airport_shuttle" />
        <Kpi l="Documents expiring" v={rows.reduce((n, c) => n + c.documents.filter((d: any) => { const x = days(d.expiresAt); return x != null && x < 45; }).length, 0)} i="event_busy" tone="info" n="within 45 days" />
      </div>
      <Toolbar end={<SearchField value={q} onChange={setQ} placeholder="Search carrier or city…" />}>
        <FilterChips items={[{ k: 'all', label: 'All', n: rows.length }, ...Object.entries(V).map(([k, [l]]) => ({ k, label: l, n: rows.filter((c) => c.status === k).length })).filter((x) => x.n > 0)]} value={f} onChange={setF} />
      </Toolbar>
      <div className="board">
        <section className="card flush" style={{ minWidth: 0 }}>
          <div className="scroll"><table>
            <thead><tr><th>{t('Carrier')}</th><th>{t('City')}</th><th>{t('Fleet')}</th><th>{t('Drivers')}</th><th>{t('Jobs')}</th><th>{t('Rating')}</th><th>{t('Status')}</th></tr></thead>
            <tbody>{rows.filter((c) => (f === 'all' || c.status === f) && (!q || `${c.name} ${c.city} ${t(c.city ?? '')}`.toLowerCase().includes(q.toLowerCase()))).map((c) => (
              <tr key={c.id} className={`click ${sel?.id === c.id ? 'sel' : ''}`} onClick={() => setSel(c)}>
                <td><span className="two"><b>{c.name}</b><small>{t('CR')} {c.crNumber ?? '—'}</small></span></td><td><span className="routec"><Icon n="location_on" />{city(c.city)}</span></td>
                <td><span className="two"><span>{t('{n} trucks', { n: c.vehicles.length })}</span><small>{[...new Set(c.vehicles.map((v: any) => t(TRUCK[v.truckType])))].join(' · ') || '—'}</small></span></td>
                <td>{c.users.length}</td><td>{c._count.carrierJobs}</td><td>{c.rating ? <span className="routec"><Icon n="star" fill />{c.rating}</span> : '—'}</td><td><Badge status={c.status} map={V} /></td>
              </tr>))}</tbody>
          </table></div>
        </section>
        {sel && (
          <aside className="card dpanel">
            <div className="dp-head">
              <span className="dp-ic"><Icon n="local_shipping" /></span>
              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                <h3>{sel.name}</h3>
                <span className="routec"><Icon n="location_on" />{city(sel.city)}</span>
              </div>
              <Badge status={sel.status} map={V} />
            </div>
            <KV rows={[['CR', sel.crNumber ?? t('not provided')], ['Rating', sel.rating ?? '—'], ['Jobs', sel._count.carrierJobs]]} />
            <Tabs items={[['docs', 'Documents'], ['fleet', 'Fleet'], ['drivers', 'Drivers']]} value={tab} onChange={setTab} />
            {tab === 'docs' && sel.documents.map((d: any) => {
              const left = days(d.expiresAt);
              return (
                <div key={d.id} className="opt" style={{ cursor: 'default' }}>
                  <span><b style={{ fontSize: 13 }}>{t(DOC[d.kind] ?? d.kind)}</b>
                    <small>{d.number ? `${t('No.')} ${d.number} · ` : ''}{d.fileUrl ? <a href={fileUrl(d.fileUrl)} target="_blank">{t('view file')} · </a> : `${t('no file yet')} · `}{d.expiresAt ? t('Expires in {n} days', { n: left ?? 0 }) : t('No expiry')}{left != null && left < 45 && <span className="warnline"> · {t('renew soon')}</span>}</small></span>
                  {d.status === 'PENDING'
                    ? <span style={{ display: 'flex', gap: 6 }}><button className="btn" onClick={() => act(`/ops/documents/${d.id}/verify`, 'REJECTED')}>{t('Reject')}</button><button className="btn primary" onClick={() => act(`/ops/documents/${d.id}/verify`, 'APPROVED')}>{t('Approve')}</button></span>
                    : <Badge status={d.status} map={V} />}
                </div>);
            })}
            {tab === 'docs' && sel.documents.length === 0 && <span className="sub">{t('No documents uploaded yet.')}</span>}
            {tab === 'fleet' && (sel.vehicles.length === 0 ? <span className="sub">{t('No vehicles registered yet.')}</span> :
              sel.vehicles.map((v: any) => <div key={v.id} className="opt" style={{ cursor: 'default' }}><span><b style={{ fontSize: 13 }}>{v.plate}</b><small>{t(TRUCK[v.truckType])} · {Number(v.capacityT)} {t('t')}</small></span>{v.active ? <span className="badge b-ok">{t('Active')}</span> : <span className="badge b-muted">{t('Inactive')}</span>}</div>))}
            {tab === 'drivers' && (sel.users.length === 0 ? <span className="sub">{t('No drivers yet.')}</span> :
              sel.users.map((u: any) => <div key={u.id} className="opt" style={{ cursor: 'default' }}><span><b style={{ fontSize: 13 }}>{u.name}</b><small dir="ltr" style={{ textAlign: 'start' }}>{u.phone}</small></span><a className="btn icon" href={`tel:${u.phone}`} aria-label={t('Call')}><Icon n="call" /></a></div>))}
            {err && <span className="err">{t(err)}</span>}
            <div className="dp-actions">
              {sel.status !== 'APPROVED'
                ? <button className="btn primary" disabled={sel.documents.some((d: any) => d.status !== 'APPROVED')} onClick={() => act(`/ops/carriers/${sel.id}/verify`, 'APPROVED')}>
                    <Icon n="verified" />{t(sel.documents.some((d: any) => d.status !== 'APPROVED') ? 'Approve all documents first' : 'Approve carrier')}</button>
                : <button className="btn outline2" onClick={() => act(`/ops/carriers/${sel.id}/verify`, 'SUSPENDED')}><Icon n="block" />{t('Suspend carrier')}</button>}
            </div>
          </aside>
        )}
      </div>
    </Shell>
  );
}
