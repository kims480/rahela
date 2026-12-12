'use client';
import { useEffect, useRef, useState } from 'react';
import { api, when } from '../lib/api';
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
