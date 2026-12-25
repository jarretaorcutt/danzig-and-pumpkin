// San Francisco by sunset or by night: the Golden Gate across a foggy bay, the Pyramid, a tall rounded glass tower,
// Coit Tower on its hill, painted Victorians, cable cars, the Ferry Building, Alcatraz and Sutro Tower.
// The robots, the billboards, the data centre and the rest of the AI takeover live in sf-places.js, sf-ads.js and sf-robots.js.
import * as THREE from 'three';
import { Geo, makeCanvas, canvasTexture, smooth, rng } from './util.js';
import { waterMaterial, waterMesh, samples, apronTextures, GROUND_EXTENT } from './ground.js';
import { mountainRing, FogBanks } from './sky.js';
import { neonText, signPanel } from './decor.js';
import { SIDES, piece, eachWall, crown, cornice, belt, ribs, shops, rooftop, strut, dress, refineProps } from './parts.js';
import { massing, tier } from './structures.js';
import {
  STYLE, ANIM, faceCells, facePos, wallSign, floorBand, marquee, photoBoard, rooftopSign,
  roofClutter, lamps, car, backdrop, PHOTOS,
} from './kit.js';
import { aiCity, towerTicker, paintLombard, nearFreeway } from './sf-places.js';

const SHORE = -200;
const PIERS = [[-84, 84, -228], [106, 156, -234]]; // x0, x1, far z

const HILLS = [
  { x: 172, z: -104, r: 62, h: 17 }, // Telegraph Hill
  { x: 184, z: 112, r: 104, h: 13 }, // Nob Hill
  { x: -228, z: 98, r: 94, h: 15, kz: 1.5 }, // Russian Hill: a long ridge, so Lombard Street has something to wriggle down
];

function hills(x, z) {
  let h = 0;
  for (const o of HILLS) {
    const d = Math.hypot(x - o.x, (z - o.z) * (o.kz ?? 1));
    if (d < o.r) h = Math.max(h, o.h * (1 - smooth(o.r * 0.24, o.r, d)));
  }
  return h;
}

function groundStatic(x, z) {
  if (z < SHORE) {
    for (const [x0, x1, far] of PIERS) if (x >= x0 && x <= x1 && z >= far) return 0;
    return -3.5;
  }
  return hills(x, z);
}

/** The land beyond the arena: it climbs away to the south, east and west. */
function farHeight(x, z) {
  if (z < SHORE) return -6;
  const r = Math.max(Math.abs(x), z);
  const rise = smooth(318, 540, r);
  return rise * (30 + 16 * Math.sin(x * 0.017 + 1) * Math.cos(z * 0.014) + 10 * Math.sin((x + z) * 0.031)) - 0.4;
}

// ---------------------------------------------------------------------------- street painting

function paint(P) {
  const E = GROUND_EXTENT;
  const r = P.rand;
  P.rect(-E, -E, E, E, '#8b7b74');
  P.speckle(-E, -E, E, E, 14000, ['#97877f', '#7d6e68', '#9e9089'], 1.3);
  for (let i = 0; i < 260; i++) {
    const x = -E + r() * E * 2, z = SHORE + r() * (E - SHORE);
    P.rect(x, z, x + 8 + r() * 22, z + 8 + r() * 18, ['#83726c', '#91817a', '#7b6a68', '#96857c'][(r() * 4) | 0]);
  }

  // Telegraph Hill's park
  P.circle(172, -104, 44, '#566b38');
  P.speckle(140, -136, 204, -72, 900, ['#647c42', '#4a5f30', '#6f8a4a'], 1.5);
  P.circle(172, -104, 17, '#b3a190');

  // Alamo Square: the green in front of the painted houses
  P.rect(-232, -10, -132, 46, '#4f6b35');
  P.speckle(-232, -10, -132, 46, 1800, ['#5f7d3e', '#43602d', '#6a8646'], 1.5);
  P.line(-228, -6, -136, 42, 3, '#b3a190');
  P.line(-228, 42, -136, -6, 3, '#b3a190');
  P.circle(-182, 18, 7, '#b3a190');
  P.circle(-182, 18, 4.5, '#5f7d3e');

  const streets = [['x', -166, 30], ['x', -62, 24], ['x', 58, 22], ['x', 150, 22], ['x', 242, 18], ['z', -244, 18], ['z', 244, 18], ['z', -118, 22], ['z', 118, 22], ['z', 0, 36]];
  const opts = { asphalt: '#413a40', sidewalk: '#a69890', joint: '#8b7d77', yellow: '#e8a825', white: '#e6dcd4' };
  for (const [axis, at, w] of streets) P.street(axis, at, axis === 'z' ? -181 : -E, E, w, opts);
  for (const [x, wx] of [[-118, 22], [0, 36], [118, 22], [-244, 18], [244, 18]]) {
    for (const [z, wz] of [[-166, 30], [-62, 24], [58, 22], [150, 22], [242, 18]]) {
      P.rect(x - wx / 2, z - wz / 2, x + wx / 2, z + wz / 2, '#423b41');
      P.speckle(x - wx / 2, z - wz / 2, x + wx / 2, z + wz / 2, 50, ['#4b444a', '#39333a'], 1);
      P.crosswalk('z', x, z - wz / 2 - 4, wx, 5, '#e8ded6');
      P.crosswalk('z', x, z + wz / 2 + 4, wx, 5, '#e8ded6');
      P.crosswalk('x', z, x - wx / 2 - 4, wz, 5, '#e8ded6');
      P.crosswalk('x', z, x + wx / 2 + 4, wz, 5, '#e8ded6');
    }
  }

  // Union Square
  P.rect(-64, -46, 64, 44, '#b0a098');
  P.tiles(-64, -46, 64, 44, 5.5, '#94857e', 0.3);
  P.rect(-64, -46, 64, -42, '#8d5a48');
  P.rect(-64, 40, 64, 44, '#8d5a48');
  P.street('z', 0, -46, 44, 30, { walk: 0, asphalt: '#4a4248', sidewalk: '#a69890', joint: '#8b7d77', yellow: '#e8a825', white: '#e6dcd4' });
  P.circle(0, 0, 17, '#8d5a48');
  P.circle(0, 0, 15.6, '#c2b2a6');
  const g = P.g;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    g.fillStyle = i % 2 ? '#8d5a48' : '#c2643a';
    g.beginPath();
    g.moveTo(P.X(0), P.Z(0));
    g.arc(P.X(0), P.Z(0), (i % 2 ? 9 : 14) * P.k, a, a + Math.PI / 12);
    g.fill();
  }
  P.circle(0, 0, 3.4, '#f0dcc0');
  P.crosswalk('z', 0, -40, 30, 5, '#e8ded6');
  P.crosswalk('z', 0, 36, 30, 5, '#e8ded6');

  paintLombard(P);

  // cable car rails: two steel lines and a slot
  const rails = (axis, at, a, b) => {
    for (const [off, w, col] of [[-2.2, 0.35, '#c9c2ba'], [2.2, 0.35, '#c9c2ba'], [0, 0.5, '#1c181c']]) {
      if (axis === 'z') P.line(at + off, a, at + off, b, w, col);
      else P.line(a, at + off, b, at + off, w, col);
    }
  };
  rails('z', 122, -150, E);
  rails('x', 61, -240, 114);
  P.circle(-96, 30, 9, '#6a4a38');
  P.circle(-96, 30, 8, '#8a6a50');
  P.line(-104, 30, -88, 30, 0.6, '#c9c2ba');

  // waterfront promenade and timber piers
  P.rect(-E, -198.6, E, -186, '#b7a498');
  P.tiles(-E, -198.6, E, -186, 4, '#9c8a80', 0.2);
  P.rect(-E, SHORE, E, -198.6, '#d8cabb');
  P.rect(-E, -E, E, SHORE, '#2d3448');
  for (const [x0, x1, far] of PIERS) {
    P.rect(x0, far, x1, SHORE, '#8a6248');
    for (let x = x0; x < x1; x += 1.7) P.line(x, far, x, SHORE, 0.18, '#5e4030');
    P.rect(x0, far, x1, far + 1.4, '#c9b49a');
  }
}

// ---------------------------------------------------------------------------- landmarks

function tower(C, name, o, so = {}) {
  const s = C.sys.create(name, { x: o.x, z: o.z, glass: o.style === STYLE.GLASS, base: so.base ?? 0, ...so });
  const g = s.grid(o);
  return { s, g };
}

function lowestGround(x, z, w, d) {
  return Math.min(hills(x - w / 2, z - d / 2), hills(x + w / 2, z - d / 2), hills(x - w / 2, z + d / 2), hills(x + w / 2, z + d / 2), hills(x, z));
}

