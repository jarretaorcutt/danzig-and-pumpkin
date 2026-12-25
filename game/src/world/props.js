// Street-level things a monster can grab, kick about and throw: cars, buses, cable cars, trees,
// lamp posts and rooftop hardware. One instanced mesh per kind.
import * as THREE from 'three';
import { Geo, chunkGeometry, rng } from './util.js';
import { RUBBLE_GLSL } from './debris.js';

const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _dq = new THREE.Quaternion();
const _e = new THREE.Euler();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

const DARK = 0x0b0c10, GLASS = 0x0d1420, CHROME = 0x9aa0a8;

// Surface hints travel in the glow attribute as negative numbers: red = roughness, green = leaf, blue = broken masonry.
const PAINT = { glow: 0xff0000, k: -0.36 }, SHINY = { glow: 0xff0000, k: -0.14 }, LEAF = { glow: 0x00ff00, k: -1 }, STONE = { glow: 0x0000ff, k: -1 };

let fine = true; // false while building for low quality: fewer triangles

function wheels(g, hw, y, zs, r = 0.75) {
  for (const z of zs) {
    for (const x of [-hw, hw]) {
      const s = Math.sign(x);
      if (!fine) {
        g.cyl(r, r, 0.55, 10, 0x08080a, { x, y, z, rz: Math.PI / 2 });
        g.cyl(r * 0.45, r * 0.45, 0.62, 6, CHROME, { x, y, z, rz: Math.PI / 2 });
        continue;
      }
      g.cyl(r, r, 0.55, 16, 0x08080a, { x, y, z, rz: Math.PI / 2 });
      g.cyl(r * 0.62, r * 0.62, 0.62, 12, 0x2a2c32, { x, y, z, rz: Math.PI / 2, ...PAINT });
      for (let i = 0; i < 5; i++) g.box(0.66, r * 1.15, 0.13, CHROME, { x, y, z, rx: (i / 5) * Math.PI, ...PAINT });
      g.cyl(r * 0.2, r * 0.2, 0.7, 8, CHROME, { x: x + s * 0.02, y, z, rz: Math.PI / 2, ...PAINT });
    }
  }
}

function lamps(g, hw, y, zf, zb) {
  for (const x of [-hw, hw]) {
    g.box(0.9, 0.44, 0.1, CHROME, { x, y, z: zf - 0.03, ...PAINT });
    g.box(0.72, 0.3, 0.14, 0xfff6d8, { x, y, z: zf, glow: 0xfff0c8, k: 3 });
    g.box(0.85, 0.28, 0.14, 0x701010, { x, y, z: zb, glow: 0xff1408, k: 1.9 });
  }
}

/** Side outline [z, y] pushed out to width w, with rounded edges. */
function slab(g, pts, w, color, o = {}, bevel = 0.12, arches = null) {
  if (!fine) { bevel = 0; if (arches) arches = null; }
  const sh = new THREE.Shape();
  sh.moveTo(pts[0][0], pts[0][1]);
  if (arches) for (const [z, r] of arches) { sh.lineTo(z - r, pts[0][1]); sh.absarc(z, pts[0][1], r, Math.PI, 0, true); }
  for (let i = 1; i < pts.length; i++) sh.lineTo(pts[i][0], pts[i][1]);
  sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, { depth: w - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 6 });
  geo.translate(0, 0, -(w - bevel * 2) / 2);
  geo.rotateY(-Math.PI / 2);
  g.add(geo, color, o);
}

/** Bodywork shared by the ordinary cars: shell with wheel arches, glasshouse, pillars, trim. */
function coupe(g, { w = 3.6, z0 = -4.05, z1 = 4.05, hood = 0.3, deck = 0.36, cab = [1.75, 0.55, -1.9, -3.0], top = 1.42, wheel = 2.5, r = 0.95 }) {
  const yb = -0.95;
  slab(g, [[z0 + 0.1, yb], [z1 - 0.1, yb], [z1, -0.45], [z1 - 0.12, hood - 0.2], [cab[0], hood + 0.12], [cab[3], deck + 0.08], [z0 + 0.12, deck - 0.05], [z0, -0.3]],
    w, 0xffffff, PAINT, 0.14, [[-wheel, r], [wheel, r]]);
  slab(g, [[cab[0], hood], [cab[1], top], [cab[2], top], [cab[3], deck]], w - 0.5, GLASS, SHINY, 0.1);
  slab(g, [[cab[1] + 0.12, top - 0.05], [cab[1] - 0.2, top + 0.13], [cab[2] + 0.2, top + 0.13], [cab[2] - 0.12, top - 0.05]], w - 0.42, 0xffffff, PAINT, 0.08);
  const hx = w / 2 - 0.27;
  for (const x of [-hx, hx]) {
    g.beam(x, hood + 0.05, cab[0], x, top, cab[1], 0.13, 0xffffff, PAINT);
    g.beam(x, deck, cab[3], x, top, cab[2], 0.2, 0xffffff, PAINT);
    g.beam(x, hood, (cab[0] + cab[3]) / 2 + 0.2, x, top, (cab[0] + cab[3]) / 2 + 0.2, 0.14, 0x101014);
    if (!fine) continue;
    const s = Math.sign(x);
    g.box(0.36, 0.24, 0.2, 0xffffff, { x: s * (w / 2 + 0.12), y: hood + 0.25, z: cab[0] - 0.35, ...PAINT });
    g.box(0.05, 0.05, z1 - z0 - 1.2, CHROME, { x: s * (w / 2 + 0.01), y: -0.05, ...PAINT });
    for (const z of [cab[0] - 0.5, (cab[0] + cab[3]) / 2 + 0.2]) g.box(0.03, 0.8, 0.05, DARK, { x: s * (w / 2 + 0.005), y: -0.3, z });
  }
  if (!fine) return;
  // bumpers, grille, number plates
  g.box(w - 0.2, 0.32, 0.3, 0x24262c, { y: -0.78, z: z1 - 0.06 });
  g.box(w - 0.2, 0.32, 0.3, 0x24262c, { y: -0.78, z: z0 + 0.06 });
  g.box(w * 0.36, 0.34, 0.1, DARK, { y: -0.32, z: z1 });
  for (let i = 0; i < 3; i++) g.box(w * 0.36, 0.04, 0.14, CHROME, { y: -0.43 + i * 0.11, z: z1, ...PAINT });
  g.box(0.9, 0.26, 0.08, 0xe8e6da, { y: -0.45, z: z0 - 0.01 });
}

/** A ball of loose leaves (two-sided triangles) whose normals point outwards, so it shades like one soft mass. */
function leaves(g, cx, cy, cz, r, n, colors, seed, { flat = 1, size = 0.75, droop = 0 } = {}) {
  const rand = rng(seed), pos = colors.map(() => []), nor = colors.map(() => []);
  const N = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), P = new THREE.Vector3(), V = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    N.set(rand() - 0.5, rand() - 0.42, rand() - 0.5).normalize();
    P.copy(N).multiplyScalar(r * (0.82 + rand() * 0.3));
    P.y *= flat;
    A.set(rand() - 0.5, rand() - 0.5 - droop, rand() - 0.5).normalize();
    B.crossVectors(N, A).normalize();
    const k = Math.min(colors.length - 1, Math.max(0, Math.floor((N.y * 0.5 + 0.5) * colors.length + (rand() - 0.5) * 1.3)));
    const s = size * (0.7 + rand() * 0.7);
    const tri = [[-0.5, 0], [0.5, 0], [0, 1.15]].map(([a, b]) => V.copy(P).addScaledVector(B, a * s).addScaledVector(A, b * s).toArray());
    for (const q of [0, 1, 2, 2, 1, 0]) {
      pos[k].push(tri[q][0] + cx, tri[q][1] + cy, tri[q][2] + cz);
      nor[k].push(N.x, N.y, N.z);
    }
  }
  colors.forEach((c, k) => {
    if (!pos[k].length) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos[k], 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor[k], 3));
    g.add(geo, c, LEAF);
  });
}

/** One skirt of a fir tree: a cone with a ragged, drooping hem. */
function skirt(g, r, h, y, color, seed) {
  const rand = rng(seed), seg = 22, geo = new THREE.ConeGeometry(r, h, seg, 2);
  const p = geo.attributes.position;
  const jag = Array.from({ length: seg + 1 }, (_, i) => (i % 2 ? 0.76 : 1.06) + rand() * 0.12);
  for (let i = 0; i < p.count; i++) {
    const rr = Math.hypot(p.getX(i), p.getZ(i));
    if (rr < 1e-3) continue;
    const a = Math.round(((Math.atan2(p.getX(i), p.getZ(i)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2) * seg) % seg;
    const k = rr > r * 0.7 ? jag[a] : 0.86;
    p.setXYZ(i, p.getX(i) * k, p.getY(i) - (rr > r * 0.7 ? (k - 0.76) * h * 0.35 : 0), p.getZ(i) * k);
  }
  geo.computeVertexNormals();
  g.add(geo, color, { y, ...LEAF });
}

function fir(hi, snow) {
  const g = new Geo(true);
  g.cyl(0.35, 0.55, 3, 8, 0x3d2a1e, { y: -4.5 });
  const n = hi ? 7 : 3;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), r = 3.4 - 2.5 * t, h = hi ? 2.9 - 0.7 * t : 4.4 - t, y = -2.4 + (hi ? 6.9 : 5.6) * t;
    const c = new THREE.Color(0x173f28).lerp(new THREE.Color(0x35784a), t);
    skirt(g, r, h, y, c, 40 + i);
    if (snow) skirt(g, r * 0.8, h * 0.78, y + h * 0.17, 0xe6f0ff, 40 + i);
  }
  return g.build();
}

