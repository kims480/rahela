/**
 * Link preview cards (1200x630) in English, Arabic and Urdu, plus animated versions.
 *   node scripts/og-cards.js        -> public/og-{en,ar,ur}.png, public/og/og-{lang}.mp4 and .gif
 * Needs the web build running on :3001 for the self-hosted fonts and the logo.
 */
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const WEB = process.env.WEB ?? 'http://localhost:3001';
const PUB = path.join(__dirname, '..', 'public');
const MAP = require('../components/landing/oman-map.json');
const morph = fs.readFileSync(path.join(__dirname, '..', 'components', 'LogoMorph.tsx'), 'utf8');
const CAMEL = morph.match(/const CAMEL = '([^']+)'/)[1];
const TRUCK = morph.match(/const TRUCK = '([^']+)'/)[1];

const COPY = {
  en: { dir: 'ltr', name: 'Rahelah', alt: 'راحلة', h: 'Verified trucks across Oman', s: 'Fixed price, live tracking and digital proof of delivery. A dispatch desk that answers day and night.', chips: ['Pickup · 1.5 t', 'Dyna · 7 t', 'Car carrier · 20 t'], cta: 'Book a truck' },
  ar: { dir: 'rtl', name: 'راحلة', alt: 'Rahelah', h: 'شاحنات موثوقة في جميع أنحاء عُمان', s: 'سعر ثابت وتتبّع مباشر وإثبات تسليم رقمي، ومكتب توزيع يرد ليلاً ونهاراً.', chips: ['بيك أب · 1.5 طن', 'دينا · 7 طن', 'ناقلة سيارات · 20 طن'], cta: 'احجز شاحنة' },
  ur: { dir: 'rtl', name: 'راحلہ', alt: 'Rahelah', h: 'پورے عمان میں تصدیق شدہ ٹرک', s: 'طے شدہ قیمت، لائیو ٹریکنگ اور ڈیجیٹل ڈیلیوری ثبوت۔ ڈسپیچ ڈیسک دن رات حاضر۔', chips: ['پک اپ · 1.5 ٹن', 'ڈائنا · 7 ٹن', 'کار کیریئر · 20 ٹن'], cta: 'ٹرک بک کریں' },
};

// Oman map projected into a 470x560 box.
const all = MAP.flatMap((g) => g.rings.flat());
const [x0, x1] = [Math.min(...all.map((p) => p[0])), Math.max(...all.map((p) => p[0]))];
const [y0, y1] = [Math.min(...all.map((p) => p[1])), Math.max(...all.map((p) => p[1]))];
const k = Math.min(480 / (x1 - x0), 590 / (y1 - y0));
const P = ([x, y]) => [((x - x0) * k).toFixed(1), ((y - y0) * k).toFixed(1)];
const govs = MAP.map((g) => `<path d="${g.rings.map((r) => 'M' + r.map((p) => P(p).join(' ')).join('L') + 'Z').join('')}"/>`).join('');
const dots = MAP.flatMap((g) => g.wilayat).map((w, i) => { const [x, y] = P(w.p); return `<circle cx="${x}" cy="${y}" r="3.2" style="animation-delay:${(i * 0.137) % 2.4}s"/>`; }).join('');
const city = (n) => P(MAP.flatMap((g) => g.wilayat).find((w) => w.en === n).p);
const [mus, bar, soh] = ['Muscat', 'Barka', 'Sohar'].map(city);
const route = `M${mus[0]} ${mus[1]} Q${(+mus[0] + +bar[0]) / 2} ${+bar[1] - 14} ${bar[0]} ${bar[1]} T${soh[0]} ${soh[1]}`;

