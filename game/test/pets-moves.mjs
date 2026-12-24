// The new pets' specials and ultimates, sampled mid-move into one contact sheet per pet.
//   node test/pets-moves.mjs [id ...]
import { launch } from './engine-lib.mjs';
import { writeFileSync } from 'node:fs';
const ids = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const t = await launch({ stubs: '', out: 'test/out/engine-pets.html', width: 640, height: 400, build: !process.argv.includes('--no-build') });
for (const id of ids.length ? ids : ['kitty', 'kyla', 'shiloh', 'atreyu']) {
  const shots = [];
  for (const [move, gap, frames] of [['special', 40, [12, 40, 75, 100]], ['special', 100, [12, 40, 65, 100]], ['ultimate', 60, [30, 60, 110, 190]]]) {
    const start = await t.game(([id, move, gap]) => {
      const g = window.__game;
      g.start({ mode: 'versus', players: [{ monster: id, control: 'p1' }, { monster: 'yeti', control: 'p2' }], city: 'reno' });
      g.step(2);
      const m = g.engine.match; m.startFight(); m.dropT = 1e9; g.step(100, 1 / 60, 10);
      const a = m.fighters[0], b = m.fighters[1];
      g.teleport(0, -20, 0); g.teleport(1, -20 + gap, 0);
      a.yaw = Math.PI / 2;
      g.step(30, 1 / 60, 10);
      g.setMeter(0, { rage: 1, energy: 1 });
      g.step(2);
      window.__hp = b.hp;
      g.press(0, { [move]: true }, 2);
      return { states: [a.state] };
    }, [id, move, gap]);
    let at = 0;
    for (const f of frames) {
      await t.game((n) => window.__game.step(n, 1 / 60, 2), f - at);
      at = f;
      shots.push(await t.page.screenshot({ encoding: 'base64' }));
    }
    const r = await t.game(() => {
      const g = window.__game, m = g.engine.match;
      let n = 0;
      while (['special', 'ultimate'].includes(m.fighters[0].state) && n++ < 400) g.step(1, 1 / 60, 0);
      g.step(60, 1 / 60, 0);
      return { dealt: Math.round(window.__hp - m.fighters[1].hp), extra: n, state: m.fighters[0].state, live: m.projectiles.live.length, toys: m.pickups.items.length };
    });
    console.log(id, move, gap, start.states, JSON.stringify(r));
  }
  const sheet = await t.page.evaluate(async (list) => {
    const c = document.createElement('canvas'); c.width = 640 * 4; c.height = 400 * 3;
    const x = c.getContext('2d');
    for (const [i, b] of list.entries()) { const im = new Image(); im.src = 'data:image/png;base64,' + b; await im.decode(); x.drawImage(im, (i % 4) * 640, Math.floor(i / 4) * 400); }
    return c.toDataURL('image/jpeg', 0.85).split(',')[1];
  }, shots);
  writeFileSync(`test/out/pets-${id}.jpg`, Buffer.from(sheet, 'base64'));
}
console.log(t.errors);
await t.close();
