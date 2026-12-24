// PUMPKIN: white pit bull puppy with a blue-grey patch over THEIR left eye and ear (viewer's right),
// white blaze, solid blue-grey back, sides and thighs, pink muzzle, mottled nose, folded ears and a black/pink checkered collar.
import * as THREE from 'three';
import { Clay } from '../lib/sdf.js';
import { addSkinned, addStamped, addEyes, addLids, addPawDetails, pawClay, pawMatrix, makeSkeleton, limbJoints, mirror, SIDES, add3, V } from './common.js';
import { fbm, noise3, smooth, lerp } from '../lib/noise.js';

const H = 24;
const HC = [0, 18.9, 1.25];
const h = (x, y, z) => add3(HC, [x, y, z]);

export const RIG = {
  hips: [0, 9.1, -0.3], spine: [0, 10.8, -0.1], chest: [0, 12.8, 0.1],
  necks: [[0, 15.2, 0.3]], head: [0, 16.6, 0.8],
  jaw: h(0, -2.35, 0.8), tongue: h(0, -2.95, 1.7),
  ear: h(3.1, 2.75, -0.2), ear2: h(4.75, 2.55, 0.5),
  eye: h(1.9, 0.02, 2.93),
  arm: { ua: [4.0, 14.0, 0.1], fa: [7.1, 11.45, -0.15], ha: [8.0, 8.7, 1.3], cl: [8.4, 7.3, 2.15] },
  leg: { th: [2.75, 8.6, -0.3], sh: [3.45, 5.6, 1.25], mt: [3.6, 2.85, -0.5], ft: [3.7, 1.25, 0.65] },
  tail: [[0, 9.7, -3.1], [0, 10.5, -4.7], [0, 11.8, -5.8], [0, 13.3, -6.4]],
};
const TAIL_END = [0, 14.8, -6.4];

const C = (hex) => new THREE.Color(hex);
const WHITE = C(0xeae4dc);
const CREAM = C(0xdbd0c6);
const BLUE = C(0x6b7182);
const BLUE_DARK = C(0x434858);
const BLUE_LIGHT = C(0x878c99);
const PINK = C(0xdf9c9a);
const PINK_DEEP = C(0xc06c72);
const NOSE = C(0x34313a);
const MOUTH = C(0x6a1f2e);
const TONGUE = C(0xe9697f);

function headClay() {
  const c = new Clay();
  const o = (extra) => ({ bone: 'head', k: 0.8, ...extra });
  c.ellipsoid(h(0, 0.15, 0), [4.35, 3.95, 3.8], o({ k: 1.1 }));
  c.ellipsoid(h(0, -0.7, -1.2), [3.8, 3.3, 3.0], o({ k: 1.4 }));
  for (const [, s] of SIDES) {
    c.ellipsoid(h(s * 2.45, -1.55, 0.95), [2.15, 1.95, 2.2], o({ k: 1.1 }));
    c.ellipsoid(h(s * 1.02, -2.02, 3.92), [1.5, 1.24, 1.4], o({ k: 0.45, tag: 'lip' }));
    c.ellipsoid(h(s * 1.92, 1.08, 2.8), [1.4, 0.66, 1.02], o({ rot: [0, 0, -s * 13], k: 0.7 }));
    c.sphere(h(s * 1.92, 0.02, 3.42), 0.66, o({ sub: true, k: 0.34 }));
  }
  c.ellipsoid(h(0, -1.55, 3.35), [2.45, 1.65, 1.95], o({ k: 0.95 }));
  c.cone(h(0, 0.0, 3.15), h(0, -0.92, 4.7), 1.08, 0.95, o({ k: 0.75 }));
  c.cone(h(0, 3.75, 1.9), h(0, 1.0, 4.25), 0.16, 0.16, o({ sub: true, k: 0.7 }));
  c.cone(h(0, -1.9, -0.6), [0, 14.8, 0.2], 3.1, 3.45, { bone: 'neck', k: 1.3 });
  c.ellipsoid(h(0, -3.3, 3.1), [1.5, 0.68, 2.0], o({ sub: true, k: 0.3 }));
  return c;
}

function jawClay() {
  const c = new Clay();
  const o = (extra) => ({ bone: 'jaw', k: 0.45, ...extra });
  c.ellipsoid(h(0, -3.12, 2.65), [1.55, 0.68, 1.85], o());
  c.sphere(h(0, -3.0, 3.75), 0.68, o({ k: 0.6 }));
  for (const [, s] of SIDES) c.ellipsoid(h(s * 0.85, -2.98, 2.7), [0.72, 0.52, 1.25], o());
  c.ellipsoid(h(0, -2.5, 3.1), [1.12, 0.46, 1.65], o({ sub: true, k: 0.25 }));
  return c;
}

