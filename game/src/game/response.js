// The escalating response: how angry the city is, and what it sends about it. Level 1 is the patrol and its barricades,
// 2 the armoured trucks and the van, 3 tanks and helicopters, 4 something big and silly. Destruction, score and time all
// push it up; it only ever climbs one step at a time and starts again from nothing with every match and round.
import * as THREE from 'three';
import { clamp } from '../core/math.js';
import { flavorOf, LEVELS } from './flavors.js';

const P = new THREE.Vector3();
const ORDER = ['tank', 'van', 'truck', 'patrol'];
const RAMPAGE_AT = [0, 0.9, 1.9, 2.9];
const STORY_AT = [0, 0.7, 1.4];
const STEP_GAP = 12; // seconds between two steps, however fast the city falls
const MAX_UNITS = 11;

export function createResponse(m) {
  const flavor = flavorOf(m.cityId);
  const want = { patrol: 0, truck: 0, van: 0, tank: 0, heli: 0 };
  let level = 0, since = STEP_GAP + 1, spawnT = 0, barrierT = 0, bossT = 0;

  function climb() {
    level++;
    since = 0;
    barrierT = Math.min(barrierT, 1.5);
    bossT = 1.5;
    spawnT = Math.min(spawnT, 0.6);
    const line = flavor.lines[level - 1];
    // A small popup, so the warning never covers the score or the fight.
    m.ui.popup(line);
    m.audio.announce(line.toLowerCase());
    m.audio.sfx(flavor.calls[level - 1], { volume: 0.8 });
    m.bus.emit('news', { type: 'response', value: level });
  }

  /** Three pieces of road block across the way the monster is heading. */
  function barricade() {
    const alive = m.fighters.filter((f) => f.alive);
    const f = alive[Math.floor(m.rng() * alive.length)];
    if (!f) return;
    const moving = Math.hypot(f.vel.x, f.vel.z) > 8;
    const base = moving ? Math.atan2(f.vel.x, f.vel.z) : f.yaw;
    for (const turn of [0, 0.6, -0.6, 1.3, -1.3]) {
      const yaw = base + turn, x = f.pos.x + Math.sin(yaw) * 46, z = f.pos.z + Math.cos(yaw) * 46;
      if (!clear(x, z, 7)) continue;
      for (const side of [0, -1, 1]) {
        const bx = x + Math.cos(yaw) * side * 10.5 - Math.sin(yaw) * Math.abs(side) * 2.5;
        const bz = z - Math.sin(yaw) * side * 10.5 - Math.cos(yaw) * Math.abs(side) * 2.5;
        if (!clear(bx, bz, 5)) continue;
        const u = m.military.spawn('barrier', P.set(bx, 0, bz));
        u.yaw = yaw + Math.PI - side * 0.28;
      }
      return;
    }
  }

  function clear(x, z, r) {
    if (Math.abs(x) > 215 || Math.abs(z) > 215) return false;
    const y = m.city.groundHeight(x, z);
    return y > -0.5 && !m.city.collideCircle(P.set(x, y, z), r, 5);
  }

  /** The big one lands in the street nearby, where nobody can miss it. */
  function boss() {
    const f = m.fighters.find((x) => x.alive) || m.fighters[0];
    for (let i = 0; i < 24; i++) {
      const a = m.rng() * Math.PI * 2, r = 70 + m.rng() * 45;
      const x = clamp(f.pos.x + Math.cos(a) * r, -205, 205), z = clamp(f.pos.z + Math.sin(a) * r, -205, 205);
      if (Math.hypot(x - f.pos.x, z - f.pos.z) > 45 && clear(x, z, 11)) { m.military.spawn('boss', P.set(x, 0, z)); return true; }
    }
    return false;
  }

  function plan() {
    const { military } = m;
    want.patrol = want.truck = want.van = want.tank = want.heli = 0;
    if (m.mode === 'rampage') {
      const t = m.elapsed;
      const heat = m.city.destructionPercent() / 45 + m.score / 250000 + t / 90;
      const started = t > 3 && (m.city.destructionPercent() >= 1 || m.score >= 1500 || t > 6);
      if (level < LEVELS && since > STEP_GAP && (level === 0 ? started : heat >= RAMPAGE_AT[level] || (level === 1 && t > 28) || (level === 2 && t > 50))) climb();
      if (level === 1) want.patrol = 4;
      else if (level === 2) { want.patrol = 2; want.truck = 2; want.van = 1; }
      else if (level === 3) { want.patrol = 1; want.truck = 1; want.van = 1; want.tank = Math.min(4, 2 + Math.floor(since / 14)); want.heli = Math.min(3, 1 + Math.floor(since / 16)); }
      else if (level === 4) { want.patrol = 1; want.tank = 4; want.heli = 3; }
      m.militaryRate = (1.02 + t / 150) * (flavor.haste ?? 1);
      return MAX_UNITS;
    }
    if (m.mode === 'story' && m.stage >= 2) {
      const air = m.stage === 3; // the Yeti brings his own trouble: one unit at a time
      const heat = m.city.destructionPercent() / 30 + m.elapsed / 25;
      if (level < 3 && since > 8 && (level === 0 ? m.elapsed > 8 : heat >= STORY_AT[level])) climb();
      if (level === 1) want.patrol = air ? 1 : 2;
      else if (level === 2) { want.truck = 1; want.patrol = air ? 0 : 1; }
      else if (level === 3) { if (air) want.heli = 1; else want.tank = 2; }
      m.militaryRate = 0.55;
      return military.count('heli') + military.count('tank') > 0 ? 3 : 2;
    }
    return 0;
  }

  return {
    get level() { return level; },
    flavor,
    update(dt) {
      since += dt;
      const cap = plan();
      if (!level) return;
      const { military } = m;
      const rampage = m.mode === 'rampage';
      spawnT -= dt;
      if (spawnT <= 0) {
        spawnT = 1;
        if (military.units.length - military.count('barrier') < cap) {
          const kind = ORDER.find((k) => military.count(k) < want[k]);
          if (kind) { military.spawn(kind); spawnT = rampage ? (level === 1 ? 1.2 : 2.2) : 9; }
          else if (military.count('heli') < want.heli) { military.spawn('heli'); spawnT = rampage ? 3.5 : 14; }
        }
      }
      if (!rampage) return;
      barrierT -= dt;
      if (barrierT <= 0) {
        barrierT = 16;
        if (level < 4 && !military.count('barrier')) barricade();
      }
      if (level === 4 && !military.count('boss')) {
        bossT -= dt;
        if (bossT <= 0 && m.timer > 8) bossT = boss() ? 24 : 1;
      }
    },
    /** Jump to a level (tests and pictures). */
    force(to) { while (level < Math.min(LEVELS, to)) climb(); },
    clear() { level = 0; since = STEP_GAP + 1; spawnT = 0; barrierT = 2; bossT = 1.5; },
  };
}
