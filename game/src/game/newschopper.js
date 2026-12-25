// The TV station's helicopter. It circles the fight with a camera pod under the nose (and a searchlight at night),
// keeps above the roofs, gets out of the way of falling towers and never comes between the lens and a monster.
// It belongs to nobody's army: it is not a target, does not shoot and does not touch the simulation or its random
// numbers. A near miss makes it wobble and tells the news desk, which is when the reporter panics.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, damp, dampAngle, yawOf } from '../core/math.js';
import { REPORTER } from './news-script.js';

const cache = new Map();
const once = (key, make) => {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key);
};

function part(geometry, color, at = [0, 0, 0], turn = [0, 0, 0], size = [1, 1, 1]) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  g.deleteAttribute('uv');
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(...size)));
  const n = g.attributes.position.count, colors = new Float32Array(n * 3), c = new THREE.Color(color);
  for (let i = 0; i < n; i++) c.toArray(colors, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}
const merge = (parts) => {
  const g = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  g.computeBoundingSphere();
  return g;
};
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (a, b, h, seg = 12) => new THREE.CylinderGeometry(a, b, h, seg);
const ball = (r, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h);

/** Nose along +Z, open door on +X. */
function shapes(low) {
  return once(low ? 'shapes-low' : 'shapes', () => {
    const white = 0xf6f3ea, blue = 0x1557c0, yellow = 0xffc61a, dark = 0x1b1f28, steel = 0x9aa4ae, seg = low ? 10 : 18;
    const body = [];
    const hull = [[0.01, -4.2], [0.95, -3.8], [1.8, -2.2], [2.3, 0.2], [2.3, 2.3], [1.9, 3.9], [1.1, 5.0], [0.01, 5.5]].map(([r, y]) => new THREE.Vector2(r, y));
    body.push(part(new THREE.LatheGeometry(hull, seg), white, [0, 0, 0], [Math.PI / 2, 0, 0], [0.95, 1, 1.05]));
    // a blue belly and a yellow belt
    body.push(part(new THREE.LatheGeometry(hull, seg), blue, [0, -0.32, -0.02], [Math.PI / 2, 0, 0], [0.97, 0.99, 0.88]));
    for (const side of [-1, 1]) body.push(part(box(0.12, 0.28, 5.6), yellow, [side * 2.2, 0.55, -0.3]));
    body.push(part(box(2.4, 1.3, 4.6), white, [0, 2.45, -0.7]), part(box(1.9, 0.5, 3.6), blue, [0, 3.2, -0.8]));
    for (const side of [-1, 1]) body.push(part(cyl(0.42, 0.5, 1.4, 10), dark, [side * 1.0, 2.5, -3.2], [Math.PI / 2, side * -0.25, 0]));
    // tail
    body.push(part(cyl(0.95, 0.34, 8.6, seg), white, [0, 0.7, -8.0], [Math.PI / 2 - 0.05, 0, 0]));
    body.push(part(cyl(0.62, 0.52, 1.4, seg), yellow, [0, 0.88, -9.6], [Math.PI / 2 - 0.05, 0, 0]));
    body.push(part(box(0.22, 3.6, 1.7), blue, [0, 2.2, -12.2], [-0.45, 0, 0]), part(box(0.28, 0.8, 1.7), yellow, [0, 4.0, -13.06], [-0.45, 0, 0]));
    body.push(part(box(4.6, 0.18, 1.1), blue, [0, 0.95, -10.8]));
    // the open door, the seat inside it and the door gone to the back
    body.push(part(box(0.3, 2.1, 2.5), dark, [2.08, 0.35, 0.3]), part(box(0.24, 2.0, 2.3), white, [2.36, 0.4, -2.3]));
    // skids
    for (const side of [-1, 1]) {
      body.push(part(cyl(0.16, 0.16, 7.6, 8), dark, [side * 1.9, -3.0, 0.3], [Math.PI / 2, 0, 0]));
      for (const z of [-1.7, 2.1]) body.push(part(cyl(0.14, 0.14, 1.9, 6), dark, [side * 1.5, -2.2, z], [0, 0, side * 0.5]));
    }
    body.push(part(cyl(0.24, 0.4, 1.5, 8), steel, [0, 4.0, 0]), part(cyl(0.6, 0.6, 0.34, 10), dark, [0, 4.75, 0]));
    // Skip, very small, in the door: suit, face, hair, headset
    body.push(part(box(0.7, 0.95, 0.75), 0x2c3f8f, [2.5, 0.1, 0.45]), part(ball(0.4, 10, 8), 0xf0b48a, [2.55, 0.95, 0.45]));
    body.push(part(ball(0.42, 10, 8), 0x7a431d, [2.45, 1.14, 0.42], [0, 0, 0], [1, 0.75, 1]), part(box(0.2, 0.55, 0.2), 0xd8232f, [2.9, 0.15, 0.45]));
    const glass = merge([
      part(ball(1.85, low ? 12 : 18, low ? 8 : 12), 0x1d5078, [0, 0.72, 3.0], [0.16, 0, 0], [0.98, 0.84, 1.35]),
      part(box(0.12, 1.0, 1.7), 0x2a6a90, [-2.2, 1.2, 0.3]),
    ]);
    const rotor = [], tail = [];
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3, on = (d) => [Math.sin(a) * d, 0, Math.cos(a) * d];
      rotor.push(part(box(0.75, 0.1, 8.6), dark, on(4.9), [0, a, 0]), part(box(0.78, 0.11, 0.9), yellow, on(8.8), [0, a, 0]));
      tail.push(part(box(0.09, 1.9, 0.34), dark, [0, Math.cos(a) * 0.95, Math.sin(a) * 0.95], [a, 0, 0]));
    }
    // camera ball: a housing, a lens and the red light
    const pod = merge([
      part(ball(0.85, 14, 10), dark), part(cyl(0.4, 0.46, 1.0, 12), 0x3a4252, [0, 0, 0.75], [Math.PI / 2, 0, 0]),
      part(cyl(0.34, 0.34, 0.1, 12), 0x7fc4ff, [0, 0, 1.28], [Math.PI / 2, 0, 0]), part(ball(0.16, 6, 5), 0xff2020, [0.5, 0.55, 0.45]),
    ]);
    return { body: merge(body), glass, rotor: merge(rotor), tail: merge(tail), pod };
  });
}

