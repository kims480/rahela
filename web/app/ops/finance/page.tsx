'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import Shell, { Badge, Icon } from '../../../components/Shell';
import { api, omr, when } from '../../../lib/api';
import { useLang } from '../../../lib/i18n';

const INV: Record<string, [string, string]> = { ISSUED: ['Issued', 'info'], PAID: ['Paid', 'ok'], OVERDUE: ['Overdue', 'warn'], VOID: ['Void', 'muted'] };
const PAY: Record<string, [string, string]> = { SCHEDULED: ['Scheduled', 'info'], PAID: ['Paid', 'ok'], ON_HOLD: ['On hold', 'warn'] };

export default function Finance() {
  const { t } = useLang();
  const [inv, setInv] = useState<any[]>([]);
  const [pay, setPay] = useState<any[]>([]);
  const load = () => { api('/ops/invoices').then(setInv); api('/ops/payouts').then(setPay); };
  useEffect(() => { load(); }, []);
  const mark = (kind: 'invoices' | 'payouts', id: string, label: string) => {
    const ref = window.prompt(t('Payment reference for {x} (bank or transaction ref):', { x: label }));
    if (ref === null) return;
    api(`/ops/${kind}/${id}/mark-paid`, { method: 'POST', body: { ref: ref || undefined } }).then(load);
  };
  const sum = (a: any[], f: (x: any) => boolean, k: string) => a.filter(f).reduce((t, x) => t + Number(x[k]), 0);
  const receivable = sum(inv, (i) => i.status !== 'PAID' && i.status !== 'VOID', 'total');
  const payable = sum(pay, (p) => p.status === 'SCHEDULED', 'amount');
  return (
    <Shell area="ops" title="Invoices & payouts" sub="Working capital: customer receivables against carrier payables.">
      <div className="kpis">
        <div className="card kpi"><span className="l">{t('Customer receivables')}</span><span className="v">{omr(receivable)}</span><span className="n">{t('{n} open invoices', { n: inv.filter((i) => i.status !== 'PAID').length })}</span></div>
        <div className="card kpi"><span className="l">{t('Carrier payables')}</span><span className="v">{omr(payable)}</span><span className="n">{t('paid within 7 days of POD')}</span></div>
        <div className="card kpi"><span className="l">{t('Net cash position')}</span><span className={`v ${receivable - payable < 0 ? 'warnline' : ''}`}>{omr(receivable - payable)}</span><span className="n">{t('receivables less payables')}</span></div>
      </div>
      <div className="row">
        <section className="card grow">
          <div className="sec-h">{t('Invoices')}</div>
          <div className="scroll"><table>
            <thead><tr><th>{t('Number')}</th><th>{t('Shipment')}</th><th>{t('Shipper')}</th><th>{t('Total')}</th><th>{t('Due')}</th><th>{t('Status')}</th><th /></tr></thead>
            <tbody>{inv.map((i) => <tr key={i.id}><td style={{ fontWeight: 700 }}>{i.number}</td><td>{i.shipment.ref}</td><td>{i.shipment.shipper.name}</td><td>{omr(i.total)}</td><td>{when(i.dueDate)}</td><td><Badge status={i.status} map={INV} />{i.payments?.some((p: any) => p.status === 'PENDING') && i.status !== 'PAID' && <span className="badge b-info" style={{ marginInlineStart: 6 }}>{t('Transfer pending')}</span>}</td><td style={{ whiteSpace: 'nowrap' }}><Link className="btn icon" href={`/invoice/${i.id}`} target="_blank" title={t('Print or email')} aria-label={t('Print or email')}><Icon n="print" /></Link>{' '}{i.status !== 'PAID' && i.status !== 'VOID' && <button className="btn" onClick={() => mark('invoices', i.id, i.number)}>{t('Mark paid')}</button>}</td></tr>)}</tbody>
          </table></div>
        </section>
        <section className="card grow">
          <div className="sec-h">{t('Carrier payouts')}</div>
          <div className="scroll"><table>
            <thead><tr><th>{t('Shipment')}</th><th>{t('Carrier')}</th><th>{t('Amount')}</th><th>{t('Scheduled')}</th><th>{t('Status')}</th><th /></tr></thead>
            <tbody>{pay.map((p) => <tr key={p.id}><td style={{ fontWeight: 700 }}>{p.shipment.ref}</td><td>{p.carrier.name}</td><td>{omr(p.amount)}</td><td>{when(p.scheduledOn)}</td><td><Badge status={p.status} map={PAY} /></td><td>{p.status !== 'PAID' && <button className="btn" onClick={() => mark('payouts', p.id, p.shipment.ref)}>{t('Mark paid')}</button>}</td></tr>)}</tbody>
          </table></div>
        </section>
      </div>
    </Shell>
  );
}
