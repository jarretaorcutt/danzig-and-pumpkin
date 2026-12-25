// Every texture the effects use, generated in code at start-up.
import * as THREE from 'three';

export function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const LATTICE = (() => {
  const r = makeRng(9173);
  const a = new Float32Array(65536);
  for (let i = 0; i < a.length; i++) a[i] = r();
  return a;
})();

/** Periodic value noise: repeats every `period` cells, so textures tile. */
function vnoise(x, y, period, seed) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let fx = x - xi, fy = y - yi;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const x0 = ((xi % period) + period) % period, y0 = ((yi % period) + period) % period;
  const x1 = (x0 + 1) % period, y1 = (y0 + 1) % period;
  const ox = seed * 71, oy = seed * 113;
  const r0 = ((y0 + oy) & 255) << 8, r1 = ((y1 + oy) & 255) << 8;
  const c0 = (x0 + ox) & 255, c1 = (x1 + ox) & 255;
  const a = LATTICE[r0 | c0], b = LATTICE[r0 | c1], c = LATTICE[r1 | c0], d = LATTICE[r1 | c1];
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

/** Tiling fractal noise over u,v in [0,1). */
function fbm(u, v, base, octaves, seed) {
  let sum = 0, amp = 1, norm = 0, f = base;
  for (let o = 0; o < octaves; o++) {
    sum += vnoise(u * f, v * f, f, seed + o) * amp;
    norm += amp;
    amp *= 0.55;
    f *= 2;
  }
  return sum / norm;
}

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a, b, v) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

function dataTexture(data, size, repeat, height = size) {
  const t = new THREE.DataTexture(data, size, height, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

/** 2x2 atlas of lumpy cloud puffs. RG = surface normal, B = detail, A = density. */
function cloudAtlas() {
  const S = 256, W = S * 2;
  const data = new Uint8Array(W * W * 4);
  const H = new Float32Array(S * S);
  for (let cell = 0; cell < 4; cell++) {
    const r = makeRng(100 + cell * 17);
    const circles = [0, 0, 0.5];
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2 + r() * 0.7;
      const d = 0.26 + r() * 0.3;
      circles.push(Math.cos(a) * d, Math.sin(a) * d, Math.min(0.17 + r() * 0.22, 0.88 - d));
    }
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const u = x / S, v = y / S;
        const wx = u * 2 - 1 + (fbm(u, v, 4, 4, cell + 1) - 0.5) * 0.36;
        const wy = v * 2 - 1 + (fbm(u, v, 4, 4, cell + 9) - 0.5) * 0.36;
        let sum = 0;
        for (let c = 0; c < circles.length; c += 3) {
          const dx = wx - circles[c], dy = wy - circles[c + 1], cr = circles[c + 2];
          const q = 1 - (dx * dx + dy * dy) / (cr * cr);
          if (q > 0) sum += Math.exp(16 * Math.sqrt(q) * cr) - 1;
        }
        H[y * S + x] = sum > 0 ? Math.log(1 + sum) / 16 : 0;
      }
    }
    const ox = (cell % 2) * S, oy = Math.floor(cell / 2) * S;
    const at = (x, y) => H[Math.max(0, Math.min(S - 1, y)) * S + Math.max(0, Math.min(S - 1, x))];
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const u = x / S, v = y / S;
        const px = u * 2 - 1, py = v * 2 - 1;
        const h = at(x, y);
        let nx = -(at(x + 4, y) - at(x - 4, y)) * (S / 16) * 0.9;
        let ny = -(at(x, y + 4) - at(x, y - 4)) * (S / 16) * 0.9;
        const len = Math.hypot(nx, ny, 1);
        nx /= len;
        ny /= len;
        const detail = clamp01((fbm(u, v, 8, 4, cell + 21) - 0.5) * 1.8 + 0.5);
        const edge = smooth(0.0, 0.36, h + (detail - 0.5) * 0.2);
        const rim = 1 - smooth(0.76, 0.98, Math.hypot(px, py));
        const o = ((oy + y) * W + ox + x) * 4;
        data[o] = (nx * 0.5 + 0.5) * 255;
        data[o + 1] = (ny * 0.5 + 0.5) * 255;
        data[o + 2] = detail * 255;
        data[o + 3] = clamp01(edge * rim * (0.6 + 0.62 * detail)) * 255;
      }
    }
  }
  return dataTexture(data, W, false);
}

