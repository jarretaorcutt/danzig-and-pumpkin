// The band: drums, double-tracked distorted guitar, lead, surf/desert twang, bass, organ, theremin,
// gang-vocal choir, brass, a meowing synth and a few scene sounds. Each call renders one note/hit.

import {
  SR, TAU, SVF, Biquad, Osc, rng, curve, render, silence, mix, drive, normalize, fade,
  dcBlock, eq, midiHz,
} from './dsp.js';
import { vocal } from './voices.js';

/** Sample rate for pitched instruments (their tone stops well below 16 kHz). */
export const TSR = 32000;

const done = (ch, peak, sr, { inSec = 0.001, out = 0.02 } = {}) => {
  for (const c of ch) dcBlock(c, sr);
  normalize(ch, peak);
  fade(ch, inSec, out, sr);
  return { ch, sr };
};

// ---------------------------------------------------------------- drums

/** Six clashing square waves: the classic cymbal "metal". */
function metal(dur, scale = 1) {
  const oscs = [205.3, 304.4, 369.6, 522.7, 540, 800].map((f, i) => ({ o: new Osc(i * 0.13), f: f * scale * 1.71 }));
  return render(dur, () => {
    let v = 0;
    for (const { o, f } of oscs) v += o.square(f);
    return v / 6;
  });
}

function noiseBuf(dur, seed, sr = SR) {
  const r = rng(seed);
  return render(dur, () => r.bi(), sr);
}

function cymbal(dur, decay, seed, hpHz, metalMix, noiseMix) {
  const m = metal(dur);
  const n = noiseBuf(dur, seed);
  const hp = new SVF(hpHz, 0.8);
  const hp2 = new SVF(hpHz * 0.8, 0.7);
  for (let i = 0; i < m.length; i++) {
    const t = i / SR;
    m[i] = hp2.hp(hp.hp(m[i] * metalMix + n[i] * noiseMix)) * Math.exp(-t * decay) * Math.min(1, t / 0.001);
  }
  return m;
}

const tom = (hi, lo, seed) => {
  const o = new Osc();
  const o2 = new Osc(0.2);
  const n = noiseBuf(0.5, seed);
  const bp = new SVF(hi * 6, 1.4);
  const out = render(0.5, (t, i) => {
    const f = lo + (hi - lo) * Math.exp(-t * 17);
    return o.sin(f) * Math.exp(-t * 7.5) + o2.sin(f * 1.59) * Math.exp(-t * 13) * 0.35 + bp.bp(n[i]) * Math.exp(-t * 45) * 0.7;
  });
  drive(out, 1.7);
  return done([out], 0.78, SR, { out: 0.06 });
};

