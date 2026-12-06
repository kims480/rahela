'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, setToken } from '../../lib/api';

export default function Login() {
  const router = useRouter();
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const e164 = `+968${phone.replace(/\D/g, '')}`;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    try {
      if (!sent) {
        const r = await api('/auth/otp/request', { method: 'POST', body: { phone: e164 } });
        setHint(r.devHint ?? null);
        setSent(true);
      } else {
        const r = await api('/auth/otp/verify', { method: 'POST', body: { phone: e164, code } });
        if (!['DISPATCHER', 'ADMIN'].includes(r.user.role)) throw new Error('This account uses the mobile app.');
        setToken(r.token);
        router.replace('/');
      }
    } catch (e: any) {
      setErr(e.message);
    }
  }

  return (
    <div className="login">
      <form className="box" onSubmit={submit}>
        <span className="display" style={{ fontSize: 22 }}>wasl<span style={{ color: 'var(--amber)' }}>.</span> ops</span>
        <span className="sub">Operations console for dispatchers and administrators.</span>
        <label className="lbl" htmlFor="phone">Mobile number (+968)</label>
        <input id="phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="9XXX XXXX" disabled={sent} />
        {sent && (<>
          <label className="lbl" htmlFor="code">Verification code</label>
          <input id="code" value={code} onChange={(e) => setCode(e.target.value)} maxLength={6} autoFocus />
          {hint && <span className="sub">{hint}</span>}
        </>)}
        {err && <span className="err">{err}</span>}
        <button className="btn primary" style={{ height: 46 }}>{sent ? 'Sign in' : 'Send code'}</button>
      </form>
    </div>
  );
}
