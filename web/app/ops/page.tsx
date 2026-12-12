'use client';
import Link from 'next/link';
import LogoMorph from '../../components/LogoMorph';
import { CSSProperties, ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Shell, { Icon } from '../../components/Shell';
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
};

const monthShort = (k: string) => new Date(`${k}-01T00:00:00`).toLocaleDateString(locale(), { month: 'short' });
const pct = (v: number | null) => (v == null ? '–' : `${Math.round(v * 100)}%`);

/** Counts up from 0 once, eased; respects reduced motion. */
function useCountUp(target: number, ms = 1200) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setV(target); return; }
    let raf = 0; const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / ms);
      setV(target * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

/** Card that tilts toward the pointer in 3D. */
function Tilt({ children, className = '', style, max = 6 }: { children: ReactNode; className?: string; style?: CSSProperties; max?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const move = (e: React.PointerEvent) => {
    const el = ref.current; if (!el || e.pointerType !== 'mouse') return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    el.style.setProperty('--rx', `${(-y * max).toFixed(2)}deg`);
    el.style.setProperty('--ry', `${(x * max).toFixed(2)}deg`);
    el.style.setProperty('--gx', `${(x + 0.5) * 100}%`);
    el.style.setProperty('--gy', `${(y + 0.5) * 100}%`);
  };
  const leave = () => { const el = ref.current; if (!el) return; el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg'); };
  return <div ref={ref} className={`tilt ${className}`} style={style} onPointerMove={move} onPointerLeave={leave}>{children}</div>;
}

function Ring({ value, label }: { value: number | null; label: string }) {
  const v = useCountUp((value ?? 0) * 100);
  const r = 30, c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 76 76" width="76" height="76" role="img" aria-label={`${tr(label)}: ${pct(value)}`} className="ring">
      <circle cx="38" cy="38" r={r} className="ring-track" />
      <circle cx="38" cy="38" r={r} className="ring-val" strokeDasharray={`${(v / 100) * c} ${c}`} transform="rotate(-90 38 38)" />
      <text x="38" y="43" textAnchor="middle" className="ring-txt">{value == null ? '–' : `${Math.round(v)}%`}</text>
    </svg>
  );
}

function Spark({ data }: { data: number[] }) {
  const max = Math.max(1, ...data), w = 120, h = 36;
  const pts = data.map((d, i) => `${(i / Math.max(1, data.length - 1)) * w},${h - 3 - (d / max) * (h - 8)}`).join(' ');
  const last = pts.split(' ').pop()!.split(',');
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} className="spark" aria-hidden="true">
      <polyline points={`0,${h} ${pts} ${w},${h}`} className="spark-fill" />
      <polyline points={pts} className="spark-line" />
      <circle cx={last[0]} cy={last[1]} r="3" className="spark-dot" />
    </svg>
  );
}

function Stat({ i, label, value, format, note, aside }: { i: number; label: string; value: number; format: (n: number) => string; note?: ReactNode; aside?: ReactNode }) {
  const v = useCountUp(value);
  const { t } = useLang();
  return (
    <Tilt className="card stat rise" style={{ '--i': i } as CSSProperties}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
        <span className="stat-l">{t(label)}</span>
        <span className="stat-v">{format(v)}</span>
        {note && <span className="stat-n">{typeof note === 'string' ? t(note) : note}</span>}
      </div>
      {aside}
    </Tilt>
  );
}

