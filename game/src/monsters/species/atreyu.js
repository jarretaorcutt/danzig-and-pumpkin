// ATREYU, a.k.a. Addy-Roo: a pocket-sized Boston terrier in a tuxedo. Bat ears, moon eyes, never without the baseball toy.
import * as THREE from 'three';
import { makeDog } from './dogs.js';
import { fbm, smooth, lerp } from '../lib/noise.js';

const C = (hex) => new THREE.Color(hex);
const BLACK = C(0x141216), SOFT = C(0x29252b), WHITE = C(0xf0ebe4), CREAM = C(0xddd2c8), PINK = C(0xd99a94), GREY = C(0x2c2529);

function black(c, x, y, z) {
  const n = fbm(x * 0.5 + 5, y * 0.5, z * 0.5);
  c.copy(BLACK).lerp(SOFT, Math.max(0, n));
}
function white(c, x, y, z) { c.copy(WHITE).lerp(CREAM, Math.max(0, fbm(x * 0.6, y * 0.6, z * 0.6)) * 1.1); }
const tmp = new THREE.Color();

function body(c, x, y, z) {
  white(c, x, y, z);
  black(tmp, x, y, z);
  const w = fbm(x * 0.7 + 2, y * 0.7, z * 0.7) * 0.9;
  const ax = Math.abs(x);
  // tuxedo: black back, sides and thighs; white collar, shirt front, forelegs and socks
  let m = 1 - smooth(0.75, 1.0, z + w * 0.7 - Math.max(0, ax - 2.6) * 0.5);
  m *= smooth(4.2, 4.5, y + w * 0.7);
  m *= 1 - smooth(14.2, 14.5, y + w * 0.4);
  m *= 1 - smooth(4.9, 5.2, ax + w * 0.4 + smooth(9, 12, y) * 0.2);
  // one ink spot on the shirt, as in the photo
  m = Math.max(m, 1 - smooth(0.36, 0.5, Math.hypot(x + 0.5, (y - 13.0) * 0.7, (z - 3.6) * 0.3)));
  c.lerp(tmp, m);
}

function head(c, lx, ly, lz) {
  white(c, lx, ly + 18.9, lz);
  black(tmp, lx, ly, lz);
  const w = fbm(lx * 0.9 + 1, ly * 0.9, lz * 0.9) * 0.45;
  const ax = Math.abs(lx);
  // blaze: wide on the forehead, pinched between the eyes, then opens round the muzzle
  const edge = ly > 0 ? lerp(0.62, 1.15, smooth(0, 3, ly)) : lerp(0.62, 2.7, smooth(0, -1.5, ly));
  let m = smooth(edge - 0.1, edge + 0.1, ax + w);
  m *= smooth(-2.9, -2.6, ly + w * 0.5 + smooth(2.2, 3.6, ax) * 0.4);
  if (lz < -1.6) m *= smooth(-1.4, -1.0, ly + w);
  c.lerp(tmp, m);
  // sooty nose bridge that spills down one lip
  const soot = 1 - smooth(1.15, 1.5, Math.hypot(lx * 0.75, (ly + 0.75) * 1.15, (lz - 4.3) * 0.7) + w * 0.4);
  const spill = (1 - smooth(0.8, 1.05, Math.hypot(lx - 1.15, (ly + 1.75) * 0.9) + w * 0.5)) * smooth(2.6, 3.4, lz);
  c.lerp(GREY, Math.max(soot, spill) * 0.93);
  const pinkish = (1 - smooth(0.6, 1.2, Math.hypot(lx + 1.3, ly + 2.1))) * smooth(2.6, 3.6, lz);
  c.lerp(PINK, pinkish * 0.5);
}