const DRUMS = {
  k() {
    let ph = 0;
    const n = noiseBuf(0.36, 401);
    const hp = new SVF(1400, 0.7);
    const click = new Osc();
    const out = render(0.36, (t, i) => {
      ph += (TAU * (54 + 92 * Math.exp(-t * 30) + 170 * Math.exp(-t * 190))) / SR;
      return Math.sin(ph) * Math.exp(-t * 9) * Math.min(1, t / 0.0006)
        + hp.hp(n[i]) * Math.exp(-t * 240) * 0.45 + click.sin(3300) * Math.exp(-t * 320) * 0.18;
    });
    drive(out, 2.1);
    return done([out], 0.95, SR, { out: 0.06 });
  },
  s() {
    const n = noiseBuf(0.32, 402);
    const bp = new SVF(2100, 0.55);
    const hp = new SVF(6200, 0.7);
    const a = new Osc();
    const b = new Osc();
    const out = render(0.32, (t, i) => {
      const bend = 1 + 0.35 * Math.exp(-t * 90);
      const body = a.sin(188 * bend) * Math.exp(-t * 25) * 0.75 + b.sin(332 * bend) * Math.exp(-t * 33) * 0.4;
      const env = Math.exp(-t * 19) + 0.22 * Math.exp(-t * 8);
      return body + (bp.bp(n[i]) * 1.6 + hp.hp(n[i]) * 0.65) * env * Math.min(1, t / 0.0008);
    });
    drive(out, 2.3);
    return done([out], 0.82, SR, { out: 0.05 });
  },
  x() {
    const a = new Osc();
    const b = new Osc();
    const n = noiseBuf(0.1, 403);
    const hp = new SVF(3000, 0.7);
    const out = render(0.1, (t, i) => a.sin(1720) * Math.exp(-t * 110) + b.sin(470) * Math.exp(-t * 75) + hp.hp(n[i]) * Math.exp(-t * 260) * 0.7);
    return done([out], 0.5, SR);
  },
  h() { return done([cymbal(0.11, 58, 404, 7600, 0.8, 0.55)], 0.34, SR, { out: 0.02 }); },
  o() { return done([cymbal(0.45, 9.5, 405, 7000, 0.85, 0.55)], 0.34, SR, { out: 0.08 }); },
  r() {
    const out = cymbal(1.2, 4.2, 406, 5200, 0.55, 0.2);
    for (const [f, level, decay] of [[1180, 0.05, 14], [3015, 0.04, 9], [4410, 0.03, 11], [5740, 0.02, 12]]) {
      for (let i = 0; i < out.length; i++) {
        const t = i / SR;
        out[i] += Math.sin(TAU * f * t) * level * Math.exp(-t * decay);
      }
    }
    return done([out], 0.3, SR, { out: 0.2 });
  },
  c() {
    return done([cymbal(2.1, 2.3, 407, 2900, 0.6, 0.9), cymbal(2.1, 2.4, 408, 3200, 0.6, 0.9)], 0.55, SR, { out: 0.4 });
  },
  t() { return tom(235, 172, 409); },
  m() { return tom(172, 122, 410); },
  l() { return tom(128, 82, 411); },
  p() {
    const n = noiseBuf(0.28, 412);
    const bp = new SVF(1250, 1.3);
    const out = render(0.28, (t, i) => {
      let env = 0;
      for (const at of [0, 0.012, 0.024]) if (t >= at) env = Math.max(env, Math.exp(-(t - at) * 210));
      if (t > 0.032) env = Math.max(env, 0.7 * Math.exp(-(t - 0.032) * 21));
      return bp.bp(n[i]) * env;
    });
    drive(out, 1.6);
    return done([out], 0.55, SR, { out: 0.04 });
  },
  w() {
    const a = new Osc();
    const b = new Osc(0.3);
    const bp = new SVF(900, 1.8);
    const out = render(0.36, (t) => bp.bp(a.square(562) + b.square(845)) * (Math.exp(-t * 13) * 0.8 + Math.exp(-t * 90) * 0.5));
    return done([out], 0.36, SR, { out: 0.05 });
  },
  q() {
    const n = noiseBuf(0.1, 413);
    const hp = new SVF(5800, 0.9);
    const out = render(0.1, (t, i) => hp.hp(n[i]) * Math.min(1, t / 0.022) * Math.exp(-Math.max(0, t - 0.022) * 55));
    return done([out], 0.2, SR);
  },
  T() {
    const n = noiseBuf(1.7, 414);
    const lp = new SVF(500, 0.8);
    const parts = [[73.4, 1, 2.6], [110, 0.55, 3.4], [146, 0.35, 4.2], [179, 0.22, 5.5]].map(([f, level, decay]) => ({ o: new Osc(), f, level, decay }));
    const out = render(1.7, (t, i) => {
      let v = lp.lp(n[i]) * Math.exp(-t * 28) * 1.4;
      const drop = 1 + 0.05 * Math.exp(-t * 14);
      for (const p of parts) v += p.o.sin(p.f * drop) * p.level * Math.exp(-t * p.decay);
      return v;
    });
    drive(out, 1.5);
    return done([out], 0.85, SR, { out: 0.3 });
  },
};

export const drumHit = (lane) => DRUMS[lane]();

// ---------------------------------------------------------------- strings

/**
 * Karplus-Strong string. freq may be a number or a function of time (bends, slides, vibrato).
 * damp: 0.5 = mellow, lower = brighter. pick: pluck position (smaller = twangier).
 */