export function bodyClay() {
  const c = new Clay();
  c.ellipsoid([0, 9.3, -0.7], [3.05, 2.6, 2.8], { bone: 'hips', k: 1.5 });
  c.ellipsoid([0, 11.0, -0.1], [3.1, 3.0, 2.8], { bone: 'spine', k: 1.6 });
  c.ellipsoid([0, 13.1, 0.15], [4.3, 3.2, 3.2], { bone: 'chest', k: 1.4 });
  c.ellipsoid([0, 12.8, 1.7], [3.0, 2.7, 2.05], { bone: 'chest', k: 1.1 });
  c.cone([0, 14.3, 0.1], [0, 17.6, 0.8], 3.45, 3.0, { bone: 'neck', k: 1.3 });
  for (const [suf, s] of SIDES) {
    const m = (p) => mirror(p, s);
    const arm = { g: 'arm' + suf }, leg = { g: 'leg' + suf };
    const A = RIG.arm, L = RIG.leg;
    c.sphere(m([3.4, 13.9, -0.15]), 2.25, { bone: 'chest', k: 1.1 });
    c.cone(m(A.ua), m(A.fa), 1.9, 1.45, { bone: 'ua' + suf, k: 0.6, ...arm });
    c.cone(m(A.fa), m(A.ha), 1.55, 1.5, { bone: 'fa' + suf, k: 0.5, ...arm });
    c.cone(m(L.th), m(L.sh), 2.4, 1.62, { bone: 'th' + suf, k: 0.9, ...leg });
    c.ellipsoid(m([2.85, 7.9, 0.0]), [1.95, 2.45, 2.5], { bone: 'th' + suf, k: 0.9, ...leg });
    c.cone(m(L.sh), m(L.mt), 1.56, 1.12, { bone: 'sh' + suf, k: 0.6, ...leg });
    c.cone(m(L.mt), m([3.7, 1.45, 0.55]), 1.2, 1.38, { bone: 'mt' + suf, k: 0.45, ...leg });
  }
  return c;
}

/** 0..1 how blue-grey a point on the head is. */
function headPatch(lx, ly, lz) {
  const n1 = fbm(lx * 0.95 + 3.1, ly * 0.95, lz * 0.95), n2 = fbm(lx * 1.3, ly * 1.3 + 8.2, lz * 1.3);
  const x = lx + n1 * 0.55, y = ly + n2 * 0.5;
  // blaze edge: narrow up the forehead, swinging out around the muzzle
  const edge = y > 1.0 ? lerp(1.02, 0.72, smooth(1, 4, y)) : lerp(1.02, 2.95, smooth(0.6, -2.0, y));
  let m = smooth(edge - 0.1, edge + 0.1, x);
  const bottom = -1.35 - smooth(1.8, 3.8, x) * 0.9;
  m *= smooth(bottom - 0.12, bottom + 0.12, y);
  m *= smooth(-2.7, -1.8, lz + n1 * 1.4); // the back of the head is white
  return m;
}

const tmp = new THREE.Color();

function coat(color, x, y, z) {
  const n = fbm(x * 0.5, y * 0.5, z * 0.5);
  color.copy(WHITE).lerp(CREAM, Math.max(0, n * 1.3));
}

function blueCoat(x, y, z, out) {
  const n = fbm(x * 0.8 + 11, y * 0.8, z * 0.8);
  out.copy(BLUE);
  if (n > 0) out.lerp(BLUE_LIGHT, n * 0.9); else out.lerp(BLUE_DARK, -n * 0.9);
  return out;
}

function headPaint(x, y, z, nx, ny, nz, color, surf) {
  const lx = x - HC[0], ly = y - HC[1], lz = z - HC[2];
  const ax = Math.abs(lx);
  coat(color, x, y, z);
  surf[0] = 0.72; surf[1] = 0; surf[2] = 0;
  const patch = headPatch(lx, ly, lz);
  if (patch > 0) {
    blueCoat(x, y, z, tmp);
    const eye = Math.hypot(lx - 1.95, ly - 0.15, lz - 3.4);
    tmp.lerp(BLUE_DARK, (1 - smooth(0.9, 2.4, eye)) * 0.9);
    color.lerp(tmp, patch);
  }
  // pink muzzle, strongest around the mouth and nose, with puppy freckles
  const pm = 1 - smooth(1.1, 2.9, Math.hypot(lx * 0.82, (ly + 2.05) * 1.05, (lz - 5.0) * 0.8));
  color.lerp(PINK, pm * 0.78);
  if (lz > 3.6 && ly < -0.9 && noise3(x * 4.1, y * 4.1, z * 4.1) > 0.56) color.lerp(PINK_DEEP, pm * 0.8);
  // pinkish skin round the white-side eye
  if (lx < 0) {
    const e = Math.hypot(ax - 1.95, ly, lz - 3.4);
    color.lerp(PINK, (1 - smooth(0.9, 1.5, e)) * 0.55);
  }
  // wrinkle shading under the eyes and down the forehead
  const furrow = (1 - smooth(0.05, 0.3, ax)) * smooth(0.9, 1.6, ly) * smooth(2, 3, lz);
  color.multiplyScalar(1 - furrow * 0.14);
  const m = Math.hypot(lx / 1.4, (ly + 3.2) / 0.72, (lz - 2.9) / 2.0);
  if (m < 1.14 && ny < -0.15) { color.copy(MOUTH); surf[0] = 0.35; }
}

