// Renders every SFX and every track, fails on silence / clipping / errors, and writes WAVs and spectrograms.
//   node test/audio-render.mjs                              everything (about 5 minutes)
//   node test/audio-render.mjs sfx|music|stems [name ...]   just those sounds / songs
//   node test/audio-render.mjs live|stress
// See also: audio-harmony.mjs (melody against chords) and audio-timing.mjs (synthesis time).
import { execFileSync, spawnSync } from 'node:child_process';
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { open } from './harness.mjs';

const [only, ...pick] = process.argv.slice(2);
const want = (part) => !only || only === part;
mkdirSync('test/out', { recursive: true });
execFileSync('node', ['build.mjs', '--entry', 'test/audio-render.entry.js', '--out', 'test/out/audio-render.html'], { stdio: 'inherit' });
const t = await open('test/out/audio-render.html', { width: 400, height: 300 });
await t.page.waitForFunction(() => window.__done, { timeout: 30000 });
const fails = [];
const db = (v) => (v > 0 ? (20 * Math.log10(v)).toFixed(1) : '-inf');

const { SFX, MUSIC, missing } = await t.page.evaluate(() => window.__names);
if (missing.length) fails.push(`no recipe for ${missing}`);

function saveWav(name, b64) {
  const path = `test/out/audio-${name}.wav`;
  writeFileSync(path, Buffer.from(b64, 'base64'));
  return path;
}

function check(label, r, { minRms = 0.004, minPeak = 0.1 } = {}) {
  if (r.nan) fails.push(`${label}: ${r.nan} non-finite samples`);
  if (r.peak >= 0.99) fails.push(`${label}: clipping (peak ${r.peak.toFixed(3)})`);
  if (r.peak < minPeak || r.rms < minRms) fails.push(`${label}: too quiet (peak ${r.peak.toFixed(3)} rms ${r.rms.toFixed(4)})`);
  if (r.failed?.length) fails.push(`${label}: ${r.failed.join('; ')}`);
}

/** Band energy in dB relative to the total, from a 16-bit WAV. */
function bands(path) {
  const b = readFileSync(path);
  const chs = b.readUInt16LE(22);
  const rate = b.readUInt32LE(24);
  const n = (b.length - 44) / 2 / chs;
  const N = 4096;
  const edges = [20, 80, 250, 800, 2500, 7000, 16000];
  const sums = new Array(edges.length - 1).fill(0);
  const re = new Float64Array(N);
  const im = new Float64Array(N);
  for (let s = 0; s + N <= n; s += N) {
    for (let i = 0; i < N; i++) {
      let v = 0;
      for (let c = 0; c < chs; c++) v += b.readInt16LE(44 + (s + i) * chs * 2 + c * 2);
      re[i] = (v / chs / 32768) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
      im[i] = 0;
    }
    for (let i = 1, j = 0; i < N; i++) {
      let bit = N >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
    }
    for (let len = 2; len <= N; len <<= 1) {
      const a = (-2 * Math.PI) / len;
      for (let i = 0; i < N; i += len) {
        for (let k = 0; k < len / 2; k++) {
          const wr = Math.cos(a * k);
          const wi = Math.sin(a * k);
          const p = i + k;
          const q = p + len / 2;
          const xr = re[q] * wr - im[q] * wi;
          const xi = re[q] * wi + im[q] * wr;
          re[q] = re[p] - xr; im[q] = im[p] - xi;
          re[p] += xr; im[p] += xi;
        }
      }
    }
    for (let k = 1; k < N / 2; k++) {
      const f = (k * rate) / N;
      for (let e = 0; e < sums.length; e++) if (f >= edges[e] && f < edges[e + 1]) sums[e] += re[k] * re[k] + im[k] * im[k];
    }
  }
  const total = sums.reduce((a, c) => a + c, 0) || 1;
  return sums.map((v) => Math.round(10 * Math.log10(v / total + 1e-9)));
}

function lufs(path) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', path, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' });
  const summary = r.stderr.slice(r.stderr.lastIndexOf('Summary:'));
  return { I: Number(/I:\s+(-?[\d.]+) LUFS/.exec(summary)?.[1]), tp: Number(/Peak:\s+(-?[\d.]+) dBFS/.exec(summary)?.[1]) };
}

function spectrogram(wav, png, size = '1200x500', log = true) {
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', wav, '-lavfi', `showspectrumpic=s=${size}:legend=1:fscale=${log ? 'log' : 'lin'}:drange=90`, png]);
}

console.log('chain gain for a sine: in 0.1 ->', (await t.page.evaluate(() => window.__unity(0.1))).toFixed(3),
  '| in 0.5 ->', (await t.page.evaluate(() => window.__unity(0.5))).toFixed(3),
  '| in 2.0 ->', (await t.page.evaluate(() => window.__unity(2))).toFixed(3));

