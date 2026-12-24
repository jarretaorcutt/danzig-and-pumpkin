// Renders every synthesized effect in src/audio/sfx.js to raw float files. make-sfx.py reads them as
// loudness targets and as quiet identity layers.   node tools/sfx-dump.mjs <output folder>
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { open } from '../test/harness.mjs';

const dir = process.argv[2];
if (!dir) throw new Error('usage: node tools/sfx-dump.mjs <output folder>');
mkdirSync(dir, { recursive: true });
execFileSync('node', ['build.mjs', '--entry', 'tools/sfx-dump.entry.js', '--out', 'test/out/sfx-dump.html'], { stdio: 'inherit' });
const t = await open('test/out/sfx-dump.html', { width: 200, height: 200 });
for (const [n, v] of await t.page.evaluate(() => window.__list)) {
  const ch = await t.page.evaluate((a, b) => window.__one(a, b), n, v);
  ch.forEach((c, i) => writeFileSync(join(dir, `${n}-${v}-${i}.f32`), Buffer.from(c, 'base64')));
}
await t.close();
