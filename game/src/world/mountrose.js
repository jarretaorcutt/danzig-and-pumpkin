// Mount Rose, home of the Yeti: a ski village of timber and stone at the foot of its runs, under a gondola and two chairlifts,
// with the lake far below on one side and a mountain on the other that does not always stay where it is.
import * as THREE from 'three';
import { Geo, makeCanvas, canvasTexture, rng, clamp } from './util.js';
import { samples, GROUND_EXTENT } from './ground.js';
import { patchParts, SIDES, piece, eachWall, crown, belt, ribs, shops, balconies, strut, rooftop } from './parts.js';
import { massing, tier } from './structures.js';
import { signPanel, tagPart } from './decor.js';
import { STYLE, ANIM, faceCells, facePos, lamps, backdrop, wallSign, car, photoBoard, PHOTOS } from './kit.js';
import { buildMountain, landHeight, runDistance, runPoint, RUNS, FOOT } from './mountrose-mountain.js';
import { liftLine } from './mountrose-lifts.js';

const SNOW = 0xe4eeff, BANK = 0xdce8fc, LOG = 0x6b4226, OAK = 0x4a2c18, CREAM = 0xe8d9b8, ROCK = 0x8b857e, SLATE = 0x4b5260;
const GREEN = '#1f9a4c', BLUE = '#1f6fd6', BLACK = '#15181f';
const SERIF = "Georgia, 'Times New Roman', serif", FAT = "Impact, 'Arial Narrow Bold', 'Arial Black', sans-serif";
const JUMP_X = -86, WARN_TIME = 3.2, LANES = [-44, -22, 0, 22, 44];

// ---------------------------------------------------------------------------- ground

function paint(C) {
  const P = C.painter, g = P.g, r = P.rand, X = GROUND_EXTENT;
  P.rect(-X, -X, X, X, '#bccbe6');
  P.speckle(-X, -X, X, X, 9000, ['#cbd8ee', '#adbedd', '#d4e0f4'], 2.6);
  for (let i = 0; i < 240; i++) P.circle(-X + r() * X * 2, -X + r() * X * 2, 3 + r() * 9, r() < 0.5 ? 'rgba(218,230,250,0.45)' : 'rgba(146,166,206,0.28)');

  // the groomed runs: banked edges, then corduroy combed straight down the hill
  const p = { x: 0, z: 0 }, q = { x: 0, z: 0 };
  const strip = (run, off, width, color) => {
    g.strokeStyle = color; g.lineWidth = width * P.k; g.lineCap = 'butt';
    g.beginPath();
    for (let i = 0; i <= 40; i++) {
      runPoint(run, i / 100, p); runPoint(run, i / 100 + 0.01, q);
      const l = Math.hypot(q.x - p.x, q.z - p.z) || 1, x = P.X(p.x + ((q.z - p.z) / l) * off), z = P.Z(p.z - ((q.x - p.x) / l) * off);
      g[i ? 'lineTo' : 'moveTo'](x, z);
    }
    g.stroke();
  };
  for (const run of RUNS.slice(0, 3)) {
    strip(run, 0, run.width + 7, '#a9bbdc');
    strip(run, 0, run.width, '#d7e3f8');
    for (let o = -run.width / 2 + 1; o < run.width / 2; o += 1.3) strip(run, o, 0.55, 'rgba(126,150,200,0.5)');
    for (let o = -run.width / 2 + 5; o < run.width / 2; o += 5.2) strip(run, o, 0.5, 'rgba(240,246,255,0.9)');
  }
  // the runs open out into one white apron at the bottom, scribbled over by a morning's skiing
  P.rect(-60, -112, 60, -52, '#d3dff5');
  g.lineCap = 'round';
  for (let i = 0; i < 120; i++) {
    let x = -60 + r() * 120, z = -230 + r() * 150;
    const a = 3 + r() * 6, f = 0.12 + r() * 0.12, ph = r() * 6, n = 14 + r() * 20;
    for (const o of [0, 0.9]) {
      g.strokeStyle = 'rgba(110,134,184,0.42)'; g.lineWidth = 0.3 * P.k;
      g.beginPath();
      for (let k = 0; k <= n; k++) g[k ? 'lineTo' : 'moveTo'](P.X(x + o + Math.sin(k * 2.2 * f + ph) * a), P.Z(z + k * 2.2));
      g.stroke();
    }
  }

  // ploughed roads: tarmac showing, banks either side
  const look = { walk: 3.4, asphalt: '#4a4248', sidewalk: '#c6d3ea', joint: '#aebcd8', yellow: '#c9a43a', white: '#d8deea' };
  P.street('z', -134, -100, X, 17, look);
  P.street('z', 134, -100, X, 17, look);
  P.street('x', 137, -X, X, 24, look);
  for (const x of [-134, 134]) { P.rect(x - 8.4, 124.6, x + 8.4, 149.4, '#4a4248'); for (const z of [120, 154]) P.crosswalk('z', x, z, 17, 5, '#d2d8e6'); }
  P.crosswalk('x', 137, -30, 24, 6, '#d2d8e6'); P.crosswalk('x', 137, 34, 24, 6, '#d2d8e6');
  // car park
  P.rect(-118, 158, 48, 232, '#4a4248');
  for (let i = 0; i < 26; i++) for (const [z0, z1] of [[160, 172], [189, 201], [201, 213]]) P.line(-114 + i * 6.2, z0, -114 + i * 6.2, z1, 0.4, '#d8deea');
  P.line(-114, 201, 41, 201, 0.4, '#d8deea');
  P.rect(-14, 148, 14, 160, '#4a4248');
  // the village square: heated stone, so the snow only holds round the edges
  P.rect(-66, -46, 66, 66, '#6e5a4c');
  P.tiles(-66, -46, 66, 66, 5.5, '#46382e', 0.34);
  // swept stone: the ground shader must not lay its even dusting of snow over it, only drifts
  P.s.fillStyle = '#900';
  P.s.fillRect((P.E - 66) * P.lk, (P.E - 46) * P.lk, 132 * P.lk, 112 * P.lk);
  P.s.fillRect((P.E - 14) * P.lk, (P.E + 66) * P.lk, 28 * P.lk, 6 * P.lk);
  P.line(-66, -46, 66, -46, 2, '#e2ebfb'); P.line(-66, 66, 66, 66, 2, '#e2ebfb');
  P.rect(-14, 66, 14, 126, '#6e5a4c');
  for (const [x, z, rad] of [[-66, -30, 9], [66, 34, 8], [-60, 66, 10], [62, -46, 9], [-20, 66, 6], [66, 4, 7], [-66, 24, 8]]) P.circle(x, z, rad, '#d3dff5');
  // a compass rose of skis in the middle
  P.circle(0, 4, 18, '#2e2622'); P.circle(0, 4, 16.6, '#8c7a68');
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2, l = i % 2 ? 9 : 15, col = i % 2 ? '#a82a18' : '#123f78';
    P.line(-Math.cos(a) * 0, 4, Math.cos(a) * l, 4 + Math.sin(a) * l, i % 2 ? 1.5 : 2.3, col);
    P.circle(Math.cos(a) * l, 4 + Math.sin(a) * l, i % 2 ? 0.75 : 1.15, col);
  }
  P.circle(0, 4, 4.6, '#5a4c44'); P.circle(0, 4, 3.8, '#e8eef8');
  // trodden paths
  for (const [x0, z0, x1, z1] of [[-66, 82, -108, 92], [66, 84, 110, 92], [0, -46, 0, -70], [66, -24, 128, -24], [-66, 50, -126, 50]]) P.line(x0, z0, x1, z1, 7, '#a7b7d8');

  // the ice rink, with hockey markings
  const [rx, rz, rw, rd] = RINK;
  P.rect(rx - rw / 2 - 3, rz - rd / 2 - 3, rx + rw / 2 + 3, rz + rd / 2 + 3, '#c4d2ec');
  P.rect(rx - rw / 2, rz - rd / 2, rx + rw / 2, rz + rd / 2, '#74b2d6');
  P.line(rx, rz - rd / 2, rx, rz + rd / 2, 0.9, '#d0342c');
  for (const s of [-1, 1]) {
    P.line(rx + s * rw * 0.2, rz - rd / 2, rx + s * rw * 0.2, rz + rd / 2, 0.9, '#1f58b8');
    P.line(rx + s * rw * 0.43, rz - rd / 2, rx + s * rw * 0.43, rz + rd / 2, 0.4, '#d0342c');
    for (const t of [-1, 1]) ring(P, rx + s * rw * 0.32, rz + t * rd * 0.25, 5, '#d0342c');
  }
  ring(P, rx, rz, 5.5, '#1f58b8');
  for (let i = 0; i < 60; i++) {
    const a = r() * 6.28, x = rx + (r() - 0.5) * (rw - 10), z = rz + (r() - 0.5) * (rd - 8), l = 2 + r() * 7;
    P.line(x, z, clamp(x + Math.cos(a) * l, rx - rw / 2, rx + rw / 2), clamp(z + Math.sin(a) * l, rz - rd / 2, rz + rd / 2), 0.2, '#c2e2f4');
  }
  // light, at night only
  if (!C.night) return;
  P.glow(0, 4, 60, 0xffb060, 0.34);
  P.glow(rx, rz, 46, 0xbfe0ff, 0.42, 1.2, 0.8);
  for (const run of RUNS.slice(0, 3)) for (let i = 0; i < 9; i++) { runPoint(run, i * 0.055, p); P.glow(p.x, p.z, 46, 0xc8dcff, 0.5); }
  for (const x of [-90, -40, 10]) P.glow(x, 194, 36, 0xffc890, 0.3);
}
const RINK = [-4, 94, 76, 40];
function ring(P, x, z, r, color) {
  P.g.strokeStyle = color; P.g.lineWidth = 0.5 * P.k;
  P.g.beginPath(); P.g.arc(P.X(x), P.Z(z), r * P.k, 0, 6.29); P.g.stroke();
}

// ---------------------------------------------------------------------------- timber and stone

function house(C, name, o) {
  const s = C.sys.create(name, { x: o.x, z: o.z });
  return { s, g: s.grid(o) };
}
/** A lit window at night, dark sky-blue glass by day. */
function pane(C, o) {
  if (C.night) C.sys.trim('neon', { ...o, color: o.warm ?? 0xffb256, boost: o.boost ?? 1 });
  else C.sys.trim('box', { ...o, color: 0x33506c });
}
const at = (p, t, y, out) => [p.x + p.nz * t + p.nx * out, y, p.z - p.nx * t + p.nz * out];

/** Snow lying on every open roof block, with a soft overhang and icicles. */
function snowCap(C, g, h = 1.6) {
  const over = 1.2;
  for (let j = 0; j < g.levels; j++) for (let i = 0; i < g.nx; i++) for (let k = 0; k < g.nz; k++) {
    const c = g.at(i, j, k);
    if (!c || !(c.faces & 4)) continue;
    const e = (bit) => (c.faces & bit ? over : 0);
    C.sys.trim('box', { x: c.x + (e(1) - e(2)) / 2, z: c.z + (e(16) - e(32)) / 2, y: c.y + c.hy + h / 2 - 0.2, sx: g.sx + e(1) + e(2), sy: h, sz: g.sz + e(16) + e(32), color: SNOW, cell: c });
  }
  eachWall(g, SIDES, 0, g.levels - 1, (c, w) => {
    if (c.faces & 4) piece(C, 'icing', { x: w.x + w.nx * 1, y: w.top - 0.2, z: w.z + w.nz * 1, yaw: w.yaw, sx: w.w, sy: 1 + ((w.i * 7) % 5) * 0.16, sz: 0.5, color: 0xe6f0ff, cell: c });
  });
}

function snowBanks(C, g, faces = SIDES, seed = 1) {
  const r = rng(seed * 31 + 5);
  eachWall(g, faces, 0, 0, (c, w) => {
    if (r() < 0.45) return;
    const s = 8 + r() * 8, t = (r() - 0.5) * w.w;
    piece(C, 'drift', { x: w.x + w.nx * 0.6 + Math.abs(w.nz) * t, y: g.base - 0.1, z: w.z + w.nz * 0.6 + Math.abs(w.nx) * t, yaw: w.yaw + (r() - 0.5) * 0.6, sx: s, sy: 1.2 + r() * 1.8, sz: s * (0.6 + r() * 0.3), color: BANK });
  });
}

