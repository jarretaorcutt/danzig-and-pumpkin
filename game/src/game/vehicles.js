// Everything the cities send against a monster: patrol cars, trucks, robots, toys and the big silly things.
// Every model is one or a few merged meshes that share one material, so a whole convoy costs a handful of draw calls.
// Lights are part of the mesh: attribute aGlow = colour + mode, blinked by the shader from one clock.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { once, part, track, makeTank, makeHelicopter } from './models.js';

/** Shared clock of every blinking lamp, advanced by the military. */
export const vehicleTime = { value: 0 };

// Light modes. SCAN and CHASE lamps add 0..0.95: where the lamp sits in its row.
const STEADY = 0, RED = 1, BLUE = 2, PULSE = 3, SCAN = 4, CHASE = 5;

export const vehicleMaterial = () => once('mat-vehicle', () => {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.46, metalness: 0.2 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = vehicleTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aGlow;\nuniform float uTime;\nvarying vec3 vGlow;')
      // lamps swap about 1.3 times a second: clearly a siren, never a strobe
      .replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
        {
          float m = floor(aGlow.w), u = fract(aGlow.w), k = 1.0;
          float beat = sin(uTime * 8.2);
          if (m == 1.0) k = 0.10 + 0.90 * smoothstep(-0.15, 0.35, beat);
          else if (m == 2.0) k = 0.10 + 0.90 * smoothstep(-0.15, 0.35, -beat);
          else if (m == 3.0) k = 0.60 + 0.40 * sin(uTime * 3.0);
          else if (m == 4.0) { float d = (u - 0.5 - 0.46 * sin(uTime * 2.6)) * 4.2; k = 0.16 + 0.95 * exp(-d * d); }
          else if (m == 5.0) k = 0.20 + 0.80 * smoothstep(0.55, 0.9, sin((u * 3.0 - uTime * 0.9) * 6.2832) * 0.5 + 0.5);
          vGlow = aGlow.rgb * k;
        }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGlow;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vGlow;');
  };
  m.customProgramCacheKey = () => 'vehicle-1';
  return m;
});

const G = new THREE.Color();
const FRONT = [Math.PI / 2, 0, 0], SIDE = [0, 0, Math.PI / 2];

/** Collects coloured primitives and merges them into one geometry. Front is +Z, the ground is y = 0. */
class Kit {
  constructor(low) { this.low = low; this.parts = []; }

  put(geometry, color, x, y, z, { r, s, glow } = {}) {
    const g = part(geometry, color, [x, y, z], r, s);
    const n = g.attributes.position.count, a = new Float32Array(n * 4);
    if (glow) {
      G.set(glow[0]).multiplyScalar(glow[1] ?? 2);
      for (let i = 0; i < n; i++) { a[i * 4] = G.r; a[i * 4 + 1] = G.g; a[i * 4 + 2] = G.b; a[i * 4 + 3] = glow[2] ?? STEADY; }
    }
    g.setAttribute('aGlow', new THREE.BufferAttribute(a, 4));
    this.parts.push(g);
    return this;
  }

  box(w, h, d, c, x, y, z, o) { return this.put(new THREE.BoxGeometry(w, h, d), c, x, y, z, o); }

  cyl(rt, rb, h, c, x, y, z, o = {}) { return this.put(new THREE.CylinderGeometry(rt, rb, h, o.seg || (this.low ? 8 : 16), 1, !!o.open), c, x, y, z, o); }

  ball(rad, c, x, y, z, o = {}) { return this.put(new THREE.SphereGeometry(rad, o.seg || (this.low ? 9 : 18), this.low ? 6 : 12, 0, Math.PI * 2, 0, o.cut ?? Math.PI), c, x, y, z, o); }

  torus(R, t, c, x, y, z, o = {}) { return this.put(new THREE.TorusGeometry(R, t, this.low ? 5 : 8, this.low ? 12 : 26, o.arc ?? Math.PI * 2), c, x, y, z, o); }

  /** Side outline [z, y] pushed out to width w with rounded edges; `arches` are [z, radius] wheel arches in the first edge. */
  slab(pts, w, c, x = 0, y = 0, z = 0, o = {}) {
    const bevel = this.low ? 0 : Math.min(o.bevel ?? 0.16, w * 0.2);
    const sh = new THREE.Shape();
    sh.moveTo(pts[0][0], pts[0][1]);
    for (const [az, ar] of o.arches || []) { sh.lineTo(az - ar, pts[0][1]); sh.absarc(az, pts[0][1], ar, Math.PI, 0, true); }
    for (let i = 1; i < pts.length; i++) sh.lineTo(pts[i][0], pts[i][1]);
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: w - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: this.low ? 4 : 8 });
    g.translate(0, 0, -(w - bevel * 2) / 2);
    g.rotateY(-Math.PI / 2);
    return this.put(g, c, x, y, z, o);
  }

  /** A soft-edged box. */
  soft(w, h, d, c, x, y, z, o = {}) {
    if (this.low) return this.box(w, h, d, c, x, y, z, o);
    const e = Math.min(o.bevel ?? 0.25, h * 0.45, d * 0.45);
    return this.slab([[-d / 2, -h / 2 + e], [-d / 2 + e, -h / 2], [d / 2 - e, -h / 2], [d / 2, -h / 2 + e], [d / 2, h / 2 - e], [d / 2 - e, h / 2], [-d / 2 + e, h / 2], [-d / 2, h / 2 - e]], w, c, x, y, z, { ...o, bevel: e * 0.7 });
  }

  /** A bar between two points. */
  beam(ax, ay, az, bx, by, bz, t, c, o = {}) {
    const d = new THREE.Vector3(bx - ax, by - ay, bz - az), len = d.length();
    const g = o.round ? new THREE.CylinderGeometry(t / 2, (o.t2 ?? t) / 2, len, this.low ? 6 : 10) : new THREE.BoxGeometry(t, len, o.tz ?? t);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(len)));
    return this.put(g, c, (ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, { glow: o.glow });
  }

  lathe(points, c, x, y, z, o = {}) {
    return this.put(new THREE.LatheGeometry(points.map(([r, h]) => new THREE.Vector2(r, h)), o.seg || (this.low ? 12 : 26)), c, x, y, z, o);
  }

  wheels(hw, y, zs, r, w = 0.8, hub = 0xb8bcc4, tyre = 0x16171a) {
    for (const z of zs) for (const s of [-1, 1]) {
      this.cyl(r, r, w, tyre, s * hw, y, z, { r: SIDE });
      this.cyl(r * 0.6, r * 0.6, w + 0.08, hub, s * hw, y, z, { r: SIDE, seg: this.low ? 6 : 12 });
      if (this.low) continue;
      this.torus(r * 0.82, r * 0.14, 0x26282c, s * (hw + w * 0.48), y, z, { r: [0, Math.PI / 2, 0] });
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; this.box(0.1, r * 0.2, r * 0.2, 0x24262a, s * (hw + w * 0.5 + 0.03), y + Math.cos(a) * r * 0.38, z + Math.sin(a) * r * 0.38, { r: [a, 0, 0] }); }
      this.cyl(r * 0.17, r * 0.17, w + 0.24, 0x33363c, s * hw, y, z, { r: SIDE, seg: 8 });
    }
    return this;
  }

  /** Head and tail lamps on both sides. */
  lamps(hw, y, zf, zb, size = 0.8) {
    for (const s of [-1, 1]) {
      if (!this.low) this.box(size * 1.25, size * 0.75, 0.12, 0x9aa0a8, s * hw, y, zf - 0.04);
      this.box(size, size * 0.5, 0.18, 0xfff6d8, s * hw, y, zf, { glow: [0xfff0c8, 2.6] });
      this.box(size, size * 0.42, 0.16, 0x701010, s * hw, y, zb, { glow: [0xff1408, 1.7] });
    }
    return this;
  }

  /** Two-colour roof light bar. */
  lightbar(w, y, z, a = 0xff1c1c, b = 0x1c5cff) {
    this.box(w, 0.2, 0.95, 0x1c1e22, 0, y, z);
    const n = this.low ? 1 : 3, seg = (w * 0.42) / n;
    for (const s of [-1, 1]) for (let i = 0; i < n; i++) {
      this.soft(seg * 0.9, 0.5, 0.8, s < 0 ? 0x5a1014 : 0x10205a, s * (w * 0.07 + seg * (i + 0.5)), y + 0.35, z, { bevel: 0.12, glow: [s < 0 ? a : b, 4.2, s < 0 ? RED : BLUE] });
    }
    return this.box(w * 0.12, 0.42, 0.7, 0xe8ecf0, 0, y + 0.3, z);
  }

  /** The big wind-up key of every toy the elves build. */
  key(x, y, z, k = 1, r = [0, 0, 0]) {
    const back = r[0] === 0 && r[1] === 0;
    this.cyl(0.18 * k, 0.18 * k, 1.5 * k, 0xc8962a, x, y, z - 0.6 * k, { r: FRONT });
    for (const s of [-1, 1]) this.torus(0.75 * k, 0.24 * k, 0xf2c040, x + s * 0.85 * k, y, z - 1.4 * k, { r: back ? [0, 0, 0] : r });
    return this.ball(0.42 * k, 0xf2c040, x, y, z - 1.4 * k);
  }

  build() {
    const g = mergeGeometries(this.parts, false);
    for (const p of this.parts) p.dispose();
    g.computeBoundingSphere();
    return g;
  }
}

const geo = (name, low, make) => once(`veh-${name}${low ? '-low' : ''}`, () => { const k = new Kit(low); make(k, low); return k.build(); });

// ---- patrol ------------------------------------------------------------------------------------------
const CAR = {
  police: { body: 0x16181e, door: 0xf0f1f4, roof: 0xf0f1f4, trim: 0x2f6fd8, a: 0xff1c1c, b: 0x1c5cff },
  toy: { body: 0xd21f2a, door: 0xfff2da, roof: 0x1f8a48, trim: 0xf2c040, a: 0xff2a20, b: 0x28ff60, toy: true },
};

function patrolCar(k, low, c) {
  k.slab([[-4.85, 0.7], [4.8, 0.7], [4.95, 1.25], [4.75, 1.95], [2.1, 2.28], [-3.1, 2.34], [-4.8, 2.16], [-4.95, 1.3]], 4.2, c.body, 0, 0, 0, { bevel: 0.2, arches: [[-2.95, 1.15], [2.95, 1.15]] });
  k.box(3.6, 0.5, 9.0, 0x0c0d10, 0, 0.72, 0);
  k.slab([[2.15, 2.2], [0.8, 3.5], [-2.0, 3.5], [-3.2, 2.25]], 3.65, 0x18222e, 0, 0, 0, { bevel: 0.12 });
  k.slab([[0.92, 3.42], [0.6, 3.66], [-1.8, 3.66], [-2.12, 3.42]], 3.75, c.roof, 0, 0, 0, { bevel: 0.08 });
  for (const s of [-1, 1]) {
    k.beam(s * 1.78, 2.25, 2.12, s * 1.72, 3.5, 0.82, 0.16, c.roof).beam(s * 1.78, 2.28, -3.1, s * 1.72, 3.5, -1.98, 0.24, c.roof).beam(s * 1.84, 2.25, -0.55, s * 1.78, 3.5, -0.55, 0.18, c.body);
    k.box(0.1, 1.12, 3.5, c.door, s * 2.1, 1.62, -0.45);
    k.box(0.12, 0.2, 9.1, c.trim, s * 2.1, 1.02, 0, { s: [1, 1, 0.42] });
    if (low) continue;
    k.box(0.12, 1.1, 0.07, 0x30343a, s * 2.12, 1.62, -0.55).box(0.16, 0.12, 0.5, 0x9aa0a8, s * 2.13, 1.95, -0.1).box(0.16, 0.12, 0.5, 0x9aa0a8, s * 2.13, 1.95, -1.9);
    k.soft(0.5, 0.36, 0.32, c.body, s * 2.35, 2.5, 1.5, { bevel: 0.1 });
    k.cyl(0.2, 0.26, 0.4, 0xe8ecf0, s * 1.95, 2.72, 1.75, { r: FRONT, glow: [0xfff6e0, 1.4] });
  }
  k.wheels(1.85, 0.98, [-2.95, 2.95], 0.98, 0.78);
  k.lamps(1.55, 1.5, 4.92, -4.95, 0.9);
  k.lightbar(3.3, 3.75, -0.5, c.a, c.b);
  // push bar, grille lamps, bumpers
  k.box(4.0, 0.42, 0.35, 0x2a2d33, 0, 0.98, 4.95).box(4.0, 0.42, 0.35, 0x2a2d33, 0, 0.98, -4.98);
  for (const s of [-1, 1]) k.box(0.2, 1.3, 0.24, 0x1c1e22, s * 0.75, 1.5, 5.2);
  k.box(2.3, 0.2, 0.24, 0x1c1e22, 0, 1.95, 5.2).box(2.3, 0.2, 0.24, 0x1c1e22, 0, 1.4, 5.2);
  if (!low) {
    k.box(1.3, 0.5, 0.1, 0x08090b, 0, 1.55, 4.95);
    k.box(0.36, 0.2, 0.16, 0x501010, -0.45, 1.72, 4.98, { glow: [c.a, 3, BLUE] }).box(0.36, 0.2, 0.16, 0x101850, 0.45, 1.72, 4.98, { glow: [c.b, 3, RED] });
    k.box(1.0, 0.32, 0.08, 0xe8e6da, 0, 1.55, -5.0);
    k.cyl(0.035, 0.035, 2.3, 0x101114, 1.3, 3.3, -3.6, { r: [-0.25, 0, 0], seg: 5 });
    k.box(1.8, 0.06, 1.6, 0x24272d, 0, 2.3, 3.2, { r: [0.12, 0, 0] });
  }
  if (c.toy) k.key(0, 2.9, -4.4, 1.1);
}

