// One match of any mode: sets up the city and monsters, runs the simulation, rules and cinematics.
import * as THREE from 'three';
import { createCity } from '../world/index.js';
import { rosterById, PETS, SIDEKICK } from '../monsters/roster.js';
import { cityById } from '../world/cities.js';
import { STORY } from '../core/constants.js';
import { clamp, wrapAngle, yawOf } from '../core/math.js';
import { getHiScore, submitScore } from '../core/settings.js';
import { Fighter, emptyCommand } from './fighter.js';
import { createBrain, PROFILES } from './ai.js';
import { createProjectiles } from './projectiles.js';
import { createMilitary } from './military.js';
import { createPickups } from './pickups.js';
import { createJackpot } from './jackpot.js';
import { createReboot } from './reboot.js';
import { createSlides } from './avalanche.js';
import { createNews } from './news.js';
import { createNewsChopper } from './newschopper.js';
import { dollars } from '../core/money.js';

const P = new THREE.Vector3();
const D = new THREE.Vector3();
const DIRW = { x: 0, z: 0 };
const P2 = new THREE.Vector3();
const IDLE = emptyCommand();

const RAMPAGE_TIME = 120;
const ROUND_TIME = 99;
const FFA_TIME = 180;
const MAX_ROUNDS = 5;
const MILITARY_DAMAGE = { easy: 0.6, normal: 0.85, hard: 1.15 };
const STAGE_HP = [0.68, 0.78, 0.88, 0.92, 1.5];
const STAGE_POWER = [0.86, 0.92, 1.0, 0.97, 1.06];
const WIN_LINES = {
  danzig: 'Danzig has seen enough. Nap time.',
  pumpkin: 'Pumpkin wants belly rubs. Immediately.',
  kitty: 'Kitty bows. Kitty does not mean it.',
  atreyu: 'Atreyu brings the ball back. Again. Again. Again.',
  shiloh: 'Shiloh kisses everyone goodbye and leaves with their toys.',
  kyla: 'Kyla has the couch. Kyla will always have the couch.',
  tessie: 'Tessie slips back under the surface. For now.',
  clawdius: 'The Emperor accepts your surrender.',
  yeti: 'The Yeti heads home, very pleased with himself.',
  sucktron: 'Suck-O-Tron 9000: floor is now clean.',
};

const KO_SLOW = 0.18; // slow motion at the knock-out; eases back up while the camera circles
/** An ultimate without a shot of its own: from the street, looking up. */
const HERO_SHOT = { angle: 0.55, distance: 50, low: 2.6, aim: 0.6, push: 7, pushTime: 0.8, blend: 0.16, fov: 52 };

const ATTRACT = [['danzig', 'pumpkin'], ['kitty', 'kyla'], ['shiloh', 'atreyu'], ['danzig', 'kitty'], ['pumpkin', 'shiloh'], ['atreyu', 'kyla']];
let attractTurn = 0;

export class Match {
  constructor(game, config, { seed = 1 } = {}) {
    this.game = game;
    this.config = config;
    this.mode = config.mode;
    this.difficulty = config.difficulty || game.settings.difficulty || 'normal';
    this.quality = game.settings.quality;
    this.scene = game.scene;
    this.fx = game.fx;
    this.audio = game.audio;
    this.ui = game.ui;
    this.bus = game.bus;
    this.marks = game.marks;
    this.cameraDir = game.cameraDir;
    this.camera = game.cameraDir.camera;
    this.rng = game.rng;
    this.rng.seed(seed);

    this.stage = config.stage || 0;
    this.stageDef = this.mode === 'story' ? STORY[this.stage] : null;
    this.cityId = this.stageDef ? this.stageDef.city : this.mode === 'attract' ? (config.city || 'reno') : (config.city || 'reno');
    this.night = !!(this.stageDef ? this.stageDef.night : config.night);
    this.city = config.cityInstance || createCity(this.cityId, { scene: this.scene, bus: this.bus, fx: this.fx, quality: this.quality, night: this.night });
    this.fx.setGroundHeight?.((x, z) => this.city.groundHeight(x, z));

    this.fighters = [];
    this.bodies = [];
    this.counts = { tanks: 0, helis: 0, ground: 0, bosses: 0, jackpots: 0, collapses: 0, blocks: 0 };
    this.score = 0; // rampage points, with multipliers
    this.bill = 0; // every other mode: plain points of destruction, for the damage bill
    this.destroyCombo = 0;
    this.destroyComboT = 0;
    this.maxDestroyCombo = 0;
    this.pendingScore = 0;
    this.pendingScoreT = 0;
    this.pendingScorePos = new THREE.Vector3();
    this.hiScore = getHiScore(this.cityId);
    this.militaryRate = 1;
    this.militaryDamage = MILITARY_DAMAGE[this.difficulty] || 0.85;
    this.damager = null;

    this.military = createMilitary(this);
    this.projectiles = createProjectiles(this);
    this.pickups = createPickups(this);
    this.jackpot = createJackpot(this);

    this.phase = 'setup';
    this.phaseT = 0;
    this.elapsed = 0;
    this.round = 1;
    this.roundsToWin = this.mode === 'versus' ? 2 : 1;
    this.timer = this.mode === 'versus' ? ROUND_TIME : this.mode === 'ffa' ? FFA_TIME : this.mode === 'rampage' ? RAMPAGE_TIME : null;
    this.stopT = 0;
    this.superT = 0;
    this.superF = null;
    this.timeScale = 1;
    this.dropT = 9;
    this.alertStep = 0;
    this.results = null;
    this.cameraOverride = null;
    this.winners = [];
    this.koVictim = null;
    this.landing = []; // pets on their way down in the round intro

    this.focus = [];
    this.focusPool = Array.from({ length: 6 }, () => new THREE.Vector3());
    this.cityInfo = { camera: this.camera, time: 0, focus: this.focus };
    this.cmds = [];
    this.hud = {
      mode: this.mode, cityName: cityById(this.cityId).name, timer: this.timer, round: 1,
      roundsToWin: this.roundsToWin, fighters: [], score: 0, hiScore: this.hiScore, destruction: 0,
      stage: this.mode === 'story' ? this.stage + 1 : 0, stageTotal: STORY.length,
    };

    this.unsubscribe = [
      this.bus.on('building:collapse', (e) => this.onCollapse(e)),
      this.bus.on('block:destroy', (e) => { this.counts.blocks += e?.count || 1; }),
      this.bus.on('slot:smash', (e) => this.jackpot.smash(e)),
    ];

    this.setupFighters();
    this.reboot = this.stageDef?.reboot ? createReboot(this, this.fighters[1]) : null; // Clawdius, at half health
    this.slides = createSlides(this, this.cityId === 'mountrose' || this.fighters.some((f) => f.def.ultimate.type === 'avalanche'));
    this.news = this.mode === 'attract' ? null : createNews(this, seed);
    this.chopper = this.mode === 'attract' ? null : createNewsChopper(this);
    this.cameraDir.reset(0);
    if (this.fighters.length >= 2) this.cameraDir.frame(this.fighters[0].pos, this.fighters[1].pos);
    else if (this.fighters[0]) this.cameraDir.yaw = this.fighters[0].yaw + Math.PI;
  }

