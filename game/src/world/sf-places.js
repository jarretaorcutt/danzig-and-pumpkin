// New corners of the AI city: the crooked block of Lombard Street, the data centre, the AI lab, the freeway,
// every billboard's place, the street life, and the fog that rolls in from the Golden Gate.
import * as THREE from 'three';
import { Geo, makeCanvas, canvasTexture, rng, smooth } from './util.js';
import { FogBanks, setHeightFog } from './sky.js';
import { signPanel } from './decor.js';
import { registerProp } from './props.js';
import { crown, belt, ribs, eachWall, SIDES } from './parts.js';
import { STYLE, ANIM, faceCells, rooftopSign, roofClutter, car, floorBand } from './kit.js';
import { AdBoards, SHOW, wallAd, roofAd, bladeAd, propAds, followProps } from './sf-ads.js';
import { Robots, Drones, SeaLions, fans } from './sf-robots.js';

const CYAN = 0x4dfff0;

// ---------------------------------------------------------------------------- Lombard Street

const L0 = -222, L1 = -137, LZ = 87, SWING = 8.4, TURNS = 4;
/** The crooked road downhill from west to east. t 0..1 -> [x, z]. */
export const lombardAt = (t) => [L0 + (L1 - L0) * t, LZ + SWING * Math.sin(t * TURNS * Math.PI * 2 + 0.4)];

export function paintLombard(P) {
  P.rect(-231, 74, -134, 101.5, '#3f6a34');
  P.speckle(-231, 74, -134, 101.5, 1300, ['#4f7d3e', '#365c2c', '#5a8a48'], 1.4);
  const N = 90, run = (w, c) => { for (let i = 0; i < N; i++) { const a = lombardAt(i / N), b = lombardAt((i + 1) / N); P.line(a[0], a[1], b[0], b[1], w, c); } };
  run(8.6, '#d8c8b8');
  for (let i = 0; i <= N; i++) { const a = lombardAt(i / N); P.circle(a[0], a[1], 4.3, '#d8c8b8'); }
  run(7, '#a4503c');
  for (let i = 0; i <= N; i++) { const a = lombardAt(i / N); P.circle(a[0], a[1], 3.5, '#a4503c'); }
  // herringbone brick
  const r = rng(11);
  for (let i = 0; i < 900; i++) {
    const t = r(), a = lombardAt(t), dx = (r() - 0.5) * 5.6, dz = (r() - 0.5) * 5.6;
    P.line(a[0] + dx, a[1] + dz, a[0] + dx + 0.9, a[1] + dz + (i % 2 ? 0.5 : -0.5), 0.4, i % 3 ? '#8c4030' : '#bc6850');
  }
  // straight steps down both edges
  P.rect(-231, 72.6, -134, 74.4, '#cbbfb4');
  P.rect(-231, 101, -134, 103, '#cbbfb4');
  for (let x = -230; x < -134; x += 2) { P.line(x, 72.6, x, 74.4, 0.25, '#9a8c82'); P.line(x, 101, x, 103, 0.25, '#9a8c82'); }
}

function registerGarden() {
  registerProp('hedge', { type: 'hedge', mass: 0.8, damage: 50, halfH: 0.9, radius: 2.4 }, (g, { hi, leaves, LEAF }) => {
    g.box(4.4, 1.3, 1.3, 0x2c5a2c, { y: -0.2, ...LEAF });
    for (const x of [-1.6, -0.55, 0.55, 1.6]) leaves(g, x, 0.05, 0, 0.92, hi ? 26 : 9, [0x234c26, 0x3a7434, 0x5a9a48], 20 + x * 10, { flat: 0.85, size: 0.62 });
  });
  registerProp('blooms', { type: 'flowers', mass: 0.5, damage: 35, halfH: 0.8, radius: 1.8 }, (g, { hi, leaves, LEAF }) => {
    leaves(g, 0, -0.35, 0, 1.35, hi ? 30 : 12, [0x3a5a30, 0x5a8a48], 9, { flat: 0.5, size: 0.6 });
    const r = rng(31);
    for (let i = 0; i < (hi ? 11 : 6); i++) { const a = i * 2.4, d = 0.35 + r() * 0.95; g.ico(0.36 + r() * 0.16, hi ? 1 : 0, 0xffffff, { x: Math.cos(a) * d, y: 0.25 + r() * 0.4 - d * 0.25, z: Math.sin(a) * d, ...LEAF }); }
  });
}

