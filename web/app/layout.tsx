import './globals.css';
import 'leaflet/dist/leaflet.css';
import type { ReactNode } from 'react';
import { LangProvider } from '../lib/i18n';

export const metadata = { title: 'Wasl Freight · Verified trucks across Oman', description: 'Managed B2B freight marketplace for Oman.' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body><LangProvider>{children}</LangProvider></body>
    </html>
  );
}
