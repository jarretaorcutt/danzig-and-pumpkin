// Whole-game proofs by deterministic simulation, built against stubs.
import { launch } from './engine-lib.mjs';

// --real runs the same proofs against the other developers' modules instead of the stubs.
const real = process.argv.includes('--real');
const t = await launch(real ? { stubs: '', out: 'test/out/engine-real.html' } : {});
let failures = 0;
const check = (name, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`);
  if (!ok) failures++;
};

await t.game(() => {
  const g = window.__game;
  window.T = {
    // Run until the match ends, recording which actions each fighter used.
    run(maxFrames = 40000) {
      const seen = new Set();
      let frames = 0;
      const m = () => g.engine.match;
      while (frames < maxFrames) {
        for (let i = 0; i < 600; i++) {
          g.engine.tick(1 / 60);
          frames++;
          if (i % 3 === 0 && m()) for (const f of m().fighters) seen.add(f.actionName);
          if (m() && m().phase === 'ended') break;
        }
        g.engine.draw();
        if (m().phase === 'ended') break;
      }
      const s = g.snapshot();
      return { frames, seconds: +(frames / 60).toFixed(0), state: s.state, results: s.results, seen: [...seen].sort(), fighters: s.fighters.map((f) => `${f.id}:${f.hp}/${f.maxHp}(w${f.wins})`), destruction: s.destruction };
    },
  };
});

// ---- CPU vs CPU versus, both cities, several difficulties ------------------------------------------
const allSeen = new Set();
const pairs = [
  ['reno', 'danzig', 'pumpkin', 'normal'], ['sanfrancisco', 'tessie', 'clawdius', 'normal'],
  ['reno', 'yeti', 'sucktron', 'hard'], ['sanfrancisco', 'pumpkin', 'danzig', 'easy'],
];
for (const [city, a, b, difficulty] of pairs) {
  const r = await t.game(([city, a, b, difficulty]) => {
    window.__game.start({ mode: 'versus', players: [{ monster: a, control: 'cpu' }, { monster: b, control: 'cpu' }], city, difficulty });
    return T.run();
  }, [city, a, b, difficulty]);
  r.seen.forEach((s) => allSeen.add(s));
  check(`versus ${a} v ${b} in ${city} (${difficulty}) ends with a winner`, r.state === 'ended' && !!r.results?.winnerId, `${r.seconds}s winner=${r.results?.winnerId} ${r.fighters.join(' ')} city ${r.destruction}%`);
}
console.log('CPU actions used:', [...allSeen].join(' '));
check('CPU fights with its whole kit', ['light1', 'light2', 'light3', 'heavy', 'block', 'grabbing', 'throwing', 'special', 'ultimate', 'dash', 'launched', 'getup'].every((a) => allSeen.has(a)));

// ---- free for all ----------------------------------------------------------------------------------
for (const [city, list] of [['reno', ['danzig', 'pumpkin', 'tessie', 'clawdius']], ['sanfrancisco', ['yeti', 'sucktron', 'danzig']]]) {
  const r = await t.game(([city, list]) => {
    window.__game.start({ mode: 'ffa', players: list.map((monster) => ({ monster, control: 'cpu' })), city, difficulty: 'normal' });
    return T.run();
  }, [city, list]);
  check(`free for all (${list.length}) in ${city} ends`, r.state === 'ended' && !!r.results?.winnerId, `${r.seconds}s winner=${r.results?.winnerId} ${r.fighters.join(' ')}`);
}

// ---- story: all five stages and the ending ---------------------------------------------------------
const story = await t.game(async () => {
  const g = window.__game;
  g.start({ mode: 'story', players: [{ monster: 'danzig', control: 'cpu' }], difficulty: 'easy' });
  const log = [];
  let retries = 0, ending = false, ally = false;
  for (let guard = 0; guard < 40; guard++) {
    const m = g.engine.match;
    if (m.phase === 'card') {
      log.push({ card: m.stage + 1, screen: g.engine.ui.screen, city: m.cityId, fighters: m.fighters.length });
      ally = ally || m.fighters.some((f) => f.ally);
      g.engine.bus.emit('ui:next');
    }
    // run, noting the ending cinematic on the way
    let frames = 0;
    while (g.engine.match.phase !== 'ended' && frames < 40000) {
      g.engine.tick(1 / 60);
      frames++;
      if (g.engine.match.phase === 'ending') ending = true;
      if (frames % 600 === 0) g.engine.draw();
    }
    g.engine.draw();
    const res = g.engine.match.results;
    log.push({ stage: g.engine.match.stage + 1, won: res?.won, seconds: Math.round(frames / 60), title: res?.title, canContinue: res?.canContinue });
    if (!res) break;
    if (res.won && res.canContinue) g.engine.bus.emit('ui:next');
    else if (res.won) break;
    else { retries++; g.engine.bus.emit('ui:restart'); }
    if (retries > 25) break;
  }
  return { log, retries, ending, ally, final: g.engine.match.results };
});
for (const l of story.log) console.log('   ', JSON.stringify(l));
check('story advances through five stages', [1, 2, 3, 4, 5].every((n) => story.log.some((l) => l.stage === n && l.won)), `retries ${story.retries}`);
check('finale has the other pet as an ally', story.ally);
check('story shows the ending', story.ending && story.final?.title === 'THE BIGGEST LITTLE HEROES' && !story.final.canContinue, story.final?.title);

// losing offers a retry
const lost = await t.game(() => {
  const g = window.__game;
  g.start({ mode: 'story', players: [{ monster: 'pumpkin', control: 'p1' }], difficulty: 'normal' });
  g.engine.bus.emit('ui:next');
  g.step(200);
  g.setMeter(0, { hp: 0 });
  return T.run(3000);
});
check('story loss offers a retry', lost.state === 'ended' && lost.results.canRetry && !lost.results.won && !lost.results.canContinue, lost.results?.title);

// ---- rampage ---------------------------------------------------------------------------------------
await t.game(() => {
  const g = window.__game;
  localStorage.removeItem('dp_hiscores_v1');
  T.bot = (slot, frame) => {
    const m = g.engine.match;
    const f = m.fighters[slot];
    if (!f || !f.alive || frame % 8) return;
    const V = f.pos.constructor;
    let best = null, bd = 1e9;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const d = new V(Math.sin(a), 0, Math.cos(a));
      const w = m.city.findClimbable(f.pos, d, 260);
      if (w) { const dist = Math.hypot(w.x - f.pos.x, w.z - f.pos.z); if (dist < bd) { bd = dist; best = w; } }
    }
    const unit = m.military.units.find((u) => u.kind === 'tank' && Math.hypot(u.pos.x - f.pos.x, u.pos.z - f.pos.z) < 30);
    let tx = best ? best.x : 0, tz = best ? best.z : 0;
    if (unit) { tx = unit.pos.x; tz = unit.pos.z; bd = Math.hypot(tx - f.pos.x, tz - f.pos.z); }
    if (!best && !unit) { tx = Math.sin(frame / 300) * 150; tz = Math.cos(frame / 300) * 150; bd = 100; }
    const dx = tx - f.pos.x, dz = tz - f.pos.z, yaw = g.engine.cameraDir.yaw, len = Math.hypot(dx, dz) || 1;
    const held = { x: (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / len, y: (-dx * Math.sin(yaw) - dz * Math.cos(yaw)) / len };
    if (bd < f.radius + 10) {
      held[frame % 48 === 0 ? 'heavy' : frame % 96 === 8 ? 'grab' : 'light'] = true;
      if (f.raging) held.ultimate = true;
      if (f.energy > 0.5 && frame % 120 === 0) held.special = true;
    }
    g.press(slot, held, 6);
  };
});
for (const [city, players] of [['reno', ['danzig']], ['sanfrancisco', ['pumpkin', 'danzig']]]) {
  const r = await t.game(([city, players]) => {
    const g = window.__game;
    g.start({ mode: 'rampage', players: players.map((monster, i) => ({ monster, control: i ? 'p2' : 'p1' })), city });
    let frames = 0, maxTanks = 0, maxHelis = 0, downs = 0, firstScore = null;
    const wasDown = [false, false];
    while (g.engine.match.phase !== 'ended' && frames < 12000) {
      for (let i = 0; i < players.length; i++) T.bot(i, frames);
      g.engine.tick(1 / 60);
      frames++;
      const m = g.engine.match;
      maxTanks = Math.max(maxTanks, m.military.count('tank'));
      maxHelis = Math.max(maxHelis, m.military.count('heli'));
      m.fighters.forEach((f, i) => { if (f.dead && !wasDown[i]) downs++; wasDown[i] = f.dead; });
      if (frames % 600 === 0) g.engine.draw();
    }
    g.engine.draw();
    const s = g.snapshot();
    const hud = g.engine.match.buildHud();
    return { frames, state: s.state, results: s.results, maxTanks, maxHelis, downs, destruction: s.destruction, hud: { hi: hud.hiScore, score: hud.score }, stored: localStorage.getItem('dp_hiscores_v1'), stats: s.results?.stats.map((x) => `${x.label}=${x.value}`).join(', ') };
  }, [city, players]);
  await t.shot(`test/out/engine-rampage-${city}.png`);
  check(`rampage ${players.length}P in ${city} ends with a score`, r.state === 'ended' && r.results.score > 0, `${(r.frames / 60).toFixed(0)}s score ${r.results?.score} tanks<=${r.maxTanks} helis<=${r.maxHelis} downs ${r.downs} | ${r.stats}`);
  check(`rampage hi score saved for ${city}`, r.results.newRecord && JSON.parse(r.stored)[city] === r.results.score, r.stored);
  check('army escalates', r.maxTanks >= 3 && r.maxHelis >= 2);
}

// Back-to-back memory growth is covered by engine-mem.mjs (the stubs never dispose their own meshes,
// so that test patches them; run it with --real for the finished modules).

const errs = (await t.snap()).errors;
check('no errors', errs.length === 0 && t.errors.length === 0, JSON.stringify([...errs, ...t.errors]).slice(0, 2000));
console.log(failures ? `\n${failures} FAILURE(S)` : '\nALL SIMULATIONS PASSED');
await t.close();
