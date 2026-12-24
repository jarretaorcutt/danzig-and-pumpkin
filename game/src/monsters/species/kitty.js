// KITTY: the tortoiseshell known only as Kitty. Black flecked with orange, an apricot stripe down the nose, one pale
// front paw, pale green eyes and a red headband, because this cat knows Kitty Fu.
import * as THREE from 'three';
import { makeCat } from './danzig.js';
import { SIDES, V, mirror } from './common.js';
import { fbm, smooth } from '../lib/noise.js';

const C = (hex) => new THREE.Color(hex);
const ORANGE = C(0xa8602a);
const GOLD = C(0xcf9148);
const APRICOT = C(0xeab083);
const RED = 0xd8202c;
const tmp = new THREE.Color();

const look = {
  nose: 0xd98a80,
  coat(color, x, y, z) {
    // brushed streaks and patches, never the same on both sides
    const broad = fbm(x * 0.42 + 7.3, y * 0.36 + 1.7, z * 0.42);
    const fine = fbm(x * 1.5 + 2.1, y * 0.85, z * 1.5 + 5.5);
    const m = smooth(0.12, 0.34, broad * 0.75 + fine * 0.62);
    if (m > 0) color.lerp(tmp.copy(ORANGE).lerp(GOLD, Math.max(0, fine) * 1.3), m * 0.72);
    // the one pale front paw (Kitty's right)
    if (x < -5.4 && y < 11.1 && y > 7 && z > 0) color.lerp(APRICOT, smooth(11, 10.2, y + fine * 0.9) * smooth(-6.2, -6.7, x));
  },
  head(color, lx, ly, lz) {
    if (lz < 1.4) return;
    const wob = fbm(lx * 1.2, ly * 0.9 + 4, lz) * 0.3;
    const w = ly > 0.2 ? 0.42 - smooth(0.2, 2.5, ly) * 0.24 : 0.42 + smooth(0.2, -0.9, ly) * 0.32;
    const stripe = (1 - smooth(w - 0.12, w + 0.14, Math.abs(lx + 0.06 + wob))) * smooth(2.7, 2.1, ly) * smooth(-1.4, -1.1, ly);
    color.lerp(APRICOT, stripe * 0.95);
  },
  extras(ctx, h) {
    // red headband with two long tails tied at the back
    const surf = [0.62, 0, 0.05];
    const band = [];
    for (let i = 0; i <= 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      band.push(V(h(Math.sin(a) * 4.02, 1.62 + Math.cos(a) * 0.24, Math.cos(a) * 3.42 - 0.05)));
    }
    ctx.mesh.addTube(band, { radius: () => [0.55, 0.2], radial: 8, segments: 60, color: RED, surf, up: new THREE.Vector3(0, 1, 0), skin: () => 'head', capStart: false, capEnd: false });
    ctx.mesh.addGeometry(new THREE.SphereGeometry(0.62, 12, 10), { matrix: new THREE.Matrix4().makeTranslation(...h(0, 1.4, -3.7)), bone: 'head', color: RED, surf });
    for (const [, s] of SIDES) {
      const pts = [[0, 1.4, -3.8], [1.0, 0.8, -5.4], [1.5, -1.0, -6.5], [2.2, -2.9 - s * 0.6, -6.8]].map((q) => V(h(...mirror(q, s))));
      ctx.mesh.addTube(pts, { radius: (t) => [0.3 + t * 0.35, 0.09], radial: 6, segments: 14, color: RED, surf, up: new THREE.Vector3(0, 1, 0), skin: () => 'head' });
    }
  },
};

