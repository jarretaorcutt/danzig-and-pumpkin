// The chopper reporter: a small TV window that pops open during a fight. Skip Hoverton sits in the open door of the
// station's helicopter, hair and tie in the wind, while the city slides past behind him. Everything is drawn here on
// one small canvas, and only while the window is open. What is said, and when, comes from game/news.js.
import { h, setText, esc } from './dom.js';
import { reducedMotion } from './fx.js';
import { REPORTER } from '../game/news-script.js';

const H = 170; // height of the drawing in its own units; the width follows the window
const FRAME = 1 / 30;
const INK = '#120a1c';
const LAYER_W = 720;

// ---- the city going by -------------------------------------------------------------------------------
const LOOKS = {
  reno: { sky: ['#1a0f3e', '#5a1f72', '#d6457e'], far: '#2a1650', near: '#170b2e', lit: ['#ffd75a', '#ff5fb0', '#53e4ff', '#ffa63d'], night: true },
  sanfrancisco: { sky: ['#4a5fa8', '#f29a6a', '#ffd9a0'], far: '#8a5a78', near: '#4b3158', lit: ['#fff0b8', '#ffd08a'] },
  'sanfrancisco-night': { sky: ['#0e1538', '#33346e', '#8a5b86'], far: '#2b2c5a', near: '#161736', lit: ['#ffe28a', '#7fe8ff', '#ff8ad0'], night: true },
  tahoe: { sky: ['#2f8fe0', '#8fd0f4', '#e9f8ff'], far: '#6d93b8', near: '#1f5a44', lit: ['#fff2c0'] },
  'tahoe-night': { sky: ['#0a1436', '#1e3a72', '#5a7ab0'], far: '#233a68', near: '#0e2436', lit: ['#ffe28a', '#ffb45a'], night: true },
  mountrose: { sky: ['#3f94de', '#a6d8f6', '#f2fbff'], far: '#c3dcf0', near: '#2f5f66', lit: ['#fff2c0'] },
  'mountrose-night': { sky: ['#0b1538', '#27437e', '#7c97c8'], far: '#5a77a8', near: '#16303f', lit: ['#ffe28a'], night: true },
  northpole: { sky: ['#071334', '#123f63', '#2f8f8a'], far: '#37598a', near: '#1b2f55', lit: ['#ffe28a', '#ff6a6a', '#7dffa8'], night: true },
};
const lookFor = (city, night) => LOOKS[night ? `${city}-night` : city] || LOOKS[city] || LOOKS.reno;

