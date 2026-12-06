'use client';
import { useEffect, useState } from 'react';
import Shell from '../../../components/Shell';
import { api, when } from '../../../lib/api';

export default function Staff() {
  const [users, setUsers] = useState<any[]>([]);
  const [log, setLog] = useState<any[]>([]);
  const [f, setF] = useState({ name: '', phone: '', role: 'DISPATCHER' });
  const [err, setErr] = useState<string | null>(null);
  const load = () => { api('/ops/users').then(setUsers); api('/ops/audit').then(setLog); };
  useEffect(() => { load(); }, []);
  const add = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(null);
    try { await api('/ops/users', { method: 'POST', body: { ...f, phone: `+968${f.phone.replace(/\D/g, '')}` } }); setF({ name: '', phone: '', role: 'DISPATCHER' }); load(); } catch (e: any) { setErr(e.message); }
  };
  const names = new Map(users.map((u) => [u.id, u.name]));
  return (
    <Shell area="ops" title="Staff & audit" sub="Operations team accounts and the audit trail of every change.">
      {(me: any) => (
        <div className="row">
          <section className="card grow">
            <div className="sec-h">Audit log (latest 200)</div>
            <div className="scroll"><table>
              <thead><tr><th>When</th><th>Who</th><th>Action</th><th>Record</th></tr></thead>
              <tbody>{log.map((a) => <tr key={a.id}><td>{when(a.at)}</td><td>{a.actorId ? names.get(a.actorId) ?? 'Customer / carrier' : 'Website'}</td><td>{a.action}</td><td className="sub">{a.entity} · {a.entityId.slice(-8)}</td></tr>)}</tbody>
            </table></div>
          </section>
          <section className="card panel">
            <b>Team</b>
            {users.map((u) => <span key={u.id} className="sub"><b style={{ color: 'var(--ink)' }}>{u.name}</b> · {u.role === 'ADMIN' ? 'Admin' : 'Dispatcher'} · {u.phone}</span>)}
            {me.role === 'ADMIN' ? (
              <form onSubmit={add} style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 8 }}>
                <b>Add a team member</b>
                <input aria-label="Name" placeholder="Full name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required minLength={2} />
                <input aria-label="Mobile" placeholder="Mobile (+968)" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} required />
                <select aria-label="Role" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}><option value="DISPATCHER">Dispatcher</option><option value="ADMIN">Admin</option></select>
                {err && <span className="err">{err}</span>}
                <button className="btn primary">Add</button>
              </form>
            ) : <span className="sub">Only admins can add team members.</span>}
          </section>
        </div>
      )}
    </Shell>
  );
}
