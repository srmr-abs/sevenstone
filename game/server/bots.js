// Bots for solo matches, practice lessons, and the multiplayer dev lobby.
import { C } from '../shared/constants.js';
const hyp = Math.hypot;
const rnd = (a, b) => a + Math.random() * (b - a);
const PRACTICE_STRIKER_SPEED = 0.60;  // steady, readable targets for learning to lead a shot
const TOWER_CENTER = { x: 0, y: 0 };

function go(inp, p, tx, ty, stop = 0.3) {
  const dx = tx - p.x, dy = ty - p.y, d = hyp(dx, dy);
  if (d > stop) { inp.mx = dx / d; inp.my = dy / d; }
  return d;
}

// Assign jobs once for the whole solo lineup, so teammates don't chase the same target.
export function planSoloBots(room) {
  const w = room.w, players = [...room.players.values()], jobs = new Map();
  for (const team of ['red', 'blue']) {
    const mates = players.filter((p) => p.team === team);
    const bots = mates.filter((p) => p.bot && p.connected && p.frozen <= 0);
    const claim = (kind, target, eligible) => {
      let best = null, score = Infinity;
      for (const p of bots) {
        if (jobs.has(p) || !eligible(p)) continue;
        const keep = p.ai.job?.kind === kind && p.ai.job.target === target;
        const d = hyp(p.x - target.x, p.y - target.y) - (keep ? 2 : 0);
        if (d < score) { best = p; score = d; }
      }
      if (best) jobs.set(best, { kind, target });
    };

    if (room.roles[team] === 'striker') {
      const needed = 7 - w.tower.stones.length;
      const wrong = room.towerWrong();
      for (const mate of mates) {
        if (mate.connected && mate.frozen > 0) {
          claim('thaw', mate, (p) => (!p.carry || p.carry !== needed) && hyp(p.x - mate.x, p.y - mate.y) < mate.frozen * C.SPEED);
        }
      }
      if (wrong) claim('takeoff', TOWER_CENTER, (p) => !p.carry);
      else {
        // Send one bot for the next stone and the others for later stones in order.
        const loose = w.stones.filter((s) => s.n <= needed && s.fly <= 0).sort((a, b) => b.n - a.n);
        for (const stone of loose) claim('stone', stone, (p) => !p.carry);
      }
    } else {
      // A bot winding up keeps its disc. Everyone else picks a different ready disc or patrols.
      for (const p of bots) if (p.kickHeld) jobs.set(p, p.ai.job);
      for (const disc of w.frisbees) {
        if (hyp(disc.vx, disc.vy) >= C.KICKABLE_SPEED || bots.some((p) => p.kickHeld && p.ai.job?.target === disc)) continue;
        claim('disc', disc, (p) => !p.ai.cool);
      }
    }
    for (const p of bots) p.ai.job = jobs.get(p) ?? null;
  }
}

function soloLane(room, p, inp, radius, stop) {
  if (p.ai.lane === undefined) {
    const mates = [...room.players.values()].filter((q) => q.team === p.team);
    p.ai.lane = (mates.indexOf(p) - (mates.length - 1) / 2) * 0.68;
  }
  const x = (p.team === 'red' ? -1 : 1) * Math.cos(p.ai.lane);
  return go(inp, p, x * radius, Math.sin(p.ai.lane) * radius, stop);
}

function soloPatrol(room, p, inp) {
  const outer = p.ai.outer ?? false;
  if (soloLane(room, p, inp, outer ? 9.5 : 6.4, 0.35) <= 0.35) p.ai.outer = !outer;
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
    const sp = hyp(f.vx, f.vy); if (sp < C.FAST || !room.armedFrisbee(f)) continue;
    const rx = p.x - f.x, ry = p.y - f.y, t = (rx * f.vx + ry * f.vy) / (sp * sp);
    if (t > 0 && t < 1.1 && p.shield <= 0) {
      const cx = rx - f.vx * t, cy = ry - f.vy * t, c = hyp(cx, cy);
      if (c < 1.3 && Math.random() < 0.55) { const s = c > 0.01 ? 1 / c : 1; inp.mx = (c > 0.01 ? cx * s : -f.vy / sp); inp.my = (c > 0.01 ? cy * s : f.vx / sp); return; }
    }
  }
  if (room.solo) return soloStriker(room, p, inp, w);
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

function soloStriker(room, p, inp, w) {
  const job = p.ai.job, needed = 7 - w.tower.stones.length, wrong = room.towerWrong();
  if (job?.kind === 'thaw') {
    const q = job.target;
    if (go(inp, p, q.x, q.y, 0.9) < C.REACH + 0.3) inp.act = !p.needRel;
  } else if (job?.kind === 'takeoff' || (p.carry && p.carry === needed && !wrong)) {
    soloLane(room, p, inp, 1.6, 0.2);
    inp.act = hyp(p.x, p.y) <= C.RING_R + 0.15 && !p.needRel;
  } else if (p.carry) {
    // Bring future stones nearby, but wait in separate lanes outside the placement ring.
    if (wrong || p.carry > needed) {
      if (hyp(p.x, p.y) <= C.RING_R + C.PLACE_SLACK) soloLane(room, p, inp, 3.8, 0.2);
      else inp.act = !p.actWas;
    } else soloLane(room, p, inp, 3.8, 0.2);
  } else if (job?.kind === 'stone') {
    const s = job.target, d = go(inp, p, s.x, s.y, 0.15);
    if (d < C.REACH && room.jobFor(p).stone === s) inp.act = !p.actWas;
  } else soloPatrol(room, p, inp);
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
  let fr = null, bd = 99;
  if (room.solo) {
    fr = ai.job?.target;
    if (!fr) return soloPatrol(room, p, inp);
    bd = hyp(fr.x - p.x, fr.y - p.y);
  } else {
    if (ai.cool > 0 || !w.frisbees.length) return;
    for (const f of w.frisbees) { if (hyp(f.vx, f.vy) > 2.5) continue; const d = hyp(f.x - p.x, f.y - p.y); if (d < bd) { bd = d; fr = f; } }
    if (!fr) return;
  }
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