  // ---- setup -----------------------------------------------------------------------------------------
  roster() {
    const c = this.config;
    const prof = PROFILES[this.difficulty] || PROFILES.normal;
    const players = (c.players || []).map((p) => ({ monster: rosterById(p.monster).id, control: p.control || 'cpu', costume: p.costume || null }));
    const anyHuman = players.some((p) => p.control !== 'cpu');
    const cpuPower = anyHuman ? prof.damage : 1;
    const out = [];
    if (this.mode === 'story') {
      const player = players[0] || { monster: 'danzig', control: 'p1' };
      const hero = PETS.includes(player.monster) ? player.monster : 'danzig';
      const foe = this.stageDef.foe;
      out.push({ id: hero, control: player.control, team: 0, costume: hero === player.monster ? player.costume : null });
      const mercy = Math.min(3, c.mercy || 0);
      out.push({
        id: foe, control: 'cpu', team: 1, hpMul: STAGE_HP[this.stage] * (1 - 0.1 * mercy), powerScale: cpuPower * STAGE_POWER[this.stage] * (1 - 0.08 * mercy),
        scale: this.stageDef.boss ? 1.2 : 1, variant: this.stageDef.boss ? 1 : 0,
      });
      if (this.stageDef.ally) out.push({ id: SIDEKICK[hero] || 'pumpkin', control: 'cpu', team: 0, hpMul: 0.85, powerScale: 0.62, ally: true });
    } else if (this.mode === 'rampage') {
      const humans = players.length ? players.slice(0, 2) : [{ monster: 'danzig', control: 'p1' }];
      for (const p of humans) out.push({ id: p.monster, control: p.control, team: 0, costume: p.costume });
    } else if (this.mode === 'attract') {
      // the title screen works its way round the family
      const [a, b] = ATTRACT[attractTurn++ % ATTRACT.length];
      out.push({ id: a, control: 'cpu', team: 0 }, { id: b, control: 'cpu', team: 1 });
    } else {
      let list = players.slice(0, 4);
      if (this.mode === 'versus') list = list.slice(0, 2);
      if (!list.length) list = [{ monster: 'danzig', control: 'p1' }];
      while (list.length < (this.mode === 'ffa' ? 3 : 2)) list.push({ monster: list.length === 1 ? 'pumpkin' : 'tessie', control: 'cpu' });
      list.forEach((p, i) => out.push({ id: p.monster, control: p.control, team: i, costume: p.costume, powerScale: p.control === 'cpu' ? cpuPower : 1 }));
    }
    // Mirror matches get an alternate coat.
    const seen = {};
    for (const o of out) {
      o.variant = o.variant ?? (seen[o.id] || 0);
      seen[o.id] = (seen[o.id] || 0) + 1;
      // monsters nobody dressed (story rivals, the title screen) pick something themselves now and then
      if (o.costume === undefined) o.costume = this.game.cpuCostume?.(o.id) ?? null;
    }
    return out;
  }

  setupFighters() {
    const list = this.roster();
    list.forEach((o, slot) => {
      const f = new Fighter(this, {
        slot, id: o.id, control: o.control, team: o.team, variant: o.variant, hpMul: o.hpMul ?? 1,
        powerScale: o.powerScale ?? 1, scale: o.scale ?? 1, costume: o.costume,
      });
      f.ally = !!o.ally;
      if (!f.human) f.brain = createBrain(this, f, this.mode === 'attract' || f.ally ? 'normal' : this.difficulty);
      this.fighters.push(f);
      this.cmds.push({ cmd: emptyCommand(), basis: null, stickX: 0, stickY: 0 });
    });
    this.placeFighters();
  }

  placeFighters() {
    const spawns = this.city.spawnPoints;
    const n = this.fighters.length;
    const order = this.mode === 'story' && n === 3 ? [0, 1, 2] : [0, 1, 2, 3];
    const c = new THREE.Vector3();
    for (let i = 0; i < n; i++) c.add(spawns[order[i] % spawns.length]);
    c.divideScalar(n);
    this.fighters.forEach((f, i) => {
      const spawn = P.copy(spawns[order[i] % spawns.length]);
      let face = n === 2 ? spawns[order[1 - i] % spawns.length] : c;
      if (n === 1) face = D.set(spawn.x, 0, spawn.z - 40);
      if (this.mode === 'story' && f.ally) spawn.copy(spawns[0]).add(D.set(0, 0, 26));
      if (this.mode === 'story' && n === 3) face = spawns[f.team === 1 ? 0 : 1];
      f.reset(spawn, face);
      f.koTime = 0;
      f.dead = false;
      f.respawn = 0;
    });
  }

