// CLAWDIUS: Dungeness crab emperor, version 2.0. His left half is still crab: toothed carapace, stalk eye, a huge
// white-tipped claw. His right half is machine: riveted plates, a lens for an eye, a claw on pistons, steel legs and
// a reactor in his chest. The gold crown and the imperial cape stayed; nobody dared to upgrade those.
// `model.reboot` (0..1, set by the boss fight) opens the armour and turns every lamp red.
import * as THREE from 'three';
import { Clay } from '../lib/sdf.js';
import { addSkinned, addLids, makeSkeleton, mirror, SIDES, add3, V } from './common.js';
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

/** Where the shell stops and the machine starts: a torn edge down the middle. */
const isMachine = (x, y, z) => x < -0.35 + 0.5 * Math.abs(((z * 0.75 + y * 0.55) % 2 + 2) % 2 - 1);

// ---- where the machine parts sit on the shell ----
const INSIDE = [0, 10.9, -0.4];
let clayOnce = null;
/** The point and the way out where the shell is hit from its middle toward `to`. */
function onShell(to, from = INSIDE) {
  clayOnce ??= bodyClay();
  const d = V(to).sub(V(from)).normalize(), t = clayOnce.raySurface(from, d.toArray(), 11);
  const p = V(from).addScaledVector(d, t), e = 0.25, f = (x, y, z) => clayOnce.eval(p.x + x, p.y + y, p.z + z);
  const n = new THREE.Vector3(f(e, 0, 0) - f(-e, 0, 0), f(0, e, 0) - f(0, -e, 0), f(0, 0, e) - f(0, 0, -e)).normalize();
  return { p, n };
}
const CORE = onShell([-4.6, 12.1, 4.2]);
const CORE_Q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), CORE.n);
const CORE_X = new THREE.Vector3(1, 0, 0).applyQuaternion(CORE_Q), CORE_Z = new THREE.Vector3(0, 0, 1).applyQuaternion(CORE_Q);
const coreAt = (x, y, z) => CORE.p.clone().addScaledVector(CORE_X, x).addScaledVector(CORE.n, y).addScaledVector(CORE_Z, z).toArray();
const HATCH = { x0: -2.75, x1: -6.3, z0: -2.0, z1: 2.3 }; // the armour over his back, hinged beside the crown

const RIG = {
  hips: [0, 6.8, -0.6], spine: [0, 8.4, -0.4], chest: [0, 9.8, -0.2],
  necks: [], head: [0, 12.6, 2.6],
  jaw: [0, 9.0, 4.0],
  ear: [0.42, 13.3, 4.7], ear2: [0.85, 14.7, 6.0],
  eye: [2.0, 16.4, 3.9],
  arm: { ua: [6.3, 9.9, 1.9], fa: [9.7, 8.4, 3.0], ha: [9.9, 9.6, 5.9], cl: [10.0, 10.7, 8.0] },
  leg: { th: [4.3, 7.0, 1.6], sh: [8.0, 8.4, 2.6], mt: [9.2, 4.2, 3.4], ft: [9.6, 0.8, 4.0] },
  tail: [[0, 12.6, -4.6], [0, 9.6, -5.9], [0, 6.6, -6.7], [0, 3.8, -7.2]],
  extra: [
    ['core', 'chest', CORE.p.toArray()], ['doorA', 'chest', coreAt(1.62, 0.25, 0)], ['doorB', 'chest', coreAt(-1.62, 0.25, 0)],
    ['hatch', 'chest', [HATCH.x0, 14.3, 0]], ['mast', 'chest', [-6.0, 12.6, -2.6]],
  ],
};
for (const [suf, s] of SIDES) {
  for (let i = 0; i < 3; i++) {
    const L = sideLeg(i, s);
    RIG.extra.push([`sa${suf}${i}`, 'hips', L.a], [`sb${suf}${i}`, `sa${suf}${i}`, L.b]);
  }
}

const C = (hex) => new THREE.Color(hex);
const SHELL = C(0xd0301c);
const SHELL_DARK = C(0x6d1230);
const SHELL_HOT = C(0xff6a24);
const STEEL = C(0x8b97aa);
const STEEL_DARK = C(0x39414f);
const CHROME = C(0xdbe4ee);
const BRASS = C(0xe0a43a);
const LAMP = C(0x28f0ff);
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
    if (Math.abs(a) > 0.2 && (i < 2 || i > 5)) c.cone(p, q, 0.72, 0.1, { bone: 'chest', k: 0.35 }); // the reactor took the place of three
  }
  // bumps on top
  for (const [x, y, z, r] of [[3.2, 14.4, -0.4, 0.75], [1.5, 14.9, -2.2, 0.65], [-1.5, 14.9, -2.2, 0.65], [4.8, 13.1, -1.9, 0.6], [6.1, 12.4, 0.3, 0.5], [4.6, 13.4, 1.4, 0.5], [0, 15.3, -1.2, 0.7]]) {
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
  if (isMachine(x, y, z)) {
    // gunmetal, darker underneath, brushed
    color.copy(STEEL).lerp(STEEL_DARK, smooth(0.3, -0.7, ny) * 0.8 + 0.12 * Math.sin(y * 9));
    color.lerp(CHROME, rim * 0.5);
    surf[0] = 0.3; surf[1] = 0.82;
  }
  if (z > 3.9 && Math.hypot(x / 2.2, (y - 9.3) / 1.25) < 1.08 && z < 5.7) { color.setRGB(0.09, 0.012, 0.02); surf[0] = 0.6; surf[1] = 0; }
}