const BUILDERS = {
  sedan: () => {
    const g = new Geo(true);
    coupe(g, {});
    lamps(g, 1.25, -0.2, 4.03, -4.03);
    wheels(g, 1.6, -0.72, [2.5, -2.5]);
    return g.build();
  },
  taxi: () => {
    const g = new Geo(true);
    coupe(g, {});
    g.box(1.6, 0.16, 0.8, DARK, { y: 1.62, z: -0.6 });
    g.box(1.5, 0.5, 0.6, 0x201800, { y: 1.92, z: -0.6, glow: 0xffc030, k: 2.4 });
    for (let i = -7; i < 8; i++) for (const x of [-1.81, 1.81]) g.box(0.04, 0.17, 0.22, i % 2 ? DARK : 0xf0f0f0, { x, y: 0.06 + (i % 2 ? 0.08 : -0.08), z: i * 0.24 - 0.2 });
    lamps(g, 1.25, -0.2, 4.03, -4.03);
    wheels(g, 1.6, -0.72, [2.5, -2.5]);
    return g.build();
  },
  sports: () => {
    const g = new Geo(true);
    coupe(g, { w: 3.75, z0: -4.1, z1: 4.2, hood: 0.02, deck: 0.22, cab: [1.6, -0.1, -1.7, -3.3], top: 1.0, wheel: 2.6 });
    g.box(3.7, 0.12, 0.8, 0xffffff, { y: 0.78, z: -3.75, rx: 0.12, ...PAINT });
    for (const x of [-1.4, 1.4]) g.box(0.12, 0.5, 0.4, DARK, { x, y: 0.5, z: -3.7 });
    for (const x of [-0.35, 0.35]) slab(g, [[4.0, -0.2], [1.7, 0.18], [1.7, 0.2], [4.0, -0.16]].map(([z, y]) => [z, y + 0.03]), 0.34, 0xf4f4f4, { x, ...PAINT }, 0.01);
    lamps(g, 1.35, -0.38, 4.15, -4.1);
    wheels(g, 1.65, -0.68, [2.6, -2.6], 0.76);
    return g.build();
  },
  // a long fifties cruiser: tail fins, two-tone paint, whitewalls and a lot of chrome
  cruiser: () => {
    const g = new Geo(true);
    coupe(g, { w: 3.8, z0: -4.9, z1: 4.6, hood: 0.34, deck: 0.38, cab: [1.5, 0.7, -1.3, -2.1], top: 1.36, wheel: 2.8, r: 0.98 });
    slab(g, [[0.9, 1.3], [0.6, 1.56], [-1.2, 1.56], [-1.5, 1.3]], 3.5, 0xf8f4ea, PAINT, 0.08);
    for (const s of [-1, 1]) {
      slab(g, [[-5.1, 0.3], [-5.0, 1.15], [-4.6, 1.05], [-1.6, 0.36], [-1.6, 0.2]], 0.24, 0xffffff, { x: s * 1.75, ...PAINT }, 0.04);
      g.cone(0.3, 0.7, 10, 0xc01414, { x: s * 1.75, y: 0.62, z: -5.15, rx: -Math.PI / 2, glow: 0xff1a0c, k: 2 });
      g.box(0.05, 0.42, 5.6, 0xf8f4ea, { x: s * 1.92, y: -0.18, z: -0.9, ...PAINT });
      for (const y of [0.05, -0.42]) g.box(0.08, 0.07, 6.2, CHROME, { x: s * 1.94, y, z: -0.8, ...PAINT });
      for (const z of [2.8, -2.8]) g.torus(0.56, 0.09, 6, 18, 0xf6f2e8, { x: s * 1.99, y: -0.72, z, ry: Math.PI / 2 });
      g.sphere(0.36, 10, 8, CHROME, { x: s * 0.8, y: -0.62, z: 4.72, ...PAINT });
    }
    g.box(3.9, 0.36, 0.34, CHROME, { y: -0.66, z: 4.62, ...PAINT });
    g.box(3.9, 0.36, 0.34, CHROME, { y: -0.66, z: -4.92, ...PAINT });
    g.cone(0.16, 0.8, 8, CHROME, { y: 0.52, z: 4.1, rx: Math.PI / 2, ...PAINT });
    lamps(g, 1.3, -0.14, 4.6, -4.92);
    wheels(g, 1.68, -0.72, [2.8, -2.8]);
    return g.build();
  },
  // a chopped hot rod: big rear wheels, bare engine, side pipes and flames
  hotrod: () => {
    const g = new Geo(true), yb = -0.6;
    slab(g, [[-3.4, yb], [1.2, yb], [1.2, 0.55], [-2.9, 0.6], [-3.5, 0.1]], 3.0, 0xffffff, PAINT, 0.14);
    slab(g, [[0.7, 0.5], [0.4, 1.35], [-1.7, 1.35], [-2.1, 0.5]], 2.6, GLASS, SHINY, 0.08);
    slab(g, [[0.5, 1.3], [0.3, 1.5], [-1.65, 1.5], [-1.8, 1.3]], 2.8, 0xffffff, PAINT, 0.08);
    slab(g, [[1.1, yb], [3.9, yb], [3.9, 0.25], [1.1, 0.4]], 1.5, 0xffffff, PAINT, 0.08);
    g.box(1.7, 1.15, 0.3, CHROME, { y: -0.12, z: 4.0, ...PAINT });
    for (let i = 0; i < 5; i++) g.box(0.12, 0.95, 0.1, DARK, { x: -0.6 + i * 0.3, y: -0.12, z: 4.16 });
    g.box(1.0, 0.5, 1.5, CHROME, { y: 0.55, z: 2.5, ...PAINT });
    for (const z of [2.0, 2.9]) g.cyl(0.3, 0.38, 0.45, 10, CHROME, { y: 0.98, z, ...PAINT });
    for (const s of [-1, 1]) {
      g.cyl(0.16, 0.16, 3.2, 8, CHROME, { x: s * 1.62, y: -0.55, z: 0.2, rx: Math.PI / 2, ...PAINT });
      for (let i = 0; i < 4; i++) g.beam(s * 0.6, 0.35, 1.8 + i * 0.5, s * 1.25, -0.4, 1.5 + i * 0.5, 0.14, CHROME, PAINT);
      for (let i = 0; i < 4; i++) g.cone(0.3 - i * 0.03, 1.8 - i * 0.2, 4, i % 2 ? 0xffd040 : 0xff7a10, { x: s * 1.5, y: 0.34 - i * 0.24, z: 0.1 - i * 0.12, rx: -Math.PI / 2, sx: 0.25, glow: 0xff7a10, k: 0.35 });
      g.sphere(0.42, 12, 8, CHROME, { x: s * 1.15, y: 0.25, z: 3.7, ...PAINT });
      g.sphere(0.32, 10, 8, 0xfff6d8, { x: s * 1.15, y: 0.25, z: 3.9, glow: 0xfff0c8, k: 3 });
      g.box(0.4, 0.3, 0.14, 0x701010, { x: s * 1.1, y: 0.1, z: -3.5, glow: 0xff1408, k: 2 });
    }
    wheels(g, 1.75, -0.45, [-2.4], 1.02);
    wheels(g, 1.5, -0.78, [3.1], 0.7);
    return g.build();
  },
  pickup: () => {
    const g = new Geo(true);
    const yb = -0.85;
    slab(g, [[-4.3, yb], [4.3, yb], [4.4, 0.1], [4.2, 0.55], [2.3, 0.75], [-4.3, 0.75]], 3.85, 0xffffff, PAINT, 0.13, [[-2.8, 1.12], [2.7, 1.12]]);
    slab(g, [[2.2, 0.7], [1.5, 1.85], [-0.5, 1.85], [-0.7, 0.7]], 3.4, GLASS, SHINY, 0.1);
    slab(g, [[1.6, 1.8], [1.4, 2.02], [-0.45, 2.02], [-0.6, 1.8]], 3.5, 0xffffff, PAINT, 0.08);
    for (const x of [-1.6, 1.6]) {
      g.beam(x, 0.7, 2.2, x, 1.85, 1.5, 0.14, 0xffffff, PAINT);
      g.beam(x, 0.7, -0.65, x, 1.85, -0.5, 0.24, 0xffffff, PAINT);
      g.box(0.2, 0.3, 3.4, 0xffffff, { x: x * 1.12, y: 0.85, z: -2.5, ...PAINT });
    }
    g.box(3.0, 0.1, 3.2, DARK, { y: 0.78, z: -2.5 });
    g.box(1.3, 0.9, 1.3, 0x7a5a38, { x: -0.6, y: 1.2, z: -2.9 });
    g.cyl(0.4, 0.4, 1.0, 10, 0xc84a20, { x: 0.8, y: 1.25, z: -1.9 });
    g.box(1.7, 0.5, 0.1, DARK, { y: 0.0, z: 4.36 });
    g.box(3.7, 0.36, 0.34, CHROME, { y: -0.65, z: 4.35, ...PAINT });
    g.box(3.7, 0.36, 0.34, CHROME, { y: -0.65, z: -4.3, ...PAINT });
    lamps(g, 1.4, 0.05, 4.38, -4.32);
    wheels(g, 1.72, -0.75, [2.7, -2.8], 0.92);
    return g.build();
  },
  limo: () => {
    const g = new Geo(true);
    coupe(g, { z0: -7.05, z1: 7.05, cab: [4.7, 3.6, -4.9, -5.9], wheel: 5 });
    g.box(3.14, 0.5, 8.0, 0x180a20, { y: 0.9, z: -0.7, glow: 0xc040d0, k: 0.22 });
    for (let i = 0; i < 5; i++) g.box(3.2, 1.0, 0.2, 0xffffff, { y: 0.88, z: -4.4 + i * 1.9, ...PAINT });
    g.box(3.66, 0.12, 13, CHROME, { y: -0.55, ...PAINT });
    lamps(g, 1.25, -0.2, 7.03, -7.03);
    wheels(g, 1.6, -0.72, [5, -5]);
    return g.build();
  },
  bus: () => {
    const g = new Geo(true);
    slab(g, [[-8.4, -1.65], [8.4, -1.65], [8.55, 0.2], [8.2, 1.95], [-8.45, 1.95]], 4.6, 0xffffff, PAINT, 0.16, [[-5.2, 1.25], [5.6, 1.25]]);
    g.box(4.63, 0.3, 16.2, 0xf4f4f4, { y: -0.35 });
    for (const x of [-2.5, 2.5]) g.box(0.3, 0.8, 0.25, DARK, { x, y: 1.2, z: 8.6 });
    g.box(4.68, 1.35, 15.4, 0x20242c, { y: 0.8, z: -0.3, glow: 0xffe0a8, k: 0.55 });
    for (let i = 0; i < 8; i++) g.box(4.72, 1.4, 0.22, 0xffffff, { y: 0.8, z: -7.2 + i * 2.05 });
    g.box(4.2, 1.9, 0.14, 0x20242c, { y: 0.55, z: 8.52, glow: 0xffe8c0, k: 0.3 });
    g.box(3.2, 0.55, 0.16, DARK, { y: 1.75, z: 8.55, glow: 0xffa020, k: 1.6 });
    g.box(3.4, 0.4, 5, 0xd8d8d8, { y: 2.15, z: -2 });
    lamps(g, 1.6, -0.85, 8.55, -8.55);
    wheels(g, 2.15, -1.6, [5.6, -5.2], 1.05);
    return g.build();
  },
  cablecar: () => {
    const g = new Geo(true);
    const red = 0x8e2a1e, cream = 0xe9d8b0, gold = 0xc9972f;
    g.box(4.4, 1.7, 11, red, { y: -1.35 });
    g.box(4.48, 0.18, 11.1, gold, { y: -0.55 });
    g.box(4.48, 0.18, 11.1, gold, { y: -2.12 });
    g.box(4.1, 2.2, 4.6, 0x3a2416, { y: 0.55, glow: 0xffc878, k: 0.75 });
    for (let i = -2; i <= 2; i++) g.box(4.2, 2.25, 0.18, cream, { y: 0.55, z: i * 1.15 });
    for (const x of [-2.05, 2.05]) for (const z of [-5.2, -3.7, 3.7, 5.2]) g.box(0.2, 2.3, 0.2, cream, { x, y: 0.6, z });
    g.box(4.7, 0.35, 11.6, cream, { y: 1.85 });
    g.box(3.2, 0.7, 9.2, red, { y: 2.3 });
    g.box(3.25, 0.34, 8.4, 0x2a1a10, { y: 2.3, glow: 0xffd890, k: 1.2 });
    g.box(3.4, 0.18, 9.6, cream, { y: 2.72 });
    g.cyl(0.3, 0.3, 0.3, 8, gold, { y: -0.2, z: 5.6, rx: Math.PI / 2, glow: 0xfff0c0, k: 3 });
    wheels(g, 1.6, -2.15, [3.4, -3.4], 0.55);
    return g.build();
  },
  watertower: () => {
    const g = new Geo(true);
    for (const x of [-1.8, 1.8]) for (const z of [-1.8, 1.8]) g.beam(x, -4.2, z, x * 0.75, -0.8, z * 0.75, 0.32, 0x3a2b20);
    g.beam(-1.6, -3, -1.6, 1.6, -1.6, -1.6, 0.16, 0x3a2b20);
    g.beam(-1.6, -3, 1.6, 1.6, -1.6, 1.6, 0.16, 0x3a2b20);
    g.cyl(2.7, 2.7, 3.8, 14, 0x7a5636, { y: 1.1 });
    for (const y of [-0.5, 1.1, 2.7]) g.cyl(2.78, 2.78, 0.18, 14, 0x2a2a2e, { y });
    g.cone(3.1, 1.7, 14, 0x4a4650, { y: 3.85 });
    return g.build();
  },
  ac: () => {
    const g = new Geo(true);
    g.box(4.2, 2.0, 3.2, 0x8c929a, {});
    g.box(4.3, 0.2, 3.3, 0x5c6068, { y: 1.05 });
    for (const x of [-1, 1]) {
      g.cyl(0.85, 0.85, 0.3, 12, 0x2c3036, { x, y: 1.25 });
      g.box(1.5, 0.06, 0.18, 0x777d85, { x, y: 1.43, ry: 0.6 });
    }
    for (let i = 0; i < 5; i++) g.box(4.26, 0.1, 2.6, 0x50545c, { y: -0.7 + i * 0.35 });
    return g.build();
  },
  dish: () => {
    const g = new Geo(true);
    g.cyl(0.25, 0.35, 2.2, 8, 0x60656d, { y: -0.9 });
    g.cyl(2.3, 0.3, 0.8, 18, 0xd8dbe0, { y: 0.45, rx: 0.75 });
    g.beam(0, 0.5, 0.2, 0, 1.6, 1.6, 0.14, 0x60656d);
    g.sphere(0.25, 8, 6, 0x701010, { y: 1.65, z: 1.65, glow: 0xff2010, k: 3 });
    return g.build();
  },
  tree: (hi) => {
    const g = new Geo(true);
    g.cyl(0.32, 0.6, 4.4, 8, 0x4a3323, { y: -2.9 });
    g.beam(0, -1.6, 0, 1.5, 1.2, 0.6, 0.28, 0x4a3323);
    g.beam(0, -1.8, 0, -1.5, 0.9, -0.8, 0.26, 0x4a3323);
    const cols = [0x1a4220, 0x2c6a30, 0x4c8f3a, 0x7fb04a];
    [[0, 0.8, 0, 2.7], [1.5, 2.0, 0.7, 2.0], [-1.6, 1.6, -0.8, 1.8], [-0.2, 3.3, 0.2, 1.6], [0.4, 1.2, -1.7, 1.6]].forEach(([x, y, z, r], i) => {
      g.ico(r * 0.86, 1, 0x1f4d26, { x, y, z, ...LEAF });
      if (hi) leaves(g, x, y, z, r, 60 + ((r * 40) | 0), cols, 70 + i);
    });
    return g.build();
  },
  pine: (hi) => fir(hi, false),
  palm: () => {
    const g = new Geo(true);
    g.cyl(0.42, 0.62, 4, 7, 0x8a6a48, { y: -4 });
    g.cyl(0.36, 0.42, 4, 7, 0x7d5f40, { x: 0.18, y: 0 });
    g.cyl(0.3, 0.36, 3.2, 7, 0x8a6a48, { x: 0.45, y: 3.4, rz: -0.1 });
    // arching fronds: a chain of folded leaflets
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2 + (i % 2) * 0.2, c = Math.cos(a), s = Math.sin(a), up = i % 2 ? 0.7 : 1.5;
      let px = 0.6, py = 5.0, pz = 0;
      for (let k = 1; k <= 4; k++) {
        const t = k / 4, r = 5.0 * t, y = 5.0 + up * Math.sin(t * 2.4) * 1.3 - t * t * 2.6;
        const x = 0.6 + c * r, z = s * r, w = [0.9, 1.25, 1.0, 0.45][k - 1];
        g.beam(px, py, pz, x, y, z, w, k > 2 ? 0x5fa03c : 0x3f7a2c, { thickZ: 0.1, ...LEAF });
        px = x; py = y; pz = z;
      }
    }
    g.ico(0.75, 0, 0x6b4a2a, { x: 0.6, y: 4.9 });
    return g.build();
  },
  lamp: () => {
    const g = new Geo(true);
    const iron = 0x22252c;
    g.cyl(0.18, 0.3, 8.6, 10, iron, { y: -0.4 });
    g.cyl(0.5, 0.72, 0.9, 10, iron, { y: -4.2 });
    g.cyl(0.36, 0.5, 0.3, 10, iron, { y: -3.6 });
    let px = 0, py = 3.8;
    for (let i = 1; i <= 5; i++) {   // swan neck
      const a = (i / 5) * 1.5, x = 1.5 * (1 - Math.cos(a)), y = 3.8 + 0.6 * Math.sin(a);
      g.beam(px, py, 0, x, y, 0, 0.17, iron);
      px = x; py = y;
    }
    g.cyl(0.35, 0.75, 0.42, 12, iron, { x: 2.0, y: 4.2 });
    g.cyl(0.6, 0.6, 0.14, 12, 0xfff0c8, { x: 2.0, y: 3.95, glow: 0xffc870, k: 3 });
    // street furniture that shows how big everything else is: banner, litter bin, parking sign
    g.box(0.08, 2.4, 1.0, 0x6a2a9a, { x: 0, y: 1.6, z: 0.75 });
    g.box(0.1, 0.4, 0.6, 0xffd060, { x: 0, y: 1.9, z: 0.75 });
    for (const y of [0.36, 2.84]) g.box(0.07, 0.07, 1.2, iron, { y, z: 0.65 });
    g.cyl(0.42, 0.36, 1.2, 10, 0x2e5a46, { x: -0.9, y: -4.0 });
    g.cyl(0.46, 0.46, 0.14, 10, 0x15181c, { x: -0.9, y: -3.36 });
    g.box(0.06, 0.8, 0.6, 0x2a62c8, { x: 0.02, y: -0.9, z: -0.4 });
    return g.build();
  },
  globe: () => {
    const g = new Geo(true);
    g.cyl(0.2, 0.34, 8, 8, 0x1d3a34, { y: -0.6 });
    g.cyl(0.6, 0.7, 0.8, 8, 0x1d3a34, { y: -4.3 });
    g.box(2.6, 0.2, 0.2, 0x1d3a34, { y: 3.1 });
    for (const x of [-1.25, 1.25]) g.sphere(0.6, 10, 8, 0xfff2d0, { x, y: 3.8, glow: 0xffd08a, k: 1.35 });
    g.sphere(0.72, 10, 8, 0xfff2d0, { y: 4.4, glow: 0xffd08a, k: 1.35 });
    return g.build();
  },
  snowpine: (hi) => {
    if (hi) return fir(true, true);
    const g = new Geo(true);
    g.cyl(0.35, 0.55, 3, 7, 0x3d2a1e, { y: -4.5 });
    for (const [r, h, y, c] of [[3.2, 4.6, -1.4, 0x1c4a34], [2.6, 4.0, 0.9, 0x22583c], [1.9, 3.8, 3.2, 0x286445]]) {
      g.cone(r, h, 9, c, { y });
      g.cone(r * 0.72, h * 0.72, 9, 0xe6f0ff, { y: y + h * 0.17 });
    }
    return g.build();
  },
  // the same tree for a whole hillside of them
  slopepine: (hi) => {
    const g = new Geo(true), n = hi ? 4 : 3;
    g.cyl(0.35, 0.55, 3, 6, 0x3d2a1e, { y: -4.5 });
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), r = 3.4 - 2.0 * t, h = 4.4 - 0.9 * t, y = -2.0 + 5.6 * t, c = new THREE.Color(0x1a4630).lerp(new THREE.Color(0x35784a), t).getHex();
      g.cone(r, h, 8, c, { y, ry: i });
      g.cone(r * 0.78, h * 0.76, 8, 0xe6f0ff, { y: y + h * 0.17, ry: i });
    }
    return g.build();
  },
  candylamp: () => {
    const g = new Geo(true);
    for (let i = 0; i < 9; i++) g.cyl(0.42, 0.42, 0.86, 10, i % 2 ? 0xf6f6ff : 0xd8182a, { y: -4.2 + i * 0.86 });
    for (let i = 0; i < 7; i++) {
      const a = Math.PI - (i / 6) * Math.PI * 1.05;
      g.cyl(0.42, 0.42, 0.9, 10, i % 2 ? 0xd8182a : 0xf6f6ff, { x: 1.45 + Math.cos(a) * 1.45, y: 3.2 + Math.sin(a) * 1.45, rz: a });
    }
    g.sphere(0.62, 10, 8, 0xfff2d0, { x: 2.9, y: 2.3, glow: 0xffc870, k: 1.7 });
    return g.build();
  },
  present: () => {
    const g = new Geo(true);
    g.box(4, 3.4, 4, 0xffffff, { y: -0.4 });
    g.box(4.35, 0.8, 4.35, 0xffffff, { y: 1.3 });
    g.box(0.8, 4.4, 4.45, 0xffffff, { y: -0.1, glow: 0xffc02a, k: 0.55 });
    g.box(4.45, 4.4, 0.8, 0xffffff, { y: -0.1, glow: 0xffc02a, k: 0.55 });
    for (const s of [-1, 1]) g.torus(0.75, 0.24, 6, 12, 0xffffff, { x: s * 0.8, y: 2.5, rz: s * 0.5, glow: 0xffc02a, k: 0.55 });
    return g.build();
  },
  snowman: () => {
    const g = new Geo(true);
    g.sphere(2.3, 14, 10, 0xeef4ff, { y: -2.4 });
    g.sphere(1.7, 14, 10, 0xf4f8ff, { y: 0.7 });
    g.sphere(1.2, 14, 10, 0xffffff, { y: 3.0 });
    g.cone(0.25, 1.5, 7, 0xff7a1a, { y: 3.0, z: 1.8, rx: Math.PI / 2 });
    for (const x of [-0.42, 0.42]) g.sphere(0.17, 6, 5, 0x101014, { x, y: 3.35, z: 1.08 });
    for (const y of [0.2, 0.9, 1.6]) g.sphere(0.2, 6, 5, 0x101014, { y, z: 1.66 - Math.abs(y - 0.7) * 0.16 });
    g.torus(1.15, 0.34, 7, 16, 0xd8182a, { y: 2.1, rx: Math.PI / 2 });
    g.box(0.6, 1.8, 0.25, 0xd8182a, { x: 0.8, y: 1.3, z: 1.6, rz: 0.15 });
    g.cyl(1.35, 1.35, 0.2, 14, 0x16161c, { y: 3.95 });
    g.cyl(0.85, 0.85, 1.4, 14, 0x16161c, { y: 4.7 });
    g.cyl(0.88, 0.88, 0.3, 14, 0x1f9a4a, { y: 4.2 });
    g.beam(-1.5, 0.9, 0, -3.3, 2.3, 0.3, 0.2, 0x4a3020);
    g.beam(1.5, 0.9, 0, 3.3, 2.0, 0.5, 0.2, 0x4a3020);
    return g.build();
  },
  sleigh: () => {
    const g = new Geo(true);
    for (const x of [-1.5, 1.5]) {
      g.box(0.24, 0.24, 8, 0xe8b838, { x, y: -1.45 });
      g.beam(x, -1.45, 4, x, -0.2, 5.2, 0.24, 0xe8b838);
      for (const z of [-2.4, 0, 2.4]) g.box(0.18, 0.9, 0.18, 0xe8b838, { x, y: -1, z });
    }
    g.box(3.4, 1.3, 6.6, 0xffffff, { y: 0 });
    g.box(3.6, 1.5, 0.5, 0xffffff, { y: 1.1, z: -3.2, rx: -0.2 });
    g.box(3.4, 1.4, 0.5, 0xffffff, { y: 0.8, z: 3.2, rx: 0.45 });
    g.box(3.7, 0.2, 6.8, 0xe8b838, { y: 0.72 });
    g.ico(1.7, 1, 0x8a5a30, { y: 1.3, z: -1.2 });
    g.box(1.2, 1.2, 1.2, 0x2a9a50, { x: -0.7, y: 1.2, z: 1.2, ry: 0.4 });
    g.box(1.1, 0.9, 1.1, 0x3a7ae0, { x: 0.8, y: 1.1, z: 1.0, ry: -0.3 });
    lamps(g, 1.3, 0.2, 3.5, -3.5);
    return g.build();
  },
  toytrain: () => {
    const g = new Geo(true);
    wheels(g, 1.9, -1.5, [-3, 0, 3], 1.0);
    g.box(3.4, 1.0, 9, 0x2a2a34, { y: -0.7 });
    g.cyl(1.5, 1.5, 5.4, 14, 0xffffff, { y: 0.9, z: 1.2, rx: Math.PI / 2 });
    g.cyl(1.6, 1.6, 0.4, 14, 0xe8b838, { y: 0.9, z: 3.9, rx: Math.PI / 2 });
    g.box(3.5, 3.6, 2.8, 0xffffff, { y: 1.4, z: -2.8 });
    g.box(4.1, 0.4, 3.4, 0xe8b838, { y: 3.4, z: -2.8 });
    g.box(3.6, 1.1, 1.6, 0x0d1420, { y: 2.2, z: -2.8, glow: 0xffc870, k: 0.8 });
    g.cyl(0.75, 0.4, 1.7, 10, 0xe8b838, { y: 2.9, z: 2.9 });
    g.sphere(0.5, 8, 6, 0xfff6d8, { y: 1.5, z: 4.2, glow: 0xfff0c0, k: 2 });
    return g.build();
  },
  toywagon: () => {
    const g = new Geo(true);
    wheels(g, 1.8, -1.5, [-2.4, 2.4], 0.9);
    g.box(3.6, 1.9, 7.6, 0xffffff, { y: -0.1 });
    g.box(3.9, 0.3, 7.9, 0xe8b838, { y: 0.9 });
    g.box(1.6, 1.6, 1.6, 0xd8182a, { x: -0.6, y: 1.7, z: 2, ry: 0.3 });
    g.box(1.9, 1.5, 1.9, 0x2a9a50, { x: 0.5, y: 1.6, z: -0.2, ry: -0.2 });
    g.box(1.5, 1.9, 1.5, 0x3a7ae0, { x: -0.4, y: 1.8, z: -2.3, ry: 0.5 });
    return g.build();
  },
  /** A one-armed bandit as tall as a bus is long. Faces +Z; jackpot.js puts real reels in the window when it is smashed. */
  slot: () => {
    const g = new Geo(true);
    const RED = 0xb8102e, PLUM = 0x3a0f5c, GOLD = 0xf0b428, seg = fine ? 14 : 8;
    const seven = (x, y, z, s, glow, k) => {
      g.box(0.62 * s, 0.17 * s, 0.1, glow, { x, y: y + 0.34 * s, z, glow, k });
      g.box(0.18 * s, 0.72 * s, 0.1, glow, { x: x + 0.07 * s, y: y - 0.04 * s, z, rz: -0.4, glow, k });
    };
    g.box(4.7, 0.5, 3.7, 0x14101c, { y: -3.35, ...PAINT });
    g.box(4.8, 0.14, 3.8, GOLD, { y: -3.05, ...SHINY });
    slab(g, [[-1.6, -3], [1.35, -3], [1.35, -1.1], [2.0, -0.6], [2.0, -0.28], [1.05, 0.05], [1.05, 2.4], [0.75, 2.7], [-1.6, 2.7]], 4.2, RED, PAINT, 0.16);
    // belly glass with a gold paw print
    g.box(3.3, 1.55, 0.12, PLUM, { y: -2.0, z: 1.4, glow: 0x8a2be2, k: 0.3 });
    g.sphere(0.46, seg, 8, GOLD, { y: -2.22, z: 1.46, sx: 1.15, sy: 0.9, sz: 0.2, glow: 0xffb020, k: 0.8 });
    for (const [x, y] of [[-0.62, -1.82], [-0.23, -1.52], [0.23, -1.52], [0.62, -1.82]]) g.sphere(0.2, 10, 6, GOLD, { x, y, z: 1.46, sy: 1.25, sz: 0.4, glow: 0xffb020, k: 0.8 });
    // console, buttons and coin tray
    [0xff3a5a, 0xffc030, 0x40e0ff, 0x60ff70, 0xff5ad0].forEach((c, i) => g.cyl(0.2, 0.24, 0.16, 10, c, { x: -1.4 + i * 0.7, y: -0.05, z: 1.58, rx: 0.34, glow: c, k: 0.8 }));
    g.box(2.6, 0.5, 0.9, GOLD, { y: -2.98, z: 1.95, ...SHINY });
    g.box(2.2, 0.34, 0.6, DARK, { y: -2.84, z: 1.98 });
    for (const [x, z] of [[-0.7, 1.9], [-0.2, 2.05], [0.35, 1.92], [0.8, 2.05]]) g.cyl(0.24, 0.24, 0.08, 10, 0xffd860, { x, y: -2.66, z, rx: 0.3, rz: x * 0.4, ...SHINY });
    // the window: three reels behind a gold frame
    g.box(3.5, 1.6, 0.1, DARK, { y: 1.2, z: 1.06 });
    for (const x of [-1.08, 0, 1.08]) { g.box(0.98, 1.34, 0.08, 0xfff4dc, { x, y: 1.2, z: 1.12, glow: 0xffe8c0, k: 0.2 }); seven(x - 0.04, 1.2, 1.18, 1.05, 0xc00820, 0.35); }
    for (const y of [0.32, 2.08]) g.box(3.8, 0.24, 0.62, GOLD, { y, z: 1.34, ...SHINY });
    for (const x of [-1.78, 1.78]) g.box(0.24, 1.9, 0.62, GOLD, { x, y: 1.2, z: 1.34, ...SHINY });
    if (fine) for (let i = 0; i < 9; i++) for (const y of [0.32, 2.08]) g.sphere(0.09, 6, 4, 0xfff0b0, { x: -1.6 + i * 0.4, y, z: 1.68, glow: 0xffd070, k: 1.5 });
    // marquee
    g.box(4.6, 1.3, 2.3, PLUM, { y: 3.25, z: -0.2, ...PAINT });
    g.box(4.1, 0.95, 0.1, 0x240838, { y: 3.25, z: 0.98, glow: 0xff2a90, k: 0.4 });
    for (const x of [-1.15, 0, 1.15]) seven(x - 0.05, 3.25, 1.05, 1.1, 0xffc030, 1.35);
    g.cyl(2.3, 2.3, 2.1, fine ? 28 : 14, RED, { y: 3.85, z: -0.2, rx: Math.PI / 2, sz: 0.36, ...PAINT });
    g.torus(2.3, 0.1, 6, fine ? 40 : 18, 0xff50b0, { y: 3.85, z: 0.88, sy: 0.36, glow: 0xff2a90, k: 1.5 });
    g.ico(0.42, 0, 0xffd860, { y: 4.35, z: 0.95, sz: 0.4, glow: 0xffb020, k: 1.1 });
    // neon up both edges
    for (const s of [-1, 1]) {
      g.cyl(0.09, 0.09, 5.5, 8, 0xff50b0, { x: s * 2.18, y: -0.3, z: 1.12, glow: 0xff2a90, k: 1.5 });
      g.cyl(0.07, 0.07, 5.5, 8, 0x60e8ff, { x: s * 2.2, y: -0.3, z: -1.5, glow: 0x20c8ff, k: 1.5 });
      g.box(0.06, 3.4, 1.7, PLUM, { x: s * 2.13, y: 0.5, z: -0.4, glow: 0x8a2be2, k: 0.35 });
    }
    // the arm
    g.cyl(0.42, 0.42, 0.5, seg, GOLD, { x: 2.4, y: -0.1, z: 0.2, rz: Math.PI / 2, ...SHINY });
    g.beam(2.62, -0.1, 0.2, 2.9, 2.35, 0.5, 0.2, 0xd8dce4, SHINY);
    g.sphere(0.42, seg, 8, 0xff2038, { x: 2.93, y: 2.6, z: 0.53, glow: 0xff1828, k: 1.1 });
    return g.build();
  },
  // ---- ski resort (cabins and chairs hang from the middle of the prop up to their cable)
  gondola: () => {
    const g = new Geo(true);
    g.box(4.6, 1.7, 5.4, 0xffffff, { y: -1.45, ...PAINT });
    g.box(4.2, 0.5, 5.0, 0x2a2e38, { y: -2.45 });
    g.box(4.5, 2.0, 5.3, 0x1c2c40, { y: 0.4, glow: 0xffe2a8, k: 0.38 });
    for (const x of [-2.2, 0, 2.2]) for (const z of [-2.62, 2.62]) g.box(0.24, 2.1, 0.2, 0xffffff, { x, y: 0.4, z });
    for (const x of [-2.27, 2.27]) for (const z of [-2.6, 0, 2.6]) g.box(0.2, 2.1, 0.24, 0xffffff, { x, y: 0.4, z });
    g.box(4.75, 0.45, 5.55, 0xffffff, { y: 1.62 });
    g.box(3.9, 0.4, 4.7, 0xe8f0fc, { y: 1.98 });
    g.box(4.66, 0.3, 5.46, 0xf4f6fa, { y: -0.72 });
    for (const x of [-2.5, 2.5]) for (let i = 0; i < 4; i++) g.box(0.16, 3, 0.16, [0xff4030, 0x30b0ff, 0xffc020, 0x40d070][i], { x, y: -0.7, z: -1.5 + i * 0.55, rx: 0.06 });   // skis in the rack outside
    g.box(0.36, 3.5, 0.5, 0x4a505c, { y: 3.8 });
    g.box(0.5, 0.6, 2.6, 0x4a505c, { y: 5.6 });
    return g.build();
  },
  chair: () => {
    const g = new Geo(true);
    g.box(5.6, 0.35, 1.5, 0xffffff, { y: -0.9, ...PAINT });
    g.box(5.6, 1.5, 0.3, 0xffffff, { y: -0.1, z: -0.8, rx: -0.14, ...PAINT });
    g.box(5.4, 0.22, 0.22, 0x3a404c, { y: 0.2, z: 1.0 });
    g.box(5.0, 0.18, 0.5, 0x3a404c, { y: -1.75, z: 1.5 });
    for (const x of [-2.75, 2.75]) { g.beam(x, -0.9, -0.8, x, 1.5, -0.9, 0.24, 0x5a616e); g.beam(x, 0.2, 1, x, 0.5, -0.8, 0.18, 0x3a404c); g.beam(x, 0.1, 1, x, -1.75, 1.5, 0.14, 0x3a404c); }
    g.beam(-2.75, 1.5, -0.9, 2.75, 1.5, -0.9, 0.26, 0x5a616e);
    g.box(0.3, 4.2, 0.4, 0x5a616e, { y: 3.5, z: -0.6 });
    g.box(0.4, 0.5, 1.8, 0x5a616e, { y: 5.6, z: -0.4 });
    return g.build();
  },
  snowcat: () => {
    const g = new Geo(true);
    for (const x of [-2.2, 2.2]) {
      g.box(1.5, 0.9, 7.4, DARK, { x, y: -1.35 });
      for (let i = 0; i < 13; i++) g.box(1.7, 0.18, 0.2, 0x7a828e, { x, y: -0.86, z: -3.6 + i * 0.6 });
      for (let i = 0; i < 5; i++) g.cyl(0.42, 0.42, 1.6, 10, 0x4a505a, { x, y: -1.4, z: -2.8 + i * 1.4, rz: Math.PI / 2 });
    }
    g.box(3.6, 1.1, 6.4, 0xffffff, { y: -0.6, ...PAINT });
    slab(g, [[-0.6, 0], [2.6, 0], [2.1, 2.1], [-0.4, 2.1]], 3.5, 0xffffff, PAINT, 0.12);
    slab(g, [[-0.45, 0.35], [2.5, 0.35], [2.12, 1.85], [-0.25, 1.85]], 3.56, 0x1a2836, { glow: 0xffe0a0, k: 0.25 }, 0.05);
    g.box(3.0, 0.24, 0.5, 0xffc030, { y: 2.25, z: 1.2, glow: 0xffa820, k: 1.2 });
    for (const x of [-1.2, -0.4, 0.4, 1.2]) g.box(0.5, 0.36, 0.16, 0xfff4d8, { x, y: 1.95, z: 2.15, glow: 0xfff0c8, k: 1.6 });
    g.box(7.4, 1.5, 0.3, 0xffb020, { y: -1.0, z: 4.7, rx: -0.2, ...PAINT });                      // blade
    for (const x of [-1.4, 1.4]) g.beam(x, -0.9, 3, x, -1.0, 4.6, 0.3, 0x4a505a);
    g.cyl(0.6, 0.6, 6.4, 12, 0x3a404c, { y: -1.35, z: -4.7, rz: Math.PI / 2 });                       // tiller
    g.box(6.6, 0.16, 1.7, 0x2c313c, { y: -1.55, z: -5.4, rx: 0.12 });
    return g.build();
  },
  snowmobile: () => {
    const g = new Geo(true);
    g.box(0.9, 0.5, 3.2, DARK, { y: -0.75, z: -0.4 });
    slab(g, [[-1.7, -0.5], [1.8, -0.5], [2.0, -0.1], [0.9, 0.55], [-1.6, 0.25]], 1.5, 0xffffff, PAINT, 0.12);
    g.box(0.8, 0.32, 1.9, 0x1a1c22, { y: 0.42, z: -0.7 });
    g.box(1.1, 0.7, 0.1, 0x8fc4e8, { y: 0.85, z: 0.95, rx: -0.5 });
    for (const x of [-0.85, 0.85]) { g.box(0.3, 0.12, 1.9, 0x30343c, { x, y: -0.94, z: 1.5 }); g.beam(x, -0.9, 1.5, x * 0.6, -0.2, 1.3, 0.12, 0x5a616e); }
    g.box(0.7, 0.22, 0.12, 0xfff4d8, { y: 0.05, z: 1.98, glow: 0xfff0c8, k: 1.5 });
    return g.build();
  },
  skirack: () => {
    const g = new Geo(true);
    for (const x of [-3.2, 3.2]) { g.box(0.36, 2.6, 0.36, 0x6a4426, { x, y: -0.5 }); g.box(0.5, 0.3, 2.2, 0x6a4426, { x, y: -1.65 }); }
    for (const y of [0.35, -0.9]) g.box(6.8, 0.3, 0.3, 0x7c5230, { y });
    const hot = [0xff3b30, 0xffc21a, 0x25c2ff, 0x3ad06a, 0xff5fb0, 0x8a5cff, 0xff8a1f, 0xf4f8ff];
    for (let i = 0; i < 11; i++) {
      const x = -2.75 + i * 0.55, s = i % 2 ? 1 : -1, w = i % 4 === 3 ? 0.46 : 0.17;
      g.box(w, 3.3, 0.09, hot[(i * 3) % 8], { x, y: 0.05, z: 0.36 * s, rx: 0.13 * s });
      if (w < 0.2) g.box(w, 3.3, 0.09, hot[(i * 3) % 8], { x: x + 0.2, y: 0.05, z: 0.36 * s, rx: 0.13 * s });
    }
    return g.build();
  },
  snowgun: () => {
    const g = new Geo(true);
    for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.283; g.beam(0, -0.4, 0, Math.sin(a) * 1.7, -2.5, Math.cos(a) * 1.7, 0.26, 0x4a505a); }
    g.cyl(0.24, 0.24, 1.4, 8, 0x4a505a, { y: 0 });
    g.cyl(1.5, 1.35, 2.6, 16, 0xffffff, { y: 1.3, rx: Math.PI / 2 - 0.35, ...PAINT });
    g.torus(1.5, 0.2, 6, 18, 0x2c313c, { y: 1.75, z: 1.2, rx: -0.35 });
    g.cyl(1.28, 1.28, 0.1, 16, 0x14181f, { y: 1.72, z: 1.1, rx: Math.PI / 2 - 0.35 });
    for (let i = 0; i < 4; i++) g.box(2.3, 0.2, 0.1, 0x9aa4b2, { y: 1.75, z: 1.2, rx: -0.35, rz: i * 0.785 });
    g.box(0.8, 0.9, 0.6, 0xffc030, { x: 0, y: 0, z: -0.8 });
    return g.build();
  },
  firepit: () => {
    const g = new Geo(true);
    for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283; g.box(1.35, 1.1, 0.8, i % 2 ? 0x8a8078 : 0x746a64, { x: Math.sin(a) * 1.8, y: -0.75, z: Math.cos(a) * 1.8, ry: a }); }
    g.cyl(1.6, 1.6, 0.3, 12, 0x201410, { y: -0.6, glow: 0xff5010, k: 1.4 });
    for (let i = 0; i < 3; i++) g.cyl(0.2, 0.2, 2.2, 6, 0x4a2c18, { y: -0.35, ry: i * 1.05, rz: 1.25 });
    for (const [x, z, h, c] of [[0, 0, 2.0, 0xffa030], [0.5, 0.3, 1.4, 0xff7018], [-0.5, 0.2, 1.5, 0xff8420], [0.1, -0.5, 1.2, 0xffc850]]) g.cone(0.42, h, 6, c, { x, y: -0.35 + h / 2, z, glow: c, k: 2.2 });
    for (let i = 0; i < 4; i++) {                                                                      // log benches
      const a = (i / 4) * 6.283 + 0.78;
      g.cyl(0.45, 0.45, 3, 8, 0x6a4426, { x: Math.sin(a) * 4, y: -0.8, z: Math.cos(a) * 4, ry: a, rz: Math.PI / 2 });
    }
    return g.build();
  },
  slalom: () => {
    const g = new Geo(true);
    for (const x of [-2.4, 2.4]) g.cyl(0.14, 0.14, 5, 6, 0xffffff, { x });
    g.box(4.7, 2.2, 0.1, 0xffffff, { y: 1.1, ...PAINT });
    g.box(4.74, 0.5, 0.14, 0xffffff, { y: 1.1, glow: 0xffffff, k: 0.15 });
    return g.build();
  },
  floodlight: () => {
    const g = new Geo(true);
    g.cyl(0.24, 0.42, 14, 8, 0x5a6270, { y: 0 });
    g.box(5, 0.3, 0.3, 0x4a505c, { y: 6.6, z: 0.3 });
    for (const y of [6.1, 7.2]) for (const x of [-1.8, -0.6, 0.6, 1.8]) {
      g.box(1, 0.8, 0.6, 0x30353f, { x, y, z: 0.6, rx: 0.5 });
      g.box(0.84, 0.64, 0.1, 0xf4f8ff, { x, y: y - 0.16, z: 0.88, rx: 0.5, glow: 0xe4eeff, k: 1.5 });
    }
    return g.build();
  },
  brolly: () => {
    const g = new Geo(true);
    g.cyl(0.12, 0.12, 5, 6, 0x7c5230, { y: 0 });
    g.cone(2.9, 1.3, 8, 0xffffff, { y: 1.9 });
    g.cone(2.0, 0.7, 8, 0xf2f7ff, { y: 2.42 });
    g.cyl(1.3, 1.3, 0.16, 12, 0x7c5230, { y: -0.9 });
    for (let i = 0; i < 4; i++) { const a = i * 1.571; g.box(1.3, 0.2, 0.7, 0x8a5c36, { x: Math.sin(a) * 2.1, y: -1.5, z: Math.cos(a) * 2.1, ry: a }); g.box(0.3, 0.9, 0.3, 0x6a4426, { x: Math.sin(a) * 2.1, y: -2, z: Math.cos(a) * 2.1 }); }
    g.cyl(0.16, 0.12, 0.3, 6, 0xd04030, { x: 0.6, y: -0.66, z: 0.3 });
    g.cyl(0.16, 0.12, 0.3, 6, 0x3070d0, { x: -0.5, y: -0.66, z: -0.4 });
    return g.build();
  },
  rubble: () => {
    const g = new Geo(true);
    g.add(chunkGeometry(31), 0xffffff, { sx: 4.4, sy: 3.4, sz: 4.0, ...STONE });
    g.add(chunkGeometry(8), 0xffffff, { x: 1.4, y: 1.2, sx: 2.4, sy: 2.2, sz: 2.4, ...STONE });
    for (const [z, e, y] of [[-1, 3.2, 0.3], [0.2, 2.9, -0.4], [1.1, 3.4, 0.1]]) {
      const d = z > 0 ? -1 : 1;
      g.beam(0, y, z, d * e, y + 0.2, z, 0.14, 0x4a2212);
      g.beam(d * e, y + 0.2, z, d * (e + 0.5), y + 1.0, z + 0.2, 0.14, 0x4a2212);
    }
    return g.build();
  },
};

