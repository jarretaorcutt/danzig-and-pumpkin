// Portraits: the real photos for Danzig and Pumpkin, an offscreen studio render for everyone else.
import * as THREE from 'three';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createMonster } from '../monsters/index.js';
import { ROSTER, rosterById } from '../monsters/roster.js';
import danzigPhoto from '../../assets/danzig.png';
import pumpkinPhoto from '../../assets/pumpkin.png';

const SIZE = 384;

export function createPortraits(renderer) {
  const cache = new Map([['danzig', danzigPhoto], ['pumpkin', pumpkinPhoto]]);

  function render(id) {
    const def = rosterById(id);
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xbcc8ff, 0x3a2030, 1.5));
    const key = new THREE.DirectionalLight(0xfff2e0, 2.8);
    key.position.set(30, 50, 45);
    const rim = new THREE.DirectionalLight(new THREE.Color(def.color), 4);
    rim.position.set(-45, 25, -30);
    const fill = new THREE.DirectionalLight(0x88aaff, 0.8);
    fill.position.set(-35, 5, 40);
    scene.add(key, rim, fill);

    const model = createMonster(id, { quality: 'high' });
    model.play('idle', { fade: 0 });
    model.root.rotation.y = -0.42;
    for (let i = 0; i < 12; i++) model.update(1 / 30, { speed: 0, vy: 0, grounded: true });
    scene.add(model.root);
    model.root.updateMatrixWorld(true);
    const head = model.getSocket('head', new THREE.Vector3());

    const camera = new THREE.PerspectiveCamera(28, 1, 1, 600);
    const view = Math.max(def.height * 0.58, def.radius * 2.5);
    const dist = view / 2 / Math.tan((camera.fov * Math.PI) / 360);
    const target = new THREE.Vector3(head.x * 0.7, head.y - def.height * 0.07, head.z * 0.4);
    camera.position.set(target.x, target.y + dist * 0.07, target.z + dist);
    camera.lookAt(target);

    const hdr = new THREE.WebGLRenderTarget(SIZE, SIZE, { type: THREE.HalfFloatType, samples: 4 });
    const ldr = new THREE.WebGLRenderTarget(SIZE, SIZE);
    const output = new OutputPass();
    const previousTarget = renderer.getRenderTarget();
    const previousColor = renderer.getClearColor(new THREE.Color());
    const previousAlpha = renderer.getClearAlpha();
    const pixels = new Uint8Array(SIZE * SIZE * 4);
    try {
      renderer.setClearColor(0x000000, 0);
      renderer.setRenderTarget(hdr);
      renderer.clear();
      renderer.render(scene, camera);
      output.render(renderer, ldr, hdr);
      renderer.readRenderTargetPixels(ldr, 0, 0, SIZE, SIZE, pixels);
    } finally {
      renderer.setRenderTarget(previousTarget);
      renderer.setClearColor(previousColor, previousAlpha);
      output.dispose();
      hdr.dispose();
      ldr.dispose();
      model.dispose();
      model.root.removeFromParent();
    }

    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    const ctx = canvas.getContext('2d');
    const image = ctx.createImageData(SIZE, SIZE);
    for (let y = 0; y < SIZE; y++) {
      const src = (SIZE - 1 - y) * SIZE * 4;
      const dst = y * SIZE * 4;
      image.data.set(pixels.subarray(src, src + SIZE * 4), dst);
    }
    ctx.putImageData(image, 0, 0);
    return canvas.toDataURL('image/png');
  }

  function get(id) {
    let url = cache.get(id);
    if (!url) {
      try {
        url = render(id);
        cache.set(id, url);
      } catch (err) {
        console.warn(`portrait render failed for ${id}`, err);
        return null;
      }
    }
    return url;
  }

  return {
    get,
    ids: ROSTER.map((r) => r.id),
  };
}
