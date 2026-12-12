'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api, route } from '../lib/api';
import { tr, useLang } from '../lib/i18n';
import { Area, Icon, navFor } from './Shell';

type Hit = { id: string; icon: string; label: string; hint?: string; href: string; kind: string };

/** Ctrl K: jump to any page, shipment, carrier or shipper. Data loads once per opening. */
export default function SearchPalette({ open, onClose, area, role }: { open: boolean; onClose: () => void; area: Area; role: string }) {
  const { t } = useLang();
  const router = useRouter();
  const [q, setQ] = useState('');
  const [data, setData] = useState<Hit[]>([]);
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const dlg = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = dlg.current; if (!d) return;
    if (open && !d.open) { d.showModal(); setQ(''); setSel(0); setTimeout(() => input.current?.focus(), 10); load(); }
    if (!open && d.open) d.close();
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const load = async () => {
    const hits: Hit[] = [];
    const ship = (s: any, href: string) => ({ id: s.id, icon: 'package_2', kind: 'Shipments', label: `${s.ref} · ${s.shipper?.name ?? ''}`, hint: route(s.pickupCity, s.dropCity), href });
    try {
      if (area === 'ops') {
        const [s, c, sh] = await Promise.all([api('/ops/shipments?view=board'), api('/ops/carriers'), api('/ops/shippers')]);
        hits.push(...s.map((x: any) => ship(x, `/ops/dispatch?id=${x.id}`)));
        hits.push(...c.map((x: any) => ({ id: x.id, icon: 'local_shipping', kind: 'Carriers', label: x.name, hint: tr(x.status), href: `/ops/carriers?id=${x.id}` })));
        hits.push(...sh.map((x: any) => ({ id: x.id, icon: 'apartment', kind: 'Shippers', label: x.name, hint: x.city ? tr(x.city) : '', href: '/ops/shippers' })));
      } else if (area === 'app') {
        const s = await api('/shipments');
        hits.push(...s.map((x: any) => ship(x, `/app/shipments/${x.id}`)));
      } else {
        const j = await api('/carrier/jobs');
        hits.push(...(Array.isArray(j) ? j : []).map((x: any) => ship(x, '/carrier/jobs')));
      }
    } catch { /* pages still searchable */ }
    setData(hits);
  };

  const pages: Hit[] = useMemo(() => navFor(area, role).map(([href, label, icon]) => ({ id: href, icon, label: t(label), href, kind: 'Pages' })), [area, role, t]);
  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    const match = (h: Hit) => !s || `${h.label} ${h.hint ?? ''}`.toLowerCase().includes(s);
    return [...pages.filter(match).slice(0, s ? 6 : 8), ...(s ? data.filter(match).slice(0, 12) : [])];
  }, [q, data, pages]);

  const go = (h?: Hit) => { if (!h) return; onClose(); router.push(h.href); };
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setSel((x) => Math.min(results.length - 1, x + 1)); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setSel((x) => Math.max(0, x - 1)); }
    if (e.key === 'Enter') { e.preventDefault(); go(results[sel]); }
  };
  let last = '';
  return (
    <dialog ref={dlg} className="dlg palette" onClose={onClose} onClick={(e) => { if (e.target === dlg.current) onClose(); }} aria-label={t('Search')}>
      <div className="pal-in"><Icon n="search" />
        <input ref={input} value={q} onChange={(e) => { setQ(e.target.value); setSel(0); }} onKeyDown={key}
          placeholder={t(area === 'ops' ? 'Search orders, shippers, carriers…' : 'Search shipments and pages…')} aria-label={t('Search')} />
        <kbd>Esc</kbd></div>
      <div className="pal-list" role="listbox">
        {results.length === 0 && <div className="empty">{t('Nothing found')}</div>}
        {results.map((h, i) => {
          const head = h.kind !== last ? (last = h.kind) : null;
          return (<div key={h.kind + h.id}>
            {head && <div className="pal-h">{t(head)}</div>}
            <button role="option" aria-selected={i === sel} className={`pal-row ${i === sel ? 'on' : ''}`} onMouseEnter={() => setSel(i)} onClick={() => go(h)}>
              <Icon n={h.icon} /><span className="pal-l">{h.label}</span>{h.hint && <span className="pal-hint">{h.hint}</span>}
            </button>
          </div>);
        })}
      </div>
    </dialog>
  );
}
