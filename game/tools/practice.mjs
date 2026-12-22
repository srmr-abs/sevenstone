// Legacy tutorial protocol, in a phone-size browser: both roles, the coach steps, the finish box.
// Server: SS_DEBUG=1 SS_DUMB=1 PORT=3206 node server/index.js     node tools/practice.mjs 3206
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
await p.evaluate(async () => {
  const { sfx } = await import('/js/sfx.js');
  const r = window.__R, gesture = r.gestureFor, sound = sfx.gesture;
  window.bodyFrames = {};
  window.bodySounds = [];
  r.gestureFor = function (V, p, now) {
    const g = gesture.call(this, V, p, now);
    const key = `${p.tm}:${g.mood}:${g.pose}`;
    window.bodyFrames[key] = Math.max(window.bodyFrames[key] || 0, g.lift, Math.abs(g.tilt));
    return g;
  };
  sfx.gesture = (kind, e) => { window.bodySounds.push(kind); sound(kind, e); };
});
await p.screenshot({ path: `${out}/p0-menu.png` });
// ---------------- Striker practice
await tap('#btn-multi'); // unlock sound through a real tap
const practice = (role) => p.evaluate((role) => window.__S.ws.send(JSON.stringify({ t: 'practice', name: 'Learner', role })), role);
await practice('striker');
await p.waitForFunction(() => window.__S.ph === 'playing', { timeout: 15000 }); await wait(600);
let s = await state();
ok(s.roles.red === 'striker' && s.p.length === 4, 'striker practice: I am a Striker, 4 players (me, a helper, 2 bots)');
ok(s.time > 9000, 'no clock in practice');
ok((await p.evaluate(() => document.querySelector('#clock-time').textContent)) === 'PRACTICE', 'clock shows PRACTICE');
// the teammate bot plays too: it fetches a stone two ahead of the learner and waits with it, so steps 1 to 4 stay free
await p.waitForFunction(() => window.__S.snaps.at(-1)?.p.some((q) => q.n === 'Buddy Bot' && q.c === 5), { timeout: 40000 });
s = await state(); ok(s.tw.s.length === 0 && s.st.some((q) => q.n === 7) && s.me.c === 0, 'the teammate bot fetched stone 5 on its own and left stones 7 and 6 to the learner');
let c = await coach(); ok(c.show && c.s.startsWith('STEP 1 OF 5'), `coach step 1 shown: "${c.t.slice(0, 40)}…"`);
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
ok(await p.evaluate(() => window.bodyFrames['red:focus:carry1'] >= .1 &&
  window.bodyFrames['red:joy:cheer'] >= 18 && window.bodySounds.includes('hop')),
  'carrying leans forward and placing the stone triggers a raised-arm hop and a sound');
