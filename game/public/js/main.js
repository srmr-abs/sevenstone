import { C, roleColour, validFrisbeeCount, validTeamCapacity, validBuildMinutes } from '/shared/constants.js';
import { assistedKick, kickSpeed } from '/shared/frisbee.js';
import { Renderer, loadAssets, IMG, setCam, MISSING } from './render.js';
import { P, resetPred, noteSent, stepLocal, reconcile, followServer, clock } from './predict.js';
import { Input, initInput, setStageScale } from './input.js';
import { sfx, unlock, setMuted, isMuted, setVolume, getVolume } from './sfx.js';
import { kickTarget, roundGuide } from './readability.js';
import { initCamera } from './camera.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const stage = $('#stage'), cv = $('#game');
const hyp = Math.hypot;
const params = new URLSearchParams(location.search);
if (params.has('dev')) document.body.classList.add('dev');

// ------------------------------------------------------------------ state
const S = {
  ws: null, you: null, code: null, admin: false, team: null, lobby: null,
  snaps: [], ph: '', intro: null, final: null, lastEv: -1, started: false, flyDur: {}, screen: '',
  prevCount: 0, pendingName: '', reconnect: 0, resumeTries: 0, solo: false, practice: null, cf: {}, coachI: -1, coachDone: false,
};
const R = new Renderer(cv, $('#over'));
const L = { kick: false, aim: 0, charge: 0, t: 0 };       // local KICK aim / charge (instant, does not wait for the server)

// Teams are Team A / Team B (internal ids 'red' / 'blue'). Colours belong to ROLES: Strikers red, Defenders blue.
const teamLabel = (t) => (t === 'red' ? 'Team A' : 'Team B');
const teamOfColour = (roles, colour) => (roleColour(roles.red, 'red') === colour ? 'red' : 'blue');   // which team currently plays that colour
const homeSettings = { frisbeeCount: C.FRISBEES_DEFAULT, max: C.MAX_TEAM, buildMinutes: C.BUILD_MINUTES_DEFAULT };
try {
  const saved = JSON.parse(localStorage.getItem('ss_match_defaults'));
  if (validFrisbeeCount(saved?.frisbeeCount)) homeSettings.frisbeeCount = saved.frisbeeCount;
  const max = saved?.max === C.MIN_TEAM ? C.MIN_TEAM_CAPACITY : saved?.max; // migrate an old one-seat capacity
  if (validTeamCapacity(max)) homeSettings.max = max;
  if (validBuildMinutes(saved?.buildMinutes)) homeSettings.buildMinutes = saved.buildMinutes;
} catch { /* Keep valid defaults if storage is unavailable. */ }
function saveHomeSettings(changes) {
  Object.assign(homeSettings, changes);
  try { localStorage.setItem('ss_match_defaults', JSON.stringify(homeSettings)); } catch { }
  paintSettings();
}

