// Street-level painting (roads, crossings, plazas, neon spill), the terrain mesh and the ground material.
import * as THREE from 'three';
import { makeCanvas, canvasTexture, rng } from './util.js';
import { detailTexture, mirrorFor, MIRROR_GLSL } from './water.js';

export { waterMaterial, waterMesh } from './water.js';

export const GROUND_EXTENT = 320;

// what a painted colour is made of: red = asphalt or packed road, green = soft (grass, river bed), blue = ice
const KIND = {
  '#15141a': '#f00', '#16151b': '#f00', '#232129': '#b00', '#2a2730': '#f00',
  '#413a40': '#f00', '#423b41': '#f00', '#4a4248': '#f00',
  '#7486aa': '#f00', '#8c9cc0': '#009', '#dfe9fb': '#007', '#5f9cc4': '#00f', '#74b2d6': '#00f', '#9db0d2': '#003',
  '#10130f': '#0f0',
};
function kindOf(color) {
  if (KIND[color]) return KIND[color];
  if (color[0] !== '#' || color.length !== 7) return null;
  const v = parseInt(color.slice(1), 16), r = v >> 16, g = (v >> 8) & 255, b = v & 255;
  return g > r * 1.1 && g > b * 1.1 ? '#0f0' : '#000';
}

/** Paints in world metres onto a colour canvas and a night-light (emissive) canvas. */
export class GroundPainter {
  constructor(size = 3072, lightSize = 1024, extent = GROUND_EXTENT) {
    this.E = extent;
    this.size = size;
    this.lightSize = lightSize;
    [this.canvas, this.g] = makeCanvas(size, size);
    [this.lightCanvas, this.l] = makeCanvas(lightSize, lightSize);
    [this.kindCanvas, this.s] = makeCanvas(lightSize, lightSize);
    this.wear = rng(77);
    this.k = size / (extent * 2);
    this.lk = lightSize / (extent * 2);
    this.l.fillStyle = '#000';
    this.l.fillRect(0, 0, lightSize, lightSize);
    this.rand = rng(555);
    this.glows = [];
  }

  X(x) { return (x + this.E) * this.k; }
  Z(z) { return (z + this.E) * this.k; }

  rect(x0, z0, x1, z1, fill) {
    const g = this.g;
    g.fillStyle = fill;
    g.fillRect(this.X(x0), this.Z(z0), (x1 - x0) * this.k, (z1 - z0) * this.k);
    const kind = kindOf(fill), q = this.lk;
    if (!kind) return;
    this.s.fillStyle = kind;
    this.s.fillRect((x0 + this.E) * q, (z0 + this.E) * q, (x1 - x0) * q, (z1 - z0) * q);
  }

  circle(x, z, r, fill) {
    const g = this.g;
    g.fillStyle = fill;
    g.beginPath();
    g.arc(this.X(x), this.Z(z), r * this.k, 0, Math.PI * 2);
    g.fill();
    const kind = kindOf(fill);
    if (!kind) return;
    this.s.fillStyle = kind;
    this.s.beginPath();
    this.s.arc((x + this.E) * this.lk, (z + this.E) * this.lk, r * this.lk, 0, Math.PI * 2);
    this.s.fill();
  }

  line(x0, z0, x1, z1, width, color, dash) {
    const g = this.g;
    g.save();
    g.strokeStyle = color;
    g.lineWidth = width * this.k;
    if (dash) g.setLineDash(dash.map((d) => d * this.k));
    g.beginPath();
    g.moveTo(this.X(x0), this.Z(z0));
    g.lineTo(this.X(x1), this.Z(z1));
    g.stroke();
    g.restore();
  }

  speckle(x0, z0, x1, z1, count, colors, size = 0.6) {
    const r = this.rand, g = this.g;
    for (let i = 0; i < count; i++) {
      g.fillStyle = colors[(r() * colors.length) | 0];
      const s = size * (0.4 + r()) * this.k;
      g.fillRect(this.X(x0 + r() * (x1 - x0)), this.Z(z0 + r() * (z1 - z0)), s, s);
    }
  }

