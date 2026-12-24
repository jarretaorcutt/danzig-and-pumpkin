// Street-level things a monster can grab, kick about and throw: cars, buses, cable cars, trees,
// lamp posts and rooftop hardware. One instanced mesh per kind.
import * as THREE from 'three';
import { Geo, chunkGeometry, rng } from './util.js';

const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _dq = new THREE.Quaternion();
const _e = new THREE.Euler();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

const DARK = 0x0b0c10, GLASS = 0x0d1420, CHROME = 0x9aa0a8;

function wheels(g, hw, y, zs, r = 0.75) {
  for (const z of zs) {
    for (const x of [-hw, hw]) {
      g.cyl(r, r, 0.55, 10, 0x08080a, { x, y, z, rz: Math.PI / 2 });
      g.cyl(r * 0.45, r * 0.45, 0.62, 8, CHROME, { x, y, z, rz: Math.PI / 2 });
    }
  }
}

function lamps(g, hw, y, zf, zb) {
  for (const x of [-hw, hw]) {
    g.box(0.75, 0.34, 0.12, 0xfff6d8, { x, y, z: zf, glow: 0xfff0c0, k: 1.5 });
    g.box(0.8, 0.3, 0.12, 0x701010, { x, y, z: zb, glow: 0xff1a10, k: 1.2 });
  }
}

