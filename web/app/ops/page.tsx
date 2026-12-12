'use client';
import Link from 'next/link';
import { CSSProperties, useCallback, useEffect, useRef, useState } from 'react';
import Shell, { Badge, Icon, Kpi } from '../../components/Shell';
import { BOARD_STATUS } from '../../components/ShipmentBoard';
import { Donut, Hero, Panel, Ring } from '../../components/ui';
import { EChart, Viz } from '../../components/EChart';
import { CITY, TRUCK, api, cur, omr, route, money } from '../../lib/api';
import GOVS from '../../components/landing/oman-map.json';
import { locale, tr, useLang } from '../../lib/i18n';

/** Governorate outlines (Natural Earth, public domain) back in lng/lat for the lane map. Bundled, no map server. */
const K = Math.cos((21 * Math.PI) / 180);
const OMAN_GEO = { type: 'FeatureCollection', features: (GOVS as any[]).map((g) => ({
  type: 'Feature', properties: { name: g.id, en: g.en, ar: g.ar },
  geometry: { type: 'MultiPolygon', coordinates: g.rings.map((r: number[][]) => [r.map(([x, y]) => [+(x / K + 56.6).toFixed(4), +(21 - y).toFixed(4)])]) },
})) };
/** Where each city's name sits so neighbours (Barka, Muscat) don't collide. */
const LABEL_AT: Record<string, string> = { Muscat: 'right', Barka: 'top', Sohar: 'left', Nizwa: 'left', Ibri: 'left', Sur: 'right', Duqm: 'right', Salalah: 'left' };
const ll = (c: string): [number, number] => { const p = CITY[c] ?? CITY.Other; return [p[1], p[0]]; };

type Dash = {
  kpis: { completedJobsThisMonth: number; onTimeRate: number | null; contributionPerJob: number | null; quoteAcceptanceRate: number | null; openReceivables: number; activeShippers: number; queue: number; live: number };
  months: { month: string; jobs: number; gmv: number; revenue: number; contribution: number }[];
  lanes: { from: string; to: string; jobs: number; gmv: number }[];
  funnel: { requested: number; quoted: number; booked: number; delivered: number };
  truckMix: { type: string; jobs: number }[];
  daily: { date: string; requests: number; delivered: number }[];
  now: { moving: number; waitingQuote: number; awaitingShipper: number; carriers: number; shippers: number };
  value?: { date: string; gmv: number }[];
  pod?: { delivered: number; signed: number };
};

const monthShort = (k: string) => new Date(`${k}-01T00:00:00`).toLocaleDateString(locale(), { month: 'short' });
const pct = (v: number | null) => (v == null ? '–' : `${Math.round(v * 100)}%`);

