// Tiny synthesized sound effects (no audio files).
let ctx = null, muted = localStorage.getItem('ss_mute') === '1';
export function unlock() { if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { } } if (ctx && ctx.state === 'suspended') ctx.resume(); }
export function setMuted(m) { muted = m; localStorage.setItem('ss_mute', m ? '1' : '0'); }
export function isMuted() { return muted; }
function tone(f, d, type = 'sine', vol = 0.12, slide = 0, delay = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + d);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + d + 0.02);
}
function noise(d, vol = 0.15, hp = 800) {
  if (!ctx || muted) return;
  const n = ctx.sampleRate * d, b = ctx.createBuffer(1, n, ctx.sampleRate), a = b.getChannelData(0);
  for (let i = 0; i < n; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter();
  f.type = 'highpass'; f.frequency.value = hp; g.gain.value = vol; s.buffer = b; s.connect(f).connect(g).connect(ctx.destination); s.start();
}
export const sfx = {
  tick: () => tone(660, 0.12, 'square', 0.07),
  go: () => { tone(880, 0.25, 'square', 0.09); tone(1320, 0.3, 'square', 0.07, 0, 0.1); },
  kick: () => { tone(300, 0.12, 'triangle', 0.14, -200); noise(0.1, 0.08, 1500); },
  freeze: () => { tone(1400, 0.35, 'sine', 0.12, -900); noise(0.25, 0.12, 2500); },
  thaw: () => { tone(500, 0.2, 'sine', 0.1, 400); tone(900, 0.25, 'sine', 0.08, 300, 0.1); },
  pickup: () => tone(520, 0.08, 'triangle', 0.1, 200),
  drop: () => tone(260, 0.1, 'triangle', 0.1, -80),
  place: () => { tone(200, 0.14, 'square', 0.1, -60); noise(0.08, 0.06, 400); },
  collapse: () => { noise(0.6, 0.22, 200); tone(120, 0.5, 'sawtooth', 0.1, -70); },
  block: () => tone(900, 0.1, 'sine', 0.08, 300),
  end: () => { tone(523, 0.18, 'triangle', 0.12); tone(392, 0.18, 'triangle', 0.1, 0, 0.18); tone(262, 0.35, 'triangle', 0.1, 0, 0.36); },
  win: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.25, 'triangle', 0.12, 0, i * 0.14)); },
  click: () => tone(700, 0.05, 'square', 0.05),
  warn: () => { tone(740, 0.15, 'sawtooth', 0.07); tone(740, 0.15, 'sawtooth', 0.07, 0, 0.22); },
};
