// The costumes: what each one is made of. Names, goals and unlocking are in wardrobe.js, the tools in lib/tailor.js.
// Units are the species' own (about 25 tall), the monster's left is +x and it faces +z.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Tailor } from './lib/tailor.js';
import { INK } from './lib/cloth.js';
import { along } from './lib/builder.js';
import { clamp, lerp, noise3, rng, smooth } from './lib/noise.js';

const PI = Math.PI, SIDES = [1, -1];
const CLOTH = [0.86, 0, 0], WOOL = [0.95, 0, 0], LEATHER = [0.4, 0, 0], SATIN = [0.36, 0.05, 0], PLASTIC = [0.22, 0, 0], GOLD = [0.24, 0.85, 0.01], CHROME = [0.2, 0.85, 0], GLASS = [0.06, 0.35, 0];
const BLACK = 0x15131a, WHITE = 0xf2efe8, GOLDEN = 0xf2b632, SILVER = 0xc9d0da, RED = 0xc8182c, NAVY = 0x1b2c5c;
const V = (p) => new THREE.Vector3(...p);
const ball = (r, n = 12) => new THREE.SphereGeometry(r, n, Math.round(n * 0.7));
const box = (w, h, d, r = 0.12) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
const tone = (hex, k) => new THREE.Color(hex).multiplyScalar(k);
const colorOf = new Map();
const C = (hex) => { let c = colorOf.get(hex); if (!c) colorOf.set(hex, c = new THREE.Color(hex)); return c; };

// ------------------------------------------------------------------ garments

/**
 * A shirt, jacket or vest. hem / neck: heights; z, tilt: the neck line's middle and how far its front dips (degrees);
 * sleeve: length down the arm, or null for none; open: (y) => half width of the gap at the front.
 */
const climb = (t, v, z) => t.rise * v.x * v.x / (v.x * v.x + (v.z - z) ** 2 + 0.01);
const top = (t, { hem, neck, z = 0.4, tilt = 12, sleeve = null, open = null, hole = 0.42 }) => {
  const c = Math.cos(tilt * PI / 180), s = Math.sin(tilt * PI / 180);
  return (v) => {
    let d = Math.min((neck + climb(t, v, z) - v.y) * c - (v.z - z) * s, v.y - hem, (0.5 - v.leg) * 3, (0.35 - v.tail) * 3, (0.6 - v.head) * 3);
    if (sleeve === null) d = Math.min(d, (hole - v.arm) * 2.6);
    else if (v.arm > 0.5) d = Math.min(d > -0.5 ? 9 : d, sleeve - v.s);
    if (open && v.z > 0 && v.arm < 0.5) d = Math.min(d, Math.abs(v.x) - open(v.y));
    return d;
  };
};
const cuffBand = (a, b) => (v) => (v.arm > 0.6 ? Math.min(v.s - a, b - v.s) : -9);

/** A print or badge laid on the cloth: round (r) or square (w, h), at the front (z > 0) or the back. */
function badge(t, { x = 0, y, w, h = w, ink, color = 0xffffff, pad = 0.4, round = false, back = false, surf = CLOTH, trim = null }) {
  const side = back ? -1 : 1;
  t.with({ ink: ink ? [ink, 0] : null, uv: (px, py) => [((px - x) * side) / w + 0.5, (py - y) / h + 0.5] }, () => t.shell({
    inside: (v) => (v.nz * side < 0.05 || v.z * side < 0 || v.arm > 0.5 || v.head > 0.5 ? -9
      : round ? w / 2 - Math.hypot(v.x - x, (v.y - y) * w / h) : Math.min(w / 2 - Math.abs(v.x - x), h / 2 - Math.abs(v.y - y))),
    pad, color, surf, trim, cull: false,
  }));
}

const buttons = (t, list, { r = 0.24, color = GOLDEN, surf = GOLD, pad = 0.35, set = 'torso' } = {}) => {
  for (const [x, y] of list) { const h = t.front(x, y, set); if (h) t.add(ball(r, 8), { matrix: along(V(h.p).addScaledVector(V(h.n), pad).toArray(), h.n, [1, 0.5, 1]), color, surf, skin: t.skinAt(h.i) }); }
};

const belt = (t, { y, tilt = 0, z = -0.3, h = 0.8, color = BLACK, surf = LEATHER, out = 0.5, buckle = GOLDEN, ink = [INK.leather, 0.3] }) => {
  const ring = t.ring({ y, z, tilt, set: 'torso', ease: 4 });
  t.with({ ink }, () => t.wrap(ring, { section: [[0, -h / 2], [out, -h / 2], [out + 0.08, 0], [out, h / 2], [0, h / 2]], color, surf }));
  if (buckle) {
    const f = t.ringAt(ring, 0), m = new THREE.Matrix4().makeTranslation(f.p[0], f.p[1], f.p[2] + out + 0.06);
    t.add(box(h * 1.5, h * 1.35, 0.3, 0.14), { matrix: m, color: buckle, surf: GOLD, skin: f.skin });
    t.add(box(h * 0.8, h * 0.65, 0.34, 0.1), { matrix: m, color, surf, skin: f.skin });
  }
  return ring;
};

/** Beanie and other close caps: the head's own shape above a tilted line. */
function beanie(t, { y, z = 0.8, tilt = 18, color, cuff = null, cuffH = 1.2, pom = null, pomR = 1.0, scale = 0.42, pad = 0.4, stripes = null }) {
  const c = Math.cos(tilt * PI / 180), s = Math.sin(tilt * PI / 180), d = (v) => (v.head + v.neck < 0.5 ? -9 : (v.y - y) * c - (v.z - z) * s);
  t.with({ ink: [INK.knit, scale] }, () => {
    t.shell({ inside: d, pad: (v) => pad + 0.25 * smooth(1, 4, d(v)), color: stripes ? (v, col) => col.set(stripes[Math.max(0, Math.floor(d(v) / 0.75)) % stripes.length]) : color, surf: WOOL });
    t.shell({ inside: (v) => Math.min(d(v) + 0.05, cuffH - d(v)), pad: (v) => pad + 0.12 + 0.3 * Math.sqrt(Math.max(0, Math.sin(PI * clamp((d(v) + 0.05) / cuffH)))), color: cuff ?? color, surf: WOOL, cull: false });
  });
  if (pom !== null) { const h = t.top(0, z - 0.6); if (h) pompom(t, [h.p[0], h.p[1] + pad + pomR * 0.75, h.p[2]], pomR, pom); }
}

/** A tall knitted hat with a turned-up cuff, for heads too bumpy for a close cap. */
function knitHat(t, { r, high, tilt = 0, z = 0.4, slide = true, color, stripe, cuff }) {
  const at = t.seat(r, { tilt, z, slide }), H = Math.max(high, at.rise + 0.5), m = at.matrix, a = C(color), b = C(stripe);
  t.with({ ink: [INK.knit, 0.5] }, () => {
    t.lathe([[r * 0.95, -at.skirt], [r, 0.2], [r * 1.02, H * 0.4], [r * 0.9, H * 0.7], [r * 0.6, H * 0.93], [r * 0.25, H], [0, H]].flatMap((p, i, l) => (i && i < 5 ? [p, [(p[0] + l[i + 1][0]) / 2 + 0.03, (p[1] + l[i + 1][1]) / 2]] : [p])), { seg: 30, matrix: m, surf: WOOL, colorFn: (p, n, c, x, y) => c.copy(y > H * 0.48 && y < H * 0.72 ? b : a) });
    t.lathe([[r * 0.98, -0.12], [r * 1.16, -0.08], [r * 1.22, 0.4], [r * 1.16, 0.92], [r * 1.0, 0.98]], { seg: 30, matrix: m, color: cuff, surf: WOOL });
  });
  pompom(t, new THREE.Vector3(0, H + 0.65, 0).applyMatrix4(m).toArray(), 0.95, stripe);
  return at;
}

function pompom(t, pos, r, color, { bone = 'head', flap = 0 } = {}) {
  const c = C(color);
  t.with({ flap }, () => t.add(new THREE.SphereGeometry(r, 20, 14), {
    pos, bone, surf: WOOL, warp: (p) => p.multiplyScalar(1 + 0.16 * noise3(p.x * 4 / r + 7, p.y * 4 / r, p.z * 4 / r)),
    colorFn: (p, n, col, x, y, z) => col.copy(c).multiplyScalar(0.72 + 0.5 * smooth(0.88 * r, 1.12 * r, Math.hypot(x, y, z))),
  }));
}

// ------------------------------------------------------------------ hats

function cowboy(t, { r = 2.4, brim = 5, high = 2.9, z = 0.4, tilt = -6, roll = 0, color = 0x9a6234, band = BLACK, curl = 1.5, seat = null, bone = 'head', star = true }) {
  const at = seat || t.seat(r, { z, tilt, roll }), H = Math.max(high, at.rise + 0.7), m = at.matrix, steps = [0.12, 0.4, 0.7, 0.98]; // the same above and below, or the bent brim cuts itself
  t.with({ ink: [INK.leather, 0.22] }, () => t.lathe([[r * 0.92, -(at.skirt || 0)], [r * 0.95, -0.02], ...steps.map((k) => [lerp(r, brim, k), 0]), [brim, 0.09], ...steps.map((k) => [lerp(r, brim, k), 0.2]).reverse(), [r * 1.06, 0.24], [r * 1.03, 0.4], [r, H * 0.35], [r * 0.93, H * 0.7], [r * 0.8, H * 0.92], [r * 0.52, H], [0, H * 0.99]], {
    seg: 40, matrix: m, color, surf: [0.75, 0, 0], bone,
    warp: (p) => {
      const rad = Math.hypot(p.x, p.z), k = clamp((rad - r) / (brim - r));
      if (p.y < 0.3) { p.y += k * k * (curl * (p.x / rad) ** 2 - curl * 0.32 * (p.z / rad) ** 2); p.x *= 1 - 0.14 * k; p.z *= 1 + 0.06 * k; }
      const u = smooth(H * 0.5, H, p.y);
      p.y -= u * 0.26 * H * Math.exp(-((p.x / (r * 0.24)) ** 2)) * smooth(-r, r * 0.4, p.z + r * 0.3);
      p.x *= 1 - u * 0.2 * smooth(-r, r, p.z);
    },
  }));
  t.lathe([[r * 1.0, 0.24], [r * 1.09, 0.28], [r * 1.07, 0.75], [r * 0.99, 0.8]], { seg: 32, matrix: m, color: band, surf: LEATHER, bone });
  if (star) t.add(starShape(0.62, 0.24), { matrix: m, pos: [0, 0.75, r * 1.09], color: GOLDEN, surf: GOLD, bone });
  return at;
}

function starShape(r, depth, points = 5, inner = 0.45) {
  const s = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) { const a = (i / points) * PI, q = i % 2 ? r * inner : r; s[i ? 'lineTo' : 'moveTo'](Math.sin(a) * q, Math.cos(a) * q); }
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: r * 0.08, bevelThickness: r * 0.08, bevelSegments: 1 });
  g.translate(0, 0, -depth / 2);
  return g;
}

function topHat(t, { r = 2.1, high = 3.4, z = 0.4, tilt = -4, roll = 0, color = BLACK, band = RED, brim = 1.5 }) {
  const at = t.seat(r, { z, tilt, roll }), H = Math.max(high, at.rise + 0.6), m = at.matrix, b = r * brim;
  t.lathe([[r * 0.92, -at.skirt], [r * 0.95, -0.02], [b * 0.97, 0], [b, 0.1], [b * 0.97, 0.22], [r * 1.02, 0.24], [r * 0.98, 0.34], [r * 0.97, H * 0.5], [r * 1.1, H * 0.97], [r * 1.09, H], [r * 1.0, H + 0.05], [0, H + 0.03]], { seg: 36, matrix: m, color, surf: SATIN, warp: (p) => { if (p.y < 0.26) p.y += 0.5 * (p.x / b) ** 2; } });
  t.lathe([[r * 0.99, 0.26], [r * 1.04, 0.3], [r * 1.03, 1.0], [r * 0.98, 1.05]], { seg: 32, matrix: m, color: band, surf: SATIN });
  return at;
}

