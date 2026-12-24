// The one material every destructible block shares. Windows, trim, night lights, sunset reflections,
// broken interiors, cracks and the see-through fade are all drawn procedurally in the shader,
// so thousands of blocks cost a single draw call and still look like real buildings.
import * as THREE from 'three';
import { DITHER_GLSL } from './parts.js';

/** Facade style ids (aSize.w). */
export const STYLE = {
  OFFICE: 0, GLASS: 1, CASINO: 2, BRICK: 3, VICTORIAN: 4, STUCCO: 5,
  PYRAMID: 6, STONE: 7, TOWER: 8, GARAGE: 9, DOME: 10, ARCH: 11, DECK: 12,
};

const VPARS = /* glsl */`
attribute vec4 aRest;   // x: rest u for front faces, y: rest height, z: rest u for side faces, w: part id
attribute vec4 aSize;   // xyz: full block size, w: style
attribute vec4 aTaper;  // x,y: offset from building axis (in block units), z: taper across block, w: taper at centre
attribute vec4 aInfo;   // x: outside-face bit mask, y: damage (>=1 = dead), z: seed, w: wall lean
uniform sampler2D uParts;
varying vec3 vBox;
varying vec3 vON;
varying vec4 vRestV;
varying vec4 vSizeV;
varying vec4 vInfoV;
varying float vFade;
varying vec3 vWPos;
`;

const VNORMAL = /* glsl */`
vON = objectNormal;
objectNormal.y += aInfo.w * aSize.y * (abs(objectNormal.x) / aSize.x + abs(objectNormal.z) / aSize.z);
`;

const VPOS = /* glsl */`
vBox = position;
{
  float tf = aTaper.w - aTaper.z * position.y;
  transformed.xz = aTaper.xy * (tf - aTaper.w) + position.xz * tf;
}
vRestV = aRest;
vSizeV = aSize;
vInfoV = aInfo;
vFade = texelFetch(uParts, ivec2(int(aRest.w + 0.5), 0), 0).r;
`;

const VWORLD = /* glsl */`
{
  vec4 wp = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    wp = instanceMatrix * wp;
  #endif
  vWPos = (modelMatrix * wp).xyz;
}
`;

const FPARS = /* glsl */`
uniform float uTime;
uniform float uNight;
uniform vec3 uSkyTop;
uniform vec3 uSkyHor;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
varying vec3 vBox;
varying vec3 vON;
varying vec4 vRestV;
varying vec4 vSizeV;
varying vec4 vInfoV;
varying float vFade;
varying vec3 vWPos;
${DITHER_GLSL}
float wh(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float wnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wh(i), wh(i + vec2(1, 0)), f.x), mix(wh(i + vec2(0, 1)), wh(i + vec2(1, 1)), f.x), f.y);
}
// anti-aliased coverage of the interval [a,b] at position x with pixel footprint fw
float wspan(float x, float a, float b, float fw) {
  return clamp(min(x - a, b - x) / max(fw, 1e-4) + 0.5, 0.0, 1.0);
}
`;

