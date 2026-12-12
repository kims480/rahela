'use client';
import Link from 'next/link';
import { Badge } from './Shell';
import { CARGO, STATUS, TRUCK, city, when, route } from '../lib/api';
import { useLang } from '../lib/i18n';

const ORDER = ['REQUESTED', 'QUOTED', 'BOOKED', 'ASSIGNED', 'EN_ROUTE', 'AT_PICKUP', 'LOADED', 'IN_TRANSIT', 'AT_DROPOFF', 'DELIVERED'];
const progress = (s: string) => Math.max(0, (ORDER.indexOf(s === 'DISPUTED' ? 'DELIVERED' : s) + 1) / ORDER.length);

export default function ShipmentCard({ s }: { s: any }) {
  const { t } = useLang();
  return (
    <Link href={`/app/shipments/${s.id}`} className="card scard">
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><span className="sub">{s.ref} · {t(CARGO[s.cargoType])} {Number(s.weightT)} {t('t')}</span><Badge status={s.status} map={{ ...STATUS, QUOTED: ['Quote ready', 'warn'], REQUESTED: ['Waiting for quote', 'muted'] }} /></div>
      <b className="display" style={{ fontSize: 18 }}>{route(s.pickupCity, s.dropCity)}</b>
      <div className="bar"><span style={{ width: `${progress(s.status) * 100}%` }} /></div>
      <div style={{ display: 'flex', justifyContent: 'space-between' }} className="sub"><span>{t(TRUCK[s.truckType])}{s.driver ? ` · ${s.driver.name}` : ''}</span><span>{when(s.pickupAt)}</span></div>
    </Link>
  );
}

