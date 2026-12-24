// FX test bench: renders contact sheets of every effect (dark and bright sky) and a stress test.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createFX } from '../src/fx/index.js';

const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(1);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.info.autoReset = false;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, 16 / 9, 1, 2000);

const hemi = new THREE.HemisphereLight(0xffffff, 0x333344, 1.2);
const sun = new THREE.DirectionalLight(0xffffff, 1.6);
sun.position.set(60, 120, 80);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -90, right: 90, top: 90, bottom: -90, near: 10, far: 400 });
scene.add(hemi, sun);

const groundMat = new THREE.MeshStandardMaterial({ color: 0x33333c, roughness: 0.95 });
const ground = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), groundMat);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);
const grid = new THREE.GridHelper(500, 25, 0x55556a, 0x44444f);
grid.position.y = 0.05;
scene.add(grid);

// 25 m stand-in monster, cat shaped
const standIn = new THREE.Group();
const fur = new THREE.MeshStandardMaterial({ color: 0x2a2732, roughness: 0.8 });
const part = (geo, x, y, z, mat = fur) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  standIn.add(m);
  return m;
};
part(new THREE.CapsuleGeometry(4.6, 7, 8, 18), 0, 11, 0);
part(new THREE.SphereGeometry(4.3, 24, 18), 0, 19.6, 0.6);
part(new THREE.ConeGeometry(1.5, 3.6, 4), -2.4, 23.6, 0.4);
part(new THREE.ConeGeometry(1.5, 3.6, 4), 2.4, 23.6, 0.4);
part(new THREE.CapsuleGeometry(1.6, 4, 6, 10), -2.6, 3.4, 0);
part(new THREE.CapsuleGeometry(1.6, 4, 6, 10), 2.6, 3.4, 0);
part(new THREE.CapsuleGeometry(1.3, 6, 6, 10), -5.8, 12.5, 0.6).rotation.z = -0.35;
part(new THREE.CapsuleGeometry(1.3, 6, 6, 10), 5.8, 12.5, 0.6).rotation.z = 0.35;
const eyeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.4, 0.2) });
part(new THREE.SphereGeometry(0.6, 10, 8), -1.5, 20.4, 4.5, eyeMat);
part(new THREE.SphereGeometry(0.6, 10, 8), 1.5, 20.4, 4.5, eyeMat);
standIn.position.set(-18, 0, 0);
standIn.rotation.y = 0.55;
scene.add(standIn);

// a few buildings for scale
const buildingMat = new THREE.MeshStandardMaterial({ color: 0x6d6a78, roughness: 0.85 });
const winMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.1, 0.75, 0.35) });
const winGeo = new THREE.PlaneGeometry(1.6, 2.2);
const windows = [];
for (const [x, z, w, h] of [[34, -26, 20, 38], [-52, -40, 18, 30], [8, -58, 24, 46], [56, 14, 14, 18]]) {
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), buildingMat);
  b.position.set(x, h / 2, z);
  b.castShadow = b.receiveShadow = true;
  scene.add(b);
  for (let wy = 4; wy < h - 2; wy += 5) {
    for (let wx = -w / 2 + 3; wx < w / 2 - 1; wx += 4) {
      const q = new THREE.Mesh(winGeo, winMat);
      q.position.set(x + wx, wy, z + w / 2 + 0.05);
      q.visible = (wx * 7 + wy * 3 + x) % 5 > 1;
      windows.push(q);
      scene.add(q);
    }
  }
}

const SKIES = {
  dark: { bg: 0x0b0a18, hemi: [0x6a62a8, 0x1a1420, 0.9], sun: [0xb9b0ff, 0.9], ground: 0x2a2a34, building: 0x55526a, windows: true },
  bright: { bg: 0xf2c394, hemi: [0xffe9d0, 0x6a5a50, 1.7], sun: [0xfff0d8, 2.4], ground: 0x8a8078, building: 0xc9b6a2, windows: false },
  day: { bg: 0x9fd2f5, hemi: [0xdcefff, 0x6a6258, 1.8], sun: [0xffffff, 2.4], ground: 0x77777c, building: 0xb8b8c0, windows: false },
};
function setSky(name) {
  const s = SKIES[name];
  scene.background = new THREE.Color(s.bg);
  scene.fog = new THREE.Fog(s.bg, 180, 700);
  hemi.color.set(s.hemi[0]);
  hemi.groundColor.set(s.hemi[1]);
  hemi.intensity = s.hemi[2];
  sun.color.set(s.sun[0]);
  sun.intensity = s.sun[1];
  groundMat.color.set(s.ground);
  buildingMat.color.set(s.building);
  winMat.visible = s.windows;
}

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(640, 360), 0.75, 0.45, 0.85);
composer.addPass(bloom);
composer.addPass(new OutputPass());
let useBloom = true;

