// GPU-driven particles: lit cloud puffs, light sprites and stretched sparks. Written once at spawn.
import * as THREE from 'three';
import { InstancePool, fxMaterial, VERT_HEAD, VERT_TAIL, FRAG_HEAD, FRAG_TAIL, FIRE_RAMP, GLOW_CELL } from './gpu.js';

const SPRITE_VERT = /* glsl */`
${VERT_HEAD}
uniform float uTime;
#ifdef PUFF
uniform vec4 uLampPos[2]; // brightest effect lights: world position, reach
uniform vec3 uLampCol[2];
attribute vec4 iFire;     // heat at birth, share of life until cold, erosion, light from below
varying vec4 vFire;       // heat now, erosion now, light from below, seed
varying vec3 vLampDir;
varying vec3 vLamp;
#endif
attribute vec4 iPos;    // xyz, birth
attribute vec4 iVel;    // xyz, life
attribute vec4 iShape;  // size0, size1, drag, gravity
attribute vec4 iC0;     // rgb, additive at birth
attribute vec4 iC1;     // rgb, additive later
attribute vec4 iC2;     // rgb, peak alpha
attribute vec4 iMisc;   // rotation, spin, atlas cell, floor height
attribute vec4 iExtra;  // fade-in end, fade-out start, colour mid point, floor softness
varying vec2 vUv;
varying vec4 vColor;
varying float vAdd;
varying vec2 vRot;
varying vec2 vFloor;
varying float vWorldY;
varying vec3 vLocal;
void main() {
  float age = uTime - iPos.w;
  float life = iVel.w;
  if (age < 0.0 || age >= life) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float t = age / life;
  float k = max(iShape.z, 0.05);
  float e = (1.0 - exp(-k * age)) / k;
  vec3 p = iPos.xyz + iVel.xyz * e;
  p.y -= iShape.w * (age - e) / k;
  float size = mix(iShape.x, iShape.y, 1.0 - pow(1.0 - t, 2.6));
  float ang = iMisc.x + iMisc.y * age;
  float c = cos(ang), s = sin(ang);
  vec2 corner = position.xy * size;
  #ifndef PUFF
  if (iMisc.z > 4.5 && iMisc.z < 5.5) corner.y *= cos(iMisc.x * 7.0 + age * 9.0); // paper flips as it falls
  #endif
  corner = vec2(c * corner.x - s * corner.y, s * corner.x + c * corner.y);
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 wp = p + right * corner.x + up * corner.y;
  vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  float mid = iExtra.z;
  vec3 col = t < mid ? mix(iC0.rgb, iC1.rgb, t / mid) : mix(iC1.rgb, iC2.rgb, (t - mid) / (1.0 - mid));
  vAdd = mix(iC0.a, iC1.a, smoothstep(0.0, min(mid * 1.7, 1.0), t));
  float alpha = iC2.a;
  if (iExtra.x > 0.0) alpha *= smoothstep(0.0, iExtra.x, t);
  alpha *= 1.0 - smoothstep(iExtra.y, 1.0, t);
  alpha *= smoothstep(3.0, 16.0, -mvPosition.z);
  vColor = vec4(col, alpha);
  float cell = iMisc.z;
  vLocal = vec3(uv * 2.0 - 1.0, cell);
  #ifdef PUFF
  vUv = (uv + vec2(mod(cell, 2.0), floor(cell * 0.5 + 0.01))) * 0.5;
  vFire = vec4(iFire.x > 0.0 ? iFire.x * (1.0 - t / max(iFire.y, 0.01)) : -2.0, iFire.z * (0.3 + 0.7 * t), iFire.w * (1.0 - smoothstep(0.3, 0.9, t)), iMisc.x);
  vLamp = vec3(0.0);
  vLampDir = vec3(0.0, 0.0, 1e-3);
  for (int i = 0; i < 2; i++) {
    vec3 to = uLampPos[i].xyz - wp;
    float d2 = dot(to, to), r2 = uLampPos[i].w * uLampPos[i].w;
    vec3 l = uLampCol[i] / (1.0 + 6.0 * d2 / max(r2, 1.0));
    vLamp += l;
    vLampDir += (viewMatrix * vec4(to, 0.0)).xyz * ((l.r + l.g + l.b) / sqrt(d2 + 1.0));
  }
  #else
  vUv = ${GLOW_CELL};
  #endif
  vRot = vec2(c, s);
  vFloor = vec2(iMisc.w, max(iExtra.w, 0.05));
  vWorldY = wp.y;
  ${VERT_TAIL}
}`;

