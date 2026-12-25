// The Mount Rose hazards. Avalanches: the mountain's own and the Yeti's. They come on time, hit everyone alike, can be avoided, and leave nothing behind.
//   node test/engine-avalanche.mjs [hit] [safe] [reset] [ult] [lifts] [--no-build]     (no names: all of them, one after the other)
import { launch } from './engine-lib.mjs';
const parts = process.argv.slice(2).filter((a) => a[0] !== '-');
const want = (name) => !parts.length || parts.includes(name);
const t = await launch({ stubs: 'monsters,fx,audio,ui', out: 'test/out/engine-avalanche.html', width: 320, height: 180, build: !process.argv.includes('--no-build') });
let failed = 0;
const ok = (name, pass, info = '') => { if (!pass) failed++; console.log(pass ? 'ok  ' : 'FAIL', name, info === '' ? '' : JSON.stringify(info)); };

await t.game(() => {
  const g = window.__game;
  window.__a = {
    news: [],
    /** Simulate without drawing: a whole city is slow to draw here and the rules do not need it. */
    run(n) { for (let i = 0; i < n; i++) g.engine.tick(1 / 60); },
    open(city = 'mountrose', a = 'danzig', b = 'pumpkin') {
      g.start({ mode: 'versus', players: [{ monster: a, control: 'p1' }, { monster: b, control: 'p2' }], city });
      this.run(2);
      const m = g.engine.match;
      m.startFight();
      m.dropT = 1e9;
      if (!this.sub) { this.sub = true; m.bus.on('news', (e) => this.news.push(e)); }
      this.news.length = 0;
      return m;
    },
    slide: (m) => m.slides.pool.find((s) => s.active),
    /** Run until the mountain lets go. Returns seconds. */
    wait(m, max = 60) { let n = 0; while (!this.slide(m) && n < max * 60) { this.run(10); n += 10; } return n / 60; },
    /** A place `side` metres off the middle of the lane, level with z. */
    spot(s, z, side) { const l = (z - s.o.z) / s.dz; return [s.o.x + s.dx * l + s.dz * side, z]; },
  };
});

// ---- it comes, on the clock, and hurts both sides the same
if (want('hit')) {
const hit = await t.game(() => {
  const g = window.__game, A = window.__a, m = A.open(), first = A.wait(m), s = A.slide(m), [a, b] = m.fighters;
  g.teleport(0, ...A.spot(s, 20, -12)); g.teleport(1, ...A.spot(s, 20, 12));
  const hp = [a.hp, b.hp], warn = s.o.warn;
  let before = 0;
  const blow = [0, 0], floored = [false, false];   // the snow's own blow; being thrown into a wall may add to it
  while (A.slide(m) === s && s.front < s.o.length) {
    A.run(1);
    if (!s.running) before = Math.max(before, hp[0] - a.hp, hp[1] - b.hp);
    [a, b].forEach((f, i) => { blow[i] ||= hp[i] - f.hp; if (blow[i] && !f.grounded) floored[i] = true; });
  }
  A.run(20);
  const heaps = s.heaps.visible;
  A.run(60 * 18);
  return { first, warn, before, lost: [hp[0] - a.hp, hp[1] - b.hp], blow, floored, heaps, gone: !A.slide(m) || A.slide(m) !== s, news: A.news.filter((n) => n.type === 'avalanche').length, down: m.city.destructionPercent() };
});
ok('first one after about 25 s', hit.first > 20 && hit.first < 30, hit.first);
ok('no damage during a warning of 3 s or more', hit.warn >= 3 && hit.before === 0, hit.warn);
ok('throws both sides over for the same small damage', hit.blow[0] > 20 && hit.blow[0] < 60 && hit.blow[0] === hit.blow[1] && hit.floored.every(Boolean) && Math.max(...hit.lost) < 100, [hit.blow, hit.lost]);
ok('tells the news once', hit.news === 1, hit.news);
ok('melts away', hit.gone);
ok('leaves most of the village standing', hit.down < 14, hit.down);
}