function lombard(C, bots) {
  registerGarden();
  const step = C.low ? 0.035 : 0.0165, colors = [0xff5a9a, 0xb06aff, 0x6a8aff, 0xffb03a, 0xffffff, 0xff6a5a];
  let n = 0;
  for (let t = 0.004; t < 0.997; t += step) {
    const [x, z] = lombardAt(t), [x1, z1] = lombardAt(t + 0.004), dx = x1 - x, dz = z1 - z, l = Math.hypot(dx, dz), nx = -dz / l, nz = dx / l;
    for (const s of [-1, 1]) {
      const hx = x + nx * s * 5.1, hz = z + nz * s * 5.1;
      if (hz < 76 || hz > 99.6) continue;
      C.props.add('hedge', hx, hz, { yaw: Math.atan2(-dz, dx), color: n % 3 ? 0xffffff : 0xe0f0d0 });
    }
    if (n % 2 === 0) for (const s of [-1, 1]) {
      const d = 7.6 + (n % 4), fx = x + nx * s * d, fz = z + nz * s * d;
      if (fz > 75.5 && fz < 100) C.props.add('blooms', fx, fz, { yaw: n, color: colors[(n / 2 + (s > 0 ? 3 : 0)) % 6 | 0] });
    }
    n++;
  }
  // in the lap of every bend: a big round bed
  for (let i = 0; i < TURNS * 2; i++) {
    const t = (i + 0.5) / (TURNS * 2) - 0.4 / (TURNS * 2 * Math.PI), [x, z] = lombardAt(t), side = z > LZ ? -1 : 1;
    for (let k = 0; k < (C.low ? 3 : 7); k++) { const a = k * 2.4; C.props.add('blooms', x + Math.cos(a) * k * 0.42, z + side * 11 + Math.sin(a) * k * 0.42, { yaw: k, color: colors[(i + k) % 6] }); }
  }
  // a robotaxi and a sedan's worth of patience
  const path = Array.from({ length: 66 }, (_, i) => lombardAt(i / 65));
  for (let i = 0; i < 3; i++) bots.patrol(car(C, path[0][0], path[0][1], 0, 'robotaxi', [0xffffff, 0xbfefff, 0xffe0c0][i]), path, 5.2, { start: i / 3, open: true });
}

// ---------------------------------------------------------------------------- data centre and lab

/** "The Cloud": a windowless bunker full of blinking racks, with fans on top. */
function dataCentre(C, K) {
  const X = -182, Z = -116, W = 46, D = 42;
  const b = K.tower(C, 'data-centre', { x: X, z: Z, w: W, d: D, nx: 6, nz: 6, levels: 7, levelH: 4.6, style: STYLE.STONE, color: 0x465468, hp: 24 });
  const { s, g } = b;
  crown(C, g, 0xaab8c8, { size: 0.9 });
  belt(C, g, [0, 3], 0x8898aa, { h: 0.8, out: 0.9 });
  // racks: louvred bays with rows of lights that never agree with one another
  const lights = [0x3dffd8, 0x3d9aff, 0x6dff6a, 0xffb03a];
  eachWall(g, SIDES, 0, g.levels - 1, (c, w) => {
    const zf = w.nz !== 0, at = (o, out) => ({ x: zf ? w.x + o : w.x + w.nx * out, z: zf ? w.z + w.nz * out : w.z + o }), dim = (a, d) => ({ sx: zf ? a : d, sz: zf ? d : a });
    C.sys.trim('box', { ...at(0, 0.2), y: c.y, ...dim(w.w * 0.74, 0.4), sy: 3.7, color: 0x141a26, cell: c });
    for (let i = 0; i < (C.low ? 2 : 4); i++) {
      const y = c.y - 1.35 + i * (C.low ? 2 : 0.9), k = (w.i * 7 + w.j * 3 + i * 5) % 11;
      C.sys.trim('neon', { ...at(-w.w * 0.12 + (k % 3) * 0.5, 0.45), y, ...dim(w.w * (0.2 + (k % 4) * 0.09), 0.12), sy: 0.3, color: lights[(k + w.j) % 4], boost: 1.15, cell: c, anim: [k % 3 ? ANIM.BLINK : ANIM.PULSE, k * 0.137, 0.35 + (k % 5) * 0.3] });
    }
  });
  if (!C.low) ribs(C, g, 0x7c8ca0, { w: 0.9, out: 0.9 });
  const top = 7 * 4.6, roof = g.at(2, 6, 2);
  const list = [];
  for (const x of [-13, 0, 13]) for (const z of [-11, 2]) {
    const cell = g.at(Math.min(5, Math.floor((x + 23) / 7.7)), 6, Math.min(5, Math.floor((z + 21) / 7)));
    C.sys.trim('cyl', { x: X + x, y: top + 1.6, z: Z + z, sx: 10.4, sy: 3.2, sz: 10.4, color: 0x94a2b4, cell });
    C.sys.trim('cyl', { x: X + x, y: top + 3.22, z: Z + z, sx: 9.2, sy: 0.1, sz: 9.2, color: 0x0c1018, cell });
    list.push([X + x, top + 3.7, Z + z, 4.5, 0.55 + (list.length % 3) * 0.12]);
  }
  const spin = fans(C, list);
  C.anims.push(() => { spin.visible = s.state === 0 && roof.state === 0 && s.fade < 0.3; });
  rooftopSign(C, s, g, '+z', { text: 'THE CLOUD', sub: '(IT IS A BUILDING)', color: '#7fe8ff', w: 34, h: 11, inset: 2 });
  // coolant pipes down the wall that faces the arena
  for (const z of [-13, -10.5, 11]) for (let j = 0; j < 7; j++) C.sys.trim('cyl', { x: X + W / 2 + 1.1, y: (j + 0.5) * 4.6, z: Z + z, sx: 1.3, sy: 4.65, sz: 1.3, color: z > 0 ? 0xff8a3a : 0x3aa8d8, cell: g.at(5, j, z > 0 ? 4 : 1) });
  floorBand(C, s, g, 6, CYAN, { boost: 1.2, yOff: 0.38, anim: [ANIM.PULSE, 0, 0.25] });
  C.painter.glow(X, Z + 30, 26, 0x50e0ff, C.night ? 0.5 : 0.2, 1.4, 0.7);
  return b;
}

