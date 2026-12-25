// One monster: physics, the action state machine, input buffering, climbing, grabbing and carrying.
import * as THREE from 'three';
import { createMonster } from '../monsters/index.js';
import { rosterById } from '../monsters/roster.js';
import { ARENA_HALF, GRAVITY, HIT_T, RELEASE_T } from '../core/constants.js';
import { clamp, clamp01, dampAngle, turnToward, wrapAngle, yawOf, lerp, smooth } from '../core/math.js';
import { MOVES, TUNING } from './moves.js';
import { clearBuffs, soak, tickBuffs } from './buffs.js';
import { applyHit, strikeArc, strikeRadius, isEnemy, targetable, inArc } from './combat.js';
import { createSpecial, createUltimate } from './powers.js';

const V = new THREE.Vector3();
const W = new THREE.Vector3();
const DIR = new THREE.Vector3();
const PREV = new THREE.Vector3();

const PRIORITY = { ultimate: 6, special: 5, grab: 4, heavy: 3, jump: 2, dash: 2, light: 1 };
const EDGES = ['light', 'heavy', 'grab', 'jump', 'dash', 'special', 'ultimate'];
const BOWL = { dmg: 46, kb: 70, lift: 32, stun: 0.5, hitstop: 0.08, shake: 2, knockdown: true, sfx: 'heavy', heavyFx: true };
const THROW_HIT = { dmg: 112, kb: 0, lift: 0, stun: 0.6, hitstop: 0.1, shake: 2, sfx: 'throw', unblockable: true };
const GUARD_RISE = 0.18, GUARD_FADE = 0.35; // seconds the get-up glow takes to come and go
const PUMMEL = { dmg: 22, hitstop: 0.05, shake: 0.8 };

export function emptyCommand() {
  return {
    mx: 0, mz: 0, rx: 0, ry: 0, block: false,
    light: false, heavy: false, grab: false, jump: false, dash: false, special: false, ultimate: false,
  };
}

export class Fighter {
  constructor(m, { slot, id, control = 'cpu', team = slot, variant = 0, hpMul = 1, powerScale = 1, scale = 1, costume = null }) {
    this.m = m;
    this.slot = slot;
    this.id = id;
    this.def = rosterById(id);
    this.control = control;
    this.human = control === 'p1' || control === 'p2';
    this.inputSlot = control === 'p2' ? 1 : 0;
    this.team = team;
    this.variant = variant;
    this.powerScale = powerScale;
    this.model = createMonster(id, { variant, quality: m.quality, costume });
    this.model.root.scale.setScalar(scale);
    this.scale = scale;
    this.height = this.def.height * scale;
    this.radius = this.def.radius * scale;
    const s = this.def.stats;
    this.speedMul = s.speed;
    this.weight = s.weight * scale;
    this.jumpMul = s.jump;
    this.reachMul = s.reach * scale;
    this.maxHp = Math.round(s.hp * hpMul);
    this.impactColor = this.def.special.color;
    m.scene.add(this.model.root);

    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.hitSet = new Set();
    this.cmd = emptyCommand();
    this.modelState = { speed: 0, vy: 0, grounded: true, real: 0 };
    this.stats = { dealt: 0, hits: 0, maxCombo: 0, buildings: 0, throws: 0, ultimates: 0 };
    this.wins = 0;
    this.yaw = 0;
    this.hp = this.maxHp;
    this.energy = 0.35;
    this.rage = 0;
    this.raging = false;
    this.rageAura = null;
    this.removed = false;
    this.state = 'free';
    this.brain = null;
    this.reset();
  }

  /** Full round reset. */
  reset(spawn, faceTarget) {
    clearBuffs(this);
    this.exit(this.state, 'free');
    this.setRaging(false);
    this.state = 'free';
    this.t = 0;
    this.clock = 0;
    if (spawn) this.pos.copy(spawn);
    this.vel.set(0, 0, 0);
    if (faceTarget) this.yaw = yawOf(faceTarget.x - this.pos.x, faceTarget.z - this.pos.z);
    this.pos.y = this.m.city.supportHeight(this.pos.x, this.pos.z, this.radius * 0.6, this.pos.y + 1);
    this.hp = this.maxHp;
    this.energy = 0.35;
    this.rage = 0;
    this.grounded = true;
    this.invuln = 0;
    this.guarded = false; // immune because of a knockdown, not just a dash
    this.guard = 0;
    this.guardEnding = false;
    this.blockStun = 0;
    this.blocking = false;
    this.dashCd = 0;
    this.climbCd = 0;
    this.combo = 0;
    this.comboT = 0;
    this.juggle = 0;
    this.jitter = 0;
    this.escape = 0;
    this.smashT = 0;
    this.crashed = 0;
    this.thrown = false;
    this.victim = null;
    this.grabber = null;
    this.carried = null;
    this.action = null;
    this.wall = null;
    this.move = null;
    this.target = null;
    this.moveDur = 1;
    this.struck = false;
    this.connected = false;
    this.lastAttacker = null;
    this.removed = false;
    this.koTime = 0;
    this.buffered = null;
    this.bufferedAt = -10;
    this.stepPhase = 0;
    this.stun = 0;
    this.model.root.visible = true;
    this.model.setGuard(0);
    this.play('idle', undefined, 0);
    this.syncModel(0);
  }

  dispose() {
    clearBuffs(this);
    this.exit(this.state, 'free');
    this.setRaging(false);
    this.model.dispose();
    this.model.root.removeFromParent();
  }

  get alive() { return this.hp > 0 && !this.removed; }
  get actionName() { return this.state === 'attack' && this.move ? this.move.name : this.state; }

  powerMul() { return this.def.stats.power * this.powerScale * (this.raging ? 1.12 : 1) * (this.powerT > 0 ? 2 : 1); }

  play(anim, duration, fade = 0.1) {
    this.model.play(anim, duration ? { duration, fade } : { fade });
  }

  socket(name, out = V) {
    this.model.root.position.copy(this.pos);
    this.model.root.rotation.y = this.yaw;
    this.model.root.updateMatrixWorld(true);
    return this.model.getSocket(name, out);
  }

  // ---- input --------------------------------------------------------------------------------------
  /** Called once per frame with fresh intent. Presses are buffered so early inputs are not lost. */
  command(c) {
    const own = this.cmd;
    own.mx = c.mx; own.mz = c.mz; own.rx = c.rx; own.ry = c.ry; own.block = c.block;
    let best = null;
    let presses = 0;
    for (const k of EDGES) {
      own[k] = c[k];
      if (!c[k]) continue;
      presses++;
      if (!best || PRIORITY[k] > PRIORITY[best]) best = k;
    }
    if (best) {
      // A stronger buffered action is not overwritten by mashing a weaker one in the same window.
      if (!this.buffered || PRIORITY[best] >= PRIORITY[this.buffered] || this.clock - this.bufferedAt > 0.09) {
        this.buffered = best;
        this.bufferedAt = this.clock;
      }
      if (this.state === 'grabbed') this.escape += presses;
      if (this.state === 'down') this.escape += presses;
    }
  }

  peek() {
    // The big buttons are remembered longer, so pressing one while being hit still pays off.
    const keep = this.buffered === 'ultimate' ? 0.75 : this.buffered === 'special' ? 0.4 : TUNING.bufferTime;
    if (this.buffered && this.clock - this.bufferedAt > keep) this.buffered = null;
    return this.buffered;
  }
  eat() { this.buffered = null; }