/** kind 0: steep gable, 1: flat Italianate false front, 2: gable with a round corner turret */
function victorian(C, x, z, dir, color, roofColor, n, kind = 0, lady = false) {
  const W = 11.2, D = 15, H = 4.6;
  const base = lowestGround(x, z, W, D);
  const { s, g } = tower(C, `victorian-${n}`, { x, z, w: W, d: D, nx: 2, nz: 3, levels: 3, levelH: H, style: STYLE.VICTORIAN, color, hp: 15 }, { base, collapseFrac: 0.5 });
  const front = dir > 0 ? 2 : 0, yaw = dir > 0 ? 0 : Math.PI;
  const zf = z + dir * (D / 2), top = base + 3 * H;
  const white = 0xf4efe4, dark = new THREE.Color(color).multiplyScalar(0.62).getHex();
  const left = g.at(0, 2, front), right = g.at(1, 2, front);
  if (kind === 1) {
    // the street front is taller than the roof behind it: panelled frieze, deep cornice, little pediment
    C.sys.trim('box', { x, y: top + 1.3, z: zf - dir * 0.3, sx: W, sy: 2.6, sz: 0.9, color, cell: left });
    for (let i = 0; i < 4; i++) C.sys.trim('box', { x: x - W / 2 + (i + 0.5) * (W / 4), y: top + 1.2, z: zf + dir * 0.18, sx: 1.9, sy: 1.1, sz: 0.1, color: dark, cell: i < 2 ? left : right });
    if (C.low) C.sys.trim('box', { x, y: top + 2.9, z: zf + dir * 0.4, sx: W + 1, sy: 0.7, sz: 1.6, color: white, cell: left });
    else piece(C, 'cornice', { x, y: top + 2.9, z: zf, yaw, sx: W + 1.2, sy: 1, sz: 1.35, color: white, cell: left });
    C.sys.trim('gable', { x, y: top + 3.9, z: zf + dir * 0.2, sx: 5, sy: 1.9, sz: 0.9, color: white, cell: right });
    C.sys.trim('box', { x, y: top + 0.25, z: z - dir * 0.6, sx: W + 0.5, sy: 0.5, sz: D - 0.4, color: roofColor, cell: g.at(0, 2, 1) });
  } else {
    // steep gable, one slice per bay of depth
    for (let k = 0; k < 3; k++) {
      const c = g.at(k % 2, 2, k);
      const zz = z - D / 2 + (k + 0.5) * (D / 3);
      C.sys.trim('gable', { x, y: top, z: zz, sx: W + 1.3, sy: 6, sz: D / 3 + 0.05, color: roofColor, cell: c });
    }
    C.sys.trim('gable', { x, y: top + 0.1, z: zf + dir * 0.06, sx: W - 0.6, sy: 5, sz: 0.3, color, cell: left });
    C.sys.trim('gable', { x, y: top + 0.2, z: zf + dir * 0.2, sx: 4.4, sy: 2.4, sz: 0.2, color: white, cell: right });
    // a pair of attic windows under a little arch
    C.sys.trim('box', { x, y: top + 1.55, z: zf + dir * 0.3, sx: 3, sy: 2.5, sz: 0.24, color: white, cell: right });
    for (const o of [-0.68, 0.68]) C.sys.trim('neon', { x: x + o, y: top + 1.5, z: zf + dir * 0.44, sx: 1, sy: 1.8, sz: 0.08, color: n % 3 ? 0xffb864 : 0x5a6a92, boost: n % 3 ? 0.95 : 0.55, cell: right });
    if (!C.low && lady) {
      // the postcard row wears everything: shingle bands, a sunburst, dentils, gilt
      for (let i = 0; i < 4; i++) C.sys.trim('box', { x, y: top + 0.55 + i * 0.9, z: zf + dir * 0.24, sx: (W - 1.6) * (1 - (0.5 + i * 0.9) / 5.1), sy: 0.2, sz: 0.16, color: i % 2 ? white : dark, cell: left });
      for (let i = 0; i < 12; i++) C.sys.trim('box', { x: x - W / 2 + (i + 0.5) * (W / 12), y: top - 0.42, z: zf + dir * 0.34, sx: 0.44, sy: 0.5, sz: 0.6, color: i % 2 ? white : 0xd8a83a, cell: i < 6 ? left : right });
      C.sys.trim('cyl', { x, y: top + 3.5, z: zf + dir * 0.4, rx: Math.PI / 2, sx: 1.5, sy: 0.24, sz: 1.5, color: 0xd8a83a, cell: right });
      for (let i = -2; i <= 2; i++) C.sys.trim('box', { x: x + Math.sin(i * 0.5) * 1.25, y: top + 3.5 + Math.cos(i * 0.5) * 1.25, z: zf + dir * 0.36, rz: -i * 0.5, sx: 0.2, sy: 1.1, sz: 0.16, color: 0xf0c860, cell: right });
      for (const o of [-1, 1]) C.sys.trim('box', { x: x + o * (W / 2 - 0.1), y: base + 1.5 * H, z: zf + dir * 0.12, sx: 0.5, sy: 3 * H, sz: 0.5, color: white, cell: g.at(o < 0 ? 0 : 1, 1, front) });
    }
    if (C.low) C.sys.trim('box', { x, y: top, z: zf + dir * 0.5, sx: W + 1, sy: 0.55, sz: 1.1, color: white, cell: left });
    else {
      piece(C, 'cornice', { x, y: top + 0.1, z: zf, yaw, sx: W + 1.1, sy: 0.62, sz: 1.05, color: white, cell: left });
      // bargeboards, collar tie and finial on the gable
      const slope = Math.hypot((W + 1.3) / 2, 6);
      for (const sx of [-1, 1]) C.sys.trim('box', { x: x + sx * ((W + 1.3) / 4), y: top + 3.05, z: zf + dir * 0.42, rz: -sx * Math.atan2(6, (W + 1.3) / 2), sx: slope, sy: 0.6, sz: 0.4, color: white, cell: sx < 0 ? left : right });
      C.sys.trim('box', { x, y: top + 3.7, z: zf + dir * 0.4, sx: 4.2, sy: 0.3, sz: 0.3, color: white, cell: right });
      C.sys.trim('box', { x, y: top + 4.7, z: zf + dir * 0.4, sx: 0.32, sy: 2.4, sz: 0.3, color: white, cell: right });
      C.sys.trim('cone', { x, y: top + 7, z: zf + dir * 0.3, sx: 0.6, sy: 2.4, sz: 0.6, color: white, cell: right });
    }
  }
  if (kind === 2) {
    // round turret on the corner under a witch's hat
    const tx = x - W / 2 + 0.7, tz = zf - dir * 0.5;
    C.sys.trim('cyl', { x: tx, y: base + 11.2, z: tz, sx: 4.6, sy: 13, sz: 4.6, color, cell: left });
    C.sys.trim('cone', { x: tx, y: base + 3.9, z: tz, rx: Math.PI, sx: 4.6, sy: 1.8, sz: 4.6, color: white, cell: left });
    for (const y of [9.1, 13.7, 17.6]) C.sys.trim('cyl', { x: tx, y: base + y, z: tz, sx: 5.3, sy: 0.5, sz: 5.3, color: white, cell: left });
    C.sys.trim('cone', { x: tx, y: base + 21.6, z: tz, sx: 6, sy: 7.6, sz: 6, color: roofColor, cell: left });
    C.sys.trim('cyl', { x: tx, y: base + 26, z: tz, sx: 0.25, sy: 1.8, sz: 0.25, color: 0xe8c36a, cell: left });
    for (const a of [-0.9, 0, 0.9]) for (const y of [6.8, 11.4, 15.8]) {
      const b = a + yaw - dir * 0.35;
      C.sys.trim('neon', { x: tx + Math.sin(b) * 2.3, y: base + y, z: tz + Math.cos(b) * 2.3, yaw: b, sx: 1.1, sy: 2.3, sz: 0.12, color: y > 15 ? 0xffb864 : 0x5a6a92, boost: y > 15 ? 1.15 : 0.55, cell: left });
    }
  }
  // two-storey bay window on the right
  for (const j of [1, 2]) {
    const c = g.at(1, j, front);
    C.sys.trim('box', { x: c.x, y: c.y - 0.1, z: zf + dir * 0.9, sx: 4.4, sy: 3.7, sz: 1.8, color, cell: c });
    C.sys.trim('box', { x: c.x, y: c.y + 1.95, z: zf + dir * 0.95, sx: 4.9, sy: 0.45, sz: 2.2, color: white, cell: c });
    C.sys.trim('box', { x: c.x, y: c.y - 2.05, z: zf + dir * 0.95, sx: 4.7, sy: 0.3, sz: 2.1, color: white, cell: c });
    for (const ox of [-1.25, 1.25]) {
      C.sys.trim('box', { x: c.x + ox, y: c.y - 0.05, z: zf + dir * 1.82, sx: 1.8, sy: 2.7, sz: 0.1, color: white, cell: c });
      C.sys.trim('neon', { x: c.x + ox, y: c.y - 0.05, z: zf + dir * 1.9, sx: 1.35, sy: 2.25, sz: 0.08, color: (n + j) % 3 ? 0x5a6a92 : 0xffb864, boost: (n + j) % 3 ? 0.55 : 1.15, cell: c });
    }
  }
  // door and front steps on the left
  const d0 = g.at(0, 0, front);
  C.sys.trim('box', { x: d0.x, y: base + 2.6, z: zf + dir * 0.12, sx: 2.9, sy: 4.2, sz: 0.3, color: white, cell: d0 });
  C.sys.trim('box', { x: d0.x, y: base + 2.4, z: zf + dir * 0.3, sx: 2.2, sy: 3.7, sz: 0.15, color: new THREE.Color(roofColor).getHex(), cell: d0 });
  C.sys.trim('gable', { x: d0.x, y: base + 4.8, z: zf + dir * 0.8, sx: 3.6, sy: 1.3, sz: 1.6, color: white, cell: d0 });
  if (!C.low) {
    // porch posts, stoop walls with ball caps, a window over the door and a string course
    for (const sx of [-1, 1]) {
      C.sys.trim('cyl', { x: d0.x + sx * 1.55, y: base + 2.9, z: zf + dir * 1.4, sx: 0.32, sy: 3.9, sz: 0.32, color: white, cell: d0 });
      C.sys.trim('box', { x: d0.x + sx * 1.95, y: base + 0.8, z: zf + dir * 1.4, sx: 0.42, sy: 1.6, sz: 2.4, color: 0xd0c4b8, cell: d0 });
      C.sys.trim('box', { x: d0.x + sx * 1.95, y: base + 1.4, z: zf + dir * 2.5, sx: 0.6, sy: 2.2, sz: 0.6, color: white, cell: d0 });
    }
    C.sys.trim('box', { x: d0.x, y: base + 3.4, z: zf + dir * 0.4, sx: 1, sy: 1.1, sz: 0.1, color: 0xffd890, cell: d0 });
    for (const j of [0, 1]) for (const i of [0, 1]) C.sys.trim('box', { x: g.at(i, j, front).x, y: base + (j + 1) * H, z: zf + dir * 0.2, sx: W / 2 + 0.2, sy: 0.35, sz: 0.55, color: white, cell: g.at(i, j, front) });
    C.sys.trim('box', { x: g.at(1, 0, front).x, y: base + 2.3, z: zf + dir * 0.7, sx: 4.4, sy: 3.4, sz: 1.4, color: dark, cell: g.at(1, 0, front) });
    for (const ox of [-1.1, 1.1]) C.sys.trim('neon', { x: g.at(1, 0, front).x + ox, y: base + 2.6, z: zf + dir * 1.44, sx: 1.5, sy: 1.9, sz: 0.1, color: n % 2 ? 0xffb864 : 0x5a6a92, boost: n % 2 ? 1.1 : 0.55, cell: g.at(1, 0, front) });
  }
  for (let i = 0; i < 3; i++) C.sys.trim('box', { x: d0.x, y: base + 0.75 - i * 0.28, z: zf + dir * (0.7 + i * 0.6), sx: 3.4, sy: 0.3 + (2 - i) * 0.3, sz: 0.62, color: 0xb8aaa0, cell: d0 });
  // chimney
  C.sys.trim('box', { x: x + 3.4, y: top + (kind === 1 ? 1.6 : 4), z: z - 2, sx: 1.3, sy: 4, sz: 1.3, color: 0x8a4434, cell: g.at(1, 2, 1) });
}

function buildVictorians(C) {
  const ladies = [0xf08a96, 0xf4c95a, 0x8cc08a, 0x5fb4d8, 0xb892e0, 0xf29a5e, 0x6fa0e0];
  const colors = [0xe9a0ae, 0x8fc9b4, 0x93b8e0, 0xf0d684, 0xc3a4dc, 0xef9273, 0xa8c48a, 0xe8d8c4];
  const roofs = [0x4a4652, 0x5a3a3a, 0x3c4a5a, 0x4c3a4e];
  let n = 0;
  const row = (x0, z, dir, kinds) => {
    for (let i = 0; i < kinds.length; i++) {
      victorian(C, x0 + i * 13, z, dir, n < 7 ? ladies[n] : colors[(n * 3 + (n >> 3)) % colors.length], roofs[n % roofs.length], n, +kinds[i], n < 7);
      n++;
    }
  };
  row(-222, -23, 1, '2000002'); // the postcard row, facing Alamo Square
  row(-222, 114, -1, '1021012'); // these look down on Lombard Street
  row(140, 92, -1, '0120110');
  row(140, 22, 1, '201102');
}

