// Full three-round recap flow with phone and desktop in the same match. Server: SS_DEBUG=1 SS_DUMB=1 SS_FIRST=blue PORT=3212 node server/index.js
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';

const port = process.argv[2] || 3212;
const b = await puppeteer.launch({ executablePath: '/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-gpu'] });
try {
  const p = await b.newPage(), desktop = await b.newPage(), errors = [];
  for (const page of [p, desktop]) {
    page.setDefaultTimeout(15000);
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.text().startsWith('frame error')) errors.push(m.text()); });
  }
  await p.setViewport({ width: 844, height: 390, isMobile: true, hasTouch: true });
  await desktop.setViewport({ width: 1364, height: 768 });
  const result = (page, screen) => page.$eval(`${screen}.on`, (e) => ({
    scene: e.className, heading: e.querySelector('h1').textContent,
    detail: [...e.querySelectorAll('.award-names, .medal-score, .final-total')].map((e) => e.textContent),
    cast: [...e.querySelectorAll('.captain')].map((e) => e.getAttribute('src')),
  }));
  const playing = (n) => p.waitForFunction((n) => window.__S.ph === 'playing' && window.__S.snaps.at(-1)?.rn === n, {}, n);
  const stage = (props) => p.evaluate((props) => window.__S.ws.send(JSON.stringify({ t: 'dbg', ...props })), props);
  const txt = (sel) => p.$eval(sel, (e) => e.textContent);
  const shot = async (suffix) => {
    if (!process.env.SS_RESULTS_SHOT) return;
    await new Promise((r) => setTimeout(r, 1500));
    await p.screenshot({ path: `${process.env.SS_RESULTS_SHOT}-${suffix}.png` });
  };

  await p.bringToFront();
  await p.goto(`http://localhost:${port}/?dev`, { waitUntil: 'networkidle0' });
  await p.waitForFunction(() => window.__S.ws?.readyState === WebSocket.OPEN);
  await p.click('#btn-multi'); await p.click('#btn-create'); await p.waitForSelector('#btn-join-admin', { visible: true }); await p.click('#btn-join-admin');
  await p.waitForSelector('#btn-start', { visible: true });
  const code = await txt('#lobby-code');
  await desktop.bringToFront();
  await desktop.goto(`http://localhost:${port}/?code=${code}`, { waitUntil: 'networkidle0' });
  await desktop.$eval('#in-join-name', (e) => { e.value = 'Desktop Player'; });
  await desktop.click('#btn-join'); await desktop.waitForSelector('#s-lobby.on');
  await p.bringToFront();
  for (let i = 0; i < 2; i++) await p.click('#btn-bot');
  await p.waitForFunction(() => window.__S.lobby.players.length === 4);
  await p.click('#btn-start');
  await playing(1);
  const [striker, defender] = await p.evaluate(() => {
    const { p, roles } = window.__S.snaps.at(-1);
    return ['striker', 'defender'].map((role) => p.find((q) => roles[q.tm] === role).n);
  });
  await stage({ op: 'pos', name: striker, x: 5, y: 6 });
  await stage({ op: 'frisbee', name: defender, x: 7, y: 6, vx: -12 });
  await p.waitForFunction((name) => window.__S.snaps.at(-1).p.some((q) => q.n === name && q.fz > 0 && q.fz < 6.8), {}, striker);

  const stones = [[7, 6, 5], [], [7, 6, 5, 4, 3, 2, 1]];
  const builders = [];
  for (let i = 0; i < stones.length; i++) {
    await playing(i + 1);
    builders.push(await p.evaluate(() => Object.keys(window.__S.snaps.at(-1).roles).find((t) => window.__S.snaps.at(-1).roles[t] === 'striker')));
    await stage({ op: 'tower', stones: stones[i] });
    if (i < 2) await stage({ op: 'time', v: 0.05 });
    await p.waitForSelector('#s-roundend', { visible: true });
    await desktop.waitForFunction(() => document.querySelector('#s-roundend').classList.contains('on'), { polling: 50 });
    assert.deepEqual(await result(p, '#s-roundend'), await result(desktop, '#s-roundend'));
    assert.ok((await txt('#re-round')).startsWith(`Round ${i + 1} of 3 complete`));
    assert.equal(await p.$$eval('#re-stack .recap-stone', (list) => list.length), stones[i].length);
    assert.equal(await p.$eval('#s-final', (e) => e.classList.contains('on')), false);
    assert.equal(await p.$$eval('#f-rounds li', (list) => list.length), 0, 'no scores sent to the final UI before reveal');
    if (i === 0) {
      assert.equal(await txt('#re-frozen .award-names'), striker);
      assert.equal(await txt('#re-freezer .award-names'), defender);
      assert.equal(await txt('#re-frozen .award-time'), await txt('#re-freezer .award-time'));
      await shot('recap');
      await p.reload({ waitUntil: 'networkidle0' });
      await p.waitForSelector('#s-roundend', { visible: true });
      assert.equal(await txt('#re-freezer .award-names'), defender, 'reconnect restores the recap');
    } else assert.equal(await txt('#re-frozen .award-names'), 'Stayed warm all round');
    assert.equal(await txt('#btn-next'), i === 2 ? 'REVEAL THE WINNER' : `ON TO ROUND ${i + 2}`);
    await desktop.$eval('#btn-next', (e) => e.click());
    await p.click('#btn-next');
  }
  await p.waitForSelector('#s-final', { visible: true });
  await desktop.waitForFunction(() => document.querySelector('#s-final').classList.contains('on'), { polling: 50 });
  assert.deepEqual(await result(p, '#s-final'), await result(desktop, '#s-final'));
  const final = await p.evaluate(() => window.__S.final);
  assert.equal(await p.$eval(`#f-${final.winner} .captain`, (e) => e.getAttribute('src')), `/assets/${final.winner}/cheer.png`);
  const losingTeam = final.winner === 'red' ? 'blue' : 'red';
  assert.equal(await p.$eval(`#f-${losingTeam} .captain`, (e) => e.getAttribute('src')), `/assets/${losingTeam}/sad.png`);
  assert.equal(final.rounds.length, 3);
  assert.equal(final.rounds[0][builders[0]], 30);
  assert.equal(final.rounds[0][builders[1]], 5);
  assert.deepEqual(final.rounds[1], { red: 0, blue: 0 });
  assert.ok(final.rounds[2][builders[2]] >= 70);
  assert.equal(await txt('#f-title'), `${final.winner === 'red' ? 'TEAM A' : 'TEAM B'} OWNS THE ICE!`);
  for (const [i, r] of final.rounds.entries()) {
    assert.deepEqual(await p.$$eval(`#f-rounds li:nth-child(${i + 1}) .medal-score span`, (list) => list.map((e) => Number(e.textContent.replace(/^\s*[AB]/, '')))), [r.red, r.blue]);
  }
  for (const t of ['red', 'blue']) assert.equal(await txt(`#f-${t} .final-total`), `${final.totals[t]} PTS`);
  await shot('final');
  await p.click('#btn-again'); await p.waitForSelector('#s-lobby', { visible: true });
  assert.deepEqual(errors, []);
  console.log('OK: matching phone/desktop recaps and ceremony, both award names, reconnect, scores, winner poses and replay');
} finally { await b.close(); }
