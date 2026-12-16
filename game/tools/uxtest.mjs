// Play-feel checks in a phone-size browser: drag-to-aim KICK, kick aim line, danger glow, sound / leave buttons.
// Server: SS_DEBUG=1 SS_DUMB=1 SS_FIRST=blue PORT=3204 node server/index.js   (Red = Defenders)   node tools/uxtest.mjs 3204
import puppeteer from 'puppeteer-core';
const port = process.argv[2] || 3204, out = '/tmp/work/shots';
const b = await puppeteer.launch({ executablePath: '/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const p = await b.newPage(); await p.setViewport({ width: 844, height: 390, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const cdp = await p.createCDPSession();
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
let fails = 0; const ok = (c, m) => { if (!c) fails++; console.log(c ? 'ok  :' : 'FAIL:', m); };
await p.goto(`http://localhost:${port}/?dev`, { waitUntil: 'networkidle0' });
const rect = (sel) => p.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, sel);
const tap = async (sel) => { const c = await rect(sel); await touch('touchStart', [c]); await touch('touchEnd', []); await wait(350); };
await tap('#btn-create'); await tap('#btn-join-admin');
if ((await p.evaluate(() => window.__S.team)) !== 'red') await tap('#btn-switch');
for (let i = 0; i < 5; i++) { await tap('#btn-bot'); }
await tap('#btn-start');
await p.waitForFunction(() => window.__S.ph === 'playing', { timeout: 20000 }); await wait(500);
const dbg = (o) => p.evaluate((o) => window.__S.ws.send(JSON.stringify({ t: 'dbg', ...o })), o);
const role = await p.evaluate(() => window.__S.snaps.at(-1).roles[window.__S.team]); ok(role === 'defender', 'I am a Defender');
ok(await p.evaluate(() => document.querySelector('#hint').classList.contains('show')), 'a role hint is shown when play starts');
// --- drag the KICK button to the LEFT: the aim must turn left, a release kicks the frisbee left
await dbg({ op: 'pos', x: 9, y: 6 }); await dbg({ op: 'frisbee', x: 10, y: 6, vx: 0, vy: 0 }); await wait(500);
const k = await rect('#btn-kick');
await touch('touchStart', [k]); await wait(300); await touch('touchMove', [[k[0] - 30, k[1]]]); await wait(500);
const aim = await p.evaluate(() => window.__R && document.querySelector('#kick-label').textContent);
const L = await p.evaluate(() => { const s = window.__S; const m = s.snaps.at(-1).p.find((q) => q.n === s.you); return { a: m.a, kh: m.kh, ch: m.ch }; });
ok(L.kh === 1 && Math.cos(L.a) < -0.9, `KICK drag aims left (server aim ${L.a.toFixed(2)} rad)`);
await p.screenshot({ path: `${out}/u1-drag-aim.png` });
await touch('touchEnd', []); await wait(400);
const f = await p.evaluate(() => window.__S.snaps.at(-1).fr.map((q) => ({ x: q.x, vx: q.vx, h: q.h })));
ok(f.some((q) => q.vx < -2 || q.x < 8.5), 'releasing KICK sends the frisbee left');
await p.screenshot({ path: `${out}/u2-frisbee-danger.png` });
// --- buttons
await tap('#tb-sound'); ok(await p.evaluate(() => localStorage.getItem('ss_mute')) === '1', 'sound button mutes');
await tap('#tb-sound'); ok(await p.evaluate(() => localStorage.getItem('ss_mute')) === '0', 'sound button un-mutes');
await tap('#tb-leave'); ok(await p.evaluate(() => document.querySelector('#leave-box').classList.contains('on')), 'Leave asks first');
await tap('#lv-stay'); ok(await p.evaluate(() => !document.querySelector('#leave-box').classList.contains('on')), 'STAY closes it and the game goes on');
await tap('#tb-leave'); await tap('#lv-go'); await wait(400);
console.log('screen', await p.evaluate(() => window.__S.screen + ' ' + window.__S.ph)); ok(await p.evaluate(() => window.__S.screen === 's-create'), 'LEAVE goes back to the start screen');
await b.close(); console.log(fails ? `${fails} FAILED` : 'all ok'); process.exit(fails ? 1 : 0);
