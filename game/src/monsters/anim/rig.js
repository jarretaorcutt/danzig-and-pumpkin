// Turns a pose into bone transforms: two-bone IK for arms and digitigrade legs, lids, jaw, tail and ears.
// Every bone has identity rotation in the bind pose, so "rotation" means rotation from the sculpted shape.
import * as THREE from 'three';
import { P } from './pose.js';

const V = () => new THREE.Vector3();
const Q = () => new THREE.Quaternion();

const _e = new THREE.Euler();
const _q1 = Q(), _q2 = Q(), _qHips = Q(), _qChest = Q(), _qUp = Q(), _qLo = Q(), _qP = Q();
const _m1 = new THREE.Matrix4(), _mHips = new THREE.Matrix4(), _mChest = new THREE.Matrix4(), _mInv = new THREE.Matrix4(), _mB = new THREE.Matrix4();
const _mT = new THREE.Matrix4(), _mL = new THREE.Matrix4(), _j = V(), _root = V();
const _S = V(), _T = V(), _E = V(), _d = V(), _perp = V(), _pole = V(), _x = V(), _n = V(), _z = V(), _v = V(), _w = V();
const _ONE = V().set(1, 1, 1);

function quatEuler(q, x, y, z, order = 'XYZ') {
  return q.setFromEuler(_e.set(x, y, z, order));
}

function basis(out, dir, hinge) {
  // columns: along-bone, hinge normal (orthogonalised), their cross
  _x.copy(dir).normalize();
  _n.copy(hinge).addScaledVector(_x, -hinge.dot(_x));
  if (_n.lengthSq() < 1e-6) _n.set(1, 0, 0).addScaledVector(_x, -_x.x);
  _n.normalize();
  _z.crossVectors(_x, _n);
  return out.makeBasis(_x, _n, _z);
}

/** Precomputed data for a two-bone chain whose bind positions are s (root), e (middle), h (end). */
function chainData(s, e, h, pole) {
  const up = e.clone().sub(s), lo = h.clone().sub(e);
  const hinge = V().crossVectors(up, pole).normalize();
  const B0 = basis(new THREE.Matrix4(), up, hinge).clone().transpose();
  const B1 = basis(new THREE.Matrix4(), lo, hinge).clone().transpose();
  return { a: up.length(), b: lo.length(), hinge, B0, B1 };
}

/**
 * Solve so that the chain rooted at S reaches T with the middle joint pushed toward pole.
 * Writes parent-space upper quaternion and upper-space lower quaternion.
 */
function solve(chain, S, T, pole, qUpper, qLower) {
  const { a, b } = chain;
  _d.subVectors(T, S);
  let dist = _d.length();
  if (dist < 1e-4) { _d.set(0, -1, 0); dist = 1e-4; }
  _d.divideScalar(dist);
  const dc = Math.min(a + b - 0.001, Math.max(Math.abs(a - b) + 0.05, dist));
  const cosA = Math.min(1, Math.max(-1, (a * a + dc * dc - b * b) / (2 * a * dc)));
  const sinA = Math.sqrt(1 - cosA * cosA);
  _perp.copy(pole).addScaledVector(_d, -pole.dot(_d));
  if (_perp.lengthSq() < 1e-6) _perp.set(0, 0, 1).addScaledVector(_d, -_d.z);
  _perp.normalize();
  _E.copy(S).addScaledVector(_d, a * cosA).addScaledVector(_perp, a * sinA);
  // hinge normal of the current bend plane (same handedness as cross(upper, pole))
  _w.crossVectors(_d, _perp).normalize();
  _v.subVectors(_E, S);
  basis(_mB, _v, _w).multiply(chain.B0);
  qUpper.setFromRotationMatrix(_mB);
  // lower bone, expressed in the upper bone's frame (hinge stays fixed there)
  _v.copy(S).addScaledVector(_d, dc).sub(_E).applyQuaternion(_q1.copy(qUpper).invert());
  basis(_mB, _v, chain.hinge).multiply(chain.B1);
  qLower.setFromRotationMatrix(_mB);
}

