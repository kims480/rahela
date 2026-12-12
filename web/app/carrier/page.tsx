'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import RouteMap from '../../components/RouteMap';
import Shell, { Kpi } from '../../components/Shell';
import { Hero, Panel, greeting } from '../../components/ui';
import { api, omr } from '../../lib/api';
import { useLang } from '../../lib/i18n';

export default function CarrierHome() {
  const { t } = useLang();
  const [o, setO] = useState<any>(null);
  const [active, setActive] = useState<any[]>([]);
  useEffect(() => { api('/carrier/overview').then(setO); api('/carrier/jobs?view=active').then(setActive); }, []);
  return (
    <Shell area="carrier" title="Overview" sub={o ? `${o.company.name} · ${t('rating')} ${o.company.rating ?? '—'}` : undefined}>
      {(me: any) => (<>
        <Hero title={`${t(greeting())}, ${String(me.name ?? '').split(' ')[0]}`}
          text={o ? t('{a} job offers are waiting and {b} trucks are on the road.', { a: o.offers, b: o.active }) : undefined}
          actions={[
            { icon: 'person_check', label: 'Assign drivers', href: '/carrier/jobs' },
            { icon: 'airport_shuttle', label: 'Add truck', href: '/carrier/fleet' },
            { icon: 'upload_file', label: 'Upload Document', href: '/carrier/documents' },
            { icon: 'payments', label: 'Payouts', href: '/carrier/payouts' },
          ]} />
        <div className="kpis">
          <Kpi l="Job offers waiting" v={o?.offers ?? '—'} i="hourglass_top" tone={o?.offers ? 'warn' : undefined} n={o?.offers ? <Link href="/carrier/jobs">{t('Assign drivers')}</Link> : 'No offers right now'} />
          <Kpi l="On the road" v={o?.active ?? '—'} i="route" />
          <Kpi l="Delivered jobs" v={o?.delivered ?? '—'} i="local_shipping" />
          <Kpi l="Pending payout" v={o ? omr(o.pendingPayout) : '—'} n="within 7 days of POD" i="payments" />
          <Kpi l="Documents" v={o ? (o.documentsMissing ? t('{n} to review', { n: o.documentsMissing }) : t('All approved')) : '—'} i="description" n={o?.documentsExpiring ? <span className="warnline">{t('{n} expiring within 45 days', { n: o.documentsExpiring })}</span> : <Link href="/carrier/documents">{t('Manage')}</Link>} />
        </div>
        <Panel title="Trucks on the road" tools={<span className="live-pill"><i />{t('Live shipments')}</span>}>
          {active.length === 0 ? <span className="sub">{t('No active jobs.')}</span> : <RouteMap shipments={active} />}
        </Panel>
      </>)}
    </Shell>
  );
}
