import type { Metadata } from 'next';
import type { ReactNode } from 'react';

const T = 'راحلة · شاحنات موثوقة في جميع أنحاء عُمان';
const D = 'احجز شاحنات موثوقة في عُمان: بيك أب ودينا وناقلة سيارات بسعر ثابت وتتبّع مباشر وإثبات تسليم رقمي.';
export const metadata: Metadata = {
  title: { absolute: 'راحلة | Rahelah · شاحنات موثوقة في جميع أنحاء عُمان' }, description: D,
  alternates: { canonical: '/ar', languages: { en: '/', ar: '/ar', ur: '/ur' } },
  openGraph: { type: 'website', siteName: 'راحلة | Rahelah', url: '/ar', locale: 'ar_OM', alternateLocale: ['en_OM', 'ur_PK'], title: T, description: D,
    images: [{ url: '/og-ar.jpg', width: 1200, height: 630, alt: T }], videos: [{ url: 'https://rahela.dandywaves.com/og/og-ar.mp4', width: 1200, height: 630, type: 'video/mp4' }] },
  twitter: { card: 'summary_large_image', title: T, description: D, images: ['/og-ar.jpg'] },
};
export default function Layout({ children }: { children: ReactNode }) { return children; }
