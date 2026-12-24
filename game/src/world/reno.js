// Reno by night: the Arch over Virginia Street, casino towers, the silver dome, a giant clown sign,
// the Truckee River and its bridges, with the snowy Sierra behind.
import * as THREE from 'three';
import { Geo, makeCanvas, canvasTexture } from './util.js';
import { waterMaterial, waterMesh, samples, GROUND_EXTENT } from './ground.js';
import { mountainRing } from './sky.js';
import { patchParts } from './parts.js';
import { neonText, signPanel, tagPart } from './decor.js';
import {
  STYLE, ANIM, faceCells, facePos, wallSign, cornerNeon, floorBand, bulbRow, marquee,
  photoBoard, rooftopSign, roofClutter, parapet, lamps, car, backdrop, searchlight, PHOTOS,
} from './kit.js';

const RIVER0 = 63, RIVER1 = 97;
const PINK = 0xff2fa8, CYAN = 0x1fd8ff, GOLD = 0xffb327, PURPLE = 0x9a4dff, GREEN = 0x36ff8a, RED = 0xff3038;
const ARCH_Z = -52;

function groundStatic(x, z) {
  if (z <= RIVER0 || z >= RIVER1) return 0;
  if (z < RIVER0 + 2) return -3.2 * ((z - RIVER0) / 2);
  if (z > RIVER1 - 2) return -3.2 * ((RIVER1 - z) / 2);
  return -3.2;
}

// ---------------------------------------------------------------------------- street painting

function paint(P) {
  const E = GROUND_EXTENT;
  const r = P.rand;
  P.rect(-E, -E, E, E, '#232129');
  P.speckle(-E, -E, E, E, 14000, ['#2b2933', '#1c1a22', '#302d38'], 1.3);
  // lots behind the streets
  for (const [x0, z0, x1, z1] of [[-106, -112, -32, -52], [32, -112, 106, -52], [-236, -112, -140, 20], [140, -112, 236, 20], [-106, 144, -28, 236], [28, 144, 106, 236]]) {
    P.rect(x0, z0, x1, z1, '#2a2730');
    for (let x = x0 + 4; x < x1 - 3; x += 7) P.line(x, z0 + 2, x, z0 + 11, 0.3, '#6a6674');
  }

  // the arch plaza: warm paving with a compass star
  P.rect(-64, -46, 64, 26, '#4a3a48');
  P.tiles(-64, -46, 64, 26, 6, '#31242f', 0.3);
  P.rect(-64, -46, 64, -43.6, '#8a6a3a');
  P.rect(-64, 23.6, 64, 26, '#8a6a3a');

  const streets = [
    ['x', -232, 18], ['x', -128, 26], ['x', 36, 22], ['x', 128, 24], ['x', 242, 18],
    ['z', -122, 24], ['z', 122, 24], ['z', -244, 16], ['z', 244, 16], ['z', 0, 44],
  ];
  for (const [axis, at, w] of streets) P.street(axis, at, -E, E, w);
  // clean intersections, then crossings
  for (const xs of [[-122, 24], [122, 24], [0, 44], [-244, 16], [244, 16]]) {
    for (const zs of [[-232, 18], [-128, 26], [36, 22], [128, 24], [242, 18]]) {
      const [x, wx] = xs, [z, wz] = zs;
      P.rect(x - wx / 2, z - wz / 2, x + wx / 2, z + wz / 2, '#16151b');
      P.speckle(x - wx / 2, z - wz / 2, x + wx / 2, z + wz / 2, 60, ['#201e27', '#121117'], 1);
      P.crosswalk('z', x, z - wz / 2 - 4, wx, 5);
      P.crosswalk('z', x, z + wz / 2 + 4, wx, 5);
      P.crosswalk('x', z, x - wx / 2 - 4, wz, 5);
      P.crosswalk('x', z, x + wx / 2 + 4, wz, 5);
    }
  }
  P.speckle(-22, -320, 22, 320, 2600, ['#1f1d26', '#0f0e13', '#24222c'], 1.1);
  P.crosswalk('z', 0, -30, 44, 7);
  P.crosswalk('z', 0, 14, 44, 7);

  // compass medallion on Virginia Street, between the casinos
  P.circle(0, -9, 15, '#2a2030');
  P.circle(0, -9, 14, '#8a6a3a');
  P.circle(0, -9, 12.8, '#241a2a');
  const g = P.g;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const len = i % 4 === 0 ? 12.4 : i % 2 === 0 ? 9 : 5.5;
    g.fillStyle = i % 2 ? '#c9973c' : '#e8c36a';
    g.beginPath();
    g.moveTo(P.X(Math.cos(a) * len), P.Z(-9 + Math.sin(a) * len));
    g.lineTo(P.X(Math.cos(a + 0.28) * 3), P.Z(-9 + Math.sin(a + 0.28) * 3));
    g.lineTo(P.X(Math.cos(a - 0.28) * 3), P.Z(-9 + Math.sin(a - 0.28) * 3));
    g.fill();
  }
  P.circle(0, -9, 3, '#b0306a');

  // river bed, banks and riverwalk
  for (const [z0, z1] of [[47, 63], [97, 113]]) {
    P.rect(-E, z0, -22, z1, '#1d3026');
    P.rect(22, z0, E, z1, '#1d3026');
    P.speckle(-E, z0, E, z1, 2600, ['#27422f', '#16251d', '#2f4a30'], 1.2);
    const mid = z0 < 80 ? 55 : 105;
    P.rect(-E, mid - 3, -22, mid + 3, '#4a4048');
    P.rect(22, mid - 3, E, mid + 3, '#4a4048');
    P.tiles(-E, mid - 3, -22, mid + 3, 3, '#352d36', 0.2);
    P.tiles(22, mid - 3, E, mid + 3, 3, '#352d36', 0.2);
  }
  P.street('z', 0, 47, 63, 44);
  P.street('z', 0, 97, 113, 44);
  P.rect(-E, RIVER0 - 2.2, E, RIVER0, '#5a5660');
  P.rect(-E, RIVER1, E, RIVER1 + 2.2, '#5a5660');
  P.rect(-E, RIVER0, E, RIVER1, '#10130f');
  P.speckle(-E, RIVER0, E, RIVER1, 900, ['#2a2b24', '#191c16'], 2.2);
  for (let i = 0; i < 500; i++) {
    const x = -E + r() * E * 2;
    P.circle(x, r() < 0.5 ? RIVER0 + 1 + r() * 2 : RIVER1 - 1 - r() * 2, 0.5 + r() * 1.3, r() < 0.5 ? '#3a3a40' : '#2c2c30');
  }
}

// ---------------------------------------------------------------------------- landmarks

