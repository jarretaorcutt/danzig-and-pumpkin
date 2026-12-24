// Signs, neon, bulbs and other dressing: a canvas sign atlas, instanced trim kinds,
// and "riders" (landmark pieces that topple off when whatever holds them is smashed).
import * as THREE from 'three';
import { makeCanvas, canvasTexture, rng } from './util.js';
import { patchParts } from './parts.js';

const _dq = new THREE.Quaternion();

export const ANIM = { STEADY: 0, CHASE: 1, BLINK: 2, PULSE: 3, FLICKER: 4, TWINKLE: 5 };

/** Glowing tube lettering on a canvas. */
export function neonText(g, text, x, y, { size = 80, font = 'Impact, "Arial Black", sans-serif', color = '#ff3fb4', core = null, blur = 24, weight = '', maxWidth = 1e4, align = 'center', stroke = 0 } = {}) {
  g.save();
  g.font = `${weight} ${size}px ${font}`;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.shadowColor = color;
  g.shadowBlur = blur;
  g.fillStyle = color;
  g.fillText(text, x, y, maxWidth);
  g.fillText(text, x, y, maxWidth);
  if (stroke) {
    g.lineWidth = stroke;
    g.strokeStyle = color;
    g.strokeText(text, x, y, maxWidth);
  }
  g.shadowBlur = blur * 0.3;
  g.fillStyle = core || `#${new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.45).getHexString()}`;
  g.fillText(text, x, y, maxWidth);
  g.restore();
}

export class SignAtlas {
  constructor(size = 2048) {
    this.size = size;
    const [c, g] = makeCanvas(size, size);
    this.canvas = c;
    this.g = g;
    this.x = 0;
    this.y = 0;
    this.row = 0;
    this.quads = { solid: [], glow: [] };
    this.meshes = [];
  }

  /** Reserve w*h pixels and draw into them. Returns UVs. */
  rect(w, h, draw) {
    const pad = 4;
    if (this.x + w + pad > this.size) {
      this.x = 0;
      this.y += this.row + pad;
      this.row = 0;
    }
    if (this.y + h > this.size) console.warn('world: sign atlas is full');
    const g = this.g;
    g.save();
    g.translate(this.x, this.y);
    g.beginPath();
    g.rect(0, 0, w, h);
    g.clip();
    draw(g, w, h);
    g.restore();
    const S = this.size;
    const r = { u0: this.x / S, u1: (this.x + w) / S, v0: 1 - (this.y + h) / S, v1: 1 - this.y / S };
    this.x += w + pad;
    this.row = Math.max(this.row, h);
    return r;
  }

  /** Hang a sign: centre (x,y,z), size w*h in metres, facing yaw. layer 'solid' or 'glow'. */
  add(rect, { x, y, z, w, h, yaw = 0, part = 0, anim = [0, 0, 0], layer = 'solid' }) {
    this.quads[layer].push({ rect, x, y, z, w, h, yaw, part, anim });
  }

