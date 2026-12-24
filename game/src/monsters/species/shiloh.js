// SHILOH: a snow-white golden retriever. All fluff, a pink collar, and a stolen rattle she is very proud of.
import * as THREE from 'three';
import { makeDog } from './dogs.js';
import { fbm, smooth } from '../lib/noise.js';

const C = (hex) => new THREE.Color(hex);
const SNOW = C(0xf8f5f0), CREAM = C(0xece2d2), GOLD = C(0xd9bd92), SHADE = C(0xdad4cc), ROSE = C(0xd7a596);

function coat(c, x, y, z) {
  const n = fbm(x * 0.45, y * 0.4, z * 0.45);
  c.copy(SNOW).lerp(n > 0 ? CREAM : SHADE, Math.abs(n) * 0.55);
}
function head(c, lx, ly, lz) {
  coat(c, lx, ly + 18.9, lz);
  const top = (1 - smooth(0.1, 0.9, Math.abs(lx))) * smooth(0.6, 1.8, ly);
  c.lerp(GOLD, top * 0.22);
  const lips = (1 - smooth(0.0, 0.5, Math.abs(ly + 2.35))) * smooth(3.4, 5, lz);
  c.lerp(C(0x6a5650), lips * 0.45);
  const eye = Math.hypot(Math.abs(lx) - 1.72, ly - 0.42, lz - 3.1);
  c.lerp(C(0x7a6254), (1 - smooth(0.72, 1.12, eye)) * 0.75);
  c.lerp(ROSE, (1 - smooth(0.6, 1.6, Math.hypot(lx, ly + 1.5, lz - 6.1))) * 0.25);
}

function rattle() {
  const g = new THREE.Group();
  const add = (geo, color, x = 0) => { const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.4, emissive: color, emissiveIntensity: 0.12 })); m.position.x = x; m.castShadow = true; g.add(m); };
  add(new THREE.CylinderGeometry(0.34, 0.34, 4.4, 12).rotateZ(Math.PI / 2), 0xfff0c0);
  add(new THREE.SphereGeometry(1.35, 20, 14), 0x54c8f0, -2.5);
  add(new THREE.TorusGeometry(1.38, 0.2, 8, 24).rotateY(Math.PI / 2), 0xffd23c, -2.5);
  add(new THREE.TorusGeometry(0.95, 0.32, 10, 22), 0xff6fb0, 2.9);
  return g;
}