  dispose() {
    for (const off of this.unsubscribe) off();
    this.reboot?.dispose();
    this.news?.dispose();
    this.chopper?.dispose();
    this.military.clear();
    this.projectiles.clear();
    this.pickups.clear();
    this.jackpot.clear();
    this.marks.clear();
    this.slides.dispose();
    for (const f of this.fighters) f.dispose();
    this.fighters.length = 0;
    this.city.dispose();
    this.fx.setGroundHeight?.(null);
    this.fx.clear();
  }

  // ---- helpers used by the simulation ----------------------------------------------------------------
  floorAt(pos) { return this.city.supportHeight(pos.x, pos.z, 1, pos.y + 2); }

  pan(pos) {
    const e = this.camera.matrixWorld.elements;
    const dx = pos.x - this.camera.position.x, dy = pos.y - this.camera.position.y, dz = pos.z - this.camera.position.z;
    const len = Math.hypot(dx, dy, dz) || 1;
    return clamp(((e[0] * dx + e[1] * dy + e[2] * dz) / len) * 1.6, -1, 1);
  }

  stop(t) {
    if (t > this.stopT) this.stopT = Math.min(0.2, t);
    // Heavy blows push the lens in a touch while time stands still.
    if (t >= 0.085 && this.phase === 'fight') this.cameraDir.punch((t - 0.04) * 7, this.game.settings.shake);
  }

  shake(amount, duration) {
    if (this.game.settings.shake) this.fx.shake(amount, duration);
  }

  rumble(f, strength, duration) {
    if (!f.human || !this.game.input.anyGamepad()) return;
    const pad = navigator.getGamepads?.()[f.inputSlot];
    pad?.vibrationActuator?.playEffect?.('dual-rumble', {
      duration, strongMagnitude: Math.min(1, strength), weakMagnitude: Math.min(1, strength * 0.7),
    })?.catch?.(() => {});
  }

  flash() { this.game.pulse(0.55); }

  superFreeze(f) {
    if (this.mode === 'attract' || this.phase !== 'fight') return;
    this.superT = 0.8;
    this.superF = f;
    this.cameraDir.closeup(f, f.action?.shot || HERO_SHOT);
    this.game.pulse(0.3);
  }

  damageNumber(target, attacker, damage, heavy) {
    if (this.mode === 'attract' || damage < 1) return;
    P.set(target.pos.x, target.pos.y + target.height * 0.86, target.pos.z);
    this.fx.text(P, String(Math.round(damage)), {
      color: attacker?.human ? (heavy ? 0xffd34d : 0xffffff) : target.human ? 0xff6a5a : 0xcfd8ff,
      size: heavy ? 1.25 : 0.85,
    });
  }

  damageCity(attacker, center, radius, power, dir) {
    this.damager = attacker;
    const r = this.city.damage(P2.copy(center), radius, power, dir || undefined);
    this.damager = null;
    this.reboot?.strike(attacker, center, radius);
    if (!r) return r;
    if (attacker) attacker.stats.buildings += r.collapsed || 0;
    this.bill += r.score || 0;
    if (r.score > 0 && this.mode === 'rampage' && this.phase === 'fight') {
      if (r.collapsed > 0) this.bumpCombo(r.collapsed * 3);
      else if (r.blocks > 0) this.bumpCombo(1);
      const gained = Math.round(r.score * this.multiplier() * this.magnetism());
      this.score += gained;
      this.pendingScore += gained;
      this.pendingScorePos.set(center.x, center.y + 9, center.z);
    }
    return r;
  }

  /** The damage bill in points: the score where there is one. core/money.js turns it into dollars. */
  damagePoints() { return this.mode === 'rampage' ? this.score : this.bill + this.counts.collapses * 750 + this.counts.tanks * 500 + this.counts.helis * 900; }

  multiplier() { return Math.min(5, 1 + Math.floor(this.destroyCombo / 6) * 0.5); }

  /** The coin magnet: half as much again on everything while anybody has one. */
  magnetism() {
    for (const f of this.fighters) if (f.magnetT > 0) return 1.5;
    return 1;
  }

  /** Points that do not count as smashing anything (coins off the street). */
  bonusScore(points) {
    if (this.mode !== 'rampage' || this.phase !== 'fight') return;
    const gained = Math.round(points * this.magnetism());
    this.score += gained;
    this.pendingScore += gained;
    const f = this.fighters[0];
    this.pendingScorePos.set(f.pos.x, f.pos.y + f.height + 4, f.pos.z);
  }

  bumpCombo(n) {
    const before = this.multiplier();
    this.destroyCombo += n;
    this.destroyComboT = 4;
    this.maxDestroyCombo = Math.max(this.maxDestroyCombo, this.destroyCombo);
    const after = this.multiplier();
    if (after > before) {
      this.ui.popup(`DESTRUCTION x${after}`);
      this.audio.sfx('pickup', { pitch: 1 + after * 0.1, volume: 0.7 });
    }
  }

  addScore(points, at, label = false) {
    if (this.mode !== 'rampage' || this.phase !== 'fight') return;
    this.bumpCombo(label ? 3 : 1);
    const gained = Math.round(points * this.multiplier() * this.magnetism());
    this.score += gained;
    if (at && label) {
      P.set(at.x, at.y + 10, at.z);
      this.fx.text(P, `+${dollars(gained)}`, { color: 0x7dffb0, size: 1.4 });
    }
  }

  onCollapse(e) {
    this.counts.collapses++;
    const pos = e?.position;
    if (!pos || this.mode === 'attract') return;
    this.shake(3.6, 0.7);
    this.audio.sfx('collapse', { pan: this.pan(pos) });
    if (this.mode === 'rampage' && this.phase === 'fight' && this.damager !== undefined) {
      this.addScore(750, D.set(pos.x, (e.size?.y || 30) * 0.5 + (pos.y || 0), pos.z), true);
    }
    if (this.phase === 'fight' && this.rng() < 0.34 && this.pickups.items.length < 3) {
      const kind = ['bone', 'bone', 'fish', 'catnip'][Math.floor(this.rng() * 4)];
      this.pickups.spawn(kind, pos.x, pos.z, (e.size?.y || 20) * 0.6 + 8);
    }
  }

