// The monster-select backdrop: chosen monsters turn slowly on lit podiums.
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { createMonster } from '../monsters/index.js';
import { rosterById } from '../monsters/roster.js';
import { damp } from '../core/math.js';
import { noiseTexture } from '../world/sky.js';

/** Night skyline painted once: glow, haze, three layers of towers with lit windows, and a giant paw moon. */
function backdrop() {
  const W = 2400, H = 640, HZ = 600, canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d');
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const lin = (stops, y0, y1) => { const l = g.createLinearGradient(0, y0, 0, y1); for (const [o, c] of stops) l.addColorStop(o, c); return l; };
  const glow = (x, y, r, c0, c1 = 'rgba(0,0,0,0)') => { const l = g.createRadialGradient(x, y, 0, x, y, r); l.addColorStop(0, c0); l.addColorStop(1, c1); g.fillStyle = l; g.fillRect(x - r, y - r, r * 2, r * 2); };
  g.fillStyle = lin([[0, '#04030f'], [0.45, '#150a35'], [0.78, '#4a1a58'], [0.93, '#8a3064'], [1, '#2a1030']], 0, H);
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(200,215,255,${0.15 + rand() * 0.6})`; const k = rand() < 0.1 ? 2 : 1; g.fillRect(rand() * W, rand() * HZ * 0.7, k, k); }
  g.globalCompositeOperation = 'lighter';
  glow(W / 2, 250, 460, 'rgba(120,70,220,0.34)');
  // the paw moon
  g.fillStyle = 'rgba(190,160,255,0.16)';
  g.beginPath(); g.arc(W / 2, 250, 180, 0, 7); g.fill();
  g.fillStyle = 'rgba(190,150,255,0.13)';
  g.beginPath(); g.ellipse(W / 2, 300, 72, 58, 0, 0, 7); g.fill();
  for (const [x, y, a] of [[-88, 222, -0.4], [-34, 176, -0.12], [34, 176, 0.12], [88, 222, 0.4]]) { g.beginPath(); g.ellipse(W / 2 + x, y, 25, 36, a, 0, 7); g.fill(); }
  glow(180, HZ, 520, 'rgba(255,60,170,0.30)');
  glow(W - 180, HZ, 520, 'rgba(40,170,255,0.24)');
  g.globalCompositeOperation = 'source-over';
  for (const [c, hMin, hVar, w0, lit, foot] of [['#2a1446', 110, 270, 34, 0.10, '#5a2358'], ['#170c30', 60, 210, 46, 0.18, '#3a1746'], ['#0a0618', 20, 130, 64, 0.22, '#170a22']]) {
    for (let x = -20; x < W;) {
      const w = w0 + rand() * w0 * 1.3, mid = Math.abs(x + w / 2 - W / 2) / (W / 2), h = (hMin + rand() * hVar) * (0.4 + 0.9 * mid);
      g.fillStyle = lin([[0, c], [1, foot]], HZ - h, HZ + 10);
      g.fillRect(x, HZ - h, w - 3, h + 60);
      if (rand() < 0.35) g.fillRect(x + w * 0.45, HZ - h - 26 * rand() - 8, 2, 40);
      const hue = ['255,196,120', '255,170,210', '150,215,255'][(rand() * 3) | 0];
      for (let y = HZ - h + 8; y < HZ - 6; y += 10) for (let wx = x + 5; wx < x + w - 9; wx += 8) if (rand() < lit) { g.fillStyle = `rgba(${hue},${0.25 + rand() * 0.6})`; g.fillRect(wx, y, 4, 5); }
      if (rand() < 0.25) { g.fillStyle = `rgba(${['255,60,180', '60,210,255', '255,180,60'][(rand() * 3) | 0]},0.85)`; g.fillRect(x, HZ - h, w - 3, 2); }
      x += w + 2;
    }
  }
  g.fillStyle = lin([[0, 'rgba(120,40,120,0)'], [0.6, 'rgba(110,40,120,0.6)'], [1, 'rgba(34,10,40,1)']], HZ - 90, HZ + 40);
  g.fillRect(0, HZ - 90, W, H);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const OUT = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;

/** Black glass: a mirror (high tier) or just light pools, broken up by tile seams and scuffs. */
function floorShader(mirror) {
  return {
    name: 'StageFloor',
    defines: mirror ? { MIRROR: 1 } : {},
    uniforms: {
      color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: new THREE.Matrix4() }, uNoise: { value: noiseTexture() },
      uSlot: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, uSlotCol: { value: Array.from({ length: 4 }, () => new THREE.Color(0, 0, 0)) },
    },
    vertexShader: `
      uniform mat4 textureMatrix; varying vec4 vR; varying vec3 vW;
      void main() { vR = textureMatrix * vec4(position, 1.0); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `
      uniform sampler2D tDiffuse, uNoise; uniform vec4 uSlot[4]; uniform vec3 uSlotCol[4]; varying vec4 vR; varying vec3 vW;
      void main() {
        float n = texture2D(uNoise, vW.xz * 0.008).r, m = texture2D(uNoise, vW.xz * 0.05).b;
        vec2 cell = vW.xz / 14.0, fw = max(fwidth(cell), 1e-4), e = abs(fract(cell - 0.5) - 0.5);
        float seam = 1.0 - min(smoothstep(0.0, 1.5 * fw.x + 0.006, e.x), smoothstep(0.0, 1.5 * fw.y + 0.006, e.y));
        vec3 V = normalize(cameraPosition - vW);
        float fres = 0.22 + 0.78 * pow(1.0 - clamp(V.y, 0.0, 1.0), 4.0), dist = length(vW.xz);
        vec3 col = vec3(0.012, 0.008, 0.024);
        for (int i = 0; i < 4; i++) {
          float d = distance(vW.xz, uSlot[i].xz);
          // light spilling from the ring, then the soft edge of the spotlight
          col += uSlotCol[i] * (0.55 * exp(-max(0.0, d - 14.0) * 0.16) + 0.10 * smoothstep(44.0, 14.0, d)) * (0.55 + 0.6 * n);
        }
        #ifdef MIRROR
          vec2 uv = vR.xy / max(vR.w, 1e-4) + (vec2(n, m) - 0.5) * 0.008;
          float b = 0.0016 + 0.004 * m;
          vec3 r = texture2D(tDiffuse, uv).rgb * 0.34 + (texture2D(tDiffuse, uv + vec2(b, b * 1.4)).rgb + texture2D(tDiffuse, uv + vec2(-b, b * 2.6)).rgb + texture2D(tDiffuse, uv + vec2(b, -b)).rgb) * 0.22;
          col += min(r, vec3(3.0)) * fres * (0.75 + 0.35 * m);
        #else
          col += vec3(0.20, 0.06, 0.22) * fres * smoothstep(20.0, 160.0, dist) * (0.6 + 0.6 * n);
        #endif
        col *= 1.0 - 0.6 * seam;
        // far floor melts into the haze under the skyline
        col = mix(col, vec3(0.05, 0.012, 0.06), smoothstep(110.0, 190.0, dist) * 0.8);
        gl_FragColor = vec4(col, 1.0);${OUT}
      }`,
  };
}

