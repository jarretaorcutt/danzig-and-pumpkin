// The people of the AI city: robotaxis, delivery robots, humanoids, robot dogs, drones and (real) sea lions.
// Bodies are ordinary props, so monsters can stamp on, kick, grab and throw them; legs and rotors ride along.
import * as THREE from 'three';
import { Geo } from './util.js';
import { registerProp } from './props.js';

const _m = new THREE.Matrix4(), _l = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(1, 1, 1);
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const CYAN = 0x4dfff0, STEEL = 0x8d97a8, INK = 0x12151f;

// ---------------------------------------------------------------------------- parts that spin in the vertex shader

/** Geometry whose vertices turn round their own upright hub: list of [Geo-filler, hub x, hub z, turns per second]. */
function spinGeometry(list) {
  const g = new Geo(true), hub = [];
  for (const [fill, x, z, speed] of list) {
    const from = g.list.length;
    fill(g);
    for (let i = from; i < g.list.length; i++) for (let v = g.list[i].attributes.position.count; v > 0; v--) hub.push(x, z, speed);
  }
  const geo = g.build();
  geo.setAttribute('aHub', new THREE.Float32BufferAttribute(hub, 3));
  return geo;
}

export function spinMaterial(C) {
  if (C.spinMat) return C.spinMat;
  const m = C.spinMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.4, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = C.U.uTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aGlow; attribute vec3 aHub; varying vec3 vGlow; uniform float uTime;')
      .replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
        vGlow = aGlow;
        { float a = uTime * aHub.z * 6.2832; mat2 r = mat2(cos(a), -sin(a), sin(a), cos(a)); transformed.xz = r * (transformed.xz - aHub.xy) + aHub.xy; }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGlow;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += max(vGlow, 0.0);');
  };
  m.customProgramCacheKey = () => 'world-sf-spin';
  C.disposables.push(m);
  return m;
}

/** An instanced mesh of spinning parts that shares another mesh's matrices. */
function spinners(C, list, mesh, n) {
  const geo = spinGeometry(list), s = new THREE.InstancedMesh(geo, spinMaterial(C), n);
  s.instanceMatrix = mesh.instanceMatrix;
  s.frustumCulled = false;
  C.group.add(s);
  C.disposables.push(geo, s);
  return s;
}

/** Big fans lying flat: [x, y, z, radius, turns per second]. */
export function fans(C, list) {
  const geo = spinGeometry(list.map(([x, y, z, r, speed]) => [(g) => {
    g.cyl(r * 0.2, r * 0.2, 0.7, 10, 0x59606e, { x, y, z });
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; g.box(r * 0.8, 0.12, r * 0.34, 0xb8c2d0, { x: x + Math.cos(a) * r * 0.55, y, z: z - Math.sin(a) * r * 0.55, ry: a, rx: 0.35 }); }
  }, x, z, speed]));
  const mesh = new THREE.Mesh(geo, spinMaterial(C));
  C.group.add(mesh);
  C.disposables.push(geo);
  return mesh;
}

// ---------------------------------------------------------------------------- bodies

