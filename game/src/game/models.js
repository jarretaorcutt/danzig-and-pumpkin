// Procedural meshes owned by the engine: tanks, helicopters, pickups and ground telegraphs.
// Geometry and materials are built once and shared by every instance.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const cache = new Map();
const once = (key, make) => {
  let v = cache.get(key);
  if (!v) cache.set(key, (v = make()));
  return v;
};

const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const E = new THREE.Euler();
const C = new THREE.Color();

/** Transform a primitive, paint it with one colour and make it mergeable. */
function part(geometry, color, [x, y, z] = [0, 0, 0], [rx, ry, rz] = [0, 0, 0], [sx, sy, sz] = [1, 1, 1]) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  geometry.dispose();
  g.deleteAttribute('uv');
  Q.setFromEuler(E.set(rx, ry, rz));
  M.compose(new THREE.Vector3(x, y, z), Q, new THREE.Vector3(sx, sy, sz));
  g.applyMatrix4(M);
  const count = g.attributes.position.count;
  const colors = new Float32Array(count * 3);
  C.set(color);
  for (let i = 0; i < count; i++) C.toArray(colors, i * 3);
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
const cyl = (rt, rb, h, seg = 12, open = false) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open);
const ball = (r, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h);

/** Side profile (z, y) extruded across the vehicle's width. */
function profile(points, width, bevel = 0.25) {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) shape.lineTo(points[i][0], points[i][1]);
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: width - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 8,
  });
  g.translate(0, 0, -(width - bevel * 2) / 2);
  g.rotateY(-Math.PI / 2); // shape x -> +Z, extrusion -> across X
  return g;
}

const armour = () => once('mat-armour', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58, metalness: 0.32 }));
const lamp = (name, color, intensity = 3) => once(`mat-lamp-${name}`, () => new THREE.MeshStandardMaterial({
  color: 0x111111, emissive: color, emissiveIntensity: intensity, roughness: 0.4,
}));

