// Sky dome (stars, milky way, moon, sunset sun, marched clouds, aurora), height fog, mountain rings and fog banks.
import * as THREE from 'three';
import { rng } from './util.js';

// ---------------------------------------------------------------------------- shared noise

const hash = (x, y, s) => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
/** Value noise that repeats every `per` cells. */
function vnoise(x, y, per, s) {
  const ix = Math.floor(x), iy = Math.floor(y);
  let fx = x - ix, fy = y - iy;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const w = (n) => ((n % per) + per) % per;
  const a = hash(w(ix), w(iy), s), b = hash(w(ix + 1), w(iy), s), c = hash(w(ix), w(iy + 1), s), d = hash(w(ix + 1), w(iy + 1), s);
  return a + (b - a) * fx + (c - a + (a - b - c + d) * fx) * fy;
}

let noiseTex = null;
/** One tiling 256px texture used by every sky and weather shader: r, g = soft fbm, b = ridged, a = fine fbm. */
export function noiseTexture() {
  if (noiseTex) return noiseTex;
  const N = 256, px = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, o = (y * N + x) * 4;
    let r = 0, g = 0, b = 0, a = 0, amp = 0.5;
    for (let k = 0; k < 5; k++) {
      const p = 4 << k;
      r += vnoise(u * p, v * p, p, k) * amp;
      g += vnoise(u * p, v * p, p, k + 9) * amp;
      b += (1 - Math.abs(vnoise(u * p, v * p, p, k + 20) * 2 - 1)) * amp;
      if (k < 3) a += vnoise(u * p * 8, v * p * 8, p * 8, k + 31) * amp;
      amp *= 0.5;
    }
    px[o] = r * 263; px[o + 1] = g * 263; px[o + 2] = Math.min(255, b * 263); px[o + 3] = a * 291;
  }
  noiseTex = new THREE.DataTexture(px, N, N, THREE.RGBAFormat);
  noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping;
  noiseTex.magFilter = THREE.LinearFilter;
  noiseTex.minFilter = THREE.LinearMipmapLinearFilter;
  noiseTex.generateMipmaps = true;
  noiseTex.needsUpdate = true;
  return noiseTex;
}

// ---------------------------------------------------------------------------- height fog

// Shared by every material by reference (a typed array is not cloned with the uniforms). All zero = plain three.js fog.
// [0] sun direction, sun amount  [1] sun-side fog colour, ground density  [2] height falloff, start distance, most fog, -
const fogLook = new Float32Array(12);
let fogReady = false;

/** Patches three's fog chunks once: distance fog plus a low layer that thins with height and glows toward the sun. */
export function installHeightFog() {
  if (fogReady) return;
  fogReady = true;
  THREE.UniformsLib.fog.fogLook = { value: fogLook };
  for (const k in THREE.ShaderLib) {
    const u = THREE.ShaderLib[k].uniforms;
    if (u?.fogColor) u.fogLook = { value: fogLook };
  }
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex = '#ifdef USE_FOG\n  varying float vFogDepth;\n  varying vec3 vFogRay;\n#endif\n';
  // camera-to-point vector in world space (the view rotation is orthonormal, so row-multiply inverts it)
  C.fog_vertex = '#ifdef USE_FOG\n  vFogDepth = -mvPosition.z;\n  vFogRay = mvPosition.xyz * mat3(viewMatrix);\n#endif\n';
  C.fog_pars_fragment += /* glsl */`
#ifdef USE_FOG
  varying vec3 vFogRay;
  uniform vec4 fogLook[3];
  vec4 cityFog(float base) {
    float D = max(length(vFogRay), 0.001);
    float k = fogLook[2].x, x = clamp(k * vFogRay.y, -20.0, 20.0);
    float thin = abs(x) < 0.001 ? 1.0 : (1.0 - exp(-x)) / x;
    float od = fogLook[1].w * exp(-k * max(cameraPosition.y, 0.0)) * thin * max(0.0, D - fogLook[2].y);
    float f = min(1.0 - (1.0 - base) * exp(-od), max(fogLook[2].z, base));
    float s = max(dot(vFogRay / D, fogLook[0].xyz), 0.0);
    return vec4(mix(fogColor, fogLook[1].rgb, fogLook[0].w * s * s * (0.35 + 0.65 * s * s)), f);
  }
#endif
`;
  C.fog_fragment = /* glsl */`
#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
  #else
    float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
  #endif
  vec4 fogMix = cityFog(fogFactor);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogMix.rgb, fogMix.a);
#endif
`;
}