function robotaxi(g, t) {
  const { slab, wheels, lamps, PAINT, SHINY, hi } = t;
  // a rounded white pod with nobody at the wheel, because there is no wheel
  slab(g, [[-3.9, -0.95], [3.8, -0.95], [4.05, -0.3], [3.75, 0.35], [2.7, 0.62], [-3.7, 0.62], [-4.05, 0.1]], 3.8, 0xffffff, PAINT, 0.2, [[-2.5, 0.95], [2.5, 0.95]]);
  slab(g, [[3.0, 0.5], [1.7, 1.95], [-2.7, 1.95], [-3.6, 0.5]], 3.4, t.GLASS, SHINY, 0.12);
  slab(g, [[1.7, 1.86], [1.45, 2.12], [-2.5, 2.12], [-2.75, 1.86]], 3.5, 0xffffff, PAINT, 0.1);
  for (const x of [-1.93, 1.93]) g.box(0.05, 0.34, 7.2, 0x18d8c0, { x, y: -0.1, glow: CYAN, k: 0.5 });
  // a polite face on the bonnet
  g.box(2.3, 0.7, 0.12, INK, { y: 0.05, z: 3.98, rx: -0.12 });
  for (const x of [-0.6, 0.6]) g.box(0.34, 0.4, 0.14, CYAN, { x, y: 0.1, z: 4.02, rx: -0.12, glow: CYAN, k: 2.2 });
  g.box(0.5, 0.1, 0.14, CYAN, { y: -0.18, z: 4.05, rx: -0.12, glow: CYAN, k: 2 });
  // sensor pods on every corner
  for (const x of [-1.95, 1.95]) for (const z of [3.2, -3.4]) { g.cyl(0.24, 0.28, 0.5, hi ? 10 : 6, 0x2a2e38, { x, y: 0.75, z }); if (hi) g.cyl(0.26, 0.26, 0.12, 10, CYAN, { x, y: 0.8, z, glow: CYAN, k: 1.2 }); }
  g.cyl(0.75, 1.05, 0.5, hi ? 16 : 8, 0xe8ecf2, { y: 2.35, z: -0.4 });
  g.box(1.5, 0.5, 0.14, INK, { y: 2.38, z: 0.75 });
  g.box(1.2, 0.28, 0.16, 0xffc030, { y: 2.38, z: 0.77, glow: 0xffb020, k: 2.4 });
  lamps(g, 1.5, -0.3, 4.02, -4.05);
  wheels(g, 1.72, -0.72, [2.5, -2.5]);
}
const LIDAR = [[(g) => {
  g.cyl(0.62, 0.62, 0.75, 14, 0x20242e, { y: 2.98, z: -0.4 });
  g.box(0.5, 0.5, 0.2, CYAN, { y: 2.98, z: 0.2, glow: CYAN, k: 3 });
  g.box(0.5, 0.5, 0.2, 0xff5a7a, { y: 2.98, z: -1, glow: 0xff3f6a, k: 1.6 });
  g.cyl(0.4, 0.62, 0.2, 14, 0xffffff, { y: 3.45, z: -0.4 });
}, 0, -0.4, 1.4]];

function courier(g, { slab, PAINT, hi }) {
  // a picnic box on six wheels with places to be
  slab(g, [[-1.7, -0.5], [1.6, -0.5], [1.8, 0], [1.6, 0.7], [-1.6, 0.7], [-1.8, 0]], 2.3, 0xffffff, PAINT, 0.14);
  g.box(2.1, 0.24, 3.0, 0xff7a3d, { y: 0.8 });
  for (const x of [-1.2, 1.2]) for (const z of [-1.2, 0, 1.2]) g.cyl(0.48, 0.48, 0.36, hi ? 12 : 7, 0x15171d, { x, y: -0.72, z, rz: Math.PI / 2 });
  g.box(1.7, 0.62, 0.1, INK, { y: 0.22, z: 1.74 });
  for (const x of [-0.45, 0.45]) g.cyl(0.2, 0.2, 0.14, hi ? 12 : 6, CYAN, { x, y: 0.25, z: 1.78, rx: Math.PI / 2, glow: CYAN, k: 2.2 });
  g.cyl(0.05, 0.05, 2.8, 5, 0xd8dce4, { x: -0.9, y: 2, z: -1.4 });
  g.box(0.06, 0.6, 0.95, 0xff7a3d, { x: -0.9, y: 3.1, z: -1.85, glow: 0xff5a20, k: 0.8 });
}

