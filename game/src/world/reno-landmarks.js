// The sights that make Reno look like Reno: the golden dome, the courthouse, the Space Whale and the steel letters
// on City Plaza, the bowling stadium, the first arch, the ballpark, the climbing wall, and balloons over the river.
import * as THREE from 'three';
import { Geo, makeCanvas, canvasTexture } from './util.js';
import { patchParts, eachWall, crown, belt, ribs, band, strut, rooftop, balconies } from './parts.js';
import { massing, tier } from './structures.js';
import { neonText, signPanel, tagPart } from './decor.js';
import { STYLE, ANIM, faceCells, wallSign, marquee, rooftopSign, bulbRow } from './kit.js';

const PINK = 0xff2fa8, CYAN = 0x1fd8ff, GOLD = 0xffb327, PURPLE = 0x9a4dff, RED = 0xff3038;
const CREAM = 0xe8dcc2, STEEL = 0x9aa4b4;

/** A mesh made of one Geo, tagged so that it fades and falls with its building. */
function solid(C, geo, part, { roughness = 0.5, metalness = 0.15 } = {}) {
  const m = new THREE.Mesh(tagPart(geo.build(), part), patchParts(new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness }), C.U, { glow: true }));
  m.castShadow = !C.low;
  return m;
}

function plate(C, w, h, border, draw) {
  return C.atlas.rect(w, h, (ctx, W, H) => {
    ctx.fillStyle = '#0d0714';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = border;
    ctx.lineWidth = 7;
    ctx.strokeRect(5, 5, W - 10, H - 10);
    draw(ctx, W, H);
  });
}