// ------------------------------------------------------------------ helpers
const ADJ = ['Frosty', 'Snowy', 'Icy', 'Chilly', 'Polar', 'Arctic', 'Glacier', 'Frozen', 'Misty', 'Sparkly', 'Cozy', 'Brave'];
const ANI = ['Fox', 'Otter', 'Penguin', 'Yeti', 'Wolf', 'Owl', 'Seal', 'Hare', 'Bear', 'Lynx', 'Walrus', 'Husky'];
const randomName = () => ADJ[(Math.random() * ADJ.length) | 0] + ANI[(Math.random() * ANI.length) | 0];
// One player name for the whole app: chosen once, kept for this browser tab's session, shown on every screen that needs it.
// (Per tab, so two tabs on one computer can play against each other with different names.)
const NAME_OK = /^[\p{L}\p{N}_ \-.]+$/u;
const cleanName = (v) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, 16);
let playerName = '';
try { const saved = cleanName(sessionStorage.getItem('ss_name')); if (saved && NAME_OK.test(saved)) playerName = saved; } catch { /* storage may be unavailable */ }
if (!playerName) playerName = randomName();
function savePlayerName(name) {
  playerName = name;
  try { sessionStorage.setItem('ss_name', name); } catch { /* the name still works for this visit */ }
  for (const id of ['#in-create-name', '#in-join-name']) $(id).value = name;
}
// Room codes: ICE1234. The join screen shows a fixed ICE and the joiner types only the 4 digits.
const normCode = (v) => {
  const raw = String(v ?? '').trim().toUpperCase(), m = /^(?:ICE)?(\d{4})$/.exec(raw.replace(/[^A-Z0-9]/g, ''));
  return m ? 'ICE' + m[1] : raw;
};
const FRIENDLY = {
  'That tag is already taken': 'Someone in this room already wears that tag. Tap the pencil and pick a new one.',
  'No room with that code': 'No room answers to that code. Double-check the 4 digits (ICE1234).',
  'Match already underway': 'That match is already underway. Ask the host to open a fresh one.',
};
const mmss = (t) => { t = Math.max(0, Math.ceil(t)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let toastT = 0;
function toast(msg) { const t = $('#toast'); t.innerHTML = `<span>${esc(msg)}</span>`; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2400); }

function show(id) {
  if (id !== S.screen && gamePanel) setGamePanel(null);
  S.screen = id;
  if (id === 'game') keepAwake();
  else { camera.recenter(); if (wake) { wake.release().catch(() => {}); wake = null; } }
  $$('.screen').forEach((s) => s.classList.toggle('on', s.id === id));
  document.body.classList.toggle('ingame', id === 'game');
  if (id !== 'game') { openingShot = null; expectOpening = false; goPending = false; document.body.classList.remove('cd'); sfx.music(id === 's-final' ? 'off' : 'menu'); sfx.ambient(null); sfx.charge(null); sfx.hold(null); sfx.muffle(false); A.amb = null; A.mode = ''; }
}

// ------------------------------------------------------------------ layout
let scaleK = 1;
function fit() {
  const sw = innerWidth, sh = innerHeight, k = Math.min(sw / 1536, sh / 864);
  stage.style.setProperty('--ex', Math.max(0, (sw / k - 1536) / 2) + 'px'); stage.style.setProperty('--ey', Math.max(0, (sh / k - 864) / 2) + 'px');   // controls sit in the real screen corners
  stage.style.setProperty('--scale', k);
  scaleK = k; stage.style.transform = `translate(${(sw - 1536 * k) / 2}px,${(sh - 864 * k) / 2}px) scale(${k})`;
  setStageScale(k);
  R.setScale(Math.max(0.5, Math.min(1.5, k * (window.devicePixelRatio || 1))));
}
addEventListener('resize', fit); fit();

// ------------------------------------------------------------------ network
function send(o) { if (S.ws && S.ws.readyState === 1) S.ws.send(JSON.stringify(o)); }
let soloStartTimer = null, reconnectTimer = null;
const sendSolo = () => send({ t: 'solo', frisbeeCount: homeSettings.frisbeeCount, buildMinutes: homeSettings.buildMinutes });
function finishSoloStart(message = '') {
  clearTimeout(soloStartTimer); soloStartTimer = null;
  $('#btn-solo').disabled = $('#btn-multi').disabled = false;
  $('#solo-status').textContent = message;
}
function connect() {
  const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  S.ws = ws;
  ws.onopen = () => {
    if (S.ws !== ws) return;
    $('#conn').style.display = 'none'; $('#away').style.display = 'none'; S.reconnect = 0;
    const sess = JSON.parse(sessionStorage.getItem('ss_sess') || 'null');
    if (sess && (S.you || !S.started)) {
      S.resuming = sess.soloId ? 'solo' : 'multi';
      send(sess.soloId ? { t: 'resumeSolo', id: sess.soloId } : { t: 'join', name: sess.name, code: sess.code });
    } else if (soloStartTimer !== null) sendSolo();
    S.started = true;
  };
  ws.onmessage = (e) => { if (S.ws !== ws) return; let m; try { m = JSON.parse(e.data); } catch { return; } onMsg(m); };
  ws.onclose = () => {
    if (S.ws !== ws) return;
    if (soloStartTimer !== null) finishSoloStart('Can’t reach the arena. Give it another shot.');
    if (S.screen === 'game') $('#away').style.display = 'block'; else $('#conn').style.display = 'block';
    reconnectTimer = setTimeout(connect, Math.min(3000, 500 + 500 * (S.reconnect++)));
  };
}

function onMsg(m) {
  switch (m.t) {
    case 'created': S.pendingName = m.name; S.pendingCode = normCode(m.code); $('#created-name').value = m.name; $('#created-code').value = S.pendingCode; show('s-created'); break;
    case 'joined':
      finishSoloStart();
      S.you = m.you; S.code = m.code ?? null; S.admin = m.admin; S.team = m.team; S.solo = !!m.soloId;
      S.resuming = false; S.resumeTries = 0; S.ph = m.phase === 'lobby' ? 'lobby' : '';
      openingShot = null; expectOpening = m.phase === 'countdown';
      R.reactions.clear();
      S.matchBuildTime = null; S.buildTime = null; S.matchBuildMinutes = null; S.buildMinutes = null;     // set again by the next settings / intro message (practice: instant, no clock)
      setPractice(m.practice || null);
      if (m.practice) { S.intro = null; S.snaps = []; resetPred(); S.lastEv = -1; S.flyDur = {}; }
      else sessionStorage.setItem('ss_sess', JSON.stringify(m.soloId ? { soloId: m.soloId } : { name: m.you, code: m.code }));
      break;
    case 'lobby': S.lobby = m; S.frisbeeCount = m.frisbeeCount; S.buildTime = m.buildTime; S.buildMinutes = m.buildMinutes; S.ph = 'lobby'; { const me = m.players.find((p) => p.name === S.you); if (me) { S.team = me.team; S.admin = me.admin; } }
      if (S.screen !== 's-lobby') { lobbyKey = ''; show('s-lobby'); } renderLobby(); break;
    case 'error': onError(m); break;
    case 'kicked': goHome(); toast('The host removed you from the room. Jump back in with the same tag.'); break;
    case 'settings': S.frisbeeCount = m.frisbeeCount; S.matchFrisbees = m.matchFrisbees; S.buildTime = m.buildTime; S.matchBuildTime = m.matchBuildTime; S.buildMinutes = m.buildMinutes; S.matchBuildMinutes = m.matchBuildMinutes; if (gamePanel === settings) paintSettings(); break;
    case 'intro':
      S.intro = m; S.matchFrisbees = m.matchFrisbees; S.matchBuildTime = m.matchBuildTime; S.matchBuildMinutes = m.matchBuildMinutes; S.ph = 'intro'; S.snaps = []; resetPred(); S.lastEv = -1; S.flyDur = {};
      renderIntro(); show('s-intro'); expectOpening = true; sfx.click(); break;
    case 's': onSnap(m); break;
    case 'ending': onEnding(m); break;
    case 'roundEnd': S.ph = 'roundEnd'; renderRoundEnd(m); show('s-roundend'); break;
    case 'final': {
      S.final = m; S.ph = 'final';
      const result = renderFinal(); show('s-final');
      const stillFinal = () => S.screen === 's-final' && S.final === m;
      const delay = result.scored && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 850 : 0;
      setTimeout(() => { if (stillFinal() && result.scored) (result.winner === S.team ? sfx.win : sfx.lose)(); }, delay);
      setTimeout(() => { if (stillFinal()) sfx.music('menu'); }, delay + 6500);
      break;
    }
    case 'practiceEnd': S.ph = 'final'; practiceEnd(m); break;
    case 'left': goHome(); toast('The match started without you'); break;
  }
}

function onError(m) {
  if (m.field === 'solo') return finishSoloStart(m.msg);
  if (S.resuming) {
    const solo = S.resuming === 'solo';
    // Right after a dropped connection the server may still hold the old socket for a second or two: try again before giving up.
    if (!solo && m.msg === 'That tag is already taken' && S.resumeTries < 6) {
      S.resumeTries++;
      const sess = JSON.parse(sessionStorage.getItem('ss_sess') || 'null');
      if (sess) { setTimeout(() => { if (S.resuming) send({ t: 'join', name: sess.name, code: sess.code }); }, 1200); return; }
    }
    S.resuming = false; S.resumeTries = 0;
    goHome(); toast(solo ? m.msg : `Couldn’t get back into your room: ${FRIENDLY[m.msg] ?? m.msg}`);
    return;
  }
  m = { ...m, msg: FRIENDLY[m.msg] ?? m.msg };
  if ((m.field === 'frisbeeCount' || m.field === 'teamLimits' || m.field === 'buildMinutes') && gamePanel === settings) {
    const status = $('#match-settings-error'); status.textContent = m.msg; status.hidden = false;
  } else if (m.field === 'name') { if (S.screen === 's-join') { $('#err-join-name').textContent = m.msg; $('#in-join-name').parentElement.classList.add('err'); } else $('#err-create').textContent = m.msg; }
  else if (m.field === 'code') { $('#err-join-code').textContent = m.msg; $('#in-join-code').parentElement.classList.add('err'); }
  else if (S.screen === 's-lobby') { const e = $('#lobby-err'); e.textContent = m.msg; clearTimeout(e._t); e._t = setTimeout(() => (e.textContent = ''), 3000); }
  else toast(m.msg);
}

// ------------------------------------------------------------------ snapshots
function onSnap(m) {
  const now = performance.now();
  if (!S.you || S.ph === 'final' || S.ph === 'lobby') return;       // not in a game any more (e.g. just pressed Leave): ignore late snapshots
  const prevAt = S.snaps.length ? S.snaps[S.snaps.length - 1].at : now - 33;
  m.at = now;
  const mine = m.p.find((p) => p.n === S.you);
  if (mine && mine.tm !== S.team) S.team = mine.tm;     // team and role text always come from the server's own list
  S.snaps.push(m); if (S.snaps.length > 6) S.snaps.shift();
  syncMe(m, Math.max(0.01, Math.min(0.2, (now - prevAt) / 1000)));
  if (S.lastEv < 0) S.lastEv = (m.ev.length ? m.ev[m.ev.length - 1].id : 0);
  if (m.ph !== S.ph) onPhase(m.ph, m);
  if (openingShot?.start.rn === m.rn && !openingShot.plan) openingShot.plan = openingPlan(m);
  S.ph = m.ph;
  if (m.ph === 'roundEnd' && S.screen === 's-roundend') updateRecapClock(m.pt);
  for (const e of m.ev) if (e.id > S.lastEv) { S.lastEv = e.id; onEvent(e, m); }
}

// my own player: predicted on this phone, corrected by the server
const stickyRain = (wx) => wx?.st === 'active' && wx.type === 'rain';
function envOf(m, me) { return { striker: m.roles[S.team] === 'striker', carry: me.c > 0, puddles: m.pd, rain: stickyRain(m.wx) }; }
function syncMe(m, dtSnap) {
  const me = m.p.find((p) => p.n === S.you); if (!me) return;
  if (m.ph !== 'playing') { followServer(me, true); return; }
  if (me.fz > 0) { followServer(me, false); return; }                // frozen: the server decides
  reconcile(me, m.q, m.qa, envOf(m, me), performance.now() / 1000, dtSnap);
}

let openingShot = null, expectOpening = false, goPending = false;
const TOWER_STACK = [7, 6, 5, 4, 3, 2, 1];
const TOWER_COUNT_TIME = C.COUNTDOWN - (C.OPENING_SCATTER + C.OPENING_SETTLE);
function openingPlan(m) {
  if (m.op?.length === TOWER_STACK.length) return m.op;
  // Older running servers do not announce a plan: their first scatter snapshot carries the destinations.
  if (m.tw.s.length === 0 && m.st.length === TOWER_STACK.length) return m.st.map(({ n, x, y }) => ({ n, x, y }));
  return null;
}
function beginOpening(m) {
  openingShot = { start: m, plan: openingPlan(m), elapsed: 0, lastFrame: null, playedScatter: false };
  expectOpening = false;
  R.hit = null; R.shake = 0; R.parts.length = 0; R.pops.length = 0; R.reactions.clear();
  show('game'); document.body.classList.add('cd');
  $('#endtext').classList.remove('show'); $('#hint').classList.remove('show'); $('#banner').replaceChildren();
  S.cdLast = null;
  buildCountdownHud(m);
}
function onPhase(ph, m) {
  if (ph === 'countdown') { goPending = false; beginOpening(m); return; }
  if (ph === 'playing') {
    if (expectOpening && !openingShot) beginOpening(m); // even if the first received snapshot is already playing
    expectOpening = false;
    show('game'); goPending = true; S.wxLast = ''; if (S.practice) coachStart(); resetPred(); syncMe(m, 0.033); lastIn = null; return;
  }
  if (ph === 'ending') { openingShot = null; show('game'); goPending = false; document.body.classList.remove('cd'); }
}

function myRole(m) { return m && S.team ? m.roles[S.team] : null; }

function onEvent(e, m) {
  if (e.k === 'collapse' && e.v === 2) return; // the opening shot cues its own sound on the rendered takeoff frame
  R.reactToEvent(e, m);
  if (m.ph === 'playing' || m.ph === 'ending') {
    if (e.k === 'freeze') sfx.gesture('flinch', e);
    else if (e.k === 'place' || e.k === 'thaw' || e.k === 'unfreeze') sfx.gesture('hop', e);
    else if (e.k === 'collapse' && e.v !== 2) sfx.gesture(e.by === S.you ? 'hop' : 'slump', e);
  }
  if (S.practice) practiceEvent(e, m);
  switch (e.k) {
    case 'kick': sfx.kick(e); break;
    case 'nudge': sfx.kick(e); R.burst(e.x, e.y, 6, ['#fff', '#bff4ff']); break;
    case 'freeze':
      R.burst(e.x, e.y, 18); sfx.freeze(e);
      if (e.name === S.you) R.confirmHit(e.x, e.y);
      if (myRole(m) === 'defender') setTimeout(sfx.coin, 250);
      break;
    case 'unfreeze': R.burst(e.x, e.y, 8, ['#fff', '#9fe8ff']); sfx.unfreeze(e); break;
    case 'thaw': R.burst(e.x, e.y, 16, ['#fff', '#9fe8ff', '#29b6f6']); sfx.thaw(e); break;
    case 'pickup': sfx.pickup(e.v, e); break;
    case 'drop': sfx.drop(e); R.dust(e.x, e.y); break;
    case 'place': sfx.place(e.v, e); R.dust(0, 0.3); break;
    case 'takeoff': sfx.takeoff(e); break;
    case 'block': R.burst(e.x, e.y - 0.5, 6, ['#fff', '#bff4ff']); sfx.block(e); break;
    case 'collapse':
      sfx.collapse(false); R.dust(0, 0); R.dust(0.5, 0); R.doShake(1); R.burst(0, 0, 24, ['#d8d2c4', '#a39b8c', '#fff']);
      if (e.v === 1 && myRole(m) === 'defender') { R.addPop('TOWER DOWN!', 0, 0); sfx.coin(); }
      break;
  }
}

function onEnding(m) {
  const t = $('#endtext');
  t.className = '';
  t.textContent = m.reason === 'built' ? 'TOWER BUILT!' : m.reason === 'freeze' ? 'TOTAL FREEZE!' : "TIME'S UP!";
  if (m.reason === 'freeze') t.classList.add('freeze');
  void t.offsetWidth; t.classList.add('show');
  sfx.ending(m.reason);
}

// ------------------------------------------------------------------ interpolated view for the renderer
function advanceOpening(ms, ph) {
  const shot = openingShot;
  if (!shot) return null;
  // Don't skip the wide shot after a slow frame or while waiting for a legacy scatter packet.
  if (shot.lastFrame !== null) shot.elapsed += Math.min(0.1, Math.max(0, (ms - shot.lastFrame) / 1000));
  shot.lastFrame = ms;
  if (!shot.plan) shot.elapsed = Math.min(shot.elapsed, TOWER_COUNT_TIME);
  if (shot.elapsed >= C.COUNTDOWN && ph === 'playing') { openingShot = null; return null; }
  const remaining = Math.max(0, C.COUNTDOWN - shot.elapsed);
  const stage = !shot.plan || shot.elapsed < TOWER_COUNT_TIME ? 'tower' : remaining > C.OPENING_SETTLE ? 'scatter' : 'landed';
  return { start: shot.start, plan: shot.plan, stage, remaining };
}
function view(ms) {
  const sn = S.snaps; if (!sn.length) return { ready: false };
  const rt = performance.now() - 70;
  let a = sn[0], b = sn[0];
  for (let i = 0; i < sn.length; i++) { if (sn[i].at <= rt) { a = sn[i]; b = sn[Math.min(i + 1, sn.length - 1)]; } }
  const last = sn[sn.length - 1];
  const opening = advanceOpening(ms, last.ph);
  if (opening) a = b = opening.start;
  const t = a === b ? 1 : Math.max(0, Math.min(1, (rt - a.at) / (b.at - a.at)));
  const cur = b;
  const pa = new Map(a.p.map((p) => [p.n, p]));
  const lerp = (u, v, k) => u + (v - u) * k;
  const lerpAng = (u, v, k) => { let d = v - u; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return u + d * k; };
  const players = cur.p.map((p) => {
    const q = pa.get(p.n) || p;
    return { n: p.n, tm: p.tm, x: lerp(q.x, p.x, t), y: lerp(q.y, p.y, t), f: lerpAng(q.f, p.f, t), c: p.c, fz: p.fz, shl: p.sh, pr: p.pr, j: p.j, ch: p.ch, a: p.a, mv: p.mv, ka: p.ka, on: p.on, kh: p.kh,
      wet: lerp(q.wet ?? 0, p.wet ?? 0, t), mud: lerp(q.mud ?? 0, p.mud ?? 0, t) };
  });
  const frisbees = cur.fr.map((f, i) => { const q = a.fr[i] || f; return { x: lerp(q.x, f.x, t), y: lerp(q.y, f.y, t), vx: f.vx, vy: f.vy, sk: f.sk, h: f.h }; });
  const ph = opening ? 'countdown' : last.ph;
  const field = cur.ph === last.ph ? cur : last;
  const stones = opening ? (opening.stage === 'tower' ? [] : opening.plan.map((s) => ({
    ...s, fl: Math.max(0, opening.remaining - C.OPENING_SETTLE), dur: C.OPENING_SCATTER,
  }))) : field.st.map((s) => {
    if (s.fl > 0 && !S.flyDur[s.n]) S.flyDur[s.n] = Math.max(0.6, s.fl);
    const from = a.ph === field.ph && a.st.find((q) => q.n === s.n && q.fl > 0 && q.x === s.x && q.y === s.y);
    const fl = from ? lerp(from.fl, s.fl, t) : s.fl;
    if (fl <= 0) delete S.flyDur[s.n];
    return { n: s.n, x: s.x, y: s.y, fl, dur: S.flyDur[s.n] || 0.7 };
  });
  const me = players.find((p) => p.n === S.you) || null;
  if (me) me.fz = last.p.find((p) => p.n === me.n)?.fz ?? me.fz; // personal hit notice follows the latest server state
  if (me && ph === 'playing' && P.ok && me.fz <= 0) { // predicted: stops the moment you let go
    me.x = P.x; me.y = P.y; me.f = L.kick ? L.aim : P.face; me.mv = P.mv ? 1 : 0; me.kh = L.kick ? 1 : 0; me.ch = L.charge;
    me.wet = P.wet; me.mud = P.mud;
  }
  else if (me && last.ph !== 'playing') { P.x = me.x; P.y = me.y; }
  const kick = me && ph === 'playing' && !me.fz ? kickTarget(me, frisbees) : { disc: null, inReach: false };
  const tower = opening ? { s: opening.stage === 'tower' ? TOWER_STACK : [] } : last.tw;
  const world = opening ? opening.start : last;
  const V = { ready: true, local: { kick: L.kick && L.t >= C.TAP_T, pressed: L.kick, aim: L.aim, charge: L.charge, t: L.t }, ph, time: world.time, pt: opening?.remaining ?? last.pt, opening: opening?.stage, tower, wx: world.wx, puddles: world.pd, rain: stickyRain(world.wx), roles: world.roles, sc: last.sc, why: last.why, players, frisbees, stones, me, kick, practice: S.practice };
  if (L.kick && L.t >= C.TAP_T && kick.inReach) {      // a tap is a short kick: the long-kick preview only appears once you are holding
    const bodies = players.filter((p) => p.on && V.roles[p.tm] === 'striker')
      .map((p) => ({ x: p.x, y: p.y, blocked: p.fz > 0 || p.shl > 0 }));
    V.shot = assistedKick(kick.disc, L.aim, kickSpeed(L.charge), bodies, V.puddles);
  }
  V.guide = roundGuide(V);
  return V;
}

// ------------------------------------------------------------------ HUD (DOM overlay on the game)
let hudLast = {};
function setText(id, v) { if (hudLast[id] !== v) { hudLast[id] = v; $(id).textContent = v; } }
function buildCountdownHud(m) {
  setText('#opening-round', S.practice ? 'Training' : `Round ${m.rn} of ${C.ROUNDS}`);
  for (const colour of ['red', 'blue']) {                        // colour = role: red = Strikers, blue = Defenders
    const team = teamOfColour(m.roles, colour);
    const count = m.p.filter((p) => p.tm === team && p.on).length;
    setText(`#opening-${colour}`, `${colour === 'red' ? 'Strikers' : 'Defenders'} · ${teamLabel(team)} · ${count}${team === S.team ? ' · You' : ''}`);
  }
}
function updateHud(V) {
  const readout = $('#readout'), guide = V.guide;
  readout.hidden = !guide;
  if (guide) {
    readout.dataset.kind = guide.role;
    setText('#readout-kind', { striker: 'STRIKER', defender: 'DEFENDER', hit: '✦' }[guide.role]);
    setText('#readout-message', guide.text);
  } else delete readout.dataset.kind;
  if (!V.ready) return;
  const critical = V.ph === 'playing' && V.time <= 10;
  setText('#clock-time', S.practice ? 'PRACTICE' : mmss(V.time));
  $('#clock').classList.toggle('red', critical); $('#clock').classList.toggle('pulse', critical);
  const clockImg = $('#clock img'); if (clockImg) clockImg.style.filter = critical ? 'hue-rotate(-20deg) saturate(2)' : '';
  if (V.opening) {
    const n = V.opening === 'tower' ? Math.max(0, Math.ceil(V.pt - C.OPENING_SCATTER - C.OPENING_SETTLE - 1e-6)) : 0;
    $('#cd-num').hidden = !n;
    if (n && n !== S.cdLast) { S.cdLast = n; setText('#cd-num', String(n)); sfx.tick(n); }
    setText('#cd-text', { tower: n ? 'THE SEVEN-STONE TOWER' : 'GET READY', scatter: 'STONES INCOMING!', landed: 'ALL SEVEN HAVE LANDED' }[V.opening]);
  }
  // weather banners
  const wx = V.wx, key = wx ? `${wx.st}:${wx.type}:${Math.ceil(wx.left)}` : '';
  if (key !== S.wxLast) {
    if (wx && wx.st === 'warn' && !String(S.wxLast).startsWith('warn')) sfx.warn();
    S.wxLast = key; const b = $('#banner'); b.innerHTML = '';
    if (wx && V.ph !== 'countdown') {
      const name = wx.type === 'wind' ? 'CROSS WIND' : 'STICKY RAIN', ico = wx.type === 'wind' ? 'wind' : 'rain';
      if (wx.st === 'warn') b.innerHTML = `<div class="bn-warn"><img src="/assets/icons/${ico}.png" style="position:absolute;left:54px;top:8px;width:56px;height:46px;object-fit:contain;z-index:2" alt=""><div class="w1">WARNING!</div><div class="w2">${name} INCOMING · <b>${Math.ceil(wx.left)}</b></div></div>`;
      else if (wx.st === 'active') {
        const rot = wx.type === 'wind' ? Math.atan2(Math.sin(wx.ang) * 0.6, Math.cos(wx.ang)) * 180 / Math.PI : 0;
        b.innerHTML = `<div class="bn-active ${wx.type}"><img class="ic" src="/assets/icons/${ico}.png" alt="">${name} <b>${Math.ceil(wx.left)}s</b>${wx.type === 'wind' ? `<i class="arrow" style="transform:rotate(${rot}deg)"></i>` : '<small>Ground is sticky · slowed</small>'}</div>`;
      } else if (wx.st === 'cleared') b.innerHTML = `<div class="bn-clear"><span class="s">⛅</span>WEATHER CLEARED</div>`;
    }
  }
  // role badge: team colour + role + what to do, always on screen
  const me = V.me, role = me ? V.roles[me.tm] : null, badge = $('#role-badge');
  badge.hidden = !(me && role);
  document.body.dataset.role = role || '';
  if (me && role) {
    badge.dataset.team = roleColour(role); badge.dataset.role = role;
    const chip = `/assets/icons/chip_${roleColour(role)}.png`;
    if (badge.dataset.chip !== chip) { badge.dataset.chip = chip; $('#rb-chip').src = chip; }
    setText('#rb-team', teamLabel(me.tm).toUpperCase());
    setText('#rb-role', role === 'striker' ? 'STRIKER' : 'DEFENDER');
    setText('#rb-job', role === 'striker' ? 'Raise the tower' : 'Freeze the Strikers');
    const icon = role === 'striker' ? '/assets/stones/s7.png' : '/assets/props/frisbee-gold.png';
    if (badge.dataset.icon !== icon) { badge.dataset.icon = icon; $('#rb-icon').src = icon; }
  }
  // action button label
  const ab = $('#btn-action'), kb = $('#btn-kick'), lab = $('#act-label');
  ab.classList.toggle('off', me && me.fz > 0);
  let txt = '';
  const timedPlace = (S.matchBuildTime ?? 0) > 0;      // placing is a timed hold only when the host chose a building time
  if (role === 'striker' && me && me.fz <= 0 && V.ph === 'playing') {
    txt = ['', 'GRAB', 'DROP', 'TAP: STACK', 'TAP: PULL OFF', 'TAP: THAW'][me.j] || '';
    if (me.al) txt = `TAP: ${me.al === 1 ? 'GRAB' : 'DROP'}\nHOLD: THAW`;          // a frozen friend and a stone are both in reach
    else if (!txt && !me.c && hyp(me.x, me.y) <= C.RING_R + C.PLACE_SLACK && V.tower.s.length > 0 && !V.tower.wb) txt = 'TOWER LOOKS GOOD';     // why TAKE OFF is not offered
    else if (!txt && Input.held) txt = 'NOTHING IN REACH';
  }
  // Place / take off / thaw are timed jobs. A quick tap starts them and the game keeps "holding" until they finish.
  const now = performance.now();
  const holdJob = role === 'striker' && me && ((me.j === 3 && timedPlace) || me.j === 4 || me.j === 5) && !me.al && V.ph === 'playing';
  if (Input.held && !S.heldWas) { S.actT = now; if (Input.latch) { endLatch(); S.skipRelease = true; } }     // a new press cancels an auto-hold
  if (!Input.held && S.heldWas) {
    if (!S.skipRelease && holdJob && me.fz <= 0 && me.pr < 0.05 && now - S.actT < 450) startLatch(now);
    S.skipRelease = false;
  }
  S.heldWas = Input.held;
  if (Input.latch) {
    if (me && me.pr > 0) S.latchSeen = true;
    if (!me || me.fz > 0 || V.ph !== 'playing' || now - S.latchT > 4000 || (S.latchSeen ? me.pr === 0 : now - S.latchT > 800)) endLatch();
  }
  if (Input.latch && holdJob) txt = 'WORKING… (tap again to stop)';
  if (S.lblLast !== txt) { S.lblLast = txt; lab.textContent = txt; lab.classList.toggle('show', !!txt); }
  const pr = me ? me.pr : 0, ringOn = pr > 0 && V.ph === 'playing';
  if (S.prLast !== pr || S.proLast !== ringOn) {
    S.prLast = pr; S.proLast = ringOn;
    ab.style.setProperty('--pr', pr); ab.style.setProperty('--pro', ringOn ? 1 : 0);
  }
  ab.classList.toggle('hot', !!(me && me.j > 0 && me.pr === 0 && V.ph === 'playing'));
  // One KICK button. A short disc in reach (the NUDGE reach is a little longer than the long-kick reach) can be kicked at once.
  const shortReach = role === 'defender' && V.ph === 'playing' && me && me.fz <= 0 &&
    V.frisbees.some((f) => hyp(f.x - me.x, f.y - me.y) < C.NUDGE_REACH && hyp(f.vx, f.vy) < C.KICKABLE_SPEED);
  kb.classList.toggle('off', me && me.fz > 0);
  const canKick = V.kick.inReach;
  const heldLong = role === 'defender' && L.kick && L.t >= C.TAP_T;
  let kt = '';
  if (role === 'defender') {
    if (V.ph === 'playing' && me && me.fz <= 0) {
      if (Input.kick) kt = !shortReach && !canKick ? 'NOTHING TO KICK · GET CLOSER' : heldLong ? 'AIM · RELEASE TO FIRE' : 'RELEASE: QUICK NUDGE\nKEEP HOLDING: LONG SHOT';
      else if (shortReach || canKick) kt = isTouch ? 'TAP: NUDGE\nHOLD: LONG SHOT' : 'TAP K: NUDGE\nHOLD K: LONG SHOT';
    }
  } else if (canKick) kt = 'SWAT IT AWAY';
  if (S.kblLast !== kt) { S.kblLast = kt; const kl = $('#kick-label'); kl.textContent = kt; kl.classList.toggle('show', !!kt); }
  kb.classList.toggle('hot', (shortReach || canKick) && !Input.kick);
  // ring on the button: fills while a long kick charges, so a hold looks different from a tap
  const kr = heldLong ? L.charge : 0;
  if (S.krLast !== kr) { S.krLast = kr; kb.style.setProperty('--pr', kr); kb.style.setProperty('--pro', heldLong ? 1 : 0); }
  S.canKick = canKick;
}
function startLatch(now) { Input.latch = true; S.latchT = now; S.latchSeen = false; Input.refresh?.(); }
function endLatch() { if (!Input.latch) return; Input.latch = false; Input.refresh?.(); }

// ------------------------------------------------------------------ sound that reacts to the game (music mood, steps, charge tone, danger beeps ...)
const A = { mode: '', amb: null, stride: 0.85, footPos: null, sec: -1, dang: 0 };
function audioTick(V, dt) {
  if (!V.ready || !V.me) return;
  const me = V.me, role = V.roles[me.tm], playing = V.ph === 'playing', now = performance.now() / 1000;
  sfx.listener(me.x, me.y);
  let mode = playing ? 'play' : V.ph === 'ending' ? 'off' : 'menu';
  if (playing && ((!S.practice && V.time <= 30) || (V.wx && V.wx.st === 'active') || (V.tower && V.tower.ct > 0))) mode = 'tense';   // last 30 s, weather, tower about to stand
  if (mode !== A.mode) { A.mode = mode; sfx.music(mode); }
  sfx.muffle(playing && me.fz > 0);                                   // frozen: the world sounds like it is under ice
  const amb = playing ? (V.wx && V.wx.st === 'active' ? V.wx.type : 'breeze') : null;   // weather replaces the quiet breeze
  if (amb !== A.amb) { A.amb = amb; sfx.ambient(amb); }
  if (playing && me.mv && me.fz <= 0) {
    const d = A.footPos ? hyp(me.x - A.footPos.x, me.y - A.footPos.y) : 0;
    A.footPos = { x: me.x, y: me.y };
    // Count distance, not held input, so a slower player steps less and pushing into a wall stays quiet.
    if (d <= Math.max(0.24, C.SPEED * dt * 2)) A.stride -= d;
    if (A.stride <= 0) { A.stride += 1.75; sfx.step(!!me.c); }
  } else { A.footPos = null; A.stride = 0.85; }
  sfx.hold(playing && me.pr > 0 ? me.pr : null);
  sfx.charge(playing && Input.kick && L.kick && L.t >= C.TAP_T && S.canKick ? L.charge : null);
  if (playing && role === 'striker' && me.fz <= 0 && me.shl <= 0 && now - A.dang > 0.8) {      // a fast frisbee is about to pass close to me
    for (const f of V.frisbees) {
      const sp = hyp(f.vx, f.vy); if (sp < C.FAST || f.h) continue;
      const rx = me.x - f.x, ry = me.y - f.y, t = (rx * f.vx + ry * f.vy) / (sp * sp);
      if (t > 0 && t < 0.9 && hyp(rx - f.vx * t, ry - f.vy * t) < 1.5) { A.dang = now; sfx.danger(); break; }
    }
  }
  if (playing && !S.practice && V.time <= 10) { const n = Math.ceil(V.time); if (n !== A.sec) { A.sec = n; sfx.clock(n); } } else A.sec = -1;
}

// ------------------------------------------------------------------ help + extra buttons
let hintT = 0;
function showHint(html, ms) { const h = $('#hint'); h.innerHTML = html; h.classList.add('show'); clearTimeout(hintT); hintT = setTimeout(() => h.classList.remove('show'), ms); }
const isTouch = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
document.body.classList.toggle('nottouch', !isTouch);
$('#keys').innerHTML = '<b>W A S D</b> run &nbsp;·&nbsp; <b>Space</b> action (Defender: quick nudge) &nbsp;·&nbsp; <b>K</b> kick: tap = nudge, hold = charge (aim with <b>W A S D</b> or <b>← →</b>, release to fire) &nbsp;·&nbsp; <b>V</b> scout (eye on / off)';
function roleHint(m) {
  const role = myRole(m);
  if (role === 'striker') showHint('You are a <b>STRIKER</b> · raise the tower, <b>7 → 1</b> · dodge the double-arrow frisbees', 6000);
  else if (role === 'defender') showHint(`You are a <b>DEFENDER</b> · freeze the Strikers · <b>tap KICK</b> = quick nudge, <b>hold KICK</b> = aim + long shot (${isTouch ? 'stick or drag KICK' : 'WASD or ← →'}) · stay outside the circle`, 6000);
}
const settingsButtons = [$('#tb-settings'), $('#btn-match-settings'), $('#btn-home-settings')];
const settings = $('#settings-box'), controls = $('#controls-box'), leave = $('#leave-box');
const discChoices = $('#match-disc-choices'), discOptions = [];
const buildChoices = $('#build-choices');
const buildName = (min) => `${min} min`;
const teamSetting = $('#team-setting'), teamSteppers = $$('#team-setting button');
let gamePanel = null, settingsTrigger = settingsButtons[0], leaveTrigger = null;
function setGamePanel(panel, focus) {
  gamePanel?.classList.remove('on');
  gamePanel = panel;
  for (const btn of settingsButtons) btn.setAttribute('aria-expanded', String(panel === settings && btn === settingsTrigger));
  const backdrop = document.getElementById(S.screen === 'game' ? 'hud' : S.screen);
  if (backdrop) backdrop.inert = !!panel;
  blockGameInput(!!panel);
  if (panel) camera.cancel();
  panel?.classList.add('on');
  if (panel === settings) paintSettings();
  focus?.focus();
}
const resumeGame = () => setGamePanel(null, settingsTrigger);
const soundBtn = $('#tb-sound');
function paintSound() {
  soundBtn.setAttribute('aria-pressed', String(!isMuted()));
  soundBtn.querySelector('use').setAttribute('href', isMuted() ? '#i-mute' : '#i-sound');
  setText('#tb-sound-state', isMuted() ? 'Off' : 'On');
}
paintSound();
function paintSettings() {
  const home = S.screen === 's-home', lobby = S.screen === 's-lobby';
  const active = S.matchFrisbees ?? S.snaps.at(-1)?.fr.length ?? C.FRISBEES_DEFAULT;
  const next = home ? homeSettings.frisbeeCount : S.frisbeeCount ?? C.FRISBEES_DEFAULT;
  setText('#match-disc-count', home || lobby ? next : active);
  discChoices.hidden = !(home || S.admin) || !!S.practice;
  discOptions.forEach((option, i) => option.setAttribute('aria-pressed', String(i + C.FRISBEES_MIN === next)));
  setText('#match-disc-note', home ? 'Sets the heat for your solo matches and any room you host.' : S.practice
    ? 'Training runs on its own fixed setup.' : lobby
    ? (S.admin ? `Locked in for all three rounds · default ${C.FRISBEES_DEFAULT}` : 'Only the host can tweak this before kickoff.')
    : `Next match: ${next} · ${S.admin ? 'Kicks in on your next match.' : 'Set by the host.'}`);
  // Tower building time: how many minutes the Strikers get to build the tower (the round clock). Same rules as the frisbee count (host sets it; a running match keeps its own value).
  const buildActive = S.matchBuildMinutes ?? C.BUILD_MINUTES_DEFAULT;
  const buildNext = home ? homeSettings.buildMinutes : S.buildMinutes ?? C.BUILD_MINUTES_DEFAULT;
  setText('#build-count', buildName(home || lobby ? buildNext : buildActive));
  buildChoices.hidden = !(home || S.admin) || !!S.practice;
  buildShown = buildNext;
  const bi = Math.max(0, C.BUILD_MINUTES.indexOf(buildNext));
  [...buildPips.children].forEach((pip, i) => pip.classList.toggle('on', i <= bi));
  buildDown.disabled = bi <= 0; buildUp.disabled = bi >= C.BUILD_MINUTES.length - 1;
  setText('#build-note', home ? 'How long the Strikers get to finish the tower. Used in solo matches and rooms you host.' : S.practice
    ? 'Training has no clock.' : lobby
    ? (S.admin ? `Clock per round for the tower build · default ${C.BUILD_MINUTES_DEFAULT}` : 'Only the host can tweak this before kickoff.')
    : `Next match: ${buildName(buildNext)} · ${S.admin ? 'Kicks in on your next match.' : 'Set by the host.'}`);
  paintVolume();
  setText('#tb-leave span', home ? 'Exit game' : 'Leave game');
  const L = home ? homeSettings : lobby ? S.lobby : null;
  teamSetting.hidden = !L;
  settings.classList.toggle('team-settings', !!L);
  if (!L) return;
  setText('#team-min', C.MIN_TEAM); setText('#team-max', L.max);
  setText('#team-limit-note', home ? `Rooms you host · Solo stays ${C.SOLO_TEAM_SIZE} vs ${C.SOLO_TEAM_SIZE}`
    : S.admin ? `Pick ${C.MIN_TEAM_CAPACITY}–${C.MAX_TEAM} seats per team.` : 'The host sets the squad cap.');
  const largest = home ? 0 : Math.max(...['red', 'blue'].map((t) => L.players.filter((p) => p.team === t).length));
  for (const btn of teamSteppers) {
    const max = L.max + Number(btn.dataset.step);
    btn.hidden = !(home || S.admin);
    btn.disabled = !validTeamCapacity(max) || max < largest;
  }
}
for (const btn of teamSteppers) {
  btn.onclick = () => {
    const home = S.screen === 's-home', L = home ? homeSettings : S.lobby;
    if (!home && (S.screen !== 's-lobby' || !S.admin || !L)) return;
    $('#match-settings-error').hidden = true;
    const max = L.max + Number(btn.dataset.step);
    sfx.click();
    if (home) return saveHomeSettings({ max });
    if (S.ws?.readyState !== WebSocket.OPEN) return onError({ field: 'teamLimits', msg: 'Reconnecting… try again in a sec.' });
    send({ t: 'teamLimits', min: C.MIN_TEAM, max });
  };
}
for (let count = C.FRISBEES_MIN; count <= C.FRISBEES_MAX; count++) {
  const option = el('button', '', count);
  option.type = 'button';
  option.onclick = () => {
    $('#match-settings-error').hidden = true;
    sfx.click();
    if (S.screen === 's-home') return saveHomeSettings({ frisbeeCount: count });
    if (S.ws?.readyState !== WebSocket.OPEN) return onError({ field: 'frisbeeCount', msg: 'Reconnecting… try again in a sec.' });
    send({ t: 'frisbeeCount', count });
  };
  discOptions.push(option); discChoices.appendChild(option);
}
// Building time: − / + buttons step through 1 … 5 minutes in half-minute steps; a row of pips shows where the value sits.
const buildPips = $('#build-pips'), buildDown = $('#build-down'), buildUp = $('#build-up');
for (let i = 0; i < C.BUILD_MINUTES.length; i++) buildPips.appendChild(el('i'));
let buildShown = C.BUILD_MINUTES_DEFAULT;
function stepBuild(dir) {
  const i = C.BUILD_MINUTES.indexOf(buildShown), minutes = C.BUILD_MINUTES[Math.max(0, Math.min(C.BUILD_MINUTES.length - 1, i + dir))];
  $('#match-settings-error').hidden = true;
  if (minutes === buildShown) return;
  sfx.click();
  if (S.screen === 's-home') return saveHomeSettings({ buildMinutes: minutes });
  if (S.ws?.readyState !== WebSocket.OPEN) return onError({ field: 'buildMinutes', msg: 'Reconnecting… try again in a sec.' });
  send({ t: 'buildMinutes', minutes });
}
buildDown.onclick = () => stepBuild(-1);
buildUp.onclick = () => stepBuild(1);
// Volume: − / + buttons and a slider, saved in this browser. Sound On/Off (below) mutes without losing the level.
const volRange = $('#vol-range'), volDown = $('#vol-down'), volUp = $('#vol-up');
function paintVolume() {
  const pct = Math.round(getVolume() * 100);
  volRange.value = pct; volRange.setAttribute('aria-valuetext', `${pct} percent`);
  volRange.style.setProperty('--fill', pct + '%');
  setText('#volume-value', pct + '%');
  volDown.disabled = pct <= 0; volUp.disabled = pct >= 100;
  setText('#volume-note', isMuted() ? 'Sound is off. Flip it on below to hear the arena.' : pct === 0 ? 'Volume is at zero. Dead silence.' : 'Slide it or tap − / + to dial it in.');
}
function changeVolume(pct, click) {
  unlock(); setVolume(Math.max(0, Math.min(100, pct)) / 100); paintVolume();
  if (click) sfx.click();
}
volRange.oninput = () => changeVolume(Number(volRange.value), false);
volRange.onchange = () => sfx.click();
volDown.onclick = () => changeVolume(Math.round(getVolume() * 100 / 10) * 10 - 10, true);
volUp.onclick = () => changeVolume(Math.round(getVolume() * 100 / 10) * 10 + 10, true);
for (const btn of settingsButtons) btn.onclick = (e) => {
  unlock(); sfx.click();
  settingsTrigger = e.currentTarget;
  $('#match-settings-error').hidden = true;
  setGamePanel(settings, soundBtn);
};
$('#tb-close').onclick = $('#help-resume').onclick = resumeGame;
settings.onclick = (e) => { if (e.target === settings) resumeGame(e); };
soundBtn.onclick = () => { unlock(); setMuted(!isMuted()); paintSound(); paintVolume(); sfx.click(); };
$('#tb-help').onclick = () => {
  const playing = S.screen === 'game';
  setText('#help-note', playing ? 'The clock keeps ticking while you read.' : 'Learn the controls before you drop in.');
  setText('#help-resume', playing ? 'RESUME' : 'CLOSE');
  setGamePanel(controls, $('#help-back'));
};
$('#help-back').onclick = () => setGamePanel(settings, $('#tb-help'));
const fsBtn = $('#tb-full'), d = document, root = d.documentElement;
const fullscreen = () => d.fullscreenElement || d.webkitFullscreenElement;
function paintFullscreen() {
  const supported = d.fullscreenEnabled || d.webkitFullscreenEnabled;
  fsBtn.disabled = !supported;
  fsBtn.querySelector('use').setAttribute('href', fullscreen() ? '#i-shrink' : '#i-full');
  setText('#tb-full span', !supported ? 'Full screen unavailable' : fullscreen() ? 'Exit full screen' : 'Full screen');
}
d.addEventListener('fullscreenchange', paintFullscreen);
d.addEventListener('webkitfullscreenchange', paintFullscreen);
paintFullscreen();
fsBtn.onclick = async () => {
  try {
    if (fullscreen()) await (d.exitFullscreen || d.webkitExitFullscreen).call(d);
    else await (root.requestFullscreen || root.webkitRequestFullscreen).call(root);
  } catch { toast('Full screen isn’t available here'); }
};
// Touch overlay: on by default for touch screens, off for keyboard players. Either can be changed in Settings.
const touchBtn = $('#tb-touch');
let touchPref = null;
try { touchPref = localStorage.getItem('ss_touch'); } catch { /* storage may be unavailable */ }
const touchOn = () => (touchPref ? touchPref === 'on' : isTouch);
function paintTouch() {
  document.body.classList.toggle('hide-touch', !touchOn());
  touchBtn.setAttribute('aria-pressed', String(touchOn()));
  setText('#tb-touch-state', touchOn() ? 'On' : 'Off');
}
touchBtn.onclick = () => {
  touchPref = touchOn() ? 'off' : 'on';
  try { localStorage.setItem('ss_touch', touchPref); } catch { /* ignore */ }
  sfx.click(); paintTouch();
};
paintTouch();
// Look mode (the eye, top right): the screen only moves while it is on. Dragging the arena or tapping the minimap moves the view;
// tapping the eye again brings the camera back to your player.
const lookBtn = $('#tb-look');
function paintLook(on) {
  lookBtn.classList.toggle('on', on); lookBtn.setAttribute('aria-pressed', String(on));
  lookBtn.title = on ? 'Back to my player (V)' : 'Scout the arena (V)'; lookBtn.setAttribute('aria-label', lookBtn.title);
  $('#look-note').hidden = !on;
  document.body.classList.toggle('looking', on);
}
// A browser can swallow the synthetic click on a tap that comes right after a swipe, and the eye is used exactly then.
// So a finger lifting on the eye counts as the tap; the click that may follow it is ignored. Mouse and keyboard use the click.
let eyeTapAt = -1e9;
const toggleLook = () => { unlock(); sfx.click(); camera.toggle(); };
lookBtn.addEventListener('pointerup', (e) => {
  if (e.pointerType === 'mouse' || e.button !== 0 || !lookBtn.contains(document.elementFromPoint(e.clientX, e.clientY))) return;
  eyeTapAt = performance.now(); toggleLook();
});
lookBtn.addEventListener('click', () => { if (performance.now() - eyeTapAt > 800) toggleLook(); });
const settingsLeave = $('#tb-leave');
function exitGame() {
  clearTimeout(reconnectTimer);
  finishSoloStart();
  send({ t: 'leave' });
  const ws = S.ws; S.ws = null; ws?.close();
  sessionStorage.removeItem('ss_sess');
  sfx.music('off');
  window.close();
  // Browsers may block closing a tab they opened. Leave the game page itself in that case.
  if (!window.closed) location.replace('about:blank');
}
$('#btn-exit').onclick = exitGame;
function confirmLeave(e) {
  if (S.screen === 's-home') return exitGame();
  unlock(); sfx.click();
  leaveTrigger = e.currentTarget;
  const lobby = S.screen === 's-lobby';
  setText('#leave-title', S.practice ? 'Quit training?' : lobby ? 'Leave the lobby?' : 'Leave the match?');
  setText('#leave-box .ms', S.practice || S.solo || lobby
    ? 'You’ll drop back to the main menu.' : 'You’ll drop back to the main menu. Your squad fights on without you.');
  setGamePanel(leave, $('#lv-stay'));
}
for (const btn of [settingsLeave, ...$$('[data-exit]')]) btn.onclick = confirmLeave;
function cancelLeave() {
  if (leaveTrigger === settingsLeave) setGamePanel(settings, settingsLeave);
  else setGamePanel(null, leaveTrigger);
}
$('#lv-stay').onclick = cancelLeave;
$('#lv-go').onclick = () => { sfx.click(); send({ t: 'leave' }); goHome(); };
addEventListener('keydown', (e) => {
  if (!gamePanel) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    if (gamePanel === trainBox) setGamePanel(null, $('#btn-train'));
    else if (gamePanel === controls) setGamePanel(settings, $('#tb-help'));
    else if (gamePanel === leave) cancelLeave();
    else if (gamePanel === kickBox) closeKick();
    else resumeGame();
  } else if (e.key === 'Tab') {
    const buttons = [...gamePanel.querySelectorAll('button')].filter((btn) => !btn.disabled && btn.offsetWidth);
    const active = document.activeElement;
    const first = buttons[0], last = buttons.at(-1);
    if (!buttons.includes(active) || (e.shiftKey ? active === first : active === last)) {
      e.preventDefault(); (e.shiftKey ? last : first).focus();
    }
  }
});
let wake = null;   // keep the phone screen on while playing
async function keepAwake() {
  try {
    if (!navigator.wakeLock || S.screen !== 'game' || wake) return;
    const lock = await navigator.wakeLock.request('screen');
    if (S.screen !== 'game' || wake) return await lock.release();
    wake = lock; lock.addEventListener('release', () => { if (wake === lock) wake = null; });
  } catch { }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) keepAwake(); });