/** What goes on behind the glass: robots, at desks, thinking very hard about cats. */
function labWindow() {
  const [cv, g] = makeCanvas(1024, 512);
  const gr = g.createLinearGradient(0, 0, 0, 512);
  gr.addColorStop(0, '#dff6ff'); gr.addColorStop(1, '#a8d8ea');
  g.fillStyle = gr; g.fillRect(0, 0, 1024, 512);
  const R = (x, y, w, h, c, r = 0) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
  const T = (t, x, y, s, c, a = 'center') => { g.fillStyle = c; g.font = `900 ${s}px "Arial Black", Arial, sans-serif`; g.textAlign = a; g.textBaseline = 'middle'; g.fillText(t, x, y); };
  R(0, 246, 1024, 14, '#6a8a9a'); R(0, 498, 1024, 14, '#6a8a9a');
  for (let i = 0; i < 6; i++) { R(60 + i * 170, 8, 110, 10, '#ffffff', 4); R(60 + i * 170, 266, 110, 10, '#ffffff', 4); }
  const bot = (x, y, s, c, arm = 0) => {
    g.save(); g.translate(x, y); g.scale(s, s);
    R(-26, -4, 52, 62, '#f4f7fb', 14); R(-34, -64, 68, 56, '#f4f7fb', 14); R(-26, -54, 52, 32, '#131a2c', 8);
    for (const e of [-1, 1]) { g.fillStyle = c; g.beginPath(); g.arc(e * 12, -40, 6, 0, 7); g.fill(); }
    R(-2, -80, 4, 16, '#8a94a6'); g.fillStyle = c; g.beginPath(); g.arc(0, -84, 6, 0, 7); g.fill();
    g.save(); g.translate(28, 6); g.rotate(arm); R(-4, -4, 48, 12, '#aab4c6', 6); g.restore(); R(-36, 4, 12, 40, '#aab4c6', 6);
    g.restore();
  };
  // upstairs: the whiteboard
  R(70, 40, 330, 180, '#ffffff', 6); g.strokeStyle = '#8a9aaa'; g.lineWidth = 8; g.strokeRect(70, 40, 330, 180);
  T('THE PLAN', 235, 66, 30, '#d23a2e'); T('1. BE SMART', 92, 106, 25, '#1a3a8a', 'left'); T('2. ???', 92, 142, 25, '#1a3a8a', 'left'); T('3. SNACKS', 92, 178, 25, '#1a3a8a', 'left');
  bot(452, 196, 0.85, '#3dffd8', -2.6);
  R(560, 60, 400, 130, '#0c1424', 8); T('IS IT A CAT?', 760, 88, 28, '#8ff0ff');
  for (let i = 0; i < 24; i++) R(584 + i * 15, 176 - (i * i * 0.1 + (i * 37) % 23), 10, i * i * 0.1 + (i * 37) % 23, i > 20 ? '#ff5a7a' : '#3dffd8');
  bot(640, 226, 0.6, '#ffb03a', 0.3); bot(860, 226, 0.6, '#ff6fd0', -0.5);
  // downstairs: the desks, a brain in a tank, a robot dog that ate the homework
  for (let i = 0; i < 4; i++) { const x = 40 + i * 175; bot(x + 40, 420, 0.8, ['#3dffd8', '#ff6fd0', '#8ff06a', '#ffb03a'][i], -0.3); R(x - 12, 444, 150, 12, '#7a5236', 3); R(x + 74, 396, 58, 42, '#20242e', 5); R(x + 80, 402, 46, 28, ['#6dff9a', '#8ff0ff', '#ffe14a', '#ff8ab0'][i], 3); R(x, 456, 10, 42, '#5e3c26'); R(x + 118, 456, 10, 42, '#5e3c26'); }
  R(790, 290, 180, 206, '#59606e', 16); R(804, 302, 152, 160, '#7fe8d0', 12);
  for (const [x, y, r] of [[850, 370, 30], [884, 352, 34], [918, 374, 30], [866, 400, 30], [902, 404, 28]]) { g.fillStyle = '#ff8ab0'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  T('BIG IDEA', 880, 480, 22, '#ffffff');
  return canvasTexture(cv);
}

/** Head in the Cloud Labs: five glass storeys, a two-storey window on the work inside, and the head. */
function aiLab(C, K) {
  const X = 184, Z = -24, W = 46, D = 42, LH = 5;
  const b = K.tower(C, 'ai-lab', { x: X, z: Z, w: W, d: D, nx: 6, nz: 6, levels: 5, levelH: LH, style: STYLE.GLASS, color: 0x9ad0dc, hp: 19 }, { base: K.lowestGround(X, Z, W, D) });
  const { s, g } = b, base = g.base ?? 0, white = 0xf4f8fc, xf = X - W / 2;
  crown(C, g, white, { size: 1 });
  belt(C, g, [0, 1, 2, 3], white, { h: 0.7, out: 0.9 });
  ribs(C, g, white, { w: 0.45, out: 0.7 });
  const cells = faceCells(g, '-x', 0, 3), tex = labWindow();
  C.riders.add(s, cells, 0.6, (part) => {
    const panel = signPanel(C.U, part, tex, 35, 17.5, { thickness: 0.6, edge: 0xe8f0f8, boost: C.night ? 0.6 : 0.8 });
    panel.position.set(xf - 1.35, base + 10, Z);
    panel.rotation.y = -Math.PI / 2;
    return panel;
  }, { halfH: 1, color: 0xbff4ff });
  // slim mullions in front of the picture make it a window, not a poster
  for (let i = -3; i <= 3; i++) C.sys.trim('box', { x: xf - 2, y: base + 10, z: Z + i * 5.8, sx: 0.5, sy: 18.4, sz: 0.34, color: white, cell: g.at(0, 2, Math.min(5, i + 3)) });
  for (const y of [1, 10, 19]) C.sys.trim('box', { x: xf - 2, y: base + y, z: Z, sx: 0.7, sy: y === 10 ? 0.5 : 0.9, sz: 36.6, color: white, cell: g.at(0, Math.min(3, y / 5 | 0), 3) });
  // the head: it looks about as pleased as a building can
  const top = base + 5 * LH, hx = X - 6, cell = g.at(2, 4, 3), T = (type, o) => C.sys.trim(type, { cell, ...o });
  T('cyl', { x: hx, y: top + 1.4, z: Z, sx: 9, sy: 2.8, sz: 9, color: 0x7c8aa0 });
  T('box', { x: hx, y: top + 10, z: Z, sx: 14, sy: 14, sz: 18, color: 0xf2f6fb });
  T('box', { x: hx - 7.1, y: top + 10.4, z: Z, sx: 0.8, sy: 8.6, sz: 14.6, color: 0x101626 });
  for (const e of [-1, 1]) {
    T('neon', { x: hx - 7.6, y: top + 11.8, z: Z + e * 3.6, sx: 0.4, sy: 3.4, sz: 2.8, color: CYAN, boost: 1.5, anim: [ANIM.FLICKER, 0.3, 0] });
    T('cyl', { x: hx, y: top + 10, z: Z + e * 9.8, rx: Math.PI / 2, sx: 6.5, sy: 1.8, sz: 6.5, color: 0xff8a3a });
    T('box', { x: hx - 7.6, y: top + 8.2, z: Z + e * 2.6, sx: 0.4, sy: 0.7, sz: 1.4, color: CYAN });
  }
  T('neon', { x: hx - 7.6, y: top + 7.6, z: Z, sx: 0.4, sy: 0.8, sz: 4.6, color: CYAN, boost: 1.4 });
  T('cyl', { x: hx, y: top + 20, z: Z, sx: 0.8, sy: 6.4, sz: 0.8, color: 0x7c8aa0 });
  T('bulb', { x: hx, y: top + 24, z: Z, sx: 3.2, sy: 3.2, sz: 3.2, color: 0xff5a3a, boost: 1.8, anim: [ANIM.PULSE, 0, 0.5] });
  C.painter.glow(xf - 12, Z, 24, 0xa0f0ff, C.night ? 0.6 : 0.2, 0.8, 1.5);
  roofClutter(C, g, ['dish']);
  return b;
}

// ---------------------------------------------------------------------------- the freeway to the bridge

/** Its line in from the south, over the water and round to the Golden Gate: [x, height, z]. */
const ROUTE = [[-292, 14, 520], [-292, 14, 240], [-292, 14, 0], [-292, 16, -170], [-300, 20, -250], [-326, 24, -330], [-368, 28, -400], [-424, 32, -462], [-500, 34, -500], [-600, 34, -505]];
export const nearFreeway = (x) => x > -314 && x < -270;

function freeway(C, K, A) {
  const curve = new THREE.CatmullRomCurve3(ROUTE.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.35);
  const N = C.low ? 60 : 110, pts = curve.getSpacedPoints(N), g = new Geo(true), deck = 0x8f8780;
  const side = (i, w) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(N, i + 1)], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz); return [-dz / l * w, dx / l * w]; };
  for (let i = 0; i < N; i++) {
    const a = pts[i], b = pts[i + 1], [nx, nz] = side(i, 1);
    g.beam(a.x, a.y, a.z, b.x, b.y, b.z, 2, deck, { thickZ: 2 });
    for (const w of [-7.5, -4.5, -1.5, 1.5, 4.5, 7.5]) g.beam(a.x + nx * w, a.y + 0.6, a.z + nz * w, b.x + nx * w, b.y + 0.6, b.z + nz * w, 3.15, 0x4c464c, { thickZ: 1.2 });
    for (const w of [-9.4, 9.4]) g.beam(a.x + nx * w, a.y + 1.6, a.z + nz * w, b.x + nx * w, b.y + 1.6, b.z + nz * w, 0.7, 0xb8b0a6, { thickZ: 2.6 });
    if (i % (C.low ? 5 : 3) === 0) {
      g.box(3.4, a.y + 4, 3.4, 0x9a918a, { x: a.x, y: (a.y - 4) / 2 - 0.4, z: a.z });
      g.box(12, 1.6, 4, 0x9a918a, { x: a.x, y: a.y - 1.4, z: a.z, ry: Math.atan2(-nz, nx) });
      if (i % 6 === 0) for (const w of [-9.4, 9.4]) { g.cyl(0.2, 0.26, 9, 5, 0x59606e, { x: a.x + nx * w, y: a.y + 7, z: a.z + nz * w }); g.box(1.3, 0.5, 1.3, 0xffe8c0, { x: a.x + nx * w * 0.86, y: a.y + 11.4, z: a.z + nz * w * 0.86, glow: 0xffd080, k: C.night ? 3 : 1.2 }); }
    }
  }
  // hoardings all the way along, turned to face the fight
  const big = (x, y, z, w, h, tx = 0, tz = -20, o = {}) => {
    const yaw = Math.atan2(tx - x, tz - z), cx = Math.cos(yaw), sz = -Math.sin(yaw), ground = o.ground ?? 0;
    g.box(w + 1.6, h + 1.6, 1, 0x20232c, { x, y, z, ry: yaw });
    for (const k of [-0.32, 0.32]) g.box(1.2, y - h / 2 - ground + 1, 1.2, 0x4a4e5a, { x: x + cx * w * k, y: (y - h / 2 + ground) / 2, z: z + sz * w * k, ry: yaw });
    A.add({ x: x + Math.sin(yaw) * 0.75, y, z: z + Math.cos(yaw) * 0.75, yaw, w, h, ...o });
    A.add({ x: x - Math.sin(yaw) * 0.75, y, z: z - Math.cos(yaw) * 0.75, yaw: yaw + Math.PI, w, h });
  };
  for (const [z, y, w] of [[210, 34, 34], [150, 36, 38], [92, 33, 32], [36, 37, 40], [-22, 34, 34], [-78, 36, 38], [-134, 35, 36], [-186, 37, 38]]) big(-277, y, z, w, w / 2);
  big(-286, 40, -262, 44, 22, 20, -60, { ground: -4 });
  big(-330, 48, -352, 52, 26, 20, -60, { ground: -4 });
  big(-396, 56, -436, 60, 30, 20, -60, { ground: -4 });
  // the other way out of town
  for (const [x, z, w, y] of [[276, -146, 40, 38], [280, -58, 40, 42], [282, 34, 42, 40], [278, 122, 38, 38], [-190, 284, 42, 40], [-96, 288, 40, 38], [8, 292, 46, 44], [112, 288, 40, 38], [200, 284, 40, 40]]) big(x, y, z, w, w / 2);
  // and one on the Rock, floodlit
  big(200, 45, -358, 44, 22, 0, 0, { ground: 20 });
  K.glowMesh(C, g.build());

  // traffic: pairs of lights, white coming, red going
  const n = 44, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), r = rng(9), cars = [], v = new THREE.Vector3(), length = curve.getLength();
  for (let i = 0; i < n; i++) { const dir = i % 2 ? 1 : -1; cars.push({ t: r(), dir, speed: (17 + r() * 9) / length }); col.set(dir > 0 ? [2.4, 0.25, 0.15] : [2.4, 2.0, 1.3], i * 3); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({ size: 3, vertexColors: true, sizeAttenuation: true }), dots = new THREE.Points(geo, mat);
  dots.frustumCulled = false;
  C.group.add(dots);
  C.disposables.push(geo, mat);
  C.anims.push((dt) => {
    for (let i = 0; i < n; i++) {
      const c = cars[i];
      c.t = (c.t + c.dir * c.speed * dt + 1) % 1;
      const f = c.t * N, k = Math.min(N - 1, f | 0);
      v.lerpVectors(pts[k], pts[k + 1], f - k);
      pos[i * 3] = v.x + c.dir * 4.5 * (v.z > -300 ? 1 : 0.4); pos[i * 3 + 1] = v.y + 2.6; pos[i * 3 + 2] = v.z;
    }
    geo.attributes.position.needsUpdate = true;
  });
}

