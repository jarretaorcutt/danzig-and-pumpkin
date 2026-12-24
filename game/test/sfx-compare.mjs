// Old and new version of every effect through the mix chain, as raw float files.   node test/sfx-compare.mjs <folder>
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { open } from './harness.mjs';

const dir = process.argv[2];
execFileSync(process.execPath, ['build.mjs', '--entry', 'test/sfx-compare.entry.js', '--out', 'test/out/sfx-compare.html'], { stdio: 'inherit' });
const t = await open('test/out/sfx-compare.html', { width: 200, height: 200 });
const render = async (label, names, seconds, real) => {
  const r = await t.page.evaluate((a, b, c) => window.__render(a, b, c), names, seconds, real);
  if (r.failed.length) console.log('FAILED', label, r.failed);
  writeFileSync(`${dir}/${label}.f32`, Buffer.concat([Buffer.from(r.l, 'base64'), Buffer.from(r.r, 'base64')]));
  return r;
};
const synthOnly = [];
for (const n of await t.page.evaluate(() => window.__names)) {
  await render(`old_${n}`, [[n]], 3.8, false);
  if (!(await render(`new_${n}`, [[n]], 3.8, true)).plays[n]) synthOnly.push(n);
}
const brawl = [];
for (let s = 0.2, i = 0; s < 9; s += 0.11, i++) brawl.push([['punch', 'heavy', 'collapse', 'explosion', 'crumble', 'glass', 'block', 'land', 'step', 'tank_fire', 'car_crush'][i % 11], s]);
brawl.push(['roar_danzig', 2], ['roar_pumpkin', 2.1], ['roar_yeti', 2.2], ['ko', 6], ['beam_loop'], ['vacuum_loop'], ['heli_loop']);
await render('stress', brawl, 10, true);
console.log('still synthesized:', synthOnly.join(' '), '| errors', t.errors.length);
await t.close();
