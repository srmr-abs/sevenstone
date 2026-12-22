// Seven Stone: one Room = one match. Authoritative simulation (60 Hz).
import { C, OBSTACLES, RED, BLUE, FRISBEE_HIT_R, JOB, validFrisbeeCount, validTeamCapacity, validBuildTime, validBuildMinutes } from '../shared/constants.js';
import { botThink, planSoloBots } from './bots.js';
import { moveBody, stepMove, inPuddle } from '../shared/move.js';
import { aimFromInput, assistedKick, kickSpeed } from '../shared/frisbee.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const hyp = Math.hypot;
const r2 = (v) => Math.round(v * 100) / 100;
const other = (t) => (t === RED ? BLUE : RED);
const otherWeather = (type) => type === 'wind' ? 'rain' : 'wind';
const BOT_NAMES = ['Bot Fox', 'Bot Otter', 'Bot Yeti', 'Bot Penguin', 'Bot Seal', 'Bot Owl', 'Bot Hare', 'Bot Wolf', 'Bot Bear', 'Bot Lynx', 'Bot Moose', 'Bot Orca'];
// Defender lesson: keep the fetch-and-build routes on the same open side as the learner.
const PRACTICE_STONES = [[7.6, -4.5], [6.8, 4.5], [5.6, -1.8], [8.3, 1.4], [5.4, 3], [6.4, -3], [4.4, 0.8]];

export class Room {
  constructor(code, { frisbeeCount, max, buildTime, buildMinutes } = {}) {
    this.code = code;
    this.players = new Map();       // lower-case name -> player
    this.phase = 'lobby';           // lobby | intro | countdown | playing | ending | roundEnd | final
    this.phaseT = 0;
    this.round = 0;
    this.firstStriker = null;
    this.frisbeeCount = this.matchFrisbees = validFrisbeeCount(frisbeeCount) ? frisbeeCount : C.FRISBEES_DEFAULT;
    this.buildTime = this.matchBuildTime = validBuildTime(buildTime) ? buildTime : C.BUILD_TIME_DEFAULT;   // seconds to place one stone (0 = instant); the match keeps the value it started with
    this.buildMinutes = this.matchBuildMinutes = validBuildMinutes(buildMinutes) ? buildMinutes : C.BUILD_MINUTES_DEFAULT;   // minutes the Strikers get to build the tower (the round clock); the match keeps the value it started with
    this.maxTeam = validTeamCapacity(max) ? max : C.MAX_TEAM;
    this.roles = { red: 'striker', blue: 'defender' };
    this.results = [];
    this.lastActive = Date.now();
    this.evId = 0; this.events = [];
    this.tickN = 0;
    this.w = null;
    this.final = null;
    this.endReason = '';
    this.practice = null;       // legacy one-role lesson (no clock, gentle bots)
    this.solo = false;          // private match with one human and regular bots filling both teams
  }

  // ------------------------------------------------------------------ lobby
  list(team) { return [...this.players.values()].filter((p) => p.team === team && p.inLobby); }
  get admin() { return [...this.players.values()].find((p) => p.admin); }
  connectedPlayers() { return [...this.players.values()].filter((p) => p.connected); }
  send(p, msg) { if (p.ws && p.ws.readyState === 1) p.ws.send(JSON.stringify(msg)); }
  broadcast(msg) { const s = JSON.stringify(msg); for (const p of this.players.values()) if (p.ws && p.ws.readyState === 1) p.ws.send(s); }

  addPlayer(name, { admin = false, bot = false } = {}) {
    const r = this.list(RED).length, b = this.list(BLUE).length;
    if (Math.min(r, b) >= this.maxTeam) return null;
    const team = r < b ? RED : b < r ? BLUE : (Math.random() < 0.5 ? RED : BLUE);
    const p = {
      name, team, admin, bot, ws: null, connected: bot, inLobby: true, joinedAt: bot ? Date.now() : 0, ready: false,
      x: 0, y: 0, face: 0, moving: false, aim: 0, input: { mx: 0, my: 0, act: false, kick: false },
      actWas: false, kickWas: false, holdT: 0, relT: 0, edgeT: 0, actLatch: false, kickLatch: false, kickAim: null, lock: null, needRel: false, inSeq: 0, inAt: 0, kickHeld: false, charge: 0, carry: 0, frozen: 0, shield: 0, prog: 0, progJob: 0, job: 0,
      kickAnim: 0, stats: {}, ai: {},
    };
    this.players.set(name.toLowerCase(), p);
    return p;
  }

  addBot() {
    const name = BOT_NAMES.find((n) => !this.players.has(n.toLowerCase()));
    return name ? this.addPlayer(name, { bot: true }) : null;
  }

  returnToLobby(p) {
    if (p.inLobby) return true;
    if (this.list(p.team).length >= this.maxTeam) {
      const alternate = other(p.team);
      if (this.list(alternate).length >= this.maxTeam) return false;
      p.team = alternate;
    }
    p.inLobby = true;
    return true;
  }

  lobbyMsg() {
    const pl = [...this.players.values()].filter((p) => p.inLobby).map((p) => ({
      name: p.name, team: p.team, admin: p.admin, bot: p.bot,
    }));
    return { t: 'lobby', code: this.code, players: pl, max: this.maxTeam, min: C.MIN_TEAM, frisbeeCount: this.frisbeeCount, buildTime: this.buildTime, buildMinutes: this.buildMinutes };
  }
  sendLobby() {
    const m = JSON.stringify(this.lobbyMsg());
    for (const p of this.players.values()) if (p.inLobby && p.ws && p.ws.readyState === 1) p.ws.send(m);
  }

  settingsMsg() { return { t: 'settings', frisbeeCount: this.frisbeeCount, matchFrisbees: this.matchFrisbees, buildTime: this.buildTime, matchBuildTime: this.matchBuildTime, buildMinutes: this.buildMinutes, matchBuildMinutes: this.matchBuildMinutes }; }

  setFrisbeeCount(p, count) {
    const error = (msg) => this.send(p, { t: 'error', field: 'frisbeeCount', msg });
    if (!p.inLobby || !p.admin || this.practice || this.phase === 'final') return error('Only the match Admin can change the frisbee count');
    if (!validFrisbeeCount(count)) {
      return error(`Choose a frisbee count from ${C.FRISBEES_MIN} to ${C.FRISBEES_MAX}`);
    }
    this.frisbeeCount = count;
    if (this.phase === 'lobby') this.sendLobby();
    else this.broadcast(this.settingsMsg());
  }

  setBuildTime(p, seconds) {
    const error = (msg) => this.send(p, { t: 'error', field: 'buildTime', msg });
    if (!p.inLobby || !p.admin || this.practice || this.phase === 'final') return error('Only the match Admin can change the tower building time');
    if (!validBuildTime(seconds)) return error('Choose one of the listed building times');
    this.buildTime = seconds;
    if (this.phase === 'lobby') this.sendLobby();
    else this.broadcast(this.settingsMsg());
  }