  // ---- state plumbing -----------------------------------------------------------------------------
  setState(next) {
    if (this.state !== next) this.exit(this.state, next);
    this.state = next;
    this.t = 0;
    this.blocking = next === 'block';
  }

  exit(prev, next) {
    if (prev === 'grabbing' && next !== 'throwing') this.releaseVictim();
    if (prev === 'throwing' && this.victim) this.releaseVictim();
    if ((prev === 'carry' || prev === 'carryThrow') && next !== 'carry' && next !== 'carryThrow') this.dropCarried();
    if ((prev === 'special' || prev === 'ultimate') && this.action) {
      const a = this.action;
      this.action = null;
      a.end();
    }
  }

  releaseVictim() {
    const v = this.victim;
    this.victim = null;
    if (v && v.state === 'grabbed') {
      v.grabber = null;
      v.setState('free');
      v.grounded = false;
      v.invuln = 0.35;
    }
  }

  dropCarried() {
    const item = this.carried;
    this.carried = null;
    if (item) this.m.projectiles.drop(item, this);
  }

  // ---- queries ------------------------------------------------------------------------------------
  nearestEnemy(range = Infinity, cone = Math.PI * 2, yaw = this.yaw, includeUnits = false) {
    let best = null, bestScore = Infinity;
    const test = (e, radius, far = 1) => {
      const dx = e.pos.x - this.pos.x, dz = e.pos.z - this.pos.z;
      const d = Math.hypot(dx, dz);
      if (d - radius > range) return;
      const off = Math.abs(wrapAngle(yawOf(dx, dz) - yaw));
      if (off > cone / 2 && d > this.radius + radius + 3) return;
      const score = d * (1 + off * 0.5) * far;
      if (score < bestScore) { bestScore = score; best = e; }
    };
    for (const f of this.m.fighters) if (isEnemy(this, f) && f.alive && f.state !== 'down') test(f, f.radius);
    if (includeUnits) for (const u of this.m.military.units) if (u.alive && !u.minor) test(u, u.radius, u.kind === 'patrol' ? 1.5 : 1);
    return best;
  }

  faceEntity(e) {
    if (e) this.yaw = yawOf(e.pos.x - this.pos.x, e.pos.z - this.pos.z);
  }

  inputYaw() {
    const c = this.cmd;
    return Math.hypot(c.mx, c.mz) > 0.3 ? yawOf(c.mx, c.mz) : this.yaw;
  }

  /** Aim assist: when an attack starts, turn to the enemy the player is most plausibly aiming at. */
  assist(range, cone = 3.6) {
    const t = this.nearestEnemy(range, cone, this.inputYaw(), true);
    if (t) this.faceEntity(t);
    else this.yaw = this.inputYaw();
    return t;
  }

  // ---- damage -------------------------------------------------------------------------------------
  takeDamage(amount, attacker, blocked) {
    amount = soak(this, amount);
    if (this.m.mode === 'attract') amount = Math.min(amount, Math.max(0, this.hp - this.maxHp * 0.4));
    else amount = Math.min(amount, this.hp);
    if (this.hpFloor) amount = Math.min(amount, Math.max(0, this.hp - this.hpFloor)); // a boss with something still to show
    this.hp -= amount;
    if (this.hp < 0.5) this.hp = 0;
    this.lastAttacker = attacker;
    this.addRage(amount * TUNING.rageFromTaken * (blocked ? 0.5 : 1));
    this.energy = clamp01(this.energy + amount / 2600);
    if (attacker) {
      // Meters are earned with claws: big attacks do not pay for the next one.
      const powered = attacker.state === 'special' || attacker.state === 'ultimate';
      if (!powered) {
        attacker.addRage(amount * TUNING.rageFromDealt);
        attacker.energy = clamp01(attacker.energy + amount / 1700);
      }
      attacker.stats.dealt += amount;
    }
    if (!blocked) this.model.hurt();
    return amount;
  }

  addRage(v) {
    if (this.raging || this.hp <= 0) return;
    this.rage = clamp01(this.rage + v);
    if (this.rage >= 0.999) this.setRaging(true);
  }

  setRaging(on) {
    if (on === this.raging) return;
    this.raging = on;
    this.model.setRage(on);
    if (on) {
      this.rage = 1;
      this.rageAura = this.m.fx.aura(this.model.root, { color: this.def.ultimate.color, height: this.def.height, radius: this.def.radius });
      this.m.audio.sfx('rage', { pan: this.m.pan(this.pos) });
      if (this.human && this.clock - (this.rageCalledAt ?? -99) > 6) {
        this.rageCalledAt = this.clock;
        this.m.ui.popup(`${this.def.name}: RAGE! ${this.def.ultimate.name.toUpperCase()} READY`);
      }
    } else {
      this.rage = 0;
      this.rageAura?.stop();
      this.rageAura = null;
    }
  }

  heal(fraction) {
    this.hp = Math.min(this.maxHp, this.hp + this.maxHp * fraction);
  }

  registerHit(damage) {
    this.combo = this.comboT > 0 ? this.combo + 1 : 1;
    this.comboT = 1.25;
    this.stats.hits++;
    if (this.combo > this.stats.maxCombo) this.stats.maxCombo = this.combo;
  }

  /** Physical response to a landed hit. `dir` points from attacker to us. */
  react(hit, dir, attacker) {
    const dead = this.hp <= 0 && this.m.mode !== 'attract';
    const weight = this.weight;
    // Military small arms only flinch a monster that is not busy doing something.
    if (!dead && hit.soft && this.state !== 'free' && this.state !== 'block') return;
    // Super armour: ultimates shrug everything off, specials shrug off jabs.
    if (!dead && this.state === 'ultimate') return;
    if (!dead && this.state === 'special' && !hit.knockdown) return;
    if (this.state === 'grabbed') {
      if (!dead && !hit.knockdown) return;
      const g = this.grabber;
      if (g && g.victim === this) { g.victim = null; g.setState('free'); }
      this.grabber = null;
    }
    const airborne = !this.grounded || this.state === 'climb' || this.state === 'climbPunch' || this.state === 'launched';
    if (this.state === 'climb' || this.state === 'climbPunch') this.climbCd = 1;
    if (dead || hit.knockdown || airborne || hit.kb > 68) {
      if (this.state === 'launched') this.juggle++;
      else this.juggle = 0;
      this.setState('launched');
      const k = (dead ? 1.35 : 1) / weight;
      const speed = Math.max(hit.kb, dead ? 95 : 34) * k;
      this.vel.set(dir.x * speed, Math.max(hit.lift, dead ? 48 : 26) / Math.sqrt(weight), dir.z * speed);
      this.grounded = false;
      this.pos.y += 0.3;
      this.bounces = 0;
      this.crashed = 0;
      this.thrown = false;
      this.smashT = 0;
      this.escape = 0;
      this.hitSet.clear();
      if (attacker) this.hitSet.add(attacker);
      this.yaw = yawOf(-dir.x, -dir.z);
      this.play('knockdown', 0.55, 0.06);
    } else {
      this.setState('hit');
      this.stun = hit.stun;
      this.vel.x = (dir.x * hit.kb) / weight;
      this.vel.z = (dir.z * hit.kb) / weight;
      this.yaw = dampAngle(this.yaw, yawOf(-dir.x, -dir.z), 30, 0.1);
      this.play(hit.dmg > 55 ? 'hitHeavy' : 'hitLight', Math.max(0.25, hit.stun), 0.04);
    }
  }

