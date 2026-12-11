'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import RouteMap from '../../components/RouteMap';
import Shell, { Kpi } from '../../components/Shell';
import { api, omr } from '../../lib/api';
import { useLang } from '../../lib/i18n';

export default function CarrierHome() {
  const { t } = useLang();
  const [o, setO] = useState<any>(null);
  const [active, setActive] = useState<any[]>([]);
  useEffect(() => { api('/carrier/overview').then(setO); api('/carrier/jobs?view=active').then(setActive); }, []);
  return (
    <Shell area="carrier" title="Dashboard" sub={o ? `${o.company.name} · ${t('rating')} ${o.company.rating ?? '—'}` : ''}>
      <div className="kpis">
        <Kpi l="Job offers waiting" v={o?.offers ?? '—'} n={o?.offers ? <Link href="/carrier/jobs">{t('Assign drivers')}</Link> : 'No offers right now'} />
        <Kpi l="On the road" v={o?.active ?? '—'} />
        <Kpi l="Delivered jobs" v={o?.delivered ?? '—'} />
        <Kpi l="Pending payout" v={o ? omr(o.pendingPayout) : '—'} n="within 7 days of POD" />
        <Kpi l="Documents" v={o ? (o.documentsMissing ? t('{n} to review', { n: o.documentsMissing }) : t('All approved')) : '—'} n={o?.documentsExpiring ? <span className="warnline">{t('{n} expiring within 45 days', { n: o.documentsExpiring })}</span> : <Link href="/carrier/documents">{t('Manage')}</Link>} />
      </div>
      <section className="card panel" style={{ flex: 'unset' }}>
        <b>{t('Trucks on the road')}</b>
        {active.length === 0 ? <span className="sub">{t('No active jobs.')}</span> : <RouteMap shipments={active} />}
      </section>
    </Shell>
  );
}
