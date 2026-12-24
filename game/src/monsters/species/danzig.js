// DANZIG: solid black plush cat, yellow-gold eyes, tall pointed ears, long pale whiskers, total contempt.
import * as THREE from 'three';
import { Clay } from '../lib/sdf.js';
import { addSkinned, addStamped, addEyes, addLids, addPawDetails, pawClay, pawMatrix, makeSkeleton, limbJoints, mirror, SIDES, add3, V } from './common.js';
import { fbm, noise3, smooth, lerp } from '../lib/noise.js';

const H = 25;
const HC = [0, 20.8, 1.15]; // head centre
const h = (x, y, z) => add3(HC, [x, y, z]);

const RIG = {
  hips: [0, 10, -0.2], spine: [0, 11.8, 0], chest: [0, 13.8, 0.1],
  necks: [[0, 16.7, 0.3]], head: [0, 18.4, 0.8],
  jaw: h(0, -1.7, 0.9), tongue: h(0, -2.42, 1.5),
  ear: h(2.75, 2.45, -0.3), ear2: h(3.6, 4.4, -0.4),
  eye: h(1.74, -0.1, 2.68),
  arm: { ua: [3.0, 15.5, 0.1], fa: [5.75, 13.0, -0.15], ha: [6.9, 10.6, 1.2], cl: [7.35, 9.3, 1.95] },
  leg: { th: [2.3, 9.6, -0.2], sh: [2.9, 6.3, 1.6], mt: [3.05, 3.1, -0.85], ft: [3.15, 1.15, 0.7] },
  tail: [[0, 10.2, -2.4], [0, 10.0, -4.0], [0, 10.5, -5.7], [0, 11.9, -7.0], [0, 13.9, -7.7], [0, 16.1, -7.8], [0, 18.2, -7.3], [0, 20.0, -6.3]],
};
const TAIL_END = [0, 21.3, -4.9];

const C = (hex) => new THREE.Color(hex);
const FUR = C(0x17151b);
const FUR_SOFT = C(0x25222b);
const FUR_DARK = C(0x09080b);
const MUZZLE = C(0x221e27);
const MOUTH = C(0x4a0f1c);
const TONGUE = C(0xc9566c);
const INNER_EAR = C(0x94707c);

function headClay() {
  const c = new Clay();
  const o = (extra) => ({ bone: 'head', k: 0.8, ...extra });
  c.ellipsoid(HC, [4.2, 3.6, 3.5], o({ k: 1 }));
  c.ellipsoid(h(0, -0.7, -1.2), [3.6, 3.0, 2.8], o({ k: 1.4 }));
  for (const [, s] of SIDES) {
    c.ellipsoid(h(s * 2.3, -1.2, 0.75), [2.4, 1.7, 1.95], o({ k: 1.1, tag: 'cheek' }));
    c.sphere(h(s * 0.82, -1.44, 2.98), 1.04, o({ k: 0.42, tag: 'pad' }));
    c.ellipsoid(h(s * 1.78, 1.02, 2.62), [1.5, 0.52, 0.95], o({ rot: [0, 0, s * 17], k: 0.55 }));
    c.sphere(h(s * 1.76, -0.1, 3.42), 1.05, o({ sub: true, k: 0.28 }));
  }
  c.cone(h(0, 0.25, 2.65), h(0, -0.86, 3.55), 0.98, 0.6, o({ k: 0.7 }));
  c.cone(h(0, -1.7, -0.7), [0, 16.4, 0.2], 2.35, 2.45, { bone: 'neck', k: 1.3 });
  c.ellipsoid(h(0, -2.55, 2.55), [1.4, 0.62, 1.75], o({ sub: true, k: 0.25 }));
  return c;
}

function jawClay() {
  const c = new Clay();
  const o = (extra) => ({ bone: 'jaw', k: 0.4, ...extra });
  c.ellipsoid(h(0, -2.52, 2.2), [1.28, 0.62, 1.5], o());
  c.sphere(h(0, -2.4, 2.95), 0.62, o({ tag: 'chin' }));
  c.ellipsoid(h(0, -1.92, 2.7), [0.95, 0.42, 1.3], o({ sub: true, k: 0.2 }));
  return c;
}

