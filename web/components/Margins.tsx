'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Kpi, Icon } from './Shell';
import { FilterChips, Panel } from './ui';
import { api, city, day, omr } from '../lib/api';
import { arrow, useLang } from '../lib/i18n';

/**
 * Margin per job (blueprint §11 viability guard): what one completed job leaves after the costs it causes.
 * Bridge from the platform fee to the contribution, then every job, loss-makers first.
 */
export default function Margins() {
  const { t } = useLang();
  const [days, setDays] = useState('30');
  const [m, setM] = useState<any>(null);
  const [all, setAll] = useState(false);
  useEffect(() => { setM(null); api(`/ops/margins?days=${days}`).then(setM).catch(() => undefined); }, [days]);
  if (!m) return <div className="card empty">{t('Loading…')}</div>;
  const p = m.perJob;
  const n = m.totals.jobs;
  const per = (v: number) => (n ? v / n : 0);
  // Bridge for an average job: fee, each cost, contribution.
  const steps = p ? [
    { k: 'Platform fee', v: p.fee, kind: 'base' },
    { k: 'Payment gateway', v: -per(m.totals.gateway), kind: 'cost' },
    { k: 'WhatsApp and SMS', v: -per(m.totals.messaging), kind: 'cost' },
    { k: 'Incident handling', v: -per(m.totals.incidents), kind: 'cost' },
    { k: 'Operations and support', v: -per(m.totals.ops), kind: 'cost' },
    { k: 'Contribution', v: p.contribution, kind: p.contribution >= 0 ? 'total' : 'loss' },
  ] : [];
  const scale = Math.max(1, ...steps.map((s) => Math.abs(s.v)), p?.fee ?? 0);
  let run = 0;
  const rows = all ? m.rows : m.rows.slice(0, 12);
  return (<>
    <div className="toolbar"><div className="tb-start">
      <FilterChips items={[{ k: '30', label: 'Last 30 days' }, { k: '90', label: 'Last 90 days' }, { k: '365', label: 'Last 12 months' }]} value={days} onChange={setDays} />
    </div><div className="tb-end"><Link className="tbtn" href="/ops/settings#economics"><Icon n="tune" />{t('Cost assumptions')}</Link></div></div>
    <div className="kpis row-kpi">
      <Kpi l="Completed jobs" v={n} i="local_shipping" />
      <Kpi l="Platform fee per job" v={p ? omr(p.fee) : '—'} i="paid" n={n ? `${t('revenue')} ${omr(m.totals.revenue)}` : undefined} />
      <Kpi l="Costs per job" v={p ? omr(p.costs) : '—'} i="receipt_long" tone="warn" n="gateway, messages, incidents, ops" />
      <Kpi l="Contribution per job" v={p ? <span className={p.contribution < 0 ? 'warnline' : ''}>{omr(p.contribution)}</span> : '—'} i="savings" tone={p && p.contribution < 0 ? 'bad' : 'ok'} n={m.marginPct != null ? t('{p}% of freight revenue', { p: m.marginPct }) : undefined} />
      <Kpi l="Loss-making jobs" v={n ? `${m.totals.lossMaking} / ${n}` : '—'} i="trending_down" tone={m.totals.lossMaking ? 'bad' : undefined} n="contribution below zero" />
    </div>
    {n === 0 ? <div className="card empty">{t('No completed jobs in this period yet.')}</div> : (
      <div className="ov-grid two">
        <Panel title="Average job, fee to contribution" note={t('Break-even fee: {v} per job', { v: omr(m.breakEvenFee) })}>
          <div className="bridge" role="img" aria-label={steps.map((s) => `${t(s.k)} ${s.v.toFixed(3)}`).join(', ')}>
            {steps.map((s) => {
              const from = s.kind === 'cost' ? run + s.v : 0;
              const w = Math.abs(s.v) / scale * 100;
              const left = (s.kind === 'cost' ? from : Math.min(0, s.v)) / scale * 100;
              if (s.kind === 'base') run = s.v; else if (s.kind === 'cost') run += s.v;
              return (
                <div key={s.k} className={`br-row br-${s.kind}`}>
                  <span className="br-l">{t(s.k)}</span>
                  <span className="br-track"><span className="br-bar" style={{ insetInlineStart: `${Math.max(0, left)}%`, width: `${Math.max(0.8, w)}%` }} /></span>
                  <b className="br-v">{s.kind === 'cost' ? '−' : ''}{omr(Math.abs(s.v))}</b>
                </div>
              );
            })}
          </div>
          <span className="sub">{t('Costs are planning assumptions from Settings > Unit economics: gateway {g}% + {f}, SMS {s}, WhatsApp {w}, {i} per incident, {o} operations per job.', {
            g: m.costs.gatewayPercent, f: omr(m.costs.gatewayFixed), s: omr(m.costs.sms), w: omr(m.costs.whatsapp), i: omr(m.costs.perIncident), o: omr(m.costs.opsPerJob) })}</span>
        </Panel>
        <Panel title="Where the money goes" note={t('{n} jobs, {d}', { n, d: t(days === '365' ? 'last 12 months' : `last ${days} days`) })}>
          <div className="calc">
            <div><span>{t('Freight revenue (before VAT)')}</span><b>{omr(m.totals.revenue)}</b></div>
            <div><span>{t('Paid to carriers')}</span><b>−{omr(m.totals.carrierCost)}</b></div>
            <hr />
            <div><span>{t('Platform fee')}</span><b>{omr(m.totals.fee)}</b></div>
            <div><span>{t('Payment gateway')}</span><b>−{omr(m.totals.gateway)}</b></div>
            <div><span>{t('WhatsApp and SMS')}</span><b>−{omr(m.totals.messaging)}</b></div>
            <div><span>{t('Incident handling')}</span><b>−{omr(m.totals.incidents)}</b></div>
            <div><span>{t('Operations and support')}</span><b>−{omr(m.totals.ops)}</b></div>
            <hr />
            <div><span><b>{t('Contribution')}</b></span><b className={m.totals.contribution < 0 ? 'warnline' : 'okline'}>{omr(m.totals.contribution)}</b></div>
          </div>
        </Panel>
      </div>
    )}
    {n > 0 && (
      <section className="card flush">
        <div className="pcard-h" style={{ padding: '12px 16px 0' }}><div><h3>{t('Jobs, lowest contribution first')}</h3></div></div>
        <div className="scroll"><table>
          <thead><tr><th>{t('Shipment')}</th><th>{t('Lane')}</th><th>{t('Carrier')}</th><th>{t('Completed')}</th><th style={{ textAlign: 'end' }}>{t('Fee')}</th><th style={{ textAlign: 'end' }}>{t('Costs')}</th><th style={{ textAlign: 'end' }}>{t('Contribution')}</th><th style={{ textAlign: 'end' }}>{t('Margin')}</th></tr></thead>
          <tbody>{rows.map((r: any) => {
            const [a, b] = r.lane.split(' → ');
            return (
              <tr key={r.id}>
                <td><Link className="link" href={`/ops/dispatch?id=${r.id}`}>{r.ref}</Link>{r.status === 'DISPUTED' && <span className="badge b-bad" style={{ marginInlineStart: 6 }}>{t('Disputed')}</span>}</td>
                <td>{city(a)} {arrow()} {city(b)}</td><td>{r.carrier}</td><td>{day(r.completedAt)}</td>
                <td style={{ textAlign: 'end' }}>{omr(r.fee)}</td>
                <td style={{ textAlign: 'end' }} title={`${t('Gateway')} ${r.gateway} · ${t('{n} messages', { n: r.messages })} ${r.messaging} · ${t('{n} incidents', { n: r.incidents })} ${r.incidentCost} · ${t('Ops')} ${r.ops}`}>−{omr(r.gateway + r.messaging + r.incidentCost + r.ops)}</td>
                <td style={{ textAlign: 'end', fontWeight: 600 }} className={r.contribution < 0 ? 'warnline' : ''}>{omr(r.contribution)}</td>
                <td style={{ textAlign: 'end' }}>{r.marginPct}%</td>
              </tr>
            );
          })}</tbody>
        </table></div>
        {m.rows.length > 12 && <div style={{ padding: 12 }}><button className="link" onClick={() => setAll(!all)}>{t(all ? 'Show fewer' : 'Show all {n} jobs', { n: m.rows.length })}</button></div>}
      </section>
    )}
  </>);
}
