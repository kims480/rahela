'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import RouteMap from '../../components/RouteMap';
import ShipmentCard from '../../components/ShipmentCard';
import Shell, { Kpi } from '../../components/Shell';
import { api, omr } from '../../lib/api';
import { useLang } from '../../lib/i18n';

export default function ShipperDashboard() {
  const { t } = useLang();
  const [list, setList] = useState<any[] | null>(null);
  const [sum, setSum] = useState<any>(null);
  useEffect(() => { api('/shipments').then(setList); api('/shipments/summary').then(setSum); }, []);
  const open = (list ?? []).filter((s) => !['DELIVERED', 'CANCELLED'].includes(s.status));
  const needs = open.filter((s) => s.status === 'QUOTED');
  return (
    <Shell area="app" title={t('Dashboard')} sub="Your freight at a glance" actions={<Link href="/app/new" className="btn amber" style={{ height: 40 }}>{t('Request a truck')}</Link>}>
      {(me: any) => (<>
        <div className="kpis">
          <Kpi l="Loads this month" v={sum?.loadsThisMonth ?? '—'} />
          <Kpi l="Delivered this month" v={sum?.deliveredThisMonth ?? '—'} />
          <Kpi l="Spend this month" v={sum ? omr(sum.spendThisMonth) : '—'} n="incl. VAT" />
          <Kpi l="Open shipments" v={open.length} n={needs.length ? t('{n} quote(s) waiting for you', { n: needs.length }) : 'Nothing waiting for you'} />
        </div>
        {needs.length > 0 && <div className="banner">{t('You have {n} quote(s) ready.', { n: needs.length })} <Link href={`/app/shipments/${needs[0].id}`} style={{ fontWeight: 700 }}>{t('Review {ref}', { ref: needs[0].ref })}</Link></div>}
        <div className="row">
          <section className="grow" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h3 style={{ fontSize: 16 }}>{t('Active shipments')}</h3>
            {list && open.length === 0 && <div className="card empty">{t('No active shipments.')} <Link href="/app/new">{t('Request a truck')}</Link></div>}
            <div className="cards">{open.map((s) => <ShipmentCard key={s.id} s={s} />)}</div>
          </section>
          <section className="card panel">
            <b>{t('Live map')}</b>
            <RouteMap shipments={open.filter((s) => !['REQUESTED', 'QUOTED'].includes(s.status))} height={300} />
            <span className="sub">{me.company?.name} · {t('trucks report their position while on a job.')}</span>
          </section>
        </div>
      </>)}
    </Shell>
  );
}
