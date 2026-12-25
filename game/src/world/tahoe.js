// Lake Tahoe, home of Tahoe Tessie: clear blue water under the snowy Sierra, the casino strip on the
// Nevada line, Emerald Bay with its island tea house, Sand Harbor's boulders, the lodges and piers of
// Incline Village, a paddlewheeler that sails the bay, a gondola up the ski hill, and a snowstorm that
// blows in partway through a fight.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { Geo, makeCanvas, canvasTexture, smooth, clamp, lerp, rng } from './util.js';
import { waterMaterial, waterMesh, samples, GROUND_EXTENT } from './ground.js';
import { mountainRing } from './sky.js';
import { neonText, tagPart } from './decor.js';
import { patchParts, SIDES, piece, eachWall, crown, belt, ribs, shops, balconies, rooftop, edges, band, strut } from './parts.js';
import { massing, tier } from './structures.js';
import {
  STYLE, ANIM, faceCells, facePos, wallSign, marquee, photoBoard, rooftopSign,
  roofClutter, lamps, car, backdrop, searchlight, PHOTOS,
} from './kit.js';

/** Level spots where a slot machine can stand: [x, z, yaw], yaw 0 faces +z. */
export const SLOTS = [
  [54, -50, 0], [94, -50, 0], [112, -50, 0], [154, -50, 0],
  [74, 56, Math.PI], [126, 56, Math.PI],
  [-60, 58, Math.PI], [-52, -44, 0],
];

const LINE = 30; // the state line: California to the west (x < 30), Nevada to the east
const WATER = -1.1;
const BED = -6.5;
const ISLE = { x: -150, z: -190, r: 25, h: 9 };
const PEAK = { x: 395, z: -405, r: 340, h: 215 };
const VILLAGE = { x: -196, z: 196, r: 118, h: 11 };
const ARMS = [[-470, -330, -330, -318, 34], [-330, -318, -214, -292, 24], [-520, -150, -390, -196, 40]]; // the headlands of Emerald Bay
const GONDOLA = { x: 214, y: 13, z: -30, ex: 372, ez: -372 };

// ---------------------------------------------------------------------------- the lie of the land

/** The south shore: a long beach on the California side, further out behind the casinos. */
function shoreZ(x) {
  const west = -78 + 4 * Math.sin(x * 0.045) + 2.5 * Math.sin(x * 0.11 + 1);
  return lerp(west, -150 + 3 * Math.sin(x * 0.06), smooth(16, 62, x));
}

function capsule(x, z, [ax, az, bx, bz, r]) {
  const dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
  return r * (1 - 0.25 * t) - Math.hypot(x - ax - dx * t, z - az - dz * t);
}

/** Metres inland (positive) or out in the lake (negative). */
function landDist(x, z) {
  let d = z - shoreZ(x);
  d = Math.max(d, x - (238 + 14 * Math.sin(z * 0.013) + Math.max(0, -z - 300) * 0.12));
  d = Math.max(d, -462 + 26 * Math.sin(z * 0.011) - x, -690 - z);
  for (const a of ARMS) d = Math.max(d, capsule(x, z, a));
  return Math.max(d, ISLE.r - Math.hypot(x - ISLE.x, (z - ISLE.z) * 1.1) + 2.2 * Math.sin(x * 0.4) * Math.sin(z * 0.33));
}

function peakRise(x, z) {
  const d = Math.hypot(x - PEAK.x, z - PEAK.z) / PEAK.r;
  return d < 1 ? PEAK.h * (1 - d) ** 1.25 : 0;
}

function land(x, z) {
  const d = landDist(x, z);
  if (d < 4) return Math.max(BED, -0.125 * (4 - d));
  const isle = Math.hypot(x - ISLE.x, z - ISLE.z);
  if (isle < ISLE.r + 6) return ISLE.h * (1 - smooth(7, 21, isle));
  let h = VILLAGE.h * (1 - smooth(VILLAGE.r * 0.3, VILLAGE.r, Math.hypot(x - VILLAGE.x, z - VILLAGE.z)));
  const out = Math.max(Math.abs(x), z, z < -240 ? 300 + d : 0);
  if (out > 262) {
    const rise = smooth(262, 640, out) * smooth(0, 90, d);
    h += rise * (62 + 24 * Math.sin(x * 0.013 + 1) * Math.cos(z * 0.012) + 10 * Math.sin((x - z) * 0.03));
    if (z < -240) h += Math.min(d, 26) * 0.45; // wooded headlands
  }
  return h + peakRise(x, z) * smooth(6, 80, d);
}

const lowest = (x, z, w, d) => Math.min(land(x - w / 2, z - d / 2), land(x + w / 2, z - d / 2), land(x - w / 2, z + d / 2), land(x + w / 2, z + d / 2), land(x, z));

// ---------------------------------------------------------------------------- ground painting

const ROADS = [['x', 0, 28], ['x', 126, 18], ['z', -84, 16, 14], ['z', 160, 18, 14]];

function dim(hex, k) {
  const v = parseInt(hex.slice(1), 16);
  return `#${[v >> 16, (v >> 8) & 255, v & 255].map((c) => Math.round(c * k).toString(16).padStart(2, '0')).join('')}`;
}

function paint(P, night) {
  const E = GROUND_EXTENT, r = P.rand;
  const c = night ? (hex) => dim(hex, 0.5) : (hex) => hex;
  const asphalt = night ? '#15141a' : '#413a40', white = night ? '#b8b6c4' : '#eeeae0', yellow = night ? '#c99a22' : '#eeb02c';
  // forest floor: dry pine needles over grass
  P.rect(-E, -E, E, E, c('#66783c'));
  P.speckle(-E, -90, E, E, 15000, ['#74883f', '#566a34', '#8a8350', '#7d7446'].map(c), 1.8);
  for (let i = 0; i < 420; i++) P.circle(-E + r() * E * 2, -70 + r() * (E + 70), 3 + r() * 9, c(['#80794a', '#5d7038', '#8f8455', '#6f8240'][(r() * 4) | 0]));

  // the lake bed and the beaches, from a small picture stretched smoothly over the ground
  const N = 320, [cv, g] = makeCanvas(N, N), im = g.createImageData(N, N), hash = rng(9);
  const ramp = [[13, 0xe8d8a6], [3, 0xf0e2b4], [-6, 0xd9d3a8], [-16, 0xa8d8c4], [-32, 0x5cb8b4], [-60, 0x2a7f94], [-120, 0x174f74]].map(([d, col]) => [d, [col >> 16, (col >> 8) & 255, col & 255]]);
  const k = night ? 0.5 : 1;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = ((i + 0.5) / N) * 2 * E - E, z = ((j + 0.5) / N) * 2 * E - E, d = landDist(x, z) + (hash() - 0.5) * 2.4;
    const isle = Math.hypot(x - ISLE.x, z - ISLE.z) < 34;
    const beach = isle ? 0 : x > 62 ? 9 : -74 < x && x < 12 ? 6 : 13;
    if (d > beach + 2) continue;
    let a = 0;
    while (a < ramp.length - 2 && d < ramp[a + 1][0]) a++;
    const t = clamp((ramp[a][0] - d) / (ramp[a][0] - ramp[a + 1][0]), 0, 1), o = (j * N + i) * 4, w = 0.94 + hash() * 0.12;
    for (let q = 0; q < 3; q++) im.data[o + q] = lerp(ramp[a][1][q], ramp[a + 1][1][q], t) * w * k;
    im.data[o + 3] = 255 * clamp((beach + 2 - d) / 3, 0, 1);
  }
  g.putImageData(im, 0, 0);
  P.g.imageSmoothingEnabled = true;
  P.g.imageSmoothingQuality = 'high';
  P.g.drawImage(cv, 0, 0, P.size, P.size);
  P.s.fillStyle = '#0f0'; // sand and lake bed are soft ground
  P.s.globalAlpha = 0.75;
  P.s.fillRect(0, 0, P.lightSize, ((-64 + E) * P.lightSize) / (2 * E));
  P.s.globalAlpha = 1;
  // stones and the net of light on the shallow bed
  for (let i = 0; i < 1500; i++) {
    const x = -E + r() * E * 2, z = -E + r() * 260, d = landDist(x, z);
    if (d > 2 || d < -46) continue;
    P.g.fillStyle = c(['#8f9488', '#b9b6a2', '#6f8a86', '#a39c88'][(r() * 4) | 0]);
    P.g.beginPath();
    P.g.ellipse(P.X(x), P.Z(z), (0.5 + r() * 1.7) * P.k, (0.4 + r() * 1.2) * P.k, r() * 3, 0, 7);
    P.g.fill();
  }
  P.g.strokeStyle = night ? 'rgba(150,190,220,0.10)' : 'rgba(255,255,236,0.32)';
  P.g.lineWidth = 0.35 * P.k;
  for (let i = 0; i < 1500; i++) {
    const x = -E + r() * E * 2, z = -E + r() * 260, d = landDist(x, z);
    if (d > -5 || d < -38) continue;
    P.g.beginPath();
    P.g.arc(P.X(x), P.Z(z), (1 + r() * 2.4) * P.k, r() * 6, r() * 6 + 2.4);
    P.g.stroke();
  }
  // island rock
  P.circle(ISLE.x, ISLE.z, 17, c('#8d8a7e'));
  P.speckle(ISLE.x - 15, ISLE.z - 15, ISLE.x + 15, ISLE.z + 15, 300, ['#a5a294', '#77756a', '#6d7a48'].map(c), 1.8);

  // roads
  const opts = { asphalt, sidewalk: c('#b7afa2'), joint: c('#948d82'), yellow, white };
  P.street('z', -84, 14, E, 16, { ...opts, walk: 3 });
  P.street('z', 160, 14, E, 18, { ...opts, walk: 3.5 });
  P.street('x', 126, -E, E, 18, { ...opts, walk: 3 });
  P.street('x', 0, -E, E, 28, { ...opts, walk: 6 });
  for (const [x, w] of [[-84, 16], [160, 18]]) {
    P.rect(x - w / 2, 12, x + w / 2, 22, asphalt);
    P.rect(x - w / 2, 117, x + w / 2, 135, night ? '#16151b' : '#423b41');
    P.crosswalk('z', x, 24, w, 5, white);
    P.crosswalk('x', 0, x - w / 2 - 5, 28, 5, white);
    P.crosswalk('x', 0, x + w / 2 + 5, 28, 5, white);
    for (const z of [113, 139]) P.crosswalk('z', x, z, w, 5, white);
  }

  // Stateline plaza: granite paving in front of the casinos, lawns and paths on the California side
  P.rect(LINE + 2, -62, 178, -20, c('#c3b8a8'));
  P.tiles(LINE + 2, -62, 178, -20, 6, c('#9d9386'), 0.3);
  P.rect(LINE + 2, 20, 150, 66, c('#bdb2a2'));
  P.tiles(LINE + 2, 20, 150, 66, 6, c('#988e82'), 0.3);
  P.rect(54, -112, 236, -98, c('#a99f94'));
  P.rect(178, -100, 236, -20, c('#b0a598'));
  P.rect(-62, 20, LINE - 2, 66, c('#a39a86'));
  P.rect(-60, 22, LINE - 4, 64, c('#6f9040'));
  P.speckle(-60, 22, LINE - 4, 64, 900, ['#7da048', '#638438'].map(c), 1.3);
  P.line(-60, 22, 26, 64, 4, c('#c9bfa6'));
  P.line(-60, 64, 26, 22, 4, c('#c9bfa6'));
  P.circle(-17, 43, 11, c('#c9bfa6'));
  P.circle(-17, 43, 7.5, c('#8a6a4c'));
  P.circle(-17, 43, 4.6, c('#4a4038'));
  P.rect(-70, -62, LINE - 2, -20, c('#769844'));
  P.speckle(-70, -62, LINE - 2, -20, 1200, ['#84a84e', '#678a3a', '#8fae58'].map(c), 1.3);
  P.line(-70, -58, 28, -60, 5, c('#cdbf9c')); // lakeside path
  P.line(0, -20, 0, -60, 5, c('#cdbf9c'));
  P.line(-44, -20, -44, -62, 6, c('#cdbf9c'));
  P.circle(12, -48, 14, c('#cdbf9c'));
  // casino drives and flower beds
  for (const x of [74, 132]) {
    P.circle(x, -36, 13, asphalt);
    P.circle(x, -36, 8.5, c('#c3b8a8'));
    P.circle(x, -36, 7, c('#5d8a3a'));
    P.speckle(x - 5, -41, x + 5, -31, 90, ['#e85a7a', '#ffd24a', '#f4f0ff'].map(c), 1.1);
  }
  // car parks
  const bays = (x0, z0, x1, z1) => {
    P.rect(x0, z0, x1, z1, asphalt);
    for (let x = x0 + 1; x < x1; x += 4.6) { P.line(x, z0 + 1, x, z0 + 10, 0.3, white); P.line(x, z1 - 10, x, z1 - 1, 0.3, white); }
  };
  bays(-62, 98, -14, 116);
  bays(34, 104, 150, 116);
  bays(176, 40, 236, 74);

  // THE state line: a broad striped band right across the road, with a name on either side
  P.rect(LINE - 1.6, -62, LINE + 1.6, 66, night ? '#d8d4c8' : '#f6f2e6');
  for (let z = -62, i = 0; z < 66; z += 4, i++) P.rect(LINE - 1.1, z, LINE + 1.1, z + 2.4, i % 2 ? '#e8b32a' : '#1f5fb8');
  const word = (text, x, z, s, align) => {
    P.g.save();
    P.g.translate(P.X(x), P.Z(z));
    P.g.scale(1, 1.5);
    P.g.font = `${s * P.k}px Impact, "Arial Black", sans-serif`;
    P.g.textAlign = align;
    P.g.textBaseline = 'middle';
    P.g.fillStyle = white;
    P.g.fillText(text, 0, 0);
    P.g.restore();
  };
  word('CALIFORNIA', LINE - 4, 7, 6.2, 'right');
  word('NEVADA', LINE + 4, 7, 6.2, 'left');
  P.g.strokeStyle = white;
  P.g.lineWidth = 0.5 * P.k;

  // the motel's pool
  P.rect(-54, 72, -20, 78, c('#cfc4b2'));
  P.rect(-51, 73, -28, 77, night ? '#1a8a9a' : '#3fd0e0');

  // mini golf: felt greens with brick edges
  P.rect(-200, 34, -98, 96, c('#4f7a34'));
  const greens = [[-192, 42, -160, 50], [-168, 42, -160, 66], [-150, 40, -142, 74], [-150, 66, -120, 74], [-194, 60, -178, 90], [-168, 80, -128, 90], [-128, 42, -106, 54], [-114, 62, -104, 90]];
  for (const [a, b, d, e] of greens) P.rect(a - 1, b - 1, d + 1, e + 1, c('#c8553a'));
  for (const [a, b, d, e] of greens) P.rect(a, b, d, e, c('#3fbf5a'));
  for (const [a, b, d, e] of greens) P.circle((a + d) / 2 + (d - a > e - b ? (d - a) * 0.4 : 0), (b + e) / 2 + (d - a > e - b ? 0 : (e - b) * 0.42), 0.9, '#101010');
  P.circle(-184, 70, 6, night ? '#1a6a8a' : '#3fb8e0');

  // Incline Village: gravel drives winding between the cabins
  const drive = (pts) => pts.slice(1).forEach(([x, z], i) => P.line(pts[i][0], pts[i][1], x, z, 6, c('#a89a7e')));
  drive([[-84, 160], [-120, 168], [-160, 160], [-200, 172], [-236, 168]]);
  drive([[-84, 212], [-130, 218], [-180, 212], [-226, 222]]);
  drive([[-160, 160], [-164, 186], [-180, 212]]);
  drive([[-198, 14], [-200, -20], [-226, -26]]);
  drive([[-200, -20], [-180, -26]]);
  // a trodden path along the beach and out to the chapel
  P.line(-160, -52, -100, -50, 4, c('#cdbf9c'));
  P.line(-88, -20, -88, -34, 5, c('#d8d0c0'));
}

// ---------------------------------------------------------------------------- helpers

function tower(C, name, o, so = {}) {
  const s = C.sys.create(name, { x: o.x, z: o.z, glass: o.style === STYLE.GLASS, base: so.base ?? 0, ...so });
  return { s, g: s.grid(o) };
}

const css = (hex) => `#${hex.toString(16).padStart(6, '0')}`;

/** Boards are lit from behind by the sign material: knock pale paint down so the lettering stays crisp. */
const matt = (paintIt, k) => (g, w, h) => {
  paintIt(g, w, h);
  g.globalCompositeOperation = 'multiply';
  g.fillStyle = `rgb(${k},${k},${Math.min(255, k + 6)})`;
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'source-over';
};

/** A block or two of post with a painted board on it. yaw 0 faces +z. draw(ctx, W, H) paints the front (and the back unless `back`). */
function sign(C, name, { x, z, yaw = 0, w, h, y = 6, posts = 1, gap = w * 0.72, post = 0.9, postColor = 0x6a4a30, px = 256, draw, back, edge = 0x3a2a20, glow = false, solid = false, anim, dim = 172 }) {
  const base = land(x, z), cx = Math.cos(yaw), sx = Math.sin(yaw);
  const s = C.sys.create(name, { x, z, base, climbable: false, solid });
  const tops = [], levels = Math.max(1, Math.round((y + h) / 4)), LH = (y + h) / levels, colour = new THREE.Color(postColor);
  for (const o of posts === 2 ? [-gap / 2, gap / 2] : [0]) {
    let prev = null;
    for (let j = 0; j < levels; j++) {
      const c = s.cell(x + cx * o, base + (j + 0.5) * LH, z - sx * o, post, LH, post, { level: j, color: colour, style: STYLE.STONE, col: `p${o}`, hp: 14, yaw });
      if (prev) c.down.push(prev.i);
      prev = c;
    }
    tops.push(prev);
  }
  const at = (d) => ({ x: x + sx * d, y: base + y + h / 2, z: z + cx * d });
  const mid = post / 2 + 0.3;
  C.sys.trim('box', { ...at(mid), yaw, sx: w + 0.5, sy: h + 0.5, sz: 0.5, color: edge, cell: tops[0] });
  const H = Math.round((px * h) / w), rect = C.atlas.rect(px, H, matt(draw, dim)), other = back ? C.atlas.rect(px, H, matt(back, dim)) : rect;
  wallSign(C, s, tops, rect, { ...at(mid + 0.32), w, h, yaw, color: 0xffd070, anim });
  C.atlas.add(other, { ...at(mid - 0.32), w, h, yaw: yaw + Math.PI, part: s.partId });
  if (glow) C.painter.glow(x + sx * 5, z + cx * 5, 10, 0xffd090, 0.4);
  return { s, tops, base };
}

function board(g, W, H, bg, border, lw = 8) {
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  g.strokeStyle = border;
  g.lineWidth = lw;
  g.strokeRect(lw * 0.9, lw * 0.9, W - lw * 1.8, H - lw * 1.8);
}

function text(g, str, x, y, size, color, { max = 1e4, font = 'Impact, "Arial Black", sans-serif', align = 'center', weight = '' } = {}) {
  g.font = `${weight} ${size}px ${font}`;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.fillStyle = color;
  g.fillText(str, x, y, max);
}

/** Tessie in outline: a long neck and three humps, drawn in a 100 x 60 box at (x, y). */
function serpent(g, x, y, k, color) {
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  g.strokeStyle = g.fillStyle = color;
  g.lineCap = 'round';
  g.lineWidth = 9;
  g.beginPath();
  g.moveTo(24, 58);
  g.bezierCurveTo(24, 40, 34, 30, 26, 14);
  g.stroke();
  g.beginPath();
  g.ellipse(17, 12, 14, 7, -0.12, 0, 7);
  g.fill();
  for (const [a, r] of [[45, 13], [69, 11], [89, 7]]) {
    g.beginPath();
    g.arc(a, 58, r, Math.PI, 0);
    g.stroke();
  }
  g.fillRect(4, 56, 94, 5);
  g.restore();
}

