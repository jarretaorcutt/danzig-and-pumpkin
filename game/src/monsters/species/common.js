// Shared body parts: skeleton layout, clay surfaces, eyes, lids, paws, claws.
import * as THREE from 'three';
import { Clay } from '../lib/sdf.js';
import { skinClay } from '../lib/builder.js';

export const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
export const mirror = (p, side) => [p[0] * side, p[1], p[2]];
export const SIDES = [['L', 1], ['R', -1]];
export const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

/** Build the bone list from left-side landmarks. Returns [[name, parent, [x,y,z]], ...]. */
export function makeSkeleton(s) {
  const out = [['body', null, [0, 0, 0]], ['hips', 'body', s.hips], ['spine', 'hips', s.spine], ['chest', 'spine', s.chest]];
  let parent = 'chest';
  s.necks.forEach((p, i) => {
    const name = i === 0 ? 'neck' : `neck${i + 1}`;
    out.push([name, parent, p]);
    parent = name;
  });
  out.push(['head', parent, s.head]);
  if (s.jaw) out.push(['jaw', 'head', s.jaw]);
  if (s.tongue) out.push(['tongue', 'jaw', s.tongue]);
  for (const [suf, side] of SIDES) {
    if (s.ear) {
      out.push(['ear' + suf, 'head', mirror(s.ear, side)]);
      if (s.ear2) out.push(['ear' + suf + '2', 'ear' + suf, mirror(s.ear2, side)]);
    }
    if (s.eye) {
      out.push(['eye' + suf, 'head', mirror(s.eye, side)]);
      if (s.lids !== false) {
        out.push(['lidU' + suf, 'head', mirror(s.eye, side)]);
        out.push(['lidL' + suf, 'head', mirror(s.eye, side)]);
      }
    }
    if (s.arm) {
      out.push(['ua' + suf, 'chest', mirror(s.arm.ua, side)]);
      out.push(['fa' + suf, 'ua' + suf, mirror(s.arm.fa, side)]);
      out.push(['ha' + suf, 'fa' + suf, mirror(s.arm.ha, side)]);
      out.push(['cl' + suf, 'ha' + suf, mirror(s.arm.cl, side)]);
    }
    if (s.leg) {
      out.push(['th' + suf, 'hips', mirror(s.leg.th, side)]);
      out.push(['sh' + suf, 'th' + suf, mirror(s.leg.sh, side)]);
      out.push(['mt' + suf, 'sh' + suf, mirror(s.leg.mt, side)]);
      out.push(['ft' + suf, 'mt' + suf, mirror(s.leg.ft, side)]);
    }
  }
  let tp = 'hips';
  (s.tail || []).forEach((p, i) => { out.push([`tail${i}`, tp, p]); tp = `tail${i}`; });
  for (const b of s.extra || []) out.push(b);
  return out;
}

/** Joint falloff spheres used to keep limb weights local. */
export function limbJoints(s, scale = 1) {
  return {
    armL: [s.arm.ua, 3.2 * scale], armR: [mirror(s.arm.ua, -1), 3.2 * scale],
    legL: [s.leg.th, 5 * scale], legR: [mirror(s.leg.th, -1), 5 * scale],
  };
}

/** Polygonise a clay, skin it to the skeleton and add it to the main mesh. */
export function addSkinned(ctx, clay, voxel, paint, { joints = {}, soft = 0.5, iterations = 2, aoStrength = 1 } = {}) {
  const mesh = clay.polygonise(voxel * ctx.q.voxel);
  const skin = skinClay(mesh, clay, ctx.boneIndex, { soft, joints, iterations });
  return ctx.mesh.addClay(mesh, skin, paint, { aoStrength });
}

/** Polygonise a clay once in local space and stamp it rigidly to bones with the given matrices. */
export function addStamped(ctx, clay, voxel, stamps, paint, { aoStrength = 1 } = {}) {
  const mesh = clay.polygonise(voxel * ctx.q.voxel);
  const n = mesh.positions.length / 3;
  const v = new THREE.Vector3(), m3 = new THREE.Matrix3();
  const out = [];
  for (const { matrix, bone } of stamps) {
    const flip = matrix.determinant() < 0;
    m3.getNormalMatrix(matrix);
    const positions = new Float32Array(n * 3), normals = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      v.fromArray(mesh.positions, i * 3).applyMatrix4(matrix).toArray(positions, i * 3);
      v.fromArray(mesh.normals, i * 3).applyMatrix3(m3).normalize().toArray(normals, i * 3);
    }
    let indices = mesh.indices;
    if (flip) {
      indices = mesh.indices.slice();
      for (let t = 0; t < indices.length; t += 3) { const a = indices[t + 1]; indices[t + 1] = indices[t + 2]; indices[t + 2] = a; }
    }
    const index = new Uint16Array(n * 4), weight = new Float32Array(n * 4);
    const bi = ctx.mesh.bone(bone);
    for (let i = 0; i < n; i++) { index[i * 4] = bi; weight[i * 4] = 1; }
    out.push(ctx.mesh.addClay({ positions, normals, indices, ao: mesh.ao }, { index, weight }, paint, { aoStrength }));
  }
  return out;
}

