// Shared helpers for the engine tests: build with stubs, open in headless Chrome, drive window.__game.
import { execFileSync } from 'node:child_process';
import { open } from './harness.mjs';

export const STUBS = 'monsters,world,fx,audio,ui';

export async function launch({ stubs = STUBS, out = 'test/out/engine.html', width = 1280, height = 720, build = true } = {}) {
  if (build) {
    const args = ['build.mjs', '--entry', 'test/engine-main.entry.js', '--out', out, '--no-minify'];
    if (stubs) args.push('--stubs', stubs);
    execFileSync('node', args, { stdio: 'inherit' });
  }
  const t = await open(out, { width, height, query: '?autotest=1' });
  try {
    await t.page.waitForFunction(() => window.__game, { timeout: 30000 });
    await t.page.evaluate(() => window.__game.ready.then(() => window.__game.setManual(true)));
  } catch (err) {
    console.log('boot failed', t.errors, t.logs.slice(-20));
    throw err;
  }
  t.game = (fn, arg) => t.page.evaluate(fn, arg);
  t.snap = () => t.page.evaluate(() => window.__game.snapshot());
  t.step = (n, dt, every) => t.page.evaluate((a) => window.__game.step(a[0], a[1] || 1 / 60, a[2] || 0), [n, dt, every]);
  return t;
}