function jawPaint(x, y, z, nx, ny, nz, color, surf) {
  const lx = x - HC[0], ly = y - HC[1], lz = z - HC[2];
  coat(color, x, y, z);
  surf[0] = 0.72; surf[1] = 0; surf[2] = 0;
  color.lerp(PINK, smooth(2.8, 4.2, lz) * 0.45 + smooth(-3.2, -2.7, ly) * 0.35);
  if (ny > 0.3 && ly > -3.25 && Math.abs(lx) < 1.25 && lz < 4.0) { color.copy(MOUTH); surf[0] = 0.35; }
}

function bodyPaint(x, y, z, nx, ny, nz, color, surf) {
  coat(color, x, y, z);
  surf[0] = 0.72; surf[1] = 0; surf[2] = 0;
  const n1 = fbm(x * 0.6 + 5, y * 0.6, z * 0.6), n2 = fbm(x * 1.4, y * 1.4 + 3, z * 1.4);
  const w = n1 * 1.1 + n2 * 0.35;
  const ax = Math.abs(x);
  // solid blue-grey over the back, sides, shoulders and thighs; white neck, chest, belly and legs
  let m = 1 - smooth(0.75, 1.05, z + w * 0.9 - Math.max(0, ax - 2.4) * 0.6);
  m *= smooth(4.6, 5.0, y + w * 0.8);
  m *= 1 - smooth(14.6, 14.95, y + w * 0.5 - Math.max(0, ax - 2.6) * 0.5);
  m *= 1 - smooth(6.1, 6.4, ax + w * 0.6);
  if (m > 0) color.lerp(blueCoat(x, y, z, tmp), m);
}

function pawPaint(x, y, z, nx, ny, nz, color, surf) {
  coat(color, x, y, z);
  surf[0] = 0.72; surf[1] = 0; surf[2] = 0;
  color.lerp(PINK, (1 - smooth(0.2, 1.1, y)) * 0.35);
}

function buildEar(ctx, side, suf) {
  const B = V(mirror(h(2.7, 2.9, -0.4), side));
  const F = V(mirror(h(4.55, 3.7, 0.2), side)); // the fold
  const T = V(mirror(h(4.95, 1.25, 1.75), side));
  const facing = new THREE.Vector3(side * 0.42, 0.18, 1).normalize();
  const spine = (v, out) => {
    const a = (1 - v) * (1 - v), b = 2 * v * (1 - v), c = v * v;
    return out.set(B.x * a + F.x * b + T.x * c, B.y * a + F.y * b + T.y * c, B.z * a + F.z * b + T.z * c);
  };
  const tan = new THREE.Vector3(), across = new THREE.Vector3(), nrm = new THREE.Vector3(), p0 = new THREE.Vector3(), p1 = new THREE.Vector3();
  const width = (v) => (v < 0.4 ? lerp(2.1, 2.45, smooth(0, 0.4, v)) : 2.45 * Math.pow(Math.max(0, 1 - (v - 0.4) / 0.6), 0.95)) + 0.16;
  const at = (u, v, out, off) => {
    spine(Math.max(0, v - 0.02), p0); spine(Math.min(1, v + 0.02), p1);
    tan.subVectors(p1, p0).normalize();
    across.crossVectors(tan, facing).normalize();
    nrm.crossVectors(across, tan).normalize();
    if (nrm.dot(facing) < 0) nrm.negate();
    const s = u * 2 - 1;
    spine(v, out).addScaledVector(across, s * width(v) * 0.5);
    out.addScaledVector(nrm, (1 - s * s) * 0.5 * (1 - v * 0.5) * 0.7 + off * (0.25 + 0.75 * (1 - s ** 4)));
    return out;
  };
  const front = (u, v, out) => at(u, v, out, 0.14);
  const back = (u, v, out) => at(u, v, out, -0.2);
  const skin = (u, v) => {
    const w = smooth(0.18, 0.62, v);
    return [['ear' + suf, 1 - w], ['ear' + suf + '2', w]];
  };
  const before = ctx.mesh.I.length;
  // figure out which winding faces forward for this side
  const a = front(0.5, 0.5, new THREE.Vector3()), b = front(0.7, 0.5, new THREE.Vector3()), c = front(0.5, 0.65, new THREE.Vector3());
  const flip = b.sub(a).cross(c.sub(a)).dot(facing) < 0;
  ctx.mesh.addSheet({
    cols: 10, rows: 16, front, back, skin, flip, surf: [0.7, 0, 0], fur: [-1, 3],
    colorFront: (u, v, col, p) => {
      blueCoat(p.x, p.y, p.z, col);
      col.lerp(BLUE_LIGHT, smooth(0.45, 1, Math.abs(u * 2 - 1)) * 0.6);
      col.lerp(BLUE_DARK, (1 - smooth(0.0, 0.35, v)) * 0.4);
    },
    colorBack: (u, v, col, p) => {
      blueCoat(p.x, p.y, p.z, col);
      col.lerp(PINK, smooth(0.9, 0.3, Math.abs(u * 2 - 1)) * 0.55);
    },
  });
  // short velvet fuzz so the flap edge is soft
  ctx.mesh.addTufts({ triStart: before, triEnd: ctx.mesh.I.length }, {
    count: Math.round(260 * ctx.q.tufts), width: 0.09, lift: 0.3, seed: 51 + side,
    length: () => 0.28,
    flow: (p, n, out) => out.set(side * 0.3, -1, 0.2),
  });
}

