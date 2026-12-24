// MOUNT ROSE YETI: a hunched, shaggy knuckle-walker with ram horns, a slate-blue face, icicle beard,
// ice crystals on the back and glowing frost eyes.
import * as THREE from 'three';
import { Clay } from '../lib/sdf.js';
import { addSkinned, addStamped, addEyes, addLids, pawClay, pawMatrix, makeSkeleton, limbJoints, mirror, SIDES, add3, V } from './common.js';
import { xf, along } from '../lib/builder.js';
import { fbm, noise3, smooth, lerp, rng } from '../lib/noise.js';

const H = 28;
const PI = Math.PI;

const RIG = {
  hips: [0, 9.8, -0.8], spine: [0, 12.8, -0.7], chest: [0, 16.0, -0.2],
  necks: [[0, 19.0, 0.9]], head: [0, 21.0, 2.2],
  jaw: [0, 20.1, 2.9], tongue: [0, 19.8, 4.0],
  ear: [2.75, 21.7, 1.7],
  eye: [1.05, 22.15, 4.5],
  arm: { ua: [5.7, 18.0, 0.1], fa: [9.3, 13.3, 0.1], ha: [10.3, 8.3, 1.8], cl: [10.7, 6.5, 2.7] },
  leg: { th: [3.0, 9.0, -0.9], sh: [3.9, 5.4, 1.4], mt: [3.9, 2.7, -0.7], ft: [4.0, 1.5, 0.7] },
  tail: [],
};

const C = (hex) => new THREE.Color(hex);
const FUR = C(0xe6edf8);
const FUR_SHADE = C(0x93a9cf);
const FUR_WARM = C(0xf4f2ee);
const SKIN = C(0x46597e);
const SKIN_DARK = C(0x26324c);
const HORN = C(0x9a8a70);
const HORN_DARK = C(0x41362a);
const ICE = C(0xbfeaff);

function bodyClay() {
  const c = new Clay();
  c.ellipsoid([0, 9.8, -0.9], [3.7, 3.1, 3.3], { bone: 'hips', k: 1.6 });
  c.ellipsoid([0, 12.6, -0.4], [4.0, 3.5, 3.3], { bone: 'spine', k: 1.8 });
  c.ellipsoid([0, 16.3, 0.1], [5.6, 4.0, 3.8], { bone: 'chest', k: 1.8 });
  c.ellipsoid([0, 18.3, -1.2], [4.9, 3.5, 3.5], { bone: 'chest', k: 1.6 });
  c.cone([0, 18.2, 0.2], [0, 20.8, 1.9], 2.7, 2.2, { bone: 'neck', k: 1.3 });
  for (const [suf, s] of SIDES) {
    const m = (p) => mirror(p, s);
    const arm = { g: 'arm' + suf }, leg = { g: 'leg' + suf };
    const A = RIG.arm, L = RIG.leg;
    c.sphere(m([5.0, 17.9, 0.0]), 2.75, { bone: 'chest', k: 1.2 });
    c.sphere(m([5.9, 17.6, 0.1]), 2.3, { bone: 'ua' + suf, k: 0.8, ...arm });
    c.cone(m(A.ua), m(A.fa), 2.05, 1.55, { bone: 'ua' + suf, k: 0.6, ...arm });
    c.cone(m(A.fa), m([10.15, 9.4, 1.4]), 1.6, 2.15, { bone: 'fa' + suf, k: 0.6, ...arm });
    c.cone(m([10.15, 9.4, 1.4]), m(A.ha), 2.0, 1.4, { bone: 'fa' + suf, k: 0.4, ...arm });
    c.cone(m(L.th), m(L.sh), 2.55, 1.75, { bone: 'th' + suf, k: 0.9, ...leg });
    c.cone(m(L.sh), m(L.mt), 1.75, 1.3, { bone: 'sh' + suf, k: 0.6, ...leg });
    c.cone(m(L.mt), m([4.0, 1.7, 0.6]), 1.35, 1.45, { bone: 'mt' + suf, k: 0.5, ...leg });
  }
  return c;
}

