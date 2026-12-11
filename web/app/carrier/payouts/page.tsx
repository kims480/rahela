'use client';
import { useEffect, useState } from 'react';
import Shell, { Badge, Kpi } from '../../../components/Shell';
import { api, city, omr, when, route } from '../../../lib/api';
import { useLang } from '../../../lib/i18n';

const PAY: Record<string, [string, string]> = { SCHEDULED: ['Scheduled', 'info'], PAID: ['Paid', 'ok'], ON_HOLD: ['On hold', 'warn'] };

export default function Payouts() {
  const { t } = useLang();
  const [rows, setRows] = useState<any[]>([]);
  useEffect(() => { api('/carrier/payouts').then(setRows); }, []);
  const sum = (st: string) => rows.filter((p) => p.status === st).reduce((t, p) => t + Number(p.amount), 0);
  return (
    <Shell area="carrier" title="Payouts" sub="Paid within 7 days of a signed proof of delivery.">
      <div className="kpis"><Kpi l="Scheduled" v={omr(sum('SCHEDULED'))} /><Kpi l="Paid to date" v={omr(sum('PAID'))} /></div>
      <section className="card"><div className="scroll">
        {rows.length === 0 ? <div className="empty">{t('No payouts yet.')}</div> : (
          <table><thead><tr><th>{t('Shipment')}</th><th>{t('Route')}</th><th>{t('Amount')}</th><th>{t('Scheduled')}</th><th>{t('Paid')}</th><th>{t('Status')}</th></tr></thead>
            <tbody>{rows.map((p) => <tr key={p.id}><td style={{ fontWeight: 700 }}>{p.shipment.ref}</td><td>{route(p.shipment.pickupCity, p.shipment.dropCity)}</td><td>{omr(p.amount)}</td><td>{when(p.scheduledOn)}</td><td>{p.paidAt ? when(p.paidAt) : '—'}</td><td><Badge status={p.status} map={PAY} /></td></tr>)}</tbody></table>)}
      </div></section>
    </Shell>
  );
}
