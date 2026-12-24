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
// The holiday reel: every special and ultimate at the North Pole, filmed side-on with the tree behind.
// cam: [distance, height, look height, start angle, turn per second, how far to follow the attacker 0..1]
const DUEL = [54, 14, 14, 0.42, -0.07, 0.3], CHASE = [64, 17, 14, 0.3, -0.06, 0.6], BLAST = [74, 24, 18, 0.3, -0.08, 0.3];
const MIRROR = ['pumpkin', 'atreyu', 'kyla', 'clawdius', 'sucktron']; // these attack from the right
const np = (a, b) => versus(a, b, 'northpole', 'p1', 'p2');
const MOVES = {
  danzig: ['clawdius', 46, DUEL, 34, BLAST], pumpkin: ['sucktron', 40, DUEL, 60, CHASE], kitty: ['clawdius', 30, DUEL, 52, DUEL],
  atreyu: ['yeti', 52, DUEL, 60, CHASE], shiloh: ['yeti', 34, DUEL, 60, CHASE], kyla: ['tessie', 52, BLAST, 60, CHASE],
  tessie: ['kitty', 46, DUEL, 34, BLAST], clawdius: ['danzig', 46, DUEL, 60, CHASE], yeti: ['kyla', 50, DUEL, 34, BLAST], sucktron: ['pumpkin', 46, DUEL, 52, DUEL],
};
for (const [id, [foe, gs, cs, gu, cu]] of Object.entries(MOVES)) {
  SCENES[`s_${id}`] = { secs: 4.2, cfg: np(id, foe), warm: 6, move: 'special', gap: gs, cam: cs, z: 4, flip: MIRROR.includes(id) };
  SCENES[`u_${id}`] = { secs: 5, cfg: np(id, foe), warm: 6, move: 'ultimate', gap: gu, cam: cu, z: 4, flip: MIRROR.includes(id), face: true, low: cu === CHASE };
}
Object.assign(SCENES, {
  npfly: { secs: 9, setup: `E.setPreviewCity('northpole'); document.querySelector('.dp-root').style.opacity = 0;` },
  select: { secs: 5, keys: ['Enter', 'ArrowDown', 'Enter'], every: [20, 'ArrowRight'] },
  renofight: { secs: 14, hud: true, cfg: versus('atreyu', 'danzig', 'reno'), warm: 8 },
  sffight: { secs: 14, hud: true, cfg: versus('kyla', 'clawdius', 'sanfrancisco'), warm: 8 },
  npvs: { secs: 18, hud: true, cfg: versus('kitty', 'sucktron', 'northpole'), warm: 8 },
  npffa: { secs: 18, hud: true, cfg: { mode: 'ffa', city: 'northpole', players: ['shiloh', 'atreyu', 'kyla', 'yeti'].map((monster) => ({ monster, control: 'cpu' })) }, warm: 6 },
  nprampage: { secs: 14, hud: true, cfg: { mode: 'rampage', city: 'northpole', players: [{ monster: 'kyla', control: 'p1' }] }, warm: 4, mash: true },
  npwin: { secs: 9, hud: true, cfg: versus('shiloh', 'sucktron', 'northpole', 'p1', 'p2'), warm: 6, win: true },
  npend: { secs: 8, cfg: np('shiloh', 'atreyu'), warm: 6, still: true, gap: 60, z: 40, cam: [104, 30, 34, 0.12, -0.03, 0] },
});
// The version 2.0 trailer: fur close up, the rebuilt cities, a blast in each town, one big move per pet, the modes and a knockout.
const at = (a, b, city) => versus(a, b, city, 'p1', 'p2');
const fur = (a, b, city, cam) => ({ secs: 4, cfg: at(a, b, city), warm: 6, still: true, gap: 40, z: 4, cam });
const move2 = (a, b, city, kind, gap, cam, flip) => ({ secs: 4.6, cfg: at(a, b, city), warm: 6, move: kind, gap, cam, z: 4, flip, low: true });
Object.assign(SCENES, {
  t2_furdanzig: fur('danzig', 'pumpkin', 'reno', [27, 15, 17, 1.2, -0.13, 1]),
  t2_furpumpkin: { ...fur('pumpkin', 'danzig', 'reno', [31, 15, 16, 1.2, -0.12, 1]) },
  t2_furshiloh: fur('shiloh', 'kyla', 'northpole', [36, 17, 18, 1.25, -0.13, 1]),
  t2_boomreno: { secs: 4, cfg: at('pumpkin', 'danzig', 'reno'), warm: 6, still: true, gap: 40, z: 4, cam: [70, 10, 22, -0.12, 0.03, 0], blast: [[45, -46, 14, -34], [45, -32, 22, -34], [48, -18, 30, -34]] },
  t2_reno: move2('danzig', 'clawdius', 'reno', 'special', 44, DUEL),
  t2_zoom: move2('pumpkin', 'sucktron', 'sanfrancisco', 'ultimate', 60, CHASE, true),
  t2_kitty: move2('kitty', 'yeti', 'northpole', 'special', 30, DUEL),
  t2_atreyu: move2('atreyu', 'tessie', 'sanfrancisco', 'special', 52, DUEL, true),
  t2_shiloh: move2('shiloh', 'yeti', 'northpole', 'special', 34, DUEL),
  t2_kyla: move2('kyla', 'clawdius', 'reno', 'special', 52, BLAST, true),
  t2_nova: move2('danzig', 'sucktron', 'reno', 'ultimate', 30, BLAST),
  t2_vs: { secs: 9, hud: true, cfg: versus('pumpkin', 'danzig', 'reno'), warm: 9 },
  t2_story: { secs: 9, hud: true, cfg: versus('kyla', 'tessie', 'sanfrancisco'), warm: 9 },
  t2_ffa: { secs: 9, hud: true, cfg: { mode: 'ffa', city: 'northpole', players: ['shiloh', 'atreyu', 'kitty', 'yeti'].map((monster) => ({ monster, control: 'cpu' })) }, warm: 8 },
  t2_rampage: { secs: 9, hud: true, cfg: { mode: 'rampage', city: 'sanfrancisco', players: [{ monster: 'pumpkin', control: 'p1' }] }, warm: 6, mash: true },
  t2_ko: { secs: 7, hud: true, cfg: at('danzig', 'sucktron', 'reno'), warm: 6, win: true },
});
const sc = SCENES[scene];
const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 300000,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--allow-file-access-from-files',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1920, height: 1080 });
const peek = process.argv.includes('--peek'); // ten stills instead of a film
page.on('pageerror', (e) => console.log('ERR', e.message));
await page.evaluateOnNewDocument(() => {
  navigator.getGamepads = () => []; // a controller in use on this computer must not play in the film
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
  const sfx = A.sfx, loop = A.loop, say = A.announce;
  A.announce = (n) => { if (window.__t >= 0) ev.push({ t: window.__t, k: 'say', n }); return say(n); };
  A.sfx = (n, o) => { if (window.__t >= 0) ev.push({ t: window.__t, k: 'sfx', n, o }); return sfx(n, o); };
  A.loop = (n, o) => {
    const id = ++loopId; if (window.__t >= 0) ev.push({ t: window.__t, k: 'loop', n, o, id });
    return { stop() { ev.push({ t: window.__t, k: 'stop', id }); }, set(o2) { ev.push({ t: window.__t, k: 'set', id, o: o2 }); } };
  };
  if (sc.cfg) { E.startGame(sc.cfg); if (!sc.hud) document.querySelector('.dp-root').style.opacity = 0; }
  if (sc.setup) new Function('E', sc.setup)(E);
}, sc);
await new Promise((r) => setTimeout(r, 1500)); // billboard photos load in real time
await page.evaluate((sc) => {
  const g = window.__game, E = window.E;
  for (let i = 0; i < (sc.warm || 0) * 60; i++) { E.tick(1 / 60); if (i % 6 === 0) window.__clock.advance(100); }
  if (sc.move || sc.win || sc.still) { const z = sc.gap || 16; const f = sc.flip ? -1 : 1; g.teleport(0, (-z / 2) * f, sc.z || 0); g.teleport(1, (z / 2) * f, sc.z || 0); const [a, b] = E.match.fighters; a.yaw = (Math.PI / 2) * f; b.yaw = (-Math.PI / 2) * f; g.setMeter(0, { energy: 1, rage: sc.move === 'ultimate' ? 1 : 0.4 }); g.setMeter(1, { hp: sc.win ? 40 : 1000 }); if (sc.win) a.wins = 1; }
  if (sc.cam) {
    const [dist, high, look, a0, turn, follow] = sc.cam, [a, b] = E.match.fighters;
    const cu0 = sc.low;
    let fx = 0, fy = 0, fz = sc.z || 0, n = 0;
    E.match.cameraOverride = (c) => {
      n++;
      const k = 0.09, w = 0.5 + follow / 2;
      fx += (a.pos.x * w + b.pos.x * (1 - w) - fx) * k; fz += (a.pos.z * w + b.pos.z * (1 - w) - fz) * k; fy += (Math.max(a.pos.y, 0) * 0.6 - fy) * k;
      let ang = (a0 + (turn * n) / 60) * (sc.flip ? -1 : 1);
      if (sc.face) {
        // open on the face, then swing out wide for the hit
        const t = Math.min(1, Math.max(0, (n - 118) / 30)), e = t * t * (3 - 2 * t), low = cu0 ? 0.42 : 0.66, near = Math.max(30, a.height * 1.35), fa = 0.95 * (sc.flip ? -1 : 1) - n * 0.0012;
        const L = (x, y) => x + (y - x) * e;
        ang = L(fa, ang);
        const d = L(near, dist), tx = L(a.pos.x, fx), ty = L(a.height * low, fy + look), tz = L(a.pos.z, fz);
        c.position.set(Math.max(-26, Math.min(26, tx + Math.sin(ang) * d)), L(a.height * (low - 0.06), fy + high), Math.min(74, tz + Math.cos(ang) * d));
        c.lookAt(tx, ty, tz); c.updateMatrixWorld();
        return;
      }
      c.position.set(Math.max(-24, Math.min(24, fx + Math.sin(ang) * dist)), fy + high, Math.min(sc.still ? 200 : 74, fz + Math.cos(ang) * dist)); // stay over the plaza, out of the houses
      c.lookAt(fx, fy + look, fz);
      c.updateMatrixWorld();
    };
    E.match.dropT = 1e9;
  }
}, sc);
const ticks = (n) => page.evaluate((n) => { for (let i = 0; i < n; i++) { window.E.tick(1 / 60); window.__clock.advance(1000 / 60); } }, n);
for (const k of sc.keys || []) { await ticks(30); await page.keyboard.down(k); await ticks(4); await page.keyboard.up(k); await ticks(60); }
if (sc.keys) await new Promise((r) => setTimeout(r, 1500));
const out = join(outDir, `${scene}.mp4`);
const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', String(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '14', '-pix_fmt', 'yuv420p', out], { stdio: ['pipe', 'inherit', 'inherit'] });
const cdp = await page.createCDPSession();
const t0 = Date.now(), total = sc.secs * FPS;
for (let i = 0; i < total; i++) {
  const skip = peek && i % Math.floor(total / 12) !== 0;
  if (sc.every && i % sc.every[0] === 10) await page.keyboard.down(sc.every[1]);
  if (sc.every && i % sc.every[0] === 14) await page.keyboard.up(sc.every[1]);
  await page.evaluate((i, sc, skip) => {
    const g = window.__game;
    window.__t = i / 60;
    if (sc.move && i === 45) g.press(0, { [sc.move]: true }, sc.move === 'special' ? 70 : 6);
    if (sc.mash && i % 14 === 0) {
      // a very excited player: always toward the nearest standing building, never short of rage
      const k = i / 14, a = k * 0.16;
      g.setMeter(0, { energy: 1, rage: 1 });
      g.press(0, { x: -Math.cos(a), y: Math.sin(a) * 0.8, [['ultimate', 'heavy', 'light', 'special', 'heavy', 'light', 'heavy', 'special'][k % 8]]: true }, 12);
    }
    for (const [f, x, y, z] of sc.blast || []) if (i === f) { const V = window.E.render.camera.position.constructor, p = new V(x, y, z); window.E.match.city.damage(p, 26, 4000, new V(0, 0, -1)); window.E.fx.explosion(p, 3); }
    if (sc.win && i > 30 && i < 200 && i % 24 === 0) g.press(0, { [i % 48 ? 'heavy' : 'light']: true }, 6);
    window.E.tick((sc.slow || 1) / 60); if (!skip || i % 6 === 0) window.E.draw();
    window.__clock.advance(1000 / 60);
  }, i, sc, skip);
  if (skip) continue;
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 93, optimizeForSpeed: true });
  if (!ff.stdin.write(Buffer.from(data, 'base64'))) await new Promise((r) => ff.stdin.once('drain', r));
}
ff.stdin.end(); await new Promise((r) => ff.on('close', r));
writeFileSync(join(outDir, `${scene}.json`), JSON.stringify(await page.evaluate(() => window.__ev)));
console.log(scene, total, 'frames', ((Date.now() - t0) / total).toFixed(0), 'ms/frame', await page.evaluate(() => window.__ev.length), 'sounds');
await browser.close();
