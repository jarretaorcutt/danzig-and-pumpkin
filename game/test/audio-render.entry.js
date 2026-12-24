// Audio test page: renders effects and songs through the real mix chain with OfflineAudioContext.
import { createAudio } from '../src/audio/index.js';
import { SFX, MUSIC } from '../src/core/constants.js';
import { RECIPES } from '../src/audio/sfx.js';
import { SONGS } from '../src/audio/songs.js';

const RATE = 44100;

function stats(buf) {
  let peak = 0;
  let sum = 0;
  let n = 0;
  let nan = 0;
  let last = 0;
  const chs = [];
  for (let c = 0; c < buf.numberOfChannels; c++) chs.push(buf.getChannelData(c));
  for (const d of chs) {
    for (let i = 0; i < d.length; i++) {
      const v = d[i];
      if (!Number.isFinite(v)) { nan++; continue; }
      const a = Math.abs(v);
      if (a > peak) peak = a;
      if (a > 0.001) last = Math.max(last, i);
      sum += v * v;
      n++;
    }
  }
  // Loudest 50 ms window.
  let loud = 0;
  const w = Math.round(RATE * 0.05);
  for (let s = 0; s + w <= chs[0].length; s += w >> 1) {
    let e = 0;
    for (const d of chs) for (let i = s; i < s + w; i++) e += d[i] * d[i];
    loud = Math.max(loud, Math.sqrt(e / (w * chs.length)));
  }
  return { peak, rms: Math.sqrt(sum / Math.max(1, n)), loud, nan, lastSound: last / RATE };
}

function wavBase64(buf) {
  const chs = buf.numberOfChannels;
  const n = buf.length;
  const bytes = new Uint8Array(44 + n * chs * 2);
  const v = new DataView(bytes.buffer);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) bytes[o + i] = s.charCodeAt(i); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n * chs * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, chs, true); v.setUint32(24, buf.sampleRate, true);
  v.setUint32(28, buf.sampleRate * chs * 2, true); v.setUint16(32, chs * 2, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, n * chs * 2, true);
  const data = [];
  for (let c = 0; c < chs; c++) data.push(buf.getChannelData(c));
  let o = 44;
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < chs; c++) {
      v.setInt16(o, Math.max(-1, Math.min(1, data[c][i])) * 32767, true);
      o += 2;
    }
  }
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

async function offline(seconds, fn) {
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * RATE), RATE);
  const audio = createAudio({ context: ctx });
  audio.unlock();
  // Full-up volumes: the worst case for clipping.
  audio.setVolumes({ music: 1, sfx: 1, voice: 1 });
  await fn(audio, ctx);
  const buf = await ctx.startRendering();
  return { buf, audio };
}

window.__names = { SFX, MUSIC, missing: SFX.filter((n) => !RECIPES[n]) };

/**
 * Feed the sequencer a second at a time, pausing the offline render in between: the graph then only holds
 * the notes that are about to sound, as it does in the game (and it renders far faster).
 */
function liveSchedule(audio, ctx, seconds, step = 1) {
  for (let s = step; s < seconds; s += step) {
    ctx.suspend(s).then(() => {
      audio._debug.scheduleMusic(Math.min(seconds, s + step + 0.3));
      ctx.resume();
    });
  }
  audio._debug.scheduleMusic(step + 0.3);
}

window.__sfx = async (name, variant) => {
  const probe = createAudio({ context: new OfflineAudioContext(2, 128, RATE) });
  const s = probe._debug.sample(name, variant || 0);
  const dur = s.ch[0].length / s.sr;
  const loop = !!RECIPES[name].loop;
  const { buf, audio } = await offline(loop ? Math.max(4, dur * 3) : dur + 0.15, (a) => {
    if (loop) a.loop(name); else a.sfx(name);
  });
  return { ...stats(buf), duration: dur, rawPeak: Math.max(...s.ch.map((c) => c.reduce((m, v) => Math.max(m, Math.abs(v)), 0))), failed: audio._debug.stats.failed, wav: wavBase64(buf) };
};

window.__music = async (name, seconds) => {
  const t0 = performance.now();
  let info;
  let prepMs = 0;
  const { buf, audio } = await offline(seconds, (a) => {
    a.setVolumes({ music: 0.7 });
    a.music(name);
    prepMs = performance.now() - t0;
    liveSchedule(a, a._debug.context, seconds);
    const song = a._debug.song(name);
    info = {
      intro: song.intro.length, loop: song.loop.length,
      events: song.intro.events.length + song.loop.events.length,
      samples: new Set(song.intro.events.concat(song.loop.events).map((e) => e.key)).size,
    };
  });
  return { ...stats(buf), ...info, prepMs, renderMs: performance.now() - t0, failed: audio._debug.stats.failed, wav: wavBase64(buf) };
};