if (want('sfx')) {
  console.log('\nSFX              dur   peak   rms   loud50 | bands sub/bass/lowmid/mid/high/air (dB of total)');
  for (const name of SFX.filter((n) => !pick.length || pick.includes(n))) {
    const r = await t.page.evaluate((n) => window.__sfx(n), name);
    const wav = saveWav(`sfx-${name}`, r.wav);
    check(`sfx ${name}`, r, name.startsWith('ui_') ? { minRms: 0.003, minPeak: 0.03 } : {});
    console.log(`${name.padEnd(15)} ${r.duration.toFixed(2).padStart(5)} ${db(r.peak).padStart(6)} ${db(r.rms).padStart(6)} ${db(r.loud).padStart(6)} | ${bands(wav).join(' ')}`);
  }
}

if (only === 'stems') {
  const plan = { title: ['verse2', 'chorus2'], boss: ['a2', 'b2'], select: ['a2', 'b'], reno: ['riff2', 'chorus'], sanfrancisco: ['wave', 'lift'], victory: ['party', 'sing'] };
  for (const [name, sections] of Object.entries(plan)) {
    if (pick.length && !pick.includes(name)) continue;
    const info = await t.page.evaluate((n) => window.__songInfo(n), name);
    const groups = [null, ...new Set(info.loop.events.map((e) => (e.inst === 'drum' ? 'drums' : e.inst)))];
    const row = [];
    for (const group of groups) {
      if (group && ['foghorn', 'wash', 'bling', 'gliss', 'riser'].includes(group)) continue;
      const r = await t.page.evaluate((n, g, s) => window.__stem(n, g, s), name, group, sections);
      const wav = saveWav(`stem-tmp`, r.wav);
      row.push(`${group || 'ALL'} ${lufs(wav).I}${group ? '' : ` LUFS [${bands(wav).join(' ')}]`}`);
    }
    console.log(name.padEnd(13), row.join(' | '));
  }
}

if (want('music')) {
  for (const name of MUSIC.filter((n) => !pick.length || pick.includes(n))) {
    const info = await t.page.evaluate((n) => window.__songInfo(n), name);
    const seconds = Math.max(24, info.intro.length + info.loop.length + 6);
    const r = await t.page.evaluate((n, s) => window.__music(n, s), name, seconds);
    const wav = saveWav(`music-${name}`, r.wav);
    check(`music ${name}`, r, { minRms: 0.02, minPeak: 0.2 });
    const l = lufs(wav);
    spectrogram(wav, `test/out/audio-music-${name}.png`, '1600x500');
    console.log(`\n${name}: intro ${r.intro.toFixed(1)}s loop ${r.loop.toFixed(1)}s, rendered ${seconds.toFixed(1)}s | events ${r.events}, samples ${r.samples}, prep ${r.prepMs.toFixed(0)}ms`);
    console.log(`  peak ${db(r.peak)} dB  rms ${db(r.rms)} dB  loud50 ${db(r.loud)}  ${l.I} LUFS  true peak ${l.tp}  bands ${bands(wav).join(' ')}`);
  }
}

if (!only || only === 'stress') {
  const r = await t.page.evaluate(() => window.__stress());
  const wav = saveWav('stress', r.wav);
  check('stress', r, { minRms: 0.05, minPeak: 0.3 });
  const l = lufs(wav);
  spectrogram(wav, 'test/out/audio-stress.png');
  console.log(`\nstress mix: peak ${db(r.peak)} dB rms ${db(r.rms)} dB ${l.I} LUFS true peak ${l.tp}`);
}

if (want('live')) {
  const r = await t.page.evaluate(() => window.__realtime());
  console.log('\nlive context:', JSON.stringify(r, (k, v) => (k === 'log' ? undefined : typeof v === 'number' ? +v.toFixed(4) : v), 1));
  for (const row of r.log) console.log('  ', row.join(' | '));
  if (r.thrown.length) fails.push(`threw: ${r.thrown.join('; ')}`);
  if (r.state !== 'running') fails.push(`context state ${r.state}`);
  for (const k of ['title', 'titleLater', 'reno', 'resumed', 'victory', 'sf']) if (!(r[k] > 0.01)) fails.push(`live ${k} silent (${r[k]})`);
  if (!(r.loopsOn > 0.02)) fails.push('loops inaudible');
  if (r.loopsOff > 0.0005 || r.loopCountAfter !== 0) fails.push(`stuck loop (${r.loopsOff}, ${r.loopCountAfter})`);
  if (r.pausedLoops > 0.002) fails.push(`loops audible while paused ${r.pausedLoops}`);
  if (r.silent > 0.001) fails.push(`still sounding after music(null): ${r.silent}`);
  if (r.voicesAfterSpam > 28) fails.push(`voice cap broken ${r.voicesAfterSpam}`);
  if (r.voicesWhilePaused !== 0 || r.bookedWhilePaused !== 0) fails.push(`effects survive pause (${r.voicesWhilePaused}, ${r.bookedWhilePaused})`);
  const na = await t.page.evaluate(() => window.__noAudio());
  console.log('no-WebAudio browser:', na);
  if (na !== 'ok') fails.push(na);
}

if (t.errors.length) fails.push(...t.errors);
const warnings = t.logs.filter((l) => l.startsWith('[warn]'));
if (warnings.length) console.log('\nwarnings:', warnings.slice(0, 10));
await t.close();
console.log(fails.length ? `\nFAIL\n - ${fails.join('\n - ')}` : '\nPASS');
process.exit(fails.length ? 1 : 0);
