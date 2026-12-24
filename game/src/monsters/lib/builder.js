// Accumulates skinned, vertex-painted geometry: clay surfaces, rigid parts, tubes, sheets and fur tufts.
import * as THREE from 'three';
import { rng, smooth } from './noise.js';

const _v = new THREE.Vector3();
const _n = new THREE.Vector3();
const _m3 = new THREE.Matrix3();

export class MeshBuilder {
  constructor(boneIndex, extraName = null) {
    this.bones = boneIndex;
    this.extraName = extraName;
    this.P = []; this.N = []; this.C = []; this.S = []; this.SI = []; this.SW = []; this.I = []; this.E = [];
    // what shell fur may do here: 0 hard part, 1 coat, 2 tail, 3 ear, -1 bare but no obstacle
    this.F = []; this.furTag = 0;
  }

  get count() { return this.P.length / 3; }
  get triangles() { return this.I.length / 3; }

  bone(name) {
    const i = this.bones[name];
    if (i === undefined) throw new Error(`unknown bone ${name}`);
    return i;
  }

  /** skin: bone name, or [[name, weight], ...] */
  skinOf(skin) {
    if (typeof skin === 'string') return [this.bone(skin), 0, 0, 0, 1, 0, 0, 0];
    const out = [0, 0, 0, 0, 0, 0, 0, 0];
    let sum = 0;
    for (let i = 0; i < Math.min(4, skin.length); i++) {
      out[i] = this.bone(skin[i][0]); out[4 + i] = skin[i][1]; sum += skin[i][1];
    }
    for (let i = 0; i < 4; i++) out[4 + i] /= sum || 1;
    return out;
  }

  vert(x, y, z, nx, ny, nz, c, s, skin, e) {
    const i = this.count;
    this.P.push(x, y, z);
    this.N.push(nx, ny, nz);
    this.C.push(c.r, c.g, c.b);
    this.S.push(s[0], s[1], s[2]);
    this.F.push(this.furTag);
    this.SI.push(skin[0], skin[1], skin[2], skin[3]);
    this.SW.push(skin[4], skin[5], skin[6], skin[7]);
    if (this.extraName) this.E.push(e ? e[0] : 0, e ? e[1] : 0, e ? e[2] : 1);
    return i;
  }

  tri(a, b, c) { this.I.push(a, b, c); }

  /**
   * Add a polygonised clay surface. `skin` = { index, weight } typed arrays (4 per vertex),
   * paint(x,y,z,nx,ny,nz, color, surf) fills colour and [roughness, metalness, emissive].
   */
  addClay(mesh, skin, paint, { aoStrength = 1 } = {}) {
    const base = this.count;
    const { positions: p, normals: n, indices, ao } = mesh;
    const color = new THREE.Color();
    const surf = [0.8, 0, 0];
    const sk = [0, 0, 0, 0, 0, 0, 0, 0];
    this.furTag = 1;
    for (let i = 0; i < p.length / 3; i++) {
      surf[0] = 0.8; surf[1] = 0; surf[2] = 0;
      paint(p[i * 3], p[i * 3 + 1], p[i * 3 + 2], n[i * 3], n[i * 3 + 1], n[i * 3 + 2], color, surf);
      const a = 1 - (1 - ao[i]) * aoStrength;
      color.multiplyScalar(a);
      for (let k = 0; k < 4; k++) { sk[k] = skin.index[i * 4 + k]; sk[4 + k] = skin.weight[i * 4 + k]; }
      this.vert(p[i * 3], p[i * 3 + 1], p[i * 3 + 2], n[i * 3], n[i * 3 + 1], n[i * 3 + 2], color, surf, sk);
    }
    this.furTag = 0;
    for (let i = 0; i < indices.length; i++) this.I.push(base + indices[i]);
    return { start: base, end: this.count, triStart: this.I.length - indices.length, triEnd: this.I.length };
  }