// ---- tank -------------------------------------------------------------------------------------------
function tankGeometry() {
  return once('tank', () => {
    const hull = [];
    const olive = 0x66753c, dark = 0x4a5530, rubber = 0x1d1e21, steel = 0x6b6f66, sand = 0xcbb26a;
    for (const side of [-1, 1]) {
      const x = side * 3.15;
      hull.push(part(profile([[-5.4, 0], [5.2, 0], [6.7, 1.2], [5.9, 2.45], [-6.1, 2.45], [-6.8, 1.3]], 1.9, 0.18), rubber, [x, 0, 0]));
      for (let i = 0; i < 5; i++) {
        const z = -4.6 + i * 2.3;
        hull.push(part(cyl(0.98, 0.98, 0.5, 14), steel, [x + side * 0.98, 1.12, z], [0, 0, Math.PI / 2]));
        hull.push(part(cyl(0.38, 0.38, 0.7, 8), dark, [x + side * 1.08, 1.12, z], [0, 0, Math.PI / 2]));
      }
      for (let i = 0; i < 13; i++) hull.push(part(box(2.05, 0.16, 0.34), 0x35363a, [x, 2.52, -5.7 + i * 0.95]));
      hull.push(part(box(2.25, 0.3, 11.2), olive, [x, 2.82, -0.1]));
      hull.push(part(box(2.25, 0.25, 1.5), olive, [x, 2.55, 6.1], [0.55, 0, 0]));
      hull.push(part(box(1.5, 0.7, 2.6), dark, [x, 3.25, -3.6]));
    }
    hull.push(part(profile([[-5.8, 1.2], [4.6, 1.2], [6.4, 2.6], [3.6, 3.9], [-5.8, 3.9]], 4.5, 0.3), olive));
    hull.push(part(box(3.6, 0.18, 2.2), dark, [0, 4.05, -3.9]));
    for (let i = 0; i < 4; i++) hull.push(part(box(3.2, 0.12, 0.22), 0x2a2d20, [0, 4.17, -4.6 + i * 0.48]));
    for (const side of [-1, 1]) {
      hull.push(part(cyl(0.34, 0.34, 1.6, 8), 0x3a3b36, [side * 1.5, 3.3, -6.1], [Math.PI / 2, 0, 0]));
      hull.push(part(box(0.8, 0.55, 0.5), dark, [side * 1.55, 3.45, 4.9], [0.45, 0, 0]));
    }

    const turret = [];
    turret.push(part(cyl(2.25, 3.05, 1.9, 10), olive, [0, 0.95, -0.4], [0, 0.31, 0], [1, 1, 1.18]));
    turret.push(part(cyl(2.0, 2.25, 0.35, 10), dark, [0, 2.05, -0.4], [0, 0.31, 0], [1, 1, 1.18]));
    turret.push(part(box(2.3, 1.35, 1.3), dark, [0, 0.95, 2.5]));
    turret.push(part(cyl(0.43, 0.5, 6.2, 12), steel, [0, 1.05, 5.7], [Math.PI / 2, 0, 0]));
    turret.push(part(cyl(0.68, 0.68, 1.3, 12), dark, [0, 1.05, 6.3], [Math.PI / 2, 0, 0]));
    turret.push(part(cyl(0.64, 0.64, 1.0, 10), dark, [0, 1.05, 9.0], [Math.PI / 2, 0, 0]));
    turret.push(part(cyl(0.3, 0.3, 1.04, 10), 0x08090a, [0, 1.05, 9.02], [Math.PI / 2, 0, 0]));
    turret.push(part(cyl(0.85, 0.95, 0.55, 12), dark, [-0.95, 2.4, -0.9]));
    turret.push(part(cyl(0.68, 0.68, 0.2, 12), steel, [-0.95, 2.72, -0.9]));
    turret.push(part(cyl(0.07, 0.07, 4.2, 5), rubber, [1.5, 4.1, -1.9], [-0.18, 0, -0.06]));
    turret.push(part(box(3.3, 0.9, 1.3), olive, [0, 1.0, -3.6]));
    turret.push(part(box(1.3, 0.14, 1.7), sand, [1.05, 2.27, 0.2]));
    for (const side of [-1, 1]) turret.push(part(box(0.12, 0.55, 2.4), sand, [side * 2.65, 0.9, -0.4], [0, side * 0.08, side * -0.33]));

    const lights = [];
    for (const side of [-1, 1]) lights.push(part(ball(0.3, 8, 6), 0xffffff, [side * 1.55, 3.5, 5.25], [0, 0, 0], [1, 0.8, 0.6]));
    return { hull: merge(hull), turret: merge(turret), lights: merge(lights) };
  });
}

export const TANK_SCALE = 1.12;

/** Origin is at the vehicle's centre so it can be carried and spun; `halfHeight` sits it on the ground. */
export function makeTank() {
  const g = tankGeometry();
  const group = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = -2.7;
  const hull = new THREE.Mesh(g.hull, armour());
  const turret = new THREE.Mesh(g.turret, armour());
  turret.position.set(0, 3.9, -0.3);
  const lights = new THREE.Mesh(g.lights, lamp('tank', 0xffe9a0, 4));
  hull.castShadow = turret.castShadow = true;
  hull.receiveShadow = turret.receiveShadow = true;
  body.add(hull, turret, lights);
  group.add(body);
  group.scale.setScalar(TANK_SCALE);
  return { group, turret, halfHeight: 2.7 * TANK_SCALE, muzzle: new THREE.Vector3(0, 1.05, 10) };
}

