// A "human" autopilot that plays through the real keyboard path (Striker or Defender). node tools/play.mjs [port] [team] [role-seconds]
import puppeteer from 'puppeteer-core';
import fs from 'fs';
const port = process.argv[2] || 3103, team = process.argv[3] || 'red', secs = Number(process.argv[4] || 40), out = '/tmp/work/play'; fs.mkdirSync(out, { recursive: true });
const b = await puppeteer.launch({ executablePath: '/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'], defaultViewport: { width: 1536, height: 864 } });
const p = await b.newPage();
p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await p.goto(`http://localhost:${port}/?dev`, { waitUntil: 'networkidle0' });
await p.click('#btn-multi'); await p.click('#btn-create'); await wait(300); await p.click('#btn-join-admin'); await wait(400);
const myTeam = await p.evaluate(() => window.__S.team);
if (myTeam !== team) { await p.click('#btn-switch'); await wait(300); }
for (let i = 0; i < 5; i++) { await p.click('#btn-bot'); await wait(80); }
await p.click('#btn-start');
let keys = new Set(); const set = async (want) => { for (const k of [...keys]) if (!want.has(k)) { await p.keyboard.up(k); keys.delete(k); } for (const k of want) if (!keys.has(k)) { await p.keyboard.down(k); keys.add(k); } };
const get = () => p.evaluate(() => { const s = window.__S, l = s.snaps[s.snaps.length - 1]; if (!l) return null; const me = l.p.find((q) => q.n === s.you); return { ph: l.ph, time: l.time, me, tm: s.team, role: l.roles[s.team], st: l.st, tw: l.tw, p: l.p, fr: l.fr }; });
let shotN = 0; const shot = async (n) => { await p.screenshot({ path: `${out}/${n}.png` }); console.log('shot', n); };
const t0 = Date.now(); let lastJob = -1, holdUntil = 0, lastPos = null, still = 0, strafe = null, strafeUntil = 0;
while (Date.now() - t0 < (secs + 12) * 1000) {
  const g = await get(); if (!g || g.ph !== 'playing') { await set(new Set()); await wait(100); continue; }
  const me = g.me; const want = new Set();
  if (lastPos && Math.hypot(me.x - lastPos[0], me.y - lastPos[1]) < 0.03) still++; else still = 0; lastPos = [me.x, me.y];
  if (still > 12 && Date.now() > strafeUntil) { strafe = ['w', 's', 'a', 'd'][(Math.random() * 4) | 0]; strafeUntil = Date.now() + 700; still = 0; }
  const goto = (tx, ty, stop = 0.3) => { const dx = tx - me.x, dy = ty - me.y, d = Math.hypot(dx, dy); if (d > stop) { if (dx > 0.25) want.add('d'); if (dx < -0.25) want.add('a'); if (dy > 0.25) want.add('s'); if (dy < -0.25) want.add('w'); } return d; };
  if (g.role === 'striker' && me.fz === 0) {
    const needed = 7 - g.tw.s.length, wrong = g.tw.s.some((n, i) => n !== 7 - i);
    const dTower = Math.hypot(me.x, me.y);     // a human holds ACTION only when standing in the ring, and taps it to drop
    if (me.c) {
      if (me.c === needed && !wrong) { goto(0, 1.6, 0.2); if (dTower < 2.2) want.add(' '); }
      else if (dTower > 3.4) { if (Date.now() % 400 < 200) want.add(' '); }
      else { const l = dTower || 1; if (me.x / l > 0.3) want.add('d'); if (me.x / l < -0.3) want.add('a'); if (me.y / l > 0.3) want.add('s'); if (me.y / l < -0.3) want.add('w'); }
    } else if (wrong) { goto(0, 1.6, 0.2); if (dTower < 2.2) want.add(' '); }
    else { const s = g.st.find((q) => q.n === needed && q.fl === 0); if (s) { const d = goto(s.x, s.y, 0.4); if (d < 1.0 && Date.now() % 400 < 200) want.add(' '); } }
  } else if (g.role === 'defender') {
    // go to nearest slow frisbee, hold K, aim at the tower, release
    const fr = g.fr.filter((f) => Math.hypot(f.vx, f.vy) < 2.5).sort((a, c) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(c.x - me.x, c.y - me.y))[0];
    if (fr) { const d = Math.hypot(fr.x - me.x, fr.y - me.y); if (d > 1.0) goto(fr.x, fr.y, 0.2); else { if (Date.now() % 2400 < 1500) { want.add('k'); const tx = -me.x, ty = -me.y, l = Math.hypot(tx, ty); if (Math.abs(tx / l) > 0.3) want.add(tx > 0 ? 'd' : 'a'); if (Math.abs(ty / l) > 0.3) want.add(ty > 0 ? 's' : 'w'); } } }
  }
  if (Date.now() < strafeUntil && !want.has('k')) { want.clear(); want.add(strafe); }
  await set(want);
  if (me.c && me.pr > 0.3 && !fs.existsSync(`${out}/place.png`)) await shot('place');
  if (me.j === 1 && !fs.existsSync(`${out}/pickup.png`)) await shot('pickup');
  if (me.kh && me.ch > 0.5 && !fs.existsSync(`${out}/aim.png`)) await shot('aim');
  if (g.time < 300 - secs) break;
  await wait(60);
}
await set(new Set());
const g = await get(); console.log(JSON.stringify({ ph: g.ph, time: g.time, tower: g.tw, role: g.role, me: g.me }));
await shot('end');
await b.close();
