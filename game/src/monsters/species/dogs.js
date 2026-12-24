// Shared builder for the other dogs. They stand on Pumpkin's frame; each brings a head shape, ears, coat and fluff.
import * as THREE from 'three';
import { Clay } from '../lib/sdf.js';
import { addSkinned, addStamped, addEyes, addLids, addPawDetails, pawClay, pawMatrix, makeSkeleton, limbJoints, mirror, SIDES, add3, V } from './common.js';
import { noise3, smooth, lerp } from '../lib/noise.js';
import pumpkin, { RIG as BASE, bodyClay, buildCollar } from './pumpkin.js';

export const HC = [0, 18.9, 1.25];
export const h = (x, y, z) => add3(HC, [x, y, z]);
const MOUTH = new THREE.Color(0x5c1a28);
const TONGUE = new THREE.Color(0xe9697f);

/** Head shapes. `nose` is the nose centre, `lip` the height of the mouth line, `eye` the left eye centre. */
export const HEADS = {
  // long soft muzzle, gentle stop, for the Lab mix and the golden
  retriever: {
    eye: [1.72, 0.42, 2.78], eyeR: 0.72, nose: [0, -0.78, 6.15], noseSize: [1.02, 0.76, 0.66], lip: -2.35, jaw: [0, -2.1, 0.9], tongue: [0, -2.7, 2.1], muzzleW: 1.5,
    head(c, o) {
      c.ellipsoid(h(0, 0.55, -0.2), [3.95, 3.55, 3.6], o({ k: 1.1 }));
      c.ellipsoid(h(0, -0.6, -1.2), [3.5, 3.2, 3.0], o({ k: 1.4 }));
      for (const [, s] of SIDES) {
        c.ellipsoid(h(s * 2.2, -1.1, 0.9), [1.85, 1.85, 2.2], o({ k: 1.1 }));
        c.ellipsoid(h(s * 0.85, -1.95, 4.45), [1.12, 1.0, 1.7], o({ k: 0.5 }));
        c.ellipsoid(h(s * 1.7, 1.42, 2.6), [1.25, 0.6, 0.95], o({ rot: [0, 0, -s * 10], k: 0.7 }));
        c.sphere(h(s * 1.74, 0.42, 3.36), 0.74, o({ sub: true, k: 0.32 }));
      }
      c.ellipsoid(h(0, -1.25, 3.7), [1.95, 1.4, 2.6], o({ k: 0.95 }));
      c.cone(h(0, 0.35, 2.9), h(0, -0.72, 5.5), 1.15, 0.92, o({ k: 0.8 }));
      c.cone(h(0, 4.0, 1.7), h(0, 1.4, 3.8), 0.14, 0.14, o({ sub: true, k: 0.8 }));
      c.ellipsoid(h(0, -2.95, 3.5), [1.3, 0.66, 2.5], o({ sub: true, k: 0.28 }));
    },
    jawShape(c, o) {
      c.ellipsoid(h(0, -2.78, 3.2), [1.28, 0.58, 2.3], o());
      c.sphere(h(0, -2.72, 4.7), 0.6, o({ k: 0.6 }));
      c.ellipsoid(h(0, -2.2, 3.6), [0.95, 0.42, 1.9], o({ sub: true, k: 0.22 }));
    },
  },
  // round skull, flat face and enormous eyes, for the Boston
  boston: {
    eye: [2.22, 0.0, 2.36], eyeR: 1.04, nose: [0, -0.72, 4.42], noseSize: [1.12, 0.72, 0.46], lip: -2.3, jaw: [0, -2.35, 0.8], tongue: [0, -2.9, 1.5], muzzleW: 2.0,
    head(c, o) {
      c.ellipsoid(h(0, 0.4, -0.1), [4.45, 3.95, 3.7], o({ k: 1.1 }));
      c.ellipsoid(h(0, -0.7, -1.2), [3.7, 3.2, 3.0], o({ k: 1.4 }));
      for (const [, s] of SIDES) {
        c.ellipsoid(h(s * 2.3, -1.55, 0.9), [2.0, 1.9, 2.1], o({ k: 1.1 }));
        c.ellipsoid(h(s * 1.12, -1.85, 3.1), [1.62, 1.35, 1.35], o({ k: 0.45 }));
        c.ellipsoid(h(s * 2.25, 1.5, 2.3), [1.5, 0.6, 1.0], o({ rot: [0, 0, -s * 14], k: 0.6 }));
        c.sphere(h(s * 2.36, 0.0, 3.2), 1.0, o({ sub: true, k: 0.32 }));
      }
      c.ellipsoid(h(0, -1.2, 2.9), [1.95, 1.4, 1.45], o({ k: 0.7 }));
      c.cone(h(0, 4.2, 1.8), h(0, 0.9, 3.7), 0.16, 0.16, o({ sub: true, k: 0.7 }));
      c.ellipsoid(h(0, -3.1, 2.4), [1.5, 0.6, 1.7], o({ sub: true, k: 0.28 }));
    },
    jawShape(c, o) {
      c.ellipsoid(h(0, -2.98, 2.1), [1.6, 0.66, 1.75], o());
      c.sphere(h(0, -2.85, 3.25), 0.72, o({ k: 0.6 }));
      c.ellipsoid(h(0, -2.36, 2.6), [1.15, 0.44, 1.4], o({ sub: true, k: 0.22 }));
    },
  },
};

