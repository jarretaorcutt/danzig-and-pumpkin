// Quick look at the graphics: builds the game, takes named stills and times the GPU for each.
//   node test/look.mjs [--quality high|medium|low] [--out dir] [--no-build] [--size 1600x900] [--html file] view...
// Views: city:<reno|sanfrancisco|northpole>[:seconds]   the slow fly-over
//        street:<city>[:a,b]     low camera between two monsters on the street (sense of scale)
//        face:<monster>[:city]   head and shoulders     body:<monster>[:city]   full body, three-quarter
//        game:<city>[:a,b]       the normal in-game camera with the HUD, after 9 s of fighting
//        boom:<city>             a building coming down in a blast, 5 stills in a row
//        ult:<monster>[:city]    the ultimate, 5 stills       special:<monster>[:city]
//        select | title          (put these first)
// Each still is <out>/<view>.jpg; all of them together are <out>/sheet.jpg.
import puppeteer from 'puppeteer-core';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf(n); if (i < 0) return d; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const flag = (n) => { const i = argv.indexOf(n); if (i < 0) return false; argv.splice(i, 1); return true; };
const quality = opt('--quality', 'high'), out = resolve(opt('--out', 'test/out/look')), html = opt('--html', 'test/out/look.html');
const [W, H] = opt('--size', '1600x900').split('x').map(Number);
if (!flag('--no-build')) execFileSync('node', ['build.mjs', '--out', html], { stdio: 'inherit' });
mkdirSync(out, { recursive: true });
const views = argv.length ? argv : ['city:reno', 'city:sanfrancisco', 'city:northpole', 'street:reno', 'game:reno', 'face:pumpkin', 'boom:reno'];
const chrome = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find((p) => p && existsSync(p));
const browser = await puppeteer.launch({ executablePath: chrome, headless: true, protocolTimeout: 240000,
  args: [...(process.platform === 'win32' ? ['--use-angle=d3d11'] : []), '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--allow-file-access-from-files', '--disable-renderer-backgrounding', ...(process.platform === 'linux' ? ['--no-sandbox', '--enable-unsafe-swiftshader'] : [])] });
