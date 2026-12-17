// Browser flow: full match -> TRY AGAIN -> lobby -> start; reload mid-game resumes. node tools/flow.mjs [port]
import puppeteer from 'puppeteer-core';
const port = process.argv[2] || 3107;
const b = await puppeteer.launch({ executablePath: '/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'], defaultViewport: { width: 1536, height: 864 } });
const p = await b.newPage(); p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const screen = () => p.evaluate(() => window.__S.screen);
let fails = 0; const ok = (c, m) => { console.log(c ? 'ok  :' : 'FAIL:', m); if (!c) fails++; };
await p.goto(`http://localhost:${port}/?dev`, { waitUntil: 'networkidle0' });
await p.click('#btn-multi'); await p.click('#btn-create'); await wait(300); await p.click('#btn-join-admin'); await wait(400);
for (let i = 0; i < 5; i++) { await p.click('#btn-bot'); await wait(80); }
await p.click('#btn-start'); await p.waitForFunction(() => window.__S.ph === 'playing', { timeout: 20000 }); await wait(2000);
await p.reload({ waitUntil: 'networkidle0' }); await wait(1500);
ok((await screen()) === 'game', 'reload in the middle of a round resumes the game (same username + code)');
await p.waitForFunction(() => window.__S.ph === 'final', { timeout: 120000 }); await wait(600);
ok((await screen()) === 's-final', 'final screen appears after round 3');
await p.click('#btn-again'); await wait(700);
ok((await screen()) === 's-lobby', 'TRY AGAIN goes back to the lobby');
const n = await p.evaluate(() => window.__S.lobby.players.length); ok(n === 6, 'same players are in the lobby again (' + n + ')');
await p.click('#btn-start'); await p.waitForFunction(() => window.__S.ph === 'intro' || window.__S.ph === 'countdown', { timeout: 10000 });
ok(true, 'second match starts'); await wait(500);
await p.evaluate(() => window.__S.ws.send(JSON.stringify({ t: 'leave' })));
await wait(300);
await b.close(); process.exit(fails ? 1 : 0);
