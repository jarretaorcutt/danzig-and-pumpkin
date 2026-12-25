// CPU opponents. A brain writes the same command structure a player's controls produce, so the
// CPU obeys every rule a human does. Difficulty changes reaction time, patience and wind-ups.
import * as THREE from 'three';
import { emptyCommand } from './fighter.js';
import { HIT_T } from '../core/constants.js';
import { TUNING } from './moves.js';
import { wrapAngle, yawOf } from '../core/math.js';

const P = new THREE.Vector3();
const D = new THREE.Vector3();

export const PROFILES = {
  easy: {
    react: 0.48, block: 0.1, combo: 0.25, heavy: 0.14, grab: 0.07, special: 0.18, ultimate: 0.35,
    rest: [1.15, 2.4], dodge: 0.08, windup: 1.5, climb: 0.025, pickup: 0.35, pressGap: 0.3, dashIn: 0.1, damage: 0.55,
  },
  normal: {
    react: 0.3, block: 0.22, combo: 0.55, heavy: 0.19, grab: 0.11, special: 0.32, ultimate: 0.65,
    rest: [0.75, 1.65], dodge: 0.2, windup: 1.26, climb: 0.05, pickup: 0.6, pressGap: 0.24, dashIn: 0.22, damage: 0.7,
  },
  hard: {
    react: 0.15, block: 0.55, combo: 0.92, heavy: 0.22, grab: 0.18, special: 0.55, ultimate: 0.95,
    rest: [0.18, 0.7], dodge: 0.5, windup: 1.0, climb: 0.08, pickup: 0.9, pressGap: 0.18, dashIn: 0.4, damage: 1.0,
  },
};

