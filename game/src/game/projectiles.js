// Projectiles (bubbles, boulders, shells, missiles) and thrown things (tanks, cars, dropped props).
import * as THREE from 'three';
import { ARENA_HALF, GRAVITY } from '../core/constants.js';
import { clamp } from '../core/math.js';
import { applyHit, strikeRadius, targetable } from './combat.js';

const P = new THREE.Vector3();
const D = new THREE.Vector3();
const AIM = new THREE.Vector3();

export function createProjectiles(m) {
  const live = [];
  const pool = new Map(); // fx projectile meshes by type, reused forever

  function meshFor(type) {
    const free = pool.get(type);
    if (free && free.length) return free.pop();
    const mesh = m.fx.projectileMesh(type) || new THREE.Object3D();
    mesh.userData.projectileType = type;
    return mesh;
  }

  function release(p) {
    p.mesh.removeFromParent();
    if (p.pooled) {
      let list = pool.get(p.type);
      if (!list) pool.set(p.type, (list = []));
      list.push(p.mesh);
    }
  }

  function spawn(o) {
    const mesh = o.mesh || meshFor(o.type);
    const p = {
      type: o.type, mesh, pooled: !o.mesh, owner: o.owner || null, team: o.owner ? o.owner.team : (o.team ?? 9),
      pos: new THREE.Vector3().copy(o.pos), vel: new THREE.Vector3().copy(o.vel),
      gravity: o.gravity || 0, radius: o.radius || 2, ttl: o.ttl ?? 3, age: 0,
      homing: o.homing || 0, target: o.target || null, hit: o.hit, splash: o.splash || 0,
      cityR: o.cityR ?? 5, cityPower: o.cityPower ?? 15, spin: o.spin || 0,
      item: o.item || null, onImpact: o.onImpact || null, smoke: 0, ghost: !!o.ghost,
      boomerang: o.boomerang || 0, back: o.back || null, returning: false, hitSet: o.boomerang ? new Set() : null,
    };
    mesh.position.copy(p.pos);
    mesh.visible = true;
    m.scene.add(mesh);
    live.push(p);
    return p;
  }

  /** A monster lets go of what it was carrying, aimed at `target` if there is one. */
  function throwItem(item, thrower, target) {
    const from = item.object.position;
    const vel = new THREE.Vector3();
    const gravity = GRAVITY * 0.55;
    if (target && target.pos) {
      const tx = target.pos.x, tz = target.pos.z;
      const ty = target.def ? target.pos.y + target.height * 0.5 : target.pos.y;
      const d = Math.hypot(tx - from.x, tz - from.z);
      const flight = clamp(d / 165, 0.16, 1.2);
      vel.set((tx - from.x) / flight, (ty - from.y) / flight + 0.5 * gravity * flight, (tz - from.z) / flight);
    } else {
      vel.set(Math.sin(thrower.yaw) * 135, 16, Math.cos(thrower.yaw) * 135);
    }
    const tank = item.kind === 'tank';
    const damage = tank ? item.damage : clamp(item.damage || 90, 60, 130);
    spawn({
      type: item.kind, mesh: item.object, owner: thrower, pos: from, vel, gravity, radius: Math.max(3, item.half || 3),
      ttl: 4, spin: item.big ? 4 : 7, item, splash: item.big ? 17 : 10, cityR: 12, cityPower: 92,
      hit: { dmg: damage, kb: 105, lift: 44, stun: 0.6, hitstop: 0.12, shake: 2.8, knockdown: true, heavyFx: true, sfx: 'heavy' },
    });
  }

  /** Carried object falls out of a monster's hands. */
  function drop(item, owner) {
    const vel = new THREE.Vector3(Math.sin(owner.yaw) * 14, 10, Math.cos(owner.yaw) * 14);
    spawn({
      type: item.kind, mesh: item.object, owner, pos: item.object.position, vel, gravity: GRAVITY * 0.8,
      radius: item.half || 3, ttl: 3, spin: 3, item, cityR: 6, cityPower: 20, hit: null,
    });
  }

  function impact(p, at) {
    const owner = p.owner;
    if (p.splash && p.hit) strikeRadius(m, owner, at, p.splash, p.hit, p.hitSet, p.team);
    if (p.cityPower) m.damageCity(owner, at, p.cityR, p.cityPower * (owner ? owner.powerMul() : 1), D.copy(p.vel).normalize());
    switch (p.type) {
      case 'laserbubble':
        m.fx.splash(at, 0.45);
        m.fx.sparks(at, D, 0x4dfff0, 7);
        break;
      case 'hairball':
        m.fx.debris(at, { count: 12, color: 0x2a1c14, size: 0.8 });
        m.fx.dust(at, 1.2);
        break;
      case 'boulder':
        m.fx.debris(at, { count: 14, color: 0xd8f0ff, size: 1.3 });
        m.fx.dust(at, 1.8);
        m.audio.sfx('crumble', { pan: m.pan(at) });
        break;
      case 'shell':
      case 'missile':
        m.fx.explosion(at, p.type === 'shell' ? 0.95 : 0.8);
        m.audio.sfx('explosion', { pan: m.pan(at), volume: 0.6, pitch: 1.25 });
        break;
      case 'tank':
        m.fx.explosion(at, p.item?.big ? 3 : 2);
        m.fx.fire(at, 1.4, 2.5);
        m.fx.debris(at, { count: 18, color: p.item?.color ?? 0x55603a, size: 1.1 });
        m.audio.sfx('explosion', { pan: m.pan(at) });
        m.shake(3, 0.35);
        m.military.wrecked(p.item, owner);
        break;
      case 'bolt':
        m.fx.sparks(at, null, 0x50c0ff, 12);
        break;
      case 'foam':
        m.fx.splash(at, 0.6);
        m.audio.sfx('splash', { pan: m.pan(at), volume: 0.5 });
        break;
      case 'snowball':
        m.fx.debris(at, { count: 12, color: 0xe8f4ff, size: p.radius * 0.45 });
        m.fx.dust(at, p.radius * 0.8);
        m.audio.sfx('crumble', { pan: m.pan(at), volume: 0.6, pitch: 1.4 });
        break;
      case 'cork':
      case 'walnut':
        m.fx.debris(at, { count: 10, color: p.type === 'cork' ? 0xc8985a : 0x7a4a26, size: 0.7 });
        m.fx.dust(at, 1.2);
        m.audio.sfx('crumble', { pan: m.pan(at), volume: 0.6, pitch: 1.6 });
        break;
      case 'prop':
        m.damager = owner; // whose slot machine it was
        m.city.releaseProp(p.item.prop, P.copy(at));
        m.damager = null;
        m.fx.dust(at, 1.6);
        m.audio.sfx('crumble', { pan: m.pan(at) });
        m.shake(1.8, 0.24);
        if (owner) m.addScore(120, at);
        break;
      default:
        break;
    }
    p.onImpact?.(at);
  }

  /** A boomerang passes through what it hits, turns round, and ends in its owner's paws. */
  function boomerang(p) {
    const f = p.owner;
    const turn = () => {
      if (p.returning) return;
      p.returning = true;
      p.hit = p.back || p.hit;
      p.hitSet.clear();
      p.target = f;
      p.homing = 7;
      p.vel.multiplyScalar(-0.35);
      m.audio.sfx('whoosh', { pan: m.pan(p.pos), pitch: 0.8 });
    };
    if (!p.returning && p.age > p.boomerang) turn();
    for (const e of m.fighters) {
      if (e === f || e.team === p.team || p.hitSet.has(e) || !targetable(e)) continue;
      if (Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) > e.radius * 0.95 + p.radius) continue;
      if (p.pos.y < e.pos.y - p.radius || p.pos.y > e.pos.y + e.height + p.radius) continue;
      p.hitSet.add(e);
      applyHit(m, f, e, p.hit, p.vel.x, p.vel.z);
    }
    for (const u of m.military.units) {
      if (!u.alive || p.hitSet.has(u) || p.pos.distanceTo(u.pos) > u.radius + p.radius) continue;
      p.hitSet.add(u);
      m.military.damage(u, p.hit.dmg * 1.5, f);
    }
    const floor = m.city.groundHeight(p.pos.x, p.pos.z) + p.radius;
    if (p.pos.y < floor) p.pos.y = floor;
    if (!p.returning) {
      P.copy(p.pos);
      const out = Math.abs(p.pos.x) > ARENA_HALF || Math.abs(p.pos.z) > ARENA_HALF;
      if (out || m.city.collideCircle(P, p.radius * 0.5, 1)) {
        if (!out) m.damageCity(f, p.pos, p.cityR, p.cityPower * f.powerMul(), D.copy(p.vel).normalize());
        turn();
      }
    } else {
      p.vel.setLength(Math.min(190, 70 + (p.age - p.boomerang) * 260));
      if (Math.hypot(f.pos.x - p.pos.x, f.pos.z - p.pos.z) < f.radius + 5) {
        if (f.alive) {
          P.set(f.pos.x, f.pos.y + f.height + 6, f.pos.z);
          m.fx.text(P, 'GOOD CATCH!', { color: 0xff6a60, size: 1 });
          f.energy = Math.min(1, f.energy + 0.06);
          m.audio.sfx('squeak', { pan: m.pan(f.pos), pitch: 1.2 });
        }
        return true;
      }
    }
    return p.age > p.ttl || !f.alive;
  }

  return {
    live,
    spawn,
    throwItem,
    drop,
    update(dt) {
      for (let i = live.length - 1; i >= 0; i--) {
        const p = live[i];
        p.age += dt;
        if (p.homing) {
          if (!p.target || !p.target.alive) p.target = p.owner ? p.owner.nearestEnemy(160, Math.PI * 2, p.owner.yaw) : null;
          const t = p.target;
          if (t) {
            const speed = p.vel.length();
            AIM.set(t.pos.x - p.pos.x, t.pos.y + t.height * 0.55 - p.pos.y, t.pos.z - p.pos.z).normalize().multiplyScalar(speed);
            p.vel.lerp(AIM, Math.min(1, p.homing * dt));
          }
        }
        p.vel.y -= p.gravity * dt;
        p.pos.addScaledVector(p.vel, dt);
        p.mesh.position.copy(p.pos);
        if (p.spin) {
          p.mesh.rotation.x += p.spin * dt;
          p.mesh.rotation.z += p.spin * 0.6 * dt;
        } else {
          D.copy(p.pos).add(p.vel);
          p.mesh.lookAt(D);
        }
        if (p.type === 'missile') {
          p.smoke -= dt;
          if (p.smoke <= 0) { p.smoke = 0.07; m.fx.smoke(p.pos, 0.35, 0.3); }
        }

        if (p.boomerang || p.ghost) {
          if (p.ghost ? p.age > p.ttl : boomerang(p)) {
            release(p);
            live.splice(i, 1);
          }
          continue;
        }

        let struck = false;
        if (p.hit) {
          for (const f of m.fighters) {
            if (f === p.owner || f.team === p.team || !targetable(f)) continue;
            if (Math.hypot(f.pos.x - p.pos.x, f.pos.z - p.pos.z) > f.radius * 0.95 + p.radius) continue;
            if (p.pos.y < f.pos.y - p.radius || p.pos.y > f.pos.y + f.height + p.radius) continue;
            if (!p.splash) applyHit(m, p.owner, f, p.hit, p.vel.x, p.vel.z);
            struck = true;
            break;
          }
          if (!struck && p.owner) {
            for (const u of m.military.units) {
              if (!u.alive || p.pos.distanceTo(u.pos) > u.radius + p.radius) continue;
              m.military.damage(u, p.hit.dmg * 1.5, p.owner);
              struck = true;
              break;
            }
          }
        }
        const floor = m.city.groundHeight(p.pos.x, p.pos.z);
        if (p.pos.y <= floor + p.radius * 0.5 && p.vel.y <= 0) {
          p.pos.y = floor + p.radius * 0.5;
          struck = true;
        }
        if (!struck && p.age > 0.04) {
          P.copy(p.pos);
          if (m.city.collideCircle(P, p.radius * 0.5, 1)) struck = true;
        }
        const out = Math.abs(p.pos.x) > ARENA_HALF + 30 || Math.abs(p.pos.z) > ARENA_HALF + 30;
        if (struck || out || p.age > p.ttl) {
          if (!out) impact(p, p.pos);
          else if (p.type === 'prop') m.city.releaseProp(p.item.prop, P.copy(p.pos));
          release(p);
          live.splice(i, 1);
        }
      }
    },
    clear() {
      for (const p of live) release(p);
      live.length = 0;
    },
  };
}
