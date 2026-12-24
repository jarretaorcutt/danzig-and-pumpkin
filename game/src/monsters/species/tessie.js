// TAHOE TESSIE: the lake's serpent. Long S-neck, finned crest, head frills, wet teal scales, cream belly.
import * as THREE from 'three';
import { Clay } from '../lib/sdf.js';
import { addSkinned, addStamped, addEyes, addLids, addFin, pawClay, pawMatrix, makeSkeleton, limbJoints, mirror, SIDES, add3, V } from './common.js';
import { fbm, noise3, smooth, lerp } from '../lib/noise.js';

const H = 29;
const HC = [0, 25.6, 2.9];
const h = (x, y, z) => add3(HC, [x, y, z]);

const RIG = {
  hips: [0, 9.6, -1.2], spine: [0, 12.0, -0.7], chest: [0, 14.4, 0],
  necks: [[0, 16.8, 0.5], [0, 19.6, 1.35], [0, 22.4, 1.55]], head: [0, 24.6, 1.8],
  jaw: h(0, -1.0, 0.0), tongue: h(0, -1.45, 1.2),
  ear: h(1.8, 0.2, -0.8), ear2: h(3.2, 0.5, -1.9),
  eye: h(1.45, 0.62, 1.15),
  arm: { ua: [3.0, 15.4, 0.3], fa: [6.1, 13.0, 0.4], ha: [7.4, 10.6, 2.1], cl: [7.9, 9.6, 3.0] },
  leg: { th: [2.9, 9.0, -1.0], sh: [4.0, 5.6, 1.1], mt: [4.2, 2.6, -1.0], ft: [4.3, 1.15, 0.7] },
  tail: [[0, 9.0, -3.8], [0, 7.2, -6.2], [0, 5.3, -8.4], [0, 3.6, -10.7], [0, 2.4, -13.2], [0, 1.8, -15.8], [0, 1.7, -18.2], [0, 2.1, -20.4]],
};
const TAIL_END = [0, 3.0, -22.6];

const C = (hex) => new THREE.Color(hex);
const TEAL = C(0x1d8f86);
const DEEP = C(0x0c4a58);
const AQUA = C(0x49d6c4);
const BELLY = C(0xd9e2b4);
const BELLY_DARK = C(0x9fae7c);
const FIN = C(0x136a7a);
const FIN_EDGE = C(0x7cf0dc);
const MOUTH = C(0x5a1438);
const HORN = C(0xd8cfae);

function headClay() {
  const c = new Clay();
  const o = (extra) => ({ bone: 'head', k: 0.7, ...extra });
  c.ellipsoid(HC, [2.25, 2.0, 2.45], o());
  c.cone(h(0, -0.1, 1.2), h(0, -0.5, 3.9), 1.55, 0.98, o({ k: 1.0 }));
  c.ellipsoid(h(0, -0.48, 4.05), [1.28, 0.86, 1.05], o({ k: 0.6 }));
  for (const [, s] of SIDES) {
    c.ellipsoid(h(s * 1.28, 1.36, 0.95), [0.82, 0.55, 1.45], o({ rot: [12, -s * 14, s * 10], k: 0.55 }));
    c.sphere(h(s * 0.55, 0.22, 4.55), 0.4, o({ k: 0.35 }));
    c.ellipsoid(h(s * 1.35, -0.7, 0.2), [1.05, 1.1, 1.3], o({ k: 0.8 }));
    c.sphere(h(s * 1.6, 0.6, 1.58), 0.8, o({ sub: true, k: 0.25 }));
  }
  c.cone(h(0, -0.7, -0.9), [0, 22.6, 1.5], 1.55, 1.5, { bone: 'neck3', k: 1.0 });
  c.ellipsoid(h(0, -1.6, 2.8), [1.12, 0.58, 2.35], o({ sub: true, k: 0.2 }));
  return c;
}

