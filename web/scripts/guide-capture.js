/**
 * Captures the animated Guide walkthroughs from a local stack seeded with demo data.
 *   API on :3000 (OTP_DEV_MODE, demo seed), web on :3001.
 *   node scripts/guide-capture.js [en|ar] [guideId...]
 * Each step saves two frames (before and after the action) plus the target's box,
 * written to public/guide/<lang>/ and public/guide/<lang>/frames.json.
 */
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const WEB = process.env.WEB ?? 'http://localhost:3001';
const API = process.env.API ?? 'http://localhost:3000/api/v1';
const W = 1280, H = 800;
const lang = process.argv[2] ?? 'en';
const only = process.argv.slice(3);
const OUT = path.join(__dirname, '..', 'public', 'guide', lang);
fs.mkdirSync(OUT, { recursive: true });

// Arabic UI text comes from the same dictionary the app uses.
const arSrc = fs.readFileSync(path.join(__dirname, '..', 'lib', 'ar.ts'), 'utf8').replace(/^[\s\S]*?=\s*\{/, '({').replace(/\};?\s*$/, '})');
const AR = eval(arSrc);
const urSrc = fs.readFileSync(path.join(__dirname, '..', 'lib', 'ur.ts'), 'utf8').replace(/^[\s\S]*?=\s*\{/, '({').replace(/\};?\s*$/, '})');
const UR = eval(urSrc);
const T = (s) => (lang === 'ar' ? AR[s] ?? s : lang === 'ur' ? UR[s] ?? s : s);

const PHONE = { shipper: '+96890000010', carrier: '+96890000030', dispatcher: '+96890000001', admin: '+96890000002' };
const tokens = {};
function token(who) {
  if (tokens[who]) return tokens[who];
  const p = PHONE[who];
  execSync(`curl -s -X POST ${API}/auth/otp/request -H 'content-type: application/json' -d '{"phone":"${p}"}'`);
  const r = JSON.parse(execSync(`curl -s -X POST ${API}/auth/otp/verify -H 'content-type: application/json' -d '{"phone":"${p}","code":"123456"}'`).toString());
  return (tokens[who] = r.token);
}

// Target helpers. Text is English; it is translated for the Arabic run.
const btn = (text, o = {}) => ({ role: 'button', text, ...o });
const link = (text, o = {}) => ({ role: 'link', text, ...o });
const css = (sel, o = {}) => ({ css: sel, ...o });
function loc(page, t) {
  let base = page.locator(t.in ?? 'body');
  let l = t.css ? base.locator(t.css) : base.getByRole(t.role, { name: T(t.text).replace(/\{\w+\}/g, '').trim(), exact: !!t.exact });
  if (t.hasText) l = l.filter({ hasText: T(t.hasText) });
  return l.nth(t.nth ?? 0);
}

const tomorrow = () => { const d = new Date(Date.now() + 86400000); d.setHours(9, 0, 0, 0); return d.toISOString().slice(0, 16); };
const SAMPLE = path.join(__dirname, '..', 'public', 'og.png');

