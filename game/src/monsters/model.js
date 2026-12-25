// The runtime MonsterModel: skeleton instance, per-instance materials, animation state and sockets.
import * as THREE from 'three';
import { createClips } from './anim/clips.js';
import { makePose, lerpPose, P } from './anim/pose.js';
import { Rig } from './anim/rig.js';
import { createBodyMaterial, createEyeMaterial, createFurMaterial } from './lib/materials.js';
import { createClothMaterial } from './lib/cloth.js';
import { releaseOutfit } from './costumes.js';
import { RELEASE_T } from '../core/constants.js';
import { flashLimiter } from '../core/flash.js';

const TAU = Math.PI * 2;
const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _white = new THREE.Color(0xffffff);
const HURT_TIME = 0.17, HURT_PEAK = 0.5; // a blow lights the body part of the way: the coat stays readable in a combo

const libs = new Map();
function libFor(species) {
  let lib = libs.get(species.id);
  if (!lib) {
    lib = createClips(species);
    libs.set(species.id, lib);
  }
  return lib;
}

let instanceCounter = 0;

export class Monster {
  constructor(species, geo, def, variant = 0, quality = 'high', wardrobe = null) {
    this.species = species;
    this.id = species.id;
    this.def = def;
    this.height = def?.height ?? species.height;
    this.radius = def?.radius ?? species.radius;
    this.lib = libFor(species);
    this.geo = geo;
    this.triangles = geo.triangles;
    this.variant = variant;
    this.coated = quality !== 'low';
    this.wardrobe = wardrobe; // costume id -> its pieces
    this.outfit = null;
    this.costume = null;
    this.hatRise = 0; // how far a hat stands out above the normal height: loads are carried above it

    this.root = new THREE.Group();
    this.root.name = `monster:${species.id}`;
    this.inner = new THREE.Group();
    this.root.add(this.inner);

    const bones = {};
    const bind = {};
    const list = [];
    for (const [name, parent, pos] of species.skeleton) {
      const bone = new THREE.Bone();
      bone.name = name;
      bind[name] = new THREE.Vector3(...pos);
      bone.position.copy(bind[name]);
      if (parent) { bone.position.sub(bind[parent]); bones[parent].add(bone); } else this.inner.add(bone);
      bones[name] = bone;
      list.push(bone);
    }
    this.bones = bones;
    this.bind = bind;
    this.root.updateMatrixWorld(true);
    this.skeleton = new THREE.Skeleton(list);

    const mo = { ...species.material, coated: quality !== 'low' };
    if (variant > 0) {
      const c = new THREE.Color(mo.rim);
      const hsl = {};
      c.getHSL(hsl);
      mo.rim = c.setHSL((hsl.h + 0.42) % 1, Math.max(0.6, hsl.s), hsl.l).getHex();
      mo.rimStrength = (mo.rimStrength ?? 0.3) * 1.25;
    }
    this.bodyMat = createBodyMaterial(mo);
    this.materials = [this.bodyMat];
    this.meshes = [];
    const bound = new THREE.Sphere(new THREE.Vector3(0, this.height * 0.5, 0), this.height * 1.25);
    const addMesh = (geometry, material, shadow = true) => {
      if (!geometry) return null;
      const mesh = new THREE.SkinnedMesh(geometry, material);
      mesh.castShadow = shadow;
      mesh.receiveShadow = false;
      this.inner.add(mesh);
      mesh.bind(this.skeleton, new THREE.Matrix4()); // everything is modelled in the rest pose, whenever it is put on
      mesh.boundingSphere = bound;
      this.meshes.push(mesh);
      return mesh;
    };
    this.addMesh = addMesh;
    this.bodyMesh = addMesh(geo.body, this.bodyMat);
    this.swayUniforms = { uSway: { value: new THREE.Vector3() }, uFurTime: { value: 0 } }; // for the coat and for clothes
    if (geo.fur) {
      const shells = geo.fur.userData.shells;
      this.furMat = createFurMaterial(this.bodyMat, species.fur, shells, true);
      Object.assign(this.furMat.userData.uniforms, this.swayUniforms);
      this.materials.push(this.furMat);
      const fur = this.furMesh = addMesh(geo.fur, this.furMat, false);
      const u = this.furMat.userData.uniforms;
      // fewer layers when the monster is small on screen; the geometry is shared, so set it at each draw
      fur.onBeforeRender = (renderer, scene, camera, geometry) => {
        const e = this.root.matrixWorld.elements;
        const d = Math.hypot(camera.position.x - e[12], camera.position.y - e[13], camera.position.z - e[14]) * Math.tan((camera.fov ?? 50) * 0.00873);
        // puddle reflections (drawn on their own camera layer) only need a hint of fur
        const n = !(camera.layers.mask & 1) ? 4 : Math.max(Math.ceil(shells * 0.4), Math.min(shells, Math.round(shells * this.height * 1.25 / Math.max(1, d))));
        geometry.instanceCount = n;
        u.uShells.value = n;
        u.uFurStep.value = 1 / n;
      };
    }
    if (geo.eyes) {
      const eo = { ...species.eyes };
      if (variant > 0 && eo.variantInner !== undefined) { eo.irisInner = eo.variantInner; eo.irisOuter = eo.variantOuter; }
      this.eyeMat = createEyeMaterial(eo);
      this.materials.push(this.eyeMat);
      addMesh(geo.eyes, this.eyeMat, false);
    }
    if (geo.glass) {
      this.glassMat = createBodyMaterial({ ...species.glass, transparent: true });
      this.materials.push(this.glassMat);
      const g = addMesh(geo.glass, this.glassMat, false);
      g.renderOrder = 2;
    }

    this.rig = new Rig(bones, bind, species);
    if (species.prop) {
      // a toy that appears in the paws or the mouth during some animations
      this.prop = species.prop.build();
      this.prop.visible = false;
      this.inner.add(this.prop);
    }
    // bodies are sculpted at species.height; the roster decides how big they stand in the city
    this.inner.scale.setScalar(this.height / species.height);

    this.pose = makePose(null, this.lib.stance);
    this.from = makePose(null, this.lib.stance);
    this.target = makePose(null, this.lib.stance);
    this._anim = 'idle';
    this.clip = this.lib.clips.idle;
    this.animTime = 0;
    this.dur = 1;
    this.fade = 0;
    this.fadeT = 0;

    const seed = (++instanceCounter * 1.618) % 6.28;
    this.state = { phase: 0, climbPhase: 0, speed: 0, vy: 0, grounded: true, seed };
    this.ctx = { time: seed, dt: 0, blink: 0, speed: 0, vy: 0, yawRate: 0, tailPhase: seed, twitch: 0, twitchSide: 1, anim: 'idle', t: 0, state: this.state, model: this };
    this.blinkIn = 1 + seed * 0.5;
    this.blinkT = -1;
    this.twitchIn = 2 + seed * 0.4;
    this.lastYaw = 0;
    this.flashLeft = 0;
    this.flashDur = 0.001;
    this.flashPeak = 1;
    this.clock = 0; // the player's time, for the flash limit
    this.hurts = flashLimiter();
    this.rage = false;
    this.rageAmt = 0;
    this.sway = { last: new THREE.Vector3(), pos: new THREE.Vector3(), vel: new THREE.Vector3(), fresh: true };

    this.update(1 / 60, {});
    this.lastYaw = this.root.rotation.y;
  }

