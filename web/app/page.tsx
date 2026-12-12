'use client';
import Link from 'next/link';
import LogoMorph from '../components/LogoMorph';
import LangSwitch from '../components/LangSwitch';
import { CSSProperties, ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { api, route } from '../lib/api';
import { useLang } from '../lib/i18n';

const CorridorScene = dynamic(() => import('../components/landing/CorridorScene'), { ssr: false });
const FleetScene = dynamic(() => import('../components/landing/FleetScene'), { ssr: false });
const OmanMap = dynamic(() => import('../components/landing/OmanMap'), { ssr: false });

const STEPS = [
  ['Request', 'Tell us the cargo, route, truck type and pickup time, any hour of the day. Add photos if it helps.'],
  ['Fixed-price quote', 'A dispatcher checks verified carriers near you and sends one clear price with VAT, arrival window and waiting rules.'],
  ['Track', 'Approve and follow every milestone: truck confirmed, loaded with photos, in transit, arrived.'],
  ['Proof & invoice', 'The receiver signs on the driver’s phone. You get the digital proof of delivery and the invoice at once.'],
];
/** The brand promise: Rahelah is the one you call, and it shows up. */
const RESCUE = [
  ['24/7 dispatch desk', 'A real person answers day and night, on weekends and on Eid. Call, WhatsApp or book in the app.', 'support_agent'],
  ['Urgent trucks', 'Site waiting, line stopped, shipment stuck at the port? Mark it urgent and we find the nearest verified truck.', 'bolt'],
  ['Breakdown backup', 'If a truck breaks down on the way, we arrange a replacement and move your cargo, and keep you posted.', 'car_crash'],
  ['With you until delivery', 'One named dispatcher follows your load from pickup to signature and steps in if anything slips.', 'shield_with_heart'],
];
const SHIPPER = [
  ['Confirmed arrival windows', 'No more calling around to find out when a truck will come.'],
  ['One request, vetted carriers', 'Every carrier is checked for CR, Naql card and insurance before taking a job.'],
  ['No surprise charges', 'Waiting time, cancellation and loading rules are published with every quote.'],
  ['A named dispatcher', 'One person who owns your shipment and escalates if anything slips.'],
];
const CARRIER = [
  ['Steady B2B loads', 'Recurring industrial and construction freight, plus return loads on your routes.'],
  ['Paid within 7 days', 'Payment scheduled within seven days of a signed proof of delivery.'],
  ['Less paperwork', 'Digital job cards, photos, signatures and payout statements in one app.'],
  ['No joining fee', 'Free to join while we build volume across Oman.'],
];

const STATS: [number, string, string, string][] = [
  [24, '/7', 'dispatch desk, every day of the year', 'support_agent'],
  [11, '', 'governorates covered', 'map'],
  [7, ' days', 'from proof of delivery to carrier payout', 'payments'],
  [100, '%', 'digital proof of delivery', 'draw'],
];
const FLEET = [
  { name: 'Pickup truck', cap: '1.5 t', icon: 'airport_shuttle', use: 'Urgent parts, pallets and small site deliveries inside cities.' },
  { name: 'Dyna', cap: '7 t', icon: 'local_shipping', use: 'Building materials, steel, pipes and palletised goods between cities.' },
  { name: 'Car carrier', cap: '20 t', icon: 'directions_car', use: 'Dealer and fleet vehicle moves, and recovering vehicles, up to 4 cars per trip.' },
];
const STEP_ICONS = ['edit_note', 'request_quote', 'route', 'task_alt'];
const SHIP_ICONS = ['schedule', 'verified_user', 'price_check', 'support_agent'];
const CARR_ICONS = ['inventory_2', 'payments', 'phone_iphone', 'handshake'];

/** Adds .in when the element scrolls into view (once). */
function useReveal() {
  useEffect(() => {
    const els = document.querySelectorAll('.reveal');
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { els.forEach((e) => e.classList.add('in')); return; }
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.15 });
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, []);
}

function Tilt3D({ children, className = '', style }: { children: ReactNode; className?: string; style?: CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null);
  const move = (e: React.PointerEvent) => {
    const el = ref.current; if (!el || e.pointerType !== 'mouse') return;
    const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    el.style.setProperty('--rx', `${(-y * 10).toFixed(2)}deg`); el.style.setProperty('--ry', `${(x * 12).toFixed(2)}deg`);
    el.style.setProperty('--gx', `${(x + 0.5) * 100}%`); el.style.setProperty('--gy', `${(y + 0.5) * 100}%`);
  };
  const leave = () => { ref.current?.style.setProperty('--rx', '0deg'); ref.current?.style.setProperty('--ry', '0deg'); };
  return <div ref={ref} className={`t3d ${className}`} style={style} onPointerMove={move} onPointerLeave={leave}>{children}</div>;
}

