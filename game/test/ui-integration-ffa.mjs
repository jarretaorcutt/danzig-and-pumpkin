// Real game: the four-monster select preview, to check the side panels against the 3D models.
//   node test/ui-integration.mjs && node test/ui-integration-ffa.mjs
import { open } from './harness.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t = await open('test/out/ui-integration.html', { width: 1280, height: 720 });
const { page } = t;
await page.waitForFunction(() => window.__game?.snapshot().screen === 'title', { timeout: 90000 });
for (const code of ['Enter', 'KeyS', 'KeyS', 'Enter']) {
  await page.keyboard.press(code, { delay: 30 });
  await sleep(400);
}
await sleep(3500);
await t.shot('test/out/ui-int-select-ffa.png');
console.log('errors:', t.errors.length ? t.errors.slice(0, 8) : 'none');
await t.close();
