// Films the real game frame by frame with a virtual clock, and logs its sound calls.
//   node test/video-capture.mjs <game.html> <outDir> <scene>
import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const [html, outDir, scene] = process.argv.slice(2);
const FPS = 60;
// hud: show the game's HUD. warm: seconds simulated before filming. each: page code run before every frame.
const versus = (a, b, city, ca = 'cpu', cb = 'cpu') => ({ mode: 'versus', city, players: [{ monster: a, control: ca }, { monster: b, control: cb }] });
const SCENES = {
  title: { secs: 6, setup: `E.ui.show('menu'); E.ui.show('title', {});` },
  reno: { secs: 26, hud: true, cfg: versus('pumpkin', 'danzig', 'reno'), warm: 4 },
  reno2: { secs: 20, hud: true, cfg: versus('danzig', 'sucktron', 'reno'), warm: 12 },
  rampage: { secs: 26, hud: true, cfg: { mode: 'rampage', city: 'sanfrancisco', players: [{ monster: 'danzig', control: 'cpu' }] }, warm: 25 },
  rampage2: { secs: 20, hud: true, cfg: { mode: 'rampage', city: 'reno', players: [{ monster: 'pumpkin', control: 'cpu' }] }, warm: 25 },
  ffa: { secs: 18, hud: true, cfg: { mode: 'ffa', city: 'sanfrancisco', players: ['danzig', 'pumpkin', 'clawdius', 'yeti'].map((monster) => ({ monster, control: 'cpu' })) }, warm: 5 },
  intro1: { secs: 7, cfg: versus('danzig', 'pumpkin', 'reno') },
  intro2: { secs: 7, cfg: versus('clawdius', 'tessie', 'sanfrancisco') },
  intro3: { secs: 7, cfg: versus('yeti', 'sucktron', 'reno') },
  power1: { secs: 5, cfg: versus('danzig', 'clawdius', 'sanfrancisco', 'p1', 'p2'), warm: 6, move: 'special', gap: 42 },
  power2: { secs: 5, cfg: versus('pumpkin', 'sucktron', 'reno', 'p1', 'p2'), warm: 6, move: 'special', gap: 34 },
  power3: { secs: 6, cfg: versus('danzig', 'yeti', 'reno', 'p1', 'p2'), warm: 6, move: 'ultimate', gap: 24 },
  power4: { secs: 6, cfg: versus('pumpkin', 'tessie', 'sanfrancisco', 'p1', 'p2'), warm: 6, move: 'ultimate', gap: 46 },
  hero1: { secs: 3, slow: 0.38, cfg: versus('danzig', 'pumpkin', 'reno') },
  hero2: { secs: 3, slow: 0.38, cfg: versus('pumpkin', 'danzig', 'reno') },
  rival1: { secs: 1.8, slow: 0.65, cfg: versus('sucktron', 'danzig', 'reno') },
  rival2: { secs: 1.8, slow: 0.65, cfg: versus('clawdius', 'danzig', 'sanfrancisco') },
  rival3: { secs: 1.8, slow: 0.65, cfg: versus('tessie', 'danzig', 'sanfrancisco') },
  rival4: { secs: 1.8, slow: 0.65, cfg: versus('yeti', 'danzig', 'reno') },
  city1: { secs: 9, setup: `E.setPreviewCity('reno'); document.querySelector('.dp-root').style.opacity = 0;` },
  city2: { secs: 5, setup: `E.setPreviewCity('sanfrancisco'); document.querySelector('.dp-root').style.opacity = 0;` },
  sf1: { secs: 16, hud: true, cfg: versus('danzig', 'clawdius', 'sanfrancisco'), warm: 11 },
  sf2: { secs: 16, hud: true, cfg: versus('pumpkin', 'yeti', 'sanfrancisco'), warm: 11 },
  winner: { secs: 9, hud: true, cfg: versus('danzig', 'pumpkin', 'reno', 'p1', 'p2'), warm: 6, win: true },
};
const sc = SCENES[scene];
const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 300000,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--allow-file-access-from-files',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1920, height: 1080 });
page.on('pageerror', (e) => console.log('ERR', e.message));
await page.evaluateOnNewDocument(() => {
  // timers follow the film clock once window.__film is set
  const st = window.setTimeout, ct = window.clearTimeout, pn = performance.now.bind(performance), dn = Date.now;
  const F = window.__clock = { on: false, now: 0, base: 0, dbase: 0, q: new Map(), id: 1e6 };
  window.setTimeout = (fn, ms = 0, ...a) => { if (!F.on) return st(fn, ms, ...a); const id = ++F.id; F.q.set(id, { at: F.now + ms, fn: () => fn(...a) }); return id; };
  window.clearTimeout = (id) => (F.q.delete(id) ? undefined : ct(id));
  performance.now = () => (F.on ? F.base + F.now : pn());
  Date.now = () => (F.on ? F.dbase + F.now : dn());
  F.start = () => { F.base = pn(); F.dbase = dn(); F.on = true; };
  F.advance = (ms) => {
    F.now += ms;
    for (const [id, t] of [...F.q].sort((a, b) => a[1].at - b[1].at)) if (t.at <= F.now && F.q.delete(id)) t.fn();
    for (const a of document.getAnimations()) { if (a.playState === 'running') a.pause(); if (a.playState === 'paused' && a.__t !== 'done') { const end = a.effect.getComputedTiming().endTime; const t = (a.currentTime || 0) + ms; if (t >= end) { a.finish(); } else a.currentTime = t; } }
  };
});
await page.goto(pathToFileURL(resolve(html)).href);
await page.evaluate(() => window.__game.ready);
await page.evaluate((sc) => {
  const g = window.__game, E = window.E = g.engine;
  g.setManual(true);
  window.__clock.start();
  const ev = window.__ev = []; window.__t = -1;
  const A = E.audio; let loopId = 0;
  const sfx = A.sfx, loop = A.loop;
  A.sfx = (n, o) => { if (window.__t >= 0) ev.push({ t: window.__t, k: 'sfx', n, o }); return sfx(n, o); };
  A.loop = (n, o) => {
    const id = ++loopId; if (window.__t >= 0) ev.push({ t: window.__t, k: 'loop', n, o, id });
    return { stop() { ev.push({ t: window.__t, k: 'stop', id }); }, set(o2) { ev.push({ t: window.__t, k: 'set', id, o: o2 }); } };
  };
  if (sc.cfg) { E.startGame(sc.cfg); if (!sc.hud) document.querySelector('.dp-root').style.opacity = 0; }
  if (sc.setup) new Function('E', sc.setup)(E);
  for (let i = 0; i < (sc.warm || 0) * 60; i++) { E.tick(1 / 60); if (i % 6 === 0) window.__clock.advance(100); }
  if (sc.move || sc.win) { const z = sc.gap || 16; g.teleport(0, -z / 2, 0); g.teleport(1, z / 2, 0); const [a, b] = E.match.fighters; a.yaw = Math.PI / 2; b.yaw = -Math.PI / 2; g.setMeter(0, { energy: 1, rage: sc.move === 'ultimate' ? 1 : 0.4 }); g.setMeter(1, { hp: sc.win ? 40 : 1000 }); if (sc.win) a.wins = 1; }
}, sc);
const out = join(outDir, `${scene}.mp4`);
const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', String(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '14', '-pix_fmt', 'yuv420p', out], { stdio: ['pipe', 'inherit', 'inherit'] });
const cdp = await page.createCDPSession();
const t0 = Date.now(), total = sc.secs * FPS;
for (let i = 0; i < total; i++) {
  await page.evaluate((i, sc) => {
    const g = window.__game;
    window.__t = i / 60;
    if (sc.move && i === 45) g.press(0, { [sc.move]: true }, sc.move === 'special' ? 70 : 6);
    if (sc.win && i > 30 && i < 200 && i % 24 === 0) g.press(0, { [i % 48 ? 'heavy' : 'light']: true }, 6);
    window.E.tick((sc.slow || 1) / 60); window.E.draw();
    window.__clock.advance(1000 / 60);
  }, i, sc);
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 93, optimizeForSpeed: true });
  if (!ff.stdin.write(Buffer.from(data, 'base64'))) await new Promise((r) => ff.stdin.once('drain', r));
}
ff.stdin.end(); await new Promise((r) => ff.on('close', r));
writeFileSync(join(outDir, `${scene}.json`), JSON.stringify(await page.evaluate(() => window.__ev)));
console.log(scene, total, 'frames', ((Date.now() - t0) / total).toFixed(0), 'ms/frame', await page.evaluate(() => window.__ev.length), 'sounds');
await browser.close();
