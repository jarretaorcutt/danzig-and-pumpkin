// Every breakable or fadeable thing is a "part". One tiny float texture holds, per part:
//   R = see-through fade (dithered), G = how far it has sunk, B = hidden, A = damage flicker.
// Any material can be patched to obey it, so hundreds of decorations stay in a handful of draw calls.
import * as THREE from 'three';
import { Geo, rng } from './util.js';

export const DITHER_GLSL = /* glsl */`
float wDither() {
  return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
}`;

export class Parts {
  constructor(size = 1024) {
    this.size = size;
    this.data = new Float32Array(size * 4);
    this.texture = new THREE.DataTexture(this.data, size, 1, THREE.RGBAFormat, THREE.FloatType);
    this.texture.minFilter = this.texture.magFilter = THREE.NearestFilter;
    this.texture.needsUpdate = true;
    this.uniform = { value: this.texture };
    this.count = 1; // part 0 is "always visible"
    this.dirty = false;
  }

  add() {
    if (this.count >= this.size) return 0;
    return this.count++;
  }

  set(id, channel, value) {
    if (!id) return;
    const i = id * 4 + channel;
    if (this.data[i] !== value) {
      this.data[i] = value;
      this.dirty = true;
    }
  }

  get(id, channel) { return this.data[id * 4 + channel]; }

  flush() {
    if (this.dirty) {
      this.texture.needsUpdate = true;
      this.dirty = false;
    }
  }

  dispose() { this.texture.dispose(); }
}

/**
 * Patch a built-in material so it obeys the part texture. Geometry (or instances) need `aPart`.
 * With `anim`, they also need `aAnim` = (mode, phase, speed) for chasing bulbs and neon.
 */
