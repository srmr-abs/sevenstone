// Mobile landscape touch test (joystick + ACTION). node tools/touch.mjs [port]
import puppeteer from 'puppeteer-core';
const port = process.argv[2] || 3106;
const b = await puppeteer.launch({ executablePath: '/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const p = await b.newPage(); await p.setViewport({ width: 844, height: 390, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const cdp = await p.createCDPSession();
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
await p.goto(`http://localhost:${port}/?dev`, { waitUntil: 'networkidle0' });
const rect = (sel) => p.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, sel);
let c = await rect('#btn-create'); await touch('touchStart', [c]); await touch('touchEnd', []); await wait(400);
c = await rect('#btn-join-admin'); await touch('touchStart', [c]); await touch('touchEnd', []); await wait(400);
if ((await p.evaluate(() => window.__S.team)) !== 'red') { c = await rect('#btn-switch'); await touch('touchStart', [c]); await touch('touchEnd', []); await wait(300); }
for (let i = 0; i < 5; i++) { c = await rect('#btn-bot'); await touch('touchStart', [c]); await touch('touchEnd', []); await wait(100); }
c = await rect('#btn-start'); await touch('touchStart', [c]); await touch('touchEnd', []);
await p.waitForFunction(() => window.__S.ph === 'playing', { timeout: 20000 }); await wait(300);
const me = () => p.evaluate(() => { const s = window.__S, l = s.snaps.at(-1); return l.p.find((q) => q.n === s.you); });
const dbg = (o) => p.evaluate((o) => window.__S.ws.send(JSON.stringify({ t: 'dbg', ...o })), o);
await dbg({ op: 'pos', x: -3, y: 5 }); await wait(300);
const m0 = await me(); const j = await rect('#joystick');
await touch('touchStart', [j]); await touch('touchMove', [[j[0] + 40, j[1]]]); await wait(1000);
const m1 = await me(); await touch('touchEnd', []);
console.log('joystick moved player', (m1.x - m0.x).toFixed(2), 'units to the right', m1.x > m0.x + 2 ? 'OK' : 'FAIL');
await p.screenshot({ path: '/tmp/work/touch.png' });
await dbg({ op: 'stones', list: [{ n: 4, x: m1.x + 0.6, y: m1.y }] }); await wait(300);
const a = await rect('#btn-action'); await touch('touchStart', [a]); await wait(120); await touch('touchEnd', []); await wait(300);
const m2 = await me(); console.log('ACTION tap picked up the stone:', m2.c === 4 ? 'OK' : 'FAIL');
await b.close();