  get anim() { return this._anim; }

  play(anim, { duration, fade = 0.12 } = {}) {
    let clip = this.lib.clips[anim];
    if (!clip) { anim = 'idle'; clip = this.lib.clips.idle; }
    if (clip.loop && anim === this._anim) return;
    this.from.set(this.pose);
    // unwind full turns so the blend takes the short way round
    this.from[P.bry] -= Math.round(this.from[P.bry] / TAU) * TAU;
    this.from[P.brx] -= Math.round(this.from[P.brx] / TAU) * TAU;
    this._anim = anim;
    this.clip = clip;
    this.animTime = 0;
    this.dur = Math.max(0.02, duration ?? clip.dur);
    this.fade = Math.max(0, fade);
    this.fadeT = 0;
  }

  /** `real`: seconds on the player's clock, which runs on through hit-stop and slow motion. */
  update(dt, { speed = 0, vy = 0, grounded = true, real = dt } = {}) {
    dt = Math.min(dt, 0.1);
    const st = this.state, ctx = this.ctx;
    st.speed += (speed - st.speed) * Math.min(1, dt * 12);
    st.vy = vy;
    st.grounded = grounded;
    this.animTime += dt;
    ctx.time += dt;

    const a = this._anim;
    if (a === 'walk' || a === 'carryWalk' || a === 'run') {
      const run = a === 'run';
      const stride = this.height * (run ? 0.85 : 0.45);
      const hz = Math.min(run ? 2.7 : 2.4, Math.max(run ? 1.5 : 0.75, st.speed / stride));
      st.phase = (st.phase + dt * hz * TAU) % (TAU * 64);
    }
    if (a === 'climb') st.climbPhase += dt * (6 + Math.min(5, Math.abs(vy) * 0.12));

    const clip = this.clip;
    const t = clip.loop ? 0 : Math.min(1, this.animTime / this.dur);
    clip.fn(this.target, t, this.animTime, st);

    if (this.fadeT < this.fade) {
      this.fadeT += dt;
      let w = Math.min(1, this.fadeT / this.fade);
      w = w * w * (3 - 2 * w);
      lerpPose(this.from, this.target, w, this.pose);
    } else {
      this.pose.set(this.target);
    }

    // blinking and ear twitches
    this.blinkIn -= dt;
    if (this.blinkIn <= 0) { this.blinkT = 0; this.blinkIn = 2.2 + ((ctx.time * 7.31) % 3.1); }
    let blink = 0;
    if (this.blinkT >= 0) {
      this.blinkT += dt;
      blink = this.blinkT < 0.18 ? Math.sin((this.blinkT / 0.18) * Math.PI) : 0;
      if (this.blinkT >= 0.18) this.blinkT = -1;
    }
    this.twitchIn -= dt;
    if (this.twitchIn <= 0) {
      this.twitchIn = 2 + ((ctx.time * 3.77) % 4);
      ctx.twitchSide = (ctx.time * 11) % 2 < 1 ? 1 : -1;
      ctx.twitch = 1;
    }
    ctx.twitch = Math.max(0, ctx.twitch - dt * 5);

    let dyaw = this.root.rotation.y - this.lastYaw;
    dyaw -= Math.round(dyaw / TAU) * TAU;
    this.lastYaw = this.root.rotation.y;
    ctx.yawRate = dt > 0 ? Math.max(-14, Math.min(14, dyaw / dt)) : 0;
    ctx.dt = dt;
    ctx.blink = blink;
    ctx.speed = st.speed;
    ctx.vy = vy;
    ctx.anim = a;
    ctx.t = t;
    this.rig.apply(this.pose, ctx);

    if (this.prop) {
      const sp = this.species.prop;
      const paws = sp.hands.includes(a), jaws = !paws && !!this.carryToy && sp.mouth.includes(a);
      this.prop.visible = paws || jaws;
      if (this.prop.visible) {
        const s = this.species.sockets;
        this.inner.updateWorldMatrix(true, true);
        if (paws) {
          this._socket(s.handL, _v);
          this._socket(s.handR, _w);
          _v.add(_w).multiplyScalar(0.5);
        } else this._socket(s.mouth, _v);
        this.inner.worldToLocal(_v);
        this.prop.position.copy(_v);
        this.prop.rotation.set(0, 0, Math.sin(ctx.time * 9) * 0.35);
      }
    }

    if (this.furMat || this.outfit) this._swayFur(dt, ctx.time);

    // materials: flash, rage and glow
    this.clock += real;
    this.flashLeft = Math.max(0, this.flashLeft - real);
    const flash = this.flashLeft > 0 ? Math.min(1, (this.flashLeft / this.flashDur) * 1.4) * this.flashPeak : 0;
    this.rageAmt += ((this.rage ? 1 : 0) - this.rageAmt) * Math.min(1, dt * 6);
    const pulse = this.rageAmt * (0.68 + 0.32 * Math.sin(ctx.time * 9));
    const glow = this.pose[P.glow];
    const u = this.bodyMat.userData.uniforms;
    u.uFlash.value = flash;
    u.uRage.value = pulse;
    u.uGlow.value = 1 + glow * 1.6 + pulse * 1.2;
    if (this.glassMat) {
      const g = this.glassMat.userData.uniforms;
      g.uFlash.value = flash;
      g.uRage.value = pulse * 0.5;
      g.uGlow.value = 1 + glow + pulse;
    }
    if (this.eyeMat) {
      const e = this.eyeMat.userData.uniforms;
      const base = this.species.eyes.glow ?? 0.5;
      e.uGlow.value = base * (1 + glow * 2.6) + pulse * 1.5;
      e.uFlash.value = flash;
      if (this.bones.lidUL) e.uLid.value = -this.bones.lidUL.rotation.x;
    }
  }

