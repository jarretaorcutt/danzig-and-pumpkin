// Plays a short match in every city and proves that the recorded effects decode, play and never clip or fail.
//   node test/sfx-samples.mjs [city]
import { execFileSync } from 'node:child_process';
import { open } from './harness.mjs';

execFileSync(process.execPath, ['build.mjs', '--out', 'test/out/sfx-samples.html'], { stdio: 'inherit' });
const cpu = (...ids) => ids.map((monster) => ({ monster, control: 'cpu' }));
const only = process.argv[2];
const runs = [['reno', cpu('danzig', 'sucktron', 'kyla')], ['sanfrancisco', cpu('tessie', 'clawdius', 'kitty', 'atreyu')], ['northpole', cpu('yeti', 'pumpkin', 'shiloh')]];
let failed = 0;
for (const [city, players] of runs) {
  if (only && city !== only) continue;
  const t = await open('test/out/sfx-samples.html', { width: 960, height: 540 });
  const r = await t.page.evaluate(async (config) => {
    const g = window.__game;
    const sleep = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
    await g.ready;
    const audio = g.engine.audio;
    g.engine.unlockAudio();
    const t0 = performance.now();
    const early = audio._debug.samples.decoded;
    audio.sfx('punch'); // before anything is decoded: the synthesized version
    const earlyVoices = audio._debug.booked;
    await audio._debug.loadSamples();
    const decodeMs = performance.now() - t0;
    // Tap the very end of the chain.
    const { context: ctx, graph } = audio._debug;
    const tap = ctx.createAnalyser();
    tap.fftSize = 32768;
    graph.clip.connect(tap);
    const d = new Float32Array(tap.fftSize);
    let peak = 0;
    let heard = 0;
    g.start(config);
    let ambience = null;
    const until = performance.now() + 26000;
    while (performance.now() < until) {
      await sleep(250);
      ambience = audio._debug.ambience || ambience;
      tap.getFloatTimeDomainData(d);
      let m = 0;
      for (const v of d) m = Math.max(m, Math.abs(v));
      peak = Math.max(peak, m);
      if (m > 0.01) heard++;
    }
    const s = audio._debug.samples;
    return { early, earlyVoices, decodeMs, decoded: s.decoded, total: s.total, failed: s.failed, plays: s.plays, peak, heard, ambience, state: ctx.state, synthFailed: audio._debug.stats.failed, time: g.snapshot().time, errors: g.snapshot().errors };
  }, { mode: 'ffa', city, players, difficulty: 'hard' });
  const errors = [...t.errors, ...(r.errors || [])];
  const ok = !errors.length && r.decoded === r.total && !r.failed.length && !r.synthFailed.length && r.peak <= 1 && r.earlyVoices > 0 && r.ambience && Object.keys(r.plays).length > 8;
  if (!ok) failed++;
  console.log(ok ? 'ok  ' : 'FAIL', city, JSON.stringify(r), errors.slice(0, 3));
  await t.close();
}
process.exit(failed ? 1 : 0);