// ------------------------------------------------------------------ practice: one player + helper bots, no clock, a coach tells you what to do
const touchOrKey = (t, k) => (isTouch ? t : k);
const STEPS = {
  striker: [
    { t: () => `Run to stone <b>7</b> (the number is painted on it). ${touchOrKey('Drag the stick at the bottom left.', 'Use <b>W A S D</b>.')}`,
      ok: (V, me) => me.c === 7 || V.tower.s.includes(7) || V.stones.some((s) => s.n === 7 && hyp(s.x - me.x, s.y - me.y) < C.REACH),
      at: (V) => V.stones.find((s) => s.n === 7) },
    { t: () => `<b>Tap ACTION</b> to grab it.${touchOrKey('', ' (<b>Space</b>)')} Tap again, away from the tower, to drop a stone.`,
      ok: (V, me) => me.c === 7 || V.tower.s.includes(7), at: (V) => V.stones.find((s) => s.n === 7) },
    { t: () => 'Haul it into the <b>gold ring</b>, then <b>tap ACTION</b>: the stone snaps onto the tower.',
      ok: (V) => V.tower.s.includes(7), at: () => ({ x: 0, y: 0, lift: 90 }) },
    { t: () => 'Now stone <b>6</b>. The tower climbs <b>7 → 1</b>. Dodge any frisbee with a <b>red glow</b>: one hit and you’re ice. They ricochet off walls, rocks and bushes.',
      ok: (V) => V.tower.s.length >= 2, at: (V) => V.stones.find((s) => s.n === 6) },
    { t: () => 'Your teammate just turned to ice! Stand beside them and <b>hold ACTION</b> (or tap it) to <b>thaw</b> them. Stone nearby too? <b>Tap</b> = stone, <b>hold</b> = thaw.',
      ok: () => S.cf.thawed || S.cf.mateFree, at: (V, me) => V.players.find((p) => p.tm === me.tm && p !== me && p.fz > 0) },
  ],
  defender: [
    { t: () => `Run to a <b>frisbee</b> (the gold disc) until KICK lights up. The Strikers are racing to finish the tower. ${touchOrKey('Drag the stick at the bottom left.', 'Use <b>W A S D</b>.')}`,
      ok: (V, me) => S.cf.kicked || S.cf.nudged || V.frisbees.some((f) => hyp(f.x - me.x, f.y - me.y) < C.KICK_REACH && hyp(f.vx, f.vy) < 2.5),
      at: (V, me) => nearest(V.frisbees, me) },
    { t: () => `Line it up: <b>TAP KICK</b> ${touchOrKey('', '(<b>K</b>) ')}for a quick, safe nudge. Hold the stick to pick the direction. It even frees a disc stuck in a corner.`,
      ok: () => S.cf.kicked || S.cf.nudged, at: (V, me) => nearest(V.frisbees, me) },
    { t: () => `<b>HOLD KICK</b> (longer than a tap) and aim the dotted line <b>just ahead of a running Striker</b>. ${touchOrKey('Drag the KICK button (or use the stick) to aim.', 'Hold <b>K</b>, aim with <b>W A S D</b> or turn smoothly with <b>← →</b>.')}`,
      ok: () => S.cf.kicked || (Input.kick && L.t >= C.TAP_T), at: practiceTarget },
    { t: () => '<b>LET GO</b> to fire. The longer you charge, the harder it hits.',
      ok: () => S.cf.kicked, at: practiceTarget },
    { t: () => '<b>Freeze a moving Striker</b>: aim where they’re going, not where they are. Missed? Chase the frisbee and go again.',
      ok: () => S.cf.froze, at: practiceTarget },
  ],
};
function practiceTarget(V, me) {
  const opponents = V.players.filter((p) => p.tm !== me.tm && p.on && p.fz <= 0);
  const moving = opponents.filter((p) => p.mv);
  return nearest(moving.length ? moving : opponents, me);
}
function nearest(list, me) { let b = null, bd = 1e9; for (const o of list) { const d = hyp(o.x - me.x, o.y - me.y); if (d < bd) { bd = d; b = o; } } return b; }
function setPractice(role) {
  S.practice = role; document.body.classList.toggle('practice', !!role);
  S.cf = { kicked: false, froze: false, nudged: false, thawed: false, mateFree: false }; S.coachDone = false; S.coachI = -1;
  $('#coach').classList.remove('show'); $('#pr-box').classList.remove('on'); R.setTarget(null);
}
function coachStart() { S.cf = { kicked: false, froze: false, nudged: false, thawed: false, mateFree: false }; S.coachDone = false; S.coachI = -1; $('#hint').classList.remove('show'); }
function practiceEvent(e, m) {
  if (e.k === 'kick' && e.name === S.you) S.cf.kicked = true;
  if (e.k === 'nudge' && e.name === S.you) S.cf.nudged = true;
  if (e.k === 'thaw' && e.by === S.you) S.cf.thawed = true;
  if (e.k === 'unfreeze' && e.name !== S.you) S.cf.mateFree = true;
  if (e.k === 'freeze') {
    if (e.name === S.you) showHint('<b>You’re frozen solid!</b> Wait 8 seconds, or let a teammate stand beside you and thaw you.<br>After a thaw you get a <b>5 second shield</b>.', 6000);
    else if (myRole(m) === 'defender') S.cf.froze = true;
  }
  if (e.k === 'unfreeze' && e.name === S.you) showHint('<b>Thawed!</b> That bubble is your shield: frisbees bounce right off it for 5 seconds.', 5000);
}
function coachTick(V) {
  const box = $('#coach');
  if (!V.ready || !V.me || V.ph !== 'playing') { box.classList.remove('show'); R.setTarget(null); return; }
  const role = V.roles[V.me.tm], steps = STEPS[role]; if (!steps) return;
  let i = steps.findIndex((s) => !s.ok(V, V.me));
  if (i < 0) {                                              // everything done: show the finish box once
    box.classList.add('show', 'ok'); box.querySelector('.cs').textContent = 'DONE!'; box.querySelector('.ct').innerHTML = 'You’ve got the basics. Keep training or try the other role.'; R.setTarget(null);
    if (!S.coachDone) { S.coachDone = true; markTrained(); sfx.win(); setTimeout(() => practiceBox('goal'), 900); }
    return;
  }
  box.classList.remove('ok');
  if (S.coachI !== i) { S.coachI = i; if (i > 0) sfx.click(); box.querySelector('.cs').textContent = `STEP ${i + 1} OF ${steps.length}`; box.querySelector('.ct').innerHTML = steps[i].t(); }
  box.classList.add('show');
  const tg = steps[i].at ? steps[i].at(V, V.me) : null; R.setTarget(tg ? { x: tg.x, y: tg.y, lift: tg.lift } : null);
}
function practiceBox(kind, m) {
  const role = S.practice, other = role === 'striker' ? 'defender' : 'striker';
  const T = {
    goal: ['Nice work!', role === 'striker' ? 'You can grab stones and raise the tower. Finish the stack, or try the Defender.' : 'You can aim and fire frisbees. Freeze every Striker for a Total Freeze, or try the Striker.', 'KEEP GOING'],
    built: ['Tower built!', role === 'defender' ? 'The Strikers finished the tower. Go again and aim ahead of them as they haul stones.' : 'All seven stones stacked, 7 down to 1. Flawless!', 'PRACTICE AGAIN'],
    freeze: ['Total Freeze!', role === 'defender' ? 'You froze every Striker. Dead-eye aim!' : 'Your whole team turned to ice. Dodge the red-glow frisbees next time!', 'PRACTICE AGAIN'],
    over: ['Training over', 'Run it back, or switch roles.', 'PRACTICE AGAIN'],
  }[kind];
  $('#pr-title').textContent = T[0]; $('#pr-text').textContent = T[1];
  $('#pr-go').textContent = T[2]; $('#pr-go').dataset.kind = kind;
  $('#pr-other').textContent = other === 'striker' ? 'TRY STRIKER' : 'TRY DEFENDER'; $('#pr-other').dataset.role = other;
  if (gamePanel) setGamePanel(null);
  $('#pr-box').classList.add('on');
}
function practiceEnd(m) { R.setTarget(null); $('#coach').classList.remove('show'); setTimeout(() => practiceBox(m.reason === 'built' ? 'built' : m.reason === 'freeze' ? 'freeze' : 'over', m), 700); }
function startPractice(role) {
  const name = S.you || playerName;
  if (S.you) send({ t: 'leave' });
  S.you = null; S.snaps = []; S.ph = '';
  send({ t: 'practice', role, name });
}
// Training: a short coached lesson for each role. The card says "Start here" until a lesson has been finished.
function markTrained() { try { localStorage.setItem('ss_trained', '1'); } catch { /* ignore */ } document.body.classList.remove('untrained'); }
try { if (!localStorage.getItem('ss_trained')) document.body.classList.add('untrained'); } catch { document.body.classList.add('untrained'); }
const trainBox = $('#train-box');
$('#btn-train').onclick = () => { unlock(); sfx.click(); settingsTrigger = $('#btn-train'); setGamePanel(trainBox, $('#train-striker')); };
$('#train-close').onclick = () => { sfx.click(); setGamePanel(null, $('#btn-train')); };
for (const role of ['striker', 'defender']) $('#train-' + role).onclick = () => { unlock(); sfx.click(); setGamePanel(null); startPractice(role); };
$('#pr-go').onclick = () => { sfx.click(); if ($('#pr-go').dataset.kind === 'goal') $('#pr-box').classList.remove('on'); else startPractice(S.practice); };
$('#pr-other').onclick = () => { sfx.click(); startPractice($('#pr-other').dataset.role); };
$('#pr-home').onclick = () => { sfx.click(); send({ t: 'leave' }); goHome(); };