  /**
   * Dress up, change or undress (null). locked: a costume that is not won yet shows only as a dark shape.
   * Costumes are extra skinned pieces on the same skeleton; the body leaves out what they cover.
   */
  setCostume(id, { locked = false } = {}) {
    const next = id && this.wardrobe ? this.wardrobe(id) : null, old = this.outfit;
    if (next !== old) {
      if (next) next.users++;
      if (this.clothMesh) {
        this.clothMesh.removeFromParent();
        this.meshes.splice(this.meshes.indexOf(this.clothMesh), 1);
        this.clothMesh = null;
      }
      this.bodyMesh.geometry = next ? next.body : this.geo.body;
      if (this.furMesh) this.furMesh.geometry = next ? next.fur : this.geo.fur;
      if (next) {
        if (!this.clothMat) {
          this.clothMat = createClothMaterial(this.bodyMat, this.swayUniforms, { coated: this.coated, hue: this.variant > 0 ? 2.4 : 0, rim: { rim: this.bodyMat.userData.uniforms.uRimColor.value, rimStrength: 0.22, rimPower: 3 } });
          this.materials.push(this.clothMat);
        }
        this.clothMesh = this.addMesh(next.mesh, this.clothMat);
      }
      this.outfit = next;
      this.triangles = this.geo.triangles + (next ? next.triangles - next.saved : 0);
      if (old) releaseOutfit(old);
    }
    this.costume = next ? id : null;
    this.hatRise = next ? Math.max(0, next.top - Math.max(this.geo.body.boundingBox.max.y, this.species.height * 1.08)) * (this.height / this.species.height) : 0;
    if (this.clothMat) this.clothMat.userData.uniforms.uMask.value = locked ? 1 : 0;
  }

