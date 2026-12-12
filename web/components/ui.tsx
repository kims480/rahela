'use client';
/**
 * Rahelah console kit: hero banner, quick actions, KPI row, section cards, filter chips,
 * status pills, detail side panel with tabs, and key/value lists. Every page builds from these
 * so the console reads as one product in light, dark, English, Arabic and Urdu.
 */
import Link from 'next/link';
import { CSSProperties, ReactNode, useState } from 'react';
import { useLang } from '../lib/i18n';
import { Icon } from './Shell';

/** Good morning / afternoon / evening in Muscat time. */
export function greeting() {
  const h = Number(new Date().toLocaleString('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Asia/Muscat' }));
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export type Action = { icon: string; label: string; href?: string; onClick?: () => void };

/** Green banner with a greeting, one line of status and up to four quick actions. */
export function Hero({ title, text, actions = [], children }: { title: ReactNode; text?: ReactNode; actions?: Action[]; children?: ReactNode }) {
  const { t } = useLang();
  return (
    <section className="hero-banner">
      <HeroScene />
      <div className="hb-copy">
        <h2>{title}</h2>
        {text && <p>{text}</p>}
        {children}
      </div>
      {actions.length > 0 && (
        <div className="hb-actions">
          {actions.map((a) => {
            const body = <><Icon n={a.icon} /><span>{t(a.label)}</span></>;
            return a.href ? <Link key={a.label} href={a.href} className="qa">{body}</Link> : <button key={a.label} type="button" className="qa" onClick={a.onClick}>{body}</button>;
          })}
        </div>
      )}
    </section>
  );
}

/** Illustrated scene behind the banner: Hajar mountains, a fort and a Rahelah truck on the road. Pure SVG. */
export function HeroScene() {
  return (
    <svg className="hb-scene" viewBox="0 0 1200 240" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="hb-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#7fb7a3" /><stop offset=".7" stopColor="#d7d6b4" /><stop offset="1" stopColor="#c9b98a" /></linearGradient>
        <linearGradient id="hb-far" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#6f8f8a" /><stop offset="1" stopColor="#8fa596" /></linearGradient>
        <linearGradient id="hb-mid" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8a7458" /><stop offset="1" stopColor="#5f5340" /></linearGradient>
        <linearGradient id="hb-ground" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#b79a63" /><stop offset="1" stopColor="#8a6f42" /></linearGradient>
        <linearGradient id="hb-trailer" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1f8a55" /><stop offset="1" stopColor="#0f5a35" /></linearGradient>
        <linearGradient id="hb-cab" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#156b41" /><stop offset="1" stopColor="#1f8a55" /></linearGradient>
        <linearGradient id="hb-shade" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#0b3d26" stopOpacity=".97" /><stop offset=".2" stopColor="#0f4a2f" stopOpacity=".88" /><stop offset=".34" stopColor="#0f4a2f" stopOpacity=".12" />
          <stop offset=".66" stopColor="#0f4a2f" stopOpacity="0" /><stop offset="1" stopColor="#0b3d26" stopOpacity=".55" />
        </linearGradient>
        <radialGradient id="hb-sun" cx=".62" cy=".1" r=".5"><stop offset="0" stopColor="#fff6d8" stopOpacity=".9" /><stop offset="1" stopColor="#fff6d8" stopOpacity="0" /></radialGradient>
      </defs>
      <rect width="1200" height="240" fill="url(#hb-sky)" />
      <rect width="1200" height="240" fill="url(#hb-sun)" />
      <path d="M0 150 L80 110 L150 128 L230 84 L310 120 L380 92 L460 126 L540 70 L620 110 L700 78 L790 118 L860 88 L950 122 L1030 82 L1110 116 L1200 96 V240 H0Z" fill="url(#hb-far)" opacity=".85" />
      <path d="M0 176 L90 140 L170 160 L250 128 L340 158 L420 134 L500 162 L590 126 L690 156 L770 132 L860 160 L960 136 L1060 162 L1140 140 L1200 150 V240 H0Z" fill="url(#hb-mid)" opacity=".9" />
      {/* fort on its hill */}<g transform="translate(-60 0)">
      <path d="M690 162 Q760 128 860 160 Z" fill="#7d6644" />
      <g fill="#c8a56b" stroke="#8a6c3f" strokeWidth="1">
        <rect x="726" y="120" width="96" height="36" />
        <rect x="712" y="104" width="24" height="52" /><rect x="808" y="98" width="26" height="58" /><rect x="756" y="110" width="22" height="16" />
        <path d="M712 104h4v-5h4v5h4v-5h4v5h4v-5h4v5" fill="none" /><path d="M808 98h4v-5h4v5h4v-5h4v5h5v-5h4v5" fill="none" />
        <rect x="764" y="138" width="10" height="18" fill="#6f5532" />
      </g></g>
      {/* palms */}
      <g fill="#3f6b3c"><path d="M640 182c2-18 3-30 2-40l3 0c1 10 0 22-1 40z" fill="#5b4a33" /><path d="M643 142c-14-6-26-2-32 6 10-6 20-6 32-6zm2 0c12-8 26-6 32 2-10-4-20-4-32-2zm-1 0c-4-10-14-16-24-14 8 2 16 6 24 14zm1 0c6-10 16-12 24-10-8 2-16 4-24 10z" /></g>
      <rect y="178" width="1200" height="62" fill="url(#hb-ground)" />
      {/* road */}
      <path d="M0 206 H1200 V232 H0Z" fill="#4a4a46" />
      <path d="M0 219 H1200" stroke="#e9d9a8" strokeWidth="2" strokeDasharray="22 18" className="hb-lane" />
      {/* truck */}
      <g className="hb-truck" transform="translate(-40 0)">
        <ellipse cx="640" cy="214" rx="150" ry="6" fill="#000" opacity=".25" />
        <rect x="560" y="118" width="210" height="80" rx="5" fill="url(#hb-trailer)" />
        <rect x="560" y="118" width="210" height="6" fill="#2aa368" opacity=".6" />
        <image href="/logo.png" x="636" y="128" width="60" height="60" opacity=".95" />
        <path d="M498 198 V150 Q500 132 518 128 L548 126 Q556 126 556 134 V198Z" fill="url(#hb-cab)" />
        <path d="M506 150 Q508 138 520 136 L540 135 V158 H506Z" fill="#cfe9e0" opacity=".85" />
        <rect x="498" y="176" width="10" height="10" rx="2" fill="#ffe7a3" />
        <rect x="498" y="190" width="272" height="10" fill="#1d2a24" />
        {[528, 600, 712, 742].map((x) => <g key={x}><circle cx={x} cy="202" r="12" fill="#151b18" /><circle cx={x} cy="202" r="5" fill="#9aa59f" /></g>)}
      </g>
      <rect width="1200" height="240" fill="url(#hb-shade)" />
    </svg>
  );
}

