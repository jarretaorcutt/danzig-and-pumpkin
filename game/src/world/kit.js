// Shared building blocks for both city layouts.
import * as THREE from 'three';
import { makeCanvas, canvasTexture } from './util.js';
import { STYLE } from './facade.js';
import { ANIM, neonText, signPanel, tagPart } from './decor.js';
import { patchParts } from './parts.js';
import danzigUrl from '../../assets/danzig.png';
import pumpkinUrl from '../../assets/pumpkin.png';
import kittyUrl from '../../assets/kitty.png';
import atreyuUrl from '../../assets/atreyu.png';
import shilohUrl from '../../assets/shiloh.png';
import kylaUrl from '../../assets/kyla.png';

export const PHOTOS = { danzig: danzigUrl, pumpkin: pumpkinUrl, kitty: kittyUrl, atreyu: atreyuUrl, shiloh: shilohUrl, kyla: kylaUrl };

export function faceCells(g, face, j0 = 0, j1 = g.levels - 1) {
  const out = [];
  for (let j = j0; j <= j1; j++) {
    if (face === '+z' || face === '-z') {
      const k = face === '+z' ? g.nz - 1 : 0;
      for (let i = 0; i < g.nx; i++) { const c = g.at(i, j, k); if (c) out.push(c); }
    } else {
      const i = face === '+x' ? g.nx - 1 : 0;
      for (let k = 0; k < g.nz; k++) { const c = g.at(i, j, k); if (c) out.push(c); }
    }
  }
  return out;
}

export function facePos(g, face) {
  if (face === '+z') return { x: g.x, z: g.z + g.d / 2, yaw: 0, width: g.w, nx: 0, nz: 1 };
  if (face === '-z') return { x: g.x, z: g.z - g.d / 2, yaw: Math.PI, width: g.w, nx: 0, nz: -1 };
  if (face === '+x') return { x: g.x + g.w / 2, z: g.z, yaw: Math.PI / 2, width: g.d, nx: 1, nz: 0 };
  return { x: g.x - g.w / 2, z: g.z, yaw: -Math.PI / 2, width: g.d, nx: -1, nz: 0 };
}

/** Keep a decoration part in step with its building (fade and sinking). */
export function follow(C, s, part) {
  C.followers.push({ s, part });
}

/** A new part that breaks (sparks, glass) once the blocks behind it are mostly gone. */
export function breakablePart(C, s, cells, need, pos, color, glowKey) {
  const part = C.parts.add();
  follow(C, s, part);
  C.sys.watch(s, cells, need, () => {
    C.parts.set(part, 2, 1);
    if (pos) {
      C.fx.sparks(pos.clone(), new THREE.Vector3(0, 1, 0), color, 24);
      C.fx.glass(pos.clone(), 14);
    }
    if (glowKey && C.painter.killGlows(glowKey)) C.lightsDirty = true;
  });
  return part;
}

/** Atlas sign glued to a wall: breaks with the cells behind it. */
export function wallSign(C, s, cells, rect, { x, y, z, w, h, yaw = 0, anim = [0, 0, 0], layer = 'solid', color = 0xffffff, glowKey }) {
  const part = breakablePart(C, s, cells, 0.62, new THREE.Vector3(x, y, z), color, glowKey);
  C.atlas.add(rect, { x, y, z, w, h, yaw, part, anim, layer });
  return part;
}

/** Vertical neon tubes up the corners, one segment per storey so they break where hit. */
export function cornerNeon(C, s, g, color, { from = 1, to = g.levels - 1, boost = 1.45, thick = 0.75, anim = [ANIM.FLICKER, 0, 0], chase = false } = {}) {
  const corners = [[0, 0, -1, -1], [g.nx - 1, 0, 1, -1], [0, g.nz - 1, -1, 1], [g.nx - 1, g.nz - 1, 1, 1]];
  corners.forEach(([i, k, sx, sz], n) => {
    for (let j = from; j <= to; j++) {
      const c = g.at(i, j, k);
      if (!c) continue;
      C.sys.trim('neon', {
        x: g.x + sx * (g.w / 2 + 0.28), y: c.y, z: g.z + sz * (g.d / 2 + 0.28),
        sx: thick, sy: g.levelH * 0.98, sz: thick, color, boost, cell: c,
        anim: chase ? [ANIM.PULSE, j * 0.07 + n * 0.25, 0.6] : [anim[0], n * 0.31 + j * 0.011, anim[2]],
      });
    }
  });
}

