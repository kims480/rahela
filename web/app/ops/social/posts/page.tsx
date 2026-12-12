'use client';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import Dialog from '../../../../components/Dialog';
import Shell, { Icon } from '../../../../components/Shell';
import { api, fileUrl, when } from '../../../../lib/api';
import { useLang } from '../../../../lib/i18n';
import { DELIVERY_STATUS, LIMITS, Net, NET_NAME, NETS, NetIcon, num, POST_STATUS, localInput, uploadMedia } from '../../../../lib/social';

const FILTERS: [string, string][] = [['', 'All'], ['DRAFT', 'Drafts'], ['SCHEDULED', 'Scheduled'], ['PUBLISHED', 'Published'], ['FAILED', 'Needs attention']];
const LANG_OPTS: [string, string][] = [['ar+en', 'Arabic and English'], ['ar', 'Arabic'], ['en', 'English'], ['ur', 'Urdu'], ['all', 'All three']];
const blank = () => ({ id: '', title: '', campaignId: '', textAr: '', textEn: '', textUr: '', primaryLang: 'ar+en', mediaUrls: [] as string[], mediaType: 'NONE',
  addLink: true, networks: ['FACEBOOK', 'INSTAGRAM'] as string[], audienceId: '', waTemplate: '', status: 'DRAFT', deliveries: [] as any[] });

function Posts() {
  const { t } = useLang();
  const q = useSearchParams();
  const [rows, setRows] = useState<any[]>([]);
  const [filter, setFilter] = useState('');
  const [edit, setEdit] = useState<ReturnType<typeof blank> | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = () => api(`/ops/social/posts${filter === 'FAILED' ? '' : filter ? `?status=${filter}` : ''}`)
    .then((r: any[]) => setRows(filter === 'FAILED' ? r.filter((p) => p.status === 'FAILED' || p.status === 'PARTIAL') : r)).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, [filter]); // eslint-disable-line react-hooks/exhaustive-deps
  const open = async (id: string) => { try { const p = await api(`/ops/social/posts/${id}`); setEdit({ ...blank(), ...p, campaignId: p.campaignId ?? '', audienceId: p.audienceId ?? '', waTemplate: p.waTemplate ?? '' }); } catch (e: any) { setErr(e.message); } };
  useEffect(() => { if (q.get('new')) setEdit(blank()); const id = q.get('id'); if (id) open(id); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Shell area="ops" title="Posts" sub="Write once in Arabic, English and Urdu, check how it looks on each network, then publish now or schedule it."
      actions={<button className="btn primary" onClick={() => setEdit(blank())}><Icon n="edit_square" />{t('New post')}</button>}>
      <div className="chips" style={{ marginBottom: 14 }}>{FILTERS.map(([k, l]) => <button key={k} className={`chip ${filter === k ? 'on' : ''}`} onClick={() => setFilter(k)}>{t(l)}</button>)}</div>
      {err && <div className="err" role="alert" style={{ marginBottom: 10 }}>{t(err)}</div>}
      <section className="card">
        <div className="scroll"><table>
          <thead><tr><th>{t('Post')}</th><th>{t('Networks')}</th><th>{t('Status')}</th><th>{t('When')}</th><th className="r">{t('Reach')}</th><th /></tr></thead>
          <tbody>{rows.map((p) => {
            const reach = p.deliveries.reduce((a: number, d: any) => a + (d.metrics?.reach ?? d.metrics?.views ?? 0), 0);
            const st = POST_STATUS[p.status] ?? [p.status, 'muted'];
            return (
              <tr key={p.id} className="click" onClick={() => open(p.id)}>
                <td style={{ maxWidth: 380 }}><div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                  {p.mediaUrls[0] ? (p.mediaType === 'VIDEO' ? <span className="sm-thumb"><Icon n="movie" /></span> : <span className="sm-thumb" style={{ backgroundImage: `url(${fileUrl(p.mediaUrls[0])})` }} />) : <span className="sm-thumb"><Icon n="notes" /></span>}
                  <span><b>{p.title}</b><div className="sub">{p.campaign?.name ?? t('No campaign')}</div></span></div></td>
                <td><span className="nets">{p.networks.map((n: string) => { const d = p.deliveries.find((x: any) => x.network === n); return <span key={n} className={`sm-net ${d?.status.toLowerCase() ?? 'none'}`} title={`${NET_NAME[n as Net]}: ${t(d ? DELIVERY_STATUS[d.status][0] : 'Not sent yet')}`}><NetIcon n={n} size={20} /></span>; })}</span></td>
                <td><span className={`badge b-${st[1]}`}>{t(st[0])}</span></td>
                <td style={{ whiteSpace: 'nowrap' }}>{when(p.status === 'SCHEDULED' ? p.scheduledAt : p.publishedAt ?? p.updatedAt)}</td>
                <td className="r">{reach ? num(reach) : '–'}</td>
                <td className="r"><Icon n="chevron_right" /></td>
              </tr>);
          })}
            {!rows.length && <tr><td colSpan={6} className="empty">{t('No posts here yet.')}</td></tr>}
          </tbody></table></div>
      </section>
      {edit && <Composer post={edit} onClose={() => { setEdit(null); load(); }} />}
    </Shell>
  );
}

