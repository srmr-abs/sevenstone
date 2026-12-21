import { C } from '/shared/constants.js';
import { camFor, W, H } from './render.js';

// Viewing is local: these gestures never update the joystick or send player input.
// The screen only moves when the player asks for it. The eye button (or V) turns LOOK MODE on; only then does dragging the
// arena (or tapping the minimap) move the camera. With the eye off, swiping never moves the screen: the camera follows you.
export function initCamera({ stage, arena, panZone, map, canPan, onLook }) {
  const overview = { x: 0, y: (C.AY_MIN + C.AY_MAX) / 2, zoom: 0.46 }; // all four banks fit in the opening shot
  let look = false, manual = null, current = overview, gesture = null;
  const cancel = () => {
    if (!gesture) return;
    const { el, id } = gesture; gesture = null;
    stage.classList.remove('drag-view');
    if (el.hasPointerCapture(id)) el.releasePointerCapture(id);
  };
  const setLook = (on) => {
    on = !!on;
    if (on === look || (on && !canPan())) return;
    look = on; cancel();
    if (!on) manual = null;                  // back to following your player
    stage.classList.toggle('look', look);
    onLook?.(look);
  };
  const jump = (e) => {
    const rect = map.getBoundingClientRect();
    manual = camFor((e.clientX - rect.left) / rect.width * (2 * C.AX) - C.AX,
      (e.clientY - rect.top) / rect.height * (C.AY_MAX - C.AY_MIN) + C.AY_MIN);
  };
  stage.addEventListener('pointerdown', (e) => {
    if (!look || !canPan() || gesture || e.button !== 0) return;
    const onMap = e.target === map;
    if (!onMap && e.target !== arena && e.target !== panZone) return;       // buttons, the stick and the menus never move the camera
    const el = onMap ? map : stage;
    const rect = arena.getBoundingClientRect();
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
      if (Math.hypot(dx, dy) < 6) return; // a tap on the ice or a stray finger should not move the view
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
    if (look && canPan() && (e.target === arena || e.target === panZone || e.target === stage)) e.preventDefault();
  });
  addEventListener('blur', cancel);
  document.addEventListener('visibilitychange', () => { if (document.hidden) cancel(); });
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target?.tagName === 'INPUT') return;
    const k = e.key.toLowerCase();
    if (k === 'v' && !e.repeat && (look || canPan())) { e.preventDefault(); setLook(!look); }
    else if (k === 'c' && look) { e.preventDefault(); setLook(false); }
  });
  return {
    cancel, setLook,
    toggle() { setLook(!look); },
    get looking() { return look; },
    recenter() { setLook(false); },
    update(V) {
      const { me, ph } = V;
      if (ph !== 'playing' || !me) setLook(false);       // rounds end, a new one starts: always back on your player
      const follow = camFor(me?.x || 0, me?.y || 0);
      V.towerView = !!V.opening;
      // One locked composition for the built tower, every flight, and the landings.
      current = V.towerView ? overview : { ...(manual || follow), zoom: 1 };
      V.panning = look && !!manual;
      V.look = look;
      map.hidden = !(look && ph === 'playing' && me);
      return current;
    },
  };
}
