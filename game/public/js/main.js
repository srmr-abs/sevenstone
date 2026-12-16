import { C } from '/shared/constants.js';
import { Renderer, loadAssets, IMG, setCam, MISSING } from './render.js';
import { P, resetPred, noteSent, stepLocal, reconcile, followServer, clock } from './predict.js';
import { Input, initInput, setStageScale } from './input.js';
import { sfx, unlock, setMuted, isMuted } from './sfx.js';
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
  ws: null, you: null, code: null, admin: false, team: null, lobby: null, lobbyAt: 0,
  snaps: [], ph: '', intro: null, roundEnd: null, final: null, lastEv: -1, started: false, flyDur: {}, screen: '',
  prevCount: 0, pendingName: '', reconnect: 0, practice: null, cf: {}, coachI: -1, coachDone: false,
};
const R = new Renderer(cv, $('#over'));
const L = { kick: false, aim: 0, charge: 0 };       // local KICK aim / charge (instant, does not wait for the server)

// ------------------------------------------------------------------ helpers
const ADJ = ['Frosty', 'Snowy', 'Icy', 'Chilly', 'Polar', 'Arctic', 'Glacier', 'Frozen', 'Misty', 'Sparkly', 'Cozy', 'Brave'];
const ANI = ['Fox', 'Otter', 'Penguin', 'Yeti', 'Wolf', 'Owl', 'Seal', 'Hare', 'Bear', 'Lynx', 'Walrus', 'Husky'];
const randomName = () => ADJ[(Math.random() * ADJ.length) | 0] + ANI[(Math.random() * ANI.length) | 0];
const mmss = (t) => { t = Math.max(0, Math.ceil(t)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let toastT = 0;
function toast(msg) { const t = $('#toast'); t.innerHTML = `<span>${esc(msg)}</span>`; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2400); }

function show(id) {
  S.screen = id; if (id === 'game') keepAwake(); else { camera.recenter(); if (gamePanel) setGamePanel(null); }
  $$('.screen').forEach((s) => s.classList.toggle('on', s.id === id));
  document.body.classList.toggle('ingame', id === 'game');
  if (id !== 'game') { document.body.classList.remove('cd'); sfx.music(id === 's-final' ? 'off' : 'menu'); sfx.ambient(null); sfx.charge(null); sfx.hold(null); sfx.muffle(false); A.amb = null; A.mode = ''; }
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
function connect() {
  const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  S.ws = ws;
  ws.onopen = () => {
    $('#conn').style.display = 'none'; $('#away').style.display = 'none'; S.reconnect = 0;
    const sess = JSON.parse(sessionStorage.getItem('ss_sess') || 'null');
    if (sess && (S.you || !S.started)) { S.resuming = true; send({ t: 'join', name: sess.name, code: sess.code }); }
    S.started = true;
  };
  ws.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } onMsg(m); };
  ws.onclose = () => {
    if (S.ws !== ws) return;
    if (S.screen === 'game') $('#away').style.display = 'block'; else $('#conn').style.display = 'block';
    setTimeout(connect, Math.min(3000, 500 + 500 * (S.reconnect++)));
  };
}

function onMsg(m) {
  switch (m.t) {
    case 'created': S.pendingName = m.name; S.pendingCode = m.code; $('#created-name').value = m.name; $('#created-code').value = m.code; show('s-created'); break;
    case 'joined':
      S.you = m.you; S.code = m.code; S.admin = m.admin; S.team = m.team; S.resuming = false; S.ph = m.phase === 'lobby' ? 'lobby' : '';
      setPractice(m.practice || null);
      if (m.practice) { S.intro = null; S.snaps = []; resetPred(); S.lastEv = -1; S.flyDur = {}; }
      else sessionStorage.setItem('ss_sess', JSON.stringify({ name: m.you, code: m.code }));
      break;
    case 'lobby': S.lobby = m; S.lobbyAt = performance.now(); S.ph = 'lobby'; { const me = m.players.find((p) => p.name === S.you); if (me) { S.team = me.team; S.admin = me.admin; } }
      if (S.screen !== 's-lobby') show('s-lobby'); renderLobby(); break;
    case 'error': onError(m); break;
    case 'intro': S.intro = m; S.ph = 'intro'; S.snaps = []; resetPred(); S.lastEv = -1; S.flyDur = {}; renderIntro(); show('s-intro'); sfx.click(); break;
    case 's': onSnap(m); break;
    case 'ending': onEnding(m); break;
    case 'roundEnd': S.roundEnd = m; if (S.ph === 'roundEnd' || true) { S.ph = 'roundEnd'; renderRoundEnd(); show('s-roundend'); } break;
    case 'final': S.final = m; S.ph = 'final'; renderFinal(); show('s-final'); (m.winner === S.team ? sfx.win : sfx.lose)(); clearTimeout(S.musT); S.musT = setTimeout(() => { if (S.screen === 's-final') sfx.music('menu'); }, 6500); break;
    case 'practiceEnd': S.ph = 'final'; practiceEnd(m); break;
    case 'left': goHome(); toast('The game started without you'); break;
  }
}

function onError(m) {
  if (S.resuming) { S.resuming = false; sessionStorage.removeItem('ss_sess'); S.you = null; if (S.screen === '') show('s-create'); return; }
  if (m.field === 'name') { if (S.screen === 's-join') { $('#err-join-name').textContent = m.msg; $('#in-join-name').parentElement.classList.add('err'); } else $('#err-create').textContent = m.msg; }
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
  S.snaps.push(m); if (S.snaps.length > 6) S.snaps.shift();
  syncMe(m, Math.max(0.01, Math.min(0.2, (now - prevAt) / 1000)));
  if (S.lastEv < 0) S.lastEv = (m.ev.length ? m.ev[m.ev.length - 1].id : 0);
  if (m.ph !== S.ph) onPhase(m.ph, m);
  S.ph = m.ph;
  for (const e of m.ev) if (e.id > S.lastEv) { S.lastEv = e.id; onEvent(e, m); }
}

