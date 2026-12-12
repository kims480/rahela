'use client';
import { useEffect, useRef, useState } from 'react';
import { LANGS, useLang } from '../lib/i18n';

/** Language menu: English, العربية, اردو. `variant="link"` is the text style used on light/brand headers. */
export default function LangSwitch({ variant = 'icon', className = '' }: { variant?: 'icon' | 'link'; className?: string }) {
  const { lang, setLang, t } = useLang();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close); return () => document.removeEventListener('mousedown', close);
  }, []);
  const cur = LANGS.find((l) => l.id === lang)!;
  return (
    <div ref={ref} className={`lsw ${className}`}>
      <button type="button" className={variant === 'icon' ? 'iconbtn' : `link ${className.includes('light') ? 'light' : ''}`} aria-haspopup="menu" aria-expanded={open}
        aria-label={t('Language')} title={t('Language')} onClick={() => setOpen(!open)}>
        {variant === 'icon' ? <span className="ms" aria-hidden="true">translate</span> : <><span className="ms" aria-hidden="true" style={{ fontSize: 18 }}>translate</span> {cur.name}</>}
      </button>
      {open && (
        <div className="lsw-pop card" role="menu">
          {LANGS.map((l) => (
            <button key={l.id} role="menuitemradio" aria-checked={l.id === lang} lang={l.id} className={l.id === lang ? 'on' : ''}
              onClick={() => {
                setLang(l.id); setOpen(false);
                // The landing page has an address per language (/, /ar, /ur); keep it in step so links and reloads match.
                if (/^\/(ar|ur)?\/?$/.test(location.pathname)) history.replaceState(null, '', l.id === 'en' ? '/' : `/${l.id}`);
                else if (new URLSearchParams(location.search).has('lang')) { const u = new URL(location.href); u.searchParams.set('lang', l.id); history.replaceState(null, '', u); }
              }}>
              <span>{l.name}</span>{l.id === lang && <span className="ms" aria-hidden="true">check</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