function legPaint(x, y, z, nx, ny, nz, color, surf) {
  shellColor(color, x, y, z, nx, ny, nz);
  surf[0] = 0.34; surf[1] = 0.1;
  color.lerp(TIP, smooth(2.6, 0.8, y));
}

function metalLegPaint(x, y, z, nx, ny, nz, color, surf) {
  color.copy(STEEL).lerp(STEEL_DARK, smooth(0.2, -0.6, ny) * 0.6 + smooth(3, 1, y) * 0.3);
  surf[0] = 0.28; surf[1] = 0.85;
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

/** One of the replacement legs: tubes, ball joints, a piston and a drill-bit foot. */
function steelLeg(ctx, suf, i, a, mid, b, c, k) {
  const up = `sa${suf}${i}`, lo = `sb${suf}${i}`, steel = [0.28, 0.85, 0], lod = ctx.q.voxel > 1.2 ? 6 : 9, m = ctx.mesh;
  const band = (hot) => (p, t, col) => col.copy(Math.abs(t - 0.5) < 0.07 ? hot : t < 0.16 || t > 0.84 ? STEEL_DARK : STEEL);
  m.addTube([a, mid, b], { radius: (t) => (t < 0.16 || t > 0.84 ? 0.84 : 0.64) * k, radial: lod, segments: 10, colorFn: band(BRASS), surf: steel, skin: () => up });
  const knee = b.clone().lerp(c, 0.5).add(new THREE.Vector3(-0.35, 0.15, 0));
  m.addTube([b, knee, c], { radius: (t) => (t < 0.55 ? 0.56 : lerp(0.44, 0.07, (t - 0.55) / 0.45)) * k, radial: lod, segments: 11, colorFn: (p, t, col) => col.copy(t > 0.72 ? BRASS : t > 0.5 && t < 0.58 ? STEEL_DARK : STEEL), surf: steel, skin: () => lo });
  const hub = new THREE.CylinderGeometry(0.86 * k, 0.86 * k, 1.1 * k, lod + 3);
  hub.rotateX(PI / 2);
  m.addGeometry(hub, { matrix: xf(b.toArray()), bone: lo, color: STEEL_DARK.getHex(), surf: steel });
  const dot = new THREE.CylinderGeometry(0.4 * k, 0.4 * k, 1.24 * k, 8);
  dot.rotateX(PI / 2);
  m.addGeometry(dot, { matrix: xf(b.toArray()), bone: lo, color: LAMP.getHex(), surf: [0.3, 0, 1.1] });
  // piston along the thigh
  const off = new THREE.Vector3(0, 1.0 * k, 0);
  m.addTube([a.clone().add(off), b.clone().add(off)], { radius: (t) => (t < 0.55 ? 0.26 : 0.13) * k, radial: 6, segments: 8, colorFn: (p, t, col) => col.copy(t < 0.55 ? STEEL_DARK : CHROME), surf: [0.2, 0.9, 0], skin: () => up });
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
      if (s < 0) { steelLeg(ctx, suf, i, a, mid, b, c, k); continue; }
      ctx.mesh.addTube([a, mid, b], { radius: (t) => lerp(0.95, 0.62, t) * k + Math.sin(t * PI) * 0.18, radial: 9, segments: 9, colorFn: col, surf: [0.34, 0.1, 0], skin: () => `sa${suf}${i}` });
      const knee = b.clone().lerp(c, 0.5).add(new THREE.Vector3(s * 0.55, 0.2, 0));
      ctx.mesh.addTube([b, knee, c], { radius: (t) => (0.66 * (1 - t) + 0.1) * k + Math.sin(t * PI) * 0.1, radial: 8, segments: 10, colorFn: col, surf: [0.34, 0.1, 0], skin: () => `sb${suf}${i}` });
      const joint = new THREE.SphereGeometry(0.78 * k, 10, 8);
      ctx.mesh.addGeometry(joint, { matrix: xf(L.b), bone: `sb${suf}${i}`, colorFn: (p, n, c2) => shellColor(c2, p.x, p.y, p.z, 0, n.y, 0), surf: [0.34, 0.1, 0] });
    }
  }
}