function buildPyramid(C) {
  const X = -56, Z = -112, W = 40, levels = 30, LH = 4.6, taper = 0.8;
  const H = levels * LH;
  const { s, g } = tower(C, 'pyramid', {
    x: X, z: Z, w: W, d: W, nx: 5, nz: 5, levels, levelH: LH, style: STYLE.PYRAMID, color: 0xe4dacb, taper, hp: 21,
  }, { climbable: false });
  const scale = (j) => 1 - (taper / H) * (j + 0.5) * LH;
  const stone = 0xe6ddd0;
  // the two "wings": their outer walls stay upright while the building leans away from them
  for (let j = 16; j <= 27; j++) {
    const half = (W / 2) * scale(j), out = (W / 2) * scale(15.5) + 0.7, w = out - half + 0.6;
    for (const [i, sx] of [[4, 1], [0, -1]]) {
      const cell = g.at(i, j, 2), y = (j + 0.5) * LH;
      C.sys.trim('box', { x: X + sx * (out - w / 2), y, z: Z, sx: w, sy: LH, sz: 4.6, color: 0xcfc4b4, cell });
      if (!C.low) C.sys.trim('box', { x: X + sx * out, y, z: Z, sx: 0.5, sy: LH, sz: 1.5, color: 0x9a8f84, cell });
    }
  }
  for (const [i, sx] of [[4, 1], [0, -1]]) C.sys.trim('pyramid', { x: X + sx * 9.2, y: 28 * LH + 1.3, z: Z, sx: 4.4, sy: 2.6, sz: 5, color: 0xcfc4b4, cell: g.at(i, 27, 2) });
  // splayed struts carry the tower over its open ground floor
  const at = (t, y) => (W / 2) * (1 - (taper / H) * y) * t;
  for (const face of SIDES) {
    const p = facePos(g, face), n = C.low ? 5 : 10;
    for (let b = 0; b < n; b++) {
      for (const [t0, t1] of [[b, b + 0.5], [b + 1, b + 0.5]]) {
        const u0 = (t0 / n) * 2 - 1, u1 = (t1 / n) * 2 - 1, y1 = 2 * LH, r0 = at(1, 0) + 0.9, r1 = at(1, y1) + 0.5;
        const P = (u, r, y) => (p.nz ? [X + u * r, y, Z + p.nz * r] : [X + p.nx * r, y, Z + u * r]);
        const m = Math.min(4, Math.floor(((b + 0.5) / n) * 5));
        strut(C, 'box', P(u0, r0, 0), P(u1, r1, y1), 0.95, { color: stone, cell: p.nz ? g.at(m, 0, p.nz > 0 ? 4 : 0) : g.at(p.nx > 0 ? 4 : 0, 0, m) });
      }
    }
  }
  // thin ledges between the window rows, a heavier one over the struts
  belt(C, g, [1], stone, { h: 1.1, out: 1.3 });
  belt(C, g, Array.from({ length: 28 }, (_, j) => j + 2), stone, { h: 0.34, out: 0.2 });
  const top = g.at(2, levels - 1, 2), tip = W * (1 - taper) + 0.4;
  C.sys.trim('pyramid', { x: X, y: H + 13, z: Z, sx: tip, sy: 26, sz: tip, color: 0xd9d4cc, cell: top });
  // aluminium louvres up the spire
  if (!C.low) for (let i = 0; i < 13; i++) {
    const y = i * 1.7 + 0.6, w = tip * (1 - y / 26) + 0.5;
    C.sys.trim('box', { x: X, y: H + y, z: Z, sx: w, sy: 0.4, sz: w, color: i % 2 ? 0xb8b4ae : 0xf0ece4, cell: top });
  }
  C.sys.trim('bulb', { x: X, y: H + 27, z: Z, sx: 2, sy: 2, sz: 2, color: 0xff3020, boost: 2.6, cell: top, anim: [ANIM.BLINK, 0, 0.6] });
  floorBand(C, s, g, 1, 0xffd08a, { boost: 1.1, yOff: 0.32 });
  C.painter.glow(X, Z + 26, 26, 0xffc880, 0.35);
}

function buildFogSpire(C, A) {
  const X = 58, Z = -112, R = 18, levels = 32, LH = 4.6;
  // the rounded glass is too slick to climb; smash it instead
  const s = C.sys.create('fog-spire', { x: X, z: Z, glass: true, climbable: false, collapseFrac: 0.45, levelFrac: 0.4 });
  const rand = rng(5);
  const ring = s.ring({
    x: X, z: Z, radius: R, segments: 16, levels, levelH: LH, depth: 4.6, style: STYLE.TOWER, color: 0x56708e, coreColor: 0x3a404c, hp: 21,
    radiusFn: (j) => (j < 22 ? R : R * Math.sqrt(1 - ((j - 21) / 12.4) ** 2)),
    seedFn: (a, j) => (j >= 25 ? 1 : rand() * 0.9),
  });
  const top = ring.core[levels - 1];
  C.sys.trim('cyl', { x: X, y: levels * LH + 1, z: Z, sx: 17, sy: 2, sz: 17, color: 0x8fa0b8, cell: top });
  C.sys.trim('cyl', { x: X, y: levels * LH + 7, z: Z, sx: 0.8, sy: 10, sz: 0.8, color: 0xc8d0dc, cell: top });
  C.sys.trim('bulb', { x: X, y: levels * LH + 12.5, z: Z, sx: 1.8, sy: 1.8, sz: 1.8, color: 0xff3020, boost: 2.6, cell: top, anim: [ANIM.BLINK, 0.5, 0.6] });
  for (let a = 0; a < 16; a++) {
    const ang = (a / 16) * Math.PI * 2;
    for (const j of [0, 1]) {
      C.sys.trim('box', { x: X + Math.sin(ang + 0.196) * (R + 0.2), y: (j + 0.5) * LH, z: Z + Math.cos(ang + 0.196) * (R + 0.2), yaw: ang, sx: 0.9, sy: LH, sz: 1, color: 0xd8dde6, cell: ring.seg[j][a] });
    }
  }
  if (!C.low) {
    // slim white fins and sunshades follow the curve all the way up, then run on past the roof as an open crown
    const r = (j) => (j < 22 ? R : R * Math.sqrt(1 - ((j - 21) / 12.4) ** 2));
    for (let j = 2; j < levels; j++) for (let a = 0; a < 16; a++) {
      const cell = ring.seg[j][a], ang = (a / 16) * Math.PI * 2, b = ang + Math.PI / 16;
      C.sys.trim('box', { x: X + Math.sin(b) * (r(j) + 0.25), y: (j + 0.5) * LH, z: Z + Math.cos(b) * (r(j) + 0.25), yaw: b, sx: 0.36, sy: LH, sz: 1, color: 0xd8dde6, cell });
      if (j % 2 || j > 21) C.sys.trim('box', { x: X + Math.sin(ang) * (r(j) + 0.1), y: (j + 1) * LH, z: Z + Math.cos(ang) * (r(j) + 0.1), yaw: ang, sx: (2 * Math.PI * r(j)) / 16, sy: 0.3, sz: 0.9, color: 0xb8c4d4, cell });
    }
    const top0 = r(levels - 1);
    for (let a = 0; a < 16; a++) {
      const b = ((a + 0.5) / 16) * Math.PI * 2, x = X + Math.sin(b) * (top0 - 0.4), z = Z + Math.cos(b) * (top0 - 0.4);
      C.sys.trim('box', { x, y: levels * LH + 2.6, z, yaw: b, sx: 0.36, sy: 5.2, sz: 1, color: 0xe4e8f0, cell: ring.seg[levels - 1][a] });
    }
    C.sys.trim('neon', { x: X, y: levels * LH + 2.6, z: Z, sx: 6, sy: 0.6, sz: 6, color: 0xffc890, boost: 1.1, cell: top });
  }
  towerTicker(C, A, s, ring, X, Z, R, 19, LH);
  C.painter.glow(X, Z + 24, 26, 0x9fc4ff, 0.3);
}

function clockFace() {
  const [cv, g] = makeCanvas(256, 256);
  g.fillStyle = '#3a2a1e';
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#fff3d4';
  g.beginPath();
  g.arc(128, 128, 120, 0, Math.PI * 2);
  g.fill();
  g.lineWidth = 8;
  g.strokeStyle = '#b8862c';
  g.stroke();
  g.fillStyle = '#20160e';
  g.font = 'bold 26px Georgia, serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const roman = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  roman.forEach((t, i) => {
    const a = (i / 12) * Math.PI * 2;
    g.fillText(t, 128 + Math.sin(a) * 96, 128 - Math.cos(a) * 96);
  });
  g.strokeStyle = '#20160e';
  g.lineCap = 'round';
  for (const [a, len, w] of [[-1.05, 56, 10], [1.05, 84, 6]]) {
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(128, 128);
    g.lineTo(128 + Math.sin(a) * len, 128 - Math.cos(a) * len);
    g.stroke();
  }
  g.beginPath();
  g.arc(128, 128, 10, 0, Math.PI * 2);
  g.fill();
  return canvasTexture(cv);
}

