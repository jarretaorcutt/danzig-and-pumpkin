// The North Pole on Christmas Eve: the big tree, the workshop, the toy factory, candy-cane gates and a
// gingerbread town, with falling snow, northern lights and a sleigh doing laps overhead.
import * as THREE from 'three';
import { Geo, makeCanvas, canvasTexture } from './util.js';
import { samples, GROUND_EXTENT } from './ground.js';
import { mountainRing } from './sky.js';
import { patchParts } from './parts.js';
import { neonText, signPanel, tagPart } from './decor.js';
import {
  STYLE, ANIM, faceCells, facePos, cornerNeon, floorBand, marquee, photoBoard, rooftopSign, parapet, lamps, backdrop, PHOTOS,
} from './kit.js';

const RED = 0xff2a38, GREEN = 0x2fe070, GOLD = 0xffc040, ICE = 0x6fe3ff, WHITE = 0xf2f7ff;
const FAIRY = [0xff3040, 0x36e070, 0xffc030, 0x40a0ff, 0xff60c8];
const SNOW = 0xe4eeff;
const TREE_Z = -92, GATE_Z = -50;

// ---------------------------------------------------------------------------- ground

function paint(P) {
  const E = GROUND_EXTENT;
  const r = P.rand;
  P.rect(-E, -E, E, E, '#aebedb');
  P.speckle(-E, -E, E, E, 9000, ['#bccae4', '#a2b3d2', '#c6d3ea'], 2.6);
  for (let i = 0; i < 260; i++) P.circle(-E + r() * E * 2, -E + r() * E * 2, 3 + r() * 9, r() < 0.5 ? 'rgba(200,214,238,0.45)' : 'rgba(146,164,200,0.3)');

  // packed-snow roads with candy-stripe kerbs
  const look = { walk: 3.6, asphalt: '#7486aa', sidewalk: '#c8d5ec', joint: '#a9b9d6', yellow: '#7486aa', white: '#8c9dbf' };
  const roads = [['x', -232, 18], ['x', -140, 24], ['x', 38, 22], ['x', 140, 24], ['x', 242, 18], ['z', -128, 24], ['z', 128, 24], ['z', -244, 16], ['z', 244, 16]];
  for (const [axis, at, w] of roads) {
    P.street(axis, at, -E, E, w, look);
    for (const side of [-1, 1]) {
      const k = at + side * (w / 2 + 0.6);
      if (axis === 'z') { P.line(k, -E, k, E, 1.1, '#eef4ff'); P.line(k, -E, k, E, 1.1, '#c8202e', [3, 3]); }
      else { P.line(-E, k, E, k, 1.1, '#eef4ff'); P.line(-E, k, E, k, 1.1, '#c8202e', [3, 3]); }
    }
    // sleigh tracks
    for (const o of [-6.2, -3.4, 3.4, 6.2]) {
      if (axis === 'z') P.line(at + o, -E, at + o, E, 0.5, '#5f7098');
      else P.line(-E, at + o, E, at + o, 0.5, '#5f7098');
    }
  }
  for (const [x, wx] of [[-128, 24], [128, 24], [-244, 16], [244, 16]]) {
    for (const [z, wz] of [[-232, 18], [-140, 24], [38, 22], [140, 24], [242, 18]]) P.rect(x - wx / 2 - 1.2, z - wz / 2 - 1.2, x + wx / 2 + 1.2, z + wz / 2 + 1.2, '#7486aa');
  }

  // the square: ice-blue flagstones around a giant peppermint
  P.rect(-64, -48, 64, 25, '#8c9cc0');
  P.tiles(-64, -48, 64, 25, 6, '#7384aa', 0.3);
  for (const z of [-47, 24]) { P.line(-64, z, 64, z, 1.6, '#eef4ff'); P.line(-64, z, 64, z, 1.6, '#c8202e', [4, 4]); }
  P.circle(0, -10, 17, '#dfe9fb');
  const g = P.g;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    g.fillStyle = '#c8202e';
    g.beginPath();
    g.moveTo(P.X(0), P.Z(-10));
    // each stripe leans, so the disc reads as a swirl
    for (let k = 1; k <= 10; k++) { const q = a + k * 0.07, d = (k / 10) * 16; g.lineTo(P.X(Math.cos(q) * d), P.Z(-10 + Math.sin(q) * d)); }
    for (let k = 10; k >= 1; k--) { const q = a + 0.39 + k * 0.07, d = (k / 10) * 16; g.lineTo(P.X(Math.cos(q) * d), P.Z(-10 + Math.sin(q) * d)); }
    g.fill();
  }

  // the skating pond
  P.circle(0, 86, 33, '#d4e2f8');
  P.circle(0, 86, 30, '#5f9cc4');
  P.circle(0, 86, 29, '#74b2d6');
  for (let i = 0; i < 46; i++) {
    const a = r() * 6.28, d = r() * 24, b = a + (r() - 0.5) * 1.4, e = 4 + r() * 22;
    P.line(Math.cos(a) * d, 86 + Math.sin(a) * d, Math.cos(b) * e, 86 + Math.sin(b) * e, 0.22, '#c2e2f4');
  }
  P.glow(0, 86, 42, ICE, 0.35);
  // under the tree
  P.circle(0, TREE_Z, 34, '#9db0d2');
  P.glow(0, TREE_Z, 58, 0xffb050, 0.55, 1, 1, 'tree');
  P.glow(0, -10, 44, 0xffc070, 0.22);
}

// ---------------------------------------------------------------------------- building helpers

function house(C, name, o) {
  const s = C.sys.create(name, { x: o.x, z: o.z, glass: o.style === STYLE.GLASS });
  return { s, g: s.grid(o) };
}

