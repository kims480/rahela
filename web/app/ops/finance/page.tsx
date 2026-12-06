'use client';
import { useEffect, useState } from 'react';
import Shell, { Badge } from '../../../components/Shell';
import { api, omr, when } from '../../../lib/api';

const INV: Record<string, [string, string]> = { ISSUED: ['Issued', 'info'], PAID: ['Paid', 'ok'], OVERDUE: ['Overdue', 'warn'], VOID: ['Void', 'muted'] };
const PAY: Record<string, [string, string]> = { SCHEDULED: ['Scheduled', 'info'], PAID: ['Paid', 'ok'], ON_HOLD: ['On hold', 'warn'] };

export default function Finance() {
  const [inv, setInv] = useState<any[]>([]);
  const [pay, setPay] = useState<any[]>([]);
  const load = () => { api('/ops/invoices').then(setInv); api('/ops/payouts').then(setPay); };
  useEffect(() => { load(); }, []);
  const mark = (kind: 'invoices' | 'payouts', id: string, label: string) => {
    const ref = window.prompt(`Payment reference for ${label} (bank or transaction ref):`);
    if (ref === null) return;
    api(`/ops/${kind}/${id}/mark-paid`, { method: 'POST', body: { ref: ref || undefined } }).then(load);
  };
  const sum = (a: any[], f: (x: any) => boolean, k: string) => a.filter(f).reduce((t, x) => t + Number(x[k]), 0);
  const receivable = sum(inv, (i) => i.status !== 'PAID' && i.status !== 'VOID', 'total');
  const payable = sum(pay, (p) => p.status === 'SCHEDULED', 'amount');
  return (
    <Shell area="ops" title="Invoices & payouts" sub="Working capital: customer receivables against carrier payables.">
      <div className="kpis">
        <div className="card kpi"><span className="l">Customer receivables</span><span className="v">{omr(receivable)}</span><span className="n">{inv.filter((i) => i.status !== 'PAID').length} open invoices</span></div>
        <div className="card kpi"><span className="l">Carrier payables</span><span className="v">{omr(payable)}</span><span className="n">paid within 7 days of POD</span></div>
        <div className="card kpi"><span className="l">Net cash position</span><span className={`v ${receivable - payable < 0 ? 'warnline' : ''}`}>{omr(receivable - payable)}</span><span className="n">receivables less payables</span></div>
      </div>
      <div className="row">
        <section className="card grow">
          <div className="sec-h">Invoices</div>
          <div className="scroll"><table>
            <thead><tr><th>Number</th><th>Shipment</th><th>Shipper</th><th>Total</th><th>Due</th><th>Status</th><th /></tr></thead>
            <tbody>{inv.map((i) => <tr key={i.id}><td style={{ fontWeight: 700 }}>{i.number}</td><td>{i.shipment.ref}</td><td>{i.shipment.shipper.name}</td><td>{omr(i.total)}</td><td>{when(i.dueDate)}</td><td><Badge status={i.status} map={INV} />{i.payments?.some((p: any) => p.status === 'PENDING') && i.status !== 'PAID' && <span className="badge b-info" style={{ marginInlineStart: 6 }}>Transfer pending</span>}</td><td>{i.status !== 'PAID' && <button className="btn" onClick={() => mark('invoices', i.id, i.number)}>Mark paid</button>}</td></tr>)}</tbody>
          </table></div>
        </section>
        <section className="card grow">
          <div className="sec-h">Carrier payouts</div>
          <div className="scroll"><table>
            <thead><tr><th>Shipment</th><th>Carrier</th><th>Amount</th><th>Scheduled</th><th>Status</th><th /></tr></thead>
            <tbody>{pay.map((p) => <tr key={p.id}><td style={{ fontWeight: 700 }}>{p.shipment.ref}</td><td>{p.carrier.name}</td><td>{omr(p.amount)}</td><td>{when(p.scheduledOn)}</td><td><Badge status={p.status} map={PAY} /></td><td>{p.status !== 'PAID' && <button className="btn" onClick={() => mark('payouts', p.id, p.shipment.ref)}>Mark paid</button>}</td></tr>)}</tbody>
          </table></div>
        </section>
      </div>
    </Shell>
  );
}