function jawClay() {
  const c = new Clay();
  const o = (extra) => ({ bone: 'jaw', k: 0.45, ...extra });
  c.ellipsoid(h(0, -1.56, 2.1), [1.18, 0.55, 2.25], o());
  c.sphere(h(0, -1.42, 3.95), 0.6, o({ k: 0.6 }));
  c.ellipsoid(h(0, -1.6, 0.6), [1.35, 0.8, 1.1], o({ k: 0.7 }));
  c.ellipsoid(h(0, -1.02, 2.6), [0.85, 0.42, 2.0], o({ sub: true, k: 0.2 }));
  return c;
}

function bodyClay() {
  const c = new Clay();
  c.ellipsoid([0, 9.7, -1.2], [3.6, 3.0, 3.6], { bone: 'hips', k: 1.6 });
  c.ellipsoid([0, 12.0, -0.45], [3.55, 3.4, 3.1], { bone: 'spine', k: 1.6 });
  c.ellipsoid([0, 14.5, 0.15], [3.35, 2.9, 2.7], { bone: 'chest', k: 1.5 });
  c.cone([0, 15.2, 0.2], [0, 19.6, 1.35], 2.5, 1.65, { bone: 'neck', k: 1.3 });
  c.cone([0, 19.6, 1.35], [0, 22.4, 1.55], 1.65, 1.42, { bone: 'neck2', k: 0.6 });
  c.cone([0, 22.4, 1.55], [0, 24.6, 1.9], 1.42, 1.45, { bone: 'neck3', k: 0.6 });
  for (const [suf, s] of SIDES) {
    const m = (p) => mirror(p, s);
    const arm = { g: 'arm' + suf }, leg = { g: 'leg' + suf };
    const A = RIG.arm, L = RIG.leg;
    c.sphere(m([2.7, 15.0, 0.1]), 1.75, { bone: 'chest', k: 1.2 });
    c.cone(m(A.ua), m(A.fa), 1.35, 0.95, { bone: 'ua' + suf, k: 0.55, ...arm });
    c.cone(m(A.fa), m(A.ha), 1.0, 0.82, { bone: 'fa' + suf, k: 0.45, ...arm });
    c.cone(m(L.th), m(L.sh), 2.65, 1.55, { bone: 'th' + suf, k: 0.9, ...leg });
    c.cone(m(L.sh), m(L.mt), 1.5, 1.08, { bone: 'sh' + suf, k: 0.6, ...leg });
    c.cone(m(L.mt), m([4.3, 1.3, 0.55]), 1.1, 1.25, { bone: 'mt' + suf, k: 0.45, ...leg });
  }
  // thick tail
  const pts = [[0, 9.4, -2.4], ...RIG.tail.slice(1), TAIL_END];
  const radii = [3.0, 2.45, 1.95, 1.55, 1.2, 0.95, 0.72, 0.52, 0.22];
  for (let i = 0; i < pts.length - 1; i++) c.cone(pts[i], pts[i + 1], radii[i], radii[i + 1], { bone: 'tail' + i, k: 0.7, g: 'tail' });
  return c;
}

const tmp = new THREE.Color();

function scaleSkin(color, x, y, z, ny, nz) {
  const n = fbm(x * 0.45, y * 0.45, z * 0.45);
  color.copy(TEAL);
  // darker down the back, with soft aqua mottling
  color.lerp(DEEP, smooth(0.15, -0.75, nz) * 0.85 + smooth(0.45, 0.95, ny) * 0.45);
  const spot = noise3(x * 1.15 + 9, y * 1.15, z * 1.15);
  if (spot > 0.34) color.lerp(AQUA, smooth(0.34, 0.6, spot) * 0.7);
  if (n < 0) color.lerp(DEEP, -n * 0.5);
}

function belly(color, y, amount) {
  tmp.copy(BELLY);
  const band = Math.abs(((y * 0.95) % 1 + 1) % 1 - 0.5);
  if (band > 0.4) tmp.lerp(BELLY_DARK, 0.85);
  color.lerp(tmp, amount);
}

