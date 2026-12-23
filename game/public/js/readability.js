import { C } from '/shared/constants.js';

const hyp = Math.hypot;
export function frisbeeState(f) {
  const speed = hyp(f.vx, f.vy);
  if (!f.h && speed >= C.FAST) return 'danger';
  return speed < C.KICKABLE_SPEED && !f.sk ? 'ready' : 'spent';
}

export function kickTarget(me, frisbees) {
  let closest = null, distance = Infinity, inReach = false;
  for (const f of frisbees) {
    const d = hyp(f.x - me.x, f.y - me.y);
    // Match the server: a fast disc must not mask a slower kickable disc beside it.
    const canKick = d < C.KICK_REACH && hyp(f.vx, f.vy) < C.KICKABLE_SPEED;
    if (canKick ? !inReach || d < distance : !inReach && frisbeeState(f) === 'ready' && d < distance) {
      closest = f; distance = d; inReach = canKick;
    }
  }
  return { disc: closest, inReach };
}

export function roundGuide(V) {
  const { me, tower, roles, ph, practice, kick, frisbees } = V;
  if (!me) return null;
  const role = roles[me.tm];
  if (me.fz > 0 && (ph === 'playing' || ph === 'ending')) {
    return { role: 'hit', text: ph === 'ending' ? 'Frozen solid' : `Frozen solid · ${Math.ceil(me.fz)}s` };
  }
  if (ph !== 'playing' || practice) return null; // Practice already has its own coach and target arrow.
  if (role === 'defender') {
    const nearMoving = frisbees.some((f) => hyp(f.x - me.x, f.y - me.y) < C.KICK_REACH && frisbeeState(f) !== 'ready');
    return { role, text: kick.inReach ? (V.local.kick ? 'Release to fire' : 'Tap KICK: nudge · Hold: charge') : nearMoving ? 'Frisbee still sliding · hold on' : 'Chase down a frisbee' };
  }
  if (tower.wb) {
    return { role, text: me.c ? 'Tower wobbling · Drop it outside the ring' : 'Pull off the wrong stone', target: { x: 0, y: 0, label: 'TOWER', tower: true } };
  }
  const n = 7 - tower.s.length;
  if (!n) return { role, text: 'Hold the tower!' };
  if (me.c === n) {
    const atRing = hyp(me.x, me.y) <= C.RING_R + C.PLACE_SLACK;
    return { role, text: atRing ? `Tap ACTION to stack ${n}` : `Haul stone ${n} to the tower`, target: { x: 0, y: 0, label: 'TOWER', tower: true } };
  }
  if (me.c) return { role, text: `Wrong stone · need ${n}, carrying ${me.c}` };
  const stone = V.stones.find((s) => s.n === n);
  if (stone?.fl > 0) return { role, text: `Stone ${n} is still airborne` };
  if (!stone) return { role, text: `A teammate has stone ${n}` };
  return { role, text: `Hunt down stone ${n}`, target: { x: stone.x, y: stone.y, label: `STONE ${n}`, n } };
}