export class Rig {
  constructor(bones, bind, species) {
    this.b = bones;
    this.bind = bind;
    this.sp = species;
    this.H = species.height;
    this.local = {};
    for (const [name, parent] of species.skeleton) {
      this.local[name] = parent ? bind[name].clone().sub(bind[parent]) : bind[name].clone();
    }
    this.arms = [];
    for (const [suf, side] of [['L', 1], ['R', -1]]) {
      const ua = bind['ua' + suf];
      if (!ua) continue;
      const fa = bind['fa' + suf], ha = bind['ha' + suf];
      const pole = V().set(side * 0.7, -0.35, -0.65).normalize();
      const chain = chainData(ua, fa, ha, pole);
      const pawDir = V().fromArray(species.pawDir ? [side * species.pawDir[0], species.pawDir[1], species.pawDir[2]] : ha.clone().sub(fa).toArray()).normalize();
      const ground = Q().setFromUnitVectors(pawDir, V().set(0, -0.12, 1).normalize());
      this.arms.push({ suf, side, chain, len: chain.a + chain.b, ground, S: V() });
    }
    this.legs = [];
    for (const [suf, side] of [['L', 1], ['R', -1]]) {
      const th = bind['th' + suf];
      if (!th) continue;
      const sh = bind['sh' + suf], mt = bind['mt' + suf], ft = bind['ft' + suf];
      const lp = species.legPole || [0.12, 0, 1];
      const pole = V().set(side * lp[0], lp[1], lp[2]).normalize();
      const chain = chainData(th, sh, mt, pole);
      const meta = ft.clone().sub(mt);
      this.legs.push({ suf, side, chain, meta, foot: ft.clone(), len: chain.a + chain.b + meta.length(), S: V() });
    }
    this.tail = [];
    for (let i = 0; bones['tail' + i]; i++) this.tail.push({ bone: bones['tail' + i], x: 0, y: 0, vx: 0, vy: 0 });
    this.necks = ['neck', 'neck2', 'neck3'].filter((n) => bones[n]);
    this.ears = ['L', 'R'].filter((s) => bones['ear' + s]).map((s) => ({ a: bones['ear' + s], b: bones['ear' + s + '2'] || null, side: s === 'L' ? 1 : -1, x: 0, vx: 0, z: 0, vz: 0 }));
    this.lids = ['L', 'R'].filter((s) => bones['lidU' + s]).map((s) => ({ up: bones['lidU' + s], lo: bones['lidL' + s], side: s === 'L' ? 1 : -1 }));
    // where the tail ends, relative to its last bone, for keeping it out of the ground
    const n = this.tail.length;
    if (n) {
      const last = bind['tail' + (n - 1)];
      const s = species.sockets?.tail;
      const end = species.tailEnd || (s && s[0] === 'tail' + (n - 1) ? s[1] : null);
      this.tailTip = end ? V().set(end[0] - last.x, end[1] - last.y, end[2] - last.z) : V();
    }
    this.headPrev = V();
    this.headVel = V();
    this.first = true;
  }