/* ------------------------------------------------------------------ guides */
const G = [
  // Shipper
  { id: 'shipper-sign-in', who: null, steps: [
    { go: '/login', target: css('#phone'), fill: '9000 0010' },
    { target: css('form button.primary'), click: true },
    { target: css('#code'), fill: '123456' },
    { target: css('form button.primary'), click: true, wait: 2500 },
  ] },
  { id: 'shipper-request', who: 'shipper', steps: [
    { go: '/app', target: link('Request a truck', { in: 'main' }), click: true },
    { target: css('#pc'), select: 'Barka', also: async (p) => { await p.locator('#dc').selectOption('Sohar'); } },
    { target: css('input[aria-label]', { nth: 0 }), fill: 'Barka Industrial Area, plot 14' , also: async (p) => { await p.locator('input[aria-label]').nth(1).fill('Sohar Port, gate 3'); } },
    { target: btn('Steel', { in: 'main' }), click: true },
    { target: btn('Dyna', { in: 'main' }), click: true, also: async (p) => { await p.locator('#w').fill('6'); await p.locator('#pa').fill(tomorrow()); } },
    { pre: async (p) => { await p.locator('input[placeholder="' + T('Company or person receiving the goods') + '"]').scrollIntoViewIfNeeded(); },
      target: css(`input[placeholder="${T('Company or person receiving the goods')}"]`), fill: 'Sohar Steel Works',
      also: async (p) => { await p.locator('#cg-d').fill('Rebar bundles 12 m'); } },
    { pre: async (p) => { await p.locator('#cg-q').scrollIntoViewIfNeeded(); }, target: css('#cg-q'), fill: '60',
      also: async (p) => { await p.locator(`select[aria-label="${T('Unit')}"]`).selectOption({ index: 2 }); await p.locator('#cg-v').fill('4800'); } },
    { pre: async (p) => { await p.getByRole('button', { name: T('Submit request') }).scrollIntoViewIfNeeded(); }, target: btn('Submit request'), click: true, wait: 2500 },
  ] },
  { id: 'shipper-quote', who: 'shipper', steps: [
    { go: '/app', target: css('main a.card', { hasText: 'Quote ready' }), click: true },
    { target: btn('Approve & book'), click: true, wait: 2500 },
  ] },
  { id: 'shipper-track', who: 'shipper', steps: [
    { go: '/app', target: css('main a.card', { hasText: 'In transit' }), click: true, wait: 2500 },
    { target: css('main .timeline'), },
    { target: css('main a.link[href^="/waybill/"]') },
  ] },
  { id: 'shipper-invoices', who: 'shipper', steps: [
    { go: '/app/invoices', target: css('main a.btn.icon') },
    { target: btn('Pay by card'), click: true, wait: 2500 },
  ] },
  { id: 'feedback', who: 'shipper', steps: [
    { go: '/app', target: css(`header button[aria-label="${T('Feedback and problems')}"]`), click: true },
    { target: css('dialog textarea'), fill: 'The pickup time picker is hard to use on my phone.' },
    { target: css('dialog .dlg-actions button.primary'), click: true },
  ] },
  // Carrier
  { id: 'carrier-sign-up', who: null, steps: [
    { go: '/signup', target: css('[role=radio]', { nth: 1 }), click: true },
    { target: css('#name'), fill: 'Salim Al Hinai', also: async (p) => { await p.locator('#company').fill('Batinah Haulage LLC'); } },
    { target: css('#phone'), fill: '9000 0099' },
  ] },
  { id: 'carrier-documents', who: 'carrier', steps: [
    { go: '/carrier/documents', target: css('main input[aria-label]', { nth: 0 }), fill: 'CR-1234567' },
    { target: css('main input[type=date]', { nth: 0 }), fill: '2027-12-31' },
    { target: css('main input[type=file]', { nth: 0 }), upload: true },
    { target: btn('Update', { in: 'main', exact: true }), click: true },
  ] },
  { id: 'carrier-fleet', who: 'carrier', steps: [
    { go: '/carrier/fleet', target: css('main select', { nth: 0 }), select: 'DYNA' },
    { target: css('main input:not([type])', { nth: 0 }), fill: '8842 MA' },
    { target: btn('Add truck'), click: true },
    { go: '/carrier/drivers', target: css('main input', { nth: 0 }), fill: 'Khalid Al Amri', also: async (p) => { await p.locator('main input').nth(1).fill('9000 0088'); } },
    { target: btn('Add driver'), click: true },
  ] },
  { id: 'carrier-assign', who: 'carrier', steps: [
    { go: '/carrier/jobs', target: btn('Offers', { in: 'main' }), click: true },
    { target: css(`main select[aria-label="${T('Driver')}"]`), },
    { target: css(`main select[aria-label="${T('Truck')}"]`) },
    { target: btn('Assign driver', { in: 'main' }), click: true, wait: 2500 },
  ] },
  { id: 'carrier-payouts', who: 'carrier', steps: [
    { go: '/carrier/payouts', target: css('main table, main .card', { nth: 0 }) },
  ] },
  // Dispatcher
  { id: 'dispatch-quote', who: 'dispatcher', steps: [
    { go: '/ops/dispatch', target: btn('RHL-1052', { in: 'main' }), click: true },
    { target: css('main button.opt', { nth: 0 }), click: true },
    { target: css('main input[placeholder="' + T('e.g. 220') + '"]'), fill: '190' },
    { target: btn('12%', { in: 'main', exact: true }) },
    { target: btn('Send quote to {name}', { in: 'main' }), click: true, wait: 2500 },
  ] },
  { id: 'dispatch-assign', who: 'dispatcher', steps: [
    { go: '/ops/dispatch', target: css('main button', { hasText: 'RHL-1051' }), click: true },
    { target: css('main select', { nth: 0 }) },
    { target: btn('Assign and notify driver', { in: 'main' }), click: true, wait: 2500 },
  ] },
  { id: 'dispatch-live', who: 'dispatcher', steps: [
    { go: '/ops/live', target: css('main .card', { nth: 0 }) },
  ] },
  { id: 'dispatch-charges', who: 'dispatcher', steps: [
    { go: '/ops/live', pre: async (p) => { const list = await p.evaluate(async (api) => (await fetch(api + '/ops/shipments?status=IN_TRANSIT', { headers: { Authorization: 'Bearer ' + localStorage.getItem('wasl_token') } })).json(), API); const s = (Array.isArray(list) ? list : list.items ?? []).find((x) => x.status === 'IN_TRANSIT'); await p.goto(WEB + '/waybill/' + s.id); await p.waitForTimeout(1800); },
      target: css(`input[aria-label="${T('Expense')}"]`), fill: 'Waiting 2 h at the port' },
    { target: css(`input[aria-label="${T('Amount (OMR)')}"]`), fill: '10' },
    { target: btn('Add', { exact: true }), click: true },
  ] },
  { id: 'dispatch-approvals', who: 'dispatcher', steps: [
    { go: '/ops/carriers', target: css('main tr', { hasText: 'Nizwa Dyna' }), click: true },
    { target: css('main button', { hasText: 'Approve', nth: 0 }) },
  ] },
  // Admin
  { id: 'admin-overview', who: 'admin', steps: [
    { go: '/ops', target: css('main .hchip', { nth: 0 }) },
    { target: link('Open dispatch board', { in: 'main' }) },
  ] },
  { id: 'admin-mtcit-policies', who: 'admin', steps: [
    { go: '/ops/mtcit', target: css('main .mt-tiles button, main .mt-tile', { nth: 3 }) },
    { target: css(`main .mt-row button[aria-label="${T('Edit')}"]`, { nth: 2 }), click: true },
    { target: css('dialog select', { nth: 0 }), select: 'COMPLIANT' },
  ] },
  { id: 'admin-mtcit-registrations', who: 'admin', steps: [
    { go: '/ops/mtcit/registrations', target: css('main .rg-card', { nth: 0 }), click: true },
    { target: css('dialog input', { nth: 0 }), fill: 'MTCIT-DP-2026-0007' },
    { go: '/ops/mtcit/registrations?tab=vehicles', target: css('main table', { nth: 0 }) },
  ] },
  { id: 'admin-settings', who: 'admin', steps: [
    { go: '/ops/settings', target: btn('WhatsApp and SMS', { in: 'main' }), click: true },
    { target: btn('MTCIT compliance', { in: 'main' }), click: true },
  ] },
  { id: 'admin-api', who: 'admin', steps: [
    { go: '/ops/integrations', target: btn('New API key', { in: 'main' }), click: true },
    { target: css('dialog input', { nth: 0 }), fill: 'Ministry of Transport' },
  ] },
  { id: 'admin-data', who: 'admin', steps: [
    { go: '/ops/data', target: css('main [role=tab]', { hasText: 'Vehicles' }), click: true },
    { target: css(`main button[aria-label="${T('Edit')}"]`, { nth: 0 }), click: true },
  ] },
  { id: 'admin-social-post', who: 'admin', steps: [
    { go: '/ops/social/posts', target: btn('New post', { in: 'main' }), click: true },
    { target: css('#pt'), fill: 'Barka to Sohar launch', also: async (p) => { await p.locator('#pc').selectOption({ index: 1 }).catch(() => undefined); } },
    { target: css('.sm-comp textarea'), fill: 'شاحنات موثّقة بين بركاء وصحار. خصم 10% على أول رحلة بالرمز SOHAR10.',
      also: async (p) => { await p.locator('.sm-langs button').nth(1).click(); await p.locator('.sm-comp textarea').fill('Verified trucks between Barka and Sohar. 10% off your first trip with SOHAR10.'); } },
    { target: css('.sm-add'), also: async (p) => { await p.locator('.sm-media input[type=file]').setInputFiles(require('path').join(__dirname, '../public/og-en.jpg')); await p.waitForTimeout(1200); } },
    { target: css('.sm-prev-tabs button', { nth: 1 }), click: true },
    { target: btn('Publish now', { in: 'dialog' }), click: true, wait: 2500 },
  ] },
  { id: 'admin-promotions', who: 'admin', steps: [
    { go: '/ops/social/promotions', target: btn('New promo code', { in: 'main' }), click: true },
    { target: css('#pc'), fill: lang === 'en' ? 'MUSCAT15' : `MUSCAT15${lang.toUpperCase()}`, also: async (p) => { await p.locator('#pn').fill('15% off Muscat to Sohar'); await p.locator('[aria-label="' + T('Value') + '"]').fill('15'); } },
    { target: btn('Add route', { in: 'dialog' }), click: true },
    { target: btn('Save', { in: 'dialog', exact: true }), click: true, wait: 1500 },
  ] },
  { id: 'admin-whatsapp-offer', who: 'admin', steps: [
    { go: '/ops/social/audiences', target: btn('New offer', { in: 'main' }), click: true },
    { target: css('#bn'), fill: 'December lanes offer', also: async (p) => { await p.locator('#bt').fill('rahelah_offer'); } },
    { target: btn('Save offer', { in: 'dialog' }), click: true, wait: 1500 },
    { target: btn('Send', { in: 'main', exact: true, nth: 0 }), click: true },
  ] },
  { id: 'admin-feedback', who: 'admin', steps: [
    { go: '/ops/feedback', target: css('main tr, main .card', { nth: 1 }) },
  ] },
  { id: 'admin-invoices', who: 'admin', steps: [
    { go: '/ops/finance', target: css('main a.btn[href^="/invoice/"]', { nth: 0 }), click: true, newPage: true },
  ] },
  { id: 'admin-staff', who: 'admin', steps: [
    { go: '/ops/staff', target: css(`main input[placeholder="${T('Name')}"], main input[aria-label="${T('Name')}"]`), fill: 'Aisha Al Kindi', also: async (p) => { await p.locator(`main input[placeholder="${T('Mobile')}"], main input[aria-label="${T('Mobile')}"]`).first().fill('9000 0077'); } },
    { target: btn('Add', { in: 'main', exact: true }) },
  ] },
];