  // ---- phases ----------------------------------------------------------------------------------------
  setPhase(p) {
    this.phase = p;
    this.phaseT = 0;
  }

  /** Story card background: the foe struts while the text is read. */
  card() {
    this.setPhase('card');
    const foe = this.fighters.find((f) => f.team === 1) || this.fighters[0];
    for (const f of this.fighters) f.cine(f === foe ? 'intro' : 'idle', f === foe ? 2.2 : undefined);
    this.cameraDir.closeup(foe, { angle: -0.5, distance: 92, rise: 0.5, aim: 0.55, spin: 0.09, push: 0, blend: 0 });
  }

  begin() {
    this.setPhase('intro');
    this.introQueue = null;
    this.introStep = -1;
    this.introT = 0;
    const list = this.mode === 'story' ? [...this.fighters].sort((a, b) => b.team - a.team) : this.fighters.filter((f) => !f.ally);
    this.introQueue = this.mode === 'attract' || this.round > 1 ? [] : list;
    this.introEach = this.introQueue.length > 2 ? 0.8 : 1.15;
    for (const f of this.fighters) f.cine('idle');
    if (this.mode === 'attract') { this.startFight(); return; }
    if (!this.introQueue.length) {
      for (const f of this.fighters) this.dropIn(f);
      this.readyCall();
    }
    else this.nextIntro();
  }

  nextIntro() {
    this.introStep++;
    const f = this.introQueue[this.introStep];
    if (!f) { this.readyCall(); return; }
    this.introT = this.introEach;
    f.cine('intro', this.introEach);
    this.dropIn(f);
    this.cameraDir.closeup(f, {
      angle: this.introStep % 2 ? -0.5 : 0.5, distance: 40, low: 2.4, aim: 0.62, push: -5, blend: 0, fov: 56, base: f.yaw,
    });
    this.ui.announce(f.def.name, { sub: f.def.title, duration: this.introEach, style: 'name' });
    this.audio.sfx(`roar_${f.id}`, { pan: 0 });
  }

  /** Round intro: the pet falls out of the sky and hits the street in the crouch its intro starts with. */
  dropIn(f) {
    f.pos.y += 62;
    f.vel.y = -170;
    f.grounded = false;
    this.landing.push(f);
  }

  /** Touchdown: dust, a ring and a thud. `settle` puts anybody still in the air on the ground first. */
  touchDown(settle = false) {
    for (let i = this.landing.length - 1; i >= 0; i--) {
      const f = this.landing[i];
      if (settle && !f.grounded) {
        f.pos.y = this.city.supportHeight(f.pos.x, f.pos.z, f.radius * 0.55, f.pos.y);
        f.vel.y = 0;
        f.grounded = true;
      }
      if (!f.grounded) continue;
      this.landing.splice(i, 1);
      if (settle) continue;
      P.set(f.pos.x, f.pos.y + 0.6, f.pos.z);
      this.fx.dust(P, 1.1 * f.weight);
      this.fx.shockwave(P, { radius: 24 + f.weight * 8, color: 0xfff0c0, duration: 0.45 });
      this.fx.debris(P, { count: 10, color: 0x6a6670, size: 0.8 });
      this.audio.sfx('land', { pan: this.pan(P) });
      this.shake(2 * f.weight, 0.45);
    }
  }

  readyCall() {
    this.introQueue = [];
    this.ready = 1.05;
    this.cameraDir.release(0.6);
    for (const f of this.fighters) f.cine('idle');
    const title = this.mode === 'versus' ? `ROUND ${this.round}` : this.mode === 'ffa' ? 'FREE FOR ALL' : this.mode === 'rampage' ? 'RAMPAGE!' : this.stageDef.title.split(':')[0].toUpperCase();
    const sub = this.mode === 'versus' ? this.hud.cityName : this.mode === 'story' ? this.stageDef.title.split(': ')[1] || '' : this.mode === 'rampage' ? 'Wreck the city' : 'Last monster standing';
    this.ui.announce(title, { sub, duration: 1.0, style: 'round' });
    this.audio.sfx('round');
    this.audio.announce(this.mode === 'versus' ? `Round ${this.round}` : title);
  }

  startFight() {
    this.touchDown(true);
    this.setPhase('fight');
    this.cameraDir.release(0.6);
    for (const f of this.fighters) {
      f.setState('free');
      f.eat();
      f.play('idle');
    }
    if (this.mode === 'attract') { this.cameraDir.orbit(0.085); return; }
    this.ui.announce(this.mode === 'rampage' ? 'GO!' : 'FIGHT!', { duration: 0.85, style: 'fight' });
    this.audio.sfx('fight');
    this.audio.announce(this.mode === 'rampage' ? 'Go!' : 'Fight!');
    this.shake(1.2, 0.25);
  }

  anyHumanPressed() {
    for (const f of this.fighters) {
      if (!f.human) continue;
      const p = this.game.input.get(f.inputSlot).pressed;
      if (p.light || p.heavy || p.grab || p.jump || p.special) return true;
    }
    return false;
  }

  updateIntro(dt) {
    if (this.landing.length) this.touchDown();
    this.introT -= dt;
    if (this.introQueue.length) {
      if (this.phaseT > 0.35 && this.anyHumanPressed()) this.readyCall();
      else if (this.introT <= 0) this.nextIntro();
      return;
    }
    this.ready -= dt;
    if (this.ready <= 0) this.startFight();
  }