function buildFerry(C) {
  const Z = -205, stone = 0xddcdae;
  for (const [n, cx] of [[0, -38], [1, 38]]) {
    // a pavilion one storey higher closes the outer end of each wing
    const end = (i) => (n ? i >= 7 : i <= 1);
    const { s, g } = tower(C, `ferry-wing-${n}`, {
      x: cx, z: Z, w: 60, d: 20, nx: 9, nz: 3, levels: 4, levelH: 5, style: STYLE.STUCCO, color: stone, hp: 18, setback: (i, j) => j < 3 || end(i),
    }, { levelFrac: 0.35, collapseFrac: 0.42 });
    for (let i = 0; i < g.nx; i++) {
      if (end(i)) continue;
      const c = g.at(i, 2, 1);
      C.sys.trim('gable', { x: c.x, y: 15.4, z: Z, yaw: Math.PI / 2, sx: 17, sy: 4.4, sz: g.sx + 0.05, color: 0x57606e, cell: c });
      // the long skylight on the ridge
      C.sys.trim('box', { x: c.x, y: 19.6, z: Z, sx: g.sx + 0.05, sy: 1.6, sz: 4.4, color: 0xe8dcc4, cell: c });
      C.sys.trim('gable', { x: c.x, y: 20.4, z: Z, yaw: Math.PI / 2, sx: 5.2, sy: 1.4, sz: g.sx + 0.05, color: 0x57606e, cell: c });
      if (!C.low) C.sys.trim('neon', { x: c.x, y: 19.7, z: Z, sx: g.sx * 0.8, sy: 0.8, sz: 4.6, color: 0xffc070, boost: 0.9, cell: c });
    }
    const roof = g.at(n ? 8 : 0, 3, 1);
    C.sys.trim('pyramid', { x: cx + (n ? 1 : -1) * (30 - g.sx), y: 22.8, z: Z, sx: 14, sy: 5, sz: 20.6, color: 0x57606e, cell: roof });
    crown(C, g, 0xf2e6cc, { h: 0.8 });
    belt(C, g, [0, 1], 0xf2e6cc, { h: 0.7, out: 0.7 });
    ribs(C, g, 0xf0e2c4, { from: 0, w: 1, out: 0.8 });
    if (!C.low) {
      // arches along the street and the quay
      eachWall(g, ['+z', '-z'], 0, 0, (c, w) => {
        C.sys.trim('cyl', { x: w.x, y: 3.1, z: w.z + w.nz * 0.1, rx: Math.PI / 2, sx: 4.4, sy: 0.5, sz: 4.4, color: 0x3a2c22, cell: c });
        C.sys.trim('box', { x: w.x, y: 1.5, z: w.z + w.nz * 0.1, sx: 4.4, sy: 3, sz: 0.5, color: 0x3a2c22, cell: c });
        C.sys.trim('neon', { x: w.x, y: 2, z: w.z + w.nz * 0.4, sx: 3.2, sy: 3.4, sz: 0.1, color: 0xffb060, boost: 0.95, cell: c });
        C.sys.trim('box', { x: w.x, y: 2, z: w.z + w.nz * 0.46, sx: 0.24, sy: 3.6, sz: 0.1, color: 0x3a2c22, cell: c });
      });
      eachWall(g, ['+z'], 0, 0, (c, w) => { if (w.i % 2) piece(C, 'awning', { x: w.x, y: 3.6, z: w.z + 0.7, sx: 4.6, sz: 0.8, color: n ? 0x2a6a5a : 0xb8402a, cell: c }); });
    }
    const rect = C.atlas.rect(720, 96, (ctx, W, H) => {
      ctx.fillStyle = '#3b2a20';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = '#e8c36a';
      ctx.lineWidth = 6;
      ctx.strokeRect(4, 4, W - 8, H - 8);
      neonText(ctx, n ? 'FERRY BUILDING' : 'PORT OF SAN FRANCISCO', W / 2, H / 2 + 3, { size: 58, color: '#ffd98a', maxWidth: W - 30, blur: 6, font: 'Georgia, serif', weight: 'bold' });
    });
    wallSign(C, s, faceCells(g, '+z', 2, 2).slice(2, 7), rect, { x: cx, y: 14.6, z: Z + 11, w: 30, h: 4, color: 0xffd98a });
  }
  const { s, g } = tower(C, 'ferry-clock', { x: 0, z: Z, w: 14, d: 14, nx: 2, nz: 2, levels: 13, levelH: 5, style: STYLE.STUCCO, color: 0xe8dbbc, hp: 26 }, { levelFrac: 0.4 });
  const pale = 0xf6ead0;
  cornice(C, g, [2, 8, 11], pale, { size: 1.1 });
  crown(C, g, pale, { size: 1.2 });
  ribs(C, tier(g, { levels: 12 }), 0xf2e4c6, { from: 3, w: 1.2, out: 0.5 });
  for (const face of SIDES) {
    const p = facePos(g, face);
    for (const c of faceCells(g, face, 12, 12)) {
      for (const o of [-2, 2]) {
        C.sys.trim('cyl', { x: p.nz ? c.x + o : p.x + p.nx * 0.6, y: c.y, z: p.nz ? p.z + p.nz * 0.6 : c.z + o, sx: 1, sy: 5, sz: 1, color: 0xfff4dc, cell: c });
      }
    }
  }
  const tex = clockFace();
  for (const face of ['+z', '-z', '+x', '-x']) {
    const p = facePos(g, face);
    C.riders.add(s, faceCells(g, face, 9, 10), 0.6, (part) => {
      const panel = signPanel(C.U, part, tex, 9.6, 9.6, { thickness: 0.5, edge: 0xb8862c, boost: 1.02 });
      panel.position.set(p.x + p.nx * 0.5, 50, p.z + p.nz * 0.5);
      panel.rotation.y = p.yaw;
      return panel;
    }, { halfH: 1, color: 0xffe0a0 });
  }
  // the belfry: a smaller storey behind the balustrade, then a lantern and a stepped cap
  const belfry = [];
  for (const [i, k] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    const c = g.at(i, 12, k), sx = i ? 1 : -1, sz = k ? 1 : -1;
    belfry.push(c);
    C.sys.trim('box', { x: sx * 2.5, y: 68, z: Z + sz * 2.5, sx: 5, sy: 6, sz: 5, color: 0xd8c8a4, cell: c });
    for (const [ox, oz] of [[1, 0], [0, 1]]) C.sys.trim('neon', { x: sx * (ox ? 5.05 : 2.4), y: 67.8, z: Z + sz * (oz ? 5.05 : 2.4), sx: ox ? 0.2 : 2.2, sy: 3.6, sz: oz ? 0.2 : 2.2, color: 0xffb868, boost: 0.8, cell: c });
    C.sys.trim('cyl', { x: sx * 5.2, y: 68, z: Z + sz * 5.2, sx: 1, sy: 6, sz: 1, color: 0xfff4dc, cell: c });
    C.sys.trim('box', { x: sx * 6.2, y: 66.6, z: Z + sz * 6.2, sx: 1.6, sy: 3, sz: 1.6, color: pale, cell: g.at(i, 12, k) });
    C.sys.trim('bulb', { x: sx * 6.2, y: 69, z: Z + sz * 6.2, sx: 1.6, sy: 1.9, sz: 1.6, color: 0xffd8a0, boost: 1.2, cell: g.at(i, 12, k) });
  }
  const top = belfry[0], roof = 0x6a5a58;
  C.sys.trim('box', { x: 0, y: 71.4, z: Z, sx: 12.4, sy: 0.9, sz: 12.4, color: pale, cell: top });
  C.sys.trim('pyramid', { x: 0, y: 74.2, z: Z, sx: 11.4, sy: 5, sz: 11.4, color: roof, cell: top });
  C.sys.trim('cyl', { x: 0, y: 75.6, z: Z, sx: 5, sy: 4.2, sz: 5, color: pale, cell: top });
  C.sys.trim('neon', { x: 0, y: 75.9, z: Z, sx: 3.9, sy: 2, sz: 3.9, color: 0xffc070, boost: 1.1, cell: top });
  C.sys.trim('cyl', { x: 0, y: 77.9, z: Z, sx: 5.8, sy: 0.6, sz: 5.8, color: pale, cell: top });
  C.sys.trim('cone', { x: 0, y: 80.4, z: Z, sx: 5.4, sy: 4.6, sz: 5.4, color: roof, cell: top });
  C.sys.trim('cyl', { x: 0, y: 86, z: Z, sx: 0.4, sy: 8, sz: 0.4, color: 0xd8d0c0, cell: top });
  C.sys.trim('box', { x: 2.4, y: 88.4, z: Z, sx: 4.6, sy: 2.6, sz: 0.15, color: 0xd83a2a, cell: top });
  floorBand(C, s, g, 12, 0xffd08a, { boost: 1.25, yOff: 0.55 });
  C.painter.glow(0, Z + 18, 30, 0xffc070, 0.45, 2.2, 0.6);
}

function buildSquare(C) {
  // the column in Union Square
  const X = -48, Z = -36;
  const plinth = tower(C, 'monument-base', { x: X, z: Z, w: 10, d: 10, nx: 2, nz: 2, levels: 1, levelH: 3.4, style: STYLE.STONE, color: 0xb9aba0, hp: 22 });
  const s = C.sys.create('monument', { x: X, z: Z });
  const g = s.grid({ x: X, z: Z, w: 3.4, d: 3.4, nx: 1, nz: 1, levels: 7, levelH: 4.5, style: STYLE.STONE, color: 0xf0e8da, hp: 20 });
  const top = g.at(0, 6, 0);
  C.sys.trim('cyl', { x: X, y: 32.2, z: Z, sx: 5.4, sy: 1.4, sz: 5.4, color: 0xf0e8da, cell: top });
  C.sys.trim('cone', { x: X, y: 35, z: Z, sx: 3, sy: 4.4, sz: 3, color: 0xd9a23a, cell: top });
  C.sys.trim('bulb', { x: X, y: 37.8, z: Z, sx: 1.6, sy: 1.6, sz: 1.6, color: 0xd9a23a, boost: 1, cell: top });
  C.sys.trim('box', { x: X, y: 36.2, z: Z, sx: 5.2, sy: 0.35, sz: 0.35, color: 0xd9a23a, cell: top });
  for (let i = 0; i < 3; i++) C.sys.trim('box', { x: X, y: 0.3 + i * 0.5, z: Z, sx: 14 - i * 1.3, sy: 0.6, sz: 14 - i * 1.3, color: 0xcabcae, cell: plinth.g.at(0, 0, 0) });
  crown(C, plinth.g, 0xd8cabc, { size: 0.6, h: 0.5 });
  C.sys.trim('cyl', { x: X, y: 1.2, z: Z, sx: 5.4, sy: 2.4, sz: 5.4, color: 0xf0e8da, cell: g.at(0, 0, 0) });
  C.sys.trim('box', { x: X, y: 30.9, z: Z, sx: 4.8, sy: 1, sz: 4.8, color: 0xf0e8da, cell: top });
}

function buildCoit(C) {
  const X = 172, Z = -104;
  const base = hills(X, Z) - 0.6;
  const s = C.sys.create('coit-tower', { x: X, z: Z, base, collapseFrac: 0.45, levelFrac: 0.4 });
  const ring = s.ring({
    x: X, z: Z, radius: 9, segments: 14, levels: 11, levelH: 4.6, depth: 3.2, style: STYLE.STONE, color: 0xece2d0, coreColor: 0xc8bcaa, hp: 24,
    styleFn: (a, j) => (j >= 9 || j === 0 ? STYLE.STUCCO : STYLE.STONE),
  });
  // flutes
  for (let a = 0; a < 14; a++) {
    const ang = ((a + 0.5) / 14) * Math.PI * 2;
    for (let j = 1; j < 9; j++) {
      C.sys.trim('box', { x: X + Math.sin(ang) * 9.1, y: base + (j + 0.5) * 4.6, z: Z + Math.cos(ang) * 9.1, yaw: ang, sx: 0.85, sy: 4.6, sz: 0.9, color: 0xf8f0de, cell: ring.seg[j][a] });
    }
    C.sys.trim('box', { x: X + Math.sin(ang) * 9.3, y: base + 11 * 4.6 + 1.3, z: Z + Math.cos(ang) * 9.3, yaw: ang, sx: 1.7, sy: 2.6, sz: 1, color: 0xf4ecda, cell: ring.seg[10][a] });
  }
  const top = ring.core[10];
  C.sys.trim('cyl', { x: X, y: base + 41.4, z: Z, sx: 20, sy: 1, sz: 20, color: 0xf4ecda, cell: top });
  C.sys.trim('cyl', { x: X, y: base + 11 * 4.6 + 0.6, z: Z, sx: 16, sy: 1.2, sz: 16, color: 0xd8ccb8, cell: top });
  // open arcade under the crown, terrace and doorway at the foot
  if (!C.low) for (let a = 0; a < 14; a++) {
    const ang = (a / 14) * Math.PI * 2, at = (r, y, o) => ({ x: X + Math.sin(ang) * r, y: base + y, z: Z + Math.cos(ang) * r, yaw: ang, ...o });
    C.sys.trim('neon', at(9.06, 46.2, { sx: 2.1, sy: 5.4, sz: 0.2, color: 0xffb060, boost: 0.9, cell: ring.seg[9][a] }));
    C.sys.trim('box', at(9.16, 45.6, { sx: 0.3, sy: 6.4, sz: 0.3, color: 0xf8f0de, cell: ring.seg[9][a] }));
    C.sys.trim('box', at(9.4, 50.4, { sx: 4.2, sy: 0.6, sz: 1, color: 0xf8f0de, cell: ring.seg[10][a] }));
  }
  const foot = ring.seg[0][0];
  C.sys.trim('cyl', { x: X, y: base + 0.9, z: Z, sx: 24, sy: 1.8, sz: 24, color: 0xd8ccb8, cell: ring.core[0] });
  C.sys.trim('box', { x: X, y: base + 3.4, z: Z + 10, sx: 6.4, sy: 6.4, sz: 3.4, color: 0xece2d0, cell: foot });
  C.sys.trim('box', { x: X, y: base + 6.9, z: Z + 10, sx: 7.4, sy: 0.7, sz: 4.4, color: 0xf8f0de, cell: foot });
  C.sys.trim('neon', { x: X, y: base + 3.4, z: Z + 11.8, sx: 2.4, sy: 3.8, sz: 0.1, color: 0xffb060, boost: 1.1, cell: foot });
  C.painter.glow(X, Z + 14, 24, 0xffd9a0, 0.5);
  // the little park round its foot
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2, r = 20 + C.rand() * 12;
    C.props.add(C.rand() < 0.5 ? 'pine' : 'tree', X + Math.sin(a) * r, Z + Math.cos(a) * r, {});
  }
}

