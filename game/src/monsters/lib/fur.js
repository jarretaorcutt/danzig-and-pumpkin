// Shell fur: the clay body drawn again as a stack of thin layers pushed out along the normal. A small tiling 3D
// texture of strand cones, sampled in bind-pose space, says which layers each strand still reaches.
import * as THREE from 'three';
import { rng, smooth } from './noise.js';

export const FUR_SHELLS = { high: 14, medium: 7, low: 0 };

let strands = null;
/** R = strand height at this point (a cone per jittered cell), G = a random shade per strand. Tiles; built once. */
export function strandTexture() {
  if (strands) return strands;
  const N = 64, CELLS = 16, S = N / CELLS;
  const rand = rng(1234), jit = new Float32Array(CELLS ** 3 * 5);
  for (let i = 0; i < jit.length; i++) jit[i] = rand();
  const data = new Uint8Array(N * N * N * 2);
  const wrap = (v) => (v + CELLS) % CELLS;
  for (let z = 0, o = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, o += 2) {
    const px = (x + 0.5) / S, py = (y + 0.5) / S, pz = (z + 0.5) / S;
    // the 8 nearest cells are enough with this much jitter
    const ix = Math.floor(px - 0.5), iy = Math.floor(py - 0.5), iz = Math.floor(pz - 0.5);
    let best = 0, id = 0.5;
    for (let k = 0; k < 8; k++) {
      const cx = ix + (k & 1), cy = iy + ((k >> 1) & 1), cz = iz + (k >> 2);
      const j = (wrap(cx) + CELLS * (wrap(cy) + CELLS * wrap(cz))) * 5;
      const d = Math.hypot(cx + 0.2 + jit[j] * 0.6 - px, cy + 0.2 + jit[j + 1] * 0.6 - py, cz + 0.2 + jit[j + 2] * 0.6 - pz);
      const v = (1 - d / 0.92) * (0.72 + 0.5 * jit[j + 3]);
      if (v > best) { best = v; id = jit[j + 4]; }
    }
    data[o] = Math.min(255, best * 300); data[o + 1] = id * 255;
  }
  strands = new THREE.Data3DTexture(data, N, N, N);
  strands.format = THREE.RGFormat;
  strands.type = THREE.UnsignedByteType;
  strands.wrapS = strands.wrapT = strands.wrapR = THREE.RepeatWrapping;
  strands.minFilter = THREE.LinearMipmapLinearFilter;
  strands.magFilter = THREE.LinearFilter;
  strands.generateMipmaps = true;
  strands.unpackAlignment = 1;
  strands.needsUpdate = true;
  return strands;
}

/**
 * Instanced shell geometry that shares every buffer of the body and adds aFur = [comb direction, length].
 * species.fur: { length, body(x, y, z) -> scale, face: scale at the muzzle, paw, minRough }
 */
