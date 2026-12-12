'use client';
import { useEffect, useState } from 'react';
import Shell from '../../../components/Shell';
import { api, when } from '../../../lib/api';
import { useLang } from '../../../lib/i18n';

type Field = {
  key: string; label: string; type: 'text' | 'secret' | 'select' | 'boolean'; help?: string; placeholder?: string;
  options?: [string, string][]; when?: [string, string[]][]; section?: string; value: string; isSet: boolean; hint?: string; source: 'saved' | 'server' | 'default' | 'unset'; updatedAt?: string;
};
type Group = { id: string; title: string; description: string; ready: boolean; fields: Field[] };

const STATE: Record<string, Record<string, [string, string]>> = {
  messaging: { connected: ['Connected', 'ok'], incomplete: ['Needs details', 'warn'], off: ['Off · log only', 'muted'] },
  signin: { live: ['Real codes', 'ok'], demo: ['Demo codes (123456)', 'warn'] },
  payments: { demo: ['Demo card payments', 'warn'], saved: ['Keys saved', 'info'], incomplete: ['Needs details', 'warn'] },
  push: { saved: ['Keys saved', 'info'], off: ['Not set up', 'muted'] },
  email: { ready: ['Ready', 'ok'], off: ['Not set up', 'muted'] },
  github: { on: ['Sending', 'ok'], incomplete: ['Needs token', 'warn'], off: ['Off', 'muted'] },
  naql: { on: ['Registering on Naql', 'ok'], incomplete: ['Needs details', 'warn'], off: ['Rahelah numbers only', 'muted'] },
  mtcit: { block: ['Blocking missing and expired records', 'ok'], warn: ['Expired records blocked, missing ones warned', 'warn'], off: ['Off', 'muted'] },
};
const PROVIDER: Record<string, string> = { twilio: 'Twilio', meta: 'Meta', infobip: 'Infobip', vonage: 'Vonage', unifonic: 'Unifonic', http: 'the local gateway' };
const SOURCE: Record<string, string> = { saved: 'Saved here', server: 'From server file', default: 'Default', unset: '' };