function buildWharf(C) {
  // Fisherman's Wharf wheel sign on two posts
  const X = -128, Z = -190;
  const s = C.sys.create('wharf-sign', { x: X, z: Z, climbable: false });
  const posts = [];
  for (const ox of [-8, 8]) {
    let prev = null;
    for (let j = 0; j < 4; j++) {
      const c = s.cell(X + ox, (j + 0.5) * 4.5, Z, 2.2, 4.5, 2.2, { level: j, color: new THREE.Color(0x2a4a68), style: STYLE.STONE, col: `p${ox}`, hp: 26 });
      if (prev) c.down.push(prev.i);
      prev = c;
      posts.push(c);
    }
  }
  const [cv, g] = makeCanvas(640, 640);
  g.translate(320, 320);
  g.strokeStyle = '#8a4a24';
  g.fillStyle = '#8a4a24';
  g.lineCap = 'round';
  g.lineWidth = 30;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(Math.cos(a) * 300, Math.sin(a) * 300);
    g.stroke();
  }
  g.fillStyle = '#f3e4c0';
  g.beginPath();
  g.arc(0, 0, 238, 0, Math.PI * 2);
  g.fill();
  g.lineWidth = 36;
  g.stroke();
  // a crab, for the Emperor of the Wharf
  g.fillStyle = '#d8432c';
  g.beginPath();
  g.ellipse(0, 12, 92, 58, 0, 0, Math.PI * 2);
  g.fill();
  g.lineWidth = 16;
  g.strokeStyle = '#d8432c';
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.moveTo(sx * 74, 14 + i * 16);
      g.quadraticCurveTo(sx * 150, 4 + i * 26, sx * 138, 52 + i * 26);
      g.stroke();
    }
    g.beginPath();
    g.moveTo(sx * 60, -22);
    g.lineTo(sx * 112, -58);
    g.stroke();
    g.beginPath();
    g.arc(sx * 124, -76, 32, sx > 0 ? -0.6 : Math.PI + 0.6, sx > 0 ? 5 : Math.PI - 5, sx < 0);
    g.lineTo(sx * 124, -76);
    g.fill();
    g.fillStyle = '#20120c';
    g.beginPath();
    g.arc(sx * 26, -30, 10, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#d8432c';
  }
  neonText(g, "FISHERMAN'S", 0, -148, { size: 62, color: '#1d3f70', core: '#1d3f70', blur: 0, maxWidth: 380 });
  neonText(g, 'WHARF', 0, 150, { size: 88, color: '#1d3f70', core: '#1d3f70', blur: 0, maxWidth: 380 });
  const tex = canvasTexture(cv);
  C.riders.add(s, [posts[3], posts[7]], 0.9, (part) => {
    const panel = signPanel(C.U, part, tex, 22, 22, { box: false, thickness: 1.2, boost: 0.98 });
    panel.position.set(X, 27, Z + 0.4);
    return panel;
  }, { halfH: 2, color: 0xd8432c });
  // braces, lanterns and rope-wrapped feet
  for (const [cell, ox] of [[posts[3], -8], [posts[7], 8]]) {
    strut(C, 'box', [X + ox, 11, Z], [X + ox * 0.35, 17.4, Z], 0.8, { color: 0x2a4a68, cell });
    C.sys.trim('box', { x: X + ox, y: 18.4, z: Z, sx: 3, sy: 0.8, sz: 3, color: 0xf0e4c8, cell });
    C.sys.trim('bulb', { x: X + ox, y: 19.8, z: Z, sx: 1.7, sy: 2, sz: 1.7, color: 0xffd090, boost: 1.4, cell });
  }
  for (const c of [posts[0], posts[4]]) for (const y of [0.5, 1.2, 1.9]) C.sys.trim('cyl', { x: c.x, y, z: Z, sx: 3.6, sy: 0.6, sz: 3.6, color: 0xc8a878, cell: c });
  C.painter.glow(X, Z + 8, 16, 0xffb060, 0.4);
}

function buildPier(C) {
  for (const [n, x] of [[0, 118], [1, 144]]) {
    const { s, g } = tower(C, `pier39-${n}`, { x, z: -217, w: 18, d: 24, nx: 3, nz: 3, levels: 2, levelH: 4.6, style: STYLE.VICTORIAN, color: n ? 0x6a8aa0 : 0xa86848, hp: 14 });
    for (let k = 0; k < 3; k++) {
      C.sys.trim('gable', { x, y: 9.2, z: -217 - 8 + k * 8, sx: 20, sy: 5, sz: 8.05, color: 0x4a3a38, cell: g.at(1, 1, k) });
    }
    shops(C, g, ['+z', n ? '-x' : '+x', n ? '+x' : '-x'], { color: n ? 0xe8e0d0 : 0x2a5a6a, seed: n + 40 });
    belt(C, g, [0], 0xf0e8d8, { h: 0.5, out: 0.6 });
    // cupola with a weathervane
    const c = g.at(1, 1, 1);
    C.sys.trim('box', { x, y: 14.4, z: -217, sx: 3.6, sy: 3.4, sz: 3.6, color: 0xf0e8d8, cell: c });
    C.sys.trim('neon', { x, y: 14.8, z: -217, sx: 3.7, sy: 1.4, sz: 2.2, color: 0xffc070, boost: 1.05, cell: c });
    C.sys.trim('pyramid', { x, y: 17.4, z: -217, sx: 4.6, sy: 2.8, sz: 4.6, color: n ? 0x8a3a2c : 0x2a6a6a, cell: c });
    C.sys.trim('cyl', { x, y: 20, z: -217, sx: 0.2, sy: 3, sz: 0.2, color: 0xd8c8a0, cell: c });
    if (!C.low) for (const end of [-1, 1]) piece(C, 'cornice', { x, y: 9.3, z: -217 + end * 12, yaw: end > 0 ? 0 : Math.PI, sx: 19.4, sy: 0.6, sz: 0.9, color: 0xf0e8d8, cell: g.at(1, 1, end > 0 ? 2 : 0) });
    if (n === 0) rooftopSign(C, s, g, '+z', { text: 'PIER 39', color: '#2fe6ff', w: 17, h: 6, inset: -0.9 });
  }
  // the piers stand on piles, with rails, lamps and flags along the edge
  for (const [x0, x1, far] of PIERS) {
    const spots = [], step = C.low ? 14 : 7;
    for (let x = x0; x <= x1 + 0.1; x += (x1 - x0) / Math.round((x1 - x0) / step)) spots.push([x, far]);
    for (let z = far + step; z < SHORE - 2; z += step) spots.push([x0, z], [x1, z]);
    spots.forEach(([x, z], i) => {
      C.sys.trim('cyl', { x, y: -1.2, z, sx: 1.3, sy: 4.4, sz: 1.3, color: 0x5a4030 });
      C.sys.trim('cyl', { x, y: 1.1, z, sx: 1.6, sy: 0.4, sz: 1.6, color: 0xe8dcc8 });
      if (i % 4 === 1 && !C.low) {
        C.sys.trim('cyl', { x, y: 5.4, z, sx: 0.28, sy: 9, sz: 0.28, color: 0xe8e0d4 });
        C.sys.trim('box', { x: x + 1.5, y: 8.9, z, sx: 2.8, sy: 1.7, sz: 0.12, color: [0xd8432c, 0x2a7ac0, 0xf0b428][(i >> 2) % 3] });
      }
    });
    if (!C.low) for (const [ax, az, bx, bz] of [[x0, far, x1, far], [x0, far, x0, SHORE - 3], [x1, far, x1, SHORE - 3]]) for (const y of [1.0, 1.9]) strut(C, 'box', [ax, y, az], [bx, y, bz], 0.16, { color: 0xd8ccb8 });
  }
  // floats for the sea lions, who are the only ones here with a real job
  for (let i = 0; i < 4; i++) {
    C.sys.trim('box', { x: 180.5, y: -1.15, z: -211.5 - i * 8.4, sx: 36, sy: 0.7, sz: 6.2, color: 0x9a7858 });
    if (!C.low) for (let k = 0; k < 9; k++) C.sys.trim('box', { x: 164.5 + k * 4, y: -0.78, z: -211.5 - i * 8.4, sx: 0.3, sy: 0.12, sz: 6.2, color: 0x6a4e38 });
    for (const x of [161.5, 199.5]) C.sys.trim('cyl', { x, y: 0.2, z: -211.5 - i * 8.4, sx: 1.2, sy: 5, sz: 1.2, color: 0x5a4030 });
  }
}

// ---------------------------------------------------------------------------- scenery beyond the arena

function glowMesh(C, geo, { emissive = 1 } = {}) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.1 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uK = { value: emissive };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aGlow;\nvarying vec3 vGlow;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uK;\nvarying vec3 vGlow;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vGlow * uK;');
  };
  mat.customProgramCacheKey = () => 'world-scenery';
  const mesh = new THREE.Mesh(geo, mat);
  C.group.add(mesh);
  C.disposables.push(geo, mat);
  return mesh;
}