  build(group, U) {
    const tex = canvasTexture(this.canvas, { aniso: 8 });
    this.texture = tex;
    for (const layer of ['solid', 'glow']) {
      const list = this.quads[layer];
      if (!list.length) continue;
      const n = list.length;
      const pos = new Float32Array(n * 12);
      const uv = new Float32Array(n * 8);
      const part = new Float32Array(n * 4);
      const anim = new Float32Array(n * 12);
      const idx = new Uint32Array(n * 6);
      list.forEach((s, i) => {
        const cx = Math.cos(s.yaw), sx = Math.sin(s.yaw);
        const hw = s.w / 2, hh = s.h / 2;
        const corners = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
        corners.forEach(([a, b], k) => {
          pos.set([s.x + a * cx, s.y + b, s.z - a * sx], i * 12 + k * 3);
          part[i * 4 + k] = s.part;
          anim.set(s.anim, i * 12 + k * 3);
        });
        const r = s.rect;
        uv.set([r.u0, r.v0, r.u1, r.v0, r.u1, r.v1, r.u0, r.v1], i * 8);
        idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
      });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      geo.setAttribute('aPart', new THREE.BufferAttribute(part, 1));
      geo.setAttribute('aAnim', new THREE.BufferAttribute(anim, 3));
      geo.setIndex(new THREE.BufferAttribute(idx, 1));
      const mat = layer === 'solid'
        ? new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.4, color: new THREE.Color(0.92, 0.92, 0.92) })
        : new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: new THREE.Color(1.05, 1.05, 1.05) });
      patchParts(mat, U, { anim: true });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      mesh.name = `world-signs-${layer}`;
      group.add(mesh);
      this.meshes.push(mesh);
    }
    if (!this.low && this.quads.solid.length) this._halos(group, U, tex);
  }

  /** Light spilling from every sign onto the wall around it, in the sign's own colours (a very blurred copy of it). */
  _halos(group, U, tex) {
    const list = this.quads.solid, n = list.length;
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    const a = new Float32Array(n * 4), b = new Float32Array(n * 4), c = new Float32Array(n * 4);
    list.forEach((s, i) => {
      a.set([s.x, s.y, s.z, s.yaw], i * 4);
      b.set([s.w / 2, s.h / 2, s.part, 0], i * 4);
      c.set([s.rect.u0, s.rect.v0, s.rect.u1, s.rect.v1], i * 4);
    });
    geo.setAttribute('aPos', new THREE.InstancedBufferAttribute(a, 4));
    geo.setAttribute('aDim', new THREE.InstancedBufferAttribute(b, 4));
    geo.setAttribute('aRect', new THREE.InstancedBufferAttribute(c, 4));
    geo.instanceCount = n;
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uParts: U.uParts, uMap: { value: tex } },
      vertexShader: /* glsl */`
        attribute vec4 aPos, aDim, aRect; uniform sampler2D uParts;
        varying vec2 vQ; varying vec2 vHalf; varying vec4 vRect; varying float vOn;
        void main() {
          vec4 part = texelFetch(uParts, ivec2(int(aDim.z + 0.5), 0), 0);
          float r = clamp(aDim.y * 0.9, 1.5, 4.5);
          vHalf = aDim.xy; vRect = aRect;
          vQ = position.xy * (aDim.xy + r);
          vec3 t = vec3(cos(aPos.w), 0.0, -sin(aPos.w)), nn = vec3(sin(aPos.w), 0.0, cos(aPos.w));
          vec3 p = aPos.xyz + t * vQ.x + vec3(0.0, vQ.y - part.g, 0.0) + nn * 0.12;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vOn = part.b > 0.5 ? 0.0 : (1.0 - part.r) * exp(mv.z * 0.003);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D uMap; varying vec2 vQ; varying vec2 vHalf; varying vec4 vRect; varying float vOn;
        void main() {
          float r = clamp(vHalf.y * 0.9, 1.5, 4.5);
          vec2 d = max(abs(vQ) - vHalf, 0.0);
          float f = clamp(1.0 - length(d) / r, 0.0, 1.0);
          vec2 uv = mix(vRect.xy, vRect.zw, clamp(vQ / vHalf * 0.5 + 0.5, 0.12, 0.88));
          vec3 c = textureLod(uMap, uv, 5.0).rgb;
          gl_FragColor = vec4(c * f * f * 0.5 * vOn, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.name = 'world-signs-halo';
    group.add(mesh);
    this.meshes.push(mesh);
  }

  dispose() {
    this.texture?.dispose();
    for (const m of this.meshes) {
      m.geometry.dispose();
      m.material.dispose();
    }
  }
}

/** Shade a stretched box as a round glass tube: a white-hot core, saturated colour towards the rim. */
function tubeShading(mat) {
  const base = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh) => {
    base(sh);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTw; varying vec4 vTc; varying vec3 vTl;')
      .replace('#include <project_vertex>', /* glsl */`#include <project_vertex>
        {
          mat4 im = modelMatrix * instanceMatrix;
          vec3 s = vec3(length(im[0].xyz), length(im[1].xyz), length(im[2].xyz));
          vec3 ax = s.x >= s.y && s.x >= s.z ? im[0].xyz : (s.y >= s.z ? im[1].xyz : im[2].xyz);
          float mx = max(s.x, max(s.y, s.z)), mn = min(s.x, min(s.y, s.z));
          vTl = ax / max(mx, 1e-4);
          vTc = vec4(im[3].xyz, max(s.x + s.y + s.z - mx - mn, 1e-3) * 0.5);
          vTw = (im * vec4(transformed, 1.0)).xyz;
          vTc.y -= vPart.g;
        }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTw; varying vec4 vTc; varying vec3 vTl;')
      .replace('#include <opaque_fragment>', /* glsl */`
        {
          vec3 k = cross(vTw - cameraPosition, vTl);
          float d = abs(dot(vTc.xyz - cameraPosition, k)) / max(length(k), 1e-3) / vTc.w;
          float core = smoothstep(0.62, 0.0, d);
          float big = smoothstep(1.0, 0.5, vTc.w);   // wide panels stay flat
          float m = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b));
          outgoingLight = mix(outgoingLight, outgoingLight * (0.66 + 0.44 * core) + vec3(m) * core * 0.55, big);
        }
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'world-neon-2';
  return mat;
}

/** Soft coloured glow round every tube: a strip that always turns to the camera. */
function haloMaterial(U) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uParts: U.uParts, uTime: U.uTime },
    vertexShader: /* glsl */`
      attribute float aPart; attribute vec3 aAnim;
      uniform sampler2D uParts; uniform float uTime;
      varying vec3 vC; varying vec3 vS;
      void main() {
        vec4 part = texelFetch(uParts, ivec2(int(aPart + 0.5), 0), 0);
        mat4 im = modelMatrix * instanceMatrix;
        vec3 s = vec3(length(im[0].xyz), length(im[1].xyz), length(im[2].xyz));
        vec3 ax = s.x >= s.y && s.x >= s.z ? im[0].xyz : (s.y >= s.z ? im[1].xyz : im[2].xyz);
        float len = max(s.x, max(s.y, s.z));
        if (len < 0.01 || part.b > 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vC = vS = vec3(0.0); return; }
        float mn = min(s.x, min(s.y, s.z)), thick = s.x + s.y + s.z - len - mn;
        float R = 1.0 + thick * 2.6, e = min(R, len * 0.5);
        vec3 L = ax / len;
        float along = position.x * 2.0 * (len * 0.5 + e);
        vec3 P = im[3].xyz + L * along - vec3(0.0, part.g, 0.0);
        vec3 toCam = cameraPosition - P;
        vec3 side = cross(L, toCam);
        side /= max(length(side), 1e-3);
        P += side * position.y * 2.0 * R + toCam / max(length(toCam), 1e-3) * R * 0.75;
        // neighbouring strips overlap and cross-fade, so a long run has no seams
        vS = vec3(position.y * 2.0, (len * 0.5 + e - abs(along)) / (2.0 * e), (len * 0.5 + e) / (2.0 * e));
        vS.y = position.x;
        float m = aAnim.x, ph = aAnim.y, sp = aAnim.z, k = 1.0;
        if (m > 3.5 && m < 4.5) { float h = fract(sin(floor(uTime * 14.0) * 12.9898 + ph * 78.233) * 43758.5453); k = h < 0.05 ? 0.18 : 1.0; }
        else if (m > 2.5 && m < 3.5) k = 0.68 + 0.32 * sin((uTime * sp + ph) * 6.2831);
        else if (m > 1.5 && m < 2.5) k = fract(uTime * sp + ph) < 0.5 ? 1.0 : 0.12;
        else if (m > 0.5 && m < 1.5) k = fract(ph - uTime * sp) < 0.42 ? 1.0 : 0.16;
        if (part.a > 0.0 && fract(sin(floor(uTime * 18.0) * 91.7 + ph * 17.3) * 9631.7) < part.a) k *= 0.08;
        vec4 mv = viewMatrix * vec4(P, 1.0);
        vC = k * (1.0 - part.r) * exp(mv.z * 0.003) * instanceColor;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vC; varying vec3 vS;
      void main() {
        float f = clamp(1.0 - abs(vS.x), 0.0, 1.0);
        float end = clamp((1.0 - abs(vS.y) * 2.0) * vS.z, 0.0, 1.0);
        gl_FragColor = vec4(vC * f * f * f * end * 0.25, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** Instanced decoration kinds shared by both cities. */
export function registerTrimTypes(sys, U) {
  const std = (extra = {}) => patchParts(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75, metalness: 0.08, ...extra }), U);
  const glow = () => patchParts(new THREE.MeshBasicMaterial({ color: 0xffffff }), U, { anim: true });
  const box = new THREE.BoxGeometry(1, 1, 1);
  box.deleteAttribute('uv');
  sys.trimType('box', box, std(), { receiveShadow: true });

  // triangular prism: a gable roof of width 1, height 1, depth 1 (ridge along z)
  const shape = new THREE.Shape();
  shape.moveTo(-0.5, 0);
  shape.lineTo(0.5, 0);
  shape.lineTo(0, 1);
  shape.closePath();
  const gable = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false });
  gable.translate(0, 0, -0.5);
  gable.deleteAttribute('uv');
  sys.trimType('gable', gable, std({ roughness: 0.85 }), { receiveShadow: true, castShadow: true });

  const cyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 14);
  cyl.deleteAttribute('uv');
  sys.trimType('cyl', cyl, std(), { receiveShadow: true });
  const cone = new THREE.ConeGeometry(0.5, 1, 14);
  cone.deleteAttribute('uv');
  sys.trimType('cone', cone, std(), { receiveShadow: true, castShadow: true });
  const pyr = new THREE.ConeGeometry(0.7071, 1, 4);
  pyr.rotateY(Math.PI / 4);
  pyr.deleteAttribute('uv');
  sys.trimType('pyramid', pyr, std(), { receiveShadow: true, castShadow: true });

  const nbox = new THREE.BoxGeometry(1, 1, 1);
  nbox.deleteAttribute('uv');
  sys.trimType('neon', nbox, tubeShading(glow()), { anim: true });
  if (sys.shadows) {
    // every slim tube also gets a halo that lives and dies with it
    const quad = new THREE.PlaneGeometry(1, 1);
    quad.deleteAttribute('uv');
    quad.deleteAttribute('normal');
    sys.trimType('halo', quad, haloMaterial(U), { anim: true });
    const trim = sys.trim;
    sys.trim = (name, o) => {
      if (name === 'neon') {
        const a = o.sx ?? 1, b = o.sy ?? 1, c = o.sz ?? 1;
        if (a + b + c - Math.max(a, b, c) - Math.min(a, b, c) < 0.95) trim.call(sys, 'halo', o);
      }
      return trim.call(sys, name, o);
    };
  }
  const bulb = sys.shadows ? new THREE.IcosahedronGeometry(0.5, 1) : new THREE.OctahedronGeometry(0.5, 0);
  bulb.deleteAttribute('uv');
  sys.trimType('bulb', bulb, glow(), { anim: true });
}

