// Thrown and fired things. Geometry and materials are built once; every call returns a light new Object3D
// that animates itself (no update needed) and points along +Z, so lookAt() aims it.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeRng } from './textures.js';
import { fxMaterial, VERT_HEAD, VERT_TAIL, FRAG_HEAD, FRAG_TAIL } from './gpu.js';
import { FLARE_VERT, FLARE_FRAG } from './beams.js';

const BUBBLE_VERT = /* glsl */`
${VERT_HEAD}
uniform float uTime;
varying vec3 vN;
varying vec3 vV;
void main() {
  vec3 p = position * (1.0 + 0.055 * sin(uTime * 9.0 + position.y * 2.3) + 0.05 * sin(uTime * 7.0 + position.x * 2.7));
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  vN = normalMatrix * normal;
  vV = -mvPosition.xyz;
  ${VERT_TAIL}
}`;

const BUBBLE_FRAG = /* glsl */`
${FRAG_HEAD}
uniform float uTime;
varying vec3 vN;
varying vec3 vV;
void main() {
  vec3 n = normalize(vN), v = normalize(vV);
  float ndv = clamp(dot(n, v), 0.0, 1.0);
  float fres = pow(1.0 - ndv, 1.7);
  vec3 film = 0.5 + 0.5 * cos(6.2831853 * (fres * 1.3 + n.y * 0.4 + uTime * 0.35 + vec3(0.0, 0.33, 0.67)));
  vec3 base = vec3(0.1, 0.48, 0.95);
  float spec = pow(max(0.0, dot(reflect(-v, n), normalize(vec3(-0.45, 0.65, 0.6)))), 34.0);
  float spec2 = pow(max(0.0, dot(reflect(-v, n), normalize(vec3(0.55, -0.55, 0.6)))), 70.0);
  vec3 col = mix(base, film, 0.6) * (0.3 + fres * 1.0) + vec3(spec * 1.8 + spec2 * 1.0);
  float a = clamp(0.28 + fres * 0.95 + spec + spec2, 0.0, 1.0);
  float add = 0.07 * (1.0 - spec);
  ${FRAG_TAIL}
}`;

const FLAME_VERT = /* glsl */`
${VERT_HEAD}
uniform float uTime;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vV;
void main() {
  vec3 p = position;
  float tail = clamp(-p.z / 3.0, 0.0, 1.0);
  p.z *= 1.0 + 0.22 * sin(uTime * 53.0) + 0.14 * sin(uTime * 91.0 + p.x * 9.0);
  p.xy *= 1.0 + 0.18 * sin(uTime * 37.0 + p.z * 5.0) * tail;
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  vUv = vec2(tail, 0.0);
  vN = normalMatrix * normal;
  vV = -mvPosition.xyz;
  ${VERT_TAIL}
}`;

const FLAME_FRAG = /* glsl */`
${FRAG_HEAD}
uniform vec3 uColor;
uniform float uTime;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vV;
void main() {
  float ndv = abs(dot(normalize(vN), normalize(vV)));
  float a = clamp(ndv * ndv * (1.0 - vUv.x) * 1.4, 0.0, 1.0);
  if (a < 0.004) discard;
  vec3 col = mix(vec3(4.0, 3.4, 2.2), uColor, smoothstep(0.0, 0.55, vUv.x));
  float add = 0.85;
  ${FRAG_TAIL}
}`;

/** Recompute an object's spin from the shared clock whenever the scene graph is updated. */
function animate(object, time, fn) {
  const base = object.updateMatrixWorld;
  object.updateMatrixWorld = function (force) {
    fn(this, time.value);
    return base.call(this, force);
  };
  return object;
}