  setBuildMinutes(p, minutes) {
    const error = (msg) => this.send(p, { t: 'error', field: 'buildMinutes', msg });
    if (!p.inLobby || !p.admin || this.practice || this.phase === 'final') return error('Only the match Admin can change the tower building time');
    if (!validBuildMinutes(minutes)) return error('Choose a building time from 1 to 5 minutes, in steps of half a minute');
    this.buildMinutes = minutes;
    if (this.phase === 'lobby') this.sendLobby();
    else this.broadcast(this.settingsMsg());
  }

  setTeamLimits(p, min, max) {
    const error = (msg) => this.send(p, { t: 'error', field: 'teamLimits', msg });
    if (this.phase !== 'lobby' || !p.inLobby || !p.admin || this.practice) return error('Only the host can change team limits in the lobby.');
    if (min !== C.MIN_TEAM) return error(`The minimum is fixed at ${C.MIN_TEAM} player per team.`);
    if (!validTeamCapacity(max)) return error(`Choose a maximum of ${C.MIN_TEAM_CAPACITY} to ${C.MAX_TEAM} players per team.`);
    const largest = Math.max(this.list(RED).length, this.list(BLUE).length);
    if (max < largest) return error(`A team already has ${largest} players. The maximum cannot be lower.`);
    this.maxTeam = max;
    this.sendLobby();
  }

  switchTeam(p) {
    if (this.phase !== 'lobby' || !p.inLobby) return;
    const to = other(p.team);
    if (this.list(to).length >= this.maxTeam) return this.send(p, { t: 'error', msg: 'That team is full' });
    p.team = to; this.sendLobby();
  }

  removePlayer(p) {
    this.players.delete(p.name.toLowerCase());
    if (p.admin) { const n = [...this.players.values()].filter((q) => !q.bot && q.inLobby).sort((a, b) => a.joinedAt - b.joinedAt)[0]; if (n) n.admin = true; }
    if (this.phase === 'lobby') this.sendLobby();
  }

  // Host moderation: remove someone from the lobby. Removal is just leaving the room, not a name ban: the same name can join again
  // (the duplicate-name rule only blocks a name that is in use right now).
  kickPlayer(host, name) {
    const error = (msg) => this.send(host, { t: 'error', msg });
    if (this.phase !== 'lobby' || !host.admin || !host.inLobby || this.practice || this.solo) return error('Only the host can remove players from the lobby.');
    const target = this.players.get(String(name ?? '').toLowerCase());
    if (!target || target === host || !target.inLobby) return error('That player is no longer in the lobby.');
    const ws = target.ws;
    this.send(target, { t: 'kicked' });
    if (ws) { ws.player = null; ws.room = null; }
    target.ws = null; target.connected = target.bot;
    this.removePlayer(target);
    return true;
  }

  disconnect(p, left = false) {
    p.awayUntil = left ? 0 : Date.now() + C.REJOIN_GRACE_MS;
    p.connected = p.bot; p.ws = null; p.input = { mx: 0, my: 0, act: false, kick: false };
    if (this.phase === 'lobby') { if (p.joinedAt) this.removePlayer(p); return; }
    if (this.w) this.dropCarry(p);
    p.prog = 0; p.lock = null; p.kickHeld = false; p.kickLatch = false; p.kickAim = null; p.charge = 0;
    if (left) this.checkForfeit();
  }

  checkForfeit() {
    // Don't let a reload/backgrounded phone turn a close game (or a completed match) into a forfeit.
    if (!['intro', 'countdown', 'playing', 'ending', 'roundEnd'].includes(this.phase) ||
        this.practice || this.results.length >= C.ROUNDS) return false;
    const now = Date.now();
    let red = false, blue = false;
    for (const p of this.players.values()) {
      if (!p.connected && !(p.awayUntil > now)) continue;
      if (p.team === RED) red = true; else blue = true;
      if (red && blue) return false;
    }
    this.finishMatch(red ? RED : blue ? BLUE : null, 'team-left');
    return true;
  }

  // ------------------------------------------------------------------ practice (one human + 3 gentle bots, no clock)
  startPractice(human, role) {
    this.practice = role;
    human.team = RED; human.inLobby = true; human.joinedAt = Date.now();
    const mate = this.addPlayer('Buddy Bot', { bot: true }), o1 = this.addPlayer('Bot Yeti', { bot: true }), o2 = this.addPlayer('Bot Seal', { bot: true });
    mate.team = RED; o1.team = BLUE; o2.team = BLUE;
    this.round = 0; this.results = []; this.firstStriker = role === 'striker' ? RED : BLUE;
    this.nextRound();
  }

  startSolo(human) {
    this.solo = true;
    this.maxTeam = C.SOLO_TEAM_SIZE;
    for (let i = 1; i < 2 * C.SOLO_TEAM_SIZE; i++) this.addBot();
    this.tryStart(human);
  }

  tryStart(p) {
    if (this.phase !== 'lobby' || !p.admin) return;
    const r = this.list(RED).length, b = this.list(BLUE).length;
    if (Math.min(r, b) < C.MIN_TEAM) return this.send(p, { t: 'error', msg: `Each team needs at least ${C.MIN_TEAM} player` });
    for (const q of [...this.players.values()]) {
      if (!q.inLobby) { this.send(q, { t: 'left' }); this.players.delete(q.name.toLowerCase()); }
    }
    this.startMatch();
  }

  startMatch() {
    this.matchFrisbees = this.frisbeeCount; this.matchBuildTime = this.buildTime; this.matchBuildMinutes = this.buildMinutes;
    this.round = 0; this.results = []; this.final = null;
    this.firstStriker = process.env.SS_FIRST || (Math.random() < 0.5 ? RED : BLUE);   // SS_FIRST: test only
    this.nextRound();
  }

  playAgain(p) {
    if (this.phase === 'final' && this.solo) { this.startMatch(); return; }
    if (this.phase === 'final') {
      this.phase = 'lobby'; this.w = null; this.round = 0; this.results = []; this.final = null;
      for (const q of [...this.players.values()]) {
        q.inLobby = q.bot;
        if (!q.connected && !q.bot) this.players.delete(q.name.toLowerCase());
      }
    }
    if (this.phase === 'lobby') {
      if (!this.returnToLobby(p)) return this.send(p, { t: 'error', msg: 'Game is full' });
      p.joinedAt = 0; p.ready = false;
      if (!this.admin) p.admin = true;
      this.sendLobby();
    }
  }