function pluck(freq, dur, { decay = 0.996, damp = 0.45, pick = 0.2, soft = 0.4, seed = 1, sr = TSR } = {}) {
  const r = rng(seed);
  const fn = typeof freq === 'function' ? freq : () => freq;
  const size = 2048;
  const line = new Float32Array(size);
  const period0 = sr / fn(0);
  const n0 = Math.ceil(period0);
  const raw = new Float32Array(n0);
  let lp = 0;
  for (let i = 0; i < n0; i++) {
    lp += (r.bi() - lp) * (1 - soft);
    raw[i] = lp;
  }
  const comb = Math.max(1, Math.round(n0 * pick));
  let mean = 0;
  for (let i = 0; i < n0; i++) {
    line[size - n0 + i] = raw[i] - raw[(i + comb) % n0];
    mean += line[size - n0 + i];
  }
  mean /= n0;
  for (let i = 0; i < n0; i++) line[size - n0 + i] -= mean;
  const out = silence(dur, sr);
  let w = 0;
  let last = 0;
  let period = period0;
  for (let i = 0; i < out.length; i++) {
    if ((i & 31) === 0) period = sr / fn(i / sr);
    const read = w - (period - damp) + size * 2;
    const i0 = Math.floor(read);
    const frac = read - i0;
    const y = line[i0 & (size - 1)] * (1 - frac) + line[(i0 + 1) & (size - 1)] * frac;
    const s = decay * (y * (1 - damp) + last * damp);
    last = y;
    line[w] = s;
    out[i] = y;
    w = (w + 1) & (size - 1);
  }
  return out;
}

/** Guitar speaker cabinet. */
const cabinet = (sr, top = 4700) => [
  new Biquad('highpass', 82, 0.75, 0, sr),
  new Biquad('peak', 125, 1, 3, sr),
  new Biquad('peak', 500, 0.85, -4.5, sr),
  new Biquad('peak', 1650, 1, 3.5, sr),
  new Biquad('peak', 3100, 1.4, 2.5, sr),
  new Biquad('lowpass', top, 0.9, 0, sr),
  new Biquad('lowpass', top * 1.25, 0.65, 0, sr),
];

/** Two-stage valve-style clipping. */
function amp(buf, gain) {
  const bias = 0.22;
  const off = Math.tanh(bias);
  const tight = new Biquad('highpass', 110, 0.7, 0, TSR);
  normalize([buf], 1);
  for (let i = 0; i < buf.length; i++) {
    const a = Math.tanh(tight.run(buf[i]) * gain + bias) - off;
    buf[i] = Math.tanh(a * 2.6);
  }
  return buf;
}

/**
 * Power chord (root, fifth, octave) through the amp, rendered twice for a wide double-tracked sound.
 * muted = palm-muted chug.
 */
export function powerChord(midi, { dur = 2.2, muted = false, seed = 11, single = false } = {}) {
  const chs = [];
  for (let side = 0; side < 2; side++) {
    const f = midiHz(midi + (side ? 0.045 : -0.045));
    const len = muted ? 0.3 : dur;
    const opts = muted
      ? { decay: 0.955, damp: 0.5, soft: 0.72, pick: 0.13 }
      : { decay: 0.9985, damp: 0.32, soft: 0.35, pick: 0.17 };
    const s = seed * 17 + side * 101;
    const out = pluck(f, len, { ...opts, seed: s });
    if (!single) {
      mix(out, pluck(f * 1.4983, len, { ...opts, seed: s + 1 }), 0.004, 0.85, TSR);
      mix(out, pluck(f * 2.002, len, { ...opts, seed: s + 2 }), 0.007, muted ? 0.35 : 0.55, TSR);
    } else mix(out, pluck(f * 1.003, len, { ...opts, seed: s + 3 }), 0.002, 0.8, TSR);
    // A quiet synth layer keeps long notes singing instead of dying away.
    if (!muted) {
      const a = new Osc(side * 0.3, TSR);
      const b = new Osc(0.6, TSR);
      for (let i = 0; i < out.length; i++) {
        const t = i / TSR;
        const env = Math.min(1, t / 0.01) * Math.exp(-t * 0.9);
        out[i] += (a.saw(f * 0.999) + (single ? 0 : b.saw(f * 1.4983))) * env * 0.11;
      }
    }
    amp(out, muted ? 7 : 6.5);
    eq(out, cabinet(TSR, muted ? 3600 : 4600));
    if (muted) {
      for (let i = 0; i < out.length; i++) out[i] *= Math.exp((-i / TSR) * 11);
    }
    chs.push(out);
  }
  // Second take sits a few milliseconds behind the first.
  const late = silence(chs[1].length / TSR, TSR);
  mix(late, chs[1], 0.009, 1, TSR);
  return done([chs[0], late], muted ? 0.62 : 0.6, TSR, { inSec: 0.001, out: 0.05 });
}

