// Does the fight camera keep both fighters in sight? Steps a CPU match and samples where each fighter lands on screen.
//   node test/seen.mjs [--html file] city:a,b ...
import puppeteer from 'puppeteer-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { writeFileSync } from 'node:fs';
const av = process.argv.slice(2), i = av.indexOf('--html'), html = i < 0 ? 'test/out/look.html' : av.splice(i, 2)[1];
const b = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const page = await b.newPage(); await page.setViewport({ width: 960, height: 540 });
page.on('pageerror', (e) => console.log('ERR', e.message));
await page.evaluateOnNewDocument(() => localStorage.setItem('dp_settings_v1', JSON.stringify({ quality: 'low' })));
await page.goto(pathToFileURL(resolve(html)).href); await page.evaluate(() => window.__game.ready);
for (const v of av.length ? av : ['reno:shiloh,clawdius', 'sanfrancisco:danzig,pumpkin', 'northpole:kitty,kyla']) {
  const [city, pair] = v.split(':'), [p, q] = pair.split(',');
  await page.evaluate((city, p, q) => { window.__game.setManual(true); window.E = window.__game.engine; E.startGame({ mode: 'versus', city, players: [{ monster: p, control: 'cpu' }, { monster: q, control: 'cpu' }] }); }, city, p, q);
  await new Promise((r) => setTimeout(r, 700));
  let off = 0, n = 0, size = [], shots = [];
  for (let s = 0; s < 60; s++) {
    const r = await page.evaluate(() => { for (let k = 0; k < 30; k++) E.tick(1 / 60); E.draw(); const c = E.render.camera, V = c.position.constructor;
      return E.match.fighters.map((f) => { const a = new V(f.pos.x, f.pos.y + f.height * 0.55, f.pos.z).project(c), t = new V(f.pos.x, f.pos.y + f.height, f.pos.z).project(c), d = new V(f.pos.x, f.pos.y, f.pos.z).project(c); return { x: a.x, y: a.y, z: a.z, h: (t.y - d.y) / 2 }; }); });
    if (s < 10) continue; n++;
    const bad = r.some((a) => a.z > 1 || Math.abs(a.x) > 0.98 || Math.abs(a.y) > 0.98); if (bad) off++;
    size.push(...r.map((a) => a.h));
    if (bad && shots.length < 2) { shots.push(r); writeFileSync(`test/out/seen-${city}-${shots.length}.jpg`, await page.screenshot({ type: 'jpeg', quality: 80 })); }
  }
  size.sort((a, b) => a - b);
  console.log(v, `a fighter off screen in ${off} of ${n} samples; fighter height as part of the screen: median ${(size[size.length >> 1] * 100).toFixed(0)}%, smallest ${(size[Math.floor(size.length * 0.05)] * 100).toFixed(0)}%`);
}
await b.close();
