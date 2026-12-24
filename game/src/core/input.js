// Keyboard, gamepad, touch (virtual) and test-injected input, merged into two player slots.
// Menu navigation events ('input:menu') are queued and delivered from update() so that the game
// loop always sees a consistent order: input first, then UI reaction, then simulation.
import { BUTTONS, KEYMAP, PADMAP } from './constants.js';

const STICK_DEADZONE = 0.22;
const REPEAT_DELAY = 0.34;
const REPEAT_RATE = 0.12;

const MENU_KEYS = {
  KeyW: ['up', 0], KeyS: ['down', 0], KeyA: ['left', 0], KeyD: ['right', 0],
  ArrowUp: ['up', 1], ArrowDown: ['down', 1], ArrowLeft: ['left', 1], ArrowRight: ['right', 1],
  KeyJ: ['confirm', 0], Space: ['confirm', 0], Enter: ['confirm', 0],
  KeyN: ['confirm', 1], Numpad1: ['confirm', 1], Numpad0: ['confirm', 1], NumpadEnter: ['confirm', 1],
  KeyK: ['back', 0], Backspace: ['back', 0], Escape: ['back', 0],
  KeyM: ['back', 1], Numpad2: ['back', 1],
  KeyP: ['start', 0],
};
const DIRECTIONS = new Set(['up', 'down', 'left', 'right']);

const emptyButtons = () => Object.fromEntries(BUTTONS.map((b) => [b, false]));

