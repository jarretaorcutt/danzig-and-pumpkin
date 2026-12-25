// The city fights back. Seven jobs: patrols that dart at ankles, barricades, trucks that lob foam, vans that ram, tanks that
// shell, helicopters that circle, and one enormous silly thing. flavors.js dresses them per city, response.js decides who comes when.
// Nobody is hurt: crews bail out under parachutes, and robots and toys have no crew.
import * as THREE from 'three';
import { makeVehicle, crewGeometry, chuteGeometry, vehicleMaterial, vehicleTime, DRONES } from './vehicles.js';
import { TRAITS } from './flavors.js';
import { createResponse } from './response.js';
import { applyHit, strikeRadius } from './combat.js';
import { clamp, dist2d, dampAngle, turnToward, wrapAngle, yawOf } from '../core/math.js';

const P = new THREE.Vector3();
const D = new THREE.Vector3();
const Q = new THREE.Vector3();
const M = new THREE.Matrix4();
const R = new THREE.Quaternion();
const E = new THREE.Euler();
const S = new THREE.Vector3();
const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);

// carry: damage when a monster throws one. No carry: it cannot be picked up.
const STATS = {
  patrol: { hp: 24, radius: 4.2, height: 4.5, score: 150, carry: 84 },
  barrier: { hp: 1, radius: 4.8, height: 4, score: 50 },
  truck: { hp: 75, radius: 6, height: 7, score: 350, carry: 104 },
  van: { hp: 75, radius: 6, height: 6.5, score: 400, carry: 108 },
  tank: { hp: 90, radius: 6.4, height: 6, score: 500, carry: 118 },
  heli: { hp: 60, radius: 6.5, height: 8, score: 900 },
  boss: { hp: 640, radius: 10, height: 20, score: 4000, carry: 165 },
};
// How each boss moves: distance it likes to keep, walking speed, seconds between attacks.
const BOSS = {
  glove: { keep: 30, speed: 24, rest: 2.6 },
  mainframe: { keep: 58, speed: 15, rest: 3 },
  duck: { keep: 0, speed: 0, rest: 1.5 },
  thrower: { keep: 80, speed: 18, rest: 3 },
  nutcracker: { keep: 52, speed: 15, rest: 3 },
};
const GRAVITY = 60;
const WATER_Y = -1.3;
const EDGE = 228;

const soft = (o) => ({ kb: 34, lift: 10, stun: 0.22, hitstop: 0.04, shake: 1.6, soft: true, sfx: 'heavy', ...o });
const HITS = {
  bump: soft({ dmg: 9, kb: 14, stun: 0.12, hitstop: 0.03, shake: 0.8, sfx: 'punch' }),
  foam: soft({ dmg: 13, kb: 18, hitstop: 0, shake: 0.7, sfx: 'splash' }),
  ram: soft({ dmg: 20, kb: 52, stun: 0.3, shake: 2.2 }),
  shell: soft({ dmg: 30 }),
  missile: soft({ dmg: 24 }),
  bolt: soft({ dmg: 15, kb: 20 }),
  zap: soft({ dmg: 6, kb: 8, stun: 0.1, hitstop: 0, shake: 0.5, sfx: 'punch' }),
  punch: { dmg: 36, kb: 112, lift: 42, stun: 0.5, hitstop: 0.1, shake: 3, knockdown: true, heavyFx: true, sfx: 'heavy' },
  slam: { dmg: 28, kb: 78, lift: 38, stun: 0.5, hitstop: 0.08, shake: 3, knockdown: true, heavyFx: true, sfx: 'heavy' },
  stomp: { dmg: 24, kb: 80, lift: 34, stun: 0.5, hitstop: 0.06, shake: 2.4, knockdown: true, heavyFx: true, sfx: 'heavy' },
  ball: soft({ dmg: 32, kb: 50, lift: 18, stun: 0.35 }),
};

// Vehicle meshes are pooled for the life of the app so matches never accumulate geometry.
const modelPool = new Map();
const poolKey = (skin, quality) => `${skin}:${quality}`;
function takeModel(skin, quality) {
  return modelPool.get(poolKey(skin, quality))?.pop() || Object.assign(makeVehicle(skin, quality), { quality });
}
function recycle(model) {
  model.group.removeFromParent();
  model.group.visible = true;
  model.walk?.(0);
  if (model.turret) model.turret.rotation.y = 0;
  const key = poolKey(model.skin, model.quality);
  if (!modelPool.has(key)) modelPool.set(key, []);
  modelPool.get(key).push(model);
}

// Everyone who bails out shares two instanced meshes.
const CREW = 14;
let crewMeshes = null;
const crewList = Array.from({ length: CREW }, () => ({ t: -1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, floor: 0, spin: 0 }));

