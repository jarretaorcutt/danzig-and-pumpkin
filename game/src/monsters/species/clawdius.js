// CLAWDIUS: Dungeness crab emperor. Wide toothed carapace, stalk eyes, huge white-tipped claws,
// eight legs, a gold crown and an imperial cape.
import * as THREE from 'three';
import { Clay } from '../lib/sdf.js';
import { addSkinned, addEyes, addLids, makeSkeleton, mirror, SIDES, add3, V } from './common.js';
import { xf, along } from '../lib/builder.js';
import { fbm, noise3, smooth, lerp } from '../lib/noise.js';
import { P as POSE } from '../anim/pose.js';

const H = 21;
const PI = Math.PI;

const SIDE_Z = [-0.4, -2.3, -3.9];
const sideLeg = (i, s) => ({
  a: [s * (5.2 - i * 0.35), 8.0, SIDE_Z[i]],
  b: [s * (9.9 - i * 0.55), 8.9 - i * 0.2, SIDE_Z[i] - 0.6 - i * 0.7],
  c: [s * (11.7 - i * 0.75), 0.25, SIDE_Z[i] - 0.8 - i * 1.25],
});

const RIG = {
  hips: [0, 6.8, -0.6], spine: [0, 8.4, -0.4], chest: [0, 9.8, -0.2],
  necks: [], head: [0, 12.6, 2.6],
  jaw: [0, 9.0, 4.0],
  ear: [0.42, 13.3, 4.7], ear2: [0.85, 14.7, 6.0],
  eye: [2.0, 16.4, 3.9],
  arm: { ua: [6.3, 9.9, 1.9], fa: [9.7, 8.4, 3.0], ha: [9.9, 9.6, 5.9], cl: [10.0, 10.7, 8.0] },
  leg: { th: [4.3, 7.0, 1.6], sh: [8.0, 8.4, 2.6], mt: [9.2, 4.2, 3.4], ft: [9.6, 0.8, 4.0] },
  tail: [[0, 12.6, -4.6], [0, 9.6, -5.9], [0, 6.6, -6.7], [0, 3.8, -7.2]],
  extra: [],
};
for (const [suf, s] of SIDES) {
  for (let i = 0; i < 3; i++) {
    const L = sideLeg(i, s);
    RIG.extra.push([`sa${suf}${i}`, 'hips', L.a], [`sb${suf}${i}`, `sa${suf}${i}`, L.b]);
  }
}

const C = (hex) => new THREE.Color(hex);
const SHELL = C(0xc4301f);
const SHELL_DARK = C(0x6d1230);
const SHELL_HOT = C(0xf2622a);
const CREAM = C(0xf4d9a8);
const TIP = C(0xfbf1dc);
const GOLD = C(0xffc53a);
const PURPLE = C(0x4a1470);
const PURPLE_DARK = C(0x2a0a44);

const tmp = new THREE.Color();

function shellColor(color, x, y, z, nx, ny, nz) {
  const n = fbm(x * 0.4, y * 0.4, z * 0.4);
  color.copy(SHELL);
  color.lerp(SHELL_DARK, smooth(0.25, 0.9, ny) * 0.65 + Math.max(0, -n) * 0.5);
  color.lerp(SHELL_HOT, Math.max(0, n) * 0.8);
  // cream belly and undersides
  const under = smooth(-0.15, -0.65, ny + noise3(x, y, z) * 0.12);
  color.lerp(CREAM, under * 0.92);
}

function bodyClay() {
  const c = new Clay();
  c.ellipsoid([0, 10.9, -0.4], [7.6, 3.9, 5.0], { bone: 'chest', k: 1.0 });
  c.ellipsoid([0, 12.3, -1.0], [5.6, 3.3, 4.2], { bone: 'chest', k: 1.6 });
  c.ellipsoid([0, 7.9, -0.5], [4.6, 2.7, 3.6], { bone: 'hips', k: 1.4 });
  // saw-toothed front rim of the carapace
  for (let i = 0; i <= 10; i++) {
    const a = lerp(-1.62, 1.62, i / 10);
    const sx = Math.sin(a), cz = Math.cos(a);
    const p = [sx * 7.15, 10.9 + Math.abs(sx) * 0.15, -0.4 + cz * 4.65];
    const q = [sx * 8.55, 11.25 + Math.abs(sx) * 0.35, -0.4 + cz * 5.75];
    if (Math.abs(a) > 0.2) c.cone(p, q, 0.72, 0.1, { bone: 'chest', k: 0.35 });
  }
  // bumps on top
  for (const [x, y, z, r] of [[3.2, 14.4, -0.4, 0.75], [-3.2, 14.4, -0.4, 0.75], [1.5, 14.9, -2.2, 0.65], [-1.5, 14.9, -2.2, 0.65], [4.8, 13.1, -1.9, 0.6], [-4.8, 13.1, -1.9, 0.6], [0, 15.3, -1.2, 0.7]]) {
    c.sphere([x, y, z], r, { bone: 'chest', k: 0.55 });
  }
  // face plate, brow and mouth cavity
  c.ellipsoid([0, 10.6, 3.6], [3.5, 2.4, 1.8], { bone: 'chest', k: 1.2 });
  for (const [, s] of SIDES) c.ellipsoid([s * 2.1, 13.3, 3.3], [1.75, 0.75, 1.35], { bone: 'chest', rot: [0, 0, s * 14], k: 0.5 });
  c.ellipsoid([0, 9.3, 5.4], [2.1, 1.15, 1.4], { bone: 'chest', sub: true, k: 0.35 });
  return c;
}

