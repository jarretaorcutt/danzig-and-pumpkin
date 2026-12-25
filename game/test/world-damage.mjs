// node test/world-damage.mjs <reno|sanfrancisco> : screenshots while the city is being wrecked.
import { execFileSync } from 'node:child_process';
import { open } from './harness.mjs';

const city = process.argv[2] || 'reno';
execFileSync('node', ['build.mjs', '--entry', 'test/world-view.entry.js', '--out', 'test/out/world-view.html', '--stubs', 'fx,monsters,audio,ui'], { stdio: 'inherit' });

const PLAN = {
  reno: {
    view: [20, 52, 96, -12, 26, -60, 50],
    chew: [[-44, -92], [44, -92], [-76, -12]],
    topple: [[-53, -92], [78, -12]],
    after: [70, 110, 140, -10, 0, -50],
    close: [-20, 20, -20, -60, 16, -90, 55],
  },
  sanfrancisco: {
    view: [24, 58, 80, -10, 30, -100, 52],
    chew: [[-72, -100], [50, -100], [0, -205]],
    topple: [[-56, -112], [58, -112]],
    after: [90, 120, 130, -10, 0, -80],
    close: [-6, 22, -52, -46, 18, -112, 58],
  },
  tahoe: {
    view: [30, 52, 84, 60, 28, -70, 52],
    chew: [[74, -78], [132, -78], [14, -56]],
    topple: [[74, -80], [132, -80]],
    after: [60, 110, 140, 20, 0, -60],
    close: [20, 24, -20, 80, 14, -90, 58],
  },
}[city];

const t = await open('test/out/world-view.html', { width: 1280, height: 720, query: `?city=${city}` });
await t.page.waitForFunction(() => window.__ready, { timeout: 60000 });

// punch chunks out of walls without toppling yet
await t.page.evaluate((p) => {
  const { city: c, THREE } = window.__w;
  const v = new THREE.Vector3();
  window.__w.view(...p.view);
  for (const [x, z] of p.chew) {
    for (const [dx, y] of [[0, 10], [6, 26], [-4, 44]]) c.damage(v.set(x + dx, y, z + 18), 11, 70, new THREE.Vector3(0, 0, -1));
  }
  window.__w.step(24);
}, PLAN);
await t.shot(`test/out/world-${city}-dmg1-holes.png`);

await t.page.evaluate((p) => {
  const { city: c, THREE } = window.__w;
  const v = new THREE.Vector3();
  for (const [x, z] of p.topple) {
    for (let dx = -24; dx <= 24; dx += 12) for (let dz = -24; dz <= 24; dz += 12) c.damage(v.set(x + dx, 8, z + dz), 11, 80, null);
  }
  window.__w.step(34);
}, PLAN);
await t.shot(`test/out/world-${city}-dmg2-collapsing.png`);

await t.page.evaluate((p) => {
  window.__w.step(45);
}, PLAN);
await t.shot(`test/out/world-${city}-dmg3-falling.png`);

await t.page.evaluate((p) => {
  const { city: c, THREE } = window.__w;
  const v = new THREE.Vector3();
  for (let x = -90; x <= 90; x += 26) for (let z = -120; z <= 0; z += 30) c.damage(v.set(x, 10, z), 22, 120, null);
  window.__w.step(420);
  window.__w.view(...p.after);
}, PLAN);
await t.shot(`test/out/world-${city}-dmg4-aftermath.png`);
await t.page.evaluate((p) => window.__w.view(...p.close), PLAN);
await t.shot(`test/out/world-${city}-dmg5-rubble.png`);
console.log(await t.page.evaluate(() => ({ destroyed: window.__w.city.destructionPercent(), ...window.__w.info(), events: window.__w.events, frameMs: window.__w.frameMs(30) })));
console.log('errors:', t.errors.slice(0, 5));
await t.close();