// Light each kind throws around itself. halo: [x, y, z, size, colour, strength, facing z], pool: [x, z, half width, half length, colour, strength],
// shaft: [x, top y, z, colour, strength].
const HEAD = 0xffe6b0, TAIL = 0xff1a0c, WARM = 0xffc070;
const beams = (hw, y, zf, zb) => ({
  halo: [[-hw, y, zf + 0.15, 1.5, HEAD, 0.75, 1], [hw, y, zf + 0.15, 1.5, HEAD, 0.75, 1], [-hw, y, zb - 0.15, 1.0, TAIL, 0.6, -1], [hw, y, zb - 0.15, 1.0, TAIL, 0.6, -1]],
  pool: [[-hw * 0.8, zf + 5.2, 2.6, 5.6, HEAD, 0.3], [hw * 0.8, zf + 5.2, 2.6, 5.6, HEAD, 0.3], [0, zb - 1.6, 2.8, 2.4, TAIL, 0.28]],
});
const LIGHTS = {
  sedan: beams(1.25, -0.2, 4.03, -4.03), taxi: beams(1.25, -0.2, 4.03, -4.03), sports: beams(1.35, -0.38, 4.15, -4.1), cruiser: beams(1.3, -0.14, 4.7, -5), hotrod: beams(1.15, 0.25, 4, -3.5),
  pickup: beams(1.4, 0.05, 4.38, -4.32), limo: beams(1.25, -0.2, 7.03, -7.03), bus: beams(1.6, -0.85, 8.6, -8.55),
  lamp: { halo: [[2.0, 3.85, 0, 2.6, WARM, 0.7, 0]], shaft: [[2.0, 3.85, 0, WARM, 0.17]] },
  globe: { halo: [[-1.25, 3.8, 0, 2.0, WARM, 0.4, 0], [1.25, 3.8, 0, 2.0, WARM, 0.4, 0], [0, 4.4, 0, 2.4, WARM, 0.45, 0]] },
  candylamp: { halo: [[2.9, 2.3, 0, 2.6, WARM, 0.7, 0]], shaft: [[2.9, 2.2, 0, WARM, 0.14]] },
  cablecar: { halo: [[0, -0.2, 5.8, 2.2, HEAD, 0.8, 1]], pool: [[0, 9.5, 3, 5, HEAD, 0.3]] },
  slot: { halo: [[0, 3.6, 1.2, 3.4, 0xff50b0, 0.16, 1], [2.93, 2.6, 0.6, 0.9, 0xff3040, 0.3, 0]], pool: [[0, 5.2, 4.6, 4.4, 0xff50b0, 0.26]] },
  gondola: { halo: [[0, 0.4, 0, 4.2, WARM, 0.22, 0]] },
  snowcat: { halo: [[-0.8, 1.95, 2.3, 2, HEAD, 0.8, 1], [0.8, 1.95, 2.3, 2, HEAD, 0.8, 1], [0, 2.4, 1.2, 1.6, 0xffa020, 0.5, 0]], pool: [[0, 9, 5, 6.5, HEAD, 0.4]] },
  snowmobile: { halo: [[0, 0.05, 2.1, 1.4, HEAD, 0.8, 1]], pool: [[0, 6.5, 2.2, 5, HEAD, 0.3]] },
  firepit: { halo: [[0, 0.6, 0, 5, 0xff8a30, 0.6, 0]], pool: [[0, 0, 9, 9, 0xff8030, 0.42]] },
  floodlight: { halo: [[-1.2, 6.6, 1, 4, 0xdce8ff, 0.7, 0], [1.2, 6.6, 1, 4, 0xdce8ff, 0.7, 0]], shaft: [[0, 6.4, 1.4, 0xc8dcff, 0.1]] },
  toytrain: { halo: [[0, 1.5, 4.5, 2.2, HEAD, 0.8, 1]], pool: [[0, 8.5, 3, 5, HEAD, 0.3]] },
};

