'use client';
import { useEffect, useRef, useState } from 'react';

/** Three truck types on a slowly turning platform. Starts only when scrolled into view. */
export default function FleetScene({ active, onPick }: { active: number; onPick: (i: number) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const activeRef = useRef(active);
  const [ok, setOk] = useState(true);
  activeRef.current = active;

  useEffect(() => {
    let stop = () => {};
    let cancelled = false;
    const el = host.current!;
    const start = async () => {
      const THREE = await import('three');
      if (cancelled) return;
      let renderer: InstanceType<typeof THREE.WebGLRenderer>;
      try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch { setOk(false); return; }
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
      renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping;
      el.appendChild(renderer.domElement);
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
      scene.add(new THREE.HemisphereLight(0xffffff, 0x445544, 1.1));
      const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(-6, 10, 8); key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
      Object.assign(key.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 }); scene.add(key);

      const deck = new THREE.Group(); scene.add(deck);
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 6.4, 0.3, 64), new THREE.MeshStandardMaterial({ color: 0x176b43, roughness: 0.6 }));
      plate.position.y = -0.15; plate.receiveShadow = true; deck.add(plate);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(6.3, 0.06, 8, 96), new THREE.MeshBasicMaterial({ color: 0xaef2c5 })); rim.rotation.x = Math.PI / 2; deck.add(rim);

      const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.26, 16); wheelGeo.rotateX(Math.PI / 2);
      const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1c1c1c, roughness: 0.9 });
      const hub = new THREE.MeshStandardMaterial({ color: 0xbfc5c1, metalness: 0.8, roughness: 0.3 });
      const glass = new THREE.MeshStandardMaterial({ color: 0x9fd3ff, roughness: 0.05, metalness: 0.5 });
      const box = (w: number, h: number, d: number, m: any, x: number, y: number, z = 0, g?: any) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; g?.add(o); return o; };
      const wheels = (g: any, xs: number[], half: number) => xs.forEach((x) => [-half, half].forEach((z) => {
        const w = new THREE.Mesh(wheelGeo, wheelMat); w.position.set(x, 0.32, z); w.castShadow = true; g.add(w);
        const h = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.28, 10).rotateX(Math.PI / 2), hub); h.position.copy(w.position); g.add(h);
      }));
      const cab = (g: any, color: number, x: number, w = 1.1, h = 1.05, d = 1.3) => {
        const m = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.2 });
        box(w, h, d, m, x, 0.35 + h / 2, 0, g);
        box(0.06, h * 0.42, d * 0.86, glass, x + w / 2, 0.35 + h * 0.66, 0, g);
        return m;
      };

      // Pickup (1.5 t): cab + open bed with a pallet.
      const pickup = new THREE.Group();
      cab(pickup, 0x2f6fb0, 0.9, 1.3, 0.85, 1.25);
      box(1.7, 0.12, 1.25, new THREE.MeshStandardMaterial({ color: 0x24548a }), -0.6, 0.45, 0, pickup);
      [-1, 1].forEach((s) => box(1.7, 0.35, 0.06, new THREE.MeshStandardMaterial({ color: 0x24548a }), -0.6, 0.68, s * 0.6, pickup));
      box(0.9, 0.45, 0.8, new THREE.MeshStandardMaterial({ color: 0xc9a46a, roughness: 0.9 }), -0.6, 0.78, 0, pickup);
      wheels(pickup, [0.95, -0.9], 0.6);

      // Dyna (7 t): cab + box body with brand stripe.
      const dyna = new THREE.Group();
      const dm = cab(dyna, 0x176b43, 1.55);
      box(2.9, 1.5, 1.4, new THREE.MeshStandardMaterial({ color: 0xf6f5ef, roughness: 0.5 }), -0.65, 1.2, 0, dyna);
      box(2.92, 0.22, 1.42, dm, -0.65, 0.62, 0, dyna);
      wheels(dyna, [1.5, -0.4, -1.5], 0.66);

      // Car carrier (20 t): cab + two decks with cars.
      const carrier = new THREE.Group();
      cab(carrier, 0xc77a1e, 2.0, 1.1, 1.15, 1.35);
      const steel = new THREE.MeshStandardMaterial({ color: 0x3b403d, metalness: 0.6, roughness: 0.4 });
      box(3.8, 0.12, 1.35, steel, -0.5, 0.62, 0, carrier); box(3.8, 0.1, 1.35, steel, -0.5, 1.55, 0, carrier);
      [-2.3, 1.3].forEach((x) => [-0.6, 0.6].forEach((z) => box(0.08, 1.0, 0.08, steel, x, 1.1, z, carrier)));
      const carCol = [0xe9e9e9, 0xb03a2e, 0x2c3e50, 0xf1c40f];
      [[-1.5, 0.95], [0.3, 0.95], [-1.5, 1.88], [0.3, 1.88]].forEach(([x, y], i) => {
        const m = new THREE.MeshStandardMaterial({ color: carCol[i], roughness: 0.25, metalness: 0.6 });
        box(1.5, 0.3, 0.95, m, x, y, 0, carrier); box(0.8, 0.26, 0.85, glass, x - 0.05, y + 0.27, 0, carrier);
      });
      wheels(carrier, [2.0, 0.2, -0.9, -2.0], 0.66);

      const trucks = [pickup, dyna, carrier];
      trucks.forEach((t, i) => { const a = (i / 3) * Math.PI * 2; t.position.set(Math.cos(a) * 3.3, 0, Math.sin(a) * 3.3); t.rotation.y = -a - Math.PI / 2; t.userData.a = a; deck.add(t); });

      const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
      const click = (e: PointerEvent) => {
        const r = el.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
        ray.setFromCamera(ndc, camera);
        const hit = ray.intersectObjects(trucks, true)[0];
        if (hit) { let o: any = hit.object; while (o.parent && !trucks.includes(o)) o = o.parent; onPick(trucks.indexOf(o)); }
      };
      el.addEventListener('pointerdown', click);

      const resize = () => { const w = el.clientWidth, h = el.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
      resize(); const ro = new ResizeObserver(resize); ro.observe(el);
      camera.position.set(0, 7.5, 15.5); camera.lookAt(0, 0.6, 0);

      let rot = 0, raf = 0, last = performance.now(), visible = true;
      const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !raf && !reduce) raf = requestAnimationFrame(frame); });
      io.observe(el);
      function frame(now: number) {
        raf = 0;
        const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now;
        // Turn so the chosen truck faces the viewer (front = +z); ease toward it.
        const want = trucks[activeRef.current].userData.a - Math.PI / 2;
        let diff = ((want - rot) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
        rot += diff * Math.min(1, dt * 2.5);
        deck.rotation.y = rot + Math.sin(now / 2400) * 0.12;
        trucks.forEach((t, i) => { const s = i === activeRef.current ? 1.12 : 0.92; t.scale.lerp(new THREE.Vector3(s, s, s), Math.min(1, dt * 4)); });
        renderer.render(scene, camera);
        if (visible && !reduce && !document.hidden) raf = requestAnimationFrame(frame);
      }
      if (reduce) { rot = trucks[activeRef.current].userData.a - Math.PI / 2; frame(performance.now()); } else raf = requestAnimationFrame(frame);
      const reRender = () => { if (reduce) { rot = trucks[activeRef.current].userData.a - Math.PI / 2; frame(performance.now()); } };
      (el as any).__rerender = reRender;
      stop = () => {
        cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); el.removeEventListener('pointerdown', click);
        scene.traverse((o: any) => { o.geometry?.dispose?.(); (Array.isArray(o.material) ? o.material : [o.material]).forEach((m: any) => m?.dispose?.()); });
        renderer.dispose(); renderer.domElement.remove();
      };
    };
    // Only build the scene once it is near the viewport.
    const lazy = new IntersectionObserver(([e]) => { if (e.isIntersecting) { lazy.disconnect(); start(); } }, { rootMargin: '300px' });
    lazy.observe(el);
    return () => { cancelled = true; lazy.disconnect(); stop(); };
  }, [onPick]);

  useEffect(() => { (host.current as any)?.__rerender?.(); }, [active]);

  if (!ok) return null;
  return <div ref={host} className="fleet3d" aria-hidden="true" />;
}
