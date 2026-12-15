import { C } from '/shared/constants.js';
import { Renderer, loadAssets, IMG, setCam, camFor, MISSING } from './render.js';
import { P, resetPred, noteSent, stepLocal, reconcile, followServer, clock } from './predict.js';
import { Input, initInput, setStageScale } from './input.js';
import { sfx, unlock } from './sfx.js';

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
  prevCount: 0, pendingName: '', reconnect: 0,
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
  S.screen = id;
  $$('.screen').forEach((s) => s.classList.toggle('on', s.id === id));
  document.body.classList.toggle('ingame', id === 'game');
  if (id !== 'game') document.body.classList.remove('cd');
}

// ------------------------------------------------------------------ layout
let scaleK = 1;
function fit() {
  const sw = innerWidth, sh = innerHeight, k = Math.min(sw / 1536, sh / 864);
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
      sessionStorage.setItem('ss_sess', JSON.stringify({ name: m.you, code: m.code })); break;
    case 'lobby': S.lobby = m; S.lobbyAt = performance.now(); S.ph = 'lobby'; { const me = m.players.find((p) => p.name === S.you); if (me) { S.team = me.team; S.admin = me.admin; } }
      if (S.screen !== 's-lobby') show('s-lobby'); renderLobby(); break;
    case 'error': onError(m); break;
    case 'intro': S.intro = m; S.ph = 'intro'; S.snaps = []; resetPred(); S.lastEv = -1; S.flyDur = {}; renderIntro(); show('s-intro'); sfx.click(); break;
    case 's': onSnap(m); break;
    case 'ending': onEnding(m); break;
    case 'roundEnd': S.roundEnd = m; if (S.ph === 'roundEnd' || true) { S.ph = 'roundEnd'; renderRoundEnd(); show('s-roundend'); } break;
    case 'final': S.final = m; S.ph = 'final'; renderFinal(); show('s-final'); (m.winner === S.team ? sfx.win : sfx.end)(); break;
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
  if (S.ph === 'final' || S.ph === 'lobby') return;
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
  if (ph === 'countdown') { show('game'); document.body.classList.add('cd'); $('#endtext').classList.remove('show'); S.cdLast = 99; buildCountdownHud(m); return; }
  if (ph === 'playing') { show('game'); document.body.classList.remove('cd'); sfx.go(); S.wxLast = ''; resetPred(); syncMe(m, 0.033); lastIn = null; sendInput(true); return; }
  if (ph === 'ending') { show('game'); document.body.classList.remove('cd'); return; }
  if (ph === 'roundEnd') { if (S.roundEnd) { renderRoundEnd(); show('s-roundend'); } return; }
}

function myRole(m) { return m && S.team ? m.roles[S.team] : null; }

function onEvent(e, m) {
  switch (e.k) {
    case 'kick': sfx.kick(); break;
    case 'freeze': R.burst(e.x, e.y, 18); sfx.freeze(); break;
    case 'unfreeze': R.burst(e.x, e.y, 8, ['#fff', '#9fe8ff']); sfx.thaw(); break;
    case 'thaw': R.burst(e.x, e.y, 16, ['#fff', '#9fe8ff', '#29b6f6']); sfx.thaw(); break;
    case 'pickup': sfx.pickup(); break;
    case 'drop': sfx.drop(); R.dust(e.x, e.y); break;
    case 'place': sfx.place(); R.dust(0, 0.3); break;
    case 'takeoff': sfx.pickup(); break;
    case 'block': R.burst(e.x, e.y - 0.5, 6, ['#fff', '#bff4ff']); sfx.block(); break;
    case 'collapse': sfx.collapse(); R.dust(0, 0); R.dust(0.5, 0); if (e.v !== 2) R.doShake(1); R.burst(0, 0, 24, ['#d8d2c4', '#a39b8c', '#fff']); break;
    case 'plus': if (myRole(m) === 'defender') R.addPop('+' + e.v, 0, 0); break;
  }
}

function onEnding(m) {
  const t = $('#endtext');
  t.className = '';
  t.textContent = m.reason === 'built' ? 'TOWER BUILT!' : m.reason === 'freeze' ? 'TOTAL FREEZE!' : "TIME'S UP!";
  if (m.reason === 'freeze') t.classList.add('freeze');
  void t.offsetWidth; t.classList.add('show');
  sfx.end();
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
  const frisbees = cur.fr.map((f, i) => { const q = a.fr[i] || f; return { x: lerp(q.x, f.x, t), y: lerp(q.y, f.y, t), vx: f.vx, vy: f.vy, sk: f.sk }; });
  const stones = cur.st.map((s) => {
    if (s.fl > 0 && !S.flyDur[s.n]) S.flyDur[s.n] = Math.max(0.6, s.fl);
    if (s.fl <= 0) delete S.flyDur[s.n];
    return { n: s.n, x: s.x, y: s.y, fl: s.fl, dur: S.flyDur[s.n] || 0.7, y2: s.y };
  });
  const me = players.find((p) => p.n === S.you) || null;
  if (me && last.ph === 'playing' && P.ok && me.fz <= 0) { me.x = P.x; me.y = P.y; me.f = L.kick ? L.aim : P.face; me.mv = P.mv ? 1 : 0; me.kh = L.kick ? 1 : 0; me.ch = L.charge; }   // predicted: stops the moment you let go
  else if (me) { P.x = me.x; P.y = me.y; }
  return { ready: true, local: { kick: L.kick, aim: L.aim, charge: L.charge }, ph: last.ph, time: last.time, pt: last.pt, tower: last.tw, wx: last.wx, puddles: last.pd, roles: last.roles, sc: last.sc, why: last.why, players, frisbees, stones, me };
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
  if (!V.ready) return;
  const critical = V.ph === 'playing' && V.time <= 10;
  setText('#clock-time', mmss(V.time)); setText('#bar-time', mmss(V.time));
  $('#clock').classList.toggle('red', critical); $('#clock').classList.toggle('pulse', critical);
  const clockImg = $('#clock img'); if (clockImg) clockImg.style.filter = critical ? 'hue-rotate(-20deg) saturate(2)' : '';
  if (V.ph === 'countdown') {
    const n = Math.max(1, Math.ceil(V.pt));
    if (S.cdLast !== n) { S.cdLast = n; $('#cd-num').textContent = n; sfx.tick(); $('#cd-num').style.animation = 'none'; void $('#cd-num').offsetWidth; $('#cd-num').style.animation = 'pop .45s cubic-bezier(.2,1.6,.4,1)'; }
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
  if (S.lblLast !== txt) { S.lblLast = txt; lab.textContent = txt; lab.classList.toggle('show', !!txt); }
  ab.classList.toggle('hot', !!(me && me.j > 0 && me.pr === 0 && V.ph === 'playing'));
  kb.classList.toggle('off', me && me.fz > 0);
}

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
  sessionStorage.removeItem('ss_sess'); S.you = null; S.ph = ''; S.snaps = []; S.team = null; S.admin = false;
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
initInput({ joystick: $('#joystick'), knob: $('#knob'), btnKick: $('#btn-kick'), btnAction: $('#btn-action'), onFirst: unlock });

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
  const env = envOf(sn, me);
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
    if (V.ready) { const c = camFor(V.me ? V.me.x : 0, V.me ? V.me.y : 0); setCam(c.x, c.y); }
    R.draw(V, ms / 1000); R.overlay(V, ms / 1000, dt); updateHud(V);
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
