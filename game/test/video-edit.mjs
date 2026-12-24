// Cuts the trailer: footage + titles + the game's own sound, timed in bars of a song (the trailer: 176 bpm, 44 bars = 60 s).
//   node test/video-edit.mjs <workDir> <edit.json> <music.wav> <out.mp4> [--draft | --keep-titles | --sound-only]
import puppeteer from 'puppeteer-core';
import { execFile } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, linkSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [work, editFile, music, out, draft] = process.argv.slice(2);
const edit = JSON.parse(readFileSync(editFile, 'utf8'));
const BARS = edit.bars || 44, FPS = 60, BAR = 240 / (edit.bpm || 176), W = resolve(work);
const frameAt = (bar) => Math.round(bar * BAR * FPS);
const total = frameAt(BARS), SECS = total / FPS;

let bar = 0;
const clips = edit.clips.map(([scene, from, bars]) => { const c = { scene, from, a: frameAt(bar), b: frameAt(bar + bars) }; bar += bars; return c; });
if (Math.abs(bar - BARS) > 1e-6) throw new Error(`clips add up to ${bar} bars, not ${BARS}`);
const titles = edit.titles.map((d) => ({ ...d, at: frameAt(d.bar) / FPS, secs: (frameAt(d.bar + d.bars) - frameAt(d.bar)) / FPS }));

// sound calls, moved to where their footage sits in the cut
const events = [];
clips.forEach((c, n) => {
  const T = c.a / FPS, len = (c.b - c.a) / FPS, live = new Map();
  for (const e of JSON.parse(readFileSync(join(W, 'raw', `${c.scene}.json`)))) {
    const id = `${n}:${e.id}`;
    if (e.t >= c.from + len) break;
    if (e.t < c.from) { if (e.k === 'loop') live.set(id, e); if (e.k === 'stop') live.delete(id); continue; }
    if (e.k === 'say' && !(edit.liveVoice || []).includes(c.scene)) continue; // the announcer speaks where the edit says so
    if (['fight', 'round', 'win', 'lose'].includes(e.n) && !edit.jingles) continue;
    events.push({ ...e, id, t: T + e.t - c.from });
    if (e.k === 'loop') live.set(id, e); if (e.k === 'stop') live.delete(id);
  }
  for (const [id, e] of live) { if (e.t < c.from) events.push({ ...e, id, t: T }); events.push({ k: 'stop', id, t: T + len - 0.02 }); }
});
for (const d of titles) if (d.hit !== false) events.push({ k: 'sfx', n: d.kind === 'plate' ? 'whoosh' : 'heavy', t: d.at + 0.02, o: { volume: 0.8 } });
for (const [n, b, volume] of edit.sounds || []) events.push({ k: 'sfx', n, t: b * BAR, o: { volume } });
for (const [n, b] of edit.say || []) events.push({ k: 'say', n, t: b * BAR });
events.sort((x, y) => x.t - y.t);

const browsers = [];
const launch = () => puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 90000, args: ['--allow-file-access-from-files'] });
const page = async (f) => { const b = await launch(); browsers.push(b); const p = await b.newPage(); p.on('console', (m) => console.log(m.text())); p.on('pageerror', (e) => console.log('ERR', e.message)); await p.setViewport({ width: 1920, height: 1080 }); await p.goto(pathToFileURL(join(W, f)).href); await p.waitForFunction(() => window.__done); return p; };
const soundJob = (async () => {
  const t0 = Date.now();
  const p = await page('sound.html');
  for (const [file, list] of [['sfx.wav', events.filter((e) => e.k !== 'say')], ['voice.wav', events.filter((e) => e.k === 'say')]]) {
    writeFileSync(join(W, file), await pcmWav(await p.evaluate((e) => window.__mix(e[0], e[1]), [list, SECS])));
  }
  console.log('sound mixed in', Date.now() - t0, 'ms');
})();
async function pcmWav(b64) {
  const d = Buffer.from(b64, 'base64'), h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + d.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22);
  h.writeUInt32LE(48000, 24); h.writeUInt32LE(192000, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(d.length, 40);
  return Buffer.concat([h, d]);
}
const dir = join(W, 'titles');
const soundOnly = process.argv.includes('--sound-only'); // new sound under the picture of the last run
const keep = soundOnly || process.argv.includes('--keep-titles');
if (!keep) { rmSync(dir, { recursive: true, force: true }); mkdirSync(dir); }
const name = (i) => join(dir, `${String(i).padStart(5, '0')}.png`);
if (!keep) await Promise.all([0, 1, 2].map(async (w) => {
  const p = await page('titles.html');
  await p.evaluate((t) => window.__set(t), titles);
  let last = null, lastFile = null;
  for (let i = Math.floor((total * w) / 3); i < Math.floor((total * (w + 1)) / 3); i++) {
    const key = await p.evaluate((t) => window.__render(t), i / FPS);
    if (key === last) linkSync(lastFile, name(i));
    else { await p.screenshot({ path: name(i), omitBackground: true, optimizeForSpeed: true }); last = key; lastFile = name(i); }
  }
}));
await soundJob;
await Promise.all(browsers.map((b) => b.close()));

