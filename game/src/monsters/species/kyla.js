// KYLA: sleek black Lab mix with a crooked white blaze down the chest, brindled socks and springs for legs.
import * as THREE from 'three';
import { makeDog } from './dogs.js';
import { fbm, smooth, lerp } from '../lib/noise.js';

const C = (hex) => new THREE.Color(hex);
const BLACK = C(0x131216), SOFT = C(0x26242b), DEEP = C(0x060507), WHITE = C(0xeeeae4), BRINDLE = C(0x5a3d28), TAN = C(0x2f241f);

function black(c, x, y, z) {
  const n = fbm(x * 0.5 + 3, y * 0.5, z * 0.5);
  c.copy(BLACK);
  if (n > 0) c.lerp(SOFT, n * 0.9); else c.lerp(DEEP, -n * 0.7);
}

function body(c, x, y, z) {
  black(c, x, y, z);
  const w = fbm(x * 0.9 + 9, y * 0.7, z * 0.9) * 0.9;
  // brindle stripes on the lower legs
  if (y < 6.4) {
    const s = Math.sin(y * 5.2 + x * 1.3 + w * 3);
    c.lerp(BRINDLE, smooth(0.35, 0.95, s) * (1 - smooth(4, 6.4, y)) * 0.55);
  }
  // the blaze: starts at the throat, leans to one side, widens across the chest, then a patch on the belly
  if (z > 0.9) {
    const cx = lerp(-0.3, 0.7, smooth(16.5, 11.5, y));
    const half = y > 14.2 ? 0.62 : y > 12.2 ? 1.25 : 0.6;
    const m = (1 - smooth(half - 0.12, half + 0.12, Math.abs(x - cx + w * 0.8))) * smooth(10.2, 10.6, y + w) * (1 - smooth(16.8, 17.3, y));
    const belly = 1 - smooth(1.35, 1.65, Math.hypot(x * 0.8 + w * 0.5, (y - 8.9) * 0.8));
    c.lerp(WHITE, Math.max(m, belly));
  }
}

function head(c, lx, ly, lz) {
  black(c, lx, ly + 18.9, lz);
  const pad = 1 - smooth(1.1, 2.4, Math.hypot(lx * 0.8, ly + 1.7, lz - 5.2));
  c.lerp(SOFT, pad * 0.8);
  const brow = 1 - smooth(0.3, 0.9, Math.hypot(Math.abs(lx) - 1.5, ly - 1.55, (lz - 3.1) * 0.6));
  c.lerp(TAN, brow * 0.8);
}