/** Deep pitched roof cut into slices, log purlins poking out of the gables, snow thick on top. */
function bigRoof(C, g, h, { ridge = 'z', wall = 0x7a4c2c, glass = true, over = 5, dormers = true } = {}) {
  const j = g.levels - 1, top = g.base + g.height, zed = ridge === 'z', n = zed ? g.nz : g.nx;
  const span = (zed ? g.w : g.d) + over, step = zed ? g.sz : g.sx, yaw = zed ? 0 : Math.PI / 2, slope = Math.atan2(h, span / 2);
  for (let k = 0; k < n; k++) {
    const c = zed ? g.at(g.nx >> 1, j, k) : g.at(k, j, g.nz >> 1);
    if (!c) continue;
    const end = k === 0 ? -1 : k === n - 1 ? 1 : 0, len = step + (end ? 2.6 : 0.02), off = end * 1.3;
    const X = (o) => (zed ? g.x : c.x + o), Z = (o) => (zed ? c.z + o : g.z);
    C.sys.trim('gable', { x: X(off), y: top + 0.5, z: Z(off), sx: span, sy: h, sz: len, yaw, color: SNOW, cell: c });
    C.sys.trim('gable', { x: X(off), y: top - 0.3, z: Z(off), sx: span * 0.99, sy: h * 0.99, sz: len + (end ? 0.3 : 0), yaw, color: OAK, cell: c });
    // icicles along the eaves, and a dormer window in every other slice
    for (const o of [-1, 1]) {
      const e = o * (span / 2 - 0.2), y = top + 0.4, face = zed ? (o > 0 ? '+x' : '-x') : o > 0 ? '+z' : '-z', q = facePos(g, face).yaw;
      piece(C, 'icing', { x: zed ? g.x + e : c.x, y, z: zed ? c.z : g.z + e, yaw: q, sx: step, sy: 1 + ((k * 5 + o + 1) % 4) * 0.2, sz: 0.5, color: 0xe6f0ff, cell: c });
      if (C.low || !dormers || span < 24 || end || k % 2 === 0) continue;
      const w = 5.4, hh = 4.2, d = (span / 2) * 0.62, yy = top + h * (1 - d / (span / 2)) + 0.4, inn = d - 3, dx = zed ? o * inn : 0, dz = zed ? 0 : o * inn, X0 = (zed ? g.x : c.x) + dx, Z0 = (zed ? c.z : g.z) + dz, ux = zed ? o : 0, uz = zed ? 0 : o;
      C.sys.trim('box', { x: X0, y: yy + 1.3, z: Z0, yaw: q, sx: w, sy: 3.4, sz: 6, color: wall, cell: c });
      C.sys.trim('gable', { x: X0, y: yy + 2.9, z: Z0, yaw: q, sx: w + 1.6, sy: 2.8, sz: 7.6, color: SNOW, cell: c });
      C.sys.trim('gable', { x: X0, y: yy + 2.4, z: Z0, yaw: q, sx: w + 1.4, sy: 2.7, sz: 7.7, color: OAK, cell: c });
      pane(C, { x: X0 + ux * 3.05, y: yy + 1.5, z: Z0 + uz * 3.05, yaw: q, sx: 3.2, sy: hh - 1.8, sz: 0.3, cell: c });
      C.sys.trim('box', { x: X0 + ux * 3.2, y: yy + 1.5, z: Z0 + uz * 3.2, yaw: q, sx: 0.3, sy: hh - 1.8, sz: 0.3, color: OAK, cell: c });
    }
    if (!end) continue;
    const p = facePos(g, zed ? (end > 0 ? '+z' : '-z') : end > 0 ? '+x' : '-x');
    gableEnd(C, c, p, top, span, h, slope, { wall, glass });
  }
}

/** The timbered triangle at the end of a roof: glass between posts, a truss in front. */
function gableEnd(C, cell, p, top, span, h, slope, { wall, glass, out = 0.2 }) {
  C.sys.trim('gable', { x: at(p, 0, 0, out)[0], y: top, z: at(p, 0, 0, out)[2], sx: span * 0.86, sy: h * 0.86, sz: 0.9, yaw: p.yaw, color: wall, cell });
  const n = Math.max(3, Math.round(span / 6)) | 1;
  if (glass) for (let i = 0; i < n; i++) {
    const t = ((i + 0.5) / n - 0.5) * span * 0.62, hh = h * 0.8 * (1 - Math.abs(t) / (span * 0.43)) - 1.4;
    if (hh < 1) continue;
    const [x, y, z] = at(p, t, top + 0.7 + hh / 2, out + 0.42);
    pane(C, { x, y, z, yaw: p.yaw, sx: (span * 0.62) / n - 0.7, sy: hh, sz: 0.3, cell });
    if (!C.low) { const m = at(p, t, top + 0.7 + hh * 0.45, out + 0.62); C.sys.trim('box', { x: m[0], y: m[1], z: m[2], yaw: p.yaw, sx: (span * 0.62) / n, sy: 0.3, sz: 0.3, color: OAK, cell }); }
  }
  const o = out + 1.7;
  for (const s of [-1, 1]) strut(C, 'box', at(p, s * (span / 2 - 0.4), top + 0.1, o), at(p, 0, top + h + 0.1, o), 0.95, { color: LOG, cell });
  strut(C, 'box', at(p, -span * 0.29, top + h * 0.42, o), at(p, span * 0.29, top + h * 0.42, o), 0.8, { color: LOG, cell });
  strut(C, 'box', at(p, 0, top + h * 0.42, o), at(p, 0, top + h, o), 0.8, { color: LOG, cell });
  if (!C.low) for (const s of [-1, 1]) strut(C, 'box', at(p, s * span * 0.16, top + h * 0.42, o), at(p, 0, top + h * 0.72, o), 0.55, { color: LOG, cell });
}

/** A smaller gable breaking out of a wall: `t` along the wall, y its foot. */
function crossGable(C, g, face, cell, { t = 0, y, w, h, depth = 7, wall = 0x7a4c2c, glass = true }) {
  const p = facePos(g, face), c = at(p, t, y, -depth / 2 + 1.6), f = { ...p, x: at(p, t, 0, 0)[0], z: at(p, t, 0, 0)[2] };
  C.sys.trim('gable', { x: c[0], y: y + 0.5, z: c[2], sx: w + 2, sy: h, sz: depth + 1.6, yaw: p.yaw, color: SNOW, cell });
  C.sys.trim('gable', { x: c[0], y: y - 0.2, z: c[2], sx: w + 1.9, sy: h, sz: depth + 1.8, yaw: p.yaw, color: OAK, cell });
  gableEnd(C, cell, f, y, w + 2, h, 0, { wall, glass, out: 1.2 });
}

function chimney(C, g, i, k, h, r = 3.6, y0) {
  const c = g.at(i, g.levels - 1, k), y = y0 ?? c.y + c.hy;
  C.sys.trim('box', { x: c.x, y: y + h / 2, z: c.z, sx: r, sy: h, sz: r, color: ROCK, cell: c });
  for (const [dy, e, col] of [[0.25, 0.9, SNOW], [-0.7, 0.7, 0x746e68]]) C.sys.trim('box', { x: c.x, y: y + h + dy, z: c.z, sx: r + e, sy: 0.9, sz: r + e, color: col, cell: c });
  C.sys.trim('cyl', { x: c.x, y: y + h + 1.2, z: c.z, sx: r * 0.4, sy: 1.6, sz: r * 0.4, color: 0x3a3434, cell: c });
  return { x: c.x, y: y + h + 2, z: c.z, cell: c };
}

/** Log posts and beams over the lower walls, a stone foot, heavy string courses. */
function timber(C, g, { from = 1, light = LOG, every = 1 } = {}) {
  ribs(C, g, light, { from, w: 0.85, out: 0.7, every });
  belt(C, g, Array.from({ length: Math.ceil(g.levels / 2) }, (_, i) => i * 2), light, { h: 0.9, out: 0.95 });
  // boulders round the foot
  if (!C.low) eachWall(g, SIDES, 0, 0, (c, w) => {
    const e = w.nz ? c.hx : c.hz;
    for (const s of [-1, 1]) C.sys.trim('box', { x: w.x + w.nx * 0.5 + (w.nz ? s * e : 0), y: g.base + 2.1, z: w.z + w.nz * 0.5 + (w.nx ? s * e : 0), sx: 2.1, sy: 4.2, sz: 2.1, yaw: 0.05 * s, color: ROCK, cell: c });
  });
}
const stoneFoot = (style, n = 1) => ({ styleFn: (i, j) => (j < n ? STYLE.STONE : style) });

// ---------------------------------------------------------------------------- signs

/** Signs glow a little on their own and white paint would burn out, so the paint is mixed greyer. */
const inkFor = (draw) => (g, W, H) => { draw(g, W, H); g.fillStyle = 'rgba(40,52,78,0.26)'; g.fillRect(0, 0, W, H); };

/** Lettering on dark planks. */
function planks(ctx, W, H, { text, sub, bg = '#4a2c18', ink = '#fff0cf', font = FAT, rim = '#c98b4a' }) {
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const n = Math.max(3, Math.round(H / 46));
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = i % 2 ? 'rgba(255,220,170,0.07)' : 'rgba(0,0,0,0.12)';
    ctx.fillRect(0, (i * H) / n, W, H / n - 3);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(0, ((i + 1) * H) / n - 3, W, 3);
  }
  ctx.strokeStyle = rim;
  ctx.lineWidth = Math.max(5, H * 0.045);
  ctx.strokeRect(H * 0.05, H * 0.05, W - H * 0.1, H - H * 0.1);
  label(ctx, text, W / 2, sub ? H * 0.4 : H * 0.53, H * (sub ? 0.5 : 0.62), ink, W * 0.88, font);
  if (sub) label(ctx, sub, W / 2, H * 0.77, H * 0.19, rim === '#c98b4a' ? '#ffcf7a' : rim, W * 0.86, FAT);
}
function label(ctx, text, x, y, size, ink, max, font = FAT) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `${size}px ${font}`;
  const w = ctx.measureText(text).width;
  if (w > max) ctx.font = `${(size * max) / w}px ${font}`;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.lineWidth = size * 0.14;
  ctx.strokeText(text, x, y + size * 0.03);
  ctx.fillStyle = ink;
  ctx.fillText(text, x, y);
}

/** A carved board in a log frame with snow along the top; it falls when the blocks behind it go. legs: how far it stands above a roof. */
function board(C, s, cells, o) {
  const { x, y, z, w, h, yaw = 0, legs = 0, need = 0.62 } = o;
  const px = Math.min(1024, Math.round(w * 26)), [cv, ctx] = makeCanvas(px, Math.round((px * h) / w));
  if (o.draw) o.draw(ctx, cv.width, cv.height); else planks(ctx, cv.width, cv.height, o);
  const tex = canvasTexture(cv);
  C.riders.add(s, cells, need, (part) => {
    const panel = signPanel(C.U, part, tex, w, h, { thickness: 0.7, edge: OAK, boost: C.night ? 1.0 : 1.02 });
    const g = new Geo(true);
    g.box(w + 1.6, 0.9, 1.5, LOG, { y: h / 2 + 0.3 });
    g.box(w + 1.6, 0.8, 1.4, LOG, { y: -h / 2 - 0.25 });
    for (const e of [-1, 1]) g.box(0.9, h + 0.6 + legs, 1.3, LOG, { x: e * (w / 2 + 0.35), y: -legs / 2 });
    g.box(w + 2, 0.8, 1.9, SNOW, { y: h / 2 + 1.05 });
    for (let i = 0; i < w / 5; i++) g.box(1.6 + (i % 3) * 0.6, 0.6, 1.7, SNOW, { x: -w / 2 + 2 + i * 5, y: h / 2 + 1.5 });
    if (legs) for (const lx of [-w * 0.2, w * 0.2]) g.beam(lx, -h / 2, -0.4, lx, -h / 2 - legs, -3, 0.6, LOG);
    panel.add(new THREE.Mesh(tagPart(g.build(), part), patchParts(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), C.U)));
    panel.position.set(x, y, z);
    panel.rotation.y = yaw;
    return panel;
  }, { halfH: 1.3, color: 0xffc070 });
}
/** The same board standing on the roof edge of g. */
function roofBoard(C, s, g, face, o) {
  const p = facePos(g, face), [x, , z] = at(p, o.t ?? 0, 0, -(o.inset ?? 1));
  board(C, s, faceCells(g, face, g.levels - 1, g.levels - 1), { ...o, x, z, y: g.base + g.height + o.h / 2 + 3, yaw: p.yaw, legs: 3 });
}
/** ...or hung on the wall. */
function wallBoard(C, s, g, face, o) {
  const p = facePos(g, face), [x, , z] = at(p, o.t ?? 0, 0, o.out ?? 1.4);
  board(C, s, faceCells(g, face, o.from ?? 1, o.to ?? 1), { ...o, x, z, yaw: p.yaw });
}

