// Instanced ground decals (shock rings, ripples, scorch, cracks), rising blast walls and sonic wave arcs.
import * as THREE from 'three';
import { InstancePool, fxMaterial, VERT_HEAD, VERT_TAIL, FRAG_HEAD, FRAG_TAIL, FIRE_RAMP } from './gpu.js';

export const DECAL = { energy: 0, dust: 1, ripple: 2, glow: 3, scorch: 4, crack: 5, sector: 6, paw: 7 };

const DECAL_VERT = /* glsl */`
${VERT_HEAD}
uniform float uTime;
attribute vec4 iPos;    // centre, birth
attribute vec4 iRad;    // r0, r1, life, type
attribute vec4 iColor;  // rgb, alpha
attribute vec4 iExtra;  // seed, additive, fade-in seconds, heat (glowing cracks and embers)
varying vec2 vUv;
varying vec4 vColor;
varying vec4 vInfo;
varying float vRadius;
varying float vHeat;
void main() {
  float age = uTime - iPos.w;
  float life = iRad.z;
  if (age < 0.0 || age >= life) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float t = age / life;
  float r = mix(iRad.x, iRad.y, 1.0 - pow(1.0 - t, 3.0));
  vRadius = r;
  vec3 wp = iPos.xyz + vec3(position.x * r, 0.0, position.z * r);
  vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  vUv = position.xz * 0.5 + 0.5;
  float alpha = iColor.a;
  if (iExtra.z > 0.0) alpha *= clamp(age / iExtra.z, 0.0, 1.0);
  vColor = vec4(iColor.rgb, alpha);
  vInfo = vec4(t, iRad.w, iExtra.x, iExtra.y);
  vHeat = iExtra.w;
  ${VERT_TAIL}
}`;