c = await coach(); ok(c.s.startsWith('STEP 4'), 'step 4 shown');
await p.screenshot({ path: `${out}/p2-striker-step4.png` });
await dbg({ op: 'tower', stones: [7, 6] }); await wait(900);
c = await coach(); ok(c.s.startsWith('STEP 5'), 'step 5: a teammate is frozen and must be thawed');
s = await state(); const buddy = s.p.find((q) => q.tm === 'red' && q.n !== s.me.n);
ok(buddy.fz > 0, 'the practice helper really turned to ice');
await dbg({ op: 'pos', x: buddy.x + 0.6, y: buddy.y }); await wait(300);
{ const k = await rect('#btn-action'); await touch('touchStart', [k]); await wait(2000); await touch('touchEnd', []); await wait(500); }
c = await coach(); ok(c.s === 'DONE!', 'all steps done after thawing: DONE box');
await wait(1500); let bx = await box(); ok(bx.on && bx.t === 'Well done!', 'the finish box opens');
await p.screenshot({ path: `${out}/p3-striker-done.png` });
await tap('#pr-go'); bx = await box(); ok(!bx.on, 'KEEP GOING closes the box and play continues');
// switch to defender through the box
await dbg({ op: 'time', v: 1 });   // no effect in practice (clock is huge) - just make sure nothing ends the practice
await wait(800); s = await state(); ok(s.ph === 'playing', 'practice never times out');
// ---------------- Defender practice (via Settings → Leave game)
await tap('#tb-settings'); await tap('#tb-leave'); await tap('#lv-go'); await wait(500);
ok(await p.evaluate(() => window.__S.screen === 's-home' && !document.body.classList.contains('practice')), 'leaving practice goes home');
await practice('defender');
await p.waitForFunction(() => window.__S.ph === 'playing', { timeout: 15000 }); await wait(600);
s = await state(); ok(s.roles.red === 'defender', 'defender practice: I am a Defender');
await p.evaluate(() => { window.__bk = false; setInterval(() => { if (window.__S.snaps.at(-1)?.p.some((q) => q.n === 'Buddy Bot' && q.ch > 0)) window.__bk = true; }, 40); });
const foes = s.p.filter((q) => q.tm === 'blue'); ok(foes.length === 2 && foes.every((q) => q.mv), 'both opposing Strikers immediately run toward their stones');
c = await coach(); ok(c.s.startsWith('STEP 1 OF 5'), 'defender coach step 1');
const fr = s.fr[0];
await dbg({ op: 'pos', x: fr.x + 0.8, y: fr.y });
await p.waitForFunction(() => document.querySelector('#coach .cs').textContent.startsWith('STEP 2'), { timeout: 2000 });
c = await coach(); ok(c.s.startsWith('STEP 2') && /TAP KICK/.test(c.t), 'next to a frisbee: step 2 (tap KICK = short kick)');
ok(await p.evaluate(() => getComputedStyle(document.querySelector('#btn-action')).display === 'none' && getComputedStyle(document.querySelector('#btn-kick')).display !== 'none'), 'Defenders do not see the stone ACTION button, they see KICK');
await tap('#btn-kick');
await p.waitForFunction(() => window.__S.cf.nudged, { timeout: 3000 });
await p.waitForFunction(() => document.querySelector('#coach .cs').textContent.startsWith('STEP 3'), { timeout: 2000 });
s = await state(); { const f2 = s.fr[0]; ok(Math.hypot(f2.x - fr.x, f2.y - fr.y) > 0.3, 'a KICK tap moved the frisbee a short way'); await dbg({ op: 'pos', x: f2.x + 0.8, y: f2.y }); await wait(100); }
c = await coach(); ok(c.s.startsWith('STEP 3'), 'then: hold KICK');
const k = await rect('#btn-kick');
await touch('touchStart', [k]);
await p.waitForFunction(() => {
  const s = window.__S, m = s.snaps.at(-1);
  return m?.p.some((q) => q.n === s.you && q.ch >= .75) && [7, 6].every((n) => m.p.some((q) => q.tm === 'blue' && q.mv && q.c === n));
}, { timeout: 5000 });
c = await coach(); ok(c.s.startsWith('STEP 4'), 'holding KICK: step 4 (let go) while both Strikers carry stones');
const shot = await p.evaluate(async () => {
  const { C } = await import('/shared/constants.js');
  const s = window.__S, m = s.snaps.at(-1), disc = m.fr[0];
  const runner = m.p.find((q) => q.tm === 'blue' && q.mv && q.c === 7);
  const me = m.p.find((q) => q.n === s.you);
  const speed = C.KICK_MIN + (C.KICK_MAX - C.KICK_MIN) * me.ch;
  const vx = Math.cos(runner.f) * C.SPEED_CARRY * .60, vy = Math.sin(runner.f) * C.SPEED_CARRY * .60;
  for (let t = .03; t < 1.5; t += .02) {
    const dx = runner.x + vx * (t + .10) - disc.x, dy = runner.y + vy * (t + .10) - disc.y;
    if (speed * t - .5 * C.FRICTION * t * t >= Math.hypot(dx, dy)) return { a: Math.atan2(dy, dx), name: runner.n };
  }
});
await touch('touchMove', [[k[0] + 46 * Math.cos(shot.a), k[1] + 46 * Math.sin(shot.a)]]);
await p.waitForFunction((a) => {
  const s = window.__S, me = s.snaps.at(-1).p.find((q) => q.n === s.you);
  return Math.cos(a - me.a) > .998;
}, { timeout: 2000 }, shot.a);
await touch('touchEnd', []);
await p.waitForFunction(() => window.__S.cf.kicked, { timeout: 4000 });
await p.waitForFunction(() => window.__S.cf.froze, { timeout: 4000 });
s = await state(); ok(s.p.some((q) => q.n === shot.name && q.fz > 0 && !q.c), 'a real aimed kick froze the moving builder and made it drop its stone');
await p.waitForFunction(() => window.bodyFrames['blue:shock:crouch'] > .15, { timeout: 2000 });
ok(await p.evaluate(() => {
  const s = window.__S, g = window.bodyFrames;
  return g['red:focus:crouch'] >= .2 && 'red:focus:kick' in g && window.__R.reactions.get(s.you)?.mood === 'joy' &&
    window.bodySounds.includes('flinch');
}), 'the kicker braces and follows through; the frozen bot recoils into a huddle with a little sound');
c = await coach(); ok(c.s === 'DONE!', 'defender goal reached');
await p.waitForFunction(() => window.__bk, { timeout: 25000 });
ok(await p.evaluate(() => window.__bk), 'the teammate bot kicked too (it winds up a kick on a disc the learner is not using)');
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