/** Santa and elf hats: a cone that flops over, with a fluffy or folded brim and something on the tip. */
function stocking(t, { r = 2.5, high = 5, z = 0.4, tilt = -8, roll = 0, flop = [2.2, -0.6, -1.4], color = RED, brim = WHITE, tip = 'pom', tipColor = WHITE, stripes = null, bone = 'head', seat = null, brimR = 0.62 }) {
  const at = seat || t.seat(r, { z, tilt, roll }), H = Math.max(high, at.rise + 1.6), m = at.matrix;
  const pts = [[0, -0.1 - (at.skirt || 0) * 0.5, 0], [0, H * 0.3, 0], [flop[0] * 0.12, H * 0.62, flop[2] * 0.12], [flop[0] * 0.45, H * 0.9, flop[2] * 0.45], [flop[0] * 0.85, H * 0.88 + flop[1] * 0.4, flop[2] * 0.85], [flop[0], H * 0.72 + flop[1], flop[2]]].map((p) => V(p).applyMatrix4(m));
  const base = pts[0].clone(), swing = (x, y, z2) => 0.5 * smooth(H * 0.55, H * 1.1, Math.hypot(x - base.x, y - base.y, z2 - base.z)), a = C(color), b = stripes ? C(stripes) : null;
  t.with({ flap: swing, ink: [INK.twill, 0.5] }, () => t.addTube(pts, {
    radius: (q) => Math.max(0.16, r * (1 - q) ** 0.72 * (1 - 0.12 * Math.sin(q * PI))), radial: 22, segments: 26, surf: CLOTH, skin: () => bone, capStart: false,
    colorFn: (p, q, c) => c.copy(b && Math.floor(q * 9) % 2 ? b : a),
  }));
  const end = pts[pts.length - 1], f = swing(end.x, end.y, end.z);
  if (tip === 'pom') pompom(t, end.toArray(), r * 0.36, tipColor, { bone, flap: f });
  else t.with({ flap: f }, () => bell(t, end.toArray(), 0.5, bone));
  if (brim !== null) fluffRing(t, m, r * 1.0, brimR, brim, bone);
  return at;
}

function fluffRing(t, matrix, r, w, color, bone) {
  const g = new THREE.TorusGeometry(r, w, 10, 40), c = C(color);
  g.rotateX(PI / 2);
  t.add(g, { matrix, pos: [0, w * 0.45, 0], bone, surf: WOOL, warp: (p) => { const k = 1 + 0.07 * noise3(p.x * 2.3, p.y * 2.3 + 4, p.z * 2.3); p.x *= k; p.z *= k; p.y *= 1 + 0.2 * noise3(p.x * 1.9 + 5, 3, p.z * 1.9); }, colorFn: (p, n, col) => col.copy(c).multiplyScalar(0.88 + 0.16 * noise3(p.x * 3, p.y * 3, p.z * 3)) });
}

function bell(t, pos, r, bone, skin = null) {
  t.add(ball(r, 12), { pos, color: GOLDEN, surf: GOLD, bone, skin });
  t.add(new THREE.TorusGeometry(r * 1.0, r * 0.13, 5, 16), { pos, rot: [90, 0, 0], color: 0xb87c14, surf: GOLD, bone, skin });
}

function straw(t, { r = 2.4, brim = 5.2, high = 2, z = 0.4, tilt = -8, roll = 0, color = 0xe2bd6c, band = 0xd8325a, seat = null, droop = 0.7 }) {
  const at = seat || t.seat(r, { z, tilt, roll }), H = Math.max(high, at.rise + 0.5), m = at.matrix, c = C(color);
  t.with({ ink: [INK.weave, 0.4] }, () => t.lathe([[r * 0.92, -(at.skirt || 0)], [r * 0.95, -0.02], [lerp(r, brim, 0.5), 0], [brim, 0.02], [brim * 1.01, 0.12], [brim * 0.98, 0.2], [lerp(r, brim, 0.5), 0.2], [r * 1.05, 0.26], [r, 0.5], [r * 0.96, H * 0.7], [r * 0.8, H * 0.93], [r * 0.4, H], [0, H * 1.02]], {
    seg: 40, matrix: m, surf: [0.8, 0, 0], colorFn: (p, n, col, x, y, z2) => col.copy(c).multiplyScalar(0.9 + 0.14 * Math.sin(Math.hypot(x, z2) * 9)),
    warp: (p) => { const rad = Math.hypot(p.x, p.z), k = clamp((rad - r) / (brim - r)); if (p.y < 0.3) p.y -= droop * k * k - 0.13 * k * Math.sin(Math.atan2(p.z, p.x) * 5); },
  }));
  t.lathe([[r * 1.0, 0.26], [r * 1.07, 0.3], [r * 1.05, 0.85], [r * 0.98, 0.9]], { seg: 32, matrix: m, color: band, surf: CLOTH });
  t.tuck(at, brim * 0.96, 0);
  return at;
}

function captain(t, { r = 2.3, z = 0.4, tilt = -8, roll = 0, crown = WHITE, band = NAVY, high = 1.9, slide = true, flare = 1.34 }) {
  const at = t.seat(r, { z, tilt, roll, slide }), H = Math.max(high, at.rise + 0.45), m = at.matrix;
  t.lathe([[r * 0.95, -Math.min(at.skirt, 0.6)], [r * 1.03, 0], [r * 1.02, 0.85], [r * 1.0, 0.9]], { seg: 32, matrix: m, color: band, surf: CLOTH });
  t.lathe([[r * 0.98, 0.85], [r * 1.12, H * 0.62], [r * flare, H * 0.85], [r * flare, H * 0.95], [r * 1.1, H * 1.06], [0, H * 1.1]], { seg: 36, matrix: m, color: crown, surf: CLOTH, warp: (p) => { p.y += 0.12 * p.z / r; } });
  for (const [y, c] of [[0.12, GOLDEN], [0.8, GOLDEN]]) t.lathe([[r * 1.02, y - 0.08], [r * 1.07, y], [r * 1.02, y + 0.08]], { seg: 32, matrix: m, color: c, surf: GOLD });
  peak(t, m, r * 1.02, { color: BLACK });
  plate(t, { matrix: m, pos: [0, H * 0.62, r * (flare + 1) / 2 + 0.04], rot: [-14, 0, 0], w: Math.min(1.7, r * 0.8), ink: INK.anchor, color: NAVY });
  return at;
}

/** The peak of a cap, at the front of a hat's own frame. */
function peak(t, matrix, r, { len = 1.5, wide = 1.05, color, surf = PLASTIC, y = 0.1, drop = 0.5, bone = 'head' }) {
  const at = (u, v, out, off) => { const a = lerp(-wide, wide, u), l = len * Math.sqrt(Math.max(0, Math.cos(a / wide * PI / 2))) * v; return out.set(Math.sin(a) * (r + l), y + off - drop * v * v - 0.1 * (1 - Math.cos(a)), Math.cos(a) * (r + l)).applyMatrix4(matrix); };
  const c = C(color);
  t.addSheet({ cols: 18, rows: 5, front: (u, v, o) => at(u, v, o, 0.07), back: (u, v, o) => at(u, v, o, -0.07), colorFront: (u, v, col) => col.copy(c), surf, skin: () => bone });
}

/** A flat plate with a printed badge, for hats. */
function plate(t, { matrix, pos, rot = [0, 0, 0], w, h = w, ink, color, bone = 'head', surf = CLOTH, d = 0.18, round = true }) {
  const m = new THREE.Matrix4().compose(V(pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot.map((q) => q * PI / 180))), new THREE.Vector3(1, 1, 1)).premultiply(matrix || new THREE.Matrix4()), inv = m.clone().invert(), p = new THREE.Vector3();
  const g = round ? new THREE.CylinderGeometry(w / 2, w / 2, d, 28) : box(w, h, d, 0.1);
  if (round) { g.rotateX(PI / 2); g.scale(1, h / w, 1); }
  t.with({ ink: ink ? [ink, 0] : null, uv: ink ? (x, y, z) => { p.set(x, y, z).applyMatrix4(inv); return [p.x / w / 1.02 + 0.5, p.y / h / 1.02 + 0.5]; } : null }, () => t.add(g, { matrix: m, color, surf, bone }));
}

function visor(t, ring, { color, clear = null, len = 2.2, band = color, wide = 1.15, h = 0.8, drop = 0.7 }) {
  t.wrap(ring, { section: [[0.02, -h / 2], [0.34, -h / 2], [0.38, 0], [0.34, h / 2], [0.02, h / 2]], color: band, surf: CLOTH, bone: 'head' });
  const at = (u, v, out, off) => {
    const a = lerp(-wide, wide, u), q = t.ringAt(ring, a), l = 0.25 + len * Math.sqrt(Math.max(0, Math.cos(a / wide * PI / 2))) * v, n = [q.n[0] * 0.75, q.n[1], q.n[2] * 0.75 + 0.25 * Math.cos(a)];
    return out.set(q.p[0] + n[0] * l, q.p[1] + n[1] * l - h * 0.25 - drop * v * v + off, q.p[2] + n[2] * l);
  };
  const c = C(clear ?? color), e = c.clone().multiplyScalar(0.45);
  t.addSheet({ cols: 20, rows: 6, front: (u, v, o) => at(u, v, o, 0.07), back: (u, v, o) => at(u, v, o, -0.07), colorFront: (u, v, col) => col.copy(c).lerp(e, smooth(0.86, 1, v)), surf: clear ? [0.08, 0.1, 0.12] : PLASTIC, skin: () => 'head' });
}

// ------------------------------------------------------------------ things worn on the forehead

const strapSection = (h, d = 0.24) => [[0.02, -h / 2], [d, -h / 2], [d + 0.03, 0], [d, h / 2], [0.02, h / 2]];

/** Ski goggles pushed up on a ring round the head. */
function skiGoggles(t, ring, { strap = 0x22262e, frame = WHITE, lens = [0xff7a1e, 0xff2f7a], wide = 0.85, h = 1.5 }) {
  t.with({ ink: [INK.knit, 0.4] }, () => t.wrap(ring, { section: strapSection(h * 0.52), color: strap, surf: CLOTH, bone: 'head' }));
  const nose = (a) => 1 - 0.28 * Math.exp(-((a / 0.16) ** 2)), end = (a, w) => Math.sqrt(Math.max(0.02, 1 - (Math.abs(a) / w) ** 4));
  const sec = (w, k, d0, d1) => (a) => { const u = h / 2 * k * end(a, w), l = -u * nose(a); return [[d0, l], [d1, l * 0.86], [d1 + 0.14, 0], [d1, u * 0.86], [d0, u]]; };
  t.wrap(ring, { section: sec(wide * 1.02, 1.12, 0.05, 0.58), from: -wide, to: wide, color: frame, surf: PLASTIC, bone: 'head' });
  const a0 = C(lens[0]), a1 = C(lens[1]);
  t.wrap(ring, { section: sec(wide * 0.92, 0.84, 0.4, 0.72), from: -wide * 0.9, to: wide * 0.9, color: (a, k, c) => c.copy(a0).lerp(a1, clamp(0.5 + a / wide * 0.4 + (k - 2) * 0.12)), surf: [0.07, 0.45, 0.06], bone: 'head' });
}

/** Two round goggle cups on a strap. */
function roundGoggles(t, ring, { strap = 0x4a2c1c, frame = SILVER, lens = 0x25e8d8, r = 0.95, at = 0.36, glow = 0.35 }) {
  t.with({ ink: [INK.leather, 0.4] }, () => t.wrap(ring, { section: strapSection(0.7), color: strap, surf: LEATHER, bone: 'head' }));
  for (const s of SIDES) {
    const q = t.ringAt(ring, s * at), n = V(q.n).multiplyScalar(0.8).add(new THREE.Vector3(0, 0, 0.35)).normalize(), m = along(q.p, n.toArray());
    t.lathe([[r * 0.7, 0], [r * 1.08, 0.1], [r * 1.08, 0.62], [r, 0.74], [r * 0.8, 0.74], [r * 0.78, 0.6]], { seg: 24, matrix: m, color: frame, surf: CHROME });
    t.lathe([[r * 0.8, 0.6], [r * 0.45, 0.74], [0, 0.78]], { seg: 24, matrix: m, color: lens, surf: [0.06, 0.2, glow] });
  }
  t.wrap(ring, { section: [[0.3, -0.16], [0.62, -0.16], [0.62, 0.16], [0.3, 0.16]], from: -0.14, to: 0.14, color: frame, surf: CHROME, bone: 'head' });
}

function shades(t, ring, { color = 0x18161f, frame = 0xffffff, h = 1.35 }) {
  for (const s of SIDES) {
    const half = (k, d0, d1) => (a) => { const x = (Math.abs(a) - 0.42) / 0.36, u = h / 2 * k * Math.sqrt(Math.max(0.03, 1 - Math.abs(x) ** 3)); return [[d0, -u], [d1, -u], [d1 + 0.05, 0], [d1, u * 0.9], [d0, u * 0.9]]; };
    t.wrap(ring, { section: half(1.12, 0.12, 0.42), from: s > 0 ? 0.07 : -0.77, to: s > 0 ? 0.77 : -0.07, color: frame, surf: PLASTIC, bone: 'head' });
    t.wrap(ring, { section: half(0.86, 0.3, 0.52), from: s > 0 ? 0.12 : -0.72, to: s > 0 ? 0.72 : -0.12, color, surf: GLASS, bone: 'head' });
    t.wrap(ring, { section: [[0.05, 0.05], [0.26, 0.05], [0.26, 0.4], [0.05, 0.4]], from: s > 0 ? 0.7 : -1.9, to: s > 0 ? 1.9 : -0.7, color: frame, surf: PLASTIC, bone: 'head' });
  }
  t.wrap(ring, { section: [[0.2, 0], [0.46, 0], [0.46, 0.28], [0.2, 0.28]], from: -0.12, to: 0.12, color: frame, surf: PLASTIC, bone: 'head' });
}

