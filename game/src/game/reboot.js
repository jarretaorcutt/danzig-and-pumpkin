// Clawdius at half health, in San Francisco after dark: he crashes, restarts, and comes back red.
// A stage with `reboot: true` gets one of these. It is separate from the finale's vacuum (`boss: true`).
// After the restart he plays a rhythm: machine attack (long tell), overheat (a gift to the player), some ordinary fighting.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, wrapAngle, yawOf } from '../core/math.js';
import { applyHit, isEnemy, targetable } from './combat.js';
import { trace } from './powers.js';

const RED = 0xff2418;
const SHOW = 3.7; // length of the restart, in real seconds
/** tell: seconds of warning; sweep: seconds the laser takes; every: seconds of ordinary fighting between machine attacks. */
const LEVEL = {
  easy: { tell: 1.75, sweep: 2.3, every: 9.5, drones: 2, aim: 1.35, laser: 30, sting: 16, vent: 3.4, dive: 62 },
  normal: { tell: 1.25, sweep: 1.8, every: 7.5, drones: 3, aim: 1.0, laser: 40, sting: 21, vent: 2.7, dive: 80 },
  hard: { tell: 0.95, sweep: 1.45, every: 5.5, drones: 4, aim: 0.75, laser: 50, sting: 26, vent: 1.9, dive: 98 },
};
const CALM = ['free', 'attack', 'hit', 'block', 'getup', 'dash', 'taunt', 'grab'], BUSY = ['special', 'ultimate', 'grabbing', 'throwing', 'carryThrow'];
const FROM = new THREE.Vector3(), TO = new THREE.Vector3(), DIR = new THREE.Vector3(), P = new THREE.Vector3();
const yawTo = (a, b) => yawOf(b.pos.x - a.pos.x, b.pos.z - a.pos.z);

