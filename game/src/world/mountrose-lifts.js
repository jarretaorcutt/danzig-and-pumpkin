// Ropeways: steel towers that are ordinary breakable buildings, a cable strung between them, and cabins or chairs that are
// ordinary props hanging from it, so they can be knocked off, brought down with a tower, or plucked and thrown.
import * as THREE from 'three';
import { Geo } from './util.js';
import { STYLE, ANIM } from './kit.js';
import { strut, piece } from './parts.js';
import { landHeight } from './mountrose-mountain.js';

const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _d = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const SEG = 5;                       // straight bits of cable per span

/** One steel tower with a crossarm and sheaves. Returns its structure. */
function tower(C, name, x, z, h, half, color) {
  const base = landHeight(x, z), s = C.sys.create(name, { x, z, base, climbable: false, collapseFrac: 0.4, levelFrac: 0.34, maxCant: 2 });
  const n = Math.max(3, Math.round(h / 6)), step = h / n, col = new THREE.Color(color), cells = [];
  for (let j = 0; j < n; j++) {
    const w = 2.5 - 0.7 * (j / n), c = s.cell(x, base + (j + 0.5) * step, z, w, step, w, { level: j, col: 'mast', hp: 34, color: col, style: STYLE.STONE, faces: j === n - 1 ? 55 : 51 });
    if (j) c.down.push(cells[j - 1].i);
    cells.push(c);
    if (j) C.sys.trim('box', { x, y: base + j * step, z, sx: w + 0.7, sy: 0.35, sz: w + 0.7, color: 0x5c6470, cell: c });
  }
  const top = cells[n - 1], y = base + h;
  C.sys.trim('box', { x, y: base + 0.8, z, sx: 4.6, sy: 1.8, sz: 4.6, color: 0x8b8e96, cell: cells[0] });
  C.sys.trim('box', { x, y: base + 1.9, z, sx: 5, sy: 0.6, sz: 5, color: 0xe4eeff, cell: cells[0] });
  C.sys.trim('box', { x, y: y + 0.3, z, sx: half * 2 + 3, sy: 1.1, sz: 1.5, color, cell: top });
  C.sys.trim('box', { x, y: y + 1.05, z, sx: half * 2 + 3.2, sy: 0.5, sz: 1.8, color: 0xe4eeff, cell: top });
  for (const o of [-1, 1]) {
    strut(C, 'box', [x, y - 4, z], [x + o * half * 0.8, y, z], 0.5, { color, cell: top });
    C.sys.trim('box', { x: x + o * half, y: y - 0.35, z, sx: 0.7, sy: 0.7, sz: 5.4, color: 0x3c434f, cell: top });
    if (!C.low) for (let i = -2; i <= 2; i++) C.sys.trim('cyl', { x: x + o * half, y: y - 0.75, z: z + i * 1.1, rz: Math.PI / 2, sx: 1, sy: 0.4, sz: 1, color: 0x20242c, cell: top });
  }
  // a ladder, padding against careless skiers, and a lamp on top
  if (!C.low) { C.sys.trim('box', { x: x + 1.5, y: base + h * 0.5, z, sx: 0.16, sy: h * 0.92, sz: 0.7, color: 0x9aa2ae, cell: cells[1] }); C.sys.trim('box', { x, y: base + 4, z, sx: 3.3, sy: 3, sz: 3.3, color: 0xffb020, cell: cells[0] }); }
  if (C.night) C.sys.trim('bulb', { x, y: y + 2, z, sx: 1.1, sy: 1.1, sz: 1.1, color: 0xff4030, boost: 2, cell: top, anim: [ANIM.BLINK, x * 0.1 + z * 0.01, 0.5] });
  piece(C, 'drift', { x: x + 1, y: base - 0.1, z: z + 1, sx: 9, sy: 1.4, sz: 7, color: 0xdce8fc });
  return s;
}

/**
 * A line running north from a base station at z0 up the mountain.
 * o: { name, label, x, half (from centre to each cable), kind, hang (cable to middle of the prop), low (cable height at the base), z0,
 *      stops: [[z, height]...] towers, end: [z, height], spacing, speed, colors, color, station: structure at the bottom }
 */