// ------------------------------------------------------------------ menu screens
// The name box is plain text until you press its pencil. Only then does it get a cursor (and a phone keyboard).
function bindEdit(inputId, errId) {
  const inp = $('#' + inputId), field = inp.parentElement;
  const finish = () => {
    if (inp.readOnly) return;
    inp.readOnly = true; field.classList.remove('editing');
    const next = cleanName(inp.value);
    if (next && !NAME_OK.test(next)) { $(errId).textContent = 'Letters, numbers, spaces, _ - and . only'; inp.value = playerName; return; }
    $(errId).textContent = '';
    savePlayerName(next || playerName);
  };
  inp.parentElement.querySelector('.pencil[data-edit]').addEventListener('click', () => {
    sfx.click(); $(errId).textContent = ''; field.classList.remove('err');
    inp.readOnly = false; field.classList.add('editing'); inp.focus(); inp.select();
  });
  inp.addEventListener('blur', finish);
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') inp.blur(); });
}
bindEdit('in-create-name', '#err-create'); bindEdit('in-join-name', '#err-join-name');
savePlayerName(playerName);
$('#in-join-code').addEventListener('input', (e) => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 4); $('#err-join-code').textContent = ''; $('#in-join-code').parentElement.classList.remove('err'); });
$('#in-join-name').addEventListener('input', () => { $('#err-join-name').textContent = ''; $('#in-join-name').parentElement.classList.remove('err'); });
$('#btn-solo').onclick = () => {
  unlock(); sfx.click();
  $('#btn-solo').disabled = $('#btn-multi').disabled = true;
  $('#solo-status').textContent = 'Starting your match… dropping you in';
  soloStartTimer = setTimeout(() => finishSoloStart('No response from the arena server. Try again.'), 5000);
  if (S.ws?.readyState === WebSocket.OPEN && !S.resuming) sendSolo();
};
$('#btn-multi').onclick = () => { unlock(); sfx.click(); finishSoloStart(); $('#in-create-name').value = playerName; show('s-create'); };
$('#btn-created-back').onclick = () => { sfx.click(); show('s-create'); };
$('#btn-mode-back').onclick = () => { sfx.click(); show('s-home'); };
$('#btn-create').onclick = () => { unlock(); sfx.click(); $('#err-create').textContent = ''; send({ t: 'create', name: $('#in-create-name').value, min: C.MIN_TEAM, ...homeSettings }); };
$('#btn-havecode').onclick = () => { unlock(); sfx.click(); $('#in-join-name').value = playerName; show('s-join'); };
$('#btn-join-back').onclick = () => { sfx.click(); show('s-create'); };
async function copyCode(code, input) {
  let copied = false;
  try { await navigator.clipboard.writeText(code); copied = true; }
  catch {
    // Fall back to selecting the code on non-secure origins, such as a LAN playtest.
    const active = document.activeElement;
    const select = input || el('textarea');
    if (!input) {
      select.value = code; select.readOnly = true;
      select.style.cssText = 'position:absolute;top:0;left:0;opacity:0;pointer-events:none';
      stage.appendChild(select);
    }
    select.select();
    try { copied = document.execCommand('copy'); }
    catch { /* Leave the code visible so it can still be shared manually. */ }
    finally { if (!input) select.remove(); active?.focus(); }
  }
  toast(copied ? 'Code copied!' : 'Couldn’t copy the code. Copy it by hand.');
  if (copied) $('#toast span').style.background = '#1f9a52';
}
$('#btn-copy').onclick = () => copyCode($('#created-code').value, $('#created-code'));
$('#code-chip').onclick = () => copyCode($('#lobby-code').textContent);
$('#btn-join-admin').onclick = () => { unlock(); sfx.click(); send({ t: 'join', name: S.pendingName, code: S.pendingCode }); };
$('#btn-join').onclick = () => {
  unlock(); sfx.click();
  $('#err-join-name').textContent = ''; $('#err-join-code').textContent = '';
  const digits = $('#in-join-code').value.replace(/\D/g, '');
  if (digits.length !== 4) { $('#err-join-code').textContent = digits ? 'The code has 4 digits' : 'Enter the 4 digits of the game code'; $('#in-join-code').parentElement.classList.add('err'); return; }
  send({ t: 'join', name: $('#in-join-name').value, code: 'ICE' + digits });
};
$('#in-join-code').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#btn-join').click(); });
$('#btn-switch').onclick = () => { sfx.click(); send({ t: 'switch' }); };
$('#btn-start').onclick = () => { sfx.click(); send({ t: 'start' }); };
$('#btn-bot').onclick = () => send({ t: 'addBot' });
$('#btn-next').onclick = () => {
  if (S.ws?.readyState !== WebSocket.OPEN) return;
  sfx.click(); send({ t: 'ready' }); setRecapReady(true);
};
$('#btn-again').onclick = () => { sfx.click(); send({ t: 'again' }); };       // solo: PLAY AGAIN starts a new match · multiplayer: BACK TO LOBBY (the room lobby, where the host presses Start)
$('#btn-home').onclick = () => { sfx.click(); send({ t: 'leave' }); goHome(); };
if (params.get('code')) { $('#in-join-code').value = normCode(params.get('code')).replace(/\D/g, '').slice(0, 4); }
function goHome() {
  sessionStorage.removeItem('ss_sess'); S.you = null; S.code = null; S.ph = ''; S.snaps = []; S.team = null; S.admin = false; S.solo = false; S.resuming = false; S.resumeTries = 0;
  S.frisbeeCount = S.matchFrisbees = S.buildTime = S.matchBuildTime = S.buildMinutes = S.matchBuildMinutes = null; setPractice(null); endLatch();
  savePlayerName(playerName);          // the name you chose stays; it is not re-rolled after leaving a room
  show('s-home');
}

