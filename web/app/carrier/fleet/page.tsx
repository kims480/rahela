'use client';
import { useEffect, useState } from 'react';
import Shell, { Badge } from '../../../components/Shell';
import { TRUCK, api } from '../../../lib/api';
import { useLang } from '../../../lib/i18n';

const V: Record<string, [string, string]> = { PENDING: ['Pending review', 'warn'], APPROVED: ['Approved', 'ok'], REJECTED: ['Rejected', 'muted'] };

export default function Fleet() {
  const { t } = useLang();
  const [rows, setRows] = useState<any[]>([]);
  const [f, setF] = useState({ truckType: 'DYNA', plate: '', capacityT: '7' });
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
          <thead><tr><th>{t('Plate')}</th><th>{t('Type')}</th><th>{t('Capacity')}</th><th>{t('Registration')}</th><th>{t('Status')}</th><th /></tr></thead>
          <tbody>{rows.map((v) => {
            const reg = v.documents.find((d: any) => d.kind === 'VEHICLE_REG');
            return (<tr key={v.id}><td style={{ fontWeight: 700 }}>{v.plate}</td><td>{t(TRUCK[v.truckType])}</td><td>{Number(v.capacityT)} {t('t')}</td>
              <td>{reg ? <Badge status={reg.status} map={V} /> : <span className="sub">{t('Not uploaded')}</span>}</td>
              <td>{v.active ? <span className="badge b-ok">{t('Active')}</span> : <span className="badge b-muted">{t('Inactive')}</span>}</td>
              <td><button className="btn" onClick={() => api(`/carrier/vehicles/${v.id}`, { method: 'PATCH', body: { active: !v.active } }).then(load)}>{t(v.active ? 'Deactivate' : 'Activate')}</button></td></tr>);
          })}</tbody>
        </table></div></section>
        <form className="card panel" onSubmit={add}>
          <b>{t('Add a truck')}</b>
          <div className="field"><label className="lbl" htmlFor="tt">{t('Type')}</label><select id="tt" value={f.truckType} onChange={(e) => setF({ ...f, truckType: e.target.value })}>{Object.entries(TRUCK).map(([k, l]) => <option key={k} value={k}>{t(l)}</option>)}</select></div>
          <div className="field"><label className="lbl" htmlFor="pl">{t('Plate number')}</label><input id="pl" value={f.plate} onChange={(e) => setF({ ...f, plate: e.target.value })} required minLength={3} /></div>
          <div className="field"><label className="lbl" htmlFor="cap">{t('Capacity (t)')}</label><input id="cap" type="number" min="1" max="60" value={f.capacityT} onChange={(e) => setF({ ...f, capacityT: e.target.value })} required /></div>
          {err && <span className="err">{t(err)}</span>}
          <button className="btn primary">{t('Add truck')}</button>
          <span className="sub">{t('Then upload its registration under Documents.')}</span>
        </form>
      </div>
    </Shell>
  );
}