// my own player: predicted on this phone, corrected by the server
function envOf(m, me) { return { striker: m.roles[S.team] === 'striker', carry: me.c > 0, puddles: m.pd }; }
function syncMe(m, dtSnap) {
  const me = m.p.find((p) => p.n === S.you); if (!me) return;
  if (m.ph !== 'playing') { followServer(me, true); return; }
  if (me.fz > 0) { followServer(me, false); return; }                // frozen: the server decides
  reconcile(me, m.q, m.qa, envOf(m, me), performance.now() / 1000, dtSnap);
}

function onPhase(ph, m) {
  if (ph === 'intro') { show('s-intro'); return; }
  if (ph === 'countdown') { R.hit = null; show('game'); document.body.classList.add('cd'); $('#endtext').classList.remove('show'); S.cdLast = 99; buildCountdownHud(m); return; }
  if (ph === 'playing') { show('game'); document.body.classList.remove('cd'); sfx.go(); S.wxLast = ''; if (S.practice) coachStart(m); else roleHint(m); resetPred(); syncMe(m, 0.033); lastIn = null; sendInput(true); return; }
  if (ph === 'ending') { show('game'); document.body.classList.remove('cd'); return; }
  if (ph === 'roundEnd') { if (S.roundEnd) { renderRoundEnd(); show('s-roundend'); } return; }
}

function myRole(m) { return m && S.team ? m.roles[S.team] : null; }

