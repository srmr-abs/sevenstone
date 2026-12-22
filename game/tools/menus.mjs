// Entry and lobby browser checks. Start the server, then run: node tools/menus.mjs [port] [screenshot-directory]
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import puppeteer from 'puppeteer-core';

const port = process.argv[2] || 3000, out = process.argv[3];
const url = `http://localhost:${port}`;
const browser = await puppeteer.launch({ executablePath: '/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-gpu'] });
const errors = [];
try {
  if (out) await mkdir(out, { recursive: true });
  const snapshot = async (page, name) => { if (out) await page.screenshot({ path: `${out}/${name}.png` }); };
  const open = async (viewport, query = '') => {
    const page = await browser.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.setViewport(viewport);
    await page.goto(`${url}/${query}`, { waitUntil: 'networkidle0' });
    await page.waitForFunction(() => window.__S.ws?.readyState === WebSocket.OPEN);
    return page;
  };
  const fits = (page, selectors) => page.evaluate((selectors) => {
    const rects = selectors.map((s) => document.querySelector(s).getBoundingClientRect());
    return rects.every((r, i) => r.width > 0 && r.height > 0 && r.top >= 0 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight &&
      rects.slice(i + 1).every((q) => r.right <= q.left || q.right <= r.left || r.bottom <= q.top || q.bottom <= r.top));
  }, selectors);

  const desktop = { width: 1280, height: 720 };
  const phone = { width: 568, height: 320, isMobile: true, hasTouch: true };
  const host = await open(desktop, '?dev');
  assert.ok(await fits(host, ['#btn-solo', '#btn-multi']));
  await snapshot(host, 'modes-desktop');
  await host.click('#btn-multi');
  assert.ok(await fits(host, ['#in-create-name', '#btn-create', '#btn-havecode', '#btn-mode-back']));
  await snapshot(host, 'create-desktop');
  await host.click('[data-edit=in-create-name]'); await host.keyboard.type('Ice Captain'); await host.keyboard.press('Enter');
  await host.click('#btn-create'); await host.waitForSelector('#btn-copy', { visible: true });
  assert.equal(await host.$eval('#created-name', (e) => e.value), 'Ice Captain');
  const code = await host.$eval('#created-code', (e) => e.value);
  assert.match(code, /^ICE\d{4}$/);
  await snapshot(host, 'room-desktop');
  const context = host.browserContext();
  await context.overridePermissions(url, ['clipboard-read', 'clipboard-write']);
  await host.click('#btn-copy');
  await host.waitForFunction(() => document.querySelector('#toast').textContent === 'Code copied!');
  assert.equal(await host.evaluate(() => navigator.clipboard.readText()), code);
  const createdToast = await host.$('#toast span');
  await host.click('#btn-join-admin'); await host.waitForSelector('#btn-start', { visible: true });
  assert.equal((await host.$$('.lineup-slot.vacant')).length, 11);
  const team = await host.evaluate(() => window.__S.team);
  await host.click('#btn-switch');
  await host.waitForFunction((before) => window.__S.team !== before, {}, team);
  await host.click('#code-chip');
  await host.waitForFunction((old) => {
    const toast = document.querySelector('#toast span');
    return toast !== old && toast?.textContent === 'Code copied!';
  }, {}, createdToast);
  assert.equal(await host.evaluate(() => navigator.clipboard.readText()), code);

  const guest = await open(phone);
  assert.ok(await fits(guest, ['#btn-solo', '#btn-multi']));
  await snapshot(guest, 'modes-phone');
  await guest.tap('#btn-multi');
  await guest.tap('#btn-mode-back'); await guest.waitForSelector('#s-home.on');
  await guest.tap('#btn-multi'); await guest.tap('#btn-havecode');
  assert.ok(await fits(guest, ['#in-join-name', '#in-join-code', '#btn-join', '#btn-join-back']));
  await guest.tap('#btn-join');
  assert.match(await guest.$eval('#err-join-code', (e) => e.textContent), /enter/i);
  await guest.tap('#btn-join-back'); await guest.waitForSelector('#btn-create', { visible: true });
  // Shared links still prefill the room code.
  await guest.goto(`${url}/?code=${code}`, { waitUntil: 'networkidle0' });
  await guest.waitForFunction(() => window.__S.ws?.readyState === WebSocket.OPEN);
  assert.equal(await guest.$eval('#in-join-code', (e) => e.value), code.slice(3), 'a shared link fills in the 4 digits; ICE is already on the screen');
  await guest.$eval('#in-join-name', (e) => { e.value = 'WWWWWWWWWWWWWWWW'; });
  await snapshot(guest, 'join-phone');
  await guest.tap('#btn-join'); await guest.waitForSelector('#lobby-wait', { visible: true });
  assert.equal(await guest.$eval('#btn-start', (e) => e.hidden), true);
  assert.ok(await fits(guest, ['#code-chip', '#btn-match-settings', '.lineup.red', '.lineup.blue', '#btn-switch', '#lobby-wait']));
  await snapshot(guest, 'waiting-phone');
  await guest.tap('#btn-match-settings'); await guest.waitForSelector('#team-setting', { visible: true });
  assert.equal((await guest.$$('#team-setting button:not([hidden])')).length, 0, 'guests can only view limits');

  await host.bringToFront(); await host.setViewport({ width: phone.width, height: phone.height });
  await host.click('#btn-match-settings');
  assert.ok(await fits(host, ['#settings-box .box']), 'lobby Settings fits on a small landscape screen');
  const step = async (delta, value) => {
    await host.click(`#team-setting [data-limit="max"][data-step="${delta}"]`);
    await host.waitForFunction((value) => document.querySelector('#team-max').textContent === String(value), {}, value);
  };
  assert.equal((await host.$$('#team-setting [data-limit="min"]')).length, 0);
  await step(-1, 5);
  await guest.waitForFunction(() => document.querySelector('#team-min').textContent === '1' && document.querySelector('#team-max').textContent === '5', { polling: 50 });
  await snapshot(host, 'settings-phone');
  await host.keyboard.press('Escape');
  assert.equal(await host.$eval('#lobby-min', (e) => e.textContent), 'At least 1 player per team to start');
  assert.equal((await host.$$('.lineup-slot')).length, 10);
  await host.click('#btn-match-settings'); await step(1, 6); await host.keyboard.press('Escape');
  await guest.bringToFront(); await guest.keyboard.press('Escape');

  await host.bringToFront(); await host.setViewport(desktop);
  for (let n = 2; n < 12; n++) {
    await host.click('#btn-bot');
    await host.waitForFunction((n) => window.__S.lobby.players.length === n, {}, n + 1);
  }
  for (const side of ['red', 'blue']) {
    assert.equal(await host.$eval(`#cnt-${side}`, (e) => e.textContent), '6 / 6');
    assert.equal((await host.$$(`#rows-${side} .lineup-slot:not(.vacant)`)).length, 6);
  }
  assert.equal(await host.$eval('.lineup-slot.me .slot-tag', (e) => e.textContent), 'You · Host');
  assert.equal(await host.$eval('#btn-switch', (e) => e.disabled), false);
  assert.equal((await host.$eval('#btn-switch', (e) => e.textContent)).trim(), 'Switch team');
  const side = await host.evaluate(() => window.__S.team);
  await host.click('#btn-switch');
  await host.waitForFunction(() => document.querySelector('#lobby-err').textContent.includes('That team is full'));
  assert.equal(await host.evaluate(() => window.__S.team), side);
  await snapshot(host, 'full-lobby-desktop');
  await host.click('#btn-match-settings');
  assert.equal(await host.$eval('#team-setting [data-step="-1"]', (e) => e.disabled), true, 'cannot reduce capacity below the current lineup');
  await host.keyboard.press('Escape');
  await host.click('#btn-start');
  await Promise.all([host, guest].map((page) => page.waitForSelector('#s-intro.on')));
  assert.deepEqual(errors, []);
  console.log('OK: create, join, copy codes, always-available team switch with capacity checks, configurable team limits, full lineups, and match start');
} finally { await browser.close(); }
