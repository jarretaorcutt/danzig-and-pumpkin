import { launch } from './engine-lib.mjs';

const t = await launch();
await t.step(30);
await t.shot('test/out/engine-title.png');
await t.game(() => window.__game.start({ mode: 'versus', players: [{ monster: 'danzig', control: 'p1' }, { monster: 'tessie', control: 'cpu' }], city: 'reno', difficulty: 'normal' }));
await t.step(40);
await t.shot('test/out/engine-intro.png');
await t.step(200);
let s = await t.snap();
console.log(s.state, s.fighters.map((f) => `${f.id}:${f.hp}@${f.x},${f.z} ${f.action}`).join(' | '));
await t.shot('test/out/engine-fight.png');
await t.step(600);
s = await t.snap();
console.log(s.state, s.round, s.fighters.map((f) => `${f.id}:${f.hp} ${f.action} w${f.wins}`).join(' | '), s.memory, s.render);
await t.shot('test/out/engine-fight2.png');
console.log('errors', t.errors);
await t.close();
