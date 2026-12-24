// Shared GPU plumbing: instanced ring-buffer pools and the blend/output rules every effect uses.
import * as THREE from 'three';

/**
 * All effect materials blend premultiplied: out = src.rgb + dst * (1 - src.a).
 * src.a = 0 gives pure additive light, src.a = coverage gives normal alpha, anything between mixes the two,
 * so one draw call can hold fire that turns into smoke.
 */
export function fxMaterial({ uniforms = {}, vertexShader, fragmentShader, ...rest }) {
  return new THREE.ShaderMaterial({
    uniforms: {
      fogColor: { value: new THREE.Color() },
      fogNear: { value: 1 },
      fogFar: { value: 2000 },
      fogDensity: { value: 0.00025 },
      ...uniforms,
    },
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    fog: true,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    ...rest,
  });
}

export const VERT_HEAD = /* glsl */`
#include <common>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
`;
export const VERT_TAIL = /* glsl */`
#include <logdepthbuf_vertex>
#include <fog_vertex>
`;
export const FRAG_HEAD = /* glsl */`
#include <common>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
`;
/** Expects `vec3 col` (linear, may be HDR), `float a` (coverage) and `float add` (0 = normal, 1 = additive). */
export const FRAG_TAIL = /* glsl */`
#include <logdepthbuf_fragment>
#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogF = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
  #else
    float fogF = smoothstep(fogNear, fogFar, vFogDepth);
  #endif
  col = mix(col, fogColor, fogF * (1.0 - add));
  a *= 1.0 - fogF * add;
#endif
gl_FragColor = vec4(col, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1.0 - add));
`;

/** Heat 0..1 to light: soot, deep red, orange, yellow-white. Capped so overlapping fire keeps its colour. */
export const FIRE_RAMP = /* glsl */`
vec3 fireRamp(float h) {
  h = clamp(h, 0.0, 1.0);
  return vec3(1.75 * smoothstep(0.06, 0.66, h), 0.62 * smoothstep(0.16, 0.92, h) + 0.4 * smoothstep(0.8, 1.0, h), 0.03 * h + 0.24 * smoothstep(0.84, 1.0, h));
}`;
/** Light sprites sit in a 4x2 atlas: cell number to texture coordinates. */
export const GLOW_CELL = '(uv + vec2(mod(cell, 4.0), floor(cell * 0.25 + 0.01))) * vec2(0.25, 0.5)';

/**
 * Fixed-capacity instanced pool in one interleaved buffer. Instances are written once at spawn and animated
 * entirely in the vertex shader from a shared clock; the oldest is overwritten when full.
 */
export class InstancePool {
  constructor({ base, capacity, layout, material, renderOrder = 0 }) {
    const geo = new THREE.InstancedBufferGeometry();
    if (base.index) geo.setIndex(base.index);
    for (const name of Object.keys(base.attributes)) geo.setAttribute(name, base.attributes[name]);
    let stride = 0;
    for (const k in layout) stride += layout[k];
    this.stride = stride;
    this.capacity = capacity;
    this.data = new Float32Array(capacity * stride);
    this.buffer = new THREE.InstancedInterleavedBuffer(this.data, stride, 1);
    this.buffer.setUsage(THREE.DynamicDrawUsage);
    let offset = 0;
    for (const k in layout) {
      geo.setAttribute(k, new THREE.InterleavedBufferAttribute(this.buffer, layout[k], offset));
      offset += layout[k];
    }
    geo.instanceCount = 1; // one dead instance so the shader compiles on the first frame
    this.mesh = new THREE.Mesh(geo, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = renderOrder;
    this.mesh.matrixAutoUpdate = false;
    this.cursor = 0;
    this.lo = capacity;
    this.hi = -1;
    this.high = 0;
    this.deathAt = 0;
  }

  /** Returns the float offset of a fresh slot; `deathTime` lets the pool stop drawing once all are dead. */
  alloc(deathTime) {
    const i = this.cursor;
    this.cursor = i + 1 === this.capacity ? 0 : i + 1;
    if (i < this.lo) this.lo = i;
    if (i > this.hi) this.hi = i;
    if (i + 1 > this.high) this.high = i + 1;
    if (deathTime > this.deathAt) this.deathAt = deathTime;
    return i * this.stride;
  }

  /** Upload what was written since the last flush. */
  flush(time) {
    if (this.hi >= 0) {
      this.buffer.addUpdateRange(this.lo * this.stride, (this.hi - this.lo + 1) * this.stride);
      this.buffer.needsUpdate = true;
      this.lo = this.capacity;
      this.hi = -1;
    }
    if (this.high && time > this.deathAt) {
      this.high = 0;
      this.cursor = 0;
    }
    this.mesh.geometry.instanceCount = this.high;
  }

  reset() {
    this.data.fill(0);
    this.cursor = 0;
    this.high = 0;
    this.deathAt = 0;
    this.lo = 0;
    this.hi = this.capacity - 1;
    this.buffer.clearUpdateRanges();
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
