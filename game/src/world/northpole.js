// The North Pole on Christmas Eve: the big tree, the workshop, the toy factory, candy-cane gates and a
// gingerbread town, with falling snow, northern lights and a sleigh doing laps overhead.
import * as THREE from 'three';
import { Geo, makeCanvas, canvasTexture, rng } from './util.js';
import { samples, GROUND_EXTENT } from './ground.js';
import { mountainRing } from './sky.js';
import { patchParts, SIDES, piece, eachWall, crown, cornice, belt, ribs, shops, balconies, edges, band, strut } from './parts.js';
import { massing, tier } from './structures.js';
import { neonText, signPanel, tagPart } from './decor.js';
import {
  STYLE, ANIM, faceCells, facePos, cornerNeon, floorBand, marquee, photoBoard, rooftopSign, lamps, backdrop, PHOTOS,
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

/** Snow lying on every open roof block, terraces included, with a soft overhang and icicles. */
function snowCap(C, g, h = 1.5) {
  const over = 1.15;
  for (let j = 0; j < g.levels; j++) for (let i = 0; i < g.nx; i++) for (let k = 0; k < g.nz; k++) {
    const c = g.at(i, j, k);
    if (!c || !(c.faces & 4)) continue;
    const e = (bit) => (c.faces & bit ? over : 0);
    C.sys.trim('box', {
      x: c.x + (e(1) - e(2)) / 2, z: c.z + (e(16) - e(32)) / 2, y: c.y + c.hy + h / 2 - 0.2, sx: g.sx + e(1) + e(2), sy: h, sz: g.sz + e(16) + e(32), color: SNOW, cell: c,
    });
  }
  eachWall(g, SIDES, 0, g.levels - 1, (c, w) => {
    if (c.faces & 4) piece(C, 'icing', { x: w.x + w.nx * 0.95, y: w.top - 0.2, z: w.z + w.nz * 0.95, yaw: w.yaw, sx: w.w, sy: 0.9 + ((w.i * 7) % 5) * 0.12, sz: 0.5, color: 0xe6f0ff, cell: c });
  });
}

/** Snow blown up against the foot of a building. */
function snowBanks(C, g, faces = SIDES, seed = 1) {
  if (C.low) return;
  const r = rng(seed * 31 + 5);
  eachWall(g, faces, 0, 0, (c, w) => {
    if (r() < 0.45) return;
    const s = 8 + r() * 8, t = (r() - 0.5) * w.w;
    piece(C, 'drift', { x: w.x + w.nx * 0.6 + Math.abs(w.nz) * t, y: -0.1, z: w.z + w.nz * 0.6 + Math.abs(w.nx) * t, yaw: w.yaw + (r() - 0.5) * 0.6, sx: s, sy: 1.2 + r() * 1.8, sz: s * (0.6 + r() * 0.3), color: 0xdce8fc });
  });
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
/** Fairy lights along the edge of every terrace of a stepped building. */
const lightTiers = (C, tiers) => { for (const t of tiers) lightsAll(C, t); };

/** A brick chimney with a snow collar, standing on roof block (i, k). */
function chimney(C, g, i, k, h, r = 3.4) {
  const c = g.at(i, g.levels - 1, k);
  const y = c.y + c.hy;
  C.sys.trim('box', { x: c.x, y: y + h / 2, z: c.z, sx: r, sy: h, sz: r, color: 0x8a3a30, cell: c });
  C.sys.trim('box', { x: c.x, y: y + h + 0.4, z: c.z, sx: r + 0.9, sy: 1, sz: r + 0.9, color: SNOW, cell: c });
  if (C.low) return;
  C.sys.trim('box', { x: c.x, y: y + h - 0.9, z: c.z, sx: r + 0.7, sy: 0.7, sz: r + 0.7, color: 0xa04a3c, cell: c });
  for (const o of [-0.24, 0.24]) C.sys.trim('cyl', { x: c.x + o * r, y: y + h + 1.7, z: c.z, sx: r * 0.34, sy: 2, sz: r * 0.34, color: 0xb0583c, cell: c });
}

/** A free-standing striped candy-cane column made of breakable blocks. */
function candyPole(C, s, x, z, levels, size = 4.4, key = '') {
  const cells = [];
  for (let j = 0; j < levels; j++) {
    const c = s.cell(x, (j + 0.5) * 4.5, z, size, 4.5, size, {
      level: j, col: `pole${key}`, hp: 28, color: new THREE.Color(j % 2 ? 0xf4f6ff : 0xd01a2c), style: STYLE.STONE, faces: j === levels - 1 ? 63 - 8 : 51,
    });
    if (j) c.down.push(cells[j - 1].i);
    piece(C, 'cane', { x, y: c.y, z, sx: size * 1.36, sy: 4.5, sz: size * 1.36, cell: c });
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
      C.sys.trim('pyramid', { x: bx, y: c.y - H * 0.18, z: bz, sx: arc * 0.95, sy: H * 1.15, sz: C.low ? 3.4 : 2.2, yaw: ang, color: greens[(a + j) % 4], cell: c });
      for (const [da, dy, len] of [[-0.1, 0.42, 4.6], [0.12, 0.02, 5.4]]) {
        const t = da + Math.sin(a * 5.1 + j * 2.3) * 0.05, [px, pz] = at(R - 1.4, t), size = len * (0.62 + R / 48);
        piece(C, 'bough', { x: px, y: c.y + H * dy, z: pz, yaw: ang + t * 1.5, sx: arc * 1.25, sy: size * 0.9, sz: size, color: greens[(a * 3 + j) % 4], cell: c });
      }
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
        C.sys.trim('bulb', { x: ox, y: c.y - H * 0.35, z: oz, sx: 2.7, sy: 2.7, sz: 2.7, color: [0xd81c30, 0xe8b430, 0x3a78e0][(a + j) % 3], boost: 0.85, cell: c });
        C.sys.trim('box', { x: ox, y: c.y - H * 0.35 + 1.5, z: oz, sx: 0.7, sy: 0.6, sz: 0.7, color: 0xe8c36a, cell: c });
      }
    }
  }
  // a striped tub with gold hoops
  {
    const cell = ring.core[0];
    C.sys.trim('cyl', { x: X, y: 1.7, z: Z, sx: 19, sy: 3.4, sz: 19, color: 0xa81c2c, cell });
    for (const y of [0.4, 3.3]) C.sys.trim('cyl', { x: X, y, z: Z, sx: 19.8, sy: 0.7, sz: 19.8, color: 0xe0a838, cell });
    C.sys.trim('cyl', { x: X, y: 3.5, z: Z, sx: 18, sy: 0.7, sz: 18, color: SNOW, cell });
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      C.sys.trim('box', { x: X + Math.sin(a) * 9.4, y: 1.8, z: Z + Math.cos(a) * 9.4, yaw: a, sx: 1.5, sy: 2.5, sz: 0.5, color: 0xf4f6ff, cell });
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
    mesh.position.set(X, N * H + 6.6, Z);
    mesh.scale.setScalar(1.3);
    return mesh;
  }, { halfH: 1.4, color: GOLD });
  // sparkle round the star
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + ((i + 0.5) / 5) * Math.PI, d = i % 2 ? 11.4 : 8;
    C.sys.trim('bulb', { x: X + Math.cos(a) * d, y: N * H + 6.6 + Math.sin(a) * d, z: Z, sx: 1.1, sy: 1.1, sz: 1.1, color: 0xfff0b0, boost: 2, cell: ring.core[N - 1], anim: [ANIM.TWINKLE, i * 0.7, 1] });
  }
}