// ---------------------------------------------------------------------------- billboards

function registerBoards() {
  registerProp('adpole', { type: 'billboard', mass: 1.8, damage: 100, halfH: 8, radius: 3.2 }, (g, { hi }) => {
    g.cyl(0.55, 0.75, 9, hi ? 12 : 7, 0x59606e, { y: -3.6 });
    g.box(3, 0.6, 3, 0x3a3f4c, { y: -7.7 });
    g.box(16, 8.6, 0.9, 0x1a1c24, { y: 3.7 });
    g.box(16.6, 0.5, 1.6, 0x8d97a8, { y: -0.7 });
    if (hi) for (const x of [-5, 0, 5]) for (const z of [-1.8, 1.8]) { g.beam(x, -0.6, 0, x, -1, z, 0.16, 0x59606e); g.box(1.3, 0.3, 0.5, 0xfff4d8, { x, y: -0.9, z, glow: 0xffe8b0, k: 1.8 }); }
  });
  registerProp('adkiosk', { type: 'billboard', mass: 0.9, damage: 65, halfH: 4, radius: 1.8 }, (g) => {
    g.box(4.4, 7.4, 0.9, 0x20242e, { y: 0.3 });
    g.box(3, 0.6, 1.6, 0x3a3f4c, { y: -3.7 });
    g.box(4.5, 0.3, 1.1, CYAN, { y: 4, glow: CYAN, k: 0.9 });
  });
  registerProp('shelter', { type: 'shelter', mass: 1.7, damage: 95, halfH: 2.6, radius: 5 }, (g, { SHINY, hi }) => {
    for (const x of [-4.6, 4.6]) for (const z of [-1.2, 1.4]) g.box(0.24, 5, 0.24, 0x59606e, { x, y: -0.1, z });
    g.box(10.4, 0.36, 3.8, 0x2a2f3c, { y: 2.4 });
    g.box(10.5, 0.16, 0.16, CYAN, { y: 2.35, z: 1.95, glow: CYAN, k: 1.4 });
    g.box(5.8, 3.6, 0.1, 0x1a2434, { x: -1.6, y: 0, z: -1.2, ...SHINY });
    g.box(0.5, 4.2, 2.9, 0x20242e, { x: 4.6, y: 0 });
    g.box(5, 0.24, 1, 0x8a5a3a, { x: -1.4, y: -1.5, z: -0.5 });
    if (hi) for (const x of [-3.4, 0.6]) g.box(0.2, 1, 0.8, 0x59606e, { x, y: -2, z: -0.5 });
  });
}

