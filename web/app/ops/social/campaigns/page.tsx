'use client';
import { useEffect, useState } from 'react';
import Dialog from '../../../../components/Dialog';
import Shell, { Icon } from '../../../../components/Shell';
import { api, day, omr } from '../../../../lib/api';
import { useLang } from '../../../../lib/i18n';
import { NET_NAME, NETS, NetIcon, num, OBJECTIVES } from '../../../../lib/social';

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://rahela.dandywaves.com';
const empty = { id: '', name: '', slug: '', objective: 'SIGNUPS', landing: '/', startsAt: '', endsAt: '', budget: '', notes: '', active: true };

/** Campaigns: tracked links per network and what each campaign brought in (clicks, sign-ups, shipments, revenue). */
export default function Campaigns() {
  const { t } = useLang();
  const [rows, setRows] = useState<any[] | null>(null);
  const [edit, setEdit] = useState<typeof empty | null>(null);
  const [links, setLinks] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState('');
  const load = () => api('/ops/social/campaigns').then(setRows).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);
  const save = async () => {
    if (!edit) return;
    const body = { name: edit.name, slug: edit.slug || undefined, objective: edit.objective, landing: edit.landing || '/', startsAt: edit.startsAt ? new Date(edit.startsAt).toISOString() : null,
      endsAt: edit.endsAt ? new Date(edit.endsAt).toISOString() : null, budget: edit.budget === '' ? null : Number(edit.budget), notes: edit.notes || null, active: edit.active };
    try { if (edit.id) await api(`/ops/social/campaigns/${edit.id}`, { method: 'PATCH', body }); else await api('/ops/social/campaigns', { method: 'POST', body }); setEdit(null); load(); }
    catch (e: any) { setErr(e.message); }
  };
  const copy = (s: string) => { navigator.clipboard?.writeText(s); setCopied(s); setTimeout(() => setCopied(''), 1500); };
  const total = (k: string) => (rows ?? []).reduce((a, r) => a + (r[k] ?? 0), 0);
  return (
    <Shell area="ops" title="Campaigns" sub="Each campaign gets tracked links for every network. Sign-ups, shipments and revenue are counted for the shippers who came through them or used its promo codes."
      actions={<button className="btn primary" onClick={() => { setErr(null); setEdit({ ...empty }); }}><Icon n="add" />{t('New campaign')}</button>}>
      {err && <div className="err" role="alert" style={{ marginBottom: 10 }}>{t(err)}</div>}
      <div className="kpis">
        <div className="card kpi"><span className="l">{t('Link clicks')}</span><span className="v">{num(total('clicks'))}</span></div>
        <div className="card kpi"><span className="l">{t('Sign-ups')}</span><span className="v">{num(total('signups'))}</span></div>
        <div className="card kpi"><span className="l">{t('Shipments booked')}</span><span className="v">{num(total('shipments'))}</span></div>
        <div className="card kpi"><span className="l">{t('Revenue (before VAT)')}</span><span className="v">{omr(total('revenue'))}</span><span className="n">{t('{d} given in discounts', { d: omr(total('discounts')) })}</span></div>
      </div>
      <section className="card" style={{ marginTop: 16 }}>
        <div className="scroll"><table>
          <thead><tr><th>{t('Campaign')}</th><th>{t('Dates')}</th><th className="r">{t('Reach')}</th><th className="r">{t('Clicks')}</th><th className="r">{t('Sign-ups')}</th><th className="r">{t('Shipments')}</th><th className="r">{t('Revenue')}</th><th className="r">{t('Cost per sign-up')}</th><th /></tr></thead>
          <tbody>{(rows ?? []).map((c) => (
            <tr key={c.id} style={c.active ? undefined : { opacity: .6 }}>
              <td><b>{c.name}</b> {!c.active && <span className="badge b-muted">{t('Ended')}</span>}
                <div className="sub">{t(OBJECTIVES.find(([k]) => k === c.objective)?.[1] ?? c.objective)}{c.codes.length ? ` · ${c.codes.join(', ')}` : ''}</div></td>
              <td style={{ whiteSpace: 'nowrap' }}>{c.startsAt ? day(c.startsAt) : '–'}{c.endsAt ? ` – ${day(c.endsAt)}` : ''}</td>
              <td className="r">{num(c.reach)}</td><td className="r">{num(c.clicks)}</td><td className="r">{num(c.signups)}</td><td className="r">{num(c.shipments)}</td>
              <td className="r">{omr(c.revenue)}</td><td className="r">{c.costPerSignup != null ? omr(c.costPerSignup) : '–'}</td>
              <td className="r" style={{ whiteSpace: 'nowrap' }}>
                <button className="btn icon" aria-label={t('Tracked links')} title={t('Tracked links')} onClick={() => setLinks(c)}><Icon n="link" /></button>
                <button className="btn icon" aria-label={t('Edit')} title={t('Edit')} onClick={() => { setErr(null); setEdit({ ...empty, ...c, startsAt: c.startsAt?.slice(0, 10) ?? '', endsAt: c.endsAt?.slice(0, 10) ?? '', budget: c.budget ?? '', notes: c.notes ?? '' }); }}><Icon n="edit" /></button>
              </td>
            </tr>))}
            {rows && !rows.length && <tr><td colSpan={9} className="empty">{t('No campaigns yet. Create one to get tracked links and results.')}</td></tr>}
          </tbody></table></div>
      </section>

      <Dialog open={!!edit} onClose={() => setEdit(null)} title={t(edit?.id ? 'Edit campaign' : 'New campaign')}>
        {edit && <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="field"><label className="lbl" htmlFor="cn">{t('Name')}</label><input id="cn" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder={t('e.g. Sohar steel season')} /></div>
          <div className="grid2" style={{ gap: 12 }}>
            <div className="field"><label className="lbl" htmlFor="co">{t('Goal')}</label><select id="co" value={edit.objective} onChange={(e) => setEdit({ ...edit, objective: e.target.value })}>{OBJECTIVES.map(([k, l]) => <option key={k} value={k}>{t(l)}</option>)}</select></div>
            <div className="field"><label className="lbl" htmlFor="cl">{t('Link opens')}</label><select id="cl" value={edit.landing} onChange={(e) => setEdit({ ...edit, landing: e.target.value })}>
              {[['/', 'Home page'], ['/signup', 'Sign-up'], ['/ar', 'Home page (Arabic)'], ['/ur', 'Home page (Urdu)'], ['/guide', 'Guide']].map(([v, l]) => <option key={v} value={v}>{t(l)}</option>)}</select></div>
            <div className="field"><label className="lbl" htmlFor="cs">{t('Starts')}</label><input id="cs" type="date" value={edit.startsAt} onChange={(e) => setEdit({ ...edit, startsAt: e.target.value })} /></div>
            <div className="field"><label className="lbl" htmlFor="ce">{t('Ends')}</label><input id="ce" type="date" value={edit.endsAt} onChange={(e) => setEdit({ ...edit, endsAt: e.target.value })} /></div>
            <div className="field"><label className="lbl" htmlFor="cb">{t('Budget (OMR, optional)')}</label><input id="cb" inputMode="decimal" value={edit.budget} onChange={(e) => setEdit({ ...edit, budget: e.target.value })} /></div>
            <div className="field"><label className="lbl" htmlFor="cg">{t('Link name')}</label><input id="cg" dir="ltr" value={edit.slug} onChange={(e) => setEdit({ ...edit, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })} placeholder={t('made from the name')} /></div>
          </div>
          <div className="field"><label className="lbl" htmlFor="cno">{t('Notes')}</label><textarea id="cno" rows={2} value={edit.notes} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} /></div>
          {edit.id && <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13 }}><input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} style={{ width: 18, height: 18 }} />{t('Active')}</label>}
          {err && <span className="err">{t(err)}</span>}
          <div className="dlg-actions">
            {edit.id && <button className="btn text danger" style={{ marginInlineEnd: 'auto' }} onClick={async () => { if (!window.confirm(t('Delete this campaign? If it has results it is ended instead.'))) return; await api(`/ops/social/campaigns/${edit.id}`, { method: 'DELETE' }); setEdit(null); load(); }}>{t('Delete')}</button>}
            <button className="btn" onClick={() => setEdit(null)}>{t('Cancel')}</button>
            <button className="btn primary" disabled={edit.name.trim().length < 2} onClick={save}>{t('Save')}</button>
          </div>
        </div>}
      </Dialog>

      <Dialog open={!!links} onClose={() => setLinks(null)} title={t('Tracked links · {name}', { name: links?.name ?? '' })}>
        {links && <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <p className="sub" style={{ margin: 0 }}>{t('Use the link for each place you share it, so clicks are counted per network. Add ?promo=CODE to fill a promo code in for the shipper.')}</p>
          {[...NETS.map((n) => [n, NET_NAME[n]] as const), ['EMAIL', 'Email'] as const, ['QR', 'QR / print'] as const].map(([n, l]) => {
            const url = `${SITE}/go/${links.slug}?s=${n.toLowerCase()}`;
            return (<div key={n} className="sm-link">{NETS.includes(n as any) ? <NetIcon n={n} size={20} /> : <Icon n={n === 'EMAIL' ? 'mail' : 'qr_code_2'} />}<span className="lbl" style={{ width: 90 }}>{t(l)}</span>
              <code dir="ltr">{url}</code><button className="btn icon" aria-label={t('Copy')} title={t('Copy')} onClick={() => copy(url)}><Icon n={copied === url ? 'check' : 'content_copy'} /></button></div>);
          })}
          <div className="dlg-actions"><button className="btn primary" onClick={() => setLinks(null)}>{t('Done')}</button></div>
        </div>}
      </Dialog>
    </Shell>
  );
}