function bodyClay() {
  const c = new Clay();
  c.ellipsoid([0, 10.0, -0.5], [3.2, 2.6, 2.9], { bone: 'hips', k: 1.4 });
  c.ellipsoid([0, 12.1, 0.05], [3.0, 2.9, 2.6], { bone: 'spine', k: 1.4 });
  c.ellipsoid([0, 14.4, 0.2], [3.35, 3.1, 2.75], { bone: 'chest', k: 1.4 });
  c.ellipsoid([0, 15.0, 1.5], [2.35, 2.35, 2.05], { bone: 'chest', k: 1.1, tag: 'ruff' });
  c.cone([0, 15.9, 0.1], [0, 19.2, 0.8], 2.5, 2.3, { bone: 'neck', k: 1.3 });
  for (const [suf, s] of SIDES) {
    const m = (p) => mirror(p, s);
    const arm = { g: 'arm' + suf }, leg = { g: 'leg' + suf };
    const A = RIG.arm, L = RIG.leg;
    c.sphere(m([2.55, 15.2, -0.1]), 1.75, { bone: 'chest', k: 1.1 });
    c.cone(m(A.ua), m(A.fa), 1.5, 1.14, { bone: 'ua' + suf, k: 0.55, ...arm });
    c.cone(m(A.fa), m(A.ha), 1.18, 1.0, { bone: 'fa' + suf, k: 0.5, ...arm });
    c.sphere(m([5.8, 12.85, -0.45]), 1.02, { bone: 'fa' + suf, k: 0.5, ...arm });
    c.cone(m(L.th), m(L.sh), 2.1, 1.28, { bone: 'th' + suf, k: 0.9, ...leg });
    c.ellipsoid(m([2.4, 8.75, 0.15]), [1.75, 2.3, 2.25], { bone: 'th' + suf, k: 0.9, ...leg, tag: 'haunch' });
    c.cone(m(L.sh), m(L.mt), 1.24, 0.82, { bone: 'sh' + suf, k: 0.55, ...leg });
    c.cone(m(L.mt), m([3.15, 1.2, 0.55]), 0.95, 1.05, { bone: 'mt' + suf, k: 0.4, ...leg });
  }
  return c;
}

const _c = new THREE.Color();

/** Markings for another cat that shares this body: { coat(c, x, y, z), head(c, lx, ly, lz), nose, extras(ctx, h) }. */
let LOOK = {};

function furPaint(x, y, z, nx, ny, nz, color, surf) {
  const n = fbm(x * 0.55, y * 0.4, z * 0.55);
  color.copy(FUR);
  if (n > 0) color.lerp(FUR_SOFT, n * 0.9); else color.lerp(FUR_DARK, -n * 0.8);
  LOOK.coat?.(color, x, y, z);
  surf[0] = 0.66; surf[1] = 0; surf[2] = 0;
}

function headPaint(x, y, z, nx, ny, nz, color, surf) {
  furPaint(x, y, z, nx, ny, nz, color, surf);
  const lx = x - HC[0], ly = y - HC[1], lz = z - HC[2];
  const ax = Math.abs(lx);
  // whisker pads, chin and nose bridge read a touch lighter than the face
  const pad = 1 - smooth(0.9, 1.7, Math.hypot(ax - 0.85, ly + 1.45, lz - 3.2));
  color.lerp(MUZZLE, pad * 0.85);
  const bridge = (1 - smooth(0.25, 0.9, ax)) * smooth(2.6, 3.6, lz) * (1 - smooth(-0.2, 0.9, ly));
  color.lerp(MUZZLE, bridge * 0.6);
  // brow catches the light
  const brow = 1 - smooth(0.5, 1.5, Math.hypot((ax - 1.8) * 0.7, ly - 1.15, (lz - 3.0) * 0.7));
  color.lerp(FUR_SOFT, brow * 0.75);
  // dark liner around the eyes
  const eye = Math.hypot(ax - 1.74, ly + 0.1, lz - 2.9);
  color.lerp(FUR_DARK, 1 - smooth(1.0, 1.55, eye));
  LOOK.head?.(color, lx, ly, lz);
  // inside of the mouth
  const m = Math.hypot(lx / 1.3, (ly + 2.45) / 0.65, (lz - 2.45) / 1.75);
  if (m < 1.12 && ny < -0.15) { color.copy(MOUTH); surf[0] = 0.35; }
}