function tower(C, name, o) {
  const s = C.sys.create(name, { x: o.x, z: o.z, glass: o.style === STYLE.GLASS });
  const g = s.grid(o);
  return { s, g };
}

function buildArch(C) {
  const s = C.sys.create('reno-arch', { x: 0, z: ARCH_Z, maxCant: 3, levelFrac: 0.3, collapseFrac: 0.4 });
  const blue = new THREE.Color(0x1a2c74), dark = new THREE.Color(0x141c4a);
  const H = 4.5;
  const pillarTop = [];
  for (const px of [-28, 28]) {
    const made = [];
    for (let j = 0; j < 8; j++) {
      const layer = [];
      for (let i = 0; i < 2; i++) for (let k = 0; k < 2; k++) {
        const c = s.cell(px - 1.5 + i * 3, (j + 0.5) * H, ARCH_Z - 1.5 + k * 3, 3, H, 3, {
          level: j, color: blue, style: STYLE.ARCH, col: `p${px}_${i}_${k}`, hp: 26,
          faces: (i ? 1 : 2) | (k ? 16 : 32) | (j === 7 ? 4 : 0),
        });
        if (j > 0) c.down.push(made[j - 1][i * 2 + k].i);
        layer.push(c);
      }
      for (const a of layer) for (const b of layer) if (a !== b) a.lat.push(b.i);
      made.push(layer);
      // tubes of light down the front and back of each pillar
      for (const fz of [ARCH_Z - 3.3, ARCH_Z + 3.3]) {
        for (const [ox, col] of [[-2.6, GOLD], [0, PINK], [2.6, GOLD]]) {
          C.sys.trim('neon', { x: px + ox, y: (j + 0.5) * H, z: fz, sx: 0.42, sy: H * 0.98, sz: 0.3, color: col, boost: 1.5, cell: layer[fz > ARCH_Z ? 1 : 0], anim: [ANIM.CHASE, -j * 0.1 + ox * 0.05, 0.7] });
        }
      }
    }
    pillarTop.push(made[7]);
    // gold cap and finial
    C.sys.trim('box', { x: px, y: 36.6, z: ARCH_Z, sx: 8, sy: 1.2, sz: 8, color: 0xd9a23a, cell: made[7][0] });
    C.sys.trim('pyramid', { x: px, y: 45.5, z: ARCH_Z, sx: 4.5, sy: 5, sz: 4.5, color: 0xd9a23a, cell: made[7][1] });
    C.sys.trim('bulb', { x: px, y: 48.8, z: ARCH_Z, sx: 2.2, sy: 2.2, sz: 2.2, color: 0xfff0b0, boost: 1.4, cell: made[7][1], anim: [ANIM.PULSE, 0, 0.8] });
  }
  // the span between the pillars
  const span = [];
  for (let n = 0; n < 8; n++) {
    const x = -21.875 + n * 6.25;
    const c = s.cell(x, 39, ARCH_Z, 6.25, 6, 3.4, { level: 8, color: dark, style: STYLE.ARCH, col: `b${n}`, hp: 30, grounded: false, faces: 4 | 8 | 16 | 32 });
    if (n > 0) { c.lat.push(span[n - 1].i); span[n - 1].lat.push(c.i); }
    span.push(c);
  }
  for (const c of pillarTop[0]) span[0].down.push(c.i);
  for (const c of pillarTop[1]) span[7].down.push(c.i);
  const crown = [];
  for (let n = 0; n < 4; n++) {
    const x = -9.375 + n * 6.25;
    const c = s.cell(x, 44.5, ARCH_Z - 0.6, 6.25, 5, 2, { level: 9, color: dark, style: STYLE.ARCH, col: `k${n}`, hp: 24, grounded: false, faces: 63 });
    c.down.push(span[n + 2].i);
    crown.push(c);
  }
  for (const c of span) {
    for (const fz of [ARCH_Z + 1.9, ARCH_Z - 1.9]) {
      for (let b = 0; b < 4; b++) {
        const x = c.x - 3.125 + (b + 0.5) * 1.5625;
        for (const [y, col, dir] of [[41.7, 0xffd878, 1], [36.3, PINK, -1]]) {
          C.sys.trim('bulb', { x, y, z: fz, sx: 0.85, sy: 0.85, sz: 0.85, color: col, boost: 1.9, cell: c, anim: [ANIM.CHASE, x * 0.14 * dir, 1.5] });
        }
      }
      C.sys.trim('neon', { x: c.x, y: 40.6, z: fz, sx: c.sx, sy: 0.3, sz: 0.2, color: CYAN, boost: 1.4, cell: c });
      C.sys.trim('neon', { x: c.x, y: 37.4, z: fz, sx: c.sx, sy: 0.3, sz: 0.2, color: CYAN, boost: 1.4, cell: c });
    }
  }

  // RENO, on a sunburst
  const [cv, g] = makeCanvas(1024, 448);
  g.translate(512, 250);
  for (let i = 0; i < 24; i++) {
    const a = -Math.PI + (i / 23) * Math.PI;
    g.fillStyle = i % 2 ? '#ffb327' : '#ff6a1a';
    g.beginPath();
    g.moveTo(Math.cos(a - 0.05) * 120, Math.sin(a - 0.05) * 90);
    g.lineTo(Math.cos(a) * (i % 2 ? 470 : 390), Math.sin(a) * (i % 2 ? 250 : 215));
    g.lineTo(Math.cos(a + 0.05) * 120, Math.sin(a + 0.05) * 90);
    g.fill();
  }
  g.fillStyle = '#10174a';
  g.strokeStyle = '#ffd24a';
  g.lineWidth = 16;
  g.beginPath();
  g.ellipse(0, 40, 468, 150, 0, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '290px Impact, "Arial Black", sans-serif';
  g.lineJoin = 'round';
  g.lineWidth = 30;
  g.strokeStyle = '#fff3d0';
  g.strokeText('RENO', 0, 52, 800);
  g.fillStyle = '#e8243c';
  g.shadowColor = '#ff3050';
  g.shadowBlur = 24;
  g.fillText('RENO', 0, 52, 800);
  g.shadowBlur = 0;
  // bulbs set into the letters
  g.setLineDash([2, 24]);
  g.lineCap = 'round';
  g.lineWidth = 12;
  g.strokeStyle = '#ffffff';
  g.strokeText('RENO', 0, 52, 800);
  g.setLineDash([]);
  g.fillStyle = '#ffe9a0';
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2;
    g.beginPath();
    g.arc(Math.cos(a) * 446, 40 + Math.sin(a) * 136, 7, 0, Math.PI * 2);
    g.fill();
  }
  const renoTex = canvasTexture(cv);
  C.riders.add(s, crown.concat(span.slice(2, 6)), 0.6, (part) => {
    const p = signPanel(C.U, part, renoTex, 40, 17.5, { box: false, thickness: 2.6, boost: 0.98 });
    p.position.set(0, 49.2, ARCH_Z);
    return p;
  }, { halfH: 2, color: 0xff3050 });

  // the slogan banner that hangs beneath
  const [bv, b] = makeCanvas(2048, 196);
  const gr = b.createLinearGradient(0, 0, 0, 196);
  gr.addColorStop(0, '#1b2a78');
  gr.addColorStop(1, '#0a1038');
  b.fillStyle = gr;
  b.fillRect(0, 0, 2048, 196);
  b.lineWidth = 12;
  b.strokeStyle = '#ffc93c';
  b.strokeRect(8, 8, 2032, 180);
  neonText(b, 'THE BIGGEST LITTLE CITY IN THE WORLD', 1024, 102, { size: 112, color: '#ffd35a', maxWidth: 1960, blur: 12 });
  const bannerTex = canvasTexture(bv);
  C.riders.add(s, span, 0.7, (part) => {
    const p = signPanel(C.U, part, bannerTex, 50, 4.8, { thickness: 2.8, edge: 0xb8862c, boost: 0.98 });
    p.position.set(0, 33.55, ARCH_Z);
    return p;
  }, { halfH: 2.4, color: 0xffd24a });
  C.painter.glow(0, ARCH_Z + 2, 38, 0xffb050, 0.6, 1.25, 0.7);
  C.painter.glow(0, ARCH_Z + 26, 26, PINK, 0.28, 0.7, 1.7);
}