/** Rounded granite: a lumpy, smooth-shaded ball. */
function rockGeometry(seed, detail = 2, flat = 0.82) {
  let geo = new THREE.IcosahedronGeometry(1, detail);
  geo.deleteAttribute('uv');
  geo.deleteAttribute('normal');
  geo = mergeVertices(geo, 1e-3);
  const p = geo.attributes.position, r = rng(seed), a = Array.from({ length: 4 }, () => [r() * 6 - 3, r() * 6 - 3, r() * 6 - 3, r() * 6]);
  for (let i = 0; i < p.count; i++) {
    let s = 1;
    for (const [u, v, w, o] of a) s += 0.075 * Math.sin(p.getX(i) * u + p.getY(i) * v + p.getZ(i) * w + o);
    s -= 0.05 * Math.abs(Math.sin(p.getX(i) * 4.1 + a[0][3]) * Math.sin(p.getY(i) * 4.7 + a[1][3]) * Math.sin(p.getZ(i) * 4.4 + a[2][3])) ** 0.5; // hollows and shoulders
    p.setXYZ(i, p.getX(i) * s, p.getY(i) * s * flat, p.getZ(i) * s);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Granite is never one grey: lighter crowns, a dark tide band, warm lichen and long cracks. */
function weatherRock(geo, seed, half) {
  const p = geo.attributes.position, c = geo.attributes.color, r = rng(seed), o = Array.from({ length: 8 }, () => r() * 6.28);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / half, y = p.getY(i) / half, z = p.getZ(i) / half;
    const grain = Math.sin(x * 9 + o[0]) * Math.sin(y * 11 + o[1]) * Math.sin(z * 10 + o[2]), wide = Math.sin(x * 2.6 + o[3]) * Math.sin(z * 3.1 + o[4] + y);
    const crack = Math.exp(-(((x * 0.8 + z * 0.5 + 0.12 * Math.sin(y * 5 + o[5]) - 0.12) * 9) ** 2)) + 0.7 * Math.exp(-(((y - 0.25 * x + 0.1 * Math.sin(z * 6 + o[6]) - 0.1) * 10) ** 2));
    let k = 0.84 + 0.13 * y + 0.13 * grain + 0.09 * wide - 0.34 * Math.min(1, crack);
    k *= lerp(0.62, 1, smooth(-0.55, -0.15, y + 0.06 * grain)); // the wet line
    const warm = clamp(wide * 0.5 + grain * 0.6, 0, 0.4);
    c.setXYZ(i, c.getX(i) * k * (1 + warm * 0.16), c.getY(i) * k, c.getZ(i) * k * (1 - warm * 0.34));
  }
  return geo;
}

function glowMesh(C, geo, { emissive = 1, shadow = false } = {}) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.05 });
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
  mesh.castShadow = mesh.receiveShadow = shadow && !C.low;
  C.group.add(mesh);
  C.disposables.push(geo, mat);
  return mesh;
}

/** A sculpted piece that rides on some blocks and falls with them. */
function sculpture(C, s, cells, geo, { x = 0, y = 0, z = 0, yaw = 0, need = 0.6, halfH = 3, color = 0x49d6c4 } = {}) {
  return C.riders.add(s, cells, need, (part) => {
    const mesh = new THREE.Mesh(tagPart(geo, part), patchParts(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.05 }), C.U, { glow: true }));
    mesh.position.set(x, y, z);
    mesh.rotation.y = yaw;
    mesh.castShadow = !C.low;
    mesh.receiveShadow = true;
    return mesh;
  }, { halfH, color });
}

// ---------------------------------------------------------------------------- throwable things of the lake

const PAINT = { glow: 0xff0000, k: -0.36 }, LEAF = { glow: 0x00ff00, k: -1 };

function skirt(g, r, h, y, color, seed) {
  const rand = rng(seed), seg = 14, geo = new THREE.ConeGeometry(r, h, seg, 1, true), p = geo.attributes.position;
  const jag = Array.from({ length: seg + 1 }, (_, i) => (i % 2 ? 0.7 : 1.08) + rand() * 0.16);
  jag[seg] = jag[0];
  for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) p.setXYZ(i, p.getX(i) * jag[i % (seg + 1)], p.getY(i) - (jag[i % (seg + 1)] - 0.7) * h * 0.3, p.getZ(i) * jag[i % (seg + 1)]);
  geo.computeVertexNormals();
  g.add(geo, color, { y, ...LEAF });
}

/** Models for the prop kinds only this level uses (see PROP_KINDS). */
function lakeProps(C) {
  const set = (kind, geo) => C.props.geometries.set(kind, geo), hi = !C.low;
  { // a tall Jeffrey pine: bare orange trunk, high crown
    const g = new Geo(true), n = hi ? 9 : 5;
    g.cyl(0.34, 0.85, 20, hi ? 9 : 6, 0x8a5434, { y: -2 });
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), c = new THREE.Color(0x1d4a2a).lerp(new THREE.Color(0x4c8444), t);
      skirt(g, 4.5 * (1 - 0.78 * t) * (0.9 + (i % 2) * 0.18), (hi ? 3.6 : 5) - 1.2 * t, -4 + 14 * t, c, 60 + i);
    }
    set('tallpine', g.build());
  }
  for (const [kind, seed, r] of [['boulder', 3, 3.1], ['bigboulder', 8, 5.2]]) {
    const g = new Geo(true), warm = { glow: 0xff0000, k: -0.9 };
    g.add(rockGeometry(seed, hi ? 4 : 1, 0.8), 0xffffff, { sx: r * 1.12, sy: r, sz: r * 0.96, ...warm });
    if (hi) g.add(rockGeometry(seed + 1, 2, 0.8), 0xe8e4dc, { x: r * 0.62, y: -r * 0.5, z: r * 0.5, sx: r * 0.5, sy: r * 0.45, sz: r * 0.5, ...warm });
    set(kind, weatherRock(g.build(), seed, r));
  }
  { // a day sailer: hull, cabin, mast, furled main and a jib
    const g = new Geo(true), hull = new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
    g.add(hull, 0xffffff, { y: -4.6, sx: 1.9, sy: 2, sz: 5.6, ...PAINT });
    g.add(new THREE.CylinderGeometry(1, 1, 0.24, 16), 0xb98a58, { y: -4.55, sx: 1.82, sz: 5.5 });
    g.add(new THREE.SphereGeometry(1, 14, 3, 0, Math.PI * 2, Math.PI / 2, 0.24), 0x1f5fb8, { y: -4.62, sx: 1.94, sy: 2, sz: 5.66 });
    g.box(1.9, 0.9, 3, 0xf4f0e6, { y: -4, z: 0.7 });
    g.box(1.94, 0.3, 2.4, 0x182430, { y: -3.95, z: 0.7 });
    g.cyl(0.11, 0.14, 11.4, 6, 0xe4e0d6, { y: 1.1, z: 1.1 });
    g.beam(0, -3, 1.1, 0, -2.8, -4, 0.2, 0xe4e0d6);
    const sail = (pts, col) => {
      const geo = new THREE.BufferGeometry(), f = [...pts[0], ...pts[1], ...pts[2]], b = [...pts[2], ...pts[1], ...pts[0]];
      geo.setAttribute('position', new THREE.Float32BufferAttribute([...f, ...b], 3));
      geo.computeVertexNormals();
      g.add(geo, col, LEAF);
    };
    sail([[0, 6.4, 1.0], [0, -2.5, 0.9], [0.7, -2.4, -3.9]], 0xffffff);
    sail([[0, 5, 1.3], [0, -3.4, 5.4], [0.7, -2.8, 1.6]], 0xff6a4a);
    set('sailboat', g.build());
  }
  { // a channel buoy with a blinking eye
    const g = new Geo(true);
    g.cyl(1.25, 1.05, 1.5, 12, 0xffffff, { y: -1.7 });
    g.cyl(1.27, 1.16, 0.5, 12, 0xf4f4f4, { y: -1.5 });
    g.cone(0.95, 3, 10, 0xffffff, { y: 0.5 });
    g.cyl(0.5, 0.66, 0.6, 10, 0xf4f4f4, { y: 0.4 });
    g.sphere(0.42, 8, 6, 0xffe8c0, { y: 2.2, glow: 0xffb040, k: 2.2 });
    set('buoy', g.build());
  }
}

// ---------------------------------------------------------------------------- the casino strip

