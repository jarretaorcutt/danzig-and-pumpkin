// The announcer in the real game, headless: clips really start at Round / Fight / K.O. / wins, obey volume,
// mute and pause, and an unknown line stays silent.   node test/audio-announcer.mjs [--no-build]
import { execFileSync } from 'node:child_process';
import { open } from './harness.mjs';

const out = 'test/out/audio-announcer.html';
if (!process.argv.includes('--no-build')) execFileSync('node', ['build.mjs', '--entry', 'src/main.js', '--out', out], { stdio: 'inherit' });
const t = await open(out, { width: 640, height: 360, query: '?autotest=1' });
const fails = [];
const ok = (cond, label, info = '') => { console.log(cond ? 'ok  ' : 'FAIL', label, info); if (!cond) fails.push(label); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await t.page.waitForFunction(() => window.__game, { timeout: 60000 });
  await t.page.evaluate(() => window.__game.ready.then(() => { window.__game.setManual(true); }));
  await t.page.keyboard.press('Enter');
  await wait(1500);
  await t.page.evaluate(() => { window.__a = window.__game.engine.audio; window.__h = window.__a._debug.announcer.history; });
  ok(await t.page.evaluate(() => window.__a._debug.context.state === 'running'), 'context running');

  await t.page.evaluate(() => window.__game.start({ mode: 'versus', players: [{ monster: 'danzig', control: 'p1' }, { monster: 'shiloh', control: 'cpu' }], city: 'reno', difficulty: 'normal' }));
  // Step in near real time so the lines have their real spacing.
  const run = async (seconds, until) => {
    const end = Date.now() + seconds * 1000;
    let last = Date.now();
    while (Date.now() < end) {
      const n = Math.min(12, Math.max(1, Math.round(((Date.now() - last) / 1000) * 60)));
      last = Date.now();
      await t.page.evaluate((k) => window.__game.step(k, 1 / 60, 0), n);
      if (until && (await t.page.evaluate((k) => window.__h.some((x) => x.key === k), until))) return true;
      await wait(4);
    }
    return false;
  };
  ok(await run(40, 'fight'), 'Round and Fight start');
  await t.page.evaluate(() => { const m = window.__game.engine.match; m.fighters[1].hp = 0; m.knockOut(m.fighters[1]); });
  ok(await run(40, 'danzig wins'), 'K.O. and winner start');
  const lines = await t.page.evaluate(() => window.__h.map((x) => `${x.key}#${x.take + 1} @${x.at.toFixed(2)}s (${x.seconds.toFixed(2)}s)`));
  console.log(lines.join('\n'));
  for (const key of ['round 1', 'fight', 'k o', 'danzig wins']) ok(lines.some((l) => l.startsWith(`${key}#`)), `heard "${key}"`);

  // Level of the voice against the music, volume, mute, pause, unknown text.
  const r = await t.page.evaluate(async () => {
    const a = window.__a;
    const d = a._debug;
    const h = window.__h;
    const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
    const an = d.context.createAnalyser();
    an.fftSize = 8192;
    d.graph.clip.connect(an);
    const buf = new Float32Array(an.fftSize);
    const level = async (ms) => {
      let s = 0, n = 0, p = 0;
      const end = performance.now() + ms;
      while (performance.now() < end) { an.getFloatTimeDomainData(buf); for (const v of buf) { s += v * v; n++; p = Math.max(p, Math.abs(v)); } await sleep(60); }
      return { rms: +(10 * Math.log10(s / n + 1e-12)).toFixed(1), peak: +(20 * Math.log10(p + 1e-9)).toFixed(1) };
    };
    const o = {};
    a.pause(false); a.stopAllLoops(); a.music('reno'); await sleep(3000);
    o.music = await level(900);
    a.announce('Fight!'); await sleep(60); o.withFight = await level(600); await sleep(1500);
    a.music(null); await sleep(2500);
    a.announce('Fight!'); await sleep(60); o.fightAlone = await level(600); await sleep(1500);
    let n = h.length;
    a.announce('Hello there'); a.announce(''); a.announce(undefined); a.announce('constructor'); await sleep(200); o.unknown = h.length - n;
    a.announce('Pumpkin wins!'); await sleep(250); o.before = d.announcer.playing; a.pause(true); await sleep(80); o.paused = d.announcer.playing;
    a.announce('Fight!'); await sleep(150); o.whilePaused = d.announcer.playing; a.announce('Danzig!'); await sleep(200); o.testLine = d.announcer.playing; a.pause(false); await sleep(1500);
    a.announce('KYLA'); await sleep(150); a.announce('K O!'); await sleep(150); o.interrupt = d.announcer.playing;
    a.announce('Yeti nobody'); a.announce('KITTY'); await sleep(150); o.lowerWaits = d.announcer.playing; await sleep(1700); 
    a.setVolumes({ voice: 0 }); n = h.length; a.announce('Fight!'); await sleep(200); o.muted = h.length - n; a.setVolumes({ voice: 1 });
    // Every line in the index decodes.
    const keys = [...new Set(d.announcer.keys)];
    o.keys = keys.length; o.broken = [];
    for (const k of keys) { const m = h.length; const last = h[m - 1]; a.announce(k); await sleep(60); if (h[h.length - 1] === last) await sleep(400); if (h[h.length - 1]?.key !== k) o.broken.push(k); d.announcer.stop(); await sleep(70); }
    return o;
  });
  console.log(r);
  ok(r.unknown === 0, 'unknown text is silent');
  ok(r.before === 'pumpkin wins' && r.paused === null && r.whilePaused === null, 'pause stops the line');
  ok(r.testLine === 'danzig', 'volume test line works while paused');
  ok(r.interrupt === 'k o' && r.lowerWaits === 'k o', 'K.O. interrupts a name and is not interrupted by one');
  ok(r.muted === 0, 'mute');
  ok(r.broken.length === 0, `all ${r.keys} lines decode and play`, r.broken.join());
  ok(r.withFight.rms > r.music.rms + 3, 'voice stands clear of the music');
  ok(!t.errors.length, 'no page errors', t.errors.join('\n'));
} finally { await t.close(); }
console.log(fails.length ? `FAILED: ${fails.join('; ')}` : 'announcer ok');
process.exit(fails.length ? 1 : 0);