/** Singing distorted lead with vibrato and optional bend into the note. */
function leadNote(midi, dur, { bend = false, seed = 21 } = {}) {
  const len = dur + 0.08;
  const f = midiHz(midi);
  const a = new Osc(0, TSR);
  const b = new Osc(0.37, TSR);
  const c = new Osc(0.11, TSR);
  const lp = new SVF(3800, 0.8, TSR);
  const out = render(len, (t) => {
    let semis = 0;
    if (bend) semis = -2 * Math.max(0, 1 - t / 0.11);
    if (t > 0.16) semis += 0.28 * Math.min(1, (t - 0.16) * 3) * Math.sin(TAU * 5.9 * t);
    const hz = f * Math.pow(2, semis / 12);
    const env = Math.min(1, t / 0.006) * (0.72 + 0.28 * Math.exp(-t * 6)) * Math.min(1, Math.max(0, len - t) / 0.07);
    return lp.lp(a.saw(hz) + b.saw(hz * 1.0045) * 0.8 + c.square(hz * 0.5) * 0.18) * env;
  }, TSR);
  drive(out, 3.2);
  mix(out, pluck(f, Math.min(0.2, len), { decay: 0.98, soft: 0.2, seed }), 0, 0.35, TSR);
  eq(out, cabinet(TSR, 5200));
  return done([out], 0.6, TSR, { out: 0.03 });
}

/** Bright, drippy clean guitar for surf and desert lines. */
function twang(midi, { bend = false, seed = 31 } = {}) {
  const f = midiHz(midi);
  const freq = (t) => {
    let semis = bend ? -1.6 * Math.max(0, 1 - t / 0.13) : 0;
    if (t > 0.22) semis += 0.2 * Math.min(1, (t - 0.22) * 2.5) * Math.sin(TAU * 5.6 * t);
    return f * Math.pow(2, semis / 12);
  };
  const out = pluck(freq, 1.9, { decay: 0.9972, damp: 0.3, soft: 0.12, pick: 0.11, seed: seed + midi });
  mix(out, pluck(f * 0.5, 0.5, { decay: 0.985, soft: 0.5, seed: seed + midi + 1 }), 0, 0.18, TSR);
  normalize([out], 1);
  drive(out, 1.9);
  eq(out, [new Biquad('highpass', 140, 0.7, 0, TSR), new Biquad('peak', 2300, 1.1, 4.5, TSR), new Biquad('lowpass', 6200, 0.7, 0, TSR)]);
  return done([out], 0.7, TSR, { out: 0.2 });
}

/** A bright glockenspiel bar for Christmas tunes. */
function bell(midi) {
  const f = midiHz(midi);
  const parts = [[1, 1, 3.2], [2.756, 0.42, 6.5], [5.404, 0.2, 13], [8.93, 0.07, 26]].filter(([k]) => f * k < TSR * 0.45);
  const osc = parts.map(() => new Osc(0, TSR));
  const out = render(1.5, (t) => {
    let v = 0;
    for (let i = 0; i < parts.length; i++) v += osc[i].sin(f * parts[i][0]) * parts[i][1] * Math.exp(-t * parts[i][2]);
    return v * Math.min(1, t / 0.0015);
  }, TSR);
  normalize([out], 1);
  return done([out], 0.5, TSR, { out: 0.3 });
}

/** Tight clean chord chop. */
function stab(notes, { seed = 41 } = {}) {
  const out = silence(0.5, TSR);
  notes.forEach((m, i) => mix(out, pluck(midiHz(m), 0.48, { decay: 0.987, damp: 0.4, soft: 0.3, pick: 0.14, seed: seed + m }), i * 0.008, 0.8, TSR));
  normalize([out], 1);
  drive(out, 1.5);
  eq(out, [new Biquad('highpass', 200, 0.7, 0, TSR), new Biquad('peak', 1800, 1, 3, TSR), new Biquad('lowpass', 5200, 0.7, 0, TSR)]);
  return done([out], 0.55, TSR, { out: 0.08 });
}

function bassNote(midi, dur) {
  const len = dur + 0.04;
  const f = midiHz(midi);
  const a = new Osc(0, TSR);
  const b = new Osc(0.25, TSR);
  const s = new Osc(0, TSR);
  const lp = new SVF(900, 1.3, TSR);
  const out = render(len, (t, i) => {
    if ((i & 31) === 0) lp.set(220 + 1500 * Math.exp(-t * 11), 1.3);
    const env = Math.min(1, t / 0.004) * (0.7 + 0.3 * Math.exp(-t * 7)) * Math.min(1, Math.max(0, len - t) / 0.035);
    return (lp.lp(a.saw(f) + b.square(f * 1.002) * 0.45) * 0.95 + s.sin(f) * 0.5) * env;
  }, TSR);
  drive(out, 2);
  eq(out, [new Biquad('highpass', 36, 0.7, 0, TSR), new Biquad('peak', 850, 1, 5.5, TSR), new Biquad('lowpass', 3400, 0.7, 0, TSR)]);
  return done([out], 0.7, TSR, { out: 0.015 });
}