export function buildShells(species, builder, body, shells) {
  const f = species.fur;
  if (!f || !shells) return null;
  const { P, N, S, F, I } = builder, nv = F.length;
  const bones = {};
  for (const [name, , pos] of species.skeleton) bones[name] = pos;
  const eyes = ['eyeL', 'eyeR'].map((n) => bones[n]).filter(Boolean);
  const mouth = species.sockets.mouth[1], neckY = bones.head[1] - 0.6, minRough = f.minRough ?? 0.45;
  const tail = [];
  for (let i = 0; bones['tail' + i]; i++) tail.push(bones['tail' + i]);
  const footY = bones.ftL ? bones.ftL[1] + 1.2 : 0, hand = bones.haL;

  // hard parts (nose, collar, claws, eyes, lids) in a coarse grid: fur gets out of their way
  const grid = new Map(), key = (x, y, z) => (Math.floor(x) + 64) + 256 * (Math.floor(y) + 64) + 65536 * (Math.floor(z) + 64);
  for (let i = 0; i < nv; i++) if (F[i] === 0 && S[i * 3 + 2] <= 0.05) {
    const k = key(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
    const cell = grid.get(k);
    if (cell) cell.push(i); else grid.set(k, [i]);
  }
  const clear = (x, y, z) => {
    let d2 = 1;
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) {
      const cell = grid.get(key(x + a, y + b, z + c));
      if (cell) for (const i of cell) { const u = P[i * 3] - x, v = P[i * 3 + 1] - y, w = P[i * 3 + 2] - z, q = u * u + v * v + w * w; if (q < d2) d2 = q; }
    }
    return Math.sqrt(d2);
  };

  const A = new Float32Array(nv * 4);
  for (let i = 0; i < nv; i++) {
    if (F[i] <= 0) continue;
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2];
    let L = 0, cx = x * 0.09, cy = -1, cz = z > 1.2 ? 0.1 : -0.45;
    if (S[i * 3] >= minRough) {
      L = f.length * (f.body ? f.body(x, y, z) : 1);
      const head = y > neckY && F[i] < 2;
      if (head) {
        // short on the muzzle and round the eyes, combed away from the nose
        const dm = Math.hypot(x - mouth[0], y - mouth[1] - 0.6, z - mouth[2]);
        L *= (f.face ?? 0.3) + (1 - (f.face ?? 0.3)) * smooth(2.2, 5.4, dm);
        L *= f.head ?? 0.8;
        for (const e of eyes) L *= 0.12 + 0.88 * smooth(0.8, 2.3, Math.hypot(x - e[0], y - e[1], z - e[2] - 0.4));
        const k = 1 / (dm || 1), down = smooth(1.5, 5, dm) * 0.55;
        cx = (x - mouth[0]) * k; cy = (y - mouth[1]) * k * 0.55 - down; cz = (z - mouth[2]) * k - 0.7;
      } else if (F[i] === 2) {
        let bi = 0, bd = 1e9;
        for (let t = 0; t < tail.length; t++) { const d = (tail[t][0] - x) ** 2 + (tail[t][1] - y) ** 2 + (tail[t][2] - z) ** 2; if (d < bd) { bd = d; bi = t; } }
        const a = tail[Math.max(0, bi - 1)], b = tail[Math.min(tail.length - 1, bi + 1)], k = 1 / (Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1);
        cx = (b[0] - a[0]) * k; cy = (b[1] - a[1]) * k - 0.35; cz = (b[2] - a[2]) * k;
        L *= f.tail ?? 1.2;
      } else if (y < footY || (hand && y < hand[1] + 0.6 && Math.abs(x) > hand[0] - 1.8 && z > 0)) {
        L *= f.paw ?? 0.5; cz = 0.7; cy = -0.6;
      }
      if (F[i] === 3) L *= f.ear ?? 0.4;
      else {
        const c = clear(x, y, z);
        if (c < 1) L *= smooth(0.12, 1, c);
      }
    }
    const d = cx * nx + cy * ny + cz * nz;
    cx -= nx * d; cy -= ny * d; cz -= nz * d;
    const l = Math.hypot(cx, cy, cz);
    if (l > 1e-3) { cx /= l; cy /= l; cz /= l; } else { cx = cy = cz = 0; }
    A[i * 4] = cx; A[i * 4 + 1] = cy; A[i * 4 + 2] = cz; A[i * 4 + 3] = L < 0.015 ? 0 : L;
  }
  const idx = [];
  for (let t = 0; t < I.length; t += 3) if (A[I[t] * 4 + 3] + A[I[t + 1] * 4 + 3] + A[I[t + 2] * 4 + 3] > 0.03 && F[I[t]] > 0) idx.push(I[t], I[t + 1], I[t + 2]);
  const g = new THREE.InstancedBufferGeometry();
  for (const n of ['position', 'normal', 'color', 'aSurf', 'skinIndex', 'skinWeight']) g.setAttribute(n, body.attributes[n]);
  g.setAttribute('aFur', new THREE.BufferAttribute(A, 4));
  g.setIndex(idx);
  g.instanceCount = shells;
  g.boundingSphere = body.boundingSphere;
  g.boundingBox = body.boundingBox;
  g.userData.shells = shells;
  return g;
}
