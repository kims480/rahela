'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import Shell, { Icon, Kpi } from '../../../components/Shell';
import { FilterChips, SearchField, Toolbar } from '../../../components/ui';
import { api } from '../../../lib/api';
import { AttnItem, Attention } from '../../../components/Attention';
import { tr, useLang } from '../../../lib/i18n';

const SEV: Record<string, string> = { high: 'Urgent', medium: 'Today', low: 'This week' };
/** Which team usually owns each kind (filters). */
const AREA: Record<string, string> = {
  QUOTE_NEEDED: 'dispatch', NO_CARRIER: 'dispatch', QUOTE_EXPIRED: 'dispatch', QUOTE_EXPIRING: 'dispatch', UNASSIGNED: 'dispatch', DRIVER_DECLINED: 'dispatch',
  LATE_PICKUP: 'road', NO_GPS: 'road', INCIDENT: 'road', DISPUTE: 'road',
  DOC_EXPIRY: 'compliance', CARRIER_REVIEW: 'compliance', DOC_REVIEW: 'compliance',
  INVOICE_OVERDUE: 'finance', PAYOUT_DUE: 'finance', PAYOUT_HELD: 'finance',
};

export default function NeedsAction() {
  const { t } = useLang();
  const [d, setD] = useState<Attention | null>(null);
  const [sev, setSev] = useState('all');
  const [area, setArea] = useState('all');
  const [q, setQ] = useState('');
  useEffect(() => {
    const load = () => api('/ops/attention').then(setD).catch(() => undefined);
    load(); const i = setInterval(load, 30_000); return () => clearInterval(i);
  }, []);
  const items = d?.items ?? [];
  const list = useMemo(() => items.filter((i) => (sev === 'all' || i.severity === sev) && (area === 'all' || AREA[i.kind] === area)
    && (!q || `${i.title} ${i.detail} ${i.ref ?? ''}`.toLowerCase().includes(q.toLowerCase()))), [items, sev, area, q]);
  const groups = (['high', 'medium', 'low'] as const).map((s) => ({ s, rows: list.filter((i) => i.severity === s) })).filter((g) => g.rows.length);
  const nArea = (a: string) => items.filter((i) => a === 'all' || AREA[i.kind] === a).length;
  return (
    <Shell area="ops" title="Needs action" sub="Everything operations should handle next, most urgent first. Refreshes every 30 seconds.">
      <div className="kpis row-kpi">
        <Kpi l="Urgent" v={d ? d.counts.high : '—'} i="priority_high" tone="bad" n="act within the hour" />
        <Kpi l="Today" v={d ? d.counts.medium : '—'} i="today" tone="warn" n="before end of day" />
        <Kpi l="This week" v={d ? d.counts.low : '—'} i="date_range" tone="info" n="plan ahead" />
        <Kpi l="Open incidents" v={d ? items.filter((i) => i.kind === 'INCIDENT' || i.kind === 'DISPUTE').length : '—'} i="report" n={<Link className="link" href="/ops/incidents">{t('Incident board')}</Link>} />
      </div>
      <Toolbar end={<SearchField value={q} onChange={setQ} placeholder="Search by reference, carrier, driver…" />}>
        <FilterChips items={[{ k: 'all', label: 'All', n: items.length }, { k: 'high', label: 'Urgent', n: d?.counts.high }, { k: 'medium', label: 'Today', n: d?.counts.medium }, { k: 'low', label: 'This week', n: d?.counts.low }]} value={sev} onChange={setSev} />
        <span className="tb-sep" />
        <FilterChips items={[['all', 'All teams'], ['dispatch', 'Dispatch'], ['road', 'On the road'], ['compliance', 'Compliance'], ['finance', 'Finance']].map(([k, l]) => ({ k, label: l, n: nArea(k) }))} value={area} onChange={setArea} />
      </Toolbar>
      {!d ? <div className="card empty">{t('Loading…')}</div>
        : list.length === 0 ? <div className="card empty"><Icon n="task_alt" className="ok" /> {t('Nothing needs action right now.')}</div>
        : groups.map((g) => (
          <section key={g.s} className="card pcard nq">
            <div className="pcard-h"><div><h3><span className={`sevdot sev-${g.s}`} />{t(SEV[g.s])} <span className="sub">({g.rows.length})</span></h3></div></div>
            <div className="nq-list">{g.rows.map((i, k) => <AttnItem key={`${i.kind}-${i.ref ?? ''}-${k}`} i={i} />)}</div>
          </section>
        ))}
      {d && <span className="sub">{tr('Updated {t}', { t: new Date(d.generatedAt).toLocaleTimeString() })}</span>}
    </Shell>
  );
}