/** The casino's own security: a gold and purple golf cart with a marquee for a roof and dice on the bonnet. */
function casinoCart(k, low) {
  const purple = 0x5a1f9a, gold = 0xf0b830, cream = 0xfff2d8;
  k.slab([[-3.2, 0.8], [3.1, 0.8], [3.3, 1.5], [2.7, 2.35], [1.3, 2.5], [1.1, 1.45], [-0.9, 1.45], [-1.1, 2.4], [-3.1, 2.4], [-3.35, 1.5]], 3.5, purple, 0, 0, 0, { bevel: 0.2, arches: [[-2.1, 0.95], [2.1, 0.95]] });
  k.box(3.56, 0.18, 6.2, gold, 0, 1.12, 0);
  k.soft(3.0, 0.5, 1.4, cream, 0, 2.55, -1.55).soft(3.0, 1.5, 0.45, cream, 0, 3.35, -2.35, { r: [-0.16, 0, 0] });
  k.wheels(1.65, 0.82, [-2.1, 2.1], 0.82, 0.7, gold);
  for (const s of [-1, 1]) {
    k.beam(s * 1.55, 2.3, 1.6, s * 1.6, 5.0, 1.0, 0.16, gold, { round: true }).beam(s * 1.55, 2.4, -2.7, s * 1.6, 5.0, -2.6, 0.16, gold, { round: true });
    if (!low) k.box(0.06, 0.5, 1.6, gold, s * 1.78, 1.9, -2.1);
  }
  k.soft(3.9, 0.4, 5.0, purple, 0, 5.15, -0.75, { bevel: 0.14 });
  // chasing bulbs round the marquee
  const n = low ? 3 : 6, m = low ? 3 : 7; let i = 0; const total = (n + m) * 2;
  for (let q = 0; q < m; q++) for (const s of [-1, 1]) k.ball(0.19, 0xffe9a0, s * 1.98, 5.15, -3.0 + (q / (m - 1)) * 4.5, { seg: 6, glow: [0xffc040, 3.4, CHASE + 0.95 * ((i++ % total) / total)] });
  for (let q = 0; q < n; q++) for (const z of [-3.28, 1.78]) k.ball(0.19, 0xffe9a0, -1.6 + (q / (n - 1)) * 3.2, 5.15, z, { seg: 6, glow: [0xff4fb0, 3.4, CHASE + 0.95 * ((i++ % total) / total)] });
  k.cyl(0.42, 0.5, 0.55, 0x6a3a00, 0, 5.6, -0.75, { glow: [0xffa020, 4, RED] });
  // a pair of dice for a bonnet mascot
  for (const [x, z, ry] of [[-0.6, 2.2, 0.5], [0.62, 2.0, -0.35]]) {
    k.soft(0.95, 0.95, 0.95, 0xf8f6f0, x, 2.95, z, { r: [0, ry, 0], bevel: 0.12 });
    if (!low) for (const [a, b] of [[-0.22, -0.22], [0.22, 0.22], [0, 0]]) k.cyl(0.09, 0.09, 0.06, 0xc81828, x + a * Math.cos(ry) + b * Math.sin(ry), 3.43, z - a * Math.sin(ry) + b * Math.cos(ry), { seg: 8 });
  }
  k.torus(0.55, 0.08, 0x18181c, 0.75, 3.1, 0.9, { r: [-0.9, 0, 0] }).beam(0.75, 2.4, 1.35, 0.75, 3.1, 0.92, 0.1, 0x18181c);
  k.lamps(1.2, 1.75, 3.22, -3.3, 0.7);
}

/** Beach patrol: a big-wheeled buggy with a rescue board on the roll cage. */
function beachBuggy(k, low) {
  const yellow = 0xf6b81c, white = 0xf6f7f8, red = 0xe0301e, dark = 0x22252b;
  k.slab([[-3.9, 1.3], [3.9, 1.3], [4.1, 1.9], [3.8, 2.6], [1.5, 2.85], [1.2, 2.2], [-1.6, 2.2], [-1.8, 2.8], [-3.9, 2.8], [-4.1, 1.9]], 3.9, yellow, 0, 0, 0, { bevel: 0.18, arches: [[-2.6, 1.45], [2.6, 1.45]] });
  k.box(3.96, 0.34, 7.9, white, 0, 2.08, 0, { s: [1, 1, 0.3] }).box(3.2, 0.5, 7.4, dark, 0, 1.25, 0);
  k.wheels(2.05, 1.3, [-2.6, 2.6], 1.3, 1.05, 0xf0f0f0);
  for (const s of [-1, 1]) {
    k.beam(s * 1.7, 2.8, 1.5, s * 1.55, 4.9, 0.5, 0.2, dark, { round: true }).beam(s * 1.55, 4.9, 0.5, s * 1.55, 4.9, -2.4, 0.2, dark, { round: true }).beam(s * 1.55, 4.9, -2.4, s * 1.7, 2.8, -3.2, 0.2, dark, { round: true });
    k.soft(1.2, 1.2, 0.4, 0x2a5a9a, s * 0.8, 3.0, -1.2, { r: [-0.15, 0, 0] }).soft(1.2, 0.4, 1.1, 0x2a5a9a, s * 0.8, 2.35, -0.6);
    if (!low) k.box(0.7, 0.16, 1.9, yellow, s * 2.15, 2.75, 2.6).box(0.7, 0.16, 1.9, yellow, s * 2.15, 2.8, -2.6);
  }
  k.beam(-1.6, 4.9, 0.5, 1.6, 4.9, 0.5, 0.2, dark).beam(-1.6, 4.9, -2.4, 1.6, 4.9, -2.4, 0.2, dark);
  k.slab([[1.55, 2.75], [0.65, 4.2], [0.55, 4.2], [1.4, 2.75]], 3.2, 0x5a8aa8, 0, 0, 0, { bevel: 0.03 });
  // rescue board and life ring
  k.ball(1, white, 0.55, 5.25, -0.9, { s: [0.85, 0.16, 3.9] }).ball(1, red, 0.55, 5.28, 1.1, { s: [0.62, 0.16, 1.7] }).box(0.1, 0.12, 5.4, red, 0.55, 5.42, -1.2);
  k.torus(0.85, 0.3, white, 0, 3.4, -4.1).torus(0.85, 0.31, red, 0, 3.4, -4.1, { arc: 0.8 }).torus(0.85, 0.31, red, 0, 3.4, -4.1, { arc: 0.8, r: [0, 0, Math.PI] });
  k.lightbar(1.5, 5.05, 0.55, 0xffa020, 0x1c5cff);
  k.lamps(1.35, 2.25, 4.08, -4.1, 0.8);
  k.beam(1.7, 2.8, -3.6, 1.9, 6.4, -3.9, 0.08, dark).box(0.05, 0.8, 1.3, red, 1.9, 6.0, -4.55);
}

/** Ski patrol sled: skis, a tunnel with a track, a windscreen and a flag. */
function skiSled(k, low) {
  const red = 0xd8202c, white = 0xf6f7fa, dark = 0x1c1f24;
  k.slab([[-3.3, 1.2], [0.4, 1.0], [2.9, 1.0], [3.6, 1.5], [3.1, 2.3], [1.2, 2.9], [0.2, 2.5], [-3.4, 2.4]], 2.3, red, 0, 0, 0, { bevel: 0.24 });
  k.slab([[-3.3, 0.1], [0.6, 0.1], [1.3, 0.8], [0.6, 1.25], [-3.3, 1.25], [-3.9, 0.7]], 1.7, dark, 0, 0, 0, { bevel: 0.05 });
  if (!low) for (let i = 0; i < 9; i++) k.box(1.8, 0.14, 0.16, 0x3c4048, 0, 0.06, -3.2 + i * 0.46);
  k.soft(1.5, 0.6, 3.0, 0x202228, 0, 2.7, -1.6).soft(1.5, 0.95, 0.4, 0x202228, 0, 3.15, -3.0);
  k.box(2.34, 0.26, 4.2, white, 0, 1.95, 0.4, { r: [-0.03, 0, 0] });
  k.slab([[1.5, 2.75], [0.6, 4.0], [0.45, 4.0], [1.15, 2.75]], 1.9, 0x79b8d8, 0, 0, 0, { bevel: 0.05 });
  k.beam(-1.15, 3.3, 0.35, 1.15, 3.3, 0.35, 0.18, dark, { round: true });
  for (const s of [-1, 1]) {
    k.slab([[-1.4, 0], [1.9, 0], [2.6, 0.7], [2.45, 0.8], [1.8, 0.2], [-1.4, 0.2]], 0.62, white, s * 1.5, 0, 1.9, { bevel: 0.04 });
    k.beam(s * 0.9, 1.4, 2.2, s * 1.5, 0.2, 2.0, 0.2, dark);
  }
  k.box(1.5, 0.4, 0.2, 0xfff6d8, 0, 2.05, 3.32, { r: [-0.5, 0, 0], glow: [0xfff0c8, 3] }).box(1.4, 0.24, 0.14, 0x701010, 0, 2.2, -3.45, { glow: [0xff1408, 2] });
  k.cyl(0.3, 0.36, 0.5, 0x6a3a00, 0.5, 3.8, -3.1, { glow: [0xffa020, 4, RED] }).cyl(0.3, 0.36, 0.5, 0x10205a, -0.5, 3.8, -3.1, { glow: [0x2c7cff, 4, BLUE] });
  k.beam(0.8, 2.4, -3.2, 0.9, 6.2, -3.6, 0.08, dark).box(0.05, 0.9, 1.5, 0xff8a1c, 0.9, 5.7, -4.35);
  // rescue toboggan in tow
  k.slab([[-7.2, 0.25], [-4.6, 0.25], [-4.1, 0.9], [-7.2, 0.9]], 1.9, 0xff8a1c, 0, 0, 0, { bevel: 0.12 }).beam(0, 0.7, -4.2, 0, 0.9, -3.3, 0.12, dark);
  k.soft(1.4, 0.6, 2.3, 0x2a62b8, 0, 1.1, -5.8);
}