// ------------------------------------------------------------------ neck wear

function bowTie(t, at, { w = 1.7, h = 1.5, color = RED, surf = SATIN, out = 0.45, ink = null }) {
  const m = along(V(at.p).addScaledVector(V(at.n), out).toArray(), [0, 1, 0]), skin = at.skin || t.skinAt(at.i), c = C(color);
  t.with({ ink }, () => {
    for (const s of SIDES) t.add(new THREE.BoxGeometry(w, h, 0.5, 8, 6, 2), {
      matrix: m, skin, surf, pos: [s * w * 0.55, 0, 0], warp: (p) => { const u = s * p.x / w + 0.5; p.y *= 0.34 + 0.72 * u; p.z *= 0.6 + 0.9 * Math.sin(u * PI * 0.8); p.z += 0.12 * Math.sin(p.y / h * PI * 2) - u * 0.25; },
      colorFn: (p, n, col, x) => col.copy(c).multiplyScalar(0.62 + 0.4 * smooth(0, 0.5, Math.abs(x) / w)),
    });
    t.add(box(0.62, h * 0.52, 0.75, 0.25), { matrix: m, color: tone(color, 0.85), surf, skin });
  });
}

const rope = (r, squash = 1, n = 8) => Array.from({ length: n }, (_, k) => { const a = (k / n) * PI * 2; return [r * 0.72 + Math.cos(a) * r, Math.sin(a) * r * squash]; });

/** A thick scarf wound twice, with tails down the front. */
function scarf(t, rings, { r = 0.6, colors, tails = [], stripe = 0.24, scale = 0.42 }) {
  const cs = colors.map(C);
  t.with({ ink: [INK.knit, scale] }, () => {
    rings.forEach((ring, i) => t.wrap(ring, { section: (a) => rope(r * (1 + 0.08 * Math.sin(a * 3 + i * 2)), 1.15), color: (a, k, c) => c.copy(cs[Math.floor(((a + i) / stripe) % cs.length + cs.length) % cs.length]), surf: WOOL }));
    for (const q of tails) tail(t, { color: (v, c) => c.copy(cs[Math.floor(v * (q.y0 - q.y1) / 0.75) % cs.length]), ...q });
  });
}

/** A strip of cloth hanging down the front (or back) of the body. */
function tail(t, { x, y0, y1, w = 1.5, out = 0.4, color, surf = WOOL, swing = 0.55, back = false, slant = 0, thick = 0.14, set = 'torso', grow = 1 }) {
  const dir = back ? -1 : 1, rows = 10, line = [];
  let far = -9;
  for (let j = 0; j <= rows; j++) {
    const v = j / rows, y = lerp(y0, y1, v), cx = x + slant * v, h = back ? t.back(cx, y, set) : t.front(cx, y, set);
    // lie on the body, but hang straight where it curves away
    far = h ? Math.max(h.p[2] * dir, far - 0.14) : far - 0.03;
    line.push({ z: far, skin: h ? t.skinAt(h.i) : line[j - 1]?.skin || t.skinOf('chest') });
  }
  for (let e = 0; e < 3; e++) for (let j = 1; j < rows; j++) line[j].z = Math.max(line[j].z, (line[j - 1].z + line[j + 1].z) / 2);
  const hexC = typeof color === 'function' ? null : C(color);
  const at = (off) => (u, v, o) => { const l = line[Math.round(v * rows)], k = w * lerp(1, grow, v); return o.set(x + slant * v + (u - 0.5) * k, lerp(y0, y1, v), dir * (l.z + out + off * (1 - 0.6 * (u * 2 - 1) ** 2) - 0.18 * (u * 2 - 1) ** 2)); };
  t.with({ flap: (px, py) => swing * clamp((y0 - py) / (y0 - y1)) ** 1.5 }, () => t.addSheet({ cols: 6, rows, front: at(thick), back: at(-thick), surf, colorFront: (u, v, c) => (hexC ? c.copy(hexC) : color(v, c, u)), skin: (u, v) => line[Math.round(v * rows)].skin }));
}

/** A bandana: a rolled band round the neck, a triangle on the chest and a knot behind. */
function kerchief(t, { y, z = 0.4, tilt = 14, depth = 3.6, wide = 0.95, color = RED, r = 0.42, ink = [INK.bandana, 0.42], set = 'neck', out = 0.3, back = false }) {
  const ring = t.ring({ y, z, tilt, set, ease: 3 }), side = back ? -1 : 1, f = t.ringAt(ring, back ? PI : 0), k = Math.tan(tilt * PI / 180);
  t.with({ ink }, () => {
    t.shell({
      inside: (v) => (v.head > 0.6 || v.arm > 0.7 ? -9 : Math.min((y + climb(t, v, z) - (v.z - z) * k) - v.y + 0.2, v.y - (f.p[1] - depth) - Math.abs(v.x) * wide, 3.1 - Math.abs(v.x), v.z * side + 0.4)),
      pad: out, color, surf: CLOTH, cull: false, trim: { r: 0.11, color: tone(color, 0.7), surf: CLOTH },
    });
    t.wrap(ring, { section: rope(r, 1.2), color, surf: CLOTH });
    const b = t.ringAt(ring, back ? 0 : PI), m = new THREE.Matrix4().makeTranslation(b.p[0], b.p[1], b.p[2] - side * r);
    t.add(ball(r * 1.5, 10), { matrix: m, color, surf: CLOTH, skin: b.skin });
    for (const s of SIDES) t.with({ flap: 0.25 }, () => t.add(new THREE.ConeGeometry(0.5, 1.9, 8), { matrix: m, pos: [s * 0.7, -0.75, -side * 0.35], rot: [side * 14, 0, s * 38], scale: [1, 1, 0.35], color, surf: CLOTH, skin: b.skin }));
  });
  return ring;
}

function flower(t, p, n, skin, r, color, middle = 0xffc42e, spin = 0) {
  const m = along(p, n), c = C(color), d = c.clone().multiplyScalar(0.55);
  for (let i = 0; i < 5; i++) {
    const a = spin + (i / 5) * PI * 2;
    t.add(new THREE.SphereGeometry(1, 7, 4), { matrix: m, pos: [Math.cos(a) * r * 0.6, r * 0.16, Math.sin(a) * r * 0.6], rot: [0, -a * 180 / PI, 20], scale: [r * 0.58, r * 0.16, r * 0.44], surf: CLOTH, skin, colorFn: (q, nn, col, x) => col.copy(d).lerp(c, smooth(-0.9, 0.1, x)) });
  }
  t.add(new THREE.SphereGeometry(r * 0.26, 7, 5), { matrix: m, pos: [0, r * 0.3, 0], color: middle, surf: CLOTH, skin });
}

/** Flowers strung round a ring. */
function lei(t, ring, { r = 0.8, count = 18, colors = [0xff4f8a, 0xfff2dc, 0xffb02e], leaf = 0x1f9a5a, lift = 0.25, bone = null }) {
  t.wrap(ring, { section: rope(0.24), color: leaf, surf: CLOTH, bone });
  for (let i = 0; i < count; i++) {
    const a = (i / count) * PI * 2, q = t.ringAt(ring, a), s = i % 2 ? 0.5 : -0.25, n = V(q.n).addScaledVector(V(ring.up), s).normalize();
    flower(t, V(q.p).addScaledVector(V(q.n), lift).addScaledVector(V(ring.up), s * 0.35).toArray(), n.toArray(), bone ? t.skinOf(bone) : q.skin, r * (i % 3 ? 1 : 0.86), colors[i % colors.length], i % colors.length === 1 ? 0xffb02e : 0xfff0c0, i);
  }
}

// ------------------------------------------------------------------ backs

/** A cape from the shoulders down the back, over the tail. The sides stay clear of the arms. */
function cape(t, { y0, y1, w0, w1, out = 0xffffff, inside = 0x222222, gap = 0.45, flare = 1.6, collar = 0, surf = SATIN, set = 'neck' }) {
  const rows = 16, cols = 14, grid = [], a = C(out), b = C(inside);
  for (let j = 0; j <= rows; j++) {
    const v = j / rows, y = lerp(y0, y1, v), w = lerp(w0, w1, v ** 0.8), row = [];
    for (let i = 0; i <= cols; i++) {
      const u = (i / cols) * 2 - 1, x = u * w, h = t.back(clamp(x, -w0 * 0.96, w0 * 0.96), y, set), up = grid[j - 1]?.[i];
      let z = h ? h.p[2] - gap : up ? up.z : -1.5;
      if (up) z = Math.min(z, up.z - flare / rows * (0.4 + v));
      row.push({ x, y, z, i: h ? h.i : up ? up.i : 0 });
    }
    grid.push(row);
  }
  for (let e = 0; e < 4; e++) for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) { const p = grid[j][i], q = [grid[j][Math.max(0, i - 1)], grid[j][Math.min(cols, i + 1)], grid[Math.max(0, j - 1)][i], grid[Math.min(rows, j + 1)][i]]; p.z = Math.min(p.z, q.reduce((s, r) => s + r.z, 0) / 4 + 0.03); }
  const at = (off) => (u, v, o) => { const p = grid[Math.round(v * rows)][Math.round(u * cols)]; return o.set(p.x, p.y, p.z + off - 0.2 * Math.sin(u * PI * 7) * v ** 1.3); };
  const A = t.at, skin = (u, v) => {
    const y = lerp(y0, y1, v), c = smooth(A.spine[1] - 0.6, A.chest[1] + 0.8, y), s = smooth(A.hips[1] - 0.5, A.spine[1] + 0.5, y);
    return [['chest', c], ['spine', (1 - c) * s], ['hips', (1 - c) * (1 - s) + 1e-4]];
  };
  t.with({ flap: (x, y) => 0.7 * clamp((y0 - y) / (y0 - y1)) ** 1.6 }, () => t.addSheet({ cols, rows, front: at(-0.08), back: at(0.08), surf, skin, colorFront: (u, v, c) => c.copy(a), colorBack: (u, v, c) => c.copy(b) }));
  if (collar) {
    const ring = t.ring({ y: y0, z: 0, tilt: 12, set, ease: 3 });
    const h = (q) => collar * (0.55 + 0.45 * Math.cos((q - PI) * 0.9));
    t.wrap(ring, { from: PI - 1.75, to: PI + 1.75, surf, section: (q) => [[0.1, -0.3], [0.34, -0.3], [0.5 + h(q) * 0.34, h(q)], [0.34 + h(q) * 0.34, h(q)]], color: (q, k, c) => c.copy(k === 1 || k === 2 ? a : b) });
  }
}

function backpack(t, { y, color, dark, w = 4.2, h = 4.6, d = 2, straps = true, roll = null }) {
  const q = t.back(0, y), p = q.p, skin = t.skinOf([['chest', 0.75], ['spine', 0.25]]), at = (x, dy, dz) => [x, y + dy, p[2] - dz];
  t.with({ ink: [INK.weave, 0.7] }, () => {
    t.add(box(w, h, d, 0.7), { pos: at(0, 0, d * 0.42), color, surf: CLOTH, skin });
    t.add(box(w * 1.04, h * 0.42, d * 1.08, 0.6), { pos: at(0, h * 0.32, d * 0.46), color: dark, surf: CLOTH, skin });
    for (const s of SIDES) t.add(box(w * 0.3, h * 0.34, d * 0.5, 0.3), { pos: at(s * w * 0.3, -h * 0.2, d * 0.95), color, surf: CLOTH, skin });
  });
  for (const s of SIDES) t.add(box(0.36, 0.95, 0.2, 0.08), { pos: at(s * w * 0.24, h * 0.1, d * 1.04), color: GOLDEN, surf: GOLD, skin });
  if (roll !== null) { t.add(new THREE.CapsuleGeometry(0.75, w * 0.95, 5, 16), { pos: at(0, h * 0.6, d * 0.4), rot: [0, 0, 90], color: roll, surf: WOOL, skin }); for (const s of SIDES) t.add(new THREE.TorusGeometry(0.78, 0.13, 5, 18), { pos: at(s * w * 0.26, h * 0.6, d * 0.4), rot: [0, 90, 0], color: BLACK, surf: LEATHER, skin }); }
  if (straps) for (const s of SIDES) shoulderStrap(t, s * w * 0.36, y + h * 0.42, y - h * 0.38, { color: dark });
}