/* ------------------------------------------------------------------ phone (Flutter web build of the mobile app, demo mode)
 * Flutter draws to a canvas, so targets are found through its accessibility tree in the English
 * run and stored in pixels; the Arabic run mirrors them (the layout is the same, right to left). */
const APP = process.env.APP ?? 'http://localhost:3002';
const PW = 390, PH = 844;
const sem = (name) => async (p) => p.getByRole('button', { name }).first().boundingBox();
const box = (x, y, w, h) => ({ x, y, width: w, height: h });
/** Arabic text wraps to fewer lines on these cards, so some rows sit higher. */
const Y = (en, ar) => (lang === 'ar' ? ar : en);
const PHONE_G = [
  { id: 'driver-job', steps: [
    { target: sem('Send code') },
    { pre: async (p, tap, ar, hit) => { await hit('demo', sem('Try the demo')); await p.waitForTimeout(1200); await hit('driver', sem(/A driver/)); await p.waitForTimeout(2500); }, target: sem(/Barka → Nizwa/) },
    { target: sem(/Barka → Nizwa/), click: true, wait: 2000 },
  ] },
  { id: 'driver-deliver', start: 'driver-job', steps: [
    { target: sem("I've arrived"), click: true, wait: 1500 },
    { target: async () => box(36, Y(269, 250), 318, 126), act: async (p, tap, ar) => {
        const [fc] = await Promise.all([p.waitForEvent('filechooser'), tap(box(36, Y(269, 250), 72, 72))]);
        await fc.setFiles(SAMPLE); await p.waitForTimeout(1200);
        await tap(box(36, Y(353, 334), 318, 46)); await p.waitForTimeout(300); await p.keyboard.type(ar ? 'منصتان بتغليف ممزق' : 'Two pallets with torn wrap'); await p.waitForTimeout(600);
      } },
    { pre: async (p, tap) => { await tap(box(36, Y(455, 418), 318, 42)); await p.waitForTimeout(1800); await tap(box(36, Y(273, 254), 318, 42)); await p.waitForTimeout(1800); },
      target: async () => box(36, Y(273, 254), 318, 42), click: true, wait: 1800 },
    { target: async () => box(36, Y(269, 250), 318, 331), act: async (p, tap, ar) => {
        await tap(box(50, Y(283, 264), 290, 44)); await p.waitForTimeout(300); await p.keyboard.type(ar ? 'سعيد الحارثي' : 'Said Al Harthy');
        const x0 = ar ? PW - 300 : 80, y0 = Y(480, 461); await p.mouse.move(x0, y0); await p.mouse.down();
        for (let i = 0; i <= 24; i++) await p.mouse.move(x0 + i * 9, y0 + Math.sin(i / 2.2) * 30, { steps: 2 });
        await p.mouse.up(); await p.waitForTimeout(400);
        await tap(box(36, Y(616, 597), 318, 42)); await p.waitForTimeout(2000);
      } },
  ] },
];

