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
await tap('#btn-multi'); await tap('#btn-create'); await tap('#btn-join-admin');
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
// --- settings and controls help
const open = (id) => p.$eval(id, (e) => e.classList.contains('on'));
ok(await p.$eval('#tb-settings', (e) => { const r = e.getBoundingClientRect(), c = document.querySelector('#clock').getBoundingClientRect(); return innerWidth - r.right < 24 && r.top < 24 && r.width >= 43.9 && c.right < r.left; }), 'gear is at the top-right edge, large enough to tap, with no clock overlap');
await p.keyboard.down('ArrowRight');
await tap('#tb-settings');
const movement = () => p.evaluate(async () => { const { Input } = await import('/js/input.js'); return [Input.mx, Input.my, Input.act, Input.kick]; });
ok(await open('#settings-box') && String(await movement()) === '0,0,false,false', 'opening Settings releases held movement');
await p.keyboard.up('ArrowRight');
await tap('#tb-sound'); ok(await p.$eval('#tb-sound', (e) => e.getAttribute('aria-pressed') === 'false' && localStorage.getItem('ss_mute') === '1'), 'Sound shows Off and persists mute');
await tap('#tb-sound'); ok(await p.$eval('#tb-sound', (e) => e.getAttribute('aria-pressed') === 'true' && localStorage.getItem('ss_mute') === '0'), 'Sound shows On and unmutes');
await p.screenshot({ path: `${out}/settings-phone.png` });
await tap('#tb-help');
ok(await open('#controls-box') && !await open('#settings-box') && await p.$eval('#controls-box', (e) => ['WASD', 'Space', 'KICK', 'Defender', 'Striker'].every((t) => e.textContent.includes(t))), 'Help explains touch and keyboard controls for both roles');
await p.keyboard.down('ArrowRight'); ok(String(await movement()) === '0,0,false,false', 'game input stays blocked while reading Help'); await p.keyboard.up('ArrowRight');
await p.setViewport({ width: 568, height: 320, isMobile: true, hasTouch: true });
ok(await p.$eval('#controls-box .box', (e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; }), 'Help fits a small landscape phone');
await p.screenshot({ path: `${out}/help-small-phone.png` });
await p.keyboard.press('Escape'); ok(await open('#settings-box'), 'Escape returns from Help to Settings');
await tap('#tb-help'); await tap('#help-resume'); ok(!await open('#controls-box') && await p.evaluate(() => window.__S.ph === 'playing'), 'Resume returns to the same round');
await p.evaluate(async () => {
  const { sfx } = await import('/js/sfx.js'), play = sfx.step;
  window.testSteps = 0; sfx.step = (...args) => { window.testSteps++; play(...args); };
});
await dbg({ op: 'pos', x: 9, y: 6 }); await wait(300);
await p.keyboard.down('ArrowRight'); ok((await movement())[0] === 1, 'game input works again after Resume');
await wait(850); await p.keyboard.up('ArrowRight');
ok(await p.evaluate(() => window.testSteps >= 2), 'running plays steps as the player travels');
const wall = await p.evaluate(async () => (await import('/shared/constants.js')).C.AX);
await dbg({ op: 'pos', x: wall, y: 6 }); await wait(350);
const stepsAtWall = await p.evaluate(() => window.testSteps);
await p.keyboard.down('ArrowRight'); await wait(850); await p.keyboard.up('ArrowRight');
ok(await p.evaluate(() => window.testSteps) === stepsAtWall, 'holding movement against a wall does not play steps');
await tap('#tb-settings'); await tap('#tb-leave'); ok(await open('#leave-box'), 'Leave asks first');
await tap('#lv-stay'); ok(!await open('#leave-box'), 'STAY closes it and the game goes on');
await tap('#tb-leave'); await tap('#lv-go'); await wait(400);       // STAY returned to Settings, so Leave is right there
console.log('screen', await p.evaluate(() => window.__S.screen + ' ' + window.__S.ph)); ok(await p.evaluate(() => window.__S.screen === 's-home'), 'LEAVE goes back to the start screen');
await b.close(); console.log(fails ? `${fails} FAILED` : 'all ok'); process.exit(fails ? 1 : 0);
