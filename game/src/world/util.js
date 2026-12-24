// Small shared helpers for the world module.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Deterministic random generator (mulberry32) so a city looks the same every visit. */
export function rng(seed) {
  let a = seed >>> 0;
  const r = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.range = (lo, hi) => lo + r() * (hi - lo);
  r.int = (lo, hi) => Math.floor(lo + r() * (hi - lo + 1));
  r.pick = (arr) => arr[Math.floor(r() * arr.length)];
  return r;
}

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

export function canvasTexture(c, { aniso = 8, srgb = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  return t;
}

/** Soft round blob used for fog banks, glows and dust sprites. */
export function radialTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)', size = 128) {
  const [c, g] = makeCanvas(size, size);
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gr.addColorStop(0, inner);
  gr.addColorStop(1, outer);
  g.fillStyle = gr;
  g.fillRect(0, 0, size, size);
  return canvasTexture(c, { aniso: 1 });
}

const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();

/**
 * Builds one merged, vertex-coloured geometry out of primitives.
 * With `glow` on, every vertex also carries an emissive colour (aGlow).
 */
export class Geo {
  constructor(glow = false) {
    this.glow = glow;
    this.list = [];
  }

  add(geometry, color, o = {}) {
    let g = geometry;
    if (g.index) {
      g = geometry.toNonIndexed();
      geometry.dispose();
    }
    if (g.attributes.uv) g.deleteAttribute('uv');
    const { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1 } = o;
    g.applyMatrix4(_m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(sx, sy, sz)));
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    const c = new THREE.Color(color);
    for (let i = 0; i < n; i++) c.toArray(col, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (this.glow) {
      const em = new Float32Array(n * 3);
      if (o.glow !== undefined) {
        const gc = new THREE.Color(o.glow).multiplyScalar(o.k ?? 1);
        for (let i = 0; i < n; i++) gc.toArray(em, i * 3);
      }
      g.setAttribute('aGlow', new THREE.BufferAttribute(em, 3));
    }
    this.list.push(g);
    return this;
  }

  box(w, h, d, color, o) { return this.add(new THREE.BoxGeometry(w, h, d), color, o); }
  cyl(rt, rb, h, seg, color, o) { return this.add(new THREE.CylinderGeometry(rt, rb, h, seg), color, o); }
  cone(r, h, seg, color, o) { return this.add(new THREE.ConeGeometry(r, h, seg), color, o); }
  ico(r, detail, color, o) { return this.add(new THREE.IcosahedronGeometry(r, detail), color, o); }
  sphere(r, ws, hs, color, o) { return this.add(new THREE.SphereGeometry(r, ws, hs), color, o); }
  torus(r, t, rs, ts, color, o) { return this.add(new THREE.TorusGeometry(r, t, rs, ts), color, o); }

  /** A box stretched between two points (cables, struts, legs). */
  beam(ax, ay, az, bx, by, bz, thick, color, o = {}) {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const len = Math.hypot(dx, dy, dz);
    const g = new THREE.BoxGeometry(thick, len, o.thickZ ?? thick);
    _q.setFromUnitVectors(_p.set(0, 1, 0), _s.set(dx / len, dy / len, dz / len));
    g.applyQuaternion(_q);
    return this.add(g, color, { ...o, x: (ax + bx) / 2, y: (ay + by) / 2, z: (az + bz) / 2, rx: 0, ry: 0, rz: 0 });
  }

  build() {
    const out = mergeGeometries(this.list, false);
    for (const g of this.list) g.dispose();
    this.list.length = 0;
    out.computeBoundingSphere();
    return out;
  }
}

/** A lumpy rock-like chunk with flat faces (debris and rubble). */
export function chunkGeometry(seed = 3) {
  const r = rng(seed);
  const g = new THREE.BoxGeometry(1, 1, 1, 2, 2, 2);
  const pos = g.attributes.position;
  const jit = new Map();
  for (let i = 0; i < pos.count; i++) {
    const key = `${pos.getX(i).toFixed(2)},${pos.getY(i).toFixed(2)},${pos.getZ(i).toFixed(2)}`;
    if (!jit.has(key)) jit.set(key, [r.range(-0.18, 0.18), r.range(-0.18, 0.18), r.range(-0.18, 0.18)]);
    const j = jit.get(key);
    pos.setXYZ(i, pos.getX(i) + j[0], pos.getY(i) + j[1], pos.getZ(i) + j[2]);
  }
  const flat = g.toNonIndexed();
  g.dispose();
  flat.computeVertexNormals();
  return flat;
}
