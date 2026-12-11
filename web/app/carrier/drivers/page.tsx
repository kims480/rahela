'use client';
import { useEffect, useState } from 'react';
import Shell from '../../../components/Shell';
import { api } from '../../../lib/api';
import { useLang } from '../../../lib/i18n';

export default function Drivers() {
  const { t } = useLang();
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
          <thead><tr><th>{t('Name')}</th><th>{t('Mobile')}</th><th>{t('Jobs')}</th><th>{t('Licence')}</th><th>{t('Status')}</th><th /></tr></thead>
          <tbody>{rows.map((d) => {
            const lic = d.documents.find((x: any) => x.kind === 'DRIVER_LICENSE');
            return (<tr key={d.id}><td style={{ fontWeight: 700 }}>{d.name}</td><td>{d.phone}</td><td>{d._count.driverJobs}</td>
              <td>{lic ? (lic.status === 'APPROVED' ? <span className="badge b-ok">{t('Approved')}</span> : <span className="badge b-warn">{t(lic.status === 'PENDING' ? 'Pending' : 'Rejected')}</span>) : <span className="sub">—</span>}</td>
              <td>{d.active ? <span className="badge b-ok">{t('Active')}</span> : <span className="badge b-muted">{t('Inactive')}</span>}</td>
              <td><button className="btn" onClick={() => api(`/carrier/drivers/${d.id}/active`, { method: 'POST', body: { active: !d.active } }).then(load)}>{t(d.active ? 'Deactivate' : 'Activate')}</button></td></tr>);
          })}</tbody>
        </table></div></section>
        <form className="card panel" onSubmit={add}>
          <b>{t('Add a driver')}</b>
          <div className="field"><label className="lbl" htmlFor="dn">{t('Full name')}</label><input id="dn" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required minLength={2} /></div>
          <div className="field"><label className="lbl" htmlFor="dp">{t('Mobile (+968)')}</label><input id="dp" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} required inputMode="tel" /></div>
          {err && <span className="err">{t(err)}</span>}
          <button className="btn primary">{t('Add driver')}</button>
        </form>
      </div>
    </Shell>
  );
}
