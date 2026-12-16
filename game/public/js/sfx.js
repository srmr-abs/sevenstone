// Seven Stone sound engine. Recorded sounds (CC0, public/assets/audio, see CREDITS.txt) are layered with Web Audio synthesis:
//  - every effect = a real recorded hit (random variant, random pitch) + synthesized body / sparkle / whoosh, so it never sounds the same twice
//  (the music and the rest are synthesized)
//  - layered effects (thump + snap + whoosh + sparkle), an icy reverb, stereo pan / distance for sounds in the arena
//  - musical rewards: every stone placed on the tower plays the next note of a scale
//  - reactive music: calm menu loop, driving play loop, tense loop (last 30 s, weather, tower about to stand)
//  - ambient wind / rain, footsteps, a rising charge tone while KICK is held, danger beeps, muffled music when frozen
let ctx = null, muted = localStorage.getItem('ss_mute') === '1';
let master, comp, sfxBus, musBus, musLP, revSend, noiseBuf;
let pendingMusic = null, listenerX = 0, listenerY = 0, duckG = null, samplesReady = null;
const SMP = {};                                      // name -> [AudioBuffer, ...]

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const rnd = (a, b) => a + Math.random() * (b - a);
const PENT = [72, 74, 76, 79, 81, 84, 88];           // C major pentatonic: the tower plays it from the 1st to the 7th stone

function init() {
  if (ctx) return;
  ctx = window.__sfxCtx || new (window.AudioContext || window.webkitAudioContext)();      // __sfxCtx: tests render into an OfflineAudioContext
  // no compressor (Chrome's one squashes short sounds): a soft tanh clipper at the end keeps loud overlaps from ever clipping
  const curve = new Float32Array(2049); for (let i = 0; i < curve.length; i++) { const x = i / 1024 - 1; curve[i] = 0.93 * Math.tanh(x * 1.3) / Math.tanh(1.3); }
  comp = ctx.createWaveShaper(); comp.curve = curve; comp.oversample = '2x'; comp.connect(ctx.destination);
  master = ctx.createGain(); master.gain.value = muted ? 0 : 1; master.connect(comp);
  sfxBus = ctx.createGain(); sfxBus.gain.value = 0.8; sfxBus.connect(master);
  musLP = ctx.createBiquadFilter(); musLP.type = 'lowpass'; musLP.frequency.value = 18000; duckG = ctx.createGain(); musLP.connect(duckG); duckG.connect(master);
  musBus = ctx.createGain(); musBus.gain.value = 0; musBus.connect(musLP);
  // icy reverb: a decaying, slightly bright noise impulse
  const len = Math.floor(ctx.sampleRate * 2.0), imp = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = imp.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
  const conv = ctx.createConvolver(); conv.buffer = imp; const rg = ctx.createGain(); rg.gain.value = 0.55;
  revSend = ctx.createGain(); revSend.connect(conv); conv.connect(rg); rg.connect(master);
  // one second of white noise, reused by every noise voice
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const nd = noiseBuf.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  samplesReady = loadSamples();
  if (pendingMusic) { const m = pendingMusic; pendingMusic = null; musicMode(m); }
}
export function unlock() {
  try { init(); if (ctx && ctx.state === 'suspended') { const r = ctx.resume(); if (r && r.catch) r.catch(() => { }); } } catch { }
}
export function setMuted(m) {
  muted = m; localStorage.setItem('ss_mute', m ? '1' : '0');
  if (ctx) master.gain.setTargetAtTime(m ? 0 : 1, ctx.currentTime, 0.03);
}
export function isMuted() { return muted; }
document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend(); else ctx.resume(); });   // silence in the background

// ---------------------------------------------------------------- recorded samples
async function loadSamples() {
  const base = '/assets/audio/';
  try {
    const man = await (await fetch(base + 'manifest.json')).json();
    await Promise.all(Object.entries(man).map(async ([k, files]) => {
      SMP[k] = (await Promise.all(files.map(async (f) => { try { return await ctx.decodeAudioData(await (await fetch(base + f)).arrayBuffer()); } catch { return null; } }))).filter(Boolean);
    }));
  } catch (e) { console.warn('sound samples not loaded (synth only)', e); }
}
const lastPick = {};
// play one recorded sound: random variant (never the same twice in a row), random pitch (+-jit), optional delay / reverb
function smp(o, name, { v = 1, rate = 1, jit = 0.07, t = 0, rev = 0, lp = 0, bus = null } = {}) {
  if (!ctx || muted) return;
  const list = SMP[name]; if (!list || !list.length) return;
  let i = Math.floor(Math.random() * list.length); if (list.length > 1 && i === lastPick[name]) i = (i + 1) % list.length; lastPick[name] = i;
  const src = ctx.createBufferSource(), g = ctx.createGain();
  src.buffer = list[i]; src.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * jit); g.gain.value = v * o.v;
  let n = src; if (lp) { const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = lp; src.connect(fl); n = fl; }
  n.connect(g); out(g, o, bus, rev); src.start(ctx.currentTime + t + 0.003);
}
const has = (k) => !!(SMP[k] && SMP[k].length);
// push the music down for a moment so a big sound is heard clearly (depth 0..1 = remaining music volume)
function duck(depth = 0.35, hold = 0.5) {
  if (!ctx || !duckG) return; const t = ctx.currentTime, g = duckG.gain;
  g.cancelScheduledValues(t); g.setTargetAtTime(depth, t, 0.02); g.setTargetAtTime(1, t + hold, 0.3);
}

