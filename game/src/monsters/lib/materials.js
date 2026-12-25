// Per-instance monster materials: standard PBR plus rim light, surface grain, damage flash and rage.
import * as THREE from 'three';
import { strandTexture } from './fur.js';

export const PATTERN = { none: 0, fur: 1, scales: 2, shell: 3, metal: 4 };

const NOISE = /* glsl */`
float mhash(vec3 p) { p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float mnoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(mhash(i), mhash(i + vec3(1,0,0)), f.x), mix(mhash(i + vec3(0,1,0)), mhash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(mhash(i + vec3(0,0,1)), mhash(i + vec3(1,0,1)), f.x), mix(mhash(i + vec3(0,1,1)), mhash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
`;

// what a wet or polished surface mirrors: sky, horizon glow, street and one soft window, tinted by the city's own
// lights. Dimmed when a real environment map is there to do the job.
const MIRROR = /* glsl */`
#ifdef USE_ENVMAP
  #define MIRROR_GAIN 0.4
#else
  #define MIRROR_GAIN 1.0
#endif
vec3 mmirror(vec3 r, float rough) {
  vec3 sky = vec3(0.3, 0.33, 0.42), low = vec3(0.05), hor = vec3(0.4);
#if NUM_HEMI_LIGHTS > 0
  sky = hemisphereLights[0].skyColor * 0.3; low = hemisphereLights[0].groundColor * 0.14;
#endif
#if NUM_DIR_LIGHTS > 1
  hor = sky * 0.6 + directionalLights[1].color * 0.1;
#endif
  float s = 0.05 + rough * 0.5;
  vec3 c = mix(low, mix(hor, sky, smoothstep(0.05, 0.75, r.y)), smoothstep(-s, s, r.y));
  float a = atan(r.z, r.x) * 6.0;
  float blocks = smoothstep(0.35 + s, 0.35 - s, r.y - 0.12 * sin(floor(a) * 2.3)) * smoothstep(-s, s, r.y);
  c *= 1.0 - blocks * 0.45;
  vec2 w = abs(vec2(fract(a / 12.566 + 0.1) - 0.5, r.y - 0.62)) - vec2(0.085, 0.13);
  return c + (sky + 0.35) * 1.3 * smoothstep(s * 0.35 + 0.01, -s * 0.35, max(w.x, w.y));
}
`;

const PATTERN_GLSL = /* glsl */`
// returns vec2(height, shade); mgloss scales the roughness, mtint colours the layer
float mgloss = 1.0;
vec3 mtint = vec3(1.0);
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
  vec3 q = mat3(0.788, -0.212, 0.578, 0.578, 0.577, -0.578, -0.212, 0.789, 0.577) * p * 1.4;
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
  // each scale is a raised plate: dark wet gap, bright free edge, its own hue
  float lipl = smoothstep(0.12, 0.3, sqrt(d2) - sqrt(d1)) * (1.0 - smoothstep(0.3, 0.62, sqrt(d2) - sqrt(d1)));
  mgloss = mix(1.7, 0.62 + 0.3 * id, edge);
  mtint = mix(vec3(0.82, 1.0, 1.12), vec3(1.1, 1.06, 0.88), id) * (1.0 + lipl * 0.35);
  return vec2(edge * 0.5 + dome * 0.6, mix(0.5, 1.08, edge) * (0.88 + 0.24 * id));
#elif MPATTERN == 3
  mat3 tilt = mat3(0.788, -0.212, 0.578, 0.578, 0.577, -0.578, -0.212, 0.789, 0.577);
  float a = mnoise(tilt * p * 1.7), b = mnoise(tilt * tilt * p * 4.2);
  float spot = smoothstep(0.62, 0.82, a * 0.6 + b * 0.5);
  float grow = mnoise(tilt * p * vec3(0.7, 3.2, 0.7)); // growth bands
  mgloss = 0.6 + 0.5 * b + spot * 0.25;
  mtint = mix(vec3(1.0), vec3(1.12, 0.93, 0.98), grow);
  return vec2(b * 0.4 + spot * 0.6 + grow * 0.25, 1.0 - spot * 0.34 + (a - 0.5) * 0.22 + (grow - 0.5) * 0.16);
#elif MPATTERN == 4
  float a = mnoise(vec3(p.x * 0.9, p.y * 14.0, p.z * 0.9));
  float s = mnoise(p * 1.3);
#ifndef MCOAT
  return vec2(0.5, 0.95 + (a - 0.5) * 0.1 + (s - 0.5) * 0.12);
#else
  // hairline scratches in two directions, worn patches and metal flake
  float l1 = abs(mnoise(vec3(p.x * 0.5 + p.y * 1.3, (p.y - p.x * 0.7) * 11.0, p.z * 6.0)) - 0.5);
  float l2 = abs(mnoise(vec3((p.x + p.y) * 9.0, (p.y - p.x) * 0.6, p.z * 5.0 + 9.0)) - 0.5);
  float worn = smoothstep(0.5, 0.75, mnoise(p * 0.8 + 4.0));
  float scr = (1.0 - smoothstep(0.0, 0.035, min(l1, l2))) * worn;
  float flake = mhash(floor(p * 14.0));
  mgloss = 0.72 + s * 0.4 + scr * 0.9;
  mtint = vec3(1.0 + scr * 0.7);
  return vec2(0.5 - scr * 0.5, 0.9 + (a - 0.5) * 0.1 + (s - 0.5) * 0.16 + (flake - 0.5) * 0.22 * step(vSurf.y, 0.6));
#endif
#else
  return vec2(0.5, 1.0);
#endif
}
`;

