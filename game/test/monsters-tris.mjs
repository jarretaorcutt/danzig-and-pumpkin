// Node-side check of triangle budget per section and build time (no GPU needed).
import * as esbuild from 'esbuild';
import { writeFileSync, mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
mkdirSync('test/out', { recursive: true });
const code = `
import { MeshBuilder } from '../../src/monsters/lib/builder.js';
import { createMonster } from '../../src/monsters/index.js';
const log = [];
const wrap = (name) => { const f = MeshBuilder.prototype[name]; MeshBuilder.prototype[name] = function (...a) { const t = this.I.length; const r = f.apply(this, a); log.push([name, (this.I.length - t) / 3]); return r; }; };
['addClay', 'addTufts', 'addTube', 'addSheet', 'addGeometry'].forEach(wrap);
for (const id of process.argv.slice(2)) {
  for (const quality of ['high', 'medium', 'low']) {
    log.length = 0;
    const t0 = performance.now();
    const m = createMonster(id, { quality });
    const ms = performance.now() - t0;
    const sum = {};
    for (const [n, t] of log) sum[n] = (sum[n] || 0) + t;
    console.log(id, quality, 'tris', m.triangles, 'ms', Math.round(ms), quality === 'high' ? JSON.stringify(sum) : '');
    if (quality === 'high') console.log('  clay', log.filter((l) => l[0] === 'addClay').map((l) => l[1]).join(' '), '| tufts', log.filter((l) => l[0] === 'addTufts').map((l) => l[1]).join(' '));
  }
}
`;
writeFileSync('test/out/monsters-tris.entry.js', code);
await esbuild.build({ entryPoints: ['test/out/monsters-tris.entry.js'], bundle: true, platform: 'node', format: 'esm', outfile: 'test/out/monsters-tris.bundle.mjs', logLevel: 'warning' });
const argv = process.argv.slice(2);
process.argv = [process.argv[0], 'x', ...(argv.length ? argv : ['danzig'])];
await import(pathToFileURL('test/out/monsters-tris.bundle.mjs').href);