function buildFace(ctx) {
  const lod = ctx.q.voxel > 1.2 ? 0.6 : 1, n = (v) => Math.max(6, Math.round(v * lod));
  // the eye stalk he was born with
  ctx.mesh.addTube([V([1.45, 12.8, 3.5]), V([1.7, 14.6, 4.0]), V([2.0, 16.0, 3.85])], {
    radius: (t) => lerp(0.68, 0.48, t), radial: 10, segments: 10, surf: [0.34, 0.1, 0], skin: (t) => (t < 0.35 ? 'chest' : 'head'),
    colorFn: (p, t, c) => c.copy(SHELL_DARK).lerp(SHELL, t),
  });
  // and the one he had fitted: a ribbed hose with a cable up the back
  ctx.mesh.addTube([V([-1.45, 12.6, 3.5]), V([-1.7, 14.6, 4.0]), V([-2.0, 16.0, 3.85])], {
    radius: (t) => 0.56 + 0.13 * Math.sign(Math.sin(t * 34)), radial: n(10), segments: ctx.q.voxel > 1.2 ? 14 : 24, surf: [0.3, 0.85, 0], skin: (t) => (t < 0.35 ? 'chest' : 'head'),
    colorFn: (p, t, c) => c.copy(Math.sin(t * 34) > 0 ? STEEL : STEEL_DARK),
  });
  ctx.mesh.addTube([V([-1.9, 12.8, 2.6]), V([-2.5, 14.4, 2.5]), V([-2.2, 15.7, 3.0])], { radius: () => 0.16, radial: 6, segments: 10, color: 0xff3a2a, surf: [0.5, 0.1, 0], skin: (t) => (t < 0.35 ? 'chest' : 'head') });
  for (const [, s] of SIDES) {
    const socket = new THREE.TorusGeometry(0.62, 0.22, 8, n(18));
    ctx.mesh.addGeometry(socket, { matrix: xf([s * 2.0, 15.75, 3.85], [90, 0, 0]), bone: 'head', color: (s > 0 ? GOLD : STEEL_DARK).getHex(), surf: [0.25, 0.85, 0.04] });
  }
  // left: a crab's eye
  const [ex, ey, ez] = RIG.eye, r = 1.02, eye = new THREE.SphereGeometry(r, 26, 20);
  eye.rotateX(PI / 2);
  ctx.eyes.addGeometry(eye, { matrix: xf([ex, ey, ez], [2, 8, 0]), bone: 'eyeL', color: 0xffffff, surf: [0.1, 0, 0], extraFn: (p, x, y, z) => [x / r, y / r, z / r] });
  // right: a camera. Everything points down +z and turns with the eye bone
  const cam = (geo, z, o) => { geo.translate(0, 0, z); ctx.mesh.addGeometry(geo, { matrix: xf([-ex, ey, ez], [2, -8, 0]), bone: 'eyeR', ...o }); };
  const face = (a, b, h, seg) => new THREE.CylinderGeometry(a, b, h, n(seg)).rotateX(PI / 2), steel = [0.26, 0.85, 0];
  cam(new THREE.SphereGeometry(1.0, n(20), n(14)), 0, { color: STEEL_DARK.getHex(), surf: steel });
  cam(face(0.86, 0.98, 0.5, 20), 0.72, { color: STEEL.getHex(), surf: steel });
  cam(new THREE.TorusGeometry(0.84, 0.13, 7, n(22)), 1.0, { color: BRASS.getHex(), surf: [0.22, 0.9, 0.04] });
  cam(face(0.74, 0.74, 0.1, 20), 0.98, { color: 0x05080e, surf: [0.08, 0.2, 0] });
  cam(new THREE.TorusGeometry(0.56, 0.085, 6, n(20)), 1.05, { color: LAMP.getHex(), surf: [0.3, 0, 2.2] });
  cam(new THREE.SphereGeometry(0.34, n(14), 8).scale(1, 1, 0.5), 1.06, { color: LAMP.getHex(), surf: [0.2, 0, 3.4] });
  for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4; cam(new THREE.BoxGeometry(0.2, 0.09, 0.08).translate(0.72, 0, 0).rotateZ(a), 1.06, { color: LAMP.getHex(), surf: [0.3, 0, 1.4] }); }
  // a second, smaller lens on a bracket: for reading the small print
  ctx.mesh.addGeometry(face(0.3, 0.34, 0.9, 12), { matrix: xf([-3.15, 16.75, 4.35], [2, -8, 0]), bone: 'eyeR', color: STEEL.getHex(), surf: steel });
  ctx.mesh.addGeometry(face(0.22, 0.22, 0.1, 12), { matrix: xf([-3.2, 16.72, 4.84], [2, -8, 0]), bone: 'eyeR', color: 0xffb030, surf: [0.2, 0, 1.8] });
  addLids(ctx, {
    center: RIG.eye, radius: 1.12, yaw: 8, surf: [0.34, 0.1, 0], rim: 0x3a0610,
    colorFn: (p, nn, c, side) => (side > 0 ? c.copy(SHELL).lerp(SHELL_DARK, 0.25) : c.copy(STEEL).lerp(STEEL_DARK, 0.25)),
  });
  // antennae: one feels, one receives
  for (const [suf, s] of SIDES) {
    ctx.mesh.addTube([V(mirror(RIG.ear, s)), V([s * 0.55, 14.2, 5.4]), V(mirror(RIG.ear2, s)), V([s * 1.7, 15.0, 7.0])], {
      radius: s > 0 ? (t) => 0.17 * (1 - t * 0.75) : (t) => (t > 0.93 ? 0.2 : 0.1), radial: 5, segments: 14, surf: s > 0 ? [0.4, 0.1, 0.05] : [0.25, 0.85, 0],
      skin: (t) => (t < 0.55 ? 'ear' + suf : 'ear' + suf + '2'),
      colorFn: (p, t, c) => (s > 0 ? c.copy(SHELL_HOT).lerp(TIP, t) : c.copy(CHROME)),
    });
  }
  ctx.mesh.addGeometry(new THREE.SphereGeometry(0.27, 8, 6), { matrix: xf([-1.7, 15.0, 7.0]), bone: 'earR2', color: LAMP.getHex(), surf: [0.3, 0, 2] });
  // moustache of mouthparts, hinged on the jaw; the right half has been rewired
  for (const [, s] of SIDES) {
    const plate = new THREE.SphereGeometry(1, 14, 10), live = s > 0;
    ctx.mesh.addGeometry(plate, { matrix: xf([s * 1.0, 8.55, 4.55], [-16, s * 22, s * 24], [1.3, 0.85, 0.3]), bone: 'jaw', colorFn: (p, nn, c) => (live ? c.copy(SHELL).lerp(SHELL_DARK, smooth(9.2, 8.0, p.y)) : c.copy(STEEL)), surf: live ? [0.34, 0.1, 0] : steel });
    for (let i = 0; i < 3; i++) {
      const pts = [V([s * (0.15 + i * 0.12), 9.55 - i * 0.1, 5.3]), V([s * (1.5 + i * 0.35), 9.25 - i * 0.4, 5.75]), V([s * (2.8 + i * 0.3), 8.2 - i * 0.65, 5.35]), V([s * (3.5 + i * 0.2), 8.5 - i * 0.95, 5.0])];
      ctx.mesh.addTube(pts, live
        ? { radius: (t) => 0.27 * (1 - t * 0.9), radial: 6, segments: 14, color: CREAM.getHex(), surf: [0.5, 0, 0.04], skin: () => 'jaw' }
        : { radius: (t) => (t > 0.88 ? 0.24 : 0.17), radial: 6, segments: 14, colorFn: (p, t, c) => c.copy(t > 0.88 ? BRASS : [C(0x20242e), C(0xc8202a), C(0x20242e)][i]), surf: [0.4, 0.3, 0], skin: () => 'jaw' });
      if (!live) ctx.mesh.addGeometry(new THREE.SphereGeometry(0.17, 7, 5), { matrix: xf(pts[3].toArray()), bone: 'jaw', color: LAMP.getHex(), surf: [0.3, 0, 1.8] });
    }
    ctx.mesh.addTube([V([s * 0.85, 10.3, 4.75]), V([s * 0.75, 9.55, 4.95])], { radius: (t) => 0.3 * (1 - t * 0.9), radial: 6, segments: 3, color: live ? 0xfff6e0 : 0xdbe4ee, surf: live ? [0.2, 0, 0.05] : [0.15, 0.9, 0], skin: () => 'chest' });
  }
}

