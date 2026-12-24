// Real game: fast-forwards a Rampage and a CPU Versus to their real results screens, then leaves them by keyboard.
//   node test/ui-integration.mjs && node test/ui-integration-results.mjs
import { open } from './harness.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t = await open('test/out/ui-integration.html', { width: 1280, height: 720 });
const { page } = t;
await page.waitForFunction(() => window.__game?.snapshot().screen === 'title', { timeout: 90000 });
const snap = () => page.evaluate(() => {
  const s = window.__game.snapshot();
  return { screen: s.screen, mode: s.mode, state: s.state, round: s.round, timer: s.timer, title: s.results?.title, score: s.score };
});

async function finish(name, config, next) {
  await page.evaluate((c) => {
    window.__game.engine.ui.show('menu');
    window.__game.setManual(true);
    window.__game.start(c);
  }, config);
  let s = await snap();
  for (let i = 0; i < 80 && s.screen !== 'results'; i++) {
    await page.evaluate(() => window.__game.step(600));
    s = await snap();
  }
  console.log(name, 'ended', JSON.stringify(s));
  await page.evaluate(() => window.__game.setManual(false));
  await sleep(2200);
  await t.shot(`test/out/ui-int-results-${name}.png`);
  for (const code of next) {
    await page.keyboard.press(code, { delay: 30 });
    await sleep(500);
  }
  console.log(name, 'after', next.join(' '), JSON.stringify(await snap()));
}

await finish('rampage', { mode: 'rampage', players: [{ monster: 'pumpkin', control: 'p1' }], city: 'sanfrancisco', difficulty: 'easy' }, ['Enter']);
await finish('versus', { mode: 'versus', players: [{ monster: 'danzig', control: 'cpu' }, { monster: 'sucktron', control: 'cpu' }], city: 'reno', difficulty: 'hard' }, ['KeyD', 'Enter']);
console.log('errors:', t.errors.length ? t.errors.slice(0, 8) : 'none');
await t.close();
