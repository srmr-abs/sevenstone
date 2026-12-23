// Mobile test for the shared Settings, next-match frisbees and in-arena contrast. Server: SS_DEBUG=1 PORT=3213 node server/index.js
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';

const port = process.argv[2] || 3213;
const b = await puppeteer.launch({ executablePath: '/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-gpu'] });
try {
  const host = await b.newPage(), guest = await b.newPage(), errors = [];
  for (const p of [host, guest]) {
    p.setDefaultTimeout(15000);
    await p.setViewport({ width: 844, height: 390, isMobile: true, hasTouch: true });
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => { if (m.text().startsWith('frame error')) errors.push(m.text()); });
  }
  const url = `http://localhost:${port}/`;
  const ready = (p) => p.waitForFunction(() => window.__S.ws?.readyState === WebSocket.OPEN, { polling: 50 });
  const value = (p, sel) => p.$eval(sel, (e) => e.textContent);
  await host.bringToFront();
  await host.goto(url, { waitUntil: 'networkidle0' }); await ready(host);
  await host.tap('#btn-multi'); await host.tap('#btn-create'); await host.waitForSelector('#btn-join-admin', { visible: true }); await host.tap('#btn-join-admin');
  await host.waitForSelector('#btn-match-settings', { visible: true });
  const code = await value(host, '#lobby-code');
  await guest.bringToFront();
  await guest.goto(`${url}?code=${code}`, { waitUntil: 'networkidle0' }); await ready(guest);
  await guest.$eval('#in-join-name', (e) => { e.value = 'Guest Player'; });
  await guest.tap('#btn-join'); await guest.waitForSelector('#btn-match-settings', { visible: true });
  await guest.tap('#btn-match-settings');
  await host.bringToFront(); await host.tap('#btn-match-settings');
  assert.equal(await value(host, '#match-disc-count'), '2');
  assert.equal(await value(guest, '#match-disc-count'), '2');
  assert.equal(await guest.$eval('#match-disc-choices', (e) => e.hidden), true);
  assert.equal(await host.$eval('#s-lobby', (e) => e.inert), true);
  await host.tap('#match-disc-choices button:nth-child(5)');
  await guest.waitForFunction(() => document.querySelector('#match-disc-count').textContent === '5', { polling: 50 });
  await host.waitForFunction(() => document.querySelector('#match-disc-choices button[aria-pressed=true]').textContent === '5');
  if (process.env.SS_FRISBEE_SHOT) await host.screenshot({ path: `${process.env.SS_FRISBEE_SHOT}-settings.png` });
  await host.keyboard.press('Escape');
  assert.equal(await host.$eval('#s-lobby', (e) => e.inert), false);
  await host.tap('#btn-start');
  await host.waitForFunction(() => window.__S.ph === 'playing');
  await guest.waitForFunction(() => window.__S.ph === 'playing', { polling: 50 });
  assert.equal(await host.evaluate(() => window.__S.snaps.at(-1).fr.length), 5);
  assert.equal(await guest.evaluate(() => window.__S.snaps.at(-1).fr.length), 5);
  await host.tap('#tb-settings');
  assert.equal(await value(host, '#match-disc-count'), '5');
  for (const sel of ['#tb-full', '#tb-sound', '#tb-leave', '#tb-help']) await host.waitForSelector(sel, { visible: true });
  await host.tap('#match-disc-choices button:nth-child(3)');
  await host.waitForFunction(() => document.querySelector('#match-disc-note').textContent.startsWith('Next match: 3'));
  assert.equal(await value(host, '#match-disc-count'), '5');
  assert.equal(await host.evaluate(() => window.__S.snaps.at(-1).fr.length), 5, 'change is queued for the next match');
  await host.tap('#tb-close');

  // Put a stationary disc on open ice, in the local camera's view. Sample its sprite and the surrounding ice.
  const point = await host.evaluate(() => {
    const s = window.__S, me = s.snaps.at(-1).p.find((p) => p.n === s.you);
    const x = me.x * 0.71, y = me.y + 0.8;
    s.ws.send(JSON.stringify({ t: 'dbg', op: 'frisbee', x, y }));
    return { x, y };
  });
  await host.waitForFunction(({ x, y }) => window.__S.snaps.at(-1).fr.some((f) => Math.hypot(f.x - x, f.y - y) < 0.05), {}, point);
  const gold = await host.waitForFunction(async ({ x, y }) => {
    const { proj } = await import('/js/render.js');
    const p = proj(x, y), { ctx, k } = window.__R;
    const px = ctx.getImageData(Math.round((p.x - 12) * k), Math.round((p.y - 23) * k), Math.ceil(24 * k), Math.ceil(20 * k)).data;
    const ice = ctx.getImageData(Math.round((p.x + 12) * k), Math.round((p.y + 2) * k), Math.ceil(12 * k), Math.ceil(12 * k)).data;
    let count = 0, blue = 0;
    for (let i = 0; i < px.length; i += 4) if (px[i] > 215 && px[i + 1] > 125 && px[i + 2] < 125) count++;
    for (let i = 0; i < ice.length; i += 4) if (ice[i + 2] > ice[i + 1] + 15 && ice[i + 1] > ice[i]) blue++;
    return count >= 10 && blue >= ice.length / 8; // allow the disc to reach the interpolated view
  }, { timeout: 3000 }, point);
  assert.equal(await gold.jsonValue(), true, 'the rendered disc visibly contrasts with the blue ice');
  if (process.env.SS_FRISBEE_SHOT) await host.screenshot({ path: `${process.env.SS_FRISBEE_SHOT}-arena.png` });
  // A live two-player reload does not award the other team a forfeit.
  await guest.bringToFront(); await guest.reload({ waitUntil: 'domcontentloaded' });
  await guest.waitForFunction(() => window.__S?.ph === 'playing');
  assert.equal(await host.evaluate(() => window.__S.ph), 'playing');
  // An intentional leave is a forfeit: never show partial scores or win/loss poses.
  await guest.tap('#tb-settings'); await guest.tap('#tb-leave'); await guest.tap('#lv-go');
  await host.waitForFunction(() => window.__S.ph === 'final', { polling: 50 });
  assert.match(await value(host, '#f-title'), /TAKES IT BY FORFEIT$/);
  assert.equal(await host.$$eval('#f-rounds li', (e) => e.length), 0);
  assert.deepEqual(await host.$$eval('.final-cast .captain', (list) => list.map((e) => e.getAttribute('src'))),
    ['/assets/red/idle.png', '/assets/blue/idle.png']);
  assert.deepEqual(errors, []);
  console.log('OK: gold frisbee on ice, shared Settings, host-only changes, and next-match count, reload grace and forfeit poses');
} finally { await b.close(); }