export function patchParts(material, U, { anim = false, glow = false } = {}) {
  material.onBeforeCompile = (sh) => {
    sh.uniforms.uParts = U.uParts;
    sh.uniforms.uTime = U.uTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', /* glsl */`#include <common>
        attribute float aPart;
        uniform sampler2D uParts;
        uniform float uTime;
        varying vec4 vPart;
        ${glow ? 'attribute vec3 aGlow; varying vec3 vGlow;' : ''}
        ${anim ? 'attribute vec3 aAnim; varying float vGain;' : ''}`)
      .replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
        ${glow ? 'vGlow = aGlow;' : ''}
        vPart = texelFetch(uParts, ivec2(int(aPart + 0.5), 0), 0);
        #ifdef USE_INSTANCING
          transformed.y -= vPart.g / max(0.001, length(instanceMatrix[1].xyz));
        #else
          transformed.y -= vPart.g;
        #endif
        ${anim ? /* glsl */`
        {
          float m = aAnim.x, ph = aAnim.y, sp = aAnim.z, k = 1.0;
          if (m > 4.5) k = 0.7 + 0.3 * sin(uTime * sp * 9.0 + ph * 40.0);
          else if (m > 3.5) { float h = fract(sin(floor(uTime * 14.0) * 12.9898 + ph * 78.233) * 43758.5453); k = h < 0.05 ? 0.18 : 1.0; }
          else if (m > 2.5) k = 0.68 + 0.32 * sin((uTime * sp + ph) * 6.2831);
          else if (m > 1.5) k = fract(uTime * sp + ph) < 0.5 ? 1.0 : 0.12;
          else if (m > 0.5) k = fract(ph - uTime * sp) < 0.42 ? 1.0 : 0.16;
          if (vPart.a > 0.0) {
            float f = fract(sin(floor(uTime * 18.0) * 91.7 + ph * 17.3) * 9631.7);
            if (f < vPart.a) k *= 0.08;
          }
          vGain = k;
        }` : ''}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', /* glsl */`#include <common>
        varying vec4 vPart;
        ${glow ? 'varying vec3 vGlow;' : ''}
        ${anim ? 'varying float vGain;' : ''}
        ${DITHER_GLSL}`)
      .replace('#include <clipping_planes_fragment>', /* glsl */`#include <clipping_planes_fragment>
        if (vPart.b > 0.5) discard;
        if (vPart.r > 0.001 && wDither() < vPart.r) discard;`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
        ${anim ? 'diffuseColor.rgb *= vGain;' : ''}`)
      .replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
        ${glow ? 'totalEmissiveRadiance += vGlow;' : ''}`);
  };
  material.customProgramCacheKey = () => `world-parts-${anim ? 'anim' : 'plain'}${glow ? '-glow' : ''}`;
  return material;
}

// ---------------------------------------------------------------------------- the detail kit
//
// Cornices, balconies, fire escapes, awnings, shop fronts, rooftop plant, candy canes, boughs, snow...
// Each piece is one instanced trim kind (one draw call per city, only if used), belongs to the block behind
// it and falls with that block. Pieces stand with x along the wall, y up and z out of the wall.
// Low quality skips all of them; `crown` falls back to the plain parapet box.

const FACE = {
  '+x': { bit: 1, nx: 1, nz: 0, yaw: Math.PI / 2 }, '-x': { bit: 2, nx: -1, nz: 0, yaw: -Math.PI / 2 },
  '+z': { bit: 16, nx: 0, nz: 1, yaw: 0 }, '-z': { bit: 32, nx: 0, nz: -1, yaw: Math.PI },
};
export const SIDES = ['+z', '-z', '+x', '-x'];
const WINDOW = { 0: 3.6, 1: 2.6, 2: 3.1, 3: 3.2, 4: 2.75, 5: 4 }; // window spacing of each facade style

/** A profile [[z, y], ...] pushed along x from -0.5 to 0.5. */
function moulding(points) {
  const sh = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
  return new THREE.ExtrudeGeometry(sh, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5).rotateY(-Math.PI / 2);
}

/** Loose quads: list of [colour, a, b, c, d] corners, counter-clockwise from the front. */
function quads(list) {
  const out = new Map();
  for (const [color, a, b, c, d] of list) {
    if (!out.has(color)) out.set(color, []);
    out.get(color).push(...a, ...b, ...c, ...a, ...c, ...d);
  }
  return [...out].map(([color, pos]) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    return [color, g];
  });
}

const PIECES = {
  // roof edge with dentils, overhang and parapet; y = 0 is the roof line
  cornice: () => {
    const g = new Geo(true);
    g.add(moulding([[-0.6, -0.9], [0.3, -0.9], [0.36, -0.42], [0.95, -0.2], [1.05, 0.16], [0.1, 0.3], [0.1, 1.05], [0.25, 1.1], [0.25, 1.32], [-0.6, 1.32], [-0.6, 0]]), 0xffffff);
    for (let i = 0; i < 7; i++) g.box(0.06, 0.34, 0.5, 0xc8c8c8, { x: (i + 0.5) / 7 - 0.5, y: -0.42, z: 0.5 });
    return g.build();
  },
  // slab, railing and a lit french window, 3 m wide
  balcony: (k) => {
    const g = new Geo(true);
    g.box(3.1, 0.26, 1.5, 0xffffff, { y: 0.1, z: 0.75 });
    g.box(2.5, 0.3, 0.9, 0xb0b0b0, { y: -0.15, z: 0.45 });
    g.box(3.1, 0.13, 0.13, 0x9a9a9a, { y: 1.32, z: 1.42 });
    for (const x of [-1.49, 1.49]) g.box(0.13, 0.13, 1.4, 0x9a9a9a, { x, y: 1.32, z: 0.72 });
    for (let i = 0; i <= 8; i++) g.box(0.07, 1.1, 0.07, 0x8a8a8a, { x: -1.49 + i * 0.3725, y: 0.75, z: 1.42 });
    for (const x of [-1.49, 1.49]) for (const z of [0.3, 0.85]) g.box(0.07, 1.1, 0.07, 0x8a8a8a, { x, y: 0.75, z });
    g.box(1.9, 2.9, 0.1, 0x4a4440, { y: 1.65, z: 0.06 });
    for (const x of [-0.45, 0.45]) g.box(0.76, 2.55, 0.06, 0x2a2018, { x, y: 1.6, z: 0.1, glow: 0xffb468, k });
    return g.build();
  },
  // one storey (4.5 m) of iron fire escape
  escape: () => {
    const g = new Geo(true), iron = 0xffffff, dim = 0xb8b8b8;
    g.box(5.6, 0.14, 1.6, dim, { y: 0, z: 0.85 });
    for (const y of [0.55, 1.1]) {
      g.box(5.6, 0.09, 0.09, iron, { y, z: 1.6 });
      for (const x of [-2.76, 2.76]) g.box(0.09, 0.09, 1.5, iron, { x, y, z: 0.85 });
    }
    for (let i = 0; i <= 7; i++) g.box(0.07, 1.1, 0.07, iron, { x: -2.76 + i * 0.7886, y: 0.55, z: 1.6 });
    for (const x of [-2.3, 2.3]) g.beam(x, -1, 0.05, x, 0, 1.4, 0.12, dim);
    for (const z of [0.35, 1.05]) g.beam(-1.9, 0.05, z, 1.9, 4.5, z, 0.12, iron);
    for (let i = 0; i < 9; i++) g.box(0.42, 0.06, 0.7, dim, { x: -1.9 + (i + 0.5) * 0.4222, y: 0.05 + (i + 0.5) * 0.494, z: 0.7 });
    return g.build();
  },
  // striped canvas awning, 1 unit wide
  awning: () => {
    const g = new Geo(true), n = 8, list = [];
    for (let i = 0; i < n; i++) {
      const a = i / n - 0.5, b = (i + 1) / n - 0.5, m = (a + b) / 2, c = i % 2 ? 1 : 0;
      const t0 = [a, 1.25, 0], t1 = [b, 1.25, 0], f0 = [a, 0.2, 1.9], f1 = [b, 0.2, 1.9], v0 = [a, -0.15, 1.9], v1 = [b, -0.15, 1.9], vm = [m, -0.4, 1.9];
      list.push([c, f0, f1, t1, t0], [c + 2, t0, t1, f1, f0], [c, v0, v1, f1, f0], [c, v0, vm, vm, v1], [c + 2, f0, f1, v1, v0]);
    }
    for (const x of [-0.5, 0.5]) list.push([0, [x, 1.25, 0], [x, 0.2, 0], [x, 0.2, 1.9], [x, 1.25, 0]], [0, [x, 0.2, 1.9], [x, 0.2, 0], [x, 1.25, 0], [x, 0.2, 1.9]]);
    for (const [c, q] of quads(list)) g.add(q, c < 2 ? 0xffffff : 0x707070, c === 1 ? { glow: 0xfff4e4, k: 0.34 } : {});
    return g.build();
  },
  // street-level shop: piers, stall riser, big lit panes with goods in them, door and fascia. 6 m wide, 4.4 m high
  shop: (k) => {
    const g = new Geo(true);
    for (const x of [-2.85, 2.85]) { g.box(0.42, 4.2, 0.6, 0xffffff, { x, y: 2.1, z: 0.2 }); g.box(0.56, 0.4, 0.75, 0xd8d8d8, { x, y: 0.2, z: 0.2 }); }
    g.box(6.05, 0.95, 0.75, 0xffffff, { y: 3.95, z: 0.2 });
    g.box(6.1, 0.16, 1.05, 0xe0e0e0, { y: 4.48, z: 0.3 });
    g.box(5.3, 0.4, 0.12, 0x181014, { y: 3.95, z: 0.56, glow: 0xffd8a0, k: k * 0.9 });
    for (const x of [-1.75, 1.75]) {
      g.box(1.8, 0.62, 0.34, 0x9a9a9a, { x, y: 0.31, z: 0.12 });
      g.box(1.8, 1.3, 0.1, 0x20160e, { x, y: 2.7, z: 0.06, glow: 0xffbc70, k });
      g.box(1.8, 1.45, 0.1, 0x20160e, { x, y: 1.34, z: 0.06, glow: 0xff9c4c, k: k * 0.7 });
      g.box(0.07, 2.8, 0.14, 0x40383a, { x, y: 2, z: 0.12 });
      for (const [o, h, c] of [[-0.55, 0.7, 0x5a2030], [0.5, 1.0, 0x20405a]]) g.box(0.5, h, 0.14, c, { x: x + o, y: 0.62 + h / 2, z: 0.14 });
    }
    g.box(1.24, 3.1, 0.12, 0x2c2226, { y: 1.55, z: 0.02 });
    g.box(0.86, 2.3, 0.1, 0x20160e, { y: 1.75, z: 0.06, glow: 0xffc880, k: k * 0.85 });
    g.box(0.08, 0.5, 0.1, 0xd8b060, { x: 0.3, y: 1.5, z: 0.15 });
    return g.build();
  },
  // stair head, skylight, pipes and vents: fits one 6 m roof block, y = 0 is the roof
  stairhead: (k) => {
    const g = new Geo(true);
    g.box(2.8, 3, 2.6, 0xffffff, { x: -1, y: 1.5, z: -0.8 });
    g.box(3.2, 0.24, 3.0, 0xb0b0b0, { x: -1, y: 3.1, z: -0.8 });
    g.box(1.0, 2.1, 0.08, 0x3a2c26, { x: -1, y: 1.05, z: 0.53 });
    g.box(0.5, 0.3, 0.1, 0x20160e, { x: -1, y: 2.5, z: 0.54, glow: 0xffc070, k: k * 2.2 });
    g.box(1.7, 0.4, 2.2, 0x707078, { x: 1.6, y: 0.2, z: 1.1 });
    g.box(1.4, 0.3, 1.9, 0x1c2830, { x: 1.6, y: 0.5, z: 1.1, rz: 0.12, glow: 0xffc890, k: k * 0.5 });
    for (const [x, z, h] of [[1.2, -1.7, 1.7], [2.1, -1.3, 1.2], [-2.2, 1.9, 1.0]]) {
      g.cyl(0.24, 0.24, h, 7, 0x9a9ca4, { x, y: h / 2, z });
      g.cyl(0.46, 0.4, 0.26, 7, 0x7c7e86, { x, y: h, z });
    }
    g.box(0.22, 0.22, 4.6, 0x8a6a50, { x: 2.75, y: 0.3, z: 0 });
    return g.build();
  },
  // cooling towers with ducts, y = 0 is the roof
  plant: () => {
    const g = new Geo(true);
    for (const z of [-1.45, 1.45]) {
      g.box(3.2, 1.9, 2.3, 0xffffff, { x: -0.9, y: 1.25, z });
      for (let i = 0; i < 4; i++) g.box(3.28, 0.12, 2.36, 0x7a7e86, { x: -0.9, y: 0.65 + i * 0.4, z });
      g.cyl(0.95, 1.05, 0.6, 12, 0xb8bcc4, { x: -0.9, y: 2.45, z });
      g.cyl(0.8, 0.8, 0.62, 10, 0x15171c, { x: -0.9, y: 2.46, z });
    }
    for (const x of [-2.2, 0.4]) for (const z of [-2.2, 2.2]) g.box(0.2, 0.4, 0.2, 0x40434a, { x, y: 0.2, z });
    g.box(0.9, 0.9, 5.2, 0xa8acb4, { x: 1.9, y: 0.95, z: 0 });
    for (const z of [-1.6, 0, 1.6]) g.box(1.0, 1.0, 0.12, 0x84888f, { x: 1.9, y: 0.95, z });
    g.box(1.6, 0.6, 0.7, 0xa8acb4, { x: 1.0, y: 0.95, z: -1.45 });
    g.box(1.6, 0.6, 0.7, 0xa8acb4, { x: 1.0, y: 0.95, z: 1.45 });
    return g.build();
  },
  // lattice mast 1 unit tall in y (scale it), feet 2.4 m apart
  mast: () => {
    const g = new Geo(true), legs = [[-1, -1], [1, -1], [1, 1], [-1, 1]], n = 6;
    const w = (t) => 1.2 * (1 - 0.86 * t);
    legs.forEach(([a, b], i) => {
      const [c, d] = legs[(i + 1) % 4];
      g.beam(a * w(0), 0, b * w(0), a * w(0.86), 0.86, b * w(0.86), 0.17, 0xffffff);
      for (let j = 0; j < n; j++) {
        const t = (j / n) * 0.86, u = ((j + 1) / n) * 0.86;
        if ((i + j) % 2) g.beam(a * w(t), t, b * w(t), c * w(u), u, d * w(u), 0.1, 0xd0d0d0);
        else g.beam(c * w(t), t, d * w(t), a * w(u), u, b * w(u), 0.1, 0xd0d0d0);
      }
    });
    g.box(0.12, 0.16, 0.12, 0xffffff, { y: 0.93 });
    for (const [y, a] of [[0.5, 0.4], [0.68, 2.6]]) g.cyl(0.8, 0.8, 0.022, 10, 0xe8e8ec, { x: Math.sin(a) * 0.8, y, z: Math.cos(a) * 0.8 });
    return g.build();
  },
  // a stretch of candy cane, 1 wide and 1 tall: rounded just enough to wrap a square block, stripes carry on into the next piece
  cane: () => {
    const g = new Geo(true), n = 28, rows = 4, red = [], white = [];
    const P = (i, j) => {
      const a = (i / n) * Math.PI * 2 + (j / rows) * (Math.PI / 2), x = Math.sin(a), z = Math.cos(a), r = 0.5 / (x ** 4 + z ** 4) ** 0.25;
      return [x * r, j / rows - 0.5, z * r];
    };
    for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) {
      const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1);
      (i % 7 < 3 ? red : white).push(a, b, c, a, c, d);
    }
    for (const [list, col, glow, k] of [[red, 0xd01528, 0x60040c, 0.5], [white, 0xf6f8ff, 0x505868, 0.35]]) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(list.flat(), 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(list.flatMap(([x, , z]) => { const l = Math.hypot(x ** 3, z ** 3); return [x ** 3 / l, 0, z ** 3 / l]; }), 3));
      g.add(geo, col, { glow, k });
    }
    return g.build();
  },
  // a drooping fir branch with twigs and a dusting of snow, 1 unit across, pointing along +z
  bough: () => {
    const g = new Geo(true), r = rng(77), list = [];
    for (let i = 0; i < 9; i++) {
      const s = i % 2 ? 1 : -1, t = 0.06 + (i / 9) * 0.86, x0 = 0, y0 = -t * t * 0.34, z0 = t;
      const len = (0.62 - t * 0.46) * (0.85 + r() * 0.3), x1 = s * len * 0.86, z1 = z0 + len * 0.5, y1 = y0 - 0.12 - r() * 0.1, w = 0.13;
      const c = i % 3 === 0 ? 2 : i % 2;
      const a = [x0, y0 + 0.05, z0 - w], b = [x0, y0 + 0.05, z0 + w * 1.5], e = [x1, y1, z1];
      if (s > 0) list.push([c, a, b, e, e], [c + 3, e, b, a, a]); else list.push([c, b, a, e, e], [c + 3, e, a, b, b]);
    }
    list.push([1, [-0.11, 0.05, 0], [0.11, 0.05, 0], [0, -0.42, 1.12], [0, -0.42, 1.12]], [4, [0, -0.42, 1.12], [0.11, 0.05, 0], [-0.11, 0.05, 0], [-0.11, 0.05, 0]]);
    const cols = [0xc8c8c8, 0xffffff, 0xffffff, 0x707070, 0x808080, 0x909090];
    for (const [c, q] of quads(list)) g.add(q, cols[c], c === 2 ? { glow: 0xa8c0e8, k: 0.42 } : {});
    return g.build();
  },
  // a soft heap of snow that runs out flat at the edge, diameter 1, height 1
  drift: () => {
    const g = new Geo(true), n = 16, rings = 5, r = rng(5), pos = [], idx = [];
    const bump = Array.from({ length: n }, () => 0.84 + r() * 0.3);
    for (let j = 0; j <= rings; j++) for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2, d = (j / rings) * 0.5 * bump[i % n], h = (1 - (j / rings) ** 2) ** 1.6;
      pos.push(Math.sin(a) * d + 0.05 * h, h, Math.cos(a) * d);
    }
    for (let j = 0; j < rings; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + n + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    g.add(geo, 0xffffff, { glow: 0x7c90c0, k: 0.28 });
    return g.build();
  },
  // icing or icicles hanging from an eave, 1 unit wide, y = 0 is the eave
  icing: () => {
    const g = new Geo(true);
    g.box(1, 0.5, 0.7, 0xffffff, { y: 0.1, glow: 0x8ca0c8, k: 0.25 });
    [0.9, 1.7, 0.7, 1.35, 1.0, 1.9, 0.8].forEach((h, i) => g.add(new THREE.ConeGeometry(0.075, h, 5, 1, true), 0xffffff, { x: (i + 0.5) / 7 - 0.5, y: -0.1 - h / 2, rz: Math.PI, sz: 5, glow: 0x8ca0c8, k: 0.35 }));
    return g.build();
  },
};
const CASTS = new Set(['cornice', 'balcony', 'escape', 'plant', 'stairhead', 'cane', 'bough']);

/** Place one kit piece (see PIECES); o as in StructureSystem.trim. Nothing happens on low quality. */
export function piece(C, name, o) {
  if (C.low) return null;
  const key = `kit-${name}`;
  if (!C.sys.trimTypes.has(key)) {
    if (!C.kitMaterial) {
      C.kitMaterial = patchParts(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.06 }), C.U, { glow: true });
      C.disposables.push(C.kitMaterial);
    }
    C.sys.trimType(key, PIECES[name](C.id === 'sanfrancisco' ? 0.55 : 0.95), C.kitMaterial, { castShadow: CASTS.has(name), receiveShadow: true });
  }
  return C.sys.trim(key, o);
}

/** Visit every block of g with an open side towards `face`: fn(block, wall) where wall gives its centre, width and direction. */
export function eachWall(g, faces, j0, j1, fn) {
  for (const face of faces) {
    const f = FACE[face];
    for (let j = j0; j <= Math.min(j1, g.levels - 1); j++) for (let i = 0; i < g.nx; i++) for (let k = 0; k < g.nz; k++) {
      const c = g.at(i, j, k);
      if (!c || !(c.faces & f.bit)) continue;
      fn(c, { ...f, face, i: f.nz ? i : k, n: f.nz ? g.nx : g.nz, j, x: c.x + f.nx * c.hx, z: c.z + f.nz * c.hz, w: f.nz ? c.hx * 2 : c.hz * 2, bottom: c.y - c.hy, top: c.y + c.hy });
    }
  }
}

/** One wall's worth of cornice (a plain lip on low quality), reaching round the outside corners. */
function moulded(C, c, w, color, size, h) {
  if (C.low) {
    C.sys.trim('box', { x: w.x, y: w.top + h / 2, z: w.z, sx: w.nz ? w.w : 0.6, sy: h, sz: w.nz ? 0.6 : w.w, color, cell: c });
    return;
  }
  const along = w.nz ? [1, 2] : [16, 32], e0 = c.faces & along[0] ? size * 1.05 : 0, e1 = c.faces & along[1] ? size * 1.05 : 0, off = (e0 - e1) / 2;
  piece(C, 'cornice', { x: w.x + (w.nz ? off : 0), y: w.top, z: w.z + (w.nx ? off : 0), yaw: w.yaw, sx: w.w + e0 + e1, sy: size, sz: size, color, cell: c });
}

/** Crown every roof edge, also those of setbacks. */
export function crown(C, g, color, { size = 1, faces = SIDES, h = 0.9 } = {}) {
  eachWall(g, faces, 0, g.levels - 1, (c, w) => { if (c.faces & 4) moulded(C, c, w, color, size, h); });
}

/** A cornice round the top of the given storeys, half way up a wall. */
export function cornice(C, g, levels, color, { size = 0.8, faces = SIDES, h = 0.9 } = {}) {
  for (const j of levels) eachWall(g, faces, j, j, (c, w) => moulded(C, c, w, color, size, h));
}

/** A straight bar from a to b. o as in StructureSystem.trim. */
export function strut(C, kind, a, b, thick, o) {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length();
  C.sys.trim(kind, {
    x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, z: (a[2] + b[2]) / 2, q: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()),
    sx: thick, sy: len + thick * 0.4, sz: thick, ...o,
  });
}

/** Light tubes up every outside corner, notches and setbacks included. */
export function edges(C, g, color, { from = 1, to = g.levels - 1, boost = 1.45, thick = 0.7, anim, chase = false } = {}) {
  for (let j = from; j <= Math.min(to, g.levels - 1); j++) for (let i = 0; i < g.nx; i++) for (let k = 0; k < g.nz; k++) {
    const c = g.at(i, j, k);
    if (!c) continue;
    for (const [bx, sx] of [[1, 1], [2, -1]]) for (const [bz, sz] of [[16, 1], [32, -1]]) {
      if (!(c.faces & bx) || !(c.faces & bz)) continue;
      C.sys.trim('neon', {
        x: c.x + sx * (c.hx + 0.24), y: c.y, z: c.z + sz * (c.hz + 0.24), sx: thick, sy: g.levelH * 0.98, sz: thick, color, boost, cell: c,
        anim: anim ?? (chase ? [3, j * 0.07, 0.6] : [0, 0, 0]),
      });
    }
  }
}

/** A light tube round the top of one storey, following every wall of it. */
export function band(C, g, level, color, { boost = 1.35, thick = 0.35, y = 0.45, faces = SIDES } = {}) {
  eachWall(g, faces, level, level, (c, w) => {
    C.sys.trim('neon', { x: w.x + w.nx * 0.3, y: c.y + g.levelH * y, z: w.z + w.nz * 0.3, sx: w.nz ? w.w : thick, sy: thick, sz: w.nz ? thick : w.w, color, boost, cell: c });
  });
}

/** A string course along the top of some storeys. */
export function belt(C, g, levels, color, { h = 0.5, out = 0.5, faces = SIDES } = {}) {
  if (C.low) return;
  for (const j of levels) eachWall(g, faces, j, j, (c, w) => {
    C.sys.trim('box', { x: w.x + w.nx * out / 2, y: w.top, z: w.z + w.nz * out / 2, sx: w.nz ? w.w + (c.faces & 3 ? out : 0) : out, sy: h, sz: w.nz ? out : w.w + (c.faces & 48 ? out : 0), color, cell: c });
  });
}

/** Upright ribs between the blocks, so tall fronts get depth. */
export function ribs(C, g, color, { from = 1, to = g.levels - 1, w: width = 0.7, out = 0.55, faces = SIDES, every = 1 } = {}) {
  if (C.low) return;
  eachWall(g, faces, from, to, (c, w) => {
    if (w.i % every) return;
    const s = -w.w / 2;
    C.sys.trim('box', { x: w.x + (w.nz ? s : w.nx * out / 2), y: c.y, z: w.z + (w.nx ? s : w.nz * out / 2), sx: w.nz ? width : out, sy: g.levelH, sz: w.nz ? out : width, color, cell: c });
  });
}

/** Lit shop fronts along the pavement, with an awning over some of them. */
export function shops(C, g, faces, { color = 0x6a3a30, awnings = [0xb02a2a, 0x2a6a4a, 0x2a4a8a, 0xb87a20], every = 1, seed = 1 } = {}) {
  const r = rng(seed * 97 + 13);
  eachWall(g, faces, 0, 0, (c, w) => {
    const pick = r(), tone = r();
    if (w.i % every) return;
    piece(C, 'shop', { x: w.x, y: w.bottom, z: w.z, yaw: w.yaw, sx: w.w / 6.05, sy: Math.min(1, g.levelH / 4.6), color, cell: c });
    if (pick < 0.62) piece(C, 'awning', { x: w.x + w.nx * 0.55, y: w.bottom + 3.1, z: w.z + w.nz * 0.55, yaw: w.yaw, sx: w.w * 0.88, color: awnings[(tone * awnings.length) | 0], cell: c });
  });
}

/** Zig-zag iron stairs down a wall, column `col` counted from the left end (negative: from the right). */
export function escapes(C, g, face, col, { color = 0x7a6a62, from = 1, to = g.levels - 1 } = {}) {
  eachWall(g, [face], from, to, (c, w) => {
    if (w.i !== (col < 0 ? w.n + col : col)) return;
    piece(C, 'escape', { x: w.x, y: w.bottom + 0.55, z: w.z, yaw: w.yaw, sx: (w.j % 2 ? -1 : 1) * Math.min(1, w.w / 6), sy: g.levelH / 4.5, sz: 1, color, cell: c });
  });
}

/** Balconies in front of the windows. pattern(i, j) says which blocks get one. */
export function balconies(C, g, faces, color, { from = 1, to = g.levels - 1, pattern = () => true, style = 0 } = {}) {
  const step = WINDOW[style] ?? 3.2;
  eachWall(g, faces, from, to, (c, w) => {
    if (!pattern(w.i, w.j, w.n)) return;
    // snap to the window nearest to the middle of the block
    const start = w.nz ? g.x - g.w / 2 : g.z - g.d / 2, mid = (w.nz ? c.x : c.z) - start, at = (Math.floor(mid / step) + 0.5) * step + start;
    piece(C, 'balcony', { x: w.nz ? at : w.x, y: w.bottom + 0.35, z: w.nz ? w.z : at, yaw: w.yaw, sx: Math.min(1.1, step / 3.1), sz: 1, color, cell: c });
  });
}

/** Stair heads, cooling towers and masts on free roof blocks. kinds: list of 'stairhead' | 'plant' | ['mast', height, colour]. */
export function rooftop(C, g, kinds, { color = 0x8a8078, seed = 1 } = {}) {
  if (C.low) return;
  const r = rng(seed * 131 + 7), taken = new Set(C.props.list.map((p) => p.cell).filter(Boolean)), free = [];
  for (let i = 0; i < g.nx; i++) for (let k = 0; k < g.nz; k++) {
    const c = g.at(i, g.levels - 1, k);
    if (c && !taken.has(c)) free.push([c, i > 0 && k > 0 && i < g.nx - 1 && k < g.nz - 1 ? 0 : 1]);
  }
  free.sort((a, b) => a[1] - b[1]);
  for (const kind of kinds) {
    const inner = free.filter((f) => !f[1]).length, at = free.splice((r() * (inner || free.length)) | 0, 1)[0];
    if (!at) return;
    const c = at[0], y = c.y + c.hy, s = Math.min(1, (Math.min(c.hx, c.hz) * 2) / 5.8);
    if (Array.isArray(kind)) {
      const [, h, col = 0xc8ccd4] = kind;
      piece(C, 'mast', { x: c.x, y, z: c.z, sx: 1, sy: h, sz: 1, color: col, cell: c });
      C.sys.trim('bulb', { x: c.x, y: y + h * 1.01, z: c.z, sx: 1.3, sy: 1.3, sz: 1.3, color: 0xff3020, boost: 2.4, cell: c, anim: [2, r(), 0.6] });
    } else piece(C, kind, { x: c.x, y, z: c.z, yaw: ((r() * 4) | 0) * Math.PI / 2, sx: s, sy: s, sz: s, color: kind === 'plant' ? 0xb0b4bc : color, cell: c });
  }
}

/**
 * Dress an ordinary city block to suit its style: brick gets a heavy cornice, shops and fire escapes, offices get
 * piers and rooftop plant, stucco and casinos get balconies. `view` lists the walls that face the arena.
 */
export function dress(C, g, { style, light, view, n = 0, sign = false, neon = null }) {
  const back = SIDES.filter((f) => !view.includes(f)), checker = (i, j) => (i + j) % 2 === 0;
  crown(C, g, light, { size: style === 3 ? 1.2 : style === 1 ? 0.75 : 0.9 });
  if (style === 3) { // brick
    belt(C, g, [0, g.levels >> 1], light, { h: 0.6 });
    shops(C, g, sign ? view.slice(1) : view, { color: [0x5a3a30, 0x2c4a48, 0x4a3a5a][n % 3], seed: n + 10 });
    escapes(C, g, view[0], sign ? -1 : 1);
    if (view[1]) escapes(C, g, view[1], n % 2 ? 1 : 2);
    escapes(C, g, back[0], 1);
  } else if (style === 0) { // office
    ribs(C, g, light, { from: 1, every: n % 2 ? 1 : 2 });
    belt(C, g, [0], light, { h: 0.8, out: 0.9 });
    if (n % 2) balconies(C, g, view, light, { from: 2, pattern: (i, j) => (i * 2 + j) % 3 === 0, style });
  } else if (style === 1) { // glass
    ribs(C, g, light, { w: 0.4, out: 0.6, every: 1 + (n % 2) });
    belt(C, g, [0], light, { h: 0.8, out: 0.9 });
  } else if (style === 2 || style === 5) { // casino, stucco
    balconies(C, g, style === 5 ? view : [...view, back[0]], light, { from: style === 5 ? 1 : 3, pattern: checker, style });
    belt(C, g, [0], light, { h: 0.6 });
    if (neon) edges(C, g, neon, { from: 2 });
  } else belt(C, g, [0, 1, 2, 3], light, { h: 0.9, out: 0.4 });
  if (neon) band(C, g, g.levels - 1, neon);
  rooftop(C, g, style === 0 || style === 1 ? ['plant', ['mast', 10 + (n % 4) * 3]] : style === 3 ? ['stairhead'] : ['plant'], { color: light, seed: n + 20 });
}

/** Swap in finer models of throwable things (same size and grip) for the qualities that can afford them. */
export function refineProps(C, kinds) {
  if (C.low) return;
  for (const k of kinds) C.props.geometries.set(k, FINE[k]());
}

const FINE = {
  // a wooden tank on steel legs: staves, hoops, ladder, shingled hat
  watertower: () => {
    const g = new Geo(true), steel = 0x3a3c44;
    const L = [[-1.9, -1.9], [1.9, -1.9], [1.9, 1.9], [-1.9, 1.9]];
    L.forEach(([a, b], i) => {
      const [c, d] = L[(i + 1) % 4];
      g.beam(a, -4.25, b, a * 0.86, -0.9, b * 0.86, 0.3, steel);
      g.beam(a, -4.1, b, c * 0.88, -1.4, d * 0.88, 0.12, steel);
      g.beam(c, -4.1, d, a * 0.88, -1.4, b * 0.88, 0.12, steel);
      g.beam(a * 0.93, -2.6, b * 0.93, c * 0.93, -2.6, d * 0.93, 0.16, steel);
    });
    g.box(4.4, 0.3, 4.4, 0x2e2a2c, { y: -0.85 });
    g.cyl(2.45, 2.65, 3.7, 18, 0x7a5030, { y: 1.15 });
    for (let i = 0; i < 18; i++) { const a = ((i + 0.5) / 18) * Math.PI * 2; g.box(0.1, 3.7, 0.1, 0x4c3020, { x: Math.sin(a) * 2.55, y: 1.15, z: Math.cos(a) * 2.55, ry: a }); }
    [[-0.3, 2.66], [0.6, 2.62], [1.5, 2.58], [2.4, 2.54]].forEach(([y, r]) => g.cyl(r, r + 0.02, 0.13, 18, 0x24242a, { y }));
    g.cone(2.95, 1.5, 18, 0x4a4048, { y: 3.72 });
    g.cone(1.9, 1.05, 18, 0x5c5058, { y: 4.02 });
    g.sphere(0.24, 6, 5, 0xb8863a, { y: 4.6 });
    for (const x of [-0.32, 0.32]) g.box(0.08, 6.8, 0.08, 0x8a8c94, { x, y: -0.8, z: 2.86 });
    for (let i = 0; i < 11; i++) g.box(0.64, 0.07, 0.07, 0x8a8c94, { y: -3.9 + i * 0.6, z: 2.86 });
    g.cyl(0.16, 0.16, 3.4, 6, 0x5a5c64, { y: -2.5 });
    return g.build();
  },
  // open ends with benches and grab poles, closed middle, clerestory roof
  cablecar: () => {
    const g = new Geo(true), red = 0x7c2018, cream = 0xeedcb0, gold = 0xd8a03a, wood = 0x6a3c20;
    g.box(4.3, 0.4, 11.4, 0x201c1e, { y: -2.05 });
    g.box(4.1, 1.3, 4.8, red, { y: -1.2 });
    g.box(4.18, 0.12, 4.9, gold, { y: -0.52 });
    for (const x of [-2.07, 2.07]) for (const z of [-1.55, 0, 1.55]) g.box(0.05, 0.75, 1.2, cream, { x, y: -1.2, z });
    g.box(3.9, 2.05, 4.6, 0x2a1a10, { y: 0.55, glow: 0xffc070, k: 0.95 });
    for (let i = -2; i <= 2; i++) g.box(4.12, 2.1, 0.2, wood, { y: 0.55, z: i * 1.15 });
    for (const s of [-1, 1]) {
      g.box(4.0, 0.16, 3.3, wood, { y: -1.78, z: s * 4.0 });
      g.box(0.5, 1.0, 2.8, wood, { x: 0, y: -0.55, z: s * 4.0 });
      for (const x of [-0.62, 0.62]) g.box(0.8, 0.14, 2.8, 0x8a5230, { x, y: -0.95, z: s * 4.0 });
      g.box(3.9, 1.15, 0.22, red, { y: -1.2, z: s * 5.6 });
      g.box(2.4, 0.5, 0.1, cream, { y: -1.05, z: s * 5.75 });
      g.box(4.5, 0.26, 0.5, 0x2a2628, { y: -1.98, z: s * 5.7 });
      g.cyl(0.36, 0.36, 0.26, 10, gold, { y: -0.25, z: s * 5.72, rx: Math.PI / 2, glow: s > 0 ? 0xfff0c0 : 0xff2010, k: s > 0 ? 3 : 1.4 });
      for (const x of [-1.95, 1.95]) {
        for (const z of [2.9, 4.2, 5.5]) g.cyl(0.07, 0.07, 2.9, 6, gold, { x, y: 0.3, z: s * z });
        g.box(0.4, 0.1, 3.1, wood, { x: x * 1.13, y: -1.9, z: s * 4.0 });
      }
      g.beam(0, 1.6, s * 5.4, 0, -0.6, s * 5.1, 0.12, gold);
    }
    g.box(4.7, 0.22, 11.9, cream, { y: 1.74 });
    g.box(4.3, 0.2, 11.4, 0xc8b078, { y: 1.92 });
    g.box(2.7, 0.62, 9.8, red, { y: 2.25 });
    for (const x of [-1.37, 1.37]) for (let i = 0; i < 8; i++) g.box(0.04, 0.34, 0.86, 0x2a1a10, { x, y: 2.27, z: -4.2 + i * 1.2, glow: 0xffd890, k: 1.5 });
    g.box(3.0, 0.16, 10.2, cream, { y: 2.62 });
    g.box(3.1, 0.6, 0.14, 0x201410, { y: 2.2, z: 5.0, glow: 0xffc860, k: 0.7 });
    g.cyl(0.3, 0.42, 0.34, 10, gold, { y: 2.85, z: 2.4 });
    for (const x of [-1.6, 1.6]) for (const z of [-3.7, -2.7, 2.7, 3.7]) g.cyl(0.5, 0.5, 0.35, 10, 0x18181c, { x, y: -2.2, z, rz: Math.PI / 2 });
    return g.build();
  },
  // a box truck in place of the plain pickup
  pickup: () => {
    const g = new Geo(true), dark = 0x14161a, paint = { glow: 0xff0000, k: -0.36 };
    g.box(2.9, 0.34, 8.4, 0x25272c, { y: -0.72 });
    g.box(3.5, 1.5, 2.3, 0xffffff, { y: 0.1, z: 3.0, ...paint });
    g.box(3.36, 0.75, 1.0, 0xffffff, { y: -0.3, z: 3.95, ...paint });
    g.box(3.3, 1.0, 1.75, 0xffffff, { y: 1.3, z: 2.75, ...paint });
    g.box(3.05, 0.86, 0.1, 0x0d1420, { y: 1.22, z: 3.68, rx: -0.12, glow: 0xff0000, k: -0.14 });
    g.box(3.36, 0.7, 1.05, 0x0d1420, { y: 1.22, z: 2.75, glow: 0xff0000, k: -0.14 });
    g.box(3.86, 2.75, 5.5, 0xe8e6e0, { y: 0.95, z: -1.55 });
    g.box(3.9, 0.55, 5.52, 0xffffff, { y: 0.35, z: -1.55, ...paint });
    for (const y of [-0.46, 2.36]) g.box(3.94, 0.12, 5.58, 0x8a8e96, { y, z: -1.55 });
    for (let i = 0; i < 5; i++) for (const x of [-1.95, 1.95]) g.box(0.05, 2.7, 0.08, 0xb8b6b0, { x, y: 0.95, z: -4 + i * 1.22 });
    for (let i = 0; i < 6; i++) g.box(3.5, 0.05, 0.06, 0x9a9890, { y: -0.1 + i * 0.42, z: -4.32 });
    g.box(1.6, 0.5, 0.1, dark, { y: -0.35, z: 4.46 });
    g.box(3.6, 0.3, 0.3, 0x9aa0a8, { y: -0.8, z: 4.42 });
    g.box(3.7, 0.24, 0.3, 0x9aa0a8, { y: -0.95, z: -4.3 });
    for (const x of [-1, 1]) {
      g.box(0.7, 0.34, 0.12, 0xfff6d8, { x: x * 1.32, y: -0.2, z: 4.47, glow: 0xfff0c8, k: 3 });
      g.box(0.5, 0.26, 0.12, 0x701010, { x: x * 1.6, y: -0.6, z: -4.33, glow: 0xff1408, k: 1.9 });
      g.box(0.14, 0.62, 0.3, dark, { x: x * 1.98, y: 1.15, z: 3.75 });
      g.box(0.2, 0.14, 0.12, 0xffa030, { x: x * 1.3, y: 1.88, z: 3.4, glow: 0xffa030, k: 2 });
      for (const z of [2.95, -2.55]) {
        g.cyl(0.86, 0.86, 0.6, 14, 0x08080a, { x: x * 1.62, y: -0.75, z, rz: Math.PI / 2 });
        g.cyl(0.44, 0.44, 0.66, 8, 0xb0b4bc, { x: x * 1.62, y: -0.75, z, rz: Math.PI / 2 });
        g.box(0.72, 0.12, 2.0, dark, { x: x * 1.6, y: 0.16, z });
      }
    }
    return g.build();
  },
};