const BUILDERS = {
  sedan: () => {
    const g = new Geo(true);
    g.box(3.6, 1.1, 8.0, 0xffffff, { y: -0.2 });
    g.box(3.66, 0.35, 8.1, DARK, { y: -0.75 });
    g.box(3.25, 1.05, 4.2, GLASS, { y: 0.83, z: -0.5 });
    g.box(3.3, 0.16, 3.2, 0xffffff, { y: 1.42, z: -0.6 });
    for (const x of [-1.62, 1.62]) g.box(0.12, 1.05, 0.22, 0xffffff, { x, y: 0.85, z: -0.5 });
    lamps(g, 1.2, -0.1, 4.02, -4.02);
    wheels(g, 1.7, -0.72, [2.5, -2.5]);
    return g.build();
  },
  taxi: () => {
    const g = new Geo(true);
    g.box(3.6, 1.1, 8.0, 0xffffff, { y: -0.2 });
    g.box(3.66, 0.35, 8.1, DARK, { y: -0.75 });
    g.box(3.25, 1.05, 4.2, GLASS, { y: 0.83, z: -0.5 });
    g.box(3.3, 0.16, 3.2, 0xffffff, { y: 1.42, z: -0.6 });
    g.box(1.5, 0.55, 0.7, 0x201800, { y: 1.75, z: -0.5, glow: 0xffc830, k: 2.2 });
    for (let i = -3; i < 4; i++) g.box(3.68, 0.22, 0.45, DARK, { y: -0.12, z: i * 1.0 });
    lamps(g, 1.2, -0.1, 4.02, -4.02);
    wheels(g, 1.7, -0.72, [2.5, -2.5]);
    return g.build();
  },
  sports: () => {
    const g = new Geo(true);
    g.box(3.7, 0.8, 8.2, 0xffffff, { y: -0.3 });
    g.box(3.5, 0.4, 2.6, 0xffffff, { y: 0.14, z: 2.4, rx: 0.1 });
    g.box(3.1, 0.75, 2.8, GLASS, { y: 0.5, z: -0.7 });
    g.box(2.9, 0.12, 1.9, 0xffffff, { y: 0.92, z: -0.9 });
    g.box(3.8, 0.14, 0.9, 0xffffff, { y: 0.55, z: -3.7 });
    for (const x of [-1.5, 1.5]) g.box(0.2, 0.55, 0.3, DARK, { x, y: 0.25, z: -3.7 });
    lamps(g, 1.3, -0.25, 4.12, -4.12);
    wheels(g, 1.75, -0.68, [2.6, -2.6], 0.72);
    return g.build();
  },
  pickup: () => {
    const g = new Geo(true);
    g.box(3.8, 1.1, 8.6, 0xffffff, { y: -0.2 });
    g.box(3.7, 1.5, 2.8, GLASS, { y: 1.05, z: 0.9 });
    g.box(3.75, 0.18, 2.6, 0xffffff, { y: 1.85, z: 0.8 });
    for (const x of [-1.8, 1.8]) g.box(0.2, 0.8, 3.4, 0xffffff, { x, y: 0.7, z: -2.4 });
    g.box(3.8, 0.8, 0.2, 0xffffff, { y: 0.7, z: -4.2 });
    lamps(g, 1.3, -0.1, 4.32, -4.32);
    wheels(g, 1.85, -0.75, [2.7, -2.8], 0.9);
    return g.build();
  },
  limo: () => {
    const g = new Geo(true);
    g.box(3.6, 1.1, 14, 0xffffff, { y: -0.2 });
    g.box(3.66, 0.3, 14.1, CHROME, { y: -0.72 });
    g.box(3.3, 0.95, 9.4, GLASS, { y: 0.8, z: -0.7, glow: 0xff5ad0, k: 0.25 });
    g.box(3.35, 0.16, 8.8, 0xffffff, { y: 1.34, z: -0.7 });
    for (let i = 0; i < 5; i++) g.box(3.4, 0.95, 0.24, 0xffffff, { y: 0.8, z: -5 + i * 2.2 });
    lamps(g, 1.2, -0.1, 7.02, -7.02);
    wheels(g, 1.7, -0.72, [5, -5]);
    return g.build();
  },
  bus: () => {
    const g = new Geo(true);
    g.box(4.6, 3.6, 17, 0xffffff, { y: 0.15 });
    g.box(4.66, 0.4, 17.1, DARK, { y: -1.55 });
    g.box(4.68, 1.35, 15.4, 0x20242c, { y: 0.8, z: -0.3, glow: 0xffe0a8, k: 0.55 });
    for (let i = 0; i < 8; i++) g.box(4.72, 1.4, 0.22, 0xffffff, { y: 0.8, z: -7.2 + i * 2.05 });
    g.box(4.2, 1.9, 0.14, 0x20242c, { y: 0.55, z: 8.52, glow: 0xffe8c0, k: 0.3 });
    g.box(3.2, 0.55, 0.16, DARK, { y: 1.75, z: 8.55, glow: 0xffa020, k: 1.6 });
    g.box(3.4, 0.4, 5, 0xd8d8d8, { y: 2.15, z: -2 });
    lamps(g, 1.6, -0.85, 8.55, -8.55);
    wheels(g, 2.15, -1.6, [5.6, -5.2], 1.05);
    return g.build();
  },
  cablecar: () => {
    const g = new Geo(true);
    const red = 0x8e2a1e, cream = 0xe9d8b0, gold = 0xc9972f;
    g.box(4.4, 1.7, 11, red, { y: -1.35 });
    g.box(4.48, 0.18, 11.1, gold, { y: -0.55 });
    g.box(4.48, 0.18, 11.1, gold, { y: -2.12 });
    g.box(4.1, 2.2, 4.6, 0x3a2416, { y: 0.55, glow: 0xffc878, k: 0.75 });
    for (let i = -2; i <= 2; i++) g.box(4.2, 2.25, 0.18, cream, { y: 0.55, z: i * 1.15 });
    for (const x of [-2.05, 2.05]) for (const z of [-5.2, -3.7, 3.7, 5.2]) g.box(0.2, 2.3, 0.2, cream, { x, y: 0.6, z });
    g.box(4.7, 0.35, 11.6, cream, { y: 1.85 });
    g.box(3.2, 0.7, 9.2, red, { y: 2.3 });
    g.box(3.25, 0.34, 8.4, 0x2a1a10, { y: 2.3, glow: 0xffd890, k: 1.2 });
    g.box(3.4, 0.18, 9.6, cream, { y: 2.72 });
    g.cyl(0.3, 0.3, 0.3, 8, gold, { y: -0.2, z: 5.6, rx: Math.PI / 2, glow: 0xfff0c0, k: 3 });
    wheels(g, 1.6, -2.15, [3.4, -3.4], 0.55);
    return g.build();
  },
  watertower: () => {
    const g = new Geo(true);
    for (const x of [-1.8, 1.8]) for (const z of [-1.8, 1.8]) g.beam(x, -4.2, z, x * 0.75, -0.8, z * 0.75, 0.32, 0x3a2b20);
    g.beam(-1.6, -3, -1.6, 1.6, -1.6, -1.6, 0.16, 0x3a2b20);
    g.beam(-1.6, -3, 1.6, 1.6, -1.6, 1.6, 0.16, 0x3a2b20);
    g.cyl(2.7, 2.7, 3.8, 14, 0x7a5636, { y: 1.1 });
    for (const y of [-0.5, 1.1, 2.7]) g.cyl(2.78, 2.78, 0.18, 14, 0x2a2a2e, { y });
    g.cone(3.1, 1.7, 14, 0x4a4650, { y: 3.85 });
    return g.build();
  },
  ac: () => {
    const g = new Geo(true);
    g.box(4.2, 2.0, 3.2, 0x8c929a, {});
    g.box(4.3, 0.2, 3.3, 0x5c6068, { y: 1.05 });
    for (const x of [-1, 1]) {
      g.cyl(0.85, 0.85, 0.3, 12, 0x2c3036, { x, y: 1.25 });
      g.box(1.5, 0.06, 0.18, 0x777d85, { x, y: 1.43, ry: 0.6 });
    }
    for (let i = 0; i < 5; i++) g.box(4.26, 0.1, 2.6, 0x50545c, { y: -0.7 + i * 0.35 });
    return g.build();
  },
  dish: () => {
    const g = new Geo(true);
    g.cyl(0.25, 0.35, 2.2, 8, 0x60656d, { y: -0.9 });
    g.cyl(2.3, 0.3, 0.8, 18, 0xd8dbe0, { y: 0.45, rx: 0.75 });
    g.beam(0, 0.5, 0.2, 0, 1.6, 1.6, 0.14, 0x60656d);
    g.sphere(0.25, 8, 6, 0x701010, { y: 1.65, z: 1.65, glow: 0xff2010, k: 3 });
    return g.build();
  },
  tree: () => {
    const g = new Geo(true);
    g.cyl(0.35, 0.55, 4, 7, 0x4a3323, { y: -3 });
    g.ico(3.0, 1, 0x2f6b34, { y: 0.8 });
    g.ico(2.3, 1, 0x3d7f3a, { x: 1.4, y: 2.0, z: 0.6 });
    g.ico(2.0, 1, 0x28582e, { x: -1.5, y: 1.6, z: -0.8 });
    g.ico(1.7, 1, 0x4a8c40, { x: -0.2, y: 3.2, z: 0.2 });
    return g.build();
  },
  pine: () => {
    const g = new Geo(true);
    g.cyl(0.35, 0.55, 3, 7, 0x3d2a1e, { y: -4.5 });
    g.cone(3.2, 4.6, 9, 0x1e4a30, { y: -1.4 });
    g.cone(2.6, 4.0, 9, 0x24593a, { y: 0.9 });
    g.cone(1.9, 3.8, 9, 0x2a6642, { y: 3.2 });
    return g.build();
  },
  palm: () => {
    const g = new Geo(true);
    g.cyl(0.42, 0.62, 4, 7, 0x8a6a48, { y: -4 });
    g.cyl(0.36, 0.42, 4, 7, 0x7d5f40, { x: 0.18, y: 0 });
    g.cyl(0.3, 0.36, 3.2, 7, 0x8a6a48, { x: 0.45, y: 3.4, rz: -0.1 });
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const tip = i % 2 ? -1.0 : 0.3;
      g.beam(0.6, 5.0, 0, 0.6 + Math.cos(a) * 2.4, 5.9, Math.sin(a) * 2.4, 0.75, 0x3f7a2c, { thickZ: 0.16 });
      g.beam(0.6 + Math.cos(a) * 2.4, 5.9, Math.sin(a) * 2.4, 0.6 + Math.cos(a) * 4.6, 4.9 + tip, Math.sin(a) * 4.6, 0.6, 0x4f8f34, { thickZ: 0.12 });
    }
    g.ico(0.75, 0, 0x6b4a2a, { x: 0.6, y: 4.9 });
    return g.build();
  },
  lamp: () => {
    const g = new Geo(true);
    g.cyl(0.22, 0.34, 9, 7, 0x22252c, { y: -0.2 });
    g.cyl(0.6, 0.75, 0.6, 8, 0x22252c, { y: -4.4 });
    g.box(2.4, 0.18, 0.18, 0x22252c, { x: 1.1, y: 4.15 });
    g.box(1.1, 0.4, 0.7, 0x22252c, { x: 2.2, y: 4.2 });
    g.box(0.9, 0.22, 0.55, 0xfff0c8, { x: 2.2, y: 3.9, glow: 0xffc870, k: 2.2 });
    return g.build();
  },
  globe: () => {
    const g = new Geo(true);
    g.cyl(0.2, 0.34, 8, 8, 0x1d3a34, { y: -0.6 });
    g.cyl(0.6, 0.7, 0.8, 8, 0x1d3a34, { y: -4.3 });
    g.box(2.6, 0.2, 0.2, 0x1d3a34, { y: 3.1 });
    for (const x of [-1.25, 1.25]) g.sphere(0.6, 10, 8, 0xfff2d0, { x, y: 3.8, glow: 0xffd08a, k: 1.35 });
    g.sphere(0.72, 10, 8, 0xfff2d0, { y: 4.4, glow: 0xffd08a, k: 1.35 });
    return g.build();
  },
  snowpine: () => {
    const g = new Geo(true);
    g.cyl(0.35, 0.55, 3, 7, 0x3d2a1e, { y: -4.5 });
    for (const [r, h, y, c] of [[3.2, 4.6, -1.4, 0x1c4a34], [2.6, 4.0, 0.9, 0x22583c], [1.9, 3.8, 3.2, 0x286445]]) {
      g.cone(r, h, 9, c, { y });
      g.cone(r * 0.72, h * 0.72, 9, 0xe6f0ff, { y: y + h * 0.17 });
    }
    return g.build();
  },
  candylamp: () => {
    const g = new Geo(true);
    for (let i = 0; i < 9; i++) g.cyl(0.42, 0.42, 0.86, 10, i % 2 ? 0xf6f6ff : 0xd8182a, { y: -4.2 + i * 0.86 });
    for (let i = 0; i < 7; i++) {
      const a = Math.PI - (i / 6) * Math.PI * 1.05;
      g.cyl(0.42, 0.42, 0.9, 10, i % 2 ? 0xd8182a : 0xf6f6ff, { x: 1.45 + Math.cos(a) * 1.45, y: 3.2 + Math.sin(a) * 1.45, rz: a });
    }
    g.sphere(0.62, 10, 8, 0xfff2d0, { x: 2.9, y: 2.3, glow: 0xffc870, k: 1.7 });
    return g.build();
  },
  present: () => {
    const g = new Geo(true);
    g.box(4, 3.4, 4, 0xffffff, { y: -0.4 });
    g.box(4.35, 0.8, 4.35, 0xffffff, { y: 1.3 });
    g.box(0.8, 4.4, 4.45, 0xffffff, { y: -0.1, glow: 0xffc02a, k: 0.55 });
    g.box(4.45, 4.4, 0.8, 0xffffff, { y: -0.1, glow: 0xffc02a, k: 0.55 });
    for (const s of [-1, 1]) g.torus(0.75, 0.24, 6, 12, 0xffffff, { x: s * 0.8, y: 2.5, rz: s * 0.5, glow: 0xffc02a, k: 0.55 });
    return g.build();
  },
  snowman: () => {
    const g = new Geo(true);
    g.sphere(2.3, 14, 10, 0xeef4ff, { y: -2.4 });
    g.sphere(1.7, 14, 10, 0xf4f8ff, { y: 0.7 });
    g.sphere(1.2, 14, 10, 0xffffff, { y: 3.0 });
    g.cone(0.25, 1.5, 7, 0xff7a1a, { y: 3.0, z: 1.8, rx: Math.PI / 2 });
    for (const x of [-0.42, 0.42]) g.sphere(0.17, 6, 5, 0x101014, { x, y: 3.35, z: 1.08 });
    for (const y of [0.2, 0.9, 1.6]) g.sphere(0.2, 6, 5, 0x101014, { y, z: 1.66 - Math.abs(y - 0.7) * 0.16 });
    g.torus(1.15, 0.34, 7, 16, 0xd8182a, { y: 2.1, rx: Math.PI / 2 });
    g.box(0.6, 1.8, 0.25, 0xd8182a, { x: 0.8, y: 1.3, z: 1.6, rz: 0.15 });
    g.cyl(1.35, 1.35, 0.2, 14, 0x16161c, { y: 3.95 });
    g.cyl(0.85, 0.85, 1.4, 14, 0x16161c, { y: 4.7 });
    g.cyl(0.88, 0.88, 0.3, 14, 0x1f9a4a, { y: 4.2 });
    g.beam(-1.5, 0.9, 0, -3.3, 2.3, 0.3, 0.2, 0x4a3020);
    g.beam(1.5, 0.9, 0, 3.3, 2.0, 0.5, 0.2, 0x4a3020);
    return g.build();
  },
  sleigh: () => {
    const g = new Geo(true);
    for (const x of [-1.5, 1.5]) {
      g.box(0.24, 0.24, 8, 0xe8b838, { x, y: -1.45 });
      g.beam(x, -1.45, 4, x, -0.2, 5.2, 0.24, 0xe8b838);
      for (const z of [-2.4, 0, 2.4]) g.box(0.18, 0.9, 0.18, 0xe8b838, { x, y: -1, z });
    }
    g.box(3.4, 1.3, 6.6, 0xffffff, { y: 0 });
    g.box(3.6, 1.5, 0.5, 0xffffff, { y: 1.1, z: -3.2, rx: -0.2 });
    g.box(3.4, 1.4, 0.5, 0xffffff, { y: 0.8, z: 3.2, rx: 0.45 });
    g.box(3.7, 0.2, 6.8, 0xe8b838, { y: 0.72 });
    g.ico(1.7, 1, 0x8a5a30, { y: 1.3, z: -1.2 });
    g.box(1.2, 1.2, 1.2, 0x2a9a50, { x: -0.7, y: 1.2, z: 1.2, ry: 0.4 });
    g.box(1.1, 0.9, 1.1, 0x3a7ae0, { x: 0.8, y: 1.1, z: 1.0, ry: -0.3 });
    lamps(g, 1.3, 0.2, 3.5, -3.5);
    return g.build();
  },
  toytrain: () => {
    const g = new Geo(true);
    wheels(g, 1.9, -1.5, [-3, 0, 3], 1.0);
    g.box(3.4, 1.0, 9, 0x2a2a34, { y: -0.7 });
    g.cyl(1.5, 1.5, 5.4, 14, 0xffffff, { y: 0.9, z: 1.2, rx: Math.PI / 2 });
    g.cyl(1.6, 1.6, 0.4, 14, 0xe8b838, { y: 0.9, z: 3.9, rx: Math.PI / 2 });
    g.box(3.5, 3.6, 2.8, 0xffffff, { y: 1.4, z: -2.8 });
    g.box(4.1, 0.4, 3.4, 0xe8b838, { y: 3.4, z: -2.8 });
    g.box(3.6, 1.1, 1.6, 0x0d1420, { y: 2.2, z: -2.8, glow: 0xffc870, k: 0.8 });
    g.cyl(0.75, 0.4, 1.7, 10, 0xe8b838, { y: 2.9, z: 2.9 });
    g.sphere(0.5, 8, 6, 0xfff6d8, { y: 1.5, z: 4.2, glow: 0xfff0c0, k: 2 });
    return g.build();
  },
  toywagon: () => {
    const g = new Geo(true);
    wheels(g, 1.8, -1.5, [-2.4, 2.4], 0.9);
    g.box(3.6, 1.9, 7.6, 0xffffff, { y: -0.1 });
    g.box(3.9, 0.3, 7.9, 0xe8b838, { y: 0.9 });
    g.box(1.6, 1.6, 1.6, 0xd8182a, { x: -0.6, y: 1.7, z: 2, ry: 0.3 });
    g.box(1.9, 1.5, 1.9, 0x2a9a50, { x: 0.5, y: 1.6, z: -0.2, ry: -0.2 });
    g.box(1.5, 1.9, 1.5, 0x3a7ae0, { x: -0.4, y: 1.8, z: -2.3, ry: 0.5 });
    return g.build();
  },
  rubble: () => {
    const g = new Geo(true);
    g.add(chunkGeometry(31), 0xffffff, { sx: 4.4, sy: 3.4, sz: 4.0 });
    g.add(chunkGeometry(8), 0x8a8078, { x: 1.4, y: 1.2, sx: 2.4, sy: 2.2, sz: 2.4 });
    return g.build();
  },
};