// ---------------------------------------------------------------- voices
const here = { v: 1, pan: 0 };
function spat(at) {                                   // volume + pan of a sound at a place in the arena, heard from the player
  if (!at || at.x === undefined) return here;
  const dx = at.x - listenerX, dy = at.y - listenerY, d = Math.hypot(dx, dy);
  return { v: Math.max(0.22, 1 / (1 + d / 14)), pan: Math.max(-0.8, Math.min(0.8, dx / 16)) };
}
function out(node, o, bus, rev) {
  let n = node;
  if (o.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = o.pan; node.connect(p); n = p; }
  n.connect(bus || sfxBus);
  if (rev) { const s = ctx.createGain(); s.gain.value = rev; n.connect(s); s.connect(revSend); }
}
// one oscillator note with an envelope: attack a, exponential decay to d
function voice(o, { type = 'sine', f, t = 0, d = 0.2, v = 0.2, a = 0.004, to = 0, lp = 0, det = 0, rev = 0, bus = null }) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + t + 0.005, os = ctx.createOscillator(), g = ctx.createGain();
  os.type = type; os.frequency.setValueAtTime(f, t0); if (to) os.frequency.exponentialRampToValueAtTime(to, t0 + d); if (det) os.detune.value = det;
  g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(Math.max(0.0002, v * o.v), t0 + a); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
  let n = os; if (lp) { const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = lp; os.connect(fl); n = fl; }
  n.connect(g); out(g, o, bus, rev); os.start(t0); os.stop(t0 + d + 0.05);
}
// filtered noise burst, optionally sweeping its filter from f to `to`
function nz(o, { type = 'bandpass', f = 2000, to = 0, q = 1, t = 0, d = 0.1, v = 0.2, a = 0.003, rev = 0, bus = null }) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + t + 0.005, s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf; fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f, t0); if (to) fl.frequency.exponentialRampToValueAtTime(to, t0 + d);
  g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(Math.max(0.0002, v * o.v), t0 + a); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
  s.connect(fl); fl.connect(g); out(g, o, bus, rev); s.start(t0, Math.random() * 1.5); s.stop(t0 + d + 0.05);
}
// FM bell: a glassy, ringing tone
function bell(o, f, { t = 0, d = 0.8, v = 0.2, ratio = 3.5, rev = 0.35, bus = null } = {}) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + t + 0.005, c = ctx.createOscillator(), m = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain();
  c.type = 'sine'; m.type = 'sine'; c.frequency.value = f; m.frequency.value = f * ratio;
  mg.gain.setValueAtTime(f * 1.6, t0); mg.gain.exponentialRampToValueAtTime(f * 0.05, t0 + d * 0.7);
  g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(Math.max(0.0002, v * o.v), t0 + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
  m.connect(mg); mg.connect(c.frequency); c.connect(g); out(g, o, bus, rev);
  c.start(t0); m.start(t0); c.stop(t0 + d + 0.05); m.stop(t0 + d + 0.05);
}
const thump = (o, t = 0, v = 0.5, f = 150, to = 45, d = 0.22) => voice(o, { f, to, t, d, v });
const sparkle = (o, t = 0, n = 6, base = 84, v = 0.08, gap = 0.055) => { for (let i = 0; i < n; i++) bell(o, mtof(base + PENT[i % 5] - 72 + Math.floor(i / 5) * 12), { t: t + i * gap, d: 0.5, v, rev: 0.5 }); };
const clack = (o, t = 0, v = 0.3) => { nz(o, { f: rnd(1800, 2600), q: 1.5, t, d: 0.03, v }); voice(o, { f: 210, to: 95, t, d: 0.07, v: v * 0.8 }); };