function gate(C) {
  // two giant candy canes holding up the NORTH POLE sign
  const s = C.sys.create('candy-gate', { x: 0, z: GATE_Z, maxCant: 4, levelFrac: 0.3, collapseFrac: 0.4, climbable: false });
  const tips = [];
  for (const side of [-1, 1]) {
    const leg = candyPole(C, s, side * 34, GATE_Z, 9, 4.6, side);
    // brick footing, gold collars and a red bow
    const x = side * 34;
    C.sys.trim('box', { x, y: 1.4, z: GATE_Z, sx: 8.4, sy: 2.8, sz: 8.4, color: 0x8a3a30, cell: leg[0] });
    C.sys.trim('box', { x, y: 3.1, z: GATE_Z, sx: 9.2, sy: 1, sz: 9.2, color: SNOW, cell: leg[0] });
    for (const j of [3, 8]) C.sys.trim('cyl', { x, y: j * 4.5, z: GATE_Z, sx: 6.7, sy: 0.9, sz: 6.7, color: 0xe0a838, cell: leg[j] });
    for (const f of [-1, 1]) {
      const z = GATE_Z + f * 3.3;
      for (const o of [-1, 1]) {
        C.sys.trim('gable', { x: x + o * 0.4, y: 14.2, z, rz: o * Math.PI / 2, sx: 3.4, sy: 3.6, sz: 0.9, color: 0xe01c30, cell: leg[3] });
        C.sys.trim('box', { x: x + o * 1.1, y: 11.6, z, rz: o * 0.35, sx: 1.2, sy: 4, sz: 0.5, color: 0xc01426, cell: leg[2] });
      }
      C.sys.trim('box', { x, y: 14.2, z: z + f * 0.2, sx: 1.5, sy: 1.7, sz: 1, color: 0xffd24a, cell: leg[3] });
    }
    for (const [dx, dz, w] of [[4, 3, 14], [-6, -2, 12], [1, -6, 13], [-3, 5, 11]]) piece(C, 'drift', { x: x + dx, y: -0.1, z: GATE_Z + dz, yaw: dx, sx: w, sy: 1.8, sz: w * 0.7, color: 0xdce8fc });
    let prev = leg[8];
    for (let i = 1; i <= 7; i++) {
      const a = (i / 7) * Math.PI;
      const c = s.cell(side * (25.5 + 8.5 * Math.cos(a)), 40.5 + 8.5 * Math.sin(a), GATE_Z, 4.5, 4.4, 4.5, {
        level: 9, col: `hook${side}${i}`, hp: 24, color: new THREE.Color(i % 2 ? 0xd01a2c : 0xf4f6ff), style: STYLE.STONE, grounded: false,
        q: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), side * a),
      });
      if (i === 1) c.down.push(prev.i);
      piece(C, 'cane', { x: c.x, y: c.y, z: GATE_Z, q: c.q, sx: i % 2 ? 6.3 : 6.1, sy: i % 2 ? 4.9 : 5.3, sz: i % 2 ? 6.3 : 6.1, cell: c });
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
  const rows = s.dome({
    x, z, radius: R, bands: L, size: R * 0.4, thick: R * 0.16, style: STYLE.STONE, hp: 18, open: 0.2, lap: 1.18, color: 0xcfe2fa,
    colorFn: (i, b) => ((i + b) % 2 ? 0xdceafd : 0xb4ceee),
  });
  // packed snow inside
  let prev = null;
  for (let j = 0; j < L; j++) {
    const w = R * Math.sqrt(1 - ((j + 0.7) / L) ** 2) * 1.1;
    const c = s.cell(x, (j + 0.5) * H, z, w, H, w, { level: j, col: 'core', hp: 25, color: new THREE.Color(0x9ab4d4), style: STYLE.STONE, faces: j === L - 1 ? 4 : 0 });
    if (prev) c.down.push(prev.i);
    for (const p of rows[j]) { p.lat.push(c.i); c.lat.push(p.i); }
    prev = c;
  }
  const cap = s.cell(x, (R - 1) * 0.985, z, R * 0.52, R * 0.14, R * 0.52, { level: L, col: 'cap', hp: 18, color: new THREE.Color(0xe8f2ff), style: STYLE.STONE, grounded: false });
  cap.down.push(prev.i, ...rows[L - 1].map((c) => c.i));
  // the way in, towards the pond: a round tunnel with a snow lip and a warm glow
  const door = rows[0][rows[0].length >> 1], T = R * 0.62;
  for (const [d, w, col] of [[0.16, 1, 0xc4d8f4], [0.42, 1.12, 0xe4eeff]]) C.sys.trim('cyl', { x, y: T * 0.12, z: z - R * (0.86 + d), rx: Math.PI / 2, sx: T * w, sy: R * 0.3, sz: T * w, color: col, cell: door });
  C.sys.trim('cyl', { x, y: T * 0.1, z: z - R * 1.44, rx: Math.PI / 2, sx: T * 0.82, sy: 0.3, sz: T * 0.82, color: 0x2a2230, cell: door });
  C.sys.trim('neon', { x, y: T * 0.22, z: z - R * 1.46, sx: T * 0.42, sy: T * 0.5, sz: 0.2, color: 0xffa850, boost: 1.15, cell: door });
  C.sys.trim('cyl', { x: x + R * 0.2, y: R * 1.02, z: z - R * 0.2, sx: 1.6, sy: 5, sz: 1.6, color: 0x5a5e6a, cell: prev });
  C.sys.trim('cone', { x: x + R * 0.2, y: R * 1.02 + 3, z: z - R * 0.2, sx: 2.8, sy: 1.3, sz: 2.8, color: SNOW, cell: prev });
  for (let i = 0; i < 6; i++) { const a = Math.PI + 0.8 + i * 0.95; piece(C, 'drift', { x: x + Math.sin(a) * R, y: -0.1, z: z + Math.cos(a) * R, yaw: a, sx: R, sy: 2.4 + (i % 3) * 0.6, sz: R * 0.6, color: 0xdce8fc }); }
  C.painter.glow(x, z - R * 1.6, R, 0xffc070, 0.6);
}