// ------------------------------------------------------------------ lobby
let lobbyKey = '';
function renderLobby() {
  const L = S.lobby; if (!L) return;
  // The server repeats the lobby every second. Rebuilding an unchanged lobby would swallow a tap that is in progress.
  const key = JSON.stringify([L, S.you, S.admin, S.screen]);
  if (key === lobbyKey) return;
  lobbyKey = key;
  const shownCode = normCode(L.code);   // always ICE1234, with no hyphen
  $('#lobby-code').textContent = shownCode;
  $('#code-chip').setAttribute('aria-label', `Copy game code ${shownCode}`);
  const mine = L.players.find((p) => p.name === S.you);
  setText('#lobby-kicker', mine ? `Playing as ${S.you} · ${teamLabel(mine.team)}` : 'Team Battle · Frozen Arena');
  for (const t of ['red', 'blue']) {
    const list = L.players.filter((p) => p.team === t);
    $('#cnt-' + t).textContent = `${list.length} / ${L.max}`;
    const slots = list.map((p) => {
      const me = p.name === S.you;
      const tag = [me && 'You', p.admin && 'Host', p.bot && 'Bot'].filter(Boolean).join(' · ');
      const kick = S.admin && !me ? `<button type="button" class="slot-kick" data-kick="${esc(p.name)}" aria-label="Remove ${esc(p.name)} from the room" title="Remove ${esc(p.name)}"><svg aria-hidden="true"><use href="#i-close"/></svg></button>` : '';
      return el('li', `lineup-slot${me ? ' me' : ''}`, `
        <div class="slot-stage">${kick}<img src="/assets/${t}/${p.admin ? 'cheer' : 'idle'}.png" alt="">${p.admin ? '<img class="host-crown" src="/assets/icons/crown.png" alt="">' : ''}</div>
        <div class="slot-name" title="${esc(p.name)}">${esc(p.name)}</div>
        ${tag ? `<small class="slot-tag">${tag}</small>` : ''}`);
    });
    while (slots.length < L.max) {
      const empty = el('li', 'lineup-slot vacant', '<div class="slot-stage"><span>+</span></div><div class="slot-name">Open seat</div>');
      empty.setAttribute('aria-hidden', 'true'); slots.push(empty);
    }
    $('#rows-' + t).replaceChildren(...slots);
  }
  $('#btn-start').hidden = !S.admin;
  $('#lobby-wait').hidden = S.admin;
  setText('#lobby-min', `Both squads need ${L.min}+ player${L.min === 1 ? '' : 's'} to start`);
  if (gamePanel === settings) paintSettings();
}

