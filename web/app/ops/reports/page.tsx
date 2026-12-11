'use client';
import { useEffect, useState } from 'react';
import Shell, { Kpi } from '../../../components/Shell';
import { api, cur, omr, route } from '../../../lib/api';
import { locale, useLang } from '../../../lib/i18n';

const monthName = (k: string) => new Date(`${k}-01T00:00:00`).toLocaleDateString(locale(), { month: 'short', year: '2-digit' });

export default function Reports() {
  const { t } = useLang();
  const [r, setR] = useState<any>(null);
  useEffect(() => { api('/ops/reports').then(setR); }, []);
  if (!r) return <Shell area="ops" title="Reports"><span className="sub">{t('Loading…')}</span></Shell>;
  const max = Math.max(1, ...r.months.map((m: any) => m.jobs));
  const tot = r.months.reduce((t: any, m: any) => ({ jobs: t.jobs + m.jobs, gmv: t.gmv + m.gmv, rev: t.rev + m.revenue, c: t.c + m.contribution }), { jobs: 0, gmv: 0, rev: 0, c: 0 });
  return (
    <Shell area="ops" title="Reports" sub="Delivered jobs over the last six months. GMV excludes VAT.">
      <div className="kpis">
        <Kpi l="Delivered jobs" v={tot.jobs} n="last 6 months" />
        <Kpi l="Freight GMV" v={omr(tot.gmv)} />
        <Kpi l="Platform revenue" v={omr(tot.rev)} n={tot.gmv ? t('{n}% take rate', { n: ((tot.rev / tot.gmv) * 100).toFixed(1) }) : ''} />
        <Kpi l="Contribution" v={omr(tot.c)} n={tot.jobs ? t('{cur} {n} per job', { cur: cur(), n: (tot.c / tot.jobs).toFixed(1) }) : ''} />
      </div>
      <div className="row">
        <section className="card panel grow">
          <b>{t('Completed jobs per month')}</b>
          <div className="bars" role="img" aria-label={`${t('Jobs per month')}: ${r.months.map((m: any) => `${monthName(m.month)} ${m.jobs}`).join(', ')}`}>
            {r.months.map((m: any) => (
              <div key={m.month} className="barcol"><span className="barval">{m.jobs}</span><span className="barfill" style={{ height: `${(m.jobs / max) * 100}%` }} /><span className="barlbl">{monthName(m.month)}</span></div>
            ))}
          </div>
          <div className="scroll"><table>
            <thead><tr><th>{t('Month')}</th><th>{t('Jobs')}</th><th>{t('GMV')}</th><th>{t('Revenue')}</th><th>{t('Contribution')}</th></tr></thead>
            <tbody>{r.months.map((m: any) => <tr key={m.month}><td>{monthName(m.month)}</td><td>{m.jobs}</td><td>{omr(m.gmv)}</td><td>{omr(m.revenue)}</td><td>{omr(m.contribution)}</td></tr>)}</tbody>
          </table></div>
        </section>
        <section className="card panel">
          <b>{t('Top lanes')}</b>
          {r.lanes.length === 0 ? <span className="sub">{t('No delivered jobs yet.')}</span> : (
            <table style={{ minWidth: 0 }}><thead><tr><th>{t('Lane')}</th><th>{t('Jobs')}</th><th>{t('GMV')}</th></tr></thead>
              <tbody>{r.lanes.map((l: any) => <tr key={l.lane}><td>{route(...(String(l.lane).split(' → ') as [string, string]))}</td><td>{l.jobs}</td><td>{omr(l.gmv)}</td></tr>)}</tbody></table>)}
        </section>
      </div>
    </Shell>
  );
}
