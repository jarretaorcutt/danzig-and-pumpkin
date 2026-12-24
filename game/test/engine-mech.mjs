// Deterministic mechanics checks with a passive P2 (no AI), built against stubs.
import { launch } from './engine-lib.mjs';

const t = await launch();
let failures = 0;
const check = (name, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`);
  if (!ok) failures++;
};

await t.game(() => {
  const g = window.__game;
  window.T = {
    f: (i) => g.engine.match.fighters[i],
    // Stick deflection that walks in world direction (dx, dz) under the current camera.
    stick(dx, dz) {
      const yaw = g.engine.cameraDir.yaw;
      const len = Math.hypot(dx, dz) || 1;
      dx /= len; dz /= len;
      return { x: dx * Math.cos(yaw) - dz * Math.sin(yaw), y: -dx * Math.sin(yaw) - dz * Math.cos(yaw) };
    },
    duel(a = 'danzig', b = 'tessie', city = 'reno') {
      g.start({ mode: 'versus', players: [{ monster: a, control: 'p1' }, { monster: b, control: 'p2' }], city });
      g.step(2);
      g.engine.match.startFight();
      g.engine.match.dropT = 1e9;
      g.step(2);
    },
    face(i, j) {
      const a = T.f(i), b = T.f(j);
      a.yaw = Math.atan2(b.pos.x - a.pos.x, b.pos.z - a.pos.z);
    },
    place(gap = 3) {
      const a = T.f(0), b = T.f(1);
      g.teleport(0, -20, 0);
      g.teleport(1, -20 + a.radius + b.radius + gap, 0);
      T.face(0, 1); T.face(1, 0);
      for (const f of [a, b]) { f.invuln = 0; f.hp = f.maxHp; }
      g.step(2);
    },
    // Run frames, returning the set of actions seen for a slot.
    watch(frames, slot) {
      const seen = new Set();
      for (let i = 0; i < frames; i++) { g.engine.tick(1 / 60); seen.add(T.f(slot).actionName); }
      g.engine.draw();
      return [...seen];
    },
  };
});

// ---- light combo with buffering -------------------------------------------------------------------
let r = await t.game(() => {
  T.duel(); T.place();
  const hp = T.f(1).hp;
  const seen = [];
  for (let i = 0; i < 90; i++) {
    if (i % 10 === 0 && i < 40) window.__game.press(0, { light: true }, 1);
    window.__game.step(1);
    const a = T.f(0).actionName;
    if (seen[seen.length - 1] !== a) seen.push(a);
  }
  return { seen, dmg: hp - T.f(1).hp, foe: T.f(1).actionName, combo: T.f(0).stats.maxCombo };
});
check('light combo chains 1-2-3 from mashed presses', ['light1', 'light2', 'light3'].every((a) => r.seen.includes(a)), JSON.stringify(r));
check('combo damage lands', r.dmg > 100 && r.combo >= 3, `dmg ${r.dmg.toFixed(0)} combo ${r.combo}`);

// ---- smash knocks down, then get-up invulnerability ------------------------------------------------
r = await t.game(() => {
  T.duel(); T.place();
  window.__game.press(0, { heavy: true }, 1);
  const seen = T.watch(70, 1);
  const x = T.f(1).pos.x;
  const more = T.watch(120, 1);
  return { seen: [...new Set([...seen, ...more])], moved: x, inv: T.f(1).invuln, hp: T.f(1).hp, max: T.f(1).maxHp };
});
check('smash launches, downs and gets up', ['launched', 'down', 'getup', 'free'].every((a) => r.seen.includes(a)), r.seen.join(','));

// ---- block and guard break by grab -----------------------------------------------------------------
r = await t.game(() => {
  T.duel(); T.place();
  const g = window.__game;
  g.press(1, { block: true }, 200);
  g.step(10);
  const hp = T.f(1).hp;
  g.press(0, { light: true }, 1);
  g.step(30);
  const blocked = hp - T.f(1).hp;
  const state = T.f(1).actionName;
  T.face(0, 1);
  const x = T.f(1).pos.x;
  g.teleport(0, x - T.f(0).radius - T.f(1).radius - 2, T.f(1).pos.z); T.face(0, 1);
  g.press(0, { grab: true }, 1);
  const seen = T.watch(40, 1);
  return { blocked, state, seen };
});
check('block soaks most of a hit', r.blocked > 0 && r.blocked < 10, `dmg ${r.blocked.toFixed(1)} state ${r.state}`);
check('grab breaks block', r.seen.includes('grabbed'), r.seen.join(','));

// ---- grab, pummel, throw ---------------------------------------------------------------------------
r = await t.game(() => {
  T.duel(); T.place();
  const g = window.__game;
  const hp = T.f(1).hp;
  g.press(0, { grab: true }, 1);
  g.step(25);
  const held = [T.f(0).actionName, T.f(1).actionName];
  g.press(0, { light: true }, 1); g.step(20);
  const pummel = hp - T.f(1).hp;
  g.press(0, { grab: true }, 1);
  const seen = T.watch(50, 1);
  return { held, pummel, seen, total: hp - T.f(1).hp };
});
check('grab holds the victim', r.held[0] === 'grabbing' && r.held[1] === 'grabbed', r.held.join('/'));
check('pummel then throw', r.pummel > 10 && r.seen.includes('launched') && r.total > 110, `pummel ${r.pummel.toFixed(0)} total ${r.total.toFixed(0)} ${r.seen}`);
await t.shot('test/out/engine-mech-throw.png');

// ---- knockback through a building ------------------------------------------------------------------
r = await t.game(() => {
  T.duel();
  const g = window.__game, m = g.engine.match;
  // stub box at (120, 60), height 40: throw P2 into it
  g.teleport(0, 70, 60); g.teleport(1, 82, 60); T.face(0, 1);
  let dmgCalls = 0;
  const orig = m.city.damage.bind(m.city);
  m.city.damage = (...a) => { const res = orig(...a); if (res.blocks) dmgCalls++; return res; };
  g.press(0, { grab: true }, 1); g.step(25);
  const held = T.f(1).actionName;
  g.press(0, { grab: true, ...T.stick(1, 0) }, 2);
  g.step(90);
  m.city.damage = orig;
  return { held, dmgCalls, x: T.f(1).pos.x, destruction: m.city.destructionPercent() };
});
check('thrown monster smashes into buildings', r.dmgCalls > 0 && r.destruction > 0, JSON.stringify(r));

// ---- tank grab and throw ----------------------------------------------------------------------------
r = await t.game(() => {
  T.duel(); const g = window.__game, m = g.engine.match;
  g.teleport(0, -30, 0); g.teleport(1, 40, 0); T.face(0, 1);
  const V = T.f(0).pos.constructor;
  const tank = m.military.spawn('tank', new V(-30 + 11, 0, 0));
  tank.cooldown = 99;
  g.step(1);
  g.press(0, { grab: true }, 1); g.step(30);
  const carry = T.f(0).actionName;
  return { carry, units: m.military.units.length };
});
check('grab picks up a tank', r.carry === 'carry' && r.units === 0, JSON.stringify(r));
await t.shot('test/out/engine-mech-carry.png');
r = await t.game(() => {
  const g = window.__game, m = g.engine.match;
  const hp = T.f(1).hp;
  g.press(0, { light: true }, 1);
  const seen = T.watch(70, 0);
  return { seen, dmg: hp - T.f(1).hp, tanks: m.counts.tanks, live: m.projectiles.live.length };
});
check('thrown tank hits the foe and explodes', r.seen.includes('carryThrow') && r.dmg > 90 && r.live === 0, JSON.stringify(r));

// ---- city prop throw (mock pickup, the stub city has no props) --------------------------------------
r = await t.game(() => {
  T.duel(); const g = window.__game, m = g.engine.match;
  g.teleport(0, -30, 0); g.teleport(1, 30, 0); T.face(0, 1);
  const V = T.f(0).pos.constructor;
  let released = 0, given = 0;
  const car = m.fighters[0].model.root.children[0].clone();
  car.scale.setScalar(0.25);
  m.city.pickup = () => (given++ ? null : { object: car, type: 'car', mass: 1, damage: 90 });
  m.city.releaseProp = (p) => { released++; p.object.removeFromParent(); };
  g.press(0, { grab: true }, 1); g.step(30);
  const carry = T.f(0).actionName;
  const hp = T.f(1).hp;
  g.press(0, { heavy: true }, 1); g.step(80);
  return { carry, released, dmg: hp - T.f(1).hp };
});
check('city prop pick up and throw', r.carry === 'carry' && r.released === 1 && r.dmg > 70, JSON.stringify(r));

// ---- dash + dash attack, air attack ----------------------------------------------------------------
r = await t.game(() => {
  T.duel(); T.place(26);
  const g = window.__game;
  const x0 = T.f(0).pos.x;
  const hp = T.f(1).hp;
  g.press(0, { dash: true, ...T.stick(1, 0) }, 2);
  g.step(5);
  g.press(0, { light: true }, 1);
  const seen = T.watch(60, 0);
  return { seen, moved: T.f(0).pos.x - x0, dmg: hp - T.f(1).hp };
});
check('dash into dash attack', r.seen.includes('dashAttack') && r.dmg > 50, JSON.stringify(r));
r = await t.game(() => {
  T.duel(); T.place(8);
  const g = window.__game;
  const hp = T.f(1).hp;
  g.press(0, { jump: true }, 2);
  g.step(24);
  const y = T.f(0).pos.y;
  g.press(0, { light: true }, 1);
  const seen = T.watch(70, 0);
  return { seen, y, dmg: hp - T.f(1).hp };
});
check('jump and air slam', r.y > 15 && r.seen.includes('airAttack') && r.dmg > 60, JSON.stringify(r));

// ---- climbing --------------------------------------------------------------------------------------
r = await t.game(() => {
  T.duel();
  const g = window.__game, m = g.engine.match;
  g.teleport(1, -150, -150);
  g.teleport(0, 98, 60);
  g.step(5);
  const s = T.stick(1, 0);
  g.press(0, { ...s, jump: true }, 2);
  g.press(0, s, 26);
  const seen = [];
  for (let i = 0; i < 28; i++) { g.step(1); seen.push(T.f(0).actionName); }
  return { seen: [...new Set(seen)], x: T.f(0).pos.x, y: T.f(0).pos.y };
});
check('jumping at a wall starts a climb', r.seen.includes('climb'), JSON.stringify(r));
await t.shot('test/out/engine-mech-climb.png');
r = await t.game(() => {
  const g = window.__game, m = g.engine.match;
  if (T.f(0).state !== 'climb') return { state: T.f(0).state };
  let calls = 0;
  const orig = m.city.damage.bind(m.city);
  m.city.damage = (...a) => { const res = orig(...a); calls += res.blocks; return res; };
  g.press(0, { light: true }, 1); g.step(14);
  const punch = T.f(0).actionName;
  g.step(20);
  m.city.damage = orig;
  return { state: T.f(0).state, punch, calls, y: T.f(0).pos.y };
});
check('punching while hanging damages the building', r.punch === 'climbPunch' && r.calls > 0, JSON.stringify(r));
r = await t.game(() => {
  const g = window.__game;
  const seen = [];
  for (let i = 0; i < 120; i++) {
    g.press(0, { ...T.stick(1, 0), y: 1, x: 0 }, 1);
    g.step(1);
    seen.push(T.f(0).actionName);
    if (T.f(0).state === 'land') break;
  }
  g.step(20);
  return { seen: [...new Set(seen)], y: T.f(0).pos.y, grounded: T.f(0).grounded, x: T.f(0).pos.x };
});
check('climb over the top onto the roof', r.seen.includes('vault') && r.y > 30 && r.grounded, JSON.stringify(r));
await t.shot('test/out/engine-mech-roof.png');
r = await t.game(() => {
  const g = window.__game, m = g.engine.match;
  // Smash the roof out from under the monster.
  const V = T.f(0).pos.constructor;
  const p = new V(T.f(0).pos.x, T.f(0).pos.y - 2, T.f(0).pos.z);
  m.city.damage(p, 20, 999);
  g.step(90);
  return { y: T.f(0).pos.y, state: T.f(0).state };
});
check('roof collapse drops the monster to the street', r.y < 1, JSON.stringify(r));
r = await t.game(() => {
  T.duel();
  const g = window.__game, m = g.engine.match;
  g.teleport(1, -150, -150); g.teleport(0, 98, 60); g.step(5);
  const s = T.stick(1, 0);
  g.press(0, { ...s, jump: true }, 2); g.press(0, s, 26); g.step(30);
  const climbing = T.f(0).state;
  g.press(0, { jump: true }, 1); g.step(6);
  const leap = { state: T.f(0).state, vy: T.f(0).vel.y };
  g.step(120);
  // climb again and knock the building down while hanging on
  g.teleport(0, 98, 60); T.f(0).climbCd = 0; g.step(30);
  const s2 = T.stick(1, 0);
  g.press(0, { ...s2, jump: true }, 2); g.press(0, s2, 26); g.step(30);
  const again = T.f(0).state;
  const V = T.f(0).pos.constructor;
  m.city.damage(new V(120, 10, 60), 20, 999);
  g.step(4);
  const riding = T.f(0).state;
  g.step(90);
  return { climbing, leap, again, riding, y: T.f(0).pos.y };
});
check('leap off a wall', r.climbing === 'climb' && r.leap.state === 'free' && r.leap.vy > 20, JSON.stringify(r));
check('ride a collapsing building down', r.again === 'climb' && r.riding === 'free' && r.y < 1, JSON.stringify(r));

// ---- specials for all six --------------------------------------------------------------------------
const ids = ['danzig', 'pumpkin', 'tessie', 'clawdius', 'yeti', 'sucktron'];
for (const id of ids) {
  r = await t.game((id) => {
    T.duel(id, id === 'danzig' ? 'pumpkin' : 'danzig');
    const g = window.__game;
    T.place(id === 'pumpkin' ? 22 : 34);
    g.setMeter(0, { energy: 1 });
    const hp = T.f(1).hp;
    g.press(0, { special: true }, 1);
    const seen = T.watch(62, 0);
    const mid = hp - T.f(1).hp;
    window.__mid = null;
    g.step(110);
    return { seen, dmg: hp - T.f(1).hp, mid, energy: T.f(0).energy, state: T.f(0).state, projectiles: g.engine.match.projectiles.live.length };
  }, id);
  check(`special: ${id}`, r.seen.includes('special') && r.dmg > 60 && r.dmg < 230 && r.energy < 0.72 && r.state !== 'special', `dmg ${r.dmg.toFixed(0)} energy ${r.energy.toFixed(2)}`);
}
for (const id of ids) {
  r = await t.game((id) => {
    T.duel(id, id === 'danzig' ? 'pumpkin' : 'danzig');
    const g = window.__game;
    T.place(id === 'clawdius' || id === 'pumpkin' ? 40 : 16);
    g.setMeter(0, { rage: 1 });
    const raging = T.f(0).raging;
    const hp = T.f(1).hp;
    g.press(0, { ultimate: true }, 1);
    const seen = T.watch(70, 0);
    g.step(14);
    return { raging, seen, hp, id };
  }, id);
  await t.shot(`test/out/engine-ult-${id}.png`);
  const r2 = await t.game((hp) => {
    window.__game.step(330);
    return { dmg: hp - T.f(1).hp, state: T.f(0).state, raging: T.f(0).raging, rage: T.f(0).rage };
  }, r.hp);
  check(`ultimate: ${id}`, r.raging && r.seen.includes('ultimate') && r2.dmg > 120 && r2.dmg < 480 && !r2.raging && r2.state !== 'ultimate', `dmg ${r2.dmg.toFixed(0)} state ${r2.state} rage ${r2.rage.toFixed(2)}`);
}

// ---- pickups ---------------------------------------------------------------------------------------
r = await t.game(() => {
  T.duel(); const g = window.__game, m = g.engine.match;
  g.teleport(0, -60, 0); g.teleport(1, 60, 60);
  g.setMeter(0, { hp: 400, energy: 0, rage: 0 });
  for (const type of ['bone', 'fish', 'catnip']) m.pickups.spawn(type, -60, 0, 30);
  g.step(90);
  return { hp: T.f(0).hp, energy: T.f(0).energy, rage: T.f(0).rage, left: m.pickups.items.length };
});
check('pickups heal, energise and enrage', r.hp > 550 && r.energy > 0.6 && r.rage > 0.5 && r.left === 0, JSON.stringify(r));

// ---- pause / resume / restart / quit ----------------------------------------------------------------
r = await t.game(() => {
  T.duel(); const g = window.__game;
  g.press(0, { pause: true }, 1); g.step(2);
  const paused = g.snapshot().state;
  const x = T.f(0).pos.x, time = g.snapshot().time;
  g.press(0, { x: 1 }, 20); g.step(30);
  const frozen = T.f(0).pos.x === x && g.snapshot().time === time;
  g.engine.input.reset();
  g.press(0, { pause: true }, 1); g.step(2);
  const resumed = g.snapshot().state;
  g.press(0, { pause: true }, 1); g.step(2);
  g.engine.bus.emit('ui:resume'); g.step(2);
  const viaBus = g.snapshot().state;
  T.f(1).hp = 10;
  g.engine.bus.emit('ui:restart'); g.step(2);
  const restarted = g.snapshot();
  g.engine.bus.emit('ui:quit'); g.step(2);
  const quit = g.snapshot();
  return { paused, frozen, resumed, viaBus, restartedHp: restarted.fighters[1].hp, restartState: restarted.state, quit: [quit.state, quit.mode, quit.screen] };
});
check('pause freezes the fight', r.paused === 'paused' && r.frozen, JSON.stringify(r));
check('resume (key and bus)', r.resumed === 'fight' && r.viaBus === 'fight');
check('restart gives a fresh match', r.restartedHp === 1100 && r.restartState !== 'paused');
check('quit returns to the menu', r.quit[0] === 'attract' && r.quit[2] === 'menu', String(r.quit));

const errs = (await t.snap()).errors;
check('no errors', errs.length === 0 && t.errors.length === 0, JSON.stringify([...errs, ...t.errors]).slice(0, 1500));
console.log(failures ? `\n${failures} FAILURE(S)` : '\nALL MECHANICS PASSED');
await t.close();