export function createReboot(m, boss) {
  const L = LEVEL[m.difficulty] || LEVEL.normal;
  let stage = 'wait'; // wait -> show -> on
  boss.hpFloor = boss.maxHp * 0.3; // he cannot be finished off before the restart
  let act = null;
  let t = 0, clock = 0, turn = 0, next = 0, beat = 0, steamT = 0;
  const drones = [];
  const kit = droneKit();

  const hero = () => m.fighters.find((f) => f.team !== boss.team && f.alive && !f.ally) || null;
  const say = (type, value) => m.bus.emit('news', { type, who: boss.id, position: boss.pos.clone(), value });

  // ---- the restart -----------------------------------------------------------------------------------
  function crash() {
    stage = 'show';
    t = beat = 0;
    boss.hpFloor = 0;
    for (const f of m.fighters) {
      f.invuln = Math.max(f.invuln, SHOW + 0.6);
      if (f !== boss && f.alive && f.grounded && f.state !== 'down' && f.state !== 'getup') f.cine('idle');
    }
    const target = hero();
    if (target) boss.yaw = yawTo(boss, target);
    boss.setRaging(false);
    boss.cine('intro', SHOW); // sinks down with its eyes shut, then rears up with both claws snapping
    m.projectiles.clear();
    m.cameraDir.closeup(boss, { angle: -1.2, distance: 62, low: 5, aim: 0.58, push: 16, pushTime: SHOW, blend: 0.55, fov: 48 });
    m.ui.announce('SYSTEM ERROR', { sub: 'Clawdius has stopped responding', duration: 1.25, style: 'round' });
    m.audio.sfx('charge', { pan: 0, pitch: 0.5 });
    m.audio.announce('System error!');
    boss.socket('chest', P);
    m.fx.sparks(P, DIR.set(0, 1, 0), 0x9ff4ff, 26);
    m.shake(1.6, 0.4);
  }

  function show(real) {
    t += real;
    const model = boss.model;
    // lamps stutter out, stay dark for a moment, then come back red while the armour opens
    model.power = t < 0.5 ? (Math.sin(t * 60) > 0 ? 1 : 0.1) : t < 1.55 ? 0 : clamp((t - 1.55) * 3, 0, 1);
    model.reboot = clamp((t - 1.55) / 0.55, 0, 1);
    if (beat === 0 && t > 1.55) {
      beat = 1;
      m.ui.announce('REBOOT!', { sub: 'Now with 200% more claw', duration: 1.15, style: 'ultimate' });
      m.audio.announce('Re boot!');
      m.audio.sfx(`roar_${boss.id}`, { pan: 0, pitch: 0.8 });
      m.audio.sfx('beam_start', { pan: 0, pitch: 0.7 });
      m.game.playMusic?.('boss');
      m.fx.shockwave(boss.pos, { radius: 46, color: RED, duration: 0.7 });
      m.fx.smoke(P.set(boss.pos.x, boss.pos.y + boss.height * 0.8, boss.pos.z), 3, 1.6);
      m.shake(3, 0.6);
      m.game.pulse(0.3);
      say('boss', 'reboot');
    }
    if (t < SHOW) return;
    stage = 'on';
    next = 2.2;
    model.power = model.reboot = 1;
    m.cameraDir.release(0.6);
    for (const f of m.fighters) if (f.state === 'cine') f.setState('free');
    boss.invuln = Math.min(boss.invuln, 0.3);
    m.ui.popup('JUMP OVER THE LASER!');
  }

  // ---- machine attack 1: the eye sweeps a laser across the street, low enough to jump over ----------
  function laser() {
    const side = turn % 4 < 2 ? 1 : -1, arc = 0.95, total = L.tell + L.sweep + 0.35;
    let a = 0, mark = null, beam = null, loop = null, beeps = 0, sparkT = 0, cityT = 0, base = boss.yaw, reachAt = 60;
    const struck = new Set();
    const hit = { dmg: L.laser, kb: 60, lift: 34, stun: 0.45, hitstop: 0.06, shake: 1.8, knockdown: true, heavyFx: true, sfx: 'heavy', height: 0.3 };
    boss.play('special', total / 0.86, 0.1);
    m.audio.sfx('charge', { pan: m.pan(boss.pos), pitch: 1.3 });
    m.ui.popup('EYE LASER!');
    mark = m.marks.line(RED, L.tell + 0.1);
    const stop = () => { beam?.stop(); loop?.stop(); mark?.release(); beam = loop = mark = null; };
    return {
      update(dt) {
        a += dt;
        boss.brake(dt, 400);
        if (a < L.tell) {
          const e = hero();
          if (e && a < L.tell * 0.6) base = yawTo(boss, e);
          // the warning line runs along the path the laser will take, then waits at its start
          const u = clamp(a / (L.tell * 0.72), 0, 1);
          boss.yaw = base + side * (arc - 0.4) * u;
          mark?.line(boss.pos, base + side * (u < 1 ? Math.cos(u * Math.PI * 2) : 1) * arc, 130, 9, m.floorAt(boss.pos));
          if (a > (beeps + 1) * L.tell / 4) { beeps++; m.audio.sfx('ui_move', { pitch: 0.8 + beeps * 0.25, volume: 1 }); }
          return false;
        }
        if (a < L.tell + L.sweep) {
          if (!beam) {
            mark?.release();
            mark = null;
            beam = m.fx.beam({ color: RED, radius: 1.9 });
            loop = m.audio.loop('beam_loop', { volume: 0.8 });
            m.audio.sfx('beam_start', { pan: m.pan(boss.pos), pitch: 1.2 });
          }
          const u = (a - L.tell) / L.sweep, yaw = base + side * arc * (1 - 2 * u);
          boss.yaw = base + side * (arc - 0.4) * (1 - 2 * u);
          boss.socket('eyes', FROM);
          const floor = m.floorAt(boss.pos);
          // shin height where the hero stands, so that jumping it looks as right as it is
          const e = hero();
          if (e) reachAt += (clamp(Math.hypot(e.pos.x - FROM.x, e.pos.z - FROM.z), 26, 115) - reachAt) * Math.min(1, dt * 6);
          DIR.set(Math.sin(yaw), -Math.max(3, FROM.y - floor - 5) / reachAt, Math.cos(yaw)).normalize();
          const length = trace(m, null, FROM, DIR, 125, 1.5);
          TO.copy(FROM).addScaledVector(DIR, length);
          beam.set(FROM, TO);
          for (const e of m.fighters) {
            if (!isEnemy(boss, e) || struck.has(e) || !targetable(e)) continue;
            const dx = e.pos.x - FROM.x, dz = e.pos.z - FROM.z, s = dx * Math.sin(yaw) + dz * Math.cos(yaw);
            if (s < 0 || s > length + e.radius || Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw)) > e.radius * 0.7 + 1.5) continue;
            // anyone off the ground is over it
            if (!e.grounded || e.pos.y - floor > 7) { struck.add(e); if (e.human) m.ui.popup('NICE JUMP!'); continue; }
            struck.add(e);
            applyHit(m, boss, e, hit, Math.sin(yaw), Math.cos(yaw));
          }
          sparkT -= dt; cityT -= dt;
          if (sparkT <= 0) { sparkT = 0.05; m.fx.sparks(TO, DIR, RED, 10); }
          if (cityT <= 0) { cityT = 0.13; m.damageCity(boss, TO, 6, 18, DIR); m.shake(0.7, 0.14); }
          return false;
        }
        stop();
        if (a >= total) { overheat(); return true; }
        return false;
      },
      end: stop,
    };
  }

  // ---- machine attack 2: a few drones out of the hatch, one dive each --------------------------------
  function launch() {
    let a = 0, out = 0;
    boss.play('taunt', 1.7, 0.1);
    m.audio.sfx(`roar_${boss.id}`, { pan: m.pan(boss.pos), pitch: 1.25 });
    m.ui.popup('DRONES! SWAT THEM!');
    return {
      update(dt) {
        a += dt;
        boss.brake(dt, 400);
        while (out < L.drones && a > 0.45 + out * 0.3) {
          spawnDrone(out++);
          m.audio.sfx('whoosh', { pan: m.pan(boss.pos), pitch: 1.6 });
        }
        if (a < 1.7) return false;
        overheat();
        return true;
      },
      end() { while (out < Math.min(1, L.drones)) spawnDrone(out++); },
    };
  }

  function spawnDrone(i) {
    const mesh = kit.make();
    mesh.position.set(boss.pos.x - Math.sin(boss.yaw + 1) * 4, boss.pos.y + boss.height, boss.pos.z - Math.cos(boss.yaw + 1) * 4);
    m.scene.add(mesh);
    m.fx.smoke(mesh.position, 1, 0.8);
    drones.push({ mesh, i, age: 0, mode: 'fly', t: 0, wait: 1.6 + i * (L.aim + 0.9), mark: null, dir: new THREE.Vector3(), angle: i * 2.4 + 0.6, struck: null });
  }

  function flyDrones(dt) {
    const target = hero();
    for (let i = drones.length - 1; i >= 0; i--) {
      const d = drones[i], p = d.mesh.position;
      d.age += dt; d.t += dt;
      kit.spin(d.mesh, dt);
      if (!target || boss.hp <= 0 || d.age > 16) { pop(d, null); drones.splice(i, 1); continue; }
      if (d.mode === 'fly') {
        d.angle += dt * 0.75;
        P.set(target.pos.x + Math.sin(d.angle) * 46, target.pos.y + 25 + Math.sin(d.age * 3 + i) * 1.5, target.pos.z + Math.cos(d.angle) * 46);
        p.lerp(P, 1 - Math.exp(-dt * 2.6));
        d.mesh.rotation.set(0, yawOf(target.pos.x - p.x, target.pos.z - p.z), 0);
        if (d.t > d.wait) { d.mode = 'aim'; d.t = 0; d.mark = m.marks.line(RED, L.aim + 0.1); m.audio.sfx('ui_move', { pan: m.pan(p), pitch: 2 }); }
      } else if (d.mode === 'aim') {
        // it stops, turns red and shows exactly where it is going to go; the last third of a second it no longer turns
        if (d.t < L.aim - 0.35) d.dir.set(target.pos.x - p.x, target.pos.y + 8 - p.y, target.pos.z - p.z).normalize();
        const yaw = yawOf(d.dir.x, d.dir.z);
        d.mesh.rotation.set(0.5, yaw, Math.sin(d.age * 40) * 0.08);
        d.mark?.line(p, yaw, 78, 7, m.floorAt(target.pos));
        if (d.t > L.aim) { d.mode = 'dive'; d.t = 0; d.mark?.release(); d.mark = null; m.audio.sfx('missile', { pan: m.pan(p), pitch: 1.4, volume: 0.7 }); }
      } else {
        p.addScaledVector(d.dir, L.dive * dt);
        for (const e of m.fighters) {
          if (!isEnemy(boss, e) || !targetable(e) || Math.hypot(e.pos.x - p.x, e.pos.z - p.z) > e.radius + 2.5 || p.y > e.pos.y + e.height || p.y < e.pos.y - 3) continue;
          applyHit(m, boss, e, { dmg: L.sting, kb: 42, lift: 12, stun: 0.3, hitstop: 0.04, shake: 1.2, sfx: 'explosion' }, d.dir.x, d.dir.z);
          d.done = true;
          break;
        }
        if (d.done || d.t > 1.6 || p.y < m.city.groundHeight(p.x, p.z) + 1.5) { pop(d, null); drones.splice(i, 1); }
      }
    }
  }

  function pop(d, by) {
    d.mark?.release();
    m.fx.explosion(d.mesh.position, 0.7);
    m.fx.debris(d.mesh.position, { count: 8, color: 0x59606e, size: 0.7 });
    m.audio.sfx('explosion', { pan: m.pan(d.mesh.position), volume: 0.55, pitch: 1.4 });
    d.mesh.removeFromParent();
    if (!by) return;
    by.energy = clamp(by.energy + 0.1, 0, 1);
    if (by.human) m.ui.popup('DRONE DOWN!');
    m.bus.emit('prop:destroy', { type: 'drone', position: d.mesh.position.clone(), size: 3, score: 0 });
  }

  // ---- after each machine attack he has to cool down -------------------------------------------------
  function overheat() {
    turn++;
    next = L.vent + L.every;
    clock = -L.vent;
    m.ui.popup('OVERHEATED! GET HIM!');
    m.audio.sfx('heal', { pan: m.pan(boss.pos), pitch: 0.5, volume: 0.8 });
  }

  return {
    get busy() { return stage === 'show'; },
    get on() { return stage === 'on'; },
    drones,
    /** Which machine attack is running, if any. */
    get act() { return next > 50 && boss.state === 'special' ? act : null; },

    /** Real time, every frame of the fight. */
    frame(real) {
      if (stage === 'wait') {
        // wait for a quiet moment: nobody loses a throw or an ultimate to it
        if (boss.hp > boss.maxHp * 0.5 || m.superT > 0 || !boss.grounded || !CALM.includes(boss.state)) return;
        const e = hero();
        if (e && !BUSY.includes(e.state)) crash();
      } else if (stage === 'show') show(real);
    },

    /** Simulated time, each step. */
    step(dt) {
      if (stage !== 'on') return;
      flyDrones(dt);
      if (boss.hp <= 0) return;
      clock += dt;
      if (clock < 0) {
        // steam and a droop: claws down, no attacks
        steamT -= dt;
        if (steamT <= 0) { steamT = 0.22; m.fx.smoke(P.set(boss.pos.x - 3, boss.pos.y + boss.height * 0.85, boss.pos.z), 1.4, 1); }
        if (boss.state === 'free') boss.cine('hitHeavy', L.vent);
        if (boss.state === 'cine') boss.brake(dt, 300);
        return;
      }
      if (boss.state === 'cine') boss.setState('free');
      next -= dt;
      const e = hero();
      if (next > 0 || !e || boss.state !== 'free' || !boss.grounded || e.state === 'down' || e.state === 'launched') return;
      if (Math.hypot(e.pos.x - boss.pos.x, e.pos.z - boss.pos.z) > 120) return;
      boss.setState('special');
      act = turn % 2 ? 'launch' : 'laser';
      boss.action = act === 'launch' ? launch() : laser();
      next = 99; // overheat() sets it; if he is knocked out of the attack, `interrupted` does
    },

    /** Knocked out of a machine attack: it still counts, and he goes straight back to fighting. */
    settle() {
      if (stage === 'on' && next > 50 && boss.state !== 'special') { next = L.every; turn++; }
    },

    /** Any blow that lands on the city also swats drones near it. */
    strike(by, center, radius) {
      if (!by || by.team === boss.team) return;
      for (let i = drones.length - 1; i >= 0; i--) {
        const p = drones[i].mesh.position;
        if (Math.hypot(p.x - center.x, p.z - center.z) < radius + 9 && Math.abs(p.y - center.y) < radius + 16) { pop(drones[i], by); drones.splice(i, 1); }
      }
    },

    /** The brain stays out of it while he is venting. */
    get resting() { return stage === 'on' && clock < 0; },
    clearDrones() { for (const d of drones) { d.mark?.release(); d.mesh.removeFromParent(); } drones.length = 0; },
    dispose() { this.clearDrones(); kit.dispose(); },
  };
}