/** Lake sheriff: a stubby patrol launch with a cabin, light bar and foam cannon. */
function patrolBoat(k, low) {
  const hull = 0xf2f4f6, green = 0x1f6a4a, dark = 0x1c2026, gold = 0xe8b030;
  const deck = (y, w, z0, z1, bow) => { const s = new THREE.Shape(); s.moveTo(-w, z0); s.lineTo(w, z0); s.lineTo(w, bow); s.quadraticCurveTo(w * 0.9, z1 - 1.2, 0, z1); s.quadraticCurveTo(-w * 0.9, z1 - 1.2, -w, bow); s.closePath(); return s; };
  const layer = (w, z0, z1, bow, y, h, c) => k.put(new THREE.ExtrudeGeometry(deck(0, w, z0, z1, bow), { depth: h, bevelEnabled: !low, bevelSize: 0.15, bevelThickness: 0.12, bevelSegments: 1, curveSegments: low ? 4 : 9 }).rotateX(Math.PI / 2).scale(1, 1, 1), c, 0, y + h, 0);
  layer(2.1, -5.4, 6.2, 1.6, 0.0, 1.1, dark);
  layer(2.55, -5.6, 7.1, 1.5, 0.9, 1.0, hull);
  layer(2.62, -5.65, 7.25, 1.5, 1.75, 0.34, green);
  k.box(4.4, 0.12, 6.0, 0xb08850, 0, 2.12, -2.2);
  k.slab([[-2.6, 2.1], [2.4, 2.1], [1.4, 4.9], [-2.6, 4.9]], 3.5, hull, 0, 0, 0, { bevel: 0.18 });
  k.slab([[2.1, 3.0], [1.52, 4.6], [1.3, 4.6], [1.9, 3.0]], 3.0, 0x23465c, 0, 0, 0.12, { bevel: 0.04 });
  for (const s of [-1, 1]) k.box(0.1, 1.2, 3.0, 0x23465c, s * 1.76, 3.9, -0.8).box(0.12, 0.3, 5.0, gold, s * 1.77, 2.75, -0.1, { s: [1, 1, 0.94] });
  k.soft(4.0, 0.3, 5.0, green, 0, 5.05, -0.7, { bevel: 0.1 });
  k.lightbar(2.8, 5.3, -0.2);
  k.beam(-1.5, 5.1, -2.6, -1.0, 7.0, -2.9, 0.16, dark).beam(1.5, 5.1, -2.6, 1.0, 7.0, -2.9, 0.16, dark).box(2.4, 0.3, 0.5, hull, 0, 7.0, -2.9).cyl(0.7, 0.7, 0.35, 0xe8ecf0, 0, 7.35, -2.9);
  k.cyl(0.6, 0.8, 0.8, dark, 0, 2.6, 4.4).cyl(0.26, 0.32, 2.6, 0x7a828a, 0, 3.4, 5.3, { r: [1.35, 0, 0] }).cyl(0.42, 0.34, 0.5, 0xd8302a, 0, 3.65, 6.6, { r: [1.35, 0, 0] });
  for (const s of [-1, 1]) {
    k.soft(1.0, 1.7, 1.2, 0x2a2e35, s * 1.0, 2.3, -6.1);
    if (low) continue;
    for (let i = 0; i < 5; i++) k.beam(s * 2.4, 2.1, -0.5 + i * 1.3, s * 2.3, 3.0, -0.5 + i * 1.3, 0.09, 0xc8ccd2);
    k.beam(s * 2.3, 3.0, -0.5, s * 2.25, 3.0, 4.8, 0.1, 0xc8ccd2);
    k.torus(0.55, 0.2, 0xff6a1c, s * 1.9, 3.0, -2.2, { r: [0, Math.PI / 2, 0] });
  }
  k.ball(0.24, 0x501010, -2.4, 2.4, 2.0, { seg: 8, glow: [0xff2020, 4] }).ball(0.24, 0x105018, 2.4, 2.4, 2.0, { seg: 8, glow: [0x20ff50, 3] });
}

const SHELL = 0xe9edf2, GUN = 0x343b45, JOINT = 0x1b1f26, CYAN = 0x28a8ff, AMBER = 0xff8a24;

/** A row of lamps that a light sweeps along, the robots' "eyes". */
function scanner(k, w, h, x, y, z, { n = k.low ? 5 : 11, color = CYAN, strength = 5, curve = 0, r } = {}) {
  for (let i = 0; i < n; i++) {
    const u = n > 1 ? i / (n - 1) : 0.5, a = (u - 0.5) * 2;
    k.box((w / n) * 0.86, h, 0.14, 0x061422, x + a * (w / 2) * (1 - 1 / n), y, z - curve * a * a, { r: curve ? [0, a * curve * 1.4 / w * 2, 0] : r, glow: [color, strength, SCAN + 0.95 * u] });
  }
  return k;
}

function roboDogBody(k, low) {
  k.soft(2.0, 1.35, 4.6, SHELL, 0, 3.5, -0.2, { bevel: 0.35 });
  k.soft(1.5, 0.5, 3.7, GUN, 0, 4.25, -0.3).soft(2.12, 0.42, 3.4, GUN, 0, 3.15, -0.2, { bevel: 0.1 });
  k.box(2.16, 0.12, 3.0, CYAN, 0, 3.62, -0.3, { glow: [CYAN, 2.2, PULSE] });
  // neck and a wedge of a head with a visor
  k.beam(0, 3.9, 1.8, 0, 4.9, 2.7, 0.8, JOINT);
  k.slab([[-0.9, -0.55], [1.0, -0.55], [1.55, -0.1], [1.1, 0.6], [-0.7, 0.75], [-1.1, 0.2]], 1.7, SHELL, 0, 5.1, 3.0, { bevel: 0.2 });
  k.box(1.5, 0.52, 0.2, 0x05080d, 0, 5.2, 4.18, { r: [-0.35, 0, 0] });
  scanner(k, 1.35, 0.26, 0, 5.22, 4.3, { n: low ? 3 : 7, r: [-0.35, 0, 0] });
  k.box(1.3, 0.2, 0.9, GUN, 0, 4.52, 3.7);
  for (const s of [-1, 1]) {
    k.slab([[-0.3, 0], [0.4, 0], [0.0, 1.15]], 0.22, GUN, s * 0.68, 5.7, 2.6, { bevel: 0.04 });
    for (const z of [-1.8, 1.45]) k.cyl(0.62, 0.62, 0.5, GUN, s * 1.15, 3.4, z, { r: SIDE }).cyl(0.34, 0.34, 0.56, AMBER, s * 1.17, 3.4, z, { r: SIDE, seg: 10 });
  }
  k.beam(0, 4.1, -2.4, 0, 6.0, -3.5, 0.14, JOINT).ball(0.24, 0x061422, 0, 6.1, -3.55, { seg: 8, glow: [CYAN, 5, RED] });
  if (!low) for (let i = 0; i < 4; i++) k.box(1.0, 0.08, 0.2, JOINT, 0, 4.54, -1.6 + i * 0.5);
}

function roboDogLegs(k, low, flip) {
  for (const [s, z] of [[flip, 1.45], [-flip, -1.8]]) {
    const bend = -0.85;
    k.beam(s * 1.45, 3.4, z, s * 1.45, 1.85, z + bend, 0.55, SHELL, { tz: 0.62 }).ball(0.4, GUN, s * 1.45, 1.85, z + bend, { seg: 10 });
    k.beam(s * 1.45, 1.85, z + bend, s * 1.45, 0.3, z + 0.05, 0.3, JOINT, { round: true }).soft(0.62, 0.34, 0.8, GUN, s * 1.45, 0.18, z + 0.1);
  }
}

// ---- barricades --------------------------------------------------------------------------------------
const BARRIERS = {
  barricade(k, low) {
    const orange = 0xff6a14, white = 0xf6f7f8;
    for (const s of [-1, 1]) {
      for (const d of [-1, 1]) k.beam(s * 3.5, 4.1, 0, s * 3.5, 0, d * 1.4, 0.34, 0xe8e9ec);
      k.box(0.3, 0.2, 2.2, 0xb8bcc4, s * 3.5, 1.2, 0);
      k.cyl(0.42, 0.42, 0.5, 0x6a3a00, s * 3.5, 4.55, 0, { r: FRONT, glow: [0xffa020, 4.5, s < 0 ? RED : BLUE] }).box(0.7, 0.4, 0.5, 0x2a2d33, s * 3.5, 4.15, 0);
    }
    for (const [y, z] of [[3.35, 0.42], [1.9, 0.82]]) {
      k.box(8.6, 1.05, 0.24, white, 0, y, z);
      const n = low ? 5 : 7;
      for (let i = 0; i < n; i++) k.slab([[0, 0], [0.3, 0], [0.3, 1], [0, 1]], 0.62, orange, -3.6 + i * (7.2 / (n - 1)), y - 0.5, z - 0.14, { bevel: 0.01, r: [0, 0, 0] });
    }
    for (const x of [-5.1, 5.1]) { k.cyl(0.14, 0.72, 2.1, orange, x, 1.2, 0.5).cyl(0.36, 0.5, 0.5, white, x, 1.35, 0.5).box(1.7, 0.2, 1.7, 0x20232a, x, 0.12, 0.5); }
  },
  lasergate(k, low) {
    for (const s of [-1, 1]) {
      k.lathe([[0.01, 0], [1.2, 0], [1.1, 0.5], [0.75, 0.9], [0.68, 4.6], [0.85, 4.9], [0.6, 5.4], [0.01, 5.5]], SHELL, s * 4.2, 0, 0).cyl(0.78, 0.78, 0.4, GUN, s * 4.2, 1.2, 0);
      k.cyl(0.74, 0.74, 0.34, CYAN, s * 4.2, 4.5, 0, { glow: [CYAN, 4, s < 0 ? RED : BLUE] });
      for (const y of [1.6, 2.6, 3.6]) k.box(0.5, 0.34, 0.5, JOINT, s * 3.55, y, 0);
    }
    for (const y of [1.6, 2.6, 3.6]) k.cyl(0.09, 0.09, 7.0, 0x062040, 0, y, 0, { r: SIDE, seg: 6, glow: [CYAN, 6, PULSE] });
    scanner(k, 3.2, 0.5, 0, 0.45, 0.7, { n: low ? 4 : 9 });
    k.soft(4.2, 0.7, 1.2, GUN, 0, 0.42, 0);
  },
  snowfence(k, low) {
    const orange = 0xff6a14;
    for (const x of [-4.6, -1.6, 1.6, 4.6]) k.cyl(0.16, 0.16, 5.2, 0xd8b060, x, 2.6, 0, { seg: 7 }).ball(0.26, 0xd8202c, x, 5.3, 0, { seg: 8 });
    for (let i = 0; i < 5; i++) k.box(9.4, 0.26, 0.12, orange, 0, 0.9 + i * 0.8, 0.12);
    for (let i = 0; i < (low ? 7 : 13); i++) k.box(0.22, 3.5, 0.1, orange, -4.5 + i * (9 / (low ? 6 : 12)), 2.5, 0.12);
    for (const s of [-1, 1]) k.box(1.5, 1.2, 0.08, s < 0 ? 0xd8202c : 0x2a62d8, s * 3.1, 4.5, 0.28).cyl(0.34, 0.34, 0.4, 0x6a3a00, s * 1.6, 5.7, 0, { glow: [0xffa020, 4.5, s < 0 ? RED : BLUE] });
    k.ball(1.6, 0xeef4fb, -3, 0.1, 0.3, { s: [1.9, 0.55, 1] }).ball(1.5, 0xeef4fb, 2.6, 0.1, -0.2, { s: [2.0, 0.5, 1] });
  },
  candy(k, low) {
    const red = 0xe0202c, white = 0xfbfbfb, n = low ? 5 : 9;
    for (const s of [-1, 1]) {
      for (let i = 0; i < n; i++) k.cyl(0.36, 0.36, 4.6 / n, i % 2 ? white : red, s * 4, (i + 0.5) * (4.6 / n), 0);
      for (let i = 0; i < 6; i++) k.torus(0.85, 0.36, i % 2 ? white : red, s * 4 - s * 0.85, 4.6, 0, { arc: Math.PI / 6 + 0.02, r: [0, s > 0 ? 0 : Math.PI, i * (Math.PI / 6)] });
      k.torus(0.55, 0.2, 0x1f9a48, s * 4 - 0.5, 3.2, 0.4).torus(0.55, 0.2, 0x1f9a48, s * 4 + 0.5, 3.2, 0.4).ball(0.3, 0xf2c040, s * 4, 3.2, 0.5, { seg: 8 });
    }
    for (const y of [1.3, 2.6]) for (let i = 0; i < n; i++) k.cyl(0.3, 0.3, 7.4 / n + 0.01, i % 2 ? red : white, -3.7 + (i + 0.5) * (7.4 / n), y, 0, { r: SIDE });
    for (let i = 0; i < (low ? 4 : 8); i++) k.ball(0.24, 0xffffff, -3.1 + i * (6.2 / (low ? 3 : 7)), 3.2 - Math.sin((i / (low ? 3 : 7)) * Math.PI) * 0.4, 0.2, { seg: 7, glow: [[0xff3040, 0x30ff60, 0xffc030, 0x40a0ff][i % 4], 3, CHASE + (i % 8) / 9] });
  },
};