/** One cycle of the drawbar mix, so a whole chord costs one table read per note. */
let drawbarTable = null;
function drawbars() {
  if (drawbarTable) return drawbarTable;
  drawbarTable = new Float32Array(4096);
  for (const [h, level] of [[1, 1], [2, 0.75], [3, 0.5], [4, 0.42], [6, 0.22], [8, 0.18]]) {
    for (let i = 0; i < 4096; i++) drawbarTable[i] += Math.sin((TAU * h * i) / 4096) * level;
  }
  return drawbarTable;
}

function organ(notes, dur) {
  const len = dur + 0.1;
  const table = drawbars();
  const chs = [0, 1].map((side) => {
    const oscs = notes.map((m, i) => ({ o: new Osc((m * 0.17 + i * 0.29) % 1, TSR), f: midiHz(m) }));
    return render(len, (t) => {
      const vib = 1 + 0.006 * Math.sin(TAU * 6.3 * t + side * 2.1);
      let v = 0;
      for (const x of oscs) v += table[(x.o.step(x.f * vib) * 4096) | 0];
      const env = Math.min(1, t / 0.012) * Math.min(1, Math.max(0, len - t) / 0.09);
      return v * env * (0.9 + 0.1 * Math.sin(TAU * 6.3 * t + side * 3));
    }, TSR);
  });
  for (const c of chs) {
    normalize([c], 1);
    drive(c, 1.4);
  }
  return done(chs, 0.5, TSR, { inSec: 0.004, out: 0.04 });
}

function theremin(midi, dur) {
  const len = dur + 0.14;
  const f = midiHz(midi);
  const a = new Osc(0, TSR);
  const b = new Osc(0, TSR);
  const c = new Osc(0, TSR);
  const out = render(len, (t) => {
    const glide = -1.6 * Math.max(0, 1 - t / 0.11);
    const vib = 0.42 * Math.min(1, t / 0.28) * Math.sin(TAU * 5.7 * t);
    const hz = f * Math.pow(2, (glide + vib) / 12);
    const env = Math.min(1, t / 0.06) * Math.min(1, Math.max(0, len - t) / 0.13);
    return (a.sin(hz) + 0.24 * b.sin(hz * 2) + 0.09 * c.sin(hz * 3)) * env;
  }, TSR);
  drive(out, 1.3);
  return done([out], 0.55, TSR, { out: 0.03 });
}

const VOWELS = {
  // [time, f1, f2, f3]
  whoa: [[0, 340, 640, 2300], [0.07, 450, 800, 2450], [0.18, 640, 1000, 2600], [3, 600, 940, 2550]],
  oh: [[0, 420, 760, 2400], [0.08, 540, 900, 2500], [3, 540, 900, 2500]],
  hey: [[0, 640, 1500, 2500], [0.09, 520, 1900, 2650], [3, 420, 2100, 2750]],
};

/** Gang vocal: four slightly different singers, two on each side, one of them an octave down. */
function choir(midi, dur, vowel = 'whoa') {
  const len = dur + 0.1;
  const f = midiHz(midi);
  const chs = [0, 1].map((side) => {
    const out = silence(len, TSR);
    const singers = side ? [[1.006, 0.97, 1, 0.014], [0.999, 1.08, 0.55, 0]] : [[0.995, 1.02, 1, 0.022], [0.501, 0.9, 0.62, 0.008]];
    singers.forEach(([detune, size, level, late], k) => {
      const hz = f * detune;
      const v = vocal({
        dur: len - late,
        f0: [[0, hz * 0.93], [0.08, hz], [len, hz * 0.995]],
        formants: VOWELS[vowel],
        amp: [[0, 0], [0.045, 1], [Math.max(0.05, len - 0.14), 0.85], [len - late, 0]],
        vib: { rate: 5 + k + side * 0.4, depth: [[0, 0], [0.3, 0.013], [len, 0.016]] },
        breath: 0.09,
        rasp: { rate: 55 + side * 13, depth: 0.16 },
        jitter: 0.014,
        q: [6, 8, 9],
        gains: [1, 0.72, 0.3],
        body: 0.3,
        scale: size,
        seed: 500 + midi * 4 + k + side * 2,
        sr: TSR,
      });
      mix(out, v, late, level, TSR);
    });
    return out;
  });
  for (const c of chs) {
    normalize([c], 1);
    drive(c, 1.5);
  }
  return done(chs, 0.6, TSR, { inSec: 0.004, out: 0.03 });
}

