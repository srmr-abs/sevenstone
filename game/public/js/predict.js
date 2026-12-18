// Client-side prediction for YOUR OWN player.
// Your phone moves (and stops) your player at once with the same movement code as the server (shared/move.js).
// The server's snapshots only correct small differences, so letting go of the stick stops you on the spot.
import { C } from '/shared/constants.js';
import { stepMove } from '/shared/move.js';
const hyp = Math.hypot;

const hist = [];                        // inputs we sent: { q, t, mx, my, kick }
let seq = 0;
export const P = { ok: false, x: 0, y: 0, face: 0, aim: 0, mv: false, wet: 0, mud: 0 };
let tLast = 0;                          // time (s) the local walking has been simulated up to

export function clock(now) { tLast = now; }     // not walking right now (frozen, countdown ...): do not count this time as walking later
export function resetPred() { hist.length = 0; P.ok = false; P.mv = false; tLast = 0; }
export function noteSent(inp, t) { const q = ++seq; hist.push({ q, t, mx: inp.mx, my: inp.my, kick: !!inp.kick }); if (hist.length > 240) hist.splice(0, hist.length - 240); return q; }
export const lastInput = () => (hist.length ? hist[hist.length - 1] : { mx: 0, my: 0, kick: false });

const SUB = 1 / 60;
function advance(b, inp, dur, env) {
  if (!env.striker && inp.kick) return false;       // a Defender holding KICK aims instead of walking
  let moved = false;
  while (dur > 1e-4) { const h = Math.min(SUB, dur); if (stepMove(b, inp, h, env)) moved = true; dur -= h; }
  return moved;
}

// Walk with the input we last sent, up to time `now` (s). Called every frame AND right before a new input is sent,
// so the walking is cut at the exact moment you let go (not at the next frame).
export function stepLocal(now, env) {
  const dt = tLast ? Math.min(0.1, Math.max(0, now - tLast)) : 0; tLast = now;
  if (!P.ok) return;
  P.mv = advance(P, lastInput(), dt, env);
}

// every snapshot: take the server's position, replay the inputs the server has not seen yet, blend the difference.
// q / qa = the last input number the server got from us and for how long it had used it (see Room.sendSnapshots).
export function reconcile(srv, q, qa, env, now, dtSnap) {
  if (!P.ok) { followServer(srv, false); return; }
  const b = { x: srv.x, y: srv.y, face: P.face, aim: P.aim, wet: srv.wet ?? 0, mud: srv.mud ?? 0 };
  const dur = (k) => (k + 1 < hist.length ? hist[k + 1].t : now) - hist[k].t;
  let i = hist.findIndex((h) => h.q === q);
  if (i >= 0) { advance(b, hist[i], Math.max(0, dur(i) - Math.min(1, qa || 0)), env); i++; } else i = 0;
  for (let k = i; k < hist.length; k++) advance(b, hist[k], dur(k), env);
  const keep = hist.findIndex((h) => h.q === q); if (keep > 0) hist.splice(0, keep);
  P.wet = b.wet; P.mud = b.mud;
  const ex = b.x - P.x, ey = b.y - P.y, e = hyp(ex, ey), li = lastInput();
  const still = !P.mv && hyp(li.mx, li.my) < 0.1;
  if (e > 2.5) { P.x = b.x; P.y = b.y; }                                  // far off (bump, respawn): jump
  else if (still && e < 0.25) { /* standing still: a tiny difference is not worth a visible slide; it melts away when you walk on */ }
  else if (e > 0.01) { const k = 1 - Math.exp(-dtSnap * (e > 0.5 ? 14 : 8)); P.x += ex * k; P.y += ey * k; }
}

// follow the server exactly (frozen, intro, countdown, round end)
export function followServer(srv, clear) { P.ok = true; P.x = srv.x; P.y = srv.y; P.face = srv.f; P.aim = srv.a; P.wet = srv.wet ?? 0; P.mud = srv.mud ?? 0; P.mv = false; if (clear) hist.length = 0; }