/** Card with a title row (title, optional note and tools on the end). */
export function Panel({ title, note, tools, children, className = '', style, pad = true }: { title?: ReactNode; note?: ReactNode; tools?: ReactNode; children: ReactNode; className?: string; style?: CSSProperties; pad?: boolean }) {
  const { t } = useLang();
  return (
    <section className={`card pcard ${pad ? '' : 'flush'} ${className}`} style={style}>
      {(title || tools) && (
        <div className="pcard-h">
          <div>{title && <h3>{typeof title === 'string' ? t(title) : title}</h3>}{note && <span className="sub">{typeof note === 'string' ? t(note) : note}</span>}</div>
          {tools && <div className="pcard-tools">{tools}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

/** Filter chips with counts. */
export function FilterChips<K extends string>({ items, value, onChange }: { items: { k: K; label: string; n?: number }[]; value: K; onChange: (k: K) => void }) {
  const { t } = useLang();
  return (
    <div className="fchips" role="tablist">
      {items.map((i) => (
        <button key={i.k} role="tab" aria-selected={value === i.k} className={`fchip ${value === i.k ? 'on' : ''}`} onClick={() => onChange(i.k)}>
          {t(i.label)}{i.n != null && <span className="fc-n">({i.n})</span>}
        </button>
      ))}
    </div>
  );
}

/** Inline search field used in toolbars. */
export function SearchField({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  const { t } = useLang();
  return (
    <label className="sfield"><Icon n="search" />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={t(placeholder)} aria-label={t(placeholder)} />
      {value && <button type="button" className="iconbtn sm" onClick={() => onChange('')} aria-label={t('Clear')}><Icon n="close" /></button>}
    </label>
  );
}

/** Toolbar row: chips on the start, tools on the end. */
export function Toolbar({ children, end }: { children?: ReactNode; end?: ReactNode }) {
  return <div className="toolbar"><div className="tb-start">{children}</div>{end && <div className="tb-end">{end}</div>}</div>;
}

/** Tabs inside a side panel or card. */
export function Tabs<K extends string>({ items, value, onChange }: { items: [K, string][]; value: K; onChange: (k: K) => void }) {
  const { t } = useLang();
  return (
    <div className="ptabs" role="tablist">
      {items.map(([k, l]) => <button key={k} role="tab" aria-selected={value === k} className={value === k ? 'on' : ''} onClick={() => onChange(k)}>{t(l)}</button>)}
    </div>
  );
}

/** Key / value list for details panels. */
export function KV({ rows }: { rows: [string, ReactNode][] }) {
  const { t } = useLang();
  return <dl className="kv">{rows.filter(([, v]) => v != null && v !== '').map(([k, v]) => <div key={k}><dt>{t(k)}</dt><dd>{v}</dd></div>)}</dl>;
}

/** Donut with a centre total and a legend (status mixes). */
export function Donut({ parts, total, label }: { parts: { label: string; n: number; color: string }[]; total?: number; label: string }) {
  const { t } = useLang();
  const real = parts.reduce((s, p) => s + p.n, 0), sum = Math.max(1, real);
  const r = 38, c = 2 * Math.PI * r;
  let off = 0;
  return (
    <div className="donut">
      <svg viewBox="0 0 100 100" width="112" height="112" role="img" aria-label={`${t(label)}: ${parts.map((p) => `${t(p.label)} ${p.n}`).join(', ')}`}>
        <circle cx="50" cy="50" r={r} fill="none" stroke="var(--md-surface-container-high)" strokeWidth="13" />
        {parts.map((p) => {
          const len = (p.n / sum) * c; const el = <circle key={p.label} cx="50" cy="50" r={r} fill="none" stroke={p.color} strokeWidth="13" strokeDasharray={`${Math.max(0, len - 1.5)} ${c}`} strokeDashoffset={-off} transform="rotate(-90 50 50)" className="donut-seg" />;
          off += len; return el;
        })}
        <text x="50" y="50" textAnchor="middle" className="donut-n">{total ?? real}</text>
        <text x="50" y="64" textAnchor="middle" className="donut-l">{t('Total')}</text>
      </svg>
      <ul>
        {parts.map((p) => <li key={p.label}><i style={{ background: p.color }} /><span>{t(p.label)}</span><b>{p.n}</b><small>{Math.round((p.n / sum) * 100)}%</small></li>)}
      </ul>
    </div>
  );
}

/** Progress ring with a target line under it. */
export function Ring({ value, size = 104, label }: { value: number | null; size?: number; label: string }) {
  const { t } = useLang();
  const r = 40, c = 2 * Math.PI * r, v = Math.max(0, Math.min(1, value ?? 0));
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} role="img" aria-label={`${t(label)}: ${value == null ? '–' : `${Math.round(v * 100)}%`}`} className="pring">
      <circle cx="50" cy="50" r={r} fill="none" stroke="var(--md-surface-container-high)" strokeWidth="10" />
      <circle cx="50" cy="50" r={r} fill="none" stroke="var(--md-primary)" strokeWidth="10" strokeLinecap="round" strokeDasharray={`${v * c} ${c}`} transform="rotate(-90 50 50)" className="pring-v" />
      <text x="50" y="57" textAnchor="middle">{value == null ? '–' : `${Math.round(v * 100)}%`}</text>
    </svg>
  );
}

/** Small "⋯" menu for a table row. */
export function RowMenu({ items }: { items: { icon: string; label: string; onClick?: () => void; href?: string; danger?: boolean }[] }) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  return (
    <div className="rowmenu" onClick={(e) => e.stopPropagation()} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOpen(false); }}>
      <button type="button" className="iconbtn sm" aria-label={t('More actions')} aria-expanded={open} onClick={() => setOpen(!open)}><Icon n="more_horiz" /></button>
      {open && (
        <div className="rm-pop" role="menu">
          {items.map((i) => i.href
            ? <a key={i.label} role="menuitem" href={i.href} target={i.href.startsWith('/waybill') || i.href.startsWith('/invoice') ? '_blank' : undefined} rel="noreferrer" className={i.danger ? 'danger' : ''}><Icon n={i.icon} />{t(i.label)}</a>
            : <button key={i.label} role="menuitem" className={i.danger ? 'danger' : ''} onClick={() => { setOpen(false); i.onClick?.(); }}><Icon n={i.icon} />{t(i.label)}</button>)}
        </div>
      )}
    </div>
  );
}
