// GLSL for the picture chain. Every pass is one full-screen triangle.
export const VERT = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// View-space position from the depth buffer; also right for off-centre projections (setViewOffset).
const DEPTH = /* glsl */`
uniform highp sampler2D tDepth;
uniform vec4 uProj;  // P[0], P[5], P[8], P[9]
uniform vec2 uRange; // near, far
float viewZ(float d) { return uRange.x * uRange.y / max(uRange.y - d * (uRange.y - uRange.x), 1e-4); }
vec3 viewPos(vec2 uv, float d) {
  float z = viewZ(d);
  return vec3((uv * 2.0 - 1.0 + uProj.zw) / uProj.xy * z, -z);
}`;

const NOISE = /* glsl */`
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }`;

// Horizon-based ambient occlusion (GTAO, cosine weighted) at half resolution. Out: visibility, view depth.
export const AO = /* glsl */`
varying vec2 vUv;
uniform vec2 uTexel; // of the depth buffer
uniform float uRadius;
${DEPTH}
${NOISE}
#define SLICES 3
#define STEPS 5
const float PI = 3.14159265;
void main() {
  float d0 = textureLod(tDepth, vUv, 0.0).x;
  if (d0 >= 0.99999) { gl_FragColor = vec4(1.0, 6e4, 0.0, 1.0); return; }
  vec3 P = viewPos(vUv, d0);
  float dist = -P.z;
  float pixels = uRadius * uProj.y * 0.5 / (dist * uTexel.y);
  float fade = smoothstep(620.0, 260.0, dist) * smoothstep(1.5, 5.0, pixels);
  if (fade <= 0.0) { gl_FragColor = vec4(1.0, dist, 0.0, 1.0); return; }
  pixels = min(pixels, 0.11 / uTexel.y);
  // normal from the flatter neighbour on each axis, so silhouettes stay clean
  vec2 ex = vec2(uTexel.x, 0.0), ey = vec2(0.0, uTexel.y);
  vec3 l = P - viewPos(vUv - ex, textureLod(tDepth, vUv - ex, 0.0).x), r = viewPos(vUv + ex, textureLod(tDepth, vUv + ex, 0.0).x) - P;
  vec3 b = P - viewPos(vUv - ey, textureLod(tDepth, vUv - ey, 0.0).x), t = viewPos(vUv + ey, textureLod(tDepth, vUv + ey, 0.0).x) - P;
  vec3 N = cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(t.z) ? b : t);
  N /= max(length(N), 1e-6);
  vec3 V = -normalize(P);
  P += N * dist * 0.0012;
  float n1 = ign(gl_FragCoord.xy), n2 = fract(n1 * 7.13 + 0.37 * mod(gl_FragCoord.x + 2.0 * gl_FragCoord.y, 4.0));
  float vis = 0.0;
  for (int s = 0; s < SLICES; s++) {
    float phi = (float(s) + n1) * PI / float(SLICES);
    vec2 om = vec2(cos(phi), sin(phi));
    vec3 ortho = vec3(om, 0.0) - dot(vec3(om, 0.0), V) * V;
    vec3 axis = cross(ortho, V);
    axis /= max(length(axis), 1e-5);
    vec3 pn = N - axis * dot(N, axis);
    float len = max(length(pn), 1e-4);
    float cn = clamp(dot(pn, V) / len, 0.0, 1.0);
    float n = (dot(ortho, pn) < 0.0 ? -1.0 : 1.0) * acos(cn);
    float low0 = cos(n + PI * 0.5), low1 = cos(n - PI * 0.5), h0 = low0, h1 = low1;
    for (int i = 0; i < STEPS; i++) {
      float k = (float(i) + n2) / float(STEPS);
      vec2 off = om * (k * k * pixels + 1.4) * uTexel;
      vec3 a = viewPos(vUv + off, textureLod(tDepth, vUv + off, 0.0).x) - P;
      vec3 c = viewPos(vUv - off, textureLod(tDepth, vUv - off, 0.0).x) - P;
      float la = max(length(a), 1e-4), lc = max(length(c), 1e-4);
      h0 = max(h0, mix(low0, dot(a, V) / la, clamp(1.25 - la * la / (uRadius * uRadius) * 1.25, 0.0, 1.0)));
      h1 = max(h1, mix(low1, dot(c, V) / lc, clamp(1.25 - lc * lc / (uRadius * uRadius) * 1.25, 0.0, 1.0)));
    }
    float a0 = -acos(clamp(h1, -1.0, 1.0)), a1 = acos(clamp(h0, -1.0, 1.0));
    float sn = sin(n);
    vis += len * ((cn + 2.0 * a0 * sn - cos(2.0 * a0 - n)) + (cn + 2.0 * a1 * sn - cos(2.0 * a1 - n))) * 0.25;
  }
  vis = clamp(vis / float(SLICES), 0.03, 1.0);
  gl_FragColor = vec4(mix(1.0, vis, fade), dist, 0.0, 1.0);
}`;