/** What every skier looks for: the shape, then the name, then the excuse. */
function trailSign(C, n, x, z, yaw, shape, name, sub, arrow = 1) {
  const base = landHeight(x, z), s = C.sys.create(`trail-sign-${n}`, { x, z, base, climbable: false, solid: false, collapseFrac: 0.6 }), cells = [];
  const c = Math.cos(yaw), k = Math.sin(yaw);
  for (const o of [-1, 1]) cells.push(s.cell(x + o * c * 4.4, base + 4, z - o * k * 4.4, 0.9, 8, 0.9, { level: 0, col: `p${o}`, hp: 8, color: new THREE.Color(LOG), style: STYLE.STONE, faces: 55 }));
  cells[0].lat.push(cells[1].i); cells[1].lat.push(cells[0].i);
  const rect = C.atlas.rect(320, 168, inkFor((g, W, H) => {
    g.fillStyle = '#f4f7fc'; g.fillRect(0, 0, W, H);
    g.strokeStyle = shape === 'green' ? GREEN : shape === 'blue' ? BLUE : BLACK; g.lineWidth = 12; g.strokeRect(6, 6, W - 12, H - 12);
    g.save(); g.translate(58, H * 0.42); symbol(g, shape, 30); g.restore();
    g.textAlign = 'left'; g.textBaseline = 'middle';
    const fit = (t, size, y, ink, x0, max) => { g.font = `${size}px ${FAT}`; const w = g.measureText(t).width; if (w > max) g.font = `${(size * max) / w}px ${FAT}`; g.fillStyle = ink; g.fillText(t, x0, y); };
    fit(name, 58, H * 0.42, '#1a2230', 104, W - 128);
    fit(arrow > 0 ? `${sub}  \u2192` : `\u2190  ${sub}`, 28, H * 0.8, '#55617a', 28, W - 56);
  }));
  wallSign(C, s, cells, rect, { x: x + k * 0.6, y: base + 6.6, z: z + c * 0.6, w: 10, h: 5.2, yaw, color: 0xffffff });
  C.sys.trim('box', { x, y: base + 6.6, z, yaw, sx: 10.3, sy: 5.5, sz: 0.5, color: OAK, cell: cells[0] });
  C.sys.trim('box', { x, y: base + 9.6, z, yaw, sx: 11, sy: 0.7, sz: 1.3, color: SNOW, cell: cells[0] });
}
function symbol(g, shape, r) {
  g.lineWidth = r * 0.16; g.strokeStyle = '#fff';
  g.fillStyle = shape === 'green' ? GREEN : shape === 'blue' ? BLUE : shape === 'park' ? '#ff8a1c' : BLACK;
  const dia = (x) => { g.beginPath(); g.moveTo(x, -r); g.lineTo(x + r * 0.78, 0); g.lineTo(x, r); g.lineTo(x - r * 0.78, 0); g.closePath(); g.fill(); g.stroke(); };
  if (shape === 'green') { g.beginPath(); g.arc(0, 0, r, 0, 6.29); g.fill(); g.stroke(); }
  else if (shape === 'blue') { g.fillRect(-r * 0.88, -r * 0.88, r * 1.76, r * 1.76); g.strokeRect(-r * 0.88, -r * 0.88, r * 1.76, r * 1.76); }
  else if (shape === 'park') { g.beginPath(); g.ellipse(0, 0, r * 1.1, r * 0.66, 0, 0, 6.29); g.fill(); g.stroke(); }
  else if (shape === 'double') { dia(-r * 0.62); dia(r * 0.62); } else dia(0);
}

/** The big painted trail map. */
function drawMap(g, W, H) {
  const sky = g.createLinearGradient(0, 0, 0, H * 0.5);
  sky.addColorStop(0, '#1f6fc4'); sky.addColorStop(1, '#6fb4e6');
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  const poly = (pts, f) => { g.fillStyle = f; g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x * W, y * H)); g.closePath(); g.fill(); };
  poly([[0, 0.62], [0.14, 0.34], [0.24, 0.46], [0.44, 0.13], [0.56, 0.32], [0.68, 0.2], [0.84, 0.44], [1, 0.36], [1, 1], [0, 1]], '#a9bfdd');
  poly([[0.44, 0.13], [0.5, 0.36], [0.46, 0.6], [0.56, 0.86], [0.72, 1], [1, 1], [1, 0.36], [0.84, 0.44], [0.68, 0.2], [0.56, 0.32]], '#8ba6cb');
  poly([[0.8, 0.62], [1, 0.54], [1, 0.8], [0.86, 0.76]], '#2f86cf');
  const r = rng(9);
  for (let i = 0; i < 420; i++) { const x = r(), y = 0.45 + r() * 0.5; if (Math.sin(x * 26 + y * 9) < 0.1 || (x > 0.8 && y < 0.82)) continue; const s = 0.018 + r() * 0.014; poly([[x, y - s * 1.8], [x + s * 0.35, y], [x - s * 0.35, y]], r() < 0.5 ? '#2c6a4c' : '#23573f'); }
  const tags = [], run = (pts, col, shape, name, lx, ly) => {
    for (const [w, c] of [[0.024, '#dbe6f4'], [0.015, col]]) { g.strokeStyle = c; g.lineWidth = W * w; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x * W, y * H)); g.stroke(); }
    tags.push([shape, name, lx, ly]);
  };
  run([[0.44, 0.17], [0.42, 0.4], [0.48, 0.6], [0.45, 0.9]], BLUE, 'blue', 'MEDIUM RARE', 0.44, 0.46);
  run([[0.42, 0.18], [0.3, 0.42], [0.25, 0.62], [0.33, 0.9]], BLACK, 'black', "MOM DON'T LOOK", 0.06, 0.5);
  run([[0.46, 0.18], [0.62, 0.42], [0.6, 0.62], [0.68, 0.9]], GREEN, 'green', 'PIZZA SLICE', 0.6, 0.58);
  run([[0.2, 0.44], [0.12, 0.66], [0.2, 0.9]], BLACK, 'double', 'TAX SEASON', 0.05, 0.72);
  run([[0.68, 0.24], [0.76, 0.46], [0.78, 0.9]], '#ff8a1c', 'park', 'SEND IT, GERALD', 0.66, 0.72);
  for (const [shape, name, lx, ly] of tags) {
    // the panel is lit from behind, so the names go on dark tags
    g.font = `${H * 0.054}px ${FAT}`; g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillStyle = '#16243c'; g.fillRect(lx * W - H * 0.045, ly * H - H * 0.042, g.measureText(name).width + H * 0.115, H * 0.084);
    g.fillStyle = '#fff'; g.fillText(name, lx * W + H * 0.05, ly * H + H * 0.004);
    g.save(); g.translate(lx * W, ly * H); symbol(g, shape, H * 0.028); g.restore();
  }
  g.fillStyle = '#7a2018'; g.fillRect(0, 0, W, H * 0.13);
  label(g, 'MOUNT ROSE TRAIL MAP', W * 0.5, H * 0.07, H * 0.1, '#fff', W * 0.9);
  g.fillStyle = '#d0342c'; g.beginPath(); g.arc(W * 0.42, H * 0.91, H * 0.035, 0, 6.29); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 4; g.stroke();
  g.fillStyle = '#7a2018'; g.fillRect(W * 0.46, H * 0.91, W * 0.42, H * 0.07);
  label(g, 'YOU ARE HERE (PROBABLY LOST)', W * 0.67, H * 0.946, H * 0.05, '#ffe27a', W * 0.4);
}

const RESORTS = [['HEAVENLISH', '#2f7fd6', 1], ['SOUTHSTAR', '#1f9a4c', -1], ['QUIRKWOOD', '#c0402c', 1], ['CEREAL BOWL', '#e08a1c', -1], ['SIESTA-AT-TAHOE', '#7a42b8', 1], ['HOMEWORK MTN', '#26788c', -1], ['RHINESTONE PEAK', '#b8327a', 1]];

/** A signpost to all the other mountains round the lake. */
function signpost(C, x, z) {
  const s = C.sys.create('signpost', { x, z, climbable: false, solid: false, collapseFrac: 0.6 }), cells = [];
  for (let j = 0; j < 4; j++) { const c = s.cell(x, j * 5 + 2.5, z, 1.2, 5, 1.2, { level: j, col: 'p', hp: 12, color: new THREE.Color(LOG), style: STYLE.STONE, faces: j === 3 ? 55 : 51 }); if (j) c.down.push(cells[j - 1].i); cells.push(c); }
  RESORTS.forEach(([name, col, dir], i) => {
    const y = 18 - i * 2.15, rect = C.atlas.rect(300, 60, inkFor((g, W, H) => {
      g.fillStyle = col; g.fillRect(0, 0, W, H);
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, H - 8, W, 8);
      label(g, dir > 0 ? `${name} \u25b6` : `\u25c0 ${name}`, W / 2, H / 2, 42, '#fff', W * 0.92);
    }));
    const cell = cells[Math.min(3, (y / 5) | 0)], cx = x + dir * 3.4, yaw = dir * 0.12;
    wallSign(C, s, [cell], rect, { x: cx + Math.sin(yaw) * 0.7, y, z: z + 0.75, w: 9.4, h: 1.85, yaw, color: 0xffffff });
    C.sys.trim('box', { x: cx, y, z: z + 0.35, yaw, sx: 9.6, sy: 2, sz: 0.5, color: new THREE.Color(col).getHex(), cell });
  });
  C.sys.trim('cone', { x, y: 21, z, sx: 3, sy: 2, sz: 3, color: SNOW, cell: cells[3] });
}

// ---------------------------------------------------------------------------- landmarks

/** The way onto the snow: two stone towers with a log beam and the name of the place. */
function gate(C) {
  const Z = -54, s = C.sys.create('mountain-gate', { x: 0, z: Z, climbable: false, maxCant: 3, levelFrac: 0.3, collapseFrac: 0.4 }), tops = [];
  for (const side of [-1, 1]) {
    const x = side * 30, cells = [];
    for (let j = 0; j < 7; j++) {
      const w = 8 - j * 0.5, c = s.cell(x, j * 4.5 + 2.25, Z, w, 4.5, w, { level: j, col: `t${side}`, hp: 30, color: new THREE.Color(j % 2 ? 0x8f8880 : 0x7d766f), style: STYLE.STONE, faces: j === 6 ? 55 : 51 });
      if (j) c.down.push(cells[j - 1].i);
      cells.push(c);
    }
    C.sys.trim('pyramid', { x, y: 34.2, z: Z, sx: 9.6, sy: 5.4, sz: 9.6, color: SNOW, cell: cells[6] });
    C.sys.trim('box', { x, y: 31.6, z: Z, sx: 7.4, sy: 0.9, sz: 7.4, color: OAK, cell: cells[6] });
    for (const f of [-1, 1]) {
      pane(C, { x, y: 25, z: Z + f * 2.75, sx: 1.6, sy: 3.4, sz: 0.4, cell: cells[5] });
      pane(C, { x, y: 14, z: Z + f * 3.4, sx: 1.4, sy: 3, sz: 0.4, cell: cells[3] });
      // crossed skis
      for (const o of [-1, 1]) C.sys.trim('box', { x, y: 7.2, z: Z + f * (3.95 + 0.12 * o), rz: o * 0.5, sx: 0.8, sy: 9.5, sz: 0.25, color: o > 0 ? 0xd0342c : 0x1f6fd6, cell: cells[1] });
    }
    for (const [dx, dz, w] of [[4, 3, 12], [-5, -2, 11], [1, -6, 13]]) piece(C, 'drift', { x: x + dx, y: -0.1, z: Z + dz, yaw: dx, sx: w, sy: 1.8, sz: w * 0.7, color: BANK });
    tops.push(cells[4]);
    C.painter.glow(x, Z + 6, 15, 0xffb060, C.night ? 0.5 : 0);
  }
  const beam = [];
  for (let i = 0; i < 6; i++) { const c = s.cell(-21.7 + i * 8.66, 21.2, Z, 8.7, 3, 3, { level: 4, col: `b${i}`, hp: 26, color: new THREE.Color(LOG), style: STYLE.STONE, faces: 63, grounded: false }); if (i) { c.lat.push(beam[i - 1].i); beam[i - 1].lat.push(c.i); } beam.push(c); }
  beam[0].lat.push(tops[0].i); tops[0].lat.push(beam[0].i); beam[5].lat.push(tops[1].i); tops[1].lat.push(beam[5].i);
  for (const c of beam) C.sys.trim('box', { x: c.x, y: 23.1, z: Z, sx: 8.7, sy: 0.9, sz: 3.8, color: SNOW, cell: c });
  board(C, s, beam, {
    x: 0, y: 29.6, z: Z, w: 42, h: 11, need: 0.75, legs: 0,
    draw(g, W, H) {
      planks(g, W, H, { text: '', bg: '#4a2c18' });
      g.fillStyle = '#eaf3ff'; g.beginPath(); g.moveTo(W * 0.04, H * 0.9); g.lineTo(W * 0.1, H * 0.3); g.lineTo(W * 0.125, H * 0.46); g.lineTo(W * 0.15, H * 0.36); g.lineTo(W * 0.2, H * 0.9); g.fill();
      label(g, 'MOUNT ROSE', W * 0.58, H * 0.42, H * 0.6, '#fff3d6', W * 0.72, SERIF);
      label(g, 'ELEVATION: YES   \u2022   PLEASE FEED THE YETI', W * 0.58, H * 0.8, H * 0.15, '#ffcf7a', W * 0.72);
    },
  });
}