function buildClown(C) {
  const X = 50, Z = -56;
  const red = 0xc4202e, cream = 0xf2e2bf;
  const { s, g } = tower(C, 'giggles-sign', {
    x: X, z: Z, w: 7, d: 7, nx: 2, nz: 2, levels: 8, style: STYLE.STONE, color: red, hp: 30,
    colorFn: (i, j) => (j % 2 ? cream : red),
  });
  parapet(C, s, g, 0xd9a23a, { h: 1.2, t: 0.9 });
  for (let j = 0; j < 8; j++) {
    for (const [i, k, sx, sz] of [[0, 1, -1, 1], [1, 1, 1, 1]]) {
      const c = g.at(i, j, k);
      for (let b = 0; b < 3; b++) {
        C.sys.trim('bulb', { x: X + sx * 3.7, y: c.y - 1.5 + b * 1.5, z: Z + sz * 3.7, sx: 0.8, sy: 0.8, sz: 0.8, color: b % 2 ? 0xffd070 : PINK, boost: 1.9, cell: c, anim: [ANIM.CHASE, -(j * 3 + b) * 0.13, 1.2] });
      }
    }
  }
  const top = faceCells(g, '+z', 7, 7).concat(faceCells(g, '-z', 7, 7));

  C.riders.add(s, top, 0.6, (part) => {
    const head = new THREE.Group();
    const solid = new Geo(true);
    const skin = 0xf6e0c8;
    solid.sphere(8.6, 28, 20, skin, {});
    for (const x of [-3.2, 3.2]) {
      solid.sphere(2.3, 14, 10, 0xffffff, { x, y: 2.1, z: 7.2, sz: 0.55, glow: 0xffffff, k: 0.35 });
      solid.sphere(1.05, 10, 8, 0x1760d8, { x, y: 1.9, z: 8.6 });
      solid.sphere(0.45, 8, 6, 0x02030a, { x, y: 1.9, z: 9.55 });
      solid.cone(0.55, 2.2, 4, 0x1f8ae0, { x, y: 4.9, z: 7.0, rx: -0.45, glow: 0x1f8ae0, k: 0.5 });
      solid.cone(0.55, 1.8, 4, 0x1f8ae0, { x, y: -0.8, z: 7.6, rx: Math.PI + 0.3, glow: 0x1f8ae0, k: 0.5 });
      solid.sphere(1.7, 12, 8, 0xff8a80, { x: x * 1.75, y: -1.6, z: 6.4, sz: 0.45, glow: 0x801818, k: 0.4 });
    }
    solid.sphere(1.9, 16, 12, 0xff2030, { y: -0.7, z: 9.0, glow: 0xff1822, k: 1.4 });
    solid.torus(3.6, 0.85, 8, 20, 0xd41c2a, { y: -2.9, z: 7.4, sz: 0.7, rx: 0.33, glow: 0x50000a, k: 0.6 });
    solid.box(5.4, 1.5, 0.9, 0xfff8ee, { y: -3.7, z: 7.5, rx: 0.25, glow: 0xffffff, k: 0.3 });
    for (const sx of [-1, 1]) {
      for (const [x, y, z, r] of [[8.6, 0.8, 0.6, 3.6], [8.2, 4.4, -1.2, 2.8], [8.0, -2.8, -0.4, 2.6], [6.8, 2.8, -4.8, 3.0]]) {
        solid.ico(r, 1, 0xff6a14, { x: sx * x, y, z, glow: 0x501800, k: 0.7 });
      }
    }
    // three-pointed jester hat with bells
    const hat = [[0, 0x8a2be2, 0, 8.6], [-1, 0x10b8a8, 0.95, 7], [1, 0xf2b01c, -0.95, 7]];
    for (const [dir, col, rz, y] of hat) {
      const len = dir ? 9.5 : 11;
      const x = dir * 5.2;
      solid.cone(3.5, len, 12, col, { x, y: y + 2.4, z: -0.6, rz, glow: col, k: 0.12 });
      const tx = x - Math.sin(rz) * len * 0.52, ty = y + 2.4 + Math.cos(rz) * len * 0.52;
      solid.sphere(1.15, 12, 8, 0xffd24a, { x: tx, y: ty, z: -0.6, glow: 0xffb020, k: 1.6 });
    }
    solid.torus(7.1, 1.1, 8, 24, 0x8a2be2, { y: 5.9, rx: Math.PI / 2, glow: 0x3a0a70, k: 0.5 });
    // ruffled collar
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      solid.cone(2.2, 6.4, 8, i % 2 ? 0xf4f4f4 : 0xd8202e, { x: Math.sin(a) * 8.2, y: -8.4, z: Math.cos(a) * 8.2, rx: Math.PI / 2 - 0.28, ry: a, glow: i % 2 ? 0x303030 : 0x300004, k: 1 });
    }
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      solid.sphere(0.55, 6, 5, 0xfff0b0, { x: Math.sin(a) * 11.6, y: -9.7, z: Math.cos(a) * 11.6, glow: i % 2 ? 0xffc040 : 0xff40a0, k: 2.6 });
    }
    const geo = tagPart(solid.build(), part);
    const mat = patchParts(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }), C.U, { glow: true });
    head.add(new THREE.Mesh(geo, mat));
    head.position.set(X, 36 + 12.4, Z);
    return head;
  }, { halfH: 8, color: 0xff5060 });

  const rect = C.atlas.rect(360, 520, (ctx, W, H) => {
    ctx.fillStyle = '#14060f';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#ffd24a';
    ctx.lineWidth = 12;
    ctx.strokeRect(8, 8, W - 16, H - 16);
    neonText(ctx, 'GIGGLES', W / 2, 90, { size: 98, color: '#ff3fb4', maxWidth: W - 40 });
    neonText(ctx, 'FUNHOUSE', W / 2, 200, { size: 84, color: '#2fe6ff', maxWidth: W - 40 });
    neonText(ctx, 'PRIZES', W / 2, 320, { size: 70, color: '#ffd24a', maxWidth: W - 40 });
    neonText(ctx, 'OPEN ALL', W / 2, 400, { size: 54, color: '#7dff6a', maxWidth: W - 40 });
    neonText(ctx, 'NIGHT', W / 2, 466, { size: 54, color: '#7dff6a', maxWidth: W - 40 });
  });
  wallSign(C, s, faceCells(g, '+z', 2, 5), rect, { x: X, y: 18, z: Z + 4.1, w: 10, h: 14.4, anim: [ANIM.FLICKER, 0.7, 0], color: PINK });
  C.painter.glow(X, Z + 8, 24, PINK, 0.55);

  // the funhouse under a striped big-top
  const fx = 90, fz = -56;
  const fun = tower(C, 'giggles-funhouse', {
    x: fx, z: fz, w: 30, d: 24, nx: 5, nz: 4, levels: 2, levelH: 4.8, style: STYLE.STUCCO, color: red, hp: 20,
    colorFn: (i) => (i % 2 ? cream : red),
  });
  const mid = fun.g.at(2, 1, 1);
  C.sys.trim('cone', { x: fx, y: 9.6 + 5.5, z: fz, sx: 28, sy: 11, sz: 24, color: red, cell: mid });
  C.sys.trim('cone', { x: fx, y: 9.6 + 8.4, z: fz, sx: 14.6, sy: 5.8, sz: 12.6, color: cream, cell: mid });
  C.sys.trim('bulb', { x: fx, y: 22, z: fz, sx: 2.4, sy: 2.4, sz: 2.4, color: GOLD, boost: 1.4, cell: mid, anim: [ANIM.BLINK, 0, 1] });
  bulbRow(C, faceCells(fun.g, '+z', 1, 1), '+z', facePos(fun.g, '+z'), 9.9, GOLD);
  bulbRow(C, faceCells(fun.g, '-x', 1, 1), '-x', facePos(fun.g, '-x'), 9.9, PINK);
}

