import { RECIPES } from '../src/audio/sfx.js';
window.__list = Object.entries(RECIPES).flatMap(([n, r]) => Array.from({ length: r.variants || 1 }, (_, v) => [n, v]));
window.__one = (n, v) => {
  const s = RECIPES[n].make(v);
  return s.ch.map((c) => { const b = new Uint8Array(c.buffer, c.byteOffset, c.byteLength); let t = ''; for (let i = 0; i < b.length; i += 0x8000) t += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(t); });
};
