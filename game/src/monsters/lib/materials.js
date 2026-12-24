// Per-instance monster materials: standard PBR plus rim light, surface grain, damage flash and rage.
import * as THREE from 'three';

export const PATTERN = { none: 0, fur: 1, scales: 2, shell: 3, metal: 4 };

const NOISE = /* glsl */`
float mhash(vec3 p) { p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float mnoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(mhash(i), mhash(i + vec3(1,0,0)), f.x), mix(mhash(i + vec3(0,1,0)), mhash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(mhash(i + vec3(0,0,1)), mhash(i + vec3(1,0,1)), f.x), mix(mhash(i + vec3(0,1,1)), mhash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
`;

const PATTERN_GLSL = /* glsl */`
// returns vec2(height, shade)
vec2 mpattern(vec3 p) {
#if MPATTERN == 1
  // short fur grain: noise stretched along the body
  float a = mnoise(vec3(p.x * 7.0, p.y * 2.2, p.z * 7.0));
  float b = mnoise(vec3(p.x * 15.0, p.y * 4.5, p.z * 15.0));
  float h = a * 0.65 + b * 0.35;
  return vec2(h, 1.0 + (h - 0.5) * 0.34);
#elif MPATTERN == 2
  // overlapping scales: nearest of jittered cell centres
  // the lattice is tilted so cells never line up into square blocks
  vec3 q = mat3(0.788, -0.212, 0.578, 0.578, 0.577, -0.578, -0.212, 0.789, 0.577) * p * 1.15;
  vec3 i = floor(q), f = fract(q);
  vec3 o = step(vec3(0.5), f) - 1.0;
  float d1 = 8.0, d2 = 8.0, id = 0.0;
  for (int x = 0; x < 2; x++) for (int y = 0; y < 2; y++) for (int z = 0; z < 2; z++) {
    vec3 c = i + o + vec3(float(x), float(y), float(z));
    vec3 r = c + 0.5 + (vec3(mhash(c), mhash(c + 7.3), mhash(c + 13.1)) - 0.5) * 0.75 - q;
    float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; id = mhash(c + 3.7); } else if (d < d2) { d2 = d; }
  }
  float edge = smoothstep(0.0, 0.3, sqrt(d2) - sqrt(d1));
  float dome = 1.0 - clamp(d1 * 1.3, 0.0, 1.0);
  return vec2(edge * 0.45 + dome * 0.55, mix(0.82, 1.02, edge) * (0.95 + 0.1 * id));
#elif MPATTERN == 3
  mat3 tilt = mat3(0.788, -0.212, 0.578, 0.578, 0.577, -0.578, -0.212, 0.789, 0.577);
  float a = mnoise(tilt * p * 1.7), b = mnoise(tilt * tilt * p * 4.2);
  float spot = smoothstep(0.62, 0.82, a * 0.6 + b * 0.5);
  return vec2(b * 0.45 + spot * 0.55, 1.0 - spot * 0.3 + (a - 0.5) * 0.18);
#elif MPATTERN == 4
  float a = mnoise(vec3(p.x * 0.9, p.y * 14.0, p.z * 0.9));
  float s = mnoise(p * 1.3);
  return vec2(0.5, 0.95 + (a - 0.5) * 0.1 + (s - 0.5) * 0.12);
#else
  return vec2(0.5, 1.0);
#endif
}
`;

export function createBodyMaterial(opts = {}) {
  const {
    pattern = 'fur', bump = 0.05, rim = 0xaabbff, rimStrength = 0.3, rimPower = 2.6,
    fill = 0x1a1c28, ground = 0x0c0806, transparent = false, opacity = 1,
  } = opts;
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 1, metalness: 0, side: transparent ? THREE.FrontSide : THREE.DoubleSide,
    transparent, opacity, depthWrite: !transparent,
  });
  const uniforms = {
    uRimColor: { value: new THREE.Color(rim) },
    uRimStrength: { value: rimStrength },
    uRimPower: { value: rimPower },
    uFill: { value: new THREE.Color(fill) },
    uGround: { value: new THREE.Color(ground) },
    uFlashColor: { value: new THREE.Color(0xffffff) },
    uFlash: { value: 0 },
    uRage: { value: 0 },
    uRageColor: { value: new THREE.Color(0xff3018) },
    uGlow: { value: 1 },
    uBump: { value: bump },
  };
  const id = PATTERN[pattern] ?? 0;
  mat.userData.uniforms = uniforms;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec3 aSurf;
