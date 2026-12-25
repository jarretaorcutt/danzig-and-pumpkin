// Every sound effect in SFX, computed from scratch. Each recipe returns { ch: [left, right?], sr }.
// Most big effects also have real recordings (samples.js): the recipe here then only plays until those are
// decoded. Limits, pitch jitter and priorities in RECIPES apply to both.
// Loudness is set per sound with `peak` so the mix is balanced before it ever reaches the master bus.

import {
  SR, TAU, SVF, Osc, rng, curve, render, silence, mix, drive, normalize, fade, dcBlock, reverb,
  count, midiHz,
} from './dsp.js';
import { vocal, hiss, thump } from './voices.js';
import { powerChord, brassNote, drumHit } from './instruments.js';

// ---------------------------------------------------------------- building blocks

/** Filtered noise with an envelope. type: 'lp' | 'hp' | 'bp'; fc may be a number or [[t, Hz]]. */
function noise(dur, { type = 'lp', fc = 1000, q = 0.8, amp, seed = 1, sr = SR }) {
  const r = rng(seed);
  const gain = Array.isArray(amp) ? curve(amp) : amp;
  const sweep = Array.isArray(fc) ? curve(fc) : null;
  const f = new SVF(sweep ? sweep(0) : fc, q, sr);
  return render(dur, (t, i) => {
    if (sweep && (i & 31) === 0) f.set(sweep(t), q);
    return f[type](r.bi()) * gain(t);
  }, sr);
}

const exp = (rate, level = 1, attack = 0.001) => (t) => Math.min(1, t / attack) * Math.exp(-t * rate) * level;

/** Struck metal / glass / bell: a handful of decaying inharmonic partials. */
function partials(dur, list, { attack = 0.001, sr = SR } = {}) {
  const out = silence(dur, sr);
  for (const [freq, level, decay] of list) {
    const w = (TAU * freq) / sr;
    for (let i = 0; i < out.length; i++) {
      const t = i / sr;
      out[i] += Math.sin(w * i) * level * Math.exp(-t * decay) * Math.min(1, t / attack);
    }
  }
  return out;
}

/** Scatter of small rocks: many short band-passed noise hits. Writes into a stereo pair. */
function rubble(stereo, { from = 0, to = 1, hits = 30, lo = 200, hi = 3200, level = 0.5, seed = 5, sr = SR }) {
  const r = rng(seed);
  const [L, R] = stereo;
  for (let h = 0; h < hits; h++) {
    const at = from + Math.pow(r(), 1.5) * (to - from);
    const fc = lo * Math.pow(hi / lo, r());
    const rate = r.range(30, 90);
    const f = new SVF(fc, r.range(1.2, 3.5), sr);
    const amp = level * r.range(0.35, 1) * (1 - (0.6 * (at - from)) / (to - from + 0.001));
    const pan = r();
    const start = Math.round(at * sr);
    const len = Math.min(L.length - start, Math.round((4 / rate) * sr));
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const v = f.bp(r.bi()) * Math.exp(-t * rate) * Math.min(1, t / 0.001) * amp * 3;
      L[start + i] += v * (1 - pan * 0.7);
      R[start + i] += v * (0.3 + pan * 0.7);
    }
  }
}

/** Random upward chirps: water bubbles. */
function bubbles(buf, { from = 0, to = 1, n = 20, lo = 220, hi = 900, level = 0.3, seed = 9, sr = SR }) {
  const r = rng(seed);
  for (let b = 0; b < n; b++) {
    const at = r.range(from, to);
    const f = lo * Math.pow(hi / lo, r());
    const len = r.range(0.025, 0.08);
    const amp = level * r.range(0.4, 1);
    const start = Math.round(at * sr);
    let ph = 0;
    for (let i = 0; i < count(len, sr) && start + i < buf.length; i++) {
      const x = i / (len * sr);
      ph += (TAU * f * (1 + 1.1 * x)) / sr;
      buf[start + i] += Math.sin(ph) * Math.sin(Math.PI * x) * amp;
    }
  }
}

const done = (ch, peak, { sr = SR, out = 0.02 } = {}) => {
  for (const c of ch) dcBlock(c, sr);
  normalize(ch, peak);
  fade(ch, 0.0008, out, sr);
  return { ch, sr };
};

const stereoCopy = (buf) => [Float32Array.from(buf), Float32Array.from(buf)];

// ---------------------------------------------------------------- combat

function punch(v) {
  const r = rng(100 + v);
  const tune = [1, 0.9, 1.12][v % 3];
  const out = silence(0.32);
  mix(out, noise(0.03, { type: 'hp', fc: 2500, amp: exp(260), seed: 11 + v }), 0, 0.7);
  mix(out, noise(0.18, { type: 'bp', fc: 1500 * tune, q: 0.9, amp: exp(24), seed: 12 + v }), 0.002, 3.6);
  mix(out, noise(0.2, { type: 'bp', fc: 430 * tune, q: 1.1, amp: exp(19), seed: 13 + v }), 0, 2.8);
  mix(out, noise(0.08, { type: 'bp', fc: 3300 * tune, q: 1, amp: exp(75), seed: 14 + v }), 0, 1.6);
  mix(out, thump({ dur: 0.3, from: 230 * tune, to: 68, speed: 30, decay: 17 }), 0, 0.9);
  mix(out, partials(0.12, [[255 * tune, 0.5, 42], [r.range(380, 460), 0.35, 55]]), 0, 1);
  drive(out, 4.2);
  return done([out], 0.97);
}

function heavy(v) {
  const tune = [1, 0.88][v % 2];
  const out = silence(0.75);
  mix(out, noise(0.035, { type: 'hp', fc: 1800, amp: exp(150), seed: 21 + v }), 0, 1);
  mix(out, noise(0.3, { type: 'bp', fc: 1150 * tune, q: 0.8, amp: exp(19), seed: 22 + v }), 0.004, 3.6);
  mix(out, noise(0.4, { type: 'bp', fc: 380 * tune, q: 0.9, amp: exp(13), seed: 25 + v }), 0.008, 2.8);
  mix(out, noise(0.45, { type: 'lp', fc: [[0, 3400], [0.25, 420]], q: 0.9, amp: exp(10), seed: 23 + v }), 0, 1.8);
  mix(out, noise(0.1, { type: 'bp', fc: 2900 * tune, q: 1.2, amp: exp(55), seed: 26 + v }), 0.012, 1.8);
  mix(out, thump({ dur: 0.7, from: 190 * tune, to: 50, speed: 15, decay: 7.5 }), 0, 1.05);
  mix(out, noise(0.7, { type: 'lp', fc: 190, amp: exp(6, 1, 0.02), seed: 24 + v }), 0.02, 0.9);
  drive(out, 3.4);
  const [L, R] = reverb(out, { room: 0.66, wet: 0.16, tail: 0.3 });
  return done([L, R], 0.97, { out: 0.12 });
}

function whoosh(v) {
  const dur = 0.32;
  const out = noise(dur, {
    type: 'bp', q: 2.2, seed: 31 + v,
    fc: [[0, 260], [0.15 + v * 0.02, 1900 - v * 350], [dur, 420]],
    amp: [[0, 0], [0.13, 1], [dur, 0]],
  });
  mix(out, noise(dur, { type: 'lp', fc: [[0, 200], [0.16, 700], [dur, 150]], amp: [[0, 0], [0.14, 0.7], [dur, 0]], seed: 32 + v }));
  return done([out], 0.42);
}

function block(v) {
  const tune = [1, 1.13][v % 2];
  const out = silence(0.34);
  mix(out, partials(0.34, [[410 * tune, 0.8, 22], [655 * tune, 0.55, 28], [1130 * tune, 0.4, 36], [1795 * tune, 0.3, 48], [2930 * tune, 0.18, 70]]), 0, 1);
  mix(out, noise(0.03, { type: 'hp', fc: 3000, amp: exp(230), seed: 41 + v }), 0, 0.8);
  mix(out, thump({ dur: 0.2, from: 170, to: 70, speed: 30, decay: 24 }), 0, 1);
  drive(out, 1.8);
  return done([out], 0.72);
}

function grab() {
  const out = silence(0.34);
  mix(out, noise(0.2, { type: 'lp', fc: 950, amp: exp(19, 1, 0.006), seed: 51 }), 0, 1.6);
  mix(out, thump({ dur: 0.25, from: 120, to: 55, speed: 20, decay: 16 }), 0, 0.9);
  const o = new Osc();
  const am = new Osc();
  const lp = new SVF(1300, 2);
  const env = curve([[0, 0], [0.04, 1], [0.2, 0.5], [0.3, 0]]);
  mix(out, render(0.3, (t) => lp.lp(o.saw(85 + 240 * t)) * (0.55 + 0.45 * am.square(46)) * env(t)), 0.03, 0.55);
  return done([out], 0.62);
}

function throwSfx() {
  const dur = 0.6;
  const out = noise(dur, { type: 'bp', q: 1.6, seed: 61, fc: [[0, 180], [0.22, 1150], [dur, 260]], amp: [[0, 0], [0.2, 1], [dur, 0]] });
  mix(out, noise(dur, { type: 'lp', fc: [[0, 150], [0.2, 620], [dur, 100]], amp: [[0, 0], [0.18, 1.2], [dur, 0]], seed: 62 }));
  const o = new Osc();
  const env = curve([[0, 0], [0.05, 0.5], [0.3, 0]]);
  mix(out, render(0.3, (t) => o.tri(70 + 380 * t) * env(t)), 0, 0.6);
  return done([out], 0.66);
}