/** Snow lying on every top block, with a soft overhang. */
function snowCap(C, g, h = 1.5) {
  const j = g.levels - 1;
  for (let i = 0; i < g.nx; i++) {
    for (let k = 0; k < g.nz; k++) {
      const c = g.at(i, j, k);
      if (!c) continue;
      const over = 0.9;
      const ex = (i === 0 ? over : 0) + (i === g.nx - 1 ? over : 0), ez = (k === 0 ? over : 0) + (k === g.nz - 1 ? over : 0);
      C.sys.trim('box', {
        x: c.x + (i === g.nx - 1 ? over / 2 : 0) - (i === 0 ? over / 2 : 0), z: c.z + (k === g.nz - 1 ? over / 2 : 0) - (k === 0 ? over / 2 : 0),
        y: c.y + c.hy + h / 2 - 0.2, sx: g.sx + ex, sy: h, sz: g.sz + ez, color: SNOW, cell: c,
      });
    }
  }
}

/** A steep snowy roof, cut into slices so it comes apart with the walls. ridge: 'x' | 'z'. */
function snowRoof(C, g, h, { ridge = 'z', wall = 0x8a4a2a } = {}) {
  const j = g.levels - 1, top = g.base + g.height;
  const n = ridge === 'z' ? g.nz : g.nx;
  const span = (ridge === 'z' ? g.w : g.d) + 3.4, step = ridge === 'z' ? g.sz : g.sx;
  for (let k = 0; k < n; k++) {
    const c = ridge === 'z' ? g.at(g.nx >> 1, j, k) : g.at(k, j, g.nz >> 1);
    if (!c) continue;
    const end = k === 0 ? -1 : k === n - 1 ? 1 : 0;
    const len = step + (end ? 1.6 : 0.02), off = end * 0.8;
    const yaw = ridge === 'z' ? 0 : Math.PI / 2;
    const px = ridge === 'z' ? g.x : c.x + off, pz = ridge === 'z' ? c.z + off : g.z;
    C.sys.trim('gable', { x: px, y: top, z: pz, sx: span, sy: h, sz: len, yaw, color: SNOW, cell: c });
    if (end) {
      const f = off + end * (step / 2 + 0.55);
      C.sys.trim('gable', {
        x: ridge === 'z' ? g.x : c.x + f, y: top + 0.3, z: ridge === 'z' ? c.z + f : g.z,
        sx: span * 0.8, sy: h * 0.8, sz: 0.9, yaw, color: wall, cell: c,
      });
    }
  }
}

/** Coloured fairy lights along a wall at height y. */
function fairyLights(C, g, face, level, { y, out = 1.1, step = 2.1, size = 0.95, boost = 1.9 } = {}) {
  const p = facePos(g, face);
  let n = 0;
  for (const c of faceCells(g, face, level, level)) {
    const flat = p.nz !== 0, span = flat ? g.sx : g.sz;
    const count = Math.max(1, Math.round(span / (C.low ? step * 2 : step)));
    for (let b = 0; b < count; b++, n++) {
      const t = ((b + 0.5) / count - 0.5) * span;
      C.sys.trim('bulb', {
        x: flat ? c.x + t : p.x + p.nx * out, z: flat ? p.z + p.nz * out : c.z + t,
        y: (y ?? c.y + c.hy) - 0.35 - 0.45 * (n % 2), sx: size, sy: size * 1.3, sz: size,
        color: FAIRY[n % FAIRY.length], boost, cell: c, anim: [ANIM.TWINKLE, n * 0.37, 1],
      });
    }
  }
}
const ALL = ['+z', '-z', '+x', '-x'];
const lightsAll = (C, g, level = g.levels - 1, o) => { for (const f of ALL) fairyLights(C, g, f, level, o); };

/** A brick chimney with a snow collar, standing on roof block (i, k). */
function chimney(C, g, i, k, h, r = 3.4) {
  const c = g.at(i, g.levels - 1, k);
  const y = c.y + c.hy;
  C.sys.trim('box', { x: c.x, y: y + h / 2, z: c.z, sx: r, sy: h, sz: r, color: 0x8a3a30, cell: c });
  C.sys.trim('box', { x: c.x, y: y + h + 0.4, z: c.z, sx: r + 0.9, sy: 1, sz: r + 0.9, color: SNOW, cell: c });
}

/** A free-standing striped candy-cane column made of breakable blocks. */
function candyPole(s, x, z, levels, size = 4.4, key = '') {
  const cells = [];
  for (let j = 0; j < levels; j++) {
    const c = s.cell(x, (j + 0.5) * 4.5, z, size, 4.5, size, {
      level: j, col: `pole${key}`, hp: 28, color: new THREE.Color(j % 2 ? 0xf4f6ff : 0xd01a2c), style: STYLE.STONE, faces: j === levels - 1 ? 63 - 8 : 51,
    });
    if (j) c.down.push(cells[j - 1].i);
    cells.push(c);
  }
  return cells;
}

// ---------------------------------------------------------------------------- landmarks