function Composer({ post, onClose }: { post: ReturnType<typeof blank>; onClose: () => void }) {
  const { t } = useLang();
  const [p, setP] = useState(post);
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [audiences, setAudiences] = useState<any[]>([]);
  const [conn, setConn] = useState<any>(null);
  const [check, setCheck] = useState<{ caption: string; checks: Record<string, string | null>; link: string } | null>(null);
  const [tab, setTab] = useState<'ar' | 'en' | 'ur'>('ar');
  const [view, setView] = useState<Net>((post.networks[0] as Net) ?? 'FACEBOOK');
  const [at, setAt] = useState(localInput(new Date(Date.now() + 3_600_000)));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const locked = p.status === 'PUBLISHED' || p.status === 'PUBLISHING';
  const set = (k: string, v: any) => setP((x) => ({ ...x, [k]: v }));

  useEffect(() => {
    api('/ops/social/campaigns').then((c: any[]) => setCampaigns(c.filter((x) => x.active || x.id === post.campaignId))).catch(() => undefined);
    api('/ops/social/audiences').then(setAudiences).catch(() => undefined);
    api('/ops/social/connections').then(setConn).catch(() => undefined);
  }, [post.campaignId]);
  const body = useMemo(() => ({ title: p.title || 'Untitled', campaignId: p.campaignId || null, textAr: p.textAr, textEn: p.textEn, textUr: p.textUr, primaryLang: p.primaryLang,
    mediaUrls: p.mediaUrls, mediaType: p.mediaUrls.length ? p.mediaType : 'NONE', addLink: p.addLink, networks: p.networks, audienceId: p.audienceId || null, waTemplate: p.waTemplate || null }), [p]);
  useEffect(() => { const h = setTimeout(() => api('/ops/social/posts/preflight', { method: 'POST', body }).then(setCheck).catch(() => undefined), 300); return () => clearTimeout(h); }, [body]);
  useEffect(() => { if (!p.networks.includes(view) && p.networks[0]) setView(p.networks[0] as Net); }, [p.networks, view]);

  const save = async () => {
    if (!p.title.trim()) throw new Error('Give the post a name');
    const r = p.id ? await api(`/ops/social/posts/${p.id}`, { method: 'PATCH', body }) : await api('/ops/social/posts', { method: 'POST', body });
    setP((x) => ({ ...x, id: r.id, status: r.status }));
    return r.id as string;
  };
  const run = async (f: () => Promise<unknown>, done?: string) => {
    setBusy(true); setMsg(null);
    try { await f(); if (done) setMsg(done); } catch (e: any) { setMsg(`! ${e.message}`); } finally { setBusy(false); }
  };
  const publish = () => run(async () => { const id = await save(); const r = await api(`/ops/social/posts/${id}/publish`, { method: 'POST' }); setP((x) => ({ ...x, status: r.status, deliveries: r.deliveries })); }, t('Sent to the networks.'));
  const schedule = () => run(async () => { const id = await save(); await api(`/ops/social/posts/${id}/schedule`, { method: 'POST', body: { at: new Date(at).toISOString() } }); onClose(); });
  const refresh = () => run(async () => { const r = await api(`/ops/social/posts/${p.id}/refresh`, { method: 'POST' }); setP((x) => ({ ...x, deliveries: r.deliveries })); }, t('Results updated.'));
  const addFiles = (files: FileList | null) => run(async () => {
    for (const f of Array.from(files ?? []).slice(0, 10 - p.mediaUrls.length)) {
      const r = await uploadMedia(f);
      setP((x) => r.type === 'VIDEO' ? { ...x, mediaUrls: [r.url], mediaType: 'VIDEO' } : { ...x, mediaUrls: [...(x.mediaType === 'VIDEO' ? [] : x.mediaUrls), r.url], mediaType: 'IMAGE' });
    }
  });
  const toggleNet = (n: string) => set('networks', p.networks.includes(n) ? p.networks.filter((x) => x !== n) : [...p.networks, n]);
  const text = p[tab === 'ar' ? 'textAr' : tab === 'en' ? 'textEn' : 'textUr'];
  const blocked = p.networks.filter((n) => check?.checks[n] && !/shortened/.test(check.checks[n]!));

  return (
    <Dialog open onClose={onClose} wide title={<span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>{p.id ? t(locked ? 'Post' : 'Edit post') : t('New post')}{p.id && <span className={`badge b-${POST_STATUS[p.status]?.[1] ?? 'muted'}`}>{t(POST_STATUS[p.status]?.[0] ?? p.status)}</span>}</span>}>
      <div className="sm-comp">
        <div className="sm-form">
          <div className="grid2" style={{ gap: 12 }}>
            <div className="field"><label className="lbl" htmlFor="pt">{t('Name (only you see it)')}</label><input id="pt" value={p.title} onChange={(e) => set('title', e.target.value)} disabled={locked} placeholder={t('e.g. Sohar lane launch')} /></div>
            <div className="field"><label className="lbl" htmlFor="pc">{t('Campaign')}</label>
              <select id="pc" value={p.campaignId} onChange={(e) => set('campaignId', e.target.value)} disabled={locked}><option value="">{t('No campaign')}</option>{campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
          </div>
          <div className="field"><span className="lbl">{t('Networks')}</span>
            <div className="sm-nets">{NETS.map((n) => (
              <button type="button" key={n} className={`sm-pick ${p.networks.includes(n) ? 'on' : ''}`} onClick={() => toggleNet(n)} disabled={locked} aria-pressed={p.networks.includes(n)}>
                <NetIcon n={n} size={20} />{NET_NAME[n]}{conn && !conn.networks.find((c: any) => c.network === n)?.connected && conn.mode === 'live' && <Icon n="link_off" />}</button>))}</div></div>

          <div className="field">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div className="seg sm-langs" role="tablist">{(['ar', 'en', 'ur'] as const).map((l) => <button type="button" role="tab" aria-selected={tab === l} key={l} className={tab === l ? 'on' : ''} onClick={() => setTab(l)}>{l === 'ar' ? 'العربية' : l === 'en' ? 'English' : 'اردو'}{(l === 'ar' ? p.textAr : l === 'en' ? p.textEn : p.textUr).trim() && ' ✓'}</button>)}</div>
              <select aria-label={t('Caption language')} value={p.primaryLang} onChange={(e) => set('primaryLang', e.target.value)} disabled={locked} style={{ height: 36, width: 'auto' }}>{LANG_OPTS.map(([v, l]) => <option key={v} value={v}>{t('Caption: {l}', { l: t(l) })}</option>)}</select>
            </div>
            <textarea rows={6} dir={tab === 'en' ? 'ltr' : 'rtl'} lang={tab} className={tab === 'ur' ? 'ur-text' : ''} value={text} disabled={locked}
              onChange={(e) => set(tab === 'ar' ? 'textAr' : tab === 'en' ? 'textEn' : 'textUr', e.target.value)}
              placeholder={tab === 'ar' ? 'شاحنات موثّقة بين مسقط وصحار…' : tab === 'en' ? 'Verified trucks between Muscat and Sohar…' : 'مسقط اور صحار کے درمیان تصدیق شدہ ٹرک…'} />
            <span className="sub">{t('{n} characters in the caption', { n: check?.caption.length ?? 0 })} · {p.networks.map((n) => `${NET_NAME[n as Net]} ${LIMITS[n as Net]}`).join(' · ')}</span>
          </div>

          <div className="field"><span className="lbl">{t('Pictures or a video')}</span>
            <div className="sm-media">
              {p.mediaUrls.map((u) => (
                <span key={u} className="sm-mthumb" style={p.mediaType === 'IMAGE' ? { backgroundImage: `url(${fileUrl(u)})` } : undefined}>
                  {p.mediaType === 'VIDEO' && <video src={fileUrl(u)} muted playsInline />}
                  {!locked && <button type="button" className="iconbtn" aria-label={t('Remove')} onClick={() => set('mediaUrls', p.mediaUrls.filter((x) => x !== u))}><Icon n="close" /></button>}
                </span>))}
              {!locked && p.mediaUrls.length < 10 && p.mediaType !== 'VIDEO' && <button type="button" className="sm-add" onClick={() => file.current?.click()} disabled={busy}><Icon n="add_photo_alternate" />{t('Add')}</button>}
              <input ref={file} type="file" hidden multiple accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime" onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
            </div>
            <span className="sub">{t('JPEG pictures work everywhere. Videos: MP4, 5 seconds to 3 minutes, upright 9:16 for TikTok and Snapchat.')}</span></div>

          <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13 }}><input type="checkbox" checked={p.addLink} onChange={(e) => set('addLink', e.target.checked)} disabled={locked} style={{ width: 18, height: 18 }} />
            {t('Add the tracked link')} <span className="sub" dir="ltr" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 260 }}>{check?.link}</span></label>

          {p.networks.includes('WHATSAPP') && (
            <div className="grid2 sm-wa" style={{ gap: 12 }}>
              <div className="field"><label className="lbl" htmlFor="wa-a">{t('WhatsApp: who receives it')}</label>
                <select id="wa-a" value={p.audienceId} onChange={(e) => set('audienceId', e.target.value)} disabled={locked}><option value="">{t('Choose an audience')}</option>{audiences.map((a) => <option key={a.id} value={a.id}>{a.name} · {t('{n} opted in', { n: a.size.optedIn })}</option>)}</select></div>
              <div className="field"><label className="lbl" htmlFor="wa-t">{t('Approved marketing template')}</label>
                <input id="wa-t" dir="ltr" value={p.waTemplate} onChange={(e) => set('waTemplate', e.target.value)} disabled={locked} placeholder={conn?.networks.find((c: any) => c.network === 'WHATSAPP')?.template ?? 'rahelah_offer'} />
                <span className="sub">{t('Body: {{1}} first name, {{2}} your text, {{3}} link.')}</span></div>
            </div>)}

          {p.deliveries.length > 0 && (
            <div className="sm-deliv">
              {p.deliveries.map((d: any) => (
                <div key={d.network} className="sm-dl">
                  <NetIcon n={d.network} size={22} />
                  <span className="grow"><b>{NET_NAME[d.network as Net]}</b> <span className={`badge b-${DELIVERY_STATUS[d.status]?.[1]}`}>{t(DELIVERY_STATUS[d.status]?.[0] ?? d.status)}</span>{d.demo && <span className="badge b-muted" style={{ marginInlineStart: 6 }}>{t('Demo')}</span>}
                    {d.error && <div className="err" style={{ fontSize: 12 }}>{t(d.error)}</div>}
                    {d.metrics && <div className="sub">{Object.entries(d.metrics).map(([k, v]) => `${t(k)} ${num(v as number)}`).join(' · ')}</div>}</span>
                  {d.url && <a className="btn icon" href={d.url} target="_blank" rel="noreferrer" aria-label={t('Open')} title={t('Open')}><Icon n="open_in_new" /></a>}
                </div>))}
            </div>)}
        </div>

        <div className="sm-prev">
          <div className="sm-prev-tabs">{(p.networks.length ? p.networks : ['FACEBOOK']).map((n) => (
            <button type="button" key={n} className={view === n ? 'on' : ''} onClick={() => setView(n as Net)} aria-label={NET_NAME[n as Net]} title={NET_NAME[n as Net]}><NetIcon n={n} size={20} />{check?.checks[n] && <span className="sm-warn" />}</button>))}</div>
          <Preview net={view} caption={check?.caption ?? ''} link={p.addLink ? check?.link : undefined} media={p.mediaUrls} video={p.mediaType === 'VIDEO'} />
          {check?.checks[view] && <div className="sm-check"><Icon n="warning" />{t(check.checks[view]!)}</div>}
        </div>
      </div>
      {msg && <div className={msg.startsWith('!') ? 'err' : 'ok-line'} role="status" style={{ marginTop: 12 }}>{msg.startsWith('!') ? t(msg.slice(2)) : `✓ ${msg}`}</div>}
      <div className="dlg-actions" style={{ flexWrap: 'wrap', alignItems: 'center' }}>
        {p.id && !locked && <button className="btn text danger" style={{ marginInlineEnd: 'auto' }} disabled={busy} onClick={() => window.confirm(t('Delete this post?')) && run(async () => { await api(`/ops/social/posts/${p.id}`, { method: 'DELETE' }); onClose(); })}>{t('Delete')}</button>}
        {locked ? <>
          <button className="btn" disabled={busy} onClick={refresh}><Icon n="refresh" />{t('Update results')}</button>
          <button className="btn primary" onClick={onClose}>{t('Done')}</button>
        </> : <>
          <button className="btn" disabled={busy} onClick={() => run(save, t('Saved as a draft.'))}>{t('Save draft')}</button>
          <span className="sm-sched"><input type="datetime-local" aria-label={t('Publish at')} value={at} onChange={(e) => setAt(e.target.value)} /><button className="btn" disabled={busy || !p.networks.length || blocked.length > 0} onClick={schedule}><Icon n="schedule_send" />{t(p.status === 'SCHEDULED' ? 'Reschedule' : 'Schedule')}</button></span>
          <button className="btn primary" disabled={busy || !p.networks.length || blocked.length > 0} onClick={publish}><Icon n="send" />{t(p.status === 'FAILED' || p.status === 'PARTIAL' ? 'Retry failed networks' : 'Publish now')}</button>
        </>}
      </div>
    </Dialog>
  );
}

