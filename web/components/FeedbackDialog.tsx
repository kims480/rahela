'use client';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { api, getToken, upload } from '../lib/api';
import { useLang } from '../lib/i18n';
import Dialog from './Dialog';
import { Icon } from './Shell';

const KINDS: [string, string, string][] = [['BUG', 'Something is wrong', 'bug_report'], ['IDEA', 'Suggestion', 'lightbulb'], ['OTHER', 'Other feedback', 'chat']];

/** "Feedback / report a problem": goes to the operations team; problems also become tracked fixes. */
export default function FeedbackDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useLang();
  const path = usePathname();
  const [kind, setKind] = useState('BUG');
  const [message, setMessage] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<{ issue: any } | null>(null);
  const close = () => { onClose(); setTimeout(() => { setDone(null); setMessage(''); setFile(null); setErr(null); }, 200); };
  const send = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(null);
    try {
      const screenshot = file && getToken() ? await upload(file) : undefined;
      const r = await api('/feedback', { method: 'POST', body: { kind, message, page: path, platform: 'web', appVersion: process.env.NEXT_PUBLIC_APP_VERSION ?? 'web',
        device: `${navigator.userAgent.slice(0, 200)} · ${window.innerWidth}×${window.innerHeight}`, screenshot } });
      setDone(r);
    } catch (x: any) { setErr(x.message); } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onClose={close} title={t('Feedback and problems')}>
      {done ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p style={{ margin: 0 }}><Icon n="check_circle" className="ok" /> {t('Thank you. The team has your report.')}</p>
          {done.issue && <p className="sub" style={{ margin: 0 }}>{t('It is now tracked for a fix as #{n}.', { n: done.issue.number })}</p>}
          <div className="dlg-actions"><button className="btn primary" onClick={close}>{t('Done')}</button></div>
        </div>
      ) : (
        <form onSubmit={send} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="seg" role="radiogroup" aria-label={t('Type')}>
            {KINDS.map(([k, l, i]) => <button type="button" key={k} role="radio" aria-checked={kind === k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}><Icon n={i} /> {t(l)}</button>)}
          </div>
          <label className="field"><span className="lbl">{t(kind === 'BUG' ? 'What happened, and what did you expect?' : 'Tell us more')}</span>
            <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={5} required minLength={5} maxLength={4000} style={{ height: 'auto', padding: 12 }} /></label>
          {getToken() && <label className="field"><span className="lbl">{t('Screenshot (optional)')}</span>
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => setFile(e.target.files?.[0] ?? null)} style={{ paddingTop: 11 }} /></label>}
          <span className="sub" style={{ fontSize: 12.5 }}>{t('We add the page and your browser details automatically. Names, phone numbers and emails are removed before a problem is passed to engineering.')}</span>
          {err && <span className="err" role="alert">{t(err)}</span>}
          <div className="dlg-actions" style={{ marginTop: 4 }}>
            <button type="button" className="btn" onClick={close}>{t('Cancel')}</button>
            <button className="btn primary" disabled={busy}>{t(busy ? 'Sending…' : 'Send')}</button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