function onEvent(e, m) {
  if (S.practice) practiceEvent(e, m);
  switch (e.k) {
    case 'kick': sfx.kick(e); break;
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
    case 'collapse': sfx.collapse(e.v === 2); R.dust(0, 0); R.dust(0.5, 0); if (e.v !== 2) R.doShake(1); R.burst(0, 0, 24, ['#d8d2c4', '#a39b8c', '#fff']); break;
    case 'plus': if (myRole(m) === 'defender') { R.addPop('+' + e.v, 0, 0); sfx.coin(); } break;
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
function view() {
  const sn = S.snaps; if (!sn.length) return { ready: false };
  const rt = performance.now() - 70;
  let a = sn[0], b = sn[0];
  for (let i = 0; i < sn.length; i++) { if (sn[i].at <= rt) { a = sn[i]; b = sn[Math.min(i + 1, sn.length - 1)]; } }
  const last = sn[sn.length - 1];
  let t = a === b ? 1 : Math.max(0, Math.min(1, (rt - a.at) / (b.at - a.at)));
  const cur = b;
  const pa = new Map(a.p.map((p) => [p.n, p]));
  const lerp = (u, v, k) => u + (v - u) * k;
  const lerpAng = (u, v, k) => { let d = v - u; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return u + d * k; };
  const players = cur.p.map((p) => {
    const q = pa.get(p.n) || p;
    return { n: p.n, tm: p.tm, x: lerp(q.x, p.x, t), y: lerp(q.y, p.y, t), f: lerpAng(q.f, p.f, t), c: p.c, fz: p.fz, shl: p.sh, pr: p.pr, j: p.j, ch: p.ch, a: p.a, mv: p.mv, ka: p.ka, on: p.on, kh: p.kh };
  });
  const frisbees = cur.fr.map((f, i) => { const q = a.fr[i] || f; return { x: lerp(q.x, f.x, t), y: lerp(q.y, f.y, t), vx: f.vx, vy: f.vy, sk: f.sk, h: f.h }; });
  const stones = cur.st.map((s) => {
    if (s.fl > 0 && !S.flyDur[s.n]) S.flyDur[s.n] = Math.max(0.6, s.fl);
    if (s.fl <= 0) delete S.flyDur[s.n];
    return { n: s.n, x: s.x, y: s.y, fl: s.fl, dur: S.flyDur[s.n] || 0.7, y2: s.y };
  });
  const me = players.find((p) => p.n === S.you) || null;
  if (me) me.fz = last.p.find((p) => p.n === me.n)?.fz ?? me.fz; // personal hit notice follows the latest server state
  if (me && last.ph === 'playing' && P.ok && me.fz <= 0) { me.x = P.x; me.y = P.y; me.f = L.kick ? L.aim : P.face; me.mv = P.mv ? 1 : 0; me.kh = L.kick ? 1 : 0; me.ch = L.charge; }   // predicted: stops the moment you let go
  else if (me) { P.x = me.x; P.y = me.y; }
  const kick = me && last.ph === 'playing' && !me.fz ? kickTarget(me, frisbees) : { disc: null, inReach: false };
  const V = { ready: true, local: { kick: L.kick, aim: L.aim, charge: L.charge }, ph: last.ph, time: last.time, pt: last.pt, tower: last.tw, wx: last.wx, puddles: last.pd, roles: last.roles, sc: last.sc, why: last.why, players, frisbees, stones, me, kick, practice: S.practice };
  V.guide = roundGuide(V);
  return V;
}

// ------------------------------------------------------------------ HUD (DOM overlay on the game)
let hudLast = {};
function setText(id, v) { if (hudLast[id] !== v) { hudLast[id] = v; $(id).textContent = v; } }
function buildCountdownHud(m) {
  const c = (S.intro && S.intro.counts) || { red: m.p.filter((p) => p.tm === 'red').length, blue: m.p.filter((p) => p.tm === 'blue').length };
  $('#vs-red').textContent = c.red; $('#vs-blue').textContent = c.blue;
  const tot = Math.max(1, c.red + c.blue);
  $('#bar-red').style.width = `${Math.round(60 + 190 * c.red / tot)}px`; $('#bar-blue').style.width = `${Math.round(60 + 190 * c.blue / tot)}px`;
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
  setText('#clock-time', S.practice ? 'PRACTICE' : mmss(V.time)); setText('#bar-time', S.practice ? 'PRACTICE' : mmss(V.time));
  $('#clock').classList.toggle('red', critical); $('#clock').classList.toggle('pulse', critical);
  const clockImg = $('#clock img'); if (clockImg) clockImg.style.filter = critical ? 'hue-rotate(-20deg) saturate(2)' : '';
  if (V.ph === 'countdown') {
    const n = Math.max(1, Math.ceil(V.pt));
    if (S.cdLast !== n) { S.cdLast = n; $('#cd-num').textContent = n; sfx.tick(n); $('#cd-num').style.animation = 'none'; void $('#cd-num').offsetWidth; $('#cd-num').style.animation = 'pop .45s cubic-bezier(.2,1.6,.4,1)'; }
  }
  // weather banners
  const wx = V.wx, key = wx ? `${wx.st}:${wx.type}:${Math.ceil(wx.left)}` : '';
  if (key !== S.wxLast) {
    if (wx && wx.st === 'warn' && !String(S.wxLast).startsWith('warn')) sfx.warn();
    S.wxLast = key; const b = $('#banner'); b.innerHTML = '';
    if (wx && V.ph !== 'countdown') {
      const name = wx.type === 'wind' ? 'CROSS WIND' : 'STICKY RAIN', ico = wx.type === 'wind' ? 'wind' : 'rain';
      if (wx.st === 'warn') b.innerHTML = `<div class="bn-warn"><img src="/assets/icons/${ico}.png" style="position:absolute;left:54px;top:8px;width:56px;height:46px;object-fit:contain;z-index:2" alt=""><div class="w1">WARNING!</div><div class="w2">${name} IN <b>${Math.ceil(wx.left)}</b></div></div>`;
      else if (wx.st === 'active') {
        const rot = wx.type === 'wind' ? Math.atan2(Math.sin(wx.ang) * 0.6, Math.cos(wx.ang)) * 180 / Math.PI : 0;
        b.innerHTML = `<div class="bn-active ${wx.type}"><img class="ic" src="/assets/icons/${ico}.png" alt="">${name} <b>${Math.ceil(wx.left)}s</b>${wx.type === 'wind' ? `<i class="arrow" style="transform:rotate(${rot}deg)"></i>` : ''}</div>`;
      } else if (wx.st === 'cleared') b.innerHTML = `<div class="bn-clear"><span class="s">⛅</span>WEATHER CLEARED</div>`;
    }
  }
  // action button label
  const me = V.me, role = me ? V.roles[me.tm] : null;
  const ab = $('#btn-action'), kb = $('#btn-kick'), lab = $('#act-label');
  ab.classList.toggle('off', role !== 'striker' || (me && me.fz > 0));
  let txt = '';
  if (role === 'striker' && me && me.fz <= 0 && V.ph === 'playing') {
    txt = ['', 'PICK UP', 'DROP', 'HOLD 1s: PLACE', 'HOLD 0.7s: TAKE OFF', 'HOLD 1.5s: THAW'][me.j] || '';
    if (!txt && !me.c && hyp(me.x, me.y) <= C.RING_R + C.PLACE_SLACK && V.tower.s.length > 0 && !V.tower.wb) txt = 'TOWER IS CORRECT';     // why TAKE OFF is not offered
    else if (!txt && Input.act) txt = 'NOTHING NEAR';
  }
  const holdJob = role === 'striker' && me && me.j >= 3 && me.j <= 5;                    // place / take off / thaw need a HOLD
  if (Input.act && !S.actWas) S.actT = performance.now();
  if (!Input.act && S.actWas && holdJob && me.pr < 0.05 && performance.now() - S.actT < 450) { S.keepUntil = performance.now() + 1400; sfx.deny(); }   // tapped, but it needs holding
  S.actWas = Input.act;
  if (S.keepUntil > performance.now() && holdJob) txt = 'KEEP HOLDING!';
  if (S.lblLast !== txt) { S.lblLast = txt; lab.textContent = txt; lab.classList.toggle('show', !!txt); }
  ab.classList.toggle('hot', !!(me && me.j > 0 && me.pr === 0 && V.ph === 'playing'));
  kb.classList.toggle('off', me && me.fz > 0);
  // KICK button: say what it does, and glow when a frisbee is close enough to kick
  const canKick = V.kick.inReach;
  let kt = '';
  if (canKick && (role !== 'defender' || S.practice)) kt = role === 'defender' ? (Input.kick ? 'RELEASE TO KICK' : 'HOLD · AIM · RELEASE') : 'KICK IT AWAY';
  if (S.kblLast !== kt) { S.kblLast = kt; const kl = $('#kick-label'); kl.textContent = kt; kl.classList.toggle('show', !!kt); }
  kb.classList.toggle('hot', canKick && !Input.kick);
  S.canKick = canKick;
}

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
  sfx.charge(playing && Input.kick && L.kick && S.canKick ? L.charge : null);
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
$('#keys').innerHTML = '<b>W A S D</b> move &nbsp;·&nbsp; <b>Space</b> action &nbsp;·&nbsp; <b>K</b> kick (Defender: hold K + W A S D to aim)';
function roleHint(m) {
  const role = myRole(m);
  if (role === 'striker') showHint('Stack <b>7 → 1</b> · Dodge double-arrow frisbees', 5000);
  else if (role === 'defender') showHint(`Aim with <b>${isTouch ? 'the stick or drag KICK' : 'WASD or arrows'}</b> · Stay outside the circle`, 5000);
}
const gear = $('#tb-settings'), settings = $('#settings-box'), controls = $('#controls-box'), leave = $('#leave-box');
let gamePanel = null;
function setGamePanel(panel, focus) {
  gamePanel?.classList.remove('on');
  gamePanel = panel;
  gear.setAttribute('aria-expanded', String(panel === settings));
  blockGameInput(!!panel);
  if (panel) camera.cancel();
  panel?.classList.add('on');
  focus?.focus();
}
const resumeGame = (e) => setGamePanel(null, e.detail === 0 ? gear : stage);
const soundBtn = $('#tb-sound');
function paintSound() {
  soundBtn.setAttribute('aria-pressed', String(!isMuted()));
  $('#tb-sound-state').textContent = isMuted() ? 'Off' : 'On';
}
paintSound();
gear.onclick = () => { unlock(); sfx.click(); setGamePanel(settings, soundBtn); };
$('#tb-close').onclick = $('#help-resume').onclick = $('#lv-stay').onclick = resumeGame;
settings.onclick = (e) => { if (e.target === settings) resumeGame(e); };
soundBtn.onclick = () => { unlock(); setMuted(!isMuted()); paintSound(); sfx.click(); };
$('#tb-help').onclick = () => setGamePanel(controls, $('#help-back'));
$('#help-back').onclick = () => setGamePanel(settings, $('#tb-help'));
const fsBtn = $('#tb-full'), d = document, root = d.documentElement;
fsBtn.hidden = !(root.requestFullscreen || root.webkitRequestFullscreen);
fsBtn.onclick = async (e) => {
  resumeGame(e);
  try {
    if (d.fullscreenElement || d.webkitFullscreenElement) await (d.exitFullscreen || d.webkitExitFullscreen).call(d);
    else await (root.requestFullscreen || root.webkitRequestFullscreen).call(root);
  } catch { toast('Full screen is not available'); }
};
$('#tb-leave').onclick = () => {
  $('#leave-title').textContent = S.practice ? 'Stop practising?' : 'Leave this match?';
  $('#leave-box .ms').textContent = S.practice ? 'You can start again any time.' : 'Your team plays on without you.';
  setGamePanel(leave, $('#lv-stay'));
};
$('#lv-go').onclick = () => { sfx.click(); send({ t: 'leave' }); goHome(); };
addEventListener('keydown', (e) => {
  if (!gamePanel) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    if (gamePanel === controls) setGamePanel(settings, $('#tb-help'));
    else setGamePanel(null, gear);
  } else if (e.key === 'Tab') {
    const buttons = [...gamePanel.querySelectorAll('button:not([hidden])')], active = document.activeElement;
    const first = buttons[0], last = buttons.at(-1);
    if (!buttons.includes(active) || (e.shiftKey ? active === first : active === last)) {
      e.preventDefault(); (e.shiftKey ? last : first).focus();
    }
  }
});
let wake = null;   // keep the phone screen on while playing
async function keepAwake() { try { if (navigator.wakeLock && S.screen === 'game' && !wake) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } } catch { } }
document.addEventListener('visibilitychange', () => { if (!document.hidden) keepAwake(); });


