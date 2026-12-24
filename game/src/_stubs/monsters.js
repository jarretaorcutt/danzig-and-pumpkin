// Placeholder monsters so the engine can be built and tested on its own. Same interface as monsters/index.js.
import * as THREE from 'three';
import { rosterById } from '../monsters/roster.js';

export function createMonster(id) {
  const def = rosterById(id);
  const root = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(def.color) });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(def.radius * 0.8, def.height - def.radius * 1.6, 6, 12), mat);
  body.position.y = def.height / 2;
  const nose = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 4), new THREE.MeshStandardMaterial({ color: 0xffffff }));
  nose.position.set(0, def.height * 0.75, def.radius * 0.9);
  body.castShadow = true;
  root.add(body, nose);
  let anim = 'idle';
  const offsets = {
    mouth: [0, 0.8, 1], eyes: [0, 0.85, 1], head: [0, 0.85, 0], chest: [0, 0.6, 0.6], handL: [0.9, 0.55, 0.6],
    handR: [-0.9, 0.55, 0.6], footL: [0.5, 0, 0], footR: [-0.5, 0, 0], carry: [0, 1.15, 0], grab: [0, 0.6, 1.4], tail: [0, 0.3, -1],
  };
  return {
    id, def, root, height: def.height, radius: def.radius,
    get anim() { return anim; },
    play(name) { anim = name; },
    update() {
      root.children[0].rotation.x = anim === 'knockdown' || anim === 'defeat' ? -Math.PI / 2 : anim.startsWith('light') || anim === 'heavy' ? 0.3 : 0;
    },
    getSocket(name, out = new THREE.Vector3()) {
      const o = offsets[name] || offsets.chest;
      root.updateMatrixWorld();
      return out.set(o[0] * def.radius, o[1] * def.height, o[2] * def.radius).applyMatrix4(root.matrixWorld);
    },
    flash() {}, setRage() {}, setBlink(v) { root.visible = !v; },
    dispose() { root.removeFromParent(); },
  };
}
export function prewarmMonster() {}