function headClay() {
  const c = new Clay();
  const o = (extra) => ({ bone: 'head', k: 0.8, ...extra });
  c.sphere([0, 22.3, 2.1], 2.55, o());
  c.ellipsoid([0, 24.0, 1.6], [1.6, 1.5, 1.9], o({ k: 1.0 }));
  c.ellipsoid([0, 21.35, 4.1], [2.05, 1.4, 1.55], o({ k: 0.55 }));
  c.ellipsoid([0, 21.75, 5.5], [0.82, 0.52, 0.55], o({ k: 0.35 }));
  for (const [, s] of SIDES) {
    c.ellipsoid([s * 1.12, 23.1, 4.15], [1.35, 0.62, 0.95], o({ rot: [8, 0, s * 17], k: 0.4 }));
    c.sphere([s * 1.95, 21.5, 2.9], 1.45, o({ k: 0.9 }));
    c.sphere([s * 1.05, 22.15, 5.05], 0.74, o({ sub: true, k: 0.25 }));
    c.sphere([s * 0.36, 21.62, 6.02], 0.22, o({ sub: true, k: 0.1 }));
  }
  c.ellipsoid([0, 20.15, 4.7], [1.6, 0.72, 1.9], o({ sub: true, k: 0.2 }));
  return c;
}

function jawClay() {
  const c = new Clay();
  const o = (extra) => ({ bone: 'jaw', k: 0.55, ...extra });
  c.ellipsoid([0, 19.6, 3.85], [1.95, 0.85, 1.75], o());
  c.sphere([0, 19.35, 4.6], 0.95, o({ k: 0.6 }));
  c.ellipsoid([0, 20.35, 4.3], [1.4, 0.55, 1.65], o({ sub: true, k: 0.2 }));
  return c;
}

/** 1 inside the bare slate-blue face mask. */
function faceMask(x, y, z) {
  const n = noise3(x * 1.8, y * 1.8, z * 1.8) * 0.12;
  const d = Math.min(
    Math.hypot(x / 2.25, (y - 21.5) / 1.6, (z - 5.0) / 2.0),
    Math.hypot((Math.abs(x) - 1.1) / 1.3, (y - 22.3) / 1.05, (z - 4.7) / 1.5),
  );
  return smooth(1.12, 0.9, d + n);
}

function furColor(color, x, y, z, ny) {
  const n = fbm(x * 0.5, y * 0.5, z * 0.5);
  color.copy(FUR);
  color.lerp(FUR_SHADE, smooth(0.1, -0.85, ny) * 0.8 + Math.max(0, -n) * 0.9);
  color.lerp(FUR_WARM, Math.max(0, n));
}

function furPaint(x, y, z, nx, ny, nz, color, surf) {
  furColor(color, x, y, z, ny);
  surf[0] = 0.85; surf[1] = 0; surf[2] = 0.02;
}

function headPaint(x, y, z, nx, ny, nz, color, surf) {
  furPaint(x, y, z, nx, ny, nz, color, surf);
  const f = faceMask(x, y, z);
  if (f > 0) {
    color.lerp(SKIN, f);
    surf[0] = 0.55; surf[2] = 0;
    const eye = Math.hypot(Math.abs(x) - 1.05, y - 22.15, z - 4.9);
    color.lerp(SKIN_DARK, (1 - smooth(0.65, 1.15, eye)) * 0.85);
    if (y > 21.4 && z > 5.55 && Math.hypot(x / 0.9, (y - 21.8) / 0.55) < 1) color.lerp(SKIN_DARK, 0.75);
  }
  if (ny < -0.15 && z > 2.8 && y < 20.9 && Math.hypot(x / 1.7, (z - 4.7) / 1.9) < 1.05) { color.setRGB(0.05, 0.012, 0.035); surf[0] = 0.4; }
}

function jawPaint(x, y, z, nx, ny, nz, color, surf) {
  furColor(color, x, y, z, ny);
  surf[0] = 0.8; surf[2] = 0.02;
  if (z > 3.4) { color.lerp(SKIN, smooth(19.3, 19.9, y)); surf[0] = 0.55; }
  if (ny > 0.25 && y > 19.7 && Math.abs(x) < 1.45 && z < 5.6) { color.setRGB(0.07, 0.014, 0.04); surf[0] = 0.4; }
}

const skinPaint = (x, y, z, nx, ny, nz, color, surf) => {
  color.copy(SKIN).lerp(SKIN_DARK, smooth(0.0, -0.8, ny) * 0.7 + Math.max(0, noise3(x, y, z)) * 0.4);
  surf[0] = 0.6; surf[1] = 0; surf[2] = 0;
};

