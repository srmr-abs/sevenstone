// Straight-flight geometry shared by the referee and the shot preview.
import { C, FRISBEE_HIT_R, OBSTACLES } from './constants.js';

export const kickSpeed = (charge) => C.KICK_MIN + (C.KICK_MAX - C.KICK_MIN) * Math.max(0.1, charge);
export const aimFromInput = (mx, my) => Math.hypot(mx, my) > C.AIM_DEADZONE ? Math.atan2(my, mx) : null;

function rayCircle(f, dx, dy, x, y, r) {
  const rx = x - f.x, ry = y - f.y, along = rx * dx + ry * dy, across = rx * dy - ry * dx;
  const halfSq = r * r - across * across;
  if (halfSq <= 0) return null;
  const half = Math.sqrt(halfSq);
  return along + half > 0 ? [Math.max(0, along - half), along + half] : null;
}

export function firstBounce(f, dx, dy) {
  const r = C.FR_R;
  const tx = dx > 0 ? (C.AX - r - f.x) / dx : dx < 0 ? (-C.AX + r - f.x) / dx : Infinity;
  const ty = dy > 0 ? (C.AY_MAX - r - f.y) / dy : dy < 0 ? (C.AY_MIN + r - f.y) / dy : Infinity;
  let stop = Math.min(tx, ty, rayCircle(f, dx, dy, 0, 0, C.TOWER_R + r)?.[0] ?? Infinity);
  for (const o of OBSTACLES) stop = Math.min(stop, rayCircle(f, dx, dy, o.x, o.y, o.r + r)?.[0] ?? Infinity);
  return Math.max(0, stop);
}

export function shotPath(f, dx, dy, speed, puddles) {
  const bounce = firstBounce(f, dx, dy);
  const wet = puddles.map((p) => rayCircle(f, dx, dy, p.x, p.y, p.r * 0.9)).filter(Boolean).sort((a, b) => a[0] - b[0]);
  // Budget in dry-world units. Overlapping puddles still count as one wet patch.
  const distance = (minSpeed) => {
    let left = Math.max(0, speed * speed - minSpeed * minSpeed) / (2 * C.FRICTION), pos = 0;
    for (const [start, end] of wet) {
      const gap = Math.max(0, start - pos);
      if (left <= gap) return pos + left;
      pos += gap; left -= gap;
      const cost = Math.max(0, end - pos) * C.PUDDLE_FRICTION;
      if (left <= cost) return pos + left / C.PUDDLE_FRICTION;
      pos = Math.max(pos, end); left -= cost;
    }
    return pos + left;
  };
  return { bounce, roll: Math.min(bounce, distance(0)), danger: Math.min(bounce, distance(C.FAST)) };
}

export function assistedKick(f, angle, speed, bodies, puddles) {
  const dx = Math.cos(angle), dy = Math.sin(angle);
  const firstBody = (ux, uy, limit) => {
    let hit = null;
    for (const b of bodies) {
      const t = rayCircle(f, ux, uy, b.x, b.y, FRISBEE_HIT_R)?.[0];
      if (t !== undefined && t < limit) { hit = b; limit = t; }
    }
    return hit;
  };
  // Leave manual hits and deliberate rebounds off shields / ice alone.
  if (firstBody(dx, dy, shotPath(f, dx, dy, speed, puddles).danger)) return { angle, target: null };
  let best = C.AIM_ASSIST_ANGLE, result = { angle, target: null };
  for (const b of bodies) {
    if (b.blocked) continue;
    const x = b.x - f.x, y = b.y - f.y, along = x * dx + y * dy, across = y * dx - x * dy;
    if (along <= 0 || Math.abs(across) > FRISBEE_HIT_R + C.AIM_ASSIST_SLACK) continue;
    const r = Math.hypot(x, y);
    const delta = Math.atan2(across, along);
    // Nudge just inside the hit circle instead of snapping to the middle of the target.
    const turn = delta - Math.sign(delta) * Math.min(Math.abs(delta), Math.asin(Math.min(1, (FRISBEE_HIT_R - 0.18) / r)));
    if (Math.abs(turn) >= best) continue;
    const a = angle + turn, ux = Math.cos(a), uy = Math.sin(a);
    if (firstBody(ux, uy, shotPath(f, ux, uy, speed, puddles).danger) !== b) continue;
    best = Math.abs(turn); result = { angle: a, target: b };
  }
  return result;
}
