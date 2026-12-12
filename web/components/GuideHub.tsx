'use client';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { GUIDES, ROLES, Role } from '../lib/guides';
import { useLang } from '../lib/i18n';
import GuidePlayer, { tx } from './GuidePlayer';
import { Icon } from './Shell';

/** Guide browser: workflows grouped by role on the side, the selected one playing on the right. */
export default function GuideHub({ roles, inApp }: { roles: Role[]; inApp?: boolean }) {
  const { lang, t } = useLang();
  const q = useSearchParams(); const router = useRouter(); const path = usePathname();
  const [find, setFind] = useState('');
  const list = useMemo(() => roles.flatMap((r) => GUIDES.filter((g) => g.role === r)), [roles]);
  const cur = list.find((g) => g.id === q.get('g')) ?? list[0];
  const pick = (id: string) => { router.replace(`${path}?g=${id}`, { scroll: false }); if (window.innerWidth < 900) document.getElementById('gp-top')?.scrollIntoView({ behavior: 'smooth' }); };
  const f = find.trim().toLowerCase();
  const match = (g: (typeof list)[0]) => !f || [g.title, g.intro, ...g.steps].some((x) => tx(x, lang).toLowerCase().includes(f));
  const role = ROLES.find((r) => r.id === cur.role)!;
  return (
    <div className="gh">
      <aside className="gh-side card">
        <label className="gh-find"><Icon n="search" /><input value={find} onChange={(e) => setFind(e.target.value)} placeholder={t('Search the guide')} aria-label={t('Search the guide')} /></label>
        {roles.map((id) => ROLES.find((r) => r.id === id)!).map((r) => {
          const gs = list.filter((g) => g.role === r.id && match(g));
          if (!gs.length) return null;
          return (
            <div key={r.id} className="gh-group">
              <div className="gh-role"><Icon n={r.icon} />{tx(r.label, lang)}</div>
              {gs.map((g) => (
                <button key={g.id} className={`gh-item ${g.id === cur.id ? 'on' : ''}`} onClick={() => pick(g.id)} aria-current={g.id === cur.id ? 'true' : undefined}>
                  <Icon n={g.icon} /><span>{tx(g.title, lang)}</span><small>{g.steps.length}</small>
                </button>
              ))}
            </div>
          );
        })}
      </aside>
      <section className="gh-main" id="gp-top">
        <div className="gh-head">
          <div>
            <span className="gh-kicker"><Icon n={role.icon} />{tx(role.label, lang)}{cur.device === 'phone' && <> · <Icon n="phone_iphone" />{t('Mobile app')}</>}</span>
            <h2>{tx(cur.title, lang)}</h2>
            <p className="sub">{tx(cur.intro, lang)}</p>
          </div>
          {inApp && cur.open && <Link className="btn primary" href={cur.open}><Icon n="open_in_new" />{t('Open this screen')}</Link>}
        </div>
        <GuidePlayer g={cur} />
        {cur.tips?.map((x, k) => <div key={k} className="gh-tip"><Icon n="lightbulb" />{tx(x, lang)}</div>)}
      </section>
    </div>
  );
}