/** Plain painted letters: a neon look washes out on a sign this close to the street. */
export function letters(ctx, text, x, y, size, color, maxWidth) {
  ctx.font = `${size}px Impact, "Arial Black", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, x, y, maxWidth);
}

// ---------------------------------------------------------------------------- south bank

/** The performing arts centre under its gold geodesic dome. Locals call it the Golden Turtle, so here it is one. */
export function buildGoldenDome(C, X, Z) {
  const R = 20, wall = 4.5, y0 = 2;
  const s = C.sys.create('golden-turtle', { x: X, z: Z, climbable: false, collapseFrac: 0.5, levelFrac: 0.4, maxCant: 1 });
  s.landmark = 'the Golden Turtle';
  const ring = s.ring({ x: X, z: Z, radius: R + 1, segments: 18, levels: 1, depth: 4, style: STYLE.STONE, color: 0xcfc4b0, coreColor: 0x544a3c, hp: 26 });
  const tones = [0xe0a02c, 0xf0b83c, 0xc98a1e, 0xffcf5c, 0xd8962a];
  const bands = 6;
  const rows = s.dome({ x: X, z: Z, radius: R, y: y0, bands, size: 6.6, prev: ring.seg[0], level: 1, style: STYLE.ARCH, color: 0xe0a02c, hp: 22, colorFn: (i, b) => tones[(i * 3 + b * 2) % tones.length] });
  const cap = s.cell(X, y0 + R - 1.2, Z, 7.6, 2, 7.6, { level: 1 + bands, col: 'cap', color: new THREE.Color(0xffd060), style: STYLE.ARCH, hp: 22, grounded: false });
  cap.down.push(...rows[bands - 1].map((c) => c.i));
  // the triangles of a geodesic dome: a dark seam round every panel and one across it
  for (const [n, row] of rows.entries()) for (const [i, c] of row.entries()) {
    const at = (x, y) => new THREE.Vector3(x, y, c.sz / 2 + 0.12).applyQuaternion(c.q).add(new THREE.Vector3(c.x, c.y, c.z)).toArray();
    const w = c.sx / 2.16, h = c.sy / 2.1, flip = (i + n) % 2 ? 1 : -1;
    strut(C, 'box', at(-w * flip, -h), at(w * flip, h), 0.34, { color: 0x6a4410, cell: c });
    if (C.low) continue;
    strut(C, 'box', at(-w, -h), at(w, -h), 0.34, { color: 0x6a4410, cell: c });
    C.sys.trim('bulb', { x: at(-w, -h)[0], y: at(-w, -h)[1], z: at(-w, -h)[2], sx: 0.8, sy: 0.8, sz: 0.8, color: 0xfff0b0, boost: 1.8, cell: c, anim: [ANIM.TWINKLE, (i * 0.37 + n * 0.21) % 1, 0.7] });
  }
  // a turtle's head and feet peek out from under the shell
  const front = ring.seg[0];
  C.riders.add(s, [front[8], front[9], front[10]], 0.6, (part) => {
    const g = new Geo(true), skin = 0x4f8a4a, warm = { glow: 0x1c3a18, k: 0.8 };
    g.sphere(4.2, 20, 14, skin, { y: 5.2, z: -4, sy: 0.85, ...warm });
    g.cyl(2.7, 3.2, 7, 14, 0x477f43, { y: 3.6, z: 0.4, rx: 0.9, ...warm });
    for (const x of [-1.9, 1.9]) {
      g.sphere(1.15, 12, 9, 0xffffff, { x, y: 6.7, z: -7, glow: 0xffffff, k: 0.35 });
      g.sphere(0.55, 9, 7, 0x0a0a10, { x: x * 1.05, y: 6.8, z: -7.95 });
    }
    g.torus(2, 0.2, 6, 14, 0x2a4a28, { y: 4.7, z: -6.6, rx: 0.2, sy: 0.4 });
    for (const x of [-15, 15]) {
      g.sphere(4.4, 16, 10, 0x477f43, { x, y: 1, z: 5.4, sy: 0.62, ...warm });
      for (const o of [-1.8, 0, 1.8]) g.sphere(0.7, 8, 6, 0xe8dcb0, { x: x + o, y: 0.7, z: 1.4 });
    }
    const m = solid(C, g, part, { roughness: 0.7 });
    m.position.set(X, 0, Z - R - 4);
    return m;
  }, { halfH: 3, color: 0x7dff6a });
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    C.sys.trim('neon', { x: X + Math.sin(a) * (R + 1.3), y: wall + 0.3, z: Z + Math.cos(a) * (R + 1.3), yaw: a, sx: 8, sy: 0.5, sz: 0.5, color: GOLD, boost: 1.5, cell: front[i], anim: [ANIM.CHASE, i / 9, 0.5] });
  }
  const rect = plate(C, 640, 140, '#ffd24a', (g, W, H) => {
    letters(g, 'THE GOLDEN TURTLE', W / 2, 54, 70, '#f0a020', W - 40);
    letters(g, 'TONIGHT: CATS, THE LAWSUIT', W / 2, 110, 36, '#c8c0b0', W - 60);
  });
  for (const x of [-13, 13]) C.sys.trim('cyl', { x: X + x, y: 5.4, z: Z - R - 2, sx: 0.8, sy: 10.8, sz: 0.8, color: 0x8a6a2a, cell: front[x < 0 ? 10 : 8] });
  wallSign(C, s, [front[8], front[9], front[10]], rect, { x: X, y: 13.4, z: Z - R - 2.4, w: 30, h: 6.6, yaw: Math.PI, color: GOLD, anim: [ANIM.FLICKER, 0.3, 0] });
  C.painter.glow(X, Z - R - 5, 32, GOLD, 0.6, 1.3, 0.8);
}

/** The county courthouse, where half the country once came for a quick divorce. */
export function buildCourthouse(C, X, Z) {
  const W = 52, D = 24;
  const s = C.sys.create('courthouse', { x: X, z: Z });
  s.landmark = 'the County Courthouse';
  const g = s.grid({ x: X, z: Z, w: W, d: D, nx: 8, nz: 4, levels: 3, levelH: 5, style: STYLE.STONE, color: CREAM, hp: 26, setback: massing(8, 4, [[2, { x: 1 }]]) });
  crown(C, g, 0xf4ecd8, { size: 1.2 });
  belt(C, g, [0], 0xf4ecd8, { h: 0.7 });
  ribs(C, g, 0xf4ecd8, { from: 0, to: 1, w: 0.9 });
  const zf = Z - D / 2, porch = faceCells(g, '-z', 0, 1), top = faceCells(g, '-z', 1, 1);
  const near = (list, x) => list.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a));
  // steps, six columns and a pediment with a pair of scales
  for (let i = 0; i < 4; i++) C.sys.trim('box', { x: X, y: 0.3 + i * 0.5, z: zf - 8 + i * 1.3, sx: 32 - i, sy: 0.6 + i * 0.1, sz: 2.4, color: 0xd8ccb4, cell: near(porch, X) });
  C.sys.trim('box', { x: X, y: 1.1, z: zf - 2, sx: 29, sy: 2.2, sz: 5, color: 0xd8ccb4, cell: near(porch, X) });
  for (let i = 0; i < 6; i++) {
    const x = X - 12.5 + i * 5, c = near(porch, x);
    C.sys.trim('cyl', { x, y: 6.4, z: zf - 3.4, sx: 1.8, sy: 8.6, sz: 1.8, color: 0xfaf4e4, cell: c });
    C.sys.trim('box', { x, y: 2.5, z: zf - 3.4, sx: 2.5, sy: 0.7, sz: 2.5, color: 0xf0e6d0, cell: c });
    C.sys.trim('box', { x, y: 10.8, z: zf - 3.4, sx: 2.7, sy: 0.7, sz: 2.7, color: 0xf0e6d0, cell: c });
    C.sys.trim('neon', { x, y: 2.95, z: zf - 4.9, sx: 1.2, sy: 0.25, sz: 0.25, color: 0xffe0a0, boost: 1.4, cell: c });
  }
  C.sys.trim('box', { x: X, y: 12, z: zf - 2, sx: 30, sy: 1.7, sz: 5.6, color: 0xf4ecd8, cell: near(top, X) });
  C.sys.trim('gable', { x: X, y: 12.8, z: zf - 2, sx: 31.5, sy: 6, sz: 5.8, color: 0xe4d8be, cell: near(top, X + 1) });
  C.sys.trim('bulb', { x: X, y: 15, z: zf - 5, sx: 2.2, sy: 2.2, sz: 0.6, color: GOLD, boost: 1.3, cell: near(top, X) });
  // the dome on its drum of little columns, with a lantern
  const roof = g.cells ? g.cells.filter((c) => c.level === 2) : [];
  const under = [3, 4].flatMap((i) => [1, 2].map((k) => g.at(i, 2, k))).filter(Boolean);
  C.riders.add(s, under.length ? under : roof, 0.6, (part) => {
    const b = new Geo(true), warm = { glow: 0xffc070, k: 0.12 };
    b.cyl(8, 8.6, 1.4, 24, 0xf4ecd8, { y: 0.7 });
    b.cyl(5.6, 5.6, 5, 20, 0xffe6b0, { y: 3.8, glow: 0xffb850, k: 0.9 });
    for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; b.cyl(0.5, 0.5, 5, 8, 0xfaf4e4, { x: Math.sin(a) * 7, y: 3.8, z: Math.cos(a) * 7 }); }
    b.cyl(8, 8, 0.9, 24, 0xf4ecd8, { y: 6.7 });
    b.add(new THREE.SphereGeometry(7.2, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), 0x3fae8e, { y: 7.1, sy: 1.12, glow: 0x1f7a60, k: 0.35 });
    for (let i = 0; i < 12; i++) for (let k = 0; k < 5; k++) {
      const a = (i / 12) * Math.PI * 2, p = (q) => [Math.sin(a) * Math.cos(q) * 7.35, 7.1 + Math.sin(q) * 8.2, Math.cos(a) * Math.cos(q) * 7.35];
      b.beam(...p(k * 0.29), ...p((k + 1) * 0.29), 0.3, 0x2f7a6a);
    }
    b.cyl(1.5, 1.7, 2.6, 12, 0xffe6b0, { y: 16, glow: 0xffc060, k: 1.4 });
    b.cone(2.1, 2.2, 12, 0x3f9a86, { y: 18.4 });
    b.cyl(0.12, 0.12, 5, 6, 0xe8e0d0, { y: 21.6 });
    b.box(2.6, 1.5, 0.1, 0x2a50c8, { x: 1.4, y: 23.2, glow: 0x2a50c8, k: 0.3 });
    const m = solid(C, b, part, { roughness: 0.65, metalness: 0.05 });
    m.position.set(X, 15, Z);
    return m;
  }, { halfH: 5, color: GOLD });
  const rect = plate(C, 640, 96, '#e8d8a8', (c2, w, h) => letters(c2, 'COUNTY COURTHOUSE', w / 2, h / 2 + 3, 66, '#d8b060', w - 40));
  wallSign(C, s, top, rect, { x: X, y: 12, z: zf - 4.95, w: 24, h: 3, yaw: Math.PI, color: 0xffe0a0 });
  const ad = plate(C, 420, 150, '#ff7ac8', (c2, w, h) => {
    letters(c2, 'DIVORCES', w / 2, 50, 70, '#ff4fb0', w - 40);
    letters(c2, 'WHILE-U-WAIT', w / 2, 112, 50, '#b8b0c8', w - 40);
  });
  wallSign(C, s, faceCells(g, '-z', 1, 1).filter((c) => c.x < X - 14), ad, { x: X - 20, y: 7.4, z: zf - 0.9, w: 11, h: 3.9, yaw: Math.PI, color: PINK, anim: [ANIM.FLICKER, 0.6, 0] });
  C.painter.glow(X, zf - 5, 28, 0xffd8a0, 0.55, 1.4, 0.8);
}

// ---------------------------------------------------------------------------- City Plaza, on the river

/** Rings of flat panels along a path: a stained-glass body with steel ribs. */
function glassBody(g, path, n, colors, { glow = 0.75, rib = 0.16 } = {}) {
  const rings = path.map(([y, z, rx, rz]) => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return [Math.sin(a) * rx, y, z + Math.cos(a) * rz];
  }));
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < n; i++) {
    const a = rings[r][i], b = rings[r][(i + 1) % n], c = rings[r + 1][(i + 1) % n], d = rings[r + 1][i];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3));
    geo.computeVertexNormals();
    const col = colors[(i * 5 + r * 3 + ((i * r) % 4)) % colors.length];
    g.add(geo, col, { glow: col, k: glow });
    if (rib) { g.beam(...a, ...d, rib, 0x59616e); g.beam(...a, ...b, rib, 0x59616e); }
  }
}

function whale(g, k, low) {
  const glass = [0x1f7ad8, 0x25b8d8, 0x1a4fb0, 0x5fd8ff, 0x7a4de0, 0x2fe0b0, 0x3060d8];
  // nose down at the plinth end is the tail: she stands on it and looks up
  const path = [
    [0, -2.6, 0.5, 0.35], [2.4, -1.6, 0.9, 0.75], [5, -0.8, 1.6, 1.4], [8.2, 0, 2.6, 2.4], [12, 0.5, 3.4, 3.2],
    [16, 0.5, 3.7, 3.4], [19.6, 0.2, 3.3, 2.9], [22.6, -0.4, 2.2, 1.9], [24.4, -0.9, 0.7, 0.6],
  ].map((p) => p.map((v) => v * k));
  glassBody(g, path, low ? 7 : 11, glass, { rib: low ? 0 : 0.17 * k });
  const flat = (pts, col) => {
    for (let i = 1; i < pts.length - 1; i++) for (const order of [[0, i, i + 1], [0, i + 1, i]]) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(order.flatMap((q) => pts[q].map((v) => v * k)), 3));
      geo.computeVertexNormals();
      g.add(geo, col, { glow: col, k: 0.7 });
    }
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; g.beam(...a.map((v) => v * k), ...b.map((v) => v * k), 0.24 * k, 0x59616e); }
  };
  for (const s of [-1, 1]) {
    flat([[s * 3, 15, 1], [s * 7.4, 13.4, 2.4], [s * 11, 9.4, 3.4], [s * 7.8, 9.8, 2.6], [s * 3.2, 11.6, 1]], s < 0 ? 0x25b8d8 : 0x3060d8);
    flat([[0, 1.4, -2.2], [s * 3.4, 3.2, -4], [s * 6.6, 1.2, -5], [s * 3.4, 0, -3.8]], 0x5fd8ff);
    g.sphere(0.55 * k, 10, 8, 0xfff4d0, { x: s * 2.9 * k, y: 19.6 * k, z: 1.6 * k, glow: 0xffe9a0, k: 2 });
  }
  flat([[0, 9.4, -2.4], [0, 7.4, -4.6], [0, 6.2, -1.6]], 0x7a4de0);
}

/** A mother humpback and her calf in steel and stained glass, lit from inside, noses to the stars. */
export function buildSpaceWhale(C, X, Z) {
  const s = C.sys.create('space-whale', { x: X, z: Z, climbable: false, collapseFrac: 0.35 });
  s.landmark = 'the Space Whale';
  const mk = (x, z, w, h, col) => s.cell(x, h / 2, z, w, h, w, { level: 0, color: new THREE.Color(0x4a4654), style: STYLE.STONE, col, hp: 24, grounded: true });
  const a = [mk(X - 2, Z - 2, 4, 2, 'a'), mk(X + 2, Z - 2, 4, 2, 'b'), mk(X - 2, Z + 2, 4, 2, 'c'), mk(X + 2, Z + 2, 4, 2, 'd')];
  // the frame inside her can be hit at any height
  const spine = [];
  for (let j = 0; j < 4; j++) {
    const c = s.cell(X, 4.6 + j * 5.2, Z, 1.6, 5.2, 1.6, { level: j + 1, color: new THREE.Color(0x59616e), style: STYLE.DOME, col: 'spine', hp: 20, grounded: false });
    c.down.push(...(j ? [spine[j - 1].i] : a.map((q) => q.i)));
    spine.push(c);
  }
  const b = mk(X + 13, Z + 1, 4.4, 1.6, 'e');
  C.riders.add(s, spine.slice(0, 2).concat(a), 0.7, (part) => {
    const g = new Geo(true);
    whale(g, 1, C.low);
    const m = solid(C, g, part, { roughness: 0.3 });
    m.position.set(X, 2, Z);
    m.rotation.y = 0.35;
    return m;
  }, { halfH: 4, color: CYAN });
  C.riders.add(s, [b], 0.9, (part) => {
    const g = new Geo(true);
    whale(g, 0.46, C.low);
    const m = solid(C, g, part, { roughness: 0.3 });
    m.position.set(X + 13, 1.6, Z + 1);
    m.rotation.y = -0.4;
    return m;
  }, { halfH: 2, color: CYAN });
  C.painter.glow(X + 3, Z, 26, 0x40b0ff, 0.75, 1.3, 0.8);
}

// strokes of each letter in a 4 x 6 box: [x, y, w, h, lean]. A stroke rests on the ones listed after it.
const LETTERS = {
  B: [[-1.6, 0.6, 3.2, 1.2, 0], [-1.6, 3.6, 1.2, 4.8, 0, 0], [0.9, 2, 1.2, 1.7, 0, 0], [-0.1, 3.4, 2, 1.1, 0, 2], [0.9, 4.6, 1.2, 1.5, 0, 3], [-0.1, 5.9, 2, 1.1, 0, 4]],
  E: [[0, 0.6, 4, 1.2, 0], [-1.4, 3.3, 1.2, 4.2, 0, 0], [0.6, 3.3, 2.8, 1.1, 0, 1], [0, 6, 4, 1.2, 0, 1]],
  L: [[0, 0.6, 4, 1.2, 0], [-1.4, 3.9, 1.2, 5.4, 0, 0]],
  I: [[0, 0.6, 3, 1.2, 0], [0, 3.3, 1.3, 4.2, 0, 0], [0, 6, 3, 1.2, 0, 1]],
  V: [[0, 0.7, 1.6, 1.4, 0], [-1.1, 3.9, 1.2, 5.6, 0.27, 0], [1.1, 3.9, 1.2, 5.6, -0.27, 0]],
};

/** Seven steel letters, taller than a house, that say what the town says about itself. */
export function buildBelieve(C, x0, Z) {
  const s = C.sys.create('believe', { x: x0 + 18, z: Z, climbable: false, collapseFrac: 0.75, maxCant: 4 });
  s.landmark = 'the BELIEVE sign';
  const k = 1.3;
  [...'BELIEVE'].forEach((ch, n) => {
    const x = x0 + n * 6.4, made = [];
    LETTERS[ch].forEach(([ox, oy, w, h, lean, on], q) => {
      if (ch === 'B' && q === 0) ox = -0.3;
      const c = s.cell(x + ox * k, oy * k, Z, w * k, h * k, 1.9, {
        level: q ? 1 : 0, color: new THREE.Color(STEEL), style: STYLE.DOME, col: `${n}_${q}`, hp: 18, grounded: on === undefined,
        q: lean ? new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, lean)) : undefined,
      });
      if (on !== undefined) c.down.push(made[on].i);
      made.push(c);
      C.sys.trim('neon', { x: c.x, y: c.y, z: Z + 1.15, q: c.q ?? undefined, sx: w > h ? w * k * 0.86 : 0.34, sy: w > h ? 0.34 : h * k * 0.86, sz: 0.3, color: n % 2 ? PINK : 0xffe0b0, boost: 1.5, cell: c, anim: [ANIM.PULSE, n * 0.14, 0.5] });
    });
  });
  C.painter.glow(x0 + 19, Z + 3, 30, 0xff9ac0, 0.5, 1.5, 0.6);
}

// ---------------------------------------------------------------------------- the first arch, the bridge

/** The little arch of 1926, back on its own street beside the river. */
export function buildFirstArch(C, X, Z) {
  const s = C.sys.create('first-arch', { x: X, z: Z, maxCant: 3, levelFrac: 0.3, collapseFrac: 0.4 });
  s.landmark = 'the very first Reno Arch';
  const paint = new THREE.Color(0x8c1f2c), H = 4.4, tops = [];
  for (const px of [X - 15, X + 15]) {
    let prev = null;
    for (let j = 0; j < 4; j++) {
      const c = s.cell(px, (j + 0.5) * H, Z, 2.8, H, 2.8, { level: j, color: paint, style: STYLE.ARCH, col: `p${px}`, hp: 22, grounded: j === 0 });
      if (prev) c.down.push(prev.i);
      for (const sx of [-1.6, 1.6]) C.sys.trim('neon', { x: px + sx, y: c.y, z: Z + 1.6, sx: 0.3, sy: H * 0.95, sz: 0.3, color: 0xffd070, boost: 1.4, cell: c });
      prev = c;
    }
    C.sys.trim('box', { x: px, y: 0.8, z: Z, sx: 4.6, sy: 1.6, sz: 4.6, color: 0xb8a890, cell: prev });
    C.sys.trim('pyramid', { x: px, y: H * 4 + 1.4, z: Z, sx: 3.6, sy: 2.8, sz: 3.6, color: 0xd9a23a, cell: prev });
    tops.push(prev);
  }
  const span = [];
  for (let n = 0; n < 6; n++) {
    const c = s.cell(X - 11.4 + n * 4.56, 17.4, Z, 4.56, 2.8, 1.8, { level: 4, color: paint, style: STYLE.ARCH, col: `b${n}`, hp: 22, grounded: false });
    if (n) { c.lat.push(span[n - 1].i); span[n - 1].lat.push(c.i); }
    span.push(c);
    for (const dx of [-1.5, 0, 1.5]) C.sys.trim('bulb', { x: c.x + dx, y: 16.1, z: Z + 1.1, sx: 0.7, sy: 0.7, sz: 0.7, color: 0xffe0a0, boost: 1.9, cell: c, anim: [ANIM.CHASE, (c.x + dx) * 0.1, 1.1] });
  }
  span[0].down.push(tops[0].i);
  span[5].down.push(tops[1].i);
  const N = 14, bow = (t) => [X - Math.cos(t * Math.PI) * 13.4, 18.8 + Math.sin(t * Math.PI) * 7.6, Z];
  for (let i = 0; i < N; i++) strut(C, 'neon', bow(i / N), bow((i + 1) / N), 0.45, { color: 0xffc060, boost: 1.45, cell: span[Math.min(5, Math.floor((i / N) * 6))] });
  const [cv, g] = makeCanvas(1024, 460);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.font = '230px Georgia, "Times New Roman", serif';
  g.lineWidth = 26;
  g.strokeStyle = '#3a0a10';
  g.strokeText('RENO', 512, 190, 760);
  g.fillStyle = '#ffd870';
  g.shadowColor = '#ffb030';
  g.shadowBlur = 22;
  g.fillText('RENO', 512, 190, 760);
  g.shadowBlur = 0;
  g.fillStyle = '#6a141e';
  g.fillRect(20, 330, 984, 112);
  g.strokeStyle = '#ffd870';
  g.lineWidth = 8;
  g.strokeRect(24, 334, 976, 104);
  neonText(g, 'THE BIGGEST LITTLE CITY IN THE WORLD', 512, 388, { size: 58, color: '#ffe9b0', maxWidth: 930, blur: 6 });
  const tex = canvasTexture(cv);
  C.riders.add(s, span.slice(1, 5), 0.6, (part) => {
    const p = signPanel(C.U, part, tex, 21, 9.4, { box: false, thickness: 1.2, boost: 0.95 });
    p.position.set(X, 20.6, Z + 1.4);
    return p;
  }, { halfH: 1.4, color: 0xffc060 });
  C.riders.add(s, span.slice(2, 4), 0.6, (part) => {
    const b = new Geo(true);
    b.cone(1.1, 3, 10, 0xd9a23a, { y: 0, rx: Math.PI });
    b.sphere(0.95, 10, 8, 0xffa030, { y: 2, sy: 1.6, glow: 0xff8a20, k: 2 });
    const m = solid(C, b, part);
    m.position.set(X, 28, Z);
    return m;
  }, { halfH: 1, color: 0xffa030 });
  C.painter.glow(X, Z + 3, 20, 0xffc060, 0.5);
}

/** White bowstring arches along both sides of the Virginia Street bridge. `edge(side)` lists its outer deck blocks from north to south. */
export function buildBowstrings(C, rows) {
  for (const { x, cells } of rows) {
    const z0 = cells[0].z - cells[0].sz / 2 + 0.6, z1 = cells[cells.length - 1].z + cells[0].sz / 2 - 0.6;
    const n = C.low ? 10 : 18, at = (t) => [x, 1 + Math.sin(t * Math.PI) * 10.5, z0 + (z1 - z0) * t];
    const cell = (t) => cells[Math.min(cells.length - 1, Math.floor(t * cells.length))];
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n;
      strut(C, 'box', at(t0), at(t1), 1.25, { color: 0xece8e0, cell: cell(t0) });
      const up = (p) => [p[0], p[1] + 0.85, p[2]];
      strut(C, 'neon', up(at(t0)), up(at(t1)), 0.3, { color: i % 2 ? CYAN : 0x8ad8ff, boost: 1.4, cell: cell(t0), anim: [ANIM.CHASE, t0 * 2, 0.5] });
      if (i && i % 2 === 0) { const p = at(t0); strut(C, 'box', [x, 0.4, p[2]], p, 0.24, { color: 0xc8ccd4, cell: cell(t0) }); }
    }
  }
}

// ---------------------------------------------------------------------------- bowling, baseball, climbing

export function buildBowlingStadium(C, X, Z) {
  const W = 42, D = 38;
  const s = C.sys.create('bowling-stadium', { x: X, z: Z, glass: true });
  s.landmark = 'the Bowling Stadium';
  const g = s.grid({ x: X, z: Z, w: W, d: D, nx: 6, nz: 5, levels: 7, style: STYLE.GLASS, color: 0x3a3468, hp: 20, setback: massing(6, 5, [[4, { x: [2, 0], z: [0, 2] }]]) });
  const front = tier(g, { levels: 4 });
  crown(C, g, 0xd8dcf0);
  belt(C, g, [1], 0xb8bcd8, { h: 0.7 });
  band(C, g, 6, PINK);
  band(C, g, 3, CYAN);
  ribs(C, front, 0x8a8cb8, { from: 1, w: 0.5 });
  const roof = [[0, 3, 3], [1, 3, 3], [0, 3, 4], [1, 3, 4]].map(([i, j, k]) => g.at(i, j, k)).filter(Boolean);
  const top = 18;
  // eighty feet of bowling ball rolling into a rack of pins
  C.riders.add(s, roof, 0.6, (part) => {
    const b = new Geo(true), R = 10;
    b.sphere(R, 34, 24, 0x7a1fc8, { glow: 0x5a10a8, k: 0.5 });
    for (let i = 0; i < 5; i++) b.torus(R * Math.cos(-0.9 + i * 0.42) + 0.03, 0.22, 6, 40, i % 2 ? 0xff5fc8 : 0x36e0ff, { y: R * Math.sin(-0.9 + i * 0.42), rx: Math.PI / 2, glow: i % 2 ? 0xff2fa8 : 0x1fd8ff, k: 1.3 });
    for (const [a, e] of [[-0.6, 0.55], [-0.15, 0.62], [-0.38, 0.2]]) {
      const p = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)).multiplyScalar(R - 0.25);
      b.sphere(1.35, 14, 10, 0x05030a, { x: p.x, y: p.y, z: p.z });
    }
    const m = solid(C, b, part, { roughness: 0.18, metalness: 0.2 });
    m.position.set(X - 12, top + R - 0.6, Z + 9);
    return m;
  }, { halfH: 9, color: PURPLE });
  const lathe = [[0, 0], [1.3, 0], [1.75, 1.5], [2.05, 3.4], [1.8, 5.4], [1.1, 7.4], [0.85, 8.6], [1.05, 10], [1.1, 10.9], [0.75, 11.9], [0, 12.3]].map(([x, y]) => new THREE.Vector2(x, y));
  [[4, 3], [5, 3], [4, 4], [5, 4], [3, 4]].forEach(([i, k], n) => {
    const c = g.at(i, 3, k);
    if (!c) return;
    C.riders.add(s, [c], 0.9, (part) => {
      const b = new Geo(true);
      b.add(new THREE.LatheGeometry(lathe, C.low ? 12 : 22), 0xf8f4ec, { glow: 0xfff0e0, k: 0.16 });
      for (const [y, r] of [[8.1, 1.0], [8.9, 0.98]]) b.torus(r, 0.17, 6, 22, 0xe01a30, { y, rx: Math.PI / 2, glow: 0xff2030, k: 0.8 });
      const m = solid(C, b, part, { roughness: 0.3 });
      m.position.set(c.x, top, c.z);
      m.rotation.z = n === 4 ? 0.28 : 0;
      return m;
    }, { halfH: 1.8, color: 0xffffff });
  });
  marquee(C, s, g, '+z', { text: 'STRIKE PALACE', sub: '78 LANES  /  RENTAL PAWS', color: '#ff3fb4', glowKey: 'bowl' });
  marquee(C, s, g, '-x', { text: 'STRIKE PALACE', color: '#2fe6ff', glowKey: 'bowl' });
  rooftop(C, tier(g, { x: [3, 0], z: [0, 3] }), ['stairhead', ['mast', 12]], { seed: 4 });
}

/** The downtown ballpark: an L of stands round a green field, under floodlights. */
export function buildBallpark(C, X, Z) {
  const P = C.painter, S = 42, home = [X + 9, Z + 9];
  P.rect(X - S / 2, Z - S / 2, X + S / 2, Z + S / 2, '#1f6a34');
  for (let i = 0; i < 6; i++) P.rect(X - S / 2, Z - S / 2 + i * 7, X + S / 2, Z - S / 2 + i * 7 + 3.5, '#27783c');
  const g2 = P.g, poly = (pts, fill) => { g2.fillStyle = fill; g2.beginPath(); pts.forEach(([x, z], i) => (i ? g2.lineTo(P.X(x), P.Z(z)) : g2.moveTo(P.X(x), P.Z(z)))); g2.fill(); };
  const [hx, hz] = home;
  poly([[hx + 2, hz + 2], [hx - 17, hz + 2], [hx - 17, hz - 17], [hx + 2, hz - 17]], '#a8683a');
  poly([[hx - 2, hz - 2], [hx - 13, hz - 2], [hx - 13, hz - 13], [hx - 2, hz - 13]], '#2a8042');
  P.circle(hx - 7.5, hz - 7.5, 1.8, '#a8683a');
  for (const [x, z] of [[hx, hz], [hx - 15, hz], [hx, hz - 15], [hx - 15, hz - 15]]) P.rect(x - 0.9, z - 0.9, x + 0.9, z + 0.9, '#f8f4ea');
  P.line(hx, hz, hx - 28, hz, 0.4, '#f8f4ea');
  P.line(hx, hz, hx, hz - 28, 0.4, '#f8f4ea');

  const s = C.sys.create('ballpark', { x: X, z: Z });
  s.landmark = 'the ballpark';
  const g = s.grid({
    x: X, z: Z, w: S, d: S, nx: 6, nz: 6, levels: 3, levelH: 4.2, style: STYLE.BRICK, color: 0x8a3a2c, hp: 20,
    colorFn: (i, j, k) => (j === 2 ? 0x2a4a7a : (i + k) % 2 ? 0x8a3a2c : 0x7a3226), setback: (i, j, k) => Math.max(i, k) >= 3 + j,
  });
  crown(C, g, 0xe8e0d0, { size: 0.7 });
  // rows of seats on the steps that look at the field
  eachWall(g, ['-x', '-z'], 0, 2, (c, w) => {
    if (c.faces & 4) for (const o of [0.2, 0.6]) C.sys.trim('box', { x: c.x - w.nx * -1 * c.hx * (o - 0.5), y: w.top + 0.4 + o, z: c.z - w.nz * -1 * c.hz * (o - 0.5), sx: w.nz ? w.w * 0.94 : 1.2, sy: 0.8, sz: w.nz ? 1.2 : w.w * 0.94, color: o < 0.4 ? 0x2f6fd0 : 0x2558a8, cell: c });
  });
  for (const [i, k] of [[5, 0], [5, 5], [0, 5], [5, 3]]) {
    const c = g.at(i, 2, k);
    if (!c) continue;
    const y = c.y + c.hy;
    C.sys.trim('cyl', { x: c.x, y: y + 9, z: c.z, sx: 0.9, sy: 18, sz: 0.9, color: 0xc8ccd4, cell: c });
    const yaw = Math.atan2(X - 6 - c.x, Z - 6 - c.z);
    C.sys.trim('box', { x: c.x, y: y + 18.4, z: c.z, yaw, sx: 7, sy: 4, sz: 0.6, color: 0x2a2c34, cell: c });
    for (let a = -1; a <= 1; a++) for (const b of [-1, 1]) C.sys.trim('bulb', { x: c.x + Math.cos(yaw) * a * 2.2 + Math.sin(yaw) * 0.6, y: y + 18.4 + b, z: c.z - Math.sin(yaw) * a * 2.2 + Math.cos(yaw) * 0.6, sx: 1.6, sy: 1.6, sz: 1.6, color: 0xf4faff, boost: 1.9, cell: c });
  }
  rooftopSign(C, s, tier(g, { z: [5, 0] }), '-z', { text: 'BIGGEST LITTLE BALLPARK', sub: 'HOME OF THE RENO RACCOONS', color: '#7dff6a', w: 34, h: 8 });
  P.glow(X - 6, Z - 6, 30, 0xe8f4ff, 0.75);
}

/** The outdoor climbing wall up the side of a hotel next to the Arch. */
export function buildClimbingWall(C, s, g, from = 5, to = 14) {
  const holds = [0xff4060, 0x36e070, 0xffd040, 0x40a0ff, 0xff8a30, 0xc060ff];
  eachWall(g, ['+x'], from, to, (c, w) => {
    if (w.i < 2 || w.i > 4) return;
    C.sys.trim('box', { x: w.x + 0.5, y: c.y, z: w.z, sx: 1, sy: w.top - w.bottom + 0.04, sz: w.w, color: (w.i + w.j) % 2 ? 0xb0a48e : 0x9a8e7a, cell: c });
    if (!C.low) C.sys.trim('box', { x: w.x + 1.1, y: c.y + ((w.i * 7 + w.j * 3) % 5) * 0.4 - 0.8, z: w.z + ((w.j * 5) % 3) - 1, sx: 0.9, sy: 1.6, sz: 2.6, rz: 0.3, color: 0x857a68, cell: c });
    for (let n = 0; n < (C.low ? 2 : 5); n++) {
      const q = (w.i * 31 + w.j * 17 + n * 13) % 29, y = w.bottom + 0.5 + ((q * 7) % 11) * 0.34, z = w.z + ((q * 5) % 13) * 0.42 - 2.5;
      C.sys.trim('bulb', { x: w.x + 1.2, y, z, sx: 0.7, sy: 0.7, sz: 0.9, color: holds[(q + w.j) % holds.length], boost: 0.75, cell: c });
    }
  });
  const rect = plate(C, 150, 560, '#ffd24a', (ctx, W) => {
    'CLIMB'.split('').forEach((ch, i) => letters(ctx, ch, W / 2, 62 + i * 92, 92, '#f0b030', W));
    letters(ctx, 'MONSTERS FREE', W / 2, 524, 34, '#58c850', W - 26);
  });
  const side = faceCells(g, '+x', 7, 12).filter((c) => c.z > g.z + 9 && c.z < g.z + 17);
  if (side.length) wallSign(C, s, side, rect, { x: g.x + g.w / 2 + 0.4, y: 45, z: g.z + 12.6, w: 6.4, h: 24, yaw: Math.PI / 2, color: GOLD, anim: [ANIM.FLICKER, 0.25, 0] });
}

// ---------------------------------------------------------------------------- balloons

const SCHEMES = [
  [0xe8243c, 0xffd24a], [0x2b63e0, 0xffffff], [0x9a3ae0, 0xff7ac8], [0x18a878, 0xf4f0a0], [0xff7a20, 0x3a1a60], [0xf0f0f0, 0xd81f5a], [0x12b8d8, 0xffc030], [0x30c050, 0xffffff], [0xd83090, 0x40e0d0],
];

function balloon(C, n, r) {
  const g = new Geo(false), prof = [[0.16, -1.28], [0.42, -1.0], [0.74, -0.62], [0.96, -0.16], [1, 0.2], [0.88, 0.58], [0.58, 0.88], [0.24, 1.0], [0, 1.02]];
  const gores = C.low ? 10 : 16, [a, b] = SCHEMES[n % SCHEMES.length], ca = new THREE.Color(), hot = new THREE.Color(0xffc060);
  for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < gores; i++) {
    const p = (q, k) => { const t = ((i + q) / gores) * Math.PI * 2; return [Math.sin(t) * prof[j + k][0] * r, prof[j + k][1] * r, Math.cos(t) * prof[j + k][0] * r]; };
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([...p(0, 0), ...p(1, 0), ...p(1, 1), ...p(0, 0), ...p(1, 1), ...p(0, 1)], 3));
    geo.computeVertexNormals();
    const spiral = n % 3 === 0 ? i + j : n % 3 === 1 ? (j === 3 || j === 4 ? 1 : 0) + (i % 2) * 2 : i;
    // the burner lights it from below, so it glows at the mouth and fades towards the crown
    ca.set(spiral % 2 ? a : b).lerp(hot, Math.max(0, 0.45 - j * 0.12)).multiplyScalar(1.15 - j * 0.09);
    g.add(geo, ca);
  }
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.beam(x * 0.13 * r, -1.28 * r, z * 0.13 * r, x * 0.13 * r, -1.62 * r, z * 0.13 * r, 0.12, 0xc8b890);
  g.box(0.34 * r, 0.26 * r, 0.34 * r, 0x8a5a2c, { y: -1.72 * r });
  g.box(0.38 * r, 0.05 * r, 0.38 * r, 0xd8a050, { y: -1.58 * r });
  g.ico(0.09 * r, 1, 0xfff0b0, { y: -1.36 * r });
  return g.build();
}

/** The dawn patrol: glowing balloons, some low over the river where a monster can swat them. Returns onDamage. */
export function buildBalloons(C) {
  const list = [], low = C.low;
  const add = (n, r, place, bob) => {
    const material = new THREE.MeshBasicMaterial({ vertexColors: true });
    const mesh = new THREE.Mesh(balloon(C, n, r), material);
    C.group.add(mesh);
    C.disposables.push(mesh.geometry, material);
    list.push({ n, r, mesh, material, place, bob, lift: 0, down: 0, vy: 0, at: new THREE.Vector3(), drop: new THREE.Vector3() });
  };
  // over the Truckee, end to end, clear of the towers
  for (let i = 0; i < (low ? 2 : 4); i++) {
    add(i, 7.2, (t, p) => p.set((((i * 128 + t * 4.2) % 512) + 512) % 512 - 256, 32 + (i % 2) * 5, 80 + Math.sin(t * 0.11 + i * 2) * 9), i);
  }
  // and high above the town
  const far = [[-120, 128, -250], [70, 150, -300], [190, 118, -120], [-210, 135, 20], [40, 160, 260]];
  far.slice(0, low ? 2 : 5).forEach(([x, y, z], i) => add(i + 4, 11, (t, p) => p.set(x + Math.sin(t * 0.03 + i) * 26, y, z + Math.cos(t * 0.025 + i * 2) * 26), i + 4));

  const eye = new THREE.Vector3(), way = new THREE.Vector3();
  /** Is this balloon between the lens and a fighter, or right in front of the lens? One beside a fighter stays in reach. */
  const inTheWay = (b, camera, focus) => {
    eye.copy(b.mesh.position).sub(camera.position);
    if (eye.lengthSq() < 3600) return true;
    for (const f of focus) {
      if (!f) continue;
      way.set(f.x, f.y + 12, f.z).sub(camera.position);
      const k = eye.dot(way) / way.lengthSq();
      if (k > 0 && k < 0.75 && way.multiplyScalar(k).distanceToSquared(eye) < (b.r + 9) ** 2) return true;
    }
    return false;
  };

  C.anims.push((dt, t, camera, focus) => {
    for (const b of list) {
      if (b.down > 0) {
        // popped: it sags, spins down and drops into the river; a new one is sent up later
        b.down -= dt;
        b.vy = Math.max(-26, b.vy - 22 * dt);
        b.drop.y += b.vy * dt;
        const k = Math.max(0.12, b.mesh.scale.x - dt * 0.5);
        b.mesh.scale.set(k, Math.max(0.35, b.mesh.scale.y - dt * 0.28), k);
        b.mesh.rotation.z += dt * 0.9;
        b.mesh.position.copy(b.drop);
        if (b.mesh.visible && b.drop.y < 3) {
          b.mesh.visible = false;
          C.fx.splash(b.drop.setY(0), 2);
        }
        if (b.down <= 0) { b.mesh.scale.setScalar(1); b.mesh.rotation.z = 0; b.mesh.visible = true; }
        continue;
      }
      b.place(t, b.at);
      b.mesh.position.copy(b.at);
      // a pilot who blocks the view climbs out of it, and comes down again later
      if (b.r < 9 && camera && focus?.length) b.lift += ((inTheWay(b, camera, focus) ? 62 : 0) - b.lift) * Math.min(1, dt * (inTheWay(b, camera, focus) ? 1.6 : 0.12));
      b.mesh.position.y += b.lift + Math.sin(t * 0.5 + b.bob * 1.7) * 1.4;
      b.mesh.rotation.y = t * 0.08 + b.bob;
      // the pilot pulls the burner now and then
      const w = (t * 0.32 + b.bob * 0.37) % 1;
      b.material.color.setScalar(0.62 + (w < 0.22 ? 0.75 * Math.sin((w / 0.22) * Math.PI) : 0));
    }
  });

  return (center, radius) => {
    let score = 0;
    for (const b of list) {
      if (b.down > 0 || b.r > 9 || b.mesh.position.distanceToSquared(center) > (radius + b.r) ** 2) continue;
      b.down = 28;
      b.vy = 3;
      b.drop.copy(b.mesh.position);
      C.fx.glass(b.drop.clone(), 24);
      C.fx.sparks(b.drop.clone(), new THREE.Vector3(0, 1, 0), SCHEMES[b.n % SCHEMES.length][0], 40);
      C.bus?.emit('news', { type: 'balloon', position: b.drop.clone() });
      score += 500;
    }
    return score;
  };
}

/** The whitewashed N on the hillside above the university. */
export function paintHillsideN(C, mountain, angle, size) {
  mountain.updateMatrixWorld(true);
  const dir = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle)), ray = new THREE.Raycaster(new THREE.Vector3(0, 78, 0), dir, 1, 1400);
  const side = mountain.material.side;
  mountain.material.side = THREE.DoubleSide;
  const hit = ray.intersectObject(mountain, false)[0];
  mountain.material.side = side;
  if (!hit) return;
  const [cv, g] = makeCanvas(256, 256);
  g.fillStyle = '#ffffff';
  g.font = '900 250px "Arial Black", Impact, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('N', 128, 138, 230);
  const tex = canvasTexture(cv);
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, color: 0x7078b0, fog: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 });
  const geo = new THREE.PlaneGeometry(size, size * 1.15), m = new THREE.Mesh(geo, mat);
  // it lies back on the slope, facing the town
  m.position.copy(hit.point).addScaledVector(dir, -14);
  m.rotation.set(0, angle + Math.PI, 0);
  m.rotateX(-0.5);
  m.renderOrder = 1;
  C.group.add(m);
  C.disposables.push(geo, mat, tex);
}
