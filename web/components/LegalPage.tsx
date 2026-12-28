'use client';
import Link from 'next/link';
import { ReactNode } from 'react';
import { useLang } from '../lib/i18n';
import LangSwitch from './LangSwitch';
import LogoMorph from './LogoMorph';

/** Header and footer shared by the public legal pages (privacy, account deletion). */
export default function LegalPage({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  const { t } = useLang();
  return (
    <div className="dev">
      <header className="dev-head">
        <Link href="/" className="dev-brand"><LogoMorph size={36} /><b>{t('Rahelah')}</b></Link>
        <nav><Link href="/login">{t('Sign in')}</Link><LangSwitch /></nav>
      </header>
      <main className="dev-main" style={{ maxWidth: 780 }}>
        <section className="dev-hero"><h1>{title}</h1><p>{intro}</p></section>
        {children}
        <footer className="dev-foot" style={{ display: 'flex', gap: 18, flexWrap: 'wrap' }}>
          <Link href="/privacy">{t('Privacy policy')}</Link><Link href="/delete-account">{t('Delete account')}</Link><Link href="/privacy#contact">{t('Contact us')}</Link>
        </footer>
      </main>
    </div>
  );
}
