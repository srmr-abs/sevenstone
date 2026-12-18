// Player movement, shared by the server (authoritative) and the client (prediction).
// Same code on both sides => when you let go of the stick, your player stops on the same spot.
import { C, OBSTACLES } from './constants.js';
const hyp = Math.hypot;

export function inPuddle(puddles, x, y) { return puddles.some((q) => hyp(q.x - x, q.y - y) < q.r * 0.9); }
const rainLoad = (b, rain) => rain ? 1 : (b.wet ?? 0);
const mudLoad = (b, puddles) => inPuddle(puddles, b.x, b.y) ? 1 : (b.mud ?? 0);
const drag = (wet, mud) => (1 - (1 - C.RAIN_SLOW) * wet) * (1 - (1 - C.STICKY_SLOW) * mud);
export function terrainSpeed(b, { rain, puddles = [] }) {
  return drag(rainLoad(b, rain), mudLoad(b, puddles));
}

const clampWorld = (b) => { b.x = Math.max(-C.AX, Math.min(C.AX, b.x)); b.y = Math.max(C.AY_MIN, Math.min(C.AY_MAX, b.y)); };

// b = { x, y }. Moves by (dx, dy) and pushes the body out of walls, bushes, rocks, the tower and (Defenders) the big circle.
export function moveBody(b, dx, dy, striker) {
  b.x += dx; b.y += dy; clampWorld(b);
  for (const o of OBSTACLES) {
    const d = hyp(b.x - o.x, b.y - o.y), m = o.r + C.PLAYER_R * 0.7;
    if (d < m && d > 0.0001) { b.x = o.x + (b.x - o.x) / d * m; b.y = o.y + (b.y - o.y) / d * m; }
  }
  { const d = hyp(b.x, b.y), m = C.TOWER_R + C.PLAYER_R * 0.6; if (d < m && d > 0.0001) { b.x = b.x / d * m; b.y = b.y / d * m; } }
  if (!striker) {
    const d = hyp(b.x, b.y), m = C.CIRCLE_R + C.PLAYER_R;
    if (d < m) { const a = d > 0.001 ? Math.atan2(b.y, b.x) : Math.PI; b.x = Math.cos(a) * m; b.y = Math.sin(a) * m; }
    clampWorld(b);
  }
}

// One step of walking. inp = { mx, my } (-1..1), env = { striker, carry, puddles, rain }. Returns true if the body moved.
// Updates b.face / b.aim (the direction you walk).
export function stepMove(b, inp, dt, { striker, carry, rain, puddles = [] }) {
  const mag = hyp(inp.mx, inp.my);
  if (mag < 0.1) return false;
  const ux = inp.mx / mag, uy = inp.my / mag, strength = Math.min(1, mag);
  const wet = rainLoad(b, rain), mud = mudLoad(b, puddles);
  const sp = (carry ? C.SPEED_CARRY : C.SPEED) * drag(wet, mud) * strength;
  const { x, y } = b;
  moveBody(b, ux * sp * dt, uy * sp * dt, striker);
  // Stickiness wears off with actual distance, not time or pushing against a wall.
  const distance = hyp(b.x - x, b.y - y), wear = distance / C.STICKY_TRAIL;
  b.wet = rain ? 1 : Math.max(0, wet - wear);
  b.mud = inPuddle(puddles, b.x, b.y) ? 1 : Math.max(0, mud - wear);
  b.face = Math.atan2(uy, ux); b.aim = b.face;
  return distance > 1e-6;
}