const DECAL_FRAG = /* glsl */`
${FRAG_HEAD}
uniform sampler2D uNoise;
varying vec2 vUv;
varying vec4 vColor;
varying vec4 vInfo;
varying float vRadius;
varying float vHeat;
${FIRE_RAMP}
void main() {
  vec2 q = vUv * 2.0 - 1.0;
  float d = length(q);
  if (d >= 1.0) discard;
  float t = vInfo.x, type = vInfo.y, seed = vInfo.z;
  float add = vInfo.w;
  float ang = atan(q.y, q.x) / 6.2831853 + 0.5;
  float n = texture2D(uNoise, vec2(ang * 3.0 + seed, d * 0.6 - t * 0.35)).r;
  vec3 col = vColor.rgb;
  float a = 0.0;
  if (type < 0.5) {
    // thin front of constant thickness in metres, pushed in and out by noise, with a fainter echo behind it
    float w = max(clamp(0.5 / max(vRadius, 1.0), 0.008, 0.07), fwidth(d) * 1.1);
    float bend = (texture2D(uNoise, q * 0.35 + seed).r - 0.5) * 0.09;
    float x = (d - 0.92 - bend) / w, x2 = (d - 0.92 - bend * 1.6 + w * 6.0) / (w * 0.8);
    float line = exp(-x * x), echo = exp(-x2 * x2);
    float trail = smoothstep(0.45, 0.92, d) * (1.0 - smoothstep(0.92, 0.97, d + abs(bend)));
    a = line * (0.55 + 0.8 * n) + echo * 0.4 * n + trail * n * n * 0.3;
    float peak = max(col.r, max(col.g, col.b));
    col = mix(col, vec3(peak), line * 0.5);
    a *= pow(1.0 - t, 1.2);
  } else if (type < 1.5) {
    float band = smoothstep(0.35, 0.82, d) * (1.0 - smoothstep(0.82, 1.0, d));
    float n2 = texture2D(uNoise, q * 0.6 + seed).r;
    a = band * smoothstep(0.12, 0.95, n * 0.45 + n2 * 0.65) * (1.0 - t) * 1.05;
    col *= 0.85 + n2 * 0.35;
  } else if (type < 2.5) {
    float w = sin((d + (n - 0.5) * 0.06 - t * 0.22) * 44.0) * 0.5 + 0.5;
    float band = smoothstep(0.3, 0.9, d) * (1.0 - smoothstep(0.93, 1.0, d));
    a = band * w * w * w * (1.0 - t) * 1.3;
  } else if (type < 3.5) {
    a = exp(-d * d * 4.0) * (1.0 - smoothstep(0.85, 1.0, d)) * (1.0 - t) * (1.0 - t);
  } else if (type < 4.5) {
    float n2 = texture2D(uNoise, q * 0.45 + seed).r;
    float n3 = texture2D(uNoise, q * 1.1 - seed).r;
    a = smoothstep(1.0, 0.15, d + (n - 0.5) * 0.45 + (n2 - 0.5) * 0.55) * (1.0 - smoothstep(0.6, 1.0, t));
    col *= 0.55 + n3 * 0.8;
    if (vHeat > 0.0) { // embers glow in the char, then cool
      float left = vHeat * (1.0 - smoothstep(0.0, 0.45, t));
      col += fireRamp(left * smoothstep(0.5, 0.95, n3 * 0.65 + n2 * 0.35 + left * 0.3 - d * 0.35)) * 0.9;
    }
  } else if (type > 5.5 && type < 6.5) {
    // a travelling arc pointing along the angle carried in 'seed' (sound waves seen from above)
    float off = abs(mod(atan(q.y, q.x) - seed + 3.14159265, 6.2831853) - 3.14159265);
    float w = clamp(1.7 / max(vRadius, 1.0), 0.02, 0.2); // constant thickness in metres
    float edge = smoothstep(0.98 - w * 2.2, 0.98 - w * 0.4, d) * (1.0 - smoothstep(0.98 - w * 0.2, 1.0, d));
    float x = (d - (0.98 - w * 3.6)) / (w * 0.45);
    float echo = exp(-x * x) * 0.4;
    a = (edge + echo) * (1.0 - smoothstep(0.3, 0.46, off)) * pow(1.0 - t, 0.9);
  } else if (type > 6.5) {
    // a paw print pressed into the street, turned by 'seed'
    float cs = cos(seed), sn = sin(seed);
    vec2 g = vec2(cs * q.x - sn * q.y, sn * q.x + cs * q.y) * 1.15;
    g.x = abs(g.x);
    float pad = length((g - vec2(0.0, -0.3 + g.x * g.x * 0.7)) / vec2(0.52, 0.4)) - 1.0;
    float toe = min(length((g - vec2(0.2, 0.52)) / vec2(0.17, 0.25)), length((g - vec2(0.56, 0.2)) / vec2(0.16, 0.23))) - 1.0;
    float m = min(pad * 0.4, toe * 0.18) + (n - 0.5) * 0.02, aa = max(fwidth(m), 0.02);
    a = (1.0 - smoothstep(-aa, aa, m)) * (0.75 + 0.25 * n) * (1.0 - smoothstep(0.55, 1.0, t));
  } else {
    float jag = texture2D(uNoise, vec2(d * 0.9 + seed, ang * 2.0)).r - 0.5;
    float jag2 = texture2D(uNoise, vec2(d * 2.6 - seed, ang * 5.0)).g - 0.5;
    float spoke = abs(fract(ang * 11.0 + jag * 1.3 + jag2 * 0.45 + seed) - 0.5);
    float wid = 0.017 * (1.0 - d * 0.75) / max(d * 0.57, 0.05);
    float line = 1.0 - smoothstep(wid * 0.55, wid, spoke);
    float reach = 0.35 + texture2D(uNoise, vec2(ang * 4.0 + seed, 0.37)).g * 0.75;
    line *= 1.0 - smoothstep(reach - 0.2, reach, d);
    float rd = d + jag * 0.16 + jag2 * 0.05;
    float ring = (1.0 - smoothstep(0.008, 0.022, abs(rd - 0.36))) * step(0.42, texture2D(uNoise, vec2(ang * 3.0, seed)).r);
    a = max(line, ring) * smoothstep(0.01, 0.1, d) * (1.0 - smoothstep(0.65, 1.0, t));
    float lava = vHeat * (1.0 - smoothstep(0.0, 0.42, t)) * (1.0 - d * 0.9);
    a = max(a, smoothstep(0.34, 0.0, d + jag2 * 0.3) * 0.55 * (1.0 - smoothstep(0.65, 1.0, t)));
    if (lava > 0.0) { // hot rock shows through the cracks at first, with a little spill beside them
      float spill = (1.0 - smoothstep(wid, wid * 4.0, spoke)) * (1.0 - smoothstep(reach - 0.2, reach, d));
      col += fireRamp(lava * (0.55 + 0.6 * n)) * line + vec3(0.9, 0.16, 0.02) * spill * lava * 0.7;
      a = max(a, spill * lava * 0.6);
    }
  }
  a = clamp(a * vColor.a, 0.0, 1.0);
  if (a < 0.004) discard;
  ${FRAG_TAIL}
}`;

