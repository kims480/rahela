'use client';
import FeedbackDialog from './FeedbackDialog';
import LogoMorph from './LogoMorph';
import LangSwitch from './LangSwitch';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Fragment, ReactNode, useEffect, useRef, useState } from 'react';
import { api, getToken, homeFor, signOut, when } from '../lib/api';
import { locale, useLang } from '../lib/i18n';
import { noteText } from '../lib/notes';
import { guideFor } from '../lib/guides';
import { AccountDialog } from './AccountDialog';
import SearchPalette from './SearchPalette';

export type Area = 'ops' | 'app' | 'carrier';
/** [href, label, icon, badge key, admin only] */
export type NavItem = [string, string, string, string?, boolean?];
type Group = { id: string; label?: string; items: NavItem[]; admin?: boolean; fold?: boolean };

/** Navigation per portal. Main items first, then folded groups so the rail stays short. */
export const NAV: Record<Area, Group[]> = {
  app: [{ id: 'main', items: [['/app', 'Overview', 'insights'], ['/app/new', 'New request', 'add_road'], ['/app/shipments', 'Shipments', 'local_shipping', 'waiting'], ['/app/invoices', 'Invoices', 'receipt_long']] }],
  carrier: [{ id: 'main', items: [['/carrier', 'Overview', 'insights'], ['/carrier/jobs', 'Jobs', 'work', 'offers'], ['/carrier/fleet', 'Fleet', 'airport_shuttle'], ['/carrier/drivers', 'Drivers', 'badge'], ['/carrier/documents', 'Documents', 'description'], ['/carrier/payouts', 'Payouts', 'payments']] }],
  ops: [
    { id: 'main', items: [
      ['/ops', 'Overview', 'insights'], ['/ops/attention', 'Needs action', 'notifications_active', 'attention'], ['/ops/dispatch', 'Dispatch', 'dashboard', 'toAssign'], ['/ops/requests', 'Requests', 'request_quote', 'needsQuote'],
      ['/ops/incidents', 'Incidents', 'report', 'incidents'],
      ['/ops/orders', 'Orders', 'list_alt'], ['/ops/carriers', 'Carriers', 'local_shipping'], ['/ops/fleet', 'Fleet', 'airport_shuttle'],
      ['/ops/finance', 'Finance', 'account_balance_wallet'], ['/ops/files', 'Documents', 'folder_open'],
      ['/ops/mtcit/registrations', 'MTCIT', 'verified', undefined, true], ['/ops/mtcit', 'Compliance', 'gavel', undefined, true],
      ['/ops/reports', 'Reports', 'monitoring'], ['/ops/settings', 'Settings', 'settings', undefined, true],
    ] },
    { id: 'work', label: 'Workspace', fold: true, items: [
      ['/ops/live', 'Live map', 'route'], ['/ops/shippers', 'Shippers', 'apartment'], ['/ops/feedback', 'Feedback', 'feedback'], ['/ops/staff', 'Staff & audit', 'manage_accounts'],
      ['/ops/data', 'Data manager', 'database', undefined, true], ['/ops/integrations', 'Integrations & API', 'hub', undefined, true],
    ] },
    { id: 'mkt', label: 'Marketing', fold: true, admin: true, items: [
      ['/ops/social', 'Social media', 'campaign'], ['/ops/social/posts', 'Posts', 'edit_note'], ['/ops/social/campaigns', 'Campaigns', 'ads_click'],
      ['/ops/social/promotions', 'Promotions', 'sell'], ['/ops/social/audiences', 'WhatsApp offers', 'forum'],
    ] },
  ],
};
const ROLES: Record<Area, string[]> = { app: ['SHIPPER'], carrier: ['CARRIER_ADMIN'], ops: ['DISPATCHER', 'ADMIN'] };
const SUFFIX: Record<Area, string> = { app: 'Business', carrier: 'Carrier', ops: 'Operations' };
const ROLE_NAME: Record<string, string> = { ADMIN: 'Administrator', DISPATCHER: 'Dispatcher', SHIPPER: 'Shipper', CARRIER_ADMIN: 'Carrier admin' };
const NEW: Record<Area, [string, string] | null> = { ops: ['/ops/new', 'New Request'], app: ['/app/new', 'New Request'], carrier: ['/carrier/fleet', 'Add truck'] };

/** Pages a person in this role can open, flattened (used by the search palette too). */
export function navFor(area: Area, role?: string): (NavItem & { group?: string })[] {
  const admin = role === 'ADMIN';
  return NAV[area].filter((g) => !g.admin || admin).flatMap((g) => g.items.filter((i) => !i[4] || admin)).concat([[`/${area}/guide`, 'Guide', 'menu_book']]);
}

