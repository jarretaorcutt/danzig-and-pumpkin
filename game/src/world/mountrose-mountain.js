// The mountain above the resort: the lie of the land, the runs down it, the forest, the lake far below on the other side,
// and tiny skiers who are always well out of the way.
import * as THREE from 'three';
import { Geo, makeCanvas, canvasTexture, rng, clamp } from './util.js';
import { GROUND_EXTENT } from './ground.js';
import { mountainRing, noiseTexture } from './sky.js';

export const FOOT = -126;            // north of this the ground starts to climb
const LAKE_Y = -58;
const E = GROUND_EXTENT;
const step01 = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const bump = (x, z, f, o) => Math.sin(x * f + o) * Math.cos(z * f * 1.13 - o * 1.7) + 0.5 * Math.sin((x + z) * f * 2.1 + o * 3) * Math.cos((x - z) * f * 1.9 - o);

/** Height of the land anywhere: flat village, ski hill to the north, wooded hills west and south, a long drop to the lake in the east. */
export function landHeight(x, z) {
  const s = FOOT - z;
  let h = 0;
  if (s > 0) {
    const side = (x + 40) / 520;
    h = 0.6 * (Math.sqrt(s * s + 22500) - 150) * (0.34 + 0.66 * Math.exp(-side * side));
    // the hill is only wild above the village: ridges, bowls, and a summit that leans west
    const wild = step01(230, 560, s);
    if (wild > 0) {
      h += wild * (30 * bump(x, z, 0.0125, 1.3) + 11 * bump(x, z, 0.033, 4.1));
      const px = (x + 70) / 150, pz = (z + 800) / 170;
      h += 120 * Math.exp(-px * px - pz * pz) + 58 * Math.exp(-(((x - 250) / 130) ** 2) - (((z + 720) / 130) ** 2)) + 70 * Math.exp(-(((x + 400) / 150) ** 2) - (((z + 700) / 160) ** 2));
      h *= 1 - 0.55 * step01(700, 900, s);
    }
  }
  const e = step01(350, 800, x + Math.max(0, z) * 0.12), w = step01(345, 760, -x), so = step01(345, 800, z) * (1 - e);
  if (e > 0) h = h * (1 - 0.55 * e) - 84 * e * (1 - 0.35 * step01(200, 700, s));
  if (w > 0) h += w * (52 + 20 * bump(x, z, 0.011, 2.2)) * (1 - 0.5 * step01(100, 400, s));
  if (so > 0) h += so * (40 + 18 * bump(x, z, 0.012, 5.2)) * (1 - 0.5 * w);
  return h;
}

/** The runs, from the village up. Every one ends at the same muddy car park, as they do. */
export const RUNS = [
  { name: 'main', width: 62, pts: [[0, -110], [-4, -240], [-26, -350], [26, -450], [-10, -570], [-60, -740]] },
  { name: 'park', width: 58, pts: [[150, -112], [156, -240], [176, -340], [120, -450], [150, -560], [60, -680], [-30, -750]] },
  { name: 'steep', width: 46, pts: [[-166, -112], [-178, -240], [-190, -340], [-140, -430], [-210, -540], [-150, -650], [-80, -745]] },
  { name: 'cut', width: 24, pts: [[-26, -350], [60, -390], [176, -360]] },
  { name: 'far', width: 34, pts: [[260, -330], [300, -460], [250, -600], [236, -700]] },
  { name: 'bowl', width: 40, pts: [[-330, -340], [-360, -470], [-330, -590], [-390, -690]] },
];

/** Metres to the nearest groomed run, measured from its edge (negative: on it). */
export function runDistance(x, z) {
  let best = 1e9;
  for (const r of RUNS) for (let i = 1; i < r.pts.length; i++) {
    const [ax, az] = r.pts[i - 1], [bx, bz] = r.pts[i], dx = bx - ax, dz = bz - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    const d = Math.hypot(x - ax - dx * t, z - az - dz * t) - r.width / 2;
    if (d < best) best = d;
  }
  return best;
}