// ------------------------------------------------------------------ practice: one player + helper bots, no clock, a coach tells you what to do
const touchOrKey = (t, k) => (isTouch ? t : k);
const STEPS = {
  striker: [
    { t: () => `Walk to stone <b>7</b> (the number is on it). ${touchOrKey('Touch the left side of the screen and drag.', 'Use <b>W A S D</b>.')}`,
      ok: (V, me) => me.c === 7 || V.tower.s.includes(7) || V.stones.some((s) => s.n === 7 && hyp(s.x - me.x, s.y - me.y) < C.REACH),
      at: (V) => V.stones.find((s) => s.n === 7) },
    { t: () => `Press <b>ACTION</b> to pick it up.${touchOrKey('', ' (<b>Space</b>)')}`,
      ok: (V, me) => me.c === 7 || V.tower.s.includes(7), at: (V) => V.stones.find((s) => s.n === 7) },
    { t: () => 'Carry it into the <b>gold ring</b>, then <b>HOLD ACTION</b> for 1 second to put it on the tower.',
      ok: (V) => V.tower.s.includes(7), at: () => ({ x: 0, y: 0, lift: 90 }) },
    { t: () => 'Now stone <b>6</b>. The tower goes <b>7 → 1</b>. Dodge frisbees with a <b>red glow</b>: they freeze you.',
      ok: (V) => V.tower.s.length >= 2, at: (V) => V.stones.find((s) => s.n === 6) },
  ],
  defender: [
    { t: () => `Walk to a <b>frisbee</b> (the blue disc) until the KICK button glows. ${touchOrKey('Touch the left side and drag.', 'Use <b>W A S D</b>.')}`,
      ok: (V, me) => S.cf.kicked || V.frisbees.some((f) => hyp(f.x - me.x, f.y - me.y) < C.KICK_REACH && hyp(f.vx, f.vy) < 2.5),
      at: (V, me) => nearest(V.frisbees, me) },
    { t: () => `<b>HOLD KICK</b> and aim the dotted line at a Striker. ${touchOrKey('Drag the KICK button (or use the stick) to aim.', 'Hold <b>K</b> and press <b>W A S D</b> to aim.')}`,
      ok: (V, me) => S.cf.kicked || Input.kick || me.kh === 1, at: (V, me) => nearest(V.players.filter((p) => p.tm !== me.tm && p.on), me) },
    { t: () => '<b>LET GO</b> to kick. The longer you hold, the harder the kick.',
      ok: () => S.cf.kicked, at: (V, me) => nearest(V.players.filter((p) => p.tm !== me.tm && p.on), me) },
    { t: () => 'Hit a Striker with the fast frisbee to <b>freeze</b> him. Missed? Walk to the frisbee and kick again.',
      ok: () => S.cf.froze, at: (V, me) => nearest(V.players.filter((p) => p.tm !== me.tm && p.on && p.fz <= 0), me) },
  ],
};
function nearest(list, me) { let b = null, bd = 1e9; for (const o of list) { const d = hyp(o.x - me.x, o.y - me.y); if (d < bd) { bd = d; b = o; } } return b; }
function setPractice(role) {
  S.practice = role; document.body.classList.toggle('practice', !!role);
  S.cf = { kicked: false, froze: false }; S.coachDone = false; S.coachI = -1;
  $('#coach').classList.remove('show'); $('#pr-box').classList.remove('on'); R.setTarget(null);
}
function coachStart() { S.cf = { kicked: false, froze: false }; S.coachDone = false; S.coachI = -1; $('#hint').classList.remove('show'); }
function practiceEvent(e, m) {
  if (e.k === 'kick' && e.name === S.you) S.cf.kicked = true;
  if (e.k === 'freeze') {
    if (e.name === S.you) showHint('<b>You are frozen!</b> Wait 8 seconds, or let your friend stand next to you and thaw you.<br>After a thaw you get a <b>5 second shield</b>.', 6000);
    else if (myRole(m) === 'defender') S.cf.froze = true;
  }
  if (e.k === 'unfreeze' && e.name === S.you) showHint('<b>Free!</b> The bubble around you is a shield: frisbees bounce off it for 5 seconds.', 5000);
}
function coachTick(V) {
  const box = $('#coach');
  if (!V.ready || !V.me || V.ph !== 'playing') { box.classList.remove('show'); R.setTarget(null); return; }
  const role = V.roles[V.me.tm], steps = STEPS[role]; if (!steps) return;
  let i = steps.findIndex((s) => !s.ok(V, V.me));
  if (i < 0) {                                              // everything done: show the finish box once
    box.classList.add('show', 'ok'); box.querySelector('.cs').textContent = 'DONE!'; box.querySelector('.ct').innerHTML = 'You know the basics. Keep playing or try the other role.'; R.setTarget(null);
    if (!S.coachDone) { S.coachDone = true; sfx.win(); setTimeout(() => practiceBox('goal'), 900); }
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
    goal: ['Well done!', role === 'striker' ? 'You can pick up stones and build the tower. Keep going until the tower stands, or try the Defender.' : 'You can aim and kick frisbees. Freeze all the Strikers for a Total Freeze, or try the Striker.', 'KEEP GOING'],
    built: ['Tower built!', 'You built all 7 stones, from 7 down to 1. Great job!', 'PRACTICE AGAIN'],
    freeze: ['Total Freeze!', role === 'defender' ? 'You froze every Striker. Great aim!' : 'Everyone on your team got frozen. Dodge the red-glow frisbees next time!', 'PRACTICE AGAIN'],
    over: ['Practice over', 'Try again, or switch roles.', 'PRACTICE AGAIN'],
  }[kind];
  $('#pr-title').textContent = T[0]; $('#pr-text').textContent = T[1];
  $('#pr-go').textContent = T[2]; $('#pr-go').dataset.kind = kind;
  $('#pr-other').textContent = other === 'striker' ? 'TRY STRIKER' : 'TRY DEFENDER'; $('#pr-other').dataset.role = other;
  if (gamePanel) setGamePanel(null);
  $('#pr-box').classList.add('on');
}
function practiceEnd(m) { R.setTarget(null); $('#coach').classList.remove('show'); setTimeout(() => practiceBox(m.reason === 'built' ? 'built' : m.reason === 'freeze' ? 'freeze' : 'over', m), 700); }
function startPractice(role) {
  const name = S.you || $('#in-create-name').value;
  if (S.you) send({ t: 'leave' });
  S.you = null; S.snaps = []; S.ph = '';
  send({ t: 'practice', role, name });
}
$('#btn-prac-s').onclick = () => { unlock(); sfx.click(); $('#err-create').textContent = ''; startPractice('striker'); };
$('#btn-prac-d').onclick = () => { unlock(); sfx.click(); $('#err-create').textContent = ''; startPractice('defender'); };
$('#pr-go').onclick = () => { sfx.click(); if ($('#pr-go').dataset.kind === 'goal') $('#pr-box').classList.remove('on'); else startPractice(S.practice); };
$('#pr-other').onclick = () => { sfx.click(); startPractice($('#pr-other').dataset.role); };
$('#pr-home').onclick = () => { sfx.click(); send({ t: 'leave' }); goHome(); };

