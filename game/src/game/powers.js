// Specials and ultimates. Each factory returns { update(dt) -> finished, end() } and may set
// `charging` (ignores buildings, smashes through) while active.
import * as THREE from 'three';
import { CHARGE_T, FIRE_END_T } from '../core/constants.js';
import { turnToward, wrapAngle, yawOf, clamp } from '../core/math.js';
import { applyHit, strikeRadius, isEnemy, targetable } from './combat.js';

const FROM = new THREE.Vector3();
const TO = new THREE.Vector3();
const DIR = new THREE.Vector3();
const P = new THREE.Vector3();

export function createSpecial(f) {
  const sp = f.def.special;
  shout(f, sp.name, sp.color);
  switch (sp.type) {
    case 'sonic': return sonic(f, sp);
    case 'vacuum': return vacuum(f, sp);
    case 'projectile': return sp.projectile === 'bubble' ? bubbles(f, sp) : boulders(f, sp);
    default: return beam(f, {
      anim: 'special', dur: 1.55, color: sp.color, radius: 2.1, socket: sp.from, dmg: 17, tick: 0.1,
      turn: 1.5, range: 170, cityR: 6, cityPower: 17,
    });
  }
}

export function createUltimate(f) {
  const ult = f.def.ultimate;
  shout(f, ult.name, ult.color);
  f.m.audio.sfx(`roar_${f.id}`, { pan: f.m.pan(f.pos) });
  f.m.ui.announce(ult.name.toUpperCase(), { sub: f.def.name, duration: 1.3, style: 'ultimate' });
  switch (ult.type) {
    case 'charge': return charge(f, ult);
    case 'megabeam': return beam(f, {
      anim: 'ultimate', dur: 3.3, color: ult.color, radius: 5.2, socket: 'mouth', dmg: 16, tick: 0.1,
      turn: 0.85, range: 230, cityR: 15, cityPower: 65, finisher: true, mega: true,
    });
    default: return nova(f, ult);
  }
}

function shout(f, name, color) {
  P.set(f.pos.x, f.pos.y + f.height + 2, f.pos.z);
  f.m.fx.text(P, name.toUpperCase(), { color, size: 0.95 });
}

/** Turn toward the best target at a limited rate. Returns the target (fighter or unit) or null. */
function track(f, dt, rate, range = 220) {
  const t = f.nearestEnemy(range, Math.PI * 1.7, f.yaw, true);
  let want = null;
  if (t) want = yawOf(t.pos.x - f.pos.x, t.pos.z - f.pos.z);
  if (f.human && Math.hypot(f.cmd.mx, f.cmd.mz) > 0.4) {
    const input = yawOf(f.cmd.mx, f.cmd.mz);
    // Player steering wins, but aim assist still helps when they point roughly at the target.
    want = want !== null && Math.abs(wrapAngle(want - input)) < 0.6 ? want : input;
  }
  if (want !== null) f.yaw = turnToward(f.yaw, want, rate * dt);
  return t;
}

const aimY = (t) => (t.def ? t.pos.y + t.height * 0.55 : t.pos.y);