/** Give a geometry the aPart attribute so it can fade with its building. */
export function tagPart(geometry, part) {
  const n = geometry.attributes.position.count;
  geometry.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(n).fill(part), 1));
  return geometry;
}

/**
 * Landmark pieces (arch lettering, clown head, rooftop signs, clock faces). They sit still until
 * the blocks under them go, then tumble to the ground and stay as wreckage.
 */
export class Riders {
  constructor({ group, parts, sys, fx, groundHeight }) {
    this.group = group;
    this.parts = parts;
    this.sys = sys;
    this.fx = fx;
    this.groundHeight = groundHeight;
    this.list = [];
    this.rand = rng(812);
  }

  /**
   * build(part) -> Object3D positioned in the world. It falls once fewer than `need`
   * of `cells` (all from structure s) still stand. halfH/halfW size its resting pose.
   */
  add(s, cells, need, build, { halfH = 4, color = 0xffffff, tip = 1 } = {}) {
    const part = this.parts.add();
    const object = build(part);
    this.group.add(object);
    const r = { s, object, part, halfH, color, tip, state: 0, v: new THREE.Vector3(), axis: new THREE.Vector3(1, 0, 0), w: 0, bounces: 0 };
    this.list.push(r);
    this.sys.watch(s, cells, need, () => this._drop(r));
    return r;
  }

