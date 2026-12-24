// Creature voices: a small formant synthesizer (throat source + moving resonances) used for every roar.

import { SR, TAU, SVF, Osc, rng, curve, render } from './dsp.js';

/**
 * One voiced call.
 *  f0       [[t, Hz]]                 pitch contour
 *  formants [[t, f1, f2, f3]]         mouth shape over time
 *  amp      [[t, gain]]               loudness envelope
 *  rasp     { rate, depth }           throaty amplitude flutter
 *  sub      0..1                      period doubling (growl)
 *  breath   0..1 or [[t, v]]          air noise mixed into the throat
 *  vib      { rate, depth: [[t, v]] } pitch wobble
 */
export function vocal({
  dur, f0, formants, amp, rasp = null, sub = 0, breath = 0.1, vib = null, jitter = 0.012,
  scale = 1, seed = 7, body = 0.22, q = [7, 9, 10], gains = [1, 0.75, 0.45], sr = SR,
}) {
  const r = rng(seed);
  const pitch = curve(f0);
  const gain = curve(amp);
  const air = Array.isArray(breath) ? curve(breath) : () => breath;
  const vibDepth = vib ? curve(vib.depth) : null;
  const tracks = [1, 2, 3].map((k) => curve(formants.map((f) => [f[0], f[k] * scale])));
  const filters = tracks.map((tr, i) => new SVF(tr(0), q[i], sr));
  const bodyLP = new SVF(420 * scale, 0.7, sr);
  const jitterLP = new SVF(24, 0.6, sr);
  const raspLP = new SVF(70, 0.6, sr);
  let phase = 0;
  let cycle = 0;
  return render(dur, (t, i) => {
    if ((i & 63) === 0) filters.forEach((f, k) => f.set(tracks[k](t), q[k]));
    const jn = jitterLP.lp(r.bi()) * 9;
    let f = pitch(t) * (1 + jitter * jn);
    if (vib) f *= 1 + vibDepth(t) * Math.sin(TAU * vib.rate * t);
    const dt = f / sr;
    phase += dt;
    if (phase >= 1) { phase -= 1; cycle++; }
    // Saw with a rounded corner: rich enough for formants, without harsh aliasing.
    let src = 2 * phase - 1;
    if (phase < dt) { const x = phase / dt; src -= x + x - x * x - 1; }
    else if (phase > 1 - dt) { const x = (phase - 1) / dt; src -= x * x + x + x + 1; }
    if (cycle & 1) src *= 1 - sub;
    if (rasp) {
      const wob = raspLP.lp(r.bi()) * 6;
      src *= 1 - rasp.depth * (0.5 + 0.5 * Math.sin(TAU * rasp.rate * t + wob * 3));
    }
    src += r.bi() * air(t);
    let out = 0;
    for (let k = 0; k < 3; k++) out += filters[k].bp(src) * gains[k];
    out += bodyLP.lp(src) * body;
    return out * gain(t);
  }, sr);
}

/** Hissing air shaped by two resonances (cat hiss, steam, icy wind). */
export function hiss({ dur, amp, f1 = 4200, f2 = 7200, hp = 2200, seed = 3, flutter = 0, sr = SR }) {
  const r = rng(seed);
  const gain = curve(amp);
  const h = new SVF(hp, 0.7, sr);
  const a = new SVF(f1, 2.4, sr);
  const b = new SVF(f2, 3, sr);
  const fl = new SVF(38, 0.7, sr);
  return render(dur, (t) => {
    const n = h.hp(r.bi());
    let v = a.bp(n) * 1.2 + b.bp(n) * 0.9 + n * 0.3;
    if (flutter) v *= 1 - flutter * Math.min(1, Math.abs(fl.lp(r.bi()) * 8));
    return v * gain(t);
  }, sr);
}

/** Deep sine thump with a falling pitch, used under voices and impacts. */
export function thump({ dur = 0.4, from = 120, to = 40, speed = 18, decay = 9, attack = 0.002, sr = SR }) {
  const o = new Osc(0, sr);
  return render(dur, (t) => {
    const env = Math.min(1, t / attack) * Math.exp(-t * decay);
    return o.sin(to + (from - to) * Math.exp(-t * speed)) * env;
  }, sr);
}