  /** Paving slabs. */
  tiles(x0, z0, x1, z1, step, joint, width = 0.18) {
    // the biggest paved square also gets real slabs in the shader
    if (!this.slab || (x1 - x0) * (z1 - z0) * step > this.slab.area) this.slab = { area: (x1 - x0) * (z1 - z0) * step, box: [x0, z0, x1, z1], step };
    for (let x = x0; x <= x1 + 0.01; x += step) this.line(x, z0, x, z1, width, joint);
    for (let z = z0; z <= z1 + 0.01; z += step) this.line(x0, z, x1, z, width, joint);
  }

  /**
   * A street running along 'x' or 'z', centred at `at`. Draws sidewalks, asphalt, lane paint.
   */
  street(axis, at, from, to, width, { walk = 4.5, asphalt = '#15141a', sidewalk = '#3a3742', joint = '#2a2832', yellow = '#c99a22', white = '#b8b6c4' } = {}) {
    const h = width / 2;
    const R = (a0, b0, a1, b1, f) => (axis === 'z' ? this.rect(a0, b0, a1, b1, f) : this.rect(b0, a0, b1, a1, f));
    const L = (a0, b0, a1, b1, w, c, d) => (axis === 'z' ? this.line(a0, b0, a1, b1, w, c, d) : this.line(b0, a0, b1, a1, w, c, d));
    R(at - h - walk, from, at + h + walk, to, sidewalk);
    for (let b = from; b < to; b += 3.4) {
      L(at - h - walk, b, at - h, b, 0.16, joint);
      L(at + h, b, at + h + walk, b, 0.16, joint);
    }
    R(at - h, from, at + h, to, asphalt);
    this.roadWear(axis, at, from, to, width, parseInt(asphalt.slice(1, 3), 16) > 96);
    L(at - h + 0.4, from, at - h + 0.4, to, 0.45, '#5d5a66');
    L(at + h - 0.4, from, at + h - 0.4, to, 0.45, '#5d5a66');
    L(at - 0.55, from, at - 0.55, to, 0.4, yellow);
    L(at + 0.55, from, at + 0.55, to, 0.4, yellow);
    if (width >= 34) {
      L(at - h / 2, from, at - h / 2, to, 0.35, white, [5, 6]);
      L(at + h / 2, from, at + h / 2, to, 0.35, white, [5, 6]);
    }
  }

  /** Old repairs, tar seams, oil and tyre marks along a road. */
  roadWear(axis, at, from, to, width, snowy = false) {
    const w = this.wear, h = width / 2, g = this.g, span = to - from;
    const R = (a0, b0, a1, b1, f) => (axis === 'z' ? this.rect(a0, b0, a1, b1, f) : this.rect(b0, a0, b1, a1, f));
    // the lanes are polished by wheels
    for (const o of width >= 34 ? [-0.75, -0.25, 0.25, 0.75] : [-0.5, 0.5]) {
      for (const t of [-1.6, 1.6]) R(at + o * h + t - 0.7, from, at + o * h + t + 0.7, to, 'rgba(0,0,8,0.13)');
    }
    for (let i = 0; i < (snowy ? 0 : span / 20); i++) {
      const a = at - h + 1 + w() * (width - 7), b = from + w() * span, sx = 2 + w() * 5, sz = 3 + w() * 9;
      R(a, b, Math.min(a + sx, at + h - 1), b + sz, w() < 0.6 ? 'rgba(4,4,10,0.32)' : 'rgba(190,180,190,0.1)');
    }
    g.save();
    g.lineCap = 'round';
    for (let i = 0; i < span / 11; i++) {
      const skid = snowy || w() < 0.42;
      let a = at - h + 1.5 + w() * (width - 3), b = from + w() * span;
      const da = (w() - 0.5) * (skid ? 0.8 : 1.6), len = skid ? 9 + w() * 14 : 8 + w() * 20;
      g.strokeStyle = snowy ? 'rgba(60,78,120,0.3)' : skid ? 'rgba(3,3,8,0.34)' : 'rgba(2,2,6,0.62)';
      g.lineWidth = (skid ? 0.62 : 0.26) * this.k;
      for (const off of skid ? [0, 2.9] : [0]) {
        let u = a + off, v = b;
        g.beginPath();
        g.moveTo(axis === 'z' ? this.X(u) : this.X(v), axis === 'z' ? this.Z(v) : this.Z(u));
        for (let k = 1; k <= 7; k++) {
          u += (da * k) / 7 + (skid ? 0 : (w() - 0.5) * 1.5); v += len / 7;
          u = Math.max(at - h + 0.8, Math.min(at + h - 0.8, u));
          g.lineTo(axis === 'z' ? this.X(u) : this.X(v), axis === 'z' ? this.Z(v) : this.Z(u));
        }
        g.stroke();
      }
    }
    g.restore();
  }