/** From the back, over the shoulder and down the chest, then round under the arm. */
function shoulderStrap(t, x, yTop, yLow, { color, r = 0.4, lift = 0.22, surf = CLOTH }) {
  const y = yTop + 6;
  t.strap(t.path([[[x, yTop - 1, -30], [0, 0, 1]], [[x, yTop, -30], [0, 0, 1]], [[x, y, -3], [0, -1, 0.05]], [[x, y, 2.4], [0, -1, -0.05]], [[x, yTop - 0.4, 30], [0, 0, -1]], [[x * 1.1, lerp(yTop, yLow, 0.5), 30], [0, 0, -1]], [[x * 1.35, yLow, 30], [0, 0, -1]]], 4), { color, r, flat: 0.35, lift, surf, ease: 5, sides: 8 });
}

const spike = (t, h, { r = 0.32, len = 1.1, color = SILVER, pad = 0.35, lean = [0, 0, 0] }) => { if (h) t.add(new THREE.ConeGeometry(r, len, 9), { matrix: along(V(h.p).addScaledVector(V(h.n), pad + len * 0.42).toArray(), V(h.n).add(V(lean)).toArray()), color, surf: CHROME, skin: t.skinAt(h.i) }); };

function feather(t, base, dir, len, w, color, { bend = 0.3, face = [0, 0, 1], bone = 'head', eye = null, flap = 0.3 } = {}) {
  const d = V(dir).normalize(), f = V(face).normalize(), side = d.clone().cross(f).normalize(), c = C(color), tip = c.clone().lerp(C(0xffffff), 0.45), dark = c.clone().multiplyScalar(0.5), B = V(base);
  const at = (off) => (u, v, o) => {
    const s = u * 2 - 1, wide = w * Math.sin(PI * clamp(0.1 + v * 0.86)) ** 0.7 * (1 + 0.1 * Math.sin(v * 38 + (s > 0 ? 1 : 0)));
    return o.copy(B).addScaledVector(d, len * v).addScaledVector(side, s * wide * 0.5).addScaledVector(f, off - bend * len * v * v * 0.5 - s * s * wide * 0.22);
  };
  t.with({ flap: (x, y, z) => flap * clamp(Math.hypot(x - B.x, y - B.y, z - B.z) / len) ** 1.5 }, () => t.addSheet({
    cols: 6, rows: 14, front: at(0.05), back: at(-0.05), surf: [0.6, 0, 0.02], skin: () => bone,
    colorFront: (u, v, col) => { const s = Math.abs(u * 2 - 1); col.copy(c).lerp(tip, smooth(0.55, 1, v) * 0.8).lerp(dark, s < 0.12 ? 0.55 : 0); if (eye && Math.hypot(s * 0.8, (v - 0.78) * 4) < 0.55) col.set(eye); },
  }));
}

const jewel = (t, pos, r, color, opts = {}) => t.add(new THREE.OctahedronGeometry(r, 1), { pos, color, surf: [0.08, 0.3, 0.25], ...opts });

const CAT_NECK = { y: 16.6, z: 0.35, tilt: 8 }, DOG_NECK = { y: 15.2, z: 0.55, tilt: 15 };
const noCollar = (t) => t.remove((v) => v.head < 0.5 && v.arm < 0.5 && v.leg < 0.5 && v.tail < 0.5 && v.y > 11);
const noTag = (t) => t.remove((v) => v.neck < 0.1 && v.head < 0.1 && v.arm < 0.1 && v.leg < 0.1 && v.y > 11 && v.y < 14.4 && v.z > 3.5 && Math.abs(v.x) < 1.2);

// ------------------------------------------------------------------ the outfits

