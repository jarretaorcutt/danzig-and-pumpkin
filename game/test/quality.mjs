// Changing Graphics on the monster-select screen: everything there follows at once and is just what a fresh start on
// that setting builds, the choices and the cursor stay, nothing piles up, and a paused match is left alone.
//   node test/quality.mjs
import { launch } from './engine-lib.mjs';

const t = await launch({ stubs: 'world,audio', out: 'test/out/quality.html', width: 480, height: 270 });
let failures = 0;
const check = (name, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`);
  if (!ok) failures++;
};

const helpers = () => {
  const g = window.__game, e = g.engine;
  e.bus.on('ui:preview', (p) => { if (p) Q.shown = p; });
  window.Q = {
    set: (quality) => { e.saveSettings({ quality }); g.step(3); },
    menu: (action) => { e.bus.emit('input:menu', { action, slot: 0 }); g.step(1); },
    /** Everything on the select-screen stage that the setting decides. */
    stage() {
      const out = [];
      e.stage.scene.traverse((o) => {
        const m = o.material, sh = o.shadow;
        if (m || sh) {
          out.push([o.type, !!o.isReflector, o.visible, o.geometry?.attributes.position.count ?? 0, o.geometry?.instanceCount ?? 0,
            m ? Object.keys(m.defines ?? {}).join() : '', sh ? `${sh.mapSize.x} ${sh.radius}` : ''].join(' '));
        }
      });
      return out.sort().join('\n');
    },
    screen: () => ({ name: e.ui.screen, html: document.querySelector('.dp-screens').innerHTML }),
    memory: () => { const i = e.render.renderer.info; return [i.memory.geometries, i.memory.textures, i.programs.length]; },
    select() {
      e.ui.show('select', { mode: 'versus' });
      g.step(2);
    },
  };
};
await t.game(helpers);

// ---- the select screen -----------------------------------------------------------------------------
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
await t.game(() => Q.select());
await wait(150); // a new screen ignores the first moment of input
for (const a of ['right', 'right', 'confirm', 'right']) { await t.game((a) => Q.menu(a), a); await wait(60); }
await t.game(() => window.__game.step(150));
await wait(1200); // the menu's own short animations
const start = await t.game(() => ({ stage: Q.stage(), screen: Q.screen(), shown: Q.shown }));
const after = {};
let same = true;
for (const q of ['low', 'medium', 'high']) {
  after[q] = await t.game((q) => { Q.set(q); return { stage: Q.stage(), screen: Q.screen() }; }, q);
  same &&= after[q].screen.name === 'select' && after[q].screen.html === start.screen.html;
}
check('picked a line-up of our own', start.shown.slots.join() !== 'danzig,pumpkin', start.shown.slots.join());
check('the chosen monsters, the cursor and the screen stay as they were', same);
check('high and back to high is the same stage', after.high.stage === start.stage);
check('low, medium and high are three different stages', new Set(Object.values(after).map((a) => a.stage)).size === 3);

const mem = await t.game(() => {
  const list = [];
  for (let i = 0; i < 10; i++) { Q.set(['low', 'high', 'medium', 'high'][i % 4]); if (i % 2) list.push(Q.memory()); }
  return list;
});
check('ten switches leave nothing behind', mem.every((m) => m.every((v, i) => v <= mem[0][i])), mem.map((m) => m.join('/')).join('  '));

const behind = await t.game(() => {
  const e = window.__game.engine;
  Q.set('low');
  e.ui.show('city');
  window.__game.step(2);
  const now = { view: e.view, city: e.match.quality, fx: e.fxQuality };
  Q.select();
  return now;
});
check('the city screen that comes next follows too', behind.view === 'city' && behind.city === 'low' && behind.fx === 'low', JSON.stringify(behind));

// changed elsewhere, for example under Options in the main menu: right on the next visit
const later = await t.game((shown) => {
  const e = window.__game.engine;
  e.ui.show('menu');
  Q.set('medium');
  e.bus.emit('ui:preview', shown);
  window.__game.step(160);
  return Q.stage();
}, start.shown);

// ---- a paused match --------------------------------------------------------------------------------
const paused = await t.game(() => {
  const g = window.__game, e = g.engine;
  g.start({ mode: 'versus', players: [{ monster: 'danzig', control: 'p1' }, { monster: 'pumpkin', control: 'p2' }], city: 'reno' });
  g.step(2);
  const m = e.match;
  m.startFight();
  g.step(30);
  e.pause();
  g.step(2);
  const state = () => JSON.stringify([m.phase, m.elapsed, m.timer, m.round, m.snapshot(), e.view, e.paused, e.ui.screen]);
  const parts = [m, m.city, e.fx, ...m.fighters.map((f) => f.model)], before = state();
  for (const q of ['low', 'high', 'medium']) Q.set(q);
  const kept = [e.match, m.city, e.fx, ...e.match.fighters.map((f) => f.model)].every((p, i) => p === parts[i]);
  const still = state() === before, elapsed = m.elapsed;
  e.resume();
  g.step(30);
  return { kept, still, goesOn: e.match === m && m.phase === 'fight' && m.elapsed > elapsed };
});
check('a change from the pause menu leaves the match as it was, and it goes on', paused.kept && paused.still && paused.goesOn, JSON.stringify(paused));

// ---- against a fresh start on the same setting -----------------------------------------------------
for (const q of ['low', 'medium']) {
  await t.game((q) => window.__game.engine.saveSettings({ quality: q }), q);
  await t.page.reload({ waitUntil: 'load' });
  await t.page.waitForFunction(() => window.__game);
  await t.game(() => window.__game.ready.then(() => window.__game.setManual(true)));
  await t.game(helpers);
  const fresh = await t.game((shown) => { window.__game.engine.bus.emit('ui:preview', shown); window.__game.step(160); return Q.stage(); }, start.shown);
  const was = (q === 'medium' ? later : after.low.stage).split('\n'), now = fresh.split('\n');
  check(`${q}: the same as a fresh start on ${q}`, was.join() === now.join(), [...was.filter((l) => !now.includes(l)), '|', ...now.filter((l) => !was.includes(l))].join('  ').slice(0, 400));
}

check('no page errors', t.errors.length === 0, t.errors.slice(0, 3).join(' | '));
await t.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASS');
process.exit(failures ? 1 : 0);
