// Canvas renderer: 3/4 "balcony" view of the arena (matches the final screens).
import { C, OBSTACLES } from '/shared/constants.js';

export const W = 1536, H = 864;
const Y0 = 292, Y1 = 872;        // screen rows of the far / near edge of the floor
const S0 = 0.62;                 // sprite scale at the far edge (1.0 at the near edge)
const SX = 80;                   // px per world unit at the near edge
const BASE_H = 196;              // player height (px) at the near edge
const hyp = Math.hypot;

export function proj(x, y) {
  let v = (y - C.AY_MIN) / (C.AY_MAX - C.AY_MIN);
  const g = (S0 * v + (1 - S0) * v * v / 2) / (S0 + (1 - S0) / 2);
  return { x: W / 2 + x * SX * (0.85 + 0.15 * v), y: Y0 + (Y1 - Y0) * g, s: S0 + (1 - S0) * v, u: SX * (0.85 + 0.15 * v) };
}
const rad = (r, y) => r * proj(0, y).u;     // world radius -> horizontal px at depth y

export const IMG = {};
const NAMES = ['arena-bg.jpg'];
['red', 'blue'].forEach((t) => ['run1', 'run2', 'carry1', 'carry2', 'idle', 'kick', 'cheer', 'sad', 'crouch', 'head'].forEach((p) => NAMES.push(`${t}/${p}.png`)));
for (let i = 1; i <= 7; i++) NAMES.push(`stones/s${i}.png`);
NAMES.push('stones/pad.png', 'props/bush1.png', 'props/bush2.png', 'props/bush3.png', 'props/rock1.png', 'props/rock2.png', 'props/rock3.png', 'props/frisbee.png', 'props/crystal.png', 'props/pine.png');
NAMES.push('ui/btn_kick.png', 'ui/btn_action.png', 'ui/joy_base.png', 'ui/joy_knob.png', 'logo.png', 'menu-bg.jpg');
['crown', 'trophy', 'lock', 'snail', 'clock', 'pebbles', 'ice', 'swap', 'chip_red', 'chip_blue', 'wind', 'rain'].forEach((n) => NAMES.push(`icons/${n}.png`));
export function loadAssets(onProgress) {
  let done = 0;
  return Promise.all(NAMES.map((n) => new Promise((res) => {
    const im = new Image(); im.onload = im.onerror = () => { done++; onProgress && onProgress(done / NAMES.length); res(); };
    im.src = '/assets/' + n; IMG[n] = im;
  })));
}

const towerW = (n) => 0.78 + 0.13 * n;      // tower stone width (world units)
const looseW = (n) => 0.5 + 0.07 * n;     // stone lying on the floor

export class Renderer {
  constructor(canvas) {
    this.cv = canvas; this.ctx = canvas.getContext('2d');
    this.parts = []; this.pops = []; this.flakes = [];
    for (let i = 0; i < 28; i++) this.flakes.push({ x: Math.random() * W, y: Math.random() * H, r: 1 + Math.random() * 2.2, s: 8 + Math.random() * 14, p: Math.random() * 6 });
    this.wind = []; this.rain = [];
    this.shake = 0; this.flip = {}; this.lastNow = 0; this.cloud = 0;
  }
  setScale(k) { this.k = k; this.cv.width = Math.round(W * k); this.cv.height = Math.round(H * k); }