function jump() {
  const o = new Osc();
  const env = curve([[0, 0], [0.012, 1], [0.12, 0.45], [0.28, 0]]);
  const out = render(0.32, (t) => o.tri(95 + 330 * Math.min(1, t / 0.17)) * env(t));
  mix(out, noise(0.32, { type: 'bp', fc: [[0, 350], [0.2, 1500], [0.32, 800]], q: 1.4, amp: [[0, 0], [0.08, 0.9], [0.32, 0]], seed: 71 }));
  mix(out, thump({ dur: 0.18, from: 110, to: 50, speed: 30, decay: 22 }), 0, 0.8);
  return done([out], 0.52);
}

function land() {
  const out = silence(0.55);
  mix(out, thump({ dur: 0.5, from: 150, to: 44, speed: 18, decay: 10 }), 0, 1.1);
  mix(out, noise(0.45, { type: 'lp', fc: [[0, 2600], [0.2, 480]], amp: exp(10, 1, 0.003), seed: 81 }), 0, 2.2);
  mix(out, noise(0.25, { type: 'bp', fc: 330, q: 1, amp: exp(18), seed: 83 }), 0, 2.2);
  const st = stereoCopy(out);
  rubble(st, { from: 0.02, to: 0.32, hits: 20, lo: 500, hi: 2800, level: 0.32, seed: 82 });
  for (const c of st) drive(c, 1.7);
  return done(st, 0.8, { out: 0.08 });
}

function step(v) {
  const out = silence(0.3);
  const tune = [1, 0.9, 1.08][v % 3];
  mix(out, thump({ dur: 0.28, from: 130 * tune, to: 45, speed: 22, decay: 18 }), 0, 1.0);
  mix(out, noise(0.18, { type: 'lp', fc: 950 * tune, amp: exp(27, 1, 0.004), seed: 91 + v }), 0, 1.8);
  mix(out, noise(0.12, { type: 'bp', fc: 2100 * tune, q: 1, amp: exp(40, 1, 0.006), seed: 94 + v }), 0.015, 0.7);
  drive(out, 1.6);
  return done([out], 0.5);
}

// ---------------------------------------------------------------- roars

/** Danzig: a spit, an enormous warbling yowl (mrr-ee-AAOOW) and a long hiss. */
function roarDanzig() {
  const dur = 2.75;
  const dry = silence(dur);
  mix(dry, hiss({ dur: 0.1, amp: [[0, 0], [0.008, 1], [0.1, 0]], f1: 3600, f2: 6400, seed: 101 }), 0, 0.55);
  const yowl = {
    dur: 1.85,
    f0: [[0, 150], [0.1, 232], [0.3, 385], [0.48, 500], [0.78, 438], [1.05, 520], [1.35, 372], [1.62, 215], [1.85, 138]],
    formants: [
      [0, 300, 900, 2500], [0.12, 380, 1900, 2900], [0.3, 520, 2300, 3100], [0.55, 960, 1650, 3000],
      [1.05, 900, 1450, 2850], [1.35, 640, 1050, 2650], [1.62, 420, 850, 2500], [1.85, 320, 700, 2400],
    ],
    amp: [[0, 0], [0.09, 0.55], [0.3, 0.9], [0.5, 1], [1.05, 1], [1.4, 0.8], [1.7, 0.35], [1.85, 0]],
    vib: { rate: 6.4, depth: [[0, 0], [0.4, 0.018], [0.9, 0.075], [1.5, 0.11], [1.85, 0.06]] },
    rasp: { rate: 47, depth: 0.42 },
    breath: 0.16,
    q: [6, 8, 9],
    gains: [1, 0.95, 0.55],
    scale: 0.92,
  };
  mix(dry, vocal({ ...yowl, seed: 102 }), 0.07, 1);
  // A second, slightly detuned throat makes it sound far bigger than one cat.
  mix(dry, vocal({ ...yowl, seed: 103, f0: yowl.f0.map(([t, f]) => [t, f * 0.503]), sub: 0.35, scale: 0.78, rasp: { rate: 31, depth: 0.6 }, breath: 0.1 }), 0.09, 0.75);
  mix(dry, vocal({ ...yowl, seed: 104, f0: yowl.f0.map(([t, f]) => [t, f * 1.012]), breath: 0.3, scale: 1.08 }), 0.085, 0.4);
  const sub = new Osc();
  const am = new Osc();
  const env = curve([[0, 0], [0.25, 1], [1.3, 0.85], [1.9, 0]]);
  mix(dry, render(1.9, (t) => sub.saw(72 + 14 * Math.sin(t * 3)) * (0.6 + 0.4 * am.sin(27)) * env(t)), 0.05, 0.12);
  drive(dry, 1.9);
  mix(dry, hiss({ dur: 0.98, amp: [[0, 0], [0.012, 1], [0.09, 0.55], [0.2, 0.95], [0.6, 0.72], [0.98, 0]], f1: 3900, f2: 6900, hp: 2000, flutter: 0.35, seed: 105 }), 1.7, 0.62);
  const [L, R] = reverb(dry, { room: 0.79, damp: 0.32, wet: 0.3, tail: 0.75, pre: 0.02 });
  return done([L, R], 0.94, { out: 0.25 });
}

/** One big round dog bark, "WOOF". Also used by the Mega Bark special. */
function bark(f, len, seed, scale = 0.88) {
  const out = silence(len + 0.08);
  const voice = vocal({
    dur: len,
    f0: [[0, f * 0.8], [0.035, f * 1.12], [len * 0.55, f * 0.92], [len, f * 0.55]],
    formants: [[0, 330, 700, 2200], [0.04, 700, 1150, 2500], [len * 0.55, 760, 1180, 2500], [len * 0.82, 520, 880, 2350], [len, 340, 720, 2200]],
    amp: [[0, 0], [0.008, 1], [len * 0.35, 0.95], [len * 0.7, 0.55], [len, 0]],
    rasp: { rate: 62, depth: 0.38 },
    sub: 0.34,
    breath: [[0, 0.9], [0.03, 0.16], [len * 0.7, 0.2], [len, 0.55]],
    q: [4.5, 5.5, 7],
    gains: [1.3, 1.25, 0.6],
    body: 0.28,
    jitter: 0.03,
    scale,
    seed,
  });
  normalize([voice], 1);
  drive(voice, 2.2);
  mix(out, voice, 0, 1);
  mix(out, noise(0.05, { type: 'bp', fc: 1300, q: 0.7, amp: exp(60, 1, 0.002), seed: seed + 1 }), 0, 1.3);
  mix(out, thump({ dur: len, from: f * 0.95, to: f * 0.45, speed: 14, decay: 12, attack: 0.008 }), 0, 0.68);
  return out;
}

/** Pumpkin: two huge puppy woofs and a happy little follow-up "arf". */
function roarPumpkin() {
  const dry = silence(1.45);
  mix(dry, bark(164, 0.27, 111), 0, 1);
  mix(dry, bark(182, 0.25, 113), 0.4, 1.02);
  mix(dry, bark(292, 0.14, 115, 1.05), 0.82, 0.62);
  mix(dry, vocal({
    dur: 0.2,
    f0: [[0, 330], [0.08, 520], [0.2, 640]],
    formants: [[0, 500, 1300, 2700], [0.2, 420, 1900, 3000]],
    amp: [[0, 0], [0.03, 0.8], [0.16, 0.6], [0.2, 0]],
    breath: 0.2,
    seed: 117,
  }), 1.02, 0.2);
  drive(dry, 2.3);
  const [L, R] = reverb(dry, { room: 0.74, damp: 0.4, wet: 0.24, tail: 0.6, pre: 0.025 });
  return done([L, R], 0.96, { out: 0.2 });
}

/** Kitty: a rising kung fu "wah-TAAAH" with a spit on the end. */
function roarKitty() {
  const dry = silence(1.5);
  const cry = (dur, f, seed) => vocal({
    dur,
    f0: [[0, f * 0.7], [dur * 0.3, f * 1.35], [dur * 0.6, f * 1.6], [dur, f * 0.85]],
    formants: [[0, 420, 950, 2700], [dur * 0.35, 980, 1700, 3100], [dur * 0.75, 900, 1550, 3000], [dur, 480, 1000, 2600]],
    amp: [[0, 0], [0.02, 0.9], [dur * 0.5, 1], [dur * 0.85, 0.6], [dur, 0]],
    vib: { rate: 8, depth: [[0, 0], [dur * 0.5, 0.03], [dur, 0.09]] },
    rasp: { rate: 52, depth: 0.35 }, breath: 0.18, q: [6, 8, 9], gains: [1, 0.95, 0.5], scale: 1.02, seed,
  });
  mix(dry, cry(0.2, 330, 201), 0, 0.8);
  mix(dry, cry(0.62, 400, 203), 0.24, 1);
  mix(dry, cry(0.62, 202, 205), 0.25, 0.5);
  mix(dry, hiss({ dur: 0.34, amp: [[0, 0], [0.01, 1], [0.34, 0]], f1: 3900, f2: 6900, seed: 207 }), 0.88, 0.5);
  drive(dry, 1.9);
  const [L, R] = reverb(dry, { room: 0.72, damp: 0.35, wet: 0.24, tail: 0.5, pre: 0.02 });
  return done([L, R], 0.92, { out: 0.2 });
}