/** Point `t` (0 bottom .. 1 top) of a run, smoothed. Writes x and z into `out`. */
export function runPoint(run, t, out) {
  const n = run.pts.length - 1, f = clamp(t, 0, 0.9999) * n, i = f | 0, u = f - i;
  const a = run.pts[Math.max(0, i - 1)], b = run.pts[i], c = run.pts[i + 1], d = run.pts[Math.min(n, i + 2)];
  const q = (k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u * u);
  out.x = q(0); out.z = q(1);
}

const MAP = 900;                     // the painted slope covers +-MAP

function slopeTextures(C) {
  const S = C.low ? 1024 : 2048, k = S / (MAP * 2), r = rng(63);
  const [cv, g] = makeCanvas(S, S), [lc, l] = makeCanvas(S / 2, S / 2);
  const X = (x) => (x + MAP) * k;
  g.fillStyle = '#c3d1ea';
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = r() < 0.5 ? 'rgba(222,232,250,0.35)' : 'rgba(142,162,204,0.2)';
    const s = (4 + r() * 26) * k;
    g.beginPath();
    g.ellipse(r() * S, r() * S, s, s * (0.3 + r() * 0.4), r() * 3, 0, 6.29);
    g.fill();
  }
  // shadow under the forest
  g.fillStyle = 'rgba(52,74,104,0.34)';
  for (let i = 0; i < (C.low ? 5000 : 11000); i++) {
    const x = (r() - 0.5) * MAP * 2, z = (r() - 0.5) * MAP * 2;
    if (Math.abs(x) < E + 4 && Math.abs(z) < E + 4) continue;
    if (!wooded(x, z)) continue;
    g.beginPath();
    g.arc(X(x), X(z), (4 + r() * 6) * k, 0, 6.29);
    g.fill();
  }
  l.fillStyle = '#000';
  l.fillRect(0, 0, S / 2, S / 2);
  const trace = (c, run, kk) => {
    const p = { x: 0, z: 0 };
    c.beginPath();
    for (let i = 0; i <= 60; i++) { runPoint(run, i / 60, p); c[i ? 'lineTo' : 'moveTo']((p.x + MAP) * kk, (p.z + MAP) * kk); }
    c.stroke();
  };
  for (const c of [g, l]) { c.lineCap = 'round'; c.lineJoin = 'round'; }
  for (const run of RUNS) {
    for (const [w, col] of [[run.width + 6, '#a9bbdc'], [run.width, '#dde8fb'], [run.width * 0.8, '#e8f0ff']]) { g.strokeStyle = col; g.lineWidth = w * k; trace(g, run, k); }
    // the groomer's passes, and wandering ski tracks over them
    g.save();
    for (let o = -run.width / 2 + 3; o < run.width / 2; o += 6) { g.strokeStyle = 'rgba(132,154,200,0.4)'; g.lineWidth = 1; g.save(); g.translate(o * k, 0); trace(g, run, k); g.restore(); }
    g.restore();
    if (C.night && run.name !== 'far' && run.name !== 'bowl') {
      for (const [w, a] of [[run.width * 1.9, 0.12], [run.width * 1.25, 0.24], [run.width * 0.7, 0.3]]) { l.strokeStyle = `rgba(208,224,255,${a})`; l.lineWidth = (w * k) / 2; trace(l, run, k / 2); }
    }
  }
  return { map: canvasTexture(cv, { aniso: 8 }), light: canvasTexture(lc, { aniso: 4 }) };
}

function wooded(x, z) {
  if (runDistance(x, z) < 4) return false;
  const h = landHeight(x, z);
  if (h < LAKE_Y + 8 || h > 300) return false;
  const n = bump(x, z, 0.021, 0.4) + 0.6 * bump(x, z, 0.05, 2.9);
  return n > (h > 200 ? 0.35 : h > 120 ? -0.25 : -0.75);
}

