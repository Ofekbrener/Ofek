// Touch: a floating stick wherever the left thumb lands; Slash, Roll and two powers
// buttons on the right. Each pointer keeps the role it started with.
// Keyboard: WASD or arrows, J or Space slash, K or Shift roll, U and I powers.
const RADIUS = 52;

export function createInput() {
  const state = { x: 0, y: 0 };
  const pressed = new Set(), held = new Set(), keys = new Set();
  const pointers = new Map();
  const stick = document.getElementById('stick'), knob = document.getElementById('stick-knob');
  let enabled = false;

  const press = act => { pressed.add(act); held.add(act); };
  for (const b of document.querySelectorAll('#buttons .btn')) {
    b.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation();
      if (!enabled) return;
      press(b.dataset.act);
      pointers.set(e.pointerId, { role: 'btn', act: b.dataset.act });
      b.animate([{ transform: 'scale(0.88)' }, { transform: 'scale(1)' }], { duration: 160, easing: 'cubic-bezier(.3,1.6,.6,1)' });
    });
  }
  const canvas = document.getElementById('game');
  canvas.addEventListener('pointerdown', e => {
    if (!enabled) return;
    if (e.clientX < innerWidth * 0.55) {
      pointers.set(e.pointerId, { role: 'stick', x0: e.clientX, y0: e.clientY });
      stick.style.left = e.clientX + 'px'; stick.style.top = e.clientY + 'px'; stick.classList.add('on');
    } else {
      press('attack'); pointers.set(e.pointerId, { role: 'btn', act: 'attack' });
    }
  });
  addEventListener('pointermove', e => {
    const p = pointers.get(e.pointerId);
    if (!p || p.role !== 'stick') return;
    let dx = e.clientX - p.x0, dy = e.clientY - p.y0;
    const d = Math.hypot(dx, dy);
    if (d > RADIUS) { dx *= RADIUS / d; dy *= RADIUS / d; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    state.x = dx / RADIUS; state.y = dy / RADIUS;
  });
  const end = e => {
    const p = pointers.get(e.pointerId); if (!p) return;
    if (p.role === 'stick') { state.x = state.y = 0; knob.style.transform = ''; stick.classList.remove('on'); }
    else held.delete(p.act);
    pointers.delete(e.pointerId);
  };
  addEventListener('pointerup', end); addEventListener('pointercancel', end);

  const KEYMAP = { KeyJ: 'attack', Space: 'attack', KeyK: 'dash', ShiftLeft: 'dash', ShiftRight: 'dash', KeyU: 'skill1', KeyL: 'skill1', KeyI: 'skill2', KeyO: 'skill2' };
  addEventListener('keydown', e => {
    if (e.repeat) return;
    keys.add(e.code);
    if (enabled && KEYMAP[e.code]) { press(KEYMAP[e.code]); e.preventDefault(); }
  });
  addEventListener('keyup', e => { keys.delete(e.code); if (KEYMAP[e.code]) held.delete(KEYMAP[e.code]); });
  addEventListener('blur', () => { keys.clear(); held.clear(); });

  return {
    set enabled(v) { enabled = v; if (!v) { state.x = state.y = 0; held.clear(); pressed.clear(); stick.classList.remove('on'); } },
    /** Move vector in screen space: x right, y down. Length 0..1. */
    move() {
      let x = state.x, y = state.y;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
      const l = Math.hypot(x, y);
      return l > 1 ? { x: x / l, y: y / l } : { x, y };
    },
    /** True once per press. */
    take(act) { const had = pressed.has(act); pressed.delete(act); return had; },
    held: act => held.has(act),
    clear() { pressed.clear(); },
  };
}
