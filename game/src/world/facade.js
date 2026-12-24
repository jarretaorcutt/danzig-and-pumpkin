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
uniform float uWet;
uniform float uSnow;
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
// slope of the bevelled edges of a raised tile (f runs 0..1 across it, w = bevel width)
float wbev(float f, float w, float fw) {
  return (max(0.0, 1.0 - (1.0 - f) / w) - max(0.0, 1.0 - f / w)) * clamp(1.6 - fw / w, 0.0, 1.0);
}
// window opening, optionally with a round top. e: extra border, cs: cell size in metres
float wopen(vec2 f, vec4 r, float e, vec2 cs, vec2 fw, bool arched) {
  float m = wspan(f.x, r.x - e, r.y + e, fw.x) * wspan(f.y, r.z - e, r.w + (arched ? 0.0 : e), fw.y);
  if (arched) {
    vec2 p = vec2((f.x - 0.5) * cs.x, (f.y - r.w) * cs.y);
    float rad = ((r.y - r.x) * 0.5 + e) * cs.x;
    if (p.y > 0.0) m = clamp((rad - length(p)) / max(fw.x * cs.x, 1e-3) + 0.5, 0.0, 1.0);
  }
  return m;
}
// what colour somebody left the lights on in
vec3 wlamp(float r, bool party) {
  if (party && r > 0.78) return r > 0.9 ? vec3(1.0, 0.2, 0.62) : vec3(0.55, 0.28, 1.0);
  if (r < 0.4) return vec3(1.0, 0.56, 0.2);
  if (r < 0.64) return vec3(1.0, 0.75, 0.44);
  if (r < 0.78) return vec3(0.68, 0.86, 1.0);
  if (r < 0.87) return vec3(0.22, 0.46, 1.0);
  if (r < 0.92) return vec3(0.25, 0.95, 0.78);
  return vec3(1.0, 0.3, 0.14);
}
#if WQ > 0
// Interior mapping: follow the view ray into a room behind the wall.
// p: entry point (z = 0 at the glass), d: ray, dim: room size, h: two random numbers.
// Returns the surface colour; lum = ceiling light reaching it, glow = things that shine by themselves.
vec3 wroom(vec3 p, vec3 d, vec3 dim, vec2 h, out float lum, out float glow, out float dist) {
  d.x = abs(d.x) < 1e-3 ? 1e-3 : d.x;
  d.y = abs(d.y) < 1e-3 ? 1e-3 : d.y;
  d.z = max(d.z, 0.02);
  vec3 t3 = (step(0.0, d) * dim - p) / d;
  float t = min(min(t3.x, t3.y), t3.z);
  vec3 q = p + d * t;
  vec3 paint = mix(vec3(0.66, 0.54, 0.43), 0.55 + 0.4 * cos(6.283 * (h.x + vec3(0.0, 0.33, 0.67))), 0.36);
  vec3 c;
  glow = 0.0;
  if (t3.z <= t) {
    c = paint * (q.y < 0.95 ? 0.62 : 1.0);
    vec2 a = abs(vec2(q.x - dim.x * (0.25 + 0.5 * h.y), q.y - 2.25)) - vec2(0.55, 0.42);
    float m = max(a.x, a.y);
    if (m < 0.0) c = m > -0.08 ? vec3(0.12, 0.08, 0.05) : 0.5 + 0.5 * cos(6.283 * (h.y * 3.0 + vec3(0.1, 0.4, 0.6) + q.y * 0.35));
    if (h.x > 0.45 && abs(q.x - dim.x * 0.86) < 0.5 && q.y < 2.5) c = vec3(0.2, 0.12, 0.07);
  } else if (t3.y <= t) {
    if (d.y > 0.0) {
      c = vec3(0.8, 0.78, 0.74);
      vec2 a = abs(q.xz - dim.xz * vec2(0.5, 0.42)) - vec2(dim.x * 0.24, 0.28);
      glow = max(a.x, a.y) < 0.0 ? 1.7 : 0.0;
    } else {
      c = mix(vec3(0.32, 0.18, 0.09), vec3(0.2, 0.2, 0.24), step(0.5, h.x)) * (0.85 + 0.3 * step(0.5, fract(q.x * 0.9)));
      if (length((q.xz - dim.xz * 0.5) * vec2(0.8, 1.0)) < 1.1) c = paint.brg * 0.7;
    }
  } else c = paint * (0.72 + 0.12 * step(0.95, q.y));
  // one layer of furniture standing in the middle of the room
  float zf = dim.z * (0.4 + 0.3 * h.y), tf = (zf - p.z) / d.z;
  if (tf > 0.0 && tf < t) {
    vec2 f = p.xy + d.xy * tf;
    float k = fract(h.x * 7.3 + h.y * 3.1);
    vec3 fc = mix(vec3(0.3, 0.13, 0.08), 0.35 + 0.3 * cos(6.283 * (k + vec3(0.0, 0.3, 0.6))), 0.6);
    bool hit = false;
    float x = f.x - dim.x * (0.15 + 0.3 * k);
    if (h.y < 0.36) {                       // sofa with cushions
      hit = x > 0.0 && x < 1.9 && f.y < (x < 0.25 || x > 1.65 ? 0.85 : 1.15);
      if (hit && f.y > 0.55 && abs(fract(x * 1.45 - 0.35) - 0.5) < 0.34) fc *= 1.5;
    } else if (h.y < 0.6) {                 // shelves of books
      hit = x > 0.0 && x < 1.35 && f.y < 2.6;
      if (hit && fract(f.y * 1.6) > 0.16) fc = 0.4 + 0.35 * cos(6.283 * (wh(floor(vec2(f.x * 7.0, f.y * 1.6))) + vec3(0.0, 0.33, 0.67)));
    } else if (h.y < 0.82) {                // desk with a screen
      hit = x > 0.0 && x < 1.9 && f.y < 0.95 && (f.y > 0.82 || x < 0.12 || x > 1.78);
      if (x > 0.5 && x < 1.35 && f.y > 1.05 && f.y < 1.6) { hit = true; fc = vec3(0.3, 0.6, 0.9); glow = 0.9; }
    } else {                                // potted plant
      vec2 b = f - vec2(dim.x * (0.15 + 0.3 * k) + 0.6, 1.25);
      hit = (abs(b.x) < 0.24 && f.y < 0.55) || length(b * vec2(1.15, 0.9)) < 0.62 + 0.16 * sin(atan(b.y, b.x + 1e-4) * 9.0);
      if (f.y > 0.55) fc = vec3(0.07, 0.24, 0.09);
    }
    if (abs(f.x - dim.x * 0.8) < 0.04 && f.y < 1.7) { hit = true; fc = vec3(0.1); }
    if (abs(f.x - dim.x * 0.8) < 0.3 - (f.y - 1.7) * 0.25 && f.y > 1.65 && f.y < 2.15) { hit = true; fc = vec3(1.0, 0.8, 0.55); glow = 1.1; }
    if (hit) { q = vec3(f, zf); c = fc; t = tf; if (fc.r < 0.95 && fc.b < 0.85) glow = 0.0; }
  }
  vec3 l = q - vec3(dim.x * 0.5, dim.y - 0.3, dim.z * 0.42);
  // light fall-off and darkened corners
  vec3 e = min(q, dim - q);
  float ao = min(min(max(e.x, e.y), max(e.y, e.z)), max(e.x, e.z));
  lum = (0.22 + 1.25 / (1.0 + dot(l, l) * 0.2)) * (0.6 + 0.4 * smoothstep(0.0, 0.7, ao));
  dist = t * length(d);
  return c;
}
#endif
#if WQ > 1
// The other side of the street, mirrored in the glass. q: metres on an imaginary plane, fw: pixel footprint
vec4 wcity(vec2 q, float fw) {
  float col = floor(q.x / 12.0), f = fract(q.x / 12.0);
  float h = 10.0 + 46.0 * wh(vec2(col, 3.7));
  h -= (f < 0.2 || f > 0.75) ? 6.0 * wh(vec2(col, 9.1)) : 0.0;
  float m = clamp((h - q.y) / max(fw, 0.4) + 0.5, 0.0, 1.0);
  vec2 g = q / vec2(2.4, 3.3), id = floor(g), a = abs(fract(g) - 0.5);
  float w = step(a.x, 0.3) * step(a.y, 0.28) * step(0.56, wh(id + 5.0));
  w = mix(w, 0.15, smoothstep(0.5, 1.6, fw));
  vec3 c = mix(vec3(0.035, 0.03, 0.06), wlamp(wh(id + 2.0), false) * 0.8 * uNight, w);
  // shop fronts and traffic at the bottom
  c += mix(vec3(1.0, 0.25, 0.55), vec3(1.0, 0.65, 0.25), wh(vec2(col, 1.0))) * uNight * 0.5 * smoothstep(9.0, 1.0, abs(q.y - 3.0));
  return vec4(c, m);
}
#endif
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

  // frame of the wall: T along u, B up, and the view ray written in it (z points into the building)
  vec3 T = cross(vec3(0.0, 1.0, 0.0), wn) * (face == 4 || face == 1 ? 1.0 : -1.0);
  T = dot(T, T) > 1e-4 ? normalize(T) : vec3(1.0, 0.0, 0.0);
  vec3 B = cross(wn, T) * (face == 4 || face == 1 ? 1.0 : -1.0);
  vec3 Vt = vec3(dot(V, T), dot(V, B), max(-dot(V, wn), 0.08));
  vec2 nt = vec2(0.0);              // bump slope, added to the normal at the end
  vec2 fuv = fwidth(vec2(u, v));    // metres per pixel
  float px1 = max(fuv.x, fuv.y);
  float snow = 0.0;

  if (!outside && face != 3) {
    // --- torn-open interior: floor slabs, columns, wrecked rooms lit by fire and emergency lamps
    float n = wnoise(vec2(u, v) * 0.9);
    wall = vec3(0.075, 0.062, 0.058) * (0.7 + 0.8 * n);
    float fy = fract((v - 0.15) / 4.5);
    float fx = fract(u / 5.2);
    if (face == 2) {
      wall = vec3(0.19, 0.17, 0.155) * (0.6 + 0.8 * wnoise(vec2(u, v) * 1.7));
      snow = 0.5;
    } else {
      vec2 rid = floor(vec2(u / 5.2, (v - 0.15) / 4.5)) + floor(seed * 37.0);
      float room = wh(rid + 0.7), rk = wh(rid + 3.1);
      if (fy < 0.13) {
        wall = vec3(0.36, 0.32, 0.28) * (0.7 + 0.6 * wnoise(vec2(u, v) * 4.0));
        wall = mix(wall, vec3(0.2, 0.11, 0.06), wspan(fy, 0.115, 0.14, fuv.y / 4.5));
        nt = vec2(wnoise(vec2(u, v) * 3.0) - 0.5, wnoise(vec2(u, v) * 3.0 + 9.0) - 0.5) * 1.2;
      } else if (fx < 0.07) wall = vec3(0.2, 0.18, 0.17) * (0.7 + 0.6 * n);
      else {
        float flick = 0.65 + 0.35 * sin(uTime * 11.0 + room * 40.0) * sin(uTime * 7.3 + rk * 20.0);
        float fire = step(0.72, room) * smoothstep(0.42, 0.95, wnoise(vec2(u * 0.9, v * 0.7 - uTime * 2.6)) + (0.42 - fy) * 0.6);
        vec3 lampC = room > 0.72 ? vec3(1.0, 0.36, 0.08) * (0.75 * flick)
                   : rk > 0.72 ? vec3(1.0, 0.07, 0.04) * (0.18 + 0.7 * pow(0.5 + 0.5 * sin(uTime * 3.4 + room * 30.0), 3.0))
                   : rk > 0.6 ? vec3(0.6, 0.8, 1.0) * 0.6 * step(0.5, wh(vec2(floor(uTime * 9.0), room))) : vec3(0.05, 0.04, 0.05);
#if WQ > 0
        float lum, gl, dist;
        vec3 rc = wroom(vec3((fx - 0.07) * 5.2, (fy - 0.13) * 4.5, 0.0), Vt, vec3(4.84, 3.92, 5.5), vec2(room, rk), lum, gl, dist);
        rc *= 0.35 + 0.65 * n;
        wall = rc * 0.42 * exp(-dist * 0.2);
        emis += rc * lampC * lum * (0.35 + 0.65 * uNight);
#else
        wall *= 0.6 + room * 0.9;
        emis += lampC * 0.2 * uNight * (1.0 - fy);
#endif
        emis += mix(vec3(1.0, 0.22, 0.03), vec3(1.5, 0.85, 0.3), fire) * fire * 0.95;
      }
      float rebar = wspan(fract(u * 0.9 + n * 0.4), 0.0, 0.08, fuv.x * 0.9) * step(fy, 0.24) * step(0.13, fy);
      wall = mix(wall, vec3(0.22, 0.08, 0.03), rebar);
      emis *= 1.0 - rebar;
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
    rough = mix(0.95, 0.25 + 0.5 * smoothstep(0.35, 0.65, wnoise(vec2(u, v) * 0.22)), uWet);
    wall *= 1.0 - 0.4 * uWet;
#if WQ > 0
    nt = vec2(wnoise(vec2(u, v) * 2.3 + 0.35) - g, wnoise(vec2(u, v) * 2.3 + vec2(7.0, 0.35)) - 0.5) * 0.35 * (1.0 - edge) * smoothstep(0.5, 0.1, px1);
#endif
    snow = style == 12 ? 0.55 : 1.0;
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

    // weathering: blotches, rain streaks that run down the wall, grime near the pavement
    wall *= 0.88 + 0.24 * wnoise(vec2(u * 0.35, v * 0.12) + seed * 9.0);
    float streak = wnoise(vec2(u * 2.1 + seed * 5.0, v * 0.09)) * wnoise(vec2(u * 0.6, v * 0.05 + 3.0));
    streak = smoothstep(0.22, 0.62, streak) * smoothstep(1.2, 0.3, fuv.x);
    if (style != 1 && style != 8) wall *= 1.0 - 0.34 * streak;
    wall *= 0.62 + 0.38 * smoothstep(0.0, 9.0, v);
    wall *= 1.0 - 0.38 * uWet * (0.6 + 0.4 * streak);
    rough = mix(0.85, 0.42, uWet * (0.55 + 0.45 * streak));
    float wallRough = rough;
    vec3 face0 = wall;
#if WQ > 1
    // plaster and concrete grain
    if (px1 < 0.16 && style != 1 && style != 8 && style != 10) {
      vec2 gp = vec2(u, v) * 2.6;
      float g0 = wnoise(gp);
      nt += vec2(g0 - wnoise(gp + vec2(0.3, 0.0)), g0 - wnoise(gp + vec2(0.0, 0.3))) * 0.9 * smoothstep(0.16, 0.05, px1);
    }
#endif

    if (style == 7 || style == 11 || style == 12) {
      float row = floor(v / 1.6);
      float su = fract(u / 2.8 + 0.5 * mod(row, 2.0));
      float fw1 = fwidth(u / 2.8), fw2 = fwidth(v / 1.6);
      float joint = 1.0 - wspan(su, 0.02, 0.98, fw1) * wspan(fract(v / 1.6), 0.05, 0.95, fw2);
      wall *= 1.0 - 0.38 * joint * (1.0 - smoothstep(0.2, 0.6, fw2));
      wall *= mix(0.86 + 0.28 * wh(vec2(floor(u / 2.8 + 0.5 * mod(row, 2.0)), row)), 1.0, smoothstep(0.2, 0.6, fw2));
      nt += vec2(wbev(su, 0.07, fw1), wbev(fract(v / 1.6), 0.12, fw2)) * 0.75;
      if (style == 11) {
        float stripe = wspan(abs(fract(u / 3.0) - 0.5), 0.0, 0.07, fwidth(u / 3.0));
        wall = mix(wall, vec3(0.75, 0.52, 0.12), stripe);
        emis += vec3(1.0, 0.62, 0.15) * stripe * 0.7 * uNight;
      }
    } else if (style == 10) {
      // geodesic metal panels
      vec2 q = vec2(vBox.x, vBox.y);
      nt = (vec2(wh(floor(q * 2.0 + seed * 40.0)), wh(floor(q * 2.0 + seed * 71.0))) - 0.5) * 0.12;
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
      vec2 cs = vec2(cw, ch);
      float fu = fract(u / cw), fv = fract(v / ch);
      float du = fuv.x / cw, dv = fuv.y / ch;
      float far = smoothstep(0.22, 0.6, max(du, dv));
      bool arched = style == 5;
      vec4 op = vec4(a, b, c, d);
      vec2 f2 = vec2(fu, fv), fw2 = vec2(du, dv);
      float area = (b - a) * (d - c);
      float win = mix(wopen(f2, op, 0.0, cs, fw2, arched), area, far);
      float surround = mix(wopen(f2, op, frameW, cs, fw2, arched), area + 2.0 * frameW * (b - a + d - c), far);
      // the pane sits back in the wall, so it slides behind its frame as the camera moves
      vec2 g2 = f2;
      float pane = win;
#if WQ > 0
      float recess = (style == 1 || style == 8 ? 0.16 : style == 3 ? 0.55 : 0.42) * (1.0 - smoothstep(0.05, 0.2, max(du, dv)));
      if (style != 9 && recess > 0.0) {
        g2 += Vt.xy / max(Vt.z, 0.2) * recess / cs;
        pane = win * wopen(g2, op, 0.0, cs, fw2, arched);
      }
#endif

      vec2 id = floor(vec2(u, v) / cs) + floor(seed * 61.0);
      // neighbouring windows often belong to one room
      float span = style == 1 ? 3.0 : (style == 8 || style == 0 || style == 2) ? 2.0 : 1.0;
      vec2 rid = vec2(floor(floor(u / cw) / span), floor(v / ch)) + floor(seed * 61.0);
      float r1 = wh(rid + 0.37), r2 = wh(rid + 7.13), r3 = wh(rid + 3.71), r4 = wh(id + 1.9);
      // a few people keep switching their lights on and off
      if (r2 > 0.86) r1 = fract(r1 + wh(vec2(floor(uTime * 0.09 + r3 * 9.0), r3)));
      float lit = step(r1, litP);
      vec3 lampC = wlamp(fract(r2 * 5.7 + r1), style == 2);
      float dim = 0.55 + 0.75 * r3;
      if (lampC.b > 0.95 && lampC.r < 0.3) dim *= 0.75 + 0.25 * sin(uTime * 6.0 + r3 * 50.0) * sin(uTime * 2.3 + r1 * 30.0); // television

      if (style == 2) {
        float band = wspan(fv, 0.0, 0.07, dv);
        wall = mix(wall, vec3(0.62, 0.4, 0.1), band);
        emis += vec3(1.0, 0.55, 0.12) * band * 0.3 * uNight;
        float pf = abs(fract(u / (cw * 3.0)) - 0.5);
        float pil = wspan(pf, 0.47, 0.6, du / 3.0);
        wall = mix(wall, wall * 1.7, pil);
        nt.y += wbev(clamp(fv / 0.07, 0.0, 1.0), 0.4, dv / 0.07);
      } else if (style == 3) {
        float row = floor(v / 0.42), bu = u / 0.9 + 0.5 * mod(row, 2.0);
        float bk = wh(vec2(floor(bu), row));
        float bw = fuv.y / 0.42, bf = smoothstep(0.1, 0.5, bw);
        wall *= mix(0.68 + 0.6 * bk, 1.0, bf);
        float mortar = max(wspan(fract(v / 0.42), -0.1, 0.13, bw), wspan(fract(bu), -0.1, 0.06, fuv.x / 0.9)) * (1.0 - bf);
        wall = mix(wall, vec3(0.3, 0.27, 0.25) * (0.5 + 0.5 * smoothstep(0.0, 9.0, v)), mortar * 0.6);
        nt += vec2(wbev(fract(bu), 0.12, fuv.x / 0.9), wbev(fract(v / 0.42), 0.26, bw)) * 0.7 + (bk - 0.5) * 0.16 * (1.0 - bf);
      } else if (style == 4) {
        float cl = fract(v / 0.55), clw = fuv.y / 0.55;
        float cf = smoothstep(0.15, 0.5, clw);
        wall *= mix(0.8 + 0.28 * smoothstep(0.0, 0.5, cl), 0.96, cf);
        wall *= 1.0 - 0.45 * wspan(cl, 0.86, 1.1, clw) * (1.0 - cf);
        nt.y -= 0.3 * (1.0 - cf);
        float corner = wspan(abs(fract(u / 5.5) - 0.5), 0.45, 0.6, du * 0.5);
        wall = mix(wall, frame, corner);
        float belt = wspan(fv, 0.0, 0.07, dv);
        wall = mix(wall, frame * 0.95, belt);
        snow = max(snow, belt * 0.7);
      } else if (style == 8) {
        float band = wspan(fv, 0.0, 0.18, dv);
        wall = mix(wall, frame, band);
        nt.y += wbev(clamp(fv / 0.18, 0.0, 1.0), 0.35, dv / 0.18);
      } else if (style == 0) {
        float ledge = wspan(fv, 0.86, 1.0, dv);
        wall *= 1.0 + 0.35 * ledge;
        wall *= 1.0 - 0.35 * wspan(fv, 0.8, 0.86, dv) * (1.0 - far);
        float fin = wspan(fu, 0.0, 0.07, du);
        wall *= 1.0 + 0.2 * fin;
        nt += vec2(wbev(fu, 0.09, du), wbev(fract(fv - 0.86), 0.05, dv)) * 0.8;
      } else if (style == 5) {
        float belt = wspan(fv, 0.9, 1.0, dv);
        wall = mix(wall, wall * 1.5, belt);
        nt.y += wbev(clamp((fv - 0.9) * 10.0, 0.0, 1.0), 0.35, dv * 10.0) * 0.8;
        snow = max(snow, wspan(fv, 0.97, 1.0, dv) * 0.8);
      } else if (style == 6) {
        nt += vec2(wbev(fu, 0.06, du), wbev(fv, 0.06, dv)) * 0.9;
        wall *= 1.0 - 0.3 * (1.0 - wspan(fu, 0.02, 0.98, du) * wspan(fv, 0.02, 0.98, dv)) * (1.0 - far);
      }

      if (style != 9) {
        float rim = max(surround - win, 0.0);
        wall = mix(wall, frame, rim);
        // rounded frame edges catch the light
        nt.x += (wspan(fu, b, b + frameW, du) - wspan(fu, a - frameW, a, du)) * rim * 0.6 * (1.0 - far);
        nt.y += (wspan(fv, d, d + frameW, dv) - wspan(fv, c - frameW, c, dv)) * rim * 0.6 * (1.0 - far);
      }
      // soft shadow just under each window sill and round the opening
      wall *= 1.0 - 0.42 * wspan(fv, c - 0.13, c - frameW, dv) * step(a - frameW, fu) * step(fu, b + frameW) * (1.0 - far);
      snow = max(snow, wspan(fv, c - frameW, c + 0.02 + 0.05 * wnoise(vec2(u * 1.7, id.y)), dv) * step(a - frameW, fu) * step(fu, b + frameW));

      if (style == 9) {
        wall = mix(wall, vec3(0.012), win);
        float tube = wspan(fv, 0.76, 0.8, dv) * wspan(fract(u / 3.5), 0.2, 0.8, fuv.x / 3.5);
        emis += vec3(0.75, 0.9, 1.0) * tube * uNight * 0.9 * (1.0 - far);
      } else {
        // --- the reveal: the thickness of the wall seen past the edge of the pane
        float reveal = max(win - pane, 0.0);
        if (reveal > 0.0) {
          vec3 rv = mix(face0, frame, 0.35) * (g2.y > d ? 0.28 : g2.y < c ? 0.95 : 0.5);
          wall = mix(wall, rv, reveal);
          nt += reveal * (g2.y < c ? vec2(0.0, 1.4) : g2.y > d ? vec2(0.0, -1.0) : vec2(g2.x < a ? 1.2 : -1.2, 0.0));
        }
        // --- glass: sky, sun and the street mirrored in slightly crooked panes, over a room with depth
        float broken = dmg > 0.3 && wh(id + 11.0) < dmg ? 1.0 : 0.0;
        vec2 tilt = vec2(wh(id + 21.0), wh(id + 33.0)) - 0.5;
        vec3 Rg = normalize(R + (T * tilt.x + B * tilt.y) * 0.09 * (1.0 - far));
        vec3 mir = Rg.y > 0.0 ? mix(uSkyHor, uSkyTop, smoothstep(0.0, 0.6, Rg.y)) : uSkyHor * mix(0.45, 0.08, smoothstep(0.0, 0.35, -Rg.y));
#if WQ > 1
        float reach = 46.0 / Vt.z;
        vec4 town = wcity(vec2(u, vWPos.y) + (Vt.xy + tilt * 0.09) * reach, px1 * (1.0 + 46.0 / max(length(vWPos - cameraPosition), 1.0)) / Vt.z);
        mir = mix(mir, town.rgb + uSkyHor * 0.1, town.a * 0.9 * (1.0 - far * 0.6));
#endif
        bool curtainWall = style == 1 || style == 8;
        vec3 refl = mir * (curtainWall ? 0.42 + 0.58 * fres : mix(0.42, 0.18, uNight) + 0.75 * fres) * (0.85 + 0.3 * r4);
        if (curtainWall) refl *= wall + 0.6;
        float glint = pow(max(dot(Rg, uSunDir), 0.0), 140.0);
        refl += uSunColor * glint * 1.5;
        // cheap room: brighter towards the ceiling. This is also what the raymarched one fades to
        float inside = 0.4 + 0.62 * smoothstep(c, d, g2.y);
        vec3 light = lampC * dim * inside * lit;
        light = mix(light, vec3(1.0, 0.68, 0.38) * litP * 0.55, far);
        vec3 dark = vec3(0.012, 0.016, 0.026);
#if WQ > 0
        float near = 1.0 - smoothstep(0.045, 0.13, max(du, dv));
        if (near > 0.0 && pane > 0.0 && (lit > 0.5 || broken > 0.5 || uNight < 0.8)) {
          float lum, gl, dist;
          vec3 dimR = vec3(cw * span, ch, 4.2 + 2.0 * r3);
          vec3 p0 = vec3(mod(floor(u / cw), span) * cw + g2.x * cw, max(g2.y * ch - 0.35, 0.02), 0.0);
          p0.xy = clamp(p0.xy, vec2(0.0), dimR.xy);
          vec3 rc = wroom(p0, Vt, dimR, vec2(r3, fract(r2 * 9.1 + r1 * 3.0)), lum, gl, dist);
          vec3 rl = (broken > 0.5 ? vec3(1.0, 0.3, 0.07) * (0.55 + 0.3 * sin(uTime * 9.0 + r4 * 40.0)) * step(0.55, r4) : lampC * dim * lit);
          light = mix(light, (rc * lum * 1.9 + gl * 1.2) * rl, near);
          dark += rc * 0.05 * near * (1.0 - 0.7 * uNight);
        }
#endif
        // curtains and blinds just behind the glass
        float gu = (g2.x - a) / (b - a), gv = (g2.y - c) / (d - c);
        float draw = r4 > 0.52 ? 0.0 : 0.1 + 0.55 * r4;
        float hang = r4 < 0.3 ? 1.0 - wspan(gu, draw, 1.0 - draw, du / (b - a))
                   : r4 < 0.52 ? smoothstep(0.0, 0.02 + dv, gv - (1.55 - 2.0 * r4)) : 0.0;
        hang *= 1.0 - far;
        float fold = r4 < 0.3 ? 0.72 + 0.28 * sin(gu * 60.0) * (1.0 - smoothstep(0.02, 0.08, du)) : 0.7 + 0.3 * step(0.3, fract(gv * 16.0)) * (1.0 - smoothstep(0.02, 0.06, dv));
        light = mix(light, light * 0.25 + lampC * dim * lit * 0.34 * fold, hang * (1.0 - broken));
        dark = mix(dark, vec3(0.1, 0.085, 0.075) * fold, hang * 0.7);
        // a shadow from the lintel falls across the top of the pane
        float lintel = 0.45 + 0.55 * smoothstep(0.0, 0.16, d - g2.y + (arched ? 0.2 : 0.0));

        float litAmt = mix(lit, litP, far);
        vec3 glassE = refl * lintel * (1.0 - 0.62 * litAmt * uNight) * glassAmt + light * uNight * 0.98;
        if (broken > 0.5) glassE = light * uNight + refl * step(0.66, wnoise(vec2(u, v) * 2.3 + seed * 20.0));
        emis += glassE * pane;
        wall = mix(wall, dark, pane);
        rough = mix(rough, 0.12, pane);
        nt = mix(nt, tilt * 0.05, pane);
        if (!curtainWall) {
          float mull = max(wspan(abs(g2.x - (a + b) * 0.5), -1.0, 0.014, du), style == 3 || style == 4 ? wspan(abs(g2.y - (c + d) * 0.5), -1.0, 0.012, dv) : 0.0);
          mull *= pane * (1.0 - far) * (style == 6 ? 0.0 : 1.0);
          wall = mix(wall, frame * 0.8, mull);
          emis *= 1.0 - mull;
          rough = mix(rough, 0.7, mull);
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
    // snow blown against the foot of the wall
    snow = max(snow, smoothstep(1.6, 0.2, v - 1.4 * wnoise(vec2(u * 0.5, seed * 9.0))) * 0.9);
  }
  snow *= uSnow * (1.0 - step(0.999, dmg));
  if (snow > 0.0) {
    float sn = wnoise(vec2(u, v) * 0.7 + 3.0);
    wall = mix(wall, vec3(0.72, 0.79, 0.92) * (0.86 + 0.2 * sn), snow);
    emis *= 1.0 - snow;
    emis += vec3(0.05, 0.07, 0.12) * snow * uNight;
    rough = mix(rough, 0.8, snow);
    nt *= 1.0 - 0.7 * snow;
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
    // embers deep in the widest cracks
    emis += vec3(1.0, 0.3, 0.05) * cr * smoothstep(0.35, 0.9, dmg) * smoothstep(0.45, 0.8, wnoise(q * 0.7 + uTime * 0.35)) * 0.9;
  }
  if (dmg >= 0.999) {
    float n = wnoise(vec2(u, v) * 0.6 + seed);
    wall = mix(wall, vec3(0.2, 0.17, 0.15), 0.4 + 0.3 * n) * 0.95;
    emis *= 0.04;
    emis += vec3(1.0, 0.26, 0.04) * smoothstep(0.7, 0.92, wnoise(vec2(u, v) * 1.3 + seed * 30.0)) * (0.35 + 0.2 * sin(uTime * 2.0 + seed * 40.0));
    nt = vec2(n - 0.5, wnoise(vec2(u, v) * 0.6 + seed + 5.0) - 0.5) * 0.8;
    rough = 0.95;
  }

  diffuseColor.rgb = wall;
  roughnessFactor = rough;
  totalEmissiveRadiance += emis;
#if WQ > 0
  if (face != 3 && dot(nt, nt) > 1e-6) {
    vec3 up = face == 2 ? vec3(0.0, 0.0, 1.0) : B;
    vec3 bn = normalize(wn + (face == 2 ? vec3(1.0, 0.0, 0.0) : T) * nt.x + up * nt.y);
    normal = normalize((viewMatrix * vec4(bn, 0.0)).xyz);
  }
#endif
}
`;

const LEVEL = { low: 0, medium: 1, high: 2 };

/** quality: 'low' skips rooms, recesses and bumps; 'medium' has no mirrored street. May also be set later with setQuality. */
export function facadeMaterial(U, quality = U.uQuality?.value ?? 'high') {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0.04 });
  m.defines.WQ = 2;
  m.setQuality = (q) => { m.defines.WQ = typeof q === 'number' ? q : LEVEL[q] ?? 2; m.needsUpdate = true; };
  m.setQuality(quality);
  const none = { value: 0 };
  m.onBeforeCompile = (sh) => {
    for (const k of ['uParts', 'uTime', 'uNight', 'uSkyTop', 'uSkyHor', 'uSunDir', 'uSunColor', 'uWet', 'uSnow']) sh.uniforms[k] = U[k] ?? none;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${VPARS}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${VNORMAL}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VPOS}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${VWORLD}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${FPARS}`)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vFade > 0.001 && wDither() < vFade) discard;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${FMAIN}`)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(0.8));');
  };
  m.customProgramCacheKey = () => 'world-facade-2';
  return m;
}
