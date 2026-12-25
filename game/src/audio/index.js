// Game audio: createAudio(). Music and most small sounds are synthesized here with WebAudio. The big effects
// play real recordings (samples.js) as soon as they are decoded, and their synthesized version until then.
// The announcer is recorded too (announcer.js).
//
// Samples (effects, drum hits, guitar notes, gang vocals...) are computed once into buffers, in small
// time slices so the game never hitches. Music is a lookahead sequencer playing those buffers.
//
// master chain:  music / sfx / loops / ui / announcer -> limiter -> trim -> soft clip -> speakers

import { MUSIC } from '../core/constants.js';
import { RECIPES } from './sfx.js';
import { createSampleBank } from './samples.js';
import { renderInstrument } from './instruments.js';
import { SONGS } from './songs.js';
import { compileSong } from './sequencer.js';
import { rng } from './dsp.js';
import { createAnnouncer, lineKey } from './announcer.js';
import { createReporter } from './reporter.js';

const LOOKAHEAD = 0.45;
const MAX_VOICES = 28;
const SFX_LEVEL = 0.92;
const MUSIC_LEVEL = 0.42;
const LOOP_LIFE = { beam_loop: 25, vacuum_loop: 25, heli_loop: 180, drone_loop: 180 };
const DRUM_PAN = { h: 0.22, o: 0.22, r: 0.3, c: 0, t: -0.28, m: 0.04, l: 0.3, w: -0.3, q: 0.36, x: -0.12, p: 0, T: -0.1, k: 0, s: 0 };
/** Menu and result tracks: nothing from a match should still be buzzing under these. */
const QUIET_TRACKS = ['title', 'select', 'victory'];
/** City air under a match, by music track (the boss fight is in Reno). */
const AMBIENCE = { reno: 'amb_city', boss: 'amb_city', sanfrancisco: 'amb_city', tahoe: 'amb_winter', mountrose: 'amb_winter', northpole: 'amb_winter' };
const AMBIENCE_LEVEL = { amb_city: 0.2, amb_winter: 0.24 };
const PREP_ORDER = [
  // The slowest to compute go first, so any hitch happens behind the loading screen.
  'fight', 'ko', 'collapse', 'win', 'roar_danzig', 'beam_loop', 'vacuum_loop', 'roar_yeti', 'lose', 'rage',
  'ui_move', 'ui_select', 'ui_back', 'whoosh', 'punch', 'heavy', 'block', 'step', 'land', 'jump', 'grab', 'throw',
];

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo));
const curveGain = (v) => Math.pow(clamp(v, 0, 1), 1.4);
const noop = () => {};
const IN_BUFFER = Object.freeze({ buffered: true });
const silentHandle = () => ({ stop: noop, set: noop });

function softClipCurve() {
  const n = 2049;
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    const a = Math.abs(x);
    c[i] = a < 0.72 ? x : Math.sign(x) * (0.72 + 0.23 * Math.tanh((a - 0.72) / 0.23));
  }
  return c;
}