window.__songInfo = (name) => {
  const a = createAudio({ context: new OfflineAudioContext(2, 128, RATE) });
  const s = a._debug.song(name);
  const strip = (e) => ({ time: e.time, inst: e.inst, notes: e.notes, seconds: e.seconds, mode: e.mode });
  return { bpm: s.bpm, intro: { length: s.intro.length, events: s.intro.events.map(strip) }, loop: { length: s.loop.length, events: s.loop.events.map(strip) } };
};

/** Music at full volume with a brawl on top of it. */
window.__stress = async () => {
  const seconds = 12;
  const { buf, audio } = await offline(seconds, (a) => {
    a.music('boss');
    liveSchedule(a, a._debug.context, seconds);
    const hits = ['punch', 'heavy', 'collapse', 'explosion', 'crumble', 'glass', 'block', 'land', 'step', 'tank_fire'];
    for (let t = 0.5, i = 0; t < 11; t += 0.11, i++) a.sfx(hits[i % hits.length], { delay: t, volume: 1, pan: ((i % 5) - 2) / 3 });
    a.sfx('roar_danzig', { delay: 2 });
    a.sfx('roar_pumpkin', { delay: 2.1 });
    a.sfx('roar_yeti', { delay: 2.2 });
    a.sfx('ko', { delay: 6 });
    a.sfx('fight', { delay: 6.05 });
    a.loop('beam_loop');
    a.loop('vacuum_loop');
    a.loop('heli_loop');
  });
  return { ...stats(buf), failed: audio._debug.stats.failed, wav: wavBase64(buf) };
};

