// Simple practice bots (used for testing and for the hidden "+ Bot" lobby button, ?dev=1).
import { C } from '../shared/constants.js';
const hyp = Math.hypot;
const rnd = (a, b) => a + Math.random() * (b - a);
const PRACTICE_STRIKER_SPEED = 0.60;  // steady, readable targets for learning to lead a shot

function go(inp, p, tx, ty, stop = 0.3) {
  const dx = tx - p.x, dy = ty - p.y, d = hyp(dx, dy);
  if (d > stop) { inp.mx = dx / d; inp.my = dy / d; }
  return d;
}

export function botThink(room, p, dt) {
  const inp = p.input, ai = p.ai, w = room.w;
  inp.mx = 0; inp.my = 0; inp.kick = false; inp.act = false;
  if (p.frozen > 0 || !w || (process.env.SS_DUMB && !room.practice)) return;   // stationary test bots only in matches
  ai.cool = Math.max(0, (ai.cool ?? (room.practice ? 6 : 0)) - dt);   // practice: the first kick comes after 6 s
  if (room.roles[p.team] === 'striker') {
    striker(room, p, inp, w);
    if (room.practice === 'defender') { inp.mx *= PRACTICE_STRIKER_SPEED; inp.my *= PRACTICE_STRIKER_SPEED; }
  } else defender(room, p, inp, ai, w);
}

function striker(room, p, inp, w) {
  const T = w.tower;
  // In Defender practice, keep running toward the stone or tower without last-second dodges.
  if (!room.practice) for (const f of w.frisbees) {
    const sp = hyp(f.vx, f.vy); if (sp < C.FAST || f.harmless) continue;
    const rx = p.x - f.x, ry = p.y - f.y, t = (rx * f.vx + ry * f.vy) / (sp * sp);
    if (t > 0 && t < 1.1 && p.shield <= 0) {
      const cx = rx - f.vx * t, cy = ry - f.vy * t, c = hyp(cx, cy);
      if (c < 1.3 && Math.random() < 0.55) { const s = c > 0.01 ? 1 / c : 1; inp.mx = (c > 0.01 ? cx * s : -f.vy / sp); inp.my = (c > 0.01 ? cy * s : f.vx / sp); return; }
    }
  }
  const inRing = hyp(p.x, p.y) <= C.RING_R + C.PLACE_SLACK, atPad = hyp(p.x, p.y) <= C.RING_R + 0.15;   // atPad: clearly inside, safe to start a hold
  // thaw a frozen friend
  let fr = null, bd = 99;
  for (const q of room.players.values()) if (q !== p && q.team === p.team && q.frozen > 0 && q.connected) { const d = hyp(q.x - p.x, q.y - p.y); if (d < bd) { bd = d; fr = q; } }
  if (fr && bd < 40) { const d = go(inp, p, fr.x, fr.y, 0.9); if (d < C.REACH + 0.3) inp.act = !p.needRel; return; }
  if (room.practice === 'striker') return;  // the learner's helper thaws, but leaves the building to the learner
  const wrong = room.towerWrong(), needed = 7 - T.stones.length;
  if (wrong && !p.carry) { go(inp, p, 0, 1.5, 0.2); inp.act = atPad && !p.needRel; return; }
  const training = room.practice === 'defender';
  if (p.carry) {
    if (!wrong && p.carry === needed && T.stones.length < 7) { go(inp, p, 0, 1.5, 0.2); inp.act = atPad && !p.needRel; return; }
    if (training && !wrong && p.carry === needed - 1) { go(inp, p, 2.9, 1.5, 0.2); return; }  // queue with the next stone, outside the ring
    if (inRing) { go(inp, p, 0, 3.5, 0.1); return; }
    inp.act = !p.actWas; return;           // drop it (tap)
  }
  // In the lesson, split the first two jobs so both opponents become moving targets.
  const next = w.stones.find((q) => q.n === needed && (training || q.fly <= 0));
  let target = next;
  if (training && needed > 1) {
    const mate = [...room.players.values()].find((q) => q !== p && q.team === p.team && q.connected);
    const dist = (q) => hyp(q.x - next.x, q.y - next.y);
    const mateFirst = mate && (mate.carry === needed || (next && !mate.carry && mate.frozen <= 0 &&
      (dist(mate) < dist(p) || (dist(mate) === dist(p) && mate.name < p.name))));
    if (mateFirst) target = w.stones.find((q) => q.n === needed - 1);
  }
  if (target) {
    const d = go(inp, p, target.x, target.y, 0.5);
    if (target.fly <= 0 && d < C.REACH && (!training || room.jobFor(p).stone === target)) inp.act = !p.actWas;
    return;
  }
  go(inp, p, 0, 3.2, 0.5);
}

function defender(room, p, inp, ai, w) {
  if (room.practice && p.team === 'red') return;      // practice: the helper on the learner's team stays out of the way
  const strikers = [...room.players.values()].filter((q) => room.roles[q.team] === 'striker' && q.connected);
  if (p.kickHeld) {
    inp.kick = p.charge < (ai.power || 0.7);
    inp.mx = Math.cos(ai.aim); inp.my = Math.sin(ai.aim);
    if (!inp.kick) ai.cool = room.practice ? rnd(5, 8) : rnd(0.8, 1.6);
    return;
  }
  if (ai.cool > 0 || !w.frisbees.length) return;
  let fr = null, bd = 99;
  for (const f of w.frisbees) { if (hyp(f.vx, f.vy) > 2.5) continue; const d = hyp(f.x - p.x, f.y - p.y); if (d < bd) { bd = d; fr = f; } }
  if (!fr) return;
  if (bd < C.KICK_REACH - 0.25) {
    let tg = null, td = 99;
    for (const q of strikers) { if (q.shield > 0 || q.frozen > 0) continue; const d = hyp(q.x - fr.x, q.y - fr.y); if (d < td) { td = d; tg = q; } }
    const tx = tg ? tg.x : 0, ty = tg ? tg.y : 0;
    ai.aim = Math.atan2(ty - fr.y, tx - fr.x) + (room.practice ? rnd(-0.3, 0.3) : rnd(-0.12, 0.12));
    ai.power = room.practice ? rnd(0.3, 0.6) : rnd(0.55, 1);        // practice: slower kicks that can be dodged
    inp.kick = true; inp.mx = Math.cos(ai.aim); inp.my = Math.sin(ai.aim);
    return;
  }
  go(inp, p, fr.x, fr.y, 0.6);
}
