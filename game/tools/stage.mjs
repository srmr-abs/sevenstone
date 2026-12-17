// Stage special situations with the SS_DEBUG helper and screenshot them. node tools/stage.mjs [port] [team]
import puppeteer from 'puppeteer-core';
import fs from 'fs';
import { C } from '../shared/constants.js';
const port = process.argv[2] || 3106, team = process.argv[3] || 'red', out = '/tmp/work/stage'; fs.mkdirSync(out, { recursive: true });
const b = await puppeteer.launch({ executablePath: '/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'], defaultViewport: { width: 1536, height: 864 } });
const p = await b.newPage(); p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await p.goto(`http://localhost:${port}/?dev`, { waitUntil: 'networkidle0' });
await p.click('#btn-multi'); await p.click('#btn-create'); await wait(300); await p.click('#btn-join-admin'); await wait(400);
if ((await p.evaluate(() => window.__S.team)) !== team) { await p.click('#btn-switch'); await wait(300); }
for (let i = 0; i < 5; i++) { await p.click('#btn-bot'); await wait(80); }
await p.click('#btn-start');
await p.waitForFunction(() => window.__S.ph === 'playing', { timeout: 20000 }); await wait(300);
const dbg = (o) => p.evaluate((o) => window.__S.ws.send(JSON.stringify({ t: 'dbg', ...o })), o);
const bots = await p.evaluate(() => window.__S.snaps.at(-1).p.filter((q) => q.n !== window.__S.you && q.tm === window.__S.team).map((q) => q.n));
const opp = await p.evaluate(() => window.__S.snaps.at(-1).p.filter((q) => q.tm !== window.__S.team).map((q) => q.n));
const shot = async (n, ms = 350) => { await wait(ms); await p.screenshot({ path: `${out}/${n}.png` }); console.log('shot', n); };
const reset = async () => { await dbg({ op: 'time', v: 120 }); await dbg({ op: 'weather', type: 'wind' }); await p.keyboard.up(' '); };
const scene = process.argv[4] || 'all';
// 07/09 thaw + stacking
await dbg({ op: 'tower', stones: [7, 6] }); await dbg({ op: 'carry', n: 5 }); await dbg({ op: 'pos', x: 0.2, y: 2.0 });
await dbg({ op: 'pos', name: bots[0], x: -2.3, y: 3.0 }); await dbg({ op: 'freeze', name: bots[0] }); await dbg({ op: 'shield', name: bots[1], v: 5 }); await dbg({ op: 'pos', name: bots[1], x: -6, y: 4 });
await p.keyboard.down(' '); await shot('07-thaw-or-stack', 450); await p.keyboard.up(' ');
// shield on me + hidden behind tower
await dbg({ op: 'shield', v: 5 }); await dbg({ op: 'pos', x: 0, y: -1.3 }); await dbg({ op: 'pos', name: bots[1], x: 2.5, y: 3.5 }); await shot('08-shield-hidden', 500);
// wobbly tower
await dbg({ op: 'tower', stones: [7, 3, 6] }); await dbg({ op: 'pos', x: 4, y: 5 }); await shot('09-wobbly', 300);
// weather warn / wind / cleared / rain
const [wind, rain] = C.WEATHER_WINDOWS;
const seek = (elapsed) => dbg({ op: 'time', v: C.ROUND_TIME - elapsed });
await dbg({ op: 'weather', type: 'wind', ang: 0.4 });
await seek(wind.start - C.WARN_LEN); await shot('11-warn-wind', 600);
await seek(wind.start + 1); await shot('12-wind', 900);
await seek(wind.end); await shot('13-cleared', 600);
await seek(rain.start - C.WARN_LEN); await shot('19-warn-rain', 700);
await seek(rain.start + 1); await shot('20-rain', 900);
// tower falls
await dbg({ op: 'time', v: 100 }); await dbg({ op: 'tower', stones: [7, 6, 5, 4] }); await dbg({ op: 'pos', x: -6, y: 5 });
await dbg({ op: 'frisbee', x: 4.2, y: 0.1, vx: -14, vy: 0 }); await shot('14-tower-falls', 250); await shot('14b-tower-falls', 400);
// final seconds + time up
await dbg({ op: 'time', v: 7.2 }); await shot('15-final-seconds', 300);
await dbg({ op: 'time', v: 0.05 }); await shot('16-time-up', 900);
await b.close();