// Host moderation: the × next to a player asks "Remove NAME?" first, so a stray touch never removes someone.
const kickBox = $('#kick-box');
let kickName = '', kickTrigger = null;
function closeKick() { kickName = ''; setGamePanel(null, kickTrigger?.isConnected ? kickTrigger : null); }
for (const list of ['#rows-red', '#rows-blue']) $(list).addEventListener('click', (e) => {
  const btn = e.target.closest('[data-kick]'); if (!btn || !S.admin || gamePanel) return;
  unlock(); sfx.click();
  kickName = btn.dataset.kick; kickTrigger = btn;
  setText('#kick-title', 'Remove player?');
  setText('#kick-text', kickName);
  setGamePanel(kickBox, $('#kick-cancel'));
});
$('#kick-cancel').onclick = () => { sfx.click(); closeKick(); };
kickBox.addEventListener('click', (e) => { if (e.target === kickBox) closeKick(); });
$('#kick-go').onclick = () => {
  sfx.click();
  const name = kickName;
  if (S.ws?.readyState !== WebSocket.OPEN) { closeKick(); return onError({ msg: 'Reconnecting… try again in a sec.' }); }
  send({ t: 'kick', name });
  closeKick();
};

// ------------------------------------------------------------------ round intro
const ROLE = {
  striker: { name: 'Strikers', goal: 'Mission: raise the tower, stone 7 → 1', pose: 'carry1', prop: 'stones/s7.png', you: 'STRIKER · RAISE THE TOWER (7 → 1)' },
  defender: { name: 'Defenders', goal: 'Mission: freeze every Striker from outside the ring', pose: 'kick', prop: 'props/frisbee-gold.png', you: 'DEFENDER · FREEZE THE STRIKERS' },
};
function sprite(src, css) { const i = new Image(); i.src = '/assets/' + src; i.alt = ''; i.style.cssText = css; return i; }
function renderIntro() {
  const m = S.intro; if (!m) return;
  $('#matchup-round').textContent = `Frozen Arena · Round ${m.round} of ${m.rounds}`;
  $('#matchup-kind').textContent = { first: 'Opening face-off', swap: 'Roles flipped', chance: 'Fate picks the roles' }[m.kind];
  for (const colour of ['red', 'blue']) {                       // the red card is always the Strikers, the blue card the Defenders
    const t = teamOfColour(m.roles, colour), card = $('#rc-' + colour), role = m.roles[t], count = m.counts[t], mine = t === S.team;
    const { name, goal, pose, prop } = ROLE[role];
    card.dataset.role = role;
    card.classList.toggle('mine', mine);
    card.querySelector('h2').textContent = teamLabel(t);
    card.querySelector('.matchup-you').hidden = !mine;
    card.querySelector('.matchup-count').textContent = `${count} player${count === 1 ? '' : 's'}`;
    card.querySelector('.matchup-role').textContent = name;
    card.querySelector('.matchup-goal').textContent = goal;
    card.querySelector('.matchup-player').src = `/assets/${colour}/${pose}.png`;
    card.querySelector('.matchup-prop').src = `/assets/${prop}`;
  }
  const mineRole = S.team ? m.roles[S.team] : null;
  setText('#intro-you', mineRole ? `YOU: ${teamLabel(S.team).toUpperCase()} · ${ROLE[mineRole].you}` : '');
}