/** A soft shaft of light: brightest at the lamp, thin at the edges, with slow dust moving through. */
function coneMaterial(color, strength, uTime) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uColor: { value: new THREE.Color(color) }, uK: { value: strength }, uTime, uNoise: { value: noiseTexture() } },
    vertexShader: `varying vec2 vUv; varying vec3 vN, vV;
      void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uColor; uniform float uK, uTime; uniform sampler2D uNoise; varying vec2 vUv; varying vec3 vN, vV;
      void main() {
        float e = abs(dot(normalize(vN + 1e-5), normalize(vV + 1e-5)));
        float a = e * e * (0.25 + 0.75 * vUv.y * vUv.y) * smoothstep(0.0, 0.3, vUv.y);
        a *= 0.6 + 0.8 * texture2D(uNoise, vec2(vUv.x * 2.0 + uTime * 0.008, vUv.y * 0.6 + uTime * 0.012)).r;
        gl_FragColor = vec4(uColor * a * uK, 1.0);${OUT}
      }`,
  });
}

function floatingDust(n, uTime) {
  const geo = new THREE.BufferGeometry(), p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { p[i * 3] = (Math.random() - 0.5) * 170; p[i * 3 + 1] = Math.random() * 64; p[i * 3 + 2] = Math.random() * 90 - 45; }
  geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const uPx = { value: 900 };
  const m = new THREE.Points(geo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime, uPx },
    vertexShader: `uniform float uTime, uPx; varying float vA;
      void main() {
        vec3 p = position; float s = fract(position.x * 7.13 + position.z);
        p.y = mod(p.y + uTime * (0.5 + s), 64.0); p.x += sin(uTime * 0.3 + s * 30.0) * 3.0; p.z += cos(uTime * 0.23 + s * 50.0) * 3.0;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vA = (0.3 + 0.7 * sin(uTime * (0.6 + s) + s * 40.0) * sin(uTime * 0.4 + s * 9.0)) * smoothstep(64.0, 48.0, p.y) * smoothstep(0.0, 6.0, p.y);
        gl_PointSize = clamp((0.22 + 0.4 * s) * projectionMatrix[1][1] * uPx * 0.5 / max(-mv.z, 1.0), 1.5, 14.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying float vA;
      void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(1.0, 0.82, 0.62) * smoothstep(0.5, 0.05, d) * max(vA, 0.0) * 0.55, 1.0);${OUT} }`,
  }));
  m.frustumCulled = false;
  m.onBeforeRender = (r) => { uPx.value = r.getContext().drawingBufferHeight; };
  return m;
}