/** A plain sine through the master chain, to check the chain's gain. */
window.__unity = async (level) => {
  const ctx = new OfflineAudioContext(2, RATE, RATE);
  const audio = createAudio({ context: ctx });
  audio.unlock();
  const o = ctx.createOscillator();
  const gn = ctx.createGain();
  gn.gain.value = level;
  o.frequency.value = 440;
  o.connect(gn);
  gn.connect(audio._debug.graph.master);
  o.start();
  const buf = await ctx.startRendering();
  const d = buf.getChannelData(0);
  let peak = 0;
  for (let i = RATE / 2; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
  return peak;
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** The real AudioContext path: scheduler timer, crossfades, loops, pause, silence afterwards. */
window.__realtime = async () => {
  const log = [];
  const thrown = [];
  const attempt = (label, fn) => { try { return fn(); } catch (e) { thrown.push(`${label}: ${e.message}`); return null; } };

  // Watch the main thread for stalls while samples render in the background.
  let maxGap = 0;
  let prev = performance.now();
  const probe = setInterval(() => { const n = performance.now(); maxGap = Math.max(maxGap, n - prev); prev = n; }, 4);

  const t0 = performance.now();
  const audio = createAudio();
  const createMs = performance.now() - t0;
  attempt('sfx before unlock', () => audio.sfx('punch'));
  attempt('loop before unlock', () => audio.loop('beam_loop').stop());
  attempt('music before unlock', () => audio.music('title'));
  attempt('announce before unlock', () => audio.announce('Danzig versus Pumpkin'));
  attempt('misc before unlock', () => { audio.setVolumes({ music: 0.7 }); audio.pause(true); audio.pause(false); audio.update(0.016); audio.stopAllLoops(); });
  attempt('bad names', () => { audio.sfx('nope'); audio.music('nope'); audio.loop('nope').stop(); audio.sfx('punch', null); audio.setVolumes(); });

  while (audio._debug.pending > 0 && performance.now() - t0 < 30000) await sleep(100);
  const backgroundMs = performance.now() - t0;
  clearInterval(probe);

  audio.unlock();
  await sleep(300);
  const ctx = audio._debug.context;
  const graph = audio._debug.graph;
  const tap = (node) => {
    const an = ctx.createAnalyser();
    an.fftSize = 8192;
    node.connect(an);
    const data = new Float32Array(an.fftSize);
    return () => {
      an.getFloatTimeDomainData(data);
      let s = 0;
      for (const v of data) s += v * v;
      return Math.sqrt(s / data.length);
    };
  };
  const out = tap(graph.clip);
  const loopOut = tap(graph.loops);
  const sfxOut = tap(graph.sfx);
  const level = async (label, meter, ms, n = 6) => {
    let sum = 0;
    for (let i = 0; i < n; i++) { await sleep(ms / n); sum += meter(); }
    const v = sum / n;
    log.push([label, +v.toFixed(4), audio._debug.track, +ctx.currentTime.toFixed(2)]);
    return v;
  };

  const r = { state: ctx.state };
  r.title = await level('title playing', out, 1500);
  r.titleLater = await level('title later', out, 3000);
  attempt('music reno', () => audio.music('reno'));
  r.reno = await level('crossfade to reno', out, 2500);
  r.renoTrack = audio._debug.track;
  attempt('music reno again', () => audio.music('reno'));

  const beam = audio.loop('beam_loop', { volume: 0.8 });
  const heli = audio.loop('heli_loop', { volume: 0.6 });
  const extra = [];
  for (let i = 0; i < 12; i++) extra.push(audio.loop('heli_loop'));
  r.loopCount = audio._debug.loops;
  r.loopsOn = await level('loops on', loopOut, 600);
  beam.stop(); beam.stop(); heli.stop();
  extra.forEach((h) => h.stop());
  await sleep(400);
  r.loopsOff = await level('loops stopped', loopOut, 400);
  r.loopCountAfter = audio._debug.loops;

  for (let i = 0; i < 400; i++) audio.sfx(['punch', 'heavy', 'glass', 'crumble', 'explosion'][i % 5], { delay: (i % 40) * 0.001 });
  for (let i = 0; i < 60; i++) audio.sfx('punch', { delay: i * 0.035 });
  r.voicesAfterSpam = audio._debug.voices;

  audio.loop('vacuum_loop');
  audio.pause(true);
  await sleep(600);
  r.pausedLoops = await level('paused: loop bus into sfx', sfxOut, 300);
  audio.sfx('punch');
  r.voicesWhilePaused = audio._debug.voices;
  r.bookedWhilePaused = audio._debug.booked;
  audio.sfx('ui_select');
  r.uiWhilePaused = audio._debug.voices;
  r.pausedMusic = await level('paused music (muffled)', out, 800);
  audio.pause(false);
  await sleep(200);
  r.resumed = await level('resumed', out, 800);

  audio.announce('K O! Pumpkin wins!');
  // As the engine does at the end of a match: jingle and victory theme requested together.
  audio.sfx('win');
  audio.music('victory');
  r.jingle = await level('win jingle', out, 1200);
  r.victory = await level('victory theme', out, 2500);
  r.loopCountVictory = audio._debug.loops;

  // Ask for a song that has never been rendered: it must arrive on its own without blocking.
  audio.music('sanfrancisco');
  const w0 = performance.now();
  while (audio._debug.track !== 'sanfrancisco' && performance.now() - w0 < 10000) await sleep(25);
  r.switchMs = performance.now() - w0;
  r.sf = await level('san francisco', out, 2000);

  audio.music(null);
  await sleep(2200);
  r.silent = await level('after music(null)', out, 500);

  r.createMs = createMs;
  r.backgroundMs = backgroundMs;
  r.maxMainThreadGapMs = maxGap;
  r.stats = { ...audio._debug.stats };
  r.log = log;
  r.thrown = thrown;
  return r;
};

window.__noAudio = () => {
  const A = window.AudioContext;
  const W = window.webkitAudioContext;
  const S = window.speechSynthesis;
  window.AudioContext = undefined;
  window.webkitAudioContext = undefined;
  Object.defineProperty(window, 'speechSynthesis', { value: undefined, configurable: true });
  try {
    const a = createAudio();
    a.unlock();
    a.sfx('punch');
    a.loop('heli_loop').stop();
    a.music('title');
    a.announce('hello');
    a.setVolumes({ music: 0.2 });
    a.pause(true);
    a.pause(false);
    a.update(0.1);
    a.stopAllLoops();
    return 'ok';
  } catch (e) {
    return `threw ${e.message}`;
  } finally {
    window.AudioContext = A;
    window.webkitAudioContext = W;
    Object.defineProperty(window, 'speechSynthesis', { value: S, configurable: true });
  }
};

/** One instrument group of a song on its own (for balancing the mix). */
window.__stem = async (name, group, sections) => {
  const song = SONGS[name];
  const saved = { intro: song.intro, loop: song.loop, gains: Object.entries(song.mix).map(([k, v]) => [k, v.gain]) };
  song.intro = [];
  song.loop = sections;
  if (group) for (const [k, v] of Object.entries(song.mix)) if (k !== group) v.gain = 0;
  const beats = sections.reduce((n, s) => n + song.sections[s].bars * 4, 0);
  const seconds = (beats * 60) / song.bpm;
  const { buf } = await offline(seconds, (a) => {
    a.setVolumes({ music: 0.7 });
    a.music(name);
    liveSchedule(a, a._debug.context, seconds);
  });
  song.intro = saved.intro;
  song.loop = saved.loop;
  for (const [k, g] of saved.gains) song.mix[k].gain = g;
  return { ...stats(buf), wav: wavBase64(buf) };
};

window.__done = true;
