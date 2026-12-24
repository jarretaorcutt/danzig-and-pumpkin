// Builds the game, plays every mode in headless Chrome and fails on any error.   npm test
import { execFileSync } from 'node:child_process';
import { open } from './harness.mjs';

execFileSync(process.execPath, ['build.mjs', '--out', 'test/out/smoke.html'], { stdio: 'inherit' });
const cpu = (...ids) => ids.map((monster) => ({ monster, control: 'cpu' }));
const runs = {
  versus: { mode: 'versus', city: 'reno', players: cpu('danzig', 'pumpkin') },
  ffa: { mode: 'ffa', city: 'sanfrancisco', players: cpu('tessie', 'clawdius', 'yeti', 'sucktron') },
  rampage: { mode: 'rampage', city: 'sanfrancisco', players: [{ monster: 'pumpkin', control: 'p1' }] },
  story: { mode: 'story', stage: 0, players: [{ monster: 'danzig', control: 'p1' }], skipCard: true },
};
let failed = 0;
await Promise.all(Object.entries(runs).map(async ([name, config]) => {
  const t = await open('test/out/smoke.html', { width: 960, height: 540, query: '?autotest=1' });
  try {
    await t.page.evaluate(() => window.__game.ready);
    const s = await t.page.evaluate((c) => {
      const g = window.__game;
      g.setManual(true); g.start(c);
      for (let i = 0; i < 20; i++) { g.press(0, { x: i % 3 - 1, y: 1, light: i % 2 === 0, heavy: i % 2 === 1 }, 10); g.step(90, 1 / 60, 30); }
      return g.snapshot();
    }, config);
    const moved = s.mode === name && s.time > 5;
    const errors = [...t.errors, ...s.errors];
    if (!moved || errors.length) failed++;
    console.log(`${moved && !errors.length ? 'ok  ' : 'FAIL'} ${name}  time ${s.time?.toFixed?.(1)}  screen ${s.screen}`, errors.slice(0, 3));
  } catch (err) { failed++; console.log(`FAIL ${name}`, err.message); }
  await t.close();
}));
process.exit(failed ? 1 : 0);
