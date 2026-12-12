'use client';
import { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import { AR } from './ar';
import { UR } from './ur';
import { AR_BLUEPRINT, UR_BLUEPRINT } from './i18n-blueprint';

let current: Lang = 'en';
/** Translate outside React components (dialogs, map tooltips, formatters). Components should use useLang().t so they re-render on switch. */
export function tr(s: string, v?: Record<string, string | number>): string {
  let out = current === 'ar' ? AR[s] ?? AR_BLUEPRINT[s] ?? s : current === 'ur' ? UR[s] ?? UR_BLUEPRINT[s] ?? s : s;
  if (v) for (const k in v) out = out.split(`{${k}}`).join(String(v[k]));
  return out;
}
export const getLang = () => current;
/** Arabic and Urdu read right to left. */
export const isRtl = (l: Lang = current) => l !== 'en';
/** Route arrow that points the way the language reads. */
export const arrow = () => (isRtl() ? '←' : '→');
/** Locale for dates: Arabic text with Latin digits, matching the figures in tables. */
export const locale = () => (current === 'ar' ? 'ar-OM-u-nu-latn' : current === 'ur' ? 'ur-PK-u-nu-latn' : 'en-GB');

export type Lang = 'en' | 'ar' | 'ur';
export const LANGS: { id: Lang; name: string; short: string }[] = [{ id: 'en', name: 'English', short: 'EN' }, { id: 'ar', name: 'العربية', short: 'ع' }, { id: 'ur', name: 'اردو', short: 'اُ' }];
/** Language from the address: /ar, /ur or ?lang=. */
export function langFromUrl(): Lang | null {
  if (typeof window === 'undefined') return null;
  const q = new URLSearchParams(location.search).get('lang');
  if (q === 'ar' || q === 'ur' || q === 'en') return q;
  const m = location.pathname.match(/^\/(ar|ur)(\/|$)/);
  return m ? (m[1] as Lang) : null;
}
export type Theme = 'light' | 'dark' | 'system';
type CtxT = { lang: Lang; setLang: (l: Lang) => void; toggle: () => void; t: (s: string, v?: Record<string, string | number>) => string; theme: Theme; setTheme: (t: Theme) => void; dark: boolean };
const Ctx = createContext<CtxT>({ lang: 'en', setLang: () => {}, toggle: () => {}, t: (s) => s, theme: 'system', setTheme: () => {}, dark: false });

/** Runs before first paint (see layout.tsx) so the page never flashes the wrong theme. */
export const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem('rahelah_theme')||'system';var d=t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=d?'dark':'light';var m=location.pathname.match(/^\\/(ar|ur)(\\/|$)/),q=new URLSearchParams(location.search).get('lang');var l=q||(m&&m[1])||localStorage.getItem('wasl_lang');if(l==='ar'||l==='ur'){document.documentElement.lang=l;document.documentElement.dir='rtl';}var u=new URLSearchParams(location.search),c=u.get('utm_campaign'),p=u.get('promo');if(c&&/^[a-z0-9-]{2,40}$/.test(c))localStorage.setItem('rh_campaign',JSON.stringify({c:c,at:Date.now()}));if(p&&/^[A-Za-z0-9_-]{3,20}$/.test(p))localStorage.setItem('rh_promo',p.toUpperCase());}catch(e){}
/* After a deploy, a page restored from an old tab asks for style and script files that no longer exist. Reload once to get the new version. */
function stale(){try{var k='rahelah_reload',n=Date.now(),last=+sessionStorage.getItem(k)||0;if(n-last>30000){sessionStorage.setItem(k,n);location.reload();}}catch(e){}}
addEventListener('error',function(e){var t=e.target;if(t&&((t.tagName==='LINK'&&t.rel==='stylesheet')||(t.tagName==='SCRIPT'&&t.src&&t.src.indexOf('/_next/')>-1)))stale();},true);
addEventListener('unhandledrejection',function(e){var r=e.reason;if(r&&(r.name==='ChunkLoadError'||/Loading (CSS )?chunk/.test(r.message||'')))stale();});
})();`;

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>('en');
  const [theme, setThemeState] = useState<Theme>('system');
  const [sysDark, setSysDark] = useState(false);
  useEffect(() => {
    const l = langFromUrl() ?? localStorage.getItem('wasl_lang'); if (l === 'ar' || l === 'ur') setLang(l);
    const t = localStorage.getItem('rahelah_theme') as Theme | null; if (t) setThemeState(t);
    const mq = matchMedia('(prefers-color-scheme: dark)'); setSysDark(mq.matches);
    const on = (e: MediaQueryListEvent) => setSysDark(e.matches); mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = isRtl(lang) ? 'rtl' : 'ltr';
    localStorage.setItem('wasl_lang', lang);
  }, [lang]);
  current = lang;
  const dark = theme === 'dark' || (theme === 'system' && sysDark);
  useEffect(() => { document.documentElement.dataset.theme = dark ? 'dark' : 'light'; }, [dark]);
  const setTheme = (t: Theme) => { setThemeState(t); localStorage.setItem('rahelah_theme', t); };
  return <Ctx.Provider value={{ lang, setLang, toggle: () => setLang(lang === 'en' ? 'ar' : lang === 'ar' ? 'ur' : 'en'), t: tr, theme, setTheme, dark }}>{children}</Ctx.Provider>;
}
export const useLang = () => useContext(Ctx);
