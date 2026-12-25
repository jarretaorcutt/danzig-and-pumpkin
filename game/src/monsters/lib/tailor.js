// Fits clothes to a monster. Everything is measured on the finished body: garments are cut out of its own surface and
// pushed out a little, so they bend exactly as the body does; rings and hats find the surface with rays.
import * as THREE from 'three';
import { MeshBuilder } from './builder.js';
import { clamp, lerp, smooth } from './noise.js';

const FAR = 1e3;
const GROUPS = { arm: /^(ua|fa|ha|cl)[LR]/, leg: /^(th|sh|mt|ft)[LR]/, tail: /^tail/, head: /^(head|jaw|tongue|ear|lid)/, neck: /^neck/, ear: /^ear/ };
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _n = new THREE.Vector3(), _hit = new THREE.Vector3();
const _color = new THREE.Color();

export class Tailor extends MeshBuilder {
  constructor(species, geo) {
    const names = species.skeleton.map((b) => b[0]);
    super(Object.fromEntries(names.map((n, i) => [n, i])));
    this.species = species;
    this.at = Object.fromEntries(species.skeleton.map((b) => [b[0], b[2]]));
    const a = geo.body.attributes;
    this.body = { P: a.position.array, N: a.normal.array, SI: a.skinIndex.array, SW: a.skinWeight.array, C: a.color.array, S: a.aSurf.array, I: geo.body.index.array, tag: geo.tags };
    this.count0 = geo.tags.length;
    this.weights = {};
    for (const g in GROUPS) {
      const on = names.map((n) => GROUPS[g].test(n)), w = new Float32Array(this.count0);
      for (let i = 0; i < w.length; i++) for (let k = 0; k < 4; k++) if (on[this.body.SI[i * 4 + k]]) w[i] += this.body.SW[i * 4 + k];
      this.weights[g] = w;
    }
    this.rise = 0; // how far the neckline climbs at the sides to clear the shoulders
    this.hide = new Uint8Array(this.count0); // body vertices the clothes cover
    this.trimFur = new Float32Array(this.count0).fill(1); // how much of the coat stays
    this.paint = null; // { color, surf } when the costume repaints the body
    this.K = []; this.W = []; // aPrint, aFlap
    this.ink = null; // [layer, repeats per unit]; or [layer, 0] with uv set
    this.uv = null;
    this.flap = 0; // number or (x, y, z) => number: how much a vertex swings
    this.sets = {};
    this._v = { i: 0 };
  }

  vert(x, y, z, ...rest) {
    const i = super.vert(x, y, z, ...rest);
    const uv = this.uv ? this.uv(x, y, z) : null;
    this.K.push(this.ink ? this.ink[0] : 0, uv ? 0 : this.ink ? this.ink[1] : 1, uv ? uv[0] : 0, uv ? uv[1] : 0);
    this.W.push(typeof this.flap === 'function' ? this.flap(x, y, z) : this.flap);
    return i;
  }

  /** Bone name, [[name, weight], ...] or ready-made weights from skinAt(). */
  skinOf(skin) { return typeof skin !== 'string' && skin.length === 8 && !Array.isArray(skin[0]) ? skin : super.skinOf(skin); }

  /** Everything made inside `fn` gets this print and swing. */
  with({ ink = this.ink, uv = this.uv, flap = this.flap }, fn) {
    const old = [this.ink, this.uv, this.flap];
    this.ink = ink; this.uv = uv; this.flap = flap;
    const out = fn();
    [this.ink, this.uv, this.flap] = old;
    return out;
  }

  /** One body vertex: position, normal, weights per body part, and `s` = distance down the arm from the shoulder. */
  read(i) {
    const v = this._v, { P, N } = this.body, w = this.weights;
    v.i = i;
    v.x = P[i * 3]; v.y = P[i * 3 + 1]; v.z = P[i * 3 + 2];
    v.nx = N[i * 3]; v.ny = N[i * 3 + 1]; v.nz = N[i * 3 + 2];
    v.arm = w.arm[i]; v.leg = w.leg[i]; v.tail = w.tail[i]; v.head = w.head[i]; v.neck = w.neck[i]; v.ear = w.ear[i];
    v.s = v.arm > 0.02 ? this.armLength(v) : 0;
    return v;
  }

