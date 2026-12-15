// Rule checks against the authoritative simulation (no network). node tools/mechanics.mjs
import { Room, JOB } from '../server/room.js';
import { C } from '../shared/constants.js';
let fails = 0, n = 0;
const ok = (c, msg) => { n++; if (!c) { fails++; console.log('FAIL:', msg); } else console.log('ok  :', msg); };
const DT = 1 / 60;
function setup(nr = 3, nb = 3, striker = 'red') {
  const r = new Room('T'); r.broadcast = () => {};
  const mk = (name, team) => { const p = r.addPlayer(name); p.team = team; p.connected = true; p.joinedAt = Date.now(); return p; };
  const R = [], B = [];
  for (let i = 0; i < nr; i++) R.push(mk('R' + i, 'red'));
  for (let i = 0; i < nb; i++) B.push(mk('B' + i, 'blue'));
  r.firstStriker = striker; r.round = 0; r.nextRound();
  for (let i = 0; i < 60 * 8 && r.phase !== 'playing'; i++) r.tick(DT);
  r.w.stones = []; r.w.frisbees = []; r.events = [];
  return { r, R, B, S: striker === 'red' ? R : B, D: striker === 'red' ? B : R };
}
const run = (r, sec) => { for (let i = 0; i < sec * 60 && r.phase === 'playing'; i++) r.tick(DT); };
const put = (p, x, y) => { p.x = x; p.y = y; };
const press = (p, on) => { p.input.act = on; };

// ---- 1. fast frisbee freezes a Striker, drops its stone, defenders +5
{ const { r, S, D } = setup(); const s = S[0]; put(s, 5, 6); s.carry = 3;
  r.w.frisbees.push({ x: 8, y: 6, vx: -12, vy: 0, harmless: false, stuckT: 0, by: D[0].team });
  run(r, 0.5);
  ok(s.frozen > 7 && s.frozen <= C.FREEZE, 'fast frisbee freezes a Striker for 8s'); ok(!s.carry && r.w.stones.some((q) => q.n === 3), 'frozen Striker drops the stone');
  ok(r.w.stat.freezes === 1, 'freeze counted (+5 for Defenders)');
  ok(r.w.frisbees[0].vx === 0, 'frisbee stops at the first Striker it touches'); }
// ---- 2. slow / harmless frisbee does nothing
{ const { r, S, D } = setup(); const s = S[0]; put(s, 5, 6);
  r.w.frisbees.push({ x: 8, y: 6, vx: -3, vy: 0, harmless: false, stuckT: 0 }); run(r, 1);
  ok(s.frozen === 0, 'slow frisbee is harmless');
  r.w.frisbees[0] = { x: 8, y: 6, vx: -12, vy: 0, harmless: true, stuckT: 0 }; run(r, 0.5);
  ok(s.frozen === 0, 'frisbee kicked by a Striker is harmless'); }
// ---- 3. defenders cannot stand inside the big circle
{ const { r, D } = setup(); const d = D[0]; put(d, 7, 0); d.input = { mx: -1, my: 0, act: false, kick: false }; run(r, 4);
  ok(Math.hypot(d.x, d.y) >= C.CIRCLE_R, 'Defender cannot enter the big circle'); }
// ---- 4. thaw: hold 1.5s, shield 5s, bounce off shield; interrupted when friend moves away
{ const { r, S, D } = setup(); const a = S[0], b = S[1]; put(a, 6, 6); put(b, 6.8, 6); a.frozen = 8;
  press(b, true); run(r, 1.2); ok(a.frozen > 0, 'thaw needs the full 1.5s'); run(r, 0.5);
  ok(a.frozen === 0 && a.shield > 4.5, 'thaw frees the friend and gives a 5s shield');
  press(b, false); put(b, 6.8, 2);
  r.w.frisbees.push({ x: 8.5, y: 6, vx: -12, vy: 0, harmless: false, stuckT: 0, by: 'blue' }); run(r, 0.15);
  ok(a.frozen === 0 && r.w.frisbees[0].vx > 0, 'frisbee bounces off a shielded Striker');
  run(r, 5.2); ok(a.shield === 0, 'shield ends after 5s'); }
{ const { r, S } = setup(); const a = S[0], b = S[1]; put(a, 6, 6); put(b, 6.8, 6); a.frozen = 8; press(b, true); run(r, 1);
  put(b, 3, 3); run(r, 0.2); put(b, 6.8, 6); run(r, 0.6); ok(a.frozen > 0 && b.prog < 0.5, 'moving away resets the thaw ring'); }
