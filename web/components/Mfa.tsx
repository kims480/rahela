'use client';
import qrcode from 'qrcode-generator';
import { useEffect, useMemo, useState } from 'react';
import { api, saveSession } from '../lib/api';
import { useLang } from '../lib/i18n';

/** QR code as inline SVG (drawn in the browser; the secret never goes to another service). */
function Qr({ text, size = 176 }: { text: string; size?: number }) {
  const svg = useMemo(() => {
    const q = qrcode(0, 'M');
    q.addData(text);
    q.make();
    return q.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
  }, [text]);
  return <div aria-hidden="true" style={{ width: size, height: size, background: '#fff', borderRadius: 12, padding: 6, flex: 'none' }} dangerouslySetInnerHTML={{ __html: svg }} />;
}

/** One-time recovery codes, shown once after setup. */
export function RecoveryCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const { t } = useLang();
  const [copied, setCopied] = useState(false);
  const text = codes.join('\n');
  const download = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([`Rahelah recovery codes\n${new Date().toISOString().slice(0, 10)}\n\n${text}\n`], { type: 'text/plain' }));
    a.download = 'rahelah-recovery-codes.txt';
    a.click();
  };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <b style={{ fontSize: 16 }}>✓ {t('Two-step sign-in is on')}</b>
      <span className="sub">{t('Keep these recovery codes somewhere safe. Each one works once if you lose your phone. They will not be shown again.')}</span>
      <div dir="ltr" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px 18px', fontFamily: 'ui-monospace, monospace', fontSize: 15, padding: 14, borderRadius: 12, background: 'var(--md-surface-container)' }}>
        {codes.map((c) => <span key={c}>{c}</span>)}
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" className="btn tonal" onClick={() => { navigator.clipboard?.writeText(text); setCopied(true); }}><span className="ms" aria-hidden="true">content_copy</span>{t(copied ? 'Copied' : 'Copy')}</button>
        <button type="button" className="btn tonal" onClick={download}><span className="ms" aria-hidden="true">download</span>{t('Download')}</button>
        <span style={{ flex: 1 }} />
        <button type="button" className="btn primary" onClick={onDone}>{t('I saved them')}</button>
      </div>
    </div>
  );
}

/** Add an authenticator app: scan, type the first code, keep the recovery codes. */
export function MfaSetup({ onDone, onCancel, required }: { onDone: () => void; onCancel?: () => void; required?: boolean }) {
  const { t } = useLang();
  const [s, setS] = useState<{ secret: string; otpauth: string } | null>(null);
  const [code, setCode] = useState('');
  const [codes, setCodes] = useState<string[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api('/auth/mfa/setup', { method: 'POST' }).then(setS).catch((e) => setErr(e.message)); }, []);

  // Not a <form>: this also sits inside the account dialog's form.
  const confirm = async () => {
    if (code.length !== 6) return;
    setErr(null); setBusy(true);
    try {
      const r = await api('/auth/mfa/enable', { method: 'POST', body: { code } });
      saveSession(r);
      setCodes(r.recoveryCodes);
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };

  if (codes) return <RecoveryCodes codes={codes} onDone={onDone} />;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {required && <div className="banner" style={{ margin: 0 }}><span className="ms" aria-hidden="true">shield_lock</span>{t('Your organisation requires two-step sign-in for the operations team. It takes a minute.')}</div>}
      <ol className="sub" style={{ margin: 0, paddingInlineStart: 18, display: 'flex', flexDirection: 'column', gap: 4 }}>
        <li>{t('Open Google Authenticator or Microsoft Authenticator on your phone.')}</li>
        <li>{t('Add an account and scan this code.')}</li>
        <li>{t('Type the 6-digit code the app shows.')}</li>
      </ol>
      <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
        {s ? <Qr text={s.otpauth} /> : <div style={{ width: 176, height: 176, borderRadius: 12, background: 'var(--md-surface-container)' }} />}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0, flex: 1 }}>
          <span className="sub">{t('Can\'t scan? Enter this key in the app:')}</span>
          <code dir="ltr" style={{ fontSize: 13, wordBreak: 'break-all', userSelect: 'all' }}>{s?.secret.replace(/(.{4})/g, '$1 ').trim() ?? '…'}</code>
        </div>
      </div>
      <div className="field"><label className="lbl" htmlFor="mfa-code">{t('6-digit code')}</label>
        <input id="mfa-code" dir="ltr" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); confirm(); } }} inputMode="numeric" autoComplete="one-time-code" required minLength={6} maxLength={6} style={{ fontSize: 20, letterSpacing: 6, textAlign: 'center' }} /></div>
      {err && <span className="err">{t(err)}</span>}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        {onCancel && <button type="button" className="btn text" onClick={onCancel}>{t('Cancel')}</button>}
        <button type="button" className="btn primary" onClick={confirm} disabled={busy || !s || code.length !== 6}>{t('Turn on')}</button>
      </div>
    </div>
  );
}
