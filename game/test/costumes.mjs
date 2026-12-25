// Pictures of every costume on its monster, for looking at: test/out/costumes-<monster>.png
//   node test/costumes.mjs [monster ...] [--quality=low] [--faces] [--states] [--close] [--no-build]
//   --faces: heads from three sides and in motion; --states: hit, rage, guard, locked, second player, puddle-small
import { execFileSync } from 'node:child_process';
import { open } from './harness.mjs';
import { COSTUMES } from '../src/monsters/wardrobe.js';

const argv = process.argv.slice(2), flag = (n) => argv.find((a) => a.startsWith(`--${n}`));
const names = argv.filter((a) => !a.startsWith('--')), quality = flag('quality')?.split('=')[1] || 'high';
const list = names.length ? names : Object.keys(COSTUMES);
if (!flag('no-build')) execFileSync('node', ['build.mjs', '--entry', 'test/monsters-viewer.entry.js', '--out', 'test/out/monsters-viewer.html'], { stdio: 'inherit' });

const VIEWS = {
  full: [
    { yaw: -18, anim: 'idle', t: 0.4 }, { yaw: 150, anim: 'idle', t: 0.4 }, { yaw: -62, anim: 'run', t: 0.2, speed: 45, phase: 1.3 },
    { yaw: -40, anim: 'light2', t: 0.45 }, { yaw: -58, anim: 'heavy', t: 0.47, zoom: 1.1 }, { yaw: -50, anim: 'knockdown', t: 1, ty: 0.3, zoom: 1.15, elev: 24 },
  ],
  faces: [
    { yaw: 0, anim: 'idle', t: 0.4, view: 'face' }, { yaw: -40, anim: 'idle', t: 0.4, view: 'face' }, { yaw: -90, anim: 'idle', t: 0.4, view: 'face' },
    { yaw: 180, anim: 'idle', t: 0.4, view: 'face' }, { yaw: -25, anim: 'taunt', t: 0.5, view: 'face' }, { yaw: -25, anim: 'hitHeavy', t: 0.25, view: 'face' },
  ],
  states: [
    { yaw: -25, anim: 'hitHeavy', t: 0.2, flash: true }, { yaw: -25, anim: 'idle', t: 0.4, rage: true }, { yaw: -25, anim: 'idle', t: 0.4, guard: 1 },
    { yaw: -25, anim: 'idle', t: 0.4, guard: 0, locked: true }, { yaw: -25, anim: 'idle', t: 0.4, variant: 1 }, { yaw: -25, anim: 'getup', t: 0.5 },
  ],
};
// kept apart from the rest: the tops of the shoulders and the wrists, close up
VIEWS.close = [
  { yaw: 90, anim: 'idle', t: 0.4, elev: 35, zoom: 0.5, ty: 0.6 }, { yaw: 0, anim: 'idle', t: 0.4, elev: 45, zoom: 0.5, ty: 0.6 }, { yaw: 180, anim: 'idle', t: 0.4, elev: 45, zoom: 0.5, ty: 0.6 },
  { yaw: -30, anim: 'idle', t: 0.4, elev: 10, zoom: 0.5, ty: 0.45 }, { yaw: 30, anim: 'light2', t: 0.45, elev: 10, zoom: 0.5, ty: 0.45 }, { yaw: -58, anim: 'heavy', t: 0.47, elev: 30, zoom: 0.5, ty: 0.4 },
];
const kind = flag('close') ? 'close' : flag('faces') ? 'faces' : flag('states') ? 'states' : 'full';

const t = await open('test/out/monsters-viewer.html', { width: 1500, height: 1000 });
await t.page.waitForFunction(() => window.__done, { timeout: 30000 });
for (const id of list) {
  const panels = COSTUMES[id].flatMap((c, i) => VIEWS[kind].map((v) => ({ id, costume: c.id, quality, env: i % 2 ? 'night' : 'sunset', ...v, label: `${c.name} ${v.anim}${v.variant ? ' P2' : ''}` })));
  const dim = await t.page.evaluate((spec) => window.viewer.sheet(spec), { panels, cols: VIEWS[kind].length, pw: 330, ph: 360 });
  await t.page.setViewport({ width: dim.width, height: dim.height });
  console.log(await t.shot(`test/out/costumes-${kind === 'full' ? '' : `${kind}-`}${quality === 'high' ? '' : `${quality}-`}${id}.png`));
}
if (t.errors.length) { console.log('ERRORS:', t.errors.slice(0, 5)); process.exitCode = 1; }
await t.close();