export function createMilitary(m) {
  const units = [];
  const wrecks = [];
  const response = createResponse(m);
  let loop = null, loopName = '', sirenT = 0, crewUp = false;

  // ---- arriving --------------------------------------------------------------------------------------
  function edgePoint(out, water) {
    for (let tries = 0; tries < (water ? 40 : 12); tries++) {
      const a = m.rng() * Math.PI * 2;
      const r = water ? 60 + m.rng() * 165 : 205 + m.rng() * 20;
      out.set(clamp(Math.cos(a) * r, -226, 226), 0, clamp(Math.sin(a) * r, -226, 226));
      out.y = m.city.groundHeight(out.x, out.z);
      if (water && !wet(out.x, out.z, 7)) continue;
      P.copy(out);
      if (!m.city.collideCircle(P, 6, 5)) return out;
    }
    return water ? null : out;
  }
  const deep = (x, z) => m.city.groundHeight(x, z) < -0.5;
  const wet = (x, z, r) => deep(x, z) && deep(x + r, z) && deep(x - r, z) && deep(x, z + r) && deep(x, z - r);

  function spawn(kind, at, skin) {
    const list = response.flavor.kinds[kind];
    skin = skin || (list.length > 1 ? list[Math.floor(m.rng() * list.length)] : list[0]);
    const pos = new THREE.Vector3();
    if (at) pos.copy(at);
    else if (!edgePoint(pos, TRAITS[skin].water)) { skin = list[0]; edgePoint(pos); } // no lake to sail on
    const model = takeModel(skin, m.quality);
    const s = STATS[kind];
    const half = model.halfHeight;
    const u = {
      kind, skin, alive: true, model, hp: s.hp, maxHp: s.hp, radius: s.radius, height: Math.max(s.height, half * 2), score: s.score,
      pos, yaw: 0, turretYaw: 0, cooldown: 2.5 + m.rng() * 2.5, grab: !!s.carry && kind !== 'boss', minor: kind === 'barrier',
      water: !!TRAITS[skin].water, orbit: m.rng() * Math.PI * 2, orbitDir: m.rng() < 0.5 ? -1 : 1, detour: 0, detourYaw: 0,
      flash: 0, bob: m.rng() * 6, phase: 0, stun: 0, dart: 0, mode: 'go', t: 0, shots: 0, shotT: 0, aim: null, age: 0,
      vx: 0, vy: 0, vz: 0, vr: 0, soak: 0, broken: false, tilt: 0, lift: 0, target: null, by: null, drones: null,
    };
    const air = kind === 'heli';
    u.pos.y = u.water ? WATER_Y + half : air ? 62 : m.city.groundHeight(pos.x, pos.z) + half;
    u.yaw = yawOf(-pos.x, -pos.z);
    if (kind === 'boss') { u.mode = 'drop'; u.lift = 150; u.cooldown = 1.6; }
    if (kind === 'barrier') m.fx.dust(P.copy(u.pos), 1.1);
    if (model.swarm) u.drones = resetSwarm(model);
    u.turretYaw = u.yaw;
    model.group.position.copy(u.pos);
    model.group.rotation.set(0, u.yaw, 0);
    model.group.scale.setScalar(model.scale);
    m.scene.add(model.group);
    units.push(u);
    if (kind === 'patrol' && sirenT <= 0 && m.phase === 'fight') {
      sirenT = 7;
      m.audio.sfx(TRAITS[skin].robot ? 'robot' : m.cityId === 'northpole' ? 'jingle' : 'siren', { pan: m.pan(u.pos), volume: 0.4 });
    }
    return u;
  }

  function remove(u) {
    u.alive = false;
    u.aim?.release();
    u.aim = null;
    const i = units.indexOf(u);
    if (i >= 0) units.splice(i, 1);
  }

  function quarry(u) {
    let best = null, bd = Infinity;
    for (const f of m.fighters) {
      if (!f.alive) continue;
      const d = dist2d(u.pos, f.pos) * (f.human ? 0.8 : 1);
      if (d < bd) { bd = d; best = f; }
    }
    return best;
  }

  const hitOf = (name) => { const h = HITS[name]; h.scale = m.militaryDamage; return h; };

  // ---- shooting --------------------------------------------------------------------------------------
  /** A lobbed shot with a ring where it will land. */
  function lob(u, target, o) {
    const flight = o.flight || 1.15, gravity = 46, lead = 0.55;
    D.set(target.pos.x + target.vel.x * lead + (o.dx || 0), 0, target.pos.z + target.vel.z * lead + (o.dz || 0));
    D.y = target.pos.y + 6;
    P.set(u.pos.x + Math.sin(u.turretYaw) * o.out, u.pos.y + o.up, u.pos.z + Math.cos(u.turretYaw) * o.out);
    Q.set((D.x - P.x) / flight, (D.y - P.y) / flight + 0.5 * gravity * flight, (D.z - P.z) / flight);
    m.projectiles.spawn({
      type: o.type, team: 9, pos: P, vel: Q, gravity, radius: o.radius || 1.6, ttl: 3, splash: o.splash || 9, cityR: o.cityR ?? 9, cityPower: o.city ?? 45,
      hit: hitOf(o.hit),
    });
    m.marks.ring(o.mark || 0xff3020, flight).ring(D, (o.splash || 9) + 1, m.floorAt(D), 1);
    if (o.flash) m.fx.explosion(P, o.flash);
    m.audio.sfx(o.sfx || 'tank_fire', { pan: m.pan(u.pos), volume: 0.8, pitch: o.pitch || 1 });
  }

  /** A straight shot from `side` metres right of the middle. */
  function bolt(u, target, yaw, side, out, up, speed, hit, spread = 0) {
    P.set(u.pos.x + Math.sin(yaw) * out + Math.cos(yaw) * side, u.pos.y + up, u.pos.z + Math.cos(yaw) * out - Math.sin(yaw) * side);
    const d = Math.max(20, dist2d(P, target.pos));
    D.set(Math.sin(yaw + spread), (target.pos.y + target.height * 0.45 - P.y) / d, Math.cos(yaw + spread)).normalize().multiplyScalar(speed);
    m.projectiles.spawn({ type: 'bolt', team: 9, pos: P, vel: D, radius: hit === 'zap' ? 1 : 1.5, ttl: 1.8, cityR: 4, cityPower: hit === 'zap' ? 8 : 20, hit: hitOf(hit) });
    m.audio.sfx('zap', { pan: m.pan(u.pos), volume: hit === 'zap' ? 0.45 : 0.75, pitch: hit === 'zap' ? 1.25 : 0.9 });
  }

  function fireMissile(u, target) {
    P.set(u.pos.x + Math.sin(u.yaw) * 4, u.pos.y - 2, u.pos.z + Math.cos(u.yaw) * 4);
    D.set(target.pos.x - P.x, target.pos.y + target.height * 0.5 - P.y, target.pos.z - P.z).normalize().multiplyScalar(78);
    m.projectiles.spawn({
      type: 'missile', team: 9, pos: P, vel: D, radius: 1.8, ttl: 3.2, homing: 0.7, target,
      splash: 8, cityR: 8, cityPower: 40, hit: hitOf('missile'),
    });
    m.audio.sfx('missile', { pan: m.pan(u.pos), volume: 0.8 });
  }

  // ---- driving ---------------------------------------------------------------------------------------
  /** Turn toward `want` and roll. Returns true when something is in the way. */
  function drive(u, want, speed, turn, dt) {
    if (u.detour > 0) { u.detour -= dt; want = u.detourYaw; speed = Math.max(speed, 19); }
    u.yaw = turnToward(u.yaw, want, turn * dt);
    const half = u.model.halfHeight;
    P.set(u.pos.x + Math.sin(u.yaw) * speed * dt, u.pos.y - half, u.pos.z + Math.cos(u.yaw) * speed * dt);
    const out = Math.abs(P.x) > EDGE || Math.abs(P.z) > EDGE;
    const dry = u.water && !deep(P.x + Math.sin(u.yaw) * 6, P.z + Math.cos(u.yaw) * 6);
    const blocked = out || dry || m.city.collideCircle(P, u.radius * 0.8, 5);
    if (blocked) {
      if (u.detour <= 0) {
        u.detour = u.kind === 'patrol' ? 0.6 : 1.1;
        u.detourYaw = u.yaw + (Math.PI * 0.55 + m.rng() * 0.5) * u.orbitDir;
        if (m.rng() < 0.3) u.orbitDir *= -1;
      }
    } else {
      u.pos.x = P.x;
      u.pos.z = P.z;
      u.phase += speed * dt * (u.model.pace || 0);
    }
    settle(u, dt);
    return blocked;
  }

  function settle(u, dt) {
    const half = u.model.halfHeight;
    if (u.water) u.pos.y = WATER_Y + half + Math.sin(u.age * 2.1 + u.bob) * 0.35;
    else {
      const y = m.city.supportHeight(u.pos.x, u.pos.z, 3, u.pos.y - half + 1) + half;
      u.pos.y = u.kind === 'tank' ? y : dt > 0 ? u.pos.y + clamp(y - u.pos.y, -60 * dt, 60 * dt) : y;
    }
  }

  function pose(u, pitch = 0, roll = 0) {
    const { group, turret } = u.model;
    group.position.set(u.pos.x, u.pos.y + u.lift, u.pos.z);
    group.rotation.set(pitch, u.yaw, roll, 'YXZ');
    if (turret) turret.rotation.y = wrapAngle(u.turretYaw - u.yaw);
    u.model.walk?.(u.phase);
  }

  /** Monsters that walk over vehicles shove them around and crunch them. */
  function crunch(u, dt) {
    for (const f of m.fighters) {
      if (!f.alive || !f.grounded) continue;
      const dx = u.pos.x - f.pos.x, dz = u.pos.z - f.pos.z;
      const d = Math.hypot(dx, dz) || 1;
      const min = f.radius * 0.75 + u.radius * 0.7;
      if (d >= min || Math.abs(u.pos.y - f.pos.y) > 12) continue;
      if (u.kind === 'barrier') { smash(u, f, 'fling'); return; }
      const toward = (f.vel.x * dx + f.vel.z * dz) / d;
      if (u.kind === 'patrol') {
        if (toward > (u.dart > 0 ? 30 : 13)) { smash(u, f, 'flat'); return; }
        if (u.dart > 0) {
          applyHit(m, null, f, hitOf('bump'), -dx, -dz);
          u.dart = 0;
          u.stun = 0.7;
          m.fx.sparks(u.pos, null, 0xffd070, 10);
        }
      }
      u.pos.x += (dx / d) * (min - d) * 0.6;
      u.pos.z += (dz / d) * (min - d) * 0.6;
      if (u.kind !== 'patrol' && Math.hypot(f.vel.x, f.vel.z) > 40) damage(u, 120 * dt, f);
      if (!u.alive) return;
    }
  }

  // ---- the seven jobs --------------------------------------------------------------------------------
  function updatePatrol(u, dt) {
    const t = quarry(u);
    let want = u.yaw, speed = 0;
    if (u.stun > 0) {
      u.stun -= dt;
      speed = -26 * Math.max(0, u.stun - 0.2);
    } else if (t) {
      const d = dist2d(u.pos, t.pos);
      const toward = yawOf(t.pos.x - u.pos.x, t.pos.z - u.pos.z);
      u.cooldown -= dt * m.militaryRate;
      if (u.dart > 0) {
        u.dart -= dt;
        want = toward;
        speed = 60;
      } else {
        const ring = 42 + u.orbit * 3;
        if (d > ring + 45) { want = toward; speed = 52; }
        else { want = toward + (Math.PI / 2 - clamp((d - ring) / 18, -1, 1) * 1.1) * u.orbitDir; speed = 36; }
        if (u.cooldown <= 0 && d < 80 && d > 20 && !u.water) {
          u.cooldown = 4.5 + m.rng() * 3.5;
          u.dart = 1.6;
          if (sirenT <= 2) { sirenT = 5; m.audio.sfx(TRAITS[u.skin].robot ? 'robot' : 'whoosh', { pan: m.pan(u.pos), volume: 0.5, pitch: 1.2 }); }
        } else if (u.water && u.cooldown <= 0 && d < 150) {
          u.cooldown = 4.5 + m.rng() * 3;
          u.turretYaw = toward;
          lob(u, t, { type: 'foam', hit: 'foam', out: 7, up: 3, flight: 1.3, splash: 8, city: 10, mark: 0x50c8ff, sfx: 'projectile', pitch: 0.8 });
        }
      }
    }
    drive(u, want, speed, u.dart > 0 ? 3.6 : 2.6, dt);
    u.turretYaw = u.yaw;
    pose(u, u.dart > 0 ? -0.06 : 0, u.water ? Math.sin(u.age * 1.7) * 0.07 : 0);
    crunch(u, dt);
  }

  function updateBarrier(u, dt) {
    const k = Math.min(1, u.age * 4);
    settle(u, 0);
    pose(u);
    u.lift = (1 - k) * -3; // pops up out of the road
    crunch(u, dt);
    if (u.alive && u.age > 40) { remove(u); recycle(u.model); }
  }

  /** Trucks and tanks: keep a distance, circle, aim, fire. */
  function updateGunner(u, dt) {
    const t = quarry(u), tank = u.kind === 'tank';
    let speed = 0, want = u.yaw;
    if (t) {
      const d = dist2d(u.pos, t.pos);
      const toward = yawOf(t.pos.x - u.pos.x, t.pos.z - u.pos.z);
      const far = tank ? 105 : 88, near = tank ? 52 : 42;
      if (u.shots > 0 || u.aim) speed = 0;
      else if (d > far) { want = toward; speed = tank ? 19 : 26; }
      else if (d < near) { want = toward + Math.PI; speed = tank ? 17 : 22; }
      else { want = toward + (Math.PI / 2) * u.orbitDir; speed = tank ? 8.5 : 14; }
      if (!u.aim) u.turretYaw = turnToward(u.turretYaw, toward, 1.7 * dt);
      u.cooldown -= dt * m.militaryRate;
      if (u.cooldown <= 0 && !u.shots && !u.aim && d < 170 && d > 20 && Math.abs(wrapAngle(toward - u.turretYaw)) < 0.12) fire(u, t);
      salvo(u, t, dt);
    }
    drive(u, want, speed, u.shots > 0 || u.aim ? 0 : 1.9, dt);
    pose(u);
    crunch(u, dt);
  }

  function fire(u, t) {
    u.cooldown = 3.6 + m.rng() * 3;
    switch (u.skin) {
      case 'walker': // a blue scanner line first, then both barrels
        u.t = 0.6;
        u.aim = m.marks.line(0x38c8ff, 0.6);
        break;
      case 'guardbot':
        u.shots = 3;
        u.shotT = 0.1;
        break;
      case 'armoured': case 'laketruck': case 'toytruck':
        lob(u, t, { type: 'foam', hit: 'foam', out: 7, up: 5.5, flight: 1.05, splash: 8, city: 10, mark: 0x50c8ff, sfx: 'projectile', pitch: 0.8 });
        break;
      case 'snowgun':
        lob(u, t, { type: 'snowball', hit: 'foam', out: 7, up: 6.5, flight: 1.05, splash: 8, city: 12, mark: 0xbfe6ff, sfx: 'throw' });
        break;
      case 'snowcat':
        lob(u, t, { type: 'snowball', hit: 'shell', out: 8, up: 4, radius: 2, mark: 0xbfe6ff, sfx: 'tank_fire', pitch: 1.2 });
        break;
      case 'toytank':
        lob(u, t, { type: 'cork', hit: 'shell', out: 11, up: 2.6, mark: 0xff3020, pitch: 1.35, sfx: 'boing' });
        break;
      default:
        lob(u, t, { type: 'shell', hit: 'shell', out: 11, up: 2.6, flash: 0.45 });
    }
  }

  /** Shots that come after an aiming line, or a few at a time. */
  function salvo(u, t, dt) {
    if (u.aim) {
      u.t -= dt;
      u.aim.line(u.pos, u.turretYaw, 95, 7, u.pos.y - u.model.halfHeight);
      if (u.t <= 0) {
        u.aim.release();
        u.aim = null;
        for (const side of [-4.4, 4.4]) bolt(u, t, u.turretYaw, side, 6, 3, 150, 'bolt', side * -0.004);
      }
    }
    if (u.shots > 0) {
      u.shotT -= dt;
      if (u.shotT <= 0) {
        u.shotT = 0.16;
        u.shots--;
        bolt(u, t, u.turretYaw, u.shots % 2 ? 3 : -3, 4, 1.5, 120, 'zap', (m.rng() - 0.5) * 0.06);
      }
    }
  }

  /** The van revs behind a warning line, charges, and needs a moment to recover. */
  function updateVan(u, dt) {
    const t = quarry(u);
    let shake = 0;
    if (u.mode === 'rev') {
      u.t -= dt;
      u.aim?.line(u.pos, u.yaw, 95, 10, u.pos.y - u.model.halfHeight);
      shake = Math.sin(u.age * 70) * 0.03;
      if (u.t <= 0) { u.mode = 'ram'; u.t = 1.05; u.aim?.release(); u.aim = null; m.audio.sfx('whoosh', { pan: m.pan(u.pos), pitch: 0.7 }); }
      settle(u, dt);
    } else if (u.mode === 'ram') {
      u.t -= dt;
      u.detour = 0;
      const blocked = drive(u, u.yaw, 92, 0, dt);
      let hit = null;
      for (const f of m.fighters) {
        if (!f.alive || Math.abs(f.pos.y - u.pos.y) > 9 || dist2d(f.pos, u.pos) > f.radius + u.radius) continue;
        hit = f;
        break;
      }
      if (hit) applyHit(m, null, hit, hitOf('ram'), Math.sin(u.yaw), Math.cos(u.yaw));
      if (blocked) { m.damageCity(null, P.set(u.pos.x + Math.sin(u.yaw) * 7, u.pos.y, u.pos.z + Math.cos(u.yaw) * 7), 6, 40, null); m.shake(1.2, 0.2); m.audio.sfx('crumble', { pan: m.pan(u.pos) }); }
      if (hit || blocked || u.t <= 0) {
        u.mode = 'dizzy';
        u.t = hit || blocked ? 1.5 : 0.6;
        u.detour = 0;
        if (hit || blocked) { m.fx.sparks(u.pos, null, 0xffe080, 16); m.fx.smoke(u.pos, 0.7, 1.2); }
      }
    } else if (u.mode === 'dizzy') {
      u.t -= dt;
      shake = Math.sin(u.age * 9) * 0.05;
      if (u.t <= 0) u.mode = 'go';
      settle(u, dt);
    } else if (t) {
      const d = dist2d(u.pos, t.pos);
      const toward = yawOf(t.pos.x - u.pos.x, t.pos.z - u.pos.z);
      u.cooldown -= dt * m.militaryRate;
      const ready = u.cooldown <= 0 && d < 90;
      if (ready && d > 26 && Math.abs(wrapAngle(toward - u.yaw)) < 0.08) {
        u.mode = 'rev';
        u.t = 0.8;
        u.cooldown = 4 + m.rng() * 3;
        u.aim = m.marks.line(0xff3020, 0.8);
        m.audio.sfx('charge', { pan: m.pan(u.pos), volume: 0.35, pitch: 1.3 });
      } else {
        const want = ready || d > 85 ? toward : d < 40 ? toward + Math.PI : toward + (Math.PI / 2) * u.orbitDir;
        drive(u, want, ready && d < 60 ? 9 : 25, ready ? 3 : 1.9, dt);
      }
    }
    u.turretYaw = u.yaw;
    pose(u, shake, shake * 0.6);
    crunch(u, dt);
  }

  function updateHeli(u, dt) {
    const t = quarry(u);
    let tx = 0, tz = 0, alt = 48;
    const low = u.drones ? 4 : 12;
    if (t) {
      u.orbit += dt * 0.34 * u.orbitDir;
      const r = u.drones ? 52 : 66;
      tx = t.pos.x + Math.cos(u.orbit) * r;
      tz = t.pos.z + Math.sin(u.orbit) * r;
      alt = Math.min(72, t.pos.y + t.height + low);
      const face = yawOf(t.pos.x - u.pos.x, t.pos.z - u.pos.z);
      u.yaw = dampAngle(u.yaw, face, 3, dt);
      u.cooldown -= dt * m.militaryRate;
      if (u.cooldown <= 0 && dist2d(u.pos, t.pos) < 130) {
        u.cooldown = 4.4 + m.rng() * 3;
        if (u.drones) { u.shots = 4; u.shotT = 0; } else fireMissile(u, t);
      }
      if (u.shots > 0) {
        u.shotT -= dt;
        if (u.shotT <= 0) {
          u.shotT = 0.14;
          u.shots--;
          bolt(u, t, face, (u.shots - 1.5) * 4, 5, (u.shots % 2) * 3 - 1, 120, 'zap');
        }
      }
    }
    const dx = tx - u.pos.x, dz = tz - u.pos.z;
    const d = Math.hypot(dx, dz) || 1;
    const sp = Math.min(34, d * 1.2);
    u.pos.x += (dx / d) * sp * dt;
    u.pos.z += (dz / d) * sp * dt;
    const roof = m.city.supportHeight(u.pos.x, u.pos.z, 6, 1000);
    const goal = Math.max(alt, roof + 9) + Math.sin(u.bob * 1.7) * 1.6;
    u.pos.y += clamp(goal - u.pos.y, -26 * dt, 26 * dt);
    if (u.drones) { flySwarm(u, dt, Math.ceil((u.hp / u.maxHp) * DRONES)); return; }
    u.model.group.position.copy(u.pos);
    u.model.group.rotation.set(clamp(sp / 34, 0, 1) * 0.16, u.yaw, Math.sin(u.bob * 1.3) * 0.05, 'YXZ');
    u.model.rotor.rotation.y += dt * 26;
    u.model.tail.rotation.x += dt * 34;
    u.model.beacon.visible = Math.sin(u.bob * 9) > 0.3;
  }

  // ---- drones: one unit, six little machines that drop out one by one ----------------------------------
  function resetSwarm(model) {
    if (!model.drones) model.drones = Array.from({ length: DRONES }, (_, i) => ({ a: i * 2.4, y: 0, v: 0, spin: 0, state: 0 }));
    for (const d of model.drones) { d.y = 0; d.v = 0; d.spin = 0; d.state = 0; }
    return model.drones;
  }

  /** `keep` drones stay up, the rest tumble. Returns how many are still in the air or falling. */
  function flySwarm(u, dt, keep) {
    const { swarm, group } = u.model;
    let busy = 0;
    group.position.copy(u.pos);
    group.rotation.set(0, 0, 0);
    for (let i = 0; i < DRONES; i++) {
      const d = u.drones[i];
      if (d.state === 0 && i >= keep) { d.state = 1; d.v = 8; m.fx.sparks(u.pos, null, 0x60c8ff, 10); }
      if (d.state === 2) { swarm.setMatrixAt(i, HIDE); continue; }
      busy++;
      const a = d.a + u.bob * 0.9, r = 3.2 + (i % 3) * 2.1;
      const x = Math.cos(a) * r, z = Math.sin(a * 1.3) * r, y = Math.sin(u.bob * 2 + i * 1.7) * 1.4 + ((i % 3) - 1) * 2;
      if (d.state === 1) {
        d.v -= GRAVITY * dt;
        d.y += d.v * dt;
        d.spin += dt * 13;
        const wy = u.pos.y + y + d.y;
        if (wy <= m.city.supportHeight(u.pos.x + x, u.pos.z + z, 1, wy + 3) + 0.6) {
          d.state = 2;
          m.fx.explosion(P.set(u.pos.x + x, wy + 1, u.pos.z + z), 0.45);
          m.audio.sfx('explosion', { pan: m.pan(P), volume: 0.3, pitch: 1.7 });
          swarm.setMatrixAt(i, HIDE);
          continue;
        }
      }
      R.setFromEuler(E.set(0.12 + d.spin, u.yaw + Math.sin(u.bob + i) * 0.2, Math.sin(u.bob * 2.3 + i) * 0.12 + d.spin * 0.7, 'YXZ'));
      swarm.setMatrixAt(i, M.compose(P.set(x, y + d.y, z), R, S.set(1, 1, 1)));
    }
    swarm.instanceMatrix.needsUpdate = true;
    return busy;
  }

  // ---- the big silly ones ----------------------------------------------------------------------------
  function updateBoss(u, dt) {
    const t = quarry(u), way = BOSS[u.skin], half = u.model.halfHeight;
    let pitch = 0, roll = 0;
    if (u.mode === 'drop') {
      u.vy -= 130 * dt;
      u.lift = Math.max(0, u.lift + u.vy * dt);
      if (u.lift <= 0) {
        u.mode = 'go';
        u.vy = 0;
        thud(u, 30, u.skin === 'duck');
      }
      pose(u);
      return;
    }
    if (!u.broken && u.hp < u.maxHp * 0.25) {
      u.broken = u.grab = true;
      u.t = 9;
      u.mode = 'broken';
      u.lift = 0;
      u.shots = 0;
      u.aim?.release();
      u.aim = null;
      m.fx.text(P.set(u.pos.x, u.pos.y + half + 8, u.pos.z), 'GRAB IT!', { color: 0xffe060, size: 2 });
      m.audio.sfx('robot', { pan: m.pan(u.pos), pitch: 0.6 });
    }
    if (u.mode === 'broken') {
      // Dizzy and sparking: pick it up now, before it pulls itself together.
      u.t -= dt;
      u.shotT -= dt;
      pitch = Math.sin(u.age * 5) * 0.07;
      roll = Math.cos(u.age * 4.1) * 0.09;
      if (u.shotT <= 0) {
        u.shotT = 0.35;
        P.set(u.pos.x + (m.rng() - 0.5) * 9, u.pos.y + (m.rng() - 0.2) * half, u.pos.z + (m.rng() - 0.5) * 9);
        m.fx.sparks(P, null, 0xffd060, 10);
        m.fx.smoke(P, 0.7, 0.6);
      }
      if (u.t <= 0) { u.mode = 'go'; u.broken = u.grab = false; u.hp = u.maxHp * 0.4; }
      settle(u, dt);
      pose(u, pitch, roll);
      return;
    }
    if (!t) { pose(u); return; }
    const d = dist2d(u.pos, t.pos);
    const toward = yawOf(t.pos.x - u.pos.x, t.pos.z - u.pos.z);
    u.cooldown -= dt * Math.min(1.4, m.militaryRate);
    let still = u.mode !== 'go' || u.shots > 0;

    if (u.skin === 'duck') {
      if (u.mode === 'hop') {
        u.t += dt;
        const k = Math.min(1, u.t / 1.05);
        u.pos.x = u.vx + (u.target.x - u.vx) * k;
        u.pos.z = u.vz + (u.target.z - u.vz) * k;
        u.lift = Math.sin(k * Math.PI) * 30;
        pitch = -Math.cos(k * Math.PI) * 0.35;
        if (k >= 1) {
          u.mode = 'go';
          u.lift = 0;
          thud(u, 24, true);
          strikeRadius(m, null, P.set(u.pos.x, u.pos.y - half + 4, u.pos.z), 17, hitOf('slam'), null, 9);
          m.damageCity(null, P, 14, 60, null);
        }
      } else {
        u.yaw = turnToward(u.yaw, toward, 2.4 * dt);
        roll = Math.sin(u.age * 6) * 0.05;
        if (u.cooldown <= 0) hop(u, t, toward, d);
      }
      settle(u, dt);
    } else {
      if (u.skin === 'glove') glove(u, t, toward, d, dt);
      else if (u.skin === 'thrower') {
        if (u.mode === 'wind') {
          u.t += dt;
          u.model.fling(u.t < 0.55 ? 0.35 - u.t * 0.7 : Math.min(1.9, (u.t - 0.55) * 14));
          if (u.t > 0.62 && u.shots === 0) {
            u.shots = -1;
            lob(u, t, { type: 'snowball', hit: 'ball', out: 5, up: 20, flight: 1.35, radius: 3.4, splash: 13, cityR: 12, city: 70, mark: 0xbfe6ff, sfx: 'throw', pitch: 0.7 });
          }
          if (u.t > 1.5) { u.shots = 0; u.mode = 'go'; u.model.fling(0.35); }
        } else if (u.cooldown <= 0 && d < 190) { u.cooldown = way.rest + m.rng(); u.mode = 'wind'; u.t = 0; u.shots = 0; }
        still = u.mode !== 'go';
      } else walkerBoss(u, t, d, dt);
      u.turretYaw = turnToward(u.turretYaw, toward, 1.5 * dt);
      const speed = still ? 0 : d > way.keep + 14 ? way.speed : d < way.keep - 14 && u.skin !== 'glove' ? -way.speed * 0.6 : 0;
      if (u.skin === 'glove' && u.mode !== 'go') settle(u, dt);
      else drive(u, toward, speed, still ? 0.4 : 1.4, dt);
    }
    pose(u, pitch, roll);

    // Too big to shove: it is the monster that has to step aside.
    if (u.lift < 4) {
      for (const f of m.fighters) {
        if (!f.alive || !f.grounded || f.state === 'climb') continue;
        const dx = f.pos.x - u.pos.x, dz = f.pos.z - u.pos.z, gap = Math.hypot(dx, dz) || 1, min = (f.radius + u.radius) * 0.85;
        if (gap >= min || f.pos.y > u.pos.y + half) continue;
        f.pos.x += (dx / gap) * (min - gap) * 0.7;
        f.pos.z += (dz / gap) * (min - gap) * 0.7;
      }
    }
  }

  function thud(u, radius, squeak) {
    P.set(u.pos.x, u.pos.y - u.model.halfHeight + 1, u.pos.z);
    m.fx.dust(P, 1.7);
    m.fx.shockwave(P, { radius, color: 0xfff0c0, duration: 0.5 });
    m.audio.sfx('land', { pan: m.pan(P) });
    if (squeak) m.audio.sfx('squeak', { pan: m.pan(P), pitch: 0.45 });
    m.shake(3, 0.4);
  }

  function hop(u, t, toward, d) {
    u.cooldown = BOSS.duck.rest + m.rng();
    u.mode = 'hop';
    u.t = 0;
    u.vx = u.pos.x;
    u.vz = u.pos.z;
    if (!u.target) u.target = new THREE.Vector3();
    // Straight for the monster if it is close; around the houses if they are in the way.
    const reach = Math.min(d, 58);
    for (const turn of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4]) {
      u.target.set(clamp(u.pos.x + Math.sin(toward + turn) * reach, -210, 210), 0, clamp(u.pos.z + Math.cos(toward + turn) * reach, -210, 210));
      u.target.y = m.city.groundHeight(u.target.x, u.target.z);
      if (!m.city.collideCircle(P.copy(u.target), 8, 6)) break;
    }
    m.marks.ring(0xff3020, 1.05).ring(u.target, 17, u.target.y, 1);
    m.audio.sfx('boing', { pan: m.pan(u.pos), pitch: 0.7 });
  }

  function glove(u, t, toward, d, dt) {
    if (u.mode === 'aim') {
      u.t -= dt;
      u.aim?.line(u.pos, u.yaw, 46, 15, u.pos.y - u.model.halfHeight);
      u.model.reach(2 - (0.9 - u.t) * 1.2);
      if (u.t <= 0) {
        u.mode = 'punch';
        u.aim?.release();
        u.aim = null;
        u.hitOnce = false;
        m.audio.sfx('boing', { pan: m.pan(u.pos), pitch: 0.6 });
        m.audio.sfx('whoosh', { pan: m.pan(u.pos), pitch: 0.6 });
      }
    } else if (u.mode === 'punch') {
      u.t += dt;
      const r = u.t < 0.14 ? 1 + (u.t / 0.14) * 27 : Math.max(2, 28 - (u.t - 0.14) * 24);
      u.model.reach(r);
      if (u.t < 0.32) {
        const s = u.model.scale;
        P.set(u.pos.x + Math.sin(u.yaw) * r * s, u.pos.y + 3, u.pos.z + Math.cos(u.yaw) * r * s);
        for (const f of m.fighters) {
          if (u.hitOnce || !f.alive || Math.abs(f.pos.y - u.pos.y) > 16) continue;
          const along = (f.pos.x - u.pos.x) * Math.sin(u.yaw) + (f.pos.z - u.pos.z) * Math.cos(u.yaw);
          const across = Math.abs((f.pos.x - u.pos.x) * Math.cos(u.yaw) - (f.pos.z - u.pos.z) * Math.sin(u.yaw));
          if (along < 0 || along > r * s + 7 + f.radius || across > 7 + f.radius * 0.8) continue;
          if (applyHit(m, null, f, hitOf('punch'), Math.sin(u.yaw), Math.cos(u.yaw)) !== 'immune') { u.hitOnce = true; m.fx.text(P, 'POW!', { color: 0xff5040, size: 2 }); }
        }
        m.damageCity(null, P, 8, 260 * dt, null);
      }
      if (u.t > 1.3) { u.mode = 'go'; u.model.reach(2); }
    } else if (u.cooldown <= 0 && d < 46 && Math.abs(wrapAngle(toward - u.yaw)) < 0.12) {
      u.cooldown = BOSS.glove.rest + m.rng();
      u.mode = 'aim';
      u.t = 0.9;
      u.aim = m.marks.line(0xff3020, 0.9);
      m.audio.sfx('charge', { pan: m.pan(u.pos), volume: 0.6 });
    }
  }

  /** The mainframe and the nutcracker walk on two legs: a volley from far away, a stamp close by. */
  function walkerBoss(u, t, d, dt) {
    const wood = u.skin === 'nutcracker';
    if (u.mode === 'stomp') {
      u.t -= dt;
      u.lift = Math.sin(clamp(1 - u.t / 0.75, 0, 1) * Math.PI) * 7;
      if (u.t <= 0) {
        u.mode = 'go';
        u.lift = 0;
        thud(u, 30);
        strikeRadius(m, null, P.set(u.pos.x, u.pos.y - u.model.halfHeight + 3, u.pos.z), 21, hitOf('stomp'), null, 9);
        m.damageCity(null, P, 14, 50, null);
      }
    } else if (u.shots > 0) {
      u.shotT -= dt;
      if (wood) u.model.jaw.position.y = 8.2 - 1.1 * clamp(u.shotT * 6, 0, 1);
      if (u.shotT <= 0) {
        u.shotT = wood ? 0.34 : 0.13;
        u.shots--;
        if (wood) {
          const a = m.rng() * Math.PI * 2, r = u.shots * 6;
          lob(u, t, { type: 'walnut', hit: 'foam', out: 5, up: 7, dx: Math.cos(a) * r, dz: Math.sin(a) * r, radius: 1.8, splash: 9, city: 30, sfx: 'throw', pitch: 1.2 });
        } else bolt(u, t, u.turretYaw, u.shots % 2 ? 9.5 : -9.5, 7, -2, 135, 'zap', (u.shots % 2 ? -1 : 1) * 0.02 + (m.rng() - 0.5) * 0.08);
        if (u.shots === 0 && wood) u.model.jaw.position.y = 8.2;
      }
    } else if (u.cooldown <= 0) {
      u.cooldown = BOSS[u.skin].rest + m.rng();
      if (d < 34) {
        u.mode = 'stomp';
        u.t = 0.75;
        m.marks.ring(0xff3020, 0.75).ring(u.pos, 21, u.pos.y - u.model.halfHeight, 1);
      } else if (d < 170) { u.shots = wood ? 4 : 8; u.shotT = 0.4; if (!wood) m.audio.sfx('robot', { pan: m.pan(u.pos), pitch: 0.7, volume: 0.7 }); }
    }
  }

  // ---- being smashed ---------------------------------------------------------------------------------
  function damage(u, amount, by) {
    if (!u.alive) return;
    if (u.kind === 'boss') {
      // Fast multi-hit attacks count a few times a second, so nothing this size melts in one blast.
      if (u.soak > 0 || u.mode === 'drop') return;
      if (amount > 12) u.soak = 0.14;
      amount = Math.min(amount, 120);
    }
    u.hp -= amount;
    u.flash = 0.12;
    if (u.hp > 0) {
      m.fx.sparks(u.pos, null, TRAITS[u.skin].robot ? 0x60c8ff : 0xffc060, 8);
      return;
    }
    smash(u, by, u.kind === 'patrol' || u.kind === 'barrier' ? 'fling' : u.kind === 'heli' ? 'fall' : u.kind === 'boss' ? 'topple' : 'burst');
  }

  /** flat: stamped into the road. fling: punched over the rooftops. fall: spins down. topple: the slow goodbye of a giant. */
  function smash(u, by, how) {
    remove(u);
    credit(u, by, u.pos);
    const { color, robot } = TRAITS[u.skin];
    u.mode = how;
    u.t = 0;
    u.by = by || null;
    if (u.kind === 'barrier') {
      m.fx.debris(u.pos, { count: 10, color, size: 0.7 });
      m.fx.sparks(u.pos, null, 0xffd080, 10);
      m.audio.sfx('crumble', { pan: m.pan(u.pos), pitch: 1.4, volume: 0.6 });
    } else {
      bail(u);
      if (robot) m.fx.sparks(u.pos, null, 0x60c8ff, 24);
      m.fx.debris(u.pos, { count: how === 'flat' ? 8 : 16, color, size: how === 'flat' ? 0.7 : 1 });
    }
    if (how === 'burst') {
      m.fx.explosion(u.pos, 1.8);
      m.fx.fire(u.pos, 1.1, 2.4);
      m.fx.smoke(u.pos, 1.6, 3);
      m.audio.sfx('explosion', { pan: m.pan(u.pos) });
      m.shake(2.4, 0.3);
      recycle(u.model);
      return;
    }
    if (how === 'flat') {
      m.fx.dust(u.pos, 1.3);
      m.audio.sfx('car_crush', { pan: m.pan(u.pos) });
      m.shake(1, 0.15);
      u.pos.y += 0.25 - u.model.halfHeight * 0.88;
    } else if (how === 'fling') {
      const dx = by ? u.pos.x - by.pos.x : 0, dz = by ? u.pos.z - by.pos.z : 1, d = Math.hypot(dx, dz) || 1;
      const power = u.kind === 'barrier' ? 42 : 85;
      u.vx = (dx / d) * power;
      u.vz = (dz / d) * power;
      u.vy = 24 + m.rng() * 14;
      u.vr = 7 + m.rng() * 6;
      if (u.kind === 'patrol') m.audio.sfx('heavy', { pan: m.pan(u.pos), pitch: 1.2 });
    } else if (how === 'fall') {
      // Spin down in flames.
      u.vy = -8;
      m.fx.explosion(u.pos, u.drones ? 0.7 : 1.5);
      m.audio.sfx('explosion', { pan: m.pan(u.pos) });
      m.shake(2.4, 0.3);
    } else {
      u.shotT = 0;
      u.lift = 0;
      m.stop(0.16);
      m.ui.popup(response.flavor.bossDown);
      m.audio.sfx('collapse', { pan: m.pan(u.pos) });
    }
    wrecks.push(u);
  }

  /** Returns true when the wreck is finished with. */
  function updateWreck(u, dt) {
    const { group, halfHeight: half, scale } = u.model;
    u.t += dt;
    if (u.mode === 'flat') {
      const k = u.t > 1.5 ? Math.max(0, 1 - (u.t - 1.5) * 3) : 1;
      group.scale.set(scale * 1.25 * k, scale * 0.12, scale * 1.18 * k);
      group.rotation.set(0, u.yaw, 0);
      group.position.copy(u.pos);
      return k <= 0;
    }
    if (u.mode === 'topple') {
      u.shotT -= dt;
      if (u.shotT <= 0) {
        u.shotT = 0.26;
        P.set(u.pos.x + (m.rng() - 0.5) * 14, u.pos.y + (m.rng() - 0.35) * half * 1.6, u.pos.z + (m.rng() - 0.5) * 14);
        m.fx.explosion(P, 0.9);
        m.audio.sfx('explosion', { pan: m.pan(P), volume: 0.5, pitch: 1.3 });
        m.shake(1.6, 0.25);
      }
      const k = clamp(u.t / 2, 0, 1), lean = k * k * k * 1.5;
      group.rotation.set(-lean, u.yaw, Math.sin(u.t * 13) * 0.03, 'YXZ');
      group.position.set(u.pos.x - Math.sin(u.yaw) * lean * half * 0.7, u.pos.y - lean * half * 0.35, u.pos.z - Math.cos(u.yaw) * lean * half * 0.7);
      if (u.t < 2.05) return false;
      P.copy(group.position);
      m.fx.explosion(P, 3);
      m.fx.fire(P, 1.6, 3);
      m.fx.smoke(P, 2.6, 3);
      m.fx.shockwave(P, { radius: 55, color: 0xffd080, duration: 0.6 });
      m.fx.debris(P, { count: 34, color: TRAITS[u.skin].color, size: 1.6 });
      m.audio.sfx('explosion', { pan: m.pan(P), pitch: 0.7 });
      m.shake(5, 0.7);
      m.damageCity(u.by, P, 18, 110, null);
      if (m.pickups.items.length < 4) m.pickups.spawn('bone', P.x, P.z, 24);
      return true;
    }
    if (u.drones) { // a whole swarm raining down
      u.bob += dt;
      return flySwarm(u, dt, 0) === 0;
    }
    if (u.mode === 'fall') {
      u.vy -= GRAVITY * dt;
      u.yaw += 7 * dt;
      u.pos.y += u.vy * dt;
      group.rotation.set(0.4, u.yaw, 0.3);
      u.model.rotor.rotation.y += dt * 12;
      u.shotT -= dt;
      if (u.shotT <= 0) { u.shotT = 0.08; m.fx.smoke(u.pos, 0.8, 0.5); }
    } else {
      u.vy -= GRAVITY * dt;
      u.pos.x += u.vx * dt;
      u.pos.y += u.vy * dt;
      u.pos.z += u.vz * dt;
      u.tilt += u.vr * dt;
      group.rotation.set(-u.tilt, u.yaw, u.tilt * 0.6, 'YXZ');
    }
    group.position.copy(u.pos);
    const floor = m.city.supportHeight(u.pos.x, u.pos.z, 3, u.pos.y + 4) + 2;
    let landed = u.pos.y <= floor && u.vy < 0;
    if (!landed && u.mode === 'fling' && u.t > 0.08) landed = m.city.collideCircle(P.set(u.pos.x, u.pos.y, u.pos.z), 2.5, 1) || Math.abs(u.pos.x) > EDGE + 20 || Math.abs(u.pos.z) > EDGE + 20;
    if (!landed) return false;
    if (u.pos.y < floor) u.pos.y = floor;
    if (u.kind === 'barrier') { m.fx.dust(u.pos, 1); return true; }
    const big = u.kind === 'heli';
    m.fx.explosion(u.pos, big ? 1.7 : 1.1);
    if (big) m.fx.fire(u.pos, 1.1, 2.5);
    m.damageCity(big ? null : u.by, u.pos, big ? 12 : 9, big ? 90 : 55, null);
    m.audio.sfx('explosion', { pan: m.pan(u.pos), volume: big ? 1 : 0.6, pitch: big ? 1 : 1.25 });
    m.shake(big ? 2.2 : 1.4, 0.3);
    return true;
  }

  function credit(u, by, at) {
    if (!by) return;
    const { kind, skin } = u;
    const { counts } = m;
    if (kind === 'heli') counts.helis++;
    else if (kind === 'tank') counts.tanks++;
    if (kind === 'boss') counts.bosses++;
    if (kind !== 'heli' && kind !== 'barrier') counts.ground++;
    m.addScore(STATS[kind].score, at, kind !== 'barrier');
    const gain = kind === 'boss' ? 0.3 : kind === 'barrier' ? 0.01 : kind === 'patrol' ? 0.03 : 0.06;
    by.addRage?.(gain);
    if (by.energy !== undefined) by.energy = Math.min(1, by.energy + gain);
    if (kind === 'barrier') return;
    const type = kind === 'boss' ? 'boss' : TRAITS[skin].robot ? 'robot' : kind === 'tank' || kind === 'heli' ? kind : 'vehicle';
    m.bus.emit('news', { type, who: by.id, position: new THREE.Vector3().copy(at), value: TRAITS[skin].name });
  }

  // ---- the crew always gets out ----------------------------------------------------------------------
  function bail(u) {
    const n = TRAITS[u.skin].crew || 0;
    for (let i = 0; i < n; i++) {
      const c = crewList.find((x) => x.t < 0);
      if (!c) return;
      const a = m.rng() * Math.PI * 2;
      c.t = 0;
      c.x = u.pos.x; c.y = u.pos.y + 3; c.z = u.pos.z;
      c.vx = Math.cos(a) * 12; c.vz = Math.sin(a) * 12; c.vy = 46 + m.rng() * 16;
      c.spin = a;
      crewUp = true;
    }
  }

  function updateCrew(dt) {
    if (!crewMeshes) {
      const make = (geo) => {
        const mesh = new THREE.InstancedMesh(geo, vehicleMaterial(), CREW);
        mesh.frustumCulled = false;
        mesh.castShadow = true;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        return mesh;
      };
      crewMeshes = [make(crewGeometry()), make(chuteGeometry())];
    }
    if (crewMeshes[0].parent !== m.scene) m.scene.add(crewMeshes[0], crewMeshes[1]);
    crewUp = false;
    for (let i = 0; i < CREW; i++) {
      const c = crewList[i];
      let body = HIDE, chute = HIDE;
      if (c.t >= 0) {
        crewUp = true;
        c.t += dt;
        const open = c.vy < 0;
        c.vy = open ? Math.max(-13, c.vy - GRAVITY * dt) : c.vy - GRAVITY * dt;
        c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
        const floor = m.city.supportHeight(c.x, c.z, 0.5, c.y + 2);
        if (open && c.y <= floor) { m.fx.dust(P.set(c.x, floor + 0.5, c.z), 0.5); c.t = -1; } // and runs for it
        else {
          E.set(open ? Math.sin(c.t * 3) * 0.2 : c.t * 11, c.spin + (open ? c.t * 0.6 : 0), open ? Math.cos(c.t * 2.3) * 0.2 : 0, 'YXZ');
          body = M.compose(P.set(c.x, c.y, c.z), R.setFromEuler(E), S.setScalar(1.15));
          crewMeshes[0].setMatrixAt(i, body);
          if (open) chute = body;
        }
      }
      if (body === HIDE) crewMeshes[0].setMatrixAt(i, HIDE);
      crewMeshes[1].setMatrixAt(i, chute);
    }
    for (const mesh of crewMeshes) { mesh.instanceMatrix.needsUpdate = true; mesh.visible = crewUp; }
  }

  function clearCrew() {
    for (const c of crewList) c.t = -1;
    crewUp = false;
    if (crewMeshes) for (const mesh of crewMeshes) mesh.removeFromParent();
  }

  function setLoop(name) {
    if (name === loopName) return;
    loop?.stop();
    loop = name ? m.audio.loop(name, { volume: name === 'heli_loop' ? 0.35 : 0.3 }) : null;
    loopName = name;
  }

  return {
    units,
    response,
    get level() { return response.level; },
    spawn,
    damage,
    count(kind) {
      let n = 0;
      for (const u of units) if (u.kind === kind) n++;
      return n;
    },
    /** A monster picks a vehicle up: it leaves the army and becomes a throwable item. */
    take(u) {
      remove(u);
      bail(u);
      u.lift = 0;
      if (u.model.turret) u.model.turret.rotation.y = 0;
      u.model.walk?.(0);
      u.model.group.scale.setScalar(u.model.scale);
      const boss = u.kind === 'boss';
      return {
        kind: 'tank', unit: u, object: u.model.group, model: u.model, damage: STATS[u.kind].carry, mass: boss ? 3 : 2,
        hold: Math.max(1.5, u.model.halfHeight * 1.35), big: boss, color: TRAITS[u.skin].color,
      };
    },
    wrecked(item, by) {
      if (!item?.model) return;
      credit(item.unit, by, item.object.position);
      if (item.big) {
        m.ui.popup(response.flavor.bossDown);
        m.fx.shockwave(item.object.position, { radius: 55, color: 0xffd080, duration: 0.6 });
        m.shake(5, 0.7);
      }
      recycle(item.model);
      item.model = null;
    },
    update(dt) {
      vehicleTime.value = (vehicleTime.value + dt) % 3600;
      sirenT -= dt;
      let flying = '';
      for (let i = units.length - 1; i >= 0; i--) {
        const u = units[i];
        if (!u) continue;
        u.age += dt;
        u.bob += dt;
        if (u.soak > 0) u.soak -= dt;
        switch (u.kind) {
          case 'patrol': updatePatrol(u, dt); break;
          case 'barrier': updateBarrier(u, dt); break;
          case 'van': updateVan(u, dt); break;
          case 'heli': updateHeli(u, dt); flying = u.drones ? 'drone_loop' : 'heli_loop'; break;
          case 'boss': updateBoss(u, dt); break;
          default: updateGunner(u, dt);
        }
        if (!u.alive) continue;
        u.flash = Math.max(0, u.flash - dt);
        u.model.group.scale.setScalar(u.model.scale * (1 + u.flash * (u.kind === 'boss' ? 0.4 : 1.2)));
      }
      for (let i = wrecks.length - 1; i >= 0; i--) {
        const u = wrecks[i];
        if (!updateWreck(u, dt)) continue;
        recycle(u.model);
        wrecks.splice(i, 1);
      }
      if (crewUp) updateCrew(dt);
      setLoop(flying);
    },
    silence() { setLoop(''); },
    clear() {
      for (const u of units) { u.aim?.release(); recycle(u.model); }
      for (const u of wrecks) recycle(u.model);
      units.length = 0;
      wrecks.length = 0;
      setLoop('');
      clearCrew();
      response.clear();
    },
  };
}