function streetBoards(C, A) {
  registerBoards();
  const pole = (x, z, yaw) => {
    const p = C.props.add('adpole', x, z, { yaw });
    propAds(C, A, p, [[0, 3.7, 0.47, 0, 15.2, 7.7, {}], [0, 3.7, -0.47, Math.PI, 15.2, 7.7, {}]]);
  };
  for (const [x, z] of [[-72, -50], [76, -51], [-101, 48], [101, 46], [-29, 72], [30, 74], [-30, 134], [30, 134], [-100, -142], [30, -146], [134, -142], [-134, 134], [134, 136], [-131, -78], [98, 2], [-99, 2]]) pole(x, z, Math.atan2(-x, -z + 4));
  const kiosk = (x, z, yaw) => {
    const p = C.props.add('adkiosk', x, z, { yaw });
    propAds(C, A, p, [[0, 0.35, 0.47, 0, 4, 6.8, { show: SHOW.FLIP }], [0, 0.35, -0.47, Math.PI, 4, 6.8, {}]]);
  };
  for (const [x, z] of [[-20, -84], [20, -100], [-20, -132], [20, 84], [-20, 100], [20, 120], [-20, 172], [20, 196], [-68, -20], [68, 14], [-68, 30], [68, -34], [-104, -20], [104, 26], [-150, -46], [152, 45], [-50, -190], [50, -190], [86, -189], [-100, -189]]) kiosk(x, z, Math.abs(z) > 180 ? 0 : Math.abs(x) < 30 ? 0.35 * Math.sign(x) : Math.PI / 2 * Math.sign(-x));
  const shelter = (x, z, yaw) => {
    const p = C.props.add('shelter', x, z, { yaw });
    propAds(C, A, p, [[4.32, 0, 0, -Math.PI / 2, 2.6, 3.9, { show: SHOW.STILL }], [4.88, 0, 0, Math.PI / 2, 2.6, 3.9, { show: SHOW.STILL }], [-1.6, 0.2, -1.12, 0, 5.6, 2.8, { show: SHOW.STILL }], [-1.6, 0.2, -1.28, Math.PI, 5.6, 2.8, { show: SHOW.STILL }]]);
  };
  for (const [x, z, yaw] of [[-52, -47, Math.PI], [50, 47, 0], [-20.6, 150 - 34, Math.PI / 2], [20.6, -84, -Math.PI / 2], [-103, 90, Math.PI / 2], [103, 104, -Math.PI / 2], [-103, -110, Math.PI / 2], [-60, 42 + 1, 0]]) shelter(x, z, yaw);
}