const OUTFITS = {
  danzig: {
    punk(t) {
      const cut = { hem: 11.2, neck: 16.6, z: 0.4, tilt: 6, sleeve: 4.6, open: (y) => 0.5 + smooth(12, 16.5, y) * 1.5 };
      t.with({ ink: [INK.leather, 0.32] }, () => t.shell({ inside: top(t, cut), pad: 0.34, color: 0x1c1a22, surf: [0.34, 0, 0], trim: { r: 0.17, color: SILVER, surf: CHROME } }));
      // popped collar and lapels
      const ring = t.ring({ ...CAT_NECK, y: 16.2 });
      t.with({ ink: [INK.leather, 0.32] }, () => t.wrap(ring, { from: 0.75, to: PI * 2 - 0.75, section: (a) => { const h = 1.35 - 0.35 * Math.cos(a); return [[0.12, -0.5], [0.4, -0.5], [0.95, h], [0.66, h]]; }, color: 0x24212b, surf: [0.34, 0, 0] }));
      for (const s of SIDES) {
        for (const [x, z, l] of [[2.6, 0.2, 1.1], [3.6, 0.2, 1.4], [4.6, 0.1, 1.15]]) spike(t, t.ray([s * x, 30, z], [0, -1, 0], 'body'), { len: l, lean: [s * 0.25, 0.5, 0] });
        for (const [x, z] of [[3.1, 1.3], [4.1, 1.15], [3.1, -1.1], [4.1, -1.1]]) spike(t, t.ray([s * x, 30, z], [0, -1, 0], 'body'), { len: 0.55, r: 0.26 });
        buttons(t, [[s * 2.35, 14.6], [s * 2.2, 13.6], [s * 2.1, 12.6]], { color: SILVER, surf: CHROME, r: 0.2 });
      }
      belt(t, { y: 11.3, h: 0.7, out: 0.55, buckle: SILVER });
      // the mohawk runs from the forehead down the back of the head, between the ears
      t.cover((v) => (v.head > 0.4 && v.y > 22.3 ? 0.55 - Math.abs(v.x) : -9));
      const n = 11;
      for (let i = 0; i < n; i++) {
        const a = lerp(0.42, 2.35, i / (n - 1)), d = [0, Math.sin(a), Math.cos(a)], h = t.ray([0, 21 + d[1] * 12, 0.9 + d[2] * 12], d.map((q) => -q), 'head');
        if (!h) continue;
        const len = 1.5 + 1.5 * Math.sin(PI * clamp(i / (n - 1) * 0.85 + 0.12)), p = V(h.p).addScaledVector(V(d), len * 0.4), c = C(0xff2f92), e = C(0xffa0d8);
        t.add(new THREE.ConeGeometry(0.72, len * 1.15, 8, 4), { matrix: along(p.toArray(), [d[0], d[1], d[2] - 0.25], [0.5, 1, 1]), surf: [0.6, 0, 0.05], colorFn: (q, nn, col, x, y) => col.copy(c).lerp(e, clamp(y / len + 0.35)) });
      }
    },
    elf(t) {
      t.with({ ink: [INK.twill, 0.5] }, () => t.shell({ inside: top(t, { hem: 9.9, neck: 16.4, tilt: 6, sleeve: 5 }), pad: 0.32, color: 0x1f8a3e, surf: CLOTH, trim: { r: 0.3, color: WHITE, surf: WOOL } }));
      belt(t, { y: 11.5, h: 0.95, color: 0x5a2a16 });
      buttons(t, [[0, 14.9], [0, 13.5]], { r: 0.3 });
      // a jagged red collar with a bell on every point
      const ring = t.ring({ ...CAT_NECK, y: 16.4, count: 48 }), P = 8;
      t.wrap(ring, { section: (a) => { const k = Math.abs(((a / (PI * 2)) * P + 0.5) % 1 - 0.5) * 2, d = lerp(2.1, 0.7, k); return [[0.05, 0.35], [0.4, 0.3], [0.5 + d * 0.62, -d * 0.62], [0.35 + d * 0.6, -d * 0.74], [0.1, 0]]; }, color: RED, surf: CLOTH });
      for (let i = 0; i < P; i++) { const q = t.ringAt(ring, (i / P) * PI * 2); bell(t, V(q.p).addScaledVector(V(q.n), 1.85).addScaledVector(V(ring.up), -1.6).toArray(), 0.27, null, q.skin); }
      stocking(t, { r: 2.35, z: 0.5, tilt: -8, high: 5.6, color: 0x1f8a3e, stripes: 0x2fae52, brim: RED, brimR: 0.42, tip: 'bell', flop: [2.6, -0.4, -1.2] });
    },
    magician(t) {
      cape(t, { y0: 16.6, y1: 10.4, w0: 3.4, w1: 5.6, out: 0x4c1a96, inside: 0xd01a34, collar: 1.9, flare: 1.3 });
      t.shell({ inside: top(t, { hem: 10.8, neck: 16.4, tilt: 6, open: (y) => smooth(12.8, 16, y) * 1.25 }), pad: 0.3, color: 0x201c2a, surf: SATIN, trim: { r: 0.13, color: GOLDEN, surf: GOLD } });
      t.shell({ inside: (v) => (v.z > 0.5 && v.arm < 0.5 && v.head < 0.5 ? Math.min(smooth(12.8, 16, v.y) * 1.25 + 0.15 - Math.abs(v.x), 16.4 - v.y - v.z * 0.1, v.y - 12.6) : -9), pad: 0.16, color: WHITE, surf: CLOTH });
      buttons(t, [[0, 12.3], [0, 11.4]], { color: GOLDEN });
      bowTie(t, t.front(0, 15.9, 'neck'), { color: 0xd01a34, w: 1.55, h: 1.4 });
      const at = topHat(t, { r: 2.15, z: 0.5, tilt: -6, roll: -5, high: 3.7, color: 0x18151f, band: 0x6a2ac0 });
      // the wand is tucked in the hat band, with a card
      t.add(new THREE.CylinderGeometry(0.11, 0.11, 3.6, 8), { matrix: at.matrix, pos: [2.2, 1.6, 0.9], rot: [8, 0, -14], color: BLACK, surf: PLASTIC });
      t.add(new THREE.CylinderGeometry(0.13, 0.13, 0.6, 8), { matrix: at.matrix, pos: [2.6, 3.2, 1.1], rot: [8, 0, -14], color: WHITE, surf: PLASTIC });
      t.add(box(1.0, 1.4, 0.08, 0.04), { matrix: at.matrix, pos: [-1.5, 1.2, 1.8], rot: [-4, -38, 14], color: WHITE, surf: CLOTH });
    },
  },

  pumpkin: {
    puffer(t) {
      noCollar(t);
      const puff = (v) => 0.42 + 0.5 * Math.abs(Math.sin(PI * (v.arm > 0.5 ? v.s + 0.3 : v.y - 9.2) / 1.75)) ** 0.6;
      const cut = top(t, { hem: 9.2, neck: 14.7, z: 0.5, tilt: 15, sleeve: 6.2 });
      t.with({ ink: [INK.twill, 0.7] }, () => {
        t.shell({ inside: cut, pad: puff, surf: [0.5, 0, 0], color: (v, c) => c.set(v.arm > 0.5 ? 0x12a5b8 : v.y > 12.7 ? 0xff7a1a : 0x12a5b8), trim: { r: 0.3, color: 0x0d5c74, surf: CLOTH } });
        for (const [y, r] of [[14.4, 0.85]]) t.wrap(t.ring({ y, z: 0.55, tilt: 15, ease: 3 }), { section: rope(r, 1.0, 10), color: 0xff7a1a, surf: [0.5, 0, 0] });
      });
      t.strap(t.path([[[0, 13.6, 30], [0, 0, -1], 'torso'], [[0, 9.6, 30], [0, 0, -1], 'torso']], 14), { r: 0.22, flat: 0.6, lift: 0.86, color: WHITE, surf: PLASTIC, ease: 6 });
    },
    showgirl(t) {
      noCollar(t);
      t.with({ ink: [INK.slots, 0.24] }, () => t.shell({ inside: top(t, { hem: 9.0, neck: 13.6, z: 0.5, tilt: 20 }), pad: 0.28, color: WHITE, surf: [0.4, 0, 0.03], trim: { r: 0.22, color: GOLDEN, surf: GOLD } }));
      const ring = t.ring({ y: 14.7, z: 0.55, tilt: 15 });
      boa(t, ring, { r: 0.72, color: 0xff3fa4 });
      // jewelled band on the forehead with the plume standing up behind it
      const head = t.ring({ y: 21.7, z: 0.6, tilt: -20, set: 'head' }), f = t.ringAt(head, 0);
      t.wrap(head, { section: strapSection(0.55, 0.3), color: GOLDEN, surf: GOLD, bone: 'head' });
      for (let i = -2; i <= 2; i++) { const q = t.ringAt(head, i * 0.26); jewel(t, V(q.p).addScaledVector(V(q.n), 0.36).toArray(), i ? 0.3 : 0.5, i % 2 ? 0x38c8ff : 0xff2f6a); }
      const tp = t.top(0, 0.2), B = [0, tp.p[1] - 0.2, 0.2], K = [0xff3fa4, 0xffc42e, 0xff3fa4, 0x25c8f0, 0xff3fa4, 0xffc42e, 0xff3fa4];
      for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.27; feather(t, [Math.sin(a) * 1.1, B[1] - Math.abs(i - 3) * 0.12, B[2] - 0.35], [Math.sin(a), Math.cos(a), -0.12], 6.4 - Math.abs(i - 3) * 0.5, 1.75, K[i], { bend: 0.34, eye: K[(i + 1) % 7] }); }
      for (let i = 0; i < 6; i++) { const a = (i - 2.5) * 0.3; feather(t, [Math.sin(a) * 1.0, B[1] - Math.abs(i - 2.5) * 0.1, B[2] + 0.1], [Math.sin(a), Math.cos(a), -0.05], 4.2 - Math.abs(i - 2.5) * 0.35, 1.3, i % 2 ? 0xffffff : 0xff9ad0, { bend: 0.25 }); }
      jewel(t, [0, B[1] + 0.4, B[2] + 0.55], 0.62, 0x38c8ff);
      t.cover((v) => (v.head > 0.4 ? 1.3 - Math.hypot(v.x, v.z - 0.2) : -9));
    },
    rodeo(t) {
      noCollar(t);
      t.with({ ink: [INK.leather, 0.3] }, () => t.shell({ inside: top(t, { hem: 9.4, neck: 14.8, z: 0.5, tilt: 15, open: (y) => 1.0 + smooth(10.5, 14.5, y) * 0.9 }), pad: 0.32, color: 0x7a4422, surf: [0.62, 0, 0], trim: { r: 0.16, color: 0xe8c48a, surf: CLOTH } }));
      const h = t.front(2.5, 12.2);
      if (h) t.add(starShape(0.85, 0.22), { matrix: new THREE.Matrix4().makeTranslation(...V(h.p).addScaledVector(V(h.n), 0.5).toArray()).multiply(new THREE.Matrix4().makeRotationY(0.45)), color: GOLDEN, surf: GOLD, skin: t.skinAt(h.i) });
      belt(t, { y: 9.9, h: 0.85, color: 0x4a2814, buckle: GOLDEN });
      kerchief(t, { y: 14.75, z: 0.55, tilt: 15, depth: 2.7, color: RED });
      cowboy(t, { r: 2.45, z: 0.5, tilt: -8, brim: 5.0, high: 2.9, color: 0xa86c3c, band: 0x3a1f12 });
    },
  },

  kitty: {
    gi(t) {
      const cut = top(t, { hem: 9.6, neck: 16.9, tilt: 4, sleeve: 4.4 });
      t.with({ ink: [INK.weave, 0.55] }, () => {
        t.shell({ inside: (v) => (v.z > 0.3 && v.arm < 0.5 && v.y > 14.2 ? Math.min(cut(v), Math.abs(v.x) - (v.y - 14.2) * 0.62) : cut(v)), pad: 0.36, color: WHITE, surf: CLOTH, trim: { r: 0.2, color: 0xffffff, surf: CLOTH } });
      });
      for (const s of SIDES) t.strap(t.path([[[s * 1.95, 16.9, 30], [0, 0, -1], 'neck'], [[s * 1.2, 15.6, 30], [0, 0, -1], 'neck'], [[-s * 0.2, 13.8, 30], [0, 0, -1], 'torso'], [[-s * 1.35, 12, 30], [0, 0, -1], 'torso']], 6), { r: 0.42, flat: 0.32, lift: s > 0 ? 0.52 : 0.42, color: 0xffffff, surf: CLOTH, ease: 4 });
      const ring = belt(t, { y: 11.4, h: 1.0, out: 0.55, buckle: null, color: 0x141218, surf: CLOTH, ink: [INK.twill, 0.5] }), f = t.ringAt(ring, 0);
      t.add(box(1.3, 1.1, 0.7, 0.35), { matrix: new THREE.Matrix4().makeTranslation(0, f.p[1], f.p[2] + 0.75), color: 0x1c1920, surf: CLOTH, skin: f.skin });
      for (const s of SIDES) tail(t, { x: s * 0.45, slant: s * 0.9, y0: 11.2, y1: 7.9 + (s > 0 ? 0 : 0.6), w: 0.9, out: 0.75, color: (v, c) => c.set(v > 0.78 && v < 0.93 ? GOLDEN : 0x141218), surf: CLOTH, swing: 0.4 });
    },
    hoodie(t) {
      t.remove((v) => v.head > 0.9 && (Math.hypot(v.x / 4.02, (v.z - 1.1) / 3.42) > 0.86 && Math.abs(v.y - 22.4) < 0.95 && Math.abs(v.y - 22.4) < 0.4 + Math.abs(v.z - 1.1) * 0.12 + 0.3 && Math.abs(v.x) < 4.8 && v.z < 5.2 || v.z < -2.6));
      const cut = top(t, { hem: 9.9, neck: 16.6, tilt: 6, sleeve: 5.3 });
      t.with({ ink: [INK.knit, 0.7] }, () => {
        t.shell({ inside: cut, pad: 0.4, color: 0x5b3fa8, surf: WOOL, trim: { r: 0.32, color: 0x3a2874, surf: WOOL } });
        // the hood lies folded on the shoulders
        const ring = t.ring({ ...CAT_NECK, y: 16.3 });
        t.wrap(ring, { section: (a) => { const b = 0.5 - 0.5 * Math.cos(a), r = 0.5 + 0.55 * b ** 1.4; return rope(r, 1 + 0.35 * b, 9).map(([d, h]) => [d - 0.15, h - b * 0.75]); }, color: (a, k, c) => c.set(k > 2 && k < 7 ? 0x3a2874 : 0x6a4cc0), surf: WOOL });
      });
      badge(t, { y: 13.5, w: 3.2, h: 3.2, ink: INK.robot, color: 0x5b3fa8, pad: 0.44 });
      for (const s of SIDES) { tail(t, { x: s * 0.75, y0: 15.8, y1: 14.2 - (s > 0 ? 0.3 : 0), w: 0.24, out: 0.62, color: WHITE, surf: CLOTH, swing: 0.4, thick: 0.1, set: 'neck' }); }
      roundGoggles(t, t.ring({ y: 22.5, z: 1.0, tilt: -14, set: 'head' }), { strap: 0x2a2432, r: 0.98, at: 0.35 });
    },
    luau(t) {
      t.with({ ink: [INK.aloha, 0.2] }, () => t.shell({ inside: top(t, { hem: 9.6, neck: 16.6, tilt: 8, sleeve: 3.1, open: (y) => smooth(13, 16.4, y) * 1.5 + smooth(11.4, 9.8, y) * 0.9 - 0.4 }), pad: 0.4, color: 0x1597c4, surf: CLOTH, trim: { r: 0.14, color: 0xfff0d8, surf: CLOTH } }));
      buttons(t, [[0, 12.4], [0, 11.3]], { color: WHITE, surf: PLASTIC, r: 0.2, pad: 0.42 });
      lei(t, t.ring({ y: 15.5, z: 0.5, tilt: 24, set: 'neck', ease: 4 }), { r: 0.95, count: 17, lift: 0.75 });
      const h = t.ray([3.5, 24.4, 12], [-0.1, -0.12, -1], 'head');
      if (h) flower(t, V(h.p).addScaledVector(V(h.n), 0.5).toArray(), h.n, t.skinOf('head'), 1.15, 0xff4f8a, 0xffd23a);
    },
  },

  atreyu: {
    super(t) {
      noCollar(t);
      t.with({ ink: [INK.twill, 0.6] }, () => t.shell({ inside: top(t, { hem: 9.2, neck: 14.7, z: 0.5, tilt: 15, sleeve: 2.4 }), pad: 0.26, color: 0x2458d8, surf: SATIN, trim: { r: 0.18, color: 0xffd030, surf: SATIN } }));
      badge(t, { y: 12.1, w: 4.0, h: 3.4, ink: INK.super, color: 0xffd030, pad: 0.36, round: true, surf: SATIN, trim: { r: 0.15, color: 0xe01f2d, surf: SATIN } });
      belt(t, { y: 9.8, h: 0.8, color: 0xffd030, surf: SATIN, ink: null });
      cape(t, { y0: 15.2, y1: 9.6, w0: 3.6, w1: 5.4, out: 0xe01f2d, inside: 0xb01424, flare: 2.6, gap: 0.6, set: 'over' });
      t.wrap(t.ring({ y: 14.8, z: 0.55, tilt: 15, ease: 3 }), { section: rope(0.34, 1.5), color: 0xe01f2d, surf: SATIN });
      for (const s of SIDES) { const q = t.ringAt(t.ring({ y: 14.8, z: 0.55, tilt: 15, ease: 3 }), s * 0.62); jewel(t, V(q.p).addScaledVector(V(q.n), 0.75).toArray(), 0.42, 0xffd030, { surf: GOLD, skin: q.skin }); }
      t.shell({ inside: cuffBand(4.6, 6.2), pad: 0.34, color: 0xe01f2d, surf: SATIN, trim: { r: 0.14, color: 0xffd030, surf: SATIN } });
    },
    patrol(t) { skiPatrol(t, { dog: true, hem: 9.4, neck: 14.7, sleeve: 5.6, goggles: { y: 20.7, z: 0.4, tilt: -13 }, badgeAt: [0, 12.1, 3.6] }); },
    skipper(t) {
      noCollar(t);
      t.with({ ink: [INK.twill, 0.6] }, () => t.shell({ inside: top(t, { hem: 9.4, neck: 14.8, z: 0.5, tilt: 15, sleeve: 5.4, open: (y) => smooth(11.8, 14.4, y) * 1.7 - 0.05 }), pad: 0.34, surf: CLOTH, color: NAVY, trim: { r: 0.15, color: GOLDEN, surf: GOLD } }));
      t.shell({ inside: cuffBand(4.35, 4.75), pad: 0.4, color: GOLDEN, surf: GOLD, cull: false });
      for (const s of SIDES) buttons(t, [[s * 1.35, 12.2], [s * 1.35, 11.1], [s * 1.35, 10.0]], { r: 0.27, pad: 0.42 });
      kerchief(t, { y: 14.75, z: 0.55, tilt: 15, depth: 2.3, color: RED, ink: null, r: 0.36, out: 0.24 });
      captain(t, { r: 1.55, z: 2.2, tilt: 15, slide: false, flare: 1.22 });
    },
  },

  shiloh: {
    flower(t) {
      const head = t.ring({ y: 21.9, z: 0.35, tilt: -22, set: 'head', ease: 4 });
      t.cover((v) => (v.head > 0.4 ? v.y - 21.2 - (v.z - 0.35) * 0.4 : -9));
      lei(t, head, { r: 0.85, count: 15, colors: [0xffffff, 0xffb02e, 0xff6fa8, 0x8a6cff], lift: 0.35, bone: 'head' });
      noCollar(t);
      lei(t, t.ring({ y: 14.6, z: 0.55, tilt: 18, ease: 3 }), { r: 1.05, count: 18, colors: [0xffffff, 0xff8a2e, 0xff4f8a, 0x8a6cff], lift: 0.4 });
      // a big wooden peace sign
      const h = t.front(0, 10.9), p = [0, 10.9, Math.max(h.p[2], t.front(0, 12.2).p[2]) + 0.75], skin = t.skinOf([['chest', 0.6], ['spine', 0.4]]), o = { pos: p, color: 0xd89a4a, surf: [0.5, 0, 0], skin };
      t.with({ flap: 0.12 }, () => {
        t.add(new THREE.TorusGeometry(1.25, 0.2, 8, 32), o);
        t.add(new THREE.CylinderGeometry(0.16, 0.16, 2.5, 8), o);
        for (const s of SIDES) t.add(new THREE.CylinderGeometry(0.16, 0.16, 1.25, 8), { ...o, pos: [s * 0.44, p[1] - 0.44, p[2]], rot: [0, 0, s * 45] });
      });
    },
    burglar(t) {
      noTag(t); noCollar(t);
      t.with({ ink: [INK.stripes, 0.62] }, () => t.shell({ inside: top(t, { hem: 9.2, neck: 14.9, z: 0.5, tilt: 15, sleeve: 5.8 }), pad: 0.32, surf: WOOL, color: WHITE, trim: { r: 0.26, color: 0x1a1820, surf: WOOL } }));
      beanie(t, { y: 20.4, z: 0.6, tilt: 21, color: 0x2a2733, cuffH: 1.1, pad: 0.42 });
      // the loot sack, over the shoulder
      const b = t.back(-1.8, 13), c = C(0xb08a58), skin = t.skinOf([['chest', 0.8], ['spine', 0.2]]), o = [-2.2, 12.9, b.p[2] - 1.9];
      t.with({ ink: [INK.weave, 0.5] }, () => t.add(new THREE.SphereGeometry(1, 28, 20), { skin, pos: o, surf: CLOTH, warp: (p) => { const u = smooth(0.35, 1, p.y), k = (1 - 0.72 * u) * (1 + 0.1 * Math.sin(Math.atan2(p.z, p.x) * 5) * (0.3 + u)); p.set(p.x * 2.3 * k, p.y * 2.7 + u * 0.8, p.z * 2.0 * k); }, colorFn: (p, n, col) => col.copy(c).multiplyScalar(0.9 + 0.2 * noise3(p.x, p.y, p.z)) }));
      t.add(new THREE.TorusGeometry(0.8, 0.2, 6, 18), { pos: [o[0], o[1] + 2.75, o[2]], rot: [90, 0, 0], color: 0x6a4424, surf: LEATHER, skin });
      // what is in it: a ball, a squeaky bone
      t.add(ball(0.95, 16), { pos: [o[0] - 0.9, o[1] + 3.5, o[2] + 0.1], color: 0xb8e02c, surf: WOOL, skin });
      t.add(new THREE.CapsuleGeometry(0.34, 1.6, 4, 10), { pos: [o[0] + 0.8, o[1] + 3.8, o[2]], rot: [0, 0, -24], color: 0xff5f8a, surf: PLASTIC, skin });
      for (const [x, y] of [[-0.05, 0.85], [0.75, 0.62]]) t.add(ball(0.45, 10), { pos: [o[0] + 1.15 + x, o[1] + 3.85 + y, o[2]], color: 0xff5f8a, surf: PLASTIC, skin });
      shoulderStrap(t, -1.9, 14.6, 10.4, { color: 0x6a4424, r: 0.3, surf: LEATHER, lift: 0.4 });
    },
    santa(t) {
      noCollar(t);
      t.with({ ink: [INK.twill, 0.5] }, () => t.shell({ inside: top(t, { hem: 9.0, neck: 14.8, z: 0.5, tilt: 15, sleeve: 5.7 }), pad: 0.36, color: RED, surf: [0.7, 0, 0], trim: { r: 0.5, color: WHITE, surf: WOOL } }));
      belt(t, { y: 10.2, h: 1.0, out: 0.6 });
      t.strap(t.path([[[0, 14, 30], [0, 0, -1], 'torso'], [[0, 10.9, 30], [0, 0, -1], 'torso']], 12), { r: 0.42, flat: 0.7, lift: 0.4, color: WHITE, surf: WOOL });
      stocking(t, { r: 2.75, z: 0.4, tilt: -14, high: 5.4, flop: [3.4, -1.4, -1.6], brimR: 0.72 });
    },
  },

  kyla: {
    trail(t) {
      noCollar(t);
      backpack(t, { y: 13.2, color: 0x2f7d5b, dark: 0x1d5a40, w: 4.4, h: 3.8, d: 1.5, roll: 0xe07a2c });
      kerchief(t, { y: 14.75, z: 0.55, tilt: 15, depth: 3.4, color: 0xe85a1c, out: 0.62 });
      // a ranger's hat: flat brim, four dents in the crown
      const r = 2.4, at = t.seat(r, { z: 0.4, tilt: -10 }), H = Math.max(2.7, at.rise + 0.8);
      t.with({ ink: [INK.twill, 0.7] }, () => t.lathe([[r * 0.92, -at.skirt], [r * 0.95, -0.02], [4.5, 0], [4.6, 0.1], [4.5, 0.2], [r * 1.06, 0.24], [r * 1.0, 0.5], [r * 0.9, H * 0.55], [r * 0.55, H * 0.86], [r * 0.16, H], [0, H]], { seg: 40, matrix: at.matrix, color: 0xb59a64, surf: CLOTH, warp: (p) => { const u = smooth(H * 0.35, H * 0.8, p.y) * smooth(H * 1.02, H * 0.85, p.y), a = Math.atan2(p.x, p.z), k = 1 - 0.24 * u * Math.max(0, Math.cos(a * 4 + PI)); p.x *= k; p.z *= k; } }));
      t.lathe([[r * 1.0, 0.26], [r * 1.07, 0.3], [r * 1.02, 0.78], [r * 0.95, 0.82]], { seg: 32, matrix: at.matrix, color: 0x5a3418, surf: LEATHER });
      t.tuck(at, 4.4);
    },
    lifeguard(t) {
      noCollar(t);
      const puff = (v) => 0.5 + 0.42 * Math.abs(Math.sin(PI * (v.y - 9.1) / 1.95)) ** 0.5;
      t.with({ ink: [INK.twill, 0.7] }, () => t.shell({ inside: top(t, { hem: 9.1, neck: 14.6, z: 0.5, tilt: 16, open: () => 0.28, hole: 0.36 }), pad: puff, color: 0xff5a1c, surf: [0.55, 0, 0], trim: { r: 0.2, color: 0xffd83a, surf: CLOTH } }));
      for (const y of [12.1, 10.2]) belt(t, { y, h: 0.55, out: 1.05, color: BLACK, surf: CLOTH, buckle: SILVER, ink: [INK.weave, 0.8] });
      // a whistle on a cord
      const ring = t.ring({ y: 14.7, z: 0.55, tilt: 18, ease: 3 }), f = t.front(0, 13);
      t.wrap(ring, { section: rope(0.16), color: 0xffd83a, surf: CLOTH });
      const w = { skin: t.skinAt(f.i), color: 0xffd83a, surf: PLASTIC };
      t.add(new THREE.CylinderGeometry(0.42, 0.42, 0.5, 16), { ...w, pos: [0.2, 12.9, f.p[2] + 1.2], rot: [0, 0, 90] });
      t.add(box(0.42, 0.34, 0.95, 0.08), { ...w, pos: [0.2, 13.15, f.p[2] + 1.65] });
      visor(t, t.ring({ y: 21.3, z: 0.6, tilt: -14, set: 'head', ease: 4 }), { color: WHITE, len: 2.1, h: 0.95, drop: 0.35 });
    },
    baller(t) {
      noTag(t); noCollar(t);
      t.with({ ink: [INK.twill, 1.0] }, () => t.shell({ inside: top(t, { hem: 9.0, neck: 14.0, z: 0.5, tilt: 20, hole: 0.3 }), pad: 0.32, surf: SATIN, trim: { r: 0.22, color: 0xffb81c, surf: SATIN }, color: 0x1d4fc4 }));
      badge(t, { y: 11.6, w: 3.4, h: 3.2, ink: INK.seven, color: 0x1d4fc4, pad: 0.36, surf: SATIN });
      badge(t, { y: 11.8, w: 3.6, h: 3.4, ink: INK.seven, color: 0x1d4fc4, pad: 0.36, surf: SATIN, back: true });
      const head = t.ring({ y: 21.35, z: 0.4, tilt: -18, set: 'head', ease: 4 });
      t.with({ ink: [INK.knit, 0.8] }, () => {
        t.wrap(head, { section: [[0, -0.55], [0.36, -0.5], [0.5, 0], [0.36, 0.5], [0, 0.55]], color: (a, k, c) => c.set(k === 2 ? 0xffb81c : WHITE), surf: WOOL, bone: 'head' });
        t.shell({ inside: cuffBand(4.8, 6.4), pad: 0.5, color: WHITE, surf: WOOL, trim: { r: 0.3, color: WHITE, surf: WOOL } });
      });
    },
  },

  tessie: {
    ski(t) {
      knitHat(t, { r: 1.85, high: 2.6, tilt: -6, z: 1.7, slide: false, color: 0xe8432e, stripe: 0xfff0dc, cuff: 0xfff0dc });
      scarf(t, [t.ring({ y: 18.7, z: 0.9, tilt: 8, ease: 3 }), t.ring({ y: 17.5, z: 0.7, tilt: 12, ease: 3 })], { r: 0.72, colors: [0xe8432e, 0xe8432e, 0xfff0dc], stripe: 0.2, tails: [{ x: 1.0, y0: 17.6, y1: 12.7, w: 1.9, out: 0.75, slant: 0.4 }, { x: -0.7, y0: 17.4, y1: 13.8, w: 1.8, out: 0.6, slant: -0.4 }] });
    },
    luau(t) {
      const at = straw(t, { r: 1.95, brim: 3.9, z: 2.3, tilt: -17, high: 1.9, droop: 0.15, color: 0xe8c676, band: 0xff4f8a });
      flower(t, new THREE.Vector3(1.5, 0.7, 1.55).applyMatrix4(at.matrix).toArray(), [0.7, 0.2, 0.7], t.skinOf('head'), 0.95, 0xff8a2e, 0xfff0a0);
      lei(t, t.ring({ y: 18.2, z: 0.8, tilt: 14, ease: 3 }), { r: 0.9, count: 13, lift: 0.3 });
      lei(t, t.ring({ y: 16.4, z: 0.4, tilt: 24, ease: 4 }), { r: 1.0, count: 20, colors: [0xfff2dc, 0xffb02e, 0x8a5cff], lift: 0.35 });
    },
    floatie(t) {
      // a rubber ring with a duck's head; it sits on the hips, below the arms
      const y = 10.6, c = [0, y, -0.4], skin = t.skinOf([['hips', 0.6], ['spine', 0.4]]), ring = t.ring({ y, z: -0.4, tilt: 6, set: 'torso', ease: 6 }), R = 1.35;
      t.wrap(ring, { section: Array.from({ length: 14 }, (_, k) => { const a = (k / 14) * PI * 2; return [R * 0.72 + Math.cos(a) * R, Math.sin(a) * R]; }), color: (a, k, col) => col.set(Math.floor(a / (PI * 2) * 12) % 2 ? 0xffd21e : 0xffe45a), surf: PLASTIC });
      const f = t.ringAt(ring, 0), o = [0, f.p[1] + 1.7, f.p[2] + R * 1.35], duck = { skin, color: 0xffd21e, surf: PLASTIC };
      t.add(ball(1.35, 20), { ...duck, pos: o });
      t.add(new THREE.CylinderGeometry(0.85, 1.15, 1.4, 16), { ...duck, pos: [0, o[1] - 1.2, o[2] - 0.3], rot: [-14, 0, 0] });
      t.add(ball(0.72, 14), { ...duck, pos: [0, o[1] - 0.15, o[2] + 1.35], scale: [1.2, 0.42, 1.15], color: 0xff7a1a });
      for (const s of SIDES) { t.add(ball(0.3, 10), { ...duck, pos: [s * 0.72, o[1] + 0.42, o[2] + 0.95], color: 0x15131a }); t.add(ball(0.1, 6), { ...duck, pos: [s * 0.78, o[1] + 0.54, o[2] + 1.2], color: 0xffffff }); }
      const b = t.ringAt(ring, PI);
      t.add(new THREE.ConeGeometry(0.8, 1.7, 12), { ...duck, pos: [0, b.p[1] + 1.1, b.p[2] - R * 1.5], rot: [-50, 0, 0], scale: [1.2, 1, 0.6] });
      // mask pushed up, snorkel at the side
      const head = t.ring({ y: 27.1, z: 2.4, tilt: -6, set: 'head', ease: 4 });
      skiGoggles(t, head, { strap: 0x16323e, frame: 0x18c0d8, lens: [0x9af0ff, 0x4ab8f0], wide: 1.0, h: 1.5 });
      const q = t.ringAt(head, -1.35), p = V(q.p).addScaledVector(V(q.n), 0.55);
      t.addTube([[0, -1.9, 1.4], [-0.1, -2.1, 0.7], [-0.15, -1.2, 0.1], [-0.1, 0.8, 0], [0, 3.0, -0.4]].map((d) => p.clone().add(V(d))), { radius: () => 0.26, radial: 10, segments: 20, colorFn: (pt, u, col) => col.set(u > 0.86 ? 0xff5a1c : 0x18c0d8), surf: PLASTIC, skin: () => 'head' });
    },
  },

  clawdius: {
    chef(t) {
      const at = shellSeat(t), r = at.r;
      t.lathe([[r * 0.95, -at.skirt], [r * 1.0, 0], [r * 1.0, 1.7], [r * 0.95, 1.75]], { seg: 36, matrix: at.matrix, bone: 'chest', color: WHITE, surf: CLOTH });
      const H = 5.4;
      t.lathe([[r * 0.95, 1.6], [r * 1.24, 2.4], [r * 1.42, H * 0.7], [r * 1.3, H * 0.92], [r * 0.8, H], [0, H * 1.03]], { seg: 48, matrix: at.matrix, bone: 'chest', color: 0xffffff, surf: CLOTH, warp: (p) => { const u = smooth(1.6, 3, p.y) * smooth(H * 1.08, H * 0.8, p.y), k = 1 + 0.07 * u * Math.sin(Math.atan2(p.x, p.z) * 9); p.x *= k; p.z *= k; } });
      // a red scarf round the hat band; the tools of the trade on his back
      t.lathe([[r * 0.99, 0.55], [r * 1.05, 0.62], [r * 1.05, 1.15], [r * 0.99, 1.22]], { seg: 36, matrix: at.matrix, bone: 'chest', color: RED, surf: CLOTH });
      onBack(t, -2.4, 13, 30, 9.5, (m, skin, top) => t.add(ball(1, 16), { matrix: m, pos: [0, top + 0.9, 0], scale: [1.05, 1.5, 0.4], color: 0xa87440, surf: [0.7, 0, 0], skin }), 1.0);
      onBack(t, 2.4, 13, -30, 9.5, (m, skin, top) => t.add(new THREE.SphereGeometry(1.35, 20, 10, 0, PI * 2, PI / 2, PI / 2), { matrix: m, pos: [0, top + 0.2, -0.5], rot: [-90, 0, 0], color: SILVER, surf: CHROME, skin }), 1.5, SILVER);
    },
    pirate(t) {
      const at = shellSeat(t, 2.8), r = at.r, H = 3.3, m = at.matrix.multiply(new THREE.Matrix4().makeRotationX(0.07)).setPosition(at.base.x, at.base.y + 0.2, at.base.z + 0.35);
      t.with({ ink: [INK.leather, 0.24] }, () => {
        t.lathe([[r * 0.95, -at.skirt], [r * 1.0, H * 0.4], [r * 0.92, H * 0.8], [r * 0.6, H], [0, H * 1.04]], { seg: 36, matrix: m, bone: 'chest', color: 0x1c1822, surf: LEATHER });
        // three turned-up sides
        t.lathe([[r * 0.95, -0.1], [r * 1.5, 0.05], [r * 1.72, 0.9], [r * 1.78, 1.75], [r * 1.7, 1.8], [r * 1.6, 1.0], [r * 1.35, 0.25], [r * 0.98, 0.2]], { seg: 60, matrix: m, bone: 'chest', color: 0x241e2c, surf: LEATHER, warp: (p) => { const rad = Math.hypot(p.x, p.z), a = Math.atan2(p.x, p.z), k = 0.5 + 0.5 * Math.cos(a * 3 + 0), u = clamp((rad - r) / (r * 0.75)), q = 1 + u * 0.16 * (1 - k) - u * 0.16 * k; p.x *= q; p.z *= q; p.y += u * u * (1.7 * k - 0.55 * (1 - k)); } });
      });
      plate(t, { matrix: m, bone: 'chest', pos: [0, 1.65, r * 1.62], rot: [-12, 0, 0], w: 2.5, ink: INK.bones, color: 0x241e2c, surf: LEATHER, d: 0.2 });
      parrot(t);
      onBack(t, 2.4, 13.2, -32, 9, (m, skin, top) => {
        // a cutlass, point down: the hilt shows over the shell
        t.add(new THREE.TorusGeometry(0.75, 0.15, 6, 18, PI * 1.2), { matrix: m, pos: [0.35, top - 0.2, 0], rot: [0, 0, -110], color: GOLDEN, surf: GOLD, skin });
        t.add(box(2.0, 0.3, 0.6, 0.12), { matrix: m, pos: [0, top - 1.2, 0], color: GOLDEN, surf: GOLD, skin });
        t.add(ball(0.42, 10), { matrix: m, pos: [0, top + 0.2, 0], color: GOLDEN, surf: GOLD, skin });
        t.add(box(1.0, 7.6, 0.45, 0.2), { matrix: m, pos: [0, -0.9, 0], color: 0x4a2814, surf: LEATHER, skin });
      }, 1.0, 0x2a1a14);
    },
    miner(t) {
      const at = shellSeat(t), r = at.r, H = 3.2, m = at.matrix;
      t.lathe([[r * 0.95, -at.skirt], [r * 0.98, -0.02], [r * 1.32, 0], [r * 1.34, 0.14], [r * 1.05, 0.34], [r * 1.02, H * 0.4], [r * 0.86, H * 0.75], [r * 0.5, H * 0.96], [0, H]], { seg: 40, matrix: m, bone: 'chest', color: 0xf2b01c, surf: PLASTIC, warp: (p) => { p.y += 0.16 * Math.exp(-((p.x / 0.35) ** 2)) * smooth(0.6, 1.4, p.y); } });
      t.lathe([[r * 1.03, 0.4], [r * 1.08, 0.45], [r * 1.05, 0.95], [r * 1.0, 1.0]], { seg: 36, matrix: m, bone: 'chest', color: 0x3a2416, surf: LEATHER });
      const lamp = m.clone().multiply(along([0, 1.75, r * 0.92], [0, 0.12, 1]));
      t.lathe([[0.6, -0.3], [0.95, 0], [1.0, 0.75], [0.86, 0.8], [0.8, 0.6]], { seg: 24, matrix: lamp, bone: 'chest', color: SILVER, surf: CHROME });
      t.lathe([[0.85, 0.6], [0.5, 0.74], [0, 0.78]], { seg: 20, matrix: lamp, bone: 'chest', color: 0xfff0a8, surf: [0.1, 0, 1.6] });
      onBack(t, -2.2, 13.2, 28, 9.5, (u, skin, top) => t.addTube([[-2.7, top - 1.1, 0], [-1.3, top - 0.25, 0], [0, top, 0], [1.3, top - 0.25, 0], [2.7, top - 1.1, 0]].map((q) => V(q).applyMatrix4(u)), { radius: (q) => 0.1 + 0.42 * Math.sin(q * PI), radial: 8, segments: 20, color: SILVER, surf: CHROME, skin: () => 'chest' }));
      // a sack of nuggets beside it
      const b = t.back(3, 12, 'over'), skin = t.skinOf('chest'), o = [3.2, 12.6, b.p[2] - 1.5];
      t.with({ ink: [INK.weave, 0.5] }, () => t.add(new THREE.SphereGeometry(1, 22, 16), { pos: o, skin, color: 0xa88454, surf: CLOTH, warp: (p) => { const u = smooth(0.3, 1, p.y), k = 1 - 0.45 * u; p.set(p.x * 1.9 * k, p.y * 1.9, p.z * 1.5 * k); } }));
      const rand = rng(9);
      for (let i = 0; i < 9; i++) t.add(new THREE.IcosahedronGeometry(0.42 + rand() * 0.25, 0), { pos: [o[0] + (rand() - 0.5) * 1.7, o[1] + 1.8 + rand() * 0.55, o[2] + (rand() - 0.5) * 1.1], rot: [rand() * 90, rand() * 90, 0], color: GOLDEN, surf: GOLD, skin });
    },
  },

  yeti: {
    dealer(t) {
      const cut = { hem: 11.0, neck: 19.2, z: 0.6, tilt: 14, open: (y) => 0.35 + smooth(13.5, 18.5, y) * 2.2, hole: 0.3 };
      t.with({ ink: [INK.suits, 0.36] }, () => t.shell({ inside: top(t, cut), pad: 0.42, color: 0x17151d, surf: SATIN, trim: { r: 0.2, color: GOLDEN, surf: GOLD } }));
      buttons(t, [[1.3, 12.0], [1.4, 13.3]], { r: 0.28, pad: 0.45 });
      const f = t.front(0, 14.9);
      t.cover((v) => (v.z > 0 && v.head < 0.5 ? Math.min(2.6 - Math.abs(v.x), 1.3 - Math.abs(v.y - 14.9)) : -9));
      bowTie(t, { ...f, p: [0, 14.9, f.p[2] + 0.5], n: [0, 0, 1] }, { color: 0xe0202c, w: 2.3, h: 1.9, out: 0.6 });
      t.shell({ inside: cuffBand(3.0, 4.1), pad: 0.55, color: 0xd8242e, surf: SATIN, trim: { r: 0.14, color: GOLDEN, surf: GOLD } });
      visor(t, t.ring({ y: 23.7, z: 1.8, tilt: -8, set: 'head', ease: 4 }), { color: 0x0f8a4a, clear: 0x18c868, band: 0x11141a, len: 2.7, h: 0.75, wide: 1.1, drop: 1.0 });
      t.cover((v) => (v.head > 0.5 ? Math.min(v.z - 2, v.y - 22.9, 25.5 - v.y) : -9));
    },
    patrol(t) { skiPatrol(t, { hem: 10.6, neck: 19.0, z: 0.6, tilt: 12, sleeve: null, hole: 0.3, goggles: { y: 24.0, z: 1.8, tilt: -10 }, badgeAt: [2.4, 15.6, 3.0], pad: 0.5, rope: true }); },
    aloha(t) {
      t.with({ ink: [INK.aloha, 0.15] }, () => t.shell({ inside: top(t, { hem: 10.2, neck: 19.2, z: 0.6, tilt: 14, sleeve: 3.6, open: (y) => 0.2 + smooth(14, 18.6, y) * 2.3 + smooth(12.4, 10.4, y) * 1.2 }), pad: 0.55, color: 0xe8462c, surf: CLOTH, trim: { r: 0.18, color: 0xfff0d8, surf: CLOTH } }));
      lei(t, t.ring({ y: 17.8, z: 0.4, tilt: 24, ease: 5 }), { r: 1.15, count: 20, lift: 0.8, colors: [0xfff2dc, 0xffc42e, 0xff5f9a] });
      shades(t, t.ring({ y: 23.9, z: 1.8, tilt: -8, set: 'head', ease: 4 }), { frame: 0xffd23a, h: 1.5 });
    },
  },

  sucktron: {
    vacquero(t) {
      const seat = boxSeat(t, 3.5);
      cowboy(t, { r: 3.4, brim: 7.0, high: 3.9, color: 0xdcc49a, band: 0x5a2a16, curl: 2.4, seat });
      const skin = t.skinOf('chest');
      bandanaBox(t, 0x2458c8);
      const f = t.front(3.6, 18, 'hard');
      if (f) t.add(starShape(1.15, 0.26), { pos: [3.7, 17.9, f.p[2] + 0.35], color: GOLDEN, surf: GOLD, skin });
      moustache(t);
    },
    jingle(t) {
      const seat = boxSeat(t, 3.5);
      stocking(t, { r: 3.6, high: 7.2, color: RED, seat, flop: [5.0, -1.8, -1.4], brimR: 0.85 });
      // a string of lights wound round the body
      const K = [0xff3040, 0x36e05a, 0x3aa0ff, 0xffd030], rand = rng(5);
      for (const [y, tilt, bone] of [[17.9, 6, 'chest'], [11.0, -7, 'spine']]) {
        const ring = t.ring({ y, z: 0, tilt, set: 'hardTorso', count: 60, ease: 3 }), sk = t.skinOf(bone);
        t.wrap(ring, { section: rope(0.14, 1, 5).map(([d, h]) => [d + 0.12, h]), color: 0x1c5a32, surf: CLOTH, bone });
        for (let i = 0; i < 18; i++) { const q = t.ringAt(ring, (i + 0.5) / 18 * PI * 2), n = V(q.n).add(new THREE.Vector3(0, i % 2 ? 0.5 : -0.5, 0)).normalize(); t.add(new THREE.SphereGeometry(1, 8, 6), { matrix: along(V(q.p).addScaledVector(V(q.n), 0.4).addScaledVector(n, 0.25).toArray(), n.toArray(), [0.27, 0.42, 0.27]), color: K[(i + (rand() * 2 | 0)) % 4], surf: [0.15, 0, 1.3], skin: sk }); }
      }
      bowTie(t, { p: [0, 18.5, t.front(0, 18.5, 'hardTorso').p[2]], n: [0, 0, 1], skin: t.skinOf('chest') }, { color: RED, w: 2.6, h: 2.2, out: 0.7 });
    },
    jackpot(t) {
      // gold paint wherever the shell was red
      const hsl = {}, gold = C(0xf4b21c), deep = C(0xb8740a);
      t.repaint((v, c, s) => {
        c.getHSL(hsl);
        if ((hsl.h < 0.03 || hsl.h > 0.92) && hsl.s > 0.55 && s[2] < 0.2) { const k = hsl.l; c.copy(deep).lerp(gold, smooth(0.08, 0.3, k)); s[0] = Math.max(0.18, s[0] * 0.8); s[1] = 0.8; }
      });
      const seat = boxSeat(t, 2.2, false), y = seat.base.y + 2.7, bone = 'head';
      // the sign on top, with chasing bulbs round the edge
      const at = (x, dy, dz) => [x, y + dy, dz - 0.2];
      for (const s of SIDES) t.add(new THREE.CylinderGeometry(0.24, 0.24, 2.4, 10), { pos: [s * 2, y - 2, -0.2], color: SILVER, surf: CHROME, bone });
      t.add(box(7.4, 3.9, 1.4, 0.55), { pos: at(0, 0, 0), color: 0xc8102e, surf: PLASTIC, bone });
      plate(t, { pos: at(0, 0, 0.72), w: 5.9, h: 2.7, ink: INK.jackpot, color: 0xfff2c4, bone, round: false, d: 0.24, surf: [0.4, 0, 0.12] });
      for (let i = 0; i < 22; i++) { const u = i / 22 * 2 * (7 + 3.4), e = u < 7 ? [u - 3.5, 1.7] : u < 10.4 ? [3.5, 1.7 - (u - 7)] : u < 17.4 ? [3.5 - (u - 10.4), -1.7] : [-3.5, -1.7 + (u - 17.4)]; t.add(ball(0.24, 8), { pos: at(e[0], e[1], 0.78), color: i % 2 ? 0xfff0b0 : 0xffc02e, surf: [0.2, 0, i % 2 ? 1.5 : 0.7], bone }); }
      // a chain with a coin
      const ring = t.ring({ y: 18.6, z: 0, tilt: 20, set: 'hardTorso', count: 44, ease: 4 });
      for (let i = 0; i < 34; i++) { const q = t.ringAt(ring, (i / 34) * PI * 2); if (Math.abs(q.p[0]) > 3.6) continue; /* under the shoulder plates */ t.add(new THREE.TorusGeometry(0.36, 0.13, 5, 12), { matrix: along(V(q.p).addScaledVector(V(q.n), 0.3).toArray(), q.n), rot: [i % 2 ? 90 : 0, 0, i % 2 ? 0 : 90], color: GOLDEN, surf: GOLD, skin: t.skinOf('chest') }); }
      const f = t.ringAt(ring, 0);
      t.add(new THREE.CylinderGeometry(1.35, 1.35, 0.36, 28), { pos: [0, f.p[1] - 1.2, f.p[2] + 0.75], rot: [90, 0, 0], color: GOLDEN, surf: GOLD, skin: t.skinOf('chest') });
      t.add(starShape(0.8, 0.2), { pos: [0, f.p[1] - 1.2, f.p[2] + 0.98], color: 0xfff0b0, surf: GOLD, skin: t.skinOf('chest') });
    },
  },
};

