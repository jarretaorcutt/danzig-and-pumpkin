// Portrait images. The family pets are the real photos (with die-cut "sticker" treatment made
// on a canvas); the other monsters use the engine's 3D render, or a drawn emblem until one exists.
import danzigPng from '../../assets/danzig.png';
import pumpkinPng from '../../assets/pumpkin.png';
import kittyPng from '../../assets/kitty.png';
import atreyuPng from '../../assets/atreyu.png';
import shilohPng from '../../assets/shiloh.png';
import kylaPng from '../../assets/kyla.png';
import { emblem } from './art.js';

const PHOTOS = {
  danzig: { src: danzigPng, crop: 0.815, glow: '#a86bff' },
  pumpkin: { src: pumpkinPng, crop: 1, glow: '#ff7a1a' },
  kitty: { src: kittyPng, crop: 1, glow: '#ff5a3c' },
  atreyu: { src: atreyuPng, crop: 1, glow: '#5a86ff' },
  shiloh: { src: shilohPng, crop: 1, glow: '#ff7ac0' },
  kyla: { src: kylaPng, crop: 1, glow: '#ff4040' },
};

export function createPortraits(provider) {
  const stickers = {};
  const renders = {};
  const emblems = {};
  const nodes = new Set();

  function source(id, kind) {
    const photo = PHOTOS[id];
    if (photo) return (kind === 'sticker' && stickers[id]) || photo.src;
    if (!renders[id]) {
      let url = null;
      try {
        url = provider ? provider(id) : null;
      } catch {
        url = null;
      }
      if (url) renders[id] = url;
    }
    return renders[id] || (emblems[id] ||= emblem(id));
  }

  function apply(img) {
    const id = img.dataset.portrait;
    if (!id) return;
    const url = source(id, img.dataset.kind);
    if (img.dpSrc !== url) {
      img.dpSrc = url;
      img.src = url;
    }
    const isPhoto = !!PHOTOS[id];
    img.classList.toggle('is-photo', isPhoto);
    img.classList.toggle('is-emblem', !isPhoto && url === emblems[id]);
    img.classList.toggle('is-render', !isPhoto && url === renders[id]);
  }

  /** Make (or retarget) a portrait <img>. kind 'bust' = the photo as is, 'sticker' = white die-cut. */
  function image(id, kind = 'bust', cls = '') {
    const img = document.createElement('img');
    img.className = `dp-portrait ${cls}`;
    img.alt = '';
    img.draggable = false;
    img.dataset.kind = kind;
    set(img, id);
    return img;
  }

  function set(img, id) {
    if (img.dataset.portrait !== id) {
      img.dataset.portrait = id;
      img.dataset.monster = id;
    }
    nodes.add(img);
    apply(img);
  }

  /** Re-check 3D renders that may not have been ready yet. */
  function refresh() {
    for (const img of nodes) {
      if (!img.isConnected) continue;
      apply(img);
    }
  }

  /** Drop images that left the document so the set does not grow. */
  function sweep() {
    for (const img of nodes) if (!img.isConnected) nodes.delete(img);
  }

  // Build the die-cut stickers once.
  const ready = Promise.all(
    Object.entries(PHOTOS).map(
      ([id, p]) =>
        new Promise((resolve) => {
          const src = new Image();
          src.onload = () => {
            try {
              stickers[id] = dieCut(src, p.crop, p.glow);
              refresh();
            } catch (err) {
              console.warn('sticker failed', err);
            }
            resolve();
          };
          src.onerror = () => resolve();
          src.src = p.src;
        }),
    ),
  );

  return { image, set, refresh, sweep, ready };
}

/** White die-cut border with a coloured outer edge around the opaque part of a photo. */
function dieCut(img, crop, glow) {
  const W = img.naturalWidth;
  const H = Math.round(img.naturalHeight * crop);
  const pad = 22;
  const base = document.createElement('canvas');
  base.width = W + pad * 2;
  base.height = H + pad * 2;
  const b = base.getContext('2d', { willReadFrequently: true });
  b.drawImage(img, 0, 0, W, H, pad, pad, W, H);

  // Hard silhouette of the photo (soft fades are cut where they drop under the threshold).
  const data = b.getImageData(0, 0, base.width, base.height);
  const px = data.data;
  for (let i = 3; i < px.length; i += 4) {
    const a = px[i];
    px[i] = a <= 70 ? 0 : a >= 150 ? 255 : Math.round(((a - 70) / 80) * 255);
  }
  const solid = document.createElement('canvas');
  solid.width = base.width;
  solid.height = base.height;
  solid.getContext('2d').putImageData(data, 0, 0);

  const tint = (color) => {
    const c = document.createElement('canvas');
    c.width = base.width;
    c.height = base.height;
    const g = c.getContext('2d');
    g.drawImage(solid, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = color;
    g.fillRect(0, 0, c.width, c.height);
    return c;
  };

  const out = document.createElement('canvas');
  out.width = base.width;
  out.height = base.height;
  const g = out.getContext('2d');
  const ring = (layer, r) => {
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      g.drawImage(layer, Math.cos(a) * r, Math.sin(a) * r);
    }
  };
  ring(tint('#12061f'), 17);
  ring(tint(glow), 13);
  ring(tint('#fdf6e6'), 8);
  // Dark backing so semi-transparent fur never shows the white border through it.
  g.drawImage(tint('#140a10'), 0, 0);
  g.drawImage(solid, 0, 0);
  return out.toDataURL('image/png');
}