// ---------------------------------------------------------------------------- the machine half

const flat = (geo) => { const g = geo.index ? geo.toNonIndexed() : geo; g.deleteAttribute('normal'); g.computeVertexNormals(); return g; };
const STEELY = [0.27, 0.86, 0];

/** The claw he ordered: a faceted steel fist under a red enamel plate, driven by pistons. Written for +x, mounted on -x. */
function machineClaw(ctx) {
  const M = ctx.mesh, A = RIG.arm, lite = ctx.q.voxel > 1.2, seg = (v) => (lite ? Math.max(5, Math.round(v * 0.6)) : v);
  const flipX = new THREE.Matrix4().makeScale(-1, 1, 1);
  const put = (geo, matrix, bone, color, surf = STEELY, colorFn = null) => M.addGeometry(geo, { matrix: flipX.clone().multiply(matrix), bone: bone + 'R', color: colorFn ? null : color.getHex(), colorFn, surf });
  const rod = (a, b, ra, rb, bone, color, { n = 10, surf = STEELY, sharp = false, colorFn = null } = {}) => {
    const d = V(b).sub(V(a)), l = d.length(), geo = new THREE.CylinderGeometry(rb, ra, l, seg(n)).translate(0, l / 2, 0);
    put(sharp ? flat(geo) : geo, along(a, d.toArray()), bone, color, surf, colorFn);
  };
  const ball = (p, r, bone, color, surf = STEELY) => put(new THREE.SphereGeometry(r, seg(14), seg(10)), xf(p), bone, color, surf);
  const disc = (p, r, w, bone, color, surf = STEELY, n = 16) => put(new THREE.CylinderGeometry(r, r, w, seg(n)).rotateZ(PI / 2), xf(p), bone, color, surf);
  // shoulder and upper arm
  ball(A.ua, 1.5, 'ua', STEEL_DARK);
  disc(A.ua, 1.2, 3.2, 'ua', BRASS, [0.25, 0.9, 0.03]);
  rod(A.ua, A.fa, 0.82, 0.82, 'ua', STEEL);
  for (const [dy, dz] of [[1.05, 0.1], [-0.7, 0.95]]) {
    const a = add3(A.ua, [0.3, dy, dz]), b = add3(A.fa, [-0.4, dy, dz]), mid = V(a).lerp(V(b), 0.58).toArray();
    rod(a, mid, 0.42, 0.42, 'ua', STEEL_DARK, { n: 8 });
    rod(mid, b, 0.2, 0.2, 'ua', CHROME, { n: 7, surf: [0.12, 0.95, 0] });
  }
  // elbow
  disc(A.fa, 1.45, 2.1, 'fa', STEEL_DARK);
  disc(A.fa, 0.95, 2.5, 'fa', BRASS, [0.25, 0.9, 0.03]);
  disc(A.fa, 0.5, 2.66, 'fa', LAMP, [0.3, 0, 1.6], 12);
  // forearm: hose rings and a hazard band
  const w = [9.9, 9.5, 5.4], fd = V(w).sub(V(A.fa));
  rod(A.fa, w, 0.9, 1.12, 'fa', STEEL_DARK, { n: 12 });
  for (let i = 1; i < 5; i++) put(new THREE.TorusGeometry(1.06 + i * 0.05, 0.17, 6, seg(16)).rotateX(PI / 2), along(V(A.fa).addScaledVector(fd, 0.22 + i * 0.13).toArray(), fd.toArray()), 'fa', i % 2 ? STEEL : C(0x20242e));
  const band = new THREE.CylinderGeometry(1.5, 1.4, 0.75, 24);
  put(band, along(add3(w, [0, 0.05, 0]), fd.toArray()), 'fa', null, [0.4, 0.3, 0], (p, n, c, x, y, z) => c.set(Math.floor((Math.atan2(z, x) / PI + y * 0.35 + 8) * 5) % 2 ? 0xffc21a : 0x15171d));
  // the fist: facets, then an enamel plate with a gold edge, then lamps
  const K = 1.08, c = [10.1, 9.9, 7.3];
  put(flat(new THREE.SphereGeometry(1, seg(10), seg(7)).rotateX(PI / 2)), xf(c, [0, 0, 0], [1.8 * K, 2.45 * K, 2.55 * K]), 'ha', STEEL);
  const plate = (r, a0, a1, col, surf) => put(new THREE.SphereGeometry(1, seg(14), seg(8), -a1, a1 * 2, PI / 2 - a0, a0 * 2).rotateY(PI / 2), xf(add3(c, [0.02, 0.1, -0.1]), [0, 0, 0], [1.8 * r, 2.45 * r, 2.55 * r]), 'ha', col, surf);
  plate(1.17, 0.86, 1.02, GOLD, [0.22, 0.9, 0.05]);
  plate(1.2, 0.76, 0.92, SHELL, [0.2, 0.25, 0]);
  for (let i = -1; i <= 1; i++) put(new THREE.BoxGeometry(0.2, 0.26, 2.0), xf([c[0] + 1.8 * 1.2 - 0.06 * Math.abs(i), c[1] + 0.1 + i * 0.62, c[2] - 0.1]), 'ha', LAMP, [0.3, 0, 1.5]);
  if (!lite) for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2 + 0.5; put(new THREE.SphereGeometry(0.17, 6, 4), xf([c[0] + 1.75, c[1] + Math.sin(a) * 1.72, c[2] + Math.cos(a) * 1.85]), 'ha', BRASS, [0.25, 0.9, 0.03]); }
  // fingers: three steel segments each, brass teeth, a hot edge
  const finger = (pts, rad, bone, teeth, up) => {
    for (let i = 0; i < 3; i++) rod(scaleFrom(pts[i], K), scaleFrom(pts[i + 1], K), rad[i] * K, rad[i + 1] * K, bone, [STEEL, STEEL_DARK, CHROME][i], { n: 7, sharp: true });
    for (let i = 1; i < 3; i++) put(new THREE.TorusGeometry(rad[i] * K * 1.04, 0.13, 5, seg(12)).rotateX(PI / 2), along(scaleFrom(pts[i], K), V(pts[i + 1]).sub(V(pts[i - 1])).toArray()), bone, BRASS, [0.25, 0.9, 0.03]);
    for (const [y, z] of teeth) put(new THREE.ConeGeometry(0.36, 1.05, 5), along(scaleFrom([10.05, y, z], K), [0, up, 0.12]), bone, CHROME, [0.15, 0.95, 0]);
  };
  finger([[10.1, 8.7, 8.8], [10.1, 8.1, 11.1], [9.9, 8.6, 12.9], [9.75, 9.65, 14.0]], [1.4, 0.95, 0.6, 0.08], 'ha', [[9.0, 9.9], [8.95, 11.1], [9.1, 12.2]], 1);
  finger([[10.05, 10.9, 7.9], [10.05, 12.1, 9.9], [9.9, 11.8, 12.3], [9.75, 10.35, 13.85]], [1.2, 0.92, 0.58, 0.08], 'cl', [[11.35, 10.4], [11.2, 11.6]], -1);
  disc(A.cl, 1.0, 2.9, 'cl', STEEL_DARK);
  disc(A.cl, 0.55, 3.1, 'cl', LAMP, [0.3, 0, 1.6], 12);
  // the piston that does the snapping
  rod([10.05, 12.0, 5.5], [10.05, 12.75, 7.6], 0.46, 0.46, 'ha', STEEL_DARK, { n: 9 });
  rod([10.05, 12.5, 7.0], [10.05, 13.0, 9.6], 0.22, 0.22, 'cl', CHROME, { n: 7, surf: [0.12, 0.95, 0] });
  // power lines from the shell, along the arm, into the fist
  for (const [k, col] of [[0, 0xc8202a], [1, 0x20242e], [2, 0xe0a43a]]) {
    const o = k * 0.42 - 0.42, pts = [[5.4, 11.7 - k * 0.2, 0.6], [6.9, 12.3 + o * 0.6, 1.3 + o], [9.2, 11.0 + o * 0.4, 2.4 + o], [9.2 + o, 11.4, 4.4], [9.6 + o, 11.9, 6.0]].map((p) => V(mirror(p, -1)));
    M.addTube(pts, { radius: () => 0.17, radial: lite ? 5 : 7, segments: lite ? 14 : 24, color: col, surf: [0.45, 0.1, 0], skin: (t) => (t < 0.2 ? 'chest' : t < 0.55 ? 'uaR' : t < 0.85 ? 'faR' : 'haR') });
  }
}

