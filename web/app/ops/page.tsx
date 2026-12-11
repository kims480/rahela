'use client';
import Link from 'next/link';
import { CSSProperties, ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Shell, { Icon } from '../../components/Shell';
import { EChart, Viz } from '../../components/EChart';
import { TRUCK, api, cur, omr, route, money } from '../../lib/api';
import { locale, tr, useLang } from '../../lib/i18n';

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
  const lanes3d = useCallback((v: Viz, dark: boolean) => {
    const L = d?.lanes ?? [];
    const from = [...new Set(L.map((l) => l.from))], to = [...new Set(L.map((l) => l.to))];
    const fromL = from.map((c) => tr(c)), toL = to.map((c) => tr(c));
    const max = Math.max(1, ...L.map((l) => l.jobs));
    return {
      tooltip: { formatter: (p: any) => { const l = L[p.dataIndex]; return `<b>${route(l.from, l.to)}</b><br/>${tr('{n} delivered jobs', { n: l.jobs })}<br/>${omr(l.gmv)} ${tr('GMV')}`; } },
      visualMap: { show: false, min: 0, max, inRange: { color: v.seq.slice(1) } },
      xAxis3D: { type: 'category', data: fromL, name: '', axisLabel: { color: v.ink, fontSize: 12 } },
      yAxis3D: { type: 'category', data: toL, name: '', axisLabel: { color: v.ink, fontSize: 12 } },
      zAxis3D: { type: 'value', name: '', axisLabel: { color: v.muted, fontSize: 11 }, minInterval: 1 },
      grid3D: {
        boxWidth: 150, boxDepth: 110, boxHeight: 80,
        axisLine: { lineStyle: { color: v.grid } }, splitLine: { lineStyle: { color: v.grid } }, axisPointer: { lineStyle: { color: v.muted } },
        viewControl: { alpha: 24, beta: 38, distance: 225, center: [0, -8, 0], autoRotate: true, autoRotateSpeed: 6, autoRotateAfterStill: 4, damping: 0.85 },
        light: { main: { intensity: 1.15, shadow: true, shadowQuality: 'high', alpha: 40, beta: 30 }, ambient: { intensity: dark ? 0.45 : 0.35 } },
        environment: 'none',
      },
      series: [{
        type: 'bar3D', shading: 'lambert', bevelSize: 0.35, bevelSmoothness: 4, barSize: 18,
        data: L.map((l) => [from.indexOf(l.from), to.indexOf(l.to), l.jobs]),
        label: { show: true, distance: 2, formatter: (p: any) => String(p.value[2]), textStyle: { color: v.ink, fontSize: 13, fontWeight: 700, backgroundColor: 'transparent' } },
        emphasis: { label: { show: true }, itemStyle: { color: v.series[1] } },
        animationDurationUpdate: 900,
      }],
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
            <div className="hero-logo"><img src="/logo.png" alt="" width={88} height={88} /></div>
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
              <div className="panel-h"><div><b>{t('Lane volume')}</b><span className="sub">{t('Delivered jobs from each origin (front) to each destination (side), last 6 months · drag to turn')}</span></div><span className="tag3d">3D</span></div>
              {d.lanes.length ? <EChart gl option={lanes3d} height={330} label={`${t('Delivered jobs by lane')}: ${d.lanes.map((l) => `${route(l.from, l.to)} ${l.jobs}`).join(', ')}`} />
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
