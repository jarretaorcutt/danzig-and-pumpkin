// Walls of snow. One slide runs down a straight lane, over whatever ground the city has: a warning on the floor, a tumbling
// crest with powder boiling off it, blows for everyone standing in the way, and heaps that sink away afterwards.
// The ski resort sends them down the mountain; the Yeti calls them in any city.
import * as THREE from 'three';
import { applyHit, isEnemy, targetable } from './combat.js';
import { radialTexture, rng } from '../world/util.js';

const P = new THREE.Vector3(), D = new THREE.Vector3(), S = new THREE.Vector3();
const Q = new THREE.Quaternion(), AX = new THREE.Vector3(), M = new THREE.Matrix4();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const NX = 20, NL = 22;          // the crest: columns across, rows from front to tail
const DEPTH = 20;                // how far behind a crest it still knocks things over
const HEAP_TIME = 11;            // seconds the heaps take to melt away
const REST = 4;                  // slides kept for reuse

/** Height of the snow (0..1) `lag` metres behind the front, for crests at the given lags. */
function profile(lag, lags) {
  let h = 0;
  for (const c of lags) {
    const d = lag - c;
    const v = d < -3 ? 0 : d < 5 ? (d + 3) / 8 : Math.exp(-(d - 5) / 11);
    if (v > h) h = v;
  }
  return h;
}

class Slide {
  constructor(m, group) {
    this.m = m;
    this.active = false;
    this.root = new THREE.Group();
    this.root.name = 'avalanche';
    this.root.visible = false;
    group.add(this.root);
    const low = m.quality === 'low', r = this.r = rng(91);
    const lumps = low ? 40 : 96, puffs = low ? 34 : m.quality === 'high' ? 110 : 70, heaps = low ? 24 : 72;
    const night = m.city.night;
    this.trash = [];
    const keep = (...a) => { this.trash.push(...a); return a[0]; };

    const snow = keep(new THREE.MeshStandardMaterial({ color: 0xeaf2ff, roughness: 1, flatShading: true, emissive: 0x31486e, emissiveIntensity: night ? 0.8 : 0.4 }));

    // the crest itself
    const n = (NX + 1) * (NL + 1), idx = [];
    for (let l = 0; l < NL; l++) for (let i = 0; i < NX; i++) { const a = l * (NX + 1) + i, b = a + NX + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const geo = keep(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3).fill(0.577), 3));
    geo.setIndex(idx);
    const crestMat = keep(snow.clone());
    crestMat.side = THREE.DoubleSide;
    this.crest = new THREE.Mesh(geo, crestMat);
    this.crest.castShadow = !low;
    this.bump = Float32Array.from({ length: n }, () => 0.72 + r() * 0.5);

    // boulders of snow rolling in it
    this.lumps = new THREE.InstancedMesh(keep(new THREE.IcosahedronGeometry(1, low ? 0 : 1)), snow, lumps);
    this.lumps.castShadow = !low;
    this.lump = Array.from({ length: lumps }, () => ({ a: r() * 1.04 - 0.52, lag: r() * r() * 26 - 5, y: r(), s: 1.3 + r() * r() * 4, spin: 3 + r() * 6, ph: r() * 6.28, k: r() }));

    // heaps left lying
    const mound = keep(new THREE.IcosahedronGeometry(1, low ? 2 : 3)), mp = mound.attributes.position;
    for (let i = 0; i < mp.count; i++) {                                     // broken slabs and clods, not a dome
      const x = mp.getX(i), y = Math.max(-0.1, mp.getY(i)), z = mp.getZ(i);
      const k = 0.9 + 0.13 * Math.sin(x * 5.1 + z * 3.3) * Math.sin(z * 8.7 - x * 2.9 + y * 5) + 0.045 * Math.sin(x * 11 + y * 9 + z * 13);
      mp.setXYZ(i, x * k, Math.pow(Math.max(0, y), 1.35) * (k * 1.25 - 0.12), z * k);
    }
    mound.computeVertexNormals();
    this.heaps = new THREE.InstancedMesh(mound, snow, heaps);
    this.heaps.receiveShadow = true;
    this.heap = Array.from({ length: heaps }, (_, i) => ({ at: (i + 0.3 + r() * 0.5) / heaps, a: r() * 0.96 - 0.48, w: 3.5 + r() * r() * 11, h: 1.4 + r() * 3.6, l: 3 + r() * 7, yaw: r() * 6.28, k: 0.6 + r() * 0.5 }));