function buildDome(C) {
  const X = -66, Z = -184, R = 26;
  const s = C.sys.create('silver-dome', { x: X, z: Z, climbable: false, collapseFrac: 0.5, levelFrac: 0.4, maxCant: 1 });
  const ring = s.ring({ x: X, z: Z, radius: R + 0.5, segments: 20, levels: 2, depth: 5, style: STYLE.STUCCO, color: 0x8d8898, coreColor: 0x45424e, hp: 26 });
  const baseY = 9;
  const bands = 7;
  const silver = new THREE.Color(0xaab2c4);
  let prev = ring.seg[1];
  const dLat = (Math.PI / 2 - 0.12) / bands;
  for (let b = 0; b < bands; b++) {
    const lat = (b + 0.5) * dLat;
    const n = Math.max(6, Math.round((2 * Math.PI * R * Math.cos(lat)) / 7.6));
    const row = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const rr = R - 1;
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-lat, a, 0, 'YXZ'));
      const w = (2 * Math.PI * rr * Math.cos(lat)) / n * 1.08;
      const c = s.cell(X + Math.sin(a) * Math.cos(lat) * rr, baseY + Math.sin(lat) * rr, Z + Math.cos(a) * Math.cos(lat) * rr,
        w, rr * dLat * 1.08, 2.2, { q, level: 2 + b, col: `d${b}_${i}`, color: silver, style: STYLE.DOME, faces: 63, hp: 24, grounded: false, u: i * w, w: 0 });
      // held up by the nearest panel below
      let best = prev[0], bd = 1e9;
      for (const p of prev) {
        const d = (p.x - c.x) ** 2 + (p.z - c.z) ** 2;
        if (d < bd) { bd = d; best = p; }
      }
      c.down.push(best.i);
      row.push(c);
    }
    row.forEach((c, i) => c.lat.push(row[(i + 1) % n].i, row[(i + n - 1) % n].i));
    prev = row;
  }
  const cap = s.cell(X, baseY + R - 1.2, Z, 9, 2.2, 9, { level: 2 + bands, col: 'cap', color: silver, style: STYLE.DOME, hp: 24, grounded: false });
  cap.down.push(...prev.map((c) => c.i));
  C.sys.trim('cyl', { x: X, y: baseY + R + 3, z: Z, sx: 1, sy: 7, sz: 1, color: 0xc8c8d8, cell: cap });
  C.sys.trim('bulb', { x: X, y: baseY + R + 7, z: Z, sx: 2.6, sy: 2.6, sz: 2.6, color: RED, boost: 1.4, cell: cap, anim: [ANIM.BLINK, 0, 0.7] });
  // ring of light where the dome meets the drum
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    const c = ring.seg[1][i];
    C.sys.trim('neon', { x: X + Math.sin(a) * (R + 0.7), y: baseY + 0.2, z: Z + Math.cos(a) * (R + 0.7), yaw: a, sx: 8.4, sy: 0.55, sz: 0.55, color: i % 2 ? CYAN : PURPLE, boost: 1.5, cell: c, anim: [ANIM.PULSE, i / 10, 0.5] });
  }
  const rect = C.atlas.rect(640, 128, (ctx, W, H) => {
    ctx.fillStyle = '#0b0a18';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#cfd8ff';
    ctx.lineWidth = 6;
    ctx.strokeRect(5, 5, W - 10, H - 10);
    neonText(ctx, 'THE SILVER DOME', W / 2, H / 2 + 4, { size: 80, color: '#9fc4ff', maxWidth: W - 30 });
  });
  wallSign(C, s, ring.seg[1].slice(0, 2).concat(ring.seg[1].slice(-2)), rect, { x: X, y: 6, z: Z + R + 1.4, w: 26, h: 5.2, color: 0x9fc4ff, anim: [ANIM.FLICKER, 0.4, 0] });
  C.painter.glow(X, Z + R + 6, 34, 0x8aa0ff, 0.55, 1.3, 0.8);
}