/** Atreyu: three snappy little barks and a tiny "aroo". */
function roarAtreyu() {
  const dry = silence(1.35);
  mix(dry, bark(330, 0.13, 211, 1.12), 0, 1);
  mix(dry, bark(360, 0.12, 213, 1.12), 0.2, 1);
  mix(dry, bark(390, 0.12, 215, 1.15), 0.38, 0.95);
  mix(dry, vocal({
    dur: 0.62, f0: [[0, 300], [0.18, 470], [0.45, 560], [0.62, 420]],
    formants: [[0, 700, 1250, 2700], [0.2, 520, 950, 2600], [0.62, 360, 760, 2500]],
    amp: [[0, 0], [0.04, 0.9], [0.45, 0.8], [0.62, 0]], vib: { rate: 7, depth: [[0, 0], [0.62, 0.05]] }, breath: 0.2, scale: 1.1, seed: 217,
  }), 0.62, 0.5);
  drive(dry, 2.1);
  const [L, R] = reverb(dry, { room: 0.66, damp: 0.4, wet: 0.2, tail: 0.45, pre: 0.02 });
  return done([L, R], 0.92, { out: 0.2 });
}

/** Shiloh: one friendly woof, then a delighted grumbly "a-woo-woo". */
function roarShiloh() {
  const dry = silence(1.75);
  mix(dry, bark(205, 0.24, 221), 0, 0.95);
  const woo = (at, f, len, seed) => mix(dry, vocal({
    dur: len, f0: [[0, f * 0.85], [len * 0.4, f * 1.15], [len, f * 0.8]],
    formants: [[0, 620, 1050, 2500], [len * 0.35, 430, 800, 2400], [len, 330, 700, 2300]],
    amp: [[0, 0], [0.05, 0.9], [len * 0.7, 0.7], [len, 0]], vib: { rate: 5.5, depth: [[0, 0.01], [len, 0.05]] }, rasp: { rate: 26, depth: 0.25 }, breath: 0.2, sub: 0.2, scale: 0.92, seed,
  }), at, 0.8);
  woo(0.42, 240, 0.34, 223);
  woo(0.78, 290, 0.3, 225);
  woo(1.1, 265, 0.5, 227);
  drive(dry, 1.8);
  const [L, R] = reverb(dry, { room: 0.74, damp: 0.42, wet: 0.24, tail: 0.6, pre: 0.025 });
  return done([L, R], 0.92, { out: 0.2 });
}

/** Kyla: three bouncing Lab barks, each one higher than the last. */
function roarKyla() {
  const dry = silence(1.2);
  mix(dry, bark(190, 0.22, 231), 0, 1);
  mix(dry, bark(228, 0.2, 233, 0.95), 0.3, 1);
  mix(dry, bark(268, 0.2, 235, 1.0), 0.58, 1);
  drive(dry, 2.2);
  const [L, R] = reverb(dry, { room: 0.74, damp: 0.4, wet: 0.22, tail: 0.55, pre: 0.025 });
  return done([L, R], 0.94, { out: 0.2 });
}

/** A cartoon spring. */
function boing() {
  const o = new Osc(), w = new Osc();
  const env = curve([[0, 0], [0.008, 1], [0.12, 0.6], [0.5, 0]]);
  const out = render(0.52, (t) => o.tri((150 + 330 * Math.min(1, t / 0.24)) * (1 + 0.2 * Math.exp(-t * 5) * w.sin(24))) * env(t));
  mix(out, thump({ dur: 0.14, from: 150, to: 70, speed: 30, decay: 24 }), 0, 0.6);
  return done([out], 0.55);
}

/** A very polite smooch. */
function kiss() {
  const out = silence(0.24);
  const o = new Osc();
  const env = curve([[0, 0], [0.05, 0.5], [0.1, 0.9], [0.115, 0], [0.24, 0]]);
  mix(out, render(0.24, (t) => o.sin(700 + 1500 * (t / 0.11) ** 2) * env(t)), 0, 0.6);
  mix(out, noise(0.1, { type: 'bp', fc: [[0, 1400], [0.1, 3400]], q: 3, amp: [[0, 0], [0.08, 1], [0.1, 0]], seed: 241 }), 0.01, 1);
  mix(out, noise(0.05, { type: 'bp', fc: 1900, q: 1.2, amp: exp(70, 1, 0.001), seed: 242 }), 0.115, 1.6);
  return done([out], 0.5);
}

/** Squeaky toy: in and out. */
function squeak() {
  const o = new Osc(), v = new Osc();
  const env = curve([[0, 0], [0.012, 1], [0.1, 0.8], [0.13, 0], [0.17, 0], [0.18, 0.8], [0.26, 0.5], [0.3, 0]]);
  const f = curve([[0, 1250], [0.05, 2050], [0.13, 1750], [0.17, 1500], [0.22, 1850], [0.3, 1150]]);
  const out = render(0.32, (t) => o.tri(f(t) * (1 + 0.03 * v.sin(48))) * env(t));
  return done([out], 0.34);
}

/** Tahoe Tessie: a long gurgling lake-monster bellow with a whale-like song on top. */
function roarTessie() {
  const dry = silence(2.5);
  const shape = {
    dur: 2.15,
    f0: [[0, 58], [0.35, 104], [0.9, 122], [1.4, 96], [2.15, 52]],
    formants: [[0, 260, 600, 2100], [0.45, 520, 950, 2300], [1.1, 600, 1050, 2400], [1.6, 420, 800, 2200], [2.15, 250, 560, 2000]],
    amp: [[0, 0], [0.22, 0.8], [0.6, 1], [1.45, 0.9], [2.15, 0]],
    rasp: { rate: 17, depth: 0.72 },
    breath: 0.22,
    vib: { rate: 4.2, depth: [[0, 0.01], [1, 0.035], [2.15, 0.06]] },
    body: 0.55,
    q: [6, 8, 8],
  };
  mix(dry, vocal({ ...shape, seed: 121, sub: 0.3 }), 0.02, 1);
  const song = new Osc();
  const vibr = new Osc();
  const env = curve([[0, 0], [0.4, 0.3], [0.9, 1], [1.5, 0.45], [1.9, 0]]);
  const glide = curve([[0, 410], [0.7, 700], [1.2, 630], [1.9, 370]]);
  mix(dry, render(1.9, (t) => song.sin(glide(t) * (1 + 0.02 * vibr.sin(5.5))) * env(t)), 0.2, 0.2);
  bubbles(dry, { from: 0.05, to: 2.1, n: 70, lo: 180, hi: 760, level: 0.16, seed: 122 });
  mix(dry, noise(0.6, { type: 'bp', fc: [[0, 2600], [0.5, 700]], q: 0.8, amp: [[0, 0], [0.03, 1], [0.6, 0]], seed: 123 }), 1.75, 0.55);
  drive(dry, 2);
  const [L, R] = reverb(dry, { room: 0.82, damp: 0.45, wet: 0.34, tail: 0.8, pre: 0.035 });
  return done([L, R], 0.94, { out: 0.25 });
}

/** One woody claw snap. */
function clack(seed, tune = 1) {
  const out = noise(0.09, { type: 'bp', fc: 1650 * tune, q: 6, amp: exp(75), seed });
  mix(out, noise(0.012, { type: 'hp', fc: 4000, amp: exp(300), seed: seed + 1 }), 0, 0.6);
  mix(out, partials(0.09, [[780 * tune, 0.5, 60], [2350 * tune, 0.3, 90], [190 * tune, 0.55, 50]]), 0, 1);
  return out;
}

/** Clawdius: rattling claw snaps, a nasal imperial screech and a froth of bubbles. */
function roarClawdius() {
  const dry = silence(1.85);
  [[0, 1], [0.085, 1.12], [0.16, 0.94], [0.225, 1.2], [0.285, 1.05]].forEach(([t, k], i) => mix(dry, clack(131 + i, k), t, 0.85 + i * 0.05));
  const car = new Osc();
  const ring = new Osc();
  const ring2 = new Osc();
  const f = curve([[0, 380], [0.11, 820], [0.22, 560], [0.34, 910], [0.45, 600], [0.62, 980], [0.95, 340]]);
  const env = curve([[0, 0], [0.04, 1], [0.6, 0.85], [0.95, 0]]);
  const f1 = new SVF(1250, 3);
  const f2 = new SVF(2750, 4);
  const screech = render(0.95, (t) => {
    const pitch = f(t) * (1 + 0.06 * Math.sin(TAU * 19 * t) + 0.03 * Math.sin(TAU * 71 * t));
    const s = car.square(pitch, 0.22) * (0.45 + 0.55 * Math.abs(ring.sin(47))) + ring2.saw(pitch * 1.507) * 0.4;
    return (f1.bp(s) * 1.4 + f2.bp(s)) * env(t);
  });
  mix(dry, screech, 0.36, 0.95);
  mix(dry, vocal({
    dur: 0.95, f0: [[0, 118], [0.2, 176], [0.95, 96]],
    formants: [[0, 400, 1500, 2500], [0.3, 620, 1700, 2900], [0.95, 380, 1100, 2300]],
    amp: [[0, 0], [0.08, 1], [0.7, 0.7], [0.95, 0]], sub: 0.5, rasp: { rate: 34, depth: 0.7 }, seed: 137,
  }), 0.36, 0.5);
  bubbles(dry, { from: 0.1, to: 1.6, n: 130, lo: 700, hi: 2600, level: 0.075, seed: 138 });
  mix(dry, clack(139, 0.82), 1.34, 1.2);
  mix(dry, clack(141, 0.74), 1.47, 1.3);
  drive(dry, 2.1);
  const [L, R] = reverb(dry, { room: 0.68, wet: 0.2, tail: 0.45 });
  return done([L, R], 0.9, { out: 0.15 });
}