/** Small repeatable random numbers, so a skyline does not change between two openings. */
function dice(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

function poly(g, fill, pts) {
  g.fillStyle = fill;
  g.beginPath();
  for (let i = 0; i < pts.length; i += 2) g[i ? 'lineTo' : 'moveTo'](pts[i], pts[i + 1]);
  g.closePath();
  g.fill();
}
const pine = (g, x, y, s, fill, snow) => {
  for (let i = 0; i < 3; i++) poly(g, fill, [x, y - s * (1.5 - i * 0.42), x + s * (0.26 + i * 0.13), y - s * (0.8 - i * 0.4), x - s * (0.26 + i * 0.13), y - s * (0.8 - i * 0.4)]);
  if (snow) poly(g, '#f4fbff', [x, y - s * 1.5, x + s * 0.17, y - s * 1.08, x - s * 0.17, y - s * 1.08]);
};
function tower(g, r, x, y, w, hh, fill, lit, glow) {
  g.fillStyle = fill;
  g.fillRect(x, y - hh, w, hh + 4);
  g.globalAlpha = glow;
  for (let yy = y - hh + 6; yy < y - 4; yy += 8) for (let xx = x + 4; xx < x + w - 5; xx += 7) if (r() < 0.55) { g.fillStyle = lit[Math.floor(r() * lit.length)]; g.fillRect(xx, yy, 3.4, 4); }
  g.globalAlpha = 1;
}
function mountains(g, r, base, height, fill, cap) {
  for (let x = -60; x < LAYER_W; x += 90) {
    const top = base - height * (0.6 + r() * 0.4), w = 95 + r() * 40;
    poly(g, fill, [x, base + 4, x + w * 0.5, top, x + w, base + 4]);
    if (cap) poly(g, cap, [x + w * 0.5, top, x + w * 0.63, top + height * 0.24, x + w * 0.54, top + height * 0.2, x + w * 0.45, top + height * 0.28, x + w * 0.37, top + height * 0.24]);
  }
}

/** Two strips of scenery per city, drawn once and then slid sideways. */
function scenery(city, look) {
  const layer = (paint) => {
    const c = document.createElement('canvas');
    c.width = LAYER_W * 2;
    c.height = H * 2;
    const g = c.getContext('2d');
    g.scale(2, 2);
    paint(g, dice(city.length * 7919 + 11));
    return c;
  };
  const glow = look.night ? 0.95 : 0.4;
  const line = (g, r, base, min, max, fill) => { for (let x = 4; x < LAYER_W - 40;) { const w = 24 + r() * 26; tower(g, r, x, base, w, min + r() * (max - min), fill, look.lit, glow); x += w + 3 + r() * 9; } };
  const far = layer((g, r) => {
    if (city === 'reno') { mountains(g, r, 128, 46, '#38205f'); line(g, r, 134, 26, 62, look.far); }
    else if (city === 'sanfrancisco') {
      mountains(g, r, 134, 22, look.night ? '#24264f' : '#a8748a');
      line(g, r, 134, 20, 54, look.far);
      poly(g, look.far, [300, 136, 316, 42, 332, 136]);
      g.strokeStyle = g.fillStyle = look.night ? '#a8455a' : '#d9482f';
      g.lineWidth = 2;
      for (const x of [470, 590]) { g.fillRect(x - 3, 62, 6, 76); g.fillRect(x - 6, 78, 12, 3); }
      g.beginPath(); g.moveTo(410, 122); g.quadraticCurveTo(445, 108, 470, 64); g.quadraticCurveTo(530, 158, 590, 64); g.quadraticCurveTo(615, 108, 650, 122); g.stroke();
      g.fillRect(405, 120, 250, 4);
    } else {
      mountains(g, r, city === 'mountrose' ? 142 : 124, city === 'mountrose' ? 96 : 62, look.far, look.night ? '#a9bfe4' : '#ffffff');
      if (city === 'tahoe') { g.fillStyle = look.night ? '#1c4a86' : '#1f8fd0'; g.fillRect(0, 122, LAYER_W, 50); g.fillStyle = 'rgba(255,255,255,.35)'; for (let i = 0; i < 40; i++) g.fillRect(r() * LAYER_W, 126 + r() * 22, 10 + r() * 14, 1.2); }
    }
  });
  const near = layer((g, r) => {
    const base = H - 6;
    if (city === 'reno') {
      line(g, r, base, 26, 74, look.near);
      g.strokeStyle = '#ffb52a'; g.lineWidth = 5; g.beginPath(); g.arc(360, 176, 66, Math.PI * 1.17, Math.PI * 1.83); g.stroke();
      g.strokeStyle = '#ff4fa8'; g.lineWidth = 2; g.stroke();
    } else if (city === 'sanfrancisco') line(g, r, base, 24, 70, look.near);
    else if (city === 'northpole') {
      g.fillStyle = '#e8f4ff'; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= LAYER_W; x += 60) g.quadraticCurveTo(x + 30, 118 + r() * 22, x + 60, 142); g.lineTo(LAYER_W, H); g.fill();
      for (let x = 30; x < LAYER_W - 40; x += 92) {
        const k = (x / 92) % 3 | 0;
        if (k === 0) { pine(g, x, 148, 34, '#1f7a4a', true); for (let i = 0; i < 6; i++) { g.fillStyle = look.lit[i % 3]; g.beginPath(); g.arc(x - 9 + r() * 18, 118 + r() * 24, 2, 0, 7); g.fill(); } }
        else if (k === 1) { g.lineWidth = 6; for (const [c, d] of [['#fff', []], ['#e8323c', [6, 6]]]) { g.strokeStyle = c; g.setLineDash(d); g.beginPath(); g.moveTo(x, 150); g.lineTo(x, 104); g.arc(x + 9, 104, 9, Math.PI, 0); g.stroke(); } g.setLineDash([]); }
        else { g.fillStyle = '#8a4a34'; g.fillRect(x - 18, 122, 36, 28); poly(g, '#fff', [x - 24, 124, x, 100, x + 24, 124]); g.fillStyle = '#ffd75a'; g.fillRect(x - 9, 130, 7, 8); g.fillRect(x + 4, 130, 7, 8); }
      }
    } else {
      const snow = city === 'mountrose';
      g.fillStyle = snow ? (look.night ? '#8ea9d4' : '#f3faff') : look.near; g.fillRect(0, 150, LAYER_W, 20);
      for (let x = 10; x < LAYER_W - 20; x += 15 + r() * 26) pine(g, x, 154, 26 + r() * 24, look.near, snow);
      if (!snow) line(g, r, base, 14, 40, look.night ? '#152a44' : '#7a5a48');
    }
  });
  return { far, near };
}