  /** Fur and loose cloth lag behind the body on a soft spring, in the body's own axes. */
  _swayFur(dt, time) {
    const s = this.sway, u = this.swayUniforms;
    u.uFurTime.value = time;
    if (s.fresh || dt <= 0) { s.last.copy(this.root.position); s.fresh = false; return; }
    _v.subVectors(this.root.position, s.last).divideScalar(dt).multiplyScalar(-0.011);
    s.last.copy(this.root.position);
    if (_v.lengthSq() > 0.64) _v.setLength(0.8);
    _q.copy(this.root.quaternion).invert();
    _v.applyQuaternion(_q);
    _v.x -= this.ctx.yawRate * 0.03;
    s.vel.addScaledVector(_w.subVectors(_v, s.pos), dt * 90).multiplyScalar(Math.max(0, 1 - dt * 9));
    s.pos.addScaledVector(s.vel, dt);
    if (s.pos.lengthSq() > 1) s.pos.setLength(1);
    u.uSway.value.copy(s.pos);
  }

  getSocket(name, out = new THREE.Vector3()) {
    const s = this.species.sockets;
    if (name === 'carry') {
      const hat = this.hatRise * this.root.scale.y;
      const carrying = this._anim === 'carryIdle' || this._anim === 'carryWalk'
        || (this._anim === 'carryThrow' && this.animTime / this.dur <= RELEASE_T + 0.02);
      if (carrying) {
        this._socket(s.handL, out);
        this._socket(s.handR, _w);
        out.add(_w).multiplyScalar(0.5);
        // rest the load just clear of the head, even for short-armed monsters
        this.root.updateWorldMatrix(true, false);
        out.y = Math.max(out.y + this.height * 0.1, this.root.matrixWorld.elements[13] + this.height * 1.1 + hat);
        return out;
      }
      this.root.updateWorldMatrix(true, false);
      return out.set(0, this.height * 1.14, 0).applyMatrix4(this.root.matrixWorld);
    }
    if (name === 'grab') {
      this._socket(s.handL, out);
      this._socket(s.handR, _w);
      out.add(_w).multiplyScalar(0.5);
      this.root.getWorldQuaternion(_q);
      _v.set(0, 0, 1).applyQuaternion(_q);
      return out.addScaledVector(_v, this.radius * 0.45);
    }
    return this._socket(s[name] || s.chest, out);
  }

  _socket(def, out) {
    const [boneName, point] = def;
    const bone = this.bones[boneName] || this.bones.chest;
    bone.updateWorldMatrix(true, false);
    const b = this.bind[bone.name];
    return out.set(point[0] - b.x, point[1] - b.y, point[2] - b.z).applyMatrix4(bone.matrixWorld);
  }

  flash(colorHex = 0xffffff, seconds = 0.15, peak = 1) {
    const c = this.bodyMat.userData.uniforms.uFlashColor.value;
    c.set(colorHex ?? _white);
    if (this.eyeMat) this.eyeMat.userData.uniforms.uFlashColor.value.copy(c);
    if (this.glassMat) this.glassMat.userData.uniforms.uFlashColor.value.copy(c);
    this.flashDur = Math.max(0.02, seconds);
    this.flashLeft = this.flashDur;
    this.flashPeak = peak;
  }

  /** A blow landed: a short warm flash, unless there were three in the last second already. */
  hurt() {
    if (this.hurts.allow(this.clock)) this.flash(0xff5040, HURT_TIME, HURT_PEAK);
  }

  setRage(on) { this.rage = !!on; }

  /** Immune after a knockdown: a steady glow round the edge of the body, 0..1. The coat's shells share the uniform. */
  setGuard(level) {
    this.bodyMat.userData.uniforms.uGuard.value = level;
    if (this.glassMat) this.glassMat.userData.uniforms.uGuard.value = level;
  }

  dispose() {
    this.root.removeFromParent();
    if (this.outfit) { releaseOutfit(this.outfit); this.outfit = null; }
    for (const m of this.materials) m.dispose();
    this.prop?.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    this.skeleton.dispose();
    // geometry is cached and shared between instances
  }
}
