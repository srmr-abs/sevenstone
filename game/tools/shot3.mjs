import puppeteer from 'puppeteer-core';
const port = process.argv[2] || 3108;
const b = await puppeteer.launch({ executablePath: '/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'], defaultViewport: { width: 1536, height: 864 } });
const p = await b.newPage(); p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await p.goto(`http://localhost:${port}/?dev`, { waitUntil: 'networkidle0' });
await p.click('#btn-multi'); await p.click('#btn-havecode'); await wait(400); await p.screenshot({ path: '/tmp/work/s-join.png' });
await p.type('#in-join-code', 'ice-9999'); await p.click('#btn-join'); await wait(400); await p.screenshot({ path: '/tmp/work/s-join-err.png' });
await p.click('#btn-join-back'); await wait(200);
await p.click('#btn-create'); await wait(300); await p.click('#btn-join-admin'); await wait(400);
for (let i = 0; i < 11; i++) { await p.click('#btn-bot'); await wait(60); }
await wait(300); await p.screenshot({ path: '/tmp/work/s-lobby12.png' });
await p.click('#btn-start'); await wait(1200); await p.screenshot({ path: '/tmp/work/s-intro.png' });
await b.close();