  knockOut(f) {
    f.dead = true;
    f.setRaging(false);
    // Make sure the body actually goes down, whatever it was doing.
    if (f.state !== 'launched' && f.state !== 'ko') {
      const from = f.lastAttacker;
      D.set(from ? f.pos.x - from.pos.x : -Math.sin(f.yaw), 0, from ? f.pos.z - from.pos.z : -Math.cos(f.yaw)).normalize();
      f.react({ dmg: 1, kb: 90, lift: 50, stun: 0.5, knockdown: true }, D, from);
    }
    if (this.mode === 'attract') return;
    this.audio.sfx('ko', { pan: this.pan(f.pos) });
    this.shake(4, 0.6);

    if (this.mode === 'rampage') {
      f.respawn = 4.5;
      this.destroyCombo = 0;
      this.score = Math.max(0, this.score - Math.round(this.score * 0.1));
      this.ui.announce('DOWN!', { sub: `${f.def.name} will be back`, duration: 1.6, style: 'ko' });
      return;
    }
    const teams = new Set(this.fighters.filter((x) => x.hp > 0).map((x) => x.team));
    const heroDown = this.mode === 'story' && f.team === 0 && !f.ally;
    const humansOut = this.mode === 'ffa' && this.fighters.some((x) => x.human) && !this.fighters.some((x) => x.human && x.hp > 0);
    if (teams.size <= 1 || heroDown) {
      this.ui.announce('K.O.!', { duration: 1.6, style: 'ko' });
      this.audio.announce('K O!');
      this.koVictim = f;
      this.setPhase('ko');
      for (const other of this.fighters) if (!other.human) other.command(IDLE);
      this.timeScale = KO_SLOW;
      // Slow orbit from wherever the camera already is, with the winner in the background.
      this.cameraDir.closeup(f, {
        angle: 0, distance: 70, low: 9, crane: 0.3, aim: 0.7, spin: 0.42, push: 12, pushTime: 1.8, blend: 0.4, fov: 48,
        base: yawOf(this.camera.position.x - f.pos.x, this.camera.position.z - f.pos.z), partner: f.lastAttacker || null,
      });
    } else {
      this.ui.announce('OUT!', { sub: f.def.name, duration: 1.3, style: 'ko' });
      this.audio.announce(`${f.def.name} is out!`);
      this.stop(0.18);
      if (humansOut) this.humansOutT = 4;
    }
  }

  endRound(winners, reason) {
    this.timeScale = 1;
    this.setPhase('roundEnd');
    this.winners = winners;
    this.projectiles.clear();
    this.marks.clear();
    this.military.silence();
    for (const f of this.fighters) {
      f.setRaging(false);
      f.invuln = 99;
      f.guarded = false; // nobody can be hit now, so there is nothing to show
    }
    const lead = winners.find((f) => !f.ally) || winners[0];
    if (lead) {
      lead.wins++;
      for (const w of winners) {
        w.pos.y = this.city.supportHeight(w.pos.x, w.pos.z, w.radius * 0.5, w.pos.y + 2);
        w.grounded = true;
        w.cine('victory');
      }
      this.cameraDir.closeup(lead, {
        angle: 0.3, distance: 62, low: 3, crane: 0.4, aim: 0.62, spin: 0.2, push: 6, pushTime: 2.4, blend: 0.8, fov: 48,
        base: yawOf(this.camera.position.x - lead.pos.x, this.camera.position.z - lead.pos.z),
      });
      lead.yaw = yawOf(this.camera.position.x - lead.pos.x, this.camera.position.z - lead.pos.z);
      this.audio.sfx(`roar_${lead.id}`);
      this.ui.announce(`${lead.def.name} WINS`, { sub: reason || (this.mode === 'versus' ? `${lead.wins} of ${this.roundsToWin}` : ''), duration: 2, style: 'win' });
      this.audio.announce(`${lead.def.name} wins!`);
    } else {
      this.ui.announce('DRAW', { duration: 1.8, style: 'round' });
      this.audio.announce('Draw!');
    }
  }

  timeUp() {
    this.ui.announce('TIME!', { duration: 1.2, style: 'ko' });
    const alive = this.fighters.filter((f) => f.hp > 0 && !f.ally);
    alive.sort((a, b) => b.hp / b.maxHp - a.hp / a.maxHp);
    const tie = alive.length > 1 && Math.abs(alive[0].hp / alive[0].maxHp - alive[1].hp / alive[1].maxHp) < 0.004;
    let winners = tie ? [] : alive.slice(0, 1);
    // A versus set must always end: after too many draws the harder hitter takes it.
    if (tie && this.round >= MAX_ROUNDS) winners = [alive.sort((a, b) => b.stats.dealt - a.stats.dealt)[0]];
    this.endRound(winners, 'On health');
  }

  updateRoundEnd() {
    if (this.phaseT < (this.mode === 'story' && this.winners.some((f) => f.team === 0) ? 2.4 : 2.6)) return;
    if (this.mode === 'versus') {
      const champ = this.fighters.find((f) => f.wins >= this.roundsToWin);
      if (!champ && this.round < MAX_ROUNDS) { this.nextRound(); return; }
      const best = champ || [...this.fighters].sort((a, b) => b.wins - a.wins || b.stats.dealt - a.stats.dealt)[0];
      this.finish(best);
      return;
    }
    const lead = this.winners.find((f) => !f.ally) || this.winners[0] || null;
    if (this.mode === 'story' && this.stage === STORY.length - 1 && lead && lead.team === 0) this.startEnding();
    else this.finish(lead);
  }

  nextRound() {
    this.round++;
    this.timer = ROUND_TIME;
    this.military.clear();
    this.projectiles.clear();
    this.pickups.clear();
    this.jackpot.clear();
    this.marks.clear();
    this.slides.clear();
    this.fx.clear();
    this.cameraDir.release(0);
    this.placeFighters();
    this.cameraDir.reset(0);
    this.cameraDir.frame(this.fighters[0].pos, this.fighters[1].pos);
    this.dropT = 9;
    this.begin();
  }

