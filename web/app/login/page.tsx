'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useOtp } from '../../components/OtpForm';
import { api, homeFor, setToken } from '../../lib/api';
import { useLang } from '../../lib/i18n';

type Mode = 'code' | 'password' | 'reset';

export default function Login() {
  const router = useRouter();
  const { t, lang, toggle } = useLang();
  const [mode, setMode] = useState<Mode>('code');
  const otp = useOtp('login');
  const [ident, setIdent] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const enter = (r: { token: string; user: { role: string } }) => {
    if (r.user.role === 'DRIVER') throw new Error(t('Driver accounts use the Rahelah mobile app.'));
    setToken(r.token);
    router.replace(homeFor(r.user.role));
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null); setBusy(true);
    try {
      if (mode === 'password') enter(await api('/auth/login', { method: 'POST', body: { login: ident, password } }));
      else if (!otp.sent) await otp.send();
      else if (mode === 'reset') enter(await api('/auth/password/reset', { method: 'POST', body: { phone: otp.e164, code: otp.code, newPassword: password } }));
      else enter(await api('/auth/otp/verify', { method: 'POST', body: { phone: otp.e164, code: otp.code } }));
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }

  const go = (m: Mode) => { setMode(m); setErr(null); setPassword(''); };
  const pwField = (label: string, auto: string) => (
    <div className="field"><label className="lbl" htmlFor="pw">{label}</label>
      <div style={{ position: 'relative' }}>
        <input id="pw" type={show ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={auto} required minLength={mode === 'reset' ? 8 : 1} style={{ width: '100%', paddingInlineEnd: 48 }} />
        <button type="button" className="iconbtn" onClick={() => setShow(!show)} aria-label={t(show ? 'Hide password' : 'Show password')}
          style={{ position: 'absolute', insetInlineEnd: 4, top: '50%', transform: 'translateY(-50%)' }}>
          <span className="ms" aria-hidden="true">{show ? 'visibility_off' : 'visibility'}</span>
        </button>
      </div>
      {mode === 'reset' && <span className="sub">{t('At least 8 characters, with a letter and a number.')}</span>}
    </div>
  );

  return (
    <div className="login">
      <form className="box" onSubmit={submit}>
        <Link href="/" className="display" style={{ fontSize: 22, color: 'var(--md-on-surface)', display: 'flex', alignItems: 'center', gap: 10 }}><img src="/logo.png" alt="" width={40} height={40} style={{ borderRadius: 12 }} />{t('Rahelah')}</Link>
        <button type="button" className="link" style={{ position: 'absolute', insetInlineEnd: 20, top: 22 }} onClick={toggle}>{lang === 'ar' ? 'English' : 'العربية'}</button>
        <h2 style={{ fontSize: 22 }}>{t(mode === 'reset' ? 'Reset your password' : 'Sign in')}</h2>
        {mode === 'reset'
          ? <span className="sub">{t('We\'ll send a code to your mobile number, then you choose a new password.')}</span>
          : <>
            <span className="sub">{t('Shippers, carriers and the operations team all sign in here.')}</span>
            <div className="seg" role="tablist" style={{ gridTemplateColumns: '1fr 1fr' }}>
              <button type="button" role="tab" aria-selected={mode === 'code'} className={mode === 'code' ? 'on' : ''} onClick={() => go('code')} >{t('Mobile code')}</button>
              <button type="button" role="tab" aria-selected={mode === 'password'} className={mode === 'password' ? 'on' : ''} onClick={() => go('password')} >{t('Password')}</button>
            </div>
          </>}

        {mode === 'password' ? <>
          <div className="field"><label className="lbl" htmlFor="ident">{t('Username, email or mobile number')}</label>
            <input id="ident" value={ident} onChange={(e) => setIdent(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} required autoFocus /></div>
          {pwField(t('Password'), 'current-password')}
          <button type="button" className="link" style={{ alignSelf: 'flex-end', marginTop: -6 }} onClick={() => go('reset')}>{t('Forgot password?')}</button>
        </> : otp.fields(mode === 'reset' && otp.sent ? pwField(t('New password'), 'new-password') : undefined)}

        {err && <span className="err">{t(err)}</span>}
        <button className="btn primary" style={{ height: 46 }} disabled={busy}>
          {t(mode === 'password' ? 'Sign in' : !otp.sent ? 'Send code' : mode === 'reset' ? 'Save password and sign in' : 'Sign in')}
        </button>
        {mode === 'reset'
          ? <button type="button" className="link" onClick={() => go('password')}>{t('Back to sign in')}</button>
          : <span className="sub">{t('New to Rahelah?')} <Link href="/signup" style={{ fontWeight: 600 }}>{t('Create a business account')}</Link></span>}
      </form>
    </div>
  );
}
