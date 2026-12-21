// Playtest-feedback checks in a real browser: role badge, edit-only names, short room codes, touch camera zone,
// tap-to-place auto-hold, NUDGE / hidden buttons, keyboard fine aim, desktop touch-overlay hiding, zoom, host remove.
// Server: SS_DEBUG=1 SS_DUMB=1 SS_FIRST=blue PORT=3216 node server/index.js      node tools/feedback.mjs 3216
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';

const port = process.argv[2] || 3216;
const b = await puppeteer.launch({ executablePath: '/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-gpu'] });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];
const open = async (viewport, path = '/?dev') => {
  const p = await b.newPage(); p.setDefaultTimeout(20000);
  p.on('pageerror', (e) => errors.push(e.message));
  await p.setViewport(viewport);
  await p.goto(`http://localhost:${port}${path}`, { waitUntil: 'networkidle0' });
  await p.waitForFunction(() => window.__S.ws?.readyState === WebSocket.OPEN);
  return p;
};
const dbg = (p, o) => p.evaluate((o) => window.__S.ws.send(JSON.stringify({ t: 'dbg', ...o })), o);
const center = (p, sel) => p.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
const playing = (p) => p.waitForFunction(() => window.__S.ph === 'playing', { timeout: 30000 });
const phone = { width: 844, height: 390, isMobile: true, hasTouch: true, deviceScaleFactor: 1 };
const viewWidth = (p) => p.evaluate(async () => { const v = (await import('/js/render.js')).viewRect(); return v.x1 - v.x0; });