export function liftLine(C, o) {
  const { x, half, hang } = o;
  const pts = [{ z: o.z0, y: landHeight(x, o.z0) + o.low, s: o.station }];
  const far = new Geo();
  o.stops.forEach(([z, h], i) => {
    const y = landHeight(x, z) + h - 1.1;
    if (z > -236) pts.push({ z, y, s: tower(C, `${o.name}-tower-${i + 1}`, x, z, h, half, o.color) });
    else {
      pts.push({ z, y, s: null });
      const b = y - h + 1;
      far.box(2, h, 2, o.color, { x, y: b + h / 2, z });
      far.box(half * 2 + 3, 1.1, 1.5, o.color, { x, y: y + 1.3, z });
      far.box(half * 2 + 3, 0.5, 1.9, 0xe4eeff, { x, y: y + 2, z });
      for (const k of [-1, 1]) far.box(0.7, 0.8, 5, 0x3c434f, { x: x + k * half, y: y + 0.5, z });
    }
  });
  const [ez, eh] = o.end, ey = landHeight(x, ez) + eh;
  pts.push({ z: ez, y: ey, s: null });
  // the top station: a small shed on stilts with a roof full of snow
  far.box(half * 2 + 7, 5, 13, 0x7a5236, { x, y: ey + 1, z: ez - 5 });
  far.add(new THREE.CylinderGeometry(0.01, half + 6, 5, 4, 1).rotateY(Math.PI / 4), 0xe8f0ff, { x, y: ey + 6, z: ez - 5, sz: 1.3 });
  far.box(half * 2 + 3, eh + 3, 9, 0x6a6e78, { x, y: ey - eh / 2 - 2, z: ez - 5 });
  const farMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), farMesh = new THREE.Mesh(far.build(), farMat);
  farMesh.name = `world-${o.name}-far`;
  C.group.add(farMesh);
  C.disposables.push(farMesh.geometry, farMat);

  // running length, bottom to top
  let len = 0;
  for (let i = 0; i < pts.length; i++) { if (i) len += Math.hypot(pts[i].z - pts[i - 1].z, pts[i].y - pts[i - 1].y); pts[i].l = len; }
  const spans = pts.length - 1, down = new Array(spans).fill(0), cut = new Array(spans).fill(false);
  const sagOf = (i) => (pts[i + 1].l - pts[i].l) * 0.028;
  let spanAt = 0;
  /** Cable position at length l into (z, y) of `out`; remembers the span in spanAt. */
  const along = (l, out) => {
    let i = 0;
    while (i < spans - 1 && l > pts[i + 1].l) i++;
    const a = pts[i], b = pts[i + 1], t = (l - a.l) / (b.l - a.l);
    spanAt = i;
    out.z = a.z + (b.z - a.z) * t;
    out.y = a.y + (b.y - a.y) * t - 4 * sagOf(i) * t * (1 - t);
    return out;
  };

  // --- cable
  const geo = new THREE.BoxGeometry(1, 1, 1), mat = new THREE.MeshStandardMaterial({ color: 0x23272f, roughness: 0.6, metalness: 0.3 });
  const rope = new THREE.InstancedMesh(geo, mat, spans * SEG * 2);
  rope.name = `world-${o.name}-cable`;
  rope.frustumCulled = false;
  rope.castShadow = false;
  C.group.add(rope);
  C.disposables.push(geo, mat, rope);
  const A = { z: 0, y: 0 }, B = { z: 0, y: 0 };
  const string = (i) => {
    // t: seconds since this span let go; it whips down and lies on the snow
    const t = down[i], drop = 34 * t * t;
    for (let k = 0; k < SEG; k++) {
      const a = pts[i], b = pts[i + 1];
      along(a.l + (b.l - a.l) * (k / SEG) + 1e-3, A);
      along(a.l + (b.l - a.l) * ((k + 1) / SEG) - 1e-3, B);
      const ya = Math.max(landHeight(x, A.z) + 0.3, A.y - drop), yb = Math.max(landHeight(x, B.z) + 0.3, B.y - drop);
      _d.set(0, yb - ya, B.z - A.z);
      const n = _d.length();
      _q.setFromUnitVectors(UP, _d.divideScalar(n));
      for (const side of [0, 1]) rope.setMatrixAt((i * SEG + k) * 2 + side, _m.compose(_p.set(x + (side ? half : -half), (ya + yb) / 2, (A.z + B.z) / 2), _q, _s.set(0.34, n + 0.2, 0.34)));
    }
    rope.instanceMatrix.needsUpdate = true;
  };
  for (let i = 0; i < spans; i++) string(i);

  // --- cabins, up one side and down the other
  const loop = len * 2, n = Math.floor(loop / o.spacing), cars = [];
  for (let i = 0; i < n; i++) {
    const p = C.props.add(o.kind, x, o.z0, { y: 0, color: o.colors[i % o.colors.length] });
    cars.push({ p, u: (i / n) * loop, hung: true, a: 0, va: 0, roll: 0, vr: 0, span: 0 });
  }
  const place = (c) => {
    const up = c.u < len, l = up ? c.u : loop - c.u;
    along(l, A);
    c.span = spanAt;
    const p = c.p;
    // swing about the cable
    p.x = x + (up ? half : -half) + Math.sin(c.roll) * hang;
    p.y = A.y - Math.cos(c.roll) * Math.cos(c.a) * hang;
    p.z = A.z + Math.sin(c.a) * hang;
    p.q.setFromEuler(_e.set(-c.a, up ? Math.PI : 0, up ? -c.roll : c.roll, 'YXZ'));
    if (p.inst >= 0) C.props._write(p);
  };
  for (const c of cars) place(c);

  let speed = o.speed, dead = false;
  const line = { label: o.label, cars, x, half, dead: () => dead, lost: null };
  C.anims.push((dt, time, camera, focus) => {
    if (!dt) return;
    // a tower or the station has gone: the line stops for good and both spans next to it come down
    for (let i = 0; i < pts.length; i++) {
      const s = pts[i].s;
      if (!s || s.state === 0 || pts[i].gone) continue;
      pts[i].gone = dead = true;
      for (const j of [i - 1, i]) if (j >= 0 && j < spans && !cut[j]) cut[j] = true;
    }
    for (let i = 0; i < spans; i++) if (cut[i] && down[i] < 1.4) { down[i] += dt; string(i); }

    // it also waits politely while a monster is standing in the way
    let want = dead ? 0 : o.speed;
    if (!dead && focus) for (const f of focus) {
      if (Math.abs(f.x - x) > half + 9) continue;
      for (const c of cars) if (c.hung && c.p.alive && Math.abs(c.p.z - f.z) < 9 && Math.abs(c.p.x - f.x) < 9 && c.p.y - f.y < 20 && c.p.y - f.y > -14) want = 0;
    }
    const was = speed;
    speed += (want - speed) * Math.min(1, dt * 2.2);
    const jolt = (speed - was) * 0.02;
    for (const c of cars) {
      if (!c.hung) continue;
      const p = c.p;
      if (!p.alive || p.flying) { c.hung = false; line.lost?.(p); continue; }
      if (cut[c.span]) {
        c.hung = false;
        C.props._launch(p, (C.props.rand() - 0.5) * 8, 2 + C.props.rand() * 4, (C.props.rand() - 0.5) * 8);
        line.lost?.(p);
        continue;
      }
      c.u += speed * dt;
      if (c.u >= loop) c.u -= loop;
      c.va += (-c.a * 9 - c.va * 0.7) * dt + (c.u < len ? jolt : -jolt);
      c.vr += (-c.roll * 9 - c.vr * 0.7) * dt;
      c.a += c.va * dt;
      c.roll += c.vr * dt;
      place(c);
    }
  });
  /** A blow nearby sets the cabins swinging. */
  line.shake = (center, radius, power) => {
    for (const c of cars) {
      if (!c.hung || !c.p.alive || c.p.flying) continue;
      const dx = c.p.x - center.x, dy = c.p.y - center.y, dz = c.p.z - center.z, d = Math.hypot(dx, dy, dz);
      if (d > radius * 2.4 + 8) continue;
      const k = Math.min(1.6, power * 0.03) * (1 - d / (radius * 2.4 + 9));
      c.vr = Math.max(-1.9, Math.min(1.9, c.vr + Math.sign(dx || 1) * k));
      c.va = Math.max(-1.6, Math.min(1.6, c.va + Math.sign(dz || 1) * k * 0.7));
    }
  };
  return line;
}