// ------------------------------------------------------------------ round complete
function setRecapReady(ready) {
  $('#btn-next').hidden = ready;
  $('#re-wait').hidden = !ready;
}
function updateRecapClock(left) {
  setText('#re-auto', `Auto-start in ${Math.max(0, Math.ceil(left))}s`);
}
function renderRoundEnd(m) {
  const r = m.res, striker = r.strikerTeam, last = m.next === 'reveal';
  const teamName = teamLabel;
  const mineTeam = S.team, mineRole = mineTeam ? (mineTeam === striker ? 'Strikers' : 'Defenders') : '';
  $('#re-round').textContent = `Round ${m.round} of ${C.ROUNDS} complete${mineTeam ? ` · You: ${teamLabel(mineTeam)}, ${mineRole}` : ''}`;
  $('#re-title').textContent = { built: 'TOWER BUILT!', freeze: 'TOTAL FREEZE!', time: "TIME’S UP!" }[r.reason] || 'ROUND COMPLETE!';
  $('#re-stones').innerHTML = `${r.standing}<small> / 7</small>`;
  $('#re-builders').textContent = teamName(striker) + ' · Strikers';
  const stack = $('#re-stack'), pad = sprite('stones/pad.png', '');
  pad.className = 'recap-pad'; stack.replaceChildren(pad);
  for (let i = 0; i < r.standing; i++) {
    const stone = sprite(`stones/s${7 - i}.png`, `bottom:${41 + 26 * i}px;width:${162 - i * 13}px;--arrive:${70 * i}ms`);
    stone.className = 'recap-stone'; stack.appendChild(stone);
  }

  const award = (id, leader, colour, pose, icon, empty) => {       // colour = the role colour (red Strikers, blue Defenders)
    const team = colour, a = $(id), art = a.querySelector('.award-art');
    a.className = `recap-award ${team}${leader ? '' : ' no-leader'}`;
    const player = sprite(`${team}/${pose}.png`, ''), effect = sprite(icon, '');
    player.className = 'award-player'; effect.className = 'award-effect';
    art.replaceChildren(player, effect);
    a.querySelector('.award-time').innerHTML = leader ? `${leader.seconds}<small> s</small>` : '—';
    const names = a.querySelector('.award-names');
    const winners = leader?.names ?? [];
    names.classList.toggle('tied', winners.length > 1);
    a.classList.toggle('many-leaders', winners.length > 4);
    names.replaceChildren(...(winners.length ? winners : [leader === undefined ? 'Stats unavailable' : empty]).map((name) => {
      const label = el('span'); label.textContent = name; return label;
    }));
  };
  award('#re-frozen', r.longestFrozen, 'red', 'idle', 'icons/ice.png', 'Stayed warm all round');
  award('#re-freezer', r.mostFreezeTime, 'blue', 'kick', 'props/frisbee-gold.png', 'Not a single freeze');
  $('#re-lock-note').textContent = last ? 'All three scores are locked in. Time for the reveal.' : 'Scores stay sealed until Round 3 ends. No peeking!';
  const swapped = mineTeam ? (mineTeam === striker ? 'Defender' : 'Striker') : '';
  $('#re-next').textContent = last ? 'Up next: the trophy ceremony' : m.next === 'swap' ? `Up next: roles flip${swapped ? ` · you become a ${swapped}` : ''}` : 'Up next: fate picks the roles';
  $('#btn-next').textContent = last ? 'REVEAL THE WINNER' : `ON TO ROUND ${m.round + 1}`;
  setRecapReady(!!m.ready);
  updateRecapClock(m.left ?? C.NEXT_AUTO);
}

