// Every ultimate with the real monsters and effects, mid-move.
import { launch } from './engine-lib.mjs';
const t = await launch({ stubs: '', out: 'test/out/engine-real.html' });
const when = { danzig: 70, pumpkin: 75, tessie: 100, clawdius: 75, yeti: 70, sucktron: 110 };
for (const [i, id] of Object.keys(when).entries()) {
  const r = await t.game(([id, frames, city]) => {
    const g = window.__game;
    const foe = id === 'danzig' ? 'pumpkin' : 'danzig';
    g.start({ mode: 'versus', players: [{ monster: id, control: 'p1' }, { monster: foe, control: 'p2' }], city });
    g.step(2);
    const m = g.engine.match; m.startFight(); m.dropT = 1e9; g.step(100, 1 / 60, 10);
    const a = m.fighters[0], b = m.fighters[1];
    g.teleport(1, a.pos.x + 52, a.pos.z);
    a.yaw = Math.PI / 2;
    g.step(30, 1 / 60, 10);
    g.setMeter(0, { rage: 1 });
    g.step(2);
    g.press(0, { ultimate: true }, 2);
    g.step(frames, 1 / 60, 3);
    return { state: a.state, foeHp: Math.round(b.hp) };
  }, [id, when[id], i % 2 ? 'sanfrancisco' : 'reno']);
  console.log(id, JSON.stringify(r));
  await t.shot(`test/out/engine-ult-real-${id}.png`);
}
console.log(t.errors);
await t.close();
