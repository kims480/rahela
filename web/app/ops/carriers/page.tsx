'use client';
import { useEffect, useState } from 'react';
import Shell, { Badge } from '../../../components/Shell';
import { TRUCK, api, fileUrl } from '../../../lib/api';

const V: Record<string, [string, string]> = { PENDING: ['Pending review', 'warn'], APPROVED: ['Approved', 'ok'], REJECTED: ['Rejected', 'muted'], SUSPENDED: ['Suspended', 'purple'] };
const DOC: Record<string, string> = { CR: 'Commercial registration', INSURANCE: 'Insurance', NAQL_CARD: 'Naql operating card', VEHICLE_REG: 'Vehicle registration', DRIVER_LICENSE: 'Driver licence', ID: 'ID' };

export default function Carriers() {
  const [rows, setRows] = useState<any[]>([]);
  const [sel, setSel] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = () => api('/ops/carriers').then((r) => { setRows(r); setSel((s: any) => r.find((x: any) => x.id === s?.id) ?? r[0]); });
  useEffect(() => { load(); }, []);
  const act = async (path: string, status: string) => {
    setErr(null);
    try { await api(path, { method: 'POST', body: { status } }); await load(); } catch (e: any) { setErr(e.message); }
  };
  const days = (d?: string) => (d ? Math.round((new Date(d).getTime() - Date.now()) / 86_400_000) : null);
  return (
    <Shell area="ops" title="Carriers" sub="Verification follows the carrier acceptance checklist: CR, Naql card, insurance, vehicle and driver documents.">
      <div className="row">
        <section className="card grow">
          <div className="scroll"><table>
            <thead><tr><th>Carrier</th><th>City</th><th>Fleet</th><th>Drivers</th><th>Jobs</th><th>Status</th></tr></thead>
            <tbody>{rows.map((c) => (
              <tr key={c.id} className={`click ${sel?.id === c.id ? 'sel' : ''}`} onClick={() => setSel(c)}>
                <td style={{ fontWeight: 700 }}>{c.name}</td><td>{c.city}</td>
                <td>{c.vehicles.length ? c.vehicles.map((v: any) => TRUCK[v.truckType]).join(', ') : '—'}</td>
                <td>{c.users.length}</td><td>{c._count.carrierJobs}</td><td><Badge status={c.status} map={V} /></td>
              </tr>))}</tbody>
          </table></div>
        </section>
        {sel && (
          <section className="card panel">
            <h3 style={{ fontSize: 18 }}>{sel.name}</h3>
            <span className="sub">CR {sel.crNumber ?? 'not provided'} · rating {sel.rating ?? '—'}</span>
            <span className="lbl">Documents</span>
            {sel.documents.map((d: any) => {
              const left = days(d.expiresAt);
              return (
                <div key={d.id} className="opt" style={{ cursor: 'default' }}>
                  <span><b style={{ fontSize: 13 }}>{DOC[d.kind] ?? d.kind}</b>
                    <small>{d.number ? `No. ${d.number} · ` : ''}{d.fileUrl ? <a href={fileUrl(d.fileUrl)} target="_blank">view file · </a> : 'no file yet · '}{d.expiresAt ? `Expires in ${left} days` : 'No expiry'}{left != null && left < 45 && <span className="warnline"> · renew soon</span>}</small></span>
                  {d.status === 'PENDING'
                    ? <span style={{ display: 'flex', gap: 6 }}><button className="btn" onClick={() => act(`/ops/documents/${d.id}/verify`, 'REJECTED')}>Reject</button><button className="btn primary" onClick={() => act(`/ops/documents/${d.id}/verify`, 'APPROVED')}>Approve</button></span>
                    : <Badge status={d.status} map={V} />}
                </div>);
            })}
            <span className="lbl">Fleet</span>
            {sel.vehicles.length === 0 ? <span className="sub">No vehicles registered yet.</span> :
              sel.vehicles.map((v: any) => <span key={v.id} className="sub">{v.plate} · {TRUCK[v.truckType]} · {Number(v.capacityT)} t</span>)}
            {err && <span className="err">{err}</span>}
            {sel.status !== 'APPROVED'
              ? <button className="btn amber" disabled={sel.documents.some((d: any) => d.status !== 'APPROVED')} onClick={() => act(`/ops/carriers/${sel.id}/verify`, 'APPROVED')}>
                  {sel.documents.some((d: any) => d.status !== 'APPROVED') ? 'Approve all documents first' : 'Approve carrier'}</button>
              : <button className="btn" onClick={() => act(`/ops/carriers/${sel.id}/verify`, 'SUSPENDED')}>Suspend carrier</button>}
          </section>
        )}
      </div>
    </Shell>
  );
}