export default function Settings() {
  const { t } = useLang();
  const [groups, setGroups] = useState<Group[]>([]);
  const [status, setStatus] = useState<Record<string, string>>({});
  const [open, setOpen] = useState(() => (typeof window !== 'undefined' && window.location.hash.slice(1)) || 'messaging');
  const [draft, setDraft] = useState<Record<string, string | boolean | null>>({});
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [test, setTest] = useState({ phone: '', channel: '' });
  const [mailTo, setMailTo] = useState('');

  const apply = (r: any) => { setGroups(r.groups); setStatus(r.status); };
  useEffect(() => { api('/admin/settings').then(apply).catch((e) => setMsg({ ok: false, text: e.message })); }, []);

  const g = groups.find((x) => x.id === open);
  const val = (f: Field) => (f.key in draft ? draft[f.key] : f.type === 'boolean' ? f.value === 'true' : f.value);
  const set = (k: string, v: string | boolean | null) => setDraft({ ...draft, [k]: v });
  const dirty = g ? g.fields.some((f) => f.key in draft) : false;
  const current = (k: string) => { const f = g?.fields.find((x) => x.key === k); return f ? String(val(f) ?? '') : ''; };
  const visible = (f: Field) => !f.when || f.when.some(([k, vs]) => vs.includes(current(k)));
  const shown = g ? g.fields.filter(visible) : [];

  const save = async () => {
    if (!g) return;
    setBusy(true); setMsg(null);
    try {
      const values = Object.fromEntries(Object.entries(draft).filter(([k]) => g.fields.some((f) => f.key === k)));
      const r = await api('/admin/settings', { method: 'PUT', body: { values } });
      apply(r); setDraft({});
      setMsg({ ok: true, text: r.changed.length ? t('Saved {n} setting(s). Takes effect within 15 seconds.', { n: r.changed.length }) : t('Nothing changed.') });
    } catch (e: any) { setMsg({ ok: false, text: e.message }); } finally { setBusy(false); }
  };

  const sendTest = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setMsg(null);
    try {
      const phone = test.phone.startsWith('+') ? test.phone.replace(/\s/g, '') : `+968${test.phone.replace(/\D/g, '')}`;
      const r = await api('/admin/settings/test/messaging', { method: 'POST', body: { phone, ...(test.channel ? { channel: test.channel } : {}) } });
      setMsg({ ok: true, text: r.provider === 'log' ? t('Logged only: no provider is switched on for this channel. Choose one above to send for real.') : t('Sent by {ch} through {p} to {to}.', { ch: t(r.channel === 'sms' ? 'SMS' : 'WhatsApp'), p: t(PROVIDER[r.provider] ?? r.provider), to: phone }) });
    } catch (e: any) { setMsg({ ok: false, text: `${t('Not sent:')} ${t(e.message)}` }); } finally { setBusy(false); }
  };

  const sendMail = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setMsg(null);
    try { await api('/admin/settings/test/email', { method: 'POST', body: { to: mailTo } }); setMsg({ ok: true, text: t('Test email sent to {to}.', { to: mailTo }) }); }
    catch (e: any) { setMsg({ ok: false, text: `${t('Not sent:')} ${t(e.message)}` }); } finally { setBusy(false); }
  };

  return (
    <Shell area="ops" title="Settings" sub="Integrations the platform uses. Only admins can see or change these, and every change is in the audit log.">
      <div className="row">
        <nav className="card" style={{ flex: '0 1 280px', padding: 8, display: 'flex', flexDirection: 'column', gap: 2, alignSelf: 'flex-start' }}>
          {groups.map((x) => {
            const [label, tone] = STATE[x.id]?.[status[x.id]] ?? ['', 'muted'];
            return (
              <button key={x.id} onClick={() => { setOpen(x.id); setDraft({}); setMsg(null); }}
                style={{ textAlign: 'start', border: 0, borderRadius: 10, padding: '12px 12px', background: open === x.id ? 'var(--soft)' : 'transparent', display: 'flex', flexDirection: 'column', gap: 6 }}>
                <b style={{ fontSize: 14 }}>{t(x.title)}</b>
                {label && <span className={`badge b-${tone}`} style={{ alignSelf: 'flex-start' }}>{t(label)}</span>}
              </button>
            );
          })}
        </nav>

        {g && (
          <section className="card grow" style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div>
              <h2 style={{ fontSize: 19 }}>{t(g.title)}</h2>
              <span className="sub">{t(g.description)}</span>
              {!g.ready && <div className="banner" style={{ marginTop: 10 }}>{t('The app does not use these yet. You can save them now.')}</div>}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
              {shown.map((f) => [
                f.section && (
                  <h3 key={`${f.key}-h`} className="set-sec">{t(f.section)}</h3>
                ),
                <div key={f.key} className="field" style={f.type === 'boolean' ? { gridColumn: '1 / -1' } : undefined}>
                  <label className="lbl" htmlFor={f.key} style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <span>{t(f.label)}</span>
                    <span style={{ fontWeight: 500 }}>{SOURCE[f.source] && t(SOURCE[f.source])}</span>
                  </label>
                  {f.type === 'select' && (
                    <select id={f.key} value={String(val(f) ?? '')} onChange={(e) => set(f.key, e.target.value)}>
                      {f.options!.map(([v, l]) => <option key={v} value={v}>{t(l)}</option>)}
                    </select>
                  )}
                  {f.type === 'text' && (
                    <input id={f.key} value={String(val(f) ?? '')} placeholder={f.placeholder} autoComplete="off" onChange={(e) => set(f.key, e.target.value)} />
                  )}
                  {f.type === 'secret' && (
                    <input id={f.key} type="password" autoComplete="new-password" value={String(draft[f.key] ?? '')}
                      placeholder={f.isSet ? `${f.hint} · ${t('leave blank to keep')}` : t('Not set')} onChange={(e) => set(f.key, e.target.value)} />
                  )}
                  {f.type === 'boolean' && (
                    <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14 }}>
                      <input id={f.key} type="checkbox" style={{ width: 18, height: 18 }} checked={!!val(f)} onChange={(e) => set(f.key, e.target.checked)} />
                      {t(val(f) ? 'On: everyone signs in with 123456 and no codes are sent' : 'Off: real codes are sent by WhatsApp or SMS')}
                    </label>
                  )}
                  {f.help && <span className="sub" style={{ fontSize: 12 }}>{t(f.help)}</span>}
                  {f.source === 'saved' && f.type !== 'boolean' && (
                    <a href="#" className="sub" style={{ fontSize: 12 }} onClick={(e) => { e.preventDefault(); set(f.key, null); }}>
                      {draft[f.key] === null ? t('Will use the server value after saving') : `${t('Saved')} ${when(f.updatedAt)} · ${t('use server value')}`}
                    </a>
                  )}
                </div>,
              ])}
            </div>

            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <button className="btn primary" disabled={!dirty || busy} onClick={save}>{t('Save changes')}</button>
              {dirty && <button className="btn" disabled={busy} onClick={() => setDraft({})}>{t('Discard')}</button>}
              {msg && <span className={msg.ok ? 'sub' : 'err'} role="status">{msg.text}</span>}
            </div>

            {g.id === 'email' && (
              <form onSubmit={sendMail} style={{ borderTop: '1px solid var(--line)', paddingTop: 18, display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                <div className="field" style={{ flex: '1 1 260px' }}>
                  <label className="lbl" htmlFor="tmail">{t('Send a test email to')}</label>
                  <input id="tmail" type="email" dir="ltr" value={mailTo} onChange={(e) => setMailTo(e.target.value)} required />
                </div>
                <button className="btn" disabled={busy || dirty} title={dirty ? t('Save first') : undefined}>{t('Send test')}</button>
              </form>
            )}
            {g.id === 'messaging' && (
              <form onSubmit={sendTest} style={{ borderTop: '1px solid var(--line)', paddingTop: 18, display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                <div className="field" style={{ flex: '1 1 220px' }}>
                  <label className="lbl" htmlFor="tphone">{t('Send a test message to')}</label>
                  <input id="tphone" placeholder={t('Mobile, e.g. 9123 4567')} value={test.phone} onChange={(e) => setTest({ ...test, phone: e.target.value })} required />
                </div>
                <div className="field" style={{ flex: '0 1 200px' }}>
                  <label className="lbl" htmlFor="tch">{t('Channel')}</label>
                  <select id="tch" value={test.channel} onChange={(e) => setTest({ ...test, channel: e.target.value })}>
                    <option value="">{t('Normal order')}</option><option value="whatsapp">{t('WhatsApp')}</option><option value="sms">{t('SMS')}</option>
                  </select>
                </div>
                <button className="btn" disabled={busy || dirty} title={dirty ? t('Save first') : undefined}>{t('Send test')}</button>
              </form>
            )}
          </section>
        )}
      </div>
    </Shell>
  );
}