function shellPaint(x, y, z, nx, ny, nz, color, surf) {
  shellColor(color, x, y, z, nx, ny, nz);
  surf[0] = 0.34; surf[1] = 0.1; surf[2] = 0;
  const rim = smooth(6.9, 8.3, Math.hypot(x, (z + 0.4) * 1.45));
  color.lerp(CREAM, rim * 0.75);
  if (z > 3.9 && Math.hypot(x / 2.2, (y - 9.3) / 1.25) < 1.08 && z < 5.7) { color.setRGB(0.09, 0.012, 0.02); surf[0] = 0.6; surf[1] = 0; }
}

function legPaint(x, y, z, nx, ny, nz, color, surf) {
  shellColor(color, x, y, z, nx, ny, nz);
  surf[0] = 0.34; surf[1] = 0.1;
  color.lerp(TIP, smooth(2.6, 0.8, y));
}

/** Upper arm and the big palm with its fixed lower finger. */
function clawArm(side, k) {
  const c = new Clay();
  const m = (p) => mirror(p, side);
  const suf = side > 0 ? 'L' : 'R';
  const A = RIG.arm;
  const g = { g: 'arm' + suf };
  c.cone(m([4.9, 10.0, 1.2]), m(A.ua), 1.45, 1.5, { bone: 'chest', k: 0.8 });
  c.cone(m(A.ua), m(A.fa), 1.35, 1.2, { bone: 'ua' + suf, k: 0.3, ...g });
  c.sphere(m(A.fa), 1.35, { bone: 'fa' + suf, k: 0.3, ...g });
  c.cone(m(A.fa), m([9.9, 9.5, 5.4]), 1.15, 1.5, { bone: 'fa' + suf, k: 0.35, ...g });
  c.ellipsoid(m([10.1, 9.9, 7.3]), [1.85 * k, 2.55 * k, 2.6 * k], { bone: 'ha' + suf, k: 0.5, ...g });
  // fixed finger curving up to the tip
  const lo = [[10.1, 8.7, 8.8], [10.1, 8.1, 11.1], [9.9, 8.6, 12.9], [9.75, 9.65, 14.0]];
  const rad = [1.45, 0.98, 0.6, 0.14];
  for (let i = 0; i < 3; i++) c.cone(m(scaleFrom(lo[i], k)), m(scaleFrom(lo[i + 1], k)), rad[i] * k, rad[i + 1] * k, { bone: 'ha' + suf, k: 0.3, ...g });
  // knuckle teeth
  for (const [y, z] of [[9.45, 10.2], [9.15, 11.5]]) c.cone(m(scaleFrom([10.05, y - 0.6, z], k)), m(scaleFrom([10.0, y + 0.25, z + 0.15], k)), 0.45 * k, 0.08, { bone: 'ha' + suf, k: 0.15, ...g });
  return c;
}

/** Grow claw geometry about the wrist so one claw can be bigger than the other. */
function scaleFrom(p, k) {
  const o = [10.0, 9.8, 6.4];
  return [o[0] + (p[0] - o[0]) * k, o[1] + (p[1] - o[1]) * k, o[2] + (p[2] - o[2]) * k];
}