  /** Add a three.js geometry, rigid to a bone (or weighted by skinFn), transformed by matrix. */
  addGeometry(geo, { matrix = null, bone = null, skinFn = null, color = null, colorFn = null, surf = [0.6, 0, 0], extraFn = null } = {}) {
    const g = geo;
    if (!g.attributes.normal) g.computeVertexNormals();
    const base = this.count;
    const pos = g.attributes.position, nor = g.attributes.normal;
    if (matrix) _m3.getNormalMatrix(matrix);
    const c = new THREE.Color();
    if (color !== null) c.set(color);
    const rigid = bone ? this.skinOf(bone) : null;
    const flip = matrix ? matrix.determinant() < 0 : false;
    for (let i = 0; i < pos.count; i++) {
      _v.fromBufferAttribute(pos, i);
      _n.fromBufferAttribute(nor, i);
      const lx = _v.x, ly = _v.y, lz = _v.z;
      if (matrix) { _v.applyMatrix4(matrix); _n.applyMatrix3(_m3).normalize(); }
      if (colorFn) colorFn(_v, _n, c, lx, ly, lz);
      const sk = skinFn ? this.skinOf(skinFn(_v, lx, ly, lz)) : rigid;
      this.vert(_v.x, _v.y, _v.z, _n.x, _n.y, _n.z, c, surf, sk, extraFn ? extraFn(_v, lx, ly, lz) : null);
    }
    const idx = g.index ? g.index.array : null;
    const n = idx ? idx.length : pos.count;
    for (let i = 0; i < n; i += 3) {
      const a = base + (idx ? idx[i] : i), b = base + (idx ? idx[i + 1] : i + 1), d = base + (idx ? idx[i + 2] : i + 2);
      if (flip) this.tri(a, d, b); else this.tri(a, b, d);
    }
    geo.dispose();
    return { start: base, end: this.count };
  }

