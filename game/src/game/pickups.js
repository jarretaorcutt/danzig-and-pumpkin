// Bone = heal, fish = energy, catnip = rage, toy = a bit of everything (Shiloh's favourite). Slot machines add seven, bell,
// cherry and magnet (buffs.js), and golden versions of anything after a jackpot. Parachuted in or shaken loose from collapsing buildings.
import * as THREE from 'three';
import { makePickup, PICKUP_COLORS } from './models.js';
import { giveBuff } from './buffs.js';

const P = new THREE.Vector3();
const TYPES = ['bone', 'fish', 'catnip', 'toy', 'seven', 'bell', 'cherry', 'magnet'];
const RANDOM = 3; // the rest never turn up by accident
const LIFETIME = 24;
const MAX = 5;

const modelPool = Object.fromEntries(TYPES.map((t) => [t, []]));

export function createPickups(m) {
  const items = [];
  let toyT = 5;

  function remove(i) {
    const it = items[i];
    it.model.group.removeFromParent();
    modelPool[it.type].push(it.model);
    items.splice(i, 1);
  }

  function spawn(type, x, z, fromY = 110, gold = false) {
    if (items.length >= MAX) remove(0);
    const kind = TYPES.includes(type) ? type : TYPES[Math.floor(m.rng() * RANDOM)];
    const model = modelPool[kind].pop() || makePickup(kind);
    const it = { type: kind, model, pos: new THREE.Vector3(x, fromY, z), age: 0, falling: true, taken: false, gold };
    model.group.position.copy(it.pos);
    model.group.visible = true;
    model.group.scale.setScalar(gold ? 1.25 : 1);
    model.chute.visible = fromY > 40;
    m.scene.add(model.group);
    items.push(it);
    return it;
  }

  /** Drop one from the sky somewhere open near the action. */
  function airdrop(type) {
    let cx = 0, cz = 0, n = 0;
    for (const f of m.fighters) if (f.alive) { cx += f.pos.x; cz += f.pos.z; n++; }
    if (n) { cx /= n; cz /= n; }
    let x = cx, z = cz;
    for (let tries = 0; tries < 14; tries++) {
      x = Math.max(-200, Math.min(200, cx + (m.rng() - 0.5) * 170));
      z = Math.max(-200, Math.min(200, cz + (m.rng() - 0.5) * 170));
      P.set(x, m.city.groundHeight(x, z) + 1, z);
      if (!m.city.collideCircle(P, 6, 5)) break;
    }
    return spawn(type, x, z);
  }

  function take(it, f) {
    it.taken = true;
    const color = PICKUP_COLORS[it.type];
    P.set(f.pos.x, f.pos.y + f.height + 6, f.pos.z);
    if (it.type === 'bone') {
      f.heal(it.gold ? 0.5 : 0.22);
      m.fx.text(P, '+HEALTH', { color, size: 1.5 });
      m.audio.sfx('heal', { pan: m.pan(f.pos) });
    } else if (it.type === 'fish') {
      f.energy = Math.min(1, f.energy + (it.gold ? 1 : 0.7));
      m.fx.text(P, '+ENERGY', { color, size: 1.5 });
      m.audio.sfx('pickup', { pan: m.pan(f.pos) });
    } else if (it.type === 'toy') {
      f.heal(0.03);
      f.energy = Math.min(1, f.energy + 0.3);
      if (f.id === 'shiloh') {
        // hers now
        f.toyT = 9;
        f.model.carryToy = true;
        f.addRage(0.18);
      }
      m.fx.text(P, f.id === 'shiloh' ? 'MINE!' : '+TOY', { color, size: 1.5 });
      m.audio.sfx('squeak', { pan: m.pan(f.pos) });
    } else if (it.type !== 'catnip') {
      m.fx.text(P, giveBuff(f, it.type, it.gold), { color, size: it.gold ? 2 : 1.6 });
      m.audio.sfx('rage', { pan: m.pan(f.pos), volume: 0.45, pitch: 1.3 });
    } else {
      f.addRage(it.gold ? 1 : 0.55);
      m.fx.text(P, '+RAGE', { color, size: 1.5 });
      m.audio.sfx('pickup', { pan: m.pan(f.pos), pitch: 0.8 });
    }
    m.fx.sparks(it.pos, null, color, 22);
    m.fx.shockwave(it.pos, { radius: 16, color, duration: 0.35 });
  }

  return {
    items,
    spawn,
    airdrop,
    /** The vacuum drags loose snacks toward itself. */
    attract(f, range, dt) {
      for (const it of items) {
        const dx = f.pos.x - it.pos.x, dz = f.pos.z - it.pos.z;
        const d = Math.hypot(dx, dz) || 1;
        if (d > range) continue;
        it.pos.x += (dx / d) * 45 * dt;
        it.pos.z += (dz / d) * 45 * dt;
      }
    },
    update(dt) {
      // toys rain down for Shiloh, and she runs faster with one in her mouth
      const shiloh = m.fighters.find((f) => f.id === 'shiloh' && f.alive);
      if (shiloh) {
        toyT -= dt;
        if (toyT <= 0) {
          toyT = 13 + m.rng() * 4;
          if (!items.some((it) => it.type === 'toy') && items.length < MAX) {
            const a = m.rng() * Math.PI * 2, r = 34 + m.rng() * 26;
            spawn('toy', Math.max(-200, Math.min(200, shiloh.pos.x + Math.cos(a) * r)), Math.max(-200, Math.min(200, shiloh.pos.z + Math.sin(a) * r)));
          }
        }
        for (const f of m.fighters) {
          if (!(f.toyT > 0)) continue;
          f.toyT -= dt;
          if (f.toyT <= 0) f.model.carryToy = false;
        }
      }
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i];
        it.age += dt;
        const floor = m.city.supportHeight(it.pos.x, it.pos.z, 2, it.pos.y + 1) + 4.5;
        if (it.pos.y > floor) {
          it.pos.y = Math.max(floor, it.pos.y - (it.model.chute.visible ? 30 : 55) * dt);
          it.falling = it.pos.y > floor;
        } else {
          it.pos.y = floor;
          it.falling = false;
        }
        const model = it.model;
        if (!it.falling) model.chute.visible = false;
        model.group.position.copy(it.pos);
        // Bone and fish sway while showing their side to the lens, so they are never edge-on; catnip spins.
        if (it.type === 'catnip') model.item.rotation.y += dt * 2.1;
        else model.item.rotation.y = m.cameraDir.yaw + Math.sin(it.age * 2.4) * 0.65;
        model.item.position.y = it.falling ? 0 : Math.sin(it.age * 3) * 0.8;
        model.item.rotation.z = it.type === 'catnip' ? 0 : 0.2;
        model.ring.position.y = -4.1;
        const pulse = 14 + Math.sin(it.age * 5) * 1.4;
        model.ring.scale.set(pulse, 1, pulse);
        model.column.position.y = -4;
        model.group.visible = it.age < LIFETIME - 4 || Math.floor(it.age * 8) % 2 === 0;

        let gone = it.age > LIFETIME;
        if (!gone) {
          for (const f of m.fighters) {
            if (!f.alive || f.state === 'down' || f.state === 'launched' || f.state === 'grabbed') continue;
            if (Math.hypot(f.pos.x - it.pos.x, f.pos.z - it.pos.z) > f.radius + 4.5) continue;
            if (it.pos.y < f.pos.y - 6 || it.pos.y > f.pos.y + f.height + 2) continue;
            take(it, f);
            gone = true;
            break;
          }
        }
        if (gone) remove(i);
      }
    },
    clear() {
      for (let i = items.length - 1; i >= 0; i--) remove(i);
    },
  };
}