// ---- beam ------------------------------------------------------------------------------------------
function beam(f, o) {
  const m = f.m;
  let t = 0, tickT = 0, handle = null, loop = null, pitch = 0, mark = null, sparkT = 0;
  const hit = { dmg: o.dmg, kb: o.mega ? 34 : 16, lift: 8, stun: 0.22, hitstop: 0, shake: 0.6, quiet: true };
  const final = { dmg: o.dmg * 2.5, kb: 140, lift: 55, stun: 0.6, hitstop: 0.12, shake: 3, knockdown: true, heavyFx: true, sfx: 'explosion' };
  let finished = false;
  f.play(o.anim, o.dur, 0.08);
  m.audio.sfx('charge', { pan: m.pan(f.pos) });
  mark = m.marks.line(o.color, o.dur * CHARGE_T + 0.1);

  const stopBeam = () => {
    handle?.stop();
    loop?.stop();
    handle = loop = null;
  };

  return {
    charging: false,
    update(dt) {
      t += dt;
      const u = t / o.dur;
      f.brake(dt, 300);
      const target = track(f, dt, u < CHARGE_T ? 6 : o.turn, o.range);
      f.socket(o.socket, FROM);
      let wantPitch = -0.04;
      if (target) {
        const d = Math.hypot(target.pos.x - FROM.x, target.pos.z - FROM.z);
        wantPitch = clamp(Math.atan2(aimY(target) - FROM.y, Math.max(8, d)), -0.75, 0.6);
      }
      pitch += (wantPitch - pitch) * Math.min(1, dt * (u < CHARGE_T ? 9 : 2.5));

      if (u < CHARGE_T) {
        mark?.line(f.pos, f.yaw, o.range * 0.75, o.radius * 2.6, m.floorAt(f.pos));
      } else if (u < FIRE_END_T) {
        if (!handle) {
          handle = m.fx.beam({ color: o.color, radius: o.radius });
          loop = m.audio.loop('beam_loop', { volume: 0.9 });
          m.audio.sfx('beam_start', { pan: m.pan(f.pos) });
          m.shake(o.mega ? 3 : 1.6, 0.3);
          mark?.release();
          mark = null;
        }
        const cp = Math.cos(pitch);
        DIR.set(Math.sin(f.yaw) * cp, Math.sin(pitch), Math.cos(f.yaw) * cp);
        const length = trace(m, f, FROM, DIR, o.range, o.radius);
        TO.copy(FROM).addScaledVector(DIR, length);
        const ground = m.city.groundHeight(TO.x, TO.z);
        if (TO.y < ground) TO.y = ground;
        handle.set(FROM, TO);
        tickT -= dt;
        sparkT -= dt;
        if (tickT <= 0) {
          tickT = o.tick;
          const flat = Math.hypot(DIR.x, DIR.z) || 1;
          for (const e of m.fighters) {
            if (!isEnemy(f, e) || !targetable(e)) continue;
            if (!onRay(e.pos, e.height, e.radius + o.radius, length + e.radius + 2)) continue;
            applyHit(m, f, e, hit, DIR.x / flat, DIR.z / flat);
            if (sparkT <= 0) {
              P.set(e.pos.x, FROM.y + (DIR.y / flat) * Math.hypot(e.pos.x - FROM.x, e.pos.z - FROM.z), e.pos.z);
              P.y = clamp(P.y, e.pos.y + 4, e.pos.y + e.height);
              m.fx.impact(P, { heavy: o.mega, color: o.color });
              m.audio.sfx('punch', { pan: m.pan(P), pitch: 0.7, volume: 0.6 });
            }
          }
          for (const unit of m.military.units) {
            if (!unit.alive) continue;
            P.set(unit.pos.x, unit.pos.y - unit.height / 2, unit.pos.z);
            if (onRay(P, unit.height, unit.radius + o.radius + 1, length + unit.radius + 2)) m.military.damage(unit, o.dmg * 2, f);
          }
          m.damageCity(f, TO, o.cityR, o.cityPower, DIR);
          m.fx.sparks(TO, DIR, o.color, o.mega ? 26 : 14);
          if (sparkT <= 0) sparkT = 0.2;
          m.shake(o.mega ? 1.6 : 0.5, 0.14);
        }
      } else if (handle) {
        if (o.finisher && !finished) {
          finished = true;
          strikeRadius(m, f, TO, 22, final, null);
          m.damageCity(f, TO, 24, 140, null);
          m.fx.explosion(TO, 2.6);
          m.audio.sfx('explosion', { pan: m.pan(TO) });
          m.shake(4, 0.45);
        }
        stopBeam();
      }
      return t >= o.dur;
    },
    end() {
      stopBeam();
      mark?.release();
      mark = null;
    },
  };

  function onRay(base, height, reach, max) {
    const flat = Math.hypot(DIR.x, DIR.z) || 1;
    const nx = DIR.x / flat, nz = DIR.z / flat;
    const dx = base.x - FROM.x, dz = base.z - FROM.z;
    const s = dx * nx + dz * nz;
    if (s < -4 || s > max * flat + 4) return false;
    if (Math.abs(dx * nz - dz * nx) > reach) return false;
    const y = FROM.y + (DIR.y / flat) * Math.max(0, s);
    return y > base.y - 7 && y < base.y + height + 7;
  }
}

