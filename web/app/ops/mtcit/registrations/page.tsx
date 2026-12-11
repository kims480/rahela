'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import Dialog from '../../../../components/Dialog';
import Shell, { Icon } from '../../../../components/Shell';
import { api, day, fileUrl, omr, upload, when } from '../../../../lib/api';
import { useLang } from '../../../../lib/i18n';
import { REG_ORDER, REG_STATUS, dateInput, isoOrNull } from '../../../../lib/mtcit';

type Reg = {
  id: string; key: string | null; title: string; titleAr: string | null; authority: string; article: string | null; requirement: string | null; required: string[];
  status: string; state: string; referenceNo: string | null; appliedAt: string | null; issuedAt: string | null; expiresAt: string | null; daysLeft: number | null;
  fee: string | null; feePaid: boolean; contact: string | null; owner: string | null; notes: string | null;
  documents: { id: string; name: string; fileUrl: string; createdAt: string }[];
};
type Prov = { carriers: any[]; vehicles: any[]; drivers: any[] };
const TABS: [string, string, string][] = [['platform', 'Platform', 'account_balance'], ['carriers', 'Carriers', 'local_shipping'], ['vehicles', 'Vehicles', 'airport_shuttle'], ['drivers', 'Drivers', 'badge']];
const blankReg = { title: '', titleAr: '', authority: '', article: '', requirement: '', required: '', status: 'NOT_STARTED', referenceNo: '', appliedAt: '', issuedAt: '', expiresAt: '', fee: '', feePaid: false, contact: '', owner: '', notes: '' };
type RegForm = typeof blankReg;

const expTone = (n: number | null) => (n == null ? '' : n < 0 ? 'bad' : n <= 60 ? 'warn' : '');

