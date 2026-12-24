// Renderer, picture chain (see post/) and quality tiers.
import * as THREE from 'three';
import { createChain } from './post/chain.js';
import { createEnvironment } from './post/environment.js';
import { createGovernor } from './post/governor.js';

// startPixels: scene size to begin with; the governor grows or shrinks it to what the machine can hold.
const TIERS = {
  high: { maxRatio: 2, maxPixels: 3840 * 2160, startPixels: 2560 * 1440, samples: 4, chain: true, rich: true, shadows: true },
  medium: { maxRatio: 1, maxPixels: 1920 * 1080, startPixels: 1920 * 1080, samples: 2, chain: true, rich: false, shadows: true },
  low: { maxRatio: 0.85, maxPixels: 1280 * 720, startPixels: 1280 * 720, samples: 0, chain: false, rich: false, shadows: false },
};

export function createRenderSystem(canvas, quality = 'high') {
  const renderer = new THREE.WebGLRenderer({
    canvas, antialias: true, powerPreference: 'high-performance', stencil: false,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; // low and the portraits; the chain has its own curve
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.info.autoReset = false;

  const camera = new THREE.PerspectiveCamera(40, 16 / 9, 1, 4000);
  const governor = createGovernor(renderer.getContext(), () => applyScale());
  let chain = null;
  let environment = null;
  let tier = TIERS.high;
  let tierName = 'high';
  let width = 1, height = 1, ratio = 1;
  let shadowsFor = null; // the look (or scene) whose sun was last tuned

  function pixelRatio() {
    const native = window.devicePixelRatio || 1;
    let r = tierName === 'low' ? Math.min(native, 1) * tier.maxRatio : Math.min(native, tier.maxRatio);
    const pixels = width * height * r * r;
    if (pixels > tier.maxPixels) r *= Math.sqrt(tier.maxPixels / pixels);
    return Math.max(0.5, r);
  }

  /** With the chain only the scene shrinks and the final pass enlarges it; low shrinks the canvas itself. */
  function applyScale() {
    const s = governor.scale, r = chain ? ratio : ratio * s;
    if (renderer.getPixelRatio() !== r) renderer.setPixelRatio(r);
    if (chain) {
      const w = canvas.width, h = canvas.height;
      chain.setSize(Math.max(8, Math.round(w * s)), Math.max(8, Math.round(h * s)), h);
    }
  }

  function resize() {
    width = Math.max(1, window.innerWidth);
    height = Math.max(1, window.innerHeight);
    ratio = pixelRatio();
    governor.configure(width * height * ratio * ratio, tier.startPixels);
    renderer.setPixelRatio(chain ? ratio : ratio * governor.scale);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    applyScale();
  }

  function setQuality(name) {
    tierName = TIERS[name] ? name : 'high';
    tier = TIERS[tierName];
    renderer.shadowMap.enabled = tier.shadows;
    chain?.dispose();
    chain = tier.chain ? createChain(renderer, tier) : null;
    shadowsFor = null;
    resize();
  }

  /** On high the sun gets a finer map and a wider filter: crisp near the feet, soft at the edge. */
  function tuneShadows(scene) {
    const key = scene.userData.look ?? scene;
    if (!tier.rich || shadowsFor === key) return;
    shadowsFor = key;
    scene.traverse((o) => {
      if (!o.isDirectionalLight || !o.castShadow) return;
      const s = o.shadow, size = Math.min(4096, renderer.capabilities.maxTextureSize);
      if (s.mapSize.x < 2048 || s.camera.right - s.camera.left > 200) {
        const next = Math.min(size, s.mapSize.x < 2048 ? 2048 : 4096);
        if (s.mapSize.x !== next) {
          s.mapSize.set(next, next);
          s.map?.dispose();
          s.map = null;
        }
      }
      s.radius = Math.max(s.radius, 2.2);
    });
  }

  /** Light and shadows that belong to a scene; costs nothing while the scene stays the same. */
  function prepare(scene) {
    if (tier.chain) (environment ||= createEnvironment(renderer)).apply(scene);
    else if (scene.environment) scene.environment = null;
    tuneShadows(scene);
  }

  // Warm-up must build the same shader variants the real frame uses (environment on, linear output).
  // Resolves when the browser has finished building them; the page stays responsive meanwhile.
  renderer.compileAsync = async (scene, cam, target) => {
    prepare(target || scene);
    const previous = renderer.getRenderTarget();
    if (chain) renderer.setRenderTarget(chain.sceneRT);
    try { renderer.compile(scene, cam, target); } finally { renderer.setRenderTarget(previous); }
    while (!renderer.info.programs.every((p) => p.isReady())) await new Promise((r) => setTimeout(r, 20));
    return scene;
  };

  setQuality(quality);

  return {
    renderer,
    camera,
    governor,
    get quality() { return tierName; },
    get bloom() { return chain?.bloom ?? null; },
    get chain() { return chain; },
    setQuality,
    resize,
    render(scene, cam = camera) {
      renderer.info.reset();
      if (!globalThis.__game?.engine?.manual) governor.frame(performance.now());
      prepare(scene);
      governor.gpu.begin();
      if (chain) chain.render(scene, cam, governor.extras);
      else renderer.render(scene, cam);
      governor.gpu.end();
    },
  };
}