function lightGeometry(def, halfH, n) {
  const pos = [], k = [], col = [], idx = [], c = new THREE.Color();
  const quad = (pts, colour, strength) => {
    const b = pos.length / 3;
    c.set(colour).multiplyScalar(strength);
    for (const p of pts) { pos.push(p[0], p[1], p[2]); k.push(p[3], p[4], p[5], p[6]); col.push(c.r, c.g, c.b); }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  };
  const Q = [[-1, -1], [1, -1], [1, 1], [-1, 1]], floor = -halfH + 0.16;
  // aK: corner x, corner y, size, type (0 pool, 1 halo, 2 / 3 halo that only shines forwards / backwards, 4 shaft)
  for (const [x, y, z, s, co, st, f] of def.halo || []) quad(Q.map(([a, b]) => [x, y, z, a, b, s, f > 0 ? 2 : f < 0 ? 3 : 1]), co, st);
  for (const [x, z, w, l, co, st] of def.pool || []) quad([[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([a, b]) => [x + a * w, floor, z + b * l, a, b, 0, 0]), co, st);
  for (const [x, y, z, co, st] of def.shaft || []) quad(Q.map(([a, b]) => [x, b > 0 ? y : floor, z, a, b, b > 0 ? 0.5 : 3.4, 4]), co, st);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aK', new THREE.Float32BufferAttribute(k, 4));
  g.setAttribute('aCol', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aOn', new THREE.InstancedBufferAttribute(new Float32Array(n).fill(1), 1));
  g.setIndex(idx);
  return g;
}

const lightMaterial = (night) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  uniforms: { uNight: night },
  vertexShader: /* glsl */`
    attribute vec4 aK; attribute vec3 aCol; attribute float aOn; uniform float uNight;
    varying vec3 vC; varying vec3 vQ;
    void main() {
      mat4 im = modelMatrix * instanceMatrix;
      vec4 w = im * vec4(position, 1.0);
      float on = aOn * mix(0.35, 1.0, uNight) * smoothstep(0.0, 0.2, uNight); // none in full daylight
      vec3 toCam = cameraPosition - w.xyz;
      toCam /= max(length(toCam), 1e-3);
      if (aK.w > 1.5 && aK.w < 3.5) {
        float f = dot(toCam, im[2].xyz) * (aK.w < 2.5 ? 1.0 : -1.0);
        on *= smoothstep(-0.1, 0.7, f);
      }
      vec3 side = cross(vec3(0.0, 1.0, 0.0), toCam);
      side /= max(length(side), 1e-3);
      if (aK.w > 3.5) w.xyz += side * aK.x * aK.z;
      vec4 mv = viewMatrix * w;
      if (aK.w > 0.5 && aK.w < 3.5) { mv.xy += aK.xy * aK.z; mv.z += 0.5; }
      vC = aCol * on * exp(mv.z * 0.0035);
      vQ = vec3(aK.xy, aK.w);
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */`
    varying vec3 vC; varying vec3 vQ;
    void main() {
      float f;
      if (vQ.z > 3.5) { float a = clamp(1.0 - vQ.x * vQ.x, 0.0, 1.0); f = a * a * (0.25 + 0.75 * smoothstep(-1.0, 1.0, vQ.y)) * smoothstep(-1.0, -0.6, vQ.y); }
      else {
        float r = clamp(1.0 - length(vQ.xy), 0.0, 1.0);
        f = vQ.z < 0.5 ? r * r * (3.0 - 2.0 * r) : r * r * r + 0.8 * pow(r, 9.0);
      }
      gl_FragColor = vec4(vC * f, 1.0);
      #include <colorspace_fragment>
    }`,
});

export const PROP_KINDS = {
  sedan: { type: 'car', mass: 1, damage: 70, halfH: 1.4, radius: 3.6, vehicle: true },
  taxi: { type: 'car', mass: 1, damage: 70, halfH: 1.4, radius: 3.6, vehicle: true },
  sports: { type: 'car', mass: 0.9, damage: 65, halfH: 1.25, radius: 3.6, vehicle: true },
  cruiser: { type: 'car', mass: 1.1, damage: 75, halfH: 1.4, radius: 3.9, vehicle: true },
  hotrod: { type: 'car', mass: 0.9, damage: 75, halfH: 1.45, radius: 3.4, vehicle: true },
  pickup: { type: 'car', mass: 1.2, damage: 80, halfH: 1.6, radius: 3.8, vehicle: true },
  limo: { type: 'limo', mass: 1.8, damage: 100, halfH: 1.4, radius: 5.5, vehicle: true },
  bus: { type: 'bus', mass: 3, damage: 150, halfH: 2.6, radius: 7, vehicle: true },
  cablecar: { type: 'cablecar', mass: 2.6, damage: 135, halfH: 2.7, radius: 5.5, vehicle: true },
  watertower: { type: 'watertower', mass: 2.4, damage: 130, halfH: 4.3, radius: 3.2 },
  ac: { type: 'ac', mass: 1, damage: 60, halfH: 1.1, radius: 2.4 },
  dish: { type: 'dish', mass: 0.8, damage: 55, halfH: 2, radius: 2.4 },
  tree: { type: 'tree', mass: 1.3, damage: 70, halfH: 5, radius: 2.4, plant: true },
  pine: { type: 'tree', mass: 1.3, damage: 70, halfH: 6, radius: 2.4, plant: true },
  palm: { type: 'tree', mass: 1.4, damage: 75, halfH: 6, radius: 2.4, plant: true },
  lamp: { type: 'lamp', mass: 0.6, damage: 50, halfH: 4.6, radius: 1.4, plant: true },
  globe: { type: 'lamp', mass: 0.6, damage: 50, halfH: 4.6, radius: 1.4, plant: true },
  snowpine: { type: 'tree', mass: 1.3, damage: 70, halfH: 6, radius: 2.4, plant: true },
  slopepine: { type: 'tree', mass: 1.3, damage: 70, halfH: 6, radius: 2.4, plant: true },
  candylamp: { type: 'lamp', mass: 0.6, damage: 55, halfH: 4.6, radius: 1.4, plant: true },
  present: { type: 'ac', mass: 1, damage: 75, halfH: 2.1, radius: 2.8 },
  snowman: { type: 'tree', mass: 1.1, damage: 65, halfH: 4.7, radius: 2.4, plant: true },
  sleigh: { type: 'car', mass: 1.2, damage: 85, halfH: 1.6, radius: 3.8, vehicle: true },
  toytrain: { type: 'bus', mass: 2.4, damage: 130, halfH: 2.5, radius: 5, vehicle: true },
  toywagon: { type: 'car', mass: 1.4, damage: 85, halfH: 2.4, radius: 4, vehicle: true },
  slot: { type: 'slot', mass: 1.7, damage: 100, halfH: 3.6, radius: 2.8 }, // jackpot.js listens for slot:smash
  gondola: { type: 'gondola', mass: 1.6, damage: 105, halfH: 2.7, radius: 3.4 },
  chair: { type: 'chair', mass: 0.7, damage: 60, halfH: 1.9, radius: 2.8 },
  snowcat: { type: 'bus', mass: 2.2, damage: 125, halfH: 2.0, radius: 5, vehicle: true },
  snowmobile: { type: 'car', mass: 0.8, damage: 60, halfH: 1.0, radius: 2, vehicle: true },
  skirack: { type: 'skirack', mass: 0.8, damage: 60, halfH: 1.8, radius: 3 },
  snowgun: { type: 'snowgun', mass: 0.9, damage: 65, halfH: 2.6, radius: 2 },
  firepit: { type: 'firepit', mass: 1.2, damage: 75, halfH: 1.3, radius: 2.6 },
  slalom: { type: 'slalom', mass: 0.5, damage: 45, halfH: 2.5, radius: 2, plant: true },
  floodlight: { type: 'lamp', mass: 0.8, damage: 60, halfH: 7, radius: 1.6, plant: true },
  brolly: { type: 'brolly', mass: 0.7, damage: 50, halfH: 2.5, radius: 2.4 },
  rubble: { type: 'rubble', mass: 1.6, damage: 90, halfH: 2, radius: 2.6 },
  billboard: { type: 'billboard', mass: 1.8, damage: 100, halfH: 6, radius: 6 },
  // Lake Tahoe brings its own models for these (see lakeProps in tahoe.js)
  tallpine: { type: 'tree', mass: 1.9, damage: 85, halfH: 12, radius: 2.6, plant: true },
  boulder: { type: 'boulder', mass: 2, damage: 105, halfH: 2.6, radius: 3.2 },
  bigboulder: { type: 'boulder', mass: 3, damage: 140, halfH: 4.4, radius: 5 },
  sailboat: { type: 'sailboat', mass: 1.4, damage: 85, halfH: 6.6, radius: 4 },
  buoy: { type: 'buoy', mass: 0.8, damage: 60, halfH: 2.4, radius: 1.8 },
};

/**
 * A city can bring its own kinds. build(g, tools) fills a Geo centred on the origin; def as in PROP_KINDS, plus optional
 * attach(props, mesh, n), called once the instanced mesh exists (for spinning parts that ride on the same matrices).
 */
export function registerProp(kind, def, build, lights) {
  PROP_KINDS[kind] = def;
  BUILDERS[kind] = (hi) => { const g = new Geo(true); build(g, { hi, slab, wheels, lamps, leaves, PAINT, SHINY, LEAF, STONE, DARK, GLASS, CHROME }); return g.build(); };
  if (lights) LIGHTS[kind] = lights(beams);
}

export class Props {
  constructor({ group, groundHeight, rubbleHeight, fx, bus, chunks, shadows }) {
    this.group = group;
    this.groundHeight = groundHeight;
    this.rubbleHeight = rubbleHeight;
    this.fx = fx;
    this.bus = bus;
    this.chunks = chunks;
    this.shadows = shadows;
    this.rand = rng(4471);
    this.list = [];
    this.kinds = new Map(); // kind -> { geometry, mesh, items }
    this.flying = [];
    this.movers = [];
    this.held = [];
    this.materials = new Map();
    this.geometries = new Map();
    this.glow = { value: 1 };
    this.night = { value: 1 }; // replaced by the city's uNight
    this.lightMat = null;
    this.baseMaterial = this._material(0xffffff);
    this.stomped = 0;
    this.soloLights = [];
    this.finalized = false;
  }

  _material(color) {
    const key = new THREE.Color(color).getHexString();
    let m = this.materials.get(key);
    if (m) return m;
    m = new THREE.MeshStandardMaterial({ color, vertexColors: true, roughness: 0.5, metalness: 0.18 });
    const glow = this.glow;
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uGlow = glow;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 aGlow;\nvarying vec3 vGlow;\nvarying vec3 vLP;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow;\nvLP = position;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\nuniform float uGlow;\nvarying vec3 vGlow;\nvarying vec3 vLP;\n${RUBBLE_GLSL}`)
        .replace('#include <color_fragment>', '#include <color_fragment>\nif (vGlow.b < -0.5) diffuseColor.rgb = rubbleColor(diffuseColor.rgb, vLP / 4.0, 4.0);')
        .replace('#include <metalnessmap_fragment>', /* glsl */`#include <metalnessmap_fragment>
          if (vGlow.r < 0.0) roughnessFactor = -vGlow.r;
          else if (vGlow.g < 0.0 || vGlow.b < 0.0) { roughnessFactor = 0.95; metalnessFactor = 0.0; }`)
        // nearby neon point lights must not burn glossy paint out to white
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(0.55));')
        .replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
          totalEmissiveRadiance += max(vGlow, 0.0) * uGlow;
          if (vGlow.r < 0.0) {   // a sliver of sky along the curves of paint and glass
            float rim = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 4.0);
            totalEmissiveRadiance += vec3(0.30, 0.27, 0.42) * rim * 0.6;
          }`);
    };
    m.customProgramCacheKey = () => 'world-prop-2';
    this.materials.set(key, m);
    return m;
  }

  geometry(kind) {
    let g = this.geometries.get(kind);
    if (!g) {
      fine = this.shadows;
      g = BUILDERS[kind](fine);
      this.geometries.set(kind, g);
    }
    return g;
  }

  /** Place a prop standing at (x, floorY, z). opts: yaw, color, cell (rooftop), y */
  add(kind, x, z, o = {}) {
    const def = PROP_KINDS[kind];
    const floor = o.y ?? this.groundHeight(x, z);
    const p = {
      kind, def, x, z, y: floor + def.halfH, yaw: o.yaw ?? 0, color: new THREE.Color(o.color ?? 0xffffff),
      q: new THREE.Quaternion().setFromEuler(_e.set(0, o.yaw ?? 0, 0)), alive: true, wreck: false,
      inst: -1, cell: o.cell ?? null, cellY: 0, mover: null, flying: null, scaleY: 1, solo: o.solo ?? null,
    };
    if (p.cell) p.cellY = p.y - p.cell.y;
    this.list.push(p);
    if (this.finalized && !p.solo) this._solo(p);
    return p;
  }

  /** Added while the city is already standing: a mesh of its own instead of a place in the instanced one. */
  _solo(p) {
    const mesh = new THREE.Mesh(this.geometry(p.kind), this._material(p.color.getHex()));
    mesh.castShadow = this.shadows;
    mesh.receiveShadow = true;
    if (this.shadows && LIGHTS[p.kind]) {
      this.lightMat ??= lightMaterial(this.night);
      const l = new THREE.InstancedMesh(lightGeometry(LIGHTS[p.kind], p.def.halfH, 1), this.lightMat, 1);
      l.setMatrixAt(0, _m.identity());
      l.frustumCulled = false;
      l.name = 'light';
      mesh.add(l);
      this.soloLights.push(l);
    }
    this.group.add(mesh);
    p.solo = mesh;
    this._write(p);
  }

  /** One loose prop: knocking the first one out of its row needs a shader of its own (see Engine.rehearse). */
  spare() {
    const mesh = new THREE.Mesh(this.geometry('rubble'), this._material(0x8a4a3a));
    mesh.castShadow = this.shadows;
    mesh.receiveShadow = true;
    return mesh;
  }

  /** Make a vehicle drive a straight lane forever. axis 'x'|'z', at the other coordinate. */
  drive(p, { axis, at, from, to, dir, speed }) {
    p.mover = { axis, at, from, to, dir, speed, v: speed };
    p.yaw = axis === 'z' ? (dir > 0 ? 0 : Math.PI) : dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    this.movers.push(p);
  }

  finalize() {
    this.finalized = true;
    const byKind = new Map();
    for (const p of this.list) {
      if (p.solo) continue;
      if (!byKind.has(p.kind)) byKind.set(p.kind, []);
      byKind.get(p.kind).push(p);
    }
    for (const [kind, items] of byKind) {
      const mesh = new THREE.InstancedMesh(this.geometry(kind), this.baseMaterial, items.length);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.castShadow = this.shadows && !PROP_KINDS[kind].plant;
      mesh.receiveShadow = true;
      mesh.name = `world-prop-${kind}`;
      this.group.add(mesh);
      const k = { mesh, items, dirty: false, lights: null };
      this.kinds.set(kind, k);
      if (this.shadows && LIGHTS[kind]) {
        // halos and pools ride on the very same matrices as the props themselves
        this.lightMat ??= lightMaterial(this.night);
        const geo = lightGeometry(LIGHTS[kind], PROP_KINDS[kind].halfH, items.length);
        const l = new THREE.InstancedMesh(geo, this.lightMat, items.length);
        l.instanceMatrix = mesh.instanceMatrix;
        l.frustumCulled = false;
        l.name = `world-light-${kind}`;
        this.group.add(l);
        k.lights = l;
      }
      PROP_KINDS[kind].attach?.(this, mesh, items.length);
      items.forEach((p, i) => {
        p.inst = i;
        mesh.setColorAt(i, p.color);
        this._write(p);
      });
    }
  }

  _write(p) {
    if (p.solo) {
      p.solo.position.set(p.x, p.y, p.z);
      p.solo.quaternion.copy(p.q);
      p.solo.visible = p.alive;
      return;
    }
    const k = this.kinds.get(p.kind);
    if (!k) return;
    if (!p.alive) {
      k.mesh.setMatrixAt(p.inst, ZERO);
      this._lightsOut(p); // halos are sized in view space: a zero matrix leaves them shining at the city centre
    } else {
      _m.compose(_p.set(p.x, p.y, p.z), p.q, _s.set(1, p.scaleY, 1));
      k.mesh.setMatrixAt(p.inst, _m);
    }
    k.mesh.instanceMatrix.needsUpdate = true;
  }

  /** Wrecked, toppled or airborne things stop lighting the street. */
  _lightsOut(p) {
    if (p.solo) { const own = p.solo.getObjectByName('light'); if (own) own.visible = false; return; }
    const l = this.kinds.get(p.kind)?.lights;
    if (!l || p.inst < 0) return;
    l.geometry.attributes.aOn.array[p.inst] = 0;
    l.geometry.attributes.aOn.needsUpdate = true;
  }

  _tint(p, color) {
    this._lightsOut(p);
    p.color.copy(color);
    const k = this.kinds.get(p.kind);
    if (k && !p.solo) {
      k.mesh.setColorAt(p.inst, p.color);
      k.mesh.instanceColor.needsUpdate = true;
    }
  }

  _break(p, position) {
    if (!p.alive) return;
    p.alive = false;
    p.mover = null;
    p.flying = null;
    this._write(p);
    const pos = position || new THREE.Vector3(p.x, p.y, p.z);
    if (p.def.type === 'slot') this.bus?.emit('slot:smash', { position: pos.clone(), yaw: _e.setFromQuaternion(p.q, 'YXZ').y });
    if (p.def.vehicle) this.fx.explosion(pos.clone(), p.def.mass > 2 ? 1.6 : 1);
    else this.fx.debris(pos.clone(), { count: 14, color: p.def.plant ? 0x3f6b34 : 0x8a8f96, size: 0.9, speed: 1.2 });
    if (p.def.type === 'bus' || p.def.type === 'cablecar' || p.def.type === 'gondola') this.fx.glass(pos.clone(), 20);
    for (let i = 0; i < 5; i++) {
      this.chunks.spawn(pos.x, pos.y, pos.z, (this.rand() - 0.5) * 36, 10 + this.rand() * 20, (this.rand() - 0.5) * 36,
        p.def.plant ? new THREE.Color(0x2f5b2c) : p.color.clone().multiplyScalar(0.6), 0.9, 3);
    }
    this.bus?.emit('prop:destroy', { position: pos.clone(), type: p.def.type });
  }

  _launch(p, vx, vy, vz) {
    p.mover = null;
    p.cell = null;
    this._lightsOut(p);
    p.flying = { vx, vy, vz, axis: new THREE.Vector3(this.rand() - 0.5, this.rand() - 0.5, this.rand() - 0.5).normalize(), w: 2 + this.rand() * 6 };
    if (!this.flying.includes(p)) this.flying.push(p);
  }

  /** Blast everything within range. Returns score earned. */
  damage(center, radius, power, dir) {
    let score = 0;
    for (const p of this.list) {
      if (!p.alive || p.flying) continue;
      const dx = p.x - center.x, dy = p.y - center.y, dz = p.z - center.z;
      const reach = radius + p.def.radius * 0.6;
      if (dx * dx + dy * dy + dz * dz > reach * reach) continue;
      const len = Math.hypot(dx, dz) || 1;
      let vx = (dx / len) * (10 + power * 0.18), vz = (dz / len) * (10 + power * 0.18);
      if (dir) {
        const dl = Math.hypot(dir.x, dir.z) || 1;
        vx += (dir.x / dl) * power * 0.25;
        vz += (dir.z / dl) * power * 0.25;
      }
      score += p.wreck ? 10 : p.def.vehicle ? 80 : 30;
      if (p.def.vehicle) {
        if (p.wreck) this._break(p);
        else this._launch(p, vx, 14 + this.rand() * 18 + power * 0.08, vz);
      } else if (p.def.plant) {
        if (p.wreck || power > 55) this._break(p);
        else this._topple(p, dx / len, dz / len);
      } else if (p.def.type === 'slot') this._break(p); // pays out where it stands
      else {
        this._launch(p, vx * 0.7, 10 + this.rand() * 12, vz * 0.7);
      }
    }
    return score;
  }

  _topple(p, nx, nz) {
    p.wreck = true;
    this._lightsOut(p);
    const base = p.y - p.def.halfH;
    p.q.setFromAxisAngle(_p.set(nz, 0, -nx).normalize(), Math.PI / 2 - 0.08);
    p.x += nx * p.def.halfH;
    p.z += nz * p.def.halfH;
    p.y = Math.max(this.groundHeight(p.x, p.z), base - p.def.halfH) + 1;
    this._write(p);
    this.fx.dust(new THREE.Vector3(p.x, p.y, p.z), 0.7);
  }

  update(dt, focus) {
    // traffic
    for (let i = this.movers.length - 1; i >= 0; i--) {
      const p = this.movers[i];
      const m = p.mover;
      if (!m || !p.alive) {
        this.movers.splice(i, 1);
        continue;
      }
      let target = m.speed;
      if (focus) {
        for (const f of focus) {
          const along = (m.axis === 'z' ? f.z - p.z : f.x - p.x) * m.dir;
          const across = Math.abs(m.axis === 'z' ? f.x - m.at : f.z - m.at);
          if (along > 0 && along < 26 && across < 9) target = 0;
        }
      }
      m.v += (target - m.v) * Math.min(1, dt * 3);
      let a = (m.axis === 'z' ? p.z : p.x) + m.dir * m.v * dt;
      if (a > m.to) a = m.from;
      if (a < m.from) a = m.to;
      if (m.axis === 'z') { p.z = a; p.x = m.at; } else { p.x = a; p.z = m.at; }
      const h = this.groundHeight(p.x, p.z);
      const ahead = this.groundHeight(p.x + (m.axis === 'x' ? m.dir * 3 : 0), p.z + (m.axis === 'z' ? m.dir * 3 : 0));
      p.y = h + p.def.halfH;
      p.q.setFromEuler(_e.set(-Math.atan2(ahead - h, 3), p.yaw, 0, 'YXZ'));
      this._write(p);
    }

    // rooftop hardware follows its block; monsters flatten cars they step on
    for (const p of this.list) {
      if (!p.alive || p.flying) continue;
      if (p.cell) {
        const c = p.cell;
        if (c.state !== 0) {
          this._launch(p, (this.rand() - 0.5) * 14, 2 + this.rand() * 8, (this.rand() - 0.5) * 14);
        } else if (c.sink > 0 || c.sag > 0) {
          const y = c.y + p.cellY - c.sink - c.sag * 0.55;
          if (Math.abs(y - p.y) > 0.05) { p.y = y; this._write(p); }
        }
      } else if (focus && p.def.vehicle && !p.wreck && p.def.mass < 1.5) {
        for (const f of focus) {
          const dx = f.x - p.x, dz = f.z - p.z;
          if (dx * dx + dz * dz < 20 && Math.abs(f.y - (p.y - p.def.halfH)) < 2.5) {
            p.wreck = true;
            p.mover = null;
            p.scaleY = 0.38;
            p.y = this.groundHeight(p.x, p.z) + p.def.halfH * 0.38;
            this._tint(p, p.color.clone().multiplyScalar(0.35));
            this._write(p);
            _p.set(p.x, p.y + 1, p.z);
            this.fx.sparks(_p.clone(), new THREE.Vector3(0, 1, 0), 0xffb040, 16);
            this.fx.glass(_p.clone(), 10);
            this.bus?.emit('prop:destroy', { position: _p.clone(), type: p.def.type });
            break;
          }
        }
      }
    }

    // things knocked into the air
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const p = this.flying[i];
      const b = p.flying;
      if (!b || !p.alive) {
        this.flying.splice(i, 1);
        continue;
      }
      b.vy -= 60 * dt;
      p.x += b.vx * dt;
      p.y += b.vy * dt;
      p.z += b.vz * dt;
      _dq.setFromAxisAngle(b.axis, b.w * dt);
      p.q.premultiply(_dq);
      const floor = this.groundHeight(p.x, p.z) + this.rubbleHeight(p.x, p.z);
      if (p.y - p.def.halfH * 0.7 <= floor && b.vy < 0) {
        this.flying.splice(i, 1);
        p.flying = null;
        if (p.def.vehicle) {
          p.wreck = true;
          p.y = floor + p.def.halfH * 0.75;
          _e.setFromQuaternion(p.q, 'YXZ');
          const roll = this.rand() < 0.3 ? Math.PI : (this.rand() - 0.5) * 0.5;
          p.q.setFromEuler(_e.set((this.rand() - 0.5) * 0.3, _e.y, roll, 'YXZ'));
          this._tint(p, p.color.clone().multiplyScalar(0.22));
          this._write(p);
          _p.set(p.x, p.y, p.z);
          this.fx.explosion(_p.clone(), p.def.mass > 2 ? 1.5 : 0.9);
          this.fx.fire(_p.clone(), 0.6, 4);
          this.bus?.emit('prop:destroy', { position: _p.clone(), type: p.def.type });
        } else this._break(p);
        continue;
      }
      this._write(p);
    }
  }

  /** Detach the nearest prop within reach and hand it over as a free object. */
  pickup(pos, reach) {
    let best = null, bd = 1e9;
    for (const p of this.list) {
      if (!p.alive || p.flying) continue;
      const dx = p.x - pos.x, dz = p.z - pos.z;
      const d = Math.hypot(dx, dz) - p.def.radius;
      const dy = p.y - p.def.halfH - pos.y;
      if (d > reach || dy < -9 || dy > 17) continue;
      if (d < bd) { bd = d; best = p; }
    }
    if (!best) return null;
    let object;
    if (best.solo) {
      object = best.solo;
      object.removeFromParent();
      this._lightsOut(best);
      best.solo = object;
    } else {
      object = new THREE.Mesh(this.geometry(best.kind), this._material(best.color.getHex()));
      object.scale.set(1, best.scaleY, 1);
    }
    best.dress?.(object); // loose parts (a robot's legs) go along with the body
    object.position.set(best.x, best.y, best.z);
    object.quaternion.copy(best.q);
    object.visible = true;
    object.castShadow = this.shadows;
    best.alive = false;
    best.mover = null;
    if (!best.solo) this._write(best);
    return this._held(object, best.def, best.color);
  }

  rubbleProp(info) {
    const color = info.color.clone();
    const object = new THREE.Mesh(this.geometry('rubble'), this._material(color.getHex()));
    object.position.set(info.x, info.y + 1, info.z);
    object.castShadow = this.shadows;
    return this._held(object, PROP_KINDS.rubble, color);
  }

  _held(object, def, color) {
    const prop = { object, type: def.type, mass: def.mass, damage: def.damage, color: color.getHex(), released: false };
    this.held.push(prop);
    return prop;
  }

  release(prop, impactPos) {
    if (!prop || prop.released) return;
    prop.released = true;
    const object = prop.object;
    const pos = (impactPos || object.position).clone();
    object.removeFromParent();
    const i = this.held.indexOf(prop);
    if (i >= 0) this.held.splice(i, 1);
    const def = Object.values(PROP_KINDS).find((d) => d.type === prop.type) || PROP_KINDS.rubble;
    if (def.vehicle) {
      this.fx.explosion(pos.clone(), def.mass > 2 ? 1.7 : 1.1);
      this.fx.glass(pos.clone(), 18);
    } else {
      if (def.type === 'gondola') this.fx.glass(pos.clone(), 18);
      this.fx.debris(pos.clone(), { count: 22, color: prop.color === 0xffffff ? 0x8a8078 : prop.color, size: 1.3, speed: 1.4 });
      this.fx.dust(pos.clone(), 1.4);
    }
    const c = new THREE.Color(prop.color).multiplyScalar(0.55);
    for (let k = 0; k < 9; k++) {
      this.chunks.spawn(pos.x, pos.y + 1, pos.z, (this.rand() - 0.5) * 44, 8 + this.rand() * 26, (this.rand() - 0.5) * 44, c, 1.2, 3.5);
    }
    if (prop.type === 'slot') this.bus?.emit('slot:smash', { position: pos.clone(), yaw: _e.setFromQuaternion(object.quaternion, 'YXZ').y });
    this.bus?.emit('prop:destroy', { position: pos, type: prop.type });
  }

  dispose() {
    for (const h of this.held) h.object.removeFromParent();
    this.held.length = 0;
    for (const k of this.kinds.values()) {
      k.mesh.dispose();
      k.lights?.geometry.dispose();
      k.lights?.removeFromParent();
      k.mesh.removeFromParent();
    }
    for (const l of this.soloLights) l.geometry.dispose();
    this.lightMat?.dispose();
    for (const g of this.geometries.values()) g.dispose();
    for (const m of this.materials.values()) m.dispose();
  }
}