function movingFinger(side, k) {
  const c = new Clay();
  const m = (p) => mirror(scaleFrom(p, k), side);
  const bone = 'cl' + (side > 0 ? 'L' : 'R');
  const hi = [[10.05, 10.9, 7.9], [10.05, 12.1, 9.9], [9.9, 11.8, 12.3], [9.75, 10.35, 13.85]];
  const rad = [1.2, 0.95, 0.6, 0.12];
  for (let i = 0; i < 3; i++) c.cone(m(hi[i]), m(hi[i + 1]), rad[i] * k, rad[i + 1] * k, { bone, k: 0.3 });
  for (const [y, z] of [[10.95, 10.3], [10.95, 11.7]]) c.cone(m([10.05, y + 0.7, z]), m([10.0, y - 0.15, z + 0.1]), 0.42 * k, 0.07, { bone, k: 0.15 });
  return c;
}

function clawPaint(x, y, z, nx, ny, nz, color, surf) {
  shellColor(color, x, y, z, nx, ny, nz);
  surf[0] = 0.28; surf[1] = 0.12;
  color.lerp(TIP, smooth(10.4, 12.6, z + noise3(x, y, z) * 0.5));
  color.lerp(CREAM, smooth(-0.3, 0.5, -Math.sign(x) * nx) * smooth(6.5, 8, z) * 0.4);
}

function frontLeg(side) {
  const c = new Clay();
  const m = (p) => mirror(p, side);
  const suf = side > 0 ? 'L' : 'R';
  const L = RIG.leg;
  const g = { g: 'leg' + suf };
  c.sphere(m(L.th), 1.3, { bone: 'hips', k: 0.7 });
  c.cone(m(L.th), m(L.sh), 1.15, 0.85, { bone: 'th' + suf, k: 0.25, ...g });
  c.sphere(m(L.sh), 1.05, { bone: 'th' + suf, k: 0.2, ...g });
  c.cone(m(L.sh), m(L.mt), 0.92, 0.62, { bone: 'sh' + suf, k: 0.25, ...g });
  c.sphere(m(L.mt), 0.75, { bone: 'mt' + suf, k: 0.2, ...g });
  c.cone(m(L.mt), m(L.ft), 0.66, 0.36, { bone: 'mt' + suf, k: 0.2, ...g });
  c.cone(m(L.ft), m([10.1, 0.12, 4.5]), 0.36, 0.1, { bone: 'ft' + suf, k: 0.1, ...g });
  return c;
}

function buildSideLegs(ctx) {
  const col = (p, t, c) => {
    shellColor(c, p.x, p.y, p.z, 0, 0.4, 0);
    c.lerp(TIP, smooth(2.6, 0.6, p.y));
  };
  for (const [suf, s] of SIDES) {
    for (let i = 0; i < 3; i++) {
      const L = sideLeg(i, s);
      const a = V(L.a), b = V(L.b), c = V(L.c);
      const mid = a.clone().lerp(b, 0.5).add(new THREE.Vector3(0, 0.55, 0));
      const k = 1 - i * 0.1;
      ctx.mesh.addTube([a, mid, b], { radius: (t) => lerp(0.95, 0.62, t) * k + Math.sin(t * PI) * 0.18, radial: 9, segments: 9, colorFn: col, surf: [0.34, 0.1, 0], skin: () => `sa${suf}${i}` });
      const knee = b.clone().lerp(c, 0.5).add(new THREE.Vector3(s * 0.55, 0.2, 0));
      ctx.mesh.addTube([b, knee, c], { radius: (t) => (0.66 * (1 - t) + 0.1) * k + Math.sin(t * PI) * 0.1, radial: 8, segments: 10, colorFn: col, surf: [0.34, 0.1, 0], skin: () => `sb${suf}${i}` });
      const joint = new THREE.SphereGeometry(0.78 * k, 10, 8);
      ctx.mesh.addGeometry(joint, { matrix: xf(L.b), bone: `sb${suf}${i}`, colorFn: (p, n, c2) => shellColor(c2, p.x, p.y, p.z, 0, n.y, 0), surf: [0.34, 0.1, 0] });
    }
  }
}

