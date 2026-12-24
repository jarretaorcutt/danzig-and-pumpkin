// Arena camera director: keeps the fight framed, never ends up inside a building, and provides
// the cinematic shots for intros, knock-outs, ultimates and victories.
import * as THREE from 'three';
import { clamp, damp, smooth, wrapAngle } from '../core/math.js';

const CENTER = new THREE.Vector3();
const REL = new THREE.Vector3();
const FWD = new THREE.Vector3();
const RIGHT = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const CUP = new THREE.Vector3();
const WANT = new THREE.Vector3();
const LOOK = new THREE.Vector3();
const SHAKE = new THREE.Vector3();

export function createCameraDirector(camera) {
  const pos = new THREE.Vector3(0, 90, 200);
  const look = new THREE.Vector3(0, 20, 0);
  const center = new THREE.Vector3(0, 16, 0);
  const fromPos = new THREE.Vector3();
  const fromLook = new THREE.Vector3();
  const points = Array.from({ length: 12 }, () => new THREE.Vector3());

  let yaw = 0.0;
  let distance = 160;
  let lift = 0;
  let blend = 0, blendTime = 0.6;
  let manual = 0;
  let autoSpeed = 0;
  let shot = null; // { type: 'closeup'|'orbit', ... }
  let primed = false;

  function cut(seconds = 0.6) {
    fromPos.copy(pos);
    fromLook.copy(look);
    blend = seconds > 0 ? 1 : 0;
    blendTime = Math.max(0.01, seconds);
  }

  /** Returns how many world points must stay in frame and fills `points` with them. */
  function gather(m) {
    let n = 0;
    let anyHuman = false;
    for (const f of m.fighters) if (f.human && f.alive) anyHuman = true;
    CENTER.set(0, 0, 0);
    let weight = 0;
    const list = [];
    for (const f of m.fighters) {
      if (f.removed || (!f.alive && f.koTime > 2.5)) continue;
      if (anyHuman && !f.human) {
        let near = false;
        for (const h of m.fighters) if (h.human && h.alive && Math.hypot(h.pos.x - f.pos.x, h.pos.z - f.pos.z) < 270) near = true;
        if (!near) continue;
      }
      list.push(f);
    }
    if (!list.length) for (const f of m.fighters) list.push(f);
    for (const f of list) {
      const w = f.human ? 1.5 : 1;
      CENTER.x += f.pos.x * w;
      CENTER.y += (f.pos.y + f.height * 0.55) * w;
      CENTER.z += f.pos.z * w;
      weight += w;
      if (n + 2 <= points.length) {
        points[n++].set(f.pos.x, f.pos.y - 3, f.pos.z);
        points[n++].set(f.pos.x, f.pos.y + f.height + 6, f.pos.z);
      }
    }
    if (weight) CENTER.divideScalar(weight);
    return { n, list };
  }

  function arena(m, dt) {
    const { n, list } = gather(m);
    // Keep the two main combatants side by side on screen, but turn slowly.
    let wantSpeed = 0;
    if (manual <= 0 && list.length === 2 && m.mode !== 'rampage') {
      const [a, b] = list;
      const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
      const sep = Math.hypot(dx, dz);
      if (sep > 34) {
        let goal = Math.atan2(-dz, dx);
        if (Math.abs(wrapAngle(goal - yaw)) > Math.PI / 2) goal += Math.PI;
        const off = wrapAngle(goal - yaw);
        if (Math.abs(off) > 0.28) wantSpeed = clamp(off * 0.45, -0.34, 0.34);
      }
    }
    autoSpeed = damp(autoSpeed, wantSpeed, 2.5, dt);
    yaw += autoSpeed * dt;

    if (!primed) { center.copy(CENTER); }
    center.x = damp(center.x, CENTER.x, 6, dt);
    center.z = damp(center.z, CENTER.z, 6, dt);
    center.y = damp(center.y, CENTER.y + 2, 3.5, dt);

    // Looking down a little keeps the fight visible between tall buildings.
    const pitch = 0.42 + clamp((distance - 130) / 420, 0, 0.2) + (m.mode === 'rampage' ? 0.06 : 0);
    const cp = Math.cos(pitch);
    FWD.set(-Math.sin(yaw) * cp, -Math.sin(pitch), -Math.cos(yaw) * cp);
    RIGHT.crossVectors(FWD, UP).normalize();
    CUP.crossVectors(RIGHT, FWD);
    const tanV = Math.tan((camera.fov * Math.PI) / 360) * 0.74;
    const tanH = tanV * camera.aspect * 1.02;
    let need = m.mode === 'rampage' && list.length === 1 ? 118 : 102;
    for (let i = 0; i < n; i++) {
      REL.copy(points[i]).sub(center);
      const depth = REL.dot(FWD);
      need = Math.max(need, Math.abs(REL.dot(RIGHT)) / tanH - depth + 14, Math.abs(REL.dot(CUP)) / tanV - depth + 8);
    }
    need = Math.min(need, 330);
    if (!primed) distance = need;
    distance = damp(distance, need, need > distance ? 5 : 2, dt);
    WANT.copy(center).addScaledVector(FWD, -distance);
    LOOK.copy(center);
  }

  /** How much of the line from the subject to a lens at this bearing runs through buildings. */
  function obstruction(city, f, bearing, d) {
    const eye = f.pos.y + f.height * shot.rise, aim = f.pos.y + f.height * shot.aim;
    let blocked = 0;
    for (let i = 2; i <= 11; i++) {
      const u = i / 10;
      const y = aim + (eye - aim) * u;
      if (city.supportHeight(f.pos.x + Math.sin(bearing) * d * u, f.pos.z + Math.cos(bearing) * d * u, 4, 4000) > y) blocked++;
    }
    return blocked;
  }

  /** Cinematic shots swing round to whichever side has a clear view. */
  function findClearAngle(m) {
    const f = shot.fighter;
    const base = shot.base ?? f.yaw;
    let best = shot.angle, bestCost = Infinity;
    for (const off of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3, Math.PI]) {
      const a = base + shot.angle + off;
      const cost = obstruction(m.city, f, a, shot.distance) + obstruction(m.city, f, a + shot.spin * 3, shot.distance) + Math.abs(off) * 0.4;
      if (cost < bestCost) { bestCost = cost; best = shot.angle + off; }
    }
    shot.angle = best;
    shot.cleared = true;
  }

  function closeup(m, dt) {
    if (!shot.cleared) findClearAngle(m);
    const f = shot.fighter;
    shot.age += dt;
    const a = shot.angle + shot.spin * shot.age;
    const h = f.height;
    const d = shot.distance - shot.push * Math.min(1, shot.age / 1.2);
    const base = shot.base ?? f.yaw;
    WANT.set(f.pos.x + Math.sin(base + a) * d, f.pos.y + h * shot.rise, f.pos.z + Math.cos(base + a) * d);
    LOOK.set(f.pos.x, f.pos.y + h * shot.aim, f.pos.z);
  }

  function orbit(m, dt) {
    shot.age += dt;
    let n = 0;
    CENTER.set(0, 0, 0);
    for (const f of m.fighters) {
      CENTER.x += f.pos.x; CENTER.y += f.pos.y + f.height * 0.55; CENTER.z += f.pos.z;
      n++;
    }
    if (n) CENTER.divideScalar(n);
    if (!primed) center.copy(CENTER);
    center.lerp(CENTER, 1 - Math.exp(-1.6 * dt));
    let spread = 0;
    for (const f of m.fighters) spread = Math.max(spread, Math.hypot(f.pos.x - center.x, f.pos.z - center.z));
    distance = damp(distance, clamp(78 + spread * 1.9, 96, 230), 1.2, dt);
    yaw += dt * shot.speed;
    const pitch = 0.2 + Math.sin(shot.age * 0.13) * 0.08;
    WANT.set(
      center.x + Math.sin(yaw) * Math.cos(pitch) * distance,
      center.y + Math.sin(pitch) * distance,
      center.z + Math.cos(yaw) * Math.cos(pitch) * distance,
    );
    // The title logo sits in the upper half of the screen, so aim above the fighters.
    LOOK.copy(center);
    LOOK.y += distance * 0.09;
  }

  return {
    camera,
    get yaw() { return yaw; },
    set yaw(v) { yaw = v; },
    get position() { return pos; },
    get shot() { return shot ? shot.type : 'arena'; },

    reset(startYaw = 0) {
      yaw = startYaw;
      shot = null;
      blend = 0;
      lift = 0;
      manual = 0;
      autoSpeed = 0;
      primed = false;
      distance = 160;
    },

    /** Start yawed so that fighters a and b stand left and right of each other. */
    frame(a, b) {
      yaw = Math.atan2(-(b.z - a.z), b.x - a.x);
      primed = false;
    },

    closeup(fighter, { angle = 0.35, distance: d = 62, rise = 0.62, aim = 0.62, spin = 0, push = 8, blend: b = 0.45, base } = {}) {
      cut(b);
      shot = { type: 'closeup', fighter, angle, distance: d * (fighter.height / 25), rise, aim, spin, push, age: 0, base };
    },
    orbit(speed = 0.09) {
      if (shot?.type === 'orbit') return;
      shot = { type: 'orbit', speed, age: 0 };
      primed = false;
    },
    release(seconds = 0.7) {
      if (!shot) return;
      cut(seconds);
      shot = null;
    },

    update(m, dt, realDt, turn = 0, shakeOn = true) {
      manual -= realDt;
      if (turn && !shot) {
        yaw += turn * 2.1 * realDt;
        manual = 4;
        autoSpeed = 0;
      }
      if (!shot) arena(m, dt);
      else if (shot.type === 'closeup') closeup(m, realDt);
      else orbit(m, realDt);

      // Never sit inside a building: climb above whatever roof is under the lens.
      const roof = m.city.supportHeight(WANT.x, WANT.z, 7, 4000);
      const needLift = Math.max(0, roof + 11 - WANT.y);
      lift = damp(lift, needLift, needLift > lift ? 9 : 1.6, primed ? realDt : 100);
      WANT.y += Math.max(lift, needLift > 0 ? needLift * 0.7 : 0);

      pos.copy(WANT);
      look.copy(LOOK);
      if (blend > 0) {
        blend = Math.max(0, blend - realDt / blendTime);
        const k = smooth(blend);
        pos.lerp(fromPos, k);
        look.lerp(fromLook, k);
      }
      primed = true;
      camera.position.copy(pos);
      camera.lookAt(look);
      if (shakeOn) {
        m.fx.getShake(SHAKE);
        camera.position.add(SHAKE);
      }
      camera.updateMatrixWorld();
    },

    /** Camera-relative stick: x = screen right, y = screen up. */
    toWorld(x, y, baseYaw, out) {
      out.x = Math.cos(baseYaw) * x - Math.sin(baseYaw) * y;
      out.z = -Math.sin(baseYaw) * x - Math.cos(baseYaw) * y;
      return out;
    },
  };
}