export function createAudio(options = {}) {
  const injected = options.context || null;
  const offline = !!(injected && typeof injected.startRendering === 'function');
  let ctx = null;
  let g = null; // audio graph
  let dead = false;
  let paused = false;
  const volumes = { music: 0.7, sfx: 1, voice: 1 };

  // ------------------------------------------------------------ sample cache and background rendering
  const raw = new Map(); // key -> { ch, sr }
  const buffers = new Map(); // key -> AudioBuffer
  const jobs = new Map(); // key -> () => sample
  let queue = [];
  let pumping = false;
  let resolveReady = noop;
  const ready = new Promise((resolve) => { resolveReady = resolve; });
  const stats = { renderMs: 0, slowestMs: 0, slowest: '', failed: [] };

  function makeSample(key, make) {
    let s = raw.get(key);
    if (s) return s;
    const t0 = performance.now();
    try {
      s = make();
    } catch (err) {
      stats.failed.push(`${key}: ${err && err.message}`);
      console.warn('[audio] could not render', key, err);
      s = { ch: [new Float32Array(64)], sr: 44100 };
    }
    const ms = performance.now() - t0;
    stats.renderMs += ms;
    if (ms > stats.slowestMs) { stats.slowestMs = ms; stats.slowest = key; }
    raw.set(key, s);
    return s;
  }

  function addJob(key, make, urgent = false) {
    if (raw.has(key)) return;
    if (!jobs.has(key)) {
      jobs.set(key, make);
      if (urgent) queue.unshift(key);
      else queue.push(key);
    } else if (urgent) {
      queue = queue.filter((k) => k !== key);
      queue.unshift(key);
    }
  }

  function pump() {
    if (dead) { pumping = false; return; }
    const t0 = performance.now();
    while (queue.length && performance.now() - t0 < 9) {
      const key = queue.shift();
      const make = jobs.get(key);
      jobs.delete(key);
      if (make) {
        makeSample(key, make);
        if (ctx) bufferFor(key);
      }
    }
    checkWanted();
    if (queue.length) setTimeout(pump, 6);
    else {
      pumping = false;
      resolveReady();
    }
  }

  function startPump() {
    if (pumping || offline || dead || !queue.length) return;
    pumping = true;
    setTimeout(pump, 0);
  }

  /** AudioBuffer for a key; renders it right now if the background queue has not reached it yet. */
  function bufferFor(key, make) {
    let b = buffers.get(key);
    if (b) return b;
    const job = make || jobs.get(key);
    let s = raw.get(key);
    if (!s) {
      if (!job) return null;
      s = makeSample(key, job);
      jobs.delete(key);
    }
    b = ctx.createBuffer(s.ch.length, s.ch[0].length, s.sr);
    for (let c = 0; c < s.ch.length; c++) b.copyToChannel(s.ch[c], c);
    buffers.set(key, b);
    raw.set(key, IN_BUFFER); // the AudioBuffer holds its own copy; do not keep two
    return b;
  }

  const sfxKey = (name, v) => `sfx:${name}:${v}`;

  function queueSfx() {
    const names = [...PREP_ORDER, ...Object.keys(RECIPES).filter((n) => !PREP_ORDER.includes(n))];
    for (const name of names) {
      const rec = RECIPES[name];
      if (!rec) continue;
      for (let v = 0; v < (rec.variants || 1); v++) addJob(sfxKey(name, v), () => rec.make(v));
    }
  }

  // ------------------------------------------------------------ recorded effects
  const bank = createSampleBank();

  /** A recording is ready: its synthesized stand-ins are no longer needed. */
  function retireSynth(name) {
    for (let v = 0; v < (RECIPES[name]?.variants || 1); v++) {
      const key = sfxKey(name, v);
      jobs.delete(key);
      raw.delete(key);
      buffers.delete(key);
    }
    if (name === ambientWanted) setAmbience(name);
  }

  const loadSamples = () => bank.load(ctx, retireSynth);

  // ------------------------------------------------------------ music data
  const compiled = new Map();
  function getSong(name) {
    let c = compiled.get(name);
    if (!c) {
      c = compileSong(SONGS[name]);
      compiled.set(name, c);
    }
    return c;
  }

  const songEvents = (name) => {
    const c = getSong(name);
    return c.intro.events.concat(c.loop.events);
  };

  const instrumentFor = (e) => () => renderInstrument({ inst: e.inst, notes: e.notes, dur: e.seconds, mode: e.mode, bend: e.bend, take: e.take });

  function queueSong(name, urgent) {
    const seen = new Set();
    const list = [];
    for (const e of songEvents(name)) {
      if (seen.has(e.key)) continue;
      seen.add(e.key);
      list.push(e);
    }
    if (urgent) list.reverse(); // unshift in reverse keeps playing order
    for (const e of list) addJob(e.key, instrumentFor(e), urgent);
    startPump();
  }

  const songReady = (name) => songEvents(name).every((e) => raw.has(e.key));

  function prepareSongNow(name) {
    for (const e of songEvents(name)) {
      makeSample(e.key, instrumentFor(e));
      jobs.delete(e.key);
    }
  }

  // ------------------------------------------------------------ graph
  function build() {
    const gain = (v = 1, to = null) => {
      const n = ctx.createGain();
      n.gain.value = v;
      if (to) n.connect(to);
      return n;
    };
    const clip = ctx.createWaveShaper();
    clip.curve = softClipCurve();
    clip.connect(ctx.destination);
    const trim = gain(0.78, clip);
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -7;
    limiter.knee.value = 5;
    limiter.ratio.value = 14;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.16;
    limiter.connect(trim);
    // Nothing below ~32 Hz is audible on home speakers; cutting it leaves headroom for what is.
    const rumbleCut = ctx.createBiquadFilter();
    rumbleCut.type = 'highpass';
    rumbleCut.frequency.value = 32;
    rumbleCut.Q.value = 0.7;
    rumbleCut.connect(limiter);
    const master = gain(1, rumbleCut);

    const musicPause = gain(1, master);
    const musicLP = ctx.createBiquadFilter();
    musicLP.type = 'lowpass';
    musicLP.frequency.value = 20000;
    musicLP.Q.value = 0.5;
    musicLP.connect(musicPause);
    const duck = gain(1, musicLP);
    const music = gain(curveGain(volumes.music) * MUSIC_LEVEL, duck);
    const sfx = gain(curveGain(volumes.sfx) * SFX_LEVEL, master);
    const ui = gain(curveGain(volumes.sfx) * SFX_LEVEL, master);
    const loops = gain(1, sfx);
    const air = gain(1, sfx); // city ambience

    // Impulse response for the music room: decaying noise, a little darker on the way out.
    const len = Math.floor(ctx.sampleRate * 1.7);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const r = rng(900 + c);
      const d = ir.getChannelData(c);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / ctx.sampleRate;
        lp += (r.bi() - lp) * (0.75 * Math.exp(-t * 1.6) + 0.12);
        d[i] = lp * Math.exp(-t * 3.6) * Math.min(1, t / 0.008);
      }
    }
    g = { master, limiter, trim, clip, music, duck, musicLP, musicPause, sfx, ui, loops, air, ir };
  }

  function ensureContext() {
    if (ctx || dead) return !!ctx;
    try {
      if (injected) ctx = injected;
      else {
        const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
        if (!AC) return false;
        ctx = new AC({ latencyHint: 'interactive' });
      }
      build();
    } catch (err) {
      console.warn('[audio] unavailable', err);
      ctx = null;
      g = null;
      dead = true;
    }
    return !!ctx;
  }

  const usable = () => ctx && g && ctx.state !== 'closed';
  const live = () => usable() && (offline || ctx.state === 'running');

  // ------------------------------------------------------------ sound effects
  let voices = [];
  const lastPlay = new Map();
  const lastVariant = new Map();
  let duckUntil = 0;
  let duckLevel = 1;

  function duckMusic(level, hold, at) {
    if (!usable()) return;
    const t = at ?? ctx.currentTime;
    if (t < duckUntil) level = Math.min(level, duckLevel);
    duckLevel = level;
    duckUntil = Math.max(t + hold, t < duckUntil ? duckUntil : 0);
    const p = g.duck.gain;
    p.cancelScheduledValues(t);
    p.setTargetAtTime(level, t, 0.04);
    p.setTargetAtTime(1, duckUntil, 0.35);
  }

  function release(v, at, time = 0.035) {
    try {
      v.gain.gain.cancelScheduledValues(at);
      v.gain.gain.setValueAtTime(v.level, at);
      v.gain.gain.linearRampToValueAtTime(0, at + time);
      v.src.stop(at + time + 0.005);
    } catch { /* already stopped */ }
    v.end = at;
  }

  function play(name, { volume = 1, pitch = 1, pan = 0, delay = 0 } = {}) {
    const rec = RECIPES[name];
    if (!rec || !usable()) return;
    // A suspended context would save sounds up and fire them all at once later.
    if (!offline && ctx.state !== 'running' && !rec.ui) return;
    if (paused && !rec.ui) return;
    const t = ctx.currentTime + Math.max(0, delay);
    const last = lastPlay.get(name);
    if (last !== undefined && Math.abs(t - last) < rec.gap) return;
    const vol = clamp(volume, 0, 1.6);
    if (vol <= 0.005) return;
    lastPlay.set(name, t);

    const real = bank.pick(name);
    let buffer = real && real.buffer;
    const from = real ? real.start : 0;
    if (!buffer) {
      const n = rec.variants || 1;
      let variant = n > 1 ? Math.floor(Math.random() * n) : 0;
      if (n > 1 && variant === lastVariant.get(name)) variant = (variant + 1) % n;
      lastVariant.set(name, variant);
      buffer = bufferFor(sfxKey(name, variant), () => rec.make(variant));
    }
    if (!buffer) return;

    // Forget only what has really finished; a sound booked for later must not hide one still playing.
    voices = voices.filter((v) => v.end > ctx.currentTime);
    const same = voices.filter((v) => v.name === name && v.start <= t && v.end > t);
    if (same.length >= rec.max) release(same[0], t);
    const busy = voices.filter((v) => v.end > t);
    if (busy.length >= MAX_VOICES) {
      let victim = null;
      for (const v of busy) if (!victim || v.pri < victim.pri || (v.pri === victim.pri && v.start < victim.start)) victim = v;
      if (victim.pri > rec.pri) return;
      release(victim, t);
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const rate = clamp(pitch, 0.25, 4) * (1 + (Math.random() - 0.5) * (rec.jitter || 0));
    src.playbackRate.value = rate;
    const gain = ctx.createGain();
    const p = clamp(pan, -1, 1);
    const level = p && real ? vol * real.pannedGain : vol;
    gain.gain.value = level;
    src.connect(gain);
    let tail = gain;
    if (p && ctx.createStereoPanner) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = p;
      gain.connect(panner);
      tail = panner;
    }
    tail.connect(rec.ui ? g.ui : g.sfx);
    src.start(t, from);
    const voice = { name, pri: rec.pri, src, gain, level, start: t, end: t + (buffer.duration - from) / rate };
    voices.push(voice);
    src.onended = () => {
      src.disconnect();
      gain.disconnect();
      if (tail !== gain) tail.disconnect();
    };
    if (rec.duck) duckMusic(rec.duck, Math.min(2.2, buffer.duration * 0.6), t);
  }

  // ------------------------------------------------------------ looping effects
  const activeLoops = new Set();

  function startLoop(name, { volume = 1, pitch = 1, pan = 0 } = {}) {
    const rec = RECIPES[name];
    if (!rec || !live()) return silentHandle();
    let count = 0;
    for (const l of activeLoops) if (l.name === name) count++;
    if (count >= rec.max) return silentHandle();
    const real = bank.pick(name);
    const buffer = real ? real.buffer : bufferFor(sfxKey(name, 0), () => rec.make(0));
    if (!buffer) return silentHandle();
    const [from, to] = real?.loop || [0, buffer.duration];
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.loopStart = from;
    src.loopEnd = to;
    const detune = 1 + (count ? (Math.random() - 0.5) * 0.08 : 0);
    src.playbackRate.value = clamp(pitch, 0.25, 4) * detune;
    const gain = ctx.createGain();
    const boost = real ? real.pannedGain : 1;
    const level = clamp(volume, 0, 1.6) * (count ? 0.75 : 1) * boost;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(level, t + 0.07);
    const panner = ctx.createStereoPanner();
    panner.pan.value = clamp(pan, -1, 1);
    src.connect(gain);
    gain.connect(panner);
    panner.connect(g.loops);
    src.start(t, from + (count ? Math.random() * (to - from) : 0));
    src.stop(t + (LOOP_LIFE[name] || 30));
    const loop = {
      name,
      stopped: false,
      stop() {
        if (loop.stopped) return;
        loop.stopped = true;
        activeLoops.delete(loop);
        try {
          const now = ctx.currentTime;
          gain.gain.cancelScheduledValues(now);
          gain.gain.setValueAtTime(gain.gain.value, now);
          gain.gain.linearRampToValueAtTime(0, now + 0.16);
          src.stop(now + 0.18);
        } catch { /* context gone */ }
      },
      set({ volume: v, pitch: r, pan: p } = {}) {
        if (loop.stopped) return;
        const now = ctx.currentTime;
        if (v !== undefined) gain.gain.setTargetAtTime(clamp(v, 0, 1.6) * boost, now, 0.05);
        if (r !== undefined) src.playbackRate.setTargetAtTime(clamp(r, 0.25, 4) * detune, now, 0.05);
        if (p !== undefined) panner.pan.setTargetAtTime(clamp(p, -1, 1), now, 0.05);
      },
    };
    src.onended = () => {
      loop.stopped = true;
      activeLoops.delete(loop);
      src.disconnect();
      gain.disconnect();
      panner.disconnect();
    };
    activeLoops.add(loop);
    return loop;
  }

  function stopAllLoops() {
    for (const loop of [...activeLoops]) loop.stop();
  }

  // ------------------------------------------------------------ city air
  let ambientWanted = null;
  let ambient = null;

  function setAmbience(name) {
    ambientWanted = name;
    if (ambient && ambient.name === name) return;
    if (!usable()) return;
    const t = ctx.currentTime;
    if (ambient) {
      ambient.gain.gain.cancelScheduledValues(t);
      ambient.gain.gain.setTargetAtTime(0, t, 0.3);
      ambient.src.stop(t + 1.5);
      ambient = null;
    }
    const real = name && bank.pick(name);
    if (!real) return; // still decoding: retireSynth() calls again when it is ready
    const src = ctx.createBufferSource();
    src.buffer = real.buffer;
    src.loop = true;
    [src.loopStart, src.loopEnd] = real.loop;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(AMBIENCE_LEVEL[name], t + 2);
    src.connect(gain);
    gain.connect(g.air);
    src.onended = () => { src.disconnect(); gain.disconnect(); };
    src.start(t, real.start);
    ambient = { name, src, gain };
  }

  // ------------------------------------------------------------ music playback
  let wanted = null;
  let current = null;
  let timer = null;

  function channel(track, id, inst) {
    let ch = track.channels.get(id);
    if (ch) return ch;
    const group = inst === 'drum' ? 'drums' : ['foghorn', 'wash', 'bling', 'gliss', 'riser'].includes(inst) ? 'fx' : inst;
    const mix = track.song.mix[group] || { gain: 0.3 };
    const input = ctx.createGain();
    input.gain.value = mix.gain;
    let out = input;
    const pan = inst === 'drum' ? DRUM_PAN[id.split('@')[1]] || 0 : mix.pan || 0;
    if (pan) {
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      input.connect(p);
      out = p;
      track.nodes.push(p);
    }
    out.connect(track.out);
    if (mix.send) {
      const send = ctx.createGain();
      send.gain.value = mix.send;
      out.connect(send);
      send.connect(track.verb);
      track.nodes.push(send);
    }
    if (mix.delay) {
      const d = ctx.createDelay(1);
      d.delayTime.value = mix.delay;
      const fb = ctx.createGain();
      fb.gain.value = 0.28;
      const wet = ctx.createGain();
      wet.gain.value = 0.3;
      out.connect(d);
      d.connect(fb);
      fb.connect(d);
      d.connect(wet);
      wet.connect(track.out);
      track.nodes.push(d, fb, wet);
    }
    track.nodes.push(input);
    ch = input;
    track.channels.set(id, ch);
    return ch;
  }

  function playEvent(track, e, t) {
    const buffer = bufferFor(e.key, instrumentFor(e));
    if (!buffer) return;
    const id = e.inst === 'drum' ? `drum@${e.mode}` : e.inst;
    const out = channel(track, id, e.inst);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const vel = e.vel * (e.inst === 'drum' ? 0.94 + Math.random() * 0.12 : 1);
    // A hair of pitch spread keeps repeated hits from sounding identical.
    if (e.inst === 'drum') src.playbackRate.value = 0.99 + Math.random() * 0.02;
    const gain = ctx.createGain();
    gain.gain.value = vel;
    src.connect(gain);
    gain.connect(out);
    src.start(t);
    // Plucked strings ring longer than the note: damp them when it ends.
    let rel = 0;
    if ((e.inst === 'gtr' || e.inst === 'riff') && e.mode === 'ring') rel = 0.06;
    else if (e.inst === 'twang') rel = e.dur <= 0.25 ? 0.07 : 0.22;
    if (rel && buffer.duration > e.seconds + rel) {
      gain.gain.setValueAtTime(vel, t + e.seconds);
      gain.gain.linearRampToValueAtTime(0, t + e.seconds + rel);
      src.stop(t + e.seconds + rel + 0.01);
    }
    track.sources.add(src);
    src.onended = () => {
      track.sources.delete(src);
      src.disconnect();
      gain.disconnect();
    };
  }

  function schedule(track, until) {
    const floor = ctx.currentTime - 0.06;
    for (let guard = 0; guard < 20000; guard++) {
      const part = track.intro ? track.song.intro : track.song.loop;
      if (track.index >= part.events.length) {
        const end = track.origin + part.length;
        if (end > until) return;
        track.origin = end;
        track.index = 0;
        track.intro = false;
        if (track.song.loop.length <= 0) return;
        continue;
      }
      const e = part.events[track.index];
      const t = track.origin + e.time;
      if (t > until) return;
      track.index++;
      if (t >= floor) playEvent(track, e, Math.max(t, ctx.currentTime)); // late notes are dropped, never bunched up
    }
  }

  function createTrack(name, start) {
    const song = getSong(name);
    const out = ctx.createGain();
    out.connect(g.music);
    const verb = ctx.createConvolver();
    verb.buffer = g.ir;
    const wet = ctx.createGain();
    wet.gain.value = 0.9;
    verb.connect(wet);
    wet.connect(out);
    return {
      name, song, out, verb, nodes: [wet, verb, out], channels: new Map(), sources: new Set(),
      intro: song.intro.events.length > 0, index: 0, origin: start,
    };
  }

  function retire(track, fadeTime) {
    const t = ctx.currentTime;
    track.out.gain.cancelScheduledValues(t);
    track.out.gain.setValueAtTime(track.out.gain.value, t);
    track.out.gain.linearRampToValueAtTime(0, t + fadeTime);
    for (const src of track.sources) {
      try { src.stop(t + fadeTime + 0.02); } catch { /* already stopped */ }
    }
    const drop = () => {
      for (const n of track.nodes) n.disconnect();
      track.channels.clear();
    };
    if (!offline) setTimeout(drop, (fadeTime + 0.25) * 1000);
  }

  function tick() {
    if (!current || !usable() || offline) return;
    if (ctx.state !== 'running') return;
    schedule(current, ctx.currentTime + LOOKAHEAD);
  }

  function begin(name) {
    const old = current;
    const t = ctx.currentTime;
    // The engine plays the 'win' jingle and asks for the victory theme together: let the jingle finish first.
    const jingle = lastPlay.get('win');
    const after = name === 'victory' && jingle !== undefined && t - jingle < 1.6;
    current = createTrack(name, after ? jingle + 1.7 : t + 0.06);
    const p = current.out.gain;
    p.setValueAtTime(0, t);
    p.linearRampToValueAtTime(1, t + (old ? 0.7 : 0.08));
    if (old) retire(old, 0.9);
    if (!offline && !timer) timer = setInterval(() => { try { tick(); } catch (err) { console.warn('[audio]', err); } }, 60);
    tick();
  }

  /** Start the requested track as soon as its samples exist. */
  function checkWanted() {
    if (!wanted || !usable() || (current && current.name === wanted)) return;
    if (songReady(wanted)) begin(wanted);
  }

  function setMusic(name) {
    if (name && !MUSIC.includes(name)) return;
    wanted = name || null;
    if (!wanted || QUIET_TRACKS.includes(wanted)) stopAllLoops();
    setAmbience(AMBIENCE[wanted] || null);
    if (!wanted) {
      if (current && usable()) retire(current, 0.8);
      current = null;
      return;
    }
    if (current && current.name === wanted) return;
    if (offline) {
      if (usable()) { prepareSongNow(wanted); begin(wanted); }
      return;
    }
    queueSong(wanted, true);
    checkWanted();
  }

  // ------------------------------------------------------------ announcer
  const announcer = createAnnouncer({
    context: () => (live() ? ctx : null),
    output: () => g.master,
    gain: () => curveGain(volumes.voice),
    duck: (seconds) => duckMusic(0.42, Math.min(2.4, seconds * 0.8)),
  });

  const reporter = createReporter({
    live: () => live() && !paused, volume: () => volumes.voice, busy: () => !!announcer.playing, duck: (seconds) => duckMusic(0.55, seconds),
  });

  function speak(text) {
    if (announcer.keys.includes(lineKey(text))) reporter.stop(); // the ring announcer always has the floor
    // While paused only the menus talk (a name, or the volume slider's test line).
    if (paused && !announcer.isName(text)) return;
    announcer.say(text);
  }

  // ------------------------------------------------------------ public api
  const safe = (fn, fallback) => (...args) => {
    try {
      return fn(...args);
    } catch (err) {
      console.warn('[audio]', err);
      return fallback ? fallback() : undefined;
    }
  };

  function applyVolumes() {
    if (!usable()) return;
    const t = ctx.currentTime;
    g.music.gain.setTargetAtTime(curveGain(volumes.music) * MUSIC_LEVEL, t, 0.03);
    g.sfx.gain.setTargetAtTime(curveGain(volumes.sfx) * SFX_LEVEL, t, 0.03);
    g.ui.gain.setTargetAtTime(curveGain(volumes.sfx) * SFX_LEVEL, t, 0.03);
    announcer.volume();
  }

  function unlock() {
    if (!ensureContext()) return;
    if (!offline) reporter.prime();
    if (!offline && ctx.state === 'suspended' && !(typeof document !== 'undefined' && document.hidden)) {
      const p = ctx.resume();
      if (p && p.then) p.then(() => { checkWanted(); tick(); announcer.prime(); }).catch(noop);
    } else announcer.prime();
    startPump();
    if (!offline) loadSamples();
    setAmbience(ambientWanted);
    checkWanted();
  }

  function pause(on) {
    on = !!on;
    if (on === paused) return;
    paused = on;
    if (on) { announcer.stop(); reporter.stop(); }
    if (!usable()) return;
    const t = ctx.currentTime;
    g.musicLP.frequency.setTargetAtTime(on ? 620 : 20000, t, 0.06);
    g.musicPause.gain.setTargetAtTime(on ? 0.6 : 1, t, 0.06);
    g.loops.gain.setTargetAtTime(on ? 0 : 1, t, 0.03);
    g.air.gain.setTargetAtTime(on ? 0 : 1, t, 0.03);
    if (on) {
      for (const v of voices) if (!RECIPES[v.name].ui) release(v, t, 0.08);
      voices = voices.filter((v) => v.end > t);
    }
  }

  // Browsers only start audio after a click, tap or key press; hide-tab silences everything.
  const gesture = () => { if (!ctx || ctx.state === 'suspended') safe(unlock)(); };
  const visibility = () => {
    if (!usable() || offline) return;
    if (document.hidden) { reporter.stop(); ctx.suspend().catch(noop); }
    else ctx.resume().then(tick).catch(noop);
  };
  const EVENTS = ['pointerdown', 'keydown', 'touchend'];
  if (!injected && typeof window !== 'undefined') {
    for (const name of EVENTS) window.addEventListener(name, gesture, { capture: true, passive: true });
    document.addEventListener('visibilitychange', visibility);
    // Start computing samples right away, during the loading screen.
    try {
      queueSfx();
      queueSong('title');
      queueSong('select');
      startPump();
    } catch (err) {
      console.warn('[audio]', err);
    }
  }
  if (!pumping) resolveReady();

  return {
    unlock: safe(unlock),
    /** True while the browser is still holding sound back until a click or key press. */
    waiting: () => !document.hidden && (!ctx || ctx.state === 'suspended'),
    sfx: safe((name, opts) => play(name, opts || {})),
    loop: safe((name, opts) => startLoop(name, opts || {}), silentHandle),
    music: safe(setMusic),
    announce: safe(speak),
    /** The chopper reporter reads a line; false if it can only be a caption. Null stops him. */
    report: safe((text) => reporter.say(text), () => false),
    reporting: () => reporter.talking,
    announcing: () => !!announcer.playing,
    setVolumes: safe((v = {}) => {
      for (const k of ['music', 'sfx', 'voice']) if (Number.isFinite(v[k])) volumes[k] = clamp(v[k], 0, 1);
      applyVolumes();
    }),
    pause: safe(pause),
    update: safe(tick),
    // Extras beyond the shared interface.
    /** Resolves once the effects and menu music are computed (the loading screen may await it). */
    ready,
    stopAllLoops: safe(stopAllLoops),
    dispose: safe(() => {
      dead = true;
      if (timer) clearInterval(timer);
      announcer.stop();
      reporter.stop();
      stopAllLoops();
      setAmbience(null);
      bank.stop();
      if (current && usable()) retire(current, 0.05);
      current = null;
      if (!injected && typeof window !== 'undefined') {
        for (const name of EVENTS) window.removeEventListener(name, gesture, { capture: true });
        document.removeEventListener('visibilitychange', visibility);
        if (ctx) ctx.close().catch(noop);
      }
    }),
    /** Test hooks only. */
    _debug: {
      stats,
      get context() { return ctx; },
      get graph() { return g; },
      get track() { return current && current.name; },
      announcer,
      /** Sounds audible right now. */
      get voices() { return ctx ? voices.filter((v) => v.start <= ctx.currentTime + 0.05 && v.end > ctx.currentTime).length : 0; },
      /** Sounds audible now or booked for later. */
      get booked() { return ctx ? voices.filter((v) => v.end > ctx.currentTime).length : 0; },
      get loops() { return activeLoops.size; },
      get pending() { return queue.length; },
      song: getSong,
      /** Recorded effects: decode and play counts. Offline tests call loadSamples() themselves. */
      samples: bank.stats,
      loadSamples,
      get ambience() { return ambient && ambient.name; },
      sample: (name, v = 0) => makeSample(sfxKey(name, v), () => RECIPES[name].make(v)),
      prepareSong: prepareSongNow,
      /** Offline rendering: put every note up to `seconds` on the timeline. */
      scheduleMusic(seconds) { if (current) schedule(current, seconds); },
      raw,
    },
  };
}