export const AO_BLUR = /* glsl */`
varying vec2 vUv;
uniform sampler2D tAo;
uniform vec2 uDir;
void main() {
  vec2 c = textureLod(tAo, vUv, 0.0).xy;
  float sum = c.x, w = 1.0, k = 14.0 / c.y;
  for (int i = 1; i <= 3; i++) {
    vec2 o = uDir * float(i);
    vec2 a = textureLod(tAo, vUv + o, 0.0).xy, b = textureLod(tAo, vUv - o, 0.0).xy;
    float g = 1.0 - float(i) * 0.2;
    float wa = g * max(0.0, 1.0 - abs(a.y - c.y) * k), wb = g * max(0.0, 1.0 - abs(b.y - c.y) * k);
    sum += a.x * wa + b.x * wb;
    w += wa + wb;
  }
  gl_FragColor = vec4(sum / w, c.y, 0.0, 1.0);
}`;

// 13-tap downsample. The first level also cuts out what is not a light and tames single hot pixels.
export const DOWN = /* glsl */`
varying vec2 vUv;
uniform sampler2D tSrc;
uniform vec2 uTexel;
#ifdef FIRST
uniform float uThreshold;
vec3 tap(vec2 o) {
  vec3 c = clamp(textureLod(tSrc, vUv + o * uTexel, 0.0).rgb, 0.0, 24.0); // clamp also swallows NaN and Inf
  float b = max(dot(c, vec3(0.2126, 0.7152, 0.0722)), max(c.r, max(c.g, c.b)) * 0.88);
  float s = clamp(b - uThreshold + 0.12, 0.0, 0.24);
  float keep = max(s * s / 0.48, b - uThreshold) / max(b, 1e-3);
  return c * min(1.0, keep * 1.6);
}
float karis(vec3 c) { return 1.0 / (1.0 + 0.3 * max(c.r, max(c.g, c.b))); }
#else
vec3 tap(vec2 o) { return textureLod(tSrc, vUv + o * uTexel, 0.0).rgb; }
#define karis(c) 1.0
#endif
void main() {
  vec3 a = tap(vec2(-2, 2)), b = tap(vec2(0, 2)), c = tap(vec2(2, 2));
  vec3 d = tap(vec2(-2, 0)), e = tap(vec2(0, 0)), f = tap(vec2(2, 0));
  vec3 g = tap(vec2(-2, -2)), h = tap(vec2(0, -2)), i = tap(vec2(2, -2));
  vec3 j = tap(vec2(-1, 1)), k = tap(vec2(1, 1)), l = tap(vec2(-1, -1)), m = tap(vec2(1, -1));
  vec3 g0 = (j + k + l + m) * 0.25, g1 = (a + b + d + e) * 0.25, g2 = (b + c + e + f) * 0.25;
  vec3 g3 = (d + e + g + h) * 0.25, g4 = (e + f + h + i) * 0.25;
  float w0 = 0.5 * karis(g0), w1 = 0.125 * karis(g1), w2 = 0.125 * karis(g2), w3 = 0.125 * karis(g3), w4 = 0.125 * karis(g4);
  gl_FragColor = vec4((g0 * w0 + g1 * w1 + g2 * w2 + g3 * w3 + g4 * w4) / (w0 + w1 + w2 + w3 + w4), 1.0);
}`;

// Tent upsample, added on top of the next larger level.
export const UP = /* glsl */`
varying vec2 vUv;
uniform sampler2D tSrc;
uniform vec2 uTexel;
uniform float uWeight;
void main() {
  vec4 o = uTexel.xyxy * vec4(1.0, 1.0, -1.0, 0.0);
  vec3 s = textureLod(tSrc, vUv, 0.0).rgb * 4.0;
  s += (textureLod(tSrc, vUv - o.xw, 0.0).rgb + textureLod(tSrc, vUv + o.xw, 0.0).rgb + textureLod(tSrc, vUv + o.wy, 0.0).rgb + textureLod(tSrc, vUv - o.wy, 0.0).rgb) * 2.0;
  s += textureLod(tSrc, vUv - o.xy, 0.0).rgb + textureLod(tSrc, vUv - o.zy, 0.0).rgb + textureLod(tSrc, vUv + o.zy, 0.0).rgb + textureLod(tSrc, vUv + o.xy, 0.0).rgb;
  gl_FragColor = vec4(s * uWeight / 16.0, 1.0);
}`;