const html = (lang) => {
  const c = COPY[lang];
  const font = lang === 'ur' ? "'Noto Nastaliq Urdu', 'Readex Pro Variable'" : lang === 'ar' ? "'Readex Pro Variable'" : "'Inter Variable'";
  const disp = lang === 'ur' ? "'Noto Nastaliq Urdu'" : lang === 'ar' ? "'Alexandria Variable'" : "'Inter Variable'";
  return `<!doctype html><html lang="${lang}" dir="${c.dir}"><head><meta charset="utf-8"><style>
  *{box-sizing:border-box} html,body{margin:0;width:1200px;height:630px;overflow:hidden}
  body{font-family:${font},sans-serif;color:#fff;background:radial-gradient(900px 520px at ${c.dir === 'rtl' ? '100%' : '0%'} 0%,#2a9a62 0%,transparent 60%),linear-gradient(135deg,#176B43 0%,#0c3a27 100%);position:relative}
  .grain{position:absolute;inset:0;background:radial-gradient(600px 300px at 80% 110%,rgba(242,165,65,.22),transparent 70%)}
  .copy{position:absolute;top:58px;${c.dir === 'rtl' ? 'right' : 'left'}:64px;width:640px}
  .brand{display:flex;align-items:center;gap:22px}
  .tile{width:112px;height:112px;border-radius:26px;overflow:hidden;box-shadow:0 18px 36px rgba(0,0,0,.35),0 0 0 3px rgba(255,255,255,.16);flex:0 0 auto}
  .tile svg{display:block;width:100%;height:100%}
  .name{font-family:${disp},sans-serif;font-size:${lang === 'en' ? 62 : 58}px;font-weight:700;line-height:${lang === 'ur' ? 1.6 : 1.05};letter-spacing:${lang === 'en' ? '-1px' : 0}}
  .alt{font-family:${lang === 'en' ? "'Readex Pro Variable'" : "'Inter Variable'"},sans-serif;font-size:26px;color:#cfe9d9;margin-top:${lang === 'ur' ? 0 : 6}px}
  h1.oc-h{color:#fff;font-family:${disp},sans-serif;font-size:${lang === 'ur' ? 46 : lang === 'ar' ? 50 : 54}px;line-height:${lang === 'ur' ? 1.75 : 1.12};margin:${lang === 'ur' ? 22 : 38}px 0 ${lang === 'ur' ? 6 : 14}px;font-weight:700;letter-spacing:${lang === 'en' ? '-1px' : 0}}
  p.oc-p{font-size:${lang === 'ur' ? 22 : 24}px;line-height:${lang === 'ur' ? 1.9 : 1.45};color:#d9efe2;margin:0 0 ${lang === 'ur' ? 18 : 26}px}
  .oc-chips{display:flex;gap:10px;flex-wrap:wrap}
  .oc-chip{color:#fff;padding:${lang === 'ur' ? '4px 16px 10px' : '9px 16px'};border-radius:999px;background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.22);font-size:19px;font-weight:600}
  .foot{position:absolute;bottom:44px;${c.dir === 'rtl' ? 'right' : 'left'}:64px;display:flex;align-items:center;gap:14px}
  .url{font-family:'Inter Variable',sans-serif;background:#b7f0cd;color:#0c3a27;font-weight:700;font-size:21px;padding:10px 20px;border-radius:999px}
  .cta{font-size:20px;font-weight:700;color:#F2A541;padding-bottom:${lang === 'ur' ? 6 : 0}px}
  .map{direction:ltr;position:absolute;top:22px;${c.dir === 'rtl' ? 'left' : 'right'}:40px;width:500px;height:600px}
  .map .gov path{fill:rgba(255,255,255,.07);stroke:rgba(207,233,217,.38);stroke-width:1.2}
  .map .dots circle{fill:#F2A541;opacity:.35;animation:tw 2.4s ease-in-out infinite}
  @keyframes tw{50%{opacity:1}}
  .route{fill:none;stroke:#F2A541;stroke-width:5;stroke-linecap:round;stroke-dasharray:420;stroke-dashoffset:420;animation:draw 2.6s .6s cubic-bezier(.4,0,.2,1) forwards;filter:drop-shadow(0 0 6px rgba(242,165,65,.7))}
  @keyframes draw{to{stroke-dashoffset:0}}
  .pin{fill:#fff;stroke:#F2A541;stroke-width:4}
  .lbl{font-family:${font},sans-serif;font-size:${lang === 'ur' ? 17 : 18}px;font-weight:700;fill:#fff;paint-order:stroke;stroke:#0c3a27;stroke-width:5px}
  .truck{offset-path:path('${route}');offset-rotate:0deg;animation:drive 6s 1.2s ease-in-out infinite alternate}
  @keyframes drive{from{offset-distance:0%}to{offset-distance:100%}}
  .pulse{fill:none;stroke:#F2A541;stroke-width:3;transform-box:fill-box;transform-origin:center;animation:pl 2s ease-out infinite}
  @keyframes pl{from{opacity:.9;transform:scale(.4)}to{opacity:0;transform:scale(2.4)}}
  .still *{animation-play-state:paused!important}
  </style></head><body>
  <div class="grain"></div>
  <svg class="map" viewBox="0 0 500 600">
    <g class="gov">${govs}</g><g class="dots">${dots}</g>
    <path class="route" d="${route}"/>
    ${[mus, bar, soh].map(([x, y]) => `<circle class="pulse" cx="${x}" cy="${y}" r="16"/><circle class="pin" cx="${x}" cy="${y}" r="7"/>`).join('')}
    <text class="lbl" x="${+mus[0] + 14}" y="${+mus[1] + 26}">${lang === 'en' ? 'Muscat' : lang === 'ar' ? 'مسقط' : 'مسقط'}</text>
    <text class="lbl" x="${+bar[0] - 8}" y="${+bar[1] + 30}" text-anchor="end">${lang === 'en' ? 'Barka' : lang === 'ar' ? 'بركاء' : 'برکاء'}</text>
    <text class="lbl" x="${+soh[0] - 14}" y="${+soh[1] - 12}" text-anchor="end">${lang === 'en' ? 'Sohar' : lang === 'ar' ? 'صحار' : 'صحار'}</text>
    <g class="truck"><g transform="translate(-26 -46) scale(.105)"><path d="${TRUCK}" fill="#F2A541" stroke="#0c3a27" stroke-width="14"/><path d="M58 236 L84 192 L104 172 L112 236Z" fill="#104B35"/><rect x="124" y="172" width="58" height="56" rx="8" fill="#104B35"/>${[118, 330, 432].map((cx) => `<circle cx="${cx}" cy="400" r="48" fill="#1d2420" stroke="#0c3a27" stroke-width="10"/><circle cx="${cx}" cy="400" r="18" fill="#c9d2cc"/>`).join('')}</g></g>
  </svg>
  <div class="copy">
    <div class="brand"><div class="tile">${tile()}</div><div><div class="name">${c.name}</div><div class="alt">${c.alt}</div></div></div>
    <h1 class="oc-h">${c.h}</h1><p class="oc-p">${c.s}</p>
    <div class="oc-chips">${c.chips.map((x) => `<span class="oc-chip">${x}</span>`).join('')}</div>
  </div>
  <div class="foot"><span class="url">rahela.dandywaves.com</span><span class="cta">${c.cta} ${c.dir === 'rtl' ? '←' : '→'}</span></div>
  </body></html>`;
};