export const Icon = ({ n, fill, className = '' }: { n: string; fill?: boolean; className?: string }) =>
  <span className={`ms ${fill ? 'fill' : ''} ${className}`} aria-hidden="true">{n}</span>;

export default function Shell({ area, title, sub, actions, children }: { area: Area; title: string; sub?: ReactNode; actions?: ReactNode; children: ReactNode | ((me: any) => ReactNode) }) {
  const path = usePathname();
  const router = useRouter();
  const { t, lang, dark, setTheme } = useLang();
  const [me, setMe] = useState<any>(null);
  const [drawer, setDrawer] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [account, setAccount] = useState(false);
  const [feedback, setFeedback] = useState(false);
  const [search, setSearch] = useState(false);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [full, setFull] = useState(false);

  useEffect(() => {
    if (!getToken()) { router.replace('/login'); return; }
    api('/auth/me').then((u) => {
      if (!ROLES[area].includes(u?.role)) router.replace(homeFor(u?.role)); else setMe(u);
    }).catch(() => router.replace('/login'));
  }, [router, area]);
  // Counts on the menu (requests to quote, offers waiting, quotes to approve).
  useEffect(() => {
    if (!me) return;
    const load = () => {
      if (area === 'ops') Promise.all([api('/ops/kpis'), api('/ops/attention').catch(() => null)]).then(([k, a]) => setCounts({
        needsQuote: k.needsQuote ?? 0, toAssign: k.toAssign ?? 0,
        attention: (a?.counts.high ?? 0) + (a?.counts.medium ?? 0),
        incidents: (a?.items ?? []).filter((i: any) => i.kind === 'INCIDENT' || i.kind === 'DISPUTE').length,
      })).catch(() => undefined);
      if (area === 'carrier') api('/carrier/overview').then((o) => setCounts({ offers: o.offers ?? 0 })).catch(() => undefined);
      if (area === 'app') api('/shipments').then((r: any[]) => setCounts({ waiting: r.filter((s) => s.status === 'QUOTED').length })).catch(() => undefined);
    };
    load(); const i = setInterval(load, 60_000); return () => clearInterval(i);
  }, [me, area]);
  useEffect(() => { setDrawer(false); }, [path]);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 4);
    const key = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setSearch((s) => !s); } };
    const fs = () => setFull(!!document.fullscreenElement);
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('keydown', key);
    document.addEventListener('fullscreenchange', fs);
    return () => { window.removeEventListener('scroll', on); window.removeEventListener('keydown', key); document.removeEventListener('fullscreenchange', fs); };
  }, []);

  if (!me) return null;
  const admin = me.role === 'ADMIN';
  const groups = NAV[area].filter((g) => !g.admin || admin).map((g) => ({ ...g, items: g.items.filter((i) => !i[4] || admin) }));
  const all = navFor(area, me.role);
  const help = guideFor(path);
  // The longest matching entry wins, so /ops/mtcit/registrations does not also light up /ops/mtcit.
  const best = all.map(([h]) => h).filter((h) => (h === `/${area}` ? path === h : path === h || path.startsWith(`${h}/`))).sort((a, b) => b.length - a.length)[0];
  const initials = String(me.name ?? '?').split(' ').map((w: string) => w[0]).slice(0, 2).join('').toUpperCase();
  const today = new Date().toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Muscat' });
  const subText = sub == null ? today : typeof sub === 'string' ? t(sub) : sub;
  const add = NEW[area];
  const link = ([href, label, icon, badge]: NavItem) => {
    const on = href === best; const n = badge ? counts[badge] : 0;
    return (
      <Link key={href} href={href} className={`nav ${on ? 'on' : ''}`} aria-current={on ? 'page' : undefined} title={t(label)}>
        <span className="nav-ic"><Icon n={icon} fill={on} /></span><span className="lbl-t">{t(label)}</span>
        {n > 0 && <span className="nbadge">{n}</span>}
      </Link>
    );
  };
  return (
    <div className={`shell ${drawer ? 'drawer' : ''}`} data-lang={lang}>
      <FeedbackDialog open={feedback} onClose={() => setFeedback(false)} />
      <SearchPalette open={search} onClose={() => setSearch(false)} area={area} role={me.role} />
      {drawer && <div className="scrim" onClick={() => setDrawer(false)} />}
      <aside className="side" aria-label={t('Menu')}>
        <Link href="/" className="brand"><LogoMorph size={42} once /><span><b className="brand-ar">راحلة</b>{t('Rahelah')}<small>{t(SUFFIX[area])}</small></span></Link>
        <nav className="side-nav">
          {groups.map((g) => {
            const inside = g.items.some((i) => i[0] === best);
            const shown = !g.fold || inside || open[g.id];
            return (<Fragment key={g.id}>
              {g.label && <button type="button" className="nav-group" aria-expanded={shown} onClick={() => setOpen({ ...open, [g.id]: !shown })}>
                <span>{t(g.label)}</span><Icon n={shown ? 'expand_less' : 'expand_more'} /></button>}
              {shown && g.items.map(link)}
            </Fragment>);
          })}
          {link([`/${area}/guide`, 'Guide', 'menu_book'])}
        </nav>
        <ProfileMenu me={me} initials={initials} role={t(me.company?.name ?? ROLE_NAME[me.role] ?? 'Operations')}
          onAccount={() => setAccount(true)} onFeedback={() => setFeedback(true)} onSignOut={async () => { await signOut(); router.replace('/login'); }} />
      </aside>
      <div className="content">
        <header className={`topbar ${scrolled ? 'scrolled' : ''}`}>
          <button className="iconbtn menu" aria-label={t('Menu')} onClick={() => setDrawer(true)}><Icon n="menu" /></button>
          <div className="title-wrap">
            <h1 className="title">{t(title)}</h1>
            <div className="subtitle" title={typeof subText === 'string' ? subText : undefined}>{subText}</div>
          </div>
          <button type="button" className="search-pill" onClick={() => setSearch(true)} aria-label={t('Search')}>
            <Icon n="search" /><span>{t(area === 'ops' ? 'Search orders, shippers, carriers…' : 'Search shipments and pages…')}</span><kbd>Ctrl K</kbd>
          </button>
          <button type="button" className="iconbtn search-mini" onClick={() => setSearch(true)} aria-label={t('Search')}><Icon n="search" /></button>
          <Bell />
          {help && !path.endsWith('/guide') && <Link className="iconbtn hide-s" href={`/${area}/guide?g=${help.id}`} aria-label={t('How to use this screen')} title={t('How to use this screen')}><Icon n="help" /></Link>}
          <LangSwitch />
          <button className="iconbtn hide-s" onClick={() => setTheme(dark ? 'light' : 'dark')} aria-label={t(dark ? 'Light theme' : 'Dark theme')} title={t(dark ? 'Light theme' : 'Dark theme')}><Icon n={dark ? 'light_mode' : 'dark_mode'} /></button>
          <button className="iconbtn hide-m" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => undefined)}
            aria-label={t(full ? 'Exit full screen' : 'Full screen')} title={t(full ? 'Exit full screen' : 'Full screen')}><Icon n={full ? 'fullscreen_exit' : 'fullscreen'} /></button>
          {add && <Link href={add[0]} className="btn primary new-btn"><Icon n="add" /><span>{t(add[1])}</span></Link>}
        </header>
        <main className="main">
          {actions && <div className="head"><div className="head-actions">{actions}</div></div>}
          {me.company?.status === 'PENDING' && area === 'carrier' && (
            <div className="banner"><Icon n="pending" />{t('Your company is waiting for verification. Upload your documents so operations can approve you and start sending jobs.')}</div>
          )}
          {typeof children === 'function' ? children(me) : children}
        </main>
        {account && <AccountDialog me={me} onClose={() => setAccount(false)} onSaved={setMe} />}
      </div>
    </div>
  );
}

