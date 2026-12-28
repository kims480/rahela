'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import LogoMorph from '../LogoMorph';
import Contact from './Contact';
import { route } from '../../lib/api';
import { LANGS, Lang, useLang } from '../../lib/i18n';
import { CARRIER, CARR_ICONS, FLEET, RESCUE, SHIPPER, SHIP_ICONS, STEPS, STEP_ICONS } from './content';
import DATA from './oman-map.json';

/**
 * The landing page on phones (under 768px): an app-style layout with a compact top bar and a menu sheet,
 * a short hero with a live map of Oman, swipeable cards, and one sticky "Request a truck" bar.
 * The desktop page in app/page.tsx is a separate layout and is not affected.
 */

type Gov = { id: string; en: string; ar: string; rings: [number, number][][]; wilayat: { en: string; ar: string; p: [number, number] }[] };
const GOVS = DATA as unknown as Gov[];
const TIER: Record<string, 0 | 1 | 2> = {
  muscat: 0, 'batinah-south': 0, 'batinah-north': 0,
  dakhiliyah: 1, dhahirah: 1, buraimi: 1, 'sharqiyah-north': 1, 'sharqiyah-south': 1,
  musandam: 2, wusta: 2, dhofar: 2,
};
const TIERS = ['Daily service, trucks on standby', 'Scheduled runs most days', 'Pre-planned with local partners'];
const town = (name: string) => GOVS.flatMap((g) => g.wilayat).find((w) => w.en === name)!.p;
// Lanes drawn on the hero map: busiest corridors first; the first one carries the example quote.
const LANES: [string, string][] = [['Barka', 'Sohar'], ['Muscat', 'Barka'], ['Barka', 'Nizwa'], ['Muscat', 'Sur'], ['Nizwa', 'Duqm'], ['Duqm', 'Salalah']];
const lanePath = ([a, b]: [string, string]) => {
  const [x1, y1] = town(a), [x2, y2] = town(b);
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, dx = x2 - x1, dy = y2 - y1;
  return `M${x1} ${y1} Q${mx - dy * 0.18} ${my + dx * 0.18} ${x2} ${y2}`;
};
const ringPath = (r: [number, number][]) => 'M' + r.map(([x, y]) => `${x} ${y}`).join('L') + 'Z';
const HUBS = ['Muscat', 'Barka', 'Sohar', 'Nizwa', 'Sur', 'Duqm', 'Salalah'];

function HeroMap({ still }: { still: boolean }) {
  return (
    <svg className="mh-map" viewBox="-4.5 -5.5 7.7 10.1" aria-hidden="true">
      <defs>
        <filter id="mh-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation=".08" /></filter>
      </defs>
      {GOVS.map((g) => <path key={g.id} className={`mh-gov t${TIER[g.id]}`} d={g.rings.map(ringPath).join('')} />)}
      {GOVS.flatMap((g) => g.wilayat).map((w) => <circle key={w.en} className="mh-wil" cx={w.p[0]} cy={w.p[1]} r=".05" />)}
      {LANES.map((l, i) => (
        <g key={l.join()}>
          <path id={`mh-lane-${i}`} className={`mh-lane ${i === 0 ? 'hot' : ''}`} d={lanePath(l)} />
          {!still && (
            <circle className="mh-truck" r={i === 0 ? '.13' : '.09'}>
              <animateMotion dur={`${4 + i * 1.3}s`} repeatCount="indefinite" begin={`${-i * 0.7}s`}><mpath href={`#mh-lane-${i}`} /></animateMotion>
            </circle>
          )}
        </g>
      ))}
      {HUBS.map((h) => { const [x, y] = town(h); return <circle key={h} className="mh-hub" cx={x} cy={y} r=".11" />; })}
    </svg>
  );
}