// ---- trucks ------------------------------------------------------------------------------------------
const TRUCK = {
  armoured: { body: 0x5d6873, dark: 0x343c45, trim: 0xf2c030, a: 0xff1c1c, b: 0x1c5cff, nozzle: 0xd8302a },
  lake: { body: 0xeef1f2, dark: 0x1f5a44, trim: 0xe8b030, a: 0xff1c1c, b: 0x1c5cff, nozzle: 0xff7a1c },
  snowgun: { body: 0xd8202c, dark: 0x2a2f38, trim: 0xffffff, a: 0xffa020, b: 0xffa020, snow: true },
  toy: { body: 0x1f8a48, dark: 0x8c1420, trim: 0xf2c040, a: 0xff2a20, b: 0x28ff60, nozzle: 0xf2c040, toy: true },
};

function armouredTruck(k, low, c) {
  k.box(4.2, 0.8, 11.6, 0x17191d, 0, 1.3, -0.1);
  k.slab([[-6.0, 1.5], [2.0, 1.5], [2.0, 6.0], [-5.6, 6.0], [-6.0, 5.6]], 5.0, c.body, 0, 0, 0, { bevel: 0.22 });
  k.slab([[2.0, 1.5], [5.9, 1.5], [6.1, 2.3], [5.9, 3.3], [4.3, 3.65], [3.2, 5.5], [2.0, 5.6]], 4.7, c.body, 0, 0, 0, { bevel: 0.2 });
  k.slab([[4.28, 3.75], [3.36, 5.2], [3.2, 5.2], [4.1, 3.75]], 3.9, 0x16222e, 0, 0, 0.1, { bevel: 0.03 });
  k.box(5.08, 0.55, 7.7, c.trim, 0, 3.0, -2.0).box(5.1, 0.5, 11.4, c.dark, 0, 1.75, -0.1);
  for (const s of [-1, 1]) {
    k.box(0.1, 1.1, 1.3, 0x16222e, s * 2.36, 4.5, 2.7).box(0.12, 0.45, 1.1, 0x16222e, s * 2.52, 4.7, -0.4).box(0.12, 0.45, 1.1, 0x16222e, s * 2.52, 4.7, -3.6);
    if (low) continue;
    for (const z of [-5.6, -2.0, 1.6]) k.box(0.14, 4.0, 0.22, c.dark, s * 2.5, 3.9, z);
    for (const z of [-5, -4, -3, -1, 0, 1]) for (const y of [3.5, 5.6]) k.ball(0.09, 0xb8bec6, s * 2.52, y, z, { seg: 5 });
    k.soft(0.4, 0.8, 0.35, 0x17191d, s * 2.75, 4.3, 3.9, { bevel: 0.08 }).box(0.7, 0.14, 1.6, 0x24272d, s * 2.5, 1.35, 2.6);
    k.cyl(0.2, 0.2, 3.4, 0x8a9098, s * 2.2, 5.2, 1.9, { seg: 8 });
  }
  k.wheels(2.15, 1.25, [-4.6, -2.0, 4.1], 1.25, 1.0, 0x8a9098);
  k.lamps(1.75, 2.5, 6.12, -6.05, 0.9);
  k.box(4.9, 0.8, 0.5, 0x24272d, 0, 1.5, 6.1).box(2.4, 0.9, 0.12, 0x0c0d10, 0, 2.55, 6.1);
  if (!low) { for (let i = 0; i < 4; i++) k.box(2.4, 0.08, 0.16, 0x9aa0a8, 0, 2.2 + i * 0.23, 6.14); for (const s of [-1, 1]) k.box(1.9, 3.2, 0.1, c.dark, s * 1.05, 3.9, -6.0).box(0.16, 0.7, 0.2, 0xb8bec6, s * 0.28, 3.8, -6.08); }
  k.lightbar(3.2, 5.7, 2.6, c.a, c.b);
  if (c.toy) k.key(0, 4.4, -6.0, 1.5);
}

function truckGun(k, low, c) {
  if (c.snow) { // a snow gun: a big yellow fan barrel ringed with nozzles
    k.cyl(1.0, 1.2, 0.9, 0x2a2f38, 0, 0.45, 0).beam(-1.7, 0.8, 0, -1.7, 2.6, 0, 0.36, 0x2a2f38).beam(1.7, 0.8, 0, 1.7, 2.6, 0, 0.36, 0x2a2f38).box(3.8, 0.36, 0.6, 0x2a2f38, 0, 0.9, 0);
    k.lathe([[1.0, -2.0], [1.45, -1.7], [1.5, 1.4], [1.7, 2.1], [1.45, 2.1], [1.25, 1.2], [1.2, -1.6]], 0xf6b81c, 0, 2.6, 0.3, { r: FRONT });
    k.cyl(1.2, 1.2, 0.1, 0x14161a, 0, 2.6, 0.2, { r: FRONT }).cyl(0.4, 0.3, 1.2, 0xe8ecf0, 0, 2.6, 0.9, { r: FRONT });
    for (let i = 0; i < 6; i++) k.box(0.3, 1.0, 0.1, 0x9aa2ac, Math.sin(i * 1.047) * 0.7, 2.6 + Math.cos(i * 1.047) * 0.7, 0.5, { r: [0, 0.5, -i * 1.047] });
    for (let i = 0; i < (low ? 6 : 12); i++) { const a = (i / (low ? 6 : 12)) * Math.PI * 2; k.ball(0.15, 0xdff4ff, Math.sin(a) * 1.6, 2.6 + Math.cos(a) * 1.6, 2.4, { seg: 6, glow: [0x9fdcff, 1.6] }); }
    return;
  }
  k.cyl(1.25, 1.45, 0.7, c.dark, 0, 0.35, 0).soft(2.0, 1.3, 2.2, c.body, 0, 1.2, 0);
  k.cyl(0.36, 0.42, 3.4, 0x8a9098, 0, 1.35, 2.3, { r: [1.45, 0, 0] }).cyl(0.75, 0.44, 0.9, c.nozzle, 0, 1.58, 4.2, { r: [1.45, 0, 0] }).cyl(0.52, 0.52, 0.12, 0x0c0d10, 0, 1.63, 4.62, { r: [1.45, 0, 0] });
  for (const s of [-1, 1]) k.cyl(0.5, 0.5, 2.0, c.toy ? 0xfff2da : 0x2f7ac8, s * 1.35, 1.2, -0.2, { r: FRONT }).ball(0.5, c.toy ? 0xfff2da : 0x2f7ac8, s * 1.35, 1.2, 0.8, { seg: 10 });
}

const VAN = {
  swat: { body: 0x1d2736, dark: 0x0f141c, trim: 0xe8ecf0, a: 0xff1c1c, b: 0x1c5cff },
  toy: { body: 0x7a2fb0, dark: 0x3a1460, trim: 0xf2c040, a: 0xff2a20, b: 0x28ff60, toy: true },
};

/** A tall response van with a battering ram for a bumper. */
function swatVan(k, low, c) {
  k.box(4.4, 0.7, 11.8, 0x101216, 0, 1.25, 0);
  k.slab([[-6.1, 1.3], [5.6, 1.3], [6.0, 2.0], [5.8, 3.2], [4.7, 3.7], [3.7, 6.3], [3.0, 6.7], [-5.8, 6.7], [-6.1, 6.4]], 5.0, c.body, 0, 0, 0, { bevel: 0.3, arches: [[-3.7, 1.45], [3.7, 1.45]] });
  k.slab([[4.72, 3.95], [3.86, 6.05], [3.7, 6.05], [4.55, 3.95]], 4.2, 0x24384a, 0, 0, 0.08, { bevel: 0.03 });
  k.box(5.06, 0.34, 9.6, c.trim, 0, 3.55, -1.2);
  for (const s of [-1, 1]) {
    k.box(0.1, 1.3, 1.5, 0x24384a, s * 2.5, 5.0, 2.6);
    for (const z of [-0.2, -2.2, -4.2]) { k.box(0.1, 0.95, 1.4, 0x24384a, s * 2.5, 5.2, z); if (!low) for (let i = 0; i < 3; i++) k.box(0.16, 0.95, 0.09, 0x8a9098, s * 2.52, 5.2, z - 0.4 + i * 0.4); }
    if (low) continue;
    k.box(0.12, 4.4, 0.1, c.dark, s * 2.51, 4.0, 1.5).box(0.16, 0.16, 0.7, 0x9aa0a8, s * 2.54, 3.95, 1.0);
    k.soft(0.4, 1.0, 0.4, 0x101216, s * 2.85, 4.9, 4.2, { bevel: 0.08 }).box(0.7, 0.16, 5.0, 0x24272d, s * 2.5, 1.15, 0);
    k.beam(s * 1.2, 7.0, -5.4, s * 1.2, 7.0, 1.4, 0.14, 0xc8ccd2);
  }
  if (!low) for (let i = 0; i < 8; i++) k.box(2.4, 0.12, 0.14, 0xc8ccd2, 0, 7.0, -5.0 + i * 0.85);
  k.wheels(2.1, 1.3, [-3.7, 3.7], 1.3, 1.0, 0x5a626c);
  k.lamps(1.9, 2.7, 6.02, -6.12, 0.95);
  k.lightbar(3.8, 6.75, 2.4, c.a, c.b);
  // the ram: a hazard-striped wedge on two struts
  for (const s of [-1, 1]) k.beam(s * 1.4, 1.6, 5.4, s * 1.4, 1.7, 7.0, 0.5, 0x2a2d33);
  k.slab([[6.7, 0.7], [7.4, 0.5], [7.9, 1.7], [7.4, 2.9], [6.7, 2.7]], 5.8, 0xf2b81c, 0, 0, 0, { bevel: 0.14 });
  for (let i = 0; i < 5; i++) k.box(0.5, 2.3, 0.3, 0x16181c, -2.3 + i * 1.15, 1.7, 7.66, { r: [0, 0, 0.45] });
  if (c.toy) k.key(0, 4.2, -6.1, 1.5);
}

/** Snow-plough: a high orange cab behind a huge curved blade, with a gritter on the back. */
function plow(k, low) {
  const orange = 0xff7a14, dark = 0x24282f, white = 0xf4f6f8;
  k.box(3.6, 0.9, 11.4, 0x17191d, 0, 1.6, -0.6);
  k.slab([[1.0, 2.0], [5.0, 2.0], [5.2, 3.8], [4.4, 4.2], [3.9, 6.5], [1.0, 6.7]], 4.3, orange, 0, 0, 0, { bevel: 0.24 });
  k.slab([[4.46, 4.35], [4.02, 6.2], [3.86, 6.2], [4.3, 4.35]], 3.6, 0x24384a, 0, 0, 0.08, { bevel: 0.03 });
  k.slab([[-6.4, 3.0], [-5.6, 2.2], [0.2, 2.2], [0.7, 3.0], [0.7, 5.8], [-6.4, 5.8]], 4.6, white, 0, 0, 0, { bevel: 0.18 });
  k.ball(1, 0xdfe6ee, 0, 5.7, -2.9, { s: [2.0, 1.1, 3.1] }).box(4.7, 0.4, 7.1, orange, 0, 5.6, -2.85);
  for (const s of [-1, 1]) {
    k.box(0.1, 1.3, 1.5, 0x24384a, s * 2.15, 5.3, 2.5);
    for (let i = 0; i < (low ? 2 : 4); i++) k.box(0.14, 2.9, 0.3, orange, s * 2.3, 4.0, -5.4 + i * 1.75);
    k.cyl(0.24, 0.24, 3.4, 0xb8bec6, s * 1.9, 6.4, 0.85, { seg: 8 });
    k.beam(s * 1.3, 2.0, 4.8, s * 1.3, 1.7, 7.2, 0.44, dark);
    k.beam(s * 2.9, 3.7, 7.5, s * 3.2, 5.6, 7.5, 0.12, dark).box(0.5, 0.5, 0.1, 0xff4020, s * 3.2, 5.7, 7.5, { glow: [0xff5020, 1.4] });
  }
  k.wheels(1.95, 1.45, [-4.8, -1.9, 3.3], 1.45, 1.1, orange);
  // the blade: a slice of a tube, striped along the top
  const blade = []; for (let i = 0; i <= 6; i++) { const a = -0.95 + (i / 6) * 1.9; blade.push([7.2 + 1.6 - Math.cos(a) * 1.6, 2.1 + Math.sin(a) * 2.2]); }
  for (let i = 6; i >= 0; i--) blade.push([blade[i][0] - 0.34, blade[i][1]]);
  k.slab(blade, 8.4, 0xf2b81c, 0, 0, 0, { bevel: 0.05 });
  for (let i = 0; i < 6; i++) k.box(0.7, 0.5, 0.42, 0x16181c, -3.5 + i * 1.4, 3.85, 7.75, { r: [0.5, 0, 0.4] });
  for (const x of [-2.8, 0, 2.8]) k.box(0.24, 3.4, 0.5, dark, x, 2.1, 6.95);
  k.lamps(1.6, 3.2, 5.25, -6.5, 0.85);
  for (const s of [-1, 1]) k.cyl(0.42, 0.5, 0.6, 0x6a3a00, s * 1.3, 7.05, 2.4, { glow: [0xffa020, 4.5, s < 0 ? RED : BLUE] });
  k.cyl(1.3, 1.3, 0.25, dark, 0, 1.0, -7.0);
}