// ------------------------------------------------------------------ pieces shared by a few

function skiPatrol(t, { dog = false, hem, neck, z = 0.5, tilt = 15, sleeve, hole, goggles, badgeAt, pad = 0.42, rope: coil = false }) {
  if (dog) noCollar(t);
  const [bx, by, bw] = badgeAt;
  t.with({ ink: [INK.twill, 0.7] }, () => t.shell({
    inside: top(t, { hem, neck, z, tilt, sleeve, hole }), pad, surf: [0.55, 0, 0], trim: { r: 0.24, color: 0x20242c, surf: CLOTH },
    color: RED,
  }));
  // reflective bands
  const cut = top(t, { hem, neck, z, tilt, sleeve, hole }), band = (w, extra, color) => t.shell({ inside: (v) => Math.min(cut(v) + 0.02, w - Math.abs(v.arm > 0.5 ? (sleeve ? v.s - sleeve + 1.2 : 9) : v.y - hem - 1.3)), pad: pad + extra, color, surf: [0.5, 0, 0.03], cull: false });
  band(0.5, 0.05, 0xffd83a);
  band(0.24, 0.1, 0xf2f4f6);
  t.wrap(t.ring({ y: neck - 0.1, z, tilt, ease: 4 }), { section: [[0, -0.6], [pad + 0.2, -0.6], [pad + 0.5, 0], [pad + 0.35, 0.6], [0.1, 0.6]], color: 0x20242c, surf: CLOTH });
  badge(t, { x: bx, y: by, w: bw, ink: INK.patrol, color: RED, pad: pad + 0.06 });
  badge(t, { x: 0, y: lerp(hem, neck, dog ? 0.58 : 0.68), w: dog ? 3.8 : 5, ink: INK.patrol, color: RED, pad: pad + 0.06, back: true });
  skiGoggles(t, t.ring({ ...goggles, set: 'head', ease: 4 }), {});
  if (coil) {
    // a rescue rope worn across the chest, over one shoulder and under the other arm
    for (const [y, d] of [[15.2, 0], [14.5, 0.12]]) t.wrap(t.ring({ y, z: -0.2, roll: 34, set: 'torso', ease: 6, count: 56 }), { section: rope(0.36, 1.05).map(([o, h]) => [o + pad - 0.05 + d, h]), color: (a, k, c) => c.set(Math.floor(a / (PI * 2) * 28) % 2 ? 0xffc02e : 0xff7a1a), surf: CLOTH });
  }
}

