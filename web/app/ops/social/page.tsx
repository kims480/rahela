'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import Shell, { Icon } from '../../../components/Shell';
import { api, omr, when } from '../../../lib/api';
import { useLang } from '../../../lib/i18n';
import { DELIVERY_STATUS, NET_NAME, NetIcon, num, POST_STATUS } from '../../../lib/social';

/** Social media overview: connected accounts, the last 30 days, campaign results, what is scheduled. */
export default function SocialOverview() {
  const { t } = useLang();
  const [d, setD] = useState<any>(null);
  const [tests, setTests] = useState<Record<string, any>>({});
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { api('/ops/social/overview').then(setD).catch((e) => setErr(e.message)); }, []);
  const test = async (n: string) => {
    setTests((x) => ({ ...x, [n]: { busy: true } }));
    try { const r = await api(`/ops/social/connections/${n}/test`, { method: 'POST' }); setTests((x) => ({ ...x, [n]: r })); }
    catch (e: any) { setTests((x) => ({ ...x, [n]: { ok: false, error: e.message } })); }
  };
  const k = d?.kpis;
  const maxReach = Math.max(1, ...(d?.byNetwork ?? []).map((n: any) => n.reach));
  return (
    <Shell area="ops" title="Social media" sub="Post to Facebook, Instagram, TikTok and Snapchat at once, send offers on WhatsApp, and see which campaigns bring shippers and revenue."
      actions={<Link className="btn primary" href="/ops/social/posts?new=1"><Icon n="edit_square" />{t('New post')}</Link>}>
      {err && <div className="err" role="alert">{t(err)}</div>}
      {d?.connections.mode !== 'live' && d && (
        <div className="sm-note"><Icon n="science" /><span><b>{t('Demo mode.')}</b> {t('Posts go through every step but nothing reaches the networks. Switch to Live in Settings once the accounts are approved.')}</span>
          <Link className="link" href="/ops/settings#social">{t('Settings')}</Link></div>)}

      <section className="sm-conn" aria-label={t('Connected accounts')}>
        {(d?.connections.networks ?? []).map((c: any) => {
          const r = tests[c.network];
          return (
            <div className="card sm-acc" key={c.network}>
              <div className="sm-acc-h"><NetIcon n={c.network} size={28} /><b>{NET_NAME[c.network as keyof typeof NET_NAME]}</b></div>
              <span className={`sm-dot ${c.connected ? 'on' : ''}`}>{t(c.connected ? 'Connected' : d.connections.mode === 'live' ? 'Not connected' : 'Demo')}</span>
              {r?.busy ? <span className="sub">{t('Checking…')}</span> : r ? <span className={r.ok ? 'ok-line' : 'err'} style={{ fontSize: 12 }}>{r.ok ? `✓ ${r.account}` : r.error}</span> : <span className="sub" style={{ minHeight: 16 }}>{c.network === 'WHATSAPP' ? t('Offers to opted-in shippers') : ''}</span>}
              <button className="btn text" onClick={() => test(c.network)} style={{ alignSelf: 'flex-start', paddingInline: 8 }}><Icon n="network_check" />{t('Test')}</button>
            </div>);
        })}
      </section>

      <div className="kpis" style={{ marginTop: 16 }}>
        <div className="card kpi"><span className="l">{t('Posts published')}</span><span className="v">{num(k?.posts)}</span><span className="n">{t('last 30 days')}</span></div>
        <div className="card kpi"><span className="l">{t('People reached')}</span><span className="v">{num(k?.reach)}</span><span className="n">{t('{n} engagements', { n: num(k?.engagement) })}</span></div>
        <div className="card kpi"><span className="l">{t('Link clicks')}</span><span className="v">{num(k?.clicks)}</span><span className="n">{t('from tracked links')}</span></div>
        <div className="card kpi"><span className="l">{t('New shippers from campaigns')}</span><span className="v">{num(k?.signups)}</span><span className="n">{t('last 30 days')}</span></div>
        <div className="card kpi"><span className="l">{t('Revenue from campaigns')}</span><span className="v">{k ? omr(k.revenue) : '–'}</span><span className="n">{t('{n} promo codes used · {d} off', { n: k?.redemptions ?? 0, d: omr(k?.discounts ?? 0) })}</span></div>
      </div>

      <div className="row" style={{ marginTop: 16 }}>
        <section className="card panel" style={{ flex: '1 1 300px' }}>
          <b>{t('Reach by network, last 30 days')}</b>
          {(d?.byNetwork ?? []).map((n: any) => (
            <div className="sm-bar" key={n.network} title={`${NET_NAME[n.network as keyof typeof NET_NAME]}: ${n.reach}`}>
              <NetIcon n={n.network} size={20} /><span className="sm-bar-l">{NET_NAME[n.network as keyof typeof NET_NAME]}</span>
              <span className="sm-bar-t"><span style={{ width: `${(n.reach / maxReach) * 100}%` }} /></span>
              <span className="sm-bar-v">{num(n.reach)}</span>
            </div>))}
          <span className="sub">{t('Reach is what each network reports; WhatsApp offers are counted as messages sent.')}</span>
        </section>
        <section className="card panel" style={{ flex: '2 1 460px', padding: 0 }}>
          <div className="sec-h">{t('Campaign results')}<Link className="link" href="/ops/social/campaigns" style={{ fontSize: 13 }}>{t('All campaigns')}</Link></div>
          <div className="scroll"><table>
            <thead><tr><th>{t('Campaign')}</th><th className="r">{t('Clicks')}</th><th className="r">{t('Sign-ups')}</th><th className="r">{t('Shipments')}</th><th className="r">{t('Revenue')}</th></tr></thead>
            <tbody>{(d?.campaigns ?? []).map((c: any) => (
              <tr key={c.id}><td><b>{c.name}</b><div className="sub" dir="ltr">/go/{c.slug}</div></td><td className="r">{num(c.clicks)}</td><td className="r">{num(c.signups)}</td><td className="r">{num(c.shipments)}</td><td className="r">{omr(c.revenue)}</td></tr>))}
              {d && !d.campaigns.length && <tr><td colSpan={5} className="empty">{t('No campaigns yet. Create one to get tracked links and results.')}</td></tr>}
            </tbody></table></div>
        </section>
      </div>

      <div className="row" style={{ marginTop: 16 }}>
        <section className="card panel">
          <b>{t('Scheduled')}</b>
          {(d?.upcoming ?? []).map((p: any) => (
            <Link key={p.id} href={`/ops/social/posts?id=${p.id}`} className="sm-line"><Icon n="schedule" /><span className="grow"><b>{p.title}</b><span className="sub">{p.campaign?.name ?? t('No campaign')}</span></span>
              <span className="nets">{p.networks.map((n: string) => <NetIcon key={n} n={n} size={18} />)}</span><span className="sub">{when(p.scheduledAt)}</span></Link>))}
          {d && !d.upcoming.length && <span className="sub">{t('Nothing scheduled.')}</span>}
        </section>
        <section className="card panel">
          <b>{t('Recent posts')}</b>
          {(d?.recent ?? []).map((p: any) => (
            <Link key={p.id} href={`/ops/social/posts?id=${p.id}`} className="sm-line">
              <span className="grow"><b>{p.title}</b><span className="sub">{t(POST_STATUS[p.status]?.[0] ?? p.status)} · {when(p.publishedAt ?? p.updatedAt)}</span></span>
              <span className="nets">{p.deliveries.map((x: any) => <span key={x.network} className={`sm-net ${x.status.toLowerCase()}`} title={`${NET_NAME[x.network as keyof typeof NET_NAME]}: ${t(DELIVERY_STATUS[x.status]?.[0] ?? x.status)}`}><NetIcon n={x.network} size={18} /></span>)}</span></Link>))}
          {d && !d.recent.length && <span className="sub">{t('No posts yet.')}</span>}
        </section>
      </div>
    </Shell>
  );
}