// Anamorphic streak: a long horizontal smear of the very brightest spots.
export const STREAK = /* glsl */`
varying vec2 vUv;
uniform sampler2D tSrc;
uniform float uStep, uCut;
void main() {
  vec3 s = vec3(0.0);
  float w = 0.0;
  for (int i = -8; i <= 8; i++) {
    float k = float(i) / 8.0, g = exp(-3.2 * k * k);
    s += max(textureLod(tSrc, vUv + vec2(float(i) * uStep, 0.0), 0.0).rgb - uCut, 0.0) * g;
    w += g;
  }
  gl_FragColor = vec4(s / w, 1.0);
}`;

// Light shafts: march toward the sun and count open sky; the second pass smooths the first.
export const SHAFTS = /* glsl */`
varying vec2 vUv;
uniform vec3 uSun; // uv of the sun, aspect
#ifdef MARCH
uniform highp sampler2D tDepth;
${NOISE}
void main() {
  vec2 d = (uSun.xy - vUv) * 0.94 / 26.0, p = vUv + d * ign(gl_FragCoord.xy);
  float s = 0.0, w = 1.0;
  for (int i = 0; i < 26; i++) {
    vec2 q = (p - uSun.xy) * vec2(uSun.z, 1.0), e = abs(p - 0.5);
    float open = max(e.x, e.y) > 0.5 ? 0.6 : step(0.99999, textureLod(tDepth, p, 0.0).x);
    s += open * w * exp(-dot(q, q) * 9.0);
    w *= 0.965;
    p += d;
  }
  gl_FragColor = vec4(s / 17.0, 0.0, 0.0, 1.0);
}
#else
uniform sampler2D tSrc;
void main() {
  vec2 d = (uSun.xy - vUv) * 0.036 / 4.0;
  float s = 0.0;
  for (int i = -4; i <= 4; i++) s += textureLod(tSrc, vUv + d * float(i), 0.0).x;
  gl_FragColor = vec4(s / 9.0, 0.0, 0.0, 1.0);
}
#endif`;