  // ------------------------------------------------------------------ rounds
  nextRound() {
    this.round++;
    let striker;
    if (this.round === 1) striker = this.firstStriker;
    else if (this.round === 2) striker = other(this.firstStriker);
    else striker = Math.random() < 0.5 ? RED : BLUE;
    this.roles = { [striker]: 'striker', [other(striker)]: 'defender' };
    this.setupWorld();
    if (this.practice) this.practiceWorld();
    this.opening = this.planOpening();
    if (this.practice) { this.introMsg = null; this.beginCountdown(); return; }
    this.phase = 'intro'; this.phaseT = C.INTRO;
    const members = (t) => [...this.players.values()].filter((p) => p.team === t && p.connected);
    this.introMsg = { t: 'intro', round: this.round, rounds: C.ROUNDS, matchFrisbees: this.matchFrisbees, matchBuildTime: this.matchBuildTime, matchBuildMinutes: this.matchBuildMinutes, roles: this.roles, counts: { red: members(RED).length, blue: members(BLUE).length }, kind: this.round === 1 ? 'first' : this.round === 2 ? 'swap' : 'chance' };
    this.broadcast(this.introMsg);
  }

  beginCountdown() { this.phase = 'countdown'; this.phaseT = C.COUNTDOWN; }

  setupWorld() {
    const players = [...this.players.values()];
    // Alternate the opening type across rounds, so short rounds still show both types over a match.
    const previous = this.round > 1 && this.w?.weather.first;
    const first = previous ? otherWeather(previous) : Math.random() < 0.5 ? 'wind' : 'rain';
    const w = {
      time: this.matchBuildMinutes * 60, total: this.matchBuildMinutes * 60,
      tower: { stones: [7, 6, 5, 4, 3, 2, 1], wrongT: 0, completeT: 0, wobble: false },
      stones: [], frisbees: [], puddles: [],
      weather: { first, type: first, ang: Math.random() * Math.PI * 2, state: 'none', left: 0 },
      stat: { freezes: 0, collapses: 0, totalFreeze: false, built: false, builtLeft: 0 },
    };
    this.w = w;
    this.events = [];
    // frisbees: spread around the outside of the big circle
    const base = Math.random() * Math.PI * 2;
    for (let i = 0; i < this.matchFrisbees; i++) {
      let spot = null;
      for (let a = 0; a < 80 && !spot; a++) {
        const ang = base + (i / this.matchFrisbees) * Math.PI * 2 + rnd(-0.5, 0.5), rr = rnd(C.CIRCLE_R + 1.1, C.CIRCLE_R + 2.0);
        const x = Math.cos(ang) * rr, y = Math.sin(ang) * rr * 0.9;
        if (Math.abs(x) > C.AX - 0.6 || y < C.AY_MIN + 0.5 || y > C.AY_MAX - 0.5) continue;
        if (OBSTACLES.some((o) => hyp(o.x - x, o.y - y) < o.r + 1.0)) continue;
        if (w.frisbees.some((f) => hyp(f.x - x, f.y - y) < 2)) continue;
        spot = { x, y };
      }
      if (!spot) spot = this.freeSpot(C.CIRCLE_R + 0.8, C.CIRCLE_R + 4, w.frisbees);
      w.frisbees.push({ x: spot.x, y: spot.y, vx: 0, vy: 0, stuckT: 0, kicker: null });
    }
    // start positions: Red on the left edge, Blue on the right edge
    for (const t of [RED, BLUE]) {
      const m = players.filter((p) => p.team === t);
      m.forEach((p, i) => {
        const sx = C.AX - 1.4 - (i % 2) * 1.2;
        p.x = t === RED ? -sx : sx; p.y = m.length === 1 ? 1.5 : -6 + (14 / m.length) * (i + 0.5);
        p.face = t === RED ? 0 : Math.PI;
        for (const o of OBSTACLES) { const d = hyp(p.x - o.x, p.y - o.y), mm = o.r + C.PLAYER_R + 0.3; if (d < mm) { p.x = o.x + (p.x - o.x) / (d || 1) * mm; p.y = o.y + (p.y - o.y) / (d || 1) * mm; } }
      });
    }
    for (const p of players) {
      p.input = { mx: 0, my: 0, act: false, kick: false }; p.actWas = false; p.kickWas = false; p.edgeT = 0; p.kickHeld = false; p.charge = 0;
      p.actLatch = false; p.kickLatch = false; p.kickAim = null; p.lock = null; p.needRel = false; p.inSeq = 0; p.inAt = 0;
      p.carry = 0; p.frozen = 0; p.shield = 0; p.prog = 0; p.progJob = 0; p.job = 0; p.kickAnim = 0; p.ready = false;
      p.aim = p.face; p.moving = false; p.wet = 0; p.mud = 0; p.ai = {};
      p.frozenBy = null; p.stats = { frozenFor: null, frozeFor: null };
    }
  }

  practiceWorld() {
    const w = this.w; w.time = 99999;                       // no clock, so no weather either
    const mine = [...this.players.values()].filter((p) => p.team === RED), foes = [...this.players.values()].filter((p) => p.team === BLUE);
    if (this.practice === 'defender') {
      mine.forEach((p, i) => { p.x = 11.6 + i * 1.4; p.y = 1 + i * 3; p.face = p.aim = Math.PI; });
      foes.forEach((p, i) => { p.x = 9; p.y = i ? 7 : -7.1; p.face = p.aim = Math.PI; });
      w.frisbees.forEach((f, i) => { f.x = 9; f.y = 1 + i * 3.4; });
    } else {
      mine.forEach((p, i) => { p.x = -12 + i * 1.5; p.y = 3 - i * 6; p.face = p.aim = 0; });
    }
  }

  startPlaying() {
    this.phase = 'playing'; this.phaseT = 0; this.playTick = this.tickN;
    for (const p of this.players.values()) { p.input = { mx: 0, my: 0, act: false, kick: false }; p.actWas = false; p.kickWas = false; p.actLatch = false; p.kickLatch = false; p.lock = null; p.needRel = false; p.prog = 0; }
  }

  // random free spot (stones, puddles)
  freeSpot(minR, maxR, avoid, tries = 200) {
    for (let i = 0; i < tries; i++) {
      const x = rnd(-C.AX + 0.7, C.AX - 0.7), y = rnd(C.AY_MIN + 0.7, C.AY_MAX - 0.7);
      const d = hyp(x, y);
      if (d < minR || d > maxR) continue;
      if (OBSTACLES.some((o) => hyp(o.x - x, o.y - y) < o.r + 0.9)) continue;
      if (avoid.some((a) => hyp(a.x - x, a.y - y) < 1.5)) continue;
      return { x, y };
    }
    return { x: rnd(-6, 6), y: C.AY_MAX - 1 };
  }

  // Announce the destinations while the tower is still standing. The wide shot can then play
  // smoothly even if the client receives no snapshots during the flight itself.
  planOpening() {
    const start = rnd(0, 2 * Math.PI);
    return this.w.tower.stones.map((n, i) => {
      if (this.practice === 'defender') {
        const [x, y] = PRACTICE_STONES[i]; return { n, x, y };
      }
      // Seven separated lanes from the center. Avoid the props and keep every landing visible.
      const angle = start + i * (2 * Math.PI / 7);
      const spot = (a, r) => ({ x: Math.cos(a) * r, y: Math.sin(a) * r });
      let s;
      for (let j = 0; j < 20 && !s; j++) {
        const p = spot(angle + rnd(-0.12, 0.12), rnd(C.OPENING_SPREAD - 1.6, C.OPENING_SPREAD));
        if (!OBSTACLES.some((o) => hyp(o.x - p.x, o.y - p.y) < o.r + 0.9)) s = p;
      }
      s ??= spot(angle, C.OPENING_SPREAD);
      return { n, x: r2(s.x), y: r2(s.y) };
    });
  }