// ---- Skip --------------------------------------------------------------------------------------------
const SKIN = '#f3b98d', SHADE = '#d98f63', HAIR = '#7a3f1c', HAIR_LIT = '#a85c2c', SUIT = '#2a3f96', SUIT_LIT = '#3c56c0';

/** How far a letter opens the mouth, and how round it is. */
function mouthFor(ch) {
  if ('ao'.includes(ch)) return ch === 'o' ? [0.85, 0.55] : [1, 1];
  if ('ei'.includes(ch)) return [0.55, 1.15];
  if ('uw'.includes(ch)) return [0.5, 0.4];
  if ('mbp.,!? '.includes(ch)) return [0.04, 0.9];
  return [0.32, 0.95];
}

function ellipse(g, x, y, rx, ry, fill, turn = 0) {
  g.beginPath();
  g.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
  if (fill) { g.fillStyle = fill; g.fill(); }
}

/** One frame of the man. `p` holds the eased pose. */
function drawSkip(g, cx, t, p) {
  const wind = (k, a) => Math.sin(t * 13 + k) * a + Math.sin(t * 7.3 + k * 1.7) * a * 0.6;
  g.save();
  g.translate(cx, 8 + p.duck * 40);
  g.rotate(p.lean * 0.12 + p.duck * 0.1);
  g.lineJoin = g.lineCap = 'round';
  g.strokeStyle = INK;

  // suit
  g.lineWidth = 3;
  g.fillStyle = SUIT;
  g.beginPath(); g.moveTo(-66, 178); g.quadraticCurveTo(-64, 124, -26, 115); g.lineTo(26, 115); g.quadraticCurveTo(64, 124, 66, 178); g.closePath(); g.fill(); g.stroke();
  poly(g, '#fff', [-17, 112, 17, 112, 4, 162, -4, 162]);
  poly(g, SUIT_LIT, [-18, 113, -28, 128, -6, 166, -4, 158]);
  poly(g, SUIT_LIT, [18, 113, 28, 128, 6, 166, 4, 158]);
  // the seat belt he is very fond of
  g.lineWidth = 8; g.strokeStyle = '#e8b51c'; g.beginPath(); g.moveTo(40, 121); g.lineTo(-22, 178); g.stroke();
  g.strokeStyle = INK;

  // tie: a ribbon in the wind, over the shoulder
  g.beginPath();
  g.moveTo(-5, 117);
  for (let i = 1; i <= 6; i++) g.lineTo(-2 + i * 12, 121 + i * (3 - p.wind * 5.5) + wind(i * 0.9, i * 0.85) - 5 - i * 0.4);
  g.lineTo(80, 124 - p.wind * 33 + 21 + wind(6.1, 4.6));
  for (let i = 6; i >= 1; i--) g.lineTo(-2 + i * 12, 121 + i * (3 - p.wind * 5.5) + wind(i * 0.9, i * 0.85) + 5 + i * 0.7);
  g.lineTo(5, 124);
  g.closePath();
  g.fillStyle = '#e0263a'; g.fill(); g.lineWidth = 2.4; g.stroke();
  poly(g, '#b0162a', [-7, 113, 7, 113, 4, 124, -4, 124]);

  // neck and head
  g.fillStyle = SHADE; g.fillRect(-11, 96, 22, 20);
  g.save();
  g.translate(0, 72 + p.nod * 2.4);
  g.rotate(p.lean * 0.1 + Math.sin(t * 1.7) * 0.025);
  ellipse(g, 31, 4, 7, 10, SHADE);
  g.lineWidth = 3;
  g.fillStyle = SKIN;
  g.beginPath(); g.moveTo(-31, -8); g.bezierCurveTo(-31, -48, 31, -48, 31, -8); g.bezierCurveTo(32, 14, 26, 36, 12, 41 + p.mouth * 3); g.quadraticCurveTo(0, 45 + p.mouth * 4, -12, 41 + p.mouth * 3); g.bezierCurveTo(-26, 36, -32, 14, -31, -8); g.fill(); g.stroke();
  ellipse(g, -19, 13, 6, 4, 'rgba(232,90,70,.28)'); ellipse(g, 19, 13, 6, 4, 'rgba(232,90,70,.28)');

  // eyes
  const wide = 1 + p.shock * 0.42;
  for (const s of [-1, 1]) {
    const x = s * 12.5, lid = Math.max(0.06, p.lids);
    if (p.duck > 0.55) { g.lineWidth = 3.4; g.beginPath(); g.moveTo(x - s * 7, -9); g.lineTo(x + s * 4, -4); g.lineTo(x - s * 7, 1); g.stroke(); continue; }
    ellipse(g, x, -4, 8.4 * (1 + p.shock * 0.12), 9.6 * wide * lid, '#fff'); g.lineWidth = 2; g.stroke();
    if (lid > 0.3) { ellipse(g, x + p.look * 3.2, -4 + p.lookY * 2, 3.7 * (1 - p.shock * 0.38), 4.3 * (1 - p.shock * 0.38) * Math.min(1, lid * 1.3), '#1c1230'); ellipse(g, x + p.look * 3.2 + 1.2, -5.6 + p.lookY * 2, 1.2, 1.2, '#fff'); }
    g.lineWidth = 5; g.strokeStyle = HAIR;
    const by = -18 - p.brow * 7 - (s > 0 ? p.smug * 6 : -p.smug * 2);
    g.beginPath(); g.moveTo(x - 8, by + (s < 0 ? -p.worry * 1 : p.worry * -5) + 1); g.quadraticCurveTo(x, by - 4, x + 8, by + (s < 0 ? -p.worry * 5 : p.worry * -1) + 1); g.stroke();
    g.strokeStyle = INK;
  }
  // nose
  g.fillStyle = SHADE; g.beginPath(); g.moveTo(-2, 0); g.quadraticCurveTo(9, 10, 1, 13); g.quadraticCurveTo(-6, 13, -5, 9); g.fill();
  // mouth, then the moustache over it
  const mw = 11 * p.round + p.grin * 5, mh = 1.4 + p.mouth * 11;
  g.beginPath(); g.moveTo(-mw, 24 - p.grin * 3); g.quadraticCurveTo(0, 24 + p.grin * 2 - p.mouth * 2, mw, 24 - p.grin * 3); g.quadraticCurveTo(mw * 0.7, 24 + mh * 1.25, 0, 25 + mh * 1.3); g.quadraticCurveTo(-mw * 0.7, 24 + mh * 1.25, -mw, 24 - p.grin * 3); g.closePath();
  g.fillStyle = '#5c1020'; g.fill();
  if (p.mouth > 0.2) { g.save(); g.clip(); g.fillStyle = '#fff'; g.fillRect(-mw, 18, mw * 2, 9); ellipse(g, 0, 29 + mh, mw * 0.7, 6, '#e2606c'); g.restore(); }
  g.lineWidth = 2.2; g.stroke();
  g.fillStyle = HAIR; g.beginPath(); g.moveTo(0, 14);
  g.bezierCurveTo(8, 11, 17, 15, 24, 12 + wind(2, 2.6)); g.bezierCurveTo(19, 24, 8, 24, 0, 20); g.bezierCurveTo(-8, 24, -17, 24, -20, 15 + wind(4, 1.4)); g.bezierCurveTo(-14, 16, -8, 11, 0, 14); g.fill();

  // hair: one magnificent wave, blown back
  const up = p.shock * 12;
  g.fillStyle = HAIR; g.lineWidth = 3;
  g.beginPath(); g.moveTo(-33, -4); g.bezierCurveTo(-40, -30, -30, -52 - up * 0.6, -6, -53 - up);
  g.bezierCurveTo(16, -60 - up + wind(0, 2), 34, -52 + wind(1, 3), 58, -54 + wind(1.6, 6));
  g.quadraticCurveTo(48, -44 + wind(1.4, 4), 64, -38 + wind(2.2, 6)); g.quadraticCurveTo(44, -35 + wind(2, 3), 47, -23 + wind(2.8, 5));
  g.quadraticCurveTo(36, -27, 33, -8); g.quadraticCurveTo(29, -27, 14, -27); g.quadraticCurveTo(-8, -20, -20, -28); g.quadraticCurveTo(-30, -22, -33, -4); g.closePath(); g.fill(); g.stroke();
  g.strokeStyle = HAIR_LIT; g.lineWidth = 3;
  g.beginPath(); g.moveTo(-24, -32); g.bezierCurveTo(-14, -46 - up * 0.7, 10, -48 - up * 0.7, 44, -46 + wind(1.5, 4)); g.moveTo(-8, -31); g.bezierCurveTo(6, -40, 24, -38, 46, -36 + wind(2.1, 4)); g.stroke();
  g.strokeStyle = INK;

  // headset: band, cup, boom
  g.lineWidth = 7; g.beginPath(); g.arc(0, -8, 37, Math.PI * 1.04, Math.PI * 1.5 + 0.55); g.stroke();
  g.lineWidth = 3; g.strokeStyle = '#59627a'; g.stroke(); g.strokeStyle = INK;
  ellipse(g, -34, 1, 9.5, 13.5, '#2b3040'); g.lineWidth = 3; g.stroke(); ellipse(g, -36, 1, 4.4, 7.5, '#ffc61a');
  g.lineWidth = 3.4; g.beginPath(); g.moveTo(-35, 13); g.quadraticCurveTo(-33, 33, -17, 33); g.stroke(); ellipse(g, -15, 32.5, 5, 3.8, '#2b3040');
  // sweat
  if (p.shock > 0.4 || p.duck > 0.4) for (let i = 0; i < 3; i++) { const u = (t * 1.6 + i * 0.37) % 1; g.globalAlpha = 1 - u; ellipse(g, 37 + i * 5 + u * 26, -18 + i * 9 - u * 9, 2.4, 3.6, '#a8e4ff', 0.9); } g.globalAlpha = 1;
  g.restore();

  // the hand with the station's microphone
  g.save();
  g.translate(-43 + p.mic * 14, 146 - p.mic * 12 + wind(3, 0.7));
  g.rotate(0.42 + p.mic * 0.1);
  g.fillStyle = '#20222e'; g.fillRect(-4.5, -22, 9, 48); ellipse(g, 0, -28, 9.5, 11, '#3b3f52'); g.lineWidth = 2.6; g.stroke();
  g.fillStyle = '#ffc61a'; g.fillRect(-12, -17, 24, 17); g.lineWidth = 2.4; g.strokeRect(-12, -17, 24, 17);
  g.fillStyle = INK; g.font = '900 13px Impact, "Arial Narrow", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('3\u00bd', 0, -8);
  g.lineWidth = 2.6;
  for (let i = 0; i < 4; i++) { ellipse(g, 3, 5 + i * 6, 9.5, 4, SKIN); g.stroke(); }
  g.fillStyle = SUIT; g.beginPath(); g.moveTo(-15, 27); g.lineTo(14, 25); g.lineTo(26, 66); g.lineTo(-22, 66); g.closePath(); g.fill(); g.stroke();
  g.restore();
  // the other hand: up for joy, over the head for cover
  const arm = Math.max(p.cheer, p.duck);
  if (arm > 0.05) {
    const hx = 58 - p.duck * 44, hy = 176 - arm * (p.duck > p.cheer ? 148 : 118 + Math.sin(t * 15) * 5);
    g.lineWidth = 24; g.beginPath(); g.moveTo(52, 160); g.quadraticCurveTo(82 - p.duck * 4, 128, hx + 12, hy + 14); g.stroke();
    g.lineWidth = 18; g.strokeStyle = SUIT; g.stroke(); g.strokeStyle = INK;
    g.lineWidth = 2.6; ellipse(g, hx + 6, hy + 4, 12, 10, SKIN, p.duck * -0.5); g.stroke();
    for (let i = 0; i < 3; i++) { ellipse(g, hx - 4 + i * 8, hy - 6 - (p.cheer > p.duck ? 5 : 0), 4, 8, SKIN, -0.35 + i * 0.3); g.stroke(); }
  }
  g.restore();
}