  // ---- actions ------------------------------------------------------------------------------------
  /** Try to begin the buffered action from a neutral ground state. */
  tryAction() {
    const want = this.peek();
    if (!want) return false;
    switch (want) {
      case 'ultimate':
        this.eat();
        if (this.raging) { this.startUltimate(); return true; }
        return false;
      case 'special':
        this.eat();
        if (this.energy >= TUNING.specialCost) { this.startSpecial(); return true; }
        if (this.human) this.m.ui.popup('NOT ENOUGH ENERGY');
        return false;
      case 'grab': this.eat(); this.startGrab(); return true;
      case 'heavy': this.eat(); this.startMove('heavy'); return true;
      case 'light': this.eat(); this.startMove('light1'); return true;
      case 'jump': this.eat(); this.startJump(); return true;
      case 'dash':
        if (this.dashCd > 0) return false;
        this.eat(); this.startDash(); return true;
      default: return false;
    }
  }

  startMove(name) {
    const mv = MOVES[name];
    this.setState('attack');
    this.move = mv;
    this.hitSet.clear();
    this.struck = false;
    this.connected = false;
    this.target = this.assist(this.radius + mv.reach + (name === 'dashAttack' ? 45 : 30));
    let dur = mv.dur;
    // CPU tells: slower wind-ups on the dangerous moves so people can react.
    if (!this.human && mv.knockdown && this.brain) {
      dur *= this.brain.windup;
      if (name === 'heavy') this.model.flash(0xffffff, 0.16);
    }
    this.moveDur = dur;
    this.play(mv.anim, dur, 0.06);
    if (mv.windup) this.m.audio.sfx('whoosh', { pan: this.m.pan(this.pos), pitch: 0.7 });
    else this.m.audio.sfx('whoosh', { pan: this.m.pan(this.pos), volume: 0.5, pitch: 1.1 + Math.random() * 0.2 });
  }

  startJump() {
    this.setState('jumpStart');
    this.play('jumpStart', 0.09, 0.05);
  }

  leaveGround(vy) {
    this.vel.y = vy;
    this.grounded = false;
    this.pos.y += 0.2;
  }

  startDash() {
    const yaw = this.inputYaw();
    this.yaw = yaw;
    this.setState('dash');
    this.dashCd = TUNING.dashCooldown;
    this.invuln = Math.max(this.invuln, TUNING.dashInvuln);
    this.dashX = Math.sin(yaw);
    this.dashZ = Math.cos(yaw);
    this.play('run', undefined, 0.06);
    this.m.audio.sfx('whoosh', { pan: this.m.pan(this.pos), pitch: 0.85 });
    if (this.grounded) this.m.fx.dust(this.pos, 1.6);
  }

  startAirAttack() {
    this.setState('airAttack');
    this.hitSet.clear();
    this.struck = false;
    this.dived = false;
    this.airStartY = this.pos.y;
    this.target = this.assist(70, 4.2);
    this.play('airAttack', MOVES.airAttack.dur, 0.06);
    this.vel.y = Math.max(this.vel.y, 14);
    this.m.audio.sfx('whoosh', { pan: this.m.pan(this.pos) });
  }

  startGrab() {
    this.setState('grab');
    this.struck = false;
    this.target = this.assist(this.radius + 24);
    this.play('grab', 0.46, 0.06);
    this.m.audio.sfx('whoosh', { pan: this.m.pan(this.pos), pitch: 1.25, volume: 0.6 });
  }

  startSpecial() {
    if (this.freeSpecials > 0) this.freeSpecials--;
    else this.energy = clamp01(this.energy - TUNING.specialCost);
    this.setState('special');
    this.action = createSpecial(this);
  }

  startUltimate() {
    this.setRaging(false);
    this.stats.ultimates++;
    this.setState('ultimate');
    this.action = createUltimate(this);
    this.m.superFreeze(this);
  }

  taunt() {
    if (this.state !== 'free' || !this.grounded) return;
    this.setState('taunt');
    this.play('taunt', 1.3);
    this.m.audio.sfx(`roar_${this.id}`, { pan: this.m.pan(this.pos) });
  }

  /** Cinematic pose controlled by the match (intros, victory, defeat). */
  cine(anim, duration) {
    this.setState('cine');
    this.vel.x = this.vel.z = 0;
    this.play(anim, duration, 0.16);
  }

  // ---- climbing -----------------------------------------------------------------------------------
  tryClimb(dirX, dirZ) {
    if (this.climbCd > 0 || this.scale > 1.05) return false;
    const len = Math.hypot(dirX, dirZ);
    if (len < 0.35) return false;
    DIR.set(dirX / len, 0, dirZ / len);
    const w = this.m.city.findClimbable(this.pos, DIR, this.radius + 6);
    if (!w || w.topY - this.pos.y < this.height * 0.45) return false;
    const tx = -w.nz, tz = w.nx;
    let side = (this.pos.x - w.x) * tx + (this.pos.z - w.z) * tz;
    if (!this.wallAt(w, side)) side = 0;
    this.wall = w;
    this.wallSide = side;
    this.setState('climb');
    this.vel.set(0, 0, 0);
    this.grounded = false;
    this.yaw = yawOf(-w.nx, -w.nz);
    this.play('climb', undefined, 0.12);
    this.m.audio.sfx('grab', { pan: this.m.pan(this.pos), pitch: 0.8 });
    V.set(w.x + tx * side, this.pos.y + this.height * 0.6, w.z + tz * side);
    this.m.fx.dust(V, 1.2);
    return true;
  }

  wallAt(w, side) {
    const tx = -w.nz, tz = w.nx;
    W.set(w.x + tx * side + w.nx * (this.radius * 0.85), this.pos.y, w.z + tz * side + w.nz * (this.radius * 0.85));
    DIR.set(-w.nx, 0, -w.nz);
    const hit = this.m.city.findClimbable(W, DIR, this.radius + 4);
    return !!hit && hit.id === w.id;
  }

  rideDown() {
    const w = this.wall;
    this.wall = null;
    this.climbCd = 1.2;
    this.setState('free');
    this.grounded = false;
    this.vel.set(w ? w.nx * 16 : 0, -8, w ? w.nz * 16 : 0);
    this.play('air');
    this.m.shake(2.6, 0.6);
    if (this.human) this.m.ui.popup('TIMBER!');
  }

  // ---- state updates ------------------------------------------------------------------------------
  s_free(dt) {
    if (!this.grounded) {
      this.airControl(dt);
      const want = this.peek();
      if (want === 'light' || want === 'heavy') { this.eat(); this.startAirAttack(); return; }
      if (want === 'jump' && this.hopsLeft > 0 && this.t > 0.12) {
        // boing: springy pets can jump again in mid-air
        this.eat();
        this.hopsLeft--;
        this.vel.y = Math.sqrt(2 * GRAVITY * TUNING.jumpHeight * this.jumpMul) * 0.86;
        this.m.audio.sfx('boing', { pan: this.m.pan(this.pos), pitch: 1.3 - this.hopsLeft * 0.15 });
        this.m.fx.shockwave(this.pos, { radius: 14, color: this.impactColor, duration: 0.3 });
        return;
      }
      if (this.tryClimb(this.cmd.mx, this.cmd.mz)) return;
      if (this.model.anim !== 'air' && this.t > 0.05) this.play('air');
      return;
    }
    if (this.tryAction()) return;
    if (this.cmd.block) { this.setState('block'); this.play('block', undefined, 0.07); return; }
    this.locomote(dt, 1);
    const sp = Math.hypot(this.vel.x, this.vel.z);
    const anim = sp > TUNING.walk * this.speedMul * 1.15 ? 'run' : sp > 3 ? 'walk' : 'idle';
    if (this.model.anim !== anim) this.play(anim, undefined, 0.14);
  }

