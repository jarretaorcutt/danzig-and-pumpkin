// Effects that follow an object: rage auras (flame shell, ground halo, rising embers) and ribbon trails.
import * as THREE from 'three';
import { fxMaterial, VERT_HEAD, VERT_TAIL, FRAG_HEAD, FRAG_TAIL } from './gpu.js';

const SHELL_VERT = /* glsl */`
${VERT_HEAD}
uniform float uRadius;
uniform float uHeight;
varying vec3 vP; // across -1..1, up 0..1, layer (0 behind the fighter, 1 in front)
void main() {
  // upright cards that turn to the camera: a tall one behind the fighter, a low one before the feet
  vec3 base = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  vec3 to = cameraPosition - base;
  to.y = 0.0;
  to /= max(length(to), 1e-3);
  vec3 right = vec3(to.z, 0.0, -to.x);
  float front = position.z;
  vec3 wp = base + right * position.x * uRadius * 1.75 + vec3(0.0, position.y * uHeight * mix(1.32, 0.42, front) - 0.6, 0.0)
    + to * uRadius * mix(-0.85, 1.0, front);
  vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  vP = position;
  ${VERT_TAIL}
}`;

const SHELL_FRAG = /* glsl */`
${FRAG_HEAD}
uniform sampler2D uNoise;
uniform vec3 uColor;
uniform float uTime;
uniform float uAlpha;
uniform float uSeed;
varying vec3 vP;
void main() {
  float y = vP.y, front = vP.z;
  float n1 = texture2D(uNoise, vec2(vP.x * 0.6 + uSeed, y * 0.26 - uTime * 0.5)).r;
  float n2 = texture2D(uNoise, vec2(vP.x * 1.4 - uSeed + (n1 - 0.5) * 0.1, y * 0.4 - uTime * 0.95)).g;
  // teardrop outline, torn into tongues that sharpen toward the tip
  float x = abs(vP.x + (n1 - 0.5) * 0.45 * y);
  float w = 0.84 * smoothstep(-0.12, 0.2, y) * pow(max(1.0 - y, 0.0), 0.62);
  float e = w - x + (n2 - 0.52) * (0.22 + 0.62 * y) + (n1 - 0.5) * 0.25;
  float body = smoothstep(0.0, 0.07, e);
  float edge = body * (1.0 - smoothstep(0.03, 0.24, e));
  float lick = smoothstep(0.56, 0.86, n2 * 0.6 + n1 * 0.45) * body;
  float a = mix(edge * 0.95 + lick * 0.42 + body * 0.07, (edge * 0.45 + lick * 0.4) * (1.0 - y) , front);
  a *= smoothstep(0.0, 0.05, y) * (1.0 - smoothstep(0.72, 1.0, y)) * (1.0 - smoothstep(0.86, 1.0, abs(vP.x))) * uAlpha;
  a = clamp(a, 0.0, 1.0);
  if (a < 0.004) discard;
  float peak = max(uColor.r, max(uColor.g, uColor.b));
  float hot = edge * (1.0 - y) * 0.45;
  vec3 col = mix(uColor * (0.7 + 0.5 * edge), vec3(peak), hot);
  float add = 0.5;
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
  float n = texture2D(uNoise, vec2(ang * 4.0 + uTime * 0.2, d * 0.8 - uTime * 0.5)).r;
  float aa = max(fwidth(d), 0.006);
  float line = 1.0 - smoothstep(0.012, 0.012 + aa * 1.5, abs(d - 0.8 - (n - 0.5) * 0.05));
  float wave = fract(d * 1.6 - uTime * 0.9);
  float pulse = smoothstep(0.86, 0.97, wave) * (1.0 - smoothstep(0.97, 1.0, wave)) * (1.0 - d);
  float a = ((1.0 - smoothstep(0.2, 0.95, d)) * (0.16 + n * n * 0.4) + line * (0.35 + n * 0.8) + pulse * 0.5) * uAlpha;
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
  float a = pow(max(0.0, 1.0 - vU.x), 1.3) * smoothstep(vU.x * 0.55 * n, 0.35 + vU.x * 0.6, across) * (0.45 + n * 0.8) * uAlpha;
  a = clamp(a, 0.0, 1.0);
  if (a < 0.004) discard;
  float peak = max(uColor.r, max(uColor.g, uColor.b));
  vec3 col = mix(uColor, vec3(peak), across * across * across * (1.0 - vU.x));
  float add = 0.6;
  ${FRAG_TAIL}
}`;

const TRAIL_POINTS = 24;

