// Canvas renderer: 3/4 "balcony" view of the arena (matches the final screens).
import { C, OBSTACLES, FRISBEE_HIT_R, JOB, roleColour } from '/shared/constants.js';
import { kickSpeed, shotPath } from '/shared/frisbee.js';
import { inPuddle, terrainSpeed } from '/shared/move.js';
import { frisbeeState } from './readability.js';

export const W = 1536, H = 864;
const Y0 = 292, Y1 = 872;        // reference rows for the perspective projection, not a clip boundary
const S0 = 0.62;                 // sprite scale at the far edge (1.0 at the near edge)
const SX = 72;                   // px per world unit at the near edge (a little zoomed out: you see more of the arena)
const BASE_H = 104;              // player height (px) at the near edge (196 -> 137 -> 104: players are small, the arena is big)
const VD = 16.5, VP = 0.45;      // visible depth (world units) and where YOU stand in it (0 = far edge, 1 = near edge)
const K0 = S0 + (1 - S0) / 2;
const hyp = Math.hypot;

// ---- camera: the screen shows only the area around the player
const ZOOM_Y = 420; // anchor above the near bank to leave room for the countdown and controls
let camX = 0, camY = 0, camZoom = 1, horizon, floorTop;
export function setCam(x, y, zoom = 1) {
  camX = x; camY = y; camZoom = zoom;
  // The backdrop stays behind the actual far wall. Looking toward the near end reveals more ice, not sky over the arena.
  horizon = Math.min(Y0, proj(0, C.AY_MIN).y - 24);
  floorTop = Math.max(0, horizon);
}
export function camFor(x, y) {   // where the camera stands when you are at (x, y): near the walls it stops, with extra room below you so controls never cover you
  return { x: Math.max(-C.AX + 5, Math.min(C.AX - 5, x)), y: Math.max(C.AY_MIN + 1, Math.min(C.AY_MAX - 2.5, y)) };
}
export function viewRect() {     // visible part of the world (for the mini map)
  const hw = W / 2 / screenUnit(VP);
  return { x0: camX - hw, x1: camX + hw, y0: camY + (rowV(floorTop) - VP) * VD, y1: camY + (rowV(H) - VP) * VD };
}

export function proj(x, y) {
  const v = (y - camY) / VD + VP;
  const g = (S0 * v + (1 - S0) * v * v / 2) / K0;
  const u = screenUnit(v), row = Y0 + (Y1 - Y0) * g;
  return { x: W / 2 + (x - camX) * u, y: ZOOM_Y + (row - ZOOM_Y) * camZoom, s: (S0 + (1 - S0) * v) * camZoom, u, v };
}
const screenUnit = (v) => SX * (0.85 + 0.15 * v) * camZoom;
const rowV = (sy) => { const g = (ZOOM_Y + (sy - ZOOM_Y) / camZoom - Y0) / (Y1 - Y0) * K0; return (-S0 + Math.sqrt(S0 * S0 + 2 * (1 - S0) * g)) / (1 - S0); };   // screen row -> depth v
const rad = (r, y) => r * proj(0, y).u;     // world radius -> horizontal px at depth y
const seen = (P, m = 120) => P.y > horizon - 28 && P.y < H + 140 && P.x > -m && P.x < W + m;
const onFloor = (P) => P.y > floorTop && P.y < H && P.x > 20 && P.x < W - 20;
setCam(0, 0);

export const IMG = {};
const NAMES = ['arena-bg.jpg'];
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
['red', 'blue'].forEach((t) => ['run1', 'run2', 'carry1', 'carry2', 'idle', 'kick', 'cheer', 'sad', 'crouch', 'head'].forEach((p) => NAMES.push(`${t}/${p}.png`)));
for (let i = 1; i <= 7; i++) NAMES.push(`stones/s${i}.png`);
NAMES.push('stones/pad.png', 'props/bush1.png', 'props/bush2.png', 'props/bush3.png', 'props/rock1.png', 'props/rock2.png', 'props/rock3.png', 'props/frisbee-gold.png', 'props/crystal.png', 'props/pine.png');
NAMES.push('ui/btn_kick.png', 'ui/btn_action.png', 'ui/joy_base.png', 'ui/joy_knob.png', 'logo.png', 'menu-bg.jpg');
['crown', 'trophy', 'lock', 'snail', 'clock', 'pebbles', 'ice', 'swap', 'chip_red', 'chip_blue', 'wind', 'rain'].forEach((n) => NAMES.push(`icons/${n}.png`));
export const MISSING = [];
export function loadAssets(onProgress) {      // a picture that fails to load becomes an empty one (the game must never freeze for it)
  let done = 0;
  const one = (n) => new Promise((res) => {
    let tries = 0;
    const fin = () => { done++; onProgress && onProgress(done / NAMES.length); res(); };
    const go = () => {
      const im = new Image(); IMG[n] = im;
      im.onload = fin;
      im.onerror = () => { if (++tries < 3) setTimeout(go, 300 * tries); else { const c = document.createElement('canvas'); c.width = c.height = 4; IMG[n] = c; MISSING.push(n); fin(); } };
      im.src = '/assets/' + n + (tries ? `?r=${tries}` : '');
    };
    go();
  });
  const fonts = document.fonts ? [document.fonts.load('26px Lilita'), document.fonts.load('800 26px Baloo')] : [];   // canvas text must not draw before its fonts are ready
  return Promise.all([...NAMES.map(one), ...fonts.map((f) => f.catch(() => {}))]);
}

// ---- scenery outside the world (pines and crystals on the snow bank), the same every game
const DECOR = (() => {
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const out = [], kind = () => (rnd() < 0.14 ? 'crystal' : 'pine');
  for (let x = -C.AX - 9; x <= C.AX + 9; x += 3 + rnd() * 1.8) out.push({ x, y: C.AY_MIN - 1.3 - rnd() * 2.4, k: kind(), w: 2.2 + rnd() * 1.1 });
  for (const sg of [-1, 1]) for (let y = C.AY_MIN - 5; y <= C.AY_MAX + 1; y += 3.2 + rnd() * 1.8) out.push({ x: sg * (C.AX + 1.4 + rnd() * 2.6), y, k: kind(), w: 2.2 + rnd() * 1.1 });
  for (let x = -C.AX - 6; x <= C.AX + 6; x += 9 + rnd() * 5) out.push({ x, y: C.AY_MAX + 1.4 + rnd(), k: 'crystal', w: 1.6 + rnd() * 0.5 });
  return out;
})();

// what covers the game picture (px on the 1536 x 864 stage): joystick, KICK, ACTION and the mini map
export const MINI = { x: 18, y: 18, w: 190, h: 133 };      // top left, in the sky (never on the playing floor). 190 / 40 = 133 / 28 = 4.75 px per world unit
const BLOCK = [      // the controls in their home place (the joystick floats to wherever the thumb is)
  { x0: 56, y0: 594, x1: 266, y1: 804 }, { x0: 1172, y0: 660, x1: 1316, y1: 804 }, { x0: 1336, y0: 640, x1: 1500, y1: 804 },
];
const towerW = (n) => 0.78 + 0.13 * n;      // tower stone width (world units)
const looseW = (n) => 0.5 + 0.07 * n;     // stone lying on the floor
const DISC_COLOR = { ready: '#ffde82', danger: '#ff9772', spent: '#c1ccd8' };
const GOLD = '#ffe082', INK = '#101d35';
const STONE_COLORS = [null, '#ff8f9e', '#ffaf63', '#f5db68', '#a9e974', '#66e4db', '#84b9ff', '#c6a2ff'];
const coloredStones = [];
function stoneImage(n) {
  if (coloredStones[n]) return coloredStones[n];
  const im = IMG[`stones/s${n}.png`], c = document.createElement('canvas');
  c.width = im.width; c.height = im.height;
  const g = c.getContext('2d');
  g.drawImage(im, 0, 0);
  g.globalCompositeOperation = 'source-atop'; g.globalAlpha = 0.48;
  g.fillStyle = STONE_COLORS[n]; g.fillRect(0, 0, c.width, c.height);
  return (coloredStones[n] = c);
}

function groundCircle(ctx, x, y, radius) {
  ctx.beginPath();
  for (let i = 0; i < 32; i++) {
    const a = i * Math.PI / 16, P = proj(x + radius * Math.cos(a), y + radius * Math.sin(a));
    i ? ctx.lineTo(P.x, P.y) : ctx.moveTo(P.x, P.y);
  }
  ctx.closePath();
}

function guideRing(ctx, x, y, radius) {
  groundCircle(ctx, x, y, radius);
  ctx.lineWidth = 10; ctx.strokeStyle = INK; ctx.stroke();
  ctx.lineWidth = 5; ctx.strokeStyle = GOLD; ctx.stroke();
}

export class Renderer {
  constructor(canvas, over) {
    this.cv = canvas; this.ctx = canvas.getContext('2d');
    this.ov = over; this.octx = over.getContext('2d');          // second canvas ABOVE the controls (markers, arrows, mini map)
    this.dir = {}; this.pings = []; this.frPrev = []; this.pat = null;
    this.parts = []; this.pops = []; this.flakes = []; this.reactions = new Map(); this.steps = new Map(); this.strides = new Map();
    for (let i = 0; i < 28; i++) this.flakes.push({ x: Math.random() * W, y: Math.random() * H, r: 1 + Math.random() * 2.2, s: 8 + Math.random() * 14, p: Math.random() * 6 });
    this.wind = []; this.rain = [];
    this.shake = 0; this.flip = {}; this.lastNow = 0; this.cloud = 0;
  }
  setScale(k) { this.k = k; for (const c of [this.cv, this.ov]) { c.width = Math.round(W * k); c.height = Math.round(H * k); } }

