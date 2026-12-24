// Looks at the monsters inside the real game: `node test/monsters-integ.mjs`.
import { launch } from './engine-lib.mjs';

const t = await launch({ stubs: '', out: 'test/out/monsters-integ.html' });
try {
  await t.step(30, 1 / 60, 6);
  await t.game(() => window.__game.start({ mode: 'versus', players: [{ monster: 'danzig', control: 'p1' }, { monster: 'pumpkin', control: 'cpu' }], city: 'reno', difficulty: 'easy' }));
  await t.step(60, 1 / 60, 6);
  console.log(await t.shot('test/out/monsters-integ-intro.png'));
  await t.step(200, 1 / 60, 6);
  console.log(await t.shot('test/out/monsters-integ-fight.png'));
  // let the banner clear and look at normal play, then a close exchange
  await t.step(150, 1 / 60, 6);
  console.log(await t.shot('test/out/monsters-integ-play.png'));
  await t.game(() => { const g = window.__game; const a = g.engine.match.fighters[0]; g.teleport(1, a.pos.x + 18, a.pos.z); });
  await t.step(20);
  await t.game(() => window.__game.press(0, { heavy: true }, 1));
  await t.step(20);
  console.log(await t.shot('test/out/monsters-integ-hit.png'));
  const s = await t.snap();
  console.log(s.state, s.render, 'errors', JSON.stringify([...s.errors, ...t.errors]).slice(0, 2000));
} finally {
  await t.close();
}