async function runPhone(browser, manifest) {
  const pxFile = path.join(__dirname, '..', 'public', 'guide', 'en', 'phone-px.json');
  const px = lang === 'en' ? {} : JSON.parse(fs.readFileSync(pxFile, 'utf8'));
  const ctx = await browser.newContext({ viewport: { width: PW, height: PH }, deviceScaleFactor: 1, colorScheme: 'light', reducedMotion: 'reduce' });
  await ctx.route(/tile\.openstreetmap/, (r) => r.fulfill({ contentType: 'image/png', body: BLANK }));
  const page = await ctx.newPage();
  const mirror = (b) => (lang === 'ar' ? { ...b, x: PW - b.x - b.width } : b);
  const tap = async (b) => { const m = mirror(b); await page.mouse.click(m.x + m.width / 2, m.y + m.height / 2); };
  await page.goto(APP); await page.waitForTimeout(6000);
  await page.evaluate(() => document.querySelector('flt-semantics-placeholder')?.click()); await page.waitForTimeout(800);
  if (lang === 'ar') { await page.getByRole('button', { name: 'العربية' }).first().click(); await page.waitForTimeout(1500); }
  for (const g of PHONE_G) {
    if (only.length && !only.includes(g.id)) continue;
    const frames = []; let i = 0;
    try {
      for (const s of g.steps) {
        i++; const key = `${g.id}-${i}`;
        const hit = async (k, find) => { const b = lang === 'en' ? await find(page) : px[k]; if (!b) throw new Error('no ' + k); px[k] = b; await tap(b); };
        if (s.pre) await s.pre(page, tap, lang === 'ar', hit);
        let b = lang === 'en' || s.target.length === 0 ? await s.target(page) : px[key];
        if (!b) throw new Error('no target');
        px[key] = b;
        const m = mirror(b);
        const base = path.join(OUT, key);
        await page.mouse.move(0, 0); await shot(page, base + 'a');
        let after = false;
        if (s.act) { await s.act(page, tap, lang === 'ar'); after = true; }
        if (s.click) { await tap(b); after = true; }
        if (after) { await page.waitForTimeout(s.wait ?? 1400); await page.mouse.move(0, 0); await shot(page, base + 'b'); }
        frames.push({ box: [m.x / PW, m.y / PH, m.width / PW, m.height / PH].map((v) => +v.toFixed(4)), after, kind: s.act ? 'type' : s.click ? 'click' : 'point', phone: true });
      }
      manifest[g.id] = frames; console.log('ok  ', g.id, frames.length);
    } catch (e) { console.log('FAIL', g.id, 'step', i, String(e.message).split('\n')[0]); }
  }
  if (lang === 'en') fs.writeFileSync(pxFile, JSON.stringify(px));
  await ctx.close();
}

