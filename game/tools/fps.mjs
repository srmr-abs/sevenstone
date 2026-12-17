// Frames per second while playing (headless software rendering: only good for comparing two builds).  node tools/fps.mjs [port]
import puppeteer from 'puppeteer-core';
const port = process.argv[2] || 3201;
const b = await puppeteer.launch({ executablePath: '/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'], defaultViewport: { width: 1536, height: 864 } });
const p = await b.newPage(); p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await p.goto(`http://localhost:${port}/?dev`, { waitUntil: 'networkidle0' });
await p.click('#btn-multi'); await p.click('#btn-create'); await wait(300); await p.click('#btn-join-admin'); await wait(400);
for (let i = 0; i < 11; i++) { await p.click('#btn-bot'); await wait(60); }
await p.click('#btn-start');
await p.waitForFunction(() => window.__S.ph === 'playing', { timeout: 20000 }); await wait(500);
const fps = await p.evaluate(() => new Promise((res) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 4000) requestAnimationFrame(f); else res(n / 4); }; requestAnimationFrame(f); }));
console.log('port', port, 'fps', fps.toFixed(1)); await b.close();
