// Among Us style facing: the picture flips to the last left / right you walked; up / down keeps it; no flicker. node tools/facetest.mjs [port]
import puppeteer from 'puppeteer-core';
const port = process.argv[2] || 3203;
const b = await puppeteer.launch({ executablePath: '/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'], defaultViewport: { width: 1536, height: 864 } });
const p = await b.newPage(); p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await p.goto(`http://localhost:${port}/?dev`, { waitUntil: 'networkidle0' });
await p.click('#btn-multi'); await p.click('#btn-create'); await wait(300); await p.click('#btn-join-admin'); await wait(400);
for (let i = 0; i < 3; i++) { await p.click('#btn-bot'); await wait(80); }
await p.click('#btn-start');
await p.waitForFunction(() => window.__S.ph === 'playing', { timeout: 20000 }); await wait(400);
const dbg = (o) => p.evaluate((o) => window.__S.ws.send(JSON.stringify({ t: 'dbg', ...o })), o);
await dbg({ op: 'pos', x: 10, y: 8 }); await wait(400);
const dir = () => p.evaluate(() => window.__R.dir[window.__S.you]);
let ok = true; const say = (c, msg) => { if (!c) ok = false; console.log(c ? 'ok  :' : 'FAIL:', msg); };
const hold = async (keys, ms = 350) => { for (const k of keys) await p.keyboard.down(k); await wait(ms); for (const k of keys) await p.keyboard.up(k); await wait(80); };
await hold(['a']); say((await dir()) === -1, 'walk left -> faces left');
await hold(['w']); say((await dir()) === -1, 'walk up -> still faces left');
await hold(['s']); say((await dir()) === -1, 'walk down -> still faces left');
await hold(['d']); say((await dir()) === 1, 'walk right -> faces right');
await hold(['a', 'w']); say((await dir()) === -1, 'walk up-left -> faces left');
await hold(['d', 's']); say((await dir()) === 1, 'walk down-right -> faces right');
// a nearly vertical walk never flips: record every flip while the stick wobbles around straight up
await p.evaluate(() => { window.__flips = 0; let last = window.__R.dir[window.__S.you]; setInterval(() => { const d = window.__R.dir[window.__S.you]; if (d !== last) { window.__flips++; last = d; } }, 5); });
for (let i = 0; i < 6; i++) { await p.keyboard.down('w'); await wait(120); await p.keyboard.down(i % 2 ? 'a' : 'd'); await wait(30); await p.keyboard.up(i % 2 ? 'a' : 'd'); await wait(100); await p.keyboard.up('w'); }
const flips = await p.evaluate(() => window.__flips); say(flips <= 6, `wobbling around straight up: ${flips} flips (each tap to a side may flip once, never more)`);
await b.close(); process.exit(ok ? 0 : 1);
