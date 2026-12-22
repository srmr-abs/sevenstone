// Bots for solo matches, practice lessons, and the multiplayer dev lobby.
import { C, FRISBEE_HIT_R } from '../shared/constants.js';
import { kickSpeed, shotPath } from '../shared/frisbee.js';
import { moveBody, terrainSpeed } from '../shared/move.js';
const hyp = Math.hypot;
const rnd = (a, b) => a + Math.random() * (b - a);
const PRACTICE_STRIKER_SPEED = 0.60;  // steady, readable targets for learning to lead a shot
const TOWER_CENTER = { x: 0, y: 0 };
// Solo opponents should play like an average human team, not a machine. These are the knobs:
//   speed: share of full running speed; idle: pause after picking up / placing / dropping a stone (s); place: pause at the ring before a stone goes on (s);
//   dodge: chance to sidestep a given incoming frisbee at all; cool: pause between a Defender's kicks (s);
//   aimErr: aim error of a kick (radians, one sigma); lead: how well a Defender leads a moving Striker (share of the real lead);
//   power: charge share before letting go; tower: chance that a Defender goes for the tower instead of a Striker.
export const SOLO = { speed: 0.62, idle: [1, 2.6], place: [1.5, 3.5], dodge: 0.3, cool: [3, 5.5], aimErr: 0.17, lead: [0.35, 0.9], power: [0.6, 0.95], tower: 0.5 };
export const SOLO_DEFAULT = { ...SOLO };
// Full-strength bots (the old behaviour): tests use this to check the routing and aiming logic without human-like slips.
export const SOLO_EXPERT = { speed: 1, idle: [0, 0], place: [0, 0], dodge: 1, cool: [0.65, 1.15], aimErr: 0, lead: [1, 1], power: [1, 1], tower: 1 };
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 0.5;   // about N(0, 1)
const DEFENDER_R = C.CIRCLE_R + C.PLAYER_R;
const DISC_APPROACH_R = DEFENDER_R + 0.18;
const angleTo = (p) => Math.atan2(p.y, p.x);
const turnTo = (from, to) => { const d = angleTo(to) - angleTo(from); return Math.atan2(Math.sin(d), Math.cos(d)); };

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
      // Keep each windup reserved; match the remaining ready discs to the quickest available bots.
      const reserved = new Set(), choices = [];
      for (const p of bots) if (p.kickHeld) { jobs.set(p, p.ai.job); reserved.add(p.ai.job?.target); }
      for (const disc of w.frisbees) {
        if (reserved.has(disc) || hyp(disc.vx, disc.vy) >= C.KICKABLE_SPEED || hyp(disc.x, disc.y) < DISC_APPROACH_R - (C.KICK_REACH - 0.12)) continue;
        for (const p of bots) {
          if (jobs.has(p) || p.ai.cool > 0) continue;
          const direct = hyp(disc.x - p.x, disc.y - p.y), around = DEFENDER_R * Math.abs(turnTo(p, disc));
          const keep = p.ai.job?.target === disc ? 1.1 : 0;
          choices.push({ p, disc, cost: Math.max(direct, around) - keep });
        }
      }
      choices.sort((a, b) => a.cost - b.cost);
      for (const { p, disc } of choices) if (!jobs.has(p) && !reserved.has(disc)) {
        jobs.set(p, { kind: 'disc', target: disc }); reserved.add(disc);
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
  if (room.solo && room.roles[p.team] === 'striker') {   // human-like: a short pause after each stone, and not at full speed
    if (p.carry !== ai.carryWas) { ai.carryWas = p.carry; ai.idle = rnd(...SOLO.idle); ai.placeAt = undefined; }
    if (ai.idle > 0) { ai.idle -= dt; return; }
  }
  if (room.roles[p.team] === 'striker') {
    striker(room, p, inp, w);
    if (room.solo) { inp.mx *= SOLO.speed; inp.my *= SOLO.speed; }
    if (room.practice === 'defender') { inp.mx *= PRACTICE_STRIKER_SPEED; inp.my *= PRACTICE_STRIKER_SPEED; }
  } else if (room.solo) soloDefender(room, p, inp);
  else defender(room, p, inp, ai, w);
}

