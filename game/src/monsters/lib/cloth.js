// The one material every costume uses, and the prints on it. The prints are drawn on a canvas once, for all costumes.
import * as THREE from 'three';
import { createBodyMaterial } from './materials.js';
import { rng } from './noise.js';

/** Print layers. The first few are weaves that shade the cloth's own colour; the rest are inks laid over it. */
export const INK = { knit: 1, leather: 2, weave: 3, twill: 4, slots: 5, aloha: 6, plaid: 7, bandana: 8, super: 9, seven: 10, patrol: 11, jackpot: 12, robot: 13, suits: 14, anchor: 15, bones: 16, stripes: 17 };
const WEAVES = 4, LAYERS = 18;

const DRAW = {
  knit(g, S) {
    // rows of little Vs
    const n = 8, w = S / n;
    g.fillStyle = '#5c5c5c'; g.fillRect(0, 0, S, S);
    g.lineCap = 'round';
    for (let y = -1; y <= n; y++) for (let x = 0; x < n; x++) for (const d of [-1, 1]) {
      g.strokeStyle = '#8c8c8c'; g.lineWidth = w * 0.4;
      g.beginPath(); g.moveTo(x * w + w / 2 + d * w * 0.34, y * w + w * 0.1); g.lineTo(x * w + w / 2 + d * w * 0.08, y * w + w * 0.95); g.stroke();
    }
  },
  leather(g, S, rand) {
    g.fillStyle = '#808080'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 520; i++) {
      const x = rand() * S, y = rand() * S, r = S * (0.012 + rand() * 0.02), v = 104 + rand() * 60 | 0;
      g.fillStyle = `rgb(${v},${v},${v})`;
      for (const ox of [0, x < r * 2 ? S : -S]) for (const oy of [0, y < r * 2 ? S : -S]) { g.beginPath(); g.ellipse(x + ox, y + oy, r * 1.3, r, rand() * 3, 0, 7); g.fill(); }
    }
  },
  weave(g, S) {
    const n = 8, w = S / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const over = (x + y) % 2, a = g.createLinearGradient(x * w, y * w, over ? x * w : x * w + w, over ? y * w + w : y * w);
      a.addColorStop(0, '#6a6a6a'); a.addColorStop(0.5, over ? '#999' : '#888'); a.addColorStop(1, '#6a6a6a');
      g.fillStyle = a; g.fillRect(x * w, y * w, w, w);
    }
  },
  twill(g, S) {
    g.fillStyle = '#787878'; g.fillRect(0, 0, S, S);
    g.strokeStyle = '#8a8a8a'; g.lineWidth = S / 34;
    for (let i = -16; i < 32; i++) { g.beginPath(); g.moveTo(i * S / 16, 0); g.lineTo((i + 16) * S / 16, S); g.stroke(); }
  },
  slots(g, S) {
    // cherries, bells, sevens and bars in the windows of a slot machine
    const w = S / 3;
    g.fillStyle = '#c8102e'; g.fillRect(0, 0, S, S);
    const seven = (x, y) => { glyph(g, S, SEVEN.map(([a, b]) => [x / S + (a - 0.5) * 0.26, y / S + (b - 0.5) * 0.26]), '#d8001c', '#ffc62e', 0.012); };
    const cherry = (x, y) => { g.strokeStyle = '#1f8a35'; g.lineWidth = S * 0.014; g.beginPath(); g.moveTo(x - w * 0.18, y + w * 0.1); g.quadraticCurveTo(x - w * 0.08, y - w * 0.2, x + w * 0.1, y - w * 0.28); g.quadraticCurveTo(x + w * 0.16, y - w * 0.1, x + w * 0.18, y + w * 0.14); g.stroke(); for (const [d, e] of [[-0.18, 0.14], [0.18, 0.18]]) disc(g, x + w * d, y + w * e, w * 0.15, '#e0102c', '#ff8a90'); };
    const bell = (x, y) => { g.fillStyle = '#f2a900'; g.beginPath(); g.moveTo(x - w * 0.26, y + w * 0.16); g.quadraticCurveTo(x - w * 0.16, y + w * 0.05, x - w * 0.16, y - w * 0.08); g.arc(x, y - w * 0.08, w * 0.16, Math.PI, 0); g.quadraticCurveTo(x + w * 0.16, y + w * 0.05, x + w * 0.26, y + w * 0.16); g.closePath(); g.fill(); disc(g, x, y + w * 0.2, w * 0.07, '#b87400', '#ffd24a'); };
    const bar = (x, y) => { g.fillStyle = '#10141e'; g.fillRect(x - w * 0.34, y - w * 0.15, w * 0.68, w * 0.3); g.fillStyle = '#fff'; g.font = `900 ${S * 0.085}px Impact, "Arial Black", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('BAR', x, y + S * 0.005); };
    const row = [[seven, cherry, bell], [bar, seven, cherry], [bell, bar, seven]];
    for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) {
      g.fillStyle = '#fff7e6'; round(g, x * w + w * 0.05, y * w + w * 0.05, w * 0.9, w * 0.9, w * 0.14); g.fill();
      row[y][x](x * w + w / 2, y * w + w / 2);
    }
  },
  aloha(g, S, rand) {
    const leaf = (x, y, a, l, c) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = c; for (let i = 0; i < 6; i++) for (const d of [-1, 1]) { g.beginPath(); g.ellipse(l * (0.2 + i * 0.13), d * l * 0.13, l * 0.2, l * 0.055, d * 0.7, 0, 7); g.fill(); } g.restore(); };
    const flower = (x, y, r, c, m) => { for (let i = 0; i < 5; i++) { const a = i * 1.2566 + r; g.fillStyle = c; g.beginPath(); g.ellipse(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.55, r * 0.42, a, 0, 7); g.fill(); } disc(g, x, y, r * 0.24, m, m); };
    const all = (fn, x, y, ...rest) => { for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) fn(x + ox, y + oy, ...rest); };
    for (const [x, y, a] of [[0.1, 0.2, 0.6], [0.55, 0.1, 2.4], [0.85, 0.55, 3.9], [0.3, 0.65, 5.2], [0.62, 0.85, 0.2], [0.05, 0.85, 1.4]]) all(leaf, x * S, y * S, a, S * 0.27, rand() < 0.5 ? '#0f7f64' : '#1ca37c');
    for (const [x, y, c, m] of [[0.24, 0.28, '#fff4e2', '#ffb400'], [0.74, 0.3, '#ff5f8a', '#ffe06a'], [0.48, 0.6, '#ffb52e', '#d8402a'], [0.9, 0.84, '#fff4e2', '#ff7aa8'], [0.14, 0.72, '#ff5f8a', '#ffe06a']]) all(flower, x * S, y * S, S * 0.13, c, m);
  },
  plaid(g, S) {
    for (const [at, w, c] of [[0.05, 0.2, 'rgba(20,20,30,0.55)'], [0.55, 0.2, 'rgba(20,20,30,0.55)'], [0.36, 0.035, 'rgba(255,230,160,0.8)'], [0.86, 0.035, 'rgba(255,230,160,0.8)']]) { g.fillStyle = c; g.fillRect(at * S, 0, w * S, S); g.fillRect(0, at * S, S, w * S); }
  },
  bandana(g, S) {
    g.fillStyle = g.strokeStyle = '#fff';
    const drop = (x, y, a, r) => { g.save(); g.translate(x, y); g.rotate(a); g.lineWidth = S * 0.014; g.beginPath(); g.moveTo(0, -r); g.quadraticCurveTo(r * 0.95, 0, 0, r * 0.7); g.quadraticCurveTo(-r * 0.95, 0, 0, -r); g.stroke(); disc(g, 0, r * 0.12, r * 0.24, '#fff', '#fff'); g.restore(); };
    drop(S * 0.25, S * 0.25, 0.6, S * 0.15); drop(S * 0.75, S * 0.75, 3.7, S * 0.15);
    for (const [x, y] of [[0.75, 0.25], [0.25, 0.75]]) { disc(g, x * S, y * S, S * 0.04, '#fff', '#fff'); for (let i = 0; i < 8; i++) disc(g, x * S + Math.cos(i * 0.785) * S * 0.09, y * S + Math.sin(i * 0.785) * S * 0.09, S * 0.018, '#fff', '#fff'); }
    for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5], [0.5, 0], [0, 0.5], [0.5, 1], [1, 0.5]]) disc(g, x * S, y * S, S * 0.025, '#fff', '#fff');
  },
  super(g, S) {
    glyph(g, S, [[0.5, 0.14], [0.62, 0.14], [0.84, 0.86], [0.66, 0.86], [0.615, 0.7], [0.385, 0.7], [0.34, 0.86], [0.16, 0.86], [0.38, 0.14]], '#e01f2d', '#7d0a16');
    glyph(g, S, [[0.5, 0.33], [0.575, 0.56], [0.425, 0.56]], '#ffd030', '#7d0a16', 0.02);
  },
  seven(g, S) { glyph(g, S, SEVEN, '#ffffff', '#0a2050'); },
  patrol(g, S) {
    g.strokeStyle = '#fff'; g.lineCap = 'round'; g.translate(S / 2, S * 0.37);
    for (let i = 0; i < 6; i++) { g.save(); g.rotate(i * Math.PI / 3); g.lineWidth = S * 0.045; line(g, 0, 0, 0, S * 0.27); line(g, 0, S * 0.15, S * 0.08, S * 0.23); line(g, 0, S * 0.15, -S * 0.08, S * 0.23); g.restore(); }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#fff'; g.font = `900 ${S * 0.2}px Impact, "Arial Black", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('PATROL', S / 2, S * 0.83);
  },
  jackpot(g, S) { for (let i = 0; i < 3; i++) glyph(g, S, SEVEN.map(([x, y]) => [0.02 + (i + x * 1.04) * 0.32, 0.03 + y * 0.94]), '#e01020', '#5a0008', 0.03); },
  stripes(g, S) { g.fillStyle = '#1a1820'; g.fillRect(0, S * 0.25, S, S * 0.5); },
  robot(g, S) {
    // a little robot face
    g.fillStyle = '#38f0e0'; round(g, S * 0.14, S * 0.26, S * 0.72, S * 0.54, S * 0.12); g.fill();
    g.fillRect(S * 0.475, S * 0.1, S * 0.05, S * 0.18); disc(g, S / 2, S * 0.1, S * 0.06, '#ff5fb0', '#ff5fb0');
    g.fillStyle = '#231a3c'; round(g, S * 0.2, S * 0.32, S * 0.6, S * 0.42, S * 0.08); g.fill();
    disc(g, S * 0.36, S * 0.47, S * 0.07, '#38f0e0', '#fff'); disc(g, S * 0.64, S * 0.47, S * 0.07, '#38f0e0', '#fff');
    g.strokeStyle = '#38f0e0'; g.lineWidth = S * 0.035; g.beginPath(); g.arc(S / 2, S * 0.55, S * 0.12, 0.3, Math.PI - 0.3); g.stroke();
  },
  suits(g, S) {
    for (const [i, x, y] of [[0, 0.25, 0.25], [1, 0.75, 0.25], [2, 0.25, 0.75], [3, 0.75, 0.75]]) {
      g.save(); g.translate(x * S, y * S); g.scale(S * 0.13, S * 0.13); g.fillStyle = i % 2 ? '#d8242e' : '#cfd6e4'; g.beginPath();
      if (i === 1) { g.moveTo(0, 1); g.bezierCurveTo(-1.7, -0.3, -0.7, -1.3, 0, -0.45); g.bezierCurveTo(0.7, -1.3, 1.7, -0.3, 0, 1); }
      else if (i === 2) { g.moveTo(0, -1); g.bezierCurveTo(-1.7, 0.3, -0.7, 1.2, -0.1, 0.45); g.lineTo(-0.4, 1); g.lineTo(0.4, 1); g.lineTo(0.1, 0.45); g.bezierCurveTo(0.7, 1.2, 1.7, 0.3, 0, -1); }
      else if (i === 3) { g.moveTo(0, -1); g.lineTo(0.72, 0); g.lineTo(0, 1); g.lineTo(-0.72, 0); }
      else { for (const [a, b] of [[0, -0.5], [-0.48, 0.2], [0.48, 0.2]]) { g.moveTo(a + 0.45, b); g.arc(a, b, 0.45, 0, 7); } g.moveTo(0, 0); g.lineTo(-0.35, 1); g.lineTo(0.35, 1); }
      g.fill(); g.restore();
    }
  },
  anchor(g, S) {
    g.strokeStyle = '#f2c23c'; g.lineCap = 'round'; g.lineWidth = S * 0.08;
    g.beginPath(); g.arc(S / 2, S * 0.2, S * 0.08, 0, 7); g.stroke();
    line(g, S / 2, S * 0.3, S / 2, S * 0.86); line(g, S * 0.33, S * 0.42, S * 0.67, S * 0.42);
    g.beginPath(); g.arc(S / 2, S * 0.52, S * 0.34, 0.35, Math.PI - 0.35); g.stroke();
  },
  bones(g, S) {
    // a crab skull over crossed claws: round face, two eyes on stalks
    g.strokeStyle = g.fillStyle = '#f4f0e6'; g.lineCap = 'round'; g.lineWidth = S * 0.07;
    line(g, S * 0.18, S * 0.86, S * 0.82, S * 0.58); line(g, S * 0.82, S * 0.86, S * 0.18, S * 0.58);
    for (const [x, y] of [[0.16, 0.88], [0.84, 0.88], [0.16, 0.56], [0.84, 0.56]]) disc(g, x * S, y * S, S * 0.065, '#f4f0e6', '#f4f0e6');
    line(g, S * 0.4, S * 0.4, S * 0.36, S * 0.16); line(g, S * 0.6, S * 0.4, S * 0.64, S * 0.16);
    disc(g, S * 0.36, S * 0.15, S * 0.075, '#f4f0e6', '#f4f0e6'); disc(g, S * 0.64, S * 0.15, S * 0.075, '#f4f0e6', '#f4f0e6');
    g.beginPath(); g.ellipse(S / 2, S * 0.47, S * 0.27, S * 0.2, 0, 0, 7); g.fill();
    disc(g, S * 0.41, S * 0.46, S * 0.06, '#15131a', '#15131a'); disc(g, S * 0.59, S * 0.46, S * 0.06, '#15131a', '#15131a');
    g.strokeStyle = '#15131a'; g.lineWidth = S * 0.025; line(g, S * 0.42, S * 0.59, S * 0.58, S * 0.59);
  },
};

