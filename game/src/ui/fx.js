// Shared show-off pieces for the UI: speed lines, split lettering, shards, number roll-ups, pointer
// parallax and one small particle canvas. Nothing here runs during a match unless a banner asks for it.
import { clamp } from './dom.js';

const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
/** True when the player asked their system for less motion. */
export const reducedMotion = () => !!calm?.matches;

function seeded(seed) {
  let n = seed;
  return () => {
    n = (n * 16807) % 2147483647;
    return n / 2147483647;
  };
}

/** Manga speed lines that point at the middle of the box, painted in currentColor. */
export function speedLines(count = 60, inner = 330, seed = 7, cls = '') {
  const rnd = seeded(seed);
  let d = '';
  for (let i = 0; i < count; i++) {
    const a = ((i + rnd() * 0.8) / count) * Math.PI * 2;
    const w = 0.008 + rnd() * 0.026;
    const r = inner * (0.8 + rnd() * 0.75);
    const p = (ang, rad) => `${(Math.cos(ang) * rad * 1.25).toFixed(0)} ${(Math.sin(ang) * rad * 0.8).toFixed(0)}`;
    d += `M${p(a, r)}L${p(a - w, 1500)}L${p(a + w, 1500)}Z`;
  }
  return `<svg class="dp-lines ${cls}" viewBox="-800 -450 1600 900" preserveAspectRatio="xMidYMid slice" fill="currentColor"><path d="${d}"/></svg>`;
}

/** Split a string into letters that CSS can animate one by one (--i is the index). */
export function letters(text, esc) {
  return [...text].map((c, i) => `<i style="--i:${i}">${c === ' ' ? '&nbsp;' : esc(c)}</i>`).join('');
}

/** Triangles that fly out from the middle; colours come from the CSS. */
export function shards(count, seed = 3, reach = 620) {
  const rnd = seeded(seed);
  let out = '';
  for (let i = 0; i < count; i++) {
    const a = ((i + rnd()) / count) * Math.PI * 2;
    const r = reach * (0.45 + rnd() * 0.75);
    const s = 0.5 + rnd() * 1.3;
    out += `<i style="--x:${(Math.cos(a) * r * 1.2).toFixed(0)}px;--y:${(Math.sin(a) * r * 0.62).toFixed(0)}px;--r:${(rnd() * 900 - 450).toFixed(0)}deg;--s:${s.toFixed(2)}"></i>`;
  }
  return `<div class="dp-shards">${out}</div>`;
}

/**
 * Numbers that can roll up: "2,140", "37%", "x14", "7 hits". Scores such as "1 - 2" and clocks such as
 * "2:12" are left alone. Returns null or a function (0..1) -> text.
 */
export function rollUp(value) {
  const m = /^(\D*?)(\d[\d,]*)([^\d]*)$/.exec(String(value ?? ''));
  if (!m) return null;
  const to = Number(m[2].replace(/,/g, ''));
  if (!Number.isFinite(to) || to < 2) return null;
  const comma = m[2].includes(',');
  return (t) => {
    if (t >= 1) return String(value);
    const n = Math.round(to * (1 - Math.pow(1 - t, 3)));
    return `${m[1]}${comma ? n.toLocaleString('en-US') : n}${m[3]}`;
  };
}

/** Eases a set of layers after the mouse. `layers` is a list of [element, depth in px]. */
export function createParallax() {
  let tx = 0;
  let ty = 0;
  let x = 0;
  let y = 0;
  let clock = 0;
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    tx = (e.clientX / innerWidth) * 2 - 1;
    ty = (e.clientY / innerHeight) * 2 - 1;
  }, { passive: true });
  return {
    /** `lean` is an extra vertical pull, so keyboard and pad players get depth too. */
    update(dt, layers, lean = 0) {
      if (reducedMotion()) return;
      clock += dt;
      const k = Math.min(1, dt * 5);
      x += (tx + Math.sin(clock * 0.55) * 0.35 - x) * k;
      y += (ty * 0.7 + lean + Math.cos(clock * 0.7) * 0.25 - y) * k;
      for (const [el, depth] of layers) el.style.transform = `translate3d(${(-x * depth).toFixed(2)}px, ${(-y * depth * 0.7).toFixed(2)}px, 0)`;
    },
  };
}