  startEnding() {
    this.setPhase('ending');
    this.fireT = 0.3;
    const pets = this.fighters.filter((f) => f.team === 0);
    const hero = pets.find((f) => !f.ally) || pets[0];
    // Bring both pets together for the bow.
    const rightX = Math.cos(this.cameraDir.yaw), rightZ = -Math.sin(this.cameraDir.yaw);
    pets.forEach((f, i) => {
      f.hp = Math.max(f.hp, f.maxHp * 0.5);
      f.dead = false;
      f.setState('cine');
      if (f !== hero) {
        f.pos.set(hero.pos.x + rightX * 24 * (i || 1), hero.pos.y, hero.pos.z + rightZ * 24 * (i || 1));
        f.pos.y = this.city.supportHeight(f.pos.x, f.pos.z, 3, hero.pos.y + 3);
      }
      f.yaw = yawOf(this.camera.position.x - f.pos.x, this.camera.position.z - f.pos.z);
      f.grounded = true;
      f.vel.set(0, 0, 0);
      f.cine('victory');
    });
    this.cameraDir.closeup(hero, { angle: 0.1, distance: 126, rise: 1.3, aim: 1.12, spin: 0.07, push: 10, blend: 1.4, base: hero.yaw });
    const [star, pal] = pets.map((f) => rosterById(f.id).name).map((n) => n[0] + n.slice(1).toLowerCase());
    this.ui.announce('THE CITIES ARE SAVED!', { sub: `${star} & ${pal || 'Friends'}: Biggest Little Monsters`, duration: 4, style: 'win' });
    this.audio.announce(`${star} and ${pal || 'friends'} save the day!`);
    this.audio.music('victory');
  }

  updateEnding(dt) {
    this.fireT -= dt;
    if (this.fireT <= 0) {
      this.fireT = 0.22;
      const hero = this.fighters[0];
      P.set(hero.pos.x + (this.rng() - 0.5) * 140, hero.pos.y + 38 + this.rng() * 45, hero.pos.z + (this.rng() - 0.5) * 140);
      const color = [0xff4fb0, 0xffc53d, 0x52e0ff, 0x9d6bff, 0x7dff6a][Math.floor(this.rng() * 5)];
      this.fx.shockwave(P, { radius: 20 + this.rng() * 12, color, duration: 0.7 });
      this.fx.sparks(P, null, color, 40);
      this.audio.sfx('explosion', { pan: this.pan(P), volume: 0.35, pitch: 1.5 + this.rng() * 0.6 });
    }
    if (this.phaseT > 6 || (this.phaseT > 2 && this.anyHumanPressed())) this.finish(this.fighters[0]);
  }

  buildResults(winner) {
    const humans = this.fighters.filter((f) => f.human);
    const main = humans[0] || this.fighters[0];
    const stats = [];
    let title, sub = '', won = false, canContinue = false, canRetry = true, newRecord = false;
    if (this.mode === 'rampage') {
      newRecord = submitScore(this.cityId, this.score);
      this.hiScore = getHiScore(this.cityId);
      title = newRecord ? 'NEW RECORD!' : 'RAMPAGE OVER';
      sub = `${this.hud.cityName} will be rebuilding for a while.`;
      won = true;
      stats.push(
        { label: 'Damage bill', value: dollars(this.score) },
        { label: 'Destroyed', value: `${Math.round(this.city.destructionPercent())}%` },
        { label: 'Buildings flattened', value: this.counts.collapses },
        { label: this.military.response.flavor.stats.ground, value: this.counts.ground },
        { label: this.military.response.flavor.stats.air, value: this.counts.helis },
        { label: 'Best destruction combo', value: this.maxDestroyCombo },
      );
      if (this.counts.jackpots) stats.push({ label: 'Jackpots', value: this.counts.jackpots });
    } else {
      won = !!winner && (this.mode === 'story' ? winner.team === 0 : winner.human);
      if (this.mode === 'story') {
        const final = this.stage === STORY.length - 1;
        canContinue = won && !final;
        canRetry = !won;
        title = won ? (final ? 'THE BIGGEST LITTLE HEROES' : 'STAGE CLEAR') : 'DEFEATED';
        sub = won
          ? (final ? 'Reno, San Francisco, Lake Tahoe and Mount Rose are safe. Every pet in the family now demands breakfast.' : `${rosterById(this.stageDef.foe).name} has been sent packing.`)
          : 'Shake it off. Good pets try again.';
      } else {
        const anyHuman = humans.length > 0;
        title = winner ? `${winner.def.name} WINS!` : 'DRAW';
        sub = winner ? (WIN_LINES[winner.id] || '') : 'Nobody budged.';
        if (anyHuman && humans.length === 1 && winner && !winner.human) title = 'DEFEATED';
      }
      stats.push(
        { label: 'Damage dealt', value: Math.round(main.stats.dealt) },
        { label: 'Hits landed', value: main.stats.hits },
        { label: 'Best combo', value: main.stats.maxCombo },
        { label: 'Throws', value: main.stats.throws },
        { label: 'City destroyed', value: `${Math.round(this.city.destructionPercent())}%` },
      );
      stats.splice(4, 0, { label: 'Damage bill', value: dollars(this.damagePoints()) });
      if (this.mode === 'versus') stats.unshift({ label: 'Rounds', value: this.fighters.map((f) => f.wins).join(' - ') });
    }
    return {
      mode: this.mode, title, sub, winnerId: winner ? winner.id : null, won, stats, canContinue, canRetry,
      score: this.score, hiScore: this.hiScore, newRecord,
    };
  }

  finish(winner) {
    this.results = this.buildResults(winner);
    this.game.recordProgress?.(this, this.results, winner);
    this.results.page = this.news?.frontPage(this.results) || null;
    this.setPhase('ended');
    this.timeScale = 1;
    this.military.silence();
    this.marks.clear();
    this.projectiles.clear();
    this.audio.sfx(this.results.won ? 'win' : 'lose');
    if (this.results.won) this.audio.music('victory');
    if (this.mode === 'rampage') {
      for (const f of this.fighters) {
        if (f.hp <= 0) continue;
        f.setState('cine');
        f.invuln = 99;
        f.guarded = false;
        f.yaw = yawOf(this.camera.position.x - f.pos.x, this.camera.position.z - f.pos.z);
        f.cine('victory');
      }
      const lead = this.fighters.find((f) => f.hp > 0) || this.fighters[0];
      this.cameraDir.closeup(lead, { angle: 0.25, distance: 78, low: 4, crane: 0.3, aim: 0.6, spin: 0.12, push: 8, blend: 1, base: lead.yaw, fov: 46 });
      if (this.results.newRecord) this.audio.announce('New record!');
    }
    if (this.results.unlocked?.length && !this.results.newRecord) this.audio.announce('New costume!');
    this.game.showResults(this.results);
  }