function boa(t, ring, { r, color }) {
  const start = t.I.length, c = C(color);
  t.wrap(ring, { section: rope(r, 1.05, 7), color: tone(color, 0.6), surf: WOOL });
  t.addTufts({ triStart: start, triEnd: t.I.length }, { count: 900, width: 0.3, lift: 0.75, seed: 12, length: () => 1.0, flow: (p, n, out) => out.set(noise3(p.x * 2, p.y * 2, p.z * 2), noise3(p.y * 2, p.z * 2, p.x * 2) - 0.2, noise3(p.z * 2, p.x * 2, p.y * 2)), colorFn: (p, a, b) => { a.copy(c).multiplyScalar(0.7); b.copy(c).lerp(C(0xffffff), 0.35); } });
}

/** Clawdius has no head to speak of: hats sit on top of the shell, in place of whatever he wears there. */
function shellSeat(t, r = 2.9, z = -0.9) {
  const y = [];
  for (let k = 0; k < 16; k++) { const a = k / 16 * PI * 2, h = t.top(Math.sin(a) * r, z + Math.cos(a) * r, 'solid'); if (h) y.push(h.p[1]); }
  const mid = t.top(0, z, 'solid')?.p[1] ?? 15.6, low = y.length ? Math.min(...y) : mid, base = lerp(low, y.length ? Math.max(...y) : mid, 0.75) - 0.1;
  t.remove((v) => v.arm < 0.1 && v.leg < 0.1 && v.y > base + 0.1 && Math.hypot(v.x, v.z - z) < r + 0.5 && !(v.z > 2.2 && Math.abs(v.x) > 0.9));
  const b = new THREE.Vector3(0, base, z);
  return { base: b, r, rise: mid - base, skirt: base - low + 0.2, matrix: new THREE.Matrix4().makeTranslation(b.x, b.y, b.z) };
}

