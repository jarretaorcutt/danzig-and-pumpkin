// Build the world test bench and take screenshots.
//   node test/world-shots.mjs reno [view names...]
import { execFileSync } from 'node:child_process';
import { open } from './harness.mjs';

const city = process.argv[2] || 'reno';
const night = process.argv.includes('--night'); // for cities that also have a daytime look
const only = process.argv.slice(3).filter((a) => a !== '--night');

execFileSync('node', ['build.mjs', '--entry', 'test/world-view.entry.js', '--out', 'test/out/world-view.html', '--stubs', 'fx,monsters,audio,ui'], { stdio: 'inherit' });

const VIEWS = {
  reno: {
    main: [0, 62, 138, 0, 30, -40],
    arch: [-18, 16, 40, 2, 34, -55, 62],
    eye: [-70, 26, 22, 30, 20, -30, 55],
    high: [130, 170, 210, -10, 0, -30],
    dome: [-10, 60, -80, -70, 18, -190],
    river: [-95, 38, 130, 10, 8, 55],
    clown: [20, 40, 20, 58, 34, -58],
    north: [0, 120, 60, 0, 40, -200, 55],
  },
  sanfrancisco: {
    main: [10, 62, 140, 0, 34, -60],
    bridge: [60, 70, 40, -60, 50, -420],
    eye: [-70, 26, 22, 30, 24, -40, 55],
    high: [150, 190, 240, -10, 0, -50],
    painted: [-180, 34, 62, -178, 14, -24],
    coit: [90, 45, -20, 172, 30, -104],
    ferry: [-20, 38, -116, 12, 26, -200],
    west: [120, 80, 60, -200, 40, -60],
  },
  tahoe: {
    main: [0, 62, 138, 0, 30, -40],
    high: [130, 170, 210, -10, 0, -30],
    eye: [-70, 26, 22, 30, 20, -30, 55],
  },
  // ---
  mountrose: {
    main: [0, 62, 138, 0, 30, -40],
    high: [130, 170, 210, -10, 0, -30],
    eye: [-70, 26, 22, 30, 20, -30, 55],
    slopes: [6, 44, 30, -20, 46, -240, 55],
    park: [128, 46, -92, 180, 16, -190, 60],
    jump: [-18, 34, -96, -90, 32, -210, 55],
    lifts: [96, 34, 12, 28, 24, -60, 52],
    square: [40, 20, 60, -70, 16, -20, 55],
    rink: [44, 34, 140, -20, 6, 80, 50],
    parking: [-90, 40, 250, 10, 6, 150, 50],
    lake: [40, 96, 0, 400, 0, 60, 50],
    signs: [-20, 14, 74, -47, 12, 36, 40],
    top: [0, 420, 40, 0, 0, -30, 50],
  },
  // ---
  northpole: {
    main: [0, 62, 138, 0, 30, -40],
    high: [130, 170, 210, -10, 0, -30],
    eye: [-20, 22, 40, 60, 24, -50, 60],
    west: [30, 26, 20, -86, 22, -20, 55],
    pond: [-10, 60, -20, 10, 8, 90, 60],
    north: [0, 120, 60, 0, 40, -200, 55],
  },
};

const t = await open('test/out/world-view.html', { width: 1280, height: 720, query: `?city=${city}${night ? '&night=1' : ''}` });
await t.page.waitForFunction(() => window.__ready, { timeout: 60000 });
const names = only.length ? only : Object.keys(VIEWS[city]);
for (const name of names) {
  if (name.startsWith('preview')) {
    await t.page.evaluate((s) => window.__w.preview(s), Number(name.slice(7) || 0));
  } else {
    await t.page.evaluate((v) => window.__w.view(...v), VIEWS[city][name]);
  }
  await t.shot(`test/out/world-${city}${night ? '-night' : ''}-${name}.png`);
}
console.log(await t.page.evaluate(() => ({ build: window.__w.buildMs, ...window.__w.info(), frameMs: window.__w.frameMs(30) })));
console.log('errors:', t.errors.slice(0, 6));
console.log(t.logs.filter((l) => !l.startsWith('[error]')).slice(0, 10).join('\n'));
await t.close();
