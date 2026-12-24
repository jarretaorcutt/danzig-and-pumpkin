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
  }

  dispose() {
    this.texture?.dispose();
    for (const m of this.meshes) {
      m.geometry.dispose();
      m.material.dispose();
    }
  }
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
  sys.trimType('neon', nbox, glow(), { anim: true });
  const bulb = new THREE.OctahedronGeometry(0.5, 0);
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
