// SUCK-O-TRON 9000: the vacuum cleaner, grown to kaiju size and angry about pet hair. Glass dust
// canister full of swirling debris, LED eyes, a spinning brush-roll mouth, ribbed hose arms with
// snapping nozzle hands, treaded feet, a carrying handle and a trailing power cord.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { makeSkeleton, mirror, SIDES, V } from './common.js';
import { xf, along } from '../lib/builder.js';
import { lerp, smooth, rng } from '../lib/noise.js';
import { P } from '../anim/pose.js';

const H = 27;
const PI = Math.PI;

const RIG = {
  hips: [0, 8.2, -0.3], spine: [0, 10.2, -0.3], chest: [0, 13.0, -0.2],
  necks: [[0, 19.0, -0.3]], head: [0, 20.6, 0],
  jaw: [0, 20.6, 1.4],
  eye: [1.45, 23.3, 3.25], lids: false,
  arm: { ua: [5.4, 16.8, -0.1], fa: [8.8, 13.2, 0.1], ha: [9.6, 9.6, 1.9], cl: [9.9, 9.0, 3.1] },
  leg: { th: [3.0, 8.0, -0.3], sh: [3.8, 5.0, 1.1], mt: [3.8, 2.7, -0.6], ft: [4.0, 1.4, 0.3] },
  tail: [[0, 9.4, -3.9], [0, 6.8, -5.4], [0, 4.4, -6.5], [0, 2.3, -7.7], [0, 1.0, -9.4], [0, 0.55, -11.6], [0, 0.55, -13.8]],
  extra: [
    ['brush', 'head', [0, 20.45, 2.75]],
    ['fan', 'chest', [0, 14.4, -0.1]],
    ['debris', 'chest', [0, 14.4, -0.1]],
    ['beacon', 'head', [0, 25.3, -0.6]],
    ['xL', 'head', [1.45, 23.3, 3.5]],
    ['xR', 'head', [-1.45, 23.3, 3.5]],
  ],
};
const PLUG = [0, 0.7, -15.6];

const RED = 0xd3152f, RED_DARK = 0x7d0a1e, BLACK = 0x17171d, RUBBER = 0x23232b, CHROME = 0xd4dbe4, STEEL = 0x8d97a6, YELLOW = 0xffc418, GLOW = 0xff2a48;
const paint = [0.24, 0.4, 0.012];
const rubber = [0.62, 0.05, 0.008];
const chrome = [0.22, 0.75, 0.004];
const gloss = [0.06, 0.3, 0];