function android(g, { PAINT, hi }) {
  const seg = hi ? 14 : 8;
  g.box(1.1, 0.5, 0.8, 0x2a2e38, { y: -0.1 });
  g.cyl(0.95, 0.62, 1.6, seg, 0xffffff, { y: 0.95, sz: 0.72, ...PAINT });
  g.box(0.9, 0.55, 0.14, INK, { y: 1.15, z: 0.66 });
  g.box(0.5, 0.22, 0.16, CYAN, { y: 1.15, z: 0.68, glow: CYAN, k: 1.8 });
  for (const s of [-1, 1]) g.sphere(0.36, hi ? 10 : 6, hi ? 8 : 5, STEEL, { x: s * 1.05, y: 1.45, ...PAINT });
  g.cyl(0.2, 0.2, 0.3, 8, STEEL, { y: 1.9 });
  g.box(1.25, 1.0, 1.05, 0xffffff, { y: 2.5, ...PAINT });
  g.box(1.05, 0.62, 0.14, INK, { y: 2.52, z: 0.52 });
  for (const s of [-1, 1]) { g.cyl(0.14, 0.14, 0.12, hi ? 10 : 6, CYAN, { x: s * 0.26, y: 2.56, z: 0.6, rx: Math.PI / 2, glow: CYAN, k: 2.6 }); g.box(0.16, 0.42, 0.42, 0xff8a3a, { x: s * 0.7, y: 2.5 }); }
  g.cyl(0.04, 0.04, 0.6, 5, STEEL, { y: 3.25 });
  g.sphere(0.13, 8, 6, 0xff5a3a, { y: 3.6, glow: 0xff3a20, k: 2.4 });
}

function hound(g, { slab, PAINT, hi }) {
  slab(g, [[-1.5, 0.1], [1.4, 0.1], [1.6, 0.5], [1.2, 0.85], [-1.4, 0.85], [-1.6, 0.5]], 1.0, 0xffffff, PAINT, 0.1);
  g.box(1.04, 0.16, 2.2, INK, { y: 0.5 });
  g.beam(0, 0.7, 1.3, 0, 1.35, 1.9, 0.34, STEEL, PAINT);
  g.box(0.85, 0.7, 1.1, 0xffffff, { y: 1.55, z: 2.2, ...PAINT });
  g.box(0.5, 0.34, 0.5, INK, { y: 1.4, z: 2.85 });
  for (const s of [-1, 1]) { g.box(0.18, 0.18, 0.12, CYAN, { x: s * 0.24, y: 1.68, z: 2.77, glow: CYAN, k: 2.6 }); g.box(0.16, 0.5, 0.34, 0xff8a3a, { x: s * 0.42, y: 2.05, z: 1.9, rz: -s * 0.25 }); }
  g.beam(0, 0.75, -1.5, 0, 1.5, -2.1, 0.14, STEEL, PAINT);
  g.sphere(0.16, hi ? 8 : 5, hi ? 6 : 4, 0xff5a3a, { y: 1.55, z: -2.15, glow: 0xff3a20, k: 2 });
}

/** One link of an arm or leg: hangs from the origin, one metre long. */
function limb() {
  const g = new Geo(true);
  g.box(0.3, 0.46, 0.3, STEEL, { y: -0.24 });
  g.sphere(0.2, 7, 5, 0xff8a3a, { y: -0.48 });
  g.box(0.24, 0.42, 0.24, 0xe8ecf2, { y: -0.7 });
  g.box(0.36, 0.14, 0.5, INK, { y: -0.94, z: 0.06 });
  return g.build();
}