  /**
   * Swept tube along points (Vector3[]). radius(t) may return a number or [rx, ry].
   * skin(t) -> bone spec. colorFn(point, t, color, angle).
   */
  addTube(points, { radius = () => 1, radial = 8, segments = 16, color = 0xffffff, colorFn = null, surf = [0.7, 0, 0], skin, capStart = true, capEnd = true, up = null, fur = 0 }) {
    const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.5);
    const c = new THREE.Color(color);
    const frames = curve.computeFrenetFrames(segments, false);
    const rows = [];
    this.furTag = fur;
    const pt = new THREE.Vector3(), side = new THREE.Vector3(), lift = new THREE.Vector3();
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      curve.getPointAt(t, pt);
      const tan = curve.getTangentAt(t);
      if (up) {
        side.crossVectors(up, tan).normalize();
        lift.crossVectors(tan, side).normalize();
      } else {
        side.copy(frames.normals[i]);
        lift.copy(frames.binormals[i]);
      }
      const r = radius(t);
      const rx = Array.isArray(r) ? r[0] : r, ry = Array.isArray(r) ? r[1] : r;
      const sk = this.skinOf(skin(t));
      const row = [];
      for (let j = 0; j < radial; j++) {
        const a = (j / radial) * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        const x = pt.x + side.x * ca * rx + lift.x * sa * ry;
        const y = pt.y + side.y * ca * rx + lift.y * sa * ry;
        const z = pt.z + side.z * ca * rx + lift.z * sa * ry;
        _n.set(0, 0, 0).addScaledVector(side, ca / (rx || 1e-3)).addScaledVector(lift, sa / (ry || 1e-3)).normalize();
        _v.set(x, y, z);
        if (colorFn) colorFn(_v, t, c, a);
        row.push(this.vert(x, y, z, _n.x, _n.y, _n.z, c, surf, sk));
      }
      rows.push(row);
    }
    for (let i = 0; i < segments; i++) {
      for (let j = 0; j < radial; j++) {
        const a = rows[i][j], b = rows[i][(j + 1) % radial], d = rows[i + 1][j], e = rows[i + 1][(j + 1) % radial];
        this.tri(a, b, e); this.tri(a, e, d);
      }
    }
    const cap = (i, row, dir) => {
      const t = i / segments;
      curve.getPointAt(t, pt);
      const tan = curve.getTangentAt(t).multiplyScalar(dir);
      const r = radius(t);
      const bulge = (Array.isArray(r) ? Math.min(r[0], r[1]) : r) * 0.6;
      _v.copy(pt).addScaledVector(tan, bulge);
      if (colorFn) colorFn(_v, t, c, 0);
      const apex = this.vert(_v.x, _v.y, _v.z, tan.x, tan.y, tan.z, c, surf, this.skinOf(skin(t)));
      for (let j = 0; j < radial; j++) {
        if (dir > 0) this.tri(row[j], row[(j + 1) % radial], apex);
        else this.tri(row[(j + 1) % radial], row[j], apex);
      }
    };
    if (capStart) cap(0, rows[0], -1);
    if (capEnd) cap(segments, rows[segments], 1);
    this.furTag = 0;
  }

  /**
   * A thin two-sided sheet (ear, fin, lid, membrane). front(u,v,out) and back(u,v,out) give points,
   * u across [0,1], v along [0,1]. Normals are computed from neighbouring samples.
   */
  addSheet({ cols = 8, rows = 10, front, back, colorFront, colorBack, surf = [0.75, 0, 0], skin, fur = [0, 0] }) {
    const sample = (fn) => {
      const grid = [];
      for (let j = 0; j <= rows; j++) {
        const row = [];
        for (let i = 0; i <= cols; i++) row.push(fn(i / cols, j / rows, new THREE.Vector3()));
        grid.push(row);
      }
      return grid;
    };
    const gf = sample(front), gb = sample(back);
    // orient so that each face's normal points away from the other one
    let facing = 0;
    const eu = new THREE.Vector3(), ev = new THREE.Vector3();
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        eu.subVectors(gf[j][i + 1], gf[j][i]);
        ev.subVectors(gf[j + 1][i], gf[j][i]);
        facing += eu.cross(ev).dot(_n.subVectors(gf[j][i], gb[j][i]));
      }
    }
    const flip = facing < 0;
    const make = (grid, colorFn, reverse) => {
      const ids = [];
      const c = new THREE.Color();
      const du = new THREE.Vector3(), dv = new THREE.Vector3();
      for (let j = 0; j <= rows; j++) {
        const row = [];
        for (let i = 0; i <= cols; i++) {
          // near a pointed tip the across-direction collapses, so borrow the row below
          const jj = j === rows ? rows - 1 : j;
          du.subVectors(grid[jj][Math.min(cols, i + 1)], grid[jj][Math.max(0, i - 1)]);
          dv.subVectors(grid[Math.min(rows, j + 1)][i], grid[Math.max(0, j - 1)][i]);
          _n.crossVectors(du, dv).normalize();
          if (reverse !== flip) _n.negate();
          const p = grid[j][i];
          colorFn(i / cols, j / rows, c, p);
          row.push(this.vert(p.x, p.y, p.z, _n.x, _n.y, _n.z, c, surf, this.skinOf(skin(i / cols, j / rows))));
        }
        ids.push(row);
      }
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const a = ids[j][i], b = ids[j][i + 1], d = ids[j + 1][i], e = ids[j + 1][i + 1];
          if (reverse !== flip) { this.tri(a, e, b); this.tri(a, d, e); } else { this.tri(a, b, e); this.tri(a, e, d); }
        }
      }
      return ids;
    };
    this.furTag = fur[0];
    const f = make(gf, colorFront, false);
    this.furTag = fur[1];
    const b = make(gb, colorBack || colorFront, true);
    this.furTag = 0;
    const stitch = (a0, a1, b0, b1) => { this.tri(a0, b0, b1); this.tri(a0, b1, a1); };
    for (let j = 0; j < rows; j++) {
      stitch(f[j][0], f[j + 1][0], b[j][0], b[j + 1][0]);
      stitch(f[j + 1][cols], f[j][cols], b[j + 1][cols], b[j][cols]);
    }
    for (let i = 0; i < cols; i++) stitch(f[0][i + 1], f[0][i], b[0][i + 1], b[0][i]);
    return { front: f, back: b };
  }

  /**
   * Scatter fur blades over triangles in [triStart, triEnd) (index offsets).
   * length(p, n) -> blade length (0 = skip); flow(p, n, out) -> preferred direction.
   */
  addTufts(range, { count = 3000, length, flow, width = 0.22, lift = 0.45, seed = 7, shade = 1.0, colorFn = null }) {
    const { triStart, triEnd } = range;
    const P = this.P, I = this.I;
    const nt = (triEnd - triStart) / 3;
    const cum = new Float32Array(nt);
    let total = 0;
    const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
    for (let t = 0; t < nt; t++) {
      const i = triStart + t * 3;
      A.fromArray(P, I[i] * 3); B.fromArray(P, I[i + 1] * 3); C.fromArray(P, I[i + 2] * 3);
      total += e1.subVectors(B, A).cross(e2.subVectors(C, A)).length() * 0.5;
      cum[t] = total;
    }
    const rand = rng(seed);
    this.furTag = -1;
    const p = new THREE.Vector3(), n = new THREE.Vector3(), dir = new THREE.Vector3(), side = new THREE.Vector3();
    const tip = new THREE.Vector3(), c = new THREE.Color(), cTip = new THREE.Color();
    const stride = total / count;
    let t = 0;
    for (let s = 0; s < count; s++) {
      const target = (s + rand()) * stride;
      while (t < nt - 1 && cum[t] < target) t++;
      const i = triStart + t * 3;
      let r1 = rand(), r2 = rand();
      if (r1 + r2 > 1) { r1 = 1 - r1; r2 = 1 - r2; }
      const r0 = 1 - r1 - r2;
      const ia = I[i], ib = I[i + 1], ic = I[i + 2];
      p.set(0, 0, 0).addScaledVector(A.fromArray(P, ia * 3), r0).addScaledVector(B.fromArray(P, ib * 3), r1).addScaledVector(C.fromArray(P, ic * 3), r2);
      n.set(0, 0, 0).addScaledVector(A.fromArray(this.N, ia * 3), r0).addScaledVector(B.fromArray(this.N, ib * 3), r1).addScaledVector(C.fromArray(this.N, ic * 3), r2).normalize();
      const L = length(p, n) * (0.7 + rand() * 0.65);
      if (L <= 0.03) continue;
      flow(p, n, dir);
      dir.addScaledVector(n, -dir.dot(n));
      if (dir.lengthSq() < 1e-4) dir.set(0, -1, 0).addScaledVector(n, n.y);
      dir.normalize();
      dir.x += (rand() - 0.5) * 0.45; dir.y += (rand() - 0.5) * 0.45; dir.z += (rand() - 0.5) * 0.45;
      dir.normalize();
      side.crossVectors(n, dir).normalize();
      tip.copy(p).addScaledVector(dir, L * (1 - lift * 0.4)).addScaledVector(n, L * lift);
      const vi = r0 >= r1 && r0 >= r2 ? ia : r1 >= r2 ? ib : ic;
      c.fromArray(this.C, vi * 3).multiplyScalar(shade * (0.9 + rand() * 0.2));
      cTip.copy(c);
      if (colorFn) colorFn(p, c, cTip);
      else cTip.multiplyScalar(1.18);
      const surf = [this.S[vi * 3], this.S[vi * 3 + 1], this.S[vi * 3 + 2]];
      const sk = [this.SI[vi * 4], this.SI[vi * 4 + 1], this.SI[vi * 4 + 2], this.SI[vi * 4 + 3], this.SW[vi * 4], this.SW[vi * 4 + 1], this.SW[vi * 4 + 2], this.SW[vi * 4 + 3]];
      const w = width * (0.75 + rand() * 0.5);
      p.addScaledVector(n, -0.04);
      const nn = _n.copy(n).addScaledVector(dir, 0.15).normalize();
      const a = this.vert(p.x + side.x * w, p.y + side.y * w, p.z + side.z * w, n.x, n.y, n.z, c, surf, sk);
      const b = this.vert(p.x - side.x * w, p.y - side.y * w, p.z - side.z * w, n.x, n.y, n.z, c, surf, sk);
      const d = this.vert(tip.x, tip.y, tip.z, nn.x, nn.y, nn.z, cTip, surf, sk);
      this.tri(a, b, d);
    }
    this.furTag = 0;
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
    g.setAttribute('aSurf', new THREE.Float32BufferAttribute(this.S, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.SI, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.SW, 4));
    if (this.extraName) g.setAttribute(this.extraName, new THREE.Float32BufferAttribute(this.E, 3));
    g.setIndex(this.I);
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

/**
 * Skin weights for a clay surface: distance to each bone's primitives, limited across limb groups to
 * the neighbourhood of the joint that connects them, then smoothed over the mesh.
 */
export function skinClay(mesh, clay, boneIndex, { soft = 0.5, joints = {}, iterations = 2 } = {}) {
  const { positions: P, indices } = mesh;
  const nv = P.length / 3;
  const used = [];
  const slotOf = new Map();
  const groupOfSlot = [];
  for (const p of clay.prims) {
    if (!slotOf.has(p.bone)) {
      slotOf.set(p.bone, used.length);
      used.push(boneIndex[p.bone]);
      if (boneIndex[p.bone] === undefined) throw new Error(`clay uses unknown bone ${p.bone}`);
      groupOfSlot.push(p.g);
    }
    p.slot = slotOf.get(p.bone);
  }
  const nb = used.length;
  let W = new Float32Array(nv * nb);
  const D = new Float32Array(nb);
  for (let i = 0; i < nv; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    D.fill(1e3);
    let best = 1e3, vg = 'torso';
    for (const p of clay.prims) {
      if (x < p.min[0] - 3 || x > p.max[0] + 3 || y < p.min[1] - 3 || y > p.max[1] + 3 || z < p.min[2] - 3 || z > p.max[2] + 3) continue;
      const d = p.f(x, y, z);
      if (d < D[p.slot]) D[p.slot] = d;
      if (d < best) { best = d; vg = p.g; }
    }
    let sum = 0;
    for (let b = 0; b < nb; b++) {
      if (D[b] > 900) continue;
      let w = Math.exp(-(D[b] - best) / soft);
      const bg = groupOfSlot[b];
      if (bg !== vg) {
        if (bg !== 'torso' && vg !== 'torso') w = 0;
        else {
          const j = joints[bg === 'torso' ? vg : bg];
          if (j) w *= smooth(j[1], j[1] * 0.4, Math.hypot(x - j[0][0], y - j[0][1], z - j[0][2]));
        }
      }
      W[i * nb + b] = w;
      sum += w;
    }
    if (sum > 0) for (let b = 0; b < nb; b++) W[i * nb + b] /= sum;
    else W[i * nb] = 1;
  }

  for (let it = 0; it < iterations; it++) {
    const acc = new Float32Array(nv * nb);
    const cnt = new Float32Array(nv);
    for (let t = 0; t < indices.length; t += 3) {
      for (let e = 0; e < 3; e++) {
        const a = indices[t + e], b = indices[t + ((e + 1) % 3)];
        for (let k = 0; k < nb; k++) { acc[a * nb + k] += W[b * nb + k]; acc[b * nb + k] += W[a * nb + k]; }
        cnt[a]++; cnt[b]++;
      }
    }
    for (let i = 0; i < nv; i++) {
      if (!cnt[i]) continue;
      for (let k = 0; k < nb; k++) acc[i * nb + k] = 0.4 * W[i * nb + k] + 0.6 * (acc[i * nb + k] / cnt[i]);
    }
    W = acc;
  }

  const index = new Uint16Array(nv * 4), weight = new Float32Array(nv * 4);
  for (let i = 0; i < nv; i++) {
    let s = 0;
    for (let k = 0; k < 4; k++) {
      let bi = -1, bv = 0;
      for (let b = 0; b < nb; b++) if (W[i * nb + b] > bv) { bv = W[i * nb + b]; bi = b; }
      if (bi < 0) break;
      index[i * 4 + k] = used[bi]; weight[i * 4 + k] = bv; s += bv;
      W[i * nb + bi] = 0;
    }
    for (let k = 0; k < 4; k++) weight[i * 4 + k] /= s || 1;
  }
  return { index, weight };
}

/** Transform helper: position, euler degrees, scale. */
export function xf(pos, rot = [0, 0, 0], scale = [1, 1, 1]) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0] * Math.PI / 180, rot[1] * Math.PI / 180, rot[2] * Math.PI / 180));
  return m.compose(new THREE.Vector3(...pos), q, new THREE.Vector3(...(Array.isArray(scale) ? scale : [scale, scale, scale])));
}

/** Matrix that points a geometry's +Y axis along `dir` at `pos`. */
export function along(pos, dir, scale = [1, 1, 1]) {
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...dir).normalize());
  return new THREE.Matrix4().compose(new THREE.Vector3(...pos), q, new THREE.Vector3(...scale));
}