// ---- helicopter --------------------------------------------------------------------------------------
function heliGeometry() {
  return once('heli', () => {
    const body = [];
    const slate = 0x55616f, dark = 0x343c46, black = 0x121417, orange = 0xff8a24, steel = 0x8d949c;
    const outline = [[0.01, -4.6], [1.0, -4.2], [1.75, -2.4], [2.25, 0.2], [2.2, 2.2], [1.7, 4.2], [0.95, 5.5], [0.01, 6.1]]
      .map(([r, y]) => new THREE.Vector2(r, y));
    body.push(part(new THREE.LatheGeometry(outline, 16), slate, [0, 0, 0], [Math.PI / 2, 0, 0], [0.92, 1, 1.08]));
    body.push(part(box(3.0, 1.4, 4.6), dark, [0, 2.15, -0.6]));
    body.push(part(cyl(0.72, 0.9, 4.2, 10), dark, [0, 2.5, -0.9], [Math.PI / 2, 0, 0]));
    for (const side of [-1, 1]) body.push(part(cyl(0.42, 0.5, 1.2, 10), black, [side * 1.25, 2.45, -2.9], [Math.PI / 2, 0, 0]));
    body.push(part(cyl(0.36, 0.95, 8.2, 10), slate, [0, 0.55, -8.1], [Math.PI / 2 - 0.06, 0, 0]));
    body.push(part(box(0.24, 3.3, 1.5), dark, [0, 2.0, -12.0], [-0.45, 0, 0]));
    body.push(part(box(0.3, 0.6, 1.5), orange, [0, 3.6, -12.78], [-0.45, 0, 0]));
    body.push(part(box(4.4, 0.2, 1.1), dark, [0, 0.8, -10.3]));
    body.push(part(box(8.4, 0.3, 1.5), dark, [0, -0.35, -0.6]));
    for (const side of [-1, 1]) {
      body.push(part(cyl(0.68, 0.68, 3.0, 12), steel, [side * 3.5, -1.0, -0.4], [Math.PI / 2, 0, 0]));
      body.push(part(cyl(0.55, 0.55, 0.3, 12), 0xd8352b, [side * 3.5, -1.0, 1.2], [Math.PI / 2, 0, 0]));
      body.push(part(cyl(0.18, 0.18, 8.2, 8), black, [side * 2.0, -3.1, 0.4], [Math.PI / 2, 0, 0]));
      for (const z of [-1.8, 2.2]) body.push(part(cyl(0.15, 0.15, 2.0, 6), black, [side * 1.55, -2.25, z], [0, 0, side * 0.55]));
      body.push(part(box(0.1, 0.62, 5.2), orange, [side * 2.06, -0.2, -0.2]));
    }
    body.push(part(cyl(0.22, 0.22, 2.0, 8), steel, [0, 3.6, 0]));
    body.push(part(cyl(0.6, 0.6, 0.35, 10), black, [0, 4.55, 0]));
    body.push(part(ball(0.6, 10, 8), black, [0, -1.7, 4.4]));
    body.push(part(cyl(0.16, 0.16, 2.4, 6), black, [0, -1.75, 5.5], [Math.PI / 2, 0, 0]));

    const glass = [];
    glass.push(part(ball(1.75, 18, 12), 0x0e2b45, [0, 0.72, 3.45], [0.16, 0, 0], [0.94, 0.82, 1.38]));

    const rotor = [];
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      rotor.push(part(box(0.75, 0.09, 9.4), black, [Math.sin(a) * 5.0, 0, Math.cos(a) * 5.0], [0, a, 0]));
      rotor.push(part(box(0.77, 0.1, 1.0), 0xffc423, [Math.sin(a) * 9.2, 0, Math.cos(a) * 9.2], [0, a, 0]));
    }
    const tail = [];
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3;
      tail.push(part(box(0.08, 2.0, 0.34), black, [0, Math.cos(a) * 1.0, Math.sin(a) * 1.0], [a, 0, 0]));
    }
    const red = merge([part(ball(0.3, 8, 6), 0xffffff, [-4.4, -0.35, -0.6])]);
    const green = merge([part(ball(0.3, 8, 6), 0xffffff, [4.4, -0.35, -0.6])]);
    const beacon = merge([part(ball(0.34, 8, 6), 0xffffff, [0, 3.05, -3.0])]);
    return { body: merge(body), glass: merge(glass), rotor: merge(rotor), tail: merge(tail), red, green, beacon };
  });
}

