'use client';
import Link from 'next/link';
import Contact from '../../components/landing/Contact';
import LegalPage from '../../components/LegalPage';
import { useLang } from '../../lib/i18n';
import { PRIVACY, PRIVACY_UPDATED } from '../../lib/privacy';

export default function PrivacyPage() {
  const { lang, t } = useLang();
  const d = PRIVACY[lang];
  return (
    <LegalPage title={d.title} intro={d.intro}>
      <p className="sub">{d.updated}: <bdi>{PRIVACY_UPDATED}</bdi></p>
      {d.sections.map((s) => (
        <section key={s.h} className="dev-sec" style={{ marginTop: 28 }}>
          <h2>{s.h}</h2>
          {s.p && <p style={{ lineHeight: 1.7 }}>{s.p}</p>}
          {s.li && <ul style={{ paddingInlineStart: 22, lineHeight: 1.7 }}>{s.li.map((x) => <li key={x} style={{ marginBottom: 6 }}>{x}</li>)}</ul>}
        </section>
      ))}
      <p style={{ marginTop: 28 }}><Link href="/delete-account" className="btn tonal">{t('Delete account')}</Link></p>
      <Contact idp="pv" className="dev-sec" />
    </LegalPage>
  );
}
