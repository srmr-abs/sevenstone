// Play a 2v2 Defender round; pan without movement on phone and desktop.
// Server: SS_DEBUG=1 SS_DUMB=1 SS_FIRST=blue PORT=3211 node server/index.js
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';

const port = process.argv[2] || 3211;
const b = await puppeteer.launch({ executablePath: '/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-gpu'] });
const p = await b.newPage(); p.setDefaultTimeout(8500);
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
p.on('console', (m) => { if (m.text().startsWith('frame error')) errors.push(m.text()); });
const position = () => p.evaluate(() => {
  const s = window.__S, me = s.snaps.at(-1).p.find((p) => p.n === s.you);
  return [me.x, me.y];
});
const state = async () => p.evaluate(async () => {
  const { viewRect, proj, W } = await import('/js/render.js');
  const { Input } = await import('/js/input.js');
  const s = window.__S, me = s.snaps.at(-1).p.find((p) => p.n === s.you);
  const opponent = s.snaps.at(-1).p.find((p) => p.tm !== s.team && p.on);
  const r = viewRect(), P = proj(opponent.x, opponent.y);
  return { cam: (r.x0 + r.x1) / 2, opponentVisible: P.x > 0 && P.x < W && P.v > 0 && P.v < 1,
    me: [me.x, me.y], input: [Input.mx, Input.my, Input.kick], panned: !document.querySelector('#camera-home').hidden };
});
const center = (sel) => p.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
const stage = (props) => p.evaluate((m) => window.__S.ws.send(JSON.stringify({ t: 'dbg', ...m })), props);
const playing = () => p.waitForFunction(() => window.__S.ph === 'playing', { timeout: 15000 });
const visibleHome = (yes) => p.waitForFunction((yes) => document.querySelector('#camera-home').hidden === !yes, {}, yes);
const painted = () => p.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve)))));
try {
  await p.setViewport({ width: 844, height: 390, isMobile: true, hasTouch: true });
  await p.goto(`http://localhost:${port}/?dev`, { waitUntil: 'networkidle0' });
  await p.waitForFunction(() => window.__S.ws?.readyState === WebSocket.OPEN);
  await p.click('#btn-multi'); await p.click('#btn-create'); await p.waitForSelector('#btn-join-admin', { visible: true }); await p.click('#btn-join-admin');
  await p.waitForSelector('#btn-start', { visible: true });
  if (await p.evaluate(() => window.__S.team === 'blue')) { await p.click('#btn-switch'); await p.waitForFunction(() => window.__S.team === 'red'); }
  for (let i = 0; i < 3; i++) await p.click('#btn-bot');
  await p.waitForFunction(() => window.__S.lobby.players.length === 4);
  await p.evaluate(async () => {
    const { viewRect, proj, W, H, IMG } = await import('/js/render.js');
    const r = window.__R, draw = r.draw, loose = r.looseStone, images = new Map();
    const opening = window.openingCheck = { flights: [], frame: null, shifted: false, leftEarly: false, landed: false, go: null, colors: [] };
    r.draw = function (V, now) {
      draw.call(this, V, now);
      const { x0, x1 } = viewRect(), x = (x0 + x1) / 2;
      const flying = V.stones.some((s) => s.fl > 0);
      if (V.ph === 'playing') opening.go ??= { x, flying, towerView: V.towerView };
      if (V.ph !== 'countdown') return;
      if (!V.towerView || Math.abs(x) > 0.01) opening.leftEarly = true;
      const pad = proj(0, 0), frame = [pad.x, pad.y, pad.u];
      if (opening.frame && frame.some((v, i) => Math.abs(v - opening.frame[i]) > 1e-6)) opening.shifted = true;
      if (V.tower.s.length === 7 && V.towerView && Math.abs(x) < 0.01) {
        opening.frame ??= frame;
        for (const { n, im } of this.tg.items) {
          images.set(n, im);
          if (im !== IMG[`stones/s${n}.png`] && !opening.colors.includes(n)) opening.colors.push(n);
        }
      }
      if (!flying && V.stones.length === 7 && V.towerView) {
        opening.landed ||= V.stones.every((s) => {
          const p = proj(s.x, s.y); return p.x > 0 && p.x < W && p.y > 0 && p.y < H;
        });
      }
    };
    r.looseStone = function (s, ...args) {
      if (s.fl <= 0 || !images.size) return loose.call(this, s, ...args);
      const drawImage = this.ctx.drawImage;
      this.ctx.drawImage = (im, ...args) => {
        if (images.get(s.n) === im && !opening.flights.includes(s.n)) opening.flights.push(s.n);
        drawImage.call(this.ctx, im, ...args);
      };
      try { return loose.call(this, s, ...args); } finally { this.ctx.drawImage = drawImage; }
    };
  });
  await p.click('#btn-start');
  await p.waitForSelector('#s-intro.on');
  assert.equal(await p.$eval('#rc-red .matchup-role', (e) => e.textContent), 'Defenders');
  assert.equal(await p.$eval('#rc-blue .matchup-role', (e) => e.textContent), 'Strikers');
  assert.equal(await p.$eval('#rc-red .matchup-you', (e) => e.hidden), false);
  if (process.env.SS_ROUND_SHOTS) {
    await p.waitForFunction(() => getComputedStyle(document.querySelector('#rc-blue')).opacity === '1');
    await p.screenshot({ path: `${process.env.SS_ROUND_SHOTS}/matchup.png` });
    await p.waitForFunction(() => window.openingCheck.frame);
    await p.screenshot({ path: `${process.env.SS_ROUND_SHOTS}/tower-first.png` });
    await p.waitForFunction(() => window.openingCheck.flights.length === 7);
    await new Promise((resolve) => setTimeout(resolve, 420));
    await p.screenshot({ path: `${process.env.SS_ROUND_SHOTS}/scatter.png` });
  }
  await playing();
  await p.waitForFunction(() => window.openingCheck.go);
  const opening = await p.evaluate(() => window.openingCheck);
  assert.ok(opening.frame && opening.landed && !opening.leftEarly && !opening.shifted,
    'the same tower framing and zoom hold through all seven visible landings');
  assert.deepEqual(opening.go, { x: -15, flying: false, towerView: false }, 'the first playing frame switches to the player after the scatter');
  assert.equal(opening.colors.length, 7, 'the tower uses colored sprites for all seven stones');
  assert.equal(opening.flights.length, 7, 'the seven stones keep those same sprites as they scatter');
  console.log('OK: role cards show both jobs; the full scatter stays in frame until GO switches to the player');
  await p.evaluate(() => document.body.classList.remove('dev'));
  await stage({ op: 'pos', x: -17.5, y: 0 });
  await stage({ op: 'frisbee', x: -16.1, y: 0 });
  await p.waitForFunction(() => document.querySelector('#readout-message').textContent === 'Hold KICK to aim');
  const atLeft = await state(); assert.equal(atLeft.opponentVisible, false);

  const cdp = await p.createCDPSession();
  const touch = (type, pts = []) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
  const tap = async (x, y) => { await touch('touchStart', [[x, y, 1]]); await touch('touchEnd'); };
  await tap(712, 210); await visibleHome(false); // a tap on the ice is not a drag
  const kick = [...await center('#btn-kick'), 1];
  await touch('touchStart', [kick]);
  await p.waitForFunction(() => document.querySelector('#readout-message').textContent === 'Release to kick');
  // Pan with another finger while still holding KICK. Swipe more than once to reach the other end.
  await touch('touchStart', [kick, [780, 202, 2]]);
  for (let x = 745; x >= 430; x -= 35) await touch('touchMove', [kick, [x, 202, 2]]);
  await visibleHome(true); await painted();
  const whileCharging = await state();
  assert.ok(whileCharging.cam > atLeft.cam + 8, 'touch pan moved the camera');
  assert.deepEqual(whileCharging.input, [0, 0, true], 'panning does not release KICK or send movement/aim');
  assert.deepEqual(await position(), atLeft.me);
  await touch('touchCancel');
  await visibleHome(true); await painted();
  assert.ok(Math.abs((await state()).cam - whileCharging.cam) < 0.1, 'the view stays put after the drag ends');

  for (let i = 0; i < 2; i++) {
    await touch('touchStart', [[780, 202, 1]]);
    for (let x = 745; x >= 430; x -= 35) await touch('touchMove', [[x, 202, 1]]);
    await touch('touchEnd');
  }
  await p.waitForFunction(async () => (await import('/js/render.js')).viewRect().x1 > 23, { polling: 50 });
  const far = await state();
  assert.equal(far.opponentVisible, true, 'the far-side opponent is now visible');
  assert.deepEqual(far.me, atLeft.me, 'the server still shows the player standing at the left wall');
  await painted();
  const homePoint = await center('#camera-home');
  assert.equal(await p.evaluate(([x, y]) => document.elementFromPoint(x, y)?.id, homePoint), 'camera-home', 'recenter button is not covered');
  await tap(...homePoint); await visibleHome(false);
  assert.equal((await state()).opponentVisible, false);
  console.log('OK: phone drag works while holding KICK and reaches the far side; Recenter returns to the player');

  const map = await p.$eval('#camera-map', (e) => { const r = e.getBoundingClientRect(); return [r.left + r.width * 0.96, r.top + r.height * 0.51]; });
  await tap(...map); await visibleHome(true);
  assert.equal((await state()).opponentVisible, true, 'tapping the minimap jumps directly to the far side');
  // Reproduce the screenshot: look toward the near bank so the tower's far ring sits above the old sky cutoff.
  await tap(...await p.$eval('#camera-map', (e) => {
    const r = e.getBoundingClientRect(); return [r.left + r.width * 0.67, r.top + r.height * 0.88];
  }));
  await painted();
  const towerPixels = await p.evaluate(async () => {
    const { proj, viewRect } = await import('/js/render.js');
    const { C } = await import('/shared/constants.js');
    const t = Math.PI * 1.24;
    const x = Math.cos(t) * C.RING_R, y = Math.sin(t) * C.RING_R * 0.92;
    const point = proj(x, y), { ctx, k } = window.__R;
    const data = ctx.getImageData(Math.floor((point.x - 9) * k), Math.floor((point.y - 9) * k), Math.ceil(18 * k), Math.ceil(18 * k)).data;
    let gold = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i] > 210 && data[i + 1] > 140 && data[i + 2] < 120) gold++;
    return { gold, height: point.y, withinView: viewRect().y0 < y };
  });
  assert.ok(towerPixels.height < 292 && towerPixels.withinView, 'the camera window includes the upper tower ring above the old horizon');
  assert.ok(towerPixels.gold > 2, 'the physical upper ring is actually painted, not cut off by scenery');
  if (process.env.SS_CAMERA_SHOT) await p.screenshot({ path: process.env.SS_CAMERA_SHOT });
  console.log('OK: panning toward the near bank keeps the full tower ring on the playing field');
  // Check that a normal movement gesture resumes follow instead of opening the camera.
  await touch('touchStart', [[146, 268, 1]]);
  await touch('touchMove', [[202, 268, 1]]);
  await visibleHome(false);
  await touch('touchEnd');
  console.log('OK: joystick moves the player and resumes camera follow');

  await p.setViewport({ width: 1280, height: 720, isMobile: false, hasTouch: false });
  await playing(); await painted();
  const desktop = await state();
  // Right drag on the left side, normally occupied by the joystick layer.
  await p.mouse.move(575, 350); await p.mouse.down({ button: 'right' });
  await p.mouse.move(245, 350, { steps: 7 }); await p.mouse.up({ button: 'right' });
  await visibleHome(true); await painted();
  const mousePan = await state();
  assert.ok(mousePan.cam > desktop.cam + 3, `right drag pans from ${desktop.cam} to ${mousePan.cam}`);
  assert.deepEqual(mousePan.input, [0, 0, false]);
  assert.deepEqual(mousePan.me, desktop.me);
  await p.keyboard.press('c'); await visibleHome(false);
  assert.deepEqual(errors, []);
  console.log('OK: desktop right drag never moves the character, and C recenters');
} finally { await b.close(); }
