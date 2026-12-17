// Headless walkthrough with screenshots: node tools/shot.mjs [port]
import puppeteer from 'puppeteer-core';
import fs from 'fs';
const port = process.argv[2] || 3100, out = '/tmp/work/shots'; fs.mkdirSync(out, { recursive: true });
const b = await puppeteer.launch({ executablePath: '/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu', '--window-size=1536,864'], defaultViewport: { width: 1536, height: 864 } });
const p = await b.newPage();
p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('console', m.type(), m.text()); });
p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
const snap = async (n) => { await p.screenshot({ path: `${out}/${n}.png` }); console.log('shot', n); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await p.goto(`http://localhost:${port}/?dev`, { waitUntil: 'networkidle0' });
await wait(500); await snap('01-create');
await p.click('#btn-multi'); await p.click('#btn-create'); await wait(600); await snap('02-created');
await p.click('#btn-join-admin'); await wait(600);
for (let i = 0; i < 5; i++) { await p.click('#btn-bot'); await wait(120); }
await wait(300); await snap('03-lobby');
await p.click('#btn-start'); await wait(900); await snap('04-intro');
await wait(3600); await snap('05-countdown');
await wait(3500); await snap('06-play');
// move around: hold keys
await p.keyboard.down('d'); await wait(1500); await p.keyboard.up('d'); await snap('06b-play');
await wait(8000); await snap('07-play');
await wait(15000); await snap('08-play');
console.log(await p.evaluate(() => JSON.stringify({ ph: window.__S.ph, you: window.__S.you })));
await b.close();