function headPaint(x, y, z, nx, ny, nz, color, surf) {
  scaleSkin(color, x, y, z, ny, nz);
  surf[0] = 0.3; surf[1] = 0.08; surf[2] = 0;
  const lx = x - HC[0], ly = y - HC[1], lz = z - HC[2];
  const under = smooth(-0.55, -1.15, ly + noise3(x * 2, y * 2, z * 2) * 0.18);
  color.lerp(BELLY, under * 0.85);
  const stripe = (1 - smooth(0.15, 0.55, Math.abs(lx))) * smooth(0.5, 1.2, ly);
  color.lerp(DEEP, stripe * 0.8);
  const eye = Math.hypot(Math.abs(lx) - 1.5, ly - 0.62, lz - 1.3);
  color.lerp(DEEP, (1 - smooth(0.7, 1.3, eye)) * 0.8);
  const m = Math.hypot(lx / 1.1, (ly + 1.55) / 0.62, (lz - 2.7) / 2.4);
  if (m < 1.14 && ny < -0.1) { color.copy(MOUTH); surf[0] = 0.3; surf[1] = 0; }
}

function jawPaint(x, y, z, nx, ny, nz, color, surf) {
  scaleSkin(color, x, y, z, ny, nz);
  surf[0] = 0.3; surf[1] = 0.08; surf[2] = 0;
  const ly = y - HC[1], lx = x - HC[0], lz = z - HC[2];
  color.lerp(BELLY, smooth(0.3, -0.5, ny) * 0.9);
  if (ny > 0.25 && ly > -1.9 && Math.abs(lx) < 0.95 && lz < 4.2 && lz > 0.6) { color.copy(MOUTH); surf[1] = 0; }
}

function bodyPaint(x, y, z, nx, ny, nz, color, surf) {
  scaleSkin(color, x, y, z, ny, nz);
  surf[0] = 0.3; surf[1] = 0.08; surf[2] = 0;
  const w = noise3(x * 1.3, y * 1.3, z * 1.3) * 0.25;
  // belly plates up the front of torso and throat, and under the tail
  if (z > -2.5) {
    const half = y > 17 ? 1.1 : lerp(2.6, 1.9, smooth(9, 17, y));
    const front = smooth(0.25, 0.55, nz) * smooth(half + 0.35, half - 0.35, Math.abs(x) + w);
    if (front > 0 && y > 6.5) belly(color, y, front);
  } else {
    const under = smooth(-0.25, -0.65, ny);
    if (under > 0) belly(color, z, under);
  }
}

function handClay() {
  const c = new Clay();
  c.ellipsoid([0, 0, 0.1], [1.25, 0.8, 1.3], { k: 0.5 });
  for (let i = -1; i <= 1; i++) {
    const tip = [i * 2.3, -0.3, 2.9 - Math.abs(i) * 0.55];
    c.cone([i * 0.55, 0, 0.5], tip, 0.62, 0.34, { k: 0.28 });
    c.sphere([i * 1.45, -0.12, 1.75 - Math.abs(i) * 0.3], 0.5, { k: 0.2 });
  }
  return c;
}