/** 4x2 atlas of light shapes: 0 soft glow, 1 star flare, 2 (ring, drawn in the shader), 3 impact burst, 4 heart,
 *  5 paper, 6 snowflake, 7 lens streak. R = white-hot, A = shape. */
function glowAtlas() {
  const S = 256, W = S * 4, HT = S * 2;
  const data = new Uint8Array(W * HT * 4);
  const r = makeRng(55);
  const spikes = [];
  for (let i = 0; i < 13; i++) {
    spikes.push((i / 13) * Math.PI * 2 + r() * 0.3, (i % 2 ? 0.2 : 0.44) + r() * 0.16, 0.14 + r() * 0.12);
  }
  const e42 = Math.exp(-4.2);
  for (let cell = 0; cell < 8; cell++) {
    const ox = (cell % 4) * S, oy = Math.floor(cell / 4) * S;
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const px = (x / (S - 1)) * 2 - 1, py = (y / (S - 1)) * 2 - 1;
        const d = Math.hypot(px, py);
        let a = 0, hot = 0;
        if (cell === 0) {
          a = Math.max(0, Math.exp(-d * d * 4.2) - e42) / (1 - e42);
          hot = Math.exp(-d * d * 20);
        } else if (cell === 1) {
          const core = Math.exp(-d * d * 42);
          const halo = Math.exp(-d * d * 8) * 0.4;
          const fall = Math.max(0, 1 - d);
          const sx = Math.exp(-Math.abs(py) * 36) * fall * fall * 1.3;
          const sy = Math.exp(-Math.abs(px) * 36) * fall * fall * 1.3;
          const dg = Math.max(0, 1 - d * 1.45);
          const d1 = (Math.exp(-Math.abs(px - py) * 40) + Math.exp(-Math.abs(px + py) * 40)) * dg * dg * 0.8;
          a = clamp01(core + halo + sx + sy + d1) * (1 - smooth(0.85, 1, d));
          hot = clamp01(core * 1.4 + (sx + sy) * Math.exp(-d * d * 5) * 0.7);
        } else if (cell === 4) {
          const hx = Math.abs(px) * 1.25, hy = py * 1.25 + 0.12 - Math.sqrt(hx) * 0.62;
          const q = Math.hypot(hx, hy);
          a = 1 - smooth(0.74, 0.8, q);
          hot = clamp01(Math.exp(-((px + 0.3) ** 2 + (py - 0.33) ** 2) * 60) * 1.2 + smooth(0.6, 0.76, q) * 0.5);
        } else if (cell === 5) {
          a = (1 - smooth(0.52, 0.56, Math.abs(px))) * (1 - smooth(0.7, 0.74, Math.abs(py)));
          hot = 0.15 + (Math.abs(((py * 6) % 1 + 1) % 1 - 0.5) < 0.18 && Math.abs(px) < 0.4 ? 0 : 0.5);
        } else if (cell === 6) {
          const th = Math.atan2(py, px), k = Math.PI / 3;
          const w = Math.abs(((th % k) + k) % k - k / 2);
          const sx = d * Math.cos(w), sy = d * Math.sin(w);
          let l = Math.exp(-sy * 46) * (1 - smooth(0.8, 0.9, sx));
          for (const at of [0.38, 0.62]) l = Math.max(l, Math.exp(-Math.abs(sx - at - sy * 0.6) * 44) * (1 - smooth(0.16, 0.24, sy)));
          a = clamp01(l * 1.3 + Math.exp(-d * d * 12) * 0.3);
          hot = clamp01(l);
        } else if (cell === 7) {
          a = clamp01((Math.exp(-Math.abs(py) * 60) + Math.exp(-Math.abs(py) * 16) * 0.25) * Math.pow(Math.max(0, 1 - Math.abs(px)), 2) * 1.2);
          hot = clamp01(Math.exp(-Math.abs(py) * 80) * Math.exp(-px * px * 9));
        } else if (cell === 2) {
          a = 0;
        } else {
          const th = Math.atan2(py, px);
          let ext = 0;
          for (let s = 0; s < spikes.length; s += 3) {
            let dt = Math.abs(th - spikes[s]) % (Math.PI * 2);
            if (dt > Math.PI) dt = Math.PI * 2 - dt;
            const w = spikes[s + 2] * 2.0;
            if (dt < w) ext = Math.max(ext, spikes[s + 1] * Math.pow(1 - dt / w, 1.7));
          }
          const rad = 0.36 + ext;
          a = 1 - smooth(rad - 0.035, rad + 0.015, d);
          hot = 1 - smooth(rad * 0.12, rad * 0.52, d); // small hot centre, the points stay in solid colour
        }
        const o = ((oy + y) * W + ox + x) * 4;
        data[o] = clamp01(hot) * 255;
        data[o + 1] = 0;
        data[o + 2] = 0;
        data[o + 3] = clamp01(a) * 255;
      }
    }
  }
  return dataTexture(data, W, false, HT);
}