/** Mount Rose Yeti: chest beats, a huge ape bellow, then an icy breath. */
function roarYeti() {
  const dry = silence(2.75);
  [0, 0.13, 0.25, 0.36].forEach((t, i) => {
    mix(dry, thump({ dur: 0.3, from: 135 - i * 8, to: 52, speed: 24, decay: 16 }), t, 0.8);
    mix(dry, noise(0.08, { type: 'bp', fc: 520, q: 1, amp: exp(50), seed: 151 + i }), t, 0.8);
  });
  const shape = {
    dur: 1.6,
    f0: [[0, 92], [0.18, 176], [0.6, 160], [1.05, 188], [1.6, 74]],
    formants: [[0, 330, 700, 2200], [0.22, 820, 1220, 2600], [0.9, 760, 1150, 2550], [1.3, 560, 900, 2400], [1.6, 340, 700, 2200]],
    amp: [[0, 0], [0.12, 1], [1.15, 0.95], [1.6, 0]],
    rasp: { rate: 36, depth: 0.66 },
    sub: 0.45,
    breath: 0.3,
    jitter: 0.035,
    body: 0.35,
    q: [5, 7, 8],
    scale: 0.9,
  };
  mix(dry, vocal({ ...shape, seed: 155 }), 0.48, 1);
  mix(dry, vocal({ ...shape, seed: 156, f0: shape.f0.map(([t, f]) => [t, f * 0.748]), scale: 0.8 }), 0.5, 0.6);
  drive(dry, 2.6);
  mix(dry, hiss({ dur: 0.9, amp: [[0, 0], [0.25, 0.8], [0.9, 0]], f1: 2300, f2: 3600, hp: 1400, flutter: 0.4, seed: 157 }), 1.8, 0.28);
  const wind = new Osc();
  const wv = new Osc();
  const env = curve([[0, 0], [0.3, 1], [0.9, 0]]);
  mix(dry, render(0.9, (t) => wind.sin(1750 - 600 * t + 40 * wv.sin(9)) * env(t)), 1.8, 0.04);
  const [L, R] = reverb(dry, { room: 0.82, damp: 0.3, wet: 0.3, tail: 0.75, pre: 0.03 });
  return done([L, R], 0.95, { out: 0.25 });
}

/** Suck-O-Tron: servo chirps, turbine spin-up and a crushed mechanical horn. */
function roarSucktron() {
  const dry = silence(2.1);
  [[0, 900], [0.09, 1400], [0.17, 700]].forEach(([t, f]) => {
    const o = new Osc();
    mix(dry, render(0.06, (x) => o.square(f * (1 + x * 3)) * Math.sin((Math.PI * x) / 0.06)), t, 0.35);
  });
  const t1 = new Osc();
  const t2 = new Osc();
  const spin = curve([[0, 70], [0.5, 760], [1.4, 820], [1.9, 120]]);
  const spinEnv = curve([[0, 0], [0.45, 0.6], [1.4, 0.45], [1.9, 0]]);
  const spinLP = new SVF(3200, 1.2);
  mix(dry, render(1.9, (t) => spinLP.lp(t1.saw(spin(t)) + t2.saw(spin(t) * 1.51) * 0.6) * spinEnv(t)), 0.05, 0.4);
  const a = new Osc();
  const b = new Osc(0.3);
  const c = new Osc(0.6);
  const sh = new Osc();
  const env = curve([[0, 0], [0.03, 1], [0.85, 0.9], [1.15, 0]]);
  const lp = new SVF(400, 3.2);
  let held = 0;
  let hold = 0;
  const horn = render(1.15, (t, i) => {
    if ((i & 31) === 0) lp.set(350 + 2300 * Math.min(1, t * 5) * (0.55 + 0.45 * Math.cos(t * 9)), 3.2);
    const s = a.square(98) + b.saw(103.8) + c.square(49, 0.35) * 1.2;
    let v = lp.lp(s);
    // Sample-and-hold "bitcrush" gives it a cheap robot throat.
    if (--hold <= 0) { held = Math.round(v * 9) / 9; hold = 5 + Math.round(4 * (0.5 + 0.5 * sh.sin(7))); }
    v = v * 0.65 + held * 0.55;
    const gate = t > 0.55 && t < 0.78 ? (Math.floor(t * 34) % 2 ? 0.15 : 1) : 1;
    return v * env(t) * gate;
  });
  mix(dry, horn, 0.42, 0.9);
  mix(dry, noise(1.6, { type: 'bp', fc: [[0, 300], [0.5, 1500], [1.6, 500]], q: 1.3, amp: [[0, 0], [0.45, 1], [1.2, 0.8], [1.6, 0]], seed: 161 }), 0.25, 0.6);
  drive(dry, 2.4);
  const [L, R] = reverb(dry, { room: 0.7, damp: 0.2, wet: 0.22, tail: 0.55 });
  return done([L, R], 0.9, { out: 0.2 });
}

// ---------------------------------------------------------------- specials

function beamStart() {
  const dur = 0.75;
  const out = silence(dur);
  const a = new Osc();
  const b = new Osc(0.4);
  const am = new Osc();
  const rise = curve([[0, 90], [0.33, 1300], [0.4, 240], [0.75, 190]]);
  const env = curve([[0, 0], [0.05, 0.3], [0.32, 0.9], [0.37, 0.25], [0.4, 1], [0.75, 0]]);
  const lp = new SVF(5200, 1.4);
  mix(out, render(dur, (t) => lp.lp(a.saw(rise(t)) + b.square(rise(t) * 1.498)) * env(t) * (0.7 + 0.3 * am.sin(20 + 90 * Math.min(t, 0.4)))), 0, 0.55);
  mix(out, noise(0.4, { type: 'bp', fc: [[0, 500], [0.38, 6000]], q: 2, amp: [[0, 0], [0.36, 1], [0.4, 0]], seed: 171 }), 0, 0.9);
  mix(out, thump({ dur: 0.4, from: 220, to: 45, speed: 16, decay: 9 }), 0.36, 1.5);
  mix(out, noise(0.3, { type: 'hp', fc: 1800, amp: exp(14), seed: 172 }), 0.36, 0.7);
  drive(out, 2.2);
  const [L, R] = reverb(out, { room: 0.66, wet: 0.2, tail: 0.3 });
  return done([L, R], 0.82, { out: 0.12 });
}

/**
 * Seamless loop builder. `tone(t)` must repeat exactly every `len` seconds (use whole numbers of cycles);
 * `airy(seed)` returns len + xf seconds of noise which is equal-power cross-faded onto its own start.
 */
function loopBuffer(len, xf, tone, airy, seeds) {
  const chs = [];
  for (let c = 0; c < 2; c++) {
    const n = count(len);
    const x = count(xf);
    const src = airy ? airy(seeds + c) : null;
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      let v = tone ? tone(i / SR, c) : 0;
      if (src) {
        if (i < x) {
          const w = ((i / x) * Math.PI) / 2;
          v += src[i] * Math.sin(w) + src[n + i] * Math.cos(w);
        } else v += src[i];
      }
      out[i] = v;
    }
    chs.push(out);
  }
  return chs;
}

const sawTables = new Map();
/** Band-limited saw read from a table: exactly periodic, so it loops perfectly, and cheap. */
function loopSaw(f, t, harmonics = 14, phase = 0) {
  let table = sawTables.get(harmonics);
  if (!table) {
    table = new Float32Array(2048);
    for (let h = 1; h <= harmonics; h++) for (let i = 0; i < 2048; i++) table[i] += (Math.sin((TAU * h * i) / 2048) / h) * 0.6;
    sawTables.set(harmonics, table);
  }
  const x = f * t + phase / TAU;
  return table[((x - Math.floor(x)) * 2048) | 0];
}

function beamLoop() {
  const len = 1.5;
  const chs = loopBuffer(len, 0.3,
    (t, c) => {
      const pulse = 0.78 + 0.22 * Math.sin(TAU * 8 * t + c);
      const shimmer = Math.sin(TAU * 1320 * t + 3 * Math.sin(TAU * 34 * t)) * (0.5 + 0.5 * Math.sin(TAU * (c ? 6 : 4) * t));
      return (loopSaw(110, t, 22, c) + loopSaw(166 / len, t, 22, 1) + 0.6 * loopSaw(220, t, 10, 2 + c) + 0.8 * Math.sin(TAU * 55 * t)) * pulse * 0.5 + shimmer * 0.16;
    },
    (seed) => {
      const n = noise(len + 0.3, { type: 'bp', fc: 3100, q: 1.2, amp: () => 0.9, seed });
      const r = rng(seed + 9);
      let g = 1;
      for (let i = 0; i < n.length; i++) {
        if (i % 420 === 0) g = r() < 0.28 ? 1.7 : 0.45;
        n[i] *= g;
      }
      return n;
    }, 181);
  for (const c of chs) drive(c, 1.8);
  normalize(chs, 0.55);
  return { ch: chs, sr: SR, loop: true };
}

function vacuumLoop() {
  const len = 2;
  const chs = loopBuffer(len, 0.35,
    (t, c) => {
      const wob = Math.sin(TAU * 3 * t + c);
      return (loopSaw(146, t, 16, c) * (0.8 + 0.2 * wob) + 0.45 * loopSaw(438, t, 7, 1.3) + 0.14 * Math.sin(TAU * 2350 * t + 2 * wob) + 0.5 * Math.sin(TAU * 73 * t)) * 0.33;
    },
    (seed) => {
      const a = noise(len + 0.35, { type: 'bp', fc: 820, q: 0.9, amp: () => 1.6, seed });
      mix(a, noise(len + 0.35, { type: 'bp', fc: 2500, q: 2.6, amp: () => 0.9, seed: seed + 3 }));
      mix(a, noise(len + 0.35, { type: 'lp', fc: 240, amp: () => 1.3, seed: seed + 5 }));
      return a;
    }, 191);
  for (const c of chs) drive(c, 1.5);
  normalize(chs, 0.6);
  return { ch: chs, sr: SR, loop: true };
}

