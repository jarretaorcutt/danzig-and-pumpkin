// The army: tanks that roll and lob shells, helicopters that circle and fire missiles.
import * as THREE from 'three';
import { makeTank, makeHelicopter } from './models.js';
import { clamp, dist2d, dampAngle, turnToward, wrapAngle, yawOf } from '../core/math.js';

const P = new THREE.Vector3();
const D = new THREE.Vector3();

const STATS = {
  tank: { hp: 90, radius: 6.4, height: 6, score: 500 },
  heli: { hp: 60, radius: 6.5, height: 8, score: 900 },
};

// Vehicle meshes are pooled for the life of the app so matches never accumulate geometry.
const modelPool = { tank: [], heli: [] };

export function createMilitary(m) {
  const units = [];
  const wrecks = [];
  let heliLoop = null;

  function recycle(kind, model) {
    model.group.removeFromParent();
    modelPool[kind].push(model);
  }

  function edgePoint(out) {
    for (let tries = 0; tries < 12; tries++) {
      const a = m.rng() * Math.PI * 2;
      const r = 205 + m.rng() * 20;
      out.set(clamp(Math.cos(a) * r, -226, 226), 0, clamp(Math.sin(a) * r, -226, 226));
      out.y = m.city.groundHeight(out.x, out.z);
      P.copy(out);
      if (!m.city.collideCircle(P, 6, 5)) return out;
    }
    return out;
  }

  function spawn(kind, at) {
    const model = modelPool[kind].pop() || (kind === 'tank' ? makeTank(m.quality) : makeHelicopter(m.quality));
    const s = STATS[kind];
    const u = {
      kind, alive: true, model, hp: s.hp, radius: s.radius, height: s.height, score: s.score,
      pos: new THREE.Vector3(), yaw: 0, turretYaw: 0, cooldown: 2.5 + m.rng() * 2.5,
      orbit: m.rng() * Math.PI * 2, orbitDir: m.rng() < 0.5 ? -1 : 1, detour: 0, detourYaw: 0,
      flash: 0, falling: false, fallV: 0, bob: m.rng() * 6,
    };
    if (at) u.pos.copy(at);
    else edgePoint(u.pos);
    u.pos.y = kind === 'tank' ? m.city.groundHeight(u.pos.x, u.pos.z) + model.halfHeight : 62;
    u.yaw = yawOf(-u.pos.x, -u.pos.z);
    u.turretYaw = u.yaw;
    model.group.position.copy(u.pos);
    model.group.rotation.set(0, u.yaw, 0);
    model.group.scale.setScalar(kind === 'tank' ? 1.12 : 1);
    m.scene.add(model.group);
    units.push(u);
    return u;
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

  function shellHit(u) {
    const soft = { dmg: u.kind === 'tank' ? 30 : 24, kb: 34, lift: 10, stun: 0.22, hitstop: 0.04, shake: 1.6, soft: true, sfx: 'heavy' };
    soft.scale = m.militaryDamage;
    return soft;
  }

  function fireShell(u, target) {
    const lead = 0.55;
    const flight = 1.15;
    D.set(target.pos.x + target.vel.x * lead, 0, target.pos.z + target.vel.z * lead);
    D.y = target.pos.y + 6;
    P.set(u.pos.x + Math.sin(u.turretYaw) * 11, u.pos.y + 2.6, u.pos.z + Math.cos(u.turretYaw) * 11);
    const gravity = 46;
    const vel = new THREE.Vector3((D.x - P.x) / flight, (D.y - P.y) / flight + 0.5 * gravity * flight, (D.z - P.z) / flight);
    m.projectiles.spawn({
      type: 'shell', team: 9, pos: P, vel, gravity, radius: 1.6, ttl: 3, splash: 9, cityR: 9, cityPower: 45, hit: shellHit(u),
    });
    m.marks.ring(0xff3020, flight).ring(D, 10, m.floorAt(D), 1);
    m.fx.explosion(P, 0.45);
    m.audio.sfx('tank_fire', { pan: m.pan(u.pos), volume: 0.8 });
  }

  function fireMissile(u, target) {
    P.set(u.pos.x + Math.sin(u.yaw) * 4, u.pos.y - 2, u.pos.z + Math.cos(u.yaw) * 4);
    D.set(target.pos.x - P.x, target.pos.y + target.height * 0.5 - P.y, target.pos.z - P.z).normalize().multiplyScalar(78);
    m.projectiles.spawn({
      type: 'missile', team: 9, pos: P, vel: D, radius: 1.8, ttl: 3.2, homing: 0.7, target,
      splash: 8, cityR: 8, cityPower: 40, hit: shellHit(u),
    });
    m.audio.sfx('missile', { pan: m.pan(u.pos), volume: 0.8 });
  }

  function updateTank(u, dt) {
    const t = quarry(u);
    const half = u.model.halfHeight;
    let drive = 0, want = u.yaw;
    if (t) {
      const d = dist2d(u.pos, t.pos);
      const toward = yawOf(t.pos.x - u.pos.x, t.pos.z - u.pos.z);
      if (d > 105) { want = toward; drive = 1; }
      else if (d < 52) { want = toward + Math.PI; drive = 0.9; }
      else { want = toward + (Math.PI / 2) * u.orbitDir; drive = 0.45; }
      u.turretYaw = turnToward(u.turretYaw, toward, 1.7 * dt);
      u.cooldown -= dt * m.militaryRate;
      if (u.cooldown <= 0 && d < 170 && d > 20 && Math.abs(wrapAngle(toward - u.turretYaw)) < 0.12) {
        u.cooldown = 3.6 + m.rng() * 3;
        fireShell(u, t);
      }
    }
    if (u.detour > 0) { u.detour -= dt; want = u.detourYaw; drive = 1; }
    u.yaw = turnToward(u.yaw, want, 1.9 * dt);
    const speed = 19 * drive;
    P.set(u.pos.x + Math.sin(u.yaw) * speed * dt, u.pos.y - half, u.pos.z + Math.cos(u.yaw) * speed * dt);
    const blocked = m.city.collideCircle(P, u.radius * 0.8, 5) || Math.abs(P.x) > 228 || Math.abs(P.z) > 228;
    if (blocked) {
      if (u.detour <= 0) {
        u.detour = 1.1;
        u.detourYaw = u.yaw + (Math.PI * 0.55 + m.rng() * 0.5) * u.orbitDir;
        if (m.rng() < 0.3) u.orbitDir *= -1;
      }
    } else {
      u.pos.x = P.x;
      u.pos.z = P.z;
    }
    u.pos.y = m.city.supportHeight(u.pos.x, u.pos.z, 3, u.pos.y - half + 1) + half;
    u.model.group.position.copy(u.pos);
    u.model.group.rotation.set(0, u.yaw, 0);
    u.model.turret.rotation.y = u.turretYaw - u.yaw;

    // Monsters that walk over a tank shove it around and crunch it.
    for (const f of m.fighters) {
      if (!f.alive || !f.grounded) continue;
      const dx = u.pos.x - f.pos.x, dz = u.pos.z - f.pos.z;
      const d = Math.hypot(dx, dz);
      const min = f.radius * 0.75 + u.radius * 0.7;
      if (d >= min || Math.abs(u.pos.y - f.pos.y) > 12) continue;
      u.pos.x += (dx / (d || 1)) * (min - d) * 0.6;
      u.pos.z += (dz / (d || 1)) * (min - d) * 0.6;
      if (Math.hypot(f.vel.x, f.vel.z) > 40) damage(u, 120 * dt, f);
    }
  }

  function updateHeli(u, dt) {
    const t = quarry(u);
    u.bob += dt;
    let tx = 0, tz = 0, alt = 48;
    if (t) {
      u.orbit += dt * 0.34 * u.orbitDir;
      const r = 66;
      tx = t.pos.x + Math.cos(u.orbit) * r;
      tz = t.pos.z + Math.sin(u.orbit) * r;
      alt = Math.min(72, t.pos.y + t.height + 12);
      const face = yawOf(t.pos.x - u.pos.x, t.pos.z - u.pos.z);
      u.yaw = dampAngle(u.yaw, face, 3, dt);
      u.cooldown -= dt * m.militaryRate;
      if (u.cooldown <= 0 && dist2d(u.pos, t.pos) < 130) {
        u.cooldown = 4.4 + m.rng() * 3;
        fireMissile(u, t);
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
    u.model.group.position.copy(u.pos);
    u.model.group.rotation.set(clamp(sp / 34, 0, 1) * 0.16, u.yaw, Math.sin(u.bob * 1.3) * 0.05, 'YXZ');
  }

  function damage(u, amount, by) {
    if (!u.alive) return;
    u.hp -= amount;
    u.flash = 0.12;
    if (u.hp > 0) {
      m.fx.sparks(u.pos, null, 0xffc060, 8);
      return;
    }
    u.alive = false;
    const i = units.indexOf(u);
    if (i >= 0) units.splice(i, 1);
    credit(u.kind, by, u.pos);
    m.fx.explosion(u.pos, u.kind === 'tank' ? 1.8 : 1.5);
    m.fx.debris(u.pos, { count: 16, color: u.kind === 'tank' ? 0x5b6a38 : 0x586572, size: 1 });
    m.audio.sfx('explosion', { pan: m.pan(u.pos) });
    m.shake(2.4, 0.3);
    if (u.kind === 'tank') {
      m.fx.fire(u.pos, 1.1, 2.4);
      m.fx.smoke(u.pos, 1.6, 3);
      recycle('tank', u.model);
    } else {
      // Spin down in flames.
      u.falling = true;
      u.fallV = 8;
      u.smoke = 0;
      wrecks.push(u);
    }
  }

  function credit(kind, by, at) {
    if (!by) return;
    if (kind === 'tank') m.counts.tanks++;
    else m.counts.helis++;
    m.addScore(STATS[kind].score, at, true);
    by.addRage?.(0.06);
    if (by.energy !== undefined) by.energy = Math.min(1, by.energy + 0.06);
  }

  return {
    units,
    spawn,
    damage,
    count: (kind) => units.reduce((n, u) => n + (u.kind === kind ? 1 : 0), 0),
    /** A monster picks a tank up: it leaves the army and becomes a throwable item. */
    take(u) {
      u.alive = false;
      const i = units.indexOf(u);
      if (i >= 0) units.splice(i, 1);
      u.model.turret.rotation.y = 0;
      return { kind: 'tank', object: u.model.group, model: u.model, damage: 118, mass: 2 };
    },
    wrecked(item, by) {
      if (!item?.model) return;
      credit('tank', by, item.object.position);
      recycle('tank', item.model);
      item.model = null;
    },
    update(dt) {
      let flying = 0;
      for (let i = units.length - 1; i >= 0; i--) {
        const u = units[i];
        if (!u) continue;
        if (u.kind === 'tank') updateTank(u, dt);
        else {
          updateHeli(u, dt);
          flying++;
          u.model.rotor.rotation.y += dt * 26;
          u.model.tail.rotation.x += dt * 34;
          u.model.beacon.visible = Math.sin(u.bob * 9) > 0.3;
        }
        if (!u.alive) continue;
        u.flash = Math.max(0, u.flash - dt);
        const s = (u.kind === 'tank' ? 1.12 : 1) * (1 + u.flash * 1.2);
        u.model.group.scale.setScalar(s);
      }
      for (let i = wrecks.length - 1; i >= 0; i--) {
        const u = wrecks[i];
        u.fallV += 60 * dt;
        u.pos.y -= u.fallV * dt;
        u.yaw += 7 * dt;
        u.model.group.position.copy(u.pos);
        u.model.group.rotation.set(0.4, u.yaw, 0.3);
        u.model.rotor.rotation.y += dt * 12;
        u.smoke -= dt;
        if (u.smoke <= 0) { u.smoke = 0.08; m.fx.smoke(u.pos, 0.8, 0.5); }
        const floor = m.city.supportHeight(u.pos.x, u.pos.z, 3, u.pos.y + 4);
        if (u.pos.y <= floor + 2) {
          u.pos.y = floor + 2;
          m.fx.explosion(u.pos, 1.7);
          m.fx.fire(u.pos, 1.1, 2.5);
          m.damageCity(null, u.pos, 12, 90, null);
          m.audio.sfx('explosion', { pan: m.pan(u.pos) });
          m.shake(2.2, 0.3);
          recycle('heli', u.model);
          wrecks.splice(i, 1);
        }
      }
      if (flying && !heliLoop) heliLoop = m.audio.loop('heli_loop', { volume: 0.35 });
      else if (!flying && heliLoop) { heliLoop.stop(); heliLoop = null; }
    },
    silence() { heliLoop?.stop(); heliLoop = null; },
    clear() {
      for (const u of units) recycle(u.kind, u.model);
      for (const u of wrecks) recycle('heli', u.model);
      units.length = 0;
      wrecks.length = 0;
      heliLoop?.stop();
      heliLoop = null;
    },
  };
}
