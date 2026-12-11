'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import Dialog from '../../../components/Dialog';
import Shell, { Icon } from '../../../components/Shell';
import { api, day, omr } from '../../../lib/api';
import { useLang } from '../../../lib/i18n';
import { POLICY_ORDER, POLICY_STATUS, dateInput, isoOrNull } from '../../../lib/mtcit';

type Item = {
  id: string; section: string; article: string; title: string; titleAr: string; requirement: string; requirementAr: string;
  status: string; assessed: string; evidence: string; evidenceAr: string; action?: string; actionAr?: string; link?: string; registration?: string;
  live: { text: string; textAr?: string; tone: string } | null;
  override: { status: string; owner?: string; nextAction?: string; note?: string; dueDate?: string; reviewedAt: string } | null;
};
type Data = {
  source: string; summary: Record<string, number>; total: number; enforcement: string;
  sections: { id: string; title: string; titleAr: string; article: string }[]; items: Item[];
  transfers: { service: string; data: string; location: string; active: boolean; personal: boolean }[];
  fees: { perDocument: number; documentsMonth: number; documentsYear: number; owedMonth: number; owedYear: number; schedule: { item: string; itemAr: string; omr: number }[] };
};

const TONE: Record<string, string> = { ok: 'ok', warn: 'warn', bad: 'bad', muted: 'muted' };

