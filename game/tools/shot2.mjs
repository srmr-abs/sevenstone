// Full match walkthrough (server needs SS_SPEED>1): screenshots of weather, round end, final.
import puppeteer from 'puppeteer-core';
import fs from 'fs';
const port = process.argv[2] || 3101, out = '/tmp/work/shots2'; fs.mkdirSync(out, { recursive: true });
const b = await puppeteer.launch({ executablePath: '/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'], defaultViewport: { width: 1536, height: 864 } });
const p = await b.newPage();
p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
p.on('console', (m) => { if (m.type() === 'error') console.log('console error', m.text()); });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const snap = async (n) => { await p.screenshot({ path: `${out}/${n}.png` }); console.log('shot', n); };
const st = () => p.evaluate(() => { const s = window.__S, l = s.snaps[s.snaps.length - 1]; return { ph: s.ph, time: l ? l.time : null, wx: l ? l.wx : null, screen: s.screen }; });
await p.goto(`http://localhost:${port}/?dev`, { waitUntil: 'networkidle0' });
await p.click('#btn-multi'); await p.click('#btn-create'); await wait(400); await snap('a-created');
await p.click('#btn-join-admin'); await wait(500);
for (let i = 0; i < 5; i++) { await p.click('#btn-bot'); await wait(100); }
await p.click('#btn-start');
const shots = new Set();
for (let i = 0; i < 4000; i++) {
  const s = await st();
  if (s.ph === 'playing' && s.wx) {
    const k = `${s.wx.st}-${s.wx.type}`;
    if (['warn', 'active', 'cleared'].includes(s.wx.st) && !shots.has(k + s.screen)) { shots.add(k + s.screen); await snap(`w-${k}`); }
  }
  if (s.ph === 'ending' && !shots.has('end' + s.time)) { shots.add('end' + s.time); await snap('ending'); }
  if (s.ph === 'roundEnd' && !shots.has('re')) { shots.add('re'); await wait(300); await snap('roundend'); await p.click('#btn-next'); await wait(500); await snap('roundend-wait'); shots.delete('re'); await wait(1500); }
  if (s.ph === 'final') { await wait(500); await snap('final'); break; }
  await wait(100);
}
await b.close();
