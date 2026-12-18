// Main menu options and direct exits on a landscape phone. node tools/home.mjs [port] [screenshot-directory]
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import puppeteer from 'puppeteer-core';

const port = process.argv[2] || 3000, out = process.argv[3];
const browser = await puppeteer.launch({ executablePath: '/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-gpu'] });
try {
  if (out) await mkdir(out, { recursive: true });
  const p = await browser.newPage(), errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.setViewport({ width: 568, height: 320, isMobile: true, hasTouch: true });
  const screenshot = (name) => out && p.screenshot({ path: `${out}/${name}.png` });
  const ready = () => p.waitForFunction(() => window.__S.ws?.readyState === WebSocket.OPEN);
  const visible = (selector) => p.waitForSelector(selector, { visible: true });
  const text = (selector) => p.$eval(selector, (e) => e.textContent);
  const maxStep = (n) => `[data-limit="max"][data-step="${n}"]`;
  const step = (n) => p.tap(maxStep(n));
  const fits = (selectors) => p.evaluate((sels) => {
    const rects = sels.map((s) => document.querySelector(s).getBoundingClientRect());
    return rects.every((r, i) => r.width && r.height && r.top >= 0 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight &&
      rects.slice(i + 1).every((q) => r.right <= q.left || q.right <= r.left || r.bottom <= q.top || q.bottom <= r.top));
  }, selectors);

  const url = `http://localhost:${port}/`;
  // Give the main tab more than one document so it is not script-closable.
  await p.goto(`${url}?exit-test=previous`);
  await p.evaluate(() => localStorage.setItem('ss_match_defaults', JSON.stringify({ min: 1, max: 1 })));
  await p.goto(url, { waitUntil: 'networkidle0' }); await ready();
  assert.ok(await fits(['#btn-home-settings', '#btn-install', '#btn-exit', '#btn-solo', '#btn-multi']));
  for (const id of ['#btn-home-settings', '#btn-exit']) {
    assert.ok(await p.$eval(id, (b) => b.querySelector('svg use') && b.getAttribute('aria-label') && !b.textContent.trim()));
  }
  await screenshot('home-phone');
  await p.tap('#btn-home-settings');
  assert.ok(await fits(['#settings-box .box']), 'all home settings fit a small landscape screen');
  await screenshot('home-settings-phone');
  await p.tap('#tb-sound'); assert.equal(await text('#tb-sound-state'), 'Off');
  await p.tap('#match-disc-choices button:nth-child(5)');
  assert.equal(await text('#team-min'), '1');
  assert.equal((await p.$$('[data-limit="min"]')).length, 0);
  assert.equal(await text('#team-max'), '2', 'an old capacity of one becomes two');
  assert.equal(await p.$eval(maxStep(-1), (e) => e.disabled), true);
  for (let max = 3; max <= 6; max++) {
    await step(1); assert.equal(await text('#team-max'), String(max));
  }
  assert.equal(await p.$eval(maxStep(1), (e) => e.disabled), true);
  await step(-1); await step(-1); assert.equal(await text('#team-max'), '4');
  await p.tap('#tb-help'); await visible('#controls-box.on'); await p.tap('#help-back');
  if (await p.$eval('#tb-full', (b) => !b.disabled)) {
    await p.tap('#tb-full'); await p.waitForFunction(() => !!document.fullscreenElement);
    await p.tap('#tb-full'); await p.waitForFunction(() => !document.fullscreenElement);
  }
  await p.reload({ waitUntil: 'networkidle0' }); await ready();
  await p.tap('#btn-home-settings');
  assert.equal(await text('#tb-sound-state'), 'Off');
  assert.equal(await text('#match-disc-count'), '5');
  assert.equal(await text('#team-min'), '1'); assert.equal(await text('#team-max'), '4');
  await p.tap('#tb-close');

  await p.tap('#btn-solo'); await visible('#s-intro.on');
  assert.deepEqual(await p.evaluate(() => window.__S.intro.counts), { red: 4, blue: 4 });
  await p.waitForFunction(() => window.__S.ph === 'playing' && !document.body.classList.contains('cd') && window.__S.snaps.at(-1)?.fr.length === 5);
  assert.ok(await fits(['#btn-game-exit', '#tb-settings', '#clock']));
  await screenshot('game-exit-phone');
  await p.tap('#btn-game-exit'); await visible('#leave-box.on'); await p.tap('#lv-go'); await visible('#s-home.on');
  assert.equal(await p.evaluate(() => sessionStorage.getItem('ss_sess')), null);

  await p.tap('#btn-multi'); await p.tap('#btn-create'); await visible('#btn-join-admin');
  await p.tap('#btn-join-admin'); await visible('#s-lobby.on');
  assert.deepEqual(await p.evaluate(() => { const { min, max, frisbeeCount } = window.__S.lobby; return { min, max, frisbeeCount }; }),
    { min: 1, max: 4, frisbeeCount: 5 });
  assert.ok(await fits(['#btn-lobby-exit', '#btn-match-settings', '#code-chip']));
  await p.tap('#btn-lobby-exit'); await visible('#leave-box.on'); await p.tap('#lv-go'); await visible('#s-home.on');

  await p.tap('#btn-home-settings');
  if (await p.$eval('#tb-full', (b) => !b.disabled)) {
    await p.tap('#tb-full'); await p.waitForFunction(() => !!document.fullscreenElement);
  }
  await p.tap('#tb-close');
  const departed = p.waitForNavigation({ timeout: 10000 });
  await p.tap('#btn-exit'); await departed;
  assert.equal(p.url(), 'about:blank');
  assert.ok(await p.evaluate(() => !document.fullscreenElement && !document.querySelector('#stage')));
  await p.goto(url, { waitUntil: 'networkidle0' }); await ready();
  await p.tap('#btn-home-settings'); assert.equal(await text('#match-disc-count'), '5');

  const popupPromise = new Promise((resolve) => p.once('popup', resolve));
  await p.evaluate((href) => { window.open(href); }, url);
  const popup = await popupPromise;
  await popup.waitForSelector('#btn-exit', { visible: true });
  await Promise.all([new Promise((resolve) => popup.once('close', resolve)), popup.click('#btn-exit')]);
  assert.deepEqual(errors, []);
  console.log('OK: arena Settings and icons, persisted defaults, fullscreen and controls, leave matches, exit browser tab or close window');
} finally { await browser.close(); }