// ---------------------------------------------------------------- crowd: cheers, applause, party sounds
// Kept bright and playful on purpose: kids' "yay!" (short, high, breathy), whistles, party poppers and lots of clapping.
// (Low, long, vibrato voices sounded like a ghostly choir, so there are none.)
// one excited "yay": a breathy voice (saw + noise) through two vowel filters, short, pitch jumping up then easing off
function yay(o, { t = 0, f = 450, d = 0.34, v = 0.1 }) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + t + 0.005, os = ctx.createOscillator(), ns = ctx.createBufferSource(), og = ctx.createGain(), ng = ctx.createGain(), g = ctx.createGain();
  os.type = 'sawtooth'; os.frequency.setValueAtTime(f * 0.9, t0); os.frequency.exponentialRampToValueAtTime(f * 1.22, t0 + d * 0.3); os.frequency.exponentialRampToValueAtTime(f * 1.02, t0 + d);
  ns.buffer = noiseBuf; og.gain.value = 0.55; ng.gain.value = 0.9;
  g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(Math.max(0.0002, v * o.v), t0 + 0.03); g.gain.setTargetAtTime(0.0001, t0 + d * 0.35, d * 0.22);
  [[700, 2300, 1], [1900, 3000, 0.7]].forEach(([f1, f2, w]) => {                 // "ah" opening into "ay"
    const bp = ctx.createBiquadFilter(), fg = ctx.createGain(); bp.type = 'bandpass'; bp.Q.value = 2.2; fg.gain.value = w * 2.4;
    bp.frequency.setValueAtTime(f1, t0); bp.frequency.linearRampToValueAtTime(f1 * 1.15 + (f2 - f1) * 0.15, t0 + d * 0.8); os.connect(og); og.connect(bp); ns.connect(ng); ng.connect(bp); bp.connect(fg); fg.connect(g);
  });
  out(g, o, null, 0.3); os.start(t0); ns.start(t0, Math.random()); os.stop(t0 + d + 0.3); ns.stop(t0 + d + 0.3);
}
// applause: random little claps, getting denser then fading
function claps(t, dur, v = 0.1) {
  const n = Math.round(dur * 18);
  for (let i = 0; i < n; i++) { const x = i / n, at = t + x * dur, env = Math.sin(Math.PI * Math.min(1, x * 1.15)); nz({ v: 1, pan: rnd(-0.7, 0.7) }, { f: rnd(1100, 2800), q: 0.9, t: at + rnd(0, 0.04), d: 0.03, v: v * (0.35 + 0.65 * env) * rnd(0.5, 1), rev: 0.25 }); }
}
// a happy whistle: a sine that swoops up, with a little flutter
function whistle(o, t = 0, f = 2300, v = 0.05) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + t + 0.005, os = ctx.createOscillator(), lf = ctx.createOscillator(), lg = ctx.createGain(), g = ctx.createGain();
  os.type = 'sine'; os.frequency.setValueAtTime(f, t0); os.frequency.exponentialRampToValueAtTime(f * 1.5, t0 + 0.22); os.frequency.setTargetAtTime(f * 1.35, t0 + 0.24, 0.1);
  lf.frequency.value = 28; lg.gain.value = 30; lf.connect(lg); lg.connect(os.frequency);
  g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(v * o.v, t0 + 0.03); g.gain.setTargetAtTime(0.0001, t0 + 0.3, 0.07);
  os.connect(g); out(g, o, null, 0.4); os.start(t0); lf.start(t0); os.stop(t0 + 0.8); lf.stop(t0 + 0.8);
}
// party popper: a pop, then confetti falling as a fizz of noise
function popper(o, t = 0, v = 0.3) { nz(o, { type: 'highpass', f: 1500, t, d: 0.05, v, a: 0.001 }); thump(o, t, v * 0.8, 260, 90, 0.08); nz(o, { type: 'highpass', f: 5000, t: t + 0.04, d: 0.5, v: v * 0.25, a: 0.02, rev: 0.4 }); }
// a happy crowd: many short "yay!"s at staggered times, claps, a crowd rush, a whistle. size 0.5 small .. 2 huge
function cheer(size = 1, t = 0) {
  const n = Math.round(5 + 4 * size);
  for (let i = 0; i < n; i++) yay({ v: 1, pan: rnd(-0.7, 0.7) }, { t: t + rnd(0, 0.28 + 0.1 * size), f: rnd(340, 640), d: rnd(0.26, 0.4) + 0.05 * size, v: 0.1 });
  nz(here, { type: 'bandpass', f: 1800, to: 2800, q: 0.5, t, d: 0.5 + 0.3 * size, a: 0.08, v: 0.05 * size, rev: 0.4 });
  claps(t + 0.05, 0.7 + 0.6 * size, 0.07 + 0.03 * size);
  if (size >= 0.9) whistle({ v: 1, pan: rnd(-0.4, 0.4) }, t + 0.05, rnd(2000, 2600));
  if (size >= 1.5) { popper(here, t, 0.3); whistle({ v: 1, pan: rnd(-0.4, 0.4) }, t + 0.3, rnd(2200, 2800)); }
}
// "oh no": a cartoon "wah wah wah waaah" (muted trumpet), gentle and funny rather than sad or scary
function aww(t = 0) {
  [[392, 0.0, 0.2], [370, 0.24, 0.2], [349, 0.48, 0.2], [311, 0.72, 0.7]].forEach(([f, dt, d], i) => {
    const o = { v: 1, pan: 0 }; voice(o, { type: 'sawtooth', f, to: i === 3 ? f * 0.9 : f, t: t + dt, d, v: 0.09, a: 0.02, lp: 900 + (i === 3 ? 0 : 500), rev: 0.25, det: 4 });
    voice(o, { type: 'square', f: f / 2, t: t + dt, d, v: 0.03, a: 0.02, lp: 700 });
  });
}

