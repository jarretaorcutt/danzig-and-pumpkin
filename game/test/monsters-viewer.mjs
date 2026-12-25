// Build the monster viewer and write contact sheets.
//   node test/monsters-viewer.mjs <set> [id ...]      set: turn | face | cyborg | anims1 | anims2 | anims3 | lineup
//   add --no-build to reuse the last bundle
import { execFileSync } from 'node:child_process';
import { open } from './harness.mjs';

const argv = process.argv.slice(2);
const noBuild = argv.includes('--no-build');
const [set = 'turn', ...ids] = argv.filter((a) => !a.startsWith('--'));
const ALL = ['danzig', 'pumpkin', 'kitty', 'atreyu', 'shiloh', 'kyla', 'tessie', 'clawdius', 'yeti', 'sucktron'];
const list = ids.length ? ids : ['danzig'];

if (!noBuild) execFileSync('node', ['build.mjs', '--entry', 'test/monsters-viewer.entry.js', '--out', 'test/out/monsters-viewer.html'], { stdio: 'inherit' });

const COMMON = ['taunt:0.6', 'taunt:1.4', 'victory:0.8', 'victory:2.0', 'ultimate:0.5', 'run:0.3'];
const SIGNATURE = {
  kitty: ['kittyfu:0.1', 'kittyfu:0.3', 'flykick:0.3', ...COMMON],
  atreyu: ['special:0.3', 'special:0.6', 'intro:0.6', ...COMMON],
  shiloh: ['ask:0.3', 'kiss:0.2', 'kiss:0.6', ...COMMON],
  kyla: ['crouch:0.2', 'pounce:0.3', 'boing:0.3', 'ride:0.3', ...COMMON],
};
const ANIM_SETS = {
  anims1: ['idle', 'walk:0.3', 'run:0.2', 'run:0.45', 'jumpStart:0.9', 'air:0.4', 'land:0.3', 'block:0.5', 'light1:0.45', 'light2:0.45', 'light3:0.45', 'heavy:0.3'],
  anims2: ['heavy:0.47', 'airAttack:0.45', 'dashAttack:0.47', 'grab:0.45', 'grabHold:0.4', 'throw:0.34', 'throw:0.56', 'carryIdle:0.5', 'carryWalk:0.3', 'carryThrow:0.56', 'hitLight:0.2', 'hitHeavy:0.2'],
  anims3: ['knockdown:0.2', 'knockdown:1', 'getup:0.35', 'getup:0.66', 'special:0.28', 'special:0.6', 'ultimate:0.25', 'ultimate:0.6', 'rage:0.6', 'climb:0.5', 'climbPunch:0.47', 'defeat:1'],
  anims4: ['taunt:0.2', 'taunt:0.44', 'taunt:0.58', 'taunt:0.8', 'victory:0.4', 'victory:2.0', 'victory:3.6', 'intro:0.1', 'intro:0.35', 'intro:0.62', 'intro:0.93', 'idle:2.0'],
};

const sheets = [];
for (const id of list === 'all' ? ALL : list) {
  if (set === 'turn') {
    const panels = [];
    for (const env of ['night', 'sunset']) for (const yaw of [0, -35, -90, 160]) panels.push({ id, env, yaw, anim: 'idle', t: 0.4 });
    sheets.push({ name: `turn-${id}`, spec: { panels, cols: 4, pw: 420, ph: 500 } });
  } else if (set === 'cyborg') {
    // the machine side up close, then rebooted
    const panels = [];
    for (const reboot of [0, 1]) for (const yaw of [15, 50, 100]) panels.push({ id, env: reboot ? 'night' : 'sunset', yaw, anim: 'idle', t: 0.4, reboot, zoom: 0.86 });
    sheets.push({ name: `cyborg-${id}`, spec: { panels, cols: 3, pw: 560, ph: 500 } });
  } else if (set === 'face') {
    const panels = [];
    for (const env of ['night', 'sunset']) for (const yaw of [0, -35, -75]) panels.push({ id, env, yaw, anim: 'idle', t: 0.4, view: 'face' });
    sheets.push({ name: `face-${id}`, spec: { panels, cols: 3, pw: 560, ph: 500 } });
  } else if (ANIM_SETS[set] || (set === 'signature' && SIGNATURE[id])) {
    const panels = (ANIM_SETS[set] || SIGNATURE[id]).map((s, i) => {
      const [anim, t] = s.split(':');
      const speed = anim === 'run' ? 45 : anim.endsWith('alk') ? 20 : 0;
      const panel = { id, env: i % 2 && set === 'anims4' ? 'sunset' : 'sunset', yaw: -50, anim, t: t === undefined ? 0.4 : Number(t), speed, zoom: 1.12 };
      if (anim === 'run' || anim.endsWith('alk')) panel.phase = Number(t) * Math.PI * 2;
      if (anim === 'climb' || anim === 'climbPunch') panel.yaw = -80;
      if (anim === 'knockdown' || anim === 'defeat' || anim === 'getup') { panel.ty = 0.35; panel.zoom = 1.25; panel.elev = 18; }
      return panel;
    });
    sheets.push({ name: `${set}-${id}`, spec: { panels, cols: 4, pw: 420, ph: 440 } });
  }
}
if (set === 'lineup') {
  for (const env of ['night', 'sunset']) {
    sheets.push({ name: `lineup-${env}`, spec: { panels: ALL.map((id) => ({ id, env, yaw: -28, anim: 'idle', t: 0.4, zoom: 1.04 })), cols: 3, pw: 520, ph: 520 } });
  }
}

const t = await open('test/out/monsters-viewer.html', { width: 1680, height: 1100 });
try {
  await t.page.waitForFunction(() => window.__done, { timeout: 30000 });
  const build = await t.page.evaluate((l) => window.viewer.build(l), set === 'lineup' ? ALL : list);
  console.log(JSON.stringify(build));
  for (const s of sheets) {
    const dim = await t.page.evaluate((spec) => window.viewer.sheet(spec), s.spec);
    await t.page.setViewport({ width: dim.width, height: dim.height });
    console.log(await t.shot(`test/out/monsters-${s.name}.png`));
  }
} catch (e) {
  console.log(e.message);
}
if (t.errors.length) console.log('ERRORS:', t.errors.slice(0, 5));
await t.close();
