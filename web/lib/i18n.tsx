'use client';
import { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import { AR } from './ar';

let current: Lang = 'en';
/** Translate outside React components (dialogs, map tooltips, formatters). Components should use useLang().t so they re-render on switch. */
export function tr(s: string, v?: Record<string, string | number>): string {
  let out = current === 'ar' ? AR[s] ?? s : s;
  if (v) for (const k in v) out = out.split(`{${k}}`).join(String(v[k]));
  return out;
}
export const getLang = () => current;
/** Route arrow that points the way the language reads. */
export const arrow = () => (current === 'ar' ? '←' : '→');
/** Locale for dates: Arabic text with Latin digits, matching the figures in tables. */
export const locale = () => (current === 'ar' ? 'ar-OM-u-nu-latn' : 'en-GB');

type Lang = 'en' | 'ar';
export type Theme = 'light' | 'dark' | 'system';
type CtxT = { lang: Lang; toggle: () => void; t: (s: string, v?: Record<string, string | number>) => string; theme: Theme; setTheme: (t: Theme) => void; dark: boolean };
const Ctx = createContext<CtxT>({ lang: 'en', toggle: () => {}, t: (s) => s, theme: 'system', setTheme: () => {}, dark: false });

/** Runs before first paint (see layout.tsx) so the page never flashes the wrong theme. */
export const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem('rahelah_theme')||'system';var d=t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=d?'dark':'light';var l=localStorage.getItem('wasl_lang');if(l==='ar'){document.documentElement.lang='ar';document.documentElement.dir='rtl';}}catch(e){}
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
    const l = localStorage.getItem('wasl_lang'); if (l === 'ar') setLang('ar');
    const t = localStorage.getItem('rahelah_theme') as Theme | null; if (t) setThemeState(t);
    const mq = matchMedia('(prefers-color-scheme: dark)'); setSysDark(mq.matches);
    const on = (e: MediaQueryListEvent) => setSysDark(e.matches); mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    localStorage.setItem('wasl_lang', lang);
  }, [lang]);
  current = lang;
  const dark = theme === 'dark' || (theme === 'system' && sysDark);
  useEffect(() => { document.documentElement.dataset.theme = dark ? 'dark' : 'light'; }, [dark]);
  const setTheme = (t: Theme) => { setThemeState(t); localStorage.setItem('rahelah_theme', t); };
  return <Ctx.Provider value={{ lang, toggle: () => setLang(lang === 'ar' ? 'en' : 'ar'), t: tr, theme, setTheme, dark }}>{children}</Ctx.Provider>;
}
export const useLang = () => useContext(Ctx);
