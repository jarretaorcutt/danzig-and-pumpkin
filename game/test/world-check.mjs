// node test/world-check.mjs : proves the City interface and the destruction rules.
import { execFileSync } from 'node:child_process';
import { open } from './harness.mjs';

execFileSync('node', ['build.mjs', '--entry', 'test/world-check.entry.js', '--out', 'test/out/world-check.html', '--stubs', 'fx,monsters,audio,ui'], { stdio: 'inherit' });

const t = await open('test/out/world-check.html', { width: 640, height: 360 });
await t.page.waitForFunction(() => window.__ready, { timeout: 60000 });
let failed = 0;
for (const [city, quality] of [['reno', 'high'], ['sanfrancisco', 'high'], ['reno', 'low'], ['sanfrancisco', 'medium'],
  ['tahoe', 'high'], ['mountrose', 'high'], ['northpole', 'high'], ['tahoe', 'low'], ['mountrose', 'low']]) {
  const res = await t.page.evaluate((c, q) => window.__check.checkCity(c, q), city, quality);
  failed += res.fails.length;
  console.log(JSON.stringify(res));
}
const marks = await t.page.evaluate(() => window.__check.landmarks());
if (!marks.balloons || marks.twice || Object.values(marks.blows).some((n) => typeof n !== 'number')) failed++;
console.log('reno landmarks (blows to bring down) and balloons:', JSON.stringify(marks));
const leaks = await t.page.evaluate(() => window.__check.leakCheck());
console.log('memory after each build/dispose [geometries, textures]:', JSON.stringify(leaks));
for (const city of ['reno', 'sanfrancisco', 'tahoe', 'mountrose']) {
  const rows = await t.page.evaluate((c) => window.__check.toughness(c), city);
  console.log(`${city} [wallX, midZ, height, wallWidth, smashes]:`, JSON.stringify(rows));
}
console.log('errors:', t.errors.slice(0, 6));
console.log(failed ? `FAILED ${failed} checks` : 'ALL CHECKS PASSED');
await t.close();