function Counter({ to, suffix }: { to: number; suffix: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [v, setV] = useState(0);
  useEffect(() => {
    const el = ref.current!;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { setV(to); return; }
    let raf = 0;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return; io.disconnect();
      const t0 = performance.now();
      const tick = (t: number) => { const p = Math.min(1, (t - t0) / 1400); setV(Math.round(to * (1 - Math.pow(1 - p, 3)))); if (p < 1) raf = requestAnimationFrame(tick); };
      raf = requestAnimationFrame(tick);
    });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [to]);
  return <span ref={ref} dir="ltr">{v}{suffix}</span>;
}

export default function Home() {
  const { t, lang, toggle, dark, setTheme } = useLang();
  const [truck, setTruck] = useState(1);
  const [scrolled, setScrolled] = useState(false);
  const pick = useCallback((i: number) => setTruck(i), []);
  useReveal();
  useEffect(() => {
    const on = () => {
      setScrolled(window.scrollY > 24);
      // Drives the scroll-linked depth effects in CSS (hero copy lifts away, quote card tilts).
      document.documentElement.style.setProperty('--sy', String(Math.min(1, window.scrollY / Math.max(1, innerHeight))));
    };
    on(); window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  return (
    <div className="site">
      <header className={`site-head glass ${scrolled ? 'solid' : ''}`}>
        <Link href="/" className="display" style={{ fontSize: 22, color: 'var(--on-brand)', display: 'flex', alignItems: 'center', gap: 10 }}><LogoMorph size={40} />{t('Rahelah')}</Link>
        <nav className="site-nav" aria-label={t('Main')}>
          <a href="#help">{t('Always there')}</a><a href="#coverage">{t('Coverage')}</a><a href="#how">{t('How it works')}</a><a href="#fleet">{t('Fleet')}</a><a href="#shippers">{t('For shippers')}</a><a href="#carriers">{t('For carriers')}</a><a href="#contact">{t('Contact us')}</a><Link href="/guide">{t('Guide')}</Link>
          <LangSwitch variant="link" className="light" />
          <button className="iconbtn" onClick={() => setTheme(dark ? 'light' : 'dark')} aria-label={t(dark ? 'Light theme' : 'Dark theme')}><span className="ms" aria-hidden="true">{dark ? 'light_mode' : 'dark_mode'}</span></button>
          <Link href="/login" className="btn ghost">{t('Sign in')}</Link>
          <Link href="/signup" className="btn amber small">{t('Request a truck')}</Link>
        </nav>
      </header>

      <section className="hero3d">
        <CorridorScene lang={lang} />
        <div className="hero3d-shade" aria-hidden="true" />
        <div className="hero3d-copy">
          <span className="eyebrow"><span className="live-dot" />{t('On call 24/7 · across Oman')}</span>
          <h1>{t('Ready when you need a truck, anywhere in Oman')}</h1>
          <p>{t('Rahelah is the freight partner you can call at any hour. From Musandam to Dhofar, our dispatch desk finds a verified truck, stays with your load and steps in if anything goes wrong.')}</p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Link href="/signup" className="btn amber big">{t('Request a truck')}<span className="ms flip" aria-hidden="true">arrow_forward</span></Link>
            <a href="#help" className="btn ghost big"><span className="ms" aria-hidden="true">support_agent</span>{t('How we help')}</a>
          </div>
          <span className="hero-note">{t('Pickups, Dynas and car carriers for building materials, steel, palletised goods and vehicles. Fixed price, live tracking, digital proof of delivery.')}</span>
        </div>
        <Tilt3D className="quote3d">
          <div className="q-layer" aria-label={t('Example quote')}>
            <span className="sub">{t('Example quote')} · {route('Barka', 'Sohar')} · <bdi dir="ltr">168 {t('km')}</bdi></span>
            <span className="display" style={{ fontSize: 32 }}><bdi dir="ltr">{t('OMR')} 167.045</bdi></span>
            <span className="sub">{t('Dyna')} · {t('steel 6 t')} · {t('incl. 5% VAT')}</span>
            <div className="calc" style={{ marginTop: 8 }}>
              <div><span>{t('Arrival window')}</span><b dir="ltr">07:00–09:00</b></div>
              <div><span>{t('Free loading time')}</span><b>{t('2 h')}</b></div>
              <div><span>{t('Proof of delivery')}</span><b>{t('Signed, digital')}</b></div>
            </div>
            <div className="q-track"><span className="q-dot a" /><span className="q-line"><i /></span><span className="q-dot b" /></div>
            <div className="q-legs"><span>{t('Barka')}</span><span>{t('In transit')}</span><span>{t('Sohar')}</span></div>
          </div>
        </Tilt3D>
        <a href="#stats" className="scroll-cue" aria-label={t('Scroll down')}><span className="ms" aria-hidden="true">expand_more</span></a>
      </section>

      <section id="stats" className="stats-band">
        {STATS.map(([n, suf, label, icon], i) => (
          <div key={label} className="stat3d reveal" style={{ '--d': i } as CSSProperties}>
            <span className="ms" aria-hidden="true">{icon}</span>
            <b><Counter to={n} suffix={t(suf)} /></b><span>{t(label)}</span>
          </div>
        ))}
      </section>

      <section id="help" className="band rescue">
        <div className="rescue-head">
          <span className="eyebrow dark reveal">{t('Always there')}</span>
          <h2 className="reveal">{t('When a load can’t wait, we answer')}</h2>
          <p className="lead reveal">{t('Rahelah means the trusted camel that carries you through the journey. That is the job: be there when you call, find the help, and see it through.')}</p>
        </div>
        <div className="rescue-grid">
          {RESCUE.map(([h, p, icon], i) => (
            <Tilt3D key={h} className="card rescue-card reveal" style={{ '--d': i } as CSSProperties}>
              <span className="rescue-icon" aria-hidden="true"><span className="ms fill">{icon}</span><i /></span>
              <b>{t(h)}</b><p>{t(p)}</p>
            </Tilt3D>
          ))}
        </div>
      </section>

      <OmanMap />

      <section id="how" className="band journey">
        <span className="eyebrow dark reveal">{t('From request to invoice')}</span>
        <h2 className="reveal">{t('How it works')}</h2>
        <div className="road reveal" aria-hidden="true"><span className="road-truck"><span className="ms">local_shipping</span></span></div>
        <ol className="journey-steps">{STEPS.map(([h, p], i) => (
          <li key={h} className="reveal" style={{ '--d': i } as CSSProperties}>
            <Tilt3D className="jcard">
              <span className="jnum">{i + 1}</span>
              <span className="jicon ms" aria-hidden="true">{STEP_ICONS[i]}</span>
              <b>{t(h)}</b><p>{t(p)}</p>
            </Tilt3D>
          </li>
        ))}</ol>
      </section>

      <section id="fleet" className="band fleet-band">
        <div className="fleet-copy">
          <span className="eyebrow dark reveal">{t('Fleet')}</span>
          <h2 className="reveal">{t('The right truck for every load')}</h2>
          <p className="lead reveal">{t('Every request is matched to the smallest truck that carries it safely, so you never pay for empty space. Weight limits are checked when you book.')}</p>
          <div className="fleet-pick" role="tablist" aria-label={t('Truck types')}>
            {FLEET.map((f, i) => (
              <button key={f.name} role="tab" aria-selected={truck === i} className={truck === i ? 'on' : ''} onClick={() => setTruck(i)}>
                <span className="ms" aria-hidden="true">{f.icon}</span><span><b>{t(f.name)}</b><small>{t('up to {n}', { n: t(f.cap) })}</small></span>
              </button>
            ))}
          </div>
          <p className="fleet-use" aria-live="polite"><b>{t('{name}, up to {cap}.', { name: t(FLEET[truck].name), cap: t(FLEET[truck].cap) })}</b> {t(FLEET[truck].use)}</p>
        </div>
        <div className="fleet-stage reveal"><FleetScene active={truck} onPick={pick} /><span className="fleet-hint">{t('Tap a truck')}</span></div>
      </section>

      <section id="shippers" className="band split">
        <div><span className="eyebrow dark reveal">{t('For shippers')}</span><h2 className="reveal">{t('Freight you can plan around')}</h2>
          <p className="lead reveal">{t('For building-material distributors, steel and pipe traders, manufacturers and contractors who move loads every week.')}</p>
          <Link href="/signup" className="btn primary reveal">{t('Open a shipper account')}</Link></div>
        <div className="benefits">{SHIPPER.map(([h, p], i) => (
          <Tilt3D key={h} className="card benefit reveal" style={{ '--d': i } as CSSProperties}><span className="bicon ms" aria-hidden="true">{SHIP_ICONS[i]}</span><b>{t(h)}</b><p>{t(p)}</p></Tilt3D>
        ))}</div>
      </section>

      <section id="carriers" className="band split alt">
        <div><span className="eyebrow dark reveal">{t('For carriers')}</span><h2 className="reveal">{t('More loads, paid on time')}</h2>
          <p className="lead reveal">{t('For fleet companies and owner-operators with pickups, Dynas and car carriers who want reliable B2B work.')}</p>
          <Link href="/signup?as=carrier" className="btn primary reveal">{t('Register your fleet')}</Link></div>
        <div className="benefits">{CARRIER.map(([h, p], i) => (
          <Tilt3D key={h} className="card benefit reveal" style={{ '--d': i } as CSSProperties}><span className="bicon ms amber" aria-hidden="true">{CARR_ICONS[i]}</span><b>{t(h)}</b><p>{t(p)}</p></Tilt3D>
        ))}</div>
      </section>

      <section className="cta-band reveal">
        <div><h2>{t('Need a truck now?')}</h2><p>{t('Day or night, send the route and cargo. A dispatcher replies with a fixed price and stays with you to delivery.')}</p></div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <Link href="/signup" className="btn amber big">{t('Request a truck')}</Link>
          <a href="#contact" className="btn ghost big">{t('Contact us')}</a>
        </div>
      </section>

      <Contact />

      <footer className="site-foot">
        <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><img src="/logo.png" alt="" width={22} height={22} style={{ borderRadius: 6 }} />© {new Date().getFullYear()} Rahelah | راحلة</span>
        <span className="sub">{t('Standard non-hazardous loads. Oversized and abnormal cargo is handled case by case with qualified partners.')}</span>
        <span style={{ display: 'flex', gap: 16 }}><Link href="/guide">{t('Guide')}</Link><Link href="/developers">{t('Developers')}</Link><Link href="/login">{t('Sign in')}</Link><Link href="/signup">{t('Sign up')}</Link></span>
      </footer>
    </div>
  );
}

function Contact() {
  const { t } = useLang();
  const [f, setF] = useState({ name: '', company: '', phone: '', interest: 'shipper', message: '' });
  const [state, setState] = useState<'idle' | 'sent' | 'error'>('idle');
  const [err, setErr] = useState('');
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api('/public/leads', { method: 'POST', body: { ...f, phone: `+968${f.phone.replace(/\D/g, '')}`, message: f.message || undefined } });
      setState('sent');
    } catch (e: any) { setState('error'); setErr(e.message); }
  };
  return (
    <section id="contact" className="band split">
      <div><h2>{t('Contact us')}</h2><p className="lead">{t('Have a load coming up, an urgent move, or trucks with spare capacity? Leave your details and a dispatcher will call you back, any time.')}</p></div>
      {state === 'sent' ? <div className="card benefit"><b>{t('Thank you.')}</b><p>{t('We will call you shortly.')}</p></div> : (
        <form className="card panel" onSubmit={submit} style={{ flex: '2 1 420px', maxWidth: 720 }}>
          <div className="grid2" style={{ gap: 10 }}>
            <div className="field"><label className="lbl" htmlFor="cn">{t('Name')}</label><input id="cn" value={f.name} onChange={set('name')} required minLength={2} /></div>
            <div className="field"><label className="lbl" htmlFor="cc">{t('Company')}</label><input id="cc" value={f.company} onChange={set('company')} required minLength={2} /></div>
            <div className="field"><label className="lbl" htmlFor="cp">{t('Mobile (+968)')}</label><input id="cp" value={f.phone} onChange={set('phone')} required inputMode="tel" /></div>
            <div className="field"><label className="lbl" htmlFor="ci">{t('I am a')}</label><select id="ci" value={f.interest} onChange={set('interest')}><option value="shipper">{t('Shipper')}</option><option value="carrier">{t('Carrier')}</option></select></div>
          </div>
          <div className="field"><label className="lbl" htmlFor="cm">{t('Message (optional)')}</label><textarea id="cm" rows={3} value={f.message} onChange={set('message')} /></div>
          {state === 'error' && <span className="err">{t(err)}</span>}
          <button className="btn primary">{t('Send')}</button>
        </form>
      )}
    </section>
  );
}
