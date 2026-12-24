// Sky dome (stars, moon, sunset sun and lit clouds), layered mountain rings and drifting fog banks.
import * as THREE from 'three';
import { rng, radialTexture, lerp } from './util.js';

export function skyMesh(U, { night, moonDir = new THREE.Vector3(0.3, 0.4, -0.8), mid = 0x3a2458, low = 0x120c2a } = {}) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    defines: night ? { NIGHT: 1 } : {},
    uniforms: {
      uTime: U.uTime, uSkyTop: U.uSkyTop, uSkyHor: U.uSkyHor, uSunDir: U.uSunDir,
      uMoonDir: { value: moonDir.clone().normalize() },
      uMid: { value: new THREE.Color(mid) },
      uLow: { value: new THREE.Color(low) },
    },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = position;
        vec4 p = projectionMatrix * viewMatrix * vec4(position * 50.0 + cameraPosition, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime;
      uniform vec3 uSkyTop, uSkyHor, uSunDir, uMoonDir, uMid, uLow;
      varying vec3 vDir;
      float h3(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }
      float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n2(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y);
      }
      float fbm(vec2 p) {
        float s = 0.0, a = 0.5;
        for (int i = 0; i < 5; i++) { s += a * n2(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; }
        return s;
      }
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 col = mix(uSkyHor, uMid, smoothstep(0.0, 0.16, h));
        col = mix(col, uSkyTop, smoothstep(0.12, 0.6, h));
        if (h < 0.0) col = mix(uSkyHor, uLow, smoothstep(0.0, -0.2, h));
      #ifdef NIGHT
        // stars
        if (h > 0.02) {
          for (int i = 0; i < 2; i++) {
            float sc = i == 0 ? 130.0 : 260.0;
            vec3 p = d * sc;
            vec3 ip = floor(p), fp = fract(p) - 0.5;
            float r = h3(ip);
            if (r > (i == 0 ? 0.978 : 0.968)) {
              vec3 off = vec3(h3(ip + 1.3), h3(ip + 2.7), h3(ip + 4.1)) - 0.5;
              float dist = length(fp - off * 0.6);
              float tw = 0.65 + 0.35 * sin(uTime * (1.0 + h3(ip + 9.0) * 4.0) + r * 90.0);
              float star = smoothstep(i == 0 ? 0.2 : 0.16, 0.0, dist) * tw * smoothstep(0.02, 0.2, h);
              col += mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.85, 0.7), h3(ip + 5.0)) * star * (i == 0 ? 1.8 : 0.8);
            }
          }
          // faint milky way
          float band = exp(-pow(dot(d, normalize(vec3(0.8, 0.35, 0.48))) * 4.0, 2.0));
          col += vec3(0.09, 0.08, 0.15) * band * fbm(d.xz * 9.0 + d.y * 5.0) * smoothstep(0.1, 0.4, h);
        }
        // moon with craters and halo
        float md = dot(d, uMoonDir);
        if (md > 0.0) {
          vec3 t1 = normalize(cross(uMoonDir, vec3(0, 1, 0)));
          vec3 t2 = cross(t1, uMoonDir);
          vec2 uv = vec2(dot(d, t1), dot(d, t2)) / 0.036;
          float r = length(uv);
          if (r < 1.02) {
            float crater = fbm(uv * 2.6 + 4.0);
            float shade = 0.75 + 0.25 * sqrt(max(0.0, 1.0 - r * r));
            vec3 moon = mix(vec3(0.62, 0.66, 0.8), vec3(1.25, 1.22, 1.12), smoothstep(0.3, 0.62, crater)) * shade * 1.35;
            col = mix(col, moon, smoothstep(1.02, 0.96, r));
          }
          col += vec3(0.5, 0.55, 0.9) * (pow(md, 900.0) * 0.45 + pow(md, 60.0) * 0.12);
        }
        // neon glow of the city hanging low in the sky
        col += vec3(0.34, 0.07, 0.3) * exp(-max(h, 0.0) * 11.0) * 0.55;
        col += vec3(0.0, 0.1, 0.18) * exp(-max(h, 0.0) * 6.0) * (0.5 + 0.5 * sin(d.x * 3.0));
      #else
        float sd = max(dot(d, uSunDir), 0.0);
        col += vec3(1.0, 0.42, 0.12) * pow(sd, 6.0) * 0.34;
        col += vec3(1.0, 0.62, 0.28) * pow(sd, 90.0) * 0.38;
        col = mix(col, vec3(2.9, 1.7, 0.75), smoothstep(0.99918, 0.99955, sd));
        // streaky clouds lit from below
        if (h > 0.015) {
          vec2 uv = d.xz / (h + 0.11);
          float n = fbm(vec2(uv.x * 0.55, uv.y * 1.7) + vec2(uTime * 0.006, 0.0));
          float n2v = fbm(uv * 2.4 + vec2(uTime * 0.01, 3.0));
          float cl = smoothstep(0.5, 0.74, n * 0.8 + n2v * 0.25) * smoothstep(0.015, 0.09, h) * (1.0 - smoothstep(0.3, 0.62, h));
          vec3 shade = mix(vec3(0.34, 0.13, 0.27), vec3(1.25, 0.52, 0.28), pow(sd, 2.0) * 0.85 + 0.15 * (1.0 - h * 2.0));
          shade = mix(shade, vec3(1.6, 0.95, 0.55), smoothstep(0.62, 0.5, n * 0.8 + n2v * 0.25) * pow(sd, 3.0));
          col = mix(col, shade, cl * 0.9);
        }
      #endif
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -100;
  mesh.name = 'world-sky';
  return mesh;
}

