// Checks the installable-app (PWA) setup: node tools/pwatest.mjs <port>
import puppeteer from 'puppeteer-core';
const port = process.argv[2] || 3000; let fails = 0; const ok = (c, m) => { if (!c) fails++; console.log(c ? 'ok  :' : 'FAIL:', m); };
const b = await puppeteer.launch({ executablePath: '/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage(); p.on('pageerror', (e) => { fails++; console.log('PAGEERROR', e.message); });
await p.setUserAgent('Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36');
await p.setViewport({ width: 844, height: 390, isMobile: true, hasTouch: true });
await p.goto(`http://localhost:${port}/`, { waitUntil: 'networkidle0' });
ok(await p.evaluate(() => document.querySelector('link[rel=manifest]').crossOrigin === 'use-credentials'), 'manifest link sends cookies (needed behind the ngrok warning page, else Chrome gets HTML and refuses to install)');
const man = await p.evaluate(async () => { const r = await fetch('/manifest.webmanifest'); return { type: r.headers.get('content-type'), j: await r.json() }; });
ok(/manifest\+json/.test(man.type) && man.j.display === 'fullscreen' && man.j.orientation === 'landscape', 'manifest: fullscreen + landscape');
for (const i of man.j.icons) { const r = await p.evaluate(async (u) => { const x = await fetch(u); return [x.status, x.headers.get('content-type')]; }, i.src); ok(r[0] === 200 && r[1] === 'image/png', `icon ${i.src} (${i.purpose})`); }
await p.evaluate(() => navigator.serviceWorker.ready); await new Promise((r) => setTimeout(r, 500));
ok(await p.evaluate(() => !!navigator.serviceWorker.controller || navigator.serviceWorker.getRegistration().then((r) => !!(r && r.active))), 'service worker registered and active');
const cdp = await p.target().createCDPSession(); const inst = await cdp.send('Page.getInstallabilityErrors');
ok(inst.installabilityErrors.length === 0 || inst.installabilityErrors.every((e) => e.errorId === 'not-from-secure-origin'), 'Chrome installability: ' + (inst.installabilityErrors.map((e) => e.errorId).join(',') || 'no errors'));
ok(await p.evaluate(() => getComputedStyle(document.querySelector('#btn-install')).display !== 'none'), 'INSTALL APP button shows on a phone');
await p.screenshot({ path: '/tmp/work/shots/pwa-menu.png' });
// after a reload the pictures come from the service-worker cache and the game still starts
await p.reload({ waitUntil: 'networkidle0' }); await p.click('#btn-prac-s'); await p.waitForFunction(() => window.__S && window.__S.ph === 'playing', { timeout: 20000 });
ok(true, 'game still starts after reload with the service worker');
const keys = await p.evaluate(() => caches.keys().then((k) => Promise.all(k.map((n) => caches.open(n).then((c) => c.keys().then((r) => r.length)))))); ok(keys[0] > 20, `pictures and sounds cached: ${keys[0]} files`);
await b.close(); console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