  _drop(r) {
    if (r.state) return;
    r.state = 1;
    r.object.position.y -= this.parts.get(r.part, 1);
    this.parts.set(r.part, 1, 0);
    this.parts.set(r.part, 3, 0.35);
    const p = r.object.position;
    const dx = p.x - r.s.axisX, dz = p.z - r.s.axisZ;
    const len = Math.hypot(dx, dz) || 1;
    r.v.set((dx / len) * 9 + (this.rand() - 0.5) * 6, 4, (dz / len) * 9 + (this.rand() - 0.5) * 6);
    r.axis.set((dz / len) * r.tip + (this.rand() - 0.5) * 0.4, (this.rand() - 0.5) * 0.3, (-dx / len) * r.tip + (this.rand() - 0.5) * 0.4).normalize();
    r.w = 0.7 + this.rand() * 0.9;
    this.fx.sparks(p.clone(), new THREE.Vector3(0, 1, 0), r.color, 40);
    this.fx.glass(p.clone(), 30);
  }

  update(dt) {
    for (const r of this.list) {
      if (r.state === 0) {
        this.parts.set(r.part, 0, r.s.fade);
        this.parts.set(r.part, 1, this.parts.get(r.s.partId, 1));
        continue;
      }
      if (r.state === 2) continue;
      const o = r.object;
      r.v.y -= 55 * dt;
      o.position.addScaledVector(r.v, dt);
      _dq.setFromAxisAngle(r.axis, r.w * dt);
      o.quaternion.premultiply(_dq);
      const floor = this.groundHeight(o.position.x, o.position.z) + this.sys.rubbleHeight(o.position.x, o.position.z) + r.halfH;
      if (o.position.y <= floor && r.v.y < 0) {
        o.position.y = floor;
        this.fx.dust(o.position.clone(), 2);
        this.fx.sparks(o.position.clone(), new THREE.Vector3(0, 1, 0), r.color, 30);
        if (r.bounces++ < 1 && r.v.y < -20) {
          r.v.y *= -0.2;
          r.v.x *= 0.4;
          r.v.z *= 0.4;
          r.w *= 0.4;
        } else {
          r.state = 2;
          this.parts.set(r.part, 3, 0.75);
        }
      }
    }
  }

