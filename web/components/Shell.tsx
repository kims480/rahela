'use client';
import FeedbackDialog from './FeedbackDialog';
import LogoMorph from './LogoMorph';
import LangSwitch from './LangSwitch';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Fragment, ReactNode, useEffect, useRef, useState } from 'react';
import { api, getToken, homeFor, signOut, when } from '../lib/api';
import { useLang } from '../lib/i18n';
import { noteText } from '../lib/notes';
import { guideFor } from '../lib/guides';
import { AccountDialog } from './AccountDialog';

export type Area = 'ops' | 'app' | 'carrier';

const NAV: Record<Area, [string, string, string][]> = {
  app: [['/app', 'Dashboard', 'space_dashboard'], ['/app/new', 'New request', 'add_road'], ['/app/shipments', 'Shipments', 'local_shipping'], ['/app/invoices', 'Invoices', 'receipt_long']],
  carrier: [['/carrier', 'Dashboard', 'space_dashboard'], ['/carrier/jobs', 'Jobs', 'work'], ['/carrier/fleet', 'Fleet', 'airport_shuttle'], ['/carrier/drivers', 'Drivers', 'badge'], ['/carrier/documents', 'Documents', 'description'], ['/carrier/payouts', 'Payouts', 'payments']],
  ops: [['/ops', 'Overview', 'insights'], ['/ops/dispatch', 'Dispatch board', 'dashboard'], ['/ops/live', 'Live shipments', 'route'], ['/ops/carriers', 'Carriers', 'local_shipping'], ['/ops/shippers', 'Shippers', 'apartment'], ['/ops/finance', 'Invoices & payouts', 'account_balance_wallet'], ['/ops/reports', 'Reports', 'monitoring'], ['/ops/files', 'Files', 'folder_open'], ['/ops/feedback', 'Feedback', 'feedback'], ['/ops/staff', 'Staff & audit', 'manage_accounts']],
};
const ROLES: Record<Area, string[]> = { app: ['SHIPPER'], carrier: ['CARRIER_ADMIN'], ops: ['DISPATCHER', 'ADMIN'] };
const SUFFIX: Record<Area, string> = { app: 'Business', carrier: 'Carrier', ops: 'Operations' };

export const Icon = ({ n, fill, className = '' }: { n: string; fill?: boolean; className?: string }) =>
  <span className={`ms ${fill ? 'fill' : ''} ${className}`} aria-hidden="true">{n}</span>;

