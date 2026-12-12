'use client';
import { useEffect, useRef } from 'react';
import { useLang } from '../lib/i18n';

/** Chart colours per theme. Categorical order is fixed (validated for CVD in both modes). */
export const VIZ = {
  light: { series: ['#176B43', '#C77A1E', '#2F6FB0'], seq: ['#E3F1E8', '#A9D6BB', '#5FB384', '#2A8A57', '#176B43', '#0E4A2D'], ink: '#1A1C1A', muted: '#5B635D', grid: '#E3E6E2', surface: '#FFFFFF' },
  dark: { series: ['#35A86B', '#C98326', '#6A9BE0'], seq: ['#1F3A2B', '#245C3E', '#2C7A51', '#35A86B', '#6CC895', '#A8E2C0'], ink: '#E3E6E2', muted: '#A3ABA5', grid: '#2C332E', surface: '#141A16' },
};
export type Viz = typeof VIZ.light;

/**
 * Client-only ECharts mount. `option` is a function of the theme colours so light and
 * dark are each chosen, not flipped. `gl` loads echarts-gl for 3D series.
 */
export function EChart({ option, height = 300, gl = false, label, maps, onReady }: { option: (v: Viz, dark: boolean) => any; height?: number; gl?: boolean; label: string; maps?: Record<string, any>; onReady?: (chart: any) => void }) {
  const el = useRef<HTMLDivElement>(null);
  const chart = useRef<any>(null);
  const { dark } = useLang();

  useEffect(() => {
    let disposed = false;
    let ro: ResizeObserver | undefined;
    (async () => {
      const echarts = await import('echarts');
      if (gl) await import('echarts-gl');
      if (maps) for (const [name, json] of Object.entries(maps)) if (!echarts.getMap(name)) echarts.registerMap(name, json);
      if (disposed || !el.current) return;
      chart.current?.dispose();
      const c = echarts.init(el.current, undefined, { renderer: 'canvas' });
      chart.current = c;
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const v = dark ? VIZ.dark : VIZ.light;
      c.setOption({
        animation: !reduce, animationDuration: 1100, animationEasing: 'cubicOut',
        textStyle: { fontFamily: document.documentElement.dir === 'rtl' ? '"Readex Pro Variable", "Inter Variable", sans-serif' : '"Inter Variable", "Readex Pro Variable", system-ui, sans-serif', color: v.ink },
        tooltip: { backgroundColor: dark ? '#1E2621' : '#FFFFFF', borderColor: v.grid, textStyle: { color: v.ink, fontSize: 12 }, extraCssText: 'border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,.18);' },
        ...option(v, dark),
      });
      onReady?.(c);
      ro = new ResizeObserver(() => c.resize());
      ro.observe(el.current);
    })();
    return () => { disposed = true; ro?.disconnect(); chart.current?.dispose(); chart.current = null; };
  }, [dark, gl, option]);

  return <div ref={el} role="img" aria-label={label} style={{ width: '100%', height }} />;
}