    // powder: soft cards, moved entirely by the graphics card
    const card = new THREE.PlaneGeometry(1, 1), pg = keep(new THREE.InstancedBufferGeometry());
    pg.index = card.index;
    pg.setAttribute('position', card.attributes.position);
    pg.setAttribute('uv', card.attributes.uv);
    const ap = new Float32Array(puffs * 4);
    for (let i = 0; i < puffs; i++) ap.set([r() * 1.2 - 0.6, r() * r(), r(), r()], i * 4);
    pg.setAttribute('aP', new THREE.InstancedBufferAttribute(ap, 4));
    pg.instanceCount = puffs;
    this.u = {
      uMap: { value: keep(radialTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)', 64)) },
      uFrom: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector2(0, 1) }, uLane: { value: new THREE.Vector4() }, uGround: { value: new THREE.Vector2() },
      uT: { value: 0 }, uFade: { value: 0 },
      uLit: { value: new THREE.Color(night ? 0xc4d4f8 : 0xffffff).multiplyScalar(night ? 0.95 : 1.5) }, uShade: { value: new THREE.Color(night ? 0x5872ac : 0x9db8e4) },
    };
    const pm = keep(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: this.u,
      vertexShader: /* glsl */`
        attribute vec4 aP; uniform vec3 uFrom; uniform vec2 uDir, uGround; uniform vec4 uLane; uniform float uT, uFade;   // uLane: front, width, height, tail
        varying vec2 vUv; varying float vA; varying float vY;
        void main() {
          float tail = uLane.w, age = fract(aP.y + uT * (0.12 + 0.2 * aP.w)), lag = age * tail - 6.0;
          float along = uLane.x - lag, side = aP.x * uLane.y * (1.0 + 0.25 * age) + sin(uT * 1.7 + aP.w * 40.0) * 2.0;
          vec3 c = uFrom + vec3(uDir.x, 0.0, uDir.y) * along + vec3(uDir.y, 0.0, -uDir.x) * side;
          float size = uLane.z * (0.8 + 1.2 * aP.z + 1.3 * age);
          c.y = mix(uGround.x, uGround.y, clamp(lag / tail, 0.0, 1.0)) + uLane.z * (0.25 + (0.5 + 1.0 * aP.z) * (0.4 + age)) + (1.0 - uFade) * 4.0;
          vec4 mv = viewMatrix * vec4(c, 1.0);
          float s = sin(aP.w * 50.0 + uT * 0.5), k = cos(aP.w * 50.0 + uT * 0.5);
          mv.xy += mat2(k, s, -s, k) * position.xy * size;
          mv.z += size * 0.3;
          vUv = uv; vY = (mat2(k, s, -s, k) * position.xy).y + 0.5;
          vA = uFade * smoothstep(0.0, 0.08, age) * pow(1.0 - age, 0.9) * smoothstep(8.0, 30.0, -mv.z) * step(0.0, along + 4.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D uMap; uniform vec3 uLit, uShade; varying vec2 vUv; varying float vA; varying float vY;
        void main() {
          float a = texture2D(uMap, vUv).a; a = smoothstep(0.02, 0.75, a);
          gl_FragColor = vec4(mix(uShade, uLit, smoothstep(0.1, 0.85, vY)), a * vA * 0.62);
          if (gl_FragColor.a < 0.004) discard;
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.powder = new THREE.Mesh(pg, pm);
    this.powder.renderOrder = 5;

    // the warning: arrows running down the lane, draped over the ground
    const dg = keep(new THREE.PlaneGeometry(1, 1, 6, 60));
    dg.attributes.position.setUsage(THREE.DynamicDrawUsage);
    this.du = { uT: { value: 0 }, uFront: { value: 0 }, uA: { value: 0 }, uSize: { value: new THREE.Vector2(1, 1) } };
    const dm = keep(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide, uniforms: this.du,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */`
        uniform float uT, uA, uFront; uniform vec2 uSize; varying vec2 vUv;
        void main() {
          float x = (vUv.x - 0.5) * uSize.x, along = vUv.y * uSize.y, hw = uSize.x * 0.5;
          float edge = smoothstep(hw - 2.6, hw - 2.0, abs(x)) * step(0.34, fract(along / 9.0 - uT * 1.4));
          float arrow = smoothstep(0.02, 0.05, 0.17 - abs(fract((along + abs(x) * 0.8) / 26.0 - uT * 1.25) - 0.5)) * step(abs(x), hw * 0.62);
          float ends = smoothstep(0.0, 6.0, along) * smoothstep(uSize.y, uSize.y - 10.0, along) * smoothstep(uFront - 6.0, uFront + 2.0, along);
          float a = (0.2 + 0.62 * arrow + 0.8 * edge) * ends * uA;
          gl_FragColor = vec4(mix(vec3(1.0, 0.12, 0.03), vec3(1.0, 0.34, 0.02), arrow), min(a, 0.92));
          #include <colorspace_fragment>
        }`,
    }));
    this.lane = new THREE.Mesh(dg, dm);
    this.lane.renderOrder = 3;

    for (const o of [this.crest, this.lumps, this.heaps, this.powder, this.lane]) { o.frustumCulled = false; this.root.add(o); }
  }

  /**
   * o: { x, z (top of the lane), yaw (0 = +z), length, width, height, speed, warn, by (fighter or null),
   *      lags: how far behind the front each crest runs, hits: one per crest, fade, city: { every, radius, power }, onRun }
   */
  start(o) {
    this.o = { warn: 0, lags: [0], by: null, ...o };
    this.dx = Math.sin(o.yaw);
    this.dz = Math.cos(o.yaw);
    this.t = 0;
    this.front = -12;
    this.running = false;
    this.active = true;
    this.landed = 0;
    this.cityAt = this.o.lags.map(() => 0);
    this.struck = this.o.lags.map(() => new Set());
    this.tail = this.o.lags[this.o.lags.length - 1] + 58;
    this.end = o.length + this.tail;
    this.rumbleT = 0;
    this.root.visible = true;
    this.crest.visible = this.lumps.visible = this.powder.visible = false;
    this.lane.visible = this.o.warn > 0;
    this.du.uFront.value = 0;
    for (let i = 0; i < this.heap.length; i++) this.heaps.setMatrixAt(i, ZERO);
    this.heaps.instanceMatrix.needsUpdate = true;
    if (this.lane.visible) this.drape();
    return this;
  }

  ground(x, z) { return this.m.city.groundHeight(x, z); }

  drape() {
    const { x, z, length, width } = this.o, pos = this.lane.geometry.attributes.position, uv = this.lane.geometry.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const s = (uv.getX(i) - 0.5) * width, l = uv.getY(i) * length;
      const px = x + this.dx * l + this.dz * s, pz = z + this.dz * l - this.dx * s;
      pos.setXYZ(i, px, this.ground(px, pz) + 0.55, pz);
    }
    pos.needsUpdate = true;
    this.du.uSize.value.set(width, length);
  }

  stop() {
    this.active = false;
    this.root.visible = false;
    this.o = null;
  }

  update(dt) {
    const { m, o } = this;
    this.t += dt;
    const live = m.phase === 'fight';
    if (this.t < o.warn) {
      this.du.uT.value = this.t;
      this.du.uA.value = Math.min(1, this.t * 4) * (0.8 + 0.2 * Math.sin(this.t * 14));
      this.rumble(dt, 0.35 + 0.5 * (this.t / o.warn));
      if (!live) this.stop();
      return;
    }
    if (!this.running) {
      if (!live) { this.stop(); return; }
      this.running = true;
      this.crest.visible = this.lumps.visible = this.powder.visible = true;
      this.u.uFrom.value.set(o.x, 0, o.z);
      this.u.uDir.value.set(this.dx, this.dz);
      o.onRun?.();
    }
    if (this.front < this.end) {
      this.front += o.speed * dt;
      this.du.uT.value = this.t;
      this.du.uFront.value = Math.max(0, this.front);          // the arrows go under with the snow
      if (live) {
        this.strike();
        this.smash();
        this.rumble(dt, 1);
      }
      this.roll();
    } else {
      this.crest.visible = this.lumps.visible = this.lane.visible = false;
      this.u.uFade.value = Math.max(0, this.u.uFade.value - dt * 0.9);
      if (this.u.uFade.value <= 0) this.powder.visible = false;
    }
    this.u.uT.value = this.t;
    this.settle(dt);
    if (this.front >= this.end && this.landed > HEAP_TIME) this.stop();
  }

  rumble(dt, k) {
    this.rumbleT -= dt;
    if (this.rumbleT > 0) return;
    this.rumbleT = 0.42;
    const { m, o } = this, l = Math.max(0, Math.min(o.length, this.front));
    P.set(o.x + this.dx * l, 4, o.z + this.dz * l);
    m.audio.sfx('crumble', { pan: m.pan(P), pitch: 0.42, volume: 0.5 + 0.5 * k });
    m.shake(0.35 + 1.1 * k, 0.45);
  }

  /** Everyone with their feet in the snow goes over, once per crest. A jump, a climb or a roof is safe. */
  strike() {
    const { m, o } = this;
    for (let i = 0; i < o.lags.length; i++) {
      const at = this.front - o.lags[i], hit = o.hits[i];
      if (at < 0) continue;
      for (const f of m.fighters) {
        if (f.removed || !f.alive || this.struck[i].has(f) || (o.by && !isEnemy(o.by, f))) continue;
        if (!this.caught(f, at, f.radius) || f.state === 'climb' || f.state === 'climbPunch') continue;
        if (f.pos.y - this.ground(f.pos.x, f.pos.z) > o.height * 0.62 || !targetable(f)) continue;
        if (applyHit(m, o.by, f, this.spent(hit, f), this.dx, this.dz) !== 'immune') this.struck[i].add(f);
      }
      for (const u of m.military.units) {
        if (!u.alive || this.struck[i].has(u) || !this.caught(u, at, u.radius) || u.pos.y - this.ground(u.pos.x, u.pos.z) > o.height + 4) continue;
        this.struck[i].add(u);
        m.military.damage(u, hit.dmg * (o.by ? o.by.powerMul() : 1), o.by);
      }
    }
  }

  /** A slide with a `fade` ([from, to, least], metres down the lane) loses force on the way. */
  spent(hit, e) {
    const { o } = this;
    if (!o.fade) return hit;
    const along = (e.pos.x - o.x) * this.dx + (e.pos.z - o.z) * this.dz, [from, to, least] = o.fade;
    const k = 1 - (1 - least) * Math.min(1, Math.max(0, (along - from) / (to - from)));
    return { ...hit, dmg: Math.round(hit.dmg * k) };
  }

  caught(e, at, radius) {
    const rx = e.pos.x - this.o.x, rz = e.pos.z - this.o.z;
    const along = rx * this.dx + rz * this.dz, side = rx * this.dz - rz * this.dx;
    return along <= at && along > at - DEPTH && along < this.o.length && Math.abs(side) < this.o.width / 2 + radius * 0.4;
  }

  /** The snow leans on buildings and carries off cars, trees and cabins. */
  smash() {
    const { m, o } = this, c = o.city;
    if (!c) return;
    for (let i = 0; i < o.lags.length; i++) {
      const power = Array.isArray(c.power) ? c.power[i] : c.power;
      while (this.cityAt[i] < Math.min(o.length, this.front - o.lags[i])) {
        const l = this.cityAt[i];
        this.cityAt[i] += c.every;
        if (!power) continue;
        D.set(this.dx, 0, this.dz);
        const across = Math.max(1, Math.round(o.width / (c.radius * 1.5)));
        for (let k = 0; k < across; k++) {
          const s = ((k + 0.5) / across - 0.5) * o.width;
          P.set(o.x + this.dx * l + this.dz * s, 0, o.z + this.dz * l - this.dx * s);
          P.y = this.ground(P.x, P.z) + Math.min(5, c.radius * 0.5);
          m.damageCity(o.by, P, c.radius, power, D);
        }
      }
    }
  }

  roll() {
    const { o } = this, H = o.height, out = Math.min(1, (this.end - this.front) / 40) * Math.min(1, (this.front + 14) / 26);
    const pos = this.crest.geometry.attributes.position, a = pos.array, len = this.tail - 10;
    let n = 0;
    for (let l = 0; l <= NL; l++) for (let i = 0; i <= NX; i++, n++) {
      const s = (i / NX) * 2 - 1, lag = (l / NL) * len - 4, wob = this.bump[(n * 7 + ((this.t * 9) | 0) * 13) % this.bump.length];
      const bow = s * s * 9 + Math.sin(s * 7 + this.t * 3) * 1.6;
      const h = profile(lag, o.lags) * H * wob * (1 - Math.pow(Math.abs(s), 5)) * out;
      const along = this.front - lag - bow + h * 0.42, side = s * o.width * 0.5;
      const px = o.x + this.dx * along + this.dz * side, pz = o.z + this.dz * along - this.dx * side;
      const gone = along > o.length ? Math.max(0, 1 - (along - o.length) / 14) : along < 0 ? 0 : 1;
      a[n * 3] = px; a[n * 3 + 1] = this.ground(px, pz) - 0.4 + h * gone; a[n * 3 + 2] = pz;
    }
    pos.needsUpdate = true;

    AX.set(this.dz, 0, -this.dx);
    for (let i = 0; i < this.lump.length; i++) {
      const b = this.lump[i], crest = o.lags[i % o.lags.length], lag = crest + b.lag;
      const along = this.front - lag - b.a * b.a * 34, side = b.a * o.width;
      if (along < 0 || along > o.length + 6) { this.lumps.setMatrixAt(i, ZERO); continue; }
      const h = profile(Math.max(lag, crest + 3), o.lags) * H * out;
      P.set(o.x + this.dx * along + this.dz * side, 0, o.z + this.dz * along - this.dx * side);
      P.y = this.ground(P.x, P.z) + h * (0.25 + 0.85 * b.y) + Math.abs(Math.sin(this.t * 7 + b.ph)) * 3 * b.k;
      Q.setFromAxisAngle(AX, this.t * b.spin + b.ph);
      M.compose(P, Q, S.set(b.s, b.s * 0.82, b.s * 0.94).multiplyScalar(out * H / 11));
      this.lumps.setMatrixAt(i, M);
    }
    this.lumps.instanceMatrix.needsUpdate = true;

    const f = Math.max(0, Math.min(o.length, this.front)), b = Math.max(0, this.front - this.tail);
    this.u.uGround.value.set(this.ground(o.x + this.dx * f, o.z + this.dz * f), this.ground(o.x + this.dx * b, o.z + this.dz * b));
    this.u.uLane.value.set(Math.min(this.front, o.length + 6), o.width, H, this.tail);
    this.u.uFade.value = Math.min(1, Math.max(0, out));
  }

  /** Heaps rise as the front goes over them and slowly sink back into the ground. */
  settle(dt) {
    const { o } = this;
    if (this.front >= this.end) this.landed += dt;
    const melt = Math.max(0, this.landed - 2) / (HEAP_TIME - 2);
    for (let i = 0; i < this.heap.length; i++) {
      const h = this.heap[i], along = h.at * o.length, up = Math.min(1, Math.max(0, (this.front - along - 14) / 40));
      const k = up * Math.max(0, 1 - melt / h.k);
      if (k <= 0) { this.heaps.setMatrixAt(i, ZERO); continue; }
      const side = h.a * o.width;
      P.set(o.x + this.dx * along + this.dz * side, 0, o.z + this.dz * along - this.dx * side);
      P.y = this.ground(P.x, P.z) - 0.2;
      Q.setFromAxisAngle(AX.set(0, 1, 0), h.yaw);
      M.compose(P, Q, S.set(h.w * (0.55 + 0.45 * k), h.h * k, h.l * (0.55 + 0.45 * k)));
      this.heaps.setMatrixAt(i, M);
    }
    this.heaps.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.root.removeFromParent();
    this.lumps.dispose();
    this.heaps.dispose();
    for (const t of this.trash) t.dispose();
  }
}

/** Every slide of one match. `ready` builds one before the fight, so the first avalanche does not stutter. */
export function createSlides(m, ready) {
  const pool = [];
  if (ready) pool.push(new Slide(m, m.scene));
  return {
    pool,
    start(o) {
      let s = pool.find((p) => !p.active);
      if (!s && pool.length < REST) pool.push(s = new Slide(m, m.scene));
      if (!s) s = pool.reduce((a, b) => (a.t > b.t ? a : b));
      return s.start(o);
    },
    update(dt) { for (const s of pool) if (s.active) s.update(dt); },
    clear() { for (const s of pool) if (s.active) s.stop(); },
    dispose() { for (const s of pool) s.dispose(); pool.length = 0; },
  };
}
