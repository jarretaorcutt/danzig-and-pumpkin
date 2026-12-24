// Smooth noise-based camera shake. Several sources add up; each eases out over its own duration.
import * as THREE from 'three';
import { makeRng } from './textures.js';

const TABLE = (() => {
  const r = makeRng(404);
  return Float32Array.from({ length: 256 }, () => r() * 2 - 1);
})();

/** 1D gradient-free value noise in -1..1 with smootherstep interpolation. */
function noise(x, channel) {
  const i = Math.floor(x), f = x - i;
  const u = f * f * f * (f * (f * 6 - 15) + 10);
  const a = TABLE[(i + channel * 53) & 255], b = TABLE[(i + 1 + channel * 53) & 255];
  return a + (b - a) * u;
}

export function createShake(camera) {
  const sources = Array.from({ length: 8 }, () => ({ amp: 0, duration: 1, age: 2 }));
  const offset = new THREE.Vector3();
  let clock = 0;

  const level = (s) => {
    if (s.age >= s.duration) return 0;
    const k = 1 - s.age / s.duration;
    return s.amp * k * k;
  };

  return {
    /** amount = peak displacement in metres (1 = light hit, 3 = heavy smash, 5 = collapse). */
    add(amount, duration = 0.35) {
      if (!(amount > 0) || !(duration > 0)) return;
      let slot = sources[0];
      for (const s of sources) if (level(s) < level(slot)) slot = s;
      if (level(slot) > amount) return;
      slot.amp = amount;
      slot.duration = duration;
      slot.age = 0;
    },
    update(dt) {
      clock += dt;
      let sum = 0;
      for (const s of sources) {
        const l = level(s);
        sum += l * l;
        s.age += dt;
      }
      const amp = Math.min(Math.sqrt(sum), 6);
      if (amp < 1e-3) { offset.set(0, 0, 0); return; }
      // ~14 Hz plus a finer octave: fast enough to feel violent, slow enough not to alias at 60 fps
      const t = clock * 14;
      const x = noise(t, 0) * 0.75 + noise(t * 1.9, 1) * 0.25;
      const y = noise(t, 2) * 0.75 + noise(t * 2.1, 3) * 0.25;
      const z = noise(t * 0.8, 4) * 0.25;
      if (camera) {
        const m = camera.matrixWorld.elements;
        offset.set(
          (m[0] * x + m[4] * y + m[8] * z) * amp,
          (m[1] * x + m[5] * y + m[9] * z) * amp,
          (m[2] * x + m[6] * y + m[10] * z) * amp,
        );
      } else offset.set(x * amp, y * amp, z * amp);
    },
    get(out) { return out.copy(offset); },
    clear() {
      for (const s of sources) s.age = s.duration;
      offset.set(0, 0, 0);
    },
  };
}
