// Layered energy beams: white-hot core, flowing glow, soft halo, twin spiral ribbons and end flares.
import * as THREE from 'three';
import { fxMaterial, VERT_HEAD, VERT_TAIL, FRAG_HEAD, FRAG_TAIL } from './gpu.js';

const TUBE_VERT = /* glsl */`
${VERT_HEAD}
uniform float uTime;
uniform float uRepeat;
uniform float uWobble;
uniform sampler2D uNoise;
varying vec3 vN;
varying vec3 vV;
varying vec2 vUv;
void main() {
  vec3 p = position;
  float n = textureLod(uNoise, vec2(uv.x, uv.y * uRepeat * 0.6 - uTime * 2.1), 0.0).r;
  p.xz *= 1.0 + (n - 0.5) * uWobble;
  // swell at the mouth and pinch in from the emitter
  p.xz *= 0.55 + 0.45 * smoothstep(0.0, 0.07, uv.y);
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  vN = normalMatrix * normal;
  vV = -mvPosition.xyz;
  vUv = uv;
  ${VERT_TAIL}
}`;

const TUBE_FRAG = /* glsl */`
${FRAG_HEAD}
uniform sampler2D uNoise;
uniform vec3 uColor;
uniform float uTime;
uniform float uAlpha;
uniform float uPower;
uniform float uRepeat;
uniform float uFlow;
uniform float uStreak;
uniform float uAdd;
varying vec3 vN;
varying vec3 vV;
varying vec2 vUv;
void main() {
  float ndv = abs(dot(normalize(vN), normalize(vV)));
  float body = pow(ndv, uPower);
  float n1 = texture2D(uNoise, vec2(vUv.x * 2.0, vUv.y * uRepeat - uTime * uFlow)).r;
  float n2 = texture2D(uNoise, vec2(vUv.x * 3.0 + uTime * 0.5, vUv.y * uRepeat * 0.6 - uTime * uFlow * 0.65)).g;
  float bands = smoothstep(0.55, 1.0, sin((vUv.y * uRepeat * 2.0 - uTime * uFlow * 2.6) * 6.2831853) * 0.5 + 0.5);
  float a = body * (1.0 - uStreak + uStreak * (n1 * n2 * 3.0 + bands * 0.35)) * uAlpha;
  a = clamp(a * smoothstep(0.0, 0.02, vUv.y), 0.0, 1.0);
  if (a < 0.003) discard;
  vec3 col = uColor;
  float add = uAdd;
  ${FRAG_TAIL}
}`;

const SPIRAL_VERT = /* glsl */`
${VERT_HEAD}
uniform float uTime;
uniform float uLen;
uniform float uRad;
varying vec2 vUv;
void main() {
  float s = position.x, side = position.y, strand = position.z;
  float turns = uLen / (uRad * 8.0);
  float ang = s * turns * 6.2831853 - uTime * 17.0 + strand * 3.14159265;
  float rr = uRad * (1.75 + 0.2 * sin(s * 40.0 - uTime * 23.0)) * (0.35 + 0.65 * smoothstep(0.0, 0.1, s));
  float y = s * uLen + side * uRad * 0.75;
  vec3 p = vec3(cos(ang) * rr, y, sin(ang) * rr);
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  vUv = vec2(s, side);
  ${VERT_TAIL}
}`;

const SPIRAL_FRAG = /* glsl */`
${FRAG_HEAD}
uniform vec3 uColor;
uniform float uAlpha;
uniform float uTime;
varying vec2 vUv;
void main() {
  float across = max(0.0, 1.0 - abs(vUv.y) * 2.0);
  float pulse = 0.65 + 0.35 * sin(vUv.x * 55.0 - uTime * 30.0);
  float a = across * pulse * uAlpha * smoothstep(0.0, 0.05, vUv.x) * (1.0 - smoothstep(0.93, 1.0, vUv.x));
  if (a < 0.003) discard;
  float peak = max(uColor.r, max(uColor.g, uColor.b));
  vec3 col = mix(uColor, vec3(peak), across * across * 0.45);
  float add = 0.7;
  ${FRAG_TAIL}
}`;