export function buildCollar(ctx, clays, { a: colA = 0xff4fa3, b: colB = 0x17121a, tagColor = 0xffc640, lift = 0.1 } = {}) {
  const center = new THREE.Vector3(0, 15.3, 0.55);
  const tilt = 0.95; // lower at the front
  const segs = 40;
  const ring = (i, row) => {
    const a = (i / segs) * Math.PI * 2;
    const dir = [Math.sin(a), 0, Math.cos(a)];
    const yo = -Math.cos(a) * tilt + (row - 1) * 0.72;
    const from = [center.x, center.y + yo, center.z];
    let r = 0;
    for (const c of clays) r = Math.max(r, c.raySurface(from, dir, 8));
    return { p: new THREE.Vector3(from[0] + dir[0] * (r + lift), from[1], from[2] + dir[2] * (r + lift)), n: new THREE.Vector3(dir[0], 0, dir[2]) };
  };
  const rows = [0, 1, 2].map((row) => {
    const out = [];
    for (let i = 0; i < segs; i++) out.push(ring(i, row));
    // smooth the fitted radius so the band is an even hoop
    for (let it = 0; it < 4; it++) {
      const prev = out.map((o) => o.p.clone());
      for (let i = 0; i < segs; i++) out[i].p.lerp(prev[(i + 1) % segs].clone().add(prev[(i + segs - 1) % segs]).multiplyScalar(0.5), 0.5);
    }
    return out;
  });
  const skin = ctx.mesh.skinOf([['neck', 0.55], ['chest', 0.45]]);
  const black = C(colB), pink = C(colA);
  const surf = [0.42, 0, 0];
  const pinkSurf = [0.42, 0, 0.07];
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < segs; i++) {
      const j = (i + 1) % segs;
      const checker = (i + row) % 2 === 0;
      const col = checker ? pink : black;
      const quad = [rows[row][i], rows[row][j], rows[row + 1][j], rows[row + 1][i]];
      const ids = quad.map((q) => ctx.mesh.vert(q.p.x, q.p.y, q.p.z, q.n.x, q.n.y, q.n.z, col, checker ? pinkSurf : surf, skin));
      ctx.mesh.tri(ids[0], ids[1], ids[2]);
      ctx.mesh.tri(ids[0], ids[2], ids[3]);
    }
  }
  // piping along both edges
  for (const row of [0, 2]) {
    const pts = rows[row].map((q) => q.p.clone());
    pts.push(pts[0].clone());
    ctx.mesh.addTube(pts, { radius: () => 0.17, radial: 6, segments: 80, color: colB, surf, skin: () => [['neck', 0.55], ['chest', 0.45]], capStart: false, capEnd: false });
  }
  // gold tag on a little ring
  const front = rows[0][0].p;
  const ringGeo = new THREE.TorusGeometry(0.34, 0.09, 8, 18);
  ctx.mesh.addGeometry(ringGeo, { matrix: new THREE.Matrix4().makeTranslation(front.x, front.y - 0.32, front.z + 0.18), bone: 'chest', color: 0xffd25a, surf: [0.28, 0.85, 0.06] });
  const tag = new THREE.CylinderGeometry(0.82, 0.82, 0.2, 24);
  const tm = new THREE.Matrix4().compose(new THREE.Vector3(front.x, front.y - 1.35, front.z + 0.32), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 - 0.15, 0, 0)), new THREE.Vector3(1, 1, 1));
  ctx.mesh.addGeometry(tag, { matrix: tm, bone: 'chest', color: tagColor, surf: [0.3, 0.8, 0.08] });
  // embossed paw print on the tag
  const dot = (x, y, r) => ctx.mesh.addGeometry(new THREE.SphereGeometry(r, 8, 6), { matrix: tm.clone().multiply(new THREE.Matrix4().makeTranslation(x, 0.11, -y)).multiply(new THREE.Matrix4().makeScale(1, 0.4, 1)), bone: 'chest', color: 0x8a5a10, surf: [0.4, 0.6, 0] });
  dot(0, -0.16, 0.24);
  for (let i = 0; i < 3; i++) dot((i - 1) * 0.28, 0.24 - Math.abs(i - 1) * 0.1, 0.12);
}