/** Glossy eyeballs; yaw splays the gaze outward, in degrees. */
export function addEyes(ctx, { center, radius, yaw = 8, pitch = 0, squashZ = 1, bone = null, segments = 26 }) {
  for (const [suf, side] of SIDES) {
    const c = mirror(center, side);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-pitch * Math.PI / 180, side * yaw * Math.PI / 180, 0, 'YXZ'));
    const geo = new THREE.SphereGeometry(radius, segments, Math.round(segments * 0.75));
    geo.rotateX(Math.PI / 2);
    geo.scale(1, 1, squashZ);
    const m = new THREE.Matrix4().compose(V(c), q, new THREE.Vector3(1, 1, 1));
    ctx.eyes.addGeometry(geo, {
      matrix: m, bone: bone || 'eye' + suf, color: 0xffffff, surf: [0.1, 0, 0],
      extraFn: (p, lx, ly, lz) => [lx / radius, ly / radius, lz / (radius * squashZ)],
    });
  }
}

/**
 * Eyelids: shell caps hinged at the eye centre. The upper cap covers the top half at angle 0,
 * positive rotation closes it.
 */
export function addLids(ctx, { center, radius, colorFn, yaw = 8, surf = [0.75, 0, 0], lower = true, rim = null }) {
  for (const [suf, side] of SIDES) {
    const c = mirror(center, side);
    const m = new THREE.Matrix4().compose(V(c), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, side * yaw * Math.PI / 180, 0)), new THREE.Vector3(1, 1, 1));
    const up = new THREE.SphereGeometry(radius, 24, 9, -0.35, Math.PI + 0.7, 0, Math.PI * 0.5);
    ctx.mesh.addGeometry(up, { matrix: m, bone: 'lidU' + suf, surf, colorFn: (p, n, col) => colorFn(p, n, col, side, true) });
    // dark lash line along the lid edge
    if (rim !== null) {
      const t = new THREE.TorusGeometry(radius * 0.995, radius * 0.07, 6, 24, Math.PI);
      t.rotateX(Math.PI / 2);
      ctx.mesh.addGeometry(t, { matrix: m, bone: 'lidU' + suf, color: rim, surf: [0.6, 0, 0] });
    }
    if (lower) {
      const lo = new THREE.SphereGeometry(radius * 0.99, 24, 8, -0.35, Math.PI + 0.7, Math.PI * 0.5, Math.PI * 0.5);
      ctx.mesh.addGeometry(lo, { matrix: m, bone: 'lidL' + suf, surf, colorFn: (p, n, col) => colorFn(p, n, col, side, false) });
      if (rim !== null) {
        const t = new THREE.TorusGeometry(radius * 0.985, radius * 0.05, 6, 24, Math.PI);
        t.rotateX(Math.PI / 2);
        ctx.mesh.addGeometry(t, { matrix: m, bone: 'lidL' + suf, color: rim, surf: [0.6, 0, 0] });
      }
    }
  }
}

/** A paw sculpted around the origin: pointing +Z, sole facing -Y. */
export function pawClay(size = 1, { toes = 4, spread = 1 } = {}) {
  const c = new Clay();
  const s = size;
  c.ellipsoid([0, 0, 0.15 * s], [1.22 * s * spread, 0.82 * s, 1.15 * s], { k: 0.5 * s });
  c.sphere([0, 0.15 * s, -0.55 * s], 0.82 * s, { k: 0.6 * s });
  for (let i = 0; i < toes; i++) {
    const u = toes === 1 ? 0 : (i / (toes - 1)) * 2 - 1;
    const x = u * 0.88 * s * spread;
    const z = (1.12 - Math.abs(u) * 0.34) * s;
    c.ellipsoid([x, -0.22 * s, z], [0.4 * s, 0.5 * s, 0.56 * s], { k: 0.16 * s });
  }
  return c;
}