/** Poses for the moods; everything eases from one to the next. */
const MOODS = {
  calm: { brow: 0.1, mic: 0.6 },
  smug: { brow: 0.15, smug: 1, lids: 0.68, mic: 0.6, grin: 0.4, lean: -0.25 },
  thrill: { brow: 0.9, grin: 1, mic: 1, cheer: 1, lean: 0.3 },
  shock: { brow: 1.3, shock: 1, worry: 0.8, mic: 0.9, lean: -0.5, look: 0.6, lookY: 0.7 },
  duck: { duck: 1, worry: 1, brow: 0.5, mic: 0.4, lean: 0.6 },
};
const REST = { brow: 0, smug: 0, lids: 1, mic: 0.5, grin: 0, cheer: 0, shock: 0, worry: 0, duck: 0, lean: 0, look: 0, lookY: 0 };

export function createNewsBox() {
  const el = h('div', 'dp-news');
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = `<div class="dp-news-set">
      <div class="dp-news-pic"><canvas></canvas><b class="dp-news-live"><i></i>LIVE</b><span class="dp-news-logo">${REPORTER.station.replace(/ (.+)$/, ' <b>$1</b>')}</span><u></u></div>
      <div class="dp-news-text"><small>${esc(REPORTER.name)}</small><p><span></span><s></s></p></div>
    </div>`;
  const canvas = el.querySelector('canvas'), g = canvas.getContext('2d');
  const said = el.querySelector('p span'), rest = el.querySelector('p s'), box = el.querySelector('.dp-news-text');
  const pose = { ...REST, wind: 1, mouth: 0, round: 1, nod: 0 };
  const layers = new Map();
  let line = null, typed = 0, shown = -1;
  let open = false, closing = 0, t = 0, frame = 0, shake = 0, blink = 2, scroll = 0, width = 0, look = LOOKS.reno, strips = null;

  function resize() {
    const w = canvas.clientWidth, hh = canvas.clientHeight;
    if (!w || !hh) return;
    // The whole stage is scaled to the window: ask for the pixels it really covers. (Measured on the outer box, which
    // never animates.)
    const real = el.getBoundingClientRect().height / (el.offsetHeight || 1), k = Math.min(2, real * (globalThis.devicePixelRatio || 1));
    canvas.width = Math.max(2, Math.round(w * k));
    canvas.height = Math.max(2, Math.round(hh * k));
    width = (w / hh) * H;
  }

  function draw() {
    const s = canvas.height / H, still = reducedMotion();
    const jolt = still ? 0 : 1 + shake * 6;
    const sx = Math.sin(t * 41) * 0.7 * jolt, sy = Math.sin(t * 53 + 1) * 0.9 * jolt;
    g.setTransform(s, 0, 0, s, 0, 0);
    // sky
    const grad = g.createLinearGradient(0, 0, 0, H * 0.85);
    grad.addColorStop(0, look.sky[0]); grad.addColorStop(0.6, look.sky[1]); grad.addColorStop(1, look.sky[2]);
    g.fillStyle = grad;
    g.fillRect(0, 0, width, H);
    if (look.night) { g.fillStyle = '#fff'; for (let i = 0; i < 16; i++) { g.globalAlpha = 0.35 + 0.35 * Math.sin(t * 2 + i); g.fillRect((i * 61 - scroll * 2 + 9000) % width, (i * 37) % 62, 1.6, 1.6); } g.globalAlpha = 1; }
    else { g.fillStyle = 'rgba(255,255,255,.75)'; for (let i = 0; i < 3; i++) { const x = (i * 150 - scroll * 5 + 9000) % (width + 90) - 50, y = 20 + i * 15; ellipse(g, x, y, 22, 6, g.fillStyle); ellipse(g, x + 11, y - 4, 13, 7, g.fillStyle); } }
    // the city, tilting a little with the machine
    g.save();
    g.translate(width / 2, H / 2); g.rotate(still ? 0 : Math.sin(t * 0.9) * 0.05 + shake * Math.sin(t * 9) * 0.12); g.translate(-width / 2, -H / 2 + (still ? 0 : Math.sin(t * 1.3) * 4) + 8);
    for (const [img, speed] of [[strips.far, 14], [strips.near, 46]]) { let x = -((scroll * speed) % LAYER_W) - 40; for (; x < width + 40; x += LAYER_W) g.drawImage(img, x, 0, LAYER_W, H); }
    g.restore();
    // dust and bits while something is coming down outside
    if (shake > 0.15) { g.fillStyle = 'rgba(214,190,160,.8)'; for (let i = 0; i < 9; i++) { const u = (t * 2.2 + i * 0.13) % 1; g.fillRect(width * (1.1 - u * 1.3), (i * 47 + u * 60) % H, 4 + (i % 3) * 3, 3 + (i % 2) * 3); } }
    // the cabin: door frame and rail
    g.save();
    g.translate(sx * 0.5, sy * 0.5);
    const e = Math.min(34, width * 0.12);
    g.fillStyle = '#1d2130'; g.fillRect(-6, -6, e + 6, H + 12); g.fillRect(width - e * 0.8, -6, e + 8, H + 12); g.fillRect(-6, -6, width + 12, 14); g.fillRect(-6, H - 7, width + 12, 14);
    g.fillStyle = '#31384e'; g.fillRect(e - 5, 8, 5, H - 15); g.fillRect(width - e * 0.8, 8, 4, H - 15);
    g.fillStyle = '#59627a'; for (let y = 18; y < H; y += 22) { ellipse(g, e * 0.42, y, 1.7, 1.7, '#59627a'); ellipse(g, width - e * 0.3, y, 1.7, 1.7, '#59627a'); }
    g.restore();
    g.save();
    g.translate(sx, sy);
    drawSkip(g, width * (width < 220 ? 0.54 : 0.5), t, pose);
    g.restore();
  }

  function pace(dt) {
    const goal = MOODS[shake > 0.35 ? 'duck' : line?.mood] || MOODS.calm;
    const talking = line && typed < line.text.length;
    const [m, r] = talking ? mouthFor(line.text[Math.floor(typed)]?.toLowerCase() || ' ') : [goal.shock || goal.grin === 1 ? 0.55 : 0.05, goal.shock ? 0.5 : 1];
    const k = 1 - Math.exp(-dt * 9), fast = 1 - Math.exp(-dt * 26);
    for (const key in REST) if (key !== 'lids') pose[key] += ((goal[key] ?? REST[key]) - pose[key]) * k;
    pose.mouth += (m * (1 + pose.shock * 0.2) - pose.mouth) * fast;
    pose.round += (r - pose.round) * fast;
    pose.nod += ((talking ? Math.sin(t * 9) : 0) - pose.nod) * k;
    blink -= dt;
    if (blink < -0.13) blink = 1.4 + Math.abs(Math.sin(t * 12.9)) * 2.4;
    const lids = blink < 0 ? 0 : goal.lids ?? 1;
    pose.lids += (lids - pose.lids) * (1 - Math.exp(-dt * 34));
  }

  return {
    el,
    /** `next` = { text, mood, cps, city, night }, or null to close the window. */
    report(next) {
      if (!next) {
        if (open) closing = 0.3;
        open = false;
        line = null;
        el.classList.remove('is-on');
        return;
      }
      const key = `${next.city}${next.night ? '-night' : ''}`;
      look = lookFor(next.city, next.night);
      if (!layers.has(key)) layers.set(key, scenery(next.city, look));
      strips = layers.get(key);
      line = next;
      typed = 0;
      shown = -1;
      setText(said, '');
      setText(rest, next.text);
      box.classList.toggle('is-long', next.text.length > 84);
      if (!open) {
        open = true;
        Object.assign(pose, REST);
        el.classList.add('is-on');
        resize();
      }
      frame = 0;
    },
    /** Something nearly hit the helicopter. */
    jolt(power = 1) { shake = Math.max(shake, power); },
    tick(dt) {
      if (!open && closing <= 0) return;
      closing -= dt;
      t += dt;
      scroll += dt * (reducedMotion() ? 0.15 : 1);
      shake = Math.max(0, shake - dt * 0.55);
      if (line) {
        typed = Math.min(line.text.length, typed + dt * line.cps);
        // Whole words only move in when they start, so the caption never jumps to the next line half way.
        const n = Math.floor(typed);
        if (n !== shown) {
          shown = n;
          setText(said, line.text.slice(0, n));
          setText(rest, line.text.slice(n));
        }
      }
      frame -= dt;
      pace(dt);
      if (frame > 0 || !strips) return;
      frame = FRAME;
      draw();
    },
    resize() { if (open) resize(); },
    get open() { return open; },
  };
}