/** Distance a beam travels before something solid stops it. */
function trace(m, f, from, dir, range, radius) {
  let length = range;
  const flat = Math.hypot(dir.x, dir.z) || 1;
  const nx = dir.x / flat, nz = dir.z / flat;
  for (const e of m.fighters) {
    if (!isEnemy(f, e) || !e.alive) continue;
    const dx = e.pos.x - from.x, dz = e.pos.z - from.z;
    const s = dx * nx + dz * nz;
    if (s <= 0 || Math.abs(dx * nz - dz * nx) > e.radius * 0.8 + radius) continue;
    const y = from.y + (dir.y / flat) * s;
    if (y < e.pos.y - 4 || y > e.pos.y + e.height + 4) continue;
    length = Math.min(length, Math.max(4, (s - e.radius * 0.5) / flat));
  }
  for (let s = 12; s < length; s += 7) {
    P.copy(from).addScaledVector(dir, s);
    if (P.y <= m.city.groundHeight(P.x, P.z)) return s;
    if (m.city.collideCircle(P, 1.2, 1)) return s + 2;
  }
  return length;
}

// ---- mega bark -------------------------------------------------------------------------------------
function sonic(f, sp) {
  const m = f.m;
  const dur = 1.15, range = 88;
  const start = dur * CHARGE_T;
  let t = 0, fired = 0;
  f.play('special', dur, 0.08);
  m.audio.sfx('charge', { pan: m.pan(f.pos), pitch: 1.3 });
  let mark = m.marks.line(sp.color, start + 0.1);
  return {
    update(dt) {
      t += dt;
      f.brake(dt, 300);
      track(f, dt, t < start ? 7 : 1.6, range + 20);
      if (t < start) mark?.line(f.pos, f.yaw, range * 0.85, 26, m.floorAt(f.pos));
      else if (fired < 3 && t >= start + fired * 0.17) {
        mark?.release();
        mark = null;
        const last = fired === 2;
        fired++;
        f.socket(sp.from, FROM);
        DIR.set(Math.sin(f.yaw), -0.06, Math.cos(f.yaw)).normalize();
        m.fx.sonicCone(FROM, DIR, { length: range, color: sp.color });
        m.audio.sfx('sonic', { pan: m.pan(f.pos), pitch: 1 + fired * 0.08 });
        if (fired === 1) m.audio.sfx(`roar_${f.id}`, { pan: m.pan(f.pos) });
        m.shake(last ? 3 : 2, 0.3);
        const hit = {
          dmg: last ? 46 : 31, kb: last ? 125 : 48, lift: last ? 44 : 6, stun: 0.4, hitstop: last ? 0.1 : 0.04,
          shake: 2, knockdown: last, heavyFx: last, sfx: 'punch',
        };
        for (const e of m.fighters) {
          if (!isEnemy(f, e) || !targetable(e)) continue;
          const dx = e.pos.x - f.pos.x, dz = e.pos.z - f.pos.z;
          const d = Math.hypot(dx, dz);
          if (d > range + e.radius || Math.abs(e.pos.y - f.pos.y) > f.height * 1.2) continue;
          if (d > f.radius + e.radius + 4 && Math.abs(wrapAngle(yawOf(dx, dz) - f.yaw)) > 0.62) continue;
          applyHit(m, f, e, hit, dx, dz);
        }
        for (const unit of m.military.units) {
          const dx = unit.pos.x - f.pos.x, dz = unit.pos.z - f.pos.z;
          if (unit.alive && Math.hypot(dx, dz) < range && Math.abs(wrapAngle(yawOf(dx, dz) - f.yaw)) < 0.65) m.military.damage(unit, 90, f);
        }
        for (let d = 22; d < range; d += 24) {
          P.set(f.pos.x + DIR.x * d, f.pos.y + f.height * 0.4, f.pos.z + DIR.z * d);
          m.damageCity(f, P, 12, 30, DIR);
        }
      }
      return t >= dur;
    },
    end() { mark?.release(); },
  };
}