export default makeDog({
  id: 'atreyu', head: 'boston', ears: 'bat',
  look: {
    body, head, jaw: (c, x, y, z) => { white(c, x, y, z); c.lerp(GREY, smooth(0.2, 0.9, x) * 0.7); }, surf: 0.5, nose: 0x100d10, mouthLine: 0x140d10, bean: 0xc58a86, claw: 0xcdb8ac,
    ear: (c, p, u, v, front) => {
      black(c, p.x, p.y, p.z);
      if (front) c.lerp(tmp.setHex(0x8a6a68), smooth(1.0, 0.35, Math.abs(u * 2 - 1)) * (1 - smooth(0.55, 0.9, v)) * 0.75);
    },
    collar: { a: 0x3a4f8c, b: 0x151a30, tagColor: 0xe8cfa8 },
  },
  fur: { count: 2600, width: 0.11, body: (p) => (p.y > 13.4 && Math.abs(p.x) < 4.2 ? 0.1 : 0.27), head: () => 0.22, ear: 0.16 },
  tail: { radius: (t) => lerp(1.0, 0.42, t), end: [0, 11.0, -5.2], pts: [[0, 9.7, -3.1], [0, 10.1, -3.8], [0, 10.5, -4.4], [0, 10.8, -4.9]] },
  model: {
    earFlop: 0.12,
    fur: { length: 0.42, face: 0.4, paw: 0.7, tail: 0.8, ear: 0.45, density: 1.6, root: 0.55, tip: 1.3, sheen: 1.5, through: 0.5, clump: 0.12 },
    material: { pattern: 'fur', bump: 0.03, rim: 0xb8c0ff, rimStrength: 0.32, rimPower: 2.9, fill: 0x18182a, ground: 0x0c0a0e },
    eyes: { irisInner: 0x3a2618, irisOuter: 0x1c100a, sclera: 0x9c8c84, irisSize: 0.93, pupil: [0.56, 0.56], glow: 0.04, ring: 0x080404, variantInner: 0x50b0c0, variantOuter: 0x1a5a70 },
    lids: { open: -0.72, closed: 1.0, tilt: -0.1, lowerOpen: 0.72, lowerClosed: -0.1 },
    stance: {
      hy: -0.03, alx: 0.12, aly: -0.42, alz: 0.5, arx: 0.16, ary: -0.46, arz: 0.42, flx: 0.09, frx: 0.09,
      crx: 0.02, cry: -0.06, erx: -0.06, ery: 0.05, eyes: 1.1, jaw: 0.12, tongue: 0.2, tamp: 0.9, tspd: 14, cll: 0.2, clr: 0.2,
    },
  },
  clips(lib) {
    const { P, stance, loop, shot, quadRun } = lib;
    // struts on her back feet, chest out, front paws tucked
    loop('walk', (p, t, time, st) => {
      p.set(stance);
      const ph = st.phase, c = Math.cos(ph);
      lib.walkLegs(p, ph, 0.2, 0.26);
      p[P.hy] = 0.02 + Math.abs(c) * 0.02; p[P.crx] = -0.16; p[P.srx] = -0.06; p[P.erx] = -0.02; p[P.hrz] = Math.sin(ph) * 0.1; p[P.cry] = 0;
      p[P.alx] = 0.05; p[P.aly] = -0.12; p[P.alz] = 0.5; p[P.arx] = 0.05; p[P.ary] = -0.12; p[P.arz] = 0.5; p[P.wlx] = 0.9; p[P.wrx] = 0.9;
      p[P.ears] = -0.3; p[P.tamp] = 0.8;
    });
    // everyday run is a gallop; at zoomie speed the butt drops and the back feet scramble past the front
    loop('run', (p, t, time, st) => {
      const z = Math.max(0, Math.min(1, (st.speed - 78) / 25));
      quadRun(p, z > 0.5 ? time * 24 : st.phase, time, st);
      if (z > 0) {
        p[P.hrx] -= 0.42 * z; p[P.hy] -= 0.15 * z; p[P.crx] += 0.22 * z; p[P.erx] += 0.2 * z;
        p[P.flz] += 0.5 * z; p[P.frz] += 0.5 * z; p[P.flx] += 0.14 * z; p[P.frx] += 0.14 * z;
        p[P.ears] = 0.55 + 0.45 * z; p[P.eyes] = 1.3; p[P.tongue] = z; p[P.jaw] = 0.7 * z; p[P.hry] += Math.sin(time * 24) * 0.12 * z;
      }
    });
    // stands straight up, straight down, straight up
    const tall = { hy: 0.05, crx: -0.14, srx: -0.08, erx: 0.0, cry: 0, ery: 0, alx: 0.06, aly: -0.25, alz: 0.42, arx: 0.06, ary: -0.25, arz: 0.42, wlx: 1, wrx: 1, flx: 0, frx: 0, flz: 0, frz: 0, eyes: 1.3, ears: -0.5, jaw: 0, tongue: 0, tup: 0.5 };
    const small = { hy: -0.24, crx: 0.2, erx: -0.3, cry: 0, ery: 0, alx: 0.14, aly: -0.8, alz: 0.4, arx: 0.14, ary: -0.8, arz: 0.4, flx: 0.18, frx: 0.18, eyes: 1.2, ears: 0.3 };
    shot('taunt', [[0, {}], [0.14, small], [0.26, tall, 'back'], [0.42, tall], [0.5, small], [0.62, tall, 'back'], [0.88, tall], [1, {}]], (p, t) => { if (t > 0.62 && t < 0.88) p[P.bry] = (t - 0.62) / 0.26 * Math.PI * 2; });
    shot('intro', [[0, small], [0.2, small], [0.3, tall, 'back'], [0.44, tall], [0.52, small], [0.62, tall, 'back'], [0.86, tall], [1, {}]], (p, t) => { if (t > 0.62 && t < 0.86) p[P.ery] = Math.sin((t - 0.62) / 0.24 * Math.PI * 2) * 0.6; });
    const wind = { hy: -0.08, cry: 0.75, hry: 0.3, crx: 0.1, ery: -0.5, alx: 0.4, aly: -0.2, alz: 0.4, arx: 0.5, ary: 0.1, arz: -0.5, jaw: 0.3, eyes: 1.2, glare: 0.4, flz: -0.1, frz: 0.12, tup: 0.6, ears: -0.2 };
    const fling = { hy: -0.05, hz: 0.05, cry: -0.65, hry: -0.25, crx: 0.25, ery: 0.35, erx: -0.15, alx: 0.5, aly: -0.3, alz: -0.1, arx: 0.35, ary: 0.12, arz: 0.95, jaw: 1, tongue: 0.6, eyes: 1.25, flz: 0.22, frz: -0.2, tup: 0.8, ears: 0.3 };
    const wait = { hy: -0.09, hrx: 0.2, crx: 0.05, erx: -0.3, cry: 0, ery: 0, alx: 0.2, aly: -0.5, alz: 0.55, arx: 0.2, ary: -0.5, arz: 0.55, jaw: 0.6, tongue: 1, eyes: 1.3, tup: 1, tamp: 1.3, tspd: 24, ears: -0.4 };
    const grab = { by: 0.14, hy: 0.02, crx: -0.2, erx: -0.4, cry: 0, ery: 0, alx: 0.4, aly: 0.6, alz: 0.4, arx: 0.4, ary: 0.6, arz: 0.4, fly: 0.3, fry: 0.3, flp: 0.8, frp: 0.8, jaw: 0.5, eyes: 0.6 };
    shot('special', [[0, {}], [0.16, wind, 'out'], [0.24, fling, 'out3'], [0.34, fling], [0.46, wait], [0.8, wait], [0.9, grab, 'back'], [1, {}]],
      (p, t, time) => { if (t > 0.42 && t < 0.82) { p[P.hry] += Math.sin(time * 24) * 0.16; p[P.by] += Math.abs(Math.sin(time * 11)) * 0.03; } });
  },
});