function disc(g, x, y, r, c, hi) { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); if (hi !== c) { g.fillStyle = hi; g.beginPath(); g.arc(x - r * 0.3, y - r * 0.3, r * 0.28, 0, 7); g.fill(); } }
function line(g, x0, y0, x1, y1) { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
function round(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
// drawn, not typed: fonts differ from machine to machine
const SEVEN = [[0.16, 0.14], [0.86, 0.14], [0.86, 0.3], [0.56, 0.88], [0.34, 0.88], [0.6, 0.35], [0.32, 0.35], [0.32, 0.42], [0.16, 0.42]];
function glyph(g, S, pts, fill, edge, w = 0.06) { g.lineJoin = 'round'; g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x * S, y * S)); g.closePath(); g.strokeStyle = edge; g.lineWidth = S * w * 2; g.stroke(); g.fillStyle = fill; g.fill(); }

let prints = null, users = 0;
function printTexture() {
  if (prints) return prints;
  const S = typeof document === 'undefined' ? 1 : 256, data = new Uint8Array(S * S * 4 * LAYERS);
  if (S > 1) {
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d', { willReadFrequently: true });
    for (const name in INK) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, S, S);
      g.save(); DRAW[name](g, S, rng(INK[name] * 77)); g.restore();
      const px = g.getImageData(0, 0, S, S).data, base = INK[name] * S * S * 4, weave = INK[name] <= WEAVES;
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const a = (y * S + x) * 4, o = base + ((S - 1 - y) * S + x) * 4, alpha = px[a + 3] / 255;
        // inks: linear light times cover, stored as a square root; weaves: as drawn, 0.5 = no change
        for (let k = 0; k < 3; k++) data[o + k] = weave ? px[a + k] : 255 * Math.sqrt(Math.pow(px[a + k] / 255, 2.2) * alpha);
        data[o + 3] = px[a + 3];
      }
    }
    c.width = c.height = 0;
  }
  prints = new THREE.DataArrayTexture(data, S, S, LAYERS);
  prints.format = THREE.RGBAFormat;
  prints.type = THREE.UnsignedByteType;
  prints.wrapS = prints.wrapT = THREE.RepeatWrapping;
  prints.minFilter = THREE.LinearMipmapLinearFilter;
  prints.magFilter = THREE.LinearFilter;
  prints.generateMipmaps = true;
  prints.anisotropy = 4;
  prints.needsUpdate = true;
  return prints;
}