/** A glowing ring around one storey. */
export function floorBand(C, s, g, level, color, { boost = 1.35, yOff = 0.45, thick = 0.35, anim = [ANIM.STEADY, 0, 0], faces = ['+z', '-z', '+x', '-x'] } = {}) {
  for (const face of faces) {
    const p = facePos(g, face);
    const cells = faceCells(g, face, level, level);
    cells.forEach((c, i) => {
      const along = p.nz !== 0 ? g.sx : g.sz;
      C.sys.trim('neon', {
        x: p.nz !== 0 ? c.x : p.x + p.nx * 0.3, y: c.y + g.levelH * yOff, z: p.nz !== 0 ? p.z + p.nz * 0.3 : c.z,
        sx: p.nz !== 0 ? along : thick, sy: thick, sz: p.nz !== 0 ? thick : along,
        color, boost, cell: c, anim: [anim[0], i / Math.max(1, cells.length) * 2, anim[2]],
      });
    });
  }
}

/** Chasing light bulbs along a horizontal run attached to cells. */
export function bulbRow(C, cells, face, p, y, colorA, { step = 1.5, boost = 1.9, speed = 1.3, size = 0.75, out = 0.6 } = {}) {
  let n = 0;
  for (const c of cells) {
    const horizontal = p.nz !== 0;
    const span = horizontal ? c.sx : c.sz;
    const count = Math.max(1, Math.round(span / step));
    for (let b = 0; b < count; b++) {
      const t = (b + 0.5) / count - 0.5;
      if (C.low && n % 2) { n++; continue; }
      C.sys.trim('bulb', {
        x: horizontal ? c.x + t * span : p.x + p.nx * out,
        y, z: horizontal ? p.z + p.nz * out : c.z + t * span,
        sx: size, sy: size, sz: size, color: colorA, boost, cell: c,
        anim: [ANIM.CHASE, (horizontal ? (c.x + t * span) * p.nz : -(c.z + t * span) * p.nx) * 0.16, speed],
      });
      n++;
    }
  }
}

/**
 * Casino-style entrance marquee: a deep canopy at street level with lettering and racing bulbs.
 * Everything is attached to the wall blocks so it is ripped off with them.
 */
export function marquee(C, s, g, face, { text, color = '#ff3fb4', sub, photo, height = 6.5, glowKey }) {
  const p = facePos(g, face);
  const low = faceCells(g, face, 1, 1);
  const y = g.base + g.levelH * 1.72;
  const depth = 2.6;
  for (const c of low) {
    const horizontal = p.nz !== 0;
    C.sys.trim('box', {
      x: horizontal ? c.x : p.x + p.nx * depth / 2, y, z: horizontal ? p.z + p.nz * depth / 2 : c.z,
      sx: horizontal ? g.sx : depth, sy: height, sz: horizontal ? depth : g.sz, color: 0x17101c, cell: c,
    });
  }
  const hex = new THREE.Color(color).getHex();
  bulbRow(C, low, face, p, y - height / 2 - 0.15, 0xffd070, { out: depth + 0.2, speed: 1.6 });
  bulbRow(C, low, face, p, y + height / 2 + 0.15, hex, { out: depth + 0.2, speed: -1.1 });
  const w = Math.min(p.width * 0.94, 46), h = height * 0.92;
  const rect = C.atlas.rect(512, Math.round((512 * h) / w), (ctx, W, H) => {
    const gr = ctx.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, '#1c0826');
    gr.addColorStop(1, '#08030f');
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = color;
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, W - 12, H - 12);
    if (sub) {
      neonText(ctx, text, W / 2, H * 0.4, { size: H * 0.54, color, maxWidth: W * 0.9 });
      neonText(ctx, sub, W / 2, H * 0.78, { size: H * 0.22, color: '#ffc93c', maxWidth: W * 0.9, blur: 8 });
    } else neonText(ctx, text, W / 2, H * 0.53, { size: H * 0.68, color, maxWidth: W * 0.9 });
  });
  wallSign(C, s, low, rect, {
    x: p.x + p.nx * (depth + 0.2), y, z: p.z + p.nz * (depth + 0.2), w, h, yaw: p.yaw, anim: [ANIM.FLICKER, Math.abs(p.x) * 0.01, 0], color: hex, glowKey,
  });
  if (photo) {
    photoBoard(C, s, faceCells(g, face, 3, 5), PHOTOS[photo], {
      x: p.x + p.nx * 0.9, y: g.base + g.levelH * 4.7, z: p.z + p.nz * 0.9, w: 13, h: 13, yaw: p.yaw, border: color,
    });
  }
  // coloured spill on the pavement
  C.painter.glow(p.x + p.nx * 9, p.z + p.nz * 9, 20, hex, 0.55, p.nz !== 0 ? 1.4 : 0.8, p.nz !== 0 ? 0.8 : 1.4, glowKey);
}

