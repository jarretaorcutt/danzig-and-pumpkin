// Effects that follow an object: rage auras (flame shell, ground halo, rising embers) and ribbon trails.
import * as THREE from 'three';
import { fxMaterial, VERT_HEAD, VERT_TAIL, FRAG_HEAD, FRAG_TAIL } from './gpu.js';

const SHELL_VERT = /* glsl */`
${VERT_HEAD}
uniform float uTime;
uniform float uRadius;
uniform float uHeight;
uniform sampler2D uNoise;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vV;
void main() {
  float h = position.y;
  float n = textureLod(uNoise, vec2(uv.x * 4.0, h * 0.7 - uTime * 0.85), 0.0).r;
  float n2 = textureLod(uNoise, vec2(uv.x * 7.0 + 0.3, h * 1.3 - uTime * 1.6), 0.0).g;
  float belly = 0.88 + 0.36 * sin(min(h * 1.1 + 0.1, 1.0) * 3.14159) - 0.5 * h * h;
  float flare = belly * (0.8 + 0.5 * n);
  vec3 p = vec3(position.x * uRadius * flare, h * uHeight * (1.0 + (n2 - 0.4) * 0.75 * h), position.z * uRadius * flare);
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  vN = normalMatrix * normal;
  vV = -mvPosition.xyz;
  vUv = uv;
  ${VERT_TAIL}
}`;

const SHELL_FRAG = /* glsl */`
${FRAG_HEAD}
uniform sampler2D uNoise;
uniform vec3 uColor;
uniform float uTime;
uniform float uAlpha;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vV;
void main() {
  float f1 = texture2D(uNoise, vec2(vUv.x * 9.0, vUv.y * 0.9 - uTime * 2.0)).g;
  float f2 = texture2D(uNoise, vec2(vUv.x * 4.0 - uTime * 0.12, vUv.y * 0.55 - uTime * 1.15)).r;
  float flame = smoothstep(0.46, 0.82, f1 * 0.55 + f2 * 0.55 + (1.0 - vUv.y) * 0.1);
  float ndv = abs(dot(normalize(vN), normalize(vV)));
  float rim = pow(1.0 - ndv, 1.3);
  // strong at the silhouette, faint across the middle so the monster stays readable
  float a = (rim * 0.9 + 0.035) * (0.12 + flame * 1.25) * smoothstep(0.0, 0.12, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y)) * uAlpha;
  a *= smoothstep(0.02, 0.22, ndv); // no hard outline where the shell turns away
  a = clamp(a, 0.0, 1.0);
  if (a < 0.004) discard;
  float peak = max(uColor.r, max(uColor.g, uColor.b));
  vec3 col = mix(uColor, vec3(peak), flame * flame * 0.25);
  float add = 0.45;
  ${FRAG_TAIL}
}`;

const HALO_VERT = /* glsl */`
${VERT_HEAD}
varying vec2 vUv;
void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  vUv = position.xz;
  ${VERT_TAIL}
}`;

const HALO_FRAG = /* glsl */`
${FRAG_HEAD}
uniform sampler2D uNoise;
uniform vec3 uColor;
uniform float uTime;
uniform float uAlpha;
varying vec2 vUv;
void main() {
  float d = length(vUv);
  if (d >= 1.0) discard;
  float ang = atan(vUv.y, vUv.x) / 6.2831853;
  float n = texture2D(uNoise, vec2(ang * 4.0 + uTime * 0.2, d * 0.8 - uTime * 0.9)).r;
  float wave = fract(d * 2.2 - uTime * 1.5);
  float rings = smoothstep(0.55, 0.95, wave) * (1.0 - smoothstep(0.95, 1.0, wave));
  float a = ((1.0 - smoothstep(0.35, 1.0, d)) * (0.2 + n * n * 1.1) + rings * (1.0 - d) * 0.9) * uAlpha;
  a = clamp(a, 0.0, 1.0);
  if (a < 0.004) discard;
  vec3 col = uColor;
  float add = 0.7;
  ${FRAG_TAIL}
}`;

const TRAIL_VERT = /* glsl */`
${VERT_HEAD}
attribute vec2 aU; // distance along (0 = head), side (-1..1)
varying vec2 vU;
void main() {
  vec4 mvPosition = viewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  vU = aU;
  ${VERT_TAIL}
}`;