/** Set the fog layer for a city, or null to switch it off. */
export function setHeightFog(o) {
  fogLook.fill(0);
  if (!o) return;
  const d = o.dir.clone().normalize(), c = new THREE.Color(o.color);
  fogLook.set([d.x, d.y, d.z, o.amount, c.r, c.g, c.b, o.density, o.falloff, o.start, o.max, 0]);
}

// ---------------------------------------------------------------------------- sky dome

/** Bilinear read of channel `ch` of a tiling n x n picture (n a power of two) at texel (x, y). */
function readTile(a, n, stride, x, y, ch = 0) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, w = n - 1;
  const x0 = (ix & w) * stride + ch, x1 = ((ix + 1) & w) * stride + ch, y0 = (iy & w) * n * stride, y1 = ((iy + 1) & w) * n * stride;
  const p = a[y0 + x0] + (a[y0 + x1] - a[y0 + x0]) * fx, q = a[y1 + x0] + (a[y1 + x1] - a[y1 + x0]) * fx;
  return p + (q - p) * fy;
}
const smoothstep = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

let riverTex = null;
/** Low quality: the milky way seen from below, painted once (square root of the light). a = how deep inside the band. */
function milkyWay() {
  if (riverTex) return riverTex;
  const N = 512, src = noiseTexture().image.data, px = new Uint8Array(N * N * 4);
  const mn = new THREE.Vector3(0.62, 0.42, 0.55).normalize(), m1 = new THREE.Vector3().crossVectors(mn, new THREE.Vector3(0, 1, 0)).normalize(), m2 = new THREE.Vector3().crossVectors(mn, m1);
  const d = new THREE.Vector3(), noise = (u, v, ch) => readTile(src, 256, 4, u * 256 - 0.5, v * 256 - 0.5, ch) / 255;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const sx = ((x + 0.5) / N) * 2 - 1, sy = ((y + 0.5) / N) * 2 - 1, r2 = sx * sx + sy * sy, o = (y * N + x) * 4;
    if (r2 > 1) continue;
    d.set(2 * sx, 1 - r2, 2 * sy).divideScalar(1 + r2);
    const u = Math.atan2(d.dot(m2), d.dot(m1)) / 6.2831853, v = d.dot(mn);
    const wob = v + (noise(u * 3, v * 0.9, 0) - 0.5) * 0.16, w2 = wob * wob, band = Math.exp(-w2 * 26);
    const fine = noise(u * 11, v * 3.1, 0), lane = smoothstep(0.42, 0.72, noise(u * 3, v * 0.9, 2) * 0.6 + noise(u * 11, v * 3.1, 2) * 0.4) * Math.exp(-w2 * 160);
    const k = (0.25 + 1.2 * fine * noise(u * 3, v * 0.9, 1)) * band * (1 - 0.8 * lane) * smoothstep(0.04, 0.34, d.y) * 0.85, core = Math.exp(-w2 * 90);
    px[o] = Math.sqrt((0.10 + 0.24 * core) * k) * 255; px[o + 1] = Math.sqrt((0.12 + 0.12 * core) * k) * 255; px[o + 2] = Math.sqrt((0.30 + 0.02 * core) * k) * 255; px[o + 3] = band * 255;
  }
  riverTex = new THREE.DataTexture(px, N, N, THREE.RGBAFormat);
  riverTex.magFilter = riverTex.minFilter = THREE.LinearFilter;
  riverTex.needsUpdate = true;
  return riverTex;
}

const COLUMNS = 2048, CURTAINS = 2;
let curtainTex = null;
/**
 * Low quality: where the northern lights hang at time `now`, per compass direction, by the same formulas as
 * auroraCurtains(). r = height of the hem, g = brightness of the ray, b = how much curtain there is.
 */
