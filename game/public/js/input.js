// Joystick + ACTION / KICK buttons (touch, mouse) and keyboard.
export const Input = { mx: 0, my: 0, act: false, kick: false, onChange: null };   // onChange: called at once when anything changes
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

export function initInput({ joystick, knob, btnKick, btnAction, onFirst }) {
  let jx = 0, jy = 0, btnA = false, btnK = false, keyA = false, keyK = false;
  const refresh = () => {
    const kv = keyVec();
    Input.mx = jx || kv[0]; Input.my = jy || kv[1];
    Input.act = btnA || keyA; Input.kick = btnK || keyK;
    btnKick.classList.toggle('press', Input.kick); btnAction.classList.toggle('press', Input.act);
    if (Input.onChange) Input.onChange();
  };
  const setKnob = (dx, dy) => { knob.style.transform = `translate(${dx}px,${dy}px)`; };
  const joyMove = (e) => {
    const rect = joystick.getBoundingClientRect(), cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
    const R = rect.width * 0.34;
    let dx = e.clientX - cx, dy = e.clientY - cy; const l = Math.hypot(dx, dy);
    if (l > R) { dx = dx / l * R; dy = dy / l * R; }
    const nx = dx / R, ny = dy / R, dead = Math.hypot(nx, ny) < 0.12; jx = dead ? 0 : nx; jy = dead ? 0 : ny;
    setKnob(dx / scale, dy / scale); refresh();
  };
  joystick.addEventListener('pointerdown', (e) => { onFirst && onFirst(); joy.id = e.pointerId; joystick.setPointerCapture(e.pointerId); joyMove(e); e.preventDefault(); });
  joystick.addEventListener('pointermove', (e) => { if (e.pointerId === joy.id) joyMove(e); });
  const joyEnd = (e) => { if (e.pointerId !== joy.id) return; joy.id = null; jx = 0; jy = 0; setKnob(0, 0); refresh(); };
  joystick.addEventListener('pointerup', joyEnd); joystick.addEventListener('pointercancel', joyEnd);

  const hold = (el, set) => {
    el.addEventListener('pointerdown', (e) => { onFirst && onFirst(); el.setPointerCapture(e.pointerId); set(true); refresh(); e.preventDefault(); });
    const up = () => { set(false); refresh(); };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up);
  };
  hold(btnAction, (v) => { btnA = v; });
  hold(btnKick, (v) => { btnK = v; });

  addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT')) return;
    const k = e.key.toLowerCase();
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
  addEventListener('blur', () => { keys.clear(); keyA = keyK = false; jx = jy = 0; btnA = btnK = false; setKnob(0, 0); refresh(); });
}
