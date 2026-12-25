// Camera director. In a fight it films from street level with a wide lens, so the pets tower over the frame,
// and climbs, pulls back or walks round only when it has to: to keep every fighter readable, to stay out of
// buildings and to see past them. It also runs the short cinematic shots (landings, ultimates, knock-outs,
// victories), the hit-stop punch-in and the footfall tremor.
//
// Comfort rules: every quantity goes through a spring or a blend, cuts replace any move that would pass
// through a building, and `prefers-reduced-motion` turns moves into cuts and removes shake, punch and spin.
// Nothing in here allocates per frame.
import * as THREE from 'three';
import { clamp, damp, lerp, smooth, wrapAngle } from '../core/math.js';

const BASE_FOV = 40; // title, menus, overrides (fly-over, photo and debug cameras)
const PLAY_FOV = 50, WIDEST_FOV = 74; // fights: wider, closer, lower
const HUD_TOP = 0.66, SCORE_TOP = 0.42, SCREEN_BOTTOM = 0.84, SCREEN_SIDE = 0.8; // part of each half-screen fighters may fill
const AIM_BIAS = 0.13; // aim above the fighters: more sky, and their heads stay clear of the health bars
const MIN_DISTANCE = 64, CLOSE_DISTANCE = 38, SOLO_DISTANCE = 82, MAX_DISTANCE = 330;
/** Street furniture tall enough to block a low lens: half height and how much room to give it. */
const CLUTTER = {
  tree: [5, 5], pine: [6, 5], palm: [6, 4], snowpine: [6, 5], snowman: [4.7, 4], billboard: [6, 8], adpole: [8, 6],
  lamp: [4.6, 2], globe: [4.6, 3], candylamp: [4.6, 3],
};
const SKY = 4000;

// Views the planner tries, best first: how far round from side-on, and how much higher than ideal.
const TURNS = [0, 0.3, -0.3, 0.6, -0.6, 0.95, -0.95, 1.2, -1.2];
const RISES = [0, 0.13, 0.28, 0.46, 0.68, 0.95];
const HEIGHTS = RISES.length;
const VIEWS = TURNS.length * HEIGHTS; // each tried from the usual distance, then again standing in close
const SHOT_TURNS = [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3, 1.9, -1.9, 2.5, -2.5, Math.PI];

const CENTER = new THREE.Vector3();
const REL = new THREE.Vector3();
const FWD = new THREE.Vector3();
const RIGHT = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const CUP = new THREE.Vector3();
const WANT = new THREE.Vector3();
const LOOK = new THREE.Vector3();
const SHAKE = new THREE.Vector3();

const spring = (x = 0) => ({ x, v: 0 });
/** Critically damped spring, exact for any time step: no overshoot, no jerk when the goal jumps. */
function follow(s, goal, rate, dt) {
  const e = Math.exp(-rate * dt), d = s.x - goal, k = (s.v + rate * d) * dt;
  s.v = (s.v - rate * k) * e;
  s.x = goal + (d + k) * e;
  return s.x;
}
function set(s, x) { s.x = x; s.v = 0; }