// ---- bubble barrage --------------------------------------------------------------------------------
function bubbles(f, sp) {
  const m = f.m;
  const dur = 1.8, start = dur * CHARGE_T, stop = dur * FIRE_END_T;
  let t = 0, next = start, n = 0;
  f.play('special', dur, 0.08);
  m.audio.sfx('charge', { pan: m.pan(f.pos) });
  let mark = m.marks.line(sp.color, start + 0.1);
  return {
    update(dt) {
      t += dt;
      f.brake(dt, 300);
      const target = track(f, dt, t < start ? 6 : 1.8);
      if (t < start) mark?.line(f.pos, f.yaw, 100, 16, m.floorAt(f.pos));
      while (t >= next && next < stop) {
        mark?.release();
        mark = null;
        next += 0.085;
        n++;
        f.socket(sp.from, FROM);
        const yaw = f.yaw + Math.sin(n * 2.4) * 0.16;
        const flight = target ? Math.max(8, Math.hypot(target.pos.x - FROM.x, target.pos.z - FROM.z)) : 70;
        const vy = target ? clamp((aimY(target) - FROM.y) / flight, -0.6, 0.5) : -0.08;
        const speed = 96;
        DIR.set(Math.sin(yaw) * speed, vy * speed + Math.sin(n * 1.7) * 6, Math.cos(yaw) * speed);
        m.projectiles.spawn({
          type: 'bubble', owner: f, pos: FROM, vel: DIR, radius: 2.6, ttl: 2.1, homing: 1.5,
          hit: { dmg: 11.5, kb: next >= stop ? 90 : 22, lift: next >= stop ? 36 : 4, stun: 0.3, hitstop: 0.02, shake: 0.6, knockdown: next >= stop, sfx: 'splash' },
          cityR: 5, cityPower: 14,
        });
        if (n % 2) m.audio.sfx('projectile', { pan: m.pan(f.pos), pitch: 1.5, volume: 0.6 });
      }
      return t >= dur;
    },
    end() { mark?.release(); },
  };
}

// ---- avalanche toss --------------------------------------------------------------------------------
function boulders(f, sp) {
  const m = f.m;
  const dur = 1.6, start = dur * CHARGE_T;
  let t = 0, n = 0, mark = null;
  f.play('special', dur, 0.08);
  m.audio.sfx('charge', { pan: m.pan(f.pos), pitch: 0.7 });
  return {
    update(dt) {
      t += dt;
      f.brake(dt, 300);
      const target = track(f, dt, t < start ? 6 : 2.5);
      if (t < start) {
        mark ||= m.marks.ring(sp.color, start + 0.1);
        const x = target ? target.pos.x : f.pos.x + Math.sin(f.yaw) * 70;
        const z = target ? target.pos.z : f.pos.z + Math.cos(f.yaw) * 70;
        P.set(x, 0, z);
        mark?.ring(P, 14, m.floorAt(P), t / start);
      } else if (n < 3 && t >= start + n * 0.23) {
        mark?.release();
        mark = null;
        const last = n === 2;
        n++;
        f.socket(sp.from, FROM);
        FROM.y = Math.max(FROM.y, f.pos.y + f.height * 0.7);
        const dist = target ? Math.hypot(target.pos.x - FROM.x, target.pos.z - FROM.z) : 75;
        const flight = clamp(dist / 115, 0.25, 1.2);
        const lead = target?.vel ? flight * 0.45 : 0;
        const tx = target ? target.pos.x + (target.vel ? target.vel.x * lead : 0) : f.pos.x + Math.sin(f.yaw) * dist;
        const tz = target ? target.pos.z + (target.vel ? target.vel.z * lead : 0) : f.pos.z + Math.cos(f.yaw) * dist;
        const ty = target ? aimY(target) : f.pos.y;
        const g = 70;
        DIR.set((tx - FROM.x) / flight, (ty - FROM.y) / flight + 0.5 * g * flight, (tz - FROM.z) / flight);
        m.projectiles.spawn({
          type: 'boulder', owner: f, pos: FROM, vel: DIR, gravity: g, radius: 4, ttl: 3, spin: 6,
          hit: { dmg: last ? 54 : 40, kb: last ? 105 : 46, lift: last ? 42 : 10, stun: 0.45, hitstop: 0.09, shake: 2.4, knockdown: last, heavyFx: true, sfx: 'heavy' },
          splash: 9, cityR: 11, cityPower: 85,
        });
        m.audio.sfx('throw', { pan: m.pan(f.pos), pitch: 0.7 });
      }
      return t >= dur;
    },
    end() { mark?.release(); },
  };
}