  locomote(dt, factor) {
    const c = this.cmd;
    const mag = Math.hypot(c.mx, c.mz);
    let speed = 0;
    if (mag > 0.15) speed = (mag < 0.62 ? TUNING.walk : TUNING.run) * this.speedMul * factor * (this.toyT > 0 ? 1.15 : 1);
    const tx = mag > 0.15 ? (c.mx / mag) * speed : 0;
    const tz = mag > 0.15 ? (c.mz / mag) * speed : 0;
    const rate = (speed > 0 ? TUNING.accel : TUNING.decel) * dt;
    const dx = tx - this.vel.x, dz = tz - this.vel.z;
    const d = Math.hypot(dx, dz);
    if (d <= rate || d < 1e-4) { this.vel.x = tx; this.vel.z = tz; }
    else { this.vel.x += (dx / d) * rate; this.vel.z += (dz / d) * rate; }
    if (mag > 0.15) this.yaw = turnToward(this.yaw, yawOf(c.mx, c.mz), (this.def.spin || 15) * dt);
  }

  airControl(dt) {
    const c = this.cmd;
    const mag = Math.hypot(c.mx, c.mz);
    if (mag < 0.15) return;
    const max = TUNING.run * this.speedMul * 0.95;
    this.vel.x += (c.mx / mag) * TUNING.airAccel * dt;
    this.vel.z += (c.mz / mag) * TUNING.airAccel * dt;
    const sp = Math.hypot(this.vel.x, this.vel.z);
    if (sp > max) { this.vel.x *= max / sp; this.vel.z *= max / sp; }
    this.yaw = turnToward(this.yaw, yawOf(c.mx, c.mz), 9 * dt);
  }

  brake(dt, rate = 420) {
    const sp = Math.hypot(this.vel.x, this.vel.z);
    if (sp <= rate * dt) { this.vel.x = this.vel.z = 0; return; }
    const k = (sp - rate * dt) / sp;
    this.vel.x *= k;
    this.vel.z *= k;
  }

  s_jumpStart(dt) {
    if (this.t < 0.075) return;
    const vy = Math.sqrt(2 * GRAVITY * TUNING.jumpHeight * this.jumpMul);
    const c = this.cmd;
    const mag = Math.hypot(c.mx, c.mz);
    if (mag > 0.2) {
      const sp = TUNING.run * this.speedMul * 0.85;
      this.vel.x = (c.mx / mag) * sp;
      this.vel.z = (c.mz / mag) * sp;
    }
    this.setState('free');
    this.leaveGround(vy);
    this.play('air', undefined, 0.08);
    this.hopsLeft = this.def.hops ? 2 : 0;
    this.m.audio.sfx(this.def.hops ? 'boing' : 'jump', { pan: this.m.pan(this.pos) });
    this.m.fx.dust(this.pos, 1.8);
  }

  s_land(dt) {
    this.brake(dt, 300);
    if (this.t > 0.1 && this.tryAction()) return;
    if (this.t >= this.landTime) this.setState('free');
  }

  s_attack(dt) {
    const mv = this.move;
    const u = this.t / this.moveDur;
    const t = this.target;
    if (u < HIT_T + 0.05) {
      // Lunge toward the target but never through it.
      let gap = 1e9;
      if (t && t.pos) gap = Math.hypot(t.pos.x - this.pos.x, t.pos.z - this.pos.z) - this.radius - t.radius;
      const go = gap > 1.5 && mv.lunge > 0 ? Math.min(mv.lunge, gap * 9) : 0;
      const free = !t && u > 0.15;
      const sp = free ? mv.lunge * 0.45 : go;
      this.vel.x = Math.sin(this.yaw) * sp;
      this.vel.z = Math.cos(this.yaw) * sp;
    } else {
      this.brake(dt, mv.name === 'dashAttack' ? 190 : 340);
    }

    if (!this.struck && u >= HIT_T) {
      this.struck = true;
      this.strike(mv);
    } else if (this.struck && mv.active && this.t < HIT_T * this.moveDur + mv.active) {
      strikeArc(this.m, this, mv, mv.reach * this.reachMul, mv.arc, this.hitSet);
    }

    if (this.struck && u >= mv.cancel) {
      const want = this.peek();
      if (want === 'light' && mv.next) { this.eat(); this.startMove(mv.next); return; }
      if (want === 'heavy' && (mv.name === 'light1' || mv.name === 'light2')) { this.eat(); this.startMove('heavy'); return; }
      if ((want === 'special' && this.energy >= TUNING.specialCost) || (want === 'ultimate' && this.raging) || want === 'grab') {
        if (mv.name !== 'heavy' && this.tryAction()) return;
      }
      if (want === 'dash' && this.dashCd <= 0) { this.eat(); this.startDash(); return; }
      if (want === 'jump' && this.connected) { this.eat(); this.startJump(); return; }
    }
    if (u >= 1) this.setState('free');
  }

  strike(mv) {
    const m = this.m;
    const reach = mv.reach * this.reachMul;
    const n = strikeArc(m, this, mv, reach, mv.arc, this.hitSet);
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    V.set(this.pos.x + fx * (this.radius + reach * 0.55), this.pos.y + this.height * 0.45, this.pos.z + fz * (this.radius + reach * 0.55));
    DIR.set(fx, 0, fz);
    const r = m.damageCity(this, V, mv.cityR * this.scale, mv.cityPower * this.powerMul(), DIR);
    if (r && r.blocks > 0 && n === 0) {
      m.stop(mv.hitstop * 0.6);
      m.shake(mv.shake * 0.8, 0.22);
      m.audio.sfx('crumble', { pan: m.pan(V) });
      this.connected = true;
    }
    if (mv.name === 'heavy' && this.grounded) {
      V.set(this.pos.x + fx * (this.radius + 7), this.pos.y + 0.5, this.pos.z + fz * (this.radius + 7));
      m.fx.shockwave(V, { radius: 18 * this.scale, color: 0xffe2b0, duration: 0.3 });
      m.fx.dust(V, 2);
      m.shake(1.4, 0.2);
    }
  }

  s_dash(dt) {
    const fast = this.t < TUNING.dashTime;
    const sp = TUNING.dashSpeed * this.speedMul * (fast ? 1 : 0.42);
    this.vel.x = this.dashX * sp;
    this.vel.z = this.dashZ * sp;
    if (!this.grounded) this.vel.y = Math.max(this.vel.y, -8);
    const want = this.peek();
    if (this.t > 0.05) {
      if ((want === 'light' || want === 'heavy') && this.grounded) { this.eat(); this.startMove('dashAttack'); return; }
      if (want === 'grab' && this.grounded) { this.eat(); this.startGrab(); return; }
    }
    if (want === 'jump' && this.grounded) { this.eat(); this.startJump(); return; }
    if (this.t >= TUNING.dashTime + 0.06) this.setState('free');
  }

  s_airAttack() {
    const t = this.target;
    if (this.t < 0.13) {
      this.vel.y = Math.max(this.vel.y, -4);
      if (t && t.pos) {
        const dx = t.pos.x - this.pos.x, dz = t.pos.z - this.pos.z;
        const d = Math.hypot(dx, dz);
        const sp = clamp(d * 4, 0, 90);
        this.vel.x = (dx / (d || 1)) * sp;
        this.vel.z = (dz / (d || 1)) * sp;
        this.yaw = yawOf(dx, dz);
      }
    } else if (!this.dived) {
      this.dived = true;
      this.vel.y = -100;
    } else {
      strikeArc(this.m, this, MOVES.airAttack, MOVES.airAttack.reach * this.reachMul, MOVES.airAttack.arc, this.hitSet);
    }
    if (this.grounded && this.t > 0.2) this.slam(0);
    if (this.t > 2.5) this.setState('free');
  }