// ---------------------------------------------------------------------------- the drones

/** A flying crab: red eye, four rotors, two small claws. One shape shared by all of them. */
function droneKit() {
  let body = null, lamp = null, rotor = null, mats = null;
  const tint = (g, hex) => {
    const f = g.index ? g.toNonIndexed() : g, c = new THREE.Color(hex), col = new Float32Array(f.attributes.position.count * 3);
    for (let i = 0; i < col.length; i += 3) { col[i] = c.r; col[i + 1] = c.g; col[i + 2] = c.b; }
    f.setAttribute('color', new THREE.BufferAttribute(col, 3));
    f.deleteAttribute('uv');
    return f;
  };
  function prepare() {
    const parts = [tint(new THREE.SphereGeometry(1.7, 10, 7).scale(1.25, 0.72, 1), 0xb02418), tint(new THREE.CylinderGeometry(0.9, 1.3, 0.5, 8).translate(0, 1.15, 0), 0x59606e)];
    for (const x of [-1, 1]) {
      for (const z of [-1, 1]) {
        parts.push(tint(new THREE.BoxGeometry(2.6, 0.3, 0.34).rotateY(-x * z * 0.75).translate(x * 1.9, 0.6, z * 1.7), 0x39414f));
        parts.push(tint(new THREE.CylinderGeometry(0.3, 0.3, 0.8, 6).translate(x * 2.8, 0.9, z * 2.5), 0x8b97aa));
      }
      parts.push(tint(new THREE.ConeGeometry(0.42, 1.7, 5).rotateX(Math.PI / 2).translate(x * 1.35, -0.6, 2.3), 0xe0a43a));
    }
    body = mergeGeometries(parts);
    lamp = mergeGeometries([tint(new THREE.SphereGeometry(0.62, 10, 8).translate(0, 0.15, 1.5), RED), tint(new THREE.BoxGeometry(1.5, 0.16, 0.2).translate(0, 1.45, 0), RED)]);
    const discs = [];
    for (const x of [-1, 1]) for (const z of [-1, 1]) discs.push(tint(new THREE.BoxGeometry(3, 0.08, 0.3).rotateY(x + z).translate(x * 2.8, 1.36, z * 2.5), 0xdbe4ee));
    rotor = mergeGeometries(discs);
    mats = [new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.5, emissive: 0x301010 }), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.5, 0.4) }), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.4 })];
  }
  return {
    make() {
      if (!body) prepare();
      const g = new THREE.Group();
      const b = new THREE.Mesh(body, mats[0]);
      b.castShadow = true;
      g.add(b, new THREE.Mesh(lamp, mats[1]), new THREE.Mesh(rotor, mats[2]));
      g.scale.setScalar(1.35);
      return g;
    },
    /** Rotors blur by flickering between two poses: cheap, and it reads. */
    spin(g) { g.children[2].scale.z = g.children[2].scale.z > 0 ? -1 : 1; },
    dispose() { for (const x of [body, lamp, rotor, ...(mats || [])]) x?.dispose(); body = null; },
  };
}