export function createAuras(parent, shared, textures, particles, groundAt, counts = { aura: 8, trail: 24 }) {
  const shellGeo = new THREE.BufferGeometry();
  shellGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0, -1, 0, 1, 1, 0, 1, 1, 1, 1, -1, 1, 1], 3));
  shellGeo.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  const haloGeo = new THREE.PlaneGeometry(2, 2);
  haloGeo.rotateX(-Math.PI / 2);

  const auras = [];
  for (let i = 0; i < counts.aura; i++) {
    const shell = new THREE.Mesh(shellGeo, fxMaterial({
      uniforms: {
        uTime: shared.time, uNoise: { value: textures.noise }, uColor: { value: new THREE.Color() },
        uAlpha: { value: 0 }, uRadius: { value: 7 }, uHeight: { value: 25 }, uSeed: { value: i * 0.37 },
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
    shell.renderOrder = 19;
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
    const n = 1 / Math.max(c.r, c.g, c.b, 1e-3) / (0.75 + 0.75 * Math.min(c.r, c.g, c.b)); // pale auras are dimmed, or they bloom white
    a.shell.material.uniforms.uColor.value.setRGB(c.r * n * 1.6, c.g * n * 1.6, c.b * n * 1.6);
    a.shell.material.uniforms.uRadius.value = radius * 1.18;
    a.shell.material.uniforms.uHeight.value = height * 1.22;
    a.halo.scale.set(radius * 2.4, 1, radius * 2.4);
    return makeHandle(a);
  }

  /** Without a width it is a whole running pet: three broad streaks at paw, chest and back height, throwing sparks. */
  function trail(object, { color, width } = {}) {
    if (!object) return noHandle;
    if (width === undefined) {
      const parts = [ribbon(object, color, 3.2, 2), ribbon(object, color, 6.5, 9), ribbon(object, color, 2.6, 16)];
      return { stop() { for (const t of parts) t.stop(); } };
    }
    return ribbon(object, color, width, 0);
  }

  function ribbon(object, color, width, lift) {
    const e = acquire(trails);
    e.target = object;
    e.hadParent = !!object.parent;
    e.fade = 1;
    e.width = width;
    e.lift = lift;
    e.acc = 0;
    e.primed = false;
    const c = e.mesh.material.uniforms.uColor.value.set(color ?? 0xffd070);
    const n = 1 / Math.max(c.r, c.g, c.b, 1e-3);
    c.setRGB(c.r * n * 1.5, c.g * n * 1.5, c.b * n * 1.5);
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
    a.shell.material.uniforms.uAlpha.value = f * (0.86 + 0.08 * Math.sin(a.age * 17) + flash * 0.6);
    a.halo.material.uniforms.uAlpha.value = f * (0.7 + flash);
    if (dt <= 0 || a.stopping) return;
    const c = a.color;
    const n = 1 / Math.max(c.r, c.g, c.b, 1e-3);
    a.acc += dt * 34;
    while (a.acc >= 1) {
      a.acc -= 1;
      const ang = Math.random() * 6.2832, rr = a.radius * (0.75 + Math.random() * 0.55);
      const k = particles.spark();
      k.x = p.x + Math.cos(ang) * rr; k.y = p.y + Math.random() * a.height * 0.6; k.z = p.z + Math.sin(ang) * rr;
      k.vx = Math.cos(ang) * 3; k.vy = 12 + Math.random() * 24; k.vz = Math.sin(ang) * 3;
      k.grav = -14; k.drag = 0.8; k.stretch = 0.055;
      k.r = c.r * n * 3 + 0.25; k.g = c.g * n * 3 + 0.25; k.b = c.b * n * 3 + 0.25;
      k.width = 0.2 + Math.random() * 0.3; k.life = 0.5 + Math.random() * 0.7; k.floor = floor;
      particles.emitSpark();
      if (Math.random() < 0.12) {
        const g = particles.sprite();
        g.x = p.x + Math.cos(ang) * rr * 0.8; g.y = p.y + Math.random() * 3; g.z = p.z + Math.sin(ang) * rr * 0.8;
        g.vy = 14 + Math.random() * 12; g.drag = 0.6; g.life = 0.7; g.s0 = 2.6; g.s1 = 0.6; g.cell = 0;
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
    if (!e.stopping) { obj.getWorldPosition(p); p.y += e.lift; }
    else p.set(h[0], h[1], h[2]);
    const jumped = e.primed && (p.x - h[0]) ** 2 + (p.y - h[1]) ** 2 + (p.z - h[2]) ** 2 > 45 * 45;
    if (!e.primed || jumped) {
      for (let i = 0; i < TRAIL_POINTS; i++) { h[i * 3] = p.x; h[i * 3 + 1] = p.y; h[i * 3 + 2] = p.z; }
      e.primed = true;
    } else if (dt > 0) {
      h.copyWithin(3, 0, (TRAIL_POINTS - 1) * 3);
      h[0] = p.x; h[1] = p.y; h[2] = p.z;
    }
    if (e.lift && !e.stopping && dt > 0) {
      const dx = h[0] - h[6], dy = h[1] - h[7], dz = h[2] - h[8], c = e.mesh.material.uniforms.uColor.value;
      e.acc += Math.min(3, Math.hypot(dx, dy, dz) * 0.35);
      while (e.acc >= 1) {
        e.acc -= 1;
        const k = particles.spark();
        k.x = p.x + (Math.random() - 0.5) * 7; k.y = p.y + (Math.random() - 0.5) * 7; k.z = p.z + (Math.random() - 0.5) * 7;
        k.vx = -dx * 4 + (Math.random() - 0.5) * 16; k.vy = 4 + Math.random() * 14; k.vz = -dz * 4 + (Math.random() - 0.5) * 16;
        k.r = c.r * 1.2 + 0.1; k.g = c.g * 1.2 + 0.1; k.b = c.b * 1.2 + 0.1; k.grav = 12; k.life = 0.4 + Math.random() * 0.6;
        k.width = 0.2 + Math.random() * 0.35; k.stretch = 0.06; k.floor = groundAt(p.x, p.z);
        particles.emitSpark();
      }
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
