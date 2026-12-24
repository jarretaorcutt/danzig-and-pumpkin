// Water, the shared planar mirror (wet streets, ice and water) and the tiling detail maps for ground and waves.
import * as THREE from 'three';
import { rng } from './util.js';

// ---------------------------------------------------------------------------- tiling noise maps

/** Wrapped value-noise fbm, n x n, stretched to 0..1. `p` is the lattice period of the first octave. */
function fbm(n, p, octaves, seed, gain = 0.5) {
  const out = new Float32Array(n * n);
  let amp = 1;
  for (let o = 0; o < octaves; o++, p *= 2, amp *= gain) {
    const r = rng(seed + o * 17), L = new Float32Array(p * p);
    for (let i = 0; i < L.length; i++) L[i] = r();
    const s = p / n;
    for (let y = 0; y < n; y++) {
      const fy = y * s, y0 = fy | 0, y1 = (y0 + 1) % p;
      let ty = fy - y0; ty = ty * ty * (3 - 2 * ty);
      for (let x = 0; x < n; x++) {
        const fx = x * s, x0 = fx | 0, x1 = (x0 + 1) % p;
        let tx = fx - x0; tx = tx * tx * (3 - 2 * tx);
        const a = L[y0 * p + x0], b = L[y0 * p + x1], c = L[y1 * p + x0], d = L[y1 * p + x1];
        out[y * n + x] += amp * (a + (b - a) * tx + (c - a + (a - b - c + d) * tx) * ty);
      }
    }
  }
  let lo = 1e9, hi = -1e9;
  for (const v of out) { if (v < lo) lo = v; if (v > hi) hi = v; }
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - lo) / (hi - lo);
  return out;
}

/** Distance to the nearest cell wall of a wrapped Worley pattern, in cells. `warp` bends the walls. */
function walls(n, cells, seed, warp, amount) {
  const r = rng(seed), px = new Float32Array(cells * cells), py = new Float32Array(cells * cells), out = new Float32Array(n * n);
  for (let i = 0; i < px.length; i++) { px[i] = r(); py[i] = r(); }
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const w = (warp[y * n + x] - 0.5) * amount;
      const fx = (x / n) * cells + w, fy = (y / n) * cells - w, cx = Math.floor(fx), cy = Math.floor(fy);
      let d1 = 9, d2 = 9;
      for (let j = -1; j < 2; j++) {
        for (let i = -1; i < 2; i++) {
          const k = ((cy + j + cells) % cells) * cells + ((cx + i + cells) % cells);
          const dx = cx + i + px[k] - fx, dy = cy + j + py[k] - fy, d = Math.sqrt(dx * dx + dy * dy);
          if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
        }
      }
      out[y * n + x] = d2 - d1;
    }
  }
  return out;
}

function pack(n, fn) {
  const data = new Uint8Array(n * n * 4), v = [0, 0, 0, 0];
  for (let i = 0; i < n * n; i++) {
    fn(i, i % n, (i / n) | 0, v);
    for (let k = 0; k < 4; k++) data[i * 4 + k] = Math.max(0, Math.min(255, v[k] * 255));
  }
  return { n, data };
}