  // ---- rampage and military pressure -----------------------------------------------------------------
  director(dt) {
    this.dropT -= dt;
    if (this.dropT <= 0) {
      this.dropT = this.mode === 'rampage' ? 13 : 17 + this.rng() * 8;
      if (this.pickups.items.length < 2) {
        const hurt = this.fighters.some((f) => f.human && f.hp < f.maxHp * 0.45);
        const kinds = hurt ? ['bone', 'bone', 'fish', 'catnip'] : ['bone', 'fish', 'catnip'];
        this.pickups.airdrop(kinds[Math.floor(this.rng() * kinds.length)]);
      }
    }
    if (this.mode === 'rampage') {
      if (this.alertStep === 0 && this.timer <= 30) this.alert('30 SECONDS!');
      else if (this.alertStep === 1 && this.timer <= 10) this.alert('10 SECONDS!');
    }
    this.military.response.update(dt);
  }

  alert(text) {
    this.alertStep++;
    // A small popup, so the warning never covers the score or the fight.
    this.ui.popup(text);
    this.audio.announce(text.toLowerCase());
    this.audio.sfx('round', { volume: 0.6 });
  }

  // ---- frame -----------------------------------------------------------------------------------------
  gatherCommands(dt) {
    const input = this.game.input;
    for (let i = 0; i < this.fighters.length; i++) {
      const f = this.fighters[i];
      const slot = this.cmds[i];
      if (!f.human) {
        if (dt > 0) f.command(this.reboot && (this.reboot.busy || (this.reboot.resting && f === this.fighters[1])) ? IDLE : f.brain.update(dt));
        continue;
      }
      if (this.reboot?.busy) { f.command(IDLE); continue; }
      const inp = input.get(f.inputSlot);
      const cmd = slot.cmd;
      const mag = Math.hypot(inp.x, inp.y);
      // Hold the camera-relative frame while the stick is held steady, so a turning camera
      // does not bend the path the player is running.
      if (mag < 0.2 || slot.basis === null || inp.camX !== 0 || Math.abs(wrapAngle(Math.atan2(inp.x, inp.y) - Math.atan2(slot.stickX, slot.stickY))) > 0.4) {
        slot.basis = this.cameraDir.yaw;
        slot.stickX = inp.x;
        slot.stickY = inp.y;
      }
      this.cameraDir.toWorld(inp.x, inp.y, slot.basis, DIRW);
      cmd.mx = DIRW.x;
      cmd.mz = DIRW.z;
      cmd.rx = inp.x;
      cmd.ry = inp.y;
      cmd.block = inp.held.block;
      const p = inp.pressed;
      cmd.light = p.light; cmd.heavy = p.heavy; cmd.grab = p.grab; cmd.jump = p.jump;
      cmd.dash = p.dash; cmd.special = p.special; cmd.ultimate = p.ultimate;
      f.command(cmd);
    }
  }