const PUFF_FRAG = /* glsl */`
${FRAG_HEAD}
${FIRE_RAMP}
uniform sampler2D uMap;
uniform sampler2D uNoise;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uAmbient;
uniform float uTime;
varying vec2 vUv;
varying vec4 vColor;
varying float vAdd;
varying vec2 vRot;
varying vec2 vFloor;
varying float vWorldY;
varying vec3 vLocal;
varying vec4 vFire;
varying vec3 vLampDir;
varying vec3 vLamp;
void main() {
  vec4 tex = texture2D(uMap, vUv);
  float a = tex.a * vColor.a * smoothstep(vFloor.x - 0.4, vFloor.x + vFloor.y, vWorldY);
  if (a < 0.004) discard;
  #if FXQ > 0
    // turbulence: rolls outward from the middle, eats the edges away, and shades itself toward the sun
    vec2 q = vLocal.xy * 0.24 + vec2(vFire.w * 1.7, vFire.w * 0.9);
    float drift = uTime * 0.045;
    float big = texture2D(uNoise, q - vec2(0.0, drift)).r;
    float fine = texture2D(uNoise, q * 2.6 + (big - 0.5) * 0.12 - vec2(0.0, drift * 1.7)).g;
    float n0 = big * 0.62 + fine * 0.38;
    vec2 toSun = vec2(vRot.x * uSunDir.x + vRot.y * uSunDir.y, vRot.x * uSunDir.y - vRot.y * uSunDir.x);
    float relief = clamp((big - texture2D(uNoise, q - vec2(0.0, drift) + toSun * 0.05).r) * 1.7, -0.4, 0.5);
  #else
    float n0 = tex.b, relief = 0.0;
  #endif
  a *= smoothstep(vFire.y - 0.16, vFire.y + 0.14, n0 * 0.7 + tex.a * 0.45);
  if (a < 0.004) discard;
  vec2 nxy = tex.rg * 2.0 - 1.0;
  nxy = vec2(vRot.x * nxy.x - vRot.y * nxy.y, vRot.y * nxy.x + vRot.x * nxy.y);
  vec3 n = vec3(nxy, sqrt(max(0.05, 1.0 - dot(nxy, nxy))));
  float diff = clamp(dot(n, uSunDir) * 0.65 + 0.3 + relief, 0.0, 1.0);
  vec3 lit = vColor.rgb * (uAmbient * (0.72 + 0.28 * n.y) + uSunColor * diff) * (0.62 + 0.6 * n0);
  // blasts light the smoke and dust around them; fire under a cloud warms its belly
  float lamp = clamp(dot(n, normalize(vLampDir)) * 0.6 + 0.35 + relief, 0.0, 1.0);
  float belly = clamp(0.35 - n.y * 0.75 - relief * 0.5, 0.0, 1.0);
  lit += (vColor.rgb * 0.8 + 0.035) * (vLamp * lamp + vec3(1.9, 0.5, 0.07) * (vFire.z * belly * belly));
  float add = 0.0;
  vec3 col = lit;
  if (vAdd > 0.001) {
    vec3 emit = vColor.rgb * (0.32 + 1.05 * tex.b * tex.b + 0.2 * tex.a);
    col = mix(lit, emit, vAdd);
    add = vAdd * 0.85;
  }
  if (vFire.x > -1.0) {
    // hot gas shows between folds of soot; the rim cools first
    float h = vFire.x + (n0 - 0.5) * 1.15 - relief * 0.35 - dot(vLocal.xy, vLocal.xy) * 0.22;
    vec3 glow = fireRamp(h);
    col = lit * (1.0 - 0.7 * clamp(h * 1.6, 0.0, 1.0)) + glow;
    add = 0.22 * smoothstep(0.35, 0.95, h);
  }
  ${FRAG_TAIL}
}`;