/** Ears are a cupped sheet along a bent spine: B base, F bend, T tip (left side, head space). */
export const EARS = {
  drop: { B: [2.0, 2.55, -0.2], F: [5.35, 3.35, 0.35], T: [4.45, -2.9, 1.2], ear: [2.6, 2.6, -0.2], ear2: [4.35, 1.8, 0.4], facing: [1, 0.2, 0.42], cup: 0.5, width: (v) => (v < 0.45 ? lerp(2.2, 3.3, smooth(0, 0.45, v)) : 3.3 * Math.sqrt(Math.max(0, 1 - ((v - 0.45) / 0.55) ** 2.4))) + 0.14, fold: 0.62 },
  bat: { B: [2.0, 1.7, -0.3], F: [3.7, 5.4, -0.5], T: [5.0, 8.7, -0.4], ear: [2.5, 2.5, -0.3], ear2: [3.7, 5.4, -0.45], facing: [0.3, -0.05, 1], cup: -1.0, width: (v) => 4.3 * Math.pow(Math.max(0, 1 - v ** 2.4), 0.75) * (0.78 + 0.22 * smooth(0, 0.35, v)) + 0.1, fold: 0.75 },
};

function buildEar(ctx, e, side, suf, paint, fuzz) {
  const B = V(mirror(h(...e.B), side)), F = V(mirror(h(...e.F), side)), T = V(mirror(h(...e.T), side));
  const facing = new THREE.Vector3(side * e.facing[0], e.facing[1], e.facing[2]).normalize();
  const spine = (v, out) => {
    const a = (1 - v) * (1 - v), b = 2 * v * (1 - v), c = v * v;
    return out.set(B.x * a + F.x * b + T.x * c, B.y * a + F.y * b + T.y * c, B.z * a + F.z * b + T.z * c);
  };
  const tan = new THREE.Vector3(), across = new THREE.Vector3(), nrm = new THREE.Vector3(), p0 = new THREE.Vector3(), p1 = new THREE.Vector3();
  const at = (u, v, out, off) => {
    spine(Math.max(0, v - 0.02), p0); spine(Math.min(1, v + 0.02), p1);
    tan.subVectors(p1, p0).normalize();
    across.crossVectors(tan, facing).normalize();
    nrm.crossVectors(across, tan).normalize();
    if (nrm.dot(facing) < 0) nrm.negate();
    const s = u * 2 - 1;
    spine(v, out).addScaledVector(across, s * e.width(v) * 0.5);
    return out.addScaledVector(nrm, (1 - s * s) * e.cup * (1 - v * 0.6) + off * (0.25 + 0.75 * (1 - s ** 4)));
  };
  const front = (u, v, out) => at(u, v, out, 0.16), back = (u, v, out) => at(u, v, out, -0.22);
  const skin = (u, v) => { const w = smooth(0.15, e.fold, v); return [['ear' + suf, 1 - w], ['ear' + suf + '2', w]]; };
  const before = ctx.mesh.I.length;
  const a = front(0.5, 0.5, new THREE.Vector3()), b = front(0.7, 0.5, new THREE.Vector3()), c = front(0.5, 0.65, new THREE.Vector3());
  const flip = b.sub(a).cross(c.sub(a)).dot(facing) < 0;
  ctx.mesh.addSheet({
    cols: 12, rows: 18, front, back, skin, flip, surf: [0.66, 0, 0], fur: [e === EARS.drop ? 3 : -1, 3],
    colorFront: (u, v, col, p) => paint(col, p, u, v, true),
    colorBack: (u, v, col, p) => paint(col, p, u, v, false),
  });
  ctx.mesh.addTufts({ triStart: before, triEnd: ctx.mesh.I.length }, {
    count: Math.round(fuzz.count * ctx.q.tufts), width: fuzz.width, lift: 0.28, seed: 51 + side,
    length: () => fuzz.length, flow: (p, n, out) => out.set(side * 0.25, e.T[1] > e.B[1] ? 0.8 : -1, 0.1),
  });
}