function buildFace(ctx) {
  // eye stalks
  for (const [, s] of SIDES) {
    ctx.mesh.addTube([V([s * 1.45, 12.8, 3.5]), V([s * 1.7, 14.6, 4.0]), V([s * 2.0, 16.0, 3.85])], {
      radius: (t) => lerp(0.68, 0.48, t), radial: 10, segments: 10, surf: [0.34, 0.1, 0], skin: (t) => (t < 0.35 ? 'chest' : 'head'),
      colorFn: (p, t, c) => c.copy(SHELL_DARK).lerp(SHELL, t),
    });
    const socket = new THREE.TorusGeometry(0.62, 0.22, 8, 18);
    ctx.mesh.addGeometry(socket, { matrix: xf([s * 2.0, 15.75, 3.85], [90, 0, 0]), bone: 'head', color: GOLD.getHex(), surf: [0.25, 0.85, 0.04] });
  }
  addEyes(ctx, { center: RIG.eye, radius: 1.02, yaw: 8, pitch: -2 });
  addLids(ctx, {
    center: RIG.eye, radius: 1.12, yaw: 8, surf: [0.34, 0.1, 0], rim: 0x3a0610,
    colorFn: (p, n, c) => c.copy(SHELL).lerp(SHELL_DARK, 0.25),
  });
  // antennae
  for (const [suf, s] of SIDES) {
    ctx.mesh.addTube([V(mirror(RIG.ear, s)), V([s * 0.55, 14.2, 5.4]), V(mirror(RIG.ear2, s)), V([s * 1.7, 15.0, 7.0])], {
      radius: (t) => 0.17 * (1 - t * 0.75), radial: 5, segments: 14, surf: [0.4, 0.1, 0.05],
      skin: (t) => (t < 0.55 ? 'ear' + suf : 'ear' + suf + '2'),
      colorFn: (p, t, c) => c.copy(SHELL_HOT).lerp(TIP, t),
    });
  }
  // moustache of mouthparts, hinged on the jaw
  for (const [, s] of SIDES) {
    const plate = new THREE.SphereGeometry(1, 14, 10);
    ctx.mesh.addGeometry(plate, { matrix: xf([s * 1.0, 8.55, 4.55], [-16, s * 22, s * 24], [1.3, 0.85, 0.3]), bone: 'jaw', colorFn: (p, n, c) => c.copy(SHELL).lerp(SHELL_DARK, smooth(9.2, 8.0, p.y)), surf: [0.34, 0.1, 0] });
    // the imperial moustache
    for (let i = 0; i < 3; i++) {
      ctx.mesh.addTube([V([s * (0.15 + i * 0.12), 9.55 - i * 0.1, 5.3]), V([s * (1.5 + i * 0.35), 9.25 - i * 0.4, 5.75]), V([s * (2.8 + i * 0.3), 8.2 - i * 0.65, 5.35]), V([s * (3.5 + i * 0.2), 8.5 - i * 0.95, 5.0])], {
        radius: (t) => 0.27 * (1 - t * 0.9), radial: 6, segments: 14, color: CREAM.getHex(), surf: [0.5, 0, 0.04], skin: () => 'jaw',
      });
    }
    // little fangs inside the mouth
    ctx.mesh.addTube([V([s * 0.85, 10.3, 4.75]), V([s * 0.75, 9.55, 4.95])], { radius: (t) => 0.3 * (1 - t * 0.9), radial: 6, segments: 3, color: 0xfff6e0, surf: [0.2, 0, 0.05], skin: () => 'chest' });
  }
}

function buildCrown(ctx) {
  const c = [0, 15.55, -1.1];
  const gold = { bone: 'chest', color: GOLD.getHex(), surf: [0.22, 0.9, 0.07] };
  const band = new THREE.CylinderGeometry(2.25, 2.0, 1.15, 28, 1, true);
  ctx.mesh.addGeometry(band, { ...gold, matrix: xf(add3(c, [0, 0.45, 0]), [-8, 0, 0]) });
  for (const y of [-0.12, 1.02]) {
    const t = new THREE.TorusGeometry(y < 0 ? 2.03 : 2.25, 0.2, 7, 28);
    t.rotateX(PI / 2);
    ctx.mesh.addGeometry(t, { ...gold, matrix: xf(add3(c, [0, y + 0.0, y * -0.13]), [-8, 0, 0]) });
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * PI * 2;
    const dir = [Math.sin(a) * 0.22, 1, Math.cos(a) * 0.22 - 0.14];
    const base = [c[0] + Math.sin(a) * 2.2, c[1] + 1.0 + Math.cos(a) * 0.3, c[2] + Math.cos(a) * 2.2];
    const tall = i % 2 === 0 ? 1.85 : 1.15;
    const spike = new THREE.ConeGeometry(0.52, tall, 6);
    spike.translate(0, tall / 2, 0);
    ctx.mesh.addGeometry(spike, { ...gold, matrix: along(base, dir) });
    const pearl = new THREE.SphereGeometry(0.24, 8, 6);
    const d = V(dir).normalize().multiplyScalar(tall + 0.1);
    ctx.mesh.addGeometry(pearl, { matrix: xf([base[0] + d.x, base[1] + d.y, base[2] + d.z]), bone: 'chest', color: 0xfff2d8, surf: [0.15, 0.3, 0.15] });
    const gem = new THREE.OctahedronGeometry(0.34);
    ctx.mesh.addGeometry(gem, { matrix: xf([c[0] + Math.sin(a) * 2.22, c[1] + 0.45 + Math.cos(a) * 0.3, c[2] + Math.cos(a) * 2.22], [0, (a * 180) / PI, 0]), bone: 'chest', color: i % 2 ? 0x2aa8ff : 0x39e07a, surf: [0.08, 0.2, 0.55] });
  }
}

