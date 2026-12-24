// How long each sample takes to compute (the biggest one is the longest possible hitch).
import { RECIPES } from '../src/audio/sfx.js';

const rows = [];
let total = 0;
for (const [name, r] of Object.entries(RECIPES)) {
  for (let v = 0; v < (r.variants || 1); v++) {
    const t0 = performance.now();
    const s = r.make(v);
    const ms = performance.now() - t0;
    total += ms;
    let peak = 0;
    for (const c of s.ch) for (const x of c) peak = Math.max(peak, Math.abs(x));
    if (!(peak > 0.05 && peak <= 1)) console.log('BAD PEAK', name, peak);
    rows.push([name, v, ms]);
  }
}
rows.sort((a, b) => b[2] - a[2]);
console.log(`total ${total.toFixed(0)} ms; slowest:`, rows.slice(0, 8).map((r) => `${r[0]} ${r[2].toFixed(0)}ms`).join(', '));