const GLOW_FRAG = /* glsl */`
${FRAG_HEAD}
uniform sampler2D uMap;
uniform sampler2D uNoise;
varying vec2 vUv;
varying vec4 vColor;
varying float vAdd;
varying vec2 vFloor;
varying float vWorldY;
varying vec3 vLocal;
void main() {
  vec4 tex = texture2D(uMap, vUv);
  float soft = vColor.a * smoothstep(vFloor.x - 0.4, vFloor.x + vFloor.y, vWorldY);
  if (vLocal.z > 1.5 && vLocal.z < 2.5) {
    // shock ring drawn analytically: hair thin at any size, bent and broken by noise
    float d = length(vLocal.xy);
    vec2 dir = vLocal.xy / max(d, 1e-3);
    float n = texture2D(uNoise, dir * 0.31 + 0.5).r;
    float x = d - 0.9 - (n - 0.5) * 0.07, w = max(fwidth(d) * 1.2, 0.011 + 0.012 * n);
    float line = exp(-x * x / (w * w));
    float inner = smoothstep(0.55, 0.9, d) * (1.0 - smoothstep(0.88, 0.93, d)) * 0.16 * n;
    tex = vec4(line * 0.7, 0.0, 0.0, clamp(line * (0.45 + 0.8 * n) + inner, 0.0, 1.0));
  }
  float a = tex.a * soft;
  if (a < 0.004) discard;
  float peak = max(vColor.r, max(vColor.g, vColor.b));
  vec3 col = mix(vColor.rgb, vec3(peak * 1.05), tex.r * 0.85);
  float add = vAdd;
  ${FRAG_TAIL}
}`;

const SPARK_VERT = /* glsl */`
${VERT_HEAD}
uniform float uTime;
attribute vec4 iPos;    // xyz, birth
attribute vec4 iVel;    // xyz, life
attribute vec4 iShape;  // width, stretch seconds, drag, gravity
attribute vec4 iColor;  // rgb, alpha
attribute vec4 iExtra;  // floor height, additive, taper (1 = flame tongue), unused
varying vec2 vUv;
varying vec4 vColor;
varying float vAdd;
varying float vTaper;
vec3 at(float a) {
  float k = max(iShape.z, 0.05);
  float e = (1.0 - exp(-k * a)) / k;
  vec3 p = iPos.xyz + iVel.xyz * e;
  p.y -= iShape.w * (a - e) / k;
  float under = iExtra.x - p.y;
  if (under > 0.0) p.y = iExtra.x + under * 0.3; // cheap bounce
  return p;
}
void main() {
  float age = uTime - iPos.w;
  float life = iVel.w;
  if (age < 0.0 || age >= life) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float t = age / life;
  vec4 head = viewMatrix * vec4(at(age + 0.008), 1.0);
  vec4 tail = viewMatrix * vec4(at(max(age - iShape.y, 0.0)), 1.0);
  vec2 d = head.xy - tail.xy;
  float len = length(d);
  vec2 dir = len > 1e-4 ? d / len : vec2(0.0, 1.0);
  vec2 side = vec2(-dir.y, dir.x);
  float w = iShape.x * (1.0 - t * 0.55);
  vec4 mvPosition = mix(tail, head, position.x + 0.5);
  mvPosition.xy += dir * (position.x * w) + side * (position.y * w);
  gl_Position = projectionMatrix * mvPosition;
  vUv = uv;
  float alpha = iColor.a * (1.0 - smoothstep(0.55, 1.0, t)) * smoothstep(1.0, 6.0, -mvPosition.z);
  vColor = vec4(iColor.rgb * (1.0 - t * 0.35), alpha);
  vAdd = iExtra.y;
  vTaper = iExtra.z;
  ${VERT_TAIL}
}`;