function land(C) {
  // finer where the eye rests: the face of the ski hill
  const line = (parts) => { const v = new Set(); for (const [a, b, s] of parts) for (let q = a; q <= b; q += s) v.add(q); return [...v].sort((p, q) => p - q); };
  const c = C.low ? 2 : 1;
  const xs = line([[-1700, -900, 100], [-900, -320, 20 * c], [-320, 320, 16 * c], [320, 900, 20 * c], [900, 2100, 120]]);
  const zs = line([[-1100, -320, 13 * c], [-320, 320, 32], [320, 800, 24 * c], [800, 1700, 100]]);
  if (!xs.includes(320)) xs.push(320);
  if (!zs.includes(320)) zs.push(320);
  if (!zs.includes(-320)) zs.push(-320);
  xs.sort((a, b) => a - b); zs.sort((a, b) => a - b);
  const pos = [], uv = [], idx = [], nx = xs.length;
  for (const z of zs) for (const x of xs) {
    const inside = Math.abs(x) <= E && Math.abs(z) <= E;
    pos.push(x, landHeight(x, z) - (inside && Math.abs(x) < E && Math.abs(z) < E ? 0 : 0.04), z);
    uv.push((x + MAP) / (MAP * 2), 1 - (z + MAP) / (MAP * 2));
  }
  for (let k = 0; k < zs.length - 1; k++) for (let i = 0; i < nx - 1; i++) {
    if (xs[i] >= -E && xs[i + 1] <= E && zs[k] >= -E && zs[k + 1] <= E) continue;
    const a = k * nx + i, b = a + 1, d = a + nx;
    idx.push(a, d, b, b, d, d + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const tex = slopeTextures(C);
  const mat = new THREE.MeshStandardMaterial({ map: tex.map, emissiveMap: tex.light, emissive: 0xffffff, emissiveIntensity: C.night ? 0.95 : 0, roughness: 1 });
  const noise = { value: noiseTexture() };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uN = noise;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLW; varying vec3 vLN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLW = position; vLN = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uN; varying vec3 vLW; varying vec3 vLN; float lRock;')
      .replace('#include <map_fragment>', /* glsl */`#include <map_fragment>
        vec4 lA = texture2D(uN, vLW.xz / 210.0), lB = texture2D(uN, vec2(vLW.x + vLW.z * 0.4, vLW.y * 2.2) / 74.0);
        float lSteep = 1.0 - normalize(vLN).y;
        // bare rock on the steep faces up high, in bands
        lRock = smoothstep(0.20, 0.30, lSteep + (lA.b - 0.5) * 0.16 + (lB.r - 0.5) * 0.24) * smoothstep(105.0, 190.0, vLW.y + (lA.r - 0.5) * 70.0);
        vec3 lStone = mix(vec3(0.13, 0.13, 0.17), vec3(0.34, 0.33, 0.36), lB.g);
        diffuseColor.rgb = mix(mix(diffuseColor.rgb, vec3(0.84, 0.90, 1.0), 0.45) * (0.86 + 0.3 * lA.g), lStone, lRock);`)
      .replace('#include <normal_fragment_maps>', /* glsl */`#include <normal_fragment_maps>
        vec2 lS = vec2(texture2D(uN, vLW.xz / 96.0 + vec2(0.01, 0.0)).r - texture2D(uN, vLW.xz / 96.0).r, texture2D(uN, vLW.xz / 96.0 + vec2(0.0, 0.01)).r - texture2D(uN, vLW.xz / 96.0).r);
        normal = normalize(normal + (viewMatrix * vec4(-lS.x, 0.0, -lS.y, 0.0)).xyz * (2.6 + 4.0 * lRock));`);
  };
  mat.customProgramCacheKey = () => 'mountrose-land';
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'world-land';
  C.group.add(mesh);
  C.disposables.push(geo, mat, tex.map, tex.light);
}

function forest(C) {
  const g = new Geo();
  for (let i = 0; i < 3; i++) {
    const y = 0.16 + i * 0.25, w = 0.27 - i * 0.07, hi = C.night ? 0x23405a : 0x1f4a38;
    g.add(new THREE.ConeGeometry(w, 0.42, 5, 1, true), hi, { y: y + 0.12, ry: i });
    g.add(new THREE.ConeGeometry(w * 0.86, 0.3, 5, 1, true), C.night ? 0x8fa6cc : 0xe2ecfb, { y: y + 0.21, ry: i + 0.3 });
  }
  const geo = g.build();
  const want = C.low ? 900 : C.quality === 'high' ? 4200 : 2300, r = rng(88);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
  const mesh = new THREE.InstancedMesh(geo, mat, want);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), s = new THREE.Vector3();
  let n = 0;
  for (let tries = 0; tries < want * 9 && n < want; tries++) {
    // most of them on the hill you are looking at
    const hill = r() < 0.66, x = hill ? r.range(-620, 560) : r.range(-820, 640), z = hill ? r.range(-860, -326) : r.range(-330, 800);
    if (Math.abs(x) < E + 6 && Math.abs(z) < E + 6) continue;
    if (!wooded(x, z)) continue;
    const h = 13 + r() * 12;
    q.setFromAxisAngle(up, r() * 6.28);
    mesh.setMatrixAt(n++, m.compose(p.set(x, landHeight(x, z) - 0.5, z), q, s.set(h * 0.95, h, h * 0.95)));
  }
  mesh.count = n;
  mesh.computeBoundingSphere();
  mesh.name = 'world-forest';
  C.group.add(mesh);
  C.disposables.push(geo, mat, mesh);
}