  /** Zebra crossing over a street running along `axis`, at position b along it. */
  crosswalk(axis, at, b, width, depth = 6, color = '#cfccd8') {
    for (let a = at - width / 2 + 1.4; a < at + width / 2 - 1.2; a += 2.6) {
      if (axis === 'z') this.rect(a, b - depth / 2, a + 1.25, b + depth / 2, color);
      else this.rect(b - depth / 2, a, b + depth / 2, a + 1.25, color);
    }
  }

  /** Soft pool of light on the ground (night glow). sx/sz stretch it into a reflection streak. */
  glow(x, z, radius, color, alpha = 0.6, sx = 1, sz = 1, key = null) {
    const rec = { x, z, radius, color, alpha, sx, sz, key, on: true };
    this.glows.push(rec);
    this._drawGlow(rec);
    return rec;
  }

  _drawGlow(o) {
    const l = this.l;
    l.save();
    l.globalCompositeOperation = 'lighter';
    l.translate((o.x + this.E) * this.lk, (o.z + this.E) * this.lk);
    l.scale(o.sx, o.sz);
    const r = o.radius * this.lk;
    const gr = l.createRadialGradient(0, 0, 0, 0, 0, r);
    const c = new THREE.Color(o.color);
    const rgb = `${(Math.sqrt(c.r) * 255) | 0},${(Math.sqrt(c.g) * 255) | 0},${(Math.sqrt(c.b) * 255) | 0}`;
    gr.addColorStop(0, `rgba(${rgb},${o.alpha})`);
    gr.addColorStop(0.45, `rgba(${rgb},${o.alpha * 0.38})`);
    gr.addColorStop(1, `rgba(${rgb},0)`);
    l.fillStyle = gr;
    l.beginPath();
    l.arc(0, 0, r, 0, Math.PI * 2);
    l.fill();
    l.restore();
  }

  /** Switch off glows belonging to a destroyed thing and repaint. */
  killGlows(key) {
    let changed = false;
    for (const o of this.glows) {
      if (o.key === key && o.on) {
        o.on = false;
        changed = true;
      }
    }
    return changed;
  }

  repaintLights() {
    this.l.globalCompositeOperation = 'source-over';
    this.l.fillStyle = '#000';
    this.l.fillRect(0, 0, this.lightSize, this.lightSize);
    for (const o of this.glows) if (o.on) this._drawGlow(o);
    if (this.lightTexture) this.lightTexture.needsUpdate = true;
  }

  textures() {
    this.texture = canvasTexture(this.canvas, { aniso: 16 });
    this.lightTexture = canvasTexture(this.lightCanvas, { aniso: 4 });
    return { map: this.texture, light: this.lightTexture, kind: this.kindCanvas, size: this.size, slab: this.slab };
  }
}

/**
 * Height-mapped ground sheet. xs/zs are the sample lines (so cliffs and river banks land exactly).
 */
