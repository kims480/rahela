'use client';
import { useEffect, useRef, useState } from 'react';
import type { Guide, Txt } from '../lib/guides';
import { useLang } from '../lib/i18n';
import { Icon } from './Shell';

type Frame = { box: number[] | null; after: boolean; kind: 'click' | 'type' | 'pick' | 'upload' | 'point'; phone?: boolean };
const cache: Record<string, Promise<Record<string, Frame[]>>> = {};
const frames = (lang: string) => (cache[lang] ??= fetch(`/guide/${lang}/frames.json`).then((r) => (r.ok ? r.json() : {})).catch(() => ({})));

/** Timeline of one step, in ms: pointer travels, acts, the result fades in, then a pause. */
const MOVE = 900, ACT = 1050, SHOW = 1500, STEP = 3800;

export const tx = (v: Txt, lang: string) => (lang === 'ar' ? v.ar : lang === 'ur' ? v.ur ?? v.en : v.en);

/**
 * Animated walkthrough: real screenshots of the product, a pointer that moves to each target,
 * clicks or types, and the next screen fading in. Captions follow the steps; any step can be picked.
 */
export default function GuidePlayer({ g }: { g: Guide }) {
  const { lang, t } = useLang();
  // Each language has its own recordings of the real screens. Urdu driver-app clips fall back to the Arabic recording.
  const [all, setAll] = useState<Record<string, Frame[]> | null>(null);
  const [fallback, setFallback] = useState<Record<string, Frame[]> | null>(null);
  const [i, setI] = useState(0);
  const [phase, setPhase] = useState(0); // 0 start, 1 moved, 2 acting, 3 result
  const [playing, setPlaying] = useState(true);
  const [reduced, setReduced] = useState(false);
  const timers = useRef<number[]>([]);

  useEffect(() => { setReduced(matchMedia('(prefers-reduced-motion: reduce)').matches); }, []);
  useEffect(() => { setAll(null); frames(lang).then(setAll); if (lang === 'ur') frames('ar').then(setFallback); }, [lang]);
  useEffect(() => { setI(0); setPlaying(true); }, [g.id]);

  const own = all?.[g.id];
  const shotLang = own || lang !== 'ur' ? lang : 'ar';
  const fr = own ?? (lang === 'ur' ? fallback?.[g.id] : undefined) ?? [];
  const n = g.steps.length;
  const f = fr[i];
  const phone = g.device === 'phone';

  useEffect(() => {
    timers.current.forEach(clearTimeout); timers.current = [];
    if (!fr.length) return;
    if (reduced || !playing) { setPhase(reduced ? 1 : 3); return; }
    setPhase(0);
    const at = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, ms));
    at(60, () => setPhase(1)); at(MOVE + 60, () => setPhase(2)); at(ACT + 300, () => setPhase(3));
    at(STEP + (f?.after ? 0 : -900), () => setI((x) => (x + 1) % n));
    return () => timers.current.forEach(clearTimeout);
  }, [i, playing, reduced, fr.length, n, f?.after]);

  const src = (s: string) => `/guide/${shotLang}/${g.id}-${i + 1}${s}.webp`;
  const prev = fr[(i - 1 + n) % n]?.box;
  const box = f?.box;
  const c = (b?: number[] | null) => (b ? [b[0] + b[2] / 2, b[1] + b[3] / 2] : [0.5, 0.55]);
  const [px, py] = phase === 0 ? c(i === 0 ? null : prev) : c(box);
  const showAfter = f?.after && phase === 3;
  const zoom = box && !phone && phase >= 1 && !reduced ? 1.06 : 1;

  return (
    <div className={`gp ${phone ? 'gp-phone' : ''}`}>
      <div className="gp-stage">
        <div className={phone ? 'gp-device' : 'gp-browser'}>
          {!phone && <div className="gp-bar" aria-hidden="true"><i /><i /><i /><span>rahela.dandywaves.com</span></div>}
          <div className="gp-view" role="img" aria-label={tx(g.steps[i], lang)}>
            {!all ? <div className="gp-loading">{t('Loading…')}</div> : !fr.length ? <div className="gp-loading">{t('Preview coming soon')}</div> : (
              <div className="gp-zoom" style={{ transform: `scale(${zoom})`, transformOrigin: `${c(box)[0] * 100}% ${c(box)[1] * 100}%` }}>
                <img key={src('a')} src={src('a')} alt="" className="gp-img" draggable={false} />
                {f?.after && <img key={src('b')} src={src('b')} alt="" draggable={false}
                  className={`gp-img gp-after ${showAfter ? 'on' : ''} ${f.kind === 'type' ? 'wipe' : ''}`}
                  style={f.kind === 'type' && box ? { ['--wx' as any]: `${box[0] * 100}%`, ['--ww' as any]: `${box[2] * 100}%` } : undefined} />}
                {box && phase >= 1 && !(showAfter && f.kind === 'click') && <span className={`gp-ring ${phase >= 2 ? 'hit' : ''}`} style={{ left: `${box[0] * 100}%`, top: `${box[1] * 100}%`, width: `${box[2] * 100}%`, height: `${box[3] * 100}%` }} />}
                {!reduced && box && (
                  <span className={`gp-cursor ${phase === 2 && (f.kind === 'click' || f.kind === 'pick' || f.kind === 'upload') ? 'press' : ''} ${phone ? 'touch' : ''}`}
                    style={{ left: `${px * 100}%`, top: `${py * 100}%` }} aria-hidden="true">
                    {phone ? <i className="gp-touch" /> : <svg viewBox="0 0 24 24" width="26" height="26"><path d="M4 2l15 9.5-6.6 1.3 4 7.6-2.8 1.5-4-7.7L4 18.6z" fill="#111" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" /></svg>}
                    <i className="gp-ripple" />
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
        <div className="gp-ctrl">
          <button className="iconbtn" onClick={() => { setPlaying(false); setI((i - 1 + n) % n); }} aria-label={t('Previous step')}><Icon n="skip_previous" className="flip" /></button>
          <button className="iconbtn" onClick={() => setPlaying(!playing)} aria-label={t(playing ? 'Pause' : 'Play')}><Icon n={playing ? 'pause' : 'play_arrow'} /></button>
          <button className="iconbtn" onClick={() => { setPlaying(false); setI((i + 1) % n); }} aria-label={t('Next step')}><Icon n="skip_next" className="flip" /></button>
          <div className="gp-dots">{g.steps.map((_, k) => <button key={k} className={k === i ? 'on' : ''} onClick={() => { setPlaying(false); setI(k); }} aria-label={t('Step {n}', { n: k + 1 })} />)}</div>
          <span className="sub">{t('Step {n} of {m}', { n: i + 1, m: n })}</span>
        </div>
      </div>
      <ol className="gp-steps">
        {g.steps.map((s, k) => (
          <li key={k} className={k === i ? 'on' : k < i ? 'done' : ''}>
            <button onClick={() => { setPlaying(false); setI(k); }}><b>{k + 1}</b><span>{tx(s, lang)}</span></button>
            {k === i && playing && !reduced && <i className="gp-prog" style={{ animationDuration: `${STEP + (f?.after ? 0 : -900)}ms` }} />}
          </li>
        ))}
      </ol>
    </div>
  );
}