function buildFace(ctx) {
  // big mottled puppy nose
  const nose = new THREE.SphereGeometry(1, 30, 22);
  const p = nose.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    p.setXYZ(i, x * (1.27 + y * 0.18), y * 0.86 - (y < 0 ? x * x * 0.08 : 0), z * 0.72);
  }
  nose.computeVertexNormals();
  ctx.mesh.addGeometry(nose, {
    matrix: new THREE.Matrix4().makeTranslation(...h(0, -1.02, 5.24)), bone: 'head', surf: [0.3, 0, 0],
    colorFn: (q, n, c, lx, ly, lz) => {
      c.copy(NOSE);
      const spot = noise3(q.x * 2.3 + 4, q.y * 2.3, q.z * 2.3);
      if (spot > 0.3) c.lerp(PINK_DEEP, smooth(0.3, 0.55, spot) * 0.75);
      // the pale pink patch on the upper right side of her nose, as in her photo
      const patch = smooth(0.0, 0.55, -lx + noise3(lx * 4 + 9, ly * 4, lz * 4) * 0.35) * smooth(-0.35, 0.2, ly);
      c.lerp(PINK_DEEP, patch * 0.3);
    },
  });
  for (const [, s] of SIDES) {
    const n = new THREE.SphereGeometry(1, 10, 8);
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...h(s * 0.56, -1.04, 5.82)), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, s * 0.5, s * 0.5)), new THREE.Vector3(0.24, 0.17, 0.14));
    ctx.mesh.addGeometry(n, { matrix: m, bone: 'head', color: 0x07040a, surf: [0.7, 0, 0] });
  }
  const tube = (pts, r, bone = 'head') => ctx.mesh.addTube(pts.map(V), { radius: (t) => r * (1 - t * 0.45), radial: 5, segments: 12, color: 0x5e2d38, surf: [0.55, 0, 0], skin: () => bone });
  tube([h(0, -1.6, 5.72), h(0, -2.1, 5.55), h(0, -2.62, 5.2)], 0.1);
  for (const [, s] of SIDES) {
    tube([h(0, -2.62, 5.2), h(s * 0.75, -3.05, 4.98), h(s * 1.55, -2.98, 4.55), h(s * 2.05, -2.62, 3.85)], 0.1);
    // whisker freckles and a few short white whiskers
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 2; j++) {
        const dot = new THREE.SphereGeometry(0.075, 6, 5);
        const at = h(s * (1.2 + i * 0.36), -1.85 - j * 0.4 - i * 0.08, 5.2 - i * 0.28 - j * 0.06);
        ctx.mesh.addGeometry(dot, { matrix: new THREE.Matrix4().makeTranslation(...at), bone: 'head', color: 0xb06a70, surf: [0.6, 0, 0] });
      }
      const a = V(h(s * (1.35 + i * 0.32), -2.0 - i * 0.16, 5.0 - i * 0.3));
      ctx.mesh.addTube([a, a.clone().add(new THREE.Vector3(s * 0.8, -0.05, 0.45)), a.clone().add(new THREE.Vector3(s * 1.65, -0.45, 0.35))], { radius: (t) => 0.035 * (1 - t * 0.8), radial: 3, segments: 6, color: 0xf6f1ea, surf: [0.4, 0, 0.1], skin: () => 'head', capStart: false });
    }
  }
  // puppy teeth
  const tooth = (at, dir, len, r, bone) => {
    const a = V(at), d = V(dir).normalize();
    ctx.mesh.addTube([a, a.clone().addScaledVector(d, len)], { radius: (t) => r * (1 - t * 0.9), radial: 5, segments: 3, color: 0xf7f2e6, surf: [0.25, 0, 0.04], skin: () => bone, capStart: false });
  };
  for (const [, s] of SIDES) {
    tooth(h(s * 0.95, -2.7, 4.5), [0, -1, 0], 0.55, 0.17, 'head');
    tooth(h(s * 0.82, -3.02, 3.95), [0, 1, 0], 0.4, 0.14, 'jaw');
    for (let i = 0; i < 3; i++) tooth(h(s * (0.13 + i * 0.22), -3.0, 4.18 - i * 0.05), [0, 1, 0.05], 0.2, 0.085, 'jaw');
  }
  // long pink tongue that can loll out over the chin
  const tp = [h(0, -3.1, 1.8), h(0, -2.82, 3.0), h(0, -2.8, 3.9), h(0, -3.0, 4.35)].map(V);
  ctx.mesh.addTube(tp, {
    radius: (t) => [0.55 + Math.sin(t * Math.PI * 0.75) * 0.55 - smooth(0.85, 1, t) * 0.22, 0.2],
    radial: 12, segments: 14, skin: () => 'tongue', surf: [0.32, 0, 0.03], up: new THREE.Vector3(0, 1, 0),
    colorFn: (q, t, c) => { c.copy(TONGUE); if (Math.abs(q.x) < 0.09) c.multiplyScalar(0.72); },
  });
}

function buildTail(ctx) {
  const pts = [new THREE.Vector3(0, 9.6, -2.2), ...RIG.tail.slice(1).map(V), V(TAIL_END)];
  const n = RIG.tail.length;
  const skin = (t) => {
    const f = Math.min(n - 1, Math.max(0, t * n - 0.35));
    const i = Math.floor(f), u = smooth(0.2, 0.8, f - i);
    if (i >= n - 1) return [['tail' + (n - 1), 1]];
    return [['tail' + i, 1 - u], ['tail' + (i + 1), u]];
  };
  ctx.mesh.addTube(pts, {
    radius: (t) => lerp(1.2, 0.36, Math.pow(t, 0.8)),
    radial: 14, segments: 24, skin, surf: [0.72, 0, 0], fur: 2,
    colorFn: (p, t, c) => {
      coat(c, p.x, p.y, p.z);
      const m = (1 - smooth(0.6, 0.78, t + noise3(p.x * 1.5, p.y * 1.5, p.z * 1.5) * 0.12));
      c.lerp(blueCoat(p.x, p.y, p.z, tmp), m);
    },
  });
}

