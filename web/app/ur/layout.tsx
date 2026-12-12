import type { Metadata } from 'next';
import type { ReactNode } from 'react';

const T = 'راحلہ · پورے عمان میں تصدیق شدہ ٹرک';
const D = 'عمان میں تصدیق شدہ ٹرک بک کریں: پک اپ، ڈائنا اور کار کیریئر، طے شدہ قیمت، لائیو ٹریکنگ اور ڈیجیٹل ڈیلیوری ثبوت کے ساتھ۔';
export const metadata: Metadata = {
  title: { absolute: 'راحلہ | Rahelah · پورے عمان میں تصدیق شدہ ٹرک' }, description: D,
  alternates: { canonical: '/ur', languages: { en: '/', ar: '/ar', ur: '/ur' } },
  openGraph: { type: 'website', siteName: 'راحلہ | Rahelah', url: '/ur', locale: 'ur_PK', alternateLocale: ['en_OM', 'ar_OM'], title: T, description: D,
    images: [{ url: '/og-ur.jpg', width: 1200, height: 630, alt: T }], videos: [{ url: 'https://rahela.dandywaves.com/og/og-ur.mp4', width: 1200, height: 630, type: 'video/mp4' }] },
  twitter: { card: 'summary_large_image', title: T, description: D, images: ['/og-ur.jpg'] },
};
export default function Layout({ children }: { children: ReactNode }) { return children; }