const SPARK_FRAG = /* glsl */`
${FRAG_HEAD}
varying vec2 vUv;
varying vec4 vColor;
varying float vAdd;
varying float vTaper;
void main() {
  float x = vUv.x, y = vUv.y * 2.0 - 1.0;
  y /= mix(1.0, max(0.08, 1.0 - x * x * 0.92), vTaper); // flames pinch to a point at the leading end
  float body = max(0.0, 1.0 - y * y);
  body *= mix(body, 1.0, vTaper); // needles, not sausages
  float ends = smoothstep(0.0, 0.3, x) * (1.0 - smoothstep(0.86, 1.0, x));
  float a = body * ends * vColor.a;
  if (a < 0.004) discard;
  float peak = max(vColor.r, max(vColor.g, vColor.b));
  float hot = smoothstep(0.45, 0.85, x) * body * body * body;
  vec3 col = mix(vColor.rgb * (0.45 + 0.55 * x), vec3(peak), hot * 0.5);
  float add = vAdd;
  ${FRAG_TAIL}
}`;

/** Scratch description of the next sprite (puff or glow), reused so spawning never allocates. */
const sprite = {
  x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 1, delay: 0, s0: 1, s1: 2, drag: 1, grav: 0,
  c0: [1, 1, 1], c1: [1, 1, 1], c2: [1, 1, 1], alpha: 1, add0: 0, add1: 0,
  rot: 0, spin: 0, cell: 0, floor: -1e5, soft: 1, fadeIn: 0, fadeOut: 0.5, mid: 0.5,
  heat: 0, cool: 0.5, erode: 0, under: 0, // puffs only: black-body heat, when it is gone, break-up, light from below
  /** Same colour over the whole life. */
  color(r, g, b) {
    this.c0[0] = this.c1[0] = this.c2[0] = r;
    this.c0[1] = this.c1[1] = this.c2[1] = g;
    this.c0[2] = this.c1[2] = this.c2[2] = b;
    return this;
  },
};
const streak = {
  x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 1, delay: 0, width: 0.4, stretch: 0.03, drag: 1, grav: 60,
  r: 1, g: 1, b: 1, alpha: 1, add: 0.55, floor: -1e5, taper: 0,
};

