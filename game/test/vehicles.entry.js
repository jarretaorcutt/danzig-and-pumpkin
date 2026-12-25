// Turntable of every vehicle on a plain floor, for test/vehicles.mjs.
import * as THREE from 'three';
import { makeVehicle, SKINS, DRONES, vehicleTime } from '../src/game/vehicles.js';

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
document.body.style.margin = 0;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x6b7686);
scene.add(new THREE.HemisphereLight(0xdfeaff, 0x4a4650, 1.9));
const sun = new THREE.DirectionalLight(0xfff0d8, 2.6);
sun.position.set(30, 50, 40);
sun.castShadow = true;
Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, far: 150 });
sun.shadow.mapSize.set(1024, 1024);
scene.add(sun);
const floor = new THREE.Mesh(new THREE.CircleGeometry(80, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x4c5058, roughness: 1 }));
floor.receiveShadow = true;
scene.add(floor);
const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 400);

window.__skins = SKINS;
window.__canvas = renderer.domElement;
window.__show = (skin, { yaw = 0.7, high = 0.35, quality = 'high', w = 640, h = 480, t = 0.35, phase = 0.8, near = 1 } = {}) => {
  renderer.setSize(w, h, false);
  renderer.domElement.style.cssText = `width:${w}px;height:${h}px`;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  vehicleTime.value = t;
  const m = makeVehicle(skin, quality);
  m.walk?.(phase);
  m.reach?.(4);
  m.group.position.y = m.halfHeight;
  if (m.swarm) {
    const M = new THREE.Matrix4();
    for (let i = 0; i < DRONES; i++) m.swarm.setMatrixAt(i, M.makeRotationY(i * 0.5).setPosition((i % 3 - 1) * 5.2, 3 + (i % 2) * 2.4, i > 2 ? -5 : 0));
  }
  scene.add(m.group);
  const box = new THREE.Box3().setFromObject(m.group), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
  const d = (Math.max(s.y, Math.hypot(s.x, s.z) * 0.72) * 2.1 + 4) * near;
  camera.position.set(c.x + Math.sin(yaw) * d * Math.cos(high), c.y + Math.sin(high) * d, c.z + Math.cos(yaw) * d * Math.cos(high));
  camera.lookAt(c);
  renderer.render(scene, camera);
  let triangles = 0, meshes = 0;
  m.group.traverse((o) => { if (o.isMesh) { meshes++; const g = o.geometry; triangles += ((g.index ? g.index.count : g.attributes.position.count) / 3) * (o.count || 1); } });
  scene.remove(m.group);
  return { size: s.toArray().map((v) => +v.toFixed(1)), triangles: Math.round(triangles), meshes };
};
window.__done = true;