/** Security robot: a tall white bullet on fat wheels, black glass band, blue scanner ring. */
function guardBotBase(k, low) {
  k.lathe([[0.01, 1.0], [2.7, 1.0], [2.95, 1.6], [2.75, 2.5], [2.45, 5.2], [2.2, 6.8], [1.9, 7.4], [0.01, 7.4]], SHELL, 0, 0, 0, { s: [1, 1, 1.12] });
  k.cyl(2.78, 2.86, 0.5, GUN, 0, 2.3, 0, { s: [1, 1, 1.12], seg: 26 }).cyl(2.5, 2.52, 0.18, CYAN, 0, 5.3, 0, { s: [1, 1, 1.12], seg: 26, glow: [CYAN, 3.4, PULSE] });
  k.wheels(2.35, 1.05, [-1.9, 1.9], 1.05, 1.0, CYAN);
  k.box(2.4, 0.34, 0.2, AMBER, 0, 3.2, 2.86).box(1.7, 1.4, 0.2, 0x0a0e14, 0, 4.3, 2.72);
  if (!low) {
    for (let i = 0; i < 4; i++) k.box(1.2, 0.1, 0.1, CYAN, 0, 3.85 + i * 0.3, 2.85, { glow: [CYAN, 2, CHASE + i * 0.2] });
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) k.box(0.14, 0.12, 1.4, GUN, s * 2.62, 3.4 + i * 0.32, 0);
    k.box(1.6, 1.0, 0.16, GUN, 0, 3.6, -2.85);
  }
  for (const s of [-1, 1]) k.ball(0.7, GUN, s * 2.55, 5.9, 0.1, { seg: 12 }).beam(s * 2.7, 5.9, 0.1, s * 2.85, 5.0, 1.8, 0.5, JOINT, { round: true }).cyl(0.5, 0.42, 1.7, SHELL, s * 2.85, 4.9, 2.5, { r: FRONT }).cyl(0.34, 0.34, 0.3, CYAN, s * 2.85, 4.9, 3.4, { r: FRONT, glow: [CYAN, 4] });
}
function guardBotHead(k, low) {
  k.cyl(1.7, 1.95, 0.6, GUN, 0, 0.3, 0).ball(1.95, SHELL, 0, 0.6, 0, { cut: Math.PI / 2, s: [1, 1.05, 1] }).cyl(2.0, 1.95, 0.9, 0x05080d, 0, 0.95, 0, { seg: 26 });
  const n = low ? 6 : 13;
  for (let i = 0; i < n; i++) { const u = i / (n - 1), a = (u - 0.5) * 2.6; k.box(0.34, 0.42, 0.12, 0x061422, Math.sin(a) * 2.02, 0.95, Math.cos(a) * 2.02, { r: [0, a, 0], glow: [CYAN, 5.5, SCAN + 0.95 * u] }); }
  k.cyl(0.1, 0.1, 1.3, JOINT, 0.7, 3.0, -0.4, { seg: 6 }).ball(0.26, 0x501010, 0.7, 3.7, -0.4, { seg: 8, glow: [0xff5020, 4, RED] }).cyl(0.75, 0.85, 0.35, GUN, 0, 2.6, 0);
}

/** Delivery robot gone rogue: six wheels, a flag, and two cross little eyes. It delivers itself. */
function courier(k, low) {
  k.soft(4.6, 3.3, 7.0, SHELL, 0, 3.2, 0, { bevel: 0.6 }).soft(4.76, 1.0, 7.2, GUN, 0, 2.1, 0, { bevel: 0.3 }).soft(4.2, 0.4, 5.9, 0xdfe5ec, 0, 4.95, -0.2, { bevel: 0.15 });
  k.wheels(2.2, 1.05, [-2.6, 0, 2.6], 1.05, 0.9, CYAN);
  k.box(4.0, 1.5, 0.2, 0x05080d, 0, 3.7, 3.46);
  for (const s of [-1, 1]) {
    k.box(1.0, 0.62, 0.16, CYAN, s * 0.95, 3.7, 3.58, { glow: [CYAN, 5] }).box(1.35, 0.42, 0.2, 0x05080d, s * 0.95, 4.02, 3.6, { r: [0, 0, s * 0.42] });
    k.box(0.12, 0.16, 5.6, CYAN, s * 2.33, 3.4, 0, { glow: [CYAN, 2.6, PULSE] });
    if (!low) k.box(0.1, 1.1, 0.1, 0xa8b0ba, s * 2.33, 4.0, 0).box(0.3, 0.5, 0.4, AMBER, s * 2.2, 2.2, 3.5);
  }
  k.box(1.1, 0.16, 0.16, CYAN, 0, 3.2, 3.58, { glow: [CYAN, 4] });
  k.slab([[3.6, 0.8], [4.5, 1.0], [4.8, 1.8], [4.4, 2.5], [3.6, 2.6]], 5.2, AMBER, 0, 0, 0, { bevel: 0.2 });
  for (let i = 0; i < 4; i++) k.box(0.45, 1.4, 0.3, 0x16181c, -1.8 + i * 1.2, 1.75, 4.55, { r: [0, 0, 0.45] });
  k.beam(1.8, 4.9, -2.9, 1.9, 9.0, -3.2, 0.1, JOINT, { round: true }).box(0.06, 0.95, 1.5, AMBER, 1.9, 8.5, -3.95).ball(0.2, 0x501010, 1.9, 9.1, -3.2, { seg: 8, glow: [0xff5020, 4, RED] });
}

// ---- heavies -----------------------------------------------------------------------------------------
function walkerTorso(k, low) {
  k.cyl(1.5, 1.7, 0.8, JOINT, 0, 0.2, 0).soft(4.4, 3.2, 5.4, SHELL, 0, 2.2, 0.2, { bevel: 0.7 });
  k.slab([[1.2, 0.8], [3.7, 1.2], [4.4, 2.2], [3.6, 3.4], [1.2, 3.8]], 3.4, GUN, 0, 0, 0, { bevel: 0.3 });
  k.slab([[3.5, 1.9], [4.5, 2.2], [3.75, 3.1], [3.2, 3.2]], 3.0, 0x05080d, 0, 0, 0.12, { bevel: 0.08 });
  scanner(k, 2.6, 0.34, 0, 2.55, 4.42, { r: [-0.6, 0, 0], strength: 6.5 });
  k.soft(3.0, 0.7, 3.0, GUN, 0, 4.0, -0.6).box(2.2, 0.3, 0.3, AMBER, 0, 1.0, 3.55);
  for (const s of [-1, 1]) {
    k.cyl(0.95, 0.95, 1.2, GUN, s * 2.6, 2.4, 0, { r: SIDE }).soft(1.7, 1.9, 3.2, SHELL, s * 3.7, 2.4, 0.2, { bevel: 0.4 });
    for (const y of [2.0, 2.9]) k.cyl(0.3, 0.34, 3.6, GUN, s * 3.7, y, 3.2, { r: FRONT }).cyl(0.42, 0.42, 0.7, SHELL, s * 3.7, y, 4.6, { r: FRONT }).cyl(0.26, 0.26, 0.1, CYAN, s * 3.7, y, 4.98, { r: FRONT, glow: [CYAN, 4.5] });
    k.box(0.14, 0.2, 2.4, CYAN, s * 4.58, 2.4, 0.2, { glow: [CYAN, 2.6, PULSE] });
    k.cyl(0.55, 0.65, 1.4, GUN, s * 1.3, 3.7, -2.2, { r: [-0.6, 0, 0] });
    if (!low) { k.box(1.1, 0.14, 0.9, AMBER, s * 3.7, 3.42, -0.6); for (let i = 0; i < 3; i++) k.box(1.2, 0.1, 0.16, JOINT, s * 1.2, 4.38, -1.4 + i * 0.5); }
  }
  k.cyl(0.07, 0.07, 3.0, JOINT, 1.4, 5.4, -1.6, { seg: 5 }).ball(0.24, 0x501010, 1.4, 6.95, -1.6, { seg: 8, glow: [0xff5020, 4, RED] });
}
/** One bird leg, hip at the origin, foot 6.6 below. */
function walkerLeg(k, low) {
  k.ball(1.05, GUN, 0, 0, 0, { seg: 14 }).beam(0, 0, 0, 0, -2.7, -1.9, 1.25, SHELL, { tz: 1.5 }).cyl(0.85, 0.85, 1.5, JOINT, 0, -2.8, -1.95, { r: SIDE }).cyl(0.45, 0.45, 1.6, AMBER, 0, -2.8, -1.95, { r: SIDE, seg: 10 });
  k.beam(0, -2.8, -1.9, 0, -5.9, 0.5, 0.95, GUN, { tz: 1.1 }).beam(0, -3.2, -2.4, 0, -5.6, -0.4, 0.3, 0x9aa2ac, { round: true });
  k.ball(0.65, JOINT, 0, -5.8, 0.4, { seg: 10 }).soft(1.9, 0.7, 2.6, SHELL, 0, -6.25, 0.9, { bevel: 0.25 });
  for (const s of [-1, 1]) k.soft(0.75, 0.6, 1.5, GUN, s * 0.6, -6.3, 2.5, { r: [0, s * 0.2, 0], bevel: 0.2 });
  k.soft(0.8, 0.6, 1.2, GUN, 0, -6.3, -0.7, { bevel: 0.2 });
}

