// node test/world-trace.mjs <city> <wallX> <z> : hit-by-hit log of smashing one wall.
import { open } from './harness.mjs';
const [city, x, z] = process.argv.slice(2);
const t = await open('test/out/world-check.html', { width: 640, height: 360 });
await t.page.waitForFunction(() => window.__ready, { timeout: 60000 });
console.log('[reach, dz, blocks, collapsed, standing]', JSON.stringify(await t.page.evaluate((c, a, b) => window.__check.trace(c, a, b), city, +x, +z)));
console.log('errors:', t.errors.slice(0, 4));
await t.close();
