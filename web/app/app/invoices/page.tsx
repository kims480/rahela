'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import Shell, { Badge, Icon, Kpi } from '../../../components/Shell';
import { api, city, omr, when, route } from '../../../lib/api';
import { useLang } from '../../../lib/i18n';

const INV: Record<string, [string, string]> = { ISSUED: ['Unpaid', 'warn'], PAID: ['Paid', 'ok'], OVERDUE: ['Overdue', 'warn'], VOID: ['Void', 'muted'] };

export default function Invoices() {
  const { t } = useLang();
  const [rows, setRows] = useState<any[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const load = () => api('/invoices').then(setRows);
  useEffect(() => { load(); }, []);
  const pay = async (inv: any, method: 'card' | 'bank_transfer') => {
    setBusy(inv.id); setMsg(null);
    try {
      const r = await api(`/invoices/${inv.id}/pay`, { method: 'POST', body: { method } });
      if (r.redirectUrl) window.location.href = r.redirectUrl;
      setMsg(r.status === 'SUCCEEDED' ? t('{n} paid. Thank you.', { n: inv.number }) : r.instructions);
      await load();
    } catch (e: any) { setMsg(e.message); } finally { setBusy(null); }
  };
  const due = rows.filter((i) => i.status !== 'PAID' && i.status !== 'VOID');
  const pendingTransfer = (i: any) => i.payments?.some((p: any) => p.status === 'PENDING');
  return (
    <Shell area="app" title="Invoices" sub="Pay by card or bank transfer. Invoices are issued on delivery.">
      <div className="kpis">
        <Kpi l="Outstanding" v={omr(due.reduce((t, i) => t + Number(i.total), 0))} n={t('{n} invoice(s)', { n: due.length })} />
        <Kpi l="Paid" v={omr(rows.filter((i) => i.status === 'PAID').reduce((t, i) => t + Number(i.total), 0))} />
      </div>
      {msg && <div className="banner">{msg}</div>}
      <section className="card"><div className="scroll">
        {rows.length === 0 ? <div className="empty">{t('No invoices yet.')}</div> : (
          <table>
            <thead><tr><th>{t('Invoice')}</th><th>{t('Shipment')}</th><th>{t('Total')}</th><th>{t('Issued')}</th><th>{t('Due')}</th><th>{t('Status')}</th><th /></tr></thead>
            <tbody>{rows.map((i) => (
              <tr key={i.id}><td style={{ fontWeight: 700 }}>{i.number}</td>
                <td><Link href={`/app/shipments/${i.shipment.id}`}>{i.shipment.ref}</Link> · {route(i.shipment.pickupCity, i.shipment.dropCity)}</td>
                <td>{omr(i.total)}</td><td>{when(i.issuedAt)}</td><td>{when(i.dueDate)}</td>
                <td><Badge status={i.status} map={INV} />{pendingTransfer(i) && i.status !== 'PAID' && <span className="badge b-info" style={{ marginInlineStart: 6 }}>{t('Transfer pending')}</span>}</td>
                <td style={{ whiteSpace: 'nowrap' }}><Link className="btn icon" href={`/invoice/${i.id}`} target="_blank" title={t('Print')} aria-label={t('Print')}><Icon n="print" /></Link>{' '}{i.status !== 'PAID' && i.status !== 'VOID' && (<>
                  <button className="btn primary" disabled={busy === i.id} onClick={() => pay(i, 'card')}>{t('Pay by card')}</button>{' '}
                  {!pendingTransfer(i) && <button className="btn" disabled={busy === i.id} onClick={() => pay(i, 'bank_transfer')}>{t('Bank transfer')}</button>}
                </>)}</td></tr>))}</tbody>
          </table>)}
      </div></section>
    </Shell>
  );
}