/** A long tool carried across the back, handle first. make(add) puts the head on its top end. */
function onBack(t, x, y, roll, length, make, out = 0.9, color = 0xa87440) {
  const b = t.back(x, 11, 'over'), skin = t.skinOf('chest'), m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, b.p[2] - out), new THREE.Quaternion().setFromEuler(new THREE.Euler(8 * PI / 180, 0, roll * PI / 180)), new THREE.Vector3(1, 1, 1));
  t.add(new THREE.CylinderGeometry(0.22, 0.3, length, 10), { matrix: m, color, surf: [0.7, 0, 0], skin });
  make(m, skin, length / 2);
}

function parrot(t) {
  const h = t.top(-6.0, 1.0, 'solid');
  if (!h) return;
  const skin = t.skinAt(h.i), o = h.p, add = (g, pos, color, extra = {}) => t.add(g, { pos: [o[0] + pos[0], o[1] + pos[1], o[2] + pos[2]], color, surf: [0.6, 0, 0], skin, ...extra });
  add(ball(1, 16), [0, 1.25, 0], 0x22b04a, { scale: [0.85, 1.15, 0.85], rot: [-12, 0, 0] });
  add(ball(0.72, 14), [0, 2.65, 0.25], 0xe0242e);
  add(new THREE.ConeGeometry(0.34, 0.8, 10), [0, 2.55, 1.0], 0xffc02e, { rot: [115, 0, 0] });
  for (const s of SIDES) {
    add(ball(0.24, 8), [s * 0.42, 2.85, 0.72], 0xffffff); add(ball(0.12, 6), [s * 0.45, 2.88, 0.92], BLACK);
    add(ball(1, 12), [s * 0.78, 1.2, -0.15], 0x1c78d0, { scale: [0.28, 0.95, 0.6], rot: [-16, 0, s * 8] });
    add(new THREE.CylinderGeometry(0.1, 0.1, 0.5, 6), [s * 0.3, 0.15, 0.2], 0xffa01c);
  }
  add(new THREE.ConeGeometry(0.45, 2.0, 8), [0, 0.35, -1.05], 0xe0242e, { rot: [-140, 0, 0], scale: [1, 1, 0.4] });
}

/** Suck-O-Tron has a box for a head; `bare`: the siren and the handle come off for a hat. */
function boxSeat(t, r, bare = true) {
  const y = t.ray([3.2, 40, 0.8], [0, -1, 0], 'hard')?.p[1] ?? 25.2, b = new THREE.Vector3(0, y - 0.1, -0.7);
  if (bare) t.remove((v) => v.head > 0.5 && v.y > y + 0.12 && Math.abs(v.x) < r && Math.abs(v.z - b.z) < r);
  return { base: b, r, rise: bare ? 0.4 : 28.4 - b.y, skirt: 0, matrix: new THREE.Matrix4().makeTranslation(b.x, b.y, b.z) };
}

/** Tied under the chin: a roll from shoulder to shoulder and the triangle below it. */
function bandanaBox(t, color) {
  const f = t.front(0, 17.9, 'hardTorso'), z = Math.max(4.5, (f ? f.p[2] : 0) + 0.35), skin = t.skinOf('chest'), c = C(color), top = 18.1;
  t.with({ ink: [INK.bandana, 0.42] }, () => {
    t.addTube([[-3.1, top + 0.5, z - 1.6], [-2.6, top + 0.2, z - 0.35], [0, top - 0.1, z + 0.1], [2.6, top + 0.2, z - 0.35], [3.1, top + 0.5, z - 1.6]].map(V), { radius: (q) => 0.34 + 0.16 * Math.sin(q * PI), radial: 10, segments: 26, color, surf: CLOTH, skin: () => 'chest' });
    const at = (off) => (u, v, o) => o.set((u - 0.5) * 5.4 * (1 - v * 0.98), top - v * 3.3, z - 0.1 + off + 0.3 * (1 - (u * 2 - 1) ** 2));
    t.with({ flap: 0.08 }, () => t.addSheet({ cols: 12, rows: 8, front: at(0.1), back: at(-0.06), surf: CLOTH, colorFront: (u, v, col) => col.copy(c), skin: () => skin }));
  });
}

function moustache(t) {
  // on the front of the head, between the eyes and the brush
  const f = t.front(0, 21.7, 'hard'), z = (f ? f.p[2] : 3.4) + 0.2;
  for (const s of SIDES) t.addTube([[0, 21.75, z], [s * 1.1, 21.5, z + 0.2], [s * 2.2, 21.4, z], [s * 3.0, 21.9, z - 0.1], [s * 3.25, 22.6, z - 0.1]].map(V), { radius: (q) => 0.08 + 0.42 * Math.sin(PI * clamp(q * 0.8 + 0.2)) ** 1.2, radial: 10, segments: 20, color: 0x3a2214, surf: [0.7, 0, 0], skin: () => 'head' });
}

// ------------------------------------------------------------------ cache

const made = new Map();
const RISE = { danzig: 0.9, kitty: 0.9, pumpkin: 2.2, atreyu: 2.2, kyla: 2.2, shiloh: 2.6, yeti: 2.4 };

/** The finished pieces of a costume for one body: { mesh, body, fur, triangles, saved, lift }. Kept, and shared. */
export function outfitFor(species, geo, id, quality) {
  const make = OUTFITS[species.id]?.[id];
  if (!make) return null;
  const key = `${species.id}:${quality}:${id}`;
  let o = made.get(key);
  if (!o) {
    const t = new Tailor(species, geo);
    t.rise = RISE[species.id] || 0;
    make(t);
    o = t.finish(geo);
    o.key = key;
    o.users = 0;
    o.base = geo;
    made.set(key, o);
  }
  return o;
}

/** Let go of a costume. When nobody wears it any more its buffers leave the graphics card; the shapes stay cached. */
export function releaseOutfit(o) {
  if (--o.users > 0) return;
  o.users = 0;
  o.mesh.dispose();
  for (const g of [o.body, o.fur]) {
    if (!g) continue;
    // buffers shared with the undressed body must survive
    const shared = {};
    for (const name in g.attributes) if (name !== 'aFur' && !o.own.includes(name)) { shared[name] = g.attributes[name]; g.deleteAttribute(name); }
    g.dispose();
    for (const name in shared) g.setAttribute(name, shared[name]);
  }
}