  separate() {
    const list = this.fighters;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (a.state === 'grabbed' || a.state === 'climb' || a.state === 'climbPunch' || a.state === 'vault' || a.removed) continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (b.state === 'grabbed' || b.state === 'climb' || b.state === 'climbPunch' || b.state === 'vault' || b.removed) continue;
        if (a.state === 'launched' || b.state === 'launched') continue;
        const soft = a.state === 'ko' || b.state === 'ko' || a.state === 'down' || b.state === 'down';
        const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
        const d = Math.hypot(dx, dz);
        const min = (a.radius + b.radius) * (soft ? 0.45 : 0.92);
        if (d >= min || Math.abs(a.pos.y - b.pos.y) > Math.min(a.height, b.height) * 0.75) continue;
        const push = min - d;
        const nx = d > 0.01 ? dx / d : 1, nz = d > 0.01 ? dz / d : 0;
        const wa = b.weight / (a.weight + b.weight);
        a.pos.x -= nx * push * wa;
        a.pos.z -= nz * push * wa;
        b.pos.x += nx * push * (1 - wa);
        b.pos.z += nz * push * (1 - wa);
      }
    }
  }

  step(dt) {
    const fighting = this.phase === 'fight';
    for (const f of this.fighters) if (!f.removed) f.update(dt);
    this.separate();
    for (const f of this.fighters) if (f.state === 'grabbing' || f.state === 'throwing') f.holdVictim();
    for (const f of this.fighters) {
      if (f.carried) f.placeCarried();
      f.footsteps(dt, Math.hypot(f.vel.x, f.vel.z));
    }
    this.projectiles.update(dt);
    this.military.update(dt);
    this.pickups.update(dt);
    this.jackpot.update(dt);
    this.slides.update(dt);
    if (fighting) {
      this.city.play?.(dt, this);
      this.reboot?.step(dt);
      this.reboot?.settle();
    }

    this.elapsed += fighting ? dt : 0;
    if (this.destroyComboT > 0) {
      this.destroyComboT -= dt;
      if (this.destroyComboT <= 0) this.destroyCombo = 0;
    }
    this.pendingScoreT -= dt;
    if (this.pendingScore > 0 && this.pendingScoreT <= 0) {
      this.fx.text(this.pendingScorePos, `+${dollars(this.pendingScore)}`, { color: 0x7dffb0, size: 1 });
      this.pendingScore = 0;
      this.pendingScoreT = 0.4;
    }
  }

  /** Advance by one rendered frame. `frameDt` is real time; returns the simulated time. */
  update(frameDt) {
    const input = this.game.input;
    this.phaseT += frameDt;

    let dt = frameDt * this.timeScale;
    if (this.superT > 0) {
      this.superT -= frameDt;
      dt = 0;
      this.superF.syncModel(frameDt * 0.8);
      if (this.superT <= 0) this.cameraDir.release(0.4);
    } else if (this.stopT > 0) {
      this.stopT -= frameDt;
      dt = 0;
    }

    if (this.phase === 'intro') this.updateIntro(frameDt);
    else if (this.phase === 'ko') {
      this.timeScale = KO_SLOW + 0.32 * clamp((this.phaseT - 0.5) / 1.2, 0, 1);
      if (this.phaseT > 1.8) {
        const team = this.fighters.filter((f) => f.hp > 0);
        const winners = this.mode === 'story' && this.koVictim.team === 0 ? this.fighters.filter((f) => f.team === 1) : team;
        this.endRound(winners);
      }
    } else if (this.phase === 'roundEnd') this.updateRoundEnd();
    else if (this.phase === 'ending') this.updateEnding(frameDt);

    if (this.phase === 'fight' || this.phase === 'ko' || this.phase === 'intro') this.gatherCommands(this.phase === 'fight' ? dt : 0);

    if (dt > 0) {
      const n = Math.max(1, Math.ceil(dt / (1 / 55)));
      for (let i = 0; i < n; i++) this.step(dt / n);
    }

    if (this.phase === 'fight') {
      this.reboot?.frame(frameDt);
      this.rules(dt);
    }
    if (this.phase === 'ended' && this.mode === 'rampage') dt = frameDt;

    // presentation
    for (const f of this.fighters) {
      if (f.jitter > 0) f.jitter -= frameDt;
      if (this.superT > 0 && f === this.superF) continue;
      f.syncModel(dt, frameDt);
      if (f.carried) f.placeCarried();
    }
    this.marks.update(dt);
    if (this.cameraOverride) {
      this.cameraDir.yield();
      this.cameraOverride(this.camera);
    } else this.cameraDir.update(this, dt, frameDt, this.phase === 'fight' || this.phase === 'intro' ? input.get(0).camX : 0, this.game.settings.shake);

    let n = 0;
    this.focus.length = 0;
    for (const f of this.fighters) {
      if (f.removed || n >= this.focusPool.length || this.cameraOverride) continue;
      if (f.hp <= 0 && f.koTime > 2) continue;
      // Low on the body: the city looks through whatever covers 4 m and 16 m above this, and the lens is near the street.
      this.focus.push(this.focusPool[n++].set(f.pos.x, f.pos.y + f.height * 0.25, f.pos.z));
    }
    this.cityInfo.time += dt;
    this.city.update(dt, this.cityInfo);
    this.fx.update(dt > 0 ? dt : frameDt * 0.12);
    this.chopper?.update(dt, frameDt);
    this.news?.update(frameDt);
    return dt;
  }

  rules(dt) {
    for (const f of this.fighters) {
      if (f.hp <= 0 && !f.dead) this.knockOut(f);
      if (this.phase !== 'fight') return;
      if (this.mode === 'attract') {
        if (f.hp < f.maxHp * 0.5) f.hp = f.maxHp;
        continue;
      }
      if (f.dead && this.mode === 'ffa' && !f.removed && f.koTime > 4) {
        f.removed = true;
        P.set(f.pos.x, f.pos.y + 5, f.pos.z);
        this.fx.smoke(P, 3, 1.4);
        this.fx.dust(P, 4);
        f.model.root.visible = false;
      }
      if (this.mode === 'rampage' && f.dead) {
        f.respawn -= dt;
        if (f.respawn <= 0) {
          f.dead = false;
          f.hp = f.maxHp;
          f.setState('getup');
          f.play('getup', 0.55);
          f.invuln = 2.5;
          this.ui.popup(`${f.def.name} IS BACK!`);
          this.audio.sfx('heal');
        }
      }
    }
    if (this.mode === 'attract') return;

    if (this.humansOutT > 0) {
      this.humansOutT -= dt;
      if (this.humansOutT <= 0) {
        const alive = this.fighters.filter((f) => f.hp > 0).sort((a, b) => b.hp / b.maxHp - a.hp / a.maxHp);
        this.endRound(alive.slice(0, 1), 'You were knocked out');
        return;
      }
    }
    if (this.mode !== 'versus' || this.round > 0) this.director(dt);
    if (this.timer !== null) {
      this.timer = Math.max(0, this.timer - dt);
      if (this.timer <= 0) {
        if (this.mode === 'rampage') {
          this.ui.announce('TIME!', { duration: 1.4, style: 'ko' });
          this.audio.announce('Time!');
          this.finish(this.fighters[0]);
        } else this.timeUp();
      }
    }
  }

  buildHud() {
    const hud = this.hud;
    hud.timer = this.timer === null ? null : Math.ceil(this.timer);
    hud.round = this.round;
    hud.score = this.score;
    hud.bill = this.damagePoints();
    hud.hiScore = Math.max(this.hiScore, this.score);
    hud.destruction = this.city.destructionPercent();
    for (let i = 0; i < this.fighters.length; i++) {
      const f = this.fighters[i];
      const h = hud.fighters[i] || (hud.fighters[i] = { slot: f.slot, id: f.id, name: f.def.name, color: f.def.color });
      h.hp = Math.max(0, Math.ceil(f.hp));
      h.maxHp = f.maxHp;
      h.energy = f.energy;
      h.rage = f.rage;
      h.raging = f.raging;
      h.wins = f.wins;
      h.control = f.control;
      h.combo = f.combo;
      h.out = !!f.dead;
      h.team = f.team;
    }
    return hud;
  }

  snapshot() {
    return this.fighters.map((f) => ({
      id: f.id, slot: f.slot, hp: Math.ceil(f.hp), maxHp: f.maxHp, x: +f.pos.x.toFixed(2), y: +f.pos.y.toFixed(2),
      z: +f.pos.z.toFixed(2), action: f.actionName, energy: +f.energy.toFixed(3), rage: +f.rage.toFixed(3),
      raging: f.raging, wins: f.wins, team: f.team, control: f.control, combo: f.combo,
    }));
  }
}

