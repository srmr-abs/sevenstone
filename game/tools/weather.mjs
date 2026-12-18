// Browser weather flow. Run with SS_DUMB=1 SS_SPEED=3, then node tools/weather.mjs [port] [screenshot-directory].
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
    if (type === 'rain') await waitForBanner('.bn-active.rain small', 'Movement slowed');
    if (out) await p.screenshot({ path: `${out}/${type}.png` });
    await waitForBanner('.bn-clear', 'WEATHER CLEARED');
    assert.equal((await snapshot()).pd.length, 0);
    await p.waitForFunction(() => window.__S.snaps.at(-1)?.wx.st === 'none' && !document.querySelector('#banner > div'));
  }
  assert.deepEqual(errors, []);
  console.log('OK: both weather warnings, active effects, puddle cleanup and clear ice between events');
} finally { await browser.close(); }
