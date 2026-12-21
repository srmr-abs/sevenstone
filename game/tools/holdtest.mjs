// Real keyboard test of ACTION with a 1 s building time (the host setting; the default is instant, see feedback.mjs): hold / locked job / quick tap. node tools/holdtest.mjs [port]
// Needs a server started with SS_DEBUG=1 SS_DUMB=1 SS_FIRST=red (Red = Strikers, bots stand still).
import puppeteer from 'puppeteer-core';
const port = process.argv[2] || 3203;
const b = await puppeteer.launch({ executablePath: '/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'], defaultViewport: { width: 1536, height: 864 } });
const p = await b.newPage(); p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await p.goto(`http://localhost:${port}/?dev`, { waitUntil: 'networkidle0' });
await p.click('#btn-multi'); await p.click('#btn-create'); await wait(300); await p.click('#btn-join-admin'); await wait(400);
if ((await p.evaluate(() => window.__S.team)) !== 'red') { await p.click('#btn-switch'); await wait(300); }
for (let i = 0; i < 3; i++) { await p.click('#btn-bot'); await wait(80); }
await p.evaluate(() => window.__S.ws.send(JSON.stringify({ t: 'buildTime', seconds: 1 }))); await wait(300);
await p.click('#btn-start');
await p.waitForFunction(() => window.__S.ph === 'playing', { timeout: 20000 }); await wait(400);
const dbg = (o) => p.evaluate((o) => window.__S.ws.send(JSON.stringify({ t: 'dbg', ...o })), o);
const me = () => p.evaluate(() => { const s = window.__S, l = s.snaps.at(-1), m = l.p.find((q) => q.n === s.you); return { c: m.c, j: m.j, pr: m.pr, tw: l.tw.s.slice(), st: l.st.map((q) => q.n) }; });
let ok = true; const say = (c, msg) => { if (!c) ok = false; console.log(c ? 'ok  :' : 'FAIL:', msg); };
console.log('role', await p.evaluate(() => window.__S.snaps.at(-1).roles[window.__S.team]));

// A. hold ACTION in the ring: the stone is placed after 1 s
await dbg({ op: 'tower', stones: [] }); await dbg({ op: 'pos', x: 0, y: 2.0 }); await dbg({ op: 'carry', n: 7 }); await wait(400);
await p.keyboard.down(' '); await wait(500); let s = await me(); say(s.j === 3 && s.pr > 0.2, `hold shows the PLACE job with a progress ring (job ${s.j}, progress ${s.pr})`);
await wait(900); s = await me(); say(s.tw.join() === '7' && !s.c, 'placed after the hold: tower = ' + s.tw.join());
// B. keep holding with a wrong stone: nothing else happens (no automatic TAKE OFF); release + hold again takes it off
await dbg({ op: 'carry', n: 3 }); await wait(2500); s = await me(); say(s.tw.join() === '7' && s.c === 3, 'still holding: the wrong stone is not placed and nothing is taken off (needs a new press)');
await p.keyboard.up(' '); await wait(150); await p.keyboard.down(' '); await wait(1300); s = await me(); say(s.tw.join() === '7,3', 'release and press again: the wrong stone goes on (' + s.tw.join() + ')');
await p.keyboard.up(' '); await wait(150); await p.keyboard.down(' '); await wait(1100); s = await me(); say(s.c === 3 && s.tw.join() === '7', 'release and press again: TAKE OFF gives the stone back');
await p.keyboard.up(' ');
// C. a very quick tap still picks up a stone
await dbg({ op: 'carry', n: 0 }); await dbg({ op: 'tower', stones: [] }); await dbg({ op: 'pos', x: 6, y: 6 }); await dbg({ op: 'stones', list: [{ n: 4, x: 6.5, y: 6 }] }); await wait(500);
await p.keyboard.down(' '); await p.keyboard.up(' '); await wait(500); s = await me(); say(s.c === 4, 'a very quick tap picks the stone up');
// D. a second tap drops it (outside the ring)
await wait(300); await p.keyboard.down(' '); await wait(40); await p.keyboard.up(' '); await wait(500); s = await me(); say(!s.c && s.st.includes(4), 'a tap drops it again');
await b.close(); process.exit(ok ? 0 : 1);