/** MTCIT > Registrations: the platform's mandatory registrations, and each provider's licence, contract, operating card and training. */
export default function Registrations() {
  const { t, lang } = useLang();
  const ar = lang === 'ar';
  const [tab, setTab] = useState('platform');
  const [regs, setRegs] = useState<Reg[] | null>(null);
  const [prov, setProv] = useState<Prov | null>(null);
  const [open, setOpen] = useState<Reg | 'new' | null>(null);
  const [form, setForm] = useState<RegForm>(blankReg);
  const [hist, setHist] = useState<any[]>([]);
  const [docName, setDocName] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [pe, setPe] = useState<{ kind: 'carrier' | 'vehicle' | 'driver'; row: any; f: Record<string, string> } | null>(null);

  useEffect(() => { const q = new URLSearchParams(window.location.search).get('tab'); if (q && TABS.some(([k]) => k === q)) setTab(q); }, []);
  const loadRegs = () => api<Reg[]>('/ops/mtcit/registrations').then(setRegs).catch((x) => setErr(x.message));
  const loadProv = () => api<Prov>('/ops/mtcit/providers').then(setProv).catch((x) => setErr(x.message));
  useEffect(() => { loadRegs(); loadProv(); }, []);
  const pick = (k: string) => { setTab(k); window.history.replaceState(null, '', k === 'platform' ? '/ops/mtcit/registrations' : `/ops/mtcit/registrations?tab=${k}`); };

  const counts = useMemo(() => {
    const r = regs ?? [];
    return { approved: r.filter((x) => x.state === 'APPROVED').length, progress: r.filter((x) => ['PREPARING', 'APPLIED'].includes(x.state)).length,
      todo: r.filter((x) => ['NOT_STARTED', 'REJECTED', 'EXPIRED'].includes(x.state)).length, expiring: r.filter((x) => x.daysLeft != null && x.daysLeft <= 60).length };
  }, [regs]);
  const flagged = (rows?: any[]) => (rows ?? []).filter((x) => x.issues.length).length;

  const openReg = (r: Reg | 'new') => {
    setErr(null); setOpen(r); setDocName(''); setHist([]);
    if (r === 'new') { setForm(blankReg); return; }
    setForm({ title: r.title, titleAr: r.titleAr ?? '', authority: r.authority, article: r.article ?? '', requirement: r.requirement ?? '', required: r.required.join('\n'), status: r.status,
      referenceNo: r.referenceNo ?? '', appliedAt: dateInput(r.appliedAt), issuedAt: dateInput(r.issuedAt), expiresAt: dateInput(r.expiresAt),
      fee: r.fee ?? '', feePaid: r.feePaid, contact: r.contact ?? '', owner: r.owner ?? '', notes: r.notes ?? '' });
    api(`/ops/mtcit/registrations/${r.id}/history`).then(setHist).catch(() => undefined);
  };
  const saveReg = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(null);
    const body = { ...form, required: form.required.split('\n').map((s) => s.trim()).filter(Boolean), fee: form.fee === '' ? null : Number(form.fee),
      appliedAt: isoOrNull(form.appliedAt), issuedAt: isoOrNull(form.issuedAt), expiresAt: isoOrNull(form.expiresAt) };
    try {
      if (open === 'new') await api('/ops/mtcit/registrations', { method: 'POST', body });
      else await api(`/ops/mtcit/registrations/${(open as Reg).id}`, { method: 'PATCH', body });
      setOpen(null); loadRegs();
    } catch (x: any) { setErr(x.message); }
  };
  const addDoc = async (file?: File) => {
    if (!file || open === 'new' || !open) return;
    setBusy(true); setErr(null);
    try {
      const url = await upload(file);
      await api(`/ops/mtcit/registrations/${open.id}/documents`, { method: 'POST', body: { name: docName.trim() || file.name, fileUrl: url } });
      const fresh = await api<Reg[]>('/ops/mtcit/registrations'); setRegs(fresh);
      setOpen(fresh.find((x) => x.id === open.id) ?? null); setDocName('');
      api(`/ops/mtcit/registrations/${open.id}/history`).then(setHist);
    } catch (x: any) { setErr(x.message); } finally { setBusy(false); }
  };
  const removeDoc = async (docId: string) => {
    if (open === 'new' || !open) return;
    await api(`/ops/mtcit/registrations/${open.id}/documents/${docId}`, { method: 'DELETE' });
    const fresh = await api<Reg[]>('/ops/mtcit/registrations'); setRegs(fresh); setOpen(fresh.find((x) => x.id === open.id) ?? null);
  };
  const removeReg = async () => {
    if (open === 'new' || !open) return;
    try { await api(`/ops/mtcit/registrations/${open.id}`, { method: 'DELETE' }); setOpen(null); loadRegs(); } catch (x: any) { setErr(x.message); }
  };

  const savePe = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(null);
    const { kind, row, f } = pe!;
    try {
      if (kind === 'carrier') await api(`/ops/mtcit/carriers/${row.id}`, { method: 'PATCH', body: { licenseNo: f.licenseNo, licenseExpiry: isoOrNull(f.licenseExpiry), contractNo: f.contractNo, contractStart: isoOrNull(f.contractStart), contractEnd: isoOrNull(f.contractEnd) } });
      if (kind === 'vehicle') await api(`/ops/mtcit/vehicles/${row.id}/card`, { method: 'PATCH', body: { number: f.number, expiresAt: isoOrNull(f.expiresAt), ...(f.fileUrl ? { fileUrl: f.fileUrl } : {}) } });
      if (kind === 'driver') await api(`/ops/mtcit/drivers/${row.id}`, { method: 'PATCH', body: { trainingCompletedAt: isoOrNull(f.trainingCompletedAt), trainingRef: f.trainingRef } });
      setPe(null); loadProv();
    } catch (x: any) { setErr(x.message); }
  };
  const peFile = async (file?: File) => { if (!file || !pe) return; setBusy(true); try { setPe({ ...pe, f: { ...pe.f, fileUrl: await upload(file) } }); } catch (x: any) { setErr(x.message); } finally { setBusy(false); } };
  const issues = (list: string[]) => list.length ? <div className="issue-list">{list.map((i) => <span key={i}>{t(i)}</span>)}</div> : <span className="ok-line">{t('Complete')}</span>;
  const set = (k: keyof RegForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value });

  const r = open && open !== 'new' ? open : null;
  return (
    <Shell area="ops" title="MTCIT registrations" sub="Licences, certificates and approvals Rahelah must hold, and each carrier's licence, contract, vehicle operating cards and driver training."
      actions={<><Link className="btn" href="/ops/mtcit"><Icon n="gavel" />{t('Policies')}</Link>
        {tab === 'platform' && <button className="btn primary" onClick={() => openReg('new')}><Icon n="add" />{t('Add registration')}</button>}</>}>
      {(me: any) => <>{me.role !== 'ADMIN' ? <div className="card empty">{t('Only admins can see MTCIT compliance.')}</div> : <div className="mt">
        <div className="rg-tabs" role="tablist">{TABS.map(([k, l, ic]) => {
          const n = k === 'platform' ? counts.todo + counts.expiring : flagged(prov?.[k as keyof Prov]);
          return <button key={k} role="tab" aria-selected={tab === k} className={`chip ${tab === k ? 'on' : ''}`} onClick={() => pick(k)}><Icon n={ic} />{t(l)}{n > 0 && <span className="badge b-warn" style={{ height: 20, padding: '0 7px' }}>{n}</span>}</button>;
        })}</div>

        {tab === 'platform' && <>
          <div className="kpis">
            <div className="card kpi"><span className="l">{t('Approved')}</span><span className="v">{counts.approved}</span><span className="n">{t('of {n} registrations', { n: regs?.length ?? 0 })}</span></div>
            <div className="card kpi"><span className="l">{t('In progress')}</span><span className="v">{counts.progress}</span><span className="n">{t('Preparing or applied')}</span></div>
            <div className="card kpi"><span className="l">{t('To start')}</span><span className="v">{counts.todo}</span><span className="n">{t('Not started, rejected or expired')}</span></div>
            <div className="card kpi"><span className="l">{t('Expiring within 60 days')}</span><span className="v">{counts.expiring}</span><span className="n">{t('Admins are reminded at 60, 30 and 7 days')}</span></div>
          </div>
          {!regs ? <div className="card empty">{err ? t(err) : t('Loading…')}</div> : <div className="rg-grid">{regs.map((x) => {
            const st = REG_STATUS[x.state] ?? REG_STATUS.NOT_STARTED;
            return (
              <button key={x.id} type="button" className="rg-card" onClick={() => openReg(x)}>
                <div className="rg-top"><b>{ar && x.titleAr ? x.titleAr : t(x.title)}</b><span className={`badge ${st.cls}`}>{t(st.label)}</span></div>
                <span className="sub">{t(x.authority)}{x.article && <> · {t(x.article)}</>}</span>
                <div className="rg-meta">
                  {x.referenceNo && <span><Icon n="tag" />{x.referenceNo}</span>}
                  {x.expiresAt && <span className={`rg-exp ${expTone(x.daysLeft)}`}><Icon n="event" />{x.daysLeft! < 0 ? t('Expired {d}', { d: day(x.expiresAt) }) : t('Expires {d} · {n} days', { d: day(x.expiresAt), n: x.daysLeft! })}</span>}
                  <span><Icon n="attach_file" />{t('{n} of {m} documents', { n: x.documents.length, m: x.required.length })}</span>
                  {x.fee && <span><Icon n="payments" />{omr(x.fee)}{x.feePaid ? ` · ${t('paid')}` : ''}</span>}
                  {x.owner && <span><Icon n="person" />{x.owner}</span>}
                </div>
              </button>);
          })}</div>}
        </>}

        {tab === 'carriers' && <section className="card"><div className="scroll"><table>
          <thead><tr><th>{t('Carrier')}</th><th>{t('Land transport licence')}</th><th>{t('Contract with Rahelah')}</th><th>{t('Checks')}</th><th /></tr></thead>
          <tbody>{prov?.carriers.map((c) => (
            <tr key={c.id}><td><b>{c.name}</b><div className="sub">{t(c.status === 'APPROVED' ? 'Approved' : c.status === 'PENDING' ? 'Pending review' : c.status)}{c.crNumber && <> · CR {c.crNumber}</>}</div></td>
              <td>{c.licenseNo ?? '—'}<div className={`sub rg-exp ${expTone(c.licenseExpiry ? Math.ceil((Date.parse(c.licenseExpiry) - Date.now()) / 864e5) : null)}`}>{c.licenseExpiry ? t('until {d}', { d: day(c.licenseExpiry) }) : ''}</div></td>
              <td>{c.contractNo ?? '—'}<div className="sub">{c.contractStart ? `${day(c.contractStart)} → ${day(c.contractEnd)}` : ''}</div></td>
              <td>{issues(c.issues)}</td>
              <td style={{ textAlign: 'end' }}><button className="btn icon" title={t('Edit')} aria-label={t('Edit')} onClick={() => { setErr(null); setPe({ kind: 'carrier', row: c, f: { licenseNo: c.licenseNo ?? '', licenseExpiry: dateInput(c.licenseExpiry), contractNo: c.contractNo ?? '', contractStart: dateInput(c.contractStart), contractEnd: dateInput(c.contractEnd) } }); }}><Icon n="edit" /></button></td></tr>))}
          </tbody></table></div></section>}

        {tab === 'vehicles' && <section className="card"><div className="scroll"><table>
          <thead><tr><th>{t('Plate')}</th><th>{t('Carrier')}</th><th>{t('Operating card')}</th><th>{t('Checks')}</th><th /></tr></thead>
          <tbody>{prov?.vehicles.map((v) => (
            <tr key={v.id} style={v.active ? undefined : { opacity: 0.55 }}><td><b dir="ltr">{v.plate}</b><div className="sub">{t(v.truckType === 'CAR_CARRIER' ? 'Car carrier' : v.truckType === 'PICKUP' ? 'Pickup' : 'Dyna')}</div></td>
              <td>{v.carrier.name}</td>
              <td>{v.card?.number ?? '—'}<div className="sub">{v.card?.expiresAt ? t('until {d}', { d: day(v.card.expiresAt) }) : ''}{v.card?.fileUrl && <> · <a className="link" href={fileUrl(v.card.fileUrl)} target="_blank" rel="noreferrer">{t('View')}</a></>}</div></td>
              <td>{issues(v.issues)}</td>
              <td style={{ textAlign: 'end' }}><button className="btn icon" title={t('Edit')} aria-label={t('Edit')} onClick={() => { setErr(null); setPe({ kind: 'vehicle', row: v, f: { number: v.card?.number ?? '', expiresAt: dateInput(v.card?.expiresAt), fileUrl: '' } }); }}><Icon n="edit" /></button></td></tr>))}
          </tbody></table></div></section>}

        {tab === 'drivers' && <section className="card"><div className="scroll"><table>
          <thead><tr><th>{t('Driver')}</th><th>{t('Carrier')}</th><th>{t('Application training')}</th><th>{t('Checks')}</th><th /></tr></thead>
          <tbody>{prov?.drivers.map((d) => (
            <tr key={d.id} style={d.active ? undefined : { opacity: 0.55 }}><td><b>{d.name}</b><div className="sub" dir="ltr">{d.phone}</div></td>
              <td>{d.carrier?.name ?? '—'}</td>
              <td>{d.trainingCompletedAt ? day(d.trainingCompletedAt) : '—'}<div className="sub">{d.trainingRef ?? ''}</div></td>
              <td>{issues(d.issues)}</td>
              <td style={{ textAlign: 'end' }}><button className="btn icon" title={t('Edit')} aria-label={t('Edit')} onClick={() => { setErr(null); setPe({ kind: 'driver', row: d, f: { trainingCompletedAt: dateInput(d.trainingCompletedAt), trainingRef: d.trainingRef ?? '' } }); }}><Icon n="edit" /></button></td></tr>))}
          </tbody></table></div></section>}
        {tab !== 'platform' && <p className="sub" style={{ margin: 0 }}><Icon n="info" className="mt-ic" />{t('Missing or expired records are flagged on MTCIT > Policies. Set Settings > MTCIT compliance to Block to stop quotes and assignments for them.')}</p>}
      </div>}

      <Dialog open={!!open} onClose={() => setOpen(null)} wide title={open === 'new' ? t('Add registration') : r ? (ar && r.titleAr ? r.titleAr : t(r.title)) : ''}>
        {open && <form onSubmit={saveReg}>
          {r?.requirement && <p className="sub" style={{ marginTop: 0 }}>{t(r.requirement)}</p>}
          <div className="grid2">
            {(open === 'new' || !r?.key) && <>
              <label className="field"><span className="lbl">{t('Title')} *</span><input value={form.title} onChange={set('title')} required /></label>
              <label className="field"><span className="lbl">{t('Title in Arabic')}</span><input dir="rtl" value={form.titleAr} onChange={set('titleAr')} /></label>
              <label className="field"><span className="lbl">{t('Issuing authority')} *</span><input value={form.authority} onChange={set('authority')} required /></label>
              <label className="field"><span className="lbl">{t('Legal basis')}</span><input value={form.article} onChange={set('article')} placeholder="Art. 14" /></label>
            </>}
            <label className="field"><span className="lbl">{t('Status')}</span><select value={form.status} onChange={set('status')}>{REG_ORDER.map((s) => <option key={s} value={s}>{t(REG_STATUS[s].label)}</option>)}</select></label>
            <label className="field"><span className="lbl">{t('Reference or licence number')}</span><input value={form.referenceNo} onChange={set('referenceNo')} /></label>
            <label className="field"><span className="lbl">{t('Applied on')}</span><input type="date" value={form.appliedAt} onChange={set('appliedAt')} /></label>
            <label className="field"><span className="lbl">{t('Issued on')}</span><input type="date" value={form.issuedAt} onChange={set('issuedAt')} /></label>
            <label className="field"><span className="lbl">{t('Expires on')}</span><input type="date" value={form.expiresAt} onChange={set('expiresAt')} /></label>
            <label className="field"><span className="lbl">{t('Fee (OMR)')}</span><input type="number" min={0} step="0.001" value={form.fee} onChange={set('fee')} /></label>
            <label className="field"><span className="lbl">{t('Owner')}</span><input value={form.owner} onChange={set('owner')} placeholder={t('Person or team')} /></label>
            <label className="field"><span className="lbl">{t('Authority contact')}</span><input value={form.contact} onChange={set('contact')} /></label>
            <label style={{ display: 'flex', gap: 10, alignItems: 'center' }}><input type="checkbox" checked={form.feePaid} onChange={(e) => setForm({ ...form, feePaid: e.target.checked })} /><span>{t('Fee paid')}</span></label>
            <label className="field" style={{ gridColumn: '1 / -1' }}><span className="lbl">{t('Required documents (one per line)')}</span><textarea rows={3} value={form.required} onChange={set('required')} /></label>
            <label className="field" style={{ gridColumn: '1 / -1' }}><span className="lbl">{t('Notes')}</span><textarea rows={3} value={form.notes} onChange={set('notes')} /></label>
          </div>
          {r && <>
            <div className="lbl" style={{ margin: '18px 0 6px' }}>{t('Documents')}</div>
            {r.required.length > 0 && <div className="rg-req">{r.required.map((q) => <span key={q} className={r.documents.some((d) => d.name.toLowerCase() === q.toLowerCase()) ? 'have' : ''}>{t(q)}</span>)}</div>}
            <div className="rg-docs">{r.documents.map((d) => (
              <div key={d.id}><Icon n={d.fileUrl.endsWith('.pdf') ? 'picture_as_pdf' : 'image'} /><a className="link" href={fileUrl(d.fileUrl)} target="_blank" rel="noreferrer">{d.name}</a><span className="sub">{when(d.createdAt)}</span>
                <button type="button" className="btn icon danger" title={t('Remove')} aria-label={t('Remove')} onClick={() => removeDoc(d.id)}><Icon n="delete" /></button></div>))}
              {!r.documents.length && <span className="sub">{t('No documents yet.')}</span>}
            </div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 10, flexWrap: 'wrap' }}>
              <input list="reg-req" placeholder={t('Document name')} value={docName} onChange={(e) => setDocName(e.target.value)} style={{ flex: '1 1 200px' }} />
              <datalist id="reg-req">{r.required.map((q) => <option key={q} value={q} />)}</datalist>
              <label className="btn"><Icon n="upload_file" />{t(busy ? 'Uploading…' : 'Upload PDF or image')}<input type="file" accept="application/pdf,image/*" hidden disabled={busy} onChange={(e) => addDoc(e.target.files?.[0])} /></label>
            </div>
            {hist.length > 0 && <><div className="lbl" style={{ margin: '18px 0 6px' }}>{t('History')}</div>
              <ul className="rg-hist">{hist.slice(0, 12).map((h) => <li key={h.id}><span className="sub">{when(h.at)}</span><span>{t(h.action)}{h.actor ? ` · ${h.actor}` : ''}{h.data?.name ? ` · ${h.data.name}` : h.data?.status ? ` · ${t(REG_STATUS[h.data.status]?.label ?? h.data.status)}` : ''}</span></li>)}</ul></>}
          </>}
          {err && <div className="err" role="alert" style={{ marginTop: 12 }}>{t(err)}</div>}
          <div className="dlg-actions">
            {r && !r.key && <button type="button" className="btn danger" onClick={removeReg} style={{ marginInlineEnd: 'auto' }}><Icon n="delete" />{t('Delete')}</button>}
            <button type="button" className="btn" onClick={() => setOpen(null)}>{t('Cancel')}</button><button className="btn primary">{t('Save')}</button>
          </div>
        </form>}
      </Dialog>

      <Dialog open={!!pe} onClose={() => setPe(null)} title={pe ? (pe.kind === 'carrier' ? pe.row.name : pe.kind === 'vehicle' ? `${t('Operating card')} · ${pe.row.plate}` : pe.row.name) : ''}>
        {pe && <form onSubmit={savePe}>
          <div className="grid2">
            {pe.kind === 'carrier' && <>
              <label className="field"><span className="lbl">{t('Land transport licence no.')}</span><input value={pe.f.licenseNo} onChange={(e) => setPe({ ...pe, f: { ...pe.f, licenseNo: e.target.value } })} /></label>
              <label className="field"><span className="lbl">{t('Licence expiry')}</span><input type="date" value={pe.f.licenseExpiry} onChange={(e) => setPe({ ...pe, f: { ...pe.f, licenseExpiry: e.target.value } })} /></label>
              <label className="field"><span className="lbl">{t('Contract no.')}</span><input value={pe.f.contractNo} onChange={(e) => setPe({ ...pe, f: { ...pe.f, contractNo: e.target.value } })} /></label>
              <label className="field"><span className="lbl">{t('Contract start')}</span><input type="date" value={pe.f.contractStart} onChange={(e) => setPe({ ...pe, f: { ...pe.f, contractStart: e.target.value } })} /></label>
              <label className="field"><span className="lbl">{t('Contract end')}</span><input type="date" value={pe.f.contractEnd} max={pe.f.licenseExpiry || undefined} onChange={(e) => setPe({ ...pe, f: { ...pe.f, contractEnd: e.target.value } })} /></label>
              <span className="sub" style={{ gridColumn: '1 / -1' }}>{t('The contract cannot run past the licence expiry (Article 14).')}</span>
            </>}
            {pe.kind === 'vehicle' && <>
              <label className="field"><span className="lbl">{t('Operating card no.')} *</span><input value={pe.f.number} required onChange={(e) => setPe({ ...pe, f: { ...pe.f, number: e.target.value } })} /></label>
              <label className="field"><span className="lbl">{t('Expires on')} *</span><input type="date" required value={pe.f.expiresAt} onChange={(e) => setPe({ ...pe, f: { ...pe.f, expiresAt: e.target.value } })} /></label>
              <label className="btn" style={{ gridColumn: '1 / -1' }}><Icon n="upload_file" />{t(busy ? 'Uploading…' : pe.f.fileUrl ? 'Copy attached' : 'Attach a copy')}<input type="file" accept="application/pdf,image/*" hidden onChange={(e) => peFile(e.target.files?.[0])} /></label>
            </>}
            {pe.kind === 'driver' && <>
              <label className="field"><span className="lbl">{t('Training completed on')}</span><input type="date" value={pe.f.trainingCompletedAt} onChange={(e) => setPe({ ...pe, f: { ...pe.f, trainingCompletedAt: e.target.value } })} /></label>
              <label className="field"><span className="lbl">{t('Certificate or reference')}</span><input value={pe.f.trainingRef} onChange={(e) => setPe({ ...pe, f: { ...pe.f, trainingRef: e.target.value } })} /></label>
            </>}
          </div>
          {err && <div className="err" role="alert" style={{ marginTop: 12 }}>{t(err)}</div>}
          <div className="dlg-actions"><button type="button" className="btn" onClick={() => setPe(null)}>{t('Cancel')}</button><button className="btn primary" disabled={busy}>{t('Save')}</button></div>
        </form>}
      </Dialog>
      </>}
    </Shell>
  );
}