function buildCape(ctx) {
  const path = [[0, 13.9, -4.0], [0, 12.4, -5.4], [0, 9.4, -6.4], [0, 6.4, -7.3], [0, 3.6, -7.9], [0, 1.4, -8.6]];
  const curve = new THREE.CatmullRomCurve3(path.map(V));
  const bones = ['chest', 'tail0', 'tail1', 'tail2', 'tail3'];
  const skin = (u, v) => {
    const f = Math.min(3.999, v * 4.4);
    const i = Math.floor(f);
    return [[bones[i], 1 - (f - i)], [bones[i + 1], f - i]];
  };
  const at = (u, v, out, off) => {
    curve.getPoint(v, out);
    const a = u * 2 - 1;
    const half = lerp(4.6, 7.4, v);
    out.x += a * half;
    out.z += a * a * lerp(1.6, 0.9, v) - off + Math.sin(a * 9) * 0.3 * v;
    if (v > 0.999) out.y += Math.abs(Math.sin(a * 6.5)) * 0.5;
    return out;
  };
  const trim = (u, v) => v > 0.9 || u < 0.07 || u > 0.93;
  const ermine = (u, v) => v < 0.13;
  ctx.mesh.addSheet({
    cols: 28, rows: 22, skin, surf: [0.75, 0.05, 0.02],
    front: (u, v, out) => at(u, v, out, -0.16),
    back: (u, v, out) => at(u, v, out, 0.16),
    colorFront: (u, v, c) => { c.copy(PURPLE_DARK); if (trim(u, v)) c.copy(GOLD); },
    colorBack: (u, v, c) => {
      c.copy(PURPLE).lerp(PURPLE_DARK, 0.5 + 0.5 * Math.sin((u * 2 - 1) * 9 + 1.2)).lerp(PURPLE, 0.3);
      if (trim(u, v)) c.copy(GOLD);
      if (ermine(u, v)) c.copy(TIP);
    },
  });
  // ermine collar with black flecks
  const collar = [V([-7.0, 12.6, -2.2]), V([-4.4, 13.9, -4.0]), V([0, 14.3, -4.7]), V([4.4, 13.9, -4.0]), V([7.0, 12.6, -2.2])];
  ctx.mesh.addTube(collar, {
    radius: (t) => 0.72 + Math.sin(t * PI) * 0.35, radial: 10, segments: 30, surf: [0.9, 0, 0.03], skin: () => 'chest',
    colorFn: (p, t, c, a) => { c.copy(TIP); if (Math.sin(t * 46) > 0.75 && Math.sin(a * 3 + t * 30) > 0.6) c.setRGB(0.02, 0.015, 0.02); },
  });
}

function build(ctx) {
  addSkinned(ctx, bodyClay(), 0.3, shellPaint, { soft: 0.8 });
  for (const [, side] of SIDES) {
    const k = side > 0 ? 1.16 : 1.0;
    addSkinned(ctx, clawArm(side, k), 0.26, clawPaint, { soft: 0.3, joints: { ['arm' + (side > 0 ? 'L' : 'R')]: [mirror(RIG.arm.ua, side), 2.6] } });
    addSkinned(ctx, movingFinger(side, k), 0.19, clawPaint, { iterations: 0 });
    addSkinned(ctx, frontLeg(side), 0.24, legPaint, { soft: 0.3, joints: { ['leg' + (side > 0 ? 'L' : 'R')]: [mirror(RIG.leg.th, side), 2.4] } });
  }
  buildSideLegs(ctx);
  buildFace(ctx);
  buildCrown(ctx);
  buildCape(ctx);
}

const _q = new THREE.Quaternion();
const _e = new THREE.Euler(0, 0, 0, 'YXZ');