export function brassNote(midi, dur, seed = 51) {
  const len = dur + 0.1;
  const f = midiHz(midi);
  const chs = [0, 1].map((side) => {
    const oscs = [0.995, 1, 1.0065].map((d, i) => ({ o: new Osc(((seed + i * 7 + side * 3) * 0.137) % 1), d: d + side * 0.0012 }));
    const lp = new SVF(600, 1.1);
    return render(len, (t, i) => {
      if ((i & 31) === 0) lp.set(t < 0.055 ? 500 + 80000 * t : 2300 + 2600 * Math.exp(-(t - 0.055) * 7), 1.1);
      const vib = t > 0.25 ? 1 + 0.006 * Math.sin(TAU * 5.5 * t) : 1;
      let v = 0;
      for (const x of oscs) v += x.o.saw(f * x.d * vib);
      const env = Math.min(1, t / 0.022) * (0.8 + 0.2 * Math.exp(-t * 5)) * Math.min(1, Math.max(0, len - t) / 0.09);
      return lp.lp(v) * env;
    });
  });
  for (const c of chs) {
    normalize([c], 1);
    drive(c, 1.7);
  }
  return done(chs, 0.55, SR, { inSec: 0.003, out: 0.03 });
}

/** The select-screen hook: a pulse synth whose filter goes "mee-ow". */
function mew(midi, dur) {
  const len = dur + 0.1;
  const f = midiHz(midi);
  const a = new Osc(0, TSR);
  const b = new Osc(0.5, TSR);
  const bp = new SVF(900, 2.2, TSR);
  const lp = new SVF(3400, 0.8, TSR);
  const sweep = curve([[0, 700], [0.07, 2500], [0.25, 1500], [len, 900]]);
  const out = render(len, (t, i) => {
    if ((i & 31) === 0) bp.set(sweep(t), 2.2);
    const vib = t > 0.14 ? 1 + 0.008 * Math.sin(TAU * 5.4 * t) : 1;
    const s = a.square(f * vib, 0.3 + 0.14 * Math.sin(t * 5)) + b.saw(f * 1.005 * vib) * 0.5;
    const env = Math.min(1, t / 0.008) * (0.65 + 0.35 * Math.exp(-t * 7)) * Math.min(1, Math.max(0, len - t) / 0.08);
    return (bp.bp(s) * 1.4 + lp.lp(s) * 0.35) * env;
  }, TSR);
  drive(out, 1.5);
  return done([out], 0.55, TSR, { out: 0.03 });
}

// ---------------------------------------------------------------- scenery

function foghorn() {
  const len = 3;
  const oscs = [87.3, 87.9, 130.6, 43.7].map((f, i) => ({ o: new Osc(i * 0.21, TSR), f }));
  const lp = new SVF(460, 1.3, TSR);
  const out = render(len, (t) => {
    const env = Math.min(1, t / 0.3) * (t < 2.1 ? 1 : Math.max(0, 1 - (t - 2.1) / 0.9));
    const sag = t > 2.1 ? 1 - (t - 2.1) * 0.045 : 1;
    let v = 0;
    for (const x of oscs) v += x.o.saw(x.f * sag);
    return lp.lp(v) * env;
  }, TSR);
  drive(out, 1.8);
  return done([out], 0.6, TSR, { inSec: 0.01, out: 0.2 });
}

function oceanWash() {
  const len = 4.5;
  const chs = [0, 1].map((side) => {
    const r = rng(601 + side);
    const lp = new SVF(500, 0.8, TSR);
    const swell = curve([[0, 0], [1.6 + side * 0.25, 1], [2.3, 0.6], [3.2 - side * 0.3, 0.8], [len, 0]]);
    return render(len, (t, i) => {
      if ((i & 63) === 0) lp.set(350 + 1900 * swell(t), 0.8);
      return lp.lp(r.bi()) * swell(t);
    }, TSR);
  });
  return done(chs, 0.4, TSR, { inSec: 0.05, out: 0.3 });
}

