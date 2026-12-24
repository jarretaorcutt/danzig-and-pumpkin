// Runs the real game (src/main.js, no stubs) and drives it with real key presses, the way a player would.
//   node test/ui-integration.mjs
import { execFileSync } from 'node:child_process';
import { open } from './harness.mjs';

execFileSync('node', ['build.mjs', '--entry', 'src/main.js', '--out', 'test/out/ui-integration.html'], { stdio: 'inherit' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t = await open('test/out/ui-integration.html', { width: 1280, height: 720 });
const { page } = t;
const state = () => page.evaluate(() => {
  const s = window.__game.snapshot();
  return { screen: s.screen, mode: s.mode, state: s.state, city: s.city, fighters: s.fighters.map((f) => `${f.id}:${f.control}`), fps: s.fps };
});
const key = async (...codes) => {
  for (const code of codes) {
    await page.keyboard.press(code, { delay: 30 });
    await sleep(260);
  }
};
const shot = (name) => t.shot(`test/out/ui-int-${name}.png`);
const log = async (label) => console.log(label.padEnd(22), JSON.stringify(await state()));

await page.waitForFunction(() => window.__game?.snapshot().screen === 'title', { timeout: 90000 });
await sleep(1500);
await log('title');
await shot('title');
await key('Enter');
await log('menu');
await shot('menu');
await key('KeyS', 'Enter'); // versus
await sleep(900);
await log('select');
await shot('select');
await key('Enter', 'Enter', 'Enter'); // lock P1, lock the CPU, NEXT
await sleep(900);
await log('city');
await shot('city');
await key('KeyD', 'Enter'); // San Francisco
await sleep(900);
await shot('city-sf');
await key('Enter'); // FIGHT!
await sleep(1400);
await log('intro');
await shot('intro');
await page.waitForFunction(() => window.__game.snapshot().state === 'fight', { timeout: 30000 }).catch(() => {});
await sleep(500);
await log('fight');
await shot('fight');
await key('Escape');
await log('paused');
await shot('pause');
await key('Escape');
await log('resumed by Escape');
await key('KeyP');
await log('paused by P');
await key('KeyP');
await log('resumed by P');
await key('Escape', 'KeyS', 'KeyS', 'KeyS', 'Enter'); // options from pause
await log('options in match');
await shot('options-in-match');
await key('Escape');
await log('back to pause');
await sleep(300);
await key('KeyS', 'Enter'); // quit to menu (below OPTIONS)
await sleep(900);
await log('quit');
await shot('quit');

// Story: card, then the fight.
await key('KeyW', 'Enter'); // story
await sleep(700);
await key('Enter', 'Enter', 'Enter');
await sleep(2200);
await log('story card');
await shot('story-card');
await key('Enter');
await sleep(1500);
await log('story intro');
await shot('story-intro');

console.log('errors:', t.errors.length ? t.errors.slice(0, 10) : 'none');
await t.close();