const VERT_PARS = /* glsl */`
attribute vec4 aPrint;
attribute float aFlap;
uniform vec3 uSway;
uniform float uFurTime;
flat varying vec2 vInk;
varying vec2 vInkUv;
varying vec3 vBindN;`;
const VERT = /* glsl */`
vInk = aPrint.xy; vInkUv = aPrint.zw; vBindN = normal;
transformed += (uSway * 1.6 + vec3(sin(uFurTime * 2.1 + position.y * 0.5), 0.0, cos(uFurTime * 1.7 + position.x * 0.4)) * 0.09) * aFlap;`;
const FRAG_PARS = /* glsl */`
uniform highp sampler2DArray uPrints;
uniform float uHue, uMask;
flat varying vec2 vInk;
varying vec2 vInkUv;
varying vec3 vBindN;
vec2 costumePrint(inout vec3 base) {
  vec2 pat = vec2(0.5, 1.0);
  float layer = floor(vInk.x + 0.5);
  if (layer > 0.5) {
    vec4 t;
    vec3 q = vBind * vInk.y, w = vBindN * vBindN; w *= w; w /= w.x + w.y + w.z + 1e-5;
    vec2 u = vInk.y > 0.0 ? q.xy : vInkUv;
    t = texture(uPrints, vec3(u, layer));
    if (vInk.y > 0.0) t = t * w.z + texture(uPrints, vec3(q.zy, layer)) * w.x + texture(uPrints, vec3(q.xz, layer)) * w.y;
    if (layer < ${WEAVES}.5) { pat = vec2(t.g, 1.0); base *= t.rgb * 2.0; }
    else base = base * (1.0 - t.a) + t.rgb * t.rgb;
  }
  if (uHue != 0.0) {
    // two of the same monster: the second one's clothes turn round the colour wheel, black and white stay
    vec3 k = vec3(0.57735);
    float c = cos(uHue), s = sin(uHue), y = dot(base, vec3(0.2126, 0.7152, 0.0722));
    base = max(base * c + cross(k, base) * s + k * dot(k, base) * (1.0 - c), 0.0);
    base *= y / max(dot(base, vec3(0.2126, 0.7152, 0.0722)), 1e-4);
    base = min(base, 1.0);
  }
  return pat;
}`;
const MASK = /* glsl */`
if (uMask > 0.0) {
  // not won yet: only the shape
  float edge = pow(max(1.0 - saturate(dot(nonPerturbedNormal, normalize(vViewPosition))), 1e-4), 2.2);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.006, 0.008, 0.02), uMask);
  roughnessFactor = 1.0; metalnessFactor = 0.0;
  totalEmissiveRadiance = mix(totalEmissiveRadiance, vec3(0.008, 0.012, 0.035) + vec3(0.12, 0.3, 0.75) * edge, uMask);
}`;

