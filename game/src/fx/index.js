// Effects: createFX(scene, camera). Everything is pooled and built up-front; spawning never creates GPU objects.
import * as THREE from 'three';
import { createTextures } from './textures.js';
import { createParticles } from './particles.js';
import { createChunks } from './chunks.js';
import { createRings, DECAL } from './rings.js';
import { createBeams } from './beams.js';
import { createAuras } from './auras.js';
import { createLights } from './lights.js';
import { createProjectiles } from './projectiles.js';
import { createText } from './text.js';
import { createShake } from './shake.js';
import { flashLimiter } from '../core/flash.js';

const QUALITY = { high: 1, medium: 0.7, low: 0.45 };
const TAU = Math.PI * 2;
const rnd = Math.random;

export function createFX(scene, camera, { quality = 'high', lights: lightCount } = {}) {
  const Q = QUALITY[quality] ?? 1;
  const group = new THREE.Group();
  group.name = 'fx';

  const shared = {
    time: { value: 0 },
    sunDir: { value: new THREE.Vector3(0.3, 0.8, 0.5).normalize() },
    sunColor: { value: new THREE.Color(0.8, 0.75, 0.68) },
    ambient: { value: new THREE.Color(0.45, 0.45, 0.52) },
    scorch: new THREE.Color(0.012, 0.009, 0.008),
    lampPos: { value: [new THREE.Vector4(0, -1e4, 0, 1), new THREE.Vector4(0, -1e4, 0, 1)] },
    lampCol: { value: [new THREE.Color(0, 0, 0), new THREE.Color(0, 0, 0)] },
  };

  let groundFn = null;
  const groundAt = (x, z) => (groundFn ? groundFn(x, z) || 0 : 0);

  const textures = createTextures();
  const particles = createParticles(shared, textures, Q, quality === 'low' ? 0 : 2);
  const rings = createRings(shared, textures, Math.max(Q, 0.7));
  const lights = createLights(group, lightCount ?? (quality === 'low' ? 0 : quality === 'medium' ? 2 : 4), shared);
  let landBudget = 0;
  const chunks = createChunks(group, Q, (x, floor, z, size) => {
    if (landBudget <= 0 || size < 0.9) return;
    landBudget--;
    dustPuff(x, floor + size * 0.5, z, (rnd() - 0.5) * 5, 2, (rnd() - 0.5) * 5, size * 1.2, size * 4, 0.8, 0.5, floor);
  });
  const beams = createBeams(group, shared, textures, particles, rings, lights, groundAt, quality === 'low' ? 5 : 7, quality);
  const auras = createAuras(group, shared, textures, particles, groundAt);
  const projectiles = createProjectiles(shared, textures, particles, Q);
  const text = createText(shared, textures, Q);
  const shaker = createShake(camera);

  const pools = [...particles.pools, ...rings.pools, ...text.pools];
  for (const p of pools) group.add(p.mesh);

  const emitters = Array.from({ length: 40 }, () => ({
    active: false, fire: true, x: 0, y: 0, z: 0, size: 1, t: 0, duration: 1, a: 0, b: 0, c: 0, d: 0, g: 0, pale: false,
  }));

  // rings that bend the picture (read by the post pass): fixed objects, strength 0 = off
  const shocks = Array.from({ length: 4 }, () => ({ position: new THREE.Vector3(), radius: 0, width: 1, strength: 0 }));
  const shockRuns = shocks.map(() => ({ t: 1, duration: 1, r1: 1, peak: 0 }));
  scene.userData.shocks = shocks;
  function shock(x, y, z, radius, duration, strength) {
    let best = 0;
    for (let i = 1; i < 4; i++) if (shocks[i].strength < shocks[best].strength) best = i;
    if (shocks[best].strength > strength) return;
    const s = shocks[best], r = shockRuns[best];
    s.position.set(x, y, z); s.radius = radius * 0.1; s.width = 1; s.strength = strength;
    r.t = 0; r.duration = duration; r.r1 = radius; r.peak = strength;
  }
  function runShocks(dt) {
    for (let i = 0; i < 4; i++) {
      const s = shocks[i], r = shockRuns[i];
      if (s.strength <= 0) continue;
      r.t += dt;
      const k = r.t / r.duration;
      if (k >= 1) { s.strength = 0; continue; }
      const e = 1 - (1 - k) ** 3;
      s.radius = r.r1 * (0.1 + 0.9 * e);
      s.width = 1.5 + r.r1 * 0.14 * (0.4 + e);
      s.strength = r.peak * (1 - k) ** 1.5;
    }
  }

  // last few paw prints, so the next one can point the way the pet is walking
  const steps = Array.from({ length: 6 }, () => ({ x: 0, z: 0, at: -9, yaw: 0 }));
  let stepAt = 0;
  function pawPrint(x, z, floor, size) {
    const now = shared.time.value;
    let best = null, bd = 18 * 18, yaw = 0;
    for (const s of steps) {
      const d = (s.x - x) ** 2 + (s.z - z) ** 2;
      if (now - s.at < 1.2 && now >= s.at && d < bd && d > 1) { bd = d; best = s; }
    }
    if (best) yaw = Math.atan2(x - best.x, z - best.z);
    const s = steps[stepAt = (stepAt + 1) % steps.length];
    s.x = x; s.z = z; s.at = now; s.yaw = yaw;
    rings.decal(DECAL.paw, x, floor + 0.14, z, 2.7 * size, 2.7 * size, 5, shared.scorch, 1.5, 0.6, 0, 0, 0.03, yaw + Math.PI);
  }

  // scratch objects, reused by every recipe
  const cA = new THREE.Color(), cB = new THREE.Color(), cC = new THREE.Color();
  const dustTone = new THREE.Color(0.34, 0.27, 0.21);
  const white = new THREE.Color(1, 0.97, 0.9);
  const v = new THREE.Vector3(), toCam = new THREE.Vector3(), camPos = new THREE.Vector3(), dirV = new THREE.Vector3();
  const atPoint = new THREE.Vector3();

  const ok = (pos) => pos && Number.isFinite(pos.x + pos.y + pos.z);
  const many = (base, size = 1) => Math.max(1, Math.round(base * Q * Math.min(Math.max(Math.pow(size, 0.6), 0.4), 2.6)));
  /** Resolve a colour argument and scale it so its brightest channel is `peak`. */
  const tone = (out, value, fallback, peak) => {
    out.set(value ?? fallback);
    if (peak) out.multiplyScalar(peak / Math.max(out.r, out.g, out.b, 1e-3));
    return out;
  };
  /** Move a point toward the camera so a flash is not swallowed by the body it happened on. */
  function pulled(pos, metres) {
    camera.getWorldPosition(camPos);
    toCam.set(camPos.x - pos.x, camPos.y - pos.y, camPos.z - pos.z);
    const l = toCam.length();
    if (l > 1e-3) toCam.multiplyScalar(Math.min(metres, l * 0.4) / l);
    return atPoint.set(pos.x + toCam.x, pos.y + toCam.y, pos.z + toCam.z);
  }

  // ---- basic building blocks -----------------------------------------------------------------------------
  function dustPuff(x, y, z, vx, vy, vz, s0, s1, life, alpha, floor, delay = 0, color = dustTone, under = 0) {
    const p = particles.sprite();
    p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz;
    p.drag = 2.3; p.grav = -0.8; p.s0 = s0; p.s1 = s1; p.life = life; p.delay = delay;
    p.cell = (rnd() * 4) | 0;
    const k = 0.82 + rnd() * 0.36;
    p.color(color.r * k, color.g * k, color.b * k);
    p.alpha = Math.min(1, alpha * 1.25); p.fadeIn = 0.05; p.fadeOut = 0.28; p.erode = 0.5; p.under = under;
    p.floor = floor; p.soft = Math.max(0.4, s0 * 0.75);
    particles.puff();
  }

  /** One light sprite. cell: 0 glow, 1 star, 2 ring, 3 burst. */
  function flash(x, y, z, cell, s0, s1, life, color, mult, alpha, additive, delay = 0, spin = 0, rot) {
    const p = particles.sprite();
    p.x = x; p.y = y; p.z = z; p.cell = cell; p.s0 = s0; p.s1 = s1; p.life = life; p.delay = delay;
    p.color(color.r * mult, color.g * mult, color.b * mult);
    p.alpha = alpha; p.add0 = p.add1 = additive; p.fadeOut = 0.25; p.spin = spin;
    if (cell === 0) p.rot = 0;
    else if (rot !== undefined) p.rot = rot;
    particles.glow();
  }

  function smokePuff(x, y, z, vx, vy, vz, s0, s1, life, alpha, shade, floor, delay = 0, lift = 2.6, under = 0) {
    const p = particles.sprite();
    p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz;
    p.drag = 1.1; p.grav = -lift; p.s0 = s0; p.s1 = s1; p.life = life; p.delay = delay;
    p.cell = (rnd() * 4) | 0;
    const k = shade * (0.8 + rnd() * 0.45);
    p.color(k, k * 0.93, k * 0.98);
    p.alpha = alpha; p.fadeIn = 0.12; p.fadeOut = 0.3; p.erode = 0.6; p.under = under; p.floor = floor; p.soft = s0 * 0.5;
    particles.puff();
  }

  // ---- public effects ------------------------------------------------------------------------------------
  let dustLoad = 0; // a pet tearing up and down the street should not bury itself
  function dust(pos, size = 1) {
    if (!ok(pos)) return;
    const thin = 1 / (1 + dustLoad * 0.2);
    dustLoad += size;
    const n = many((size > 1.3 ? (Q > 0.5 ? 13 : 10) : 8) * thin, size), sp = Math.pow(size, 0.7);
    const floor = groundAt(pos.x, pos.z), y = Math.max(pos.y, floor);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rnd() * 0.9, v0 = (4 + rnd() * 13) * sp;
      dustPuff(
        pos.x + Math.cos(a) * rnd() * 2 * size, y + (0.6 + rnd() * 1.8) * size, pos.z + Math.sin(a) * rnd() * 2 * size,
        Math.cos(a) * v0, (1 + rnd() * 6) * sp, Math.sin(a) * v0,
        2.2 * size, (4.5 + rnd() * 5.5) * size, (1.2 + rnd() * 1.5) * (0.5 + 0.5 * thin), 0.75 * (0.45 + 0.55 * thin), floor,
      );
    }
    if (size < 0.9 && y - floor < 1 && Q > 0.5) pawPrint(pos.x, pos.z, floor, size < 0.6 ? 1 : 1.15);
    // big falls throw a low skirt along the street and a column that hangs in the light
    if (size >= 1.9 && thin > 0.6 && Q > 0.5) {
      const m = many(6 * thin, size);
      for (let i = 0; i < m; i++) {
        const a = (i / m) * TAU + rnd(), v0 = (16 + rnd() * 12) * sp;
        dustPuff(pos.x, floor + 0.8 * size, pos.z, Math.cos(a) * v0, 1 + rnd() * 2, Math.sin(a) * v0,
          1.8 * size, (4 + rnd() * 3) * size, 1.6 + rnd() * 1.2, 0.6, floor);
        dustPuff(pos.x + (rnd() - 0.5) * 5 * size, y + rnd() * 4 * size, pos.z + (rnd() - 0.5) * 5 * size, (rnd() - 0.5) * 5, (3 + rnd() * 6) * sp, (rnd() - 0.5) * 5,
          2.5 * size, (6 + rnd() * 5) * size, 2.2 + rnd() * 1.6, 0.5, floor, 0.1 + rnd() * 0.25);
      }
    }
  }

  function debris(pos, { count = 12, color, size = 1, speed = 1 } = {}) {
    if (!ok(pos)) return;
    const n = Math.max(1, Math.round(count * Math.max(Q, 0.5)));
    const floor = groundAt(pos.x, pos.z), y = Math.max(pos.y, floor + 0.5);
    cA.set(color ?? 0x8d857c);
    for (let i = 0; i < n; i++) {
      const r = rnd();
      const kind = r < 0.55 ? 0 : r < 0.85 ? 1 : 2;
      const s = (0.85 + rnd() * rnd() * 2.2) * size;
      const a = rnd() * TAU, h = (5 + rnd() * 21) * speed;
      cB.copy(cA).multiplyScalar(0.65 + rnd() * 0.65);
      chunks.spawn(
        kind, pos.x + (rnd() - 0.5) * 3 * size, y + (rnd() - 0.5) * 2 * size, pos.z + (rnd() - 0.5) * 3 * size,
        Math.cos(a) * h, (8 + rnd() * 30) * speed, Math.sin(a) * h,
        s, 2.6 + rnd() * 2.2, floor, cB,
      );
    }
    const puffs = Math.min(5, Math.ceil(n / 5));
    for (let i = 0; i < puffs; i++) {
      dustPuff(pos.x, y, pos.z, (rnd() - 0.5) * 14, rnd() * 7, (rnd() - 0.5) * 14, 2 * size, 7 * size, 0.9 + rnd() * 0.7, 0.55, floor);
    }
  }

  /** One billow: burns, cools into soot and drifts on as smoke, all in one puff. */
  function firePuff(x, y, z, vx, vy, vz, s0, s1, life, heat, cool, floor, delay = 0, lift = 7, shade = 0.08, drag = 3.2) {
    const p = particles.sprite();
    p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz;
    p.drag = drag; p.grav = -lift; p.s0 = s0; p.s1 = s1; p.life = life; p.delay = delay; p.cell = (rnd() * 4) | 0;
    const k = shade * (0.75 + rnd() * 0.5);
    p.color(k, k * 0.9, k * 0.88);
    p.heat = heat; p.cool = cool; p.erode = 0.62; p.alpha = 0.97; p.fadeIn = 0.02; p.fadeOut = 0.5; p.under = 0.5;
    p.floor = floor; p.soft = Math.max(0.6, s0 * 0.7);
    particles.puff();
  }

  let boomHeat = 0; // several blasts at once share one light budget, so shapes survive
  function explosion(pos, size = 1) {
    if (!ok(pos)) return;
    const sp = Math.pow(size, 0.7), root = Math.sqrt(size);
    const floor = groundAt(pos.x, pos.z), y = Math.max(pos.y, floor + 1);
    const { x, z } = pos;
    const crowd = 1 / (1 + boomHeat * 0.6);
    boomHeat += Math.min(1.5, size * 0.5);
    const near = pulled(pos, 5 * size);
    const fy = Math.max(near.y, floor + 2);

    // 1: a two-frame flash, then a hair-thin pressure ring
    cA.setRGB(1, 0.42, 0.1);
    flash(near.x, fy, near.z, 0, 9 * size, 13 * size, 0.09, white, 1.5, 0.9 * crowd, 0.9);
    flash(near.x, fy, near.z, 1, 15 * size, 22 * size, 0.11, white, 1.4, 0.8 * crowd, 1);
    flash(near.x, fy, near.z, 7, 20 * size, 38 * size, 0.16, cA, 1.6, 0.6 * crowd, 1, 0.02, 0, 0);
    flash(x, y, z, 0, 14 * size, 20 * size, 0.4, cA, 0.5, 0.35 * crowd, 1);
    flash(x, y, z, 2, 6 * size, 34 * size, 0.36, white, 0.9, 0.55, 0.6, 0.02);

    // 2: the fireball. Laid down back to front along the view, so cooler soot folds over the hot heart.
    camera.getWorldPosition(camPos);
    toCam.set(camPos.x - x, camPos.y - y, camPos.z - z).normalize();
    dirV.set(toCam.z, 0, -toCam.x);
    if (dirV.lengthSq() < 1e-4) dirV.set(1, 0, 0);
    dirV.normalize();
    v.copy(toCam).cross(dirV);
    const fireN = many(20, size), bx = x - toCam.x * 2 * size, bz = z - toCam.z * 2 * size; // sits a little behind, so a fighter in the blast stands out against it
    for (let i = 0; i < fireN; i++) {
      const u = ((i + rnd()) / fireN) * 1.45 - 1, h = Math.sqrt(Math.max(0, 1 - u * u)), a = i * 2.39996 + rnd() * 0.5;
      const ca = Math.cos(a) * h, sa = Math.sin(a) * h, v0 = (13 + rnd() * 17) * sp;
      const dx = dirV.x * ca + v.x * sa + toCam.x * u, dy = v.y * sa + toCam.y * u, dz = dirV.z * ca + v.z * sa + toCam.z * u;
      const up = dy < 0 ? dy * 0.45 : dy;
      firePuff(
        bx + dx * 1.5 * size, y + (up + 0.3) * 1.5 * size, bz + dz * 1.5 * size,
        dx * v0, up * v0 + 5 * sp, dz * v0,
        (2.4 + rnd()) * size, (5 + rnd() * 4.5) * size, 1.1 + rnd() * 1.2,
        1.08 - rnd() * 0.4, 0.42 + rnd() * 0.33, floor, rnd() * 0.03, 9 * root,
      );
    }
    // 3: a rolling cap climbs out of it on a stem of smoke
    if (size >= 0.9) {
      const cap = many(Q > 0.5 ? 9 : 6, size);
      for (let i = 0; i < cap; i++) {
        const a = (i / cap) * TAU + rnd() * 0.4, c = Math.cos(a), s2 = Math.sin(a), v0 = (5 + rnd() * 4) * sp;
        firePuff(bx + c * 1.6 * size, y + 2.5 * size, bz + s2 * 1.6 * size, c * v0, (17 + rnd() * 7) * sp, s2 * v0,
          2.4 * size, (6 + rnd() * 3.5) * size, 1.4 + rnd() * 0.9, 1 - rnd() * 0.3, 0.42, floor, 0.06 + rnd() * 0.1, 5 * root, 0.12, 1.5);
      }
      const stem = many(6, size);
      for (let i = 0; i < stem; i++) {
        smokePuff(bx + (rnd() - 0.5) * 2.5 * size, y + rnd() * 2 * size, bz + (rnd() - 0.5) * 2.5 * size,
          (rnd() - 0.5) * 4, (6 + rnd() * 12) * sp, (rnd() - 0.5) * 4,
          2.6 * size, (6 + rnd() * 4) * size, 1.5 + rnd(), 0.75, 0.1, floor, 0.1 + rnd() * 0.25, 4, 1.1);
      }
    }
    // 4: secondary pops
    if (size >= 1.4 && Q > 0.5) {
      for (let k = 0; k < 3; k++) {
        const a = rnd() * TAU, d = (4 + rnd() * 4) * size, delay = 0.13 + k * 0.11 + rnd() * 0.06;
        const px = x + Math.cos(a) * d, py = Math.max(floor + 2, y + (rnd() - 0.2) * 6 * size), pz = z + Math.sin(a) * d;
        flash(px, py, pz, 1, 6 * size, 9 * size, 0.1, white, 1.3, 0.8, 1, delay);
        for (let i = 0; i < 5; i++) {
          const b = rnd() * TAU, v0 = (6 + rnd() * 9) * sp;
          firePuff(px, py, pz, Math.cos(b) * v0, (rnd() - 0.2) * v0 + 3, Math.sin(b) * v0, 1.3 * size, (3 + rnd() * 2) * size,
            0.8 + rnd() * 0.7, 1.15, 0.4, floor, delay + rnd() * 0.03, 8);
        }
      }
    }
    // 5: burning brands that arc out trailing smoke. Every puff is placed on the flight path ahead of time.
    const brands = size >= 0.8 ? (Q > 0.5 ? Math.round((4 + Math.min(size, 3)) * Q) : 2) : 0, beads = Q > 0.5 ? 9 : 6;
    for (let b = 0; b < brands; b++) {
      const a = (b / brands) * TAU + rnd() * 0.8, out = (15 + rnd() * 17) * root, upV = (20 + rnd() * 20) * root, g = 46;
      const c = Math.cos(a) * out, s2 = Math.sin(a) * out;
      for (let i = 0; i < beads; i++) {
        const t = 0.05 + i * 0.075, py = y + upV * t - g * 0.5 * t * t;
        if (py < floor) break;
        firePuff(x + c * t, py, z + s2 * t, c * 0.12, 1.5, s2 * 0.12, (0.95 - i * 0.04) * root, (2.5 - i * 0.12) * root,
          0.75 + rnd() * 0.4, 1.12, 0.3, floor, t, 3, 0.07, 1.5);
      }
      const s = particles.spark();
      s.x = x; s.y = y; s.z = z; s.vx = c; s.vy = upV; s.vz = s2; s.drag = 0.05; s.grav = g; s.life = 1; s.stretch = 0.06;
      s.r = 3.2; s.g = 1.5; s.b = 0.35; s.width = 0.75 * root; s.floor = floor; s.add = 0.4;
      particles.emitSpark();
    }
    // shrapnel and embers: long curved streaks that die to red
    const sparkCount = many(20, size);
    for (let i = 0; i < sparkCount; i++) {
      const a = rnd() * TAU, u = rnd() * 1.3 - 0.3, h = Math.sqrt(Math.max(0, 1 - u * u));
      const v0 = (30 + rnd() * 55) * root;
      const s = particles.spark();
      s.x = x; s.y = y; s.z = z;
      s.vx = Math.cos(a) * h * v0; s.vy = u * v0 + 10; s.vz = Math.sin(a) * h * v0;
      s.r = 2.6; s.g = 0.75 + rnd() * 0.7; s.b = 0.1; s.add = 0.5;
      s.width = (0.16 + rnd() * 0.24) * root; s.life = 0.4 + rnd() * 0.8; s.stretch = 0.05 + rnd() * 0.03;
      s.drag = 1.6; s.grav = 62; s.floor = floor;
      particles.emitSpark();
    }
    const embers = many(16, size);
    for (let i = 0; i < embers; i++) {
      const s = particles.spark();
      s.x = x + (rnd() - 0.5) * 8 * size; s.y = y + rnd() * 5 * size; s.z = z + (rnd() - 0.5) * 8 * size;
      s.vx = (rnd() - 0.5) * 14; s.vy = 6 + rnd() * 18; s.vz = (rnd() - 0.5) * 14;
      s.r = 3; s.g = 0.9; s.b = 0.1; s.width = 0.18 + rnd() * 0.22; s.life = 1.2 + rnd() * 1.6;
      s.drag = 0.9; s.grav = 2; s.stretch = 0.05; s.delay = 0.08 + rnd() * 0.3; s.floor = floor;
      particles.emitSpark();
    }
    debris(pos, { count: Math.round(5 * Math.min(size, 3)), color: 0x3d342e, size: 0.75 * sp, speed: 0.9 * sp });

    cB.setRGB(1, 0.5, 0.17);
    if (y - floor < 9 * size) {
      rings.decal(DECAL.glow, x, floor + 0.3, z, 13 * size, 16 * size, 0.7, cB, 0.5, 0.45 * crowd, 1);
      rings.decal(DECAL.energy, x, floor + 0.45, z, 2 * size, 24 * size, 0.45, cB, 1.5, 0.9, 0.6);
      rings.decal(DECAL.dust, x, floor + 0.4, z, 4 * size, 20 * size, 1.5, dustTone, 1, 0.7, 0);
      rings.decal(DECAL.scorch, x, floor + 0.15, z, 6.5 * size, 7.5 * size, 8, shared.scorch, 1, 0.9, 0, 0.05, rnd(), 1.1);
      if (size >= 1.3) rings.decal(DECAL.crack, x, floor + 0.2, z, 8 * size, 8.3 * size, 7, shared.scorch, 1, 0.9, 0, 0.04, rnd(), 1);
      // dust skirt that hugs the street
      const skirt = many(12, size);
      for (let i = 0; i < skirt; i++) {
        const a = (i / skirt) * TAU + rnd() * 0.3, c = Math.cos(a), s2 = Math.sin(a), v0 = (26 + rnd() * 10) * sp;
        dustPuff(x + c * 3 * size, floor + 0.7 * size, z + s2 * 3 * size, c * v0, 0.5 + rnd() * 2, s2 * v0,
          1.5 * size, (3.6 + rnd() * 2.4) * size, 1.1 + rnd() * 0.9, 0.62, floor, 0.02, dustTone, 0.3);
      }
    }
    atPoint.set(x + toCam.x * 5 * size, Math.max(y, floor + 5 * size), z + toCam.z * 5 * size);
    lights.flash(atPoint, cB, 70 * Math.min(size, 2.4) * crowd, 0.55 + 0.1 * Math.min(size, 3));
    shock(x, y, z, 24 * size, 0.42 + 0.06 * size, Math.min(1, 0.35 + size * 0.22));
  }

  function sparks(pos, dir, color, count = 16) {
    if (!ok(pos)) return;
    const n = Math.max(1, Math.round(count * Q));
    const floor = groundAt(pos.x, pos.z);
    tone(cA, color, 0xffc050, 1);
    let dx = 0, dy = 0, dz = 0, spread = 1;
    if (dir && (dir.x || dir.y || dir.z)) {
      dirV.set(dir.x, dir.y, dir.z).normalize();
      dx = dirV.x; dy = dirV.y; dz = dirV.z;
      spread = 0.65;
    }
    const o = pulled(pos, 2.5);
    for (let i = 0; i < n; i++) {
      const a = rnd() * TAU, u = rnd() * 2 - 1, h = Math.sqrt(1 - u * u);
      v.set(dx + Math.cos(a) * h * spread, dy + u * spread + (spread === 1 ? 0.3 : 0.1), dz + Math.sin(a) * h * spread).normalize();
      const v0 = 26 + rnd() * 52;
      const s = particles.spark();
      s.x = o.x; s.y = o.y; s.z = o.z;
      s.vx = v.x * v0; s.vy = v.y * v0; s.vz = v.z * v0;
      s.r = cA.r * 2.4 + 0.1; s.g = cA.g * 2.4 + 0.1; s.b = cA.b * 2.4 + 0.1;
      s.width = 0.22 + rnd() * 0.3; s.life = 0.25 + rnd() * 0.6; s.drag = 2.1; s.grav = 75; s.floor = floor; s.stretch = 0.05;
      particles.emitSpark();
    }
    flash(o.x, o.y, o.z, 0, 2, 6, 0.12, cA, 1.1, 0.6, 1);
    flash(o.x, o.y, o.z, 1, 5, 8, 0.1, cA, 1.4, 0.8, 1);
  }

  // Every blow gets a star and sparks; the bright part (white heart, glow, ring, light on the street) is rationed, so
  // that a flurry of jabs does not strobe.
  const glares = flashLimiter();
  function impact(pos, { heavy = false, color } = {}) {
    if (!ok(pos)) return;
    const glare = glares.allow(shared.time.value, heavy);
    const k = heavy ? 1 : 0.52;
    tone(cA, color, heavy ? 0xff9a1f : 0xffc233, 1);
    cA.multiplyScalar(1 - 0.4 * Math.min(cA.r, cA.g, cA.b)); // pale hits would bloom into a white disc
    const o = pulled(pos, heavy ? 8 : 6);
    const x = o.x, y = o.y, z = o.z;
    const floor = groundAt(x, z);

    // comic burst in solid colour (reads on bright skies), then white-hot light on top
    // comic-book star: dark ink behind, solid colour, small white-hot heart. Reads on night and sunset alike.
    const turn = rnd() * TAU, hold = heavy ? 0.17 : 0.13;
    cC.copy(cA).multiplyScalar(0.07);
    if (glare) {
      flash(x, y, z, 0, 8 * k, 16 * k, 0.16, cA, 0.55, 0.4, 1);
      flash(x, y, z, 3, 13 * k, 19 * k, hold, cC, 1, 0.75, 0, 0, 0, turn);
      flash(x, y, z, 3, 10 * k, 15 * k, hold, cA, 1.0, 1, 0.04, 0, 0, turn);
      flash(x, y, z, 3, 3.5 * k, 6 * k, hold * 0.7, white, 1.05, 1, 0.2, 0, 0, turn + 0.25);
      flash(x, y, z, 1, 14 * k, 22 * k, hold * 0.7, white, 0.85, 0.65, 1, 0, 0.8, 0);
      flash(x, y, z, 7, 20 * k, 40 * k, hold, cA, 1.5, 0.75, 1, 0, 0, (rnd() - 0.5) * 0.7);
      cB.copy(cA).lerp(white, 0.2);
      flash(x, y, z, 2, 6 * k, (heavy ? 32 : 17), heavy ? 0.32 : 0.24, cB, 1.4, 0.95, 0.35);
    } else flash(x, y, z, 3, 6 * k, 10 * k, hold, cA, 0.6, 0.7, 0.04, 0, 0, turn);
    if (heavy) flash(x, y, z, 2, 4, 21, 0.3, cA, 1.1, 0.6, 0.4, 0.07);

    const m = camera.matrixWorld.elements;
    const n = many(heavy ? 24 : 12);
    for (let i = 0; i < n; i++) {
      const a = rnd() * TAU, c = Math.cos(a), s2 = Math.sin(a), depth = (rnd() - 0.4) * 0.8;
      const v0 = heavy ? 36 + rnd() * 50 : 22 + rnd() * 34;
      const s = particles.spark();
      s.x = x; s.y = y; s.z = z;
      s.vx = (m[0] * c + m[4] * s2 + m[8] * depth) * v0;
      s.vy = (m[1] * c + m[5] * s2 + m[9] * depth) * v0 + 6;
      s.vz = (m[2] * c + m[6] * s2 + m[10] * depth) * v0;
      s.r = cA.r * 2.6 + 0.2; s.g = cA.g * 2.6 + 0.2; s.b = cA.b * 2.6 + 0.2;
      s.width = 0.2 + rnd() * 0.3; s.life = 0.2 + rnd() * 0.4; s.stretch = 0.045; s.drag = 2.6; s.grav = 55; s.floor = floor;
      particles.emitSpark();
    }
    if (heavy) {
      // speed lines punching outward
      const lines = many(11);
      for (let i = 0; i < lines; i++) {
        const a = (i / lines) * TAU + rnd() * 0.4, c = Math.cos(a), s2 = Math.sin(a);
        const s = particles.spark();
        s.x = x + (m[0] * c + m[4] * s2) * 4; s.y = y + (m[1] * c + m[5] * s2) * 4; s.z = z + (m[2] * c + m[6] * s2) * 4;
        const v0 = 110 + rnd() * 60;
        s.vx = (m[0] * c + m[4] * s2) * v0; s.vy = (m[1] * c + m[5] * s2) * v0; s.vz = (m[2] * c + m[6] * s2) * v0;
        s.r = 1.5; s.g = 1.4; s.b = 1.15; s.width = 0.3; s.life = 0.15; s.stretch = 0.07; s.drag = 7; s.grav = 0;
        particles.emitSpark();
      }
      const puffs = many(5);
      for (let i = 0; i < puffs; i++) {
        const a = rnd() * TAU;
        dustPuff(pos.x, pos.y, pos.z, Math.cos(a) * (8 + rnd() * 12), (rnd() - 0.2) * 10, Math.sin(a) * (8 + rnd() * 12),
          2.5, 8 + rnd() * 3, 0.55 + rnd() * 0.4, 0.5, floor);
      }
    }
    if (glare) lights.flash(o, cA, heavy ? 75 : 35, heavy ? 0.32 : 0.18);
    if (heavy) shock(x, y, z, 20, 0.28, 0.35);
  }

  function shockwave(pos, { radius = 30, color, duration = 0.5 } = {}) {
    if (!ok(pos)) return;
    const floor = groundAt(pos.x, pos.z);
    const onGround = pos.y - floor < 6;
    const y = onGround ? floor : pos.y;
    const { x, z } = pos;
    tone(cC, color, 0xffe2a8, 1);
    rings.decal(DECAL.energy, x, y + 0.6, z, radius * 0.1, radius * 1.06, duration * 1.1, cC, 1.7, 1, 0.45);
    rings.decal(DECAL.energy, x, y + 0.75, z, radius * 0.05, radius * 0.72, duration * 0.95, white, 1.1, 0.6, 0.7, 0.07);
    rings.decal(DECAL.glow, x, y + 0.35, z, radius * 0.6, radius * 0.8, duration * 0.85, cC, 0.5, 0.35, 1);
    rings.wall(x, y, z, radius * 0.1, radius * 0.94, duration * 1.1, Math.max(3, radius * 0.2), cC, 1.3, 0.8);
    if (onGround) {
      rings.decal(DECAL.dust, x, y + 0.45, z, radius * 0.2, radius * 1.05, duration * 2.4, dustTone, 1, 0.7, 0);
      if (radius >= 22) rings.decal(DECAL.crack, x, y + 0.2, z, radius * 0.5, radius * 0.52, 6, shared.scorch, 1, 0.9, 0, 0.04, rnd(), 0.95);
    }
    if (radius >= 20) shock(x, onGround ? y + 2 : y, z, radius * 1.05, duration * 1.1, Math.min(0.75, radius / 70));
    if (radius >= 22) { atPoint.set(x, y + 6, z); lights.flash(atPoint, cC, Math.min(80, radius * 1.3), duration * 1.1); }
    const n = many(20, radius / 30);
    const v0 = (radius / Math.max(duration, 0.15)) * 0.9;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rnd() * 0.25, c = Math.cos(a), s = Math.sin(a);
      dustPuff(
        x + c * radius * 0.25, y + 1 + rnd() * 1.5, z + s * radius * 0.25,
        c * v0 * (0.8 + rnd() * 0.4), 2 + rnd() * 7, s * v0 * (0.8 + rnd() * 0.4),
        1.8, 4.5 + rnd() * 4, 0.8 + rnd() * 0.9, onGround ? 0.55 : 0.22, onGround ? y : y - 8, 0.02,
      );
    }
  }

  function sonicCone(pos, dir, { length = 60, color } = {}) {
    if (!ok(pos) || !dir) return;
    dirV.set(dir.x, dir.y, dir.z).normalize();
    const { x: dx, y: dy, z: dz } = dirV;
    const { x, y, z } = pos;
    tone(cA, color, 0xffc44a, 1);
    cB.copy(cA).lerp(white, 0.7);
    for (let i = 0; i < 5; i++) {
      rings.sonic(x, y, z, dx, dy, dz, length, 2.5, length * (0.22 + rnd() * 0.05), 0.62, i * 1.3 + rnd(), cA, 1.3, 1, i * 0.085);
      if (i % 2 === 0) rings.sonic(x, y, z, dx, dy, dz, length * 0.9, 1.4, length * 0.15, 0.48, i * 2.1 + 1.6, cB, 1.1, 0.7, i * 0.062 + 0.03);
    }
    // the same waves swept across the ground: from a high camera this is what reads as a bark
    const gy = groundAt(x, z), heading = Math.atan2(dz, dx);
    for (let i = 0; i < 4; i++) {
      rings.decal(DECAL.sector, x, gy + 0.5 + i * 0.02, z, 6, length * (1.12 - i * 0.06), 0.62, cA, 1.25, 0.85 - i * 0.12, 0.35, i * 0.085, 0, heading);
    }
    flash(x, y, z, 0, 6, 14, 0.22, cA, 1.0, 0.6, 1);
    flash(x, y, z, 2, 3, 15, 0.3, cA, 1.15, 0.85, 0.3);
    flash(x, y, z, 1, 9, 13, 0.14, white, 1.1, 0.8, 1);

    const n = many(14);
    for (let i = 0; i < n; i++) {
      const v0 = length * (1.5 + rnd() * 0.9);
      const s = particles.spark();
      s.x = x; s.y = y; s.z = z;
      s.vx = (dx + (rnd() - 0.5) * 0.55) * v0; s.vy = (dy + (rnd() - 0.5) * 0.45) * v0; s.vz = (dz + (rnd() - 0.5) * 0.55) * v0;
      s.r = cA.r * 2.0 + 0.3; s.g = cA.g * 2.0 + 0.3; s.b = cA.b * 2.0 + 0.3; s.alpha = 0.7;
      s.width = 0.3 + rnd() * 0.3; s.life = 0.22 + rnd() * 0.16; s.stretch = 0.035; s.drag = 2; s.grav = 0;
      s.delay = rnd() * 0.3;
      particles.emitSpark();
    }
    const steps = many(9);
    for (let i = 0; i < steps; i++) {
      const d = ((i + 0.7) / steps) * length;
      const px = x + dx * d + (rnd() - 0.5) * d * 0.25, pz = z + dz * d + (rnd() - 0.5) * d * 0.25;
      const floor = groundAt(px, pz);
      dustPuff(px, floor + 1.5, pz, dx * 16 + (rnd() - 0.5) * 9, 3 + rnd() * 5, dz * 16 + (rnd() - 0.5) * 9,
        2.5, 6 + rnd() * 5, 0.8 + rnd() * 0.6, 0.55, floor, (d / length) * 0.34);
    }
    lights.flash(pos, cA, 60, 0.45);
    shock(x + dx * length * 0.35, y + dy * length * 0.35, z + dz * length * 0.35, length * 0.6, 0.45, 0.45);
  }

  function emitter(isFire, pos, size, duration) {
    if (!ok(pos)) return;
    let e = emitters.find((s) => !s.active);
    if (!e) e = emitters.reduce((a, s) => (s.duration - s.t < a.duration - a.t ? s : a));
    e.active = true;
    e.fire = isFire;
    e.x = pos.x; e.y = pos.y; e.z = pos.z;
    e.size = size;
    e.t = 0;
    e.duration = duration;
    e.pale = !isFire && size > 2 && duration < 1.5; // a big short burst is powder snow or drop dust, not soot
    e.a = isFire ? 6 : 2;
    e.b = e.c = e.g = 0;
    e.d = 1;
  }
  const fire = (pos, size = 1, duration = 3) => emitter(true, pos, size, duration);
  const smoke = (pos, size = 1, duration = 3) => emitter(false, pos, size, duration);

  function runEmitter(e, dt) {
    e.t += dt;
    if (e.t >= e.duration) { e.active = false; return; }
    const k = Math.min(1, 0.4 + e.t * 3) * Math.min(1, (e.duration - e.t) / 0.7);
    const size = e.size, floor = groundAt(e.x, e.z), rise = Math.sqrt(size);
    const wind = Math.sin(shared.time.value * 0.7 + e.x) * 1.6 + 2.2;
    if (!e.fire) {
      e.a += dt * 8 * Q * k;
      while (e.a >= 1) {
        e.a -= 1;
        smokePuff(
          e.x + (rnd() - 0.5) * 3 * size, e.y + rnd() * 1.5 * size, e.z + (rnd() - 0.5) * 3 * size,
          wind + (rnd() - 0.5) * 3, (11 + rnd() * 9) * rise, (rnd() - 0.5) * 3,
          2 * size, (8 + rnd() * 6) * size, (3 + rnd() * 1.6) * (e.pale ? 0.5 : 1), e.pale ? 0.55 : 0.78, e.pale ? 0.5 : 0.12, floor, 0, e.pale ? 1 : 8, e.pale ? 0 : 0.12,
        );
      }
      return;
    }
    // body of the fire: billows that shrink as they climb
    e.a += dt * 26 * Q * k;
    while (e.a >= 1) {
      e.a -= 1;
      const a = rnd() * TAU, rr = Math.sqrt(rnd()) * 3 * size;
      const hot = 1.1 - rr / (9 * size);
      firePuff(e.x + Math.cos(a) * rr, e.y + rnd() * size + 0.4, e.z + Math.sin(a) * rr,
        -Math.cos(a) * rr * 0.6 + wind * 0.5, (6 + rnd() * 9) * size, -Math.sin(a) * rr * 0.6 + (rnd() - 0.5) * 2,
        (2.4 + rnd() * 1.6) * size, (2 + rnd() * 2) * size, 0.7 + rnd() * 0.6, hot, 0.85, floor - 0.5 * size, 0, 9 * size, 0.05, 0.8);
    }
    // licking tongues: fat short streaks running upward
    e.b += dt * 12 * Q * k;
    while (e.b >= 1) {
      e.b -= 1;
      const a = rnd() * TAU, rr = Math.sqrt(rnd()) * 2.6 * size;
      const s = particles.spark();
      s.x = e.x + Math.cos(a) * rr; s.y = e.y + (0.5 + rnd() * 2.5) * size; s.z = e.z + Math.sin(a) * rr;
      s.vx = -Math.cos(a) * rr + wind * 0.5; s.vy = (14 + rnd() * 15) * rise; s.vz = -Math.sin(a) * rr;
      s.r = 1.5; s.g = 0.38 + rnd() * 0.3; s.b = 0.01; s.add = 0.3; s.alpha = 0.85;
      s.width = (0.7 + rnd() * 0.9) * size; s.stretch = 0.1 + rnd() * 0.06; s.life = 0.3 + rnd() * 0.35; s.taper = 1;
      s.drag = 0.9; s.grav = -18; s.floor = floor;
      particles.emitSpark();
    }
    e.g += dt * 7 * Q * k;
    while (e.g >= 1) {
      e.g -= 1;
      smokePuff(
        e.x + (rnd() - 0.5) * 2 * size, e.y + (6 + rnd() * 4) * size, e.z + (rnd() - 0.5) * 2 * size,
        wind + (rnd() - 0.5) * 3, (8 + rnd() * 6) * rise, (rnd() - 0.5) * 3,
        2.4 * size, (7 + rnd() * 5) * size, 2.4 + rnd() * 1.5, 0.72, 0.055, floor, 0, 6, 1.2,
      );
    }
    e.c += dt * 11 * Q * k;
    while (e.c >= 1) {
      e.c -= 1;
      const s = particles.spark();
      s.x = e.x + (rnd() - 0.5) * 3 * size; s.y = e.y + rnd() * 4 * size; s.z = e.z + (rnd() - 0.5) * 3 * size;
      s.vx = (rnd() - 0.5) * 9 + wind; s.vy = 12 + rnd() * 18; s.vz = (rnd() - 0.5) * 9;
      s.r = 3; s.g = 0.9; s.b = 0.1; s.width = 0.18 + rnd() * 0.2; s.life = 0.8 + rnd(); s.stretch = 0.045;
      s.drag = 0.7; s.grav = -5; s.floor = floor;
      particles.emitSpark();
    }
    e.d += dt;
    if (e.d >= 0.22) {
      e.d = 0;
      cB.setRGB(1, 0.3, 0.03);
      if (e.y - floor < 6 * size) rings.decal(DECAL.glow, e.x, floor + 0.3, e.z, 10 * size, 11 * size, 0.5, cB, 1.2, 0.45 * k, 1, 0, 0.18);
      flash(e.x, e.y + 4 * size, e.z, 0, 13 * size, 14 * size, 0.45, cB, 0.55, 0.2 * k, 1);
    }
  }

  let wet = 0; // a ring of ten splashes shares one budget of foam and light
  function splash(pos, size = 1) {
    if (!ok(pos)) return;
    const thin = 1 / (1 + wet * 0.09);
    wet += size;
    const { x, y, z } = pos;
    const sp = Math.sqrt(size);
    cA.setRGB(0.17, 0.42, 0.62);
    const col = many(20 * thin, size);
    for (let i = 0; i < col; i++) {
      const a = rnd() * TAU, out = (1 + rnd() * 9) * sp;
      const p = particles.sprite();
      p.x = x + Math.cos(a) * 2 * size; p.y = y + rnd() * 3 * size; p.z = z + Math.sin(a) * 2 * size;
      p.vx = Math.cos(a) * out * 0.7; p.vy = (16 + rnd() * 42) * sp; p.vz = Math.sin(a) * out * 0.7;
      p.drag = 0.6; p.grav = 56; p.cell = (rnd() * 4) | 0;
      p.s0 = 2 * size; p.s1 = (4 + rnd() * 3.5) * size; p.life = 0.8 + rnd() * 0.7; p.erode = 0.85;
      p.color(cA.r, cA.g, cA.b);
      p.add0 = p.add1 = 0.04; p.alpha = 0.36 + 0.5 * thin; p.fadeOut = 0.45; p.floor = y - 0.8; p.soft = 1.4;
      particles.puff();
    }
    const drops = many(52 * thin, size);
    for (let i = 0; i < drops; i++) {
      const a = rnd() * TAU, out = (6 + rnd() * 26) * sp;
      const s = particles.spark();
      s.x = x + Math.cos(a) * 2.5 * size; s.y = y + 1; s.z = z + Math.sin(a) * 2.5 * size;
      s.vx = Math.cos(a) * out; s.vy = (18 + rnd() * 42) * sp; s.vz = Math.sin(a) * out;
      s.r = 0.5; s.g = 0.95; s.b = 1.35; s.add = 0.15; s.alpha = 0.9;
      s.width = (0.2 + rnd() * 0.32) * sp; s.life = 0.6 + rnd() * 0.8; s.drag = 0.5; s.grav = 82; s.stretch = 0.05; s.floor = y - 1;
      particles.emitSpark();
    }
    rings.decal(DECAL.ripple, x, y + 0.3, z, 4 * size, 23 * size, 1.7, cA, 1.5, 0.75 * thin, 0.3);
    rings.decal(DECAL.dust, x, y + 0.35, z, 2.5 * size, 13 * size, 1.3, cA, 1.1, 0.8 * thin, 0.1);
    rings.wall(x, y, z, 2 * size, 8 * size, 0.6, 11 * size, cA, 1.6, 0.8 * thin);
    // cold mist rolling off the splash, and droplets that wink in the light
    if (Q > 0.5) for (let i = 0; i < 5; i++) {
      const a = rnd() * TAU, v0 = 12 * sp;
      dustPuff(x, y + 0.6, z, Math.cos(a) * v0, 1.5, Math.sin(a) * v0, 1.6 * size, (4 + rnd() * 2) * size, 1.3 + rnd() * 0.8, 0.4, y - 0.8, 0.08, cA);
      flash(x + (rnd() - 0.5) * 12 * size, y + (4 + rnd() * 9) * size, z + (rnd() - 0.5) * 12 * size, 1, 1.5, 3.5, 0.16, cA, 1.8, 0.8, 1, 0.15 + rnd() * 0.5);
    }
    flash(x, y + 4 * size, z, 0, 7 * size, 14 * size, 0.18, cA, 0.8, 0.4 * thin, 0.6);
  }

  function glass(pos, count = 20) {
    if (!ok(pos)) return;
    const n = Math.max(1, Math.round(Math.min(count, 120) * Math.max(Q, 0.5)));
    const floor = groundAt(pos.x, pos.z);
    for (let i = 0; i < n; i++) {
      const a = rnd() * TAU, h = 4 + rnd() * 20;
      cB.setRGB(0.3 + rnd() * 0.2, 0.62 + rnd() * 0.2, 0.85 + rnd() * 0.15);
      chunks.spawnGlass(
        pos.x + (rnd() - 0.5) * 4, pos.y + (rnd() - 0.5) * 4, pos.z + (rnd() - 0.5) * 4,
        Math.cos(a) * h, -4 + rnd() * 24, Math.sin(a) * h,
        1.0 + rnd() * rnd() * 2.2, 1.2 + rnd() * 1.4, floor, cB,
      );
    }
    cA.setRGB(0.75, 0.9, 1);
    const glints = Math.min(9, many(3 + count * 0.1));
    for (let i = 0; i < glints; i++) {
      flash(pos.x + (rnd() - 0.5) * 11, pos.y + (rnd() - 0.6) * 9, pos.z + (rnd() - 0.5) * 11,
        1, 1, 3 + rnd() * 2.5, 0.13, cA, 1.25, 0.95, 0.85, rnd() * 0.55, 2);
    }
    // offices leak paper: slow flipping sheets that drift down long after the glass has landed
    if (count >= 12 && Q > 0.5) {
      const sheets = Math.min(16, Math.round(count * 0.4));
      for (let i = 0; i < sheets; i++) {
        const p = particles.sprite();
        p.x = pos.x + (rnd() - 0.5) * 6; p.y = pos.y + (rnd() - 0.5) * 6; p.z = pos.z + (rnd() - 0.5) * 6;
        const a = rnd() * TAU, v0 = 6 + rnd() * 22;
        p.vx = Math.cos(a) * v0; p.vy = 6 + rnd() * 18; p.vz = Math.sin(a) * v0; p.drag = 1.7; p.grav = 9;
        p.s0 = 1.2 + rnd() * 0.9; p.s1 = p.s0; p.life = 2.6 + rnd() * 2.4; p.cell = 5; p.spin = (rnd() - 0.5) * 5;
        p.color(0.62, 0.6, 0.54); p.alpha = 0.95; p.fadeOut = 0.85; p.floor = floor - 1; p.soft = 0.1;
        particles.glow();
      }
    }
    for (let i = 0; i < 3; i++) {
      const s = particles.spark();
      s.x = pos.x; s.y = pos.y; s.z = pos.z;
      s.vx = (rnd() - 0.5) * 40; s.vy = rnd() * 24; s.vz = (rnd() - 0.5) * 40;
      s.r = 1.6; s.g = 2.4; s.b = 3; s.width = 0.25; s.life = 0.35;
      particles.emitSpark();
    }
  }

  // ---- frame ---------------------------------------------------------------------------------------------
  function adapt() {
    const bg = scene.background;
    const ref = bg && bg.isColor ? bg : scene.fog ? scene.fog.color : null;
    const lum = ref ? ref.r * 0.2126 + ref.g * 0.7152 + ref.b * 0.0722 : 0.12;
    const k = Math.min(1, lum * 3);
    // where the air is icy blue (North Pole) feet and falls throw up snow, not brown dust
    const f = scene.fog?.color, snow = scene.userData.look?.snow ?? (f && f.g > f.r * 1.7 && f.b > f.r * 2.5 ? 1 : 0);
    dustTone.setRGB(0.34 + 0.12 * snow, 0.27 + 0.25 * snow, 0.21 + 0.43 * snow);
    shared.ambient.value.setRGB(0.34 + 0.36 * k, 0.35 + 0.33 * k, 0.48 + 0.2 * k);
    shared.sunColor.value.setRGB(0.6 + 0.45 * k, 0.55 + 0.42 * k, 0.62 + 0.18 * k);
  }

  function update(dt) {
    dt = dt > 0 ? Math.min(dt, 0.1) : 0;
    shared.time.value += dt;
    adapt();
    shared.sunDir.value.set(0.35, 0.82, 0.45).normalize().transformDirection(camera.matrixWorldInverse);
    if (scene.userData.look?.sunDir) shared.sunDir.value.copy(scene.userData.look.sunDir).transformDirection(camera.matrixWorldInverse);
    landBudget = 5;
    boomHeat *= Math.exp(-dt * 7);
    dustLoad *= Math.exp(-dt * 1.4);
    wet *= Math.exp(-dt * 2.5);
    runShocks(dt);
    if (dt > 0) for (const e of emitters) if (e.active) runEmitter(e, dt);
    chunks.update(dt);
    beams.update(dt, camera);
    auras.update(dt, camera);
    lights.update(dt);
    shaker.update(dt);
  }

  // Upload new instances right before the scene is drawn, whatever order the game calls things in.
  let warm = 3;
  const warmRoot = new THREE.Group();
  warmRoot.position.y = -900;
  for (const type of projectiles.types) warmRoot.add(projectiles.make(type));
  warmRoot.traverse((o) => { o.frustumCulled = false; });
  group.add(warmRoot);

  const baseUpdateMatrixWorld = group.updateMatrixWorld;
  group.updateMatrixWorld = function (force) {
    const time = shared.time.value;
    for (const p of pools) p.flush(time);
    const warming = warm > 0;
    if (warming) warm--;
    else if (warmRoot.parent) group.remove(warmRoot);
    beams.setVisibility(warming);
    auras.setVisibility(warming);
    chunks.setVisibility(warming);
    baseUpdateMatrixWorld.call(this, force);
  };
  scene.add(group);

  function clear() {
    for (const p of pools) p.reset();
    particles.calm();
    for (const e of emitters) e.active = false;
    chunks.clear();
    beams.clear();
    auras.clear();
    lights.clear();
    text.clear();
    shaker.clear();
    shared.time.value = 0;
    glares.reset();
    boomHeat = dustLoad = wet = 0;
    for (const s of shocks) s.strength = 0;
    for (const s of steps) s.at = -9;
  }

  return {
    update,
    dust, debris, explosion, sparks, impact, shockwave, sonicCone, fire, smoke, splash, glass,
    beam: (opts) => beams.create(opts, cC),
    aura: (object, opts) => auras.aura(object, opts),
    trail: (object, opts) => auras.trail(object, opts),
    projectileMesh: (type) => projectiles.make(type),
    text(pos, string, opts) { if (ok(pos)) text.add(pos, string, opts); },
    shake: (amount, duration) => shaker.add(amount, duration),
    getShake: (out = new THREE.Vector3()) => shaker.get(out),
    clear,
    dispose() {
      clear();
      scene.remove(group);
      if (scene.userData.shocks === shocks) delete scene.userData.shocks;
      for (const p of pools) p.dispose();
      chunks.dispose();
      beams.dispose();
      auras.dispose();
      lights.dispose();
      projectiles.dispose();
      textures.dispose();
    },
    /** Optional: let debris, rings and dust follow uneven ground (city.groundHeight). */
    setGroundHeight(fn) { groundFn = typeof fn === 'function' ? fn : null; },
    /** Debug counters for tests. */
    stats() {
      return {
        puffs: particles.pools[0].high, glows: particles.pools[1].high, sparks: particles.pools[2].high,
        chunks: chunks.live, followers: auras.live, emitters: emitters.filter((e) => e.active).length,
        beams: beams.pool.filter((b) => b.active).length,
      };
    },
  };
}