// ---- turbo suction ---------------------------------------------------------------------------------
function vacuum(f, sp) {
  const m = f.m;
  const dur = 2.5, start = dur * CHARGE_T * 0.8, stop = dur * FIRE_END_T, range = 105;
  let t = 0, tickT = 0, gustT = 0, loop = null, spat = false;
  f.play('special', dur, 0.08);
  m.audio.sfx('charge', { pan: m.pan(f.pos), pitch: 0.8 });
  let mark = m.marks.line(sp.color, start + 0.1);
  const tickHit = { dmg: 10, kb: 0, lift: 0, stun: 0.22, hitstop: 0, shake: 0.5, quiet: true, unblockable: true };
  const spit = { dmg: 64, kb: 160, lift: 60, stun: 0.6, hitstop: 0.13, shake: 3.2, knockdown: true, heavyFx: true, sfx: 'explosion' };
  return {
    update(dt) {
      t += dt;
      f.brake(dt, 300);
      track(f, dt, t < start ? 6 : 1.1, range);
      if (t < start) mark?.line(f.pos, f.yaw, range * 0.85, 34, m.floorAt(f.pos));
      else if (t < stop) {
        if (!loop) { loop = m.audio.loop('vacuum_loop', { volume: 1 }); mark?.release(); mark = null; }
        f.socket(sp.from, FROM);
        tickT -= dt;
        gustT -= dt;
        for (const e of m.fighters) {
          if (!isEnemy(f, e) || !e.alive || e.invuln > 0 || e.state === 'down' || e.state === 'getup') continue;
          const dx = f.pos.x - e.pos.x, dz = f.pos.z - e.pos.z;
          const d = Math.hypot(dx, dz) || 1;
          if (d > range) continue;
          if (d > f.radius + e.radius + 8 && Math.abs(wrapAngle(yawOf(-dx, -dz) - f.yaw)) > 0.7) continue;
          const near = f.radius + e.radius + 1;
          if (d > near) {
            const pull = (e.blocking ? 18 : 54) * (1.3 - (d / range) * 0.5) / e.weight;
            const step = Math.min(d - near, pull * dt);
            e.pos.x += (dx / d) * step;
            e.pos.z += (dz / d) * step;
            if (e.state === 'climb' || e.state === 'climbPunch') { e.setState('free'); e.grounded = false; }
          }
          if (d < near + 12 && tickT <= 0) {
            applyHit(m, f, e, tickHit, -dx, -dz);
            P.set(e.pos.x, e.pos.y + e.height * 0.5, e.pos.z);
            m.fx.sparks(P, null, sp.color, 8);
          }
        }
        for (const unit of m.military.units) {
          const dx = f.pos.x - unit.pos.x, dz = f.pos.z - unit.pos.z;
          const d = Math.hypot(dx, dz) || 1;
          if (!unit.alive || d > range || Math.abs(wrapAngle(yawOf(-dx, -dz) - f.yaw)) > 0.7) continue;
          unit.pos.x += (dx / d) * 40 * dt;
          unit.pos.z += (dz / d) * 40 * dt;
          if (d < f.radius + unit.radius + 4) m.military.damage(unit, 200, f);
        }
        m.pickups.attract(f, range, dt);
        if (tickT <= 0) tickT = 0.18;
        if (gustT <= 0) {
          gustT = 0.2;
          DIR.set(-Math.sin(f.yaw), 0, -Math.cos(f.yaw));
          P.copy(FROM).addScaledVector(DIR, -62);
          m.fx.sonicCone(P, DIR, { length: 55, color: sp.color });
          P.set(f.pos.x + Math.sin(f.yaw) * 40, f.pos.y + 2, f.pos.z + Math.cos(f.yaw) * 40);
          m.fx.dust(P, 1.6);
          m.damageCity(f, P, 9, 16, DIR);
          m.shake(0.7, 0.18);
        }
      } else if (!spat) {
        spat = true;
        loop?.stop();
        loop = null;
        f.socket(sp.from, FROM);
        for (const e of m.fighters) {
          if (!isEnemy(f, e) || !targetable(e)) continue;
          const dx = e.pos.x - f.pos.x, dz = e.pos.z - f.pos.z;
          if (Math.hypot(dx, dz) > f.radius + e.radius + 16) continue;
          applyHit(m, f, e, spit, Math.sin(f.yaw), Math.cos(f.yaw));
          m.fx.explosion(FROM, 1.4);
        }
      }
      return t >= dur;
    },
    end() { loop?.stop(); loop = null; mark?.release(); },
  };
}