function greeting() {
  const h = Number(new Date().toLocaleString('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Asia/Muscat' }));
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export default function Overview() {
  const [d, setD] = useState<Dash | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [range, setRange] = useState<'7d' | '6m'>('7d');
  const chart = useRef<any>(null);
  const { t, lang } = useLang();
  const [queue, setQueue] = useState<any[]>([]);
  useEffect(() => {
    api('/ops/dashboard').then(setD).catch((e) => setErr(e.message));
    api('/ops/shipments?view=queue').then(setQueue).catch(() => undefined);
  }, []);

  const m = d?.months ?? [];
  const thisM = m[m.length - 1], prev = m[m.length - 2];
  const jobsDelta = thisM && prev && prev.jobs ? (thisM.jobs - prev.jobs) / prev.jobs : null;
  const val = d?.value ?? [];
  const wk = val.slice(-7).reduce((s, x) => s + x.gmv, 0), wkPrev = val.slice(0, 7).reduce((s, x) => s + x.gmv, 0);
  const fvNow = range === '7d' ? wk : thisM?.gmv ?? 0;
  const fvPrev = range === '7d' ? wkPrev : prev?.gmv ?? 0;
  const fvDelta = fvPrev ? (fvNow - fvPrev) / fvPrev : null;

  // ---------- chart options (memoised so charts only re-init on data or theme change) ----------
  /** Lanes on the Oman map: terrain-toned land, glowing lanes, city labels as pills. */
  const laneMap = useCallback((v: Viz, dark: boolean) => {
    const L = d?.lanes ?? [];
    const max = Math.max(1, ...L.map((l) => l.jobs));
    const cities = [...new Set(L.flatMap((l) => [l.from, l.to]))];
    const through = (c: string) => L.reduce((n, l) => n + (l.from === c || l.to === c ? l.jobs : 0), 0);
    const pts = cities.map(ll);
    const lng = pts.map((p) => p[0]), lat = pts.map((p) => p[1]);
    const pad = 0.6;
    const ar = lang !== 'en';
    const land = dark ? ['#6b5a3c', '#54462f', '#3f3524'] : ['#d9b979', '#c09a5c', '#9b7a45'];
    return {
      backgroundColor: 'transparent',
      tooltip: { trigger: 'item' },
      geo: {
        map: 'oman', roam: true, scaleLimit: { min: 0.8, max: 8 },
        boundingCoords: [[Math.min(...lng) - pad, Math.max(...lat) + pad], [Math.max(...lng) + pad, Math.min(...lat) - pad]],
        itemStyle: { areaColor: { type: 'radial', x: 0.4, y: 0.3, r: 1, colorStops: [{ offset: 0, color: land[0] }, { offset: 0.6, color: land[1] }, { offset: 1, color: land[2] }] },
          borderColor: 'rgba(255,255,255,.28)', borderWidth: 0.8, shadowColor: 'rgba(0,0,0,.35)', shadowBlur: 14 },
        emphasis: { disabled: false, label: { show: false }, itemStyle: { areaColor: dark ? '#7a6744' : '#e2c48a' } },
        label: { show: false },
        tooltip: { show: true, formatter: (p: any) => { const g = (GOVS as any[]).find((x) => x.id === p.name); return g ? (ar && lang === 'ar' ? g.ar : g.en) : ''; } },
        select: { disabled: true },
      },
      series: [
        {
          type: 'lines', coordinateSystem: 'geo', zlevel: 1,
          data: L.map((l) => ({ coords: [ll(l.from), ll(l.to)], lane: l, lineStyle: { width: 2.5 + (l.jobs / max) * 5 } })),
          lineStyle: { color: '#46e08a', opacity: 0.95, curveness: 0.22, cap: 'round', shadowColor: '#2fe07a', shadowBlur: 12 },
          effect: { show: true, period: 3.5, trailLength: 0.25, symbol: 'circle', symbolSize: 6, color: '#eafff2' },
          emphasis: { lineStyle: { color: '#f5d06b', opacity: 1 } },
          tooltip: { formatter: (p: any) => { const l = p.data.lane; return `<b>${route(l.from, l.to)}</b><br/>${tr('{n} delivered jobs', { n: l.jobs })}<br/>${omr(l.gmv)} ${tr('GMV')}`; } },
        },
        {
          type: 'effectScatter', coordinateSystem: 'geo', zlevel: 2, rippleEffect: { scale: 2.6, brushType: 'stroke', color: '#f5c56b' },
          data: cities.map((c) => ({ name: tr(c), value: [...ll(c), through(c)], label: { position: LABEL_AT[c] ?? 'left' } })),
          symbolSize: (val: number[]) => 9 + Math.sqrt(val[2] / max) * 7,
          itemStyle: { color: '#f2b84b', borderColor: '#fff', borderWidth: 2.5, shadowColor: 'rgba(0,0,0,.4)', shadowBlur: 6 },
          label: { show: true, formatter: '{b}', color: '#fff', fontWeight: 700, fontSize: 12, backgroundColor: 'rgba(17,26,21,.82)', borderRadius: 9, padding: [5, 9], distance: 8 },
          tooltip: { formatter: (p: any) => `<b>${p.name}</b><br/>${tr('{n} jobs', { n: p.value[2] })}` },
        },
      ],
    };
  }, [d, lang]); // eslint-disable-line react-hooks/exhaustive-deps

  const freight = useCallback((v: Viz) => {
    const pts = range === '7d' ? val.slice(-7).map((x) => ({ k: new Date(x.date).toLocaleDateString(locale(), { weekday: 'short' }), y: x.gmv }))
      : m.map((x) => ({ k: monthShort(x.month), y: x.gmv }));
    return {
      grid: { left: 2, right: 8, top: 8, bottom: 2, containLabel: false },
      tooltip: { trigger: 'axis', formatter: (ps: any[]) => `<b>${pts[ps[0].dataIndex].k}</b><br/>${omr(ps[0].value)}` },
      xAxis: { type: 'category', data: pts.map((p) => p.k), boundaryGap: false, show: false },
      yAxis: { type: 'value', show: false, min: 0 },
      series: [{
        type: 'line', smooth: 0.45, symbol: 'circle', symbolSize: 8, showSymbol: false, data: pts.map((p) => Math.round(p.y)),
        lineStyle: { width: 2.5, color: v.series[0] }, itemStyle: { color: v.series[0], borderColor: v.surface, borderWidth: 2 },
        endLabel: { show: false },
        markPoint: { symbol: 'circle', symbolSize: 9, itemStyle: { color: v.series[0], borderColor: v.surface, borderWidth: 2 }, label: { show: false }, data: [{ coord: [pts.length - 1, Math.round(pts[pts.length - 1]?.y ?? 0)] }] },
        areaStyle: { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: `${v.series[0]}55` }, { offset: 1, color: `${v.series[0]}05` }] } },
      }],
    };
  }, [range, d, lang]); // eslint-disable-line react-hooks/exhaustive-deps

  const calendar = useCallback((v: Viz) => {
    const days = d?.daily ?? [];
    const max = Math.max(1, ...days.map((x) => x.requests));
    return {
      tooltip: { formatter: (p: any) => { const x = days.find((y) => y.date === p.value[0]); return `<b>${new Date(p.value[0]).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' })}</b><br/>${tr('{a} requests · {b} delivered', { a: x?.requests ?? 0, b: x?.delivered ?? 0 })}`; } },
      visualMap: { show: false, min: 0, max, inRange: { color: v.seq } },
      calendar: {
        range: [days[0]?.date, days[days.length - 1]?.date], top: 22, left: 34, right: 8, bottom: 4, cellSize: ['auto', 15],
        itemStyle: { borderWidth: 3, borderColor: v.surface, color: v.seq[0] }, splitLine: { show: false },
        dayLabel: { firstDay: 0, nameMap: lang === 'ar' ? ['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س'] : ['S', 'M', 'T', 'W', 'T', 'F', 'S'], color: v.muted, fontSize: 10 },
        monthLabel: { color: v.muted, fontSize: 11, nameMap: lang === 'ar' ? 'AR' : 'EN' }, yearLabel: { show: false },
      },
      series: [{ type: 'heatmap', coordinateSystem: 'calendar', data: days.map((x) => [x.date, x.requests]), itemStyle: { borderRadius: 4 } }],
    };
  }, [d, lang]); // eslint-disable-line react-hooks/exhaustive-deps

  const zoom = (f: number) => {
    const c = chart.current; if (!c) return;
    const z = c.getOption()?.geo?.[0]?.zoom ?? 1;
    c.setOption({ geo: { zoom: Math.max(0.8, Math.min(8, z * f)) } });
  };

  if (err) return <Shell area="ops" title="Overview"><span className="err">{err}</span></Shell>;

  return (
    <Shell area="ops" title="Overview">
      {(me) => !d ? <div className="dash-skel" aria-busy="true"><div className="card" /><div className="card" /><div className="card" /></div> : (
        <div className="dash">
          <Hero
            title={`${t(greeting())}, ${String(me.name ?? '').split(' ')[0]}`}
            text={t('{a} loads are on the road, {b} waiting for a quote, {c} waiting for the shipper.', { a: d.now.moving, b: d.now.waitingQuote, c: d.now.awaitingShipper })}
            actions={[
              { icon: 'local_shipping', label: 'New Dispatch', href: '/ops/dispatch' },
              { icon: 'request_quote', label: 'Create Quote', href: '/ops/requests' },
              { icon: 'person_add', label: 'Add Carrier', href: '/ops/carriers' },
              { icon: 'upload_file', label: 'Upload Document', href: '/ops/files' },
            ]} />

          <div className="kpis">
            <Kpi l="Delivered this month" v={d.kpis.completedJobsThisMonth} i="local_shipping" delta={jobsDelta} />
            <Kpi l="On-time pickup" v={pct(d.kpis.onTimeRate)} i="schedule" />
            <Kpi l="Quote acceptance" v={pct(d.kpis.quoteAcceptanceRate)} i="database" />
            <Kpi l="Contribution per job" v={d.kpis.contributionPerJob == null ? '–' : money(d.kpis.contributionPerJob.toFixed(3))} i="bar_chart" />
            <Kpi l="Open receivables" v={money(Math.round(d.kpis.openReceivables).toLocaleString('en'))} i="account_balance_wallet" />
            <Kpi l="Active shippers" v={d.kpis.activeShippers} i="group" n={t('({n} approved carriers)', { n: d.now.carriers })} />
          </div>

          <div className="ov-grid">
            <Panel className="ov-map" title="Lanes on the Oman map" tools={<span className="live-pill"><i />{t('Live shipments')}</span>}>
              <div className="mapbox">
                {d.lanes.length ? <EChart maps={{ oman: OMAN_GEO }} option={laneMap} height={typeof window !== 'undefined' && window.innerWidth < 700 ? 300 : 470} onReady={(c) => { chart.current = c; }}
                  label={`${t('Delivered jobs by lane')}: ${d.lanes.map((l) => `${route(l.from, l.to)} ${l.jobs}`).join(', ')}`} />
                  : <div className="empty" style={{ color: '#fff' }}>{t('No delivered jobs yet.')}</div>}
                <div className="map-zoom">
                  <button type="button" onClick={() => zoom(1.4)} aria-label={t('Zoom in')}><Icon n="add" /></button>
                  <button type="button" onClick={() => zoom(1 / 1.4)} aria-label={t('Zoom out')}><Icon n="remove" /></button>
                  <Link href="/ops/live" aria-label={t('Live map')} className="map-zoom-a"><Icon n="open_in_full" /></Link>
                </div>
              </div>
            </Panel>

            <Panel title="Shipment status">
              <Donut label="Shipment status" parts={[
                { label: 'On the road', n: d.now.moving, color: '#1f9d5a' },
                { label: 'Waiting for quote', n: d.now.waitingQuote, color: '#e3a21a' },
                { label: 'Waiting for shipper', n: d.now.awaitingShipper, color: '#2f7de1' },
              ]} />
              {queue.length > 0 && (
                <div className="attn">
                  <span className="lbl">{t('Needs action')}</span>
                  {queue.slice(0, 4).map((s) => (
                    <Link key={s.id} href={`/ops/dispatch?id=${s.id}`} className="attn-row">
                      <b>{s.ref}</b><span>{route(s.pickupCity, s.dropCity)}</span>
                      <Badge status={s.status} map={BOARD_STATUS} />
                    </Link>
                  ))}
                </div>
              )}
            </Panel>

            <Panel title="Freight value" tools={
              <select className="sel-sm" value={range} onChange={(e) => setRange(e.target.value as any)} aria-label={t('Period')}>
                <option value="7d">{t('Last 7 days')}</option><option value="6m">{t('Last 6 months')}</option>
              </select>}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span className="fv-big">{omr(fvNow)}</span>
                {fvDelta != null && <span className={`delta ${fvDelta >= 0 ? 'up' : 'down'}`}><Icon n={fvDelta >= 0 ? 'arrow_upward' : 'arrow_downward'} />
                  {t(range === '7d' ? '{n}% vs last week' : '{n}% vs last month', { n: `${fvDelta >= 0 ? '+' : '−'}${Math.abs(fvDelta * 100).toFixed(1)}` })}</span>}
              </div>
              <EChart option={freight} height={170} label={t('Freight value')} />
            </Panel>

            <Panel title="Conversion funnel" note="Requests from the last 30 days">
              <Funnel f={d.funnel} />
            </Panel>

            <Panel title="Digital proof of delivery" note="Deliveries in the last 30 days with a signed POD">
              <div className="pod">
                <Ring value={d.pod && d.pod.delivered ? d.pod.signed / d.pod.delivered : null} label="Digital proof of delivery" />
                <div className="pod-t">
                  <Icon n={d.pod && d.pod.delivered && d.pod.signed / d.pod.delivered >= 0.95 ? 'check' : 'priority_high'} className={d.pod && d.pod.delivered && d.pod.signed / d.pod.delivered >= 0.95 ? '' : 'miss'} />
                  <span>{t('Target ≥ 95%')}</span>
                  <small>{t('{a} of {b} signed', { a: d.pod?.signed ?? 0, b: d.pod?.delivered ?? 0 })}</small>
                </div>
              </div>
            </Panel>
          </div>

          <div className="ov-grid two">
            <Panel title="Fleet mix" note="Jobs by truck type, last 6 months"><FleetMix mix={d.truckMix} /></Panel>
            <Panel title="Activity" note="New requests per day, last 12 weeks · darker is busier" tools={<Link href="/ops/reports" className="link">{t('Reports')}</Link>}>
              <EChart option={calendar} height={150} label={t('Daily requests over the last 12 weeks')} />
            </Panel>
          </div>
        </div>
      )}
    </Shell>
  );
}

