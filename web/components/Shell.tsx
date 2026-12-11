'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ReactNode, useEffect, useRef, useState } from 'react';
import { api, getToken, homeFor, setToken, when } from '../lib/api';
import { useLang } from '../lib/i18n';

export type Area = 'ops' | 'app' | 'carrier';

const NAV: Record<Area, [string, string][]> = {
  app: [['/app', 'Dashboard'], ['/app/new', 'New request'], ['/app/shipments', 'Shipments'], ['/app/invoices', 'Invoices']],
  carrier: [['/carrier', 'Dashboard'], ['/carrier/jobs', 'Jobs'], ['/carrier/fleet', 'Fleet'], ['/carrier/drivers', 'Drivers'], ['/carrier/documents', 'Documents'], ['/carrier/payouts', 'Payouts']],
  ops: [['/ops', 'Dispatch board'], ['/ops/live', 'Live shipments'], ['/ops/carriers', 'Carriers'], ['/ops/shippers', 'Shippers'], ['/ops/finance', 'Invoices & payouts'], ['/ops/reports', 'Reports'], ['/ops/staff', 'Staff & audit']],
};
const ROLES: Record<Area, string[]> = { app: ['SHIPPER'], carrier: ['CARRIER_ADMIN'], ops: ['DISPATCHER', 'ADMIN'] };
const SUFFIX: Record<Area, string> = { app: 'business', carrier: 'carrier', ops: 'ops' };

export default function Shell({ area, title, sub, actions, children }: { area: Area; title: string; sub?: ReactNode; actions?: ReactNode; children: ReactNode | ((me: any) => ReactNode) }) {
  const path = usePathname();
  const router = useRouter();
  const { t, lang, toggle } = useLang();
  const [me, setMe] = useState<any>(null);

  useEffect(() => {
    if (!getToken()) { router.replace('/login'); return; }
    api('/auth/me').then((u) => {
      if (!ROLES[area].includes(u?.role)) router.replace(homeFor(u?.role)); else setMe(u);
    }).catch(() => router.replace('/login'));
  }, [router, area]);

  if (!me) return null;
  const active = (href: string) => (href === `/${area}` ? path === href : path.startsWith(href));
  return (
    <div className="shell">
      <aside className="side">
        <Link href="/" className="brand" style={{ color: '#fff', padding: '0 10px 20px', display: 'block' }}>Rahelah<span style={{ color: 'var(--amber)' }}>.</span> {SUFFIX[area]}</Link>
        {NAV[area].map(([href, label]) => <Link key={href} href={href} className={active(href) ? 'on' : ''}>{t(label)}</Link>)}
        <div className="foot">
          <b style={{ color: '#fff', fontSize: 13 }}>{me.company?.name ?? 'Rahelah operations'}</b><br />
          {me.name}
          <div style={{ marginTop: 10, display: 'flex', gap: 12 }}>
            <a href="#" onClick={(e) => { e.preventDefault(); toggle(); }}>{lang === 'ar' ? 'English' : 'العربية'}</a>
            <a href="#" onClick={(e) => { e.preventDefault(); setToken(null); router.replace('/login'); }}>{t('Sign out')}</a>
          </div>
        </div>
      </aside>
      <main className="main">
        <div className="head">
          <div><h1 style={{ fontSize: 26 }}>{title}</h1>{sub && <span className="sub">{sub}</span>}</div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>{actions}<Bell /></div>
        </div>
        {me.company?.status === 'PENDING' && area === 'carrier' && (
          <div className="banner">Your company is waiting for verification. Upload your documents so operations can approve you and start sending jobs.</div>
        )}
        {typeof children === 'function' ? children(me) : children}
      </main>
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
      <button className="btn icon" aria-label={`${t('Notifications')} (${data.unread} unread)`} onClick={() => setOpen(!open)}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg>
        {data.unread > 0 && <span className="dot">{data.unread}</span>}
      </button>
      {open && (
        <div className="pop card">
          <div className="sec-h" style={{ padding: '12px 14px' }}><span>{t('Notifications')}</span>
            {data.unread > 0 && <button className="link" onClick={() => api('/notifications/read-all', { method: 'POST' }).then(load)}>{t('Mark all read')}</button>}</div>
          {data.items.length === 0 && <div className="empty">{t('No notifications')}</div>}
          {data.items.slice(0, 12).map((n) => (
            <button key={n.id} className={`note ${n.readAt ? '' : 'unread'}`} onClick={() => go(n)}>
              <b>{n.title}</b><span>{n.body}</span><small>{when(n.createdAt)}</small>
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
  return link;
}

export function Badge({ status, map }: { status: string; map: Record<string, [string, string]> }) {
  const [label, tone] = map[status] ?? [status, 'muted'];
  return <span className={`badge b-${tone}`}>{label}</span>;
}

export function Kpi({ l, v, n }: { l: string; v: ReactNode; n?: ReactNode }) {
  return <div className="card kpi"><span className="l">{l}</span><span className="v">{v}</span>{n && <span className="n">{n}</span>}</div>;
}
