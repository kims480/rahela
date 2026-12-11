'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Dialog from '../../../components/Dialog';
import Shell, { Icon } from '../../../components/Shell';
import { api, omr, when } from '../../../lib/api';
import { useLang } from '../../../lib/i18n';

type Field = { key: string; label: string; type: string; options?: string[]; ref?: string; required?: boolean; create?: boolean; edit?: boolean; list?: boolean };
type Entity = { id: string; label: string; plural: string; icon: string; fields: Field[]; canCreate: boolean; remove: { mode: string; label?: string }; blockedSoft: string | null };

const words = (s: string) => s.split('_').map((w) => w[0] + w.slice(1).toLowerCase()).join(' ');

/** Super-admin data manager: every core record, with create, edit and delete (or archive). */
export default function DataManager() {
  const { t } = useLang();
  const [schema, setSchema] = useState<Entity[]>([]);
  const [cur, setCur] = useState('companies');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [res, setRes] = useState<{ rows: any[]; total: number; limit: number } | null>(null);
  const [edit, setEdit] = useState<any | null>(null); // {} = new
  const [del, setDel] = useState<any | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const e = schema.find((x) => x.id === cur);

  useEffect(() => { api('/ops/data').then(setSchema).catch((x) => setMsg(x.message)); }, []);
  const load = useCallback(() => {
    api(`/ops/data/${cur}?page=${page}&q=${encodeURIComponent(q)}`).then(setRes).catch((x) => setMsg(x.message));
  }, [cur, page, q]);
  useEffect(() => { const h = setTimeout(load, q ? 250 : 0); return () => clearTimeout(h); }, [load, q]);

  const cols = useMemo(() => e?.fields.filter((f) => f.list) ?? [], [e]);
  const cell = (f: Field, r: any) => {
    const v = r[f.key];
    if (f.type === 'ref') return r._refs?.[f.key] ?? (v ? '…' + String(v).slice(-6) : '—');
    if (v == null || v === '') return '—';
    if (f.type === 'bool') return v ? <Icon n="check_circle" className="ok" /> : <Icon n="block" className="muted" />;
    if (f.type === 'date') return when(v);
    if (f.type === 'decimal' && /OMR/.test(f.label)) return omr(v);
    if (f.type === 'enum') return <span className="badge b-muted">{t(words(String(v)))}</span>;
    return /city$/i.test(f.key) ? t(String(v)) : String(v);
  };

  return (
    <Shell area="ops" title="Data manager" sub="Super admin: create, edit and remove any record. Financial records are voided or put on hold, never erased. Every change is in the audit log.">
      {(me: any) => me.role !== 'ADMIN' ? <div className="card empty">{t('Only admins can use the data manager.')}</div> : (
        <>
          <div className="chips" role="tablist" style={{ marginBottom: 14 }}>
            {schema.map((x) => (
              <button key={x.id} role="tab" aria-selected={cur === x.id} className={`chip ${cur === x.id ? 'on' : ''}`}
                onClick={() => { setCur(x.id); setPage(1); setQ(''); }}>{cur !== x.id && <Icon n={x.icon} />}{t(x.plural)}</button>
            ))}
          </div>
          <section className="card">
            <div className="sec-h">
              <span>{e ? t(e.plural) : ''} <span className="sub">· {res?.total ?? 0}</span></span>
              <div style={{ display: 'flex', gap: 8, flex: '0 1 420px' }}>
                <input aria-label={t('Search')} placeholder={t('Search')} value={q} onChange={(x) => { setQ(x.target.value); setPage(1); }} style={{ height: 40 }} />
                {e?.canCreate && <button className="btn primary" onClick={() => setEdit({})}><Icon n="add" />{t('New')}</button>}
              </div>
            </div>
            {msg && <div className="err" style={{ padding: '0 20px 10px' }} role="alert">{t(msg)}</div>}
            <div className="scroll"><table>
              <thead><tr>{cols.map((c) => <th key={c.key}>{t(c.label)}</th>)}<th aria-label={t('Actions')} /></tr></thead>
              <tbody>{res?.rows.map((r) => (
                <tr key={r.id}>
                  {cols.map((c, i) => <td key={c.key} style={i === 0 ? { fontWeight: 700 } : undefined}>{cell(c, r)}</td>)}
                  <td style={{ whiteSpace: 'nowrap', textAlign: 'end' }}>
                    <button className="btn icon" aria-label={t('Edit')} title={t('Edit')} onClick={() => setEdit(r)}><Icon n="edit" /></button>
                    <button className="btn icon danger" aria-label={t('Delete')} title={t('Delete')} onClick={() => setDel(r)}><Icon n="delete" /></button>
                  </td>
                </tr>))}
                {res && !res.rows.length && <tr><td colSpan={cols.length + 1} className="empty">{t('Nothing found.')}</td></tr>}
              </tbody>
            </table></div>
            {res && res.total > res.limit && (
              <div className="pager">
                <button className="btn" disabled={page <= 1} onClick={() => setPage(page - 1)}>{t('Previous')}</button>
                <span className="sub">{t('Page {n} of {m}', { n: page, m: Math.ceil(res.total / res.limit) })}</span>
                <button className="btn" disabled={page * res.limit >= res.total} onClick={() => setPage(page + 1)}>{t('Next')}</button>
              </div>
            )}
          </section>
          {e && <EditDialog e={e} rec={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} />}
          {e && <Dialog open={!!del} onClose={() => setDel(null)} title={del ? `${t(e.remove.mode === 'soft' ? 'Archive' : 'Delete')} ${del._label}?` : ''}>
            <p className="sub" style={{ margin: '0 0 18px' }}>
              {e.remove.mode === 'soft' ? t('This record is kept for the books and history. It will be set to: {s}.', { s: t(e.remove.label!) })
                : e.blockedSoft ? t('It is deleted if nothing uses it. If other records use it, it is set to: {s}.', { s: t(e.blockedSoft) })
                : t('This cannot be undone.')}
            </p>
            <div className="dlg-actions">
              <button className="btn" onClick={() => setDel(null)}>{t('Cancel')}</button>
              <button className="btn primary danger" onClick={async () => {
                try { const r = await api(`/ops/data/${cur}/${del.id}`, { method: 'DELETE' }); setMsg(null); setDel(null); load(); setMsg(r.result === 'deleted' ? null : `${del._label}: ${t(r.result)}`); }
                catch (x: any) { setDel(null); setMsg(x.message); }
              }}>{t(e.remove.mode === 'soft' ? 'Archive' : 'Delete')}</button>
            </div>
          </Dialog>}
        </>
      )}
    </Shell>
  );
}