// ---- three ways out of it
if (want('safe')) {
const safe = await t.game(() => {
  const g = window.__game, A = window.__a, out = {};
  const run = (name, place, act) => {
    const m = A.open(); A.wait(m);
    const s = A.slide(m), f = m.fighters[0];
    g.teleport(1, 200, 200);
    place(s, f, m);
    const hp = f.hp;
    let pressed = false;
    while (A.slide(m) === s && s.front < s.o.length) { if (act && !pressed) pressed = act(s, f); A.run(1); }
    out[name] = Math.round(hp - f.hp);
  };
  const along = (s, f) => (f.pos.x - s.o.x) * s.dx + (f.pos.z - s.o.z) * s.dz;
  run('stands still', (s) => g.teleport(0, ...A.spot(s, 20, 0)));
  for (const lead of [0.2, 0.3, 0.4, 0.5, 0.6, 0.7]) run(`jumps ${lead} s before`, (s) => g.teleport(0, ...A.spot(s, 20, 0)), (s, f) => {
    if (!s.running || s.front < along(s, f) - s.o.speed * lead) return false;
    g.press(0, { jump: true }, 2); return true;
  });
  run('steps aside', (s) => g.teleport(0, ...A.spot(s, 20, s.o.width / 2 + 14)));
  run('walks out from the middle', (s) => { g.teleport(0, ...A.spot(s, 20, 0)); }, (s, f) => { g.press(0, { x: 1 }, 60 * 6); return true; });
  // on a roof in the middle of the lane
  run('stands on a roof', (s, f, m) => {
    let best = null;
    for (let z = -120; z < 110; z += 4) for (let x = -120; x < 120; x += 4) { const h = m.city.supportHeight(x, z, 3, 200); const l = (x - s.o.x) * s.dz - (z - s.o.z) * s.dx; if (h > 11 && h < 70 && Math.abs(l) < s.o.width / 2 + 60 && (!best || Math.abs(l) < best[3])) best = [x, z, h, Math.abs(l)]; }
    f.pos.y = 200; f.pos.x = best[0]; f.pos.z = best[1];
    g.teleport(0, best[0], best[1]); f.pos.y = best[2]; f.grounded = true;
    s.o.x += (best[0] - (s.o.x + s.dx * ((best[1] - s.o.z) / s.dz)));   // move the lane under the building
    out.roof = best.map(Math.round);
  });
  return out;
});
ok('standing still is a mistake', safe['stands still'] > 20, safe);
ok('a jump clears it', [0.2, 0.3, 0.4, 0.5, 0.6, 0.7].filter((l) => safe[`jumps ${l} s before`] === 0).length >= 3);
ok('stepping aside is safe', safe['steps aside'] === 0);
ok('there is time to walk out', safe['walks out from the middle'] === 0);
ok('a roof is safe', safe['stands on a roof'] === 0, safe.roof);
}

// ---- rounds, rematches, repeatability
if (want('reset')) {
const reset = await t.game(() => {
  const g = window.__game, A = window.__a;
  let m = A.open();
  A.wait(m); A.run(60 * 4);
  const mid = !!A.slide(m), hurt = A.slide(m)?.running;
  m.nextRound();
  const cleared = !A.slide(m) && m.slides.pool.every((s) => !s.root.visible);
  m.startFight(); m.dropT = 1e9;
  const again = A.wait(m);
  const seq = () => { const m = A.open(), r = []; m.rng.seed(77); while (r.length < 3) { const w = A.wait(m, 90), s = A.slide(m); r.push([+w.toFixed(1), +s.o.x.toFixed(2), +s.o.yaw.toFixed(3)]); while (A.slide(m)) A.run(10); } return r; };
  const one = JSON.stringify(seq()), two = JSON.stringify(seq());
  const count = () => { let n = 0; g.engine.match.scene.traverse((o) => { if (o.name === 'avalanche') n++; }); return n; };
  A.open('reno'); const reno = count();
  A.open('reno', 'yeti'); const yeti = count();
  return { mid, hurt, cleared, again, one, same: one === two, reno, yeti };
});
ok('a new round starts with a quiet mountain', reset.mid && reset.cleared, reset);
ok('...and its own clock', reset.again > 20 && reset.again < 30, reset.again);
ok('the same seed gives the same avalanches', reset.same);
ok('nothing of it is left in other matches', reset.reno === 0 && reset.yeti === 1);
}