/** Casino sparkle: a quick run of bright bells. */
function bling() {
  const notes = [88, 91, 93, 95, 98, 100, 95, 100, 103];
  const chs = [silence(0.9, TSR), silence(0.9, TSR)];
  notes.forEach((m, i) => {
    const f = midiHz(m);
    const o = new Osc(0, TSR);
    const h = new Osc(0, TSR);
    const note = render(0.25, (t) => (o.sin(f) + 0.3 * h.sin(f * 2.01)) * Math.exp(-t * 17) * Math.min(1, t / 0.002), TSR);
    mix(chs[i % 2], note, i * 0.058, 1, TSR);
    mix(chs[(i + 1) % 2], note, i * 0.058, 0.35, TSR);
  });
  return done(chs, 0.4, TSR, { out: 0.1 });
}

/** Surf glissando: a fast-picked slide down the neck. */
function gliss() {
  const freq = (t) => midiHz(78 - 30 * Math.min(1, t / 1.15));
  const out = pluck(freq, 1.3, { decay: 0.9993, damp: 0.3, soft: 0.1, pick: 0.11, seed: 611 });
  const n = rng(612);
  for (let i = 0; i < out.length; i++) {
    const t = i / TSR;
    const ph = (t * 17) % 1;
    out[i] = (out[i] + n.bi() * 0.08 * Math.exp(-ph * 18)) * (0.4 + 0.6 * Math.exp(-ph * 3.5)) * Math.min(1, (1.3 - t) / 0.25);
  }
  normalize([out], 1);
  drive(out, 2);
  eq(out, [new Biquad('highpass', 150, 0.7, 0, TSR), new Biquad('peak', 2200, 1, 4, TSR)]);
  return done([out], 0.6, TSR, { out: 0.1 });
}

/** Amp feedback swelling out of nothing. */
function feedback(midi, dur) {
  const f = midiHz(midi);
  const a = new Osc(0, TSR);
  const b = new Osc(0, TSR);
  const out = render(dur, (t) => {
    const bloom = Math.min(1, t / (dur * 0.75));
    const hz = f * (1 + 0.004 * Math.sin(TAU * 4.6 * t));
    return (a.sin(hz) * (1 - bloom * 0.45) + b.sin(hz * 2) * bloom * 0.8) * bloom * bloom * Math.min(1, (dur - t) / 0.15);
  }, TSR);
  drive(out, 2.6);
  eq(out, cabinet(TSR, 5200));
  return done([out], 0.45, TSR, { out: 0.05 });
}

/** Noise swell into a new section. */
function riser(dur) {
  const r = rng(621);
  const bp = new SVF(300, 1.8, TSR);
  const out = render(dur, (t, i) => {
    if ((i & 63) === 0) bp.set(250 + 6000 * (t / dur) ** 2, 1.8);
    return bp.bp(r.bi()) * (t / dur) ** 2 * Math.min(1, (dur - t) / 0.02);
  }, TSR);
  return done([out], 0.42, TSR);
}

/** Render one sample for the sequencer. spec = { inst, notes: [midi], dur, mode, bend }. */
export function renderInstrument({ inst, notes, dur, mode, bend, take = 0 }) {
  const m = notes ? notes[0] : 0;
  switch (inst) {
    case 'drum': return drumHit(mode);
    case 'gtr': return powerChord(m, { muted: mode === 'mute', seed: m + take * 7 });
    case 'riff': return powerChord(m, { muted: mode === 'mute', seed: m + 3 + take * 7, single: true });
    case 'lead': return leadNote(m, dur, { bend });
    case 'bell': return bell(m);
    case 'twang': return twang(m, { bend });
    case 'stab': return stab(notes);
    case 'bass': return bassNote(m, dur);
    case 'organ': return organ(notes, dur);
    case 'theremin': return theremin(m, dur);
    case 'choir': return choir(m, dur, mode || 'whoa');
    case 'brass': return brassNote(m, dur);
    case 'mew': return mew(m, dur);
    case 'foghorn': return foghorn();
    case 'wash': return oceanWash();
    case 'bling': return bling();
    case 'gliss': return gliss();
    case 'feedback': return feedback(m, dur);
    case 'riser': return riser(dur);
    default: throw new Error(`unknown instrument ${inst}`);
  }
}
