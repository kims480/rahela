'use client';
import { useEffect, useState } from 'react';
import Shell from '../../../components/Shell';
import { api, when } from '../../../lib/api';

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
};
const PROVIDER: Record<string, string> = { twilio: 'Twilio', meta: 'Meta', infobip: 'Infobip', vonage: 'Vonage', unifonic: 'Unifonic', http: 'the local gateway' };
const SOURCE: Record<string, string> = { saved: 'Saved here', server: 'From server file', default: 'Default', unset: '' };

export default function Settings() {
  const [groups, setGroups] = useState<Group[]>([]);
  const [status, setStatus] = useState<Record<string, string>>({});
  const [open, setOpen] = useState('messaging');
  const [draft, setDraft] = useState<Record<string, string | boolean | null>>({});
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [test, setTest] = useState({ phone: '', channel: '' });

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
      setMsg({ ok: true, text: r.changed.length ? `Saved ${r.changed.length} setting${r.changed.length > 1 ? 's' : ''}. Takes effect within 15 seconds.` : 'Nothing changed.' });
    } catch (e: any) { setMsg({ ok: false, text: e.message }); } finally { setBusy(false); }
  };

  const sendTest = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setMsg(null);
    try {
      const phone = test.phone.startsWith('+') ? test.phone.replace(/\s/g, '') : `+968${test.phone.replace(/\D/g, '')}`;
      const r = await api('/admin/settings/test/messaging', { method: 'POST', body: { phone, ...(test.channel ? { channel: test.channel } : {}) } });
      setMsg({ ok: true, text: r.provider === 'log' ? 'Logged only: no provider is switched on for this channel. Choose one above to send for real.' : `Sent by ${r.channel === 'sms' ? 'SMS' : 'WhatsApp'} through ${PROVIDER[r.provider] ?? r.provider} to ${phone}.` });
    } catch (e: any) { setMsg({ ok: false, text: `Not sent: ${e.message}` }); } finally { setBusy(false); }
  };

  return (
    <Shell area="ops" title="Settings" sub="Integrations the platform uses. Only admins can see or change these, and every change is in the audit log.">
      <div className="row">
        <nav className="card" style={{ flex: '0 1 280px', padding: 8, display: 'flex', flexDirection: 'column', gap: 2, alignSelf: 'flex-start' }}>
          {groups.map((x) => {
            const [label, tone] = STATE[x.id]?.[status[x.id]] ?? ['', 'muted'];
            return (
              <button key={x.id} onClick={() => { setOpen(x.id); setDraft({}); setMsg(null); }}
                style={{ textAlign: 'left', border: 0, borderRadius: 10, padding: '12px 12px', background: open === x.id ? 'var(--soft)' : 'transparent', display: 'flex', flexDirection: 'column', gap: 6 }}>
                <b style={{ fontSize: 14 }}>{x.title}</b>
                {label && <span className={`badge b-${tone}`} style={{ alignSelf: 'flex-start' }}>{label}</span>}
              </button>
            );
          })}
        </nav>

        {g && (
          <section className="card grow" style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div>
              <h2 style={{ fontSize: 19 }}>{g.title}</h2>
              <span className="sub">{g.description}</span>
              {!g.ready && <div className="banner" style={{ marginTop: 10 }}>The app does not use these yet. You can save them now.</div>}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
              {shown.map((f) => [
                f.section && (
                  <h3 key={`${f.key}-h`} className="set-sec">{f.section}</h3>
                ),
                <div key={f.key} className="field" style={f.type === 'boolean' ? { gridColumn: '1 / -1' } : undefined}>
                  <label className="lbl" htmlFor={f.key} style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <span>{f.label}</span>
                    <span style={{ fontWeight: 500 }}>{SOURCE[f.source]}</span>
                  </label>
                  {f.type === 'select' && (
                    <select id={f.key} value={String(val(f) ?? '')} onChange={(e) => set(f.key, e.target.value)}>
                      {f.options!.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                  )}
                  {f.type === 'text' && (
                    <input id={f.key} value={String(val(f) ?? '')} placeholder={f.placeholder} autoComplete="off" onChange={(e) => set(f.key, e.target.value)} />
                  )}
                  {f.type === 'secret' && (
                    <input id={f.key} type="password" autoComplete="new-password" value={String(draft[f.key] ?? '')}
                      placeholder={f.isSet ? `${f.hint} · leave blank to keep` : 'Not set'} onChange={(e) => set(f.key, e.target.value)} />
                  )}
                  {f.type === 'boolean' && (
                    <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14 }}>
                      <input id={f.key} type="checkbox" style={{ width: 18, height: 18 }} checked={!!val(f)} onChange={(e) => set(f.key, e.target.checked)} />
                      {val(f) ? 'On: everyone signs in with 123456 and no codes are sent' : 'Off: real codes are sent by WhatsApp or SMS'}
                    </label>
                  )}
                  {f.help && <span className="sub" style={{ fontSize: 12 }}>{f.help}</span>}
                  {f.source === 'saved' && f.type !== 'boolean' && (
                    <a href="#" className="sub" style={{ fontSize: 12 }} onClick={(e) => { e.preventDefault(); set(f.key, null); }}>
                      {draft[f.key] === null ? 'Will use the server value after saving' : `Saved ${when(f.updatedAt)} · use server value`}
                    </a>
                  )}
                </div>,
              ])}
            </div>

            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <button className="btn primary" disabled={!dirty || busy} onClick={save}>Save changes</button>
              {dirty && <button className="btn" disabled={busy} onClick={() => setDraft({})}>Discard</button>}
              {msg && <span className={msg.ok ? 'sub' : 'err'} role="status">{msg.text}</span>}
            </div>

            {g.id === 'messaging' && (
              <form onSubmit={sendTest} style={{ borderTop: '1px solid var(--line)', paddingTop: 18, display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                <div className="field" style={{ flex: '1 1 220px' }}>
                  <label className="lbl" htmlFor="tphone">Send a test message to</label>
                  <input id="tphone" placeholder="Mobile, e.g. 9123 4567" value={test.phone} onChange={(e) => setTest({ ...test, phone: e.target.value })} required />
                </div>
                <div className="field" style={{ flex: '0 1 200px' }}>
                  <label className="lbl" htmlFor="tch">Channel</label>
                  <select id="tch" value={test.channel} onChange={(e) => setTest({ ...test, channel: e.target.value })}>
                    <option value="">Normal order</option><option value="whatsapp">WhatsApp</option><option value="sms">SMS</option>
                  </select>
                </div>
                <button className="btn" disabled={busy || dirty} title={dirty ? 'Save first' : undefined}>Send test</button>
              </form>
            )}
          </section>
        )}
      </div>
    </Shell>
  );
}
