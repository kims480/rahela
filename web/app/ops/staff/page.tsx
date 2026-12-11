'use client';
import { useEffect, useState } from 'react';
import Shell from '../../../components/Shell';
import { STATUS, api, when } from '../../../lib/api';
import { useLang } from '../../../lib/i18n';

const ACTION: Record<string, string> = {
  create: 'Created', 'credentials.updated': 'Sign-in details changed', lead: 'Website enquiry', paid: 'Marked paid', 'password.reset': 'Password reset',
  register: 'Signed up', 'settings.test_message': 'Test message sent', 'settings.updated': 'Settings changed', upload: 'Document uploaded',
};
const ENTITY: Record<string, string> = { Driver: 'Driver', Shipment: 'Shipment', User: 'User', Vehicle: 'Vehicle', Lead: 'Enquiry', Invoice: 'Invoice', Payout: 'Payout', Company: 'Company', Setting: 'Setting', Document: 'Document' };

export default function Staff() {
  const { t } = useLang();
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
            <div className="sec-h">{t('Audit log (latest 200)')}</div>
            <div className="scroll"><table>
              <thead><tr><th>{t('When')}</th><th>{t('Who')}</th><th>{t('Action')}</th><th>{t('Record')}</th></tr></thead>
              <tbody>{log.map((a) => <tr key={a.id}><td>{when(a.at)}</td><td>{a.actorId ? names.get(a.actorId) ?? t('Customer / carrier') : t('Website')}</td><td>{action(a.action, t)}</td><td className="sub">{t(ENTITY[a.entity] ?? a.entity)} · {a.entityId.slice(-8)}</td></tr>)}</tbody>
            </table></div>
          </section>
          <section className="card panel">
            <b>{t('Team')}</b>
            {users.map((u) => <span key={u.id} className="sub"><b style={{ color: 'var(--ink)' }}>{u.name}</b> · {t(u.role === 'ADMIN' ? 'Admin' : 'Dispatcher')} · {u.phone}</span>)}
            {me.role === 'ADMIN' ? (
              <form onSubmit={add} style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 8 }}>
                <b>{t('Add a team member')}</b>
                <input aria-label={t('Name')} placeholder={t('Full name')} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required minLength={2} />
                <input aria-label={t('Mobile')} placeholder={t('Mobile (+968)')} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} required />
                <select aria-label={t('Role')} value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}><option value="DISPATCHER">{t('Dispatcher')}</option><option value="ADMIN">{t('Admin')}</option></select>
                {err && <span className="err">{t(err)}</span>}
                <button className="btn primary">{t('Add')}</button>
              </form>
            ) : <span className="sub">{t('Only admins can add team members.')}</span>}
          </section>
        </div>
      )}
    </Shell>
  );
}

/** Audit actions are stored as codes (status:LOADED, verify:APPROVED, settings.updated); show them as words. */
function action(a: string, t: (s: string) => string) {
  const [k, v] = a.split(':');
  if (k === 'status' && v) return `${t('Status')}: ${t(STATUS[v]?.[0] ?? v)}`;
  if (k === 'verify' && v) return `${t('Verification')}: ${t(v === 'APPROVED' ? 'Approved' : v === 'REJECTED' ? 'Rejected' : 'Suspended')}`;
  return t(ACTION[a] ?? a);
}
