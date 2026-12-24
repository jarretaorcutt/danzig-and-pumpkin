// Every pet in every mode, with the real modules and no drawing.
//   node test/pets-modes.mjs duels 0/3     pet against pet, third 0 of 3
//   node test/pets-modes.mjs foes 0/2      pet against villain
//   node test/pets-modes.mjs story|ffa|rampage
import { launch } from './engine-lib.mjs';

const [part = 'story', share = '0/1'] = process.argv.slice(2);
const [mine, of] = share.split('/').map(Number);
const t = await launch({ stubs: '', out: 'test/out/engine-pets.html', width: 480, height: 300, build: false });
const PETS = ['danzig', 'pumpkin', 'kitty', 'atreyu', 'shiloh', 'kyla'];
const FOES = ['tessie', 'clawdius', 'yeti', 'sucktron'];
const CITIES = ['reno', 'sanfrancisco', 'northpole'];
await t.game(() => {
  window.duel = (ids, city, mode = 'versus', limit = 170) => {
    const g = window.__game;
    g.start({ mode, city, rounds: 1, players: ids.map((m) => ({ monster: m, control: 'cpu' })), skipCard: true });
    const used = {};
    let s;
    let k = 0;
    for (; k < limit; k++) {
      g.step(30, 1 / 60, 0); g.step(30, 1 / 60, 0);
      const m = g.engine.match;
      for (const f of m.fighters) {
        if (f.state === 'special' || f.state === 'ultimate') used[`${f.id}:${f.state}`] = 1;
        if (![f.pos.x, f.pos.y, f.pos.z].every(Number.isFinite)) throw new Error(`${f.id} left the map`);
      }
      s = g.snapshot();
      if (s.fighters.filter((f) => f.hp > 0).length <= 1) break;
    }
    return { sec: k, hp: s.fighters.map((f) => [f.id, Math.max(0, Math.round(f.hp))]), used: Object.keys(used), wrecked: Math.round(g.engine.match.city.destructionPercent()) };
  };
});
const jobs = [];
if (part === 'duels') PETS.forEach((a, i) => PETS.slice(i + 1).forEach((b) => { jobs.push([a, b], [b, a]); }));
if (part === 'foes') PETS.forEach((a) => FOES.forEach((b) => jobs.push([a, b])));
const wins = {}, played = {};
for (const [i, ids] of jobs.entries()) {
  if (i % of !== mine) continue;
  const r = await t.game(([ids, c]) => window.duel(ids, c), [ids, CITIES[((i / of) | 0) % 3]]);
  const w = r.hp[0][1] === r.hp[1][1] ? null : r.hp[0][1] > r.hp[1][1] ? ids[0] : ids[1];
  for (const id of ids) played[id] = (played[id] || 0) + 1;
  if (w) wins[w] = (wins[w] || 0) + 1;
  console.log('R', JSON.stringify({ w, l: ids.find((x) => x !== w), sec: r.sec, hp: r.hp.map((x) => x[1]), wrecked: r.wrecked }));
}
if (part === 'ffa') for (let i = mine; i < 12; i += of) {
  // turn the seats so nobody keeps a lucky corner
  const four = ['kitty', 'atreyu', 'shiloh', 'kyla'].map((_, k, l) => l[(k + i) % 4]);
  const r = await t.game(([ids, c]) => window.duel(ids, c, 'ffa'), [four, CITIES[i % 3]]);
  const w = r.hp.reduce((x, y) => (y[1] > x[1] ? y : x));
  console.log('F', w[0], 'seat', four.indexOf(w[0]), CITIES[i % 3], r.sec + 's');
}
if (part === 'rampage') for (const id of PETS) {
  console.log(id, JSON.stringify(await t.game((id) => {
    const g = window.__game;
    g.start({ mode: 'rampage', city: 'northpole', players: [{ monster: id, control: 'p1' }], skipCard: true });
    g.step(200, 1 / 60, 0);
    for (let k = 0; k < 160; k++) {
      const a = k * 0.7;
      g.setMeter(0, { energy: 1, rage: 1 });
      g.press(0, { x: Math.sin(a * 0.2), y: Math.cos(a * 0.2), [['light', 'heavy', 'special', 'jump', 'light', 'dash', 'heavy', 'ultimate'][k % 8]]: true }, 4);
      g.step(16, 1 / 60, 0);
    }
    const m = g.engine.match;
    return { score: m.score, wrecked: Math.round(m.city.destructionPercent()), collapsed: m.counts, hp: Math.round(m.fighters[0].hp) };
  }, id)));
}
if (part === 'story') for (const hero of ['kitty', 'shiloh', 'kyla', 'atreyu']) {
  console.log(hero, JSON.stringify(await t.game((hero) => {
    const g = window.__game, log = [];
    g.start({ mode: 'story', players: [{ monster: hero, control: 'p1' }], city: 'reno' });
    for (let stage = 0; stage < 5; stage++) {
      const m = g.engine.match;
      if (m.phase === 'card') g.engine.bus.emit('ui:next');
      g.step(30, 1 / 60, 0);
      let n = 0;
      while (g.engine.match === m && m.phase !== 'ended' && n++ < 700) {
        const foe = m.fighters.find((f) => f.team === 1), me = m.fighters[0];
        if (m.phase === 'fight') {
          foe.hp = Math.min(foe.hp, 5); me.hp = me.maxHp;
          if (me.grounded && me.state === 'free') { me.pos.set(foe.pos.x + foe.radius + me.radius, foe.pos.y, foe.pos.z); me.yaw = -Math.PI / 2; g.press(0, { light: true }, 3); }
        }
        g.step(10, 1 / 60, 0);
      }
      log.push(`${m.cityId}:${m.fighters.map((f) => f.id).join('+')}:${m.results?.won}${stage === 4 ? ` "${m.results?.title}"` : ''}`);
      g.engine.bus.emit('ui:next');
      g.step(5, 1 / 60, 0);
    }
    return log;
  }, hero)));
}
console.log('errors', JSON.stringify(t.errors.slice(0, 4)));
await t.close();