function droneGeometry(k, low) {
  k.ball(1.15, SHELL, 0, 0, 0, { s: [1, 0.62, 1.25] }).soft(1.3, 0.35, 1.9, GUN, 0, 0.62, -0.1, { bevel: 0.12 });
  k.cyl(0.62, 0.7, 0.4, JOINT, 0, -0.05, 1.35, { r: FRONT }).ball(0.5, 0x061422, 0, -0.05, 1.5, { seg: 12, glow: [CYAN, 6, PULSE] });
  k.box(1.7, 0.12, 0.12, CYAN, 0, 0.1, -1.35, { glow: [CYAN, 3] });
  for (const [x, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    k.beam(x * 0.7, 0.15, z * 0.7, x * 2.1, 0.45, z * 1.9, 0.26, GUN);
    k.torus(1.25, 0.11, z > 0 ? SHELL : AMBER, x * 2.1, 0.6, z * 1.9, { r: FRONT }).cyl(0.24, 0.2, 0.55, JOINT, x * 2.1, 0.5, z * 1.9, { seg: 8 });
    k.box(2.2, 0.05, 0.24, 0x9fb4c8, x * 2.1, 0.8, z * 1.9, { r: [0, x * z * 0.7, 0] }).box(2.2, 0.05, 0.24, 0x9fb4c8, x * 2.1, 0.8, z * 1.9, { r: [0, x * z * 0.7 + Math.PI / 2, 0] });
    k.ball(0.15, 0x101010, x * 2.1, 0.2, z * 1.9, { seg: 6, glow: [z > 0 ? 0x30ffb0 : 0xff3020, 4, x > 0 ? RED : BLUE] });
  }
  for (const s of [-1, 1]) k.beam(s * 0.6, -0.5, 0.7, s * 0.95, -1.15, 0.7, 0.12, JOINT).beam(s * 0.6, -0.5, -0.7, s * 0.95, -1.15, -0.7, 0.12, JOINT).beam(s * 0.95, -1.15, -1.0, s * 0.95, -1.15, 1.0, 0.13, JOINT);
}

function snowcatBody(k, low, big) {
  const red = big ? 0x2f62c8 : 0xd8202c, white = 0xf4f6f8, dark = 0x20242b;
  const parts = [];
  for (const s of [-1, 1]) { track(parts, s * 3.6, 2.7, low ? 10 : 30); k.box(1.4, 1.7, 9.6, 0x121315, s * 3.4, 1.3, -0.1); for (let i = 0; i < 5; i++) k.cyl(0.95, 0.95, 0.5, i % 2 ? white : red, s * 4.72, 1.2, -4.3 + i * 2.1, { r: SIDE }); }
  for (const g of parts) { g.setAttribute('aGlow', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 4), 4)); k.parts.push(g); }
  k.slab([[-6.0, 1.8], [5.6, 1.8], [6.0, 2.6], [5.6, 3.6], [-6.0, 3.6]], 4.9, red, 0, 0, 0, { bevel: 0.24 }).box(9.6, 0.24, 11.0, dark, 0, 2.85, -0.2);
  k.slab([[-0.4, 3.5], [5.0, 3.5], [5.2, 4.4], [4.0, 7.2], [-0.4, 7.2]], 4.7, white, 0, 0, 0, { bevel: 0.3 });
  k.slab([[5.18, 4.5], [4.12, 6.95], [3.9, 6.95], [4.95, 4.5]], 4.1, 0x2a5a78, 0, 0, 0.08, { bevel: 0.04 });
  for (const s of [-1, 1]) k.slab([[0.2, 4.5], [4.5, 4.5], [3.7, 6.7], [0.2, 6.7]], 0.1, 0x2a5a78, s * 2.36, 0, 0, { bevel: 0.01 }).box(0.14, 2.4, 0.2, white, s * 2.4, 5.6, 2.1).box(0.12, 0.3, 11.2, 0xffb020, s * 2.48, 3.1, -0.2);
  k.soft(5.0, 0.4, 5.6, red, 0, 7.35, 1.9, { bevel: 0.12 }).box(4.4, 0.5, 5.2, dark, 0, 3.8, -3.3);
  for (const x of [-1.6, -0.55, 0.55, 1.6]) k.cyl(0.4, 0.4, 0.4, 0xfff6d8, x, 7.85, 4.0, { r: FRONT, glow: [0xfff0c8, 3] });
  for (const s of [-1, 1]) k.cyl(0.36, 0.42, 0.55, 0x6a3a00, s * 1.9, 7.8, 0, { glow: [0xffa020, 4.5, s < 0 ? RED : BLUE] }).beam(s * 1.6, 2.2, 5.6, s * 1.6, 1.8, 7.4, 0.42, dark);
  k.slab([[7.2, 0.3], [7.9, 0.2], [7.7, 1.5], [8.2, 3.2], [7.8, 3.2], [7.2, 1.6]], 9.8, 0xffb020, 0, 0, 0, { bevel: 0.06 });
  for (let i = 0; i < 6; i++) k.box(0.7, 0.5, 0.4, 0x16181c, -4.2 + i * 1.68, 2.9, 8.05, { r: [0.2, 0, 0.45] });
  k.lamps(2.0, 3.0, 6.02, -6.05, 0.9);
}
function snowcatGun(k) {
  k.cyl(1.3, 1.5, 0.6, 0x20242b, 0, 0.3, 0).soft(2.6, 1.7, 3.2, 0xd8202c, 0, 1.3, -0.2, { bevel: 0.4 }).box(2.64, 0.3, 3.0, 0xf4f6f8, 0, 1.4, -0.2);
  k.cyl(0.7, 0.8, 5.2, 0xdfe6ec, 0, 1.6, 3.6, { r: [1.48, 0, 0] }).cyl(1.0, 0.8, 1.0, 0x20242b, 0, 1.85, 6.4, { r: [1.48, 0, 0] }).cyl(0.72, 0.72, 0.12, 0x9fdcff, 0, 1.9, 6.92, { r: [1.48, 0, 0], glow: [0x7fcfff, 1.2] });
  for (const z of [2.2, 3.4, 4.6]) k.cyl(0.88, 0.88, 0.34, 0xffb020, 0, 1.47 + z * 0.06, z, { r: [1.48, 0, 0] });
  k.ball(1.0, 0xf8fbff, 0, 2.4, -1.5).ball(0.8, 0xf8fbff, 0.9, 2.2, -1.2).ball(0.8, 0xf8fbff, -0.9, 2.2, -1.3);
}

// ---- the last resorts --------------------------------------------------------------------------------
/** Reno: an eight-wheeled crane truck that carries one enormous boxing glove on a spring. */
function gloveRig(k, low) {
  const yellow = 0xf2b41c, dark = 0x262a31, red = 0xc81e28;
  k.box(4.6, 1.4, 17, dark, 0, 2.3, -0.5).box(6.2, 0.5, 16.4, yellow, 0, 3.2, -0.6);
  k.wheels(2.8, 1.6, [-7.4, -4.1, 3.4, 6.7], 1.6, 1.3, yellow);
  k.slab([[4.2, 3.0], [8.4, 3.0], [8.7, 4.4], [7.8, 6.6], [4.2, 6.8]], 5.8, yellow, 0, 0, 0, { bevel: 0.3 }).slab([[8.62, 4.7], [7.95, 6.3], [7.75, 6.3], [8.4, 4.7]], 4.8, 0x24384a, 0, 0, 0.1, { bevel: 0.04 });
  for (const s of [-1, 1]) {
    k.box(0.1, 1.4, 2.0, 0x24384a, s * 2.9, 5.6, 6.0).beam(s * 2.2, 3.4, -7.4, s * 2.2, 10.2, -5.4, 0.8, yellow).beam(s * 2.2, 3.4, -2.2, s * 2.2, 10.2, -5.0, 0.8, yellow);
    k.cyl(0.4, 0.4, 5.0, 0xb8bec6, s * 1.4, 6.8, -4.5, { r: [0.35, 0, 0] });
    for (let i = 0; i < 4; i++) k.box(0.2, 0.7, 0.9, i % 2 ? 0x16181c : 0xffffff, s * 3.12, 3.2, -7.4 + i * 1.1);
    k.cyl(0.5, 0.6, 0.6, 0x6a3a00, s * 2.0, 7.1, 5.6, { glow: [0xffa020, 4.5, s < 0 ? RED : BLUE] });
    if (!low) k.beam(s * 3.0, 2.4, -8.6, s * 4.4, 0.3, -8.9, 0.5, dark).box(1.6, 0.3, 1.6, dark, s * 4.5, 0.2, -8.9).beam(s * 3.0, 2.4, 0.2, s * 4.4, 0.3, 0.2, 0.5, dark).box(1.6, 0.3, 1.6, dark, s * 4.5, 0.2, 0.2);
  }
  k.soft(6.0, 2.6, 4.4, red, 0, 10.6, -5.4, { bevel: 0.4 }).box(6.1, 0.5, 4.5, 0xffffff, 0, 10.6, -5.4).cyl(1.9, 1.9, 0.7, dark, 0, 10.6, -3.0, { r: FRONT });
  k.lamps(2.2, 3.9, 8.75, -9.0, 1.1).box(6.2, 1.0, 0.7, dark, 0, 2.6, 8.8);
  // a ring bell and a row of chasing bulbs: this is still Reno
  k.ball(0.95, 0xf2c040, 0, 12.0, -6.6, { cut: Math.PI / 2 }).cyl(0.95, 1.1, 0.2, 0xf2c040, 0, 12.0, -6.6);
  const n = low ? 6 : 14; for (let i = 0; i < n; i++) for (const s of [-1, 1]) k.ball(0.24, 0xffe9a0, s * 3.15, 3.75, -8.4 + i * (12 / (n - 1)), { seg: 6, glow: [i % 2 ? 0xff4fb0 : 0xffc040, 3.4, CHASE + (i / n) * 0.95] });
}
/** Scissor linkage one unit long along +Z: stretched to reach. */
function gloveArm(k) {
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) k.beam(0.45 * s, -1.3 * s, i / 5, 0.45 * s, 1.3 * s, (i + 1) / 5, 0.5, i % 2 ? 0xd8dce2 : 0xa8b0ba, { tz: 0.06 }).cyl(0.34, 0.34, 1.3, 0x3a3f48, 0, -1.3 * s, i / 5, { r: SIDE, seg: 8, s: [0.12, 1, 1] });
}
function glove(k, low) {
  const red = 0xd81e2c, hi = 0xee3a44, seg = low ? 14 : 28;
  k.ball(3.4, red, 0, 0.1, 5.0, { seg, s: [1.02, 0.98, 1.05] }).ball(3.0, red, 0, 0.5, 2.6, { seg, s: [1.0, 0.95, 1.1] }).ball(2.9, hi, 0, 1.2, 5.9, { seg, s: [1.04, 0.84, 0.95] });
  k.ball(1.45, red, 2.9, 0.7, 4.6, { seg, s: [1, 1, 2.0], r: [0.1, -0.25, 0] }).ball(1.35, hi, 2.5, 0.85, 6.8, { seg });
  k.cyl(2.7, 2.35, 2.2, 0xffffff, 0, 0.2, 0.4, { r: FRONT, seg }).torus(2.5, 0.35, red, 0, 0.2, -0.7).torus(2.7, 0.3, 0xf2c040, 0, 0.2, 1.4);
  if (!low) for (let i = 0; i < 4; i++) k.beam(-1.0, 2.75, 0.0 + i * 0.4, 1.0, 2.75, 0.3 + i * 0.4, 0.16, 0xc81e28);
}

