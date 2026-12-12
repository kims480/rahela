'use client';
import Link from 'next/link';
import LogoMorph from '../../components/LogoMorph';
import LangSwitch from '../../components/LangSwitch';
import { Suspense } from 'react';
import GuideHub from '../../components/GuideHub';
import { Icon } from '../../components/Shell';
import { PUBLIC_ROLES } from '../../lib/guides';
import { useLang } from '../../lib/i18n';

/** Public Guide: shipper, carrier and driver workflows. Staff guides live inside the operations console. */
export default function GuidePage() {
  const { t, lang, toggle } = useLang();
  return (
    <div className="dev">
      <header className="dev-head">
        <Link href="/" className="dev-brand"><LogoMorph size={36} /><b>{t('Rahelah')}</b><span>{t('Guide')}</span></Link>
        <nav><Link href="/login">{t('Sign in')}</Link><Link href="/signup">{t('Sign up')}</Link>
          <LangSwitch /></nav>
      </header>
      <main className="dev-main">
        <section className="dev-hero"><h1>{t('How to use Rahelah')}</h1><p>{t('Short animated walkthroughs of every workflow, recorded on the real screens.')}</p></section>
        <Suspense><GuideHub roles={PUBLIC_ROLES} /></Suspense>
      </main>
    </div>
  );
}
