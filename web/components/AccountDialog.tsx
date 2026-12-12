'use client';
import { useEffect, useRef, useState } from 'react';
import { api, signOut, when } from '../lib/api';
import { MfaSetup } from './Mfa';
import { useLang } from '../lib/i18n';

/** Profile > Sign-in and security: username, email and password as an alternative to phone codes. */
export function AccountDialog({ me, onClose, onSaved }: { me: any; onClose: () => void; onSaved: (u: any) => void }) {
  const { t } = useLang();
  const ref = useRef<HTMLDialogElement>(null);
  const [username, setUsername] = useState(me.username ?? '');
  const [email, setEmail] = useState(me.email ?? '');
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [offers, setOffers] = useState<boolean>(!!me.marketingOptIn);
  const toggleOffers = async (on: boolean) => {
    setOffers(on);
    try { await api('/auth/me/marketing', { method: 'POST', body: { enabled: on } }); } catch (e: any) { setOffers(!on); setErr(e.message); }
  };

  useEffect(() => { ref.current?.showModal(); }, []);

  // Two-step sign-in and signed-in devices.
  const [mfa, setMfa] = useState<{ enabled: boolean; enabledAt?: string; recoveryLeft: number; required: boolean; staff: boolean } | null>(null);
  const [mfaMode, setMfaMode] = useState<'idle' | 'setup' | 'off'>('idle');
  const [offCode, setOffCode] = useState('');
  const [devices, setDevices] = useState<any[]>([]);
  const loadSec = () => { api('/auth/mfa').then(setMfa).catch(() => undefined); api('/auth/sessions').then(setDevices).catch(() => undefined); };
  useEffect(loadSec, []);
  const turnOff = async () => {
    setErr(null);
    try { await api('/auth/mfa/disable', { method: 'POST', body: { code: offCode } }); setMfaMode('idle'); setOffCode(''); loadSec(); } catch (e: any) { setErr(e.message); }
  };
  const endDevice = async (id: string) => { await api(`/auth/sessions/${id}`, { method: 'DELETE' }); loadSec(); };
  const endOthers = async () => { const r = await api('/auth/sessions/others/end', { method: 'POST' }); setOk(t('Signed out of {n} other devices.').replace('{n}', String(r.ended))); loadSec(); };
  const device = (ua?: string | null) => {
    const u = ua ?? '';
    const app = /Dart|okhttp|Rahelah/i.test(u) ? t('Rahelah app') : /Edg\//.test(u) ? 'Edge' : /Chrome\//.test(u) ? 'Chrome' : /Firefox\//.test(u) ? 'Firefox' : /Safari\//.test(u) ? 'Safari' : t('Browser');
    const os = /Android/.test(u) ? 'Android' : /iPhone|iPad/.test(u) ? 'iOS' : /Windows/.test(u) ? 'Windows' : /Mac OS/.test(u) ? 'macOS' : /Linux/.test(u) ? 'Linux' : '';
    return os ? `${app} · ${os}` : app;
  };

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setErr(null); setOk(null); setBusy(true);
    try {
      const body: Record<string, unknown> = { username: username.trim() || null, email: email.trim() || null };
      if (next) { body.newPassword = next; if (me.hasPassword) body.currentPassword = current; }
      const u = await api('/auth/me/credentials', { method: 'POST', body });
      onSaved({ ...me, ...u });
      setCurrent(''); setNext('');
      setOk(next ? t('Saved. You can now sign in with your password.') : t('Saved.'));
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }

  return (
    <dialog ref={ref} className="dlg card" onClose={onClose} onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}>
      <form onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span className="ms" aria-hidden="true" style={{ fontSize: 28, color: 'var(--md-primary)' }}>shield_person</span>
          <div style={{ flex: 1 }}><h2 style={{ fontSize: 20, margin: 0 }}>{t('Sign-in and security')}</h2>
            <span className="sub">{me.phone} · {t('codes by SMS or WhatsApp always work')}</span></div>
          <button type="button" className="iconbtn" aria-label={t('Close')} onClick={() => ref.current?.close()}><span className="ms" aria-hidden="true">close</span></button>
        </div>
        <div className="grid2" style={{ gap: 12 }}>
          <div className="field"><label className="lbl" htmlFor="ac-user">{t('Username')}</label>
            <input id="ac-user" value={username} onChange={(e) => setUsername(e.target.value.toLowerCase())} autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="e.g. gulf.steel" pattern="[a-z0-9._\-]{3,30}" /></div>
          <div className="field"><label className="lbl" htmlFor="ac-mail">{t('Email')}</label>
            <input id="ac-mail" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="name@company.om" /></div>
        </div>
        <div className="field" style={{ gap: 2 }}>
          <span className="lbl">{t('Password')}</span>
          <span className="sub">{me.hasPassword ? `${t('Set')} ${when(me.passwordUpdatedAt)}` : t('Not set yet. Add one to sign in without a code.')}</span>
        </div>
        <div className="grid2" style={{ gap: 12 }}>
          {me.hasPassword && <div className="field"><label className="lbl" htmlFor="ac-cur">{t('Current password')}</label>
            <input id="ac-cur" type="password" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" required={!!next} /></div>}
          <div className="field"><label className="lbl" htmlFor="ac-new">{t(me.hasPassword ? 'New password' : 'Choose a password')}</label>
            <input id="ac-new" type="password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" minLength={8} />
            <span className="sub">{t('At least 8 characters, with a letter and a number.')}</span></div>
        </div>
        {me.role === 'SHIPPER' && <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 13 }}>
          <input type="checkbox" checked={offers} onChange={(e) => toggleOffers(e.target.checked)} style={{ width: 18, height: 18, marginTop: 2 }} />
          <span><b>{t('Offers and news on WhatsApp')}</b><br /><span className="sub">{t('Promo codes and new lanes, a few times a month. Your number is never shared with social networks.')}</span></span></label>}
        {mfa && (mfa.staff || mfa.enabled) && <div className="field" style={{ gap: 6, paddingTop: 12, borderTop: '1px solid var(--md-outline-variant)' }}>
          <span className="lbl">{t('Two-step sign-in')}</span>
          {mfaMode === 'setup' ? <MfaSetup onDone={() => { setMfaMode('idle'); loadSec(); }} onCancel={() => setMfaMode('idle')} />
            : mfa.enabled ? <>
              <span className="sub">✓ {t('On since')} {when(mfa.enabledAt)} · {t('{n} recovery codes left').replace('{n}', String(mfa.recoveryLeft))}</span>
              {!mfa.required && (mfaMode === 'off'
                ? <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <input aria-label={t('Code')} dir="ltr" placeholder={t('Code from the app')} value={offCode} onChange={(e) => setOffCode(e.target.value)} style={{ flex: 1 }} />
                  <button type="button" className="btn danger" onClick={turnOff}>{t('Turn off')}</button>
                  <button type="button" className="btn text" onClick={() => setMfaMode('idle')}>{t('Cancel')}</button></div>
                : <button type="button" className="btn text" style={{ alignSelf: 'flex-start' }} onClick={() => setMfaMode('off')}>{t('Turn off two-step sign-in')}</button>)}
            </>
            : <>
              <span className="sub">{t('Ask for a code from an authenticator app after your password or SMS code.')}</span>
              <button type="button" className="btn tonal" style={{ alignSelf: 'flex-start' }} onClick={() => setMfaMode('setup')}><span className="ms" aria-hidden="true">shield_lock</span>{t('Turn on')}</button>
            </>}
        </div>}
        {devices.length > 0 && <div className="field" style={{ gap: 6, paddingTop: 12, borderTop: '1px solid var(--md-outline-variant)' }}>
          <span className="lbl">{t('Signed-in devices')}</span>
          {devices.map((d) => <div key={d.id} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
            <span className="ms" aria-hidden="true" style={{ color: 'var(--md-on-surface-variant)' }}>{/Android|iPhone|Dart/.test(d.device ?? '') ? 'smartphone' : 'computer'}</span>
            <span style={{ flex: 1, minWidth: 0 }}><b>{device(d.device)}</b>{d.current && <span className="sub"> · {t('this device')}</span>}<br /><span className="sub">{t('Active')} {when(d.lastActiveAt)}</span></span>
            {!d.current && <button type="button" className="btn text" onClick={() => endDevice(d.id)}>{t('Sign out')}</button>}
          </div>)}
          {devices.length > 1 && <button type="button" className="btn text" style={{ alignSelf: 'flex-start' }} onClick={endOthers}>{t('Sign out of all other devices')}</button>}
        </div>}
        {err && <span className="err">{err}</span>}
        {ok && <span className="sub" style={{ color: 'var(--md-primary)', fontWeight: 600 }}>✓ {ok}</span>}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button type="button" className="btn text" onClick={() => ref.current?.close()}>{t('Close')}</button>
          <button className="btn primary" disabled={busy}>{t('Save')}</button>
        </div>
      </form>
    </dialog>
  );
}