function bigTree(C) {
  const X = 0, Z = TREE_Z, N = 15, H = 4.8, SEG = 14;
  const s = C.sys.create('christmas-tree', { x: X, z: Z, climbable: false, collapseFrac: 0.45, levelFrac: 0.4, maxCant: 2 });
  // three skirts of branches, each flaring out over the one below
  const radius = (j) => (j < 1 ? 6 : 22 * (1 - (j - 1) / 15.2) + ((5 - ((j - 1) % 5)) - 3) * 0.95);
  const greens = [0x1c6238, 0x237043, 0x18552f, 0x2b7d4a];
  const ring = s.ring({
    x: X, z: Z, radius: 20, segments: SEG, levels: N, levelH: H, depth: 5, style: STYLE.STONE, color: 0x1c6238, coreColor: 0x4a3020, hp: 22,
    radiusFn: (j) => Math.max(3.2, radius(j)), colorFn: (a, j) => (j < 1 ? 0x5a3a24 : greens[(a * 3 + j * 5) % 4]),
  });
  const r = C.rand;
  for (let j = 1; j < N; j++) {
    const R = Math.max(3.2, radius(j)), next = j + 1 < N ? Math.max(3.2, radius(j + 1)) : 0;
    for (let a = 0; a < SEG; a++) {
      const c = ring.seg[j][a], ang = (a / SEG) * Math.PI * 2;
      const at = (d, da = 0) => [X + Math.sin(ang + da) * d, Z + Math.cos(ang + da) * d];
      const arc = (2 * Math.PI * R) / SEG;
      // boughs sticking out, dusted with snow
      const [bx, bz] = at(R + 0.2, 0);
      C.sys.trim('pyramid', { x: bx, y: c.y - H * 0.18, z: bz, sx: arc * 0.95, sy: H * 1.15, sz: 3.4, yaw: ang, color: greens[(a + j) % 4], cell: c });
      if (R - next > 0.6 || r() < 0.3) {
        const [sx, sz] = at(R - 0.6);
        C.sys.trim('box', { x: sx, y: c.y + H * 0.5, z: sz, sx: arc * (0.6 + r() * 0.35), sy: 0.8, sz: 2.6, yaw: ang, color: SNOW, cell: c });
      }
      // lights
      for (let b = 0; b < (C.low ? 1 : 2); b++) {
        const [lx, lz] = at(R + 1.5, (b - 0.5) * 0.22 + (r() - 0.5) * 0.1);
        C.sys.trim('bulb', { x: lx, y: c.y + (r() - 0.6) * H * 0.7, z: lz, sx: 1.25, sy: 1.6, sz: 1.25, color: FAIRY[(a + j * 2 + b) % 5], boost: 2, cell: c, anim: [ANIM.TWINKLE, r() * 9, 1] });
      }
      // a gold garland winding up
      const [gx, gz] = at(R + 1.15);
      C.sys.trim('neon', { x: gx, y: c.y - H * 0.5 + (a / SEG) * H, z: gz, sx: arc * 1.05, sy: 0.5, sz: 0.5, yaw: ang, rz: Math.atan2(H / SEG, arc), color: GOLD, boost: 1.15, cell: c, anim: [ANIM.CHASE, a / SEG + j, 0.7] });
      // baubles
      if ((a + j * 3) % 5 === 0) {
        const [ox, oz] = at(R + 1.9, 0.12);
        C.sys.trim('cyl', { x: ox, y: c.y - H * 0.35, z: oz, sx: 2.5, sy: 2.5, sz: 2.5, color: [0xd81c30, 0xe8b430, 0x3a78e0][(a + j) % 3], cell: c });
      }
    }
  }
  // the star
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i / 10) * Math.PI * 2, d = i % 2 ? 2.7 : 6.4;
    shape[i ? 'lineTo' : 'moveTo'](Math.cos(a) * d, Math.sin(a) * d);
  }
  C.riders.add(s, ring.seg[N - 1].concat(ring.seg[N - 2]), 0.6, (part) => {
    const geo = tagPart(new THREE.ExtrudeGeometry(shape, { depth: 1.2, bevelEnabled: true, bevelSize: 0.5, bevelThickness: 0.7, bevelSegments: 1 }), part);
    geo.translate(0, 0, -0.6);
    const mesh = new THREE.Mesh(geo, patchParts(new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd050).multiplyScalar(1.7) }), C.U));
    mesh.position.set(X, N * H + 5, Z);
    return mesh;
  }, { halfH: 1.4, color: GOLD });
}

function gate(C) {
  // two giant candy canes holding up the NORTH POLE sign
  const s = C.sys.create('candy-gate', { x: 0, z: GATE_Z, maxCant: 4, levelFrac: 0.3, collapseFrac: 0.4, climbable: false });
  const tips = [];
  for (const side of [-1, 1]) {
    const leg = candyPole(s, side * 34, GATE_Z, 9, 4.6, side);
    let prev = leg[8];
    for (let i = 1; i <= 7; i++) {
      const a = (i / 7) * Math.PI;
      const c = s.cell(side * (25.5 + 8.5 * Math.cos(a)), 40.5 + 8.5 * Math.sin(a), GATE_Z, 4.5, 4.4, 4.5, {
        level: 9, col: `hook${side}${i}`, hp: 24, color: new THREE.Color(i % 2 ? 0xd01a2c : 0xf4f6ff), style: STYLE.STONE, grounded: false,
        q: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), side * a),
      });
      if (i === 1) c.down.push(prev.i);
      c.lat.push(prev.i);
      prev.lat.push(c.i);
      prev = c;
      if (i >= 5) tips.push(c);
    }
    C.painter.glow(side * 34, GATE_Z + 4, 16, RED, 0.4);
  }
  const [cv, ctx] = makeCanvas(1024, 330);
  ctx.fillStyle = '#5a2c16';
  ctx.fillRect(0, 0, 1024, 330);
  for (let i = 0; i < 6; i++) { ctx.fillStyle = i % 2 ? '#6a3820' : '#4e2612'; ctx.fillRect(0, i * 55, 1024, 52); }
  ctx.fillStyle = '#eef4ff';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  for (let x = 0; x <= 1024; x += 32) ctx.lineTo(x, 26 + 20 * Math.abs(Math.sin(x * 0.021 + 1)));
  ctx.lineTo(1024, 0);
  ctx.fill();
  neonText(ctx, 'NORTH POLE', 512, 160, { size: 190, color: '#ff3a48', maxWidth: 950 });
  neonText(ctx, 'POPULATION: BIG', 512, 280, { size: 58, color: '#ffd24a', maxWidth: 900, blur: 12 });
  const tex = canvasTexture(cv);
  C.riders.add(s, tips, 0.75, (part) => {
    const panel = signPanel(C.U, part, tex, 38, 12.2, { thickness: 1.2, edge: 0x3a1c0e, boost: 1.05, anim: [ANIM.FLICKER, 0.3, 0] });
    for (const x of [-15, 15]) {
      const geo = tagPart(new THREE.BoxGeometry(0.5, 5, 0.5), part);
      geo.translate(x, 8, 0);
      panel.add(new THREE.Mesh(geo, patchParts(new THREE.MeshStandardMaterial({ color: 0xc89a30, roughness: 0.4, metalness: 0.7 }), C.U)));
    }
    panel.position.set(0, 31, GATE_Z);
    return panel;
  }, { halfH: 1.4, color: RED });
}

