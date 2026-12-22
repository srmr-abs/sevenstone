// Rule checks against the authoritative simulation (no network). node tools/mechanics.mjs
import { Room } from '../server/room.js';
import { SOLO, SOLO_DEFAULT, SOLO_EXPERT } from '../server/bots.js';
import { C, JOB, roleColour } from '../shared/constants.js';
import { assistedKick, kickSpeed } from '../shared/frisbee.js';
import { inPuddle, stepMove, terrainSpeed } from '../shared/move.js';
let fails = 0, n = 0;
const ok = (c, msg) => { n++; if (!c) { fails++; console.log('FAIL:', msg); } else console.log('ok  :', msg); };
const DT = 1 / 60, OPENING_TICKS = Math.ceil((C.INTRO + C.COUNTDOWN + 1) / (1 / 60));
function setup(nr = 3, nb = 3, striker = 'red') {
  const r = new Room('T'); r.broadcast = () => {};
  const mk = (name, team) => { const p = r.addPlayer(name); p.team = team; p.connected = true; p.joinedAt = Date.now(); return p; };
  const R = [], B = [];
  for (let i = 0; i < nr; i++) R.push(mk('R' + i, 'red'));
  for (let i = 0; i < nb; i++) B.push(mk('B' + i, 'blue'));
  r.firstStriker = striker; r.round = 0; r.nextRound();
  for (let i = 0; i < OPENING_TICKS && r.phase !== 'playing'; i++) r.tick(DT);
  r.w.stones = []; r.w.frisbees = []; r.events = [];
  return { r, R, B, S: striker === 'red' ? R : B, D: striker === 'red' ? B : R };
}
const run = (r, sec) => { for (let i = 0; i < sec * 60 && r.phase === 'playing'; i++) r.tick(DT); };
const put = (p, x, y) => { p.x = x; p.y = y; };
const press = (p, on) => { p.input.act = on; };

// Matches show the complete tower, then scatter once before gameplay starts.
{
  const { r } = setup(); r.nextRound();
  ok(r.phase === 'intro' && r.introMsg.roles.red !== r.introMsg.roles.blue, 'round opens on the Defender / Striker matchup');
  while (r.phase === 'intro') r.tick(DT);
  const opening = r.snapshot().op;
  ok(r.phase === 'countdown' && r.w.tower.stones.length === 7 && !r.w.stones.length && opening.length === 7, 'after the matchup the countdown opens on the full tower with seven planned destinations');
  let towerTime = 0;
  while (!r.w.stones.length && r.phase === 'countdown') { r.tick(DT); towerTime += DT; }
  ok(towerTime >= C.COUNTDOWN - C.OPENING_SCATTER - C.OPENING_SETTLE - DT, 'the intact tower gets its full establishing shot');
  ok(r.phase === 'countdown' && r.w.tower.stones.length === 0 && r.w.stones.length === 7 && r.w.stones.every((s) => s.fly > 0),
    'all seven stones scatter while the countdown is still running');
  while (r.phase === 'countdown' && r.w.stones.some((s) => s.fly > 0)) r.tick(DT);
  ok(r.phase === 'countdown' && r.phaseT >= C.OPENING_SETTLE - DT * 2, 'landed stones stay visible before GO');
  while (r.phase === 'countdown') r.tick(DT);
  ok(r.phase === 'playing' && r.w.time === C.ROUND_TIME && r.w.stones.length === 7 && r.w.stones.every((s) => s.fly === 0) &&
    r.events.filter((e) => e.k === 'collapse' && e.v === 2).length === 1, 'stones land before GO without consuming round time or scattering twice');
  ok(JSON.stringify(r.w.stones.map(({ n, x, y }) => ({ n, x, y }))) === JSON.stringify(opening), 'the actual landings match the seven original flight destinations');
}

// Solo defenders can reach the opposite side and deliberately break a build instead of chasing the nearest body.
// (These checks are about routing and aiming, so the bots play at full strength here; the human-like settings are tested further down.)
Object.assign(SOLO, SOLO_EXPERT);
{
  const { r, S, D } = setup(2, 2);
  r.solo = true;
  D[0].bot = true; put(D[0], -7.2, 0); put(D[1], -18, 12);
  put(S[0], 9, 3); put(S[1], -18, -12);
  r.w.frisbees = [{ x: 7.2, y: 0, vx: 0, vy: 0, kicker: null, stuckT: 0 }];
  r.w.tower.stones = [7, 6, 5];
  run(r, 6.5);
  ok(r.w.stat.collapses === 1 && r.w.tower.stones.length === 0 &&
    r.events.some((e) => e.k === 'collapse' && e.by === D[0].name),
    'solo Defender routes around the circle and kicks a clear shot at the tower');
  ok(!S[0].frozen, 'a nearby Striker does not distract the Defender from an open tower shot');
}
{
  const { r, S, D } = setup(2, 1);
  r.solo = true;
  D[0].bot = true; put(D[0], 8, 0); put(S[0], 10.5, -4.5); put(S[1], -17, -12);
  S[0].input.my = 1;
  r.w.frisbees = [{ x: 7.8, y: 0, vx: 0, vy: 0, kicker: null, stuckT: 0 }];
  run(r, 2.5);
  ok(r.events.some((e) => e.k === 'freeze' && e.name === S[0].name && e.by === D[0].name),
    'solo Defender leads a running Striker instead of shooting at their old position');
}
{
  const { r, S, D } = setup(2, 2);
  r.solo = true;
  D[0].bot = D[1].bot = true;
  put(D[0], 8, 0); put(D[1], 0, 8); put(S[0], -19, -12); put(S[1], -19, -9);
  r.w.frisbees = [[7.8, 0], [0, 7.8]].map(([x, y]) => ({ x, y, vx: 0, vy: 0, kicker: null, stuckT: 0 }));
  r.w.tower.stones = [7, 6];
  r.tick(DT);
  const charging = D.filter((p) => p.kickHeld).length;
  run(r, 1.6);
  ok(charging === 1 && r.w.stat.collapses === 1 && r.events.filter((e) => e.k === 'kick').length === 1,
    'solo Defenders reserve one disc for the tower instead of wasting both shots');
}
Object.assign(SOLO, SOLO_DEFAULT);

// Exercise the real movement, pickup and placement path, including when a test server has stationary match bots.
{ const prevDumb = process.env.SS_DUMB;
  try {
    for (const dumb of [false, true]) {
      if (dumb) process.env.SS_DUMB = '1'; else delete process.env.SS_DUMB;
      const label = `kick lesson (${dumb ? 'stationary match bots enabled' : 'default'})`;
      const r = new Room('PRACTICE'); const human = r.addPlayer('Learner'); human.connected = true;
      r.startPractice(human, 'defender'); while (r.phase === 'countdown') r.tick(DT);
      const targets = [...r.players.values()].filter((p) => p.team === 'blue');
      run(r, 0.5);
      ok(targets.every((p) => p.moving), `${label}: both Strikers start running immediately`);
      run(r, 1.3);
      ok(targets.every((p) => p.carry && p.moving) && targets.map((p) => p.carry).sort().join() === '6,7',
         `${label}: both carry different stones toward the tower`);
      run(r, 40);
      ok(r.endReason === 'built' && r.towerStanding() === 7 &&
         new Set(r.events.filter((e) => e.k === 'place').map((e) => e.name)).size === 2,
         `${label}: both bots place stones and finish the seven-stone tower`);
    }
  } finally {
    if (prevDumb === undefined) delete process.env.SS_DUMB; else process.env.SS_DUMB = prevDumb;
  } }

// ---- 1. fast frisbee freezes a Striker, drops its stone, defenders +5
{ const { r, S, D } = setup(); const s = S[0]; put(s, 5, 6); s.carry = 3;
  r.w.frisbees.push({ x: 8, y: 6, vx: -12, vy: 0, stuckT: 0, kicker: D[0] });
  run(r, 0.5);
  ok(s.frozen > 7 && s.frozen <= C.FREEZE, 'fast frisbee freezes a Striker for 8s'); ok(!s.carry && r.w.stones.some((q) => q.n === 3), 'frozen Striker drops the stone');
  ok(r.w.stat.freezes === 1, 'freeze counted (+5 for Defenders)');
  ok(r.events.some((e) => e.k === 'freeze' && e.name === s.name && e.by === D[0].name),
     'the visual reaction event names both the frozen player and the Defender who made the hit');
  ok(r.w.frisbees[0].vx === 0, 'frisbee stops at the first Striker it touches');
  ok(s.stats.frozenFor > 0 && s.stats.frozenFor === D[0].stats.frozeFor, 'actual frozen time is credited to the player who kicked the disc'); }