function resize(w, h) {
  renderer.setSize(w, h, false);
  composer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

const fx = createFX(scene, camera);

const V = (x, y, z) => new THREE.Vector3(x, y, z);
function look(pos = [0, 46, 100], target = [0, 13, 0]) {
  camera.position.set(...pos);
  camera.lookAt(...target);
  camera.updateMatrixWorld();
}
function render() {
  if (useBloom) composer.render();
  else renderer.render(scene, camera);
}

// ---- effect scenarios -----------------------------------------------------------------------------------
const extras = []; // objects added by a scenario, removed on reset
const tickers = []; // per-frame callbacks (t, dt)
function reset() {
  fx.clear();
  for (const o of extras) scene.remove(o);
  extras.length = 0;
  tickers.length = 0;
  standIn.visible = true;
}
const add = (o) => { extras.push(o); scene.add(o); return o; };

const SCENARIOS = {
  dust: () => { fx.dust(V(2, 0, 8), 1); fx.dust(V(28, 0, 4), 2.2); },
  debris: () => { fx.debris(V(6, 14, 6), { count: 26, size: 1.4, speed: 1 }); fx.debris(V(30, 10, 0), { count: 14, color: 0xb5523a, size: 1.6 }); },
  explosion: () => { fx.explosion(V(8, 7, 8), 1.6); },
  explosionSmall: () => { fx.explosion(V(-2, 10, 10), 1); fx.explosion(V(26, 4, 16), 0.6); },
  sparks: () => { fx.sparks(V(0, 16, 6), V(1, 0.3, 0), 0xffc050, 36); fx.sparks(V(24, 10, 6), null, 0x66d0ff, 30); },
  impactLight: () => { fx.impact(V(-9, 15, 5), { heavy: false }); },
  impactHeavy: () => { fx.impact(V(-9, 14, 5), { heavy: true }); },
  impactColor: () => { fx.impact(V(-9, 15, 5), { heavy: false, color: 0x39c6ff }); fx.impact(V(20, 14, 8), { heavy: true, color: 0xff2a50 }); },
  shockwave: () => { fx.shockwave(V(0, 0, 8), { radius: 34, duration: 0.6 }); },
  sonic: () => { fx.sonicCone(V(-13, 19, 4), V(1, -0.12, 0.18), { length: 62, color: 0xffd070 }); },
  fire: () => { fx.fire(V(10, 0, 10), 1.3, 6); fx.fire(V(34, 38, -16), 1.6, 6); },
  smoke: () => { fx.smoke(V(12, 0, 8), 1.4, 7); },
  splash: () => { fx.splash(V(12, 0, 12), 1.3); },
  glass: () => { fx.glass(V(6, 18, 12), 60); fx.glass(V(30, 24, -12), 30); },
  beam: () => {
    const b = fx.beam({ color: 0xffb020, radius: 1.6 });
    const from = V(-15.6, 20.4, 4), to = V(26, 16, -16);
    tickers.push(() => b.set(from, to));
  },
  beamOthers: () => {
    const a = fx.beam({ color: 0x39c6ff, radius: 1.6 });
    const b = fx.beam({ color: 0xff2040, radius: 3 });
    tickers.push(() => {
      a.set(V(-15, 18, 4), V(30, 0.5, 26));
      b.set(V(-48, 34, -10), V(50, 6, -6));
    });
  },
  aura: () => { fx.aura(standIn, { color: 0xff2a48, height: 25, radius: 7 }); },
  auraPurple: () => { fx.aura(standIn, { color: 0xa040ff, height: 25, radius: 7 }); },
  trail: () => {
    const make = (type, color, r, h, speed, phase) => {
      const o = add(fx.projectileMesh(type));
      const prev = V(0, 0, 0);
      const place = (t) => {
        const a = t * speed + phase;
        o.position.set(Math.cos(a) * r + 6, h + Math.sin(a * 1.7) * 6, Math.sin(a) * r * 0.55 + 8);
        o.lookAt(prev.copy(o.position).add(V(-Math.sin(a), 0.1 * Math.cos(a * 1.7), Math.cos(a) * 0.55)));
      };
      place(0);
      fx.trail(o, { color });
      tickers.push(place);
    };
    make('missile', 0xff9040, 30, 22, 2.6, 0.4);
    make('boulder', 0xbfe8ff, 22, 9, -2.2, 2.4);
    make('hairball', 0xa060ff, 16, 34, 3.1, 4);
  },
  projectiles: () => {
    standIn.visible = false;
    ['bubble', 'boulder', 'dustbomb', 'shell', 'missile', 'hairball'].forEach((type, i) => {
      const o = add(fx.projectileMesh(type));
      o.position.set((i % 3) * 13 - 13, 17 - Math.floor(i / 3) * 10, 0);
      o.rotation.y = Math.PI / 2 - 0.45;
      fx.text(V((i % 3) * 13 - 13, 9.5 - Math.floor(i / 3) * 10, 0), type, { size: 0.55, color: 0xffffff });
    });
  },
  text: () => {
    fx.text(V(-14, 24, 6), '42');
    fx.text(V(12, 20, 8), '128!', { color: 0xff5030, size: 1.3 });
    fx.text(V(30, 14, 4), '+500', { color: 0x60ff90 });
    fx.text(V(4, 6, 14), 'COMBO x7', { color: 0x70d0ff, size: 0.9 });
    fx.text(V(-30, 12, 10), '-15', { color: 0xffffff, size: 0.8 });
  },
  collapse: () => {
    const p = V(20, 0, 6);
    let next = 0;
    tickers.push((t) => {
      if (t >= next && t < 0.5) {
        next += 0.1;
        const h = 24 - t * 40;
        fx.dust(V(p.x + (Math.random() - 0.5) * 16, Math.max(0, h), p.z + (Math.random() - 0.5) * 10), 1.8);
        fx.debris(V(p.x + (Math.random() - 0.5) * 12, Math.max(4, h), p.z), { count: 16, size: 1.7, speed: 0.8 });
        fx.glass(V(p.x, Math.max(6, h), p.z + 8), 20);
      }
    });
  },
};

function simulate(name, t, dt = 1 / 60) {
  reset();
  SCENARIOS[name]();
  let time = 0;
  for (const f of tickers) f(0, 0);
  fx.update(0);
  render();
  const steps = Math.round(t / dt);
  for (let i = 0; i < steps; i++) {
    time += dt;
    for (const f of tickers) f(time, dt);
    fx.update(dt);
    if (i % 6 === 5) scene.updateMatrixWorld(); // flush periodically like real rendering would
  }
}

/** Contact sheet: rows = skies, columns = moments. Returns a PNG data URL. */
function sheet(name, times, { skies = ['dark', 'bright'], tile = [640, 360], cam, target, bloom: bl = true } = {}) {
  const [w, h] = tile;
  resize(w, h);
  useBloom = bl;
  const out = document.createElement('canvas');
  out.width = w * times.length;
  out.height = h * skies.length;
  const g = out.getContext('2d');
  skies.forEach((sky, row) => {
    times.forEach((t, col) => {
      setSky(sky);
      look(cam, target);
      simulate(name, t);
      render();
      g.drawImage(canvas, col * w, row * h, w, h);
      g.font = 'bold 16px Arial';
      g.fillStyle = '#000';
      g.fillText(`${name}  t=${t}s  ${sky}`, col * w + 9, row * h + 21);
      g.fillStyle = '#fff';
      g.fillText(`${name}  t=${t}s  ${sky}`, col * w + 8, row * h + 20);
      g.strokeStyle = '#000';
      g.strokeRect(col * w, row * h, w, h);
    });
  });
  useBloom = true;
  return out.toDataURL('image/png');
}

/** Sustained worst-case load. Returns frame timings with the GPU forced to finish each frame. */
async function stress(frames = 360, { effects = true } = {}) {
  resize(1920, 1080);
  setSky('dark');
  look([0, 70, 150], [0, 12, 0]);
  reset();
  const gl = renderer.getContext();
  const pixel = new Uint8Array(4);
  const rand = (a) => (Math.random() - 0.5) * a;
  const beams = [], movers = [];
  if (effects) {
    for (let i = 0; i < 6; i++) beams.push(fx.beam({ color: [0xffb020, 0x39c6ff, 0xff2040][i % 3], radius: 1.8 }));
    for (let i = 0; i < 6; i++) {
      const o = add(new THREE.Object3D());
      o.position.set(rand(110), 0, rand(70));
      fx.aura(o, { color: i % 2 ? 0xff2a48 : 0xa040ff });
    }
    for (let i = 0; i < 20; i++) {
      const o = add(fx.projectileMesh(['bubble', 'boulder', 'dustbomb', 'shell', 'missile', 'hairball'][i % 6]));
      fx.trail(o, {});
      movers.push(o);
    }
    for (let i = 0; i < 10; i++) fx.fire(V(rand(140), 0, rand(90)), 1.2, 30);
  }
  const total = [], cpu = [];
  let peak = null, calls = 0, tris = 0, image = '';
  for (let f = 0; f < frames; f++) {
    const time = f / 60;
    renderer.info.reset();
    const t0 = performance.now();
    if (effects) {
      beams.forEach((b, i) => b.set(V(Math.cos(i + time) * 55, 22, Math.sin(i + time) * 35), V(rand(3) + i * 12 - 30, 2, rand(3))));
      movers.forEach((o, i) => o.position.set(Math.cos(time * 2 + i) * (20 + i * 3), 8 + i, Math.sin(time * 2 + i) * (15 + i * 2)));
      if (f % 4 === 0) fx.explosion(V(rand(130), 3 + Math.random() * 20, rand(80)), 0.8 + Math.random());
      if (f % 6 === 0) fx.shockwave(V(rand(110), 0, rand(70)), { radius: 30 });
      if (f % 5 === 0) fx.impact(V(rand(100), 12, rand(60)), { heavy: f % 2 === 0 });
      if (f % 9 === 0) fx.debris(V(rand(100), 12, rand(60)), { count: 30, size: 1.4 });
      if (f % 7 === 0) fx.dust(V(rand(120), 0, rand(80)), 2);
      if (f % 11 === 0) fx.glass(V(rand(100), 18, rand(60)), 50);
      if (f % 13 === 0) fx.splash(V(rand(100), 0, rand(60)), 1);
      if (f % 17 === 0) fx.sonicCone(V(rand(60), 20, 20), V(rand(1), 0, rand(1) + 0.01), {});
      if (f % 3 === 0) fx.text(V(rand(100), 18, rand(60)), String((Math.random() * 999) | 0), {});
      if (f % 10 === 0) fx.shake(2, 0.3);
    }
    fx.update(1 / 60);
    const t1 = performance.now();
    render();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    const t2 = performance.now();
    if (f >= 60) {
      total.push(t2 - t0);
      cpu.push(t1 - t0);
    }
    calls = Math.max(calls, renderer.info.render.calls);
    tris = Math.max(tris, renderer.info.render.triangles);
    if (f === frames - 1) { peak = fx.stats(); image = canvas.toDataURL('image/png'); } // before yielding, or the buffer is gone
    if (f % 30 === 29) await new Promise((r) => setTimeout(r, 0));
  }
  const q = (a, p) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * p)];
  const avg = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  return {
    frame: { avg: avg(total), p50: q(total, 0.5), p95: q(total, 0.95), max: q(total, 1) },
    cpu: { avg: avg(cpu), p95: q(cpu, 0.95), max: q(cpu, 1) },
    calls, tris, peak, image,
  };
}

