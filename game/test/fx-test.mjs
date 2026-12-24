// Builds the FX bench and drives it in headless Chrome.
//   node test/fx-test.mjs [scenario ...] [--stress] [--robust] [--all]
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { open } from './harness.mjs';

execFileSync('node', ['build.mjs', '--entry', 'test/fx-test.entry.js', '--out', 'test/out/fx-test.html', '--stubs', 'monsters,world,audio,ui', '--no-minify'], { stdio: 'inherit' });

const PLAN = {
  dust: [0.12, 0.5, 1.2],
  debris: [0.15, 0.6, 1.6],
  explosion: [0.05, 0.3, 1.0],
  explosionSmall: [0.1, 0.5, 1.4],
  sparks: [0.06, 0.18, 0.4],
  impactLight: [0.02, 0.08, 0.18],
  impactHeavy: [0.02, 0.1, 0.24],
  impactColor: [0.03, 0.1, 0.22],
  shockwave: [0.08, 0.3, 0.8],
  sonic: [0.12, 0.35, 0.65],
  fire: [0.3, 1.2, 3],
  smoke: [0.6, 2, 4],
  splash: [0.12, 0.4, 0.9],
  glass: [0.1, 0.35, 0.8],
  beam: [0.07, 0.4, 1.1],
  beamOthers: [0.07, 0.5, 1.1],
  aura: [0.15, 0.8, 1.6],
  auraPurple: [0.15, 0.8, 1.6],
  trail: [0.25, 0.7, 1.3],
  text: [0.06, 0.3, 0.85],
  collapse: [0.2, 0.6, 1.5],
  projectiles: [0.2, 0.33, 0.47],
};
const CAMS = {
  impactLight: { cam: [-6, 26, 62], target: [-6, 14, 0] },
  impactHeavy: { cam: [-6, 28, 70], target: [-6, 14, 0] },
  projectiles: { cam: [0, 14, 42], target: [0, 10.5, 0] },
};

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith('--')));
let names = args.filter((a) => !a.startsWith('--'));
if (flags.has('--all')) names = Object.keys(PLAN);

const t = await open('test/out/fx-test.html', { width: 1280, height: 720 });
const save = (file, url) => writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
try {
  await t.page.waitForFunction(() => window.__done, { timeout: 60000 });
  for (const name of names) {
    const url = await t.page.evaluate((n, times, opt) => window.__test.sheet(n, times, opt), name, PLAN[name], CAMS[name] || {});
    save(`test/out/fx-${name}.png`, url);
    console.log(`test/out/fx-${name}.png`);
  }
  if (flags.has('--nobloom')) {
    for (const name of ['explosion', 'impactHeavy', 'beam']) {
      const url = await t.page.evaluate((n, times, opt) => window.__test.sheet(n, times, opt), name, PLAN[name], { ...(CAMS[name] || {}), bloom: false, skies: ['dark', 'day'] });
      save(`test/out/fx-nobloom-${name}.png`, url);
      console.log(`test/out/fx-nobloom-${name}.png`);
    }
  }
  if (flags.has('--day')) {
    for (const name of ['explosion', 'impactHeavy', 'beam', 'shockwave', 'sonic']) {
      const url = await t.page.evaluate((n, times, opt) => window.__test.sheet(n, times, opt), name, PLAN[name], { ...(CAMS[name] || {}), skies: ['day'] });
      save(`test/out/fx-day-${name}.png`, url);
      console.log(`test/out/fx-day-${name}.png`);
    }
  }
  if (flags.has('--robust')) {
    console.log('robustness problems:', await t.page.evaluate(() => window.__test.robustness()));
    console.log('shake:', await t.page.evaluate(() => window.__test.shakeProbe()));
  }
  if (flags.has('--stress')) {
    for (const effects of [false, true]) {
      const r = await t.page.evaluate((e) => window.__test.stress(360, { effects: e }), effects);
      save(`test/out/fx-stress-${effects ? 'on' : 'off'}.png`, r.image);
      delete r.image;
      console.log(effects ? 'STRESS' : 'BASELINE (no effects)', JSON.stringify(r, (k, v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v)));
    }
  }
} finally {
  console.log('page errors:', t.errors.length ? t.errors : 'none');
  const warnings = t.logs.filter((l) => /warn|error/i.test(l.slice(0, 8)));
  if (warnings.length) console.log('warnings:', warnings.slice(0, 20));
  await t.close();
}
