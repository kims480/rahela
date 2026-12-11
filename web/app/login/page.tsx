'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useOtp } from '../../components/OtpForm';
import { api, homeFor, setToken } from '../../lib/api';

export default function Login() {
  const router = useRouter();
  const otp = useOtp('login');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null); setBusy(true);
    try {
      if (!otp.sent) await otp.send();
      else {
        const r = await api('/auth/otp/verify', { method: 'POST', body: { phone: otp.e164, code: otp.code } });
        if (r.user.role === 'DRIVER') throw new Error('Driver accounts use the Rahelah mobile app.');
        setToken(r.token);
        router.replace(homeFor(r.user.role));
      }
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }

  return (
    <div className="login">
      <form className="box" onSubmit={submit}>
        <Link href="/" className="display" style={{ fontSize: 22, color: 'var(--md-on-surface)', display: 'flex', alignItems: 'center', gap: 10 }}><img src="/logo.png" alt="" width={40} height={40} style={{ borderRadius: 12 }} />Rahelah</Link>
        <h2 style={{ fontSize: 22 }}>Sign in</h2>
        <span className="sub">Shippers, carriers and the operations team all sign in here.</span>
        {otp.fields()}
        {err && <span className="err">{err}</span>}
        <button className="btn primary" style={{ height: 46 }} disabled={busy}>{otp.sent ? 'Sign in' : 'Send code'}</button>
        <span className="sub">New to Rahelah? <Link href="/signup" style={{ fontWeight: 600 }}>Create a business account</Link></span>
      </form>
    </div>
  );
}
