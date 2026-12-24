// node test/world-integration.mjs : my cities inside the real game (every other module as it currently is).
import { execFileSync } from 'node:child_process';
import { open } from './harness.mjs';

execFileSync('node', ['build.mjs', '--out', 'test/out/world-integration.html'], { stdio: 'inherit' });
for (const city of ['reno', 'sanfrancisco']) {
  const t = await open('test/out/world-integration.html', { width: 1280, height: 720, query: '?autotest' });
  await t.page.waitForFunction(() => window.__game, { timeout: 60000 });
  await t.page.evaluate(async () => { await window.__game.ready; });
  await t.page.evaluate((c) => {
    const g = window.__game;
    g.setManual(true);
    g.start({ mode: 'versus', city: c, players: [{ monster: 'danzig', human: false }, { monster: 'pumpkin', human: false }], skipCard: true, difficulty: 'hard' });
  }, city);
  const run = (seconds) => t.page.evaluate((n) => { window.__game.step(n, 1 / 60, 0); return window.__game.snapshot(); }, Math.round(seconds * 60));
  const shot = async (name) => t.shot(`test/out/world-integration-${city}-${name}.png`);
  await run(7);
  await shot('fight');
  let s;
  for (let i = 0; i < 6; i++) s = await run(10);
  await shot('later');
  console.log(city, JSON.stringify({ state: s.state, destruction: s.destruction, fps: s.fps, calls: s.render.calls, triangles: s.render.triangles, camera: s.camera, fighters: s.fighters.map((f) => ({ id: f.id, hp: Math.round(f.hp), state: f.state, y: Math.round(f.y ?? f.pos?.y ?? 0) })), errors: s.errors.slice(0, 4) }));
  console.log('harness errors:', t.errors.slice(0, 5));
  await t.close();
}