/** Bottom sheet with language, theme, sections and account links. */
function MenuSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, lang, setLang, dark, setTheme } = useLang();
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    first.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', esc);
    document.documentElement.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', esc); document.documentElement.style.overflow = ''; };
  }, [open, onClose]);
  const pickLang = (l: Lang) => {
    setLang(l);
    // Each language has its own address (/, /ar, /ur); keep it in step so reloads and shares match.
    history.replaceState(null, '', l === 'en' ? '/' : `/${l}`);
  };
  const links: [string, string, string][] = [
    ['#m-help', 'Always there', 'support_agent'], ['#m-fleet', 'Fleet', 'local_shipping'], ['#m-coverage', 'Coverage', 'map'],
    ['#m-how', 'How it works', 'route'], ['#m-for', 'For shippers', 'inventory_2'], ['#m-contact', 'Contact us', 'call'],
  ];
  return (
    <div className={`msh-sheet ${open ? 'open' : ''}`} aria-hidden={!open} inert={!open}>
      <div className="msh-scrim" onClick={onClose} />
      <div className="msh-panel" role="dialog" aria-modal="true" aria-label={t('Menu')}>
        <span className="msh-grab" aria-hidden="true" />
        <div className="msh-row">
          <span className="msh-lbl"><span className="ms" aria-hidden="true">translate</span>{t('Language')}</span>
          <div className="m-seg" role="radiogroup" aria-label={t('Language')}>
            {LANGS.map((l, i) => (
              <button key={l.id} ref={i === 0 ? first : undefined} role="radio" aria-checked={lang === l.id} lang={l.id} className={lang === l.id ? 'on' : ''} onClick={() => pickLang(l.id)}>{l.name}</button>
            ))}
          </div>
        </div>
        <div className="msh-row">
          <span className="msh-lbl"><span className="ms" aria-hidden="true">dark_mode</span>{t('Dark theme')}</span>
          <button className={`m-switch ${dark ? 'on' : ''}`} role="switch" aria-checked={dark} aria-label={t('Dark theme')} onClick={() => setTheme(dark ? 'light' : 'dark')}><i /></button>
        </div>
        <nav className="msh-links" aria-label={t('Main')}>
          {links.map(([href, label, icon]) => (
            <a key={href} href={href} onClick={onClose}><span className="ms" aria-hidden="true">{icon}</span>{t(label)}</a>
          ))}
          <Link href="/guide"><span className="ms" aria-hidden="true">menu_book</span>{t('Guide')}</Link>
          <Link href="/developers"><span className="ms" aria-hidden="true">code</span>{t('Developers')}</Link>
        </nav>
        <div className="msh-acts">
          <Link href="/login" className="btn">{t('Sign in')}</Link>
          <Link href="/signup" className="btn primary">{t('Sign up')}</Link>
        </div>
      </div>
    </div>
  );
}

