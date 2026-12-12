'use client';
import Link from 'next/link';
import LogoMorph from '../../components/LogoMorph';
import LangSwitch from '../../components/LangSwitch';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { MfaSetup } from '../../components/Mfa';
import { useOtp } from '../../components/OtpForm';
import { api, getToken, homeFor, saveSession } from '../../lib/api';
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

  // Second step (authenticator code) and forced authenticator setup for staff.
  const [challenge, setChallenge] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [setup, setSetup] = useState<string | null>(null);
  useEffect(() => {
    if (new URLSearchParams(location.search).get('setup') === 'mfa' && getToken()) {
      api('/auth/me').then((u) => setSetup(homeFor(u.role))).catch(() => undefined);
    }
  }, []);

  const enter = (r: { token?: string; refreshToken?: string; mfaRequired?: boolean; mfaToken?: string; mfaSetupRequired?: boolean; user: { role: string } }) => {
    if (r.user.role === 'DRIVER') throw new Error(t('Driver accounts use the Rahelah mobile app.'));
    if (r.mfaRequired) { setChallenge(r.mfaToken!); setMfaCode(''); return; }
    saveSession(r);
    if (r.mfaSetupRequired) { setSetup(homeFor(r.user.role)); return; }
    router.replace(homeFor(r.user.role));
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null); setBusy(true);
    try {
      if (challenge) enter(await api('/auth/mfa/verify', { method: 'POST', body: { mfaToken: challenge, code: mfaCode.trim() } }));
      else if (mode === 'password') enter(await api('/auth/login', { method: 'POST', body: { login: ident, password } }));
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

  if (setup) return (
    <div className="login">
      <div className="box">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><LogoMorph size={40} /><h2 style={{ fontSize: 22, margin: 0 }}>{t('Add an authenticator app')}</h2></div>
        <MfaSetup required onDone={() => router.replace(setup)} />
      </div>
    </div>
  );

  if (challenge) return (
    <div className="login">
      <form className="box" onSubmit={submit}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><LogoMorph size={40} /><h2 style={{ fontSize: 22, margin: 0 }}>{t('Two-step sign-in')}</h2></div>
        <span className="sub">{t('Enter the 6-digit code from your authenticator app.')}</span>
        <div className="field"><label className="lbl" htmlFor="mfa">{t('Code')}</label>
          <input id="mfa" dir="ltr" value={mfaCode} onChange={(e) => setMfaCode(e.target.value.slice(0, 12))} inputMode="text" autoComplete="one-time-code" autoFocus required
            style={{ fontSize: 20, letterSpacing: 6, textAlign: 'center' }} />
          <span className="sub">{t('Lost your phone? Type one of your recovery codes instead.')}</span></div>
        {err && <span className="err">{t(err)}</span>}
        <button className="btn primary" style={{ height: 46 }} disabled={busy}>{t('Verify and sign in')}</button>
        <button type="button" className="link" onClick={() => { setChallenge(null); setErr(null); }}>{t('Back to sign in')}</button>
      </form>
    </div>
  );

  return (
    <div className="login">
      <form className="box" onSubmit={submit}>
        <Link href="/" className="display" style={{ fontSize: 22, color: 'var(--md-on-surface)', display: 'flex', alignItems: 'center', gap: 10 }}><LogoMorph size={44} />{t('Rahelah')}</Link>
        <div style={{ position: 'absolute', insetInlineEnd: 20, top: 16 }}><LangSwitch variant="link" /></div>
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