function buildBridges(C) {
  const spans = [[-27, 27, true], [-134, -110, false], [110, 134, false]];
  spans.forEach(([x0, x1, main], n) => {
    const s = C.sys.create(`bridge-${n}`, { x: (x0 + x1) / 2, z: 80, deck: true, solid: false, climbable: false });
    const nx = Math.round((x1 - x0) / 6.7), nz = 6;
    const sx = (x1 - x0) / nx, sz = (99 - 61) / nz;
    const cells = [];
    for (let i = 0; i < nx; i++) {
      for (let k = 0; k < nz; k++) {
        const edge = i === 0 || i === nx - 1;
        const c = s.cell(x0 + sx * (i + 0.5), -0.6, 61 + sz * (k + 0.5), sx, 1.44, sz, {
          level: 0, color: new THREE.Color(edge ? 0x4a4652 : 0x1c1b23), style: STYLE.DECK, faces: 63, hp: 40, col: `${i}_${k}`, grounded: true,
        });
        cells.push(c);
        if (edge) {
          const px = i === 0 ? x0 + 0.4 : x1 - 0.4;
          C.sys.trim('box', { x: px, y: 2.0, z: c.z, sx: 0.5, sy: 0.4, sz, color: main ? 0xd9a23a : 0x8a8694, cell: c });
          for (const dz of [-2, 0, 2]) C.sys.trim('box', { x: px, y: 1.0, z: c.z + dz, sx: 0.35, sy: 1.8, sz: 0.35, color: 0x6a6674, cell: c });
          if (main) C.sys.trim('neon', { x: px + (i === 0 ? -0.5 : 0.5), y: -0.2, z: c.z, sx: 0.3, sy: 0.35, sz: sz * 0.96, color: CYAN, boost: 1.4, cell: c });
          // stone arch ribs below the deck
          C.sys.trim('box', { x: px, y: -1.9 - Math.abs(c.z - 80) * 0.07, z: c.z, sx: 1.2, sy: 1.1, sz, color: 0x6c6572, cell: c });
        }
        if (main && (i === 3 || i === 4) && k % 1 === 0) {
          const lx = (x0 + x1) / 2 + (i === 3 ? -0.55 : 0.55);
          C.sys.trim('box', { x: lx, y: 0.15, z: c.z, sx: 0.4, sy: 0.06, sz, color: 0xc99a22, cell: c });
        }
      }
    }
    for (const z of [65, 80, 95]) {
      for (const [x, yaw] of [[x0 + 1.6, 0], [x1 - 1.6, Math.PI]]) {
        const cell = cells.find((c) => x >= c.ax0 && x <= c.ax1 && z >= c.az0 && z <= c.az1);
        C.props.add('lamp', x, z, { y: 0.12, yaw, cell });
      }
    }
  });
}

// ---------------------------------------------------------------------------- the city

