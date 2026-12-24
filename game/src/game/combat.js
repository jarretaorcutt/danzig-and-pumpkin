// Hit resolution: who can be hit, how damage and reactions are applied, and the feedback for it.
import * as THREE from 'three';
import { wrapAngle } from '../core/math.js';

const POINT = new THREE.Vector3();
const DIR = new THREE.Vector3();

export const isEnemy = (a, b) => !!a && a !== b && a.team !== b.team;

export function targetable(t) {
  if (t.removed || t.state === 'ko' || t.invuln > 0) return false;
  if (t.state === 'down' || t.state === 'getup' || t.state === 'vault') return false;
  if (t.state === 'launched' && t.juggle >= 3) return false;
  return true;
}

/** Is a cylinder (x, y, z, radius, height) inside the attacker's swing? */
export function inArc(att, x, y, z, radius, height, reach, arc) {
  const dx = x - att.pos.x, dz = z - att.pos.z;
  const d = Math.hypot(dx, dz);
  if (d > att.radius + radius * 0.9 + reach) return false;
  if (d > att.radius * 0.9 && Math.abs(wrapAngle(Math.atan2(dx, dz) - att.yaw)) > arc / 2) return false;
  return y - att.pos.y < att.height * 0.95 && att.pos.y - y < height * 0.9;
}

/**
 * Apply one hit. `attacker` may be null (military, falling debris).
 * Returns 'hit', 'blocked' or 'immune'.
 */
export function applyHit(m, attacker, target, hit, dirX, dirZ) {
  if (!targetable(target)) return 'immune';
  let len = Math.hypot(dirX, dirZ);
  if (len < 1e-3) { dirX = Math.sin(target.yaw + Math.PI); dirZ = Math.cos(target.yaw + Math.PI); len = 1; }
  DIR.set(dirX / len, 0, dirZ / len);
  POINT.set(
    target.pos.x - DIR.x * target.radius * 0.7,
    target.pos.y + target.height * (hit.height ?? 0.56),
    target.pos.z - DIR.z * target.radius * 0.7,
  );

  let damage = hit.dmg * (attacker ? attacker.powerMul() : 1) * (hit.scale ?? 1);
  const facing = -(Math.sin(target.yaw) * DIR.x + Math.cos(target.yaw) * DIR.z);

  if (target.blocking && !hit.unblockable && facing > -0.25) {
    damage *= hit.guardBreak ? 0.3 : 0.14;
    target.takeDamage(damage, attacker, true);
    const push = (hit.guardBreak ? 0.6 : 0.3) * hit.kb / target.weight;
    target.vel.x += DIR.x * push;
    target.vel.z += DIR.z * push;
    target.blockStun = 0.2;
    m.fx.sparks(POINT, DIR, 0x9fd8ff, 14);
    if (!hit.quiet) {
      m.audio.sfx('block', { pan: m.pan(POINT) });
      m.stop(Math.min(0.06, hit.hitstop * 0.5));
      m.shake(hit.shake * 0.35, 0.16);
    }
    if (target.hp <= 0) target.react(hit, DIR, attacker);
    return 'blocked';
  }

  damage = target.takeDamage(damage, attacker, false);
  target.react(hit, DIR, attacker);

  const heavy = !!hit.heavyFx;
  if (!hit.quiet) {
    m.fx.impact(POINT, { heavy, color: attacker ? attacker.impactColor : 0xffc080 });
    m.fx.sparks(POINT, DIR, attacker ? attacker.impactColor : 0xffc080, heavy ? 26 : 12);
    m.audio.sfx(hit.sfx || 'punch', { pan: m.pan(POINT), pitch: 0.92 + Math.random() * 0.16 });
    m.stop(hit.hitstop);
    m.shake(hit.shake, heavy ? 0.3 : 0.18);
    target.jitter = Math.max(target.jitter, hit.hitstop + 0.05);
  }
  m.damageNumber(target, attacker, damage, heavy);
  if (attacker) attacker.registerHit(damage);
  if (target.human) {
    m.ui.damageFlash(target.slot);
    m.rumble(target, heavy ? 0.9 : 0.45, heavy ? 180 : 90);
  }
  if (attacker?.human && !hit.quiet) m.rumble(attacker, heavy ? 0.5 : 0.2, heavy ? 110 : 60);
  return 'hit';
}

/** Hit every enemy fighter and military unit inside the swing. Returns the number of things struck. */
export function strikeArc(m, att, hit, reach, arc, hitSet) {
  let count = 0;
  for (const t of m.fighters) {
    if (!isEnemy(att, t) || hitSet.has(t)) continue;
    if (!inArc(att, t.pos.x, t.pos.y, t.pos.z, t.radius, t.height, reach, arc)) continue;
    const result = applyHit(m, att, t, hit, t.pos.x - att.pos.x, t.pos.z - att.pos.z);
    if (result === 'immune') continue;
    hitSet.add(t);
    count++;
    if (result === 'hit') att.connected = true;
  }
  for (const u of m.military.units) {
    if (!u.alive || hitSet.has(u)) continue;
    if (!inArc(att, u.pos.x, u.pos.y - u.height / 2, u.pos.z, u.radius, u.height, reach + 3, arc + 0.3)) continue;
    hitSet.add(u);
    count++;
    att.connected = true;
    m.military.damage(u, hit.dmg * att.powerMul(), att);
    m.stop(hit.hitstop * 0.7);
    m.shake(hit.shake * 0.7, 0.2);
  }
  return count;
}

/** Radial strike around a point (shockwaves, explosions). */
export function strikeRadius(m, att, center, radius, hit, hitSet, team = att?.team) {
  let count = 0;
  for (const t of m.fighters) {
    if (t === att || t.team === team || hitSet?.has(t)) continue;
    const dx = t.pos.x - center.x, dz = t.pos.z - center.z;
    const d = Math.hypot(dx, dz);
    if (d > radius + t.radius) continue;
    if (center.y > t.pos.y + t.height + radius * 0.5 || center.y < t.pos.y - radius * 0.7) continue;
    if (applyHit(m, att, t, hit, dx, dz) === 'immune') continue;
    hitSet?.add(t);
    count++;
  }
  if (att) {
    for (const u of m.military.units) {
      if (!u.alive || hitSet?.has(u)) continue;
      if (Math.hypot(u.pos.x - center.x, u.pos.z - center.z) > radius + u.radius) continue;
      if (Math.abs(u.pos.y - center.y) > radius + 12) continue;
      hitSet?.add(u);
      count++;
      m.military.damage(u, hit.dmg * att.powerMul(), att);
    }
  }
  return count;
}
