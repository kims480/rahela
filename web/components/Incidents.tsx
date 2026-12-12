'use client';
import { useState } from 'react';
import { Badge, Icon } from './Shell';
import { api, fileUrl, upload, when } from '../lib/api';
import { useLang } from '../lib/i18n';

export const INCIDENT_TYPE: Record<string, string> = {
  BREAKDOWN: 'Breakdown', ACCIDENT: 'Accident', DELAY: 'Delay', DAMAGE: 'Damaged goods', SHORTAGE: 'Missing items', REFUSED: 'Delivery refused', OTHER: 'Other problem',
};
export const INCIDENT_STATUS: Record<string, [string, string]> = {
  OPEN: ['Open', 'bad'], IN_REVIEW: ['In review', 'warn'], RESOLVED: ['Resolved', 'ok'], REJECTED: ['Closed, no action', 'muted'],
};
export const SEVERITY: Record<string, [string, string]> = { HIGH: ['Urgent', 'bad'], MEDIUM: ['Medium', 'warn'], LOW: ['Low', 'muted'] };
export const OUTCOME: Record<string, string> = { NO_FAULT: 'No fault found', CARRIER: 'Carrier responsible', SHIPPER: 'Shipper responsible', SHARED: 'Shared responsibility', THIRD_PARTY: 'Third party' };

const ON_ROAD = ['BREAKDOWN', 'ACCIDENT', 'DELAY', 'DAMAGE', 'OTHER'];
const AFTER = ['DAMAGE', 'SHORTAGE', 'REFUSED', 'OTHER'];
const BOOKED = ['BOOKED', 'ASSIGNED', 'EN_ROUTE', 'AT_PICKUP', 'LOADED', 'IN_TRANSIT', 'AT_DROPOFF', 'DELIVERED', 'DISPUTED'];

/** Problems reported on a shipment, newest first. */
export function IncidentList({ items, linkOps }: { items: any[]; linkOps?: boolean }) {
  const { t } = useLang();
  if (!items?.length) return null;
  return (
    <ul className="inc-list">
      {items.map((i) => (
        <li key={i.id}>
          <span className="inc-ic"><Icon n={i.dispute ? 'gavel' : i.type === 'ACCIDENT' || i.type === 'BREAKDOWN' ? 'car_crash' : 'report'} /></span>
          <div>
            <b>{t(INCIDENT_TYPE[i.type] ?? i.type)}{i.dispute ? ` · ${t('payout on hold')}` : ''}</b>
            <span className="sub">{i.ref} · {when(i.createdAt)} · {i.description}</span>
            {i.resolution && <span className="sub">{t('Resolution')}: {i.resolution}</span>}
            {i.photoUrls?.length > 0 && <span className="thumbs sm">{i.photoUrls.map((u: string) => <a key={u} href={fileUrl(u)} target="_blank" rel="noreferrer"><img src={fileUrl(u)} alt={t('Photo')} /></a>)}</span>}
          </div>
          <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
            <Badge status={i.status} map={INCIDENT_STATUS} />
            {linkOps && <a className="link" href={`/ops/incidents?id=${i.id}`}>{t('Open case')}</a>}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** "Report a problem" form for shippers and operations (drivers use the app). */
export function ReportProblem({ s, onDone, compact }: { s: any; onDone: () => void; compact?: boolean }) {
  const { t } = useLang();
  const after = s.status === 'DELIVERED' || s.status === 'DISPUTED';
  const types = after ? AFTER : ON_ROAD;
  const [open, setOpen] = useState(false);
  const [type, setType] = useState(types[0]);
  const [text, setText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (!BOOKED.includes(s.status)) return null;
  if (!open) return <button className={`btn ${compact ? 'outline2' : ''}`} onClick={() => setOpen(true)}><Icon n="report" />{t('Report a problem')}</button>;
  const send = async () => {
    setBusy(true); setErr(null);
    try {
      const photoUrls = file ? [await upload(file)] : undefined;
      await api(`/shipments/${s.id}/incidents`, { method: 'POST', body: { type, description: text.trim(), photoUrls } });
      setOpen(false); setText(''); setFile(null); onDone();
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <div className="inc-form">
      <b>{t('Report a problem')}</b>
      {after && <span className="sub">{t('Damage, missing items or a refused delivery puts the carrier payment on hold until our team resolves it.')}</span>}
      <div className="fchips">{types.map((k) => <button key={k} type="button" className={`fchip ${type === k ? 'on' : ''}`} onClick={() => setType(k)}>{t(INCIDENT_TYPE[k])}</button>)}</div>
      <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('What happened? Where, what is affected, who is on site.')} aria-label={t('Description')} />
      <label className="sub" style={{ display: 'flex', gap: 8, alignItems: 'center' }}><Icon n="photo_camera" /><input type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></label>
      {err && <span className="err">{t(err)}</span>}
      <div style={{ display: 'flex', gap: 8 }}>
        <button className="btn primary" disabled={busy || text.trim().length < 5} onClick={send}><Icon n="send" className="flip" />{t('Send report')}</button>
        <button className="btn" onClick={() => setOpen(false)}>{t('Cancel')}</button>
      </div>
    </div>
  );
}
