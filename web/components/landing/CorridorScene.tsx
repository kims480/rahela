'use client';
import { useEffect, useRef, useState } from 'react';

/**
 * Hero 3D scene: a low-poly northern Oman with the Gulf of Oman coast, the Hajar
 * mountains, the four corridor cities and trucks running the real top lanes
 * (Barka→Sohar, Sohar→Muscat, Barka→Nizwa, Muscat→Barka). Built procedurally with
 * three.js (no model downloads). Pauses off-screen; a single still frame when the
 * visitor prefers reduced motion; falls back to nothing if WebGL is unavailable.
 */

// Rough lon/lat → scene units. x east, z south.
const P = (lon: number, lat: number): [number, number] => [(lon - 57.4) * 22, -(lat - 23.55) * 22];
export const CITIES: { name: string; ar: string; at: [number, number]; hub?: boolean }[] = [
  { name: 'Muscat', ar: 'مسقط', at: P(58.4, 23.58), hub: true },
  { name: 'Barka', ar: 'بركاء', at: P(57.88, 23.68), hub: true },
  { name: 'Sohar', ar: 'صحار', at: P(56.74, 24.34), hub: true },
  { name: 'Nizwa', ar: 'نزوى', at: P(57.53, 22.93) },
];
const LANES: [number, number, string, number][] = [
  // from, to, truck colour, trucks on the lane
  [1, 2, '#1f8a55', 3], [2, 0, '#c77a1e', 2], [1, 3, '#2f6fb0', 1], [0, 1, '#1f8a55', 1],
];

// Coast runs from Sohar to Muscat; the sea is north (smaller z).
const coastZ = (x: number) => { const [sx, sz] = CITIES[2].at, [mx, mz] = CITIES[0].at; return sz + ((x - sx) * (mz - sz)) / (mx - sx) - 1.2; };
function hash(x: number, z: number) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
function noise(x: number, z: number) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function height(x: number, z: number) {
  const inland = z - coastZ(x);
  if (inland < 0) return -0.6 + inland * 0.05;
  const ridge = Math.exp(-((inland - 9) ** 2) / 12) * (2.2 + 1.6 * noise(x * 0.18, z * 0.18));
  const hills = noise(x * 0.25, z * 0.25) * 0.7 + noise(x * 0.6, z * 0.6) * 0.25;
  return Math.min(inland * 0.25, 0.25) + ridge + hills * Math.min(1, inland / 4);
}