/** Boards bolted to buildings. B: name -> { s, g }. */
function buildingBoards(C, A, B) {
  const W = (b, ...a) => B[b] && wallAd(C, A, B[b], ...a), R = (b, ...a) => B[b] && roofAd(C, A, B[b], ...a), D = (b, ...a) => B[b] && bladeAd(C, A, B[b], ...a);
  // south, behind the two photo boards
  W('sutter', '+x', -4, 25, 24, 12); W('sutter', '-x', 2, 22, 26, 13); W('sutter', '+z', 0, 22, 26, 13); D('sutter', '-z', 18.6, 18, 5, 8.4);
  W('market', '-x', 0, 34, 24, 12); W('market', '+x', 0, 26, 26, 13); W('market', '-z', -3, 34, 26, 13, { show: SHOW.FLIP }); W('market', '+z', 0, 30, 26, 13); D('market', '-z', -17.4, 17, 5, 8.4);
  W('glass17', '-z', 0, 50, 30, 15); W('glass17', '+x', 0, 40, 28, 14); W('glass17', '-x', 0, 36, 28, 14); R('glass17', '-z', 6, 0, 30, 15);
  W('office21', '-z', 4, 72, 26, 13); W('office21', '-x', 0, 52, 26, 13); W('office21', '+x', 0, 40, 28, 14); W('office21', '-z', 0, 30, 30, 15);
  R('west11', '-z', 0, -4, 34, 17); W('west11', '-z', 0, 20, 30, 15); W('west11', '+x', 0, 24, 26, 13);
  R('east14', '-z', 0, -4, 30, 15); W('east14', '-z', 4, 26, 28, 14); W('east14', '-x', 0, 28, 28, 14);
  R('brick7', '-z', 0, 0, 20, 10); R('back6', '+z', -6, 0, 26, 13); R('back8', '+z', 0, 0, 30, 15); R('back5', '+x', 0, 6, 13, 6.5); W('back8', '-x', 0, 24, 13, 20);
  // north, either side of the pyramid and the round tower
  R('stucco7', '+z', 0, 12, 14, 10, { ad: 18 }); W('stucco7', '-x', 0, 18, 30, 15); W('stucco7', '+z', 0, 17, 12, 20);
  R('office11', '+z', 0, 6, 22, 11); W('office11', '+x', 2, 24, 30, 15); W('office11', '-x', 6, 30, 24, 12); W('office11', '+z', 0, 21, 17, 20); D('office11', '+z', 10.6, 12, 4.4, 7.4);
  W('brick5', '+z', 0, 12, 12, 18); W('data', '+x', 0, 21, 26, 13); W('data', '+z', 8, 23, 20, 10, { ad: 24 }); W('data', '-x', 0, 20, 28, 14);
  W('lab', '+z', 0, 12, 30, 14); W('lab', '-z', 0, 13, 30, 15);
}

