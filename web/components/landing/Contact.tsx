'use client';
import { useState } from 'react';
import { api } from '../../lib/api';
import { useLang } from '../../lib/i18n';

/** Call-back form. `idp` prefixes element ids so the desktop and phone layouts can both be on the page. */
export default function Contact({ idp = 'c', id = 'contact', className = 'band split' }: { idp?: string; id?: string; className?: string }) {
  const { t } = useLang();
  const [f, setF] = useState({ name: '', company: '', phone: '', interest: 'shipper', message: '' });
  const [state, setState] = useState<'idle' | 'sent' | 'error'>('idle');
  const [err, setErr] = useState('');
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api('/public/leads', { method: 'POST', body: { ...f, phone: `+968${f.phone.replace(/\D/g, '')}`, message: f.message || undefined } });
      setState('sent');
    } catch (e: any) { setState('error'); setErr(e.message); }
  };
  return (
    <section id={id} className={className}>
      <div><h2>{t('Contact us')}</h2><p className="lead">{t('Have a load coming up, an urgent move, or trucks with spare capacity? Leave your details and a dispatcher will call you back, any time.')}</p></div>
      {state === 'sent' ? <div className="card benefit"><b>{t('Thank you.')}</b><p>{t('We will call you shortly.')}</p></div> : (
        <form className="card panel" onSubmit={submit} style={{ flex: '2 1 420px', maxWidth: 720 }}>
          <div className="grid2" style={{ gap: 10 }}>
            <div className="field"><label className="lbl" htmlFor={`${idp}n`}>{t('Name')}</label><input id={`${idp}n`} value={f.name} onChange={set('name')} required minLength={2} /></div>
            <div className="field"><label className="lbl" htmlFor={`${idp}c`}>{t('Company')}</label><input id={`${idp}c`} value={f.company} onChange={set('company')} required minLength={2} /></div>
            <div className="field"><label className="lbl" htmlFor={`${idp}p`}>{t('Mobile (+968)')}</label><input id={`${idp}p`} value={f.phone} onChange={set('phone')} required inputMode="tel" /></div>
            <div className="field"><label className="lbl" htmlFor={`${idp}i`}>{t('I am a')}</label><select id={`${idp}i`} value={f.interest} onChange={set('interest')}><option value="shipper">{t('Shipper')}</option><option value="carrier">{t('Carrier')}</option></select></div>
          </div>
          <div className="field"><label className="lbl" htmlFor={`${idp}m`}>{t('Message (optional)')}</label><textarea id={`${idp}m`} rows={3} value={f.message} onChange={set('message')} /></div>
          {state === 'error' && <span className="err">{t(err)}</span>}
          <button className="btn primary">{t('Send')}</button>
        </form>
      )}
    </section>
  );
}