export default makeCat(look, {
  id: 'kitty',
  eyes: { irisInner: 0xd6e8a8, irisOuter: 0x6f9a62, sclera: 0x2c3a22, irisSize: 0.93, pupil: [0.24, 0.66], glow: 0.5, ring: 0x14200c },
  fur: { length: 1.15, head: 0.55, body: (x, y, z) => (y > 13.5 && z > 1.2 ? 1.35 : y < 4 ? 0.6 : 1), face: 0.24, paw: 0.45, tail: 1.15, density: 1.05, root: 0.45, tip: 1.45, sheen: 0.9, through: 0.7, clump: 0.42 },
  material: { pattern: 'fur', bump: 0.07, rim: 0xffc890, rimStrength: 0.42, rimPower: 2.9, fill: 0x1c1822, ground: 0x0c0810 },
  stance: {
    // bladed kung fu guard: one paw out, one tucked
    hy: -0.075, alx: 0.0, aly: -0.02, alz: 0.82, arx: 0.12, ary: -0.3, arz: 0.4, flz: 0.24, frz: -0.2, flx: 0.1, frx: 0.12,
    crx: 0.04, cry: -0.32, hry: -0.14, erx: 0.05, ery: 0.36, eyes: 0.86, glare: 0.75, tamp: 0.36, tspd: 2.4, cll: 0.5, clr: 0.5, wlx: -0.5,
  },
  clips(lib) {
    const { P, stance, loop, shot, breathe } = lib;
    loop('idle', (p, t, time, st) => {
      p.set(stance);
      breathe(p, time);
      // "come here" with the front paw, every few seconds
      const c = (time + st.seed) % 5;
      if (c < 0.9) { p[P.wlx] += Math.sin(c / 0.9 * Math.PI * 4) * 0.7; p[P.aly] += 0.08; }
      p[P.hx] += Math.sin(time * 2.2) * 0.012;
      p[P.hy] += Math.sin(time * 4.4) * 0.007;
    });
    // crane stance: one leg up, wings out
    const crane = { hy: 0.02, fly: 0.62, flz: 0.42, flp: 0.9, frz: 0, frx: 0, cry: 0, hry: 0, ery: 0, alx: 0.82, aly: 0.62, alz: 0.12, arx: 0.82, ary: 0.62, arz: 0.12, wlx: 1.1, wrx: 1.1, crx: -0.08, erx: 0.1, eyes: 0.7, glare: 1, tup: 0.5, cll: 0, clr: 0 };
    const kick = { hy: 0.03, fly: 0.62, flz: 1.25, flp: -0.5, frz: -0.08, cry: 0.35, hry: 0.25, crx: -0.34, erx: 0.2, ery: -0.3, alx: 0.5, aly: 0.3, alz: -0.1, arx: 0.35, ary: 0.0, arz: 0.6, jaw: 0.7, glare: 1, cll: 1, clr: 1 };
    shot('taunt', [[0, {}], [0.22, crane, 'back'], [0.62, crane], [0.72, kick, 'out3'], [0.86, kick], [1, {}]]);
    shot('intro', [[0, { ...crane, eyes: 0 }], [0.42, { ...crane, eyes: 0 }], [0.5, crane], [0.6, kick, 'out3'], [0.72, kick], [0.84, { alx: 0.1, aly: 0.2, alz: 0.9, arx: 0.4, ary: -0.4, arz: -0.2, jaw: 0.6, glare: 1 }, 'back'], [1, {}]]);
    // a respectful bow, then back to the crane
    const bow = { hy: -0.03, cry: 0, hry: 0, ery: 0, crx: 0.62, srx: 0.2, erx: 0.25, alx: -0.2, aly: 0.0, alz: 0.55, arx: -0.2, ary: 0.0, arz: 0.55, eyes: 0, flz: 0, frz: 0, tup: 0.2 };
    const winKeys = lib.K([[0, {}], [0.16, bow], [0.36, bow], [0.5, crane, 'back'], [0.92, crane], [1, {}]]);
    loop('victory', (p, t, time) => winKeys.sample((time % 5) / 5, p));

    // Kitty Fu: the engine drives the timing; paws and kicks blur past each other
    lib.clips.kittyfu = {
      loop: true, dur: 1,
      fn: (p, t, time) => {
        p.set(stance);
        const s = Math.sin(time * 27), a = Math.max(0, s), b = Math.max(0, -s);
        const kf = Math.floor(time * 27 / (Math.PI * 2)) % 3 === 2;
        p[P.alx] = 0; p[P.aly] = -0.05 + a * 0.12; p[P.alz] = 0.25 + a * 0.85;
        p[P.arx] = 0; p[P.ary] = -0.05 + b * 0.12; p[P.arz] = 0.25 + b * 0.85;
        p[P.cry] = -s * 0.5; p[P.hry] = -s * 0.2; p[P.crx] = 0.16; p[P.ery] = s * 0.3;
        if (kf) { p[P.fly] = 0.45 * a; p[P.flz] = 0.2 + a * 0.95; p[P.flp] = -0.4 * a; p[P.crx] = -0.2 * a; }
        p[P.jaw] = 0.6; p[P.glare] = 1; p[P.cll] = 1; p[P.clr] = 1; p[P.eyes] = 1.1;
      },
    };
    const fly = { bpiv: 0.5, brx: -0.5, by: 0.1, fly: 0.5, flz: 1.3, flp: -0.5, fry: 0.5, frz: 0.1, frp: 1, alx: 0.6, aly: 0.4, alz: -0.2, arx: 0.6, ary: 0.4, arz: -0.2, cry: 0.2, erx: 0.35, jaw: 1, glare: 1, cll: 1, clr: 1, tup: 0.6 };
    shot('flykick', [[0, {}], [0.2, { hy: -0.16, crx: 0.4 }], [0.36, fly, 'out3'], [0.72, fly], [1, {}]]);
    // the Stink Eye: slow lean in, both eyes wide
    const stare = { hy: -0.08, hz: 0.05, cry: 0, hry: 0, crx: 0.26, erx: -0.1, ery: 0, alx: 0.45, aly: -0.6, alz: -0.1, arx: 0.45, ary: -0.6, arz: -0.1, eyes: 1.3, glare: 1, glow: 1, ears: 0.9, tup: 0.7, flx: 0.14, frx: 0.14 };
    shot('ultimate', [[0, {}], [0.26, { ...stare, crx: -0.2, eyes: 0.12, glow: 0.4 }], [0.35, stare, 'out3'], [0.85, stare], [1, {}]], (p, t) => { if (t > 0.34 && t < 0.86) p[P.shake] = 0.6; });
  },
});