/** A tall neon blade sign up one corner of a tower. */
function blade(C, s, g, { x, z, y0, y1, w = 7, color, letters, glowKey, cells }) {
  const h = y1 - y0, H = 900, W = Math.round((H * w) / h);
  // Painted, not neon: soft glowing strokes this narrow burn out to a white bar.
  const rect = C.atlas.rect(W, H, (ctx) => {
    ctx.fillStyle = '#5a1420';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = color;
    ctx.lineWidth = 8;
    ctx.strokeRect(9, 9, W - 18, H - 18);
    const n = letters.length, step = (H - 50) / n;
    ctx.font = `${Math.round(Math.min(step * 0.9, W * 1.05))}px Impact, "Arial Black", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd77a';
    [...letters].forEach((c, i) => ctx.fillText(c, W / 2, 28 + (i + 0.5) * step, W * 0.74));
  });
  C.sys.trim('box', { x, y: (y0 + y1) / 2, z: z - 0.9, sx: w + 0.6, sy: h + 0.6, sz: 1.6, color: 0x1a1428, cell: cells[0] });
  wallSign(C, s, cells, rect, { x, y: (y0 + y1) / 2, z, w, h, color: 0x9a8468, glowKey, anim: [ANIM.FLICKER, x * 0.02, 0] });
}

function porte(C, g, color, neon) {
  // a drive-up canopy on columns
  const f = facePos(g, '+z'), c = g.at(g.nx >> 1, 0, g.nz - 1), z = f.z + 7;
  C.sys.trim('box', { x: g.x, y: 6.4, z, sx: 22, sy: 1.4, sz: 13, color, cell: c });
  C.sys.trim('neon', { x: g.x, y: 6.4, z: z + 6.6, sx: 22.2, sy: 0.5, sz: 0.3, color: neon, boost: 1.5, cell: c });
  C.sys.trim('box', { x: g.x, y: 5.6, z, sx: 20, sy: 0.2, sz: 11, color: 0xffe6b8, cell: c });
  for (const o of [-9.6, 9.6]) for (const q of [-0.5, 5.4]) C.sys.trim('cyl', { x: g.x + o, y: 2.9, z: z + q, sx: 1.1, sy: 5.8, sz: 1.1, color: 0xf0e8dc, cell: c });
  C.painter.glow(g.x, z + 3, 17, 0xffd090, 0.6, 1.3, 0.8);
}

function buildCasinos(C) {
  const front = -62;
  { // THE GOLDEN PADDLE stands with its west wall almost on the state line
    const { s, g } = tower(C, 'golden-paddle', {
      x: 74, z: front - 18, w: 44, d: 36, nx: 7, nz: 6, levels: 20, style: STYLE.CASINO, color: 0xe9d6b4, hp: 19,
      setback: massing(7, 6, [[4, { z: [0, 2] }], [16, { x: [2, 0], z: [0, 2] }]]),
      colorFn: (i, j) => (j < 4 ? 0x8a4a34 : i === 3 ? 0xd8a848 : 0xe9d6b4),
    }, { levelFrac: 0.38 });
    const body = tier(g, { z: [0, 2] });
    crown(C, g, 0xf6ead0, { size: 1.2 });
    belt(C, g, [0, 1, 2, 3], 0xf0c868, { h: 0.6, out: 0.7 });
    ribs(C, g, 0xfff4dc, { from: 4, w: 0.9, out: 0.9, every: 1 });
    balconies(C, body, ['+z', '-x'], 0xf6ead0, { from: 6, to: 15, style: 2, pattern: (i, j) => (i + j) % 2 === 0 });
    marquee(C, s, g, '+z', { text: 'THE GOLDEN PADDLE', color: '#ffc02a', sub: 'SLOTS  -  BUFFET  -  NO DIVING OFF THE ROOF', height: 7.5, glowKey: 'paddle' });
    porte(C, g, 0x7a3a28, 0xffc02a);
    edges(C, g, 0xffb830, { from: 4, boost: 1.4, chase: true });
    band(C, g, 15, 0x34e0ff);
    band(C, g, 19, 0xffc02a);
    blade(C, s, g, { x: 57.6, z: front - 11.2, y0: 24, y1: 68, color: '#ffc02a', letters: 'PADDLE', glowKey: 'paddle', cells: faceCells(body, '+z', 6, 13).slice(0, 14) });
    rooftopSign(C, s, tier(g, { x: [2, 0], z: [0, 2] }), '+z', { text: 'GOLDEN PADDLE', color: '#ffd24a', w: 30, h: 8, inset: 2 });
    photoBoard(C, s, faceCells(body, '-x', 8, 11), PHOTOS.danzig, { x: 51.2, y: 44, z: front - 24, w: 17, h: 17, yaw: -Math.PI / 2, caption: 'DANZIG: LIVE' });
    photoBoard(C, s, faceCells(body, '+z', 8, 11).slice(8), PHOTOS.pumpkin, { x: 82, y: 44, z: front - 11.2, w: 15, h: 15, border: '#34e0ff', caption: 'PUMPKIN UNPLUGGED' });
    roofClutter(C, tier(g, { levels: 16, open: true }), ['ac', 'ac', 'dish']);
    rooftop(C, tier(g, { x: [2, 0], z: [0, 2] }), ['plant', ['mast', 14]], { color: 0xe9d6b4, seed: 5 });
    if (C.night) searchlight(C, s, 90, 91, front - 26, 0xffe0a0, 0.4);
  }
  { // LUCKY LITTERBOX: violet glass and a very large cat
    const { s, g } = tower(C, 'lucky-litterbox', {
      x: 132, z: front - 18, w: 44, d: 36, nx: 7, nz: 6, levels: 16, style: STYLE.CASINO, color: 0x7a5cb8, hp: 19,
      setback: massing(7, 6, [[3, { z: [0, 2] }], [13, { x: [0, 2], z: [0, 2] }]]),
      colorFn: (i, j) => (j < 3 ? 0x3a2a6a : i % 6 === 0 ? 0xe8b8f0 : 0x8468c0),
    }, { levelFrac: 0.38 });
    const body = tier(g, { z: [0, 2] });
    crown(C, g, 0xe8d0ff, { size: 1.1 });
    ribs(C, g, 0xc8a8f0, { from: 3, w: 0.8, out: 0.8 });
    belt(C, g, [0, 1, 2, 6, 10], 0xe8d0ff, { h: 0.6, out: 0.7 });
    marquee(C, s, g, '+z', { text: 'LUCKY LITTERBOX', color: '#ff5ac8', sub: 'WHERE EVERYBODY DIGS IN', height: 7.5, glowKey: 'litter' });
    porte(C, g, 0x3a2a6a, 0xff5ac8);
    edges(C, g, 0xff5ac8, { from: 3, boost: 1.4 });
    band(C, g, 12, 0xffd24a);
    band(C, g, 15, 0xff5ac8);
    photoBoard(C, s, faceCells(body, '+z', 7, 11), PHOTOS.kitty, { x: 128, y: 41, z: front - 11.2, w: 21, h: 21, border: '#ff5ac8', caption: 'THE KITTY POT: HUGE' });
    rooftopSign(C, s, tier(g, { x: [0, 2], z: [0, 2] }), '+z', { text: 'LITTERBOX', color: '#ff5ac8', w: 26, h: 8, inset: 2 });
    // cat ears on the roof line
    const ears = tier(g, { x: [0, 2], z: [0, 2] }), top = g.base + g.height;
    for (const [i, o] of [[0, -9], [4, 9]]) {
      C.sys.trim('pyramid', { x: ears.x + o, y: top + 5, z: ears.z - 4, sx: 9, sy: 10, sz: 6, color: 0x5a3f98, cell: g.at(i, 15, 1) });
      C.sys.trim('pyramid', { x: ears.x + o, y: top + 4, z: ears.z - 2.2, sx: 5.4, sy: 6.6, sz: 4, color: 0xff9ad8, cell: g.at(i, 15, 1) });
    }
    roofClutter(C, tier(g, { levels: 13, open: true }), ['ac', 'dish']);
    rooftop(C, tier(g, { levels: 3, open: true }), ['plant', 'plant'], { seed: 6 });
  }
  { // THE SILVER SCALE: a round tower in Tessie's colours
    const X = 194, Z = front - 26, R = 17, levels = 14, LH = 4.5;
    const s = C.sys.create('silver-scale', { x: X, z: Z, glass: true, collapseFrac: 0.45, levelFrac: 0.4, climbable: false });
    const ring = s.ring({
      x: X, z: Z, radius: R, segments: 16, levels, levelH: LH, depth: 4.6, style: STYLE.GLASS, color: 0x3fa8a8, coreColor: 0x2a4a50, hp: 19,
      colorFn: (a, j) => ((a + j) % 2 ? 0x2f9c98 : 0x57c4bc),
    });
    for (let a = 0; a < 16; a++) {
      const b = ((a + 0.5) / 16) * Math.PI * 2;
      for (let j = 0; j < levels; j++) {
        if (!C.low) C.sys.trim('box', { x: X + Math.sin(b) * (R + 0.2), y: (j + 0.5) * LH, z: Z + Math.cos(b) * (R + 0.2), yaw: b, sx: 0.5, sy: LH, sz: 0.9, color: 0xdaf6f0, cell: ring.seg[j][a] });
        if (j === 2 || j === 7 || j === 12) {
          const q = (a / 16) * Math.PI * 2;
          C.sys.trim('neon', { x: X + Math.sin(q) * (R + 0.5), y: (j + 1) * LH, z: Z + Math.cos(q) * (R + 0.5), yaw: q, sx: (2 * Math.PI * R) / 16, sy: 0.6, sz: 0.4, color: j === 7 ? 0xffd24a : 0x2ff0d8, boost: 1.4, cell: ring.seg[j][a] });
        }
      }
    }
    const top = ring.core[levels - 1], H = levels * LH;
    C.sys.trim('cyl', { x: X, y: H + 0.7, z: Z, sx: 35, sy: 1.4, sz: 35, color: 0xdaf6f0, cell: top });
    C.sys.trim('cyl', { x: X, y: H + 4, z: Z, sx: 20, sy: 6, sz: 20, color: 0x2f9c98, cell: top });
    C.sys.trim('neon', { x: X, y: H + 4.4, z: Z, sx: 20.4, sy: 1.6, sz: 20.4, color: 0xffe0a0, boost: 1.1, cell: top });
    C.sys.trim('cone', { x: X, y: H + 11, z: Z, sx: 24, sy: 8, sz: 24, color: 0xdaf6f0, cell: top });
    const rect = C.atlas.rect(512, 128, (ctx, W, HH) => { board(ctx, W, HH, '#06262a', '#2ff0d8'); neonText(ctx, 'THE SILVER SCALE', W / 2, HH * 0.4, { size: 62, color: '#2ff0d8', maxWidth: W - 40 }); neonText(ctx, 'FISH WITH EVERYTHING', W / 2, HH * 0.78, { size: 26, color: '#ffd24a', blur: 8 }); });
    const cells = [ring.seg[1][0], ring.seg[1][1], ring.seg[1][15], ring.seg[0][0]];
    C.sys.trim('box', { x: X, y: 9.5, z: Z + R + 0.8, sx: 27, sy: 7.4, sz: 2, color: 0x12383c, cell: ring.seg[1][0] });
    wallSign(C, s, cells, rect, { x: X, y: 9.5, z: Z + R + 1.95, w: 26, h: 6.6, color: 0x2ff0d8, anim: [ANIM.FLICKER, 0.3, 0] });
    C.painter.glow(X, Z + R + 10, 24, 0x2ff0d8, 0.5);
  }
  { // LODE & BEHOLD: a gold-rush casino across the road, with a mine headframe on the roof
    const { s, g } = tower(C, 'lode-and-behold', {
      x: 98, z: 86, w: 50, d: 32, nx: 8, nz: 5, levels: 8, style: STYLE.STUCCO, color: 0xb87848, hp: 19, setback: massing(8, 5, [[4, { x: [2, 2] }]]),
      colorFn: (i, j) => (j === 0 ? 0x6a4630 : j < 4 ? 0xa86c44 : 0xc88c58),
    });
    crown(C, g, 0x5a3a26, { size: 1.3 });
    belt(C, g, [0, 1, 2, 3, 5], 0x5a3a26, { h: 0.9, out: 0.6 });
    ribs(C, g, 0x5a3a26, { from: 1, w: 0.9, out: 0.6, every: 2 });
    balconies(C, tier(g, { levels: 4 }), ['-z', '+z'], 0x8a5a38, { from: 1, style: 5, pattern: (i) => i % 2 === 0 });
    shops(C, g, ['-x', '+x', '+z'], { color: 0x5a3a26, seed: 9, every: 1 });
    marquee(C, s, g, '-z', { text: 'LODE & BEHOLD', color: '#ff8a2a', sub: 'STRIKE IT RICH-ISH', glowKey: 'lode' });
    const up = tier(g, { x: [2, 2] });
    rooftopSign(C, s, up, '+z', { text: 'LODE & BEHOLD', color: '#ffb040', w: 25, h: 7, inset: 1.5 });
    band(C, g, 3, 0xffb040);
    band(C, g, 7, 0xffb040);
    // the headframe: four splayed legs, a cross-braced top and two big wheels
    const Y = 36, legs = [[-7, -4], [7, -4], [7, 4], [-7, 4]], top = [g.at(3, 7, 2), g.at(4, 7, 2)], wood = 0x6a4428;
    legs.forEach(([a, b], i) => {
      const [c, d] = legs[(i + 1) % 4], cell = top[a < 0 ? 0 : 1];
      strut(C, 'box', [98 + a, Y, 82 + b], [98 + a * 0.35, Y + 19, 82 + b * 0.6], 1.1, { color: wood, cell });
      strut(C, 'box', [98 + a * 0.98, Y + 1, 82 + b], [98 + c * 0.6, Y + 11, 82 + d * 0.8], 0.6, { color: wood, cell });
      strut(C, 'box', [98 + a * 0.62, Y + 11, 82 + b * 0.8], [98 + c * 0.62, Y + 11, 82 + d * 0.8], 0.7, { color: wood, cell });
    });
    C.sys.trim('box', { x: 98, y: Y + 19.4, z: 82, sx: 8, sy: 0.9, sz: 6.4, color: 0x4a3020, cell: top[0] });
    for (const o of [-1.2, 1.2]) {
      C.sys.trim('cyl', { x: 98, y: Y + 22, z: 82 + o, rx: Math.PI / 2, sx: 6.2, sy: 0.5, sz: 6.2, color: 0xb03a28, cell: top[1] });
      C.sys.trim('cyl', { x: 98, y: Y + 22, z: 82 + o, rx: Math.PI / 2, sx: 4.6, sy: 0.6, sz: 4.6, color: 0x3a2a22, cell: top[1] });
    }
    roofClutter(C, tier(g, { levels: 4, open: true }), ['watertower', 'ac']);
  }
}

// ---------------------------------------------------------------------------- the state line and roadside signs

function buildSigns(C) {
  { // the big one: two states on one board, over the pavement at the line
    const X = LINE, Z = -25, W = 30, Hh = 9.5, Y = 8.5, draw = (flip) => (g, w, h) => {
      const m = w / 2;
      g.fillStyle = flip ? '#1b3f8a' : '#c07a1c';
      g.fillRect(0, 0, m, h);
      g.fillStyle = flip ? '#c07a1c' : '#1b3f8a';
      g.fillRect(m, 0, m, h);
      const [ca, nv] = flip ? [m * 1.5, m * 0.5] : [m * 0.5, m * 1.5];
      // a poppy for one side, a star for the other
      g.fillStyle = '#ffb02a';
      for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(ca + Math.cos(i * 1.57 + 0.78) * 15, 38 + Math.sin(i * 1.57 + 0.78) * 12, 16, 13, i * 1.57, 0, 7); g.fill(); }
      g.fillStyle = '#d8e4f4';
      g.beginPath();
      for (let i = 0; i < 10; i++) { const a = i * 0.6283 - 1.5708, r = i % 2 ? 11 : 27; g.lineTo(nv + Math.cos(a) * r, 40 + Math.sin(a) * r); }
      g.fill();
      text(g, 'CALIFORNIA', ca, h * 0.52, 62, '#fff6e0', { max: m - 26 });
      text(g, 'NEVADA', nv, h * 0.52, 62, '#fff6e0', { max: m - 50 });
      text(g, 'SUNSHINE & SNACKS', ca, h * 0.78, 25, '#5a2c06', { max: m - 30 });
      text(g, 'NEON & NAPS', nv, h * 0.78, 25, '#ffd24a', { max: m - 30 });
      g.fillStyle = '#fff6e0';
      g.fillRect(m - 5, 0, 10, h);
      g.strokeStyle = '#fff6e0';
      g.lineWidth = 10;
      g.strokeRect(5, 5, w - 10, h - 10);
    };
    const { s, tops } = sign(C, 'state-line', { x: X, z: Z, w: W, h: Hh, y: Y, posts: 2, gap: 22, post: 2.4, postColor: 0x9a9080, px: 512, draw: draw(false), back: draw(true), solid: true, glow: true });
    for (const [i, o] of [[0, -11], [1, 11]]) {
      C.sys.trim('box', { x: X + o, y: 1, z: Z, sx: 4.2, sy: 2, sz: 4.2, color: 0x8a8274, cell: s.cells.find((c) => c.level === 0 && Math.abs(c.x - X - o) < 1) });
      C.sys.trim('bulb', { x: X + o, y: Y + Hh + 1.4, z: Z, sx: 2, sy: 2, sz: 2, color: i ? 0x5ab0ff : 0xffb040, boost: 1.5, cell: tops[i] });
    }
    for (let i = 0; i <= 14; i++) for (const y of [Y - 0.5, Y + Hh + 0.5]) C.sys.trim('bulb', { x: X + (i / 14 - 0.5) * W, y, z: Z + 1.8, sx: 0.7, sy: 0.7, sz: 0.7, color: 0xffe0a0, boost: 1.7, cell: tops[i > 7 ? 1 : 0], anim: [ANIM.CHASE, i * 0.12, 1.2] });
    // brass posts carry the line across the lawn and the plaza
    for (const z of [-58, -50, -42, 26, 36, 46, 56]) {
      const p = C.sys.create(`line-post-${z}`, { x: X, z, climbable: false, solid: false });
      const c = p.cell(X, 1.5, z, 1.3, 3, 1.3, { level: 0, color: new THREE.Color(0x2a5aa8), style: STYLE.STONE, hp: 10 });
      C.sys.trim('bulb', { x: X, y: 3.7, z, sx: 1.5, sy: 1.5, sz: 1.5, color: 0xffd070, boost: 1.4, cell: c });
    }
  }
  const diamond = (paint) => (g, w, h) => {
    g.fillStyle = '#7a5a10';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffc81e';
    g.fillRect(5, 5, w - 10, h - 10);
    g.strokeStyle = '#17130a';
    g.lineWidth = 6;
    g.strokeRect(14, 14, w - 28, h - 28);
    paint(g, w, h);
  };
  const crossing = diamond((g, w) => { serpent(g, w * 0.13, 32, w * 0.0074, '#17130a'); text(g, 'TESSIE', w / 2, w * 0.68, 50, '#17130a'); text(g, 'CROSSING', w / 2, w * 0.86, 36, '#17130a'); });
  sign(C, 'tessie-xing', { x: -30, z: -19, w: 8.6, h: 8.6, y: 6, post: 0.8, postColor: 0x8a9098, draw: crossing });
  sign(C, 'tessie-xing-2', { x: -118, z: 18, yaw: Math.PI, w: 7.6, h: 7.6, y: 5.5, post: 0.8, postColor: 0x8a9098, draw: crossing });
  const bear = (g, w, h) => {
    board(g, w, h, '#5a3a20', '#f0d9a0');
    g.fillStyle = '#17100a';
    g.beginPath();
    g.ellipse(76, 84, 50, 33, 0, 0, 7);
    g.ellipse(124, 62, 23, 20, 0, 0, 7);
    g.fill();
    for (const [a, b, r] of [[110, 44, 9], [134, 42, 9], [146, 70, 10]]) { g.beginPath(); g.arc(a, b, r, 0, 7); g.fill(); }
    for (const a of [38, 60, 90, 112]) g.fillRect(a, 96, 15, 34);
    text(g, 'BEAR', 206, 52, 46, '#f0d9a0', { max: 88 });
    text(g, 'COUNTRY', 206, 98, 34, '#f0d9a0', { max: 88 });
    text(g, 'DO NOT FEED THE BEARS', w / 2, 152, 26, '#ffffff', { max: w - 30 });
    text(g, '(OR THE PUPPIES)', w / 2, 178, 20, '#ffc85a', { max: w - 60 });
  };
  sign(C, 'bear-warning', { x: -62, z: -21, w: 11, h: 8.4, y: 4, posts: 2, postColor: 0x5a3a20, draw: bear });
  sign(C, 'bear-warning-2', { x: -147, z: 141, w: 10, h: 7.6, y: 4, posts: 2, postColor: 0x5a3a20, draw: bear });
  { // chain control, with the lamps that never bring good news
    const { tops } = sign(C, 'chain-control', {
      x: -60, z: 20, yaw: Math.PI * 0.92, w: 13, h: 9, y: 5.5, posts: 2, postColor: 0x8a9098, draw: (g, w, h) => {
        board(g, w, h, '#ff8a1e', '#17130a');
        text(g, 'CHAIN CONTROL', w / 2, 40, 40, '#17130a', { max: w - 34 });
        text(g, 'CHAINS REQUIRED', w / 2, 88, 34, '#17130a', { max: w - 34 });
        text(g, 'PAWS OPTIONAL', w / 2, 134, 28, '#ffffff', { max: w - 50 });
      },
    });
    for (const o of [-4.4, 4.4]) C.sys.trim('bulb', { x: -60 + o, y: 16.2, z: 19.6, sx: 2, sy: 2, sz: 2, color: 0xffa020, boost: 2.6, cell: tops[o < 0 ? 0 : 1], anim: [ANIM.BLINK, o < 0 ? 0 : 0.5, 0.9] });
  }
  sign(C, 'welcome', {
    x: -110, z: -20, w: 17, h: 10, y: 3.4, posts: 2, gap: 15, post: 1.4, postColor: 0x6a4428, px: 384, solid: true, glow: true, draw: (g, w, h) => {
      board(g, w, h, '#4a2c18', '#e8c070', 12);
      g.fillStyle = '#2f8fd0';
      g.fillRect(20, 20, w - 40, 88);
      g.fillStyle = '#5a7a9c';
      g.beginPath();
      g.moveTo(20, 84); g.lineTo(90, 34); g.lineTo(140, 74); g.lineTo(214, 26); g.lineTo(290, 80); g.lineTo(w - 20, 50); g.lineTo(w - 20, 92); g.lineTo(20, 92);
      g.fill();
      g.fillStyle = '#ffffff';
      for (const [a, b] of [[90, 34], [214, 26]]) { g.beginPath(); g.moveTo(a, b); g.lineTo(a - 22, b + 17); g.lineTo(a, b + 13); g.lineTo(a + 20, b + 16); g.fill(); }
      serpent(g, w * 0.36, 50, 0.98, '#0c4a58');
      text(g, 'LAKE TAHOE', w / 2, 146, 62, '#ffe9b8', { max: w - 60 });
      text(g, 'ELEV. 6,225 FT  -  MONSTERS WELCOME', w / 2, 192, 24, '#8fe0ff', { max: w - 60 });
    },
  });
  sign(C, 'route', {
    x: 188, z: -18, w: 10, h: 9, y: 5, posts: 1, postColor: 0x8a9098, draw: (g, w, h) => {
      board(g, w, h, '#0e6a42', '#ffffff');
      text(g, 'GONDOLA', w / 2 - 14, 46, 42, '#ffffff', { max: 170 });
      text(g, 'SKI HILL', w / 2 - 14, 98, 42, '#ffffff', { max: 170 });
      text(g, 'SQUIRRELS', w / 2 - 14, 150, 42, '#ffffff', { max: 170 });
      text(g, '\u2191', w - 34, 72, 74, '#ffffff', { font: 'Arial, sans-serif', weight: 'bold' });
      text(g, '\u2192', w - 36, 152, 60, '#ffffff', { font: 'Arial, sans-serif', weight: 'bold' });
    },
  });
}

// ---------------------------------------------------------------------------- Tessie herself, in fibreglass

function buildStatue(C) {
  const X = 14, Z = -48, fine = !C.low;
  const { s, g } = tower(C, 'tessie-statue', { x: X, z: Z, w: 24, d: 8, nx: 4, nz: 2, levels: 1, levelH: 3, style: STYLE.STONE, color: 0xa8a294, hp: 20 }, { climbable: false, collapseFrac: 0.3, levelFrac: 0.2 });
  crown(C, g, 0xc8c0ae, { size: 0.6, h: 0.5 });
  const neck = new THREE.CatmullRomCurve3([[5, 0, 0], [6.4, 4, 0], [5.4, 9, 0], [2.6, 13.4, 0], [1.6, 17.4, 0], [-0.2, 20.4, 0], [-2.4, 21.4, 0]].map((p) => new THREE.Vector3(...p)));
  // blocks hidden inside the skin hold it up
  const col = new THREE.Color(0x1d8f86), cells = [];
  let prev = g.at(0, 0, 0);
  for (let j = 0; j < 6; j++) {
    const p = neck.getPoint((j + 0.5) / 6.6);
    const c = s.cell(X - 9 + p.x, 3 + (j + 0.5) * 3.2, Z, 1.9, 3.2, 1.9, { level: 1 + j, color: col, style: STYLE.STONE, col: `n${j}`, hp: 16, faces: 63 });
    c.down.push(prev.i);
    cells.push(c);
    prev = c;
  }
  const humps = [];
  for (const [i, o] of [[2, 2.6], [3, 9]]) {
    const c = s.cell(X + o, 5, Z, 2.2, 4, 1.8, { level: 1, color: col, style: STYLE.STONE, col: `h${i}`, hp: 16, faces: 63 });
    c.down.push(g.at(i, 0, 0).i);
    humps.push(c);
  }
  const teal = 0x1fa396, pale = 0xf0efc0, fin = 0x0f5f78;
  { // neck, head and a grin
    const m = new Geo(true), n = fine ? 30 : 16, v = new THREE.Vector3();
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      neck.getPoint(t, v);
      const r = 2.5 - 1.1 * t;
      m.sphere(r, fine ? 16 : 10, fine ? 12 : 7, teal, { x: v.x, y: v.y, z: v.z });
      m.sphere(r * 0.86, fine ? 12 : 8, 8, pale, { x: v.x - r * 0.34, y: v.y - (t > 0.75 ? r * 0.3 : 0), z: v.z });
      if (i % 3 === 1 && i < n - 3) { const a = neck.getTangent(t); m.cone(0.9 - 0.3 * t, 2.4, 4, fin, { x: v.x + r * 1.1, y: v.y + 0.3, z: v.z, rz: -1.2 + Math.atan2(a.x, a.y) * -0.4, sz: 0.35 }); }
    }
    const hx = -4.6, hy = 21.9;
    m.sphere(1, 20, 14, teal, { x: hx + 1.6, y: hy + 0.4, sx: 3, sy: 2.2, sz: 2.3 });
    m.sphere(1, 20, 14, teal, { x: hx - 1.4, y: hy - 0.1, sx: 3, sy: 1.35, sz: 1.8 });
    m.sphere(1, 18, 12, pale, { x: hx - 0.9, y: hy - 1, sx: 3.1, sy: 0.9, sz: 1.7, rz: 0.06 });
    m.box(4, 0.22, 3.2, 0x5a1438, { x: hx - 1.6, y: hy - 0.55, rz: 0.04 });
    for (let i = 0; i < 5; i++) for (const q of [-1.5, 1.5]) m.cone(0.22, 0.6, 5, 0xffffff, { x: hx - 3.4 + i * 0.85, y: hy - 0.75, z: q * (0.72 + i * 0.07), rz: Math.PI });
    for (const q of [-1, 1]) {
      m.sphere(0.95, 14, 10, 0xffffff, { x: hx + 0.5, y: hy + 1.7, z: q * 1.35 });
      m.sphere(0.5, 12, 8, 0x101820, { x: hx + 0.05, y: hy + 1.75, z: q * 1.95 });
      m.sphere(0.18, 6, 5, 0xffffff, { x: hx - 0.15, y: hy + 2.0, z: q * 2.3, glow: 0xffffff, k: 0.4 });
      m.sphere(0.24, 6, 5, 0x0c4a58, { x: hx - 4, y: hy + 0.5, z: q * 0.7 });
      m.cone(0.8, 2.8, 5, fin, { x: hx + 3.1, y: hy + 1.8, z: q * 1.7, rz: -0.9, rx: q * 0.5, sz: 0.4 });
    }
    // a ranger hat, because it is that kind of statue
    m.cyl(3, 3, 0.24, 20, 0x8a6a3c, { x: hx + 1.7, y: hy + 2.5, rz: -0.08 });
    m.cyl(1.2, 1.6, 1.9, 16, 0x9a7848, { x: hx + 1.75, y: hy + 3.4, rz: -0.08 });
    m.cyl(1.62, 1.66, 0.4, 16, 0x3a2412, { x: hx + 1.72, y: hy + 2.8, rz: -0.08 });
    sculpture(C, s, cells, m.build(), { x: X - 9, y: 3, z: Z, halfH: 2.4 });
  }
  { // two humps and the tip of a tail out of the painted waves
    const m = new Geo(true), n = fine ? 14 : 8;
    for (const [o, R, r] of [[2.6, 3, 1.9], [9, 2.2, 1.5]]) for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI;
      m.sphere(r, fine ? 14 : 8, fine ? 10 : 6, teal, { x: o - Math.cos(a) * R, y: Math.sin(a) * (R + 1.2), z: 0 });
      if (i > 1 && i < n - 1 && i % 3 === 0) m.cone(0.8, 2, 4, fin, { x: o - Math.cos(a) * (R + r), y: Math.sin(a) * (R + 1.2 + r), rz: Math.PI / 2 - a, sz: 0.35 });
    }
    sculpture(C, s, humps, m.build(), { x: X, y: 3, z: Z, halfH: 2 });
  }
  // painted waves round the plinth, and the plaque
  for (let i = 0; i < 12; i++) {
    const cell = g.at(Math.min(3, i >> 2), 0, 1);
    C.sys.trim('cone', { x: X - 11 + i * 2, y: 3.4, z: Z + 3.9, sx: 2.6, sy: 1.7, sz: 1, color: i % 2 ? 0x2f9fe8 : 0x7fd8ff, cell });
  }
  const rect = C.atlas.rect(512, 74, (ctx, W, H) => { board(ctx, W, H, '#0c3a5a', '#ffd24a', 5); text(ctx, 'HOME OF TAHOE TESSIE', W / 2, H / 2 + 2, 48, '#ffe9b8', { max: W - 30 }); });
  wallSign(C, s, faceCells(g, '+z', 0, 0), rect, { x: X, y: 1.5, z: Z + 4.3, w: 19, h: 2.6, color: 0xffd24a });
  C.painter.glow(X, Z + 9, 18, 0x8ff0ff, 0.5);
}

/** A low timber shop with a gabled front and a painted sign. dir: 1 faces +z, -1 faces -z. */
function shop(C, name, { x, z, w, d, dir = 1, levels = 1, color, roof, sign: label, sub, ink = '#fff2d0', paint: bg = '#4a2c18', extra }) {
  const base = lowest(x, z, w, d), LH = 5;
  const { s, g } = tower(C, name, { x, z, w, d, nx: Math.max(2, Math.round(w / 6)), nz: Math.max(2, Math.round(d / 6)), levels, levelH: LH, style: STYLE.VICTORIAN, color, hp: 15 }, { base, collapseFrac: 0.5, climbable: false });
  const top = base + levels * LH, f = dir > 0 ? '+z' : '-z', p = facePos(g, f);
  gableRoof(C, g, top, roof, { along: 'x' });
  shops(C, g, [f], { color: 0x6a4428, seed: x | 0 });
  const mid = g.at(g.nx >> 1, levels - 1, dir > 0 ? g.nz - 1 : 0), h = 3.6, sw = Math.min(w * 0.86, 22);
  C.sys.trim('gable', { x, y: top - 0.2, z: p.z + dir * 0.4, sx: Math.min(w * 0.62, 15), sy: 5.4, sz: 1.4, color: roof, cell: mid });
  C.sys.trim('gable', { x, y: top, z: p.z + dir * 0.8, sx: Math.min(w * 0.52, 12.6), sy: 4.4, sz: 1, color, cell: mid });
  const px = 384, rect = C.atlas.rect(px, Math.round((px * h) / sw), matt((ctx, W, H) => {
    board(ctx, W, H, bg, ink, 5);
    text(ctx, label, W / 2, sub ? H * 0.4 : H / 2 + 2, sub ? H * 0.52 : H * 0.66, ink, { max: W - 26 });
    if (sub) text(ctx, sub, W / 2, H * 0.78, H * 0.24, bg === '#f4ead4' ? '#2a5a7a' : '#ffd24a', { max: W - 26 });
  }, bg === '#f4ead4' ? 130 : 190));
  C.sys.trim('box', { x, y: top + 0.4, z: p.z + dir * 1.5, sx: sw + 0.5, sy: h + 0.4, sz: 0.5, color: 0x2a1a10, cell: mid });
  wallSign(C, s, faceCells(g, f, levels - 1, levels - 1), rect, { x, y: top + 0.4, z: p.z + dir * 1.82, w: sw, h, yaw: p.yaw, color: 0xffd090 });
  C.painter.glow(x, p.z + dir * 6, w * 0.6, 0xffc880, 0.45, 1.2, 0.7);
  extra?.(s, g, top, p);
  return { s, g };
}

/** Pitched roof in slices, one per column of blocks, so it breaks up with the house. along: ridge direction. */
function gableRoof(C, g, y, color, { along = 'x', rise, over = 1.5, snow = false } = {}) {
  const deep = along === 'x' ? g.d : g.w, n = along === 'x' ? g.nx : g.nz, step = along === 'x' ? g.sx : g.sz, h = rise ?? deep * 0.42;
  for (let i = 0; i < n; i++) {
    const mid = along === 'x' ? g.at(i, g.levels - 1, g.nz >> 1) : g.at(g.nx >> 1, g.levels - 1, i);
    if (!mid) continue;
    const end = i === 0 ? -1 : i === n - 1 ? 1 : 0, len = step + (end ? over : 0.05), off = (end * over) / 2;
    const o = { x: along === 'x' ? mid.x + off : g.x, z: along === 'x' ? g.z : mid.z + off, yaw: along === 'x' ? Math.PI / 2 : 0, cell: mid };
    C.sys.trim('gable', { ...o, y: y - 0.3, sx: deep + over * 2, sy: h, sz: len, color });
    if (snow) C.sys.trim('gable', { ...o, y: y + h * 0.42, sx: (deep + over * 2) * 0.56, sy: h * 0.62, sz: len + 0.1, color: 0xf2f7ff });
  }
  return h;
}

function chimney(C, x, y0, y1, z, cell, w = 2.4) {
  C.sys.trim('box', { x, y: (y0 + y1) / 2, z, sx: w, sy: y1 - y0, sz: w, color: 0x8e8676, cell });
  if (C.low) return;
  const n = Math.max(3, Math.round((y1 - y0) / 1.5)), r = rng((x * 7 + z) | 0);
  for (let i = 0; i < n; i++) for (const q of [-1, 1]) {
    const col = [0xa8a08e, 0x787062, 0xbab09a, 0x68645a][(r() * 4) | 0];
    C.sys.trim('box', { x: x + q * w * 0.28, y: y0 + ((i + 0.5) / n) * (y1 - y0), z: z + (r() - 0.5) * 0.2, sx: w * 0.62, sy: 1.1, sz: w + 0.4, color: col, cell });
  }
  C.sys.trim('box', { x, y: y1 + 0.2, z, sx: w + 0.8, sy: 0.6, sz: w + 0.8, color: 0x6a6458, cell });
}

/** Round logs along a wall and crossed at the corners. */
function logs(C, g, color, faces = SIDES, to = g.levels - 1) {
  if (C.low) return;
  eachWall(g, faces, 0, to, (c, w) => {
    for (const f of [0.12, 0.88]) C.sys.trim('box', { x: w.x + w.nx * 0.2, y: w.bottom + g.levelH * f, z: w.z + w.nz * 0.2, sx: w.nz ? w.w + 1 : 0.7, sy: 0.75, sz: w.nz ? 0.7 : w.w + 1, color, cell: c });
  });
}

/** A big lakefront lodge: stone foot, log storeys, a glass gable towards `dir` and a stone chimney. */
function lodge(C, name, { x, z, w, d, dir = 1, levels = 3, color = 0x9a6238, roof = 0x3c5244, label }) {
  const base = lowest(x, z, w, d), LH = 4.4, nx = Math.max(3, Math.round(w / 6)), nz = Math.max(2, Math.round(d / 6)), f = dir > 0 ? '+z' : '-z';
  const { s, g } = tower(C, name, { x, z, w, d, nx, nz, levels, levelH: LH, style: STYLE.VICTORIAN, color, hp: 16, styleFn: (i, j) => (j === 0 ? STYLE.STONE : STYLE.VICTORIAN), colorFn: (i, j) => (j === 0 ? 0x9a9484 : color) }, { base, collapseFrac: 0.5 });
  const top = base + levels * LH, p = facePos(g, f), zf = p.z, k = dir > 0 ? nz - 1 : 0, dark = 0x5a3822;
  const rise = gableRoof(C, g, top, roof, { along: 'x' });
  logs(C, g, 0x7a4a2a);
  balconies(C, g, [f], dark, { from: 1, style: 4, pattern: (i) => i % 2 === 1 });
  // the glazed great hall under its own cross gable
  const c0 = g.at(nx >> 1, levels - 1, k), gw = Math.min(w * 0.44, 15), gh = rise + 1.5;
  C.sys.trim('gable', { x, y: top - 0.6, z: zf - dir * (d * 0.12), sx: gw + 3, sy: gh + 1.6, sz: d * 0.42, color: roof, cell: c0 });
  C.sys.trim('gable', { x, y: top - 0.6, z: zf + dir * (d * 0.09 + 0.2), sx: gw, sy: gh, sz: 0.4, color: 0x8a5a34, cell: c0 });
  C.sys.trim('gable', { x, y: top - 0.2, z: zf + dir * (d * 0.09 + 0.45), sx: gw * 0.78, sy: gh * 0.78, sz: 0.2, color: C.night ? 0xffd08a : 0x9ad0e8, cell: c0 });
  for (let j = 1; j < levels; j++) {
    const c = g.at(nx >> 1, j, k);
    C.sys.trim('neon', { x, y: c.y, z: zf + dir * 0.3, sx: gw * 0.7, sy: LH * 0.76, sz: 0.2, color: C.night ? 0xffb860 : 0x7fb8d8, boost: C.night ? 1.0 : 0.62, cell: c });
    for (const o of [-0.35, -0.12, 0.12, 0.35]) C.sys.trim('box', { x: x + gw * o, y: c.y, z: zf + dir * 0.5, sx: 0.4, sy: LH, sz: 0.4, color: dark, cell: c });
  }
  for (const o of [-1, 1]) C.sys.trim('box', { x: x + o * gw * 0.27, y: top + gh * 0.44, z: zf + dir * (d * 0.09 + 0.9), rz: -o * Math.atan2(gh, gw / 2), sx: Math.hypot(gh, gw / 2) + 1, sy: 0.8, sz: 0.8, color: dark, cell: c0 });
  // porch across the front
  for (let i = 0; i < nx; i++) {
    const c = g.at(i, 0, k);
    C.sys.trim('box', { x: c.x, y: base + 4.3, z: zf + dir * 2, sx: g.sx + 0.05, sy: 0.4, sz: 4, color: roof, cell: c });
    C.sys.trim('cyl', { x: c.x - g.sx / 2 + 0.4, y: base + 2.1, z: zf + dir * 3.5, sx: 0.7, sy: 4.2, sz: 0.7, color: dark, cell: c });
    C.sys.trim('box', { x: c.x, y: base + 0.3, z: zf + dir * 2, sx: g.sx + 0.05, sy: 0.6, sz: 4.4, color: 0x8a6a48, cell: c });
  }
  chimney(C, x - w * 0.36, base, top + rise + 2.4, z + dir * d * 0.2, g.at(0, levels - 1, k), 3);
  chimney(C, x + w * 0.38, top, top + rise + 1.6, z - dir * d * 0.18, g.at(nx - 1, levels - 1, 0), 2.2);
  if (label) {
    const rect = C.atlas.rect(384, 60, (ctx, W, H) => { board(ctx, W, H, '#3a2412', '#e8c070', 4); text(ctx, label, W / 2, H / 2 + 2, 42, '#ffe9b8', { max: W - 24 }); });
    C.sys.trim('box', { x, y: base + 5.6, z: zf + dir * 3.9, sx: 14.4, sy: 2.6, sz: 0.4, color: 0x2a1a10, cell: g.at(nx >> 1, 0, k) });
    wallSign(C, s, [g.at(nx >> 1, 0, k)], rect, { x, y: base + 5.6, z: zf + dir * 4.15, w: 14, h: 2.2, yaw: p.yaw, color: 0xffd090 });
  }
  C.painter.glow(x, zf + dir * 8, w * 0.62, 0xffb868, 0.5, 1.2, 0.7);
  return { s, g };
}

/** A cabin in the pines. kind 0: log cabin, 1: A-frame, 2: two-storey chalet. */
function cabin(C, n, x, z, dir, kind, color, roof) {
  const w = [12, 10, 13][kind], d = [11, 13, 12][kind], levels = kind === 2 ? 2 : 1, LH = 4.4, base = lowest(x, z, w, d);
  const { g } = tower(C, `cabin-${n}`, { x, z, w, d, nx: 2, nz: 2, levels, levelH: LH, style: STYLE.VICTORIAN, color, hp: 14 }, { base, collapseFrac: 0.5, climbable: false });
  const top = base + levels * LH, k = dir > 0 ? 1 : 0, zf = z + (dir * d) / 2, c = g.at(0, levels - 1, k), c1 = g.at(1, levels - 1, k), dark = 0x4a2e1c, lit = C.night ? 0xffb860 : 0x7fb8d8, boost = C.night ? 1 : 0.6;
  if (kind === 1) {
    // roof right down to the ground, a wall of glass in front
    for (const q of [0, 1]) C.sys.trim('gable', { x, y: base - 0.1, z: g.at(0, 0, q).z, sx: w + 5, sy: 15, sz: d / 2 + 0.6, color: roof, cell: g.at(q, 0, q) });
    C.sys.trim('gable', { x, y: base + 0.1, z: zf + dir * 0.5, sx: w + 2.6, sy: 13, sz: 0.4, color, cell: c });
    C.sys.trim('gable', { x, y: base + 4.6, z: zf + dir * 0.8, sx: 8.4, sy: 7.6, sz: 0.2, color: C.night ? 0xffcf8a : 0x9ad0e8, cell: c1 });
    C.sys.trim('box', { x, y: base + 4.5, z: zf + dir * 1.6, sx: w - 1, sy: 0.4, sz: 2.4, color: dark, cell: c });
    for (const o of [-3, 0, 3]) C.sys.trim('box', { x: x + o, y: base + 7, z: zf + dir * 0.95, sx: 0.3, sy: o ? 4.6 : 9, sz: 0.3, color: dark, cell: c });
    C.sys.trim('neon', { x: x + 1.9, y: base + 2.3, z: zf + dir * 0.9, sx: 2.6, sy: 2.8, sz: 0.16, color: lit, boost, cell: c1 });
    C.sys.trim('box', { x: x - 2, y: base + 2, z: zf + dir * 0.85, sx: 2, sy: 3.8, sz: 0.2, color: 0xa83a28, cell: c });
    chimney(C, x + 2.8, base + 6, base + 16.6, z - dir * 2, g.at(1, 0, 1 - k), 1.7);
    return;
  }
  const rise = gableRoof(C, g, top, roof, { along: 'z', rise: 5.4, over: 1.7 });
  logs(C, g, new THREE.Color(color).multiplyScalar(0.78).getHex());
  C.sys.trim('gable', { x, y: top - 0.2, z: zf + dir * 0.1, sx: w + 0.4, sy: rise - 0.4, sz: 0.4, color, cell: c });
  C.sys.trim('neon', { x, y: top + 1.5, z: zf + dir * 0.4, sx: 2, sy: 1.6, sz: 0.16, color: lit, boost, cell: c1 });
  for (const o of [-1, 1]) {
    C.sys.trim('box', { x: x + o * (w + 3.4) / 4, y: top + rise / 2 - 0.2, z: zf + dir * 1.75, rz: -o * Math.atan2(rise, (w + 3.4) / 2), sx: Math.hypot(rise, (w + 3.4) / 2), sy: 0.6, sz: 0.4, color: dark, cell: o < 0 ? c : c1 });
    C.sys.trim('neon', { x: x + o * w * 0.29, y: base + 2.4, z: zf + dir * 0.3, sx: 2.2, sy: 1.9, sz: 0.16, color: lit, boost, cell: g.at(o < 0 ? 0 : 1, 0, k) });
    C.sys.trim('cyl', { x: x + o * (w * 0.46), y: base + 2.1, z: zf + dir * 3, sx: 0.6, sy: 4.2, sz: 0.6, color: dark, cell: g.at(o < 0 ? 0 : 1, 0, k) });
  }
  C.sys.trim('box', { x, y: base + 4.3, z: zf + dir * 1.8, sx: w + 0.8, sy: 0.4, sz: 3.6, color: roof, cell: g.at(0, 0, k) });
  C.sys.trim('box', { x, y: base + 0.3, z: zf + dir * 1.8, sx: w + 0.4, sy: 0.6, sz: 3.6, color: 0x8a6a48, cell: g.at(0, 0, k) });
  C.sys.trim('box', { x, y: base + 2.2, z: zf + dir * 0.25, sx: 1.9, sy: 3.6, sz: 0.2, color: [0x2f6a4a, 0x000000, 0x2a5a9a][kind], cell: g.at(1, 0, k) });
  chimney(C, x + w / 2 + 0.6, base, top + rise + 1.2, z - dir * 1.5, g.at(1, levels - 1, 1 - k), 2);
}

function buildVillage(C) {
  const roofs = [0x3c5244, 0x5a3630, 0x3e4a58, 0x4c4038], woods = [0xa8683c, 0x8a5634, 0xb87c48, 0x7a4c30, 0x9c5a38];
  // the two lakefront lodges face the water
  lodge(C, 'incline-lodge', { x: -214, z: -46, w: 34, d: 18, dir: -1, levels: 3, label: 'INCLINE LODGE', roof: 0x35584a });
  lodge(C, 'pinecone-lodge', { x: -174, z: -44, w: 26, d: 16, dir: -1, levels: 2, color: 0xb0723e, roof: 0x5a3630, label: 'THE PINECONE' });
  lodge(C, 'bearly-inn', { x: -120, z: 154, w: 36, d: 18, dir: -1, levels: 4, color: 0x8e5834, roof: 0x35584a, label: 'THE BEARLY INN' });
  lodge(C, 'snowed-inn', { x: 4, z: 156, w: 40, d: 20, dir: -1, levels: 4, color: 0xa66a3c, roof: 0x5a3630, label: 'THE SNOWED INN' });
  const list = [
    [-222, 30, 1, 1], [-224, 62, -1, 0], [-222, 96, -1, 2], [-196, 146, 1, 1], [-168, 146, 1, 0], [-226, 148, 1, 2],
    [-216, 188, -1, 0], [-190, 190, -1, 1], [-146, 188, -1, 2], [-120, 194, -1, 1], [-206, 226, -1, 2], [-160, 232, -1, 0], [-130, 234, -1, 1], [-104, 226, -1, 0],
    [-58, 158, -1, 1], [-58, 196, -1, 0], [-30, 200, -1, 1], [0, 202, -1, 2], [30, 200, -1, 0], [58, 200, -1, 1], [-40, 230, -1, 2], [14, 232, -1, 1], [46, 230, -1, 0],
  ];
  list.forEach(([x, z, dir, kind], n) => cabin(C, n, x, z, dir, kind, woods[(n * 2 + kind) % 5], roofs[(n * 3 + 1) % 4]));
}

// ---------------------------------------------------------------------------- the shore: piers, marina, Sand Harbor

/** Planked deck on piles: blocks you can stand on until they are smashed. Runs out to -z from z0. */
function pier(C, name, x, z0, len, w, { rail = true, head = 0, lampEvery = 3 } = {}) {
  const s = C.sys.create(name, { x, z: z0 - len / 2, deck: true, solid: false, climbable: false });
  const n = Math.round(len / 5), dz = len / n, wood = [0xa8845a, 0x9a774e, 0xb29064];
  const put = (cx, cz, sx, sz, edge) => {
    const c = s.cell(cx, 0.1, cz, sx, 0.9, sz, { level: 0, color: new THREE.Color(wood[(Math.abs(cx * 3 + cz) | 0) % 3]), style: STYLE.DECK, faces: 63, hp: 14, grounded: true });
    const bed = land(cx, cz);
    for (const o of [-1, 1]) {
      C.sys.trim('cyl', { x: cx + o * (sx / 2 - 0.35), y: (bed + (edge ? 1.6 : 0)) / 2, z: cz, sx: 0.75, sy: (edge ? 1.6 : 0) - bed + 0.6, sz: 0.75, color: 0x6a4e34, cell: c });
      if (rail && edge) C.sys.trim('box', { x: cx + o * (sx / 2 - 0.35), y: 1.3, z: cz, sx: 0.14, sy: 0.2, sz, color: 0xe8dcc4, cell: c });
    }
    if (!C.low) for (let q = -1; q <= 1; q++) C.sys.trim('box', { x: cx, y: 0.57, z: cz + q * (sz / 3), sx: sx + 0.3, sy: 0.08, sz: sz / 3 - 0.24, color: wood[(q + 4 + (cz | 0)) % 3 < 0 ? 0 : Math.abs(q + (cz | 0)) % 3], cell: c });
    return c;
  };
  for (let i = 0; i < n; i++) {
    const z = z0 - (i + 0.5) * dz, c = put(x, z, w, dz, true);
    if (i % lampEvery === lampEvery - 1) {
      C.sys.trim('box', { x: x - w / 2 + 0.35, y: 2.4, z, sx: 0.3, sy: 3.6, sz: 0.3, color: 0x3a2c22, cell: c });
      C.sys.trim('bulb', { x: x - w / 2 + 0.35, y: 4.5, z, sx: 1, sy: 1, sz: 1, color: 0xffd890, boost: C.night ? 2 : 1, cell: c });
    }
  }
  if (head) for (const o of [-1, 1]) for (let i = 0; i < head; i++) put(x + o * (w / 2 + (i + 0.5) * 5), z0 - len + dz / 2, 5, dz, true);
  return s;
}

function buildShore(C) {
  const colors = [0xffffff, 0xfff0c0, 0xd8f0ff, 0xffdcd0, 0xffffff, 0xdcffe8, 0xffffff];
  const wet = (x, z, i) => C.props.add('sailboat', x, z, { y: WATER - 1.2, yaw: 0, color: colors[i % 7] });
  // private piers with a boat each
  pier(C, 'lodge-pier-1', -222, -70, 45, 4.5, { head: 2 });
  pier(C, 'lodge-pier-2', -180, -68, 40, 4.5, { head: 1 });
  // the marina
  pier(C, 'marina-1', -52, -66, 56, 6, { head: 2 });
  pier(C, 'marina-2', -24, -66, 50, 5, { head: 1 });
  pier(C, 'marina-3', 2, -66, 44, 5, { head: 1 });
  pier(C, 'casino-pier', 104, -140, 60, 9, { head: 2, lampEvery: 2 });
  const boats = [];
  [[-44, -92, 0], [-44, -106, 0.05], [-60, -98, 3.1], [-17, -90, 0], [-31, -100, 3.2], [-17, -108, 0.06], [9, -92, 0], [-5, -98, 3.1], [9, -106, 0.1], [-214, -100, 0.1], [-172, -96, 0], [112, -178, 0.2]].forEach(([x, z, yaw], i) => {
    const p = wet(x, z, i);
    p.yaw = yaw;
    p.q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    boats.push(p);
  });
  for (const [x, z, col] of [[-70, -128, 0xe03a28], [22, -128, 0x2a9a50], [-94, -150, 0xe03a28], [-96, -118, 0xffb020], [-196, -140, 0xffb020], [58, -196, 0xe03a28], [70, -168, 0x2a9a50], [146, -190, 0xffb020], [-20, -224, 0xe03a28]]) {
    boats.push(C.props.add('buoy', x, z, { y: WATER - 0.9, color: col }));
  }
  boats.forEach((p, i) => { p.bobY = p.y; p.bob = i * 1.7; p.home = p.x; });
  let tick = 0;
  C.anims.push((dt, t) => {
    if (++tick % 2) return; // every other frame is plenty for a slow swell
    for (const p of boats) {
      if (!p.alive || p.flying || p.wreck || p.x !== p.home) continue;
      p.y = p.bobY + Math.sin(t * 1.1 + p.bob) * 0.28;
      C.props._write(p);
    }
  });

  { // boat hire at the root of the piers
    const { s, g } = shop(C, 'marina-shed', { x: -46, z: -52, w: 22, d: 11, color: 0xb8402e, roof: 0x3e4a58, sign: 'TAHOE TAILS MARINA', sub: 'CANOES - KAYAKS - LIFE RAFTS FOR CATS', paint: '#f4ead4', ink: '#8a2418' });
    // boats stacked on the wall
    if (!C.low) [[0xffd24a, 1], [0x2f9fe8, 2.4], [0x3fbf6a, 3.8]].forEach(([col, y]) => C.sys.trim('cyl', { x: -34, y, z: -52, rx: Math.PI / 2, sx: 1.6, sy: 9, sz: 1, color: col, cell: g.at(g.nx - 1, 0, 0) }));
  }

  // ---- Sand Harbor: granite in the shallows and on the sand
  const r = rng(61), tint = [0xcfc8ba, 0xbdb6a8, 0xd8d0c0, 0xc4bbb0, 0xb0aaa0];
  const spots = [[-150, -74, 1], [-138, -84, 1], [-160, -92, 0], [-146, -98, 1], [-130, -96, 0], [-118, -86, 0], [-124, -106, 1], [-154, -112, 0], [-112, -98, 0], [-108, -78, 0], [-136, -68, 0], [-100, -88, 0], [-140, -118, 0], [-116, -118, 1], [-164, -78, 0], [-96, -102, 0], [-92, -76, 0], [-128, -62, 0], [-82, -90, 0]];
  for (const [x, z, big] of spots) C.props.add(big ? 'bigboulder' : 'boulder', x, z, { yaw: r() * 6, color: tint[(r() * 5) | 0], y: land(x, z) - (big ? 1.2 : 0.7) });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 6.283 + r() * 0.3, R = 19 + r() * 5, x = ISLE.x + Math.sin(a) * R, z = ISLE.z + Math.cos(a) * R;
    C.props.add(i % 3 ? 'boulder' : 'bigboulder', x, z, { yaw: r() * 6, color: tint[(r() * 5) | 0], y: land(x, z) - 1 });
  }
  // the real giants are too heavy to lift, but they do crack
  if (!C.sys.trimTypes.has('granite')) {
    const geo = rockGeometry(21, C.low ? 2 : 4, 0.86), mat = patchParts(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 }), C.U);
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 3).fill(1), 3));
    weatherRock(geo, 77, 1);
    C.sys.trimType('granite', geo, mat, { castShadow: true, receiveShadow: true });
  }
  [[-172, -104, 9], [-132, -128, 10], [-104, -132, 8], [-88, -114, 6.5], [-150, -134, 7], [-236, -120, 8]].forEach(([x, z, R], n) => {
    const y = land(x, z), s = C.sys.create(`granite-${n}`, { x, z, base: y, climbable: false }), color = new THREE.Color(tint[n % 5]), S = R * 1.02;
    for (const [i, k] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const c = s.cell(x + i * S * 0.26, y + S * 0.31, z + k * S * 0.24, S * 0.5, S * 0.62, S * 0.46, { level: 0, color, style: STYLE.STONE, hp: 46, faces: 63 });
      C.sys.trim('granite', { x: x + i * R * 0.36, y: y + R * (0.38 + 0.12 * ((i * k + n) % 2)), z: z + k * R * 0.32, yaw: r() * 6, sx: R * (0.66 + r() * 0.12), sy: R * (0.62 + r() * 0.2), sz: R * (0.62 + r() * 0.1), color: tint[(n + i + 1) % 5], cell: c });
    }
  });
  // umbrellas and towels on the sand
  const cloth = [0xe8453a, 0xffc83a, 0x2f9fe8, 0x3fbf8a, 0xff7ab8];
  for (let i = 0; i < 13; i++) {
    const x = i < 8 ? -156 + i * 9.4 : 150 + (i - 8) * 14, z = i < 8 ? -62 + (i % 2) * 5 : -136 + (i % 2) * 5;
    if (i < 8 && x > -101) continue;
    const s = C.sys.create(`umbrella-${i}`, { x, z, climbable: false, solid: false, base: land(x, z) });
    const c = s.cell(x, land(x, z) + 1.8, z, 0.3, 3.6, 0.3, { level: 0, color: new THREE.Color(0xf4f0e6), style: STYLE.STONE, hp: 5 });
    C.sys.trim('cone', { x, y: land(x, z) + 4, z, sx: 5.4, sy: 1.6, sz: 5.4, color: cloth[i % 5], cell: c });
    C.sys.trim('cone', { x, y: land(x, z) + 4.45, z, sx: 2.6, sy: 0.9, sz: 2.6, color: 0xfff6e6, cell: c });
    C.sys.trim('box', { x: x + 2.4, y: land(x, z) + 0.2, z: z + 0.6, yaw: 0.3, sx: 1.8, sy: 0.1, sz: 3.6, color: cloth[(i + 2) % 5], cell: c });
  }
}

function buildTeaHouse(C) {
  const { x, z } = ISLE, base = land(x, z) - 0.4;
  // four roofless walls with a doorway, some of them already lower than others
  const gone = new Set(['1,1,2', '3,1,1', '0,1,3', '2,1,3']), door = (i, j, k) => j === 0 && i === 2 && k === 3;
  const { s, g } = tower(C, 'tea-house', {
    x, z, w: 11, d: 11, nx: 4, nz: 4, levels: 2, levelH: 3.6, style: STYLE.STONE, color: 0x9c9484, hp: 18,
    setback: (i, j, k) => (i === 0 || i === 3 || k === 0 || k === 3) && !gone.has(`${i},${j},${k}`) && !door(i, j, k),
    colorFn: (i, j, k) => [0x9c9484, 0x888070, 0xaaa290][(i * 2 + j + k) % 3],
  }, { base, climbable: false, levelFrac: 0.3, collapseFrac: 0.4 });
  // cut stones, window holes and a leaning flag
  if (!C.low) {
    const r = rng(17);
    eachWall(g, SIDES, 0, 1, (c, w) => {
      for (let q = 0; q < 4; q++) C.sys.trim('box', { x: w.x + (w.nz ? (r() - 0.5) * 2 : w.nx * 0.15), y: w.bottom + 0.5 + q * 0.86, z: w.z + (w.nx ? (r() - 0.5) * 2 : w.nz * 0.15), sx: w.nz ? 1.1 + r() * 0.6 : 0.5, sy: 0.7, sz: w.nz ? 0.5 : 1.1 + r() * 0.6, color: [0xb4ac98, 0x7c7464, 0x948c7a][(r() * 3) | 0], cell: c });
      if (w.j === 0 && w.i % 3 === 1) C.sys.trim('box', { x: w.x + w.nx * 0.3, y: w.bottom + 2.1, z: w.z + w.nz * 0.3, sx: w.nz ? 1.2 : 0.4, sy: 1.8, sz: w.nz ? 0.4 : 1.2, color: 0x2a2620, cell: c });
    });
  }
  const c = g.at(0, 1, 0);
  C.sys.trim('box', { x: x - 4, y: base + 10, z: z - 4, sx: 0.25, sy: 6, sz: 0.25, color: 0xe8e0d0, cell: c });
  C.sys.trim('box', { x: x - 2.6, y: base + 12, z: z - 4, sx: 2.8, sy: 1.7, sz: 0.12, color: 0x2fc0b0, cell: c });
  C.sys.trim('neon', { x, y: base + 1.4, z: z + 2, sx: 1.6, sy: 1, sz: 1.6, color: 0xffa040, boost: C.night ? 1.6 : 0.8, cell: g.at(1, 0, 3) });
  C.painter.glow(x, z + 4, 12, 0xffb060, 0.6);
}

// ---------------------------------------------------------------------------- the rest of town

function buildTown(C) {
  { // the wedding chapel, white as a cake against the lake
    const x = -88, z = -46, w = 12, d = 20, white = 0xfaf6ee, roof = 0x4a5a78;
    const { s, g } = tower(C, 'chapel', { x, z, w, d, nx: 2, nz: 4, levels: 2, levelH: 4.6, style: STYLE.STUCCO, color: white, hp: 15 }, { climbable: false, collapseFrac: 0.5 });
    gableRoof(C, g, 9.2, roof, { along: 'z', rise: 7.5, over: 1 });
    C.sys.trim('gable', { x, y: 9.2, z: z + d / 2 + 0.2, sx: w - 0.4, sy: 6.6, sz: 0.5, color: white, cell: g.at(0, 1, 3) });
    // arched stained glass down both sides
    eachWall(g, ['+x', '-x'], 0, 0, (c, q) => {
      C.sys.trim('neon', { x: q.x + q.nx * 0.2, y: 5, z: q.z, sx: 0.2, sy: 4.4, sz: 1.7, color: [0xff7a5a, 0x5ab8ff, 0xffd24a, 0x8a6aff][q.i], boost: C.night ? 1.1 : 0.7, cell: c });
      C.sys.trim('cyl', { x: q.x + q.nx * 0.2, y: 7.2, z: q.z, rz: Math.PI / 2, sx: 1.7, sy: 0.24, sz: 1.7, color: 0xffe0a0, cell: c });
    });
    const t = tower(C, 'chapel-steeple', { x, z: z + d / 2 + 3, w: 6, d: 6, nx: 2, nz: 2, levels: 4, levelH: 4.6, style: STYLE.STUCCO, color: white, hp: 15 }, { climbable: false });
    crown(C, t.g, 0xffffff, { size: 0.6, h: 0.5 });
    belt(C, t.g, [1, 2], 0xe8e2d4, { h: 0.5 });
    const top = t.g.at(0, 3, 0), zz = z + d / 2 + 3;
    for (const [a, b] of [[0, 1], [1, 1], [0, 0], [1, 0]]) C.sys.trim('box', { x: x + (a ? 2.3 : -2.3), y: 20.4, z: zz + (b ? 2.3 : -2.3), sx: 0.9, sy: 4, sz: 0.9, color: white, cell: t.g.at(a, 3, b) });
    C.sys.trim('cone', { x, y: 20.3, z: zz, sx: 2.8, sy: 2.6, sz: 2.8, color: 0xe0a830, cell: top });
    C.sys.trim('box', { x, y: 22.6, z: zz, sx: 6.8, sy: 0.7, sz: 6.8, color: white, cell: top });
    C.sys.trim('pyramid', { x, y: 28, z: zz, sx: 6.2, sy: 10.4, sz: 6.2, color: roof, cell: top });
    C.sys.trim('bulb', { x, y: 33.6, z: zz, sx: 1.2, sy: 1.2, sz: 1.2, color: 0xffd24a, boost: 1.6, cell: top });
    const f = t.g.at(0, 0, 1), zf = zz + 3;
    C.sys.trim('box', { x, y: 2.4, z: zf + 0.15, sx: 3.2, sy: 4.8, sz: 0.3, color: 0x8a4a2a, cell: f });
    C.sys.trim('cyl', { x, y: 4.8, z: zf + 0.15, rx: Math.PI / 2, sx: 3.2, sy: 0.3, sz: 3.2, color: 0x8a4a2a, cell: f });
    C.sys.trim('cyl', { x, y: 11, z: zf + 0.2, rx: Math.PI / 2, sx: 3, sy: 0.3, sz: 3, color: 0xe8b0c8, cell: t.g.at(0, 2, 1) });
    sign(C, 'chapel-sign', {
      x: -74, z: -24, w: 12, h: 7, dim: 142, y: 3, posts: 2, postColor: 0xf4efe4, glow: true, draw: (ctx, W, H) => {
        board(ctx, W, H, '#fff4f4', '#e04a80');
        text(ctx, '\u2665', 34, 44, 50, '#e04a80', { font: 'Arial, sans-serif' });
        text(ctx, '\u2665', W - 34, 44, 50, '#e04a80', { font: 'Arial, sans-serif' });
        text(ctx, 'CHAPEL', W / 2, 44, 46, '#a02a5a', { max: W - 110 });
        text(ctx, 'OF THE WAGGING TAIL', W / 2, 84, 25, '#a02a5a', { max: W - 34 });
        text(ctx, 'TIE THE KNOT, NOT THE YARN', W / 2, 118, 20, '#4a5a78', { max: W - 34 });
      },
    });
  }
  { // Paws Inn: two floors of doors round a small pool, and a sign from 1957
    const { s, g } = tower(C, 'paws-inn', { x: -36, z: 86, w: 46, d: 13, nx: 8, nz: 2, levels: 2, levelH: 4.6, style: STYLE.STUCCO, color: 0xffd8b0, hp: 15, colorFn: (i) => (i % 2 ? 0xffd0a0 : 0x8fd8d0) }, { climbable: false, collapseFrac: 0.5 });
    gableRoof(C, g, 9.2, 0xb8503a, { along: 'x', rise: 3.6, over: 1.6 });
    eachWall(g, ['-z'], 0, 1, (c, w) => {
      C.sys.trim('box', { x: w.x - 1.4, y: w.bottom + 1.9, z: w.z - 0.12, sx: 1.6, sy: 3.6, sz: 0.2, color: [0xe04a3a, 0x2f7fd0, 0xffc83a][(w.i + w.j) % 3], cell: c });
      C.sys.trim('neon', { x: w.x + 1.1, y: w.bottom + 2.3, z: w.z - 0.12, sx: 2, sy: 1.7, sz: 0.2, color: C.night ? 0xffb860 : 0x8cc4dc, boost: C.night ? 1 : 0.6, cell: c });
      if (w.j) C.sys.trim('box', { x: w.x, y: w.bottom + 0.1, z: w.z - 1.5, sx: w.w, sy: 0.3, sz: 3, color: 0xf4efe4, cell: c });
      if (w.j) C.sys.trim('box', { x: w.x, y: w.bottom + 1.3, z: w.z - 2.9, sx: w.w, sy: 0.2, sz: 0.2, color: 0xf4efe4, cell: c });
      C.sys.trim('box', { x: w.x - w.w / 2, y: w.bottom + 2.3, z: w.z - 2.9, sx: 0.3, sy: 4.6, sz: 0.3, color: 0xf4efe4, cell: c });
    });
    for (let i = 0; i < 8; i++) if (i % 2) C.sys.trim('box', { x: g.at(i, 1, 0).x, y: 0.4, z: 77.4, sx: 1.4, sy: 0.8, sz: 0.8, color: 0xff8a6a, cell: g.at(i, 0, 0) });
    sign(C, 'paws-inn-sign', {
      dim: 235,
      x: -66, z: 74, yaw: Math.PI, w: 12, h: 10, y: 9, posts: 1, post: 1.4, postColor: 0xe04a3a, glow: true, draw: (ctx, W, H) => {
        ctx.fillStyle = '#123a4a';
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = '#ffd24a';
        ctx.lineWidth = 6;
        ctx.strokeRect(5, 5, W - 10, H - 10);
        neonText(ctx, 'PAWS INN', W / 2, 56, { size: 64, color: '#ff5a7a', maxWidth: W - 30, blur: 14 });
        neonText(ctx, 'HEATED POOL - COLOR TV', W / 2, 116, { size: 26, color: '#5ae8ff', maxWidth: W - 30, blur: 8 });
        neonText(ctx, 'VACANCY', W / 2, 164, { size: 44, color: '#8aff6a', maxWidth: W - 60, blur: 10 });
      },
    });
  }
  shop(C, 'treasures', { x: 128, z: 156, w: 26, d: 15, dir: -1, color: 0x2f9c98, roof: 0x7a3a2a, sign: "TESSIE'S TREASURES", sub: 'IF SHE SAT ON IT WE SELL IT', paint: '#0c3a5a' });
  shop(C, 'pancakes', { x: 194, z: 158, w: 24, d: 15, dir: -1, color: 0xf0c890, roof: 0xb8402e, sign: 'THE LEANING STACK', sub: 'PANCAKES, 24 HOURS A DAY', paint: '#b8402e', extra: (s, g, top) => {
    const c = g.at(2, 0, 1); // breakfast, on the roof
    for (let i = 0; i < 5; i++) C.sys.trim('cyl', { x: 200 + Math.sin(i * 2) * 0.5, y: top + 7 + i * 1.1, z: 158, sx: 8, sy: 0.95, sz: 8, color: i % 2 ? 0xe0a050 : 0xc88438, cell: c });
    C.sys.trim('box', { x: 200, y: top + 12.4, z: 158, yaw: 0.4, sx: 2.2, sy: 1, sz: 2.2, color: 0xffe878, cell: c });
    C.sys.trim('cyl', { x: 200, y: top + 4.8, z: 158, sx: 1.2, sy: 4.6, sz: 1.2, color: 0x8a8a90, cell: c });
  } });
  shop(C, 'ski-shop', { x: 96, z: 158, w: 24, d: 15, dir: -1, levels: 2, color: 0x4a78b0, roof: 0x3e4a58, sign: 'GNARLY PAWS', sub: 'SKI & BOARD & NAP', paint: '#12203a', extra: (s, g, top, p) => {
    for (const [o, col] of [[-1.6, 0xff5a3a], [1.6, 0xffd24a]]) C.sys.trim('box', { x: 107 + o, y: 9, z: p.z - 1.4, rz: o * 0.05, sx: 1.5, sy: 17, sz: 0.4, color: col, cell: g.at(g.nx - 1, 1, 0) });
  } });
  { // PUP & GO: a filling station with a big flat canopy
    const x = 200, z = 100;
    const s = C.sys.create('pup-and-go', { x, z, climbable: false, maxCant: 3 }), posts = [], roof = [], red = new THREE.Color(0xe04a30), pale = new THREE.Color(0xf4f0e8);
    for (const a of [-9, 9]) for (const b of [-5, 5]) posts.push(s.cell(x + a, 3.2, z + b, 1.2, 6.4, 1.2, { level: 0, color: pale, style: STYLE.STONE, hp: 14 }));
    for (let i = 0; i < 4; i++) for (let k = 0; k < 2; k++) {
      const c = s.cell(x - 11.25 + i * 7.5, 7.2, z - 4 + k * 8, 7.5, 1.6, 8, { level: 1, color: red, style: STYLE.STONE, hp: 14 });
      for (const q of posts) if (Math.abs(q.x - c.x) < 5 && Math.abs(q.z - c.z) < 5) c.down.push(q.i);
      roof.push(c);
    }
    roof.forEach((c) => { for (const o of roof) if (o !== c && Math.hypot(o.x - c.x, o.z - c.z) < 8.5) c.lat.push(o.i); });
    for (const c of roof) C.sys.trim('box', { x: c.x, y: 6.3, z: c.z, sx: 4, sy: 0.12, sz: 1, color: 0xfff6e0, cell: c });
    for (const a of [-5, 5]) C.sys.trim('box', { x: x + a, y: 1.4, z, sx: 1.2, sy: 2.8, sz: 0.8, color: 0x2f7fd0, cell: posts[a < 0 ? 0 : 2] });
    const rect = C.atlas.rect(256, 40, (ctx, W, H) => { ctx.fillStyle = '#e04a30'; ctx.fillRect(0, 0, W, H); text(ctx, 'PUP & GO', W / 2, H / 2 + 1, 34, '#ffffff'); });
    for (const d of [-1, 1]) wallSign(C, s, roof, rect, { x, y: 7.2, z: z + d * 8.1, w: 11, h: 1.6, yaw: d > 0 ? 0 : Math.PI, color: 0xffd090 });
    C.painter.glow(x, z, 16, 0xffe8c0, 0.7);
  }
  // hotels and condos on the Nevada side, behind the car parks
  const blocks = [
    [96, 206, 40, 26, 7, 0xc8a888, '-z'], [186, 208, 36, 28, 9, 0xa8b0b8, '-z'], [222, -122, 18, 22, 5, 0xc89868, '-x'], [218, 16 + 20, 24, 16, 4, 0xd0a878, '-z'],
  ];
  blocks.forEach(([x, z, w, d, levels, color, view], n) => {
    const nx = Math.round(w / 7), nz = Math.round(d / 7), base = lowest(x, z, w, d);
    const { g } = tower(C, `tahoe-block-${n}`, { x, z, w, d, nx, nz, levels, style: STYLE.STUCCO, color, hp: 17 }, { base });
    crown(C, g, 0x6a4a34, { size: 1.1 });
    belt(C, g, [0, 2, 4], 0x6a4a34, { h: 0.7, out: 0.6 });
    balconies(C, g, [view, '+x'], 0x8a6248, { from: 1, style: 5, pattern: (i, j) => (i + j) % 2 === 0 });
    if (n !== 1) gableRoof(C, g, base + g.height, [0x35584a, 0x5a3630, 0x3e4a58, 0x5a3630][n], { along: 'x', rise: 7 });
    else { rooftop(C, g, ['plant', 'stairhead'], { seed: 40 }); roofClutter(C, g, ['ac', 'watertower']); }
  });
}

/** Things to trample: fountain, planters, café tables on the Nevada side; fire pit, benches, canoes and a carved bear on the green. */
function buildPlaza(C) {
  const small = (name, x, z, o = {}) => C.sys.create(name, { x, z, climbable: false, solid: false, base: land(x, z), ...o });
  const flower = [0xe85a7a, 0xffd24a, 0xf4f0ff, 0xff8a3a, 0xb87aff];
  { // the Tail Fountain: something large has just dived in
    const x = 76, z = 42, s = small('tail-fountain', x, z, { solid: true }), cells = [], pale = new THREE.Color(0xd8d0c0);
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) cells.push(s.cell(x + a * 3.4, 0.8, z + b * 3.4, 6.6, 1.6, 6.6, { level: 0, color: pale, style: STYLE.STONE, hp: 18 }));
    C.sys.trim('cyl', { x, y: 1, z, sx: 17, sy: 2, sz: 17, color: 0xd8d0c0, cell: cells[0] });
    C.sys.trim('cyl', { x, y: 2.05, z, sx: 15.4, sy: 0.2, sz: 15.4, color: C.night ? 0x1f8ab8 : 0x4fd0e8, cell: cells[0] });
    const m = new Geo(true), n = 12;
    for (let i = 0; i <= n; i++) { const t = i / n; m.sphere(1.7 - t * 1.05, 12, 8, 0x1fa396, { x: Math.sin(t * 2.4) * 1.6, y: t * 8.6, z: 0 }); }
    for (const q of [-1, 1]) m.sphere(1, 14, 8, 0x0f5f78, { x: 1.1 + q * 2.1, y: 10.1, z: 0, sx: 2.7, sy: 1.05, sz: 0.36, rz: q * 0.5 });
    sculpture(C, s, cells, m.build(), { x, y: 1.6, z, halfH: 1.4 });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; C.sys.trim('cone', { x: x + Math.sin(a) * 5, y: 3.5, z: z + Math.cos(a) * 5, sx: 0.8, sy: 3, sz: 0.8, color: 0xe4f8ff, cell: cells[i >> 1] }); }
    C.painter.glow(x, z, 14, 0x60e0ff, 0.5);
  }
  [[44, 28], [60, 28], [92, 28], [108, 28], [124, 28], [140, 28], [44, 56], [100, 56], [46, -34], [104, -52], [164, -52], [168, -34]].forEach(([x, z], i) => {
    const s = small(`planter-${i}`, x, z), c = s.cell(x, 0.8, z, 6, 1.6, 3, { level: 0, color: new THREE.Color(0xb8a48c), style: STYLE.STONE, hp: 7 });
    C.sys.trim('box', { x, y: 1.65, z, sx: 5.4, sy: 0.5, sz: 2.4, color: 0x4a7a34, cell: c });
    for (let q = 0; q < 9; q++) C.sys.trim('bulb', { x: x - 2.3 + (q % 5) * 1.15, y: 2.1 + (q % 3) * 0.12, z: z + (q > 4 ? 0.6 : -0.6), sx: 0.75, sy: 0.65, sz: 0.75, color: flower[(i + (q % 2)) % 5], boost: 0.5, cell: c });
  });
  [[46, 42], [58, 48], [104, 40], [116, 46], [128, 38], [138, 48]].forEach(([x, z], i) => {
    const s = small(`cafe-${i}`, x, z), c = s.cell(x, 1.7, z, 0.35, 3.4, 0.35, { level: 0, color: new THREE.Color(0xe8e0d0), style: STYLE.STONE, hp: 5 });
    C.sys.trim('cone', { x, y: 4.2, z, sx: 6, sy: 1.6, sz: 6, color: [0xe04a3a, 0x2f9c98, 0xffc83a][i % 3], cell: c });
    C.sys.trim('cyl', { x, y: 1.5, z, sx: 2.8, sy: 0.2, sz: 2.8, color: 0xf4f0e8, cell: c });
    for (let q = 0; q < 4; q++) C.sys.trim('box', { x: x + Math.sin(q * 1.57 + 0.7) * 2.3, y: 0.5, z: z + Math.cos(q * 1.57 + 0.7) * 2.3, sx: 1, sy: 1, sz: 1, color: 0x6a4a30, cell: c });
  });
  { // fire pit with log benches
    const x = -17, z = 43, s = small('fire-pit', x, z), c = s.cell(x, 0.5, z, 5, 1, 5, { level: 0, color: new THREE.Color(0x6a6458), style: STYLE.STONE, hp: 9 });
    C.sys.trim('cyl', { x, y: 0.6, z, sx: 7.4, sy: 1.2, sz: 7.4, color: 0x8e8676, cell: c });
    for (const [a, h, col, w] of [[0, 4.2, 0xff7a1a, 3], [0.6, 3, 0xffb030, 2.2], [0, 1.8, 0xffe080, 1.5]]) C.sys.trim('neon', { x: x + a, y: 1.1 + h / 2, z: z - a, yaw: a + 0.6, rz: 0.12 - a * 0.3, sx: w * 0.45, sy: h, sz: w * 0.45, color: col, boost: 1.6, cell: c, anim: [ANIM.FLICKER, a, 0] });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283 + 0.3; C.sys.trim('cyl', { x: x + Math.sin(a) * 8.6, y: 0.8, z: z + Math.cos(a) * 8.6, yaw: a, rz: Math.PI / 2, sx: 1.5, sy: 5, sz: 1.5, color: 0x7a4c2c, cell: c }); }
    C.painter.glow(x, z, 20, 0xff9030, 0.75);
  }
  { // a chainsaw-carved bear holding a fish
    const x = -46, z = 52, s = small('wood-bear', x, z), c = s.cell(x, 1, z, 3.4, 2, 3.4, { level: 0, color: new THREE.Color(0x5a3a22), style: STYLE.STONE, hp: 14 }), up = s.cell(x, 5, z, 1.6, 6, 1.6, { level: 1, color: new THREE.Color(0x5a3a22), style: STYLE.STONE, hp: 14 });
    up.down.push(c.i);
    const m = new Geo(true), b = 0x8a5630, d = 0x5e381e;
    m.sphere(1, 14, 10, b, { y: 3, sx: 2.3, sy: 3.1, sz: 2 }); m.sphere(1.65, 14, 10, b, { y: 7 }); m.sphere(0.8, 10, 8, 0xc89058, { y: 6.7, z: -1.4 }); m.sphere(0.3, 8, 6, 0x1a100a, { y: 6.95, z: -2.1 });
    for (const q of [-1, 1]) { m.sphere(0.6, 8, 6, d, { x: q * 1.25, y: 8.4 }); m.sphere(0.22, 6, 5, 0x1a100a, { x: q * 0.6, y: 7.5, z: -1.45 }); m.sphere(1, 10, 8, d, { x: q * 1.9, y: 4, z: -1.2, sx: 0.8, sy: 0.8, sz: 1.7 }); m.sphere(1, 10, 8, d, { x: q * 1.3, y: 0.6, z: -0.8, sx: 1, sy: 0.9, sz: 1.5 }); }
    m.sphere(1, 12, 8, 0x6ab0c8, { y: 4.3, z: -2.6, sx: 2.6, sy: 0.75, sz: 0.5 }); m.cone(0.9, 1.4, 4, 0x4a90a8, { x: 3, y: 4.3, z: -2.6, rz: Math.PI / 2, sz: 0.4 });
    sculpture(C, s, [up], m.build(), { x, y: 2, z, halfH: 2.4 });
  }
  [[-52, 26, 0.5], [18, 34, -0.6], [2, 56, 0.2], [-38, 60, -0.3]].forEach(([x, z, yaw], i) => { // picnic tables
    const s = small(`picnic-${i}`, x, z), c = s.cell(x, 1.4, z, 5, 0.4, 2.4, { level: 0, color: new THREE.Color(0xa8784a), style: STYLE.STONE, hp: 5, yaw, grounded: true });
    const cx = Math.cos(yaw), sx = Math.sin(yaw);
    for (const q of [-1, 1]) { C.sys.trim('box', { x: x + sx * q * 2.1, y: 0.8, z: z + cx * q * 2.1, yaw, sx: 5, sy: 0.3, sz: 1, color: 0x96683e, cell: c }); C.sys.trim('box', { x: x + cx * q * 1.8, y: 0.7, z: z - sx * q * 1.8, yaw, sx: 0.4, sy: 1.4, sz: 4, color: 0x6a4428, cell: c }); }
  });
}

function buildGolf(C) {
  // PUTT 'N' PURR: a windmill hole, a volcano, a loop and a small Tessie
  const X = -146, Z = 56, white = 0xf8f0e0;
  const { s, g } = tower(C, 'windmill', { x: X, z: Z, w: 9, d: 9, nx: 2, nz: 2, levels: 4, levelH: 4.2, taper: 0.4, style: STYLE.VICTORIAN, color: white, hp: 13, colorFn: (i, j) => (j % 2 ? 0xe04a3a : white) }, { climbable: false });
  C.sys.trim('pyramid', { x: X, y: 18.8, z: Z, sx: 7.4, sy: 4.6, sz: 7.4, color: 0x2f7fd0, cell: g.at(0, 3, 1) });
  C.sys.trim('cyl', { x: X, y: 1.5, z: Z + 4.7, rx: Math.PI / 2, sx: 2.6, sy: 0.5, sz: 2.6, color: 0x18120e, cell: g.at(0, 0, 1) });
  const blades = new Geo(true);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    blades.box(0.4, 9, 0.3, 0x6a4428, { x: Math.sin(a) * 4.4, y: Math.cos(a) * 4.4, rz: -a });
    blades.box(2, 7, 0.14, 0xfff6e6, { x: Math.sin(a) * 5 + Math.cos(a) * 1, y: Math.cos(a) * 5 - Math.sin(a) * 1, rz: -a });
  }
  blades.cyl(0.7, 0.7, 0.9, 10, 0xffd24a, { rx: Math.PI / 2 });
  const rider = sculpture(C, s, [g.at(0, 3, 1), g.at(1, 3, 1), g.at(0, 2, 1), g.at(1, 2, 1)], blades.build(), { x: X, y: 15.4, z: Z + 4.4, halfH: 0.6, color: 0xffd24a });
  C.anims.push((dt) => { if (rider.state === 0) rider.object.rotation.z -= dt * 0.7; });
  { // the volcano erupts on every hole in one
    const v = C.sys.create('volcano', { x: -186, z: 76, climbable: false }), c = v.cell(-186, 2.6, 76, 4.4, 5.2, 4.4, { level: 0, color: new THREE.Color(0x5a4038), style: STYLE.STONE, hp: 22 });
    C.sys.trim('cone', { x: -186, y: 4.6, z: 76, sx: 13, sy: 9.6, sz: 13, color: 0x6a4a3c, cell: c });
    C.sys.trim('cyl', { x: -186, y: 7.6, z: 76, sx: 4.3, sy: 1.6, sz: 4.3, color: 0x4a322a, cell: c });
    C.sys.trim('neon', { x: -186, y: 8.4, z: 76, sx: 2.6, sy: 0.5, sz: 2.6, color: 0xff6a1a, boost: 2, cell: c, anim: [ANIM.PULSE, 0, 0.5] });
    for (const a of [0.2, 2.2, 4.4]) strut(C, 'neon', [-186 + Math.sin(a) * 1.8, 8, 76 + Math.cos(a) * 1.8], [-186 + Math.sin(a) * 5.4, 2.2, 76 + Math.cos(a) * 5.4], 0.6, { color: 0xff7a1a, boost: 1.5, cell: c });
  }
  { // three green hoops of a mini Tessie to putt through
    const t = C.sys.create('mini-tessie', { x: -148, z: 85, climbable: false, solid: false });
    [-10, -2, 5].forEach((o, i) => {
      const c = t.cell(-148 + o, 1.2, 82, 1, 2.4, 1, { level: 0, color: new THREE.Color(0x1fa396), style: STYLE.STONE, hp: 8 });
      for (let a = 0; a <= 6; a++) C.sys.trim('box', { x: -148 + o - Math.cos((a / 6) * Math.PI) * 2.8, y: 0.4 + Math.sin((a / 6) * Math.PI) * 3.6, z: 85, rz: Math.PI / 2 - (a / 6) * Math.PI, sx: 1.6, sy: 2.3, sz: 1.7, color: i % 2 ? 0x24b0a0 : 0x1fa396, cell: c });
      if (!i) { C.sys.trim('box', { x: -163.2, y: 3.6, z: 85, rz: 0.2, sx: 1.5, sy: 7, sz: 1.6, color: 0x1fa396, cell: c }); C.sys.trim('box', { x: -164.6, y: 7.4, z: 85, sx: 3.4, sy: 1.7, sz: 1.9, color: 0x24b0a0, cell: c }); }
    });
  }
  for (const [x, z] of [[-163, 46], [-146, 72], [-186, 88], [-132, 85], [-108, 48], [-109, 88]]) {
    const f = C.sys.create(`golf-flag-${x}`, { x, z, climbable: false, solid: false }), c = f.cell(x, 2.6, z, 0.25, 5.2, 0.25, { level: 0, color: new THREE.Color(0xf4f4f4), style: STYLE.STONE, hp: 4 });
    C.sys.trim('box', { x: x + 1.3, y: 4.4, z, sx: 2.4, sy: 1.5, sz: 0.12, color: 0xe8332a, cell: c });
  }
  sign(C, 'golf-sign', {
    x: -122, z: 32, yaw: Math.PI * 0.97, w: 14, h: 8, y: 4, posts: 2, postColor: 0xe04a3a, glow: true, draw: (ctx, W, H) => {
      board(ctx, W, H, '#1f7a3a', '#ffd24a');
      text(ctx, "PUTT 'N' PURR", W / 2, 46, 50, '#ffffff', { max: W - 30 });
      text(ctx, 'MINI GOLF FOR MAXI MONSTERS', W / 2, 90, 22, '#ffd24a', { max: W - 30 });
      text(ctx, 'NO CLUBBING THE WINDMILL', W / 2, 120, 19, '#c8f0c8', { max: W - 30 });
    },
  });
}

// ---------------------------------------------------------------------------- the gondola

function buildGondola(C) {
  const { x: X, z: Z, ex, ez } = GONDOLA, len = Math.hypot(ex - X, ez - Z), ux = (ex - X) / len, uz = (ez - Z) / len, yaw = Math.atan2(ux, uz);
  const { s, g } = tower(C, 'gondola-station', { x: X, z: Z + 2, w: 26, d: 18, nx: 4, nz: 3, levels: 2, levelH: 5, style: STYLE.GLASS, color: 0x5a8aa0, hp: 17 }, { climbable: false, collapseFrac: 0.5 });
  crown(C, g, 0xf4f8fc, { size: 0.9 });
  ribs(C, g, 0xf4f8fc, { from: 0, w: 0.6, out: 0.7 });
  for (let i = 0; i < 4; i++) C.sys.trim('box', { x: g.at(i, 1, 1).x, y: 11.6, z: Z + 2, rx: 0.14, sx: g.sx + 0.05, sy: 1, sz: 25, color: 0xe04a3a, cell: g.at(i, 1, 1) });
  const rect = C.atlas.rect(384, 64, (ctx, W, H) => { board(ctx, W, H, '#12304a', '#ffffff', 4); text(ctx, 'TREETOP GONDOLA', W / 2, H / 2 + 2, 46, '#ffffff', { max: W - 24 }); });
  wallSign(C, s, faceCells(g, '+z', 1, 1), rect, { x: X, y: 7.4, z: Z + 11.6, w: 22, h: 3.6, color: 0x9ad0ff });
  C.painter.glow(X, Z + 16, 18, 0xa8d8ff, 0.5);
  // pylons up the hill, each standing on whatever the ground does there
  const tops = [[X, GONDOLA.y + 2, Z - 6]], m = new Geo(true), N = 6;
  for (let i = 1; i <= N; i++) {
    const t = i / N, x = X + (ex - X) * t, z = Z + (ez - Z) * t, y = land(x, z), h = i === N ? 12 : 22;
    m.cyl(0.8, 1.4, h, 8, 0xc8ccd4, { x, y: y + h / 2, z });
    m.box(9, 0.9, 1.6, 0xd8dce4, { x, y: y + h, z, ry: yaw });
    for (const o of [-3.6, 3.6]) m.box(0.8, 0.8, 4.4, 0x3a3e48, { x: x + uz * o, y: y + h + 0.6, z: z - ux * o, ry: yaw });
    tops.push([x, y + h + 0.8, z]);
  }
  { const [x, y, z] = tops[N]; m.box(20, 9, 14, 0x9a6238, { x: x + ux * 8, y: y - 9, z: z + uz * 8, ry: yaw }); m.box(23, 1.4, 17, 0xf2f7ff, { x: x + ux * 8, y: y - 4, z: z + uz * 8, ry: yaw }); m.box(16, 3, 14.6, 0x20242c, { x: x + ux * 8, y: y - 9, z: z + uz * 8, ry: yaw, glow: 0xffd090, k: C.night ? 1.6 : 0.2 }); }
  for (let i = 0; i < N; i++) for (const o of [-3.6, 3.6]) m.beam(tops[i][0] + uz * o, tops[i][1], tops[i][2] - ux * o, tops[i + 1][0] + uz * o, tops[i + 1][1], tops[i + 1][2] - ux * o, 0.26, 0x2a2c34);
  glowMesh(C, m.build());

  const cab = new Geo(true);
  cab.box(3.4, 3, 2.8, 0xffffff, { y: -4.6 });
  cab.box(3.5, 1.5, 2.9, 0x16202c, { y: -4.2, glow: 0xffd8a0, k: C.night ? 1.1 : 0.12 });
  cab.box(3.7, 0.4, 3.1, 0xf4f4f4, { y: -3 });
  cab.box(0.24, 3, 0.24, 0x3a3e48, { y: -1.5 });
  const geo = cab.build(), n = C.low ? 10 : 18, mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.1 });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aGlow;\nvarying vec3 vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGlow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vGlow;');
  };
  mat.customProgramCacheKey = () => 'tahoe-cabin';
  const mesh = new THREE.InstancedMesh(geo, mat, n), M = new THREE.Matrix4(), Q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)), P = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), none = new THREE.Vector3(0, 0, 0);
  const cols = [0xe04a3a, 0xffc83a, 0x2f9fe8, 0x24b0a0].map((c) => new THREE.Color(c));
  for (let i = 0; i < n; i++) mesh.setColorAt(i, cols[i % 4]);
  mesh.frustumCulled = false;
  C.group.add(mesh);
  C.disposables.push(geo, mat, mesh);
  const line = { on: true, s: 0, fallen: new Uint8Array(n) };
  const place = () => {
    for (let i = 0; i < n; i++) {
      const u = ((i / n + line.s) % 1) * 2, t = (u < 1 ? u : 2 - u) * N, j = Math.min(N - 1, Math.floor(t)), f = t - j, o = u < 1 ? 3.6 : -3.6;
      const a = tops[j], b = tops[j + 1];
      P.set(a[0] + (b[0] - a[0]) * f + uz * o, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f - ux * o);
      M.compose(P, Q, line.fallen[i] ? none : one);
      mesh.setMatrixAt(i, M);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
  place();
  C.anims.push((dt) => {
    if (!line.on || !dt) return;
    line.s = (line.s + dt * 0.011) % 1;
    place();
  });
  C.sys.watch(s, s.cells, 0.55, () => {
    line.on = false;
    C.bus?.emit('news', { type: 'gondola', position: new THREE.Vector3(X, 8, Z), value: 400 });
  });
  /** Cabins low enough to swat fall off the cable. */
  return (center, radius) => {
    let score = 0;
    for (let i = 0; i < n; i++) {
      if (line.fallen[i]) continue;
      mesh.getMatrixAt(i, M);
      P.setFromMatrixPosition(M);
      P.y -= 4;
      if (P.distanceToSquared(center) > (radius + 3) ** 2) continue;
      line.fallen[i] = 1;
      score += 150;
      C.fx.debris(P.clone(), { count: 14, color: cols[i % 4].getHex(), size: 1.1, speed: 1.3 });
      C.fx.glass(P.clone(), 16);
      for (let q = 0; q < 6; q++) C.chunks.spawn(P.x, P.y, P.z, (C.rand() - 0.5) * 26, 4 + C.rand() * 12, (C.rand() - 0.5) * 26, cols[i % 4], 1.1, 3);
    }
    if (score) place();
    return score;
  };
}

// ---------------------------------------------------------------------------- the paddlewheeler

function boatName(C) {
  const [cv, g] = makeCanvas(512, 64);
  g.fillStyle = '#fbf4e4';
  g.fillRect(0, 0, 512, 64);
  text(g, 'M.S. DOGGY PADDLE', 256, 34, 50, '#b8281c', { max: 490, font: 'Georgia, serif', weight: 'bold' });
  const t = canvasTexture(cv);
  C.disposables.push(t);
  return t;
}

/** The M.S. Doggy Paddle: she sails a loop of the bay until somebody treads on her. */
function buildBoat(C) {
  const white = 0xfbf6ea, red = 0xc22c20, gold = 0xe8b440, dark = 0x2a2c34, lit = C.night ? 1.5 : 0.22, fine = !C.low;
  const h = new Geo(true), L = 42;
  // hull: a box with a pointed bow, red below and white above
  const hull = new THREE.Shape();
  hull.moveTo(-L / 2, -5.4); hull.lineTo(L / 2 - 10, -5.4); hull.quadraticCurveTo(L / 2 - 2, -4, L / 2 + 2, 0); hull.quadraticCurveTo(L / 2 - 2, 4, L / 2 - 10, 5.4); hull.lineTo(-L / 2, 5.4);
  const slab = (y, t, col, k = 1, o = {}) => h.add(new THREE.ExtrudeGeometry(hull, { depth: t, bevelEnabled: false, curveSegments: 6 }).rotateX(-Math.PI / 2), col, { y, sx: k, sz: k, ...o });
  slab(-1.6, 1.7, red);
  slab(0.1, 1.4, white);
  slab(1.5, 0.3, 0x2f5fa8, 1.012);
  slab(1.8, 0.24, 0xb98a58, 1.0);
  const deck = (y, x0, x1, w, hh) => {
    const cx = (x0 + x1) / 2, l = x1 - x0;
    h.box(l, hh, w, white, { x: cx, y: y + hh / 2 });
    h.box(l - 1.6, hh * 0.46, w + 0.1, 0x1c242e, { x: cx, y: y + hh * 0.55, glow: 0xffd090, k: lit });
    const n = Math.round(l / 2);
    for (let i = 0; i <= n; i++) h.box(0.4, hh, w + 0.24, white, { x: x0 + (i / n) * l, y: y + hh / 2 });
    h.box(l + 3.4, 0.36, w + 3, white, { x: cx, y: y + hh + 0.18 });
    h.box(l + 3.5, 0.16, w + 3.1, red, { x: cx, y: y + hh + 0.02 });
    if (!fine) return;
    for (const s of [-1, 1]) {
      const z = s * (w / 2 + 1.35), m = Math.round(l / 3);
      for (let i = 0; i <= m; i++) h.cyl(0.13, 0.13, hh, 6, white, { x: x0 - 0.8 + (i / m) * (l + 1.6), y: y + hh / 2, z });
      for (const q of [0.45, 0.95]) h.box(l + 1.6, 0.12, 0.12, q > 0.6 ? gold : white, { x: cx, y: y + q, z });
      for (let i = 0; i < m * 2; i++) h.sphere(0.2, 6, 4, 0xfff0c8, { x: x0 - 1 + (i / (m * 2 - 1)) * (l + 2), y: y + hh - 0.1, z: s * (w / 2 + 1.55), glow: 0xffd080, k: C.night ? 3 : 0.5 });
    }
  };
  deck(2, -15, 13, 8, 3.2);
  deck(5.7, -13, 10, 6.8, 3);
  deck(9.1, -4, 6, 4.4, 2.6);
  for (const s of [-1, 1]) { // twin stacks with flared crowns
    h.cyl(0.62, 0.7, 11, 12, dark, { x: 9, y: 12.4, z: s * 2.3 });
    h.cyl(1.2, 0.66, 1.3, 12, gold, { x: 9, y: 18.2, z: s * 2.3 });
    h.cyl(0.74, 0.74, 0.5, 12, red, { x: 9, y: 14.6, z: s * 2.3 });
  }
  h.box(0.2, 0.2, 4.6, dark, { x: 9, y: 16.4 });
  h.cyl(0.1, 0.12, 8, 6, white, { x: 18, y: 5.6 });
  h.box(3, 1.7, 0.1, 0x2fc0b0, { x: 16.4, y: 8.6 });
  h.box(0.1, 3, 0.1, white, { x: -14, y: 11 });
  // guards that carry the wheel
  for (const s of [-1, 1]) h.beam(-L / 2 + 1, 2.4, s * 5, -L / 2 - 6, 2.4, s * 5, 0.8, red);
  const root = new THREE.Group(), body = glowMesh(C, h.build(), { shadow: true });
  root.add(body);
  const w = new Geo(true), R = 5.2;
  for (const s of [-4, 0, 4]) {
    w.torus(R, 0.22, 6, fine ? 28 : 16, red, { z: s });
    w.torus(R * 0.55, 0.16, 5, fine ? 22 : 12, red, { z: s });
    for (let i = 0; i < 6; i++) w.box(0.28, R * 2, 0.28, red, { z: s, rz: (i / 12) * Math.PI * 2 });
  }
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; w.box(1.5, 0.2, 9, i % 2 ? 0xe04a34 : 0xf4c8a8, { x: Math.cos(a) * (R - 0.2), y: Math.sin(a) * (R - 0.2), rz: a }); }
  w.cyl(0.5, 0.5, 10.4, 10, gold, { rx: Math.PI / 2 });
  const wheel = glowMesh(C, w.build(), { shadow: true });
  wheel.position.set(-L / 2 - 6, 2.4, 0);
  root.add(wheel);
  const tex = boatName(C), plate = new THREE.PlaneGeometry(17, 1.9), pm = new THREE.MeshBasicMaterial({ map: tex });
  C.disposables.push(plate, pm);
  for (const s of [-1, 1]) { const q = new THREE.Mesh(plate, pm); q.position.set(-1, 9.6, s * 5.05); if (s < 0) q.rotation.y = Math.PI; root.add(q); }
  // the wake: a painted V behind her
  const [wc, wg] = makeCanvas(128, 256), grad = wg.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, 'rgba(255,255,255,0.75)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  wg.strokeStyle = wg.fillStyle = grad;
  wg.lineWidth = 9;
  for (const s of [-1, 1]) { wg.beginPath(); wg.moveTo(64 + s * 14, 0); wg.lineTo(64 + s * 56, 256); wg.stroke(); }
  for (let i = 0, r = rng(4); i < 240; i++) { const y = r() * r() * 250; wg.beginPath(); wg.ellipse(64 + (r() - 0.5) * (30 + y * 0.12), y, 1 + r() * 4, 1 + r() * 4, r() * 3, 0, 7); wg.fill(); }
  const wt = canvasTexture(wc), wake = new THREE.Mesh(new THREE.PlaneGeometry(30, 56).rotateX(-Math.PI / 2).rotateY(Math.PI / 2), new THREE.MeshBasicMaterial({ map: wt, transparent: true, depthWrite: false, color: C.night ? 0x5a7090 : 0xffffff, opacity: 0.8 }));
  wake.geometry.rotateY(Math.PI);
  C.disposables.push(wt, wake.geometry, wake.material);
  wake.position.set(-L / 2 - 34, 0.42, 0);
  wake.renderOrder = 2;
  root.add(wake);
  C.group.add(root);

  const boat = { a: 2.3, v: 0, hp: 150, state: 0, t: 0 }, pos = root.position, CX = -24, CZ = -180, RX = 82, RZ = 32, p = new THREE.Vector3();
  const put = (t) => {
    const x = CX + Math.cos(boat.a) * RX, z = CZ + Math.sin(boat.a) * RZ;
    pos.set(x, WATER + 0.2 + Math.sin(t * 0.8) * 0.16, z);
    root.rotation.y = Math.atan2(-Math.cos(boat.a) * RZ, -Math.sin(boat.a) * RX);
  };
  put(0);
  C.anims.push((dt, t, camera, focus) => {
    if (boat.state === 2) return;
    if (boat.state === 1) { // going down by the stern
      boat.t += dt;
      const k = boat.t;
      root.rotation.z = Math.min(0.5, k * 0.16);
      root.rotation.x = Math.min(0.32, k * 0.1);
      pos.y = WATER + 0.2 - k * k * 0.42;
      if (k > 7.2) { boat.state = 2; root.visible = false; }
      return;
    }
    // she stops for monsters in the channel
    let target = 7.5;
    const cs = Math.cos(root.rotation.y), sn = Math.sin(root.rotation.y);
    if (focus) for (const f of focus) {
      if (!f) continue;
      const dx = f.x - pos.x, dz = f.z - pos.z, along = dx * cs - dz * sn, across = Math.abs(dx * sn + dz * cs);
      if (along > 0 && along < 52 && across < 15) target = 0;
    }
    boat.v += (target - boat.v) * Math.min(1, dt * 0.8);
    boat.a += (boat.v * dt) / Math.hypot(Math.sin(boat.a) * RX, Math.cos(boat.a) * RZ);
    wheel.rotation.z -= (boat.v * dt) / R * 1.6;
    wake.material.opacity = Math.min(0.8, boat.v * 0.12);
    put(t);
  });
  boat.hit = (center, radius, power, dir, who) => {
    if (boat.state) return 0;
    // distance to the keel line, a little above the water
    const cs = Math.cos(root.rotation.y), sn = Math.sin(root.rotation.y), dx = center.x - pos.x, dz = center.z - pos.z;
    const u = clamp(dx * cs - dz * sn, -L / 2 - 8, L / 2), y = clamp(center.y - pos.y, 0, 13), d = Math.hypot(dx - u * cs, center.y - pos.y - y, dz + u * sn) - 5.5;
    if (d > radius) return 0;
    boat.hp -= power * (1 - 0.5 * clamp(d / Math.max(radius, 0.1), 0, 1));
    p.set(pos.x + u * cs, pos.y + y, pos.z - u * sn);
    C.fx.debris(p.clone(), { count: 16, color: white, size: 1.1, speed: 1.4 });
    C.fx.glass(p.clone(), 16);
    if (boat.hp > 0) return 60;
    boat.state = 1;
    wake.visible = false;
    for (let i = -1; i <= 1; i++) {
      p.set(pos.x + cs * i * 13, pos.y + 6, pos.z - sn * i * 13);
      C.fx.explosion(p.clone(), 1.5);
      C.fx.splash(p.clone().setY(WATER), 2.4);
      for (let q = 0; q < 10; q++) C.chunks.spawn(p.x, p.y, p.z, (C.rand() - 0.5) * 46, 14 + C.rand() * 26, (C.rand() - 0.5) * 46, new THREE.Color(q % 3 ? white : red), 1.6, 4);
    }
    C.fx.smoke(pos.clone(), 2.6, 7);
    C.bus?.emit('news', { type: 'boat', who, position: pos.clone(), value: 1500 });
    C.bus?.emit('prop:destroy', { position: pos.clone(), type: 'bus' });
    return 1500;
  };
  return boat;
}

// ---------------------------------------------------------------------------- beyond the arena

const RUNS = [[-2.28, 0.085, 0.4], [-2.62, 0.07, 1.7], [-1.92, 0.075, 3.1], [-3.0, 0.06, 4.4]];

/** How far onto a ski run a point of the peak is: 1 in the middle, 0 in the trees. */
function piste(x, z) {
  const dx = x - PEAK.x, dz = z - PEAK.z, d = Math.hypot(dx, dz);
  if (d > PEAK.r * 0.86) return 0;
  const a = Math.atan2(dz, dx); // -PI..PI, PI points west
  let k = 0;
  for (const [at, w, ph] of RUNS) {
    let q = Math.abs(a - (at + Math.PI * 2 * (at < -Math.PI ? 1 : 0)) - 0.07 * Math.sin(d * 0.045 + ph));
    q = Math.min(q, Math.abs(q - Math.PI * 2));
    k = Math.max(k, 1 - smooth(w * 0.7, w * 1.15, q));
  }
  // runs mirrored on the side that looks at the lake road
  for (const at of [2.74, 2.4, 3.02, 2.12, 1.86]) k = Math.max(k, 1 - smooth(0.055, 0.1, Math.abs(a - at - 0.08 * Math.sin(d * 0.04 + at * 5))));
  return k;
}

function farLand(C) {
  const xs = samples(-900, 900, 22, [-320, 320, -319, 319]), zs = samples(-900, 900, 22, [-320, 320, -319, 319]);
  const pos = [], col = [], idx = [], c = new THREE.Color(), k = C.night ? 0.62 : 1;
  const wood = new THREE.Color(0x3f5a34), dry = new THREE.Color(0x7c7a4a), snow = new THREE.Color(C.night ? 0xe4ecff : 0xb4c4da), rock = new THREE.Color(0x8a8478), sand = new THREE.Color(0xd8cca0), bed = new THREE.Color(0x1f6a86);
  for (const z of zs) for (const x of xs) {
    const inside = Math.abs(x) < 318.5 && Math.abs(z) < 318.5, d = landDist(x, z), y = inside ? -12 : d < -20 ? -14 : land(x, z);
    pos.push(x, y, z);
    if (d < 0) c.copy(bed); else if (d < 8) c.copy(sand); else c.copy(wood).lerp(dry, 0.3 + 0.3 * Math.sin(x * 0.05) * Math.sin(z * 0.043));
    if (d > 8) {
      c.lerp(rock, smooth(90, 160, y) * 0.5).lerp(snow, Math.max(piste(x, z) * smooth(6, 20, y), smooth(120, 185, y + 18 * Math.sin(x * 0.06) * Math.cos(z * 0.05))));
    }
    col.push(c.r * k, c.g * k, c.b * k);
  }
  for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < xs.length - 1; i++) {
    if (xs[i] >= -319 && xs[i + 1] <= 319 && zs[j] >= -319 && zs[j + 1] <= 319) continue;
    const a = j * xs.length + i, b = a + 1, q = a + xs.length;
    idx.push(a, q, b, b, q, q + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), mesh = new THREE.Mesh(geo, mat);
  C.group.add(mesh);
  C.disposables.push(geo, mat);

  // a finer coat for the peak, so the runs have clean edges
  if (!C.low) {
    const n = 110, g2 = new THREE.PlaneGeometry(PEAK.r * 2, PEAK.r * 2, n, n).rotateX(-Math.PI / 2), p = g2.attributes.position, cc = new Float32Array(p.count * 3), keep = [];
    const ok = new Uint8Array(p.count);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) + PEAK.x, z = p.getZ(i) + PEAK.z, d = landDist(x, z), y = land(x, z);
      ok[i] = d > 14 && Math.hypot(x - PEAK.x, z - PEAK.z) < PEAK.r * 0.95 && !(Math.abs(x) < 316 && Math.abs(z) < 316) ? 1 : 0;
      p.setXYZ(i, x, y + 0.9, z);
      c.copy(wood).lerp(dry, 0.25).lerp(rock, smooth(90, 160, y) * 0.5).lerp(snow, Math.max(piste(x, z) * smooth(6, 20, y), smooth(120, 185, y + 18 * Math.sin(x * 0.06) * Math.cos(z * 0.05))));
      cc.set([c.r * k, c.g * k, c.b * k], i * 3);
    }
    const ix = g2.index.array;
    for (let i = 0; i < ix.length; i += 3) if (ok[ix[i]] && ok[ix[i + 1]] && ok[ix[i + 2]]) keep.push(ix[i], ix[i + 1], ix[i + 2]);
    g2.deleteAttribute('uv');
    g2.setAttribute('color', new THREE.BufferAttribute(cc, 3));
    g2.setIndex(keep);
    g2.computeVertexNormals();
    C.group.add(new THREE.Mesh(g2, mat));
    C.disposables.push(g2);
  }

  // the forest: thousands of small firs in one draw call
  const t = new Geo();
  for (const [r, h, y, shade] of [[4.3, 9, 6.5, 0x2c5a34], [3.4, 8, 11.5, 0x35683c], [2.2, 7.5, 17, 0x447a46]]) t.add(new THREE.ConeGeometry(r, h, 7, 1, true), shade, { y });
  t.add(new THREE.CylinderGeometry(0.5, 0.7, 5, 5, 1, true), 0x5a3c28, { y: 1 });
  const tree = t.build(), n = C.quality === 'high' ? 2600 : C.low ? 700 : 1500, r = rng(71), list = [];
  for (let tries = 0; list.length < n && tries < n * 14; tries++) {
    const near = tries % 4, e = 250 + 180 * r() ** 1.7, q = r() * 2 - 1, side = (r() * 3) | 0;
    const x = near === 1 ? -480 + r() * 330 : near === 2 ? 235 + r() * 380 : near === 3 ? (side === 0 ? -e : side === 1 ? e : q * 420) : -640 + r() * 1280;
    const z = near === 1 ? -400 + r() * 280 : near === 2 ? -640 + r() * 700 : near === 3 ? (side === 2 ? e : -100 + (q + 1) * 260) : -200 + r() * 800;
    if (Math.max(Math.abs(x), Math.abs(z)) < 247) continue;
    const d = landDist(x, z);
    if (d < 7 || piste(x, z) > 0.12 && land(x, z) > 8) continue;
    const y = land(x, z);
    if (y > 170) continue;
    // keep the gondola's lane clear
    const { x: gx, z: gz, ex, ez } = GONDOLA, L2 = (ex - gx) ** 2 + (ez - gz) ** 2, u = ((x - gx) * (ex - gx) + (z - gz) * (ez - gz)) / L2;
    if (u > -0.05 && u < 1.05 && Math.hypot(x - gx - u * (ex - gx), z - gz - u * (ez - gz)) < 12) continue;
    if (Math.max(Math.abs(x), Math.abs(z)) < 335 && (Math.abs(z) < 24 || Math.abs(z - 126) < 16) || (z > 0 && z < 335 && (Math.abs(x + 84) < 15 || Math.abs(x - 160) < 16))) continue;
    list.push([x, y, z]);
  }
  const forest = new THREE.InstancedMesh(tree, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }), list.length), M = new THREE.Matrix4();
  list.forEach(([x, y, z], i) => {
    const s = 0.7 + r() * 0.75;
    M.makeRotationY(r() * 6).scale(new THREE.Vector3(s, s * (0.9 + r() * 0.35), s)).setPosition(x, y - 1, z);
    forest.setMatrixAt(i, M);
    forest.setColorAt(i, c.setHSL(0.17 + r() * 0.2, 0.1 + r() * 0.35, (0.55 + r() * 0.42) * (C.night ? 0.8 : 1)));
  });
  forest.computeBoundingSphere();
  forest.name = 'tahoe-forest';
  C.group.add(forest);
  C.disposables.push(tree, forest.material, forest);
}

function farScene(C) {
  // lights and roofs of the towns round the lake, and a few sails out in the blue
  const g = new Geo(true), r = rng(33), k = C.night ? 2.2 : 0;
  for (let i = 0; i < 46; i++) {
    const west = i % 2, z = west ? -500 + r() * 160 : -640 + r() * 380, x = west ? -456 - r() * 40 : 300 + r() * 40, y = Math.max(1, land(x, z));
    if (landDist(x, z) < 6 || y > 34) continue;
    const w = 8 + r() * 6;
    g.box(w, 6, 9, 0x9a6a44, { x, y: y + 2, z, ry: r() * 3 });
    g.box(w + 2, 1.6, 11, C.night ? 0x3a4a58 : 0x6a5244, { x, y: y + 5.6, z });
    g.box(w * 0.6, 1.8, 9.4, 0x2a2c34, { x, y: y + 2.6, z, glow: 0xffc070, k });
  }
  // a granite lighthouse on the bay's headland
  { const x = -222, z = -290, y = land(x, z); g.cyl(2, 3, 16, 10, 0xe8e2d4, { x, y: y + 8, z }); g.cyl(2.6, 2.6, 0.8, 10, 0xb03a28, { x, y: y + 16.2, z }); g.cyl(1.5, 1.5, 2.6, 8, 0xfff0c0, { x, y: y + 17.8, z, glow: 0xffe090, k: C.night ? 5 : 1 }); g.cone(2.2, 2.2, 10, 0xb03a28, { x, y: y + 20.2, z }); }
  glowMesh(C, g.build());

  const s = new Geo(true);
  s.add(new THREE.SphereGeometry(1, 10, 6, 0, 6.3, Math.PI / 2, Math.PI / 2), 0xffffff, { sx: 5.6, sy: 2, sz: 2, y: 1 });
  s.beam(0, 1, 0, 0, 16, 0, 0.3, 0xe8e0d0);
  s.cone(4, 12.5, 3, 0xffffff, { x: 0.8, y: 8.6, sz: 0.06, glow: 0xffffff, k: C.night ? 0.02 : 0.16 });
  const geo = s.build(), sails = [];
  [[60, -300], [140, -400], [-70, -420], [-10, -520], [200, -520], [-300, -520]].forEach(([x, z], i) => {
    const m = i ? new THREE.Mesh(geo, sails[0].material) : glowMesh(C, geo);
    if (i) C.group.add(m);
    m.position.set(x, WATER, z);
    m.scale.setScalar(1.25);
    sails.push(m);
  });
  C.anims.push((dt, t) => {
    for (let i = 0; i < sails.length; i++) {
      const m = sails[i], a = t * 0.03 + i * 1.3;
      m.position.x += Math.cos(a) * dt * 2;
      m.position.z += Math.sin(a) * dt * 0.8;
      m.rotation.y = -a;
      m.rotation.z = 0.08 + Math.sin(t * 0.8 + i) * 0.04;
    }
  });
}

/** The lake itself: glass-clear over the sand, turquoise, then the famous blue. */
function buildLake(C) {
  const night = C.night, mat = waterMaterial(C.U, {
    deep: night ? 0x05142e : 0x0b4f9e, shallow: night ? 0x0f4a5c : 0x3fd6d2, opacity: 0.98, quality: C.quality, flow: [0.5, 0.35], chop: 0.5, reflect: night ? 1 : 0.8,
    lights: night ? [[74, 14, -98, 0xa07018], [132, 14, -98, 0xa03080], [194, 40, -72, 0x189080], [104, 6, -196, 0x806030], [-50, 6, -118, 0x806030], [-218, 10, -56, 0x805020], [-150, 12, -186, 0x804818], [74, 60, -98, 0x18708a]] : [],
  });
  // distance to the nearest land, baked once: colour, clearness and foam all follow the real shore
  const N = 384, HALF = 760, data = new Uint16Array(N * N), half = THREE.DataUtils.toHalfFloat;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) data[j * N + i] = half(clamp(-landDist(((i + 0.5) / N) * 2 * HALF - HALF, ((j + 0.5) / N) * 2 * HALF - HALF) - 6, -40, 400));
  const map = new THREE.DataTexture(data, N, N, THREE.RedFormat, THREE.HalfFloatType);
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  C.disposables.push(map);
  mat.uniforms.uShoreMap = { value: map };
  mat.uniforms.uMidCol = { value: new THREE.Color(night ? 0x0a3350 : 0x1592cc) };
  mat.uniforms.uLapis = { value: new THREE.Color(night ? 0x030b20 : 0x083a86) };
  mat.transparent = true;
  mat.fragmentShader = mat.fragmentShader
    .replace('varying vec3 vW;', 'varying vec3 vW;\nuniform sampler2D uShoreMap;\nuniform vec3 uMidCol, uLapis;')
    .replace('land = max(land, 0.0);', `land = max(min(land, texture2D(uShoreMap, p / ${(HALF * 2).toFixed(1)} + 0.5).r), 0.0);`)
    .replace(/vec3 body = mix\(uShallow[^;]*;/, `float gone = land + (a.a - 0.5) * 9.0;
        vec3 body = mix(uShallow, uMidCol, smoothstep(5.0, 40.0, gone));
        body = mix(body, uDeep, smoothstep(34.0, 85.0, gone));
        body = mix(body, uLapis, smoothstep(90.0, 260.0, gone));`)
    .replace(/uOpacity\);(?=\s*#include <tonemapping_fragment>)/, 'clamp(max(mix(0.16, uOpacity, smoothstep(0.0, 46.0, land)), max(fres * 1.1, clamp(foam, 0.0, 0.8))) * smoothstep(-0.2, 3.5, land + (a.a - 0.5) * 2.0), 0.0, 1.0));');
  const water = waterMesh(-900, -900, 900, -40, WATER, mat);
  C.group.add(water);
  C.disposables.push(water.geometry, mat);
  return { water, mat };
}

// ---------------------------------------------------------------------------- the storm

/** Seconds of fighting: clear, build, hold, ease, clear again. */
const STORM = { wait: 26, build: 20, hold: 34, ease: 16, rest: 60 };

/** 0 = clear .. 1 = full storm, as a pure function of the fight clock (so frozen or jumping clocks are fine). */
function stormAt(clock) {
  const { wait, build, hold, ease, rest } = STORM;
  let t = clock - wait;
  if (t <= 0) return 0;
  t %= build + hold + ease + rest;
  if (t < build) return smooth(0, build, t);
  if (t < build + hold) return 1;
  return 1 - smooth(build + hold, build + hold + ease, t);
}

function createStorm(C, theme) {
  const night = C.night, scene = C.scene;
  const S = { clock: 0, k: 0, shown: -1, count: 0, veil: null, flakes: [], cloud: null, sun: null, hemi: null, uStorm: { value: 0 } };
  const calm = new THREE.Color(theme.fog[0]), grey = new THREE.Color(night ? 0x27324a : 0xb9c6d4);
  const FAR = [theme.fog[1], theme.fog[2]], CLOSE = [night ? 70 : 55, night ? 520 : 470];
  const glint = new THREE.Color(theme.glint), dull = glint.clone().multiplyScalar(0.12);
  let sun0 = 0, look0 = null;

  S.weather = (w) => {
    // three layers of snow, faded in one after the other
    const flake = night ? 0xc4d2f0 : 0xffffff;
    for (const [hi, md, lo, o] of [
      [2600, 1200, 420, { box: [230, 130, 230], fall: 13, drift: 21, size: 0.6, color: flake }],
      [2600, 1100, 380, { box: [190, 110, 190], fall: 17, drift: 34, size: 0.5, color: flake }],
      [900, 420, 0, { box: [120, 80, 120], fall: 15, drift: 42, size: 0.85, color: flake }],
    ]) { const m = w.motes(w.pick(hi, md, lo), o); if (m) S.flakes.push(m); }
    S.cloud = w.mist(w.pick(54, 26, 0), { color: night ? 0x46546e : 0xdfe8f0, sun: night ? 0x5a6a88 : 0xf4f8fc, opacity: 0, y: 12, w: 150, h: 40, speed: 24 });
    // a dome of cloud in front of the sky and the far peaks, which take no fog of their own
    S.veil = w.add(new THREE.SphereGeometry(600, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.62), {
      uniforms: { uK: { value: 0 }, uCol: { value: grey } }, side: THREE.BackSide, order: 3,
      vertexShader: `varying vec3 vP; void main() { vP = position; vec3 p = position + vec3(cameraPosition.x, 0.0, cameraPosition.z); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `uniform float uK, uTime; uniform vec3 uCol; varying vec3 vP;
      void main() {
        float h = clamp(vP.y / 600.0, 0.0, 1.0);
        vec3 d = normalize(vP);
        float roll = sin(d.x * 7.0 + uTime * 0.21 + sin(d.z * 9.0 - uTime * 0.13) * 1.4) * sin(d.y * 13.0 + d.z * 5.0 - uTime * 0.17);
        float a = clamp(uK * 1.35 - h * 0.35 + roll * 0.12 * (1.0 - uK), 0.0, 1.0) * smoothstep(0.0, 0.05, uK);
        gl_FragColor = vec4(uCol * (0.94 + 0.05 * roll - 0.16 * h), a * 0.985);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    });
    S.veil.visible = false;
    // the ground whitens too: one more line at the end of its shader's colour stage
    const ground = C.group.getObjectByName('world-ground');
    if (ground) {
      const m = ground.material, before = m.onBeforeCompile, key = m.customProgramCacheKey?.bind(m);
      m.onBeforeCompile = (sh, renderer) => {
        before?.call(m, sh, renderer);
        sh.uniforms.uStorm = S.uStorm;
        if (!sh.vertexShader.includes('varying vec3 vStormP')) sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vStormP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvStormP = position;');
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vStormP;\nuniform float uStorm;\nfloat stN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec4 h = fract(sin(vec4(dot(i, vec2(12.9, 78.2)), dot(i + vec2(1, 0), vec2(12.9, 78.2)), dot(i + vec2(0, 1), vec2(12.9, 78.2)), dot(i + 1.0, vec2(12.9, 78.2)))) * 43758.5); return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }')
          .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n{ float n = stN(vStormP.xz * 0.09) * 0.6 + stN(vStormP.xz * 0.31) * 0.3 + stN(vStormP.xz * 1.3) * 0.1; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.84, 0.92), smoothstep(1.0 - uStorm * 0.72, 1.24 - uStorm * 0.72, n + 0.28) * step(-1.0, vStormP.y) * 0.85); }`);
        // the city's own ground swaps that chunk out: fall back to the metal stage
        if (!sh.fragmentShader.includes('stN(vStormP')) sh.fragmentShader = sh.fragmentShader.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.84, 0.92), uStorm * 0.5);');
      };
      m.customProgramCacheKey = () => `${key ? key() : ''}-tahoe`;
    }
  };

  function show() {
    const k = S.k;
    if (k === S.shown) return;
    if (!look0) {
      look0 = true;
      C.group.traverse((o) => { if (o.isDirectionalLight && o.castShadow) S.sun = o; });
      sun0 = S.sun?.intensity ?? 0;
    }
    S.shown = k;
    const f = scene.fog;
    if (f?.isFog) {
      // the haze closes in fastest at the start, so the build-up reads from the first flakes
      const q = 1 - (1 - k) ** 2.2;
      f.near = lerp(FAR[0], CLOSE[0], q);
      f.far = lerp(FAR[1], CLOSE[1], q);
      f.color.copy(calm).lerp(grey, Math.min(1, k * 1.6));
    }
    if (S.sun) S.sun.intensity = sun0 * (1 - 0.62 * k);
    C.U.uSunColor.value.copy(glint).lerp(dull, k);
    C.U.uSnow.value = k * 0.8;
    S.uStorm.value = k;
    if (S.veil) { S.veil.visible = k > 0.001; S.veil.material.uniforms.uK.value = k; }
    if (S.cloud) { S.cloud.visible = k > 0.001; S.cloud.material.uniforms.uM.value.w = 0.55 * k; }
    for (let i = 0; i < S.flakes.length; i++) {
      const m = S.flakes[i], part = clamp(k * 1.8 - i * 0.35, 0, 1), n = m.geometry.attributes.position.count;
      m.visible = part > 0;
      m.geometry.setDrawRange(0, Math.floor(n * part));
    }
  }

  const NEWS = { type: 'storm', position: new THREE.Vector3(0, 40, -120), value: 0 };
  S.play = (dt) => {
    if (!(dt > 0)) return;
    const cycle = STORM.build + STORM.hold + STORM.ease + STORM.rest, before = S.clock;
    S.clock += dt;
    const n = (t) => (t <= STORM.wait ? 0 : Math.floor((t - STORM.wait) / cycle) + 1);
    if (n(S.clock) > n(before)) { S.count++; C.bus?.emit('news', NEWS); }
    S.k = stormAt(S.clock);
  };
  S.show = show;
  return S;
}

