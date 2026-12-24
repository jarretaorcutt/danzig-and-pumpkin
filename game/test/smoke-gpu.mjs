import { execFileSync } from 'node:child_process';
import { open } from './harness.mjs';

execFileSync('node', ['build.mjs', '--entry', 'test/smoke-gpu.entry.js', '--out', 'test/out/smoke-gpu.html'], { stdio: 'inherit' });
const t = await open('test/out/smoke-gpu.html', { width: 800, height: 450 });
await t.page.waitForFunction(() => window.__done, { timeout: 30000 });
console.log('GPU:', await t.page.evaluate(() => window.__gpu));
console.log('errors:', t.errors);
await t.shot('test/out/smoke-gpu.png');
await t.close();
