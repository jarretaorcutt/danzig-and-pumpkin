// Destructible structures.
//
// A structure is a set of blocks ("cells"). Each cell knows what holds it up (cells below, cells beside).
// Damage removes blocks where they are hit; a support search then drops whatever is left hanging,
// sags the cantilevered edges, and when too much of a floor is gone the whole thing pancakes into rubble.
// Every block of every building lives in one instanced mesh.
import * as THREE from 'three';
import { clamp, rng } from './util.js';

const ALIVE = 0, FALLING = 1, RUBBLE = 2, GONE = 3;
const STANDING = 0, COLLAPSING = 1, DOWN = 2;

const _m = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _p2 = new THREE.Vector3();
const _s = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _dq = new THREE.Quaternion();
const _e = new THREE.Euler();
const _iq = new THREE.Quaternion();
const IDENT = new THREE.Quaternion();
const _col = new THREE.Color();

const RUBBLE_CELL = 6;
const RUBBLE_HALF = 300;
const RUBBLE_N = Math.ceil((RUBBLE_HALF * 2) / RUBBLE_CELL);
const MAX_BODIES = 1400;

/**
 * Setback rule for Structure.grid. steps: [[fromLevel, { x, z, cut }], ...] from the bottom up; each step takes
 * `x` / `z` blocks off both sides (or [low side, high side]) and `cut` takes that many blocks off each corner.
 * Make every ledge at least two blocks (about 12 units) deep: a monster that climbs a wall lands up to 10 units in,
 * and on a shallower ledge the storeys above would push it off again.
 */
export function massing(nx, nz, steps) {
  const side = (v) => (Array.isArray(v) ? v : [v ?? 0, v ?? 0]);
  return (i, j, k) => {
    let rule = null;
    for (const [from, r] of steps) if (j >= from) rule = r;
    if (!rule) return true;
    const [x0, x1] = side(rule.x), [z0, z1] = side(rule.z);
    if (i < x0 || i >= nx - x1 || k < z0 || k >= nz - z1) return false;
    const c = rule.cut || 0;
    return !((i < x0 + c || i >= nx - x1 - c) && (k < z0 + c || k >= nz - z1 - c));
  };
}

/**
 * The part of a stepped grid that lies `x` / `z` blocks in, up to `levels`: works anywhere a whole grid does.
 * With `open`, only the blocks whose roof is free (terraces).
 */
export function tier(g, { x = 0, z = 0, levels = g.levels, open = false } = {}) {
  const [x0, x1] = Array.isArray(x) ? x : [x, x], [z0, z1] = Array.isArray(z) ? z : [z, z];
  const nx = g.nx - x0 - x1, nz = g.nz - z0 - z1;
  return {
    ...g, nx, nz, levels, w: nx * g.sx, d: nz * g.sz, x: g.x + ((x0 - x1) * g.sx) / 2, z: g.z + ((z0 - z1) * g.sz) / 2,
    height: levels * g.levelH, at: (i, j, k) => {
      const c = i < 0 || k < 0 || i >= nx || k >= nz || j >= levels ? undefined : g.at(i + x0, j, k + z0);
      return c && open && !(c.faces & 4) ? undefined : c;
    },
  };
}

export class Structure {
  constructor(system, id, name, o) {
    this.sys = system;
    this.id = id;
    this.name = name;
    this.base = o.base ?? 0;
    this.axisX = o.x ?? 0;
    this.axisZ = o.z ?? 0;
    this.collapseFrac = o.collapseFrac ?? 0.46;
    this.levelFrac = o.levelFrac ?? 0.42;
    this.maxCant = o.maxCant ?? 1;
    this.climbable = o.climbable ?? true;
    this.solid = o.solid ?? true;       // pushes monsters out
    this.deck = o.deck ?? false;        // acts as ground (bridges)
    this.glass = o.glass ?? false;
    this.cells = [];
    this.cols = [];
    this.colMap = new Map();
    this.partId = system.parts.add();
    this.watchers = [];
    this.alive = 0;
    this.total = 0;
    this.levelAlive = [];
    this.levelInit = [];
    this.levels = 0;
    this.state = STANDING;
    this.ct = 0;
    this.breakLevel = 0;
    this.fade = 0;
    this.aabb = { minX: 1e9, maxX: -1e9, minY: 1e9, maxY: -1e9, minZ: 1e9, maxZ: -1e9 };
    this.lean = new THREE.Vector2();
    this.hitDust = 0;
  }

  /**
   * Add one block. x/z is the block centre, y its centre height, sx/sy/sz its full size.
   * opts: q (Quaternion) | yaw, level, col (column key), hp, color, style, faces, u, v, w,
   *       taper [offX, offZ, taperAcross, taperCentre], lean, down[], lat[], grounded, seed
   */
  cell(x, y, z, sx, sy, sz, o = {}) {
    const i = this.cells.length;
    let q = o.q ?? null;
    if (!q && o.yaw) q = new THREE.Quaternion().setFromEuler(_e.set(0, o.yaw, 0));
    const t = o.taper || null;
    const fm = t ? t[3] : 1;
    const c = {
      s: this, i, x, y, z, sx, sy, sz,
      // geometric half sizes (tapered blocks are narrower than their untapered size)
      hx: (sx / 2) * fm, hy: sy / 2, hz: (sz / 2) * fm,
      q, level: o.level ?? 0,
      hp: o.hp ?? 22, maxHp: o.hp ?? 22,
      state: ALIVE, color: o.color, style: o.style ?? 0,
      faces: o.faces ?? 63, seed: o.seed ?? this.sys.rand(),
      u: o.u ?? (x - this.axisX), v: y - this.base, w: o.w ?? (z - this.axisZ),
      tx: t ? t[0] : 0, tz: t ? t[1] : 0, td: t ? t[2] : 0, tm: fm, leanN: o.lean ?? 0,
      down: o.down ? o.down.slice() : [], lat: o.lat ? o.lat.slice() : [], up: [],
      grounded: o.grounded ?? (o.level ?? 0) === 0,
      inst: -1, sag: 0, sink: 0, trims: null, d: 0, delay: 0, dmg: 0, dirtyTilt: null,
      ax0: 0, ax1: 0, ay0: 0, ay1: 0, az0: 0, az1: 0, r: 0,
    };
    // world-space bounds of the block at rest
    let ex = c.hx, ey = c.hy, ez = c.hz;
    if (q) {
      _m.makeRotationFromQuaternion(q);
      const e = _m.elements;
      ex = Math.abs(e[0]) * c.hx + Math.abs(e[4]) * c.hy + Math.abs(e[8]) * c.hz;
      ey = Math.abs(e[1]) * c.hx + Math.abs(e[5]) * c.hy + Math.abs(e[9]) * c.hz;
      ez = Math.abs(e[2]) * c.hx + Math.abs(e[6]) * c.hy + Math.abs(e[10]) * c.hz;
    }
    c.ax0 = x - ex; c.ax1 = x + ex; c.ay0 = y - ey; c.ay1 = y + ey; c.az0 = z - ez; c.az1 = z + ez;
    c.r = Math.hypot(ex, ey, ez);
    this.cells.push(c);

    const key = o.col ?? `${Math.round(x * 2)}_${Math.round(z * 2)}`;
    let col = this.colMap.get(key);
    if (!col) {
      col = { cells: [], minX: 1e9, maxX: -1e9, minZ: 1e9, maxZ: -1e9 };
      this.colMap.set(key, col);
      this.cols.push(col);
    }
    col.cells.push(c);
    col.minX = Math.min(col.minX, c.ax0); col.maxX = Math.max(col.maxX, c.ax1);
    col.minZ = Math.min(col.minZ, c.az0); col.maxZ = Math.max(col.maxZ, c.az1);
    const a = this.aabb;
    a.minX = Math.min(a.minX, c.ax0); a.maxX = Math.max(a.maxX, c.ax1);
    a.minY = Math.min(a.minY, c.ay0); a.maxY = Math.max(a.maxY, c.ay1);
    a.minZ = Math.min(a.minZ, c.az0); a.maxZ = Math.max(a.maxZ, c.az1);
    return c;
  }