export function createParticles(shared, textures, scale, detail = 2) {
  const quad = new THREE.PlaneGeometry(1, 1);
  const spriteLayout = { iPos: 4, iVel: 4, iShape: 4, iC0: 4, iC1: 4, iC2: 4, iMisc: 4, iExtra: 4 };
  const puffs = new InstancePool({
    base: quad, capacity: Math.round(2600 * scale), layout: { ...spriteLayout, iFire: 4 }, renderOrder: 20,
    material: fxMaterial({
      defines: { PUFF: 1, FXQ: detail },
      uniforms: {
        uTime: shared.time, uMap: { value: textures.cloud }, uNoise: { value: textures.noise },
        uLampPos: shared.lampPos, uLampCol: shared.lampCol,
        uSunDir: shared.sunDir, uSunColor: shared.sunColor, uAmbient: shared.ambient,
      },
      vertexShader: SPRITE_VERT, fragmentShader: PUFF_FRAG,
    }),
  });
  const glows = new InstancePool({
    base: quad, capacity: Math.round(1100 * scale), layout: spriteLayout, renderOrder: 24,
    material: fxMaterial({
      uniforms: { uTime: shared.time, uMap: { value: textures.glow }, uNoise: { value: textures.noise } },
      vertexShader: SPRITE_VERT, fragmentShader: GLOW_FRAG,
    }),
  });
  const sparks = new InstancePool({
    base: quad, capacity: Math.round(3200 * scale),
    layout: { iPos: 4, iVel: 4, iShape: 4, iColor: 4, iExtra: 4 }, renderOrder: 26,
    material: fxMaterial({ uniforms: { uTime: shared.time }, vertexShader: SPARK_VERT, fragmentShader: SPARK_FRAG }),
  });

  function resetSprite() {
    const p = sprite;
    p.x = p.y = p.z = p.vx = p.vy = p.vz = 0;
    p.life = 1; p.delay = 0; p.s0 = 1; p.s1 = 2; p.drag = 1; p.grav = 0;
    p.alpha = 1; p.add0 = 0; p.add1 = 0;
    p.rot = Math.random() * 6.2832; p.spin = (Math.random() - 0.5) * 0.7;
    p.cell = 0; p.floor = -1e5; p.soft = 1; p.fadeIn = 0; p.fadeOut = 0.5; p.mid = 0.5;
    p.heat = 0; p.cool = 0.5; p.erode = 0; p.under = 0;
    p.color(1, 1, 1);
    return p;
  }

  function emit(pool) {
    const p = sprite;
    const birth = shared.time.value + p.delay;
    const o = pool.alloc(birth + p.life);
    const d = pool.data;
    d[o] = p.x; d[o + 1] = p.y; d[o + 2] = p.z; d[o + 3] = birth;
    d[o + 4] = p.vx; d[o + 5] = p.vy; d[o + 6] = p.vz; d[o + 7] = p.life;
    d[o + 8] = p.s0; d[o + 9] = p.s1; d[o + 10] = p.drag; d[o + 11] = p.grav;
    d[o + 12] = p.c0[0]; d[o + 13] = p.c0[1]; d[o + 14] = p.c0[2]; d[o + 15] = p.add0;
    d[o + 16] = p.c1[0]; d[o + 17] = p.c1[1]; d[o + 18] = p.c1[2]; d[o + 19] = p.add1;
    d[o + 20] = p.c2[0]; d[o + 21] = p.c2[1]; d[o + 22] = p.c2[2]; d[o + 23] = p.alpha;
    d[o + 24] = p.rot; d[o + 25] = p.spin; d[o + 26] = p.cell; d[o + 27] = p.floor;
    d[o + 28] = p.fadeIn; d[o + 29] = p.fadeOut; d[o + 30] = p.mid; d[o + 31] = p.soft;
    if (pool === puffs) { d[o + 32] = p.heat; d[o + 33] = p.cool; d[o + 34] = p.erode; d[o + 35] = p.under; }
  }

  // Flash limiter: in a pile-up many bright sprites stack into a white screen under bloom and hide the
  // fighters. Each new light sprite is dimmed by how much light was added in the last fraction of a second;
  // a single effect stays below the budget and is untouched.
  let heat = 0, heatAt = 0;
  function emitGlow() {
    const p = sprite, now = shared.time.value;
    heat = now < heatAt ? 0 : heat * Math.exp((heatAt - now) * 6);
    heatAt = now;
    const energy = p.alpha * (0.25 + 0.75 * p.add0) * Math.min(p.s1, 40) / 20;
    p.alpha /= 1 + Math.max(0, heat - 3) * 0.35;
    heat += energy;
    emit(glows);
  }

  function resetSpark() {
    const p = streak;
    p.x = p.y = p.z = p.vx = p.vy = p.vz = 0;
    p.life = 0.6; p.delay = 0; p.width = 0.4; p.stretch = 0.03; p.drag = 1.2; p.grav = 60;
    p.r = p.g = p.b = 1; p.alpha = 1; p.add = 0.55; p.floor = -1e5; p.taper = 0;
    return p;
  }

  function emitSpark() {
    const p = streak;
    const birth = shared.time.value + p.delay;
    const o = sparks.alloc(birth + p.life);
    const d = sparks.data;
    d[o] = p.x; d[o + 1] = p.y; d[o + 2] = p.z; d[o + 3] = birth;
    d[o + 4] = p.vx; d[o + 5] = p.vy; d[o + 6] = p.vz; d[o + 7] = p.life;
    d[o + 8] = p.width; d[o + 9] = p.stretch; d[o + 10] = p.drag; d[o + 11] = p.grav;
    d[o + 12] = p.r; d[o + 13] = p.g; d[o + 14] = p.b; d[o + 15] = p.alpha;
    d[o + 16] = p.floor; d[o + 17] = p.add; d[o + 18] = p.taper; d[o + 19] = 0;
  }

  return {
    pools: [puffs, glows, sparks],
    sprite: resetSprite,
    puff: () => emit(puffs),
    glow: emitGlow,
    calm: () => { heat = 0; heatAt = 0; },
    spark: resetSpark,
    emitSpark,
  };
}