export function buildReno(C) {
  C.groundStatic = groundStatic;
  const P = C.painter;
  paint(P);

  buildArch(C);
  buildClown(C);
  buildDome(C);
  buildBridges(C);

  // --- Lucky Paws: the warm gold-windowed tower west of the arch
  {
    const { s, g } = tower(C, 'lucky-paws', { x: -53, z: -92, w: 42, d: 42, nx: 7, nz: 7, levels: 20, style: STYLE.CASINO, color: 0x4a2a38 });
    parapet(C, s, g, 0xd9a23a);
    cornerNeon(C, s, g, PINK);
    floorBand(C, s, g, 19, PINK);
    floorBand(C, s, g, 2, GOLD);
    floorBand(C, s, g, 13, PINK, { boost: 1.8, faces: ['+z', '+x'] });
    marquee(C, s, g, '+z', { text: 'LUCKY PAWS', sub: '777  LOOSEST SLOTS IN TOWN', color: '#ff3fb4', glowKey: 'paws' });
    marquee(C, s, g, '+x', { text: 'LUCKY PAWS', color: '#ff3fb4', glowKey: 'paws' });
    rooftopSign(C, s, g, '+z', { text: 'LUCKY PAWS', sub: 'CASINO  &  HOTEL', color: '#ff3fb4', w: 38, h: 12 });
    roofClutter(C, g, ['ac', 'ac', 'dish', 'watertower']);
    searchlight(C, s, -66, 91, -104, PINK, 0.3);
  }
  // --- Comstock Crown: blue glass with a jewelled crown
  {
    const { s, g } = tower(C, 'comstock-crown', { x: 52, z: -92, w: 39, d: 39, nx: 6, nz: 6, levels: 23, style: STYLE.GLASS, color: 0x22406e, hp: 19 });
    parapet(C, s, g, 0x8fd8ff, { h: 1.6 });
    cornerNeon(C, s, g, CYAN, { thick: 0.9 });
    floorBand(C, s, g, 22, CYAN, { yOff: 0.5, thick: 0.7 });
    floorBand(C, s, g, 21, PURPLE);
    for (const face of ['+z', '-z', '+x', '-x']) {
      const p = facePos(g, face);
      faceCells(g, face, 22, 22).forEach((c, i) => {
        const h = i === 2 || i === 3 ? 9 : i % 2 ? 4 : 6.5;
        C.sys.trim('pyramid', { x: p.nz ? c.x : p.x - p.nx * 1.2, y: g.height + h / 2 + 1.4, z: p.nz ? p.z - p.nz * 1.2 : c.z, sx: 3.2, sy: h, sz: 3.2, color: 0xd9a23a, cell: c });
        C.sys.trim('bulb', { x: p.nz ? c.x : p.x - p.nx * 1.2, y: g.height + h + 2.3, z: p.nz ? p.z - p.nz * 1.2 : c.z, sx: 1.8, sy: 1.8, sz: 1.8, color: i % 2 ? CYAN : 0xffffff, boost: 2.0, cell: c, anim: [ANIM.PULSE, i * 0.2, 0.8] });
      });
    }
    marquee(C, s, g, '+z', { text: 'COMSTOCK CROWN', sub: 'EAT LIKE A SILVER BARON', color: '#2fe6ff', glowKey: 'crown' });
    marquee(C, s, g, '-x', { text: 'THE CROWN', color: '#2fe6ff', glowKey: 'crown' });
    searchlight(C, s, 64, 104, -104, CYAN, 2.2);
    searchlight(C, s, 40, 104, -82, 0xffffff, 4.1);
  }
  // --- flanking hotels behind the two front towers
  {
    const { s, g } = tower(C, 'high-sierra', { x: -93, z: -92, w: 24, d: 32, nx: 4, nz: 5, levels: 13, style: STYLE.OFFICE, color: 0x6a5874 });
    parapet(C, s, g, 0x9a8aa8);
    floorBand(C, s, g, 12, PURPLE);
    const rect = C.atlas.rect(110, 560, (ctx, W, H) => {
      ctx.fillStyle = '#12061e';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = '#b86aff';
      ctx.lineWidth = 8;
      ctx.strokeRect(5, 5, W - 10, H - 10);
      'HOTEL'.split('').forEach((ch, i) => neonText(ctx, ch, W / 2, 66 + i * 106, { size: 96, color: '#c07aff' }));
    });
    wallSign(C, s, faceCells(g, '+z', 4, 9).filter((c) => c.x > -92), rect, { x: -85, y: 34, z: -75.6, w: 5.4, h: 27, anim: [ANIM.FLICKER, 0.15, 0], color: PURPLE });
    roofClutter(C, g, ['watertower', 'ac', 'dish']);
  }
  {
    const { s, g } = tower(C, 'sagebrush', { x: 93, z: -92, w: 24, d: 32, nx: 4, nz: 5, levels: 10, style: STYLE.BRICK, color: 0x7c3b2c });
    parapet(C, s, g, 0xb89a7a);
    rooftopSign(C, s, g, '+z', { text: 'SAGEBRUSH', sub: 'SUITES', color: '#36ff8a', w: 22, h: 8 });
    floorBand(C, s, g, 1, GREEN, { faces: ['+z', '-x'] });
    roofClutter(C, g, ['watertower', 'ac', 'ac']);
  }
  // --- the two casinos that frame the plaza, one for each star
  {
    const { s, g } = tower(C, 'catnip-palace', { x: -86, z: -12, w: 36, d: 54, nx: 6, nz: 8, levels: 11, style: STYLE.CASINO, color: 0x46205e });
    parapet(C, s, g, 0xb060e0);
    cornerNeon(C, s, g, PURPLE);
    floorBand(C, s, g, 10, PINK);
    floorBand(C, s, g, 6, PURPLE, { faces: ['+x', '+z'] });
    marquee(C, s, g, '+x', { text: 'CATNIP PALACE', sub: 'ONE NIGHT ONLY: DANZIG', color: '#d860ff', photo: 'danzig', glowKey: 'catnip' });
    marquee(C, s, g, '+z', { text: 'CATNIP PALACE', color: '#d860ff', glowKey: 'catnip' });
    rooftopSign(C, s, g, '+x', { text: 'CATNIP PALACE', color: '#d860ff', w: 40, h: 9 });
    roofClutter(C, g, ['ac', 'ac', 'dish']);
  }
  {
    const { s, g } = tower(C, 'golden-bone', { x: 86, z: -12, w: 36, d: 54, nx: 6, nz: 8, levels: 13, style: STYLE.CASINO, color: 0x5c4016 });
    parapet(C, s, g, 0xffd060);
    cornerNeon(C, s, g, GOLD);
    floorBand(C, s, g, 12, GOLD);
    floorBand(C, s, g, 8, RED, { faces: ['-x', '+z'] });
    marquee(C, s, g, '-x', { text: 'THE GOLDEN BONE', sub: 'ALL YOU CAN FETCH BUFFET', color: '#ffb52a', photo: 'pumpkin', glowKey: 'bone' });
    marquee(C, s, g, '+z', { text: 'THE GOLDEN BONE', color: '#ffb52a', glowKey: 'bone' });
    rooftopSign(C, s, g, '-x', { text: 'GOLDEN BONE', color: '#ffb52a', w: 36, h: 9 });
    roofClutter(C, g, ['watertower', 'ac', 'dish']);
  }
  // --- Pumpkin's diner, west of the arch
  {
    const { s, g } = tower(C, 'pumpkins-diner', { x: -52, z: -57, w: 24, d: 16, nx: 4, nz: 3, levels: 2, style: STYLE.OFFICE, color: 0xa02838, hp: 18 });
    parapet(C, s, g, 0xe8e4da);
    floorBand(C, s, g, 0, CYAN, { yOff: 0.5 });
    floorBand(C, s, g, 1, PINK, { yOff: 0.5 });
    photoBoard(C, s, faceCells(g, '+z', 1, 1), PHOTOS.pumpkin, { x: -52, y: 17.2, z: -51, w: 13, h: 13, border: '#2fe6ff', caption: "PUMPKIN'S DINER" });
    C.painter.glow(-52, -45, 16, CYAN, 0.45, 1.3, 0.8);
  }
  // --- north row
  {
    const { s, g } = tower(C, 'midnight-ace', { x: 60, z: -184, w: 32, d: 32, nx: 5, nz: 5, levels: 18, style: STYLE.GLASS, color: 0x2a2438, hp: 19 });
    cornerNeon(C, s, g, 0xdfe8ff, { chase: true });
    floorBand(C, s, g, 17, RED);
    rooftopSign(C, s, g, '+z', { text: 'MIDNIGHT ACE', color: '#ff3048', w: 30, h: 8 });
    searchlight(C, s, 72, 81, -196, RED, 5.3);
    roofClutter(C, g, ['dish', 'ac']);
  }

  const outer = [
    // x, z, w, d, levels, style, color, neon, sign
    [-183, -183, 40, 40, 8, STYLE.BRICK, 0x6e3428, null, 'BUFFET'],
    [183, -183, 38, 38, 12, STYLE.OFFICE, 0x5a6478, CYAN, null],
    [-183, -88, 40, 38, 10, STYLE.CASINO, 0x3a2a50, PINK, 'KENO'],
    [183, -88, 40, 38, 8, STYLE.BRICK, 0x7a5236, null, 'PAWN'],
    [-183, -6, 38, 46, 6, STYLE.BRICK, 0x6a2e34, null, 'TACOS'],
    [183, -6, 38, 46, 9, STYLE.OFFICE, 0x6c6258, GOLD, null],
    [-214, -183, 16, 40, 5, STYLE.OFFICE, 0x4a4458, null, null],
    [214, -88, 16, 36, 6, STYLE.BRICK, 0x5a3a30, null, null],
    [-214, 172, 18, 36, 4, STYLE.BRICK, 0x744030, null, null],
    [-176, 172, 40, 40, 8, STYLE.OFFICE, 0x5a586a, PURPLE, null],
    [178, 172, 40, 40, 5, STYLE.BRICK, 0x66402e, null, 'BOWL'],
    [-176, 215, 36, 24, 4, STYLE.OFFICE, 0x705a50, null, null],
    [-66, 214, 40, 28, 5, STYLE.BRICK, 0x5c3040, null, 'LOANS'],
    [66, 214, 40, 28, 6, STYLE.OFFICE, 0x44526a, CYAN, null],
    [178, 215, 40, 26, 5, STYLE.GARAGE, 0x75717c, null, null],
  ];
  outer.forEach(([x, z, w, d, levels, style, color, neon, sign], n) => {
    const { s, g } = tower(C, `block-${n}`, { x, z, w, d, nx: Math.max(2, Math.round(w / 7)), nz: Math.max(2, Math.round(d / 7)), levels, style, color });
    parapet(C, s, g, new THREE.Color(color).multiplyScalar(1.7).getHex());
    if (neon) floorBand(C, s, g, levels - 1, neon);
    if (sign) {
      const colors = ['#ff3fb4', '#2fe6ff', '#ffd24a', '#7dff6a'];
      const col = colors[n % colors.length];
      const rect = C.atlas.rect(320, 110, (ctx, W, H) => {
        ctx.fillStyle = '#0d0714';
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = col;
        ctx.lineWidth = 6;
        ctx.strokeRect(5, 5, W - 10, H - 10);
        neonText(ctx, sign, W / 2, H / 2 + 3, { size: 78, color: col, maxWidth: W - 24 });
      });
      wallSign(C, s, faceCells(g, '+z', 1, 2), rect, { x, y: 9.6, z: z + d / 2 + 0.25, w: Math.min(18, w - 6), h: Math.min(18, w - 6) * 0.344, anim: [ANIM.FLICKER, n * 0.17, 0], color: new THREE.Color(col).getHex() });
      C.painter.glow(x, z + d / 2 + 6, 17, new THREE.Color(col).getHex(), 0.5, 1.4, 0.8);
    }
    roofClutter(C, g, n % 3 === 0 ? ['watertower', 'ac'] : ['ac', 'dish']);
  });

  // --- south bank
  {
    const { s, g } = tower(C, 'jackrabbit-motel', { x: -66, z: 164, w: 60, d: 16, nx: 9, nz: 2, levels: 2, style: STYLE.BRICK, color: 0x1f6670, hp: 16 });
    parapet(C, s, g, 0xf0d8a0);
    floorBand(C, s, g, 1, GOLD, { yOff: 0.5, faces: ['-z', '+z'] });
    rooftopSign(C, s, g, '-z', { text: 'JACKRABBIT MOTEL', sub: 'VACANCY', color: '#7dff6a', w: 32, h: 9 });
  }
  {
    const { s, g } = tower(C, 'silver-spurs', { x: 64, z: 166, w: 36, d: 32, nx: 5, nz: 5, levels: 9, style: STYLE.CASINO, color: 0x42424e });
    parapet(C, s, g, 0xcfd4e0);
    cornerNeon(C, s, g, RED);
    floorBand(C, s, g, 8, RED);
    rooftopSign(C, s, g, '-z', { text: 'SILVER SPURS', color: '#ff3048', w: 32, h: 8.5 });
    marquee(C, s, g, '-z', { text: 'SILVER SPURS', sub: 'BOOTS WELCOME', color: '#ff4058', glowKey: 'spurs' });
    roofClutter(C, g, ['watertower', 'ac']);
  }

  // --- street furniture
  const lampList = [];
  for (let z = -112; z <= 44; z += 26) {
    if (Math.abs(z - ARCH_Z) < 14) continue;
    lampList.push([-24.5, z, 0], [24.5, z, Math.PI]);
  }
  for (let z = 146; z <= 224; z += 26) lampList.push([-24.5, z, 0], [24.5, z, Math.PI]);
  for (const x of [-190, -158, -96, -66, 66, 96, 158, 190]) {
    lampList.push([x, -143, -Math.PI / 2], [x, 24, -Math.PI / 2], [x, 141, Math.PI / 2]);
  }
  lamps(C, lampList, { radius: 15, alpha: 0.5 });
  const walk = [];
  for (let x = -216; x <= 216; x += 24) {
    if (Math.abs(x) < 34 || Math.abs(Math.abs(x) - 122) < 17) continue;
    walk.push([x, 59.5, -Math.PI / 2], [x, 100.5, Math.PI / 2]);
  }
  lamps(C, walk, { kind: 'globe', radius: 11, alpha: 0.6, color: 0xffd8a0 });
  for (let x = -228; x <= 228; x += 12) {
    if (Math.abs(x) < 32 || Math.abs(Math.abs(x) - 122) < 17) continue;
    C.props.add(C.rand() < 0.5 ? 'tree' : 'pine', x + C.rand.range(-2, 2), 50 + C.rand.range(-1, 1), {});
    C.props.add(C.rand() < 0.5 ? 'tree' : 'pine', x + C.rand.range(-2, 2), 110 + C.rand.range(-1, 1), {});
  }
  for (const [x, z] of [[-60, 20], [60, 20], [-60, -40], [60, -40], [-42, 21], [42, 21]]) C.props.add('pine', x, z, {});

  // parked cars along the kerbs
  for (let z = -108; z <= 40; z += 13) {
    if (z > -66 && z < -38) continue;
    if (C.rand() < 0.72) car(C, -18.6, z, 0, C.rand() < 0.2 ? 'taxi' : undefined);
    if (C.rand() < 0.72) car(C, 18.6, z + 4, Math.PI, C.rand() < 0.2 ? 'taxi' : undefined);
  }
  for (let x = -200; x <= 200; x += 16) {
    if (Math.abs(x) < 34 || Math.abs(Math.abs(x) - 122) < 18) continue;
    if (C.rand() < 0.6) car(C, x, -120, Math.PI / 2);
    if (C.rand() < 0.6) car(C, x + 5, 136, -Math.PI / 2);
  }
  car(C, -46, 8, 0.5, 'limo');
  car(C, 47, -26, -0.4, 'limo');
  car(C, 45, 12, 2.0, 'taxi');
  car(C, -44, -30, -1.1, 'taxi');
  car(C, -52, -14, 0.1, 'sports', 0xd23a2e);
  car(C, 55, -8, 3.0, 'sports', 0xf2a91c);
  car(C, -122, -20, 0, 'bus');
  car(C, 122, 60 - 80, 0, 'bus');
  car(C, -90, 36, Math.PI / 2, 'bus');
  // traffic on Virginia and the riverside streets
  const move = (kind, axis, at, pos, dir, speed) => {
    const p = car(C, axis === 'z' ? at : pos, axis === 'z' ? pos : at, 0, kind);
    C.props.drive(p, { axis, at, from: -270, to: 270, dir, speed });
  };
  move('taxi', 'z', -9, -200, 1, 17);
  move('sedan', 'z', -9, -20, 1, 17);
  move('bus', 'z', -9, 170, 1, 15);
  move('sedan', 'z', 9, 210, -1, 18);
  move('pickup', 'z', 9, 60 - 190, -1, 18);
  move('limo', 'z', 9, 40, -1, 14);
  move('sedan', 'x', 133, -150, 1, 20);
  move('sports', 'x', 123, 90, -1, 26);
  move('sedan', 'x', -124, 180, -1, 19);

  // --- the rest of town, fading to the foothills
  const far = [];
  for (let x = -468; x <= 468; x += 30) {
    for (let z = -468; z <= 468; z += 30) {
      if (Math.abs(x) < 266 && Math.abs(z) < 266) continue;
      if (C.rand() < (C.low ? 0.65 : 0.34) || (z > RIVER0 - 20 && z < RIVER1 + 20)) continue;
      const tall = C.rand() < 0.05 && Math.abs(x) < 200 && z < 0;
      const h = tall ? C.rand.range(45, 90) : C.rand.range(6, 24);
      far.push({
        x: x + C.rand.range(-7, 7), z: z + C.rand.range(-7, 7), y: 0, w: C.rand.range(12, 22), d: C.rand.range(12, 22), h,
        color: C.rand.pick([0x2c2638, 0x352838, 0x24283c, 0x3a2e30]),
        style: C.rand.pick([STYLE.OFFICE, STYLE.BRICK, STYLE.CASINO, STYLE.OFFICE]),
      });
    }
  }
  backdrop(C, far);

  // --- the Truckee
  const water = waterMesh(-330, RIVER0 + 0.6, 330, RIVER1 - 0.6, -1.25, waterMaterial(C.U, {
    deep: 0x0b2236, shallow: 0x1c4a52, quality: C.quality, flow: [2.6, 0.15], chop: 1.25, shores: [[RIVER0 + 0.75, -1], [RIVER1 - 0.75, 1]],
    lights: [[-86, 40, -12, 0xd060ff], [-24, 12, 58, 0xffc878], [24, 12, 102, 0x2fe6ff], [64, 34, 166, 0x9a3a70], [-66, 14, 164, 0x7dff6a], [86, 40, -12, 0xffb52a], [-160, 12, 100, 0xffd8a0], [160, 12, 60, 0xff3fb4]],
  }));
  C.group.add(water);
  C.disposables.push(water.geometry, water.material);

  // --- Sierra Nevada
  const sierra = mountainRing({
    radius: 650, depth: 210, seed: 9,
    heightAt: (a) => {
      // tall to the west and north, low brown hills to the east
      const west = Math.max(0, -Math.sin(a)), north = Math.max(0, -Math.cos(a));
      return 82 + 130 * Math.max(west, north * 0.95) + 24 * Math.sin(a * 5) * Math.sin(a * 2 + 1);
    },
    rock: 0x14122a, rockHi: 0x2b2850, snow: 0x8694cc, snowLine: 112, haze: 0x43225f, hazeAmount: 0.9,
    light: new THREE.Vector3(-0.75, 0.5, 0.35), lightColor: 0x98aaf0, ambient: 0.3, hazeHeight: 125,
  });
  const foot = mountainRing({
    radius: 540, depth: 100, seed: 23, rows: 8,
    heightAt: (a) => 30 + 18 * Math.sin(a * 3) + 10 * Math.sin(a * 7 + 2),
    rock: 0x14102a, rockHi: 0x221c42, haze: 0x3c1f58, hazeAmount: 0.8,
    light: new THREE.Vector3(-0.75, 0.5, 0.35), lightColor: 0x98aaf0, ambient: 0.5, hazeHeight: 26,
  });
  C.group.add(sierra, foot);
  C.disposables.push(sierra.geometry, sierra.material, foot.geometry, foot.material);

  return {
    xs: samples(-GROUND_EXTENT, GROUND_EXTENT, 40),
    zs: samples(-GROUND_EXTENT, GROUND_EXTENT, 40, [RIVER0, RIVER0 + 2, RIVER1 - 2, RIVER1]),
    groundHeight: groundStatic,
    isWater: (x, z) => z > RIVER0 + 1 && z < RIVER1 - 1,
    spawns: [new THREE.Vector3(-35, 0, -10), new THREE.Vector3(35, 0, -10), new THREE.Vector3(0, 0, -86), new THREE.Vector3(0, 0, 22)],
    preview(t, position, target) {
      // a slow sweep up Virginia Street that keeps the Arch in shot
      const a = Math.sin(t * 0.085) * 0.8;
      const d = 148 + 34 * Math.sin(t * 0.06 + 1);
      position.set(Math.sin(a) * d, 46 + 28 * (0.5 - 0.5 * Math.cos(t * 0.11)), ARCH_Z + Math.cos(a) * d);
      target.set(Math.sin(t * 0.05) * 8, 34, ARCH_Z - 8);
    },
    theme: {
      night: true,
      uNight: 1,
      wet: 0.85,
      skyTop: 0x02030f, skyMid: 0x130f3c, skyHor: 0x43225f, skyLow: 0x140c26,
      moonDir: new THREE.Vector3(0.34, 0.36, -0.87),
      glintDir: new THREE.Vector3(0.34, 0.36, -0.87), glint: 0x7c8cd8,
      sky: { moonSize: 0.052, glowA: 0x9c2c86, glowB: 0x0c3a58, clouds: { cover: 0.52, lit: 0x8c9cd8, dark: 0x100e2a, under: 0x4c1c58 } },
      fog: [0x2c1a4c, 330, 1500],
      mist: { dir: new THREE.Vector3(0.1, 0.05, -1), color: 0x7a2c78, amount: 0.6, density: 0.0036, falloff: 0.026, start: 100, max: 0.8 },
      hemi: [0x7f86f0, 0x3c1c40, 0.78],
      sun: { color: 0xa8bcff, intensity: 2.0, dir: new THREE.Vector3(-0.5, 0.7, 0.46) },
      rim: { color: 0xff48b4, intensity: 1.75, dir: new THREE.Vector3(0.66, 0.34, -0.66) },
      fill: { color: 0x28c8ff, intensity: 0.75, dir: new THREE.Vector3(-0.86, 0.22, -0.26) },
      points: [[0, 30, -38, 0xff6ac0, 0.9, 130], [-56, 16, -6, 0xc060ff, 0.75, 100], [56, 16, -6, 0xffa830, 0.7, 100]],
      groundLight: 0.72,
      look: {
        sunColor: 0x8c9cff, rays: 0.3, envIntensity: 0.5,
        grade: { lift: [0.004, -0.002, 0.012], gamma: [1.0, 0.98, 1.05], gain: [1.03, 0.98, 1.07], saturation: 1.12, contrast: 1.07, vignette: 0.32 },
      },
    },
  };
}
