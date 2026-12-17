// Exact-stop test with a slow network: node tools/predtest.mjs [port] [oneWayDelayMs]
// Needs a server started with SS_DEBUG=1 SS_DUMB=1 (bots stand still).
// Walks, lets go, and checks the player stops on the SAME spot (right away and after the server has answered).
import puppeteer from 'puppeteer-core';
const port = process.argv[2] || 3201, delay = Number(process.argv[3] ?? 120);
const b = await puppeteer.launch({ executablePath: '/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'], defaultViewport: { width: 1536, height: 864 } });
const p = await b.newPage(); p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await p.goto(`http://localhost:${port}/?dev`, { waitUntil: 'networkidle0' });
await p.click('#btn-multi'); await p.click('#btn-create'); await wait(300); await p.click('#btn-join-admin'); await wait(400);
for (let i = 0; i < 3; i++) { await p.click('#btn-bot'); await wait(80); }
await p.click('#btn-start');
await p.waitForFunction(() => window.__S.ph === 'playing', { timeout: 20000 }); await wait(300);
const dbg = (o) => p.evaluate((o) => window.__S.ws.send(JSON.stringify({ t: 'dbg', ...o })), o);
await p.evaluate((d) => {   // fake a slow network: every message waits d ms in each direction
  const ws = window.__S.ws, send = ws.send.bind(ws), om = ws.onmessage;
  ws.send = (x) => setTimeout(() => send(x), d); ws.onmessage = (e) => setTimeout(() => om(e), d);
}, delay);
const state = () => p.evaluate(() => { const s = window.__S, l = s.snaps.at(-1), m = l.p.find((q) => q.n === s.you); return { px: window.__P.x, py: window.__P.y, sx: m.x, sy: m.y }; });
let ok = true; const say = (c, msg) => { if (!c) ok = false; console.log(c ? 'ok  :' : 'FAIL:', msg); };
await dbg({ op: 'pos', x: -12, y: 8 }); await wait(600 + 2 * delay);
for (const [key, name] of [['d', 'right'], ['s', 'down'], ['a', 'left'], ['w', 'up']]) {
  await p.keyboard.down(key); await wait(900); await p.keyboard.up(key);
  const t0 = await state(); await wait(60); const t1 = await state(); await wait(1200 + 2 * delay); const t2 = await state();
  const slide = Math.hypot(t2.px - t0.px, t2.py - t0.py), slide2 = Math.hypot(t1.px - t0.px, t1.py - t0.py), srv = Math.hypot(t2.sx - t2.px, t2.sy - t2.py);
  say(slide2 < 0.08 && slide < 0.1, `${name}: stops on the spot (moved ${slide2.toFixed(3)} right after release, ${slide.toFixed(3)} after the server answered)`);
  say(srv < 0.3, `${name}: server agrees with the phone (${srv.toFixed(3)} apart; phone minus server = ${(t2.px - t2.sx).toFixed(3)}, ${(t2.py - t2.sy).toFixed(3)})`);
}
await b.close(); process.exit(ok ? 0 : 1);
