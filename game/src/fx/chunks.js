// Tumbling solid debris and glass shards: instanced meshes with CPU gravity, bounce and settling.
import * as THREE from 'three';
import { makeRng } from './textures.js';

const STRIDE = 18; // px py pz  vx vy vz  qx qy qz qw  ax ay az  spin  size  age life floor
const FALL = 62;

/** Push vertices around so primitives read as broken rubble. Identical positions move identically. */
function jitter(geometry, amount, seed) {
  const pos = geometry.attributes.position;
  const seen = new Map();
  const r = makeRng(seed);
  for (let i = 0; i < pos.count; i++) {
    const key = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
    let d = seen.get(key);
    if (!d) {
      d = [(r() - 0.5) * amount, (r() - 0.5) * amount, (r() - 0.5) * amount];
      seen.set(key, d);
    }
    pos.setXYZ(i, pos.getX(i) + d[0], pos.getY(i) + d[1], pos.getZ(i) + d[2]);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function chunkGeometries() {
  const rock = new THREE.DodecahedronGeometry(0.62, 0);
  const slab = new THREE.BoxGeometry(1.5, 0.42, 1.05, 2, 1, 2);
  const beam = new THREE.BoxGeometry(0.3, 2.1, 0.36, 1, 3, 1);
  return [jitter(rock, 0.34, 11), jitter(slab, 0.24, 23), jitter(beam, 0.13, 37)];
}

class Swarm {
  constructor(geometry, material, capacity) {
    this.capacity = capacity;
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    const white = new THREE.Color(1, 1, 1);
    for (let i = 0; i < capacity; i++) {
      this.mesh.setColorAt(i, white);
      this.hide(i);
    }
    this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.data = new Float32Array(capacity * STRIDE);
    this.base = new Float32Array(capacity * 3);
    this.alive = new Uint8Array(capacity);
    this.bounces = new Uint8Array(capacity);
    this.cursor = 0;
    this.live = 0;
  }

  hide(i) {
    const m = this.mesh.instanceMatrix.array;
    const o = i * 16;
    m.fill(0, o, o + 16);
    m[o + 15] = 1;
  }

  spawn(x, y, z, vx, vy, vz, size, life, floor, color) {
    const i = this.cursor;
    this.cursor = (i + 1) % this.capacity;
    if (!this.alive[i]) this.live++;
    this.alive[i] = 1;
    this.bounces[i] = 0;
    const d = this.data, o = i * STRIDE;
    d[o] = x; d[o + 1] = y; d[o + 2] = z;
    d[o + 3] = vx; d[o + 4] = vy; d[o + 5] = vz;
    let qx = Math.random() - 0.5, qy = Math.random() - 0.5, qz = Math.random() - 0.5, qw = Math.random() - 0.5;
    let l = Math.hypot(qx, qy, qz, qw) || 1;
    d[o + 6] = qx / l; d[o + 7] = qy / l; d[o + 8] = qz / l; d[o + 9] = qw / l;
    qx = Math.random() - 0.5; qy = Math.random() - 0.5; qz = Math.random() - 0.5;
    l = Math.hypot(qx, qy, qz) || 1;
    d[o + 10] = qx / l; d[o + 11] = qy / l; d[o + 12] = qz / l;
    d[o + 13] = 4 + Math.random() * 10;
    d[o + 14] = size;
    d[o + 15] = 0;
    d[o + 16] = life;
    d[o + 17] = floor;
    this.base[i * 3] = color.r; this.base[i * 3 + 1] = color.g; this.base[i * 3 + 2] = color.b;
    this.mesh.setColorAt(i, color);
    this.mesh.instanceColor.needsUpdate = true;
  }

  clear() {
    for (let i = 0; i < this.capacity; i++) this.hide(i);
    this.alive.fill(0);
    this.live = 0;
    this.cursor = 0;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Compose position / quaternion / uniform scale straight into the instance matrix array. */
function writeMatrix(m, o, x, y, z, qx, qy, qz, qw, s) {
  const x2 = qx + qx, y2 = qy + qy, z2 = qz + qz;
  const xx = qx * x2, xy = qx * y2, xz = qx * z2, yy = qy * y2, yz = qy * z2, zz = qz * z2;
  const wx = qw * x2, wy = qw * y2, wz = qw * z2;
  m[o] = (1 - (yy + zz)) * s; m[o + 1] = (xy + wz) * s; m[o + 2] = (xz - wy) * s; m[o + 3] = 0;
  m[o + 4] = (xy - wz) * s; m[o + 5] = (1 - (xx + zz)) * s; m[o + 6] = (yz + wx) * s; m[o + 7] = 0;
  m[o + 8] = (xz + wy) * s; m[o + 9] = (yz - wx) * s; m[o + 10] = (1 - (xx + yy)) * s; m[o + 11] = 0;
  m[o + 12] = x; m[o + 13] = y; m[o + 14] = z; m[o + 15] = 1;
}

function step(swarm, dt, glint, onLand) {
  const { data: d, alive, bounces, base } = swarm;
  const m = swarm.mesh.instanceMatrix.array;
  const colors = swarm.mesh.instanceColor.array;
  for (let i = 0; i < swarm.capacity; i++) {
    if (!alive[i]) continue;
    const o = i * STRIDE;
    const age = (d[o + 15] += dt);
    const life = d[o + 16];
    if (age >= life) {
      alive[i] = 0;
      swarm.live--;
      swarm.hide(i);
      continue;
    }
    const size = d[o + 14];
    d[o + 4] -= FALL * dt;
    d[o] += d[o + 3] * dt;
    d[o + 1] += d[o + 4] * dt;
    d[o + 2] += d[o + 5] * dt;
    const rest = d[o + 17] + size * 0.3;
    if (d[o + 1] < rest) {
      d[o + 1] = rest;
      const vy = d[o + 4];
      if (vy < -9) {
        d[o + 4] = -vy * 0.3;
        d[o + 3] *= 0.6;
        d[o + 5] *= 0.6;
        d[o + 13] *= 0.65;
        if (bounces[i] === 0 && onLand) onLand(d[o], d[o + 17], d[o + 2], size);
        bounces[i]++;
      } else {
        d[o + 4] = 0;
        const grip = Math.exp(-7 * dt);
        d[o + 3] *= grip;
        d[o + 5] *= grip;
        d[o + 13] *= Math.exp(-10 * dt);
      }
    }
    // integrate spin: q = axisAngle * q
    const half = d[o + 13] * dt * 0.5;
    const sn = Math.sin(half), cw = Math.cos(half);
    const ax = d[o + 10] * sn, ay = d[o + 11] * sn, az = d[o + 12] * sn;
    const qx = d[o + 6], qy = d[o + 7], qz = d[o + 8], qw = d[o + 9];
    let nx = cw * qx + ax * qw + ay * qz - az * qy;
    let ny = cw * qy - ax * qz + ay * qw + az * qx;
    let nz = cw * qz + ax * qy - ay * qx + az * qw;
    let nw = cw * qw - ax * qx - ay * qy - az * qz;
    const l = 1 / (Math.hypot(nx, ny, nz, nw) || 1);
    nx *= l; ny *= l; nz *= l; nw *= l;
    d[o + 6] = nx; d[o + 7] = ny; d[o + 8] = nz; d[o + 9] = nw;
    const left = life - age;
    const shrink = left < 0.6 ? left / 0.6 : 1;
    writeMatrix(m, i * 16, d[o], d[o + 1], d[o + 2], nx, ny, nz, nw, size * shrink);
    if (glint) {
      // glass: flash white when a face happens to mirror the sky
      const fx = 2 * (nx * nz + nw * ny), fy = 2 * (ny * nz - nw * nx), fz = 1 - 2 * (nx * nx + ny * ny);
      let g = Math.abs(fx * 0.35 + fy * 0.8 + fz * 0.48);
      g *= g; g *= g; g *= g;
      const k = i * 3, boost = 0.7 + g * 2.6;
      colors[k] = base[k] * boost + g * 0.7;
      colors[k + 1] = base[k + 1] * boost + g * 0.8;
      colors[k + 2] = base[k + 2] * boost + g * 0.9;
    }
  }
  swarm.mesh.instanceMatrix.needsUpdate = true;
  if (glint) swarm.mesh.instanceColor.needsUpdate = true;
}

export function createChunks(parent, scale, onLand) {
  // a touch of self-light keeps rubble readable against night ground
  const rubbleMat = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0.04, flatShading: true, emissive: 0x17110d });
  const glassMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false });
  const geos = chunkGeometries();
  const shardGeo = new THREE.BufferGeometry();
  shardGeo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.45, 0, 0.62, -0.2, 0, -0.08, 0.75, 0], 3));
  const caps = [260, 170, 110];
  const rubble = geos.map((g, i) => {
    const s = new Swarm(g, rubbleMat, Math.round(caps[i] * scale));
    s.mesh.castShadow = true;
    s.mesh.receiveShadow = true;
    parent.add(s.mesh);
    return s;
  });
  const glass = new Swarm(shardGeo, glassMat, Math.round(320 * scale));
  glass.mesh.renderOrder = 18;
  parent.add(glass.mesh);
  const all = [...rubble, glass];

  return {
    meshes: all.map((s) => s.mesh),
    /** kind: 0 rock, 1 slab, 2 beam/rebar */
    spawn(kind, x, y, z, vx, vy, vz, size, life, floor, color) {
      rubble[kind].spawn(x, y, z, vx, vy, vz, size, life, floor, color);
    },
    spawnGlass(x, y, z, vx, vy, vz, size, life, floor, color) {
      glass.spawn(x, y, z, vx, vy, vz, size, life, floor, color);
    },
    update(dt) {
      if (dt <= 0) return;
      for (const s of rubble) if (s.live) step(s, dt, false, onLand);
      if (glass.live) step(glass, dt, true, null);
    },
    setVisibility(forceAll) {
      for (const s of all) s.mesh.visible = forceAll || s.live > 0;
    },
    get live() { return all.reduce((n, s) => n + s.live, 0); },
    clear() { for (const s of all) s.clear(); },
    dispose() {
      for (const s of all) {
        s.mesh.removeFromParent();
        s.mesh.geometry.dispose();
        s.mesh.dispose();
      }
      rubbleMat.dispose();
      glassMat.dispose();
    },
  };
}