function build(ctx) {
  const joints = limbJoints(RIG, 1.15);
  const body = addSkinned(ctx, bodyClay(), 0.37, bodyPaint, { joints, soft: 0.45 });
  const head = addSkinned(ctx, headClay(), 0.225, headPaint, { soft: 0.65 });
  addSkinned(ctx, jawClay(), 0.18, jawPaint, { iterations: 0 });

  // short velvety puppy coat
  ctx.mesh.addTufts(body, {
    count: Math.round(3400 * ctx.q.tufts), width: 0.13, lift: 0.22, seed: 5,
    length: (p) => (p.y > 13.4 && Math.abs(p.x) < 4.2 ? 0.1 : p.z > 1.5 && p.y > 11 ? 0.6 : 0.34), // flat under the collar
    flow: (p, n, out) => out.set(p.x * 0.1, -1, -0.45),
  });
  ctx.mesh.addTufts(head, {
    count: Math.round(2200 * ctx.q.tufts), width: 0.09, lift: 0.22, seed: 15,
    length: (p) => {
      const ly = p.y - HC[1], lz = p.z - HC[2];
      if (lz > 2.4 && ly < 1.2) return 0;
      return ly > 1.5 ? 0.3 : 0.36;
    },
    flow: (p, n, out) => out.set(p.x * 0.5, -0.5, -1),
  });
  buildTail(ctx);

  const handDir = V(RIG.arm.ha).sub(V(RIG.arm.fa)).normalize();
  const hands = [], feet = [];
  for (const [suf, s] of SIDES) {
    const hd = [handDir.x * s, handDir.y, handDir.z];
    const hp = V(mirror(RIG.arm.ha, s)).addScaledVector(V(hd), 0.6).toArray();
    const hm = pawMatrix(hp, hd);
    hands.push({ matrix: hm, bone: 'ha' + suf });
    const fm = pawMatrix(mirror(RIG.leg.ft, s), [s * 0.14, 0, 1]);
    feet.push({ matrix: fm, bone: 'ft' + suf });
    addPawDetails(ctx, { matrix: hm, bone: 'ha' + suf, clawBone: 'cl' + suf, size: 1.52, clawColor: 0xd9c3b8, beanColor: 0xdb8890, clawLength: 0.45, clawRadius: 0.13 });
    addPawDetails(ctx, { matrix: fm, bone: 'ft' + suf, size: 1.46, clawColor: 0xd9c3b8, beanColor: 0xdb8890, clawLength: 0.3, clawRadius: 0.11 });
  }
  addStamped(ctx, pawClay(1.52, { spread: 1.04 }), 0.25, hands, pawPaint);
  addStamped(ctx, pawClay(1.46, { spread: 1.04 }), 0.25, feet, pawPaint);

  buildFace(ctx);
  // fit the collar to the neck and chest only, so shoulders and cheeks do not flare it out
  const neck = new Clay();
  neck.cone([0, 14.3, 0.1], [0, 17.6, 0.8], 3.45, 3.0, { k: 1.3 });
  neck.cone(h(0, -1.9, -0.6), [0, 14.8, 0.2], 3.1, 3.45, { k: 1.3 });
  neck.ellipsoid([0, 13.1, 0.15], [4.0, 3.0, 3.2], { k: 1.4 });
  neck.ellipsoid([0, 12.8, 1.7], [3.0, 2.7, 2.05], { k: 1.1 });
  buildCollar(ctx, [neck]);
  for (const [suf, s] of SIDES) buildEar(ctx, s, suf);

  addEyes(ctx, { center: RIG.eye, radius: 0.64, yaw: 9 });
  addLids(ctx, {
    center: RIG.eye, radius: 0.67, yaw: 9, surf: [0.72, 0, 0], rim: 0x4a2a32,
    colorFn: (p, n, c, side) => {
      headPaint(p.x, p.y, p.z, n.x, n.y, n.z, c, [0, 0, 0]);
      if (side < 0) c.lerp(PINK, 0.35);
      c.multiplyScalar(0.8); // lids sit in the shade of the brow
    },
  });
}