/** MTCIT > Policies: every obligation of Ministerial Decision 114/2021 and where Rahelah stands. */
export default function Policies() {
  const { t, lang } = useLang();
  const ar = lang === 'ar';
  const [d, setD] = useState<Data | null>(null);
  const [only, setOnly] = useState<string>('');
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<{ item: Item; status: string; owner: string; nextAction: string; note: string; dueDate: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = () => api('/ops/mtcit/policies').then(setD).catch((x) => setErr(x.message));
  useEffect(() => { load(); }, []);

  const shown = useMemo(() => (d?.items ?? []).filter((i) => (!only || i.status === only)
    && (!q || `${i.id} ${i.title} ${i.titleAr} ${i.requirement}`.toLowerCase().includes(q.toLowerCase()))), [d, only, q]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const x = edit!;
    try {
      await api(`/ops/mtcit/policies/${x.item.id}`, { method: 'PATCH', body: { status: x.status, owner: x.owner, nextAction: x.nextAction, note: x.note, dueDate: isoOrNull(x.dueDate) } });
      setEdit(null); load();
    } catch (z: any) { setErr(z.message); }
  };
  const pct = (n: number) => (d ? (n / d.total) * 100 : 0);

  return (
    <Shell area="ops" title="MTCIT policies" sub="Ministerial Decision 114/2021: what the law asks of a smart-application transport platform, and where Rahelah stands today."
      actions={<><button className="btn no-print" onClick={() => window.print()}><Icon n="print" />{t('Print')}</button>
        <Link className="btn primary no-print" href="/ops/mtcit/registrations"><Icon n="verified" />{t('Registrations')}</Link></>}>
      {(me: any) => <>{me.role !== 'ADMIN' ? <div className="card empty">{t('Only admins can see MTCIT compliance.')}</div> : !d ? <div className="card empty">{err ? t(err) : t('Loading…')}</div> : <div className="mt">
        <section className="card mt-sum">
          <div className="mt-score">
            <div><span className="mt-big">{d.summary.COMPLIANT}</span><span className="sub"> / {d.total}</span></div>
            <span className="sub">{t('requirements met')}</span>
          </div>
          <div className="mt-bar" role="img" aria-label={POLICY_ORDER.map((s) => `${t(POLICY_STATUS[s].label)} ${d.summary[s]}`).join(', ')}>
            {POLICY_ORDER.filter((s) => d.summary[s]).map((s) => <span key={s} className={`seg-${s}`} style={{ width: `${pct(d.summary[s])}%` }} title={`${t(POLICY_STATUS[s].label)}: ${d.summary[s]}`} />)}
          </div>
          <div className="mt-tiles">
            {POLICY_ORDER.map((s) => (
              <button key={s} type="button" className={`mt-tile ${only === s ? 'on' : ''}`} aria-pressed={only === s} onClick={() => setOnly(only === s ? '' : s)}>
                <span className={`mt-dot seg-${s}`} /><span className="mt-n">{d.summary[s]}</span><span className="mt-l"><Icon n={POLICY_STATUS[s].icon} />{t(POLICY_STATUS[s].label)}</span>
              </button>))}
            <div className="mt-tile fee">
              <span className="mt-n">{omr(d.fees.owedMonth)}</span>
              <span className="mt-l"><Icon n="receipt" />{t('Document fees this month')}</span>
              <span className="sub">{t('{n} documents × OMR {f}', { n: d.fees.documentsMonth, f: d.fees.perDocument.toFixed(3) })}</span>
            </div>
          </div>
        </section>

        <div className="mt-filter no-print">
          <input type="search" placeholder={t('Search requirements')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('Search requirements')} />
          {only && <button className="chip on" onClick={() => setOnly('')}>{t(POLICY_STATUS[only].label)}</button>}
          <span className="sub">{t('Enforcement of provider records')}: <b>{t(d.enforcement === 'block' ? 'Block' : d.enforcement === 'warn' ? 'Warn only' : 'Off')}</b> · <Link className="link" href="/ops/settings">{t('Change')}</Link></span>
        </div>

        {d.sections.map((sec) => {
          const rows = shown.filter((i) => i.section === sec.id);
          if (!rows.length) return null;
          return (
            <section key={sec.id} className="card mt-sec">
              <div className="sec-h"><span>{ar ? sec.titleAr : t(sec.title)}</span><span className="sub">{t(sec.article)}</span></div>
              <div className="mt-rows">{rows.map((i) => {
                const st = POLICY_STATUS[i.status];
                const action = i.override?.nextAction || (ar ? i.actionAr : i.action);
                return (
                  <article key={i.id} className="mt-row">
                    <div className="mt-id"><code>{i.id}</code><span className="sub">{t(i.article)}</span></div>
                    <div className="mt-main">
                      <b>{ar ? i.titleAr : i.title}</b>
                      <p className="sub">{ar ? i.requirementAr : i.requirement}</p>
                      <p><Icon n="task_alt" className="mt-ic" />{ar ? i.evidenceAr : i.evidence}{i.link && <> <Link className="link no-print" href={i.link}>{t('View')}</Link></>}</p>
                      {i.live && <p className={`mt-live ${TONE[i.live.tone]}`}><Icon n="sensors" className="mt-ic" />{ar && i.live.textAr ? i.live.textAr : i.live.text}</p>}
                      {action && i.status !== 'COMPLIANT' && <p className="mt-act"><Icon n="arrow_forward" className="mt-ic" />{action}</p>}
                      {i.override?.note && <p className="sub"><Icon n="sticky_note_2" className="mt-ic" />{i.override.note}</p>}
                    </div>
                    <div className="mt-side">
                      <span className={`badge ${st.cls}`}><Icon n={st.icon} />&nbsp;{t(st.label)}</span>
                      {i.override && i.override.status !== i.assessed && <span className="sub">{t('Assessed')}: {t(POLICY_STATUS[i.assessed].label)}</span>}
                      {i.override?.owner && <span className="sub"><Icon n="person" className="mt-ic" />{i.override.owner}</span>}
                      {i.override?.dueDate && <span className="sub"><Icon n="event" className="mt-ic" />{day(i.override.dueDate)}</span>}
                      {i.override && <span className="sub">{t('Reviewed {d}', { d: day(i.override.reviewedAt) })}</span>}
                      <button className="btn icon no-print" title={t('Edit')} aria-label={t('Edit')} onClick={() => setEdit({ item: i, status: i.override?.status ?? '', owner: i.override?.owner ?? '', nextAction: i.override?.nextAction ?? '', note: i.override?.note ?? '', dueDate: dateInput(i.override?.dueDate) })}><Icon n="edit" /></button>
                    </div>
                  </article>);
              })}</div>
            </section>);
        })}

        <div className="row">
          <section className="card grow">
            <div className="sec-h"><span>{t('Data leaving Oman')}</span><span className="sub">REG-008 · REG-009</span></div>
            <div className="scroll"><table>
              <thead><tr><th>{t('Service')}</th><th>{t('Data')}</th><th>{t('Location')}</th><th>{t('Status')}</th></tr></thead>
              <tbody>{d.transfers.map((x) => (
                <tr key={x.service}><td><b>{t(x.service)}</b></td><td className="sub">{t(x.data)}</td><td>{t(x.location)}</td>
                  <td>{x.active ? <span className={`badge ${x.personal ? 'b-bad' : 'b-warn'}`}>{t(x.personal ? 'Personal data abroad' : 'Active')}</span> : <span className="badge b-muted">{t('Not active')}</span>}</td></tr>))}
              </tbody>
            </table></div>
          </section>
          <section className="card panel">
            <b>{t('Fees and penalties (2021 schedule)')}</b>
            <table className="mt-fees"><tbody>{d.fees.schedule.map((f) => <tr key={f.item}><td>{ar ? f.itemAr : t(f.item)}</td><td className="r">{omr(f.omr)}</td></tr>)}</tbody></table>
            <div className="mt-owed">
              <span><span className="sub">{t('This month')}</span><b>{omr(d.fees.owedMonth)}</b></span>
              <span><span className="sub">{t('This year')}</span><b>{omr(d.fees.owedYear)}</b></span>
            </div>
            <span className="sub">{t('Document fees are calculated from transport documents issued. Whether they are passed on to shippers is a pricing decision.')}</span>
          </section>
        </div>
        <p className="sub mt-src"><Icon n="info" className="mt-ic" />{t('Source: Ministerial Decision 114/2021, Official Gazette 1410 (5 Oct 2021), Articles 13, 14 and 20 bis. Working summary for the compliance team, not legal advice. Confirm current amendments, fees and Naql specifications with MTCIT.')}</p>
      </div>}
      <Dialog open={!!edit} onClose={() => setEdit(null)} wide title={edit ? `${edit.item.id} · ${ar ? edit.item.titleAr : edit.item.title}` : ''}>
        {edit && <form onSubmit={save}>
          <p className="sub" style={{ marginTop: 0 }}>{t('Built-in assessment')}: <b>{t(POLICY_STATUS[edit.item.assessed].label)}</b>{edit.item.live && <> · {ar && edit.item.live.textAr ? edit.item.live.textAr : edit.item.live.text}</>}</p>
          <div className="grid2">
            <label className="field"><span className="lbl">{t('Status')}</span>
              <select value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value })}>
                <option value="">{t('Use the assessment')}</option>
                {POLICY_ORDER.map((s) => <option key={s} value={s}>{t(POLICY_STATUS[s].label)}</option>)}
              </select></label>
            <label className="field"><span className="lbl">{t('Owner')}</span><input value={edit.owner} onChange={(e) => setEdit({ ...edit, owner: e.target.value })} placeholder={t('Person or team')} /></label>
            <label className="field"><span className="lbl">{t('Due date')}</span><input type="date" value={edit.dueDate} onChange={(e) => setEdit({ ...edit, dueDate: e.target.value })} /></label>
            <label className="field" style={{ gridColumn: '1 / -1' }}><span className="lbl">{t('Next action')}</span><input value={edit.nextAction} onChange={(e) => setEdit({ ...edit, nextAction: e.target.value })} placeholder={ar ? edit.item.actionAr : edit.item.action} /></label>
            <label className="field" style={{ gridColumn: '1 / -1' }}><span className="lbl">{t('Notes')}</span><textarea rows={3} value={edit.note} onChange={(e) => setEdit({ ...edit, note: e.target.value })} /></label>
          </div>
          {err && <div className="err" role="alert" style={{ marginTop: 12 }}>{t(err)}</div>}
          <div className="dlg-actions"><button type="button" className="btn" onClick={() => setEdit(null)}>{t('Cancel')}</button><button className="btn primary">{t('Save')}</button></div>
        </form>}
      </Dialog>
      </>}
    </Shell>
  );
}
