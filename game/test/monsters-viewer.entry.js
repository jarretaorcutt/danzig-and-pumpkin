// Contact-sheet viewer for the monster models: night and sunset stages, ACES + bloom like the game.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createMonster, prewarmMonster } from '../src/monsters/index.js';

const gl = document.getElementById('game');
gl.style.display = 'none';
const sheet = document.createElement('canvas');
sheet.style.position = 'fixed';
sheet.style.left = '0';
sheet.style.top = '0';
document.body.appendChild(sheet);

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

function gradient(stops) {
  const c = document.createElement('canvas');
  c.width = 4; c.height = 512;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 512);
  stops.forEach(([t, col]) => gr.addColorStop(t, col));
  g.fillStyle = gr;
  g.fillRect(0, 0, 4, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeStage(kind) {
  const scene = new THREE.Scene();
  const night = kind === 'night';
  scene.background = night
    ? gradient([[0, '#05040c'], [0.55, '#1a1036'], [0.8, '#3a1a50'], [1, '#0a0812']])
    : gradient([[0, '#3a4a8a'], [0.45, '#e8806a'], [0.7, '#ffc27a'], [1, '#7a4a50']]);
  scene.add(night ? new THREE.HemisphereLight(0x6677cc, 0x2a1830, 1.0) : new THREE.HemisphereLight(0xffd9b0, 0x554455, 1.5));
  const sun = new THREE.DirectionalLight(night ? 0xbcc8ff : 0xffb878, night ? 1.5 : 2.8);
  sun.position.set(night ? -40 : 45, 60, night ? 30 : 35);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 40, bottom: -20, near: 10, far: 160 });
  sun.shadow.bias = -0.0005;
  scene.add(sun);
  if (night) {
    const a = new THREE.PointLight(0xff3fb4, 900, 90);
    a.position.set(22, 6, 16);
    const b = new THREE.PointLight(0x30d0ff, 700, 90);
    b.position.set(-24, 12, -6);
    scene.add(a, b);
  } else {
    const fill = new THREE.DirectionalLight(0x8899ff, 0.5);
    fill.position.set(-50, 20, 20);
    scene.add(fill);
  }
  const ground = new THREE.Mesh(new THREE.CircleGeometry(200, 48), new THREE.MeshStandardMaterial({ color: night ? 0x1a1822 : 0x6a5a58, roughness: 0.95 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  return scene;
}

const stages = { night: makeStage('night'), sunset: makeStage('sunset') };
const models = new Map();
const camera = new THREE.PerspectiveCamera(24, 1, 1, 1000);
let composer = null, renderPass = null, size = '';

function model(id, variant = 0, quality = 'high', costume = null, locked = false) {
  const key = `${id}:${variant}:${quality}`;
  let m = models.get(key);
  if (!m) { m = createMonster(id, { variant, quality }); models.set(key, m); }
  m.setCostume(costume, { locked });
  return m;
}

function setup(pw, ph) {
  const key = `${pw}x${ph}`;
  if (key === size) return;
  size = key;
  renderer.setSize(pw, ph, false);
  composer = new EffectComposer(renderer);
  renderPass = new RenderPass(stages.night, camera);
  composer.addPass(renderPass);
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(pw, ph), 0.55, 0.45, 0.82));
  composer.addPass(new OutputPass());
}

function pose(m, panel) {
  const { anim = 'idle', t = 0.3, speed = 0, vy = 0 } = panel;
  m.setRage(!!panel.rage);
  m.reboot = panel.reboot ?? 0; // Clawdius with his armour open
  m.play('idle', { fade: 0 });
  const rs = { speed, vy, grounded: true };
  for (let i = 0; i < 30; i++) m.update(1 / 60, rs);
  m.state.seed = 0.4;
  m.blinkIn = 99; m.twitchIn = 99; m.blinkT = -1; m.ctx.twitch = 0;
  const loop = m.lib.clips[anim].loop;
  const dur = m.lib.clips[anim].dur;
  m.play(anim, { fade: 0 });
  const seconds = loop ? t : t * dur;
  const n = Math.max(1, Math.round(seconds * 60));
  for (let i = 0; i < n; i++) m.update(seconds / n, rs);
  if (panel.phase !== undefined) { m.state.phase = panel.phase; m.state.climbPhase = panel.phase; m.animTime -= 1e-4; m.update(1e-4, rs); }
  if (panel.flash) { m.hurt(); m.update(1 / 60, rs); }
  if (panel.guard !== undefined) m.setGuard(panel.guard);
  if (panel.rage) for (let i = 0; i < 2; i++) m.update(1 / 60, rs);
}

const sock = new THREE.Vector3();
function frame(m, panel) {
  const H = m.height;
  const view = panel.view || 'full';
  const yaw = (panel.yaw || 0) * Math.PI / 180;
  m.root.rotation.y = yaw;
  m.lastYaw = yaw;
  let target, dist, elev = panel.elev ?? (view === 'face' ? 2 : 8);
  if (view === 'face') {
    m.getSocket('head', sock);
    target = sock.clone().add(new THREE.Vector3(0, H * (panel.dy ?? -0.01), 0));
    dist = H * 1.3 * (panel.zoom ?? 1);
  } else {
    target = new THREE.Vector3(0, H * (panel.ty ?? 0.53), 0);
    dist = H * 3.0 * (panel.zoom ?? 1);
  }
  const e = elev * Math.PI / 180;
  camera.position.set(target.x, target.y + Math.sin(e) * dist, target.z + Math.cos(e) * dist);
  camera.lookAt(target);
}

window.viewer = {
  build(ids, quality = 'high') {
    const out = [];
    for (const id of ids) {
      const t0 = performance.now();
      prewarmMonster(id, quality);
      const t1 = performance.now();
      const m = model(id, 0, quality);
      out.push({ id, buildMs: Math.round(t1 - t0), triangles: m.triangles, meshes: m.meshes.length });
    }
    return out;
  },
  sheet({ panels, cols = 4, pw = 400, ph = 480 }) {
    setup(pw, ph);
    const rows = Math.ceil(panels.length / cols);
    sheet.width = cols * pw;
    sheet.height = rows * ph;
    const g = sheet.getContext('2d');
    camera.aspect = pw / ph;
    camera.updateProjectionMatrix();
    panels.forEach((panel, i) => {
      const scene = stages[panel.env || 'night'];
      const m = model(panel.id, panel.variant, panel.quality, panel.costume, panel.locked);
      scene.add(m.root);
      m.root.rotation.y = 0;
      m.lastYaw = 0;
      pose(m, panel);
      frame(m, panel);
      renderPass.scene = scene;
      composer.render();
      const x = (i % cols) * pw, y = Math.floor(i / cols) * ph;
      g.drawImage(renderer.domElement, x, y, pw, ph);
      g.fillStyle = 'rgba(0,0,0,0.55)';
      g.fillRect(x, y, pw, 18);
      g.fillStyle = '#fff';
      g.font = '12px sans-serif';
      g.fillText(panel.label || `${panel.id} ${panel.anim || 'idle'} t=${panel.t ?? ''} yaw=${panel.yaw || 0} ${panel.env || 'night'}`, x + 6, y + 13);
      g.strokeStyle = '#000';
      g.strokeRect(x, y, pw, ph);
      scene.remove(m.root);
    });
    return { width: sheet.width, height: sheet.height };
  },
};
window.__done = true;
