'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import Dialog from '../../../components/Dialog';
import Shell, { Icon } from '../../../components/Shell';
import { API_URL, api, when } from '../../../lib/api';
import { useLang } from '../../../lib/i18n';

const PRESETS: [string, string, string[], boolean][] = [
  ['Ministry of Transport', 'Ministry of Transport, Communications and IT', ['trucks', 'tracking', 'invoices', 'shipments'], false],
  ['AI agent (MCP)', 'AI assistant', ['track', 'estimate'], false],
];
const blank = { name: '', organization: '', contactEmail: '', scopes: [] as string[], ipAllowList: '', rateLimit: 60, personalData: false };

/** API keys for the Ministry, partners and AI agents, with limits and a log of every call. */
export default function Integrations() {
  const { t } = useLang();
  const [d, setD] = useState<{ scopes: { id: string; label: string }[]; clients: any[] } | null>(null);
  const [calls, setCalls] = useState<any[]>([]);
  const [only, setOnly] = useState<string>('');
  const [form, setForm] = useState<typeof blank | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [key, setKey] = useState<{ key: string; name: string } | null>(null);
  const [confirm, setConfirm] = useState<{ c: any; what: 'revoke' | 'rotate' } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = () => { api('/ops/api-clients').then(setD); api(`/ops/api-clients/calls?limit=100${only ? `&clientId=${only}` : ''}`).then(setCalls); };
  useEffect(() => { load(); }, [only]); // eslint-disable-line react-hooks/exhaustive-deps
  const base = API_URL.replace(/\/api\/v1$/, '');

  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(null);
    const body = { ...form!, contactEmail: form!.contactEmail || undefined, rateLimit: Number(form!.rateLimit),
      ipAllowList: form!.ipAllowList.split(/[\s,]+/).filter(Boolean) };
    try {
      if (editId) await api(`/ops/api-clients/${editId}`, { method: 'PATCH', body });
      else { const r = await api('/ops/api-clients', { method: 'POST', body }); setKey({ key: r.key, name: r.client.name }); }
      setForm(null); setEditId(null); load();
    } catch (x: any) { setErr(x.message); }
  };
  const act = async () => {
    const { c, what } = confirm!; setConfirm(null);
    const r = await api(`/ops/api-clients/${c.id}/${what}`, { method: 'POST' });
    if (what === 'rotate') setKey({ key: r.key, name: c.name });
    load();
  };
  const name = new Map(d?.clients.map((c) => [c.id, c.name]));

  return (
    <Shell area="ops" title="Integrations & API" sub="Keys for the Ministry of Transport, partners and AI agents. Read-only, limited by scope, address and rate, and every call is logged."
      actions={<><Link className="btn" href="/developers" target="_blank"><Icon n="menu_book" />{t('API and MCP docs')}</Link>
        <button className="btn primary" onClick={() => { setEditId(null); setErr(null); setForm({ ...blank }); }}><Icon n="key" />{t('New API key')}</button></>}>
      {(me: any) => <>{me.role !== 'ADMIN' ? <div className="card empty">{t('Only admins can manage API keys.')}</div> : (
        <div className="row">
          <section className="card grow">
            <div className="sec-h">{t('API clients')}</div>
            <div className="scroll"><table>
              <thead><tr><th>{t('Client')}</th><th>{t('Access')}</th><th>{t('Limits')}</th><th>{t('Last 24 h')}</th><th>{t('Last used')}</th><th /></tr></thead>
              <tbody>{d?.clients.map((c) => (
                <tr key={c.id} style={c.active ? undefined : { opacity: 0.55 }}>
                  <td><b>{c.name}</b><div className="sub">{c.organization}</div><code className="sub" dir="ltr">{c.keyPrefix}…</code></td>
                  <td><div className="chips" style={{ gap: 4 }}>{c.scopes.map((s: string) => <span key={s} className="badge b-muted">{t(d.scopes.find((x) => x.id === s)?.label ?? s)}</span>)}</div>
                    {c.personalData && <div className="sub"><Icon n="badge" /> {t('Includes driver contact details')}</div>}</td>
                  <td className="sub">{t('{n} per minute', { n: c.rateLimit })}<br />{c.ipAllowList.length ? <span dir="ltr">{c.ipAllowList.join(', ')}</span> : t('Any address')}</td>
                  <td>{t('{n} calls', { n: c.calls24h })}{c.errors24h > 0 && <div className="sub err">{t('{n} refused', { n: c.errors24h })}</div>}</td>
                  <td className="sub">{c.revokedAt ? t('Revoked') : c.lastUsedAt ? when(c.lastUsedAt) : t('Never')}</td>
                  <td style={{ whiteSpace: 'nowrap', textAlign: 'end' }}>
                    <button className="btn icon" title={t('Calls')} aria-label={t('Calls')} onClick={() => setOnly(only === c.id ? '' : c.id)}><Icon n="history" /></button>
                    <button className="btn icon" title={t('Edit')} aria-label={t('Edit')} onClick={() => { setEditId(c.id); setErr(null); setForm({ name: c.name, organization: c.organization, contactEmail: c.contactEmail ?? '', scopes: c.scopes, ipAllowList: c.ipAllowList.join(', '), rateLimit: c.rateLimit, personalData: c.personalData }); }}><Icon n="edit" /></button>
                    <button className="btn icon" title={t('New key')} aria-label={t('New key')} onClick={() => setConfirm({ c, what: 'rotate' })}><Icon n="autorenew" /></button>
                    {c.active && <button className="btn icon danger" title={t('Revoke')} aria-label={t('Revoke')} onClick={() => setConfirm({ c, what: 'revoke' })}><Icon n="block" /></button>}
                  </td>
                </tr>))}
                {d && !d.clients.length && <tr><td colSpan={6} className="empty">{t('No API keys yet. Create one for the Ministry or an AI agent.')}</td></tr>}
              </tbody>
            </table></div>
          </section>
          <section className="card panel">
            <b>{t('Endpoints')}</b>
            <span className="sub">{t('Government data (REST)')}</span><code className="keybox" dir="ltr">{base}/api/v1/gov/…</code>
            <span className="sub">{t('MCP server for AI agents')}</span><code className="keybox" dir="ltr">{base}/api/v1/mcp</code>
            <span className="sub">{t('OpenAPI reference')}</span><a className="link" href={`${base}/api/v1/docs`} target="_blank" rel="noreferrer" dir="ltr">{base}/api/v1/docs</a>
            <span className="sub" style={{ fontSize: 12.5 }}>{t('Driver names and phone numbers are shared only with keys approved for personal data (Oman PDPL).')}</span>
          </section>
          <section className="card" style={{ flex: '1 1 100%' }}>
            <div className="sec-h"><span>{t('Call log')}{only && <> · {name.get(only)} <button className="link" onClick={() => setOnly('')}>{t('Show all')}</button></>}</span></div>
            <div className="scroll"><table>
              <thead><tr><th>{t('When')}</th><th>{t('Client')}</th><th>{t('Request')}</th><th>{t('Result')}</th><th>{t('Rows')}</th><th>{t('Time')}</th><th>{t('Address')}</th></tr></thead>
              <tbody>{calls.map((c) => (
                <tr key={c.id}><td style={{ whiteSpace: 'nowrap' }}>{when(c.at)}</td><td>{c.client?.name}</td>
                  <td dir="ltr" style={{ fontFamily: 'ui-monospace, monospace', fontSize: 12.5 }}>{c.method} {c.path.replace('/api/v1', '')}</td>
                  <td><span className={`badge ${c.status < 300 ? '' : 'b-warn'}`}>{c.status}</span></td><td>{c.rows ?? '—'}</td><td>{c.ms ?? '—'} ms</td><td dir="ltr" className="sub">{c.ip}</td></tr>))}
                {!calls.length && <tr><td colSpan={7} className="empty">{t('No calls yet.')}</td></tr>}
              </tbody>
            </table></div>
          </section>
        </div>
      )}
      <Dialog open={!!form} onClose={() => setForm(null)} wide title={t(editId ? 'Edit API client' : 'New API key')}>
        {form && <form onSubmit={save}>
          {!editId && <div className="chips" style={{ marginBottom: 14 }}>{PRESETS.map(([l, org, scopes, pd]) =>
            <button type="button" key={l} className="chip" onClick={() => setForm({ ...form, name: form.name || t(l), organization: t(org), scopes, personalData: pd })}><Icon n="bolt" />{t(l)}</button>)}</div>}
          <div className="grid2">
            <label className="field"><span className="lbl">{t('Name')} *</span><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label>
            <label className="field"><span className="lbl">{t('Organization')} *</span><input value={form.organization} onChange={(e) => setForm({ ...form, organization: e.target.value })} required /></label>
            <label className="field"><span className="lbl">{t('Technical contact email')}</span><input type="email" dir="ltr" value={form.contactEmail} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} /></label>
            <label className="field"><span className="lbl">{t('Requests per minute')}</span><input type="number" min={1} max={6000} value={form.rateLimit} onChange={(e) => setForm({ ...form, rateLimit: Number(e.target.value) })} /></label>
            <label className="field" style={{ gridColumn: '1 / -1' }}><span className="lbl">{t('Allowed IP addresses (empty = any)')}</span><input dir="ltr" placeholder="185.12.34.56, 185.12.34.57" value={form.ipAllowList} onChange={(e) => setForm({ ...form, ipAllowList: e.target.value })} /></label>
          </div>
          <div className="lbl" style={{ margin: '16px 0 8px' }}>{t('Can read')}</div>
          <div className="chips">{d?.scopes.map((s) => {
            const on = form.scopes.includes(s.id);
            return <button type="button" key={s.id} className={`chip ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => setForm({ ...form, scopes: on ? form.scopes.filter((x) => x !== s.id) : [...form.scopes, s.id] })}>{t(s.label)}</button>;
          })}</div>
          <label style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 16 }}><input type="checkbox" checked={form.personalData} onChange={(e) => setForm({ ...form, personalData: e.target.checked })} />
            <span>{t('Include driver and site-contact names and phone numbers (only if this body needs them by law)')}</span></label>
          {err && <div className="err" role="alert" style={{ marginTop: 12 }}>{t(err)}</div>}
          <div className="dlg-actions"><button type="button" className="btn" onClick={() => setForm(null)}>{t('Cancel')}</button><button className="btn primary" disabled={!form.scopes.length}>{t(editId ? 'Save' : 'Create key')}</button></div>
        </form>}
      </Dialog>
      <Dialog open={!!key} onClose={() => setKey(null)} title={t('Copy the key now')}>
        <p className="sub" style={{ marginTop: 0 }}>{t('This is the only time the key for {n} is shown. Send it to the client over a secure channel.', { n: key?.name ?? '' })}</p>
        <div className="keybox" dir="ltr">{key?.key}</div>
        <div className="dlg-actions"><button className="btn" onClick={() => navigator.clipboard?.writeText(key!.key)}><Icon n="content_copy" />{t('Copy')}</button><button className="btn primary" onClick={() => setKey(null)}>{t('Done')}</button></div>
      </Dialog>
      <Dialog open={!!confirm} onClose={() => setConfirm(null)} title={confirm ? t(confirm.what === 'revoke' ? 'Revoke the key for {n}?' : 'Issue a new key for {n}?', { n: confirm.c.name }) : ''}>
        <p className="sub" style={{ margin: 0 }}>{t(confirm?.what === 'revoke' ? 'Calls with this key stop working at once.' : 'The current key stops working at once and a new one is shown.')}</p>
        <div className="dlg-actions"><button className="btn" onClick={() => setConfirm(null)}>{t('Cancel')}</button><button className="btn primary danger" onClick={act}>{t(confirm?.what === 'revoke' ? 'Revoke' : 'New key')}</button></div>
      </Dialog>
      </>}
    </Shell>
  );
}