const WARM = ['#ffd60a', '#ff7a1a', '#ff2d78', '#a86bff'];
const PARTY = ['#ffd60a', '#ff7a1a', '#ff2d78', '#7b2ff7', '#37d6ff', '#f7eedb'];
const AMOUNT = { embers: 42, confetti: 110, ash: 34 };

/** One canvas of drifting embers, confetti or ash, moved between menu screens. Stopped in a match. */
export function createSparks() {
  const el = document.createElement('canvas');
  el.className = 'dp-sparks';
  const g = el.getContext('2d');
  let mode = null;
  let parts = [];
  let W = 960;
  let H = 540;
  const R = Math.random;

  function spawn(p, first) {
    if (mode === 'embers') {
      p.x = R() * W;
      p.y = first ? R() * H : H + 12;
      p.vx = 8 + R() * 26;
      p.vy = -(18 + R() * 52);
      p.size = 1.4 + R() * 3.4;
      p.color = WARM[(R() * WARM.length) | 0];
    } else if (mode === 'confetti') {
      p.x = R() * W;
      p.y = first ? -R() * H * 1.1 : -14;
      p.vx = -20 + R() * 40;
      p.vy = 60 + R() * 110;
      p.size = 4 + R() * 6;
      p.color = PARTY[(R() * PARTY.length) | 0];
    } else {
      p.x = R() * W;
      p.y = first ? R() * H : -10;
      p.vx = -14 + R() * 10;
      p.vy = 14 + R() * 26;
      p.size = 1.5 + R() * 3;
      p.color = R() < 0.5 ? '#8d86a3' : '#514a63';
    }
    p.a = R() * 6.28;
    p.spin = -4 + R() * 8;
    return p;
  }

  function measure() {
    const w = el.parentElement?.offsetWidth || 1280;
    const h = el.parentElement?.offsetHeight || 720;
    W = 960;
    H = Math.round((960 * h) / w);
    el.width = W;
    el.height = H;
  }

  return {
    el,
    /** Move the canvas into a screen's `.dp-fxslot` (or switch it off when there is none). */
    mount(slot) {
      const next = slot && !reducedMotion() ? slot.dataset.mode : null;
      if (!next) {
        mode = null;
        parts = [];
        el.remove();
        return;
      }
      slot.appendChild(el);
      measure();
      if (next !== mode) {
        mode = next;
        parts = Array.from({ length: AMOUNT[mode] || 0 }, () => spawn({}, true));
      }
    },
    update(dt) {
      if (!mode) return;
      const step = clamp(dt, 0, 0.05);
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, W, H);
      for (const p of parts) {
        p.a += p.spin * step;
        p.x += (p.vx + Math.sin(p.a) * 16) * step;
        p.y += p.vy * step;
        if (p.y < -16 || p.y > H + 16 || p.x > W + 20 || p.x < -20) {
          if (mode === 'embers' ? p.y < -16 || p.x > W + 20 : p.y > H + 16 || p.x < -20 || p.x > W + 20) spawn(p, false);
        }
        g.fillStyle = p.color;
        if (mode === 'confetti') {
          const flip = Math.cos(p.a * 1.7);
          const c = Math.cos(p.a);
          const s = Math.sin(p.a);
          g.setTransform(c, s, -s * flip, c * flip, p.x, p.y);
          g.globalAlpha = 0.92;
          g.fillRect(-p.size, -p.size * 0.55, p.size * 2, p.size * 1.1);
        } else {
          // A four-point spark that twinkles; embers fade as they climb.
          const z = p.size * (0.7 + Math.abs(Math.sin(p.a * 1.3)) * 0.8);
          g.setTransform(1, 0, 0, 1, p.x, p.y);
          g.globalAlpha = mode === 'embers' ? clamp(p.y / H, 0, 1) * 0.85 : 0.55;
          g.beginPath();
          g.moveTo(0, -z * 1.7);
          g.lineTo(z * 0.42, -z * 0.42);
          g.lineTo(z * 1.7, 0);
          g.lineTo(z * 0.42, z * 0.42);
          g.lineTo(0, z * 1.7);
          g.lineTo(-z * 0.42, z * 0.42);
          g.lineTo(-z * 1.7, 0);
          g.lineTo(-z * 0.42, -z * 0.42);
          g.fill();
        }
      }
      g.globalAlpha = 1;
    },
  };
}
