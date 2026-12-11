'use client';
import { useEffect, useRef, useState } from 'react';
import Dialog from '../../../components/Dialog';
import Shell, { Icon } from '../../../components/Shell';
import { api, fileUrl, upload, when } from '../../../lib/api';
import { useLang } from '../../../lib/i18n';

const KINDS: [string, string][] = [['', 'All'], ['document', 'Documents'], ['pod', 'Proof of delivery'], ['milestone', 'Milestone photos'], ['cargo', 'Cargo photos'], ['unlinked', 'Not used']];
const size = (b: number) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

/** Every uploaded file (documents, signatures, photos): where it is used, open, upload, and remove unused ones. */
export default function Files() {
  const { t } = useLang();
  const [d, setD] = useState<{ totals: any; files: any[] } | null>(null);
  const [kind, setKind] = useState('');
  const [q, setQ] = useState('');
  const [del, setDel] = useState<any>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const load = () => api(`/ops/files?kind=${kind}&q=${encodeURIComponent(q)}`).then(setD).catch((e) => setMsg(e.message));
  useEffect(() => { const h = setTimeout(load, 200); return () => clearTimeout(h); }, [kind, q]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Shell area="ops" title="Files" sub="Documents, delivery signatures and photos stored by the platform. Files in use cannot be deleted."
      actions={<><input ref={input} type="file" hidden accept="image/png,image/jpeg,image/webp,application/pdf"
        onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { await upload(f); load(); } catch (x: any) { setMsg(x.message); } e.target.value = ''; }} />
        <button className="btn primary" onClick={() => input.current?.click()}><Icon n="upload" />{t('Upload')}</button></>}>
      <div className="kpis">
        <div className="card kpi"><span className="l">{t('Files')}</span><span className="v">{d?.totals.count ?? '–'}</span></div>
        <div className="card kpi"><span className="l">{t('Storage used')}</span><span className="v">{d ? size(d.totals.bytes) : '–'}</span></div>
        <div className="card kpi"><span className="l">{t('Not used by any record')}</span><span className="v">{d?.totals.unlinked ?? '–'}</span></div>
      </div>
      <section className="card" style={{ marginTop: 16 }}>
        <div className="sec-h" style={{ flexWrap: 'wrap' }}>
          <div className="chips">{KINDS.map(([k, l]) => <button key={k} className={`chip ${kind === k ? 'on' : ''}`} onClick={() => setKind(k)}>{t(l)}</button>)}</div>
          <input aria-label={t('Search')} placeholder={t('Search by reference, plate or company')} value={q} onChange={(e) => setQ(e.target.value)} style={{ height: 40, maxWidth: 320 }} />
        </div>
        {msg && <div className="err" role="alert" style={{ padding: '0 20px 10px' }}>{t(msg)}</div>}
        <div className="files">
          {d?.files.map((f) => (
            <div className="file" key={f.name}>
              <a className="thumb" href={fileUrl(f.url)} target="_blank" rel="noreferrer" style={f.type === 'image' ? { backgroundImage: `url(${fileUrl(f.url)})` } : undefined} aria-label={t('Open')}>
                {f.type !== 'image' && <Icon n={f.type === 'pdf' ? 'picture_as_pdf' : 'draft'} />}
              </a>
              <div className="meta">
                <b title={f.linkedTo[0]?.label ?? f.name}>{f.linkedTo[0]?.label ?? t('Not used')}</b>
                <span className="sub">{size(f.size)} · {when(f.modifiedAt)}</span>
                {f.linkedTo.length > 1 && <span className="sub">{t('+{n} more uses', { n: f.linkedTo.length - 1 })}</span>}
              </div>
              <div className="acts">
                {f.linkedTo[0] ? <a className="link" href={f.linkedTo[0].href}>{t('View record')}</a> : <span />}
                <span>
                  <a className="btn icon" href={fileUrl(f.url)} target="_blank" rel="noreferrer" aria-label={t('Open')} title={t('Open')}><Icon n="open_in_new" /></a>
                  {!f.linkedTo.length && <button className="btn icon danger" aria-label={t('Delete')} title={t('Delete')} onClick={() => setDel(f)}><Icon n="delete" /></button>}
                </span>
              </div>
            </div>
          ))}
          {d && !d.files.length && <div className="empty" style={{ gridColumn: '1 / -1' }}>{t('No files here.')}</div>}
        </div>
      </section>
      <Dialog open={!!del} onClose={() => setDel(null)} title={t('Delete this file?')}>
        <p className="sub" style={{ margin: 0 }}>{t('No record uses it. This cannot be undone.')}</p>
        <div className="dlg-actions">
          <button className="btn" onClick={() => setDel(null)}>{t('Cancel')}</button>
          <button className="btn primary danger" onClick={async () => { try { await api(`/ops/files/${del.name}`, { method: 'DELETE' }); load(); } catch (e: any) { setMsg(e.message); } setDel(null); }}>{t('Delete')}</button>
        </div>
      </Dialog>
    </Shell>
  );
}