function buildHead(ctx) {
  const tooth = (pts, r, bone, color = 0xfdf6e3) => ctx.mesh.addTube(pts.map(V), { radius: (t) => r * (1 - t * 0.9), radial: 7, segments: 6, color, surf: [0.2, 0, 0.06], skin: () => bone, capStart: false });
  for (const [, s] of SIDES) {
    // underbite tusks and small teeth
    tooth([[s * 1.22, 19.95, 5.0], [s * 1.45, 20.75, 5.6], [s * 1.38, 21.6, 5.6]], 0.34, 'jaw');
    for (let i = 0; i < 3; i++) tooth([[s * (0.18 + i * 0.34), 20.0, 5.3 - i * 0.14], [s * (0.18 + i * 0.34), 20.48, 5.42 - i * 0.15]], 0.15, 'jaw');
    tooth([[s * 0.95, 20.75, 5.3], [s * 0.98, 20.05, 5.45]], 0.2, 'head');
    for (let i = 0; i < 2; i++) tooth([[s * (0.22 + i * 0.34), 20.75, 5.55 - i * 0.1], [s * (0.22 + i * 0.34), 20.42, 5.57 - i * 0.1]], 0.14, 'head');
    // curled ram horns with growth ridges
    const horn = [[s * 1.45, 23.6, 2.3], [s * 3.3, 25.0, 1.3], [s * 4.85, 23.9, 0.3], [s * 5.15, 21.8, 0.55], [s * 4.45, 20.55, 2.0], [s * 4.15, 21.0, 3.45], [s * 4.75, 22.15, 3.95]];
    ctx.mesh.addTube(horn.map(V), {
      radius: (t) => (1.2 - t * 1.05) * (1 + 0.09 * Math.sin(t * 95)), radial: 12, segments: 56, surf: [0.45, 0.05, 0], skin: () => 'head',
      colorFn: (p, t, c) => c.copy(HORN).lerp(HORN_DARK, Math.max(0, -Math.sin(t * 95)) * 0.6 + smooth(0.55, 1, t) * 0.5),
    });
    // small ears
    const ear = new THREE.SphereGeometry(1, 14, 10);
    ctx.mesh.addGeometry(ear, { matrix: xf([s * 3.05, 21.75, 1.9], [0, s * 30, 0], [0.55, 0.95, 0.35]), bone: 'ear' + (s > 0 ? 'L' : 'R'), color: 0x8496bc, surf: [0.7, 0, 0] });
  }
  const tongue = new THREE.SphereGeometry(1, 14, 10);
  tongue.scale(0.85, 0.2, 1.15);
  ctx.mesh.addGeometry(tongue, { matrix: xf([0, 19.93, 4.3]), bone: 'tongue', color: 0x6a3a86, surf: [0.35, 0, 0.03] });
}

/** A six-sided ice shard from base along dir. */
function shard(ctx, base, dir, len, r, bone) {
  const g = new THREE.CylinderGeometry(0, r, len, 6, 1, false).toNonIndexed();
  g.translate(0, len / 2, 0);
  g.computeVertexNormals();
  ctx.mesh.addGeometry(g, {
    matrix: along(base, dir), bone, surf: [0.08, 0.25, 0.22],
    colorFn: (p, n, c, lx, ly) => c.set(0x5fb8ee).lerp(ICE, Math.max(0, Math.min(1, ly / len))),
  });
}

