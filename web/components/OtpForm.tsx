'use client';
import { ReactNode, useState } from 'react';
import { api } from '../lib/api';
import { useLang } from '../lib/i18n';

/** Phone + one-time code step used by both sign-in and sign-up. */
export function useOtp(purpose: 'login' | 'register') {
  const { t } = useLang();
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const e164 = `+968${phone.replace(/\D/g, '')}`;
  const send = async () => {
    const r = await api('/auth/otp/request', { method: 'POST', body: { phone: e164, purpose } });
    setHint(r.devHint ?? null);
    setSent(true);
  };
  const fields = (extra?: ReactNode): ReactNode => (<>
    <div className="field"><label className="lbl" htmlFor="phone">{t('Mobile number (+968)')}</label>
      <input id="phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="9XXX XXXX" disabled={sent} inputMode="tel" required /></div>
    {extra}
    {sent && (
      <div className="field"><label className="lbl" htmlFor="code">{t('Verification code sent by SMS')}</label>
        <input id="code" value={code} onChange={(e) => setCode(e.target.value)} maxLength={6} inputMode="numeric" autoFocus required />
        {hint && <span className="sub">{t(hint)}</span>}
        <button type="button" className="link" style={{ alignSelf: 'flex-start' }} onClick={() => setSent(false)}>{t('Change number')}</button>
      </div>
    )}
  </>);
  return { e164, code, sent, send, fields };
}