/** San Francisco: a data centre that stood up. Racks for a chest, a cross face on a screen, fans for fists. */
function mainframeTorso(k, low) {
  k.cyl(3.0, 3.6, 1.4, JOINT, 0, 0.4, 0).soft(9.6, 1.6, 6.0, GUN, 0, 1.6, 0, { bevel: 0.4 });
  const colors = [CYAN, 0x30ffb0, CYAN, AMBER];
  for (const x of [-3.3, 0, 3.3]) {
    k.soft(3.1, 9.4, 5.6, x ? 0x232a34 : 0x2b333f, x, 6.9, 0, { bevel: 0.25 }).box(2.7, 8.8, 0.2, 0x0a0d12, x, 6.9, 2.8);
    const rows = low ? 6 : 11;
    for (let i = 0; i < rows; i++) {
      const y = 3.0 + i * (7.8 / (rows - 1));
      if (x === 0 && y > 6.4 && y < 11) continue;
      k.box(2.5, (7.8 / rows) * 0.72, 0.16, 0x39434f, x, y, 2.9);
      const n = low ? 2 : 5;
      for (let j = 0; j < n; j++) k.box(0.2, 0.2, 0.1, 0x061422, x - 0.95 + j * 0.36, y, 3.02, { glow: [colors[(i * 3 + j + (x > 0 ? 1 : 0)) % 4], 3.4, CHASE + ((i * 7 + j * 3) % 19) / 20] });
      if (!low) k.box(0.9, 0.1, 0.1, 0x6a7683, x + 0.75, y, 3.0);
    }
  }
  // the face
  k.soft(5.4, 4.4, 1.2, SHELL, 0, 8.9, 3.2, { bevel: 0.35 }).box(4.6, 3.6, 0.2, 0x04080e, 0, 8.9, 3.82);
  for (const s of [-1, 1]) {
    k.box(1.2, 0.95, 0.14, CYAN, s * 1.15, 9.35, 3.95, { glow: [CYAN, 6] }).box(1.8, 0.55, 0.2, 0x04080e, s * 1.1, 9.95, 3.98, { r: [0, 0, s * 0.4] });
    k.soft(1.5, 3.2, 4.6, SHELL, s * 5.7, 10.1, 0, { bevel: 0.45 }).cyl(1.5, 1.5, 1.6, GUN, s * 5.7, 9.4, 0, { r: SIDE });
    k.box(0.16, 0.3, 3.6, CYAN, s * 6.5, 10.5, 0, { glow: [CYAN, 3, PULSE] });
    // cable arms and fan fists
    for (const [o, c] of [[-0.5, 0x2a62d8], [0, AMBER], [0.5, 0x1b1f26]]) k.beam(s * 6.1, 9.0, o, s * 7.2, 5.4, o + 1.2, 0.5, c, { round: true }).beam(s * 7.2, 5.4, o + 1.2, s * 7.0, 3.6, o * 0.8 + 3.4, 0.5, c, { round: true });
    k.lathe([[1.0, -1.3], [2.0, -1.1], [2.2, 0], [2.0, 1.1], [1.75, 1.1], [1.7, -0.6]], SHELL, s * 7.0, 3.4, 4.3, { r: FRONT }).cyl(1.75, 1.75, 0.2, 0x06101a, s * 7.0, 3.4, 4.2, { r: FRONT }).cyl(0.5, 0.5, 0.6, GUN, s * 7.0, 3.4, 4.7, { r: FRONT });
    for (let i = 0; i < 6; i++) k.box(0.6, 1.3, 0.12, 0x8fa0b4, s * 7.0 + Math.sin(i * 1.047) * 1.0, 3.4 + Math.cos(i * 1.047) * 1.0, 4.6, { r: [0, 0.5, -i * 1.047] });
    k.torus(1.95, 0.14, CYAN, s * 7.0, 3.4, 5.4, { glow: [CYAN, 3.6, PULSE] });
    k.cyl(0.7, 0.8, 2.4, GUN, s * 3.2, 12.6, -1.6).cyl(0.55, 0.55, 0.12, CYAN, s * 3.2, 13.85, -1.6, { glow: [CYAN, 3, PULSE] });
  }
  for (let i = 0; i < 5; i++) k.box(0.42, 0.4, 0.14, CYAN, -1.2 + i * 0.6, 7.85 + (i % 2 ? 0.34 : 0), 3.95, { glow: [CYAN, 5] });
  k.soft(10.0, 1.0, 6.0, SHELL, 0, 11.9, 0, { bevel: 0.35 }).beam(0, 12.2, -1.5, 0, 16.4, -1.9, 0.24, JOINT, { round: true }).ball(0.55, 0x501010, 0, 16.5, -1.9, { seg: 10, glow: [0xff4020, 5, RED] });
  for (const y of [13.6, 14.7]) k.torus(1.1 - (y - 13.6) * 0.3, 0.12, SHELL, 0, y, -1.7, { r: FRONT });
}
function mainframeLeg(k, low) {
  k.ball(1.7, JOINT, 0, 0, 0, { seg: 16 }).soft(2.9, 3.6, 3.2, GUN, 0, -1.8, 0, { bevel: 0.4 }).box(0.3, 2.2, 0.2, CYAN, 0, -1.8, 1.65, { glow: [CYAN, 3, PULSE] });
  k.cyl(1.2, 1.2, 3.1, AMBER, 0, -3.9, 0, { r: SIDE }).soft(3.4, 3.0, 3.6, SHELL, 0, -5.6, 0.1, { bevel: 0.5 }).soft(4.0, 1.2, 5.6, GUN, 0, -7.4, 0.7, { bevel: 0.4 });
  for (const s of [-1, 0, 1]) k.soft(1.1, 0.9, 1.2, SHELL, s * 1.3, -7.5, 3.6, { bevel: 0.3 });
  if (!low) for (let i = 0; i < 3; i++) k.box(2.2, 0.16, 0.2, JOINT, 0, -5.0 - i * 0.45, 1.95);
}

/** Lake Tahoe: the biggest rubber duck on the lake, deputised, on a hover raft. */
function duck(k, low) {
  const y = 0xffc81c, hi = 0xffd84a, seg = low ? 18 : 36;
  k.ball(6.4, y, 0, 7.6, -0.6, { seg, s: [1, 0.76, 1.2] }).ball(4.4, y, 0, 8.4, -5.6, { seg, s: [0.95, 0.7, 1.0], r: [-0.5, 0, 0] }).slab([[-1, 0], [2.4, 0.4], [-2.6, 3.8]], 3.0, y, 0, 9.4, -8.2, { bevel: 0.5 });
  k.ball(4.15, hi, 0, 14.6, 3.4, { seg }).cyl(3.0, 4.0, 2.4, y, 0, 11.4, 2.8, { seg });
  k.ball(1, 0xff7a14, 0, 14.0, 7.4, { seg, s: [2.1, 0.55, 2.0] }).ball(1, 0xe8600c, 0, 13.35, 7.0, { seg, s: [1.7, 0.42, 1.6] });
  for (const s of [-1, 1]) {
    k.ball(0.95, 0xffffff, s * 1.85, 15.7, 6.6, { seg: 14 }).ball(0.6, 0x0a0a10, s * 1.98, 15.75, 7.25, { seg: 12 }).ball(0.18, 0xffffff, s * 2.05, 16.05, 7.75, { seg: 6, glow: [0xffffff, 1] }).beam(s * 1.0, 17.2, 7.0, s * 2.8, 16.7, 6.5, 0.4, 0x5a3208);
    k.ball(1, hi, s * 6.0, 8.6, -1.4, { seg, s: [0.9, 2.5, 4.2], r: [0.25, 0, 0] });
  }
  // campaign hat
  k.cyl(4.4, 4.4, 0.4, 0x6a4a28, 0, 17.6, 3.0, { seg, r: [0.08, 0, 0] }).cyl(1.7, 2.6, 2.4, 0x7a5630, 0, 18.9, 2.9, { seg, r: [0.08, 0, 0] }).cyl(2.62, 2.66, 0.5, 0x1f5a44, 0, 18.0, 3.0, { seg, r: [0.08, 0, 0] });
  // the raft: a striped inflatable ring with a siren at each corner
  for (let i = 0; i < 12; i++) k.torus(7.0, 1.6, i % 2 ? 0xf6f7f8 : 0xe0301e, 0, 1.8, -0.4, { r: [Math.PI / 2, 0, i * (Math.PI / 6)], arc: Math.PI / 6 + 0.01, s: [1, 1.12, 1] });
  k.cyl(6.4, 6.4, 1.0, 0x24508a, 0, 1.4, -0.4, { seg, s: [1, 1, 1.1] });
  for (const [x, z, m] of [[-6.8, 3.0, RED], [6.8, 3.0, BLUE], [-6.8, -4.0, BLUE], [6.8, -4.0, RED]]) k.cyl(0.6, 0.75, 0.9, 0x10205a, x, 3.6, z, { glow: [m === RED ? 0xff1c1c : 0x1c5cff, 5, m] });
}

/** Mount Rose: a groomer the size of a house with a catapult for snow boulders. */
function throwerArm(k, low) {
  for (const s of [-1, 1]) k.beam(s * 1.5, 0, 0, s * 1.2, 0, -9.0, 0.8, 0xffb020, { tz: 1.0 });
  for (let i = 0; i < 4; i++) k.box(3.0, 0.4, 0.5, 0x20242b, 0, 0, -1.5 - i * 2.0);
  k.cyl(0.8, 0.8, 5.4, 0x20242b, 0, 0, 0, { r: SIDE }).lathe([[0.01, 0], [2.6, 0.3], [3.6, 1.4], [3.9, 2.6], [3.5, 2.6], [2.4, 0.8], [0.01, 0.5]], 0xd8dee6, 0, 0.2, -10.4);
  k.ball(3.0, 0xf8fbff, 0, 3.0, -10.4, { seg: low ? 12 : 24 });
  if (!low) for (let i = 0; i < 6; i++) k.ball(0.9, 0xeaf3fc, Math.sin(i * 1.1) * 2.3, 3.0 + Math.cos(i * 2.3) * 1.6, -10.4 + Math.cos(i * 1.1) * 2.3, { seg: 10 });
}
function throwerFrame(k) {
  for (const s of [-1, 1]) k.beam(s * 2.6, 3.6, -5.4, s * 2.4, 10.2, -2.6, 0.8, 0xffb020).beam(s * 2.6, 3.6, -0.2, s * 2.4, 10.2, -2.6, 0.8, 0xffb020).cyl(0.9, 0.9, 0.9, 0x20242b, s * 2.5, 10.2, -2.6, { r: SIDE });
  k.cyl(0.7, 0.7, 4.8, 0x20242b, 0, 4.6, -4.6, { r: SIDE });
}

/** North Pole: a nutcracker as tall as a monster, key in its back. */
function nutcrackerTorso(k, low) {
  const red = 0xc8202c, gold = 0xf2c040, white = 0xfbfaf4, black = 0x16161c, skin = 0xf0b48c, blue = 0x24489a, seg = low ? 14 : 28;
  k.cyl(3.3, 3.0, 6.4, red, 0, 3.4, 0, { seg, s: [1, 1, 0.82] }).cyl(3.4, 3.5, 0.9, black, 0, 1.1, 0, { seg, s: [1, 1, 0.84] }).box(1.5, 1.2, 0.3, gold, 0, 1.1, 2.9);
  k.cyl(3.55, 3.7, 1.2, red, 0, 0.1, 0, { seg, s: [1, 1, 0.86] });
  for (let i = 0; i < 3; i++) for (const s of [-1, 1]) k.ball(0.36, gold, s * 1.1, 2.5 + i * 1.3, 2.5, { seg: 10 }).beam(s * 1.1, 2.5 + i * 1.3, 2.62, 0, 2.5 + i * 1.3, 2.75, 0.2, gold);
  for (const s of [-1, 1]) {
    k.cyl(1.5, 1.3, 0.6, gold, s * 3.9, 6.5, 0, { seg: 16 }).beam(s * 3.9, 6.3, 0, s * 4.4, 3.2, 0.3, 1.6, red, { round: true, t2: 1.9 }).cyl(0.95, 0.95, 0.7, gold, s * 4.45, 2.8, 0.35, { seg: 14 }).ball(1.0, white, s * 4.5, 2.0, 0.6, { seg: 14 });
    for (let i = 0; i < (low ? 5 : 9); i++) k.box(0.2, 0.8, 0.12, gold, s * 3.9 + Math.sin(i * 0.7) * 1.4, 6.0, Math.cos(i * 0.7) * 1.4);
  }
  // head above the jaw line, moustache, eyes, hat
  k.cyl(2.7, 2.7, 3.2, skin, 0, 9.8, 0, { seg }).box(4.2, 0.6, 0.3, white, 0, 8.45, 2.5);
  for (const s of [-1, 1]) {
    k.ball(0.75, 0xffffff, s * 1.05, 10.3, 2.35, { seg: 14 }).ball(0.42, blue, s * 1.05, 10.3, 2.95, { seg: 10 }).beam(s * 0.3, 11.1, 2.75, s * 1.9, 11.5, 2.3, 0.4, black).ball(0.6, 0xe87a6a, s * 1.85, 9.3, 2.05, { seg: 10 });
    k.ball(1, black, s * 1.0, 9.05, 2.8, { seg: 12, s: [1.2, 0.36, 0.4], r: [0, 0, s * -0.25] });
    k.box(0.9, 4.6, 0.8, white, s * 2.45, 9.0, -0.4);
  }
  k.ball(0.55, 0xe88a6a, 0, 9.7, 2.95, { seg: 10 }).cyl(2.9, 2.9, 0.7, gold, 0, 11.6, 0, { seg }).cyl(3.3, 2.75, 4.8, black, 0, 14.2, 0, { seg }).cyl(3.4, 3.4, 0.5, gold, 0, 16.6, 0, { seg });
  k.slab([[2.4, 11.6], [4.2, 11.4], [2.5, 12.0]], 3.4, black, 0, 0, 0, { bevel: 0.1 }).ball(0.9, gold, 0, 13.8, 3.0, { seg: 14, s: [1, 1.2, 0.4] }).cyl(0.7, 0.35, 3.0, 0xe02a34, 0, 18.0, 1.6, { seg: 12 }).ball(0.85, 0xffffff, 0, 19.4, 1.6, { seg: 12 });
  k.key(0, 4.4, -2.6, 2.6);
  // candy-cane sabre
  for (let i = 0; i < 7; i++) k.cyl(0.42, 0.42, 1.1, i % 2 ? white : red, 4.7, 2.2 + i * 1.08, 1.3, { seg: 12 });
}
function nutcrackerJaw(k) {
  k.box(2.6, 1.0, 0.4, 0x7a1420, 0, -0.5, 2.3).box(2.7, 0.55, 0.5, 0xfbfaf4, 0, 0.0, 2.5).soft(3.0, 1.0, 1.0, 0xf0b48c, 0, -0.9, 2.2).slab([[2.0, -1.2], [2.8, -1.2], [2.3, -3.6]], 2.8, 0xfbfaf4, 0, 0, 0, { bevel: 0.2 });
}
function nutcrackerLeg(k, low) {
  k.cyl(1.35, 1.2, 4.2, 0x24489a, 0, -2.0, 0, { seg: low ? 10 : 18 }).box(0.3, 4.0, 0.3, 0xf2c040, 1.25, -2.0, 0).cyl(1.5, 1.45, 2.8, 0x16161c, 0, -5.0, 0, { seg: low ? 10 : 18 }).cyl(1.6, 1.6, 0.4, 0xf2c040, 0, -3.8, 0, { seg: 16 }).soft(2.7, 1.2, 4.0, 0x16161c, 0, -6.8, 0.7, { bevel: 0.45 });
}

