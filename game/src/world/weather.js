// Weather and far-off life: rain, snow, golden dust, drifting mist, sky beams, birds and a blimp.
// Everything moves in the vertex shader from the shared clock and wraps around the camera; one draw call each.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from './util.js';
import { noiseTexture } from './sky.js';

const END = /* glsl */`
        #include <tonemapping_fragment>
        #include <colorspace_fragment>`;
// a box of width uBox that travels just ahead of the camera
const WRAP = /* glsl */`
      uniform float uTime; uniform vec3 uBox;
      vec3 ahead(float k) { return cameraPosition - vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) * uBox.x * k; }
      vec3 wrapBox(vec3 p, vec3 c) { return mod(p - c + uBox * 0.5, uBox) - uBox * 0.5 + c; }`;

function quads(n, r, base = new THREE.PlaneGeometry(1, 1)) {
  const g = new THREE.InstancedBufferGeometry();
  g.index = base.index;
  g.attributes.position = base.attributes.position;
  g.attributes.uv = base.attributes.uv;
  const a = new Float32Array(n * 4);
  for (let i = 0; i < a.length; i++) a[i] = r();
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(a, 4));
  g.instanceCount = n;
  return g;
}

export function createWeather({ id, U, quality = 'high', theme, layout }) {
  const group = new THREE.Group(), r = rng(404), anims = [], trash = [];
  const low = quality === 'low', high = quality === 'high';
  const pick = (h, m, l) => (high ? h : low ? l : m);
  group.name = 'world-weather';

  const add = (geo, { uniforms = {}, box = [200, 100, 200], blending = THREE.NormalBlending, order = 6, ...rest }, Type = THREE.Mesh) => {
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending, ...rest,
      uniforms: { uTime: U.uTime, uBox: { value: new THREE.Vector3(...box) }, ...uniforms },
    });
    const m = new Type(geo, mat);
    m.frustumCulled = false;
    m.renderOrder = order;
    group.add(m);
    trash.push(geo, mat);
    return m;
  };

  /** Points: snow or dust. Sizes are in world units, so they hold at every resolution. */
  function motes(n, { box, fall, drift, size, color, glow = 0, blending }) {
    if (!n) return;
    const geo = new THREE.BufferGeometry(), p = new Float32Array(n * 3), s = new Float32Array(n * 2);
    for (let i = 0; i < n * 3; i++) p[i] = r() * box[i % 3];
    for (let i = 0; i < n * 2; i++) s[i] = r();
    geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(s, 2));
    const uPx = { value: 900 };
    const m = add(geo, {
      box, blending, uniforms: { uPx, uK: { value: new THREE.Vector4(fall, drift, size, glow) }, uColor: { value: new THREE.Color(color) } },
      vertexShader: /* glsl */`${WRAP}
      uniform float uPx; uniform vec4 uK; attribute vec2 aSeed; varying float vA; varying float vSoft;
      void main() {
        vec3 p = position;
        float s = aSeed.x, t = uTime;
        p.y -= t * uK.x * (0.6 + 0.8 * s);
        p.x += t * uK.y * (0.7 + 0.6 * aSeed.y) + sin(t * (0.5 + s) + s * 40.0) * 2.6;
        p.z += cos(t * (0.4 + aSeed.y) + s * 23.0) * 2.6;
        vec3 c = ahead(0.34);
        p = wrapBox(p, c);
        vec3 q = abs(p - c) / (uBox * 0.5);
        vA = smoothstep(1.0, 0.72, max(q.x, max(q.y, q.z)));
        vec4 mv = viewMatrix * vec4(p, 1.0);
        float d = max(-mv.z, 0.5);
        float px = uK.z * (0.45 + 1.1 * s * s) * projectionMatrix[1][1] * uPx * 0.5 / d;
        // flakes close to the lens go big, soft and faint
        float near = smoothstep(34.0, 9.0, d);
        vSoft = near;
        vA *= mix(1.0, 0.2, near) * smoothstep(3.0, 9.0, d) * clamp(px / 1.6, 0.25, 1.0);
        vA *= mix(1.0, 0.35 + 0.65 * sin(t * (1.0 + 3.0 * s) + s * 60.0) * sin(t * 1.3 + s * 9.0), uK.w);
        gl_PointSize = clamp(px * (1.0 + near * 0.7), 1.6, 46.0);
        gl_Position = projectionMatrix * mv;
      }`,
      fragmentShader: /* glsl */`
      uniform vec3 uColor; varying float vA; varying float vSoft;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        gl_FragColor = vec4(uColor, smoothstep(0.5, mix(0.1, 0.0, vSoft), d) * max(vA, 0.0));${END}
      }`,
    }, THREE.Points);
    m.onBeforeRender = (renderer) => { uPx.value = renderer.getRenderTarget()?.height ?? renderer.getContext().drawingBufferHeight; };
    return m;
  }

  function rain() {
    const n = pick(1500, 700, 0);
    if (n) add(quads(n, r), {
      box: [150, 90, 150], blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */`${WRAP}
      attribute vec4 aSeed; varying vec2 vUv; varying float vA;
      void main() {
        vUv = uv;
        vec3 fall = normalize(vec3(0.1, -1.0, 0.04));
        vec3 c = ahead(0.36);
        vec3 p = wrapBox(aSeed.xyz * uBox + fall * uTime * (95.0 + 40.0 * aSeed.w), c);
        vec3 q = abs(p - c) / (uBox * 0.5);
        vA = smoothstep(1.0, 0.7, max(q.x, max(q.y, q.z)));
        vec3 view = cameraPosition - p;
        float d = max(length(view), 0.1);
        vec3 side = normalize(cross(fall, view) + 1e-5);
        float w = max(0.055, d * 0.0011);           // never thinner than a pixel or so
        vA *= smoothstep(5.0, 16.0, d) * (0.055 / w) * (0.5 + 0.5 * aSeed.w);
        p += side * position.x * w * 1.6 + fall * position.y * (3.4 + 3.0 * aSeed.w);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
      fragmentShader: /* glsl */`
      varying vec2 vUv; varying float vA;
      void main() {
        // multisampling reads vUv a little outside these thin quads: without the max a drop would take light away
        float a = max(0.0, 1.0 - abs(vUv.x * 2.0 - 1.0)) * smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.55, vUv.y);
        gl_FragColor = vec4(vec3(0.62, 0.72, 1.0), a * vA * 0.5);${END}
      }`,
    });
    // tiny crowns and rings where drops land
    const k = pick(520, 220, 0);
    if (k) add(quads(k, r, new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), {
      box: [150, 1, 150], blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      vertexShader: /* glsl */`${WRAP}
      attribute vec4 aSeed; varying vec2 vUv; varying float vT; varying float vA;
      void main() {
        float t = uTime * (1.7 + aSeed.z) + aSeed.w * 7.0, n = floor(t);
        vT = fract(t);
        vUv = uv * 2.0 - 1.0;
        vec2 hop = fract(aSeed.xy + n * vec2(0.618, 0.382));
        vec3 c = ahead(0.4);
        vec3 p = wrapBox(vec3(hop.x, 0.0, hop.y) * uBox, vec3(c.x, 0.0, c.z));
        float d = distance(p, cameraPosition);
        vA = (1.0 - vT) * smoothstep(100.0, 45.0, d);
        p.y = 0.16;
        gl_Position = projectionMatrix * viewMatrix * vec4(p + position * (0.5 + 1.5 * vT), 1.0);
      }`,
      fragmentShader: /* glsl */`
      varying vec2 vUv; varying float vT; varying float vA;
      void main() {
        float d = length(vUv);
        float ring = smoothstep(0.35, 0.0, abs(d - 0.75)) * step(d, 1.0) + smoothstep(0.4, 0.0, d) * (1.0 - smoothstep(0.0, 0.3, vT));
        gl_FragColor = vec4(vec3(0.6, 0.7, 1.0), ring * vA * 0.5);${END}
      }`,
    });
  }

  /** Low rolling mist: wide soft cards that fade near the lens, at the ground and with height. */
  function mist(n, { color, sun = color, y = 9, w = 95, h = 26, opacity = 0.3, speed = 2.5 }) {
    if (!n) return null;
    return add(quads(n, r), {
      box: [620, 1, 620], order: 4,
      uniforms: { uNoise: { value: noiseTexture() }, uColor: { value: new THREE.Color(color) }, uSun: { value: new THREE.Color(sun) }, uDir: { value: theme.mist.dir.clone().normalize() }, uM: { value: new THREE.Vector4(w, h, y, opacity) }, uSpeed: { value: speed } },
      vertexShader: /* glsl */`${WRAP}
      uniform vec4 uM; uniform float uSpeed; attribute vec4 aSeed; varying vec2 vUv; varying vec4 vS; varying float vA; varying vec3 vP;
      void main() {
        vUv = uv; vS = aSeed;
        vec3 c = cameraPosition; c.y = 0.0;
        vec3 p = wrapBox(vec3(aSeed.x * uBox.x + uTime * uSpeed * (0.6 + aSeed.z), 0.0, aSeed.y * uBox.z), c);
        vec2 e = abs(p.xz - c.xz) / (uBox.xz * 0.5);
        vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]) + 1e-5);
        float d = distance(p.xz, cameraPosition.xz), k = 0.7 + 0.7 * aSeed.z;
        vA = smoothstep(1.0, 0.75, max(e.x, e.y)) * smoothstep(75.0, 150.0, d) * uM.w;
        p.y = uM.z * (0.7 + 0.8 * aSeed.w);
        p += right * position.x * uM.x * k; p.y += position.y * uM.y * k;
        vP = p;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
      fragmentShader: /* glsl */`
      uniform sampler2D uNoise; uniform vec3 uColor, uSun, uDir; uniform float uTime;
      varying vec2 vUv; varying vec4 vS; varying float vA; varying vec3 vP;
      void main() {
        vec2 q = vUv * 2.0 - 1.0;
        float soft = max(0.0, 1.0 - dot(q, q));
        vec2 n = vUv * vec2(0.42, 0.16) + vS.xy * 7.0;
        float a = texture2D(uNoise, n + vec2(uTime * 0.004, 0.0)).r * 0.65 + texture2D(uNoise, n * 2.7 - vec2(uTime * 0.007, 0.0)).g * 0.35;
        a = smoothstep(0.34, 0.72, a) * soft * soft * vA * smoothstep(0.0, 9.0, vP.y);
        float s = max(dot(normalize(vP - cameraPosition), uDir), 0.0);
        gl_FragColor = vec4(mix(uColor, uSun, s * s * s), a);${END}
      }`,
    });
  }

  /** Tall sky beams far behind the town, swaying from their feet. list: [x, z, colour, phase] */
  function beams(list, { len = 620, width = 34 } = {}) {
    const base = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    const g = quads(list.length, r, base), at = [], co = [], c = new THREE.Color();
    for (const [x, z, color, ph] of list) { at.push(x, z, ph); c.set(color); co.push(c.r, c.g, c.b); }
    g.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(at), 3));
    g.setAttribute('aCol', new THREE.InstancedBufferAttribute(new Float32Array(co), 3));
    add(g, {
      blending: THREE.AdditiveBlending, order: 3, side: THREE.DoubleSide,
      uniforms: { uNoise: { value: noiseTexture() } },
      vertexShader: /* glsl */`${WRAP}
      attribute vec3 aAt, aCol; varying vec2 vUv; varying vec3 vC;
      void main() {
        vUv = uv; vC = aCol;
        vec3 foot = vec3(aAt.x, 14.0, aAt.y);
        vec3 dir = normalize(vec3(sin(uTime * 0.17 + aAt.z) * 0.62, 1.0, cos(uTime * 0.13 + aAt.z * 2.0) * 0.3));
        vec3 side = normalize(cross(dir, cameraPosition - foot) + 1e-5);
        vec3 p = foot + dir * position.y * ${len.toFixed(1)} + side * position.x * mix(3.0, ${width.toFixed(1)}, position.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
      fragmentShader: /* glsl */`
      uniform sampler2D uNoise; uniform float uTime; varying vec2 vUv; varying vec3 vC;
      void main() {
        float x = abs(vUv.x * 2.0 - 1.0), k = 1.0 - x;
        float a = k * k * (0.4 + 0.6 * k) * exp(-vUv.y * 3.0) * smoothstep(1.0, 0.6, vUv.y);
        a *= 0.7 + 0.6 * texture2D(uNoise, vec2(vUv.x * 0.1, vUv.y * 0.9 - uTime * 0.01)).r;
        gl_FragColor = vec4(vC * a * 0.62, 1.0);${END}
      }`,
    });
  }

  /** Gulls: tiny flapping chevrons circling far away. */
  function birds(n, { x, y, z, spread, color }) {
    const base = new THREE.BufferGeometry();
    base.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 1.1, 0, 0, -1.1, -4, 0, -0.6, 0, 0, 1.1, 4, 0, -0.6, 0, 0, -1.1], 3));
    base.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(12), 2));
    add(quads(n, r, base), {
      order: 2, side: THREE.DoubleSide,
      uniforms: { uAt: { value: new THREE.Vector4(x, y, z, spread) }, uColor: { value: new THREE.Color(color) } },
      vertexShader: /* glsl */`${WRAP}
      uniform vec4 uAt; attribute vec4 aSeed;
      void main() {
        float a = uTime * (0.05 + 0.04 * aSeed.x) + aSeed.y * 6.28318, R = uAt.w * (0.35 + 0.65 * aSeed.z);
        vec3 p = position;
        float beat = sin(uTime * (6.0 + 3.0 * aSeed.w) + aSeed.x * 40.0) * smoothstep(-0.4, 0.5, sin(uTime * 0.7 + aSeed.y * 30.0));
        p.y += abs(p.x) * (0.28 + 0.4 * beat);
        float c = cos(a), s = sin(a);
        p = vec3(p.x * c + p.z * -s, p.y, p.x * -s - p.z * c);
        p += uAt.xyz + vec3(c * R, (aSeed.w - 0.5) * uAt.w * 0.35 + sin(uTime * 0.3 + aSeed.x * 9.0) * 4.0, -s * R * 0.6);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
      fragmentShader: `uniform vec3 uColor; void main() { gl_FragColor = vec4(uColor, 0.85);${END}\n}`,
    });
  }

  /** A blimp drifting far over the city: painted light, so it stays a soft silhouette. */
  function blimp() {
    const hull = new THREE.SphereGeometry(1, 28, 16).scale(34, 9.5, 9.5), parts = [hull];
    parts.push(new THREE.BoxGeometry(11, 3.2, 4).translate(2, -10.5, 0));
    for (let i = 0; i < 4; i++) parts.push(new THREE.BoxGeometry(11, 9, 0.7).translate(-29, 7, 0).rotateX((i * Math.PI) / 2 + Math.PI / 4));
    const geo = mergeGeometries(parts.map((g) => { const f = g.index ? g.toNonIndexed() : g; f.deleteAttribute('uv'); if (f !== g) g.dispose(); return f; }));
    const p = geo.attributes.position, n = geo.attributes.normal, col = new Float32Array(p.count * 3), c = new THREE.Color(), hot = new THREE.Color(0xff4cb8), cool = new THREE.Color(0x7c90e8);
    for (let i = 0; i < p.count; i++) {
      const ny = n.getY(i), band = Math.abs(p.getY(i) + 0.5) < 1.6 && Math.abs(p.getX(i)) < 24 ? 1 : 0;
      c.set(0x1c1a3a).lerp(cool, Math.max(0, ny) * 0.4).lerp(hot, Math.max(0, -ny) * 0.4 + band * 0.7);
      col.set([c.r, c.g, c.b], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true });
    const m = new THREE.Mesh(geo, mat);
    const lampGeo = new THREE.SphereGeometry(1.1, 8, 6), lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.5, 0.5), fog: false });
    const lamp = new THREE.Mesh(lampGeo, lampMat);
    lamp.position.set(2, -13, 0);
    m.add(lamp);
    group.add(m);
    trash.push(geo, mat, lampGeo, lampMat);
    anims.push((t) => {
      const a = t * 0.018 + 3.5;
      m.position.set(Math.sin(a) * 330, 172 + Math.sin(t * 0.2) * 3, Math.cos(a) * 330);
      m.rotation.y = a;
      lamp.visible = t % 1.4 < 0.22;
    });
  }

  if (id === 'reno') {
    rain();
    mist(pick(46, 22, 0), { color: 0x4c2a70, sun: 0x8c3c84, opacity: 0.42, y: 8 });
    beams([[-250, -330, 0xff4cc0, 0.3], [-120, -420, 0x40d0ff, 2.1], [90, -430, 0xa070ff, 4.0], [260, -320, 0xff4cc0, 5.2], [330, 120, 0x40d0ff, 1.2], [-330, 90, 0xa070ff, 3.1]].slice(0, pick(6, 6, 3)));
    blimp();
  } else if (id === 'sanfrancisco') {
    motes(pick(900, 420, 0), { box: [190, 80, 190], fall: 0.5, drift: 3, size: theme.night ? 0.32 : 0.42, color: theme.night ? 0x88b8ff : 0xffc878, glow: 1, blending: THREE.AdditiveBlending });
    mist(pick(60, 28, 0), theme.night ? { color: 0x3c4c80, sun: 0x7c90c8, opacity: 0.3, y: 9, w: 120, h: 28, speed: 5 } : { color: 0xc89aa0, sun: 0xffc080, opacity: 0.42, y: 10, w: 120, h: 32, speed: 5 });
    birds(low ? 14 : 34, { x: -30, y: 118, z: -290, spread: 150, color: theme.night ? 0x8a94b8 : 0x3a2a3c });
  } else if (id === 'northpole') {
    motes(pick(4200, 1900, 700), { box: [230, 130, 230], fall: 10, drift: 5, size: 0.62, color: 0xdce8ff });
    mist(pick(42, 20, 0), { color: 0x6c98c8, sun: 0x9cc8e0, opacity: 0.34, y: 6, h: 18, speed: 7 });
  }
  // A city can bring its own weather. motes() and mist() return their mesh (null when the quality leaves them out), so a storm can fade its material uniforms in and out.
  layout?.weather?.({ motes, rain, mist, beams, birds, blimp, add, quads, pick, anims, group, trash });

  return {
    group,
    update(dt, t) { for (const f of anims) f(t); },
    dispose() {
      for (const d of trash) d.dispose();
      group.removeFromParent();
    },
  };
}