// ---- 5. frozen Striker unfreezes by itself after 8s and gets the shield
{ const { r, S } = setup(); const a = S[0]; put(a, 6, 6); a.frozen = C.FREEZE; run(r, 8.1); ok(a.frozen === 0 && a.shield > 4.5, 'unfreezes after 8s with a 5s shield'); }
// ---- 6. pick up, carry, drop
{ const { r, S } = setup(); const a = S[0]; put(a, 6, 6); r.w.stones.push({ n: 4, x: 6.3, y: 6, fly: 0 });
  press(a, true); run(r, 0.1); press(a, false); run(r, 0.1); ok(a.carry === 4 && r.w.stones.length === 0, 'ACTION picks up a stone');
  press(a, true); run(r, 0.1); press(a, false); run(r, 0.1); ok(a.carry === 0 && r.w.stones.length === 1, 'ACTION drops it outside the tower ring'); }
// ---- 7. place stones: right order standing, wrong order wobbles + collapses after 10s with no Defender points
{ const { r, S } = setup(); const a = S[0]; put(a, 0, 1.6); r.w.tower.stones = [];
  a.carry = 7; press(a, true); run(r, 0.9); ok(r.w.tower.stones.length === 0, 'placing needs a 1s hold'); run(r, 0.3); ok(r.w.tower.stones[0] === 7, 'stone 7 placed on the tower');
  a.carry = 3; run(r, 1.3); ok(r.w.tower.stones.join() === '7,3' && r.towerWrong(), 'wrong stone is accepted (tower becomes wrong)');
  press(a, false); run(r, 0.1); put(a, 0, 1.6); press(a, true); run(r, 0.8); ok(a.carry === 3 && r.w.tower.stones.length === 1, 'take off works at once (0.7s) and gives the stone back');
  press(a, false); run(r, 0.1);
  a.carry = 3; press(a, true); run(r, 1.2); press(a, false); a.input.act = false; ok(r.towerWrong(), 'wrong again');
  const col0 = r.w.stat.collapses; run(r, 9.5); ok(r.w.tower.stones.length === 2, 'still wrong at 9.5s'); run(r, 1);
  ok(r.w.tower.stones.length === 0 && r.w.stones.length >= 2, 'wrong tower falls by itself after 10s'); ok(r.w.stat.collapses === col0, 'no Defender points for the self-collapse'); }
// ---- 8. frisbee hit knocks the tower down (+10 for Defenders)
{ const { r } = setup(); r.w.tower.stones = [7, 6, 5]; r.w.frisbees.push({ x: 4, y: 0, vx: -12, vy: 0, harmless: false, stuckT: 0, by: 'blue' }); run(r, 0.6);
  ok(r.w.tower.stones.length === 0 && r.w.stat.collapses === 1 && r.w.stones.length === 3, 'fast frisbee knocks the whole tower down, stones land near it');
  ok(r.w.stones.every((s) => Math.hypot(s.x, s.y) < 4.3), 'stones fall close to the tower'); }
{ const { r } = setup(); r.w.tower.stones = []; r.w.frisbees.push({ x: 4, y: 0, vx: -12, vy: 0, harmless: false, stuckT: 0 }); run(r, 0.6); ok(r.w.stat.collapses === 0, 'no points if no stone was standing'); }
// ---- 9. finished tower must stand 4s; bonus +1 per 2s left
{ const { r } = setup(); r.w.tower.stones = [7, 6, 5, 4, 3, 2, 1]; run(r, 3.5); ok(r.phase === 'playing', 'tower must stand a full 4s'); run(r, 0.7);
  ok(r.phase === 'ending' && r.endReason === 'built', 'round won after the tower stands 4s'); const res = r.results[0];
  ok(res.points.red === 70 + Math.floor(r.w.stat.builtLeft / 2) && res.timeLeft > 140, `Striker points = 70 + time bonus (${res.points.red})`); }
{ const { r } = setup(); r.w.tower.stones = [7, 6, 5, 4, 3, 2, 1]; run(r, 2); r.w.frisbees.push({ x: 4, y: 0, vx: -12, vy: 0, harmless: false, stuckT: 0 }); run(r, 0.6);
  ok(r.phase === 'playing' && r.w.tower.completeT === 0, 'frisbee hit during the 4s makes the tower fall and the round goes on'); }
// ---- 10. total freeze ends the round with +30
{ const { r, S } = setup(); S.forEach((s, i) => { put(s, 5, -2 + i * 3); s.frozen = 8; }); run(r, 0.1);
  ok(r.phase === 'ending' && r.endReason === 'freeze' && r.results[0].points.blue >= 30, 'Total Freeze ends the round (+30 for Defenders)'); }
// ---- 11. frisbee that stops inside the big circle is pushed out after 3s
{ const { r } = setup(); r.w.frisbees.push({ x: 2, y: 1, vx: 0, vy: 0, harmless: false, stuckT: 0 }); run(r, 2.8); ok(Math.hypot(r.w.frisbees[0].x, r.w.frisbees[0].y) < C.CIRCLE_R, 'still inside at 2.8s'); run(r, 0.5);
  ok(Math.hypot(r.w.frisbees[0].x, r.w.frisbees[0].y) > C.CIRCLE_R, 'pushed out to the edge of the circle after 3s'); }