function jawPaint(x, y, z, nx, ny, nz, color, surf) {
  furPaint(x, y, z, nx, ny, nz, color, surf);
  const lx = x - HC[0], ly = y - HC[1], lz = z - HC[2];
  color.lerp(MUZZLE, 0.5);
  if (ny > 0.35 && ly > -2.6 && Math.abs(lx) < 1.05 && lz < 3.35) { color.copy(MOUTH); surf[0] = 0.35; }
}

function buildEar(ctx, side, suf) {
  const B = V(mirror(RIG.ear, side)).add(new THREE.Vector3(side * 0.05, -0.35, 0));
  const T = V(mirror(h(5.0, 5.55, -0.55), side));
  const axis = T.clone().sub(B);
  const facing = new THREE.Vector3(side * 0.34, -0.12, 1).normalize();
  const across = new THREE.Vector3().crossVectors(axis, facing).normalize();
  if (across.x * side < 0) across.negate(); // u = 1 is the outer edge
  facing.crossVectors(across, axis).normalize();
  if (facing.z < 0) facing.negate();
  const W = 3.7;
  const width = (v) => W * Math.max(0, 1 - Math.pow(v, 1.35)) * (1 + 0.1 * Math.sin(v * Math.PI)) + 0.07;
  const at = (u, v, out) => {
    const s = u * 2 - 1;
    out.copy(B).addScaledVector(axis, v).addScaledVector(across, s * width(v) * 0.5);
    return out;
  };
  const cup = (u, v) => (1 - (u * 2 - 1) ** 2) * (1 - v) * 1.05;
  const front = (u, v, out) => at(u, v, out).addScaledVector(facing, -cup(u, v) + 0.16 * (1 - v * 0.6));
  const back = (u, v, out) => at(u, v, out).addScaledVector(facing, -cup(u, v) * 1.25 - 0.3 * (1 - v));
  const skin = (u, v) => {
    const w = smooth(0.3, 0.75, v);
    return [['ear' + suf, 1 - w], ['ear' + suf + '2', w]];
  };
  const root = smooth;
  const before = ctx.mesh.I.length;
  ctx.mesh.addSheet({
    cols: 10, rows: 12, front, back, skin, flip: side < 0,
    surf: [0.68, 0, 0], fur: [-1, 3],
    colorFront: (u, v, c) => {
      const edge = 1 - Math.abs(u * 2 - 1);
      const inner = root(0.14, 0.5, edge) * (1 - smooth(0.6, 0.88, v)) * smooth(0.02, 0.2, v);
      c.copy(FUR).lerp(INNER_EAR, inner);
      c.multiplyScalar(1 - 0.45 * inner * (1 - smooth(0.1, 0.5, v)));
    },
    colorBack: (u, v, c, p) => { c.copy(FUR).lerp(FUR_SOFT, Math.max(0, noise3(p.x * 2, p.y * 2, p.z * 2))); LOOK.coat?.(c, p.x, p.y, p.z); },
  });
  // pale wisps of hair inside the ear
  for (let i = 0; i < 9; i++) {
    const u = 0.22 + (i % 5) * 0.09 + (i > 4 ? 0.04 : 0);
    const v = 0.04 + (i > 4 ? 0.1 : 0);
    const a = front(u, v, new THREE.Vector3()).addScaledVector(facing, 0.05);
    const b = front(Math.min(0.92, u + 0.12), v + 0.28 + (i % 3) * 0.05, new THREE.Vector3()).addScaledVector(facing, 0.55);
    const mid = a.clone().lerp(b, 0.5).addScaledVector(facing, 0.3);
    ctx.mesh.addTube([a, mid, b], { radius: (t) => 0.055 * (1 - t * 0.85), radial: 3, segments: 4, color: 0xa08e98, surf: [0.7, 0, 0.05], skin: () => 'ear' + suf, capStart: false, capEnd: false });
  }
  // a little soft fuzz at the tip
  for (let i = 0; i < 9; i++) {
    const a = at(0.3 + (i % 3) * 0.2, 0.93 + (i % 2) * 0.03, new THREE.Vector3()).addScaledVector(facing, -0.25);
    const b = a.clone().addScaledVector(axis, 0.07 + (i % 4) * 0.012).addScaledVector(across, ((i % 3) - 1) * 0.2);
    ctx.mesh.addTube([a, b], { radius: (t) => 0.1 * (1 - t * 0.95), radial: 3, segments: 1, color: 0x1c1822, surf: [0.66, 0, 0], skin: () => 'ear' + suf + '2', capStart: false, capEnd: false });
  }
  ctx.mesh.addTufts({ triStart: before, triEnd: ctx.mesh.I.length }, {
    count: Math.round(420 * ctx.q.tufts), width: 0.11, lift: 0.2, seed: 41 + side,
    length: (p, n) => (n.z > 0.45 ? 0 : 0.55),
    flow: (p, n, out) => out.copy(axis).normalize(),
  });
}

