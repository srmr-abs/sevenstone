// Solo match on a landscape phone. Run against a server with SS_DEBUG=1 (without SS_DUMB).
import assert from 'node:assert/strict';
import { once } from 'node:events';
import puppeteer from 'puppeteer-core';
import WebSocket from 'ws';

const port = process.argv[2] || 3249;
const browser = await puppeteer.launch({ executablePath: '/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-gpu'] });
const talk = async (request) => {
  const ws = new WebSocket(`ws://localhost:${port}/ws`);
  try {
    await once(ws, 'open', { signal: AbortSignal.timeout(3000) });
    const reply = once(ws, 'message', { signal: AbortSignal.timeout(3000) });
    ws.send(JSON.stringify(request));
    const [message] = await reply;
    return JSON.parse(message.toString());
  } finally { ws.close(); }
};
try {
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewport({ width: 568, height: 320, isMobile: true, hasTouch: true });
  await page.goto(`http://localhost:${port}/`, { waitUntil: 'networkidle0' });
  await page.waitForFunction(() => window.__S.ws?.readyState === WebSocket.OPEN);
  // Simulate an older server that ignores solo messages, then retry on the same page.
  await page.evaluate(() => {
    const ws = window.__S.ws, send = ws.send;
    ws.send = (data) => {
      if (JSON.parse(data).t === 'solo') { ws.send = send; return; }
      send.call(ws, data);
    };
  });
  await page.tap('#btn-solo');
  assert.match(await page.$eval('#solo-status', (el) => el.textContent), /Starting/);
  await page.waitForFunction(() => document.querySelector('#solo-status').textContent.includes('No response') && !document.querySelector('#btn-solo').disabled);
  await page.tap('#btn-solo');
  await page.waitForSelector('#s-intro.on', { visible: true, timeout: 1500 });
  const session = await page.evaluate(() => JSON.parse(sessionStorage.getItem('ss_sess')));
  assert.ok(session.soloId && !session.code);
  assert.equal(await page.evaluate(() => window.__S.code), null);
  const team = await page.evaluate(() => window.__S.team);
  const card = await page.evaluate(() => window.__S.intro.roles[window.__S.team] === 'striker' ? 'red' : 'blue');   // card colour = role
  assert.equal(await page.$eval(`#rc-${card} .matchup-you`, (e) => !e.hidden && e.textContent), 'Your team');
  await page.waitForSelector('body.cd #countdown', { visible: true });
  assert.equal((await talk({ t: 'join', name: 'Guest', code: session.soloId })).msg, 'No room with that code');
  const playing = (round) => page.waitForFunction((round) => {
    const s = window.__S, m = s.snaps.at(-1);
    return s.ph === 'playing' && !document.body.classList.contains('cd') && m?.rn === round && m.p.some((p) => p.n !== s.you && p.tm === s.team && p.mv) &&
      m.p.some((p) => p.tm !== s.team && p.mv);
  }, {}, round);
  const state = () => page.evaluate(() => {
    const s = window.__S, m = s.snaps.at(-1);
    return { role: m.roles[s.team], time: m.time, players: m.p.map((p) => p.tm) };
  });
  await playing(1);
  const first = await state();
  assert.deepEqual(first.players.sort(), [...Array(4).fill('blue'), ...Array(4).fill('red')]);
  assert.ok(first.time > 0 && first.time <= 300, 'the regular round timer runs');
  await page.reload({ waitUntil: 'networkidle0' });
  await playing(1);
  const resumed = await state();
  assert.ok(resumed.time < first.time && resumed.role === first.role, 'reloading resumes the same round');

  for (const round of [1, 2, 3]) {
    if (round > 1) await playing(round);
    if (round === 2) assert.notEqual((await state()).role, first.role, 'your team switches roles in round two');
    await page.evaluate(() => window.__S.ws.send(JSON.stringify({ t: 'dbg', op: 'time', v: .1 })));
    await page.waitForSelector('#s-roundend.on');
    assert.match(await page.$eval('#re-round', (e) => e.textContent), new RegExp(`Round ${round} of 3`));
    await page.tap('#btn-next');
    if (round < 3) await page.waitForSelector('#s-intro.on');
  }
  await page.waitForSelector('#s-final.on');
  assert.equal((await page.$$('#f-rounds li')).length, 3);
  const teams = await page.evaluate(() => window.__S.final.rosters);
  assert.deepEqual(teams[team].map((p) => p.bot).sort(), [false, true, true, true]);
  assert.deepEqual(teams[team === 'red' ? 'blue' : 'red'].map((p) => p.bot), [true, true, true, true]);
  await page.tap('#btn-again');
  await page.waitForSelector('#s-intro.on');
  await playing(1);
  await page.tap('#tb-settings'); await page.tap('#tb-leave'); await page.tap('#lv-go');
  await page.waitForSelector('#s-home.on');
  assert.equal(await page.evaluate(() => sessionStorage.getItem('ss_sess')), null);
  assert.equal((await talk({ t: 'resumeSolo', id: session.soloId })).t, 'error');
  assert.deepEqual(errors, []);
  console.log('OK: start timeout and retry, private 4v4 with active bots, refresh, role swap, three rounds, rematch and leave');
} finally { await browser.close(); }