export function makeHelicopter() {
  const g = heliGeometry();
  const glassMat = once('mat-glass', () => new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.08, metalness: 0.85, emissive: 0x16466e, emissiveIntensity: 0.45,
  }));
  const blur = once('mat-blur', () => new THREE.MeshBasicMaterial({ color: 0xbfd4ff, transparent: true, opacity: 0.09, depthWrite: false, side: THREE.DoubleSide }));
  const disc = once('geo-disc', () => new THREE.CircleGeometry(9.8, 32).rotateX(-Math.PI / 2));
  const group = new THREE.Group();
  const body = new THREE.Mesh(g.body, armour());
  body.castShadow = true;
  const glass = new THREE.Mesh(g.glass, glassMat);
  const rotor = new THREE.Mesh(g.rotor, armour());
  rotor.position.y = 4.7;
  const blade = new THREE.Mesh(disc, blur);
  blade.position.y = 4.72;
  const tail = new THREE.Mesh(g.tail, armour());
  tail.position.set(0.45, 1.9, -12.1);
  const beacon = new THREE.Mesh(g.beacon, lamp('beacon', 0xffffff, 6));
  group.add(
    body, glass, rotor, blade, tail, beacon,
    new THREE.Mesh(g.red, lamp('red', 0xff2020, 5)),
    new THREE.Mesh(g.green, lamp('green', 0x20ff50, 4)),
  );
  return { group, rotor, tail, beacon, halfHeight: 3.3 };
}

// ---- pickups -----------------------------------------------------------------------------------------
export const PICKUP_COLORS = { bone: 0xff8a7a, fish: 0x48c8ff, catnip: 0x74ff62, toy: 0xff7ac0 };

function pickupGeometry(type) {
  return once(`pickup-${type}`, () => {
    const parts = [];
    if (type === 'bone') {
      const cream = 0xfff0cf, shade = 0xf2d9a6;
      parts.push(part(cyl(0.85, 0.85, 4.6, 14), cream, [0, 0, 0], [0, 0, Math.PI / 2]));
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) parts.push(part(ball(1.28, 16, 12), cream, [sx * 2.55, sy * 0.92, 0]));
        parts.push(part(ball(0.95, 12, 8), shade, [sx * 2.2, 0, 0]));
      }
    } else if (type === 'fish') {
      const outline = [[0.02, -2.6], [0.55, -2.1], [1.25, -0.9], [1.6, 0.5], [1.4, 1.9], [0.8, 2.9], [0.02, 3.3]].map(([r, y]) => new THREE.Vector2(r, y));
      parts.push(part(new THREE.LatheGeometry(outline, 18), 0x2fa8ea, [0, 0, 0], [0, 0, -Math.PI / 2], [1, 1, 0.55]));
      parts.push(part(new THREE.LatheGeometry(outline, 18), 0xcdf2ff, [0.1, -0.34, 0], [0, 0, -Math.PI / 2], [0.74, 0.9, 0.57]));
      const tail = new THREE.Shape();
      tail.moveTo(0, 0); tail.quadraticCurveTo(-1.0, 1.6, -2.1, 1.85); tail.quadraticCurveTo(-1.35, 0, -2.1, -1.85);
      tail.quadraticCurveTo(-1.0, -1.6, 0, 0);
      parts.push(part(new THREE.ExtrudeGeometry(tail, { depth: 0.3, bevelEnabled: false }), 0x147bd1, [-2.2, 0, -0.15]));
      const fin = new THREE.Shape();
      fin.moveTo(-1.2, 0); fin.quadraticCurveTo(-0.6, 1.5, 0.9, 1.35); fin.lineTo(1.2, 0); fin.closePath();
      parts.push(part(new THREE.ExtrudeGeometry(fin, { depth: 0.22, bevelEnabled: false }), 0x147bd1, [-0.1, 1.25, -0.11]));
      for (const side of [-1, 1]) {
        parts.push(part(ball(0.44, 10, 8), 0xffffff, [2.0, 0.35, side * 0.6]));
        parts.push(part(ball(0.23, 8, 6), 0x0a0a12, [2.14, 0.37, side * 0.94]));
      }
    } else if (type === 'toy') {
      // a rattle leaning on a red ball
      parts.push(part(ball(1.7, 20, 14), 0xe83038, [1.1, -0.9, 0]));
      parts.push(part(new THREE.TorusGeometry(1.72, 0.2, 8, 28), 0xffffff, [1.1, -0.9, 0], [0, 0.6, 0]));
      parts.push(part(cyl(0.3, 0.3, 3.6, 12), 0xfff0c0, [-0.6, 0.9, 0.9], [0, 0, 0.7]));
      parts.push(part(ball(1.25, 18, 12), 0x54c8f0, [-1.9, 2.3, 0.9]));
      parts.push(part(new THREE.TorusGeometry(1.28, 0.2, 8, 24), 0xffd23c, [-1.9, 2.3, 0.9], [Math.PI / 2, 0.7, 0]));
      parts.push(part(new THREE.TorusGeometry(0.75, 0.28, 8, 18), 0xff6fb0, [0.95, -0.95, 1.7]));
    } else {
      const leaf = new THREE.Shape();
      leaf.moveTo(0, 0);
      leaf.bezierCurveTo(0.5, 0.35, 1.5, 0.95, 1.05, 2.0);
      leaf.quadraticCurveTo(0.45, 2.5, 0, 3.2);
      leaf.quadraticCurveTo(-0.45, 2.5, -1.05, 2.0);
      leaf.bezierCurveTo(-1.5, 0.95, -0.5, 0.35, 0, 0);
      const leafGeo = () => new THREE.ExtrudeGeometry(leaf, { depth: 0.12, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 1, curveSegments: 5 });
      const greens = [0x5cd23f, 0x3fae2e, 0x7be85a];
      for (let tier = 0; tier < 3; tier++) {
        const n = 4 - (tier === 2 ? 1 : 0);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + tier * 0.8;
          const g = leafGeo();
          g.rotateX(1.15 - tier * 0.32);
          parts.push(part(g, greens[(i + tier) % 3], [0, -1.9 + tier * 1.3, 0], [0, a, 0], [1 - tier * 0.16, 1 - tier * 0.16, 1]));
        }
      }
      parts.push(part(cyl(0.18, 0.28, 4.6, 7), 0x3c8c2a, [0, 0, 0]));
      for (let i = 0; i < 11; i++) {
        const a = i * 2.4;
        const r = 0.42 * (1 - i / 14);
        parts.push(part(ball(0.34 - i * 0.012, 8, 6), i % 2 ? 0xc48bff : 0xa45cf0, [Math.cos(a) * r, 1.9 + i * 0.17, Math.sin(a) * r]));
      }
    }
    return merge(parts);
  });
}

