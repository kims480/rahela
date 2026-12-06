'use client';
import { useEffect, useState } from 'react';
import Shell, { Badge } from '../../../components/Shell';
import { api, fileUrl, upload, when } from '../../../lib/api';

const DOC: Record<string, string> = { CR: 'Commercial registration', NAQL_CARD: 'Naql operating card', INSURANCE: 'Insurance (goods in transit and liability)', VEHICLE_REG: 'Vehicle registration', DRIVER_LICENSE: 'Driver licence', ID: 'ID' };
const V: Record<string, [string, string]> = { PENDING: ['Pending review', 'warn'], APPROVED: ['Approved', 'ok'], REJECTED: ['Rejected · upload again', 'purple'], SUSPENDED: ['Suspended', 'muted'] };

export default function Documents() {
  const [rows, setRows] = useState<any[]>([]);
  const load = () => api('/carrier/documents').then(setRows);
  useEffect(() => { load(); }, []);
  return (
    <Shell area="carrier" title="Documents" sub="Our team reviews each document. Keep insurance and Naql cards up to date to keep receiving jobs.">
      <div className="cards">{rows.map((d) => <DocCard key={d.id} d={d} onDone={load} />)}</div>
    </Shell>
  );
}

function DocCard({ d, onDone }: { d: any; onDone: () => void }) {
  const [num, setNum] = useState(d.number ?? '');
  const [exp, setExp] = useState(d.expiresAt ? d.expiresAt.slice(0, 10) : '');
  const [file, setFile] = useState<File | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const days = d.expiresAt ? Math.round((new Date(d.expiresAt).getTime() - Date.now()) / 86_400_000) : null;
  const save = async () => {
    setBusy(true); setErr(null);
    try {
      const fileUrlV = file ? await upload(file) : d.fileUrl ?? undefined;
      await api('/carrier/documents', { method: 'POST', body: { kind: d.kind, number: num || undefined, expiresAt: exp ? new Date(exp).toISOString() : undefined, fileUrl: fileUrlV, vehicleId: d.vehicleId ?? undefined, userId: d.userId ?? undefined } });
      setFile(null); onDone();
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <div className="card scard">
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><b>{DOC[d.kind] ?? d.kind}</b><Badge status={d.status} map={V} /></div>
      <span className="sub">{d.vehicle ? `Truck ${d.vehicle.plate}` : d.user ? `Driver ${d.user.name}` : 'Company'}{d.expiresAt ? ` · expires ${when(d.expiresAt).split(',')[0]}` : ''}{days != null && days < 45 && <span className="warnline"> · renew soon</span>}</span>
      {d.fileUrl && <a href={fileUrl(d.fileUrl)} target="_blank" className="sub">View current file</a>}
      <div className="grid2" style={{ gap: 8 }}>
        <input aria-label="Document number" placeholder="Number" value={num} onChange={(e) => setNum(e.target.value)} />
        <input aria-label="Expiry date" type="date" value={exp} onChange={(e) => setExp(e.target.value)} />
      </div>
      <input aria-label="File" type="file" accept="image/*,application/pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} style={{ height: 'auto', padding: 8 }} />
      {err && <span className="err">{err}</span>}
      <button className="btn primary" disabled={busy || (!file && !d.fileUrl && !num)} onClick={save}>{d.fileUrl || d.number ? 'Update' : 'Submit for review'}</button>
    </div>
  );
}