  scatterOpening() {
    this.w.tower.stones = [];
    this.w.stones = this.opening.map((s) => ({ ...s, fly: C.OPENING_SCATTER }));
    this.ev('collapse', 0, 0, 2);
  }

  // Knock a build down during gameplay (stones drop close to the tower).
  breakTower(mode, by = null) {
    const w = this.w, T = w.tower;
    const ns = T.stones.slice(); T.stones = []; T.wrongT = 0; T.completeT = 0;
    if (!ns.length) return;
    const spots = [];
    for (const n of ns) {
      let s = null;
      for (let i = 0; i < 100 && !s; i++) {
        const a = rnd(0, Math.PI * 2), d = rnd(2.1, 3.9), x = Math.cos(a) * d, y = Math.sin(a) * d * 0.9;
        if (Math.abs(x) > C.AX - 0.6 || y < C.AY_MIN + 0.6 || y > C.AY_MAX - 0.6) continue;
        if (OBSTACLES.some((o) => hyp(o.x - x, o.y - y) < o.r + 0.6)) continue;
        if ([...spots, ...w.stones].some((a2) => hyp(a2.x - x, a2.y - y) < 0.9)) continue;
        s = { x, y };
      }
      if (!s) s = { x: rnd(-3, 3), y: rnd(2.2, 3.5) };
      spots.push(s);
      w.stones.push({ n, x: s.x, y: s.y, fly: 0.7 });
    }
    this.ev('collapse', 0, 0, mode === 'frisbee' ? 1 : 0, '', by?.name);
  }

  ev(k, x, y, v = 0, name = '', by) {
    this.events.push({ id: ++this.evId, k, x: r2(x), y: r2(y), v, name, by });
    if (this.events.length > 24) this.events.shift();
  }

  // ------------------------------------------------------------------ main tick
  tick(dt) {
    this.tickN++;
    if (this.phase === 'lobby' || this.phase === 'final' || this.checkForfeit()) return;
    if (this.phase === 'playing') {
      if (this.solo && !process.env.SS_DUMB) planSoloBots(this);
      for (const p of this.players.values()) if (p.bot) botThink(this, p, dt);
    }
    switch (this.phase) {
      case 'intro':
        this.phaseT -= dt;
        if (this.phaseT <= 0) { this.beginCountdown(); this.sendSnapshots(); }
        break;
      case 'countdown':
        this.phaseT -= dt;
        this.updateStones(dt);
        if (this.phaseT <= C.OPENING_SCATTER + C.OPENING_SETTLE && this.w.tower.stones.length) {
          this.scatterOpening();
          this.phaseT = C.OPENING_SCATTER + C.OPENING_SETTLE;
        }
        if (this.phaseT <= 0 && this.w.stones.length === 7 && this.w.stones.every((s) => s.fly <= 0)) this.startPlaying();
        break;
      case 'playing': this.simulate(dt); break;
      case 'ending': this.phaseT -= dt; if (this.phaseT <= 0) this.afterEnding(); break;
      case 'roundEnd': {
        this.phaseT -= dt;
        const now = Date.now();
        const humans = [...this.players.values()].filter((p) => !p.bot && (p.connected || p.awayUntil > now));
        // A reconnecting player still gets a chance to see their recap.
        if (this.phaseT <= 0 || (humans.some((p) => p.connected) && humans.every((p) => p.ready))) {
          if (this.round >= C.ROUNDS) this.finishMatch(null, 'normal');
          else this.nextRound();
        }
        break;
      }
    }
    if (this.tickN % C.SEND_EVERY === 0 && this.w && this.phase !== 'final') this.sendSnapshots();
  }

  simulate(dt) {
    const w = this.w, T = w.tower;
    w.time -= dt;
    if (this.practice === 'striker' && !w.thawLesson && T.stones.length >= 2) {      // lesson: a teammate turns to ice, the learner thaws them
      const mate = [...this.players.values()].find((q) => q.bot && q.team === RED && q.connected);
      w.thawLesson = true;
      if (mate) this.freeze(mate, null);
    }
    this.updateWeather();
    for (const p of this.players.values()) this.updatePlayer(p, dt);
    this.updateActions(dt);
    this.updateStones(dt);
    this.updateFrisbees(dt);
    if (this.phase !== 'playing') return;
    // tower rules
    const wrong = this.towerWrong();
    T.wobble = wrong;
    if (wrong) { T.wrongT += dt; if (T.wrongT >= C.WRONG_FALL) this.breakTower('wrong'); } else T.wrongT = 0;
    if (!wrong && T.stones.length === 7) T.completeT += dt; else T.completeT = 0;
    // end conditions
    const strikers = [...this.players.values()].filter((p) => this.roles[p.team] === 'striker' && p.connected);
    if (strikers.length && strikers.every((p) => p.frozen > 0)) { w.stat.totalFreeze = true; return this.endRound('freeze'); }
    if (T.completeT >= C.FINAL_STAND) { w.stat.built = true; w.stat.builtLeft = Math.max(0, w.time); return this.endRound('built'); }
    if (w.time <= 0 && T.completeT === 0) { w.time = 0; return this.endRound('time'); }
  }

  towerWrong() { return this.w.tower.stones.some((n, i) => n !== 7 - i); }
  towerStanding() { let c = 0; const s = this.w.tower.stones; while (c < s.length && s[c] === 7 - c) c++; return c; }

  updateWeather() {
    if (this.practice) return;
    const w = this.w, wx = w.weather, elapsed = w.total - w.time;
    const index = C.WEATHER_WINDOWS.findIndex(({ end }) => elapsed < end + C.CLEARED_SHOW);
    const wave = C.WEATHER_WINDOWS[index];
    const type = !wave ? wx.type : index === 0 ? wx.first : otherWeather(wx.first);
    let state = 'none', left = 0;
    if (wave && elapsed >= wave.start - C.WARN_LEN) {
      if (elapsed < wave.start) { state = 'warn'; left = wave.start - elapsed; }
      else if (elapsed < wave.end) { state = 'active'; left = wave.end - elapsed; }
      else { state = 'cleared'; left = wave.end + C.CLEARED_SHOW - elapsed; }
    }
    if (state !== wx.state || type !== wx.type) {
      w.puddles = [];
      if (state === 'active' && type === 'rain') {
        for (let i = 0; i < C.PUDDLES; i++) {
          const s = this.freeSpot(C.RING_R + 1.5, 99, w.puddles, 80);
          w.puddles.push({ x: s.x, y: s.y, r: C.PUDDLE_R * rnd(0.8, 1.15) });
        }
      }
    }
    wx.type = type; wx.state = state; wx.left = left;
  }
  windVec() { const wx = this.w.weather; return wx.state === 'active' && wx.type === 'wind' ? { x: Math.cos(wx.ang), y: Math.sin(wx.ang) } : null; }
  inPuddle(x, y) { return inPuddle(this.w.puddles, x, y); }