// ---- 2. slow / harmless frisbee does nothing
{ const { r, S, D } = setup(); const s = S[0]; put(s, 5, 6);
  r.w.frisbees.push({ x: 8, y: 6, vx: -2.5, vy: 0, kicker: D[0], stuckT: 0 }); run(r, 1);
  ok(s.frozen === 0, 'slow frisbee is harmless');
  r.w.frisbees[0] = { x: 8, y: 6, vx: -12, vy: 0, kicker: null, stuckT: 0 }; run(r, 0.5);
  ok(s.frozen === 0, 'a fast disc without a Defender kick cannot freeze anyone'); }
for (const [surface, x, y, dx] of [['wall', 18.2, 1.5, 1], ['rock', -9.4, 0.9, 1], ['tower', 2.4, 0, -1]]) {
  const { r, S, D } = setup(); const [s, teammate] = S;
  put(s, x, y); put(teammate, x - dx * 0.4, y); s.carry = 3; s.face = dx === 1 ? 0 : Math.PI;
  r.w.tower.stones = [7];
  const f = { x: x + dx * 0.7, y, vx: 0, vy: 0, stuckT: 0, kicker: D[0] };
  r.w.frisbees.push(f);
  s.input.kick = true; run(r, 0.43); s.input.kick = false;
  ok(f.vx * dx < -C.FAST && (f.x - s.x) * dx < 0 && f.kicker === s && r.snapshot().fr[0].h === 1,
    `Striker's real kick remains harmless after hitting the ${surface} and crossing back over the kicker`);
  ok(!s.frozen && !teammate.frozen && s.carry === 3 && r.w.stat.freezes === 0 && r.w.tower.stones.length === 1,
    `the ${surface} rebound does not freeze either Striker, drop a stone, or collapse the tower`);
  if (surface === 'wall') {
    f.vx = f.vy = 0; put(D[0], f.x + 0.5, y); put(s, f.x - 1.5, y); put(teammate, 10, -8);
    D[0].aim = Math.PI; r.defenderKick(D[0]); run(r, 0.25);
    ok(f.kicker === D[0] && r.snapshot().fr[0].h === 0 && s.frozenBy === D[0], 'a subsequent Defender kick re-arms the same disc and can freeze a Striker');
  }
}
// ---- 3. defenders cannot stand inside the big circle
{ const { r, D } = setup(); const d = D[0]; put(d, 7, 0); d.input = { mx: -1, my: 0, act: false, kick: false }; run(r, 4);
  ok(Math.hypot(d.x, d.y) >= C.CIRCLE_R, 'Defender cannot enter the big circle'); }