function build(ctx) {
  const m = ctx.mesh;
  // round things get fewer segments on the lighter quality settings
  const lod = (n, min = 4) => Math.max(min, Math.round(n / ctx.q.voxel ** 2));
  const box = (w, h, d, r, pos, bone, color, surf = paint, rot = [0, 0, 0], seg = 3) => m.addGeometry(new RoundedBoxGeometry(w, h, d, lod(seg, 1), r), { matrix: xf(pos, rot), bone, color, surf });
  const cyl = (rt, rb, h, pos, bone, color, surf = chrome, rot = [0, 0, 0], seg = 28, open = false) => m.addGeometry(new THREE.CylinderGeometry(rt, rb, h, lod(seg, 8), 1, open), { matrix: xf(pos, rot), bone, color, surf });
  const ball = (r, pos, bone, color, surf = chrome, seg = 16) => m.addGeometry(new THREE.SphereGeometry(r, lod(seg, 6), lod(seg * 0.75, 5)), { matrix: xf(pos), bone, color, surf });
  const torus = (r, t, pos, bone, color, surf = chrome, rot = [90, 0, 0], seg = 32) => m.addGeometry(new THREE.TorusGeometry(r, t, lod(9, 5), lod(seg, 12)), { matrix: xf(pos, rot), bone, color, surf });
  const tube = (pts, radius, bone, color, surf, { radial = 10, segments = 20, colorFn = null } = {}) => m.addTube(pts.map(V), { radius: typeof radius === 'function' ? radius : () => radius, radial: lod(radial, 5), segments: lod(segments, 5), color, colorFn, surf, skin: typeof bone === 'function' ? bone : () => bone });

  // ---- motor housing and pelvis ----
  box(7.4, 3.6, 5.6, 1.3, [0, 8.4, -0.3], 'hips', BLACK, rubber);
  box(8.0, 2.4, 6.2, 1.0, [0, 10.6, -0.2], 'spine', RED);
  torus(3.55, 0.28, [0, 11.9, -0.1], 'spine', CHROME);
  for (let i = -3; i <= 3; i++) box(0.42, 1.25, 0.3, 0.12, [i * 0.78, 10.5, 2.92], 'spine', BLACK, rubber);
  box(4.2, 1.5, 0.5, 0.2, [0, 8.6, 2.55], 'hips', YELLOW, [0.3, 0.2, 0.12]);
  for (let i = -2; i <= 2; i++) box(0.36, 1.5, 0.1, 0.04, [i * 0.86, 8.6, 2.82], 'hips', BLACK, rubber, [0, 0, -32]);

  // ---- canister: rings, cyclone core, debris, glass ----
  cyl(3.85, 3.6, 0.7, [0, 12.35, -0.1], 'chest', CHROME);
  cyl(3.7, 3.95, 0.75, [0, 17.5, -0.1], 'chest', CHROME);
  torus(3.92, 0.2, [0, 12.75, -0.1], 'chest', GLOW, [0.3, 0.1, 0.6]);
  torus(3.92, 0.2, [0, 17.05, -0.1], 'chest', GLOW, [0.3, 0.1, 0.6]);
  cyl(0.55, 1.7, 3.8, [0, 15.0, -0.1], 'fan', STEEL);
  cyl(0.5, 0.5, 4.7, [0, 14.9, -0.1], 'fan', CHROME);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2;
    box(1.9, 0.18, 0.75, 0.06, [Math.cos(a) * 1.15, 13.25, -0.1 + Math.sin(a) * 1.15], 'fan', CHROME, chrome, [24, (-a * 180) / PI, 0], 2);
  }
  const rand = rng(17);
  const junk = [0xd9b98a, 0x6f5a48, 0xe8e2d0, 0x1c1a20, 0x1c1a20, 0x4a90d9, 0x6fbf4a, 0xff9a2a, 0xc9c9c9, 0xfafafa];
  const bits = Math.round(130 * ctx.q.tufts);
  for (let i = 0; i < bits; i++) {
    const a = i * 2.4 + rand(), y = 12.9 + Math.pow(i / bits, 1.4) * 4 + rand() * 0.35;
    const r = 1.7 + rand() * 1.55;
    const pos = [Math.cos(a) * r, y, -0.1 + Math.sin(a) * r];
    const s = 0.14 + rand() * 0.34 * (y < 14 ? 1.6 : 0.8);
    const g = i % 3 === 0 ? new THREE.TetrahedronGeometry(s * 1.3) : i % 3 === 1 ? new THREE.BoxGeometry(s * 1.7, s * 0.7, s) : new THREE.IcosahedronGeometry(s, 0);
    m.addGeometry(g.index ? g.toNonIndexed() : g, { matrix: xf(pos, [rand() * 360, rand() * 360, rand() * 360]), bone: 'debris', color: junk[i % junk.length], surf: [0.8, 0, 0.035] });
  }
  // tumbleweeds of pet fur, a sock and a squeaky bone
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7;
    ball(0.45 + rand() * 0.4, [Math.cos(a) * 2.4, 12.95 + rand() * 0.5, -0.1 + Math.sin(a) * 2.4], 'debris', i % 2 ? 0x141218 : 0xcfc6bc, [0.95, 0, 0.04], 8);
  }
  tube([[2.3, 14.0, 1.2], [2.7, 14.7, 0.6], [3.0, 14.8, -0.2]], 0.32, 'debris', 0xf4f0e0, [0.5, 0, 0.1], { radial: 6, segments: 6 });
  for (const e of [[2.3, 14.0, 1.2], [3.0, 14.8, -0.2]]) { ball(0.45, [e[0] - 0.12, e[1] + 0.22, e[2]], 'debris', 0xf4f0e0, [0.5, 0, 0.1], 8); ball(0.45, [e[0] + 0.14, e[1] - 0.18, e[2]], 'debris', 0xf4f0e0, [0.5, 0, 0.1], 8); }
  ctx.glass.addGeometry(new THREE.CylinderGeometry(3.7, 3.55, 4.8, 36, 1, true), { matrix: xf([0, 14.9, -0.1]), bone: 'chest', color: 0x9fd8ff, surf: [0.05, 0.2, 0.02] });
  // highlight strips so the glass reads even without reflections
  for (const a of [0.55, 0.75, -0.95]) box(a === 0.75 ? 0.12 : 0.3, 4.1, 0.04, 0.02, [Math.sin(a) * 3.73, 14.95, -0.1 + Math.cos(a) * 3.73], 'chest', 0xeafaff, [0.1, 0, 0.18], [0, (a * 180) / PI, 0], 1);

  // ---- back spine, shoulders, collar ----
  box(3.6, 9.6, 2.0, 0.8, [0, 15.0, -3.85], 'chest', RED);
  box(1.0, 7.4, 0.35, 0.15, [0, 15.0, -4.95], 'chest', BLACK, rubber);
  box(10.6, 1.7, 3.6, 0.75, [0, 18.35, -0.7], 'chest', RED);
  box(5.2, 0.9, 4.4, 0.4, [0, 19.2, -0.3], 'chest', BLACK, rubber);
  for (const [, s] of SIDES) {
    ball(1.75, [s * 5.35, 16.9, -0.1], 'chest', CHROME);
    torus(1.55, 0.3, [s * 4.6, 17.0, -0.1], 'chest', BLACK, rubber, [0, 90, s * 0]);
    box(2.9, 1.5, 3.3, 0.65, [s * 5.6, 18.6, -0.2], 'chest', RED, paint, [0, 0, -s * 14]);
  }
  cyl(1.35, 1.6, 2.0, [0, 20.0, -0.2], 'neck', RUBBER, rubber);
  for (const y of [19.6, 20.15, 20.7]) torus(1.45, 0.22, [0, y, -0.2], 'neck', BLACK, rubber);

  // ---- head: motor cap, visor, intake mouth, handle ----
  box(7.4, 3.9, 5.4, 1.5, [0, 23.35, 0.0], 'head', RED, paint, [0, 0, 0], 5);
  box(7.0, 1.35, 3.6, 0.5, [0, 21.45, -0.7], 'head', BLACK, rubber);
  box(6.3, 2.35, 0.7, 0.33, [0, 23.3, 2.68], 'head', 0x07070b, gloss);
  box(6.7, 0.34, 0.55, 0.15, [0, 24.65, 2.75], 'head', CHROME, chrome, [10, 0, 0]);
  box(1.2, 0.5, 5.0, 0.2, [0, 25.28, -0.05], 'head', CHROME, chrome);
  for (const [, s] of SIDES) {
    cyl(1.15, 1.15, 0.7, [s * 3.8, 23.1, -0.2], 'head', CHROME, chrome, [0, 0, 90]);
    cyl(0.62, 0.62, 0.85, [s * 3.88, 23.1, -0.2], 'head', GLOW, [0.3, 0.1, 0.9], [0, 0, 90], 18);
    for (let i = 0; i < 3; i++) box(0.3, 0.2, 2.2, 0.08, [s * 3.72, 24.55 - i * 0.42, -0.4], 'head', BLACK, rubber);
    // handle
    tube([[s * 2.3, 24.2, -1.9], [s * 2.5, 26.0, -2.7], [s * 2.1, 27.2, -2.6], [s * 0.9, 27.55, -2.5]], 0.46, 'head', CHROME, chrome, { segments: 18 });
    ball(0.66, [s * 2.3, 24.35, -1.9], 'head', BLACK, rubber, 10);
  }
  tube([[-1.3, 27.55, -2.5], [0, 27.62, -2.5], [1.3, 27.55, -2.5]], 0.72, 'head', RUBBER, rubber, { segments: 6 });
  // siren
  cyl(0.62, 0.75, 0.4, [0, 25.55, -0.6], 'head', CHROME);
  ball(0.55, [0, 25.9, -0.6], 'beacon', 0xffb020, [0.15, 0.1, 1.1], 12);
  box(1.5, 0.16, 0.16, 0.05, [0, 25.95, -0.6], 'beacon', 0xfff2c0, [0.2, 0, 1.4], [0, 0, 0], 1);

  // LED eyes on their own bones so they can squint, glare and go X
  for (const [suf, s] of SIDES) {
    box(1.75, 1.15, 0.3, 0.5, [s * 1.45, 23.3, 3.12], 'eye' + suf, GLOW, [0.2, 0, 0.95]);
    box(0.5, 0.36, 0.1, 0.17, [s * 1.45 - 0.35, 23.55, 3.3], 'eye' + suf, 0xffd0d8, [0.2, 0, 1.1]);
    const x = s > 0 ? 'xL' : 'xR';
    for (const a of [45, -45]) box(1.9, 0.34, 0.22, 0.1, [s * 1.45, 23.3, 3.5], x, GLOW, [0.2, 0, 1.2], [0, 0, a]);
  }
  // little equaliser between the eyes
  for (let i = -1; i <= 1; i++) box(0.14, 0.45 + (i === 0 ? 0.35 : 0), 0.1, 0.04, [i * 0.25, 22.65, 3.08], 'head', 0x39e6ff, [0.2, 0, 1], [0, 0, 0], 1);

  // intake: dark throat, upper comb, brush roll, hinged lower lip
  box(5.6, 1.9, 1.6, 0.4, [0, 20.85, 1.6], 'head', 0x050507, [0.9, 0, 0]);
  box(6.6, 0.75, 2.6, 0.32, [0, 21.9, 2.6], 'head', RED_DARK, paint);
  for (const [, s] of SIDES) box(0.7, 2.0, 2.3, 0.3, [s * 3.05, 20.75, 2.55], 'head', RED, paint);
  for (let i = 0; i < 9; i++) m.addGeometry(new THREE.ConeGeometry(0.27, 0.85, 4), { matrix: xf([(i - 4) * 0.62, 21.18, 3.6], [180, 45, 0]), bone: 'head', color: CHROME, surf: chrome });
  cyl(0.62, 0.62, 5.3, [0, 20.45, 2.75], 'brush', RUBBER, rubber, [0, 0, 90], 18);
  for (let k = 0; k < 4; k++) {
    const pts = [];
    for (let i = 0; i <= 16; i++) {
      const u = i / 16, a = u * PI * 1.3 + (k * PI) / 2;
      pts.push([(u - 0.5) * 5.2, 20.45 + Math.cos(a) * 0.72, 2.75 + Math.sin(a) * 0.72]);
    }
    tube(pts, 0.15, 'brush', k % 2 ? 0xfdfdfd : GLOW, [0.6, 0, 0.2], { radial: 5, segments: 24 });
  }
  box(6.0, 0.8, 2.6, 0.34, [0, 19.3, 2.55], 'jaw', CHROME, chrome);
  box(5.6, 0.5, 0.5, 0.2, [0, 19.2, 3.85], 'jaw', BLACK, rubber);
  for (let i = 0; i < 8; i++) m.addGeometry(new THREE.ConeGeometry(0.28, 0.9, 4), { matrix: xf([(i - 3.5) * 0.66, 19.95, 3.55], [0, 45, 0]), bone: 'jaw', color: CHROME, surf: chrome });

  // ---- hose arms and nozzle hands ----
  for (const [suf, s] of SIDES) {
    const A = RIG.arm;
    const ua = 'ua' + suf, fa = 'fa' + suf, ha = 'ha' + suf, cl = 'cl' + suf;
    const path = [mirror(A.ua, s), [s * 7.45, 15.6, -0.15], mirror(A.fa, s), [s * 9.45, 11.5, 0.85], mirror(A.ha, s)];
    const skin = (t) => {
      if (t < 0.36) return ua;
      if (t < 0.64) { const w = smooth(0.36, 0.64, t); return [[ua, 1 - w], [fa, w]]; }
      if (t < 0.9) return fa;
      const w = smooth(0.9, 1, t);
      return [[fa, 1 - w], [ha, w]];
    };
    tube(path, (t) => 1.02 + 0.26 * Math.pow(Math.abs(Math.sin(t * 17 * PI)), 0.6), skin, RUBBER, rubber, { radial: 16, segments: 110, colorFn: (p, t, c) => c.set(Math.abs(Math.sin(t * 17 * PI)) > 0.6 ? 0x3a3a46 : 0x15151b) });
    torus(1.25, 0.34, mirror([8.8, 13.2, 0.1], s), fa, CHROME, chrome, [90, 0, s * 14]);

    // wrist cuff, then the two nozzle jaws
    const at = (x, y, z) => [s * x, y, z];
    cyl(1.3, 1.55, 1.7, at(9.65, 9.45, 2.1), ha, CHROME, chrome, [52, 0, 0], 20);
    box(3.3, 1.35, 2.3, 0.55, at(9.75, 8.55, 3.2), ha, RED);
    box(4.4, 0.75, 2.6, 0.32, at(9.85, 7.75, 4.9), ha, BLACK, rubber);
    box(3.3, 1.0, 2.0, 0.42, at(9.75, 9.95, 3.55), cl, RED);
    box(4.4, 0.7, 2.5, 0.3, at(9.85, 9.45, 5.1), cl, BLACK, rubber);
    for (let i = 0; i < 7; i++) {
      const x = 9.85 + (i - 3) * 0.6;
      m.addGeometry(new THREE.ConeGeometry(0.26, 1.0, 4), { matrix: xf(at(x, 8.35, 5.9), [0, 45, 0]), bone: ha, color: CHROME, surf: chrome });
      m.addGeometry(new THREE.ConeGeometry(0.26, 1.0, 4), { matrix: xf(at(x, 8.85, 6.0), [180, 45, 0]), bone: cl, color: CHROME, surf: chrome });
    }
    box(1.9, 0.22, 0.14, 0.05, at(9.8, 10.5, 4.1), cl, GLOW, [0.2, 0, 1.0], [0, 0, 0], 1);
  }

  // ---- legs and treads ----
  for (const [suf, s] of SIDES) {
    const L = RIG.leg;
    const th = 'th' + suf, sh = 'sh' + suf, mt = 'mt' + suf, ft = 'ft' + suf;
    const seg = (a, b, r0, r1, bone, color, surf) => {
      const va = V(mirror(a, s)), vb = V(mirror(b, s));
      const d = vb.clone().sub(va);
      const mid = va.clone().addScaledVector(d, 0.5);
      m.addGeometry(new THREE.CylinderGeometry(r1, r0, d.length(), 18), { matrix: along(mid.toArray(), d.normalize().toArray()), bone, color, surf });
    };
    ball(1.9, mirror(L.th, s), th, BLACK, rubber);
    seg(L.th, L.sh, 1.75, 1.45, th, RED, paint);
    ball(1.55, mirror(L.sh, s), sh, CHROME);
    seg(L.sh, L.mt, 1.15, 0.95, sh, CHROME, chrome);
    seg([3.8, 4.6, 0.85], [3.8, 3.3, -0.1], 1.6, 1.5, sh, RED, paint);
    ball(1.2, mirror(L.mt, s), mt, BLACK, rubber);
    seg(L.mt, L.ft, 1.0, 1.15, mt, STEEL, chrome);
    // foot: a little tank tread under a red fender
    const fx = s * 4.1;
    box(3.6, 1.55, 5.6, 0.76, [fx, 0.8, 1.0], ft, BLACK, rubber);
    box(3.9, 0.8, 4.4, 0.36, [fx, 1.85, 0.9], ft, RED);
    for (let i = 0; i < 3; i++) {
      cyl(0.56, 0.56, 3.8, [fx, 0.75, -0.7 + i * 1.7], ft, STEEL, chrome, [0, 0, 90], 14);
      cyl(0.24, 0.24, 3.95, [fx, 0.75, -0.7 + i * 1.7], ft, YELLOW, [0.3, 0.3, 0.2], [0, 0, 90], 10);
    }
    for (let i = 0; i < 8; i++) box(3.75, 0.2, 0.34, 0.08, [fx, 1.6, -1.45 + i * 0.7], ft, RUBBER, rubber, [0, 0, 0], 1);
    box(1.5, 0.5, 0.2, 0.08, [fx, 1.9, 3.15], ft, 0xfff4c8, [0.1, 0, 0.55], [0, 0, 0], 1);
  }

  // ---- power cord and plug ----
  const cord = [[0, 9.6, -3.0], ...RIG.tail, PLUG];
  const n = RIG.tail.length;
  tube(cord, 0.46, (t) => {
    const f = Math.min(n - 0.001, Math.max(0, t * (cord.length - 1) - 1));
    const i = Math.floor(f), w = f - i;
    return i >= n - 1 ? 'tail' + (n - 1) : [['tail' + i, 1 - w], ['tail' + (i + 1), w]];
  }, BLACK, rubber, { radial: 9, segments: 60 });
  const last = 'tail' + (n - 1);
  box(2.2, 1.5, 2.2, 0.55, [0, 0.8, -16.2], last, BLACK, rubber);
  torus(0.6, 0.2, [0, 0.75, -15.0], last, YELLOW, [0.4, 0.2, 0.2], [0, 0, 0], 16);
  for (const [, s] of SIDES) box(0.28, 0.62, 1.5, 0.1, [s * 0.55, 0.8, -17.8], last, 0xf0d890, chrome);
}