function igloo(C, name, x, z, R) {
  const s = C.sys.create(name, { x, z, climbable: false, collapseFrac: 0.5, levelFrac: 0.4 });
  const L = 5, H = R / L;
  s.ring({
    x, z, radius: R, segments: 14, levels: L, levelH: H, depth: R * 0.3, style: STYLE.STONE, color: 0xcfe2fa, coreColor: 0x9ab4d4, hp: 18,
    radiusFn: (j) => R * Math.sqrt(1 - ((j + 0.15) / L) ** 2), colorFn: (a, j) => ((a + j) % 2 ? 0xd8e8fc : 0xb8d0ee),
  });
  C.painter.glow(x, z + R + 3, R, 0xffc070, 0.6);
}

function gingerbread(C, name, x, z, o = {}) {
  const { w = 24, d = 24, levels = 4, roof = 11, ridge = 'z', trim = RED } = o;
  const { s, g } = house(C, name, { x, z, w, d, nx: 4, nz: 4, levels, style: STYLE.VICTORIAN, color: o.color ?? 0xa8602c, hp: 16 });
  snowRoof(C, g, roof, { ridge, wall: 0xb86a34 });
  cornerNeon(C, s, g, 0xffffff, { boost: 0.75, thick: 1.2, from: 0, anim: [ANIM.STEADY, 0, 0] });
  floorBand(C, s, g, 0, trim, { yOff: 0.5, boost: 0.9 });
  lightsAll(C, g);
  chimney(C, g, 3, 1, roof * 0.95);
  C.painter.glow(x, z, w * 0.95, 0xffb060, 0.4);
  return { s, g };
}

// ---------------------------------------------------------------------------- sky and weather

function weather(C) {
  // snow falling in a box that travels with the camera
  const n = C.low ? 700 : 2600;
  const pos = new Float32Array(n * 3), seed = new Float32Array(n);
  for (let i = 0; i < n; i++) { pos[i * 3] = C.rand() * 260; pos[i * 3 + 1] = C.rand() * 150; pos[i * 3 + 2] = C.rand() * 260; seed[i] = C.rand(); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uTime: C.U.uTime },
    vertexShader: /* glsl */`
      uniform float uTime; attribute float aSeed; varying float vA;
      void main() {
        vec3 box = vec3(260.0, 150.0, 260.0);
        vec3 p = position;
        p.y -= uTime * (9.0 + 7.0 * aSeed);
        p.x += uTime * 4.0 + sin(uTime * (0.6 + aSeed) + aSeed * 40.0) * 3.0;
        p.z += cos(uTime * (0.5 + aSeed) + aSeed * 23.0) * 3.0;
        vec3 c = cameraPosition - viewMatrix[0].xyz * 0.0 + vec3(-viewMatrix[0][2], -viewMatrix[1][2], -viewMatrix[2][2]) * 95.0;
        p = mod(p - c + box * 0.5, box) - box * 0.5;
        vA = smoothstep(130.0, 80.0, max(abs(p.x), abs(p.z)));
        vec4 mv = viewMatrix * vec4(p + c, 1.0);
        vA *= smoothstep(8.0, 30.0, -mv.z);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp((260.0 + 260.0 * aSeed) / -mv.z, 1.5, 9.0);
      }`,
    fragmentShader: /* glsl */`
      varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        gl_FragColor = vec4(vec3(0.86, 0.92, 1.0), smoothstep(0.5, 0.12, d) * 0.8 * vA);
      }`,
  });
  const snow = new THREE.Points(geo, mat);
  snow.frustumCulled = false;
  snow.renderOrder = 5;
  C.group.add(snow);

  // northern lights: hanging curtains of light
  const ag = new THREE.CylinderGeometry(1100, 960, 560, 160, 1, true);
  ag.translate(0, 470, 0);
  const am = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending, uniforms: { uTime: C.U.uTime },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`
      uniform float uTime; varying vec2 vUv;
      float h(float n) { return fract(sin(n * 91.7) * 43758.5); }
      float n1(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h(i), h(i + 1.0), f); }
      float curtain(float a, float y, float s, float t) {
        float x = a * 6.28318 * 3.0;
        float foot = 0.16 + 0.13 * sin(x * 0.67 + s) + 0.07 * sin(x * 1.7 + t * 0.2 + s * 3.0);
        float up = max(0.0, y - foot);
        float rays = 0.45 + 0.55 * n1(a * 420.0 + t * 0.8 + s * 17.0) * n1(a * 130.0 - t * 0.3 + s);
        float body = smoothstep(0.0, 0.05, up) * exp(-up * 4.2);
        return body * rays * smoothstep(0.32, 0.8, n1(a * 15.0 + t * 0.05 + s * 5.0) + 0.12);
      }
      void main() {
        // meet cleanly where the cylinder closes, behind the usual view
        float seam = smoothstep(0.0, 0.03, vUv.x) * smoothstep(1.0, 0.97, vUv.x);
        float a = curtain(vUv.x, vUv.y, 1.0, uTime), b = curtain(vUv.x, vUv.y - 0.12, 4.2, uTime * 0.8);
        vec3 col = mix(vec3(0.1, 1.0, 0.5), vec3(0.55, 0.2, 1.0), smoothstep(0.2, 0.75, vUv.y)) * a * 1.15
                 + mix(vec3(0.05, 0.75, 0.85), vec3(1.0, 0.25, 0.65), smoothstep(0.3, 0.85, vUv.y)) * b * 0.8;
        gl_FragColor = vec4(col * seam * smoothstep(1.0, 0.75, vUv.y), 1.0);
      }`,
  });
  const aurora = new THREE.Mesh(ag, am);
  aurora.rotation.y = Math.PI;
  aurora.renderOrder = -50;
  C.group.add(aurora);
  C.disposables.push(geo, mat, ag, am);
}

