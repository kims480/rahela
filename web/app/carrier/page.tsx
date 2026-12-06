'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import RouteMap from '../../components/RouteMap';
import Shell, { Kpi } from '../../components/Shell';
import { api, omr } from '../../lib/api';

export default function CarrierHome() {
  const [o, setO] = useState<any>(null);
  const [active, setActive] = useState<any[]>([]);
  useEffect(() => { api('/carrier/overview').then(setO); api('/carrier/jobs?view=active').then(setActive); }, []);
  return (
    <Shell area="carrier" title="Dashboard" sub={o ? `${o.company.name} · rating ${o.company.rating ?? '—'}` : ''}>
      <div className="kpis">
        <Kpi l="Job offers waiting" v={o?.offers ?? '—'} n={o?.offers ? <Link href="/carrier/jobs">Assign drivers</Link> : 'No offers right now'} />
        <Kpi l="On the road" v={o?.active ?? '—'} />
        <Kpi l="Delivered jobs" v={o?.delivered ?? '—'} />
        <Kpi l="Pending payout" v={o ? omr(o.pendingPayout) : '—'} n="within 7 days of POD" />
        <Kpi l="Documents" v={o ? (o.documentsMissing ? `${o.documentsMissing} to review` : 'All approved') : '—'} n={o?.documentsExpiring ? <span className="warnline">{o.documentsExpiring} expiring within 45 days</span> : <Link href="/carrier/documents">Manage</Link>} />
      </div>
      <section className="card panel" style={{ flex: 'unset' }}>
        <b>Trucks on the road</b>
        {active.length === 0 ? <span className="sub">No active jobs.</span> : <RouteMap shipments={active} />}
      </section>
    </Shell>
  );
}