function quadcopter() {
  const g = new Geo(true);
  g.box(1.7, 0.6, 2.2, 0xf2f5fa, { y: 0.3 });
  g.box(1.3, 0.3, 1.5, 0x18c8b4, { y: 0.7 });
  for (const s of [-1, 1]) g.beam(-1.9 * s, 0.35, -1.9, 1.9 * s, 0.35, 1.9, 0.26, 0x2a2e38);
  for (const x of [-1.9, 1.9]) for (const z of [-1.9, 1.9]) { g.cyl(0.24, 0.28, 0.6, 8, STEEL, { x, y: 0.5, z }); g.box(0.3, 0.18, 0.3, 0xffffff, { x, y: 0.1, z, glow: z > 0 ? 0x30ff80 : 0xff2a1a, k: 3 }); }
  g.box(1.1, 0.4, 0.1, INK, { y: 0.32, z: 1.12 });
  for (const s of [-1, 1]) g.box(0.24, 0.24, 0.12, CYAN, { x: s * 0.28, y: 0.34, z: 1.15, glow: CYAN, k: 2.6 });
  // the parcel, with ribbon
  g.box(1.7, 1.3, 1.7, 0xc89058, { y: -0.95 });
  g.box(1.74, 1.34, 0.28, 0xff5a7a, { y: -0.95 });
  g.box(0.28, 1.34, 1.74, 0xff5a7a, { y: -0.95 });
  for (const s of [-1, 1]) g.beam(s * 0.6, 0, 0, s * 0.8, -0.3, 0, 0.1, 0x2a2e38);
  return g.build();
}
const ROTORS = [-1.9, 1.9].flatMap((x) => [-1.9, 1.9].map((z, i) => [(g) => {
  g.box(2.5, 0.05, 0.24, 0xdfe6f0, { x, y: 0.85, z });
  g.box(0.24, 0.05, 2.5, 0x8d97a8, { x, y: 0.85, z });
}, x, z, (i ? 1 : -1) * 6.3]));

function lion() {
  const g = new Geo(true), a = 0x5c4232, b = 0x6e523e;
  g.sphere(1, 12, 8, a, { sx: 1.0, sy: 0.85, sz: 2.2, z: -0.4 });
  g.cone(0.75, 2.2, 10, a, { y: -0.1, z: -2.9, rx: -Math.PI / 2 });
  for (const s of [-1, 1]) { g.box(0.9, 0.12, 0.9, 0x3e2c22, { x: s * 0.5, y: -0.35, z: -3.9, ry: s * 0.4 }); g.box(1.5, 0.14, 0.7, 0x3e2c22, { x: s * 1.2, y: -0.6, z: 0.7, ry: -s * 0.5, rz: -s * 0.25 }); }
  // chest, neck and head held high
  g.sphere(1, 12, 8, b, { sx: 0.82, sy: 1.35, sz: 0.85, y: 0.8, z: 1.2, rx: 0.35 });
  g.sphere(0.62, 12, 8, b, { y: 2.2, z: 1.75 });
  g.sphere(0.36, 8, 6, 0x866a54, { y: 2.15, z: 2.35, sz: 1.2 });
  g.sphere(0.12, 6, 4, 0x15100c, { y: 2.32, z: 2.75 });
  for (const s of [-1, 1]) g.sphere(0.1, 6, 4, 0x0a0806, { x: s * 0.36, y: 2.42, z: 2.18 });
  return g.build();
}

// ---------------------------------------------------------------------------- bringing them to life

const LEGS = { // [hip x, hip y, hip z, length, swing, arm?]
  android: [[-0.35, -0.25, 0, 2.3, 0.6, 0], [0.35, -0.25, 0, 2.3, -0.6, 0], [-1.15, 1.45, 0, 1.9, -0.5, 1], [1.15, 1.45, 0, 1.9, 0.5, 2]],
  hound: [[-0.55, 0.35, 1.1, 1.6, 0.6, 0], [0.55, 0.35, 1.1, 1.6, -0.6, 0], [-0.55, 0.35, -1.1, 1.6, -0.6, 0], [0.55, 0.35, -1.1, 1.6, 0.6, 0]],
};