export function createStage(quality = 'high') {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05030e);
  // the skyline curves around the back of the set, so it parallaxes and shows in the floor
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(190, 190, 124, 48, 1, true, Math.PI * 0.5, Math.PI), new THREE.MeshBasicMaterial({ map: backdrop(), side: THREE.BackSide }));
  wall.position.y = 55;
  scene.add(wall);
  const camera = new THREE.PerspectiveCamera(32, 16 / 9, 1, 1200);
  const uTime = { value: 0 };
  scene.userData.look = {
    sunDir: new THREE.Vector3(0.3, 0.75, 0.6).normalize(), sunColor: new THREE.Color(0xfff0dc), rays: 0, envSky: null, envIntensity: 0.4,
    grade: { lift: [0.002, -0.002, 0.01], gamma: [1, 0.99, 1.03], gain: [1.04, 1, 1.05], saturation: 1.1, contrast: 1.08, vignette: 0.36 },
  };
  scene.add(new THREE.HemisphereLight(0x8c9cff, 0x401c48, 0.75));
  const key = new THREE.DirectionalLight(0xfff0dc, 2.7);
  key.position.set(34, 95, 78);
  key.castShadow = true;
  Object.assign(key.shadow.camera, { left: -90, right: 90, top: 60, bottom: -40, near: 20, far: 240 });
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.6;
  scene.add(key);
  const rimA = new THREE.DirectionalLight(0xa060ff, 4.4);
  rimA.position.set(-70, 46, -60);
  const rimB = new THREE.DirectionalLight(0xff7a48, 3.6);
  rimB.position.set(70, 30, -55);
  scene.add(rimA, rimB);

  // ---- what depends on the quality setting: the floor, the back lights, the dust and the shadow map
  const floorGeo = new THREE.CircleGeometry(400, 64);
  const shaftGeo = new THREE.CylinderGeometry(1.5, 17, 150, 28, 1, true).translate(0, -75, 0);
  let floor, pools, dust = null, shafts = [];

  function dress() {
    const high = quality === 'high', low = quality === 'low';
    key.shadow.mapSize.set(high ? 2048 : 1024, high ? 2048 : 1024);
    key.shadow.radius = 1;
    // glossy floor: a true mirror on high, painted light pools elsewhere
    const look = floorShader(high);
    floor = high ? new Reflector(floorGeo, { textureWidth: 1024, textureHeight: 576, clipBias: 0.003, multisample: 0, shader: look }) : new THREE.Mesh(floorGeo, new THREE.ShaderMaterial(look));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -2.1;
    scene.add(floor);
    pools = floor.material.uniforms;

    // back lights crossing behind the line-up
    if (low) return;
    for (const [x, c, tilt] of [[-92, 0xff3fa8, 0.42], [-48, 0x7a50ff, 0.2], [48, 0x3f8cff, -0.2], [92, 0x2fd8ff, -0.42]]) {
      const m = new THREE.Mesh(shaftGeo, coneMaterial(c, 0.36, uTime));
      m.position.set(x, 104, -70);
      m.rotation.z = tilt;
      m.userData.tilt = tilt;
      shafts.push(m);
      scene.add(m);
    }
    dust = floatingDust(high ? 420 : 200, uTime);
    scene.add(dust);
  }

  function undress() {
    scene.remove(floor, ...shafts);
    if (floor.isReflector) floor.dispose(); // its picture and its material
    else floor.material.dispose();
    for (const m of shafts) m.material.dispose();
    shafts = [];
    if (dust) {
      scene.remove(dust);
      dust.geometry.dispose();
      dust.material.dispose();
      dust = null;
    }
    key.shadow.map?.dispose();
    key.shadow.map = null;
  }
  dress();

  const podiumGeo = new THREE.CylinderGeometry(13.5, 15, 2, 48);
  const ringGeo = new THREE.TorusGeometry(13.6, 0.32, 8, 64);
  const podiumMat = new THREE.MeshStandardMaterial({ color: 0x1a1430, roughness: 0.3, metalness: 0.55 });
  const coneGeo = new THREE.CylinderGeometry(3, 17, 74, 40, 1, true).translate(0, 36, 0);
  const slots = [];
  const white = new THREE.Color(1, 1, 1);
  let time = 0;
  // Where on screen (fractions) the menu leaves room for the monsters.
  const region = { x0: 0.12, x1: 0.88, y0: 0.1, y1: 0.82 };

  function makeSlot() {
    const group = new THREE.Group();
    const podium = new THREE.Mesh(podiumGeo, podiumMat);
    podium.position.y = -1.05;
    podium.receiveShadow = true;
    const ringMat = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xffffff, emissiveIntensity: 2.6 });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    const cone = new THREE.Mesh(coneGeo, coneMaterial(0xffffff, 0.17, uTime));
    cone.renderOrder = 3;
    cone.visible = quality !== 'low';
    group.add(podium, ring, cone);
    scene.add(group);
    return { group, ringMat, cone, model: null, id: null, variant: 0, age: 0, costume: null, locked: false };
  }

  function drop(slot) {
    if (slot.model) {
      slot.model.dispose();
      slot.model.root.removeFromParent();
    }
    slot.model = null;
    slot.id = null;
    slot.costume = null;
    slot.locked = false;
  }

  /** Put on what the slot asks for; only the clothes change, the monster carries on with what it was doing. */
  function wear(slot, want) {
    const id = want?.id || null, locked = !!id && !!want.locked;
    if (slot.costume === id && slot.locked === locked) return;
    slot.costume = id;
    slot.locked = locked;
    slot.model.setCostume?.(id, { locked });
  }

  /** costumes: per id null or { id, locked }. */
  function set(ids = [], area = null, costumes = []) {
    if (area && area.x1 > area.x0 && area.y1 > area.y0) Object.assign(region, area);
    const list = ids.filter(Boolean).slice(0, 4); // (the select screen never sends gaps, so costumes line up)
    const seen = {};
    for (let i = 0; i < Math.max(list.length, slots.length); i++) {
      if (i >= list.length) {
        drop(slots[i]);
        slots[i].group.visible = false;
        continue;
      }
      const slot = slots[i] || (slots[i] = makeSlot());
      const def = rosterById(list[i]);
      const variant = seen[def.id] || 0;
      seen[def.id] = variant + 1;
      slot.group.visible = true;
      if (slot.id === def.id && slot.variant === variant) { wear(slot, costumes?.[i]); continue; }
      drop(slot);
      slot.id = def.id;
      slot.variant = variant;
      slot.age = 0;
      slot.ringMat.emissive.set(def.color);
      slot.cone.material.uniforms.uColor.value.set(def.color).lerp(white, 0.55);
      slot.model = createMonster(def.id, { variant, quality });
      wear(slot, costumes?.[i]);
      slot.model.play('taunt', { duration: 1.4, fade: 0 });
      slot.group.add(slot.model.root);
    }
    layout();
  }

  /** Rebuild what the quality setting changes; the line-up, its turning and the camera carry on. */
  function setQuality(next) {
    if (next === quality) return;
    quality = next;
    undress();
    dress();
    for (const s of slots) {
      s.cone.visible = quality !== 'low';
      if (!s.model) continue;
      const { id, variant, costume, locked } = s, turn = s.model.root.rotation.y;
      drop(s);
      s.id = id;
      s.model = createMonster(id, { variant, quality });
      wear(s, { id: costume, locked });
      if (s.age > 1.5) s.model.play('idle', { fade: 0 });
      else s.model.play('taunt', { duration: 1.4, fade: 0 });
      s.model.root.rotation.y = turn;
      s.group.add(s.model.root);
    }
  }

  const count = () => slots.filter((s) => s.id).length;

  function layout() {
    const n = count();
    const spacing = n <= 2 ? 46 : n === 3 ? 40 : 35;
    let i = 0;
    for (const s of slots) if (s.id) s.group.position.x = (i++ - (n - 1) / 2) * spacing;
  }

  /** Camera distance at which the line-up fills the free region, and the offset that centres it there. */
  function frame() {
    const n = Math.max(1, count());
    const spacing = n <= 2 ? 46 : n === 3 ? 40 : 35;
    const width = (n - 1) * spacing + 30;
    const tanV = Math.tan((camera.fov * Math.PI) / 360);
    const w = region.x1 - region.x0, h = region.y1 - region.y0;
    const d = Math.max(34 / (2 * tanV * h), width / (2 * tanV * camera.aspect * w), 66);
    return { d, lookY: 14, cx: region.x0 + region.x1 - 1, cy: 1 - region.y0 - region.y1 };
  }

  return {
    scene,
    camera,
    set,
    setQuality,
    get count() { return count(); },
    aspect: 16 / 9,
    resize(aspect) {
      this.aspect = aspect;
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    },
    update(dt) {
      time += dt;
      uTime.value = time;
      for (let i = 0; i < shafts.length; i++) shafts[i].rotation.z = shafts[i].userData.tilt + Math.sin(time * 0.35 + i * 1.7) * 0.12;
      for (let i = 0; i < 4; i++) {
        const s = slots[i];
        pools.uSlot.value[i].set(s?.group.position.x ?? 0, 0, 0, 0);
        if (s?.id) pools.uSlotCol.value[i].copy(s.ringMat.emissive);
        else pools.uSlotCol.value[i].setRGB(0, 0, 0);
      }
      for (const s of slots) {
        if (!s.model) continue;
        s.age += dt;
        // Face the player first, then start turning to show off the whole monster.
        s.model.root.rotation.y = s.age < 1.6 ? -0.25 : -0.25 + (s.age - 1.6) * 0.5;
        if (s.age > 1.5 && s.model.anim !== 'idle') s.model.play('idle', { fade: 0.25 });
        s.model.update(dt, { speed: 0, vy: 0, grounded: true });
      }
      const { d, lookY, cx, cy } = frame();
      const k = 1 - Math.exp(-6 * dt);
      camera.position.x = Math.sin(time * 0.23) * 3;
      camera.position.y = damp(camera.position.y, lookY + d * 0.14, 8, dt);
      camera.position.z += (d - camera.position.z) * k;
      camera.lookAt(0, lookY, 0);
      camera.setViewOffset(1, 1, -cx / 2, cy / 2, 1, 1);
      // setViewOffset redefines the aspect from the full size, so restore it.
      camera.aspect = this.aspect;
      camera.updateProjectionMatrix();
    },
    clear() {
      for (const s of slots) {
        drop(s);
        s.group.visible = false;
      }
    },
  };
}