function buildWhiskers(ctx) {
  for (const [, s] of SIDES) {
    for (let i = 0; i < 5; i++) {
      const row = i < 3 ? 0 : 1;
      const k = row ? i - 3 : i;
      const p0 = V(mirror(h(1.05 + k * 0.2 + row * 0.1, -1.28 - row * 0.42 - k * 0.06, 3.82 - k * 0.16), s));
      const dir = new THREE.Vector3(s * 1, 0.22 - i * 0.13, 0.34 - k * 0.14).normalize();
      const L = 6.4 - Math.abs(i - 1.5) * 0.55;
      const p1 = p0.clone().addScaledVector(dir, L * 0.5).add(new THREE.Vector3(0, 0.45 - i * 0.04, 0.2));
      const p2 = p0.clone().addScaledVector(dir, L).add(new THREE.Vector3(0, -0.55 - i * 0.14, -0.5));
      ctx.mesh.addTube([p0, p1, p2], { radius: (t) => 0.068 * (1 - t * 0.82), radial: 4, segments: 10, color: 0xe9e3da, surf: [0.4, 0, 0.12], skin: () => 'head', capStart: false });
    }
    for (let i = 0; i < 2; i++) {
      const p0 = V(mirror(h(1.7 + i * 0.55, 1.45, 3.0 - i * 0.3), s));
      const p1 = p0.clone().add(new THREE.Vector3(s * (0.4 + i * 0.3), 0.85, 0.55));
      const p2 = p0.clone().add(new THREE.Vector3(s * (1.15 + i * 0.5), 1.15, 0.35));
      ctx.mesh.addTube([p0, p1, p2], { radius: (t) => 0.038 * (1 - t * 0.85), radial: 3, segments: 7, color: 0x8d8694, surf: [0.4, 0, 0.05], skin: () => 'head', capStart: false });
    }
  }
}

function buildFace(ctx) {
  // nose: a soft inverted triangle
  const nose = new THREE.SphereGeometry(1, 20, 14);
  const p = nose.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    p.setXYZ(i, x * (0.62 + y * 0.28), y * 0.4 + (y > 0 ? 0 : x * x * 0.1), z * 0.32 * (1 + y * 0.2));
  }
  nose.computeVertexNormals();
  ctx.mesh.addGeometry(nose, { matrix: new THREE.Matrix4().makeTranslation(...h(0, -0.82, 4.14)), bone: 'head', color: LOOK.nose ?? 0x64424f, surf: [0.2, 0, 0.02] });
  for (const [, s] of SIDES) {
    const n = new THREE.SphereGeometry(0.1, 8, 6);
    ctx.mesh.addGeometry(n, { matrix: new THREE.Matrix4().makeTranslation(...h(s * 0.22, -0.88, 4.39)), bone: 'head', color: 0x0a0508, surf: [0.6, 0, 0] });
  }
  // mouth line
  const tube = (pts, r) => ctx.mesh.addTube(pts.map((q) => V(q)), { radius: (t) => r * (1 - t * 0.5), radial: 5, segments: 10, color: 0x4a2a36, surf: [0.55, 0, 0], skin: () => 'head' });
  tube([h(0, -1.08, 4.3), h(0, -1.42, 4.2), h(0, -1.75, 4.02)], 0.075);
  for (const [, s] of SIDES) tube([h(0, -1.75, 4.02), h(s * 0.5, -2.04, 3.93), h(s * 1.05, -1.93, 3.6), h(s * 1.42, -1.6, 3.2)], 0.07);
  // fangs
  const fang = (at, dir, len, r, bone) => {
    const a = V(at), d = V(dir).normalize();
    ctx.mesh.addTube([a, a.clone().addScaledVector(d, len * 0.55), a.clone().addScaledVector(d, len).add(new THREE.Vector3(0, 0, -0.12))], {
      radius: (t) => r * (1 - t * 0.94), radial: 6, segments: 5, color: 0xf6f0e2, surf: [0.22, 0, 0.04], skin: () => bone, capStart: false,
    });
  };
  for (const [, s] of SIDES) {
    fang(h(s * 0.7, -1.95, 3.6), [s * 0.08, -1, 0.14], 0.6, 0.17, 'head');
    fang(h(s * 0.5, -2.34, 3.2), [0, 1, 0.1], 0.4, 0.13, 'jaw');
    for (let i = 0; i < 2; i++) fang(h(s * (0.14 + i * 0.24), -2.02, 3.66 - i * 0.05), [0, -1, 0], 0.22, 0.09, 'head');
  }
  // tongue
  const tongue = new THREE.SphereGeometry(1, 16, 10);
  tongue.scale(0.68, 0.18, 1.2);
  ctx.mesh.addGeometry(tongue, { matrix: new THREE.Matrix4().makeTranslation(...h(0, -2.3, 2.55)), bone: 'tongue', color: TONGUE.getHex(), surf: [0.3, 0, 0.03] });
}