export const FLARE_VERT = /* glsl */`
${VERT_HEAD}
uniform float uSize;
uniform float uRot;
uniform float uPull;
uniform float uCell;
varying vec2 vUv;
void main() {
  vec4 mvPosition = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float c = cos(uRot), s = sin(uRot);
  vec2 q = position.xy * uSize;
  mvPosition.xyz += normalize(-mvPosition.xyz) * uPull;
  mvPosition.xy += vec2(c * q.x - s * q.y, s * q.x + c * q.y);
  gl_Position = projectionMatrix * mvPosition;
  vUv = (uv + vec2(mod(uCell, 2.0), floor(uCell * 0.5 + 0.01))) * 0.5;
  ${VERT_TAIL}
}`;

export const FLARE_FRAG = /* glsl */`
${FRAG_HEAD}
uniform sampler2D uMap;
uniform vec3 uColor;
uniform float uAlpha;
varying vec2 vUv;
void main() {
  vec4 tex = texture2D(uMap, vUv);
  float a = tex.a * uAlpha;
  if (a < 0.003) discard;
  float peak = max(uColor.r, max(uColor.g, uColor.b));
  vec3 col = mix(uColor, vec3(peak), tex.r * 0.85);
  float add = 0.9;
  ${FRAG_TAIL}
}`;