export class Robots {
  constructor(C) {
    this.C = C;
    this.walkers = [];
    this.legged = [];
    this.focus = null;
    registerProp('robotaxi', { type: 'robotaxi', mass: 1.05, damage: 75, halfH: 1.5, radius: 3.7, vehicle: true, attach: (props, mesh, n) => spinners(C, LIDAR, mesh, n) },
      robotaxi, (beams) => beams(1.5, -0.3, 4.05, -4.05));
    registerProp('courier', { type: 'robot', mass: 0.7, damage: 55, halfH: 1.2, radius: 1.8, vehicle: true }, courier);
    registerProp('android', { type: 'robot', mass: 0.8, damage: 60, halfH: 2.5, radius: 1.5, vehicle: true }, android);
    registerProp('hound', { type: 'robot', mass: 0.6, damage: 50, halfH: 1.25, radius: 1.7, vehicle: true }, hound);
  }

  /** Walk (or drive) round a closed loop of [x, z] points; `open` loops go there and back, `hold` never turns to face the way. */
  patrol(p, points, speed, { start = 0, open = false, hold = false } = {}) {
    const pts = open ? [...points, ...points.slice(1, -1).reverse()] : points;
    const at = [0];
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; at.push(at[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
    const w = { p, pts, at, s: (start % 1) * at[at.length - 1], seg: 0, speed, v: speed, stride: start * 40, scared: 0, hold };
    this.walkers.push(w);
    return this._legs(p, w);
  }

  /** Stands on its spot; mode 'traffic' waves the cars on. */
  stand(p, mode = 'traffic') { return this._legs(p, { p, mode, stride: this.legged.length * 1.7, scared: 0, v: 0 }); }

  _legs(p, w) {
    if (LEGS[p.kind]) {
      w.first = this.legged.length * 4;
      this.legged.push(w);
      p.dress = (object) => {
        for (const [x, y, z, len] of LEGS[p.kind]) {
          const m = new THREE.Mesh(this.limbs.geometry, this.limbs.material);
          m.position.set(x, y, z); m.scale.set(len * 0.8, len, len * 0.8);
          object.add(m);
        }
      };
    }
    return w;
  }

  build() {
    const { C } = this, n = this.legged.length * 4;
    this.limbs = new THREE.InstancedMesh(limb(), C.props.baseMaterial, Math.max(1, n));
    this.limbs.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.limbs.frustumCulled = false;
    this.limbs.castShadow = !C.low;
    C.group.add(this.limbs);
    C.disposables.push(this.limbs.geometry, this.limbs);
    this.update(0, 0, null);
  }

  update(dt, t, focus) {
    const { C } = this;
    for (const w of this.walkers) {
      const { p, at, pts } = w;
      if (!p.alive || p.flying || p.wreck) continue;
      // anything twenty metres tall nearby: stop and panic politely
      let near = false;
      if (focus) for (const f of focus) { if (!f) continue; const dx = f.x - p.x, dz = f.z - p.z; if (dx * dx + dz * dz < 620) near = true; }
      w.scared += ((near ? 1 : 0) - w.scared) * Math.min(1, dt * 5);
      w.v += ((near ? 0 : w.speed) - w.v) * Math.min(1, dt * 4);
      const total = at[at.length - 1];
      w.s += w.v * dt;
      if (w.s >= total) w.s -= total;
      while (w.s < at[w.seg]) w.seg = 0;
      while (w.s >= at[w.seg + 1]) w.seg = (w.seg + 1) % pts.length;
      const a = pts[w.seg], b = pts[(w.seg + 1) % pts.length], k = (w.s - at[w.seg]) / Math.max(1e-3, at[w.seg + 1] - at[w.seg]);
      const x = a[0] + (b[0] - a[0]) * k, z = a[1] + (b[1] - a[1]) * k, want = Math.atan2(b[0] - a[0], b[1] - a[1]);
      let turn = want - p.yaw;
      turn -= Math.PI * 2 * Math.round(turn / (Math.PI * 2));
      if (!w.hold) p.yaw += turn * (dt ? Math.min(1, dt * 7) : 1);
      const h = C.props.groundHeight(x, z), ahead = C.props.groundHeight(x + Math.sin(p.yaw) * 3, z + Math.cos(p.yaw) * 3);
      w.stride += w.v * dt * 1.35;
      const hop = p.kind === 'courier' ? 0 : Math.abs(Math.sin(w.stride)) * 0.18;
      p.x = x; p.z = z; p.y = h + p.def.halfH + hop;
      const upright = p.kind === 'android' ? 0 : -Math.atan2(ahead - h, 3);
      p.q.setFromEuler(_e.set(upright, p.yaw + (p.kind === 'courier' ? w.scared * Math.sin(t * 9) * 0.7 : 0), 0, 'YXZ'));
      C.props._write(p);
    }
    const L = this.limbs;
    for (const w of this.legged) {
      const { p } = w, legs = LEGS[p.kind];
      if (!p.alive || (p.wreck && p.scaleY < 1)) {
        if (!w.gone) { w.gone = true; for (let i = 0; i < 4; i++) L.setMatrixAt(w.first + i, ZERO); }
        continue;
      }
      _m.compose(_p.set(p.x, p.y, p.z), p.q, _s.set(1, 1, 1));
      for (let i = 0; i < 4; i++) {
        const [x, y, z, len, swing, arm] = legs[i];
        let rx = Math.sin(w.stride) * swing * Math.min(1, w.v / 3), rz = 0;
        if (arm) {
          const side = arm === 1 ? -1 : 1;
          rz = side * 0.12;
          if (w.mode === 'traffic') { // one arm says stop, the other says come on then
            const beat = Math.floor(t * 0.35 + w.stride) % 2 ? 1 : -1;
            if (side === beat) { rx = -2.9 + Math.sin(t * 7) * 0.25; rz = side * 0.2; } else { rx = -1.5; rz = side * (0.6 + 0.5 * Math.sin(t * 5)); }
          } else if (w.mode === 'wave') rx = side > 0 ? -2.8 + Math.sin(t * 8) * 0.35 : 0;
          if (w.scared > 0.02) { rx += (-2.85 + Math.sin(t * 22 + i) * 0.3 - rx) * w.scared; rz += (side * 0.45 - rz) * w.scared; }
        }
        _l.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, 0, rz, 'XYZ')), _s.set(len * 0.8, len, len * 0.8));
        L.setMatrixAt(w.first + i, _l.premultiply(_m));
      }
    }
    L.instanceMatrix.needsUpdate = true;
  }
}