  // ---------------------------------------------------------------- players
  striker(p) { return this.roles[p.team] === 'striker'; }
  // Only a Defender's last kick arms a disc. Bounces never change who last kicked it.
  armedFrisbee(f) { return !!f.kicker && this.roles[f.kicker.team] === 'defender'; }

  movePlayer(p, dx, dy) { moveBody(p, dx, dy, this.striker(p)); }

  updatePlayer(p, dt) {
    if (!p.connected) return;
    p.kickAnim = Math.max(0, p.kickAnim - dt);
    p.edgeT = Math.max(0, p.edgeT - dt);
    const inp = p.input, kickNow = inp.kick || p.kickLatch;   // kickLatch: a tap shorter than one tick is not lost
    p.kickLatch = false;
    if (p.frozen > 0) {
      const elapsed = Math.min(dt, p.frozen);
      p.stats.frozenFor = (p.stats.frozenFor ?? 0) + elapsed;
      if (p.frozenBy) p.frozenBy.stats.frozeFor += elapsed;
      p.frozen -= elapsed; p.prog = 0; p.job = 0; p.charge = 0; p.moving = false;
      if (p.frozen <= 0) { p.frozenBy = null; p.shield = C.SHIELD; this.ev('unfreeze', p.x, p.y, 0, p.name); }
      return;
    }
    if (p.shield > 0) p.shield = Math.max(0, p.shield - dt);
    const isStriker = this.striker(p);
    p.moving = false;
    // Defender NUDGE (the second button): push a nearby frisbee a short, harmless distance to line up a shot.
    const nudge = !isStriker && ((inp.act && !p.nudgeWas) || p.actLatch);
    p.nudgeWas = inp.act;
    if (nudge && !kickNow && !p.kickHeld) this.defenderNudge(p);
    if (!isStriker && kickNow) {                 // defender: hold = aim + charge
      if (!p.kickHeld) { p.kickHeld = true; p.charge = 0; p.kickT = 0; p.aim = hyp(p.x, p.y) > 0.1 ? Math.atan2(-p.y, -p.x) : p.aim; }
      p.kickT += dt;
      p.charge = Math.min(1, p.charge + dt / C.CHARGE_T);
      p.aim = p.kickAim ?? aimFromInput(inp.mx, inp.my) ?? p.aim;
      p.face = p.aim;
      return;
    }
    if (!isStriker && p.kickHeld) {
      // One KICK control: a tap (released within TAP_T) is a short, safe kick (the NUDGE push, along the stick / aim or away from you);
      // a longer hold is the aimed, charged long kick. Bots always take the long kick.
      if (!p.bot && p.kickT < C.TAP_T) this.defenderNudge(p, p.kickAim);
      else { p.aim = p.kickAim ?? p.aim; this.defenderKick(p); }
      p.kickHeld = false; p.kickAim = null; p.charge = 0;
    }
    if (isStriker && kickNow && !p.kickWas) this.strikerKick(p);
    p.kickWas = inp.kick;
    const wx = this.w.weather;
    p.moving = stepMove(p, inp, dt, { striker: isStriker, carry: !!p.carry, puddles: this.w.puddles, rain: wx.state === 'active' && wx.type === 'rain' });
  }

  nearestFrisbee(p, maxD, maxSpeed = C.KICKABLE_SPEED) {
    let best = null, bd = maxD;
    for (const f of this.w.frisbees) { const d = hyp(f.x - p.x, f.y - p.y); if (d < bd && hyp(f.vx, f.vy) < maxSpeed) { bd = d; best = f; } }
    return best;
  }

  defenderKick(p) {
    const f = this.nearestFrisbee(p, C.KICK_REACH);
    if (!f) return;
    const sp = kickSpeed(p.charge);
    let a = p.aim;
    if (!p.bot) {
      const bodies = [...this.players.values()].filter((q) => q.connected && this.striker(q))
        .map((q) => ({ x: q.x, y: q.y, blocked: q.frozen > 0 || q.shield > 0 }));
      a = assistedKick(f, a, sp, bodies, this.w.puddles).angle;
    }
    p.face = a;
    f.vx = Math.cos(a) * sp; f.vy = Math.sin(a) * sp; f.kicker = p; f.stuckT = 0;
    p.kickAnim = 0.35; this.ev('kick', f.x, f.y, Math.round(Math.max(0.1, p.charge) * 10), p.name);     // v = kick power 1..10 (louder, punchier sound)
  }
  defenderNudge(p, dir = null) {
    const f = this.nearestFrisbee(p, C.NUDGE_REACH);
    if (!f) return;
    // Direction held (stick / aim keys): push that way. Otherwise push the disc straight away from you.
    const away = hyp(f.x - p.x, f.y - p.y) > 0.05 ? Math.atan2(f.y - p.y, f.x - p.x) : p.face;
    const a = dir ?? aimFromInput(p.input.mx, p.input.my) ?? away;
    f.vx = Math.cos(a) * C.NUDGE_SPEED; f.vy = Math.sin(a) * C.NUDGE_SPEED; f.kicker = null; f.stuckT = 0;   // too slow to hurt, and it never arms the disc
    p.kickAnim = 0.2; this.ev('nudge', f.x, f.y, 2, p.name);
  }
  strikerKick(p) {
    const f = this.nearestFrisbee(p, C.KICK_REACH);
    if (!f) return;
    const a = p.face;
    f.vx = Math.cos(a) * C.STRIKER_KICK; f.vy = Math.sin(a) * C.STRIKER_KICK; f.kicker = p; f.stuckT = 0;
    p.kickAnim = 0.35; this.ev('kick', f.x, f.y, 4, p.name);
  }

  dropCarry(p) {
    if (!p.carry || !this.w) return;
    const s = { n: p.carry, x: p.x, y: p.y, fly: 0 };
    this.clampStone(s); this.w.stones.push(s);
    p.carry = 0;
  }

  freeze(p, by) {
    if (p.frozen > 0 || p.shield > 0) return false;
    this.dropCarry(p);
    p.frozen = C.FREEZE; p.frozenBy = by && by.team !== p.team ? by : null;
    // A hit that ends the round can earn a highlight, but no time elapses after it.
    p.stats.frozenFor ??= 0;
    if (p.frozenBy) p.frozenBy.stats.frozeFor ??= 0;
    p.prog = 0; p.job = 0; p.charge = 0; p.kickHeld = false; p.shield = 0;
    this.w.stat.freezes++;
    this.ev('freeze', p.x, p.y, 0, p.name, p.frozenBy?.name);
    return true;
  }