const TRAIL_FRAG = /* glsl */`
${FRAG_HEAD}
uniform sampler2D uNoise;
uniform vec3 uColor;
uniform float uTime;
uniform float uAlpha;
varying vec2 vU;
void main() {
  float across = 1.0 - abs(vU.y);
  float n = texture2D(uNoise, vec2(vU.x * 2.0 - uTime * 3.0, vU.y * 0.5 + 0.5)).r;
  float a = pow(max(0.0, 1.0 - vU.x), 1.3) * smoothstep(0.0, 0.75, across) * (0.65 + n * 0.7) * uAlpha;
  a = clamp(a, 0.0, 1.0);
  if (a < 0.004) discard;
  float peak = max(uColor.r, max(uColor.g, uColor.b));
  vec3 col = mix(uColor, vec3(peak), across * across * across * (1.0 - vU.x));
  float add = 0.6;
  ${FRAG_TAIL}
}`;

const TRAIL_POINTS = 24;

export function createAuras(parent, shared, textures, particles, groundAt, counts = { aura: 8, trail: 24 }) {
  const shellGeo = new THREE.CylinderGeometry(1, 1, 1, 56, 28, true);
  shellGeo.translate(0, 0.5, 0);
  const haloGeo = new THREE.PlaneGeometry(2, 2);
  haloGeo.rotateX(-Math.PI / 2);

  const auras = [];
  for (let i = 0; i < counts.aura; i++) {
    const shell = new THREE.Mesh(shellGeo, fxMaterial({
      uniforms: {
        uTime: shared.time, uNoise: { value: textures.noise }, uColor: { value: new THREE.Color() },
        uAlpha: { value: 0 }, uRadius: { value: 7 }, uHeight: { value: 25 },
      },
      vertexShader: SHELL_VERT, fragmentShader: SHELL_FRAG, side: THREE.DoubleSide,
    }));
    const halo = new THREE.Mesh(haloGeo, fxMaterial({
      uniforms: {
        uTime: shared.time, uNoise: { value: textures.noise },
        uColor: shell.material.uniforms.uColor, uAlpha: { value: 0 },
      },
      vertexShader: HALO_VERT, fragmentShader: HALO_FRAG,
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6,
    }));
    const group = new THREE.Group();
    shell.frustumCulled = false;
    shell.renderOrder = 28;
    halo.renderOrder = 5;
    group.add(shell, halo);
    group.visible = false;
    parent.add(group);
    auras.push({
      group, shell, halo, active: false, target: null, hadParent: false, stopping: false, fade: 0, age: 0, acc: 0,
      gen: 0, started: 0, color: new THREE.Color(), height: 25, radius: 7,
    });
  }

  // ribbon trails
  const uAttr = new Float32Array(TRAIL_POINTS * 4);
  const index = [];
  for (let i = 0; i < TRAIL_POINTS; i++) {
    uAttr[i * 4] = uAttr[i * 4 + 2] = i / (TRAIL_POINTS - 1);
    uAttr[i * 4 + 1] = -1;
    uAttr[i * 4 + 3] = 1;
    if (i < TRAIL_POINTS - 1) {
      const a = i * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const trails = [];
  for (let i = 0; i < counts.trail; i++) {
    const geo = new THREE.BufferGeometry();
    const pos = new THREE.BufferAttribute(new Float32Array(TRAIL_POINTS * 6), 3);
    pos.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', pos);
    geo.setAttribute('aU', new THREE.BufferAttribute(uAttr, 2));
    geo.setIndex(index);
    const mesh = new THREE.Mesh(geo, fxMaterial({
      uniforms: {
        uTime: shared.time, uNoise: { value: textures.noise }, uColor: { value: new THREE.Color() },
        uAlpha: { value: 0 },
      },
      vertexShader: TRAIL_VERT, fragmentShader: TRAIL_FRAG, side: THREE.DoubleSide,
    }));
    mesh.frustumCulled = false;
    mesh.renderOrder = 25;
    mesh.visible = false;
    parent.add(mesh);
    trails.push({
      mesh, pos, history: new Float32Array(TRAIL_POINTS * 3), active: false, target: null, hadParent: false,
      stopping: false, fade: 1, width: 2, gen: 0, started: 0, primed: false,
    });
  }

  const p = new THREE.Vector3(), camPos = new THREE.Vector3();
  const t = new THREE.Vector3(), v = new THREE.Vector3(), s = new THREE.Vector3();
  let serial = 0;

  function acquire(pool) {
    let e = pool.find((x) => !x.active);
    if (!e) e = pool.reduce((a, x) => (x.started < a.started ? x : a));
    e.active = true;
    e.stopping = false;
    e.gen++;
    e.started = ++serial;
    return e;
  }

  function makeHandle(e) {
    const gen = e.gen;
    return { stop() { if (e.gen === gen && e.active) e.stopping = true; } };
  }

  const noHandle = { stop() {} };

  function aura(object, { color, height = 25, radius = 7 } = {}) {
    if (!object) return noHandle;
    const a = acquire(auras);
    a.target = object;
    a.hadParent = !!object.parent;
    a.fade = 0;
    a.age = 0;
    a.acc = 0;
    a.height = height;
    a.radius = radius;
    a.color.set(color ?? 0xff3048);
    const c = a.color;
    const n = 1 / Math.max(c.r, c.g, c.b, 1e-3);
    a.shell.material.uniforms.uColor.value.setRGB(c.r * n * 1.6, c.g * n * 1.6, c.b * n * 1.6);
    a.shell.material.uniforms.uRadius.value = radius * 1.18;
    a.shell.material.uniforms.uHeight.value = height * 1.22;
    a.halo.scale.set(radius * 2.4, 1, radius * 2.4);
    return makeHandle(a);
  }

  function trail(object, { color, width = 2.2 } = {}) {
    if (!object) return noHandle;
    const e = acquire(trails);
    e.target = object;
    e.hadParent = !!object.parent;
    e.fade = 1;
    e.width = width;
    e.primed = false;
    const c = e.mesh.material.uniforms.uColor.value.set(color ?? 0xffd070);
    const n = 1 / Math.max(c.r, c.g, c.b, 1e-3);
    c.setRGB(c.r * n * 2.2, c.g * n * 2.2, c.b * n * 2.2);
    return makeHandle(e);
  }

  function updateAura(a, dt) {
    const obj = a.target;
    if (a.hadParent && !obj.parent) a.stopping = true;
    else if (obj.parent) a.hadParent = true;
    a.fade += a.stopping ? -dt / 0.35 : dt / 0.3;
    a.fade = Math.min(a.fade, 1);
    if (a.stopping && a.fade <= 0) { a.active = false; a.group.visible = false; a.target = null; return; }
    a.age += dt;
    obj.getWorldPosition(p);
    const floor = groundAt(p.x, p.z);
    a.group.visible = true;
    a.shell.position.copy(p);
    a.halo.position.set(p.x, Math.abs(p.y - floor) < 6 ? floor + 0.3 : p.y + 0.3, p.z);
    const flash = Math.max(0, 1 - a.age / 0.35);
    const f = Math.max(a.fade, 0);
    a.shell.material.uniforms.uAlpha.value = f * (0.9 + 0.1 * Math.sin(a.age * 17) + flash * 0.8);
    a.halo.material.uniforms.uAlpha.value = f * (0.8 + flash);
    if (dt <= 0 || a.stopping) return;
    const c = a.color;
    const n = 1 / Math.max(c.r, c.g, c.b, 1e-3);
    a.acc += dt * 46;
    while (a.acc >= 1) {
      a.acc -= 1;
      const ang = Math.random() * 6.2832, rr = a.radius * (0.75 + Math.random() * 0.55);
      const k = particles.spark();
      k.x = p.x + Math.cos(ang) * rr; k.y = p.y + Math.random() * a.height * 0.6; k.z = p.z + Math.sin(ang) * rr;
      k.vx = Math.cos(ang) * 3; k.vy = 12 + Math.random() * 24; k.vz = Math.sin(ang) * 3;
      k.grav = -14; k.drag = 0.8; k.stretch = 0.055;
      k.r = c.r * n * 3 + 0.25; k.g = c.g * n * 3 + 0.25; k.b = c.b * n * 3 + 0.25;
      k.width = 0.25 + Math.random() * 0.4; k.life = 0.45 + Math.random() * 0.6; k.floor = floor;
      particles.emitSpark();
      if (Math.random() < 0.12) {
        const g = particles.sprite();
        g.x = p.x + Math.cos(ang) * rr * 0.8; g.y = p.y + Math.random() * 3; g.z = p.z + Math.sin(ang) * rr * 0.8;
        g.vy = 14 + Math.random() * 12; g.drag = 0.6; g.life = 0.7; g.s0 = 4.5; g.s1 = 1; g.cell = 0;
        g.color(c.r * n * 1.8, c.g * n * 1.8, c.b * n * 1.8); g.add0 = g.add1 = 0.85; g.alpha = 0.55; g.fadeIn = 0.15;
        particles.glow();
      }
    }
  }

  function updateTrail(e, dt, camera) {
    const obj = e.target;
    if (e.hadParent && !obj.parent) e.stopping = true;
    else if (obj.parent) e.hadParent = true;
    if (e.stopping) {
      e.fade -= dt / 0.28;
      if (e.fade <= 0) { e.active = false; e.mesh.visible = false; e.target = null; return; }
    }
    const h = e.history;
    if (!e.stopping) obj.getWorldPosition(p);
    else p.set(h[0], h[1], h[2]);
    const jumped = e.primed && (p.x - h[0]) ** 2 + (p.y - h[1]) ** 2 + (p.z - h[2]) ** 2 > 45 * 45;
    if (!e.primed || jumped) {
      for (let i = 0; i < TRAIL_POINTS; i++) { h[i * 3] = p.x; h[i * 3 + 1] = p.y; h[i * 3 + 2] = p.z; }
      e.primed = true;
    } else if (dt > 0) {
      h.copyWithin(3, 0, (TRAIL_POINTS - 1) * 3);
      h[0] = p.x; h[1] = p.y; h[2] = p.z;
    }
    camera.getWorldPosition(camPos);
    const out = e.pos.array;
    for (let i = 0; i < TRAIL_POINTS; i++) {
      const a = Math.max(0, i - 1) * 3, b = Math.min(TRAIL_POINTS - 1, i + 1) * 3, o = i * 3;
      t.set(h[a] - h[b], h[a + 1] - h[b + 1], h[a + 2] - h[b + 2]);
      v.set(camPos.x - h[o], camPos.y - h[o + 1], camPos.z - h[o + 2]);
      s.copy(t).cross(v);
      const l = s.length();
      const u = i / (TRAIL_POINTS - 1);
      s.multiplyScalar(l > 1e-6 ? (e.width * 0.5 * (1 - u * 0.8)) / l : 0);
      out[i * 6] = h[o] - s.x; out[i * 6 + 1] = h[o + 1] - s.y; out[i * 6 + 2] = h[o + 2] - s.z;
      out[i * 6 + 3] = h[o] + s.x; out[i * 6 + 4] = h[o + 1] + s.y; out[i * 6 + 5] = h[o + 2] + s.z;
    }
    e.pos.needsUpdate = true;
    e.mesh.material.uniforms.uAlpha.value = Math.max(0, e.fade);
    e.mesh.visible = true;
  }

  return {
    aura,
    trail,
    update(dt, camera) {
      for (const a of auras) if (a.active) updateAura(a, dt);
      for (const e of trails) if (e.active) updateTrail(e, dt, camera);
    },
    setVisibility(force) {
      for (const a of auras) a.group.visible = force || a.active;
      for (const e of trails) e.mesh.visible = force || (e.active && e.primed);
    },
    get live() { return auras.filter((a) => a.active).length + trails.filter((e) => e.active).length; },
    clear() {
      for (const a of auras) { a.active = false; a.group.visible = false; a.target = null; }
      for (const e of trails) { e.active = false; e.mesh.visible = false; e.target = null; }
    },
    dispose() {
      for (const a of auras) { a.shell.material.dispose(); a.halo.material.dispose(); a.group.removeFromParent(); }
      for (const e of trails) { e.mesh.geometry.dispose(); e.mesh.material.dispose(); e.mesh.removeFromParent(); }
      shellGeo.dispose();
      haloGeo.dispose();
    },
  };
}