// ------------------------------------------------------------------ final
function renderFinal() {
  const F = S.final, scene = $('#s-final');
  // An older server can send a partial scoreboard with a forfeit result. Never present it as a score win.
  const scored = F.why !== 'team-left' && F.rounds?.length === C.ROUNDS && !!F.totals;
  const winner = scored && F.totals.red !== F.totals.blue ? (F.totals.red > F.totals.blue ? 'red' : 'blue') : F.winner;
  const team = winner ? teamLabel(winner).toUpperCase() : '';
  scene.dataset.winner = scored ? winner : '';
  scene.classList.toggle('has-scores', scored);
  $('.champion-trophy').hidden = !scored;
  const mineTeam = S.team, youWon = !!mineTeam && winner === mineTeam;
  const you = mineTeam ? `You played on ${teamLabel(mineTeam)}` : '';
  $('#f-outcome').textContent = `${scored ? 'Match complete' : 'Match ended early'}${you ? ` · ${you}` : ''}`;
  $('#f-title').textContent = scored ? `${team} OWNS THE ICE!` : team ? `${team} TAKES IT BY FORFEIT` : 'NO WINNER';
  const breaks = { stones: 'Tie-break · most stones standing', freezes: 'Tie-break · most freezes', rounds: 'Tie-break · most rounds won', chance: 'Tie-break · decided by chance' };
  const verdict = mineTeam && winner ? (youWon ? 'VICTORY! ' : 'Defeat. ') : '';
  $('#f-sub').textContent = scored ? verdict + (breaks[F.tie] || (mineTeam && !youWon ? 'Regroup and come back colder' : 'Champions of the ice')) : team
    ? `${verdict}${teamLabel(winner === 'red' ? 'blue' : 'red')} left the arena · Scores sealed` : 'Both squads left the arena · Scores sealed';
  $('#f-rounds').replaceChildren(...(scored ? F.rounds : []).map((r, i) => {
    const score = (t, label) => `<span class="${t}" aria-label="${label}: ${r[t]} points"><b class="team-chip ${t}" aria-hidden="true">${t === 'red' ? 'A' : 'B'}</b> ${r[t]}</span>`;
    const roundWinner = r.red === r.blue ? '' : r.red > r.blue ? 'red' : 'blue';
    const winLine = roundWinner ? `<em class="medal-win ${roundWinner}">${teamLabel(roundWinner)} wins${roundWinner === mineTeam ? ' · you' : ''}</em>` : '<em class="medal-win">Dead heat</em>';
    const medal = el('li', 'round-medal', `<img class="medal-stone" src="/assets/stones/s${i + 1}.png" alt=""><b class="medal-label">Round ${i + 1}</b><div class="medal-score">${score('red', 'Team A')}<i aria-hidden="true">:</i>${score('blue', 'Team B')}</div>${winLine}`);
    medal.style.setProperty('--arrive', `${180 + i * 200}ms`);
    return medal;
  }));
  for (const t of ['red', 'blue']) {
    const side = $('#f-' + t), champion = scored && winner === t;
    side.classList.toggle('champion', champion);
    side.querySelector('h2').innerHTML = `${teamLabel(t)}${mineTeam === t ? ' <span class="final-you">You</span>' : ''}`;
    const total = side.querySelector('.final-total');
    total.innerHTML = scored ? `${F.totals[t]} <small>PTS</small>` : '';
    const pose = scored ? champion ? 'cheer' : 'sad' : 'idle';
    const lead = sprite(`${t}/${pose}.png`, '');
    lead.className = 'captain';
    const cast = side.querySelector('.final-cast');
    cast.replaceChildren(lead);
    for (let i = 1; i < Math.min(3, F.rosters?.[t]?.length ?? 0); i++) {
      const mate = sprite(`${t}/${pose}.png`, `left:${i === 1 ? 25 : 75}%`);
      mate.className = 'teammate'; cast.appendChild(mate);
    }
  }
  // One button for the next game, never two that do the same: solo restarts at once, a room goes back to its lobby (the host starts from there).
  const multi = !S.solo && !S.practice;
  $('#btn-again').textContent = multi ? 'BACK TO LOBBY' : 'PLAY AGAIN';
  setText('#final-note', !multi ? '' : S.admin
    ? 'BACK TO LOBBY keeps your squad together. Swap teams if you like, then hit Start for the next match.'
    : 'BACK TO LOBBY takes you back to the room. The host starts the next match.');
  return { scored, winner };
}

// ------------------------------------------------------------------ boot + main loop
const blockGameInput = initInput({ joystick: $('#joystick'), knob: $('#knob'), btnKick: $('#btn-kick'), btnAction: $('#btn-action'), onFirst: unlock, playing: () => S.screen === 'game' });
const camera = initCamera({ stage, arena: cv, panZone: $('#camera-zone'), map: $('#camera-map'), onLook: paintLook,
  canPan: () => S.screen === 'game' && S.ph === 'playing' && !goPending && !gamePanel });
paintLook(false);

// Input goes to the server AT ONCE when a button / the stick starts, stops or changes (small stick wiggles: at most every 33 ms).
// Every message has a number (q): the server tells us the last number it got, so our prediction can be corrected exactly.
let lastIn = null, lastSent = 0;
function sendInput(force = false) {
  if (S.ph !== 'playing' || goPending || !S.ws || S.ws.readyState !== 1) return;
  const rnd2 = (v) => Math.round(v * 100) / 100, cur = { mx: rnd2(Input.mx), my: rnd2(Input.my), act: Input.act, kick: Input.kick }, now = performance.now();
  const zero = (o) => o.mx === 0 && o.my === 0;
  const same = !!lastIn && cur.mx === lastIn.mx && cur.my === lastIn.my && cur.act === lastIn.act && cur.kick === lastIn.kick;
  const big = !lastIn || cur.act !== lastIn.act || cur.kick !== lastIn.kick || zero(cur) !== zero(lastIn);
  if (same && !force && now - lastSent < 400) return;                 // nothing new (a "still here" message every 0.4 s)
  if (!same && !big && !force && now - lastSent < 33) return;         // tiny stick change: wait for the 33 ms timer
  localAdvance(now / 1000);                                            // walk up to this very moment with the OLD input
  const q = noteSent(cur, now / 1000);
  const aim = lastIn?.kick && !cur.kick ? Input.aim : null;
  send({ t: 'in', ...cur, q, ...(aim !== null ? { aim } : {}) }); lastIn = cur; lastSent = now;
}
Input.onChange = () => sendInput(false);
setInterval(() => sendInput(false), 33);

// local state that must react at once: my predicted walking and my KICK aim
function localAdvance(nowS) {
  const sn = S.snaps[S.snaps.length - 1]; if (!sn || S.ph !== 'playing') return clock(nowS);
  const me = sn.p.find((p) => p.n === S.you); if (!me || me.fz > 0) return clock(nowS);
  stepLocal(nowS, envOf(sn, me));
}
function localStep(dt) {
  const sn = S.snaps[S.snaps.length - 1]; if (!sn || S.ph !== 'playing' || goPending) { L.kick = false; L.charge = 0; return clock(performance.now() / 1000); }
  const me = sn.p.find((p) => p.n === S.you); if (!me || me.fz > 0) { L.kick = false; L.charge = 0; return clock(performance.now() / 1000); }
  const env = envOf(sn, me); Input.defender = !env.striker;
  if (!env.striker && Input.kick) {
    if (!L.kick) { L.kick = true; L.charge = 0; L.t = 0; L.aim = hyp(P.x, P.y) > 0.1 ? Math.atan2(-P.y, -P.x) : P.aim; }
    L.t += dt; L.charge = Math.min(1, L.charge + dt / C.CHARGE_T);
    if (Input.aim !== null) L.aim = Input.aim;
    Input.curAim = L.aim;
  } else { L.kick = false; L.charge = 0; }
  stepLocal(performance.now() / 1000, env);
}

let lastMs = 0, fpsAvg = 60, errShown = 0;
function frame(ms) {
  requestAnimationFrame(frame);                // ask for the next frame FIRST: a drawing error can never stop the game
  try {
    const dt = Math.min(0.05, (ms - lastMs) / 1000 || 0.016); lastMs = ms; fpsAvg += (1 / Math.max(dt, 0.001) - fpsAvg) * 0.05;
    if (S.screen !== 'game') return;
    localStep(dt);
    const V = view(ms);
    const c = camera.update(V); setCam(c.x, c.y, c.zoom);
    R.draw(V, ms / 1000);
    if (V.opening === 'scatter' && !openingShot.playedScatter) { openingShot.playedScatter = true; sfx.collapse(true); }
    if (V.ph === 'playing' && goPending) {
      goPending = false;
      document.body.classList.remove('cd'); sfx.go();
      if (!S.practice) roleHint(S.snaps.at(-1));
      sendInput(true);
    }
    R.overlay(V, ms / 1000, dt); updateHud(V);
    if (S.practice) coachTick(V);
    audioTick(V, dt);
    if (params.has('dev')) devInfo(V);
  } catch (e) {
    if (errShown++ < 5) console.error('frame error', e);
    if (params.has('dev')) { $('#conn').style.display = 'block'; $('#conn').textContent = 'Draw error: ' + e.message; }
  }
}
function devInfo(V) {
  const me = V.me, d = $('#devinfo'); if (!d || !me) return;
  d.textContent = `${Math.round(fpsAvg)} fps | job ${me.j} prog ${me.pr} | tower dist ${hyp(me.x, me.y).toFixed(2)} (place ${(C.RING_R + C.PLACE_SLACK).toFixed(2)}) | pos ${me.x.toFixed(2)},${me.y.toFixed(2)}`;
}
loadAssets((p) => { $('#conn').style.display = 'block'; $('#conn').textContent = `Loading the arena… ${Math.round(p * 100)}%`; }).then(() => {
  $('#conn').style.display = 'none'; $('#conn').textContent = 'Connecting to the arena…';
  if (MISSING.length) { console.warn('missing pictures', MISSING); toast('Some art failed to load'); }
  if (params.get('code')) show('s-join'); else show('s-home');
  connect();
  requestAnimationFrame(frame);
});
window.__S = S; window.__P = P; window.__R = R;

// ------------------------------------------------------------------ install as an app (PWA): full screen, no browser bar
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => { });
{
  const btn = $('#btn-install'), note = $('#install-note'), standalone = matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || navigator.standalone;
  let ev = null; const ios = /iphone|ipad|ipod/i.test(navigator.userAgent), mobile = /android|iphone|ipad|ipod/i.test(navigator.userAgent);
  const say = (t) => { note.textContent = t; note.classList.add('show'); clearTimeout(say.t); say.t = setTimeout(() => note.classList.remove('show'), 7000); };
  if (!standalone && mobile) btn.style.display = '';                          // phones only, and not when it is already an app
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ev = e; if (!standalone) btn.style.display = ''; });
  addEventListener('appinstalled', () => { btn.style.display = 'none'; say('Installed! Find Seven Stone on your home screen.'); });
  btn.addEventListener('click', async () => {
    sfx.click();
    if (ev) { ev.prompt(); try { await ev.userChoice; } catch { } ev = null; }
    else if (ios) say('Tap the Share button, then "Add to Home Screen" to keep the arena close.');
    else say('Open the browser menu (three dots), then tap "Install app" or "Add to Home screen".');
  });
}