function buildHead(ctx) {
  // teeth
  const tooth = (at, dir, len, r, bone) => {
    const a = V(at), d = V(dir).normalize();
    ctx.mesh.addTube([a, a.clone().addScaledVector(d, len * 0.55), a.clone().addScaledVector(d, len).add(new THREE.Vector3(0, 0, -0.1))], { radius: (t) => r * (1 - t * 0.93), radial: 5, segments: 4, color: 0xf2eed8, surf: [0.2, 0, 0.05], skin: () => bone, capStart: false });
  };
  for (const [, s] of SIDES) {
    for (let i = 0; i < 6; i++) {
      const z = 4.4 - i * 0.52;
      const x = s * (0.72 + i * 0.07);
      tooth(h(x, -1.05 - i * 0.01, z), [s * 0.1, -1, 0], i === 1 ? 0.75 : 0.46, i === 1 ? 0.18 : 0.12, 'head');
      if (i > 0) tooth(h(x * 0.92, -1.3, z - 0.26), [s * 0.08, 1, 0], 0.34, 0.1, 'jaw');
    }
    // curved horns
    ctx.mesh.addTube([V(h(s * 1.0, 1.4, -0.3)), V(h(s * 1.45, 2.9, -1.0)), V(h(s * 1.55, 3.55, -2.3)), V(h(s * 1.35, 3.6, -3.4))], {
      radius: (t) => (0.55 - t * 0.48) * (1 + 0.1 * Math.sin(t * 34)), radial: 8, segments: 22, surf: [0.45, 0.05, 0], skin: () => 'head',
      colorFn: (p, t, c) => c.copy(HORN).lerp(DEEP, (1 - smooth(0.0, 0.35, t)) * 0.7),
    });
    // catfish barbels
    ctx.mesh.addTube([V(h(s * 1.05, -0.55, 4.35)), V(h(s * 2.6, -0.3, 4.9)), V(h(s * 3.7, -1.9, 4.4)), V(h(s * 4.0, -3.9, 3.9))], {
      radius: (t) => 0.2 * (1 - t * 0.88), radial: 5, segments: 16, surf: [0.3, 0, 0.12], skin: () => 'head',
      colorFn: (p, t, c) => c.copy(TEAL).lerp(FIN_EDGE, smooth(0.1, 0.9, t)),
    });
    // nostrils
    const n = new THREE.SphereGeometry(0.17, 8, 6);
    ctx.mesh.addGeometry(n, { matrix: new THREE.Matrix4().makeTranslation(...h(s * 0.58, 0.42, 4.84)), bone: 'head', color: 0x06181c, surf: [0.6, 0, 0] });
    // ear frills: a fan of membrane with ribs, on the ear bones so they flare and fold
    const root = V(h(s * 1.7, 0.1, -0.7));
    const tips = [h(s * 3.7, 2.55, -1.9), h(s * 4.45, 0.75, -2.2), h(s * 4.0, -1.1, -1.8), h(s * 2.75, -2.15, -0.9)].map(V);
    const edge = (u, out) => {
      const f = Math.min(2.999, u * 3), i = Math.floor(f), t = f - i;
      out.lerpVectors(tips[i], tips[i + 1], t);
      const sag = Math.sin(t * Math.PI) * 0.22;
      return out.lerp(root, sag);
    };
    const suf = s > 0 ? 'L' : 'R';
    ctx.mesh.addSheet({
      cols: 18, rows: 6, surf: [0.3, 0.1, 0.12], flip: s < 0,
      skin: (u, v) => [['ear' + suf, 1 - smooth(0.3, 0.9, v)], ['ear' + suf + '2', smooth(0.3, 0.9, v)]],
      front: (u, v, out) => { edge(u, out); out.lerpVectors(root, out.clone(), v); out.z += 0.09 * (1 - v); return out; },
      back: (u, v, out) => { edge(u, out); out.lerpVectors(root, out.clone(), v); out.z -= 0.09 * (1 - v); return out; },
      colorFront: (u, v, c) => c.copy(FIN).lerp(FIN_EDGE, smooth(0.55, 1, v)),
    });
    for (const tip of tips) {
      ctx.mesh.addTube([root, root.clone().lerp(tip, 0.55).add(new THREE.Vector3(0, 0, 0.14)), tip.clone().add(new THREE.Vector3(s * 0.25, 0, -0.1))], {
        radius: (t) => 0.2 * (1 - t * 0.85), radial: 5, segments: 8, color: HORN.getHex(), surf: [0.4, 0, 0.05], skin: (t) => (t < 0.55 ? 'ear' + suf : 'ear' + suf + '2'),
      });
    }
  }
  const tongue = new THREE.SphereGeometry(1, 14, 10);
  tongue.scale(0.6, 0.17, 1.9);
  ctx.mesh.addGeometry(tongue, { matrix: new THREE.Matrix4().makeTranslation(...h(0, -1.38, 2.3)), bone: 'tongue', color: 0x9c3a86, surf: [0.3, 0, 0.04] });
}