  // ---------------------------------------------------------------- action button
  jobFor(p) {
    const w = this.w, T = w.tower;
    let best = null, bd = C.REACH + 0.6;
    for (const q of this.players.values()) {                    // 1. thaw a frozen friend
      if (q === p || q.team !== p.team || q.frozen <= 0 || !q.connected) continue;
      const d = hyp(q.x - p.x, q.y - p.y); if (d < bd) { bd = d; best = q; }
    }
    if (best) return { job: JOB.thaw, target: best };
    const inRing = hyp(p.x, p.y) <= C.RING_R + C.PLACE_SLACK;
    if (p.carry && inRing && T.stones.length < 7) return { job: JOB.place };        // 2. place
    if (!p.carry && inRing && this.towerWrong()) return { job: JOB.takeoff };       // 3. take off
    return this.altFor(p) ?? { job: JOB.none };                                     // 4. drop, 5. pick up
  }

  // The quick action ACTION can take instead of thawing: drop what you carry, or pick up a stone within reach.
  altFor(p) {
    if (p.carry) return { job: JOB.drop };
    let bs = null, bd = C.REACH + 0.2;
    for (const s of this.w.stones) { if (s.fly > 0) continue; const d = hyp(s.x - p.x, s.y - p.y); if (d < bd) { bd = d; bs = s; } }
    return bs ? { job: JOB.pickup, stone: bs } : null;
  }

  doAlt(p, alt) {
    if (alt.job === JOB.drop) return this.doDrop(p);
    const w = this.w, i = w.stones.indexOf(alt.stone);
    if (i < 0) return;
    w.stones.splice(i, 1); p.carry = alt.stone.n; p.needRel = false;
    this.ev('pickup', p.x, p.y, alt.stone.n, p.name);
  }

  // A hold job (thaw / place / take off) is LOCKED when the hold starts. It cannot turn into another job
  // while you keep holding; it only ends when it finishes, becomes impossible, or you let go.
  lockJob(p) {
    const L = p.lock, T = this.w.tower, d0 = hyp(p.x, p.y), keep = C.RING_R + C.HOLD_SLACK;
    if (L.job === JOB.thaw) { const q = L.target; return q && q.connected && q.frozen > 0 && hyp(q.x - p.x, q.y - p.y) < C.REACH + 1.0 ? { job: JOB.thaw, target: q } : null; }
    if (L.job === JOB.place) return p.carry && d0 <= keep && T.stones.length < 7 ? { job: JOB.place } : null;
    if (L.job === JOB.takeoff) return !p.carry && d0 <= keep && this.towerWrong() ? { job: JOB.takeoff } : null;
    return null;
  }

  updateActions(dt) {
    const w = this.w, T = w.tower, places = [];
    for (const p of this.players.values()) {
      const act = !!p.input.act;
      if (!this.striker(p) || p.frozen > 0 || !p.connected) { p.job = 0; p.alt = 0; p.prog = 0; p.lock = null; p.needRel = act; p.actWas = act; p.actLatch = false; p.holdT = 0; p.relT = 0; continue; }
      const edge = (act && !p.actWas) || p.actLatch;     // actLatch: a tap shorter than one tick is not lost
      p.actWas = act; p.actLatch = false;
      if (edge) { p.edgeT = 0.22; p.needRel = false; }
      p.holdT = act ? p.holdT + dt : 0;
      // a finger that slips off the button for less than 0.15 s does NOT cancel a hold in progress (progress just pauses)
      let held = act;
      if (act) p.relT = 0;
      else if (p.lock && p.relT < 0.15) { p.relT += dt; held = true; }
      if (!held) { p.lock = null; p.needRel = false; p.prog = 0; p.relT = 0; }
      let j = null;
      if (p.lock) { j = this.lockJob(p); if (!j) { p.lock = null; p.prog = 0; p.needRel = true; } }     // impossible now: stop, press again
      if (!j) j = this.jobFor(p);
      p.job = j.job;
      // Placing is one tap (as fast as picking up) unless the host chose a building time; then it is a timed job like thawing.
      const instantPlace = j.job === JOB.place && this.matchBuildTime <= 0;
      const hold = !instantPlace && (j.job === JOB.thaw || j.job === JOB.place || j.job === JOB.takeoff);
      // a frozen friend AND a stone are both in reach: a quick TAP drops / picks up the stone, a HOLD (0.22 s+) thaws the friend
      const alt = j.job === JOB.thaw && !p.lock ? this.altFor(p) : null;
      p.alt = alt ? alt.job : 0;
      if (alt && !act && p.edgeT > 0) { this.doAlt(p, alt); p.edgeT = 0; continue; }
      if (!p.lock && act && !p.needRel && hold && !(alt && p.holdT < C.ALT_TAP)) { p.lock = { job: j.job, target: j.target || null }; p.prog = 0; }
      if (p.lock && !act) { /* finger lifted a moment ago: wait */ }
      else if (p.lock) {
        if (j.job === JOB.thaw) { p.prog += dt / C.THAW; if (p.prog >= 1) { p.prog = 0; p.lock = null; p.needRel = true; j.target.frozen = 0; j.target.frozenBy = null; j.target.shield = C.SHIELD; this.ev('thaw', j.target.x, j.target.y, 0, j.target.name, p.name); } }
        else if (j.job === JOB.place) { p.prog += dt / this.matchBuildTime; if (p.prog >= 1) places.push(p); }
        else if (j.job === JOB.takeoff) { p.prog += dt / C.TAKEOFF; if (p.prog >= 1) { p.prog = 0; p.lock = null; p.needRel = true; if (T.stones.length) { p.carry = T.stones.pop(); this.ev('takeoff', 0, 0, p.carry, p.name); } } }
      } else {
        p.prog = 0;
        if (instantPlace && p.edgeT > 0) { p.edgeT = 0; places.push(p); }          // one press = one stone on the tower
        else if ((j.job === JOB.pickup || j.job === JOB.drop) && p.edgeT > 0) {
          p.edgeT = 0; p.needRel = act;                  // one press = one pick up / drop
          if (j.job === JOB.pickup) { w.stones.splice(w.stones.indexOf(j.stone), 1); p.carry = j.stone.n; p.needRel = false; this.ev('pickup', p.x, p.y, j.stone.n, p.name); }   // thumb still down? walking into the ring and holding places it
          else this.doDrop(p);
        }
      }
    }
    places.sort((a, b) => b.carry - a.carry);   // two friends at the same moment: higher number goes first
    for (const p of places) {
      p.prog = 0; p.lock = null; p.needRel = true;
      if (T.stones.length < 7 && p.carry) { T.stones.push(p.carry); this.ev('place', 0, 0, p.carry, p.name); p.carry = 0; }
    }
  }

  doDrop(p) {
    const w = this.w, a = p.face, s = { n: p.carry, x: p.x + Math.cos(a) * 0.55, y: p.y + Math.sin(a) * 0.55, fly: 0 };
    this.clampStone(s); w.stones.push(s); p.carry = 0; this.ev('drop', s.x, s.y, s.n, p.name);
    p.needRel = !!p.input.act;
  }

