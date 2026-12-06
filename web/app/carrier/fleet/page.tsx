'use client';
import { useEffect, useState } from 'react';
import Shell, { Badge } from '../../../components/Shell';
import { TRUCK, api } from '../../../lib/api';

const V: Record<string, [string, string]> = { PENDING: ['Pending review', 'warn'], APPROVED: ['Approved', 'ok'], REJECTED: ['Rejected', 'muted'] };

export default function Fleet() {
  const [rows, setRows] = useState<any[]>([]);
  const [f, setF] = useState({ truckType: 'FLATBED_12M', plate: '', capacityT: '25' });
  const [err, setErr] = useState<string | null>(null);
  const load = () => api('/carrier/vehicles').then(setRows);
  useEffect(() => { load(); }, []);
  const add = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(null);
    try { await api('/carrier/vehicles', { method: 'POST', body: { ...f, capacityT: Number(f.capacityT) } }); setF({ ...f, plate: '' }); load(); } catch (e: any) { setErr(e.message); }
  };
  return (
    <Shell area="carrier" title="Fleet" sub="Each truck needs an approved registration document before it can take jobs.">
      <div className="row">
        <section className="card grow"><div className="scroll"><table>
          <thead><tr><th>Plate</th><th>Type</th><th>Capacity</th><th>Registration</th><th>Status</th><th /></tr></thead>
          <tbody>{rows.map((v) => {
            const reg = v.documents.find((d: any) => d.kind === 'VEHICLE_REG');
            return (<tr key={v.id}><td style={{ fontWeight: 700 }}>{v.plate}</td><td>{TRUCK[v.truckType]}</td><td>{Number(v.capacityT)} t</td>
              <td>{reg ? <Badge status={reg.status} map={V} /> : <span className="sub">Not uploaded</span>}</td>
              <td>{v.active ? <span className="badge b-ok">Active</span> : <span className="badge b-muted">Inactive</span>}</td>
              <td><button className="btn" onClick={() => api(`/carrier/vehicles/${v.id}`, { method: 'PATCH', body: { active: !v.active } }).then(load)}>{v.active ? 'Deactivate' : 'Activate'}</button></td></tr>);
          })}</tbody>
        </table></div></section>
        <form className="card panel" onSubmit={add}>
          <b>Add a truck</b>
          <div className="field"><label className="lbl" htmlFor="tt">Type</label><select id="tt" value={f.truckType} onChange={(e) => setF({ ...f, truckType: e.target.value })}>{Object.entries(TRUCK).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
          <div className="field"><label className="lbl" htmlFor="pl">Plate number</label><input id="pl" value={f.plate} onChange={(e) => setF({ ...f, plate: e.target.value })} required minLength={3} /></div>
          <div className="field"><label className="lbl" htmlFor="cap">Capacity (t)</label><input id="cap" type="number" min="1" max="60" value={f.capacityT} onChange={(e) => setF({ ...f, capacityT: e.target.value })} required /></div>
          {err && <span className="err">{err}</span>}
          <button className="btn primary">Add truck</button>
          <span className="sub">Then upload its registration under Documents.</span>
        </form>
      </div>
    </Shell>
  );
}