function buildIce(ctx) {
  const rand = rng(91);
  // icicle beard
  for (let i = 0; i < 11; i++) {
    const u = (i / 10) * 2 - 1;
    const len = 2.5 - Math.abs(u) * 1.3 + rand() * 0.7;
    shard(ctx, [u * 1.65, 19.0 + Math.abs(u) * 0.35, 4.95 - u * u * 1.1], [u * 0.12, -1, 0.12], len, 0.34 - Math.abs(u) * 0.08, 'jaw');
  }
  // crystals erupting from the hump and shoulders
  const spots = [
    [[0, 21.3, -2.2], [0, 1, -0.55], 4.6, 1.0, 'chest'],
    [[1.7, 20.5, -2.9], [0.4, 0.8, -0.7], 3.6, 0.8, 'chest'],
    [[-1.8, 20.4, -2.9], [-0.45, 0.8, -0.65], 3.9, 0.82, 'chest'],
    [[0.2, 18.6, -4.2], [0, 0.55, -1], 3.4, 0.82, 'chest'],
    [[-2.9, 18.2, -3.4], [-0.6, 0.45, -0.8], 2.7, 0.65, 'chest'],
    [[2.8, 18.0, -3.5], [0.65, 0.4, -0.8], 2.5, 0.62, 'chest'],
    [[5.8, 19.8, -0.6], [0.5, 1, -0.25], 2.8, 0.66, 'uaL'],
    [[-5.8, 19.8, -0.6], [-0.5, 1, -0.25], 3.1, 0.7, 'uaR'],
    [[6.9, 19.0, -0.8], [1, 0.6, -0.35], 2.0, 0.5, 'uaL'],
    [[-6.9, 19.0, -0.8], [-1, 0.6, -0.35], 2.0, 0.5, 'uaR'],
  ];
  for (const [p, d, len, r, bone] of spots) {
    shard(ctx, p, d, len, r, bone);
    shard(ctx, [p[0] + (rand() - 0.5) * 1.1, p[1] - 0.2, p[2] + (rand() - 0.5) * 0.8], [d[0] + (rand() - 0.5) * 0.9, d[1], d[2] + (rand() - 0.5) * 0.5], len * 0.55, r * 0.65, bone);
  }
  // frozen elbows
  for (const [suf, s] of SIDES) {
    for (let i = 0; i < 4; i++) shard(ctx, [s * (10.2 + rand() * 0.6), 12.6 - i * 0.8, -1.1 - rand() * 0.4], [s * 0.25, -0.75, -0.7], 1.7 + rand() * 1.2, 0.34, 'fa' + suf);
  }
}

function build(ctx) {
  const joints = limbJoints(RIG, 1.15);
  const body = addSkinned(ctx, bodyClay(), 0.46, furPaint, { joints, soft: 0.6 });
  const head = addSkinned(ctx, headClay(), 0.22, headPaint, { soft: 0.5 });
  const jaw = addSkinned(ctx, jawClay(), 0.2, jawPaint, { iterations: 0 });

  // shag: long blades that hang downward, none on the bare face or inside the mouth
  const flow = (p, n, out) => out.set(p.x * 0.05, -1, -0.15);
  const t = ctx.q.tufts;
  ctx.mesh.addTufts(body, {
    count: Math.round(10500 * t), width: 0.3, lift: 0.3, seed: 5,
    length: (p) => (p.y > 12 && p.z > 2 && Math.abs(p.x) < 3 && p.y < 18.5 ? 0.85 : Math.abs(p.x) > 8 ? 1.75 : 1.35),
    flow,
    colorFn: (p, c, tip) => tip.copy(c).lerp(FUR_WARM, 0.5).multiplyScalar(1.08),
  });
  ctx.mesh.addTufts(head, {
    count: Math.round(3000 * t), width: 0.17, lift: 0.3, seed: 11,
    length: (p) => (faceMask(p.x, p.y, p.z) > 0.02 || (p.z > 3 && p.y < 21 && Math.abs(p.x) < 1.9) ? 0 : p.z > 3.2 ? 0.55 : 1.15),
    flow: (p, n, out) => out.set(p.x * 0.5, p.y - 22.0, -1.6),
    colorFn: (p, c, tip) => tip.copy(c).multiplyScalar(1.1),
  });
  ctx.mesh.addTufts(jaw, {
    count: Math.round(450 * t), width: 0.15, lift: 0.25, seed: 13,
    length: (p) => (p.y < 19.8 ? 1.0 : 0), flow: (p, n, out) => out.set(p.x * 0.2, -1, 0.1),
    colorFn: (p, c, tip) => tip.copy(c).multiplyScalar(1.08),
  });

  buildHead(ctx);
  buildIce(ctx);

  const hands = [], feet = [];
  const handDir = V(RIG.arm.ha).sub(V(RIG.arm.fa)).normalize();
  for (const [suf, s] of SIDES) {
    const hd = [handDir.x * s, handDir.y, handDir.z + 0.15];
    const hp = V(mirror(RIG.arm.ha, s)).addScaledVector(V(hd).normalize(), 1.25).toArray();
    const hm = pawMatrix(hp, hd);
    hands.push({ matrix: hm, bone: 'ha' + suf });
    const fm = pawMatrix(add3(mirror(RIG.leg.ft, s), [s * 0.1, 0.1, 0.5]), [s * 0.2, 0, 1]);
    feet.push({ matrix: fm, bone: 'ft' + suf });
    for (const [matrix, bone, size] of [[hm, 'cl' + suf, 1.85], [fm, 'ft' + suf, 1.75]]) {
      for (let i = 0; i < 4; i++) {
        const u = (i / 3) * 2 - 1;
        const x = u * 0.88 * size * 1.1, z = (1.12 - Math.abs(u) * 0.34) * size;
        const pts = [[x, -0.1 * size, z + 0.32 * size], [x * 1.04, -0.2 * size, z + 0.75 * size], [x * 1.05, -0.62 * size, z + 0.95 * size]].map((p) => V(p).applyMatrix4(matrix));
        ctx.mesh.addTube(pts, { radius: (k) => 0.21 * size * (1 - k * 0.92), radial: 5, segments: 4, color: 0x1b2236, surf: [0.25, 0.1, 0], skin: () => bone, capStart: false });
      }
    }
    // fur cuffs over wrists and ankles come from the limb tufts
  }
  addStamped(ctx, pawClay(1.85, { toes: 4, spread: 1.1 }), 0.3, hands, skinPaint);
  addStamped(ctx, pawClay(1.75, { toes: 4, spread: 1.1 }), 0.3, feet, skinPaint);

  addEyes(ctx, { center: RIG.eye, radius: 0.62, yaw: 10, pitch: 2 });
  addLids(ctx, {
    center: RIG.eye, radius: 0.7, yaw: 10, surf: [0.55, 0, 0], rim: 0x121a2e,
    colorFn: (p, n, c) => c.copy(SKIN).lerp(SKIN_DARK, 0.35),
  });
}