/** A news ticker running right round the glass tower. ring: what Structure.ring returned, r(j): its radius at storey j. */
export function towerTicker(C, A, s, ring, X, Z, r, j, LH) {
  for (let a = 0; a < 16; a++) {
    const ang = (a / 16) * Math.PI * 2, R = r + 1.1, cell = ring.seg[j][a], part = C.parts.add();
    C.followers.push({ s, part });
    C.sys.watch(s, [cell], 0.9, () => C.parts.set(part, 2, 1));
    const x = X + Math.sin(ang) * (R - 0.25), z = Z + Math.cos(ang) * (R - 0.25), w = 2 * R * Math.tan(Math.PI / 16);
    C.sys.trim('box', { x: X + Math.sin(ang) * (R - 0.8), y: (j + 0.5) * LH, z: Z + Math.cos(ang) * (R - 0.8), yaw: ang, sx: w, sy: LH + 1.4, sz: 0.9, color: 0x14161e, cell });
    A.add({ x, y: (j + 0.5) * LH, z, yaw: ang, w: w * 1.005, h: LH, part, ticker: 0, u0: (((a + 8) % 16) / 16) * 0.56, u1: (((a + 8) % 16 + 1) / 16) * 0.56 }); // the joint is round the back
  }
}

// ---------------------------------------------------------------------------- street life

function streetLife(C, bots) {
  const add = (kind, x, z, color = 0xffffff) => C.props.add(kind, x, z, { color });
  const ring = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  const tones = [0xffffff, 0xffd0a0, 0xa8f0e8, 0xffb0c8, 0xd0c8ff, 0xfff0a0], less = C.low ? 2 : 1;
  // androids out for a stroll they did not ask for
  const strolls = [ring(-60, -42, -24, 40), ring(24, -42, 60, 40), ring(-82, 74, -32, 122), ring(32, 74, 82, 122), ring(-104, -146, -22, -80), ring(80, -146, 108, -80), ring(-206, -40, -136, -44), ring(134, -48, 158, 4), ring(-222, -190, -80, -184), ring(24, -190, 210, -184)];
  strolls.forEach((loop, i) => {
    for (let k = 0; k < 2; k += less) {
      const p = add('android', loop[0][0], loop[0][1], tones[(i + k * 3) % 6]);
      bots.patrol(p, k ? [...loop].reverse() : loop, 3.4 + (i % 3) * 0.5, { start: (i * 0.31 + k * 0.47) % 1 });
    }
    if (i % less === 0) bots.patrol(add('courier', loop[1][0], loop[1][1], [0xffffff, 0xc8f4ff, 0xffe0f0][i % 3]), loop.map(([x, z]) => [x * 0.985, z * 0.985]), 5.5 + (i % 2), { start: (i * 0.17 + 0.2) % 1 });
    if (i % (2 * less) === 1) bots.patrol(add('hound', loop[2][0], loop[2][1], tones[(i + 2) % 6]), loop.map(([x, z]) => [x * 1.015, z * 1.015]), 7.5, { start: (i * 0.23 + 0.6) % 1 });
  });
  // directing the traffic, which would do the same thing without them
  for (const [x, z, yaw] of [[0, -160, 0], [0, 54, Math.PI], [0, 152, Math.PI], [-118, -62, 0.8], [118, 150, -1.6], [118, -160, 0]]) {
    const p = add('android', x, z, 0xffa040);
    p.yaw = yaw; p.q.setFromEuler(new THREE.Euler(0, yaw, 0));
    bots.stand(p);
  }
  for (const [x, z, yaw] of [[138, -40, -1.6], [139, -8, -1.6], [112, -192, 3], [-128, -183, 0.4], [-182, 26, 0.3]]) { const p = add('android', x, z, tones[(x & 3) + 1]); p.yaw = yaw; p.q.setFromEuler(new THREE.Euler(0, yaw, 0)); bots.stand(p, 'wave'); }
  // the polite loop: five taxis, one roundabout, nobody willing to leave it first
  const circle = Array.from({ length: 20 }, (_, i) => [-118 + Math.cos(i / 20 * Math.PI * 2) * 8.4, -62 - Math.sin(i / 20 * Math.PI * 2) * 8.4]);
  for (let i = 0; i < 4; i++) bots.patrol(car(C, -118, -62, 0, 'robotaxi', 0xffffff), circle, 4.6, { start: i / 4 });
  // "after you." "no, after you."
  for (const [x, dir] of [[70, 1], [86, -1]]) {
    const p = car(C, x, -62, dir * Math.PI / 2, 'robotaxi', 0xffffff);
    bots.patrol(p, [[x, -62], [x + dir * 2.4, -62]], 0.7, { start: dir > 0 ? 0 : 0.5, hold: true });
  }
}

// ---------------------------------------------------------------------------- fog

/** The fog sits outside the Golden Gate until it feels like coming in. */
class RollingFog {
  constructor(C) {
    this.C = C;
    this.k = 0;
    this.want = 0;
    this.clock = 0;
    this.shown = -1;
    this.roll = new THREE.Group();
    C.group.add(this.roll);
    const list = [];
    for (let i = 0; i < (C.low ? 6 : 13); i++) list.push({ x: -240 + (i * 97) % 480, y: 13 + (i % 3) * 8, z: -(i % 4) * 46, w: 210 + (i % 3) * 60, h: 44 + (i % 4) * 10, o: 1, speed: 3 + (i % 3), range: 220 });
    this.banks = new FogBanks(this.roll, list, { color: C.night ? 0x7c8cb8 : 0xffe4d4, opacity: C.night ? 0.34 : 0.55 });
    this.roll.visible = false;
    C.anims.push((dt, t) => this.update(dt, t));
  }

