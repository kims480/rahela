'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import RouteMap from '../../components/RouteMap';
import ShipmentCard from '../../components/ShipmentCard';
import Shell, { Kpi } from '../../components/Shell';
import { Hero, Panel, greeting } from '../../components/ui';
import { api, omr } from '../../lib/api';
import { useLang } from '../../lib/i18n';

export default function ShipperDashboard() {
  const { t } = useLang();
  const [list, setList] = useState<any[] | null>(null);
  const [sum, setSum] = useState<any>(null);
  useEffect(() => { api('/shipments').then(setList); api('/shipments/summary').then(setSum); }, []);
  const open = (list ?? []).filter((s) => !['DELIVERED', 'CANCELLED', 'EXPIRED'].includes(s.status));
  const needs = open.filter((s) => s.status === 'QUOTED');
  return (
    <Shell area="app" title="Overview">
      {(me: any) => (<>
        <Hero title={`${t(greeting())}, ${String(me.name ?? '').split(' ')[0]}`}
          text={t('{a} shipments are open and {b} quotes are waiting for you.', { a: open.length, b: needs.length })}
          actions={[
            { icon: 'add_road', label: 'Request a truck', href: '/app/new' },
            { icon: 'local_shipping', label: 'Shipments', href: '/app/shipments' },
            { icon: 'receipt_long', label: 'Invoices', href: '/app/invoices' },
            { icon: 'menu_book', label: 'Guide', href: '/app/guide' },
          ]} />
        <div className="kpis">
          <Kpi l="Loads this month" v={sum?.loadsThisMonth ?? '—'} i="inventory_2" />
          <Kpi l="Delivered this month" v={sum?.deliveredThisMonth ?? '—'} i="local_shipping" />
          <Kpi l="Spend this month" v={sum ? omr(sum.spendThisMonth) : '—'} n="incl. VAT" i="account_balance_wallet" />
          <Kpi l="Open shipments" v={open.length} i="route" n={needs.length ? t('{n} quote(s) waiting for you', { n: needs.length }) : 'Nothing waiting for you'} />
        </div>
        {needs.length > 0 && <div className="banner">{t('You have {n} quote(s) ready.', { n: needs.length })} <Link href={`/app/shipments/${needs[0].id}`} style={{ fontWeight: 700 }}>{t('Review {ref}', { ref: needs[0].ref })}</Link></div>}
        <div className="row">
          <section className="grow" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h3 className="sec-t">{t('Active shipments')}</h3>
            {list && open.length === 0 && <div className="card empty">{t('No active shipments.')} <Link href="/app/new">{t('Request a truck')}</Link></div>}
            <div className="cards">{open.map((s) => <ShipmentCard key={s.id} s={s} />)}</div>
          </section>
          <Panel title="Live map" note={`${me.company?.name ?? ''} · ${t('trucks report their position while on a job.')}`} className="panel" tools={<span className="live-pill"><i />{t('Live shipments')}</span>}>
            <RouteMap shipments={open.filter((s) => !['REQUESTED', 'QUOTED'].includes(s.status))} height={300} />
          </Panel>
        </div>
      </>)}
    </Shell>
  );
}
