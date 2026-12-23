// Real snapshots, lobby geometry, and reactions on phone and desktop. Run with SS_DEBUG=1 SS_DUMB=1 SS_FIRST=red.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import puppeteer from 'puppeteer-core';

const port = process.argv[2] || 3208, out = process.argv[3] || '/tmp/work/readability';
await mkdir(out, { recursive: true });
const b = await puppeteer.launch({ executablePath: '/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-gpu', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
const errors = [];
const open = async (path = '/', desktop = false) => {
  const p = await b.newPage(); p.setDefaultTimeout(10000);
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.text().startsWith('frame error')) errors.push(m.text()); });
  await p.setViewport(desktop ? { width: 1280, height: 720 } : { width: 568, height: 320, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await p.goto(`http://localhost:${port}${path}`, { waitUntil: 'networkidle0' });
  await p.waitForFunction(() => window.__S.ws?.readyState === WebSocket.OPEN);
  return p;
};
const stage = (p, props) => p.evaluate((m) => window.__S.ws.send(JSON.stringify({ t: 'dbg', ...m })), props);
const readout = (p, text) => p.waitForFunction((text) => !document.querySelector('#readout').hidden && document.querySelector('#readout-message').textContent.includes(text), { timeout: 4500 }, text);
const shot = async (p, name) => { await p.bringToFront(); return p.screenshot({ path: `${out}/${name}.png` }) };
try {
  const s = await open('/?dev');
  console.log('Opening a test match');
  await s.click('#btn-multi'); await s.click('#btn-create'); await s.waitForSelector('#btn-join-admin', { visible: true }); await s.click('#btn-join-admin');
  await s.waitForSelector('#btn-start', { visible: true });
  if (await s.evaluate(() => window.__S.team === 'blue')) {
    await s.click('#btn-switch'); await s.waitForFunction(() => window.__S.team === 'red');
  }
  const code = await s.evaluate(() => window.__S.code);
  const d = await open(`/?code=${code}`, true);
  await d.click('#btn-join'); await d.waitForSelector('#code-chip', { visible: true });
  for (const [p, layout] of [[s, 'phone'], [d, 'desktop']]) {
    await p.evaluate(() => document.fonts.ready);
    assert.ok(await p.$eval('#code-chip', (el) => {
      const r = el.getBoundingClientRect(), root = el.closest('.screen').getBoundingClientRect();
      const label = el.querySelector('small').getBoundingClientRect(), code = el.querySelector('b').getBoundingClientRect();
      return label.top > r.top + 3 && label.bottom <= code.top && code.bottom < r.bottom - 3 &&
        Math.abs((r.left + r.right) - (root.left + root.right)) < 1 && /^ICE\d{4}$/.test(el.querySelector('b').textContent);
    }), `CODE and the actual room code fit inside the centered lobby chip on ${layout}`);
    await shot(p, `lobby-code-${layout}`);
  }
  await s.bringToFront();
  for (let i = 0; i < 2; i++) await s.click('#btn-bot'); // one extra Striker prevents the test hit from ending the round
  await s.waitForFunction(() => window.__S.lobby.players.length === 4);
  await s.evaluate(() => window.__S.ws.send(JSON.stringify({ t: 'buildTime', seconds: 1 })));   // the staged builder pose is shown while a timed placing runs
  await s.waitForFunction(() => window.__S.lobby.buildTime === 1);
  await s.click('#btn-start');
  await Promise.all([s, d].map((p) => p.waitForFunction(() => window.__S.ph === 'playing', { timeout: 15000, polling: 80 })));
  await Promise.all([s, d].map((p) => p.evaluate(async () => { const { setMuted } = await import('/js/sfx.js'); setMuted(true); document.body.classList.remove('dev'); })));
  await Promise.all([s, d].map((p) => p.evaluate(() => {
    const r = window.__R, overlay = r.overlay, gesture = r.gestureFor;
    if ('moodPortrait' in r) throw new Error('no enlarged face beside the player');
    r.overlay = function (V, ...args) { window.reviewView = V; return overlay.call(this, V, ...args); };
    window.bodyMoves = {};
    r.gestureFor = function (V, p, now) {
      const g = gesture.call(this, V, p, now);
      if (p.n === window.__S.you) {
        const key = `${g.mood}:${g.pose}`, last = window.bodyMoves[key];
        window.bodyMoves[key] = { ...g, lift: Math.max(g.lift, last?.lift ?? 0), minTilt: Math.min(g.tilt, last?.minTilt ?? 0) };
      }
      return g;
    };
  })));
  await s.waitForFunction(() => window.reviewView, { polling: 100 });
  const ally = await s.evaluate(() => window.reviewView.players.find((p) => p.tm === window.__S.team && p.n !== window.__S.you).n);
  await stage(s, { op: 'pos', x: -16, y: 8 });
  await stage(s, { op: 'pos', name: ally, x: -16, y: 8.35 });
  await stage(s, { op: 'stones', list: Array.from({ length: 7 }, (_, i) => ({ n: i + 1, x: -19 + i * 1.6, y: 4 })) });
  await s.waitForFunction(() => window.reviewView.stones.length === 7 && window.reviewView.stones.every((s) => s.y === 4 && s.fl === 0) && window.reviewView.me.sx !== undefined && window.reviewView.me.x < -15);
  const pixels = await s.evaluate(async () => {
    const { proj, IMG } = await import('/js/render.js'), r = window.__R, { me, stones } = window.reviewView;
    const pixel = (x, y) => [...r.octx.getImageData(Math.round(x * r.k), Math.round(y * r.k), 1, 1).data].join(',');
    return {
      ring: pixel(me.sx + Math.max(me.sw * 0.65, 31), me.sy + 4),
      badges: stones.map(({ n, x, y }) => {
        const p = proj(x, y), im = IMG[`stones/s${n}.png`], w = (0.5 + 0.07 * n) * p.u;
        const size = Math.max(39, w * 0.72);
        return pixel(p.x + 14, p.y - w * im.height / im.width * 0.82 - size * 0.38);
      }),
    };
  });
  await shot(s, 'stones-and-player-highlight-phone');
  assert.equal(pixels.ring, '255,224,130,255', 'gold local-player foot ring is drawn over the overlapping teammate');
  assert.equal(new Set(pixels.badges).size, 7, `all seven stones have different badge colors on a small phone: ${pixels.badges.join(' | ')}`);
  await stage(s, { op: 'pos', name: ally, x: -11, y: -8 });
  await stage(s, { op: 'stones', list: [{ n: 7, x: 5, y: 0 }, { n: 6, x: -15, y: 8 }] });
  await readout(s, 'Hunt down stone 7');
  await s.waitForFunction(() => window.reviewView?.guide?.target?.x === 5);
  await shot(s, 'striker-offscreen');
  await stage(s, { op: 'stones', list: [{ n: 7, x: -13.5, y: 8 }, { n: 6, x: -15, y: 8 }] });
  await s.waitForFunction(() => window.reviewView?.guide?.target?.x === -13.5);
  await shot(s, 'striker-next-stone');
  console.log('OK: Striker follows stone 7 on and off screen even with stone 6 closer');
  await stage(s, { op: 'carry', n: 7 });
  await readout(s, 'Haul stone 7 to the tower');
  await s.waitForFunction(() => window.bodyMoves['focus:carry1']?.tilt >= .1);
  await stage(s, { op: 'pos', x: 0, y: 1.9 });
  await readout(s, 'Tap ACTION to stack 7');
  await shot(s, 'striker-tower');
  await s.keyboard.down('Space');
  await readout(s, 'Hunt down stone 6');
  await s.keyboard.up('Space');
  assert.equal(await s.evaluate(() => window.reviewView.guide.target.n), 6);
  await s.waitForFunction(() => window.bodyMoves['joy:cheer']?.lift >= 16);
  await shot(s, 'striker-cheer-hop');

  await stage(s, { op: 'carry', n: 6 }); await stage(s, { op: 'pos', x: 0, y: -1.1 });
  await readout(s, 'Tap ACTION to stack 6');
  await s.waitForFunction(() => window.reviewView.me.y < -1 && !window.reviewView.me.onStone);
  await s.keyboard.down('Space');
  await s.waitForFunction(() => {
    const me = window.reviewView.me, cap = window.__R.tg?.items.at(-1);
    return cap?.n === 7 && me.c === 6 && me.y < -1 && me.onStone && Math.abs(me.sy - (cap.y - cap.h * .76)) < 1;
  });
  await shot(s, 'striker-on-stone-seven');
  await s.waitForFunction(() => window.reviewView.tower.s.join(',') === '7,6');
  await s.keyboard.up('Space');
  await s.waitForFunction(() => !window.reviewView.me.onStone);
  console.log('OK: the builder is visible on stone 7 while stacking 6 and returns to the ice on release');

  await stage(s, { op: 'tower', stones: [7, 4] });
  await readout(s, 'Pull off the wrong stone');
  await s.waitForFunction(() => window.reviewView?.guide?.target?.tower);
  console.log('OK: target switches to the tower with the right stone, advances on placement, and flags an unstable tower');

  await d.bringToFront();
  await stage(d, { op: 'pos', x: 14, y: 0 });
  await readout(d, 'Chase down a frisbee');
  await stage(d, { op: 'frisbee', x: 14, y: 0.25, vx: -11 });
  await readout(d, 'Frisbee still sliding · hold on');
  await stage(d, { op: 'frisbee', x: 15.45, y: 0 });
  await readout(d, 'Tap KICK: nudge · Hold: charge');
  assert.equal(await d.evaluate(() => window.reviewView.kick.disc.x), 15.45);
  assert.deepEqual(await d.evaluate(async () => {
    const { frisbeeState } = await import('/js/readability.js');
    return [{ vx: 0 }, { vx: 2.5 }, { vx: 3 }, { vx: 9, h: true }].map((f) => frisbeeState({ vy: 0, ...f }));
  }), ['ready', 'spent', 'danger', 'spent']);
  await shot(d, 'defender-ready');
  await d.keyboard.down('k'); await readout(d, 'Release to fire');
  await d.waitForFunction(() => window.bodyMoves['focus:crouch']?.tilt >= .2);
  await shot(d, 'defender-braced-to-kick');
  await d.keyboard.up('k');
  console.log('OK: nearby dangerous disc does not hide a kickable disc; cue follows a real charge and release');

  await s.bringToFront();
  await stage(s, { op: 'pos', x: 3.4, y: 1.9 });
  await stage(s, { op: 'tower', stones: [7] });
  await stage(d, { op: 'frisbee', x: 0, y: -2.2, vy: 12 });
  await s.waitForFunction(() => window.bodyMoves['worry:sad']?.stretch < 1);
  await shot(s, 'striker-slumped');
  await stage(s, { op: 'pos', x: -10, y: 2 });
  await stage(d, { op: 'frisbee', x: -16, y: 3.45, vx: 14 }); // passes well outside the hit circle
  await new Promise((resolve) => setTimeout(resolve, 950));
  assert.notEqual(await s.$eval('#readout', (e) => e.dataset.kind), 'hit');
  await stage(d, { op: 'frisbee', x: -17, y: 2, vx: 14 });
  await shot(s, 'striker-incoming');
  await readout(s, 'Frozen solid');
  assert.ok(await s.evaluate(() => window.__R.hit && window.__S.snaps.at(-1).ev.some((e) => e.k === 'freeze' && e.name === window.__S.you)));
  await s.waitForFunction(() => window.bodyMoves['shock:crouch']?.minTilt < -.15);
  await shot(s, 'striker-frozen-muted');
  await s.waitForFunction(() => document.querySelector('#readout').dataset.kind === 'striker', { timeout: 10000 });
  console.log('OK: a real server-confirmed hit shows a visible freeze cause on mute; a miss does not');
  for (const p of [s, d]) assert.ok(await p.$eval('#readout', (el) => {
    const r = el.getBoundingClientRect(), clock = document.querySelector('#clock').getBoundingClientRect();
    return r.width > 0 && r.left >= 0 && r.top >= 0 && r.right < clock.left;
  }), 'readout fits next to the clock on phone and desktop');
  // A near miss shows its correction before release, then hits over the real connection.
  await d.bringToFront();
  await stage(d, { op: 'time', v: 300 }); // isolate aim from weather already exercised by other checks
  await stage(s, { op: 'pos', x: 0, y: 9.25 });
  await stage(d, { op: 'pos', x: -6.5, y: 8 });
  await stage(d, { op: 'frisbee', x: -6, y: 8 });
  await d.waitForFunction(() => window.reviewView.kick.inReach && window.reviewView.kick.disc.x === -6);
  await d.keyboard.down('k'); await d.keyboard.down('ArrowLeft');
  await d.waitForFunction(() => window.reviewView.local.charge >= 0.99);
  // Simulate a final direction change that the held-input throttle hasn't delivered yet.
  await d.evaluate(() => {
    const ws = window.__S.ws, send = ws.send.bind(ws);
    ws.send = (data) => {
      const m = JSON.parse(data);
      if (!(m.t === 'in' && m.kick && m.mx > 0)) send(data);
    };
  });
  await d.keyboard.up('ArrowLeft'); await d.keyboard.down('ArrowRight');
  await d.waitForFunction(() => window.reviewView.shot?.target?.y === 9.25);
  await shot(d, 'defender-aim-assist');
  await d.keyboard.up('k'); await d.keyboard.up('ArrowRight'); await s.bringToFront();
  await readout(s, 'Frozen solid');
  assert.deepEqual(errors, []);
  console.log('All readability checks passed, including aim assist preview and real hit');
} finally { await b.close(); }