  slam(impact) {
    const m = this.m;
    const fall = Math.max(0, (this.airStartY ?? this.pos.y) - this.pos.y);
    const big = 1 + Math.min(0.7, fall / 70);
    V.set(this.pos.x, this.pos.y + 2, this.pos.z);
    strikeRadius(m, this, V, (13 + this.radius) * big, MOVES.slam, this.hitSet);
    m.damageCity(this, V, 22 * big, 120 * this.powerMul(), null);
    m.fx.shockwave(V, { radius: (22 + this.radius) * big, color: 0xfff0c0, duration: 0.45 });
    m.fx.dust(V, 3 * big);
    m.fx.debris(V, { count: 16, size: 1, speed: 1.1 });
    m.shake(3.4 * big, 0.4);
    m.stop(0.07);
    m.audio.sfx('land', { pan: m.pan(V) });
    m.audio.sfx('heavy', { pan: m.pan(V), pitch: 0.6 });
    this.setState('land');
    this.landTime = 0.3;
    this.vel.x *= 0.2;
    this.vel.z *= 0.2;
    this.play('land', 0.3, 0.05);
  }

  s_block(dt) {
    this.brake(dt, 260);
    this.blockStun = Math.max(0, this.blockStun - dt);
    const e = this.nearestEnemy(90);
    if (Math.hypot(this.cmd.mx, this.cmd.mz) > 0.3) this.yaw = turnToward(this.yaw, yawOf(this.cmd.mx, this.cmd.mz), 8 * dt);
    else if (e) this.yaw = turnToward(this.yaw, yawOf(e.pos.x - this.pos.x, e.pos.z - this.pos.z), 8 * dt);
    if (this.blockStun > 0) return;
    const want = this.peek();
    if (want && want !== 'block' && this.tryAction()) return;
    if (!this.cmd.block && this.t > 0.12) this.setState('free');
    if (!this.grounded) this.setState('free');
  }

  s_hit(dt) {
    this.brake(dt, 190);
    if (this.t >= this.stun) this.setState('free');
  }

  s_launched(dt) {
    const m = this.m;
    const sp = Math.hypot(this.vel.x, this.vel.z);
    this.smashT -= dt;
    if (sp > 34) {
      const nx = this.vel.x / sp, nz = this.vel.z / sp;
      if (this.smashT <= 0) {
        this.smashT = 0.045;
        V.set(this.pos.x + nx * this.radius * 0.6, this.pos.y + this.height * 0.45, this.pos.z + nz * this.radius * 0.6);
        DIR.set(nx, 0, nz);
        const r = m.damageCity(this.lastAttacker, V, this.radius + 6, this.thrown ? 130 : 95, DIR);
        if (r && r.blocks > 0) {
          this.vel.x *= 0.9;
          this.vel.z *= 0.9;
          m.shake(1.8, 0.2);
          m.fx.dust(V, 2.4);
          if (this.crashed < 2) {
            this.crashed++;
            this.takeDamage(this.thrown ? 26 : 16, this.lastAttacker, false);
            m.audio.sfx('crumble', { pan: m.pan(V) });
            m.stop(0.05);
          }
        }
      }
      for (const f of m.fighters) {
        if (f === this || this.hitSet.has(f) || !targetable(f)) continue;
        if (this.lastAttacker && !isEnemy(this.lastAttacker, f)) continue;
        const d = Math.hypot(f.pos.x - this.pos.x, f.pos.z - this.pos.z);
        if (d > (f.radius + this.radius) * 0.95 || Math.abs(f.pos.y - this.pos.y) > f.height * 0.8) continue;
        this.hitSet.add(f);
        applyHit(m, this.lastAttacker, f, BOWL, nx, nz);
      }
      for (const u of m.military.units) {
        if (!u.alive || Math.hypot(u.pos.x - this.pos.x, u.pos.z - this.pos.z) > u.radius + this.radius) continue;
        if (Math.abs(u.pos.y - this.pos.y - this.height / 2) > this.height) continue;
        m.military.damage(u, 90, this.lastAttacker);
      }
    }
    if (this.grounded && this.t > 0.15) this.hitGround(0);
    if (this.t > 5) this.hitGround(0);
  }

  hitGround(impact) {
    const m = this.m;
    if (impact > 46 && this.bounces < 1) {
      this.bounces++;
      this.vel.y = impact * 0.3;
      this.grounded = false;
      this.pos.y += 0.2;
      this.vel.x *= 0.65;
      this.vel.z *= 0.65;
      m.fx.dust(this.pos, 3);
      m.fx.debris(this.pos, { count: 10, size: 0.9, speed: 0.8 });
      m.shake(2.2, 0.26);
      m.audio.sfx('land', { pan: m.pan(this.pos) });
      V.set(this.pos.x, this.pos.y + 2, this.pos.z);
      m.damageCity(this.lastAttacker, V, this.radius + 7, 70, null);
      return;
    }
    this.thrown = false;
    this.setState(this.hp <= 0 && m.mode !== 'attract' ? 'ko' : 'down');
    this.escape = 0;
    m.fx.dust(this.pos, 2.2);
    m.audio.sfx('land', { pan: m.pan(this.pos), volume: 0.7 });
    if (this.state === 'ko') {
      this.koTime = 0;
      this.play('defeat', 1.1, 0.14);
    }
  }

  s_down(dt) {
    this.brake(dt, 160);
    if (!this.grounded) return;
    if (this.t >= (this.escape > 2 ? 0.45 : 0.8)) {
      this.setState('getup');
      this.play('getup', 0.55, 0.08);
    }
  }

  s_getup(dt) {
    this.brake(dt);
    if (this.t >= 0.55) {
      this.setState('free');
      this.invuln = Math.max(this.invuln, 1.0); // a comeback in Rampage brings more of its own
      this.juggle = 0;
    }
  }

  s_ko(dt) {
    this.brake(dt, 130);
    this.koTime += dt;
  }

  s_grab(dt) {
    this.brake(dt, 260);
    const u = this.t / 0.46;
    if (u < HIT_T && this.target?.pos) {
      const t = this.target;
      const gap = Math.hypot(t.pos.x - this.pos.x, t.pos.z - this.pos.z) - this.radius - t.radius;
      const sp = gap > 0 ? Math.min(60, gap * 9) : 0;
      this.vel.x = Math.sin(this.yaw) * sp;
      this.vel.z = Math.cos(this.yaw) * sp;
    }
    if (!this.struck && u >= HIT_T) {
      this.struck = true;
      if (this.connectGrab()) return;
    }
    if (u >= 1) this.setState('free');
  }

