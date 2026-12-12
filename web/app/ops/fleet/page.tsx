'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import Shell, { Badge, Icon, Kpi } from '../../../components/Shell';
import { FilterChips, SearchField, Toolbar } from '../../../components/ui';
import { TRUCK, api, city, route } from '../../../lib/api';
import { useLang } from '../../../lib/i18n';

const V: Record<string, [string, string]> = { PENDING: ['Pending review', 'warn'], APPROVED: ['Approved', 'ok'], REJECTED: ['Rejected', 'bad'], SUSPENDED: ['Suspended', 'purple'], NONE: ['Not uploaded', 'muted'] };
const ICON: Record<string, string> = { DYNA: 'local_shipping', CAR_CARRIER: 'car_rental', PICKUP: 'airport_shuttle' };

/** Every truck on the platform, across carriers: type, capacity, registration, and the job it is on now. */
export default function Fleet() {
  const { t } = useLang();
  const [carriers, setCarriers] = useState<any[] | null>(null);
  const [live, setLive] = useState<any[]>([]);
  const [type, setType] = useState('all');
  const [q, setQ] = useState('');
  useEffect(() => {
    api('/ops/carriers').then(setCarriers).catch(() => setCarriers([]));
    api('/ops/shipments?view=live').then(setLive).catch(() => undefined);
  }, []);
  const trucks = useMemo(() => (carriers ?? []).flatMap((c) => c.vehicles.map((v: any) => {
    const reg = c.documents.find((d: any) => d.vehicleId === v.id && d.kind === 'VEHICLE_REG');
    return { ...v, carrier: c, reg: reg?.status ?? 'NONE', job: live.find((s) => s.vehicle?.id === v.id) };
  })), [carriers, live]);
  const list = trucks.filter((v) => (type === 'all' || v.truckType === type) && (!q || `${v.plate} ${v.carrier.name}`.toLowerCase().includes(q.toLowerCase())));
  const types = Object.keys(TRUCK);
  return (
    <Shell area="ops" title="Fleet" sub="Every truck from approved and pending carriers, with its registration and current job.">
      <div className="kpis row-kpi">
        <Kpi l="Trucks" v={carriers ? trucks.length : '—'} i="airport_shuttle" />
        <Kpi l="Active" v={carriers ? trucks.filter((v) => v.active).length : '—'} i="check_circle" />
        <Kpi l="On a job now" v={carriers ? trucks.filter((v) => v.job).length : '—'} i="route" tone="info" />
        <Kpi l="Total capacity" v={carriers ? `${trucks.reduce((s, v) => s + Number(v.capacityT), 0).toFixed(0)} ${t('t')}` : '—'} i="weight" />
        <Kpi l="Registration to review" v={carriers ? trucks.filter((v) => v.reg !== 'APPROVED').length : '—'} i="description" tone="warn" />
      </div>
      <Toolbar end={<SearchField value={q} onChange={setQ} placeholder="Search plate or carrier…" />}>
        <FilterChips items={[{ k: 'all', label: 'All', n: trucks.length }, ...types.map((k) => ({ k, label: TRUCK[k], n: trucks.filter((v) => v.truckType === k).length }))]} value={type} onChange={setType} />
      </Toolbar>
      <section className="card flush">
        <div className="scroll">
          {carriers && list.length === 0 ? <div className="empty">{t('No vehicles registered yet.')}</div> : (
            <table>
              <thead><tr><th>{t('Plate')}</th><th>{t('Type')}</th><th>{t('Capacity')}</th><th>{t('Carrier')}</th><th>{t('Registration')}</th><th>{t('Now')}</th><th>{t('Status')}</th></tr></thead>
              <tbody>{list.map((v) => (
                <tr key={v.id}>
                  <td><span className="routec" style={{ fontWeight: 700 }}><Icon n={ICON[v.truckType] ?? 'local_shipping'} />{v.plate}</span></td>
                  <td>{t(TRUCK[v.truckType])}</td>
                  <td>{Number(v.capacityT)} {t('t')}</td>
                  <td><span className="two"><span>{v.carrier.name}</span><small>{city(v.carrier.city)}</small></span></td>
                  <td><Badge status={v.reg} map={V} /></td>
                  <td>{v.job ? <Link className="idlink" href={`/ops/dispatch?id=${v.job.id}`}>{v.job.ref} · {route(v.job.pickupCity, v.job.dropCity)}</Link> : <span className="sub">{t('Available')}</span>}</td>
                  <td>{v.active ? <span className="badge b-ok">{t('Active')}</span> : <span className="badge b-muted">{t('Inactive')}</span>}</td>
                </tr>))}</tbody>
            </table>
          )}
          {!carriers && <div className="empty">{t('Loading…')}</div>}
        </div>
      </section>
    </Shell>
  );
}