const cache = {};
const MAPS = {
  /** rg = normal slope, b = height, a = pale stone chips */
  grain() {
    const n = 512, h = fbm(n, 32, 4, 11, 0.72), r = rng(5), chip = new Float32Array(n * n);
    for (let i = 0; i < 5200; i++) {
      const x = (r() * n) | 0, y = (r() * n) | 0, v = 0.4 + r() * 0.6;
      for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) chip[((y + b) % n) * n + ((x + a) % n)] = v;
    }
    return pack(n, (i, x, y, v) => {
      v[0] = 0.5 + (h[y * n + ((x + n - 1) % n)] - h[y * n + ((x + 1) % n)]) * 1.6;
      v[1] = 0.5 + (h[((y + n - 1) % n) * n + x] - h[((y + 1) % n) * n + x]) * 1.6;
      v[2] = h[i]; v[3] = chip[i];
    });
  },
  /** r = broad blotches, g = finer blotches, b = big crack lines, a = crazing */
  macro() {
    const n = 512, a = fbm(n, 6, 5, 3), b = fbm(n, 16, 4, 71), c = walls(n, 9, 8, b, 0.9), d = walls(n, 26, 21, a, 1.2);
    return pack(n, (i, x, y, v) => {
      v[0] = a[i]; v[1] = b[i];
      v[2] = 1 - Math.min(1, c[i] / 0.055); v[3] = 1 - Math.min(1, d[i] / 0.13);
    });
  },
  /** rg = wave slope, b = foam lace, a = height */
  wave() {
    const n = 256, h = fbm(n, 8, 3, 40, 0.42), l = walls(n, 11, 4, h, 1.6);
    return pack(n, (i, x, y, v) => {
      v[0] = 0.5 + (h[y * n + ((x + n - 1) % n)] - h[y * n + ((x + 1) % n)]) * 5;
      v[1] = 0.5 + (h[((y + n - 1) % n) * n + x] - h[((y + 1) % n) * n + x]) * 5;
      v[2] = 1 - Math.min(1, l[i] / 0.35); v[3] = h[i];
    });
  },
};

