'use client';
import { useEffect, useRef, useState } from 'react';
import { useLang } from '../../lib/i18n';
import DATA from './oman-map.json';

/**
 * Scroll-driven 3D map of Oman's 11 governorates with a beacon on every wilayat.
 * Boundaries: Natural Earth admin-1 (public domain), simplified. Wilayat points are town centres.
 * The section is tall; the map stays pinned while scrolling plays three acts:
 * 1) governorates rise from a flat map, 2) the camera tilts and wilayat beacons light up,
 * 3) the camera visits each governorate in turn. Hover or tap a governorate for its wilayat.
 */

type Gov = { id: string; en: string; ar: string; c: [number, number]; rings: [number, number][][]; wilayat: { en: string; ar: string; p: [number, number] }[] };
const GOVS = DATA as unknown as Gov[];
const S = 6; // degrees → scene units

/** How each governorate is served; mirrors the coverage tiers on the page. */
export const TIER: Record<string, 'daily' | 'scheduled' | 'planned'> = {
  muscat: 'daily', 'batinah-south': 'daily', 'batinah-north': 'daily',
  dakhiliyah: 'scheduled', dhahirah: 'scheduled', buraimi: 'scheduled', 'sharqiyah-north': 'scheduled', 'sharqiyah-south': 'scheduled',
  musandam: 'planned', wusta: 'planned', dhofar: 'planned',
};
const TIER_TEXT = { daily: 'Daily service, trucks on standby', scheduled: 'Scheduled runs most days', planned: 'Pre-planned with local partners' };

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (v: number) => { const x = clamp(v); return x * x * (3 - 2 * x); };