/** API robustness: odd arguments, double stops, clear and dispose, then a fresh instance. */
function robustness() {
  const problems = [];
  const attempt = (label, fn) => { try { fn(); } catch (e) { problems.push(`${label}: ${e.message}`); } };
  attempt('no-args', () => {
    fx.dust(); fx.debris(); fx.explosion(); fx.sparks(); fx.impact(); fx.shockwave(); fx.sonicCone(); fx.fire();
    fx.smoke(); fx.splash(); fx.glass(); fx.text(); fx.shake(); fx.aura(); fx.trail(); fx.getShake();
  });
  attempt('minimal', () => {
    const p = V(0, 5, 0), lit = { x: 1, y: 2, z: 3 };
    fx.dust(p); fx.debris(p); fx.debris(lit, { color: '#ff0000' }); fx.explosion(p); fx.sparks(p); fx.sparks(p, V(0, 0, 0));
    fx.impact(lit); fx.shockwave(p); fx.sonicCone(p, V(0, 1, 0)); fx.fire(p); fx.smoke(p); fx.splash(p); fx.glass(p);
    fx.text(p, 12); fx.text(p, 'héllo ~ world'); fx.projectileMesh('nonsense');
  });
  attempt('handles', () => {
    const b = fx.beam(); b.stop(); b.stop(); b.set(V(0, 0, 0), V(1, 1, 1));
    const many = Array.from({ length: 20 }, () => fx.beam({ color: '#00ff00' }));
    for (const h of many) h.set(V(0, 5, 0), V(0, 5, 0));
    fx.update(1 / 60);
    for (const h of many) h.stop();
    const o = add(new THREE.Object3D());
    const hs = Array.from({ length: 40 }, (_, i) => (i % 2 ? fx.aura(o) : fx.trail(o)));
    fx.update(1 / 60);
    scene.remove(o);
    for (let i = 0; i < 60; i++) fx.update(1 / 60);
    if (fx.stats().followers !== 0) problems.push(`followers not auto-released after removal: ${fx.stats().followers}`);
    for (const h of hs) h.stop();
  });
  attempt('many', () => {
    for (let i = 0; i < 300; i++) fx.explosion(V(i % 20, 3, i % 7), 1);
    for (let i = 0; i < 200; i++) { fx.text(V(0, 10, 0), '9999999'); fx.fire(V(i, 0, 0)); }
    fx.update(0.5); fx.update(-1); fx.update(NaN); fx.update(0);
    render();
  });
  attempt('clear', () => {
    fx.clear(); fx.update(1 / 60); render();
    const s = fx.stats();
    if (Object.values(s).some((n) => n !== 0)) problems.push(`not empty after clear: ${JSON.stringify(s)}`);
  });
  attempt('drain', () => {
    fx.explosion(V(0, 5, 0), 2); fx.text(V(0, 5, 0), '1'); fx.shockwave(V(0, 0, 0));
    for (let i = 0; i < 600; i++) { fx.update(1 / 30); if (i % 20 === 0) scene.updateMatrixWorld(); }
    scene.updateMatrixWorld();
    const s = fx.stats();
    if (Object.values(s).some((n) => n !== 0)) problems.push(`effects did not expire: ${JSON.stringify(s)}`);
  });
  attempt('other quality', () => {
    for (const quality of ['medium', 'low']) {
      const f = createFX(scene, camera, { quality });
      f.explosion(V(0, 5, 0)); f.beam().set(V(0, 0, 0), V(5, 5, 5)); f.update(1 / 60); render(); f.dispose();
    }
  });
  return problems;
}

function shakeProbe() {
  reset();
  const out = V(0, 0, 0), prev = V(0, 0, 0);
  let maxStep = 0, maxLen = 0;
  const trace = [];
  fx.shake(3, 0.5);
  for (let i = 0; i < 45; i++) {
    fx.update(1 / 60);
    fx.getShake(out);
    if (i > 0) maxStep = Math.max(maxStep, out.distanceTo(prev)); // the first frame is the intentional jolt
    maxLen = Math.max(maxLen, out.length());
    if (i % 5 === 0) trace.push(+out.length().toFixed(2));
    prev.copy(out);
  }
  return { maxStep, maxLen, end: out.length(), trace };
}

resize(640, 360);
setSky('dark');
look();
window.__test = { sheet, stress, robustness, shakeProbe, scenarios: Object.keys(SCENARIOS), renderer, scene };
window.__done = true;