function buildCrest(ctx) {
  const back = [0, 0, -1];
  const node = (p, hgt, bone, up = back) => ({ p, up, h: hgt, bone });
  addFin(ctx, [
    node(h(0, 2.0, 0.9), 0.4, 'head', [0, 1, -0.2]),
    node(h(0, 1.8, -0.8), 2.0, 'head', [0, 0.85, -0.5]),
    node([0, 24.6, 0.55], 1.7, 'head', [0, 0.2, -1]),
    node([0, 22.3, 0.3], 1.7, 'neck3'),
    node([0, 19.6, -0.2], 1.9, 'neck2'),
    node([0, 17.0, -1.7], 2.3, 'neck', [0, 0.3, -1]),
    node([0, 14.4, -2.4], 2.9, 'chest', [0, 0.35, -1]),
    node([0, 12.0, -3.4], 2.9, 'spine', [0, 0.45, -1]),
    node([0, 10.8, -4.4], 2.4, 'hips', [0, 0.8, -0.6]),
  ], { spines: 11, colorBase: FIN, colorEdge: FIN_EDGE, glow: 0.14, spineColor: HORN });
  addFin(ctx, [
    node([0, 10.6, -4.6], 2.3, 'tail0', [0, 0.85, -0.55]),
    node([0, 8.3, -6.6], 1.9, 'tail1', [0, 0.8, -0.6]),
    node([0, 6.2, -9.0], 1.6, 'tail2', [0, 0.85, -0.5]),
    node([0, 4.4, -11.4], 1.3, 'tail3', [0, 0.9, -0.4]),
    node([0, 3.1, -13.9], 1.1, 'tail4', [0, 1, -0.2]),
    node([0, 2.4, -16.6], 1.0, 'tail5', [0, 1, -0.1]),
    node([0, 2.2, -19.0], 1.8, 'tail6', [0, 1, -0.25]),
    node([0, 2.6, -21.6], 2.6, 'tail7', [0, 0.8, -0.6]),
  ], { spines: 9, colorBase: FIN, colorEdge: FIN_EDGE, glow: 0.14, spineColor: HORN });
}

function build(ctx) {
  const joints = limbJoints(RIG, 1.0);
  addSkinned(ctx, bodyClay(), 0.37, bodyPaint, { joints, soft: 0.5 });
  addSkinned(ctx, headClay(), 0.2, headPaint, { soft: 0.5 });
  addSkinned(ctx, jawClay(), 0.17, jawPaint, { iterations: 0 });
  buildHead(ctx);
  buildCrest(ctx);

  const handDir = V(RIG.arm.ha).sub(V(RIG.arm.fa)).normalize();
  const hands = [], feet = [];
  for (const [suf, s] of SIDES) {
    const hd = [handDir.x * s, handDir.y, handDir.z];
    const hp = V(mirror(RIG.arm.ha, s)).addScaledVector(V(hd), 0.7).toArray();
    const hm = pawMatrix(hp, hd);
    hands.push({ matrix: hm, bone: 'ha' + suf });
    const fm = pawMatrix(mirror(RIG.leg.ft, s), [s * 0.22, 0, 1]);
    feet.push({ matrix: fm, bone: 'ft' + suf });
    // hands: long clawed fingers joined by webbing
    for (let i = -1; i <= 1; i++) {
      const tip = [i * 2.3, -0.3, 2.9 - Math.abs(i) * 0.55];
      const claw = [tip, [tip[0] + i * 0.3, -0.45, tip[2] + 0.85], [tip[0] + i * 0.4, -1.25, tip[2] + 1.25]].map((p) => V(p).applyMatrix4(hm));
      ctx.mesh.addTube(claw, { radius: (t) => 0.34 * (1 - t * 0.93), radial: 6, segments: 7, color: HORN.getHex(), surf: [0.22, 0.1, 0.03], skin: () => 'cl' + suf, capStart: false });
    }
    const web = (lift) => (u, v, out) => {
      const a = u * 2 - 1;
      const reach = 2.75 - Math.abs(a) * 0.55 - 0.7 * Math.abs(Math.sin(u * Math.PI * 2));
      return out.set(a * 2.3 * (0.28 + 0.72 * v), -0.22 + lift, 0.3 + v * reach).applyMatrix4(hm);
    };
    ctx.mesh.addSheet({ cols: 16, rows: 4, surf: [0.3, 0.05, 0.1], skin: () => 'ha' + suf, front: web(0.06), back: web(-0.06), colorFront: (u, v, c) => c.copy(FIN).lerp(FIN_EDGE, smooth(0.45, 1, v) * 0.85) });
    // feet: stubby claws and webbing
    for (let i = -1; i <= 1; i++) {
      const x = i * 1.85, z = (1.12 - Math.abs(i) * 0.34) * 1.6;
      const pts = [[x, -0.24, z + 0.5], [x * 1.05, -0.32, z + 1.1], [x * 1.08, -0.96, z + 1.45]].map((p) => V(p).applyMatrix4(fm));
      ctx.mesh.addTube(pts, { radius: (t) => 0.38 * (1 - t * 0.92), radial: 5, segments: 5, color: HORN.getHex(), surf: [0.25, 0.1, 0], skin: () => 'ft' + suf, capStart: false });
    }
  }
  const pawPaint = (x, y, z, nx, ny, nz, color, surf) => { scaleSkin(color, x, y, z, ny, nz); surf[0] = 0.3; surf[1] = 0.08; };
  addStamped(ctx, handClay(), 0.24, hands, pawPaint);
  addStamped(ctx, pawClay(1.6, { toes: 3, spread: 1.3 }), 0.27, feet, pawPaint);

  addEyes(ctx, { center: RIG.eye, radius: 0.74, yaw: 36, pitch: 4 });
  addLids(ctx, {
    center: RIG.eye, radius: 0.82, yaw: 36, surf: [0.3, 0.08, 0], rim: 0x07222a,
    colorFn: (p, n, c) => c.copy(TEAL).lerp(DEEP, 0.55),
  });
}