function sleighTeam(C) {
  const g = new Geo(true);
  // sleigh, facing +x
  g.box(9, 3, 5, 0xc81a2a, { y: 0 });
  g.box(1.2, 4.6, 5.2, 0xc81a2a, { x: -4.4, y: 1.4 });
  g.box(9.4, 0.4, 5.4, 0xe8b838, { y: 1.6, glow: 0xffb030, k: 0.5 });
  for (const z of [-2, 2]) { g.box(11, 0.4, 0.4, 0xe8b838, { y: -2.6, z }); g.beam(5.5, -2.6, z, 7.2, -0.6, z, 0.4, 0xe8b838); }
  g.ico(3, 1, 0x8a5a30, { x: -1.6, y: 2.8 });
  for (const [x, z, c] of [[1.6, -1.2, 0x2a9a50], [2.4, 1.1, 0x3a7ae0], [0.7, 1.4, 0xe8b838]]) g.box(1.7, 1.7, 1.7, c, { x, y: 2.4, z, ry: x });
  for (let i = 0; i < 9; i++) {
    const lead = i === 8;
    const x = lead ? 38 : 12 + (i >> 1) * 6.4, z = lead ? 0 : i % 2 ? 2.1 : -2.1, y = Math.sin(i * 1.7) * 0.5;
    g.box(4, 1.9, 1.5, 0x7a5030, { x, y, z });
    g.box(1, 2.2, 0.9, 0x7a5030, { x: x + 1.9, y: y + 1.4, z, rz: -0.4 });
    g.box(1.9, 1, 1, 0x8a5c38, { x: x + 2.9, y: y + 2.4, z });
    g.sphere(lead ? 0.6 : 0.28, 8, 6, lead ? 0xff2020 : 0x1a1210, lead ? { x: x + 3.9, y: y + 2.4, z, glow: 0xff1810, k: 5 } : { x: x + 3.9, y: y + 2.4, z });
    for (const s of [-0.5, 0.5]) { g.beam(x + 2.4, y + 2.8, z + s * 0.6, x + 2, y + 4.4, z + s * 2, 0.2, 0xd0b080); g.beam(x + 2.2, y + 3.6, z + s * 1.3, x + 2.9, y + 4.5, z + s * 1.6, 0.18, 0xd0b080); }
    for (const [lx, ls] of [[1.5, 0.7], [-1.5, -0.7]]) for (const lz of [-0.5, 0.5]) g.beam(x + lx, y - 0.8, z + lz, x + lx + ls * 1.4, y - 2.5, z + lz, 0.35, 0x5a3a22);
    g.box(0.35, 2.1, 1.7, 0xd01a2c, { x: x + 0.7, y, z, glow: 0xffa030, k: 0.25 });
  }
  g.beam(5, 0.2, 0, 38, 0.6, 0, 0.18, 0xe8b838);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, emissive: 0x2c2018 });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aGlow;\nvarying vec3 vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGlow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vGlow;');
  };
  const mesh = new THREE.Mesh(g.build(), mat);
  mesh.name = 'world-sleigh';
  C.group.add(mesh);
  C.disposables.push(mesh.geometry, mat);
  C.anims.push((dt, t) => {
    const a = t * 0.17 + 2.2, R = 175;
    mesh.position.set(Math.cos(a) * R, 112 + Math.sin(t * 0.5) * 10, -40 - Math.sin(a) * R);
    mesh.rotation.set(0, a + Math.PI / 2, Math.cos(t * 0.5) * 0.12, 'YXZ');
  });
}

// ---------------------------------------------------------------------------- layout

