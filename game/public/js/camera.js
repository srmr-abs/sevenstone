import { C } from '/shared/constants.js';
import { camFor, W, H } from './render.js';

// Viewing is local: these gestures never update the joystick or send player input.
// A finger only pans from the top part of the screen: touching anywhere near the controls never moves the camera.
export const TOUCH_PAN_FRACTION = 0.6;      // the controls start lower than this
export const ZOOMS = [1, 0.82, 0.68];     // normal, wide, wider
export function initCamera({ stage, arena, panZone, joystick, map, home, canPan }) {
  const overview = { x: 0, y: (C.AY_MIN + C.AY_MAX) / 2, zoom: 0.46 }; // all four banks fit in the opening shot
  let zoomI = 0;
  try { zoomI = Math.max(0, Math.min(ZOOMS.length - 1, Number(localStorage.getItem('ss_zoom')) | 0)); } catch { /* storage may be unavailable */ }
  let manual = null, current = overview, gesture = null;
  const cancel = () => {
    if (!gesture) return;
    const { el, id } = gesture; gesture = null;
    stage.classList.remove('drag-view');
    if (el.hasPointerCapture(id)) el.releasePointerCapture(id);
  };
  const recenter = () => { cancel(); manual = null; home.hidden = true; };
  const jump = (e) => {
    const rect = map.getBoundingClientRect();
    manual = camFor((e.clientX - rect.left) / rect.width * (2 * C.AX) - C.AX,
      (e.clientY - rect.top) / rect.height * (C.AY_MAX - C.AY_MIN) + C.AY_MIN);
  };
  stage.addEventListener('pointerdown', (e) => {
    if (!canPan() || gesture) return;
    const onMap = e.target === map;
    const arenaDrag = e.target === arena || e.target === panZone || (e.button === 2 && e.pointerType === 'mouse' && e.target === joystick);
    if (!(onMap && e.button === 0) && !(arenaDrag && (e.button === 0 || e.button === 2))) return;
    const el = onMap ? map : stage;
    const rect = arena.getBoundingClientRect();
    if (!onMap && e.pointerType === 'touch' && (e.clientY - rect.top) / rect.height > TOUCH_PAN_FRACTION) return;
    gesture = { id: e.pointerId, el, onMap, x: e.clientX, y: e.clientY, sx: W / rect.width, sy: H / rect.height, started: onMap };
    el.setPointerCapture(e.pointerId);
    if (onMap) jump(e);
    e.preventDefault();
  });
  stage.addEventListener('pointermove', (e) => {
    if (!gesture || e.pointerId !== gesture.id || !canPan()) return;
    const g = gesture;
    if (g.onMap) { jump(e); return; }
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!g.started) {
      if (Math.hypot(dx, dy) < 6) return; // tapping the ice or a stray finger should not detach the camera
      g.started = true; stage.classList.add('drag-view');
    }
    const from = manual || current;
    manual = camFor(from.x - dx * g.sx / 66, from.y - dy * g.sy / 35);
    g.x = e.clientX; g.y = e.clientY;
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    stage.addEventListener(type, (e) => { if (gesture?.id === e.pointerId) cancel(); });
  }
  stage.addEventListener('contextmenu', (e) => {
    if (canPan() && (e.target === arena || e.target === panZone || e.target === stage || e.target === joystick)) e.preventDefault();
  });
  addEventListener('blur', cancel);
  document.addEventListener('visibilitychange', () => { if (document.hidden) cancel(); });
  const goHome = () => {
    if (!canPan() || !manual) return;
    recenter(); stage.focus({ preventScroll: true });
  };
  home.onclick = goHome; // mouse or keyboard
  let homeFinger = null;
  home.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || e.button !== 0) return;
    homeFinger = e.pointerId; e.preventDefault();
  });
  home.addEventListener('pointerup', (e) => {
    // A browser can suppress a synthetic click just after a swipe. A real tap still recenters.
    if (e.pointerId !== homeFinger) return;
    homeFinger = null;
    if (home.contains(document.elementFromPoint(e.clientX, e.clientY))) goHome();
  });
  home.addEventListener('pointercancel', () => { homeFinger = null; });
  addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === 'c' && canPan() && manual) { e.preventDefault(); recenter(); }
  });
  return {
    cancel, recenter,
    get zoomIndex() { return zoomI; },
    cycleZoom() {
      zoomI = (zoomI + 1) % ZOOMS.length;
      try { localStorage.setItem('ss_zoom', String(zoomI)); } catch { /* ignore */ }
      return zoomI;
    },
    update(V) {
      const { me, ph } = V;
      // Following real movement, not stick input: a charging Defender can still aim with the stick.
      if (ph !== 'playing' || !me || (me.mv && !gesture)) recenter();
      const follow = camFor(me?.x || 0, me?.y || 0);
      if (manual && !gesture && Math.abs(manual.x - follow.x) + Math.abs(manual.y - follow.y) < 0.04) manual = null;
      V.towerView = !!V.opening;
      // One locked composition for the built tower, every flight, and the landings.
      current = V.towerView ? overview : { ...(manual || follow), zoom: ZOOMS[zoomI] };
      V.panning = !!manual;
      home.hidden = !manual;
      map.hidden = ph !== 'playing' || !me;
      return current;
    },
  };
}