// each clip is encoded on its own, four at a time, then joined without re-encoding
const run = (args) => new Promise((ok, bad) => execFile('ffmpeg', ['-y', '-loglevel', 'error', ...args], (e, so, se) => (e ? bad(new Error(se || e.message)) : ok(se))));
const seg = (i) => join(W, `seg${String(i).padStart(2, '0')}.mp4`);
const queue = clips.map((c, i) => async () => {
  const len = c.b - c.a, end = i === clips.length - 1 ? `,fade=t=out:s=${len - 24}:n=24` : '';
  await run(['-threads', '4', '-ss', c.from.toFixed(4), '-i', join(W, 'raw', `${c.scene}.mp4`), '-framerate', String(FPS), '-start_number', String(c.a), '-i', join(dir, '%05d.png'),
    '-filter_complex', `[0:v]setpts=PTS-STARTPTS[b];[b][1:v]overlay=0:0:format=auto${end},format=yuv420p[v]`, '-map', '[v]', '-frames:v', String(len), '-r', String(FPS),
    '-c:v', 'libx264', '-preset', draft ? 'ultrafast' : 'medium', '-crf', draft ? '26' : '20', '-maxrate', '16M', '-bufsize', '24M', '-video_track_timescale', '60000', '-an', seg(i)]);
});
if (!soundOnly) await Promise.all([0, 1, 2, 3].map(async () => { while (queue.length) await queue.shift()(); }));
writeFileSync(join(W, 'segs.txt'), clips.map((_, i) => `file '${seg(i).replace(/\\/g, '/')}'`).join('\n'));
await run(['-i', music, '-i', join(W, 'sfx.wav'), '-i', join(W, 'voice.wav'), '-filter_complex',
  `[0:a]aresample=48000,atrim=0:${SECS},volume=${edit.musicGain}[m];[1:a]volume=${edit.sfxGain},asplit[s1][s2];`
  + `[m][s2]sidechaincompress=threshold=0.12:ratio=2.5:attack=8:release=220[md];[md][s1]amix=inputs=2:normalize=0[bed];[2:a]volume=${edit.voiceGain || 1},asplit[v1][v2];[bed][v2]sidechaincompress=threshold=0.03:ratio=5:attack=15:release=260[low];[low][v1]amix=inputs=2:normalize=0,alimiter=limit=0.89:level=0,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=192000,alimiter=limit=0.76:level=0:attack=2:release=60,aresample=48000,atrim=0:${SECS},afade=t=out:st=${SECS - (edit.fade || 0.7)}:d=${edit.fade || 0.7}[a]`,
  '-map', '[a]', '-c:a', 'pcm_s16le', join(W, 'mix.wav')]);
await run(['-f', 'concat', '-safe', '0', '-i', join(W, 'segs.txt'), '-i', join(W, 'mix.wav'), '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-t', String(SECS), '-movflags', '+faststart', out]);
console.log('cut', out, clips.length, 'clips', titles.length, 'titles', events.length, 'sounds');