export default makeDog({
  id: 'shiloh', head: 'retriever', ears: 'drop',
  look: {
    body: coat, head, surf: 0.8, nose: 0x18141a, whisker: 0xffffff, mouthLine: 0x4a3230, bean: 0x39302f, claw: 0xb9a898, rim: 0x1a1010,
    ear: (c, p, u, v, front) => { coat(c, p.x, p.y, p.z); c.lerp(GOLD, front ? 0.36 : 0.12); },
    collar: { a: 0xff5fae, b: 0xf23f98, tagColor: 0xffd25a, lift: 0.75 },
  },
  fur: {
    count: 11500, width: 0.27, lift: 0.34, paw: 0.5, ear: 0.75, earCount: 900, earWidth: 0.18,
    body: (p) => {
      if (p.y > 14.4 && p.y < 16 && Math.abs(p.x) < 4.4) return 0.4; // under the collar
      if (p.z > 1.0 && p.y > 9.5) return 2.0; // the big soft bib
      if (p.y < 8.6 && p.y > 4 && p.z < 0.6) return 1.75; // feathered breeches
      if (p.y < 4) return 0.55;
      if (Math.abs(p.x) > 5.4) return 1.05;
      return 1.35;
    },
    head: (x, ly, lz) => (ly > 2.2 ? 0.6 : lz < 0.6 && ly < 0.4 ? 1.7 : 0.95),
  },
  tail: { radius: (t) => 0.75 + Math.sin(Math.min(1, t * 1.1) * Math.PI) * 0.3 - smooth(0.8, 1, t) * 0.35, plume: { count: 2600, length: 2.3 }, end: [0, 16.4, -9.2], pts: [[0, 9.7, -3.1], [0, 10.6, -5.2], [0, 12.2, -7.1], [0, 14.2, -8.5]] },
  model: {
    // the neighbour's grandbaby's rattle. She is not giving it back.
    prop: { build: rattle, hands: ['taunt', 'victory'], mouth: ['run'] },
    tongueOut: 1.35,
    fur: { length: 1.45, head: 0.7, body: (x, y, z) => (y > 14.2 && y < 16.8 && Math.abs(x) < 4.4 ? 0.3 : z > 1.0 && y > 9.5 ? 1.35 : y < 4 ? 0.5 : Math.abs(x) > 5.4 ? 0.75 : 1), face: 0.22, paw: 0.45, tail: 1.25, ear: 0.6, density: 0.88, comb: 0.85, root: 0.74, tip: 1.34, tint: [1.06, 1.0, 0.9], sheen: 0.5, through: 0.4, clump: 0.55 },
    material: { pattern: 'fur', bump: 0.06, rim: 0xffe6cc, rimStrength: 0.14, rimPower: 3.0, fill: 0x34302e, ground: 0x1c1816 },
    eyes: { irisInner: 0x4a2c18, irisOuter: 0x24130a, sclera: 0x4a3a34, irisSize: 0.98, pupil: [0.5, 0.5], glow: 0.04, ring: 0x0c0604, variantInner: 0x6a8ab0, variantOuter: 0x2a4a70 },
    lids: { open: -0.8, closed: 1.0, tilt: -0.2, lowerOpen: 0.62, lowerClosed: -0.1 },
  },
  clips(lib) {
    const { P, stance, loop, shot } = lib;
    // the kiss: lean in, eyes closed, big slow lick
    const lean = { hy: -0.03, hz: 0.07, hrx: 0.16, crx: 0.2, nrx: 0.1, erx: -0.32, cry: 0, ery: 0, erz: 0.2, alx: 0.3, aly: 0.02, alz: 0.8, arx: 0.3, ary: 0.02, arz: 0.8, eyes: 0, jaw: 0.7, tongue: 1.3, glare: -1, ears: 0.3, tup: 0.8, tamp: 1.2, tspd: 18, flz: 0.18, frz: -0.12, cll: 0, clr: 0 };
    lib.clips.kiss = { loop: true, dur: 1, fn: (p, t, time) => {
      lib.K([[0, lean], [1, lean]]).sample(0, p);
      const s = Math.sin(time * 13);
      p[P.erx] -= s * 0.22; p[P.tongue] = 1 + s * 0.4; p[P.hry] = Math.sin(time * 18) * 0.12; p[P.jaw] = 0.65 + s * 0.12;
    } };
    // asks nicely first: paw up, head tilted
    const ask = { hy: -0.04, crx: -0.05, erx: 0.02, erz: 0.34, cry: 0, ery: 0, alx: -0.1, aly: 0.18, alz: 0.72, wlx: -0.4, arx: 0.12, ary: -0.6, arz: 0.3, eyes: 1.25, glare: -1.2, jaw: 0.08, tongue: 0, ears: -0.2, tup: 0.4, tamp: 1, tspd: 14, cll: 0, clr: 0 };
    shot('ask', [[0, {}], [0.4, ask, 'out'], [1, ask]]);
    // flat on her back, toy held between furry toes, in and out of her mouth
    const back = {
      brx: -1.5, by: 0.15, bz: 0.32, hy: 0, alx: 0.02, aly: 0.0, alz: 0.72, arx: 0.02, ary: 0.0, arz: 0.72, fly: 0.35, flz: 0.42, fry: 0.35, frz: 0.42, flx: 0.24, frx: 0.24, flp: 0.8, frp: 0.8,
      crx: 0.12, cry: 0, nrx: 0.2, erx: 0.4, ery: 0, erz: 0, eyes: 0.75, glare: -1.2, jaw: 0.4, tongue: 0.2, ears: 0.8, tup: -1.2, tcurl: 0.3, tamp: 0.5, tspd: 12, cll: 0, clr: 0,
    };
    const rolling = (p, time) => {
      const s = Math.sin(time * 4.2); // +1 = at her mouth
      p[P.alz] = 0.8 - s * 0.08; p[P.arz] = p[P.alz];
      p[P.aly] = -0.1 + s * 0.17; p[P.ary] = p[P.aly];
      p[P.jaw] = 0.35 + Math.max(0, s) * 0.45;
      p[P.brz] += Math.sin(time * 2.1) * 0.22;
      p[P.fly] += Math.sin(time * 5) * 0.12; p[P.fry] -= Math.sin(time * 5) * 0.12;
      p[P.erz] += Math.sin(time * 2.1) * 0.14;
    };
    const backPose = lib.K([[0, back], [1, back]]);
    shot('taunt', [[0, {}], [0.16, { hy: -0.16, crx: 0.3, brx: -0.3 }, 'in'], [0.3, back, 'back'], [0.84, back], [1, {}]], (p, t, time) => { if (t > 0.3 && t < 0.84) rolling(p, time * 1.6); });
    // prances with the loot, flops down, plays with it, repeat
    loop('victory', (p, t, time) => {
      const c = time % 8;
      p.set(stance);
      const s = Math.sin(time * 6.5), a = Math.abs(s);
      p[P.by] = a * 0.05; p[P.fly] = Math.max(0, s) * 0.3; p[P.fry] = Math.max(0, -s) * 0.3;
      p[P.alx] = 0.1; p[P.aly] = 0.2 + a * 0.1; p[P.alz] = 0.6; p[P.arx] = 0.1; p[P.ary] = 0.2 + a * 0.1; p[P.arz] = 0.6;
      p[P.erx] = -0.25; p[P.erz] = Math.sin(time * 3.2) * 0.16; p[P.jaw] = 0.42; p[P.tongue] = 0; p[P.eyes] = 0.6; p[P.glare] = -1;
      p[P.hry] = Math.sin(time * 13) * 0.12; p[P.tup] = 0.8; p[P.tamp] = 1.2; p[P.tspd] = 18;
      const k = c < 2 ? 0 : c < 2.5 ? (c - 2) * 2 : c < 7.4 ? 1 : (8 - c) / 0.6;
      if (k > 0) {
        const q = backPose.sample(0, lib.tmp);
        rolling(q, time);
        const e = lib.ease.io(Math.max(0, Math.min(1, k)));
        for (let i = 0; i < p.length; i++) p[i] += (q[i] - p[i]) * e;
      }
    });
  },
});
