'use client';
import Link from 'next/link';
import { Badge } from './Shell';
import { CARGO, STATUS, TRUCK, when } from '../lib/api';

const ORDER = ['REQUESTED', 'QUOTED', 'BOOKED', 'ASSIGNED', 'AT_PICKUP', 'LOADED', 'IN_TRANSIT', 'AT_DROPOFF', 'DELIVERED'];
const progress = (s: string) => Math.max(0, (ORDER.indexOf(s) + 1) / ORDER.length);

export default function ShipmentCard({ s }: { s: any }) {
  return (
    <Link href={`/app/shipments/${s.id}`} className="card scard">
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><span className="sub">{s.ref} · {CARGO[s.cargoType]} {Number(s.weightT)} t</span><Badge status={s.status} map={{ ...STATUS, QUOTED: ['Quote ready', 'warn'], REQUESTED: ['Waiting for quote', 'muted'] }} /></div>
      <b className="display" style={{ fontSize: 18 }}>{s.pickupCity} → {s.dropCity}</b>
      <div className="bar"><span style={{ width: `${progress(s.status) * 100}%` }} /></div>
      <div style={{ display: 'flex', justifyContent: 'space-between' }} className="sub"><span>{TRUCK[s.truckType]}{s.driver ? ` · ${s.driver.name}` : ''}</span><span>{when(s.pickupAt)}</span></div>
    </Link>
  );
}

