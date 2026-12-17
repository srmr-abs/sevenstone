// Joystick + ACTION / KICK buttons (touch, mouse) and keyboard.
import { aimFromInput } from '/shared/frisbee.js';

export const Input = { mx: 0, my: 0, act: false, kick: false, aim: null, defender: false, onChange: null };   // onChange: called at once when anything changes
const keys = new Set();
let joy = { id: null, cx: 0, cy: 0, r: 70 }, scale = 1;
export function setStageScale(k) { scale = k; }

function keyVec() {
  let x = 0, y = 0;
  if (keys.has('arrowleft') || keys.has('a')) x -= 1;
  if (keys.has('arrowright') || keys.has('d')) x += 1;
  if (keys.has('arrowup') || keys.has('w')) y -= 1;
  if (keys.has('arrowdown') || keys.has('s')) y += 1;
  const l = Math.hypot(x, y); return l ? [x / l, y / l] : [0, 0];
}

export function initInput({ zone, joystick, knob, btnKick, btnAction, onFirst }) {
  let jx = 0, jy = 0, btnA = false, btnK = false, keyA = false, keyK = false, kdx = 0, kdy = 0;
  let blocked = false;
  const refresh = () => {
    const kv = keyVec();
    Input.mx = jx || kv[0]; Input.my = jy || kv[1];
    // Defenders: drag the KICK button to aim with one thumb (no stick needed)
    if (Input.defender && btnK && (kdx || kdy) && !jx && !jy && !kv[0] && !kv[1]) { Input.mx = kdx; Input.my = kdy; }
    const kick = btnK || keyK;
    if (kick && !Input.kick) Input.aim = null;
    if (kick) Input.aim = aimFromInput(Math.round(Input.mx * 100) / 100, Math.round(Input.my * 100) / 100) ?? Input.aim;
    Input.act = btnA || keyA; Input.kick = kick;
    btnKick.classList.toggle('press', Input.kick); btnAction.classList.toggle('press', Input.act);
    if (Input.onChange) Input.onChange();
  };
  const setKnob = (dx, dy) => { knob.style.transform = `translate(${dx}px,${dy}px)`; };
  // FLOATING joystick: touch anywhere on the left side and the stick appears under your thumb (the faint stick marks the starting spot).
  const stageEl = joystick.closest('#stage');
  const place = (e) => {
    const sr = stageEl.getBoundingClientRect(), zr = zone.getBoundingClientRect(), half = joystick.offsetWidth / 2;
    const px = Math.max(zr.left + half * scale, Math.min(zr.right - half * scale, e.clientX)), py = Math.max(zr.top + half * scale, Math.min(zr.bottom - half * scale, e.clientY));
    joystick.style.left = ((px - sr.left) / scale - half) + 'px'; joystick.style.top = ((py - sr.top) / scale - half) + 'px';
  };
  const joyMove = (e) => {
    const rect = joystick.getBoundingClientRect(), cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
    const R = rect.width * 0.36;
    let dx = e.clientX - cx, dy = e.clientY - cy; const l = Math.hypot(dx, dy);
    if (l > R) { dx = dx / l * R; dy = dy / l * R; }
    const nx = dx / R, ny = dy / R, dead = Math.hypot(nx, ny) < 0.12; jx = dead ? 0 : nx; jy = dead ? 0 : ny;
    setKnob(dx / scale, dy / scale); refresh();
  };
  zone.addEventListener('pointerdown', (e) => { if (blocked || e.button !== 0) return; onFirst && onFirst(); joy.id = e.pointerId; zone.setPointerCapture(e.pointerId); place(e); joystick.classList.add('live'); joyMove(e); e.preventDefault(); });
  zone.addEventListener('pointermove', (e) => { if (e.pointerId === joy.id) joyMove(e); });
  const joyEnd = (e) => { if (e.pointerId !== joy.id) return; joy.id = null; jx = 0; jy = 0; setKnob(0, 0); joystick.style.left = ''; joystick.style.top = ''; joystick.classList.remove('live'); refresh(); };
  zone.addEventListener('pointerup', joyEnd); zone.addEventListener('pointercancel', joyEnd);
  for (const el of [zone, btnKick, btnAction]) el.addEventListener('contextmenu', (e) => e.preventDefault());

  const hold = (el, set, drag) => {
    let id = null, sx = 0, sy = 0;
    el.addEventListener('pointerdown', (e) => { if (blocked || e.button !== 0) return; onFirst && onFirst(); try { el.setPointerCapture(e.pointerId); } catch { } id = e.pointerId; sx = e.clientX; sy = e.clientY; set(true); refresh(); e.preventDefault(); });
    if (drag) el.addEventListener('pointermove', (e) => {
      if (blocked || !btnK || e.pointerId !== id) return;
      const dx = e.clientX - sx, dy = e.clientY - sy, l = Math.hypot(dx, dy);
      const dead = Math.max(e.pointerType === 'touch' ? 9 : 5, 22 * scale);
      const nx = l > dead ? dx / l : 0, ny = l > dead ? dy / l : 0;
      if (nx !== kdx || ny !== kdy) { kdx = nx; kdy = ny; refresh(); }
    });
    const up = (e) => { if (e.pointerId !== id) return; id = null; if (drag) kdx = kdy = 0; set(false); refresh(); };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up);
  };
  hold(btnAction, (v) => { btnA = v; });
  hold(btnKick, (v) => { btnK = v; }, true);

  addEventListener('keydown', (e) => {
    if (blocked || e.target?.tagName === 'INPUT') return;
    const k = e.key.toLowerCase();
    if ((k === ' ' || k === 'enter') && e.target?.tagName === 'BUTTON') return;
    if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' '].includes(k)) e.preventDefault();
    onFirst && onFirst();
    if (k === ' ' || k === 'e' || k === 'enter') keyA = true;
    else if (k === 'k' || k === 'j' || k === 'shift' || k === 'f') keyK = true;
    else keys.add(k);
    refresh();
  });
  addEventListener('keyup', (e) => {
    const k = e.key.toLowerCase();
    if (k === ' ' || k === 'e' || k === 'enter') keyA = false;
    else if (k === 'k' || k === 'j' || k === 'shift' || k === 'f') keyK = false;
    else keys.delete(k);
    refresh();
  });
  const releaseAll = () => { joy.id = null; jx = jy = 0; kdx = kdy = 0; btnA = btnK = false; joystick.style.left = ''; joystick.style.top = ''; joystick.classList.remove('live'); setKnob(0, 0); refresh(); };
  const reset = () => { keys.clear(); keyA = keyK = false; releaseAll(); };
  addEventListener('blur', reset);
  document.addEventListener('visibilitychange', () => { if (document.hidden) reset(); });
  // a phone can lose the "finger up" event (system gesture, notification shade, palm): if no finger is touching, nothing may stay pressed
  const fingersGone = (e) => { if (e.touches && e.touches.length === 0 && (joy.id !== null || btnA || btnK)) releaseAll(); };
  addEventListener('touchend', fingersGone, { passive: true }); addEventListener('touchcancel', fingersGone, { passive: true });
  return (block) => { blocked = block; if (block) reset(); };
}
