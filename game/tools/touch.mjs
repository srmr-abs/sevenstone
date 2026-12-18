// Mobile landscape touch test (joystick + ACTION). node tools/touch.mjs [port]
import assert from 'node:assert/strict';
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
await p.tap('#btn-multi');
let c = await rect('#btn-create'); await touch('touchStart', [c]); await touch('touchEnd', []); await wait(400);
c = await rect('#btn-join-admin'); await touch('touchStart', [c]); await touch('touchEnd', []); await wait(400);
if ((await p.evaluate(() => window.__S.team)) !== 'red') { c = await rect('#btn-switch'); await touch('touchStart', [c]); await touch('touchEnd', []); await wait(300); }
for (let i = 0; i < 5; i++) { c = await rect('#btn-bot'); await touch('touchStart', [c]); await touch('touchEnd', []); await wait(100); }
c = await rect('#btn-start'); await touch('touchStart', [c]); await touch('touchEnd', []);
await p.waitForFunction(() => window.__S.ph === 'playing', { timeout: 20000 }); await wait(300);
const me = () => p.evaluate(() => { const s = window.__S, l = s.snaps.at(-1); return l.p.find((q) => q.n === s.you); });
const dbg = (o) => p.evaluate((o) => window.__S.ws.send(JSON.stringify({ t: 'dbg', ...o })), o);
await dbg({ op: 'pos', x: -3, y: 5 }); await wait(300);
const m0 = await me(); const home = await rect('#joystick');
await touch('touchStart', [home]);
await touch('touchMove', [[home[0] + 40, home[1]]]); await wait(1000);
assert.deepEqual(await rect('#joystick'), home, 'the base stays fixed while the knob moves');
const m1 = await me(); await touch('touchEnd', []); await wait(100);
assert.deepEqual(await rect('#joystick'), home);
assert.ok(m1.x > m0.x + 2, 'the joystick moves the player to the right');
await p.screenshot({ path: '/tmp/work/touch.png' });
await p.waitForFunction(() => window.__S.snaps.at(-1)?.p.find((p) => p.n === window.__S.you)?.mv === 0);
const stopped = await me();
await dbg({ op: 'stones', list: [{ n: 4, x: stopped.x + 0.6, y: stopped.y }] });
await p.waitForFunction(() => window.__S.snaps.at(-1)?.p.find((p) => p.n === window.__S.you)?.j === 1);
const a = await rect('#btn-action'); await touch('touchStart', [a]); await wait(120); await touch('touchEnd', []); await wait(300);
const m2 = await me(); assert.equal(m2.c, 4, 'ACTION picks up the stone');
console.log('OK: the fixed joystick moves the player and ACTION still picks up a stone');
await b.close();
