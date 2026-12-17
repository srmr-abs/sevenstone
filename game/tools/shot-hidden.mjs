// Frisbees and stones under the controls / mini map / behind a bush: markers must show. Server: SS_DEBUG=1 SS_DUMB=1.  node tools/vis3.mjs [port]
import puppeteer from 'puppeteer-core';
const port = process.argv[2] || 3201, out = '/tmp/work/shots';
const b = await puppeteer.launch({ executablePath: '/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'], defaultViewport: { width: 1536, height: 864 } });
const p = await b.newPage(); p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await p.goto(`http://localhost:${port}/?dev`, { waitUntil: 'networkidle0' });
await p.click('#btn-multi'); await p.click('#btn-create'); await wait(300); await p.click('#btn-join-admin'); await wait(400);
for (let i = 0; i < 3; i++) { await p.click('#btn-bot'); await wait(80); }
await p.click('#btn-start');
await p.waitForFunction(() => window.__S.ph === 'playing', { timeout: 20000 }); await wait(400);
const dbg = (o) => p.evaluate((o) => window.__S.ws.send(JSON.stringify({ t: 'dbg', ...o })), o);
await dbg({ op: 'pos', x: 0, y: 8 }); await wait(700);
// world point that is drawn at a given screen point (camera follows me)
const at = (sx, sy) => p.evaluate(async (sx, sy) => { const R = await import('/js/render.js'); let best = null;
  for (let x = -20; x <= 20; x += 0.1) for (let y = -13; y <= 15; y += 0.1) { const P = R.proj(x, y), d = Math.hypot(P.x - sx, P.y - sy); if (!best || d < best.d) best = { d, x, y }; } return best; }, sx, sy);
const spots = [[170, 700], [1260, 770], [1425, 770], [768, 780], [500, 400]];
const stones = [];
for (const [sx, sy] of spots) { const w = await at(sx, sy); console.log('screen', sx, sy, '-> world', w.x.toFixed(1), w.y.toFixed(1)); stones.push(w); }
await dbg({ op: 'frisbee', x: stones[0].x, y: stones[0].y, vx: 0, vy: 0 });
await dbg({ op: 'frisbee', x: stones[1].x, y: stones[1].y, vx: 0, vy: 0 });
await dbg({ op: 'frisbee', x: stones[2].x, y: stones[2].y, vx: 0, vy: 0 });
await dbg({ op: 'stones', list: [{ n: 3, x: stones[3].x, y: stones[3].y }, { n: 5, x: stones[4].x, y: stones[4].y }] });
await wait(700); await p.screenshot({ path: `${out}/h2-hidden.png` }); console.log('shot h2-hidden');
await b.close();