const WALL_VERT = /* glsl */`
${VERT_HEAD}
uniform float uTime;
attribute vec4 iPos;    // centre, birth
attribute vec4 iRad;    // r0, r1, life, height
attribute vec4 iColor;  // rgb, alpha
varying vec2 vUv;
varying vec4 vColor;
void main() {
  float age = uTime - iPos.w;
  float life = iRad.z;
  if (age < 0.0 || age >= life) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float t = age / life;
  float r = mix(iRad.x, iRad.y, 1.0 - pow(1.0 - t, 3.0));
  float h = iRad.w * (0.45 + 0.55 * sin(min(t * 2.2, 1.0) * 1.5707963)) * (1.0 - t * 0.5);
  vec3 wp = iPos.xyz + vec3(position.x * r * (1.0 + position.y * 0.12), position.y * h, position.z * r * (1.0 + position.y * 0.12));
  vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  vUv = uv;
  vColor = vec4(iColor.rgb, iColor.a * pow(1.0 - t, 1.4));
  ${VERT_TAIL}
}`;

const WALL_FRAG = /* glsl */`
${FRAG_HEAD}
uniform sampler2D uNoise;
uniform float uTime;
varying vec2 vUv;
varying vec4 vColor;
void main() {
  float n = texture2D(uNoise, vec2(vUv.x * 14.0, vUv.y * 0.3 - uTime * 0.5)).r;
  float up = clamp(1.0 - vUv.y, 0.0, 1.0);
  float a = up * up * up * (0.06 + smoothstep(0.42, 0.9, n) * 1.1) * vColor.a * smoothstep(0.0, 0.06, vUv.y);
  if (a < 0.004) discard;
  vec3 col = vColor.rgb;
  float add = 0.85;
  ${FRAG_TAIL}
}`;

const SONIC_VERT = /* glsl */`
${VERT_HEAD}
uniform float uTime;
attribute vec4 iPos;    // origin, birth
attribute vec4 iDir;    // unit direction, travel length
attribute vec4 iRad;    // r0, r1, life, phase
attribute vec4 iColor;  // rgb, alpha
varying vec2 vUv;
varying vec4 vColor;
varying vec2 vInfo;
void main() {
  float age = uTime - iPos.w;
  float life = iRad.z;
  if (age < 0.0 || age >= life) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float t = age / life;
  float e = 1.0 - pow(1.0 - t, 1.6);
  float r = mix(iRad.x, iRad.y, e);
  vec3 dir = iDir.xyz;
  vec3 side = cross(dir, abs(dir.y) > 0.95 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0));
  side = normalize(side);
  vec3 top = cross(side, dir);
  vec2 q = position.xy;
  float rr = dot(q, q);
  vec3 wp = iPos.xyz + dir * (e * iDir.w - rr * r * 0.62) + (side * q.x + top * q.y) * r;
  vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  vUv = uv;
  vColor = vec4(iColor.rgb, iColor.a * smoothstep(0.0, 0.05, t) * pow(1.0 - t, 1.1));
  vInfo = vec2(iRad.w, t);
  ${VERT_TAIL}
}`;

