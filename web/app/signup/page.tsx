'use client';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { useOtp } from '../../components/OtpForm';
import { CITIES, api, homeFor, setToken } from '../../lib/api';
import { useLang } from '../../lib/i18n';

function SignupForm() {
  const router = useRouter();
  const { t, lang, toggle } = useLang();
  const params = useSearchParams();
  const [type, setType] = useState<'SHIPPER' | 'CARRIER'>(params.get('as') === 'carrier' ? 'CARRIER' : 'SHIPPER');
  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [cr, setCr] = useState('');
  const [city, setCity] = useState('Muscat');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const otp = useOtp('register');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null); setBusy(true);
    try {
      if (!otp.sent) await otp.send();
      else {
        const r = await api('/auth/register', { method: 'POST', body: { phone: otp.e164, code: otp.code, type, name, companyName: company, crNumber: cr || undefined, city } });
        setToken(r.token);
        router.replace(type === 'CARRIER' ? '/carrier/documents' : homeFor(r.user.role));
      }
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }

  return (
    <form className="box" onSubmit={submit} style={{ width: 'min(460px, 92vw)' }}>
      <Link href="/" className="display" style={{ fontSize: 22, color: 'var(--md-on-surface)', display: 'flex', alignItems: 'center', gap: 10 }}><img src="/logo.png" alt="" width={40} height={40} style={{ borderRadius: 12 }} />{t('Rahelah')}</Link>
      <button type="button" className="link" style={{ position: 'absolute', insetInlineEnd: 20, top: 22 }} onClick={toggle}>{lang === 'ar' ? 'English' : 'العربية'}</button>
      <h2 style={{ fontSize: 22 }}>{t('Create a business account')}</h2>
      <div className="seg" style={{ gridTemplateColumns: '1fr 1fr' }} role="radiogroup" aria-label={t('Account type')}>
        <button type="button" role="radio" aria-checked={type === 'SHIPPER'} className={type === 'SHIPPER' ? 'on' : ''} onClick={() => setType('SHIPPER')} disabled={otp.sent}>{t('I ship goods')}</button>
        <button type="button" role="radio" aria-checked={type === 'CARRIER'} className={type === 'CARRIER' ? 'on' : ''} onClick={() => setType('CARRIER')} disabled={otp.sent}>{t('I own trucks')}</button>
      </div>
      <span className="sub">{t(type === 'SHIPPER' ? 'Request trucks right away. Payment terms are agreed with our team.' : 'After sign-up, upload your CR, Naql card and insurance. We verify carriers before sending jobs.')}</span>
      {otp.fields(<>
        <div className="field"><label className="lbl" htmlFor="name">{t('Your name')}</label><input id="name" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} disabled={otp.sent} /></div>
        <div className="field"><label className="lbl" htmlFor="company">{t('Company name')}</label><input id="company" value={company} onChange={(e) => setCompany(e.target.value)} required minLength={2} disabled={otp.sent} /></div>
        <div className="grid2" style={{ gap: 10 }}>
          <div className="field"><label className="lbl" htmlFor="cr">{t(type === 'SHIPPER' ? 'CR number (optional)' : 'CR number')}</label><input id="cr" value={cr} onChange={(e) => setCr(e.target.value)} required={type === 'CARRIER'} disabled={otp.sent} /></div>
          <div className="field"><label className="lbl" htmlFor="city">{t('City')}</label><select id="city" value={city} onChange={(e) => setCity(e.target.value)} disabled={otp.sent}>{CITIES.map((c) => <option key={c} value={c}>{t(c)}</option>)}</select></div>
        </div>
      </>)}
      {err && <span className="err">{t(err)}</span>}
      <button className="btn primary" style={{ height: 46 }} disabled={busy}>{t(otp.sent ? 'Create account' : 'Send verification code')}</button>
      <span className="sub">{t('Already have an account?')} <Link href="/login" style={{ fontWeight: 600 }}>{t('Sign in')}</Link></span>
    </form>
  );
}

export default function Signup() {
  return <div className="login"><Suspense><SignupForm /></Suspense></div>;
}