export const PROP_KINDS = {
  sedan: { type: 'car', mass: 1, damage: 70, halfH: 1.4, radius: 3.6, vehicle: true },
  taxi: { type: 'car', mass: 1, damage: 70, halfH: 1.4, radius: 3.6, vehicle: true },
  sports: { type: 'car', mass: 0.9, damage: 65, halfH: 1.25, radius: 3.6, vehicle: true },
  pickup: { type: 'car', mass: 1.2, damage: 80, halfH: 1.6, radius: 3.8, vehicle: true },
  limo: { type: 'limo', mass: 1.8, damage: 100, halfH: 1.4, radius: 5.5, vehicle: true },
  bus: { type: 'bus', mass: 3, damage: 150, halfH: 2.6, radius: 7, vehicle: true },
  cablecar: { type: 'cablecar', mass: 2.6, damage: 135, halfH: 2.7, radius: 5.5, vehicle: true },
  watertower: { type: 'watertower', mass: 2.4, damage: 130, halfH: 4.3, radius: 3.2 },
  ac: { type: 'ac', mass: 1, damage: 60, halfH: 1.1, radius: 2.4 },
  dish: { type: 'dish', mass: 0.8, damage: 55, halfH: 2, radius: 2.4 },
  tree: { type: 'tree', mass: 1.3, damage: 70, halfH: 5, radius: 2.4, plant: true },
  pine: { type: 'tree', mass: 1.3, damage: 70, halfH: 6, radius: 2.4, plant: true },
  palm: { type: 'tree', mass: 1.4, damage: 75, halfH: 6, radius: 2.4, plant: true },
  lamp: { type: 'lamp', mass: 0.6, damage: 50, halfH: 4.6, radius: 1.4, plant: true },
  globe: { type: 'lamp', mass: 0.6, damage: 50, halfH: 4.6, radius: 1.4, plant: true },
  snowpine: { type: 'tree', mass: 1.3, damage: 70, halfH: 6, radius: 2.4, plant: true },
  candylamp: { type: 'lamp', mass: 0.6, damage: 55, halfH: 4.6, radius: 1.4, plant: true },
  present: { type: 'ac', mass: 1, damage: 75, halfH: 2.1, radius: 2.8 },
  snowman: { type: 'tree', mass: 1.1, damage: 65, halfH: 4.7, radius: 2.4, plant: true },
  sleigh: { type: 'car', mass: 1.2, damage: 85, halfH: 1.6, radius: 3.8, vehicle: true },
  toytrain: { type: 'bus', mass: 2.4, damage: 130, halfH: 2.5, radius: 5, vehicle: true },
  toywagon: { type: 'car', mass: 1.4, damage: 85, halfH: 2.4, radius: 4, vehicle: true },
  rubble: { type: 'rubble', mass: 1.6, damage: 90, halfH: 2, radius: 2.6 },
  billboard: { type: 'billboard', mass: 1.8, damage: 100, halfH: 6, radius: 6 },
};

