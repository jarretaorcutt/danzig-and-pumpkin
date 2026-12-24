// Small offline DSP kit. Every sound in the game is computed sample by sample into Float32Arrays with these,
// then played back as ordinary AudioBuffers (cheap at runtime, identical in tests and in the game).

export const SR = 44100;
export const TAU = Math.PI * 2;

/** Seeded random numbers (mulberry32): the same sound is rendered the same way every time. */
export function rng(seed = 1) {
  let a = seed >>> 0;
  const f = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.bi = () => f() * 2 - 1;
  f.range = (lo, hi) => lo + (hi - lo) * f();
  return f;
}

export const midiHz = (m) => 440 * Math.pow(2, (m - 69) / 12);

const STEPS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** 'A#2' -> MIDI number. */
export function noteNumber(name) {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  if (!m) throw new Error(`bad note ${name}`);
  return 12 * (Number(m[3]) + 1) + STEPS[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}

export const count = (sec, sr = SR) => Math.max(1, Math.ceil(sec * sr));
export const silence = (sec, sr = SR) => new Float32Array(count(sec, sr));

/** Fill a new mono buffer from fn(timeSeconds, index). */
export function render(sec, fn, sr = SR) {
  const out = silence(sec, sr);
  for (let i = 0; i < out.length; i++) out[i] = fn(i / sr, i);
  return out;
}

/** Piecewise-linear breakpoint curve [[t, v], ...] -> function of t (fast when t mostly increases). */
export function curve(points) {
  let i = 0;
  const last = points.length - 1;
  return (t) => {
    if (t <= points[0][0]) return points[0][1];
    if (t < points[i][0]) i = 0;
    while (i < last && t >= points[i + 1][0]) i++;
    if (i >= last) return points[last][1];
    const a = points[i];
    const b = points[i + 1];
    return a[1] + ((b[1] - a[1]) * (t - a[0])) / (b[0] - a[0]);
  };
}

/** State variable filter (trapezoidal). Safe to sweep quickly. */
export class SVF {
  constructor(fc = 1000, q = 0.707, sr = SR) {
    this.sr = sr;
    this.s1 = 0;
    this.s2 = 0;
    this.low = 0;
    this.band = 0;
    this.high = 0;
    this.set(fc, q);
  }

  set(fc, q = this.q) {
    this.q = q;
    const g = Math.tan((Math.PI * Math.min(Math.max(fc, 10), this.sr * 0.45)) / this.sr);
    this.k = 1 / q;
    this.a1 = 1 / (1 + g * (g + this.k));
    this.a2 = g * this.a1;
    this.a3 = g * this.a2;
  }

  run(v0) {
    const v3 = v0 - this.s2;
    const v1 = this.a1 * this.s1 + this.a2 * v3;
    const v2 = this.s2 + this.a2 * this.s1 + this.a3 * v3;
    this.s1 = 2 * v1 - this.s1;
    this.s2 = 2 * v2 - this.s2;
    this.low = v2;
    this.band = v1;
    this.high = v0 - this.k * v1 - v2;
  }

  lp(x) { this.run(x); return this.low; }

  hp(x) { this.run(x); return this.high; }

  /** Band-pass with unity gain at the centre frequency. */
  bp(x) { this.run(x); return this.band * this.k; }
}

/** RBJ biquad for peaking EQ and cabinet shaping. */
export class Biquad {
  constructor(type, fc, q = 0.707, gainDb = 0, sr = SR) {
    const w = (TAU * Math.min(fc, sr * 0.45)) / sr;
    const cos = Math.cos(w);
    const alpha = Math.sin(w) / (2 * q);
    let b0;
    let b1;
    let b2;
    let a0;
    let a1;
    let a2;
    if (type === 'peak') {
      const A = Math.pow(10, gainDb / 40);
      b0 = 1 + alpha * A; b1 = -2 * cos; b2 = 1 - alpha * A;
      a0 = 1 + alpha / A; a1 = -2 * cos; a2 = 1 - alpha / A;
    } else if (type === 'highpass') {
      b0 = (1 + cos) / 2; b1 = -(1 + cos); b2 = (1 + cos) / 2;
      a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha;
    } else {
      b0 = (1 - cos) / 2; b1 = 1 - cos; b2 = (1 - cos) / 2;
      a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha;
    }
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0;
    this.z1 = 0;
    this.z2 = 0;
  }

  run(x) {
    const y = this.b0 * x + this.z1;
    this.z1 = this.b1 * x - this.a1 * y + this.z2;
    this.z2 = this.b2 * x - this.a2 * y;
    return y;
  }
}

/** Run a buffer through a chain of biquads, in place. */
export function eq(buf, chain) {
  for (const f of chain) for (let i = 0; i < buf.length; i++) buf[i] = f.run(buf[i]);
  return buf;
}

function polyBlep(p, dt) {
  if (p < dt) {
    const t = p / dt;
    return t + t - t * t - 1;
  }
  if (p > 1 - dt) {
    const t = (p - 1) / dt;
    return t * t + t + t + 1;
  }
  return 0;
}

/** One phase accumulator; call one waveform method per sample. */
export class Osc {
  constructor(phase = 0, sr = SR) {
    this.p = phase;
    this.sr = sr;
  }

  step(f) {
    const dt = f / this.sr;
    const p = this.p;
    let n = p + dt;
    if (n >= 1) n -= Math.floor(n);
    this.p = n;
    return p;
  }

  sin(f) { return Math.sin(TAU * this.step(f)); }

  saw(f) {
    const dt = f / this.sr;
    const p = this.step(f);
    return 2 * p - 1 - polyBlep(p, dt);
  }

  square(f, width = 0.5) {
    const dt = f / this.sr;
    const p = this.step(f);
    let v = p < width ? 1 : -1;
    v += polyBlep(p, dt);
    v -= polyBlep((p + 1 - width) % 1, dt);
    return v;
  }

  tri(f) {
    const p = this.step(f);
    return 1 - 4 * Math.abs(p - 0.5);
  }
}

/** Add src into dst at a time offset with a gain. */
export function mix(dst, src, at = 0, gain = 1, sr = SR) {
  const start = Math.max(0, Math.round(at * sr));
  const n = Math.min(src.length, dst.length - start);
  for (let i = 0; i < n; i++) dst[start + i] += src[i] * gain;
  return dst;
}

export function drive(buf, amount) {
  const norm = 1 / Math.tanh(amount);
  for (let i = 0; i < buf.length; i++) buf[i] = Math.tanh(buf[i] * amount) * norm;
  return buf;
}

export function peakOf(chs) {
  let m = 0;
  for (const ch of chs) {
    for (let i = 0; i < ch.length; i++) {
      const v = Math.abs(ch[i]);
      if (v > m) m = v;
    }
  }
  return m;
}

export function normalize(chs, peak = 0.9) {
  const m = peakOf(chs);
  if (m > 1e-7) {
    const g = peak / m;
    for (const ch of chs) for (let i = 0; i < ch.length; i++) ch[i] *= g;
  }
  return chs;
}

/** Short linear fades so no buffer ever starts or ends with a click. */
export function fade(chs, inSec = 0.001, outSec = 0.01, sr = SR) {
  for (const ch of chs) {
    const a = Math.min(ch.length, Math.round(inSec * sr));
    const b = Math.min(ch.length, Math.round(outSec * sr));
    for (let i = 0; i < a; i++) ch[i] *= i / a;
    for (let i = 0; i < b; i++) ch[ch.length - 1 - i] *= i / b;
  }
  return chs;
}

/** Remove any DC offset left by asymmetric distortion. */
export function dcBlock(buf, sr = SR) {
  const r = 1 - (TAU * 18) / sr;
  let x1 = 0;
  let y1 = 0;
  for (let i = 0; i < buf.length; i++) {
    const x = buf[i];
    y1 = x - x1 + r * y1;
    x1 = x;
    buf[i] = y1;
  }
  return buf;
}

/**
 * Schroeder / Freeverb style room. Takes a mono buffer or [l, r] and returns [l, r] with a tail.
 * The room itself runs at half the sample rate (tails have no real treble) and is interpolated back.
 */
export function reverb(input, { room = 0.8, damp = 0.35, wet = 0.25, tail = 1, pre = 0.012, sr = SR } = {}) {
  const srcs = Array.isArray(input) ? input : [input, input];
  const n = srcs[0].length + count(tail, sr);
  const half = (n + 1) >> 1;
  const scale = sr / 44100 / 2;
  const preN = Math.round((pre * sr) / 2);
  const outs = [];
  for (let c = 0; c < 2; c++) {
    const src = srcs[c] || srcs[0];
    const send = new Float32Array(half);
    const hp = new SVF(160, 0.7, sr / 2);
    for (let i = 0; i < half - preN; i++) send[i + preN] = hp.hp(((src[2 * i] || 0) + (src[2 * i + 1] || 0)) * 0.5);
    const acc = new Float32Array(half);
    const combs = [1116, 1188, 1277, 1356, 1422, 1491];
    for (let k = 0; k < combs.length; k++) comb(send, acc, Math.round((combs[k] + c * 37) * scale), room, damp);
    for (const d0 of [556, 341, 225]) allpass(acc, Math.round((d0 + c * 23) * scale));
    const out = new Float32Array(n);
    out.set(src.subarray(0, Math.min(src.length, n)));
    const g = wet * 0.35;
    for (let i = 0; i < n; i++) {
      const j = i >> 1;
      const v = i & 1 ? (acc[j] + (acc[j + 1] || 0)) * 0.5 : acc[j];
      out[i] += v * g;
    }
    outs.push(out);
  }
  return outs;
}

function comb(send, acc, d, room, damp) {
  const line = new Float32Array(d);
  let p = 0;
  let store = 0;
  for (let i = 0; i < send.length; i++) {
    const y = line[p];
    store = y * (1 - damp) + store * damp;
    line[p] = send[i] + store * room;
    p = p + 1 === d ? 0 : p + 1;
    acc[i] += y;
  }
}

function allpass(buf, d) {
  const line = new Float32Array(d);
  let p = 0;
  for (let i = 0; i < buf.length; i++) {
    const y = line[p];
    const x = buf[i];
    line[p] = x + y * 0.5;
    buf[i] = y - x * 0.5;
    p = p + 1 === d ? 0 : p + 1;
  }
}