/** Station name on both sides of the cabin roof. */
const signTexture = () => once('sign', () => {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#1557c0'; g.fillRect(0, 0, 256, 64);
  g.fillStyle = '#ffc61a'; g.fillRect(0, 54, 256, 10);
  g.fillStyle = '#fff'; g.font = '900 42px Impact, "Arial Narrow", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(REPORTER.station, 128, 29, 236);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
});

/** The beam: bright at the lamp and gone at the ground. Drawn additively, so black adds nothing. */
const beamGeometry = () => once('beam', () => {
  const g = new THREE.CylinderGeometry(0.05, 1, 1, 20, 6, true).translate(0, -0.5, 0).rotateX(-Math.PI / 2); // along +Z
  const p = g.attributes.position, colors = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) colors.fill(Math.pow(1 - p.getZ(i), 1.5), i * 3, i * 3 + 3);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
});
const poolTexture = () => once('pool', () => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,.8)'); r.addColorStop(0.6, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
});

function makeModel(quality, night) {
  const g = shapes(quality === 'low');
  const paint = once('paint', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.12, emissive: 0x20242c, emissiveIntensity: 0.6 }));
  const group = new THREE.Group();
  group.name = 'news-chopper';
  const rotor = new THREE.Mesh(g.rotor, paint);
  rotor.position.y = 4.95;
  const disc = new THREE.Mesh(once('disc', () => new THREE.CircleGeometry(9.3, 28).rotateX(-Math.PI / 2)),
    once('blur', () => new THREE.MeshBasicMaterial({ color: 0xdfe9ff, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide })));
  disc.position.y = 5;
  const tail = new THREE.Mesh(g.tail, paint);
  tail.position.set(0.3, 2.9, -12.6);
  const pod = new THREE.Mesh(g.pod, paint);
  pod.position.set(0, -2.1, 3.6);
  pod.rotation.order = 'YXZ';
  const signGeo = once('sign-geo', () => new THREE.PlaneGeometry(3.6, 0.9));
  const signMat = once('sign-mat', () => new THREE.MeshBasicMaterial({ map: signTexture() }));
  for (const side of [-1, 1]) {
    const s = new THREE.Mesh(signGeo, signMat);
    s.position.set(side * 1.23, 2.5, -0.5);
    s.rotation.y = side * Math.PI / 2;
    group.add(s);
  }
  const beacon = new THREE.Mesh(once('beacon-geo', () => ball(0.4, 8, 6)), once('beacon', () => new THREE.MeshBasicMaterial({ color: 0xff2a2a })));
  beacon.position.set(0, 4.3, -13.3);
  group.add(new THREE.Mesh(g.body, paint), new THREE.Mesh(g.glass, once('glass', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.1, metalness: 0.8, emissive: 0x16466e, emissiveIntensity: 0.4 }))), rotor, disc, tail, pod, beacon);
  let beam = null, pool = null;
  if (night) {
    const glow = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false };
    beam = new THREE.Mesh(beamGeometry(), once('beam-mat', () => new THREE.MeshBasicMaterial({ ...glow, color: 0xdfeaff, vertexColors: true, opacity: 0.12, side: THREE.DoubleSide })));
    pool = new THREE.Mesh(once('pool-geo', () => new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)), once('pool-mat', () => new THREE.MeshBasicMaterial({ ...glow, color: 0xcfe0ff, map: poolTexture(), opacity: 0.2, polygonOffset: true, polygonOffsetFactor: -4 })));
    beam.renderOrder = pool.renderOrder = 3;
    beam.frustumCulled = false;
  }
  return { group, rotor, tail, pod, beacon, beam, pool };
}