function buildTail(ctx) {
  const pts = [new THREE.Vector3(0, 10.4, -1.6), ...RIG.tail.slice(1).map(V), V(TAIL_END)];
  const n = RIG.tail.length;
  const skin = (t) => {
    const f = Math.min(n - 1, Math.max(0, t * n - 0.35));
    const i = Math.floor(f), u = smooth(0.2, 0.8, f - i);
    if (i >= n - 1) return [['tail' + (n - 1), 1]];
    return [['tail' + i, 1 - u], ['tail' + (i + 1), u]];
  };
  const before = ctx.mesh.I.length;
  ctx.mesh.addTube(pts, {
    radius: (t) => 0.9 + Math.sin(Math.min(1, t * 1.15) * Math.PI) * 0.25 - smooth(0.82, 1, t) * 0.35,
    radial: 12, segments: 36, skin, surf: [0.66, 0, 0], fur: 2,
    colorFn: (p, t, c) => { furPaint(p.x, p.y, p.z, 0, 0, 0, c, [0, 0, 0]); c.multiplyScalar(0.92 + 0.12 * noise3(p.x * 2, p.y * 2, p.z * 2)); },
  });
  const range = { triStart: before, triEnd: ctx.mesh.I.length };
  // bushy tail fur combed toward the tip
  const nearest = new THREE.Vector3(), dir = new THREE.Vector3();
  const curve = new THREE.CatmullRomCurve3(pts);
  const samples = curve.getSpacedPoints(30);
  ctx.mesh.addTufts(range, {
    count: Math.round(2400 * ctx.q.tufts), width: 0.22, lift: 0.34, seed: 31,
    length: () => 1.0,
    flow: (p, nn, out) => {
      let bi = 0, bd = 1e9;
      for (let i = 0; i < samples.length; i++) { const d = samples[i].distanceToSquared(p); if (d < bd) { bd = d; bi = i; } }
      nearest.copy(samples[Math.min(30, bi + 1)]);
      dir.subVectors(nearest, samples[Math.max(0, bi - 1)]).normalize();
      return out.copy(dir);
    },
  });
}

