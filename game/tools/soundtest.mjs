// Renders every sound and every music loop offline (no speakers needed), checks they are audible, not clipping, not too long,
// and writes WAV files to /tmp/work/audio so you can listen:  node tools/soundtest.mjs <port of any running server>
import puppeteer from 'puppeteer-core';
import fs from 'fs';
const port = process.argv[2] || 3000, outDir = process.argv[3] || '/tmp/work/audio';
fs.mkdirSync(outDir, { recursive: true });
const b = await puppeteer.launch({ executablePath: '/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage(); p.on('pageerror', (e) => console.log('PAGEERROR', e.message)); p.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log('CONSOLE', m.text()));
await p.goto(`http://localhost:${port}/`, { waitUntil: 'networkidle0' });
await p.evaluate(() => localStorage.setItem('ss_mute', '0'));
const SR = 44100;
const score = await p.evaluate(async () => {
  const { _test } = await import('/js/sfx.js');
  return { steps: _test.scoreSteps, bpm: _test.BPM };
});
const jobs = {
  click: ['click'], deny: ['deny'], tick3: ['tick', 3], tick1: ['tick', 1], go: ['go'], kick: ['kick'], freeze: ['freeze'], unfreeze: ['unfreeze'], thaw: ['thaw'],
  pickup7: ['pickup', 7], pickup1: ['pickup', 1], drop: ['drop'], place_1st: ['place', 7], place_4th: ['place', 4], place_7th: ['place', 1], takeoff: ['takeoff'],
  collapse: ['collapse'], scatter: ['collapse', true], block: ['block'], coin: ['coin'], warn: ['warn'], danger: ['danger'], clock3: ['clock', 3], clock9: ['clock', 9], step: ['step'], step_carry: ['step', true],
  body_hop: ['gesture', 'hop'], body_flinch: ['gesture', 'flinch'], body_slump: ['gesture', 'slump'],
  body_muted: ['gesture', 'hop'], body_distant: ['gesture', 'hop', { x: 20, y: 20 }],
  cheer_small: ['cheer', 0.6], cheer: ['cheer', 1], cheer_huge: ['cheer', 2], aww: ['aww'], bed: ['bed'],
  win: ['win'], lose: ['lose'], end_built: ['ending', 'built'], end_freeze: ['ending', 'freeze'], end_time: ['ending', 'time'],
};
const render = (job, secs, music, muted = false) => p.evaluate(async (job, secs, music, SR, muted) => {
  window.__sfxCtx = new OfflineAudioContext(2, SR * secs, SR);
  const m = await import('/js/sfx.js'); m._test.reset(); m.setMuted(muted); m.unlock(); await m._test.ready();
  if (music) { m._test.mus().gain.value = m._test.MUSVOL[music]; const st = 60 / m._test.BPM[music] / 4; for (let i = 0; i < m._test.scoreSteps; i++) m._test.bar(music, i, i * st); }
  else m._test.FX[job[0]](...job.slice(1));
  const buf = await window.__sfxCtx.startRendering();
  const a = buf.getChannelData(0), R = buf.getChannelData(1), n = a.length;
  let peak = 0, sum = 0, clip = 0, last = 0;
  for (const channel of [a, R]) for (let i = 0; i < n; i++) {
    const v = Math.abs(channel[i]); if (v > peak) peak = v; sum += v * v;
    if (v >= 0.999) clip++; if (v > 0.003) last = Math.max(last, i);
  }
  const wav = new DataView(new ArrayBuffer(44 + n * 4)); const w = (o, s) => [...s].forEach((c, i) => wav.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); wav.setUint32(4, 36 + n * 4, true); w(8, 'WAVEfmt '); wav.setUint32(16, 16, true); wav.setUint16(20, 1, true); wav.setUint16(22, 2, true); wav.setUint32(24, SR, true); wav.setUint32(28, SR * 4, true); wav.setUint16(32, 4, true); wav.setUint16(34, 16, true); w(36, 'data'); wav.setUint32(40, n * 4, true);
  for (let i = 0; i < n; i++) { wav.setInt16(44 + i * 4, Math.max(-1, Math.min(1, a[i])) * 32767, true); wav.setInt16(46 + i * 4, Math.max(-1, Math.min(1, R[i])) * 32767, true); }
  let bin = ''; const u8 = new Uint8Array(wav.buffer); for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  const samples = ['snowStep', 'crowdShort', 'crowdBig'].map(m._test.sampleCount);
  return { peak, rms: Math.sqrt(sum / (2 * n)), clip, len: last / SR, samples, wav: btoa(bin) };
}, job, secs, music, SR, muted);
let fails = 0; const ok = (c, msg) => { if (!c) fails++; console.log(c ? 'ok  :' : 'FAIL:', msg); };
for (const [name, job] of Object.entries(jobs)) {
  const silent = name === 'body_muted' || name === 'body_distant';
  const r = await render(job, 6, null, name === 'body_muted'); fs.writeFileSync(`${outDir}/fx_${name}.wav`, Buffer.from(r.wav, 'base64'));
  if (name === 'step') ok(String(r.samples) === '6,2,2', 'all new snow and crowd recordings decoded');
  const stepOk = !name.startsWith('step') || (r.peak < 0.2 && r.len < 0.4);
  const body = name.startsWith('body_');
  const levelOk = body ? (silent ? r.peak === 0 : r.peak > .04 && r.peak < .12 && r.len < .4) : name === 'bed' ? r.rms > 0.002 && r.rms < 0.016 && r.peak < 0.10 : r.peak > 0.04 && r.peak <= 1;
  ok(stepOk && levelOk && r.clip === 0 && (r.len < 5.9 || name === 'bed'), `${name.padEnd(11)} peak ${r.peak.toFixed(2)}  rms ${r.rms.toFixed(3)}  audible for ${r.len.toFixed(2)} s${r.clip ? '  CLIPS ' + r.clip : ''}`);
}
for (const mode of ['menu', 'play', 'tense']) {
  const secs = Math.ceil(score.steps * 60 / score.bpm[mode] / 4 + 1), r = await render(null, secs, mode);
  fs.writeFileSync(`${outDir}/music_${mode}.wav`, Buffer.from(r.wav, 'base64'));
  ok(r.peak > 0.05 && r.peak < 0.35 && r.rms > 0.008 && r.clip === 0, `music ${mode.padEnd(5)} peak ${r.peak.toFixed(2)}  rms ${r.rms.toFixed(3)}  ${score.steps / 16} bars`);
}
await b.close(); console.log(fails ? `${fails} FAILED` : 'all ok'); process.exit(fails ? 1 : 0);