export function createBrain(m, f, difficulty = 'normal') {
  const p = PROFILES[difficulty] || PROFILES.normal;
  const rng = m.rng;
  const cmd = emptyCommand();
  const between = (r) => r[0] + rng() * (r[1] - r[0]);

  let target = null;
  let think = rng() * p.react;
  let rest = 0.6 + rng() * 0.6;
  let presses = 0;
  let pressIn = 0;
  let blockT = 0;
  let blockDelay = -1;
  let evadeT = 0, evadeX = 0, evadeZ = 0;
  let stuckT = 0;
  let strafe = rng() < 0.5 ? -1 : 1;
  let strafeT = 0;
  let goal = null; // pickup or tank being fetched
  let goalT = 0;
  let climbT = 0;
  let plan = null, planT = 0; // a wall being walked to, to climb
  let mash = 0;
  const seen = new WeakMap(); // attacker -> clock of the attack already judged

  function chooseTarget() {
    let best = null, bestScore = Infinity;
    for (const e of m.fighters) {
      if (e === f || e.team === f.team || !e.alive) continue;
      const d = Math.hypot(e.pos.x - f.pos.x, e.pos.z - f.pos.z);
      let score = d * (0.6 + 0.4 * (e.hp / e.maxHp)) + rng() * 30;
      if (e === target) score -= 35;
      if (e.state === 'down') score += 60;
      if (score < bestScore) { bestScore = score; best = e; }
    }
    target = best;
  }

  function moveDir(x, z, mag = 1) {
    const len = Math.hypot(x, z);
    if (len < 1e-3) return;
    cmd.mx = (x / len) * mag;
    cmd.mz = (z / len) * mag;
  }

  /** Watch for incoming danger and decide whether to guard or get out of the way. */
  function defend() {
    for (const e of m.fighters) {
      if (e === f || e.team === f.team || !e.alive) continue;
      const attacking = (e.state === 'attack' && !e.struck) || e.state === 'special' || e.state === 'ultimate' || e.state === 'airAttack';
      if (!attacking) continue;
      const startedAt = e.clock - e.t;
      if (Math.abs((seen.get(e) ?? -99) - startedAt) < 0.01) continue;
      const dx = e.pos.x - f.pos.x, dz = e.pos.z - f.pos.z;
      const d = Math.hypot(dx, dz);
      const facingUs = Math.abs(wrapAngle(yawOf(-dx, -dz) - e.yaw)) < 1.0;
      if (e.state === 'attack' || e.state === 'airAttack') {
        if (d > f.radius + e.radius + 26 || !facingUs) continue;
        seen.set(e, startedAt);
        const slow = e.move && e.move.knockdown;
        if (rng() < p.block * (slow ? 1.5 : 1)) {
          const untilHit = e.state === 'attack' ? e.moveDur * HIT_T - e.t : 0.3;
          // Too slow a reaction means the guard arrives late, just like a person.
          if (p.react * 0.7 < untilHit + 0.08) blockDelay = Math.max(0, p.react * 0.6);
        }
      } else if (d < 190 && facingUs && e.t < 0.9) {
        seen.set(e, startedAt);
        if (rng() < p.dodge) {
          if (rng() < 0.5) {
            evadeT = 0.7;
            const side = rng() < 0.5 ? 1 : -1;
            evadeX = (dz / (d || 1)) * side;
            evadeZ = (-dx / (d || 1)) * side;
            cmd.dash = true;
          } else blockDelay = p.react;
        }
      }
    }
    for (const shot of m.projectiles.live) {
      if (shot.team === f.team || !shot.hit) continue;
      const dx = shot.pos.x - f.pos.x, dz = shot.pos.z - f.pos.z;
      if (dx * dx + dz * dz > 900 || shot.age > p.react + 0.3) continue;
      if (blockT <= 0 && blockDelay < 0 && rng() < p.block * 0.12) blockDelay = 0.05;
    }
  }

  function findGoal() {
    if (goal && (goal.taken || goal.alive === false || goalT <= 0)) goal = null;
    if (goal) return;
    const hurt = f.hp < f.maxHp * 0.65;
    let best = null, bd = Infinity;
    for (const it of m.pickups.items) {
      const d = Math.hypot(it.pos.x - f.pos.x, it.pos.z - f.pos.z);
      const want = it.type === 'bone' ? (hurt ? 150 : 25) : it.type === 'fish' ? (f.energy < 0.4 ? 80 : 30) : it.type === 'toy' ? (f.id === 'shiloh' ? 170 : 40) : 90;
      if (it.pos.y < f.pos.y + f.height && d < want && d < bd) { bd = d; best = it; }
    }
    if (best && rng() < p.pickup) { goal = best; goalT = 4; return; }
    for (const u of m.military.units) {
      if (u.kind === 'tank' && Math.hypot(u.pos.x - f.pos.x, u.pos.z - f.pos.z) < 45 && rng() < 0.2) { goal = u; goalT = 3; return; }
    }
  }

  function wantsUltimate(gap) {
    if (!f.raging) return false;
    const type = f.def.ultimate.type;
    if (type === 'nova') return gap < 48;
    if (type === 'charge') return gap < 130;
    if (type === 'avalanche') return gap < 70;
    return gap < 170;
  }

  return {
    windup: p.windup,
    damage: p.damage,
    get target() { return target; },
    update(dt) {
      cmd.mx = cmd.mz = cmd.rx = cmd.ry = 0;
      cmd.block = false;
      cmd.light = cmd.heavy = cmd.grab = cmd.jump = cmd.dash = cmd.special = cmd.ultimate = false;
      if (!f.alive) return cmd;

      think -= dt;
      rest -= dt;
      pressIn -= dt;
      goalT -= dt;
      strafeT -= dt;
      const decide = think <= 0;
      if (decide) think = p.react * (0.8 + rng() * 0.5);
      if (!target || !target.alive || (decide && rng() < 0.2)) chooseTarget();
      const state = f.state;

      if (state === 'grabbed' || state === 'down') {
        mash -= dt;
        if (mash <= 0) {
          mash = 0.1 + p.react * 0.5;
          cmd.light = true;
        }
        return cmd;
      }
      if (!target) {
        if (m.mode !== 'attract') return cmd;
        return cmd;
      }

      const dx = target.pos.x - f.pos.x, dz = target.pos.z - f.pos.z;
      const d = Math.hypot(dx, dz) || 1;
      const gap = d - f.radius - target.radius;
      const reach = 9 * f.reachMul;
      const above = target.pos.y - f.pos.y;

      if (state === 'climb' || state === 'climbPunch') {
        climbT += dt;
        cmd.ry = 1;
        if (state === 'climb') {
          if ((climbT > 0.9 && gap < 70) || climbT > 3.5) cmd.jump = true;
          else if (decide && rng() < 0.3) cmd.light = true;
        }
        return cmd;
      }
      if (state === 'vault') return cmd;
      if (state === 'grabbing') {
        if (decide && f.t > 0.3) {
          if (f.pummels < 3 && rng() < p.combo) cmd.light = true;
          else cmd.grab = true;
          moveDir(-f.pos.x * 0.2 + dx, -f.pos.z * 0.2 + dz, 0.4);
        }
        return cmd;
      }
      if (state === 'carry') {
        moveDir(dx, dz, gap > 75 ? 1 : 0.3);
        if (gap < 85 && f.t > 0.45 && decide) cmd.light = true;
        return cmd;
      }
      if (state === 'ultimate' || state === 'special') {
        moveDir(dx, dz);
        return cmd;
      }

      defend();
      if (blockDelay >= 0) {
        blockDelay -= dt;
        if (blockDelay < 0) blockT = 0.35 + rng() * 0.35;
      }
      if (blockT > 0) {
        blockT -= dt;
        cmd.block = true;
        moveDir(dx, dz, 0.35);
        return cmd;
      }
      if (evadeT > 0) {
        evadeT -= dt;
        moveDir(evadeX, evadeZ);
        return cmd;
      }

      // Finish a combo string that is already under way.
      if (presses > 0) {
        if (gap > reach + 14) presses = 0;
        else {
          moveDir(dx, dz, 0.3);
          if (pressIn <= 0) {
            presses--;
            pressIn = p.pressGap;
            cmd.light = true;
          }
          return cmd;
        }
      }

      if (decide) {
        if (wantsUltimate(gap) && rng() < p.ultimate) { cmd.ultimate = true; return cmd; }
        const range = f.def.special.type === 'sonic' ? 65 : f.def.special.type === 'vacuum' ? 80 : f.def.special.type === 'pounce' ? 105 : f.def.special.type === 'kiss' ? 95 : 140;
        if (f.energy >= TUNING.specialCost && gap > 14 && gap < range && Math.abs(above) < 30 && rest <= 0.4 && rng() < p.special) {
          cmd.special = true;
          moveDir(dx, dz, 0.3);
          rest = between(p.rest) * 0.8;
          return cmd;
        }
        findGoal();
      }

      if (goal) {
        const gx = goal.pos.x - f.pos.x, gz = goal.pos.z - f.pos.z;
        const gd = Math.hypot(gx, gz);
        moveDir(gx, gz);
        if (goal.kind === 'tank' && gd < f.radius + 10) { cmd.grab = true; goal = null; }
        unstick(dt, gx, gz);
        return cmd;
      }

      if (climbT > 0 && f.grounded) climbT = 0;
      if (plan) {
        planT -= dt;
        // Walk up to the face, then hop on. Give up if the fight comes closer.
        const out = (f.pos.x - plan.x) * plan.nx + (f.pos.z - plan.z) * plan.nz;
        moveDir(-plan.nx, -plan.nz);
        if (out < f.radius + 6 && f.grounded) cmd.jump = true;
        if (planT <= 0 || gap < 24) plan = null;
        return cmd;
      }

      // Stranded up on a roof while the fight is in the street: hop down to it.
      if (above < -f.height * 0.6 && f.grounded) {
        moveDir(dx, dz);
        if (decide) cmd.jump = true;
        return cmd;
      }
      const sameLevel = above < f.height * 0.55;
      if (gap <= reach && sameLevel) {
        const faceOff = Math.abs(wrapAngle(yawOf(dx, dz) - f.yaw));
        if (faceOff > 0.5) moveDir(dx, dz, 0.3);
        if (rest <= 0 && decide && target.state !== 'down' && target.state !== 'getup') {
          const roll = rng();
          rest = between(p.rest);
          if ((target.blocking && roll < 0.65) || roll < p.grab) cmd.grab = true;
          else if (roll < p.grab + p.heavy) cmd.heavy = true;
          else {
            cmd.light = true;
            presses = rng() < p.combo ? 2 : rng() < 0.5 ? 1 : 0;
            pressIn = p.pressGap;
          }
          moveDir(dx, dz, 0.3);
        } else if (rest > 0.35) {
          // Waiting for an opening: circle and give a little ground.
          if (strafeT <= 0) { strafeT = 0.7 + rng(); strafe = rng() < 0.5 ? -1 : 1; }
          moveDir(dz * strafe - dx * 0.25, -dx * strafe - dz * 0.25, 0.45);
        }
        return cmd;
      }

      // Close the distance.
      const lazy = difficulty === 'easy' && rest > 0.8 && gap < 45;
      moveDir(dx, dz, lazy ? 0.45 : 1);
      if (rest > 1.2 && gap < 30) moveDir(dz * strafe, -dx * strafe, 0.5);
      if (decide && rest <= 0.3) {
        if (gap > 14 && gap < 55 && rng() < p.dashIn && f.dashCd <= 0) cmd.dash = true;
        else if (gap > 8 && gap < 45 && rng() < p.dashIn * 0.5) cmd.jump = true;
      }
      if (f.state === 'dash' && gap < 20) cmd.light = true;
      if (state === 'free' && !f.grounded && gap < 26 && f.vel.y < 25) cmd.light = true;
      if (!sameLevel && gap < 40 && f.grounded && decide) cmd.jump = true;
      // Now and then, scramble up something to close a long gap. Never to hide.
      if (decide && f.grounded && gap > 48 && f.pos.y < 4 && rng() < p.climb * 2) tryClimbPlan(dx / d, dz / d);
      unstick(dt, dx, dz);
      return cmd;
    },
  };

  function tryClimbPlan(x, z) {
    // Look ahead first, then to either side.
    for (const turn of [0, 1.57, -1.57]) {
      D.set(x * Math.cos(turn) + z * Math.sin(turn), 0, z * Math.cos(turn) - x * Math.sin(turn));
      const wall = m.city.findClimbable(f.pos, D, 55);
      if (!wall || wall.topY < f.height * 0.8) continue;
      plan = wall;
      planT = 2.2;
      return;
    }
  }

  /** Pushing against a building and going nowhere: smash it, or hop over. */
  function unstick(dt, x, z) {
    const speed = Math.hypot(f.vel.x, f.vel.z);
    if (f.state === 'free' && f.grounded && speed < 14 && (cmd.mx || cmd.mz)) stuckT += dt;
    else stuckT = Math.max(0, stuckT - dt * 2);
    P.set(f.pos.x + f.vel.x * 0.2, f.pos.y, f.pos.z + f.vel.z * 0.2);
    if (stuckT > 0.35) {
      stuckT = 0;
      const roll = rng();
      if (roll < 0.45) cmd.heavy = true;
      else if (roll < 0.8) cmd.jump = true;
      else {
        // Walk around it.
        evadeT = 0.9;
        const side = rng() < 0.5 ? 1 : -1;
        const d = Math.hypot(x, z) || 1;
        evadeX = (z / d) * side + (x / d) * 0.3;
        evadeZ = (-x / d) * side + (z / d) * 0.3;
      }
    }
  }
}
