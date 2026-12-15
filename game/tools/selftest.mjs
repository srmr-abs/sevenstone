// Headless simulation test: bots only. node tools/selftest.mjs [teamSize]
import { Room } from '../server/room.js';
const n = Number(process.argv[2]) || 3;
const r = new Room('TEST');
const msgs = [];
r.broadcast = (m) => msgs.push(m);
for (let i = 0; i < n; i++) { r.addPlayer('R' + i, { bot: true }); r.addPlayer('B' + i, { bot: true }); }
r.firstStriker = 'red'; r.round = 0; r.results = [];
r.nextRound();
let t = 0, guard = 0;
while (r.phase !== 'final' && guard++ < 60 * 60 * 20) {
  r.tick(1 / 60); t += 1 / 60;
  if (r.phase === 'roundEnd') r.nextRound();
}
console.log('sim seconds', t.toFixed(0), 'phase', r.phase);
console.log(JSON.stringify(r.results.map((x) => ({ round: x.round, reason: x.reason, standing: x.standing, left: x.timeLeft, frozen: x.frozen, collapses: x.collapses, pts: x.points })), null, 0));
console.log(JSON.stringify(r.final && { winner: r.final.winner, totals: r.final.totals, tie: r.final.tie }));
const snap = JSON.stringify(r.snapshot()); console.log('snapshot bytes', snap.length);