// strand cones and shading for the fur shells; vShell is 0 at the skin and 1 at the outermost layer
const FUR_VERT_PARS = /* glsl */`
#ifdef MFUR
attribute vec4 aFur;
uniform float uShells, uFurTime;
uniform vec3 uSway;
uniform vec2 uLay;
varying float vShell;
varying float vLen;
varying vec3 vComb;
#endif`;
const FUR_VERT = /* glsl */`
#ifdef MFUR
{
  // outermost first, so the inner layers are mostly hidden by depth
  float h = (uShells - float(gl_InstanceID)) / uShells;
  vShell = h; vLen = aFur.w;
  float wave = sin(uFurTime * 1.9 + position.x * 0.45 + position.y * 0.6) + 0.5 * sin(uFurTime * 3.7 + position.z * 0.9);
  vec3 bend = aFur.xyz * uLay.y + uSway + vec3(wave * 0.055, 0.0, wave * 0.035);
  transformed += (objectNormal0 * uLay.x * h + bend * h * sqrt(h)) * aFur.w;
}
#endif`;
const FUR_CUT = /* glsl */`
#ifdef MFUR
// a little per-pixel jitter hides the steps between layers
float fh = clamp(vShell + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) * uFurStep, 0.0, 1.0);
// stretched downward, the way most of the coat lies
vec3 fp = vBind * vec3(1.0, 0.55, 1.0);
vec2 strand = texture(uStrands, fp * uFurDensity).rg;
vec2 clump = texture(uStrands, fp * uFurDensity * 0.19 + 0.37).rg;
{
  // locks: strands near a clump's middle grow longer; short coats stay even
  float top = strand.r * (1.0 - uClump + uClump * 1.7 * clump.r) + 0.1;
  float a = (top - fh) / max(fwidth(top), 0.03) + 0.5;
#ifdef ALPHA_TO_COVERAGE
  if (a < 0.06 || vLen < 0.012) discard;
  diffuseColor.a = clamp(a, 0.0, 1.0);
#else
  if (a < 0.5 || vLen < 0.012) discard;
#endif
  float deep = smoothstep(0.0, 0.35, vLen);
  vec3 ramp = mix(vec3(uFurRoot), uFurTip, pow(fh, 0.8)) * (0.8 + 0.4 * strand.g) * (0.72 + 0.6 * clump.r);
  // light passes through pale hair, so white coats stay white instead of going grey at the roots
  float pale = smoothstep(0.3, 0.75, dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)));
  ramp = mix(ramp, 0.5 + 0.78 * sqrt(max(ramp, vec3(0.0))), pale);
  diffuseColor.rgb *= mix(vec3(1.0), ramp, deep);
}
#endif`;
const FUR_LIGHT = /* glsl */`
#if defined(MFUR) && NUM_DIR_LIGHTS > 0
{
  // two hair highlights along the strands, and light glowing through the tips from behind
  vec3 T = normalize(vComb + nonPerturbedNormal * (0.35 + strand.g * 0.3) + 1e-4);
  vec3 coat = vec3(0.0);
  #pragma unroll_loop_start
  for (int i = 0; i < NUM_DIR_LIGHTS; i ++) {
    {
      vec3 Lv = directionalLights[ i ].direction, Hv = normalize(Lv + V + 1e-4);
      float th = dot(T, Hv), sn = sqrt(max(0.0, 1.0 - th * th));
      float th2 = th + 0.28, sn2 = sqrt(max(0.0, 1.0 - th2 * th2));
      float wrap = smoothstep(-0.25, 0.5, dot(nonPerturbedNormal, Lv));
      float back = pow(saturate(dot(-V, Lv) * 0.6 + 0.4), 3.0) * pow(1.0 - ndv, 2.0);
      coat += directionalLights[ i ].color * (wrap * (vec3(0.045) * pow(sn, 90.0) + (diffuseColor.rgb * 0.5 + 0.012) * pow(sn2, 22.0) * 0.4) * uSheen
        + (diffuseColor.rgb + 0.03) * back * uThrough);
    }
  }
  #pragma unroll_loop_end
  totalEmissiveRadiance += coat * fh * fh;
}
#endif`;

