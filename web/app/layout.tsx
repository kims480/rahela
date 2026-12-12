import '@fontsource-variable/inter';
import '@fontsource-variable/readex-pro';
import '@fontsource-variable/alexandria';
import '@fontsource/noto-nastaliq-urdu/arabic-400.css';
import '@fontsource/noto-nastaliq-urdu/arabic-700.css';
import 'material-symbols/rounded.css';
import './globals.css';
import 'leaflet/dist/leaflet.css';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { LangProvider, THEME_SCRIPT } from '../lib/i18n';

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://rahela.dandywaves.com';
const DESCRIPTION = 'Book verified trucks across Oman: Pickup, Dyna and car carrier transport with a fixed price, live tracking and digital proof of delivery. Managed B2B freight on the Muscat, Barka and Sohar corridor.';

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: 'Rahelah | راحلة · Verified trucks across Oman', template: '%s · Rahelah' },
  description: DESCRIPTION,
  applicationName: 'Rahelah',
  keywords: ['truck booking Oman', 'freight Oman', 'Dyna truck Muscat', 'car carrier Oman', 'pickup truck hire Oman', 'B2B logistics Oman', 'Muscat Sohar trucking', 'نقل بضائع عمان', 'حجز شاحنة', 'شحن مسقط صحار', 'راحلة'],
  alternates: { canonical: '/', languages: { en: '/', ar: '/ar', ur: '/ur', 'x-default': '/' } },
  icons: { icon: '/favicon.png', apple: '/logo.png' },
  manifest: '/manifest.webmanifest',
  openGraph: {
    type: 'website', siteName: 'Rahelah | راحلة', url: '/', locale: 'en_OM', alternateLocale: ['ar_OM', 'ur_PK'],
    title: 'Rahelah · Verified trucks across Oman', description: DESCRIPTION,
    images: [{ url: '/og-en.jpg', width: 1200, height: 630, alt: 'Rahelah: verified trucks across Oman' }],
    videos: [{ url: 'https://rahela.dandywaves.com/og/og-en.mp4', width: 1200, height: 630, type: 'video/mp4' }],
  },
  twitter: { card: 'summary_large_image', title: 'Rahelah · Verified trucks across Oman', description: DESCRIPTION, images: ['/og-en.jpg'] },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1 } },
  category: 'logistics',
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: [{ media: '(prefers-color-scheme: light)', color: '#176B43' }, { media: '(prefers-color-scheme: dark)', color: '#0d3d27' }] };

/** Structured data so search engines and AI assistants understand the business. */
const JSON_LD = {
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'Organization', '@id': `${SITE}/#org`, name: 'Rahelah', alternateName: 'راحلة', url: SITE, logo: `${SITE}/logo.png`,
      areaServed: { '@type': 'Country', name: 'Oman' }, description: DESCRIPTION },
    { '@type': 'WebSite', '@id': `${SITE}/#site`, url: SITE, name: 'Rahelah', inLanguage: ['en', 'ar', 'ur'], publisher: { '@id': `${SITE}/#org` } },
    { '@type': 'Service', name: 'Managed B2B truck booking in Oman', serviceType: 'Freight transport', provider: { '@id': `${SITE}/#org` },
      areaServed: ['Muscat', 'Barka', 'Sohar', 'Nizwa', 'Oman'],
      hasOfferCatalog: { '@type': 'OfferCatalog', name: 'Vehicle categories', itemListElement: [
        { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'Pickup truck', description: 'Up to 1.5 tonnes' } },
        { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'Dyna truck', description: 'Up to 7 tonnes' } },
        { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'Car carrier', description: 'Vehicle transport, up to 20 tonnes' } },
      ] } },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <head>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body><LangProvider>{children}</LangProvider></body>
    </html>
  );
}
