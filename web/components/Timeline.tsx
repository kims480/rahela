'use client';
import { when } from '../lib/api';
import { useLang } from '../lib/i18n';

const STEPS: [string, string][] = [
  ['REQUESTED', 'Request received'], ['QUOTED', 'Quote sent'], ['BOOKED', 'Booked'], ['ASSIGNED', 'Truck confirmed'],
  ['EN_ROUTE', 'On the way to pickup'], ['AT_PICKUP', 'Arrived at pickup'], ['LOADED', 'Loaded'], ['IN_TRANSIT', 'In transit'], ['AT_DROPOFF', 'Arrived at drop-off'], ['DELIVERED', 'Delivered'],
];

const END: Record<string, string> = { CANCELLED: 'Cancelled', EXPIRED: 'Expired', NO_CARRIER: 'No carrier found', DISPUTED: 'Disputed' };

/** Vertical milestone list; done steps show their time and note. */
export default function Timeline({ s }: { s: any }) {
  const { t } = useLang();
  const last = new Map<string, any>();
  for (const e of s.events ?? []) last.set(e.status, e);
  const cur = STEPS.findIndex(([k]) => k === s.status);
  return (
    <ol className="timeline">
      {STEPS.map(([k, label], i) => {
        const e = last.get(k);
        const state = s.status === 'DELIVERED' || s.status === 'DISPUTED' || i < cur ? 'done' : i === cur ? 'now' : 'todo';
        return (
          <li key={k} className={state}>
            <i aria-hidden="true" />
            <div><b>{t(label)}</b>{e && <span className="sub">{when(e.at)}{e.note ? ` · ${e.note}` : ''}{e.photoUrls?.length ? ` · ${t('{n} photo(s)', { n: e.photoUrls.length })}` : ''}</span>}</div>
          </li>
        );
      })}
      {['CANCELLED', 'EXPIRED', 'NO_CARRIER', 'DISPUTED'].includes(s.status) && <li className="now"><i /><div><b>{t(END[s.status])}</b><span className="sub">{when(last.get(s.status)?.at)}{last.get(s.status)?.note ? ` · ${last.get(s.status).note}` : ''}</span></div></li>}
    </ol>
  );
}