function buildFace(ctx, H, look) {
  const nose = new THREE.SphereGeometry(1, 30, 22);
  const p = nose.attributes.position;
  const [nw, nh, nd] = H.noseSize;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    p.setXYZ(i, x * (nw + y * 0.16), y * nh - (y < 0 ? x * x * 0.08 : 0), z * nd);
  }
  nose.computeVertexNormals();
  ctx.mesh.addGeometry(nose, { matrix: new THREE.Matrix4().makeTranslation(...h(...H.nose)), bone: 'head', color: look.nose ?? 0x141116, surf: [0.24, 0, 0] });
  const nz = H.nose[2] + nd, ny = H.nose[1];
  for (const [, s] of SIDES) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...h(s * nw * 0.46, ny - 0.02, nz - 0.13)), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, s * 0.5, s * 0.5)), new THREE.Vector3(0.22, 0.17, 0.14));
    ctx.mesh.addGeometry(new THREE.SphereGeometry(1, 10, 8), { matrix: m, bone: 'head', color: 0x020102, surf: [0.7, 0, 0] });
  }
  const line = (pts, r) => ctx.mesh.addTube(pts.map(V), { radius: (t) => r * (1 - t * 0.45), radial: 5, segments: 12, color: look.mouthLine ?? 0x2a1a20, surf: [0.5, 0, 0], skin: () => 'head' });
  const W = H.muzzleW, L = H.lip;
  line([h(0, ny - nh * 0.7, nz - 0.2), h(0, (ny + L) / 2 - 0.1, nz - 0.26), h(0, L + 0.1, nz - 0.55)], 0.09);
  for (const [, s] of SIDES) {
    line([h(0, L + 0.1, nz - 0.55), h(s * W * 0.42, L - 0.28, nz - 0.85), h(s * W * 0.85, L - 0.3, nz - 1.7), h(s * W * 1.08, L + 0.05, nz - 2.8)], 0.09);
    for (let i = 0; i < 3; i++) {
      const a = V(h(s * (W * 0.72 + i * 0.12), L + 0.75 - i * 0.22, nz - 1.15 - i * 0.3));
      ctx.mesh.addTube([a, a.clone().add(new THREE.Vector3(s * 0.9, 0, 0.35)), a.clone().add(new THREE.Vector3(s * 1.9, -0.45, 0.2))], { radius: (t) => 0.035 * (1 - t * 0.8), radial: 3, segments: 6, color: look.whisker ?? 0xe8e2da, surf: [0.4, 0, 0.06], skin: () => 'head', capStart: false });
    }
  }
  const tooth = (at, dir, len, r, bone) => {
    const a = V(at), d = V(dir).normalize();
    ctx.mesh.addTube([a, a.clone().addScaledVector(d, len)], { radius: (t) => r * (1 - t * 0.9), radial: 5, segments: 3, color: 0xf7f2e6, surf: [0.25, 0, 0.04], skin: () => bone, capStart: false });
  };
  for (const [, s] of SIDES) {
    tooth(h(s * W * 0.5, L - 0.1, nz - 1.5), [0, -1, 0], 0.5, 0.16, 'head');
    tooth(h(s * W * 0.42, L - 0.5, nz - 1.9), [0, 1, 0], 0.36, 0.13, 'jaw');
  }
  // lolling tongue
  const jz = H.tongue[2];
  const tp = [h(0, L - 0.42, jz - 0.2), h(0, L - 0.2, jz + 0.9), h(0, L - 0.18, nz - 1.7), h(0, L - 0.36, nz - 1.15)].map(V);
  ctx.mesh.addTube(tp, {
    radius: (t) => [(0.5 + Math.sin(t * Math.PI * 0.75) * 0.5 - smooth(0.85, 1, t) * 0.2) * Math.min(1, W / 1.7), 0.19],
    radial: 12, segments: 14, skin: () => 'tongue', surf: [0.32, 0, 0.03], up: new THREE.Vector3(0, 1, 0),
    colorFn: (q, t, c) => { c.copy(TONGUE); if (Math.abs(q.x) < 0.09) c.multiplyScalar(0.72); },
  });
}