// ------------------------------------------------------------------ menu screens
function bindEdit(inputId) {
  const inp = $('#' + inputId);
  inp.parentElement.querySelector('.pencil[data-edit]').addEventListener('click', () => { sfx.click(); inp.readOnly = false; inp.focus(); inp.select(); });
  inp.addEventListener('blur', () => { inp.readOnly = true; inp.value = inp.value.trim() || randomName(); });
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') inp.blur(); });
}
bindEdit('in-create-name'); bindEdit('in-join-name');
$('#in-create-name').value = randomName(); $('#in-join-name').value = randomName();
$('#in-join-code').addEventListener('input', () => { $('#err-join-code').textContent = ''; $('#in-join-code').parentElement.classList.remove('err'); });
$('#in-join-name').addEventListener('input', () => { $('#err-join-name').textContent = ''; $('#in-join-name').parentElement.classList.remove('err'); });
$('#btn-create').onclick = () => { unlock(); sfx.click(); $('#err-create').textContent = ''; send({ t: 'create', name: $('#in-create-name').value }); };
$('#btn-havecode').onclick = () => { unlock(); sfx.click(); show('s-join'); };
$('#btn-join-back').onclick = () => { sfx.click(); show('s-create'); };
$('#btn-copy').onclick = async () => { try { await navigator.clipboard.writeText($('#created-code').value); } catch { const i = $('#created-code'); i.readOnly = false; i.select(); document.execCommand('copy'); i.readOnly = true; } toast('Code copied!'); $('#toast span').style.background = '#1f9a52'; };
$('#btn-join-admin').onclick = () => { unlock(); sfx.click(); send({ t: 'join', name: S.pendingName, code: S.pendingCode }); };
$('#btn-join').onclick = () => {
  unlock(); sfx.click();
  $('#err-join-name').textContent = ''; $('#err-join-code').textContent = '';
  const code = $('#in-join-code').value.trim();
  if (!code) { $('#err-join-code').textContent = 'Enter the game code'; $('#in-join-code').parentElement.classList.add('err'); return; }
  send({ t: 'join', name: $('#in-join-name').value, code });
};
$('#in-join-code').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#btn-join').click(); });
$('#btn-switch').onclick = () => { sfx.click(); send({ t: 'switch' }); };
$('#btn-start').onclick = () => { sfx.click(); send({ t: 'start' }); };
$('#btn-bot').onclick = () => send({ t: 'addBot' });
$('#btn-next').onclick = () => { sfx.click(); send({ t: 'ready' }); $('#btn-next').style.display = 'none'; $('#re-wait').style.display = 'block'; };
$('#btn-again').onclick = () => { sfx.click(); send({ t: 'again' }); };
$('#btn-home').onclick = () => { sfx.click(); send({ t: 'leave' }); goHome(); };
if (params.get('code')) { $('#in-join-code').value = params.get('code').toUpperCase(); }
function goHome() {
  sessionStorage.removeItem('ss_sess'); S.you = null; S.ph = ''; S.snaps = []; S.team = null; S.admin = false; setPractice(null);
  $('#in-create-name').value = randomName(); $('#in-join-name').value = randomName();
  show(params.get('code') ? 's-join' : 's-create');
}