  connectGrab() {
    const m = this.m;
    const reach = 8 * this.reachMul;
    for (const f of m.fighters) {
      if (!isEnemy(this, f) || !targetable(f) || f.state === 'launched' || f.state === 'grabbed' || f.state === 'ultimate') continue;
      if (!inArc(this, f.pos.x, f.pos.y, f.pos.z, f.radius, f.height, reach, 2.4)) continue;
      if (Math.abs(f.pos.y - this.pos.y) > this.height * 0.4) continue;
      f.setState('grabbed');
      f.grabber = this;
      f.escape = 0;
      f.vel.set(0, 0, 0);
      f.wall = null;
      f.play('hitHeavy', 0.6, 0.08);
      this.victim = f;
      this.setState('grabbing');
      this.pummels = 0;
      this.pummelCd = 0.2;
      this.play('grabHold', undefined, 0.1);
      m.audio.sfx('grab', { pan: m.pan(this.pos) });
      m.stop(0.07);
      m.shake(1, 0.16);
      return true;
    }
    for (const u of m.military.units) {
      if (!u.alive || !u.grab) continue;
      if (!inArc(this, u.pos.x, u.pos.y - u.height / 2, u.pos.z, u.radius, u.height, reach + 4, 2.8)) continue;
      this.startCarry(m.military.take(u));
      return true;
    }
    V.set(this.pos.x + Math.sin(this.yaw) * this.radius, this.pos.y + 3, this.pos.z + Math.cos(this.yaw) * this.radius);
    const prop = m.city.pickup(V, this.radius + 10);
    if (prop) {
      this.startCarry({ kind: 'prop', object: prop.object, prop, damage: prop.damage || 90, mass: prop.mass || 1 });
      return true;
    }
    return false;
  }

  startCarry(item) {
    this.carried = item;
    this.m.scene.add(item.object);
    const box = new THREE.Box3().setFromObject(item.object);
    item.half = item.hold || clamp((box.max.y - box.min.y) / 2 || 3, 1.5, 9);
    this.setState('carry');
    this.play('carryIdle', undefined, 0.16);
    this.m.audio.sfx('grab', { pan: this.m.pan(this.pos), pitch: 0.75 });
    this.placeCarried();
  }

  placeCarried() {
    const item = this.carried;
    if (!item) return;
    this.socket('carry', V);
    item.object.position.set(V.x, V.y + item.half * 0.7, V.z);
    item.object.rotation.set(0, this.yaw + Math.PI / 2, 0);
  }

  s_carry(dt) {
    if (!this.grounded) return;
    this.locomote(dt, 0.78);
    const anim = Math.hypot(this.vel.x, this.vel.z) > 3 ? 'carryWalk' : 'carryIdle';
    if (this.model.anim !== anim) this.play(anim, undefined, 0.14);
    const want = this.peek();
    if (this.t > 0.18 && (want === 'light' || want === 'heavy' || want === 'grab' || want === 'special')) {
      this.eat();
      this.setState('carryThrow');
      this.struck = false;
      this.target = this.assist(170, 2.4);
      this.play('carryThrow', 0.55, 0.07);
    }
    if (this.t > 9) this.setState('free');
  }

  s_carryThrow(dt) {
    this.brake(dt, 260);
    if (!this.struck && this.t >= 0.55 * RELEASE_T) {
      this.struck = true;
      const item = this.carried;
      this.carried = null;
      if (item) {
        this.m.projectiles.throwItem(item, this, this.target);
        this.stats.throws++;
        this.m.audio.sfx('throw', { pan: this.m.pan(this.pos) });
      }
    }
    if (this.t >= 0.55) this.setState('free');
  }

  holdVictim() {
    const v = this.victim;
    if (!v) return;
    this.socket('grab', V);
    const floor = this.m.city.supportHeight(V.x, V.z, 2, this.pos.y + 2);
    v.pos.set(V.x, Math.max(floor, V.y - v.height * 0.55), V.z);
    v.yaw = this.yaw + Math.PI;
    v.vel.set(0, 0, 0);
    v.grounded = false;
  }

  s_grabbing(dt) {
    const m = this.m;
    const v = this.victim;
    this.brake(dt, 320);
    if (!v || v.state !== 'grabbed') { this.victim = null; this.setState('free'); return; }
    this.yaw = turnToward(this.yaw, this.inputYaw(), 5 * dt);
    this.pummelCd -= dt;
    if (v.escape >= 11 && this.t > 0.4) {
      DIR.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      this.releaseVictim();
      this.vel.set(-DIR.x * 40, 0, -DIR.z * 40);
      v.vel.set(DIR.x * 40, 0, DIR.z * 40);
      this.setState('hit');
      this.stun = 0.35;
      this.play('hitLight', 0.35);
      if (v.human) m.ui.popup('BROKE FREE!');
      return;
    }
    const want = this.peek();
    if (want === 'light' && this.pummels < 4 && this.pummelCd <= 0 && this.t > 0.14) {
      this.eat();
      this.pummels++;
      this.pummelCd = 0.24;
      v.takeDamage(PUMMEL.dmg * this.powerMul(), this, false);
      v.jitter = 0.12;
      v.socket('chest', V);
      m.fx.impact(V, { heavy: false, color: this.impactColor });
      m.audio.sfx('punch', { pan: m.pan(V), pitch: 1.2 });
      m.stop(PUMMEL.hitstop);
      m.shake(PUMMEL.shake, 0.14);
      m.damageNumber(v, this, PUMMEL.dmg * this.powerMul(), false);
      if (v.human) m.ui.damageFlash(v.slot);
      this.registerHit(PUMMEL.dmg);
      if (v.hp <= 0) { this.beginThrow(); return; }
      return;
    }
    if (this.t > 0.16 && (want === 'grab' || want === 'heavy' || want === 'jump' || want === 'dash') || this.t > 1.7) {
      this.eat();
      this.beginThrow();
    }
  }

  beginThrow() {
    this.yaw = this.inputYaw();
    // Nudge the throw toward another enemy if one is roughly that way (bowling!).
    for (const f of this.m.fighters) {
      if (!isEnemy(this, f) || f === this.victim || !f.alive) continue;
      const a = wrapAngle(yawOf(f.pos.x - this.pos.x, f.pos.z - this.pos.z) - this.yaw);
      if (Math.abs(a) < 0.55) this.yaw += a;
    }
    this.setState('throwing');
    this.struck = false;
    this.play('throw', 0.62, 0.08);
  }

  s_throwing(dt) {
    const m = this.m;
    this.brake(dt, 320);
    if (!this.struck && this.t >= 0.62 * RELEASE_T) {
      this.struck = true;
      const v = this.victim;
      this.victim = null;
      if (v && v.state === 'grabbed') {
        v.grabber = null;
        const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
        v.pos.y = Math.max(v.pos.y, this.pos.y + this.height * 0.18);
        v.takeDamage(THROW_HIT.dmg * this.powerMul(), this, false);
        v.juggle = 1;
        v.setState('launched');
        const speed = 150 / Math.sqrt(v.weight);
        v.vel.set(fx * speed, 44, fz * speed);
        v.grounded = false;
        v.thrown = true;
        v.bounces = 0;
        v.crashed = 0;
        v.smashT = 0;
        v.lastAttacker = this;
        v.hitSet.clear();
        v.hitSet.add(this);
        v.yaw = yawOf(-fx, -fz);
        v.play('knockdown', 0.5, 0.05);
        m.audio.sfx('throw', { pan: m.pan(this.pos) });
        m.shake(2.2, 0.25);
        m.stop(0.06);
        m.damageNumber(v, this, THROW_HIT.dmg * this.powerMul(), true);
        this.registerHit(THROW_HIT.dmg);
        this.stats.throws++;
        if (v.human) { m.ui.damageFlash(v.slot); m.rumble(v, 1, 260); }
      }
    }
    if (this.t >= 0.62) this.setState('free');
  }

  s_grabbed() {
    if (!this.grabber || this.grabber.victim !== this) {
      this.grabber = null;
      this.setState('free');
      this.grounded = false;
    }
  }

