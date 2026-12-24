// No-op effects. Same interface as fx/index.js.
import * as THREE from 'three';

export function createFX() {
  const handle = () => ({ set() {}, stop() {} });
  const noop = () => {};
  return {
    update: noop, dust: noop, debris: noop, explosion: noop, sparks: noop, impact: noop, shockwave: noop,
    fire: noop, smoke: noop, splash: noop, glass: noop, sonicCone: noop, text: noop, shake: noop, clear: noop,
    beam: handle, aura: handle, trail: handle,
    getShake: (out = new THREE.Vector3()) => out.set(0, 0, 0),
    projectileMesh: () => new THREE.Mesh(new THREE.SphereGeometry(1.5, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffcc66 })),
    dispose: noop,
  };
}