const SIZE = 0.92, REACH = 12.5; // scale, and how much room it takes on screen
const A = new THREE.Vector3();
const B = new THREE.Vector3();

export function createNewsChopper(m) {
  const model = makeModel(m.quality, m.city.night ?? m.night);
  const { group } = model;
  group.scale.setScalar(SIZE);
  group.rotation.order = 'YXZ';
  m.scene.add(group);
  if (model.beam) m.scene.add(model.beam, model.pool);

  const pos = new THREE.Vector3(), vel = new THREE.Vector3(), centre = new THREE.Vector3(), aim = new THREE.Vector3(), dodge = new THREE.Vector3();
  let t = 0, placed = false, roof = 0, roofT = 0, lift = 0, wobble = 0, calmT = 0, yaw = 0, bank = 0, turnDir = 1, blocked = false;

  function look() {
    let n = 0, spread = 0;
    A.set(0, 0, 0);
    for (const f of m.fighters) {
      if (f.removed || (f.dead && m.mode !== 'rampage')) continue;
      A.add(f.pos);
      n++;
    }
    if (!n) return 0;
    A.divideScalar(n);
    for (const f of m.fighters) if (!f.removed) spread = Math.max(spread, Math.hypot(f.pos.x - A.x, f.pos.z - A.z));
    return spread;
  }

  /** Something went past the open door. */
  function shake(from, power) {
    A.set(pos.x - from.x, 0, pos.z - from.z);
    const d = A.length() || 1;
    dodge.addScaledVector(A.divideScalar(d), 46 * power);
    dodge.y += 26 * power;
    wobble = Math.max(wobble, power);
    if (calmT > 0 || m.phase !== 'fight') return;
    calmT = 18;
    m.bus.emit('news', { type: 'wobble', who: null, position: pos, value: null });
  }

  /** Is it between the lens and a monster (or right in front of the lens)? */
  function inTheWay(margin) {
    const cam = m.camera.position;
    A.subVectors(pos, cam);
    const d = A.length();
    if (d < 34) return true;
    A.divideScalar(d);
    for (const f of m.fighters) {
      if (f.removed) continue;
      B.set(f.pos.x - cam.x, f.pos.y + f.height * 0.55 - cam.y, f.pos.z - cam.z);
      const e = B.length();
      if (d > e + 12) continue; // behind the monster
      B.divideScalar(e || 1);
      const between = Math.acos(clamp(A.dot(B), -1, 1));
      if (between < Math.atan(REACH / d) + Math.atan((f.height * 0.62) / Math.max(20, e)) + margin) return true;
    }
    return false;
  }

  const offs = [m.bus.on('building:collapse', (e) => {
    const p = e?.position;
    if (!p) return;
    const d = Math.hypot(p.x - pos.x, p.z - pos.z), tall = e.size?.y || 30;
    if (d < 46 + tall * 0.45) shake(p, d < 60 ? 1 : 0.65);
  })];

  return {
    group, pos,
    get wobble() { return wobble; },
    get hidden() { return blocked; },
    /** `dt` is simulated time (nothing moves in a freeze); the rotor follows real time. */
    update(dt, frameDt) {
      model.rotor.rotation.y += frameDt * 21;
      model.tail.rotation.x += frameDt * 34;
      model.beacon.visible = (t * 1.3) % 1 < 0.35;
      if (dt <= 0) return;
      t += dt;
      calmT -= dt;
      const spread = look();
      if (!placed) centre.copy(A);
      centre.lerp(A, 1 - Math.exp(-1.6 * dt));

      // On the far side of the fight from the lens, drifting left and right across the background.
      const cam = m.camera.position;
      const away = Math.atan2(centre.x - cam.x, centre.z - cam.z) + Math.sin(t * 0.19) * 1.25 + Math.sin(t * 0.083 + 1) * 0.5;
      const radius = clamp(78 + spread * 0.55, 88, 150);
      const gx = centre.x + Math.sin(away) * radius, gz = centre.z + Math.cos(away) * radius;

      roofT -= dt;
      if (roofT <= 0) {
        roofT = 0.12;
        roof = 0;
        for (let i = 0; i < 3; i++) roof = Math.max(roof, m.city.supportHeight(pos.x + vel.x * i * 0.6, pos.z + vel.z * i * 0.6, 9, 1000));
      }
      if (inTheWay(0.09)) lift = Math.min(90, lift + 70 * dt);
      else lift = Math.max(0, lift - 9 * dt);
      const gy = Math.max(centre.y + 50 + Math.sin(t * 0.6) * 4, roof + 17) + lift;

      if (!placed) {
        placed = true;
        roof = m.city.supportHeight(gx, gz, 9, 1000);
        pos.set(gx, Math.max(gy, roof + 17), gz);
      }
      if (wobble < 0.3) for (const p of m.projectiles.live) {
        if (p.pos.distanceToSquared(pos) < 20 * 20) shake(p.pos, 0.8);
      }
      for (const u of m.military.units) {
        if (u.kind !== 'heli') continue;
        const d = u.pos.distanceTo(pos);
        if (d < 30) { A.subVectors(pos, u.pos).divideScalar(d || 1); dodge.addScaledVector(A, (30 - d) * 3 * dt); dodge.y += (30 - d) * 2 * dt; }
      }
      A.set((gx - pos.x) * 0.9, (gy - pos.y) * 1.6, (gz - pos.z) * 0.9);
      const flat = Math.hypot(A.x, A.z);
      if (flat > 44) { A.x *= 44 / flat; A.z *= 44 / flat; }
      A.y = clamp(A.y, -14, 40);
      A.add(dodge);
      const k = 1 - Math.exp(-2.4 * dt);
      vel.lerp(A, k);
      dodge.multiplyScalar(Math.exp(-1.9 * dt));
      pos.addScaledVector(vel, dt);
      if (pos.y < roof + 8) pos.y = damp(pos.y, roof + 9, 7, dt);

      // Door side to the action, nose the way it is flying.
      const toFight = yawOf(centre.x - pos.x, centre.z - pos.z);
      const side = vel.x * Math.cos(toFight) - vel.z * Math.sin(toFight);
      if (Math.abs(side) > 7) turnDir = side > 0 ? 1 : -1;
      yaw = dampAngle(yaw, toFight + (turnDir > 0 ? Math.PI * 0.42 : -Math.PI * 0.42), 1.8, dt);
      bank = damp(bank, clamp(side / 44, -1, 1) * 0.2 * turnDir, 3, dt);
      wobble = Math.max(0, wobble - dt * 0.42);
      const w = wobble * wobble;
      group.position.copy(pos);
      group.position.y += Math.sin(t * 2.1) * 0.5 + Math.sin(t * 19) * w * 1.3;
      group.rotation.set(0.07 + Math.sin(t * 11) * 0.2 * w + Math.sin(t * 1.1) * 0.03, yaw + Math.sin(t * 6.3) * 0.4 * w, bank + Math.sin(t * 13.7) * 0.42 * w + Math.sin(t * 1.7) * 0.03);

      // Camera and searchlight on whoever is busiest: the middle of the fight, a little late.
      A.copy(centre);
      A.y += 9;
      aim.lerp(A, 1 - Math.exp(-3 * dt));
      B.subVectors(aim, pos);
      model.pod.rotation.set(Math.atan2(-B.y, Math.hypot(B.x, B.z)) - group.rotation.x, Math.atan2(B.x, B.z) - group.rotation.y, 0);

      // Last resort, for a cut or a very fast swing: never on screen in front of a monster.
      blocked = inTheWay(blocked ? 0.03 : 0);
      group.visible = !blocked;
      if (model.beam) {
        const { beam, pool } = model, on = !blocked && !m.cameraOverride;
        beam.visible = pool.visible = on;
        if (on) {
          const ground = m.city.groundHeight(aim.x, aim.z);
          beam.position.copy(pos).addScaledVector(B.normalize(), 3.2);
          beam.position.y -= 1.9;
          A.set(aim.x, ground, aim.z);
          const len = A.distanceTo(beam.position);
          beam.lookAt(A);
          beam.scale.set(12 * (1 + 0.1 * w), 12, len);
          pool.position.set(aim.x, ground + 0.35, aim.z);
          pool.scale.set(15, 1, 15);
        }
      }
    },
    dispose() {
      for (const off of offs) off();
      group.removeFromParent();
      model.beam?.removeFromParent();
      model.pool?.removeFromParent();
    },
  };
}
