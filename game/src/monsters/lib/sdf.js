// Signed-distance "clay": smooth unions of bone-tagged primitives, polygonised once with surface nets.

const DEG = Math.PI / 180;

function rotMatrix(rx, ry, rz) {
  const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
  // R = Rx * Ry * Rz (same convention as THREE.Euler 'XYZ')
  return [
    cy * cz, -cy * sz, sy,
    cx * sz + sx * sy * cz, cx * cz - sx * sy * sz, -sx * cy,
    sx * sz - cx * sy * cz, sx * cz + cx * sy * sz, cx * cy,
  ];
}

export class Clay {
  constructor() {
    this.prims = [];
    this.subs = [];
  }

  _push(p, o) {
    p.bone = o.bone || 'hips';
    p.g = o.g || 'torso';
    p.k = o.k ?? 0.8;
    p.tag = o.tag || '';
    (o.sub ? this.subs : this.prims).push(p);
    return p;
  }

  sphere(c, r, o = {}) {
    const [cx, cy, cz] = c;
    return this._push({
      f: (x, y, z) => Math.hypot(x - cx, y - cy, z - cz) - r,
      min: [cx - r, cy - r, cz - r], max: [cx + r, cy + r, cz + r],
    }, o);
  }

  /** Round cone (tapered capsule) from a (radius ra) to b (radius rb). */
  cone(a, b, ra, rb = ra, o = {}) {
    const [ax, ay, az] = a;
    const bax = b[0] - ax, bay = b[1] - ay, baz = b[2] - az;
    const l2 = bax * bax + bay * bay + baz * baz || 1e-6;
    const rr = ra - rb, a2 = l2 - rr * rr, il2 = 1 / l2;
    return this._push({
      f: (x, y, z) => {
        const pax = x - ax, pay = y - ay, paz = z - az;
        const yy = pax * bax + pay * bay + paz * baz;
        const zz = yy - l2;
        const qx = pax * l2 - bax * yy, qy = pay * l2 - bay * yy, qz = paz * l2 - baz * yy;
        const x2 = qx * qx + qy * qy + qz * qz;
        const y2 = yy * yy * l2, z2 = zz * zz * l2;
        const k = Math.sign(rr) * rr * rr * x2;
        if (Math.sign(zz) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - rb;
        if (Math.sign(yy) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - ra;
        return (Math.sqrt(x2 * a2 * il2) + yy * rr) * il2 - ra;
      },
      min: [Math.min(ax - ra, b[0] - rb), Math.min(ay - ra, b[1] - rb), Math.min(az - ra, b[2] - rb)],
      max: [Math.max(ax + ra, b[0] + rb), Math.max(ay + ra, b[1] + rb), Math.max(az + ra, b[2] + rb)],
    }, o);
  }

  /** Ellipsoid with radii r; o.rot = [x,y,z] in degrees. */
  ellipsoid(c, r, o = {}) {
    const [cx, cy, cz] = c;
    const [rx, ry, rz] = r;
    const rot = o.rot || [0, 0, 0];
    const m = rotMatrix(rot[0] * DEG, rot[1] * DEG, rot[2] * DEG);
    const ex = Math.abs(m[0]) * rx + Math.abs(m[1]) * ry + Math.abs(m[2]) * rz;
    const ey = Math.abs(m[3]) * rx + Math.abs(m[4]) * ry + Math.abs(m[5]) * rz;
    const ez = Math.abs(m[6]) * rx + Math.abs(m[7]) * ry + Math.abs(m[8]) * rz;
    const irx = 1 / rx, iry = 1 / ry, irz = 1 / rz;
    const minr = Math.min(rx, ry, rz);
    return this._push({
      f: (x, y, z) => {
        const dx = x - cx, dy = y - cy, dz = z - cz;
        const px = m[0] * dx + m[3] * dy + m[6] * dz;
        const py = m[1] * dx + m[4] * dy + m[7] * dz;
        const pz = m[2] * dx + m[5] * dy + m[8] * dz;
        const ax = px * irx, ay = py * iry, az = pz * irz;
        const k0 = Math.sqrt(ax * ax + ay * ay + az * az);
        const bx = ax * irx, by = ay * iry, bz = az * irz;
        const k1 = Math.sqrt(bx * bx + by * by + bz * bz);
        return k1 < 1e-6 ? -minr : (k0 * (k0 - 1)) / k1;
      },
      min: [cx - ex, cy - ey, cz - ez], max: [cx + ex, cy + ey, cz + ez],
    }, o);
  }

  /** Rounded box; half extents h, corner radius cr; o.rot degrees. */
  box(c, h, cr, o = {}) {
    const [cx, cy, cz] = c;
    const rot = o.rot || [0, 0, 0];
    const m = rotMatrix(rot[0] * DEG, rot[1] * DEG, rot[2] * DEG);
    const ex = Math.abs(m[0]) * h[0] + Math.abs(m[1]) * h[1] + Math.abs(m[2]) * h[2];
    const ey = Math.abs(m[3]) * h[0] + Math.abs(m[4]) * h[1] + Math.abs(m[5]) * h[2];
    const ez = Math.abs(m[6]) * h[0] + Math.abs(m[7]) * h[1] + Math.abs(m[8]) * h[2];
    const hx = h[0] - cr, hy = h[1] - cr, hz = h[2] - cr;
    return this._push({
      f: (x, y, z) => {
        const dx = x - cx, dy = y - cy, dz = z - cz;
        const qx = Math.abs(m[0] * dx + m[3] * dy + m[6] * dz) - hx;
        const qy = Math.abs(m[1] * dx + m[4] * dy + m[7] * dz) - hy;
        const qz = Math.abs(m[2] * dx + m[5] * dy + m[8] * dz) - hz;
        const ox = qx > 0 ? qx : 0, oy = qy > 0 ? qy : 0, oz = qz > 0 ? qz : 0;
        return Math.sqrt(ox * ox + oy * oy + oz * oz) + Math.min(Math.max(qx, qy, qz), 0) - cr;
      },
      min: [cx - ex, cy - ey, cz - ez], max: [cx + ex, cy + ey, cz + ez],
    }, o);
  }

  /** Direct evaluation of the whole shape (used for fitting collars, eyes, etc). */
  eval(x, y, z) {
    let d = 1e3;
    for (const p of this.prims) {
      const e = p.f(x, y, z);
      const k = p.k;
      const h = Math.max(k - Math.abs(d - e), 0) / k;
      d = Math.min(d, e) - h * h * k * 0.25;
    }
    for (const p of this.subs) {
      const e = -p.f(x, y, z);
      const k = p.k;
      const h = Math.max(k - Math.abs(d - e), 0) / k;
      d = Math.max(d, e) + h * h * k * 0.25;
    }
    return d;
  }

  /** March from `from` along `dir` (unit) and return the distance to the outer surface. */
  raySurface(from, dir, maxT = 12) {
    let lastInside = 0;
    for (let t = 0; t <= maxT; t += 0.12) {
      if (this.eval(from[0] + dir[0] * t, from[1] + dir[1] * t, from[2] + dir[2] * t) < 0) lastInside = t;
    }
    return lastInside + 0.06;
  }

  /**
   * Polygonise. Returns { positions, normals, indices, ao } typed arrays.
   */
  polygonise(voxel) {
    const min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
    for (const p of this.prims) {
      for (let i = 0; i < 3; i++) {
        min[i] = Math.min(min[i], p.min[i]);
        max[i] = Math.max(max[i], p.max[i]);
      }
    }
    const pad = voxel * 3 + 0.3;
    for (let i = 0; i < 3; i++) { min[i] -= pad; max[i] += pad; }
    const nx = Math.ceil((max[0] - min[0]) / voxel) + 1;
    const ny = Math.ceil((max[1] - min[1]) / voxel) + 1;
    const nz = Math.ceil((max[2] - min[2]) / voxel) + 1;
    const G = new Float32Array(nx * ny * nz).fill(1e3);
    const nxy = nx * ny;

    const splat = (p, sub) => {
      const margin = Math.max(p.k, 1.6) + voxel;
      const i0 = Math.max(0, Math.floor((p.min[0] - margin - min[0]) / voxel));
      const i1 = Math.min(nx - 1, Math.ceil((p.max[0] + margin - min[0]) / voxel));
      const j0 = Math.max(0, Math.floor((p.min[1] - margin - min[1]) / voxel));
      const j1 = Math.min(ny - 1, Math.ceil((p.max[1] + margin - min[1]) / voxel));
      const k0 = Math.max(0, Math.floor((p.min[2] - margin - min[2]) / voxel));
      const k1 = Math.min(nz - 1, Math.ceil((p.max[2] + margin - min[2]) / voxel));
      const k = p.k, ik = 1 / k, f = p.f;
      for (let z = k0; z <= k1; z++) {
        const wz = min[2] + z * voxel;
        for (let y = j0; y <= j1; y++) {
          const wy = min[1] + y * voxel;
          let idx = z * nxy + y * nx + i0;
          for (let x = i0; x <= i1; x++, idx++) {
            const d = G[idx];
            let e = f(min[0] + x * voxel, wy, wz);
            if (sub) {
              e = -e;
              const diff = d - e;
              let h = k - (diff < 0 ? -diff : diff);
              h = h > 0 ? h * ik : 0;
              G[idx] = (d > e ? d : e) + h * h * k * 0.25;
            } else {
              const diff = d - e;
              let h = k - (diff < 0 ? -diff : diff);
              h = h > 0 ? h * ik : 0;
              G[idx] = (d < e ? d : e) - h * h * k * 0.25;
            }
          }
        }
      }
    };
    for (const p of this.prims) splat(p, false);
    for (const p of this.subs) splat(p, true);

    // ---- surface nets ----
    const cx = nx - 1, cy = ny - 1, cz = nz - 1;
    const cellVert = new Int32Array(cx * cy * cz).fill(-1);
    const pos = [];
    const off = [0, 1, nx, nx + 1, nxy, nxy + 1, nxy + nx, nxy + nx + 1];
    const cornerXYZ = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
    const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
    const d = new Float64Array(8);
    for (let z = 0; z < cz; z++) {
      for (let y = 0; y < cy; y++) {
        let base = z * nxy + y * nx;
        for (let x = 0; x < cx; x++, base++) {
          let mask = 0;
          for (let c = 0; c < 8; c++) {
            d[c] = G[base + off[c]];
            if (d[c] < 0) mask |= 1 << c;
          }
          if (mask === 0 || mask === 255) continue;
          let sx = 0, sy = 0, sz = 0, n = 0;
          for (let e = 0; e < 12; e++) {
            const a = edges[e][0], b = edges[e][1];
            if ((d[a] < 0) === (d[b] < 0)) continue;
            const t = d[a] / (d[a] - d[b]);
            const A = cornerXYZ[a], B = cornerXYZ[b];
            sx += A[0] + (B[0] - A[0]) * t;
            sy += A[1] + (B[1] - A[1]) * t;
            sz += A[2] + (B[2] - A[2]) * t;
            n++;
          }
          cellVert[(z * cy + y) * cx + x] = pos.length / 3;
          pos.push(min[0] + (x + sx / n) * voxel, min[1] + (y + sy / n) * voxel, min[2] + (z + sz / n) * voxel);
        }
      }
    }

    const idx = [];
    const dims = [nx, ny, nz], stride = [1, nx, nxy];
    const cellIndex = (p) => cellVert[(p[2] * cy + p[1]) * cx + p[0]];
    const p = [0, 0, 0];
    for (let a = 0; a < 3; a++) {
      const u = (a + 1) % 3, v = (a + 2) % 3;
      const limA = dims[a] - 1;
      for (p[2] = 0; p[2] < nz; p[2]++) {
        for (p[1] = 0; p[1] < ny; p[1]++) {
          for (p[0] = 0; p[0] < nx; p[0]++) {
            if (p[a] >= limA || p[u] < 1 || p[v] < 1 || p[u] >= dims[u] - 1 || p[v] >= dims[v] - 1) continue;
            const g = p[2] * nxy + p[1] * nx + p[0];
            const d0 = G[g], d1 = G[g + stride[a]];
            if ((d0 < 0) === (d1 < 0)) continue;
            const q = [p[0], p[1], p[2]];
            const c2 = cellIndex(q);
            q[u]--; const c3 = cellIndex(q);
            q[v]--; const c0 = cellIndex(q);
            q[u]++; const c1 = cellIndex(q);
            if (c0 < 0 || c1 < 0 || c2 < 0 || c3 < 0) continue;
            if (d0 < 0) idx.push(c0, c1, c2, c0, c2, c3);
            else idx.push(c0, c2, c1, c0, c3, c2);
          }
        }
      }
    }

    // ---- field sampling ----
    const sample = (x, y, z) => {
      let fx = (x - min[0]) / voxel, fy = (y - min[1]) / voxel, fz = (z - min[2]) / voxel;
      fx = fx < 0 ? 0 : fx > nx - 1.001 ? nx - 1.001 : fx;
      fy = fy < 0 ? 0 : fy > ny - 1.001 ? ny - 1.001 : fy;
      fz = fz < 0 ? 0 : fz > nz - 1.001 ? nz - 1.001 : fz;
      const ix = fx | 0, iy = fy | 0, iz = fz | 0;
      const tx = fx - ix, ty = fy - iy, tz = fz - iz;
      const b = iz * nxy + iy * nx + ix;
      const a0 = G[b] + (G[b + 1] - G[b]) * tx;
      const a1 = G[b + nx] + (G[b + nx + 1] - G[b + nx]) * tx;
      const a2 = G[b + nxy] + (G[b + nxy + 1] - G[b + nxy]) * tx;
      const a3 = G[b + nxy + nx] + (G[b + nxy + nx + 1] - G[b + nxy + nx]) * tx;
      const c0 = a0 + (a1 - a0) * ty, c1 = a2 + (a3 - a2) * ty;
      return c0 + (c1 - c0) * tz;
    };

    const nv = pos.length / 3;
    const positions = new Float32Array(pos);
    const normals = new Float32Array(nv * 3);
    const h = voxel * 0.6;
    const gradient = (i) => {
      const x = positions[i * 3], y = positions[i * 3 + 1], z = positions[i * 3 + 2];
      let gx = sample(x + h, y, z) - sample(x - h, y, z);
      let gy = sample(x, y + h, z) - sample(x, y - h, z);
      let gz = sample(x, y, z + h) - sample(x, y, z - h);
      const l = Math.hypot(gx, gy, gz) || 1;
      normals[i * 3] = gx / l; normals[i * 3 + 1] = gy / l; normals[i * 3 + 2] = gz / l;
    };

    // relax + reproject (removes surface-nets stair stepping)
    const sum = new Float32Array(nv * 3), cnt = new Uint16Array(nv);
    for (let t = 0; t < idx.length; t += 3) {
      for (let e = 0; e < 3; e++) {
        const a = idx[t + e], b = idx[t + ((e + 1) % 3)];
        sum[a * 3] += positions[b * 3]; sum[a * 3 + 1] += positions[b * 3 + 1]; sum[a * 3 + 2] += positions[b * 3 + 2]; cnt[a]++;
        sum[b * 3] += positions[a * 3]; sum[b * 3 + 1] += positions[a * 3 + 1]; sum[b * 3 + 2] += positions[a * 3 + 2]; cnt[b]++;
      }
    }
    for (let i = 0; i < nv; i++) {
      if (!cnt[i]) continue;
      for (let j = 0; j < 3; j++) positions[i * 3 + j] += (sum[i * 3 + j] / cnt[i] - positions[i * 3 + j]) * 0.6;
    }
    for (let i = 0; i < nv; i++) {
      gradient(i);
      const s = sample(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
      const c = Math.max(-voxel * 0.6, Math.min(voxel * 0.6, s));
      positions[i * 3] -= normals[i * 3] * c;
      positions[i * 3 + 1] -= normals[i * 3 + 1] * c;
      positions[i * 3 + 2] -= normals[i * 3 + 2] * c;
    }
    for (let i = 0; i < nv; i++) gradient(i);

    // ambient occlusion from the field itself
    const ao = new Float32Array(nv);
    const steps = [0.4, 0.9, 1.7, 2.6];
    const weights = [0.34, 0.3, 0.22, 0.14];
    for (let i = 0; i < nv; i++) {
      let occ = 0;
      for (let s = 0; s < steps.length; s++) {
        const r = steps[s];
        const f = sample(positions[i * 3] + normals[i * 3] * r, positions[i * 3 + 1] + normals[i * 3 + 1] * r, positions[i * 3 + 2] + normals[i * 3 + 2] * r);
        occ += weights[s] * Math.max(0, Math.min(1, (r - f) / r));
      }
      ao[i] = Math.max(0, 1 - occ * 1.05);
    }

    return { positions, normals, indices: new Uint32Array(idx), ao };
  }
}