  s_special(dt) {
    if (!this.action || this.action.update(dt)) this.setState('free');
  }

  s_ultimate(dt) {
    if (!this.action || this.action.update(dt)) {
      this.setState('free');
      this.invuln = Math.max(this.invuln, 0.3);
    }
  }

  s_taunt(dt) {
    this.brake(dt);
    if (this.t > 0.35 && (this.peek() || Math.hypot(this.cmd.mx, this.cmd.mz) > 0.3)) this.setState('free');
    if (this.t > 1.35) this.setState('free');
  }

  s_cine(dt) { this.brake(dt); }

  s_climb(dt) {
    const m = this.m;
    const w = this.wall;
    if (!w || !m.city.isStanding(w.id)) { this.rideDown(); return; }
    const c = this.cmd;
    const into = -(c.mx * w.nx + c.mz * w.nz);
    let up = Math.abs(c.ry) > 0.25 ? c.ry : into > 0.35 ? 1 : into < -0.6 ? -1 : 0;
    const tx = -w.nz, tz = w.nx;
    let side = c.mx * tx + c.mz * tz;
    if (Math.abs(side) < 0.4 || Math.abs(up) > 0.5) side = 0;
    if (side) {
      const next = this.wallSide + side * 24 * dt;
      if (this.wallAt(w, next)) this.wallSide = next;
    }
    this.pos.y += up * TUNING.climbSpeed * this.speedMul * dt;
    const d = this.radius * 0.82;
    const gx = w.x + tx * this.wallSide + w.nx * d, gz = w.z + tz * this.wallSide + w.nz * d;
    const k = 1 - Math.exp(-18 * dt);
    this.pos.x = lerp(this.pos.x, gx, k);
    this.pos.z = lerp(this.pos.z, gz, k);
    this.yaw = dampAngle(this.yaw, yawOf(-w.nx, -w.nz), 16, dt);
    this.vel.set(0, 0, 0);
    this.climbMoving = up !== 0 || side !== 0;

    const ground = m.city.groundHeight(this.pos.x, this.pos.z);
    if (up < 0 && this.pos.y <= ground + 0.5) {
      this.pos.y = ground;
      this.wall = null;
      this.climbCd = 0.5;
      this.setState('free');
      this.grounded = true;
      return;
    }
    if (this.pos.y < ground) this.pos.y = ground;
    if (this.pos.y + this.height * 0.5 >= w.topY) {
      if (up > 0) { this.startVault(); return; }
      this.pos.y = w.topY - this.height * 0.5;
    }

    const want = this.peek();
    if (want === 'light' || want === 'heavy' || want === 'grab') {
      this.eat();
      this.setState('climbPunch');
      this.struck = false;
      this.heavyPunch = want === 'heavy';
      this.hitSet.clear();
      this.play('climbPunch', 0.42, 0.06);
      this.punchSide = -(this.punchSide || 1);
      return;
    }
    if (want === 'jump' || want === 'dash') { this.eat(); this.leap(); return; }
    if (this.model.anim !== 'climb') this.play('climb', undefined, 0.1);
  }

  s_climbPunch(dt) {
    const m = this.m;
    const w = this.wall;
    if (!w || !m.city.isStanding(w.id)) { this.rideDown(); return; }
    if (!this.struck && this.t >= 0.42 * HIT_T) {
      this.struck = true;
      const tx = -w.nz, tz = w.nx;
      const s = this.punchSide * this.radius * 0.45;
      V.set(this.pos.x - w.nx * this.radius + tx * s, this.pos.y + this.height * 0.68, this.pos.z - w.nz * this.radius + tz * s);
      DIR.set(-w.nx, 0, -w.nz);
      const r = m.damageCity(this, V, this.heavyPunch ? 13 : 10, (this.heavyPunch ? 105 : 62) * this.powerMul(), DIR);
      strikeRadius(m, this, V, 9, MOVES.light3, this.hitSet);
      m.fx.impact(V, { heavy: true, color: 0xffd9a0 });
      m.fx.debris(V, { count: 9, size: 1, speed: 0.9 });
      m.audio.sfx('heavy', { pan: m.pan(V), pitch: 0.85 });
      if (r && r.blocks) m.audio.sfx('crumble', { pan: m.pan(V) });
      m.shake(this.heavyPunch ? 2 : 1.3, 0.22);
      m.stop(0.05);
      if (!m.city.isStanding(w.id)) { this.rideDown(); return; }
    }
    if (this.t >= 0.42) { this.setState('climb'); this.play('climb', undefined, 0.08); }
  }

  leap() {
    const w = this.wall;
    this.wall = null;
    this.climbCd = 0.7;
    this.setState('free');
    let dx = w.nx, dz = w.nz, sp = 46;
    const e = this.nearestEnemy(150);
    if (e) {
      const ex = e.pos.x - this.pos.x, ez = e.pos.z - this.pos.z;
      const d = Math.hypot(ex, ez) || 1;
      // Only pounce if the enemy is not behind the wall.
      if ((ex * w.nx + ez * w.nz) / d > -0.2) { dx = ex / d; dz = ez / d; sp = clamp(d * 0.85, 40, 80); }
    }
    this.yaw = yawOf(dx, dz);
    this.pos.x += w.nx * 1.5;
    this.pos.z += w.nz * 1.5;
    this.vel.set(dx * sp, 46, dz * sp);
    this.grounded = false;
    this.play('air', undefined, 0.08);
    this.m.audio.sfx('jump', { pan: this.m.pan(this.pos) });
  }

  startVault() {
    const w = this.wall;
    const tx = -w.nz, tz = w.nx;
    this.vaultFrom = this.vaultFrom || new THREE.Vector3();
    this.vaultTo = this.vaultTo || new THREE.Vector3();
    this.vaultFrom.copy(this.pos);
    const x = w.x + tx * this.wallSide - w.nx * (this.radius + 1);
    const z = w.z + tz * this.wallSide - w.nz * (this.radius + 1);
    this.vaultTo.set(x, this.m.city.supportHeight(x, z, this.radius * 0.6, w.topY), z);
    this.wall = null;
    this.setState('vault');
    this.play('jumpStart', 0.14, 0.08);
  }

  s_vault() {
    const u = clamp01(this.t / 0.34);
    this.pos.lerpVectors(this.vaultFrom, this.vaultTo, smooth(u));
    this.pos.y += Math.sin(u * Math.PI) * 7;
    this.vel.set(0, 0, 0);
    if (u > 0.3 && this.model.anim !== 'air') this.play('air', undefined, 0.1);
    if (u >= 1) {
      this.setState('land');
      this.grounded = true;
      this.landTime = 0.14;
      this.climbCd = 0.5;
      this.play('land', 0.16, 0.05);
      this.m.fx.dust(this.pos, 1.6);
      this.m.audio.sfx('land', { pan: this.m.pan(this.pos), volume: 0.6 });
      this.m.shake(0.8, 0.15);
    }
  }

  // ---- per-step update ----------------------------------------------------------------------------
  update(dt) {
    this.clock += dt;
    this.t += dt;
    this.tickTimers(dt);
    this[`s_${this.state}`](dt);
    this.physics(dt);
  }

  tickTimers(dt) {
    tickBuffs(this, dt);
    if (this.invuln > 0) this.invuln -= dt;
    if (this.dashCd > 0) this.dashCd -= dt;
    if (this.climbCd > 0) this.climbCd -= dt;
    if (this.comboT > 0) {
      this.comboT -= dt;
      if (this.comboT <= 0) this.combo = 0;
    }
    if (this.hp > 0 && this.state !== 'special' && this.state !== 'ultimate') {
      this.energy = clamp01(this.energy + TUNING.energyRegen * dt);
    }
  }

