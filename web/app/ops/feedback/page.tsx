'use client';
import { useEffect, useState } from 'react';
import Shell, { Icon } from '../../../components/Shell';
import { api, fileUrl, when } from '../../../lib/api';
import { useLang } from '../../../lib/i18n';

const KIND: Record<string, [string, string]> = { BUG: ['Problem', 'bug_report'], IDEA: ['Suggestion', 'lightbulb'], OTHER: ['Other', 'chat'] };
const STATES = ['NEW', 'TRIAGED', 'FIXED', 'CLOSED'];
const SL: Record<string, string> = { NEW: 'New', TRIAGED: 'Triaged', FIXED: 'Fixed', CLOSED: 'Closed' };

/** Feedback and bug reports from every portal and the app; problems link to their GitHub issue. */
export default function FeedbackAdmin() {
  const { t } = useLang();
  const [rows, setRows] = useState<any[]>([]);
  const [filter, setFilter] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const load = () => api(`/ops/feedback${filter ? `?status=${filter}` : ''}`).then(setRows).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, [filter]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = async (id: string, status: string) => { await api(`/ops/feedback/${id}`, { method: 'PATCH', body: { status } }); load(); };
  const gh = async (id: string) => { try { await api(`/ops/feedback/${id}/github`, { method: 'POST' }); load(); } catch (e: any) { setErr(e.message); } };
  return (
    <Shell area="ops" title="Feedback" sub="Problems and suggestions sent from the portals and the app. Problems become GitHub issues for a coding agent to propose a fix, which you review.">
      {(me: any) => (
        <>
          <div className="chips" style={{ marginBottom: 14 }}>
            {['', ...STATES].map((s) => <button key={s} className={`chip ${filter === s ? 'on' : ''}`} onClick={() => setFilter(s)}>{t(s ? SL[s] : 'All')}</button>)}
          </div>
          {err && <div className="err" role="alert" style={{ marginBottom: 10 }}>{t(err)}</div>}
          <section className="card">
            <div className="scroll"><table>
              <thead><tr><th>{t('When')}</th><th>{t('Type')}</th><th>{t('Report')}</th><th>{t('From')}</th><th>{t('GitHub')}</th><th>{t('Status')}</th></tr></thead>
              <tbody>{rows.map((r) => (
                <tr key={r.id}>
                  <td style={{ whiteSpace: 'nowrap' }}>{when(r.createdAt)}</td>
                  <td><span className="badge b-muted"><Icon n={KIND[r.kind]?.[1] ?? 'chat'} /> {t(KIND[r.kind]?.[0] ?? r.kind)}</span></td>
                  <td style={{ maxWidth: 420 }}><div style={{ whiteSpace: 'pre-wrap' }}>{r.message}</div>
                    <span className="sub" dir="ltr">{r.platform} · {r.page ?? ''} {r.appVersion ? `· v${r.appVersion}` : ''}</span>
                    {r.screenshot && <div><a className="link" href={fileUrl(r.screenshot)} target="_blank" rel="noreferrer"><Icon n="image" /> {t('Screenshot')}</a></div>}</td>
                  <td>{r.userName ?? t('Visitor')}<div className="sub">{r.role ? t(r.role === 'CARRIER_ADMIN' ? 'Carrier' : r.role[0] + r.role.slice(1).toLowerCase()) : ''}</div></td>
                  <td>{r.issueUrl ? <a className="link" href={r.issueUrl} target="_blank" rel="noreferrer">#{r.issueNumber}</a>
                    : me.role === 'ADMIN' ? <><button className="btn" onClick={() => gh(r.id)}><Icon n="upload" />{t('Send')}</button>{r.issueError && <div className="sub err">{r.issueError}</div>}</> : '—'}</td>
                  <td><select aria-label={t('Status')} value={r.status} onChange={(e) => set(r.id, e.target.value)} style={{ height: 40 }}>{STATES.map((s) => <option key={s} value={s}>{t(SL[s])}</option>)}</select></td>
                </tr>))}
                {!rows.length && <tr><td colSpan={6} className="empty">{t('No feedback yet.')}</td></tr>}
              </tbody>
            </table></div>
          </section>
        </>
      )}
    </Shell>
  );
}