function canvasTexture(w, h, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const columnTexture = () => once('tex-column', () => canvasTexture(8, 128, (g, w, h) => {
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.65, 'rgba(255,255,255,0.28)');
  grad.addColorStop(1, 'rgba(255,255,255,0.75)');
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
}));

const ringTexture = () => once('tex-ring', () => canvasTexture(256, 256, (g, w) => {
  const c = w / 2;
  const grad = g.createRadialGradient(c, c, 0, c, c, c);
  grad.addColorStop(0, 'rgba(255,255,255,0.03)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.10)');
  grad.addColorStop(0.83, 'rgba(255,255,255,0.28)');
  grad.addColorStop(0.9, 'rgba(255,255,255,1)');
  grad.addColorStop(0.95, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, w, w);
}));

const lineTexture = () => once('tex-line', () => canvasTexture(128, 512, (g, w, h) => {
  // v = 0 (bottom of the canvas) is the attacker's end.
  const fade = g.createLinearGradient(0, h, 0, 0);
  fade.addColorStop(0, 'rgba(255,255,255,0.45)');
  fade.addColorStop(0.75, 'rgba(255,255,255,0.22)');
  fade.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = fade;
  g.fillRect(0, 0, w, h);
  g.fillRect(0, 0, 7, h);
  g.fillRect(w - 7, 0, 7, h);
  g.strokeStyle = 'rgba(255,255,255,0.8)';
  g.lineWidth = 13;
  for (let y = h - 70; y > 60; y -= 92) {
    g.globalAlpha = 0.25 + 0.6 * (y / h);
    g.beginPath();
    g.moveTo(22, y + 26);
    g.lineTo(w / 2, y - 14);
    g.lineTo(w - 22, y + 26);
    g.stroke();
  }
}));

const glowMaterial = (key, color, map, opacity) => once(`glow-${key}`, () => new THREE.MeshBasicMaterial({
  color, map, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending,
  side: THREE.DoubleSide, fog: false,
}));