export default function Shell({ area, title, sub, actions, children }: { area: Area; title: string; sub?: ReactNode; actions?: ReactNode; children: ReactNode | ((me: any) => ReactNode) }) {
  const path = usePathname();
  const router = useRouter();
  const { t, lang, toggle, dark, setTheme } = useLang();
  const [me, setMe] = useState<any>(null);
  const [drawer, setDrawer] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [account, setAccount] = useState(false);
  const [feedback, setFeedback] = useState(false);

  useEffect(() => {
    if (!getToken()) { router.replace('/login'); return; }
    api('/auth/me').then((u) => {
      if (!ROLES[area].includes(u?.role)) router.replace(homeFor(u?.role)); else setMe(u);
    }).catch(() => router.replace('/login'));
  }, [router, area]);
  useEffect(() => { setDrawer(false); }, [path]);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 4);
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);

  if (!me) return null;
  const nav = [...NAV[area], ...(area === 'ops' && me.role === 'ADMIN' ? ([['/ops/data', 'Data manager', 'database'], ['/ops/integrations', 'Integrations & API', 'hub'], ['/ops/social', 'Social media', 'campaign'], ['/ops/social/posts', 'Posts', 'edit_note'], ['/ops/social/campaigns', 'Campaigns', 'ads_click'], ['/ops/social/promotions', 'Promotions', 'sell'], ['/ops/social/audiences', 'WhatsApp offers', 'forum'], ['/ops/mtcit', 'Policies', 'gavel'], ['/ops/mtcit/registrations', 'Registrations', 'verified'], ['/ops/settings', 'Settings', 'settings']] as [string, string, string][]) : []), [`/${area}/guide`, 'Guide', 'menu_book'] as [string, string, string]];
  const help = guideFor(path);
  // The longest matching entry wins, so /ops/mtcit/registrations does not also light up /ops/mtcit.
  const best = nav.map(([h]) => h).filter((h) => (h === `/${area}` ? path === h : path === h || path.startsWith(`${h}/`))).sort((a, b) => b.length - a.length)[0];
  const active = (href: string) => href === best;
  const initials = String(me.name ?? '?').split(' ').map((w: string) => w[0]).slice(0, 2).join('').toUpperCase();
  return (
    <div className={`shell ${drawer ? 'drawer' : ''}`}>
      <FeedbackDialog open={feedback} onClose={() => setFeedback(false)} />
      {drawer && <div className="scrim" onClick={() => setDrawer(false)} />}
      <aside className="side" aria-label={t('Menu')}>
        <Link href="/" className="brand"><LogoMorph size={40} once /><span>{t('Rahelah')}<small>{t(SUFFIX[area])}</small></span></Link>
        {nav.map(([href, label, icon]) => (<Fragment key={href}>
          {href === '/ops/social' && <div className="nav-group">{t('Marketing')}</div>}
          {href === '/ops/mtcit' && <div className="nav-group">{t('MTCIT')}</div>}
          <Link href={href} className={`nav ${active(href) ? 'on' : ''}`} aria-current={active(href) ? 'page' : undefined}>
            <Icon n={icon} /><span className="lbl-t">{t(label)}</span>
          </Link>
          {href === '/ops/mtcit/registrations' && <div className="nav-sep" />}
        </Fragment>))}
        <button type="button" className="foot" onClick={() => setAccount(true)} title={t('Sign-in and security')}>
          <span className="avatar">{initials}</span>
          <span className="who" style={{ minWidth: 0, textAlign: 'start' }}><b>{me.name}</b><br />{me.company?.name ?? t('Operations')}</span>
          <Icon n="shield_person" className="who" />
        </button>
      </aside>
      <div className="content">
        <header className={`topbar ${scrolled ? 'scrolled' : ''}`}>
          <button className="iconbtn menu" aria-label={t('Menu')} onClick={() => setDrawer(true)}><Icon n="menu" /></button>
          <div className="title">{t(title)}</div>
          {help && !path.endsWith('/guide') && <Link className="iconbtn" href={`/${area}/guide?g=${help.id}`} aria-label={t('How to use this screen')} title={t('How to use this screen')}><Icon n="help" /></Link>}
          <LangSwitch />
          <button className="iconbtn" onClick={() => setTheme(dark ? 'light' : 'dark')} aria-label={t(dark ? 'Light theme' : 'Dark theme')} title={t(dark ? 'Light theme' : 'Dark theme')}><Icon n={dark ? 'light_mode' : 'dark_mode'} /></button>
          <button className="iconbtn" onClick={() => setFeedback(true)} aria-label={t('Feedback and problems')} title={t('Feedback and problems')}><Icon n="feedback" /></button>
          <Bell />
          <button className="iconbtn" onClick={async () => { await signOut(); router.replace('/login'); }} aria-label={t('Sign out')} title={t('Sign out')}><Icon n="logout" className="flip" /></button>
        </header>
        <main className="main">
          {(sub || actions) && (
            <div className="head">
              <span className="sub" style={{ flex: '1 1 320px' }}>{typeof sub === 'string' ? t(sub) : sub}</span>
              {actions && <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>{actions}</div>}
            </div>
          )}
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
        {data.unread > 0 && <span className="dot">{data.unread}</span>}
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

export function Badge({ status, map }: { status: string; map: Record<string, [string, string]> }) {
  const { t } = useLang();
  const [label, tone] = map[status] ?? [status, 'muted'];
  return <span className={`badge b-${tone}`}>{t(label)}</span>;
}

export function Kpi({ l, v, n }: { l: string; v: ReactNode; n?: ReactNode }) {
  const { t } = useLang();
  return <div className="card kpi"><span className="l">{t(l)}</span><span className="v">{v}</span>{n != null && n !== '' && <span className="n">{typeof n === 'string' ? t(n) : n}</span>}</div>;
}