function goldenGate(C) {
  const g = new Geo(true);
  const orange = 0xd2432a, dark = 0x8e2c1c;
  const Z = -505, DECK = 34, TOP = 158, HALF = 13;
  const T = [-262, 238];
  const lit = { glow: orange, k: C.night ? 0.42 : 0.2 }; // floodlit after dark
  const fine = !C.low;
  for (const x of T) {
    // concrete pier with a fender, then two legs that step in four times on the way up
    g.box(26, 10, 44, 0x8a7a72, { x, y: 0, z: Z });
    if (fine) { g.box(34, 4, 54, 0x75675f, { x, y: -1, z: Z }); g.box(20, 5, 38, 0x9a8a80, { x, y: 7, z: Z }); }
    for (const side of [-1, 1]) {
      let y = 0;
      const z = Z + side * HALF;
      for (const [h, w] of [[DECK + 4, 11], [40, 9.4], [42, 7.8], [36, 6.4]]) {
        const d = w * 0.8;
        g.box(w, h, d, orange, { x, y: y + h / 2, z, ...lit });
        if (fine) {
          // art deco fluting: three raised ribs on every side, and a set-back collar where the leg steps in
          for (const o of [-0.32, 0, 0.32]) {
            g.box(w * 0.16, h - 3, d + 0.9, orange, { x: x + o * w, y: y + h / 2 - 0.6, z, ...lit });
            g.box(w + 0.9, h - 3, d * 0.16, orange, { x, y: y + h / 2 - 0.6, z: z + o * d, ...lit });
          }
          g.box(w + 1.2, 1.4, d + 1.2, dark, { x, y: y + h - 0.7, z, glow: dark, k: 0.2 });
        } else g.box(w * 0.3, h * 0.96, w * 0.84, dark, { x, y: y + h / 2, z, glow: dark, k: 0.15 });
        y += h;
      }
      if (fine) { g.box(7.6, 1.6, 7, orange, { x, y: y + 0.4, z, ...lit }); g.box(5, 2.2, 4.6, orange, { x, y: y + 1.8, z, ...lit }); }
      g.sphere(1.6, 8, 6, 0xff2010, { x, y: y + 5, z, glow: 0xff2010, k: 4 });
      g.box(1, 4, 1, orange, { x, y: y + 2.8, z, ...lit });
    }
    // portal struts, each with a stepped soffit
    for (const [y, h] of [[66, 7], [102, 6], [132, 5.4], [154, 7]]) {
      g.box(4.8, h, HALF * 2, orange, { x, y, z: Z, ...lit });
      g.box(5.4, h * 0.22, HALF * 2, dark, { x, y: y + h / 2, z: Z, glow: dark, k: 0.15 });
      if (!fine) continue;
      for (let i = -3; i <= 3; i++) g.box(5.6, h * 0.8, 0.9, orange, { x, y, z: Z + i * 2.3, ...lit });
      for (const side of [-1, 1]) for (let i = 0; i < 3; i++) g.box(4.4, 1.7, 5 - i * 1.6, orange, { x, y: y - h / 2 - 0.8 - i * 1.7, z: Z + side * (HALF - 4 - (2.5 - i * 0.8) + 2), ...lit });
    }
    for (const [y0, y1] of [[5, 16], [16, 28]]) {
      g.beam(x, y0, Z - HALF, x, y1, Z + HALF, 1.4, orange, lit);
      g.beam(x, y0, Z + HALF, x, y1, Z - HALF, 1.4, orange, lit);
    }
  }
  if (fine) {
    // concrete pylons where the cables come down, and the steel arch over the old fort
    for (const x of [T[0] - 210, T[0] - 120, T[1] + 120, T[1] + 210]) for (const side of [-1, 1]) {
      g.box(12, DECK + 16, 7, 0xb09a88, { x, y: (DECK + 16) / 2, z: Z + side * 14.5 });
      g.box(9, 4, 5.4, 0xc4ae9a, { x, y: DECK + 17, z: Z + side * 14.5 });
      g.box(13, 1.2, 8, 0x8a7668, { x, y: DECK + 12, z: Z + side * 14.5 });
    }
    for (const side of [-1, 1]) for (let i = 0; i < 12; i++) {
      const p = (n) => [T[1] + 128 + n * 6.2, 4 + 23 * Math.sin((n / 12) * Math.PI)];
      const [x0, y0] = p(i), [x1, y1] = p(i + 1), z = Z + side * 10;
      g.beam(x0, y0, z, x1, y1, z, 1.6, orange, lit);
      if (y1 < DECK - 8) g.beam(x1, y1, z, x1, DECK - 7, z, 0.8, orange, lit);
    }
  }
  // deck and the truss under it
  g.box(1180, 2.4, 24, 0x6a2a20, { x: -20, y: DECK, z: Z, glow: orange, k: 0.12 });
  for (const side of [-1, 1]) {
    const z = Z + side * 11.6;
    g.box(1180, 1, 1, orange, { x: -20, y: DECK - 7, z, ...lit });
    g.box(1180, 0.8, 0.8, orange, { x: -20, y: DECK + 3, z, ...lit });
    if (fine) {
      g.box(1180, 1.1, 1.3, orange, { x: -20, y: DECK - 0.2, z: Z + side * 12.4, ...lit });
      for (let x = -606; x < 560; x += 9) g.box(0.5, 3, 0.5, orange, { x, y: DECK + 1.6, z, ...lit });
    }
    for (let x = -610; x < 560; x += 11) {
      g.beam(x, DECK - 7, z, x + 5.5, DECK, z, 0.8, orange, lit);
      g.beam(x + 5.5, DECK, z, x + 11, DECK - 7, z, 0.8, orange, lit);
    }
  }
  // the great cables: parabolas between anchorages and tower tops
  const spans = [[T[0] - 210, DECK - 4, T[0], TOP, 26], [T[0], TOP, T[1], TOP, TOP - DECK - 7], [T[1], TOP, T[1] + 210, DECK - 4, 26]];
  for (const [x0, y0, x1, y1, sag] of spans) {
    const at = (t) => y0 + (y1 - y0) * t - sag * 4 * t * (1 - t);
    const n = x1 - x0 > 300 ? 64 : 36;
    for (let i = 0; i < n; i++) {
      const a = i / n, b = (i + 1) / n;
      for (const side of [-1, 1]) {
        g.beam(x0 + (x1 - x0) * a, at(a), Z + side * HALF, x0 + (x1 - x0) * b, at(b), Z + side * HALF, 1.7, orange, lit);
      }
    }
    for (let x = x0 + 8; x < x1 - 4; x += 8.6) {
      const y = at((x - x0) / (x1 - x0));
      if (y - DECK < 2) continue;
      for (const side of [-1, 1]) g.box(0.5, y - DECK, 0.5, orange, { x, y: (y + DECK) / 2, z: Z + side * HALF, ...lit });
    }
  }
  for (let x = -600; x < 550; x += 26) {
    g.box(1.1, 1.1, 1.1, 0xfff0c0, { x, y: DECK + (fine ? 9 : 5), z: Z + 11, glow: 0xffd080, k: C.night ? 5 : 3 });
    if (fine) { g.box(0.45, 8, 0.45, orange, { x, y: DECK + 5, z: Z + 11.6, ...lit }); g.box(1.1, 1.1, 1.1, 0xfff0c0, { x: x + 13, y: DECK + 9, z: Z - 11, glow: 0xffd080, k: 3 }); }
  }
  glowMesh(C, g.build());

  // traffic on the bridge
  const n = 56;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  const r = rng(61);
  const cars = [];
  for (let i = 0; i < n; i++) {
    const dir = i % 2 ? 1 : -1;
    cars.push({ x: -600 + r() * 1150, dir, speed: 16 + r() * 10 });
    pos.set([0, DECK + 2.6, Z + dir * 6], i * 3);
    col.set(dir > 0 ? [2.4, 2.0, 1.3] : [2.4, 0.25, 0.15], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({ size: 3.4, vertexColors: true, sizeAttenuation: true });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  C.group.add(points);
  C.disposables.push(geo, mat);
  C.anims.push((dt) => {
    for (let i = 0; i < n; i++) {
      const c = cars[i];
      c.x += c.dir * c.speed * dt;
      if (c.x > 550) c.x = -600;
      if (c.x < -600) c.x = 550;
      pos[i * 3] = c.x;
    }
    geo.attributes.position.needsUpdate = true;
  });
}

function alcatraz(C) {
  const X = 196, Z = -368;
  const g = new Geo(true);
  const rock = new THREE.IcosahedronGeometry(1, 2);
  const p = rock.attributes.position;
  const r = rng(13);
  const jit = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = `${p.getX(i).toFixed(2)}${p.getY(i).toFixed(2)}${p.getZ(i).toFixed(2)}`;
    if (!jit.has(k)) jit.set(k, 0.78 + r() * 0.44);
    const s = jit.get(k);
    p.setXYZ(i, p.getX(i) * s, p.getY(i) * s, p.getZ(i) * s);
  }
  rock.computeVertexNormals();
  g.add(rock, 0x6a5448, { x: X, y: 0, z: Z, sx: 52, sy: 13, sz: 28 });
  g.ico(1, 1, 0x4a5a38, { x: X - 24, y: 7, z: Z + 8, sx: 14, sy: 5, sz: 10 });
  g.ico(1, 1, 0x57473e, { x: X + 30, y: 3, z: Z + 6, sx: 20, sy: 7, sz: 14 });
  // cellhouse
  g.box(46, 11, 15, 0xd8c8a8, { x: X + 4, y: 16, z: Z });
  g.box(48, 1.2, 17, 0x8a7a68, { x: X + 4, y: 22, z: Z });
  for (let i = -9; i <= 9; i++) g.box(1, 4.6, 0.4, 0x2a1c10, { x: X + 4 + i * 2.3, y: 16, z: Z + 7.6, glow: 0xffc060, k: i % 3 ? 1.6 : 0.1 });
  g.box(18, 6, 12, 0xc0a888, { x: X + 32, y: 13, z: Z });
  // lighthouse
  g.cyl(2.1, 3, 26, 10, 0xf0e8d8, { x: X - 26, y: 24, z: Z + 4 });
  g.cyl(3, 3, 1, 10, 0x3a3036, { x: X - 26, y: 37.4, z: Z + 4 });
  g.cyl(1.8, 1.8, 2.8, 8, 0xfff0b0, { x: X - 26, y: 39.3, z: Z + 4, glow: 0xffe080, k: 5 });
  g.cone(2.4, 2.2, 8, 0x8a2a20, { x: X - 26, y: 41.8, z: Z + 4 });
  // water tower
  for (const dx of [-3, 3]) for (const dz of [-3, 3]) g.beam(X + 28 + dx, 12, Z - 8 + dz, X + 28 + dx * 0.6, 27, Z - 8 + dz * 0.6, 0.6, 0x5a3028);
  g.sphere(5, 12, 9, 0xb8a898, { x: X + 28, y: 30, z: Z - 8, sy: 0.85 });
  glowMesh(C, g.build());

  const LEN = 230, beamGeo = new THREE.ConeGeometry(15, LEN, 20, 1, true);
  beamGeo.rotateZ(Math.PI / 2);
  beamGeo.translate(LEN / 2, 0, 0);
  // bright at the lamp, gone at the far end
  const bp = beamGeo.attributes.position, bc = new Float32Array(bp.count * 3), glow = new THREE.Color(0xffd890);
  for (let i = 0; i < bp.count; i++) { const k = (1 - bp.getX(i) / LEN) * (C.night ? 0.42 : 0.24); bc.set([glow.r * k, glow.g * k, glow.b * k], i * 3); }
  beamGeo.setAttribute('color', new THREE.BufferAttribute(bc, 3));
  const beamMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.position.set(X - 26, 39.3, Z + 4);
  C.group.add(beam);
  C.disposables.push(beamGeo, beamMat);
  C.anims.push((dt, t) => { beam.rotation.y = t * 0.55; });
}

function sutro(C) {
  const X = -520, Z = 190, BASE = 70;
  const g = new Geo(true);
  const hill = new THREE.ConeGeometry(230, BASE * 1.35, 22, 3);
  const p = hill.attributes.position;
  const r = rng(41);
  for (let i = 0; i < p.count; i++) if (p.getY(i) < BASE * 0.6) p.setX(i, p.getX(i) * (0.9 + r() * 0.2));
  hill.computeVertexNormals();
  g.add(hill, 0x4a4038, { x: X, y: BASE * 0.55, z: Z });
  // houses stepped down the flanks, sunk a little so they sit in the slope
  const houses = [];
  for (let i = 0; i < 150; i++) {
    const a = r() * Math.PI * 2, d = 40 + r() * 160;
    const y = BASE * 1.22 - (d / 230) * BASE * 1.35;
    houses.push({
      x: X + Math.cos(a) * d, y: y - 4, z: Z + Math.sin(a) * d, w: 6 + r() * 6, h: 7 + r() * 4, d: 6 + r() * 6,
      color: [0xc89888, 0xa8b0c0, 0xd0c0a0, 0xb8909c][(r() * 4) | 0], style: STYLE.VICTORIAN,
    });
  }
  backdrop(C, houses);
  const red = 0xd8482e, white = 0xf0e8e0;
  // three legs pinch at the waist then flare out again
  const levels = [[0, 34], [32, 22], [64, 13], [92, 9], [120, 13], [148, 20]];
  const Y0 = BASE * 1.1;
  const legs = [0, 2.094, 4.189];
  for (let j = 0; j < levels.length - 1; j++) {
    const [h0, r0] = levels[j], [h1, r1] = levels[j + 1];
    const c = j % 2 ? white : red;
    legs.forEach((a, i) => {
      const b = legs[(i + 1) % 3];
      g.beam(X + Math.cos(a) * r0, Y0 + h0, Z + Math.sin(a) * r0, X + Math.cos(a) * r1, Y0 + h1, Z + Math.sin(a) * r1, 3.4, c, { glow: c, k: 0.14 });
      g.beam(X + Math.cos(a) * r1, Y0 + h1, Z + Math.sin(a) * r1, X + Math.cos(b) * r1, Y0 + h1, Z + Math.sin(b) * r1, 2, white, { glow: white, k: 0.1 });
      g.beam(X + Math.cos(a) * r0, Y0 + h0, Z + Math.sin(a) * r0, X + Math.cos(b) * r1, Y0 + h1, Z + Math.sin(b) * r1, 0.9, c, { glow: c, k: 0.1 });
    });
  }
  for (const a of legs) {
    const x = X + Math.cos(a) * 20, z = Z + Math.sin(a) * 20;
    g.beam(x, Y0 + 148, z, x, Y0 + 182, z, 2, red, { glow: red, k: 0.15 });
    for (const h of [150, 166, 183]) g.sphere(1.7, 8, 6, 0xff2010, { x, y: Y0 + h, z, glow: 0xff2010, k: 4 });
  }
  glowMesh(C, g.build());
}

function boats(C) {
  const list = [];
  const r = rng(88);
  const spots = [[-150, -268], [60, -300], [-40, -430], [-300, -340], [320, -300], [-230, -240], [260, -238]];
  spots.forEach(([x, z], i) => {
    const g = new Geo(true);
    if (i < 3) {
      // ferries with lit windows
      g.box(30, 3.4, 9, 0xf0ece4, { y: 1 });
      g.box(30.4, 0.8, 9.4, 0x2a4a80, { y: 0.2 });
      g.box(24, 3, 8, 0xe8e4dc, { y: 4 });
      g.box(23, 1.3, 8.2, 0x20242c, { y: 4.2, glow: 0xffd080, k: 1.3 });
      g.box(8, 2.6, 6, 0xf0ece4, { x: 2, y: 6.6 });
      g.cyl(1, 1.2, 4, 8, 0xc83a28, { x: -5, y: 7 });
    } else {
      g.box(9, 1.6, 3, 0xf4f0e8, { y: 0.5 });
      g.beam(0, 1, 0, 0, 14, 0, 0.3, 0xd8d0c0);
      g.cone(3.6, 11, 3, 0xfff4e4, { x: 1.4, y: 7.5, sz: 0.08, glow: 0xffc090, k: 0.25 });
    }
    const mesh = glowMesh(C, g.build());
    mesh.position.set(x, -1, z);
    mesh.rotation.y = r() * Math.PI * 2;
    list.push({ mesh, phase: r() * 10, speed: i < 3 ? 3 + r() * 2 : 1.2 });
  });
  C.anims.push((dt, t) => {
    for (const b of list) {
      const m = b.mesh;
      m.position.x += Math.cos(m.rotation.y) * b.speed * dt;
      m.position.z -= Math.sin(m.rotation.y) * b.speed * dt;
      if (Math.abs(m.position.x) > 420) m.rotation.y = Math.PI - m.rotation.y;
      if (m.position.z < -470 || m.position.z > -240) m.rotation.y = -m.rotation.y;
      m.position.x = Math.max(-421, Math.min(421, m.position.x));
      m.position.z = Math.max(-471, Math.min(-239, m.position.z));
      m.position.y = -1 + Math.sin(t * 1.1 + b.phase) * 0.3;
      m.rotation.z = Math.sin(t * 0.9 + b.phase) * 0.03;
    }
  });
}

function farLand(C) {
  // hills that the rest of the city climbs
  const xs = samples(-760, 760, 20, [-320, 320]);
  const zs = samples(-200, 760, 20, [320]);
  const sprawl = apronTextures(C.night);
  const geo = new THREE.BufferGeometry();
  const pos = [], uv = [], idx = [];
  for (const z of zs) for (const x of xs) {
    const inside = Math.abs(x) < 319 && z < 319;
    pos.push(x, inside ? -8 : farHeight(x, z), z);
    uv.push(x / 120, -z / 120);
  }
  for (let k = 0; k < zs.length - 1; k++) for (let i = 0; i < xs.length - 1; i++) {
    const a = k * xs.length + i, b = a + 1, c = a + xs.length, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ map: sprawl.map, roughness: 1, ...(C.night ? { emissiveMap: sprawl.light, emissive: 0xffffff, emissiveIntensity: 0.9 } : {}) });
  const mesh = new THREE.Mesh(geo, mat);
  C.group.add(mesh);
  C.disposables.push(geo, mat, sprawl.map, sprawl.light);

  const far = [];
  const pastel = [0xe8b0a0, 0xd8c8b0, 0xb8c8d0, 0xf0d8a8, 0xc8b0c8, 0xe0e0d8, 0xc89880];
  for (let x = -520; x <= 520; x += 21) {
    for (let z = SHORE + 10; z <= 520; z += 21) {
      if ((Math.abs(x) < 268 && z < 268) || nearFreeway(x)) continue;
      if (C.rand() < (C.low ? 0.6 : 0.3)) continue;
      const downtown = z > 270 && Math.abs(x) < 190 && C.rand() < 0.1;
      const h = downtown ? C.rand.range(34, 80) : C.rand.range(6, 15);
      const bx = x + C.rand.range(-5, 5), bz = z + C.rand.range(-5, 5);
      far.push({
        x: bx, z: bz, y: Math.max(0, farHeight(bx, bz)) - 1, w: C.rand.range(9, 17), d: C.rand.range(9, 17), h,
        color: downtown ? C.rand.pick([0x7a8898, 0xa89888, 0x687888]) : C.rand.pick(pastel),
        style: downtown ? STYLE.GLASS : C.rand.pick([STYLE.VICTORIAN, STYLE.BRICK, STYLE.STUCCO, STYLE.VICTORIAN]),
      });
    }
  }
  backdrop(C, far);
}