// ---- the Yeti's own, in any city
if (want('ult')) {
const ult = await t.game(() => {
  const g = window.__game, A = window.__a, out = {};
  for (const [name, dist, act] of [['in front', 52, null], ['far', 100, null], ['behind', -40, null], ['jumping', 52, 'jump']]) {
    const m = A.open('reno', 'yeti', 'danzig'), [a, b] = m.fighters;
    A.run(60);
    g.teleport(0, 0, 18); g.teleport(1, 0, 18 + dist);
    a.yaw = 0; g.setMeter(0, { rage: 1 }); A.run(1);
    const hp = b.hp, own = a.hp;
    g.press(0, { ultimate: true }, 2);
    if (name === 'behind') { A.run(6); g.teleport(1, a.pos.x - Math.sin(a.yaw) * 60, a.pos.z - Math.cos(a.yaw) * 60); }
    let seen = false;
    for (let i = 0; i < 60 * 6; i++) { const s = A.slide(m); if (s) seen = true; if (act && s && s.running && b.grounded) g.press(1, { jump: true }, 2); A.run(1); }
    out[name] = { lost: Math.round(hp - b.hp), own: own - a.hp, seen, who: A.news.find((n) => n.type === 'avalanche')?.who, city: +m.city.destructionPercent().toFixed(1) };
  }
  return out;
});
ok('the Yeti calls one down in another city', ult['in front'].seen && ult['in front'].who === 'yeti' && ult['in front'].own === 0, ult);
ok('about as strong as his old blast (249 from here)', ult['in front'].lost > 210 && ult['in front'].lost < 290, ult['in front'].lost);
ok('weaker far down the lane', ult.far.lost < ult['in front'].lost * 0.75, ult.far.lost);
ok('a jumper gets away with less', ult.jumping.lost < ult['in front'].lost * 0.8, ult.jumping.lost);
}

// ---- the ropeways
if (want('lifts')) {
const lift = await t.game(() => {
  const g = window.__game, A = window.__a, out = {}, cabins = (m) => {   // read off the drawn instances: [index, x, y, z], those on the rope over the square
    const a = m.scene.getObjectByName('world-prop-gondola').instanceMatrix.array, r = [];
    for (let i = 0; i * 16 < a.length; i++) if (a[i * 16 + 13] > 8 && Math.abs(a[i * 16 + 14]) < 60) r.push([i, a[i * 16 + 12], a[i * 16 + 13], a[i * 16 + 14]]);
    return r;
  }, at = (m, i) => Array.from(m.scene.getObjectByName('world-prop-gondola').instanceMatrix.array.slice(i * 16 + 12, i * 16 + 15));
  let m = A.open();
  const p0 = cabins(m)[0];
  A.run(60);
  out.moved = Math.abs(at(m, p0[0])[2] - p0[3]);
  // a blow at a cabin
  const V = m.fighters[0].pos.clone(), c = cabins(m)[0];
  V.set(c[1], c[2], c[3]);
  m.damager = m.fighters[0];
  m.damageCity(m.fighters[0], V, 9, 80, null);
  A.run(120);
  out.off = at(m, c[0])[1] < 8;
  out.news = A.news.filter((n) => n.type === 'gondola').map((n) => [n.who, n.value]);
  // pick one off the rope and throw it
  m = A.open();
  const f = m.fighters[0], q = cabins(m).find((p) => Math.abs(p[3]) < 30) || cabins(m)[0];
  g.teleport(1, -40, 40); g.teleport(0, q[1] - 13, q[3]); f.yaw = Math.PI / 2;
  g.press(0, { grab: true }, 2);
  let held = null;
  for (let i = 0; i < 90 && !held; i++) { A.run(1); held = f.carried?.prop?.type || null; }
  out.held = held; out.state = f.state;
  g.press(0, { heavy: true }, 2); A.run(120);
  out.after = f.state;
  return out;
});
ok('cabins travel', lift.moved > 3, lift.moved);
ok('a blow knocks one off, and it makes the news', lift.off && lift.news.length === 1 && lift.news[0][0] === 'danzig', lift);
ok('a monster can pick one off the rope', lift.held === 'gondola', lift.held);
}
ok('no page errors', t.errors.length === 0, t.errors.slice(0, 4));
console.log(failed ? `FAILED ${failed}` : 'ALL PASSED');
await t.close();
process.exit(failed ? 1 : 0);
