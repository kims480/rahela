'use client';
import Link from 'next/link';
import { Icon } from './Shell';
import { useLang } from '../lib/i18n';

/** Label and icon per kind of work item. */
export const ATTN_KIND: Record<string, [string, string]> = {
  QUOTE_NEEDED: ['Quote needed', 'request_quote'], NO_CARRIER: ['No carrier', 'block'], QUOTE_EXPIRED: ['Quote expired', 'timer_off'],
  QUOTE_EXPIRING: ['Quote expiring', 'hourglass_bottom'], UNASSIGNED: ['No driver', 'person_off'], DRIVER_DECLINED: ['Driver handed back', 'undo'],
  LATE_PICKUP: ['Late pickup', 'running_with_errors'], NO_GPS: ['No location', 'location_off'], INCIDENT: ['Incident', 'report'], DISPUTE: ['Dispute', 'gavel'],
  DOC_EXPIRY: ['Document expiry', 'event_busy'], INVOICE_OVERDUE: ['Invoice overdue', 'receipt_long'], PAYOUT_DUE: ['Payout due', 'payments'],
  PAYOUT_HELD: ['Payout held', 'pause_circle'], CARRIER_REVIEW: ['Carrier to approve', 'how_to_reg'], DOC_REVIEW: ['Documents to review', 'fact_check'],
};
export type Attention = { generatedAt: string; counts: { high: number; medium: number; low: number; total: number }; items: any[] };

/** One work item row (used here and on the Overview). */
export function AttnItem({ i }: { i: any }) {
  const { t } = useLang();
  const [label, icon] = ATTN_KIND[i.kind] ?? [i.kind, 'flag'];
  return (
    <Link href={i.link} className={`nq-row sev-${i.severity}`}>
      <span className="nq-ic"><Icon n={icon} /></span>
      <span className="nq-t"><b>{i.title}</b><small>{i.detail}</small></span>
      <span className="nq-k">{t(label)}</span>
      <Icon n="chevron_right" className="flip" />
    </Link>
  );
}