/**
 * spec: { id, height, head, ears, look: { body, head, paw, ear(c, p, u, v, front), nose, bean, claw, collar, surf },
 *         fur: { count, width, length(p) }, tail: { pts, radius(t), plume }, eyes, material, stance, ..., clips(lib) }
 */
export function makeDog(spec) {
  const H = HEADS[spec.head], E = EARS[spec.ears], look = spec.look;
  const surf0 = look.surf ?? 0.68;
  const tail = spec.tail?.pts || BASE.tail;
  const tailEnd = spec.tail?.end || [0, 14.8, -6.4];
  const RIG = { ...BASE, jaw: h(...H.jaw), tongue: h(...H.tongue), ear: h(...E.ear), ear2: h(...E.ear2), eye: h(...H.eye), tail };

  const wrap = (fn) => (x, y, z, nx, ny, nz, color, surf) => { surf[0] = surf0; surf[1] = 0; surf[2] = 0; fn(color, x, y, z); };
  const headPaint = (x, y, z, nx, ny, nz, color, surf) => {
    const lx = x - HC[0], ly = y - HC[1], lz = z - HC[2];
    surf[0] = surf0; surf[1] = 0; surf[2] = 0;
    look.head(color, lx, ly, lz);
    const m = Math.hypot(lx / (H.muzzleW * 0.85), (ly - H.lip + 0.55) / 0.72, (lz - H.nose[2] * 0.58) / (H.nose[2] * 0.42));
    if (m < 1.14 && ny < -0.15) { color.copy(MOUTH); surf[0] = 0.35; }
  };
  const jawPaint = (x, y, z, nx, ny, nz, color, surf) => {
    const lx = x - HC[0], ly = y - HC[1], lz = z - HC[2];
    surf[0] = surf0; surf[1] = 0; surf[2] = 0;
    (look.jaw || look.head)(color, lx, ly, lz);
    if (ny > 0.3 && Math.abs(lx) < H.muzzleW * 0.75 && lz < H.nose[2] - 1.0) { color.copy(MOUTH); surf[0] = 0.35; }
  };

  function build(ctx) {
    const o = (extra) => ({ bone: 'head', k: 0.8, ...extra });
    const hc = new Clay();
    H.head(hc, o);
    hc.cone(h(0, -1.7, -0.6), [0, 14.8, 0.2], 2.95, 3.4, { bone: 'neck', k: 1.3 });
    const jc = new Clay();
    H.jawShape(jc, (extra) => ({ bone: 'jaw', k: 0.45, ...extra }));

    const body = addSkinned(ctx, bodyClay(), 0.37, wrap(look.body), { joints: limbJoints(RIG, 1.15), soft: 0.45 });
    const head = addSkinned(ctx, hc, 0.225, headPaint, { soft: 0.65 });
    addSkinned(ctx, jc, 0.18, jawPaint, { iterations: 0 });

    const fur = spec.fur;
    ctx.mesh.addTufts(body, {
      count: Math.round(fur.count * ctx.q.tufts), width: fur.width, lift: fur.lift ?? 0.22, seed: 5,
      length: fur.body, flow: (p, n, out) => out.set(p.x * 0.1, -1, p.z > 1.2 ? 0.1 : -0.45),
    });
    ctx.mesh.addTufts(head, {
      count: Math.round(fur.count * 0.7 * ctx.q.tufts), width: fur.width * 0.72, lift: 0.22, seed: 15,
      length: (p) => {
        const ly = p.y - HC[1], lz = p.z - HC[2];
        if (lz > 2.0 && ly < 1.9) return 0;
        return fur.head(p.x, ly, lz);
      },
      flow: (p, n, out) => out.set(p.x * 0.5, p.y < HC[1] ? -1.2 : -0.4, -1),
    });

    // tail
    const pts = [new THREE.Vector3(0, 9.6, -2.2), ...tail.slice(1).map(V), V(tailEnd)];
    const n = tail.length;
    const before = ctx.mesh.I.length;
    ctx.mesh.addTube(pts, {
      radius: spec.tail.radius, radial: 14, segments: 26, surf: [surf0, 0, 0], fur: 2,
      skin: (t) => {
        const f = Math.min(n - 1, Math.max(0, t * n - 0.35));
        const i = Math.floor(f), u = smooth(0.2, 0.8, f - i);
        return i >= n - 1 ? [['tail' + (n - 1), 1]] : [['tail' + i, 1 - u], ['tail' + (i + 1), u]];
      },
      colorFn: (q, t, c) => look.body(c, q.x, q.y, q.z),
    });
    if (spec.tail.plume) {
      const samples = new THREE.CatmullRomCurve3(pts).getSpacedPoints(24);
      ctx.mesh.addTufts({ triStart: before, triEnd: ctx.mesh.I.length }, {
        count: Math.round(spec.tail.plume.count * ctx.q.tufts), width: 0.24, lift: 0.4, seed: 31, length: () => spec.tail.plume.length,
        flow: (q, nn, out) => {
          let bi = 0, bd = 1e9;
          for (let i = 0; i < samples.length; i++) { const d = samples[i].distanceToSquared(q); if (d < bd) { bd = d; bi = i; } }
          out.subVectors(samples[Math.min(24, bi + 1)], samples[Math.max(0, bi - 1)]).normalize();
          out.y -= 0.7; // the feathering hangs
          return out;
        },
      });
    }

    const handDir = V(RIG.arm.ha).sub(V(RIG.arm.fa)).normalize();
    const hands = [], feet = [];
    for (const [suf, s] of SIDES) {
      const hd = [handDir.x * s, handDir.y, handDir.z];
      const hm = pawMatrix(V(mirror(RIG.arm.ha, s)).addScaledVector(V(hd), 0.6).toArray(), hd);
      const fm = pawMatrix(mirror(RIG.leg.ft, s), [s * 0.14, 0, 1]);
      hands.push({ matrix: hm, bone: 'ha' + suf });
      feet.push({ matrix: fm, bone: 'ft' + suf });
      const claws = { clawColor: look.claw ?? 0x2a2428, beanColor: look.bean ?? 0x2a2228 };
      addPawDetails(ctx, { matrix: hm, bone: 'ha' + suf, clawBone: 'cl' + suf, size: 1.5, clawLength: 0.42, clawRadius: 0.13, ...claws });
      addPawDetails(ctx, { matrix: fm, bone: 'ft' + suf, size: 1.46, clawLength: 0.3, clawRadius: 0.11, ...claws });
    }
    const pp = wrap(look.paw || look.body);
    const stamps = [...addStamped(ctx, pawClay(1.5, { spread: 1.04 }), 0.25, hands, pp), ...addStamped(ctx, pawClay(1.46, { spread: 1.04 }), 0.25, feet, pp)];
    if (fur.paw) for (const r of stamps) ctx.mesh.addTufts(r, { count: Math.round(260 * ctx.q.tufts), width: 0.16, lift: 0.25, seed: 77, length: () => fur.paw, flow: (q, nn, out) => out.set(0, -0.6, 0.6) });

    buildFace(ctx, H, look);
    if (look.collar) {
      const neck = new Clay();
      neck.cone([0, 14.3, 0.1], [0, 17.6, 0.8], 3.45, 3.0, { k: 1.3 });
      neck.cone(h(0, -1.7, -0.6), [0, 14.8, 0.2], 2.95, 3.4, { k: 1.3 });
      neck.ellipsoid([0, 13.1, 0.15], [4.0, 3.0, 3.2], { k: 1.4 });
      neck.ellipsoid([0, 12.8, 1.7], [3.0, 2.7, 2.05], { k: 1.1 });
      buildCollar(ctx, [neck], look.collar);
    }
    for (const [suf, s] of SIDES) buildEar(ctx, E, s, suf, look.ear, { count: fur.earCount ?? 260, width: fur.earWidth ?? 0.09, length: fur.ear ?? 0.26 });

    addEyes(ctx, { center: RIG.eye, radius: H.eyeR, yaw: spec.head === 'boston' ? 15 : 9 });
    addLids(ctx, {
      center: RIG.eye, radius: H.eyeR * 1.05, yaw: spec.head === 'boston' ? 15 : 9, surf: [surf0, 0, 0], rim: look.rim ?? 0x0a0608,
      colorFn: (q, nn, c) => { look.head(c, q.x, q.y - HC[1], q.z - HC[2]); c.multiplyScalar(0.82); },
    });
    look.extras?.(ctx, h);
    void noise3;
  }

  const mz = H.nose[2] + H.noseSize[2];
  return {
    ...pumpkin,
    ...spec.model,
    id: spec.id,
    skeleton: makeSkeleton(RIG),
    build,
    sockets: { ...pumpkin.sockets, mouth: ['head', h(0, H.lip, mz)], eyes: ['head', h(0, H.eye[1], H.eye[2] + 1)], tail: ['tail' + (tail.length - 1), tailEnd] },
    clips(lib) { pumpkin.clips(lib); spec.clips?.(lib); },
  };
}
