import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = { title: 'Create an account', alternates: { canonical: '/signup' }, robots: { index: true, follow: true } };

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