export function makePickup(type) {
  const color = PICKUP_COLORS[type];
  const group = new THREE.Group();
  const mat = once(`mat-pickup-${type}`, () => new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.42, metalness: 0.05,
    emissive: color, emissiveIntensity: type === 'bone' ? 0.16 : 0.26,
  }));
  const item = new THREE.Mesh(pickupGeometry(type), mat);
  item.scale.setScalar(type === 'bone' ? 1.2 : 1.25);
  item.castShadow = true;
  const ringGeo = once('geo-ground', () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
  const ring = new THREE.Mesh(ringGeo, glowMaterial(`ring-${type}`, color, ringTexture(), 0.95));
  ring.scale.set(15, 1, 15);
  const columnGeo = once('geo-column', () => new THREE.CylinderGeometry(3.4, 4.6, 1, 20, 1, true).translate(0, 0.5, 0));
  const column = new THREE.Mesh(columnGeo, glowMaterial(`column-${type}`, color, columnTexture(), 0.4));
  column.scale.set(1, 34, 1);
  const chute = new THREE.Group();
  const canopy = new THREE.Mesh(
    once('geo-canopy', () => new THREE.SphereGeometry(5, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.42)),
    once(`mat-canopy-${type}`, () => new THREE.MeshStandardMaterial({ color, roughness: 0.8, side: THREE.DoubleSide, emissive: color, emissiveIntensity: 0.25 })),
  );
  canopy.position.y = 7;
  const cordGeo = once('geo-cords', () => {
    const pts = [];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      pts.push(Math.cos(a) * 4.8, 8.3, Math.sin(a) * 4.8, 0, 1.5, 0);
    }
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  });
  chute.add(canopy, new THREE.LineSegments(cordGeo, once('mat-cords', () => new THREE.LineBasicMaterial({ color: 0xdddddd }))));
  group.add(item, ring, column, chute);
  return { group, item, ring, column, chute };
}

/** Kyla's big red recliner, seat about 5 units up. */
export function makeCouch() {
  const geo = once('geo-couch', () => {
    const red = 0xa81c26, lit = 0xc42a32, dark = 0x6c1018;
    const soft = (w, h, d, r = 0.7) => {
      const s = new THREE.Shape();
      const x = w / 2 - r, y = h / 2 - r;
      s.absarc(x, y, r, 0, Math.PI / 2); s.absarc(-x, y, r, Math.PI / 2, Math.PI);
      s.absarc(-x, -y, r, Math.PI, Math.PI * 1.5); s.absarc(x, -y, r, Math.PI * 1.5, Math.PI * 2);
      return new THREE.ExtrudeGeometry(s, { depth: d - 0.8, bevelEnabled: true, bevelSize: 0.4, bevelThickness: 0.4, bevelSegments: 2, curveSegments: 5 }).translate(0, 0, -(d - 0.8) / 2);
    };
    const parts = [
      part(soft(18, 3.4, 12), dark, [0, 1.8, 0]),
      part(soft(8.2, 2.4, 11), lit, [-4.2, 4.1, 0.8]), part(soft(8.2, 2.4, 11), lit, [4.2, 4.1, 0.8]),
      part(soft(8.6, 11, 3), red, [-4.4, 9, -5.6], [-0.18, 0, 0]), part(soft(8.6, 11, 3), red, [4.4, 9, -5.6], [-0.18, 0, 0]),
      part(soft(3, 6.4, 12.5), red, [-10, 3.6, 0]), part(soft(3, 6.4, 12.5), red, [10, 3.6, 0]),
      part(soft(16, 1.6, 6), lit, [0, 3.2, 9], [0.18, 0, 0]),
    ];
    return merge(parts);
  });
  const mesh = new THREE.Mesh(geo, once('mat-couch', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, emissive: 0x300408 })));
  mesh.castShadow = true;
  return mesh;
}

// ---- telegraphs --------------------------------------------------------------------------------------
export function makeMark(kind) {
  const geo = kind === 'ring'
    ? once('geo-mark-ring', () => new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2))
    // Anchored at the attacker: the plane extends toward +Z from the origin.
    : once('geo-mark-line', () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).rotateY(Math.PI).translate(0, 0, 0.5));
  const mat = new THREE.MeshBasicMaterial({
    map: kind === 'ring' ? ringTexture() : lineTexture(), transparent: true, opacity: 0.8, depthWrite: false,
    blending: THREE.AdditiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -4,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 3;
  mesh.visible = false;
  return mesh;
}