function clockTower(C) {
  const x = -73, z = -44, { s, g } = house(C, 'clock-tower', { x, z, w: 12, d: 12, nx: 2, nz: 2, levels: 10, hp: 60, color: 0x8a5a34, style: STYLE.VICTORIAN, styleFn: (i, j) => (j < 4 || j > 7 ? STYLE.STONE : STYLE.VICTORIAN), colorFn: (i, j) => (j < 4 ? 0x86807a : j > 7 ? 0x6e472a : 0x8a5a34) });
  timber(C, g, { from: 4 });
  const cells = [8, 9].flatMap((j) => [0, 1].flatMap((i) => [0, 1].map((k) => g.at(i, j, k))));
  const face = C.atlas.rect(256, 256, inkFor((c, W) => {
    c.fillStyle = '#3a2214'; c.fillRect(0, 0, W, W);
    c.fillStyle = '#c98b4a'; c.beginPath(); c.arc(128, 128, 122, 0, 6.29); c.fill();
    c.fillStyle = C.night ? '#ffe9b8' : '#fdf6e4'; c.beginPath(); c.arc(128, 128, 108, 0, 6.29); c.fill();
    c.strokeStyle = '#2a1c14';
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; c.lineWidth = i % 3 ? 6 : 12; c.beginPath(); c.moveTo(128 + Math.sin(a) * 84, 128 - Math.cos(a) * 84); c.lineTo(128 + Math.sin(a) * 100, 128 - Math.cos(a) * 100); c.stroke(); }
    label(c, 'SNACK', 128, 88, 30, '#c0402c', 90); c.font = `22px ${FAT}`; c.fillStyle = '#c0402c'; c.fillText("O'CLOCK", 128, 174);
    c.lineCap = 'round';
    for (const [a, l, w] of [[1.95, 52, 13], [0.62, 80, 8]]) { c.lineWidth = w; c.beginPath(); c.moveTo(128, 128); c.lineTo(128 + Math.sin(a) * l, 128 - Math.cos(a) * l); c.stroke(); }
  }));
  for (const f of SIDES) { const p = facePos(g, f), [px, , pz] = at(p, 0, 0, 1.1); wallSign(C, s, faceCells(g, f, 8, 9), face, { x: px, y: 40.5, z: pz, w: 8.4, h: 8.4, yaw: p.yaw, color: 0xffe0a0 }); C.sys.trim('box', { x: at(p, 0, 0, 0.5)[0], y: 40.5, z: at(p, 0, 0, 0.5)[2], yaw: p.yaw, sx: 9.4, sy: 9.4, sz: 0.9, color: OAK, cell: g.at(0, 8, 0) }); }
  const top = g.at(0, 9, 0), H = g.height;
  C.sys.trim('box', { x, y: H + 0.4, z, sx: 15, sy: 1.2, sz: 15, color: OAK, cell: top });
  C.sys.trim('pyramid', { x, y: H + 7.6, z, sx: 16.4, sy: 13.4, sz: 16.4, color: SNOW, cell: top });
  C.sys.trim('cyl', { x, y: H + 16, z, sx: 0.5, sy: 5, sz: 0.5, color: 0xd8a040, cell: top });
  C.sys.trim('bulb', { x, y: H + 18.6, z, sx: 1.4, sy: 1.4, sz: 1.4, color: 0xffd070, boost: C.night ? 1.6 : 0.6, cell: top });
  eachWall(g, SIDES, 9, 9, (c, w) => piece(C, 'icing', { x: w.x + w.nx * 1.7, y: H, z: w.z + w.nz * 1.7, yaw: w.yaw, sx: w.w + 1.4, sy: 1.6, sz: 0.5, color: 0xe6f0ff, cell: c }));
  snowBanks(C, g, SIDES, 21);
}

/** Blow-up finish arch across the bottom of the race course. */
function finishArch(C) {
  const Z = -116, R = 17, s = C.sys.create('finish-arch', { x: -1, z: Z, climbable: false, collapseFrac: 0.45, levelFrac: 0.3 }), all = [];
  let prev = null;
  for (let i = 0; i < 13; i++) {
    const a = (i / 12) * Math.PI, c = s.cell(-1 - Math.cos(a) * R, 2 + Math.sin(a) * R * 0.95, Z, 4.8, 4.2, 4.2, {
      level: Math.min(4, Math.round(Math.sin(a) * 4)), col: `a${i}`, hp: 10, color: new THREE.Color(i % 2 ? 0xf6f8ff : 0xd8281e), style: STYLE.STONE, faces: 63, grounded: i === 0 || i === 12, q: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2 - a),
    });
    if (prev) { c.lat.push(prev.i); prev.lat.push(c.i); }
    skin(C, c, i % 2 ? 0xf6f8ff : 0xd8281e);
    prev = c; all.push(c);
  }
  board(C, s, all.slice(4, 9), { x: -1, y: 13.6, z: Z + 0.2, w: 21, h: 5, need: 0.7, text: 'FINISH LINE', sub: 'OF WHAT, WE FORGET', bg: '#14181f', rim: '#ffffff' });
}

/** The big-air jump: a ramp on trestles with a hut on top. */
function skiJump(C) {
  const s = C.sys.create('ski-jump', { x: JUMP_X, z: -200, base: 0, climbable: false, collapseFrac: 0.5, levelFrac: 0.25, maxCant: 2 }), N = 9, z0 = -234, z1 = -166, y0 = 64, y1 = 13, step = (z1 - z0) / (N - 1);
  const col = new THREE.Color(0x96614a), decks = [];
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1), z = z0 + step * i, y = y1 + (y0 - y1) * Math.pow(1 - t, 1.25), land = landHeight(JUMP_X, z), h = y - land - 1, n = Math.max(1, Math.round(h / 8));
    const slope = Math.atan((y0 - y1) * 1.25 * Math.pow(1 - t, 0.25) / (z1 - z0));
    let below = null;
    for (let j = 0; j < n; j++) {
      const sy = h / n, c = s.cell(JUMP_X, land + (j + 0.5) * sy, z, 5.4, sy, 2.4, { level: j, col: `c${i}`, hp: 26, color: col, style: STYLE.STONE, faces: 51 });
      if (below) c.down.push(below.i);
      // cross-bracing either side
      if (!C.low && i < N - 1) for (const o of [-1, 1]) strut(C, 'box', [JUMP_X + o * 3, land + j * sy, z], [JUMP_X + o * 3, land + (j + 1) * sy, z + step * 0.9], 0.5, { color: 0xd8dce6, cell: c });
      below = c;
    }
    const d = s.cell(JUMP_X, y, z, 9, 1.6, step / Math.cos(slope) + 0.4, { level: n, col: `c${i}`, hp: 22, color: new THREE.Color(SNOW), style: STYLE.STONE, faces: 63, grounded: false, q: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), slope) });
    d.down.push(below.i);
    if (i) { d.lat.push(decks[i - 1].i); decks[i - 1].lat.push(d.i); }
    decks.push(d);
    skin(C, d, SNOW, 0.06);
    for (const o of [-1, 1]) C.sys.trim('box', { x: JUMP_X + o * 4.7, y: y + 1.6, z, q: d.q, sx: 0.5, sy: 2.4, sz: step / Math.cos(slope) + 0.4, color: i % 2 ? 0xd8281e : 0xf6f8ff, cell: d });
    for (const o of [-0.8, 0.8]) C.sys.trim('box', { x: JUMP_X + o, y: y + 0.95, z, q: d.q, sx: 0.4, sy: 0.2, sz: step / Math.cos(slope) + 0.4, color: 0x6f8cc4, cell: d });
  }
  // the starting hut
  const h = s.cell(JUMP_X, y0 + 5, z0 - 5, 12, 9, 9, { level: 8, col: 'c0', hp: 26, color: new THREE.Color(0xc0402c), style: STYLE.VICTORIAN, faces: 63, grounded: false });
  h.down.push(decks[0].i);
  C.sys.trim('gable', { x: JUMP_X, y: y0 + 9.4, z: z0 - 5, sx: 15, sy: 5.5, sz: 11.5, color: SNOW, cell: h });
  for (const o of [-1, 1]) strut(C, 'box', [JUMP_X + o * 4, landHeight(JUMP_X, z0 - 8), z0 - 8], [JUMP_X + o * 4, y0 + 1, z0 - 7], 1.1, { color: 0x96614a, cell: h });
  board(C, s, [h], { x: JUMP_X, y: y0 + 6.4, z: z0 + 0.3, w: 11.4, h: 3.6, need: 0.9, text: 'BIG AIR', bg: '#14181f', rim: '#ffffff' });
}

/** Blocks carry the look of masonry; snow, plywood and canvas do not, so those get a plain skin. */
const skin = (C, c, color = SNOW, e = 0.12) => C.sys.trim('box', { x: c.x, y: c.y, z: c.z, sx: c.sx + e, sy: c.sy + e, sz: c.sz + e, q: c.q, color, cell: c });

/** Rails, boxes, kickers and a halfpipe up the right-hand run. */
function terrainPark(C) {
  const s = C.sys.create('terrain-park', { x: 160, z: -180, base: 0, climbable: false, solid: false, collapseFrac: 0.3, levelFrac: 0.1 });
  const snow = new THREE.Color(SNOW), hot = [0xff4030, 0xffb020, 0x2f8cff, 0xff5fb0, 0x36c870];
  // rails and boxes
  [[138, -146, 0], [150, -158, 1], [164, -146, 2], [140, -182, 3], [168, -184, 4], [152, -206, 0]].forEach(([x, z, k], i) => {
    const col = hot[k], y = landHeight(x, z), legs = [-5, 5].map((o) => s.cell(x, landHeight(x, z + o) + 1.3, z + o, 1, 2.8, 1, { level: 0, col: `r${i}${o}`, hp: 8, color: new THREE.Color(0x4a505c), style: STYLE.STONE, faces: 55 }));
    const a = [x, landHeight(x, z - 7) + 3, z - 7], b = [x, landHeight(x, z + 7) + 3, z + 7];
    if (i % 2) { strut(C, 'box', a, b, 2.4, { color: col, cell: legs[0], sz: 0.7 }); void y; } else for (const o of [-0.6, 0.6]) strut(C, 'cyl', [a[0] + o, a[1], a[2]], [b[0] + o, b[1], b[2]], 0.6, { color: col, cell: legs[0] });
  });
  // kickers: wedges of snow with a painted lip
  for (const [i, [x, z]] of [[134, -168], [160, -170], [172, -214], [140, -222]].entries()) {
    const y = landHeight(x, z), c = s.cell(x, y + 1.6, z, 9, 4.4, 9, { level: 0, col: `k${i}`, hp: 16, color: snow, style: STYLE.STONE, faces: 63, q: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.36) });
    skin(C, c);
    C.sys.trim('box', { x, y: y + 5.3, z: z + 3.6, rx: -0.36, sx: 9.2, sy: 0.4, sz: 0.7, color: 0x2f6cff, cell: c });
  }
  // halfpipe
  for (const side of [-1, 1]) for (let i = 0; i < 11; i++) {
    const x = 210 + side * 14, z = -138 - i * 8, y = landHeight(x, z), c = s.cell(x, y + 3, z, 6, 7.4, 8.1, { level: 0, col: `h${side}${i}`, hp: 20, color: snow, style: STYLE.STONE, faces: 63 });
    skin(C, c);
    C.sys.trim('gable', { x: x - side * 4.6, y: y - 0.2, z, sx: 9, sy: 4.4, sz: 8.1, color: SNOW, cell: c });
    C.sys.trim('box', { x: x - side * 2.9, y: y + 6.8, z, sx: 0.4, sy: 0.5, sz: 8.1, color: 0x2f6cff, cell: c });
  }
}