const page = await browser.newPage();
await page.setViewport({ width: W, height: H });
const seen = new Set();
const say = (m) => { if (!seen.has(m)) { seen.add(m); console.log('ERR', m.slice(0, 900)); } };
page.on('pageerror', (e) => say(e.message));
page.on('console', (m) => { if (m.type() === 'error' || /THREE\.|WebGL/.test(m.text())) say(m.text()); });
await page.evaluateOnNewDocument((q) => { localStorage.setItem('dp_settings_v1', JSON.stringify({ quality: q })); }, quality);
await page.goto(pathToFileURL(resolve(html)).href);
await page.evaluate(() => window.__game.ready);
await page.evaluate(() => { window.__game.setManual(true); window.E = window.__game.engine; });
const shots = [];
const snap = async (name) => {
  const data = await page.screenshot({ type: 'jpeg', quality: 90 });
  writeFileSync(join(out, `${name.replace(/[^\w]+/g, '-')}.jpg`), data);
  shots.push([name, Buffer.from(data).toString('base64')]);
};
const steps = (n, drawEvery = 6) => page.evaluate((n, d) => { for (let i = 0; i < n; i++) { E.tick(1 / 60); if (i % d === 0 || i === n - 1) E.draw(); } }, n, drawEvery);
const time = () => page.evaluate(() => {
  // GPU + CPU cost of one frame: draw a run of frames and force the queue to finish
  const gl = E.render.renderer.getContext(), px = new Uint8Array(4);
  const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  E.draw(); sync();
  const t = performance.now(); for (let i = 0; i < 20; i++) { E.draw(); sync(); }
  const i = E.render.renderer.info.render;
  return `${((performance.now() - t) / 20).toFixed(1)} ms/frame, ${i.calls} calls, ${(i.triangles / 1e6).toFixed(2)}M tris`;
});
const fight = async (a, b, city, gap, z = 4) => {
  await page.evaluate((a, b, city) => { E.startGame({ mode: 'versus', city, players: [{ monster: a, control: 'p1' }, { monster: b, control: 'p2' }] }); }, a, b, city);
  await new Promise((r) => setTimeout(r, 900)); // billboard photos load in real time
  await page.evaluate((gap, z) => {
    const g = window.__game; g.step(2); const m = E.match; m.startFight?.(); m.dropT = 1e9; g.step(100, 1 / 60, 10);
    g.teleport(0, -gap / 2, z); g.teleport(1, gap / 2, z);
    m.fighters[0].yaw = Math.PI / 2; m.fighters[1].yaw = -Math.PI / 2; g.step(40, 1 / 60, 10);
    for (const i of [0, 1]) g.setMeter(i, { energy: 1, rage: i === 0 && window.__ult ? 1 : 0.2, hp: 1000 });
  }, gap, z);
};
const hud = (on) => page.evaluate((on) => { document.querySelector('.dp-root').style.opacity = on ? 1 : 0; }, on);
const cam = (px, py, pz, tx, ty, tz) => page.evaluate((v) => { E.match.cameraOverride = (c) => { c.position.set(v[0], v[1], v[2]); c.lookAt(v[3], v[4], v[5]); c.updateMatrixWorld(); }; }, [px, py, pz, tx, ty, tz]);
for (const v of views) {
  await page.evaluate((u) => { window.__ult = u; }, v.startsWith('ult'));
  const [kind, a, b] = v.split(':');
  await hud(true);
  if (kind === 'title') { await page.evaluate(() => { E.ui.show('menu'); E.ui.show('title', {}); }); await steps(60); await snap(v); }
  else if (kind === 'select') {
    for (const k of ['Enter', 'ArrowDown', 'Enter']) { await steps(20); await page.keyboard.down(k); await steps(4); await page.keyboard.up(k); await steps(60); }
    await new Promise((r) => setTimeout(r, 800)); await steps(30); await snap(v);
  } else if (kind === 'city') {
    await hud(false); await page.evaluate((c) => E.setPreviewCity(c), a); await new Promise((r) => setTimeout(r, 900));
    await steps(60 * Number(b || 3), 30); await snap(v);
  } else if (kind === 'street') {
    const [p, q] = (b || 'pumpkin,danzig').split(','); await fight(p, q, a, 40, 4); await hud(false);
    await cam(-6, 5, 46, 2, 17, 0); await steps(12); await snap(v);
  } else if (kind === 'face' || kind === 'body') {
    await fight(a, a === 'danzig' ? 'pumpkin' : 'danzig', b || 'reno', 60, 4); await hud(false);
    await page.evaluate((face) => { const f = E.match.fighters[0], h = f.height; f.yaw = 0.5; E.match.cameraOverride = (c) => {
      const d = h * (face ? 1.25 : 2.3), y = h * (face ? 0.74 : 0.5);
      c.position.set(f.pos.x + d * 0.62, f.pos.y + y + h * 0.12, f.pos.z + d * 0.8); c.lookAt(f.pos.x, f.pos.y + y, f.pos.z); c.updateMatrixWorld(); }; }, kind === 'face');
    await page.evaluate(() => { E.match.fighters[0].yaw = 0.65; }); await steps(3); await snap(v);
  } else if (kind === 'game') {
    const [p, q] = (b || 'pumpkin,danzig').split(',');
    await page.evaluate((p, q, c) => E.startGame({ mode: 'versus', city: c, players: [{ monster: p, control: 'cpu' }, { monster: q, control: 'cpu' }] }), p, q, a);
    await new Promise((r) => setTimeout(r, 900)); await steps(60 * 13, 30); await snap(v);
  } else if (kind === 'boom') {
    await fight('pumpkin', 'danzig', a, 40, 4); await hud(false); await cam(30, 14, 78, -30, 24, -20);
    for (let i = 0; i < 5; i++) {
      await page.evaluate((i) => { const V = E.render.camera.position.constructor; if (i === 0) for (let k = 0; k < 3; k++) { const p = new V(-46 + k * 14, 14 + k * 8, -34); E.match.city.damage(p, 26, 4000, new V(0, 0, -1)); E.fx.explosion(p, 3); } }, i);
      await steps([4, 8, 14, 24, 50][i], 1); await snap(`${v}:${i}`);
    }
  } else if (kind === 'ult' || kind === 'special') {
    await fight(a, a === 'danzig' ? 'pumpkin' : 'danzig', b || 'northpole', 46, 4); await hud(false); await cam(10, 16, 66, 0, 15, 0);
    await page.evaluate((k) => window.__game.press(0, { [k]: true }, k === 'special' ? 70 : 6), kind === 'ult' ? 'ultimate' : 'special');
    const at = kind === 'ult' ? [40, 100, 130, 165, 210] : [14, 34, 50, 70, 100]; let t = 0;
    for (let i = 0; i < 5; i++) { await steps(at[i] - t, 1); t = at[i]; await snap(`${v}:${i}`); }
  }
  console.log(v, await time());
}
const sheet = await page.evaluate(async (list) => {
  const w = 800, h = 450, cols = list.length > 4 ? 3 : 2, c = document.createElement('canvas');
  c.width = cols * w; c.height = Math.ceil(list.length / cols) * h; const g = c.getContext('2d');
  for (let i = 0; i < list.length; i++) { const im = new Image(); im.src = `data:image/jpeg;base64,${list[i][1]}`; await im.decode(); const x = (i % cols) * w, y = Math.floor(i / cols) * h; g.drawImage(im, x, y, w, h); g.font = '18px sans-serif'; g.fillStyle = '#000'; g.fillRect(x, y, 200, 24); g.fillStyle = '#fff'; g.fillText(list[i][0], x + 6, y + 18); }
  return c.toDataURL('image/jpeg', 0.88).split(',')[1];
}, shots);
writeFileSync(join(out, 'sheet.jpg'), Buffer.from(sheet, 'base64'));
console.log('sheet', join(out, 'sheet.jpg'));
await browser.close();