  clampStone(s) {
    s.x = Math.max(-C.AX + 0.3, Math.min(C.AX - 0.3, s.x)); s.y = Math.max(C.AY_MIN + 0.3, Math.min(C.AY_MAX - 0.3, s.y));
    for (const o of OBSTACLES) { const d = hyp(s.x - o.x, s.y - o.y), m = o.r + 0.25; if (d < m && d > 0.001) { s.x = o.x + (s.x - o.x) / d * m; s.y = o.y + (s.y - o.y) / d * m; } }
  }

  updateStones(dt) {
    const wv = this.windVec();
    for (const s of this.w.stones) {
      if (s.fly > 0) { s.fly = Math.max(0, s.fly - dt); continue; }
      if (wv) { s.x += wv.x * C.WIND_STONE * dt; s.y += wv.y * C.WIND_STONE * dt; this.clampStone(s); }
    }
  }

  // ---------------------------------------------------------------- frisbees
  updateFrisbees(dt) {
    const w = this.w, wv = this.windVec();
    const steps = 3, h = dt / steps;
    for (const f of w.frisbees) {
      for (let k = 0; k < steps; k++) this.stepFrisbee(f, h, wv);
      const sp = hyp(f.vx, f.vy);
      if (sp === 0 && hyp(f.x, f.y) < C.CIRCLE_R + 0.2) {   // stopped inside the big circle: push it out after 3 s
        f.stuckT += dt;
        if (f.stuckT >= C.STUCK) {
          f.stuckT = 0;
          const a0 = hyp(f.x, f.y) > 0.3 ? Math.atan2(f.y, f.x) : rnd(0, 6.28);
          for (let i = 0; i < 30; i++) {
            const a = a0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.22, d = C.CIRCLE_R + 0.95;
            const x = Math.cos(a) * d, y = Math.sin(a) * d;
            if (Math.abs(x) > C.AX - 0.4 || y < C.AY_MIN + 0.4 || y > C.AY_MAX - 0.4) continue;
            if (OBSTACLES.some((o) => hyp(o.x - x, o.y - y) < o.r + 0.5)) continue;
            f.x = x; f.y = y; break;
          }
        }
      } else f.stuckT = 0;
    }
  }

  stepFrisbee(f, dt, wv) {
    const w = this.w;
    let sp = hyp(f.vx, f.vy);
    if (sp > 0) {
      const fr = C.FRICTION * (this.inPuddle(f.x, f.y) ? C.PUDDLE_FRICTION : 1);
      const ns = Math.max(0, sp - fr * dt);
      f.vx *= ns / sp; f.vy *= ns / sp; sp = ns;
      if (sp < 0.12) { f.vx = 0; f.vy = 0; sp = 0; }
    }
    f.x += f.vx * dt; f.y += f.vy * dt;
    if (wv && sp < C.FAST) { f.x += wv.x * C.WIND_FRISBEE * dt; f.y += wv.y * C.WIND_FRISBEE * dt; }
    const R = C.FR_R;
    if (f.x < -C.AX + R) { f.x = -C.AX + R; f.vx = Math.abs(f.vx) * C.BOUNCE; }
    if (f.x > C.AX - R) { f.x = C.AX - R; f.vx = -Math.abs(f.vx) * C.BOUNCE; }
    if (f.y < C.AY_MIN + R) { f.y = C.AY_MIN + R; f.vy = Math.abs(f.vy) * C.BOUNCE; }
    if (f.y > C.AY_MAX - R) { f.y = C.AY_MAX - R; f.vy = -Math.abs(f.vy) * C.BOUNCE; }
    for (const o of OBSTACLES) {            // bushes and rocks: bounce
      const dx = f.x - o.x, dy = f.y - o.y, d = hyp(dx, dy), m = o.r + R;
      if (d < m && d > 0.0001) {
        const nx = dx / d, ny = dy / d, dot = f.vx * nx + f.vy * ny;
        if (dot < 0) { f.vx = (f.vx - 2 * dot * nx) * C.BOUNCE; f.vy = (f.vy - 2 * dot * ny) * C.BOUNCE; }
        f.x = o.x + nx * m; f.y = o.y + ny * m;
      }
    }
    sp = hyp(f.vx, f.vy);
    const fast = sp >= C.FAST && this.armedFrisbee(f);
    {                                        // the tower
      const dx = f.x, dy = f.y, d = hyp(dx, dy), m = C.TOWER_R + R;
      if (d < m && d > 0.0001) {
        if (fast) {
          const T = w.tower;
          if (T.stones.length > 0) { this.breakTower('frisbee', f.kicker); w.stat.collapses++; }
          f.vx = 0; f.vy = 0; f.x = dx / d * m; f.y = dy / d * m; return;
        }
        const nx = dx / d, ny = dy / d, dot = f.vx * nx + f.vy * ny;
        if (dot < 0) { f.vx = (f.vx - 2 * dot * nx) * C.BOUNCE; f.vy = (f.vy - 2 * dot * ny) * C.BOUNCE; }
        f.x = nx * m; f.y = ny * m;
      }
    }
    if (!fast) return;                       // slow / harmless frisbees touch nobody
    for (const p of this.players.values()) {
      if (!this.striker(p) || !p.connected) continue;
      const dx = f.x - p.x, dy = f.y - p.y, d = hyp(dx, dy), m = FRISBEE_HIT_R;
      if (d >= m) continue;
      const nx = d > 0.001 ? dx / d : 1, ny = d > 0.001 ? dy / d : 0;
      if (p.frozen > 0 || p.shield > 0) {   // ice block or shield: the frisbee bounces off
        const dot = f.vx * nx + f.vy * ny;
        if (dot < 0) { f.vx = (f.vx - 2 * dot * nx) * C.BOUNCE; f.vy = (f.vy - 2 * dot * ny) * C.BOUNCE; }
        f.x = p.x + nx * m; f.y = p.y + ny * m;
        if (p.shield > 0) this.ev('block', p.x, p.y, 0, p.name);
        return;
      }
      this.freeze(p, f.kicker);                  // credit the last Defender to kick this disc, including after a bounce
      f.vx = 0; f.vy = 0; f.x = p.x + nx * m; f.y = p.y + ny * m;
      return;
    }
  }