const SWEETS = [0xff4a68, 0x46d878, 0xffc838, 0x58b0ff, 0xc070ff];

function gingerbread(C, name, x, z, o = {}) {
  const { w = 24, d = 24, levels = 4, roof = 11, ridge = 'z', trim = RED } = o;
  const { s, g } = house(C, name, { x, z, w, d, nx: 4, nz: 4, levels, style: STYLE.VICTORIAN, color: o.color ?? 0xa8602c, hp: 16 });
  snowRoof(C, g, roof, { ridge, wall: 0xb86a34 });
  cornerNeon(C, s, g, 0xffffff, { boost: 0.75, thick: 1.2, from: 0, anim: [ANIM.STEADY, 0, 0] });
  floorBand(C, s, g, 0, trim, { yOff: 0.5, boost: 0.9 });
  lightsAll(C, g);
  chimney(C, g, 3, 1, roof * 0.95);
  if (!C.low) {
    const top = g.height, along = ridge === 'z', eaves = along ? ['+x', '-x'] : ['+z', '-z'], ends = along ? ['+z', '-z'] : ['+x', '-x'];
    // icing drips from the eaves and runs in a wave under the windows
    eachWall(g, eaves, levels - 1, levels - 1, (c, v) => piece(C, 'icing', { x: v.x + v.nx * 1.5, y: top + 0.25, z: v.z + v.nz * 1.5, yaw: v.yaw, sx: v.w * 1.02, sy: 1.5, sz: 1.1, color: 0xffffff, cell: c }));
    eachWall(g, SIDES, 1, 1, (c, v) => piece(C, 'icing', { x: v.x + v.nx * 0.3, y: v.top, z: v.z + v.nz * 0.3, yaw: v.yaw, sx: v.w, sy: 0.7, sz: 0.8, color: 0xffffff, cell: c }));
    // both gable ends: icing up the slopes with sweets pressed into it, and a round window
    const half = ((along ? w : d) + 3.4) / 2;
    for (const face of ends) {
      const p = facePos(g, face), out = 1.75, P = (t, y) => (along ? [x + t, y, p.z + p.nz * out] : [p.x + p.nx * out, y, z + t]);
      const cells = faceCells(g, face, levels - 1, levels - 1);
      for (const sd of [-1, 1]) {
        const cell = cells[sd < 0 ? 1 : 2];
        strut(C, 'box', P(sd * half, top + 0.2), P(0, top + roof), 0.9, { color: 0xffffff, cell });
        for (let i = 0; i < 4; i++) {
          const t = (i + 0.6) / 4.4, [bx, by, bz] = P(sd * half * (1 - t), top + roof * t + 0.3);
          C.sys.trim('bulb', { x: bx + p.nx * 0.5, y: by, z: bz + p.nz * 0.5, sx: 1.5, sy: 1.5, sz: 1.5, color: SWEETS[(i + (sd > 0 ? 2 : 0)) % 5], boost: 0.9, cell });
        }
      }
      const [wx, wy, wz] = P(0, top + roof * 0.34), rx = Math.PI / 2;
      C.sys.trim('cyl', { x: wx - p.nx * 0.9, y: wy, z: wz - p.nz * 0.9, yaw: p.yaw, rx, sx: roof * 0.36, sy: 0.5, sz: roof * 0.36, color: 0xffffff, cell: cells[1] });
      C.sys.trim('neon', { x: wx - p.nx * 0.6, y: wy, z: wz - p.nz * 0.6, yaw: p.yaw, sx: roof * 0.2, sy: roof * 0.2, sz: 0.2, color: 0xffb858, boost: 1.1, cell: cells[1] });
      // front door between two little candy canes
      const door = faceCells(g, face, 0, 0)[1], D = (t, y, e) => (along ? { x: x + t, y, z: p.z + p.nz * e } : { x: p.x + p.nx * e, y, z: z + t });
      C.sys.trim('box', { ...D(0, 2.4, 0.2), yaw: p.yaw, sx: 4.4, sy: 4.8, sz: 0.6, color: 0xffffff, cell: door });
      C.sys.trim('box', { ...D(0, 2.2, 0.4), yaw: p.yaw, sx: 3.2, sy: 4.2, sz: 0.6, color: trim === GREEN ? 0x1f7a44 : 0xa01c2c, cell: door });
      C.sys.trim('bulb', { ...D(0.9, 2.2, 0.8), sx: 0.6, sy: 0.6, sz: 0.6, color: GOLD, boost: 1.2, cell: door });
      for (const t of [-3.3, 3.3]) {
        for (const y of [1.2, 3.6]) piece(C, 'cane', { ...D(t, y, 0.9), sx: 1, sy: 2.4, sz: 1, cell: door });
        C.sys.trim('bulb', { ...D(t, 5.3, 0.9), sx: 1.5, sy: 1.5, sz: 1.5, color: SWEETS[t > 0 ? 2 : 0], boost: 1, cell: door });
      }
    }
    // gumdrops along the ridge
    for (let i = 0; i < 4; i++) {
      const c = along ? g.at(2, levels - 1, i) : g.at(i, levels - 1, 2);
      C.sys.trim('cone', { x: along ? x : c.x, y: top + roof + 0.7, z: along ? c.z : z, sx: 2.4, sy: 2.6, sz: 2.4, color: SWEETS[(i + levels) % 5], cell: c });
    }
    snowBanks(C, g, eaves, Math.abs(x * 3 + z) | 0);
  }
  C.painter.glow(x, z, w * 0.95, 0xffb060, 0.4);
  return { s, g };
}