/** Bent armour that follows the shell. path(u, v) -> a point to shoot at from the middle; lift = how far it stands off. */
function armour(ctx, path, { cols = 8, rows = 6, lift = 0.32, color = STEEL, edge = STEEL_DARK, bone = 'chest', surf = STEELY, from = INSIDE } = {}) {
  const at = (h) => (u, v, out) => { const s = onShell(path(u, v), from), k = u <= 0 || u >= 1 || v <= 0 || v >= 1 ? 0.7 : 1; return out.copy(s.p).addScaledVector(s.n, h * k); };
  const q = ctx.q.voxel > 1.2 ? 0.7 : 1;
  ctx.mesh.addSheet({
    cols: Math.round(cols * q), rows: Math.round(rows * q), skin: () => bone, surf, front: at(lift), back: at(-0.1),
    colorFront: (u, v, c) => c.copy(u < 0.04 || u > 0.96 || v < 0.04 || v > 0.96 ? edge : color), colorBack: (u, v, c) => c.copy(edge),
  });
}

function buildMachine(ctx) {
  const M = ctx.mesh, lite = ctx.q.voxel > 1.2, seg = (v) => (lite ? Math.max(6, Math.round(v * 0.6)) : v);
  const rivet = (to, r = 0.17, lift = 0.3, from = INSIDE) => {
    const s = onShell(to, from);
    M.addGeometry(new THREE.SphereGeometry(r, 7, 4, 0, PI * 2, 0, PI / 2), { matrix: along(s.p.addScaledVector(s.n, lift).toArray(), s.n.toArray()), bone: 'chest', color: BRASS.getHex(), surf: [0.25, 0.9, 0.04] });
  };
  // the torn edge down the middle: hot metal lips where shell was cut away, with staples across it
  const cut = [];
  for (let i = 0; i <= 16; i++) { const a = lerp(-0.32, 1.12, i / 16); const s = onShell([-0.2 + (i % 2 ? 0.34 : -0.34), INSIDE[1] + Math.sin(a) * 6, INSIDE[2] + Math.cos(a) * 6]); if (a > 0.3) cut.push(s.p.addScaledVector(s.n, 0.04)); }
  M.addTube(cut, { radius: () => 0.13, radial: 5, segments: cut.length * 3, color: LAMP.getHex(), surf: [0.4, 0, 1.3], skin: () => 'chest' });
  for (const a of [0.55, 0.85, 1.08]) {
    const pts = [-0.95, 0, 0.75].map((x, i) => { const s = onShell([x, INSIDE[1] + Math.sin(a) * 6, INSIDE[2] + Math.cos(a) * 6]); return s.p.addScaledVector(s.n, i === 1 ? 0.45 : -0.05); });
    M.addTube(pts, { radius: () => 0.17, radial: 6, segments: 8, color: CHROME.getHex(), surf: [0.15, 0.95, 0], skin: () => 'chest' });
  }
  // plates: cheek, flank, stern
  armour(ctx, (u, v) => [lerp(-6.4, -7.3, u), lerp(10.2, 13.2, v), lerp(3.4, -0.2, u)], { lift: 0.36, color: SHELL, edge: GOLD, surf: [0.24, 0.35, 0], cols: 7 });
  armour(ctx, (u, v) => [-7.4, lerp(9.6, 13.0, v), lerp(-0.5, -3.6, u)], { lift: 0.4 });
  armour(ctx, (u, v) => [lerp(-1.1, -3.4, u), lerp(12.0, 13.5, v), lerp(5.2, 4.8, u)], { lift: 0.3, color: STEEL, cols: 6, rows: 4 });
  for (const p of [[-7.4, 10.0, -0.8], [-7.4, 10.0, -3.0], [-7.4, 12.9, -0.8], [-7.4, 12.9, -3.0]]) rivet(p, 0.19, 0.38);
  for (const p of [[-1.4, 12.2, 5.1], [-3.2, 12.15, 4.8]]) rivet(p, 0.15, 0.28);
  // the back: a grille with something bright behind it, under a hinged hatch
  const H1 = HATCH, top = (x, z) => [x, 20, z];
  const over = (x, z) => onShell(top(x, z), [x, 11, z]);
  armour(ctx, (u, v) => top(lerp(H1.x0 - 0.3, H1.x1 + 0.3, u), lerp(H1.z0 + 0.3, H1.z1 - 0.3, v)), { lift: 0.08, color: LAMP, edge: LAMP, surf: [0.4, 0, 1.0], cols: 6, rows: 5, from: [-4.4, 9.5, 0] });
  for (let i = 0; i < 5; i++) {
    const z = lerp(H1.z0 + 0.6, H1.z1 - 0.6, i / 4), pts = [0, 0.5, 1].map((u) => { const s = over(lerp(H1.x0 - 0.2, H1.x1 + 0.2, u), z); return s.p.addScaledVector(s.n, 0.16); });
    M.addTube(pts, { radius: () => 0.17, radial: 5, segments: 6, color: STEEL_DARK.getHex(), surf: STEELY, skin: () => 'chest' });
  }
  const lid = (h) => (u, v, out) => { const s = over(lerp(H1.x0, H1.x1, u), lerp(H1.z0, H1.z1, v)), e = u <= 0 || u >= 1 || v <= 0 || v >= 1; return out.copy(s.p).addScaledVector(s.n, e ? h * 0.8 : h); };
  M.addSheet({ cols: lite ? 6 : 10, rows: lite ? 5 : 8, skin: () => 'hatch', surf: [0.24, 0.35, 0], front: lid(0.62), back: lid(0.34), colorFront: (u, v, c) => c.copy(u < 0.06 || u > 0.94 || v < 0.06 || v > 0.94 ? GOLD : SHELL), colorBack: (u, v, c) => c.copy(STEEL_DARK) });
  for (const z of [H1.z0 + 0.7, H1.z1 - 0.7]) M.addGeometry(new THREE.CylinderGeometry(0.3, 0.3, 1, 8).rotateX(PI / 2), { matrix: xf(over(H1.x0 + 0.1, z).p.toArray().map((q, i) => q + (i === 1 ? 0.35 : 0))), bone: 'chest', color: BRASS.getHex(), surf: [0.25, 0.9, 0.03] });
  // the reactor
  const on = (geo, y, bone, color, surf) => M.addGeometry(geo.translate(0, y, 0), { matrix: new THREE.Matrix4().compose(CORE.p, CORE_Q, new THREE.Vector3(1, 1, 1)), bone, color, surf });
  on(new THREE.CylinderGeometry(1.75, 2.0, 0.7, seg(24)), 0.05, 'chest', STEEL_DARK.getHex(), STEELY);
  on(new THREE.TorusGeometry(1.72, 0.25, 8, seg(26)).rotateX(PI / 2), 0.4, 'chest', BRASS.getHex(), [0.22, 0.9, 0.05]);
  on(new THREE.CylinderGeometry(1.35, 1.35, 0.08, seg(22)), 0.42, 'chest', LAMP.getHex(), [0.3, 0, 0.82]);
  on(new THREE.SphereGeometry(0.62, seg(14), 8), 0.42, 'core', 0xb8fbff, [0.2, 0, 1.6]);
  for (let i = 0; i < 6; i++) on(new THREE.BoxGeometry(0.16, 0.16, 0.95).translate(0, 0, 0.9).rotateY(i * PI / 3), 0.52, 'core', STEEL_DARK.getHex(), STEELY);
  on(new THREE.TorusGeometry(0.72, 0.09, 6, seg(20)).rotateX(PI / 2), 0.58, 'core', CHROME.getHex(), [0.15, 0.95, 0]);
  for (const [bone, start] of [['doorA', 0], ['doorB', PI]]) {
    const ring = [[0.8, 0.62], [0.8, 0.82], [1.6, 0.62], [1.6, 0.48], [0.8, 0.62]].map(([x, y]) => new THREE.Vector2(x, y));
    on(flat(new THREE.LatheGeometry(ring, seg(10), start + 0.04, PI - 0.08)), 0, bone, STEEL.getHex(), STEELY);
  }
  for (let i = 0; i < 6; i++) { const a = i * PI / 3 + 0.5; on(new THREE.SphereGeometry(0.15, 6, 4).translate(Math.cos(a) * 1.98, 0, Math.sin(a) * 1.98), 0.3, 'chest', BRASS.getHex(), [0.25, 0.9, 0.04]); }
  // mast with a dish and a lamp that blinks (see animate), and two stubby exhausts
  const mast = RIG.extra.find((e) => e[0] === 'mast')[2], up = (geo, y, color, surf, dx = 0, dz = 0) => M.addGeometry(geo, { matrix: xf([mast[0] + dx, mast[1] + y, mast[2] + dz]), bone: 'mast', color, surf });
  up(new THREE.CylinderGeometry(0.09, 0.16, 4.4, 6), 2.0, CHROME.getHex(), [0.2, 0.9, 0]);
  for (let i = 0; i < 3; i++) up(new THREE.CylinderGeometry(0.07, 0.07, 1.5 - i * 0.35, 5).rotateZ(PI / 2), 2.2 + i * 0.6, STEEL.getHex(), STEELY);
  up(new THREE.SphereGeometry(0.28, 8, 6), 4.3, 0xff4030, [0.3, 0, 2.4]);
  M.addGeometry(new THREE.SphereGeometry(0.95, seg(14), 5, 0, PI * 2, 0, 1.05).rotateX(PI), { matrix: along([mast[0] - 0.2, mast[1] + 1.35, mast[2] + 0.45], [-0.5, 0.25, 0.85]).multiply(new THREE.Matrix4().makeTranslation(0, 0.95, 0)), bone: 'mast', color: CHROME.getHex(), surf: [0.3, 0.8, 0] });
  // pistons and knee of the front leg
  const L = RIG.leg, m = (p) => mirror(p, -1), hub = (p, r, bone) => {
    M.addGeometry(new THREE.CylinderGeometry(r, r, r * 1.8, seg(14)).rotateX(PI / 2), { matrix: xf(m(p)), bone, color: STEEL_DARK.getHex(), surf: STEELY });
    M.addGeometry(new THREE.CylinderGeometry(r * 0.5, r * 0.5, r * 2.02, 8).rotateX(PI / 2), { matrix: xf(m(p)), bone, color: LAMP.getHex(), surf: [0.3, 0, 1.4] });
  };
  hub(L.sh, 1.12, 'thR'); hub(L.mt, 0.82, 'mtR');
  M.addTube([V(m([7.4, 9.3, 3.6])), V(m([9.1, 4.8, 4.2]))], { radius: (t) => (t < 0.5 ? 0.32 : 0.16), radial: 7, segments: 8, colorFn: (p, t, c) => c.copy(t < 0.5 ? STEEL_DARK : CHROME), surf: [0.2, 0.9, 0], skin: () => 'shR' });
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
    const spike = new THREE.ConeGeometry(0.52, tall, 6), wired = Math.sin(a) < -0.1; // three spikes broke off and were replaced
    spike.translate(0, tall / 2, 0);
    ctx.mesh.addGeometry(spike, { ...gold, ...(wired ? { color: CHROME.getHex(), surf: [0.18, 0.92, 0] } : {}), matrix: along(base, dir) });
    const pearl = new THREE.SphereGeometry(0.24, 8, 6);
    const d = V(dir).normalize().multiplyScalar(tall + 0.1);
    ctx.mesh.addGeometry(pearl, { matrix: xf([base[0] + d.x, base[1] + d.y, base[2] + d.z]), bone: 'chest', color: wired ? LAMP.getHex() : 0xfff2d8, surf: wired ? [0.3, 0, 2] : [0.15, 0.3, 0.15] });
    const gem = new THREE.OctahedronGeometry(0.34);
    ctx.mesh.addGeometry(gem, { matrix: xf([c[0] + Math.sin(a) * 2.22, c[1] + 0.45 + Math.cos(a) * 0.3, c[2] + Math.cos(a) * 2.22], [0, (a * 180) / PI, 0]), bone: 'chest', color: wired ? LAMP.getHex() : i % 2 ? 0x2aa8ff : 0x39e07a, surf: wired ? [0.2, 0, 1.5] : [0.08, 0.2, 0.55] });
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
    if (side < 0) { machineClaw(ctx); addSkinned(ctx, frontLeg(side), 0.24, metalLegPaint, { soft: 0.3, joints: { legR: [mirror(RIG.leg.th, side), 2.4] } }); continue; }
    const k = 1.16;
    addSkinned(ctx, clawArm(side, k), 0.26, clawPaint, { soft: 0.3, joints: { ['arm' + (side > 0 ? 'L' : 'R')]: [mirror(RIG.arm.ua, side), 2.6] } });
    addSkinned(ctx, movingFinger(side, k), 0.19, clawPaint, { iterations: 0 });
    addSkinned(ctx, frontLeg(side), 0.24, legPaint, { soft: 0.3, joints: { ['leg' + (side > 0 ? 'L' : 'R')]: [mirror(RIG.leg.th, side), 2.4] } });
  }
  buildSideLegs(ctx);
  buildFace(ctx);
  buildMachine(ctx);
  buildCrown(ctx);
  buildCape(ctx);
}