/**
 * Clothes for the monster that wears `body` (its material). It shares that material's flash, rage, guard and glow, and
 * the coat's sway, so there is nothing to keep in step. sway: { uSway, uFurTime } holders; hue: turn of the colours.
 */
export function createClothMaterial(body, sway, { coated = true, hue = 0, rim = {} } = {}) {
  const mat = createBodyMaterial({ pattern: 'none', bump: 0.05, coated, ...rim });
  const u = mat.userData.uniforms, from = body.userData.uniforms;
  for (const k of ['uFlash', 'uFlashColor', 'uRage', 'uRageColor', 'uGuard', 'uGuardColor', 'uGlow']) u[k] = from[k];
  Object.assign(u, sway, { uPrints: { value: printTexture() }, uHue: { value: hue }, uMask: { value: 0 } });
  users++;
  const base = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, renderer) => {
    base(shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('attribute vec3 aSurf;', `attribute vec3 aSurf;\n${VERT_PARS}`)
      .replace('vBind = position;', `vBind = position;\n${VERT}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <lights_pars_begin>', `#include <lights_pars_begin>\n${FRAG_PARS}`)
      .replace('vec2 mpat = mpattern(vBind);', 'vec2 mpat = costumePrint(diffuseColor.rgb);')
      .replace('#include <lights_physical_fragment>', `${MASK}\n#include <lights_physical_fragment>`);
  };
  mat.customProgramCacheKey = () => `monster-cloth${coated ? '' : '-low'}`;
  mat.addEventListener('dispose', function gone() {
    mat.removeEventListener('dispose', gone);
    if (--users === 0) prints.dispose(); // back on the graphics card the next time somebody dresses up
  });
  return mat;
}
