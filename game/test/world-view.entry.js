// World test bench: one city, two scale-reference monsters, the same kind of renderer the game uses.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createCity } from '../src/world/index.js';
import { createFX } from '../src/fx/index.js';
import { createMonster } from '../src/monsters/index.js';
import { createBus } from '../src/core/events.js';

const params = new URLSearchParams(location.search);
const cityId = params.get('city') || 'reno';
const quality = params.get('q') || 'high';

const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMappingExposure = 1.05; // same as src/game/render.js
renderer.info.autoReset = false;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 1, 4000);
const target = new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, target);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.5, 0.45, 0.92));
composer.addPass(new OutputPass());

const bus = createBus();
const events = { collapse: 0, block: 0, prop: 0 };
bus.on('building:collapse', () => events.collapse++);
bus.on('block:destroy', (e) => { events.block += e.count; });
bus.on('prop:destroy', () => events.prop++);

const fx = createFX(scene, camera);
const t0 = performance.now();
const city = createCity(cityId, { scene, bus, fx, quality, night: params.has('night') });
const buildMs = performance.now() - t0;

const monsters = [createMonster('danzig'), createMonster('pumpkin')];
monsters.forEach((m, i) => {
  m.root.position.copy(city.spawnPoints[i]);
  m.root.position.y = city.supportHeight(m.root.position.x, m.root.position.z, m.radius, 2);
  m.root.rotation.y = i ? -Math.PI / 2 : Math.PI / 2;
  scene.add(m.root);
});
const focus = monsters.map((m) => m.root.position);

let time = 0;
function step(frames = 1, dt = 1 / 60, render = true) {
  for (let i = 0; i < frames; i++) {
    time += dt;
    fx.update(dt);
    city.update(dt, { camera, time, focus });
  }
  if (render) draw();
}
function draw() {
  renderer.info.reset();
  composer.render();
}
function view(px, py, pz, tx, ty, tz, fov = 40) {
  camera.position.set(px, py, pz);
  camera.fov = fov;
  camera.updateProjectionMatrix();
  camera.lookAt(tx, ty, tz);
  step(40);
}

window.__w = {
  THREE, city, scene, camera, renderer, monsters, events, focus, step, draw, view, buildMs,
  preview(t) {
    const p = city.getPreviewCamera(t);
    view(p.position.x, p.position.y, p.position.z, p.target.x, p.target.y, p.target.z);
  },
  info() {
    draw();
    return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries };
  },
  frameMs(n = 60) {
    const gl = renderer.getContext();
    const px = new Uint8Array(4);
    const a = performance.now();
    for (let i = 0; i < n; i++) step(1);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    return (performance.now() - a) / n;
  },
};
view(0, 58, 120, 0, 24, -30);
setTimeout(() => { step(2); window.__ready = true; }, 700);
