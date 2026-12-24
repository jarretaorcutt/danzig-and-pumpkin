// Loose shards thrown off by every hit: a fixed pool in one instanced mesh, with bounce and fade-out.
import * as THREE from 'three';
import { Geo, chunkGeometry, rng } from './util.js';

/** Broken masonry: a painted outer skin over grey concrete with gravel in it. p: local position, s: chunk size in metres. */
export const RUBBLE_GLSL = /* glsl */`
float rbHash(vec3 p) { p = fract(p * vec3(0.1031, 0.1130, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
vec3 rubbleColor(vec3 tint, vec3 p, float s) {
  if (tint.g > tint.r * 1.25 && tint.g > tint.b * 1.25) return tint * (0.7 + 0.6 * rbHash(floor(p * 9.0)));  // plants
  vec3 q = p * s * 5.0 + 40.0, id = floor(q), f = fract(q) - 0.5;
  float fine = 1.0 - smoothstep(0.35, 0.9, length(fwidth(q)));
  float h = rbHash(id);
  float stone = step(length(f), 0.2 + 0.3 * h) * step(0.45, h) * fine;
  vec3 conc = vec3(0.52, 0.48, 0.44) * (0.75 + 0.35 * rbHash(floor(p * 3.0 * s + 9.0)));
  conc = mix(conc, mix(vec3(0.24, 0.21, 0.2), vec3(0.72, 0.66, 0.58), fract(h * 7.0)), stone);
  conc *= 1.0 - 0.5 * smoothstep(0.03, 0.0, abs(p.y + 0.12)) ;             // a cold joint between two pours
  float skin = smoothstep(0.30, 0.33, p.y + 0.05 * rbHash(floor(p * 7.0)));
  float brick = smoothstep(0.17, 0.2, p.y) * (1.0 - skin);
  conc = mix(conc, vec3(0.5, 0.19, 0.11) * (0.7 + 0.6 * h), brick);
  return mix(conc, tint * 1.15, skin);
}`;

/** One chunk with bent reinforcing bars sticking out. Bars carry a rusty vertex colour. */
export function rubbleGeometry(seed, bars = 3) {
  const g = new Geo();
  g.add(chunkGeometry(seed), 0xffffff);
  const r = rng(seed * 7 + 1);
  for (let i = 0; i < bars; i++) {
    const y = -0.25 + i * 0.16, z = r.range(-0.3, 0.3), e = r.range(0.72, 0.95), sgn = i % 2 ? 1 : -1;
    g.beam(0, y, z, sgn * e, y + r.range(-0.05, 0.1), z, 0.045, 0x5a2a16);
    g.beam(sgn * e, y, z, sgn * (e + 0.12), y + r.range(0.12, 0.3), z + r.range(-0.15, 0.15), 0.045, 0x5a2a16);
  }
  return g.build();
}

const _m = new THREE.Matrix4();
const _dq = new THREE.Quaternion();
const _s = new THREE.Vector3();

export class Chunks {
  constructor(group, capacity, groundHeight) {
    this.capacity = capacity;
    this.groundHeight = groundHeight;
    this.rand = rng(99);
    const geo = rubbleGeometry(11, capacity > 300 ? 3 : 0);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, flatShading: true, vertexColors: true });
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vLP;\nvarying float vBar;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLP = position;\nvBar = step(color.r, 0.9);');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vLP;\nvarying float vBar;\n${RUBBLE_GLSL}`)
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = vBar > 0.5 ? vec3(0.13, 0.05, 0.025) : rubbleColor(diffuseColor.rgb, vLP, 1.3);');
    };
    mat.customProgramCacheKey = () => 'world-chunk-2';
    this.mesh = new THREE.InstancedMesh(geo, mat, capacity);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = true;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.items = [];
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    const c = new THREE.Color(0x555555);
    for (let i = 0; i < capacity; i++) {
      this.mesh.setMatrixAt(i, zero);
      this.mesh.setColorAt(i, c);
      this.items.push({ live: false, p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), axis: new THREE.Vector3(1, 0, 0), w: 0, size: 1, life: 0 });
    }
    this.next = 0;
    this.liveCount = 0;
    this.geo = geo;
    this.mat = mat;
    group.add(this.mesh);
  }

  spawn(x, y, z, vx, vy, vz, color, size = 1, life = 4) {
    const i = this.next;
    this.next = (this.next + 1) % this.capacity;
    const it = this.items[i];
    if (!it.live) this.liveCount++;
    const r = this.rand;
    it.live = true;
    it.p.set(x, y, z);
    it.v.set(vx, vy, vz);
    it.q.set(r() - 0.5, r() - 0.5, r() - 0.5, r() - 0.5).normalize();
    it.axis.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize();
    it.w = r.range(2, 11);
    it.size = size * r.range(0.6, 1.4);
    it.life = life * r.range(0.7, 1.3);
    this.mesh.setColorAt(i, color);
    this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt) {
    if (!this.liveCount) return;
    for (let i = 0; i < this.capacity; i++) {
      const it = this.items[i];
      if (!it.live) continue;
      it.life -= dt;
      const resting = it.v.lengthSq() < 0.01;
      if (!resting) {
        it.v.y -= 60 * dt;
        it.p.addScaledVector(it.v, dt);
        _dq.setFromAxisAngle(it.axis, it.w * dt);
        it.q.premultiply(_dq);
        const floor = this.groundHeight(it.p.x, it.p.z) + it.size * 0.35;
        if (it.p.y < floor) {
          it.p.y = floor;
          if (it.v.y < -12) {
            it.v.y *= -0.3;
            it.v.x *= 0.55;
            it.v.z *= 0.55;
            it.w *= 0.5;
          } else it.v.set(0, 0, 0);
        }
      }
      let s = it.size;
      if (it.life < 0.6) s *= Math.max(0, it.life / 0.6);
      if (it.life <= 0) {
        it.live = false;
        this.liveCount--;
        s = 0;
      }
      _m.compose(it.p, it.q, _s.set(s, s, s));
      this.mesh.setMatrixAt(i, _m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.geo.dispose();
    this.mat.dispose();
    this.mesh.dispose();
    this.mesh.removeFromParent();
  }
}