function curtains(now) {
  if (!curtainTex) {
    curtainTex = new THREE.DataTexture(new Uint16Array(COLUMNS * CURTAINS * 4), COLUMNS, CURTAINS, THREE.RGBAFormat, THREE.HalfFloatType);
    curtainTex.wrapS = THREE.RepeatWrapping;
    curtainTex.magFilter = curtainTex.minFilter = THREE.LinearFilter;
  }
  const src = noiseTexture().image.data, out = curtainTex.image.data, half = THREE.DataUtils.toHalfFloat;
  const noise = (u, v, ch) => readTile(src, 256, 4, u * 256 - 0.5, v * 256 - 0.5, ch) / 255;
  for (let k = 0, o = 0; k < CURTAINS; k++) {
    const t = now * (1 + 0.3 * k);
    for (let i = 0; i < COLUMNS; i++, o += 4) {
      const az = (i + 0.5) / COLUMNS, w = az * 6.2831853;
      const x = az + 0.022 * Math.sin(w * 9 + t * 0.16 + k * 2) + 0.012 * Math.sin(w * 21 - t * 0.23 + k);
      const ray = noise(x * 11 - t * 0.0021, k * 0.37 + t * 0.0009, 3);
      out[o] = half(0.17 + 0.105 * k + (noise(x * 2 + t * 0.0012, k * 0.31 + 0.1, 0) - 0.5) * 0.5 + 0.03 * Math.sin(w * 5 + t * 0.12 + k * 1.7));
      out[o + 1] = half(0.12 + 3.4 * ray * ray * noise(x * 5 + t * 0.003, k * 0.23 + 0.5, 1));
      out[o + 2] = half(smoothstep(0.42, 0.62, noise(x * 2 - t * 0.0008, k * 0.41 + 0.7, 1)));
    }
  }
  curtainTex.needsUpdate = true;
  return curtainTex;
}

const cloudTiles = new Map();
/**
 * Low quality: the cloud layer worked out once into a tiling texture, so the sky reads it with one tap per pixel
 * instead of marching. r = light, g = underside colour, b = dark colour, all already weighted by how much cloud there is.
 */
