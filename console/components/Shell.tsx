'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ReactNode, useEffect, useState } from 'react';
import { api, getToken, setToken } from '../lib/api';

const NAV = [
  ['/', 'Dispatch board'],
  ['/live', 'Live shipments'],
  ['/carriers', 'Carriers'],
  ['/shippers', 'Shippers'],
  ['/finance', 'Invoices & payouts'],
] as const;

export default function Shell({ title, sub, actions, children }: { title: string; sub?: string; actions?: ReactNode; children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [me, setMe] = useState<any>(null);

  useEffect(() => {
    if (!getToken()) { router.replace('/login'); return; }
    api('/auth/me').then((u) => {
      if (!['DISPATCHER', 'ADMIN'].includes(u?.role)) { setToken(null); router.replace('/login'); } else setMe(u);
    }).catch(() => router.replace('/login'));
  }, [router]);

  if (!me) return null;
  return (
    <div className="shell">
      <aside className="side">
        <span className="brand">wasl<span style={{ color: 'var(--amber)' }}>.</span> ops</span>
        {NAV.map(([href, label]) => (
          <Link key={href} href={href} className={path === href ? 'on' : ''}>{label}</Link>
        ))}
        <div className="foot">
          Primary corridor<br /><b style={{ color: '#fff', fontSize: 13 }}>Muscat · Barka · Sohar</b>
          <div style={{ marginTop: 10 }}>
            {me.name} · <a style={{ color: '#fff', textDecoration: 'underline' }} href="#" onClick={(e) => { e.preventDefault(); setToken(null); router.replace('/login'); }}>Sign out</a>
          </div>
        </div>
      </aside>
      <main className="main">
        <div className="head">
          <div><h1 style={{ fontSize: 26 }}>{title}</h1>{sub && <span className="sub">{sub}</span>}</div>
          {actions && <div style={{ display: 'flex', gap: 8 }}>{actions}</div>}
        </div>
        {children}
      </main>
    </div>
  );
}

export function Badge({ status, map }: { status: string; map: Record<string, [string, string]> }) {
  const [label, tone] = map[status] ?? [status, 'muted'];
  return <span className={`badge b-${tone}`}>{label}</span>;
}