/* ------------------------------------------------------------------ runner */
const BLANK = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4/+0/AAXqAvKFi0oVAAAAAElFTkSuQmCC', 'base64');

async function shot(page, file) {
  const png = await page.screenshot({ type: 'png' });
  fs.writeFileSync(file + '.png', png);
}

(async () => {
  const browser = await chromium.launch();
  const manifestFile = path.join(OUT, 'frames.json');
  const manifest = fs.existsSync(manifestFile) ? JSON.parse(fs.readFileSync(manifestFile, 'utf8')) : {};
  for (const g of G) {
    if (only.length && !only.includes(g.id)) continue;
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
    await ctx.route(/tile\.openstreetmap|basemaps|cartocdn/, (r) => r.fulfill({ contentType: 'image/png', body: BLANK }));
    const tk = g.who ? token(g.who) : null;
    await ctx.addInitScript(([tk, lang]) => {
      if (tk) localStorage.setItem('wasl_token', tk); localStorage.setItem('wasl_lang', lang); localStorage.setItem('rahelah_theme', 'light');
    }, [tk, lang]);
    let page = await ctx.newPage();
    const frames = [];
    let i = 0;
    try {
      for (const s of g.steps) {
        i++;
        if (s.go) { await page.goto(WEB + s.go); await page.waitForLoadState('networkidle').catch(() => {}); await page.waitForTimeout(1200); }
        if (s.pre) await s.pre(page);
        const l = loc(page, s.target);
        await l.waitFor({ state: 'visible', timeout: 8000 });
        await l.scrollIntoViewIfNeeded();
        await page.mouse.move(0, 0); await page.waitForTimeout(300);
        const b = await l.boundingBox();
        const base = path.join(OUT, `${g.id}-${i}`);
        await shot(page, base + 'a');
        let after = false;
        if (s.fill != null) { await l.fill(s.fill); after = true; }
        if (s.select) { await l.selectOption(s.select).catch(() => l.selectOption({ label: T(s.select) })); after = true; }
        if (s.upload) { await l.setInputFiles(SAMPLE); after = true; }
        if (s.also) { await s.also(page); after = true; }
        if (s.click) {
          if (s.newPage) {
            const [np] = await Promise.all([ctx.waitForEvent('page'), l.click()]);
            await np.setViewportSize({ width: W, height: H }); await np.waitForLoadState('networkidle').catch(() => {}); await np.waitForTimeout(1500);
            page = np;
          } else { await l.click(); }
          after = true;
        }
        if (after) { await page.waitForTimeout(s.wait ?? 1400); await page.mouse.move(0, 0); await shot(page, base + 'b'); }
        frames.push({ box: b ? [b.x / W, b.y / H, b.width / W, b.height / H].map((v) => +v.toFixed(4)) : null, after, kind: s.fill != null ? 'type' : s.click ? 'click' : s.select ? 'pick' : s.upload ? 'upload' : 'point' });
      }
      manifest[g.id] = frames;
      console.log('ok  ', g.id, frames.length);
    } catch (e) {
      console.log('FAIL', g.id, 'step', i, String(e.message).split('\n')[0]);
    }
    await ctx.close();
  }
  if (!process.env.NO_PHONE) await runPhone(browser, manifest);
  fs.writeFileSync(manifestFile, JSON.stringify(manifest));
  await browser.close();
})();
