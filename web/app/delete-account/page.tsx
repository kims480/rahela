'use client';
import { useState } from 'react';
import LegalPage from '../../components/LegalPage';
import { useOtp } from '../../components/OtpForm';
import { API_URL, api, setToken } from '../../lib/api';
import { useLang } from '../../lib/i18n';
import { PRIVACY } from '../../lib/privacy';

/** Account deletion without the app (Google Play requires this page). */
export default function DeleteAccountPage() {
  const { lang, t } = useLang();
  const d = PRIVACY[lang].del;
  const otp = useOtp('login');
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null); setBusy(true);
    try {
      if (!otp.sent) { await otp.send(); return; }
      const s = await api('/auth/otp/verify', { method: 'POST', body: { phone: otp.e164, code: otp.code } });
      if (!s.token) throw new Error(d.staff); // staff with an authenticator
      // Use this one-off session directly: the browser may be signed in to another account.
      const res = await fetch(`${API_URL}/auth/me`, { method: 'DELETE', headers: { Authorization: `Bearer ${s.token}` } });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.message ?? 'Request failed');
      setToken(null);
      setDone(true);
    } catch (x: any) { setErr(x.message); } finally { setBusy(false); }
  }

  const list = (h: string, items: string[]) => <div><h3 style={{ marginTop: 0 }}>{h}</h3>
    <ul style={{ paddingInlineStart: 20, margin: 0, lineHeight: 1.6, fontSize: 14 }}>{items.map((x) => <li key={x}>{x}</li>)}</ul></div>;

  return (
    <LegalPage title={d.title} intro={d.intro}>
      <section className="dev-sec grid2" style={{ gap: 20, marginTop: 24 }}>{list(d.erasedH, d.erased)}{list(d.keptH, d.kept)}</section>
      <section className="dev-sec card" style={{ padding: 20, maxWidth: 460, marginTop: 28 }}>
        {done ? <p role="status" style={{ margin: 0, fontWeight: 600, color: 'var(--md-primary)' }}>✓ {d.done}</p> : (
          <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h2 style={{ margin: 0 }}>{d.formH}</h2>
            <span className="sub">{d.note}</span>
            {otp.fields()}
            {otp.sent && <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 14 }}>
              <input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} required style={{ width: 18, height: 18, marginTop: 2 }} />{d.confirm}</label>}
            {err && <span className="err" role="alert">{t(err)}</span>}
            <button className={`btn ${otp.sent ? 'danger' : 'primary'}`} disabled={busy}>{otp.sent ? d.button : t('Send verification code')}</button>
          </form>
        )}
      </section>
    </LegalPage>
  );
}