// ---------------------------------------------------------------- sound effects
const FX = {
  click: () => { if (has('click')) smp(here, 'click', { v: 1.6 }); else voice(here, { f: 1000, to: 1700, d: 0.06, v: 0.22 }); },
  deny: () => { smp(here, 'error', { v: 0.55, rate: 1.15 }); if (!has('error')) voice(here, { type: 'square', f: 300, to: 200, d: 0.15, v: 0.15, lp: 1500 }); },   // "that needs holding / does not work"
  tick: (n) => {                                      // 3 - 2 - 1: a rising three-note count
    const hi = n === 1;
    if (has('bong')) smp(here, 'bong', { v: 0.85, rate: hi ? 1.5 : n === 2 ? 1.2 : 1, jit: 0 }); else voice(here, { type: 'triangle', f: hi ? 1175 : 880, d: 0.12, v: 0.3 });
    voice(here, { type: 'triangle', f: [0, 1175, 988, 784][n] || 784, d: 0.16, v: 0.16, rev: 0.25 });
    if (hi) { smp(here, 'confirm', { v: 0.5, rate: 1.2 }); bell(here, 1760, { t: 0.02, d: 0.6, v: 0.08 }); }
  },
  go: () => {                                         // GO!: power-up sweep + whoosh + bright chord stab + bell + sub hit
    smp(here, 'powerUp', { v: 0.7, jit: 0.02 }); duck(0.3, 1.0);
    nz(here, { f: 300, to: 6000, q: 0.8, d: 0.55, a: 0.12, v: 0.22, rev: 0.3 });
    [60, 64, 67, 72].forEach((m, i) => voice(here, { type: 'sawtooth', f: mtof(m), t: 0.14, d: 0.55, v: 0.06, lp: 2600, det: i * 4, rev: 0.3 }));
    bell(here, mtof(96), { t: 0.14, d: 1.2, v: 0.12, rev: 0.5 }); thump(here, 0.14, 0.5, 110, 38, 0.4); smp(here, 'thump', { v: 0.8, t: 0.14, rate: 0.8 });
  },
  kick: (at) => {                                     // at.v = kick power 0..10: a hard kick adds a punch and a long whoosh
    const o = spat(at), pw = Math.max(0, Math.min(10, at && at.v !== undefined ? at.v : 5)) / 10;
    smp(o, 'thump', { v: 0.7 + 0.3 * pw, rate: 1.1 - 0.25 * pw }); smp(o, 'tin', { v: 0.35 + 0.3 * pw, rate: 0.85 + 0.25 * pw, t: 0.004 });
    if (pw > 0.55) smp(o, 'punch', { v: 0.25 + 0.4 * pw, rate: 1.1 });
    if (!has('thump')) { thump(o, 0, 0.55, 190, 55, 0.18); nz(o, { f: 1900, q: 1.2, d: 0.06, v: 0.4 }); }
    nz(o, { f: 600 + 400 * pw, to: 3000 + 2500 * pw, q: 1.5, t: 0.02, d: 0.25 + 0.3 * pw, a: 0.05, v: 0.1 + 0.1 * pw, rev: 0.2 });
    voice(o, { type: 'triangle', f: 1300 + 600 * pw, to: 700, t: 0.04, d: 0.3, v: 0.04, rev: 0.2 });
  },
  freeze: (at) => {                                   // glass shatter + ice crystals + deep thud
    const o = spat(at); smp(o, 'glassHeavy', { v: 0.95 }); smp(o, 'glassMed', { v: 0.6, t: 0.04, rate: 1.1 }); smp(o, 'punchHeavy', { v: 0.55, rate: 0.9 }); duck(0.4, 0.8);
    for (let i = 0; i < 6; i++) nz(o, { type: 'highpass', f: rnd(2800, 5200), t: 0.03 + i * rnd(0.02, 0.06), d: 0.02, v: 0.22 });
    [2093, 2637, 3136].forEach((f, i) => bell(o, f, { t: 0.05 + i * 0.04, d: 0.9, v: 0.07, rev: 0.6 }));
    voice(o, { f: 1300, to: 220, d: 0.55, v: 0.08, rev: 0.3 }); if (!has('glassHeavy')) thump(o, 0, 0.5, 130, 45, 0.3);
    cheer(1, 0.12);                                   // the crowd goes wild
  },
  unfreeze: (at) => { const o = spat(at); smp(o, 'glassUI', { v: 0.7, rate: 1.3 }); smp(o, 'glassLight', { v: 0.45, t: 0.05, rate: 1.2 }); nz(o, { type: 'lowpass', f: 600, to: 5000, d: 0.5, a: 0.1, v: 0.1, rev: 0.4 }); sparkle(o, 0.04, 7, 84, 0.08); voice(o, { f: 300, to: 900, d: 0.14, v: 0.1 }); voice(o, { f: 450, to: 1200, t: 0.1, d: 0.14, v: 0.1 }); },
  thaw: (at) => { const o = spat(at); FX.unfreeze(at); cheer(0.7, 0.15); smp(o, 'confirm', { v: 0.6, t: 0.1, rate: 1.05 }); [60, 64, 67].forEach((m) => voice(o, { type: 'triangle', f: mtof(m + 12), t: 0.1, d: 0.7, v: 0.06, rev: 0.4 })); },
  pickup: (n = 4, at) => {
    const o = spat(at), b = PENT[(Math.max(1, Math.min(7, n)) - 1) % 7] - 12; smp(o, 'generic', { v: 0.55, rate: 1.25 }); smp(o, 'step', { v: 0.3, rate: 1.2, t: 0.01 });
    voice(o, { type: 'triangle', f: mtof(b), d: 0.12, v: 0.16, rev: 0.15 }); voice(o, { type: 'triangle', f: mtof(b + 7), t: 0.07, d: 0.18, v: 0.14, rev: 0.2 });
  },
  drop: (at) => { const o = spat(at); smp(o, 'thudHeavy', { v: 0.7, rate: 1.15 }); smp(o, 'generic', { v: 0.4, rate: 0.8, t: 0.02 }); smp(o, 'step', { v: 0.3, rate: 0.8, t: 0.03 }); if (!has('thudHeavy')) thump(o, 0, 0.4, 150, 60, 0.14); },
  place: (n = 7, at) => {                             // stone on stone, then the next note of the scale: the tower "sings" as it grows
    const o = spat(at), idx = Math.max(0, Math.min(6, 7 - n)); smp(o, 'stone', { v: 0.85, rate: 1.1 }); smp(o, 'thump', { v: 0.5, rate: 0.9 }); if (!has('stone')) clack(o, 0, 0.35);
    bell(o, mtof(PENT[idx]), { t: 0.05, d: 0.95, v: 0.2, rev: 0.45 }); bell(o, mtof(PENT[idx] + 12), { t: 0.05, d: 0.5, v: 0.05 });
    cheer(n === 1 ? 2 : 0.55 + 0.1 * (7 - n), 0.1);   // each stone gets a cheer, louder as the tower grows
    if (n === 1) { duck(0.4, 1.2); claps(0.6, 2.2, 0.12); smp(o, 'confirm', { v: 0.7, t: 0.15, rate: 0.9 }); [72, 76, 79, 84].forEach((m, i) => voice(o, { type: 'triangle', f: mtof(m), t: 0.2, d: 1.2, v: 0.09, rev: 0.5, det: i * 3 })); sparkle(o, 0.25, 8, 88, 0.08); }
  },
  takeoff: (at) => { const o = spat(at); smp(o, 'generic', { v: 0.6, rate: 0.9 }); smp(o, 'stone', { v: 0.35, rate: 1.2, t: 0.02 }); voice(o, { f: 900, to: 380, d: 0.14, v: 0.1 }); if (!has('generic')) clack(o, 0.05, 0.2); },
  collapse: (small) => {                              // small = the scatter at the start of the round
    if (!small) {
      duck(0.3, 1.2); aww(0.25); smp(here, 'punchHeavy', { v: 1, rate: 0.7 }); smp(here, 'plank', { v: 0.8, t: 0.05, rate: 0.8 }); thump(here, 0, 0.6, 120, 26, 0.9);
      nz(here, { type: 'lowpass', f: 900, to: 100, d: 1.3, a: 0.02, v: 0.35 }); voice(here, { type: 'sawtooth', f: 280, to: 70, d: 0.7, v: 0.07, lp: 700 });
      for (let i = 0; i < 9; i++) smp(here, 'stone', { v: rnd(0.25, 0.6), rate: rnd(0.65, 1.15), t: rnd(0.08, 1.3), jit: 0.12 });
      for (let i = 0; i < 6; i++) smp(here, 'generic', { v: rnd(0.2, 0.5), rate: rnd(0.8, 1.3), t: rnd(0.2, 1.4), jit: 0.12 });
    } else for (let i = 0; i < 6; i++) { smp(here, i % 2 ? 'stone' : 'generic', { v: rnd(0.2, 0.5), rate: rnd(0.8, 1.2), t: rnd(0.02, 0.55), jit: 0.12 }); if (!has('stone')) clack(here, rnd(0.03, 0.5), rnd(0.1, 0.2)); }
  },
  block: (at) => { const o = spat(at); smp(o, 'metalLight', { v: 0.6, rate: 1.1 }); smp(o, 'plateLight', { v: 0.45, t: 0.01, rate: 1.2 }); bell(o, 2093, { d: 0.6, v: 0.12, rev: 0.5 }); bell(o, 3136, { t: 0.03, d: 0.4, v: 0.06 }); voice(o, { f: 400, to: 1100, d: 0.1, v: 0.1 }); },
  coin: () => { smp(here, 'confirm', { v: 0.65, rate: 1.25 }); smp(here, 'pep', { v: 0.25, rate: 1.5, t: 0.05 }); voice(here, { type: 'triangle', f: mtof(88), d: 0.1, v: 0.12, rev: 0.2 }); voice(here, { type: 'triangle', f: mtof(95), t: 0.08, d: 0.4, v: 0.13, rev: 0.3 }); sparkle(here, 0.1, 3, 96, 0.04); },
  warn: () => { for (let i = 0; i < 3; i++) voice(here, { type: 'square', f: 600, to: 920, t: i * 0.32, d: 0.28, v: 0.16, lp: 2200 }); },
  danger: () => { voice(here, { type: 'square', f: 520, to: 780, d: 0.09, v: 0.2, lp: 2000 }); voice(here, { type: 'square', f: 520, to: 780, t: 0.11, d: 0.09, v: 0.2, lp: 2000 }); },
  clock: (n) => { if (has('tick')) smp(here, 'tick', { v: n <= 3 ? 1 : 0.7, rate: n <= 3 ? 1.25 : 1 }); else voice(here, { type: 'triangle', f: n <= 3 ? 1400 : 1000, d: 0.09, v: 0.3 }); if (n <= 3) voice(here, { type: 'triangle', f: 1400, d: 0.08, v: 0.2 }); },
  step: (carry) => {                                  // a soft, muffled snow crunch (quiet on purpose: you hear it all game)
    const o = { v: 1, pan: 0 }, k = carry ? 0.8 : 0.6;
    nz(o, { type: 'lowpass', f: rnd(900, 1300), q: 0.7, d: 0.09, a: 0.012, v: 0.28 * k });
    nz(o, { type: 'bandpass', f: rnd(1600, 2300), q: 0.8, t: 0.02, d: 0.06, a: 0.01, v: 0.1 * k });
    voice(o, { f: carry ? 95 : 120, to: 70, d: 0.08, v: 0.12 * k });
  },
  win: () => {                                        // victory: recorded fanfare + synth chord and sparkles
    duck(0.25, 2.5); smp(here, 'winJ', { v: 0.85, jit: 0 }); smp(here, 'winJ2', { v: 0.45, jit: 0, t: 0.02 });
    [[60, 0], [64, 0.12], [67, 0.24], [72, 0.36]].forEach(([m, t]) => bell(here, mtof(m + 24), { t, d: 0.6, v: 0.07 }));
    [72, 76, 79, 84].forEach((m, i) => voice(here, { type: 'sawtooth', f: mtof(m), t: 0.5, d: 1.5, v: 0.05, lp: 2600, det: i * 5, rev: 0.5 }));
    thump(here, 0, 0.45, 100, 40, 0.3); thump(here, 0.5, 0.55, 90, 35, 0.5); sparkle(here, 0.7, 12, 88, 0.06, 0.07);
    cheer(2, 0.2); cheer(1.5, 1.1); claps(0.8, 3.2, 0.11);
  },
  lose: () => { duck(0.3, 2); smp(here, 'loseJ', { v: 0.8, jit: 0 }); voice(here, { type: 'sawtooth', f: mtof(43), t: 0.6, d: 1.4, v: 0.05, lp: 500 }); },
  cheer: (n) => cheer(n), aww: () => aww(), bed: () => ambient('breeze'),   // (crowd and arena bed, also used by the tests)
  gong: () => { smp(here, 'bell', { v: 0.9, rate: 0.8, jit: 0.02 }); bell(here, 110, { d: 2.6, v: 0.26, ratio: 1.41, rev: 0.5 }); bell(here, 165, { d: 2, v: 0.12, ratio: 2.76 }); voice(here, { f: 55, d: 1.8, v: 0.3 }); },
  ending: (reason) => {
    duck(0.25, 1.8);
    if (reason === 'built') { cheer(2, 0.15); claps(0.5, 2.4, 0.1); smp(here, 'builtJ', { v: 0.8, jit: 0 }); [60, 64, 67, 72, 76, 79].forEach((m, i) => bell(here, mtof(m + 12), { t: 0.1 + i * 0.09, d: 0.9, v: 0.12 })); thump(here, 0, 0.45, 100, 40, 0.3); sparkle(here, 0.6, 10, 88, 0.06); }
    else if (reason === 'freeze') { cheer(2, 0.3); smp(here, 'glassHeavy', { v: 1, rate: 0.9 }); smp(here, 'glassMed', { v: 0.7, t: 0.06 }); smp(here, 'punchHeavy', { v: 0.9, t: 0.04, rate: 0.75 }); for (let i = 0; i < 14; i++) nz(here, { type: 'highpass', f: rnd(2500, 5500), t: i * 0.04, d: 0.02, v: 0.22 }); voice(here, { f: 2000, to: 120, d: 1.0, v: 0.12, rev: 0.4 }); thump(here, 0.05, 0.7, 100, 28, 0.7); [2093, 2637, 3136, 4186].forEach((f, i) => bell(here, f, { t: 0.05 + i * 0.04, d: 1.4, v: 0.07, rev: 0.6 })); }
    else FX.gong();
  },
};