function lumpy(radius, detail, amount, seed, squash = 1) {
  const g = new THREE.IcosahedronGeometry(radius, detail);
  const pos = g.attributes.position;
  const r = makeRng(seed);
  const waves = Array.from({ length: 7 }, () => [r() * 2 - 1, r() * 2 - 1, r() * 2 - 1, 1.2 + r() * 2.8, r() * 6.3]);
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = v.clone().normalize();
    let d = 0;
    for (const [x, y, z, f, ph] of waves) d += Math.sin((n.x * x + n.y * y + n.z * z) * f * 2.4 + ph);
    v.multiplyScalar(1 + (d / waves.length) * amount * 2);
    v.y *= squash;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

/** Thin curved strands radiating from a ball: fur for hairballs and dust bunnies. */
function fuzz(count, radius, length, thickness, seed, colors) {
  const r = makeRng(seed);
  const parts = [];
  const dir = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const g = new THREE.ConeGeometry(thickness * (0.6 + r() * 0.8), length * (0.55 + r() * 0.9), 3, 3, true);
    const h = g.parameters.height;
    g.translate(0, h / 2, 0);
    const pos = g.attributes.position;
    const bendX = (r() - 0.5) * 1.5, bendZ = (r() - 0.5) * 1.5;
    for (let k = 0; k < pos.count; k++) {
      const t = pos.getY(k) / h;
      pos.setX(k, pos.getX(k) + bendX * t * t * h * 0.6);
      pos.setZ(k, pos.getZ(k) + bendZ * t * t * h * 0.6);
    }
    const u = r() * 2 - 1, a = r() * 6.2832, s = Math.sqrt(1 - u * u);
    dir.set(s * Math.cos(a), u, s * Math.sin(a));
    q.setFromUnitVectors(up, dir);
    g.applyQuaternion(q);
    g.translate(dir.x * radius * 0.82, dir.y * radius * 0.82, dir.z * radius * 0.82);
    c.set(colors[(r() * colors.length) | 0]);
    const col = new Float32Array(pos.count * 3);
    for (let k = 0; k < pos.count; k++) { col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    parts.push(g);
  }
  const merged = mergeGeometries(parts);
  for (const g of parts) g.dispose();
  return merged;
}

/** Merge placed copies [geometry, x, y, z, scale] into one, so a projectile costs as few draw calls as possible. */
function placed(entries) {
  const parts = entries.map(([g, x, y, z, s = 1]) => {
    const c = g.index ? g.toNonIndexed() : g.clone();
    c.scale(s, s, s);
    c.translate(x, y, z);
    return c;
  });
  const merged = mergeGeometries(parts);
  for (const c of parts) c.dispose();
  return merged;
}

/** Give a geometry one flat vertex colour. */
function tinted(g, hex) {
  const c = new THREE.Color(hex), n = g.attributes.position.count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/** Standard material with a coloured rim so small dark objects stay readable at night. */
function rimMaterial(params, rimColor, power = 2.2) {
  const m = new THREE.MeshStandardMaterial(params);
  const rim = new THREE.Color(rimColor);
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uRim = { value: rim };
    shader.fragmentShader = `uniform vec3 uRim;\n${shader.fragmentShader}`.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      totalEmissiveRadiance += uRim * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), ${power.toFixed(2)});`,
    );
  };
  m.customProgramCacheKey = () => `fxrim${power.toFixed(2)}`;
  return m;
}

export function createProjectiles(shared, textures, particles, Q = 1) {
  const owned = [];
  const keep = (x) => { owned.push(x); return x; };
  const protos = new Map();
  const quad = keep(new THREE.PlaneGeometry(1, 1));
  const up = new THREE.Vector3(0.4, 1, 0.25).normalize();

  const glowSprite = (color, mult, size, alpha) => {
    const c = new THREE.Color(color).multiplyScalar(mult);
    const material = keep(fxMaterial({
      uniforms: {
        uMap: { value: textures.glow }, uColor: { value: c }, uAlpha: { value: alpha },
        uSize: { value: size }, uRot: { value: 0 }, uPull: { value: 0 }, uCell: { value: 0 },
      },
      vertexShader: FLARE_VERT, fragmentShader: FLARE_FRAG,
    }));
    return () => {
      const m = new THREE.Mesh(quad, material);
      m.renderOrder = 23;
      m.frustumCulled = false;
      return m;
    };
  };

  /** Leave something behind every `gap` metres of flight. `drop(x, y, z)` fills in one particle. */
  function wake(group, gap, drop) {
    const last = new THREE.Vector3(1e6, 0, 0);
    let stamp = -1;
    animate(group, shared.time, (o, t) => {
      if (t === stamp) return;
      stamp = t;
      const m = o.matrixWorld.elements, x = m[12], y = m[13], z = m[14];
      const d = Math.hypot(x - last.x, y - last.y, z - last.z);
      if (y < -500 || d > 40) { last.set(x, y, z); return; }
      if (d < gap / Q) return;
      const n = Math.min(4, Math.floor((d * Q) / gap));
      for (let i = 0; i < n; i++) { const k = (i + 1) / n; drop(last.x + (x - last.x) * k, last.y + (y - last.y) * k, last.z + (z - last.z) * k); }
      last.set(x, y, z);
    });
    return group;
  }
  const jig = (a) => (Math.random() - 0.5) * a;
  const cloud = (x, y, z, s0, s1, life, r, g, b, alpha, grav = -2) => {
    const p = particles.sprite();
    p.x = x + jig(s0); p.y = y + jig(s0); p.z = z + jig(s0); p.vx = jig(3); p.vy = jig(3); p.vz = jig(3);
    p.s0 = s0; p.s1 = s1; p.life = life; p.color(r, g, b); p.alpha = alpha; p.grav = grav; p.cell = (Math.random() * 4) | 0;
    p.erode = 0.7; p.fadeOut = 0.3; p.fadeIn = 0.05;
    return p;
  };
  const mote = (x, y, z, cell, size, life, r, g, b, spread = 2, vy = 2, grav = 0) => {
    const p = particles.sprite();
    p.x = x + jig(spread); p.y = y + jig(spread); p.z = z + jig(spread); p.vx = jig(6); p.vy = vy + jig(4); p.vz = jig(6);
    p.s0 = size; p.s1 = size * 0.45; p.life = life; p.color(r, g, b); p.cell = cell; p.add0 = p.add1 = 0.4; p.grav = grav; p.fadeOut = 0.5;
    if (cell === 4) { p.rot = jig(0.7); p.spin = jig(1); }
    particles.glow();
  };

  const solid = (geometry, material) => {
    const m = new THREE.Mesh(geometry, material);
    m.castShadow = true;
    return m;
  };

  const builders = {
    bubble() {
      const geo = keep(new THREE.SphereGeometry(1, 30, 22));
      const mat = keep(fxMaterial({ uniforms: { uTime: shared.time }, vertexShader: BUBBLE_VERT, fragmentShader: BUBBLE_FRAG }));
      const halo = glowSprite(0x7fd8ff, 0.6, 7.5, 0.28);
      const small = keep(placed([[geo, 2.6, 1.1, -0.8, 0.62], [geo, -2.1, -1.4, -1.6, 0.48], [geo, -1.2, 1.9, -2.6, 0.34]]));
      return () => {
        const g = new THREE.Group();
        const phase = Math.random() * 6.3;
        const main = new THREE.Mesh(geo, mat);
        main.scale.setScalar(2.3);
        main.renderOrder = 29;
        const buddies = new THREE.Mesh(small, mat);
        buddies.renderOrder = 29;
        animate(buddies, shared.time, (o, t) => o.rotation.set(0, 0, t * 2.4 + phase));
        g.add(halo(), main, buddies);
        return wake(g, 2.2, (x, y, z) => mote(x, y, z, Math.random() < 0.25 ? 1 : 0, 0.7 + Math.random() * 0.9, 0.7, 0.5, 1.1, 1.6, 4, 1, 14));
      };
    },

    /** Clawdius 2.0: the same bubble with a lamp and a gyroscope inside. */
    laserbubble() {
      const make = builders.bubble();
      const core = keep(new THREE.IcosahedronGeometry(0.85, 1)), hoop = keep(new THREE.TorusGeometry(1.45, 0.13, 6, 22));
      const hot = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.7, 3.2, 3.4) })), rim = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 1.7, 2.0) }));
      const halo = glowSprite(0x28f0ff, 1.1, 10, 0.4);
      return () => {
        const g = make(), ring = new THREE.Mesh(hoop, rim), phase = Math.random() * 6.3;
        ring.add(new THREE.Mesh(core, hot));
        animate(ring, shared.time, (o, t) => o.rotation.set(t * 7 + phase, t * 5, 0));
        g.add(ring, halo());
        return g;
      };
    },

    boulder() {
      const rock = keep(lumpy(3.1, 4, 0.2, 5)); // icosahedra are already unshared per face
      const pos = rock.attributes.position, nor = rock.attributes.normal;
      const col = new Float32Array(pos.count * 3);
      const stone = [new THREE.Color(0x77706f), new THREE.Color(0x8c7c6c), new THREE.Color(0x5e5858)];
      const snow = new THREE.Color(0xb4c6da), r = makeRng(9); // below pure white so sunlight does not bloom it out
      for (let i = 0; i < pos.count; i += 3) {
        const ny = (nor.getY(i) * up.y + nor.getX(i) * up.x + nor.getZ(i) * up.z);
        const c = ny > 0.55 + (r() - 0.5) * 0.3 ? snow : stone[(r() * 3) | 0];
        for (let k = 0; k < 3; k++) { col[(i + k) * 3] = c.r; col[(i + k) * 3 + 1] = c.g; col[(i + k) * 3 + 2] = c.b; }
      }
      rock.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const mat = keep(rimMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, emissive: 0x2e2a2f }, 0x3f6688, 2.0));
      const cluster = keep(placed([[rock, 0, 0, 0], [rock, 3.4, 0.6, -1.5, 0.22], [rock, -3, -1.4, -2.6, 0.16], [rock, 0.6, 2.8, -3.4, 0.11]]));
      const frost = glowSprite(0xbfe4ff, 0.55, 11.5, 0.2); // icy haze so the throw reads against a night sky
      return () => {
        const g = new THREE.Group();
        g.add(frost());
        const spin = solid(cluster, mat);
        const axis = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
        animate(spin, shared.time, (o, t) => o.quaternion.setFromAxisAngle(axis, t * 6));
        g.add(spin);
        return wake(g, 2.6, (x, y, z) => {
          cloud(x, y, z, 2.6, 5.5, 0.9, 0.5, 0.58, 0.68, 0.6, 4);
          particles.puff();
          if (Math.random() < 0.6) mote(x, y, z, 6, 1.3 + Math.random(), 1.1, 0.8, 1, 1.3, 5, 1, 7);
        });
      };
    },

    dustbomb() {
      const hair = fuzz(230, 1.9, 1.35, 0.1, 22, [0x8d8890, 0xaaa5ac, 0x6a6670, 0xc9c3c0]);
      const core = tinted(lumpy(1.9, 3, 0.16, 21), 0x77727c);
      const ball = keep(placed([[core, 0, 0, 0], [hair, 0, 0, 0]]));
      core.dispose();
      hair.dispose();
      const ballMat = keep(rimMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }, 0x544c62, 2));
      const lampGeo = new THREE.SphereGeometry(0.55, 10, 8);
      const lamps = keep(placed([[lampGeo, 0, 2.45, 0], [lampGeo, 0, -2.45, 0], [lampGeo, 2.45, 0, 0]]));
      lampGeo.dispose();
      const lampMat = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.2, 0.16) }));
      const halo = glowSprite(0xff3040, 1.1, 6, 0.6);
      return () => {
        const g = new THREE.Group();
        const spin = new THREE.Group();
        spin.add(solid(ball, ballMat), new THREE.Mesh(lamps, lampMat));
        const blink = halo();
        animate(spin, shared.time, (o, t) => o.rotation.set(t * 3.1, t * 4.3, 0));
        animate(blink, shared.time, (o, t) => o.scale.setScalar(Math.sin(t * 16) > 0 ? 1 : 0.001));
        g.add(spin, blink);
        return wake(g, 2.4, (x, y, z) => { cloud(x, y, z, 1.8, 4.6, 0.9, 0.3, 0.27, 0.29, 0.65); particles.puff(); });
      };
    },

    hairball() {
      const hair = fuzz(300, 1.8, 1.7, 0.085, 32, [0x0c0a10, 0x1b1622, 0x2b2232, 0x40324a, 0x0c0a10]);
      const core = tinted(lumpy(1.8, 3, 0.2, 31), 0x100c14);
      const ball = keep(placed([[core, 0, 0, 0], [hair, 0, 0, 0]]));
      core.dispose();
      hair.dispose();
      const hairMat = keep(rimMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide }, 0x7a48c0, 2.6));
      const halo = glowSprite(0x9a5cff, 0.8, 8.5, 0.3);
      return () => {
        const g = new THREE.Group();
        const spin = solid(ball, hairMat);
        animate(spin, shared.time, (o, t) => o.rotation.set(t * 7.5, t * 2.2, 0));
        g.add(halo(), spin);
        return wake(g, 2.2, (x, y, z) => {
          cloud(x, y, z, 1.7, 3.6, 0.6, 0.1, 0.06, 0.16, 0.7); particles.puff();
          mote(x, y, z, 0, 0.8, 0.5, 0.75, 0.35, 1.6, 3);
        });
      };
    },

    /** Atreyu's toy: a soft white disc with red stitching and a red rim. */
    baseball() {
      const parts = [
        tinted(new THREE.CylinderGeometry(3.6, 3.6, 0.7, 36), 0xf6f1e6),
        tinted(new THREE.TorusGeometry(3.6, 0.42, 10, 40).rotateX(Math.PI / 2), 0xd8242c),
      ];
      for (const side of [-1, 1]) {
        for (let i = -4; i <= 4; i++) {
          const a = i * 0.17;
          const x = side * (5.4 - Math.cos(a) * 3.9), z = Math.sin(a) * 3.9;
          parts.push(tinted(new THREE.BoxGeometry(0.75, 0.86, 0.2).rotateY(side * (a + (i % 2 ? 0.4 : -0.4))).translate(x, 0, z), 0xd8242c));
        }
      }
      const geo = keep(placed(parts.map((g) => [g, 0, 0, 0])));
      for (const g of parts) g.dispose();
      const mat = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, emissive: 0x403030 }));
      const halo = glowSprite(0xff5048, 0.9, 11, 0.35);
      return () => {
        const g = new THREE.Group();
        const spin = solid(geo, mat);
        animate(spin, shared.time, (o, t) => o.rotation.set(0.35, t * 16, 0));
        g.add(halo(), spin);
        return wake(g, 2.6, (x, y, z) => mote(x, y, z, Math.random() < 0.3 ? 1 : 0, 1.3, 0.5, 1.5, 0.35, 0.3, 4));
      };
    },

    heart() {
      const halo = glowSprite(0xff4fa0, 0.7, 11, 0.3);
      const c = document.createElement('canvas');
      c.width = c.height = 256;
      const x = c.getContext('2d');
      x.scale(2, 2);
      const path = (s) => {
        x.beginPath();
        x.moveTo(64, 64 + 46 * s);
        x.bezierCurveTo(64 - 78 * s, 64 - 4 * s, 64 - 44 * s, 64 - 62 * s, 64, 64 - 22 * s);
        x.bezierCurveTo(64 + 44 * s, 64 - 62 * s, 64 + 78 * s, 64 - 4 * s, 64, 64 + 46 * s);
      };
      path(1); x.fillStyle = '#ffffff'; x.fill();
      path(0.84); {
        const gr = x.createRadialGradient(48, 42, 4, 64, 62, 60);
        gr.addColorStop(0, '#ff9ccb'); gr.addColorStop(0.45, '#ff4fa0'); gr.addColorStop(1, '#c81468');
        x.fillStyle = gr; x.fill();
      }
      x.beginPath(); x.ellipse(44, 44, 9, 6, -0.7, 0, 7); x.fillStyle = '#ffd0e6'; x.fill();
      const tex = keep(new THREE.CanvasTexture(c));
      tex.colorSpace = THREE.SRGBColorSpace;
      const mat = keep(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }));
      return () => {
        const s = new THREE.Sprite(mat);
        const phase = Math.random() * 6.3;
        animate(s, shared.time, (o, t) => { const k = 5.6 + Math.abs(Math.sin(t * 7 + phase)) * 1.1; o.scale.set(k, k, 1); });
        const g = new THREE.Group();
        g.add(halo(), s);
        return wake(g, 2.8, (x, y, z) => {
          if (Math.random() < 0.55) mote(x, y, z, 4, 1.4 + Math.random() * 1.2, 0.9, 1.25, 0.25, 0.62, 4, 3, -4);
          else mote(x, y, z, 1, 1.6, 0.5, 1.6, 0.9, 1.3, 5, 1);
        });
      };
    },

    shell() {
      const profile = [[0, -1.6], [0.56, -1.6], [0.6, -1.45], [0.5, -1.38], [0.56, -1.25], [0.56, 0.45], [0.53, 0.52], [0.52, 0.66], [0.4, 1.25], [0.2, 1.7], [0, 1.9]]
        .map(([x, y]) => new THREE.Vector2(x, y));
      const body = keep(new THREE.LatheGeometry(profile, 18));
      body.rotateX(Math.PI / 2);
      const col = new Float32Array(body.attributes.position.count * 3);
      const brass = new THREE.Color(0xd9a441), steel = new THREE.Color(0x3f4650), band = new THREE.Color(0xb5522a);
      for (let i = 0; i < body.attributes.position.count; i++) {
        const z = body.attributes.position.getZ(i);
        const c = z < 0.5 ? brass : z < 0.64 ? band : steel;
        col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      }
      body.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const mat = keep(rimMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.55, emissive: 0x2a1604 }, 0x664422));
      const tracerGeo = keep(new THREE.ConeGeometry(0.42, 3.4, 10, 6, true));
      tracerGeo.rotateX(-Math.PI / 2);
      tracerGeo.translate(0, 0, -1.7);
      const tracerMat = keep(fxMaterial({
        uniforms: { uTime: shared.time, uColor: { value: new THREE.Color(3.2, 1.1, 0.12) } },
        vertexShader: FLAME_VERT, fragmentShader: FLAME_FRAG,
      }));
      const halo = glowSprite(0xffa030, 1.2, 3.2, 0.7);
      return () => {
        const g = new THREE.Group();
        const inner = new THREE.Group();
        inner.scale.setScalar(1.55);
        const tracer = new THREE.Mesh(tracerGeo, tracerMat);
        tracer.position.z = -1.5;
        tracer.renderOrder = 23;
        const h = halo();
        h.position.z = -1.8;
        inner.add(solid(body, mat), tracer, h);
        g.add(inner);
        return g;
      };
    },

    missile() {
      const paint = (geo, hex) => {
        const c = new THREE.Color(hex), n = geo.attributes.position.count, col = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
        geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
        return geo;
      };
      const parts = [];
      const add = (geo, hex, x = 0, y = 0, z = 0) => { geo.translate(x, y, z); parts.push(paint(geo, hex)); };
      add(new THREE.CylinderGeometry(0.52, 0.52, 2.9, 16).rotateX(Math.PI / 2), 0xe8e6e0);
      add(new THREE.ConeGeometry(0.52, 1.15, 16).rotateX(Math.PI / 2), 0xe02a2a, 0, 0, 2.02);
      add(new THREE.CylinderGeometry(0.545, 0.545, 0.3, 16).rotateX(Math.PI / 2), 0xe02a2a, 0, 0, 0.55);
      add(new THREE.CylinderGeometry(0.36, 0.45, 0.35, 12).rotateX(Math.PI / 2), 0x2a2c32, 0, 0, -1.62);
      for (let i = 0; i < 4; i++) {
        const fin = new THREE.BoxGeometry(0.1, 0.95, 0.85);
        const p = fin.attributes.position;
        for (let k = 0; k < p.count; k++) if (p.getY(k) > 0 && p.getZ(k) > 0) p.setZ(k, -0.1);
        fin.translate(0, 0.86, -1.05);
        fin.rotateZ((i * Math.PI) / 2);
        fin.computeVertexNormals();
        parts.push(paint(fin, 0x3b4250));
      }
      const body = keep(mergeGeometries(parts));
      for (const p of parts) p.dispose();
      const mat = keep(rimMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.25, emissive: 0x161410 }, 0x555a70));
      const flameGeo = keep(new THREE.ConeGeometry(0.5, 3.1, 14, 8, true));
      flameGeo.rotateX(-Math.PI / 2);
      flameGeo.translate(0, 0, -1.55);
      const flameMat = keep(fxMaterial({
        uniforms: { uTime: shared.time, uColor: { value: new THREE.Color(3.4, 0.85, 0.08) } },
        vertexShader: FLAME_VERT, fragmentShader: FLAME_FRAG,
      }));
      const halo = glowSprite(0xff8a20, 1.25, 3.6, 0.7);
      return () => {
        const g = new THREE.Group();
        const spin = new THREE.Group();
        spin.add(solid(body, mat));
        animate(spin, shared.time, (o, t) => o.rotation.set(0, 0, t * 5));
        const flame = new THREE.Mesh(flameGeo, flameMat);
        flame.position.z = -1.75;
        flame.renderOrder = 23;
        const h = halo();
        h.position.z = -2.3;
        const inner = new THREE.Group();
        inner.scale.setScalar(1.4);
        inner.add(spin, flame, h);
        g.add(inner);
        return wake(g, 1.7, (x, y, z) => {
          const p = cloud(x, y, z, 0.9, 3, 1, 0.3, 0.29, 0.3, 0.7);
          p.heat = 0.95; p.cool = 0.18;
          particles.puff();
        });
      };
    },

    /** The city's own ammunition: blue robot bolts, foam, snowballs, corks and walnuts. */
    bolt() {
      const geo = keep(new THREE.CapsuleGeometry(0.42, 3.4, 4, 10).rotateX(Math.PI / 2));
      const mat = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 2.6, 4.2) }));
      const halo = glowSprite(0x38b0ff, 1.5, 7, 0.75);
      return () => {
        const g = new THREE.Group();
        g.add(new THREE.Mesh(geo, mat), halo());
        return wake(g, 3, (x, y, z) => mote(x, y, z, 0, 1, 0.25, 0.3, 0.9, 1.8, 1));
      };
    },
    foam: () => lump(0xffffff, 0x9fc4dc, 1.7, 0.24, 41, (x, y, z) => mote(x, y, z, 1, 0.9, 0.5, 1, 1.1, 1.2, 3, 1, 12)),
    snowball: () => lump(0xe4f0fb, 0x7fb0dc, 1.9, 0.1, 42, (x, y, z) => { cloud(x, y, z, 1, 3, 0.6, 0.7, 0.78, 0.88, 0.5, 6); particles.puff(); }),
    walnut: () => lump(0x8a5a30, 0xb07a3c, 1.7, 0.17, 43, (x, y, z) => { cloud(x, y, z, 0.8, 2, 0.4, 0.5, 0.42, 0.34, 0.4); particles.puff(); }),
    cork() {
      const parts = [
        tinted(new THREE.CylinderGeometry(1.15, 0.85, 2.6, 16).rotateX(Math.PI / 2), 0xd0a060),
        tinted(new THREE.CylinderGeometry(1.2, 1.12, 0.35, 16).rotateX(Math.PI / 2).translate(0, 0, 0.8), 0xb03028),
      ];
      const geo = keep(placed(parts.map((p) => [p, 0, 0, 0])));
      for (const p of parts) p.dispose();
      const mat = keep(rimMaterial({ vertexColors: true, roughness: 0.8, emissive: 0x201408 }, 0xffb060, 2.2));
      return () => {
        const g = new THREE.Group();
        const spin = solid(geo, mat);
        animate(spin, shared.time, (o, t) => o.rotation.set(t * 9, 0, 0));
        g.add(spin);
        return wake(g, 2.2, (x, y, z) => { cloud(x, y, z, 0.8, 2.2, 0.5, 0.8, 0.78, 0.74, 0.5); particles.puff(); });
      };
    },
  };

  function lump(color, rim, radius, rough, seed, trail) {
    const geo = keep(tinted(lumpy(radius, 4, rough, seed), color));
    const mat = keep(rimMaterial({ vertexColors: true, roughness: 0.85, emissive: 0x18202a }, rim, 2));
    return () => {
      const g = new THREE.Group();
      const spin = solid(geo, mat);
      animate(spin, shared.time, (o, t) => o.rotation.set(t * 6, t * 4, 0));
      g.add(spin);
      return wake(g, 2.2, trail);
    };
  }

  function make(type) {
    const key = builders[type] ? type : 'boulder';
    let proto = protos.get(key);
    if (!proto) { proto = builders[key](); protos.set(key, proto); }
    const object = proto();
    object.name = `projectile:${key}`;
    return object;
  }

  return {
    make,
    types: Object.keys(builders),
    dispose() {
      for (const x of owned) x.dispose();
      owned.length = 0;
      protos.clear();
    },
  };
}