export function terrainMesh(xs, zs, heightFn, extent, material) {
  const nx = xs.length, nz = zs.length;
  const pos = new Float32Array(nx * nz * 3);
  const uv = new Float32Array(nx * nz * 2);
  for (let k = 0; k < nz; k++) {
    for (let i = 0; i < nx; i++) {
      const n = k * nx + i;
      pos.set([xs[i], heightFn(xs[i], zs[k]), zs[k]], n * 3);
      uv.set([(xs[i] + extent) / (2 * extent), 1 - (zs[k] + extent) / (2 * extent)], n * 2);
    }
  }
  const idx = [];
  for (let k = 0; k < nz - 1; k++) {
    for (let i = 0; i < nx - 1; i++) {
      const a = k * nx + i, b = a + 1, c = a + nx, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  mesh.name = 'world-ground';
  const mirror = material.userData.mirror;
  if (mirror) mesh.onBeforeRender = (renderer, scene, camera) => mirror.update(renderer, scene, camera);
  return mesh;
}

/**
 * The painted map with real surface on top. wet: 0..1 rain on the streets, snow: 0..1 snow cover.
 * high has the planar mirror; medium drags the painted lights toward the viewer instead; low is the bare painting.
 */
export function groundMaterial(tex, { lightIntensity = 1, roughness = 0.92, metalness = 0.02, U = null, quality = 'high', wet = 0, snow = 0, night = false } = {}) {
  const mat = new THREE.MeshStandardMaterial({
    map: tex.map,
    emissiveMap: tex.light,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: lightIntensity,
    roughness,
    metalness,
  });
  if (quality === 'low' || !U || !tex.kind) return mat;

  const mirror = quality === 'high' && (wet > 0 || snow > 0) ? mirrorFor(U) : null;
  if (mirror) { mirror.owner = 'ground'; mirror.y = 0; }
  const aniso = quality === 'high' ? 8 : 4;
  const kind = canvasTexture(tex.kind, { aniso: 4, srgb: false });
  const grain = detailTexture('grain', aniso), macro = detailTexture('macro', aniso), wave = wet > 0 ? detailTexture('wave', 4) : null;
  const shared = {
    uKind: { value: kind }, uGrain: { value: grain }, uMacro: { value: macro }, uTexels: { value: tex.size },
    uSlab: { value: new THREE.Vector4(...(tex.slab?.box ?? [0, 0, -1, -1])) }, uSlabStep: { value: tex.slab?.step ?? 6 },
    uWet: U.uWet ?? { value: wet }, uSnow: U.uSnow ?? { value: snow },
    uTime: U.uTime, uSkyTop: U.uSkyTop, uSkyHor: U.uSkyHor, uSunDir: U.uSunDir, uSunColor: U.uSunColor,
    ...(wave ? { uWave: { value: wave } } : {}), ...(mirror ? mirror.uniforms : {}),
  };
  const flags = [mirror && 'G_MIRROR', wet > 0 && 'G_WET', snow > 0 && 'G_SNOW', !wet && !snow && 'G_DRY', quality === 'high' && 'G_HIGH', night && 'G_NIGHT'].filter(Boolean);
  const defs = flags.map((f) => `#define ${f}\n`).join('');

  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, shared);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvGW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', /* glsl */`#include <common>
        ${defs}
        varying vec3 vGW;
        uniform sampler2D uKind, uGrain, uMacro;
        uniform vec4 uSlab;
        uniform float uSlabStep, uTexels, uWet, uSnow, uTime;
        uniform vec3 uSkyTop, uSkyHor, uSunDir, uSunColor;
        #ifdef G_WET
          uniform sampler2D uWave;
        #endif
        #ifdef G_MIRROR
          ${MIRROR_GLSL}
        #endif
        float gHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        vec3 gHash3(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
        // a painted texel edge squeezed to about a pixel, so lines stay crisp up close
        vec2 gSharp(vec2 uv) {
          vec2 t = uv * uTexels - 0.5, f = fract(t);
          float s = clamp(0.7 / max(length(fwidth(t)), 1e-4), 1.0, 2.6);
          return (floor(t) + clamp((f - 0.5) * s + 0.5, 0.0, 1.0) + 0.5) / uTexels;
        }`)
      .replace('#include <map_fragment>', /* glsl */`
        vec2 gp = vGW.xz;
        vec3 gV = cameraPosition - vGW;
        float gDist = length(gV);
        gV /= max(gDist, 0.001);
        float gPix = max(length(dFdx(gp)), length(dFdy(gp)));     // metres per pixel
        vec4 gA = texture2D(uGrain, gp / 17.0);
        vec4 gA2 = texture2D(uGrain, vec2(gp.x * 0.8 - gp.y * 0.6, gp.x * 0.6 + gp.y * 0.8) / 41.0);
        vec4 gM = texture2D(uMacro, gp / 61.0);
        vec4 gM2 = texture2D(uMacro, vec2(gp.y, -gp.x) / 173.0 + 0.37);
        vec3 gK = texture2D(uKind, vMapUv).rgb;
        float gRoad = gK.r, gSoft = gK.g, gIce = gK.b, gPave = clamp(1.0 - gRoad - gSoft - gIce, 0.0, 1.0);
        vec4 sampledDiffuseColor = texture2D(map, gSharp(vMapUv + (gA.xy - 0.5) * 0.00022));
        vec3 gCol = sampledDiffuseColor.rgb;
        float gLum = dot(gCol, vec3(0.299, 0.587, 0.114));
        vec2 gSlope = vec2(0.0);     // world-space tilt of the surface
        float gRough = 0.92, gPud = 0.0, gFilm = 0.0, gGloss = 0.0;
        float gGrain = (gA.b - 0.5) + (gA2.b - 0.5) * 0.8;
        // paving slabs: each one its own shade and a hair out of level, with bevelled joints
        vec2 gIn = step(uSlab.xy, gp) * step(gp, uSlab.zw), gs = (gp - uSlab.xy) / uSlabStep;
        float gSlab = gIn.x * gIn.y * (1.0 - gRoad) * (1.0 - gSoft);
        vec3 gSh = gHash3(floor(gs) + 19.0);
        vec2 gE = (fract(gs) - 0.5) * uSlabStep, gJ = smoothstep(vec2(uSlabStep * 0.5 - 0.34), vec2(uSlabStep * 0.5 - 0.06), abs(gE)) * smoothstep(0.5, 0.15, gPix);
        gCol *= 1.0 + gSlab * ((gSh.x - 0.5) * 0.34 - max(gJ.x, gJ.y) * 0.45);
        gSlope += gSlab * ((gSh.yz - 0.5) * 0.05 + sign(gE) * gJ * 0.4);
        #ifdef G_SNOW
          float gPack = clamp(gRoad + gIce, 0.0, 1.0);
          gCol *= 0.93 + 0.2 * (gM.r - 0.5) + 0.22 * (gM2.r - 0.5) + 0.16 * gGrain;
          gCol = mix(gCol, vec3(0.84, 0.90, 1.0), (1.0 - gPack) * 0.45);
          // drifted snow creeping over the roads and flagstones
          float gDrift = smoothstep(0.58, 0.68, gM.g * 0.55 + gM2.r * 0.5 + gA2.b * 0.12) * (1.0 - smoothstep(0.25, 0.45, gIce) * 0.92);
          gCol = mix(gCol, vec3(0.78, 0.86, 0.98), gDrift * gPack * 0.7);
          gPack *= 1.0 - gDrift;
          // wind ripples, bent and broken up by the blotches
          float gPh = dot(gp, vec2(2.1, 0.95)) + gM.r * 16.0 + gM2.g * 9.0;
          float gRip = (1.0 - gPack) * smoothstep(0.35, 0.6, gM2.g + gM.g * 0.25) * smoothstep(1.4, 0.3, gPix);
          gSlope += vec2(0.91, 0.41) * cos(gPh) * 0.17 * gRip;
          gCol *= 1.0 + sin(gPh) * 0.055 * gRip;
          gSlope += (gA.xy - 0.5) * 0.7 + (gA2.xy - 0.5) * 0.9;
          gGloss = gIce * (1.0 - gDrift) * smoothstep(0.30, 0.62, gM.r * 0.6 + gM2.g * 0.5 + gIce * 0.18) + gRoad * smoothstep(0.55, 0.7, gM.r) * 0.6 * (1.0 - gDrift);
          gSlope *= 1.0 - 0.8 * gGloss;
          float gCrk = max(gM.b, gM.a * 0.45) * smoothstep(0.6, 1.0, gIce);
          gCol = mix(gCol, vec3(0.78, 0.92, 1.0), gCrk * 0.5);
          gCol = mix(gCol, gCol * vec3(0.50, 0.70, 0.90), gGloss * 0.5);
          gRough = mix(0.9, 0.2, gGloss);
        #else
          // asphalt: stones, mottling, worn paint, cracks; paving: stained slabs
          #ifdef G_DRY
            float gBase = 0.12;
          #else
            float gBase = 0.012;
          #endif
          float gPaint = gRoad * smoothstep(gBase + 0.10, gBase + 0.26, gLum);
          float gWorn = smoothstep(0.50, 0.66, gM.g * 0.5 + gA.b * 0.32 + gM2.r * 0.32 + gM.b * 0.25);
          gCol = mix(gCol, vec3(gBase * 1.5), gPaint * gWorn * 0.72);
          float gHard = 1.0 - gSoft;
          gCol *= 1.0 + gHard * mix(0.42, 1.0, gRoad) * (gGrain * 0.85 + (gM.r - 0.5) * 0.55 + (gM2.r - 0.5) * 0.6) + gSoft * (gGrain * 1.3 + (gM.g - 0.5) * 0.9);
          gCol += gA.a * gRoad * (1.0 - gPaint) * mix(vec3(0.10, 0.095, 0.115), gCol, 0.35) * 0.7;
          float gCrackZone = gRoad * smoothstep(0.42, 0.62, gM2.g) + gPave * 0.45 * smoothstep(0.5, 0.7, gM2.g);
          float gCrack = max(gM.b, gM.a * 0.6 * smoothstep(0.55, 0.75, gM.r)) * gCrackZone * smoothstep(1.1, 0.25, gPix);
          gCol *= 1.0 - gCrack * 0.72;
          gSlope += ((gA.xy - 0.5) * 1.1 + (gA2.xy - 0.5) * 0.8) * (0.55 + 0.45 * gRoad);
          // manholes: one in some cells of the road
          vec2 gc = floor(gp / 23.0), gr = gHash3(gc + 7.0).xy;
          vec2 gd = gp - (gc + 0.2 + gr * 0.6) * 23.0;
          float gd1 = length(gd), gw = max(gPix, 0.03);
          float gMan = step(gHash(gc + 3.1), 0.6) * smoothstep(0.75, 1.0, gRoad) * (1.0 - smoothstep(1.5 - gw, 1.5 + gw, gd1)) * smoothstep(0.7, 0.2, gPix);
          float gRim = smoothstep(1.18 - gw, 1.18, gd1) * (1.0 - smoothstep(1.3, 1.3 + gw, gd1));
          vec2 gt = abs(fract(gd * 1.9) - 0.5);
          float gTread = smoothstep(0.30, 0.38, max(gt.x, gt.y)) * step(gd1, 1.18);
          gCol = mix(gCol, vec3(0.075, 0.07, 0.085) * (0.55 + 1.5 * gTread - 0.75 * gRim), gMan * 0.9);
          gSlope *= 1.0 - 0.7 * gMan;
          #ifdef G_DRY
            gRough = 0.86 - 0.24 * gRoad * smoothstep(0.35, 0.65, gM.r) - 0.3 * gMan + 0.2 * gGrain;
            gGloss = (0.45 * gRoad + 0.6 * gPave) * (1.0 - 0.5 * gCrack);
            gCol *= mix(vec3(1.0), vec3(1.06, 0.99, 0.93), smoothstep(0.4, 0.6, gM.g));
          #else
            // rain: water fills the low spots, everything else keeps a dark film
            float gLow = gM2.r * 0.50 + gM.r * 0.42 + gM.g * 0.16 + gRoad * 0.035 - (gA2.b - 0.5) * 0.06 + gCrack * 0.02;
            float gFlat = smoothstep(-0.12, -0.02, vGW.y) * (1.0 - gSoft);
            gPud = smoothstep(0.575, 0.612, gLow) * gFlat;
            float gDamp = smoothstep(0.46, 0.575, gLow) * gFlat;
            gFilm = (0.42 + 0.58 * gDamp) * gFlat;
            #ifdef G_MIRROR
              gCol *= mix(1.0, 0.62, uWet * max(gFilm * 0.75, gPud));
            #else
              gCol *= mix(1.0, 0.8, uWet * max(gFilm * 0.75, gPud));
            #endif
            gSlope *= mix(1.0, 0.38, gFilm * uWet) * (1.0 - gPud);
            gRough = mix(0.88, 0.42, gFilm * uWet);
            gRough = mix(gRough, 0.16, gPud);
            #ifdef G_HIGH
              // breeze on the puddles and the last drops falling in
              vec4 gWv = texture2D(uWave, gp / 11.0 + uTime * vec2(0.03, 0.021));
              vec4 gWv2 = texture2D(uWave, gp.yx / 6.1 - uTime * vec2(0.045, 0.02));
              gSlope += ((gWv.xy - 0.5) + (gWv2.xy - 0.5)) * 0.055 * gPud;
              for (int i = 0; i < 2; i++) {
                vec2 q = gp / (3.1 + float(i) * 1.3) + float(i) * 11.7, qc = floor(q);
                float tt = uTime * 0.75 + gHash(qc + 1.7) * 9.0, tk = floor(tt), tf = tt - tk;
                vec3 h = gHash3(qc + tk * 5.3);
                vec2 qd = q - qc - 0.3 - h.xy * 0.4;
                float ql = length(qd), ring = (ql - tf * 0.32) * 34.0;
                gSlope += qd / max(ql, 0.01) * sin(ring) * exp(-ring * ring * 0.12) * (1.0 - tf) * step(h.z, 0.36) * 0.13 * gPud * smoothstep(0.4, 0.1, gPix);
              }
            #endif
          #endif
        #endif
        diffuseColor.rgb *= clamp(gCol, 0.0, 1.0);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(gRough, 0.12, 1.0);')
      .replace('#include <normal_fragment_maps>', /* glsl */`
        gSlope *= smoothstep(520.0, 90.0, gDist);
        normal = normalize(normal + (viewMatrix * vec4(gSlope.x, 0.0, gSlope.y, 0.0)).xyz);`)
      .replace('#include <opaque_fragment>', /* glsl */`
        {
          vec3 wn = normalize(vec3(gSlope.x, 1.0, gSlope.y));
          float ndv = clamp(dot(gV, wn), 0.0, 1.0), graze = 1.0 - ndv;
          vec3 gR = reflect(-gV, wn);
          // the lamps' own highlights are kept soft: the mirror shows the real lights
          vec3 ds = reflectedLight.directSpecular;
          outgoingLight -= ds * (1.0 - (1.0 - 0.6 * max(gPud, gGloss)) / (1.0 + 2.5 * dot(ds, vec3(0.333))));
          #ifndef G_DRY
            // the mirror below stands in for the environment map on wet and icy ground
            outgoingLight -= reflectedLight.indirectSpecular * max(max(gPud, gGloss), gFilm * 0.7);
          #endif
          float sun = max(dot(gR, uSunDir), 0.0);
          #ifdef G_SNOW
            // light soaks into snow and comes back blue where the sun does not reach
            float lit = dot(reflectedLight.directDiffuse, vec3(0.333)) / max(dot(diffuseColor.rgb, vec3(0.333)), 0.05);
            outgoingLight += diffuseColor.rgb * vec3(0.03, 0.085, 0.20) * (1.0 - smoothstep(0.05, 0.42, lit)) * uSnow;
            // glints: one facet per cell, cells sized to a few pixels, each lit from its own direction
            float lv = log2(max(gPix * 3.2, 0.10)), l0 = floor(lv), lf = lv - l0;
            float spark = 0.0;
            for (int i = 0; i < 2; i++) {
              float cs = exp2(l0 + float(i));
              vec2 q = gp / cs, qc = floor(q);
              vec3 h = gHash3(qc + l0 * 3.0 + float(i) * 3.0);
              float tw = fract(h.z * 7.0 + dot(gV, vec3(17.0, 11.0, 23.0)) * (0.6 + h.x));
              float on = smoothstep(0.95, 0.99, tw) * step(0.55, h.y);
              spark += on * smoothstep(0.34, 0.08, length(q - qc - 0.3 - h.xy * 0.4)) * (i == 0 ? 1.0 - lf : lf);
            }
            outgoingLight += vec3(0.85, 0.95, 1.1) * spark * (0.8 + 1.6 * lit) * (1.0 - 0.7 * gGloss) * smoothstep(420.0, 120.0, gDist) * uSnow;
            float k = gGloss * (0.13 + 0.75 * pow(graze, 3.0));
            float blur = mix(0.5, 0.16, smoothstep(0.5, 1.0, gIce)) + 0.25 * (1.0 - gGloss);
          #elif defined(G_WET)
            float k = uWet * max(gPud * (0.30 + 0.62 * pow(graze, 3.0)), gFilm * (0.075 + 0.55 * pow(graze, 3.5)));
            float blur = mix(0.62 - 0.22 * gFilm, 0.05, gPud);
          #else
            float k = 0.0, blur = 1.0;
            // low sun raking over dry stone
            float sheen = pow(sun, 5.0) * (0.35 + 0.65 * pow(graze, 2.0)) * gGloss * (0.75 + 0.9 * gGrain);
            outgoingLight += uSunColor * max(sheen, 0.0) * 0.42 * (0.35 + diffuseColor.rgb);
          #endif
          #ifndef G_DRY
            #ifdef G_MIRROR
              vec3 refl = mirrorAt(vGW, gSlope * vec2(0.10, 0.16) * (0.3 + 0.7 * ndv), blur);
            #else
              // the painted light pools, dragged toward the viewer like lamp streaks
              vec2 away = normalize(-gV.xz + vec2(1e-4)) / ${(GROUND_EXTENT * 2).toFixed(1)} * vec2(1.0, -1.0);
              vec2 wob = gSlope * 0.004;
              vec3 refl = (texture2D(emissiveMap, vEmissiveMapUv + wob + away * 6.0).rgb + texture2D(emissiveMap, vEmissiveMapUv + wob + away * 15.0).rgb
                + texture2D(emissiveMap, vEmissiveMapUv - wob + away * 27.0).rgb) * 1.15 + mix(uSkyHor, uSkyTop, smoothstep(0.0, 0.7, gR.y)) * 0.9;
            #endif
            outgoingLight = outgoingLight * (1.0 - k) + refl * k;
          #endif
        }
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => `world-ground-v2-${flags.join('-')}`;
  mat.addEventListener('dispose', () => { for (const t of [kind, grain, macro, wave, mirror]) t?.dispose(); });
  mat.userData.mirror = mirror;
  return mat;
}

/** Evenly spaced samples that also include the exact `keys`. */
export function samples(from, to, step, keys = []) {
  const set = new Set();
  for (let v = from; v < to; v += step) set.add(+v.toFixed(3));
  set.add(to);
  for (const k of keys) set.add(k);
  return [...set].sort((a, b) => a - b);
}

/** One repeating block of far-off town: roofs, streets and (at night) lamp dots. */
export function apronTextures(night) {
  const r = rng(31);
  const [c, g] = makeCanvas(256, 256);
  const [lc, l] = makeCanvas(256, 256);
  g.fillStyle = night ? '#1b1923' : '#5a4a48';
  g.fillRect(0, 0, 256, 256);
  l.fillStyle = '#000';
  l.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 70; i++) {
    g.fillStyle = (night ? ['#25222f', '#201d28', '#2a2430', '#17161e'] : ['#6e5650', '#54505a', '#7a6458', '#465038'])[(r() * 4) | 0];
    g.fillRect((r() * 16 | 0) * 16 + 2, (r() * 16 | 0) * 16 + 2, 10 + r() * 18, 8 + r() * 14);
  }
  g.fillStyle = night ? '#100f15' : '#3c3438';
  for (const v of [0, 128]) {
    g.fillRect(v, 0, 12, 256);
    g.fillRect(0, v, 256, 12);
  }
  if (night) {
    for (let i = 6; i < 256; i += 26) {
      for (const [x, y] of [[13, i], [141, i], [i, 13], [i, 141]]) {
        const gr = l.createRadialGradient(x, y, 0, x, y, 5);
        gr.addColorStop(0, r() < 0.8 ? '#ffc870' : '#9fd8ff');
        gr.addColorStop(1, '#000');
        l.fillStyle = gr;
        l.fillRect(x - 5, y - 5, 10, 10);
      }
    }
    for (let i = 0; i < 60; i++) {
      l.fillStyle = ['#8a5a20', '#6a2a50', '#205060', '#a07830'][(r() * 4) | 0];
      l.fillRect(r() * 254, r() * 254, 2, 2);
    }
  }
  const map = canvasTexture(c, { aniso: 8 });
  const light = canvasTexture(lc, { aniso: 4 });
  for (const t of [map, light]) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return { map, light };
}