/** Tiling noise for energy flow, flames and breakup. R coarse, G fine, B ridged. */
function noiseTexture() {
  const S = 256;
  const data = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / S, v = y / S;
      const a = fbm(u, v, 4, 5, 31), b = fbm(u, v, 8, 4, 47), c = fbm(u, v, 6, 4, 63);
      const o = (y * S + x) * 4;
      data[o] = clamp01((a - 0.5) * 2.0 + 0.5) * 255;
      data[o + 1] = clamp01((b - 0.5) * 2.0 + 0.5) * 255;
      data[o + 2] = clamp01(1 - Math.abs(c - 0.5) * 6) * 255;
      data[o + 3] = 255;
    }
  }
  return dataTexture(data, S, true);
}

export const GLYPHS = "0123456789+-!?.,%:'x/ABCDEFGHIJKLMNOPQRSTUVWXYZ\u00d7\u2605#&()=$";

/** Heavy outlined glyphs for floating numbers. Fill is white, outline black; coloured in the shader. */
function glyphAtlas() {
  const CELL = 128, COLS = 8, W = CELL * COLS;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = W;
  const ctx = canvas.getContext('2d');
  ctx.font = "900 88px 'Arial Black', 'Segoe UI Black', Impact, Arial, sans-serif";
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  const table = new Map();
  [...GLYPHS].forEach((ch, i) => {
    const col = i % COLS, row = Math.floor(i / COLS);
    const cx = col * CELL + CELL / 2, cy = row * CELL + CELL / 2 + 3;
    // drop shadow, then thick outline, then white face
    ctx.lineWidth = 19;
    ctx.strokeStyle = '#000';
    ctx.strokeText(ch, cx + 3, cy + 6);
    ctx.strokeText(ch, cx, cy);
    ctx.fillStyle = '#fff';
    ctx.fillText(ch, cx, cy);
    const adv = Math.min(0.92, (ctx.measureText(ch).width + 7) / CELL);
    table.set(ch, { u: col / COLS, v: 1 - (row + 1) / COLS, adv });
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 8;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  return { texture, table, cell: 1 / COLS };
}

export function createTextures() {
  const cloud = cloudAtlas();
  const glow = glowAtlas();
  const noise = noiseTexture();
  const glyphs = glyphAtlas();
  return {
    cloud, glow, noise, glyphs,
    dispose() {
      cloud.dispose();
      glow.dispose();
      noise.dispose();
      glyphs.texture.dispose();
    },
  };
}
