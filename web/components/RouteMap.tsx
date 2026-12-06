'use client';
import { useEffect, useRef } from 'react';
import { CITY } from '../lib/api';

export interface MapShipment {
  id: string; ref: string; pickupCity: string; dropCity: string;
  pickupLat?: number | null; pickupLng?: number | null; dropLat?: number | null; dropLng?: number | null;
  lastLat?: number | null; lastLng?: number | null; lastLocationAt?: string | null; status?: string;
}

/**
 * OpenStreetMap view of one or many shipments: pickup, drop-off and the truck's last reported position.
 * For production traffic, switch the tile URL to a commercially licensed provider.
 */
export default function RouteMap({ shipments, height = 320 }: { shipments: MapShipment[]; height?: number }) {
  const el = useRef<HTMLDivElement>(null);
  const key = JSON.stringify(shipments.map((s) => [s.id, s.lastLat, s.lastLng, s.status]));
  useEffect(() => {
    let map: any;
    let cancelled = false;
    import('leaflet').then((L) => {
      if (cancelled || !el.current) return;
      map = L.map(el.current, { zoomControl: true, attributionControl: true });
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© OpenStreetMap contributors' }).addTo(map);
      const dot = (color: string, size = 12) => L.divIcon({ className: '', html: `<span style="display:block;width:${size}px;height:${size}px;border-radius:50%;background:${color};border:3px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.35)"></span>`, iconSize: [size + 6, size + 6], iconAnchor: [(size + 6) / 2, (size + 6) / 2] });
      const pts: [number, number][] = [];
      for (const s of shipments) {
        const a: [number, number] = s.pickupLat && s.pickupLng ? [s.pickupLat, s.pickupLng] : CITY[s.pickupCity] ?? CITY.Other;
        const b: [number, number] = s.dropLat && s.dropLng ? [s.dropLat, s.dropLng] : CITY[s.dropCity] ?? CITY.Other;
        L.polyline([a, b], { color: '#0E3B53', weight: 3, opacity: 0.5, dashArray: '6 6' }).addTo(map);
        L.marker(a, { icon: dot('#0E3B53') }).addTo(map).bindTooltip(`${s.ref} pickup · ${s.pickupCity}`);
        L.marker(b, { icon: dot('#F2A541') }).addTo(map).bindTooltip(`${s.ref} drop-off · ${s.dropCity}`);
        pts.push(a, b);
        if (s.lastLat && s.lastLng) {
          L.marker([s.lastLat, s.lastLng], { icon: dot('#1A4E8C', 16) }).addTo(map)
            .bindTooltip(`${s.ref} truck${s.lastLocationAt ? ' · ' + new Date(s.lastLocationAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : ''}`);
          pts.push([s.lastLat, s.lastLng]);
        }
      }
      if (pts.length) map.fitBounds(L.latLngBounds(pts).pad(0.25)); else map.setView([23.6, 57.9], 7);
    });
    return () => { cancelled = true; map?.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return <div ref={el} className="map" style={{ height }} role="img" aria-label="Map of shipment route" />;
}