// ---------------------------------------------------------------- continuous sounds
let charge = null, holdLast = 0, amb = null, ambKind = null;
function chargeSet(level) {                           // level 0..1 while KICK is held and a frisbee is in reach; null = stop
  if (!ctx || muted) { if (charge && level === null) chargeStop(); return; }
  if (level === null || level === undefined) return chargeStop();
  const t = ctx.currentTime;
  if (!charge) {
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), fl = ctx.createBiquadFilter();
    o.type = 'sawtooth'; o2.type = 'sine'; fl.type = 'lowpass'; fl.frequency.value = 1400; g.gain.value = 0;
    o.connect(fl); o2.connect(g); fl.connect(g); g.connect(sfxBus); o.start(); o2.start(); charge = { o, o2, g };
  }
  const f = 160 + 560 * level * level + 80 * level;
  charge.o.frequency.setTargetAtTime(f, t, 0.04); charge.o2.frequency.setTargetAtTime(f * 2, t, 0.04); charge.g.gain.setTargetAtTime(0.03 + 0.07 * level, t, 0.05);
  if (level > 0.98) charge.g.gain.setTargetAtTime(0.1 + 0.03 * Math.sin(t * 40), t, 0.02);     // full power: it trembles
}
function chargeStop() {
  if (!charge) return; const c = charge, t = ctx.currentTime; charge = null;
  c.g.gain.cancelScheduledValues(t); c.g.gain.setTargetAtTime(0, t, 0.03); c.o.stop(t + 0.2); c.o2.stop(t + 0.2);
}
function holdSet(p) {                                 // place / thaw / take-off progress: little rising ticks
  if (p === null || p === undefined) { holdLast = 0; return; }
  if (p < holdLast) holdLast = 0;
  if (p - holdLast >= 0.1) { holdLast = p; voice(here, { type: 'triangle', f: 420 + 700 * p, d: 0.07, v: 0.1 }); }
}
function ambient(kind) {
  if (!ctx) { return; }
  const t = ctx.currentTime;
  if (amb) { const a = amb; amb = null; a.g.gain.setTargetAtTime(0, t, 0.6); setTimeout(() => { try { a.s.stop(); a.l && a.l.stop(); a.extra.forEach((x) => x.stop()); } catch { } }, 2500); }
  ambKind = kind; if (!kind) return;
  const s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noiseBuf; s.loop = true; g.gain.value = 0;
  let l = null, extra = [];
  if (kind === 'wind') {                              // howling: a band that drifts up and down
    fl.type = 'bandpass'; fl.Q.value = 1.4; fl.frequency.value = 520; l = ctx.createOscillator(); l.frequency.value = 0.22; const lg = ctx.createGain(); lg.gain.value = 320; l.connect(lg); lg.connect(fl.frequency); l.start();
    g.gain.setTargetAtTime(0.2, t, 0.8);
  } else if (kind === 'breeze') {                     // the always-on bed of a snowy arena: a faint breeze + a distant crowd murmur
    fl.type = 'bandpass'; fl.Q.value = 0.7; fl.frequency.value = 420; l = ctx.createOscillator(); l.frequency.value = 0.11; const lg = ctx.createGain(); lg.gain.value = 180; l.connect(lg); lg.connect(fl.frequency); l.start();
    g.gain.setTargetAtTime(0.11, t, 1.5);
    const m = ctx.createBufferSource(), mf = ctx.createBiquadFilter(), mg = ctx.createGain(), ml = ctx.createOscillator(), mlg = ctx.createGain(); m.buffer = noiseBuf; m.loop = true; mf.type = 'bandpass'; mf.frequency.value = 650; mf.Q.value = 1.1;
    mg.gain.value = 0.03; ml.frequency.value = 0.35; mlg.gain.value = 0.02; ml.connect(mlg); mlg.connect(mg.gain); ml.start(); m.connect(mf); mf.connect(mg); mg.connect(g); m.start();
    extra = [m, ml];
  } else { fl.type = 'highpass'; fl.frequency.value = 3200; g.gain.setTargetAtTime(0.1, t, 0.8); }   // rain: a soft patter
  s.connect(fl); fl.connect(g); g.connect(sfxBus); s.start(); amb = { s, g, l, extra };
}