// ------------------------------------------------------------------ lobby
function headImg(team) { return `<img src="/assets/${team}/head.png" alt="">`; }
function renderLobby() {
  const L = S.lobby; if (!L) return;
  $('#lobby-code').textContent = L.code;
  for (const t of ['red', 'blue']) {
    const list = L.players.filter((p) => p.team === t);
    $('#cnt-' + t).textContent = `${list.length} / ${L.max}`;
    const rows = $('#rows-' + t); rows.innerHTML = '';
    const rh = list.length > 4 ? Math.floor((469 - 90 - 12 - 10 * (list.length - 1)) / list.length) : 79;
    list.forEach((p) => {
      const r = el('div', 'prow' + (p.name === S.you ? ' me' : ''), `<div class="av">${headImg(t)}</div><div class="nm">${esc(p.name)}</div>${p.admin ? '<div class="adm"><img src="/assets/icons/crown.png" alt="">Admin</div>' : ''}`);
      r.style.height = rh + 'px'; rows.appendChild(r);
    });
  }
  const isAdmin = !!(L.players.find((p) => p.name === S.you) || {}).admin;
  $('#btn-start').style.display = isAdmin ? 'block' : 'none'; $('#lobby-wait').style.display = isAdmin ? 'none' : 'block';
  tickLobby();
}
function tickLobby() {
  const L = S.lobby; if (!L || S.screen !== 's-lobby') return;
  const me = L.players.find((p) => p.name === S.you); if (!me) return;
  const left = Math.max(0, me.sw - (performance.now() - S.lobbyAt) / 1000);
  $('#sw-time').textContent = Math.ceil(left) + 's';
  $('#sw-arc').style.strokeDashoffset = String(100 - 100 * left / C.SWITCH_WINDOW);
  $('#btn-switch').disabled = left <= 0; $('#sw-ring').style.opacity = left <= 0 ? 0.55 : 1;
}
setInterval(tickLobby, 100);