// ---------------------------------------------------------------------------- the level

export function buildTahoe(C) {
  C.groundStatic = land;
  const night = C.night, P = C.painter;
  lakeProps(C);
  paint(P, night);

  buildCasinos(C);
  buildStatue(C);
  buildSigns(C);
  buildShore(C);
  buildTeaHouse(C);
  buildTown(C);
  buildVillage(C);
  buildGolf(C);
  buildPlaza(C);
  const swat = buildGondola(C);
  const boat = buildBoat(C);

  // --- trees: tall pines round everything, kept off roads, roofs and the ring where the fight starts
  const r = rng(202), taken = [];
  const free = (x, z, gap) => {
    if (landDist(x, z) < 7 && Math.hypot(x - ISLE.x, z - ISLE.z) > ISLE.r) return false;
    if (Math.abs(z) < 23 || Math.abs(z - 126) < 14 || (z > 10 && (Math.abs(x + 84) < 14 || Math.abs(x - 160) < 15))) return false;
    if (Math.abs(x) < 66 && z > -64 && z < 70) return false;
    if (x > -202 && x < -96 && z > 32 && z < 98) return false; // the golf course
    if (x > LINE && z > -64 && z < 72 || (x > 30 && z > 100 && z < 118) || (x > 174 && z > 36 && z < 112)) return false;
    for (const s of C.sys.list) { const a = s.aabb; if (x > a.minX - gap && x < a.maxX + gap && z > a.minZ - gap && z < a.maxZ + gap) return false; }
    for (const [a, b] of taken) if ((a - x) ** 2 + (b - z) ** 2 < 30) return false;
    return true;
  };
  const wanted = C.low ? 90 : 175;
  for (let tries = 0; taken.length < wanted && tries < 4000; tries++) {
    const west = r() < 0.72, x = west ? -236 + r() * 262 : 30 + r() * 206, z = -72 + r() * 310;
    if (!free(x, z, 4.5)) continue;
    taken.push([x, z]);
    C.props.add(r() < 0.72 ? 'tallpine' : 'pine', x, z, { yaw: r() * 6, color: new THREE.Color().setHSL(0.2 + r() * 0.1, 0.12, 0.82 + r() * 0.16) });
  }
  for (const [x, z] of [[-150, -204], [-160, -180], [-140, -178], [-163, -196], [-137, -198]]) C.props.add('pine', x, z, { yaw: r() * 6 });
  // the framing pines either side of the fight, and an avenue in front of the casinos
  for (const [x, z] of [[-68, -30], [-66, 30], [-68, 60], [-56, -60], [-60, 40], [38, 74]]) C.props.add('tallpine', x, z, { yaw: r() * 6 });
  for (let x = 46; x < 176; x += 18) if (Math.abs(x - 74) > 13 && Math.abs(x - 132) > 13) C.props.add('pine', x, -23, { yaw: r() * 6 });

  // --- street furniture and traffic
  const posts = [];
  for (let x = -228; x <= 228; x += 26) {
    if (Math.abs(x + 84) < 14 || Math.abs(x - 160) < 14 || Math.abs(x - LINE) < 5) continue;
    posts.push([x, -18.5, -Math.PI / 2], [x + 13, 18.5, Math.PI / 2]);
  }
  for (const z of [40, 66, 92, 150, 176, 202, 228]) posts.push([-95, z, 0], [171.5, z, Math.PI]);
  lamps(C, posts, { kind: 'lamp', radius: 12, alpha: 0.5 });
  lamps(C, [[-8, 40, 0], [-34, 40, 0], [-17, 58, 0], [-30, -60, 0], [26, -62, 0], [48, -30, 0], [104, -30, 0], [160, -34, 0], [70, 30, 0], [126, 30, 0], [54, -126, 0], [86, -126, 0], [122, -126, 0], [154, -126, 0]], { kind: 'globe', radius: 10, alpha: 0.45 });
  for (let i = 0; i < 9; i++) if (C.rand() < 0.75) car(C, -58 + i * 4.6 + 1.3, 104 + (i % 2 ? 8 : 0), i % 2 ? Math.PI : 0);
  for (let i = 0; i < 24; i++) if (C.rand() < 0.62) car(C, 37.3 + i * 4.6, 109 + (i % 2 ? 4 : -2), i % 2 ? Math.PI : 0, undefined);
  for (let i = 0; i < 11; i++) if (C.rand() < 0.7) car(C, 179.3 + i * 4.6, i % 2 ? 47 : 67, i % 2 ? Math.PI : 0);
  car(C, 74, -25.5, Math.PI / 2, 'limo', 0xf4f0e8);
  car(C, 132, -25.5, Math.PI / 2, 'limo', 0x5a2a8a);
  car(C, 88, -40, 0.3, 'taxi');
  car(C, 118, -38, -0.4, 'sports', 0xe03a28);
  car(C, -20, -26, Math.PI / 2, 'pickup', 0x2f6a4a);
  car(C, -50, 30, 0.5, 'pickup', 0xb8402e);
  car(C, 6, 30, -0.7, 'sedan', 0xf4c84a);
  car(C, 210, 100, 0, 'sedan');
  const move = (kind, axis, at, pos, dir, speed, color, from = -300, to = 300) => {
    const p = car(C, axis === 'z' ? at : pos, axis === 'z' ? pos : at, 0, kind, color);
    C.props.drive(p, { axis, at, from, to, dir, speed });
  };
  move('bus', 'x', 7, -140, 1, 14, 0xf2a91c);
  move('pickup', 'x', 7, 60, 1, 18);
  move('sedan', 'x', 7, 200, 1, 17);
  move('taxi', 'x', -7, 120, -1, 18);
  move('sports', 'x', -7, -60, -1, 22, 0x2f9fe8);
  move('sedan', 'x', -7, -220, -1, 17);
  move('pickup', 'x', 130.5, -40, 1, 15);
  move('sedan', 'x', 121.5, 90, -1, 15);
  move('bus', 'z', -88, 180, 1, 12, 0x2f7fd0, 20, 300);
  move('sedan', 'z', 164.5, 60, -1, 15, undefined, 20, 300);

  // glints of the strip on the pavement at the line
  P.glow(LINE, 0, 26, 0xffd8a0, 0.35);
  P.glow(74, -44, 34, 0xffb030, 0.4, 1.3, 0.7);
  P.glow(132, -44, 34, 0xff50c0, 0.4, 1.3, 0.7);
  P.glow(98, 60, 30, 0xff9a40, 0.45, 1.4, 0.7);

  farLand(C);
  farScene(C);
  buildLake(C);
  for (const [x, z, yaw] of SLOTS) C.props.add('slot', x, z, { yaw });

  backdrop(C, []); // hands quality and night level to the shared materials

  // --- the Sierra, snow on top
  const ridges = mountainRing({
    radius: 720, depth: 230, seed: 58, base: -14,
    heightAt: (a) => {
      const north = Math.max(0, -Math.cos(a)), west = Math.max(0, -Math.sin(a));
      return 92 + 78 * north ** 1.5 + 44 * west * north + 26 * Math.sin(a * 5 + 1) * Math.sin(a * 3 + 2) + 14 * Math.sin(a * 11);
    },
    rock: night ? 0x1c2438 : 0x36465e, rockHi: night ? 0x2c3650 : 0x5a6a80, snow: night ? 0x8c9cc8 : 0xaebfd8, snowLine: 62,
    haze: night ? 0x1c2c54 : 0x6c9cc8, hazeAmount: night ? 0.75 : 0.7,
    light: night ? new THREE.Vector3(-0.3, 0.6, 0.4) : new THREE.Vector3(-0.55, 0.6, 0.6), lightColor: night ? 0x6a80b8 : 0xa89c88, ambient: night ? 0.42 : 0.4, hazeHeight: 60,
  });
  C.group.add(ridges);
  C.disposables.push(ridges.geometry, ridges.material);

  const day = {
    night: false, uNight: 0.16,
    skyTop: 0x1256b8, skyMid: 0x3a86d4, skyHor: 0x7db4de, skyLow: 0x6690b4,
    glintDir: new THREE.Vector3(-0.42, 0.84, -0.5), glint: 0xe8d8b8,
    sky: { clouds: { cover: 0.36, lit: 0xdfe8f2, dark: 0x7e9abc, under: 0x9cb6d0 } },
    fog: [0x86b2d6, 460, 2300],
    mist: { dir: new THREE.Vector3(-0.34, 0.3, -0.9), color: 0x9cc4e4, amount: 0.12, density: 0.0009, falloff: 0.04, start: 260, max: 0.28 },
    hemi: [0xb8d8fa, 0x6c7850, 0.92],
    sun: { color: 0xffeccc, intensity: 3.3, dir: new THREE.Vector3(-0.62, 0.72, 0.42) },
    rim: { color: 0xbfe4ff, intensity: 0.9, dir: new THREE.Vector3(0.3, 0.3, -0.9) },
    fill: { color: 0xa8c8ff, intensity: 0.45, dir: new THREE.Vector3(0.75, 0.35, 0.55) },
    points: [], groundLight: 0.12,
    look: {
      sunColor: 0xfff2d8, rays: 0.12, envIntensity: 0.36,
      grade: { lift: [0, 0, 0.004], gamma: [1.0, 1.0, 1.01], gain: [1.02, 1.01, 1.0], saturation: 1.1, contrast: 1.05, vignette: 0.2 },
    },
  };
  const dark = {
    night: true, uNight: 1,
    skyTop: 0x020818, skyMid: 0x0c2250, skyHor: 0x1f4a78, skyLow: 0x0a1830,
    moonDir: new THREE.Vector3(-0.3, 0.4, -0.86), glintDir: new THREE.Vector3(-0.3, 0.4, -0.86), glint: 0x6c84c0,
    sky: { moonSize: 0.055, glowA: 0x284878, glowB: 0x603058, clouds: { cover: 0.36, lit: 0x8ca4d8, dark: 0x0c1830, under: 0x2c3c64 } },
    fog: [0x142848, 340, 1700],
    mist: { dir: new THREE.Vector3(-0.3, 0.1, -0.9), color: 0x2c4c80, amount: 0.5, density: 0.002, falloff: 0.03, start: 130, max: 0.6 },
    hemi: [0x8ca8e0, 0x24303c, 0.95],
    sun: { color: 0xc4d6ff, intensity: 2.1, dir: new THREE.Vector3(-0.5, 0.7, 0.46) },
    rim: { color: 0xffb060, intensity: 1.1, dir: new THREE.Vector3(0.8, 0.3, -0.5) },
    fill: { color: 0x4ca8ff, intensity: 0.7, dir: new THREE.Vector3(-0.86, 0.22, -0.26) },
    points: [[74, 24, -40, 0xffb040, 0.8, 130], [132, 24, -40, 0xff60c8, 0.7, 120], [-20, 18, -50, 0x60d8ff, 0.4, 100]],
    groundLight: 0.72,
    look: {
      sunColor: 0x9cb4ff, rays: 0.25, envIntensity: 0.38,
      grade: { lift: [0, 0.001, 0.006], gamma: [1.0, 1.01, 1.03], gain: [1.0, 1.01, 1.03], saturation: 1.05, contrast: 1.08, vignette: 0.28 },
    },
  };
  const theme = night ? dark : day, storm = createStorm(C, theme);
  C.anims.push(() => storm.show());
  let fight = null; // whoever is fighting here, for headlines
  const nearest = (at) => {
    let best, bd = 1e9;
    for (const f of fight?.fighters ?? []) { const d = f.pos.distanceToSquared(at); if (d < bd) { bd = d; best = f.id; } }
    return best;
  };

  return {
    xs: samples(-GROUND_EXTENT, GROUND_EXTENT, C.low ? 8 : 5),
    zs: samples(-GROUND_EXTENT, GROUND_EXTENT, C.low ? 8 : 5),
    groundHeight: land,
    isWater: (x, z) => land(x, z) < WATER,
    apron: false,
    dispose: () => { fight = null; },
    spawns: [new THREE.Vector3(-36, 0, 2), new THREE.Vector3(36, 0, 2), new THREE.Vector3(0, 0, -34), new THREE.Vector3(0, 0, 44)],
    preview(t, position, target) {
      // out over the bay, along the beach and round to the strip
      const a = Math.sin(t * 0.075) * 0.85 - 0.1, d = 232 + 30 * Math.sin(t * 0.05 + 2);
      position.set(Math.sin(a) * d, 58 + 34 * (0.5 - 0.5 * Math.cos(t * 0.09)), -96 + Math.cos(a) * d);
      target.set(Math.sin(t * 0.045) * 26 + 6, 26, -140);
    },
    theme,
    weather: storm.weather,
    play(dt, match) {
      fight = match ?? fight;
      storm.play(dt);
      storm.show();
    },
    onDamage: (center, radius, power, dir) => boat.hit(center, radius, power, dir, nearest(center)) + swat(center, radius),
  };
}
