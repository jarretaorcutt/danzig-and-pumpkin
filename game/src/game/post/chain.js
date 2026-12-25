// The picture chain: scene (MSAA, HDR, depth) > AO > shafts > bloom > one combined final pass.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { VERT, AO, AO_BLUR, DOWN, UP, STREAK, SHAFTS, FINAL } from './shaders.js';

const LEVELS = 7;
// used when a scene brings no grade of its own
const NEUTRAL = { lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1], saturation: 1.06, contrast: 1.06, vignette: 0.26 };
const _p = new THREE.Vector3();
const _q = new THREE.Vector3();

const target = (opts) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, ...opts });

/** rich = everything (high); otherwise bloom, grade and shock waves only (medium). */
export function createChain(renderer, { samples, rich }) {
  const depth = rich ? new THREE.DepthTexture(4, 4) : null;
  const sceneRT = target({ depthBuffer: true, samples, depthTexture: depth });
  const targets = [sceneRT];
  const mk = (opts) => { const t = target(opts); targets.push(t); return t; };
  const materials = [];
  const pass = (fragmentShader, uniforms, extra = {}) => {
    const m = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending, ...extra,
    });
    materials.push(m);
    return m;
  };
  const u = (value) => ({ value });
  const v2 = () => u(new THREE.Vector2());
  const quad = new FullScreenQuad();

  const mips = Array.from({ length: LEVELS }, () => mk());
  const first = pass(DOWN, { tSrc: u(sceneRT.texture), uTexel: v2(), uThreshold: u(1.05) }, { defines: { FIRST: 1 } });
  const down = pass(DOWN, { tSrc: u(null), uTexel: v2() });
  const up = pass(UP, { tSrc: u(null), uTexel: v2(), uWeight: u(0.86) }, {
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true,
  });

  const shared = { tDepth: u(depth), uProj: u(new THREE.Vector4(1, 1, 0, 0)), uRange: u(new THREE.Vector2(1, 2000)) };
  const sun = u(new THREE.Vector3());
  let ao, ao2, ray, ray2, streak, streak2, aoMat, blurMat, marchMat, smoothMat, streakMat;
  if (rich) {
    const rg = { format: THREE.RGFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
    ao = mk(rg); ao2 = mk(rg);
    ray = mk({ format: THREE.RedFormat }); ray2 = mk({ format: THREE.RedFormat });
    streak = mk(); streak2 = mk();
    aoMat = pass(AO, { ...shared, uTexel: v2(), uRadius: u(7) });
    blurMat = pass(AO_BLUR, { tAo: u(null), uDir: v2() });
    marchMat = pass(SHAFTS, { tDepth: shared.tDepth, uSun: sun }, { defines: { MARCH: 1 } });
    smoothMat = pass(SHAFTS, { tSrc: u(ray.texture), uSun: sun });
    streakMat = pass(STREAK, { tSrc: u(null), uStep: u(0), uCut: u(0) });
  }

  const F = {
    ...shared,
    tScene: u(sceneRT.texture), tBloom: u(mips[0].texture), uTexel: v2(), uAspect: u(1),
    uBloom: u(0.2), uSharp: u(0.1), uVignette: u(0), uSaturation: u(1), uContrast: u(0),
    uLift: u(new THREE.Vector3()), uGamma: u(new THREE.Vector3(1, 1, 1)), uGain: u(new THREE.Vector3(1, 1, 1)),
    uShock: u(Array.from({ length: 4 }, () => new THREE.Vector4())), uShockK: u([0, 0, 0, 0]),
    toneMappingExposure: u(1),
    tAo: u(ao?.texture ?? null), tShafts: u(ray2?.texture ?? null), tStreak: u(streak?.texture ?? null),
    uAoTexel: v2(), uAo: u(0), uStreak: u(2.4), uShaft: u(new THREE.Vector3()),
  };
  const final = pass(FINAL, F, { defines: rich ? { RICH: 1 } : {} });

  const bloom = { strength: 0.75, threshold: 1.05, radius: 0.94 };
  let W = 0, H = 0, upscale = 1;

  function draw(material, out) {
    quad.material = material;
    renderer.setRenderTarget(out);
    quad.render(renderer);
  }

  function setSize(w, h, canvasHeight) {
    upscale = canvasHeight / h;
    if (w === W && h === H) return;
    W = w; H = h;
    sceneRT.setSize(w, h);
    let x = w, y = h;
    for (const m of mips) {
      x = Math.max(2, Math.ceil(x / 2)); y = Math.max(2, Math.ceil(y / 2));
      m.setSize(x, y);
    }
    F.uTexel.value.set(1 / w, 1 / h);
    first.uniforms.uTexel.value.set(1 / w, 1 / h);
    if (!rich) return;
    const hw = Math.ceil(w / 2), hh = Math.ceil(h / 2);
    ao.setSize(hw, hh); ao2.setSize(hw, hh);
    ray.setSize(Math.ceil(w / 4), Math.ceil(h / 4)); ray2.setSize(ray.width, ray.height);
    streak.setSize(mips[2].width, mips[2].height); streak2.setSize(streak.width, streak.height);
    aoMat.uniforms.uTexel.value.set(1 / w, 1 / h);
    F.uAoTexel.value.set(1 / hw, 1 / hh);
  }

  /** Where the sun is on the screen and how strong its shafts are there (0 = skip the passes). */
  function aimSun(look, cam) {
    const rays = look?.rays ?? 0;
    if (!(rays > 0) || !look.sunDir) return 0;
    _p.copy(look.sunDir).transformDirection(cam.matrixWorldInverse); // view space
    if (_p.z > -0.05) return 0;
    const e = cam.projectionMatrix.elements;
    const x = (e[0] * _p.x + e[8] * _p.z) / -_p.z, y = (e[5] * _p.y + e[9] * _p.z) / -_p.z;
    const off = Math.max(Math.abs(x), Math.abs(y));
    sun.value.set(x * 0.5 + 0.5, y * 0.5 + 0.5, W / H);
    return rays * THREE.MathUtils.clamp((1.9 - off) / 0.8, 0, 1);
  }

  function aimShocks(list, cam) {
    const e = cam.projectionMatrix.elements;
    for (let i = 0; i < 4; i++) {
      const s = list?.[i];
      F.uShockK.value[i] = 0;
      if (!s || !(s.strength > 0) || !(s.radius > 0)) continue;
      _q.copy(s.position).applyMatrix4(cam.matrixWorldInverse);
      const d = -_q.z;
      if (d < 4) continue;
      const k = e[5] * 0.5 / d;
      F.uShock.value[i].set(((e[0] * _q.x) / d - e[8]) * 0.5 + 0.5, ((e[5] * _q.y) / d - e[9]) * 0.5 + 0.5, s.radius * k, Math.max(0.02, (s.width || 6) * k));
      // the bend scales with the ring's width on screen, so far blasts do not warp the whole picture
      F.uShockK.value[i] = Math.min(1, s.strength) * Math.min(0.018, (s.width || 6) * k * 0.2);
    }
  }

  /** The sun's shafts are only drawn when it is in view: have their shaders ready before that. */
  function warm() {
    if (!rich) return;
    draw(marchMat, ray);
    draw(smoothMat, ray2);
    renderer.setRenderTarget(null);
  }

  function render(scene, cam, extras) {
    const look = scene.userData.look, grade = look?.grade ?? NEUTRAL;
    renderer.setRenderTarget(sceneRT);
    renderer.render(scene, cam);
    const autoClear = renderer.autoClear;
    renderer.autoClear = false;

    if (rich) {
      const e = cam.projectionMatrix.elements;
      shared.uProj.value.set(e[0], e[5], e[8], e[9]);
      shared.uRange.value.set(cam.near, cam.far);
      F.uAo.value = extras ? 1 : 0;
      if (extras) {
        draw(aoMat, ao);
        blurMat.uniforms.tAo.value = ao.texture;
        blurMat.uniforms.uDir.value.set(1 / ao.width, 0);
        draw(blurMat, ao2);
        blurMat.uniforms.tAo.value = ao2.texture;
        blurMat.uniforms.uDir.value.set(0, 1 / ao.height);
        draw(blurMat, ao);
      }
      const k = extras ? aimSun(look, cam) : 0;
      if (k > 0) {
        draw(marchMat, ray);
        draw(smoothMat, ray2);
        const c = look.sunColor;
        // normalised tint: the sun colour may be an HDR value
        const m = c ? k * 0.75 / Math.max(c.r, c.g, c.b, 1e-3) : k * 0.75;
        F.uShaft.value.set((c?.r ?? 1) * m, (c?.g ?? 1) * m, (c?.b ?? 1) * m);
      } else F.uShaft.value.set(0, 0, 0);
    }

    first.uniforms.uThreshold.value = bloom.threshold;
    draw(first, mips[0]);
    for (let i = 1; i < LEVELS; i++) {
      down.uniforms.tSrc.value = mips[i - 1].texture;
      down.uniforms.uTexel.value.set(1 / mips[i - 1].width, 1 / mips[i - 1].height);
      draw(down, mips[i]);
    }
    if (rich) {
      // short smear first, then a long one whose taps the first has already joined up;
      // done here, before the upsample adds the wide glow to this level
      const S = streakMat.uniforms;
      S.tSrc.value = mips[2].texture; S.uStep.value = 0.0035; S.uCut.value = 0.35;
      draw(streakMat, streak2);
      S.tSrc.value = streak2.texture; S.uStep.value = 0.022; S.uCut.value = 0;
      draw(streakMat, streak);
    }
    up.uniforms.uWeight.value = bloom.radius;
    for (let i = LEVELS - 1; i > 0; i--) {
      up.uniforms.tSrc.value = mips[i].texture;
      up.uniforms.uTexel.value.set(1 / mips[i].width, 1 / mips[i].height);
      draw(up, mips[i - 1]);
    }

    aimShocks(scene.userData.shocks, cam);
    F.uBloom.value = bloom.strength;
    F.uAspect.value = W / H;
    F.uSharp.value = Math.min(0.17, 0.09 + 0.12 * (upscale - 1)); // a little more bite when the picture is being enlarged
    F.uLift.value.fromArray(grade.lift ?? NEUTRAL.lift);
    F.uGamma.value.fromArray(grade.gamma ?? NEUTRAL.gamma);
    F.uGain.value.fromArray(grade.gain ?? NEUTRAL.gain);
    F.uSaturation.value = grade.saturation ?? NEUTRAL.saturation;
    F.uContrast.value = ((grade.contrast ?? NEUTRAL.contrast) - 1) * 2;
    F.uVignette.value = grade.vignette ?? NEUTRAL.vignette;
    F.toneMappingExposure.value = renderer.toneMappingExposure;
    draw(final, null);
    renderer.autoClear = autoClear;
  }

  return {
    bloom, sceneRT, final, setSize, render, warm,
    dispose() {
      for (const t of targets) t.dispose();
      depth?.dispose();
      for (const m of materials) m.dispose();
      quad.dispose();
    },
  };
}