// Solo bots decide once per frisbee whether they notice it in time, instead of sidestepping on every tick.
function dodges(p, f) {
  const seen = p.ai.seen ??= new WeakMap();
  if (!seen.has(f)) seen.set(f, Math.random() < SOLO.dodge);
  return seen.get(f);
}

function striker(room, p, inp, w) {
  const T = w.tower;
  // In Defender practice, keep running toward the stone or tower without last-second dodges.
  if (!room.practice) for (const f of w.frisbees) {
    const sp = hyp(f.vx, f.vy); if (sp < C.FAST || !room.armedFrisbee(f)) continue;
    const rx = p.x - f.x, ry = p.y - f.y, t = (rx * f.vx + ry * f.vy) / (sp * sp);
    if (t > 0 && t < 1.1 && p.shield <= 0) {
      const cx = rx - f.vx * t, cy = ry - f.vy * t, c = hyp(cx, cy);
      if (c < 1.3 && (room.solo ? dodges(p, f) : Math.random() < 0.55)) { const s = c > 0.01 ? 1 / c : 1; inp.mx = (c > 0.01 ? cx * s : -f.vy / sp); inp.my = (c > 0.01 ? cy * s : f.vx / sp); return; }
    }
  }
  if (room.solo) return soloStriker(room, p, inp, w);
  const inRing = hyp(p.x, p.y) <= C.RING_R + C.PLACE_SLACK, atPad = hyp(p.x, p.y) <= C.RING_R + 0.15;   // atPad: clearly inside, safe to start a hold
  // thaw a frozen friend
  let fr = null, bd = 99;
  for (const q of room.players.values()) if (q !== p && q.team === p.team && q.frozen > 0 && q.connected) { const d = hyp(q.x - p.x, q.y - p.y); if (d < bd) { bd = d; fr = q; } }
  if (fr && bd < 40) { const d = go(inp, p, fr.x, fr.y, 0.9); if (d < C.REACH + 0.3) inp.act = !p.needRel; return; }
  if (room.practice === 'striker' && !w.thawLesson) return lessonBuddy(room, p, inp, w);   // the lesson is still teaching: stay out of the learner's way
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

// Striker lesson, before the teammate turns to ice: the buddy is busy too. It fetches a stone two ahead of
// the one the learner needs and waits with it far on the left, out of the Defenders' line of fire and out of the learner's way (steps 1 to 4 stay the learner's).
function lessonBuddy(room, p, inp, w) {
  const needed = 7 - w.tower.stones.length, want = needed - 2, inRing = hyp(p.x, p.y) <= C.RING_R + C.PLACE_SLACK;
  if (p.carry) { if (inRing) go(inp, p, -4, 3.5, 0.1); else go(inp, p, -8.5, 1.5, 0.2); return; }
  const s = want >= 1 && w.stones.find((q) => q.n === want && q.fly <= 0);
  if (!s) return;
  if (go(inp, p, s.x, s.y, 0.5) < C.REACH && room.jobFor(p).stone === s) inp.act = !p.actWas;
}

function soloStriker(room, p, inp, w) {
  const job = p.ai.job, needed = 7 - w.tower.stones.length, wrong = room.towerWrong();
  if (job?.kind === 'thaw') {
    const q = job.target;
    if (go(inp, p, q.x, q.y, 0.9) < C.REACH + 0.3) inp.act = !p.needRel;
  } else if (job?.kind === 'takeoff' || (p.carry && p.carry === needed && !wrong)) {
    soloLane(room, p, inp, 1.6, 0.2);
    if (hyp(p.x, p.y) <= C.RING_R + 0.15) {   // a human checks the number once more before putting the stone on
      p.ai.placeAt ??= room.tickN + rnd(...SOLO.place) * C.TICK;
      inp.act = room.tickN >= p.ai.placeAt && !p.needRel;
    }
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

function approachDisc(inp, p, f) {
  // Aim at a legal pickup spot, going around the circle rather than pushing against its near edge.
  const angle = angleTo(f), r = Math.max(DISC_APPROACH_R, hyp(f.x, f.y));
  const x = Math.cos(angle) * r, y = Math.sin(angle) * r;
  const dx = x - p.x, dy = y - p.y, dd = dx * dx + dy * dy;
  const t = dd > 0 ? Math.max(0, Math.min(1, -(p.x * dx + p.y * dy) / dd)) : 0;
  if (hyp(p.x + dx * t, p.y + dy * t) < DEFENDER_R + 0.05) {
    const via = angleTo(p) + Math.sign(turnTo(p, f)) * 0.46;
    const ring = DISC_APPROACH_R + 0.45;
    go(inp, p, Math.cos(via) * ring, Math.sin(via) * ring, 0.05);
  } else go(inp, p, x, y, 0.1);
}

// Distance to the leading edge of a body along a proposed kick, or Infinity on a miss.
function contactDistance(f, dx, dy, body, radius) {
  const x = body.x - f.x, y = body.y - f.y;
  const along = x * dx + y * dy, across = x * dy - y * dx;
  if (Math.abs(across) >= radius) return Infinity;
  const chord = Math.sqrt(radius * radius - across * across);
  return along + chord > 0 ? Math.max(0, along - chord) : Infinity;
}

function towerInReach(f, dx, dy, speed, puddles, strikers = []) {
  const d = contactDistance(f, dx, dy, TOWER_CENTER, C.TOWER_R + C.FR_R);
  return d < Infinity && shotPath(f, dx, dy, speed, puddles).danger + 1e-6 >= d &&
    !strikers.some((q) => (q.frozen > 0 || q.shield > 0) && contactDistance(f, dx, dy, q, FRISBEE_HIT_R) < d);
}

function leadTarget(f, q, speed, windup, env, k = 1) {
  const target = { x: q.x, y: q.y };
  if (!q.moving || q.prog > 0.05) return target;
  const pace = (q.carry ? C.SPEED_CARRY : C.SPEED) * terrainSpeed(q, env);
  const flightTime = (d) => 2 * d / (speed + Math.sqrt(Math.max(0, speed * speed - 2 * C.FRICTION * d)));
  // Estimate twice: the intercept may be farther (or closer) than the Striker is right now.
  for (let i = 0; i < 2; i++) {
    const lead = Math.min(1.2, windup + flightTime(Math.max(0, hyp(f.x - target.x, f.y - target.y) - FRISBEE_HIT_R)));
    target.x = q.x; target.y = q.y;
    moveBody(target, Math.cos(q.face) * pace * lead * k, Math.sin(q.face) * pace * lead * k, true);
  }
  return target;
}

function soloShot(room, p, f, windup) {
  const w = room.w, puddles = w.puddles;
  const players = [...room.players.values()], strikers = players.filter((q) => q.connected && room.striker(q));
  const angle = Math.atan2(-f.y, -f.x);
  // Let the first stone stand. Once a build is underway, send one disc at the tower
  // while other Defenders can still take shots at builders.
  const towerBusy = players.some((q) => q !== p && q.team === p.team && (q.kickHeld || q.input.kick) && q.ai.shot?.tower) ||
    w.frisbees.some((disc) => {
      const speed = hyp(disc.vx, disc.vy);
      return speed >= C.FAST && room.armedFrisbee(disc) &&
        towerInReach(disc, disc.vx / speed, disc.vy / speed, speed, puddles);
    });
  if (p.ai.goTower && w.tower.stones.length >= 2 && !towerBusy &&
      towerInReach(f, Math.cos(angle), Math.sin(angle), C.KICK_MAX - 0.2, puddles, strikers)) {
    return { angle, tower: true };
  }

  const env = { puddles, rain: w.weather.state === 'active' && w.weather.type === 'rain' };
  let best = null, cost = Infinity;
  for (const q of strikers) {
    if (q.frozen > 0 || q.shield > 0) continue;
    const target = leadTarget(f, q, C.KICK_MAX, windup, env, p.ai.lead ?? 1);
    const a = Math.atan2(target.y - f.y, target.x - f.x), dx = Math.cos(a), dy = Math.sin(a);
    const d = contactDistance(f, dx, dy, target, FRISBEE_HIT_R);
    if (d >= shotPath(f, dx, dy, C.KICK_MAX - 0.3, puddles).danger ||
        strikers.some((b) => (b.frozen > 0 || b.shield > 0) && contactDistance(f, dx, dy, b, FRISBEE_HIT_R) < d)) continue;
    const score = d - (q.prog > 0 || q.carry ? 3 : 0);
    if (score < cost) { cost = score; best = { angle: a, tower: false }; }
  }
  return best;
}

function soloDefender(room, p, inp) {
  const ai = p.ai, target = ai.job?.target;
  const disc = room.nearestFrisbee(p, C.KICK_REACH);
  if (p.kickHeld) {
    inp.kick = p.charge < ai.power;
    if (inp.kick && disc) ai.shot = soloShot(room, p, disc, (1 - p.charge) * C.CHARGE_T) ?? ai.shot;
    if (inp.kick && ai.shot) { inp.mx = Math.cos(ai.shot.angle + ai.err); inp.my = Math.sin(ai.shot.angle + ai.err); }
    else ai.cool = rnd(...SOLO.cool);
    return;
  }
  ai.shot = null;
  if (!target || ai.cool > 0) return soloPatrol(room, p, inp);
  if (disc !== target) return approachDisc(inp, p, target);
  // every shot gets its own human-sized slip: aim error, a rough lead, a choice of target, a power
  ai.err = gauss() * SOLO.aimErr; ai.lead = rnd(...SOLO.lead); ai.power = rnd(...SOLO.power); ai.goTower = Math.random() < SOLO.tower;
  const shot = soloShot(room, p, disc, C.CHARGE_T);
  if (!shot) return;
  ai.shot = shot;
  inp.kick = true;
  inp.mx = Math.cos(shot.angle + ai.err); inp.my = Math.sin(shot.angle + ai.err);
}

function defender(room, p, inp, ai, w) {
  const strikers = [...room.players.values()].filter((q) => room.roles[q.team] === 'striker' && q.connected);
  if (p.kickHeld) {
    inp.kick = p.charge < (ai.power || 0.7);
    inp.mx = Math.cos(ai.aim); inp.my = Math.sin(ai.aim);
    if (!inp.kick) ai.cool = room.practice ? rnd(5, 8) : rnd(0.8, 1.6);
    return;
  }
  if (ai.cool > 0 || !w.frisbees.length) return;
  let fr = room.nearestFrisbee(p, Infinity);
  if (room.practice) {   // the learner's buddy kicks too, but leaves the discs the learner is standing at
    const learner = [...room.players.values()].find((q) => !q.bot && q.team === p.team && q.connected);
    let bd = Infinity; fr = null;
    for (const f of w.frisbees) {
      if (hyp(f.vx, f.vy) >= C.KICKABLE_SPEED || (learner && hyp(f.x - learner.x, f.y - learner.y) < 2.2)) continue;
      const d = hyp(f.x - p.x, f.y - p.y); if (d < bd) { bd = d; fr = f; }
    }
  }
  if (!fr) return;
  const bd = hyp(fr.x - p.x, fr.y - p.y);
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
