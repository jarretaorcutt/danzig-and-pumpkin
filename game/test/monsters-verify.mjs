// Contract checks for src/monsters in headless Chrome.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { open } from './harness.mjs';

execFileSync('node', ['build.mjs', '--entry', 'test/monsters-verify.entry.js', '--out', 'test/out/monsters-verify.html'], { stdio: 'inherit' });
const t = await open('test/out/monsters-verify.html', { width: 800, height: 600 });
try {
  await t.page.waitForFunction(() => window.__done, { timeout: 30000 });
  const { fails, report } = await t.page.evaluate(() => window.verify());
  writeFileSync('test/out/monsters-verify.json', JSON.stringify({ fails, report, errors: t.errors }, null, 2));
  for (const [id, r] of Object.entries(report)) {
    const deep = Object.entries(r.sink).filter(([, y]) => y < -1.5).map(([a, y]) => `${a}:${y}(${r.culprit[a]})`);
    console.log(`${id}: build ${r.buildMs}ms tris ${r.tris} (med ${r.medium.tris}, low ${r.low.tris}) update ${r.updateMs}ms downTop ${r.downTop}`);
    console.log(`  below ground >1.5m: ${deep.join(' ') || 'none'}`);
    console.log(`  grabAtHit ${r.grabAtHit} releaseCarry ${r.releaseCarry}`);
  }
  console.log('lowest hand point', JSON.stringify(await t.page.evaluate(() => window.hands())));
  console.log(`FAILS (${fails.length}):`, fails.join('\n  '));
  console.log('ERRORS:', t.errors.join('\n') || 'none');
} finally {
  await t.close();
}