/** Parcel drones on lanes above the streets. They can be swatted out of the air, and a replacement turns up later. */
export class Drones {
  constructor(C, n, lanes) {
    this.C = C;
    this.lanes = lanes; // [axis, at, height, from, to]
    this.hit = null; // (position) => {} told about every one brought down
    const r = C.rand;
    this.list = Array.from({ length: n }, (_, i) => {
      const lane = lanes[i % lanes.length], dir = i % 2 ? 1 : -1;
      return { lane, dir, a: lane[3] + r() * (lane[4] - lane[3]), off: dir * (2.6 + r() * 1.5), lift: r() * 5, speed: 9 + r() * 7, phase: r() * 10, down: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, falling: false };
    });
    this.mesh = new THREE.InstancedMesh(quadcopter(), C.props.baseMaterial, n);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = !C.low;
    C.group.add(this.mesh);
    C.disposables.push(this.mesh.geometry, this.mesh);
    spinners(C, ROTORS, this.mesh, n);
    this.update(0, 0);
  }

  update(dt, t) {
    const { C } = this;
    this.list.forEach((d, i) => {
      if (d.down > 0) {
        d.down -= dt;
        if (d.falling) {
          d.vy -= 45 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.spin += dt * 9;
          _m.compose(_p.set(d.x, d.y, d.z), _q.setFromEuler(_e.set(d.spin, d.spin * 0.7, 0)), _s.set(1.25, 1.25, 1.25));
          if (d.y < C.props.groundHeight(d.x, d.z) + 1) { d.falling = false; C.fx.explosion(new THREE.Vector3(d.x, d.y, d.z), 0.6); this.mesh.setMatrixAt(i, ZERO); } else this.mesh.setMatrixAt(i, _m);
        }
        if (d.down <= 0) d.a = d.dir > 0 ? d.lane[3] : d.lane[4];
        return;
      }
      const [axis, at, height, from, to] = d.lane;
      d.a += d.dir * d.speed * dt;
      if (d.a > to) d.a = from; else if (d.a < from) d.a = to;
      const across = at + d.off + Math.sin(t * 0.6 + d.phase) * 0.8;
      d.x = axis === 'x' ? d.a : across; d.z = axis === 'x' ? across : d.a;
      d.y = height + d.lift + Math.sin(t * 1.7 + d.phase) * 0.7;
      const yaw = axis === 'x' ? d.dir * Math.PI / 2 : d.dir > 0 ? 0 : Math.PI;
      _m.compose(_p.set(d.x, d.y, d.z), _q.setFromEuler(_e.set(0.2, yaw, Math.sin(t * 1.1 + d.phase) * 0.1, 'YXZ')), _s.set(1.25, 1.25, 1.25));
      this.mesh.setMatrixAt(i, _m);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  damage(c, radius, power, dir) {
    let score = 0;
    const reach = (radius + 2.5) ** 2;
    for (const d of this.list) {
      if (d.down > 0) continue;
      const dx = d.x - c.x, dy = d.y - c.y, dz = d.z - c.z;
      if (dx * dx + dy * dy + dz * dz > reach) continue;
      const l = Math.hypot(dx, dz) || 1;
      d.down = 20 + d.phase; d.falling = true; d.spin = 0;
      d.vx = (dx / l) * 14 + (dir ? dir.x * 16 : 0); d.vz = (dz / l) * 14 + (dir ? dir.z * 16 : 0); d.vy = 12;
      _p.set(d.x, d.y, d.z);
      this.C.fx.sparks(_p.clone(), new THREE.Vector3(0, 1, 0), 0xffd060, 14);
      this.C.bus?.emit('prop:destroy', { position: _p.clone(), type: 'drone' });
      score += 60;
    }
    return score;
  }
}

/** The sea lions of Pier 39: they bob, they bark, and they leave when a monster wades up. spots: [x, z, yaw, size]. */
export class SeaLions {
  constructor(C, spots) {
    this.C = C;
    this.list = spots.map(([x, z, yaw, k], i) => ({ x, z, yaw, k, phase: i * 2.39, dive: 0 }));
    this.mesh = new THREE.InstancedMesh(lion(), C.props.baseMaterial, spots.length);
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    C.group.add(this.mesh);
    C.disposables.push(this.mesh.geometry, this.mesh);
  }

  update(dt, t, focus) {
    this.list.forEach((s, i) => {
      let near = false;
      if (focus) for (const f of focus) if (f && (f.x - s.x) ** 2 + (f.z - s.z) ** 2 < 900) near = true;
      if (near && s.dive === 0) this.C.fx.splash(new THREE.Vector3(s.x, -1, s.z), 0.7);
      s.dive = near ? Math.min(1, s.dive + dt * 1.6) : Math.max(0, s.dive - dt * 0.5);
      // bark, bark, bark, rest
      const beat = (t * 0.23 + s.phase) % 1, bark = beat < 0.42 ? Math.max(0, Math.sin(beat * 6.2832 * 7)) : 0;
      const d = s.dive * s.dive * (3 - 2 * s.dive);
      _m.compose(_p.set(s.x, -0.1 + Math.sin(t * 1.3 + s.x * 0.2) * 0.16 - d * 5, s.z),
        _q.setFromEuler(_e.set(-0.1 - bark * 0.22 + d * 1.1, s.yaw + Math.sin(t * 0.5 + s.phase) * 0.25, 0, 'YXZ')), _s.set(s.k, s.k * (1 + bark * 0.07), s.k));
      this.mesh.setMatrixAt(i, _m);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