function heliLoop() {
  const len = 1;
  const rate = 13; // blade slaps per second (whole number so the loop closes)
  const chs = loopBuffer(len, 0.2,
    (t, c) => {
      const ph = (t * rate) % 1;
      const slap = Math.exp(-ph * 9) * Math.min(1, ph * 50, (1 - ph) * 50);
      return Math.sin(TAU * 57 * t) * slap * 0.9 + loopSaw(104, t, 8, c) * slap * 0.55
        + Math.sin(TAU * 612 * t + c) * 0.05 + Math.sin(TAU * 1224 * t) * 0.025;
    },
    (seed) => {
      const n = noise(len + 0.2, { type: 'lp', fc: 1100, q: 1, amp: () => 1, seed });
      for (let i = 0; i < n.length; i++) {
        const ph = ((i / SR) * rate) % 1;
        n[i] *= 0.16 + 1.5 * Math.exp(-ph * 11) * Math.min(1, ph * 40);
      }
      return n;
    }, 201);
  for (const c of chs) drive(c, 1.7);
  normalize(chs, 0.55);
  return { ch: chs, sr: SR, loop: true };
}

/** Mega Bark: an enormous bark riding a shock wave. */
function sonic() {
  const dry = silence(1.15);
  mix(dry, bark(132, 0.36, 211, 0.82), 0, 1.2);
  mix(dry, thump({ dur: 1.0, from: 210, to: 34, speed: 8, decay: 4.2 }), 0.02, 1.25);
  const am = new Osc();
  const n = noise(1.0, { type: 'bp', fc: [[0, 2600], [0.25, 900], [1, 180]], q: 1.6, amp: [[0, 0], [0.04, 1], [1, 0]], seed: 212 });
  for (let i = 0; i < n.length; i++) n[i] *= 0.55 + 0.45 * am.sin(24 - (14 * i) / n.length);
  mix(dry, n, 0.06, 1.3);
  drive(dry, 2.6);
  const [L, R] = reverb(dry, { room: 0.76, wet: 0.26, tail: 0.6 });
  return done([L, R], 0.96, { out: 0.2 });
}

function projectile() {
  const o = new Osc();
  const out = render(0.45, (t) => o.sin(90 + 520 * Math.exp(-t * 24)) * Math.exp(-t * 13) * Math.min(1, t / 0.003));
  mix(out, noise(0.45, { type: 'bp', fc: [[0, 450], [0.16, 2400], [0.45, 900]], q: 1.8, amp: [[0, 0], [0.05, 1.3], [0.45, 0]], seed: 221 }));
  mix(out, noise(0.04, { type: 'lp', fc: 1800, amp: exp(90), seed: 222 }), 0, 1);
  drive(out, 1.8);
  return done([out], 0.68);
}

function charge() {
  const dur = 1.35;
  const a = new Osc();
  const b = new Osc(0.2);
  const s = new Osc();
  const trem = new Osc();
  const f = curve([[0, 70], [dur, 660]]);
  const env = curve([[0, 0], [0.15, 0.35], [dur - 0.08, 1], [dur, 0]]);
  const lp = new SVF(600, 2.5);
  const out = render(dur, (t, i) => {
    if ((i & 31) === 0) lp.set(400 + (t / dur) ** 2 * 4500, 2.5);
    const tr = 0.62 + 0.38 * trem.sin(7 + 24 * (t / dur) ** 2);
    return (lp.lp(a.saw(f(t)) + b.saw(f(t) * 1.012)) * 0.6 + s.sin(f(t) * 4.01) * 0.25 * (t / dur)) * env(t) * tr;
  });
  mix(out, noise(dur, { type: 'bp', fc: [[0, 300], [dur, 5200]], q: 2.4, amp: [[0, 0], [dur - 0.05, 0.9], [dur, 0]], seed: 231 }));
  const [L, R] = reverb(out, { room: 0.6, wet: 0.18, tail: 0.25 });
  return done([L, R], 0.66, { out: 0.06 });
}

// ---------------------------------------------------------------- destruction

function crumble(v) {
  const st = stereoCopy(silence(0.95));
  rubble(st, { from: 0, to: 0.65, hits: 34, lo: 260, hi: 2600, level: 0.34, seed: 241 + v * 7 });
  const low = noise(0.95, { type: 'lp', fc: 260, amp: [[0, 0], [0.03, 1], [0.35, 0.5], [0.95, 0]], seed: 242 + v });
  const body = thump({ dur: 0.4, from: 120, to: 42, speed: 20, decay: 11 });
  for (const c of st) {
    mix(c, low, 0, 1.7);
    mix(c, body, 0, 0.8);
    drive(c, 1.6);
  }
  return done(st, 0.74, { out: 0.12 });
}

/** A whole building coming down. */
function collapse(v) {
  const dur = 3.1;
  const st = stereoCopy(silence(dur));
  const crack = noise(0.5, { type: 'lp', fc: [[0, 7000], [0.3, 500]], q: 0.8, amp: exp(8), seed: 251 + v });
  const boom = thump({ dur: 1.4, from: 160, to: 34, speed: 7, decay: 3 });
  const grind = noise(dur, { type: 'bp', fc: [[0, 900], [0.6, 420], [1.6, 620], [dur, 250]], q: 0.7, amp: [[0, 0], [0.05, 1], [0.45, 0.6], [0.9, 0.9], [1.8, 0.45], [dur, 0]], seed: 258 + v });
  const rumbleL = noise(dur, { type: 'lp', fc: 190, q: 1, amp: [[0, 0], [0.05, 1], [0.5, 0.7], [0.9, 1], [1.7, 0.65], [dur, 0]], seed: 252 + v });
  const rumbleR = noise(dur, { type: 'lp', fc: 190, q: 1, amp: [[0, 0], [0.05, 1], [0.6, 0.9], [1.2, 0.7], [1.7, 0.8], [dur, 0]], seed: 253 + v });
  const dust = noise(dur, { type: 'hp', fc: 1900, amp: [[0, 0], [0.4, 0.3], [1.3, 0.5], [dur, 0]], seed: 254 + v });
  // Twisting steel.
  const g = new Osc();
  const gv = new Osc();
  const gbp = new SVF(620, 5);
  const genv = curve([[0, 0], [0.15, 1], [0.7, 0.6], [1.1, 0]]);
  const groan = render(1.1, (t, i) => {
    if ((i & 31) === 0) gbp.set(760 - 330 * t + 90 * Math.sin(t * 21), 5);
    return gbp.bp(g.saw(96 - 34 * t + 6 * gv.sin(11))) * genv(t);
  });
  rubble(st, { from: 0.08, to: 2.5, hits: 150, lo: 220, hi: 4200, level: 0.55, seed: 255 + v });
  [0.42, 0.83, 1.18, 1.66].forEach((t, i) => {
    const hit = thump({ dur: 0.5, from: 105 - i * 9, to: 32, speed: 18, decay: 9 });
    const slab = noise(0.3, { type: 'lp', fc: 900, amp: exp(15), seed: 260 + i + v });
    for (const c of st) {
      mix(c, hit, t, 0.95 - i * 0.12);
      mix(c, slab, t, 0.9 - i * 0.12);
    }
  });
  st.forEach((c, i) => {
    mix(c, crack, 0, 2.2);
    mix(c, boom, 0, 1.2);
    mix(c, i ? rumbleR : rumbleL, 0, 1.5);
    mix(c, grind, i * 0.009, 1.7);
    mix(c, dust, i * 0.013, 0.45);
    mix(c, groan, 0.22 + i * 0.01, 0.8);
    drive(c, 2.2);
  });
  return done(st, 0.98, { out: 0.45 });
}

function explosion(v) {
  const dry = silence(1.5);
  mix(dry, noise(0.04, { type: 'hp', fc: 1200, amp: exp(90), seed: 271 + v }), 0, 1.2);
  mix(dry, noise(1.4, { type: 'lp', fc: [[0, 5200], [0.18, 900], [1.4, 140]], q: 0.8, amp: [[0, 0], [0.006, 1], [0.12, 0.6], [0.6, 0.22], [1.4, 0]], seed: 272 + v }), 0, 2.4);
  mix(dry, thump({ dur: 1.2, from: 190, to: 38, speed: 9, decay: 4 }), 0, 1.15);
  mix(dry, noise(0.6, { type: 'bp', fc: 620, q: 0.7, amp: exp(7), seed: 276 + v }), 0.004, 2.4);
  const r = rng(273 + v);
  for (let i = 0; i < 46; i++) {
    const at = 0.08 + r() * r() * 1.1;
    mix(dry, noise(0.03, { type: 'bp', fc: r.range(900, 4200), q: 2, amp: exp(160), seed: 274 + i + v }), at, r.range(0.1, 0.55) * (1 - at / 1.5));
  }
  drive(dry, 2.8);
  const [L, R] = reverb(dry, { room: 0.77, damp: 0.45, wet: 0.24, tail: 0.6 });
  return done([L, R], 0.98, { out: 0.3 });
}