// ------------------------------------------------------------------ round intro
const ROLE = {
  striker: { name: 'STRIKERS', desc: 'Build the tower,<br>big to small' },
  defender: { name: 'DEFENDERS', desc: 'Kick frisbees, stay<br>out of the circle' },
};
function sprite(src, css) { const i = new Image(); i.src = '/assets/' + src; i.style.cssText = css; return i; }
function renderIntro() {
  const m = S.intro; if (!m) return;
  $('#round-pill').textContent = `ROUND ${m.round} / ${m.rounds}`;
  const rb = $('#ribbon');
  rb.style.display = m.kind === 'first' ? 'none' : 'block';
  rb.innerHTML = m.kind === 'swap' ? '<i>⇄</i>TEAMS SWAP!' : '<i>🎲</i>PICKED BY CHANCE';
  for (const t of ['red', 'blue']) {
    const card = $('#rc-' + t), role = m.roles[t], art = card.querySelector('.art');
    card.querySelector('.rn').textContent = ROLE[role].name; card.querySelector('.rd').innerHTML = ROLE[role].desc;
    const rp = card.querySelector('.rp'); rp.style.display = m.kind === 'first' ? 'none' : 'block'; rp.innerHTML = `<i></i>${m.counts[t]} players`;
    art.innerHTML = '<div class="rays"></div>';
    if (role === 'striker') {
      art.appendChild(sprite(`${t}/idle.png`, 'left:50%;top:6px;height:340px;transform:translateX(-50%)'));
      art.appendChild(sprite('stones/s7.png', 'left:50%;top:176px;width:150px;transform:translateX(-50%)'));
    } else {
      art.appendChild(sprite(`${t}/kick.png`, 'left:50%;top:26px;height:262px;transform:translateX(-46%)'));
      art.appendChild(sprite('props/frisbee.png', 'left:12px;top:120px;width:128px;filter:drop-shadow(0 0 14px #6fe4ff) drop-shadow(0 0 6px #fff)'));
    }
  }
  const tw = $('#intro-tower'); tw.innerHTML = '';
  [[1, 46, 70], [2, 92, 84], [3, 140, 98], [4, 192, 114]].forEach(([n, top, w]) => tw.appendChild(sprite(`stones/s${n}.png`, `top:${top}px;width:${w}px;left:50%;transform:translateX(-50%)`)));
  // decoration: gold ring + loose stones + runners
  const mid = $('#intro-mid'); mid.querySelectorAll('.goldring,.ls').forEach((n) => n.remove());
  mid.insertBefore(el('div', 'goldring'), mid.firstChild);
  const run = $('#intro-runners'); run.innerHTML = '';
  const place = (src, css) => run.appendChild(sprite(src, css));
  place('stones/s2.png', 'left:580px;top:430px;width:78px');
  place('stones/s6.png', 'left:882px;top:440px;width:90px');
  place('stones/s3.png', 'left:610px;top:640px;width:100px;opacity:.9');
  place('props/frisbee.png', 'left:770px;top:690px;width:120px;filter:drop-shadow(0 0 12px #6fe4ff)');
  place('red/run2.png', 'left:520px;top:290px;height:210px');
  place('red/run1.png', 'left:540px;top:520px;height:290px');
  place('blue/run1.png', 'left:880px;top:270px;height:190px;transform:scaleX(-1)');
  place('blue/run2.png', 'left:770px;top:500px;height:290px;transform:scaleX(-1)');
}

// ------------------------------------------------------------------ round complete
function renderRoundEnd() {
  const m = S.roundEnd; if (!m) return;
  const r = m.res, role = S.team === r.strikerTeam ? 'striker' : 'defender';
  $('#re-title').textContent = `ROUND ${m.round} COMPLETE`;
  $('#re-stones').textContent = `${r.standing}/7`; $('#re-time').textContent = mmss(r.timeLeft);
  $('#re-frozen-l').textContent = role === 'striker' ? 'Teammates Frozen:' : 'Strikers Frozen:'; $('#re-frozen').textContent = r.frozen;
  $('#re-next').innerHTML = m.next === 'swap' ? `Next: Round ${m.round + 1} — teams swap <img src="/assets/icons/swap.png" style="height:34px;vertical-align:middle;margin-left:6px" alt="">` : `Next: Round ${m.round + 1} — picked by chance 🎲`;
  $('#btn-next').style.display = 'block'; $('#re-wait').style.display = 'none';
  for (const t of ['red', 'blue']) { const c = $('#re-' + t); c.innerHTML = `<img src="/assets/${t}/cheer.png" style="height:340px" alt="">`; }
}

// ------------------------------------------------------------------ final
function renderFinal() {
  const F = S.final; if (!F) return;
  const mine = S.team || 'red', opp = mine === 'red' ? 'blue' : 'red', win = F.winner === mine;
  document.body.classList.toggle('victory', win);
  $('#f-title').textContent = win ? 'VICTORY' : 'DEFEAT';
  const tn = F.winner.toUpperCase();
  $('#f-wins').textContent = F.why === 'team-left' ? `${tn} TEAM WINS · the other team left` : `${tn} TEAM WINS`;
  $('#f-wins').style.color = F.winner === 'red' ? '#ff6b7f' : '#7fc2ff';
  $('#f-sub').textContent = win ? 'Great job, champions!' : 'Good game! Try again';
  $('#f-trophy').style.filter = win ? 'drop-shadow(0 8px 10px rgba(0,0,0,.5))' : 'grayscale(1) brightness(1.25) drop-shadow(0 8px 10px rgba(0,0,0,.5))';
  const ico = (t) => t === 'red' ? '<img src="/assets/icons/chip_red.png" style="width:84px;height:84px" alt="">' : '<img src="/assets/icons/chip_blue.png" style="width:84px;height:84px" alt="">';
  $('#f-ico-l').innerHTML = ico(mine); $('#f-ico-r').innerHTML = ico(opp);
  $('#f-nm-l').textContent = mine.toUpperCase(); $('#f-nm-r').textContent = opp.toUpperCase();
  $('#f-pt-l').textContent = F.totals[mine]; $('#f-pt-r').textContent = F.totals[opp];
  $('#f-score .l .pt').style.color = mine === 'red' ? '#ff6b88' : '#9fe0ff'; $('#f-score .r .pt').style.color = opp === 'red' ? '#ff6b88' : '#9fe0ff';
  $('#f-th-l').textContent = mine === 'red' ? 'Red' : 'Blue'; $('#f-th-r').textContent = opp === 'red' ? 'Red' : 'Blue';
  $('#f-th-l').style.color = mine === 'red' ? '#ff7d93' : '#9fe0ff'; $('#f-th-r').style.color = opp === 'red' ? '#ff7d93' : '#9fe0ff';
  $('#f-body').innerHTML = F.rounds.map((r, i) => `<tr><td>Round ${i + 1}</td><td>${r[mine]}</td><td>${r[opp]}</td></tr>`).join('');
  const roster = (t, col) => `<div class="hd"><i class="person" style="--c:${col}"></i>${F.rosters[t].length} players</div><div class="list ${t}">${F.rosters[t].slice(0, 6).map((p) => `<div class="pl"><div class="av">${headImg(t)}</div>${esc(p.name)}</div>`).join('')}</div>`;
  $('#f-ros-l').innerHTML = roster(mine, mine === 'red' ? '#ff6f84' : '#4a98f5'); $('#f-ros-r').innerHTML = roster(opp, opp === 'red' ? '#ff6f84' : '#4a98f5');
  const crowd = (id, t, pose) => {
    const c = $(id); c.innerHTML = ''; const n = Math.min(5, Math.max(2, F.rosters[t].length));
    for (let i = 0; i < n; i++) { const p = pose === 'sad' && i % 2 ? 'crouch' : pose; const im = sprite(`${t}/${p}.png`, `left:${12 + i * (300 / n)}px;height:${p === 'crouch' ? 215 : 255 - (i % 2) * 22}px;z-index:${i % 2 ? 1 : 2}`); c.appendChild(im); }
  };
  crowd('#f-crowd-l', mine, win ? 'cheer' : 'sad'); crowd('#f-crowd-r', opp, win ? 'sad' : 'cheer');
}

