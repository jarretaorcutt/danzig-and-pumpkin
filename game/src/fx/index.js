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
  };

  let groundFn = null;
  const groundAt = (x, z) => (groundFn ? groundFn(x, z) || 0 : 0);

  const textures = createTextures();
  const particles = createParticles(shared, textures, Q);
  const rings = createRings(shared, textures, Math.max(Q, 0.7));
  const lights = createLights(group, lightCount ?? (quality === 'low' ? 0 : quality === 'medium' ? 1 : 2));
  let landBudget = 0;
  const chunks = createChunks(group, Q, (x, floor, z, size) => {
    if (landBudget <= 0 || size < 0.9) return;
    landBudget--;
    dustPuff(x, floor + size * 0.5, z, (rnd() - 0.5) * 5, 2, (rnd() - 0.5) * 5, size * 1.2, size * 4, 0.8, 0.5, floor);
  });
  const beams = createBeams(group, shared, textures, particles, rings, lights, groundAt, quality === 'low' ? 5 : 7);
  const auras = createAuras(group, shared, textures, particles, groundAt);
  const projectiles = createProjectiles(shared, textures);
  const text = createText(shared, textures, Q);
  const shaker = createShake(camera);

  const pools = [...particles.pools, ...rings.pools, ...text.pools];
  for (const p of pools) group.add(p.mesh);

  const emitters = Array.from({ length: 40 }, () => ({
    active: false, fire: true, x: 0, y: 0, z: 0, size: 1, t: 0, duration: 1, a: 0, b: 0, c: 0, d: 0, g: 0,
  }));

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
  function dustPuff(x, y, z, vx, vy, vz, s0, s1, life, alpha, floor, delay = 0, color = dustTone) {
    const p = particles.sprite();
    p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz;
    p.drag = 2.3; p.grav = -0.8; p.s0 = s0; p.s1 = s1; p.life = life; p.delay = delay;
    p.cell = (rnd() * 4) | 0;
    const k = 0.82 + rnd() * 0.36;
    p.color(color.r * k, color.g * k, color.b * k);
    p.alpha = alpha; p.fadeIn = 0.05; p.fadeOut = 0.28;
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

  function smokePuff(x, y, z, vx, vy, vz, s0, s1, life, alpha, shade, floor, delay = 0, lift = 2.6) {
    const p = particles.sprite();
    p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz;
    p.drag = 1.1; p.grav = -lift; p.s0 = s0; p.s1 = s1; p.life = life; p.delay = delay;
    p.cell = (rnd() * 4) | 0;
    const k = shade * (0.8 + rnd() * 0.45);
    p.color(k, k * 0.93, k * 0.98);
    p.alpha = alpha; p.fadeIn = 0.16; p.fadeOut = 0.35; p.floor = floor; p.soft = s0 * 0.5;
    particles.puff();
  }

  // ---- public effects ------------------------------------------------------------------------------------
  function dust(pos, size = 1) {
    if (!ok(pos)) return;
    const n = many(10, size), sp = Math.pow(size, 0.7);
    const floor = groundAt(pos.x, pos.z), y = Math.max(pos.y, floor);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rnd() * 0.9, v0 = (4 + rnd() * 13) * sp;
      dustPuff(
        pos.x + Math.cos(a) * rnd() * 2 * size, y + (0.6 + rnd() * 1.8) * size, pos.z + Math.sin(a) * rnd() * 2 * size,
        Math.cos(a) * v0, (1 + rnd() * 6) * sp, Math.sin(a) * v0,
        2.8 * size, (6 + rnd() * 5.5) * size, 1.1 + rnd() * 1.2, 0.72, floor,
      );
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

  function explosion(pos, size = 1) {
    if (!ok(pos)) return;
    const sp = Math.pow(size, 0.7);
    const floor = groundAt(pos.x, pos.z), y = Math.max(pos.y, floor + 1);
    const { x, z } = pos;
    const near = pulled(pos, 4 * size);

    cA.setRGB(1, 0.5, 0.12);
    const fy = Math.max(near.y, floor + 2);
    flash(near.x, fy, near.z, 3, 8 * size, 18 * size, 0.2, cA, 1.25, 0.95, 0.2);
    flash(near.x, fy, near.z, 0, 8 * size, 21 * size, 0.18, cA, 1.35, 0.75, 1);
    flash(near.x, fy, near.z, 1, 16 * size, 26 * size, 0.13, white, 1.7, 0.95, 1);
    flash(x, y, z, 2, 6 * size, 28 * size, 0.3, cA, 1.15, 0.6, 0.55);

    // fireball: starts white-yellow, cools through orange into soot
    const fire = many(17, size);
    for (let i = 0; i < fire; i++) {
      const a = rnd() * TAU, u = rnd() * 1.6 - 0.6, h = Math.sqrt(Math.max(0, 1 - u * u));
      const v0 = (7 + rnd() * 24) * sp;
      const p = particles.sprite();
      p.x = x + (rnd() - 0.5) * 2 * size; p.y = y + rnd() * 1.5 * size; p.z = z + (rnd() - 0.5) * 2 * size;
      p.vx = Math.cos(a) * h * v0; p.vy = u * v0 + 4 * sp; p.vz = Math.sin(a) * h * v0;
      p.drag = 3.8; p.grav = -7; p.cell = (rnd() * 4) | 0;
      p.s0 = 3.6 * size; p.s1 = (7.5 + rnd() * 4.5) * size; p.life = 0.55 + rnd() * 0.65;
      p.c0[0] = 2.3; p.c0[1] = 1.15; p.c0[2] = 0.22;
      p.c1[0] = 1.25; p.c1[1] = 0.23; p.c1[2] = 0.02;
      p.c2[0] = 0.05; p.c2[1] = 0.035; p.c2[2] = 0.032;
      p.add0 = 0.35; p.add1 = 0.06; p.mid = 0.34; p.alpha = 0.97; p.fadeOut = 0.55;
      p.floor = floor; p.soft = 2 * size;
      particles.puff();
    }
    // rolling smoke that lingers
    const smoke = many(9, size);
    for (let i = 0; i < smoke; i++) {
      const a = rnd() * TAU, v0 = (2 + rnd() * 9) * sp;
      smokePuff(
        x + Math.cos(a) * 2 * size, y + rnd() * 3 * size, z + Math.sin(a) * 2 * size,
        Math.cos(a) * v0, (4 + rnd() * 11) * sp, Math.sin(a) * v0,
        5 * size, (11 + rnd() * 6) * size, 1.8 + rnd() * 1.4, 0.78, 0.075, floor, 0.1 + rnd() * 0.22,
      );
    }
    // shrapnel sparks and floating embers
    const sparkCount = many(34, size);
    for (let i = 0; i < sparkCount; i++) {
      const a = rnd() * TAU, u = rnd() * 1.3 - 0.3, h = Math.sqrt(Math.max(0, 1 - u * u));
      const v0 = (30 + rnd() * 55) * Math.sqrt(size);
      const s = particles.spark();
      s.x = x; s.y = y; s.z = z;
      s.vx = Math.cos(a) * h * v0; s.vy = u * v0 + 10; s.vz = Math.sin(a) * h * v0;
      s.r = 4.5; s.g = 1.6 + rnd() * 1.4; s.b = 0.2; s.add = 0.4;
      s.width = (0.25 + rnd() * 0.45) * Math.sqrt(size); s.life = 0.4 + rnd() * 0.7;
      s.drag = 1.8; s.grav = 70; s.floor = floor;
      particles.emitSpark();
    }
    const embers = many(12, size);
    for (let i = 0; i < embers; i++) {
      const s = particles.spark();
      s.x = x + (rnd() - 0.5) * 7 * size; s.y = y + rnd() * 4 * size; s.z = z + (rnd() - 0.5) * 7 * size;
      s.vx = (rnd() - 0.5) * 14; s.vy = 6 + rnd() * 18; s.vz = (rnd() - 0.5) * 14;
      s.r = 5; s.g = 1.6; s.b = 0.15; s.width = 0.22 + rnd() * 0.3; s.life = 1 + rnd() * 1.2;
      s.drag = 0.9; s.grav = 4; s.stretch = 0.05; s.delay = 0.08 + rnd() * 0.2; s.floor = floor;
      particles.emitSpark();
    }
    debris(pos, { count: Math.round(5 * Math.min(size, 3)), color: 0x3d342e, size: 0.75 * sp, speed: 0.9 * sp });

    cB.setRGB(1, 0.62, 0.25);
    const ground = y - floor < 9 * size;
    if (ground) {
      rings.decal(DECAL.glow, x, floor + 0.3, z, 13 * size, 16 * size, 0.55, cB, 0.8, 0.8, 1);
      rings.decal(DECAL.energy, x, floor + 0.45, z, 2 * size, 20 * size, 0.4, cB, 1.45, 0.9, 0.6);
      rings.decal(DECAL.dust, x, floor + 0.4, z, 4 * size, 19 * size, 1.3, dustTone, 1, 0.8, 0);
      rings.decal(DECAL.scorch, x, floor + 0.15, z, 6.5 * size, 7.5 * size, 7, shared.scorch, 1, 0.85, 0, 0.05);
    }
    lights.flash(pos, cB, 170 * Math.min(size, 3), 0.55);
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
      s.r = cA.r * 2.8 + 0.12; s.g = cA.g * 2.8 + 0.12; s.b = cA.b * 2.8 + 0.12;
      s.width = 0.45 + rnd() * 0.5; s.life = 0.25 + rnd() * 0.5; s.drag = 2.1; s.grav = 75; s.floor = floor; s.stretch = 0.042;
      particles.emitSpark();
    }
    flash(o.x, o.y, o.z, 0, 3, 8, 0.13, cA, 1.6, 0.85, 1);
  }

  function impact(pos, { heavy = false, color } = {}) {
    if (!ok(pos)) return;
    const k = heavy ? 1 : 0.52;
    tone(cA, color, heavy ? 0xff9a1f : 0xffc233, 1);
    const o = pulled(pos, heavy ? 8 : 6);
    const x = o.x, y = o.y, z = o.z;
    const floor = groundAt(x, z);

    // comic burst in solid colour (reads on bright skies), then white-hot light on top
    // comic-book star: dark ink behind, solid colour, small white-hot heart. Reads on night and sunset alike.
    const turn = rnd() * TAU, hold = heavy ? 0.21 : 0.16;
    cC.copy(cA).multiplyScalar(0.07);
    flash(x, y, z, 0, 9 * k, 20 * k, 0.16, cA, 0.7, 0.45, 1);
    flash(x, y, z, 3, 22 * k, 30 * k, hold, cC, 1, 0.8, 0, 0, 0, turn);
    flash(x, y, z, 3, 18 * k, 25 * k, hold, cA, 1.0, 1, 0.04, 0, 0, turn);
    flash(x, y, z, 3, 6 * k, 9.5 * k, hold * 0.6, white, 0.95, 1, 0.2, 0, 0, turn + 0.25);
    flash(x, y, z, 1, 10 * k, 17 * k, hold * 0.7, white, 1.0, 0.7, 1, 0, 1.6);
    cB.copy(cA).lerp(white, 0.06);
    flash(x, y, z, 2, 8 * k, (heavy ? 34 : 17), heavy ? 0.34 : 0.24, cB, 1.15, 0.9, 0.25);
    if (heavy) flash(x, y, z, 2, 5, 24, 0.3, cB, 0.9, 0.55, 0.4, 0.08);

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
      s.r = cA.r * 3.4 + 0.3; s.g = cA.g * 3.4 + 0.3; s.b = cA.b * 3.4 + 0.3;
      s.width = 0.34 + rnd() * 0.45; s.life = 0.18 + rnd() * 0.3; s.drag = 3; s.grav = 55; s.floor = floor;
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
        s.r = 1.8; s.g = 1.65; s.b = 1.3; s.width = 0.55; s.life = 0.17; s.stretch = 0.07; s.drag = 7; s.grav = 0;
        particles.emitSpark();
      }
      const puffs = many(5);
      for (let i = 0; i < puffs; i++) {
        const a = rnd() * TAU;
        dustPuff(pos.x, pos.y, pos.z, Math.cos(a) * (8 + rnd() * 12), (rnd() - 0.2) * 10, Math.sin(a) * (8 + rnd() * 12),
          2.5, 8 + rnd() * 3, 0.55 + rnd() * 0.4, 0.5, floor);
      }
    }
    lights.flash(o, cA, heavy ? 100 : 45, heavy ? 0.3 : 0.18);
  }

  function shockwave(pos, { radius = 30, color, duration = 0.5 } = {}) {
    if (!ok(pos)) return;
    const floor = groundAt(pos.x, pos.z);
    const onGround = pos.y - floor < 6;
    const y = onGround ? floor : pos.y;
    const { x, z } = pos;
    tone(cC, color, 0xffe2a8, 1);
    rings.decal(DECAL.energy, x, y + 0.6, z, radius * 0.1, radius, duration, cC, 1.55, 1, 0.45);
    rings.decal(DECAL.energy, x, y + 0.75, z, radius * 0.05, radius * 0.74, duration * 0.9, white, 1.15, 0.8, 0.7, 0.07);
    rings.decal(DECAL.glow, x, y + 0.35, z, radius * 0.65, radius * 0.85, duration * 0.85, cC, 0.55, 0.55, 1);
    rings.wall(x, y, z, radius * 0.1, radius * 0.9, duration * 1.1, Math.max(3, radius * 0.17), cC, 1.15, 0.95);
    if (onGround) {
      rings.decal(DECAL.dust, x, y + 0.45, z, radius * 0.2, radius * 1.1, duration * 2.6, dustTone, 1, 0.9, 0);
      if (radius >= 22) rings.decal(DECAL.crack, x, y + 0.2, z, radius * 0.5, radius * 0.52, 5.5, shared.scorch, 1, 0.9, 0, 0.04);
    }
    const n = many(20, radius / 30);
    const v0 = (radius / Math.max(duration, 0.15)) * 0.9;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rnd() * 0.25, c = Math.cos(a), s = Math.sin(a);
      dustPuff(
        x + c * radius * 0.25, y + 1 + rnd() * 1.5, z + s * radius * 0.25,
        c * v0 * (0.8 + rnd() * 0.4), 2 + rnd() * 7, s * v0 * (0.8 + rnd() * 0.4),
        2.4, 6.5 + rnd() * 5, 0.8 + rnd() * 0.8, onGround ? 0.62 : 0.3, onGround ? y : y - 8, 0.02,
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
    for (let i = 0; i < 7; i++) {
      rings.sonic(x, y, z, dx, dy, dz, length, 2.5, length * (0.22 + rnd() * 0.05), 0.62, i * 1.3 + rnd(), cA, 1.12, 1, i * 0.062);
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
    lights.flash(pos, cA, 45, 0.4);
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
          2.6 * size, (11 + rnd() * 7) * size, 3 + rnd() * 1.5, 0.7, 0.12, floor, 0, 8,
        );
      }
      return;
    }
    // body of the fire: billows that shrink as they climb
    e.a += dt * 36 * Q * k;
    while (e.a >= 1) {
      e.a -= 1;
      const a = rnd() * TAU, rr = Math.sqrt(rnd()) * 3 * size;
      const p = particles.sprite();
      p.x = e.x + Math.cos(a) * rr; p.y = e.y + rnd() * size + 0.8; p.z = e.z + Math.sin(a) * rr;
      p.vx = -Math.cos(a) * rr * 0.6 + wind * 0.4; p.vy = (6 + rnd() * 10) * size; p.vz = -Math.sin(a) * rr * 0.6;
      p.drag = 0.7; p.grav = -8 * size; p.cell = (rnd() * 4) | 0;
      p.s0 = (3.4 + rnd() * 2.2) * size; p.s1 = 1.2 * size; p.life = 0.55 + rnd() * 0.55;
      p.c0[0] = 1.2; p.c0[1] = 0.4; p.c0[2] = 0.015;
      p.c1[0] = 0.8; p.c1[1] = 0.085; p.c1[2] = 0.002;
      p.c2[0] = 0.12; p.c2[1] = 0.012; p.c2[2] = 0.004;
      p.add0 = 0.3; p.add1 = 0.18; p.mid = 0.45; p.alpha = 0.95; p.fadeIn = 0.14; p.fadeOut = 0.5;
      p.floor = floor - 0.5 * size; p.soft = 1.5 * size;
      particles.puff();
    }
    // licking tongues: fat short streaks running upward
    e.b += dt * 22 * Q * k;
    while (e.b >= 1) {
      e.b -= 1;
      const a = rnd() * TAU, rr = Math.sqrt(rnd()) * 2.6 * size;
      const s = particles.spark();
      s.x = e.x + Math.cos(a) * rr; s.y = e.y + (0.5 + rnd() * 2.5) * size; s.z = e.z + Math.sin(a) * rr;
      s.vx = -Math.cos(a) * rr + wind * 0.5; s.vy = (14 + rnd() * 15) * rise; s.vz = -Math.sin(a) * rr;
      s.r = 1.5; s.g = 0.38 + rnd() * 0.3; s.b = 0.01; s.add = 0.3; s.alpha = 0.85;
      s.width = (1.5 + rnd() * 1.5) * size; s.stretch = 0.09 + rnd() * 0.05; s.life = 0.3 + rnd() * 0.35; s.taper = 1;
      s.drag = 0.9; s.grav = -18; s.floor = floor;
      particles.emitSpark();
    }
    e.g += dt * 7 * Q * k;
    while (e.g >= 1) {
      e.g -= 1;
      smokePuff(
        e.x + (rnd() - 0.5) * 2 * size, e.y + (6 + rnd() * 4) * size, e.z + (rnd() - 0.5) * 2 * size,
        wind + (rnd() - 0.5) * 3, (8 + rnd() * 6) * rise, (rnd() - 0.5) * 3,
        3 * size, (9 + rnd() * 5) * size, 2.2 + rnd() * 1.3, 0.72, 0.04, floor, 0, 6,
      );
    }
    e.c += dt * 11 * Q * k;
    while (e.c >= 1) {
      e.c -= 1;
      const s = particles.spark();
      s.x = e.x + (rnd() - 0.5) * 3 * size; s.y = e.y + rnd() * 4 * size; s.z = e.z + (rnd() - 0.5) * 3 * size;
      s.vx = (rnd() - 0.5) * 9 + wind; s.vy = 12 + rnd() * 18; s.vz = (rnd() - 0.5) * 9;
      s.r = 3.8; s.g = 1.3; s.b = 0.12; s.width = 0.26 + rnd() * 0.28; s.life = 0.8 + rnd(); s.stretch = 0.045;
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

  function splash(pos, size = 1) {
    if (!ok(pos)) return;
    const { x, y, z } = pos;
    const sp = Math.sqrt(size);
    cA.setRGB(0.36, 0.55, 0.72);
    const col = many(20, size);
    for (let i = 0; i < col; i++) {
      const a = rnd() * TAU, out = (1 + rnd() * 9) * sp;
      const p = particles.sprite();
      p.x = x + Math.cos(a) * 2 * size; p.y = y + rnd() * 3 * size; p.z = z + Math.sin(a) * 2 * size;
      p.vx = Math.cos(a) * out * 0.7; p.vy = (16 + rnd() * 42) * sp; p.vz = Math.sin(a) * out * 0.7;
      p.drag = 0.6; p.grav = 56; p.cell = (rnd() * 4) | 0;
      p.s0 = 2.6 * size; p.s1 = (4.5 + rnd() * 3.5) * size; p.life = 0.8 + rnd() * 0.65;
      p.color(cA.r, cA.g, cA.b);
      p.add0 = p.add1 = 0.04; p.alpha = 0.86; p.fadeOut = 0.45; p.floor = y - 0.8; p.soft = 1.4;
      particles.puff();
    }
    const drops = many(56, size);
    for (let i = 0; i < drops; i++) {
      const a = rnd() * TAU, out = (6 + rnd() * 26) * sp;
      const s = particles.spark();
      s.x = x + Math.cos(a) * 2.5 * size; s.y = y + 1; s.z = z + Math.sin(a) * 2.5 * size;
      s.vx = Math.cos(a) * out; s.vy = (18 + rnd() * 42) * sp; s.vz = Math.sin(a) * out;
      s.r = 0.75; s.g = 1.25; s.b = 1.9; s.add = 0.2; s.alpha = 0.9;
      s.width = (0.3 + rnd() * 0.45) * sp; s.life = 0.6 + rnd() * 0.8; s.drag = 0.5; s.grav = 82; s.stretch = 0.04;
      particles.emitSpark();
    }
    rings.decal(DECAL.ripple, x, y + 0.3, z, 4 * size, 23 * size, 2, cA, 1.5, 0.9, 0.4);
    rings.decal(DECAL.dust, x, y + 0.35, z, 2.5 * size, 13 * size, 1.3, cA, 1.1, 0.95, 0.1);
    rings.wall(x, y, z, 2 * size, 8 * size, 0.55, 10 * size, cA, 1.1, 0.9);
    flash(x, y + 4 * size, z, 0, 7 * size, 14 * size, 0.18, cA, 0.8, 0.45, 0.6);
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
    shared.ambient.value.setRGB(0.34 + 0.36 * k, 0.35 + 0.33 * k, 0.48 + 0.2 * k);
    shared.sunColor.value.setRGB(0.6 + 0.45 * k, 0.55 + 0.42 * k, 0.62 + 0.18 * k);
  }

  function update(dt) {
    dt = dt > 0 ? Math.min(dt, 0.1) : 0;
    shared.time.value += dt;
    adapt();
    shared.sunDir.value.set(0.35, 0.82, 0.45).normalize().transformDirection(camera.matrixWorldInverse);
    landBudget = 5;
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