export default function OmanMap() {
  const { t, lang } = useLang();
  const section = useRef<HTMLElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const tags = useRef<(HTMLSpanElement | null)[]>([]);
  const tip = useRef<HTMLDivElement>(null);
  const [focus, setFocus] = useState(-1); // governorate the scroll story is on
  const [act, setAct] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [ok, setOk] = useState(true);
  const pickedRef = useRef<number | null>(null);
  pickedRef.current = picked;

  useEffect(() => {
    let stop = () => {};
    let cancelled = false;
    (async () => {
      const THREE = await import('three');
      const el = host.current, sec = section.current;
      if (cancelled || !el || !sec) return;
      let renderer: InstanceType<typeof THREE.WebGLRenderer>;
      try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch { setOk(false); return; }
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const small = el.clientWidth < 700;
      renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.5 : 2));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      el.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(small ? 42 : 32, 1, 0.1, 400);
      scene.add(new THREE.HemisphereLight(0xeaf7ef, 0x20301f, 1.1));
      const sun = new THREE.DirectionalLight(0xffe7c2, 2.2); sun.position.set(-30, 60, 25); scene.add(sun);

      // Bounds and centre of the country.
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      GOVS.forEach((g) => g.rings.forEach((r) => r.forEach(([x, z]) => { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z); })));
      const cx = ((minX + maxX) / 2) * S, cz = ((minZ + maxZ) / 2) * S;
      const span = Math.max(maxX - minX, maxZ - minZ) * S;


      const shades = [0x1f7a4d, 0x2a8a57, 0x238050, 0x2f9460, 0x1b6f45, 0x176b43, 0x2b8c5a, 0x34a067, 0x227e4e, 0x2a9159, 0x1d7448];
      const amber = new THREE.Color(0xe9a54f);
      const meshes: InstanceType<typeof THREE.Mesh>[] = [];
      const groups: InstanceType<typeof THREE.Group>[] = [];
      GOVS.forEach((g, i) => {
        const grp = new THREE.Group();
        const mat = new THREE.MeshStandardMaterial({ color: shades[i % shades.length], roughness: 0.75, metalness: 0.05 });
        g.rings.forEach((ring) => {
          const shape = new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x * S, -z * S)));
          const geo = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false });
          const m = new THREE.Mesh(geo, mat); m.rotation.x = -Math.PI / 2; m.userData.i = i;
          const edge = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25), new THREE.LineBasicMaterial({ color: 0xe8f6ee, transparent: true, opacity: 0.85 }));
          m.add(edge);
          grp.add(m); meshes.push(m);
        });
        scene.add(grp); groups.push(grp);
      });

      // Wilayat beacons: a dot and a pulsing ring.
      const dotGeo = new THREE.SphereGeometry(0.32, 14, 10), ringGeo = new THREE.RingGeometry(0.45, 0.62, 28);
      const dotMat = new THREE.MeshBasicMaterial({ color: 0xffd08a });
      const beacons: { dot: any; ring: any; gov: number; k: number }[] = [];
      let k = 0;
      GOVS.forEach((g, gi) => g.wilayat.forEach((w) => {
        const dot = new THREE.Mesh(dotGeo, dotMat); const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffc56b, transparent: true, side: THREE.DoubleSide }));
        ring.rotation.x = -Math.PI / 2;
        dot.position.set(w.p[0] * S, 0, w.p[1] * S); ring.position.copy(dot.position);
        scene.add(dot, ring); beacons.push({ dot, ring, gov: gi, k: k++ });
      }));

      const resize = () => { const w = el.clientWidth, h = el.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
      resize();
      const ro = new ResizeObserver(resize); ro.observe(el);

      // Hover / tap picking.
      const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
      let hover = -1;
      const pick = (e: PointerEvent) => {
        const r = el.getBoundingClientRect();
        ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
        ray.setFromCamera(ndc, camera);
        const hit = ray.intersectObjects(meshes, false)[0];
        return hit ? (hit.object.userData.i as number) : -1;
      };
      const onMove = (e: PointerEvent) => { hover = pick(e); el.style.cursor = hover >= 0 ? 'pointer' : ''; if (reduce) draw(); };
      const onClick = (e: PointerEvent) => { const i = pick(e); setPicked(i >= 0 ? i : null); };
      el.addEventListener('pointermove', onMove); el.addEventListener('pointerleave', () => { hover = -1; });
      el.addEventListener('click', onClick as any);

      const target = new THREE.Vector3(cx, 0, cz), want = new THREE.Vector3(), v3 = new THREE.Vector3();
      const dist = span * (small ? 2.3 : 1.7);
      let raf = 0, visible = false, time = 0, last = performance.now(), lastFocus = -2, lastAct = -1;
      const progress = () => { const r = sec.getBoundingClientRect(); return clamp(-r.top / Math.max(1, r.height - innerHeight)); };

      function draw() {
        const p = progress();
        const rise = smooth(p / 0.28), tilt = smooth((p - 0.18) / 0.3), lights = smooth((p - 0.3) / 0.25), tour = clamp((p - 0.55) / 0.42);
        const f = p < 0.55 ? -1 : Math.min(GOVS.length - 1, Math.floor(tour * GOVS.length));
        const a = pickedRef.current ?? (hover >= 0 ? hover : f);
        const nowAct = p < 0.18 ? 0 : p < 0.55 ? 1 : 2;
        if (f !== lastFocus) { lastFocus = f; setFocus(f); }
        if (nowAct !== lastAct) { lastAct = nowAct; setAct(nowAct); }

        groups.forEach((g, i) => {
          const stagger = smooth(rise * 1.6 - i * 0.055);
          const h = 0.15 + stagger * (2.2 + (i % 3) * 0.5) + (i === a ? 1.6 : 0);
          g.children.forEach((m: any) => {
            m.scale.z += (h - m.scale.z) * 0.18;
            const mat = m.material; const base = new THREE.Color(shades[i % shades.length]);
            mat.color.lerp(i === a ? amber : base, 0.2);
          });
        });
        // Focus camera on the active governorate during the tour.
        if (a >= 0) want.set(GOVS[a].c[0] * S, 0, GOVS[a].c[1] * S); else want.set(cx, 0, cz);
        target.lerp(want, 0.08);
        const zoom = a >= 0 ? 0.6 : 1;
        const az = -0.15 + tilt * 0.4 + Math.sin(time * 0.1) * 0.05 * tilt;
        const elev = 1.45 - tilt * 0.62; // radians from horizon: top-down → tilted
        const d = dist * zoom;
        camera.position.set(target.x + Math.sin(az) * Math.cos(elev) * d, Math.sin(elev) * d, target.z + Math.cos(az) * Math.cos(elev) * d);
        camera.lookAt(target);

        beacons.forEach((b) => {
          const on = smooth(lights * 1.5 - (b.k / beacons.length) * 0.5);
          const top = groups[b.gov].children[0] as any;
          const y = (top?.scale.z ?? 1) + 0.35;
          b.dot.position.y = y; b.ring.position.y = y - 0.25;
          b.dot.scale.setScalar(on * (b.gov === a ? 1.25 : 1));
          const s = 1 + ((time * 0.7 + b.k * 0.137) % 1) * 1.6;
          b.ring.scale.setScalar(on * s); b.ring.material.opacity = on * 0.8 * (1 - (s - 1) / 1.6);
        });

        renderer.render(scene, camera);
        GOVS.forEach((g, i) => {
          const tag = tags.current[i]; if (!tag) return;
          const top = groups[i].children[0] as any;
          v3.set(g.c[0] * S, (top?.scale.z ?? 1) + 1.2, g.c[1] * S).project(camera);
          const show = tilt > 0.4 && i === a;
          tag.style.transform = `translate(-50%, -100%) translate(${(v3.x * 0.5 + 0.5) * el!.clientWidth}px, ${(-v3.y * 0.5 + 0.5) * el!.clientHeight}px)`;
          tag.style.opacity = show && v3.z < 1 ? (i === a ? '1' : '0.78') : '0';
          tag.classList.toggle('on', i === a);
        });
        if (tip.current) tip.current.style.opacity = '1';
      }
      function frame(now: number) {
        raf = 0;
        time += Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now;
        draw();
        if (visible && !document.hidden) raf = requestAnimationFrame(frame);
      }
      const io = new IntersectionObserver(([e]) => {
        visible = e.isIntersecting;
        if (visible && !raf) { last = performance.now(); if (reduce) draw(); else raf = requestAnimationFrame(frame); }
      }, { threshold: 0 });
      io.observe(el);
      const onScroll = () => { if (reduce && visible) draw(); };
      addEventListener('scroll', onScroll, { passive: true });
      el.dataset.ready = '1';

      stop = () => {
        cancelAnimationFrame(raf); io.disconnect(); ro.disconnect();
        removeEventListener('scroll', onScroll);
        el.removeEventListener('pointermove', onMove); el.removeEventListener('click', onClick as any);
        scene.traverse((o: any) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
        renderer.dispose(); renderer.domElement.remove();
      };
    })();
    return () => { cancelled = true; stop(); };
  }, []);

  const shown = picked ?? (act === 2 ? focus : -1);
  const g = shown >= 0 ? GOVS[shown] : null;
  const name = (x: { en: string; ar: string }) => (lang === 'ar' ? x.ar : x.en);
  const steps = [
    ['11 governorates. One team on call.', 'From the fjords of Musandam to the coast of Dhofar, every request reaches the same dispatch desk, day or night.'],
    ['Help is never far away', 'Each light is a wilayat. Verified trucks work across them, so one can reach you quickly, and a backup is close if plans change.'],
  ];
  return (
    <section ref={section} className="oman" id="coverage" aria-labelledby="oman-h">
      <div className="oman-sticky">
        <div className="oman-copy">
          <span className="eyebrow dark">{t('Anytime, anywhere in Oman')}</span>
          {g ? (
            <div className="oman-step" key={g.id}>
              <h2 id="oman-h">{name(g)}</h2>
              <p className="lead"><b>{t('{n} wilayat', { n: g.wilayat.length })}</b> · {t(TIER_TEXT[TIER[g.id]])}</p>
              <ul className="wil-list">{g.wilayat.map((w) => <li key={w.en}>{name(w)}</li>)}</ul>
              {picked != null && <button className="link" onClick={() => setPicked(null)}>{t('Back to the tour')}</button>}
            </div>
          ) : (
            <div className="oman-step" key={act}>
              <h2 id="oman-h">{t(steps[Math.min(act, 1)][0])}</h2>
              <p className="lead">{t(steps[Math.min(act, 1)][1])}</p>
            </div>
          )}
          <ol className="oman-dots" aria-label={t('Governorates')}>
            {GOVS.map((x, i) => (
              <li key={x.id}><button className={i === shown ? 'on' : ''} onClick={() => setPicked(i === picked ? null : i)} aria-pressed={i === picked}>{name(x)}</button></li>
            ))}
          </ol>
          <span className="sub oman-hint">{t('Scroll to explore · tap a governorate')}</span>
        </div>
        <div ref={host} className="oman-stage" role="img" aria-label={t('3D map of Oman’s 11 governorates with a light on every wilayat')}>
          {!ok && <OmanSvg names={GOVS.map(name)} />}
          {GOVS.map((x, i) => <span key={x.id} ref={(e) => { tags.current[i] = e; }} className="gov-tag">{name(x)}</span>)}
          <div ref={tip} className="oman-legend"><span className="lg-dot" />{t('Wilayat')}<span className="lg-sw" />{t('Governorate')}</div>
        </div>
      </div>
    </section>
  );
}

/** Flat fallback when WebGL is unavailable. */
function OmanSvg({ names }: { names: string[] }) {
  const all = GOVS.flatMap((g) => g.rings.flat());
  const xs = all.map((p) => p[0]), zs = all.map((p) => p[1]);
  const x0 = Math.min(...xs), z0 = Math.min(...zs), w = Math.max(...xs) - x0, h = Math.max(...zs) - z0;
  return (
    <svg viewBox={`${x0 - 0.2} ${z0 - 0.2} ${w + 0.4} ${h + 0.4}`} className="oman-svg">
      {GOVS.map((g, i) => <g key={g.id}><title>{names[i]}</title>{g.rings.map((r, j) => <path key={j} d={`M${r.map((p) => p.join(',')).join('L')}Z`} />)}</g>)}
      {GOVS.flatMap((g) => g.wilayat.map((wl) => <circle key={wl.en} cx={wl.p[0]} cy={wl.p[1]} r={0.06} />))}
    </svg>
  );
}
