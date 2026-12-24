// Virtual stick and buttons for touch screens. Feeds input.setVirtual(0, ...) on every change.
import { h } from './dom.js';

const BUTTONS = [
  ['jump', 'JUMP'], ['light', 'CLAW'], ['heavy', 'SMASH'], ['grab', 'GRAB'],
  ['dash', 'DASH'], ['block', 'BLOCK'], ['special', 'SPECIAL'], ['ultimate', 'ULT'],
];
const MIN_PRESS_MS = 70; // a quick tap must survive at least a few sim frames

export function createTouch(input) {
  const el = h('div', 'dp-touch');
  const zone = h('div', 'dp-stick-zone');
  const base = h('div', 'dp-stick', '<div class="dp-knob"></div>');
  const knob = base.firstElementChild;
  zone.appendChild(base);
  el.appendChild(zone);

  const state = { x: 0, y: 0, held: {} };
  const nodes = {};
  let visible = false;
  let stickId = null;
  let origin = null;

  function send() {
    input?.setVirtual?.(0, { x: state.x, y: state.y, held: { ...state.held } });
  }

  function addButton(name, label) {
    const b = h('button', `dp-tb dp-tb-${name}`, `<span>${label}</span>`);
    b.type = 'button';
    b.tabIndex = -1;
    b.dataset.btn = name;
    let downAt = 0;
    let timer = 0;
    const down = (e) => {
      e.preventDefault();
      clearTimeout(timer);
      try {
        b.setPointerCapture(e.pointerId);
      } catch {
        /* synthetic events have no capture */
      }
      downAt = performance.now();
      state.held[name] = true;
      b.classList.add('is-down');
      send();
    };
    const release = () => {
      state.held[name] = false;
      b.classList.remove('is-down');
      send();
    };
    const up = () => {
      if (!state.held[name]) return;
      clearTimeout(timer);
      const wait = MIN_PRESS_MS - (performance.now() - downAt);
      if (wait > 0) timer = setTimeout(release, wait);
      else release();
    };
    b.addEventListener('pointerdown', down);
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
    b.addEventListener('lostpointercapture', up);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    el.appendChild(b);
    nodes[name] = b;
  }

  for (const [name, label] of BUTTONS) addButton(name, label);
  addButton('pause', '&#10074;&#10074;');

  function moveStick(e) {
    const r = base.getBoundingClientRect().width / 2 || 60;
    let dx = (e.clientX - origin.x) / r;
    let dy = (e.clientY - origin.y) / r;
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      dx /= len;
      dy /= len;
    }
    knob.style.transform = `translate(${dx * 46}px, ${dy * 46}px)`;
    const dead = len < 0.18;
    state.x = dead ? 0 : Math.round(dx * 100) / 100;
    state.y = dead ? 0 : Math.round(-dy * 100) / 100;
    send();
  }

  function endStick() {
    stickId = null;
    state.x = 0;
    state.y = 0;
    knob.style.transform = '';
    base.classList.remove('is-live');
    base.style.left = '';
    base.style.top = '';
    base.style.bottom = '';
    send();
  }

  zone.addEventListener('pointerdown', (e) => {
    if (stickId !== null) return;
    e.preventDefault();
    stickId = e.pointerId;
    try {
      zone.setPointerCapture(e.pointerId);
    } catch {
      /* synthetic events have no capture */
    }
    // The stick floats to wherever the thumb lands.
    const zr = zone.getBoundingClientRect();
    const scale = zr.width / zone.offsetWidth || 1;
    base.style.left = `${(e.clientX - zr.left) / scale - base.offsetWidth / 2}px`;
    base.style.top = `${(e.clientY - zr.top) / scale - base.offsetHeight / 2}px`;
    base.style.bottom = 'auto';
    base.classList.add('is-live');
    origin = { x: e.clientX, y: e.clientY };
    moveStick(e);
  });
  zone.addEventListener('pointermove', (e) => {
    if (e.pointerId === stickId) moveStick(e);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    zone.addEventListener(type, (e) => {
      if (e.pointerId === stickId) endStick();
    });
  }

  function reset() {
    stickId = null;
    for (const name of Object.keys(state.held)) state.held[name] = false;
    for (const b of Object.values(nodes)) b.classList.remove('is-down');
    endStick();
  }

  return {
    el,
    setVisible(v) {
      if (v === visible) return;
      visible = v;
      el.classList.toggle('is-on', v);
      if (!v) reset();
    },
    /** Light up the meter buttons when the P1 fighter can use them. */
    setReady(special, ultimate) {
      nodes.special.classList.toggle('is-ready', special);
      nodes.ultimate.classList.toggle('is-ready', ultimate);
    },
  };
}
