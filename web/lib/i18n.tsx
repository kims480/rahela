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
};

type Lang = 'en' | 'ar';
const Ctx = createContext<{ lang: Lang; toggle: () => void; t: (s: string) => string }>({ lang: 'en', toggle: () => {}, t: (s) => s });

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>('en');
  useEffect(() => { const l = localStorage.getItem('wasl_lang'); if (l === 'ar') setLang('ar'); }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    localStorage.setItem('wasl_lang', lang);
  }, [lang]);
  return <Ctx.Provider value={{ lang, toggle: () => setLang(lang === 'ar' ? 'en' : 'ar'), t: (s) => (lang === 'ar' ? AR[s] ?? s : s) }}>{children}</Ctx.Provider>;
}
export const useLang = () => useContext(Ctx);