function glass(v) {
  const st = stereoCopy(silence(0.95));
  const r = rng(281 + v * 13);
  const burst = noise(0.16, { type: 'hp', fc: 3800, amp: exp(32), seed: 282 + v });
  for (const c of st) mix(c, burst, 0, 0.55);
  for (let i = 0; i < 52; i++) {
    const at = r() ** 2 * 0.55;
    const f = r.range(2200, 7600);
    const decay = r.range(22, 70);
    const tink = partials(0.16, [[f, 1, decay], [f * 1.53, 0.45, decay * 1.4], [f * 2.31, 0.2, decay * 2]]);
    const amp = r.range(0.04, 0.2) * (1 - at);
    const pan = r();
    mix(st[0], tink, at, amp * (1 - pan * 0.75));
    mix(st[1], tink, at, amp * (0.25 + pan * 0.75));
  }
  return done(st, 0.92, { out: 0.1 });
}

function splash() {
  const st = [0, 1].map((c) => {
    const out = noise(1.1, { type: 'bp', fc: [[0, 3200], [0.2, 1300], [1.1, 450]], q: 0.7, amp: [[0, 0], [0.02, 1], [0.16, 0.6], [0.45, 0.28], [1.1, 0]], seed: 291 + c });
    mix(out, noise(0.5, { type: 'lp', fc: 420, amp: exp(8, 1, 0.01), seed: 293 + c }), 0, 1.5);
    mix(out, noise(0.8, { type: 'hp', fc: 4200, amp: [[0, 0], [0.12, 0.4], [0.8, 0]], seed: 295 + c }), 0.08, 0.5);
    bubbles(out, { from: 0.08, to: 0.85, n: 30, lo: 320, hi: 1300, level: 0.12, seed: 297 + c });
    mix(out, thump({ dur: 0.35, from: 140, to: 50, speed: 20, decay: 11 }), 0, 0.9);
    return out;
  });
  return done(st, 0.72, { out: 0.12 });
}

// ---------------------------------------------------------------- army

function tankFire() {
  const dry = silence(0.9);
  mix(dry, noise(0.02, { type: 'hp', fc: 1500, amp: exp(120), seed: 301 }), 0, 1.6);
  mix(dry, noise(0.6, { type: 'lp', fc: [[0, 4200], [0.2, 420]], amp: exp(9), seed: 302 }), 0, 2);
  mix(dry, thump({ dur: 0.7, from: 210, to: 48, speed: 15, decay: 7 }), 0, 1.15);
  mix(dry, noise(0.3, { type: 'bp', fc: 850, q: 0.8, amp: exp(14), seed: 303 }), 0.003, 2.6);
  mix(dry, partials(0.3, [[318, 0.45, 16], [733, 0.3, 22]]), 0.02, 1);
  drive(dry, 2.8);
  const slap = Float32Array.from(dry);
  const lp = new SVF(1300, 0.7);
  for (let i = 0; i < slap.length; i++) slap[i] = lp.lp(slap[i]);
  const out = silence(1.3);
  mix(out, dry, 0, 1);
  mix(out, slap, 0.21, 0.22);
  mix(out, slap, 0.43, 0.1);
  const [L, R] = reverb(out, { room: 0.7, damp: 0.5, wet: 0.2, tail: 0.3 });
  return done([L, R], 0.9, { out: 0.15 });
}

function missile() {
  const dur = 1.15;
  const o = new Osc();
  const wob = new Osc();
  const f = curve([[0, 700], [0.25, 1750], [dur, 620]]);
  const env = curve([[0, 0], [0.12, 0.5], [0.5, 0.35], [dur, 0]]);
  const out = render(dur, (t) => o.sin(f(t) * (1 + 0.015 * wob.sin(31))) * env(t) * 0.35);
  mix(out, noise(dur, { type: 'bp', fc: [[0, 900], [0.2, 4200], [dur, 1400]], q: 1.5, amp: [[0, 0], [0.04, 1.4], [0.35, 0.9], [dur, 0]], seed: 311 }));
  mix(out, noise(0.5, { type: 'lp', fc: 500, amp: exp(7, 1, 0.01), seed: 312 }), 0, 1.2);
  drive(out, 1.5);
  return done([out], 0.62, { out: 0.1 });
}

// ---------------------------------------------------------------- pickups, states, UI

/** Soft chip-like note used by pickups and menu sounds. */
function blip(freq, dur, { shape = 'tri', attack = 0.003, release = 0.05, bend = 0, sr = SR } = {}) {
  const o = new Osc(0, sr);
  const lp = new SVF(Math.min(9000, freq * 6), 0.7, sr);
  return render(dur, (t) => {
    const f = freq * (1 + bend * (t / dur));
    const env = Math.min(1, t / attack) * Math.min(1, (dur - t) / release);
    const v = shape === 'square' ? o.square(f, 0.5) * 0.55 : shape === 'sine' ? o.sin(f) : o.tri(f);
    return lp.lp(v) * Math.max(0, env);
  }, sr);
}

function pickup() {
  const out = silence(0.55);
  [[88, 0], [92, 0.055], [95, 0.11], [100, 0.165]].forEach(([m, t], i) => {
    mix(out, blip(midiHz(m), i === 3 ? 0.3 : 0.075, { shape: 'square', release: i === 3 ? 0.26 : 0.03 }), t, 0.5);
    mix(out, blip(midiHz(m - 12), 0.075), t, 0.35);
  });
  mix(out, partials(0.35, [[5274, 0.12, 12], [7902, 0.07, 18]]), 0.17, 1);
  const [L, R] = reverb(out, { room: 0.6, wet: 0.18, tail: 0.25 });
  return done([L, R], 0.46, { out: 0.1 });
}

function heal() {
  const out = silence(1.0);
  [72, 76, 79, 83, 86].forEach((m, i) => {
    mix(out, blip(midiHz(m), 0.5, { shape: 'sine', attack: 0.03, release: 0.4 }), i * 0.085, 0.35);
    mix(out, blip(midiHz(m + 12) * 1.004, 0.4, { shape: 'sine', attack: 0.06, release: 0.3 }), i * 0.085 + 0.03, 0.13);
  });
  mix(out, noise(0.9, { type: 'bp', fc: [[0, 2500], [0.9, 7000]], q: 3, amp: [[0, 0], [0.4, 0.14], [0.9, 0]], seed: 321 }));
  const [L, R] = reverb(out, { room: 0.78, damp: 0.2, wet: 0.35, tail: 0.6 });
  return done([L, R], 0.56, { out: 0.25 });
}

/** Rage unlocked: a snarling power surge and a thunder crack. */
function rage() {
  const dry = silence(1.6);
  const a = new Osc();
  const b = new Osc(0.3);
  const am = new Osc();
  const f = curve([[0, 48], [0.75, 110], [1.5, 104]]);
  const env = curve([[0, 0], [0.2, 0.6], [0.75, 1], [1.2, 0.7], [1.55, 0]]);
  const lp = new SVF(300, 3);
  mix(dry, render(1.55, (t, i) => {
    if ((i & 31) === 0) lp.set(250 + 2600 * Math.min(1, t / 0.75) ** 2, 3);
    return lp.lp(a.saw(f(t)) + b.saw(f(t) * 1.498)) * (0.65 + 0.35 * am.sin(23)) * env(t);
  }), 0, 0.9);
  mix(dry, noise(0.75, { type: 'bp', fc: [[0, 200], [0.75, 3800]], q: 2, amp: [[0, 0], [0.72, 1], [0.75, 0]], seed: 331 }), 0, 0.7);
  mix(dry, noise(0.6, { type: 'lp', fc: [[0, 6000], [0.4, 300]], amp: exp(8), seed: 332 }), 0.75, 1.4);
  mix(dry, thump({ dur: 0.8, from: 160, to: 36, speed: 10, decay: 4.5 }), 0.75, 1.3);
  mix(dry, powerChord(40, { dur: 0.75, seed: 333 }).ch[0], 0.75, 0.7, SR);
  drive(dry, 2.3);
  const [L, R] = reverb(dry, { room: 0.74, wet: 0.24, tail: 0.5 });
  return done([L, R], 0.92, { out: 0.2 });
}

/** Knock-out: a huge hit and a ringing, sagging gong. */
function ko() {
  const dry = silence(2.2);
  mix(dry, noise(0.6, { type: 'lp', fc: [[0, 6500], [0.35, 250]], amp: exp(7), seed: 341 }), 0, 2);
  mix(dry, thump({ dur: 1.6, from: 180, to: 28, speed: 9, decay: 2.4 }), 0, 1.8);
  drive(dry, 2.6);
  for (const [f, level, decay] of [[98, 0.55, 1.4], [147.3, 0.4, 1.7], [231, 0.34, 2], [313, 0.26, 2.4], [467, 0.18, 3], [689, 0.12, 4]]) {
    let ph = 0;
    let env = level * 1.7;
    let fm = 1.5;
    const fall = Math.exp(-decay / SR);
    const fmFall = Math.exp(-3 / SR);
    for (let i = 0; i < dry.length; i++) {
      const t = i / SR;
      ph += (TAU * f * (1 - 0.06 * Math.min(1, t / 2))) / SR;
      dry[i] += Math.sin(ph + fm * Math.sin(ph * 2.01)) * env * Math.min(1, t / 0.004);
      env *= fall;
      fm *= fmFall;
    }
  }
  const [L, R] = reverb(dry, { room: 0.84, damp: 0.3, wet: 0.3, tail: 0.9, pre: 0.02 });
  return done([L, R], 0.97, { out: 0.5 });
}

function uiMove() {
  const out = blip(midiHz(81), 0.055, { shape: 'square', release: 0.035 });
  mix(out, blip(midiHz(93), 0.03, { shape: 'sine', release: 0.02 }), 0, 0.5);
  return done([out], 0.32, { out: 0.008 });
}