/** Cobalt water far below, with the sun (or the moon) broken up on it. */
function lake(C) {
  const geo = new THREE.PlaneGeometry(1500, 2600, 1, 1).rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    fog: false,
    uniforms: {
      uTime: C.U.uTime, uSunDir: C.U.uSunDir, uN: { value: noiseTexture() },
      uDeep: { value: new THREE.Color(C.night ? 0x0a1c3c : 0x063f96) }, uFar: { value: new THREE.Color(C.night ? 0x22406c : 0x2f8fd4) },
      uGlint: { value: new THREE.Color(C.night ? 0x9cc0ff : 0xfff6e0).multiplyScalar(C.night ? 0.8 : 1.9) },
    },
    vertexShader: 'varying vec3 vP; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */`
      uniform float uTime; uniform vec3 uSunDir, uDeep, uFar, uGlint; uniform sampler2D uN; varying vec3 vP;
      void main() {
        vec3 V = cameraPosition - vP; float d = length(V); V /= d;
        vec4 a = texture2D(uN, vP.xz / 330.0 + uTime * 0.0016), b = texture2D(uN, mat2(0.70, 0.71, -0.71, 0.70) * vP.xz / 171.0 - uTime * 0.0031);
        vec3 c = mix(uDeep, uFar, clamp(d / 2300.0 + (a.r - 0.5) * 0.35, 0.0, 1.0));
        vec3 n = normalize(vec3((a.g - 0.5) * 0.35 + (b.g - 0.5) * 0.4, 1.0, (a.b - 0.5) * 0.35 + (b.r - 0.5) * 0.4));
        float s = max(dot(reflect(-V, n), uSunDir), 0.0);
        // sparkle: two layers turned against each other so no pattern shows, gathered into the path under the sun, thinning out in patches
        float tw = texture2D(uN, vP.xz / 67.0 + vec2(uTime * 0.012, -uTime * 0.009)).b * texture2D(uN, mat2(0.80, -0.60, 0.60, 0.80) * vP.xz / 103.0 - uTime * 0.006).g;
        float patches = smoothstep(0.42, 0.66, texture2D(uN, mat2(0.6, 0.8, -0.8, 0.6) * vP.xz / 910.0).r);
        c += uGlint * (pow(s, 24.0) * 0.5 + smoothstep(0.30, 0.52, tw) * (0.05 + 0.13 * patches + pow(s, 5.0) * 1.2));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(1290, LAKE_Y, 250);
  mesh.name = 'world-lake';
  C.group.add(mesh);
  C.disposables.push(geo, mat);
}

/** Little people linking turns, far above the village. They never come lower than the tree line of the fight. */
function skiers(C) {
  const g = new Geo();
  g.box(1.1, 1.5, 0.8, 0xffffff, { y: 2.1 });
  g.box(0.9, 1.1, 0.7, 0x2a3040, { y: 1 });
  g.sphere(0.48, 6, 5, 0xf0d0b0, { y: 3.2 });
  g.sphere(0.52, 6, 4, 0x3a4458, { y: 3.4 });
  for (const s of [-0.45, 0.45]) { g.box(0.3, 0.14, 4.4, 0xd03a30, { x: s, y: 0.1, z: 0.3 }); g.beam(s * 2, 2.2, 0.5, s * 2.8, 0.2, -0.9, 0.12, 0x333a48); }
  const n = C.low ? 14 : C.quality === 'high' ? 76 : 40, r = rng(17);
  const geo = g.build(), mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  const mesh = new THREE.InstancedMesh(geo, mat, n);
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const coats = [0xff3b30, 0xffc21a, 0x25c2ff, 0x3ad06a, 0xff5fb0, 0x8a5cff, 0xff8a1f, 0xf4f8ff];
  const list = Array.from({ length: n }, (_, i) => {
    const run = RUNS[[0, 1, 2, 0, 1, 2, 4, 5][i % 8]];
    let low = 0;                                             // the runs start in the village: skiers peel off long before that
    const p = { x: 0, z: 0 };
    while (low < 1) { runPoint(run, low, p); if (p.z < -350) break; low += 0.02; }
    mesh.setColorAt(i, new THREE.Color(coats[i % coats.length]));
    return { run, low, t: low + r() * (1 - low), v: 0.018 + r() * 0.016, w: 5 + r() * run.width * 0.3, f: 60 + r() * 60, ph: r() * 6.28 };
  });
  mesh.name = 'world-skiers';
  C.group.add(mesh);
  C.disposables.push(geo, mat, mesh);
  const a = { x: 0, z: 0 }, b = { x: 0, z: 0 }, m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(1.25, 1.25, 1.25);
  C.anims.push((dt) => {
    for (let i = 0; i < n; i++) {
      const k = list[i];
      k.t -= k.v * dt;
      if (k.t < k.low) k.t += 0.985 - k.low;
      runPoint(k.run, k.t, a);
      runPoint(k.run, k.t - 0.012, b);
      const turn = Math.sin(k.t * k.f + k.ph), lean = Math.cos(k.t * k.f + k.ph), x = a.x + turn * k.w, z = a.z;
      p.set(x, landHeight(x, z) + 0.2, z);
      e.set(0.3, Math.atan2(b.x - a.x, b.z - a.z) - lean * 0.8, lean * 0.35, 'YXZ');
      mesh.setMatrixAt(i, m.compose(p, q.setFromEuler(e), s));
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
}

export function buildMountain(C) {
  land(C);
  forest(C);
  lake(C);
  skiers(C);
  const night = C.night, sun = night ? new THREE.Vector3(0.45, 0.5, 0.5) : new THREE.Vector3(-0.62, 0.62, 0.42);
  // the far side of the lake, and the range behind everything
  const ring = mountainRing({
    radius: 1560, depth: 420, seed: 31, base: LAKE_Y - 6, segments: C.low ? 200 : 380, rows: 12,
    heightAt: (a) => 190 + 46 * Math.sin(a * 5 + 0.6) * Math.sin(a * 3 + 1) + 60 * Math.max(0, -Math.cos(a)),
    rock: night ? 0x16264a : 0x4a6188, rockHi: night ? 0x3a5488 : 0x8098bc, snow: night ? 0x8ca8dc : 0xc4d6f0, snowLine: 34,
    haze: night ? 0x1c3460 : 0xa4c8ec, hazeAmount: night ? 0.78 : 0.74, light: sun, lightColor: night ? 0x9cb8f0 : 0xcfc4b0, ambient: night ? 0.26 : 0.36, hazeHeight: 95,
  });
  C.group.add(ring);
  C.disposables.push(ring.geometry, ring.material);
}