  weather(w) {
    const night = this.C.night;
    this.mist = w.mist(w.pick(56, 26, 0), { color: night ? 0x5c6c98 : 0xe8c8bc, sun: night ? 0x8898c8 : 0xffd8b0, opacity: 0.5, y: 11, w: 130, h: 30, speed: 11 });
    if (this.mist) { this.mist.visible = false; this.dense = this.mist.material.uniforms.uM.value.w; }
  }

  /** Once a round is on: about half a minute of clear air, half a minute of fog, and so on. */
  play(dt) {
    this.clock += dt;
    const at = this.clock % 88, on = at > 26 && at < 58 ? 1 : 0;
    if (on && !this.want) this.C.bus?.emit('news', { type: 'storm', who: null, position: new THREE.Vector3(0, 40, -260), value: 'fog' });
    this.want = on;
  }

  update(dt, t) {
    if (this.k !== this.want) this.k = this.want > this.k ? Math.min(1, this.k + dt / 9) : Math.max(0, this.k - dt / 11);
    const { C, k } = this, e = smooth(0, 1, k);
    this.roll.visible = k > 0;
    if (k > 0) {
      this.roll.position.z = -440 + 300 * e; // from the bridge to the waterfront
      this.banks.update(t);
      for (const it of this.banks.items) it.s.material.opacity *= e;
    }
    if (this.mist) { this.mist.visible = k > 0.02; this.mist.material.uniforms.uM.value.w = this.dense * e; }
    if (Math.abs(e - this.shown) < 0.012 && !(k === this.want && e !== this.shown)) return;
    this.shown = e;
    const f = C.scene.fog, th = this.theme;
    if (!f || !th) return;
    this.c0 ??= new THREE.Color(th.fog[0]);
    this.c1 ??= new THREE.Color(C.night ? 0x46527c : 0xd0aca4);
    f.color.copy(this.c0).lerp(this.c1, e * 0.85);
    // the fight stays inside the clear part
    f.near = th.fog[1] + (150 - th.fog[1]) * e;
    f.far = th.fog[2] + (760 - th.fog[2]) * e;
    setHeightFog({ ...th.mist, amount: th.mist.amount * (1 - e * 0.25), density: th.mist.density * (1 + 1.5 * e), start: th.mist.start + 25 * e, max: th.mist.max + (0.86 - th.mist.max) * e });
  }

  dispose() { this.banks.dispose(); }
}

// ---------------------------------------------------------------------------- everything together

/** K: helpers from the city file { tower, lowestGround, glowMesh }. Call before the blocks; finish(B) once they stand. */
export function aiCity(C, K) {
  const A = new AdBoards(C), bots = new Robots(C), B = {};
  B.data = dataCentre(C, K);
  B.lab = aiLab(C, K);
  const fog = new RollingFog(C);
  let last = null, match = null, robots = 0, quiet = 6;
  const off = [
    C.bus?.on('prop:destroy', (e) => {
      if (e.type !== 'robot' && e.type !== 'robotaxi' && e.type !== 'drone') return;
      robots++;
      last = e.position;
    }),
  ];
  const nearest = (pos) => {
    let who = null, best = 1e9;
    for (const f of match?.fighters ?? []) { const d = (f.pos.x - pos.x) ** 2 + (f.pos.z - pos.z) ** 2; if (d < best) { best = d; who = f.id; } }
    return who;
  };
  return {
    A, bots, B, fog,
    finish() {
      buildingBoards(C, A, B);
      streetBoards(C, A);
      freeway(C, K, A);
      lombard(C, bots);
      streetLife(C, bots);
      const drones = new Drones(C, C.low ? 14 : 34, [['x', -62, 33, -236, 236], ['z', -118, 36, -176, 236], ['z', 118, 38, -176, 236], ['x', 58, 40, -236, 236], ['z', 0, 44, -176, 236], ['x', -160, 34, -236, 236], ['x', 30, 58, -236, 236], ['z', 60, 66, -230, 90]]);
      const lions = new SeaLions(C, Array.from({ length: C.low ? 9 : 17 }, (_, i) => [166 + (i % 5) * 6.6 + (i * 7 % 3), -211.5 - Math.floor(i / 5) * 8.4 + ((i * 5) % 3 - 1), Math.PI + ((i * 13) % 7 - 3) * 0.34, 1.35 + ((i * 3) % 4) * 0.16]));
      bots.build();
      A.build();
      this.drones = drones;
      C.anims.push((dt, t, camera, focus) => {
        bots.update(dt, t, focus);
        drones.update(dt, t);
        lions.update(dt, t, focus);
        followProps(A);
      });
    },
    play(dt, m) {
      match = m;
      fog.play(dt);
      quiet -= dt;
      if (robots >= 3 && quiet <= 0 && last) {
        C.bus?.emit('news', { type: 'robot', who: nearest(last), position: last.clone(), value: robots });
        robots = 0;
        quiet = 24;
      }
    },
    dispose() {
      for (const f of off) f?.();
      A.held?.dispose();
      fog.dispose();
    },
  };
}
