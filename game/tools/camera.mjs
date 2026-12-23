// Play a 2v2 Defender round; look around (eye on) without moving the player, on phone and desktop. With the eye off nothing pans.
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
    me: [me.x, me.y], input: [Input.mx, Input.my, Input.kick], look: document.querySelector('#tb-look').getAttribute('aria-pressed') === 'true' };
});
const center = (sel) => p.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
const stage = (props) => p.evaluate((m) => window.__S.ws.send(JSON.stringify({ t: 'dbg', ...m })), props);
const playing = () => p.waitForFunction(() => window.__S.ph === 'playing', { timeout: 15000 });
const eyeOn = (yes) => p.waitForFunction((yes) => document.querySelector('#tb-look').getAttribute('aria-pressed') === String(yes), {}, yes).catch(async (e) => { console.log('eyeOn timeout', yes, new Error().stack.split('\n')[2], await p.evaluate(() => ({ ph: window.__S.ph, panel: !!document.querySelector('.modal.on'), pressed: document.querySelector('#tb-look').getAttribute('aria-pressed'), eye: JSON.stringify(document.querySelector('#tb-look').getBoundingClientRect()), vis: getComputedStyle(document.querySelector('#tb-look')).visibility }))); throw e; });
const painted = () => p.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve)))));
const watchOpening = (page, gap = '') => page.evaluate(async (gap) => {
    const { viewRect, proj, W, H, IMG } = await import('/js/render.js');
    const { C } = await import('/shared/constants.js');
    const r = window.__R, draw = r.draw, loose = r.looseStone, badge = r.stoneBadge, marker = r.localMarker, images = new Map();
    const opening = window.openingCheck = { flights: [], landings: [], frame: null, shifted: false, leftEarly: false, clipped: false, landed: false, go: null, colors: [], dropped: 0, starts: {}, ends: {}, stages: [], counts: [] };
    if (gap) {
      const ws = window.__S.ws, receive = ws.onmessage;
      ws.onmessage = (e) => {
        const m = JSON.parse(e.data);
        if (m.ph === 'countdown' && (gap === 'all' || m.st?.length === 7)) { opening.dropped++; return; }
        if (gap === 'legacy' && m.t === 's') {
          delete m.op;
          receive.call(ws, new MessageEvent('message', { data: JSON.stringify(m) }));
        } else receive.call(ws, e);
      };
    }
    const inFrame = (p, margin = 0) => p.x > margin && p.x < W - margin && p.y > margin && p.y < H - margin;
    let frameTime;
    r.draw = function (V, now) {
      frameTime = now;
      draw.call(this, V, now);
      const { x0, x1 } = viewRect(), x = (x0 + x1) / 2;
      const flying = V.stones.some((s) => s.fl > 0);
      if (V.ph === 'playing') {
        opening.go ??= { x, flying, towerView: V.towerView };
        opening.goAt ??= now;
      }
      if (V.ph !== 'countdown') return;
      opening[`${V.opening}At`] ??= now;
      if (opening.stages.at(-1) !== V.opening) opening.stages.push(V.opening);
      const number = document.querySelector('#cd-num');
      if (V.opening === 'tower' && !number.hidden && number.textContent && !opening.counts.includes(number.textContent)) opening.counts.push(number.textContent);
      if (!V.towerView || Math.abs(x) > 0.01 || !document.body.classList.contains('cd') ||
          getComputedStyle(document.querySelector('#btn-kick')).visibility !== 'hidden' || !document.querySelector('#camera-map').hidden) opening.leftEarly = true;
      for (const edge of [-C.AX, C.AX]) {
        if (!inFrame(proj(edge, C.AY_MIN), 24) || !inFrame(proj(edge, C.AY_MAX), 24)) opening.clipped = true;
      }
      const pad = proj(0, 0), frame = [pad.x, pad.y, pad.u];
      if (opening.frame && frame.some((v, i) => Math.abs(v - opening.frame[i]) > 1e-6)) opening.shifted = true;
      if (V.tower.s.length === 7 && V.towerView && Math.abs(x) < 0.01) {
        opening.frame ??= frame;
        for (const { n, im } of this.tg.items) {
          images.set(n, im);
          if (im !== IMG[`stones/s${n}.png`] && !opening.colors.includes(n)) opening.colors.push(n);
        }
      }
      if (!flying && V.stones.length === 7 && V.towerView && V.stones.every((s) => inFrame(proj(s.x, s.y)))) {
        opening.landed = true;
        opening.landedAt ??= now;
      }
    };
    r.looseStone = function (s, x, y, t, launch) {
      if (opening.go) return loose.call(this, s, x, y, t, launch);
      if (!launch) {
        opening.ends[s.n] = [x, y];
        return loose.call(this, s, x, y, t, launch);
      }
      opening.starts[s.n] ??= { x, y, t, height: this.stoneLift(t, launch) };
      const point = proj(x, y);
      if (!inFrame({ x: point.x, y: point.y - this.stoneLift(t, launch) }, 35)) opening.clipped = true;
      const drawImage = this.ctx.drawImage;
      this.ctx.drawImage = (im, ...args) => {
        if (images.get(s.n) === im && !opening.flights.includes(s.n)) opening.flights.push(s.n);
        drawImage.call(this.ctx, im, ...args);
      };
      try { return loose.call(this, s, x, y, t, launch); } finally { this.ctx.drawImage = drawImage; }
    };
    r.stoneBadge = function (s, wide) {
      if (wide && !opening.landings.includes(s.n)) opening.landings.push(s.n);
      return badge.call(this, s, wide);
    };
    r.localMarker = function (me) {
      if (!opening.go) opening.leftEarly = true;
      else opening.youAt ??= frameTime;
      return marker.call(this, me);
    };
}, gap);
function assertOpening(opening) {
  assert.deepEqual(opening.stages, ['tower', 'scatter', 'landed']);
  assert.deepEqual(opening.counts, ['3', '2', '1'], 'the full view shows the entire numeric countdown');
  assert.ok(opening.frame && opening.landed && !opening.leftEarly && !opening.shifted && !opening.clipped,
    'all four boundaries and all seven stones stay in frame with controls hidden');
  assert.ok(opening.scatterAt - opening.towerAt >= 2.9, 'the fully built tower is visible before the burst');
  assert.ok(opening.landedAt - opening.scatterAt >= 2, 'all seven stones have a readable flight');
  assert.ok(opening.goAt - opening.landedAt >= 0.8, 'all seven landed stones stay visible before the cut');
  assert.equal(opening.youAt, opening.goAt, 'the first player-camera frame shows YOU');
  assert.equal(opening.colors.length, 7);
  assert.equal(opening.flights.length, 7, 'each flying stone uses the sprite it had in the original stack');
  assert.equal(opening.landings.length, 7, 'each landed stone is drawn and numbered');
  assert.ok(Object.values(opening.starts).every(({ x, y, t, height }) => t < 0.06 && Math.hypot(x, y) < 0.6 && height > -8),
    'every flight begins at the built tower instead of first appearing partway across the ground');
  assert.equal(new Set(Object.values(opening.ends).map((xy) => xy.join(','))).size, 7, 'all seven stones land at separate spots');
}
try {
  await p.setViewport({ width: 844, height: 390, isMobile: true, hasTouch: true });
  await p.goto(`http://localhost:${port}/?dev`, { waitUntil: 'networkidle0' });
  await p.waitForFunction(() => window.__S.ws?.readyState === WebSocket.OPEN);
  await p.click('#btn-multi'); await p.click('#btn-create'); await p.waitForSelector('#btn-join-admin', { visible: true }); await p.click('#btn-join-admin');
  await p.waitForSelector('#btn-start', { visible: true });
  if (await p.evaluate(() => window.__S.team === 'blue')) { await p.click('#btn-switch'); await p.waitForFunction(() => window.__S.team === 'red'); }
  for (let i = 0; i < 3; i++) await p.click('#btn-bot');
  await p.waitForFunction(() => window.__S.lobby.players.length === 4);
  await watchOpening(p);
  await p.click('#btn-start');
  await p.waitForSelector('#s-intro.on', { visible: true, timeout: 1500 });
  // colour = role: the red card is always the Strikers, the blue card the Defenders
  assert.equal(await p.$eval('#rc-red .matchup-role', (e) => e.textContent), 'Strikers');
  assert.equal(await p.$eval('#rc-blue .matchup-role', (e) => e.textContent), 'Defenders');
  assert.equal(await p.$eval('#rc-blue h2', (e) => e.textContent), 'Team A', 'the Defenders card names the team (Team A is the team of the host who switched to red)');
  if (process.env.SS_ROUND_SHOTS) await p.screenshot({ path: `${process.env.SS_ROUND_SHOTS}/roles.png` });
  await p.waitForSelector('body.cd #countdown', { visible: true });
  assert.match(await p.$eval('#opening-blue', (e) => e.textContent), /^Defenders · Team A · \d+ · You$/);
  assert.match(await p.$eval('#opening-red', (e) => e.textContent), /^Strikers · Team B · \d+$/);
  if (process.env.SS_ROUND_SHOTS) {
    await p.evaluate(() => document.body.classList.remove('dev'));
    await p.waitForFunction(() => window.openingCheck.frame);
    await p.screenshot({ path: `${process.env.SS_ROUND_SHOTS}/tower-first.png` });
    await p.waitForFunction(() => window.openingCheck.flights.length === 7);
    await new Promise((resolve) => setTimeout(resolve, 1150));
    await p.screenshot({ path: `${process.env.SS_ROUND_SHOTS}/scatter.png` });
    await p.waitForFunction(() => window.openingCheck.landed);
    await p.screenshot({ path: `${process.env.SS_ROUND_SHOTS}/landed.png` });
  }
  await playing();
  await p.waitForFunction(() => window.openingCheck.go);
  if (process.env.SS_ROUND_SHOTS) await p.screenshot({ path: `${process.env.SS_ROUND_SHOTS}/you.png` });
  const opening = await p.evaluate(() => window.openingCheck);
  assertOpening(opening);
  assert.deepEqual(opening.go, { x: -15, flying: false, towerView: false }, 'GO switches to the player only after the wide landing shot');
  console.log('OK: role screen → 3, 2, 1 on the built tower → all seven flights and landings → YOU');
  await p.evaluate(() => document.body.classList.remove('dev'));
  await stage({ op: 'pos', x: -17.5, y: 0 });
  await stage({ op: 'frisbee', x: -16.1, y: 0 });
  await p.waitForFunction(() => document.querySelector('#readout-message').textContent === 'Tap KICK: nudge · Hold: charge');
  const atLeft = await state(); assert.equal(atLeft.opponentVisible, false);

  const cdp = await p.createCDPSession();
  const touch = (type, pts = []) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
  const tap = async (x, y) => { await touch('touchStart', [[x, y, 1]]); await touch('touchEnd'); };
  await tap(712, 210); await painted(); // a tap on the ice moves nothing
  assert.ok(Math.abs((await state()).cam - atLeft.cam) < 0.01);
  const stick = await center('#joystick'), eye = await center('#tb-look');
  // With the eye OFF a swipe never moves the screen, anywhere (this used to work in the top part of the screen).
  for (const y of [90, 230, 330]) {
    await touch('touchStart', [[350, y, 1]]); await touch('touchMove', [[260, y, 1]]); await touch('touchMove', [[200, y, 1]]); await touch('touchEnd'); await painted();
    assert.ok(Math.abs((await state()).cam - atLeft.cam) < 0.01, `a swipe at y=${y} does not pan while the eye is off`);
  }
  await tap(...eye); await eyeOn(true);
  // This used to summon the floating stick and move the character instead of panning.
  await touch('touchStart', [[350, 230, 1]]);
  await touch('touchMove', [[260, 210, 1]]);
  await painted();
  assert.ok((await state()).cam > atLeft.cam + 2, 'left-center drag pans the camera');
  assert.deepEqual((await state()).input, [0, 0, false]);
  assert.deepEqual(await position(), atLeft.me);
  assert.deepEqual(await center('#joystick'), stick, 'the fixed stick does not move toward the touch');
  await touch('touchEnd'); await tap(...eye); await eyeOn(false); await painted();
  assert.ok(Math.abs((await state()).cam - atLeft.cam) < 0.01, 'tapping the eye again returns the camera to the player');
  await tap(...eye); await eyeOn(true);
  const kick = [...await center('#btn-kick'), 1];
  await touch('touchStart', [kick]);
  await p.waitForFunction(() => document.querySelector('#readout-message').textContent === 'Release to fire');
  // Pan with another finger while still holding KICK. Swipe more than once to reach the other end.
  await touch('touchStart', [kick, [780, 202, 2]]);
  for (let x = 745; x >= 430; x -= 35) await touch('touchMove', [kick, [x, 202, 2]]);
  await painted();
  const whileCharging = await state();
  assert.ok(whileCharging.cam > atLeft.cam + 8, 'touch pan moved the camera');
  assert.deepEqual(whileCharging.input, [0, 0, true], 'panning does not release KICK or send movement/aim');
  assert.deepEqual(await position(), atLeft.me);
  await touch('touchCancel');
  await painted();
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
  assert.equal(await p.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('#tb-look'), eye), true, 'the eye button is not covered');
  await tap(...eye); await eyeOn(false);   // right after a swipe the browser may drop the click; the eye still answers
  await new Promise((r) => setTimeout(r, 900)); assert.equal(await p.$eval('#tb-look', (e) => e.getAttribute('aria-pressed')), 'false', 'one tap toggles once (a trailing click is ignored)');
  assert.equal((await state()).opponentVisible, false);
  console.log('OK: phone drag works while holding KICK and reaches the far side; the eye returns to the player');

  await tap(...eye); await eyeOn(true); await painted();     // the minimap touch area appears with look mode
  const map = await p.$eval('#camera-map', (e) => { const r = e.getBoundingClientRect(); return [r.left + r.width * 0.96, r.top + r.height * 0.51]; });
  await tap(...map);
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
  // Look mode ends by itself when you leave it with the eye; the stick works the same in both modes.
  await tap(...eye); await eyeOn(false);
  await touch('touchStart', [[...stick, 1]]);
  await touch('touchMove', [[stick[0] + 65, stick[1], 1]]); // finger can leave the pad after it starts on it
  assert.ok((await state()).input[0] > 0.9, 'stick still controls the player outside its pad after capture');
  assert.deepEqual(await center('#joystick'), stick);
  await touch('touchEnd');
  assert.deepEqual((await state()).input, [0, 0, false]);
  console.log('OK: with the eye on, drags pan; only the fixed stick moves the player');

  await p.setViewport({ width: 1280, height: 720, isMobile: false, hasTouch: false });
  await playing(); await painted();
  const desktop = await state();
  // A drag with the eye off does nothing on desktop either; with the eye on, a normal left drag looks around.
  await p.mouse.move(575, 350); await p.mouse.down({ button: 'right' });
  await p.mouse.move(245, 350, { steps: 7 }); await p.mouse.up({ button: 'right' });
  await p.mouse.move(575, 350); await p.mouse.down();
  await p.mouse.move(245, 350, { steps: 7 }); await p.mouse.up(); await painted();
  assert.ok(Math.abs((await state()).cam - desktop.cam) < 0.01, 'dragging does not pan while the eye is off');
  await p.keyboard.press('v'); await eyeOn(true);
  await p.mouse.move(575, 350); await p.mouse.down();
  await p.mouse.move(245, 350, { steps: 7 }); await p.mouse.up(); await painted();
  const mousePan = await state();
  assert.ok(mousePan.cam > desktop.cam + 3, `drag pans from ${desktop.cam} to ${mousePan.cam}`);
  assert.deepEqual(mousePan.input, [0, 0, false]);
  assert.deepEqual(mousePan.me, desktop.me);
  await p.keyboard.press('c'); await eyeOn(false);
  console.log('OK: desktop: drag only looks around with the eye on (V); it never moves the character; C comes back');

  // Exercise both a missing countdown and the older server format that announced no plan.
  for (const gap of ['all', 'legacy']) {
    const practice = await b.newPage();
    practice.on('pageerror', (e) => errors.push(e.message));
    practice.on('console', (m) => { if (m.text().startsWith('frame error')) errors.push(m.text()); });
    await practice.setViewport({ width: 568, height: 320, isMobile: true, hasTouch: true });
    await practice.goto(`http://localhost:${port}/`, { waitUntil: 'networkidle0' });
    await practice.waitForFunction(() => window.__S.ws?.readyState === WebSocket.OPEN);
    await watchOpening(practice, gap);
    await practice.evaluate(() => window.__S.ws.send(JSON.stringify({ t: 'practice', name: 'Learner', role: 'defender' })));
    await practice.waitForFunction(() => window.openingCheck.go);
    const missed = await practice.evaluate(() => window.openingCheck);
    assert.ok(missed.dropped > 0);
    assertOpening(missed);
    assert.deepEqual(missed.go, { x: 11.6, flying: false, towerView: false });
    await practice.close();
  }
  assert.deepEqual(errors, []);
  console.log('OK: full opening works on small phones without countdown packets or a pre-announced scatter plan');
} finally { await b.close(); }