// ---- nova ------------------------------------------------------------------------------------------
function nova(f, ult) {
  const m = f.m;
  const nine = f.id === 'danzig';
  const R = 78;
  const dur = 2.35, start = 0.82;
  const pulses = nine ? 9 : 3;
  const gap = nine ? 0.095 : 0.27;
  let t = 0, n = 0;
  f.play('ultimate', dur, 0.08);
  m.audio.sfx('charge', { pan: m.pan(f.pos), pitch: 0.8 });
  let mark = m.marks.ring(ult.color, start + pulses * gap);
  const aura = m.fx.aura(f.model.root, { color: ult.color, height: f.def.height, radius: f.def.radius * 1.5 });
  return {
    floating: false,
    update(dt) {
      t += dt;
      f.brake(dt, 500);
      mark?.ring(f.pos, R, m.floorAt(f.pos), Math.min(1, t / start));
      if (n < pulses && t >= start + n * gap) {
        n++;
        const last = n === pulses;
        const radius = R * (nine ? 0.42 + 0.58 * ((n - 1) / (pulses - 1)) : 0.55 + 0.225 * (n - 1));
        P.set(f.pos.x, f.pos.y + f.height * 0.35, f.pos.z);
        const hit = last
          ? { dmg: nine ? 138 : 142, kb: 150, lift: 74, stun: 0.6, hitstop: 0.18, shake: 4.5, knockdown: true, heavyFx: true, sfx: 'explosion', unblockable: false, guardBreak: true }
          : { dmg: nine ? 19 : 66, kb: 18, lift: 6, stun: 0.45, hitstop: 0.03, shake: 1.4, heavyFx: !nine, sfx: 'punch' };
        strikeRadius(m, f, P, radius, hit, null);
        m.fx.shockwave(P, { radius, color: ult.color, duration: last ? 0.7 : 0.35 });
        if (f.id === 'tessie') splashRing(m, f.pos, radius * 0.75, last ? 10 : 7, 'splash');
        if (f.id === 'yeti') splashRing(m, f.pos, radius * 0.75, last ? 10 : 7, 'smoke');
        m.audio.sfx(f.id === 'tessie' ? 'splash' : 'sonic', { pan: m.pan(f.pos), pitch: nine ? 0.8 + n * 0.09 : 0.8 });
        if (n === 1) m.damageCity(f, P, R * 0.45, 190, null);
        if (last) {
          m.damageCity(f, P, R * 0.82, 210, null);
          m.fx.explosion(P, 3);
          m.audio.sfx('explosion', { pan: m.pan(f.pos) });
          m.shake(5, 0.7);
          m.flash(ult.color);
          mark?.release();
          mark = null;
        } else m.shake(1.4, 0.15);
      }
      return t >= dur;
    },
    end() { aura.stop(); mark?.release(); },
  };
}

function splashRing(m, center, radius, count, kind) {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    P.set(center.x + Math.cos(a) * radius, 0, center.z + Math.sin(a) * radius);
    P.y = m.floorAt(P) + 1;
    if (kind === 'splash') m.fx.splash(P, 2.4);
    else { m.fx.smoke(P, 2.2, 1.2); m.fx.debris(P, { count: 5, color: 0xf2fbff, size: 1.2 }); }
  }
}