function uiSelect() {
  const out = silence(0.3);
  mix(out, blip(midiHz(74), 0.07, { shape: 'square', release: 0.03 }), 0, 0.6);
  mix(out, blip(midiHz(86), 0.2, { shape: 'square', release: 0.17 }), 0.065, 0.6);
  mix(out, blip(midiHz(81), 0.2, { release: 0.17 }), 0.065, 0.45);
  mix(out, noise(0.02, { type: 'hp', fc: 3500, amp: exp(200), seed: 351 }), 0, 0.5);
  mix(out, thump({ dur: 0.12, from: 180, to: 80, speed: 30, decay: 30 }), 0, 0.5);
  return done([out], 0.42);
}

function uiBack() {
  const out = silence(0.22);
  mix(out, blip(midiHz(76), 0.07, { shape: 'square', release: 0.03 }), 0, 0.6);
  mix(out, blip(midiHz(69), 0.14, { shape: 'square', release: 0.11 }), 0.065, 0.55);
  return done([out], 0.32);
}

/** Boxing-ring bell. */
function bell(seed = 361) {
  const out = partials(1.2, [[622, 0.55, 3.2], [1244, 0.3, 4], [1717, 0.42, 3.6], [2531, 0.24, 5], [3359, 0.17, 7], [4290, 0.08, 9], [628, 0.3, 3]]);
  mix(out, noise(0.02, { type: 'hp', fc: 2500, amp: exp(220), seed }), 0, 0.6);
  return out;
}

function round() {
  const dry = silence(1.55);
  const b = bell();
  mix(dry, b, 0, 0.8);
  mix(dry, b, 0.26, 0.9);
  mix(dry, thump({ dur: 0.4, from: 120, to: 55, speed: 18, decay: 9 }), 0, 0.55);
  mix(dry, thump({ dur: 0.4, from: 120, to: 55, speed: 18, decay: 9 }), 0.26, 0.55);
  const [L, R] = reverb(dry, { room: 0.72, damp: 0.25, wet: 0.22, tail: 0.5 });
  return done([L, R], 0.68, { out: 0.25 });
}

/** FIGHT!: band hit with crash, kick and bell. */
function fight() {
  const dry = silence(1.6);
  const chord = powerChord(40, { dur: 1.3, seed: 371 });
  const hi = powerChord(52, { dur: 1.3, seed: 372 });
  mix(dry, chord.ch[0], 0, 1);
  mix(dry, hi.ch[0], 0.004, 0.55);
  mix(dry, drumHit('c').ch[0], 0, 0.6);
  mix(dry, drumHit('k').ch[0], 0, 1.1);
  mix(dry, thump({ dur: 0.9, from: 120, to: 40, speed: 12, decay: 4 }), 0, 0.8);
  mix(dry, bell(373), 0, 0.3);
  drive(dry, 1.6);
  const [L, R] = reverb(dry, { room: 0.72, wet: 0.22, tail: 0.4 });
  return done([L, R], 0.92, { out: 0.25 });
}

/** A small bright victory jingle (original). */
function win() {
  const dry = silence(1.9);
  [[[62], 0, 0.14], [[66], 0.13, 0.14], [[69], 0.26, 0.14], [[73], 0.39, 0.2], [[62, 66, 69, 74], 0.62, 1.0]].forEach(([notes, t, dur], k) => {
    for (const m of notes) mix(dry, brassNote(m, dur, 380 + m + k).ch[0], t, notes.length > 1 ? 0.34 : 0.6);
  });
  mix(dry, drumHit('T').ch[0], 0.62, 0.9);
  mix(dry, drumHit('c').ch[0], 0.62, 0.3);
  const [L, R] = reverb(dry, { room: 0.76, wet: 0.24, tail: 0.5 });
  return done([L, R], 0.74, { out: 0.25 });
}

/** A short drooping phrase for a loss (original). */
function lose() {
  const dry = silence(1.9);
  const notes = [[64, 0, 0.26], [60, 0.27, 0.26], [57, 0.54, 0.26], [53, 0.81, 0.95]];
  for (const [m, t, dur] of notes) {
    const a = new Osc();
    const b = new Osc(0.5);
    const lp = new SVF(1100, 1.6);
    const last = dur > 0.5;
    mix(dry, render(dur, (x) => {
      const droop = last ? 1 - 0.05 * Math.max(0, x - 0.3) : 1;
      const vib = 1 + (last ? 0.016 * Math.min(1, x * 3) * Math.sin(TAU * 5.4 * x) : 0);
      const f = midiHz(m) * droop * vib;
      const env = Math.min(1, x / 0.02) * Math.min(1, (dur - x) / (last ? 0.4 : 0.07));
      return lp.lp(a.saw(f) + b.square(f * 0.5, 0.4) * 0.6) * env;
    }), t, 0.5);
  }
  mix(dry, thump({ dur: 0.6, from: 90, to: 40, speed: 10, decay: 6 }), 0.81, 0.6);
  const [L, R] = reverb(dry, { room: 0.77, damp: 0.5, wet: 0.28, tail: 0.6 });
  return done([L, R], 0.66, { out: 0.3 });
}

// ---------------------------------------------------------------- the city's response, slot machines

/** Patrol siren: a rising wail and a few quick yelps, heard down the block. */
function siren() {
  const dur = 1.9;
  const a = new Osc(), b = new Osc(0.3);
  const f = curve([[0, 520], [0.55, 1180], [0.8, 760], [0.95, 1240], [1.1, 740], [1.25, 1240], [1.4, 740], [1.55, 1240], [1.9, 560]]);
  const env = curve([[0, 0], [0.08, 0.8], [1.5, 0.9], [dur, 0]]);
  const lp = new SVF(2600, 0.9);
  const out = render(dur, (t) => lp.lp(a.square(f(t), 0.42) * 0.5 + b.tri(f(t) * 1.006) * 0.7) * env(t));
  const [L, R] = reverb(out, { room: 0.72, damp: 0.5, wet: 0.3, tail: 0.4 });
  return done([L, R], 0.5, { out: 0.15 });
}

/** Robots talking among themselves: a run of clipped chirps over a servo whirr. */
function robot(v) {
  const r = rng(401 + v * 17);
  const out = silence(1.0);
  let at = 0.01;
  for (let i = 0; i < 8; i++) {
    const len = r.range(0.05, 0.12);
    const f = 420 * 2 ** (Math.floor(r() * 9) / 4);
    mix(out, blip(f, len, { shape: i % 3 ? 'square' : 'tri', release: 0.012, bend: r.range(-0.4, 0.6) }), at, 0.6);
    at += len * r.range(0.8, 1.15);
  }
  const s = new Osc();
  const f = curve([[0, 160], [0.3, 390], [0.62, 240], [1, 420]]);
  mix(out, render(1, (t) => s.saw(f(t)) * 0.12 * Math.min(1, t / 0.05, (1 - t) / 0.1)), 0, 1);
  const [L, R] = reverb(out, { room: 0.5, wet: 0.14, tail: 0.2 });
  return done([L, R], 0.5, { out: 0.06 });
}

/** The elves' alarm: sleigh bells and a tin horn. */
function jingle() {
  const out = silence(1.3);
  const r = rng(421);
  for (let i = 0; i < 9; i++) {
    const f = r.range(2900, 4300);
    mix(out, partials(0.3, [[f, 0.4, 16], [f * 1.41, 0.3, 20], [f * 2.17, 0.18, 26]]), i * 0.125, i % 2 ? 0.5 : 0.85);
  }
  [[67, 0, 0.16], [67, 0.18, 0.1], [74, 0.3, 0.5]].forEach(([m, t, d]) => mix(out, blip(midiHz(m), d, { shape: 'square', attack: 0.02, release: 0.08 }), t, 0.55));
  const [L, R] = reverb(out, { room: 0.66, wet: 0.22, tail: 0.3 });
  return done([L, R], 0.5, { out: 0.12 });
}

function zap() {
  const a = new Osc(), b = new Osc(0.25);
  const out = render(0.34, (t) => {
    const f = 180 + 2600 * Math.exp(-t * 19);
    return (a.saw(f) * 0.6 + b.sin(f * 1.5) * 0.6) * Math.exp(-t * 12) * Math.min(1, t / 0.002);
  });
  mix(out, noise(0.05, { type: 'hp', fc: 3000, amp: exp(70), seed: 431 }), 0, 0.5);
  drive(out, 1.5);
  return done([out], 0.5);
}

/** A swarm of small rotors: several detuned whines beating against each other. */
function droneLoop() {
  const voices = [212, 218, 227, 233, 241, 254];
  const chs = loopBuffer(1, 0.2, (t, c) => {
    let v = 0;
    for (let i = 0; i < voices.length; i++) {
      const wob = 1 + 0.3 * Math.sin(TAU * (3 + i) * t + i * 2 + c);
      v += (Math.sin(TAU * voices[i] * t + i) + 0.6 * Math.sin(TAU * voices[i] * 2 * t + i * c) + 0.35 * Math.sin(TAU * voices[i] * 4 * t)) * wob * 0.16;
    }
    return v;
  }, (seed) => noise(1.2, { type: 'bp', fc: 2400, q: 1.2, amp: () => 0.35, seed }), 441);
  for (const c of chs) drive(c, 1.6);
  normalize(chs, 0.5);
  return { ch: chs, sr: SR, loop: true };
}