export function buildNorthPole(C) {
  const P = C.painter;
  paint(P);
  bigTree(C);
  gate(C);

  // --- Santa's workshop, west side of the square
  {
    const { s, g } = house(C, 'workshop', { x: -87, z: -12, w: 40, d: 48, nx: 6, nz: 7, levels: 6, style: STYLE.VICTORIAN, color: 0xa02c2c });
    snowRoof(C, g, 17, { ridge: 'z', wall: 0x7a2424 });
    cornerNeon(C, s, g, 0xffffff, { boost: 0.8, thick: 1.4, from: 0, anim: [ANIM.STEADY, 0, 0] });
    floorBand(C, s, g, 2, GREEN);
    lightsAll(C, g);
    chimney(C, g, 4, 1, 17, 4.5);
    marquee(C, s, g, '+x', { text: "SANTA'S WORKSHOP", sub: 'ELVES ONLY. PETS WELCOME.', color: '#ff4a50', glowKey: 'shop' });
    photoBoard(C, s, faceCells(g, '+x', 3, 5), PHOTOS.shiloh, { x: -66, y: 21, z: -22, w: 13, h: 13, yaw: Math.PI / 2, border: '#ff8ac8', caption: 'VERY NICE LIST' });
    photoBoard(C, s, faceCells(g, '+x', 3, 5), PHOTOS.kitty, { x: -66, y: 21, z: -2, w: 13, h: 13, yaw: Math.PI / 2, border: '#36e070', caption: 'NAUGHTY LIST' });
  }
  // --- the toy factory, east side, with candy-striped stacks
  {
    const { s, g } = house(C, 'toy-factory', { x: 88, z: -12, w: 40, d: 48, nx: 6, nz: 7, levels: 8, style: STYLE.BRICK, color: 0x2c6a8a });
    snowCap(C, g);
    parapet(C, s, g, 0xd8e4f8, { h: 2 });
    cornerNeon(C, s, g, ICE, { chase: true });
    floorBand(C, s, g, 6, GOLD);
    lightsAll(C, g, 7);
    rooftopSign(C, s, g, '-x', { text: 'TOY FACTORY', sub: '364 DAYS TO GO', color: '#6fe3ff', w: 40, h: 11 });
    marquee(C, s, g, '-x', { text: 'TOYS TOYS TOYS', sub: 'NOW WITH SQUEAKERS', color: '#ffc040', glowKey: 'toys' });
    photoBoard(C, s, faceCells(g, '-x', 3, 6), PHOTOS.atreyu, { x: 67, y: 24, z: -22, w: 13, h: 13, yaw: -Math.PI / 2, border: '#6fa0ff', caption: 'TOY TESTER' });
    photoBoard(C, s, faceCells(g, '-x', 3, 6), PHOTOS.kyla, { x: 67, y: 24, z: -2, w: 13, h: 13, yaw: -Math.PI / 2, border: '#ff4a50', caption: 'COUCH TESTER' });
  }
  for (const [n, x, z] of [[1, 118, -30], [2, 118, -12], [3, 118, 6]]) {
    const s = C.sys.create(`candy-stack-${n}`, { x, z, levelFrac: 0.3, collapseFrac: 0.4 });
    candyPole(s, x, z, 12, 6, 's');
    const top = new THREE.Vector3(x, 55, z);
    let puff = n * 0.7;
    C.anims.push((dt) => { puff -= dt; if (puff <= 0 && s.state === 0) { puff = 2.4; C.fx.dust(top.clone(), 0.7); } });
  }
  // --- behind the gate
  {
    const { s, g } = house(C, 'north-star-hotel', { x: -74, z: -88, w: 44, d: 36, nx: 6, nz: 5, levels: 13, style: STYLE.CASINO, color: 0x283a66 });
    snowCap(C, g);
    cornerNeon(C, s, g, GOLD);
    for (const j of [4, 8, 12]) floorBand(C, s, g, j, j === 8 ? RED : GREEN);
    lightsAll(C, g);
    rooftopSign(C, s, g, '+z', { text: 'NORTH STAR HOTEL', sub: 'HEATED DOG BEDS', color: '#ffd24a', w: 42, h: 11 });
  }
  {
    const { s, g } = house(C, 'naughty-nice', { x: 74, z: -88, w: 44, d: 36, nx: 6, nz: 5, levels: 11, style: STYLE.GLASS, color: 0x3a6a78 });
    snowCap(C, g);
    cornerNeon(C, s, g, RED);
    floorBand(C, s, g, 10, WHITE, { boost: 1 });
    lightsAll(C, g);
    rooftopSign(C, s, g, '+z', { text: 'NAUGHTY OR NICE', sub: 'BUREAU OF BEHAVIOR', color: '#ff4a58', w: 42, h: 11 });
  }
  // --- around the pond
  gingerbread(C, 'cocoa-cabin', -66, 82, { w: 34, d: 30, levels: 4, roof: 13, trim: GREEN });
  gingerbread(C, 'cookie-bakery', 66, 82, { w: 34, d: 30, levels: 4, roof: 13, trim: RED, color: 0xb06a30 });
  gingerbread(C, 'ginger-w', -104, 108, { w: 22, d: 22, levels: 3, roof: 10 });
  gingerbread(C, 'ginger-e', 104, 108, { w: 22, d: 22, levels: 3, roof: 10, trim: GOLD });
  gingerbread(C, 'ginger-w2', -106, 64, { w: 20, d: 20, levels: 3, roof: 9, ridge: 'x', trim: GOLD });
  gingerbread(C, 'ginger-e2', 106, 64, { w: 20, d: 20, levels: 3, roof: 9, ridge: 'x', trim: GREEN });

  // --- the outskirts
  {
    const { s, g } = house(C, 'reindeer-stables', { x: -184, z: -54, w: 66, d: 34, nx: 9, nz: 5, levels: 3, style: STYLE.BRICK, color: 0x7a3a24, hp: 16 });
    snowRoof(C, g, 14, { ridge: 'x', wall: 0x6a3020 });
    lightsAll(C, g);
    marquee(C, s, g, '+z', { text: 'REINDEER PARKING', sub: 'NINE STALLS. ONE GLOWS.', color: '#ff4a50', glowKey: 'stable' });
  }
  {
    const { s, g } = house(C, 'mail-room', { x: 184, z: -54, w: 60, d: 40, nx: 8, nz: 6, levels: 6, style: STYLE.STUCCO, color: 0x4a7a5a });
    snowCap(C, g);
    lightsAll(C, g);
    cornerNeon(C, s, g, GREEN);
    rooftopSign(C, s, g, '+z', { text: 'LETTERS TO SANTA', sub: 'PAW PRINTS ACCEPTED', color: '#36e070', w: 44, h: 11 });
  }
  for (const [n, x, z, lv, color, neon] of [[1, -186, 82, 9, 0x6a3a5a, RED], [2, 186, 82, 10, 0x3a4a7a, ICE], [3, -70, -186, 10, 0x7a3434, GOLD], [4, 0, -190, 7, 0x2c5a4a, RED], [5, 74, -186, 12, 0x33457a, GREEN], [6, -186, -186, 7, 0x4a3a6a, ICE], [7, 186, -186, 8, 0x6a4a34, GOLD]]) {
    const { s, g } = house(C, `elf-flats-${n}`, { x, z, w: 40, d: 38, nx: 6, nz: 5, levels: lv, style: n % 2 ? STYLE.BRICK : STYLE.STUCCO, color });
    snowCap(C, g);
    cornerNeon(C, s, g, neon);
    lightsAll(C, g);
    if (n === 1) rooftopSign(C, s, g, '+x', { text: 'ELF APARTMENTS', sub: 'LOW CEILINGS', color: '#ff5a68', w: 34, h: 10 });
    if (n === 5) rooftopSign(C, s, g, '+z', { text: 'SNOW GLOBE THEATER', color: '#36e070', w: 36, h: 8 });
  }
  igloo(C, 'igloo-1', -60, 190, 17);
  igloo(C, 'igloo-2', -20, 200, 13);
  igloo(C, 'igloo-3', 24, 186, 18);
  gingerbread(C, 'ginger-s', 74, 190, { w: 28, d: 26, levels: 4, roof: 12 });
  gingerbread(C, 'ginger-sw', -186, 190, { w: 30, d: 28, levels: 4, roof: 12, trim: GREEN });
  gingerbread(C, 'ginger-se', 186, 190, { w: 30, d: 28, levels: 4, roof: 12, trim: GOLD });

  // --- street furniture
  const lampList = [];
  for (const x of [-56, -28, 28, 56]) lampList.push([x, 21, x < 0 ? 0 : Math.PI]);
  for (const x of [-212, -170, -92, -46, 46, 92, 170, 212]) lampList.push([x, -124, x < 0 ? 0 : Math.PI], [x, 124, x < 0 ? 0 : Math.PI]);
  for (const z of [-96, 60, 96]) lampList.push([-112, z, 0], [112, z, Math.PI]);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.39; lampList.push([Math.cos(a) * 36, 86 + Math.sin(a) * 34, Math.atan2(Math.sin(a), -Math.cos(a))]); }
  lamps(C, lampList, { kind: 'candylamp', radius: 14, alpha: 0.6 });

  const r = C.rand;
  const boxes = [0xd81c30, 0x209a50, 0x2a62d8, 0x8a34c0, 0xe87a20, 0xf0f0f8];
  // a heap of presents round the tree, and strays everywhere worth throwing
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; C.props.add('present', Math.sin(a) * (28 + (i % 2) * 5), TREE_Z + Math.cos(a) * (27 + (i % 2) * 5), { yaw: r() * 3, color: boxes[i % 6] }); }
  for (const [x, z] of [[-50, -38], [50, -36], [-54, 10], [54, 12], [-24, 28], [26, 27], [-44, -20], [46, -4], [-16, -40], [18, -38], [-94, 30], [94, 31]]) C.props.add('present', x, z, { yaw: r() * 3, color: r.pick(boxes) });
  for (const [x, z, yaw] of [[-48, 16, 0.6], [48, 18, -0.6], [-40, 62, 0.7], [40, 60, -0.8], [-20, 126, 0], [22, 126, 0], [-150, 20, 1], [150, 22, -1], [-110, -118, 0.4], [112, -118, -0.4]]) C.props.add('snowman', x, z, { yaw });
  for (const [x, z, yaw, color] of [[-52, -6, 0.4, 0xd01a2c], [55, -18, -0.5, 0x209a50], [-146, -26, 0, 0xd01a2c], [-160, -30, 0.2, 0x2a62d8], [150, -26, 0.3, 0xd01a2c]]) C.props.add('sleigh', x, z, { yaw, color });
  for (let i = 0; i < (C.low ? 60 : 130); i++) {
    const x = r.range(-300, 300), z = r.range(-300, 300);
    const road = (v, list, w) => list.some((a) => Math.abs(v - a) < w);
    if (Math.abs(x) < 126 && z > -128 && z < 126) continue;
    if (road(x, [-128, 128, -244, 244], 18) || road(z, [-232, -140, 38, 140, 242], 18)) continue;
    if (C.sys.list.some((s) => x > s.aabb.minX - 6 && x < s.aabb.maxX + 6 && z > s.aabb.minZ - 6 && z < s.aabb.maxZ + 6)) continue;
    C.props.add('snowpine', x, z, { yaw: r() * 6 });
  }
  for (const x of [-116, -112, -36, 36, 112, 116]) C.props.add('snowpine', x, x % 3 ? -60 : -66, {});
  for (const [x, z] of [[-60, 21], [61, 22], [-42, 118], [42, 118], [-44, 54], [44, 54]]) C.props.add('snowpine', x, z, {});

  // --- traffic: the toy train loops past the square, sleighs do deliveries
  const move = (kind, axis, at, pos, dir, speed, color) => {
    const p = C.props.add(kind, axis === 'z' ? at : pos, axis === 'z' ? pos : at, { color });
    C.props.drive(p, { axis, at, from: -270, to: 270, dir, speed });
  };
  move('toytrain', 'x', 38, -60, 1, 13, 0xd01a2c);
  [0x209a50, 0x2a62d8, 0xe8a020, 0x8a34c0].forEach((c, i) => move('toywagon', 'x', 38, -71 - i * 9.4, 1, 13, c));
  move('toytrain', 'x', -140, 110, -1, 12, 0x209a50);
  [0xd01a2c, 0xe8a020, 0x2a62d8].forEach((c, i) => move('toywagon', 'x', -140, 121 + i * 9.4, -1, 12, c));
  move('sleigh', 'z', -134, -120, 1, 18, 0xd01a2c);
  move('sleigh', 'z', -122, 90, -1, 16, 0x209a50);
  move('sleigh', 'z', 122, 40, 1, 17, 0x2a62d8);
  move('sleigh', 'z', 134, 160, -1, 19, 0xd01a2c);
  move('sleigh', 'x', 146, -20, 1, 15, 0xe8a020);

  // --- cottages out on the ice, then the hills
  const far = [];
  for (let i = 0; i < (C.low ? 50 : 150); i++) {
    const a = r() * Math.PI * 2, d = r.range(345, 500), h = r.range(6, 15);
    far.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, y: 0, w: r.range(9, 16), d: r.range(9, 16), h, color: r.pick([0x7a3a34, 0x6a5038, 0x3a4a6a, 0x4a6a58]), style: r.pick([STYLE.BRICK, STYLE.STUCCO]) });
  }
  backdrop(C, far);
  const cap = new THREE.InstancedMesh(new THREE.ConeGeometry(0.78, 1, 4).rotateY(Math.PI / 4), new THREE.MeshStandardMaterial({ color: SNOW, roughness: 1 }), far.length);
  const m4 = new THREE.Matrix4();
  far.forEach((b, i) => cap.setMatrixAt(i, m4.makeScale(b.w, b.h * 0.7, b.d).setPosition(b.x, b.h * 1.35, b.z)));
  // a flat sheet with a square hole that the detailed ground fills
  const sheet = new THREE.Shape([[-900, -900], [900, -900], [900, 900], [-900, 900]].map(([x, y]) => new THREE.Vector2(x, y)));
  const E = GROUND_EXTENT - 1;
  sheet.holes.push(new THREE.Path([[-E, -E], [-E, E], [E, E], [E, -E]].map(([x, y]) => new THREE.Vector2(x, y))));
  const apron = new THREE.Mesh(new THREE.ShapeGeometry(sheet).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xaebedb, roughness: 1 }));
  apron.position.y = -0.05;

  const peaks = mountainRing({
    radius: 660, depth: 220, seed: 25,
    heightAt: (a) => 120 + 70 * Math.max(0, -Math.cos(a)) + 34 * Math.sin(a * 4 + 1) * Math.sin(a * 3),
    rock: 0x24386a, rockHi: 0x5a78b4, snow: 0xb4c8f0, snowLine: 70, haze: 0x2c5a80, hazeAmount: 0.8,
  });
  const drifts = mountainRing({
    radius: 520, depth: 110, seed: 12, rows: 5, heightAt: (a) => 26 + 12 * Math.sin(a * 3) + 8 * Math.sin(a * 8 + 2),
    rock: 0x7a92c0, rockHi: 0xa0b4dc, haze: 0x7088b4, hazeAmount: 0.5,
  });
  C.group.add(cap, apron, peaks, drifts);
  for (const m of [cap, apron, peaks, drifts]) C.disposables.push(m.geometry, m.material);
  weather(C);
  sleighTeam(C);

  return {
    xs: samples(-GROUND_EXTENT, GROUND_EXTENT, 40),
    zs: samples(-GROUND_EXTENT, GROUND_EXTENT, 40),
    groundHeight: () => 0,
    isWater: null,
    apron: false,
    spawns: [new THREE.Vector3(-35, 0, -10), new THREE.Vector3(35, 0, -10), new THREE.Vector3(0, 0, -36), new THREE.Vector3(0, 0, 20)],
    preview(t, position, target) {
      const a = Math.sin(t * 0.085) * 0.75;
      const d = 146 + 30 * Math.sin(t * 0.06 + 1);
      position.set(Math.sin(a) * d, 44 + 26 * (0.5 - 0.5 * Math.cos(t * 0.11)), -60 + Math.cos(a) * d);
      target.set(Math.sin(t * 0.05) * 8, 36, -66);
    },
    theme: {
      night: true,
      uNight: 1,
      skyTop: 0x020716, skyMid: 0x0c2248, skyHor: 0x2a5478, skyLow: 0x14284a,
      moonDir: new THREE.Vector3(0.5, 0.42, -0.76),
      glintDir: new THREE.Vector3(0.5, 0.42, -0.76), glint: 0x9cc0ff,
      fog: [0x274a70, 300, 1300],
      hemi: [0x8fb0ff, 0x4a5a88, 0.95],
      sun: { color: 0xc4d8ff, intensity: 1.6, dir: new THREE.Vector3(-0.42, 0.74, 0.52) },
      rim: { color: 0x58ffc0, intensity: 0.6, dir: new THREE.Vector3(0.5, 0.4, -0.75) },
      fill: { color: 0xffa860, intensity: 0.55, dir: new THREE.Vector3(-0.8, 0.24, 0.3) },
      points: [[0, 34, -66, 0xffc060, 0.8, 120], [-52, 16, -8, 0xff7050, 0.5, 90], [52, 16, -8, 0x70d8ff, 0.5, 90]],
      groundLight: 0.5,
    },
  };
}
