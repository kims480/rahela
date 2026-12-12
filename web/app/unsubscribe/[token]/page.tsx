'use client';
import Link from 'next/link';
import { use, useState } from 'react';
import LogoMorph from '../../../components/LogoMorph';
import { api } from '../../../lib/api';
import { useLang } from '../../../lib/i18n';

/** One-tap opt-out from offers by WhatsApp (link in every marketing message). */
export default function Unsubscribe({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const { t } = useLang();
  const [state, setState] = useState<'ask' | 'done' | 'error'>('ask');
  const [busy, setBusy] = useState(false);
  const stop = async () => {
    setBusy(true);
    try { await api('/public/unsubscribe', { method: 'POST', body: { token } }); setState('done'); } catch { setState('error'); } finally { setBusy(false); }
  };
  return (
    <div className="login"><div className="box" style={{ width: "min(440px, 92vw)" }}>
      <Link href="/" className="display" style={{ fontSize: 22, color: 'var(--md-on-surface)', display: 'flex', alignItems: 'center', gap: 10 }}><LogoMorph size={44} />{t('Rahelah')}</Link>
      {state === 'ask' && <><h2 style={{ fontSize: 22 }}>{t('Stop offers on WhatsApp?')}</h2>
        <p className="sub">{t('You will still get sign-in codes and updates about your shipments.')}</p>
        <button className="btn primary" disabled={busy} onClick={stop}>{t('Stop offers')}</button></>}
      {state === 'done' && <><h2 style={{ fontSize: 22 }}>{t('Done. No more offers.')}</h2><p className="sub">{t('You can turn them on again in your account settings.')}</p></>}
      {state === 'error' && <><h2 style={{ fontSize: 22 }}>{t('This link is not valid')}</h2><p className="sub">{t('Turn offers off in your account settings instead.')}</p></>}
    </div></div>
  );
}
