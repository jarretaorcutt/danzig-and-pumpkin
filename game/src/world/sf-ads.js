// San Francisco's billboards: some fifty adverts for companies that do not exist, drawn into one canvas and shown on
// as many boards as the city can carry with a single draw call. Boards flip, scroll and glitch in the shader.
import * as THREE from 'three';
import { makeCanvas, canvasTexture } from './util.js';
import { patchParts } from './parts.js';
import { breakablePart, facePos } from './kit.js';

const FONT = '"Arial Black", Impact, "Helvetica Neue", Arial, sans-serif';
const TAU = Math.PI * 2;

/** What a board does: hold still, flip slats between two adverts, run along like a ticker, glitch, or breathe. */
export const SHOW = { STILL: 0, FLIP: 1, TICKER: 2, GLITCH: 3, BREATHE: 4 };

// ---------------------------------------------------------------------------- little pictures, drawn in a 100 x 100 box

const dot = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
const oval = (g, x, y, a, b, c, rot = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, a, b, rot, 0, TAU); g.fill(); };
const box = (g, x, y, w, h, c, r = 0) => { g.fillStyle = c; g.beginPath(); if (r) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); g.fill(); };
const line = (g, pts, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
const poly = (g, pts, c) => { g.fillStyle = c; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
const arc = (g, x, y, r, a, b, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.arc(x, y, r, a, b); g.stroke(); };
const eyes = (g, x, y, d, r, c = '#111') => { dot(g, x - d, y, r, c); dot(g, x + d, y, r, c); };

const ICON = {
  robot(g, a) {
    line(g, [[50, 20], [50, 8]], 5, '#8a94a6'); dot(g, 50, 7, 6, a);
    box(g, 18, 20, 64, 52, '#dfe6f0', 14); box(g, 26, 30, 48, 30, '#131a2c', 9);
    eyes(g, 50, 43, 13, 6, a); arc(g, 50, 47, 8, 0.4, 2.7, 3.5, a);
    box(g, 8, 36, 9, 20, '#aab4c6', 4); box(g, 83, 36, 9, 20, '#aab4c6', 4); box(g, 34, 76, 32, 18, '#aab4c6', 6);
  },
  sleepy(g, a) {
    ICON.robot(g, a); box(g, 26, 30, 48, 30, '#131a2c', 9);
    arc(g, 37, 41, 6, 0.2, 2.9, 4, a); arc(g, 63, 41, 6, 0.2, 2.9, 4, a); dot(g, 50, 53, 4, a);
    g.fillStyle = '#fff'; g.font = `900 22px ${FONT}`; g.fillText('Z', 84, 24); g.font = `900 15px ${FONT}`; g.fillText('z', 96, 8);
  },
  robots(g, a) {
    for (const [x, y, s] of [[-6, 34, 0.42], [30, 16, 0.6], [66, 34, 0.42]]) { g.save(); g.translate(x, y); g.scale(s, s); ICON.robot(g, a); g.restore(); }
  },
  desk(g, a) {
    box(g, 6, 62, 88, 8, '#7a5236', 2); box(g, 12, 70, 7, 24, '#5e3c26'); box(g, 81, 70, 7, 24, '#5e3c26');
    box(g, 30, 26, 40, 28, '#20242e', 4); box(g, 34, 30, 32, 20, a, 2); box(g, 46, 54, 8, 8, '#20242e');
    line(g, [[74, 20], [86, 8]], 2, '#ddd'); line(g, [[86, 8], [95, 16]], 2, '#ddd'); line(g, [[74, 20], [80, 26]], 2, '#ddd');
  },
  toaster(g, a) {
    box(g, 26, 14, 20, 30, '#c98a4a', 7); box(g, 54, 14, 20, 30, '#c98a4a', 7);
    box(g, 12, 32, 76, 50, '#d8dee8', 16); box(g, 12, 70, 76, 12, '#9aa4b4', 6);
    eyes(g, 50, 52, 16, 6); line(g, [[30, 42], [42, 46]], 5, '#111'); line(g, [[70, 42], [58, 46]], 5, '#111'); arc(g, 50, 72, 10, 3.6, 5.8, 4, '#111');
    box(g, 88, 44, 8, 14, a, 3);
  },
  soup(g, a) {
    for (const x of [34, 50, 66]) { g.strokeStyle = '#fff'; g.globalAlpha = 0.7; g.lineWidth = 5; g.beginPath(); g.moveTo(x, 32); g.bezierCurveTo(x - 8, 24, x + 8, 16, x, 6); g.stroke(); g.globalAlpha = 1; }
    g.fillStyle = a; g.beginPath(); g.arc(50, 44, 40, 0, Math.PI); g.fill(); oval(g, 50, 44, 40, 10, '#ffb347'); box(g, 34, 82, 32, 7, a, 3);
    eyes(g, 50, 58, 12, 5); arc(g, 50, 62, 9, 0.3, 2.8, 4, '#111');
  },
  dog(g, a) {
    oval(g, 20, 44, 13, 26, '#5a4632', 0.3); oval(g, 80, 44, 13, 26, '#5a4632', -0.3);
    oval(g, 50, 46, 32, 34, '#f4ead8'); oval(g, 64, 38, 13, 15, '#8a6a48'); eyes(g, 50, 40, 13, 5.5);
    oval(g, 50, 62, 19, 14, '#fff'); oval(g, 50, 55, 8, 5.5, '#222'); line(g, [[50, 60], [50, 67]], 3, '#222'); oval(g, 50, 76, 7, 9, '#ff6f8d');
    box(g, 26, 84, 48, 9, a, 4);
  },
  brain(g, a) {
    for (const [x, y, r] of [[34, 34, 17], [54, 26, 18], [72, 38, 16], [28, 54, 16], [50, 52, 20], [72, 58, 17], [44, 68, 13]]) dot(g, x, y, r, a);
    g.globalAlpha = 0.4; for (const [x, y, r] of [[36, 38, 9], [56, 32, 10], [66, 54, 9], [40, 58, 9]]) arc(g, x, y, r, 0.5, 4, 4, '#000'); g.globalAlpha = 1;
    line(g, [[60, 74], [60, 90]], 7, '#aab4c6'); box(g, 48, 88, 24, 8, '#aab4c6', 3);
  },
  chair(g, a) {
    box(g, 30, 8, 40, 38, a, 8); box(g, 24, 50, 52, 12, a, 5); line(g, [[50, 62], [50, 80]], 7, '#59606e');
    line(g, [[26, 90], [50, 78], [74, 90]], 6, '#59606e'); dot(g, 26, 92, 5, '#222'); dot(g, 74, 92, 5, '#222'); eyes(g, 50, 26, 8, 4, '#fff');
  },
  fork(g, a) {
    for (const x of [36, 46, 56, 66]) line(g, [[x, 8], [x, 34]], 6, '#dfe6f0');
    g.fillStyle = '#dfe6f0'; g.beginPath(); g.arc(51, 34, 18, 0, Math.PI); g.fill(); line(g, [[51, 50], [51, 92]], 9, '#dfe6f0');
    eyes(g, 51, 40, 6, 3.4); arc(g, 80, 22, 10, -0.9, 0.9, 4, a); arc(g, 80, 22, 18, -0.9, 0.9, 4, a);
  },
  taxi(g, a) {
    box(g, 42, 12, 16, 10, '#222', 3); box(g, 36, 8, 28, 7, a, 3); box(g, 24, 22, 52, 28, '#f4f7fb', 12); box(g, 29, 27, 42, 20, '#16203a', 6);
    box(g, 6, 44, 88, 30, '#f4f7fb', 10); box(g, 6, 58, 88, 5, a); dot(g, 26, 76, 11, '#15171d'); dot(g, 74, 76, 11, '#15171d'); dot(g, 26, 76, 4, '#99a'); dot(g, 74, 76, 4, '#99a');
    eyes(g, 50, 36, 10, 3.6, a); dot(g, 12, 52, 4, '#ffe9a0'); dot(g, 88, 52, 4, '#ff5a4a');
  },
  fog(g) {
    for (const [x, y, r] of [[28, 44, 18], [50, 34, 23], [72, 44, 19], [40, 54, 18], [62, 55, 18]]) dot(g, x, y, r, '#fff');
    eyes(g, 50, 44, 11, 4.5); arc(g, 50, 48, 7, 0.4, 2.7, 3.5, '#111');
    g.globalAlpha = 0.6; for (const [x, y, w] of [[8, 74, 60], [30, 83, 62], [14, 92, 48]]) box(g, x, y, w, 5, '#fff', 2); g.globalAlpha = 1;
  },
  button(g, a) { oval(g, 50, 72, 44, 16, '#3a3f4c'); box(g, 6, 62, 88, 10, '#3a3f4c'); oval(g, 50, 62, 44, 16, '#59606e'); box(g, 24, 38, 52, 22, a); oval(g, 50, 60, 26, 9, a); oval(g, 50, 38, 26, 10, '#ff9b8f'); },
  chip(g, a) {
    for (let i = 0; i < 5; i++) { const v = 24 + i * 13; line(g, [[v, 6], [v, 94]], 4, '#c8a24a'); line(g, [[6, v], [94, v]], 4, '#c8a24a'); }
    box(g, 16, 16, 68, 68, '#1a2233', 7); box(g, 28, 28, 44, 44, a, 5); eyes(g, 50, 46, 10, 4.5); arc(g, 50, 52, 8, 0.4, 2.7, 3.5, '#111');
  },
  eye(g, a) { oval(g, 50, 50, 46, 28, '#fff'); dot(g, 50, 50, 22, a); dot(g, 50, 50, 11, '#111'); dot(g, 57, 43, 5, '#fff'); },
  crab(g, a) {
    for (const s of [-1, 1]) {
      const X = (v) => 50 + s * v;
      for (let i = 0; i < 3; i++) line(g, [[X(24), 58 + i * 6], [X(42), 56 + i * 9], [X(40), 72 + i * 9]], 5, '#b8301f');
      line(g, [[X(20), 48], [X(34), 34]], 8, s > 0 ? '#9aa6b8' : '#ff4b3e'); dot(g, X(37), 25, 13, s > 0 ? '#c3ccd8' : '#ff4b3e'); poly(g, [[X(37), 25], [X(30), 6], [X(44), 6]], '#1a0a2a');
      line(g, [[X(9), 42], [X(9), 30]], 5, '#ff4b3e');
    }
    oval(g, 50, 58, 30, 21, '#ff4b3e'); g.save(); g.beginPath(); g.rect(50, 30, 50, 60); g.clip(); oval(g, 50, 58, 30, 21, '#aab6c6'); g.restore();
    dot(g, 41, 28, 7, '#fff'); dot(g, 42, 28, 3, '#111'); dot(g, 59, 28, 8, '#20242e'); dot(g, 59, 28, 5, a); dot(g, 50, 60, 7, a);
    poly(g, [[34, 20], [32, 2], [42, 10], [50, 0], [58, 10], [68, 2], [66, 20]], '#ffd60a');
  },
  rock(g, a) { poly(g, [[10, 80], [18, 44], [42, 22], [72, 28], [92, 58], [88, 82]], '#8d93a0'); poly(g, [[18, 44], [42, 22], [54, 46], [30, 60]], '#aab0bc'); eyes(g, 56, 56, 11, 5); line(g, [[48, 70], [66, 70]], 4, '#111'); line(g, [[72, 28], [78, 10]], 4, '#59606e'); dot(g, 78, 9, 5, a); },
  sock(g, a) { poly(g, [[34, 6], [66, 6], [66, 52], [92, 72], [82, 92], [56, 90], [34, 66]], a); box(g, 32, 6, 36, 12, '#fff', 3); for (const y of [28, 42]) box(g, 34, y, 32, 6, '#fff'); eyes(g, 74, 76, 6, 3); },
  pigeon(g, a) { oval(g, 46, 58, 32, 20, '#8f9bb0', -0.15); dot(g, 74, 34, 14, '#6d7a94'); poly(g, [[86, 32], [98, 37], [86, 41]], '#ffb020'); dot(g, 77, 31, 5, a); dot(g, 77, 31, 2, '#fff'); oval(g, 38, 56, 20, 11, '#5d6880', 0.2); line(g, [[74, 20], [74, 8]], 3, '#222'); dot(g, 74, 7, 4, a); for (const x of [42, 54]) line(g, [[x, 76], [x, 90], [x + 8, 92]], 4, '#ff7f50'); },
  sheet(g, a) { box(g, 12, 12, 76, 76, '#fff', 4); box(g, 12, 12, 76, 14, a, 4); for (let i = 1; i < 5; i++) { box(g, 12, 22 + i * 13, 76, 2, '#c8d0dc'); box(g, 12 + i * 15, 26, 2, 62, '#c8d0dc'); } eyes(g, 50, 48, 14, 6); box(g, 32, 64, 36, 6, '#111', 3); poly(g, [[44, 76], [56, 76], [52, 98], [48, 98]], '#d23a2e'); },
  plant(g, a) { for (const [x, y, r] of [[30, 34, -0.7], [70, 34, 0.7], [50, 22, 0], [36, 50, -1.1], [64, 50, 1.1]]) oval(g, x, y, 9, 20, '#3fae5a', r); poly(g, [[28, 60], [72, 60], [65, 94], [35, 94]], a); eyes(g, 50, 74, 9, 4); arc(g, 50, 77, 6, 0.4, 2.7, 3, '#111'); },
  weights(g, a) { line(g, [[14, 40], [86, 40]], 7, '#c3ccd8'); for (const x of [12, 80]) box(g, x, 16, 9, 48, '#20242e', 3); for (const x of [2, 90]) box(g, x, 24, 9, 32, a, 3); g.save(); g.translate(26, 42); g.scale(0.48, 0.48); ICON.robot(g, a); g.restore(); line(g, [[30, 62], [28, 42]], 6, '#aab4c6'); line(g, [[70, 62], [72, 42]], 6, '#aab4c6'); },
  loaf(g, a) { box(g, 14, 40, 72, 46, '#c98a4a', 12); for (const x of [30, 50, 70]) dot(g, x, 40, 17, '#e0a860'); eyes(g, 50, 56, 13, 5); arc(g, 50, 62, 9, 0.3, 2.8, 4, '#111'); for (const x of [32, 50, 68]) line(g, [[x - 5, 30], [x + 5, 38]], 4, a); },
  cart(g, a) { line(g, [[4, 18], [20, 18], [34, 66], [82, 66]], 6, '#aab4c6'); poly(g, [[22, 26], [94, 26], [84, 58], [32, 58]], a); eyes(g, 58, 42, 11, 5); dot(g, 42, 82, 8, '#222'); dot(g, 76, 82, 8, '#222'); arc(g, 14, 70, 16, 1.8, 4.2, 5, '#fff'); poly(g, [[2, 82], [18, 78], [12, 92]], '#fff'); },
  spin(g, a) { for (let i = 0; i < 12; i++) { g.globalAlpha = 0.15 + (i / 12) * 0.85; const t = (i / 12) * TAU; line(g, [[50 + Math.cos(t) * 22, 50 + Math.sin(t) * 22], [50 + Math.cos(t) * 40, 50 + Math.sin(t) * 40]], 8, a); } g.globalAlpha = 1; },
  phone(g, a) { box(g, 24, 2, 52, 96, '#161a24', 10); box(g, 29, 12, 42, 72, a, 3); eyes(g, 50, 42, 10, 5); arc(g, 50, 50, 9, 0.3, 2.8, 4, '#111'); dot(g, 50, 91, 4, '#59606e'); },
  mallow(g, a) { box(g, 26, 28, 48, 50, '#fff', 14); eyes(g, 50, 50, 10, 5); oval(g, 50, 64, 6, 8, '#111'); arc(g, 74, 30, 14, 1.6, 3.4, 14, a); line(g, [[50, 78], [50, 98]], 5, '#a87a4a'); },
  money(g, a) { for (let i = 0; i < 4; i++) { box(g, 10 + i * 5, 62 - i * 14, 70, 28, i % 2 ? '#7fd08a' : '#5cb86a', 4); dot(g, 45 + i * 5, 76 - i * 14, 8, '#e8ffe8'); } line(g, [[84, 60], [92, 44]], 4, a); line(g, [[88, 74], [98, 70]], 4, a); },
  house(g, a) { poly(g, [[8, 48], [50, 10], [92, 48]], a); box(g, 18, 46, 64, 46, '#f4ead8'); box(g, 42, 62, 16, 30, '#7a3a3a', 2); box(g, 24, 54, 14, 14, '#7ac8ff'); box(g, 62, 54, 14, 14, '#7ac8ff'); g.fillStyle = '#111'; g.font = `900 9px ${FONT}`; g.fillText('LIVE', 31, 61); g.fillText('LIVE', 69, 61); },
  cup(g, a) { poly(g, [[24, 28], [76, 28], [68, 94], [32, 94]], '#f4f0e8'); box(g, 20, 18, 60, 12, a, 4); box(g, 28, 48, 44, 24, a); eyes(g, 50, 58, 9, 4); arc(g, 50, 61, 6, 0.4, 2.7, 3, '#111'); },
  hug(g, a) { ICON.robot(g, a); for (const s of [-1, 1]) line(g, [[50 + s * 20, 82], [50 + s * 44, 70], [50 + s * 34, 52]], 8, '#aab4c6'); g.fillStyle = '#ff5a7a'; g.beginPath(); g.moveTo(50, 98); g.bezierCurveTo(20, 80, 34, 66, 50, 78); g.bezierCurveTo(66, 66, 80, 80, 50, 98); g.fill(); },
  smile(g, a) { dot(g, 50, 50, 44, a); eyes(g, 50, 40, 15, 6); arc(g, 50, 52, 24, 0.3, 2.84, 7, '#111'); },
  none() {},
};

// ---------------------------------------------------------------------------- the adverts
// [background, second background, headline colour, accent, icon, headline, small print, brand]

const WIDE = [
  ['#ffd400', '#ffb300', '#141414', '#e5352b', 'robot', 'HUMANS NEED NOT APPLY YOURSELF', 'We already did it for you.', 'SLOTHWORKS'],
  ['#ffffff', '#e8ecf4', '#111111', '#3a6cff', 'desk', 'NOW HIRING: NOBODY', 'Great benefits. For nobody.', 'EMPTYDESK'],
  ['#20104a', '#5a2a9a', '#ffffff', '#8ff0ff', 'sleepy', 'IT NAPS SO YOU DON\'T HAVE TO', 'You keep working. Sweet dreams!', 'SNOOZEBOT 3000'],
  ['#00c2a8', '#007f8a', '#ffffff', '#ffe14a', 'robots', 'AN AI FOR YOUR AI', 'It was lonely.', 'RECURSIO RECURSIO'],
  ['#ff6a3d', '#e8344e', '#ffffff', '#ffe14a', 'toaster', 'YOUR TOASTER HAS OPINIONS', 'And a podcast.', 'CRUMBTHINK'],
  ['#143a2a', '#1f6a46', '#ffe9b0', '#ff7a3d', 'soup', 'CHAT WITH YOUR SOUP', 'It has been waiting.', 'SOUPERINTELLIGENCE'],
  ['#0b0b12', '#1c1430', '#6dff9a', '#6dff9a', 'money', 'RAISED $900 MILLION. NO IDEA WHY.', 'Please stop sending it.', 'VAPOR & SONS'],
  ['#ff4fa0', '#ff8a4f', '#ffffff', '#20104a', 'none', 'THIS BILLBOARD WROTE ITSELF', 'Sorry.', 'ADVERTRON'],
  ['#8fd8ff', '#e9f8ff', '#14305a', '#ff6f8d', 'mallow', 'PASSED THE MARSHMALLOW TEST', 'Then ate the marshmallow.', 'WILLPOWER-ISH'],
  ['#2a6cff', '#123a9a', '#ffffff', '#ffd400', 'dog', '"BALL."', 'Dog translator. 100% accurate.', 'WOOFSPEAK'],
  ['#f4f0e6', '#e4dcc8', '#c02a2a', '#c02a2a', 'eye', '99% ACCURATE 40% OF THE TIME', 'Results may very.', 'PROBABLY INC.'],
  ['#101820', '#25384a', '#ffffff', '#ff5a4a', 'brain', 'THINKS OUTSIDE THE BOX. IS A BOX.', 'Box sold separately.', 'BIG BRAIN BOX'],
  ['#c8ff3d', '#8fe020', '#14200a', '#ff3fa0', 'chair', 'SITTING, REINVENTED', 'Please stand by for the wait list.', 'CHAIRLY'],
  ['#3a1040', '#a01860', '#ffffff', '#6de0ff', 'fork', 'FINALLY, A FORK WITH A PASSWORD', 'Forgot it? Use your hands.', 'FORKALICIOUS'],
  ['#0f2c4a', '#1f6a9a', '#ffffff', '#3dffd8', 'taxi', 'IT KNOWS A SHORTCUT. IT IS THE BAY.', 'Bring a towel.', 'NODRIVER'],
  ['#ffffff', '#dfe8ff', '#4a2ac0', '#ff8a2a', 'none', 'REPLACE YOUR MEETINGS WITH MEETINGS', 'Now with a meeting about it.', 'MEETINGER'],
  ['#141414', '#2c2c34', '#ffffff', '#ff3b30', 'button', 'ONE BUTTON. NOBODY KNOWS.', 'Please do not.', 'OOPS & CO.'],
  ['#d8f5e0', '#a8e4c0', '#1a4a30', '#e0703a', 'plant', 'YOUR FERN WOULD LIKE A WORD', 'The word is "water".', 'PHOTOSYNTHETIC'],
  ['#1a0628', '#6a0a2a', '#ffd60a', '#ff2a2a', 'crab', 'VOTE CLAWDIUS. HE ALREADY COUNTED.', 'Hail the Emperor of Compute.', 'CLAWDIUS INTELLIGENCE'],
  ['#ffe9d0', '#ffc8a0', '#5a2a1a', '#e8344e', 'house', 'RENT: $9,000. COMES WITH A WINDOW', 'Window is virtual. So is the rent. No it isn\'t.', 'SHOEBOXR'],
  ['#f6d08a', '#e8a850', '#4a2a10', '#ffffff', 'loaf', 'OUR SOURDOUGH STARTER STARTED UP', 'It is now worth $2 billion.', 'KNEADFUL THINGS'],
  ['#5a6474', '#2c3440', '#ffffff', '#3dffd8', 'rock', 'WE PUT AI IN A ROCK', 'ROCK 2 PRO. Heavier.', 'ROCKWARE'],
  ['#ffffff', '#d8f0ff', '#1a5aa0', '#3aa0ff', 'spin', 'PROVE YOU ARE HUMAN. RELAX.', 'A day spa with traffic lights.', 'CAPTCHAAAH'],
  ['#e8f0e0', '#c8dcb8', '#20402a', '#2a9a5a', 'sheet', 'OUR CEO IS A SPREADSHEET', 'Best quarter yet. Again. And again.', 'CELLMATE'],
  ['#8a94b0', '#c8b8c8', '#ffffff', '#ffffff', 'fog', 'FOG AS A SERVICE', 'Now rolling out.', 'KARLOTTA CLOUD'],
  ['#ff8ab0', '#ffb8c8', '#5a1030', '#3a6cff', 'dog', 'IS HE A GOOD BOY? YES.', 'Forty billion parameters. One answer.', 'GOODBOY DETECTOR'],
  ['#241a5a', '#3a6cff', '#ffffff', '#ff6fd0', 'smile', 'FEELINGS, NOW IN BETA', 'Known issue: Mondays.', 'EMOTRONIC'],
  ['#0a2a2a', '#0a5a5a', '#8ffff0', '#ffb020', 'sheet', 'LESS WORK. MORE DASHBOARDS.', 'A dashboard for your dashboards.', 'GRAPHIC CONTENT'],
  ['#6a2ad0', '#b04aff', '#ffffff', '#c8ff3d', 'sock', 'FINDS YOUR LOST SOCK', 'Loses the other one. For balance.', 'SOCK MARKET'],
  ['#dce4ee', '#b8c4d4', '#20242e', '#ff3b30', 'pigeon', 'THAT PIGEON WORKS FOR US', 'Say hello to Kevin.', 'COO TECHNOLOGIES'],
  ['#ff5a2a', '#ff9a2a', '#ffffff', '#2a3aff', 'cart', 'SELF-DRIVING SHOPPING CART', 'Still pulls to the left.', 'WOBBLEWHEEL'],
  ['#111111', '#111111', '#ffffff', '#ffd400', 'none', 'IT IS NOT A BUG. IT IS A FOUNDER.', 'Please be kind to it.', 'BUGHAUS VENTURES'],
  ['#ffd0f0', '#ff9ad0', '#6a0a4a', '#3a6cff', 'phone', 'LOOK UP FROM YOUR PHONE', 'And buy a bigger phone.', 'SLABB'],
  ['#1a1f2c', '#3a4460', '#ffffff', '#ff8a2a', 'weights', 'THE AI GYM: IT LIFTS. YOU WATCH.', 'No sweat. Literally.', 'BENCH PRESSURE'],
  ['#0a14c8', '#0a14c8', '#ffffff', '#ffffff', 'spin', 'AD LOADING. IT IS A GOOD ONE.', 'Error 418: billboard is a teapot.', 'PLEASE STAND BY'],
  ['#20c060', '#0a8a4a', '#ffffff', '#ffe14a', 'chip', 'TRUST ME, I\'M A LANGUAGE MODEL', 'Six out of five doctors agree.', 'CONFIDENTLY WRONG'],
  ['#ffe14a', '#ffe14a', '#1a1a1a', '#1a1a1a', 'smile', 'YOU CAN\'T SPELL "NAIL SALON" WITHOUT AI', 'Think about it. Not too hard.', 'VOWEL MOVEMENT'],
  ['#7a1020', '#d03a2a', '#ffffff', '#ffd400', 'robots', 'WORLD\'S FIRST ALL-ROBOT CLOWN CAR', 'Seats 45. Zero laughs.', 'HONKSOFT'],
  ['#e0fff8', '#a0f0e0', '#0a4a4a', '#ff5a7a', 'eye', 'WE SEE YOU SEEING US', 'Nice hat.', 'PEEKABOO ANALYTICS'],
  ['#2a0a5a', '#ff3fa0', '#ffffff', '#ffe14a', 'brain', 'SECOND BRAIN. FIRST ONE FREE.', 'Third brain on back order.', 'THINKWICH'],
];

const TALL = [
  ['#ff6f91', '#ffb08a', '#ffffff', '#6de0ff', 'hug', 'HUGBOT', 'Arms sold separately.', 'SQUEEZE LABS'],
  ['#f8f4e8', '#e8e0c8', '#20242e', '#d23a2e', 'desk', 'MISSING: MY JOB', 'Last seen in a chatbot. Reward: my old mug.', 'CALL DAVE'],
  ['#3a2418', '#7a4a2a', '#ffe9d0', '#3dd8c0', 'cup', 'COFFEE BY ROBOTS', 'It is motor oil. It is quite good.', 'BOLT & BEAN'],
  ['#e8f4ff', '#b8d8ff', '#14305a', '#ff8a2a', 'dog', 'LOST ROBOT DOG', 'Answers to fetch().', 'IF FOUND, REBOOT'],
  ['#101828', '#24406a', '#ffffff', '#3dffd8', 'taxi', 'YOUR RIDE IS CIRCLING', 'And circling. And circling.', 'NODRIVER'],
  ['#ffe14a', '#ffb820', '#1a1a1a', '#ff6f8d', 'smile', 'SMILE!', 'It is training data.', 'CHEESE.EXE'],
  ['#5a1ad0', '#ff3fa0', '#ffffff', '#c8ff3d', 'robot', 'DANCE LIKE NOBODY IS SAMPLING', 'Somebody is sampling.', 'JIGGLE.EXE'],
  ['#1a6a4a', '#0a3a2a', '#ffffff', '#ffe14a', 'chip', '2 + 2 = PROBABLY 4', 'Homework help, sort of.', 'TUTORTRON'],
  ['#1a0628', '#5a0a1a', '#ffd60a', '#ff2a2a', 'crab', 'ALL YOUR BAY ARE BELONG TO CLAW', 'By order of the Emperor.', 'CLAWDIUS'],
  ['#d0ffb0', '#8ae08a', '#14402a', '#ff5a2a', 'soup', 'GRANDMA 2.0', 'Now with 30% more kelp.', 'NANA-TECH'],
];

const TICKERS = [
  'ROBOTS WALK OFF JOB, WALK BACK ON, CALL IT CARDIO   •   FOG UPGRADED TO PREMIUM FOG   •   LOCAL MAN OUTSMARTS CHATBOT, ASKS IT HOW   •   SEA LIONS UNIONISE, DEMAND FISH   •   ',
  'CLAWDIUS NAMES SELF EMPLOYEE OF THE CENTURY   •   GIANT DOGS SEEN DOWNTOWN: "VERY GOOD", SAY EXPERTS   •   ROBOTAXI FINDS PARKING, REFUSES TO LEAVE   •   CLOUD CONFIRMED TO BE A BUILDING   •   ',
];

export const WIDE_COUNT = WIDE.length, TALL_COUNT = TALL.length;

/** Break text into lines and find the biggest size that fits w x h. */
function fit(g, text, w, h, max, weight = 900) {
  const words = text.split(' ');
  for (let size = max; size > 9; size -= 2) {
    g.font = `${weight} ${size}px ${FONT}`;
    const lines = [''];
    let ok = true;
    for (const word of words) {
      const cur = lines[lines.length - 1], next = cur ? `${cur} ${word}` : word;
      if (g.measureText(next).width <= w) lines[lines.length - 1] = next;
      else { lines.push(word); if (g.measureText(word).width > w) { ok = false; break; } }
    }
    if (ok && lines.length * size * 1.02 <= h) return { size, lines, weight };
  }
  return { size: 9, lines: [text], weight };
}

function write(g, f, x, y, color, align) {
  g.font = `${f.weight} ${f.size}px ${FONT}`;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.fillStyle = color;
  f.lines.forEach((l, i) => g.fillText(l, x, y + (i + 0.5) * f.size * 1.02));
  return f.lines.length * f.size * 1.02;
}

function drawAd(g, W, H, [bg, bg2, head, accent, icon, text, small, brand], n, tall) {
  const gr = g.createLinearGradient(0, 0, n % 2 ? W : 0, H);
  gr.addColorStop(0, bg);
  gr.addColorStop(1, bg2);
  g.fillStyle = gr;
  g.fillRect(0, 0, W, H);
  // a loud shape behind the picture
  g.save();
  g.globalAlpha = 0.16;
  if (n % 3 === 0) dot(g, tall ? W / 2 : W * 0.84, tall ? H * 0.28 : H * 0.45, H * (tall ? 0.24 : 0.5), accent);
  else if (n % 3 === 1) for (let i = -2; i < 9; i++) poly(g, [[i * W * 0.16, H], [i * W * 0.16 + W * 0.07, H], [i * W * 0.16 + W * 0.3, 0], [i * W * 0.16 + W * 0.23, 0]], accent);
  else for (let i = 0; i < 14; i++) for (let k = 0; k < (tall ? 18 : 7); k++) dot(g, i * W * 0.077 + (k % 2) * W * 0.038, k * W * 0.077, W * 0.012, accent);
  g.restore();
  const pic = (x, y, s) => { g.save(); g.translate(x, y); g.scale(s / 100, s / 100); g.textAlign = 'center'; g.textBaseline = 'middle'; ICON[icon](g, accent); g.restore(); };
  const strip = H * (tall ? 0.09 : 0.15);
  g.fillStyle = 'rgba(8,8,16,0.82)';
  g.fillRect(0, H - strip, W, strip);
  g.font = `900 ${strip * 0.62}px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#ffffff';
  g.fillText(brand, W / 2, H - strip * 0.46, W * 0.92);
  if (tall) {
    pic(W * 0.2, H * 0.05, W * 0.6);
    const f = fit(g, text, W * 0.9, H * 0.3, W * 0.3);
    const y = H * 0.48, h = write(g, f, W / 2, y, head, 'center');
    const s = fit(g, small, W * 0.88, H - strip - y - h - 14, W * 0.105, 700);
    write(g, s, W / 2, y + h + 8, head, 'center');
    return;
  }
  const alone = icon === 'none', left = alone ? W / 2 : n % 2 ? W * 0.36 : W * 0.05, w = alone ? W * 0.92 : W * 0.6;
  if (!alone) pic(n % 2 ? W * 0.015 : W * 0.665, H * 0.07, H * 0.66);
  const f = fit(g, text, w, H * 0.56, H * 0.36), sm = fit(g, small, w, H * 0.17, H * 0.125, 700);
  const total = (f.lines.length * f.size + sm.lines.length * sm.size) * 1.02 + 6, y = (H - strip - total) / 2;
  const h = write(g, f, left, y, head, alone ? 'center' : 'left');
  write(g, sm, left, y + h + 6, head, alone ? 'center' : 'left');
}

// ---------------------------------------------------------------------------- the boards

const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3();
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);

export class AdBoards {
  constructor(C) {
    this.C = C;
    this.list = [];
    this.next = 0;
    this.nextTall = 0;
    // 5 x 8 wide adverts, a row of tall ones and two full-width tickers; half size on low quality
    const S = 2048, k = C.low ? 0.5 : 1;
    const [cv, g] = makeCanvas(S * k, S * k);
    g.scale(k, k);
    const at = (x, y, w, h, draw) => {
      g.save();
      g.beginPath();
      g.rect(x, y, w, h);
      g.clip();
      g.translate(x, y);
      draw(w, h);
      g.restore();
      return [(x + 1) / S, 1 - (y + h - 1) / S, (x + w - 1) / S, 1 - (y + 1) / S];
    };
    this.wide = WIDE.map((a, i) => at((i % 5) * 409.6, Math.floor(i / 5) * 200, 405, 197, (w, h) => drawAd(g, w, h, a, i, false)));
    this.tall = TALL.map((a, i) => at(i * 204.8, 1600, 200, 336, (w, h) => drawAd(g, w, h, a, i, true)));
    this.tickers = TICKERS.map((t, i) => {
      const r = at(0, 1940 + i * 54, S, 50, (w, h) => {
        g.fillStyle = i ? '#1a0410' : '#041018';
        g.fillRect(0, 0, w, h);
        g.font = `900 34px ${FONT}`;
        g.textBaseline = 'middle';
        g.textAlign = 'left';
        g.fillStyle = i ? '#ffb43a' : '#5affd8';
        g.fillText(t, 0, h / 2 + 1, w);
      });
      return [0, r[1], 1, r[3]];
    });
    this.canvas = cv;
  }

  /** Next advert nobody has shown for a while. */
  pick(tall) { return tall ? this.nextTall++ % TALL.length : (this.next++ * 7) % WIDE.length; }

  /** A free-standing face. ad: index (default: the next one), show: a SHOW mode, b: the advert a FLIP board turns to. */
  add({ x, y, z, yaw = 0, w, h, part = 0, ad, b, show, tall = h > w, u0 = 0, u1 = 1, ticker, speed }) {
    const R = tall ? this.tall : this.wide, n = this.list.length;
    const A = ticker !== undefined ? this.tickers[ticker] : R[ad ?? this.pick(tall)];
    show ??= [SHOW.FLIP, SHOW.STILL, SHOW.BREATHE, SHOW.FLIP, SHOW.GLITCH][n % 5];
    const B = ticker !== undefined ? [u0, 0, u1, 0] : R[b ?? (show === SHOW.FLIP ? this.pick(tall) : 0)];
    const m = new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(0, yaw, 0)), _s.set(w, h, 1));
    this.list.push({ m, A, B, part, k: [ticker !== undefined ? SHOW.TICKER : show, (n * 0.381) % 1, speed ?? 0.1 + ((n * 7) % 5) * 0.012] });
    return n;
  }

  place(i, matrix) {
    this.mesh.setMatrixAt(i, matrix);
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  hide(i) { this.place(i, HIDDEN); }

  build() {
    const { C, list } = this, n = list.length;
    const tex = this.texture = canvasTexture(this.canvas, { aniso: C.low ? 2 : 8 });
    tex.wrapS = THREE.RepeatWrapping;
    const geo = new THREE.PlaneGeometry(1, 1);
    const part = new Float32Array(n), anim = new Float32Array(n * 3), a = new Float32Array(n * 4), b = new Float32Array(n * 4);
    list.forEach((s, i) => {
      part[i] = s.part;
      anim.set([0, s.k[1], s.k[2]], i * 3);
      a.set(s.A, i * 4);
      b.set([s.B[0], s.B[1], s.B[2], s.k[0]], i * 4);
      if (s.k[0] === SHOW.FLIP) b.set([s.B[0], s.B[1], s.B[2] - s.B[0], SHOW.FLIP], i * 4);
    });
    geo.setAttribute('aPart', new THREE.InstancedBufferAttribute(part, 1));
    geo.setAttribute('aAnim', new THREE.InstancedBufferAttribute(anim, 3));
    geo.setAttribute('aA', new THREE.InstancedBufferAttribute(a, 4));
    geo.setAttribute('aB', new THREE.InstancedBufferAttribute(b, 4));
    const bright = C.night ? 0.98 : 0.84;
    const mat = patchParts(new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(bright, bright, bright) }), C.U, { anim: true });
    const base = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh) => {
      base(sh);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 aA; attribute vec4 aB; varying vec4 vA; varying vec4 vB; varying vec2 vQ; varying vec2 vK;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvA = aA; vB = aB; vQ = uv; vK = aAnim.yz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec4 vA; varying vec4 vB; varying vec2 vQ; varying vec2 vK; uniform float uTime;')
        .replace('#include <map_fragment>', /* glsl */`
          {
            vec2 q = vQ, dx, dy;
            float t = uTime * vK.y + vK.x, light = 1.0, mode = vB.w;
            vec4 R = vA;
            if (mode > 1.5 && mode < 2.5) {        // ticker: a window sliding along an endless strip
              vec2 u = vec2(mix(vB.x, vB.z, q.x) + uTime * 0.021, mix(vA.y, vA.w, q.y));
              diffuseColor *= texture2D(map, u);
            } else {
              vec2 size = R.zw - R.xy;
              dx = dFdx(q) * size; dy = dFdy(q) * size;
              if (mode > 0.5 && mode < 1.5) {      // twelve slats turn one after another
                float n = 12.0, i = floor(q.x * n), f = fract(q.x * n), c = fract(t * 0.6) * 2.0;
                float side = floor(c), p = clamp((fract(c) - 0.72 - i * 0.012) / 0.12, 0.0, 1.0);
                float turn = cos(p * 3.14159), w = max(abs(turn), 0.02);
                bool second = (side > 0.5) != (p > 0.5);
                f = (f - 0.5) / w + 0.5;
                light = f < 0.0 || f > 1.0 ? 0.03 : 0.35 + 0.65 * w;
                q.x = (i + clamp(f, 0.0, 1.0)) / n;
                if (second) R = vec4(vB.x, vB.y, vB.x + size.x, vB.y + size.y);
              } else if (mode > 2.5 && mode < 3.5) { // every few seconds the picture tears
                float s = floor(uTime * 12.0), on = step(0.86, fract(sin(floor(uTime * 0.7 + vK.x * 9.0) * 12.9) * 4375.5));
                float band = floor(q.y * 9.0 + s);
                q.x = clamp(q.x + on * (fract(sin(band * 78.2 + s) * 43758.5) - 0.5) * 0.12, 0.0, 1.0);
                light = 1.0 - on * 0.35 * step(0.7, fract(sin(band * 3.1 + s * 1.7) * 913.7));
              } else if (mode > 3.5) {             // breathes in and out
                float z = 0.975 - 0.025 * sin(t * 9.0);
                q = (q - 0.5) * z + 0.5;
                light = 0.92 + 0.1 * sin(t * 9.0);
              }
              diffuseColor *= textureGrad(map, R.xy + q * (R.zw - R.xy), dx, dy);
            }
            light *= 0.95 + 0.09 * smoothstep(0.08, 0.0, abs(fract(vQ.y + uTime * 0.13 + vK.x) - 0.5));
            diffuseColor.rgb *= light;
          }`);
    };
    mat.customProgramCacheKey = () => 'world-sf-ads';
    const mesh = this.mesh = new THREE.InstancedMesh(geo, mat, n);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    list.forEach((s, i) => mesh.setMatrixAt(i, s.m));
    mesh.frustumCulled = false;
    mesh.name = 'world-sf-ads';
    C.group.add(mesh);
    C.disposables.push(geo, mat, tex, mesh);
  }
}

// ---------------------------------------------------------------------------- hanging them up

const FRAMES = [0x1a1c24, 0xe8ecf2, 0x2a2f3c, 0x3a2030];

/** The outermost block of g in column (i or k) `n`, storey j, seen from `face`. */
function outer(g, face, n, j) {
  const zface = face === '+z' || face === '-z', far = face === '+z' || face === '+x', depth = zface ? g.nz : g.nx;
  for (let d = 0; d < depth; d++) {
    const v = far ? depth - 1 - d : d, c = zface ? g.at(n, j, v) : g.at(v, j, n);
    if (c) return c;
  }
  return null;
}

/** Blocks behind a w x h board centred u along `face` at height y (above the building's foot), and the plane it hangs in. */
function behind(g, face, u, y, w, h) {
  const p = facePos(g, face), zface = p.nz !== 0, count = zface ? g.nx : g.nz, size = zface ? g.sx : g.sz;
  const cells = [];
  let plane = -1e9;
  for (let n = 0; n < count; n++) {
    const at = (n + 0.5) * size - (count * size) / 2;
    if (Math.abs(at - u) > w / 2 + size * 0.1) continue;
    for (let j = Math.max(0, Math.floor((y - h / 2) / g.levelH)); j <= Math.min(g.levels - 1, Math.floor((y + h / 2) / g.levelH)); j++) {
      const c = outer(g, face, n, j);
      if (!c) continue;
      cells.push(c);
      plane = Math.max(plane, zface ? (c.z + p.nz * c.hz) * p.nz : (c.x + p.nx * c.hx) * p.nx);
    }
  }
  return { p, cells, plane };
}

let serial = 0;

/** A lit board bolted to a wall. u: metres along the wall from its middle, y: height of its centre above the building's foot. */
export function wallAd(C, A, { s, g }, face, u, y, w, h, o = {}) {
  const { p, cells, plane } = behind(g, face, u, y, w, h);
  if (!cells.length) return null;
  const out = plane + (o.out ?? 1.25), base = g.base ?? 0, zface = p.nz !== 0;
  const x = zface ? g.x + u : p.nx * out, z = zface ? p.nz * out : g.z + u, Y = base + y, key = `ad${serial++}`;
  const color = FRAMES[serial % FRAMES.length], cell = cells[cells.length >> 1];
  const part = breakablePart(C, s, cells, 0.6, new THREE.Vector3(x, Y, z), 0x9ff0ff, key);
  const back = (o.out ?? 1.25) - 0.1;
  C.sys.trim('box', { x: x - p.nx * (back / 2 + 0.12), y: Y, z: z - p.nz * (back / 2 + 0.12), sx: zface ? w + 1 : back, sy: h + 1, sz: zface ? back : w + 1, color, cell });
  A.add({ x, y: Y, z, yaw: p.yaw, w, h, part, ...o });
  if (C.night) C.painter.glow(x + p.nx * 10, z + p.nz * 10, Math.min(26, w), 0xb8c8ff, 0.3, zface ? 1.3 : 0.7, zface ? 0.7 : 1.3, key);
  return part;
}

/** A big hoarding on legs on a roof, facing `face`; two-sided unless o.single. u and v: metres from the roof's middle, along and out. */
export function roofAd(C, A, { s, g }, face, u, v, w, h, o = {}) {
  const p = facePos(g, face), zface = p.nz !== 0, count = zface ? g.nx : g.nz, size = zface ? g.sx : g.sz, depth = zface ? g.nz : g.nx, dsize = zface ? g.sz : g.sx;
  const row = THREE.MathUtils.clamp(Math.floor((v * (p.nz + p.nx) + (depth * dsize) / 2) / dsize), 0, depth - 1);
  const cells = [];
  let top = 0;
  for (let n = 0; n < count; n++) {
    const at = (n + 0.5) * size - (count * size) / 2;
    if (Math.abs(at - u) > w / 2 + size * 0.2) continue;
    for (let j = g.levels - 1; j >= 0; j--) {
      const c = zface ? g.at(n, j, row) : g.at(row, j, n);
      if (c) { cells.push(c); top = Math.max(top, c.y + c.hy); break; }
    }
  }
  if (!cells.length) return null;
  const lift = o.lift ?? 2.4, Y = top + lift + h / 2, off = v * (p.nz + p.nx);
  const x = zface ? g.x + u : g.x + off, z = zface ? g.z + off : g.z + u, key = `ad${serial++}`;
  const part = breakablePart(C, s, cells, 0.7, new THREE.Vector3(x, Y, z), 0x9ff0ff, key);
  const color = FRAMES[serial % FRAMES.length], cell = cells[cells.length >> 1];
  C.sys.trim('box', { x, y: Y, z, sx: zface ? w + 1 : 0.9, sy: h + 1, sz: zface ? 0.9 : w + 1, color, cell });
  const legs = Math.max(2, Math.round(w / 8));
  for (let i = 0; i < legs; i++) {
    const t = ((i + 0.5) / legs - 0.5) * w * 0.9, lx = zface ? x + t : x, lz = zface ? z : z + t, len = Y - top;
    C.sys.trim('box', { x: lx, y: top + len / 2 - h * 0.2, z: lz, sx: 0.55, sy: len, sz: 0.55, color: 0x2a2c34, cell: cells[Math.min(cells.length - 1, Math.floor((i / legs) * cells.length))] });
    if (!C.low) C.sys.trim('box', { x: lx - p.nx * 1.6, y: top + len * 0.36, z: lz - p.nz * 1.6, sx: 0.4, sy: len * 0.9, sz: 0.4, rx: zface ? p.nz * 0.5 : 0, rz: zface ? 0 : -p.nx * 0.5, color: 0x2a2c34, cell });
  }
  // gantry lamps along the top edge
  if (!C.low) for (let i = 0; i < legs; i++) {
    const t = ((i + 0.5) / legs - 0.5) * w * 0.8;
    C.sys.trim('bulb', { x: (zface ? x + t : x) + p.nx * 1.5, y: Y + h / 2 + 1, z: (zface ? z : z + t) + p.nz * 1.5, sx: 0.7, sy: 0.7, sz: 0.7, color: 0xfff0d0, boost: 1.4, cell });
  }
  A.add({ x: x + p.nx * 0.55, y: Y, z: z + p.nz * 0.55, yaw: p.yaw, w, h, part, ...o });
  if (!o.single) A.add({ x: x - p.nx * 0.55, y: Y, z: z - p.nz * 0.55, yaw: p.yaw + Math.PI, w, h, part });
  return part;
}

/** A blade sign standing out from a wall, read from both sides. */
export function bladeAd(C, A, { s, g }, face, u, y, w, h, o = {}) {
  const { p, cells, plane } = behind(g, face, u, y, 2, h);
  if (!cells.length) return null;
  const out = plane + 1 + w / 2, base = g.base ?? 0, zface = p.nz !== 0;
  const x = zface ? g.x + u : p.nx * out, z = zface ? p.nz * out : g.z + u, Y = base + y, cell = cells[cells.length >> 1];
  const part = breakablePart(C, s, cells, 0.6, new THREE.Vector3(x, Y, z), 0x9ff0ff);
  C.sys.trim('box', { x, y: Y, z, sx: zface ? 0.7 : w + 0.7, sy: h + 0.7, sz: zface ? w + 0.7 : 0.7, color: 0x1a1c24, cell });
  for (const t of [-0.35, 0.35]) C.sys.trim('box', { x: x - p.nx * (w / 2 + 0.6), y: Y + t * h, z: z - p.nz * (w / 2 + 0.6), sx: zface ? 0.4 : 1.6, sy: 0.4, sz: zface ? 1.6 : 0.4, color: 0x2a2c34, cell });
  const yaw = p.yaw + Math.PI / 2, nx = Math.sin(yaw) * 0.42, nz = Math.cos(yaw) * 0.42, ad = o.ad ?? A.pick(true);
  A.add({ x: x + nx, y: Y, z: z + nz, yaw, w, h, part, ad, show: SHOW.BREATHE });
  A.add({ x: x - nx, y: Y, z: z - nz, yaw: yaw + Math.PI, w, h, part, ad, show: SHOW.BREATHE });
  return part;
}

/** Boards that belong to a prop (a pole, a bus shelter): they fly off with it. faces: [[x, y, z, yaw, w, h, options], ...] in its own space. */
export function propAds(C, A, p, faces) {
  const local = [], ids = [];
  const world = new THREE.Matrix4().compose(_p.set(p.x, p.y, p.z), p.q, _s.set(1, 1, 1));
  for (const [x, y, z, yaw, w, h, o] of faces) {
    const m = new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(0, yaw, 0)), _s.set(w, h, 1));
    local.push(m);
    const id = A.add({ x: 0, y: 0, z: 0, w, h, ...o });
    A.list[id].m.multiplyMatrices(world, m);
    ids.push(id);
  }
  const rec = { p, local, ids, on: true, moved: false };
  // in a monster's hands the board is a plain object: hang copies of the faces on it
  p.dress = (object) => {
    ids.forEach((id, i) => {
      const s = A.list[id], geo = new THREE.PlaneGeometry(1, 1), uv = geo.attributes.uv;
      for (let v = 0; v < 4; v++) uv.setXY(v, s.A[0] + uv.getX(v) * (s.A[2] - s.A[0]), s.A[1] + uv.getY(v) * (s.A[3] - s.A[1]));
      A.held ??= new THREE.MeshBasicMaterial({ map: A.texture });
      const mesh = new THREE.Mesh(geo, A.held);
      mesh.applyMatrix4(local[i]);
      object.add(mesh);
      C.disposables.push(geo);
    });
  };
  (A.riders ??= []).push(rec);
  return rec;
}

/** Every frame: keep prop boards on their props while those tumble, and take them down when they are gone. */
export function followProps(A) {
  if (!A.riders) return;
  for (const r of A.riders) {
    if (!r.on) continue;
    const { p } = r;
    if (!p.alive) { r.on = false; for (const id of r.ids) A.hide(id); continue; }
    if (!p.flying) continue;
    _m.compose(_p.set(p.x, p.y, p.z), p.q, _s.set(1, p.scaleY, 1));
    for (let i = 0; i < r.ids.length; i++) A.place(r.ids[i], _m2.multiplyMatrices(_m, r.local[i]));
  }
}
const _m2 = new THREE.Matrix4();