  dispose() {
    for (const r of this.list) {
      r.object.traverse((o) => {
        if (o.isMesh) {
          o.geometry.dispose();
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) {
            m.map?.dispose();
            m.dispose();
          }
        }
      });
      r.object.removeFromParent();
    }
  }
}

/** A textured panel (double sided by building two faces) that obeys the part texture. */
export function signPanel(U, part, texture, w, h, { thickness = 0.8, edge = 0x201820, boost = 0.95, alphaTest = 0.3, box = true, anim = [0, 0, 0] } = {}) {
  const group = new THREE.Group();
  const front = new THREE.PlaneGeometry(w, h);
  tagPart(front, part);
  const n = front.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set(anim, i * 3);
  front.setAttribute('aAnim', new THREE.BufferAttribute(a, 3));
  const mat = patchParts(new THREE.MeshBasicMaterial({ map: texture, alphaTest, color: new THREE.Color(boost, boost, boost) }), U, { anim: true });
  const f = new THREE.Mesh(front, mat);
  f.position.z = thickness / 2 + 0.06;
  const back = new THREE.Mesh(front.clone(), mat.clone());
  patchParts(back.material, U, { anim: true });
  back.rotation.y = Math.PI;
  back.position.z = -thickness / 2 - 0.06;
  group.add(f, back);
  if (box) {
    const g = tagPart(new THREE.BoxGeometry(w * 0.98, h * 0.98, thickness), part);
    const m = patchParts(new THREE.MeshStandardMaterial({ color: edge, roughness: 0.6, metalness: 0.4 }), U);
    group.add(new THREE.Mesh(g, m));
  }
  return group;
}

export { canvasTexture };