function cloudTile(cover, L) {
  const id = `${cover}:${L.x.toFixed(3)}:${L.z.toFixed(3)}`;
  if (cloudTiles.has(id)) return cloudTiles.get(id);
  const N = 512, STEPS = 8, M = 256, src = noiseTexture().image.data, c = new Float32Array(N * N), px = new Uint8Array(N * N * 4);
  // the fine noise repeats four times across the tile, so soften it first
  const F = M / 4, fine = new Float32Array(F * F);
  for (let i = 0; i < M * M; i++) fine[(((i / M) | 0) >> 2) * F + ((i % M) >> 2)] += src[i * 4 + 1] / 4080;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    c[y * N + x] = readTile(src, M, 4, (x * M) / N, (y * M) / N) / 255 * 0.66 + readTile(fine, F, 1, (x * F * 4) / N, (y * F * 4) / N) * 0.34;
  }
  const sx = Math.round(L.x * 0.034 * N), sz = Math.round(L.z * 0.034 * N), wrap = N - 1;
  const layers = Array.from({ length: STEPS }, (_, i) => {
    const f = (i + 0.5) / STEPS;
    return { thr: 1 - cover + 0.17 * f * f + 0.1 * (1 - smoothstep(0, 0.25, f)), dark: smoothstep(0, 0.7, f) };
  });
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const o = y * N + x, here = c[o], toLight = c[((y + sz) & wrap) * N + ((x + sx) & wrap)];
    let T = 1, lit = 0, under = 0, dark = 0;
    for (const l of layers) {
      const den = here - l.thr;
      if (den <= 0) continue;
      const a = 1 - Math.exp((-den * 90) / STEPS), k = T * a;
      lit += k * Math.exp(-Math.max(0, toLight - l.thr + 0.03) * 11);
      under += k * (1 - l.dark);
      dark += k * l.dark;
      T *= 1 - a;
    }
    px[o * 4] = lit * 255; px[o * 4 + 1] = under * 255; px[o * 4 + 2] = dark * 255; px[o * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(px, N, N, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  cloudTiles.set(id, tex);
  return tex;
}

export function skyMesh(U, { night, moonDir = new THREE.Vector3(0.3, 0.4, -0.8), moonSize = 0.05, mid = 0x3a2458, low = 0x120c2a, clouds = {}, aurora = 0, glowA = 0x000000, glowB = 0x000000, quality = 'high' } = {}) {
  const q = quality === 'high' ? 2 : quality === 'low' ? 0 : 1;
  const defines = q ? { CLOUD_STEPS: [0, 9, 14][q], AURORA_LAYERS: 3 } : { LOW_SKY: 1, AURORA_LAYERS: CURTAINS };
  if (night) defines.NIGHT = 1;
  if (aurora) defines.AURORA = 1;
  const col = (v) => ({ value: new THREE.Color(v) });
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    defines,
    uniforms: {
      uTime: U.uTime, uSkyTop: U.uSkyTop, uSkyHor: U.uSkyHor, uSunDir: U.uSunDir,
      uNoise: { value: noiseTexture() },
      uMoonDir: { value: moonDir.clone().normalize() }, uMoonSize: { value: moonSize },
      uMid: col(mid), uLow: col(low), uGlowA: col(glowA), uGlowB: col(glowB), uAurora: { value: aurora },
      uCover: { value: clouds.cover ?? 0.45 }, uLit: col(clouds.lit ?? 0xffffff), uDark: col(clouds.dark ?? 0x202040), uUnder: col(clouds.under ?? 0x402040),
      ...(q ? {} : { uClouds: { value: cloudTile(clouds.cover ?? 0.45, night ? moonDir.clone().normalize() : U.uSunDir.value) } }),
      ...(q || !night ? {} : { uRiver: { value: milkyWay() } }),
      ...(q || !aurora ? {} : { uCurtains: { value: curtains(U.uTime.value) } }),
    },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = position;
        vec4 p = projectionMatrix * viewMatrix * vec4(position * 50.0 + cameraPosition, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime, uMoonSize, uCover, uAurora;
      uniform vec3 uSkyTop, uSkyHor, uSunDir, uMoonDir, uMid, uLow, uGlowA, uGlowB, uLit, uDark, uUnder;
      uniform sampler2D uNoise;
      varying vec3 vDir;
      float h3(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }
      vec4 nz(vec2 p, float lod) { return textureLod(uNoise, p, lod); }

      #ifdef LOW_SKY
      // the same clouds from cloudTile(): one tap, still drifting
      uniform sampler2D uClouds, uRiver;
      vec4 cloudMarch(vec3 d, vec3 L, float dither) {
        vec3 k = texture2D(uClouds, d.xz / (d.y + 0.07) * 0.195 + vec2(uTime * 0.0011, uTime * 0.0004)).rgb;
        float ph = max(dot(d, L), 0.0), p5 = ph * ph; p5 *= p5 * ph;
        float p20 = p5 * p5; p20 *= p20;
        return vec4(uLit * k.r * (0.75 + 1.1 * p5 + 0.9 * p20 * p20) + uUnder * k.g + uDark * k.b, k.g + k.b);
      }
      #else
      // a slab of cloud stepped front to back, each step lit by how much cloud lies toward the light
      vec4 cloudMarch(vec3 d, vec3 L, float dither) {
        float hh = d.y + 0.07;
        vec2 dir = d.xz / hh;
        vec2 wind = vec2(uTime * 0.0011, uTime * 0.0004);
        // blur each tap to the length of one step, so steps never show as stripes
        float lod = clamp(log2(max(length(dir), 0.05) * 18.0 / float(CLOUD_STEPS)) - 0.2, 0.0, 4.5), lodF = min(lod + 1.9, 5.5);
        vec3 sum = vec3(0.0);
        float T = 1.0, ph = max(dot(d, L), 0.0);
        float silver = 0.75 + 1.1 * pow(ph, 5.0) + 0.9 * pow(ph, 40.0);
        const float N = float(CLOUD_STEPS);
        for (int i = 0; i < CLOUD_STEPS; i++) {
          float f = (float(i) + dither) / N;
          vec2 p = dir * (1.0 + f * 0.42) * 0.17 + wind;
          float shape = nz(p, lod).r;
          float fine = nz(p * 4.3 + wind * 3.0, lodF).g;
          float c = shape * 0.66 + fine * 0.34;
          float thr = 1.0 - uCover + 0.17 * f * f + 0.10 * (1.0 - smoothstep(0.0, 0.25, f));
          float den = max(0.0, c - thr);
          if (den > 0.0) {
            vec2 pl = p + L.xz * 0.034;
            float cl = nz(pl, lod + 0.5).r * 0.66 + nz(pl * 4.3 + wind * 3.0, lodF + 0.5).g * 0.34;
            float shade = exp(-max(0.0, cl - thr + 0.03) * 11.0);
            float a = 1.0 - exp(-den * 90.0 / N);
            vec3 lit = uLit * shade * silver + mix(uUnder, uDark, smoothstep(0.0, 0.7, f));
            sum += T * a * lit;
            T *= 1.0 - a;
            if (T < 0.03) break;
          }
        }
        return vec4(sum, 1.0 - T);
      }
      #endif

      #ifdef AURORA
      #ifdef LOW_SKY
        uniform sampler2D uCurtains;
      #endif
      // hanging curtains: each has a sharp wandering hem, tall rays that shimmer sideways, green low and violet high
      vec3 auroraCurtains(vec3 d) {
        float az = atan(d.x, -d.z) / 6.2831853, h = d.y;
        vec3 sum = vec3(0.0);
        for (int i = 0; i < AURORA_LAYERS; i++) {
          float k = float(i), t = uTime * (1.0 + 0.3 * k);
        #ifdef LOW_SKY
          vec3 c = texture2D(uCurtains, vec2(az, (k + 0.5) / float(AURORA_LAYERS))).rgb;
          float up = h - c.r, ray = c.g, patchy = c.b;
          if (patchy <= 0.0) continue;                             // a gap between the curtains
        #else
          float w = az * 6.2831853;
          float fold = 0.022 * sin(w * 9.0 + t * 0.16 + k * 2.0) + 0.012 * sin(w * 21.0 - t * 0.23 + k);
          float x = az + fold;                                     // overlap the cloth on itself
          float slow = textureLod(uNoise, vec2(x * 2.0 + t * 0.0012, k * 0.31 + 0.1), 0.0).r;
          float hem = 0.17 + 0.105 * k + (slow - 0.5) * 0.5 + 0.03 * sin(w * 5.0 + t * 0.12 + k * 1.7);
          float up = h - hem;
          float ray = textureLod(uNoise, vec2(x * 11.0 - t * 0.0021, k * 0.37 + t * 0.0009), 0.0).a;
          ray = 0.12 + 3.4 * ray * ray * textureLod(uNoise, vec2(x * 5.0 + t * 0.003, k * 0.23 + 0.5), 0.0).g;
          float patchy = smoothstep(0.42, 0.62, textureLod(uNoise, vec2(x * 2.0 - t * 0.0008, k * 0.41 + 0.7), 0.0).g);
        #endif
          float tall = 0.07 + 0.17 * ray;
          float v = max(up, 0.0) / tall;
          float body = smoothstep(-0.006, 0.014, up) * exp(-v * 1.7);
          vec3 tint = mix(vec3(0.03, 1.0, 0.34), vec3(0.03, 0.5, 0.9), smoothstep(0.25, 1.1, v));
          tint = mix(tint, vec3(0.62, 0.08, 1.0), smoothstep(0.7, 1.9, v));
          tint += vec3(0.9, 0.15, 0.45) * exp(-abs(up) * 90.0) * 0.35;   // pink fringe on the hem
          sum += tint * body * ray * patchy * (1.0 - 0.18 * k);
          sum += vec3(0.004, 0.05, 0.04) * exp(-abs(up) * 7.0) * patchy;  // glow in the air around it
        }
        return sum * 0.8 * smoothstep(0.02, 0.12, h) * smoothstep(1.0, 0.7, h);
      }
      #endif

      void main() {
        vec3 d = normalize(vDir);
        float h = d.y, up = max(h, 0.0);
        float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        vec3 col = mix(uSkyHor, uMid, smoothstep(0.0, 0.2, h));
        col = mix(col, uSkyTop, smoothstep(0.1, 0.62, h));
        if (h < 0.0) col = mix(uSkyHor, uLow, smoothstep(0.0, -0.2, h));
      #ifdef NIGHT
        vec3 L = uMoonDir;
        if (h > 0.01) {
          float high = smoothstep(0.04, 0.34, h);
        #ifdef LOW_SKY
          vec4 river = texture2D(uRiver, d.xz / (1.0 + h) * 0.5 + 0.5);
          float band = river.a;
          col += river.rgb * river.rgb;
        #else
          // milky way: a dusty river of light with dark lanes
          vec3 mn = normalize(vec3(0.62, 0.42, 0.55)), m1 = normalize(cross(mn, vec3(0.0, 1.0, 0.0))), m2 = cross(mn, m1);
          vec2 mv = vec2(atan(dot(d, m2), dot(d, m1)) / 6.2831853, dot(d, mn));
          vec4 mw = nz(vec2(mv.x * 3.0, mv.y * 0.9), 0.0), mf = nz(vec2(mv.x * 11.0, mv.y * 3.1), 0.0);
          float wob = mv.y + (mw.r - 0.5) * 0.16;
          float band = exp(-wob * wob * 26.0);
          float lane = smoothstep(0.42, 0.72, mw.b * 0.6 + mf.b * 0.4) * exp(-wob * wob * 160.0);
          vec3 river = mix(vec3(0.10, 0.12, 0.30), vec3(0.34, 0.24, 0.32), exp(-wob * wob * 90.0)) * (0.25 + 1.2 * mf.r * mw.g);
          col += river * band * (1.0 - 0.8 * lane) * high * 0.85;
        #endif
          for (int i = 0; i < 2; i++) {
            float sc = i == 0 ? 105.0 : 230.0;
            vec3 p = d * sc;
            vec3 ip = floor(p), fp = fract(p) - 0.5;
            float r = h3(ip);
            if (r > (i == 0 ? 0.975 : 0.955 - band * 0.05)) {
              vec3 off = vec3(h3(ip + 1.3), h3(ip + 2.7), h3(ip + 4.1)) - 0.5;
              float dist = length(fp - off * 0.6);
              float tw = 0.65 + 0.35 * sin(uTime * (1.0 + h3(ip + 9.0) * 4.0) + r * 90.0);
              float big = h3(ip + 7.7); big *= big * big;
              float star = smoothstep(i == 0 ? 0.13 + 0.12 * big : 0.17, 0.0, dist) * tw * high;
              col += mix(vec3(0.7, 0.82, 1.0), vec3(1.0, 0.82, 0.62), h3(ip + 5.0)) * star * (i == 0 ? 0.7 + 2.4 * big : 0.55);
            }
          }
        }
        #ifdef AURORA
          vec3 au = h > 0.0 ? auroraCurtains(d) * uAurora : vec3(0.0);
          col += au + vec3(0.003, 0.02, 0.025) * uAurora * smoothstep(0.0, 0.25, h) * exp(-up * 2.5);
        #endif
        // moon: dark seas, bright rayed craters, a soft shadowed limb
        float md = dot(d, uMoonDir);
        if (md > 0.0) {
          vec3 t1 = normalize(cross(uMoonDir, vec3(0, 1, 0)));
          vec3 t2 = cross(t1, uMoonDir);
          vec2 uv = vec2(dot(d, t1), dot(d, t2)) / uMoonSize;
          float r2 = dot(uv, uv);
          if (r2 < 1.06) {
            vec3 sp = vec3(uv, sqrt(max(0.0, 1.0 - r2)));
            vec2 mp = uv * (1.0 + 0.25 * r2) * 0.12;
            float sea = smoothstep(0.42, 0.62, nz(mp + 0.31, 0.0).r);
            float rough = nz(mp * 3.7 + 0.13, 0.0).b, relief = nz(mp * 3.7 + 0.13 + vec2(-0.006, 0.006), 0.0).b - rough;
            float shade = clamp(dot(sp, normalize(vec3(-0.45, 0.4, 0.85))) * 1.15 + 0.05 + relief * 2.6, 0.0, 1.0);
            vec3 moon = mix(vec3(0.86, 0.84, 0.78), vec3(0.3, 0.34, 0.46), sea * 0.85) * (0.72 + 0.4 * rough) * shade;
            col = mix(col, moon + 0.03, smoothstep(1.05, 0.96, r2));
          }
          col += vec3(0.42, 0.5, 0.85) * (pow(md, 420.0) * 0.14 + pow(md, 40.0) * 0.1);
        }
        // glow of the town hanging low in the sky
        col += uGlowA * exp(-up * 10.0) + uGlowB * exp(-up * 5.0) * (0.55 + 0.45 * sin(d.x * 3.0 + 0.6));
      #else
        vec3 L = uSunDir;
        float sd = max(dot(d, uSunDir), 0.0);
        // warm on the sun side, cool mauve opposite
        float side = dot(normalize(d.xz + 1e-4), normalize(uSunDir.xz + 1e-4)) * 0.5 + 0.5;
        col = mix(col, col * vec3(0.55, 0.6, 0.98), (1.0 - side) * exp(-up * 2.0) * 0.75);
        col += vec3(1.0, 0.40, 0.10) * pow(sd, 5.0) * exp(-up * 3.2) * 0.42;
        col += vec3(1.0, 0.62, 0.26) * pow(sd, 60.0) * 0.4;
        col = mix(col, vec3(3.1, 1.95, 0.9), smoothstep(0.99885, 0.99925, sd));
      #endif
        if (h > 0.012) {
          vec4 c = cloudMarch(d, L, mix(0.5, dither, 0.3));
          float fade = smoothstep(0.012, 0.13, h);
          // far clouds take on the colour of the horizon
          vec3 cc = mix(col * c.a, c.rgb, 0.35 + 0.65 * smoothstep(0.02, 0.3, h));
          col = mix(col, col * (1.0 - c.a) + cc, fade);
        }
        gl_FragColor = vec4(max(col + (dither - 0.5) * 0.004, 0.0), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 100; // sits on the far plane, so drawing it after the solid city skips every hidden pixel
  mesh.name = 'world-sky';
  if (aurora && !q) {
    // they move slowly: ten times a second is plenty
    let drawn = U.uTime.value;
    mesh.onBeforeRender = () => {
      if (Math.abs(U.uTime.value - drawn) < 0.1) return;
      drawn = U.uTime.value;
      curtains(drawn);
    };
  }
  return mesh;
}

// ---------------------------------------------------------------------------- mountains

/**
 * A ring of ridgeline around the city. heightAt(angle) gives peak height. Lit per pixel by one light, with
 * snow above the snow line on gentle slopes and haze pooling at the foot; needs no scene lights or fog.
 */
export function mountainRing({ radius, depth = 130, segments = 420, rows = 16, heightAt, rock, rockHi, snow, snowLine = 1e9, haze, hazeAmount = 0.6, base = -8, seed = 4, light = new THREE.Vector3(0.6, 0.55, 0.35), lightColor = 0xffffff, ambient = 0.35, hazeHeight = 60 }) {
  const ridged = (x, z) => {
    let s = 0, a = 0.55, prev = 1;
    for (let k = 0, f = 0.0048; k < 5; k++, f *= 2.1, a *= 0.46) {
      const n = 1 - Math.abs(vnoise(x * f + 900, z * f + 900, 8192, seed + k) * 2 - 1);
      s += n * n * a * prev;
      prev = 0.35 + 0.65 * n;
    }
    return s;
  };
  const pos = [], uvs = [], idx = [], R = rows + 1;
  for (let i = 0; i <= segments; i++) {
    const t = (i % segments) / segments, ang = t * Math.PI * 2, H = heightAt(ang);
    for (let j = 0; j <= rows; j++) {
      const v = j / rows, rad = radius + depth * v;
      const x = Math.sin(ang) * rad, z = Math.cos(ang) * rad;
      const rise = Math.pow(Math.min(1, v / 0.8), 1.35) * (v > 0.8 ? 1 - (v - 0.8) * 1.2 : 1);
      pos.push(x, base + Math.max(2, H * 1.35) * rise * (0.5 + 0.62 * ridged(x, z)), z);
      uvs.push(i / segments, v);
    }
  }
  for (let i = 0; i < segments; i++) for (let j = 0; j < rows; j++) { const a = i * R + j, b = a + R; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const n = geo.attributes.normal;
  for (let i = 0; i < n.count; i++) if (n.getY(i) < 0) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  for (let j = 0; j < R; j++) { const e = segments * R + j; n.setXYZ(e, n.getX(j), n.getY(j), n.getZ(j)); }
  const col = (v) => ({ value: new THREE.Color(v) });
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, fog: false,
    uniforms: {
      uNoise: { value: noiseTexture() }, uRock: col(rock), uRockHi: col(rockHi ?? rock), uSnow: col(snow ?? rock), uHaze: col(haze), uLightCol: col(lightColor),
      uLight: { value: light.clone().normalize() },
      uP: { value: new THREE.Vector4(snowLine, hazeAmount, ambient, hazeHeight) },
    },
    vertexShader: /* glsl */`
      varying vec3 vP; varying vec3 vN; varying vec2 vUv;
      void main() { vP = position; vN = normal; vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uNoise; uniform vec3 uRock, uRockHi, uSnow, uHaze, uLightCol, uLight; uniform vec4 uP;
      varying vec3 vP; varying vec3 vN; varying vec2 vUv;
      void main() {
        vec2 q = vec2(vUv.x * 22.0, vP.y * 0.0052 + vUv.y * 0.9);
        vec4 a = texture2D(uNoise, q), b = texture2D(uNoise, q * 4.0 + 0.37);
        float ax = texture2D(uNoise, q + vec2(0.012, 0.0)).b - a.b, bx = texture2D(uNoise, q * 4.0 + vec2(0.39, 0.37)).b - b.b;
        // gullies: push the normal sideways along the ridge
        vec3 side = normalize(vec3(vP.z, 0.0, -vP.x) + 1e-4);
        vec3 n = normalize(normalize(vN + 1e-5) - side * (ax * 3.2 + bx * 1.3) + vec3(0.0, (b.r - 0.5) * 0.5, 0.0));
        vec3 c = mix(uRock, uRockHi, clamp(a.r * 1.5 - 0.3, 0.0, 1.0));
        float s = smoothstep(-14.0, 26.0, vP.y - uP.x + (a.g - 0.5) * 90.0 + (b.g - 0.5) * 16.0) * smoothstep(0.28, 0.6, n.y + (b.b - 0.5) * 0.35);
        c = mix(c, uSnow, s);
        float l = max(dot(n, uLight), 0.0);
        c *= uP.z * (0.7 + 0.5 * n.y) + uLightCol * l * 1.35;
        float haze = uP.y * exp(-max(vP.y, 0.0) / uP.w);
        c = mix(c, uHaze, clamp(haze + 0.16 * uP.y, 0.0, 1.0));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'world-mountains';
  return mesh;
}

/** A soft lumpy cloud puff made of many small blobs. */
function puffTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const g = c.getContext('2d'), r = rng(5);
  for (let i = 0; i < 90; i++) {
    const a = r() * 6.283, k = Math.sqrt(r()), x = 128 + Math.cos(a) * k * 84, y = 70 + Math.sin(a) * k * 30, s = (14 + r() * 26) * (1.15 - k * 0.6);
    const f = g.createRadialGradient(x, y, 0, x, y, s);
    f.addColorStop(0, 'rgba(255,255,255,0.2)'); f.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = f; g.fillRect(x - s, y - s, s * 2, s * 2);
  }
  return new THREE.CanvasTexture(c);
}

/** Big soft billows that drift and wrap. */
export class FogBanks {
  constructor(group, list, { color = 0xffc9b0, opacity = 0.42 } = {}) {
    this.tex = puffTexture();
    this.items = [];
    const r = rng(77);
    for (const b of list) {
      const m = new THREE.SpriteMaterial({ map: this.tex, color, transparent: true, opacity: opacity * (b.o ?? 1), depthWrite: false, fog: false });
      const s = new THREE.Sprite(m);
      s.position.set(b.x, b.y, b.z);
      s.scale.set(b.w, b.h, 1);
      group.add(s);
      this.items.push({ s, speed: (b.speed ?? 2) * (0.6 + r() * 0.8), x0: b.x, range: b.range ?? 260, phase: r() * 10, base: m.opacity });
    }
  }

  update(t) {
    for (const it of this.items) {
      const R = it.range;
      const off = ((t * it.speed + it.phase * 40) % (R * 2)) - R;
      it.s.position.x = it.x0 + off;
      const edge = 1 - Math.pow(Math.abs(off) / R, 4);
      it.s.material.opacity = it.base * edge * (0.85 + 0.15 * Math.sin(t * 0.3 + it.phase));
    }
  }

  dispose() {
    this.tex.dispose();
    for (const it of this.items) {
      it.s.material.dispose();
      it.s.removeFromParent();
    }
  }
}
