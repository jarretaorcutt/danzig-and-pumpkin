// Costumes in the real game: the select screen, a mirror match in the same costume, a won story stage that unlocks one,
// and matches back to back without the graphics card filling up. The parts run side by side, each in its own browser.
//   node test/costumes-game.mjs [select mirror story memory] [--no-build]
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { launch } from './engine-lib.mjs';

const OUT = 'test/out/costumes-game.html';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const names = process.argv.slice(2).filter((a) => !a.startsWith('--'));
if (!process.argv.includes('--no-build')) execFileSync('node', ['build.mjs', '--entry', 'test/engine-main.entry.js', '--out', OUT, '--no-minify', '--stubs', 'audio'], { stdio: 'inherit' });

const press = async (t, ...list) => {
  for (const [action, slot] of list) {
    await t.game((a) => { window.__game.engine.bus.emit('input:menu', { action: a[0], slot: a[1] || 0 }); window.__game.step(4); }, [action, slot]);
    await wait(60);
  }
};
const run = (t, config, steps) => t.game(([c, n]) => {
  const g = window.__game;
  g.start(c);
  g.step(2);
  g.engine.match.startFight();
  g.step(n, 1 / 60, 0);
  return g.engine.match.fighters.map((f) => [f.id, f.model.costume, f.variant]);
}, [config, steps]);

const PARTS = {
  /** the select screen. */
  async select(t) {
    await t.game(() => {
      const e = window.__game.engine;
      e.saveSettings({ progress: { stages: [], buildings: 12 }, wear: {} });
      e.ui.show('select', { mode: 'versus' });
    });
    await wait(400);
    await t.game(() => { window.__game.engine.bus.emit('input:menu', { action: 'start', slot: 1 }); });
    await wait(100);
    await press(t, ['up'], ['up', 1], ['up', 1]);
    await t.step(100, 1 / 60, 50);
    const stage = () => t.game(() => { const out = []; window.__game.engine.stage.scene.traverse((o) => { if (o.name.startsWith('monster:')) out.push(o.name); }); return out; });
    assert.deepEqual(await stage(), ['monster:danzig', 'monster:pumpkin']);
    await t.shot('test/out/costumes-game-select.png');
  },
  /** both players as the same monster in the same costume. */
  async mirror(t) {
    const who = await run(t, { mode: 'versus', city: 'reno', players: [{ monster: 'kitty', control: 'p1', costume: 'gi' }, { monster: 'kitty', control: 'p2', costume: 'gi' }] }, 40);
    assert.deepEqual(who, [['kitty', 'gi', 0], ['kitty', 'gi', 1]]);
    await wait(1500);
    await t.shot('test/out/costumes-game-mirror.png');
  },
  /** winning the first story stage unlocks the showgirl, once, and it is saved. */
  async story(t) {
    const story = () => t.game(() => {
      const g = window.__game;
      g.start({ mode: 'story', stage: 0, players: [{ monster: 'pumpkin', control: 'p1', costume: 'puffer' }], skipCard: true });
      g.step(4);
      const m = g.engine.match;
      m.startFight();
      const dressed = m.fighters.map((f) => f.model.costume);
      m.finish(m.fighters[0]);
      g.step(30, 1 / 60, 30);
      return { dressed, screen: g.engine.ui.screen, unlocked: m.results.unlocked, stats: m.results.stats.filter((s) => s.kind === 'unlock'), saved: JSON.parse(localStorage.getItem('dp_settings_v1')).progress };
    });
    const first = await story();
    assert.equal(first.dressed[0], 'puffer');
    assert.equal(first.screen, 'results');
    assert.ok(first.unlocked.some((u) => u.monster === 'pumpkin' && u.id === 'showgirl') && first.stats.length >= 1, JSON.stringify(first));
    assert.ok(first.saved.stages.includes(1) && first.saved.cities.includes('reno'));
    await wait(1800);
    await t.shot('test/out/costumes-game-results.png');
    const second = await story();
    assert.deepEqual([second.unlocked, second.stats], [[], []]);
  },
  /** costumes come and go without leaving anything behind. */
  async memory(t) {
    const LOOKS = [['danzig', 'magician', 'pumpkin', 'rodeo'], ['tessie', 'floatie', 'yeti', 'aloha'], ['kyla', 'baller', 'sucktron', 'jingle']];
    const mem = [];
    for (let n = 0; n < 9; n++) {
      const [a, ca, b, cb] = LOOKS[n % 3];
      await run(t, { mode: 'versus', city: 'reno', players: [{ monster: a, control: 'cpu', costume: ca }, { monster: b, control: 'cpu', costume: cb }] }, 8);
      mem.push(await t.game(() => { window.__game.engine.bus.emit('ui:quit'); window.__game.step(4, 1 / 60, 2); return window.__game.snapshot().memory; }));
    }
    const max = (list, k) => Math.max(...list.map((m) => m[k]));
    console.log('geometries/textures after each match:', mem.map((m) => `${m.geometries}/${m.textures}`).join(' '));
    assert.ok(max(mem.slice(6), 'geometries') <= max(mem.slice(3, 6), 'geometries') + 4, 'geometries grow');
    assert.ok(max(mem.slice(6), 'textures') <= max(mem.slice(3, 6), 'textures') + 1, 'textures grow');
  },
};

let failed = 0;
await Promise.all(Object.entries(PARTS).filter(([name]) => !names.length || names.includes(name)).map(async ([name, part]) => {
  const t0 = performance.now(), t = await launch({ out: OUT, width: 640, height: 360, build: false });
  try {
    await t.game((q) => window.__game.engine.saveSettings({ quality: q }), name === 'select' ? 'medium' : 'low');
    await t.page.addStyleTag({ content: '.dp-wipe { display: none !important }' }); // too slow to finish in time on a software renderer
    await part(t);
    assert.deepEqual([...(await t.snap()).errors, ...t.errors], []);
    console.log(`ok   ${name}  ${Math.round((performance.now() - t0) / 1000)} s`);
  } catch (err) { failed++; console.log(`FAIL ${name}`, err.message); }
  await t.close();
}));
process.exit(failed ? 1 : 0);
