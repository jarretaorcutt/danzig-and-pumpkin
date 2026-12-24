// Placeholder city: flat ground and boxes that vanish when damaged. Same interface as world/index.js.
import * as THREE from 'three';
import { ARENA_HALF } from '../core/constants.js';
import { cityById } from '../world/cities.js';

export function createCity(cityId, { scene, bus }) {
  const group = new THREE.Group();
  scene.add(group);
  scene.background = new THREE.Color(cityId === 'reno' ? 0x140a22 : 0xd98a5a);
  group.add(new THREE.HemisphereLight(0xffffff, 0x333344, 2.2));
  const sun = new THREE.DirectionalLight(0xffffff, 1.5);
  sun.position.set(80, 160, 60);
  group.add(sun);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(ARENA_HALF * 2.4, ARENA_HALF * 2.4), new THREE.MeshStandardMaterial({ color: 0x3a3a44 }));
  ground.rotation.x = -Math.PI / 2;
  group.add(ground);
  const boxes = [];
  for (let x = -180; x <= 180; x += 60) {
    for (let z = -180; z <= 180; z += 60) {
      if (Math.abs(x) <= 60 && Math.abs(z) <= 60) continue;
      const h = 20 + ((x * 7 + z * 13 + 1000) % 40);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(24, h, 24), new THREE.MeshStandardMaterial({ color: 0x8899aa }));
      mesh.position.set(x, h / 2, z);
      group.add(mesh);
      boxes.push({ id: boxes.length, x, z, half: 12, h, hp: 120, mesh, alive: true });
    }
  }
  const total = boxes.length;
  const near = (b, p, r) => Math.abs(p.x - b.x) <= b.half + r && Math.abs(p.z - b.z) <= b.half + r;
  return {
    id: cityId, name: cityById(cityId).name, group,
    bounds: { minX: -ARENA_HALF, maxX: ARENA_HALF, minZ: -ARENA_HALF, maxZ: ARENA_HALF },
    spawnPoints: [new THREE.Vector3(-35, 0, 0), new THREE.Vector3(35, 0, 0), new THREE.Vector3(0, 0, -35), new THREE.Vector3(0, 0, 35)],
    groundHeight: () => 0,
    supportHeight(x, z, radius, fromY) {
      let best = 0;
      for (const b of boxes) if (b.alive && near(b, { x, z }, radius * 0.4) && b.h <= fromY + 3) best = Math.max(best, b.h);
      return best;
    },
    update() {},
    collideCircle(pos, radius) {
      for (const b of boxes) {
        if (!b.alive || pos.y >= b.h - 1 || !near(b, pos, radius)) continue;
        const dx = pos.x - b.x, dz = pos.z - b.z;
        if (Math.abs(dx) > Math.abs(dz)) pos.x = b.x + Math.sign(dx || 1) * (b.half + radius);
        else pos.z = b.z + Math.sign(dz || 1) * (b.half + radius);
        return { building: b };
      }
      return null;
    },
    damage(center, radius, power) {
      let blocks = 0, score = 0, collapsed = 0;
      for (const b of boxes) {
        if (!b.alive || center.y > b.h + radius || !near(b, center, radius)) continue;
        b.hp -= power; blocks++; score += Math.round(power);
        if (b.hp <= 0) {
          b.alive = false; b.mesh.visible = false; collapsed++; score += 500;
          bus?.emit('building:collapse', { position: { x: b.x, y: 0, z: b.z }, size: { x: 24, y: b.h, z: 24 } });
        }
      }
      return { blocks, score, collapsed };
    },
    findClimbable(pos, dir, reach) {
      for (const b of boxes) {
        if (!b.alive || !near(b, pos, reach)) continue;
        const dx = pos.x - b.x, dz = pos.z - b.z;
        const nx = Math.abs(dx) > Math.abs(dz) ? Math.sign(dx) : 0;
        const nz = nx ? 0 : Math.sign(dz || 1);
        if (dir.x * nx + dir.z * nz > -0.3) continue;
        return { id: b.id, x: b.x + nx * b.half, z: b.z + nz * b.half, nx, nz, topY: b.h };
      }
      return null;
    },
    isStanding: (id) => !!boxes[id]?.alive,
    pickup: () => null,
    releaseProp(prop) { prop?.object?.removeFromParent(); },
    destructionPercent: () => (100 * boxes.filter((b) => !b.alive).length) / total,
    getPreviewCamera(t) {
      return { position: new THREE.Vector3(Math.cos(t * 0.1) * 300, 150, Math.sin(t * 0.1) * 300), target: new THREE.Vector3(0, 20, 0) };
    },
    dispose() { group.removeFromParent(); },
  };
}