/** wet / polished: a second, sharp clearcoat layer. Costs more, so the low setting goes without. */
const COATS = { scales: [1, 0.16], shell: [0.65, 0.14], metal: [0.6, 0.18] };

export function createBodyMaterial(opts = {}) {
  const {
    pattern = 'fur', bump = 0.05, rim = 0xaabbff, rimStrength = 0.3, rimPower = 2.6,
    fill = 0x1a1c28, ground = 0x0c0806, transparent = false, opacity = 1, edge = 0x000000, coated = true, metalBump = 1,
  } = opts;
  const lacquer = !transparent && coated ? COATS[pattern] : null;
  const mat = new (lacquer ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({
    vertexColors: true, roughness: 1, metalness: 0, side: transparent ? THREE.FrontSide : THREE.DoubleSide,
    transparent, opacity, depthWrite: !transparent,
  });
  if (lacquer) { mat.clearcoat = lacquer[0]; mat.clearcoatRoughness = lacquer[1]; }
  const uniforms = {
    uEdge: { value: new THREE.Color(edge) },
    uRimColor: { value: new THREE.Color(rim) },
    uRimStrength: { value: rimStrength },
    uRimPower: { value: rimPower },
    uFill: { value: new THREE.Color(fill) },
    uGround: { value: new THREE.Color(ground) },
    uFlashColor: { value: new THREE.Color(0xffffff) },
    uFlash: { value: 0 },
    uGuard: { value: 0 },
    uGuardColor: { value: new THREE.Color(0x22b4ff) },
    uRage: { value: 0 },
    uRageColor: { value: new THREE.Color(0xff3018) },
    uGlow: { value: 1 },
    uBump: { value: bump },
    uMetalBump: { value: metalBump }, // how much of the skin's relief shows on bare metal
    uHot: { value: new THREE.Vector4(0.62, 0, 0.012, 0) }, // rgb = colour that lamps (emissive over 0.8) turn to, w = how far
  };
  const id = PATTERN[pattern] ?? 0;
  patchBody(mat, uniforms, id, false, coated);
  return mat;
}

/** The coat of shells over `body`; shares its flash, rage and rim uniforms. fur = species.fur. */
export function createFurMaterial(body, fur, shells, coverage) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, alphaToCoverage: coverage });
  const uniforms = {
    ...body.userData.uniforms,
    uStrands: { value: strandTexture() },
    uFurDensity: { value: (fur.density ?? 1) * 0.36 },
    uShells: { value: shells },
    uFurStep: { value: 1 / shells },
    uFurTime: { value: 0 },
    uSway: { value: new THREE.Vector3() },
    uLay: { value: new THREE.Vector2(fur.stand ?? 0.62, fur.comb ?? 0.85) },
    uClump: { value: fur.clump ?? 0.35 },
    uFurRoot: { value: fur.root ?? 0.42 },
    uFurTip: { value: new THREE.Color().setRGB(...(fur.tint ?? [1, 1, 1])).multiplyScalar(fur.tip ?? 1.3) },
    uSheen: { value: fur.sheen ?? 1 },
    uThrough: { value: fur.through ?? 0.5 },
  };
  patchBody(mat, uniforms, PATTERN.fur, true);
  return mat;
}