// ---- assembly ----------------------------------------------------------------------------------------
const mesh = (g) => { const m = new THREE.Mesh(g, vehicleMaterial()); m.castShadow = true; m.receiveShadow = true; return m; };

/** Origin at the middle of the vehicle so it can be carried and spun; `halfHeight` stands it on the ground. */
function rig(half, scale, build) {
  const group = new THREE.Group(), body = new THREE.Group();
  body.position.y = -half;
  group.add(body);
  group.scale.setScalar(scale);
  return { group, body, scale, halfHeight: half * scale, turret: null, ...build(body) };
}
const simple = (name, half, scale, fill) => (low) => rig(half, scale, (b) => { b.add(mesh(geo(name, low, fill))); return {}; });
const withTurret = (name, half, scale, fill, gun, at) => (low) => rig(half, scale, (b) => {
  const turret = mesh(geo(`${name}-gun`, low, gun));
  turret.position.set(...at);
  b.add(mesh(geo(name, low, fill)), turret);
  return { turret };
});
/** Two legs that stride with the distance walked. */
function legs(b, name, low, fill, x, y) {
  return [-1, 1].map((s) => { const l = mesh(geo(name, low, fill)); l.position.set(s * x, y, 0); b.add(l); return l; });
}
function stride(m, phase, swing, lift, hipY) {
  for (let i = 0; i < 2; i++) {
    const a = phase + i * Math.PI;
    m.legs[i].rotation.x = Math.sin(a) * swing;
    m.legs[i].position.y = hipY + Math.max(0, Math.cos(a)) * lift;
  }
}

const BUILD = {
  police: simple('police', 2, 1.28, (k, low) => patrolCar(k, low, CAR.police)),
  toycar: simple('toycar', 2, 1.28, (k, low) => patrolCar(k, low, CAR.toy)),
  cart: simple('cart', 2.6, 1.35, casinoCart),
  buggy: simple('buggy', 2.6, 1.25, beachBuggy),
  sled: simple('sled', 1.9, 1.4, skiSled),
  boat: simple('boat', 1.5, 1.35, patrolBoat),
  robodog: (low) => rig(2.8, 1.15, (b) => {
    b.add(mesh(geo('robodog', low, roboDogBody)));
    const pairs = [1, -1].map((f) => { const l = mesh(geo(`robodog-legs${f}`, low, (k, lo) => roboDogLegs(k, lo, f))); l.matrixAutoUpdate = false; b.add(l); return l; });
    return {
      // each diagonal pair is sheared about the hips: both feet swing, both hips stay put
      walk(phase) {
        for (let i = 0; i < 2; i++) {
          const a = phase + i * Math.PI, e = pairs[i].matrix.elements, k = -Math.sin(a) * 0.42;
          e[9] = 0; e[6] = k; e[14] = -k * 3.4; e[13] = Math.max(0, Math.cos(a)) * 0.45;
          pairs[i].matrixWorldNeedsUpdate = true;
        }
        b.position.y = -2.8 + Math.abs(Math.sin(phase)) * 0.16;
      },
      pace: 0.62,
    };
  }),
  barricade: simple('barricade', 2.4, 1.15, BARRIERS.barricade),
  lasergate: simple('lasergate', 2.7, 1.15, BARRIERS.lasergate),
  snowfence: simple('snowfence', 2.6, 1.15, BARRIERS.snowfence),
  candy: simple('candy', 2.7, 1.15, BARRIERS.candy),
  armoured: withTurret('armoured', 3, 1.12, (k, low) => armouredTruck(k, low, TRUCK.armoured), (k, low) => truckGun(k, low, TRUCK.armoured), [0, 6, -2]),
  laketruck: withTurret('laketruck', 3, 1.12, (k, low) => armouredTruck(k, low, TRUCK.lake), (k, low) => truckGun(k, low, TRUCK.lake), [0, 6, -2]),
  snowgun: withTurret('snowgun', 3, 1.12, (k, low) => armouredTruck(k, low, TRUCK.snowgun), (k, low) => truckGun(k, low, TRUCK.snowgun), [0, 6, -2]),
  toytruck: withTurret('toytruck', 3, 1.12, (k, low) => armouredTruck(k, low, TRUCK.toy), (k, low) => truckGun(k, low, TRUCK.toy), [0, 6, -2]),
  guardbot: withTurret('guardbot', 4.6, 1.12, guardBotBase, guardBotHead, [0, 7.4, 0]),
  swat: simple('swat', 3.5, 1.12, (k, low) => swatVan(k, low, VAN.swat)),
  toyvan: simple('toyvan', 3.5, 1.12, (k, low) => swatVan(k, low, VAN.toy)),
  plow: simple('plow', 3.4, 1.12, plow),
  courier: simple('courier', 2.8, 1.3, courier),
  tank: (low, quality) => ({ ...makeTank(quality), scale: 1.12 }),
  laketank: (low, quality) => ({ ...makeTank(quality, 'lake'), scale: 1.12 }),
  toytank: (low, quality) => ({ ...makeTank(quality, 'toy'), scale: 1.12 }),
  snowcat: withTurret('snowcat', 3.6, 1.1, (k, low) => snowcatBody(k, low, false), snowcatGun, [0, 4.0, -3.2]),
  walker: (low) => rig(5.4, 1.1, (b) => {
    const turret = mesh(geo('walker', low, walkerTorso));
    turret.position.y = 6.6;
    b.add(turret);
    const m = { turret, legs: legs(b, 'walker-leg', low, walkerLeg, 2.0, 6.7), pace: 0.3 };
    m.walk = (phase) => { stride(m, phase, 0.42, 0.7, 6.7); turret.position.y = 6.6 + Math.abs(Math.sin(phase)) * 0.35; turret.rotation.z = Math.sin(phase) * 0.03; };
    return m;
  }),
  heli: (low, quality) => ({ ...makeHelicopter(quality), scale: 1 }),
  lakeheli: (low, quality) => ({ ...makeHelicopter(quality, 'lake'), scale: 1 }),
  skiheli: (low, quality) => ({ ...makeHelicopter(quality, 'ski'), scale: 1 }),
  toyheli: (low, quality) => ({ ...makeHelicopter(quality, 'toy'), scale: 1 }),
  drones: (low) => {
    const group = new THREE.Group(), swarm = new THREE.InstancedMesh(geo('drone', low, droneGeometry), vehicleMaterial(), DRONES);
    swarm.castShadow = true;
    swarm.frustumCulled = false;
    swarm.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(swarm);
    return { group, swarm, scale: 1, halfHeight: 2, turret: null };
  },
  glove: (low) => rig(6.5, 1.12, (b) => {
    const arm = mesh(geo('glove-arm', low, gloveArm)), fist = mesh(geo('glove-fist', low, glove));
    arm.position.set(0, 10.6, -2.8);
    b.add(mesh(geo('glove', low, gloveRig)), arm, fist);
    const m = { reach(d) { arm.scale.z = Math.max(0.4, d); fist.position.set(0, 10.4, -2.8 + d); } };
    m.reach(2);
    return m;
  }),
  mainframe: (low) => rig(11, 1.1, (b) => {
    const turret = mesh(geo('mainframe', low, mainframeTorso));
    turret.position.y = 8.4;
    b.add(turret);
    const m = { turret, legs: legs(b, 'mainframe-leg', low, mainframeLeg, 2.7, 8.0), pace: 0.2 };
    m.walk = (phase) => { stride(m, phase, 0.3, 1.0, 8.0); turret.position.y = 8.4 + Math.abs(Math.sin(phase)) * 0.45; turret.rotation.z = Math.sin(phase) * 0.05; };
    return m;
  }),
  duck: simple('duck', 9, 1.1, duck),
  thrower: (low) => rig(6, 1.45, (b) => {
    const arm = mesh(geo('thrower-arm', low, throwerArm));
    arm.position.set(0, 10.2, -2.6);
    b.add(mesh(geo('thrower', low, (k, lo) => { snowcatBody(k, lo, true); throwerFrame(k); })), arm);
    const m = { fling(a) { arm.rotation.x = a; } };
    m.fling(0.35);
    return m;
  }),
  nutcracker: (low) => rig(12, 1.05, (b) => {
    const turret = mesh(geo('nutcracker', low, nutcrackerTorso)), jaw = mesh(geo('nutcracker-jaw', low, nutcrackerJaw));
    turret.position.y = 7.2;
    jaw.position.y = 8.2;
    turret.add(jaw);
    b.add(turret);
    const m = { turret, jaw, legs: legs(b, 'nutcracker-leg', low, nutcrackerLeg, 1.75, 7.2), pace: 0.2 };
    m.walk = (phase) => { stride(m, phase, 0.34, 0.5, 7.2); turret.rotation.z = Math.sin(phase) * 0.06; };
    return m;
  }),
};

export const DRONES = 6;
export const SKINS = Object.keys(BUILD);

export function makeVehicle(skin, quality) {
  const m = BUILD[skin](quality === 'low', quality);
  m.skin = skin;
  m.walk?.(0);
  return m;
}

// ---- the crew: they always get out, usually backwards ------------------------------------------------
export function crewGeometry() {
  return once('crew', () => {
    const k = new Kit(false), blue = 0x2a4a8a, skin = 0xf0b890;
    k.cyl(0.55, 0.62, 1.5, blue, 0, 1.9, 0).ball(0.55, skin, 0, 3.1, 0, { seg: 12 }).ball(0.66, 0xf2b81c, 0, 3.25, 0, { seg: 12, cut: Math.PI / 2 }).cyl(0.72, 0.72, 0.12, 0xf2b81c, 0, 3.25, 0);
    for (const s of [-1, 1]) {
      k.beam(s * 0.5, 2.5, 0, s * 1.25, 3.7, 0.1, 0.32, blue, { round: true }).ball(0.24, 0xffffff, s * 1.3, 3.85, 0.1, { seg: 8 });
      k.beam(s * 0.28, 1.3, 0, s * 0.55, 0.25, s * 0.35, 0.36, 0x1c2430, { round: true }).soft(0.4, 0.3, 0.7, 0x101216, s * 0.55, 0.15, s * 0.35 + 0.12);
      k.ball(0.16, 0xffffff, s * 0.2, 3.15, 0.46, { seg: 8 }).ball(0.08, 0x000000, s * 0.2, 3.15, 0.6, { seg: 6 });
    }
    k.ball(0.17, 0x5a1414, 0, 2.85, 0.5, { seg: 8 });
    return k.build();
  });
}
export function chuteGeometry() {
  return once('crew-chute', () => {
    const k = new Kit(false);
    for (let i = 0; i < 8; i++) k.put(new THREE.SphereGeometry(2.4, 3, 6, (i / 8) * Math.PI * 2, Math.PI / 4, 0, Math.PI * 0.46), i % 2 ? 0xffffff : 0xff5a2a, 0, 5.6, 0);
    for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.beam(x * 0.3, 2.6, 0, x * 1.6, 5.9, z * 1.6, 0.05, 0xe8e8e8);
    return k.build();
  });
}

/** Bulbs racing round the crown of a slot machine that has just been smashed (jackpot.js). */
export function chaseLights() {
  return once('slot-bulbs', () => {
    const k = new Kit(true), N = 22;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      k.ball(0.2, 0xffe9a0, Math.cos(a) * 2.55, 3.8 + Math.sin(a) * 1.05, 1.1, { seg: 8, glow: [i % 2 ? 0xffb030 : 0x30c8ff, 2, CHASE + 0.95 * (i / N)] });
    }
    return k.build();
  });
}

/** One of each kind of shader that vehicles use, for the warm-up behind the loading screen. */
export function vehicleSpares(quality) {
  const crew = new THREE.InstancedMesh(crewGeometry(), vehicleMaterial(), 1);
  crew.castShadow = true;
  return [makeVehicle('police', quality).group, crew];
}