const SONIC_FRAG = /* glsl */`
${FRAG_HEAD}
varying vec2 vUv;
varying vec4 vColor;
varying vec2 vInfo;
void main() {
  vec2 q = vUv * 2.0 - 1.0;
  float d = length(q);
  if (d >= 1.0) discard;
  float ang = atan(q.y, q.x);
  float aa = fwidth(d);
  float x1 = (d - 0.9) / max(0.034, aa), x2 = (d - 0.76) / max(0.02, aa);
  float main1 = exp(-x1 * x1);
  float band = main1 + exp(-x2 * x2) * 0.35 + smoothstep(0.5, 0.88, d) * (1.0 - smoothstep(0.88, 0.95, d)) * 0.13;
  float arcs = smoothstep(-0.93, -0.6, sin(ang * 3.0 + vInfo.x + vInfo.y * 2.0));
  float a = clamp(band * arcs * vColor.a, 0.0, 1.0);
  if (a < 0.004) discard;
  float peak = max(vColor.r, max(vColor.g, vColor.b));
  vec3 col = mix(vColor.rgb, vec3(peak), main1 * main1 * main1 * 0.35);
  float add = 0.3;
  ${FRAG_TAIL}
}`;

export function createRings(shared, textures, scale) {
  const flat = new THREE.PlaneGeometry(2, 2);
  flat.rotateX(-Math.PI / 2);
  const wallGeo = new THREE.CylinderGeometry(1, 1, 1, 64, 1, true);
  wallGeo.translate(0, 0.5, 0);
  const sonicGeo = new THREE.PlaneGeometry(2, 2, 24, 24);

  const decals = new InstancePool({
    base: flat, capacity: Math.round(160 * scale), layout: { iPos: 4, iRad: 4, iColor: 4, iExtra: 4 }, renderOrder: 4,
    material: fxMaterial({
      uniforms: { uTime: shared.time, uNoise: { value: textures.noise } },
      vertexShader: DECAL_VERT, fragmentShader: DECAL_FRAG,
      side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    }),
  });
  const walls = new InstancePool({
    base: wallGeo, capacity: Math.round(40 * scale), layout: { iPos: 4, iRad: 4, iColor: 4 }, renderOrder: 22,
    material: fxMaterial({
      uniforms: { uTime: shared.time, uNoise: { value: textures.noise } },
      vertexShader: WALL_VERT, fragmentShader: WALL_FRAG, side: THREE.DoubleSide,
    }),
  });
  const sonics = new InstancePool({
    base: sonicGeo, capacity: Math.round(80 * scale), layout: { iPos: 4, iDir: 4, iRad: 4, iColor: 4 }, renderOrder: 27,
    material: fxMaterial({
      uniforms: { uTime: shared.time },
      vertexShader: SONIC_VERT, fragmentShader: SONIC_FRAG, side: THREE.DoubleSide,
    }),
  });

  return {
    pools: [decals, walls, sonics],
    decal(type, x, y, z, r0, r1, life, color, mult, alpha, additive, delay = 0, fadeIn = 0, seed = Math.random(), heat = 0) {
      const birth = shared.time.value + delay;
      const o = decals.alloc(birth + life);
      const d = decals.data;
      d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = birth;
      d[o + 4] = r0; d[o + 5] = r1; d[o + 6] = life; d[o + 7] = type;
      d[o + 8] = color.r * mult; d[o + 9] = color.g * mult; d[o + 10] = color.b * mult; d[o + 11] = alpha;
      d[o + 12] = seed; d[o + 13] = additive; d[o + 14] = fadeIn; d[o + 15] = heat;
    },
    wall(x, y, z, r0, r1, life, height, color, mult, alpha, delay = 0) {
      const birth = shared.time.value + delay;
      const o = walls.alloc(birth + life);
      const d = walls.data;
      d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = birth;
      d[o + 4] = r0; d[o + 5] = r1; d[o + 6] = life; d[o + 7] = height;
      d[o + 8] = color.r * mult; d[o + 9] = color.g * mult; d[o + 10] = color.b * mult; d[o + 11] = alpha;
    },
    sonic(x, y, z, dx, dy, dz, length, r0, r1, life, phase, color, mult, alpha, delay = 0) {
      const birth = shared.time.value + delay;
      const o = sonics.alloc(birth + life);
      const d = sonics.data;
      d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = birth;
      d[o + 4] = dx; d[o + 5] = dy; d[o + 6] = dz; d[o + 7] = length;
      d[o + 8] = r0; d[o + 9] = r1; d[o + 10] = life; d[o + 11] = phase;
      d[o + 12] = color.r * mult; d[o + 13] = color.g * mult; d[o + 14] = color.b * mult; d[o + 15] = alpha;
    },
  };
}