/** Festoon lights on tall posts down the sides of the square. */
function festoon(C, name, x, zs) {
  const s = C.sys.create(name, { x, z: zs[1], climbable: false, solid: false, collapseFrac: 0.4, levelFrac: 0.4 }), posts = [];
  zs.forEach((z, i) => {
    const c = s.cell(x, 7, z, 1.1, 14, 1.1, { level: 0, col: `p${i}`, hp: 10, color: new THREE.Color(LOG), style: STYLE.STONE, faces: 55 });
    C.sys.trim('cone', { x, y: 14.6, z, sx: 2.2, sy: 1.4, sz: 2.2, color: SNOW, cell: c });
    posts.push(c);
    if (!i) return;
    const n = C.low ? 7 : 13, z0 = zs[i - 1];
    for (let k = 0; k <= n; k++) {
      const t = k / n, y = 13.4 - 4 * 2.6 * t * (1 - t);
      C.sys.trim('bulb', { x, y, z: z0 + (z - z0) * t, sx: 0.8, sy: 1, sz: 0.8, color: 0xffd28a, boost: C.night ? 1.9 : 0.55, cell: posts[t < 0.5 ? i - 1 : i], anim: [ANIM.STEADY, 0, 0] });
      if (k) { const u = (k - 1) / n; strut(C, 'box', [x, 13.9 - 4 * 2.6 * u * (1 - u), z0 + (z - z0) * u], [x, y + 0.5, z0 + (z - z0) * t], 0.16, { color: 0x20242c, cell: posts[t < 0.5 ? i - 1 : i] }); }
    }
  });
}

/** A frozen fall over a black cliff, just past the edge of the fight. */
function waterfall(C) {
  const g = new Geo(), r = rng(41), X = 92, Z = -336;
  for (let i = 0; i < 26; i++) {
    const x = X - 46 + r() * 92, h = (30 + r() * 18) * (1 - Math.abs(x - X) / 74), y = landHeight(x, Z), w = 13 + r() * 10;
    g.add(new THREE.IcosahedronGeometry(1, 1), [0x3c3d48, 0x4b4a54, 0x33343f][i % 3], { x, y: y + h * 0.3, z: Z - 6 - r() * 10, sx: w, sy: h * 0.78, sz: 11, ry: r() * 6 });
    if (i % 2) g.add(new THREE.IcosahedronGeometry(1, 1), 0xe4eeff, { x, y: y + h * 1.02, z: Z - 9 - r() * 6, sx: w * 0.86, sy: 4.6, sz: 11, ry: r() * 6 });
  }
  const ice = new Geo();
  for (let i = 0; i < 44; i++) {
    const t = i / 43 - 0.5, x = X + t * 36 + (r() - 0.5) * 2, h = 34 - Math.abs(t) * 22 + r() * 6, y = landHeight(x, Z + 6), w = 1.3 + r() * 1.7;
    ice.add(new THREE.CylinderGeometry(w * 1.1, w * (0.5 + r()), h, 7), [0x9fd8f2, 0xc6ecfb, 0x7fc0e6][i % 3], { x, y: y + h / 2 - 1, z: Z + 6 + Math.abs(t) * -5 + r() * 2.4 });
    if (i % 3 === 0) ice.add(new THREE.ConeGeometry(w, 9 + r() * 9, 6), 0xd8f4ff, { x: x + 1, y: y + h - 7, z: Z + 8.6, rx: Math.PI });
  }
  for (let i = 0; i < 9; i++) ice.add(new THREE.SphereGeometry(1, 9, 6), 0xd2ecfa, { x: X - 20 + i * 5, y: landHeight(X - 20 + i * 5, Z + 9), z: Z + 9 + r() * 3, sx: 5, sy: 3 + r() * 3, sz: 4 });
  const rm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true });
  const im = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.18, metalness: 0.05, emissive: C.night ? 0x1a5a90 : 0x103c5c, emissiveIntensity: C.night ? 0.7 : 0.35 });
  for (const m of [new THREE.Mesh(g.build(), rm), new THREE.Mesh(ice.build(), im)]) { m.name = 'world-waterfall'; C.group.add(m); C.disposables.push(m.geometry, m.material); }
}