// ---- 12. defender kick: charge + release
{ const { r, D } = setup(); const d = D[0]; put(d, 7.5, 6); r.w.frisbees.push({ x: 8.2, y: 6, vx: 0, vy: 0, harmless: false, stuckT: 0 });
  d.input = { mx: -1, my: 0, act: false, kick: true }; run(r, 0.9); ok(d.charge >= 0.99, 'KICK held charges to full in 0.8s'); d.input.kick = false; run(r, 0.05);
  const f = r.w.frisbees[0]; ok(f.vx < -10, 'release kicks the frisbee hard in the aimed direction'); }
// ---- 13. weather timeline
{ const { r } = setup(); r.w.weather.type = 'wind'; r.w.time = 51; run(r, 0.5); ok(r.w.weather.state === 'none', 'no weather before 0:50'); run(r, 1.2);
  ok(r.w.weather.state === 'warn', 'warning at 0:50'); r.w.time = 45.2; run(r, 0.5); ok(r.w.weather.state === 'active', 'weather starts at 0:45'); r.w.time = 15.2; run(r, 0.5); ok(r.w.weather.state === 'cleared', 'weather cleared at 0:15'); }
{ const { r } = setup(); r.w.weather = { type: 'wind', ang: 0, state: 'none', left: 0 }; r.w.stones.push({ n: 2, x: 0, y: 6, fly: 0 }); r.w.frisbees.push({ x: -5, y: 7, vx: 0, vy: 0, harmless: false, stuckT: 0 });
  r.w.time = 40; run(r, 3); ok(r.w.stones[0].x > 2 && r.w.frisbees[0].x > -2, 'Cross Wind moves loose stones and frisbees'); r.w.tower.stones = [7, 6]; run(r, 1); ok(r.w.tower.stones.length === 2, 'wind does not touch a built tower'); }
{ const { r, S } = setup(); r.w.weather = { type: 'rain', ang: 0, state: 'none', left: 0 }; r.w.time = 44.9; const a = S[0]; run(r, 0.1);
  ok(r.w.puddles.length > 0, 'Sticky Rain makes puddles'); r.w.puddles = [{ x: 2, y: 6, r: 9 }]; put(a, 1, 6); a.input = { mx: 1, my: 0, act: false, kick: false }; const x0 = a.x; run(r, 1); const slow = a.x - x0;
  r.w.puddles = []; put(a, -1, 4.5); const x1 = a.x; run(r, 1); ok(slow < (a.x - x1) * 0.6, 'puddle slows a player to about half speed'); }
// ---- 14. two Strikers placing at the same moment: higher number first
{ const { r, S } = setup(); const a = S[0], b = S[1]; r.w.tower.stones = []; put(a, 0, 1.6); put(b, 0.6, -1.6); a.carry = 5; b.carry = 7; press(a, true); press(b, true); run(r, 1.2);
  ok(r.w.tower.stones.join() === '7,5', 'simultaneous stacking: 7 first, then 5'); }
// ---- 15. frisbee count
for (const [ns, want] of [[2, 1], [3, 1], [4, 2], [5, 2], [6, 3]]) { const { r } = setup(ns, 3); const w2 = r; ok(true, ''); n--; const q = new Room('x'); q.broadcast = () => {}; for (let i = 0; i < ns; i++) { const p = q.addPlayer('s' + i); p.team = 'red'; p.connected = true; } for (let i = 0; i < 3; i++) { const p = q.addPlayer('d' + i); p.team = 'blue'; p.connected = true; } q.firstStriker = 'red'; q.nextRound(); ok(q.w.frisbees.length === want, `${ns} Strikers -> ${want} frisbee(s)`); }
// ---- 16. scoring + tie-break + match flow
{ const { r } = setup(); r.results = [{ strikerTeam: 'red', defTeam: 'blue', standing: 3, frozen: 0, points: { red: 30, blue: 20 } }, { strikerTeam: 'blue', defTeam: 'red', standing: 2, frozen: 4, points: { blue: 20, red: 30 } }]; r.finishMatch(null, 'normal');
  ok(r.final.totals.red === 60 && r.final.totals.blue === 40 && r.final.winner === 'red', 'totals of 3 rounds decide the winner');
  r.results[1].points = { blue: 20, red: 30 }; r.results[0].points = { red: 20, blue: 30 }; r.finishMatch(null, 'normal'); ok(['red', 'blue'].includes(r.final.winner) && r.final.tie !== '', 'a draw never happens (tie-break used: ' + r.final.tie + ')'); }
console.log(`\n${n - fails}/${n} checks passed`); process.exit(fails ? 1 : 0);