// ---------------------------------------------------------------------------- sleigh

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
    // timber frame with braces, a lit shop window at each end
    const oak = 0x4a2414, cream = 0xf0e0c0, X = g.x, Z = g.z, top = g.height;
    ribs(C, g, oak, { from: 1, w: 0.8, out: 0.6 });
    belt(C, g, [0, 1, 3], oak, { h: 0.8, out: 0.7 });
    if (!C.low) eachWall(g, ['+z', '-z', '-x', '+x'], 4, 4, (c, w) => {
      const a = w.i % 2 ? 1 : -1, tx = w.nz ? w.w / 2 : 0, tz = w.nz ? 0 : w.w / 2;
      strut(C, 'box', [w.x - tx * a + w.nx * 0.2, w.bottom, w.z - tz * a + w.nz * 0.2], [w.x + tx * a + w.nx * 0.2, w.top, w.z + tz * a + w.nz * 0.2], 0.6, { color: oak, cell: c });
    });
    shops(C, g, ['+z', '-z'], { color: 0x1f6a3c, awnings: [0xc81c30, 0x1f8a48], seed: 51 });
    // cross gable over the marquee, dormers either side of it
    const slope = (y) => 21.7 * (1 - y / 17);
    for (const [dz, w, h, y0, k] of [[0, 15, 10, 0, 3], [-15.5, 6.4, 4, 3, 1], [15.5, 6.4, 4, 3, 5]]) {
      const c = g.at(4, 5, k), out = slope(y0) + (dz ? 0.4 : 0.2), len = dz ? 8 : 16, bh = dz ? 3.4 : 0;
      if (bh) C.sys.trim('box', { x: X + out - len / 2, y: top + y0 + bh / 2, z: Z + dz, sx: len, sy: bh, sz: w - 1.2, color: 0xa02c2c, cell: c });
      C.sys.trim('gable', { x: X + out - len / 2 + 0.6, y: top + y0 + bh, z: Z + dz, yaw: Math.PI / 2, sx: w, sy: h, sz: len, color: SNOW, cell: c });
      C.sys.trim('gable', { x: X + out + 0.7, y: top + y0 + bh + 0.1, z: Z + dz, yaw: Math.PI / 2, sx: w * 0.84, sy: h * 0.82, sz: 0.4, color: cream, cell: c });
      C.sys.trim('neon', { x: X + out + (dz ? 0.1 : 1), y: top + y0 + (bh ? bh / 2 : 3), z: Z + dz, sx: 0.3, sy: bh ? 2.2 : 3.4, sz: bh ? 2.6 : 3.4, color: 0xffb858, boost: 1.1, cell: c });
      if (!C.low) for (const o of [-1, 1]) strut(C, 'box', [X + out + 1, top + y0 + bh, Z + dz + o * w / 2], [X + out + 1, top + y0 + bh + h, Z + dz], 0.7, { color: 0xc81c30, cell: c });
    }
    // bell cupola on the ridge
    {
      const c = g.at(3, 5, 4), y = top + 16, z = Z + 7;
      C.sys.trim('box', { x: X, y: y + 1, z, sx: 6, sy: 4, sz: 6, color: 0xa02c2c, cell: c });
      C.sys.trim('box', { x: X, y: y + 3.2, z, sx: 7, sy: 0.7, sz: 7, color: SNOW, cell: c });
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) C.sys.trim('box', { x: X + a * 2.4, y: y + 5.4, z: z + b * 2.4, sx: 0.7, sy: 4, sz: 0.7, color: cream, cell: c });
      C.sys.trim('cone', { x: X, y: y + 5.6, z, sx: 3, sy: 3, sz: 3, color: 0xe0a838, cell: c });
      C.sys.trim('pyramid', { x: X, y: y + 9.6, z, sx: 7.6, sy: 4.6, sz: 7.6, color: SNOW, cell: c });
      C.sys.trim('bulb', { x: X, y: y + 12.6, z, sx: 1.8, sy: 1.8, sz: 1.8, color: GOLD, boost: 1.6, cell: c, anim: [ANIM.PULSE, 0, 0.8] });
    }
    // candy canes hold up the corners of the front
    for (const k of [0, 6]) for (let j = 0; j < 3; j++) {
      const c = g.at(5, j, k);
      piece(C, 'cane', { x: X + 21.2, y: c.y, z: Z + (k ? 25.2 : -25.2), sx: 2.4, sy: 4.5, sz: 2.4, cell: c });
    }
    snowBanks(C, g, ['-x', '+z', '-z'], 3);
    marquee(C, s, g, '+x', { text: "SANTA'S WORKSHOP", sub: 'ELVES ONLY. PETS WELCOME.', color: '#ff4a50', glowKey: 'shop' });
    photoBoard(C, s, faceCells(g, '+x', 3, 5), PHOTOS.shiloh, { x: -66, y: 21, z: -22, w: 13, h: 13, yaw: Math.PI / 2, border: '#ff8ac8', caption: 'VERY NICE LIST' });
    photoBoard(C, s, faceCells(g, '+x', 3, 5), PHOTOS.kitty, { x: -66, y: 21, z: -2, w: 13, h: 13, yaw: Math.PI / 2, border: '#36e070', caption: 'NAUGHTY LIST' });
  }
  // --- the toy factory, east side, with candy-striped stacks
  {
    const { s, g } = house(C, 'toy-factory', { x: 88, z: -12, w: 40, d: 48, nx: 6, nz: 7, levels: 8, style: STYLE.BRICK, color: 0x2c6a8a });
    snowCap(C, g);
    if (!C.low) crown(C, g, 0xd8e4f8, { size: 0.8 });
    ribs(C, g, 0x5a9ab8, { from: 0, w: 1, out: 0.7 });
    belt(C, g, [2, 5], 0xd8e4f8, { h: 0.7, out: 0.9 });
    shops(C, g, ['+z', '-z'], { color: 0xc02a3a, awnings: [0xe8a820, 0x2a62d8], seed: 52 });
    cornerNeon(C, s, g, ICE, { chase: true });
    floorBand(C, s, g, 6, GOLD);
    lightsAll(C, g, 7);
    // sawtooth roof: snow on one side, workshop light on the other
    for (let i = 2; i < 6; i++) for (const k of [1, 3, 5]) {
      const c = g.at(i, 7, k), y = g.height + 1.1;
      C.sys.trim('gable', { x: c.x, y, z: c.z, yaw: Math.PI / 2, sx: 13.2, sy: 5.6, sz: g.sx + 0.04, color: SNOW, cell: c });
      if (!C.low) for (const o of [-2.1, 0, 2.1]) strut(C, 'neon', [c.x + o, y + 1.3, c.z + 5.5], [c.x + o, y + 4.3, c.z + 2.0], 0.3, { sx: 1.5, color: 0xffb458, boost: 0.62, cell: c });
    }
    // a tumble of toy blocks beside the sign
    {
      const c = g.at(1, 7, 6), y = g.height + 1.2;
      [[0, 3, 0, 6, 0xe03040, 0.3], [-1.6, 8.4, 0.4, 4.8, 0x36c060, -0.35], [0.6, 12.6, 0, 3.6, 0xffc030, 0.5]].forEach(([dx, dy, dz, w, col, yaw]) => {
        C.sys.trim('box', { x: c.x + dx, y: y + dy, z: c.z + dz, yaw, sx: w, sy: w, sz: w, color: col, cell: c });
        C.sys.trim('box', { x: c.x + dx, y: y + dy, z: c.z + dz, yaw, sx: w * 0.66, sy: w * 0.66, sz: w * 1.05, color: 0xf4f0e8, cell: c });
        C.sys.trim('box', { x: c.x + dx, y: y + dy, z: c.z + dz, yaw, sx: w * 1.05, sy: w * 0.66, sz: w * 0.66, color: 0xf4f0e8, cell: c });
      });
    }
    // pipes run out of the back wall to the candy stacks
    [[2, -30, 24], [3, -12, 30], [5, 6, 20]].forEach(([k, z, y]) => {
      const c = g.at(5, Math.floor(y / 4.5), k);
      strut(C, 'cyl', [107, y, z], [115.6, y, z], 2, { color: 0xc89a30, cell: c });
      C.sys.trim('cyl', { x: 109, y, z, rz: Math.PI / 2, sx: 2.9, sy: 0.8, sz: 2.9, color: 0x9a6a20, cell: c });
    });
    snowBanks(C, g, ['+z', '-z'], 4);
    rooftopSign(C, s, g, '-x', { text: 'TOY FACTORY', sub: '364 DAYS TO GO', color: '#6fe3ff', w: 40, h: 11 });
    marquee(C, s, g, '-x', { text: 'TOYS TOYS TOYS', sub: 'NOW WITH SQUEAKERS', color: '#ffc040', glowKey: 'toys' });
    photoBoard(C, s, faceCells(g, '-x', 3, 6), PHOTOS.atreyu, { x: 67, y: 24, z: -22, w: 13, h: 13, yaw: -Math.PI / 2, border: '#6fa0ff', caption: 'TOY TESTER' });
    photoBoard(C, s, faceCells(g, '-x', 3, 6), PHOTOS.kyla, { x: 67, y: 24, z: -2, w: 13, h: 13, yaw: -Math.PI / 2, border: '#ff4a50', caption: 'COUCH TESTER' });
  }
  for (const [n, x, z] of [[1, 118, -30], [2, 118, -12], [3, 118, 6]]) {
    const s = C.sys.create(`candy-stack-${n}`, { x, z, levelFrac: 0.3, collapseFrac: 0.4 });
    const pole = candyPole(C, s, x, z, 12, 6, 's');
    C.sys.trim('box', { x, y: 1.5, z, sx: 9, sy: 3, sz: 9, color: 0x8a3a30, cell: pole[0] });
    for (const j of [4, 8]) C.sys.trim('cyl', { x, y: j * 4.5, z, sx: 8.3, sy: 0.8, sz: 8.3, color: 0xe0a838, cell: pole[j] });
    C.sys.trim('cyl', { x, y: 54.3, z, sx: 8.8, sy: 1.6, sz: 8.8, color: SNOW, cell: pole[11] });
    C.sys.trim('cyl', { x, y: 54.8, z, sx: 5.4, sy: 1.2, sz: 5.4, color: 0x1c1a22, cell: pole[11] });
    const top = new THREE.Vector3(x, 55, z);
    let puff = n * 0.7;
    C.anims.push((dt) => { puff -= dt; if (puff <= 0 && s.state === 0) { puff = 2.4; C.fx.dust(top.clone(), 0.7); } });
  }
  // --- behind the gate
  {
    const { s, g } = house(C, 'north-star-hotel', {
      x: -74, z: -88, w: 44, d: 36, nx: 6, nz: 5, levels: 16, style: STYLE.CASINO, color: 0x283a66, setback: massing(6, 5, [[10, { z: [0, 2] }], [13, { x: [2, 0], z: [0, 2] }]]),
    });
    const front = tier(g, { levels: 10 }), upper = tier(g, { z: [0, 2], levels: 13 }), top = tier(g, { x: [2, 0], z: [0, 2] }), pale = 0x8aa4d8;
    snowCap(C, g);
    if (!C.low) { crown(C, g, pale, { size: 0.8 }); cornice(C, g, [2], pale, { size: 0.7 }); }
    ribs(C, front, 0x40588c, { from: 3 });
    belt(C, g, [5, 10], pale, { h: 0.6, out: 0.7 });
    balconies(C, g, ['+x', '-x', '-z'], pale, { from: 3, to: 11, pattern: (i, j) => (i + j) % 2 === 0, style: STYLE.CASINO });
    balconies(C, g, ['+z'], pale, { from: 3, to: 11, pattern: (i, j) => (i === 1 || i === 4) && j !== 8, style: STYLE.CASINO });
    edges(C, g, GOLD);
    for (const j of [4, 8, 12]) band(C, g, j, j === 8 ? RED : GREEN, { y: 0.36 });
    lightTiers(C, [front, upper, top]);
    // the north star itself, on a snowy spire
    const cap = top.at(2, 15, 1), H = g.height, sx = top.x, sz = top.z;
    C.sys.trim('pyramid', { x: sx, y: H + 6, z: sz, sx: 24, sy: 11, sz: 17, color: SNOW, cell: cap });
    C.sys.trim('cyl', { x: sx, y: H + 14, z: sz, sx: 0.8, sy: 8, sz: 0.8, color: 0xe0a838, cell: cap });
    for (const [w, h, rz] of [[2.2, 9, 0], [2.2, 9, Math.PI / 2], [1.6, 5.6, Math.PI / 4], [1.6, 5.6, -Math.PI / 4]]) C.sys.trim('bulb', { x: sx, y: H + 20.5, z: sz, rz, sx: w, sy: h, sz: w * 0.8, color: 0xffe9a8, boost: 1.7, cell: cap, anim: [ANIM.PULSE, 0, 0.5] });
    rooftopSign(C, s, front, '+z', { text: 'NORTH STAR HOTEL', sub: 'HEATED DOG BEDS', color: '#ffd24a', w: 42, h: 11 });
    snowBanks(C, g, SIDES, 5);
  }
  {
    // two towers share a lobby: red lights for naughty, green for nice
    const { s, g } = house(C, 'naughty-nice', {
      x: 74, z: -88, w: 44, d: 36, nx: 6, nz: 5, levels: 13, style: STYLE.GLASS, color: 0x3a6a78, setback: (i, j, k) => j < 8 || (k < 3 && (i < 2 || i > 3)),
    });
    const lobby = tier(g, { levels: 8 }), west = tier(g, { x: [0, 4], z: [0, 2] }), east = tier(g, { x: [4, 0], z: [0, 2] }), pale = 0xa8ccd8;
    snowCap(C, g);
    if (!C.low) crown(C, g, pale, { size: 0.8 });
    ribs(C, g, 0x6a9aa8, { w: 0.45, out: 0.7 });
    belt(C, g, [0, 3], pale, { h: 0.7, out: 0.8 });
    edges(C, lobby, RED, { to: 7 });
    edges(C, west, RED, { from: 8 });
    edges(C, east, GREEN, { from: 8 });
    band(C, g, 7, WHITE, { boost: 1, y: 0.36 });
    band(C, west, 12, RED);
    band(C, east, 12, GREEN);
    lightTiers(C, [lobby, west, east]);
    for (const [t, col] of [[west, 0xd01c30], [east, 0x1f9a4c]]) {
      const c = t.at(1, 12, 1), y = g.height;
      C.sys.trim('pyramid', { x: t.x, y: y + 5.6, z: t.z, sx: 13, sy: 9, sz: 13, color: col, cell: c });
      C.sys.trim('bulb', { x: t.x, y: y + 11, z: t.z, sx: 3, sy: 3, sz: 3, color: 0xf4f8ff, boost: 1.1, cell: c });
    }
    rooftopSign(C, s, lobby, '+z', { text: 'NAUGHTY OR NICE', sub: 'BUREAU OF BEHAVIOR', color: '#ff4a58', w: 42, h: 11 });
    snowBanks(C, g, SIDES, 6);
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
    // nine stalls with braced doors, a hay loft hatch and a cupola
    if (!C.low) eachWall(g, ['+z'], 0, 0, (c, w) => {
      C.sys.trim('box', { x: w.x, y: 2.1, z: w.z + 0.2, sx: 5.4, sy: 4.2, sz: 0.5, color: 0xf0e4d0, cell: c });
      C.sys.trim('box', { x: w.x, y: 1.3, z: w.z + 0.4, sx: 4.6, sy: 2.6, sz: 0.4, color: 0x8a2a24, cell: c });
      C.sys.trim('neon', { x: w.x, y: 3.3, z: w.z + 0.4, sx: 4.4, sy: 1.1, sz: 0.3, color: w.i === 4 ? 0xff3020 : 0xffb050, boost: 1, cell: c });
      for (const o of [-1, 1]) strut(C, 'box', [w.x - 2.2 * o, 0.1, w.z + 0.66], [w.x + 2.2 * o, 2.5, w.z + 0.66], 0.34, { color: 0xf0e4d0, cell: c });
    });
    for (const i of [2, 6]) {
      const c = g.at(i, 2, 2), y = g.height + 13;
      C.sys.trim('box', { x: c.x, y: y + 1, z: g.z, sx: 5, sy: 4.4, sz: 5, color: 0x7a3a24, cell: c });
      C.sys.trim('neon', { x: c.x, y: y + 1.6, z: g.z, sx: 5.2, sy: 1.8, sz: 3, color: 0xffb050, boost: 0.95, cell: c });
      C.sys.trim('pyramid', { x: c.x, y: y + 5, z: g.z, sx: 6.8, sy: 3.8, sz: 6.8, color: SNOW, cell: c });
    }
    eachWall(g, ['+z', '-z'], 2, 2, (c, w) => piece(C, 'icing', { x: w.x, y: w.top + 0.2, z: w.z + w.nz * 1.6, yaw: w.yaw, sx: w.w, sy: 1.2, sz: 0.8, color: 0xe6f0ff, cell: c }));
    snowBanks(C, g, ['-z', '+x', '-x'], 7);
    marquee(C, s, g, '+z', { text: 'REINDEER PARKING', sub: 'NINE STALLS. ONE GLOWS.', color: '#ff4a50', glowKey: 'stable' });
  }
  {
    const { s, g } = house(C, 'mail-room', { x: 184, z: -54, w: 60, d: 40, nx: 8, nz: 6, levels: 7, style: STYLE.STUCCO, color: 0x4a7a5a, setback: massing(8, 6, [[4, { x: [2, 0] }], [6, { x: [2, 0], z: [2, 0] }]]) });
    const pale = 0xc8e4d0;
    snowCap(C, g);
    if (!C.low) crown(C, g, pale, { size: 0.8 });
    belt(C, g, [0, 2], pale, { h: 0.7, out: 0.7 });
    ribs(C, g, 0x6a9a78, { w: 0.9 });
    shops(C, g, ['+z', '-x'], { color: 0x8a2a30, awnings: [0xc81c30, 0x1f8a48], every: 2, seed: 53 });
    lightTiers(C, [tier(g, { levels: 4 }), tier(g, { x: [2, 0], z: [2, 0] })]);
    edges(C, g, GREEN);
    // a red letter box the size of a house on the low roof
    {
      const c = g.at(0, 3, 4), x = c.x + 3.6, y = c.y + c.hy + 1.2, z = c.z - 3;
      C.sys.trim('box', { x, y: y + 3, z, sx: 9, sy: 6, sz: 12, color: 0xc81c30, cell: c });
      C.sys.trim('cyl', { x, y: y + 6, z, rx: Math.PI / 2, sx: 9, sy: 12, sz: 9, color: 0xc81c30, cell: c });
      C.sys.trim('box', { x, y: y + 6.4, z: z + 6.1, sx: 6, sy: 0.9, sz: 0.3, color: 0x1a0c10, cell: c });
      C.sys.trim('box', { x, y: y + 3.2, z: z + 6.2, sx: 5, sy: 3.4, sz: 0.3, color: 0xf4f0e8, cell: c });
      C.sys.trim('box', { x: x - 5, y: y + 8.6, z: z + 1, sx: 0.5, sy: 5.4, sz: 1, color: GOLD, cell: c });
      C.sys.trim('box', { x: x - 5, y: y + 10.6, z: z - 0.6, sx: 0.5, sy: 2, sz: 3.4, color: GOLD, cell: c });
    }
    snowBanks(C, g, ['-z', '+x', '-x'], 8);
    rooftopSign(C, s, g, '+z', { text: 'LETTERS TO SANTA', sub: 'PAW PRINTS ACCEPTED', color: '#36e070', w: 44, h: 11 });
  }
  const flats = [
    // n, x, z, levels, color, neon, setback steps (none: a steep roof instead)
    [1, -186, 82, 10, 0x6a3a5a, RED, [[8, { x: [2, 0], z: 0 }]]], [2, 186, 82, 12, 0x3a4a7a, ICE, [[7, { x: [2, 0] }], [10, { x: [2, 0], z: [2, 0] }]]],
    [3, -70, -186, 11, 0x7a3434, GOLD, [[8, { x: [0, 2] }]]], [4, 0, -190, 6, 0x2c5a4a, RED, null],
    [5, 74, -186, 14, 0x33457a, GREEN, [[9, { z: [0, 2] }], [12, { x: [0, 2], z: [0, 2] }]]], [6, -186, -186, 6, 0x4a3a6a, ICE, null], [7, 186, -186, 9, 0x6a4a34, GOLD, [[6, { x: [0, 3] }]]],
  ];
  for (const [n, x, z, lv, color, neon, steps] of flats) {
    const brick = n % 2 === 1, light = new THREE.Color(color).multiplyScalar(1.8).getHex();
    const { s, g } = house(C, `elf-flats-${n}`, { x, z, w: 40, d: 38, nx: 6, nz: 5, levels: lv, style: brick ? STYLE.BRICK : STYLE.STUCCO, color, setback: steps ? massing(6, 5, steps) : undefined });
    if (steps) {
      snowCap(C, g);
      if (!C.low) crown(C, g, light, { size: 0.9 });
      const [, last] = steps[steps.length - 1];
      lightTiers(C, [tier(g, { levels: steps[0][0] }), tier(g, { x: last.x ?? 0, z: last.z ?? 0 })]);
      chimney(C, tier(g, { x: last.x ?? 0, z: last.z ?? 0 }), 1, 1, 6, 3);
    } else {
      snowRoof(C, g, 15, { ridge: 'x', wall: color });
      lightsAll(C, g);
      chimney(C, g, 1, 1, 14, 3.4);
      chimney(C, g, 4, 3, 14, 3.4);
    }
    belt(C, g, [0, lv >> 1], light, { h: 0.6 });
    balconies(C, g, z > 0 ? [x < 0 ? '+x' : '-x', '-z'] : ['+z', x < 0 ? '+x' : '-x'], light, { from: 1, pattern: (i, j) => (brick ? i % 2 === 1 : (i + j) % 2 === 0), style: brick ? STYLE.BRICK : STYLE.STUCCO });
    edges(C, g, neon);
    snowBanks(C, g, SIDES, n + 10);
    if (n === 1) rooftopSign(C, s, g, '+x', { text: 'ELF APARTMENTS', sub: 'LOW CEILINGS', color: '#ff5a68', w: 34, h: 10 });
    if (n === 5) rooftopSign(C, s, tier(g, { levels: 9 }), '+z', { text: 'SNOW GLOBE THEATER', color: '#36e070', w: 36, h: 8 });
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
    rock: 0x24386a, rockHi: 0x5a78b4, snow: 0xa8c4f4, snowLine: 34, haze: 0x22507c, hazeAmount: 0.8,
    light: new THREE.Vector3(-0.8, 0.45, 0.3), lightColor: 0xa8c4ff, ambient: 0.26, hazeHeight: 60,
  });
  const drifts = mountainRing({
    radius: 520, depth: 110, seed: 12, rows: 8, heightAt: (a) => 26 + 12 * Math.sin(a * 3) + 8 * Math.sin(a * 8 + 2),
    rock: 0x6c88c0, rockHi: 0x8ca8dc, haze: 0x2c5a88, hazeAmount: 0.7,
    light: new THREE.Vector3(-0.8, 0.45, 0.3), lightColor: 0xa8c4ff, ambient: 0.3, hazeHeight: 26,
  });
  C.group.add(cap, apron, peaks, drifts);
  for (const m of [cap, apron, peaks, drifts]) C.disposables.push(m.geometry, m.material);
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
      snow: 1,
      skyTop: 0x010614, skyMid: 0x071c44, skyHor: 0x22507c, skyLow: 0x14284a,
      moonDir: new THREE.Vector3(0.5, 0.42, -0.76),
      glintDir: new THREE.Vector3(0.5, 0.42, -0.76), glint: 0x9cc0ff,
      sky: { moonSize: 0.05, aurora: 1, glowA: 0x3a2a20, glowB: 0x06303c, clouds: { cover: 0.33, lit: 0x90b4e0, dark: 0x0c1c38, under: 0x14404c } },
      fog: [0x20486c, 300, 1300],
      mist: { dir: new THREE.Vector3(0.5, 0.3, -0.76), color: 0x4a90b0, amount: 0.7, density: 0.003, falloff: 0.028, start: 100, max: 0.78 },
      hemi: [0x7ca4ff, 0x3a4c80, 0.62],
      sun: { color: 0xbcd4ff, intensity: 1.7, dir: new THREE.Vector3(-0.6, 0.6, 0.42) },
      rim: { color: 0x48ffb8, intensity: 0.95, dir: new THREE.Vector3(0.5, 0.4, -0.75) },
      fill: { color: 0xff9c50, intensity: 0.6, dir: new THREE.Vector3(-0.8, 0.24, 0.3) },
      points: [[0, 34, -66, 0xffc060, 1.0, 130], [-52, 16, -8, 0xff7050, 0.6, 90], [52, 16, -8, 0x70d8ff, 0.55, 90]],
      groundLight: 0.5,
      look: {
        sunColor: 0xa8ccff, rays: 0.3, envIntensity: 0.34,
        grade: { lift: [-0.002, 0.002, 0.01], gamma: [0.98, 1.0, 1.04], gain: [0.98, 1.0, 1.06], saturation: 1.1, contrast: 1.08, vignette: 0.28 },
      },
    },
  };
}