function Funnel({ f }: { f: Dash['funnel'] }) {
  const { t } = useLang();
  const steps: [string, number][] = [['Requests', f.requested], ['Quoted', f.quoted], ['Booked', f.booked], ['Delivered', f.delivered]];
  const top = Math.max(1, f.requested);
  return (
    <ol className="hfunnel">
      {steps.map(([l, n], i) => (
        <li key={l} title={`${t(l)}: ${n}${i ? ` (${t('{n}% of requests', { n: Math.round((n / top) * 100) })})` : ''}`}>
          <span>{t(l)}</span>
          <span className="hf-bar"><i style={{ '--w': `${(n / top) * 100}%` } as CSSProperties} /></span>
          <span><b>{n}</b>{i > 0 && <small>({Math.round((n / top) * 100)}%)</small>}</span>
        </li>
      ))}
    </ol>
  );
}

function FleetMix({ mix }: { mix: Dash['truckMix'] }) {
  const { t } = useLang();
  const total = Math.max(1, mix.reduce((s, x) => s + x.jobs, 0));
  const order = ['DYNA', 'CAR_CARRIER', 'PICKUP'];
  const icon: Record<string, string> = { DYNA: 'local_shipping', CAR_CARRIER: 'directions_car', PICKUP: 'airport_shuttle' };
  const sorted = [...mix].sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
  return (
    <div className="fleet">
      <div className="fleet-bar" role="img" aria-label={sorted.map((x) => `${t(TRUCK[x.type] ?? x.type)} ${x.jobs}`).join(', ')}>
        {sorted.map((x) => <span key={x.type} className={`fseg c${order.indexOf(x.type)}`} style={{ '--w': `${(x.jobs / total) * 100}%` } as CSSProperties} title={`${t(TRUCK[x.type] ?? x.type)}: ${t('{n} jobs', { n: x.jobs })}`} />)}
      </div>
      <ul className="fleet-legend">
        {sorted.map((x) => (
          <li key={x.type}><span className={`sw c${order.indexOf(x.type)}`} /><Icon n={icon[x.type] ?? 'local_shipping'} /><span className="nm">{t(TRUCK[x.type] ?? x.type)}</span>
            <b>{x.jobs}</b><small>{Math.round((x.jobs / total) * 100)}%</small></li>
        ))}
      </ul>
    </div>
  );
}