/** Snow blown from the guns, moved by the graphics card. One draw call for all of them. */
function snowPlumes(C, guns) {
  const per = C.low ? 14 : C.quality === 'high' ? 44 : 28, n = guns.length * per, r = rng(23), card = new THREE.PlaneGeometry(1, 1), geo = new THREE.InstancedBufferGeometry();
  geo.index = card.index; geo.setAttribute('position', card.attributes.position); geo.setAttribute('uv', card.attributes.uv);
  const from = new Float32Array(n * 4), dir = new Float32Array(n * 4);
  guns.forEach((p, i) => { for (let k = 0; k < per; k++) { const a = p.yaw + (r() - 0.5) * 0.5; from.set([p.x, p.y + 2, p.z, r()], (i * per + k) * 4); dir.set([Math.sin(a) * (9 + r() * 5), 8 + r() * 4, Math.cos(a) * (9 + r() * 5), r()], (i * per + k) * 4); } });
  const on = new THREE.InstancedBufferAttribute(new Float32Array(n).fill(1), 1);
  geo.setAttribute('aFrom', new THREE.InstancedBufferAttribute(from, 4)); geo.setAttribute('aDir', new THREE.InstancedBufferAttribute(dir, 4)); geo.setAttribute('aOn', on);
  geo.instanceCount = n;
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uTime: C.U.uTime, uCol: { value: new THREE.Color(C.night ? 0xa8bce4 : 0xffffff).multiplyScalar(C.night ? 0.7 : 1.35) } },
    vertexShader: /* glsl */`
      attribute vec4 aFrom, aDir; attribute float aOn; uniform float uTime; varying vec2 vUv; varying float vA;
      void main() {
        float t = fract(aFrom.w + uTime * 0.3), s = t * 3.0;
        vec3 c = aFrom.xyz + aDir.xyz * s * (1.0 - 0.13 * s) + vec3(sin(uTime + aDir.w * 9.0) * 1.2 * s, -1.9 * s * s, 0.0);
        vec4 mv = viewMatrix * vec4(c, 1.0);
        mv.xy += position.xy * (1.2 + 7.5 * t);
        vUv = uv; vA = aOn * smoothstep(0.0, 0.06, t) * (1.0 - t) * 0.34;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uCol; varying vec2 vUv; varying float vA;
      void main() {
        float a = 1.0 - smoothstep(0.0, 0.5, length(vUv - 0.5));
        if (a * vA < 0.004) discard;
        gl_FragColor = vec4(uCol, a * vA);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.renderOrder = 4; mesh.name = 'world-snowmaking';
  C.group.add(mesh);
  C.disposables.push(geo, mat);
  const alive = guns.map(() => true);
  C.anims.push(() => {
    for (let i = 0; i < guns.length; i++) {
      if (!alive[i] || (guns[i].alive && !guns[i].flying)) continue;
      alive[i] = false;
      on.array.fill(0, i * per, (i + 1) * per);
      on.needsUpdate = true;
    }
  });
}

function smokeFrom(C, s, c, phase) {
  let t = phase;
  const v = new THREE.Vector3(c.x, c.y, c.z);
  C.anims.push((dt) => { t -= dt; if (t <= 0 && s.state === 0 && c.cell.state === 0) { t = 3.4; C.fx.dust(v.clone(), 0.55); } });
}

// ---------------------------------------------------------------------------- village

function village(C) {
  const deep = 0x7a4826;
  { // --- the grand hotel
    const { s, g } = house(C, 'grand-hotel', {
      x: -94, z: -90, w: 44, d: 36, nx: 6, nz: 5, levels: 15, color: 0xb08a5e, colorFn: (i, j) => (j < 2 ? 0x86807a : j < 10 ? 0xb58a5a : 0x8a5a36), ...stoneFoot(STYLE.VICTORIAN, 2),
      setback: massing(6, 5, [[9, { z: [0, 2] }], [12, { x: [2, 0], z: [0, 2] }]]),
    });
    const front = tier(g, { levels: 9 }), upper = tier(g, { z: [0, 2], levels: 12 });
    snowCap(C, g);
    timber(C, g, { from: 2 });
    balconies(C, g, ['+z', '+x', '-x'], CREAM, { from: 3, to: 13, pattern: (i, j) => (i + j) % 2 === 0, style: STYLE.VICTORIAN });
    for (const [t, lv, w, h] of [[0, 8, 22, 13], [-16, 8, 11, 7], [16, 8, 11, 7]]) crossGable(C, front, '+z', front.at(t < 0 ? 0 : t > 0 ? 5 : 2, lv, 4), { t, y: 40.5, w, h, depth: 13 });
    crossGable(C, upper, '+x', upper.at(5, 11, 1), { y: 54, w: 15, h: 9, depth: 12 });
    crossGable(C, tier(g, { x: [2, 0], z: [0, 2] }), '+z', g.at(3, 14, 2), { y: 67.5, w: 17, h: 10, depth: 16 });
    shops(C, g, ['+z', '+x'], { color: OAK, awnings: [0x7a2018, 0x26483a], seed: 61 });
    wallBoard(C, s, g, '+z', { from: 5, to: 6, y: 27, w: 34, h: 7.4, text: 'GRAND FLAKE HOTEL', sub: 'NO TWO BILLS ALIKE', font: SERIF });
    snowBanks(C, g, SIDES, 3);
    smokeFrom(C, s, chimney(C, g, 2, 0, 9, 4), 1);
    if (C.night) C.painter.glow(-94, -64, 34, 0xffb060, 0.6);
  }
  { // --- the other big one
    const { s, g } = house(C, 'bigfoot-inn', {
      x: 94, z: -90, w: 44, d: 36, nx: 6, nz: 5, levels: 11, color: 0x9a5434, colorFn: (i, j) => (j < 2 ? 0x7f7a76 : 0x9c5a38), ...stoneFoot(STYLE.VICTORIAN, 2),
      setback: massing(6, 5, [[7, { x: [2, 0] }]]),
    });
    const wing = tier(g, { levels: 7 }), top = tier(g, { x: [2, 0] });
    snowCap(C, wing);
    timber(C, g, { from: 2 });
    balconies(C, g, ['+z', '-x'], CREAM, { from: 2, pattern: (i, j) => (i + j) % 2 === 1, style: STYLE.VICTORIAN });
    bigRoof(C, top, 15, { ridge: 'z', wall: deep });
    crossGable(C, wing, '-x', wing.at(0, 6, 2), { y: 31.5, w: 18, h: 11, depth: 13 });
    shops(C, g, ['+z', '-x'], { color: OAK, awnings: [0xb87a20, 0x26483a], seed: 62 });
    wallBoard(C, s, g, '+z', { from: 7, to: 8, t: 7, y: 36.5, w: 25, h: 7, text: 'BIGFOOT INN', sub: 'SIZE 94 SLIPPERS PROVIDED' });
    snowBanks(C, g, SIDES, 4);
    // one very large carved footprint over the door
    for (const [t, y, w, h] of [[0, 14, 5, 8], [-2.6, 19, 1.5, 1.9], [-0.9, 19.8, 1.5, 2], [0.8, 19.8, 1.4, 1.9], [2.4, 19, 1.3, 1.7]]) C.sys.trim('cyl', { x: 80 + t, y, z: -70.7, rx: Math.PI / 2, sx: w, sy: 0.6, sz: h, color: CREAM, cell: g.at(1, 3, 4) });
    smokeFrom(C, s, chimney(C, top, 2, 1, 14, 4), 2.2);
    if (C.night) C.painter.glow(94, -64, 34, 0xffb060, 0.6);
  }
  { // --- base lodge: a long hall with a glass prow
    const { s, g } = house(C, 'base-lodge', { x: -92, z: -8, w: 40, d: 46, nx: 6, nz: 7, levels: 4, color: 0x9a6236, colorFn: (i, j) => (j < 1 ? 0x86807a : 0xa0683a), ...stoneFoot(STYLE.VICTORIAN) });
    timber(C, g);
    bigRoof(C, g, 17, { ridge: 'z', wall: deep });
    crossGable(C, g, '+x', g.at(5, 3, 3), { y: 9, w: 24, h: 21, depth: 16 });
    // glass walls either side of the prow
    eachWall(g, ['+x'], 1, 2, (c, w) => pane(C, { x: w.x + 0.5, y: c.y, z: w.z, yaw: w.yaw, sx: w.w - 1.2, sy: 3.5, sz: 0.3, cell: c }));
    shops(C, g, ['+x', '+z'], { color: OAK, awnings: [0x7a2018], every: 2, seed: 63 });
    for (const t of [-13, -6.5, 6.5, 13]) { const [x, , z] = at(facePos(g, '+x'), t, 0, 4.2); C.sys.trim('cyl', { x, y: 4.6, z, sx: 1.7, sy: 9.2, sz: 1.7, color: LOG, cell: g.at(5, 0, 3) }); C.sys.trim('box', { x, y: 0.8, z, sx: 2.8, sy: 1.8, sz: 2.8, color: ROCK, cell: g.at(5, 0, 3) }); }
    wallBoard(C, s, g, '+x', { from: 1, to: 1, out: 4.6, y: 8.2, w: 27, h: 4.6, text: 'BASE LODGE', sub: '$19 FRIES. STILL WORTH IT.' });
    for (const [i, k, d] of [[1, 1, 0.4], [4, 5, 2]]) smokeFrom(C, s, chimney(C, g, i, k, 17, 4.4), d);
    snowBanks(C, g, ['-x', '-z', '+z'], 5);
    if (C.night) C.painter.glow(-62, -8, 30, 0xffb050, 0.6);
  }
  clockTower(C);
  { // --- apres-ski
    const { s, g } = house(C, 'sleepy-marmot', { x: 92, z: -26, w: 34, d: 28, nx: 5, nz: 4, levels: 3, color: 0x8a3c26, colorFn: (i, j) => (j < 1 ? 0x7f7a76 : 0x94462c), ...stoneFoot(STYLE.VICTORIAN) });
    timber(C, g);
    bigRoof(C, g, 13, { ridge: 'x', wall: 0x6a3320 });
    shops(C, g, ['-x', '+z'], { color: OAK, awnings: [0xb87a20], seed: 64 });
    wallBoard(C, s, g, '-x', { from: 1, to: 2, y: 11.4, w: 24, h: 5.6, text: 'THE SLEEPY MARMOT', sub: 'APR\u00c8S-SKI \u2022 HOT COCOA \u2022 NAPS' });
    smokeFrom(C, s, chimney(C, g, 3, 1, 13, 4), 0.9);
    snowBanks(C, g, ['+x', '-z', '+z'], 6);
    if (C.night) C.painter.glow(66, -26, 24, 0xff9a48, 0.7);
  }
  { // --- rental shop
    const { s, g } = house(C, 'rent-a-plank', { x: 92, z: 10, w: 34, d: 24, nx: 5, nz: 4, levels: 3, color: 0x3c6478, colorFn: (i, j) => (j < 1 ? 0x7f7a76 : 0x46708a), ...stoneFoot(STYLE.VICTORIAN) });
    timber(C, g, { light: 0x5a3a24 });
    bigRoof(C, g, 11, { ridge: 'x', wall: 0x335568 });
    shops(C, g, ['-x', '+z'], { color: 0x2c4a5c, awnings: [0xd0342c, 0xe0a030], seed: 65 });
    wallBoard(C, s, g, '-x', { from: 1, to: 2, y: 11.2, w: 21, h: 5.4, text: 'RENT-A-PLANK', sub: 'SKIS \u2022 BOARDS \u2022 REGRETS', bg: '#1c3a4c', rim: '#ffd24a' });
    // two giant skis crossed on the roof
    for (const o of [-1, 1]) C.sys.trim('box', { x: 78, y: 27, z: 10 + o * 0.4, rx: o * 0.42, sx: 0.5, sy: 21, sz: 2, color: o > 0 ? 0xd0342c : 0xffc21a, cell: g.at(0, 2, 1) });
    snowBanks(C, g, ['+x', '-z'], 7);
  }
  { // --- gondola station
    const { s, g } = house(C, 'gondola-station', { x: 50, z: 51, w: 24, d: 26, nx: 4, nz: 4, levels: 3, color: 0x5c6470, colorFn: (i, j) => (j < 1 ? 0x7f7a76 : 0x6a7280), style: STYLE.GLASS, ...stoneFoot(STYLE.GLASS), hp: 24 });
    belt(C, g, [0, 2], LOG, { h: 1, out: 1 });
    bigRoof(C, g, 8, { ridge: 'z', wall: SLATE, glass: false });
    for (const f of ['-z']) for (const t of [-3.4, 3.4]) {
      const p = facePos(g, f), [x, y, z] = at(p, t, 6.4, 0.3);
      C.sys.trim('box', { x, y, z, yaw: p.yaw, sx: 5.8, sy: 10.4, sz: 0.8, color: 0x0f1218, cell: g.at(1, 1, 0) });
      C.sys.trim('neon', { x, y: 12.1, z: z - 0.3, sx: 5.6, sy: 0.5, sz: 0.4, color: 0x40ff90, boost: C.night ? 1.4 : 0.9, cell: g.at(1, 2, 0) });
      for (const e of [-1, 1]) C.sys.trim('box', { x: x + e * 3.1, y, z: z - 0.4, sx: 0.6, sy: 10.6, sz: 0.9, color: 0xffc030, cell: g.at(1, 1, 0) });
    }
    wallBoard(C, s, g, '-x', { from: 1, to: 2, y: 10.5, w: 21, h: 5.6, text: 'GONDOLA', sub: 'PLEASE DO NOT EAT THE CABINS', bg: '#7a2018', rim: '#ffd24a' });
    wallBoard(C, s, g, '+z', { from: 1, to: 2, y: 10.5, w: 19, h: 5.4, text: 'GONDOLA', sub: '8 PEOPLE OR 1 PAW', bg: '#7a2018', rim: '#ffd24a' });
    snowBanks(C, g, ['+x', '+z'], 8);
    C.gondolaStation = s;
  }
  { // --- fondue, and the tallest cheese on the mountain
    const { s, g } = house(C, 'fondue-factory', { x: -92, z: 90, w: 34, d: 30, nx: 5, nz: 5, levels: 4, color: 0xc09a58, colorFn: (i, j) => (j < 1 ? 0x86807a : 0xc8a05c), ...stoneFoot(STYLE.VICTORIAN) });
    timber(C, g);
    bigRoof(C, g, 13, { ridge: 'x', wall: 0x9a7434 });
    shops(C, g, ['+x', '+z'], { color: OAK, awnings: [0xffc030, 0xd0342c], seed: 66 });
    wallBoard(C, s, g, '+x', { from: 2, to: 3, y: 15.6, w: 24, h: 5.8, text: 'FONDUE FACTORY', sub: 'DIP FIRST, ASK LATER', bg: '#7a4a10', rim: '#ffd24a' });
    smokeFrom(C, s, chimney(C, g, 1, 1, 13, 4), 1.7);
    snowBanks(C, g, ['-x', '-z'], 9);
  }
  { // --- ski school
    const { s, g } = house(C, 'ski-school', { x: -92, z: 48, w: 32, d: 22, nx: 5, nz: 4, levels: 3, color: 0x2f7a4c, colorFn: (i, j) => (j < 1 ? 0x86807a : 0x3a8456), ...stoneFoot(STYLE.VICTORIAN) });
    timber(C, g, { light: 0xe8d9b8 });
    bigRoof(C, g, 11, { ridge: 'x', wall: 0x2c6844 });
    shops(C, g, ['+x', '+z'], { color: 0x26483a, awnings: [0xffc030], every: 2, seed: 67 });
    wallBoard(C, s, g, '+x', { from: 1, to: 2, y: 11.2, w: 19, h: 5.4, text: 'SKI SCHOOL', sub: 'PIZZA! PIZZA! PIZZA!!', bg: '#1c5a36', rim: '#ffffff' });
    snowBanks(C, g, ['-x', '-z'], 10);
  }
  { // --- yodel hall
    const { s, g } = house(C, 'yodel-hall', { x: 92, z: 90, w: 36, d: 32, nx: 5, nz: 5, levels: 5, color: 0x8a3a4a, colorFn: (i, j) => (j < 1 ? 0x7f7a76 : 0x964254), ...stoneFoot(STYLE.VICTORIAN) });
    timber(C, g, { light: CREAM });
    bigRoof(C, g, 15, { ridge: 'z', wall: 0x7a3244 });
    shops(C, g, ['-x', '+z'], { color: OAK, awnings: [0xe0a030], seed: 68 });
    wallBoard(C, s, g, '-x', { from: 2, to: 3, y: 16.6, w: 24, h: 6, text: 'YODEL HALL', sub: 'TONIGHT: ECHO (AND ECHO)', bg: '#4a1c2c', rim: '#ffd24a' });
    photoBoard(C, s, faceCells(g, '+z', 2, 4), PHOTOS.kitty, { x: 92, y: 15.5, z: 107.2, w: 11, h: 11, border: '#c98b4a', caption: 'OPERA CAT' });
    snowBanks(C, g, ['+x', '-z'], 11);
  }
  { // --- sweaters
    const { s, g } = house(C, 'itchy-sweaters', { x: 92, z: 48, w: 26, d: 22, nx: 4, nz: 4, levels: 4, color: 0xd8c49a, colorFn: (i, j) => (j < 1 ? 0x7f7a76 : 0xcfb98c), ...stoneFoot(STYLE.VICTORIAN) });
    timber(C, g);
    bigRoof(C, g, 11, { ridge: 'x', wall: 0xb09a6c });
    shops(C, g, ['-x', '+z'], { color: 0x7a2018, awnings: [0x26588c], seed: 69 });
    wallBoard(C, s, g, '-x', { from: 2, to: 3, y: 15, w: 19, h: 5.2, text: 'ITCHY SWEATERS', bg: '#26588c', rim: '#ffffff' });
    snowBanks(C, g, ['+x', '-z', '+z'], 12);
  }

  // --- the outskirts: condominiums, as far as the eye can bear
  const flats = [
    ['snooze-condos', -188, -60, 7, 0x9a7048, 'SNOOZE BUTTON CONDOS', 'NINE MORE MINUTES', '+x'], ['cabin-fever', -188, 10, 5, 0x7a5a3c, 'CABIN FEVER RENTALS', null, '+x'], ['pow-pow', -188, 82, 8, 0x8a4a34, null, null, '+x'],
    ['altitude', 188, -62, 9, 0x5a7284, 'ALTITUDE SUITES', 'NOW WITH AIR', '-x'], ['ski-patrol', 188, 8, 4, 0xb03428, 'SKI PATROL', 'WE SAW THAT', '-x'], ['timeshare', 188, 82, 7, 0x8c7a52, 'TIMESHARE TOWERS', 'FREE COFFEE (4 HR TALK)', '-x'],
    ['parking-view', 92, 194, 11, 0xa8743e, 'PARKING VIEW HOTEL', 'ACCURATE SINCE FOREVER', '-z'], ['lot-lodge', 188, 196, 6, 0x6a4a34, null, null, '-x'], ['far-lodge', -188, 194, 6, 0x4f6a58, 'LOST GLOVE LODGE', null, '+x'],
  ];
  flats.forEach(([name, x, z, lv, color, text, sub, face], n) => {
    const tall = lv > 6, light = new THREE.Color(color).lerp(new THREE.Color(CREAM), 0.55).getHex();
    const { s, g } = house(C, name, { x, z, w: 40, d: 36, nx: 6, nz: 5, levels: lv, color, colorFn: (i, j) => (j < 1 ? 0x86807a : color), ...stoneFoot(n % 3 === 1 ? STYLE.BRICK : STYLE.VICTORIAN), setback: tall ? massing(6, 5, [[lv - 3, { x: x < 0 ? [2, 0] : [0, 2] }]]) : undefined });
    timber(C, g, { light: n % 2 ? OAK : LOG });
    balconies(C, g, ['+z', face], light, { from: 1, pattern: (i, j) => (n % 2 ? i % 2 === 1 : (i + j) % 2 === 0), style: STYLE.VICTORIAN });
    if (tall) {
      snowCap(C, g);
      const low = tier(g, { levels: lv - 3 }), up = tier(g, { x: x < 0 ? [2, 0] : [0, 2] });
      crossGable(C, up, '+z', up.at(1, lv - 1, 4), { y: g.height, w: 17, h: 9, depth: 14 });
      crossGable(C, low, x < 0 ? '-x' : '+x', low.at(x < 0 ? 0 : 5, lv - 4, 2), { y: low.height, w: 15, h: 8, depth: 11 });
      crown(C, g, light, { size: 0.8 });
    } else bigRoof(C, g, 14, { ridge: n % 2 ? 'x' : 'z', wall: color });
    if (text) wallBoard(C, s, g, face, { from: Math.min(2, lv - 2), to: Math.min(3, lv - 1), y: Math.min(3, lv - 1) * 4.5, w: 27, h: sub ? 6.4 : 5, text, sub, bg: n % 2 ? '#1c3a4c' : '#4a2c18' });
    snowBanks(C, g, SIDES, n + 20);
    if (!tall) smokeFrom(C, s, chimney(C, g, 1, 1, 13, 3.6), n * 0.6);
  });
  { // --- lift tickets, by the road
    const { s, g } = house(C, 'lift-tickets', { x: -46, z: 118, w: 24, d: 9, nx: 4, nz: 2, levels: 2, levelH: 4, color: 0x8a5a34, style: STYLE.STONE, hp: 14 });
    bigRoof(C, g, 5, { ridge: 'x', wall: LOG, glass: false, over: 4 });
    eachWall(g, ['+z', '-z'], 0, 0, (c, w) => pane(C, { x: w.x, y: 2.6, z: w.z + w.nz * 0.2, sx: 3.8, sy: 2.2, sz: 0.4, cell: c }));
    wallBoard(C, s, g, '+z', { from: 1, to: 1, y: 6.2, w: 20, h: 3.6, text: 'LIFT TICKETS: BRING A LOAN' });
  }
}

function mapBoard(C) {
  const x = -46, z = 34, s = C.sys.create('trail-map', { x, z, climbable: false, collapseFrac: 0.5 }), cells = [];
  for (const o of [-1, 1]) for (let j = 0; j < 4; j++) { const c = s.cell(x + o * 13, j * 4.6 + 2.3, z, 1.8, 4.6, 1.8, { level: j, col: `p${o}`, hp: 16, color: new THREE.Color(LOG), style: STYLE.STONE, faces: j === 3 ? 55 : 51 }); if (j) c.down.push(cells[cells.length - 1].i); cells.push(c); }
  board(C, s, cells, { x, y: 12, z, w: 23, h: 12.6, draw: drawMap, need: 0.8 });
  C.sys.trim('gable', { x, y: 18.4, z, yaw: Math.PI / 2, sx: 6, sy: 3.4, sz: 30, color: SNOW, cell: cells[3] });
  if (C.night) C.painter.glow(x, z + 6, 16, 0xffd8a0, 0.5);
}

// ---------------------------------------------------------------------------- props

function furniture(C, lifts) {
  const P = C.props, r = C.rand;
  const post = [];
  for (const x of [-60, 60]) for (const z of [-34, 0, 34]) if (!(x > 0 && z === 34)) post.push([x, z, 0]);
  for (const x of [-22, 22]) for (const z of [70, 120]) post.push([x, z, 0]);
  lamps(C, post, { kind: 'globe', color: 0xffc070, radius: 15, alpha: C.night ? 0.6 : 0 });
  const street = [];
  for (const x of [-210, -170, -104, -70, 60, 104, 170, 210]) street.push([x, 121.6, x < 0 ? 0 : Math.PI]);
  for (const z of [-80, -30, 30, 76]) street.push([-122, z, Math.PI], [122, z, 0]);
  lamps(C, street, { radius: 14, alpha: C.night ? 0.6 : 0 });

  // floodlights up the runs
  for (const [x, z, yaw] of [[-40, -128, 0.9], [34, -150, -0.9], [-42, -190, 0.9], [32, -218, -0.9], [120, -140, 1.2], [118, -200, 1.2], [188, -160, -1.2], [-138, -150, -1.2], [-140, -206, -1.2]]) P.add('floodlight', x, z, { yaw });
  for (const [x, z, yaw] of [[-50, 78, 0.9], [42, 112, -2.3]]) P.add('floodlight', x, z, { yaw });

  // the race course
  for (let i = 0; i < 9; i++) P.add('slalom', -4 + (i % 2 ? 10 : -10), -134 - i * 20, { color: i % 2 ? 0x1f6fd6 : 0xd8281e });
  const guns = [[-37, -146, 1.2], [31, -172, -1.2], [-38, -226, 1.2], [118, -168, 1.4], [184, -132, -1.4], [-141, -178, -1.4], [30, -124, -1.0]].map(([x, z, yaw]) => P.add('snowgun', x, z, { yaw, color: 0xffc21a }));
  snowPlumes(C, guns);

  // fire pits and tables where people sit about
  for (const [x, z] of [[60, -18], [58, 14], [-56, 16], [-24, 52], [24, 50]]) { P.add('firepit', x, z, { yaw: r() * 3 }); if (C.night) C.painter.glow(x, z, 15, 0xff8030, 0.75); }
  for (const [x, z, c] of [[68, -34, 0xd0342c], [68, -10, 0xffc21a], [-64, 4, 0x26588c], [-64, -22, 0xd0342c], [-12, 56, 0x2f9a5a], [12, 57, 0xffc21a], [66, 72, 0x26588c]]) P.add('brolly', x, z, { yaw: r() * 3, color: c });
  for (const [x, z, yaw] of [[-20, -44, 0], [-10, -44.6, 0], [12, -44, 0], [21, -44.8, 0], [70, 22, 1.57], [-66, -34, 1.57], [36, 30, 1.2], [-30, 62, 0.2], [-42, 24, 0]]) P.add('skirack', x, z, { yaw });
  for (const [x, z, yaw, c] of [[-26, -64, 0.6, 0xd0342c], [30, -72, -0.5, 0xffc21a], [160, 28, 0.2, 0xd0342c], [164, 34, 0.4, 0xd0342c], [-120, -118, 0.6, 0x2f8cff]]) P.add('snowmobile', x, z, { yaw, color: c });
  P.add('snowcat', 44, -106, { yaw: -0.7, color: 0xd0342c });
  P.add('snowcat', 118, -116, { yaw: 0.3, color: 0xff8a1c });
  P.add('snowcat', -132, -118, { yaw: 2.7, color: 0xd0342c });

  // groomers working the hill, turning round at the ends
  for (const [x, z, dir, from, to, color] of [[16, -200, 1, -300, -122, 0xd0342c], [-20, -270, -1, -304, -128, 0xff8a1c], [146, -150, -1, -290, -124, 0xd0342c]]) {
    const p = P.add('snowcat', x, z, { color });
    P.drive(p, { axis: 'z', at: x, from: -400, to: 0, dir, speed: 6 });
    C.anims.push(() => { const m = p.mover; if (!m) return; if ((m.dir > 0 && p.z > to) || (m.dir < 0 && p.z < from)) { m.dir = -m.dir; m.v = 0; p.yaw = m.dir > 0 ? 0 : Math.PI; } });
  }

  // car park, half full, all of it salted
  for (const [z, yaw] of [[166, 0], [195, Math.PI], [207, 0]]) for (let i = 0; i < 25; i++) {
    if (r() < 0.42 || (z === 166 && i > 15 && i < 21)) continue;
    car(C, -110.9 + i * 6.2, z, yaw + (r() - 0.5) * 0.08, r() < 0.4 ? 'pickup' : 'sedan');
  }
  car(C, -30, 151.5, Math.PI / 2, 'bus', 0x2f7fd0);
  for (const [x, z, yaw] of [[-146, -40, 0], [-146, 24, 0], [-146, 66, Math.PI], [146, -30, 0], [146, 52, Math.PI], [146, 100, 0]]) car(C, x, z, yaw);
  // traffic: everyone driving up at once
  [[131, -1, -200, 'bus', 0x2f7fd0, 15], [131, -1, -60, 'pickup', 0xd23a2e, 17], [131, -1, 90, 'sedan', 0x2b63c9, 17], [131, -1, 210, 'sedan', 0xf2a91c, 17],
    [143, 1, -240, 'pickup', 0x2f9c6a, 16], [143, 1, -110, 'sedan', 0xe8e6e0, 16], [143, 1, 40, 'bus', 0xc8402c, 14], [143, 1, 170, 'sedan', 0x7a42b8, 16]].forEach(([at0, dir, x, kind, color, speed]) => {
    const p = car(C, x, at0, 0, kind, color);
    P.drive(p, { axis: 'x', at: at0, from: -310, to: 310, dir, speed });
  });

  // the woods between the runs, and pines about the village
  const clear = (x, z) => {
    if (runDistance(x, z) < 5) return false;
    for (const l of lifts) if (Math.abs(x - l.x) < l.half + 5 && z < 40) return false;
    if (Math.abs(x - 210) < 24 && z < -128 && z > -232) return false;
    return !C.sys.list.some((s) => x > s.aabb.minX - 5 && x < s.aabb.maxX + 5 && z > s.aabb.minZ - 5 && z < s.aabb.maxZ + 5);
  };
  for (let i = 0, n = 0, want = C.low ? 60 : 150; i < want * 8 && n < want; i++) {
    const x = r.range(-308, 308), z = r.range(-314, -122);
    if (!clear(x, z)) continue;
    P.add('slopepine', x, z, { yaw: r() * 6 }); n++;
  }
  for (let i = 0, n = 0, want = C.low ? 18 : 46; i < want * 9 && n < want; i++) {
    const x = r.range(-310, 310), z = r.range(-118, 310);
    if (Math.abs(x) < 224 && z < 236 && Math.abs(Math.abs(x) - 160) > 8) continue;
    if (Math.abs(z - 137) < 20 || Math.abs(Math.abs(x) - 134) < 15 || !clear(x, z)) continue;
    P.add('slopepine', x, z, { yaw: r() * 6 }); n++;
  }
  for (const [x, z] of [[-60, -52], [62, -54], [-64, 60], [-116, 26], [116, 30], [-116, 70], [116, 68], [30, 66], [-116, 108], [116, 112], [-68, 112], [-150, -20], [150, -24], [62, 112], [-114, -50], [66, 34]]) P.add('snowpine', x, z, { yaw: x });
}

/** Low boards round the rink with the ads every rink has. */
function rinkBoards(C) {
  const [rx, rz, rw, rd] = RINK, s = C.sys.create('ice-rink', { x: rx, z: rz, climbable: false, solid: false, collapseFrac: 0.3, levelFrac: 0.2 });
  const n = 9, m = 5, white = new THREE.Color(0xf0f4fc), cell = (x, z, w, d, key) => s.cell(x, 1.1, z, w, 2.2, d, { level: 0, col: key, hp: 6, color: white, style: STYLE.STONE, faces: 63 });
  const cap = (c, i) => { skin(C, c, 0xf0f4fc, 0.08); C.sys.trim('box', { x: c.x, y: 2.35, z: c.z, sx: c.sx + 0.3, sy: 0.35, sz: c.sz + 0.3, color: i % 2 ? 0xd0342c : 0x1f58b8, cell: c }); C.sys.trim('box', { x: c.x, y: 0.4, z: c.z, sx: c.sx + 0.12, sy: 0.6, sz: c.sz + 0.12, color: 0xffc21a, cell: c }); };
  for (let i = 0; i < n; i++) for (const t of [-1, 1]) if (!(t < 0 && i === 4)) cap(cell(rx - rw / 2 + (i + 0.5) * (rw / n), rz + t * (rd / 2 + 0.4), rw / n, 0.8, `x${i}${t}`), i);
  for (let i = 0; i < m; i++) for (const t of [-1, 1]) cap(cell(rx + t * (rw / 2 + 0.4), rz - rd / 2 + (i + 0.5) * (rd / m), 0.8, rd / m, `z${i}${t}`), i);
  // goals
  for (const t of [-1, 1]) {
    const x = rx + t * rw * 0.44, c = s.cell(x, 1.3, rz, 0.6, 2.6, 5.4, { level: 0, col: `g${t}`, hp: 5, color: new THREE.Color(0xd0342c), style: STYLE.STONE, faces: 63 });
    C.sys.trim('box', { x: x + t * 1.1, y: 1.2, z: rz, sx: 1.6, sy: 2.3, sz: 5, color: 0xdfe6f2, cell: c });
  }
}

// ---------------------------------------------------------------------------- the mountain moves

/** Now and then a slab lets go. Same odds for everybody: the lane is drawn by lot, and the warning is long enough to walk out of. */
function hazard(C) {
  let match = null, round = -1, wait = 0, calm = 0, big = 0, soon = false;
  const off = C.bus?.on?.('building:collapse', (e) => { if ((e?.size ?? 0) > 1.6 || e?.size === undefined) soon = true; });
  const at0 = new THREE.Vector3();
  return {
    dispose() { if (typeof off === 'function') off(); },
    play(dt, m) {
      if (m !== match || m.round !== round) { match = m; round = m.round; wait = 22 + m.rng() * 6; calm = 0; big = 0; soon = false; }
      calm += dt;
      // a big building coming down can be enough to set it off, but never twice in a row
      if (soon) { soon = false; if (calm > 14 && big < 3 && m.rng() < 0.6) { big++; wait = Math.min(wait, 2 + m.rng() * 3); } }
      wait -= dt;
      if (wait > 0) return;
      wait = 32 + m.rng() * 16;
      calm = 0;
      const x = LANES[Math.min(LANES.length - 1, Math.floor(m.rng() * LANES.length))], yaw = (m.rng() - 0.5) * 0.5 - x * 0.0035;
      // the lane is aimed at the middle of the village, wherever on the hill it starts
      const z = -236, top = x - Math.tan(yaw) * 190;
      at0.set(x, 0, -60);
      m.slides.start({
        x: top, z, yaw, length: 350, width: 62, height: 13, speed: 118, warn: WARN_TIME, by: null,
        hits: [{ dmg: 46, kb: 96, lift: 46, stun: 0.5, hitstop: 0.05, shake: 2.4, knockdown: true, heavyFx: true, sfx: 'heavy', unblockable: true }],
        city: { every: 30, radius: 18, power: 24 },
      });
      if (m.mode !== 'attract') {
        m.ui.announce('AVALANCHE!', { sub: 'GET OUT OF THE RED, OR JUMP!', duration: 1.8, style: 'default' });
        m.audio.announce?.('Avalanche!');
      }
      m.audio.sfx('collapse', { pan: 0, pitch: 0.5, volume: 0.9 });
      C.bus?.emit('news', { type: 'avalanche', who: null, position: at0.clone(), value: 'Mount Rose' });
    },
  };
}

// ---------------------------------------------------------------------------- layout

export function buildMountRose(C) {
  C.groundStatic = landHeight;
  paint(C);
  village(C);
  gate(C);
  mapBoard(C);
  signpost(C, 34, 62);
  rinkBoards(C);
  finishArch(C);
  skiJump(C);
  terrainPark(C);
  festoon(C, 'festoon-w', -57, [-38, -14, 10]);
  festoon(C, 'festoon-e', 63, [-40, -16, 8, 30]);
  trailSign(C, 1, -34, -84, 0.35, 'blue', 'MEDIUM RARE', 'WELL DONE BY NOON', 1);
  trailSign(C, 2, 36, -92, -0.35, 'black', "MOM DON'T LOOK", 'SHE LOOKED', -1);
  trailSign(C, 3, 122, -122, -0.2, 'park', 'SEND IT, GERALD', 'GERALD DID NOT', 1);
  trailSign(C, 4, -136, -126, 0.3, 'double', 'TAX SEASON', 'ALL DOWNHILL', -1);
  trailSign(C, 5, -30, -156, 0.5, 'green', 'PIZZA SLICE', 'SLOW. SLOWER.', 1);
  trailSign(C, 6, 30, -196, -0.5, 'blue', 'KNEES OPTIONAL', 'ICE? WHAT ICE', -1);

  // the lower station of the first chairlift is just a tower with a hut; the gondola has a proper home
  const lifts = [
    liftLine(C, {
      name: 'gondola', label: 'gondola', x: 50, half: 3.4, kind: 'gondola', hang: 5.7, low: 10.5, z0: 40, station: C.gondolaStation, color: 0x8a92a0,
      stops: [[14, 25], [-62, 24], [-128, 25], [-196, 26], [-280, 27], [-370, 26], [-460, 27]], end: [-560, 14], spacing: 44, speed: 7.5, colors: [0xd0342c, 0xffc21a, 0x1f6fd6, 0x2f9a5a, 0xff7a1c, 0xf2f5fa],
    }),
    liftLine(C, {
      name: 'chair-one', label: 'chairlift', x: -52, half: 3.6, kind: 'chair', hang: 5.7, low: 8.6, z0: -64, color: 0x3f6f58,
      stops: [[-65, 9.4], [-104, 18], [-168, 19], [-232, 19], [-320, 20], [-410, 20], [-500, 20]], end: [-590, 12], spacing: 21, speed: 6, colors: [0x2c5a8c, 0x2c5a8c, 0x2c5a8c, 0xffc21a],
    }),
    liftLine(C, {
      name: 'chair-two', label: 'chairlift', x: 112, half: 3.6, kind: 'chair', hang: 5.7, low: 8.6, z0: -122, color: 0x8c4a2c,
      stops: [[-123, 9.4], [-176, 18], [-232, 19], [-300, 20], [-390, 20], [-480, 20]], end: [-570, 12], spacing: 23, speed: 5.4, colors: [0xc0402c, 0xc0402c, 0xf2f5fa],
    }),
  ];
  furniture(C, lifts);
  waterfall(C);
  buildMountain(C);
  backdrop(C, []);

  if (!C.night) C.props.glow.value = 0.35;

  // news from the ropeways, at most one story every few seconds
  let quiet = 0, now = null, blame = null, blameT = 0;
  C.anims.push((dt) => { quiet -= dt; blameT -= dt; });
  for (const l of lifts) l.lost = (p) => {
    if (p.type) return;
    C.fx.sparks(new THREE.Vector3(p.x, p.y + 4, p.z), new THREE.Vector3(0, 1, 0), 0xffd080, 16);
    if (quiet > 0) return;
    quiet = 3;
    // whoever's blow it was (nobody's, if it was the snow); otherwise whoever is close enough to have pulled it down
    const who = blameT > 0 ? blame : now?.fighters.reduce((b, f) => { const d = Math.hypot(f.pos.x - p.x, f.pos.z - p.z); return d < b.d ? { d, id: f.id } : b; }, { d: 70, id: null }).id ?? null;
    C.bus?.emit('news', { type: 'gondola', who, position: new THREE.Vector3(p.x, p.y, p.z), value: l.label });
  };
  const danger = hazard(C);

  const night = C.night;
  return {
    xs: samples(-GROUND_EXTENT, GROUND_EXTENT, 16),
    zs: samples(-GROUND_EXTENT, FOOT, 6).concat(samples(FOOT + 10, GROUND_EXTENT, 40)),
    groundHeight: landHeight,
    isWater: null,
    apron: false,
    spawns: [new THREE.Vector3(-34, 0, 2), new THREE.Vector3(34, 0, 2), new THREE.Vector3(0, 0, -34), new THREE.Vector3(0, 0, 46)],
    play(dt, match) { now = match; danger.play(dt, match); },
    onDamage(center, radius, power) {
      let score = 0;
      for (const l of lifts) {
        l.shake(center, radius, power);
        for (const c of l.cars) if (c.hung && c.p.flying) score += l.label === 'gondola' ? 60 : 20;
      }
      if (lifts.some((l) => Math.abs(center.x - l.x) < radius + 10)) { blame = now?.damager?.id ?? null; blameT = 2.5; }
      return score;
    },
    dispose() { danger.dispose(); now = null; },
    weather(w) {
      if (night) {
        w.motes(w.pick(1500, 700, 260), { box: [230, 120, 230], fall: 4, drift: 3, size: 0.5, color: 0xdce8ff });
        w.mist(w.pick(26, 12, 0), { color: 0x4a6cA4, sun: 0x9cb8ec, opacity: 0.24, y: 6, h: 16, speed: 4 });
      } else {
        // diamond dust: too cold and too sunny for real snow
        w.motes(w.pick(1100, 520, 200), { box: [210, 100, 210], fall: 1.4, drift: 3, size: 0.34, color: 0xffffff, glow: 1 });
        w.birds(w.pick(9, 7, 4), { x: 40, y: 120, z: -260, spread: 110, color: 0x1c2430 });
      }
    },
    preview(t, position, target) {
      // round the village with the hill filling the frame, then over towards the lake and back
      const a = Math.sin(t * 0.075) * 0.95 - 0.08, d = 158 + 26 * Math.sin(t * 0.06 + 1);
      position.set(Math.sin(a) * d, 46 + 30 * (0.5 - 0.5 * Math.cos(t * 0.1)), -50 + Math.cos(a) * d);
      target.set(-Math.sin(a) * 26 + 6, 30, -92);
    },
    theme: night ? NIGHT() : DAY(),
  };
}

const DAY = () => ({
  night: false, uNight: 0, snow: 1,
  skyTop: 0x0a3f9c, skyMid: 0x2f7fd8, skyHor: 0x9fd0f6, skyLow: 0xb8d8f4,
  glintDir: new THREE.Vector3(-0.42, 0.72, 0.5), glint: 0xfff2d8,
  sky: { clouds: { cover: 0.3, lit: 0xffffff, dark: 0x7f9cc8, under: 0xa8c0e2 } },
  fog: [0xa4cdf0, 520, 2600],
  mist: { dir: new THREE.Vector3(-0.5, 0.4, 0.5), color: 0xcfe4fa, amount: 0.5, density: 0.0011, falloff: 0.02, start: 220, max: 0.5 },
  hemi: [0xa8ccff, 0x93a2c2, 0.78],
  sun: { color: 0xfff1d8, intensity: 2.75, dir: new THREE.Vector3(-0.5, 0.66, 0.5) },
  rim: { color: 0xa8d0ff, intensity: 0.8, dir: new THREE.Vector3(0.5, 0.4, -0.75) },
  fill: { color: 0xc8dcff, intensity: 0.4, dir: new THREE.Vector3(0.8, 0.24, 0.3) },
  points: [], groundLight: 0,
  look: { sunColor: 0xfff0d0, rays: 0.3, envIntensity: 0.32, grade: { lift: [0, 0, 0.004], gamma: [1, 1, 1.01], gain: [1.0, 1.0, 1.01], saturation: 1.12, contrast: 1.08, vignette: 0.18 } },
});

const NIGHT = () => ({
  night: true, uNight: 1, snow: 1,
  skyTop: 0x050a22, skyMid: 0x101c4c, skyHor: 0x2c3f7c, skyLow: 0x18244a,
  moonDir: new THREE.Vector3(-0.42, 0.4, -0.81), glintDir: new THREE.Vector3(-0.42, 0.4, -0.81), glint: 0xb8ccff,
  sky: { moonSize: 0.062, aurora: 0, glowA: 0x3c2814, glowB: 0x101c40, clouds: { cover: 0.26, lit: 0x9cb0e0, dark: 0x101a38, under: 0x2c3460 } },
  fog: [0x24376a, 380, 1900],
  mist: { dir: new THREE.Vector3(-0.42, 0.3, -0.81), color: 0x5674b4, amount: 0.6, density: 0.0018, falloff: 0.024, start: 140, max: 0.62 },
  hemi: [0x86a4ec, 0x5c6c9c, 0.46],
  sun: { color: 0xc4d6ff, intensity: 1.3, dir: new THREE.Vector3(0.55, 0.62, 0.45) },
  rim: { color: 0x88a8ff, intensity: 0.9, dir: new THREE.Vector3(-0.5, 0.4, -0.75) },
  fill: { color: 0xff9a4c, intensity: 0.65, dir: new THREE.Vector3(-0.8, 0.24, 0.3) },
  points: [[-52, 16, -8, 0xffa050, 0.9, 95], [56, 16, -14, 0xff9040, 0.8, 90], [-4, 26, 92, 0xbfdcff, 0.7, 95]],
  groundLight: 0.6,
  look: { sunColor: 0xb8ccff, rays: 0.25, envIntensity: 0.34, grade: { lift: [0, 0.001, 0.008], gamma: [1, 1, 1.01], gain: [1.02, 1, 1.02], saturation: 1.1, contrast: 1.08, vignette: 0.26 } },
});