const _q = new THREE.Quaternion();
const _e = new THREE.Euler();

export default {
  id: 'sucktron',
  height: H,
  radius: 8,
  skeleton: makeSkeleton(RIG),
  build,
  pincers: true,
  handFloor: 0.1,
  tailClear: 0.6,
  tailEnd: [0, 0.8, -18.2],
  jawMax: 0.55,
  material: { pattern: 'metal', bump: 0, rim: 0xff6a80, rimStrength: 0.24, rimPower: 3.0, fill: 0x20222e, ground: 0x0c0a0e },
  glass: { pattern: 'none', bump: 0, rim: 0xaee4ff, rimStrength: 0.7, rimPower: 2.0, fill: 0x101c2c, ground: 0x081018, opacity: 0.2 },
  eyes: { glow: 0.5 },
  stance: {
    hy: -0.02, alx: 0.26, aly: -0.6, alz: 0.4, arx: 0.26, ary: -0.62, arz: 0.36, flx: 0.06, frx: 0.06,
    crx: 0.03, cry: 0, ery: 0, eyes: 1, glare: 0.7, cll: 0.35, clr: 0.35, tamp: 0.22, tspd: 1.6, tup: 0,
  },
  gait: { run: 'lean', stride: 0.22, lift: 0.17, bob: 0.012, armSwing: 0.2 },
  sockets: {
    mouth: ['head', [0, 20.4, 4.2]], eyes: ['head', [0, 23.3, 3.6]], head: ['head', [0, 23.4, 0]],
    chest: ['chest', [0, 15, 4]], handL: ['haL', [9.8, 8.5, 5.8]], handR: ['haR', [-9.8, 8.5, 5.8]],
    footL: ['ftL', [4.1, 0.3, 1]], footR: ['ftR', [-4.1, 0.3, 1]], tail: ['tail6', PLUG],
  },
  animate(rig, p, ctx) {
    const b = rig.b, anim = ctx.anim, t = ctx.t;
    const power = anim === 'special' || anim === 'ultimate' || anim === 'rage';
    const dead = anim === 'defeat' ? smooth(0.45, 0.6, t) : 0;
    ctx.spin = (ctx.spin ?? 0) + ((power ? 28 : anim === 'defeat' ? Math.max(0, 1 - t) * 4 : 5) - (ctx.spin ?? 0)) * Math.min(1, ctx.dt * 4);
    ctx.brushA = (ctx.brushA ?? 0) + ctx.spin * 1.4 * ctx.dt;
    ctx.fanA = (ctx.fanA ?? 0) + ctx.spin * ctx.dt;
    b.brush.quaternion.setFromEuler(_e.set(ctx.brushA, 0, 0));
    b.fan.quaternion.setFromEuler(_e.set(0, ctx.fanA, 0));
    b.debris.quaternion.setFromEuler(_e.set(0, -ctx.fanA * 0.45, 0));
    b.debris.position.y = rig.local.debris.y + Math.sin(ctx.time * 7) * 0.12 * (power ? 3 : 1);
    b.beacon.quaternion.setFromEuler(_e.set(0, ctx.time * (power ? 14 : 2.5), 0));

    // LED eyes: squint with the lids value, slant with the glare
    const open = Math.max(0.1, Math.min(1.3, p[P.eyes] * (1 - ctx.blink)));
    for (const [suf, s] of SIDES) {
      const eye = b['eye' + suf], x = b[suf === 'L' ? 'xL' : 'xR'];
      eye.scale.set(1 - dead, open * (1 - dead) + 0.001, 1 - dead);
      eye.quaternion.setFromEuler(_e.set(0, 0, s * p[P.glare] * 0.3));
      x.scale.setScalar(Math.max(0.001, dead));
    }
    // taunting, he spins his whole head round
    if (anim === 'taunt' && t > 0.2 && t < 0.62) {
      const u = (t - 0.2) / 0.42;
      b.neck.quaternion.multiply(_q.setFromEuler(_e.set(0, u * u * (3 - 2 * u) * PI * 2, 0)));
    }
  },
  clips(lib) {
    const { P: K, stance, loop, shot } = lib;
    // robots hold, then snap to the next position
    const snap = (x) => { const f = Math.floor(x), u = x - f; return f + smooth(0.72, 1, u); };
    loop('idle', (p, t, time, st) => {
      p.set(stance);
      const s = snap(time * 0.6 + st.seed);
      p[K.ery] += Math.sin(s * 2.3) * 0.45;
      p[K.cry] += Math.sin(s * 1.1) * 0.08;
      p[K.hy] += Math.sin(time * 9) * 0.0018;
      p[K.aly] += Math.sin(time * 1.8) * 0.02; p[K.ary] += Math.sin(time * 1.8 + 1) * 0.02;
      const c = (time + st.seed) % 4.5;
      const bite = c < 0.8 ? Math.abs(Math.sin((c / 0.4) * PI)) : 0;
      p[K.cll] += bite * 0.6; p[K.clr] += bite * 0.6;
      p[K.jaw] = 0.08 + bite * 0.2;
    });

    const open = { alx: 0.75, aly: 0.0, alz: 0.3, arx: 0.75, ary: 0.0, arz: 0.3, cll: 1, clr: 1, jaw: 0.9, glare: 1, cry: 0, ery: 0, crx: -0.18, erx: -0.14, glow: 0.8 };
    shot('taunt', [
      [0, {}],
      [0.18, { alx: 0.6, aly: 0.45, alz: 0.3, arx: 0.6, ary: 0.45, arz: 0.3, cll: 1, clr: 1 }, 'out'],
      [0.62, { alx: 0.6, aly: 0.45, alz: 0.3, arx: 0.6, ary: 0.45, arz: 0.3, cll: 0, clr: 0 }],
      [0.7, open, 'back'],
      [0.85, open],
      [1, {}],
    ], (p, t, time) => { if (t > 0.2 && t < 0.62) { const c = Math.sin(time * 16) > 0 ? 1 : 0; p[K.cll] = c; p[K.clr] = 1 - c; } });

    loop('victory', (p, t, time) => {
      p.set(stance);
      const beat = snap(time * 2.4);
      const n = Math.floor(beat) % 4, f = beat - Math.floor(beat);
      const poses = [[0.6, 0.55, 0.2, 0.55, -0.5, 0.4], [0.75, 0.0, 0.3, 0.75, 0.0, 0.3], [0.55, -0.5, 0.4, 0.6, 0.55, 0.2], [0.2, 0.3, 0.7, 0.2, 0.3, 0.7]];
      const a = poses[n], b = poses[(n + 1) % 4];
      [K.alx, K.aly, K.alz, K.arx, K.ary, K.arz].forEach((k, i) => { p[k] = lerp(a[i], b[i], f); });
      p[K.cry] = Math.sin((beat * PI) / 2) * 0.35; p[K.ery] = -p[K.cry] * 1.6;
      p[K.bx] = Math.sin((beat * PI) / 2) * 0.05;
      p[K.fly] = n % 2 === 0 ? (1 - f) * 0.1 : 0; p[K.fry] = n % 2 === 1 ? (1 - f) * 0.1 : 0;
      p[K.cll] = n % 2; p[K.clr] = 1 - (n % 2); p[K.glare] = -0.6; p[K.eyes] = 0.55; p[K.glow] = 0.3 + (1 - f) * 0.5;
      p[K.jaw] = f * 0.6; p[K.tamp] = 0.5; p[K.tspd] = 6;
    });

    // boot-up
    const off = { hy: -0.16, hrx: 0.2, crx: 0.5, erx: 0.55, alx: 0.12, aly: -0.9, alz: 0.3, arx: 0.12, ary: -0.9, arz: 0.3, eyes: 0, glare: 0, cll: 0, clr: 0, tamp: 0 };
    shot('intro', [
      [0, off],
      [0.18, off],
      [0.22, { ...off, eyes: 1 }],
      [0.26, { ...off, eyes: 0 }],
      [0.32, { ...off, eyes: 1, glow: 0.6 }],
      [0.55, { eyes: 1, erx: -0.1 }, 'back'],
      [0.66, open, 'back'],
      [0.86, open],
      [1, {}],
    ], (p, t) => { if (t > 0.62 && t < 0.86) p[K.shake] = 0.6; });

    // Vacuum: feet braced, head down, maw wide, arms swept back
    const suck = { hy: -0.1, hrx: 0.1, crx: 0.22, erx: -0.14, hz: 0.04, alx: 0.6, aly: -0.45, alz: -0.25, arx: 0.6, ary: -0.45, arz: -0.25, jaw: 1.25, glow: 1, glare: 1, cll: 1, clr: 1, cry: 0, ery: 0, flx: 0.13, frx: 0.13, flz: 0.2, frz: -0.2, eyes: 1.1 };
    shot('special', [
      [0, {}],
      [0.24, { crx: -0.28, erx: -0.2, hz: -0.04, alx: 0.3, aly: -0.2, alz: 0.6, arx: 0.3, ary: -0.2, arz: 0.6, jaw: 0, cll: 0, clr: 0, glow: 0.5 }, 'out'],
      [0.35, suck, 'out3'],
      [0.85, suck],
      [1, {}],
    ], (p, t, time) => { if (t > 0.35 && t < 0.85) { p[K.shake] = 0.75; p[K.crz] += Math.sin(time * 23) * 0.02; } });

    // Deep Clean: fold up and spool, then plant and fire the works
    const beam = { hy: -0.12, hrx: -0.04, crx: -0.06, erx: 0.02, hz: -0.03, alx: 0.82, aly: -0.12, alz: 0.14, arx: 0.82, ary: -0.12, arz: 0.14, jaw: 1.3, glow: 1, glare: 1, cll: 1, clr: 1, cry: 0, ery: 0, flx: 0.19, frx: 0.19, flz: 0.18, frz: -0.24, eyes: 1.2 };
    shot('ultimate', [
      [0, {}],
      [0.26, { hy: -0.18, crx: 0.45, erx: 0.3, alx: -0.2, aly: -0.25, alz: 0.55, arx: -0.2, ary: -0.35, arz: 0.55, glow: 0.8, glare: 1, cry: 0, ery: 0, shake: 0.7, cll: 0, clr: 0, eyes: 0.35, jaw: 0 }],
      [0.36, beam, 'back'],
      [0.85, beam],
      [0.93, { crx: 0.2, erx: 0.3, eyes: 0.4, jaw: 0.3 }],
      [1, {}],
    ], (p, t, time) => { if (t > 0.36 && t < 0.85) { p[K.shake] = 1; p[K.hz] += Math.sin(time * 31) * 0.006; } });
  },
};
