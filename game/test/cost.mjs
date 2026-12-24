// What each graphics feature costs: draws one street scene with features switched off one at a time.
//   node test/cost.mjs [--html test/out/look.html] [--quality high] [--city reno] [--pair danzig,shiloh]
import puppeteer from 'puppeteer-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const b = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const page = await b.newPage(); await page.setViewport({ width: 1600, height: 900 });
page.on('pageerror', (e) => console.log('ERR', e.message));
await page.evaluateOnNewDocument((q) => localStorage.setItem('dp_settings_v1', JSON.stringify({ quality: q })), arg('quality', 'high'));
await page.goto(pathToFileURL(resolve(arg('html', 'test/out/look.html'))).href);
await page.evaluate(() => window.__game.ready);
const [p, q] = arg('pair', 'danzig,shiloh').split(',');
await page.evaluate((p, q, city) => { window.__game.setManual(true); window.E = window.__game.engine; E.startGame({ mode: 'versus', city, players: [{ monster: p, control: 'p1' }, { monster: q, control: 'p2' }] }); }, p, q, arg('city', 'reno'));
await new Promise((r) => setTimeout(r, 900));
const rows = await page.evaluate(() => {
  const g = window.__game; g.step(2); const m = E.match; m.startFight?.(); m.dropT = 1e9; g.step(100, 1 / 60, 10);
  g.teleport(0, -20, 4); g.teleport(1, 20, 4); g.step(40, 1 / 60, 10);
  m.cameraOverride = (c) => { c.position.set(-6, 5, 46); c.lookAt(2, 17, 0); c.updateMatrixWorld(); }; g.step(12, 1 / 60, 10);
  const R = E.render, gl = R.renderer.getContext(), px = new Uint8Array(4), S = E.scene;
  const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const once = () => { E.draw(); sync(); E.draw(); sync(); const t = performance.now(); for (let i = 0; i < 60; i++) { E.draw(); sync(); } return (performance.now() - t) / 60; };
  for (const t = performance.now(); performance.now() - t < 5000;) once(); // wake the graphics card up to full clock speed
  let cpu = 0; for (let i = 0; i < 60; i++) { const t = performance.now(); E.draw(); cpu += performance.now() - t; sync(); }
  const all = (f) => { const a = []; S.traverse((o) => { if (f(o)) a.push(o); }); return a; };
  const hide = (f) => { const a = all(f).filter((o) => o.visible); return [() => a.forEach((o) => { o.visible = false; }), () => a.forEach((o) => { o.visible = true; }), a.length]; };
  const mirrors = all((o) => /^world-(ground|water)$/.test(o.name)), hooks = mirrors.map((o) => o.onBeforeRender);
  const sun = all((o) => o.isDirectionalLight && o.castShadow)[0];
  const sky = S.userData.look?.envSky;
  const tests = {
    fur: hide((o) => o.isSkinnedMesh && o.geometry.isInstancedBufferGeometry),
    mirror: [() => mirrors.forEach((o) => { o.onBeforeRender = () => {}; }), () => mirrors.forEach((o, i) => { o.onBeforeRender = hooks[i]; })],
    'shadow map': [() => { R.renderer.shadowMap.autoUpdate = false; }, () => { R.renderer.shadowMap.autoUpdate = true; }],
    sky: [() => { if (sky) sky.visible = false; }, () => { if (sky) sky.visible = true; }],
    'half resolution': [() => { R.renderer.setSize(800, 450, false); R.chain?.setSize?.(800, 450); }, () => R.resize()],
    'all but fighters': hide((o) => (o.isMesh || o.isPoints) && !o.isSkinnedMesh && o !== sky),
    'fx and weather': hide((o) => (o.isMesh || o.isPoints) && o.material.transparent && o !== sky),
  };
  const out = []; let base = [];
  for (const [k, [off, on, n]] of Object.entries(tests)) { const a = once(); off(); const c = once(); on(); const d = once(); base.push(a, d); out.push([k, ((a + d) / 2 - c).toFixed(2), n ?? '']); }
  base.sort((x, y) => x - y);
  return { size: [gl.drawingBufferWidth, gl.drawingBufferHeight], shadow: sun?.shadow.mapSize.x, 'full frame ms (median, min, max)': [base[base.length >> 1], base[0], base.at(-1)].map((x) => +x.toFixed(1)), 'script ms of that': +(cpu / 60).toFixed(1), 'ms saved when off': out };
});
console.log(JSON.stringify(rows, null, 1).replace(/\n\s+(?=[\d"\]])/g, ' '));
await b.close();