  // ---------------------------------------------------------------- end of round
  endRound(reason) {
    const w = this.w;
    this.phase = 'ending'; this.phaseT = 3.2;
    w.weather.state = 'none'; w.weather.left = 0; w.puddles = [];
    for (const p of this.players.values()) { p.input = { mx: 0, my: 0, act: false, kick: false }; p.prog = 0; p.lock = null; p.needRel = false; p.actLatch = false; p.kickLatch = false; p.moving = false; p.kickHeld = false; p.charge = 0; }
    const strikerTeam = this.roles.red === 'striker' ? RED : BLUE, defTeam = other(strikerTeam);
    const standing = this.towerStanding();
    const bonus = w.stat.built ? Math.floor(w.stat.builtLeft / C.P_TIME_PER) : 0;
    const sPts = standing * C.P_STONE + bonus;
    const dPts = w.stat.freezes * C.P_FREEZE + w.stat.collapses * C.P_TOWER + (w.stat.totalFreeze ? C.P_TOTAL_FREEZE : 0);
    this.results.push({
      round: this.round, reason, strikerTeam, defTeam, standing,
      timeLeft: Math.max(0, Math.round(w.stat.built ? w.stat.builtLeft : w.time)),
      frozen: w.stat.freezes, collapses: w.stat.collapses, totalFreeze: w.stat.totalFreeze, built: w.stat.built,
      points: { [strikerTeam]: sPts, [defTeam]: dPts },
      longestFrozen: this.freezeLeaders('frozenFor'), mostFreezeTime: this.freezeLeaders('frozeFor'),
    });
    this.endReason = reason;
    this.broadcast({ t: 'ending', reason, strikerTeam });
  }

  freezeLeaders(key) {
    // Ties are shown together at the same precision players see on the recap.
    const times = [...this.players.values()].filter((p) => Number.isFinite(p.stats[key])).map((p) => ({ name: p.name, seconds: r2(p.stats[key]) }));
    if (!times.length) return null;
    const seconds = Math.max(...times.map((p) => p.seconds));
    return { seconds, names: times.filter((p) => p.seconds === seconds).map((p) => p.name) };
  }

  afterEnding() {
    const res = this.results[this.results.length - 1];
    if (this.practice) return this.finishPractice();
    this.phase = 'roundEnd'; this.phaseT = C.NEXT_AUTO;
    for (const p of this.players.values()) p.ready = false;
    this.roundEndMsg = {
      t: 'roundEnd', round: this.round, next: this.round >= C.ROUNDS ? 'reveal' : this.round === 1 ? 'swap' : 'chance',
      res: { standing: res.standing, strikerTeam: res.strikerTeam, reason: res.reason,
        longestFrozen: res.longestFrozen, mostFreezeTime: res.mostFreezeTime },
    };
    this.broadcast(this.roundEndMsg);
  }

  finishPractice() {
    this.phase = 'final'; this.final = null;
    this.broadcast({ t: 'practiceEnd', reason: this.endReason, role: this.practice, standing: this.towerStanding(), freezes: this.w.stat.freezes });
  }

  finishMatch(forcedWinner, why) {
    const tot = { red: 0, blue: 0 }, stand = { red: 0, blue: 0 }, froze = { red: 0, blue: 0 }, won = { red: 0, blue: 0 };
    const rounds = this.results.map((r) => ({ red: r.points.red || 0, blue: r.points.blue || 0 }));
    this.results.forEach((r) => {
      for (const t of [RED, BLUE]) tot[t] += r.points[t] || 0;
      stand[r.strikerTeam] += r.standing; froze[r.defTeam] += r.frozen;
      const a = r.points.red || 0, b = r.points.blue || 0; if (a > b) won.red++; else if (b > a) won.blue++;
    });
    const reveal = this.results.length >= C.ROUNDS;
    let winner = reveal ? null : forcedWinner, tie = '';
    if (reveal) {   // a completed match always goes by points, then stones, freezes, rounds won and chance
      if (tot.red !== tot.blue) winner = tot.red > tot.blue ? RED : BLUE;
      else if (stand.red !== stand.blue) { winner = stand.red > stand.blue ? RED : BLUE; tie = 'stones'; }
      else if (froze.red !== froze.blue) { winner = froze.red > froze.blue ? RED : BLUE; tie = 'freezes'; }
      else if (won.red !== won.blue) { winner = won.red > won.blue ? RED : BLUE; tie = 'rounds'; }
      else { winner = Math.random() < 0.5 ? RED : BLUE; tie = 'chance'; }
    }
    this.phase = 'final';
    const roster = (t) => [...this.players.values()].filter((p) => p.team === t).map((p) => ({ name: p.name, bot: p.bot, admin: p.admin }));
    this.final = { t: 'final', winner, totals: reveal ? tot : null, rounds: reveal ? rounds : [], why: reveal ? 'normal' : why, tie, rosters: { red: roster(RED), blue: roster(BLUE) } };
    this.broadcast(this.final);
  }

  // ---------------------------------------------------------------- snapshot
  // Each player gets the same snapshot plus two numbers about HIS OWN input: q = the last input number the server
  // received from him, qa = how long (s) the server has been using it. The client uses them to predict its own player.
  sendSnapshots() {
    const head = JSON.stringify(this.snapshot()).slice(0, -1), now = Date.now();
    for (const p of this.players.values()) {
      if (!p.ws || p.ws.readyState !== 1) continue;
      p.ws.send(`${head},"q":${p.inSeq | 0},"qa":${r2(Math.min(1, Math.max(0, (now - (p.inAt || now)) / 1000)))}}`);
    }
  }

  snapshot() {
    const w = this.w, wx = w.weather, last = this.results[this.results.length - 1];
    return {
      t: 's', ph: this.phase, pt: r2(Math.max(0, this.phaseT)), time: r2(Math.max(0, w.time)), rn: this.round, roles: this.roles,
      p: [...this.players.values()].map((p) => ({
        n: p.name, tm: p.team, x: r2(p.x), y: r2(p.y), f: r2(p.face), c: p.carry, fz: r2(p.frozen), sh: r2(p.shield), pr: r2(p.prog), j: p.job,
        wet: r2(p.wet), mud: r2(p.mud),
        ch: r2(p.charge), a: r2(p.aim), al: p.alt | 0, mv: p.moving ? 1 : 0, ka: p.kickAnim > 0 ? 1 : 0, on: p.connected ? 1 : 0, kh: p.kickHeld ? 1 : 0,
      })),
      op: this.phase === 'countdown' || (this.phase === 'playing' && this.tickN - this.playTick <= C.TICK * 5) ? this.opening : undefined,
      st: w.stones.map((s) => ({ n: s.n, x: r2(s.x), y: r2(s.y), fl: r2(s.fly) })),
      fr: w.frisbees.map((f) => ({ x: r2(f.x), y: r2(f.y), vx: r2(f.vx), vy: r2(f.vy), h: this.armedFrisbee(f) ? 0 : 1, sk: f.stuckT > 0 ? r2(f.stuckT) : 0 })),
      tw: { s: w.tower.stones, wb: w.tower.wobble ? 1 : 0, wt: r2(w.tower.wrongT), ct: r2(w.tower.completeT) },
      wx: { type: wx.type, st: wx.state, left: r2(wx.left), ang: r2(wx.ang) },
      pd: w.puddles.map((q) => ({ x: r2(q.x), y: r2(q.y), r: r2(q.r) })),
      ev: this.events,
      why: this.phase === 'ending' ? this.endReason : '', sc: this.phase === 'ending' && last ? last.strikerTeam : '',
    };
  }
}
