'use client';
import Link from 'next/link';
import { useState } from 'react';
import { api } from '../lib/api';
import { useLang } from '../lib/i18n';

const STEPS = [
  ['Request', 'Tell us the cargo, route, truck type and pickup time. Add photos if it helps.'],
  ['Fixed-price quote', 'A dispatcher checks verified carriers on your lane and sends one clear price with VAT, arrival window and waiting rules.'],
  ['Track', 'Approve and follow every milestone: truck confirmed, loaded with photos, in transit, arrived.'],
  ['Proof & invoice', 'The receiver signs on the driver’s phone. You get the digital proof of delivery and the invoice at once.'],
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
  ['No joining fee', 'Free to join while we build volume on the corridor.'],
];

export default function Home() {
  const { t, lang, toggle, dark, setTheme } = useLang();
  return (
    <div className="site">
      <header className="site-head">
        <Link href="/" className="display" style={{ fontSize: 22, color: 'var(--on-brand)', display: 'flex', alignItems: 'center', gap: 10 }}><img src="/logo.png" alt="" width={36} height={36} style={{ borderRadius: 10 }} />Rahelah</Link>
        <nav className="site-nav" aria-label="Main">
          <a href="#how">{t('How it works')}</a><a href="#shippers">{t('For shippers')}</a><a href="#carriers">{t('For carriers')}</a><a href="#contact">{t('Contact us')}</a>
          <button className="link light" onClick={toggle}>{lang === 'ar' ? 'English' : 'العربية'}</button>
          <button className="iconbtn" onClick={() => setTheme(dark ? 'light' : 'dark')} aria-label={dark ? 'Light theme' : 'Dark theme'}><span className="ms" aria-hidden="true">{dark ? 'light_mode' : 'dark_mode'}</span></button>
          <Link href="/login" className="btn ghost">{t('Sign in')}</Link>
          <Link href="/signup" className="btn amber small">{t('Request a truck')}</Link>
        </nav>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <span className="eyebrow">Managed B2B freight · Oman</span>
          <h1>{t('Book verified trucks across Oman')}</h1>
          <p>Pickups, Dynas and car carriers for building materials, palletised goods, steel and vehicles. One request, a fixed price, live milestones and digital proof of delivery.</p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Link href="/signup" className="btn amber">{t('Request a truck')}</Link>
            <Link href="/signup?as=carrier" className="btn ghost">Register your trucks</Link>
          </div>
          <span className="hero-note">Daily service on Muscat · Barka · Sohar. Nationwide requests quoted on a confirmed basis.</span>
        </div>
        <div className="hero-card card" aria-label="Example quote">
          <span className="sub">Example quote · Barka → Sohar · 168 km</span>
          <span className="display" style={{ fontSize: 34 }}>OMR 167.045</span>
          <span className="sub">Dyna · steel 6 t · incl. 5% VAT</span>
          <div className="calc" style={{ marginTop: 8 }}>
            <div><span>Arrival window</span><b>07:00–09:00</b></div>
            <div><span>Free loading time</span><b>2 h</b></div>
            <div><span>Proof of delivery</span><b>Signed, digital</b></div>
          </div>
        </div>
      </section>

      <section id="how" className="band">
        <h2>{t('How it works')}</h2>
        <div className="steps">{STEPS.map(([h, p], i) => (
          <div key={h} className="step"><span className="num">{i + 1}</span><b>{h}</b><p>{p}</p></div>
        ))}</div>
      </section>

      <section id="shippers" className="band split">
        <div><span className="eyebrow dark">{t('For shippers')}</span><h2>Freight you can plan around</h2>
          <p className="lead">For building-material distributors, steel and pipe traders, manufacturers and contractors who move loads every week.</p>
          <Link href="/signup" className="btn primary">Open a shipper account</Link></div>
        <div className="benefits">{SHIPPER.map(([h, p]) => <div key={h} className="card benefit"><b>{h}</b><p>{p}</p></div>)}</div>
      </section>

      <section id="carriers" className="band split alt">
        <div><span className="eyebrow dark">{t('For carriers')}</span><h2>More loads, paid on time</h2>
          <p className="lead">For fleet companies and owner-operators with pickups, Dynas and car carriers who want reliable B2B work.</p>
          <Link href="/signup?as=carrier" className="btn primary">Register your fleet</Link></div>
        <div className="benefits">{CARRIER.map(([h, p]) => <div key={h} className="card benefit"><b>{h}</b><p>{p}</p></div>)}</div>
      </section>

      <section className="band">
        <h2>Coverage</h2>
        <div className="steps">
          {[['Muscat · Barka · Sohar', 'Verified carriers and backups, daily'], ['Nizwa and inland', 'Scheduled where supply is confirmed'], ['Duqm', 'Manual quotation, pre-planned moves'], ['Salalah and Dhofar', 'Pre-booked with local partners']].map(([h, p]) => (
            <div key={h} className="step"><b>{h}</b><p>{p}</p></div>))}
        </div>
        <p className="sub" style={{ marginTop: 12 }}>Standard non-hazardous loads only. Oversized and abnormal cargo is handled case by case with qualified partners.</p>
      </section>

      <Contact />

      <footer className="site-foot">
        <span>© {new Date().getFullYear()} Rahelah</span>
        <span style={{ display: 'flex', gap: 16 }}><Link href="/login">{t('Sign in')}</Link><Link href="/signup">{t('Sign up')}</Link></span>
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
      <div><h2>{t('Contact us')}</h2><p className="lead">Have a load coming up or trucks with spare capacity? Leave your details and a dispatcher will call you back.</p></div>
      {state === 'sent' ? <div className="card benefit"><b>Thank you.</b><p>We will call you shortly.</p></div> : (
        <form className="card panel" onSubmit={submit} style={{ flex: '2 1 420px', maxWidth: 720 }}>
          <div className="grid2" style={{ gap: 10 }}>
            <div className="field"><label className="lbl" htmlFor="cn">Name</label><input id="cn" value={f.name} onChange={set('name')} required minLength={2} /></div>
            <div className="field"><label className="lbl" htmlFor="cc">Company</label><input id="cc" value={f.company} onChange={set('company')} required minLength={2} /></div>
            <div className="field"><label className="lbl" htmlFor="cp">Mobile (+968)</label><input id="cp" value={f.phone} onChange={set('phone')} required inputMode="tel" /></div>
            <div className="field"><label className="lbl" htmlFor="ci">I am a</label><select id="ci" value={f.interest} onChange={set('interest')}><option value="shipper">Shipper</option><option value="carrier">Carrier</option></select></div>
          </div>
          <div className="field"><label className="lbl" htmlFor="cm">Message (optional)</label><textarea id="cm" rows={3} value={f.message} onChange={set('message')} /></div>
          {state === 'error' && <span className="err">{err}</span>}
          <button className="btn primary">Send</button>
        </form>
      )}
    </section>
  );
}
