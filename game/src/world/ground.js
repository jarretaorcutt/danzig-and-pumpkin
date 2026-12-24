// Street-level painting (roads, crossings, plazas, neon spill), the terrain mesh and the water.
import * as THREE from 'three';
import { makeCanvas, canvasTexture, rng } from './util.js';
import { DITHER_GLSL } from './parts.js';

export const GROUND_EXTENT = 320;

/** Paints in world metres onto a colour canvas and a night-light (emissive) canvas. */
export class GroundPainter {
  constructor(size = 3072, lightSize = 1024, extent = GROUND_EXTENT) {
    this.E = extent;
    this.size = size;
    this.lightSize = lightSize;
    [this.canvas, this.g] = makeCanvas(size, size);
    [this.lightCanvas, this.l] = makeCanvas(lightSize, lightSize);
    this.k = size / (extent * 2);
    this.lk = lightSize / (extent * 2);
    this.l.fillStyle = '#000';
    this.l.fillRect(0, 0, lightSize, lightSize);
    this.rand = rng(555);
    this.glows = [];
  }

  X(x) { return (x + this.E) * this.k; }
  Z(z) { return (z + this.E) * this.k; }

  rect(x0, z0, x1, z1, fill) {
    const g = this.g;
    g.fillStyle = fill;
    g.fillRect(this.X(x0), this.Z(z0), (x1 - x0) * this.k, (z1 - z0) * this.k);
  }

  circle(x, z, r, fill) {
    const g = this.g;
    g.fillStyle = fill;
    g.beginPath();
    g.arc(this.X(x), this.Z(z), r * this.k, 0, Math.PI * 2);
    g.fill();
  }

  line(x0, z0, x1, z1, width, color, dash) {
    const g = this.g;
    g.save();
    g.strokeStyle = color;
    g.lineWidth = width * this.k;
    if (dash) g.setLineDash(dash.map((d) => d * this.k));
    g.beginPath();
    g.moveTo(this.X(x0), this.Z(z0));
    g.lineTo(this.X(x1), this.Z(z1));
    g.stroke();
    g.restore();
  }

  speckle(x0, z0, x1, z1, count, colors, size = 0.6) {
    const r = this.rand, g = this.g;
    for (let i = 0; i < count; i++) {
      g.fillStyle = colors[(r() * colors.length) | 0];
      const s = size * (0.4 + r()) * this.k;
      g.fillRect(this.X(x0 + r() * (x1 - x0)), this.Z(z0 + r() * (z1 - z0)), s, s);
    }
  }

  /** Paving slabs. */
  tiles(x0, z0, x1, z1, step, joint, width = 0.18) {
    for (let x = x0; x <= x1 + 0.01; x += step) this.line(x, z0, x, z1, width, joint);
    for (let z = z0; z <= z1 + 0.01; z += step) this.line(x0, z, x1, z, width, joint);
  }

  /**
   * A street running along 'x' or 'z', centred at `at`. Draws sidewalks, asphalt, lane paint.
   */
  street(axis, at, from, to, width, { walk = 4.5, asphalt = '#15141a', sidewalk = '#3a3742', joint = '#2a2832', yellow = '#c99a22', white = '#b8b6c4' } = {}) {
    const h = width / 2;
    const R = (a0, b0, a1, b1, f) => (axis === 'z' ? this.rect(a0, b0, a1, b1, f) : this.rect(b0, a0, b1, a1, f));
    const L = (a0, b0, a1, b1, w, c, d) => (axis === 'z' ? this.line(a0, b0, a1, b1, w, c, d) : this.line(b0, a0, b1, a1, w, c, d));
    R(at - h - walk, from, at + h + walk, to, sidewalk);
    for (let b = from; b < to; b += 3.4) {
      L(at - h - walk, b, at - h, b, 0.16, joint);
      L(at + h, b, at + h + walk, b, 0.16, joint);
    }
    R(at - h, from, at + h, to, asphalt);
    L(at - h + 0.4, from, at - h + 0.4, to, 0.45, '#5d5a66');
    L(at + h - 0.4, from, at + h - 0.4, to, 0.45, '#5d5a66');
    L(at - 0.55, from, at - 0.55, to, 0.4, yellow);
    L(at + 0.55, from, at + 0.55, to, 0.4, yellow);
    if (width >= 34) {
      L(at - h / 2, from, at - h / 2, to, 0.35, white, [5, 6]);
      L(at + h / 2, from, at + h / 2, to, 0.35, white, [5, 6]);
    }
  }

  /** Zebra crossing over a street running along `axis`, at position b along it. */
  crosswalk(axis, at, b, width, depth = 6, color = '#cfccd8') {
    for (let a = at - width / 2 + 1.4; a < at + width / 2 - 1.2; a += 2.6) {
      if (axis === 'z') this.rect(a, b - depth / 2, a + 1.25, b + depth / 2, color);
      else this.rect(b - depth / 2, a, b + depth / 2, a + 1.25, color);
    }
  }