// Everything at once: shock-wave bending, sharpening, fringe, AO, shafts, bloom, film curve, grade, dither.
export const FINAL = /* glsl */`
varying vec2 vUv;
uniform sampler2D tScene, tBloom;
uniform vec2 uTexel;
uniform float uAspect, uBloom, uSharp, uVignette, uSaturation, uContrast;
uniform vec3 uLift, uGamma, uGain;
uniform vec4 uShock[4];   // centre uv, radius, width (in screen heights)
uniform float uShockK[4];
#include <tonemapping_pars_fragment>
${NOISE}
#ifdef RICH
uniform sampler2D tAo, tShafts, tStreak;
uniform vec2 uAoTexel;
uniform float uAo, uStreak;
uniform vec3 uShaft;
${DEPTH}
float occlusion(vec2 uv) {
  // depth-aware upsample of the half-resolution result
  float z = viewZ(textureLod(tDepth, uv, 0.0).x), s = 0.0, w = 0.0;
  vec2 p = uv / uAoTexel - 0.5, f = fract(p), q = (floor(p) + 0.5) * uAoTexel;
  for (int i = 0; i < 4; i++) {
    vec2 o = vec2(float(i & 1), float(i >> 1));
    vec2 a = textureLod(tAo, q + o * uAoTexel, 0.0).xy;
    vec2 g = mix(1.0 - f, f, o);
    float k = (g.x * g.y + 0.02) / (0.02 + abs(a.y - z) * 8.0 / z);
    s += a.x * k; w += k;
  }
  return s / max(w, 1e-5);
}
#endif
vec3 grab(vec2 uv) { return clamp(textureLod(tScene, uv, 0.0).rgb, 0.0, 200.0); }
vec3 squash(vec3 c) { return c / (1.0 + max(c.r, max(c.g, c.b))); }
void main() {
  vec2 uv = vUv, fringe = (vUv - 0.5) * dot(vUv - 0.5, vUv - 0.5) * 0.0042;
  for (int i = 0; i < 4; i++) {
    if (uShockK[i] <= 0.0) continue;
    vec2 d = (vUv - uShock[i].xy) * vec2(uAspect, 1.0);
    float r = length(d), k = (r - uShock[i].z) / max(uShock[i].w, 1e-4);
    if (abs(k) >= 1.0) continue;
    float b = 1.0 - k * k;
    vec2 push = d / max(r, 1e-4) / vec2(uAspect, 1.0) * b * b * uShockK[i];
    uv -= push;
    fringe += push * 0.07;
  }
  vec3 c = squash(grab(uv));
  vec3 n = squash(grab(uv + vec2(0.0, uTexel.y))), s = squash(grab(uv - vec2(0.0, uTexel.y)));
  vec3 e = squash(grab(uv + vec2(uTexel.x, 0.0))), w = squash(grab(uv - vec2(uTexel.x, 0.0)));
  // contrast-adaptive sharpening: strong in soft areas, backs off at hard edges
  vec3 lo = min(c, min(min(n, s), min(e, w))), hi = max(c, max(max(n, s), max(e, w)));
  vec3 amp = -uSharp * sqrt(clamp(min(lo, 1.0 - hi) / max(hi, 1e-3), 0.0, 1.0));
  vec3 col = clamp((c + (n + s + e + w) * amp) / (1.0 + 4.0 * amp), 0.0, 0.995);
  col.r = clamp(col.r + squash(grab(uv + fringe)).r - c.r, 0.0, 0.995);
  col.b = clamp(col.b + squash(grab(uv - fringe)).b - c.b, 0.0, 0.995);
  col /= 1.0 - max(col.r, max(col.g, col.b));
#ifdef RICH
  if (uAo > 0.0) {
    float ao = occlusion(uv), l = max(col.r, max(col.g, col.b));
    ao = mix(1.0, ao, uAo * (1.0 - smoothstep(0.7, 1.5, l)));
    col *= pow(vec3(max(ao, 0.02)), vec3(1.5, 1.55, 1.38)); // a hint of colour stays in the corners
  }
  if (uShaft.r + uShaft.g + uShaft.b > 0.0) {
    float ray = textureLod(tShafts, uv, 0.0).x;
    col += uShaft * ray * ray * (3.0 - 2.0 * min(ray, 1.0)) / (1.0 + 0.5 * dot(col, vec3(0.333)));
  }
  col += textureLod(tStreak, uv, 0.0).rgb * vec3(0.75, 0.85, 1.2) * uStreak;
#endif
  vec3 glow = textureLod(tBloom, uv, 0.0).rgb * uBloom;
  col += glow / (1.0 + 0.45 * max(glow.r, max(glow.g, glow.b))); // big blasts glow without hiding the fighters
  vec2 v = (vUv - 0.5) * vec2(mix(1.0, uAspect, 0.35), 1.0);
  col *= 1.0 - uVignette * smoothstep(0.1, 0.75, dot(v, v) * 1.7);
  // roll very hot colours off before the film curve, so blasts keep their hue instead of clipping white
  float peak = max(col.r, max(col.g, col.b));
  if (peak > 1.6) col *= (1.6 + 3.2 * (1.0 - exp(-(peak - 1.6) / 3.2))) / peak;
  // film contrast from ACES, clean saturated hues from Neutral
  col = mix(ACESFilmicToneMapping(col * 1.08), NeutralToneMapping(col * 1.12), 0.3);
  col = clamp(col, 0.0, 1.0);
  col = mix(1.055 * pow(max(col, 1e-5), vec3(0.41666)) - 0.055, col * 12.92, vec3(lessThanEqual(col, vec3(0.0031308))));
  // grade in display space
  col = max(col * uGain + uLift * (1.0 - col), 0.0);
  col = pow(max(col, 1e-5), 1.0 / uGamma);
  float y = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = max(mix(vec3(y), col, uSaturation), 0.0);
  vec3 x = clamp(col, 0.0, 1.0);
  col = mix(col, x * x * (3.0 - 2.0 * x), uContrast); // S-curve: contrast without clipping either end
  float t = ign(gl_FragCoord.xy) + ign(gl_FragCoord.yx + 17.3) - 1.0;
  gl_FragColor = vec4(col + t / 255.0, 1.0);
}`;