export default {
  id: 'tessie',
  height: H,
  radius: 7,
  skeleton: makeSkeleton(RIG),
  build,
  jawMax: 0.72,
  tailClear: 2.4,
  handFloor: 0.135,
  tongueOut: 0.9,
  earFlop: 0.14,
  lids: { open: -0.8, closed: 1.0, tilt: 0.22, lowerOpen: 0.85, lowerClosed: -0.1 },
  material: { pattern: 'scales', bump: 0.13, edge: 0x30e0c8, rim: 0x7cf6ff, rimStrength: 0.34, rimPower: 3.0, fill: 0x101c22, ground: 0x05090a },
  eyes: { irisInner: 0xfff36a, irisOuter: 0x9ad018, sclera: 0x1c3a20, irisSize: 0.93, pupil: [0.14, 0.64], glow: 0.75, ring: 0x0a2008, variantInner: 0xff9a50, variantOuter: 0xd02818 },
  stance: {
    hy: -0.02, alx: 0.22, aly: -0.34, alz: 0.5, arx: 0.26, ary: -0.4, arz: 0.42, flx: 0.07, frx: 0.07,
    crx: 0.04, cry: -0.08, nrx: -0.06, erx: 0.06, ery: 0.06, eyes: 0.95, glare: 0.35, tamp: 0.3, tspd: 1.7, jaw: 0.04,
  },
  gait: { run: 'lean', stride: 0.3, lift: 0.22, bob: 0.012, armSwing: 0.2 },
  sockets: {
    mouth: ['head', h(0, -1.2, 4.6)], eyes: ['head', h(0, 0.6, 2.4)], head: ['head', HC],
    chest: ['chest', [0, 14.5, 3]], handL: ['haL', [8.0, 9.4, 3.0]], handR: ['haR', [-8.0, 9.4, 3.0]],
    footL: ['ftL', [4.3, 0.5, 1.5]], footR: ['ftR', [-4.3, 0.5, 1.5]], tail: ['tail7', TAIL_END],
  },
  /** Serpentine neck: a travelling wave on top of the pose, strongest at rest. */
  animate(rig, p, ctx) {
    const b = rig.b;
    const calm = ctx.anim === 'idle' || ctx.anim === 'walk' || ctx.anim === 'victory' || ctx.anim === 'carryIdle';
    const k = ctx.wave = (ctx.wave ?? 0) + ((calm ? 1 : 0.2) - (ctx.wave ?? 0)) * Math.min(1, ctx.dt * 4);
    const t = ctx.time * 1.6;
    const add = (bone, x, z) => { _q.setFromEuler(_e.set(x, 0, z)); bone.quaternion.multiply(_q); };
    add(b.neck, Math.sin(t) * 0.07 * k, Math.sin(t * 0.63) * 0.08 * k);
    add(b.neck2, Math.sin(t - 0.9) * 0.1 * k, Math.sin(t * 0.63 - 1) * 0.08 * k);
    add(b.neck3, -Math.sin(t - 0.3) * 0.11 * k, -Math.sin(t * 0.63 - 0.4) * 0.1 * k);
    add(b.head, -Math.sin(t - 0.6) * 0.06 * k, -Math.sin(t * 0.63 - 0.8) * 0.07 * k);
  },
  clips(lib) {
    const { P, stance, loop, shot, breathe, flat } = lib;
    loop('idle', (p, t, time, st) => {
      p.set(stance);
      breathe(p, time, 0.8);
      p[P.ery] += Math.sin(time * 0.4 + st.seed) * 0.2;
      p[P.hx] += Math.sin(time * 0.7) * 0.008;
      // flare the frills and hiss now and then
      const c = (time + st.seed) % 8;
      const f = c > 6 && c < 7.3 ? Math.sin(((c - 6) / 1.3) * Math.PI) : 0;
      p[P.ears] -= f * 0.7; p[P.jaw] += f * 0.45; p[P.tongue] = f * 0.6;
    });

    const rear = { crx: -0.3, nrx: -0.55, erx: 0.3, alx: 0.6, aly: -0.1, alz: 0.3, arx: 0.6, ary: -0.1, arz: 0.3, jaw: 0.25, ears: -0.4, glow: 0.5, glare: 1, cry: 0, ery: 0, hy: -0.04 };
    const roar = { crx: -0.14, nrx: -0.34, erx: -0.22, alx: 0.82, aly: 0.08, alz: 0.25, arx: 0.82, ary: 0.08, arz: 0.25, jaw: 1.1, tongue: 0.8, ears: -1, glare: 1, glow: 0.9, cry: 0, ery: 0, cll: 1, clr: 1, hy: -0.05, flx: 0.15, frx: 0.15, tup: 0.5 };
    const strike = { crx: 0.3, nrx: 0.62, erx: -0.68, hz: 0.05, hy: -0.09, alx: 0.55, aly: -0.4, alz: -0.05, arx: 0.55, ary: -0.4, arz: -0.05, jaw: 1.15, ears: -0.9, glare: 1, glow: 1, cry: 0, ery: 0, flz: 0.2, frz: -0.18, flx: 0.15, frx: 0.15, tup: 0.35 };

    shot('special', [
      [0, {}],
      [0.27, rear, 'out'],
      [0.35, strike, 'in'],
      [0.85, strike],
      [1, {}],
    ], (p, t) => { if (t > 0.35 && t < 0.85) p[P.shake] = 0.7; });

    shot('ultimate', [
      [0, {}],
      [0.28, { hy: -0.17, crx: 0.5, nrx: 0.8, erx: 0.3, alx: -0.2, aly: -0.3, alz: 0.55, arx: -0.2, ary: -0.4, arz: 0.55, ears: 1, eyes: 0.15, tup: -0.3, cry: 0, ery: 0, shake: 0.5 }],
      [0.39, roar, 'back'],
      [0.85, roar],
      [1, {}],
    ], (p, t) => { if (t > 0.37 && t < 0.85) p[P.shake] = 1; });

    shot('taunt', [
      [0, {}],
      [0.28, rear],
      [0.46, roar, 'back'],
      [0.78, roar],
      [1, {}],
    ], (p, t, time) => { if (t > 0.45 && t < 0.8) { p[P.erz] += Math.sin(time * 22) * 0.12; p[P.ery] += Math.sin(time * 9) * 0.2; } });

    loop('victory', (p, t, time) => {
      p.set(stance);
      const c = time % 4.4;
      const k = c < 1.8 ? Math.sin((c / 1.8) * Math.PI) : 0;
      p[P.nrx] = -0.1 - k * 0.36; p[P.erx] = 0.05 - k * 0.2; p[P.jaw] = k * 1.1; p[P.tongue] = k;
      p[P.ears] = -k; p[P.glow] = k * 0.7;
      p[P.alx] = 0.55 + k * 0.25; p[P.arx] = 0.55 + k * 0.25; p[P.aly] = -0.15 + k * 0.4; p[P.ary] = -0.15 + k * 0.4; p[P.alz] = 0.35; p[P.arz] = 0.35;
      p[P.tamp] = 0.55; p[P.tspd] = 3; p[P.tup] = 0.3;
      p[P.hry] = Math.sin(time * 1.4) * 0.14;
    });

    shot('intro', [
      [0, { hy: -0.2, crx: 0.45, nrx: 1.1, erx: -0.2, alx: 0.3, aly: -0.6, alz: 0.35, arx: 0.3, ary: -0.6, arz: 0.35, eyes: 0, ears: 0.8 }],
      [0.32, { hy: -0.18, crx: 0.4, nrx: 1.0, erx: -0.5, alx: 0.3, aly: -0.6, alz: 0.35, arx: 0.3, ary: -0.6, arz: 0.35, eyes: 1, ears: 0.6 }],
      [0.55, rear],
      [0.66, roar, 'back'],
      [0.86, roar],
      [1, {}],
    ], (p, t) => { if (t > 0.65 && t < 0.86) p[P.shake] = 0.8; });

    // the long tail has to lie along the ground when she is down
    const down = { ...flat, tup: -1.15, tcurl: 1.5, bz: 0.42, by: 0.21, nrx: -0.35, erx: -0.1 };
    const knock = lib.K([
      [0, {}],
      [0.18, { brx: -0.3, by: 0.05, crx: -0.45, nrx: -0.6, erx: 0.2, alx: 0.6, aly: 0.45, alz: 0.3, arx: 0.6, ary: 0.35, arz: 0.3, fly: 0.2, flz: 0.3, eyes: 0.1, jaw: 0.9, ears: 1, tup: -0.2 }, 'out'],
      [0.55, { ...down, nrx: 0.4, alx: 0.55, aly: 0.55, alz: 0.55, arx: 0.55, ary: 0.45, arz: 0.55, fly: 0.45, flz: 0.45, fry: 0.3, frz: 0.3, jaw: 0.95 }, 'in'],
      [0.68, { ...down, by: 0.26 }, 'out'],
      [0.82, { ...down, by: 0.205 }, 'in'],
      [1, down],
    ]);
    lib.clips.knockdown = { loop: false, dur: 0.95, fn: (p, t) => knock.sample(t, p) };
    const rise = lib.K([
      [0, down],
      [0.34, { brx: -0.85, by: 0.03, bz: 0.2, crx: 0.55, nrx: 0.5, alx: 0.45, aly: -0.55, alz: -0.3, arx: 0.45, ary: -0.55, arz: -0.3, fly: 0.3, flz: 0.45, fry: 0.2, frz: 0.3, eyes: 0.5, tup: -0.6, tcurl: 0.7 }],
      [0.66, { brx: 0.1, hy: -0.2, crx: 0.45, nrx: 0.5, erx: -0.4, alx: 0.35, aly: -0.6, alz: 0.55, arx: 0.35, ary: -0.6, arz: 0.55, flx: 0.14, frx: 0.14, glare: 0.8 }],
      [0.85, { hy: -0.04, nrx: -0.3, erz: 0.14, jaw: 0.4, ears: -0.5 }, 'out'],
      [1, {}],
    ]);
    lib.clips.getup = { loop: false, dur: 0.95, fn: (p, t) => rise.sample(t, p) };
    shot('defeat', [
      [0, {}],
      [0.25, { crx: -0.3, nrx: -0.5, erz: 0.4, hy: -0.08, eyes: 0.2, jaw: 0.8, ears: 1 }],
      [0.55, { hy: -0.22, crx: 0.45, nrx: 0.7, erz: -0.2, alx: 0.3, aly: -0.8, alz: 0.3, arx: 0.3, ary: -0.8, arz: 0.3, eyes: 0, ears: 1, tup: -0.3 }],
      [0.84, { ...down, nrx: 0.5, erz: 0.6, tongue: 1.3, jaw: 0.6 }, 'in'],
      [0.92, { ...down, by: 0.24, nrx: 0.35, erz: 0.55, tongue: 1.3, jaw: 0.6 }, 'out'],
      [1, { ...down, nrx: 0.45, erz: 0.6, tongue: 1.3, jaw: 0.55 }, 'in'],
    ]);
  },
};

const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