// ------------------------------------------------------------------ boot + main loop
const blockGameInput = initInput({ zone: $('#joyzone'), joystick: $('#joystick'), knob: $('#knob'), btnKick: $('#btn-kick'), btnAction: $('#btn-action'), onFirst: unlock });
const camera = initCamera({ stage, arena: cv, panZone: $('#camera-zone'), joyzone: $('#joyzone'), map: $('#camera-map'), home: $('#camera-home'),
  canPan: () => S.screen === 'game' && S.ph === 'playing' && !gamePanel });

// Input goes to the server AT ONCE when a button / the stick starts, stops or changes (small stick wiggles: at most every 33 ms).
// Every message has a number (q): the server tells us the last number it got, so our prediction can be corrected exactly.
let lastIn = null, lastSent = 0;
function sendInput(force = false) {
  if (S.ph !== 'playing' || !S.ws || S.ws.readyState !== 1) return;
  const rnd2 = (v) => Math.round(v * 100) / 100, cur = { mx: rnd2(Input.mx), my: rnd2(Input.my), act: Input.act, kick: Input.kick }, now = performance.now();
  const zero = (o) => o.mx === 0 && o.my === 0;
  const same = !!lastIn && cur.mx === lastIn.mx && cur.my === lastIn.my && cur.act === lastIn.act && cur.kick === lastIn.kick;
  const big = !lastIn || cur.act !== lastIn.act || cur.kick !== lastIn.kick || zero(cur) !== zero(lastIn);
  if (same && !force && now - lastSent < 400) return;                 // nothing new (a "still here" message every 0.4 s)
  if (!same && !big && !force && now - lastSent < 33) return;         // tiny stick change: wait for the 33 ms timer
  localAdvance(now / 1000);                                            // walk up to this very moment with the OLD input
  const q = noteSent(cur, now / 1000);
  send({ t: 'in', ...cur, q }); lastIn = cur; lastSent = now;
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
  const sn = S.snaps[S.snaps.length - 1]; if (!sn || S.ph !== 'playing') { L.kick = false; L.charge = 0; return clock(performance.now() / 1000); }
  const me = sn.p.find((p) => p.n === S.you); if (!me || me.fz > 0) { L.kick = false; L.charge = 0; return clock(performance.now() / 1000); }
  const env = envOf(sn, me); Input.defender = !env.striker;
  if (!env.striker && Input.kick) {
    if (!L.kick) { L.kick = true; L.charge = 0; L.aim = hyp(P.x, P.y) > 0.1 ? Math.atan2(-P.y, -P.x) : P.aim; }
    L.charge = Math.min(1, L.charge + dt / C.CHARGE_T);
    if (hyp(Input.mx, Input.my) > 0.25) L.aim = Math.atan2(Input.my, Input.mx);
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
    const V = view();
    const c = camera.update(V); setCam(c.x, c.y);
    R.draw(V, ms / 1000); R.overlay(V, ms / 1000, dt); updateHud(V);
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
loadAssets((p) => { $('#conn').style.display = 'block'; $('#conn').textContent = `Loading… ${Math.round(p * 100)}%`; }).then(() => {
  $('#conn').style.display = 'none'; $('#conn').textContent = 'Connecting…';
  if (MISSING.length) { console.warn('missing pictures', MISSING); toast('Some pictures did not load'); }
  if (params.get('code')) show('s-join'); else show('s-create');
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
  addEventListener('appinstalled', () => { btn.style.display = 'none'; say('Installed! Open Seven Stone from your home screen.'); });
  btn.addEventListener('click', async () => {
    sfx.click();
    if (ev) { ev.prompt(); try { await ev.userChoice; } catch { } ev = null; }
    else if (ios) say('Tap the Share button, then "Add to Home Screen".');
    else say('Open the browser menu (three dots), then tap "Install app" or "Add to Home screen".');
  });
}
