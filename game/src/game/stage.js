// The monster-select backdrop: chosen monsters turn slowly on lit podiums.
import * as THREE from 'three';
import { createMonster } from '../monsters/index.js';
import { rosterById } from '../monsters/roster.js';
import { damp } from '../core/math.js';

function backdrop() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const g = canvas.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, 512);
  sky.addColorStop(0, '#07051a');
  sky.addColorStop(0.55, '#2a1350');
  sky.addColorStop(0.72, '#6a2660');
  sky.addColorStop(0.82, '#2b1234');
  sky.addColorStop(1, '#0a0612');
  g.fillStyle = sky;
  g.fillRect(0, 0, 512, 512);
  // distant skyline silhouette with a few lit windows
  let x = 0, seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  while (x < 512) {
    const w = 14 + rand() * 30, h = 30 + rand() * 90;
    g.fillStyle = '#120a24';
    g.fillRect(x, 410 - h, w - 2, h + 20);
    g.fillStyle = 'rgba(255,190,110,0.55)';
    for (let wy = 416 - h; wy < 400; wy += 9) {
      for (let wx = x + 3; wx < x + w - 6; wx += 6) if (rand() < 0.13) g.fillRect(wx, wy, 2, 3);
    }
    x += w;
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createStage(quality = 'high') {
  const scene = new THREE.Scene();
  scene.background = backdrop();
  const camera = new THREE.PerspectiveCamera(32, 16 / 9, 1, 1200);

  scene.add(new THREE.HemisphereLight(0x9fb0ff, 0x281428, 1.1));
  const key = new THREE.DirectionalLight(0xfff0dc, 2.4);
  key.position.set(40, 90, 80);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -90, right: 90, top: 60, bottom: -40, near: 20, far: 240 });
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.6;
  scene.add(key);
  const rimA = new THREE.DirectionalLight(0xa070ff, 3.4);
  rimA.position.set(-70, 46, -60);
  const rimB = new THREE.DirectionalLight(0xff8a50, 2.6);
  rimB.position.set(70, 30, -55);
  scene.add(rimA, rimB);

  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(400, 48),
    new THREE.MeshStandardMaterial({ color: 0x100a1c, roughness: 0.55, metalness: 0.4 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -2.1;
  floor.receiveShadow = true;
  scene.add(floor);

  const podiumGeo = new THREE.CylinderGeometry(13.5, 15, 2, 48);
  const ringGeo = new THREE.TorusGeometry(13.6, 0.32, 8, 64);
  const podiumMat = new THREE.MeshStandardMaterial({ color: 0x1d1530, roughness: 0.35, metalness: 0.6 });
  const slots = [];
  let time = 0;
  // Where on screen (fractions) the menu leaves room for the monsters.
  const region = { x0: 0.12, x1: 0.88, y0: 0.1, y1: 0.82 };

  function makeSlot() {
    const group = new THREE.Group();
    const podium = new THREE.Mesh(podiumGeo, podiumMat);
    podium.position.y = -1.05;
    podium.receiveShadow = true;
    const ringMat = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xffffff, emissiveIntensity: 2.2 });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    group.add(podium, ring);
    scene.add(group);
    return { group, ringMat, model: null, id: null, variant: 0, age: 0 };
  }

  function drop(slot) {
    if (slot.model) {
      slot.model.dispose();
      slot.model.root.removeFromParent();
    }
    slot.model = null;
    slot.id = null;
  }

  function set(ids = [], area = null) {
    if (area && area.x1 > area.x0 && area.y1 > area.y0) Object.assign(region, area);
    const list = ids.filter(Boolean).slice(0, 4);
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
      if (slot.id === def.id && slot.variant === variant) continue;
      drop(slot);
      slot.id = def.id;
      slot.variant = variant;
      slot.age = 0;
      slot.ringMat.emissive.set(def.color);
      slot.model = createMonster(def.id, { variant, quality });
      slot.model.play('taunt', { duration: 1.4, fade: 0 });
      slot.group.add(slot.model.root);
    }
    layout();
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
    get count() { return count(); },
    aspect: 16 / 9,
    resize(aspect) {
      this.aspect = aspect;
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    },
    update(dt) {
      time += dt;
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