function greeting() {
  const h = Number(new Date().toLocaleString('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Asia/Muscat' }));
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export default function Overview() {
  const [d, setD] = useState<Dash | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const { t, lang } = useLang();
  useEffect(() => { api('/ops/dashboard').then(setD).catch((e) => setErr(e.message)); }, []);

  const m = d?.months ?? [];
  const thisM = m[m.length - 1], prev = m[m.length - 2];
  const gmvDelta = thisM && prev && prev.gmv ? (thisM.gmv - prev.gmv) / prev.gmv : null;
  const last30 = useMemo(() => (d ? d.daily.slice(-30).map((x) => x.delivered) : []), [d]);

  // ---------- chart options (memoised so charts only re-init on data or theme change) ----------
  /** Lanes on the Oman map: arc width = delivered jobs, moving arrow = direction, city dot = jobs through it. */
  const laneMap = useCallback((v: Viz, dark: boolean) => {
    const L = d?.lanes ?? [];
    const max = Math.max(1, ...L.map((l) => l.jobs));
    const cities = [...new Set(L.flatMap((l) => [l.from, l.to]))];
    const through = (c: string) => L.reduce((n, l) => n + (l.from === c || l.to === c ? l.jobs : 0), 0);
    const pts = cities.map(ll);
    const lng = pts.map((p) => p[0]), lat = pts.map((p) => p[1]);
    const pad = 0.55;
    const ar = lang === 'ar';
    return {
      tooltip: { trigger: 'item' },
      geo: {
        map: 'oman', roam: true, scaleLimit: { min: 0.8, max: 6 },
        boundingCoords: [[Math.min(...lng) - pad, Math.max(...lat) + pad], [Math.max(...lng) + pad, Math.min(...lat) - pad]],
        itemStyle: { areaColor: dark ? '#1C2620' : '#EEF4F0', borderColor: dark ? '#3A4A40' : '#C9D8CF', borderWidth: 1 },
        emphasis: { disabled: false, label: { show: false }, itemStyle: { areaColor: dark ? '#24332A' : '#E1EDE5' } },
        label: { show: false },
        tooltip: { show: true, formatter: (p: any) => { const g = (GOVS as any[]).find((x) => x.id === p.name); return g ? (ar ? g.ar : g.en) : ''; } },
        select: { disabled: true },
      },
      series: [
        {
          type: 'lines', coordinateSystem: 'geo', zlevel: 1,
          data: L.map((l) => ({ coords: [ll(l.from), ll(l.to)], lane: l,
            lineStyle: { width: 2 + (l.jobs / max) * 7 } })),
          lineStyle: { color: v.series[0], opacity: 0.85, curveness: 0.28, cap: 'round' },
          effect: { show: true, period: 4, trailLength: 0, symbol: 'arrow', symbolSize: 9, color: v.series[1] },
          emphasis: { lineStyle: { color: v.series[1], opacity: 1 } },
          label: { show: true, position: 'middle', color: v.ink, fontWeight: 700, fontSize: 12,
            backgroundColor: v.surface, borderColor: v.grid, borderWidth: 1, borderRadius: 8, padding: [3, 7],
            formatter: (p: any) => String(p.data.lane.jobs) },
          tooltip: { formatter: (p: any) => { const l = p.data.lane; return `<b>${route(l.from, l.to)}</b><br/>${tr('{n} delivered jobs', { n: l.jobs })}<br/>${omr(l.gmv)} ${tr('GMV')}`; } },
        },
        {
          type: 'effectScatter', coordinateSystem: 'geo', zlevel: 2, rippleEffect: { scale: 2.2, brushType: 'stroke' },
          data: cities.map((c) => ({ name: tr(c), value: [...ll(c), through(c)], label: { position: LABEL_AT[c] ?? 'left' } })),
          symbolSize: (val: number[]) => 8 + Math.sqrt(val[2] / max) * 8,
          itemStyle: { color: v.series[0], borderColor: v.surface, borderWidth: 2 },
          label: { show: true, position: 'right', formatter: '{b}', color: v.ink, fontWeight: 600, fontSize: 12,
            textBorderColor: v.surface, textBorderWidth: 3 },
          tooltip: { formatter: (p: any) => `<b>${p.name}</b><br/>${tr('{n} jobs', { n: p.value[2] })}` },
        },
      ],
    };
  }, [d, lang]); // eslint-disable-line react-hooks/exhaustive-deps

  const growth = useCallback((v: Viz) => ({
    grid: { left: 8, right: 92, top: 18, bottom: 4, containLabel: true },
    tooltip: { trigger: 'axis', axisPointer: { type: 'line', lineStyle: { color: v.muted } },
      formatter: (ps: any[]) => { const x = m[ps[0].dataIndex]; return `<b>${monthShort(x.month)} ${x.month.slice(0, 4)}</b><br/>${tr('GMV')} ${omr(x.gmv)}<br/>${tr('Revenue')} ${omr(x.revenue)}<br/>${tr('{n} jobs', { n: x.jobs })}`; } },
    xAxis: { type: 'category', data: m.map((x) => monthShort(x.month)), boundaryGap: false, axisLine: { lineStyle: { color: v.grid } }, axisTick: { show: false }, axisLabel: { color: v.muted } },
    yAxis: { type: 'value', splitLine: { lineStyle: { color: v.grid } }, axisLabel: { color: v.muted, formatter: (n: number) => (n >= 1000 ? `${n / 1000}k` : String(n)) } },
    series: [{
      type: 'line', smooth: 0.35, symbol: 'circle', symbolSize: 8, showSymbol: false, data: m.map((x) => Math.round(x.gmv)),
      lineStyle: { width: 2.5, color: v.series[0] }, itemStyle: { color: v.series[0], borderColor: v.surface, borderWidth: 2 },
      areaStyle: { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: `${v.series[0]}55` }, { offset: 1, color: `${v.series[0]}05` }] } },
      endLabel: { show: true, color: v.ink, fontWeight: 700, formatter: (p: any) => money(Math.round(p.value).toLocaleString('en')) },
      animationDuration: 1600,
    }],
  }), [m, lang]); // eslint-disable-line react-hooks/exhaustive-deps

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

  if (err) return <Shell area="ops" title={t('Overview')}><span className="err">{err}</span></Shell>;

  return (
    <Shell area="ops" title={t('Overview')}>
      {(me) => !d ? <div className="dash-skel" aria-busy="true"><div className="card" /><div className="card" /><div className="card" /></div> : (
        <div className="dash">
          {/* ---------- Persona hero ---------- */}
          <Tilt className="ov-hero rise" max={3} style={{ '--i': 0 } as CSSProperties}>
            <svg className="hero-route" viewBox="0 0 600 200" preserveAspectRatio="none" aria-hidden="true">
              <path d="M-10 170 C 120 120, 180 190, 300 120 S 480 40, 610 70" />
              <path d="M-10 190 C 140 160, 240 200, 360 150 S 520 110, 610 120" className="r2" />
            </svg>
            <div className="hero-logo"><LogoMorph size={88} /></div>
            <div className="hero-text">
              <span className="hero-date">{new Date().toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Muscat' })}</span>
              <h1>{t(greeting())}, {String(me.name ?? '').split(' ')[0]}</h1>
              <p>
                {t(d.now.moving === 1 ? '{n} truck is on the road' : '{n} trucks are on the road', { n: d.now.moving })}{t(', {n} jobs delivered this month', { n: d.kpis.completedJobsThisMonth })}
                {gmvDelta != null && t(gmvDelta >= 0 ? ' and freight value is up {n}% on last month' : ' and freight value is down {n}% on last month', { n: Math.abs(Math.round(gmvDelta * 100)) })}{t('.')}
              </p>
              <div className="hero-chips">
                <Link href="/ops/dispatch" className="hchip"><Icon n="local_shipping" />{t('{n} moving', { n: d.now.moving })}</Link>
                <Link href="/ops/dispatch" className={`hchip ${d.now.waitingQuote ? 'attn' : ''}`}><Icon n="request_quote" />{t('{n} need a quote', { n: d.now.waitingQuote })}</Link>
                <Link href="/ops/dispatch" className="hchip"><Icon n="hourglass_top" />{t('{n} with shippers', { n: d.now.awaitingShipper })}</Link>
                <span className="hchip quiet"><Icon n="verified" />{t('{a} carriers · {b} shippers', { a: d.now.carriers, b: d.now.shippers })}</span>
              </div>
            </div>
            <Link href="/ops/dispatch" className="btn hero-cta">{t('Open dispatch board')}<Icon n="arrow_forward" className="flip" /></Link>
          </Tilt>

          {/* ---------- KPI tiles ---------- */}
          <div className="stats">
            <Stat i={1} label="Delivered this month" value={d.kpis.completedJobsThisMonth} format={(n) => String(Math.round(n))} note="daily, last 30 days" aside={<Spark data={last30} />} />
            <Stat i={2} label="Freight value this month" value={thisM?.gmv ?? 0} format={(n) => money(Math.round(n).toLocaleString('en'))}
              note={gmvDelta == null ? 'excl. VAT' : <span className={gmvDelta >= 0 ? 'up' : 'down'}><Icon n={gmvDelta >= 0 ? 'trending_up' : 'trending_down'} />{t('{n}% vs last month', { n: Math.abs(Math.round(gmvDelta * 100)) })}</span>} />
            <Stat i={3} label="On-time pickups" value={(d.kpis.onTimeRate ?? 0) * 100} format={() => ''} note="Target 95%+" aside={<Ring value={d.kpis.onTimeRate} label={t('On-time pickups')} />} />
            <Stat i={4} label="Quotes accepted" value={(d.kpis.quoteAcceptanceRate ?? 0) * 100} format={() => ''} note="Target 25%+" aside={<Ring value={d.kpis.quoteAcceptanceRate} label={t('Quotes accepted')} />} />
          </div>

          {/* ---------- 3D lanes + funnel ---------- */}
          <div className="dash-row">
            <section className="card panel rise grow2" style={{ '--i': 5 } as CSSProperties}>
              <div className="panel-h"><div><b>{t('Lane volume')}</b><span className="sub">{t('Delivered jobs on each route across Oman, last 6 months · thicker line, more jobs · pinch or scroll to zoom')}</span></div><span className="tag3d"><Icon n="map" /></span></div>
              {d.lanes.length ? <EChart maps={{ oman: OMAN_GEO }} option={laneMap} height={360} label={`${t('Delivered jobs by lane')}: ${d.lanes.map((l) => `${route(l.from, l.to)} ${l.jobs}`).join(', ')}`} />
                : <div className="empty">{t('No delivered jobs yet.')}</div>}
              <div className="lane-list">{d.lanes.slice(0, 4).map((l, i) => (
                <span key={i}><b>{route(l.from, l.to)}</b> {t('{n} jobs', { n: l.jobs })} · {omr(l.gmv)}</span>
              ))}</div>
            </section>
            <section className="card panel rise" style={{ '--i': 6 } as CSSProperties}>
              <div className="panel-h"><div><b>{t('Conversion')}</b><span className="sub">{t('Requests from the last 30 days')}</span></div></div>
              <Funnel f={d.funnel} />
              <div className="mini-kpis">
                <div><span>{t('Contribution per job')}</span><b>{d.kpis.contributionPerJob == null ? '–' : money(d.kpis.contributionPerJob.toFixed(1))}</b></div>
                <div><span>{t('Owed by shippers')}</span><b>{omr(d.kpis.openReceivables)}</b></div>
              </div>
            </section>
          </div>

          {/* ---------- growth, fleet, activity ---------- */}
          <div className="dash-row">
            <section className="card panel rise grow2" style={{ '--i': 7 } as CSSProperties}>
              <div className="panel-h"><div><b>{t('Freight value')}</b><span className="sub">{t('Monthly GMV, excl. VAT · {n} jobs in 6 months', { n: m.reduce((s, x) => s + x.jobs, 0) })}</span></div>
                <Link href="/ops/reports" className="link">{t('Reports')}</Link></div>
              <EChart option={growth} height={240} label={`${t('Monthly freight value')}: ${m.map((x) => `${monthShort(x.month)} ${money(Math.round(x.gmv))}`).join(', ')}`} />
            </section>
            <section className="card panel rise" style={{ '--i': 8 } as CSSProperties}>
              <div className="panel-h"><div><b>{t('Fleet mix')}</b><span className="sub">{t('Jobs by truck type, last 6 months')}</span></div></div>
              <FleetMix mix={d.truckMix} />
            </section>
          </div>

          <section className="card panel rise" style={{ '--i': 9 } as CSSProperties}>
            <div className="panel-h"><div><b>{t('Activity')}</b><span className="sub">{t('New requests per day, last 12 weeks · darker is busier')}</span></div></div>
            <EChart option={calendar} height={150} label={t('Daily requests over the last 12 weeks')} />
          </section>
        </div>
      )}
    </Shell>
  );
}

function Funnel({ f }: { f: Dash['funnel'] }) {
  const { t } = useLang();
  const steps: [string, number][] = [['Requested', f.requested], ['Quoted', f.quoted], ['Booked', f.booked], ['Delivered', f.delivered]];
  const top = Math.max(1, f.requested);
  return (
    <ol className="funnel">
      {steps.map(([l, n], i) => (
        <li key={l} title={`${t(l)}: ${n}${i ? ` (${t('{n}% of requests', { n: Math.round((n / top) * 100) })})` : ''}`}>
          <span className="f-l">{t(l)}</span>
          <span className="f-bar"><span className={`f-fill s${i}`} style={{ '--w': `${(n / top) * 100}%`, '--i': i } as CSSProperties} /></span>
          <span className="f-n"><b>{n}</b>{i > 0 && <small>{Math.round((n / top) * 100)}%</small>}</span>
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
