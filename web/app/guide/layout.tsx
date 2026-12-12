import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Guide',
  description: 'Step-by-step animated guides for shippers, carriers and drivers on Rahelah: request a truck, approve a quote, track, pay, register a carrier, assign drivers and deliver.',
  alternates: { canonical: '/guide' },
};

export default function Layout({ children }: { children: ReactNode }) { return children; }
