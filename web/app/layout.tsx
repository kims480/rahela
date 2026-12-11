import './globals.css';
import 'leaflet/dist/leaflet.css';
import type { ReactNode } from 'react';
import { LangProvider, THEME_SCRIPT } from '../lib/i18n';

export const metadata = { title: 'Rahelah · Verified trucks across Oman', description: 'Managed B2B freight marketplace for Oman.' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="theme-color" content="#176B43" />
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body><LangProvider>{children}</LangProvider></body>
    </html>
  );
}