  armLength(v) {
    const at = this.at;
    if (!at.uaL || !at.haL) return 0;
    const x = Math.abs(v.x);
    let best = 1e9, s = 0, sum = 0;
    for (const [a, b] of [[at.uaL, at.faL], [at.faL, at.haL]]) {
      const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz);
      let t = ((x - a[0]) * dx + (v.y - a[1]) * dy + (v.z - a[2]) * dz) / (l * l);
      t = Math.max(a === at.uaL ? -1 : 0, Math.min(b === at.haL ? 2 : 1, t));
      const d = Math.hypot(x - a[0] - dx * t, v.y - a[1] - dy * t, v.z - a[2] - dz * t);
      if (d < best) { best = d; s = sum + t * l; }
      sum += l;
    }
    return s;
  }

  // ---------------------------------------------------------------- rays

  /** Triangles of one part of the body as a flat list: 'torso', 'head', 'neck', 'solid' (clay), 'hard', 'all' */
  set(name) {
    if (this.sets[name]) return this.sets[name];
    const { I, tag } = this.body, w = this.weights, out = [];
    const ok = {
      torso: (i) => tag[i] === 1 && w.arm[i] < 0.5 && w.leg[i] < 0.5 && w.head[i] < 0.5,
      head: (i) => tag[i] === 1 && w.head[i] > 0.4,
      neck: (i) => tag[i] === 1 && w.arm[i] < 0.6 && w.leg[i] < 0.5 && w.head[i] < 0.5,
      solid: (i) => tag[i] === 1,
      body: (i) => tag[i] === 1 && w.head[i] < 0.2,
      over: (i) => tag[i] > 0 && w.arm[i] < 0.5 && w.leg[i] < 0.5 && w.head[i] < 0.5,
      hard: (i) => tag[i] === 0,
      hardTorso: (i) => tag[i] === 0 && w.arm[i] < 0.5 && w.leg[i] < 0.5 && w.tail[i] < 0.5 && w.head[i] < 0.5,
      all: (i) => tag[i] >= 0,
    }[name];
    for (let t = 0; t < I.length; t += 3) if (ok(I[t]) && ok(I[t + 1]) && ok(I[t + 2])) out.push(I[t], I[t + 1], I[t + 2]);
    return (this.sets[name] = out);
  }

  /** First surface met from `from` along `dir`. { p, n, i: nearest vertex } or null */
  ray(from, dir, set = 'torso', reach = FAR) {
    const { P, N } = this.body, T = this.set(set);
    const [ox, oy, oz] = from, l = Math.hypot(...dir), dx = dir[0] / l, dy = dir[1] / l, dz = dir[2] / l;
    let best = reach, at = -1, bu = 0, bv = 0;
    for (let t = 0; t < T.length; t += 3) {
      const a = T[t] * 3, b = T[t + 1] * 3, c = T[t + 2] * 3;
      const e1x = P[b] - P[a], e1y = P[b + 1] - P[a + 1], e1z = P[b + 2] - P[a + 2], e2x = P[c] - P[a], e2y = P[c + 1] - P[a + 1], e2z = P[c + 2] - P[a + 2];
      const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz;
      if (det > -1e-9 && det < 1e-9) continue;
      const tx = ox - P[a], ty = oy - P[a + 1], tz = oz - P[a + 2], u = (tx * px + ty * py + tz * pz) / det;
      if (u < -1e-5 || u > 1.00001) continue;
      const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (dx * qx + dy * qy + dz * qz) / det;
      if (v < -1e-5 || u + v > 1.00001) continue;
      const d = (e2x * qx + e2y * qy + e2z * qz) / det;
      if (d > 0 && d < best) { best = d; at = t; bu = u; bv = v; }
    }
    if (at < 0) return null;
    const ia = T[at], ib = T[at + 1], ic = T[at + 2], w0 = 1 - bu - bv, n = [0, 0, 0];
    for (let k = 0; k < 3; k++) n[k] = N[ia * 3 + k] * w0 + N[ib * 3 + k] * bu + N[ic * 3 + k] * bv;
    const nl = Math.hypot(...n) || 1;
    return { p: [ox + dx * best, oy + dy * best, oz + dz * best], n: n.map((q) => q / nl), i: w0 >= bu && w0 >= bv ? ia : bu >= bv ? ib : ic };
  }

  front(x, y, set = 'torso') { return this.ray([x, y, 40], [0, 0, -1], set); }
  back(x, y, set = 'torso') { return this.ray([x, y, -40], [0, 0, 1], set); }
  top(x, z, set = 'head') { return this.ray([x, 60, z], [0, -1, 0], set); }

  /** Skin weights of a body vertex, in the form vert() takes. */
  skinAt(i) {
    const { SI, SW } = this.body, k = i * 4;
    return [SI[k], SI[k + 1], SI[k + 2], SI[k + 3], SW[k], SW[k + 1], SW[k + 2], SW[k + 3]];
  }

  /**
   * Points right round the body where a tilted plane cuts it; angle 0 is the front, tilt in degrees lowers the front and
   * roll the monster's left. A neck ring climbs over the shoulders at the sides, by this.rise.
   * Each: { p, n (outward in the plane), a, skin }, plus ring.up.
   */
  ring({ y, z = 0, tilt = 0, roll = 0, count = 40, set = 'neck', ease = 2, rise = set === 'neck' || set === 'over' ? this.rise : 0 }) {
    const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt * Math.PI / 180, 0, -roll * Math.PI / 180)), out = [];
    for (let j = 0; j < count; j++) {
      const a = (j / count) * Math.PI * 2, d = _n.set(Math.sin(a), 0, Math.cos(a)).applyQuaternion(turn).toArray(), lift = rise * Math.sin(a) ** 2, y1 = y + lift;
      const h = this.ray([d[0] * 14, y1 + d[1] * 14, z + d[2] * 14], d.map((q) => -q), set, 14);
      out.push({ a, n: d, lift, r: h ? 14 - Math.hypot(d[0] * 14 - h.p[0], y1 + d[1] * 14 - h.p[1], z + d[2] * 14 - h.p[2]) : 0, skin: h ? this.skinAt(h.i) : null });
    }
    // no holes, no steps
    for (let k = 0; k < count; k++) if (!out[k].skin) { let q = 1; while (q < count && !out[(k + q) % count].skin) q++; const o = out[(k + q) % count]; if (o.skin) { out[k].r = o.r; out[k].skin = o.skin; } else { out[k].r = 2; out[k].skin = this.skinOf('chest'); } }
    for (let e = 0; e < ease; e++) { const r = out.map((o) => o.r); out.forEach((o, k) => { o.r = Math.max(r[k] * 0.5 + (r[(k + 1) % count] + r[(k + count - 1) % count]) * 0.25, r[k] - 0.02); }); }
    for (const o of out) o.p = [o.n[0] * o.r, y + o.lift + o.n[1] * o.r, z + o.n[2] * o.r];
    out.up = _n.set(0, 1, 0).applyQuaternion(turn).toArray();
    out.mid = [0, y, z];
    out.head = set === 'head';
    return out;
  }

  /** The ring at any angle: { p, n, skin } */
  ringAt(ring, a) {
    const n = ring.length, f = ((a * n / (Math.PI * 2)) % n + n) % n, i = Math.floor(f), t = f - i, A = ring[i], B = ring[(i + 1) % n];
    return { p: A.p.map((q, k) => q + (B.p[k] - q) * t), n: A.n.map((q, k) => q + (B.n[k] - q) * t), skin: (t < 0.5 ? A : B).skin };
  }

  /**
   * Sweep a cross-section round a ring. section: closed list of [out, up], or (angle) => list of the same length.
   * from/to: angles for an open strip (radians, may be negative); color: hex or (angle, k, color).
   */
  wrap(ring, { section, color = 0xffffff, surf = [0.8, 0, 0], from = null, to = null, bone = null }) {
    const n = ring.length, up = ring.up, open = from !== null, step = (Math.PI * 2) / n;
    const count = open ? Math.max(2, Math.round((to - from) / step)) : n, rows = [];
    const rigid = bone ? this.skinOf(bone) : null;
    for (let j = 0; j <= (open ? count : count - 1); j++) {
      const a = open ? from + (to - from) * (j / count) : j * step, o = this.ringAt(ring, a), sec = typeof section === 'function' ? section(a) : section;
      const pts = sec.map(([d, h]) => [0, 1, 2].map((k) => o.p[k] + o.n[k] * d + up[k] * h));
      const row = [];
      let area = 0;
      for (let k = 0; k < sec.length; k++) { const q = sec[(k + 1) % sec.length]; area += sec[k][0] * q[1] - q[0] * sec[k][1]; }
      for (let k = 0; k < sec.length; k++) {
        const p0 = sec[(k + sec.length - 1) % sec.length], p1 = sec[(k + 1) % sec.length];
        let nd = p1[1] - p0[1], nh = -(p1[0] - p0[0]);
        if (area < 0) { nd = -nd; nh = -nh; }
        const l = Math.hypot(nd, nh) || 1;
        _n.set(...[0, 1, 2].map((q) => o.n[q] * nd / l + up[q] * nh / l)).normalize();
        if (typeof color === 'function') color(a, k, _color); else _color.set(color);
        row.push(this.vert(...pts[k], _n.x, _n.y, _n.z, _color, surf, rigid || o.skin));
      }
      rows.push(row);
    }
    this.press(ring, section, from, to);
    const m = rows[0].length, last = open ? rows.length - 1 : rows.length;
    for (let j = 0; j < last; j++) for (let k = 0; k < m; k++) {
      const A = rows[j], B = rows[(j + 1) % rows.length], q = (k + 1) % m;
      this.tri(A[k], B[k], B[q]); this.tri(A[k], B[q], A[q]);
    }
    if (open) for (const r of [rows[0], rows[rows.length - 1]]) for (let k = 1; k < m - 1; k++) this.tri(r[0], r[k], r[k + 1]);
  }

  /** The coat lies flat under a band, so that it is not lost in long fur. */
  press(ring, section, from, to, extra = 0.25) {
    const { up, mid, head } = ring, n = ring.length;
    let lo = 1e9, hi = -1e9;
    for (const a of [0, 1.5, 3.1, 4.6]) for (const [, h] of typeof section === 'function' ? section(from === null ? a : from + (to - from) * a / 4.6) : section) { lo = Math.min(lo, h); hi = Math.max(hi, h); }
    this.cover((v) => {
      if (head ? v.head < 0.4 : v.head > 0.6 || v.arm > 0.7) return -9;
      const x = v.x, y = v.y - mid[1], z = v.z - mid[2];
      let h = x * up[0] + y * up[1] + z * up[2];
      if (h < lo - 1 || h > hi + 4) return -9;
      let a = Math.atan2(x, z);
      if (from !== null) { if (a < from) a += Math.PI * 2; if (a > to) return -9; }
      const q = ring[Math.round(((a / (Math.PI * 2)) % 1 + 1) * n) % n];
      h -= q.lift;
      return Math.hypot(x, y, z) > q.r + 1.2 ? -9 : Math.min(h - lo, hi - h) + extra;
    });
  }

  // ---------------------------------------------------------------- cloth

  /**
   * Cut a piece of cloth out of the clay. inside(v) > 0 is cloth, in units of about the distance to the edge.
   * pad: number or (v) => distance from the skin; color: hex or (v, color); trim: { r, color, surf } = a cord along
   * the edges. The skin well inside is dropped, so it can never show through.
   */
  shell({ inside, pad = 0.3, color = 0xffffff, surf = [0.85, 0, 0], trim = null, cull = true, round = typeof pad === 'function' }) {
    const { P, N, I, tag } = this.body, nv = this.count0, D = new Float32Array(nv).fill(-9);
    for (let i = 0; i < nv; i++) if ((tag[i] === 1 || tag[i] === -1) && this.weights.ear[i] < 0.3) D[i] = inside(this.read(i));
    if (cull) this.under(D);
    const map = new Int32Array(nv).fill(-1), cuts = new Map(), skins = new Map(), inner = [], first = this.count, firstI = this.I.length;
    const make = (v, skin) => {
      const p = typeof pad === 'function' ? pad(v) : pad;
      if (typeof color === 'function') color(v, _color.setHex(0xffffff)); else _color.set(color);
      const id = this.vert(v.x + v.nx * p, v.y + v.ny * p, v.z + v.nz * p, v.nx, v.ny, v.nz, _color, surf, skin);
      inner[id - first] = [v.x - v.nx * 0.08, v.y - v.ny * 0.08, v.z - v.nz * 0.08, v.nx, v.ny, v.nz];
      return id;
    };
    const whole = (i) => { if (map[i] < 0) map[i] = make(this.read(i), this.skinAt(i)); return map[i]; };
    const cut = (i, j) => {
      const key = i < j ? i * nv + j : j * nv + i;
      let id = cuts.get(key);
      if (id !== undefined) return id;
      if (i > j) [i, j] = [j, i];
      const t = clamp(D[i] / (D[i] - D[j]), 0.02, 0.98), u = this.read(i), A = { ...u }, B = this.read(j);
      for (const k in A) A[k] += (B[k] - A[k]) * t;
      const l = Math.hypot(A.nx, A.ny, A.nz) || 1;
      A.nx /= l; A.ny /= l; A.nz /= l; A.i = t < 0.5 ? i : j;
      id = make(A, mixSkin(this.skinAt(i), this.skinAt(j), t));
      cuts.set(key, id);
      skins.set(id, 1);
      return id;
    };
    const poly = [];
    for (let t = 0; t < I.length; t += 3) {
      const q = [I[t], I[t + 1], I[t + 2]];
      if (tag[q[0]] !== 1 || (D[q[0]] <= 0 && D[q[1]] <= 0 && D[q[2]] <= 0)) continue;
      poly.length = 0;
      for (let k = 0; k < 3; k++) {
        const a = q[k], b = q[(k + 1) % 3];
        if (D[a] > 0) poly.push(whole(a));
        if ((D[a] > 0) !== (D[b] > 0)) poly.push(cut(a, b));
      }
      for (let k = 1; k < poly.length - 1; k++) this.tri(poly[0], poly[k], poly[k + 1]);
    }
    if (this.I.length === firstI) return [];
    if (round) this.smoothNormals(first, firstI);
    // the open edges, joined into loops
    const edges = new Map();
    for (let t = firstI; t < this.I.length; t += 3) for (let k = 0; k < 3; k++) {
      const a = this.I[t + k], b = this.I[t + ((k + 1) % 3)];
      if (skins.has(a) && skins.has(b) && !edges.delete(`${b}|${a}`)) edges.set(`${a}|${b}`, [a, b]);
    }
    const next = new Map();
    for (const [a, b] of edges.values()) next.set(a, b);
    const loops = [];
    while (next.size) {
      const start = next.keys().next().value, loop = [start];
      let k = next.get(start);
      next.delete(start);
      while (k !== undefined && k !== start) { loop.push(k); const m = next.get(k); next.delete(k); k = m; }
      if (loop.length > 5) loops.push({ ids: loop, closed: k === start });
    }
    // turn the edge in to the skin
    for (const { ids, closed } of loops) {
      const back = ids.map((id) => {
        const q = inner[id - first], sk = this.skinFrom(id);
        _color.setRGB(this.C[id * 3] * 0.6, this.C[id * 3 + 1] * 0.6, this.C[id * 3 + 2] * 0.6);
        return this.vert(q[0], q[1], q[2], this.N[id * 3], this.N[id * 3 + 1], this.N[id * 3 + 2], _color, surf, sk);
      });
      for (let k = 0; k < ids.length - (closed ? 0 : 1); k++) {
        const m = (k + 1) % ids.length;
        this.tri(ids[k], back[k], back[m]); this.tri(ids[k], back[m], ids[m]);
      }
      if (trim) this.cord(ids, closed, trim);
    }
    return loops;
  }

  skinFrom(id) { const a = id * 4; return [this.SI[a], this.SI[a + 1], this.SI[a + 2], this.SI[a + 3], this.SW[a], this.SW[a + 1], this.SW[a + 2], this.SW[a + 3]]; }

  /** A smooth cord through vertices already made. */
  cord(ids, closed, opts) {
    this.strap(ids.map((id) => ({ p: this.P.slice(id * 3, id * 3 + 3), n: this.N.slice(id * 3, id * 3 + 3), skin: this.skinFrom(id) })), { closed, ease: 4, ...opts });
  }

  /** A cord or strap along surface points [{ p, n, skin }]: r = half its width, flat = thickness over width. */
  strap(at, { closed = false, r = 0.16, color = 0xffffff, surf = [0.7, 0, 0], flat = 1, sides = 6, ease = 1, lift = 0 }) {
    const n = at.length, step = Math.max(1, Math.round(n / Math.max(8, n * 0.6)));
    let pts = at.map((q) => new THREE.Vector3(...q.p).addScaledVector(_n.set(...q.n), lift));
    for (let e = 0; e < ease; e++) pts = pts.map((p, k) => (closed || (k > 0 && k < n - 1) ? p.clone().multiplyScalar(0.5).addScaledVector(pts[(k + 1) % n], 0.25).addScaledVector(pts[(k + n - 1) % n], 0.25) : p));
    const rows = [], c = new THREE.Color();
    const row = (k) => {
      const tan = _a.subVectors(pts[closed ? (k + 1) % n : Math.min(n - 1, k + 1)], pts[closed ? (k + n - 1) % n : Math.max(0, k - 1)]).normalize();
      _b.set(...at[k].n);
      const out = _b.addScaledVector(tan, -_b.dot(tan)).normalize(), side = _c.crossVectors(tan, out), ids = [];
      if (typeof color === 'function') color(k / (n - 1), c); else c.set(color);
      for (let j = 0; j < sides; j++) {
        const a = (j / sides) * Math.PI * 2, u = Math.cos(a), w = Math.sin(a), p = pts[k];
        _n.copy(out).multiplyScalar(u).addScaledVector(side, w * flat).normalize();
        ids.push(this.vert(p.x + out.x * u * r * flat + side.x * w * r, p.y + out.y * u * r * flat + side.y * w * r, p.z + out.z * u * r * flat + side.z * w * r, _n.x, _n.y, _n.z, c, surf, at[k].skin));
      }
      rows.push(ids);
    };
    for (let k = 0; k < n; k += step) row(k);
    if (!closed && (n - 1) % step) row(n - 1);
    for (let k = 0; k < rows.length - (closed ? 0 : 1); k++) for (let j = 0; j < sides; j++) {
      const A = rows[k], B = rows[(k + 1) % rows.length], q = (j + 1) % sides;
      this.tri(A[j], B[j], B[q]); this.tri(A[j], B[q], A[q]);
    }
    if (!closed) for (const e of [rows[0], rows[rows.length - 1]]) for (let j = 1; j < sides - 1; j++) this.tri(e[0], e[j], e[j + 1]);
  }

  /** Surface points for a strap: rays = [[from, dir, set?], ...], filled in between. */
  path(rays, fill = 3) {
    const out = [];
    for (let k = 0; k < rays.length - 1; k++) for (let j = 0; j < fill; j++) {
      const t = j / fill, A = rays[k], B = rays[k + 1], mix = (u, v) => u.map((q, i) => q + (v[i] - q) * t);
      out.push(this.ray(mix(A[0], B[0]), mix(A[1], B[1]), A[2] || 'neck'));
    }
    const Z = rays[rays.length - 1];
    out.push(this.ray(Z[0], Z[1], Z[2] || 'neck'));
    return out.filter(Boolean).map((h) => ({ ...h, skin: this.skinAt(h.i) }));
  }

  smoothNormals(first, firstI) {
    const { P, N, I } = this;
    for (let i = first * 3; i < N.length; i++) N[i] = 0;
    for (let t = firstI; t < I.length; t += 3) {
      _a.fromArray(P, I[t] * 3); _b.fromArray(P, I[t + 1] * 3).sub(_a); _c.fromArray(P, I[t + 2] * 3).sub(_a);
      _n.crossVectors(_b, _c);
      for (let k = 0; k < 3; k++) { const q = I[t + k] * 3; N[q] += _n.x; N[q + 1] += _n.y; N[q + 2] += _n.z; }
    }
    for (let i = first; i < this.count; i++) { _n.fromArray(N, i * 3).normalize(); N[i * 3] = _n.x; N[i * 3 + 1] = _n.y; N[i * 3 + 2] = _n.z; }
  }

  /** The coat under and just outside cloth: hidden, or cut short. D: depth inside the cloth per vertex. */
  under(D, skin = 0.45) {
    const { tag } = this.body;
    for (let i = 0; i < this.count0; i++) {
      if (tag[i] === 1 && D[i] > skin) this.hide[i] = 1;
      if (tag[i] === -1 && D[i] > -0.2) this.hide[i] = 1;
      if (tag[i] === 1 && D[i] > -0.7) this.trimFur[i] = Math.min(this.trimFur[i], smooth(0.05, -0.7, D[i]));
    }
  }

  /** Flatten the coat under a stiff thing such as a hat, without cutting cloth. inside(v) as for shell. */
  cover(inside) { // (ears stay whole: they poke out beside hats and bands)
    const D = new Float32Array(this.count0).fill(-9), { tag } = this.body;
    for (let i = 0; i < D.length; i++) if ((tag[i] === 1 || tag[i] === -1) && this.weights.ear[i] < 0.3) D[i] = inside(this.read(i));
    this.under(D, 1e9);
  }

  /** A brim presses down what would come up through it: brows and the roots of ears. at = the hat's seat. */
  tuck(at, reach, from = 0.1) {
    const { tag } = this.body, inv = at.matrix.clone().invert(), p = new THREE.Vector3();
    for (let i = 0; i < this.count0; i++) {
      const v = this.read(i);
      if (tag[i] === 0 || v.head + v.ear < 0.3) continue;
      p.set(v.x, v.y, v.z).applyMatrix4(inv);
      if (p.y > from && Math.hypot(p.x, p.z) < reach) { this.hide[i] = 1; this.trimFur[i] = 0; }
    }
  }

  /** Take off hard parts of the normal look, such as a collar. */
  remove(test) {
    const { tag } = this.body;
    for (let i = 0; i < this.count0; i++) if (tag[i] === 0 && test(this.read(i))) this.hide[i] = 1;
  }

  /** Repaint the body. fn(v, color, surf) changes them in place. */
  repaint(fn) {
    this.paint ??= { color: this.body.C.slice(), surf: this.body.S.slice() };
    const { color, surf } = this.paint, s = [0, 0, 0];
    for (let i = 0; i < this.count0; i++) {
      _color.fromArray(color, i * 3); s[0] = surf[i * 3]; s[1] = surf[i * 3 + 1]; s[2] = surf[i * 3 + 2];
      fn(this.read(i), _color, s);
      _color.toArray(color, i * 3); surf.set(s, i * 3);
    }
  }

  /** A three.js geometry with print and swing; warp(v) bends it before the normals are worked out. */
  add(geo, { pos = [0, 0, 0], rot = [0, 0, 0], scale = 1, matrix = null, warp = null, bone = 'head', ...opts }) {
    if (warp) {
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) { _hit.fromBufferAttribute(p, i); warp(_hit); p.setXYZ(i, _hit.x, _hit.y, _hit.z); }
      geo.computeVertexNormals();
    }
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot.map((d) => d * Math.PI / 180))), new THREE.Vector3(...(Array.isArray(scale) ? scale : [scale, scale, scale])));
    if (matrix) m.premultiply(matrix);
    return this.addGeometry(geo, { matrix: m, bone: opts.skin || opts.skinFn ? null : bone, skinFn: opts.skin ? () => opts.skin : null, ...opts });
  }

  /** Turned on a lathe: profile = [[radius, height], ...] from the underside up. The seam is at the back. */
  lathe(profile, { seg = 32, ...opts }) {
    return this.add(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(Math.max(r, 1e-4), y)), seg, Math.PI), opts);
  }

  /** Where a hat of inner radius r sits on the head: its matrix, and how far the head rises inside it. */
  seat(r, { x = 0, z = 0.4, tilt = 0, roll = 0, sink = 0.1, set = 'head', slide = true } = {}) {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt * Math.PI / 180, 0, roll * Math.PI / 180)), up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
    const c = new THREE.Vector3(x, this.at.head[1], z), d = [-up.x, -up.y, -up.z];
    const probe = (rad, a) => {
      const o = new THREE.Vector3(Math.sin(a) * rad, 0, Math.cos(a) * rad).applyQuaternion(q).add(c).addScaledVector(up, 25), h = this.ray(o.toArray(), d, set, 40);
      return h ? 25 - o.distanceTo(_a.fromArray(h.p)) : null;
    };
    // slide it to where front and back rest at the same height
    const ahead = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    for (let k = 0; slide && k < 8; k++) { const f = probe(r, 0), b = probe(r, Math.PI); if (f === null || b === null) break; c.addScaledVector(ahead, clamp((f - b) * 0.3, -0.4, 0.4)); }
    let low = 1e9, edge = -1e9, high = -1e9;
    for (let k = 0; k < 16; k++) { const h = probe(r, (k / 16) * Math.PI * 2); if (h !== null) { low = Math.min(low, h); edge = Math.max(edge, h); } }
    for (const rad of [0, r * 0.5, r * 0.8]) for (let k = 0; k < 8; k++) { const h = probe(rad, (k / 8) * Math.PI * 2); if (h !== null && h > high) high = h; }
    if (low > 1e8) low = edge = 0;
    // resting on the high side, with `skirt` = how far the inside has to reach down on the low side
    const rest = lerp(low, edge, 0.7) - sink, base = c.clone().addScaledVector(up, rest), matrix = new THREE.Matrix4().compose(base, q, new THREE.Vector3(1, 1, 1));
    // the coat under the hat lies flat
    const inv = matrix.clone().invert(), p = new THREE.Vector3();
    this.cover((v) => { if (v.head < 0.3) return -9; p.set(v.x, v.y, v.z).applyMatrix4(inv); return Math.min(p.y + 0.3, r + 0.3 - Math.hypot(p.x, p.z)); });
    return { matrix, rise: Math.max(0.2, high - rest), skirt: rest - low + sink, base, up, r };
  }

  // ---------------------------------------------------------------- finish

  /** The costume mesh, and the body's own geometry without what the clothes cover. */
  finish(geo) {
    this.fixWinding();
    const g = this.build();
    g.setAttribute('aPrint', new THREE.Float32BufferAttribute(this.K, 4));
    g.setAttribute('aFlap', new THREE.Float32BufferAttribute(this.W, 1));
    const { I, tag } = this.body, hide = this.hide, idx = [];
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t], n = hide[a] + hide[I[t + 1]] + hide[I[t + 2]];
      if (tag[a] === -1 ? !n : n < 3) idx.push(a, I[t + 1], I[t + 2]);
    }
    const body = new THREE.BufferGeometry(), own = [];
    for (const name in geo.body.attributes) body.setAttribute(name, geo.body.attributes[name]);
    if (this.paint) {
      body.setAttribute('color', new THREE.BufferAttribute(this.paint.color, 3));
      body.setAttribute('aSurf', new THREE.BufferAttribute(this.paint.surf, 3));
      own.push('color', 'aSurf');
    }
    body.setIndex(idx.length ? idx : [0, 0, 0]);
    body.boundingSphere = geo.body.boundingSphere;
    body.boundingBox = geo.body.boundingBox;
    let fur = null;
    if (geo.fur) {
      const A = geo.fur.attributes.aFur.array.slice(), F = geo.fur.index.array, keep = [];
      for (let i = 0; i < this.count0; i++) A[i * 4 + 3] *= this.trimFur[i];
      for (let t = 0; t < F.length; t += 3) if (A[F[t] * 4 + 3] + A[F[t + 1] * 4 + 3] + A[F[t + 2] * 4 + 3] > 0.03 && hide[F[t]] + hide[F[t + 1]] + hide[F[t + 2]] < 3) keep.push(F[t], F[t + 1], F[t + 2]);
      fur = new THREE.InstancedBufferGeometry();
      for (const name in geo.fur.attributes) fur.setAttribute(name, body.attributes[name] || geo.fur.attributes[name]);
      fur.setAttribute('aFur', new THREE.BufferAttribute(A, 4));
      fur.setIndex(keep.length ? keep : [0, 0, 0]);
      fur.instanceCount = geo.fur.instanceCount;
      fur.boundingSphere = geo.fur.boundingSphere;
      fur.boundingBox = geo.fur.boundingBox;
      fur.userData.shells = geo.fur.userData.shells;
    }
    const top = g.boundingBox ? g.boundingBox.max.y : 0;
    return { mesh: g, body, fur, own, top, triangles: this.triangles, saved: (I.length - idx.length) / 3 };
  }

  /** The body shader lights both sides of a surface, so each triangle has to face the way its normals say. */
  fixWinding() {
    const { P, N, I } = this;
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
      _b.set(P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]); _c.set(P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]);
      _n.crossVectors(_b, _c);
      if (_n.x * (N[a] + N[b] + N[c]) + _n.y * (N[a + 1] + N[b + 1] + N[c + 1]) + _n.z * (N[a + 2] + N[b + 2] + N[c + 2]) < 0) { const q = I[t + 1]; I[t + 1] = I[t + 2]; I[t + 2] = q; }
    }
  }
}

function mixSkin(a, b, t) {
  const m = new Map();
  for (let k = 0; k < 4; k++) { if (a[4 + k]) m.set(a[k], (m.get(a[k]) || 0) + a[4 + k] * (1 - t)); if (b[4 + k]) m.set(b[k], (m.get(b[k]) || 0) + b[4 + k] * t); }
  const top = [...m].sort((p, q) => q[1] - p[1]).slice(0, 4), sum = top.reduce((s, q) => s + q[1], 0) || 1, out = [0, 0, 0, 0, 0, 0, 0, 0];
  top.forEach(([i, w], k) => { out[k] = i; out[4 + k] = w / sum; });
  return out;
}