export default {
  id: 'yeti',
  height: H,
  radius: 7,
  skeleton: makeSkeleton(RIG),
  build,
  handFloor: 0.09,
  jawMax: 0.62,
  tongueOut: 0.8,
  earFlop: 0.1,
  lids: { open: -0.95, closed: 0.95, tilt: 0.36, lowerOpen: 0.95, lowerClosed: -0.1 },
  fur: { length: 1.9, body: (x, y, z) => (y > 12 && z > 2 && Math.abs(x) < 3 && y < 18.5 ? 0.6 : Math.abs(x) > 8 ? 1.15 : 1), face: 0.45, paw: 1, minRough: 0.7, density: 0.78, stand: 0.55, comb: 0.85, root: 0.4, tip: 1.2, sheen: 0.6, through: 0.45, clump: 0.6 },
  material: { pattern: 'fur', bump: 0.08, rim: 0x9fd4ff, rimStrength: 0.36, rimPower: 2.8, fill: 0x18223a, ground: 0x0a0c14 },
  eyes: { irisInner: 0x9ff2ff, irisOuter: 0x0a7ee0, sclera: 0x06182a, irisSize: 0.82, pupil: [0.2, 0.2], glow: 0.7, ring: 0x04305a, variantInner: 0xffe0b0, variantOuter: 0xff4020 },
  stance: {
    hy: -0.08, hrx: 0.18, srx: 0.07, crx: 0.19, nrx: -0.1, erx: -0.32, cry: -0.05, ery: 0.04,
    alx: 0.17, aly: -0.92, alz: 0.34, arx: 0.2, ary: -0.93, arz: 0.3,
    flx: 0.1, frx: 0.1, flz: 0.08, frz: -0.08, eyes: 0.95, glare: 0.55, cll: 0.45, clr: 0.45,
  },
  gait: { run: 'quad', stride: 0.24, lift: 0.17, armSwing: 0.3, bob: 0.018 },
  gallop: { pitch: 0.9, hipY: -0.09, hipZ: -0.07, handX: 0.28, handZ: 0.25, handY: 0.09, footZ: -0.12, reach: 0.17 },
  sockets: {
    mouth: ['head', [0, 20.2, 6.2]], eyes: ['head', [0, 22.2, 5.4]], head: ['head', [0, 22, 2.5]],
    chest: ['chest', [0, 16, 4.2]], handL: ['haL', [11.0, 6.4, 3.0]], handR: ['haR', [-11.0, 6.4, 3.0]],
    footL: ['ftL', [4.3, 0.5, 2]], footR: ['ftR', [-4.3, 0.5, 2]], tail: ['hips', [0, 8.5, -4.5]],
  },
  clips(lib) {
    const { P, stance, loop, shot, breathe, walkLegs } = lib;
    loop('idle', (p, t, time, st) => {
      p.set(stance);
      breathe(p, time * 0.8, 1.7);
      p[P.ery] += Math.sin(time * 0.37 + st.seed) * 0.2;
      p[P.erz] += Math.sin(time * 0.29 + st.seed * 2) * 0.09;
      p[P.bx] += Math.sin(time * 0.55) * 0.014;
      p[P.hrz] += Math.sin(time * 0.55) * 0.03;
      // every so often, a snort of frost
      const c = (time + st.seed) % 6.5;
      const s = c > 5.2 && c < 6.1 ? Math.sin(((c - 5.2) / 0.9) * PI) : 0;
      p[P.jaw] += s * 0.55; p[P.erx] -= s * 0.15; p[P.crx] -= s * 0.1;
    });

    // gorilla chest drumming: fists land alternately on the pecs
    const drum = (p, time, amount) => {
      const s = Math.sin(time * 17);
      const hit = (on) => ({ x: on ? -0.2 : 0.22, y: on ? -0.12 : -0.02, z: on ? 0.38 : 0.62 });
      const a = hit(s > 0), b = hit(s <= 0);
      p[P.alx] = lerp(p[P.alx], a.x, amount); p[P.aly] = lerp(p[P.aly], a.y, amount); p[P.alz] = lerp(p[P.alz], a.z, amount);
      p[P.arx] = lerp(p[P.arx], b.x, amount); p[P.ary] = lerp(p[P.ary], b.y, amount); p[P.arz] = lerp(p[P.arz], b.z, amount);
      p[P.ell] = 0.5 * amount; p[P.elr] = 0.5 * amount;
      p[P.shake] = Math.max(p[P.shake], 0.35 * amount);
    };
    const bellow = { hy: -0.03, hrx: -0.04, crx: -0.3, srx: -0.08, erx: -0.3, nrx: -0.1, alx: 0.4, aly: -0.3, alz: 0.4, arx: 0.4, ary: -0.3, arz: 0.4, cry: 0, ery: 0, jaw: 1.05, glare: 1, glow: 0.7, flx: 0.18, frx: 0.18, cll: 0, clr: 0 };
    const win = (t, a, b) => smooth(a, a + 0.06, t) * (1 - smooth(b - 0.06, b, t));
    shot('taunt', [[0, {}], [0.18, bellow, 'out'], [0.82, bellow], [1, {}]], (p, t, time) => { drum(p, time, win(t, 0.16, 0.84)); });
    shot('rage', [[0, {}], [0.2, { hy: -0.15, crx: 0.45, erx: 0.3, alx: 0.1, aly: -0.8, alz: 0.5, arx: 0.1, ary: -0.8, arz: 0.5, glare: 1 }], [0.34, bellow, 'back'], [0.84, bellow], [1, {}]], (p, t, time) => { drum(p, time, win(t, 0.34, 0.86)); });
    loop('victory', (p, t, time) => {
      p.set(stance);
      const c = time % 3.6;
      p[P.crx] = -0.25; p[P.erx] = -0.3; p[P.glare] = 1; p[P.jaw] = 0.5 + Math.sin(time * 4) * 0.45; p[P.cry] = 0;
      p[P.alx] = 0.35; p[P.aly] = -0.3; p[P.alz] = 0.45; p[P.arx] = 0.35; p[P.ary] = -0.3; p[P.arz] = 0.45;
      if (c < 2.1) drum(p, time, Math.min(1, c * 5, (2.1 - c) * 5));
      else {
        // two-fisted hop
        const h = Math.abs(Math.sin(((c - 2.1) / 0.75) * PI));
        p[P.alx] = 0.4; p[P.arx] = 0.4; p[P.aly] = 0.2 + h * 0.7; p[P.ary] = 0.2 + h * 0.7; p[P.alz] = 0.2; p[P.arz] = 0.2;
        p[P.by] = h * 0.05; p[P.fly] = h * 0.14; p[P.fry] = h * 0.14;
      }
    });
    shot('intro', [
      [0, { hy: -0.2, hrx: 0.2, crx: 0.55, erx: 0.3, alx: 0.0, aly: -0.6, alz: 0.55, arx: 0.0, ary: -0.6, arz: 0.55, eyes: 0 }],
      [0.3, { hy: -0.19, hrx: 0.2, crx: 0.52, erx: -0.1, alx: 0.0, aly: -0.6, alz: 0.55, arx: 0.0, ary: -0.6, arz: 0.55, eyes: 1, glow: 1 }],
      [0.48, bellow, 'back'],
      [0.86, bellow],
      [1, {}],
    ], (p, t, time) => { drum(p, time, win(t, 0.48, 0.88)); });

    // Boulder toss: dig one out of the road, haul it back overhead, hurl it
    const thrown = { arx: 0.06, ary: -0.02, arz: 1.0, alx: 0.55, aly: -0.55, alz: -0.15, cry: 0.5, hry: 0.16, crx: 0.36, srx: 0.1, erx: -0.3, ery: -0.35, hz: 0.06, hy: -0.08, flz: 0.26, frz: -0.2, jaw: 0.9, glare: 1, wrx: 0 };
    shot('special', [
      [0, {}],
      [0.13, { hy: -0.17, hrx: 0.2, crx: 0.6, erx: -0.3, arx: -0.05, ary: -0.85, arz: 0.62, alx: 0.4, aly: -0.6, alz: 0.1, cry: 0.1, clr: 1 }, 'out'],
      [0.27, { arx: 0.22, ary: 0.92, arz: -0.28, alx: 0.45, aly: -0.1, alz: 0.55, cry: -0.55, hry: -0.2, crx: -0.34, ery: 0.3, erx: -0.1, hz: -0.05, flz: -0.06, jaw: 0.4, clr: 1, glow: 0.5 }],
      [0.35, thrown, 'in'],
      [0.6, { ...thrown, arx: -0.15, ary: -0.55, arz: 0.75, crx: 0.45 }, 'out'],
      [0.85, { ...thrown, arx: -0.1, ary: -0.6, arz: 0.65, jaw: 0.4 }],
      [1, {}],
    ]);

    // Whiteout: curl into a ball of cold, then burst open and drum the blizzard loose
    const burst = { hy: 0.02, hrx: -0.06, crx: -0.42, srx: -0.14, erx: -0.45, nrx: -0.12, alx: 0.9, aly: 0.3, alz: 0.15, arx: 0.9, ary: 0.3, arz: 0.15, cry: 0, ery: 0, jaw: 1.1, glow: 1, glare: 1, flx: 0.2, frx: 0.2, cll: 1, clr: 1, eyes: 1.2 };
    shot('ultimate', [
      [0, {}],
      [0.28, { hy: -0.2, hrx: 0.24, crx: 0.62, srx: 0.2, erx: 0.4, alx: -0.3, aly: -0.3, alz: 0.55, arx: -0.3, ary: -0.42, arz: 0.55, cry: 0, ery: 0, eyes: 0.15, glow: 0.7, shake: 0.6 }],
      [0.39, burst, 'back'],
      [0.56, burst],
      [0.62, bellow],
      [0.85, bellow],
      [1, {}],
    ], (p, t, time) => {
      if (t > 0.37 && t < 0.85) p[P.shake] = 1;
      drum(p, time, win(t, 0.6, 0.86));
    });

    // knuckle walk: the fists plant opposite the feet
    loop('walk', (p, t, time, st) => {
      p.set(stance);
      const ph = st.phase, s = Math.sin(ph), c = Math.cos(ph);
      walkLegs(p, ph, 0.24, 0.17);
      p[P.hy] += -0.012 + Math.abs(c) * 0.02;
      p[P.hrz] += s * 0.07; p[P.crz] -= s * 0.05; p[P.hry] += c * 0.1; p[P.cry] -= c * 0.2;
      p[P.crx] += 0.1 + Math.abs(s) * 0.04; p[P.erx] -= 0.08;
      p[P.alz] -= c * 0.3; p[P.arz] += c * 0.3;
      p[P.aly] += Math.max(0, -s) * 0.16 - 0.03; p[P.ary] += Math.max(0, s) * 0.16 - 0.03;
    });
  },
};