// ---- 4. thaw: hold 1.5s, shield 5s, bounce off shield; interrupted when friend moves away
{ const { r, S, D } = setup(); const a = S[0], b = S[1]; put(a, 6, 6); put(b, 6.8, 6); a.frozen = 8;
  press(b, true); run(r, 1.2); ok(a.frozen > 0, 'thaw needs the full 1.5s'); run(r, 0.5);
  ok(a.frozen === 0 && a.shield > 4.5, 'thaw frees the friend and gives a 5s shield');
  press(b, false); put(b, 6.8, 2);
  r.w.frisbees.push({ x: 7.5, y: 6, vx: -12, vy: 0, kicker: D[0], stuckT: 0 }); run(r, 0.15);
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
// ---- 7. place stones with a 1 s building time (a host setting; the default is instant, see section 28): right order standing, wrong order wobbles + collapses after 10s with no Defender points
const timed = (t) => { t.r.buildTime = t.r.matchBuildTime = 1; return t; };
{ const { r, S } = timed(setup()); const a = S[0]; put(a, 0, 1.6); r.w.tower.stones = [];
  a.carry = 7; press(a, true); run(r, 0.9); ok(r.w.tower.stones.length === 0, 'placing needs a 1s hold'); run(r, 0.3); ok(r.w.tower.stones[0] === 7, 'stone 7 placed on the tower');
  press(a, false); run(r, 0.1); a.carry = 3; press(a, true); run(r, 1.3); ok(r.w.tower.stones.join() === '7,3' && r.towerWrong(), 'wrong stone is accepted (tower becomes wrong)');
  press(a, false); run(r, 0.1); put(a, 0, 1.6); press(a, true); run(r, 0.8); ok(a.carry === 3 && r.w.tower.stones.length === 1, 'take off works at once (0.7s) and gives the stone back');
  press(a, false); run(r, 0.1);
  a.carry = 3; press(a, true); run(r, 1.2); press(a, false); a.input.act = false; ok(r.towerWrong(), 'wrong again');
  const col0 = r.w.stat.collapses; run(r, 9.5); ok(r.w.tower.stones.length === 2, 'still wrong at 9.5s'); run(r, 1);
  ok(r.w.tower.stones.length === 0 && r.w.stones.length >= 2, 'wrong tower falls by itself after 10s'); ok(r.w.stat.collapses === col0, 'no Defender points for the self-collapse'); }
// ---- 8. frisbee hit knocks the tower down (+10 for Defenders)
{ const { r, D } = setup(); r.w.tower.stones = [7, 6, 5]; r.w.frisbees.push({ x: 4, y: 0, vx: -12, vy: 0, kicker: D[0], stuckT: 0 }); run(r, 0.6);
  ok(r.w.tower.stones.length === 0 && r.w.stat.collapses === 1 && r.w.stones.length === 3, 'fast frisbee knocks the whole tower down, stones land near it');
  ok(r.w.stones.every((s) => Math.hypot(s.x, s.y) < 4.3), 'stones fall close to the tower'); }
{ const { r, D } = setup(); r.w.tower.stones = []; r.w.frisbees.push({ x: 4, y: 0, vx: -12, vy: 0, kicker: D[0], stuckT: 0 }); run(r, 0.6); ok(r.w.stat.collapses === 0, 'no points if no stone was standing'); }
// ---- 9. finished tower must stand 4s; bonus +1 per 2s left
{ const { r } = setup(); r.w.tower.stones = [7, 6, 5, 4, 3, 2, 1]; run(r, 3.5); ok(r.phase === 'playing', 'tower must stand a full 4s'); run(r, 0.7);
  ok(r.phase === 'ending' && r.endReason === 'built', 'round won after the tower stands 4s'); const res = r.results[0];
  ok(res.points.red === 70 + Math.floor(r.w.stat.builtLeft / C.P_TIME_PER) && res.timeLeft > C.ROUND_TIME - 10, `Striker points = 70 + time bonus (${res.points.red})`); }
{ const { r, D } = setup(); r.w.tower.stones = [7, 6, 5, 4, 3, 2, 1]; run(r, 2); r.w.frisbees.push({ x: 4, y: 0, vx: -12, vy: 0, kicker: D[0], stuckT: 0 }); run(r, 0.6);
  ok(r.phase === 'playing' && r.w.tower.completeT === 0, 'frisbee hit during the 4s makes the tower fall and the round goes on'); }
// ---- 10. total freeze ends the round with +30
{ const { r, S } = setup(); S.forEach((s, i) => { put(s, 5, -2 + i * 3); s.frozen = 8; }); run(r, 0.1);
  ok(r.phase === 'ending' && r.endReason === 'freeze' && r.results[0].points.blue >= 30, 'Total Freeze ends the round (+30 for Defenders)'); }
// ---- 11. frisbee that stops inside the big circle is pushed out after 3s
{ const { r } = setup(); r.w.frisbees.push({ x: 2, y: 1, vx: 0, vy: 0, stuckT: 0 }); run(r, 2.8); ok(Math.hypot(r.w.frisbees[0].x, r.w.frisbees[0].y) < C.CIRCLE_R, 'still inside at 2.8s'); run(r, 0.5);
  ok(Math.hypot(r.w.frisbees[0].x, r.w.frisbees[0].y) > C.CIRCLE_R, 'pushed out to the edge of the circle after 3s'); }
// ---- 12. defender kick: charge + release
{ const { r, D } = setup(); const d = D[0]; put(d, 7.5, 6); r.w.frisbees.push({ x: 8.2, y: 6, vx: 0, vy: 0, stuckT: 0 });
  d.input = { mx: -1, my: 0, act: false, kick: true }; run(r, 0.9); ok(d.charge >= 0.99, 'KICK held charges to full in 0.8s'); d.input.kick = false; run(r, 0.05);
  const f = r.w.frisbees[0]; ok(f.vx < -10 && f.kicker === d, 'release kicks the frisbee hard and records which Defender kicked it'); }
// ---- Bounded Defender aim assist: check the launch math and actual hit, not just the preview.
{ const f = { x: -6, y: 8 }, near = { x: 0, y: 9.25 }, speed = kickSpeed(1);
  const assist = (bodies, charge = 1, puddles = []) => assistedKick(f, 0, kickSpeed(charge), bodies, puddles);
  const adjusted = assist([near]);
  ok(adjusted.target === near && adjusted.angle > 0 && adjusted.angle < C.AIM_ASSIST_ANGLE, 'aim assist lightly corrects a close miss');
  for (const [label, shot] of [
    ['a manual hit', assist([{ x: 0, y: 8.5 }, near])],
    ['a wider miss', assist([{ x: 0, y: 10 }])],
    ['a target behind the disc', assist([{ x: -10, y: 9.25 }])],
    ['a player too close to turn toward within the angle cap', assist([{ x: -5, y: 9.3 }])],
    ['a shielded target', assist([{ ...near, blocked: true }])],
    ['a target out of range for the current charge', assist([near], 0)],
    ['a target beyond a patch of sticky ice', assist([{ x: 4, y: 9.25 }], 0.35, [{ x: -3, y: 8.4, r: 3 }])],
    ['a target behind the tower', assistedKick({ x: 8, y: 0 }, Math.PI, speed, [{ x: -2, y: 1.2 }], [])],
  ]) ok(!shot.target, `aim assist leaves ${label} alone`);
  const { r, S, D } = setup(); const d = D[0];
  S.forEach((s, i) => put(s, i ? 11 + i : near.x, i ? -7 : near.y));
  put(d, f.x - 0.5, f.y); r.w.frisbees.push({ ...f, vx: 0, vy: 0, stuckT: 0 });
  d.aim = 0; d.charge = 1; r.defenderKick(d);
  const disc = r.w.frisbees[0];
  ok(Math.abs(Math.atan2(disc.vy, disc.vx) - adjusted.angle) < 1e-8, 'server launch and aim preview use the same correction');
  run(r, 0.7);
  ok(S[0].frozenBy === d, 'a corrected near miss makes real contact in the simulation');
}
// ---- 13. two separate weather windows early enough for a quick round
{
  const [early, later] = C.WEATHER_WINDOWS;
  for (const first of ['wind', 'rain']) {
    const { r } = setup(); r.w.weather.first = first;
    const second = first === 'wind' ? 'rain' : 'wind';
    const at = (elapsed) => {
      r.w.time = C.ROUND_TIME - elapsed; r.tick(DT);
      return r.snapshot();
    };
    ok(at(early.start - C.WARN_LEN - 1).wx.st === 'none', `${first}: clear at the opening`);
    for (const [wave, type] of [[early, first], [later, second]]) {
      const notice = at(wave.start - C.WARN_LEN);
      ok(notice.wx.st === 'warn' && notice.wx.type === type && notice.wx.left > C.WARN_LEN - 0.1 && !notice.pd.length,
         `${type}: a five-second warning with no active effects`);
      const active = at(wave.start);
      ok(active.wx.st === 'active' && active.wx.type === type && active.wx.left > wave.end - wave.start - 0.1 &&
         active.pd.length === (type === 'rain' ? C.PUDDLES : 0) && !!r.windVec() === (type === 'wind'),
         `${type}: timed effects begin at ${wave.start}s of play`);
      ok(JSON.stringify(at(wave.start + 1).pd) === JSON.stringify(active.pd), `${type}: puddle positions stay stable while active`);
      const cleared = at(wave.end);
      ok(cleared.wx.st === 'cleared' && !cleared.pd.length && !r.windVec(), `${type}: effects stop and the cleared banner appears`);
      ok(at(wave.end + C.CLEARED_SHOW).wx.st === 'none', `${type}: clear ice after the banner`);
    }
    ok(at(C.ROUND_TIME - 10).wx.st === 'none', 'no third weather event in a long round');
    r.nextRound();
    ok(r.w.weather.first === second && r.w.weather.state === 'none' && !r.w.puddles.length, 'the next round starts clear and swaps the opening weather');
  }
}
{ const { r } = setup(); r.w.weather.first = 'wind'; r.w.weather.ang = 0; r.w.stones.push({ n: 2, x: 0, y: 6, fly: 0 }); r.w.frisbees.push({ x: -5, y: 7, vx: 0, vy: 0, stuckT: 0 });
  r.w.time = C.ROUND_TIME - C.WEATHER_WINDOWS[0].start; run(r, 3); ok(r.w.stones[0].x > 3 * C.WIND_STONE * 0.8 && r.w.frisbees[0].x > -5 + 3 * C.WIND_FRISBEE * 0.8, 'Cross Wind moves loose stones and frisbees'); r.w.tower.stones = [7, 6]; run(r, 1); ok(r.w.tower.stones.length === 2, 'wind does not touch a built tower'); }
{
  const { r, S, D } = setup();
  const wave = C.WEATHER_WINDOWS[0];
  const [striker] = S, [defender] = D;
  const walk = (p, y) => { put(p, 0, y); p.input.mx = 1; };
  const check = (factor, label) => {
    walk(striker, 9); walk(defender, -9); run(r, 1);
    ok(Math.abs(striker.x - C.SPEED_CARRY * factor) < 0.01 && Math.abs(defender.x - C.SPEED * factor) < 0.01, label);
  };
  striker.carry = 7;
  r.w.weather.first = 'rain';
  r.w.time = C.ROUND_TIME - wave.start; run(r, 0.1);
  r.w.puddles = [];
  check(C.RAIN_SLOW, 'both roles are slowed by rain even outside puddles');
  r.w.puddles = [{ x: 0, y: 9, r: 3 }, { x: 0, y: -9, r: 3 }];
  check(C.RAIN_SLOW * C.STICKY_SLOW, 'both roles are strongly slowed inside puddles');
  r.w.time = C.ROUND_TIME - wave.end;
  const x = defender.x; run(r, DT);
  const snap = r.snapshot(), me = snap.p.find((p) => p.n === defender.name);
  ok(!snap.pd.length && me.wet > 0 && me.mud > 0 && Math.abs(defender.x - x - C.SPEED * C.RAIN_SLOW * C.STICKY_SLOW * DT) < 0.001,
    'after weather clears the ground is dry but both kinds of residue still slow the player and appear in snapshots');
  run(r, 2);
  check(1, 'both roles return to normal speed after walking off the residue');
  striker.wet = defender.mud = 1; r.nextRound();
  ok(striker.wet === 0 && defender.mud === 0, 'a new round starts with clean feet');
}
{ const { r } = setup(); r.w.weather.first = 'rain'; r.w.time = C.ROUND_TIME - C.WEATHER_WINDOWS[0].start; run(r, 0.1);
  r.endRound('freeze');
  ok(r.snapshot().wx.st === 'none' && !r.snapshot().pd.length, 'an early round finish clears active weather'); }
// A puddle leaves drag outside its edge while rain is still falling; only walking wears it off.
{
  const b = { x: 0, y: 9 }, env = { striker: true, rain: true, puddles: [{ x: 0, y: 9, r: 1.2 }] };
  const walk = () => stepMove(b, { mx: 1, my: 0 }, DT, env);
  for (let i = 0; i < 120 && inPuddle(env.puddles, b.x, b.y); i++) walk();
  const exit = b.x, start = b.mud, slow = terrainSpeed(b, env);
  ok(!inPuddle(env.puddles, b.x, b.y) && start > 0.9 && slow < C.RAIN_SLOW, 'mud still grips on clean ice after leaving a puddle');
  stepMove(b, { mx: 0, my: 0 }, 5, env);
  ok(b.mud === start, 'standing still does not wear off sticky residue');
  while (b.x < exit + C.STICKY_TRAIL / 2) walk();
  ok(b.mud > 0 && b.mud < start && terrainSpeed(b, env) > slow, 'each step on clean ice gradually restores speed');
  while (b.x < exit + C.STICKY_TRAIL) walk();
  ok(b.mud === 0 && terrainSpeed(b, env) === C.RAIN_SLOW, 'after a short distance only the active rain still slows the player');
  b.x = C.AX; b.mud = 1; walk();
  ok(b.mud === 1, 'walking against a wall does not wear off the mud');
}
// Dry feet aren't slowed by the painted circle; the Defender boundary still works.
{
  const r = C.CIRCLE_R, striker = { x: r + 0.04, y: 0 }, defender = { x: r + C.PLAYER_R, y: 0 };
  stepMove(striker, { mx: -1, my: 0 }, DT, { striker: true });
  ok(striker.x < r && Math.abs(striker.x - (r + 0.04 - C.SPEED * DT)) < 1e-6, 'dry players cross the line at full speed');
  ok(!stepMove(defender, { mx: -1, my: 0 }, DT, { striker: false }) && defender.x === r + C.PLAYER_R, 'Defenders still cannot cross into the circle');
}
// ---- 14. two Strikers placing at the same moment: higher number first
{ const { r, S } = setup(); const a = S[0], b = S[1]; r.w.tower.stones = []; put(a, 0, 1.6); put(b, 0.6, -1.6); a.carry = 5; b.carry = 7; press(a, true); press(b, true); run(r, 1.2);
  ok(r.w.tower.stones.join() === '7,5', 'simultaneous stacking: 7 first, then 5'); }
// ---- 15. frisbee count
for (const ns of [1, 2, 6]) {
  const { r } = setup(ns, 3);
  r.setupWorld();
  ok(r.w.frisbees.length === 2, `default is two frisbees with ${ns} Strikers`);
}
{ const { r, R, B } = setup();
  r.phase = 'lobby'; R[0].admin = true;
  r.setFrisbeeCount(B[0], 4);
  ok(r.frisbeeCount === 2, 'guest cannot change the room frisbee count');
  for (const invalid of [0, 7, 1.5, '4', null]) r.setFrisbeeCount(R[0], invalid);
  ok(r.frisbeeCount === 2, 'invalid frisbee counts are rejected');
  r.setFrisbeeCount(R[0], 6); r.tryStart(R[0]);
  ok(r.w.frisbees.length === 6 && r.lobbyMsg().frisbeeCount === 6, 'admin can set six frisbees before starting');
  r.setFrisbeeCount(R[0], 1); r.nextRound();
  ok(r.w.frisbees.length === 6 && r.settingsMsg().frisbeeCount === 1, 'in-game changes are queued, not applied to the current match');
  r.finishMatch('red', 'team-left'); r.playAgain(R[0]);
  ok(r.lobbyMsg().frisbeeCount === 1, 'the queued count carries into the rematch lobby'); }
// ---- fixed start minimum, configurable team capacity and rematches
{
  const r = new Room('DUEL', { min: 3, max: 2 }), host = r.addPlayer('Host', { admin: true });
  r.tryStart(host);
  ok(r.phase === 'lobby', 'an empty team prevents starting');
  r.addPlayer('Guest'); r.tryStart(host);
  ok(r.phase === 'intro' && r.lobbyMsg().min === 1 && r.lobbyMsg().max === 2, 'creation uses the chosen capacity but always allows a 1v1');
  ok(new Room('INVALID', { max: 1 }).lobbyMsg().max === 6, 'creation falls back to the default for a one-seat capacity');
}
{
  const r = new Room('LIMITS'), host = r.addPlayer('Host', { admin: true }), guest = r.addPlayer('Guest');
  host.connected = guest.connected = true;
  const limits = () => [r.lobbyMsg().min, r.lobbyMsg().max].join('/');
  ok(limits() === '1/6', 'room defaults to a fixed minimum of one and a capacity of six');
  r.setTeamLimits(guest, 1, 3);
  ok(limits() === '1/6', 'a guest cannot change capacity');
  for (const [min, max] of [[0, 2], [2, 4], [1, 1], [1, 7], [1, 2.5], [1, '3']]) {
    r.setTeamLimits(host, min, max);
    ok(limits() === '1/6', `invalid team limit is rejected (${min}/${max})`);
  }
  r.setTeamLimits(host, 1, 3);
  const extra = ['Third', 'Fourth', 'Fifth'].map((name) => r.addPlayer(name));
  const smaller = [host, guest].find((p) => p.team !== extra.at(-1).team);
  const original = smaller.team;
  r.switchTeam(smaller);
  ok(smaller.team === original, 'switching into a team at its configured capacity is rejected');
  r.setTeamLimits(host, 1, 2);
  ok(limits() === '1/3', 'cannot lower the maximum below existing team size');
  extra.push(r.addPlayer('Sixth')); extra.forEach((p) => { p.connected = true; });
  ok(r.addPlayer('Extra') === null && r.addPlayer('Extra Bot', { bot: true }) === null, 'configured maximum applies to joins and bots');
  r.tryStart(host);
  r.setTeamLimits(host, 1, 4);
  ok(r.phase === 'intro' && limits() === '1/3', 'capacity is locked while playing');

  r.finishMatch('red', 'team-left'); r.playAgain(host);
  ok(limits() === '1/3', 'the configured capacity persists into a rematch');
  r.setTeamLimits(host, 1, 2);
  const [stays, switches] = extra.filter((p) => p.team === host.team);
  r.playAgain(stays); r.playAgain(switches);
  ok(switches.inLobby && switches.team !== host.team, 'a returning player can take a seat on the other team');
  const another = extra.find((p) => !p.inLobby);
  r.playAgain(guest); r.playAgain(another);
  ok(!another.inLobby && r.list('red').length === 2 && r.list('blue').length === 2, 'returning players cannot exceed the new rematch cap');
}
// ---- 16. scoring, score secrecy, freeze highlights and match flow
{ const { r } = setup();
  r.results = [
    { strikerTeam: 'red', defTeam: 'blue', standing: 3, frozen: 0, points: { red: 30, blue: 20 } },
    { strikerTeam: 'blue', defTeam: 'red', standing: 2, frozen: 4, points: { red: 30, blue: 20 } },
    { strikerTeam: 'red', defTeam: 'blue', standing: 0, frozen: 0, points: { red: 0, blue: 0 } },
  ];
  r.finishMatch('blue', 'team-left');
  ok(r.final.totals.red === 60 && r.final.totals.blue === 40 && r.final.winner === 'red' && r.final.why === 'normal',
     'leaving after the third round cannot override the score winner');
  r.results[0].points = { red: 20, blue: 30 }; r.finishMatch(null, 'normal');
  ok(r.final.winner === 'red' && r.final.tie === 'stones', 'a draw never happens (tie-break used: ' + r.final.tie + ')');
  r.results.pop(); r.finishMatch('blue', 'team-left');
  ok(r.final.winner === 'blue' && r.final.totals === null && r.final.rounds.length === 0, 'early forfeit never reveals points'); }
{ const { r, S, D } = setup();
  put(S[0], 6, 6); put(S[1], 6.8, 6); put(S[2], 16, 6);
  r.freeze(S[0], D[1]); press(S[1], true); run(r, 2);
  ok(S[0].stats.frozenFor >= C.THAW && S[0].stats.frozenFor < 2 &&
     S[0].stats.frozenFor === D[1].stats.frozeFor, 'early thaw stops both timers at the actual time spent frozen');
  r.freeze(S[2], D[0]); run(r, 3);
  r.endRound('time'); r.tick(4);
  const recap = r.roundEndMsg.res;
  ok(recap.longestFrozen.names[0] === S[2].name && recap.longestFrozen.seconds === 3 &&
     recap.mostFreezeTime.names[0] === D[0].name && recap.mostFreezeTime.seconds === 3,
     'recap correctly names both leaders without counting the ending animation');
  ok(!('points' in recap) && !('totals' in r.snapshot()), 'recaps and snapshots never publish score fields');
  r.nextRound();
  ok(r.freezeLeaders('frozenFor') === null && r.freezeLeaders('frozeFor') === null, 'next round resets both highlights'); }
{ const { r, S, D } = setup();
  r.freeze(S[0], D[0]); r.freeze(S[1], D[0]); run(r, 1);
  ok(r.freezeLeaders('frozenFor').names.length === 2 && r.freezeLeaders('frozeFor').seconds === 2,
     'recap keeps ties and sums overlapping time caused across opponents');
  r.endRound('time'); r.nextRound();
  r.endRound('time'); r.nextRound();
  r.endRound('time'); r.tick(4);
  ok(r.phase === 'roundEnd' && r.roundEndMsg.next === 'reveal' && !r.final, 'round 3 gets a score-free recap before the ceremony');
  r.tick(C.NEXT_AUTO);
  ok(r.phase === 'final' && r.final.winner, 'final recap auto-advances to the ceremony without a fourth round'); }
{ const { r, S, D } = setup(1, 1);
  put(S[0], 5, 6);
  r.w.frisbees.push({ x: 5.7, y: 6, vx: -12, vy: 0, stuckT: 0, kicker: D[0] });
  r.tick(DT); r.tick(4);
  const recap = r.roundEndMsg.res;
  ok(recap.reason === 'freeze' && recap.longestFrozen.seconds === 0 && recap.mostFreezeTime.names[0] === D[0].name,
     'an instant total freeze credits the hit without inventing frozen time'); }
{ const { r, R, B } = setup(1, 1);
  r.disconnect(B[0]); r.tick(DT);
  ok(r.phase === 'playing', 'a brief disconnect is not a forfeit');
  B[0].awayUntil = Date.now() - 1;
  r.tick(DT);
  ok(r.final.winner === R[0].team && r.final.totals === null, 'an expired disconnect grace is a score-free forfeit'); }
// ---- 17. Hold ACTION is LOCKED: it never turns into another job, and a finished job needs a new press
{ const { r, S } = timed(setup()); const a = S[0]; r.w.tower.stones = [7, 6]; put(a, 0, C.RING_R + 0.3); a.carry = 3; press(a, true); run(r, 0.5);
  ok(a.lock && a.lock.job === JOB.place && a.prog > 0.4, 'place hold starts and is locked');
  put(a, 0, C.RING_R + 0.8); run(r, 0.3); ok(a.lock && a.lock.job === JOB.place && a.carry === 3, 'stepping a little outside the ring does not turn it into DROP');
  run(r, 0.4); ok(r.w.tower.stones.length === 3 && a.carry === 0, 'the place finishes'); run(r, 2); ok(r.w.tower.stones.length === 3 && a.carry === 0, 'still holding after a wrong stone: NO automatic take off');
  press(a, false); run(r, 0.1); put(a, 0, 1.6); press(a, true); run(r, 0.8); ok(a.carry === 3, 'release and press again: take off works'); }
{ const { r, S } = timed(setup()); const a = S[0]; r.w.tower.stones = [7]; put(a, 0, 1.6); a.carry = 6; press(a, true); run(r, 0.4); put(a, 0, 6); run(r, 0.3);
  ok(!a.lock && a.prog === 0 && a.carry === 6, 'leaving the ring cancels the hold (the stone is NOT dropped)'); }
// ---- 18. a very short tap is never lost (server remembers the press for one tick)
{ const { r, S } = setup(); const a = S[0]; put(a, 6, 6); r.w.stones.push({ n: 4, x: 6.3, y: 6, fly: 0 });
  a.actLatch = true; a.input.act = false; run(r, 0.1); ok(a.carry === 4, 'ACTION tap shorter than one tick still picks up'); }
{ const { r, D } = setup(); const d = D[0]; put(d, 7.5, 6); r.w.frisbees.push({ x: 8.2, y: 6, vx: 0, vy: 0, stuckT: 0 });
  d.kickLatch = true; d.input = { mx: -1, my: 0, act: false, kick: false }; run(r, 0.2); ok(r.events.some((e) => e.k === 'nudge') && r.w.frisbees[0].vx < -0.5, 'KICK tap shorter than one tick still counts (a short kick the way the stick pointed)'); }
// ---- 19. walking uses the shared movement (this is what the phone predicts): exact speed, stops at once
{ const { r, S } = setup(); const a = S[0]; put(a, 0, 9); a.input = { mx: 1, my: 0, act: false, kick: false }; run(r, 1); ok(Math.abs(a.x - C.SPEED) < 0.15, `walks ${C.SPEED} units in 1s (${a.x.toFixed(2)})`);
  a.input = { mx: 0, my: 0, act: false, kick: false }; const x0 = a.x; run(r, 0.5); ok(a.x === x0, 'stops on the same tick the stick is released (no sliding)'); }
// ---- 20. round time is 5 minutes and the time bonus stays smaller than the stones
ok(C.ROUND_TIME === 300, 'weather scheduling does not change the five-minute round clock');
ok(Math.floor(C.ROUND_TIME / C.P_TIME_PER) < 7 * C.P_STONE + 10, 'time bonus cannot beat the stones');
// ---- 21. inputs are reset when play starts
{ const { r, S } = setup(); ok(S.every((p) => !p.input.act && !p.lock && !p.needRel), 'fresh round: no old input / lock left'); }
// ---- 22. fair hits: a frisbee that visibly brushes a Striker counts; a clear miss does not
for (const [off, hit] of [[0, true], [0.7, true], [-0.7, true], [1.4, false]]) {
  const { r, S, D } = setup(); const s = S[0]; put(s, 0, 13.6);   // an open spot (no bush / rock on the line)
  r.w.frisbees.push({ x: -5, y: 13.6 + off, vx: 9, vy: 0, kicker: D[0], stuckT: 0 }); run(r, 1);
  ok((s.frozen > 0) === hit, `frisbee passing ${off} units beside a Striker ${hit ? 'freezes' : 'misses'} him`); }
// ---- 23. even the softest kick is dangerous for a good distance (a light kick is no longer a dud)
{ const dist = (C.KICK_MIN * C.KICK_MIN - C.FAST * C.FAST) / (2 * C.FRICTION); ok(dist > 3.5, `softest kick stays dangerous for ${dist.toFixed(1)} units`); }
// ---- 24. practice room: one human + 3 gentle bots, no intro, no clock, ends with a message (not a 3-round match)
for (const role of ['striker', 'defender']) {
  const r = new Room('PRACTICE-1'); const msgs = []; r.broadcast = (m) => msgs.push(m);
  const h = r.addPlayer('Me', { admin: true }); h.connected = true; r.startPractice(h, role);
  ok(r.phase === 'countdown' && !msgs.some((m) => m.t === 'intro'), `practice (${role}): goes straight to the countdown`);
  ok(r.players.size === 4 && h.team === 'red' && r.roles.red === role, `practice (${role}): 1 human + 3 bots, I am the ${role}`);
  let scattered = false, landed = false;
  for (let i = 0; i < OPENING_TICKS && r.phase === 'countdown'; i++) {
    scattered ||= r.w.stones.length === 7 && r.w.stones.every((s) => s.fly > 0);
    landed ||= r.w.stones.length === 7 && r.w.stones.every((s) => s.fly === 0);
    r.tick(DT);
  }
  ok(scattered && landed && r.phase === 'playing' && r.w.time === 99999, `practice (${role}): scatter and landing finish before play`);
  r.w.stones = []; r.w.tower.stones = [7, 6, 5, 4, 3, 2, 1];
  for (let i = 0; i < 60 * 12 && r.phase !== 'final'; i++) r.tick(DT);
  ok(r.phase === 'final' && msgs.some((m) => m.t === 'practiceEnd' && m.reason === 'built'), `practice (${role}): a built tower ends it with a practiceEnd message`);
}
{ const r = new Room('PRACTICE-2'); r.broadcast = () => {}; const h = r.addPlayer('Me', { admin: true }); h.connected = true; r.startPractice(h, 'striker');
  for (let i = 0; i < OPENING_TICKS && r.phase !== 'playing'; i++) r.tick(DT);
  run(r, 4); const buddy = r.players.get('buddy bot'), mine = h.carry;
  ok(!r.w.tower.stones.length && (!buddy.carry || buddy.carry === 5), 'practice: the helper does not build the tower for you or take stones 7 and 6');
  r.w.frisbees = [];   // no gentle Defender shots in this check
  run(r, 25); ok(buddy.carry === 5 && !r.w.tower.stones.length && r.w.stones.some((s) => s.n === 7) && !h.carry,
    'practice: the helper is busy (it has fetched stone 5 and waits with it) but leaves stones 7 and 6 to the learner'); }
{ const r = new Room('PRACTICE-3'); r.broadcast = () => {}; const h = r.addPlayer('Me', { admin: true }); h.connected = true; r.startPractice(h, 'striker');
  for (let i = 0; i < OPENING_TICKS && r.phase !== 'playing'; i++) r.tick(DT);
  const buddy = r.players.get('buddy bot'); r.w.thawLesson = true; r.w.frisbees = [];   // after the thaw lesson the helper builds with the learner
  run(r, 60); ok(r.w.tower.stones.length >= 3 && r.w.tower.stones.join() === [7, 6, 5, 4, 3, 2, 1].slice(0, r.w.tower.stones.length).join(), `practice: after the thaw lesson the helper builds the tower too, in order (${r.w.tower.stones})`); }
{ const r = new Room('PRACTICE-4'); r.broadcast = () => {}; const h = r.addPlayer('Me', { admin: true }); h.connected = true; r.startPractice(h, 'defender');
  for (let i = 0; i < OPENING_TICKS && r.phase !== 'playing'; i++) r.tick(DT);
  const buddy = r.players.get('buddy bot'); let kicked = false;
  for (let i = 0; i < DT * 0 + 60 * 25 && !kicked; i++) { r.tick(DT); if (buddy.kickHeld) kicked = true; }
  ok(kicked, 'defender practice: the helper kicks too (on a disc the learner is not standing at)'); }
// ---- 25. real-phone habits: thumb stays down after pick-up, tiny finger slips, tap next to a frozen friend
{ const { r, S } = timed(setup()); const a = S[0]; put(a, 5, 0); r.w.stones.push({ n: 7, x: 5.3, y: 0, fly: 0 });
  a.input = { mx: 0, my: 0, act: true, kick: false }; run(r, 0.2); ok(a.carry === 7, 'pick up with the thumb held down');
  a.input.mx = -1; run(r, 1.2); a.input.mx = 0; run(r, 1.6);       // keeps holding ACTION all the way into the ring
  ok(r.w.tower.stones.length === 1 && !a.carry, 'keep holding after pick-up: walking into the ring and holding still PLACES the stone'); }
{ const { r, S } = timed(setup()); const a = S[0]; put(a, 0, 1.6); a.carry = 7;
  press(a, true); run(r, 0.6); press(a, false); run(r, 0.1); press(a, true); run(r, 0.6);
  ok(r.w.tower.stones.length === 1, 'a finger slip of 0.1 s does not cancel the placing hold');
  const b = timed(setup()); const c = b.S[0]; put(c, 0, 1.6); c.carry = 7; press(c, true); run(b.r, 0.6); press(c, false); run(b.r, 0.5); press(c, true); run(b.r, 0.6);
  ok(b.r.w.tower.stones.length === 0, 'a real release (0.5 s) does cancel it'); }
{ const { r, S } = setup(); const a = S[0], b = S[1]; put(a, 6, 6); put(b, 6.8, 6); b.frozen = 8; a.carry = 4;
  press(a, true); run(r, 0.1); press(a, false); run(r, 0.1);
  ok(!a.carry && r.w.stones.length === 1 && b.frozen > 0, 'tap next to a frozen friend while carrying: drops the stone');
  press(a, true); run(r, 0.7); ok(a.prog > 0.1 && b.frozen > 0, 'holding there still thaws'); }

// ---- 26b. solo bots play at a human pace: slower legs, a pause after each stone, and they miss sometimes
{ const prevDumb = process.env.SS_DUMB; delete process.env.SS_DUMB;
  try {
    const run1 = (skill) => {
      Object.assign(SOLO, skill);
      const r = new Room('SOLO'); r.broadcast = () => {};
      const h = r.addPlayer('You', { admin: true }); h.connected = true; r.startSolo(h);
      r.firstStriker = h.team === 'red' ? 'blue' : 'red'; r.round = 0; r.nextRound();   // the bots build
      for (let i = 0; i < OPENING_TICKS && r.phase !== 'playing'; i++) r.tick(DT);
      const builders = [...r.players.values()].filter((p) => p.bot && r.striker(p));
      builders.forEach((p, i) => put(p, 5, -6 + i * 4)); put(h, -17, 12);
      r.w.stones = builders.map((p, i) => ({ n: 7 - i, x: p.x - 3, y: p.y, fly: 0 })); r.w.frisbees = [];
      const start = builders.map((p) => ({ x: p.x, y: p.y }));
      run(r, 1); const moved = builders.map((p, i) => Math.hypot(p.x - start[i].x, p.y - start[i].y));
      run(r, 9); const placed = r.w.tower.stones.length;
      return { top: Math.max(...moved), placed };
    };
    const fast = run1(SOLO_EXPERT), slow = run1(SOLO_DEFAULT);
    ok(slow.top < fast.top * 0.8, `human-pace bots run slower (${slow.top.toFixed(1)} vs ${fast.top.toFixed(1)} units in 1 s)`);
    ok(slow.placed < fast.placed, `human-pace bots build more slowly (${slow.placed} vs ${fast.placed} stones in 10 s)`);
  } finally { Object.assign(SOLO, SOLO_DEFAULT); if (prevDumb !== undefined) process.env.SS_DUMB = prevDumb; }
}
// ---- 26. 4v4 solo bots split jobs instead of running as a pack, in both role assignments.
{ const prevDumb = process.env.SS_DUMB; delete process.env.SS_DUMB; Object.assign(SOLO, SOLO_EXPERT);
  try {
    const r = new Room('SOLO'); r.broadcast = () => {};
    const h = r.addPlayer('You', { admin: true }); h.connected = true; r.startSolo(h);
    r.firstStriker = h.team; r.round = 0; // the rescue check needs the human to be a builder in round 1
    for (const round of [1, 2]) {
      r.nextRound();
      for (let i = 0; i < OPENING_TICKS && r.phase !== 'playing'; i++) r.tick(DT);
      const bots = [...r.players.values()].filter((p) => p.bot);
      const builders = bots.filter((p) => r.striker(p)), defenders = bots.filter((p) => !r.striker(p));
      const sign = round === 1 ? -1 : 1, label = `solo round ${round}`;
      builders.forEach((p, i) => put(p, sign * 10, -6 + i * 4));
      defenders.forEach((p, i) => put(p, -sign * 12, -6 + i * 4));
      put(h, -17, 12);
      r.w.stones = builders.map((p, i) => ({ n: 7 - i, x: p.x - sign * 3, y: p.y, fly: 0 }));
      r.w.frisbees = defenders.slice(0, 2).map((p) => ({ x: p.x + sign * 4, y: p.y, vx: 0, vy: 0, stuckT: 0 }));
      r.tick(DT);
      ok(new Set(builders.map((p) => p.ai.job?.target.n)).size === builders.length &&
         builders.every((p) => p.ai.job?.kind === 'stone' && p.moving), `${label}: builders run for different stones`);
      const kickers = defenders.filter((p) => p.ai.job?.kind === 'disc'), patrol = defenders.filter((p) => !p.ai.job);
      ok(kickers.length === 2 && new Set(kickers.map((p) => p.ai.job.target)).size === 2 && patrol.every((p) => p.moving),
         `${label}: only one defender chases each disc; the others patrol`);
      run(r, 0.4);
      ok(patrol.every((p) => defenders.every((q) => q === p || Math.hypot(q.x - p.x, q.y - p.y) > 1.5)),
         `${label}: patrols stay apart from the disc chasers and each other`);
      r.w.frisbees = []; // isolate the building and rescue checks from incoming kicks
      r.freeze(h);
      r.tick(DT);
      if (round === 1) {
        ok(builders.filter((p) => p.ai.job?.target === h).length === 1, `${label}: only one teammate goes to thaw you`);
        h.frozen = 0; // let the construction test continue with all builders available
      }
      run(r, 12);
      ok(r.w.tower.stones.join() === builders.map((_, i) => 7 - i).join() &&
         new Set(r.events.filter((e) => e.k === 'place').map((e) => e.name)).size === builders.length,
         `${label}: different builders bring their stones back and place them in order`);
    }
  } finally { Object.assign(SOLO, SOLO_DEFAULT); if (prevDumb !== undefined) process.env.SS_DUMB = prevDumb; }
}

// ---- 27. playtest feedback: unfreeze vs pick up, defender NUDGE, host moderation
{ const { r, S } = setup(); const a = S[0], b = S[1]; put(a, 6, 6); put(b, 6.8, 6); b.frozen = 8;
  r.w.stones.push({ n: 3, x: 6, y: 6.6, fly: 0 });
  press(a, true); run(r, 0.1); press(a, false); run(r, 0.1);
  ok(a.carry === 3 && b.frozen > 0, 'frozen friend AND a stone in reach: a quick TAP picks up the stone, it does not thaw');
  ok(r.snapshot().p.find((p) => p.n === a.name).al >= 0, 'snapshot carries the alternate action (al)'); }
{ const { r, S } = setup(); const a = S[0], b = S[1]; put(a, 6, 6); put(b, 6.8, 6); b.frozen = 8;
  r.w.stones.push({ n: 3, x: 6, y: 6.6, fly: 0 });
  press(a, true); run(r, 0.1);
  ok(r.snapshot().p.find((p) => p.n === a.name).al === 1, 'while both are in reach the button reports TAP = pick up (al 1)');
  run(r, 1.8);
  ok(!a.carry && b.frozen === 0, 'holding there thaws the friend and leaves the stone'); }
{ const { r, D } = setup(); const d = D[0]; put(d, 10, 6); r.w.frisbees.push({ x: 10.9, y: 6, vx: 0, vy: 0, stuckT: 0, kicker: null });
  const f = r.w.frisbees[0]; d.input = { mx: 0, my: 0, act: true, kick: false }; d.actLatch = true; run(r, 0.05); d.input.act = false;
  ok(Math.hypot(f.vx, f.vy) > 1 && Math.hypot(f.vx, f.vy) < C.FAST && r.events.some((e) => e.k === 'nudge'), 'Defender NUDGE pushes a close frisbee gently (below the dangerous speed)');
  run(r, 2); ok(f.x > 10.9 && f.x < 12.4 && !r.armedFrisbee(f), 'a nudge moves it about one unit, away from the defender, and never arms it'); }
{ const { r, D } = setup(); const d = D[0]; put(d, 10, 6); r.w.frisbees.push({ x: C.AX - 0.4, y: 6, vx: 0, vy: 0, stuckT: 0, kicker: null });
  put(d, C.AX - 1.4, 6); const f = r.w.frisbees[0];
  d.input = { mx: 0, my: -1, act: true, kick: false }; d.actLatch = true; run(r, 0.05); d.input = { mx: 0, my: 0, act: false, kick: false }; run(r, 1.5);
  ok(f.y < 5.4 && f.y > 4, 'NUDGE with the stick steers a frisbee along the wall, out of a corner'); }
{ const { r, S } = setup(); const a = S[0]; put(a, 3, 3); r.w.frisbees.push({ x: 3.8, y: 3, vx: 0, vy: 0, stuckT: 0, kicker: null });
  a.input = { mx: 0, my: 0, act: true, kick: false }; a.actLatch = true; run(r, 0.1);
  ok(r.w.frisbees[0].vx === 0, 'Strikers cannot NUDGE (ACTION is for stones)'); }
{ const r = new Room('MOD'); r.broadcast = () => {};
  const host = r.addPlayer('Host', { admin: true }), g = r.addPlayer('Guest'); let sent = [];
  for (const p of [host, g]) { p.connected = true; p.joinedAt = Date.now(); p.ws = { readyState: 1, send: (m) => sent.push(JSON.parse(m)) }; }
  r.kickPlayer(g, 'Host'); ok(r.players.has('host'), 'a guest cannot remove the host');
  r.kickPlayer(host, 'Guest'); ok(!r.players.has('guest') && sent.some((m) => m.t === 'kicked'), 'the host removes a player: they are told and removed');
  const again = r.addPlayer('Guest'); ok(!!again && again.inLobby, 'a removed player can join again with the same name (no ban list)'); }
{ const { r, R, B } = setup(2, 2); const host = R[0]; host.admin = true;
  r.endRound('time'); run(r, 0); r.phaseT = 0; r.tick(DT); r.tick(DT);
  r.round = C.ROUNDS; r.results = [r.results[0], r.results[0], r.results[0]]; r.finishMatch(null, 'normal');
  ok(r.phase === 'final' && typeof r.rematch === 'undefined', 'the results screen has one way into a new multiplayer match: BACK TO LOBBY, then Start');
  r.playAgain(B[0]); ok(r.phase === 'lobby' && B[0].inLobby && !host.inLobby, 'BACK TO LOBBY opens the room lobby for whoever pressed it');
  r.playAgain(host); ok(host.inLobby && host.admin, 'the host returns too and is still the host'); }

// ---- 27b. one KICK control: a tap is a short kick, a hold is the long kick
{ const { r, D } = setup(); const d = D[0]; put(d, 10, 6); r.w.frisbees.push({ x: 10.9, y: 6, vx: 0, vy: 0, stuckT: 0, kicker: null });
  const f = r.w.frisbees[0]; d.input = { mx: 0, my: 0, act: false, kick: true }; run(r, 0.1); d.input.kick = false; run(r, 0.05);
  ok(r.events.some((e) => e.k === 'nudge') && !r.events.some((e) => e.k === 'kick') && Math.hypot(f.vx, f.vy) < C.FAST && !r.armedFrisbee(f), 'a quick KICK tap is a short, harmless kick (no long kick)');
  run(r, 2); ok(f.x > 10.9 && f.x < 12.4, 'the tap moves the disc about one unit, away from the Defender when no direction is held'); }
{ const { r, D } = setup(); const d = D[0]; put(d, 10, 6); r.w.frisbees.push({ x: 10.9, y: 6, vx: 0, vy: 0, stuckT: 0, kicker: null });
  const f = r.w.frisbees[0]; d.input = { mx: 0, my: -1, act: false, kick: true }; d.kickLatch = true; d.kickAim = -Math.PI / 2; run(r, 0.1); d.input = { mx: 0, my: 0, act: false, kick: false }; run(r, 0.05); run(r, 1.5);
  ok(f.y < 6 - 0.5 && f.y > 6 - 2 && Math.abs(f.x - 10.9) < 0.3, 'a tap with the stick held up pushes the disc up'); }
{ const { r, D } = setup(); const d = D[0]; put(d, 10, 6); r.w.frisbees.push({ x: 10.9, y: 6, vx: 0, vy: 0, stuckT: 0, kicker: null });
  const f = r.w.frisbees[0]; d.input = { mx: 1, my: 0, act: false, kick: true }; run(r, C.TAP_T + 0.2); d.input.kick = false; run(r, 0.05);
  ok(r.events.some((e) => e.k === 'kick') && Math.hypot(f.vx, f.vy) > C.FAST && r.armedFrisbee(f), 'holding KICK longer than a tap is the long, dangerous kick'); }
{ const { r, D } = setup(); const d = D[0]; put(d, 10, 6); r.w.frisbees.push({ x: 10.9, y: 6, vx: 0, vy: 0, stuckT: 0, kicker: null });
  d.input = { mx: 0, my: 0, act: false, kick: false }; d.kickLatch = true; run(r, 0.03); run(r, 0.05);
  ok(r.events.some((e) => e.k === 'nudge'), 'a KICK press shorter than one server tick is still a tap, not lost'); }

// ---- 28. playtest round 2: placing is one tap (as fast as picking up); the building time is a host setting
{ const { r, D } = setup(); const d = D[0]; put(d, 10, 6); r.w.frisbees.push({ x: 12.2, y: 6, vx: 0, vy: 0, stuckT: 0, kicker: null });
  const f = r.w.frisbees[0]; d.input = { mx: 0, my: 0, act: true, kick: false }; d.actLatch = true; run(r, 0.05); d.input.act = false;
  ok(C.NUDGE_REACH > C.KICK_REACH && Math.hypot(f.vx, f.vy) > 1, 'NUDGE reaches a little further than KICK (a disc 2.2 units away is pushed)');
  run(r, 2); ok(f.x > 12.2 && f.x - 12.2 < 1.6 && !r.armedFrisbee(f) && Math.hypot(f.vx, f.vy) === 0, 'the push is about a unit, stays harmless and stops by itself');
  ok(C.NUDGE_SPEED < C.FAST, 'a nudged disc is always slower than the dangerous speed'); }
{ const { r, D } = setup(); const d = D[0]; put(d, 10, 6); r.w.frisbees.push({ x: 10 + C.NUDGE_REACH + 0.3, y: 6, vx: 0, vy: 0, stuckT: 0, kicker: null });
  d.input = { mx: 0, my: 0, act: true, kick: false }; d.actLatch = true; run(r, 0.05); ok(r.w.frisbees[0].vx === 0, 'a disc beyond NUDGE reach is left alone'); }
{ const { r, S } = setup(); const a = S[0]; put(a, 0, 1.6); r.w.tower.stones = []; a.carry = 7;
  ok(r.matchBuildTime === 0 && C.BUILD_TIME_DEFAULT === 0, 'the default building time is instant');
  press(a, true); run(r, 0.05); ok(r.w.tower.stones[0] === 7 && !a.carry && a.prog === 0, 'ACTION tap in the ring places the stone at once (no hold, no progress ring)');
  press(a, false); run(r, 0.1);
  a.carry = 6; press(a, true); run(r, 0.05); press(a, false); run(r, 0.05); ok(r.w.tower.stones.join() === '7,6', 'the next stone goes on with the next tap');
  a.carry = 5; a.actLatch = true; a.input.act = false; run(r, 0.05); ok(r.w.tower.stones.join() === '7,6,5', 'even a tap shorter than one tick places a stone'); }
{ const { r, S } = setup(); const a = S[0]; put(a, 0, 1.6); r.w.tower.stones = []; a.carry = 7;
  press(a, true); run(r, 0.05); ok(r.w.tower.stones.length === 1, 'tap places');
  a.carry = 6; run(r, 1); ok(r.w.tower.stones.length === 1, 'holding the button afterwards does not place again (one press = one stone)'); }
{ const { r, S } = setup(); const a = S[0]; put(a, 5, 0); r.w.tower.stones = []; r.w.stones.push({ n: 7, x: 5.3, y: 0, fly: 0 });
  a.input = { mx: 0, my: 0, act: true, kick: false }; run(r, 0.2); ok(a.carry === 7, 'pick up');
  a.input.mx = -1; run(r, 1.2); a.input.mx = 0; run(r, 1);
  ok(!r.w.tower.stones.length && a.carry === 7, 'a thumb held down since the pick-up does not place by itself: tap in the ring');
  press(a, false); run(r, 0.1); press(a, true); run(r, 0.05); ok(r.w.tower.stones[0] === 7 && !a.carry, 'tap in the ring places it'); }
{ const { r, S } = setup(); const a = S[0]; put(a, 0, 6); a.carry = 3; r.w.tower.stones = [7];
  press(a, true); run(r, 0.05); ok(r.w.tower.stones.length === 1 && r.w.stones.some((s) => s.n === 3), 'outside the ring the same tap still drops the stone'); }
{ const { r, S } = setup(); const a = S[0]; put(a, 0, 1.6); r.w.tower.stones = [7, 3]; press(a, true); run(r, 0.4);
  ok(a.lock?.job === JOB.takeoff && a.prog > 0.4, 'taking a wrong stone off stays a timed job'); }
for (const t of C.BUILD_TIMES.filter((t) => t > 0)) {
  const { r, S } = setup(); r.buildTime = r.matchBuildTime = t; const a = S[0]; put(a, 0, 1.6); r.w.tower.stones = []; a.carry = 7;
  press(a, true); run(r, t - 0.15); ok(!r.w.tower.stones.length && a.prog > 0.5, `building time ${t} s: not yet placed at ${(t - 0.15).toFixed(2)} s`);
  run(r, 0.3); ok(r.w.tower.stones[0] === 7, `building time ${t} s: placed after ${t} s`);
}
{ const r = new Room('BT'); r.broadcast = () => {}; const sent = [];
  const host = r.addPlayer('Host', { admin: true }), g = r.addPlayer('Guest');
  for (const p of [host, g]) { p.connected = true; p.joinedAt = Date.now(); p.ws = { readyState: 1, send: (m) => sent.push(JSON.parse(m)) }; }
  r.setBuildTime(g, 1); ok(r.buildTime === 0 && sent.some((m) => m.t === 'error' && m.field === 'buildTime'), 'a guest cannot change the building time');
  sent.length = 0; r.setBuildTime(host, 3); ok(r.buildTime === 0 && sent.some((m) => m.field === 'buildTime'), 'an unlisted building time is refused');
  sent.length = 0; r.setBuildTime(host, 2); ok(r.buildTime === 2 && sent.some((m) => m.t === 'lobby' && m.buildTime === 2), 'the host sets it in the lobby and everybody sees it');
  ok(new Room('X', { buildTime: 0.5 }).buildTime === 0.5 && new Room('X', { buildTime: 7 }).buildTime === 0, 'a new room takes a valid building time and ignores an invalid one');
  const p1 = r.addPlayer('Two'); p1.team = host.team === 'red' ? 'blue' : 'red'; p1.connected = true;
  r.tryStart(host); ok(r.matchBuildTime === 2, 'the match starts with the chosen building time');
  r.setBuildTime(host, 0.5); ok(r.buildTime === 0.5 && r.matchBuildTime === 2, 'a change during a match applies from the next match');
  ok(r.introMsg.matchBuildTime === 2 && r.settingsMsg().buildTime === 0.5 && r.settingsMsg().matchBuildTime === 2, 'the clients are told both the running and the next value'); }

// ---- tower building time in minutes (the round clock): host setting, 1 to 5 minutes in half-minute steps
{ ok(C.BUILD_MINUTES.join() === '1,1.5,2,2.5,3,3.5,4,4.5,5' && C.BUILD_MINUTES_DEFAULT === 5, 'building time options: 1 to 5 minutes in steps of 0.5, default 5');
  const r = new Room('BM'); r.broadcast = () => {}; const sent = [];
  const host = r.addPlayer('Host', { admin: true }), g = r.addPlayer('Guest');
  for (const p of [host, g]) { p.connected = true; p.joinedAt = Date.now(); p.ws = { readyState: 1, send: (m) => sent.push(JSON.parse(m)) }; }
  r.setBuildMinutes(g, 2); ok(r.buildMinutes === 5 && sent.some((m) => m.t === 'error' && m.field === 'buildMinutes'), 'a guest cannot change the building time in minutes');
  for (const bad of [0.5, 5.5, 2.25, 0, 300, '3', null]) { sent.length = 0; r.setBuildMinutes(host, bad); ok(r.buildMinutes === 5 && sent.some((m) => m.field === 'buildMinutes'), `${JSON.stringify(bad)} minutes is refused`); }
  sent.length = 0; r.setBuildMinutes(host, 3.5); ok(r.buildMinutes === 3.5 && sent.some((m) => m.t === 'lobby' && m.buildMinutes === 3.5), 'the host sets 3.5 minutes in the lobby and everybody sees it');
  ok(new Room('X', { buildMinutes: 2.5 }).buildMinutes === 2.5 && new Room('X', { buildMinutes: 9 }).buildMinutes === 5, 'a new room takes a valid time and ignores an invalid one');
  const p1 = r.addPlayer('Two'); p1.team = host.team === 'red' ? 'blue' : 'red'; p1.connected = true;
  r.tryStart(host); ok(r.matchBuildMinutes === 3.5 && r.w.time === 210 && r.w.total === 210, 'the match starts with a 3:30 round clock');
  r.setBuildMinutes(host, 1); ok(r.buildMinutes === 1 && r.matchBuildMinutes === 3.5 && r.w.time === 210, 'a change during a match applies from the next match');
  ok(r.introMsg.matchBuildMinutes === 3.5 && r.settingsMsg().buildMinutes === 1 && r.settingsMsg().matchBuildMinutes === 3.5, 'the clients are told both the running and the next value'); }
{ const { r } = setup(); r.matchBuildMinutes = 1; r.nextRound(); ok(r.w.time === 60, 'a 1 minute setting gives a 60 s round');
  r.w.time = 60 - 14; r.phase = 'playing'; r.updateWeather(); ok(r.w.weather.state === 'active', 'weather windows count from the start of play, also in a short round'); }
// ---- colour = role (Strikers red, Defenders blue), never the team
{ ok(roleColour('striker') === 'red' && roleColour('defender') === 'blue' && roleColour(undefined, 'blue') === 'blue', 'Strikers are red and Defenders are blue'); }

console.log(`\n${n - fails}/${n} checks passed`); process.exit(fails ? 1 : 0);