  /** Soft pool of light on the ground (night glow). sx/sz stretch it into a reflection streak. */
  glow(x, z, radius, color, alpha = 0.6, sx = 1, sz = 1, key = null) {
    const rec = { x, z, radius, color, alpha, sx, sz, key, on: true };
    this.glows.push(rec);
    this._drawGlow(rec);
    return rec;
  }

  _drawGlow(o) {
    const l = this.l;
    l.save();
    l.globalCompositeOperation = 'lighter';
    l.translate((o.x + this.E) * this.lk, (o.z + this.E) * this.lk);
    l.scale(o.sx, o.sz);
    const r = o.radius * this.lk;
    const gr = l.createRadialGradient(0, 0, 0, 0, 0, r);
    const c = new THREE.Color(o.color);
    const rgb = `${(Math.sqrt(c.r) * 255) | 0},${(Math.sqrt(c.g) * 255) | 0},${(Math.sqrt(c.b) * 255) | 0}`;
    gr.addColorStop(0, `rgba(${rgb},${o.alpha})`);
    gr.addColorStop(0.45, `rgba(${rgb},${o.alpha * 0.38})`);
    gr.addColorStop(1, `rgba(${rgb},0)`);
    l.fillStyle = gr;
    l.beginPath();
    l.arc(0, 0, r, 0, Math.PI * 2);
    l.fill();
    l.restore();
  }

  /** Switch off glows belonging to a destroyed thing and repaint. */
  killGlows(key) {
    let changed = false;
    for (const o of this.glows) {
      if (o.key === key && o.on) {
        o.on = false;
        changed = true;
      }
    }
    return changed;
  }

  repaintLights() {
    this.l.globalCompositeOperation = 'source-over';
    this.l.fillStyle = '#000';
    this.l.fillRect(0, 0, this.lightSize, this.lightSize);
    for (const o of this.glows) if (o.on) this._drawGlow(o);
    if (this.lightTexture) this.lightTexture.needsUpdate = true;
  }

  textures() {
    this.texture = canvasTexture(this.canvas, { aniso: 16 });
    this.lightTexture = canvasTexture(this.lightCanvas, { aniso: 4 });
    return { map: this.texture, light: this.lightTexture };
  }
}

/**
 * Height-mapped ground sheet. xs/zs are the sample lines (so cliffs and river banks land exactly).
 */