  apply(p, ctx) {
    const b = this.b, H = this.H, sp = this.sp;
    const { time, dt, blink, speed, vy, yawRate } = ctx;

    // whole body
    const body = b.body;
    quatEuler(body.quaternion, p[P.brx], p[P.bry], p[P.brz], 'YXZ');
    _v.set(0, p[P.bpiv] * H, 0);
    _w.copy(_v).applyQuaternion(body.quaternion);
    body.position.set(p[P.bx] * H, p[P.by] * H, p[P.bz] * H).add(_v).sub(_w);

    const hips = b.hips;
    hips.position.copy(this.local.hips);
    hips.position.x += p[P.hx] * H; hips.position.y += p[P.hy] * H; hips.position.z += p[P.hz] * H;
    quatEuler(hips.quaternion, p[P.hrx], p[P.hry], p[P.hrz], 'YXZ');
    const shake = p[P.shake];
    const jx = shake ? Math.sin(time * 61) * shake * 0.035 : 0;
    const jz = shake ? Math.sin(time * 47 + 1.3) * shake * 0.035 : 0;
    quatEuler(b.spine.quaternion, p[P.srx], p[P.sry], p[P.srz], 'YXZ');
    quatEuler(b.chest.quaternion, p[P.crx] + jx, p[P.cry], p[P.crz] + jz, 'YXZ');
    const nn = this.necks.length || 1;
    for (const n of this.necks) quatEuler(b[n].quaternion, p[P.nrx] / nn, p[P.nry] / nn, p[P.nrz] / nn, 'YXZ');
    quatEuler(b.head.quaternion, p[P.erx] - jx, p[P.ery], p[P.erz] + jz * 1.5, 'YXZ');

    // face
    const jaw = Math.max(0, p[P.jaw]);
    if (b.jaw) b.jaw.quaternion.setFromAxisAngle(_v.set(1, 0, 0), jaw * (sp.jawMax ?? 0.6));
    if (b.tongue) {
      const t = p[P.tongue];
      b.tongue.position.copy(this.local.tongue);
      b.tongue.position.z += t * (sp.tongueOut ?? 1.2);
      b.tongue.position.y -= t * 0.1;
      b.tongue.scale.setScalar(t > 0.02 ? 1 : 0.8);
      quatEuler(b.tongue.quaternion, t * 0.35 + Math.sin(time * 13) * 0.09 * t, 0, 0);
    }
    const open = p[P.eyes] * (1 - blink);
    const glare = p[P.glare];
    for (const l of this.lids) {
      const lid = sp.lids;
      const up = lid.closed + (lid.open - lid.closed) * open;
      quatEuler(l.up.quaternion, up, 0, l.side * (lid.tilt + glare * 0.3), 'ZXY');
      if (l.lo) quatEuler(l.lo.quaternion, lid.lowerOpen + (lid.lowerClosed - lid.lowerOpen) * Math.max(0, Math.min(1, 1 - open + glare * 0.2)), 0, 0);
    }

    // ears
    const earBack = p[P.ears];
    if (this.ears.length) {
      b.head.updateWorldMatrix(true, false);
      _v.setFromMatrixPosition(b.head.matrixWorld);
      if (this.first) this.headPrev.copy(_v);
      const vyh = (_v.y - this.headPrev.y) / Math.max(dt, 1e-3);
      const acc = Math.max(-60, Math.min(60, vyh - this.headVel.y));
      this.headVel.y = vyh;
      this.headPrev.copy(_v);
      const flop = sp.earFlop ?? 0.1;
      const step = Math.min(dt, 0.033);
      for (const e of this.ears) {
        const drive = Math.max(-1, Math.min(1, (vy || 0) * 0.015 + vyh * 0.02 + acc * 0.008)) * flop;
        e.vx += ((drive - e.x) * 90 - e.vx * 7) * step;
        e.x += e.vx * step;
        e.x = Math.max(-1.2, Math.min(1.2, e.x));
        const zt = Math.max(-1, Math.min(1, (yawRate || 0) * 0.15)) * flop;
        e.vz += ((zt - e.z) * 80 - e.vz * 8) * step;
        e.z += e.vz * step;
        const twitch = ctx.twitchSide === e.side ? ctx.twitch : 0;
        quatEuler(e.a.quaternion, -earBack * 0.65 + twitch * 0.25 + (e.b ? 0 : e.x * 0.5), 0, -e.side * (earBack * 0.45) + e.side * twitch * 0.15 + e.z * 0.4, 'ZXY');
        if (e.b) quatEuler(e.b.quaternion, e.x * 0.4, 0, e.side * (e.x * 0.9 + Math.max(0, earBack) * -0.2) + e.z, 'ZXY');
      }
    }

    // tail
    const nt = this.tail.length;
    if (nt) {
      const up = p[P.tup], curl = p[P.tcurl], amp = p[P.tamp], spd = p[P.tspd];
      ctx.tailPhase += dt * spd;
      const step = Math.min(dt, 0.033);
      const tx = Math.max(-0.5, Math.min(0.5, -(vy || 0) * 0.004 - (speed || 0) * 0.0012));
      const ty = Math.max(-0.7, Math.min(0.7, -(yawRate || 0) * 0.14));
      for (let i = 0; i < nt; i++) {
        const s = this.tail[i];
        const k = (i + 1) / nt;
        const gx = i === 0 ? tx : this.tail[i - 1].x * 0.5 + tx * 0.6;
        const gy = i === 0 ? ty : this.tail[i - 1].y * 0.5 + ty * 0.6;
        s.vx += ((gx - s.x) * 55 - s.vx * 6) * step;
        s.vy += ((gy - s.y) * 55 - s.vy * 6) * step;
        s.x += s.vx * step; s.y += s.vy * step;
        const base = i === 0 ? up * 0.6 : i === 1 ? up * 0.4 : 0;
        const rx = base + curl * k * k * 0.75 + (s.x * 1.4) / nt * 2;
        const ry = Math.sin(ctx.tailPhase - i * 0.65) * amp * (0.25 + k * 0.5) + (s.y * 2) / nt * 2;
        quatEuler(s.bone.quaternion, rx, ry, 0, 'YXZ');
      }
    }

    // chest transform in body space (for body-space hand targets and paw orientation)
    _mHips.compose(hips.position, hips.quaternion, _ONE);
    _m1.compose(this.local.spine, b.spine.quaternion, _ONE);
    _mChest.multiplyMatrices(_mHips, _m1);
    _m1.compose(this.local.chest, b.chest.quaternion, _ONE);
    _mChest.multiply(_m1);
    _mInv.copy(_mChest).invert();
    _qChest.copy(hips.quaternion).multiply(b.spine.quaternion).multiply(b.chest.quaternion);

    // arms
    for (const arm of this.arms) {
      const { suf, side, chain } = arm;
      const L = suf === 'L';
      _S.copy(this.local['ua' + suf]);
      const w = p[L ? P.alw : P.arw];
      _T.set(side * p[L ? P.alx : P.arx], p[L ? P.aly : P.ary], p[L ? P.alz : P.arz]).multiplyScalar(arm.len).add(_S);
      if (w > 0.001) {
        _v.set(side * p[L ? P.albx : P.arbx], p[L ? P.alby : P.arby], p[L ? P.albz : P.arbz]).multiplyScalar(H).applyMatrix4(_mInv);
        _T.lerp(_v, w);
      }
      // big hands must not sink into the street
      if (sp.handFloor && Math.abs(p[P.brx]) < 0.5 && p[P.palm] < 0.5) {
        _v.copy(_T).applyMatrix4(_mChest);
        const floor = sp.handFloor * H - p[P.by] * H;
        if (_v.y < floor) { _v.y = floor; _T.copy(_v).applyMatrix4(_mInv); }
      }
      const swivel = p[L ? P.ell : P.elr];
      _pole.set(side * (0.7 + swivel), -0.35, -0.65).normalize();
      if (w > 0.5) _pole.applyQuaternion(_q2.copy(_qChest).invert());
      const ua = b['ua' + suf], fa = b['fa' + suf], ha = b['ha' + suf];
      solve(chain, _S, _T, _pole, ua.quaternion, fa.quaternion);
      const wx = p[L ? P.wlx : P.wrx], wy = p[L ? P.wly : P.wry], wz = p[L ? P.wlz : P.wrz];
      quatEuler(ha.quaternion, wx, side * wy, side * wz, 'XYZ');
      const palm = p[P.palm];
      if (palm > 0.001) {
        _qP.copy(_qChest).multiply(ua.quaternion).multiply(fa.quaternion).invert().multiply(arm.ground);
        ha.quaternion.slerp(_qP, Math.min(1, palm));
      }
      const cl = b['cl' + suf];
      if (cl && !sp.pincers) cl.scale.setScalar(0.45 + 0.75 * p[L ? P.cll : P.clr]);
      else if (cl) cl.quaternion.setFromAxisAngle(_v.set(1, 0, 0), -p[L ? P.cll : P.clr] * 0.75);
    }

    // legs
    _qHips.copy(hips.quaternion);
    _mInv.copy(_mHips).invert();
    for (const leg of this.legs) {
      const { suf, side, chain } = leg;
      const L = suf === 'L';
      const pitch = p[L ? P.flp : P.frp];
      _qP.setFromAxisAngle(_v.set(1, 0, 0), pitch);
      _T.set(side * p[L ? P.flx : P.frx], p[L ? P.fly : P.fry], p[L ? P.flz : P.frz]).multiplyScalar(leg.len).add(leg.foot);
      _v.copy(leg.meta).applyQuaternion(_qP);
      _T.sub(_v).applyMatrix4(_mInv);
      _S.copy(this.local['th' + suf]);
      const lp = sp.legPole || [0.12, 0, 1];
      _pole.set(side * lp[0], lp[1], lp[2]).normalize().applyQuaternion(_q2.copy(_qHips).invert());
      const th = b['th' + suf], sh = b['sh' + suf], mt = b['mt' + suf], ft = b['ft' + suf];
      solve(chain, _S, _T, _pole, th.quaternion, sh.quaternion);
      _qUp.copy(_qHips).multiply(th.quaternion).multiply(sh.quaternion).invert();
      mt.quaternion.copy(_qUp).multiply(_qP);
      _qLo.setFromAxisAngle(_v.set(1, 0, 0), pitch * 0.6);
      ft.quaternion.copy(_qP).invert().multiply(_qLo);
    }

    if (sp.animate) sp.animate(this, p, ctx);
    if (this.tail.length) this.clearTail();
    this.first = false;
  }

