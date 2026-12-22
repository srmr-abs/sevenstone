// Joystick + ACTION / KICK buttons (touch, mouse) and keyboard.
import { aimFromInput } from '/shared/frisbee.js';

// held = a finger / key is physically on ACTION. act = held, or an auto-hold the game keeps going after a quick tap (latch).
// curAim = the aim the game currently shows, so the keyboard can rotate it from there.
export const Input = { mx: 0, my: 0, act: false, held: false, latch: false, kick: false, aim: null, curAim: 0, defender: false, onChange: null, refresh: null };   // onChange: called at once when anything changes
const keys = new Set();
let scale = 1;
export function setStageScale(k) { scale = k; }

const FINE_AIM = 2.4;       // rad/s: how fast ← → turn the aim while KICK is held on a keyboard
function keyVec(fineAim) {
  let x = 0, y = 0;
  if ((!fineAim && keys.has('arrowleft')) || keys.has('a')) x -= 1;
  if ((!fineAim && keys.has('arrowright')) || keys.has('d')) x += 1;
  if (keys.has('arrowup') || keys.has('w')) y -= 1;
  if (keys.has('arrowdown') || keys.has('s')) y += 1;
  const l = Math.hypot(x, y); return l ? [x / l, y / l] : [0, 0];
}

export function initInput({ joystick, knob, btnKick, btnAction, onFirst, playing = () => false }) {
  const actionBtns = [btnAction];
  let joyId = null, jx = 0, jy = 0, btnA = false, btnK = false, keyA = false, keyK = false, kdx = 0, kdy = 0;
  let blocked = false, fine = null;      // fine: aim angle (rad) set with ← → while KICK is held on a keyboard
  const refresh = () => {
    const fineKeys = keyK && Input.defender;
    const kv = keyVec(fineKeys);
    Input.mx = jx || kv[0]; Input.my = jy || kv[1];
    if (!keyK || !Input.defender) fine = null;
    else if (kv[0] || kv[1]) fine = null;
    if (fine !== null && !jx && !jy) { Input.mx = Math.cos(fine); Input.my = Math.sin(fine); }
    // Defenders: drag the KICK button to aim with one thumb (no stick needed)
    if (Input.defender && btnK && (kdx || kdy) && !jx && !jy && !kv[0] && !kv[1]) { Input.mx = kdx; Input.my = kdy; }
    const kick = btnK || keyK;
    if (kick && !Input.kick) Input.aim = null;
    if (kick) Input.aim = aimFromInput(Math.round(Input.mx * 100) / 100, Math.round(Input.my * 100) / 100) ?? Input.aim;
    Input.held = btnA || keyA; Input.act = Input.held || Input.latch; Input.kick = kick;
    btnKick.classList.toggle('press', Input.kick); for (const b of actionBtns) b.classList.toggle('press', Input.held);
    if (Input.onChange) Input.onChange();
  };
  Input.refresh = () => refresh();
  const setKnob = (dx, dy) => { knob.style.transform = `translate(${dx}px,${dy}px)`; };
  // Measure against the fixed pad. Only a gesture that starts on it can move the knob.
  const joyMove = (e) => {
    const rect = joystick.getBoundingClientRect(), cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
    const R = rect.width * 0.36;
    let dx = e.clientX - cx, dy = e.clientY - cy; const l = Math.hypot(dx, dy);
    if (l > R) { dx = dx / l * R; dy = dy / l * R; }
    const nx = dx / R, ny = dy / R, dead = Math.hypot(nx, ny) < 0.12; jx = dead ? 0 : nx; jy = dead ? 0 : ny;
    setKnob(dx / scale, dy / scale); refresh();
  };
  joystick.addEventListener('pointerdown', (e) => {
    if (blocked || e.button !== 0 || joyId !== null) return;
    onFirst && onFirst(); joyId = e.pointerId; joystick.setPointerCapture(joyId);
    joystick.classList.add('live'); joyMove(e); e.preventDefault();
  });
  joystick.addEventListener('pointermove', (e) => { if (e.pointerId === joyId) joyMove(e); });
  const releaseJoy = () => {
    const id = joyId; joyId = null;
    if (id !== null && joystick.hasPointerCapture(id)) joystick.releasePointerCapture(id);
    jx = 0; jy = 0; setKnob(0, 0); joystick.classList.remove('live');
  };
  const joyEnd = (e) => { if (e.pointerId === joyId) { releaseJoy(); refresh(); } };
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) joystick.addEventListener(type, joyEnd);
  for (const el of [joystick, btnKick, btnAction]) el.addEventListener('contextmenu', (e) => e.preventDefault());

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
    if ((k === ' ' || k === 'enter') && e.target?.tagName === 'BUTTON') {
      // On a menu a focused button keeps Space / Enter. During play the keys belong to the game: a HUD button that kept focus after a
      // mouse click (eye, settings) must not swallow them (that made Space / Enter / N feel dead on desktop).
      if (!playing()) return;
      e.preventDefault(); e.target.blur();
    }
    if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' '].includes(k)) e.preventDefault();
    onFirst && onFirst();
    if (k === ' ' || k === 'e' || k === 'enter' || (k === 'n' && Input.defender)) keyA = true;
    else if (k === 'k' || k === 'j' || k === 'shift' || k === 'f') keyK = true;
    else keys.add(k);
    if (keyK && Input.defender && (k === 'arrowleft' || k === 'arrowright')) fine ??= Input.aim ?? Input.curAim;
    refresh();
  });
  addEventListener('keyup', (e) => {
    const k = e.key.toLowerCase();
    if (k === ' ' || k === 'e' || k === 'enter' || k === 'n') keyA = false;
    else if (k === 'k' || k === 'j' || k === 'shift' || k === 'f') keyK = false;
    else keys.delete(k);
    refresh();
  });
  // Keyboard fine aim: while KICK is held, ← → turn the aim smoothly instead of snapping to one of eight directions.
  let fineT = performance.now();
  setInterval(() => {
    const now = performance.now(), dt = Math.min(0.1, (now - fineT) / 1000); fineT = now;
    if (!keyK || !Input.defender || blocked) return;
    const dir = (keys.has('arrowright') ? 1 : 0) - (keys.has('arrowleft') ? 1 : 0);
    if (!dir) return;
    fine = (fine ?? Input.aim ?? Input.curAim) + dir * FINE_AIM * dt;
    refresh();
  }, 16);
  const releaseAll = () => { releaseJoy(); kdx = kdy = 0; btnA = btnK = false; Input.latch = false; fine = null; refresh(); };
  const reset = () => { keys.clear(); keyA = keyK = false; releaseAll(); };
  addEventListener('blur', reset);
  document.addEventListener('visibilitychange', () => { if (document.hidden) reset(); });
  // a phone can lose the "finger up" event (system gesture, notification shade, palm): if no finger is touching, nothing may stay pressed
  const fingersGone = (e) => { if (e.touches && e.touches.length === 0 && (joyId !== null || btnA || btnK)) releaseAll(); };
  addEventListener('touchend', fingersGone, { passive: true }); addEventListener('touchcancel', fingersGone, { passive: true });
  return (block) => { blocked = block; if (block) reset(); };
}