// ---- zoomies / stampede ----------------------------------------------------------------------------
function charge(f, ult) {
  const m = f.m;
  const sideways = f.id === 'clawdius';
  const windup = 0.7, length = 3.4, total = windup + length + 0.35;
  const speed = sideways ? 112 : 124;
  const cooldown = new Map();
  let t = 0, running = false, smashT = 0, heading = f.yaw, trail = null, loopT = 0;
  const hit = { dmg: 70, kb: 108, lift: 60, stun: 0.6, hitstop: 0.09, shake: 3, knockdown: true, heavyFx: true, sfx: 'heavy', guardBreak: true };
  f.play('ultimate', 2.0, 0.08);
  m.audio.sfx('charge', { pan: m.pan(f.pos) });
  let mark = m.marks.line(ult.color, windup + 0.1);
  const self = {
    charging: false,
    update(dt) {
      t += dt;
      if (t < windup) {
        f.brake(dt, 500);
        track(f, dt, 6);
        heading = sideways ? f.yaw : f.yaw;
        mark?.line(f.pos, f.yaw, 130, f.radius * 2.2, m.floorAt(f.pos));
      } else if (t < windup + length) {
        if (!running) {
          running = true;
          self.charging = true;
          heading = f.yaw;
          mark?.release();
          mark = null;
          trail = m.fx.trail(f.model.root, { color: ult.color });
          f.play('run', undefined, 0.08);
          m.audio.sfx(`roar_${f.id}`, { pan: m.pan(f.pos), pitch: 1.2 });
        }
        let want = null;
        if (f.human && Math.hypot(f.cmd.mx, f.cmd.mz) > 0.3) want = yawOf(f.cmd.mx, f.cmd.mz);
        const e = f.nearestEnemy(400);
        if (e) {
          const toward = yawOf(e.pos.x - f.pos.x, e.pos.z - f.pos.z);
          if (want === null || Math.abs(wrapAngle(toward - want)) < 0.5) want = toward;
        }
        if (want !== null) heading = turnToward(heading, want, 3.4 * dt);
        // Turn back before grinding along the edge of the map.
        if (Math.abs(f.pos.x) > 205 || Math.abs(f.pos.z) > 205) heading = turnToward(heading, yawOf(-f.pos.x, -f.pos.z), 6 * dt);
        f.vel.x = Math.sin(heading) * speed;
        f.vel.z = Math.cos(heading) * speed;
        f.yaw = sideways ? heading + Math.PI / 2 : heading;
        f.invuln = Math.max(f.invuln, 0.05);
        for (const enemy of m.fighters) {
          if (!isEnemy(f, enemy) || !targetable(enemy) || (cooldown.get(enemy) || 0) > t) continue;
          if (Math.hypot(enemy.pos.x - f.pos.x, enemy.pos.z - f.pos.z) > f.radius + enemy.radius + 5) continue;
          if (Math.abs(enemy.pos.y - f.pos.y) > f.height) continue;
          cooldown.set(enemy, t + 0.95);
          applyHit(m, f, enemy, hit, Math.sin(heading) + (enemy.pos.x - f.pos.x) * 0.05, Math.cos(heading) + (enemy.pos.z - f.pos.z) * 0.05);
        }
        for (const unit of m.military.units) {
          if (unit.alive && Math.hypot(unit.pos.x - f.pos.x, unit.pos.z - f.pos.z) < f.radius + unit.radius + 4) m.military.damage(unit, 300, f);
        }
        smashT -= dt;
        loopT -= dt;
        if (smashT <= 0) {
          smashT = 0.07;
          P.set(f.pos.x + Math.sin(heading) * f.radius, f.pos.y + f.height * 0.35, f.pos.z + Math.cos(heading) * f.radius);
          DIR.set(Math.sin(heading), 0, Math.cos(heading));
          const r = m.damageCity(f, P, f.radius + 5, 120, DIR);
          if (r && r.blocks) { m.shake(2.2, 0.2); m.audio.sfx('crumble', { pan: m.pan(P), volume: 0.7 }); }
        }
        if (loopT <= 0) {
          loopT = 0.16;
          P.set(f.pos.x, f.pos.y + 0.5, f.pos.z);
          m.fx.dust(P, 2.2);
          m.audio.sfx('step', { pan: m.pan(f.pos), volume: 0.9 });
          m.shake(1, 0.16);
        }
      } else {
        if (running) {
          running = false;
          self.charging = false;
          trail?.stop();
          trail = null;
          f.play('taunt', 0.6, 0.1);
        }
        f.brake(dt, 420);
      }
      return t >= total;
    },
    end() { trail?.stop(); trail = null; mark?.release(); self.charging = false; },
  };
  return self;
}