/** A framed photograph that tumbles off the wall when the wall goes. */
export function photoBoard(C, s, cells, url, { x, y, z, w, h, yaw = 0, border = '#ffd24a', caption }) {
  const [cv, ctx] = makeCanvas(512, 512);
  const tex = canvasTexture(cv);
  const paint = (img) => {
    const gr = ctx.createRadialGradient(256, 230, 30, 256, 256, 380);
    gr.addColorStop(0, '#ffdf8a');
    gr.addColorStop(0.55, '#c4508a');
    gr.addColorStop(1, '#2a0e3c');
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, 512, 512);
    ctx.save();
    ctx.translate(256, 256);
    ctx.fillStyle = 'rgba(255,240,190,0.14)';
    for (let i = 0; i < 18; i++) {
      ctx.rotate((Math.PI * 2) / 18);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(420, -36);
      ctx.lineTo(420, 36);
      ctx.fill();
    }
    ctx.restore();
    if (img) ctx.drawImage(img, 36, caption ? 8 : 36, 440, 440);
    ctx.lineWidth = 22;
    ctx.strokeStyle = border;
    ctx.strokeRect(11, 11, 490, 490);
    if (caption) {
      ctx.fillStyle = 'rgba(12,4,20,0.85)';
      ctx.fillRect(22, 408, 468, 82);
      neonText(ctx, caption, 256, 450, { size: 58, color: border, maxWidth: 440, blur: 8 });
    }
    tex.needsUpdate = true;
  };
  paint(null);
  const img = new Image();
  img.onload = () => paint(img);
  img.src = url;
  return C.riders.add(s, cells, 0.6, (part) => {
    const panel = signPanel(C.U, part, tex, w, h, { thickness: 0.6, edge: 0x2a1830, boost: 1.0 });
    panel.position.set(x, y, z);
    panel.rotation.y = yaw;
    return panel;
  }, { halfH: 1, color: 0xffc050 });
}

/** A big lit sign standing on a roof; it topples when the roof is smashed. */
export function rooftopSign(C, s, g, face, { text, sub, color = '#2fe6ff', w = 28, h = 8, inset = 3, anim = [ANIM.FLICKER, 0.2, 0] }) {
  const p = facePos(g, face);
  const top = g.levels - 1;
  const cells = faceCells(g, face, top, top);
  const y = g.base + g.height + h / 2 + 1.6;
  const x = p.x - p.nx * inset, z = p.z - p.nz * inset;
  const [cv, ctx] = makeCanvas(1024, Math.round((1024 * h) / w));
  const H = cv.height;
  ctx.fillStyle = '#0c0614';
  ctx.fillRect(0, 0, 1024, H);
  ctx.strokeStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 18;
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, 996, H - 28);
  if (sub) {
    neonText(ctx, text, 512, H * 0.4, { size: H * 0.55, color, maxWidth: 940 });
    neonText(ctx, sub, 512, H * 0.78, { size: H * 0.2, color: '#ffd24a', maxWidth: 940, blur: 12 });
  } else neonText(ctx, text, 512, H * 0.53, { size: H * 0.66, color, maxWidth: 940 });
  const tex = canvasTexture(cv);
  const hex = new THREE.Color(color).getHex();
  C.riders.add(s, cells, 0.62, (part) => {
    const panel = signPanel(C.U, part, tex, w, h, { thickness: 0.7, anim, boost: 0.98 });
    // legs down to the roof
    const legs = [];
    for (const lx of [-w * 0.36, 0, w * 0.36]) {
      const geo = tagPart(new THREE.BoxGeometry(0.5, 3.4, 0.5), part);
      geo.translate(lx, -h / 2 - 1, -0.2);
      legs.push(new THREE.Mesh(geo, patchParts(new THREE.MeshStandardMaterial({ color: 0x25222c, roughness: 0.6, metalness: 0.5 }), C.U)));
    }
    panel.add(...legs);
    panel.position.set(x, y, z);
    panel.rotation.y = p.yaw;
    return panel;
  }, { halfH: 1.2, color: hex });
}

/** Rooftop hardware that can be grabbed and thrown. */
export function roofClutter(C, g, kinds, { inset = 0.5 } = {}) {
  const top = g.levels - 1;
  const spots = [];
  for (let i = 0; i < g.nx; i++) for (let k = 0; k < g.nz; k++) { const c = g.at(i, top, k); if (c) spots.push(c); }
  const used = new Set();
  for (const kind of kinds) {
    for (let tries = 0; tries < 12; tries++) {
      const c = spots[(C.rand() * spots.length) | 0];
      if (used.has(c)) continue;
      used.add(c);
      C.props.add(kind, c.x + (C.rand() - 0.5) * inset, c.z + (C.rand() - 0.5) * inset, {
        y: c.y + c.hy, cell: c, yaw: C.rand() * Math.PI * 2,
        color: kind === 'watertower' || kind === 'ac' || kind === 'dish' ? 0xffffff : 0xdddddd,
      });
      break;
    }
  }
}

