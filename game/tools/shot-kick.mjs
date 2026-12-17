// Screenshots of the KICK aim and of hidden frisbees. Server: SS_DEBUG=1 SS_DUMB=1 SS_FIRST=blue (so Red = Defenders).  node tools/vis2.mjs [port]
import puppeteer from 'puppeteer-core';
const port = process.argv[2] || 3202, out = '/tmp/work/shots';
const b = await puppeteer.launch({ executablePath: '/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'], defaultViewport: { width: 1536, height: 864 } });
const p = await b.newPage(); p.on('pageerror', (e) => console.log('PAGEERROR', e.message)); p.on('console', (m) => m.type() === 'error' && console.log('console error', m.text()));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const snap = async (n) => { await p.screenshot({ path: `${out}/${n}.png` }); console.log('shot', n); };
await p.goto(`http://localhost:${port}/?dev`, { waitUntil: 'networkidle0' });
await p.click('#btn-multi'); await p.click('#btn-create'); await wait(300); await p.click('#btn-join-admin'); await wait(400);
if ((await p.evaluate(() => window.__S.team)) !== 'red') { await p.click('#btn-switch'); await wait(300); }
for (let i = 0; i < 5; i++) { await p.click('#btn-bot'); await wait(80); }
await p.click('#btn-start');
await p.waitForFunction(() => window.__S.ph === 'playing', { timeout: 20000 }); await wait(400);
const dbg = (o) => p.evaluate((o) => window.__S.ws.send(JSON.stringify({ t: 'dbg', ...o })), o);
console.log('role', await p.evaluate(() => window.__S.snaps.at(-1).roles[window.__S.team]));
await dbg({ op: 'pos', x: 9, y: 4 }); await dbg({ op: 'frisbee', x: 10, y: 4, vx: 0, vy: 0 }); await wait(500);
await snap('k1-near-frisbee');                       // yellow ring: you can kick it
await p.keyboard.down('k'); await wait(300); await snap('k2-kick-held');   // arrow + dotted line + charge ring
await p.keyboard.down('a'); await wait(300); await snap('k3-aim-left'); await p.keyboard.up('a'); await p.keyboard.up('k'); await wait(500);
await dbg({ op: 'pos', x: 4, y: 12 }); await wait(500);
await p.keyboard.down('k'); await wait(300); await snap('k4-far-from-frisbee'); await p.keyboard.up('k');   // grey/red arrow + "get closer"
// frisbees hidden under the controls
await dbg({ op: 'pos', x: -8, y: 9 });
await dbg({ op: 'frisbee', x: -12.4, y: 11.5, vx: 0, vy: 0 }); await dbg({ op: 'frisbee', x: -3.8, y: 11.8, vx: 0, vy: 0 });
await wait(600); await snap('h1-hidden');
await b.close();
