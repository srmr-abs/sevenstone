// Practice mode, in a phone-size browser: both roles, the coach steps, the finish box.
// Server: SS_DEBUG=1 PORT=3206 node server/index.js     node tools/practice.mjs 3206
import puppeteer from 'puppeteer-core';
const port = process.argv[2] || 3206, out = '/tmp/work/shots';
const b = await puppeteer.launch({ executablePath: '/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage(); await p.setViewport({ width: 844, height: 390, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
p.on('console', (m) => (m.type() === 'error' || /sound|music/i.test(m.text())) && console.log('CONSOLE', m.type(), m.text()));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const cdp = await p.createCDPSession();
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
let fails = 0; const ok = (c, m) => { if (!c) fails++; console.log(c ? 'ok  :' : 'FAIL:', m); };
const rect = (sel) => p.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, sel);
const tap = async (sel) => { const c = await rect(sel); await touch('touchStart', [c]); await touch('touchEnd', []); await wait(350); };
const dbg = (o) => p.evaluate((o) => window.__S.ws.send(JSON.stringify({ t: 'dbg', ...o })), o);
const coach = () => p.evaluate(() => { const c = document.querySelector('#coach'); return { show: c.classList.contains('show'), s: c.querySelector('.cs').textContent, t: c.querySelector('.ct').textContent }; });
const box = () => p.evaluate(() => ({ on: document.querySelector('#pr-box').classList.contains('on'), t: document.querySelector('#pr-title').textContent }));
const state = () => p.evaluate(() => { const s = window.__S, m = s.snaps.at(-1); return m ? { ph: m.ph, roles: m.roles, me: m.p.find((q) => q.n === s.you), p: m.p, st: m.st, tw: m.tw, fr: m.fr, time: m.time } : null; });

await p.goto(`http://localhost:${port}/?dev`, { waitUntil: 'networkidle0' });
await p.screenshot({ path: `${out}/p0-menu.png` });
// ---------------- Striker practice
await tap('#btn-prac-s');
await p.waitForFunction(() => window.__S.ph === 'playing', { timeout: 15000 }); await wait(600);
let s = await state();
ok(s.roles.red === 'striker' && s.p.length === 4, 'striker practice: I am a Striker, 4 players (me, a helper, 2 bots)');
ok(s.time > 9000, 'no clock in practice');
ok((await p.evaluate(() => document.querySelector('#clock-time').textContent)) === 'PRACTICE', 'clock shows PRACTICE');
let c = await coach(); ok(c.show && c.s.startsWith('STEP 1 OF 4'), `coach step 1 shown: "${c.t.slice(0, 40)}…"`);
await p.screenshot({ path: `${out}/p1-striker-step1.png` });
const seven = s.st.find((q) => q.n === 7);
await dbg({ op: 'pos', x: seven.x + 0.4, y: seven.y }); await wait(500);
c = await coach(); ok(c.s.startsWith('STEP 2'), 'walking up to stone 7 moves to step 2');
await tap('#btn-action'); await wait(300);
s = await state(); ok(s.me.c === 7, 'ACTION picked it up');
c = await coach(); ok(c.s.startsWith('STEP 3'), 'step 3: carry it to the ring');
await dbg({ op: 'pos', x: 0, y: 1.6 }); await wait(400);
{ const k = await rect('#btn-action'); await touch('touchStart', [k]); await wait(1500); await touch('touchEnd', []); await wait(400); }
s = await state(); ok(s.tw.s[0] === 7, `holding ACTION placed stone 7 (tower ${JSON.stringify(s.tw.s)})`);
c = await coach(); ok(c.s.startsWith('STEP 4'), 'step 4 shown');
await p.screenshot({ path: `${out}/p2-striker-step4.png` });
await dbg({ op: 'tower', stones: [7, 6] }); await wait(900);
c = await coach(); ok(c.s === 'DONE!', 'all steps done: DONE box');
await wait(1500); let bx = await box(); ok(bx.on && bx.t === 'Well done!', 'the finish box opens');
await p.screenshot({ path: `${out}/p3-striker-done.png` });
await tap('#pr-go'); bx = await box(); ok(!bx.on, 'KEEP GOING closes the box and play continues');
// switch to defender through the box
await dbg({ op: 'time', v: 1 });   // no effect in practice (clock is huge) - just make sure nothing ends the practice
await wait(800); s = await state(); ok(s.ph === 'playing', 'practice never times out');
// ---------------- Defender practice (via Settings → Leave game)
await tap('#tb-settings'); await tap('#tb-leave'); await tap('#lv-go'); await wait(500);
ok(await p.evaluate(() => window.__S.screen === 's-create' && !document.body.classList.contains('practice')), 'leaving practice goes home');
await tap('#btn-prac-d');
await p.waitForFunction(() => window.__S.ph === 'playing', { timeout: 15000 }); await wait(600);
s = await state(); ok(s.roles.red === 'defender', 'defender practice: I am a Defender');
const foes = s.p.filter((q) => q.tm === 'blue'); ok(foes.length === 2 && foes.every((q) => Math.hypot(q.x, q.y) > 6 && q.x > 5), 'two Strikers stand as targets');
c = await coach(); ok(c.s.startsWith('STEP 1 OF 4'), 'defender coach step 1');
const fr = s.fr[0];
await dbg({ op: 'pos', x: fr.x - 0.8, y: fr.y }); await wait(500);
c = await coach(); ok(c.s.startsWith('STEP 2'), 'next to a frisbee: step 2 (hold KICK)');
const k = await rect('#btn-kick');
await touch('touchStart', [k]); await wait(400);
c = await coach(); ok(c.s.startsWith('STEP 3'), 'holding KICK: step 3 (let go)');
await p.screenshot({ path: `${out}/p4-defender-step3.png` });
await touch('touchEnd', []); await wait(400);
c = await coach(); ok(c.s.startsWith('STEP 4'), 'after the kick: step 4 (freeze a Striker)');
// stage a certain hit
await dbg({ op: 'frisbee', x: foes[0].x - 4, y: foes[0].y, vx: 9, vy: 0 }); await wait(1200);
s = await state(); ok(s.p.filter((q) => q.tm === 'blue').some((q) => q.fz > 0), 'a fast frisbee froze a Striker');
c = await coach(); ok(c.s === 'DONE!', 'defender goal reached');
await wait(1500); bx = await box(); ok(bx.on && bx.t === 'Well done!', 'finish box');
await p.screenshot({ path: `${out}/p5-defender-done.png` });
// TRY STRIKER from the box
await tap('#pr-other'); await p.waitForFunction(() => window.__S.ph === 'playing' && window.__S.practice === 'striker', { timeout: 15000 });
s = await state(); ok(s.roles.red === 'striker', 'TRY STRIKER switches the role');
// finish the round: total freeze of everybody on my side -> end box
await dbg({ op: 'tower', stones: [7, 6, 5, 4, 3, 2, 1] });
await p.waitForFunction(() => document.querySelector('#pr-title').textContent === 'Tower built!', { timeout: 15000 }).catch(() => {});
bx = await box(); ok(bx.on && bx.t === 'Tower built!', `a built tower ends the practice with a box ("${bx.t}")`);
await tap('#pr-go'); await p.waitForFunction(() => window.__S.ph === 'playing' || window.__S.ph === 'countdown', { timeout: 15000 });
ok(await p.evaluate(() => !document.querySelector('#pr-box').classList.contains('on')), 'PRACTICE AGAIN starts a fresh round');
await b.close(); console.log(fails ? `${fails} FAILED` : 'all ok'); process.exit(fails ? 1 : 0);
