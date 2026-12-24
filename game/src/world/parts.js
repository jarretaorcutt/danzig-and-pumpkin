// Every breakable or fadeable thing is a "part". One tiny float texture holds, per part:
//   R = see-through fade (dithered), G = how far it has sunk, B = hidden, A = damage flicker.
// Any material can be patched to obey it, so hundreds of decorations stay in a handful of draw calls.
import * as THREE from 'three';

export const DITHER_GLSL = /* glsl */`
float wDither() {
  return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
}`;

export class Parts {
  constructor(size = 1024) {
    this.size = size;
    this.data = new Float32Array(size * 4);
    this.texture = new THREE.DataTexture(this.data, size, 1, THREE.RGBAFormat, THREE.FloatType);
    this.texture.minFilter = this.texture.magFilter = THREE.NearestFilter;
    this.texture.needsUpdate = true;
    this.uniform = { value: this.texture };
    this.count = 1; // part 0 is "always visible"
    this.dirty = false;
  }

  add() {
    if (this.count >= this.size) return 0;
    return this.count++;
  }

  set(id, channel, value) {
    if (!id) return;
    const i = id * 4 + channel;
    if (this.data[i] !== value) {
      this.data[i] = value;
      this.dirty = true;
    }
  }

  get(id, channel) { return this.data[id * 4 + channel]; }

  flush() {
    if (this.dirty) {
      this.texture.needsUpdate = true;
      this.dirty = false;
    }
  }

  dispose() { this.texture.dispose(); }
}

/**
 * Patch a built-in material so it obeys the part texture. Geometry (or instances) need `aPart`.
 * With `anim`, they also need `aAnim` = (mode, phase, speed) for chasing bulbs and neon.
 */
export function patchParts(material, U, { anim = false, glow = false } = {}) {
  material.onBeforeCompile = (sh) => {
    sh.uniforms.uParts = U.uParts;
    sh.uniforms.uTime = U.uTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', /* glsl */`#include <common>
        attribute float aPart;
        uniform sampler2D uParts;
        uniform float uTime;
        varying vec4 vPart;
        ${glow ? 'attribute vec3 aGlow; varying vec3 vGlow;' : ''}
        ${anim ? 'attribute vec3 aAnim; varying float vGain;' : ''}`)
      .replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
        ${glow ? 'vGlow = aGlow;' : ''}
        vPart = texelFetch(uParts, ivec2(int(aPart + 0.5), 0), 0);
        #ifdef USE_INSTANCING
          transformed.y -= vPart.g / max(0.001, length(instanceMatrix[1].xyz));
        #else
          transformed.y -= vPart.g;
        #endif
        ${anim ? /* glsl */`
        {
          float m = aAnim.x, ph = aAnim.y, sp = aAnim.z, k = 1.0;
          if (m > 4.5) k = 0.7 + 0.3 * sin(uTime * sp * 9.0 + ph * 40.0);
          else if (m > 3.5) { float h = fract(sin(floor(uTime * 14.0) * 12.9898 + ph * 78.233) * 43758.5453); k = h < 0.05 ? 0.18 : 1.0; }
          else if (m > 2.5) k = 0.68 + 0.32 * sin((uTime * sp + ph) * 6.2831);
          else if (m > 1.5) k = fract(uTime * sp + ph) < 0.5 ? 1.0 : 0.12;
          else if (m > 0.5) k = fract(ph - uTime * sp) < 0.42 ? 1.0 : 0.16;
          if (vPart.a > 0.0) {
            float f = fract(sin(floor(uTime * 18.0) * 91.7 + ph * 17.3) * 9631.7);
            if (f < vPart.a) k *= 0.08;
          }
          vGain = k;
        }` : ''}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', /* glsl */`#include <common>
        varying vec4 vPart;
        ${glow ? 'varying vec3 vGlow;' : ''}
        ${anim ? 'varying float vGain;' : ''}
        ${DITHER_GLSL}`)
      .replace('#include <clipping_planes_fragment>', /* glsl */`#include <clipping_planes_fragment>
        if (vPart.b > 0.5) discard;
        if (vPart.r > 0.001 && wDither() < vPart.r) discard;`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
        ${anim ? 'diffuseColor.rgb *= vGain;' : ''}`)
      .replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
        ${glow ? 'totalEmissiveRadiance += vGlow;' : ''}`);
  };
  material.customProgramCacheKey = () => `world-parts-${anim ? 'anim' : 'plain'}${glow ? '-glow' : ''}`;
  return material;
}