  /**
   * A regular box (optionally tapering) building made of nx*levels*nz blocks.
   * Interior blocks exist too: they are only drawn once damage opens the building up.
   */
  grid(o) {
    const {
      x, z, w, d, nx, nz, levels, levelH = 4.5, style = 0, color, hp = 22,
      taper = 0, colorFn, styleFn, seedFn, setback,
    } = o;
    const sx = w / nx, sz = d / nz;
    const H = levels * levelH;
    const grid = new Map();
    const key = (i, j, k) => `${i},${j},${k}`;
    const inside = (i, j, k) => {
      if (i < 0 || k < 0 || j < 0 || i >= nx || k >= nz || j >= levels) return false;
      if (setback) return setback(i, j, k);
      return true;
    };
    // Slim upper tiers count as part of the storey they stand on: losing a penthouse must not bring the tower down.
    const storey = [];
    if (setback) {
      let full = 0, main = 0;
      for (let j = 0; j < levels; j++) {
        let n = 0;
        for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) if (inside(i, j, k)) n++;
        full = Math.max(full, n);
        if (n >= full * 0.45) main = j;
        storey[j] = main;
      }
    }
    const baseColor = new THREE.Color(color);
    const slope = taper ? taper / H : 0; // fraction of width lost per metre
    for (let j = 0; j < levels; j++) {
      const fm = 1 - slope * ((j + 0.5) * levelH);
      for (let i = 0; i < nx; i++) {
        for (let k = 0; k < nz; k++) {
          if (!inside(i, j, k)) continue;
          const offX = -w / 2 + sx * (i + 0.5), offZ = -d / 2 + sz * (k + 0.5);
          let faces = 0;
          if (!inside(i + 1, j, k)) faces |= 1;
          if (!inside(i - 1, j, k)) faces |= 2;
          if (!inside(i, j + 1, k)) faces |= 4;
          if (j > 0 && !inside(i, j - 1, k)) faces |= 8;
          if (!inside(i, j, k + 1)) faces |= 16;
          if (!inside(i, j, k - 1)) faces |= 32;
          const col = colorFn ? _col.set(colorFn(i, j, k)).clone() : baseColor;
          const c = this.cell(x + offX * fm, this.base + (j + 0.5) * levelH, z + offZ * fm, sx, levelH, sz, {
            level: storey[j] ?? j, grounded: j === 0, col: `${i}_${k}`, hp, color: col, faces,
            style: styleFn ? styleFn(i, j, k) : style,
            u: offX + w / 2, w: offZ + d / 2,
            taper: taper ? [offX / sx, offZ / sz, slope * levelH, fm] : null,
            lean: taper ? (w / 2) * slope : 0,
            seed: seedFn ? seedFn(i, j, k) : undefined,
          });
          grid.set(key(i, j, k), c);
        }
      }
    }
    for (const [k3, c] of grid) {
      const [i, j, k] = k3.split(',').map(Number);
      const below = grid.get(key(i, j - 1, k));
      if (below) c.down.push(below.i);
      for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const n = grid.get(key(i + di, j, k + dk));
        if (n) c.lat.push(n.i);
      }
    }
    return {
      at: (i, j, k) => grid.get(key(i, j, k)),
      nx, nz, levels, sx, sz, levelH, w, d, x, z, base: this.base, height: H,
    };
  }

  /** A round tower built from curved-wall segments plus a solid core. */
  ring(o) {
    const {
      x, z, radius, segments, levels, levelH = 4.5, depth = 5, style = 8, color, hp = 22,
      radiusFn, coreColor = 0x55555c, seedFn, styleFn, colorFn,
    } = o;
    const seg = [];
    const core = [];
    const baseColor = new THREE.Color(color);
    const cc = new THREE.Color(coreColor);
    for (let j = 0; j < levels; j++) {
      const r = radiusFn ? radiusFn(j) : radius;
      const y = this.base + (j + 0.5) * levelH;
      const row = [];
      const arc = (2 * Math.PI * r) / segments;
      for (let a = 0; a < segments; a++) {
        const ang = (a / segments) * Math.PI * 2;
        const rr = r - depth / 2;
        let faces = 16; // only the outer face shows
        if (j === levels - 1) faces |= 4;
        else if (radiusFn && radiusFn(j + 1) < r - 0.3) faces |= 4;
        const c = this.cell(x + Math.sin(ang) * rr, y, z + Math.cos(ang) * rr, arc * 1.04, levelH, depth, {
          level: j, col: `s${a}`, hp, color: colorFn ? new THREE.Color(colorFn(a, j)) : baseColor,
          style: styleFn ? styleFn(a, j) : style, faces, yaw: ang,
          u: a * arc + arc / 2, w: 0,
          seed: seedFn ? seedFn(a, j) : undefined,
        });
        row.push(c);
      }
      const inner = (r - depth) * 1.36;
      const kc = this.cell(x, y, z, inner, levelH, inner, {
        level: j, col: 'core', hp: hp * 1.4, color: cc, style: 7,
        faces: j === levels - 1 ? 4 : 0, u: 0, w: 0,
      });
      seg.push(row);
      core.push(kc);
    }
    for (let j = 0; j < levels; j++) {
      for (let a = 0; a < segments; a++) {
        const c = seg[j][a];
        if (j > 0) c.down.push(seg[j - 1][a].i);
        c.lat.push(seg[j][(a + 1) % segments].i, seg[j][(a + segments - 1) % segments].i, core[j].i);
        core[j].lat.push(c.i);
      }
      if (j > 0) core[j].down.push(core[j - 1].i);
    }
    return { seg, core, levels, levelH, radius, segments, x, z, base: this.base, height: levels * levelH };
  }

  /** A dome of tilted panels, each resting on the nearest one below; the lowest row stands on `prev` or on the ground. */
  dome(o) {
    const { x, z, radius: R, y = 0, bands, size, thick = 2.2, prev: first = null, level = 0, style, hp = 22, color, colorFn, open = 0.12, lap = 1.08, key = 'd' } = o;
    const base = new THREE.Color(color), rows = [];
    const dLat = (Math.PI / 2 - open) / bands;
    let prev = first;
    for (let b = 0; b < bands; b++) {
      const lat = (b + 0.5) * dLat;
      const n = Math.max(6, Math.round((2 * Math.PI * R * Math.cos(lat)) / size));
      const row = [], rr = R - 1;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const w = ((2 * Math.PI * rr * Math.cos(lat)) / n) * lap;
        const c = this.cell(x + Math.sin(a) * Math.cos(lat) * rr, y + Math.sin(lat) * rr, z + Math.cos(a) * Math.cos(lat) * rr, w, rr * dLat * lap, thick, {
          q: new THREE.Quaternion().setFromEuler(new THREE.Euler(-lat, a, 0, 'YXZ')), level: level + b, col: `${key}${b}_${i}`,
          color: colorFn ? new THREE.Color(colorFn(i, b)) : base, style, faces: 63, hp, grounded: !prev, u: i * w, w: 0,
        });
        if (prev) {
          let best = prev[0], bd = 1e9;
          for (const p of prev) {
            const d = (p.x - c.x) ** 2 + (p.z - c.z) ** 2;
            if (d < bd) { bd = d; best = p; }
          }
          c.down.push(best.i);
        }
        row.push(c);
      }
      row.forEach((c, i) => c.lat.push(row[(i + 1) % n].i, row[(i + n - 1) % n].i));
      rows.push(row);
      prev = row;
    }
    return rows;
  }

  _finish() {
    let levels = 0;
    for (const c of this.cells) levels = Math.max(levels, c.level + 1);
    this.levels = levels;
    this.levelInit = new Array(levels).fill(0);
    this.levelAlive = new Array(levels).fill(0);
    for (const c of this.cells) {
      this.levelInit[c.level]++;
      this.levelAlive[c.level]++;
      for (const d of c.down) this.cells[d].up.push(c.i);
    }
    this.total = this.alive = this.cells.length;
    for (const col of this.cols) col.cells.sort((a, b) => b.ay1 - a.ay1);
  }

  /** Highest block top still standing anywhere in this structure. */
  topY() {
    let t = this.base;
    for (const col of this.cols) {
      for (const c of col.cells) {
        if (c.state === ALIVE) {
          if (c.ay1 > t) t = c.ay1;
          break;
        }
      }
    }
    return t;
  }
}