function patchBody(mat, uniforms, id, fur = false, coated = true) {
  mat.userData.uniforms = uniforms;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `${fur ? '#define MFUR' : ''}
#include <common>
${FUR_VERT_PARS}
attribute vec3 aSurf;
varying vec3 vSurf;
varying vec3 vBind;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vSurf = aSurf;
vBind = position;
${FUR_VERT}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
vec3 objectNormal0 = objectNormal;`)
      .replace('#include <skinnormal_vertex>', `#include <skinnormal_vertex>
#if defined(MFUR) && defined(USE_SKINNING)
vComb = normalMatrix * (skinMatrix * vec4(aFur.xyz, 0.0)).xyz;
#endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `${fur ? '#define MFUR' : ''}
#include <common>
#define MPATTERN ${id}
${coated ? '#define MCOAT' : ''}
varying vec3 vSurf;
varying vec3 vBind;
uniform vec3 uRimColor, uFill, uGround, uFlashColor, uRageColor, uGuardColor;
uniform vec3 uEdge;
uniform float uRimStrength, uRimPower, uFlash, uRage, uGuard, uGlow, uBump, uMetalBump;
uniform vec4 uHot;
#ifdef MFUR
uniform highp sampler3D uStrands;
uniform float uFurDensity, uFurStep, uClump, uFurRoot, uSheen, uThrough;
uniform vec3 uFurTip;
varying float vShell;
varying float vLen;
varying vec3 vComb;
#endif
${NOISE}
${PATTERN_GLSL}`)
      .replace('#include <lights_pars_begin>', `#include <lights_pars_begin>
${MIRROR}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
${FUR_CUT}
float mfoot = length(fwidth(vBind));
float mfade = clamp(1.6 - mfoot * 4.5, 0.0, 1.0);
#ifdef MFUR
vec2 mpat = vec2(0.5, 1.0);
#else
vec2 mpat = mpattern(vBind);
#endif
float mskin = mfade * (1.0 - smoothstep(0.013, 0.02, vSurf.z));
diffuseColor.rgb *= mix(vec3(1.0), mpat.y * mtint, mskin);
float mlamp = uHot.w * step(0.8, vSurf.z);
vec3 mlight = mix(vColor.rgb, uHot.rgb * max(vColor.r, max(vColor.g, vColor.b)), mlamp);
diffuseColor.rgb = mix(diffuseColor.rgb, uHot.rgb, mlamp);
diffuseColor.rgb *= 1.0 - uFlash * 0.65;`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = clamp(vSurf.x * mix(1.0, vSurf.y > 0.6 ? max(mgloss, 1.0) : mgloss, mskin), 0.05, 1.0);`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = vSurf.y;`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
#ifdef DOUBLE_SIDED
  normal *= faceDirection;
  nonPerturbedNormal = normal;
#endif
{
#ifdef MFUR
  // strands lean and scatter: soften the clay normal toward the comb direction
  normal = normalize(normal + vComb * 0.28 + (vec3(strand.g, clump.g, fract(strand.g * 7.3)) - 0.5) * 0.26);
#else
  float hh = mpat.x * uBump * mfade * (vSurf.y > 0.6 ? uMetalBump : 1.0);
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
  vec3 R1 = cross(sy, normal), R2 = cross(normal, sx);
  float det = dot(sx, R1);
  vec3 grad = sign(det) * (dFdx(hh) * R1 + dFdy(hh) * R2);
  vec3 bumped = abs(det) * normal - grad;
  if (dot(bumped, bumped) > 1e-20) normal = normalize(bumped);
#endif
}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{
  vec3 V = normalize(vViewPosition);
  float ndv = saturate(dot(nonPerturbedNormal, V));
  vec3 wN = inverseTransformDirection(nonPerturbedNormal, viewMatrix);
  float fr = pow(max(1.0 - ndv, 1e-4), uRimPower);
  float upb = 0.5 + 0.5 * clamp(wN.y * 0.8 + 0.6, 0.0, 1.0);
  totalEmissiveRadiance += mlight * vSurf.z * uGlow;
  totalEmissiveRadiance += uRimColor * fr * uRimStrength * upb;
  totalEmissiveRadiance += diffuseColor.rgb * mix(uGround, uFill, wN.y * 0.5 + 0.5) * 2.0;
  {
    // sharp mirror on anything smooth: noses, claws, tags, scales, shell and paint
    float gl = smoothstep(0.5, 0.12, roughnessFactor);
#ifndef MCOAT
    gl *= step(0.9, 1.0 - vSurf.x + 0.1 * step(vSurf.x, 0.3)); // low setting: only the glossiest bits
#endif
    if (gl > 0.0) {
      vec3 f0 = mix(vec3(0.05), diffuseColor.rgb, metalnessFactor);
      vec3 rw = inverseTransformDirection(reflect(-V, normalize(mix(nonPerturbedNormal, normal, 0.35))), viewMatrix);
      vec3 mf = f0 + (1.0 - f0) * pow(max(1.0 - ndv, 1e-4), 5.0) * 0.6;
#if MPATTERN == 3
      mf *= 1.0 + 0.55 * cos(6.283 * (ndv * 1.1 + vec3(0.0, 0.33, 0.67))); // mother-of-pearl
      mf *= mix(vec3(0.8), diffuseColor.rgb * 1.5, 0.35);
#elif MPATTERN == 2 || MPATTERN == 4
      mf += 0.05;
#endif
      totalEmissiveRadiance += mmirror(rw, roughnessFactor) * mf * gl * MIRROR_GAIN;
    }
    totalEmissiveRadiance += uEdge * (diffuseColor.rgb + 0.06) * pow(max(1.0 - ndv, 1e-4), 1.6) * (0.6 + 0.4 * wN.y);
  }
  ${FUR_LIGHT}
  totalEmissiveRadiance += uRageColor * (pow(max(1.0 - ndv, 1e-4), 1.7) * 1.15 + 0.025) * uRage;
  {
    // immune: a coloured edge that replaces the coat's own light there, so it reads on white fur as well as black
    // (on a pale coat it is wider and deeper, or it would drown in the white)
    float pale = smoothstep(0.12, 0.5, dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)));
    float guard = uGuard * mix(smoothstep(0.25, 0.85, 1.0 - ndv), 0.22 + 0.78 * smoothstep(0.08, 0.6, 1.0 - ndv), pale);
    diffuseColor.rgb *= 1.0 - guard * mix(0.85, 0.95, pale);
    totalEmissiveRadiance = mix(totalEmissiveRadiance, uGuardColor * mix(vec3(1.3), vec3(0.6, 0.72, 1.0), pale), guard * mix(0.85, 0.95, pale));
  }
  totalEmissiveRadiance = mix(totalEmissiveRadiance, uFlashColor * (0.55 + fr), uFlash * 0.75);
}`);
  };
  mat.customProgramCacheKey = () => `monster-body2-${id}-${fur ? 'fur' : ''}${coated ? '' : 'low'}`;
}

