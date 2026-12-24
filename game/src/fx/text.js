// Floating damage and score numbers: one instanced draw, each glyph a camera-facing quad from the atlas.
import * as THREE from 'three';
import { InstancePool, fxMaterial, VERT_HEAD, VERT_TAIL, FRAG_HEAD, FRAG_TAIL } from './gpu.js';

const VERT = /* glsl */`
${VERT_HEAD}
uniform float uTime;
uniform float uCell;
attribute vec4 iPos;    // anchor, birth
attribute vec4 iGlyph;  // atlas u, atlas v, x offset in glyph cells, world size at 100 m
attribute vec4 iColor;  // rgb, life
attribute vec4 iMisc;   // sideways drift, extra lift, unused, unused
varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha;
varying float vY;
void main() {
  float age = uTime - iPos.w;
  float life = iColor.w;
  if (age < 0.0 || age >= life) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float t = age / life;
  float pop = age < 0.07 ? mix(0.55, 1.5, age / 0.07) : mix(1.5, 1.0, clamp((age - 0.07) / 0.11, 0.0, 1.0));
  pop *= 1.0 - 0.25 * smoothstep(0.75, 1.0, t);
  float rise = 1.0 - pow(1.0 - t, 3.0);
  vec4 mvPosition = viewMatrix * vec4(iPos.xyz, 1.0);
  float dist = -mvPosition.z;
  float size = iGlyph.w * clamp(dist / 100.0, 0.3, 3.0);
  mvPosition.xy += (vec2(iGlyph.z, 0.0) + position.xy) * size * pop;
  mvPosition.x += iMisc.x * rise * size;
  mvPosition.y += (iMisc.y + rise * 1.35) * size;
  gl_Position = projectionMatrix * mvPosition;
  vUv = iGlyph.xy + uv * uCell;
  vColor = iColor.rgb;
  vAlpha = 1.0 - smoothstep(0.72, 1.0, t);
  vY = uv.y;
  ${VERT_TAIL}
}`;

const FRAG = /* glsl */`
${FRAG_HEAD}
uniform sampler2D uMap;
varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha;
varying float vY;
void main() {
  vec4 tex = texture2D(uMap, vUv, -0.4);
  float a = tex.a * vAlpha;
  if (a < 0.01) discard;
  // kept just under the bloom threshold so numbers stay crisp
  vec3 face = mix(vColor * vec3(0.95, 0.7, 0.6), mix(vColor, vec3(0.92), 0.4), smoothstep(0.34, 0.68, vY));
  vec3 col = mix(vec3(0.012, 0.006, 0.022), face, smoothstep(0.08, 0.92, tex.r));
  float add = 0.0;
  ${FRAG_TAIL}
}`;

export function createText(shared, textures, scale) {
  const atlas = textures.glyphs;
  const pool = new InstancePool({
    base: new THREE.PlaneGeometry(1, 1), capacity: Math.round(640 * Math.max(scale, 0.7)),
    layout: { iPos: 4, iGlyph: 4, iColor: 4, iMisc: 4 }, renderOrder: 60,
    material: fxMaterial({
      uniforms: { uTime: shared.time, uMap: { value: atlas.texture }, uCell: { value: atlas.cell } },
      vertexShader: VERT, fragmentShader: FRAG, depthTest: false,
    }),
  });
  const color = new THREE.Color();
  // recently used anchors, so numbers that land together stack instead of overlapping
  const recent = Array.from({ length: 12 }, () => ({ x: 0, y: 0, z: 0, t: -10, lift: 0 }));
  let next = 0, flip = 1;

  return {
    pools: [pool],
    add(pos, string, { color: tint, size = 1 } = {}) {
      const str = String(string).toUpperCase();
      let width = 0, count = 0;
      for (const ch of str) {
        const g = atlas.table.get(ch);
        width += g ? g.adv : 0.34;
        count++;
      }
      if (!count) return;
      color.set(tint ?? 0xffd23f);
      // keep the hue, normalise the brightness: as bright as possible without tripping bloom
      const peak = Math.max(color.r, color.g, color.b, 1e-3);
      color.multiplyScalar(1.08 / peak);
      const lum = color.r * 0.2126 + color.g * 0.7152 + color.b * 0.0722;
      if (lum > 0.82) color.multiplyScalar(0.82 / lum);
      const now = shared.time.value;
      let lift = 0;
      for (const r of recent) {
        if (now - r.t < 0.45 && (r.x - pos.x) ** 2 + (r.y - pos.y) ** 2 + (r.z - pos.z) ** 2 < 60) lift = Math.max(lift, r.lift + 0.8);
      }
      if (lift > 3.3) lift = 0;
      const slot = recent[next];
      next = (next + 1) % recent.length;
      slot.x = pos.x; slot.y = pos.y; slot.z = pos.z; slot.t = now; slot.lift = lift;
      flip = -flip;
      const drift = flip * (0.15 + Math.random() * 0.35);
      const world = 5.6 * size;
      const life = str.length > 6 ? 1.5 : 1.05;
      let x = -width / 2;
      for (const ch of str) {
        const g = atlas.table.get(ch);
        const adv = g ? g.adv : 0.34;
        if (g) {
          const o = pool.alloc(now + life);
          const d = pool.data;
          d[o] = pos.x; d[o + 1] = pos.y; d[o + 2] = pos.z; d[o + 3] = now;
          d[o + 4] = g.u; d[o + 5] = g.v; d[o + 6] = x + adv / 2; d[o + 7] = world;
          d[o + 8] = color.r; d[o + 9] = color.g; d[o + 10] = color.b; d[o + 11] = life;
          d[o + 12] = drift; d[o + 13] = lift; d[o + 14] = 0; d[o + 15] = 0;
        }
        x += adv;
      }
    },
    clear() { for (const r of recent) r.t = -10; },
  };
}
