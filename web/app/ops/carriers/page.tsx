'use client';
import { useEffect, useState } from 'react';
import Shell, { Badge } from '../../../components/Shell';
import { TRUCK, api, city, fileUrl } from '../../../lib/api';
import { useLang } from '../../../lib/i18n';

const V: Record<string, [string, string]> = { PENDING: ['Pending review', 'warn'], APPROVED: ['Approved', 'ok'], REJECTED: ['Rejected', 'muted'], SUSPENDED: ['Suspended', 'purple'] };
const DOC: Record<string, string> = { CR: 'Commercial registration', INSURANCE: 'Insurance', NAQL_CARD: 'Naql operating card', VEHICLE_REG: 'Vehicle registration', OPERATING_CARD: 'Vehicle operating card', DRIVER_LICENSE: 'Driver licence', ID: 'ID' };

export default function Carriers() {
  const { t } = useLang();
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
            <thead><tr><th>{t('Carrier')}</th><th>{t('City')}</th><th>{t('Fleet')}</th><th>{t('Drivers')}</th><th>{t('Jobs')}</th><th>{t('Status')}</th></tr></thead>
            <tbody>{rows.map((c) => (
              <tr key={c.id} className={`click ${sel?.id === c.id ? 'sel' : ''}`} onClick={() => setSel(c)}>
                <td style={{ fontWeight: 700 }}>{c.name}</td><td>{city(c.city)}</td>
                <td>{c.vehicles.length ? c.vehicles.map((v: any) => t(TRUCK[v.truckType])).join('، ') : '—'}</td>
                <td>{c.users.length}</td><td>{c._count.carrierJobs}</td><td><Badge status={c.status} map={V} /></td>
              </tr>))}</tbody>
          </table></div>
        </section>
        {sel && (
          <section className="card panel">
            <h3 style={{ fontSize: 18 }}>{sel.name}</h3>
            <span className="sub">{t('CR')} {sel.crNumber ?? t('not provided')} · {t('rating')} {sel.rating ?? '—'}</span>
            <span className="lbl">{t('Documents')}</span>
            {sel.documents.map((d: any) => {
              const left = days(d.expiresAt);
              return (
                <div key={d.id} className="opt" style={{ cursor: 'default' }}>
                  <span><b style={{ fontSize: 13 }}>{t(DOC[d.kind] ?? d.kind)}</b>
                    <small>{d.number ? `${t('No.')} ${d.number} · ` : ''}{d.fileUrl ? <a href={fileUrl(d.fileUrl)} target="_blank">{t('view file')} · </a> : `${t('no file yet')} · `}{d.expiresAt ? t('Expires in {n} days', { n: left ?? 0 }) : t('No expiry')}{left != null && left < 45 && <span className="warnline"> · {t('renew soon')}</span>}</small></span>
                  {d.status === 'PENDING'
                    ? <span style={{ display: 'flex', gap: 6 }}><button className="btn" onClick={() => act(`/ops/documents/${d.id}/verify`, 'REJECTED')}>{t('Reject')}</button><button className="btn primary" onClick={() => act(`/ops/documents/${d.id}/verify`, 'APPROVED')}>{t('Approve')}</button></span>
                    : <Badge status={d.status} map={V} />}
                </div>);
            })}
            <span className="lbl">{t('Fleet')}</span>
            {sel.vehicles.length === 0 ? <span className="sub">{t('No vehicles registered yet.')}</span> :
              sel.vehicles.map((v: any) => <span key={v.id} className="sub">{v.plate} · {t(TRUCK[v.truckType])} · {Number(v.capacityT)} {t('t')}</span>)}
            {err && <span className="err">{t(err)}</span>}
            {sel.status !== 'APPROVED'
              ? <button className="btn amber" disabled={sel.documents.some((d: any) => d.status !== 'APPROVED')} onClick={() => act(`/ops/carriers/${sel.id}/verify`, 'APPROVED')}>
                  {t(sel.documents.some((d: any) => d.status !== 'APPROVED') ? 'Approve all documents first' : 'Approve carrier')}</button>
              : <button className="btn" onClick={() => act(`/ops/carriers/${sel.id}/verify`, 'SUSPENDED')}>{t('Suspend carrier')}</button>}
          </section>
        )}
      </div>
    </Shell>
  );
}