export function createCameraDirector(camera) {
  const pos = new THREE.Vector3(0, 40, 120);
  const look = new THREE.Vector3(0, 20, 0);
  const center = new THREE.Vector3(0, 16, 0);
  const fromPos = new THREE.Vector3();
  const fromLook = new THREE.Vector3();
  const points = Array.from({ length: 12 }, () => new THREE.Vector3());
  const list = []; // fighters being filmed (reused)
  const mind = Array.from({ length: 8 }, () => ({ foot: false, vy: 0, grounded: true, near: true })); // per slot
  const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)') || { matches: false };

  const lead = new THREE.Vector3(); // where the middle of the fight is heading, in m/s (smoothed)
  const middle = new THREE.Vector3();

  const panned = spring(0), nodded = spring(0), widened = spring(PLAY_FOV); // corrections made by reframe()
  // Numbers that change every frame live in one object: storing them there allocates nothing.
  const s = {
    yaw: 0, base: 0, // base: the bearing that puts the two fighters left and right of each other
    autoSpeed: 0, manual: 0, punchCd: 0, holdT: 0, viewAge: 0, scanCost: Infinity, scanCurrent: Infinity,
    usual: 90, close: 60, roomy: MIN_DISTANCE, // the two lens distances on offer, and the least the first may be
    fov: BASE_FOV, wantFov: BASE_FOV, blend: 0,
  };
  let turning = false;
  let pointCount = 0;
  let ceiling = HUD_TOP; // how much of the upper half of the screen the fighters may use
  const distance = spring(90), rise = spring(0), punch = spring(0), thump = spring(0);
  const play = { arm: 0, lift: 0 }; // arm < 1: lens pulled in to keep it out of a building (0 = not set yet); lift: over trees and roofs
  let holdDistance = 0;
  let trouble = false; // the current view is a bad one: look for another in a hurry
  let turnGoal = 0, riseGoal = 0, closeGoal = 0; // chosen view (indices into TURNS and RISES; 1 = in close)
  let nearest = CLOSE_DISTANCE;
  const lens = new THREE.Vector3(), climb = spring(0); // where the play camera really is: it slides round walls
  let scan = 0, scanBest = 0;
  let sideCheck = false;

  let fromFov = BASE_FOV;
  let blendTime = 0.6, blendCheck = false;
  let shot = null; // { type: 'closeup' | 'orbit', ... }
  let primed = false;

  function cut(seconds) {
    fromPos.copy(pos);
    fromLook.copy(look);
    fromFov = s.fov;
    s.blend = seconds > 0 && !calm.matches ? 1 : 0;
    blendTime = Math.max(0.01, seconds);
    blendCheck = true;
  }

  function setFov(v) {
    s.fov = v;
    if (Math.abs(camera.fov - v) < 0.005) return;
    camera.fov = v;
    camera.updateProjectionMatrix();
  }

  // ---- what the lens can see ----------------------------------------------------------------------
  /** Top of whatever stands within r of here, pitched roofs included (the city's own query sees flat tops only). */
  function roofAt(city, x, z, r) {
    let top = city.supportHeight(x, z, r, SKY);
    for (let i = 0; i < gables.length; i++) {
      const o = gables[i], a = gableArray, dx = x - a[o + 12], dz = z - a[o + 14];
      if (dx > 40 || dx < -40 || dz > 40 || dz < -40 || a[o + 5] < 3) continue; // far away, or knocked off
      const w2 = a[o] * a[o] + a[o + 2] * a[o + 2], l2 = a[o + 8] * a[o + 8] + a[o + 10] * a[o + 10];
      const u = Math.max(0, Math.abs(dx * a[o] + dz * a[o + 2]) - r * Math.sqrt(w2)) / w2; // 0 on the ridge, 0.5 at the eaves
      const v = Math.max(0, Math.abs(dx * a[o + 8] + dz * a[o + 10]) - r * Math.sqrt(l2)) / l2;
      if (u < 0.5 && v < 0.5) top = Math.max(top, a[o + 13] + a[o + 5] * (1 - 2 * u));
    }
    return top;
  }

  /** Is this point inside (or about to touch) a building? */
  function inside(city, x, y, z, r = 8) {
    const roof = roofAt(city, x, z, r);
    return roof + 2.5 > y && roof > city.groundHeight(x, z) + 3;
  }

  /** 0 = clear view from the lens to a fighter; grows with how much of the line runs through buildings. */
  function hidden(city, x, y, z, f) {
    const dx = x - f.pos.x, dz = z - f.pos.z;
    const near = Math.min(0.6, (f.radius + 6) / (Math.hypot(dx, dz) || 1));
    const head = f.pos.y + f.height * 0.85, low = f.pos.y + f.height * 0.35;
    let heads = 0, lows = 0;
    for (let i = 0; i < 7; i++) {
      const u = near + (0.97 - near) * (i / 6);
      const h = roofAt(city, f.pos.x + dx * u, f.pos.z + dz * u, 3);
      if (h > head + (y - head) * u) heads++;
      else if (h > low + (y - low) * u) lows++;
    }
    return (heads ? 1.5 + heads * 0.15 : 0) + (lows ? 0.35 + lows * 0.05 : 0);
  }

  // Trees, lamps and rooftop signs are not part of the city's collision, but their matrices say where they stand.
  const clutter = []; // { array, count, half, room, sign }
  let clutterCity = null;
  const gables = []; // offsets of the big pitched roofs in gableArray
  let gableArray = null;
  function findClutter(city) {
    clutterCity = city;
    clutter.length = gables.length = 0;
    const roofs = city.group?.getObjectByName?.('world-trim-gable');
    if (roofs?.isInstancedMesh) {
      const a = gableArray = roofs.instanceMatrix.array;
      for (let i = 0; i < roofs.count * 16; i += 16) if (a[i + 5] >= 3 && Math.hypot(a[i], a[i + 2]) > 9 && Math.hypot(a[i + 8], a[i + 10]) > 1) gables.push(i);
    }
    for (const kind in CLUTTER) {
      const mesh = city.group?.getObjectByName?.(`world-prop-${kind}`);
      if (mesh?.isInstancedMesh) clutter.push({ array: mesh.instanceMatrix.array, count: mesh.count, half: CLUTTER[kind][0], room: CLUTTER[kind][1], sign: null });
    }
    // Billboards standing on low roofs: thin panels that rise above whatever they stand on.
    city.group?.updateMatrixWorld?.();
    city.group?.traverse?.((o) => {
      const box = o.isMesh && !o.isInstancedMesh && o.geometry.type === 'BoxGeometry' && o.geometry.parameters;
      if (!box || box.width < 8 || box.height < 4 || box.depth > 2) return;
      const at = o.matrixWorld.elements, roof = roofAt(city, at[12], at[14], 1.5);
      if (roof < 40 && roof > city.groundHeight(at[12], at[14]) + 3 && at[13] + box.height / 2 > roof + 3) clutter.push({ array: at, count: 1, half: box.height / 2, room: box.width / 2, sign: o });
    });
  }

  /** How badly trees and lamps get in the way of a lens at x,y,z that looks toward tx,tz. */
  function foliage(x, y, z, tx, tz) {
    const len = Math.hypot(tx - x, tz - z) || 1, nx = (tx - x) / len, nz = (tz - z) / len;
    let cost = 0;
    for (let k = 0; k < clutter.length; k++) {
      const c = clutter[k], a = c.array;
      if (c.sign && (!c.sign.parent || !c.sign.visible)) continue;
      for (let i = 0; i < c.count; i++) {
        const o = i * 16, dx = a[o + 12] - x, dz = a[o + 14] - z;
        if (dx > 40 || dx < -40 || dz > 40 || dz < -40 || a[o + 13] + c.half < y - 1 || a[o + 13] - c.half > y + 5 || (a[o] === 0 && a[o + 5] === 0 && a[o + 10] === 0)) continue;
        const along = dx * nx + dz * nz, across = Math.abs(dx * nz - dz * nx);
        if (dx * dx + dz * dz < (c.room + 3) * (c.room + 3)) cost += 1.5;
        else if (along > 0 && along < Math.min(40, len - 8) && across < c.room * 0.7 + along * 0.1) cost += c.sign ? 1.6 : c.room * 0.14 * (1 - along / 55);
      }
    }
    return Math.min(cost, 3);
  }

  /** Extra height that floats the lens over any tree it is about to brush against. */
  function overTrees(x, y, z) {
    let up = 0;
    for (let k = 0; k < clutter.length; k++) {
      const c = clutter[k], a = c.array;
      if (c.sign && (!c.sign.parent || !c.sign.visible)) continue;
      for (let i = 0; i < c.count; i++) {
        const o = i * 16, dx = a[o + 12] - x, dz = a[o + 14] - z, d2 = dx * dx + dz * dz, reach = c.room + 9;
        if (d2 > reach * reach || a[o + 13] - c.half > y + 5 || (a[o] === 0 && a[o + 5] === 0 && a[o + 10] === 0)) continue;
        const over = a[o + 13] + c.half + 2 - y;
        if (over > 0) up = Math.max(up, over * smooth(clamp((reach - Math.sqrt(d2)) / 8, 0, 1)));
      }
    }
    return up;
  }

  // ---- the fight ----------------------------------------------------------------------------------
  /** Fills `list` with the fighters to film, `points` with what must stay in frame, CENTER with the middle. */
  function gather(m) {
    const all = m.fighters;
    let anyHuman = false;
    for (let i = 0; i < all.length; i++) if (all[i].human && all[i].alive) anyHuman = true;
    list.length = 0;
    for (let i = 0; i < all.length; i++) {
      const f = all[i];
      if (f.removed || (!f.alive && f.koTime > 2.5)) continue;
      if (anyHuman && !f.human && all.length > 2) {
        // In a crowd, a CPU on the far side of town is let go (and picked up again a little closer).
        const reach = mind[i & 7].near ? 270 : 235;
        let near = false;
        for (let j = 0; j < all.length; j++) {
          const h = all[j];
          if (h.human && h.alive && Math.hypot(h.pos.x - f.pos.x, h.pos.z - f.pos.z) < reach) near = true;
        }
        mind[i & 7].near = near;
        if (!near) continue;
      }
      list.push(f);
    }
    if (!list.length) for (let i = 0; i < all.length; i++) list.push(all[i]);
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, y = 0;
    pointCount = 0;
    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      // A pet dropping in for the intro is framed where it is going to land.
      const feet = f.state === 'cine' && !f.grounded ? m.city.supportHeight(f.pos.x, f.pos.z, f.radius * 0.5, f.pos.y) : f.pos.y;
      // Somebody sent flying is framed where they are heading, so the pull-back starts with the hit.
      const ahead = f.state === 'launched' ? 0.32 : 0;
      const x = f.pos.x + clamp(f.vel.x * ahead, -45, 45), z = f.pos.z + clamp(f.vel.z * ahead, -45, 45);
      minX = Math.min(minX, f.pos.x, x); maxX = Math.max(maxX, f.pos.x, x);
      minZ = Math.min(minZ, f.pos.z, z); maxZ = Math.max(maxZ, f.pos.z, z);
      y += feet + f.height * 0.5;
      if (pointCount + 3 <= points.length) {
        points[pointCount++].set(f.pos.x, feet - 2, f.pos.z);
        points[pointCount++].set(f.pos.x, feet + f.height + 5, f.pos.z);
        if (ahead) points[pointCount++].set(x, feet + f.height * 0.5, z);
      }
    }
    if (list.length) CENTER.set((minX + maxX) / 2, y / list.length + 1, (minZ + maxZ) / 2);
  }

  /** Lens distance at which every point fits between the health bars and the bottom of the screen. */
  function fit(bearing, elevation, least) {
    const ce = Math.cos(elevation);
    FWD.set(-Math.sin(bearing) * ce, -Math.sin(elevation), -Math.cos(bearing) * ce);
    RIGHT.crossVectors(FWD, UP).normalize();
    CUP.crossVectors(RIGHT, FWD);
    const tan = Math.tan((PLAY_FOV * Math.PI) / 360);
    const top = tan * ceiling, bottom = tan * SCREEN_BOTTOM, side = tan * camera.aspect * SCREEN_SIDE, bias = tan * AIM_BIAS;
    let need = least;
    for (let i = 0; i < pointCount; i++) {
      REL.copy(points[i]).sub(center);
      const depth = REL.dot(FWD), u = REL.dot(CUP);
      need = Math.max(need,
        (Math.abs(REL.dot(RIGHT)) + 8) / side - depth,
        (u - top * depth) / (top + bias),
        (-u - bottom * depth) / (bottom - bias));
    }
    return Math.min(need, MAX_DISTANCE);
  }

  const elevationOf = (r) => clamp(r, -0.12, 0.98);

  /** What filming from this bearing and height would cost. */
  function costOf(m, t, r, near, ideal, bearing) {
    const b = bearing + TURNS[t], e = elevationOf(ideal + RISES[r]), d = fit(b, e, near ? nearest : s.roomy);
    // judged for where a charging pet will be in a moment, not where it was
    const ax = center.x + lead.x * 0.4, az = center.z + lead.z * 0.4;
    const x = ax + Math.sin(b) * Math.cos(e) * d, z = az + Math.cos(b) * Math.cos(e) * d;
    const y = Math.max(center.y + Math.sin(e) * d, m.city.groundHeight(x, z) + 6);
    let cost = Math.abs(TURNS[t]) * 0.9 + RISES[r] * 2.6 + near * 0.45 + Math.max(0, d / s.usual - 1) * 2.5
      + foliage(x, y, z, ax, az);
    const roof = roofAt(m.city, x, z, 14);
    if (roof + 3 > y && roof > m.city.groundHeight(x, z) + 3) cost += 4 + Math.min(2, (roof - y) * 0.02);
    for (let i = 0; i < list.length; i++) cost += hidden(m.city, x, y, z, list[i]) * Math.min(1, 1.5 / list.length + 0.25);
    return cost;
  }

  /** Looks at a few views each frame and moves to a better one when there clearly is one. */
  function plan(m, ideal, turns, dt) {
    s.viewAge += dt;
    const all = !primed;
    if (all) {
      scan = 0; s.scanCost = s.scanCurrent = Infinity;
      if (sideCheck) {
        // A new round may film from the other side of the street if this side is walled in.
        let here = Infinity, there = Infinity;
        for (let r = 0; r < 3; r++) {
          here = Math.min(here, costOf(m, 0, r, 0, ideal, s.base));
          there = Math.min(there, costOf(m, 0, r, 0, ideal, s.base + Math.PI));
        }
        if (there + 1 < here) { s.base = wrapAngle(s.base + Math.PI); s.yaw = s.base; }
      }
    }
    const half = turns ? VIEWS : HEIGHTS, span = half * 2;
    if (scan >= span) scan = 0;
    for (let n = all ? span : trouble ? 6 : 2; n > 0; n--) {
      const near = scan >= half ? 1 : 0, view = scan - near * half, r = view % HEIGHTS, t = (view - r) / HEIGHTS;
      // standing in only counts when it really is closer
      const cost = near && s.close > s.usual * 0.88 ? Infinity : costOf(m, t, r, near, ideal, turns ? s.base : s.yaw);
      if (cost < s.scanCost) { s.scanCost = cost; scanBest = scan; }
      if (t === turnGoal && r === riseGoal && near === closeGoal) { s.scanCurrent = cost; trouble = cost > 0.9; }
      if (++scan < span) continue;
      scan = 0;
      if (all || (s.scanCost + 0.4 < s.scanCurrent && (s.viewAge > 0.7 || s.scanCurrent > 4))) {
        closeGoal = scanBest >= half ? 1 : 0;
        const best = scanBest - closeGoal * half;
        riseGoal = best % HEIGHTS;
        turnGoal = (best - riseGoal) / HEIGHTS;
        s.viewAge = 0;
      }
      s.scanCost = s.scanCurrent = Infinity;
    }
  }

  function arena(m, dt) {
    gather(m);
    const duel = list.length === 2 && m.mode !== 'rampage';
    if (!primed) { center.copy(CENTER); middle.copy(CENTER); lead.set(0, 0, 0); }
    if (dt > 0) {
      lead.x = damp(lead.x, clamp((CENTER.x - middle.x) / dt, -90, 90), 6, dt);
      lead.z = damp(lead.z, clamp((CENTER.z - middle.z) / dt, -90, 90), 6, dt);
      middle.copy(CENTER);
    }
    center.x = damp(center.x, CENTER.x, 5.5, dt);
    center.z = damp(center.z, CENTER.z, 5.5, dt);
    center.y = damp(center.y, CENTER.y, 3, dt);

    // Side by side on screen, but turning slowly and only when it is worth it.
    if (duel && s.manual <= 0) {
      const dx = list[1].pos.x - list[0].pos.x, dz = list[1].pos.z - list[0].pos.z;
      if (Math.hypot(dx, dz) > 34) {
        s.base = Math.atan2(-dz, dx);
        if (Math.abs(wrapAngle(s.base - s.yaw)) > Math.PI / 2) s.base += Math.PI;
      }
    } else s.base = s.yaw;
    const turns = duel && s.manual <= 0;
    if (!turns) turnGoal = 0;

    // Low when they are close, higher as they separate so the ground between them reads.
    const far = smooth(clamp((distance.x - 70) / 190, 0, 1));
    const ideal = lerp(-0.03, 0.36, far) + (m.mode === 'rampage' ? 0.16 : list.length > 2 ? 0.08 : 0);
    const solo = m.mode === 'rampage' && list.length === 1;
    const least = solo ? SOLO_DISTANCE : MIN_DISTANCE;
    nearest = solo ? 62 : CLOSE_DISTANCE;
    ceiling = m.mode === 'rampage' ? SCORE_TOP : HUD_TOP;
    s.roomy = s.holdT > 0 ? Math.max(least, holdDistance) : least;
    s.usual = fit(s.yaw, rise.x, s.roomy);
    s.close = fit(s.yaw, rise.x, nearest);
    if (!primed) set(distance, s.usual);
    plan(m, ideal, turns, dt);
    const goal = elevationOf(ideal + RISES[riseGoal]);
    if (!primed) {
      set(rise, goal);
      if (turns) s.yaw = s.base + TURNS[turnGoal];
      set(distance, fit(s.yaw, goal, closeGoal ? nearest : least));
    }

    let wantSpeed = 0;
    if (turns) {
      const off = wrapAngle(s.base + TURNS[turnGoal] - s.yaw);
      if (Math.abs(off) > 0.26) turning = true;
      else if (Math.abs(off) < 0.06) turning = false;
      // a little quicker when the way out is round the corner of a building
      if (turning) wantSpeed = clamp(off * 0.7, -0.36, 0.36) * (calm.matches ? 0.6 : turnGoal ? 1.4 : 1);
    }
    s.autoSpeed = damp(s.autoSpeed, wantSpeed, 2.5, dt);
    s.yaw += s.autoSpeed * dt;

    follow(rise, goal, 2.3, dt);
    fit(s.yaw, rise.x, least); // leaves the view axes ready for LOOK
    const need = closeGoal ? s.close : s.usual;
    follow(distance, need, need > distance.x ? 4.2 : closeGoal ? 2.6 : 1.5, dt);

    const ce = Math.cos(rise.x), d = distance.x;
    WANT.set(center.x + Math.sin(s.yaw) * ce * d, center.y + Math.sin(rise.x) * d, center.z + Math.cos(s.yaw) * ce * d);
    WANT.y = Math.max(WANT.y, m.city.groundHeight(WANT.x, WANT.z) + 5);
    LOOK.copy(center).addScaledVector(CUP, d * Math.tan((PLAY_FOV * Math.PI) / 360) * AIM_BIAS);
    s.wantFov = PLAY_FOV;
    keepOut(m, dt);
    travel(m.city, dt);
    reframe(dt);
  }

  /**
   * The lens is not always where the framing wants it (walls, a sudden launch). Whatever happens, turn it toward
   * the middle of what it must show and, if that is not enough, widen it until everybody fits.
   */
  function reframe(dt) {
    const dx = LOOK.x - WANT.x, dy = LOOK.y - WANT.y, dz = LOOK.z - WANT.z;
    const flat = Math.hypot(dx, dz) || 1, head = Math.atan2(dx, dz), tilt = Math.atan2(dy, flat);
    let left = 0, right = 0, low = 0, high = -1.4;
    for (let i = 0; i < pointCount; i++) {
      const px = points[i].x - WANT.x, py = points[i].y - WANT.y, pz = points[i].z - WANT.z, d = Math.hypot(px, pz) || 1;
      const a = clamp(wrapAngle(Math.atan2(px, pz) - head), -1.5, 1.5), w = Math.min(0.3, 8 / d), e = Math.atan2(py, d);
      if (i === 0 || a - w < left) left = a - w;
      if (i === 0 || a + w > right) right = a + w;
      if (i === 0 || e < low) low = e;
      if (e > high) high = e;
    }
    const half = Math.tan((PLAY_FOV * Math.PI) / 360);
    const across = Math.tan(Math.min(1.1, (right - left) / 2)) / (camera.aspect * SCREEN_SIDE);
    const upright = Math.tan(Math.min(1.1, (high - low) / 2)) / ((ceiling + SCREEN_BOTTOM) / 2);
    const want = clamp((Math.atan(Math.max(half, across, upright)) * 360) / Math.PI, PLAY_FOV, WIDEST_FOV);
    const v = Math.tan((want * Math.PI) / 360), h = v * camera.aspect * SCREEN_SIDE;
    // Only as much turn as it takes: inside the safe area the composed shot stays as it is.
    const room = Math.atan(h);
    let pan = 0, nod = 0;
    if (right - left > room * 2) pan = (left + right) / 2;
    else if (right > room) pan = right - room;
    else if (left < -room) pan = left + room;
    const top = tilt + Math.atan(v * ceiling), bottom = tilt - Math.atan(v * SCREEN_BOTTOM);
    if (high > top) nod = high - top;
    else if (low < bottom) nod = low - bottom;
    if (!primed) { panned.x = pan; nodded.x = nod; widened.x = want; panned.v = nodded.v = widened.v = 0; }
    follow(panned, pan, 7, dt);
    follow(nodded, nod, 6, dt);
    follow(widened, want, want > widened.x ? 8 : 2, dt);
    const a = head + panned.x, t = clamp(tilt + nodded.x, -1.3, 1.2);
    LOOK.set(WANT.x + Math.sin(a) * flat, WANT.y + Math.tan(t) * flat, WANT.z + Math.cos(a) * flat);
    s.wantFov = widened.x;
  }

  /** Move the play camera to WANT without ever passing through a wall: slide along it, or climb over the roof. */
  function travel(city, dt) {
    if (!primed) { lens.copy(WANT); set(climb, 0); return; }
    const k = 1 - Math.exp(-9 * dt);
    let dx = (WANT.x - lens.x) * k, dz = (WANT.z - lens.z) * k;
    const step = Math.hypot(dx, dz), most = 130 * dt;
    if (step > most) { dx *= most / step; dz *= most / step; }
    const x = lens.x + dx, z = lens.z + dz;
    let free = true;
    if (!inside(city, x, lens.y, z)) { lens.x = x; lens.z = z; }
    else if (inside(city, lens.x, lens.y, lens.z, 7)) free = false; // something was built round us: straight up and out
    else {
      if (!inside(city, x, lens.y, lens.z)) lens.x = x;
      else if (!inside(city, lens.x, lens.y, z)) lens.z = z;
      free = Math.hypot(WANT.x - lens.x, WANT.z - lens.z) < 7;
    }
    follow(climb, free ? 0 : 75, free ? 7 : 5, dt);
    let y = lens.y + climb.x * dt;
    if (free) y += clamp((WANT.y - lens.y) * k, -70 * dt, 110 * dt);
    if (y > lens.y || !inside(city, lens.x, y, lens.z)) lens.y = y;
    // whatever happened above, never end a frame inside
    if (inside(city, lens.x, lens.y, lens.z, 3)) lens.y = Math.max(lens.y, roofAt(city, lens.x, lens.z, 3) + 2.6);
    WANT.copy(lens);
  }

  // ---- cinematic shots ----------------------------------------------------------------------------
  /** Where a close-up wants the lens at this bearing. */
  function placeShot(m, bearing, d, out) {
    const f = shot.fighter, h = f.height;
    out.set(shot.at.x + Math.sin(bearing) * d, 0, shot.at.z + Math.cos(bearing) * d);
    const floor = m.city.groundHeight(out.x, out.z);
    out.y = shot.low === null ? shot.at.y + h * (shot.rise + shot.crane * smooth(Math.min(1, shot.age / 3)))
      : floor + shot.low + h * shot.crane * smooth(Math.min(1, shot.age / 3));
    out.y = Math.max(out.y, floor + 1.8);
  }

  /** Cinematic shots swing round to whichever side has a clear view of their star. */
  function findClearAngle(m) {
    const f = shot.fighter;
    let best = 0, bestCost = Infinity;
    for (let i = 0; i < SHOT_TURNS.length; i++) {
      const a = shot.base + shot.angle + SHOT_TURNS[i];
      let cost = Math.abs(SHOT_TURNS[i]) * 0.45;
      for (let k = 0; k < (shot.spin ? 3 : 1); k++) {
        placeShot(m, a + shot.spin * k, shot.distance, WANT);
        if (inside(m.city, WANT.x, WANT.y, WANT.z)) cost += 3 - k * 0.7;
        cost += (hidden(m.city, WANT.x, WANT.y, WANT.z, f) + foliage(WANT.x, WANT.y, WANT.z, shot.at.x, shot.at.z)) * (1 - k * 0.25);
        // nobody else standing in front of the lens
        for (let j = 0; j < m.fighters.length; j++) {
          const o = m.fighters[j];
          if (o === f || o.removed) continue;
          const dx = f.pos.x - WANT.x, dz = f.pos.z - WANT.z, len = Math.hypot(dx, dz) || 1;
          const along = ((o.pos.x - WANT.x) * dx + (o.pos.z - WANT.z) * dz) / len;
          const across = Math.abs((o.pos.x - WANT.x) * dz - (o.pos.z - WANT.z) * dx) / len;
          if (along > -o.radius && along < len - f.radius && across < o.radius + 4) cost += k ? 0.6 : 1.8;
        }
      }
      if (cost < bestCost) { bestCost = cost; best = SHOT_TURNS[i]; }
    }
    shot.angle += best;
    shot.cleared = true;
  }

  function closeup(m, dt) {
    const f = shot.fighter;
    // Follow the star smoothly; with a partner in shot, sit between them and stand back a little.
    let x = f.pos.x, z = f.pos.z, room = 0;
    if (shot.partner) {
      const dx = shot.partner.pos.x - x, dz = shot.partner.pos.z - z;
      const gap = Math.min(70, Math.hypot(dx, dz)), k = (gap / (Math.hypot(dx, dz) || 1)) * 0.35;
      x += dx * k; z += dz * k;
      room = Math.max(0, gap - 20) * 0.7;
    }
    if (f.state === 'launched') room += Math.min(30, f.pos.y - m.city.groundHeight(f.pos.x, f.pos.z)) * 0.5;
    const y = f.state === 'cine' && !f.grounded ? m.city.supportHeight(f.pos.x, f.pos.z, f.radius * 0.5, f.pos.y) : f.pos.y;
    if (!shot.cleared) { shot.at.set(x, y, z); shot.room = room; findClearAngle(m); }
    shot.at.x = damp(shot.at.x, x, 5, dt);
    shot.at.y = damp(shot.at.y, y, 7, dt);
    shot.at.z = damp(shot.at.z, z, 5, dt);
    shot.room = damp(shot.room, room, 3, dt);
    shot.age += dt;
    const still = calm.matches;
    shot.turn = damp(shot.turn, still ? 0 : shot.spin, 4, dt);
    // A long orbit that is about to run into a building turns round instead.
    if (shot.spin && !still) {
      placeShot(m, shot.base + shot.angle + shot.turn * 1.4, shot.distance + shot.room, WANT);
      if (inside(m.city, WANT.x, WANT.y, WANT.z) && shot.age - shot.turnedAt > 2.5) { shot.spin = -shot.spin; shot.turnedAt = shot.age; }
    }
    shot.angle += shot.turn * dt;
    const d = shot.distance + shot.room - (still ? 0 : shot.push * smooth(Math.min(1, shot.age / shot.pushTime)));
    placeShot(m, shot.base + shot.angle, d, WANT);
    LOOK.set(shot.at.x, shot.at.y + f.height * shot.aim, shot.at.z);
    s.wantFov = shot.fov;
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
    if (!primed) { center.copy(CENTER); set(distance, 160); }
    center.lerp(CENTER, 1 - Math.exp(-1.6 * dt));
    let spread = 0;
    for (const f of m.fighters) spread = Math.max(spread, Math.hypot(f.pos.x - center.x, f.pos.z - center.z));
    set(distance, damp(distance.x, clamp(78 + spread * 1.9, 96, 230), 1.2, dt));
    if (!calm.matches) s.yaw += dt * shot.speed;
    const pitch = 0.2 + Math.sin(shot.age * 0.13) * 0.08, d = distance.x;
    WANT.set(
      center.x + Math.sin(s.yaw) * Math.cos(pitch) * d,
      center.y + Math.sin(pitch) * d,
      center.z + Math.cos(s.yaw) * Math.cos(pitch) * d,
    );
    // The title logo sits in the upper half of the screen, so aim above the fighters.
    LOOK.copy(center);
    LOOK.y += d * 0.09;
    s.wantFov = BASE_FOV;
  }

  // ---- staying out of buildings -------------------------------------------------------------------
  /** Longest arm (share of the way from the subject to the lens) that ends in open air; 0 = none. */
  function openArm(city, ax, ay, az, vx, vz, least) {
    const dx = WANT.x + vx - ax, dy = WANT.y - ay, dz = WANT.z + vz - az;
    for (let k = 1; k > least; k -= 0.05) if (!inside(city, ax + dx * k, ay + dy * k, az + dz * k)) return k;
    return 0;
  }

  /** Pull WANT in along its own line of sight or, if that is no use, up over the roof. */
  function keepOut(m, dt) {
    const city = m.city, o = shot || play;
    let needLift = 0;
    if (shot?.type === 'orbit') {
      const roof = roofAt(city, WANT.x, WANT.z, 7);
      needLift = Math.max(0, roof + 11 - WANT.y);
      o.lift = damp(o.lift, needLift, needLift > o.lift ? 9 : 1.6, primed ? dt : 100);
      WANT.y += Math.max(o.lift, needLift > 0 ? needLift * 0.7 : 0);
      return;
    }
    // Look a moment ahead along the current turn, so the arm is already moving when the wall arrives.
    const swing = o === play ? s.autoSpeed : o.turn;
    const vx = (WANT.z - LOOK.z) * swing * 0.45, vz = -(WANT.x - LOOK.x) * swing * 0.45;
    // In a fight never closer than the fighters need to fit; past that, go over the roof instead.
    const least = o === play ? clamp((s.close * 0.92) / distance.x, 0.5, 0.97) : 0.5;
    const now = openArm(city, LOOK.x, LOOK.y, LOOK.z, 0, 0, least);
    const soon = openArm(city, LOOK.x, LOOK.y, LOOK.z, vx, vz, least) || now;
    const goal = now === 0 ? 1 : Math.min(now, soon);
    o.arm = primed && o.arm ? damp(o.arm, goal, goal < o.arm ? 7 : 0.9, dt) : goal;
    if (now && o.arm > now) o.arm = now;
    WANT.lerpVectors(LOOK, WANT, o.arm);
    if (inside(city, WANT.x, WANT.y, WANT.z)) needLift = Math.max(0, roofAt(city, WANT.x, WANT.z, 8) + 5 - WANT.y);
    const up = Math.max(needLift, overTrees(WANT.x + vx, WANT.y, WANT.z + vz), overTrees(WANT.x, WANT.y, WANT.z));
    o.lift = damp(o.lift, up, up > o.lift ? 5 : 1.4, primed ? dt : 100);
    WANT.y += Math.max(o.lift, needLift);
  }

  /** A blend that would swing the view round like a whip is a cut instead: that is what makes people queasy. */
  function whips() {
    REL.subVectors(fromLook, fromPos);
    FWD.subVectors(LOOK, WANT);
    return REL.angleTo(FWD) > Math.min(1.25, 2.6 * blendTime);
  }

  /** A straight move that would pass through a building becomes a cut. */
  function pathBlocked(city) {
    for (let i = 1; i < 8; i++) {
      const u = i / 8;
      if (inside(city, lerp(fromPos.x, WANT.x, u), lerp(fromPos.y, WANT.y, u), lerp(fromPos.z, WANT.z, u), 5)) return true;
    }
    return false;
  }

  // ---- weight -------------------------------------------------------------------------------------
  /** Every footfall and landing gives the lens a small vertical heave: heavier and closer means more. */
  function feelSteps(m, on) {
    for (let i = 0; i < m.fighters.length; i++) {
      const f = m.fighters[i], s = mind[i & 7];
      if (on && !f.removed) {
        const d = Math.hypot(f.pos.x - pos.x, f.pos.y - pos.y, f.pos.z - pos.z);
        const near = clamp(62 / Math.max(20, d), 0, 1.5);
        const heft = f.weight * f.weight * near * near;
        if (f.stepFoot !== s.foot) kick(0.2 * heft * (Math.hypot(f.vel.x, f.vel.z) > 35 ? 1 : 0.5));
        if (f.grounded && !s.grounded && s.vy < -36) kick(0.42 * heft * Math.min(1.8, -s.vy / 100));
      }
      s.foot = f.stepFoot;
      s.vy = f.vel.y;
      s.grounded = f.grounded;
    }
  }
  function kick(metres) { thump.v -= Math.min(metres, 1.4) * 26; }

  function runThump(dt) {
    // lightly damped 3.5 Hz: one dip and a small settle
    const w = 22, n = dt > 0.02 ? 3 : 1, h = dt / n;
    for (let i = 0; i < n; i++) {
      thump.v += (-w * w * thump.x - 2 * 0.42 * w * thump.v) * h;
      thump.x += thump.v * h;
    }
    thump.x = clamp(thump.x, -1.3, 1.3);
  }

  return {
    camera,
    get yaw() { return s.yaw; },
    set yaw(v) { s.yaw = s.base = v; },
    get position() { return pos; },
    get shot() { return shot ? shot.type : 'arena'; },
    get calm() { return calm.matches; },

    reset(startYaw = 0) {
      s.yaw = s.base = startYaw;
      shot = null;
      s.blend = 0;
      play.arm = play.lift = 0;
      s.manual = 0;
      s.autoSpeed = 0;
      turning = false;
      s.holdT = 0;
      turnGoal = riseGoal = closeGoal = 0;
      set(rise, 0);
      set(punch, 0);
      set(thump, 0);
      primed = false;
      sideCheck = false;
    },

    /** Start yawed so that fighters a and b stand left and right of each other. */
    frame(a, b) {
      s.yaw = s.base = Math.atan2(-(b.z - a.z), b.x - a.x);
      primed = false;
      sideCheck = true;
    },

    /**
     * Film one fighter. `angle` is measured from `base` (default: the way they face), `rise`, `aim` and `crane`
     * are in body heights, `low` puts the lens that many metres above the street instead of `rise`.
     */
    closeup(fighter, {
      angle = 0.35, distance: d = 62, rise: up = 0.62, aim = 0.62, spin = 0, push = 8, pushTime = 1.2, blend: b = 0.45,
      base: from = fighter.yaw, fov: zoom = BASE_FOV, low = null, crane = 0, partner = null,
    } = {}) {
      cut(b);
      const scale = fighter.height / 25;
      shot = {
        type: 'closeup', fighter, partner, angle, distance: d * scale, rise: up, aim, spin, push: push * scale, pushTime, base: from,
        fov: zoom, low, crane, age: 0, turn: spin, turnedAt: 0, room: 0, arm: 0, lift: 0, at: new THREE.Vector3(), cleared: false,
      };
    },
    orbit(speed = 0.09) {
      if (shot?.type === 'orbit') return;
      shot = { type: 'orbit', speed, age: 0, turn: 0, arm: 0, lift: 0 };
      primed = false;
    },
    release(seconds = 0.7) {
      if (!shot) return;
      cut(seconds);
      shot = null;
    },

    /** Quick, small push of the lens on a heavy hit; strength 1 is the biggest blow in the game. */
    punch(strength = 0.5, shakeOn = true) {
      if (!shakeOn || calm.matches || s.punchCd > 0 || (shot && shot.type === 'orbit')) return;
      s.punchCd = 0.4;
      punch.v += clamp(strength, 0, 1) * 3 * 15 * Math.E; // peaks at `strength` * 3 degrees after 1/15 s
    },
    /** Stand at least this far back for a while, so a big blast fits the frame. */
    hold(metres, seconds) { holdDistance = metres; s.holdT = seconds; },
    /** Somebody else is driving the camera (fly-over, photo, debug): hand back the standard lens. */
    yield() { setFov(BASE_FOV); },

    update(m, dt, realDt, turn = 0, shakeOn = true) {
      const still = calm.matches;
      if (clutterCity !== m.city) findClutter(m.city);
      s.manual -= realDt;
      s.punchCd -= realDt;
      s.holdT -= dt;
      if (turn && !shot) {
        s.yaw += turn * 2.1 * realDt;
        s.manual = 4;
        s.autoSpeed = 0;
      }
      // Camera time is real time: it keeps gliding through hit-stop and slow motion.
      if (shot?.type === 'orbit') orbit(m, realDt);
      else {
        arena(m, realDt); // keeps tracking under a cinematic shot, so play resumes from the right place
        if (shot) closeup(m, realDt);
      }
      if (shot) keepOut(m, realDt);

      if (s.blend > 0) {
        if (blendCheck && (whips() || pathBlocked(m.city))) s.blend = 0;
        s.blend = Math.max(0, s.blend - realDt / blendTime);
      }
      blendCheck = false;
      const k = smooth(s.blend);
      pos.lerpVectors(WANT, fromPos, k);
      look.lerpVectors(LOOK, fromLook, k);
      if (k > 0 && inside(m.city, pos.x, pos.y, pos.z, 5)) { s.blend = 0; pos.copy(WANT); look.copy(LOOK); }
      const zoom = s.blend > 0 ? lerp(s.wantFov, fromFov, k) : s.wantFov;
      primed = true;

      const moving = shakeOn && !still;
      feelSteps(m, moving && m.mode !== 'attract');
      if (moving) runThump(realDt);
      else set(thump, 0);
      follow(punch, 0, 15, realDt);
      setFov(zoom - punch.x);
      s.fov = zoom; // blends start from the lens without the punch
      camera.position.copy(pos);
      camera.lookAt(look);
      if (moving) {
        // A lens this close needs less shake for the same feel.
        const near = clamp(pos.distanceTo(look) / 115, 0.45, 1);
        m.fx.getShake(SHAKE);
        camera.position.addScaledVector(SHAKE, near);
        camera.position.y += thump.x;
        const c = camera.position;
        c.y = Math.max(c.y, m.city.groundHeight(pos.x, pos.z) + 1.4);
        if (roofAt(m.city, c.x, c.z, 4) + 1 > c.y && roofAt(m.city, c.x, c.z, 4) > m.city.groundHeight(c.x, c.z) + 3) c.copy(pos);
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