function spiralGeometry(segments) {
  const pos = [], idx = [];
  for (let strand = 0; strand < 2; strand++) {
    const start = pos.length / 3;
    for (let i = 0; i <= segments; i++) pos.push(i / segments, -0.5, strand, i / segments, 0.5, strand);
    for (let i = 0; i < segments; i++) {
      const a = start + i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

const UP = new THREE.Vector3(0, 1, 0);

export function createBeams(parent, shared, textures, particles, rings, lights, groundAt, count = 7) {
  const tubeGeo = new THREE.CylinderGeometry(1, 1, 1, 20, 48, true);
  tubeGeo.translate(0, 0.5, 0);
  const spiralGeo = spiralGeometry(260);
  const quad = new THREE.PlaneGeometry(1, 1);

  const tube = (power, streak, flow, wobble, add, order) => {
    const m = new THREE.Mesh(tubeGeo, fxMaterial({
      uniforms: {
        uTime: shared.time, uNoise: { value: textures.noise }, uColor: { value: new THREE.Color() },
        uAlpha: { value: 0 }, uPower: { value: power }, uRepeat: { value: 4 }, uFlow: { value: flow },
        uStreak: { value: streak }, uWobble: { value: wobble }, uAdd: { value: add },
      },
      vertexShader: TUBE_VERT, fragmentShader: TUBE_FRAG,
    }));
    m.frustumCulled = false;
    m.renderOrder = order;
    return m;
  };
  const flare = (cell, order) => {
    const m = new THREE.Mesh(quad, fxMaterial({
      uniforms: {
        uMap: { value: textures.glow }, uColor: { value: new THREE.Color() }, uAlpha: { value: 0 },
        uSize: { value: 1 }, uRot: { value: 0 }, uPull: { value: 2 }, uCell: { value: cell },
      },
      vertexShader: FLARE_VERT, fragmentShader: FLARE_FRAG,
    }));
    m.frustumCulled = false;
    m.renderOrder = order;
    return m;
  };

  const pool = [];
  for (let i = 0; i < count; i++) {
    const group = new THREE.Group();
    const shaft = new THREE.Group();
    const halo = tube(2.6, 0.45, 1.6, 0.25, 0.55, 30);
    const glow = tube(1.1, 0.6, 2.6, 0.34, 0.2, 31);
    const core = tube(0.6, 0.2, 4.0, 0.16, 0.15, 32);
    const spiral = new THREE.Mesh(spiralGeo, fxMaterial({
      uniforms: {
        uTime: shared.time, uColor: { value: new THREE.Color() }, uAlpha: { value: 0 },
        uLen: { value: 1 }, uRad: { value: 1 },
      },
      vertexShader: SPIRAL_VERT, fragmentShader: SPIRAL_FRAG, side: THREE.DoubleSide,
    }));
    spiral.frustumCulled = false;
    spiral.renderOrder = 33;
    shaft.add(halo, glow, core, spiral);
    const muzzleGlow = flare(0, 34), muzzleStar = flare(1, 35);
    const endGlow = flare(0, 34), endStar = flare(1, 35);
    const end = new THREE.Group();
    end.add(endGlow, endStar);
    group.add(shaft, muzzleGlow, muzzleStar, end);
    group.visible = false;
    parent.add(group);
    pool.push({
      group, shaft, halo, glow, core, spiral, muzzleGlow, muzzleStar, end, endGlow, endStar,
      active: false, placed: false, stopping: false, age: 0, fade: 0, radius: 1.6, gen: 0, started: 0,
      from: new THREE.Vector3(), to: new THREE.Vector3(), dir: new THREE.Vector3(0, 0, 1), len: 1,
      color: new THREE.Color(), acc: 0, accRing: 0, light: null, burst: false,
    });
  }

  const tmp = new THREE.Vector3(), side = new THREE.Vector3(), top = new THREE.Vector3();
  let serial = 0;

  function free(b) {
    b.active = false;
    b.group.visible = false;
    if (b.light) { lights.release(b.light); b.light = null; }
  }

  function acquire(color, radius) {
    let b = pool.find((s) => !s.active);
    if (!b) b = pool.reduce((a, s) => (s.started < a.started ? s : a));
    if (b.active) free(b);
    b.active = true;
    b.placed = false;
    b.stopping = false;
    b.burst = false;
    b.age = 0;
    b.fade = 1;
    b.acc = 0;
    b.accRing = 0;
    b.gen++;
    b.started = ++serial;
    b.radius = radius;
    b.color.copy(color);
    const c = b.color;
    const peak = Math.max(c.r, c.g, c.b, 1e-3);
    const n = 1 / peak;
    const hue = (mesh, mult, lift = 0) => mesh.material.uniforms.uColor.value.setRGB(c.r * n * mult + lift, c.g * n * mult + lift, c.b * n * mult + lift);
    // only the thin core goes far above 1 (so only it blooms white); the body stays in saturated colour
    hue(b.core, 0.75, 0.52);
    hue(b.glow, 0.8);
    hue(b.halo, 0.66);
    hue(b.spiral, 1.25, 0.12);
    hue(b.muzzleGlow, 0.9);
    hue(b.muzzleStar, 0.95, 0.3);
    hue(b.endGlow, 1.0);
    hue(b.endStar, 0.95, 0.38);
    b.light = lights.hold(c, 1);
    return b;
  }

  /** Random unit vector in the plane across the beam, left in `tmp`. */
  function radial(b) {
    const a = Math.random() * 6.2832;
    return tmp.copy(side).multiplyScalar(Math.cos(a)).addScaledVector(top, Math.sin(a));
  }

  function burstAt(b) {
    const c = b.color, r = b.radius, p = particles.sprite();
    const x = b.to.x, y = b.to.y, z = b.to.z;
    p.x = x; p.y = y; p.z = z; p.life = 0.28; p.s0 = r * 5; p.s1 = r * 14; p.cell = 3;
    p.color(c.r * 1.2, c.g * 1.2, c.b * 1.2); p.alpha = 0.95; p.add0 = p.add1 = 0.25; p.fadeOut = 0.2; p.spin = 0;
    particles.glow();
    p.cell = 2; p.s0 = r * 3; p.s1 = r * 18; p.life = 0.38; p.add0 = p.add1 = 0.45; p.floor = groundAt(x, z); p.soft = r * 4;
    particles.glow();
    for (let i = 0; i < 36; i++) {
      const s = particles.spark();
      const v = radial(b);
      const sp = 24 + Math.random() * 50;
      s.x = x; s.y = y; s.z = z;
      s.vx = v.x * sp - b.dir.x * sp * 0.5; s.vy = v.y * sp + Math.random() * 20; s.vz = v.z * sp - b.dir.z * sp * 0.5;
      s.r = c.r * 3 + 0.3; s.g = c.g * 3 + 0.3; s.b = c.b * 3 + 0.3;
      s.width = r * (0.2 + Math.random() * 0.3); s.life = 0.3 + Math.random() * 0.5; s.floor = groundAt(x, z);
      particles.emitSpark();
    }
    lights.flash(b.to, c, 110, 0.35);
  }

  function emitWhileOn(b, dt, k) {
    const c = b.color, r = b.radius;
    const floor = groundAt(b.to.x, b.to.z);
    b.acc += dt * 90 * k;
    while (b.acc >= 1) {
      b.acc -= 1;
      const atEnd = Math.random() < 0.8;
      const o = atEnd ? b.to : b.from;
      const s = particles.spark();
      const v = radial(b);
      const sp = atEnd ? 18 + Math.random() * 38 : 10 + Math.random() * 14;
      const along = atEnd ? -0.6 : 0.8;
      s.x = o.x + v.x * r; s.y = o.y + v.y * r; s.z = o.z + v.z * r;
      s.vx = v.x * sp + b.dir.x * sp * along; s.vy = v.y * sp + b.dir.y * sp * along + 8; s.vz = v.z * sp + b.dir.z * sp * along;
      s.r = c.r * 2.8 + 0.3; s.g = c.g * 2.8 + 0.3; s.b = c.b * 2.8 + 0.3;
      s.width = r * (0.18 + Math.random() * 0.26); s.life = 0.2 + Math.random() * 0.35; s.floor = floor;
      particles.emitSpark();
    }
    b.accRing += dt;
    if (b.accRing >= 0.11) {
      b.accRing = 0;
      let p = particles.sprite();
      p.x = b.to.x; p.y = b.to.y; p.z = b.to.z; p.cell = 2; p.life = 0.3; p.s0 = r * 3; p.s1 = r * 12;
      p.color(c.r * 1.15, c.g * 1.15, c.b * 1.15); p.alpha = 0.6 * k; p.add0 = p.add1 = 0.35; p.fadeOut = 0.3;
      p.floor = floor; p.soft = r * 3;
      particles.glow();
      p = particles.sprite();
      const v = radial(b);
      p.x = b.to.x + v.x * r; p.y = b.to.y + v.y * r; p.z = b.to.z + v.z * r;
      p.vx = v.x * 9 - b.dir.x * 6; p.vy = 5 + v.y * 6; p.vz = v.z * 9 - b.dir.z * 6;
      p.drag = 2; p.grav = -3; p.life = 0.7; p.s0 = r * 2; p.s1 = r * 6; p.cell = (Math.random() * 4) | 0;
      p.c0[0] = c.r * 1.6 + 0.2; p.c0[1] = c.g * 1.6 + 0.2; p.c0[2] = c.b * 1.6 + 0.2;
      p.c1[0] = c.r; p.c1[1] = c.g; p.c1[2] = c.b;
      p.c2[0] = p.c2[1] = p.c2[2] = 0.05;
      p.add0 = 1; p.add1 = 0.3; p.alpha = 0.55 * k; p.fadeOut = 0.4; p.mid = 0.3;
      particles.puff();
      if (b.to.y - floor < r * 4) {
        rings.decal(3, b.to.x, floor + 0.25, b.to.z, r * 7, r * 8, 0.35, c, 0.9, 0.7 * k, 1);
        if (Math.random() < 0.3) rings.decal(4, b.to.x, floor + 0.15, b.to.z, r * 2.6, r * 2.6, 3.5, shared.scorch, 1, 0.75, 0);
      }
    }
  }

  return {
    pool,
    create({ color, radius = 1.6 } = {}, tmpColor) {
      tmpColor.set(color ?? 0xffb020);
      const b = acquire(tmpColor, radius);
      const gen = b.gen;
      return {
        set(from, to) {
          if (b.gen !== gen || !b.active || b.stopping || !from || !to) return;
          b.from.set(from.x, from.y, from.z);
          b.to.set(to.x, to.y, to.z);
          b.dir.copy(b.to).sub(b.from);
          b.len = Math.max(b.dir.length(), 0.01);
          b.dir.divideScalar(b.len);
          b.placed = true;
        },
        stop() { if (b.gen === gen && b.active) b.stopping = true; },
      };
    },
    update(dt, camera) {
      const time = shared.time.value;
      for (const b of pool) {
        if (!b.active) continue;
        if (b.stopping) {
          b.fade -= dt / 0.2;
          if (b.fade <= 0 || !b.placed) { free(b); continue; }
        }
        if (!b.placed) continue;
        b.age += dt;
        b.group.visible = true;
        const grow = Math.min(b.age / 0.14, 1);
        const overshoot = 1 + Math.sin(grow * Math.PI) * 0.45;
        const fade = Math.max(b.fade, 0);
        const k = (0.15 + 0.85 * grow) * fade;
        const flicker = 1 + Math.sin(time * 47) * 0.06 + Math.sin(time * 71) * 0.04;
        const r = b.radius * overshoot * (0.2 + 0.8 * fade) * (0.35 + 0.65 * grow) * flicker;

        b.shaft.position.copy(b.from);
        b.shaft.quaternion.setFromUnitVectors(UP, b.dir);
        const repeat = b.len / (b.radius * 18);
        b.core.scale.set(r * 0.58, b.len, r * 0.58);
        b.glow.scale.set(r * 1.45, b.len, r * 1.45);
        b.halo.scale.set(r * 2.9, b.len, r * 2.9);
        for (const m of [b.core, b.glow, b.halo]) m.material.uniforms.uRepeat.value = repeat;
        b.core.material.uniforms.uAlpha.value = k;
        b.glow.material.uniforms.uAlpha.value = k * 0.7;
        b.halo.material.uniforms.uAlpha.value = k * 0.2;
        b.spiral.material.uniforms.uAlpha.value = k;
        b.spiral.material.uniforms.uLen.value = b.len;
        b.spiral.material.uniforms.uRad.value = r;

        b.muzzleGlow.position.copy(b.from);
        b.muzzleStar.position.copy(b.from);
        b.end.position.copy(b.to);
        const spinA = time * 2.6, pulse = 1 + 0.18 * Math.sin(time * 33);
        const set = (m, size, alpha, rot, pull) => {
          m.material.uniforms.uSize.value = size;
          m.material.uniforms.uAlpha.value = alpha;
          m.material.uniforms.uRot.value = rot;
          m.material.uniforms.uPull.value = pull;
        };
        set(b.muzzleGlow, r * 5 * pulse, k * 0.3, 0, r * 2.2);
        set(b.muzzleStar, r * 6 * pulse, k * 0.75, spinA, r * 2.4);
        set(b.endGlow, r * 7 * pulse, k * 0.38, 0, r * 4);
        set(b.endStar, r * 9.5 * (2 - pulse), k * 0.8, -spinA * 1.7, r * 4.2);

        // orthonormal frame across the beam, for particle directions
        side.copy(b.dir).cross(UP);
        if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
        side.normalize();
        top.copy(side).cross(b.dir);
        if (!b.burst) { b.burst = true; burstAt(b); }
        if (!b.stopping && dt > 0) emitWhileOn(b, dt, k);
        if (b.light) {
          tmp.copy(b.to).addScaledVector(b.dir, -b.radius * 4);
          lights.move(b.light, tmp, 34 * k * flicker);
        }
      }
    },
    setVisibility(force) { for (const b of pool) b.group.visible = force || (b.active && b.placed); },
    clear() { for (const b of pool) free(b); },
    dispose() {
      for (const b of pool) {
        for (const m of [b.halo, b.glow, b.core, b.spiral, b.muzzleGlow, b.muzzleStar, b.endGlow, b.endStar]) m.material.dispose();
        b.group.removeFromParent();
      }
      tubeGeo.dispose();
      spiralGeo.dispose();
      quad.dispose();
    },
  };
}