function EditDialog({ e, rec, onClose, onSaved }: { e: Entity; rec: any | null; onClose: () => void; onSaved: () => void }) {
  const { t } = useLang();
  const creating = rec && !rec.id;
  const fields = e.fields.filter((f) => (creating ? f.create !== false : true));
  const [v, setV] = useState<Record<string, any>>({});
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!rec) return;
    setErr(null);
    setV(Object.fromEntries(fields.map((f) => [f.key, rec[f.key] ?? (f.type === 'bool' ? (creating ? true : false) : '')])));
  }, [rec]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = async (x: React.FormEvent) => {
    x.preventDefault(); setBusy(true); setErr(null);
    const body = Object.fromEntries(fields.filter((f) => (creating ? true : f.edit !== false)).map((f) => [f.key, v[f.key]]));
    try { await api(`/ops/data/${e.id}${creating ? '' : `/${rec.id}`}`, { method: creating ? 'POST' : 'PATCH', body }); onSaved(); }
    catch (y: any) { setErr(y.message); } finally { setBusy(false); }
  };
  return (
    <Dialog open={!!rec} onClose={onClose} wide title={creating ? `${t('New')} · ${t(e.label)}` : `${t('Edit')} · ${rec?._label ?? ''}`}>
      <form onSubmit={save}>
        <div className="grid2">
          {fields.map((f) => {
            const ro = !creating && f.edit === false;
            const id = `f-${f.key}`;
            const set = (val: any) => setV({ ...v, [f.key]: val });
            return (
              <label key={f.key} className="field" htmlFor={id} style={f.type === 'text' ? { gridColumn: '1 / -1' } : undefined}>
                <span className="lbl">{t(f.label)}{f.required && !ro ? ' *' : ''}</span>
                {ro ? <input id={id} value={f.type === 'ref' ? rec?._refs?.[f.key] ?? '' : f.type === 'date' && v[f.key] ? new Date(v[f.key]).toLocaleString() : String(v[f.key] ?? '')} disabled />
                  : f.type === 'enum' ? <select id={id} value={v[f.key] ?? ''} onChange={(x) => set(x.target.value)} required={f.required}>
                      {!f.required && <option value="">—</option>}{f.options!.map((o) => <option key={o} value={o}>{t(words(o))}</option>)}</select>
                  : f.type === 'bool' ? <span style={{ display: 'flex', alignItems: 'center', gap: 8, height: 48 }}><input id={id} type="checkbox" checked={!!v[f.key]} onChange={(x) => set(x.target.checked)} />{t(v[f.key] ? 'Yes' : 'No')}</span>
                  : f.type === 'ref' ? <RefPicker id={id} entity={f.ref!} value={v[f.key] ?? ''} label={rec?._refs?.[f.key]} onChange={set} required={f.required} />
                  : f.type === 'text' ? <textarea id={id} value={v[f.key] ?? ''} onChange={(x) => set(x.target.value)} rows={3} style={{ height: 'auto', padding: 12 }} />
                  : f.type === 'date' ? <input id={id} type="datetime-local" value={v[f.key] ? toLocal(v[f.key]) : ''} onChange={(x) => set(x.target.value ? new Date(x.target.value).toISOString() : '')} required={f.required} />
                  : <input id={id} type={['decimal', 'number', 'int'].includes(f.type) ? 'number' : f.type === 'email' ? 'email' : 'text'} step={f.type === 'int' ? 1 : 'any'}
                      value={v[f.key] ?? ''} onChange={(x) => set(x.target.value)} required={f.required} dir={f.type === 'phone' || f.type === 'email' ? 'ltr' : undefined} />}
              </label>
            );
          })}
        </div>
        {err && <div className="err" role="alert" style={{ marginTop: 12 }}>{t(err)}</div>}
        <div className="dlg-actions">
          <button type="button" className="btn" onClick={onClose}>{t('Cancel')}</button>
          <button className="btn primary" disabled={busy}>{t(creating ? 'Create' : 'Save')}</button>
        </div>
      </form>
    </Dialog>
  );
}

const toLocal = (iso: string) => { const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };

/** Searchable select for a linked record. */
function RefPicker({ id, entity, value, label, onChange, required }: { id: string; entity: string; value: string; label?: string; onChange: (v: string) => void; required?: boolean }) {
  const [opts, setOpts] = useState<{ id: string; label: string }[]>([]);
  useEffect(() => { api(`/ops/data/${entity}/options`).then(setOpts).catch(() => undefined); }, [entity]);
  const all = value && !opts.some((o) => o.id === value) ? [{ id: value, label: label ?? value }, ...opts] : opts;
  return (
    <select id={id} value={value} onChange={(x) => onChange(x.target.value)} required={required}>
      <option value="">—</option>
      {all.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
    </select>
  );
}