function tile() {
  const kt = '0;.2;.27;.42;.47;.66;.7;.85;.92;1', D = '8s';
  const a = (attr, v) => `<animate attributeName="${attr}" values="${v}" keyTimes="${kt}" dur="${D}" repeatCount="indefinite"/>`;
  return `<svg viewBox="0 0 512 512"><rect width="512" height="512" fill="#176B43"/>
  <path d="${CAMEL}" fill="#E9A54F" opacity="0"><animate attributeName="d" values="${[CAMEL, CAMEL, CAMEL, TRUCK, TRUCK, TRUCK, TRUCK, CAMEL, CAMEL, CAMEL].join(';')}" keyTimes="${kt}" dur="${D}" repeatCount="indefinite" calcMode="spline" keySplines="${Array(9).fill('.4 0 .2 1').join(';')}"/>${a('opacity', '0;0;1;1;1;1;1;1;0;0')}</path>
  <g opacity="0">${a('opacity', '0;0;0;0;1;1;0;0;0;0')}<path d="M58 236 L84 192 L104 172 L112 236Z" fill="#104B35"/><rect x="124" y="172" width="58" height="56" rx="8" fill="#104B35"/><rect x="230" y="210" width="250" height="22" rx="11" fill="#176B43"/><rect x="36" y="300" width="26" height="22" rx="6" fill="#FFF3D6"/>
  ${[118, 330, 432].map((cx) => `<g transform="translate(${cx} 400)"><circle r="50" fill="#1d2420"/><circle r="22" fill="#c9d2cc"/></g>`).join('')}</g>
  <image href="${WEB}/logo.png" width="512" height="512">${a('opacity', '1;1;0;0;0;0;0;0;1;1')}</image></svg>`;
}

(async () => {
  const fontsCss = await (await fetch(`${WEB}/login`)).text().then((h) => [...h.matchAll(/href="(\/_next\/static\/css\/[^"]+\.css)"/g)].map((m) => `<link rel="stylesheet" href="${WEB}${m[1]}">`).join(''));
  const browser = await chromium.launch();
  fs.mkdirSync(path.join(PUB, 'og'), { recursive: true });
  for (const lang of Object.keys(COPY)) {
    const page0 = html(lang).replace('<style>', fontsCss + '<style>');
    // Still: route drawn, truck mid-way, the camel logo at rest.
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
    const p = await ctx.newPage();
    await p.goto(WEB + '/login'); await p.setContent(page0, { waitUntil: 'networkidle' });
    await p.evaluate(() => document.fonts.ready);
    await p.evaluate(() => { document.querySelectorAll('svg').forEach((s) => { s.pauseAnimations(); s.setCurrentTime(0.4); }); document.getAnimations().forEach((a) => { a.pause(); const n = a.animationName; a.currentTime = n === 'drive' ? 1200 + 3600 : n === 'draw' ? 4000 : 1300; }); });
    await p.waitForTimeout(300);
    await p.screenshot({ path: path.join(PUB, `og-${lang}.jpg`), type: 'jpeg', quality: 88 });
    await ctx.close();
    // Animated: record 8 s (one full logo cycle), then encode MP4 and GIF.
    const dir = fs.mkdtempSync('/tmp/og-');
    const vctx = await browser.newContext({ viewport: { width: 1200, height: 630 }, recordVideo: { dir, size: { width: 1200, height: 630 } } });
    const v = await vctx.newPage();
    await v.goto(WEB + '/login'); await v.setContent(page0, { waitUntil: 'networkidle' });
    await v.evaluate(() => document.fonts.ready);
    await v.evaluate(() => { document.querySelectorAll('svg').forEach((s) => s.setCurrentTime(0)); document.getAnimations().forEach((a) => { a.currentTime = 0; }); });
    await v.waitForTimeout(8600);
    const vid = await v.video().path(); await vctx.close();
    const mp4 = path.join(PUB, 'og', `og-${lang}.mp4`), gif = path.join(PUB, 'og', `og-${lang}.gif`);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', '0.6', '-i', vid, '-t', '8', '-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', '24', '-movflags', '+faststart', '-an', mp4]);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', mp4, '-vf', 'fps=12,scale=600:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=bayer:bayer_scale=4', '-loop', '0', gif]);
    console.log(lang, 'ok');
  }
  await browser.close();
})();
