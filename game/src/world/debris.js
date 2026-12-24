// Loose shards thrown off by every hit: a fixed pool in one instanced mesh, with bounce and fade-out.
import * as THREE from 'three';
import { chunkGeometry, rng } from './util.js';

const _m = new THREE.Matrix4();
const _dq = new THREE.Quaternion();
const _s = new THREE.Vector3();

export class Chunks {
  constructor(group, capacity, groundHeight) {
    this.capacity = capacity;
    this.groundHeight = groundHeight;
    this.rand = rng(99);
    const geo = chunkGeometry(11);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true });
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