export function createInput(bus) {
  const down = new Set();
  const tapped = new Set();
  const menuQueue = [];
  const slots = [0, 1].map(() => ({ x: 0, y: 0, camX: 0, held: emptyButtons(), pressed: emptyButtons() }));
  const virtual = [null, null];
  const virtualTap = [emptyButtons(), emptyButtons()];
  const injected = [[], []];
  const padState = [0, 1].map(() => ({ buttons: [], dir: { up: 0, down: 0, left: 0, right: 0 } }));
  let pads = [];
  let gamepadSeen = false;
  let lastTime = performance.now();

  const gameCodes = new Set();
  for (const map of Object.values(KEYMAP)) for (const codes of Object.values(map)) for (const c of codes) gameCodes.add(c);
  for (const c of Object.keys(MENU_KEYS)) gameCodes.add(c);

  function onKeyDown(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (gameCodes.has(e.code)) e.preventDefault();
    const menu = MENU_KEYS[e.code];
    if (menu && (!e.repeat || DIRECTIONS.has(menu[0]))) menuQueue.push(menu);
    if (!e.repeat) { down.add(e.code); tapped.add(e.code); }
  }
  function onKeyUp(e) {
    down.delete(e.code);
    if (gameCodes.has(e.code)) e.preventDefault();
  }
  function onBlur() { down.clear(); tapped.clear(); virtual[0] = virtual[1] = null; }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  const anyKey = (codes) => {
    for (let i = 0; i < codes.length; i++) if (down.has(codes[i]) || tapped.has(codes[i])) return true;
    return false;
  };
  const anyTap = (codes) => {
    for (let i = 0; i < codes.length; i++) if (tapped.has(codes[i])) return true;
    return false;
  };

  function pollPads() {
    pads = [];
    const list = navigator.getGamepads ? navigator.getGamepads() : null;
    if (!list) return;
    for (let i = 0; i < list.length && pads.length < 2; i++) if (list[i] && list[i].connected) pads.push(list[i]);
    if (pads.length) gamepadSeen = true;
  }

  const padButton = (pad, i) => {
    const b = pad.buttons[i];
    return !!b && (b.pressed || b.value > 0.35);
  };

  function padMenu(slot, pad, dt) {
    const st = padState[slot];
    const edge = (i) => {
      const now = padButton(pad, i);
      const was = st.buttons[i];
      st.buttons[i] = now;
      return now && !was;
    };
    if (edge(0)) menuQueue.push(['confirm', slot]);
    if (edge(1)) menuQueue.push(['back', slot]);
    if (edge(9)) menuQueue.push(['start', slot]);
    const ax = pad.axes[0] || 0, ay = pad.axes[1] || 0;
    const want = {
      up: ay < -0.55 || padButton(pad, 12), down: ay > 0.55 || padButton(pad, 13),
      left: ax < -0.55 || padButton(pad, 14), right: ax > 0.55 || padButton(pad, 15),
    };
    for (const d in want) {
      if (!want[d]) { st.dir[d] = 0; continue; }
      if (st.dir[d] === 0) { menuQueue.push([d, slot]); st.dir[d] = REPEAT_DELAY; continue; }
      st.dir[d] -= dt;
      if (st.dir[d] <= 0) { menuQueue.push([d, slot]); st.dir[d] = REPEAT_RATE; }
    }
  }

  function readSlot(slot) {
    const out = slots[slot];
    const map = slot === 0 ? KEYMAP.p1 : KEYMAP.p2;
    let x = (anyKey(map.right) ? 1 : 0) - (anyKey(map.left) ? 1 : 0);
    let y = (anyKey(map.up) ? 1 : 0) - (anyKey(map.down) ? 1 : 0);
    let camX = (anyKey(map.camR) ? 1 : 0) - (anyKey(map.camL) ? 1 : 0);

    const pad = pads[slot];
    if (pad) {
      let ax = pad.axes[0] || 0, ay = -(pad.axes[1] || 0);
      const mag = Math.hypot(ax, ay);
      if (mag < STICK_DEADZONE) ax = ay = 0;
      else {
        const k = Math.min(1, (mag - STICK_DEADZONE) / (0.95 - STICK_DEADZONE)) / mag;
        ax *= k; ay *= k;
      }
      ax += (padButton(pad, 15) ? 1 : 0) - (padButton(pad, 14) ? 1 : 0);
      ay += (padButton(pad, 12) ? 1 : 0) - (padButton(pad, 13) ? 1 : 0);
      if (ax || ay) { x += ax; y += ay; }
      const rx = pad.axes[2] || 0;
      if (Math.abs(rx) > 0.3) camX += rx;
    }

    const v = virtual[slot];
    if (v) { x += v.x || 0; y += v.y || 0; }

    const inj = injected[slot][0];
    if (inj) { x += inj.held.x || 0; y += inj.held.y || 0; camX += inj.held.camX || 0; }

    for (const b of BUTTONS) {
      const codes = map[b];
      let held = anyKey(codes);
      let tap = anyTap(codes);
      if (pad && PADMAP[b] !== undefined && padButton(pad, PADMAP[b])) held = true;
      if (v && v.held && v.held[b]) held = true;
      if (virtualTap[slot][b]) { held = true; tap = true; virtualTap[slot][b] = false; }
      if (inj && inj.held[b]) { held = true; if (inj.fresh) tap = true; }
      out.pressed[b] = held && (tap || !out.held[b]);
      out.held[b] = held;
    }

    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    out.x = x; out.y = y;
    out.camX = Math.max(-1, Math.min(1, camX));

    if (inj) {
      inj.fresh = false;
      if (--inj.frames <= 0) injected[slot].shift();
    }
  }

  function flushMenu() {
    while (menuQueue.length) {
      const [action, slot] = menuQueue.shift();
      bus.emit('input:menu', { action, slot });
    }
  }

  return {
    update() {
      const now = performance.now();
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;
      pollPads();
      for (let i = 0; i < pads.length; i++) padMenu(i, pads[i], dt);
      readSlot(0);
      readSlot(1);
      tapped.clear();
      flushMenu();
    },
    /** Deliver queued menu events without advancing gameplay input (used while the sim is frozen). */
    flushMenu,
    get: (slot) => slots[slot] || slots[0],
    setVirtual(slot, state) {
      const prev = virtual[slot];
      if (state && state.held) {
        for (const b of BUTTONS) if (state.held[b] && !(prev && prev.held && prev.held[b])) virtualTap[slot][b] = true;
      }
      virtual[slot] = state ? { x: state.x || 0, y: state.y || 0, held: { ...(state.held || {}) } } : null;
    },
    /** Test hook: hold `held` ({x, y, light, ...}) on a slot for `frames` input updates. */
    inject(slot, held, frames = 2) {
      if (slot === 0 || slot === 1) injected[slot].push({ held: { ...held }, frames: Math.max(1, frames | 0), fresh: true });
    },
    hasInjection: (slot) => injected[slot]?.length > 0,
    reset() {
      injected[0].length = injected[1].length = 0;
      tapped.clear();
      for (const s of slots) for (const b of BUTTONS) s.pressed[b] = false;
    },
    anyGamepad: () => gamepadSeen && pads.length > 0,
    dispose() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    },
  };
}
