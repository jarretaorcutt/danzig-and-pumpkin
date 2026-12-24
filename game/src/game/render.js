// Renderer, post-processing chain and quality tiers.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const TIERS = {
  high: { maxRatio: 1.5, maxPixels: 2560 * 1440, samples: 4, bloom: true, shadows: true },
  medium: { maxRatio: 1, maxPixels: 1920 * 1080, samples: 2, bloom: true, shadows: true },
  low: { maxRatio: 0.85, maxPixels: 1280 * 720, samples: 0, bloom: false, shadows: false },
};

export function createRenderSystem(canvas, quality = 'high') {
  const renderer = new THREE.WebGLRenderer({
    canvas, antialias: true, powerPreference: 'high-performance', stencil: false,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.info.autoReset = false;

  const camera = new THREE.PerspectiveCamera(40, 16 / 9, 1, 4000);
  const blank = new THREE.Scene();
  const renderPass = new RenderPass(blank, camera);
  let composer = null;
  let bloom = null;
  let tier = TIERS[quality] || TIERS.high;
  let tierName = quality;
  let width = 1, height = 1;

  function pixelRatio() {
    const native = window.devicePixelRatio || 1;
    let ratio = tierName === 'low' ? Math.min(native, 1) * tier.maxRatio : Math.min(native, tier.maxRatio);
    const pixels = width * height * ratio * ratio;
    if (pixels > tier.maxPixels) ratio *= Math.sqrt(tier.maxPixels / pixels);
    return Math.max(0.5, ratio);
  }

  function disposeComposer() {
    if (!composer) return;
    for (const pass of composer.passes) if (pass !== renderPass) pass.dispose?.();
    composer.dispose();
    composer = null;
    bloom = null;
  }

  function buildComposer() {
    disposeComposer();
    if (!tier.bloom) return;
    const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: tier.samples });
    composer = new EffectComposer(renderer, target);
    composer.addPass(renderPass);
    // Threshold above 1: only lamps, neon, beams and blasts glow, so sunlit streets stay crisp.
    bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.48, 0.45, 1.12);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }

  function resize() {
    width = Math.max(1, window.innerWidth);
    height = Math.max(1, window.innerHeight);
    const ratio = pixelRatio();
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    if (composer) {
      composer.setPixelRatio(ratio);
      composer.setSize(width, height);
    }
  }

  function setQuality(name) {
    tierName = TIERS[name] ? name : 'high';
    tier = TIERS[tierName];
    renderer.shadowMap.enabled = tier.shadows;
    buildComposer();
    resize();
  }

  setQuality(quality);

  return {
    renderer,
    camera,
    get quality() { return tierName; },
    get bloom() { return bloom; },
    setQuality,
    resize,
    render(scene, cam = camera) {
      renderer.info.reset();
      if (composer) {
        renderPass.scene = scene;
        renderPass.camera = cam;
        composer.render();
      } else {
        renderer.render(scene, cam);
      }
    },
  };
}