export default function CorridorScene({ lang = 'en' }: { lang?: string }) {
  const host = useRef<HTMLDivElement>(null);
  const labels = useRef<(HTMLSpanElement | null)[]>([]);
  const [ok, setOk] = useState(true);

  useEffect(() => {
    let stop = () => {};
    let cancelled = false;
    (async () => {
      const THREE = await import('three');
      const el = host.current;
      if (cancelled || !el) return;
      let renderer: InstanceType<typeof THREE.WebGLRenderer>;
      try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }); }
      catch { setOk(false); return; }
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const rtl = lang === 'ar';
      const small = el.clientWidth < 700;
      renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.5 : 2));
      renderer.shadowMap.enabled = !small;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      el.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      scene.fog = new THREE.Fog(0x0e3f28, 90, 170);
      const camera = new THREE.PerspectiveCamera(small ? 46 : 34, 1, 0.1, 320);

      // Light: warm low sun + sky fill.
      scene.add(new THREE.HemisphereLight(0xdff5e8, 0x3a2a16, 0.9));
      const sun = new THREE.DirectionalLight(0xffe2b0, 2.4);
      sun.position.set(-18, 26, 14);
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 30, bottom: -30, near: 1, far: 90 });
      scene.add(sun);

      // Terrain: flat-shaded low-poly, sand to rock by height.
      const W = 160, D = 120, SX = small ? 90 : 150, SZ = small ? 70 : 112;
      const geo = new THREE.PlaneGeometry(W, D, SX, SZ).toNonIndexed();
      geo.rotateX(-Math.PI / 2);
      const pos = geo.attributes.position as InstanceType<typeof THREE.BufferAttribute>;
      const colors: number[] = [];
      const sand = new THREE.Color('#e3c08a'), dune = new THREE.Color('#d7a865'), rock = new THREE.Color('#9c6b43'), peak = new THREE.Color('#6f4a2e'), shore = new THREE.Color('#f1dcb0');
      const tmp = new THREE.Color();
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), z = pos.getZ(i) - 6, h = height(x, z);
        pos.setY(i, h); pos.setZ(i, z);
      }
      for (let i = 0; i < pos.count; i += 3) {
        const h = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
        if (h < 0.05) tmp.copy(shore);
        else if (h < 0.9) tmp.copy(sand).lerp(dune, h / 0.9);
        else if (h < 2.6) tmp.copy(dune).lerp(rock, (h - 0.9) / 1.7);
        else tmp.copy(rock).lerp(peak, Math.min(1, (h - 2.6) / 2));
        tmp.offsetHSL(0, 0, (hash(i, 7) - 0.5) * 0.04);
        for (let k = 0; k < 3; k++) colors.push(tmp.r, tmp.g, tmp.b);
      }
      geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geo.computeVertexNormals();
      const land = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 }));
      land.receiveShadow = true;
      scene.add(land);

      // Sea: Gulf of Oman with gentle shimmer.
      const seaGeo = new THREE.PlaneGeometry(W, D, 60, 44); seaGeo.rotateX(-Math.PI / 2);
      const seaMat = new THREE.MeshStandardMaterial({ color: 0x1b7f8f, roughness: 0.25, metalness: 0.1, transparent: true, opacity: 0.88, flatShading: true });
      const sea = new THREE.Mesh(seaGeo, seaMat); sea.position.set(0, -0.15, -6); scene.add(sea);
      const seaPos = seaGeo.attributes.position as InstanceType<typeof THREE.BufferAttribute>;
      const seaBase = Float32Array.from(seaPos.array as Float32Array);

      // Routes: road ribbons following the terrain + glowing pulses.
      const cityV = CITIES.map(({ at: [x, z] }) => new THREE.Vector3(x, height(x, z) + 0.12, z));
      const curves = LANES.map(([a, b]) => {
        const s = cityV[a], e = cityV[b], pts: InstanceType<typeof THREE.Vector3>[] = [];
        const n = 24, bend = new THREE.Vector3(-(e.z - s.z), 0, e.x - s.x).normalize().multiplyScalar(a === 1 && b === 3 ? 2.5 : 1.2);
        for (let i = 0; i <= n; i++) {
          const t = i / n, p = s.clone().lerp(e, t).add(bend.clone().multiplyScalar(Math.sin(Math.PI * t)));
          p.y = Math.max(height(p.x, p.z), 0) + 0.14; pts.push(p);
        }
        return new THREE.CatmullRomCurve3(pts);
      });
      const roadMat = new THREE.MeshStandardMaterial({ color: 0x2b2f2c, roughness: 0.8 });
      const glowMat = new THREE.MeshBasicMaterial({ color: 0xaef2c5, transparent: true, opacity: 0.85 });
      curves.forEach((c) => {
        const road = new THREE.Mesh(new THREE.TubeGeometry(c, 120, 0.16, 5, false), roadMat); road.scale.y = 0.35; road.position.y = 0.05; road.receiveShadow = true; scene.add(road);
        scene.add(new THREE.Mesh(new THREE.TubeGeometry(c, 120, 0.045, 6, false), glowMat));
      });
      const pulses = curves.flatMap((c, ci) => [0, 0.5].map((o) => {
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 12), new THREE.MeshBasicMaterial({ color: 0xffffff }));
        scene.add(m); return { m, c, o: o + ci * 0.13 };
      }));

      // Cities: hex podium + towers + pulsing ring.
      const rings: InstanceType<typeof THREE.Mesh>[] = [];
      CITIES.forEach((city, i) => {
        const g = new THREE.Group(), v = cityV[i];
        g.position.copy(v);
        const pod = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.4, 0.35, 6), new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.6 }));
        pod.castShadow = pod.receiveShadow = true; g.add(pod);
        const towers = city.hub ? 5 : 3;
        for (let k = 0; k < towers; k++) {
          const h = 0.6 + hash(i, k) * (city.name === 'Muscat' ? 2.2 : 1.3);
          const tw = new THREE.Mesh(new THREE.BoxGeometry(0.42, h, 0.42), new THREE.MeshStandardMaterial({ color: k % 2 ? 0xffffff : 0xe8f3ec, roughness: 0.5 }));
          const a = (k / towers) * Math.PI * 2 + i;
          tw.position.set(Math.cos(a) * 0.62, 0.18 + h / 2, Math.sin(a) * 0.62); tw.castShadow = true; g.add(tw);
        }
        const ring = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.7, 48), new THREE.MeshBasicMaterial({ color: 0xaef2c5, transparent: true, opacity: 0.6, side: THREE.DoubleSide }));
        ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; g.add(ring); rings.push(ring);
        g.scale.setScalar(1.3);
        scene.add(g);
      });

      // Trucks: cab + box/flatbed + wheels, in fleet colours.
      const wheelGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.12, 10); wheelGeo.rotateX(Math.PI / 2);
      const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1b1b1b, roughness: 0.9 });
      const glass = new THREE.MeshStandardMaterial({ color: 0x9fd3ff, roughness: 0.1, metalness: 0.4 });
      const makeTruck = (color: string, carCarrier: boolean) => {
        const t = new THREE.Group(), body = new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.15 });
        const cab = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.5, 0.56), body); cab.position.set(0.72, 0.38, 0); cab.castShadow = true; t.add(cab);
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.5), glass); win.position.set(1.0, 0.48, 0); t.add(win);
        if (carCarrier) {
          const deck = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 0.58), new THREE.MeshStandardMaterial({ color: 0x3a3f3c })); deck.position.set(-0.35, 0.3, 0); t.add(deck);
          const deck2 = deck.clone(); deck2.position.y = 0.66; t.add(deck2);
          [-0.75, 0.05].forEach((x, i) => { [0.36, 0.72].forEach((y) => {
            const car = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.2, 0.4), new THREE.MeshStandardMaterial({ color: [0xe9e9e9, 0xc0392b, 0x2c3e50, 0xf1c40f][(i * 2 + (y > 0.5 ? 1 : 0)) % 4], roughness: 0.3, metalness: 0.5 }));
            car.position.set(x, y + 0.12, 0); car.castShadow = true; t.add(car); }); });
        } else {
          const box = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.62, 0.6), new THREE.MeshStandardMaterial({ color: 0xf7f7f2, roughness: 0.5 }));
          box.position.set(-0.32, 0.47, 0); box.castShadow = true; t.add(box);
          const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.41, 0.1, 0.61), body); stripe.position.set(-0.32, 0.3, 0); t.add(stripe);
        }
        [[0.75, 0.3], [-0.2, 0.3], [-0.75, 0.3]].forEach(([x]) => [-0.29, 0.29].forEach((z) => { const w = new THREE.Mesh(wheelGeo, wheelMat); w.position.set(x, 0.15, z); t.add(w); }));
        t.scale.setScalar(0.85);
        scene.add(t); return t;
      };
      const trucks = LANES.flatMap(([, , color, n], li) => Array.from({ length: n }, (_, k) => ({
        g: makeTruck(color, color === '#c77a1e'), c: curves[li], o: k / n + li * 0.21, speed: 0.022 + hash(li, k) * 0.01, back: k % 2 === 1,
      })));

      // Camera framing + pointer parallax.
      // Face the coast head-on: look from inland toward the sea, so Sohar sits left and Muscat right.
      const [sx0, sz0] = CITIES[2].at, [mx0, mz0] = CITIES[0].at;
      const along = new THREE.Vector3(mx0 - sx0, 0, mz0 - sz0).normalize();
      const face = Math.atan2(-along.z, along.x); // camera azimuth looking along the inland normal
      const center = new THREE.Vector3(2, 0, -3);
      const seaward = new THREE.Vector3(along.z, 0, -along.x);
      const target = center.clone().addScaledVector(along, small ? 0 : rtl ? 19 : -21).addScaledVector(seaward, small ? 4 : 10);
      let px = 0, py = 0;
      const onMove = (e: PointerEvent) => { const r = el.getBoundingClientRect(); px = ((e.clientX - r.left) / r.width - 0.5); py = ((e.clientY - r.top) / r.height - 0.5); };
      window.addEventListener('pointermove', onMove, { passive: true });

      const resize = () => {
        const w = el.clientWidth, h = el.clientHeight;
        renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
      };
      resize();
      const ro = new ResizeObserver(resize); ro.observe(el);

      const up = new THREE.Vector3(), tan = new THREE.Vector3(), v3 = new THREE.Vector3();
      let visible = true, raf = 0, last = performance.now(), time = 0;
      const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !raf) raf = requestAnimationFrame(frame); }, { threshold: 0 });
      io.observe(el);

      function frame(now: number) {
        raf = 0;
        const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now; time += dt;
        // Gentle sway rather than a full orbit, so the corridor stays framed.
        // Scrolling past the hero flies the camera down into the corridor and swings it along the coast.
        const sp = Math.min(1, Math.max(0, window.scrollY / Math.max(1, el!.clientHeight)));
        const ease = sp * sp * (3 - 2 * sp);
        const orbit = face + Math.sin(time * 0.06) * 0.14 + px * 0.12 + ease * (rtl ? -0.55 : 0.55);
        const r = (small ? 40 : 58) * (1 - ease * 0.38);
        camera.position.set(target.x + Math.sin(orbit) * r, ((small ? 52 : 76) - py * 5) * (1 - ease * 0.55), target.z + Math.cos(orbit) * r);
        camera.lookAt(target);

        for (let i = 0; i < seaPos.count; i++) {
          const x = seaBase[i * 3], z = seaBase[i * 3 + 2];
          seaPos.setY(i, Math.sin(x * 0.5 + time * 1.2) * 0.06 + Math.cos(z * 0.6 + time) * 0.05);
        }
        seaPos.needsUpdate = true;

        for (const t of trucks) {
          let u = (t.o + time * t.speed) % 1; if (t.back) u = 1 - u;
          t.c.getPointAt(u, v3); t.c.getTangentAt(u, tan); if (t.back) tan.negate();
          t.g.position.copy(v3).add(up.set(-tan.z, 0, tan.x).normalize().multiplyScalar(t.back ? -0.22 : 0.22));
          t.g.rotation.y = Math.atan2(-tan.z, tan.x);
          t.g.rotation.z = Math.asin(Math.max(-0.5, Math.min(0.5, tan.y)));
        }
        for (const p of pulses) { p.c.getPointAt((p.o + time * 0.06) % 1, p.m.position); p.m.position.y += 0.08; }
        rings.forEach((ring, i) => { const s = 1 + ((time * 0.6 + i * 0.3) % 1) * 0.9; ring.scale.setScalar(s); (ring.material as any).opacity = 0.65 * (1 - (s - 1) / 0.9); });

        renderer.render(scene, camera);
        // City labels follow their 3D position.
        CITIES.forEach((_, i) => {
          const lab = labels.current[i]; if (!lab) return;
          v3.copy(cityV[i]); v3.y += CITIES[i].name === 'Muscat' ? 3.2 : 2.4; v3.project(camera);
          lab.style.transform = `translate(-50%, -100%) translate(${(v3.x * 0.5 + 0.5) * el!.clientWidth}px, ${(-v3.y * 0.5 + 0.5) * el!.clientHeight}px)`;
          lab.style.opacity = v3.z < 1 ? '1' : '0';
        });
        if (visible && !reduce && !document.hidden) raf = requestAnimationFrame(frame);
      }
      if (reduce) { time = 18; frame(performance.now()); } else raf = requestAnimationFrame(frame);
      const onVis = () => { if (!document.hidden && visible && !raf && !reduce) { last = performance.now(); raf = requestAnimationFrame(frame); } };
      document.addEventListener('visibilitychange', onVis);
      el.dataset.ready = '1';

      stop = () => {
        cancelAnimationFrame(raf); ro.disconnect(); io.disconnect();
        window.removeEventListener('pointermove', onMove); document.removeEventListener('visibilitychange', onVis);
        scene.traverse((o: any) => { o.geometry?.dispose?.(); (Array.isArray(o.material) ? o.material : [o.material]).forEach((m: any) => m?.dispose?.()); });
        renderer.dispose(); renderer.domElement.remove();
      };
    })();
    return () => { cancelled = true; stop(); };
  }, [lang]);

  if (!ok) return null;
  return (
    <div ref={host} className="corridor" aria-hidden="true">
      {CITIES.map((c, i) => (
        <span key={c.name} ref={(e) => { labels.current[i] = e; }} className={`city-tag ${c.hub ? 'hub' : ''}`}>
          <i />{lang === 'ar' ? c.ar : c.name}
        </span>
      ))}
    </div>
  );
}
