'use client';
import { useEffect, useState } from 'react';
import Dialog from '../../../../components/Dialog';
import Shell, { Icon } from '../../../../components/Shell';
import { api, CITIES, TRUCK, when } from '../../../../lib/api';
import { useLang } from '../../../../lib/i18n';
import { ACTIVITY, localInput, num } from '../../../../lib/social';

const B_STATUS: Record<string, [string, string]> = { DRAFT: ['Draft', 'muted'], SCHEDULED: ['Scheduled', 'info'], SENDING: ['Sending', 'purple'], SENT: ['Sent', 'ok'], FAILED: ['Not sent', 'warn'] };
const LANGS: [string, string][] = [['ar', 'Arabic'], ['en', 'English'], ['ur', 'Urdu']];
const emptyA = { id: '', name: '', description: '', filters: { activity: 'any', cities: [] as string[], languages: [] as string[], truckTypes: [] as string[] } };
const emptyB = { name: '', audienceId: '', campaignId: '', template: '', templateAr: '', templateUr: '', params: ['{name}', '', '{link}'] };

/** WhatsApp offers: audiences of opted-in shippers (kept in our database) and template broadcasts with a one-tap opt-out. */
export default function Audiences() {
  const { t } = useLang();
  const [aud, setAud] = useState<any[] | null>(null);
  const [bc, setBc] = useState<any[]>([]);
  const [camps, setCamps] = useState<any[]>([]);
  const [ea, setEa] = useState<typeof emptyA | null>(null);
  const [size, setSize] = useState<{ optedIn: number; all: number } | null>(null);
  const [eb, setEb] = useState<typeof emptyB | null>(null);
  const [send, setSend] = useState<any>(null);
  const [at, setAt] = useState(localInput(new Date(Date.now() + 3_600_000)));
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = () => { api('/ops/social/audiences').then(setAud).catch((e) => setErr(e.message)); api('/ops/social/broadcasts').then(setBc).catch(() => undefined); };
  useEffect(() => { load(); api('/ops/social/campaigns').then(setCamps).catch(() => undefined); }, []);
  useEffect(() => { if (!ea) return; const h = setTimeout(() => api('/ops/social/audiences/preview', { method: 'POST', body: { filters: ea.filters } }).then(setSize).catch(() => setSize(null)), 250); return () => clearTimeout(h); }, [ea]);
  const toggle = (k: 'cities' | 'languages' | 'truckTypes', v: string) => ea && setEa({ ...ea, filters: { ...ea.filters, [k]: ea.filters[k].includes(v) ? ea.filters[k].filter((x) => x !== v) : [...ea.filters[k], v] } });
  const run = async (f: () => Promise<unknown>, ok?: string) => { setBusy(true); setErr(null); setMsg(null); try { await f(); if (ok) setMsg(ok); load(); } catch (e: any) { setErr(e.message); } finally { setBusy(false); } };
  const describe = (f: any) => [t(ACTIVITY.find(([k]) => k === (f.activity ?? 'any'))?.[1] ?? ''), f.cities?.length && f.cities.map((c: string) => t(c)).join(', '), f.languages?.length && f.languages.map((l: string) => t(LANGS.find(([k]) => k === l)?.[1] ?? l)).join(', '), f.truckTypes?.length && f.truckTypes.map((x: string) => t(TRUCK[x] ?? x)).join(', ')].filter(Boolean).join(' · ');

  return (
    <Shell area="ops" title="WhatsApp offers" sub="Send approved WhatsApp templates to groups of shippers who agreed to receive offers. Every message has a one-tap opt-out; numbers never leave our system except to the WhatsApp provider."
      actions={<><button className="btn" onClick={() => { setErr(null); setEa(structuredClone(emptyA)); }}><Icon n="group_add" />{t('New audience')}</button>
        <button className="btn primary" disabled={!aud?.length} onClick={() => { setErr(null); setEb({ ...emptyB, audienceId: aud?.[0]?.id ?? '' }); }}><Icon n="send" />{t('New offer')}</button></>}>
      {msg && <div className="ok-line" role="status" style={{ marginBottom: 10 }}>✓ {msg}</div>}
      {err && !ea && !eb && <div className="err" role="alert" style={{ marginBottom: 10 }}>{t(err)}</div>}
      <div className="sm-note"><Icon n="policy" /><span>{t('Meta bills each marketing message, and only approved MARKETING templates can be sent. Shippers opt in at sign-up or in their account settings.')}</span></div>

      <section className="card" style={{ marginTop: 14 }}>
        <div className="sec-h">{t('Audiences')}</div>
        <div className="scroll"><table>
          <thead><tr><th>{t('Audience')}</th><th>{t('Who')}</th><th className="r">{t('Opted in')}</th><th className="r">{t('All matching')}</th><th /></tr></thead>
          <tbody>{(aud ?? []).map((a) => (
            <tr key={a.id}><td><b>{a.name}</b>{a.description && <div className="sub">{a.description}</div>}</td><td>{describe(a.filters)}</td>
              <td className="r"><b>{num(a.size.optedIn)}</b></td><td className="r">{num(a.size.all)}</td>
              <td className="r"><button className="btn icon" aria-label={t('Edit')} title={t('Edit')} onClick={() => { setErr(null); setEa({ ...structuredClone(emptyA), ...a, description: a.description ?? '', filters: { ...emptyA.filters, ...a.filters } }); }}><Icon n="edit" /></button></td></tr>))}
            {aud && !aud.length && <tr><td colSpan={5} className="empty">{t('No audiences yet. Start with “All shippers”.')}</td></tr>}
          </tbody></table></div>
      </section>

      <section className="card" style={{ marginTop: 16 }}>
        <div className="sec-h">{t('Offers sent')}</div>
        <div className="scroll"><table>
          <thead><tr><th>{t('Offer')}</th><th>{t('Audience')}</th><th>{t('Template')}</th><th>{t('Status')}</th><th className="r">{t('Delivered')}</th><th className="r">{t('Failed')}</th><th>{t('When')}</th><th /></tr></thead>
          <tbody>{bc.map((b) => (
            <tr key={b.id}><td><b>{b.name}</b><div className="sub">{b.campaign?.name ?? t('No campaign')}</div></td><td>{b.audience.name}</td><td><code dir="ltr">{b.template}</code></td>
              <td><span className={`badge b-${B_STATUS[b.status]?.[1]}`}>{t(B_STATUS[b.status]?.[0] ?? b.status)}</span></td>
              <td className="r">{num(b.sent)}</td><td className="r">{num(b.failed)}</td><td style={{ whiteSpace: 'nowrap' }}>{when(b.sentAt ?? b.scheduledAt ?? b.createdAt)}</td>
              <td className="r" style={{ whiteSpace: 'nowrap' }}>{(b.status === 'DRAFT' || b.status === 'SCHEDULED' || b.status === 'FAILED') && <button className="btn" onClick={() => setSend(b)}><Icon n="send" />{t('Send')}</button>}
                {(b.status === 'DRAFT' || b.status === 'SCHEDULED') && <button className="btn icon danger" aria-label={t('Delete')} title={t('Delete')} onClick={() => run(() => api(`/ops/social/broadcasts/${b.id}`, { method: 'DELETE' }))}><Icon n="delete" /></button>}</td></tr>))}
            {!bc.length && <tr><td colSpan={8} className="empty">{t('No offers sent yet.')}</td></tr>}
          </tbody></table></div>
      </section>

      <Dialog open={!!ea} onClose={() => setEa(null)} title={t(ea?.id ? 'Edit audience' : 'New audience')}>
        {ea && <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="field"><label className="lbl" htmlFor="an">{t('Name')}</label><input id="an" value={ea.name} onChange={(e) => setEa({ ...ea, name: e.target.value })} placeholder={t('e.g. Sohar shippers who stopped booking')} /></div>
          <div className="field"><label className="lbl" htmlFor="aa">{t('Activity')}</label><select id="aa" value={ea.filters.activity} onChange={(e) => setEa({ ...ea, filters: { ...ea.filters, activity: e.target.value } })}>{ACTIVITY.map(([k, l]) => <option key={k} value={k}>{t(l)}</option>)}</select></div>
          <div className="field"><span className="lbl">{t('Company city (none = all)')}</span><div className="chips">{CITIES.map((c) => <button type="button" key={c} className={`chip ${ea.filters.cities.includes(c) ? 'on' : ''}`} onClick={() => toggle('cities', c)}>{t(c)}</button>)}</div></div>
          <div className="field"><span className="lbl">{t('Language (none = all)')}</span><div className="chips">{LANGS.map(([k, l]) => <button type="button" key={k} className={`chip ${ea.filters.languages.includes(k) ? 'on' : ''}`} onClick={() => toggle('languages', k)}>{t(l)}</button>)}</div></div>
          <div className="field"><span className="lbl">{t('Has booked (none = any)')}</span><div className="chips">{Object.keys(TRUCK).map((k) => <button type="button" key={k} className={`chip ${ea.filters.truckTypes.includes(k) ? 'on' : ''}`} onClick={() => toggle('truckTypes', k)}>{t(TRUCK[k])}</button>)}</div></div>
          <div className="sm-size"><b>{size ? num(size.optedIn) : '–'}</b> {t('opted in will receive offers')}<span className="sub"> · {t('{n} shippers match in total', { n: size ? num(size.all) : '–' })}</span></div>
          {err && <span className="err">{t(err)}</span>}
          <div className="dlg-actions">
            {ea.id && <button className="btn text danger" style={{ marginInlineEnd: 'auto' }} onClick={() => run(async () => { await api(`/ops/social/audiences/${ea.id}`, { method: 'DELETE' }); setEa(null); })}>{t('Delete')}</button>}
            <button className="btn" onClick={() => setEa(null)}>{t('Cancel')}</button>
            <button className="btn primary" disabled={ea.name.trim().length < 2 || busy} onClick={() => run(async () => { const body = { name: ea.name, description: ea.description || null, filters: ea.filters }; if (ea.id) await api(`/ops/social/audiences/${ea.id}`, { method: 'PATCH', body }); else await api('/ops/social/audiences', { method: 'POST', body }); setEa(null); })}>{t('Save')}</button>
          </div>
        </div>}
      </Dialog>

      <Dialog open={!!eb} onClose={() => setEb(null)} wide title={t('New WhatsApp offer')}>
        {eb && <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="grid2" style={{ gap: 12 }}>
            <div className="field"><label className="lbl" htmlFor="bn">{t('Name (only you see it)')}</label><input id="bn" value={eb.name} onChange={(e) => setEb({ ...eb, name: e.target.value })} /></div>
            <div className="field"><label className="lbl" htmlFor="ba">{t('Audience')}</label><select id="ba" value={eb.audienceId} onChange={(e) => setEb({ ...eb, audienceId: e.target.value })}>{(aud ?? []).map((a) => <option key={a.id} value={a.id}>{a.name} · {t('{n} opted in', { n: a.size.optedIn })}</option>)}</select></div>
            <div className="field"><label className="lbl" htmlFor="bc">{t('Campaign')}</label><select id="bc" value={eb.campaignId} onChange={(e) => setEb({ ...eb, campaignId: e.target.value })}><option value="">{t('No campaign')}</option>{camps.filter((c) => c.active).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
            <div className="field"><label className="lbl" htmlFor="bt">{t('Template (English)')}</label><input id="bt" dir="ltr" value={eb.template} onChange={(e) => setEb({ ...eb, template: e.target.value })} placeholder="rahelah_offer" /></div>
            <div className="field"><label className="lbl" htmlFor="bta">{t('Template (Arabic, optional)')}</label><input id="bta" dir="ltr" value={eb.templateAr} onChange={(e) => setEb({ ...eb, templateAr: e.target.value })} placeholder="rahelah_offer_ar" /></div>
            <div className="field"><label className="lbl" htmlFor="btu">{t('Template (Urdu, optional)')}</label><input id="btu" dir="ltr" value={eb.templateUr} onChange={(e) => setEb({ ...eb, templateUr: e.target.value })} placeholder="rahelah_offer_ur" /></div>
          </div>
          <div className="field"><span className="lbl">{t('Template variables')}</span>
            {eb.params.map((v, i) => (
              <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'center' }}><code style={{ width: 42 }}>{`{{${i + 1}}}`}</code>
                <input aria-label={`{{${i + 1}}}`} value={v} onChange={(e) => setEb({ ...eb, params: eb.params.map((x, j) => (j === i ? e.target.value : x)) })} />
                {eb.params.length > 1 && <button className="btn icon" aria-label={t('Remove')} onClick={() => setEb({ ...eb, params: eb.params.filter((_, j) => j !== i) })}><Icon n="close" /></button>}</div>))}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              {eb.params.length < 10 && <button type="button" className="btn text" onClick={() => setEb({ ...eb, params: [...eb.params, ''] })}><Icon n="add" />{t('Add variable')}</button>}
              <span className="sub">{t('Fill-ins: {name} first name · {link} tracked link · {code} campaign promo code · {optout} stop link')}</span></div></div>
          {err && <span className="err">{t(err)}</span>}
          <div className="dlg-actions">
            <button className="btn" onClick={() => setEb(null)}>{t('Cancel')}</button>
            <button className="btn primary" disabled={eb.name.trim().length < 2 || eb.template.trim().length < 2 || !eb.audienceId || busy}
              onClick={() => run(async () => { await api('/ops/social/broadcasts', { method: 'POST', body: { ...eb, campaignId: eb.campaignId || null } }); setEb(null); }, t('Offer saved as a draft. Send it from the list.'))}>{t('Save offer')}</button>
          </div>
        </div>}
      </Dialog>

      <Dialog open={!!send} onClose={() => setSend(null)} title={t('Send “{name}”?', { name: send?.name ?? '' })}>
        {send && <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p className="sub" style={{ margin: 0 }}>{t('It goes to every opted-in shipper in “{a}” who has not received it yet. Each message is billed by Meta.', { a: send.audience.name })}</p>
          <div className="dlg-actions" style={{ flexWrap: 'wrap' }}>
            <span className="sm-sched" style={{ marginInlineEnd: 'auto' }}><input type="datetime-local" aria-label={t('Send at')} value={at} onChange={(e) => setAt(e.target.value)} />
              <button className="btn" disabled={busy} onClick={() => run(async () => { await api(`/ops/social/broadcasts/${send.id}/schedule`, { method: 'POST', body: { at: new Date(at).toISOString() } }); setSend(null); }, t('Scheduled.'))}><Icon n="schedule_send" />{t('Schedule')}</button></span>
            <button className="btn" onClick={() => setSend(null)}>{t('Cancel')}</button>
            <button className="btn primary" disabled={busy} onClick={() => run(async () => { const r = await api(`/ops/social/broadcasts/${send.id}/send`, { method: 'POST' }); setSend(null); setMsg(t('{s} delivered, {f} failed.', { s: r.sent, f: r.failed })); })}><Icon n="send" />{t('Send now')}</button>
          </div>
        </div>}
      </Dialog>
    </Shell>
  );
}