/** Horizontal snap carousel with page dots. */
function Swipe({ label, children, count }: { label: string; children: React.ReactNode; count: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const onScroll = () => {
    const el = ref.current; if (!el) return;
    const w = (el.firstElementChild as HTMLElement | null)?.offsetWidth || 1;
    setAt(Math.min(count - 1, Math.round(Math.abs(el.scrollLeft) / (w + 10))));
  };
  const go = (i: number) => {
    const el = ref.current, card = el?.children[i] as HTMLElement | undefined;
    card?.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' });
  };
  return (
    <>
      <div ref={ref} className="m-swipe" role="list" aria-label={label} onScroll={onScroll}>{children}</div>
      <div className="m-dots" aria-hidden="true">{Array.from({ length: count }, (_, i) => <button key={i} tabIndex={-1} className={i === at ? 'on' : ''} onClick={() => go(i)} />)}</div>
    </>
  );
}

export default function MobileLanding() {
  const { t, lang } = useLang();
  const [menu, setMenu] = useState(false);
  const close = useCallback(() => setMenu(false), []);
  const [scrolled, setScrolled] = useState(false);
  const [side, setSide] = useState<'s' | 'c'>('s');
  const [still, setStill] = useState(false);
  useEffect(() => {
    setStill(matchMedia('(prefers-reduced-motion: reduce)').matches);
    const on = () => setScrolled(window.scrollY > 8);
    on(); window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  const benefits = side === 's' ? SHIPPER : CARRIER;
  const icons = side === 's' ? SHIP_ICONS : CARR_ICONS;

  return (
    <div className="site lp-m">
      <header className={`m-bar ${scrolled ? 'solid' : ''}`}>
        <Link href="/" className="m-brand"><LogoMorph size={34} /><span>{t('Rahelah')}</span></Link>
        <Link href="/login" className="m-signin">{t('Sign in')}</Link>
        <button className="m-menu" aria-label={t('Menu')} aria-expanded={menu} onClick={() => setMenu(true)}><span className="ms" aria-hidden="true">menu</span></button>
      </header>

      <section className="m-hero">
        <span className="m-live"><span className="live-dot" />{t('On call 24/7 · across Oman')}</span>
        <h1>{t('Your truck, anywhere in Oman')}</h1>
        <p>{t('Fixed price, live tracking and a dispatcher on call day and night.')}</p>
        <div className="m-stage">
          <HeroMap still={still} />
          <div className="m-quote" aria-label={t('Example quote')}>
            <span className="mq-k">{t('Example quote')}</span>
            <b className="mq-route">{route('Barka', 'Sohar')}</b>
            <span className="mq-price"><bdi dir="ltr">{t('OMR')} 167.045</bdi></span>
            <span className="mq-k">{t('Dyna')} · {t('steel 6 t')}</span>
            <div className="q-track"><span className="q-dot a" /><span className="q-line"><i /></span><span className="q-dot b" /></div>
            <div className="mq-eta"><span>{t('Arrival window')}</span><b dir="ltr">07:00–09:00</b></div>
            <span className="mq-pill"><span className="ms fill" aria-hidden="true">verified</span>{t('Signed, digital')}</span>
          </div>
        </div>
        <div className="m-stats">
          <div><b dir="ltr">24/7</b><span>{t('Dispatch desk')}</span></div>
          <div><b>11</b><span>{t('Governorates')}</span></div>
          <div><b>7</b><span>{t('Days to payout')}</span></div>
          <div><b dir="ltr">100%</b><span>{t('Digital proof')}</span></div>
        </div>
      </section>

      <section id="m-help" className="m-sec">
        <div className="m-h"><span className="eyebrow dark">{t('Always there')}</span><h2>{t('When a load can’t wait, we answer')}</h2></div>
        <Swipe label={t('Always there')} count={RESCUE.length}>
          {RESCUE.map(([h, p, icon]) => (
            <article key={h} role="listitem" className="m-card">
              <span className="m-ic"><span className="ms fill" aria-hidden="true">{icon}</span></span>
              <b>{t(h)}</b><p>{t(p)}</p>
            </article>
          ))}
        </Swipe>
      </section>

      <section id="m-fleet" className="m-sec tint">
        <div className="m-h"><span className="eyebrow dark">{t('Fleet')}</span><h2>{t('The right truck for every load')}</h2></div>
        <Swipe label={t('Truck types')} count={FLEET.length}>
          {FLEET.map((f) => (
            <article key={f.name} role="listitem" className="m-card truck">
              <div className="mt-top">
                <span className="m-ic big"><span className="ms" aria-hidden="true">{f.icon}</span></span>
                <span className="m-cap">{t('up to {n}', { n: t(f.cap) })}</span>
              </div>
              <b>{t(f.name)}</b><p>{t(f.use)}</p>
              <Link href="/signup" className="m-more">{t('Request a truck')}<span className="ms flip" aria-hidden="true">arrow_forward</span></Link>
            </article>
          ))}
        </Swipe>
      </section>

      <section id="m-coverage" className="m-sec">
        <div className="m-h"><span className="eyebrow dark">{t('Coverage')}</span><h2>{t('11 governorates. One team on call.')}</h2></div>
        <ul className="m-tiers">
          {TIERS.map((h, i) => (
            <li key={h}><i className={`t${i}`} aria-hidden="true" /><div><b>{t(h)}</b><span>{GOVS.filter((g) => TIER[g.id] === i).map((g) => (lang === 'en' ? g.en : g.ar)).join(' · ')}</span></div></li>
          ))}
        </ul>
      </section>

      <section id="m-how" className="m-sec tint">
        <div className="m-h"><span className="eyebrow dark">{t('From request to invoice')}</span><h2>{t('How it works')}</h2></div>
        <ol className="m-steps">
          {STEPS.map(([h, p], i) => (
            <li key={h}><span className="m-step-ic"><span className="ms" aria-hidden="true">{STEP_ICONS[i]}</span></span><div><b>{i + 1}. {t(h)}</b><p>{t(p)}</p></div></li>
          ))}
        </ol>
      </section>

      <section id="m-for" className="m-sec">
        <div className="m-seg wide" role="tablist" aria-label={t('For shippers')}>
          <button role="tab" aria-selected={side === 's'} className={side === 's' ? 'on' : ''} onClick={() => setSide('s')}>{t('For shippers')}</button>
          <button role="tab" aria-selected={side === 'c'} className={side === 'c' ? 'on' : ''} onClick={() => setSide('c')}>{t('For carriers')}</button>
        </div>
        <div className="m-h" role="tabpanel"><h2>{t(side === 's' ? 'Freight you can plan around' : 'More loads, paid on time')}</h2></div>
        <ul className="m-list">
          {benefits.map(([h, p], i) => (
            <li key={h}><span className={`bicon ms ${side === 'c' ? 'amber' : ''}`} aria-hidden="true">{icons[i]}</span><div><b>{t(h)}</b><span>{t(p)}</span></div></li>
          ))}
        </ul>
        <Link href={side === 's' ? '/signup' : '/signup?as=carrier'} className="btn m-wide">{t(side === 's' ? 'Open a shipper account' : 'Register your fleet')}</Link>
      </section>

      <Contact idp="mc" id="m-contact" className="m-sec m-contact" />

      <footer className="m-foot">
        <span className="m-foot-brand"><img src="/logo.png" alt="" width={20} height={20} />© {new Date().getFullYear()} Rahelah | راحلة</span>
        <span className="sub">{t('Standard non-hazardous loads. Oversized and abnormal cargo is handled case by case with qualified partners.')}</span>
        <span className="m-foot-links"><Link href="/guide">{t('Guide')}</Link><Link href="/developers">{t('Developers')}</Link><Link href="/privacy">{t('Privacy policy')}</Link><Link href="/login">{t('Sign in')}</Link><Link href="/signup">{t('Sign up')}</Link></span>
      </footer>

      <div className="m-cta">
        <Link href="/signup" className="btn m-go">{t('Request a truck')}<span className="ms flip" aria-hidden="true">arrow_forward</span></Link>
        <a href="#m-contact" className="m-call" aria-label={t('Contact us')}><span className="ms" aria-hidden="true">support_agent</span></a>
      </div>

      <MenuSheet open={menu} onClose={close} />
    </div>
  );
}