/** How the post will look on each network (an approximation for review, not the network's own renderer). */
function Preview({ net, caption, link, media, video }: { net: Net; caption: string; link?: string; media: string[]; video: boolean }) {
  const { t } = useLang();
  const full = link ? `${caption}\n\n${link}` : caption;
  const m = media[0] ? fileUrl(media[0]) : null;
  const visual = m ? (video ? <video src={m} muted playsInline autoPlay loop /> : <img src={m} alt="" />) : <span className="sm-noimg"><Icon n="image" /></span>;
  if (net === 'TIKTOK' || net === 'SNAPCHAT') return (
    <div className={`sm-phone ${net === 'SNAPCHAT' ? 'snap' : 'tt'}`}>
      {visual}
      <div className="sm-ov"><b>{net === 'TIKTOK' ? '@rahelah' : 'Rahelah'}</b><p>{net === 'SNAPCHAT' ? caption.slice(0, 160) : full}</p></div>
      {net === 'SNAPCHAT' && link && <span className="sm-sticker"><Icon n="link" />{t('Book now')}</span>}
      {net === 'TIKTOK' && <div className="sm-rail"><Icon n="favorite" /><Icon n="chat_bubble" /><Icon n="share" /></div>}
    </div>);
  if (net === 'WHATSAPP') return (
    <div className="sm-wa-prev"><div className="sm-bubble">{m && !video && <img src={m} alt="" />}<p>{t('Hello {name},', { name: 'Ahmed' })}</p><p>{caption}</p>{link && <p className="lnk" dir="ltr">{link}</p>}<span className="sub">{t('Stop offers: tap the link at the end')}</span></div></div>);
  return (
    <div className={`sm-feed ${net === 'INSTAGRAM' ? 'ig' : 'fb'}`}>
      <div className="sm-feed-h"><img src="/logo.png" alt="" /><b>{net === 'INSTAGRAM' ? 'rahelah' : 'Rahelah'}</b><span className="sub">{t('Sponsored · now')}</span></div>
      {net === 'FACEBOOK' && <p className="cap">{full}</p>}
      <div className={`sm-feed-m ${net === 'INSTAGRAM' ? 'sq' : ''}`}>{visual}{media.length > 1 && <span className="sm-count">1/{media.length}</span>}</div>
      {net === 'INSTAGRAM' && <p className="cap"><b>rahelah</b> {caption}{link && <span className="sub"> · {t('link in bio')}</span>}</p>}
    </div>);
}

export default function PostsPage() { return <Suspense><Posts /></Suspense>; }