/** Claws and toe pads for a paw placed with `matrix` on `bone`. */
export function addPawDetails(ctx, { matrix, bone, clawBone = bone, size = 1, toes = 4, spread = 1, clawColor, beanColor, clawLength = 0.75, clawRadius = 0.16 }) {
  const s = size;
  const tmp = new THREE.Vector3();
  for (let i = 0; i < toes; i++) {
    const u = toes === 1 ? 0 : (i / (toes - 1)) * 2 - 1;
    const x = u * 0.88 * s * spread;
    const z = (1.12 - Math.abs(u) * 0.34) * s;
    const pts = [
      [x, -0.2 * s, z + 0.38 * s],
      [x * 1.04, -0.22 * s, z + (0.38 + clawLength * 0.55) * s],
      [x * 1.06, -0.55 * s, z + (0.38 + clawLength) * s],
    ].map((p) => tmp.set(p[0], p[1], p[2]).applyMatrix4(matrix).clone());
    ctx.mesh.addTube(pts, { radius: (t) => clawRadius * s * (1 - t * 0.93), radial: 5, segments: 4, color: clawColor, surf: [0.3, 0.05, 0], skin: () => clawBone, capStart: false });
    const bean = new THREE.SphereGeometry(0.3 * s, 8, 6);
    const bm = matrix.clone().multiply(new THREE.Matrix4().makeTranslation(x, -0.6 * s, z + 0.06 * s)).multiply(new THREE.Matrix4().makeScale(0.95, 0.5, 1.1));
    ctx.mesh.addGeometry(bean, { matrix: bm, bone, color: beanColor, surf: [0.45, 0, 0] });
  }
  const pad = new THREE.SphereGeometry(0.62 * s, 10, 8);
  const pm = matrix.clone().multiply(new THREE.Matrix4().makeTranslation(0, -0.66 * s, 0.05 * s)).multiply(new THREE.Matrix4().makeScale(1.15, 0.38, 0.95));
  ctx.mesh.addGeometry(pad, { matrix: pm, bone, color: beanColor, surf: [0.45, 0, 0] });
}

/**
 * A membrane fin along a path. nodes = [{ p: [x,y,z], up: [x,y,z], h: height, bone }]. The crest is
 * scalloped between `spines` ribs.
 */
export function addFin(ctx, nodes, { spines = 10, scallop = 0.34, thick = 0.09, colorBase, colorEdge, glow = 0.1, rows = 5, cols = 0, spineColor = null }) {
  const curve = new THREE.CatmullRomCurve3(nodes.map((n) => V(n.p)), false, 'catmullrom', 0.5);
  const last = nodes.length - 1;
  const lerpNode = (u) => {
    const f = Math.min(last - 1e-4, Math.max(0, u * last));
    const i = Math.floor(f);
    return { a: nodes[i], b: nodes[i + 1], t: f - i };
  };
  const up = new THREE.Vector3(), side = new THREE.Vector3(), tan = new THREE.Vector3();
  const at = (u, v, out, off) => {
    const { a, b, t } = lerpNode(u);
    up.set(...a.up).lerp(V(b.up), t).normalize();
    curve.getPoint(u, out);
    curve.getTangent(u, tan);
    side.crossVectors(tan, up).normalize();
    const hgt = a.h + (b.h - a.h) * t;
    const s = Math.abs(Math.sin(u * spines * Math.PI));
    const crest = 1 - scallop * Math.pow(s, 0.7);
    out.addScaledVector(up, hgt * v * crest).addScaledVector(side, off * (1 - v * 0.8));
    return out;
  };
  const skin = (u) => {
    const { a, b, t } = lerpNode(u);
    if (a.bone === b.bone) return a.bone;
    return [[a.bone, 1 - t], [b.bone, t]];
  };
  const color = (u, v, c) => {
    c.copy(colorBase).lerp(colorEdge, Math.pow(v, 1.4));
    const s = Math.abs(Math.sin(u * spines * Math.PI));
    if (spineColor && s < 0.28) c.lerp(spineColor, 0.75);
  };
  ctx.mesh.addSheet({
    cols: cols || spines * 6, rows, skin, surf: [0.3, 0.1, glow],
    front: (u, v, out) => at(u, v, out, thick * 2.4),
    back: (u, v, out) => at(u, v, out, -thick * 2.4),
    colorFront: color,
  });
}

/** Matrix placing a +Z-forward paw at pos so that +Z follows `dir`. */
export function pawMatrix(pos, dir, side = 1) {
  const f = new THREE.Vector3(dir[0], dir[1], dir[2]).normalize();
  const r = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), f);
  if (r.lengthSq() < 1e-4) r.set(1, 0, 0);
  r.normalize();
  const u = new THREE.Vector3().crossVectors(f, r);
  const m = new THREE.Matrix4().makeBasis(r, u, f);
  m.setPosition(pos[0], pos[1], pos[2]);
  void side;
  return m;
}