export default {
  id: 'clawdius',
  height: H,
  radius: 9,
  skeleton: makeSkeleton(RIG),
  build,
  pincers: true,
  handFloor: 0.34,
  tailClear: 0.4,
  tailEnd: [0, 1.4, -8.6],
  legPole: [1, 0.75, 0.1],
  jawMax: 0.6,
  earFlop: 0.3,
  lids: { open: -0.42, closed: 0.95, tilt: 0.34, lowerOpen: 0.95, lowerClosed: -0.1 },
  material: { pattern: 'shell', bump: 0.045, rim: 0xffb060, rimStrength: 0.26, rimPower: 3.0, fill: 0x221014, ground: 0x0e0606 },
  eyes: { irisInner: 0xfff0c0, irisOuter: 0xff9a18, sclera: 0x241410, irisSize: 0.7, pupil: [0.3, 0.3], glow: 0.4, ring: 0x2a0800, variantInner: 0xb8fff0, variantOuter: 0x0a90a8 },
  stance: {
    hy: -0.02, alx: 0.34, aly: 0.02, alz: 0.55, arx: 0.34, ary: -0.04, arz: 0.55,
    flz: 0, frz: 0, flx: 0, frx: 0, crx: -0.02, cry: 0, ery: 0, eyes: 0.95, glare: 0.45, cll: 0.3, clr: 0.3,
    tamp: 0.1, tspd: 1.4, tup: 0,
  },
  gait: { run: 'lean', stride: 0.2, lift: 0.17, bob: 0.02, armSwing: 0.12 },
  sockets: {
    mouth: ['chest', [0, 9.4, 6.0]], eyes: ['head', [0, 16.4, 5.0]], head: ['head', [0, 14.0, 3.0]],
    chest: ['chest', [0, 11, 5]], handL: ['haL', [10.0, 9.8, 12.6]], handR: ['haR', [-10.0, 9.8, 12.0]],
    footL: ['ftL', [10, 0.3, 4.3]], footR: ['ftR', [-10, 0.3, 4.3]], tail: ['hips', [0, 6.5, -5]],
  },
  /** Three walking legs a side that the two-bone IK does not know about. */
  animate(rig, p, ctx) {
    const b = rig.b, anim = ctx.anim;
    const moving = anim === 'walk' || anim === 'carryWalk' || anim === 'run' || anim === 'dashAttack'
      || (anim === 'ultimate' && ctx.t > 0.3 && ctx.t < 0.85);
    const flail = anim === 'knockdown' || anim === 'getup' || anim === 'defeat' || anim === 'air' || anim === 'hitHeavy';
    const phase = anim === 'ultimate' || anim === 'dashAttack' ? ctx.time * 19 : ctx.state.phase;
    // how far the body has sunk, so the tips stay near the ground
    // on his back the cape spreads out on the road instead of standing up like a board
    const over = Math.max(0, Math.min(1, (-p[POSE.brx] - 0.3) / 2.6));
    if (over > 0) b.tail0.quaternion.multiply(_q.setFromEuler(_e.set(over * 1.62, 0, 0)));
    const upright = Math.abs(p[POSE.brx]) < 0.5;
    const sink = (b.hips.position.y - rig.local.hips.y) + (upright ? b.body.position.y : 0);
    let k = 0;
    for (const [suf, s] of SIDES) {
      for (let i = 0; i < 3; i++, k++) {
        const up = b[`sa${suf}${i}`], lo = b[`sb${suf}${i}`];
        const ph = phase + i * 2.1 + (s > 0 ? 0 : PI);
        let lift = Math.max(-0.5, Math.min(0.55, -sink / 7.5)), swing = 0, bend = 0;
        if (moving) { lift += Math.max(0, Math.sin(ph)) * 0.34; swing = Math.cos(ph) * 0.24; }
        else if (flail) {
          const amp = anim === 'defeat' ? Math.max(0, 1 - ctx.t * 1.05) : 1;
          lift = 0.25 + Math.sin(ctx.time * 11 + k * 1.7) * 0.35 * amp;
          swing = Math.cos(ctx.time * 9 + k * 2.3) * 0.3 * amp;
          bend = -0.35 + Math.sin(ctx.time * 13 + k) * 0.25 * amp;
        } else {
          const tap = Math.sin(ctx.time * 1.7 + k * 2.4);
          lift += tap > 0.93 ? (tap - 0.93) * 2.5 : 0;
        }
        _e.set(0, -s * swing, s * lift);
        up.quaternion.setFromEuler(_e);
        _q.setFromEuler(_e.set(0, 0, s * (bend - lift * 0.35)));
        lo.quaternion.copy(_q);
      }
    }
  },
  clips(lib) {
    const { P, stance, loop, shot, breathe, K } = lib;
    loop('idle', (p, t, time, st) => {
      p.set(stance);
      breathe(p, time, 0.7);
      p[P.ery] += Math.sin(time * 0.6 + st.seed) * 0.16;
      p[P.erz] += Math.sin(time * 0.43) * 0.06;
      p[P.bx] += Math.sin(time * 0.8) * 0.012;
      // royal snip-snip, one claw then the other
      const c = (time + st.seed) % 5;
      const snap = (x) => (x > 0 && x < 0.9 ? Math.abs(Math.sin((x / 0.45) * PI)) : 0);
      p[P.cll] = 0.3 + snap(c - 2.4) * 0.75; p[P.clr] = 0.3 + snap(c - 3.6) * 0.75;
      p[P.aly] += snap(c - 2.4) * 0.14; p[P.ary] += snap(c - 3.6) * 0.14;
    });

    const high = { alx: 0.55, aly: 0.62, alz: 0.3, arx: 0.55, ary: 0.62, arz: 0.3, crx: -0.18, erx: -0.12, cll: 1, clr: 1, hy: 0.02, glare: 0.9, jaw: 0.8, cry: 0, ery: 0, ears: -0.6 };
    shot('taunt', [
      [0, {}],
      [0.2, { ...high, brz: 0.16, bx: -0.06 }, 'back'],
      [0.34, { ...high, cll: 0, clr: 0, jaw: 0.3, brz: 0.05 }],
      [0.46, { ...high, brz: -0.16, bx: 0.06 }],
      [0.58, { ...high, cll: 0, clr: 0, jaw: 0.3, brz: -0.05 }],
      [0.7, { ...high, brz: 0.16, bx: -0.06 }],
      [0.82, { ...high, cll: 0, clr: 0 }],
      [1, {}],
    ]);
    loop('victory', (p, t, time) => {
      p.set(stance);
      const s = Math.sin(time * 5.2), c = Math.cos(time * 5.2);
      p[P.bx] = Math.sin(time * 2.6) * 0.07; p[P.brz] = -Math.sin(time * 2.6) * 0.09;
      p[P.alx] = 0.55; p[P.arx] = 0.55; p[P.aly] = 0.5 + s * 0.3; p[P.ary] = 0.5 - s * 0.3; p[P.alz] = 0.3; p[P.arz] = 0.3;
      p[P.cll] = c > 0 ? 1 : 0; p[P.clr] = c > 0 ? 0 : 1;
      p[P.fly] = Math.max(0, s) * 0.14; p[P.fry] = Math.max(0, -s) * 0.14;
      p[P.hy] += Math.abs(c) * 0.02; p[P.glare] = 0; p[P.jaw] = 0.4 + s * 0.3; p[P.erz] = s * 0.12;
    });
    shot('intro', [
      [0, { hy: -0.2, alx: -0.05, aly: -0.1, alz: 0.55, arx: -0.05, ary: -0.3, arz: 0.55, eyes: 0, cll: 0, clr: 0 }],
      [0.28, { hy: -0.19, alx: -0.05, aly: -0.1, alz: 0.55, arx: -0.05, ary: -0.3, arz: 0.55, eyes: 1, cll: 0, clr: 0 }],
      [0.5, high, 'back'],
      [0.62, { ...high, cll: 0, clr: 0 }],
      [0.74, high],
      [0.88, high],
      [1, {}],
    ], (p, t) => { if (t > 0.5 && t < 0.85) p[P.shake] = 0.7; });

    // bubble cannon: rear back, then lean in with the claws spread and the mouthparts wide
    const blow = { crx: 0.2, erx: -0.05, hz: 0.04, hy: -0.07, alx: 0.78, aly: -0.05, alz: 0.34, arx: 0.78, ary: -0.05, arz: 0.34, cll: 1, clr: 1, jaw: 1.2, glow: 1, glare: 1, eyes: 1.1, cry: 0, ery: 0, ears: 0.8 };
    shot('special', [
      [0, {}],
      [0.26, { ...blow, crx: -0.3, hz: -0.04, jaw: 0.1, glow: 0.4, alx: 0.3, arx: 0.3, alz: 0.55, arz: 0.55 }, 'out'],
      [0.35, blow, 'out3'],
      [0.85, blow],
      [1, {}],
    ], (p, t) => { if (t > 0.35 && t < 0.85) p[P.shake] = 0.55; });

    // Sideways Stampede: swing side-on and gallop with both claws out like a ram
    const ram = { bry: 1.45, alx: 0.72, aly: -0.1, alz: 0.42, arx: 0.72, ary: -0.1, arz: 0.42, cll: 1, clr: 1, hy: -0.08, glare: 1, jaw: 0.7, glow: 1, erx: 0, ery: -0.9, cry: 0 };
    shot('ultimate', [
      [0, {}],
      [0.2, { hy: -0.17, alx: 0.1, aly: -0.2, alz: 0.55, arx: 0.1, ary: -0.2, arz: 0.55, glare: 1, cll: 0, clr: 0, shake: 0.6, eyes: 0.6 }],
      [0.33, ram, 'back'],
      [0.85, ram],
      [1, {}],
    ], (p, t, time) => {
      if (t > 0.33 && t < 0.85) {
        const s = Math.sin(time * 19);
        p[P.fly] = Math.max(0, s) * 0.2; p[P.fry] = Math.max(0, -s) * 0.2;
        p[P.hy] += Math.abs(s) * 0.03; p[P.brz] = Math.sin(time * 9.5) * 0.07;
        p[P.cll] = 0.5 + 0.5 * Math.sign(Math.sin(time * 12)); p[P.clr] = 1 - p[P.cll];
      }
    });

    // flipped on his back, the royal dignity is gone
    const flipped = {
      brx: -PI, bpiv: 0.47, by: -0.06, bz: 0, alx: 0.75, aly: 0.1, alz: 0.4, arx: 0.75, ary: -0.15, arz: 0.45,
      crx: 0, cry: 0, erx: 0.1, ery: 0.3, erz: 0.25, eyes: 0.35, glare: 0, jaw: 0.8, cll: 0.8, clr: 0.3, ears: 0.9, fly: 0.2, fry: 0.1, hy: 0,
    };
    const flail = (p, t, time) => {
      const w = Math.min(1, Math.max(0, (t - 0.5) * 3));
      p[P.aly] += Math.sin(time * 10) * 0.2 * w; p[P.ary] += Math.cos(time * 11.3) * 0.2 * w;
      p[P.fly] += Math.sin(time * 12) * 0.18 * w; p[P.fry] += Math.cos(time * 13) * 0.18 * w;
      p[P.flz] += Math.cos(time * 9) * 0.14 * w; p[P.frz] += Math.sin(time * 9) * 0.14 * w;
      p[P.brz] += Math.sin(time * 6) * 0.07 * w;
    };
    shot('knockdown', [
      [0, {}],
      [0.22, { brx: -0.8, bpiv: 0.47, by: 0.22, alx: 0.6, aly: 0.5, arx: 0.6, ary: 0.5, cll: 1, clr: 1, jaw: 0.9, eyes: 0.2, ears: 1 }, 'out'],
      [0.6, { ...flipped, by: -0.08 }, 'in'],
      [0.73, { ...flipped, by: 0.06 }, 'out'],
      [0.87, { ...flipped, by: -0.07 }, 'in'],
      [1, flipped],
    ], flail);
    shot('getup', [
      [0, flipped],
      [0.2, { ...flipped, brz: 0.45, alz: 0.1, arz: 0.1 }],
      [0.34, { ...flipped, brz: -0.35, aly: -0.3, ary: -0.3 }],
      [0.62, { brx: -1.3, bpiv: 0.47, by: 0.26, alx: 0.7, aly: -0.4, arx: 0.7, ary: -0.4, eyes: 0.8, glare: 0.6 }, 'out'],
      [0.82, { brx: 0.1, bpiv: 0.47, hy: -0.16, alx: 0.4, aly: -0.4, arx: 0.4, ary: -0.4, glare: 1 }, 'in'],
      [1, {}],
    ]);
    const k = K([
      [0, {}],
      [0.2, { crx: -0.25, erz: 0.4, hy: -0.05, eyes: 0.3, jaw: 0.9 }],
      [0.4, { bx: 0.06, brz: 0.22, erz: -0.4, hy: -0.12, eyes: 0.2 }],
      [0.6, { brx: -1.6, bpiv: 0.47, by: 0.18, alx: 0.6, aly: 0.55, arx: 0.6, ary: 0.55, eyes: 0.2, cll: 1, clr: 1 }, 'in'],
      [0.8, { ...flipped, by: -0.08, eyes: 0 }, 'in'],
      [0.88, { ...flipped, by: 0.02, eyes: 0 }, 'out'],
      [1, { ...flipped, eyes: 0, alx: 0.9, aly: -0.35, arx: 0.9, ary: -0.4, cll: 0.15, clr: 0.6, tongue: 1 }, 'in'],
    ]);
    lib.clips.defeat = { loop: false, dur: 1.8, fn: (p, t, time) => { k.sample(t, p); if (t > 0.78) { const f = Math.max(0, 1 - t) * 4; p[P.fly] += Math.sin(time * 22) * 0.2 * f; p[P.aly] += Math.sin(time * 18) * 0.1 * f; } } };
  },
};