// ---------------------------------------------------------------- music
// 16 steps per bar. menu = calm bells and pads, play = driving beat, tense = faster and darker.
const CHORDS = {
  menu: [[57, 60, 64, 67], [53, 57, 60, 64], [48, 52, 55, 59], [55, 59, 62, 64]],       // Am7 Fmaj7 Cmaj7 G6
  play: [[57, 60, 64], [53, 57, 60], [48, 55, 64], [55, 59, 62]],                      // Am F C G
  tense: [[57, 60, 64], [53, 57, 60], [52, 56, 59], [52, 56, 59]],                      // Am F E E
};
const BPM = { menu: 76, play: 124, tense: 142 };
const MUSVOL = { menu: 0.22, play: 0.24, tense: 0.3 };
const M = { mode: 'off', next: 'off', step: 0, t: 0, timer: null };
function musicMode(mode) {
  if (!ctx) { pendingMusic = mode; return; }
  M.next = mode;
  if (mode === 'off') { musBus.gain.setTargetAtTime(0, ctx.currentTime, 0.25); return; }
  if (M.mode === 'off' || !M.timer) { M.mode = mode; M.step = 0; M.t = ctx.currentTime + 0.08; }
  musBus.gain.setTargetAtTime(MUSVOL[mode], ctx.currentTime, 0.35);
  if (!M.timer) M.timer = setInterval(musicPump, 70);
}
function musicPump() {
  if (!ctx || ctx.state !== 'running') { if (ctx) M.t = Math.max(M.t, ctx.currentTime); return; }
  if (M.next === 'off' && musBus.gain.value < 0.01) { clearInterval(M.timer); M.timer = null; M.mode = 'off'; return; }
  while (M.t < ctx.currentTime + 0.3) {
    if (M.step % 16 === 0 && M.next !== 'off') M.mode = M.next;      // switch at a bar line
    if (M.mode !== 'off') bar(M.mode, M.step, M.t);
    M.t += 60 / BPM[M.mode === 'off' ? 'menu' : M.mode] / 4; M.step++;
  }
}
function bar(mode, step, t) {
  const s = step % 16, bi = Math.floor(step / 16) % 4, ch = CHORDS[mode][bi], dt = Math.max(0, t - ctx.currentTime), step16 = 60 / BPM[mode] / 4;
  const B = { v: 1, pan: 0 }, M2 = (f, extra) => voice(B, { f, t: dt, bus: musBus, ...extra });
  const root = ch[0] - 12;
  if (mode === 'menu') {
    if (s === 0) ch.forEach((m, i) => M2(mtof(m), { type: 'triangle', d: step16 * 15, a: 0.4, v: 0.09, lp: 1400, det: i * 5, rev: 0.5 }));
    if (s === 0 || s === 8) M2(mtof(root), { type: 'sine', d: step16 * 7, a: 0.03, v: 0.18 });
    if (s % 2 === 0) { const n = ch[[0, 1, 2, 3, 2, 1, 2, 3][(s / 2) % 8] % ch.length] + 12; bell(B, mtof(n), { t: dt, d: 0.9, v: 0.07, rev: 0.6, bus: musBus }); }
  } else {
    const hard = mode === 'tense';
    if (s % 4 === 0) voice(B, { f: 150, to: 42, t: dt, d: 0.17, v: hard ? 0.5 : 0.42, bus: musBus });                    // kick
    if (hard && (s === 10 || s === 15)) voice(B, { f: 140, to: 42, t: dt, d: 0.14, v: 0.3, bus: musBus });
    if (s === 4 || s === 12) nz(B, { f: 1900, q: 0.8, t: dt, d: 0.11, v: 0.18, bus: musBus, rev: 0.15 });               // clap
    if (hard ? s % 2 === 0 || s % 4 === 3 : s % 4 === 2) nz(B, { type: 'highpass', f: 7000, t: dt, d: 0.035, v: hard ? 0.07 : 0.06, bus: musBus });   // hats
    const bass = hard ? [0, 2, 4, 6, 8, 10, 12, 14] : [0, 3, 6, 8, 11, 14];
    if (bass.includes(s)) M2(mtof(root + ((s % 8 === 6) ? 12 : 0)), { type: 'triangle', d: step16 * 2.2, v: 0.26, lp: 700 });
    const arp = [0, 1, 2, 1, 2, 1, 0, 1, 2, 3, 2, 1, 0, 1, 2, 1];
    { const n = ch[arp[s] % ch.length] + 12 + (s % 8 === 7 ? 12 : 0); M2(mtof(n), { type: hard ? 'sawtooth' : 'square', d: step16 * 1.6, v: hard ? 0.05 : 0.045, lp: hard ? 2600 : 2000, rev: 0.25 }); }
    if (s === 0) ch.forEach((m, i) => M2(mtof(m), { type: 'sawtooth', d: step16 * 14, a: 0.05, v: 0.035, lp: 1100, det: i * 6, rev: 0.3 }));              // pad
    if (s === 0 && bi === 0) bell(B, mtof(ch[2] + 24), { t: dt, d: 1.0, v: 0.05, rev: 0.5, bus: musBus });
  }
}
function setMuffle(on) { if (ctx) musLP.frequency.setTargetAtTime(on ? 520 : 18000, ctx.currentTime, 0.15); }