export class StructureSystem {
  constructor({ group, parts, material, groundHeight, fx, bus, chunks, shadows }) {
    this.group = group;
    this.parts = parts;
    this.material = material;
    this.groundHeight = groundHeight;
    this.fx = fx;
    this.bus = bus;
    this.chunks = chunks;
    this.shadows = shadows;
    this.rand = rng(20261);
    this.list = [];
    this.trimTypes = new Map();
    this.total = 0;
    this.dead = 0;
    this.used = 0;
    this.mesh = null;
    this.bodies = [];
    this.freeBodies = [];
    for (let i = 0; i < MAX_BODIES; i++) {
      this.freeBodies.push({ c: null, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, q: new THREE.Quaternion(), axis: new THREE.Vector3(1, 0, 0), w: 0, bounces: 0 });
    }
    this.rubbleH = new Float32Array(RUBBLE_N * RUBBLE_N);
    this.rubbleList = [];
    this.collapsing = [];
    this._stack = [];
    this._next = [];
    this._hit = { building: null };
    this._dmgLo = 1e9;
    this._dmgHi = -1;
    this._mxLo = 1e9;
    this._mxHi = -1;
    this.dustBudget = 0;
    this.chunkBudget = 0;
  }

  create(name, opts = {}) {
    const s = new Structure(this, this.list.length, name, opts);
    this.list.push(s);
    return s;
  }

  // ------------------------------------------------------------------ trims (bay windows, roofs, neon...)

  trimType(name, geometry, material, { anim = false, castShadow = false, receiveShadow = false } = {}) {
    if (!this.trimTypes.has(name)) {
      this.trimTypes.set(name, { name, geometry, material, anim, castShadow, receiveShadow, items: [], mesh: null, dirty: false });
    }
    return this.trimTypes.get(name);
  }

  /**
   * Place a decoration. With `cell`, it travels with that block when the block moves or falls.
   * o: { x,y,z, sx,sy,sz, yaw, rx, rz, q, color, part, cell, anim:[mode,phase,speed], boost }
   */
  trim(typeName, o) {
    const type = this.trimTypes.get(typeName);
    const q = o.q ? o.q.clone() : new THREE.Quaternion().setFromEuler(_e.set(o.rx ?? 0, o.yaw ?? 0, o.rz ?? 0, 'YXZ'));
    const world = new THREE.Matrix4().compose(
      new THREE.Vector3(o.x, o.y, o.z), q, new THREE.Vector3(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1),
    );
    const color = new THREE.Color(o.color ?? 0xffffff);
    if (o.boost) color.multiplyScalar(o.boost);
    const item = { type, world, local: null, color, part: o.part ?? o.cell?.s.partId ?? 0, anim: o.anim || [0, 0, 0], idx: type.items.length };
    type.items.push(item);
    if (o.cell) {
      const c = o.cell;
      _m.compose(_p.set(c.x, c.y, c.z), c.q || IDENT, _s.set(1, 1, 1)).invert();
      item.local = new THREE.Matrix4().multiplyMatrices(_m, world);
      (c.trims || (c.trims = [])).push(item);
    }
    return item;
  }

