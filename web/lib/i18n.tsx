'use client';
import { createContext, ReactNode, useContext, useEffect, useState } from 'react';

const AR: Record<string, string> = {
  'Book verified trucks across Oman': 'احجز شاحنات موثوقة في جميع أنحاء عُمان',
  'Request a truck': 'اطلب شاحنة', 'Sign in': 'تسجيل الدخول', 'Sign up': 'إنشاء حساب', 'Sign out': 'تسجيل الخروج',
  'For shippers': 'للشاحنين', 'For carriers': 'لشركات النقل', 'How it works': 'كيف يعمل', 'Contact us': 'تواصل معنا',
  'Dashboard': 'لوحة التحكم', 'New request': 'طلب جديد', 'Shipments': 'الشحنات', 'Invoices': 'الفواتير', 'Notifications': 'الإشعارات',
  'Jobs': 'المهام', 'Fleet': 'الأسطول', 'Drivers': 'السائقون', 'Documents': 'المستندات', 'Payouts': 'المدفوعات',
  'Dispatch board': 'لوحة التوزيع', 'Live shipments': 'الشحنات المباشرة', 'Carriers': 'شركات النقل', 'Shippers': 'الشاحنون',
  'Invoices & payouts': 'الفواتير والمدفوعات', 'Reports': 'التقارير', 'Staff & audit': 'الموظفون والسجل',
  'Mark all read': 'تحديد الكل كمقروء', 'No notifications': 'لا توجد إشعارات',
  'Sign-in and security': 'الدخول والأمان', 'codes by SMS or WhatsApp always work': 'رموز الرسائل أو واتساب تعمل دائماً', 'Close': 'إغلاق', 'Username': 'اسم المستخدم', 'Email': 'البريد الإلكتروني', 'Password': 'كلمة المرور', 'Set': 'تم التعيين', 'Not set yet. Add one to sign in without a code.': 'غير معيّنة بعد. أضفها لتسجيل الدخول دون رمز.', 'Current password': 'كلمة المرور الحالية', 'New password': 'كلمة المرور الجديدة', 'Choose a password': 'اختر كلمة مرور', 'At least 8 characters, with a letter and a number.': '٨ أحرف على الأقل، تتضمن حرفاً ورقماً.', 'Save': 'حفظ', 'Saved.': 'تم الحفظ.', 'Saved. You can now sign in with your password.': 'تم الحفظ. يمكنك الآن الدخول بكلمة المرور.',
  'Overview': 'نظرة عامة', 'Good morning': 'صباح الخير', 'Good afternoon': 'مساء الخير', 'Good evening': 'مساء الخير', 'Open dispatch board': 'فتح لوحة الإرسال',
  'Settings': 'الإعدادات', 'Light theme': 'الوضع الفاتح', 'Dark theme': 'الوضع الداكن', 'Menu': 'القائمة', 'Operations': 'العمليات', 'Business': 'الأعمال', 'Carrier': 'شركة النقل',
};

type Lang = 'en' | 'ar';
export type Theme = 'light' | 'dark' | 'system';
type CtxT = { lang: Lang; toggle: () => void; t: (s: string) => string; theme: Theme; setTheme: (t: Theme) => void; dark: boolean };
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
  const dark = theme === 'dark' || (theme === 'system' && sysDark);
  useEffect(() => { document.documentElement.dataset.theme = dark ? 'dark' : 'light'; }, [dark]);
  const setTheme = (t: Theme) => { setThemeState(t); localStorage.setItem('rahelah_theme', t); };
  return <Ctx.Provider value={{ lang, toggle: () => setLang(lang === 'ar' ? 'en' : 'ar'), t: (s) => (lang === 'ar' ? AR[s] ?? s : s), theme, setTheme, dark }}>{children}</Ctx.Provider>;
}
export const useLang = () => useContext(Ctx);