const FMAIN = /* glsl */`
{
  vec3 an = abs(vON);
  int face = an.y > 0.5 ? (vON.y > 0.0 ? 2 : 3) : (an.x > 0.5 ? (vON.x > 0.0 ? 0 : 1) : (vON.z > 0.0 ? 4 : 5));
  int mask = int(vInfoV.x + 0.5);
  bool outside = ((mask >> face) & 1) == 1;
  float dmg = vInfoV.y;
  float seed = vInfoV.z;
  int style = int(vSizeV.w + 0.5);
  vec3 size = vSizeV.xyz;

  float u = face < 2 ? vRestV.z + vBox.z * size.z : vRestV.x + vBox.x * size.x;
  float v = (face == 2 || face == 3) ? vRestV.z + vBox.z * size.z : vRestV.y + vBox.y * size.y;

  vec3 wall = diffuseColor.rgb;
  vec3 emis = vec3(0.0);
  float rough = 0.85;
  vec3 wn = inverseTransformDirection(normal, viewMatrix);
  vec3 V = normalize(vWPos - cameraPosition);
  vec3 R = reflect(V, wn);
  vec3 skyRefl = R.y > 0.0 ? mix(uSkyHor, uSkyTop, smoothstep(0.0, 0.6, R.y))
                           : uSkyHor * mix(0.45, 0.08, smoothstep(0.0, 0.35, -R.y));
  float fres = pow(1.0 - clamp(dot(-V, wn), 0.0, 1.0), 3.0);

  if (!outside && face != 3) {
    // --- torn-open interior: floor slabs, columns, rooms, rebar
    float n = wnoise(vec2(u, v) * 0.9);
    wall = vec3(0.075, 0.062, 0.058) * (0.7 + 0.8 * n);
    float fy = fract((v - 0.15) / 4.5);
    float fx = fract(u / 5.2);
    if (face == 2) {
      wall = vec3(0.19, 0.17, 0.155) * (0.6 + 0.8 * wnoise(vec2(u, v) * 1.7));
    } else {
      if (fy < 0.13) wall = vec3(0.34, 0.30, 0.26) * (0.8 + 0.4 * n);
      else if (fx < 0.07) wall = vec3(0.17, 0.15, 0.14);
      else {
        float room = wh(floor(vec2(u / 5.2, (v - 0.15) / 4.5)) + seed);
        wall *= 0.6 + room * 0.9;
        float lamp = step(0.93, wh(floor(vec2(u / 5.2, (v - 0.15) / 4.5)) + seed * 3.1));
        float blink = step(0.35, wh(vec2(floor(uTime * 7.0), seed)));
        emis += vec3(1.0, 0.62, 0.25) * lamp * blink * uNight * 0.9 * wspan(fy, 0.72, 0.82, fwidth(fy)) * wspan(fx, 0.35, 0.65, fwidth(fx));
      }
      float rebar = wspan(fract(u * 0.9 + n * 0.4), 0.0, 0.08, fwidth(u * 0.9)) * step(fy, 0.24) * step(0.13, fy);
      wall = mix(wall, vec3(0.22, 0.08, 0.03), rebar);
    }
  } else if (face == 2) {
    // --- roof: gravel with a parapet round the outside edges
    float g = wnoise(vec2(u, v) * 2.3);
    vec3 roof = mix(wall * 0.5, vec3(0.14, 0.13, 0.155), 0.55) * (0.75 + 0.5 * g);
    float seamU = abs(fract(u / 3.25) - 0.5), seamV = abs(fract(v / 3.25) - 0.5);
    roof *= 1.0 - 0.35 * max(wspan(seamU, 0.47, 0.6, fwidth(u / 3.25)), wspan(seamV, 0.47, 0.6, fwidth(v / 3.25)));
    float hatch = step(0.86, wh(floor(vec2(u, v) / 3.25) + seed * 7.0));
    float inHatch = wspan(seamU, -1.0, 0.24, fwidth(u / 3.25)) * wspan(seamV, -1.0, 0.24, fwidth(v / 3.25));
    roof = mix(roof, vec3(0.3, 0.31, 0.35), hatch * inHatch);
    float edge = 0.0;
    float px = vBox.x * size.x, pz = vBox.z * size.z;
    if ((mask & 1) != 0 && px > size.x * 0.5 - 0.65) edge = 1.0;
    if ((mask & 2) != 0 && px < -size.x * 0.5 + 0.65) edge = 1.0;
    if ((mask & 16) != 0 && pz > size.z * 0.5 - 0.65) edge = 1.0;
    if ((mask & 32) != 0 && pz < -size.z * 0.5 + 0.65) edge = 1.0;
    if (style == 8 || style == 10) edge = 0.0;
    wall = mix(roof, wall * 0.9 + 0.04, edge);
    if (style == 12) wall = diffuseColor.rgb * (0.75 + 0.45 * g);
    rough = 0.95;
  } else if (face != 3) {
    // --- outside walls
    float cw = 3.6, ch = 4.5, a = 0.14, b = 0.86, c = 0.24, d = 0.8, litP = 0.42, glassAmt = 1.0;
    vec3 frame = wall * 1.25 + 0.03;
    float frameW = 0.05;
    if (style == 1) { cw = 2.6; a = 0.05; b = 0.95; c = 0.07; d = 0.93; litP = 0.3; frame = wall * 0.6 + 0.08; frameW = 0.02; }
    else if (style == 2) { cw = 3.1; a = 0.2; b = 0.8; c = 0.2; d = 0.8; litP = 0.72; frame = vec3(0.55, 0.36, 0.1); frameW = 0.07; }
    else if (style == 3) { cw = 3.2; a = 0.27; b = 0.73; c = 0.27; d = 0.78; litP = 0.38; frame = vec3(0.6, 0.55, 0.47); frameW = 0.06; }
    else if (style == 4) { cw = 2.75; a = 0.24; b = 0.76; c = 0.2; d = 0.8; litP = 0.45; frame = vec3(0.82, 0.8, 0.75); frameW = 0.1; }
    else if (style == 5) { cw = 4.0; ch = 5.0; a = 0.22; b = 0.78; c = 0.14; d = 0.62; litP = 0.55; frame = wall * 1.2; frameW = 0.06; }
    else if (style == 6) { cw = 2.4; ch = 2.3; a = 0.2; b = 0.8; c = 0.18; d = 0.74; litP = 0.3; frame = wall * 0.75; frameW = 0.05; }
    else if (style == 8) { cw = 2.5; a = 0.04; b = 0.96; c = 0.2; d = 0.96; litP = 0.34; frame = vec3(0.6, 0.63, 0.68); frameW = 0.04; }
    else if (style == 9) { cw = 7.0; a = 0.04; b = 0.96; c = 0.36; d = 0.86; litP = 0.0; glassAmt = 0.0; }

    // weathering so walls never read as flat paint
    wall *= 0.9 + 0.2 * wnoise(vec2(u * 0.35, v * 0.12) + seed * 9.0);
    wall *= 0.72 + 0.28 * smoothstep(0.0, 9.0, v);
    vec3 face0 = wall;

    if (style == 7 || style == 11 || style == 12) {
      float row = floor(v / 1.6);
      float su = fract(u / 2.8 + 0.5 * mod(row, 2.0));
      float fw1 = fwidth(u / 2.8), fw2 = fwidth(v / 1.6);
      float joint = 1.0 - wspan(su, 0.02, 0.98, fw1) * wspan(fract(v / 1.6), 0.05, 0.95, fw2);
      wall *= 1.0 - 0.28 * joint * (1.0 - smoothstep(0.2, 0.6, fw2));
      if (style == 11) {
        float stripe = wspan(abs(fract(u / 3.0) - 0.5), 0.0, 0.07, fwidth(u / 3.0));
        wall = mix(wall, vec3(0.75, 0.52, 0.12), stripe);
        emis += vec3(1.0, 0.62, 0.15) * stripe * 0.7 * uNight;
      }
    } else if (style == 10) {
      // geodesic metal panels
      vec2 q = vec2(vBox.x, vBox.y);
      float seam = max(wspan(abs(q.x), 0.45, 0.6, fwidth(q.x)), wspan(abs(q.y), 0.45, 0.6, fwidth(q.y)));
      float diag = wspan(abs(abs(q.x) - abs(q.y)), 0.0, 0.03, fwidth(q.x) + fwidth(q.y));
      wall = mix(vec3(0.36, 0.39, 0.46), vec3(0.12, 0.13, 0.17), max(seam, diag * 0.7));
      vec3 city = mix(vec3(1.0, 0.2, 0.6), vec3(0.1, 0.7, 1.0), smoothstep(-0.6, 0.6, sin(R.x * 3.0 + R.z * 2.0)));
      city = mix(city, vec3(1.0, 0.7, 0.2), smoothstep(0.55, 0.95, sin(R.z * 5.0 - R.x)));
      float low = smoothstep(0.55, -0.1, R.y);
      emis += (skyRefl * 0.7 + city * low * 0.34 * uNight) * (1.0 - 0.8 * max(seam, diag * 0.7));
      emis += uSunColor * pow(max(dot(R, uSunDir), 0.0), 40.0) * 1.6;
      rough = 0.28;
    } else {
      float fu = fract(u / cw), fv = fract(v / ch);
      float du = fwidth(u / cw), dv = fwidth(v / ch);
      float far = smoothstep(0.22, 0.6, max(du, dv));
      float mx = wspan(fu, a, b, du), my = wspan(fv, c, d, dv);
      float ox = wspan(fu, a - frameW, b + frameW, du), oy = wspan(fv, c - frameW, d + frameW, dv);
      if (style == 5) {
        // arched top
        vec2 p = vec2((fu - 0.5) * cw, (fv - d) * ch);
        float rad = (b - a) * 0.5 * cw;
        float arch = p.y > 0.0 ? clamp((rad - length(p)) / max(du * cw, 1e-3) + 0.5, 0.0, 1.0) : 0.0;
        float archO = p.y > 0.0 ? clamp((rad + frameW * cw - length(p)) / max(du * cw, 1e-3) + 0.5, 0.0, 1.0) : 0.0;
        my = max(my, arch > 0.0 ? 1.0 : 0.0);
        mx = fv > d ? arch : mx;
        oy = max(oy, archO > 0.0 ? 1.0 : 0.0);
        ox = fv > d ? archO : ox;
      }
      float win = mix(mx * my, (b - a) * (d - c), far);
      float surround = mix(ox * oy, (b - a + 2.0 * frameW) * (d - c + 2.0 * frameW), far);

      vec2 id = vec2(floor(u / cw), floor(v / ch)) + floor(seed * 61.0);
      float r1 = wh(id), r2 = wh(id + 7.13), r3 = wh(id + 3.71);
      float lit = step(r1, litP);
      vec3 warm = r2 < 0.62 ? vec3(1.0, 0.6, 0.22) : (r2 < 0.82 ? vec3(1.0, 0.8, 0.46) : vec3(0.42, 0.68, 1.0));
      if (style == 2 && r2 > 0.9) warm = vec3(1.0, 0.25, 0.62);
      // blinds and room depth
      float blind = step(0.55, r3) * step(mix(c, d, 0.45 + 0.4 * r3), fv);
      float depth = 0.55 + 0.6 * smoothstep(c, d, fv) - blind * 0.35;
      vec3 litCol = warm * depth * (0.55 + 0.7 * r3);
      litCol = mix(litCol, vec3(1.0, 0.66, 0.3) * litP * 0.95, far);
      float litAmt = mix(lit, 1.0, far);

      if (style == 2) {
        float band = wspan(fv, 0.0, 0.07, dv);
        wall = mix(wall, vec3(0.62, 0.4, 0.1), band);
        emis += vec3(1.0, 0.55, 0.12) * band * 0.3 * uNight;
        float pil = wspan(abs(fract(u / (cw * 3.0)) - 0.5), 0.47, 0.5, du / 3.0);
        wall = mix(wall, wall * 1.6, pil);
      } else if (style == 3) {
        float row = floor(v / 0.42);
        float bk = wh(vec2(floor(u / 0.9 + 0.5 * mod(row, 2.0)), row));
        float bf = smoothstep(0.1, 0.4, fwidth(v / 0.42));
        wall *= mix(0.78 + 0.44 * bk, 1.0, bf);
        wall *= 1.0 - 0.25 * wspan(fract(v / 0.42), 0.0, 0.16, fwidth(v / 0.42)) * (1.0 - bf);
      } else if (style == 4) {
        float cl = fract(v / 0.55);
        float cf = smoothstep(0.15, 0.5, fwidth(v / 0.55));
        wall *= mix(0.84 + 0.24 * cl, 0.96, cf);
        float corner = wspan(abs(fract(u / 5.5) - 0.5), 0.45, 0.6, du * 0.5);
        wall = mix(wall, frame, corner);
        float belt = wspan(fv, 0.0, 0.07, dv);
        wall = mix(wall, frame * 0.95, belt);
      } else if (style == 8) {
        float band = wspan(fv, 0.0, 0.18, dv);
        wall = mix(wall, frame, band);
      } else if (style == 0) {
        float ledge = wspan(fv, 0.86, 1.0, dv);
        wall *= 1.0 + 0.35 * ledge;
        float fin = wspan(fu, 0.0, 0.07, du);
        wall *= 1.0 + 0.2 * fin;
      } else if (style == 5) {
        float belt = wspan(fv, 0.9, 1.0, dv);
        wall = mix(wall, wall * 1.5, belt);
      }

      wall = mix(wall, frame, max(surround - win, 0.0) * (style == 9 ? 0.0 : 1.0));
      // sill shadow just under each window
      wall *= 1.0 - 0.3 * wspan(fv, c - 0.11, c - frameW, dv) * ox * (1.0 - far);

      if (style == 9) {
        wall = mix(wall, vec3(0.012), win);
        float tube = wspan(fv, 0.76, 0.8, dv) * wspan(fract(u / 3.5), 0.2, 0.8, fwidth(u / 3.5));
        emis += vec3(0.75, 0.9, 1.0) * tube * uNight * 0.9 * (1.0 - far);
      } else {
        // dark glass with sky reflections, or a lit room behind it
        float broken = dmg > 0.3 && wh(id + 11.0) < dmg ? 1.0 : 0.0;
        vec3 refl = skyRefl * (0.16 + 0.75 * fres) * (0.8 + 0.4 * r2) * glassAmt;
        if (style == 1 || style == 8) refl = skyRefl * (0.32 + 0.6 * fres) * (0.85 + 0.3 * r2) * (wall + 0.55);
        float glint = pow(max(dot(R, uSunDir), 0.0), 90.0);
        vec3 pane = refl + uSunColor * glint * 2.2;
        vec3 light = litCol * uNight * 0.8 * lit;
        light = mix(light, litCol * uNight * 0.8, far);
        vec3 glassE = broken > 0.5 ? vec3(0.0) : pane * (1.0 - 0.75 * litAmt * lit * uNight) + light;
        emis += glassE * win;
        wall = mix(wall, broken > 0.5 ? vec3(0.006) : vec3(0.012, 0.018, 0.03), win);
        rough = mix(0.85, 0.22, win);
        float mull = wspan(abs(fu - (a + b) * 0.5), 0.0, 0.014, du) * my * (1.0 - far);
        if (style == 3 || style == 4 || style == 5) {
          wall = mix(wall, frame, mull);
          emis *= 1.0 - mull;
        }
      }

      if (style == 8 && seed > 0.999) {
        // the glowing crown of the tall round tower
        float wave = 0.5 + 0.5 * sin(u * 0.16 - uTime * 0.9 + v * 0.12);
        float wave2 = 0.5 + 0.5 * sin(u * 0.07 + uTime * 0.55 - v * 0.21);
        vec3 art = mix(vec3(1.0, 0.35, 0.12), vec3(0.95, 0.2, 0.55), wave);
        art = mix(art, vec3(0.35, 0.45, 1.0), wave2 * 0.7);
        float fin = wspan(fract(u / 1.25), 0.15, 0.85, fwidth(u / 1.25));
        emis = art * (0.35 + 1.0 * wave * wave2) * mix(fin, 0.7, far);
        wall = vec3(0.05);
      }
    }
    // street-level glow bouncing up the walls at night
    emis += face0 * vec3(1.0, 0.45, 0.65) * 0.16 * uNight * uNight * (1.0 - smoothstep(0.0, 16.0, v));
  }

  // fractures: jagged cell edges that spread and soot up as the block takes damage
  if (dmg > 0.01 && dmg < 0.999) {
    vec2 q = vec2(u, v) * 0.5 + seed * 13.0;
    q += (vec2(wnoise(q * 3.3), wnoise(q * 3.3 + 17.0)) - 0.5) * 0.42;
    vec2 ip = floor(q), fp = fract(q);
    float f1 = 8.0, f2 = 8.0;
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 o = vec2(float(i), float(j));
        vec2 pt = o + vec2(wh(ip + o), wh(ip + o + 31.7)) - fp;
        float d = dot(pt, pt);
        if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
      }
    }
    float edge = sqrt(f2) - sqrt(f1);
    float fw = fwidth(q.x) + fwidth(q.y);
    float spread = smoothstep(1.05 - dmg * 1.25, 1.3 - dmg * 1.25, wnoise(q * 0.4 + 5.0));
    float cr = (1.0 - smoothstep(0.015, 0.06 + fw, edge)) * spread * clamp(1.3 - fw, 0.0, 1.0);
    float soot = spread * dmg;
    wall = mix(wall, vec3(0.2, 0.17, 0.14) * (0.7 + 0.6 * wnoise(q * 1.7)), soot * 0.55);
    wall = mix(wall, vec3(0.025, 0.018, 0.015), cr * 0.9);
    emis *= (1.0 - 0.6 * soot) * (1.0 - cr);
  }
  if (dmg >= 0.999) {
    float n = wnoise(vec2(u, v) * 0.6 + seed);
    wall = mix(wall, vec3(0.2, 0.17, 0.15), 0.4 + 0.3 * n) * 0.95;
    emis *= 0.04;
    rough = 0.95;
  }

  diffuseColor.rgb = wall;
  roughnessFactor = rough;
  totalEmissiveRadiance += emis;
}
`;

export function facadeMaterial(U) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0.04 });
  m.onBeforeCompile = (sh) => {
    for (const k of ['uParts', 'uTime', 'uNight', 'uSkyTop', 'uSkyHor', 'uSunDir', 'uSunColor']) sh.uniforms[k] = U[k];
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${VPARS}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${VNORMAL}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VPOS}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${VWORLD}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${FPARS}`)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vFade > 0.001 && wDither() < vFade) discard;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${FMAIN}`);
  };
  m.customProgramCacheKey = () => 'world-facade-1';
  return m;
}