/**
 * Glossy eyes. aEye = direction on the eyeball in eye space (+Z = gaze). The iris, pupil and
 * catchlights are drawn analytically so they stay crisp at any distance.
 */
export function createEyeMaterial({
  irisInner = 0xffc030, irisOuter = 0xc25a08, sclera = 0x3a2408, irisSize = 0.86, pupil = [0.15, 0.62],
  glow = 0.5, ring = 0x2a1200,
} = {}) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.07, metalness: 0 });
  const uniforms = {
    uIrisA: { value: new THREE.Color(irisInner) },
    uIrisB: { value: new THREE.Color(irisOuter) },
    uSclera: { value: new THREE.Color(sclera) },
    uRing: { value: new THREE.Color(ring) },
    uIrisR: { value: irisSize },
    uPupil: { value: new THREE.Vector2(pupil[0], pupil[1]) },
    uGlow: { value: glow },
    uLid: { value: 2 }, // height of the upper lid's edge, as an angle on the eyeball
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
uniform float uIrisR, uGlow, uFlash, uLid;`)
      .replace('#include <color_fragment>', `vec3 eyeEmit = vec3(0.0);
float eyeShade = 1.0;
{
  vec3 e = normalize(vEye);
  vec2 p = e.xy, q = p;
  float front = smoothstep(-0.05, 0.25, e.z);
  // the iris sits a little behind the clear cornea: slide it against the view direction
  {
    vec3 N = normalize(vNormal), V = normalize(vViewPosition);
    vec3 eX = dFdx(vEye), eY = dFdy(vEye), pX = -dFdx(vViewPosition), pY = -dFdy(vViewPosition);
    float nv = dot(N, V), xx = dot(pX, pX), yy = dot(pY, pY), xy = dot(pX, pY), det = xx * yy - xy * xy;
    if (det > xx * yy * 1e-3) {
      vec3 T = V - N * nv;
      float tx = dot(T, pX), ty = dot(T, pY), rad = sqrt(xx / max(dot(eX, eX), 1e-12));
      vec3 ve = e * nv + (eX * (tx * yy - ty * xy) + eY * (ty * xx - tx * xy)) * rad / det;
      q -= clamp(ve.xy / max(ve.z, 0.45), -1.0, 1.0) * 0.16 * front * smoothstep(1.0, 0.5, length(p));
    }
  }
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
  float fib = 0.5 + 0.5 * sin(ang * 61.0 + sin(ang * 13.0) * 3.0 + r * 9.0);
  ic *= 0.88 + 0.24 * fib * smoothstep(0.02, 0.006, fwidth(r));
  // light pools in the lower half of the iris, opposite the catchlight
  ic *= 0.78 + 0.75 * smoothstep(0.55, -0.6, q.y + q.x * -0.25) * smoothstep(uIrisR, uIrisR * 0.55, r);
  vec3 col = mix(uSclera, ic, iris);
  col = mix(col, vec3(0.004), pup * iris);
  float c1 = (1.0 - smoothstep(0.15 - aa, 0.15 + aa, length(p - vec2(-0.27, 0.3)))) * front;
  float c2 = (1.0 - smoothstep(0.065 - aa, 0.065 + aa, length(p - vec2(0.24, -0.2)))) * front;
  // soft shadow under the upper lid
  float lid = atan(e.y, max(e.z, 0.05));
  eyeShade = 1.0 - 0.62 * smoothstep(uLid - 0.6, uLid - 0.04, lid);
  col *= eyeShade; ic *= eyeShade;
  diffuseColor.rgb = col * (1.0 - uFlash * 0.6);
  eyeEmit = ic * iris * (1.0 - pup) * uGlow + vec3(c1 * 0.95 + c2 * 0.6);
  eyeEmit = mix(eyeEmit, uFlashColor, uFlash * 0.7);
}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{
  vec3 V = normalize(vViewPosition);
  float f = 0.05 + 0.75 * pow(clamp(1.0 - dot(normal, V), 1e-4, 1.0), 4.0);
  totalEmissiveRadiance += eyeEmit + mmirror(inverseTransformDirection(reflect(-V, normal), viewMatrix), 0.05) * f * eyeShade * (1.0 - uFlash) * MIRROR_GAIN;
}`)
      .replace('#include <lights_pars_begin>', `#include <lights_pars_begin>\n${MIRROR}`);
  };
  mat.customProgramCacheKey = () => 'monster-eye2';
  return mat;
}
