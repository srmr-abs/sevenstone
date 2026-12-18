// Player movement, shared by the server (authoritative) and the client (prediction).
// Same code on both sides => when you let go of the stick, your player stops on the same spot.
import { C, OBSTACLES } from './constants.js';
const hyp = Math.hypot;

export function inPuddle(puddles, x, y) { return puddles.some((q) => hyp(q.x - x, q.y - y) < q.r * 0.9); }
export function terrainSpeed(b, { rain, puddles = [] }) {
  return (rain ? C.RAIN_SLOW : 1) * (inPuddle(puddles, b.x, b.y) ? C.STICKY_SLOW : 1);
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
export function stepMove(b, inp, dt, env) {
  const mag = hyp(inp.mx, inp.my);
  if (mag < 0.1) return false;
  const ux = inp.mx / mag, uy = inp.my / mag, strength = Math.min(1, mag);
  const sp = (env.carry ? C.SPEED_CARRY : C.SPEED) * terrainSpeed(b, env) * strength;
  moveBody(b, ux * sp * dt, uy * sp * dt, env.striker);
  b.face = Math.atan2(uy, ux); b.aim = b.face;
  return true;
}