function build(ctx) {
  const joints = limbJoints(RIG);
  const body = addSkinned(ctx, bodyClay(), 0.36, furPaint, { joints, soft: 0.45 });
  const head = addSkinned(ctx, headClay(), 0.235, headPaint, { soft: 0.6 });
  addSkinned(ctx, jawClay(), 0.17, jawPaint, { iterations: 0 });

  // fur: long ruff, cheeks and britches; short on the face
  ctx.mesh.addTufts(body, {
    count: Math.round(7600 * ctx.q.tufts), width: 0.2, lift: 0.27, seed: 3,
    length: (p) => {
      let l = 0.8;
      if (p.y > 13.5 && p.z > 1.2 && Math.abs(p.x) < 3.2) l = 1.3; // chest ruff
      else if (p.y > 16.2) l = 1.25;
      else if (p.y > 6 && p.y < 10 && Math.abs(p.x) < 5) l = 1.15; // britches
      else if (p.y < 4) l = 0.42;
      if (Math.abs(p.x) > 4.2) l = 0.6;
      return l;
    },
    flow: (p, n, out) => (p.y > 13.5 && p.z > 1 ? out.set(p.x * 0.18, -1, 0.15) : out.set(p.x * 0.08, -1, -0.5)),
  });
  ctx.mesh.addTufts(head, {
    count: Math.round(7600 * ctx.q.tufts), width: 0.15, lift: 0.26, seed: 11,
    length: (p) => {
      const lx = p.x, ly = p.y - HC[1], lz = p.z - HC[2];
      const ax = Math.abs(lx);
      if (lz > 1.7 && ax < 3.0 && ly < 1.9 && ly > -3) {
        // clean face: nothing on eyes, muzzle and mouth
        if (Math.hypot(ax - 1.75, ly + 0.1) < 1.4 || ax < 1.9) return 0;
        return 0.35;
      }
      if (ax > 2.3 && ly < 0.2 && lz > -1.5) return 0.85 + smooth(2.5, 4, ax) * 0.2; // cheeks
      if (ly > 1.8) return 0.55;
      return 0.9;
    },
    flow: (p, n, out) => {
      const lx = p.x, ly = p.y - HC[1];
      return out.set(lx * 0.55, lerp(ly * 0.25, -1.4, smooth(0, -2, ly)) - 0.15, -0.9);
    },
  });
  buildTail(ctx);

  // paws, claws and toe beans
  const handDir = V(RIG.arm.ha).sub(V(RIG.arm.fa)).normalize();
  const hands = [], feet = [];
  for (const [suf, s] of SIDES) {
    const hd = [handDir.x * s, handDir.y, handDir.z];
    const hp = V(mirror(RIG.arm.ha, s)).addScaledVector(V(hd), 0.55).toArray();
    const hm = pawMatrix(hp, hd);
    hands.push({ matrix: hm, bone: 'ha' + suf });
    const fm = pawMatrix(mirror(RIG.leg.ft, s), [s * 0.12, 0, 1]);
    feet.push({ matrix: fm, bone: 'ft' + suf });
    addPawDetails(ctx, { matrix: hm, bone: 'ha' + suf, clawBone: 'cl' + suf, size: 1.22, clawColor: 0xe8ddcc, beanColor: 0x3d2934, clawLength: 0.85 });
    addPawDetails(ctx, { matrix: fm, bone: 'ft' + suf, size: 1.3, clawColor: 0xa89c90, beanColor: 0x3d2934, clawLength: 0.34, clawRadius: 0.13 });
  }
  addStamped(ctx, pawClay(1.22), 0.215, hands, furPaint);
  addStamped(ctx, pawClay(1.3), 0.235, feet, furPaint);

  buildFace(ctx);
  buildWhiskers(ctx);
  for (const [suf, s] of SIDES) buildEar(ctx, s, suf);

  addEyes(ctx, { center: RIG.eye, radius: 1.0, yaw: 9 });
  addLids(ctx, {
    center: RIG.eye, radius: 1.07, yaw: 9, surf: [0.66, 0, 0], rim: 0x050307,
    colorFn: (p, n, c, side, upper) => { c.copy(upper ? FUR : FUR_DARK).lerp(FUR_SOFT, upper ? 0.35 : 0); LOOK.coat?.(c, p.x, p.y, p.z); },
  });
  LOOK.extras?.(ctx, h);
  void _c;
}

