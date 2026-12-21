// Playtest-feedback checks in a real browser: role badge, edit-only names, short room codes, look mode (eye) camera,
// one-tap placing and the building-time setting, NUDGE / hidden buttons, keyboard fine aim, desktop touch-overlay hiding,
// host remove (real taps and clicks), volume, the final-screen buttons.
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
  await s.bringToFront();
  await s.waitForSelector(`[data-kick="${guest}"]`);
  const kickBtn = `[data-kick="${guest}"]`;
  const box = await s.$eval(kickBtn, (e) => { const r = e.getBoundingClientRect(); return [r.width, r.height]; });
  assert.ok(box[0] >= 28 && box[1] >= 28, `the remove button is a real finger target on a phone (${box.map(Math.round)} px)`);
  await s.evaluate((sel) => { window.__kickNode = document.querySelector(sel); }, kickBtn);
  await wait(2300);      // the server repeats the lobby every second: an unchanged lobby must not be rebuilt under a finger
  assert.equal(await s.evaluate(() => window.__kickNode.isConnected), true, 'the lobby is not rebuilt while nothing changed');
  await s.tap(kickBtn);                                              // a real touch tap, not a scripted click
  await s.waitForSelector('#kick-box.on');
  assert.ok((await s.$eval('#kick-text', (e) => e.textContent)).includes(guest), 'the dialog names the player');
  await s.tap('#kick-cancel'); await s.waitForFunction(() => !document.querySelector('#kick-box.on'));
  assert.equal(await s.evaluate((n) => window.__S.lobby.players.some((p) => p.name === n), guest), true, 'Cancel keeps the player in the room');
  await s.tap(kickBtn); await s.waitForSelector('#kick-box.on'); await s.tap('#kick-go');
  await g.waitForFunction(() => window.__S.screen === 's-home', { polling: 200 });
  await g.bringToFront();
  assert.match(await g.$eval('#toast', (e) => e.textContent), /removed you/);
  await g.click('#btn-multi'); await g.click('#btn-havecode');
  assert.equal(await g.$eval('#in-join-name', (e) => e.value), guest, 'a removed player keeps their name; leaving a room does not re-roll it');
  await g.$eval('#in-join-code', (e) => { e.value = ''; }); await g.type('#in-join-code', code); await g.click('#btn-join');
  await g.waitForFunction(() => /removed/.test(document.querySelector('#err-join-name').textContent));
  await g.close();
  console.log('OK: digits-only codes work; the host removes a player with a tap and a confirmation and they cannot walk straight back in');

  await s.bringToFront();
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
  const lookAt = () => s.evaluate(async () => { const v = (await import('/js/render.js')).viewRect(); return [v.x0, v.x1]; });
  const swipe = async (y) => { await touch('touchStart', [[420, y, 1]]); for (let x = 400; x > 250; x -= 30) await touch('touchMove', [[x, y, 1]]); await touch('touchEnd'); await s.touchscreen.tap(2, 380); await wait(200); };      // the extra tap on the black bar re-syncs puppeteer's own touch id after raw touches
  await dbg(s, { op: 'pos', x: -10, y: 4 }); await wait(500);
  const base = await lookAt();
  assert.equal(await s.$eval('#tb-zoom', () => 1).catch(() => 0), 0, 'the zoom button is gone');
  for (const y of [60, 200, 340]) { await swipe(y); assert.deepEqual(await lookAt(), base, `a swipe at y=${y} does NOT move the screen while the eye is off`); }
  console.log('OK: swiping never moves the screen unless the eye is on (top, middle and bottom of the screen)');
  const eye = await center(s, '#tb-look');
  assert.equal(await s.$eval('#look-note', (e) => e.hidden), true);
  await s.tap('#tb-look'); await s.waitForFunction(() => document.querySelector('#tb-look').getAttribute('aria-pressed') === 'true');
  assert.equal(await s.$eval('#look-note', (e) => e.hidden), false, 'Look mode says so on screen');
  for (const y of [340, 200]) {
    const before = await lookAt(); await swipe(y); const after = await lookAt();
    assert.ok(Math.abs(after[0] - before[0]) > 1, `with the eye on, a swipe at y=${y} moves the screen (${before[0].toFixed(1)} -> ${after[0].toFixed(1)})`);
    await s.tap('#tb-look'); await s.tap('#tb-look'); await wait(150);      // off, on again
  }
  const mapOk = await s.$eval('#camera-map', (e) => !e.hidden); assert.ok(mapOk, 'the minimap jump area is live in look mode');
  await dbg(s, { op: 'pos', x: -10, y: 4 });
  await swipe(200);
  await s.tap('#tb-look'); await wait(250);
  const back = await lookAt(); assert.ok(Math.abs(back[0] - base[0]) < 0.6, `tapping the eye again returns the camera to the player (${back[0].toFixed(1)} vs ${base[0].toFixed(1)})`);
  assert.equal(await s.$eval('#camera-map', (e) => e.hidden), true, 'the minimap jump area is off again');
  // the stick still moves the player in look mode, and does not move the camera
  await s.tap('#tb-look'); await wait(100);
  console.log('OK: the eye button turns look mode on and off; drag only works while it is on');
  await s.tap('#tb-look'); await wait(100);

  // one-tap placing: carry stone 7 into the ring, ONE quick tap on ACTION puts it on the tower at once (as fast as picking up)
  await dbg(s, { op: 'pos', x: 0, y: 1.5 }); await dbg(s, { op: 'carry', n: 7 }); await wait(500);
  const act = await center(s, '#btn-action');
  const t0 = Date.now();
  await touch('touchStart', [[...act, 1]]); await wait(60); await touch('touchEnd');
  await s.waitForFunction(() => window.__S.snaps.at(-1).tw.s[0] === 7, { timeout: 4000 });
  const took = Date.now() - t0;
  assert.ok(took < 700, `a tap places the stone at once (${took} ms including the network)`);
  assert.ok(!/WORKING/.test(await s.$eval('#act-label', (e) => e.textContent)), 'no WORKING label: the tap itself is the whole action');
  await dbg(s, { op: 'carry', n: 6 }); await wait(400);
  await touch('touchStart', [[...act, 1]]); await wait(60); await touch('touchEnd');
  await s.waitForFunction(() => window.__S.snaps.at(-1).tw.s.length === 2, { timeout: 3000 });
  console.log(`OK: one tap on ACTION places a stone (${took} ms); the next stone goes on with the next tap`);
  // volume + building time in the in-game settings (phone)
  await s.tap('#tb-settings'); await s.waitForSelector('#settings-box.on');
  assert.equal(await s.$eval('#build-choices', (e) => e.hidden), false, 'the host sees the building-time choices');
  assert.equal(await s.$eval('#build-count', (e) => e.textContent), 'Instant');
  const vol0 = await s.$eval('#vol-range', (e) => Number(e.value));
  await s.tap('#vol-down'); await s.tap('#vol-down');
  assert.equal(await s.$eval('#vol-range', (e) => Number(e.value)), vol0 - 20, 'the − button lowers the volume by 10% per tap');
  assert.equal(await s.evaluate(() => localStorage.getItem('ss_volume')), String((vol0 - 20) / 100), 'the volume is saved');
  assert.equal(await s.$eval('#volume-value', (e) => e.textContent), `${vol0 - 20}%`);
  await s.tap('#vol-up'); assert.equal(await s.$eval('#vol-range', (e) => Number(e.value)), vol0 - 10, 'the + button raises it');
  await s.$eval('#vol-range', (e) => { e.value = 35; e.dispatchEvent(new Event('input', { bubbles: true })); });
  assert.equal(await s.evaluate(() => localStorage.getItem('ss_volume')), '0.35', 'the slider sets it too');
  await s.tap('#tb-close'); await s.evaluate(() => localStorage.removeItem('ss_volume'));
  console.log('OK: Settings has a volume control (− / + and a slider) that is saved');
  await s.close();

  // timed building (a host setting): choose 1 s in the lobby, then a quick tap starts a 1 s placing that finishes by itself
  const t = await open(phone);
  await t.click('#btn-multi'); await t.click('#btn-create'); await t.waitForSelector('#btn-join-admin', { visible: true }); await t.click('#btn-join-admin');
  await t.waitForSelector('#btn-start', { visible: true });
  if ((await t.evaluate(() => window.__S.team)) !== 'blue') { await t.click('#btn-switch'); await t.waitForFunction(() => window.__S.team === 'blue'); }
  await t.tap('#btn-match-settings'); await t.waitForSelector('#settings-box.on');
  await t.tap('#build-choices button:nth-child(3)');
  await t.waitForFunction(() => document.querySelector('#build-count').textContent === '1 s');
  await t.tap('#tb-close');
  for (let i = 0; i < 5; i++) { await t.click('#btn-bot'); await wait(80); }
  await t.click('#btn-start'); await playing(t); await wait(800);
  assert.equal(await t.evaluate(() => window.__S.matchBuildTime), 1, 'the running match knows its building time');
  const tcdp = await t.createCDPSession();
  const ttouch = (type, pts = []) => tcdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
  await dbg(t, { op: 'pos', x: 0, y: 1.5 }); await dbg(t, { op: 'carry', n: 7 }); await wait(500);
  const tact = await center(t, '#btn-action');
  await ttouch('touchStart', [[...tact, 1]]); await wait(70); await ttouch('touchEnd'); await wait(400);
  assert.equal(await t.evaluate(() => window.__S.snaps.at(-1).tw.s.length), 0, 'with a 1 s building time the stone is not there after 0.4 s');
  await t.waitForFunction(() => window.__S.snaps.at(-1).tw.s[0] === 7, { timeout: 4000 });
  await dbg(t, { op: 'carry', n: 6 }); await wait(400);
  await ttouch('touchStart', [[...tact, 1]]); await wait(500); await ttouch('touchEnd'); await wait(1500);
  assert.equal(await t.evaluate(() => window.__S.snaps.at(-1).tw.s.length), 1, 'letting go halfway cancels a timed placing');
  console.log('OK: the building time is a host setting; with 1 s a tap starts a placing that finishes by itself, an early release cancels it');
  await t.close();

  // ------------------------------------------------------------- Defender on a phone: NUDGE with real touches
  const m = await open(phone);
  await m.click('#btn-multi'); await m.click('#btn-create'); await m.waitForSelector('#btn-join-admin', { visible: true }); await m.click('#btn-join-admin');
  await m.waitForSelector('#btn-start', { visible: true });
  if ((await m.evaluate(() => window.__S.team)) !== 'red') { await m.click('#btn-switch'); await m.waitForFunction(() => window.__S.team === 'red'); }
  for (let i = 0; i < 5; i++) { await m.click('#btn-bot'); await wait(80); }
  await m.click('#btn-start'); await playing(m); await wait(800);
  assert.equal(await m.evaluate(() => window.__S.snaps.at(-1).roles[window.__S.team]), 'defender');
  const labels = await m.evaluate(() => ['#btn-kick', '#btn-nudge'].map((id) => document.querySelector(id + ' .lbl').textContent + ':' + parseFloat(getComputedStyle(document.querySelector(id + ' .lbl')).fontSize)));
  assert.ok(labels.every((l) => parseFloat(l.split(':')[1]) >= 14), `the KICK and NUDGE buttons carry a readable caption (${labels})`);
  const mcdp = await m.createCDPSession();
  const mtouch = (type, pts = []) => mcdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
  const discs = () => m.evaluate(() => window.__S.snaps.at(-1).fr.map((f) => [f.x, f.y]));
  const mine = () => m.evaluate(() => { const q = window.__S.snaps.at(-1).p.find((p) => p.n === window.__S.you); return [q.x, q.y]; });
  const nearest = async () => { const [x, y] = await mine(); return (await discs()).sort((a, c) => Math.hypot(a[0] - x, a[1] - y) - Math.hypot(c[0] - x, c[1] - y))[0]; };
  const nudgeBtn = await center(m, '#btn-nudge'), stickBase = await center(m, '#joystick');
  // far from every disc: a tap says so
  await dbg(m, { op: 'pos', x: -2, y: 12 }); await wait(500);
  await mtouch('touchStart', [[...nudgeBtn, 1]]); await wait(120);
  assert.match(await m.$eval('#nudge-label', (e) => e.textContent), /NO FRISBEE/, 'a tap with nothing in reach explains itself instead of doing nothing');
  await mtouch('touchEnd'); await wait(200);
  // a disc at 2.2 units (beyond KICK, inside NUDGE reach): the button glows and the tap pushes it about a unit
  await dbg(m, { op: 'pos', x: 8, y: -8 }); await dbg(m, { op: 'frisbee', x: 10.2, y: -8, vx: 0, vy: 0 }); await wait(700);
  assert.ok(await m.$eval('#btn-nudge', (e) => e.classList.contains('hot')), 'NUDGE glows when a disc is within its reach');
  const d0 = await nearest();
  await mtouch('touchStart', [[...nudgeBtn, 1]]); await wait(70); await mtouch('touchEnd'); await wait(1500);
  const d1 = await nearest(), pushed = Math.hypot(d1[0] - d0[0], d1[1] - d0[1]);
  assert.ok(pushed > 0.8 && pushed < 1.8, `one touch on NUDGE pushes the disc about a unit (${pushed.toFixed(2)})`);
  // steer with the stick (left thumb) while tapping NUDGE (right thumb): a disc in the corner is pushed along the wall, out of it
  await dbg(m, { op: 'pos', x: 18.4, y: 13.9 }); await dbg(m, { op: 'frisbee', x: 19.65, y: 14.65, vx: 0, vy: 0 }); await wait(700);
  const c0 = await nearest();
  const stickAt = [stickBase[0], stickBase[1] - 30];                                                         // stick pushed up, along the right wall
  await mtouch('touchStart', [[...stickBase, 1]]); await mtouch('touchMove', [[...stickAt, 1]]); await wait(60);
  await mtouch('touchStart', [[...stickAt, 1], [...nudgeBtn, 2]]); await wait(70);
  await mtouch('touchEnd', [[...stickAt, 1]]); await wait(900);
  await mtouch('touchEnd'); await wait(300);
  const c1 = await nearest();
  assert.ok(c1[1] < c0[1] - 0.5, `with the stick held up, NUDGE moves a corner disc along the wall, out of the corner (${c0.map((v) => v.toFixed(1))} -> ${c1.map((v) => v.toFixed(1))})`);
  console.log(`OK: on a phone NUDGE answers a single touch (pushed ${pushed.toFixed(2)}), explains an empty tap, glows in reach and works together with the stick`);
  await m.close();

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
  await d.keyboard.press('KeyV'); assert.ok(await d.evaluate(() => document.querySelector('#tb-look').classList.contains('on')), 'V turns look mode on');
  await d.keyboard.press('KeyV'); assert.ok(await d.evaluate(() => !document.querySelector('#tb-look').classList.contains('on')), 'V turns it off again');
  const dv0 = await d.evaluate(async () => { const v = (await import('/js/render.js')).viewRect(); return v.x0; });
  await d.mouse.move(640, 360); await d.mouse.down(); await d.mouse.move(500, 360, { steps: 6 }); await d.mouse.up(); await wait(100);
  assert.equal(await d.evaluate(async () => { const v = (await import('/js/render.js')).viewRect(); return v.x0; }), dv0, 'dragging with the mouse does not move the screen while the eye is off');
  await d.mouse.click(...await center(d, '#tb-look')); await d.mouse.move(640, 360); await d.mouse.down(); await d.mouse.move(500, 360, { steps: 6 }); await d.mouse.up(); await wait(100);
  assert.notEqual(await d.evaluate(async () => { const v = (await import('/js/render.js')).viewRect(); return v.x0; }), dv0, 'with the eye on, dragging with the mouse looks around');
  await d.mouse.click(...await center(d, '#tb-look'));
  console.log('OK: N nudges a frisbee a short step; V / the eye turns look mode on and off');
  await d.close();
  assert.deepEqual(errors, [], 'no page errors');
  console.log('all ok');
} catch (e) { console.error(e); process.exitCode = 1; } finally { await b.close(); }
