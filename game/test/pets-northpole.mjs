// A real fight at the North Pole, drawn, plus a time-per-frame reading.
import { launch } from './engine-lib.mjs';
import { writeFileSync } from 'node:fs';
const t = await launch({ stubs: '', out: 'test/out/engine-pets.html', width: 960, height: 540, build: false });
await t.game(() => {
  const g = window.__game;
  g.start({ mode: 'ffa', players: ['shiloh', 'kyla', 'atreyu', 'kitty'].map((m, i) => ({ monster: m, control: i ? 'cpu' : 'cpu' })), city: 'northpole', skipCard: true });
});
const shots = [];
for (let i = 0; i < 9; i++) {
  const s = await t.game(() => { const g = window.__game; for (let k = 0; k < 4; k++) g.setMeter(k, { energy: 1, rage: 1 }); g.step(200, 1 / 60, 8); const m = g.engine.match; return { states: m.fighters.map((f) => f.id + ':' + f.state), wrecked: Math.round(m.city.destructionPercent()) }; });
  console.log(JSON.stringify(s));
  shots.push(await t.page.screenshot({ encoding: 'base64' }));
}
const sheet = await t.page.evaluate(async (list) => {
  const c = document.createElement('canvas'); c.width = 2880; c.height = 1620;
  const x = c.getContext('2d');
  for (const [i, b] of list.entries()) { const im = new Image(); im.src = 'data:image/png;base64,' + b; await im.decode(); x.drawImage(im, (i % 3) * 960, Math.floor(i / 3) * 540); }
  return c.toDataURL('image/jpeg', 0.85).split(',')[1];
}, shots);
writeFileSync('test/out/pets-northpole.jpg', Buffer.from(sheet, 'base64'));
console.log('errors', t.errors);
await t.close();