/** A tiling detail map ('grain' | 'macro' | 'wave'). The pixels are worked out once; the caller disposes the texture. */
export function detailTexture(kind, aniso = 8) {
  const { n, data } = (cache[kind] ??= MAPS[kind]());
  const t = new THREE.DataTexture(data, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = aniso;
  t.needsUpdate = true;
  return t;
}

// ---------------------------------------------------------------------------- planar mirror

const LAYER = 7; // everything worth reflecting is also put on this layer
const _n = new THREE.Vector3(), _v = new THREE.Vector3(), _t = new THREE.Vector3(), _p4 = new THREE.Vector4(), _q4 = new THREE.Vector4();
const _plane = new THREE.Plane(), _m = new THREE.Matrix4(), _frustum = new THREE.Frustum(), _box = new THREE.Box3();

function tag(o) {
  const m = o.material;
  // glows, smoke, auras and fake shadows add cost and nothing you would miss in a puddle
  const skip = o.name === 'world-ground' || o.name === 'world-water' || o.isPoints || o.isSprite
    || (m && !Array.isArray(m) && m.transparent && !m.depthWrite && !o.userData.reflect);
  if (skip) o.layers.disable(LAYER); else o.layers.enable(LAYER);
}

/**
 * One reflection of the scene about the plane y = `y`, drawn at low resolution with a mip chain (for blur),
 * every other frame. Shared by the ground and the water of a city.
 */
export class Mirror {
  constructor(width = 800, height = 450) {
    this.y = 0;
    this.owner = null;
    this.target = new THREE.WebGLRenderTarget(width, height, {
      type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter,
    });
    this.camera = new THREE.PerspectiveCamera();
    this.camera.layers.set(LAYER);
    this.uniforms = { uMirror: { value: this.target.texture }, uMirrorMat: { value: new THREE.Matrix4() } };
    this.last = new THREE.Vector3(1e9, 0, 0);
    this.count = 0;
    this.busy = false;
  }

  /** Called from onBeforeRender of the surface that shows the reflection. */
  update(renderer, scene, camera) {
    if (this.busy || scene.overrideMaterial || !camera.isPerspectiveCamera) return;
    _v.setFromMatrixPosition(camera.matrixWorld);
    if (_v.y < this.y + 0.05) return;
    const jumped = _v.distanceToSquared(this.last) > 25;
    if (this.count++ % 2 && !jumped) return;
    this.last.copy(_v);
    if (this.count % 24 === 1 || jumped) scene.traverse(tag);

    const cam = this.camera, y = this.y;
    camera.getWorldDirection(_t).add(_v);
    cam.up.set(0, 1, 0).applyQuaternion(camera.getWorldQuaternion(cam.quaternion));
    cam.up.y *= -1;
    cam.position.set(_v.x, 2 * y - _v.y, _v.z);
    cam.lookAt(_t.x, 2 * y - _t.y, _t.z);
    cam.far = camera.far;
    cam.updateMatrixWorld();
    cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    cam.projectionMatrix.copy(camera.projectionMatrix);
    this.uniforms.uMirrorMat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    // slide the near plane onto the surface (Lengyel), so nothing below it shows
    _plane.setFromNormalAndCoplanarPoint(_n.set(0, 1, 0), _t.set(0, y + 0.02, 0)).applyMatrix4(cam.matrixWorldInverse);
    _p4.set(_plane.normal.x, _plane.normal.y, _plane.normal.z, _plane.constant);
    const e = cam.projectionMatrix.elements;
    _q4.set((Math.sign(_p4.x) + e[8]) / e[0], (Math.sign(_p4.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    _p4.multiplyScalar(2 / _p4.dot(_q4));
    e[2] = _p4.x; e[6] = _p4.y; e[10] = _p4.z + 1; e[14] = _p4.w;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();

    const rt = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel();
    const xr = renderer.xr.enabled, shadows = renderer.shadowMap.autoUpdate, clear = renderer.autoClear, matrices = scene.matrixWorldAutoUpdate;
    this.busy = true;
    renderer.xr.enabled = false;
    renderer.shadowMap.autoUpdate = false;
    renderer.autoClear = true;
    scene.matrixWorldAutoUpdate = false;
    try {
      renderer.setRenderTarget(this.target);
      renderer.render(scene, cam);
    } finally {
      renderer.xr.enabled = xr;
      renderer.shadowMap.autoUpdate = shadows;
      renderer.autoClear = clear;
      scene.matrixWorldAutoUpdate = matrices;
      renderer.setRenderTarget(rt, face, mip);
      this.busy = false;
    }
  }

  dispose() { this.target.dispose(); }
}

const mirrors = new WeakMap();
/** The mirror of the city that owns the uniform set `U`. */
export function mirrorFor(U) {
  let m = mirrors.get(U);
  if (!m) mirrors.set(U, m = new Mirror());
  return m;
}

/** GLSL: reflection at a world point, bent by `bend`, blurred by `blur` (0..1) and smeared upright. */
export const MIRROR_GLSL = /* glsl */`
  uniform sampler2D uMirror;
  uniform mat4 uMirrorMat;
  vec3 mirrorTap(vec2 uv, float lod) { return clamp(textureLod(uMirror, clamp(uv, 0.002, 0.998), lod).rgb, 0.0, 5.0); }
  vec3 mirrorAt(vec3 w, vec2 bend, float blur) {
    vec4 q = uMirrorMat * vec4(w, 1.0);
    vec2 uv = q.xy / max(q.w, 0.001) + bend;
    float lod = blur * 4.2, s = 0.004 + blur * 0.055;
    return mirrorTap(uv, lod) * 0.3 + mirrorTap(uv + vec2(0.0, s), lod) * 0.22 + mirrorTap(uv - vec2(0.0, s), lod) * 0.22
      + mirrorTap(uv + vec2(0.0, s * 2.3), lod + 0.6) * 0.13 + mirrorTap(uv - vec2(0.0, s * 2.3), lod + 0.6) * 0.13;
  }`;

// ---------------------------------------------------------------------------- water

/**
 * Animated water: three scrolling wave maps, Fresnel sky (or the real mirror on high), sun glitter, lamp streaks,
 * depth tint and lacy foam. shores: [[z, side]] with side +1 when the land lies at larger z;
 * boxes: [[x0, z0, x1, z1]] things standing in it; flow: metres per second along x, z.
 */
export function waterMaterial(U, { deep = 0x061018, shallow = null, opacity = 0.93, lights = [], shores = [], boxes = [], flow = [0.5, 0.2], quality = 'medium', reflect = 1, chop = 1 } = {}) {
  const lp = [], lc = [], sh = [], bx = [];
  for (let i = 0; i < 8; i++) {
    const l = lights[i];
    lp.push(l ? new THREE.Vector3(l[0], l[1], l[2]) : new THREE.Vector3(0, 100, 0));
    lc.push(l ? new THREE.Color(l[3]) : new THREE.Color(0, 0, 0));
  }
  for (let i = 0; i < 2; i++) sh.push(new THREE.Vector2(...(shores[i] ?? [1e5, 1])));
  for (let i = 0; i < 4; i++) bx.push(new THREE.Vector4(...(boxes[i] ?? [1e5, 1e5, 1e5 + 1, 1e5 + 1])));
  const mirror = quality === 'high' ? mirrorFor(U) : null;
  const wave = detailTexture('wave', quality === 'low' ? 2 : 8);
  const mat = new THREE.ShaderMaterial({
    transparent: opacity < 1,
    fog: true,
    defines: { ...(mirror ? { MIRROR: 1 } : {}), ...(quality === 'low' ? { LOW: 1 } : {}) },
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      uDeep: { value: new THREE.Color(deep) },
      uShallow: { value: shallow === null ? new THREE.Color(deep).multiplyScalar(2.2) : new THREE.Color(shallow) },
      uOpacity: { value: opacity },
      uLightPos: { value: lp },
      uLightCol: { value: lc },
      uShore: { value: sh },
      uBox: { value: bx },
      uFlow: { value: new THREE.Vector2(...flow) },
      uReflect: { value: new THREE.Vector2(reflect, chop) },
      uWave: { value: wave },
      ...(mirror ? mirror.uniforms : {}),
    },
    vertexShader: /* glsl */`
      varying vec3 vW;
      #include <common>
      #include <fog_pars_vertex>
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vW = wp.xyz;
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime, uOpacity;
      uniform vec3 uDeep, uShallow, uSkyTop, uSkyHor, uSunDir, uSunColor;
      uniform vec3 uLightPos[8];
      uniform vec3 uLightCol[8];
      uniform vec2 uShore[2];
      uniform vec4 uBox[4];
      uniform vec2 uFlow, uReflect;
      uniform sampler2D uWave;
      varying vec3 vW;
      #include <common>
      #include <fog_pars_fragment>
      #ifdef MIRROR
        ${MIRROR_GLSL}
      #endif
      void main() {
        vec2 p = vW.xz, f = uFlow * uTime;
        vec3 toCam = cameraPosition - vW;
        float dist = length(toCam);
        vec3 V = toCam / max(dist, 0.001);
        vec4 a = texture2D(uWave, (p - f) / 46.0);
        vec4 b = texture2D(uWave, (p.yx * vec2(1.0, -1.0) - f.yx * 1.7 + uTime * 0.35) / 19.0);
        vec2 s = (a.xy - 0.5) * 0.42 + (b.xy - 0.5) * 0.6;
        #ifndef LOW
          vec4 c = texture2D(uWave, (p - f * 2.1 + vec2(uTime * -0.4, uTime * 0.5)) / 7.3);
          s += (c.xy - 0.5) * 0.75;
        #endif
        s *= uReflect.y;
        vec3 n = normalize(vec3(s.x, 1.0 + dist * 0.0012, s.y));
        vec3 R = reflect(-V, n);
        R.y = abs(R.y) + 0.001;
        float ndv = clamp(dot(V, n), 0.0, 1.0);
        float fres = 0.08 + 0.92 * pow(1.0 - ndv, 3.6);
        // land distance: banks, piers and towers
        float land = 1e4;
        for (int i = 0; i < 2; i++) land = min(land, (uShore[i].x - p.y) * uShore[i].y);
        for (int i = 0; i < 4; i++) { vec2 q = max(max(uBox[i].xy - p, p - uBox[i].zw), 0.0); land = min(land, length(q)); }
        land = max(land, 0.0);
        vec3 body = mix(uShallow, uDeep, smoothstep(0.0, 11.0, land + (a.a - 0.5) * 5.0));
        body *= 0.75 + 0.6 * b.a;                       // light through the crests
        vec3 sky = mix(uSkyHor, uSkyTop, smoothstep(0.0, 0.55, R.y));
        #ifdef MIRROR
          vec3 m = mirrorAt(vW, vec2(s.x * 0.05, s.y * 0.09) * (0.35 + 0.65 * ndv), 0.16 + 0.22 * smoothstep(60.0, 500.0, dist));
          sky = mix(sky, m, 0.86);
          fres = min(1.0, fres * uReflect.x + 0.05);
        #endif
        vec3 col = mix(body, sky, fres);
        float sd = max(dot(R, uSunDir), 0.0);
        float glint = smoothstep(0.52, 0.78, b.a + (a.b - 0.5) * 0.22);
        col += uSunColor * (pow(sd, 420.0) * 2.2 + pow(sd, 60.0) * 0.55 * glint + pow(sd, 14.0) * 0.07);
        #ifndef MIRROR
        for (int i = 0; i < 8; i++) {
          vec3 L = uLightPos[i] - vW;
          float d = max(length(L), 0.01);
          vec3 diff = R - L / d;
          // stretch highlights toward the viewer so lamps leave long ripply streaks
          float across = dot(diff, normalize(vec3(-V.z, 0.0, V.x + 1e-4)));
          float g = exp(-across * across * 600.0 - diff.y * diff.y * 22.0);
          // lamp streaks belong to grazing views; from above they only look blotchy
          col += uLightCol[i] * g * 0.5 / (1.0 + d * 0.008) * (1.0 - 0.85 * smoothstep(0.3, 0.6, V.y));
        }
        #endif
        // foam: a breathing line on the banks, lace further out
        float lap = land + sin(uTime * 0.9 + a.a * 9.0) * 0.35;
        #ifdef LOW
          float lace = b.b;
        #else
          float lace = b.b * 0.35 + c.b * c.b * smoothstep(0.35, 0.65, b.a);
        #endif
        float foam = smoothstep(1.5, 0.2, lap + (1.0 - lace) * 0.9) + lace * smoothstep(0.35, 0.7, a.a) * smoothstep(7.0, 0.4, land) * 0.4;
        foam += lace * smoothstep(0.62, 0.9, a.a) * 0.2 * uReflect.y;  // streaks on the fast water
        vec3 foamCol = mix(uSkyHor, vec3(0.75, 0.8, 0.86), 0.45) * 0.72 + uSunColor * 0.08;
        col = mix(col, foamCol, clamp(foam, 0.0, 0.8) * smoothstep(900.0, 150.0, dist));
        gl_FragColor = vec4(max(col, vec3(0.0)), uOpacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  // share the animated sky/sun uniforms with everything else
  for (const k of ['uTime', 'uSkyTop', 'uSkyHor', 'uSunDir', 'uSunColor']) mat.uniforms[k] = U[k];
  mat.addEventListener('dispose', () => { wave.dispose(); mirror?.dispose(); });
  mat.userData.mirror = mirror;
  return mat;
}

export function waterMesh(x0, z0, x1, z1, y, material) {
  const geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
  mesh.name = 'world-water';
  const mirror = material.userData.mirror;
  if (mirror) {
    mirror.y = y;
    mesh.onBeforeRender = (renderer, scene, camera) => {
      if (mirror.owner) return; // the wet ground already keeps it fresh
      _box.setFromCenterAndSize(mesh.position, _v.set(x1 - x0, 0.1, z1 - z0));
      _frustum.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      if (_frustum.intersectsBox(_box)) mirror.update(renderer, scene, camera);
    };
  }
  return mesh;
}
