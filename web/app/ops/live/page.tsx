'use client';
import { useEffect, useState } from 'react';
import RouteMap from '../../../components/RouteMap';
import Shell, { Badge } from '../../../components/Shell';
import { STATUS, TRUCK, api, when } from '../../../lib/api';

const LABEL: Record<string, string> = { REQUESTED: 'Requested', QUOTED: 'Quoted', BOOKED: 'Booked', ASSIGNED: 'Truck confirmed', AT_PICKUP: 'Arrived at pickup',
  LOADED: 'Loaded', IN_TRANSIT: 'Departed', AT_DROPOFF: 'Arrived at drop-off', DELIVERED: 'Delivered', CANCELLED: 'Cancelled' };

export default function Live() {
  const [rows, setRows] = useState<any[]>([]);
  const [sel, setSel] = useState<any>(null);
  const load = () => api('/ops/shipments?view=live').then((r) => { setRows(r); setSel((s: any) => r.find((x: any) => x.id === s?.id) ?? r[0] ?? null); });
  useEffect(() => { load(); const t = setInterval(load, 20_000); return () => clearInterval(t); }, []);
  const late = (s: any) => {
    const q = s.quotes.find((x: any) => x.status === 'ACCEPTED');
    return q && s.status === 'ASSIGNED' && new Date(q.arrivalTo) < new Date();
  };
  return (
    <Shell area="ops" title="Live shipments" sub={`${rows.length} trucks on the road · refreshes every 20 s`}>
      {rows.length > 0 && <RouteMap shipments={rows} height={340} />}
      <div className="row">
        <section className="card grow">
          <div className="scroll">
            {rows.length === 0 ? <div className="empty">No active shipments.</div> : (
              <table>
                <thead><tr><th>Ref</th><th>Route</th><th>Carrier · driver</th><th>Truck</th><th>Pickup</th><th>Status</th></tr></thead>
                <tbody>{rows.map((s) => (
                  <tr key={s.id} className={`click ${sel?.id === s.id ? 'sel' : ''}`} onClick={() => setSel(s)}>
                    <td style={{ fontWeight: 700 }}>{s.ref}</td>
                    <td>{s.pickupCity} → {s.dropCity}</td>
                    <td>{s.carrier?.name} · {s.driver?.name}</td>
                    <td>{s.vehicle?.plate} · {TRUCK[s.truckType]}</td>
                    <td>{when(s.pickupAt)}</td>
                    <td><Badge status={s.status} map={STATUS} />{late(s) && <span className="badge b-warn" style={{ marginLeft: 6 }}>Late</span>}</td>
                  </tr>))}</tbody>
              </table>)}
          </div>
        </section>
        {sel && (
          <section className="card panel">
            <span className="sub">{sel.ref} · {sel.shipper.name}</span>
            <h3 style={{ fontSize: 18 }}>{sel.pickupCity} → {sel.dropCity}</h3>
            <span className="sub">Driver {sel.driver?.name} · {sel.driver?.phone}</span>
            <span className="sub">Last position: {sel.lastLocationAt ? when(sel.lastLocationAt) : 'not reported yet'}</span>
            <div className="tl">
              {sel.events.map((e: any) => (
                <div key={e.id}><i /><span><b>{LABEL[e.status]}</b><br /><span className="sub">{when(e.at)}{e.note ? ` · ${e.note}` : ''}{e.photoUrls?.length ? ` · ${e.photoUrls.length} photo(s)` : ''}</span></span></div>
              ))}
            </div>
          </section>
        )}
      </div>
    </Shell>
  );
}