try {
  // ------------------------------------------------------------- names, codes, lobby (phone)
  const s = await open(phone);
  const name0 = await s.$eval('#in-create-name', (e) => e.value);
  await s.click('#btn-multi');
  assert.equal(await s.$eval('#in-create-name', (e) => e.readOnly), true, 'the name box starts read-only');
  await s.mouse.click(...await center(s, '#in-create-name'));
  assert.notEqual(await s.evaluate(() => document.activeElement?.id), 'in-create-name', 'clicking the name box alone does not focus it (no cursor, no keyboard)');
  assert.equal(await s.$eval('#in-create-name', (e) => e.readOnly), true);
  await s.click('[data-edit=in-create-name]');
  assert.equal(await s.$eval('#in-create-name', (e) => !e.readOnly && document.activeElement === e), true, 'the pencil makes it editable and focuses it');
  await s.keyboard.type('Snow Pilot'); await s.keyboard.press('Enter');
  assert.equal(await s.$eval('#in-create-name', (e) => e.readOnly), true, 'Enter finishes editing');
  await s.click('#btn-havecode');
  assert.equal(await s.$eval('#in-join-name', (e) => e.value), 'Snow Pilot', 'the join screen reuses the chosen name instead of asking again');
  const chosen = await s.$eval('#in-join-name', (e) => e.value);
  await s.click('#btn-join-back');
  console.log(`OK: name starts as "${name0}", is edit-only via the pencil and carries to the join screen`);

  await s.click('#btn-create'); await s.waitForSelector('#btn-join-admin', { visible: true });
  assert.equal(await s.$eval('#created-name', (e) => e.value), chosen);
  await s.click('#btn-join-admin'); await s.waitForSelector('#btn-start', { visible: true });
  assert.match(await s.$eval('#lobby-kicker', (e) => e.textContent), new RegExp(`Playing as ${chosen}`));
  assert.ok(await s.$eval('#btn-lobby-leave', (e) => { const r = e.getBoundingClientRect(); return r.width > 40 && r.bottom <= innerHeight; }), 'a labelled Leave room button is visible');
  if ((await s.evaluate(() => window.__S.team)) !== 'blue') { await s.click('#btn-switch'); await s.waitForFunction(() => window.__S.team === 'blue'); }
  const code = await s.evaluate(() => window.__S.code);
  console.log('OK: lobby shows who you are and has a labelled Leave room button');

  // a guest joins with only the four digits; the host removes them with two taps
  const g = await open({ width: 1280, height: 720 }, '/');
  await g.click('#btn-multi'); await g.click('#btn-havecode');
  await g.type('#in-join-code', code.slice(4)); await g.click('#btn-join');
  await g.waitForSelector('#code-chip', { visible: true });
  assert.equal(await g.$eval('#lobby-code', (e) => e.textContent), code, 'typing just the digits joined the room; the lobby shows the full code');
  const guest = await g.evaluate(() => window.__S.you);
  await s.waitForSelector(`[data-kick="${guest}"]`);
  await s.evaluate((n) => document.querySelector(`[data-kick="${n}"]`).click(), guest);
  assert.equal(await s.$eval(`[data-kick="${guest}"]`, (e) => e.textContent), 'Remove?', 'the first tap only arms the remove button');
  await s.evaluate((n) => document.querySelector(`[data-kick="${n}"]`).click(), guest);
  await g.waitForFunction(() => window.__S.screen === 's-home');
  assert.match(await g.$eval('#toast', (e) => e.textContent), /removed you/);
  await g.click('#btn-multi'); await g.click('#btn-havecode');
  assert.equal(await g.$eval('#in-join-name', (e) => e.value), guest, 'a removed player keeps their name; leaving a room does not re-roll it');
  await g.$eval('#in-join-code', (e) => { e.value = ''; }); await g.type('#in-join-code', code); await g.click('#btn-join');
  await g.waitForFunction(() => /removed/.test(document.querySelector('#err-join-name').textContent));
  await g.close();
  console.log('OK: digits-only codes work; the host removes a player with two taps and they cannot walk straight back in');

  for (let i = 0; i < 5; i++) { await s.click('#btn-bot'); await wait(80); }
  await s.click('#btn-start'); await playing(s); await wait(1000);

  // ------------------------------------------------------------- Striker on a phone
  const info = await s.evaluate(() => ({ role: window.__S.snaps.at(-1).roles[window.__S.team], badge: document.querySelector('#role-badge').hidden ? '' : document.querySelector('#role-badge').textContent }));
  assert.equal(info.role, 'striker');
  assert.ok(/STRIKER/.test(info.badge) && /BLUE TEAM/.test(info.badge), `role badge shows team and role (${info.badge})`);
  assert.equal(await s.evaluate(() => getComputedStyle(document.querySelector('#btn-nudge')).display), 'none', 'Strikers have no NUDGE button');
  assert.notEqual(await s.evaluate(() => getComputedStyle(document.querySelector('#btn-action')).display), 'none');
  console.log('OK: the badge names the team and the role; the buttons match the role');

  const cdp = await s.createCDPSession();
  const touch = (type, pts = []) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
  const homeHidden = () => s.$eval('#camera-home', (e) => e.hidden);
  await dbg(s, { op: 'pos', x: -10, y: 4 }); await wait(400);
  await touch('touchStart', [[420, 340, 1]]);                       // low on the screen, near the controls
  for (let x = 400; x > 250; x -= 30) await touch('touchMove', [[x, 340, 1]]);
  await touch('touchEnd'); await wait(150);
  assert.equal(await homeHidden(), true, 'a swipe in the lower part of the screen does NOT move the camera');
  await touch('touchStart', [[420, 90, 1]]);
  for (let x = 400; x > 250; x -= 30) await touch('touchMove', [[x, 90, 1]]);
  await touch('touchEnd'); await wait(150);
  assert.equal(await homeHidden(), false, 'a swipe in the top part of the screen pans the camera');
  await s.click('#camera-home');
  console.log('OK: camera swipes work only in the upper part of a touch screen; the controls area never pans');

  // tap-to-place: carry stone 7 into the ring, one quick tap on ACTION finishes the placing
  await dbg(s, { op: 'pos', x: 0, y: 1.5 }); await dbg(s, { op: 'carry', n: 7 }); await wait(500);
  const act = await center(s, '#btn-action');
  await touch('touchStart', [[...act, 1]]); await wait(70); await touch('touchEnd');
  await s.waitForFunction(() => window.__S.snaps.at(-1).tw.s[0] === 7, { timeout: 4000 });
  console.log('OK: a quick tap on ACTION in the ring places the stone (the game keeps holding for you)');
  // a real early release still cancels
  await dbg(s, { op: 'carry', n: 6 }); await wait(400);
  await touch('touchStart', [[...act, 1]]); await wait(500); await touch('touchEnd'); await wait(1500);
  assert.equal(await s.evaluate(() => window.__S.snaps.at(-1).tw.s.length), 1, 'letting go halfway cancels the placing');
  console.log('OK: releasing after a real hold still cancels');

  // zoom out
  const normal = await viewWidth(s);
  await s.click('#tb-zoom'); await wait(200);
  const wide = await viewWidth(s);
  assert.ok(wide > normal * 1.1, `zoom out shows more of the arena (${wide.toFixed(1)} vs ${normal.toFixed(1)})`);
  await s.click('#tb-zoom'); await s.click('#tb-zoom'); await wait(200);
  assert.ok(Math.abs((await viewWidth(s)) - normal) < 0.1, 'the third tap returns to the normal view');
  console.log('OK: the zoom button widens the view and cycles back');
  await s.close();

  // ------------------------------------------------------------- Defender on a desktop
  const d = await open({ width: 1280, height: 720 });
  await d.click('#btn-multi'); await d.click('#btn-create'); await d.waitForSelector('#btn-join-admin', { visible: true }); await d.click('#btn-join-admin');
  await d.waitForSelector('#btn-start', { visible: true });
  if ((await d.evaluate(() => window.__S.team)) !== 'red') { await d.click('#btn-switch'); await d.waitForFunction(() => window.__S.team === 'red'); }
  for (let i = 0; i < 5; i++) { await d.click('#btn-bot'); await wait(80); }
  await d.click('#btn-start'); await playing(d); await wait(1000);
  const dinfo = await d.evaluate(() => ({ role: window.__S.snaps.at(-1).roles[window.__S.team], badge: document.querySelector('#role-badge').textContent, joy: getComputedStyle(document.querySelector('#joystick')).display, btns: getComputedStyle(document.querySelector('#btns')).display }));
  assert.equal(dinfo.role, 'defender'); assert.ok(/DEFENDER/.test(dinfo.badge) && /RED TEAM/.test(dinfo.badge));
  assert.equal(dinfo.joy, 'none', 'the touch stick is hidden on a keyboard-and-mouse desktop'); assert.equal(dinfo.btns, 'none');
  await d.click('#tb-settings');
  await d.click('#tb-touch'); assert.equal(await d.evaluate(() => getComputedStyle(document.querySelector('#joystick')).display), 'block', 'Settings can bring the touch controls back');
  await d.click('#tb-touch'); await d.click('#tb-close');
  console.log('OK: desktop hides the touch overlay by default and Settings can toggle it');

  // keyboard fine aim: hold K, turn with the right arrow, release
  await dbg(d, { op: 'pos', x: 9, y: 6 }); await dbg(d, { op: 'frisbee', x: 10, y: 6, vx: 0, vy: 0 }); await wait(600);
  await d.keyboard.down('KeyK'); await wait(200);
  const a0 = await d.evaluate(async () => { const { Input } = await import('/js/input.js'); return Input.curAim; });
  await d.keyboard.down('ArrowRight'); await wait(450); await d.keyboard.up('ArrowRight');
  const aim = await d.evaluate(async () => { const { Input } = await import('/js/input.js'); return Input.aim; });
  const turn = Math.abs(Math.atan2(Math.sin(aim - a0), Math.cos(aim - a0)));
  assert.ok(turn > 0.7 && turn < 1.6, `holding ArrowRight turns the aim smoothly (${turn.toFixed(2)} rad in 0.45 s)`);
  await d.keyboard.up('KeyK'); await wait(400);
  assert.ok(await d.evaluate(() => window.__S.snaps.at(-1).fr.some((f) => Math.hypot(f.vx, f.vy) > 1)), 'the kick fired');
  console.log(`OK: keyboard fine aim turned ${turn.toFixed(2)} rad without the mouse`);

  // NUDGE with the N key: short, harmless
  await dbg(d, { op: 'pos', x: 9, y: -6 }); await dbg(d, { op: 'frisbee', x: 9.9, y: -6, vx: 0, vy: 0 }); await wait(800);
  const near = (m) => m.fr.map((f) => [f.x, f.y]).sort((a, c) => Math.hypot(a[0] - 9.9, a[1] + 6) - Math.hypot(c[0] - 9.9, c[1] + 6))[0];
  const f0 = await d.evaluate(`(${near})(window.__S.snaps.at(-1))`);
  await d.keyboard.down('KeyN'); await wait(80); await d.keyboard.up('KeyN'); await wait(1800);
  const f1 = await d.evaluate(`(${near})(window.__S.snaps.at(-1))`);
  const moved = Math.hypot(f1[0] - f0[0], f1[1] - f0[1]);
  assert.ok(moved > 0.5 && moved < 1.6, `N nudges a frisbee about one unit (${moved.toFixed(2)})`);
  await d.keyboard.press('KeyZ'); assert.ok(await d.evaluate(() => document.querySelector('#tb-zoom').classList.contains('on')), 'Z zooms out');
  console.log('OK: N nudges a frisbee a short step; Z zooms out');
  await d.close();
  assert.deepEqual(errors, [], 'no page errors');
  console.log('all ok');
} catch (e) { console.error(e); process.exitCode = 1; } finally { await b.close(); }