/**
 * A ring of ridgeline around the city. heightAt(angle) gives peak height; colours are baked
 * (rock, snow above the snow line, haze toward the foot), so it needs no lights or fog.
 */
export function mountainRing({ radius, depth = 130, segments = 360, rows = 9, heightAt, rock, rockHi, snow, snowLine = 1e9, haze, hazeAmount = 0.6, base = -8, seed = 4, lightX = 0.6 }) {
  const r = rng(seed);
  // smooth ridge noise made of wrapped octaves
  const oct = [];
  for (const [n, amp] of [[14, 0.34], [37, 0.24], [91, 0.15], [181, 0.08]]) {
    const vals = Array.from({ length: n }, () => r());
    oct.push({ n, amp, vals });
  }
  const noise = (t, o) => {
    const x = t * o.n;
    const i = Math.floor(x) % o.n;
    const f = x - Math.floor(x);
    const a = o.vals[i], b = o.vals[(i + 1) % o.n];
    return lerp(a, b, f) - 0.5;
  };
  const pos = [], col = [], idx = [];
  const cRock = new THREE.Color(rock), cHi = new THREE.Color(rockHi ?? rock), cSnow = new THREE.Color(snow ?? rock), cHaze = new THREE.Color(haze);
  const c = new THREE.Color();
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const ang = t * Math.PI * 2;
    let n = 0;
    for (const o of oct) n += noise(t % 1, o) * o.amp;
    const peak = Math.max(4, heightAt(ang) * (1 + n * 1.55));
    for (let j = 0; j <= rows; j++) {
      const v = j / rows;
      // foot is nearest the city, crest is furthest away
      let jag = 0;
      for (const o of oct) jag += noise((t * (2 + j * 0.37) + j * 0.173) % 1, o) * o.amp;
      const rad = radius + depth * v + (j && j < rows ? jag * 40 : 0);
      const y = base + peak * Math.pow(v, 1.25) + (j && j < rows ? jag * peak * 0.34 : 0);
      pos.push(Math.sin(ang) * rad, y, Math.cos(ang) * rad);
      const streak = 0.5 + 0.5 * Math.sin(ang * 190 + jag * 14 + j);
      c.copy(cRock).lerp(cHi, Math.min(1, Math.max(0, v * 1.2 + jag * 1.6)));
      const line = snowLine - jag * 90 - streak * 22;
      if (y > line) c.lerp(cSnow, Math.min(1, (y - line) / 16));
      c.lerp(cHaze, hazeAmount * Math.pow(1 - v, 1.6));
      col.push(c.r, c.g, c.b);
    }
  }
  const R = rows + 1;
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < rows; j++) {
      const a = i * R + j, b = a + R;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  // faceted: shade every triangle by its slope so ridges and gullies read sharply
  const flat = geo.toNonIndexed();
  geo.dispose();
  const p = flat.attributes.position, cc = flat.attributes.color;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), n = new THREE.Vector3();
  const light = new THREE.Vector3(lightX, 0.55, 0.35).normalize();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1);
    d.fromBufferAttribute(p, i + 2);
    n.subVectors(b, a).cross(d.sub(a)).normalize();
    // make the normal face the city
    if (n.x * a.x + n.z * a.z > 0) n.negate();
    const k = 0.62 + 0.75 * Math.max(0, n.dot(light));
    for (let j = 0; j < 3; j++) cc.setXYZ(i + j, cc.getX(i + j) * k, cc.getY(i + j) * k, cc.getZ(i + j) * k);
  }
  const mesh = new THREE.Mesh(flat, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide }));
  mesh.name = 'world-mountains';
  return mesh;
}

/** Big soft billows that drift and wrap. */
export class FogBanks {
  constructor(group, list, { color = 0xffc9b0, opacity = 0.42 } = {}) {
    this.tex = radialTexture('rgba(255,255,255,0.95)', 'rgba(255,255,255,0)', 128);
    this.items = [];
    const r = rng(77);
    for (const b of list) {
      const m = new THREE.SpriteMaterial({ map: this.tex, color, transparent: true, opacity: opacity * (b.o ?? 1), depthWrite: false, fog: false });
      const s = new THREE.Sprite(m);
      s.position.set(b.x, b.y, b.z);
      s.scale.set(b.w, b.h, 1);
      group.add(s);
      this.items.push({ s, speed: (b.speed ?? 2) * (0.6 + r() * 0.8), x0: b.x, range: b.range ?? 260, phase: r() * 10, base: m.opacity });
    }
  }

  update(t) {
    for (const it of this.items) {
      const R = it.range;
      const off = ((t * it.speed + it.phase * 40) % (R * 2)) - R;
      it.s.position.x = it.x0 + off;
      const edge = 1 - Math.pow(Math.abs(off) / R, 4);
      it.s.material.opacity = it.base * edge * (0.85 + 0.15 * Math.sin(t * 0.3 + it.phase));
    }
  }

  dispose() {
    this.tex.dispose();
    for (const it of this.items) {
      it.s.material.dispose();
      it.s.removeFromParent();
    }
  }
}