// ---------------------------------------------------------------- public API
const safe = (fn) => (...a) => { if (!ctx) return; try { fn(...a); } catch (e) { if (!safe.warned) { safe.warned = 1; console.warn('sound error', e); } } };
export const sfx = {
  click: safe(FX.click), deny: safe(FX.deny), cheer: safe(cheer), aww: safe(aww), claps: safe(claps), tick: safe(FX.tick), go: safe(FX.go), kick: safe(FX.kick), freeze: safe(FX.freeze), unfreeze: safe(FX.unfreeze), thaw: safe(FX.thaw),
  pickup: safe(FX.pickup), drop: safe(FX.drop), place: safe(FX.place), takeoff: safe(FX.takeoff), collapse: safe(FX.collapse), block: safe(FX.block),
  coin: safe(FX.coin), warn: safe(FX.warn), danger: safe(FX.danger), clock: safe(FX.clock), step: safe(FX.step),
  win: safe(FX.win), lose: safe(FX.lose), end: safe(FX.lose), ending: safe(FX.ending),
  charge: safe(chargeSet), hold: safe(holdSet), ambient: safe(ambient), muffle: safe(setMuffle),
  music: (m) => { try { musicMode(m); } catch (e) { console.warn('music error', e); } },
  listener: (x, y) => { listenerX = x; listenerY = y; },
};

// test hooks (tools/soundtest.mjs renders every sound offline and checks the levels)
export const _test = { ready: () => samplesReady, state: () => ({ samples: Object.keys(SMP).length, ctx: ctx && ctx.state, mode: M.mode, next: M.next, gain: musBus && +musBus.gain.value.toFixed(3), lp: musLP && Math.round(musLP.frequency.value), amb: ambKind, charging: !!charge, timer: !!M.timer }), reset: () => { pendingMusic = null; M.mode = 'off'; M.next = 'off'; ctx = null; charge = null; amb = null; samplesReady = null; for (const k in SMP) delete SMP[k]; M.timer && clearInterval(M.timer); M.timer = null; }, bar, FX, mus: () => musBus, MUSVOL, BPM };