  // ---- effects triggered by server events
  addPop(text, x, y, color = '#7dff7a') { this.pops.push({ text, x, y, t: 0, color }); }
  burst(x, y, n = 14, colors = ['#bff4ff', '#fff', '#6fd6ff']) {
    const P = proj(x, y);
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, s = 60 + Math.random() * 220; this.parts.push({ x: P.x, y: P.y - 60 * P.s, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 90, t: 0, life: 0.5 + Math.random() * 0.4, c: colors[i % colors.length], r: 2 + Math.random() * 4 }); }
  }
  dust(x, y) { const P = proj(x, y); for (let i = 0; i < 8; i++) { const a = Math.random() * 6.28; this.parts.push({ x: P.x, y: P.y, vx: Math.cos(a) * 60, vy: Math.sin(a) * 25 - 20, t: 0, life: 0.5, c: 'rgba(235,245,255,.8)', r: 4 + Math.random() * 4 }); } }
  doShake(v) { this.shake = v; }

  // ---------------------------------------------------------------- main draw
  draw(V, now) {
    const ctx = this.ctx, dt = Math.min(0.05, now - this.lastNow || 0.016); this.lastNow = now;
    ctx.setTransform(this.k, 0, 0, this.k, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (this.shake > 0) { this.shake = Math.max(0, this.shake - dt * 2.5); ctx.translate((Math.random() - .5) * 14 * this.shake, (Math.random() - .5) * 14 * this.shake); }
    ctx.drawImage(IMG['arena-bg.jpg'], 0, 0, W, H);
    this.sky(V, now);
    if (!V || !V.ready) return;
    this.floor(V, now);
    // ---- depth-sorted entities
    const ents = [];
    OBSTACLES.forEach((o) => ents.push({ y: o.y + 0.01, f: () => this.obstacle(o) }));
    ents.push({ y: 0, f: () => this.tower(V, now) });
    V.stones.forEach((s) => ents.push({ y: s.y2, f: () => this.looseStone(s, now) }));
    V.frisbees.forEach((f) => ents.push({ y: f.y, f: () => this.frisbee(f, now) }));
    V.players.forEach((p) => { if (p.on) ents.push({ y: p.y + 0.02, f: () => this.player(V, p, now) }); });
    ents.sort((a, b) => a.y - b.y).forEach((e) => e.f());
    this.hiddenGlow(V, now);
    this.aim(V, now);
    this.tags(V, now);
    this.weatherFx(V, now, dt);
    this.fx(dt);
    ctx.setTransform(this.k, 0, 0, this.k, 0, 0);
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

  // ---- floor decorations: big circle, tower ring, puddles, YOU ring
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
    ctx.strokeStyle = 'rgba(235,250,255,.95)'; ctx.lineWidth = 5.5; ctx.lineCap = 'round'; ctx.shadowColor = 'rgba(120,220,255,.95)'; ctx.shadowBlur = 12;
    ctx.setLineDash([16, 15]); ctx.lineDashOffset = -now * 14;
    ctx.beginPath();
    for (let i = 0; i <= 120; i++) { const a = i / 120 * Math.PI * 2, P = proj(Math.cos(a) * C.CIRCLE_R, Math.sin(a) * C.CIRCLE_R); i ? ctx.lineTo(P.x, P.y) : ctx.moveTo(P.x, P.y); }
    ctx.stroke(); ctx.restore();
    // tower pad + gold ring
    const P0 = proj(0, 0), pad = IMG['stones/pad.png'];
    const pw = rad(3.0, 0); ctx.drawImage(pad, P0.x - pw / 2, P0.y - pw * pad.height / pad.width * 0.62, pw, pw * pad.height / pad.width);
    const rr = C.RING_R, prog = Math.min(1, V.tower.ct / C.FINAL_STAND);
    ctx.save(); ctx.lineWidth = 8; ctx.lineCap = 'butt'; ctx.shadowColor = 'rgba(255,200,60,.95)'; ctx.shadowBlur = 16 + (prog > 0 ? 10 : 0); ctx.strokeStyle = prog > 0 ? '#fff2a8' : '#ffd24a';
    for (let q = 0; q < 4; q++) {
      ctx.beginPath();
      for (let i = 0; i <= 24; i++) { const a = (q * 90 + 8 + i / 24 * 74) * Math.PI / 180, P = proj(Math.cos(a) * rr, Math.sin(a) * rr * 0.92); i ? ctx.lineTo(P.x, P.y) : ctx.moveTo(P.x, P.y); }
      ctx.stroke();
    }
    if (prog > 0) {   // tower complete: ring fills while the 4 seconds run
      ctx.strokeStyle = '#7dffb0'; ctx.shadowColor = '#7dffb0'; ctx.lineWidth = 10; ctx.beginPath();
      for (let i = 0; i <= 60; i++) { const a = -Math.PI / 2 + i / 60 * prog * Math.PI * 2, P = proj(Math.cos(a) * (rr + 0.35), Math.sin(a) * (rr + 0.35) * 0.92); i ? ctx.lineTo(P.x, P.y) : ctx.moveTo(P.x, P.y); }
      ctx.stroke();
    }
    ctx.restore();
    // YOU ring
    const me = V.me;
    if (me && me.on) {
      const P = proj(me.x, me.y), rx = rad(0.85, me.y), ry = rx * 0.4;
      ctx.save(); ctx.strokeStyle = '#ffd23a'; ctx.lineWidth = 5; ctx.shadowColor = '#ffb300'; ctx.shadowBlur = 14;
      ctx.beginPath(); ctx.ellipse(P.x, P.y - 2, rx, ry, 0, 0, 6.3); ctx.stroke();
      ctx.globalAlpha = .35; ctx.lineWidth = 12; ctx.stroke(); ctx.restore();
    }
    // shadows
    const sh = (x, y, rw) => { const P = proj(x, y); ctx.fillStyle = 'rgba(5,25,70,.30)'; ctx.beginPath(); ctx.ellipse(P.x, P.y, rad(rw, y), rad(rw, y) * 0.3, 0, 0, 6.3); ctx.fill(); };
    V.players.forEach((p) => p.on && sh(p.x, p.y, p.fz > 0 ? 0.6 : 0.42));
    V.frisbees.forEach((f) => sh(f.x, f.y, 0.38));
    V.stones.forEach((s) => s.fl <= 0 && sh(s.x, s.y, looseW(s.n) * 0.5));
  }

  obstacle(o) {
    const ctx = this.ctx, P = proj(o.x, o.y), im = IMG[`props/${o.k === 'b' ? 'bush' : 'rock'}${o.v}.png`];
    const w = rad(o.r * 2.35, o.y), h = w * im.height / im.width;
    ctx.fillStyle = 'rgba(5,25,70,.22)'; ctx.beginPath(); ctx.ellipse(P.x, P.y - 4, w * 0.45, w * 0.13, 0, 0, 6.3); ctx.fill();
    ctx.drawImage(im, P.x - w / 2, P.y - h + h * 0.12, w, h);
  }

  towerGeom(V) {
    const P0 = proj(0, 0), list = V.tower.s, out = []; let cur = P0.y + 6;
    list.forEach((n, i) => {
      const im = IMG[`stones/s${n}.png`], w = rad(towerW(n), 0), h = w * im.height / im.width, step = h * 0.5;
      out.push({ n, im, w, h, y: cur, step, i }); cur -= step;
    });
    const top = out.length ? out[out.length - 1].y - out[out.length - 1].h : P0.y;
    return { items: out, x: P0.x, base: P0.y, top, w: out.length ? out[0].w : 0 };
  }
  tower(V, now) {
    const ctx = this.ctx, g = this.towerGeom(V); this.tg = g;
    const wob = V.tower.wb ? 1 : 0;
    g.items.forEach((s) => {
      const k = (s.i + 1) / 7, off = wob ? Math.sin(now * 17 + s.i * 0.7) * 5.5 * k : 0;
      const x = g.x + off;
      ctx.fillStyle = 'rgba(5,25,70,.25)'; if (s.i === 0) { ctx.beginPath(); ctx.ellipse(g.x, g.base + 4, s.w * 0.52, s.w * 0.14, 0, 0, 6.3); ctx.fill(); }
      ctx.drawImage(s.im, x - s.w / 2, s.y - s.h, s.w, s.h);
      if (s.i < g.items.length - 1) {   // the next stone hides the painted number: write it on the front rim
        ctx.save(); ctx.font = `800 ${Math.max(11, s.step * 0.78)}px Baloo, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(210,205,190,.6)'; ctx.fillStyle = '#1c1c1c'; ctx.strokeText(s.n, x, s.y - s.step * 0.48); ctx.fillText(s.n, x, s.y - s.step * 0.48); ctx.restore();
      }
    });
  }

  looseStone(s, now) {
    const ctx = this.ctx, im = IMG[`stones/s${s.n}.png`];
    let x = s.x, y = s.y, lift = 0;
    if (s.fl > 0) { const dur = s.dur || 0.7, t = 1 - s.fl / dur; x = s.x * t; y = s.y * t; lift = Math.sin(Math.PI * Math.min(1, t)) * 150; }
    s.y2 = y;
    const P = proj(x, y), w = rad(looseW(s.n), y), h = w * im.height / im.width;
    if (lift) { ctx.fillStyle = 'rgba(5,25,70,.25)'; ctx.beginPath(); ctx.ellipse(P.x, P.y, w * .4, w * .12, 0, 0, 6.3); ctx.fill(); }
    ctx.save(); ctx.translate(P.x, P.y - lift); if (s.fl > 0) ctx.rotate((1 - s.fl) * 6 * (s.n % 2 ? 1 : -1));
    ctx.drawImage(im, -w / 2, -h * 0.82, w, h); ctx.restore();
  }

  frisbee(f, now) {
    const ctx = this.ctx, P = proj(f.x, f.y), im = IMG['props/frisbee.png'], w = rad(1.0, f.y), h = w * im.height / im.width;
    const sp = hyp(f.vx, f.vy), fast = sp >= C.FAST;
    if (sp > 1.5) {   // trail
      const Q = proj(f.x - f.vx * 0.05, f.y - f.vy * 0.05);
      for (let i = 1; i <= 6; i++) { const t = i / 6, X = P.x + (Q.x - P.x) * t * 3, Y = P.y + (Q.y - P.y) * t * 3; ctx.globalAlpha = 0.35 * (1 - t); ctx.drawImage(im, X - w * (1 - t * .3) / 2, Y - h * 0.8 - 8, w * (1 - t * .3), h * (1 - t * .3)); }
      ctx.globalAlpha = 1;
    }
    const lift = (fast ? 10 : 4) * P.s + Math.sin(now * 3 + f.x) * 1.5;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(P.x, P.y - lift - 4, 2, P.x, P.y - lift - 4, w * 0.95); g.addColorStop(0, fast ? 'rgba(120,230,255,.75)' : 'rgba(100,210,255,.5)'); g.addColorStop(1, 'rgba(80,190,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(P.x, P.y - lift - 4, w * 0.95, 0, 6.3); ctx.fill(); ctx.restore();
    ctx.drawImage(im, P.x - w / 2, P.y - h * 0.85 - lift, w, h);
    if (f.sk > 0) {   // stuck in the big circle: shows a small timer ring
      ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(P.x, P.y - h * 0.4 - lift, w * 0.62, -Math.PI / 2, -Math.PI / 2 + Math.min(1, f.sk / C.STUCK) * 6.283); ctx.stroke();
    }
  }

  poseFor(V, p, now) {
    if (p.fz > 0) return 'idle';
    if (V.ph === 'ending') { const sTeam = V.sc, won = V.why === 'built'; const strikerSide = p.tm === sTeam; return (strikerSide ? won : !won) ? 'cheer' : 'sad'; }
    if (p.ka) return 'kick';
    if (p.kh) return 'kick';
    const bob = Math.floor(now * 7 + (p.n.length)) % 2;
    if (p.c) return p.mv ? (bob ? 'carry1' : 'carry2') : 'carry1';
    if (p.mv) return bob ? 'run1' : 'run2';
    // hiding behind a bush or rock
    for (const o of OBSTACLES) { const dy = o.y - p.y; if (dy > 0.1 && dy < o.r + 0.95 && Math.abs(o.x - p.x) < o.r * 0.9) return 'crouch'; }
    return 'idle';
  }

  player(V, p, now, opts = {}) {
    const ctx = this.ctx, P = proj(p.x, p.y), pose = this.poseFor(V, p, now), im = IMG[`${p.tm}/${pose}.png`];
    const ref = IMG[`${p.tm}/idle.png`], sc = (BASE_H * P.s) / ref.height;
    const w = im.width * sc, h = im.height * sc;
    const cx = Math.cos(p.f);
    if (Math.abs(cx) > 0.2) this.flip[p.n] = cx < 0;
    const fl = !!this.flip[p.n];
    const bob = p.mv && !p.fz ? -Math.abs(Math.sin(now * 14)) * 3.5 * P.s : 0;
    p.sx = P.x; p.sy = P.y; p.hh = h; p.sw = w;
    ctx.save();
    if (p.fz > 0) {   // frozen: tinted kid inside an ice block
      ctx.translate(P.x, P.y);
      ctx.globalAlpha = 0.95; ctx.drawImage(im, -w / 2, -h, w, h);
      this.iceBlock(w, h, now); ctx.restore();
      this.thawRing(V, p, now);
      return;
    }
    ctx.translate(P.x, P.y + bob);
    if (opts.glow) { ctx.shadowColor = '#9fefff'; ctx.shadowBlur = 18; ctx.globalAlpha = .7; }
    ctx.scale(fl ? -1 : 1, 1);
    const ox = pose === 'kick' ? w * 0.06 : 0;
    ctx.drawImage(im, -w / 2 + ox, -h, w, h);
    ctx.restore();
    if (opts.glow) return;
    // carried stone
    if (p.c) {
      const sim = IMG[`stones/s${p.c}.png`], sw = rad(0.95, p.y), shh = sw * sim.height / sim.width;
      ctx.drawImage(sim, P.x - sw / 2 + (fl ? -1 : 1) * w * 0.02, P.y - h + bob - shh * 0.55 + sc * 14, sw, shh);
      p.top = P.y - h - shh * 0.4;
    } else p.top = P.y - h;
    // snail when stuck in a puddle
    if (V.puddles.some((q) => hyp(q.x - p.x, q.y - p.y) < q.r * 0.9)) {
      const sn = IMG['icons/snail.png'], z = 40 * P.s + 10; ctx.drawImage(sn, P.x + w * 0.28, P.y - h * 0.9, z, z * sn.height / sn.width);
    }
    // progress ring for hold actions
    if (p.pr > 0.01 && p.pr < 1) {
      const rx = rad(0.95, p.y), ry = rx * 0.4;
      ctx.save(); ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(10,30,70,.5)'; ctx.beginPath(); ctx.ellipse(P.x, P.y, rx, ry, 0, 0, 6.3); ctx.stroke();
      ctx.strokeStyle = p.j === 5 ? '#29b6f6' : '#ffe14a'; ctx.shadowColor = ctx.strokeStyle; ctx.shadowBlur = 10;
      ctx.beginPath(); ctx.ellipse(P.x, P.y, rx, ry, 0, -Math.PI / 2, -Math.PI / 2 + p.pr * 6.283); ctx.stroke(); ctx.restore();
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
    for (const q of V.players) if (q.j === 5 && q.tm === p.tm && q !== p && hyp(q.x - p.x, q.y - p.y) < 2.1) prog = Math.max(prog, q.pr);
    const P = proj(p.x, p.y), rx = rad(1.05, p.y), ry = rx * 0.4;
    ctx.save(); ctx.lineWidth = 8; ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(210,245,255,.55)'; ctx.beginPath(); ctx.ellipse(P.x, P.y, rx, ry, 0, 0, 6.3); ctx.stroke();
    if (prog > 0) { ctx.strokeStyle = '#29b6f6'; ctx.shadowColor = '#29b6f6'; ctx.shadowBlur = 12; ctx.beginPath(); ctx.ellipse(P.x, P.y, rx, ry, 0, -Math.PI / 2, -Math.PI / 2 + prog * 6.283); ctx.stroke(); }
    ctx.restore();
  }

  hiddenGlow(V, now) {   // a player hiding behind the tower gets a glow so everyone can see him
    const g = this.tg; if (!g || !g.items.length) return;
    for (const p of V.players) {
      if (!p.on || p.fz > 0 || p.y >= 0.02 || Math.abs(p.x) > 1.7) continue;
      const P = proj(p.x, p.y), hh = p.hh || 150;
      if (P.y - hh < g.base && P.y > g.top && Math.abs(P.x - g.x) < g.w * 0.75) this.player(V, p, now, { glow: true });
    }
  }

  // ---- bubbles / name tags / YOU marker (always on top)
  tags(V, now) {
    const ctx = this.ctx;
    for (const p of V.players) {
      if (!p.on || p.sx === undefined) continue;
      const P = proj(p.x, p.y);
      if (p.shl > 0 && p.fz <= 0) {   // shield bubble (flickers during the last second)
        const left = p.shl, h = p.hh || 150, r = Math.max(h * 0.62, 52);
        let a = 1; if (left < C.SHIELD_FLICKER) a = 0.35 + 0.65 * Math.abs(Math.sin(now * 22));
        ctx.save(); ctx.globalAlpha = a; ctx.translate(P.x, P.y - h * 0.48);
        const g = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r); g.addColorStop(0, 'rgba(150,230,255,.05)'); g.addColorStop(0.8, 'rgba(140,225,255,.28)'); g.addColorStop(1, 'rgba(210,250,255,.75)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, r * 0.8, r, 0, 0, 6.3); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 3; ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.beginPath(); ctx.ellipse(-r * 0.35, -r * 0.45, r * 0.12, r * 0.22, -0.5, 0, 6.3); ctx.fill();
        ctx.restore();
      }
      const top = (p.top !== undefined ? p.top : P.y - 150) - 8;
      const label = p.n.length > 10 ? p.n.slice(0, 9) + '…' : p.n;
      const fs = Math.round(15 + 4 * P.s);
      ctx.font = `800 ${fs}px Baloo, sans-serif`; const tw = ctx.measureText(label).width + 22, th = fs + 8;
      ctx.save(); ctx.translate(P.x, top);
      const g = ctx.createLinearGradient(0, -th, 0, 0);
      if (p.tm === 'red') { g.addColorStop(0, '#f0584c'); g.addColorStop(1, '#b3201c'); } else { g.addColorStop(0, '#4aa0f5'); g.addColorStop(1, '#1b5fc9'); }
      ctx.fillStyle = g; ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(-tw / 2, -th, tw, th, th / 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 2; ctx.fillText(label, 0, -th / 2 + 1);
      ctx.shadowBlur = 0;
      if (V.me && p.n === V.me.n) {
        const bounce = Math.sin(now * 5) * 3;
        ctx.font = `800 ${fs + 4}px Baloo, sans-serif`; ctx.lineWidth = 5; ctx.strokeStyle = '#4a2c00'; ctx.fillStyle = '#ffd83a';
        ctx.strokeText('YOU', 0, -th - 20 + bounce); ctx.fillText('YOU', 0, -th - 20 + bounce);
        ctx.beginPath(); ctx.moveTo(-11, -th - 8 + bounce); ctx.lineTo(11, -th - 8 + bounce); ctx.lineTo(0, -th + 2 + bounce); ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      ctx.restore();
    }
  }

  // ---- aiming line for the local Defender
  aimInfo(V) {
    const me = V.me; if (!me || !me.on || me.kh !== 1) return null;
    let best = null, bd = C.KICK_REACH;
    for (const f of V.frisbees) { const d = hyp(f.x - me.x, f.y - me.y); if (d < bd && hyp(f.vx, f.vy) < 2.5) { bd = d; best = f; } }
    if (!best) return { none: true };
    const dx = Math.cos(me.a), dy = Math.sin(me.a); let t = 1e9;
    const R = C.FR_R;
    if (dx > 0) t = Math.min(t, (C.AX - R - best.x) / dx); else if (dx < 0) t = Math.min(t, (-C.AX + R - best.x) / dx);
    if (dy > 0) t = Math.min(t, (C.AY_MAX - R - best.y) / dy); else if (dy < 0) t = Math.min(t, (C.AY_MIN + R - best.y) / dy);
    for (const o of OBSTACLES) {
      const ox = o.x - best.x, oy = o.y - best.y, b = ox * dx + oy * dy, r = o.r + R, c = ox * ox + oy * oy - r * r, disc = b * b - c;
      if (disc >= 0) { const tt = b - Math.sqrt(disc); if (tt > 0.05) t = Math.min(t, tt); }
    }
    { const b = -(best.x * dx + best.y * dy), r = C.TOWER_R + R, c = best.x * best.x + best.y * best.y - r * r, disc = b * b - c; if (disc >= 0) { const tt = b - Math.sqrt(disc); if (tt > 0.05) t = Math.min(t, tt); } }
    return { f: best, dx, dy, t: Math.max(0.5, t) };
  }
  aim(V, now) {
    const a = this.aimInfo(V), ctx = this.ctx; if (!a) return;
    const me = V.me;
    if (a.none) return;
    const ch = me.ch;
    // charge ring around the frisbee
    const P = proj(a.f.x, a.f.y), rx = rad(0.8, a.f.y), ry = rx * 0.42;
    ctx.save(); ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(10,30,70,.5)'; ctx.beginPath(); ctx.ellipse(P.x, P.y, rx, ry, 0, 0, 6.3); ctx.stroke();
    ctx.strokeStyle = `hsl(${55 - ch * 55},100%,58%)`; ctx.shadowColor = ctx.strokeStyle; ctx.shadowBlur = 12; ctx.beginPath(); ctx.ellipse(P.x, P.y, rx, ry, 0, -Math.PI / 2, -Math.PI / 2 + Math.max(0.03, ch) * 6.283); ctx.stroke(); ctx.restore();
    // dotted line up to the first wall bounce
    const n = Math.floor(a.t / 0.5);
    for (let i = 1; i <= n; i++) {
      const x = a.f.x + a.dx * i * 0.5, y = a.f.y + a.dy * i * 0.5, Q = proj(x, y), r = 5.5 * Q.s + 1.5;
      ctx.fillStyle = `rgba(255,255,255,${0.95 - i / (n + 2) * 0.35})`; ctx.shadowColor = '#7fe4ff'; ctx.shadowBlur = 8;
      ctx.beginPath(); ctx.ellipse(Q.x, Q.y - 4, r, r * 0.8, 0, 0, 6.3); ctx.fill();
    }
    ctx.shadowBlur = 0;
    const E = proj(a.f.x + a.dx * a.t, a.f.y + a.dy * a.t), s = 14 * E.s + 6;   // bounce marker
    ctx.strokeStyle = '#ff5a5a'; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(E.x - s, E.y - s * 0.6); ctx.lineTo(E.x + s, E.y + s * 0.6); ctx.moveTo(E.x + s, E.y - s * 0.6); ctx.lineTo(E.x - s, E.y + s * 0.6); ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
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
    for (const p of this.parts) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 520 * dt; const a = 1 - p.t / p.life; if (a > 0) { ctx.globalAlpha = a; ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * a + 1, 0, 6.3); ctx.fill(); } }
    ctx.globalAlpha = 1; this.parts = this.parts.filter((p) => p.t < p.life);
    for (const p of this.pops) {
      p.t += dt; const P = proj(p.x, p.y), a = Math.min(1, 2.2 - p.t * 1.1), s = Math.min(1, p.t * 6) * 1 + 0.4;
      if (a <= 0) continue;
      ctx.save(); ctx.globalAlpha = a; ctx.font = `800 ${Math.round(58 * s)}px Baloo, sans-serif`; ctx.textAlign = 'center'; ctx.lineWidth = 9; ctx.strokeStyle = '#0b3a0f'; ctx.fillStyle = p.color; ctx.lineJoin = 'round';
      const yy = P.y - 130 - p.t * 70; ctx.strokeText(p.text, P.x, yy); ctx.fillText(p.text, P.x, yy); ctx.restore();
    }
    this.pops = this.pops.filter((p) => p.t < 2);
  }
}