varying vec3 vSurf;
varying vec3 vBind;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vSurf = aSurf;
vBind = position;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
#define MPATTERN ${id}
varying vec3 vSurf;
varying vec3 vBind;
uniform vec3 uRimColor, uFill, uGround, uFlashColor, uRageColor;
uniform float uRimStrength, uRimPower, uFlash, uRage, uGlow, uBump;
${NOISE}
${PATTERN_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float mfoot = length(fwidth(vBind));
float mfade = clamp(1.6 - mfoot * 4.5, 0.0, 1.0);
vec2 mpat = mpattern(vBind);
diffuseColor.rgb *= mix(1.0, mpat.y, mfade * (1.0 - step(0.01, vSurf.z)));
diffuseColor.rgb *= 1.0 - uFlash * 0.65;`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = vSurf.x;`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = vSurf.y;`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
#ifdef DOUBLE_SIDED
  normal *= faceDirection;
  nonPerturbedNormal = normal;
#endif
{
  float hh = mpat.x * uBump * mfade;
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
  vec3 R1 = cross(sy, normal), R2 = cross(normal, sx);
  float det = dot(sx, R1);
  vec3 grad = sign(det) * (dFdx(hh) * R1 + dFdy(hh) * R2);
  normal = normalize(abs(det) * normal - grad);
}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{
  vec3 V = normalize(vViewPosition);
  float ndv = saturate(dot(nonPerturbedNormal, V));
  vec3 wN = inverseTransformDirection(nonPerturbedNormal, viewMatrix);
  float fr = pow(1.0 - ndv, uRimPower);
  float upb = 0.5 + 0.5 * clamp(wN.y * 0.8 + 0.6, 0.0, 1.0);
  totalEmissiveRadiance += vColor.rgb * vSurf.z * uGlow;
  totalEmissiveRadiance += uRimColor * fr * uRimStrength * upb;
  totalEmissiveRadiance += diffuseColor.rgb * mix(uGround, uFill, wN.y * 0.5 + 0.5) * 2.0;
  totalEmissiveRadiance += uRageColor * (pow(1.0 - ndv, 1.7) * 1.15 + 0.025) * uRage;
  totalEmissiveRadiance = mix(totalEmissiveRadiance, uFlashColor * (0.55 + fr), uFlash * 0.75);
}`);
  };
  mat.customProgramCacheKey = () => `monster-body-${id}`;
  return mat;
}

/**
 * Glossy eyes. aEye = direction on the eyeball in eye space (+Z = gaze). The iris, pupil and
 * catchlights are drawn analytically so they stay crisp at any distance.
 */
export function createEyeMaterial({
  irisInner = 0xffc030, irisOuter = 0xc25a08, sclera = 0x3a2408, irisSize = 0.86, pupil = [0.15, 0.62],
  glow = 0.5, ring = 0x2a1200,
} = {}) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.12, metalness: 0 });
  const uniforms = {
    uIrisA: { value: new THREE.Color(irisInner) },
    uIrisB: { value: new THREE.Color(irisOuter) },
    uSclera: { value: new THREE.Color(sclera) },
    uRing: { value: new THREE.Color(ring) },
    uIrisR: { value: irisSize },
    uPupil: { value: new THREE.Vector2(pupil[0], pupil[1]) },
    uGlow: { value: glow },
    uFlashColor: { value: new THREE.Color(0xffffff) },
    uFlash: { value: 0 },
  };
  mat.userData.uniforms = uniforms;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec3 aEye;
varying vec3 vEye;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vEye = aEye;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vEye;
uniform vec3 uIrisA, uIrisB, uSclera, uRing, uFlashColor;
uniform vec2 uPupil;
uniform float uIrisR, uGlow, uFlash;`)
      .replace('#include <color_fragment>', `vec3 eyeEmit = vec3(0.0);
{
  vec3 e = normalize(vEye);
  vec2 q = e.xy;
  float front = smoothstep(-0.05, 0.25, e.z);
  float r = length(q);
  float aa = max(fwidth(r), 0.004) * 1.2;
  float iris = (1.0 - smoothstep(uIrisR - aa, uIrisR + aa, r)) * front;
  float pr = length(q / uPupil);
  float paa = max(fwidth(pr), 0.01);
  float pup = (1.0 - smoothstep(1.0 - paa, 1.0 + paa, pr)) * front;
  float ang = atan(q.y, q.x);
  float streak = 0.86 + 0.14 * sin(ang * 23.0 + sin(ang * 7.0) * 2.0);
  vec3 ic = mix(uIrisA, uIrisB, smoothstep(0.15, uIrisR, r)) * streak;
  ic = mix(ic, uRing, smoothstep(uIrisR * 0.78, uIrisR, r) * 0.85);
  ic *= 1.0 - 0.3 * smoothstep(-0.1, 0.7, q.y);
  vec3 col = mix(uSclera, ic, iris);
  col = mix(col, vec3(0.004), pup * iris);
  float c1 = (1.0 - smoothstep(0.15 - aa, 0.15 + aa, length(q - vec2(-0.27, 0.3)))) * front;
  float c2 = (1.0 - smoothstep(0.065 - aa, 0.065 + aa, length(q - vec2(0.24, -0.2)))) * front;
  diffuseColor.rgb = col * (1.0 - uFlash * 0.6);
  eyeEmit = ic * iris * (1.0 - pup) * uGlow + vec3(c1 * 0.95 + c2 * 0.6);
  eyeEmit = mix(eyeEmit, uFlashColor, uFlash * 0.7);
}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += eyeEmit;`);
  };
  mat.customProgramCacheKey = () => 'monster-eye';
  return mat;
}