export function terrainMesh(xs, zs, heightFn, extent, material) {
  const nx = xs.length, nz = zs.length;
  const pos = new Float32Array(nx * nz * 3);
  const uv = new Float32Array(nx * nz * 2);
  for (let k = 0; k < nz; k++) {
    for (let i = 0; i < nx; i++) {
      const n = k * nx + i;
      pos.set([xs[i], heightFn(xs[i], zs[k]), zs[k]], n * 3);
      uv.set([(xs[i] + extent) / (2 * extent), 1 - (zs[k] + extent) / (2 * extent)], n * 2);
    }
  }
  const idx = [];
  for (let k = 0; k < nz - 1; k++) {
    for (let i = 0; i < nx - 1; i++) {
      const a = k * nx + i, b = a + 1, c = a + nx, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  mesh.name = 'world-ground';
  return mesh;
}

export function groundMaterial(tex, { lightIntensity = 1, roughness = 0.92, metalness = 0.02 } = {}) {
  return new THREE.MeshStandardMaterial({
    map: tex.map,
    emissiveMap: tex.light,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: lightIntensity,
    roughness,
    metalness,
  });
}

/** Evenly spaced samples that also include the exact `keys`. */
export function samples(from, to, step, keys = []) {
  const set = new Set();
  for (let v = from; v < to; v += step) set.add(+v.toFixed(3));
  set.add(to);
  for (const k of keys) set.add(k);
  return [...set].sort((a, b) => a - b);
}

/** Animated water with sky reflection, sun/moon glitter and streaks from up to 8 lamps. */
export function waterMaterial(U, { deep = 0x061018, opacity = 0.93, lights = [] } = {}) {
  const lp = [], lc = [];
  for (let i = 0; i < 8; i++) {
    const l = lights[i];
    lp.push(l ? new THREE.Vector3(l[0], l[1], l[2]) : new THREE.Vector3(0, 100, 0));
    lc.push(l ? new THREE.Color(l[3]) : new THREE.Color(0, 0, 0));
  }
  const mat = new THREE.ShaderMaterial({
    transparent: opacity < 1,
    fog: true,
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      uDeep: { value: new THREE.Color(deep) },
      uOpacity: { value: opacity },
      uLightPos: { value: lp },
      uLightCol: { value: lc },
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
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uDeep, uSkyTop, uSkyHor, uSunDir, uSunColor;
      uniform vec3 uLightPos[8];
      uniform vec3 uLightCol[8];
      varying vec3 vW;
      #include <common>
      #include <fog_pars_fragment>
      ${DITHER_GLSL}
      float nh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float nz(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(nh(i), nh(i + vec2(1, 0)), f.x), mix(nh(i + vec2(0, 1)), nh(i + vec2(1, 1)), f.x), f.y);
      }
      float wave(vec2 p) {
        float t = uTime;
        return nz(p * 0.11 + vec2(t * 0.32, t * 0.11)) * 1.2
             + nz(p * 0.27 - vec2(t * 0.21, -t * 0.4)) * 0.55
             + nz(p * 0.74 + vec2(-t * 0.7, t * 0.5)) * 0.2;
      }
      void main() {
        vec2 p = vW.xz;
        float dist = length(cameraPosition - vW);
        float e = 0.5;
        float h = wave(p);
        float flatten = 1.0 / (1.0 + dist * 0.004);
        vec3 n = normalize(vec3(-(wave(p + vec2(e, 0)) - h) / e * flatten, 1.0, -(wave(p + vec2(0, e)) - h) / e * flatten));
        vec3 V = normalize(cameraPosition - vW);
        vec3 R = reflect(-V, n);
        R.y = abs(R.y);
        float fres = 0.22 + 0.78 * pow(1.0 - max(dot(V, n), 0.0), 3.0);
        vec3 sky = mix(uSkyHor, uSkyTop, smoothstep(0.0, 0.55, R.y));
        vec3 col = mix(uDeep, sky * 0.9, fres);
        float s = max(dot(R, uSunDir), 0.0);
        col += uSunColor * (pow(s, 240.0) * 1.9 + pow(s, 24.0) * 0.1);
        for (int i = 0; i < 8; i++) {
          vec3 L = uLightPos[i] - vW;
          float d = length(L);
          L /= d;
          // stretch highlights toward the viewer so lamps leave long ripply streaks
          vec3 diff = R - L;
          vec3 side = normalize(vec3(-V.z, 0.0, V.x));
          float across = dot(diff, side);
          float along = diff.y;
          float g = exp(-across * across * 600.0 - along * along * 22.0);
          // lamp streaks belong to grazing views; from above they only look blotchy
          col += uLightCol[i] * g * 0.5 / (1.0 + d * 0.008) * (1.0 - 0.85 * smoothstep(0.3, 0.6, V.y));
        }
        gl_FragColor = vec4(col, uOpacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  // share the animated sky/sun uniforms with everything else
  for (const k of ['uTime', 'uSkyTop', 'uSkyHor', 'uSunDir', 'uSunColor']) mat.uniforms[k] = U[k];
  return mat;
}

export function waterMesh(x0, z0, x1, z1, y, material) {
  const geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
  mesh.name = 'world-water';
  return mesh;
}

/** One repeating block of far-off town: roofs, streets and (at night) lamp dots. */
export function apronTextures(night) {
  const r = rng(31);
  const [c, g] = makeCanvas(256, 256);
  const [lc, l] = makeCanvas(256, 256);
  g.fillStyle = night ? '#1b1923' : '#5a4a48';
  g.fillRect(0, 0, 256, 256);
  l.fillStyle = '#000';
  l.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 70; i++) {
    g.fillStyle = (night ? ['#25222f', '#201d28', '#2a2430', '#17161e'] : ['#6e5650', '#54505a', '#7a6458', '#465038'])[(r() * 4) | 0];
    g.fillRect((r() * 16 | 0) * 16 + 2, (r() * 16 | 0) * 16 + 2, 10 + r() * 18, 8 + r() * 14);
  }
  g.fillStyle = night ? '#100f15' : '#3c3438';
  for (const v of [0, 128]) {
    g.fillRect(v, 0, 12, 256);
    g.fillRect(0, v, 256, 12);
  }
  if (night) {
    for (let i = 6; i < 256; i += 26) {
      for (const [x, y] of [[13, i], [141, i], [i, 13], [i, 141]]) {
        const gr = l.createRadialGradient(x, y, 0, x, y, 5);
        gr.addColorStop(0, r() < 0.8 ? '#ffc870' : '#9fd8ff');
        gr.addColorStop(1, '#000');
        l.fillStyle = gr;
        l.fillRect(x - 5, y - 5, 10, 10);
      }
    }
    for (let i = 0; i < 60; i++) {
      l.fillStyle = ['#8a5a20', '#6a2a50', '#205060', '#a07830'][(r() * 4) | 0];
      l.fillRect(r() * 254, r() * 254, 2, 2);
    }
  }
  const map = canvasTexture(c, { aniso: 8 });
  const light = canvasTexture(lc, { aniso: 4 });
  for (const t of [map, light]) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return { map, light };
}