  /**
   * Swing the whole tail from its root just enough that no joint goes below the road, whichever way
   * up the body is.
   */
  clearTail() {
    const b = this.b, n = this.tail.length, clear = this.sp.tailClear ?? 0.8;
    for (let pass = 0; pass < 2; pass++) {
      _mT.compose(b.body.position, b.body.quaternion, _ONE);
      _mT.multiply(_mL.compose(b.hips.position, b.hips.quaternion, _ONE));
      let turn = 0;
      for (let i = 0; i <= n; i++) {
        if (i < n) {
          _mT.multiply(_mL.compose(this.local['tail' + i], this.tail[i].bone.quaternion, _ONE));
          _j.setFromMatrixPosition(_mT);
        } else _j.copy(this.tailTip).applyMatrix4(_mT);
        if (i === 0) { _root.copy(_j); continue; }
        const want = clear * (1 - (i / (n + 1)) * 0.6);
        if (_j.y >= want) continue;
        _d.subVectors(_j, _root);
        const len = _d.length();
        if (len < 0.5) continue;
        const a = Math.asin(Math.max(-1, Math.min(1, (want - _root.y) / len))) - Math.asin(Math.max(-1, Math.min(1, _d.y / len)));
        if (a > turn) {
          turn = a;
          _n.set(-_d.z, 0, _d.x);
          if (_n.lengthSq() < 1e-4) _n.set(-1, 0, 0);
          _n.normalize();
        }
      }
      if (turn < 0.005) return;
      // turn about a world axis, expressed in the hips' frame
      _qP.copy(b.body.quaternion).multiply(b.hips.quaternion);
      _q1.setFromAxisAngle(_n, Math.min(1.6, turn));
      _q2.copy(_qP).invert().multiply(_q1).multiply(_qP);
      this.tail[0].bone.quaternion.premultiply(_q2);
    }
  }
}