  _setTrim(item, matrix) {
    const t = item.type;
    matrix.toArray(t.mesh.instanceMatrix.array, item.idx * 16);
    t.dirty = true;
  }

  _moveTrims(c, px, py, pz, q, scale) {
    if (!c.trims) return;
    _m.compose(_p2.set(px, py, pz), q || IDENT, _s.set(scale, scale, scale));
    for (const item of c.trims) {
      _m2.multiplyMatrices(_m, item.local);
      this._setTrim(item, _m2);
    }
  }

  // ------------------------------------------------------------------ build

  finalize() {
    let cap = 0;
    for (const s of this.list) {
      s._finish();
      cap += s.cells.length;
      this.total += s.cells.length;
    }
    const box = new THREE.BoxGeometry(1, 1, 1);
    box.deleteAttribute('uv');
    const mk = () => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
      return a;
    };
    this.aRest = mk();
    this.aSize = mk();
    this.aTaper = mk();
    this.aInfo = mk();
    this.aInfo.setUsage(THREE.DynamicDrawUsage);
    box.setAttribute('aRest', this.aRest);
    box.setAttribute('aSize', this.aSize);
    box.setAttribute('aTaper', this.aTaper);
    box.setAttribute('aInfo', this.aInfo);
    this.geometry = box;
    this.mesh = new THREE.InstancedMesh(box, this.material, Math.max(1, cap));
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, cap) * 3), 3);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = this.shadows;
    this.mesh.receiveShadow = true;
    this.mesh.name = 'world-blocks';
    this.mesh.count = 0;
    this.group.add(this.mesh);

    for (const t of this.trimTypes.values()) {
      const n = t.items.length;
      if (!n) continue;
      const geo = t.geometry.clone();
      const aPart = new Float32Array(n);
      const aAnim = t.anim ? new Float32Array(n * 3) : null;
      t.mesh = new THREE.InstancedMesh(geo, t.material, n);
      for (let i = 0; i < n; i++) {
        const it = t.items[i];
        aPart[i] = it.part;
        if (aAnim) aAnim.set(it.anim, i * 3);
        t.mesh.setMatrixAt(i, it.world);
        t.mesh.setColorAt(i, it.color);
      }
      geo.setAttribute('aPart', new THREE.InstancedBufferAttribute(aPart, 1));
      if (aAnim) geo.setAttribute('aAnim', new THREE.InstancedBufferAttribute(aAnim, 3));
      t.mesh.frustumCulled = false;
      t.mesh.castShadow = t.castShadow && this.shadows;
      t.mesh.receiveShadow = t.receiveShadow;
      t.mesh.name = `world-trim-${t.name}`;
      this.group.add(t.mesh);
    }

    // initially only blocks with an outside face are drawn
    for (const s of this.list) for (const c of s.cells) if (c.faces) this._alloc(c);
    this.decks = this.list.filter((s) => s.deck);
  }

  _alloc(c) {
    if (c.inst >= 0) return;
    const i = this.used++;
    c.inst = i;
    this.aRest.array.set([c.u, c.v, c.w, c.s.partId], i * 4);
    this.aSize.array.set([c.sx, c.sy, c.sz, c.style], i * 4);
    this.aTaper.array.set([c.tx, c.tz, c.td, c.tm], i * 4);
    this.aInfo.array.set([c.faces, c.dmg, c.seed, c.leanN], i * 4);
    c.color.toArray(this.mesh.instanceColor.array, i * 3);
    this.aRest.needsUpdate = this.aSize.needsUpdate = this.aTaper.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
    this._touchInfo(i);
    this._write(c, c.x, c.y, c.z, c.q, 1);
    this.mesh.count = this.used;
  }

  _write(c, px, py, pz, q, scale) {
    if (c.inst < 0) return;
    _m.compose(_p.set(px, py, pz), q || IDENT, _s.set(c.sx * scale, c.sy * scale, c.sz * scale));
    _m.toArray(this.mesh.instanceMatrix.array, c.inst * 16);
    if (c.inst < this._mxLo) this._mxLo = c.inst;
    if (c.inst > this._mxHi) this._mxHi = c.inst;
  }

  _hide(c) {
    if (c.inst >= 0) this._write(c, 0, -50, 0, null, 0);
    if (c.trims) {
      _m2.makeScale(0, 0, 0);
      for (const item of c.trims) this._setTrim(item, _m2);
    }
  }

  _touchInfo(i) {
    if (i < this._dmgLo) this._dmgLo = i;
    if (i > this._dmgHi) this._dmgHi = i;
  }

  _setDamage(c, v) {
    c.dmg = v;
    if (c.inst < 0) return;
    this.aInfo.array[c.inst * 4 + 1] = v;
    this._touchInfo(c.inst);
  }

  flush() {
    if (this._mxHi >= 0) {
      const a = this.mesh.instanceMatrix;
      a.addUpdateRange(this._mxLo * 16, (this._mxHi - this._mxLo + 1) * 16);
      a.needsUpdate = true;
      this._mxLo = 1e9;
      this._mxHi = -1;
    }
    if (this._dmgHi >= 0) {
      this.aInfo.addUpdateRange(this._dmgLo * 4, (this._dmgHi - this._dmgLo + 1) * 4);
      this.aInfo.needsUpdate = true;
      this._dmgLo = 1e9;
      this._dmgHi = -1;
    }
    for (const t of this.trimTypes.values()) {
      if (t.dirty && t.mesh) {
        t.mesh.instanceMatrix.needsUpdate = true;
        t.dirty = false;
      }
    }
  }

  // ------------------------------------------------------------------ breaking things

  _rubbleIndex(x, z) {
    const i = clamp(Math.floor((x + RUBBLE_HALF) / RUBBLE_CELL), 0, RUBBLE_N - 1);
    const k = clamp(Math.floor((z + RUBBLE_HALF) / RUBBLE_CELL), 0, RUBBLE_N - 1);
    return k * RUBBLE_N + i;
  }

  rubbleHeight(x, z) { return this.rubbleH[this._rubbleIndex(x, z)]; }

  /** Turn a standing block into a flying one (or make it vanish). v = [vx,vy,vz] or null. */
  _destroy(c, vx, vy, vz, expose, fly) {
    if (c.state !== ALIVE) return false;
    const s = c.s;
    c.state = FALLING;
    s.alive--;
    s.levelAlive[c.level]--;
    this.dead++;
    if (expose) {
      for (const n of c.down) this._expose(s.cells[n]);
      for (const n of c.up) this._expose(s.cells[n]);
      for (const n of c.lat) this._expose(s.cells[n]);
    }
    // buried blocks mostly just crumble away, so rubble stays readable
    if (!fly || (c.faces === 0 && this.rand() < 0.65) || !this.freeBodies.length) {
      c.state = GONE;
      this._hide(c);
      return true;
    }
    this._alloc(c);
    const b = this.freeBodies.pop();
    b.c = c;
    b.x = c.x; b.y = c.y - c.sink - c.sag * 0.55; b.z = c.z;
    b.vx = vx; b.vy = vy; b.vz = vz;
    b.q.copy(c.q || IDENT);
    b.axis.set(this.rand() - 0.5, this.rand() * 0.4 - 0.2, this.rand() - 0.5).normalize();
    b.w = 0.6 + this.rand() * 4;
    b.bounces = 0;
    this.bodies.push(b);
    // broken-off pieces lose power
    this._setDamage(c, 1);
    return true;
  }

  _expose(n) {
    if (n.state === ALIVE && n.inst < 0 && n.s.state !== DOWN) this._alloc(n);
  }

  _settle(b) {
    const c = b.c;
    c.state = RUBBLE;
    const idx = this._rubbleIndex(b.x, b.z);
    const floor = this.groundHeight(b.x, b.z) + this.rubbleH[idx];
    const scale = 0.55 + this.rand() * 0.3;
    // lie flat-ish, keeping a random heading
    _e.setFromQuaternion(b.q, 'YXZ');
    const rx = Math.round(_e.x / (Math.PI / 2)) * (Math.PI / 2) + (this.rand() - 0.5) * 0.55;
    const rz = Math.round(_e.z / (Math.PI / 2)) * (Math.PI / 2) + (this.rand() - 0.5) * 0.55;
    _q.setFromEuler(_e.set(rx, _e.y, rz, 'YXZ'));
    const y = floor + Math.min(c.sx, c.sy, c.sz) * scale * 0.3;
    this.rubbleH[idx] = Math.min(4.2, this.rubbleH[idx] + 0.75);
    this._write(c, b.x, y, b.z, _q, scale);
    c.rx = b.x; c.ry = y; c.rz = b.z;
    this.rubbleList.push(c);
    if (c.trims) {
      _m2.makeScale(0, 0, 0);
      for (const item of c.trims) this._setTrim(item, _m2);
    }
  }

  /** Hand a piece of rubble to a monster (removes it from the pile). */
  takeRubble(pos, reach) {
    let best = -1, bd = reach * reach;
    for (let i = this.rubbleList.length - 1; i >= 0; i--) {
      const c = this.rubbleList[i];
      const dx = c.rx - pos.x, dz = c.rz - pos.z;
      const d = dx * dx + dz * dz;
      if (d < bd && Math.abs(c.ry - pos.y) < 16) { bd = d; best = i; }
    }
    if (best < 0) return null;
    const c = this.rubbleList[best];
    this.rubbleList[best] = this.rubbleList[this.rubbleList.length - 1];
    this.rubbleList.pop();
    c.state = GONE;
    this._hide(c);
    return { x: c.rx, y: c.ry, z: c.rz, color: c.color };
  }

  /** Distance from a point to a block (oriented box). */
  _distance(c, p) {
    let dx = p.x - c.x, dy = p.y - c.y, dz = p.z - c.z;
    if (c.q) {
      _p.set(dx, dy, dz).applyQuaternion(_iq.copy(c.q).invert());
      dx = _p.x; dy = _p.y; dz = _p.z;
    }
    const ex = Math.max(0, Math.abs(dx) - c.hx);
    const ey = Math.max(0, Math.abs(dy) - c.hy);
    const ez = Math.max(0, Math.abs(dz) - c.hz);
    return Math.sqrt(ex * ex + ey * ey + ez * ez);
  }

  damage(center, radius, power, dir, out) {
    this.flashDust = 0;
    for (const s of this.list) {
      if (s.state === DOWN) continue;
      const a = s.aabb;
      const nx = center.x - clamp(center.x, a.minX, a.maxX);
      const ny = center.y - clamp(center.y, a.minY, a.maxY);
      const nz = center.z - clamp(center.z, a.minZ, a.maxZ);
      if (nx * nx + ny * ny + nz * nz > radius * radius) continue;
      let broke = 0, cracked = 0;
      let fx = 0, fy = 0, fz = 0, col = null;
      const before = this.dead;
      for (let i = 0; i < s.cells.length; i++) {
        const c = s.cells[i];
        if (c.state !== ALIVE) continue;
        const reach = radius + c.r;
        const dx = c.x - center.x, dy = c.y - center.y, dz = c.z - center.z;
        if (dx * dx + dy * dy + dz * dz > reach * reach) continue;
        const d = this._distance(c, center);
        if (d > radius) continue;
        const dmg = power * (1 - 0.55 * (d / Math.max(0.01, radius)));
        if (dmg <= 0) continue;
        c.hp -= dmg;
        if (c.hp <= 0) {
          const len = Math.hypot(dx, dz) || 1;
          const push = 7 + power * 0.14 + this.rand() * 8;
          let vx = (dx / len) * push, vz = (dz / len) * push;
          const vy = 6 + this.rand() * (8 + power * 0.1) + Math.max(0, dy) * 0.3;
          if (dir) {
            const dl = Math.hypot(dir.x, dir.z) || 1;
            vx += (dir.x / dl) * (10 + power * 0.22);
            vz += (dir.z / dl) * (10 + power * 0.22);
          }
          this._destroy(c, vx, vy, vz, true, true);
          broke++;
          fx += c.x; fy += c.y; fz += c.z;
          col = c.color;
          if (this.chunkBudget > 0) {
            this.chunkBudget--;
            _col.copy(c.color).multiplyScalar(0.75);
            this.chunks.spawn(c.x, c.y, c.z, vx * 1.3 + (this.rand() - 0.5) * 14, vy + this.rand() * 12, vz * 1.3 + (this.rand() - 0.5) * 14, _col, 1.6);
          }
        } else {
          cracked++;
          this._setDamage(c, Math.min(0.95, 1 - c.hp / c.maxHp));
        }
      }
      if (!broke && !cracked) continue;
      if (out) out.blocks += broke;
      if (s.state === STANDING) {
        if (broke) this._solve(s);
        const extra = this.dead - before - broke;
        if (out) out.blocks += extra;
        if (broke && this._shouldCollapse(s)) {
          this._startCollapse(s);
          if (out) {
            out.collapsed++;
            out.score += 200 + s.total * 4;
          }
        }
      }
      if (broke) {
        this._watch(s);
        if (s.state !== DOWN) s.hitDust = 1.2;
        _p2.set(fx / broke, fy / broke, fz / broke);
        if (this.dustBudget > 0) {
          this.dustBudget--;
          this.fx.dust(_p2.clone(), clamp(0.7 + broke * 0.08, 0.7, 2.2));
          this.fx.debris(_p2.clone(), { count: clamp(4 + broke * 2, 6, 28), color: col.getHex(), size: 1.1, speed: 1 + power / 140 });
          if (s.glass) this.fx.glass(_p2.clone(), clamp(broke * 5, 6, 40));
        }
      }
    }
    this.flush();
  }

  _solve(s) {
    const cells = s.cells;
    let stack = this._stack, next = this._next;
    stack.length = 0;
    next.length = 0;
    for (const c of cells) {
      c.d = 99;
      if (c.state === ALIVE && c.grounded) stack.push(c);
    }
    let d = 0;
    while (stack.length && d <= s.maxCant) {
      while (stack.length) {
        const c = stack.pop();
        if (c.d <= d) continue;
        c.d = d;
        for (const u of c.up) {
          const n = cells[u];
          if (n.state === ALIVE && n.d > d) stack.push(n);
        }
        for (const l of c.lat) {
          const n = cells[l];
          if (n.state === ALIVE && n.d > d + 1) next.push(n);
        }
      }
      const t = stack;
      stack = next;
      next = t;
      d++;
    }
    for (const c of cells) {
      if (c.state !== ALIVE) continue;
      if (c.d > s.maxCant) {
        this._destroy(c, (this.rand() - 0.5) * 7, -2 - this.rand() * 4, (this.rand() - 0.5) * 7, true, true);
      } else if (c.d > 0 && !c.sag && !s.deck) {
        // hanging by its neighbours: sag and tilt
        c.sag = c.d;
        _q.setFromEuler(_e.set((this.rand() - 0.5) * 0.13, 0, (this.rand() - 0.5) * 0.13));
        if (c.q) _q.multiply(c.q);
        c.dirtyTilt = c.dirtyTilt || new THREE.Quaternion();
        c.dirtyTilt.copy(_q);
        this._write(c, c.x, c.y - c.sag * 0.55, c.z, c.dirtyTilt, 1);
        this._moveTrims(c, c.x, c.y - c.sag * 0.55, c.z, c.dirtyTilt, 1);
        if (c.inst >= 0 && c.dmg < 0.3) this._setDamage(c, 0.3);
      }
    }
  }

  _shouldCollapse(s) {
    if (s.deck) return false;
    if (s.alive / s.total < s.collapseFrac) {
      s.breakLevel = 0;
      return true;
    }
    let above = s.alive;
    for (let j = 0; j < s.levels - 1; j++) {
      above -= s.levelAlive[j];
      if (above <= 0) break;
      if (s.levelInit[j] > 0 && s.levelAlive[j] < s.levelInit[j] * s.levelFrac) {
        s.breakLevel = j;
        return true;
      }
    }
    return false;
  }

  _startCollapse(s) {
    s.state = COLLAPSING;
    s.ct = 0;
    const r = this.rand;
    s.lean.set((r() - 0.5) * 2, (r() - 0.5) * 2).normalize();
    const step = Math.min(0.16, 2.1 / Math.max(1, s.levels));
    for (const c of s.cells) {
      if (c.state !== ALIVE) continue;
      const rel = c.level - s.breakLevel;
      c.delay = 0.45 + Math.abs(rel) * step + (rel < 0 ? 0.35 : 0) + r() * 0.22;
    }
    this.collapsing.push(s);
    const a = s.aabb;
    const position = new THREE.Vector3((a.minX + a.maxX) / 2, s.base, (a.minZ + a.maxZ) / 2);
    const size = new THREE.Vector3(a.maxX - a.minX, a.maxY - s.base, a.maxZ - a.minZ);
    this.bus?.emit('building:collapse', { position, size, name: s.name });
    if (s.landmark) this.bus?.emit('news', { type: 'landmark', value: s.landmark, position }); // a name the reporter can say
    this.fx.dust(position.clone(), clamp(size.x / 12, 1.5, 4));
    this.fx.shockwave(position.clone(), { radius: size.x * 1.1, color: 0xbfae9a, duration: 0.7 });
  }

  _updateCollapse(s, dt) {
    s.ct += dt;
    const t = s.ct;
    let left = 0;
    const w = s.aabb.maxX - s.aabb.minX;
    for (let i = 0; i < s.cells.length; i++) {
      const c = s.cells[i];
      if (c.state !== ALIVE) continue;
      left++;
      if (t >= c.delay) {
        const dx = c.x - s.axisX, dz = c.z - s.axisZ;
        const len = Math.hypot(dx, dz) || 1;
        const out = 2 + this.rand() * 9;
        const high = Math.max(0, c.level - s.breakLevel) / Math.max(1, s.levels);
        this._destroy(c,
          (dx / len) * out + s.lean.x * high * 14, -6 - this.rand() * 14, (dz / len) * out + s.lean.y * high * 14,
          false, this.rand() < 0.72);
        left--;
        if (this.rand() < 0.02 && this.chunkBudget > 0) {
          this.chunkBudget--;
          _col.copy(c.color).multiplyScalar(0.7);
          this.chunks.spawn(c.x, c.y, c.z, (dx / len) * 20, 6 + this.rand() * 14, (dz / len) * 20, _col, 2);
        }
        continue;
      }
      const rel = Math.max(0, c.level - s.breakLevel + 1);
      const k = Math.min(1, t / 0.45);
      const fall = Math.max(0, t - 0.4);
      c.sink = k * k * 1.3 + (rel > 0 ? Math.min(fall * fall * 13, c.y - s.base - c.hy) : 0);
      const lean = rel * fall * fall * 0.3;
      const jx = (this.rand() - 0.5) * 0.35, jz = (this.rand() - 0.5) * 0.35;
      const px = c.x + s.lean.x * lean + jx, py = c.y - c.sink - c.sag * 0.55, pz = c.z + s.lean.y * lean + jz;
      const q = c.sag ? c.dirtyTilt : c.q;
      this._write(c, px, py, pz, q, 1);
      this._moveTrims(c, px, py, pz, q, 1);
    }
    // signs and neon ride the building down
    this.parts.set(s.partId, 1, Math.min(Math.max(0, t - 0.4) ** 2 * 12, s.aabb.maxY - s.base));
    s.hitDust -= dt;
    if (s.hitDust <= 0 && left > 0) {
      s.hitDust = 0.22;
      _p2.set(s.axisX + (this.rand() - 0.5) * w, s.base + 3 + this.rand() * 5, s.axisZ + (this.rand() - 0.5) * w);
      this.fx.dust(_p2.clone(), clamp(w / 14, 1.4, 3.5));
    }
    this._watch(s);
    if (left === 0) {
      s.state = DOWN;
      this.parts.set(s.partId, 2, 1);
      const a = s.aabb;
      _p2.set((a.minX + a.maxX) / 2, s.base + 3, (a.minZ + a.maxZ) / 2);
      this.fx.smoke(_p2.clone(), clamp(w / 14, 1.2, 3), 9);
      if (this.rand() < 0.45) this.fx.fire(_p2.clone(), clamp(w / 24, 0.8, 2), 7);
      for (const wt of s.watchers) this._fire(wt);
    }
  }

  /** Call fn once when fewer than `need` of the listed blocks are still standing. */
  watch(s, cells, need, fn) {
    const w = { cells, need, fn, fired: false };
    s.watchers.push(w);
    return w;
  }

  _fire(w) {
    if (w.fired) return;
    w.fired = true;
    w.fn();
  }

  _watch(s) {
    for (const w of s.watchers) {
      if (w.fired) continue;
      let n = 0;
      for (const c of w.cells) if (c.state === ALIVE) n++;
      if (n < w.cells.length * w.need) this._fire(w);
    }
  }

  update(dt) {
    this.dustBudget = 10;
    this.chunkBudget = 90;
    for (let i = this.collapsing.length - 1; i >= 0; i--) {
      const s = this.collapsing[i];
      if (s.state !== DOWN) this._updateCollapse(s, dt);
      if (s.state === DOWN) this.collapsing.splice(i, 1);
    }
    for (let i = this.bodies.length - 1; i >= 0; i--) {
      const b = this.bodies[i];
      const c = b.c;
      b.vy -= 62 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      _dq.setFromAxisAngle(b.axis, b.w * dt);
      b.q.premultiply(_dq);
      const floor = this.groundHeight(b.x, b.z) + this.rubbleHeight(b.x, b.z);
      const half = Math.min(c.sx, c.sy, c.sz) * 0.42;
      if (b.y - half <= floor && b.vy < 0) {
        if (b.vy < -26 && b.bounces < 1) {
          b.bounces++;
          b.y = floor + half;
          b.vy *= -0.22;
          b.vx *= 0.5;
          b.vz *= 0.5;
          b.w *= 0.6;
          if (this.dustBudget > 0 && this.rand() < 0.14) {
            this.dustBudget--;
            _p2.set(b.x, floor + 1, b.z);
            this.fx.dust(_p2.clone(), 0.9);
          }
        } else {
          this._settle(b);
          this.freeBodies.push(b);
          this.bodies[i] = this.bodies[this.bodies.length - 1];
          this.bodies.pop();
          continue;
        }
      }
      this._write(c, b.x, b.y, b.z, b.q, 0.93);
      this._moveTrims(c, b.x, b.y, b.z, b.q, 0.93);
    }
    this.flush();
  }

  // ------------------------------------------------------------------ queries

  collide(pos, radius, height) {
    let hit = null;
    const y0 = pos.y + 1.2, y1 = pos.y + Math.max(3, height * 0.7);
    for (const s of this.list) {
      if (s.state === DOWN || !s.solid || s.deck) continue;
      if (s.state === COLLAPSING && s.ct > 0.45) continue;
      const a = s.aabb;
      if (pos.x + radius < a.minX || pos.x - radius > a.maxX || pos.z + radius < a.minZ || pos.z - radius > a.maxZ) continue;
      if (pos.y >= a.maxY - 1 || y1 < a.minY) continue;
      for (let iter = 0; iter < 2; iter++) {
        let pushed = false;
        for (const col of s.cols) {
          if (pos.x + radius < col.minX || pos.x - radius > col.maxX || pos.z + radius < col.minZ || pos.z - radius > col.maxZ) continue;
          let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9, top = -1e9;
          let found = false;
          for (const c of col.cells) {
            if (c.state !== ALIVE) continue;
            if (top === -1e9) top = c.ay1;
            if (c.ay0 < y1 && c.ay1 > y0) {
              found = true;
              if (c.ax0 < minX) minX = c.ax0;
              if (c.ax1 > maxX) maxX = c.ax1;
              if (c.az0 < minZ) minZ = c.az0;
              if (c.az1 > maxZ) maxZ = c.az1;
            }
          }
          if (!found || pos.y >= top - 1) continue;
          const qx = clamp(pos.x, minX, maxX), qz = clamp(pos.z, minZ, maxZ);
          const dx = pos.x - qx, dz = pos.z - qz;
          const d2 = dx * dx + dz * dz;
          if (d2 >= radius * radius - 1e-6) continue;
          if (d2 > 1e-6) {
            const d = Math.sqrt(d2);
            pos.x = qx + (dx / d) * radius;
            pos.z = qz + (dz / d) * radius;
          } else {
            // centre is inside the building: leave by the nearest outside wall
            const l = pos.x - a.minX, r = a.maxX - pos.x, n = pos.z - a.minZ, f = a.maxZ - pos.z;
            const m = Math.min(l, r, n, f);
            if (m === l) pos.x = a.minX - radius;
            else if (m === r) pos.x = a.maxX + radius;
            else if (m === n) pos.z = a.minZ - radius;
            else pos.z = a.maxZ + radius;
          }
          pushed = true;
          hit = s;
        }
        if (!pushed) break;
      }
    }
    if (!hit) return null;
    this._hit.building = hit;
    return this._hit;
  }

  /** Highest roof under the circle that is no higher than fromY + 3 (ground is handled by the caller). */
  support(x, z, radius, fromY, best) {
    const r = radius * 0.5;
    const limit = fromY + 3;
    for (const s of this.list) {
      if (s.state === DOWN || s.deck) continue;
      if (s.state === COLLAPSING && s.ct > 0.45) continue;
      const a = s.aabb;
      if (x + r < a.minX || x - r > a.maxX || z + r < a.minZ || z - r > a.maxZ || a.maxY <= best) continue;
      for (const col of s.cols) {
        if (x + r < col.minX || x - r > col.maxX || z + r < col.minZ || z - r > col.maxZ) continue;
        let aboveBottom = 1e9;
        for (const c of col.cells) {
          if (c.state !== ALIVE) continue;
          if (c.ay1 <= best) break;
          const dx = x - clamp(x, c.ax0, c.ax1), dz = z - clamp(z, c.az0, c.az1);
          if (dx * dx + dz * dz <= r * r) {
            if (c.ay1 <= limit) {
              if (aboveBottom - c.ay1 > 1 && c.ay1 > best) best = c.ay1;
              break;
            }
            aboveBottom = c.ay0;
          }
        }
      }
    }
    return best;
  }

  /** Is there still a deck (bridge) block under this point? Returns its top or null. */
  deckAt(x, z) {
    const decks = this.decks || this.list;
    for (const s of decks) {
      if (!s.deck) continue;
      const a = s.aabb;
      if (x < a.minX || x > a.maxX || z < a.minZ || z > a.maxZ) continue;
      for (const c of s.cells) {
        if (c.state === ALIVE && x >= c.ax0 && x <= c.ax1 && z >= c.az0 && z <= c.az1) return c.ay1;
      }
    }
    return null;
  }

  findClimbable(pos, dir, reach) {
    let dx = dir.x, dz = dir.z;
    const len = Math.hypot(dx, dz);
    if (len < 1e-4) return null;
    dx /= len;
    dz /= len;
    let best = reach + 1e-3, out = null, hitCol = null;
    const y0 = pos.y + 3, y1 = pos.y + 20;
    for (const s of this.list) {
      if (!s.climbable || s.state !== STANDING) continue;
      const a = s.aabb;
      if (pos.x + reach < a.minX || pos.x - reach > a.maxX || pos.z + reach < a.minZ || pos.z - reach > a.maxZ) continue;
      if (a.maxY < pos.y + 10) continue;
      for (const col of s.cols) {
        if (pos.x + reach < col.minX || pos.x - reach > col.maxX || pos.z + reach < col.minZ || pos.z - reach > col.maxZ) continue;
        let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9, top = -1e9, found = false;
        for (const c of col.cells) {
          if (c.state !== ALIVE) continue;
          if (top === -1e9) top = c.ay1;
          if (c.ay0 < y1 && c.ay1 > y0) {
            found = true;
            if (c.ax0 < minX) minX = c.ax0;
            if (c.ax1 > maxX) maxX = c.ax1;
            if (c.az0 < minZ) minZ = c.az0;
            if (c.az1 > maxZ) maxZ = c.az1;
          }
        }
        if (!found || top < pos.y + 10) continue;
        // ray against the column footprint
        const tx0 = dx !== 0 ? (minX - pos.x) / dx : -1e9, tx1 = dx !== 0 ? (maxX - pos.x) / dx : 1e9;
        const tz0 = dz !== 0 ? (minZ - pos.z) / dz : -1e9, tz1 = dz !== 0 ? (maxZ - pos.z) / dz : 1e9;
        if (dx === 0 && (pos.x < minX || pos.x > maxX)) continue;
        if (dz === 0 && (pos.z < minZ || pos.z > maxZ)) continue;
        const enterX = Math.min(tx0, tx1), enterZ = Math.min(tz0, tz1);
        const exit = Math.min(Math.max(tx0, tx1), Math.max(tz0, tz1));
        const t = Math.max(enterX, enterZ);
        if (t > exit || t > best || t < -2) continue;
        best = t;
        let nx = 0, nz = 0;
        if (enterX > enterZ) nx = dx > 0 ? -1 : 1;
        else nz = dz > 0 ? -1 : 1;
        const hx = clamp(pos.x + dx * t, minX, maxX), hz = clamp(pos.z + dz * t, minZ, maxZ);
        out = { id: s.id, x: nx ? (nx < 0 ? minX : maxX) : hx, z: nz ? (nz < 0 ? minZ : maxZ) : hz, nx, nz, topY: top };
        hitCol = col;
      }
    }
    if (out) out.topY = this._flushTop(hitCol, out, pos.y);
    return out;
  }

  /** How far up this wall stays flush and unbroken (towers that step back or taper stop there). */
  _flushTop(col, w, fromY) {
    const face = w.nx ? w.x : w.z;
    let top = null;
    for (let i = col.cells.length - 1; i >= 0; i--) {
      const c = col.cells[i];
      if (c.state !== ALIVE || c.ay1 <= fromY + 3) continue;
      const f = w.nx < 0 ? c.ax0 : w.nx > 0 ? c.ax1 : w.nz < 0 ? c.az0 : c.az1;
      if (top !== null && (Math.abs(f - face) > 2.5 || c.ay0 > top + 1)) break;
      top = c.ay1;
    }
    return top ?? w.topY;
  }

  isStanding(id) {
    const s = this.list[id];
    if (!s || s.state !== STANDING) return false;
    return s.topY() - s.base >= 10;
  }

  percent() {
    return this.total ? (100 * this.dead) / this.total : 0;
  }

  dispose() {
    this.geometry?.dispose();
    this.mesh?.dispose();
    for (const t of this.trimTypes.values()) {
      t.mesh?.geometry.dispose();
      t.mesh?.dispose();
      t.geometry.dispose();
    }
  }
}

export const STATE = { STANDING, COLLAPSING, DOWN, ALIVE, FALLING, RUBBLE, GONE };