/** Reels: a ratchet that starts fast and runs out of breath, with a lever clunk in front. */
function slotSpin() {
  const out = silence(2.3);
  mix(out, thump({ dur: 0.25, from: 190, to: 60, speed: 26, decay: 16 }), 0, 0.8);
  mix(out, partials(0.25, [[840, 0.4, 24], [1310, 0.3, 30]]), 0.02, 0.8);
  for (let t = 0.12, i = 0; t < 2.1; t += 0.034 + 0.05 * (t / 2.1) ** 3, i++) {
    mix(out, partials(0.03, [[1700 + (i % 3) * 260, 0.6, 130], [3300, 0.3, 190]]), t, 0.5);
    if (i % 4 === 0) mix(out, blip(midiHz(76 + [0, 4, 7, 12][(i / 4) % 4]), 0.07, { shape: 'square', release: 0.03 }), t, 0.22);
  }
  const [L, R] = reverb(out, { room: 0.4, wet: 0.1, tail: 0.1 });
  return done([L, R], 0.5, { out: 0.08 });
}

/** A handful of coins hitting the pavement. */
function coins(v) {
  const st = stereoCopy(silence(0.9));
  const r = rng(461 + v * 11);
  for (let i = 0; i < 13; i++) {
    const at = r() ** 1.4 * 0.6, f = r.range(2500, 4300), pan = r();
    const ting = partials(0.22, [[f, 0.7, r.range(14, 26)], [f * 1.47, 0.4, 30], [f * 2.09, 0.25, 36]]);
    mix(st[0], ting, at, (1 - pan * 0.7) * (1 - at));
    mix(st[1], ting, at, (0.3 + pan * 0.7) * (1 - at));
  }
  return done(st, 0.42, { out: 0.1 });
}

/** Three of a kind: bells, a brass run up the scale and a long shower of coins. */
function jackpot() {
  const dur = 3.2;
  const st = stereoCopy(silence(dur));
  [60, 64, 67, 72, 76, 79, 84].forEach((n, i) => st.forEach((c, k) => {
    mix(c, brassNote(n, i === 6 ? 1.1 : 0.2).ch[k], i * 0.1, 0.7);
    mix(c, blip(midiHz(n + 12), i === 6 ? 0.9 : 0.16, { shape: 'square', release: 0.12 }), i * 0.1 + k * 0.006, 0.3);
  }));
  for (let i = 0; i < 22; i++) {
    const bell = partials(0.4, [[1865 * (i % 2 ? 1.122 : 1), 0.5, 9], [3140, 0.25, 14], [4710, 0.16, 18]]);
    st.forEach((c, k) => mix(c, bell, 0.55 + i * 0.085, (k === i % 2 ? 0.5 : 0.25) * (1 - i / 30)));
  }
  for (let v = 0; v < 6; v++) { const c = coins(v).ch; mix(st[0], c[0], 0.6 + v * 0.36, 0.9); mix(st[1], c[1], 0.62 + v * 0.36, 0.9); }
  return done(st, 0.72, { out: 0.4 });
}

// ---------------------------------------------------------------- table

/** name -> { make(variant), variants, gap (min seconds between repeats), max (voices), jitter (pitch), pri } */
export const RECIPES = {
  punch: { make: punch, variants: 3, gap: 0.03, max: 5, jitter: 0.07, pri: 2 },
  heavy: { make: heavy, variants: 2, gap: 0.045, max: 4, jitter: 0.05, pri: 3 },
  whoosh: { make: whoosh, variants: 2, gap: 0.04, max: 4, jitter: 0.12, pri: 1 },
  block: { make: block, variants: 2, gap: 0.04, max: 4, jitter: 0.07, pri: 2 },
  grab: { make: grab, gap: 0.05, max: 3, jitter: 0.05, pri: 2 },
  throw: { make: throwSfx, gap: 0.08, max: 3, jitter: 0.06, pri: 2 },
  jump: { make: jump, gap: 0.06, max: 3, jitter: 0.07, pri: 1 },
  land: { make: land, gap: 0.06, max: 3, jitter: 0.07, pri: 2 },
  step: { make: step, variants: 3, gap: 0.085, max: 4, jitter: 0.1, pri: 0 },
  roar_danzig: { make: roarDanzig, gap: 0.5, max: 1, jitter: 0, pri: 5, duck: 0.45 },
  roar_pumpkin: { make: roarPumpkin, gap: 0.4, max: 1, jitter: 0, pri: 5, duck: 0.45 },
  roar_kitty: { make: roarKitty, gap: 0.4, max: 1, jitter: 0, pri: 5, duck: 0.45 },
  roar_atreyu: { make: roarAtreyu, gap: 0.4, max: 1, jitter: 0, pri: 5, duck: 0.45 },
  roar_shiloh: { make: roarShiloh, gap: 0.4, max: 1, jitter: 0, pri: 5, duck: 0.45 },
  roar_kyla: { make: roarKyla, gap: 0.4, max: 1, jitter: 0, pri: 5, duck: 0.45 },
  boing: { make: boing, gap: 0.06, max: 3, jitter: 0.05, pri: 2 },
  kiss: { make: kiss, gap: 0.05, max: 4, jitter: 0.06, pri: 3 },
  squeak: { make: squeak, gap: 0.1, max: 3, jitter: 0.06, pri: 3 },
  roar_tessie: { make: roarTessie, gap: 0.5, max: 1, jitter: 0, pri: 5, duck: 0.5 },
  roar_clawdius: { make: roarClawdius, gap: 0.5, max: 1, jitter: 0, pri: 5, duck: 0.5 },
  roar_yeti: { make: roarYeti, gap: 0.5, max: 1, jitter: 0, pri: 5, duck: 0.45 },
  roar_sucktron: { make: roarSucktron, gap: 0.5, max: 1, jitter: 0, pri: 5, duck: 0.5 },
  beam_start: { make: beamStart, gap: 0.1, max: 3, jitter: 0.03, pri: 3 },
  beam_loop: { make: beamLoop, gap: 0.2, max: 3, jitter: 0, pri: 3, loop: true },
  sonic: { make: sonic, gap: 0.12, max: 2, jitter: 0.02, pri: 4, duck: 0.65 },
  projectile: { make: projectile, gap: 0.05, max: 5, jitter: 0.08, pri: 2 },
  vacuum_loop: { make: vacuumLoop, gap: 0.2, max: 3, jitter: 0, pri: 3, loop: true },
  charge: { make: charge, gap: 0.2, max: 2, jitter: 0.02, pri: 3 },
  crumble: { make: crumble, variants: 3, gap: 0.075, max: 4, jitter: 0.12, pri: 1 },
  car_crush: { make: crumble, variants: 2, gap: 0.12, max: 2, jitter: 0.1, pri: 2 },
  collapse: { make: collapse, variants: 2, gap: 0.18, max: 3, jitter: 0.08, pri: 4, duck: 0.72 },
  explosion: { make: explosion, variants: 2, gap: 0.08, max: 4, jitter: 0.08, pri: 3 },
  glass: { make: glass, variants: 2, gap: 0.08, max: 3, jitter: 0.1, pri: 1 },
  splash: { make: splash, gap: 0.1, max: 3, jitter: 0.08, pri: 1 },
  tank_fire: { make: tankFire, gap: 0.07, max: 4, jitter: 0.07, pri: 2 },
  heli_loop: { make: heliLoop, gap: 0.2, max: 4, jitter: 0, pri: 1, loop: true },
  siren: { make: siren, gap: 1.2, max: 2, jitter: 0.04, pri: 2 },
  robot: { make: robot, variants: 3, gap: 0.2, max: 3, jitter: 0.08, pri: 2 },
  jingle: { make: jingle, gap: 0.8, max: 2, jitter: 0.04, pri: 2 },
  zap: { make: zap, gap: 0.05, max: 5, jitter: 0.08, pri: 1 },
  drone_loop: { make: droneLoop, gap: 0.2, max: 3, jitter: 0, pri: 1, loop: true },
  slot_spin: { make: slotSpin, gap: 0.2, max: 3, jitter: 0.02, pri: 4 },
  coins: { make: coins, variants: 3, gap: 0.09, max: 4, jitter: 0.08, pri: 2 },
  jackpot: { make: jackpot, gap: 0.5, max: 1, jitter: 0, pri: 6, duck: 0.6 },
  missile: { make: missile, gap: 0.08, max: 4, jitter: 0.08, pri: 2 },
  pickup: { make: pickup, gap: 0.06, max: 3, jitter: 0, pri: 3 },
  heal: { make: heal, gap: 0.15, max: 2, jitter: 0, pri: 3 },
  rage: { make: rage, gap: 0.4, max: 2, jitter: 0, pri: 4, duck: 0.6 },
  ko: { make: ko, gap: 0.5, max: 1, jitter: 0, pri: 6, duck: 0.35 },
  ui_move: { make: uiMove, gap: 0.035, max: 3, jitter: 0, pri: 4, ui: true },
  ui_select: { make: uiSelect, gap: 0.06, max: 3, jitter: 0, pri: 4, ui: true },
  ui_back: { make: uiBack, gap: 0.06, max: 3, jitter: 0, pri: 4, ui: true },
  round: { make: round, gap: 0.3, max: 1, jitter: 0, pri: 6, duck: 0.6 },
  fight: { make: fight, gap: 0.3, max: 1, jitter: 0, pri: 6, duck: 0.6 },
  win: { make: win, gap: 0.5, max: 1, jitter: 0, pri: 6, duck: 0.35 },
  lose: { make: lose, gap: 0.5, max: 1, jitter: 0, pri: 6, duck: 0.35 },
};