export default {
  id: 'pumpkin',
  height: H,
  radius: 7,
  skeleton: makeSkeleton(RIG),
  build,
  jawMax: 0.62,
  tongueOut: 1.35,
  earFlop: 0.55,
  lids: { open: -0.74, closed: 1.0, tilt: -0.1, lowerOpen: 0.62, lowerClosed: -0.1 },
  fur: { length: 0.5, face: 0.35, paw: 0.7, tail: 0.9, ear: 0.45, density: 1.5, root: 0.62, tip: 1.14, sheen: 0.8, through: 0.3, clump: 0.15 },
  material: { pattern: 'fur', bump: 0.035, rim: 0xffd2b0, rimStrength: 0.16, rimPower: 3.0, fill: 0x17161c, ground: 0x0d0907 },
  eyes: { irisInner: 0x2c3a50, irisOuter: 0x55708f, sclera: 0x4a3c3e, irisSize: 0.95, pupil: [0.46, 0.46], glow: 0.05, ring: 0x0c0e16, variantInner: 0x3a2418, variantOuter: 0x2a8a70 },
  stance: {
    hy: -0.028, alx: 0.16, aly: -0.5, alz: 0.42, arx: 0.2, ary: -0.54, arz: 0.34, flx: 0.07, frx: 0.07,
    crx: 0.08, cry: -0.08, erx: 0.0, ery: 0.06, eyes: 1.0, jaw: 0.34, tongue: 0.85, tamp: 0.75, tspd: 10, cll: 0.2, clr: 0.2,
  },
  gait: { run: 'quad', stride: 0.3, lift: 0.23, bob: 0.018 },
  gallop: { pitch: 1.2, hipY: -0.11, handX: 0.19, footZ: -0.22, tail: 0.1 },
  sockets: {
    mouth: ['head', h(0, -2.7, 5.4)], eyes: ['head', h(0, 0, 4.0)], head: ['head', HC],
    chest: ['chest', [0, 13, 3.8]], handL: ['haL', [8.4, 7.4, 2.1]], handR: ['haR', [-8.4, 7.4, 2.1]],
    footL: ['ftL', [3.7, 0.5, 1.4]], footR: ['ftR', [-3.7, 0.5, 1.4]], tail: ['tail3', TAIL_END],
  },
  clips(lib) {
    const { P, stance, loop, shot, breathe, quadRun } = lib;

    loop('idle', (p, t, time, st) => {
      p.set(stance);
      breathe(p, time);
      // happy panting
      const pant = Math.sin(time * 9.5);
      p[P.jaw] += pant * 0.07;
      p[P.crx] += pant * 0.012;
      p[P.hy] += Math.abs(Math.sin(time * 4.75)) * 0.005;
      // wiggle butt, head tilts
      p[P.hry] += Math.sin(time * 5) * 0.055;
      p[P.cry] -= Math.sin(time * 5) * 0.035;
      const c = (time + st.seed * 1.7) % 7;
      const tilt = c > 4.4 && c < 6.3 ? Math.min(1, (c - 4.4) * 3.5) * Math.min(1, (6.3 - c) * 3.5) : 0;
      const dir = Math.floor((time + st.seed * 1.7) / 7) % 2 ? 1 : -1;
      p[P.erz] += tilt * 0.36 * dir;
      p[P.erx] += tilt * 0.06;
      p[P.jaw] *= 1 - tilt * 0.85;
      p[P.tongue] *= 1 - tilt * 0.8;
      p[P.ears] -= tilt * 0.35;
      p[P.ery] += Math.sin(time * 0.6 + st.seed) * 0.12 * (1 - tilt);
    });

    // play bow: chest down, butt up, tail going like a helicopter
    const bow = {
      hy: -0.1, hz: -0.1, hrx: 0.78, srx: 0.22, crx: 0.12, nrx: -0.4, erx: -0.72, cry: 0, ery: 0,
      alw: 1, arw: 1, albx: 0.2, arbx: 0.2, alby: 0.06, arby: 0.06, albz: 0.4, arbz: 0.4, palm: 1,
      flz: -0.1, frz: -0.12, flx: 0.14, frx: 0.14, jaw: 0.75, tongue: 1, eyes: 1.1, tup: 0.85, tamp: 1.1, tspd: 17, ears: -0.2,
    };
    const bark = { hy: 0.0, crx: -0.18, erx: -0.3, jaw: 1, tongue: 0.6, alx: 0.34, aly: -0.28, alz: 0.46, arx: 0.34, ary: -0.28, arz: 0.46, ears: -0.3, tup: 0.5, cry: 0 };
    shot('taunt', [
      [0, {}],
      [0.2, bow, 'back'],
      [0.72, bow],
      [0.82, bark, 'out'],
      [1, {}],
    ], (p, t, time) => {
      if (t > 0.2 && t < 0.72) {
        const s = Math.sin(time * 17);
        p[P.hry] += s * 0.14;
        p[P.jaw] = 0.45 + Math.max(0, Math.sin(time * 12)) * 0.55;
      }
    });

    // bouncing, spinning with joy
    loop('victory', (p, t, time) => {
      p.set(stance);
      const s = Math.sin(time * 7.2), a = Math.abs(s);
      p[P.by] = a * 0.085;
      p[P.hy] += -0.07 * (1 - a) + 0.01;
      p[P.fly] = a * 0.1; p[P.fry] = a * 0.1; p[P.flp] = a * 0.5; p[P.frp] = a * 0.5;
      p[P.alx] = 0.55; p[P.arx] = 0.55; p[P.aly] = 0.0 + a * 0.35; p[P.ary] = 0.0 + a * 0.35; p[P.alz] = 0.55; p[P.arz] = 0.55;
      p[P.erz] = Math.sin(time * 3.6) * 0.3; p[P.erx] = -0.14;
      p[P.hry] = Math.sin(time * 14) * 0.11; p[P.bry] = Math.sin(time * 1.8) * 0.5;
      p[P.jaw] = 0.62 + Math.sin(time * 14) * 0.2; p[P.tongue] = 1;
      p[P.tup] = 0.7; p[P.tamp] = 1.1; p[P.tspd] = 19;
    });

    shot('intro', [
      [0, bow],
      [0.26, bow],
      [0.36, { hy: -0.18, crx: 0.3, alx: 0.3, aly: -0.6, alz: 0.3, arx: 0.3, ary: -0.6, arz: 0.3, jaw: 0.3, tongue: 0.6 }],
      [0.48, { ...bark, by: 0.2, fly: 0.3, fry: 0.3, flp: 0.6, frp: 0.6, aly: 0.2, ary: 0.2 }, 'out'],
      [0.6, { hy: -0.13, crx: 0.22, erx: 0.05, jaw: 0.25 }, 'in'],
      [0.68, bark, 'back'],
      [0.74, { jaw: 0.15, erx: 0.06 }],
      [0.8, bark, 'back'],
      [0.9, bark],
      [1, {}],
    ], (p, t, time) => { if (t < 0.3) { p[P.hry] += Math.sin(time * 17) * 0.13; } });

    // Mega Bark: rear back for air, then three huge barks
    const inhale = { hy: -0.08, crx: -0.42, srx: -0.14, erx: -0.22, alx: 0.45, aly: -0.45, alz: -0.1, arx: 0.45, ary: -0.45, arz: -0.1, jaw: 0.12, tongue: 0, eyes: 0.25, glare: -0.2, cry: 0, ery: 0, ears: 0.5, glow: 0.3 };
    const blast = { hy: -0.11, hz: 0.07, hrx: 0.12, crx: 0.3, nrx: 0.1, erx: -0.3, alx: 0.4, aly: -0.55, alz: 0.1, arx: 0.4, ary: -0.55, arz: 0.1, jaw: 1.1, tongue: 0.5, eyes: 0.9, glare: 0.6, cry: 0, ery: 0, erz: 0, ears: 0.7, flx: 0.16, frx: 0.16, flz: 0.2, frz: -0.2, tup: 0.45, tamp: 0.2, glow: 0.8 };
    shot('special', [
      [0, {}],
      [0.27, inhale, 'out'],
      [0.35, blast, 'out3'],
      [0.85, blast],
      [1, {}],
    ], (p, t) => {
      if (t > 0.35 && t < 0.85) {
        const u = ((t - 0.35) / 0.5) * 3;
        const k = u - Math.floor(u);
        const open = k < 0.6 ? 1 : 0.25;
        p[P.jaw] = 0.3 + open * 0.85;
        p[P.erx] += (1 - open) * 0.24;
        p[P.crx] -= (1 - open) * 0.12;
        p[P.shake] = open * 0.8;
      }
    });

    // The Zoomies: wind up in a play bow, then an all-fours tongue-out sprint
    const zoomWind = lib.K([[0, {}], [0.55, { ...bow, hz: -0.14, tongue: 0.4, jaw: 0.3, glare: 0.8 }], [1, bow]]);
    lib.clips.ultimate = {
      loop: false,
      dur: 2.5,
      fn: (p, t, time, st) => {
        if (t < 0.35) {
          zoomWind.sample(t / 0.35, p);
          p[P.hry] += Math.sin(time * 22) * 0.12;
          p[P.glow] = t * 2;
        } else {
          quadRun(p, time * 19, time, st);
          p[P.tongue] = 1; p[P.jaw] = 0.7; p[P.eyes] = 1.15; p[P.ears] = 0.9; p[P.glow] = 0.8;
          p[P.tamp] = 0.8; p[P.tspd] = 22;
          if (t > 0.85) {
            const k = lib.ease.io((t - 0.85) / 0.15);
            for (let i = 0; i < p.length; i++) p[i] += (stance[i] - p[i]) * k;
          }
        }
      },
    };

    // flop down, chin on paws
    const prone = {
      hy: -0.215, hz: -0.06, hrx: 1.36, srx: 0.08, crx: 0.02, nrx: -0.5, erx: -0.78, erz: 0.14, cry: 0, ery: 0,
      alw: 1, arw: 1, albx: 0.13, arbx: 0.13, alby: 0.07, arby: 0.07, albz: 0.55, arbz: 0.55, palm: 1,
      flz: -0.34, frz: -0.3, flx: 0.3, frx: 0.3, flp: 1.3, frp: 1.3, jaw: 0.04, tongue: 0, eyes: 0.55, glare: -1.2, ears: 0.5, tup: -0.7, tamp: 0.06, tspd: 2,
    };
    shot('defeat', [
      [0, {}],
      [0.2, { crx: -0.3, erx: -0.3, erz: 0.35, jaw: 0.6, eyes: 0.1, hz: -0.05, alx: 0.5, aly: -0.2, arx: 0.5, ary: -0.2 }],
      [0.48, { hy: -0.16, crx: 0.35, erx: 0.3, eyes: 0.3, glare: -1, jaw: 0.2, tongue: 0, tamp: 0.1 }],
      [0.74, prone, 'in'],
      [0.84, { ...prone, hy: -0.195, erx: -0.95 }, 'out'],
      [1, prone],
    ]);
  },
};