  physics(dt) {
    const s = this.state;
    if (s === 'grabbed' || s === 'climb' || s === 'climbPunch' || s === 'vault') return;
    const m = this.m;
    const city = m.city;
    const pos = this.pos, vel = this.vel;
    PREV.copy(pos);
    if (!this.grounded) vel.y -= GRAVITY * (vel.y < 0 ? TUNING.fallGravity : 1) * dt;
    if (s === 'ultimate' && this.action?.floating) vel.y = 0;
    pos.x += vel.x * dt;
    pos.y += vel.y * dt;
    pos.z += vel.z * dt;

    const speed = Math.hypot(vel.x, vel.z);
    const smashing = (s === 'launched' && speed > 34) || (s === 'ultimate' && this.action?.charging);
    if (!smashing) {
      V.copy(pos);
      const hit = city.collideCircle(V, this.radius * 0.72, this.height);
      if (hit) {
        // Ease out rather than pop, in case we stopped inside something we were smashing through.
        const dx = V.x - pos.x, dz = V.z - pos.z;
        const d = Math.hypot(dx, dz);
        const step = d > 3 ? Math.max(3, d * 0.2) / d : 1;
        pos.x += dx * step;
        pos.z += dz * step;
        if ((s === 'dash' || (s === 'attack' && this.move?.name === 'dashAttack')) && !this.dashSmashed) {
          this.dashSmashed = true;
          W.set(pos.x + Math.sin(this.yaw) * this.radius, pos.y + this.height * 0.4, pos.z + Math.cos(this.yaw) * this.radius);
          const r = m.damageCity(this, W, 11, 65 * this.powerMul(), null);
          if (r && r.blocks) { m.shake(1.8, 0.2); m.audio.sfx('crumble', { pan: m.pan(W) }); }
        }
        this.blockedByWall = true;
      }
    }
    if (s !== 'dash' && s !== 'attack') this.dashSmashed = false;

    const limit = ARENA_HALF - this.radius;
    const b = city.bounds;
    const minX = Math.max(-limit, b.minX + this.radius), maxX = Math.min(limit, b.maxX - this.radius);
    const minZ = Math.max(-limit, b.minZ + this.radius), maxZ = Math.min(limit, b.maxZ - this.radius);
    if (pos.x < minX || pos.x > maxX) {
      pos.x = clamp(pos.x, minX, maxX);
      this.edgeHit(speed);
      vel.x *= s === 'launched' ? -0.45 : 0;
    }
    if (pos.z < minZ || pos.z > maxZ) {
      pos.z = clamp(pos.z, minZ, maxZ);
      this.edgeHit(speed);
      vel.z *= s === 'launched' ? -0.45 : 0;
    }

    const support = city.supportHeight(pos.x, pos.z, this.radius * 0.55, Math.max(PREV.y, pos.y));
    if (vel.y <= 0 && pos.y <= support + 0.05) {
      const impact = -vel.y;
      pos.y = support;
      vel.y = 0;
      if (!this.grounded) {
        this.grounded = true;
        this.onLand(impact);
      }
    } else if (this.grounded && vel.y <= 0 && pos.y - support < 2.6) {
      pos.y = support;
    } else {
      this.grounded = false;
    }
  }

  edgeHit(speed) {
    if (this.state !== 'launched' || speed < 50) return;
    this.m.shake(2, 0.24);
    this.m.fx.dust(this.pos, 3);
    this.m.audio.sfx('land', { pan: this.m.pan(this.pos) });
  }

  onLand(impact) {
    const m = this.m;
    switch (this.state) {
      case 'launched': this.hitGround(impact); break;
      case 'airAttack': this.slam(impact); break;
      case 'free':
      case 'carry':
        if (impact > 40) {
          const hard = impact > 85;
          m.fx.dust(this.pos, hard ? 3 : 1.8);
          m.shake(hard ? 2.6 : 1.1, hard ? 0.3 : 0.18);
          m.audio.sfx('land', { pan: m.pan(this.pos), volume: hard ? 1 : 0.7 });
          if (hard) {
            m.fx.shockwave(this.pos, { radius: 24, color: 0xfff0c0, duration: 0.35 });
            V.set(this.pos.x, this.pos.y + 2, this.pos.z);
            m.damageCity(this, V, this.radius + 8, 55, null);
          }
          if (this.state === 'free') {
            this.setState('land');
            this.landTime = hard ? 0.22 : 0.12;
            this.play('land', this.landTime + 0.04, 0.05);
          }
        }
        break;
      default: break;
    }
  }

  /** Footfalls: dust, thud and a tiny tremor in time with the run cycle. */
  footsteps(dt, speed) {
    if (!this.grounded || speed < 8 || (this.state !== 'free' && this.state !== 'carry')) return;
    this.stepPhase += dt * (speed > TUNING.walk * 1.3 ? 3.6 : 2.4);
    if (this.stepPhase >= 1) {
      this.stepPhase -= 1;
      this.stepFoot = !this.stepFoot;
      this.socket(this.stepFoot ? 'footL' : 'footR', V);
      V.y = this.pos.y + 0.4;
      this.m.fx.dust(V, speed > 35 ? 0.8 : 0.45);
      this.m.audio.sfx('step', { pan: this.m.pan(V), volume: speed > 35 ? 0.55 : 0.35, pitch: 1.1 - this.weight * 0.2 });
      if (this.human && speed > 35) this.m.shake(0.18 * this.weight, 0.1);
    }
  }

  /**
   * Show the immunity after a knockdown, straight from the rule that grants it: on from the moment the monster starts
   * to rise, steady while it holds, fading over the last GUARD_FADE seconds and gone when it can be hit again.
   */
  updateGuard(real) {
    if (this.state === 'getup') {
      if (!this.guarded) this.guardEnding = false;
      this.guarded = true;
    } else if (!(this.invuln > 0)) this.guarded = false;
    if (this.guarded) {
      const left = this.state === 'getup' ? 1 : Math.min(1, this.invuln / GUARD_FADE);
      if (left < 1) this.guardEnding = true;
      // a dash near the end adds a moment of immunity: keep the glow as it is rather than lighting it up again
      this.guard = this.guardEnding ? Math.min(this.guard, left) : Math.min(1, this.guard + real / GUARD_RISE);
    } else this.guard = this.invuln > 0 ? Math.max(0, this.guard - real / GUARD_FADE) : 0;
    this.model.setGuard(this.guard);
  }

  /** `dt` is game time; `real` is the player's time, which does not stop for hit-stop or slow down for a K.O. */
  syncModel(dt, real = dt) {
    const root = this.model.root;
    root.position.copy(this.pos);
    if (this.jitter > 0) {
      const a = Math.min(0.9, this.jitter * 8);
      root.position.x += (Math.random() - 0.5) * a * 2;
      root.position.z += (Math.random() - 0.5) * a * 2;
    }
    root.rotation.y = this.yaw;
    this.updateGuard(real);
    const ms = this.modelState;
    ms.real = real;
    ms.speed = Math.hypot(this.vel.x, this.vel.z);
    ms.vy = this.vel.y;
    ms.grounded = this.grounded;
    let animDt = dt;
    if (this.state === 'climb') {
      animDt = this.climbMoving ? dt : dt * 0.08;
      ms.speed = this.climbMoving ? TUNING.climbSpeed : 0;
    }
    this.model.update(animDt, ms);
  }
}
