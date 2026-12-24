// A lost story stage gets gentler on retry (capped); pausing and restarting does not.
import { launch } from './engine-lib.mjs';
const t = await launch();
const r = await t.game(() => {
  const g = window.__game;
  const foeHp = () => Math.round(g.engine.match.fighters.find((f) => f.team === 1).maxHp);
  g.start({ mode: 'story', players: [{ monster: 'danzig', control: 'p1' }] });
  const hp = [foeHp()];
  g.engine.bus.emit('ui:next');
  g.step(200);
  g.engine.bus.emit('ui:restart'); // restart mid-fight
  const midFight = foeHp();
  for (let i = 0; i < 5; i++) {
    g.step(200);
    g.engine.match.startFight();
    g.setMeter(0, { hp: 0 });
    for (let k = 0; k < 2000 && g.engine.match.phase !== 'ended'; k++) g.step(1);
    g.engine.bus.emit('ui:rematch');
    hp.push(foeHp());
  }
  g.start({ mode: 'story', players: [{ monster: 'danzig', control: 'p1' }] });
  return { hp, midFight, fresh: foeHp() };
});
const ok = r.midFight === r.hp[0] && r.hp[1] < r.hp[0] && r.hp[2] < r.hp[1] && r.hp[3] < r.hp[2] && r.hp[4] === r.hp[3] && r.fresh === r.hp[0];
console.log(`${ok ? 'PASS' : 'FAIL'}  story retry mercy`, JSON.stringify(r));
console.log('errors', JSON.stringify([...(await t.snap()).errors, ...t.errors]));
await t.close();
