'use client';
import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { CITY, omr, route } from '../lib/api';
import { tr, useLang } from '../lib/i18n';
import { Icon } from './Shell';

export type Lane = { from: string; to: string; jobs: number; gmv: number };

/** Satellite imagery (Esri World Imagery). Attribution is required and shown on the map. */
const IMAGERY = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const ATTRIB = 'Imagery © Esri, Maxar, Earthstar Geographics';

/** Points along a gentle arc between two cities, so parallel lanes don't overlap. */
function arc(a: [number, number], b: [number, number], bend = 0.18, n = 32): [number, number][] {
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const c: [number, number] = [mx - dy * bend, my + dx * bend];
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n, u = 1 - t;
    return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]];
  });
}

/** Lanes on a real satellite map: glowing routes sized by delivered jobs, city pins with name pills, zoom controls. */
export default function LaneMap({ lanes, height = 420 }: { lanes: Lane[]; height?: number }) {
  const { t, lang } = useLang();
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<any>(null);
  const key = lang + JSON.stringify(lanes);

  useEffect(() => {
    let cancelled = false;
    import('leaflet').then((L) => {
      if (cancelled || !el.current) return;
      const m = L.map(el.current, { zoomControl: false, attributionControl: true, scrollWheelZoom: false, zoomSnap: 0.25 });
      map.current = m;
      L.tileLayer(IMAGERY, { maxZoom: 17, attribution: ATTRIB }).addTo(m);
      const at = (c: string): [number, number] => CITY[c] ?? CITY.Other;
      const max = Math.max(1, ...lanes.map((l) => l.jobs));
      const pts: [number, number][] = [];
      lanes.forEach((l, i) => {
        const line = arc(at(l.from), at(l.to), i % 2 ? -0.16 : 0.16);
        const w = 3 + (l.jobs / max) * 5;
        const tip = `<b>${route(l.from, l.to)}</b><br/>${tr('{n} delivered jobs', { n: l.jobs })} · ${omr(l.gmv)}`;
        L.polyline(line, { color: '#3be07f', weight: w + 10, opacity: 0.25, lineCap: 'round', interactive: false }).addTo(m);
        L.polyline(line, { color: '#46e08a', weight: w, opacity: 0.95, lineCap: 'round' }).addTo(m).bindTooltip(tip, { sticky: true });
        L.polyline(line, { color: '#eafff2', weight: 2, opacity: 0.9, dashArray: '2 14', lineCap: 'round', className: 'lane-flow', interactive: false }).addTo(m);
        pts.push(at(l.from), at(l.to));
      });
      const cities = [...new Set(lanes.flatMap((l) => [l.from, l.to]))];
      const west = (c: string) => ['Sohar', 'Nizwa', 'Ibri', 'Salalah'].includes(c);
      for (const c of cities) {
        const jobs = lanes.reduce((n, l) => n + (l.from === c || l.to === c ? l.jobs : 0), 0);
        const label = `<span class="lm-pill">${tr(c)}</span>`;
        const html = `<span class="lm-pin ${c === 'Barka' ? 'n' : west(c) ? 'w' : 'e'}"><i></i>${label}</span>`;
        L.marker(at(c), { icon: L.divIcon({ className: 'lm-icon', html, iconSize: [18, 18], iconAnchor: [9, 9] }) })
          .addTo(m).bindTooltip(`<b>${tr(c)}</b><br/>${tr('{n} jobs', { n: jobs })}`, { direction: 'top', offset: [0, -10] });
      }
      if (pts.length) m.fitBounds(L.latLngBounds(pts).pad(0.35)); else m.setView([23.4, 57.6], 7);
    });
    return () => { cancelled = true; map.current?.remove(); map.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return (
    <div className="lanemap" style={{ height }}>
      <div ref={el} className="lanemap-canvas" role="img" aria-label={`${t('Delivered jobs by lane')}: ${lanes.map((l) => `${route(l.from, l.to)} ${l.jobs}`).join(', ')}`} />
      <div className="map-zoom">
        <button type="button" onClick={() => map.current?.zoomIn()} aria-label={t('Zoom in')}><Icon n="add" /></button>
        <button type="button" onClick={() => map.current?.zoomOut()} aria-label={t('Zoom out')}><Icon n="remove" /></button>
        <Link href="/ops/live" aria-label={t('Live map')}><Icon n="open_in_full" /></Link>
      </div>
    </div>
  );
}