export class Props {
  constructor({ group, groundHeight, rubbleHeight, fx, bus, chunks, shadows }) {
    this.group = group;
    this.groundHeight = groundHeight;
    this.rubbleHeight = rubbleHeight;
    this.fx = fx;
    this.bus = bus;
    this.chunks = chunks;
    this.shadows = shadows;
    this.rand = rng(4471);
    this.list = [];
    this.kinds = new Map(); // kind -> { geometry, mesh, items }
    this.flying = [];
    this.movers = [];
    this.held = [];
    this.materials = new Map();
    this.geometries = new Map();
    this.glow = { value: 1 };
    this.baseMaterial = this._material(0xffffff);
    this.stomped = 0;
  }

  _material(color) {
    const key = new THREE.Color(color).getHexString();
    let m = this.materials.get(key);
    if (m) return m;
    m = new THREE.MeshStandardMaterial({ color, vertexColors: true, roughness: 0.5, metalness: 0.18 });
    const glow = this.glow;
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uGlow = glow;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 aGlow;\nvarying vec3 vGlow;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uGlow;\nvarying vec3 vGlow;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vGlow * uGlow;');
    };
    m.customProgramCacheKey = () => 'world-prop';
    this.materials.set(key, m);
    return m;
  }

  geometry(kind) {
    let g = this.geometries.get(kind);
    if (!g) {
      g = BUILDERS[kind]();
      this.geometries.set(kind, g);
    }
    return g;
  }

  /** Place a prop standing at (x, floorY, z). opts: yaw, color, cell (rooftop), y */
  add(kind, x, z, o = {}) {
    const def = PROP_KINDS[kind];
    const floor = o.y ?? this.groundHeight(x, z);
    const p = {
      kind, def, x, z, y: floor + def.halfH, yaw: o.yaw ?? 0, color: new THREE.Color(o.color ?? 0xffffff),
      q: new THREE.Quaternion().setFromEuler(_e.set(0, o.yaw ?? 0, 0)), alive: true, wreck: false,
      inst: -1, cell: o.cell ?? null, cellY: 0, mover: null, flying: null, scaleY: 1, solo: o.solo ?? null,
    };
    if (p.cell) p.cellY = p.y - p.cell.y;
    this.list.push(p);
    return p;
  }

  /** Make a vehicle drive a straight lane forever. axis 'x'|'z', at the other coordinate. */
  drive(p, { axis, at, from, to, dir, speed }) {
    p.mover = { axis, at, from, to, dir, speed, v: speed };
    p.yaw = axis === 'z' ? (dir > 0 ? 0 : Math.PI) : dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    this.movers.push(p);
  }

  finalize() {
    const byKind = new Map();
    for (const p of this.list) {
      if (p.solo) continue;
      if (!byKind.has(p.kind)) byKind.set(p.kind, []);
      byKind.get(p.kind).push(p);
    }
    for (const [kind, items] of byKind) {
      const mesh = new THREE.InstancedMesh(this.geometry(kind), this.baseMaterial, items.length);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.castShadow = this.shadows && !PROP_KINDS[kind].plant;
      mesh.receiveShadow = true;
      mesh.name = `world-prop-${kind}`;
      this.group.add(mesh);
      this.kinds.set(kind, { mesh, items, dirty: false });
      items.forEach((p, i) => {
        p.inst = i;
        mesh.setColorAt(i, p.color);
        this._write(p);
      });
    }
  }

  _write(p) {
    if (p.solo) {
      p.solo.position.set(p.x, p.y, p.z);
      p.solo.quaternion.copy(p.q);
      p.solo.visible = p.alive;
      return;
    }
    const k = this.kinds.get(p.kind);
    if (!k) return;
    if (!p.alive) k.mesh.setMatrixAt(p.inst, ZERO);
    else {
      _m.compose(_p.set(p.x, p.y, p.z), p.q, _s.set(1, p.scaleY, 1));
      k.mesh.setMatrixAt(p.inst, _m);
    }
    k.mesh.instanceMatrix.needsUpdate = true;
  }

  _tint(p, color) {
    p.color.copy(color);
    const k = this.kinds.get(p.kind);
    if (k && !p.solo) {
      k.mesh.setColorAt(p.inst, p.color);
      k.mesh.instanceColor.needsUpdate = true;
    }
  }

  _break(p, position) {
    if (!p.alive) return;
    p.alive = false;
    p.mover = null;
    p.flying = null;
    this._write(p);
    const pos = position || new THREE.Vector3(p.x, p.y, p.z);
    if (p.def.vehicle) this.fx.explosion(pos.clone(), p.def.mass > 2 ? 1.6 : 1);
    else this.fx.debris(pos.clone(), { count: 14, color: p.def.plant ? 0x3f6b34 : 0x8a8f96, size: 0.9, speed: 1.2 });
    if (p.def.type === 'bus' || p.def.type === 'cablecar') this.fx.glass(pos.clone(), 20);
    for (let i = 0; i < 5; i++) {
      this.chunks.spawn(pos.x, pos.y, pos.z, (this.rand() - 0.5) * 36, 10 + this.rand() * 20, (this.rand() - 0.5) * 36,
        p.def.plant ? new THREE.Color(0x2f5b2c) : p.color.clone().multiplyScalar(0.6), 0.9, 3);
    }
    this.bus?.emit('prop:destroy', { position: pos.clone(), type: p.def.type });
  }

  _launch(p, vx, vy, vz) {
    p.mover = null;
    p.cell = null;
    p.flying = { vx, vy, vz, axis: new THREE.Vector3(this.rand() - 0.5, this.rand() - 0.5, this.rand() - 0.5).normalize(), w: 2 + this.rand() * 6 };
    if (!this.flying.includes(p)) this.flying.push(p);
  }

  /** Blast everything within range. Returns score earned. */
  damage(center, radius, power, dir) {
    let score = 0;
    for (const p of this.list) {
      if (!p.alive || p.flying) continue;
      const dx = p.x - center.x, dy = p.y - center.y, dz = p.z - center.z;
      const reach = radius + p.def.radius * 0.6;
      if (dx * dx + dy * dy + dz * dz > reach * reach) continue;
      const len = Math.hypot(dx, dz) || 1;
      let vx = (dx / len) * (10 + power * 0.18), vz = (dz / len) * (10 + power * 0.18);
      if (dir) {
        const dl = Math.hypot(dir.x, dir.z) || 1;
        vx += (dir.x / dl) * power * 0.25;
        vz += (dir.z / dl) * power * 0.25;
      }
      score += p.wreck ? 10 : p.def.vehicle ? 80 : 30;
      if (p.def.vehicle) {
        if (p.wreck) this._break(p);
        else this._launch(p, vx, 14 + this.rand() * 18 + power * 0.08, vz);
      } else if (p.def.plant) {
        if (p.wreck || power > 55) this._break(p);
        else this._topple(p, dx / len, dz / len);
      } else {
        this._launch(p, vx * 0.7, 10 + this.rand() * 12, vz * 0.7);
      }
    }
    return score;
  }

  _topple(p, nx, nz) {
    p.wreck = true;
    const base = p.y - p.def.halfH;
    p.q.setFromAxisAngle(_p.set(nz, 0, -nx).normalize(), Math.PI / 2 - 0.08);
    p.x += nx * p.def.halfH;
    p.z += nz * p.def.halfH;
    p.y = Math.max(this.groundHeight(p.x, p.z), base - p.def.halfH) + 1;
    this._write(p);
    this.fx.dust(new THREE.Vector3(p.x, p.y, p.z), 0.7);
  }

  update(dt, focus) {
    // traffic
    for (let i = this.movers.length - 1; i >= 0; i--) {
      const p = this.movers[i];
      const m = p.mover;
      if (!m || !p.alive) {
        this.movers.splice(i, 1);
        continue;
      }
      let target = m.speed;
      if (focus) {
        for (const f of focus) {
          const along = (m.axis === 'z' ? f.z - p.z : f.x - p.x) * m.dir;
          const across = Math.abs(m.axis === 'z' ? f.x - m.at : f.z - m.at);
          if (along > 0 && along < 26 && across < 9) target = 0;
        }
      }
      m.v += (target - m.v) * Math.min(1, dt * 3);
      let a = (m.axis === 'z' ? p.z : p.x) + m.dir * m.v * dt;
      if (a > m.to) a = m.from;
      if (a < m.from) a = m.to;
      if (m.axis === 'z') { p.z = a; p.x = m.at; } else { p.x = a; p.z = m.at; }
      const h = this.groundHeight(p.x, p.z);
      const ahead = this.groundHeight(p.x + (m.axis === 'x' ? m.dir * 3 : 0), p.z + (m.axis === 'z' ? m.dir * 3 : 0));
      p.y = h + p.def.halfH;
      p.q.setFromEuler(_e.set(-Math.atan2(ahead - h, 3), p.yaw, 0, 'YXZ'));
      this._write(p);
    }

    // rooftop hardware follows its block; monsters flatten cars they step on
    for (const p of this.list) {
      if (!p.alive || p.flying) continue;
      if (p.cell) {
        const c = p.cell;
        if (c.state !== 0) {
          this._launch(p, (this.rand() - 0.5) * 14, 2 + this.rand() * 8, (this.rand() - 0.5) * 14);
        } else if (c.sink > 0 || c.sag > 0) {
          const y = c.y + p.cellY - c.sink - c.sag * 0.55;
          if (Math.abs(y - p.y) > 0.05) { p.y = y; this._write(p); }
        }
      } else if (focus && p.def.vehicle && !p.wreck && p.def.mass < 1.5) {
        for (const f of focus) {
          const dx = f.x - p.x, dz = f.z - p.z;
          if (dx * dx + dz * dz < 20 && Math.abs(f.y - (p.y - p.def.halfH)) < 2.5) {
            p.wreck = true;
            p.mover = null;
            p.scaleY = 0.38;
            p.y = this.groundHeight(p.x, p.z) + p.def.halfH * 0.38;
            this._tint(p, p.color.clone().multiplyScalar(0.35));
            this._write(p);
            _p.set(p.x, p.y + 1, p.z);
            this.fx.sparks(_p.clone(), new THREE.Vector3(0, 1, 0), 0xffb040, 16);
            this.fx.glass(_p.clone(), 10);
            this.bus?.emit('prop:destroy', { position: _p.clone(), type: p.def.type });
            break;
          }
        }
      }
    }

    // things knocked into the air
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const p = this.flying[i];
      const b = p.flying;
      if (!b || !p.alive) {
        this.flying.splice(i, 1);
        continue;
      }
      b.vy -= 60 * dt;
      p.x += b.vx * dt;
      p.y += b.vy * dt;
      p.z += b.vz * dt;
      _dq.setFromAxisAngle(b.axis, b.w * dt);
      p.q.premultiply(_dq);
      const floor = this.groundHeight(p.x, p.z) + this.rubbleHeight(p.x, p.z);
      if (p.y - p.def.halfH * 0.7 <= floor && b.vy < 0) {
        this.flying.splice(i, 1);
        p.flying = null;
        if (p.def.vehicle) {
          p.wreck = true;
          p.y = floor + p.def.halfH * 0.75;
          _e.setFromQuaternion(p.q, 'YXZ');
          const roll = this.rand() < 0.3 ? Math.PI : (this.rand() - 0.5) * 0.5;
          p.q.setFromEuler(_e.set((this.rand() - 0.5) * 0.3, _e.y, roll, 'YXZ'));
          this._tint(p, p.color.clone().multiplyScalar(0.22));
          this._write(p);
          _p.set(p.x, p.y, p.z);
          this.fx.explosion(_p.clone(), p.def.mass > 2 ? 1.5 : 0.9);
          this.fx.fire(_p.clone(), 0.6, 4);
          this.bus?.emit('prop:destroy', { position: _p.clone(), type: p.def.type });
        } else this._break(p);
        continue;
      }
      this._write(p);
    }
  }

  /** Detach the nearest prop within reach and hand it over as a free object. */
  pickup(pos, reach) {
    let best = null, bd = 1e9;
    for (const p of this.list) {
      if (!p.alive || p.flying) continue;
      const dx = p.x - pos.x, dz = p.z - pos.z;
      const d = Math.hypot(dx, dz) - p.def.radius;
      const dy = p.y - p.def.halfH - pos.y;
      if (d > reach || dy < -9 || dy > 17) continue;
      if (d < bd) { bd = d; best = p; }
    }
    if (!best) return null;
    let object;
    if (best.solo) {
      object = best.solo;
      object.removeFromParent();
      best.solo = object;
    } else {
      object = new THREE.Mesh(this.geometry(best.kind), this._material(best.color.getHex()));
      object.scale.set(1, best.scaleY, 1);
    }
    object.position.set(best.x, best.y, best.z);
    object.quaternion.copy(best.q);
    object.visible = true;
    object.castShadow = this.shadows;
    best.alive = false;
    best.mover = null;
    if (!best.solo) this._write(best);
    return this._held(object, best.def, best.color);
  }

  rubbleProp(info) {
    const color = info.color.clone();
    const object = new THREE.Mesh(this.geometry('rubble'), this._material(color.getHex()));
    object.position.set(info.x, info.y + 1, info.z);
    object.castShadow = this.shadows;
    return this._held(object, PROP_KINDS.rubble, color);
  }

  _held(object, def, color) {
    const prop = { object, type: def.type, mass: def.mass, damage: def.damage, color: color.getHex(), released: false };
    this.held.push(prop);
    return prop;
  }

  release(prop, impactPos) {
    if (!prop || prop.released) return;
    prop.released = true;
    const object = prop.object;
    const pos = (impactPos || object.position).clone();
    object.removeFromParent();
    const i = this.held.indexOf(prop);
    if (i >= 0) this.held.splice(i, 1);
    const def = Object.values(PROP_KINDS).find((d) => d.type === prop.type) || PROP_KINDS.rubble;
    if (def.vehicle) {
      this.fx.explosion(pos.clone(), def.mass > 2 ? 1.7 : 1.1);
      this.fx.glass(pos.clone(), 18);
    } else {
      this.fx.debris(pos.clone(), { count: 22, color: prop.color === 0xffffff ? 0x8a8078 : prop.color, size: 1.3, speed: 1.4 });
      this.fx.dust(pos.clone(), 1.4);
    }
    const c = new THREE.Color(prop.color).multiplyScalar(0.55);
    for (let k = 0; k < 9; k++) {
      this.chunks.spawn(pos.x, pos.y + 1, pos.z, (this.rand() - 0.5) * 44, 8 + this.rand() * 26, (this.rand() - 0.5) * 44, c, 1.2, 3.5);
    }
    this.bus?.emit('prop:destroy', { position: pos, type: prop.type });
  }

  dispose() {
    for (const h of this.held) h.object.removeFromParent();
    this.held.length = 0;
    for (const k of this.kinds.values()) {
      k.mesh.dispose();
      k.mesh.removeFromParent();
    }
    for (const g of this.geometries.values()) g.dispose();
    for (const m of this.materials.values()) m.dispose();
  }
}