const danzig = {
  id: 'danzig',
  tailClear: 1.8,
  height: H,
  radius: 6,
  skeleton: makeSkeleton(RIG),
  build,
  jawMax: 0.62,
  tongueOut: 1.25,
  earFlop: 0.14,
  lids: { open: -0.62, closed: 1.0, tilt: 0.16, lowerOpen: 0.78, lowerClosed: -0.12 },
  fur: { length: 0.95, body: (x, y, z) => (y > 13.5 && z > 1.2 ? 1.35 : y < 4 ? 0.6 : 1), face: 0.24, paw: 0.45, tail: 1.1, density: 1.15, root: 0.5, tip: 1.2, tint: [0.94, 0.95, 1.12], sheen: 1.35, through: 0.35, clump: 0.3 },
  material: { pattern: 'fur', bump: 0.07, rim: 0x9c9ce6, rimStrength: 0.4, rimPower: 2.8, fill: 0x1e1c30, ground: 0x0c0810 },
  eyes: { irisInner: 0xf4e24a, irisOuter: 0xb79a18, sclera: 0x4a4410, irisSize: 0.93, pupil: [0.17, 0.66], glow: 0.62, ring: 0x3a1a00 },
  stance: {
    hy: -0.03, alx: 0.1, aly: -0.36, alz: 0.54, arx: 0.16, ary: -0.42, arz: 0.46,
    crx: 0.07, cry: -0.1, erx: 0.07, ery: 0.08, eyes: 0.95, glare: 0.4, tamp: 0.42, tspd: 1.9, cll: 0.3, clr: 0.3,
  },
  gait: { run: 'quad', stride: 0.3, lift: 0.22 },
  sockets: {
    mouth: ['head', h(0, -2.0, 4.0)], eyes: ['head', h(0, -0.1, 3.9)], head: ['head', HC],
    chest: ['chest', [0, 14.5, 3]], handL: ['haL', [7.4, 9.4, 1.9]], handR: ['haR', [-7.4, 9.4, 1.9]],
    footL: ['ftL', [3.15, 0.4, 1.2]], footR: ['ftR', [-3.15, 0.4, 1.2]], tail: ['tail7', TAIL_END],
  },
  clips(lib) {
    const { stance, loop, shot, breathe, roarPose } = lib;
    loop('idle', (p, t, time, st) => {
      p.set(stance);
      breathe(p, time);
      const P = lib.P;
      p[P.ery] += Math.sin(time * 0.43 + st.seed) * 0.12;
      p[P.erz] += Math.sin(time * 0.29 + st.seed) * 0.09;
      p[P.hx] += Math.sin(time * 0.8) * 0.008;
      p[P.hrz] += Math.sin(time * 0.8) * 0.018;
      // slow, unimpressed blink
      const b = (time + st.seed) % 6.5;
      if (b < 1.1) p[P.eyes] *= 1 - Math.sin((b / 1.1) * Math.PI) * 0.85;
    });

    const lick = { alx: -0.42, aly: 0.2, alz: 0.52, ell: 0.5, erx: 0.3, ery: 0.18, erz: 0.14, crx: 0.12, wlx: -0.7, eyes: 0.05, jaw: 0.35, tongue: 0.8, glare: 0, hy: -0.02, arx: 0.2, ary: -0.7, arz: 0.2 };
    const smug = { erx: 0.02, ery: -0.06, erz: -0.16, crx: -0.06, eyes: 0.6, glare: 0.75, alx: 0.12, aly: -0.7, alz: 0.22, arx: 0.12, ary: -0.7, arz: 0.22, tup: 0.5, hy: 0 };

    // knock something off the table, slowly, while staring
    shot('taunt', [
      [0, {}],
      [0.2, { arx: -0.05, ary: -0.1, arz: 0.96, erz: -0.18, ery: 0, eyes: 0.6, glare: 0.7, cry: -0.05, hy: -0.03, brz: 0.05 }],
      [0.44, { arx: -0.16, ary: -0.1, arz: 0.98, erz: -0.2, ery: 0, eyes: 0.55, glare: 0.8, cry: -0.12, erx: 0.12 }],
      [0.56, { arx: 0.9, ary: -0.3, arz: 0.55, cry: 0.34, erz: -0.14, ery: 0, eyes: 0.55, glare: 0.8, jaw: 0.2, clr: 1 }, 'in'],
      [0.82, { ...smug, arx: 0.5, ary: -0.65, arz: 0.25 }],
      [1, {}],
    ]);

    loop('victory', (p, t, time) => {
      const P = lib.P;
      const c = (time % 5.2) / 5.2;
      lib.tmp.set(stance);
      const k = c < 0.55 ? Math.min(1, c / 0.1) * Math.min(1, (0.55 - c) / 0.08) : 0;
      p.set(lib.K([[0, smug], [1, lick]]).sample(k, lib.tmp));
      if (k > 0.9) { p[P.erx] += Math.sin(time * 11) * 0.08; p[P.aly] += Math.sin(time * 11) * 0.04; p[P.tongue] = 0.4 + 0.5 * Math.max(0, Math.sin(time * 11)); }
      p[P.tup] = 0.45; p[P.tamp] = 0.6; p[P.tspd] = 2.4;
      p[P.crx] += Math.sin(time * 2) * 0.02;
    });

    // wake up, deep cat stretch (front down, rump up), then the look
    const stretch = {
      hy: -0.07, hz: -0.2, hrx: 1.1, srx: 0.32, crx: 0.14, nrx: -0.5, erx: -0.98, cry: 0, ery: 0,
      alw: 1, arw: 1, albx: 0.13, arbx: 0.13, alby: 0.04, arby: 0.04, albz: 0.66, arbz: 0.66, palm: 1,
      flz: -0.04, frz: -0.06, eyes: 0, glare: 0, tup: 0.95, cll: 1, clr: 1, ears: 0.6,
    };
    shot('intro', [
      [0, { ...smug, eyes: 0, hy: -0.06 }],
      [0.18, { ...stretch, jaw: 1, tongue: 0.5 }],
      [0.4, { ...stretch, hy: -0.09, hz: -0.23, albz: 0.74, arbz: 0.74, jaw: 0.6, tongue: 0.2, tup: 1.15 }],
      [0.6, { ...roarPose, jaw: 1, ears: 1 }, 'back'],
      [0.76, { ...roarPose, jaw: 0.8, ears: 0.9 }],
      [0.92, smug],
      [1, {}],
    ]);

    // defeated: flop on one side, curl up and hide behind a paw
    const curled = {
      brz: 1.45, bry: -0.35, by: 0.17, bx: 0.36, hy: -0.04, hrx: 0.25, srx: 0.3, crx: 0.3, erx: 0.4, erz: -0.35, ery: 0.35,
      alx: -0.3, aly: 0.16, alz: 0.55, arx: 0.1, ary: -0.5, arz: 0.5, fly: 0.3, flz: 0.42, fry: 0.16, frz: 0.3, flp: 0.5, frp: 0.5,
      tup: -0.9, tcurl: 1.1, tamp: 0.05, tspd: 1.5, eyes: 0, glare: 0, jaw: 0.1, ears: 0.9, cry: 0,
    };
    shot('defeat', [
      [0, {}],
      [0.22, { crx: -0.3, erx: -0.35, erz: 0.3, jaw: 0.7, eyes: 0.1, hz: -0.05, alx: 0.5, aly: -0.1, arx: 0.5, ary: -0.1, ears: 1 }],
      [0.48, { hy: -0.17, crx: 0.35, erx: 0.35, eyes: 0.3, glare: 0.2, jaw: 0.15, tup: -0.6 }],
      [0.76, { ...curled, eyes: 0.4 }, 'in'],
      [0.86, { ...curled, by: 0.2, eyes: 0.2 }, 'out'],
      [1, curled],
    ]);

    const fire = { hy: -0.1, hz: 0.06, hrx: 0.1, crx: 0.22, nrx: 0.16, erx: -0.14, cry: 0, ery: 0, erz: 0, alx: 0.42, aly: -0.55, alz: -0.12, arx: 0.42, ary: -0.55, arz: -0.12, eyes: 1.25, glare: 1, glow: 1, ears: 0.9, jaw: 0.3, flz: 0.2, frz: -0.18, flx: 0.14, frx: 0.14, cll: 1, clr: 1, tup: -0.1, tamp: 0.1 };
    shot('special', [
      [0, {}],
      [0.24, { hy: -0.13, hz: -0.05, crx: 0.34, erx: 0.34, alx: 0.3, aly: -0.45, alz: 0.3, arx: 0.3, ary: -0.45, arz: 0.3, cry: 0, ery: 0, eyes: 0.25, glare: 1, glow: 0.5, ears: 1, tup: -0.5, tamp: 0.8, tspd: 9 }, 'out'],
      [0.35, fire, 'out3'],
      [0.85, fire],
      [1, {}],
    ], (p, t) => { if (t > 0.34 && t < 0.86) p[lib.P.shake] = 0.5; });
  },
};

export default danzig;

/** Another cat on Danzig's body, with its own markings and any overrides. */
export function makeCat(look, over) {
  return {
    ...danzig, ...over,
    build(ctx) { LOOK = look; try { build(ctx); } finally { LOOK = {}; } },
    clips(lib) { danzig.clips(lib); over.clips?.(lib); },
  };
}
