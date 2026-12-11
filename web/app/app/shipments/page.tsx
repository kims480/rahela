'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import Shell, { Badge } from '../../../components/Shell';
import { CARGO, STATUS, TRUCK, api, city, when, route } from '../../../lib/api';
import { useLang } from '../../../lib/i18n';

const FILTERS: [string, (s: any) => boolean][] = [
  ['All', () => true],
  ['Open', (s) => !['DELIVERED', 'CANCELLED'].includes(s.status)],
  ['Delivered', (s) => s.status === 'DELIVERED'],
  ['Cancelled', (s) => s.status === 'CANCELLED'],
];

export default function Shipments() {
  const { t } = useLang();
  const [list, setList] = useState<any[]>([]);
  const [f, setF] = useState(0);
  const [q, setQ] = useState('');
  useEffect(() => { api('/shipments').then(setList); }, []);
  const rows = list.filter(FILTERS[f][1]).filter((s) => !q || `${s.ref} ${s.pickupCity} ${s.dropCity} ${t(s.pickupCity)} ${t(s.dropCity)}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <Shell area="app" title="Shipments" actions={<Link href="/app/new" className="btn amber" style={{ height: 40 }}>{t('Request a truck')}</Link>}>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <div className="chips">{FILTERS.map(([l], i) => <button key={l} className={`chip ${f === i ? 'on' : ''}`} onClick={() => setF(i)}>{t(l)}</button>)}</div>
        <input aria-label={t('Search shipments')} placeholder={t('Search ref or city')} value={q} onChange={(e) => setQ(e.target.value)} style={{ maxWidth: 260 }} />
      </div>
      <section className="card"><div className="scroll">
        {rows.length === 0 ? <div className="empty">{t('No shipments.')}</div> : (
          <table>
            <thead><tr><th>{t('Ref')}</th><th>{t('Route')}</th><th>{t('Cargo / truck')}</th><th>{t('Pickup')}</th><th>{t('Carrier')}</th><th>{t('Status')}</th></tr></thead>
            <tbody>{rows.map((s) => (
              <tr key={s.id}><td><Link href={`/app/shipments/${s.id}`} style={{ fontWeight: 700 }}>{s.ref}</Link></td><td>{route(s.pickupCity, s.dropCity)}</td>
                <td className="sub">{t(CARGO[s.cargoType])} {Number(s.weightT)} {t('t')} · {t(TRUCK[s.truckType])}</td><td>{when(s.pickupAt)}</td><td>{s.carrier?.name ?? '—'}</td><td><Badge status={s.status} map={{ ...STATUS, QUOTED: ['Quote ready', 'warn'], REQUESTED: ['Waiting for quote', 'muted'] }} /></td></tr>))}</tbody>
          </table>)}
      </div></section>
    </Shell>
  );
}
