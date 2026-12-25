// Contact sheets of every vehicle in the response, front and back.   node test/vehicles.mjs [--only police,duck] [--low]
import { execFileSync } from 'node:child_process';
import { open } from './harness.mjs';

const arg = (k) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? null : process.argv[i + 1]; };
execFileSync(process.execPath, ['build.mjs', '--entry', 'test/vehicles.entry.js', '--out', 'test/out/vehicles.html', '--no-minify'], { stdio: 'inherit' });
const t = await open('test/out/vehicles.html', { width: 1380, height: 1000 });
await t.page.waitForFunction(() => window.__done);
const all = await t.page.evaluate(() => window.__skins);
const list = arg('only') ? arg('only').split(',') : all;
const quality = process.argv.includes('--low') ? 'low' : 'high';
const per = 6;
for (let p = 0; p < list.length; p += per) {
  const info = await t.page.evaluate(([skins, quality]) => {
    document.querySelector('#sheet')?.remove();
    const src = window.__canvas, sheet = document.createElement('canvas');
    sheet.id = 'sheet'; sheet.width = 1380; sheet.height = 1000;
    sheet.style.cssText = 'position:fixed;left:0;top:0;z-index:9';
    const g = sheet.getContext('2d'), out = {};
    skins.forEach((skin, i) => {
      const x = (i % 3) * 460, y = Math.floor(i / 3) * 500;
      out[skin] = window.__show(skin, { yaw: 0.72, w: 460, h: 270, quality });
      g.drawImage(src, x, y, 460, 270);
      window.__show(skin, { yaw: 3.75, high: 0.3, t: 0.7, phase: 2.4, w: 460, h: 230, quality });
      g.drawImage(src, x, y + 270, 460, 230);
      g.fillStyle = '#fff'; g.font = '16px sans-serif'; g.fillText(skin, x + 8, y + 20);
    });
    document.body.appendChild(sheet);
    return out;
  }, [list.slice(p, p + per), quality]);
  for (const [k, v] of Object.entries(info)) console.log(k.padEnd(12), v.size.join(' x ').padEnd(22), String(v.triangles).padStart(6), 'triangles', v.meshes, 'meshes');
  await t.shot(`test/out/vehicles-${p / per}.png`);
}
console.log('errors', JSON.stringify(t.errors).slice(0, 1500));
await t.close();
