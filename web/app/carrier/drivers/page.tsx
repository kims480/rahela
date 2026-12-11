'use client';
import { useEffect, useState } from 'react';
import Shell from '../../../components/Shell';
import { api } from '../../../lib/api';

export default function Drivers() {
  const [rows, setRows] = useState<any[]>([]);
  const [f, setF] = useState({ name: '', phone: '' });
  const [err, setErr] = useState<string | null>(null);
  const load = () => api('/carrier/drivers').then(setRows);
  useEffect(() => { load(); }, []);
  const add = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(null);
    try { await api('/carrier/drivers', { method: 'POST', body: { name: f.name, phone: `+968${f.phone.replace(/\D/g, '')}` } }); setF({ name: '', phone: '' }); load(); } catch (e: any) { setErr(e.message); }
  };
  return (
    <Shell area="carrier" title="Drivers" sub="Drivers sign in to the Rahelah mobile app with their own number.">
      <div className="row">
        <section className="card grow"><div className="scroll"><table>
          <thead><tr><th>Name</th><th>Mobile</th><th>Jobs</th><th>Licence</th><th>Status</th><th /></tr></thead>
          <tbody>{rows.map((d) => {
            const lic = d.documents.find((x: any) => x.kind === 'DRIVER_LICENSE');
            return (<tr key={d.id}><td style={{ fontWeight: 700 }}>{d.name}</td><td>{d.phone}</td><td>{d._count.driverJobs}</td>
              <td>{lic ? (lic.status === 'APPROVED' ? <span className="badge b-ok">Approved</span> : <span className="badge b-warn">{lic.status === 'PENDING' ? 'Pending' : lic.status}</span>) : <span className="sub">—</span>}</td>
              <td>{d.active ? <span className="badge b-ok">Active</span> : <span className="badge b-muted">Inactive</span>}</td>
              <td><button className="btn" onClick={() => api(`/carrier/drivers/${d.id}/active`, { method: 'POST', body: { active: !d.active } }).then(load)}>{d.active ? 'Deactivate' : 'Activate'}</button></td></tr>);
          })}</tbody>
        </table></div></section>
        <form className="card panel" onSubmit={add}>
          <b>Add a driver</b>
          <div className="field"><label className="lbl" htmlFor="dn">Full name</label><input id="dn" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required minLength={2} /></div>
          <div className="field"><label className="lbl" htmlFor="dp">Mobile (+968)</label><input id="dp" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} required inputMode="tel" /></div>
          {err && <span className="err">{err}</span>}
          <button className="btn primary">Add driver</button>
        </form>
      </div>
    </Shell>
  );
}