// ---------------------------------------------------------------------------- the two times of day

const SUNSET = {
  night: false,
  uNight: 0.52,
  skyTop: 0x1c3a86, skyMid: 0xa8688c, skyHor: 0xffa862, skyLow: 0x70505c,
  glintDir: new THREE.Vector3(-0.52, 0.125, -0.845), glint: 0xffa452,
  sky: { clouds: { cover: 0.5, lit: 0xff9048, dark: 0x4c3c68, under: 0x8c3c48 } },
  fog: [0x9484a4, 340, 1500],
  mist: { dir: new THREE.Vector3(-0.52, 0.125, -0.845), color: 0xffb060, amount: 0.9, density: 0.0023, falloff: 0.024, start: 130, max: 0.7 },
  hemi: [0xd0bcd8, 0x74504c, 0.72],
  sun: { color: 0xffb468, intensity: 3.8, dir: new THREE.Vector3(-0.78, 0.42, 0.4) },
  rim: { color: 0xff7a48, intensity: 1.5, dir: new THREE.Vector3(-0.3, 0.13, -0.9) },
  fill: { color: 0x98a4f0, intensity: 0.5, dir: new THREE.Vector3(0.75, 0.35, 0.55) },
  points: [],
  groundLight: 0.5,
  look: {
    sunColor: 0xffb070, rays: 0.75, envIntensity: 0.32,
    grade: { lift: [0.004, 0.0, 0.01], gamma: [1.02, 1.0, 0.98], gain: [1.06, 1.0, 0.94], saturation: 1.08, contrast: 1.06, vignette: 0.26 },
  },
};

/** After dark the city belongs to the signs: a cold blue bay under a big moon, warm windows, cyan and magenta in the streets. */
const NIGHT = {
  night: true,
  uNight: 1,
  wet: 0.55,
  skyTop: 0x02040f, skyMid: 0x0e1a48, skyHor: 0x2c3a78, skyLow: 0x0c1226,
  moonDir: new THREE.Vector3(-0.3, 0.3, -0.9),
  glintDir: new THREE.Vector3(-0.3, 0.3, -0.9), glint: 0xa8bcf0,
  sky: { moonSize: 0.06, glowA: 0x8a3a60, glowB: 0x0c5a78, clouds: { cover: 0.42, lit: 0x56689e, dark: 0x080c22, under: 0x4a2a62 } },
  fog: [0x1e2a58, 340, 1500],
  mist: { dir: new THREE.Vector3(-0.2, 0.05, -1), color: 0x3a5a9c, amount: 0.6, density: 0.0032, falloff: 0.026, start: 110, max: 0.76 },
  hemi: [0x9cb0e4, 0x282a3a, 0.85],
  sun: { color: 0xc4d6ff, intensity: 2.1, dir: new THREE.Vector3(-0.55, 0.66, 0.42) },
  rim: { color: 0xff6aa8, intensity: 1.2, dir: new THREE.Vector3(0.66, 0.34, -0.66) },
  fill: { color: 0x2ad8e8, intensity: 0.75, dir: new THREE.Vector3(-0.86, 0.22, -0.26) },
  points: [[0, 28, -30, 0xffc890, 0.55, 130], [-60, 18, 40, 0x50e0ff, 0.55, 110], [60, 18, 40, 0xff70b8, 0.55, 110]],
  groundLight: 0.74,
  look: {
    sunColor: 0x9cb4ff, rays: 0.32, envIntensity: 0.38,
    grade: { lift: [0.0, 0.0, 0.006], gamma: [1.0, 1.01, 1.02], gain: [1.02, 1.01, 1.03], saturation: 1.04, contrast: 1.08, vignette: 0.3 },
  },
};

// ---------------------------------------------------------------------------- the city

/** Something parked at the kerb: nearly half of it drives itself, when it feels like it. */
function park(C, x, z, yaw) {
  const r = C.rand();
  if (r < 0.44) car(C, x, z, yaw, 'robotaxi', C.rand.pick([0xffffff, 0xffffff, 0xc8f4ff, 0xffe4c8]));
  else car(C, x, z, yaw, r < 0.54 ? 'taxi' : undefined);
}