export default makeDog({
  id: 'kyla', head: 'retriever', ears: 'drop',
  look: {
    body, head, surf: 0.62, nose: 0x0c0a0d, whisker: 0x8f8a92, mouthLine: 0x0a0709,
    ear: (c, p, u, v, front) => { black(c, p.x, p.y, p.z); if (!front) c.lerp(TAN, 0.4); },
    collar: { a: 0xd23a34, b: 0x7c1a1c, tagColor: 0xd8dde4 },
  },
  fur: { count: 5200, width: 0.13, body: (p) => (p.y > 13.4 && Math.abs(p.x) < 4.2 ? 0.1 : 0.44), head: () => 0.36 },
  tail: { radius: (t) => lerp(1.15, 0.34, Math.pow(t, 0.8)), end: [0, 15.2, -7.4], pts: [[0, 9.7, -3.1], [0, 10.4, -4.9], [0, 11.8, -6.2], [0, 13.5, -7.0]] },
  model: {
    tongueOut: 1.2,
    fur: { length: 0.55, face: 0.35, paw: 0.7, tail: 0.9, ear: 0.45, density: 1.45, root: 0.5, tip: 1.15, sheen: 1.3, through: 0.4, clump: 0.15 },
    material: { pattern: 'fur', bump: 0.07, rim: 0xa8c4ff, rimStrength: 0.34, rimPower: 2.8, fill: 0x1a1c2c, ground: 0x0c0a10 },
    eyes: { irisInner: 0xc07a30, irisOuter: 0x5e3414, sclera: 0x4a3a34, irisSize: 0.94, pupil: [0.42, 0.42], glow: 0.16, ring: 0x140a06, variantInner: 0x4a90c0, variantOuter: 0x1a4a70 },
    lids: { open: -0.66, closed: 1.0, tilt: -0.06, lowerOpen: 0.66, lowerClosed: -0.1 },
    stance: {
      hy: -0.05, alx: 0.14, aly: -0.46, alz: 0.46, arx: 0.18, ary: -0.5, arz: 0.38, flx: 0.08, frx: 0.08,
      crx: 0.1, cry: -0.08, erx: -0.02, ery: 0.06, eyes: 1, jaw: 0.2, tongue: 0.5, tamp: 0.7, tspd: 9, cll: 0.2, clr: 0.2,
    },
    gait: { run: 'bound', stride: 0.3, lift: 0.26, bob: 0.03 },
    gallop: { pitch: 1.12, hipY: -0.08, handX: 0.17, footZ: -0.22, tail: 0.5 },
  },
  clips(lib) {
    const { P, stance, loop, shot, breathe } = lib;
    // can't stand still: little springs on the spot
    loop('idle', (p, t, time, st) => {
      p.set(stance);
      breathe(p, time);
      const u = (time * 1.9 + st.seed) % 1, a = Math.sin(u * Math.PI);
      const big = Math.floor(time * 1.9 + st.seed) % 6 === 5 ? 1 : 0.28;
      p[P.by] = a * 0.09 * big; p[P.hy] -= (1 - a) * 0.05;
      p[P.fly] = p[P.fry] = a * 0.1 * big; p[P.flp] = p[P.frp] = a * 0.5 * big;
      p[P.aly] += a * 0.2; p[P.ary] += a * 0.2; p[P.ears] = 0.2 - a * 0.7 * big; p[P.tup] = 0.4;
      p[P.ery] += Math.sin(time * 0.8 + st.seed) * 0.16; p[P.erz] += Math.sin(time * 0.6) * 0.09;
      p[P.jaw] += Math.sin(time * 9) * 0.05;
    });
    const tuck = { hy: 0.02, fly: 0.36, flz: 0.18, flp: 0.8, fry: 0.36, frz: 0.18, frp: 0.8, alx: 0.35, aly: 0.35, alz: 0.7, arx: 0.35, ary: 0.35, arz: 0.7, crx: 0.12, erx: -0.18, jaw: 0.7, tongue: 1, ears: -0.6, tup: 0.8, tamp: 0.3 };
    lib.clips.boing = { loop: true, dur: 1, fn: (p, t, time, st) => {
      const k = Math.max(-1, Math.min(1, st.vy / 60));
      lib.K([[0, tuck], [1, { ...tuck, fly: 0.05, fry: 0.05, flz: 0.1, frz: 0, aly: 0.7, ary: 0.7 }]]).sample((1 - k) / 2, p);
      p[P.tamp] = 0.3;
    } };
    const crouch = { hy: -0.19, hz: -0.08, hrx: 0.5, crx: 0.3, erx: -0.55, cry: 0, ery: 0, alx: 0.2, aly: -0.7, alz: 0.5, arx: 0.2, ary: -0.7, arz: 0.5, flx: 0.15, frx: 0.15, glare: 1, tup: 0.7, tamp: 0.9, tspd: 18, ears: 0.4, jaw: 0.1, tongue: 0 };
    const pounce = { bpiv: 0.45, brx: 0.75, crx: 0.05, erx: -0.7, nrx: -0.2, alx: 0.05, aly: 0.2, alz: 1, arx: 0.05, ary: 0.2, arz: 1, fly: 0.3, flz: -0.6, flp: 1, fry: 0.3, frz: -0.6, frp: 1, jaw: 1, tongue: 0.4, glare: 1, cll: 1, clr: 1, ears: 0.9, tup: 0.3 };
    shot('crouch', [[0, {}], [1, crouch, 'out']], (p, t, time) => { p[P.hry] += Math.sin(time * 16) * 0.12 * t; });
    shot('pounce', [[0, crouch], [0.3, pounce, 'out3'], [1, pounce]]);
    shot('airAttack', [[0, tuck], [0.24, { ...tuck, aly: 0.8, ary: 0.8 }], [0.45, pounce, 'in'], [1, pounce]]);
    shot('taunt', [[0, {}], [0.18, crouch], [0.3, { ...tuck, by: 0.3 }, 'out'], [0.44, crouch, 'in'], [0.58, { ...tuck, by: 0.42 }, 'out'], [0.74, crouch, 'in'], [1, {}]]);
    shot('intro', [[0, { ...tuck, by: 1.2 }], [0.2, crouch, 'in'], [0.34, { ...tuck, by: 0.35 }, 'out'], [0.48, crouch, 'in'], [0.6, { ...tuck, by: 0.18 }, 'out'], [0.72, crouch, 'in'], [1, {}]]);
    // riding the flying recliner, one paw out front
    const surf = { by: 0.2, hy: -0.16, crx: 0.12, cry: 0.35, hry: 0.3, erx: -0.12, ery: -0.5, alx: 0.1, aly: 0.1, alz: 1, arx: 0.75, ary: 0.1, arz: -0.4, flz: 0.42, frz: -0.35, flx: 0.1, frx: 0.1, jaw: 0.9, tongue: 1.1, ears: 0.9, tup: 0.8, tamp: 1, tspd: 16, glare: 0.4 };
    const surfKeys = lib.K([[0, surf], [1, surf]]);
    lib.clips.ride = { loop: true, dur: 1, fn: (p, t, time) => {
      surfKeys.sample(0, p);
      p[P.by] += Math.sin(time * 9) * 0.015; p[P.brz] += Math.sin(time * 5) * 0.09; p[P.ary] += Math.sin(time * 7) * 0.15;
    } };
    shot('ultimate', [[0, {}], [0.3, crouch], [1, crouch]]);
  },
});