const AXIS_Z = new THREE.Vector3(0, 0, 1);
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
  material: { pattern: 'shell', bump: 0.045, metalBump: 0, rim: 0xffb060, rimStrength: 0.26, rimPower: 3.0, fill: 0x221014, ground: 0x0e0606 },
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
    // the machinery: k = how far the reboot has gone (0 every other day)
    const open = ctx.model.reboot ?? 0, puff = Math.max(0, Math.min(1, p[POSE.glow])), time = ctx.time;
    const hot = ctx.model.bodyMat.userData.uniforms.uHot.value;
    const power = ctx.model.power ?? 1; // 0 while he restarts: every lamp dark
    hot.w = power < 1 ? 1 : open;
    hot.x = 0.62 * power; hot.z = 0.012 * power;
    b.core.quaternion.setFromAxisAngle(CORE.n, (time * (1.2 + puff * 5 + open * 4)) % (PI * 2));
    b.core.scale.setScalar(1 + (0.05 + open * 0.16) * Math.sin(time * (3 + open * 6)));
    const door = 0.12 + puff * 0.5 + open * 1.75;
    b.doorA.quaternion.setFromAxisAngle(CORE_Z, -door);
    b.doorB.quaternion.setFromAxisAngle(CORE_Z, door);
    b.hatch.quaternion.setFromAxisAngle(AXIS_Z, -(puff * 0.18 + open * (0.85 + 0.05 * Math.sin(time * 23))));
    b.mast.rotation.set(Math.sin(time * 1.9) * 0.04 - p[POSE.crx] * 0.2, 0, Math.sin(time * 2.6) * 0.05);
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