export function buildSanFrancisco(C) {
  C.groundStatic = groundStatic;
  const P = C.painter;
  paint(P);

  const ai = aiCity(C, { tower, lowestGround, glowMesh }), { B } = ai;
  buildPyramid(C);
  buildFogSpire(C, ai.A);
  buildFerry(C);
  buildSquare(C);
  buildCoit(C);
  buildVictorians(C);
  buildWharf(C);
  buildPier(C);

  // --- downtown blocks
  {
    const { s, g } = tower(C, 'sutter-building', {
      x: -58, z: 98, w: 40, d: 36, nx: 6, nz: 5, levels: 9, style: STYLE.OFFICE, color: 0xc79a78, setback: massing(6, 5, [[6, { x: [2, 0] }]]),
    });
    B.sutter = { s, g };
    crown(C, g, 0xf0d8b8, { size: 1.2 });
    belt(C, g, [2, 5], 0xf0d8b8, { h: 0.7 });
    ribs(C, g, 0xd8b090, { from: 3 });
    shops(C, g, ['+x', '-x', '+z'], { color: 0x4a3a34, seed: 31 });
    photoBoard(C, s, faceCells(g, '-z', 7, 8), PHOTOS.danzig, { x: -51.3, y: 50.5, z: 81.5, w: 18, h: 18, yaw: Math.PI, caption: 'DANZIG FOR MAYOR' });
    marquee(C, s, g, '-z', { text: 'NAPS FOR ALL', color: '#ffb020' });
    roofClutter(C, g, ['watertower', 'ac', 'dish']);
    rooftop(C, g, ['stairhead', 'plant'], { color: 0xc79a78, seed: 31 });
  }
  {
    const { s, g } = tower(C, 'market-glass', {
      x: 58, z: 98, w: 38, d: 36, nx: 5, nz: 5, levels: 13, style: STYLE.GLASS, color: 0x5c7c9c, hp: 19, setback: massing(5, 5, [[9, { x: [0, 2] }]]),
    });
    B.market = { s, g };
    crown(C, g, 0xc8d8e8, { size: 0.7 });
    ribs(C, g, 0xc8d8e8, { w: 0.4, out: 0.7 });
    belt(C, g, [0, 8], 0xc8d8e8, { h: 0.8, out: 0.9 });
    rooftop(C, tier(g, { x: [3, 0], levels: 9 }), ['plant', 'stairhead'], { seed: 32 });
    photoBoard(C, s, faceCells(g, '-z', 11, 12), PHOTOS.pumpkin, { x: 50.4, y: 69, z: 81.5, w: 18, h: 18, yaw: Math.PI, caption: 'PUMPKIN FOR PARKS' });
    roofClutter(C, tier(g, { levels: 13, open: true }), ['ac', 'ac', 'dish']);
  }
  refineProps(C, ['cablecar', 'watertower', 'pickup']);
  const blocks = [
    // x, z, w, d, levels, style, color, setback steps, walls that face the arena, name for the billboards
    [-84, -122, 14, 40, 7, STYLE.STUCCO, 0xd8b898, null, ['+z', '-x'], 'stucco7'],
    [94, -122, 20, 40, 11, STYLE.OFFICE, 0xb0a4a8, [[8, { z: [2, 0] }]], ['+z', '+x'], 'office11'],
    [-58, 188, 40, 40, 17, STYLE.GLASS, 0x47637e, [[8, { z: [2, 0] }], [13, { x: [0, 2], z: [2, 0] }]], ['-z', '+x'], 'glass17'],
    [58, 188, 38, 38, 21, STYLE.OFFICE, 0x9a8a8c, [[10, { x: [2, 0] }], [16, { x: [2, 0], z: [2, 0] }]], ['-z', '-x'], 'office21'],
    [-176, 190, 44, 40, 11, STYLE.OFFICE, 0xd0b898, [[6, { x: [0, 2] }], [9, { x: [0, 2], z: [2, 0] }]], ['-z', '+x'], 'west11'],
    [180, 190, 40, 40, 14, STYLE.GLASS, 0x4e6478, [[8, { x: [2, 0] }], [11, { x: [2, 0], z: [2, 0] }]], ['-z', '-x'], 'east14'],
    [-214, -110, 16, 36, 5, STYLE.BRICK, 0x8a4a3a, null, ['+z'], 'brick5'],
    [216, 190, 22, 30, 7, STYLE.BRICK, 0xa06048, null, ['-z'], 'brick7'],
    [-58, 232, 40, 16, 6, STYLE.BRICK, 0x885040, [[4, { x: [3, 0] }]], ['+x'], 'back6'],
    [58, 232, 40, 16, 8, STYLE.OFFICE, 0xa89890, null, ['-x'], 'back8'],
    [-180, 232, 40, 16, 5, STYLE.STUCCO, 0xd8b8a8, null, ['+x'], 'back5'],
  ];
  blocks.forEach(([x, z, w, d, levels, style, color, steps, view, name], n) => {
    const base = lowestGround(x, z, w, d), nx = Math.max(2, Math.round(w / 7.4)), nz = Math.max(2, Math.round(d / 7.4));
    const { s, g } = tower(C, `sf-block-${n}`, { x, z, w, d, nx, nz, levels, style, color, setback: steps ? massing(nx, nz, steps) : undefined }, { base });
    B[name] = { s, g };
    roofClutter(C, steps ? tier(g, { levels: steps[0][0], open: true }) : g, n % 2 ? ['watertower', 'ac'] : ['ac', 'dish']);
    dress(C, g, { style, light: new THREE.Color(color).multiplyScalar(1.5).getHex(), view, n });
    if (levels >= 14) {
      const top = g.at(nx >> 1, levels - 1, nz >> 1);
      C.sys.trim('cyl', { x: top.x, y: base + levels * 4.5 + 9, z: top.z, sx: 0.7, sy: 18, sz: 0.7, color: 0xd8d0c8, cell: top });
      C.sys.trim('bulb', { x: top.x, y: base + levels * 4.5 + 18.5, z: top.z, sx: 1.7, sy: 1.7, sz: 1.7, color: 0xff3020, boost: 2.6, cell: top, anim: [ANIM.BLINK, n * 0.2, 0.6] });
    }
  });

  // --- street furniture
  const globes = [];
  for (let z = -144; z <= 224; z += 24) {
    if (Math.abs(z + 62) < 16 || Math.abs(z - 58) < 15 || Math.abs(z - 150) < 15) continue;
    globes.push([-21.5, z, 0], [21.5, z, Math.PI]);
  }
  for (let x = -228; x <= 228; x += 28) if (Math.abs(x) > 26) globes.push([x, -193, Math.PI / 2]);
  lamps(C, globes, { kind: 'globe', radius: 10, alpha: 0.4, color: 0xffc070 });
  for (const x of [-22, 22]) for (const z of [-30, -12, 10, 30]) C.props.add('palm', x * 2.55, z, {});
  for (let x = -220; x <= 220; x += 22) {
    if (Math.abs(x) < 34 || Math.abs(Math.abs(x) - 118) < 14) continue;
    C.props.add('palm', x, -147 + C.rand.range(-0.5, 0.5), { yaw: C.rand() * 6 });
  }
  for (let i = 0; i < 26; i++) {
    const x = C.rand.range(-228, -136), z = C.rand.range(-2, 42);
    if (Math.abs(x + 182) < 9 && Math.abs(z - 18) < 9) continue;
    C.props.add(C.rand() < 0.3 ? 'pine' : 'tree', x, z, {});
  }

  // parked cars
  for (let z = -140; z <= 232; z += 14) {
    if (Math.abs(z + 62) < 18 || Math.abs(z - 58) < 17 || Math.abs(z - 150) < 17) continue;
    if (C.rand() < 0.5) park(C, -14.6, z, 0);
    if (C.rand() < 0.5) park(C, 14.6, z + 5, Math.PI);
  }
  for (let x = -224; x <= 224; x += 17) {
    if (Math.abs(x) < 70 || Math.abs(Math.abs(x) - 118) < 16) continue;
    if (C.rand() < 0.55) park(C, x, -55, Math.PI / 2);
    if (C.rand() < 0.45) park(C, x, 143, -Math.PI / 2);
  }
  car(C, -46, 14, 0.4, 'robotaxi', 0xffffff);
  car(C, 46, -20, -0.6, 'robotaxi', 0xffffff);
  car(C, 50, 22, 2.4, 'sports', 0xd23a2e);
  car(C, -52, -10, -1.2, 'sedan', 0x2b63c9);
  car(C, -36, -54, 1.57, 'bus', 0xc8402c);
  car(C, -96, 30, Math.PI / 2, 'cablecar', 0xffffff);
  car(C, 122, -76, 0, 'cablecar', 0xffffff);

  const move = (kind, axis, at, pos, dir, speed, from = -270, to = 270, color) => {
    const p = car(C, axis === 'z' ? at : pos, axis === 'z' ? pos : at, 0, kind, color);
    C.props.drive(p, { axis, at, from, to, dir, speed });
  };
  move('cablecar', 'z', 122, 40, 1, 11, -144, 264, 0xffffff);
  move('cablecar', 'z', 122, 180, 1, 11, -144, 264, 0xffffff);
  move('cablecar', 'x', 61, -200, 1, 10, -238, 108, 0xffffff);
  // almost nobody drives themselves any more
  move('robotaxi', 'z', -7.5, -120, 1, 17, -178, 270, 0xffffff);
  move('robotaxi', 'z', -7.5, -60, 1, 17, -178, 270, 0xc8f4ff);
  move('sedan', 'z', -7.5, 120, 1, 17, -178, 270);
  move('robotaxi', 'z', 7.5, 40, -1, 14, -178, 270, 0xffffff);
  move('bus', 'z', 7.5, 180, -1, 14, -178, 270);
  move('sports', 'z', 7.5, -60, -1, 22, -178, 270);
  move('pickup', 'x', -160, -90, 1, 19);
  move('robotaxi', 'x', -172, 80, -1, 19, undefined, undefined, 0xffffff);
  move('robotaxi', 'x', -172, -60, -1, 19, undefined, undefined, 0xffe4c8);
  move('robotaxi', 'x', 153, 90, -1, 17, undefined, undefined, 0xffffff);
  move('sedan', 'x', 147, 0, 1, 18);

  ai.finish();

  farLand(C);
  goldenGate(C);
  alcatraz(C);
  sutro(C);
  boats(C);

  // --- the bay
  const water = waterMesh(-920, -920, 920, SHORE + 0.3, -1.4, waterMaterial(C.U, {
    deep: C.night ? 0x050d20 : 0x14304a, shallow: C.night ? 0x0e2c40 : 0x2f6a72, opacity: 0.97, quality: C.quality, flow: [0.7, 0.9], chop: 0.6,
    shores: [[SHORE, 1]], boxes: [...PIERS.map(([x0, x1, far]) => [x0, far, x1, SHORE]), [-270, -512, -254, -498], [230, -512, 246, -498]],
    lights: [[-20, 20, -205, 0x804818], [30, 20, -205, 0x804818], [0, 66, -205, 0x90601c], [196, 39, -364, 0xa08040], [-262, 40, -505, 0x702010], [238, 40, -505, 0x702010], [130, 14, -220, 0x205870], [-128, 20, -192, 0x703018]],
  }));
  C.group.add(water);
  C.disposables.push(water.geometry, water.material);

  // --- the hills across the bay and behind town
  const ridges = mountainRing({
    radius: 690, depth: 200, seed: 31, base: -12,
    heightAt: (a) => {
      const north = Math.max(0, -Math.cos(a));
      const west = Math.max(0, -Math.sin(a));
      return 44 + 66 * north * north + 30 * west + 14 * Math.sin(a * 6) * Math.sin(a * 3 + 2);
    },
    ...(C.night
      ? { rock: 0x0e1226, rockHi: 0x1a2240, haze: 0x33406e, hazeAmount: 0.8, light: new THREE.Vector3(-0.3, 0.5, -0.5), lightColor: 0x7088c8, ambient: 0.35, hazeHeight: 40 }
      : { rock: 0x33304a, rockHi: 0x5a4a5c, haze: 0xe89468, hazeAmount: 0.85, light: new THREE.Vector3(-0.85, 0.35, -0.1), lightColor: 0xffa060, ambient: 0.5, hazeHeight: 48 }),
  });
  C.group.add(ridges);
  C.disposables.push(ridges.geometry, ridges.material);

  const fog = new FogBanks(C.group, [
    { x: -270, y: 14, z: -476, w: 300, h: 52, o: 1, speed: 3 },
    { x: 160, y: 10, z: -486, w: 340, h: 44, o: 1, speed: 2.4 },
    { x: 260, y: 30, z: -540, w: 260, h: 70, o: 0.9, speed: 2 },
    { x: -340, y: 34, z: -545, w: 300, h: 90, o: 0.95, speed: 1.6 },
    { x: -60, y: 54, z: -600, w: 420, h: 80, o: 0.7, speed: 2.6 },
    { x: 40, y: 8, z: -340, w: 240, h: 26, o: 0.55, speed: 3.4 },
    { x: -200, y: 7, z: -300, w: 220, h: 22, o: 0.5, speed: 2.8 },
    { x: 300, y: 9, z: -420, w: 260, h: 30, o: 0.6, speed: 2.2 },
    { x: -520, y: 112, z: 180, w: 300, h: 54, o: 0.6, speed: 1.4, range: 140 },
  ], C.night ? { color: 0x5468a0, opacity: 0.3 } : { color: 0xffc4a8, opacity: 0.5 });
  C.anims.push((dt, t) => fog.update(t));

  const theme = C.night ? NIGHT : SUNSET;
  ai.fog.theme = theme;
  return {
    xs: samples(-GROUND_EXTENT, GROUND_EXTENT, 5, [-84.5, -84, 84, 84.5, 105.5, 106, 156, 156.5]),
    zs: samples(-GROUND_EXTENT, GROUND_EXTENT, 5, [-234.5, -234, -228.5, -228, SHORE - 0.5, SHORE]),
    groundHeight: groundStatic,
    isWater: (x, z) => z < SHORE,
    apron: false,
    dispose: () => { fog.dispose(); ai.dispose(); },
    weather: (w) => ai.fog.weather(w),
    play: (dt, match) => ai.play(dt, match),
    onDamage: (center, radius, power, dir) => ai.drones.damage(center, radius, power, dir),
    spawns: [new THREE.Vector3(-35, 0, -2), new THREE.Vector3(35, 0, -2), new THREE.Vector3(0, 0, -60), new THREE.Vector3(0, 0, 34)],
    preview(t, position, target) {
      const a = Math.sin(t * 0.08) * 0.62;
      const d = 228 + 34 * Math.sin(t * 0.055 + 2);
      position.set(Math.sin(a) * d, 66 + 36 * (0.5 - 0.5 * Math.cos(t * 0.1)), -90 + Math.cos(a) * d);
      target.set(Math.sin(t * 0.045) * 12, 44, -150);
    },
    theme,
  };
}