/** Parapet lip round the roof, so rooflines read crisply. */
export function parapet(C, s, g, color, { h = 0.9, t = 0.6, level = g.levels - 1 } = {}) {
  for (const face of ['+z', '-z', '+x', '-x']) {
    const p = facePos(g, face);
    for (const c of faceCells(g, face, level, level)) {
      const horizontal = p.nz !== 0;
      C.sys.trim('box', {
        x: horizontal ? c.x : p.x, y: c.y + c.hy + h / 2, z: horizontal ? p.z : c.z,
        sx: horizontal ? g.sx : t, sy: h, sz: horizontal ? t : g.sz, color, cell: c,
      });
    }
  }
}

/** Lamp posts at a list of [x, z, yaw] with light pools painted beneath them. */
export function lamps(C, list, { kind = 'lamp', color = 0xffc870, radius = 13, alpha = 0.55 } = {}) {
  for (const [x, z, yaw = 0] of list) {
    C.props.add(kind, x, z, { yaw });
    const reach = kind === 'lamp' ? 2.2 : 0;
    C.painter.glow(x + Math.cos(yaw) * reach, z - Math.sin(yaw) * reach, radius, color, alpha);
  }
}

const CAR_COLORS = [0xd23a2e, 0x2b63c9, 0xe8e6e0, 0x1b1d22, 0xf2a91c, 0x2f9c6a, 0x7a42b8, 0x8a9099];

export function car(C, x, z, yaw, kind, color) {
  const k = kind ?? C.rand.pick(['sedan', 'sedan', 'sedan', 'sports', 'pickup']);
  const c = color ?? (k === 'taxi' ? 0xf6c11a : k === 'bus' ? C.rand.pick([0x2f7fd0, 0xd8d8d8, 0xc8402c]) : k === 'limo' ? C.rand.pick([0xf0f0f0, 0x15151a]) : C.rand.pick(CAR_COLORS));
  return C.props.add(k, x, z, { yaw, color: c });
}

/** Distant, indestructible city filling the horizon. Uses the same window shader. */
export function backdrop(C, items) {
  // every city passes here before anything is drawn: hand the quality and night level to the parts that need them
  C.material.setQuality?.(C.quality);
  C.atlas.low = C.low;
  C.props.night = C.U.uNight;
  const n = items.length;
  if (!n) return;
  const geo = new THREE.BoxGeometry(1, 1, 1);
  geo.deleteAttribute('uv');
  const aRest = new Float32Array(n * 4), aSize = new Float32Array(n * 4), aTaper = new Float32Array(n * 4), aInfo = new Float32Array(n * 4);
  const mesh = new THREE.InstancedMesh(geo, C.material, n);
  const m = new THREE.Matrix4(), col = new THREE.Color();
  items.forEach((b, i) => {
    m.makeScale(b.w, b.h, b.d);
    m.setPosition(b.x, b.y + b.h / 2, b.z);
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, col.set(b.color));
    aRest.set([b.w / 2, b.h / 2, b.d / 2, 0], i * 4);
    aSize.set([b.w, b.h, b.d, b.style ?? STYLE.OFFICE], i * 4);
    aTaper.set([0, 0, 0, 1], i * 4);
    aInfo.set([1 | 2 | 4 | 16 | 32, 0, C.rand() * 0.99, 0], i * 4);
  });
  geo.setAttribute('aRest', new THREE.InstancedBufferAttribute(aRest, 4));
  geo.setAttribute('aSize', new THREE.InstancedBufferAttribute(aSize, 4));
  geo.setAttribute('aTaper', new THREE.InstancedBufferAttribute(aTaper, 4));
  geo.setAttribute('aInfo', new THREE.InstancedBufferAttribute(aInfo, 4));
  mesh.computeBoundingSphere();
  mesh.name = 'world-backdrop';
  C.group.add(mesh);
  C.disposables.push(geo, mesh);
}

/** A sweeping searchlight beam standing on a roof. */
export function searchlight(C, s, x, y, z, color, phase) {
  const geo = new THREE.CylinderGeometry(13, 0.9, 230, 20, 1, true);
  geo.translate(0, 115, 0);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uColor: { value: new THREE.Color(color) } },
    vertexShader: /* glsl */`
      varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColor; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main() {
        float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.6);
        float a = pow(1.0 - vUv.y, 1.7) * 0.17 * edge;
        gl_FragColor = vec4(uColor * a, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  C.group.add(mesh);
  C.disposables.push(geo, mat);
  C.anims.push((dt, t) => {
    mesh.visible = s.state === 0;
    mesh.rotation.set(Math.cos(t * 0.23 + phase * 2) * 0.32 - 0.1, 0, Math.sin(t * 0.31 + phase) * 0.5);
  });
}

export { STYLE, ANIM };
