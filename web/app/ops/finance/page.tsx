'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import Shell, { Badge, Icon, Kpi } from '../../../components/Shell';
import { FilterChips, SearchField, Toolbar } from '../../../components/ui';
import { api, day, omr, when } from '../../../lib/api';
import { useLang } from '../../../lib/i18n';
import Margins from '../../../components/Margins';

const INV: Record<string, [string, string]> = { ISSUED: ['Issued', 'info'], PAID: ['Paid', 'ok'], OVERDUE: ['Overdue', 'warn'], VOID: ['Void', 'muted'] };
const PAY: Record<string, [string, string]> = { SCHEDULED: ['Scheduled', 'info'], PAID: ['Paid', 'ok'], ON_HOLD: ['On hold', 'warn'] };

export default function Finance() {
  const { t } = useLang();
  const [inv, setInv] = useState<any[]>([]);
  const [pay, setPay] = useState<any[]>([]);
  const [tab, setTab] = useState<'inv' | 'pay' | 'margin'>(() => (typeof window !== 'undefined' && new URLSearchParams(location.search).get('tab') === 'margin' ? 'margin' : 'inv'));
  const [f, setF] = useState('all');
  const [q, setQ] = useState('');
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
    <Shell area="ops" title="Finance" sub="Working capital: customer receivables against carrier payables.">
      <div className="kpis row-kpi">
        <Kpi l="Customer receivables" v={omr(receivable)} i="account_balance_wallet" n={t('{n} open invoices', { n: inv.filter((i) => i.status !== 'PAID' && i.status !== 'VOID').length })} />
        <Kpi l="Overdue" v={omr(sum(inv, (i) => i.status === 'OVERDUE' || (i.status === 'ISSUED' && new Date(i.dueDate) < new Date()), 'total'))} i="warning" tone="warn" n="past the due date" />
        <Kpi l="Carrier payables" v={omr(payable)} i="payments" n="paid within 7 days of POD" />
        <Kpi l="Net cash position" v={<span className={receivable - payable < 0 ? 'warnline' : ''}>{omr(receivable - payable)}</span>} i="savings" tone="info" n="receivables less payables" />
      </div>
      <Toolbar end={tab !== 'margin' && <SearchField value={q} onChange={setQ} placeholder="Search by number, shipment or company…" />}>
        <FilterChips items={[{ k: 'inv', label: 'Invoices', n: inv.length }, { k: 'pay', label: 'Carrier payouts', n: pay.length }, { k: 'margin', label: 'Margin per job' }]} value={tab} onChange={(k) => { setTab(k); setF('all'); }} />
        {tab !== 'margin' && <><span className="tb-sep" />
        <FilterChips items={[{ k: 'all', label: 'All' }, { k: 'open', label: 'Open' }, { k: 'PAID', label: 'Paid' }, { k: 'ON_HOLD', label: 'On hold' }].filter((x) => tab === 'pay' || x.k !== 'ON_HOLD')} value={f} onChange={setF} /></>}
      </Toolbar>
      {tab === 'margin' ? <Margins /> : tab === 'inv' ? (
        <section className="card flush">
          <div className="scroll"><table>
            <thead><tr><th>{t('Number')}</th><th>{t('Shipment')}</th><th>{t('Shipper')}</th><th>{t('Total')}</th><th>{t('Due')}</th><th>{t('Status')}</th><th style={{ textAlign: 'end' }}>{t('Actions')}</th></tr></thead>
            <tbody>{inv.filter((i) => (f === 'all' || (f === 'open' ? i.status !== 'PAID' && i.status !== 'VOID' : i.status === f)) && (!q || `${i.number} ${i.shipment.ref} ${i.shipment.shipper.name}`.toLowerCase().includes(q.toLowerCase()))).map((i) => (
              <tr key={i.id}><td><span className="idlink">{i.number}</span></td><td><Link className="link" href={`/ops/dispatch?id=${i.shipment.id ?? i.shipmentId}`}>{i.shipment.ref}</Link></td><td>{i.shipment.shipper.name}</td><td style={{ fontWeight: 600 }}>{omr(i.total)}</td><td>{day(i.dueDate)}</td>
                <td><Badge status={i.status} map={INV} />{i.payments?.some((p: any) => p.status === 'PENDING') && i.status !== 'PAID' && <span className="badge b-info" style={{ marginInlineStart: 6 }}>{t('Transfer pending')}</span>}</td>
                <td style={{ whiteSpace: 'nowrap', textAlign: 'end' }}><Link className="btn icon" href={`/invoice/${i.id}`} target="_blank" title={t('Print or email')} aria-label={t('Print or email')}><Icon n="print" /></Link>{' '}{i.status !== 'PAID' && i.status !== 'VOID' && <button className="btn" onClick={() => mark('invoices', i.id, i.number)}>{t('Mark paid')}</button>}</td></tr>))}</tbody>
          </table></div>
        </section>
      ) : (
        <section className="card flush">
          <div className="scroll"><table>
            <thead><tr><th>{t('Shipment')}</th><th>{t('Carrier')}</th><th>{t('Amount')}</th><th>{t('Scheduled')}</th><th>{t('Status')}</th><th style={{ textAlign: 'end' }}>{t('Actions')}</th></tr></thead>
            <tbody>{pay.filter((p) => (f === 'all' || (f === 'open' ? p.status !== 'PAID' : p.status === f)) && (!q || `${p.shipment.ref} ${p.carrier.name}`.toLowerCase().includes(q.toLowerCase()))).map((p) => (
              <tr key={p.id}><td><span className="idlink">{p.shipment.ref}</span></td><td>{p.carrier.name}</td><td style={{ fontWeight: 600 }}>{omr(p.amount)}</td><td>{when(p.scheduledOn)}</td><td><Badge status={p.status} map={PAY} /></td>
                <td style={{ textAlign: 'end' }}>{p.status === 'ON_HOLD' ? <Link className="link" href="/ops/incidents?filter=disputes">{t('Open dispute')}</Link> : p.status !== 'PAID' && <button className="btn" onClick={() => mark('payouts', p.id, p.shipment.ref)}>{t('Mark paid')}</button>}</td></tr>))}</tbody>
          </table></div>
        </section>
      )}
    </Shell>
  );
}