  // ---- effects triggered by server events
  addPop(text, x, y, color = '#7dff7a') { this.pops.push({ text, x, y, t: 0, color }); }
  burst(x, y, n = 14, colors = ['#bff4ff', '#fff', '#6fd6ff']) {
    const P = proj(x, y);
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, s = 60 + Math.random() * 220; this.parts.push({ wx: x, wy: y, x: 0, y: -60 * P.s, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 90, t: 0, life: 0.5 + Math.random() * 0.4, c: colors[i % colors.length], r: 2 + Math.random() * 4 }); }
  }
  dust(x, y) { for (let i = 0; i < 8; i++) { const a = Math.random() * 6.28; this.parts.push({ wx: x, wy: y, x: 0, y: 0, vx: Math.cos(a) * 60, vy: Math.sin(a) * 25 - 20, t: 0, life: 0.5, c: 'rgba(235,245,255,.8)', r: 4 + Math.random() * 4 }); } }
  doShake(v) { this.shake = v; }
  confirmHit(x, y) { this.hit = { x, y, at: performance.now() / 1000 }; }

  // ---------------------------------------------------------------- main draw
  draw(V, now) {
    const ctx = this.ctx, dt = Math.min(0.05, now - this.lastNow || 0.016); this.lastNow = now;
    ctx.setTransform(this.k, 0, 0, this.k, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (this.shake > 0) { this.shake = Math.max(0, this.shake - dt * 2.5); ctx.translate((Math.random() - .5) * 14 * this.shake, (Math.random() - .5) * 14 * this.shake); }
    // sky + far mountains: moves slowly with the camera (parallax)
    const px = -0.05 * W - Math.max(-30, Math.min(30, camX)) * 2.2;
    ctx.drawImage(IMG['arena-bg.jpg'], px, V?.ready ? horizon - Y0 : 0, W * 1.1, H);
    this.sky(V, now);
    if (!V?.ready) return;
    this.ground();
    ctx.save(); ctx.beginPath(); ctx.rect(0, floorTop, W, H - floorTop); ctx.clip();
    this.floor(V, now);
    ctx.restore();
    this.tg = seen(proj(0, 0), 300) ? this.towerGeom(V.tower.s) : null;
    if (V.ph !== 'playing' || !this.tg?.items.length) this.steps.clear();
    if (V.ph !== 'playing') this.strides.clear();
    // Depth-sort scenery and actors; cull against the same horizon as the ice, not the old fixed projection row.
    const ents = [], add = (wx, wy, f, m = 140, depth = wy) => {
      const P = proj(wx, wy); if (!seen(P, m)) return;
      ents.push({ y: depth, f, a: Math.max(0, Math.min(1, (P.y - horizon + 28) / 40)) });
    };
    DECOR.forEach((d) => add(d.x, d.y, () => this.decor(d), 260));
    OBSTACLES.forEach((o) => add(o.x, o.y + 0.01, () => this.obstacle(o), 200));
    if (this.tg) add(0, 0, () => this.tower(V, now), 300);
    if (!V.towerView) V.stones.forEach((s) => {
      // Cull and sort the stone where it is in flight, not at its eventual landing spot.
      const t = s.fl > 0 ? Math.max(0, 1 - s.fl / s.dur) : 1;
      const x = s.x * t, y = s.y * t;
      add(x, y, () => this.looseStone(s, x, y, t), 80);
    });
    V.frisbees.forEach((f) => add(f.x, f.y, () => this.frisbee(f, now), 80));
    V.players.forEach((p) => {
      if (!p.mv || !p.on) this.strides.delete(p.n);
      if (!p.on) { this.steps.delete(p.n); return; }
      if (p.mv) {
        const pace = terrainSpeed(p, V);
        p.stride = ((this.strides.get(p.n) ?? now * 7 + p.n.length) + dt * 7 * pace) % 2;
        this.strides.set(p.n, p.stride);
      }
      const step = this.builderStep(V, p, now, dt);
      const feet = p.y + 0.02;
      add(p.x, p.y, () => this.player(V, p, now, { step }), 100, step ? Math.max(0.02, feet) : feet);
    });
    ents.sort((a, b) => a.y - b.y).forEach((e) => { ctx.globalAlpha = e.a; e.f(); ctx.globalAlpha = 1; });
    if (V.towerView) this.openingStones(V);
    else { this.hiddenGlow(V, now); this.tags(V, now); }
    this.weatherFx(V, now, dt);
    this.fx(dt);
    ctx.setTransform(this.k, 0, 0, this.k, 0, 0);
  }

  // ---- the ground: snow bank everywhere, the ice floor (mirror-tiled picture of the lake) inside the world walls
  makeTile() {
    const T = 1024, h = T / 2, bg = IMG['arena-bg.jpg'], c = document.createElement('canvas'); c.width = c.height = T;
    const g = c.getContext('2d');
    for (let qy = 0; qy < 2; qy++) for (let qx = 0; qx < 2; qx++) {      // 4 mirrored copies => no seams when it repeats
      g.save(); g.translate(qx ? T : 0, qy ? T : 0); g.scale(qx ? -1 : 1, qy ? -1 : 1);
      try { g.drawImage(bg, 480, 620, 1100, 500, 0, 0, h, h); } catch { g.fillStyle = '#4a96e8'; g.fillRect(0, 0, h, h); }
      g.restore();
    }
    this.pat = this.ctx.createPattern(c, 'repeat');
  }
  worldPath(ctx) {
    const N = 20, L = -C.AX, Rr = C.AX, T = C.AY_MIN, B = C.AY_MAX;
    ctx.beginPath(); let P = proj(L, T); ctx.moveTo(P.x, P.y); P = proj(Rr, T); ctx.lineTo(P.x, P.y);
    for (let i = 1; i <= N; i++) { P = proj(Rr, T + (B - T) * i / N); ctx.lineTo(P.x, P.y); }
    P = proj(L, B); ctx.lineTo(P.x, P.y);
    for (let i = N - 1; i >= 0; i--) { P = proj(L, T + (B - T) * i / N); ctx.lineTo(P.x, P.y); }
    ctx.closePath();
  }
  ground() {
    const ctx = this.ctx; if (!this.pat) this.makeTile();
    const bank = ctx.createLinearGradient(0, horizon - 6, 0, H);
    bank.addColorStop(0, '#c8e2f600'); bank.addColorStop(0.035, '#c6e1f6'); bank.addColorStop(1, '#eef8ff');
    ctx.fillStyle = bank; ctx.fillRect(0, floorTop - 6, W, H - floorTop + 6);
    // Draw only the visible rows of ice, at half resolution for phones.
    if (!this.fc) { this.fc = document.createElement('canvas'); this.fc.width = W / 2; this.fc.height = H / 2; this.fx2 = this.fc.getContext('2d'); }
    const fx = this.fx2, top = Math.floor(floorTop / 4) * 4;
    fx.setTransform(0.5, 0, 0, 0.5, 0, 0);
    const step = 4, m = new DOMMatrix(), TPU = 64;                      // tile = 16 x 16 world units
    fx.fillStyle = this.pat;
    for (let sy = top; sy < H; sy += step) {
      const v0 = rowV(sy), v1 = rowV(sy + step), wy0 = camY + (v0 - VP) * VD, wh = (v1 - v0) * VD, u = screenUnit((v0 + v1) / 2);
      const d = step / (wh * TPU);
      m.a = u / TPU; m.d = d; m.e = W / 2 - camX * u; m.f = sy - d * wy0 * TPU; this.pat.setTransform(m);
      fx.fillRect(0, sy, W, step);
    }
    ctx.save(); ctx.beginPath(); ctx.rect(0, floorTop, W, H - floorTop); ctx.clip();
    this.worldPath(ctx);
    ctx.save(); ctx.clip();
    ctx.drawImage(this.fc, 0, top / 2, W / 2, (H - top) / 2, 0, top, W, H - top);
    ctx.restore();
    // Soft snow rim along the real walls, behind all the gameplay objects.
    ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 26; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 9; ctx.stroke();
    ctx.strokeStyle = 'rgba(120,200,255,.7)'; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
  }
  decor(d) {
    const ctx = this.ctx, P = proj(d.x, d.y), im = IMG[`props/${d.k}.png`], w = rad(d.w, d.y), h = w * im.height / im.width;
    ctx.fillStyle = 'rgba(5,25,70,.18)'; ctx.beginPath(); ctx.ellipse(P.x, P.y - 2, w * 0.4, w * 0.1, 0, 0, 6.3); ctx.fill();
    ctx.drawImage(im, P.x - w / 2, P.y - h + h * 0.06, w, h);
  }

  // ---- sky tint for weather
  sky(V, now) {
    const ctx = this.ctx; if (!V) return;
    const wx = V.wx; if (!wx) return;
    if (wx.st === 'warn' || (wx.st === 'active' && wx.type === 'rain')) {
      const a = wx.st === 'warn' ? 0.22 : 0.4;
      const g = ctx.createLinearGradient(0, 0, 0, 340); g.addColorStop(0, `rgba(25,28,70,${a + .12})`); g.addColorStop(0.7, `rgba(40,70,110,${a * .5})`); g.addColorStop(1, 'rgba(40,70,110,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, 340);
    } else if (wx.st === 'cleared') {
      const g = ctx.createLinearGradient(0, 0, 0, 340), k = Math.min(1, wx.left / 1.2);
      g.addColorStop(0, 'rgba(255,170,90,0)'); g.addColorStop(0.75, `rgba(255,190,110,${0.38 * k})`); g.addColorStop(1, 'rgba(255,190,110,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, 340);
    }
  }

  // ---- floor decorations: big circle, tower ring, puddles
  floor(V, now) {
    const ctx = this.ctx;
    // puddles
    for (const q of V.puddles) {
      const P = proj(q.x, q.y), rx = q.r * P.u, ry = rx * 0.42 * (0.8 + 0.2 * P.s);
      ctx.save(); ctx.translate(P.x, P.y);
      const g = ctx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx); g.addColorStop(0, 'rgba(160,255,110,.55)'); g.addColorStop(0.75, 'rgba(90,210,70,.5)'); g.addColorStop(1, 'rgba(40,150,40,.0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, 6.3); ctx.fill();
      ctx.strokeStyle = 'rgba(210,255,170,.55)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(0, 0, rx * 0.82, ry * 0.82, 0, 0, 6.3); ctx.stroke();
      for (let i = 0; i < 4; i++) { const a = i * 1.7 + q.x; const bx = Math.cos(a) * rx * 0.5, by = Math.sin(a) * ry * 0.5, ph = (now * 0.8 + i * 0.37) % 1; ctx.strokeStyle = `rgba(230,255,200,${0.6 * (1 - ph)})`; ctx.beginPath(); ctx.ellipse(bx, by, 6 + ph * 14, 3 + ph * 6, 0, 0, 6.3); ctx.stroke(); }
      ctx.restore();
    }
    // big dashed circle (Defenders cannot enter)
    ctx.save();
    ctx.lineCap = 'round'; ctx.setLineDash([16, 15]); ctx.lineDashOffset = -now * 14;
    ctx.beginPath();
    for (let i = 0; i <= 90; i++) { const a = i / 90 * Math.PI * 2, P = proj(Math.cos(a) * C.CIRCLE_R, Math.sin(a) * C.CIRCLE_R); i ? ctx.lineTo(P.x, P.y) : ctx.moveTo(P.x, P.y); }
    ctx.strokeStyle = 'rgba(120,220,255,.35)'; ctx.lineWidth = 13; ctx.stroke();      // glow = a wider, fainter line (much cheaper than shadowBlur)
    ctx.strokeStyle = 'rgba(235,250,255,.95)'; ctx.lineWidth = 5.5; ctx.stroke(); ctx.restore();
    // tower pad + gold ring
    const P0 = proj(0, 0), pad = IMG['stones/pad.png'];
    const pw = rad(3.0, 0); ctx.drawImage(pad, P0.x - pw / 2, P0.y - pw * pad.height / pad.width * 0.62, pw, pw * pad.height / pad.width);
    const rr = C.RING_R, prog = Math.min(1, V.tower.ct / C.FINAL_STAND);
    ctx.save(); ctx.lineCap = 'butt';
    const goalRing = V.guide?.target?.tower && onFloor(P0); // keep the highlighted boundary behind the tower and its builders
    if (goalRing) guideRing(ctx, 0, 0, rr + C.PLACE_SLACK);
    for (const [lw, col] of goalRing ? [] : [[16, 'rgba(255,200,60,.3)'], [8, prog > 0 ? '#fff2a8' : '#ffd24a']]) {
      ctx.lineWidth = lw; ctx.strokeStyle = col;
      for (let q = 0; q < 4; q++) {
        ctx.beginPath();
        for (let i = 0; i <= 16; i++) { const a = (q * 90 + 8 + i / 16 * 74) * Math.PI / 180, P = proj(Math.cos(a) * rr, Math.sin(a) * rr * 0.92); i ? ctx.lineTo(P.x, P.y) : ctx.moveTo(P.x, P.y); }
        ctx.stroke();
      }
    }
    if (prog > 0) {   // tower complete: ring fills while the 4 seconds run
      ctx.strokeStyle = '#7dffb0'; ctx.lineWidth = 10; ctx.beginPath();
      for (let i = 0; i <= 60; i++) { const a = -Math.PI / 2 + i / 60 * prog * Math.PI * 2, P = proj(Math.cos(a) * (rr + 0.35), Math.sin(a) * (rr + 0.35) * 0.92); i ? ctx.lineTo(P.x, P.y) : ctx.moveTo(P.x, P.y); }
      ctx.stroke();
    }
    ctx.restore();
    // shadows
    const sh = (x, y, rw) => { const P = proj(x, y); ctx.fillStyle = 'rgba(5,25,70,.30)'; ctx.beginPath(); ctx.ellipse(P.x, P.y, rad(rw, y), rad(rw, y) * 0.3, 0, 0, 6.3); ctx.fill(); };
    V.players.forEach((p) => p.on && sh(p.x, p.y, p.fz > 0 ? 0.45 : 0.32));
    V.frisbees.forEach((f) => sh(f.x, f.y, 0.3));
    V.stones.forEach((s) => s.fl <= 0 && sh(s.x, s.y, looseW(s.n) * 0.5));
  }

  obstacle(o) {
    const ctx = this.ctx, P = proj(o.x, o.y), im = IMG[`props/${o.k === 'b' ? 'bush' : 'rock'}${o.v}.png`];
    const w = rad(o.r * 2.35, o.y), h = w * im.height / im.width;
    ctx.fillStyle = 'rgba(5,25,70,.22)'; ctx.beginPath(); ctx.ellipse(P.x, P.y - 4, w * 0.45, w * 0.13, 0, 0, 6.3); ctx.fill();
    ctx.drawImage(im, P.x - w / 2, P.y - h + h * 0.12, w, h);
  }

  towerGeom(list) {
    const P0 = proj(0, 0), out = []; let cur = P0.y + 6;
    list.forEach((n, i) => {
      const im = stoneImage(n), w = rad(towerW(n), 0), h = w * im.height / im.width, step = h * 0.5;
      out.push({ n, im, w, h, y: cur, step, i }); cur -= step;
    });
    const top = out.length ? out[out.length - 1].y - out[out.length - 1].h : P0.y;
    return { items: out, x: P0.x, base: P0.y, top, w: out.length ? out[0].w : 0 };
  }
  stoneCenter(V, s, now) {
    return this.tg.x + (V.tower.wb ? Math.sin(now * 17 + s.i * 0.7) * 5.5 * (s.i + 1) / 7 : 0);
  }
  tower(V, now) {
    const ctx = this.ctx, g = this.tg;
    g.items.forEach((s) => {
      const x = this.stoneCenter(V, s, now);
      ctx.fillStyle = 'rgba(5,25,70,.25)'; if (s.i === 0) { ctx.beginPath(); ctx.ellipse(g.x, g.base + 4, s.w * 0.52, s.w * 0.14, 0, 0, 6.3); ctx.fill(); }
      ctx.drawImage(s.im, x - s.w / 2, s.y - s.h, s.w, s.h);
      if (s.i < g.items.length - 1) {   // the next stone hides the painted number: write it on the front rim
        ctx.save(); ctx.font = `${Math.max(11, s.step * 0.78)}px Lilita, Baloo, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(210,205,190,.6)'; ctx.fillStyle = '#1c1c1c'; ctx.strokeText(s.n, x, s.y - s.step * 0.48); ctx.fillText(s.n, x, s.y - s.step * 0.48); ctx.restore();
      }
    });
  }

  openingStones(V) {
    if (!V.stones.length) return;
    const ctx = this.ctx, flying = V.opening === 'scatter';
    const launch = flying ? this.towerGeom([7, 6, 5, 4, 3, 2, 1]) : null;
    const t = flying ? 1 - V.stones[0].fl / V.stones[0].dur : 1;
    // Keep these draws above the scenery so no boulder or player hides a flying stone.
    const stones = [...V.stones].sort((a, b) => t < 0.08 ? b.n - a.n : a.y - b.y);
    if (!flying && !reducedMotion.matches) {
      const impact = (C.OPENING_SETTLE - V.pt) / 0.45;
      if (impact >= 0 && impact < 1) {
        ctx.save(); ctx.lineWidth = 4; ctx.globalAlpha = 0.8 * (1 - impact);
        for (const s of stones) {
          const P = proj(s.x, s.y), r = 15 + 30 * impact;
          ctx.strokeStyle = STONE_COLORS[s.n]; ctx.beginPath(); ctx.ellipse(P.x, P.y, r, r * 0.39, 0, 0, 2 * Math.PI); ctx.stroke();
        }
        ctx.restore();
      }
    }
    for (const s of stones) this.looseStone(s, s.x * t, s.y * t, t, launch?.items[7 - s.n]);
  }

  stoneLift(t, launch) {
    return Math.sin(Math.PI * t) * (launch ? 178 : 150) * camZoom +
      (launch ? (proj(0, 0).y - launch.y + launch.h * 0.18) * (1 - t) : 0);
  }

  looseStone(s, x, y, t, launch) {
    const ctx = this.ctx, im = stoneImage(s.n), P = proj(x, y);
    const end = rad(looseW(s.n), y), w = end * t + (launch?.w ?? end) * (1 - t), h = w * im.height / im.width;
    const lift = s.fl > 0 ? this.stoneLift(t, launch) : 0;
    if (lift) { ctx.fillStyle = 'rgba(5,25,70,.32)'; ctx.beginPath(); ctx.ellipse(P.x, P.y, w * .46, w * .14, 0, 0, 6.3); ctx.fill(); }
    if (launch && t > 0.10 && !reducedMotion.matches) {
      // A short color streak leads the eye from the center without obscuring the arena.
      ctx.save(); ctx.strokeStyle = STONE_COLORS[s.n]; ctx.lineCap = 'round'; ctx.lineWidth = 5;
      ctx.globalAlpha = 0.6 * Math.min(1, (1 - t) * 8);
      ctx.beginPath();
      for (let i = 0; i <= 6; i++) {
        const u = t - i * 0.013, Q = proj(s.x * u, s.y * u), y = Q.y - this.stoneLift(u, launch) - h * 0.3;
        if (i === 0) ctx.moveTo(Q.x, y); else ctx.lineTo(Q.x, y);
      }
      ctx.stroke(); ctx.restore();
    }
    ctx.save(); ctx.translate(P.x, P.y - lift);
    if (s.fl > 0 && (!launch || !reducedMotion.matches)) ctx.rotate(t * 2 * Math.PI * (s.n % 2 ? 1 : -1));
    if (launch) { ctx.shadowColor = '#122036'; ctx.shadowBlur = 5; }
    ctx.drawImage(im, -w / 2, -h * 0.82, w, h); ctx.restore();
  }

  stoneBadge(s, wide = false) {
    const ctx = this.octx, P = proj(s.x, s.y);
    if (!seen(P, 0) || P.y > H + 10) return;
    const w = rad(looseW(s.n), s.y), im = stoneImage(s.n);
    const size = Math.max(39, w * 0.72), y = P.y - w * im.height / im.width * 0.82 - size * (wide ? 0.65 : 0.38);
    ctx.save(); ctx.fillStyle = STONE_COLORS[s.n]; ctx.strokeStyle = INK; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.roundRect(P.x - size / 2, y - size / 2, size, size, size * 0.32); ctx.fill(); ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `${Math.round(size * 0.86)}px Lilita, Baloo, sans-serif`;
    ctx.fillStyle = INK; ctx.fillText(s.n, P.x, y + 1); ctx.restore();
  }

  frisbee(f, now) {
    const ctx = this.ctx, P = proj(f.x, f.y), im = IMG['props/frisbee-gold.png'], w = rad(0.82, f.y), h = w * im.height / im.width;
    const state = frisbeeState(f), danger = state === 'danger', col = DISC_COLOR[state];
    ctx.save(); ctx.lineJoin = 'round';
    if (danger) {
      // Project the actual world-space collision circle, rather than an estimated screen ellipse.
      groundCircle(ctx, f.x, f.y, FRISBEE_HIT_R);
      ctx.fillStyle = 'rgba(198,52,35,.45)'; ctx.fill();
      ctx.lineWidth = 7; ctx.strokeStyle = INK; ctx.stroke();
      ctx.lineWidth = 3.5; ctx.strokeStyle = col; ctx.stroke();
    } else {
      const r = w * 0.63;
      if (state === 'spent') ctx.setLineDash([7, 6]);
      ctx.beginPath(); ctx.ellipse(P.x, P.y, r, r * 0.5, 0, 0, 6.3);
      ctx.lineWidth = 4.5; ctx.strokeStyle = INK; ctx.stroke();
      ctx.lineWidth = 2; ctx.strokeStyle = col; ctx.stroke();
    }
    ctx.restore();
    const lift = (danger ? 9 : 4) * P.s + Math.sin(now * 3 + f.x) * 1.5;
    ctx.drawImage(im, P.x - w / 2, P.y - h * 0.85 - lift, w, h);
    if (danger) {
      // Solid double chevrons show danger and direction, even without distinguishing the colors.
      const Q = proj(f.x + f.vx * 0.05, f.y + f.vy * 0.05);
      ctx.save(); ctx.translate(P.x, P.y - lift - 7); ctx.rotate(Math.atan2(Q.y - P.y, Q.x - P.x));
      ctx.beginPath();
      for (const x of [-8, 8]) { ctx.moveTo(x - 7, -7); ctx.lineTo(x + 2, 0); ctx.lineTo(x - 7, 7); }
      ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = INK; ctx.lineWidth = 8; ctx.stroke();
      ctx.strokeStyle = '#fff1da'; ctx.lineWidth = 3.5; ctx.stroke(); ctx.restore();
    }
    if (f.sk > 0) {   // stuck in the big circle: shows a small timer ring
      ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(P.x, P.y - h * 0.4 - lift, w * 0.62, -Math.PI / 2, -Math.PI / 2 + Math.min(1, f.sk / C.STUCK) * 6.283); ctx.stroke();
    }
  }

  // Reactions come from confirmed events; they never change movement or expose scores.
  reactToEvent(e, m, now = performance.now() / 1000) {
    const react = (n, mood, duration) => { if (n) this.reactions.set(n, { mood, at: now, until: now + duration }); };
    if (e.k === 'place' || e.k === 'unfreeze' || e.k === 'thaw' || e.k === 'block') {
      react(e.name, 'joy', e.k === 'block' ? 1.1 : 1.8);
      if (e.k === 'thaw') react(e.by, 'joy', 1.8);
    } else if (e.k === 'freeze') {
      react(e.name, 'shock', .46);  // recoil once, then hold the braced pose until thawed
      react(e.by, 'joy', 1.8);
    } else if (e.k === 'collapse' && e.v !== 2) {
      for (const p of m.p) {
        if (p.on && m.roles[p.tm] === 'striker' && hyp(p.x - e.x, p.y - e.y) < 10) react(p.n, 'worry', 1.8);
      }
      react(e.by, 'joy', 1.6);
    }
  }

  gestureFor(V, p, now) {
    const r = this.reactions.get(p.n);
    const age = r && now < r.until ? Math.max(0, now - r.at) : Infinity;
    if (r && age === Infinity) this.reactions.delete(p.n);
    let mood = '';
    if (p.fz > 0) mood = 'shock';
    else if (V.ph === 'playing') {
      if (p.kh || p.ka || p.pr > .01) mood = 'focus';
      else if (age < Infinity && r.mood !== 'shock') mood = r.mood;
      else if (p.c) mood = 'focus';
    }
    const pose = this.poseFor(V, p, mood);
    const motion = !reducedMotion.matches;
    // Feet stay anchored to the real player. These are sprite-only motions, in stage pixels.
    let lift = motion && p.mv && !p.fz ? Math.abs(Math.sin((p.stride ?? 0) * Math.PI)) * 3.5 : 0;
    let tilt = motion && p.mv && !p.fz ? Math.sin(p.f) * .07 : 0, stretch = 1;
    if (mood === 'focus') {
      tilt += p.kh ? .20 : p.ka ? -.10 : p.c ? .12 : .10;
      if (!p.ka) stretch = p.kh || p.pr > .01 ? .91 : .97;
    } else if (mood === 'joy' && motion && age < .82) {
      const phase = age < .46 ? age / .46 : (age - .46) / .36;
      lift += Math.sin(phase * Math.PI) * (age < .46 ? 26 : 15);
      tilt += Math.sin(phase * 2 * Math.PI) * .13;
      stretch += Math.sin(phase * 2 * Math.PI) * .08;
    } else if (mood === 'shock' && motion && age < .46) {
      tilt = -Math.sin(age / .46 * Math.PI) * .30;
      stretch = 1 + Math.sin(age / .46 * Math.PI) * .10;
    } else if (mood === 'worry') {
      tilt -= p.mv ? .22 : 0;
      stretch = p.mv ? .84 : .94;
    }
    return { mood, pose, lift, tilt, stretch };
  }

  poseFor(V, p, mood) {
    if (p.fz > 0) return 'crouch';
    if (V.ph === 'ending') {
      if (!V.practice || V.why === 'time') return 'idle';   // no score verdict before the three-round reveal
      return (p.tm === V.sc ? V.why === 'built' : V.why === 'freeze') ? 'cheer' : 'idle';
    }
    if (p.ka) return 'kick';
    if (p.kh) return 'crouch';  // plant both feet and wind up before the kick
    const bob = (p.stride ?? 0) >= 1;
    if (p.c) return p.mv ? (bob ? 'carry1' : 'carry2') : 'carry1';
    if (p.mv) return bob ? 'run1' : 'run2';
    if (p.pr > .01) return 'crouch';
    if (mood === 'joy') return 'cheer';
    if (mood === 'worry') return 'sad';
    // hiding behind a bush or rock
    for (const o of OBSTACLES) { const dy = o.y - p.y; if (dy > 0.1 && dy < o.r + 0.95 && Math.abs(o.x - p.x) < o.r * 0.9) return 'crouch'; }
    return 'idle';
  }

  // Stage an occluded builder on the top stone while they hold PLACE. The server
  // position, collision, minimap and camera stay on the ice.
  builderStep(V, p, now, dt) {
    const g = this.tg, top = g?.items.at(-1), P = proj(p.x, p.y);
    const old = this.steps.get(p.n);
    const overlapping = top && p.y < -0.02 && P.y > g.top && P.y - BASE_H * P.s < g.base &&
      Math.abs(P.x - g.x) < g.w * 0.5 + 16 * P.s;
    const building = V.ph === 'playing' && p.fz <= 0 && p.j === JOB.place && p.pr > 0 && overlapping;
    const support = building ? top : g?.items[old?.index];
    const mix = reducedMotion.matches ? Number(!!building) : building
      ? Math.min(1, (old?.mix ?? 0) + dt * 9)
      : Math.max(0, (old?.mix ?? 0) - dt * 6);
    if (!mix || !support || p.fz > 0 || V.ph !== 'playing') { this.steps.delete(p.n); return null; }
    this.steps.set(p.n, { index: support.i, mix });
    const center = this.stoneCenter(V, support, now), margin = support.w * 0.24;
    const x = Math.min(center + margin, Math.max(center - margin, P.x));
    const y = support.y - support.h * 0.76;
    // If the tower is high enough to push the sprite offscreen, use foreground depth without lifting.
    if (y < BASE_H * P.s + 48) return { x: P.x, y: P.y, contact: 0 };
    const t = mix * mix * (3 - 2 * mix);
    return { x: P.x + (x - P.x) * t, y: P.y + (y - P.y) * t, contact: t };
  }

  player(V, p, now, opts = {}) {
    const ctx = this.ctx, P = proj(p.x, p.y), { pose, lift, tilt, stretch } = this.gestureFor(V, p, now);
    const col = roleColour(V.roles?.[p.tm], p.tm);      // Strikers wear red, Defenders wear blue
    const im = IMG[`${col}/${pose}.png`];
    const ref = IMG[`${col}/idle.png`], sc = (BASE_H * P.s) / ref.height;
    const w = im.width * sc, h = im.height * sc;
    // Among Us style: the picture flips to the last left / right you walked. A little hysteresis, so near-vertical walking never flickers.
    const cx = Math.cos(p.f), thr = (p.kh || p.ka) ? 0.1 : 0.3;
    let dir = this.dir[p.n]; if (dir === undefined) dir = cx < 0 ? -1 : 1;
    if (p.mv || p.kh || p.ka) { if (dir > 0 && cx < -thr) dir = -1; else if (dir < 0 && cx > thr) dir = 1; }
    this.dir[p.n] = dir; const fl = dir < 0;
    const bob = -lift * P.s;
    const visualH = h * stretch, lean = fl ? -tilt : tilt;
    const step = opts.step, sx = step?.x ?? P.x, sy = step?.y ?? P.y;
    p.sx = sx; p.sy = sy; p.hh = visualH; p.sw = w; p.onStone = !!step;
    ctx.save();
    if (p.fz > 0) {
      const blockH = Math.max(h * 1.14, BASE_H * P.s);
      p.top = P.y - blockH * 1.02;
      ctx.translate(P.x, P.y);
      ctx.save(); ctx.globalAlpha = .95; ctx.rotate(lean); ctx.scale(fl ? -1 : 1, stretch);
      ctx.drawImage(im, -w / 2, -h, w, h);
      ctx.restore();
      this.iceBlock(w * 1.18, blockH, now); ctx.restore();
      this.thawRing(V, p, now);
      return;
    }
    const inMud = !opts.glow && inPuddle(V.puddles, p.x, p.y);
    const trail = !opts.glow && !inMud && p.mv && V.ph === 'playing' ? Math.max(p.mud ?? 0, V.rain ? 0 : (p.wet ?? 0)) : 0;
    // The residue leaves short green scuffs on clean ground, fading as the player walks it off.
    if (trail > 0 && !reducedMotion.matches) {
      const ux = Math.cos(p.f), uy = Math.sin(p.f);
      ctx.beginPath();
      for (const side of [-0.14, 0.14]) {
        const x = p.x - uy * side, y = p.y + ux * side;
        const front = proj(x - ux * 0.12, y - uy * 0.12), back = proj(x - ux * (0.12 + 0.4 * trail), y - uy * (0.12 + 0.4 * trail));
        ctx.moveTo(front.x, front.y); ctx.lineTo(back.x, back.y);
      }
      ctx.lineCap = 'round'; ctx.lineWidth = 5 * P.s;
      ctx.strokeStyle = `rgba(144,237,122,${trail * 0.82})`; ctx.stroke();
    }
    if (step?.contact > 0) {
      ctx.fillStyle = `rgba(21,22,30,${.36 * step.contact})`;
      ctx.beginPath(); ctx.ellipse(sx, sy, w * .29, w * .08, 0, 0, 6.3); ctx.fill();
    }
    ctx.translate(sx, sy + bob * (1 - (step?.contact ?? 0)));
    if (opts.glow) { ctx.shadowColor = '#9fefff'; ctx.shadowBlur = 18; ctx.globalAlpha = .7; }
    ctx.rotate(lean); ctx.scale(fl ? -1 : 1, stretch);
    const ox = pose === 'kick' ? w * 0.06 : 0;
    ctx.drawImage(im, -w / 2 + ox, -h, w, h);
    if (!opts.glow) {
      p.top = sy - visualH + bob * (1 - (step?.contact ?? 0));
      if (p.c) {   // keep the stone in the character's hands through every pose
        const sim = stoneImage(p.c), sw = rad(0.55, p.y), shh = sw * sim.height / sim.width;
        ctx.drawImage(sim, -sw / 2 + w * .02, -h - shh * .55 + sc * 14, sw, shh);
        p.top -= shh * .4;
      }
    }
    ctx.restore();
    if (opts.glow) return;
    // snail when stuck in a puddle
    if (inMud) {
      const sn = IMG['icons/snail.png'], z = 30 * P.s + 8; ctx.drawImage(sn, sx + w * 0.28, sy - h * 0.9, z, z * sn.height / sn.width);
    }
    // progress ring for hold actions
    if (p.pr > 0.01 && p.pr < 1) {
      const rx = rad(0.58, p.y), ry = rx * 0.4;
      ctx.save(); ctx.lineWidth = 6; ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(10,30,70,.5)'; ctx.beginPath(); ctx.ellipse(sx, sy, rx, ry, 0, 0, 6.3); ctx.stroke();
      ctx.strokeStyle = p.j === JOB.thaw ? '#29b6f6' : '#ffe14a';
      ctx.beginPath(); ctx.ellipse(sx, sy, rx, ry, 0, -Math.PI / 2, -Math.PI / 2 + p.pr * 6.283); ctx.stroke(); ctx.restore();
    }
  }

  iceBlock(w, h, now) {
    const ctx = this.ctx, bw = Math.max(w * 1.15, h * 0.62), bh = h * 1.02, d = bw * 0.13;
    const x0 = -bw / 2, y0 = -bh;
    ctx.save();
    // front
    const g = ctx.createLinearGradient(0, y0, 0, 0); g.addColorStop(0, 'rgba(210,248,255,.55)'); g.addColorStop(1, 'rgba(90,190,245,.45)');
    ctx.fillStyle = g; ctx.strokeStyle = 'rgba(235,252,255,.95)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(x0, y0 + d, bw, bh - d, 12); ctx.fill(); ctx.stroke();
    // top face
    ctx.fillStyle = 'rgba(235,252,255,.7)'; ctx.beginPath(); ctx.moveTo(x0 + 8, y0 + d); ctx.lineTo(x0 + d + 8, y0); ctx.lineTo(x0 + bw - 4, y0); ctx.lineTo(x0 + bw - 6, y0 + d); ctx.closePath(); ctx.fill(); ctx.stroke();
    // highlights
    ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x0 + 14, y0 + d + 26); ctx.lineTo(x0 + 14, y0 + d + 78); ctx.stroke();
    ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x0 + bw * 0.62, y0 + d + 18); ctx.lineTo(x0 + bw * 0.62 + 10, y0 + d + 46); ctx.stroke();
    ctx.restore();
  }
  thawRing(V, p, now) {
    const ctx = this.ctx; let prog = 0;
    for (const q of V.players) if (q.j === JOB.thaw && q.tm === p.tm && q !== p && hyp(q.x - p.x, q.y - p.y) < 2.1) prog = Math.max(prog, q.pr);
    const P = proj(p.x, p.y), rx = rad(0.66, p.y), ry = rx * 0.4;
    ctx.save(); ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(210,245,255,.55)'; ctx.beginPath(); ctx.ellipse(P.x, P.y, rx, ry, 0, 0, 6.3); ctx.stroke();
    if (prog > 0) { ctx.strokeStyle = '#29b6f6'; ctx.beginPath(); ctx.ellipse(P.x, P.y, rx, ry, 0, -Math.PI / 2, -Math.PI / 2 + prog * 6.283); ctx.stroke(); }
    ctx.restore();
  }

  hiddenGlow(V, now) {   // a player hiding behind the tower gets a glow so everyone can see him
    const g = this.tg; if (!g || !g.items.length) return;
    for (const p of V.players) {
      if (!p.on || p.onStone || p.fz > 0 || p.y >= 0.02 || Math.abs(p.x) > 1.7) continue;
      const P = proj(p.x, p.y), hh = p.hh || 150;
      if (P.y - hh < g.base && P.y > g.top && Math.abs(P.x - g.x) < g.w * 0.75) this.player(V, p, now, { glow: true });
    }
  }

  // Local player's frame is drawn above the crowd, including when they're frozen or behind the tower.
  localMarker(me) {
    if (!me.on || me.sx === undefined) return;
    const ctx = this.octx, x = me.sx, y = me.sy, top = me.top - 3;
    if (x < -30 || x > W + 30 || y < floorTop - 28 || top > H) return;
    const half = Math.max((me.sw || 0) * (me.fz > 0 ? 0.81 : 0.65), 31), arm = 16;
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath();
    // Corner brackets follow the body; the wider ring anchors them to the player's feet.
    for (const side of [-1, 1]) for (const end of [-1, 1]) {
      const bx = x + side * half, by = end < 0 ? top : y - 18;
      ctx.moveTo(bx - side * arm, by); ctx.lineTo(bx, by); ctx.lineTo(bx, by - end * arm);
    }
    ctx.moveTo(x + half, y + 4); ctx.ellipse(x, y + 4, half, 15, 0, 0, Math.PI * 2);
    ctx.strokeStyle = INK; ctx.lineWidth = 11; ctx.stroke();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 5; ctx.stroke();
    ctx.font = '23px Lilita, Baloo, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 6; ctx.strokeStyle = INK; ctx.fillStyle = GOLD;
    ctx.strokeText('YOU', x, top - 45); ctx.fillText('YOU', x, top - 45); ctx.restore();
  }

  // ---- bubbles and name tags, with the local name drawn last
  tags(V, now) {
    const ctx = this.ctx;
    for (const p of [...V.players.filter((q) => q !== V.me), ...(V.me ? [V.me] : [])]) {
      if (!p.on || p.sx === undefined) continue;
      const P = proj(p.x, p.y); if (!seen(P, 80)) continue;
      if (p.shl > 0 && p.fz <= 0) {   // shield bubble (flickers during the last second)
        const left = p.shl, h = p.hh || 110, r = Math.max(h * 0.62, 40);
        let a = 1; if (left < C.SHIELD_FLICKER) a = 0.35 + 0.65 * Math.abs(Math.sin(now * 22));
        ctx.save(); ctx.globalAlpha = a; ctx.translate(p.sx, p.sy - h * 0.48);
        const g = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r); g.addColorStop(0, 'rgba(150,230,255,.05)'); g.addColorStop(0.8, 'rgba(140,225,255,.28)'); g.addColorStop(1, 'rgba(210,250,255,.75)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, r * 0.8, r, 0, 0, 6.3); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 3; ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.beginPath(); ctx.ellipse(-r * 0.35, -r * 0.45, r * 0.12, r * 0.22, -0.5, 0, 6.3); ctx.fill();
        ctx.restore();
      }
      const top = (p.top !== undefined ? p.top : P.y - 110) - 8;
      const label = p.n.length > 10 ? p.n.slice(0, 9) + '…' : p.n;
      const fs = Math.round(13 + 3 * P.s);
      ctx.font = `${fs}px Lilita, Baloo, sans-serif`; const tw = ctx.measureText(label).width + 22, th = fs + 8;
      ctx.save(); ctx.translate(p.sx, top);
      const g = ctx.createLinearGradient(0, -th, 0, 0);
      if (roleColour(V.roles?.[p.tm], p.tm) === 'red') { g.addColorStop(0, '#f0584c'); g.addColorStop(1, '#b3201c'); } else { g.addColorStop(0, '#4aa0f5'); g.addColorStop(1, '#1b5fc9'); }
      ctx.fillStyle = g; ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(-tw / 2, -th, tw, th, th / 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 2; ctx.fillText(label, 0, -th / 2 + 1);
      ctx.restore();
    }
  }

  // ---- KICK: highlight the frisbee you can kick, and while KICK is held ALWAYS show where the kick will go
  ring(f, col, now, lw = 6) {
    const ctx = this.ctx, P = proj(f.x, f.y), rx = rad(0.7, f.y) * (1 + 0.06 * Math.sin(now * 8)), ry = rx * 0.42;
    ctx.save(); ctx.lineWidth = lw; ctx.strokeStyle = 'rgba(10,30,70,.45)'; ctx.beginPath(); ctx.ellipse(P.x, P.y, rx, ry, 0, 0, 6.3); ctx.stroke();
    ctx.strokeStyle = col; ctx.lineWidth = lw - 2; ctx.beginPath(); ctx.ellipse(P.x, P.y, rx, ry, 0, 0, 6.3); ctx.stroke(); ctx.restore();
  }
  // dotted line from frisbee f in direction (dx,dy). sp0 = speed it will leave with. Bright dots = still dangerous (freezes a Striker), grey dots = it is only rolling.
  trajectory(f, dx, dy, sp0, now, harmless, puddles) {
    const ctx = this.ctx, { bounce, roll: len, danger } = shotPath(f, dx, dy, sp0, puddles);
    const dang = harmless ? 0 : danger;
    const step = 0.6, off = (now * 1.6) % step, n = Math.min(60, Math.floor((len + off) / step));
    ctx.save();
    for (let i = 0; i <= n; i++) {
      const d = i * step - off; if (d < 0.35 || d > len) continue;
      const Q = proj(f.x + dx * d, f.y + dy * d); if (!seen(Q, 40)) continue;
      const r = 8 * Q.s + 2.5, hot = d <= dang;
      ctx.fillStyle = 'rgba(8,25,60,.6)'; ctx.beginPath(); ctx.ellipse(Q.x, Q.y - 4, r + 3.5, (r + 3.5) * 0.85, 0, 0, 6.3); ctx.fill();
      ctx.fillStyle = hot ? '#ffffff' : 'rgba(170,200,235,.95)'; ctx.beginPath(); ctx.ellipse(Q.x, Q.y - 4, r, r * 0.85, 0, 0, 6.3); ctx.fill();
      if (hot) { ctx.strokeStyle = '#ff6a55'; ctx.lineWidth = 2.5; ctx.stroke(); }
    }
    const E = proj(f.x + dx * len, f.y + dy * len), s2 = 14 * E.s + 6;
    if (len >= bounce - 0.01) {   // hits a wall / bush / rock / the tower here
      ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(E.x - s2, E.y - s2 * 0.6); ctx.lineTo(E.x + s2, E.y + s2 * 0.6); ctx.moveTo(E.x + s2, E.y - s2 * 0.6); ctx.lineTo(E.x - s2, E.y + s2 * 0.6);
      ctx.strokeStyle = 'rgba(8,25,60,.8)'; ctx.lineWidth = 9; ctx.stroke(); ctx.strokeStyle = '#ff5a5a'; ctx.lineWidth = 5; ctx.stroke();
    } else {                 // it stops rolling here
      ctx.strokeStyle = 'rgba(8,25,60,.8)'; ctx.lineWidth = 8; ctx.beginPath(); ctx.ellipse(E.x, E.y, s2, s2 * 0.45, 0, 0, 6.3); ctx.stroke(); ctx.strokeStyle = '#bcd6f2'; ctx.lineWidth = 4; ctx.stroke();
    }
    ctx.restore();
  }
  aim(V, now) {
    const me = V.me, L = V.local, ctx = this.ctx; if (!me || !me.on || me.fz > 0 || V.ph !== 'playing') return;
    const { disc: best, inReach: reach } = V.kick;
    const held = !!(L && L.kick), role = V.roles[me.tm];
    if (reach && !held) {
      this.ring(best, '#8ef2ff', now, 9);
      const P = proj(best.x, best.y), y = P.y - 38;
      ctx.save(); ctx.strokeStyle = INK; ctx.fillStyle = '#b1f6ff'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(P.x, y - 10); ctx.lineTo(P.x + 10, y); ctx.lineTo(P.x, y + 10); ctx.lineTo(P.x - 10, y); ctx.closePath(); ctx.stroke(); ctx.fill(); ctx.restore();
    }
    if (role === 'striker') {                                                          // Striker: a kick goes the way you face (and it is harmless)
      if (reach) this.trajectory(best, Math.cos(me.f), Math.sin(me.f), C.STRIKER_KICK, now, true, V.puddles);
      return;
    }
    if (!held) return;
    const a = V.shot?.angle ?? L.aim, dx = Math.cos(a), dy = Math.sin(a), ch = L.charge;
    const col = V.shot?.target ? GOLD : reach ? '#ffffff' : '#ff8a8a';
    // 1. an arrow from the player's feet: always there, so you always see which way you aim
    const A = proj(me.x, me.y), len = 2.4 + 1.6 * ch;
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const T = proj(me.x + dx * len, me.y + dy * len), B0 = proj(me.x + dx * 0.7, me.y + dy * 0.7);
    ctx.setLineDash([14, 11]); ctx.lineDashOffset = -now * 30;
    ctx.strokeStyle = 'rgba(10,30,70,.6)'; ctx.lineWidth = 12; ctx.beginPath(); ctx.moveTo(B0.x, B0.y - 6); ctx.lineTo(T.x, T.y - 6); ctx.stroke();
    ctx.strokeStyle = col; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(B0.x, B0.y - 6); ctx.lineTo(T.x, T.y - 6); ctx.stroke(); ctx.setLineDash([]);
    const ang = Math.atan2(T.y - B0.y, T.x - B0.x), hs = 30;     // arrow head
    ctx.fillStyle = col; ctx.strokeStyle = 'rgba(10,30,70,.7)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(T.x + Math.cos(ang) * hs * 0.6, T.y - 6 + Math.sin(ang) * hs * 0.6); ctx.lineTo(T.x + Math.cos(ang + 2.5) * hs, T.y - 6 + Math.sin(ang + 2.5) * hs); ctx.lineTo(T.x + Math.cos(ang - 2.5) * hs, T.y - 6 + Math.sin(ang - 2.5) * hs); ctx.closePath(); ctx.stroke(); ctx.fill();
    ctx.restore();
    if (!reach) {          // not close enough to a frisbee: say so (and say which one is nearest)
      ctx.save(); ctx.font = '26px Lilita, Baloo, sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 7; ctx.lineJoin = 'round'; ctx.strokeStyle = '#4a0a14'; ctx.fillStyle = '#ffd0d5';
      const moving = V.frisbees.some((f) => hyp(f.x - me.x, f.y - me.y) < C.KICK_REACH);
      const txt = moving ? 'FRISBEE TOO FAST' : best ? 'GET CLOSER TO A FRISBEE' : 'NO FRISBEE READY'; const y = A.y + 34;
      ctx.strokeText(txt, A.x, y); ctx.fillText(txt, A.x, y); ctx.restore();
      return;
    }
    // 2. charge ring around the frisbee + dotted line: as long as the kick will really fly with this much power
    const P = proj(best.x, best.y), rx = rad(0.8, best.y), ry = rx * 0.42;
    ctx.save(); ctx.lineWidth = 8; ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(10,30,70,.55)'; ctx.beginPath(); ctx.ellipse(P.x, P.y, rx, ry, 0, 0, 6.3); ctx.stroke();
    ctx.strokeStyle = `hsl(${55 - ch * 55},100%,58%)`; ctx.beginPath(); ctx.ellipse(P.x, P.y, rx, ry, 0, -Math.PI / 2, -Math.PI / 2 + Math.max(0.03, ch) * 6.283); ctx.stroke(); ctx.restore();
    this.trajectory(best, dx, dy, kickSpeed(ch), now, false, V.puddles);
    if (V.shot?.target) guideRing(ctx, V.shot.target.x, V.shot.target.y, 0.6);
  }

  // =============================================================== OVERLAY (above the controls)
  // Things a finger, a button or a bush can hide are marked here, plus arrows for what is off screen and the mini map.
  overlay(V, now, dt) {
    const ctx = this.octx; ctx.setTransform(this.k, 0, 0, this.k, 0, 0); ctx.clearRect(0, 0, W, H);
    if (!V || !V.ready || !V.me) return;
    if (V.towerView) {
      for (const s of V.stones) if (s.fl <= 0) this.stoneBadge(s, true);
      return;
    }
    this.minimap(V, now);
    this.pingTick(V, now, dt);
    this.hiddenMarks(V, now);
    this.targetMark(V, now);
    if (V.ph === 'playing') {
      this.arrows(V);
      this.goalMark(V);
    }
    V.stones.forEach((s) => { if (s.fl <= 0) this.stoneBadge(s); });
    // Both the shot preview and the personal marker stay above the controls.
    { const c0 = this.ctx; this.ctx = this.octx; try { this.aim(V, now); } finally { this.ctx = c0; } }
    this.hitMark(now);
    this.localMarker(V.me);
  }

  hiddenBy(P, wy) {      // is the screen point P (world depth wy) under a control, the mini map, a bush / rock, or the tower?
    const pad = 26;
    for (const r of BLOCK) if (P.x > r.x0 - pad && P.x < r.x1 + pad && P.y > r.y0 - pad - 20 && P.y < r.y1 + pad) return true;
    for (const o of OBSTACLES) {
      if (o.y <= wy) continue;                                         // only things in FRONT of it can cover it
      const Q = proj(o.x, o.y), w = rad(o.r * 2.35, o.y) * 0.8, h = w * 0.9;
      if (P.x > Q.x - w / 2 && P.x < Q.x + w / 2 && P.y > Q.y - h && P.y < Q.y + 6) return true;
    }
    const g = this.tg; if (g && g.items.length && wy < 0 && Math.abs(P.x - g.x) < g.w * 0.45 && P.y > g.top && P.y < g.base) return true;
    return false;
  }
  hiddenMarks(V, now) {
    const ctx = this.octx;
    const mark = (f, col, lift) => {
      const P = proj(f.x, f.y); if (!seen(P, -10) || P.y > H + 20) return;
      const A = { x: P.x, y: P.y - lift };
      if (!this.hiddenBy(A, f.y)) return;
      const r = 22 + 5 * Math.sin(now * 7);
      ctx.save(); ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(10,30,70,.75)'; ctx.beginPath(); ctx.arc(A.x, A.y, r, 0, 6.3); ctx.stroke();
      ctx.lineWidth = 4; ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(A.x, A.y, r, 0, 6.3); ctx.stroke();
      const by = A.y - r - 14 - 4 * Math.abs(Math.sin(now * 6));                  // bouncing arrow above the ring
      ctx.fillStyle = col; ctx.strokeStyle = 'rgba(10,30,70,.8)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(A.x, by + 12); ctx.lineTo(A.x - 11, by - 6); ctx.lineTo(A.x + 11, by - 6); ctx.closePath(); ctx.stroke(); ctx.fill();
      ctx.restore();
    };
    V.frisbees.forEach((f) => { if (!V.kick?.inReach || V.kick.disc !== f) mark(f, DISC_COLOR[frisbeeState(f)], 12); });
  }
  goalMark(V) {
    const target = V.guide?.target;
    if (!target) return;
    const P = proj(target.x, target.y);
    if (!onFloor(P)) return;
    const c = this.octx;
    c.save(); c.lineJoin = 'round';
    if (!target.tower) guideRing(c, target.x, target.y, 0.74); // the stone already has a number badge
    else if (hyp(V.me.x, V.me.y) > C.RING_R + C.PLACE_SLACK) {
      this.goalTag(target.label, Math.min(W - 76, Math.max(76, P.x)), Math.max(84, (this.tg?.top ?? P.y) - 48), true);
    }
    c.restore();
  }
  goalTag(label, x, y, pointer = false) {
    const c = this.octx;
    c.font = '26px Lilita, Baloo, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const width = c.measureText(label).width + 24;
    c.lineWidth = 2.5; c.fillStyle = INK; c.strokeStyle = GOLD;
    c.beginPath(); c.roundRect(x - width / 2, y - 17, width, 34, 10); c.fill(); c.stroke();
    c.fillStyle = GOLD; c.fillText(label, x, y + 1);
    if (pointer) { c.beginPath(); c.moveTo(x - 8, y + 17); c.lineTo(x + 8, y + 17); c.lineTo(x, y + 27); c.closePath(); c.fill(); }
  }
  hitMark(now) {
    if (!this.hit) return;
    const t = Math.max(0, (now - this.hit.at) / 0.64);
    if (t >= 1) { this.hit = null; return; }
    const c = this.octx;
    c.save(); c.globalAlpha = 1 - t;
    groundCircle(c, this.hit.x, this.hit.y, 0.4 + t);
    c.strokeStyle = INK; c.lineWidth = 10; c.stroke();
    c.strokeStyle = '#c7efff'; c.lineWidth = 5; c.stroke(); c.restore();
  }
  // practice: a big gold arrow over the thing the coach is talking about
  targetMark(V, now) {
    const t = this.tgt; if (!t) return;
    const ctx = this.octx, P = proj(t.x, t.y); if (!seen(P, -10) || P.y > H) return;
    const pulse = 0.5 + 0.5 * Math.sin(now * 6), bob = 8 * Math.abs(Math.sin(now * 5)), ay = P.y - (t.lift || 70) - bob;
    ctx.save(); ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(10,30,70,.7)'; ctx.beginPath(); ctx.ellipse(P.x, P.y, 34 + 8 * pulse, 15 + 3 * pulse, 0, 0, 6.3); ctx.stroke();
    ctx.lineWidth = 5; ctx.strokeStyle = '#ffd24a'; ctx.stroke();
    ctx.fillStyle = '#ffd24a'; ctx.strokeStyle = 'rgba(10,30,70,.85)'; ctx.lineWidth = 5; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(P.x, ay + 26); ctx.lineTo(P.x - 22, ay - 6); ctx.lineTo(P.x - 8, ay - 6); ctx.lineTo(P.x - 8, ay - 28); ctx.lineTo(P.x + 8, ay - 28); ctx.lineTo(P.x + 8, ay - 6); ctx.lineTo(P.x + 22, ay - 6); ctx.closePath(); ctx.stroke(); ctx.fill();
    ctx.restore();
  }
  setTarget(t) { this.tgt = t; }
  pingTick(V, now, dt) {      // a short ring where a frisbee has just come to rest
    const ctx = this.octx;
    V.frisbees.forEach((f, i) => { const sp = hyp(f.vx, f.vy), was = this.frPrev[i] || 0; if (was > 0.6 && sp < 0.15) this.pings.push({ x: f.x, y: f.y, t: 0 }); this.frPrev[i] = sp; });
    for (const g of this.pings) {
      g.t += dt; const P = proj(g.x, g.y), k = g.t / 1.1; if (k >= 1 || !seen(P, 0)) continue;
      ctx.save(); ctx.globalAlpha = 1 - k; ctx.strokeStyle = '#7ff0ff'; ctx.lineWidth = 5; ctx.beginPath(); ctx.ellipse(P.x, P.y, 14 + 70 * k, (14 + 70 * k) * 0.45, 0, 0, 6.3); ctx.stroke(); ctx.restore();
    }
    this.pings = this.pings.filter((g) => g.t < 1.1);
  }
  arrows(V) {
    const ctx = this.octx, me = V.me, role = V.roles[me.tm], list = [], used = [];
    const near = (arr, n) => arr.map((o) => ({ o, d: hyp(o.x - me.x, o.y - me.y) })).sort((a, b) => a.d - b.d).slice(0, n).map((e) => e.o);
    if (V.panning) list.push({ x: me.x, y: me.y, label: 'YOU', c: GOLD });
    const target = V.guide?.target ?? this.tgt;
    if (me.fz <= 0 && target) list.push({ ...target, c: GOLD });
    if (me.fz <= 0 && role === 'striker') {
      near(V.players.filter((p) => p.on && p.tm === me.tm && p.fz > 0), 1).forEach((p) => list.push({ ...p, c: '#bfeeff' }));
      near(V.frisbees.filter((f) => frisbeeState(f) === 'danger'), 1).forEach((f) => list.push({ ...f, c: DISC_COLOR.danger, danger: true }));
    } else if (me.fz <= 0) {
      const disc = V.kick?.disc;
      if (disc) list.push({ ...disc, c: DISC_COLOR.ready });
      near(V.players.filter((p) => p.on && p.tm !== me.tm && p.fz <= 0), 1).forEach((p) => list.push({ ...p, c: roleColour(V.roles[p.tm], p.tm) === 'red' ? '#ff9187' : '#9bd1ff' }));
    }
    const cx = W / 2, cy = 470, X0 = 54, X1 = W - 54, Y0a = V.panning ? 320 : 200, Y1a = 610;
    for (const a of list) {
      const P = proj(a.x, a.y);
      if (onFloor(P)) continue;
      const dx = V.panning ? P.x - cx : (a.x - me.x) * 72;
      const dy = V.panning ? P.y - cy : (a.y - me.y) * 36;
      const l = hyp(dx, dy) || 1, ux = dx / l, uy = dy / l;
      let k = 1e9; if (ux > 0) k = Math.min(k, (X1 - cx) / ux); else if (ux < 0) k = Math.min(k, (X0 - cx) / ux);
      if (uy > 0) k = Math.min(k, (Y1a - cy) / uy); else if (uy < 0) k = Math.min(k, (Y0a - cy) / uy);
      const x = cx + ux * k, y = cy + uy * k, ang = Math.atan2(uy, ux), dist = Math.round(hyp(a.x - me.x, a.y - me.y));
      if (used.some((u) => hyp(u.x - x, u.y - y) < 100)) continue; // don't pile secondary arrows onto the primary goal
      used.push({ x, y });
      ctx.save(); ctx.translate(x, y); ctx.globalAlpha = 0.95;
      ctx.rotate(ang); ctx.fillStyle = a.c; ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.lineJoin = 'round';
      for (const off of a.danger ? [-13, 4] : [0]) {
        ctx.beginPath(); ctx.moveTo(20 + off, 0); ctx.lineTo(-10 + off, -15); ctx.lineTo(-3 + off, 0); ctx.lineTo(-10 + off, 15); ctx.closePath(); ctx.stroke(); ctx.fill();
      }
      ctx.rotate(-ang);
      const ty = uy > 0 ? -28 : 32;
      if (a.label) this.goalTag(a.label, Math.min(W - 74, Math.max(74, x)) - x, ty);
      else {
        ctx.font = '20px Lilita, Baloo, sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.fillStyle = '#fff';
        ctx.strokeText(dist, -ux * 4, ty); ctx.fillText(dist, -ux * 4, ty);
      }
      ctx.restore();
    }
  }
  minimap(V, now) {
    const ctx = this.octx, me = V.me, M = MINI, sc = M.w / (2 * C.AX);
    const mx = (x) => M.x + (x + C.AX) * sc, my = (y) => M.y + (y - C.AY_MIN) * sc;
    ctx.save();
    ctx.fillStyle = 'rgba(8,24,56,.9)'; ctx.strokeStyle = 'rgba(150,200,255,.85)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.roundRect(M.x - 4, M.y - 4, M.w + 8, M.h + 8, 12); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.rect(M.x, M.y, M.w, M.h); ctx.clip();
    ctx.fillStyle = 'rgba(60,120,210,.35)'; ctx.fillRect(M.x, M.y, M.w, M.h);
    // faint landmarks (not players): the big circle and the tower
    ctx.setLineDash([4, 4]); ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(mx(0), my(0), C.CIRCLE_R * sc, C.CIRCLE_R * sc, 0, 0, 6.3); ctx.stroke(); ctx.setLineDash([]);
    const target = V.guide?.target;
    ctx.fillStyle = target?.tower ? GOLD : '#b7a675'; ctx.beginPath(); ctx.arc(mx(0), my(0), target?.tower ? 5.5 : 3.2, 0, 6.3); ctx.fill();
    // the area the camera shows
    const vr = viewRect(); ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 1.5; ctx.strokeRect(mx(vr.x0), my(vr.y0), (vr.x1 - vr.x0) * sc, (vr.y1 - vr.y0) * sc);
    if (V.panning && V.local.kick && V.kick?.inReach) {
      const f = V.kick.disc, a = V.shot?.angle ?? V.local.aim, dx = Math.cos(a), dy = Math.sin(a);
      const len = shotPath(f, dx, dy, kickSpeed(V.local.charge), V.puddles).danger;
      ctx.beginPath(); ctx.moveTo(mx(f.x), my(f.y)); ctx.lineTo(mx(f.x + dx * len), my(f.y + dy * len));
      ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.stroke();
      ctx.setLineDash([4, 3]); ctx.strokeStyle = '#fff1a6'; ctx.lineWidth = 2.5; ctx.stroke(); ctx.setLineDash([]);
    }
    for (const s of V.stones) {
      if (s.fl > 0) continue;
      const marked = s.n === target?.n;
      ctx.fillStyle = STONE_COLORS[s.n]; ctx.strokeStyle = marked ? GOLD : INK; ctx.lineWidth = marked ? 2.5 : 1.5;
      ctx.beginPath(); ctx.arc(mx(s.x), my(s.y), marked ? 5.5 : 2.6, 0, 6.3); ctx.fill(); ctx.stroke();
    }
    for (const f of V.frisbees) {
      const x = mx(f.x), y = my(f.y), state = frisbeeState(f);
      ctx.fillStyle = DISC_COLOR[state]; ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.beginPath();
      if (state === 'danger') { ctx.moveTo(x, y - 6); ctx.lineTo(x + 6, y + 4); ctx.lineTo(x - 6, y + 4); ctx.closePath(); }
      else if (state === 'ready') { ctx.moveTo(x, y - 5); ctx.lineTo(x + 5, y); ctx.lineTo(x, y + 5); ctx.lineTo(x - 5, y); ctx.closePath(); }
      else ctx.rect(x - 4, y - 1.5, 8, 3);
      ctx.fill(); ctx.stroke();
    }
    // teammates (never the other team)
    for (const p of V.players) {
      if (!p.on || p.tm !== me.tm || p.n === me.n) continue;
      const x = mx(p.x), y = my(p.y), col = roleColour(V.roles[p.tm], p.tm) === 'red' ? '#ff5a4d' : '#4aa0f5';
      if (p.fz > 0) { ctx.globalAlpha = 0.55 + 0.45 * Math.abs(Math.sin(now * 5)); ctx.fillStyle = '#c8f2ff'; ctx.strokeStyle = '#1e90d6'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 5.5, 0, 6.3); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#1e90d6'; ctx.beginPath(); for (let i = 0; i < 3; i++) { const a = i * 1.047; ctx.moveTo(x + Math.cos(a) * 4, y + Math.sin(a) * 4); ctx.lineTo(x - Math.cos(a) * 4, y - Math.sin(a) * 4); } ctx.stroke(); ctx.globalAlpha = 1; }
      else { ctx.fillStyle = col; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 4.2, 0, 6.3); ctx.fill(); ctx.stroke(); }
    }
    // Defenders also see the Strikers (the people they must hit); Strikers never see the Defenders
    if (V.roles[me.tm] === 'defender') for (const p of V.players) {
      if (!p.on || p.tm === me.tm) continue;
      const x = mx(p.x), y = my(p.y), col = roleColour(V.roles[p.tm], p.tm) === 'red' ? '#ff5a4d' : '#4aa0f5';
      ctx.fillStyle = p.fz > 0 ? '#c8f2ff' : col; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y - 6); ctx.lineTo(x + 5.5, y + 4); ctx.lineTo(x - 5.5, y + 4); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    // me
    { const x = mx(me.x), y = my(me.y), r = 5 + 1.5 * Math.sin(now * 6); ctx.strokeStyle = 'rgba(255,225,70,.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r + 3, 0, 6.3); ctx.stroke();
      ctx.fillStyle = '#ffd83a'; ctx.strokeStyle = '#3a2400'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x, y, 5, 0, 6.3); ctx.fill(); ctx.stroke(); }
    ctx.restore();
  }

  // ---- weather particles
  weatherFx(V, now, dt) {
    const ctx = this.ctx, wx = V.wx; if (!wx) return;
    if (wx.st === 'active' && wx.type === 'wind') {
      const dx = Math.cos(wx.ang), dy = Math.sin(wx.ang) * 0.55, l = hyp(dx, dy), ux = dx / l, uy = dy / l;
      while (this.wind.length < 34) this.wind.push({ x: Math.random() * W, y: 300 + Math.random() * 560, l: 60 + Math.random() * 110, v: 700 + Math.random() * 500 });
      ctx.save(); ctx.lineCap = 'round';
      for (const s of this.wind) {
        s.x += ux * s.v * dt; s.y += uy * s.v * dt;
        if (s.x < -200 || s.x > W + 200 || s.y < 280 || s.y > H + 20) { s.x = ux > 0 ? -150 : W + 150; s.y = 300 + Math.random() * 560; if (Math.abs(ux) < 0.3) { s.x = Math.random() * W; s.y = uy > 0 ? 290 : H; } }
        ctx.strokeStyle = 'rgba(235,248,255,.38)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - ux * s.l, s.y - uy * s.l); ctx.stroke();
      }
      ctx.restore();
    } else this.wind.length = 0;
    if (wx.st === 'active' && wx.type === 'rain') {
      while (this.rain.length < 90) this.rain.push({ x: Math.random() * W, y: Math.random() * H, v: 700 + Math.random() * 400 });
      ctx.save(); ctx.strokeStyle = 'rgba(150,255,120,.55)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      for (const r of this.rain) { r.y += r.v * dt; r.x -= 60 * dt; if (r.y > H) { r.y = -20; r.x = Math.random() * W; } ctx.beginPath(); ctx.moveTo(r.x, r.y); ctx.lineTo(r.x + 5, r.y - 22); ctx.stroke(); }
      ctx.restore();
    } else this.rain.length = 0;
    // ambient snow
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    for (const f of this.flakes) { f.y += f.s * dt; f.x += Math.sin(now + f.p) * 10 * dt; if (f.y > H) { f.y = -5; f.x = Math.random() * W; } ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.3); ctx.fill(); }
  }

  fx(dt) {
    const ctx = this.ctx;
    for (const p of this.parts) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 520 * dt; const a = 1 - p.t / p.life; if (a > 0) { const O = proj(p.wx, p.wy); ctx.globalAlpha = a; ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(O.x + p.x, O.y + p.y, p.r * a + 1, 0, 6.3); ctx.fill(); } }
    ctx.globalAlpha = 1; this.parts = this.parts.filter((p) => p.t < p.life);
    for (const p of this.pops) {
      p.t += dt; const P = proj(p.x, p.y), a = Math.min(1, 2.2 - p.t * 1.1), s = Math.min(1, p.t * 6) * 1 + 0.4;
      if (a <= 0) continue;
      ctx.save(); ctx.globalAlpha = a; ctx.font = `${Math.round(58 * s)}px Lilita, Baloo, sans-serif`; ctx.textAlign = 'center'; ctx.lineWidth = 9; ctx.strokeStyle = '#0b3a0f'; ctx.fillStyle = p.color; ctx.lineJoin = 'round';
      const yy = P.y - 130 - p.t * 70; ctx.strokeText(p.text, P.x, yy); ctx.fillText(p.text, P.x, yy); ctx.restore();
    }
    this.pops = this.pops.filter((p) => p.t < 2);
  }
}