function ProfileMenu({ me, initials, role, onAccount, onFeedback, onSignOut }: { me: any; initials: string; role: string; onAccount: () => void; onFeedback: () => void; onSignOut: () => void }) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);
  return (
    <div className="profile" ref={ref}>
      {open && (
        <div className="profile-menu" role="menu">
          <button role="menuitem" onClick={() => { setOpen(false); onAccount(); }}><Icon n="shield_person" />{t('Sign-in and security')}</button>
          <button role="menuitem" onClick={() => { setOpen(false); onFeedback(); }}><Icon n="feedback" />{t('Feedback and problems')}</button>
          <button role="menuitem" className="danger" onClick={onSignOut}><Icon n="logout" className="flip" />{t('Sign out')}</button>
        </div>
      )}
      <button type="button" className="foot" onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="menu">
        <span className="avatar">{initials}</span>
        <span className="who"><b>{me.name}</b><small>{role}</small></span>
        <Icon n={open ? 'expand_less' : 'expand_more'} className="who" />
      </button>
    </div>
  );
}

function Bell() {
  const [data, setData] = useState<{ items: any[]; unread: number }>({ items: [], unread: 0 });
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const { t } = useLang();
  const load = () => api('/notifications').then(setData).catch(() => undefined);
  useEffect(() => { load(); const i = setInterval(load, 30_000); return () => clearInterval(i); }, []);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);
  const go = async (n: any) => {
    await api(`/notifications/${n.id}/read`, { method: 'POST' }).catch(() => undefined);
    setOpen(false); load();
    if (n.link) router.push(webLink(n.link));
  };
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button className="iconbtn" aria-label={t('Notifications ({n} unread)', { n: data.unread })} onClick={() => setOpen(!open)}>
        <Icon n="notifications" fill={data.unread > 0} />
        {data.unread > 0 && <span className="dot">{data.unread > 99 ? '99+' : data.unread}</span>}
      </button>
      {open && (
        <div className="pop card">
          <div className="sec-h" style={{ padding: '12px 14px' }}><span>{t('Notifications')}</span>
            {data.unread > 0 && <button className="link" onClick={() => api('/notifications/read-all', { method: 'POST' }).then(load)}>{t('Mark all read')}</button>}</div>
          {data.items.length === 0 && <div className="empty">{t('No notifications')}</div>}
          {data.items.slice(0, 12).map((n) => (
            <button key={n.id} className={`note ${n.readAt ? '' : 'unread'}`} onClick={() => go(n)}>
              <b>{noteText(n.title)}</b><span>{noteText(n.body)}</span><small>{when(n.createdAt)}</small>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Notification links are written app-agnostic (/shipments/:id); map them to the web portal. */
function webLink(link: string) {
  if (link.startsWith('/shipments/')) return `/app${link}`;
  if (link.startsWith('/jobs/')) return '/carrier/jobs';
  if (link.startsWith('/ops?')) return link.replace('/ops?', '/ops/dispatch?');
  return link;
}

/** Status pill: soft tone, leading dot. */
export function Badge({ status, map }: { status: string; map: Record<string, [string, string]> }) {
  const { t } = useLang();
  const [label, tone] = map[status] ?? [status, 'muted'];
  return <span className={`badge b-${tone}`}>{t(label)}</span>;
}

/** Icons for KPI tiles, by their English label, so every page gets the same visual language. */
const KPI_ICON: [RegExp, string][] = [
  [/deliver|completed|jobs/i, 'local_shipping'], [/on-time|on time/i, 'schedule'], [/accept|conversion/i, 'database'], [/contribution|revenue|gmv|value|spend/i, 'monitoring'],
  [/receivable|outstanding|owed|payout|paid|invoice/i, 'account_balance_wallet'], [/shipper|customer|audience|follower/i, 'group'], [/road|live|moving|transit/i, 'route'],
  [/offer|waiting|pending|quote/i, 'hourglass_top'], [/document|file|licen|registration/i, 'description'], [/truck|fleet|vehicle/i, 'airport_shuttle'], [/driver/i, 'badge'],
  [/weight|tonn/i, 'weight'], [/storage|size/i, 'hard_drive'], [/campaign|click|post/i, 'ads_click'], [/load|request/i, 'inventory_2'],
];
export const kpiIcon = (label: string) => KPI_ICON.find(([r]) => r.test(label))?.[1] ?? 'insights';

/** KPI tile: icon, label, value, optional trend chip and note. */
export function Kpi({ l, v, n, i, delta, tone }: { l: string; v: ReactNode; n?: ReactNode; i?: string; delta?: number | null; tone?: 'ok' | 'warn' | 'bad' | 'info' }) {
  const { t } = useLang();
  return (
    <div className={`card kpi ${tone ? `k-${tone}` : ''}`}>
      <span className="k-ic"><Icon n={i ?? kpiIcon(l)} /></span>
      <span className="l">{t(l)}</span>
      <span className="k-row"><span className="v">{v}</span>
        {delta != null && isFinite(delta) && <span className={`trend ${delta >= 0 ? 'up' : 'down'}`}><Icon n={delta >= 0 ? 'arrow_upward' : 'arrow_downward'} />{delta >= 0 ? '+' : '−'}{Math.abs(Math.round(delta * 100))}%</span>}</span>
      {n != null && n !== '' && <span className="n">{typeof n === 'string' ? t(n) : n}</span>}
    </div>
  );
}
