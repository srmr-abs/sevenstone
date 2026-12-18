// Browser weather flow. Run with SS_DEBUG=1 SS_DUMB=1 SS_SPEED=3, then node tools/weather.mjs [port] [screenshot-directory].
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import puppeteer from 'puppeteer-core';
import { C } from '../shared/constants.js';

const port = process.argv[2] || 3250, out = process.argv[3];
if (out) await mkdir(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath: '/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-gpu'] });
try {
  const p = await browser.newPage(), errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.text().startsWith('frame error')) errors.push(m.text()); });
  await p.setViewport({ width: 568, height: 320, isMobile: true, hasTouch: true });
  await p.goto(`http://localhost:${port}/`, { waitUntil: 'networkidle0' });
  await p.waitForFunction(() => window.__S.ws?.readyState === WebSocket.OPEN);
  await p.tap('#btn-solo');
  await p.waitForFunction(() => window.__S.ph === 'playing' && window.__S.snaps.at(-1)?.ph === 'playing');
  const first = await p.evaluate(() => window.__S.snaps.at(-1).wx.type);
  const waitForBanner = (selector, text) => p.waitForFunction((selector, text) =>
    document.querySelector(`#banner ${selector}`)?.textContent.includes(text), {}, selector, text);
  const snapshot = () => p.evaluate(() => window.__S.snaps.at(-1));

  for (const [i, wave] of C.WEATHER_WINDOWS.entries()) {
    const type = i === 0 ? first : first === 'wind' ? 'rain' : 'wind';
    const name = type === 'wind' ? 'CROSS WIND' : 'STICKY RAIN';
    await waitForBanner('.bn-warn', `${name} IN`);
    assert.ok(C.ROUND_TIME - (await snapshot()).time < wave.start);
    await waitForBanner(`.bn-active.${type}`, name);
    const s = await snapshot(), elapsed = C.ROUND_TIME - s.time;
    assert.ok(elapsed >= wave.start - 0.05 && elapsed < wave.end);
    assert.equal(s.pd.length, type === 'rain' ? C.PUDDLES : 0);
    if (type === 'rain') {
      await waitForBanner('.bn-active.rain small', 'Movement slowed');
      await p.evaluate(() => window.__S.ws.send(JSON.stringify({ t: 'dbg', op: 'pos', x: 0, y: 13.6 })));
      await p.waitForFunction(() => window.__S.snaps.at(-1).p.some((p) => p.n === window.__S.you && p.y === 13.6));
      await p.keyboard.down('d');
      await p.waitForFunction(() => window.__P.wet === 1 && window.__S.snaps.at(-1).p.some((p) => p.n === window.__S.you && p.wet === 1));
      await p.keyboard.up('d');
    }
    if (out) await p.screenshot({ path: `${out}/${type}.png` });
    await waitForBanner('.bn-clear', 'WEATHER CLEARED');
    const cleared = await snapshot();
    assert.equal(cleared.pd.length, 0);
    if (type === 'rain') {
      const name = await p.evaluate(() => window.__S.you), before = cleared.p.find((q) => q.n === name);
      assert.equal(before.wet, 1, 'rain residue stays on the player after the puddles clear');
      assert.equal(await p.evaluate(() => window.__P.wet), 1, 'the phone agrees while standing still');
      await p.keyboard.down('d');
      await p.waitForFunction(() => window.__P.wet > 0 && window.__P.wet < 1 &&
        window.__S.snaps.at(-1).p.some((p) => p.n === window.__S.you && p.wet > 0 && p.wet < 1));
      await p.waitForFunction(() => window.__P.wet === 0 && window.__P.mud === 0 &&
        window.__S.snaps.at(-1).p.some((p) => p.n === window.__S.you && p.wet === 0 && p.mud === 0));
      await p.keyboard.up('d');
      const after = (await snapshot()).p.find((q) => q.n === name);
      assert.ok(after.x - before.x >= C.STICKY_TRAIL - 0.03, 'full speed returns after walking the trail distance');
    }
    await p.waitForFunction(() => window.__S.snaps.at(-1)?.wx.st === 'none' && !document.querySelector('#banner > div'));
  }
  assert.deepEqual(errors, []);
  console.log('OK: both weather events, puddle cleanup, and distance-based residue on the phone and server');
} finally { await browser.close(); }
