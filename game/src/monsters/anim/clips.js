// The shared animation library. Species tune it through `stance`, `gait` and by overriding clips.
import { P, makePose, Keys, ease } from './pose.js';
import { HIT_T, RELEASE_T, CHARGE_T, FIRE_END_T, LOOPING_ANIMS } from '../../core/constants.js';

const sin = Math.sin, cos = Math.cos, max = Math.max, min = Math.min, abs = Math.abs, PI = Math.PI, TAU = Math.PI * 2;

const DEFAULT_STANCE = {
  hy: -0.025,
  alx: 0.14, aly: -0.42, alz: 0.5, arx: 0.2, ary: -0.46, arz: 0.4,
  flz: 0.08, frz: -0.07, flx: 0.05, frx: 0.05,
  crx: 0.05, cry: -0.1, ery: 0.08,
  eyes: 1, tamp: 0.3, tspd: 2.2, cll: 0.2, clr: 0.2,
};

export const DURATIONS = {
  jumpStart: 0.12, land: 0.25, light1: 0.36, light2: 0.36, light3: 0.52, heavy: 0.72, airAttack: 0.55,
  dashAttack: 0.62, grab: 0.5, throw: 0.75, carryThrow: 0.7, hitLight: 0.32, hitHeavy: 0.56, knockdown: 0.95,
  getup: 0.95, special: 1.6, ultimate: 2.5, rage: 1.4, climbPunch: 0.46, defeat: 1.7, taunt: 2.0, intro: 2.4,
};

/** One leg of a gait: u in [0,1). Returns z in [-1,1] (planted, moving back) and lift in [0,1]. */
function step(u, duty, out) {
  u -= Math.floor(u);
  if (u < duty) { out.z = 1 - (2 * u) / duty; out.y = 0; } else {
    const s = (u - duty) / (1 - duty);
    out.z = -cos(s * PI); out.y = sin(s * PI);
  }
  return out;
}
const _s = { z: 0, y: 0 };

export function createClips(species) {
  const stance = makePose({ ...DEFAULT_STANCE, ...(species.stance || {}) });
  const K = (keys) => new Keys(stance, keys);
  const H = species.height;
  const wallZ = species.radius;
  const gait = { stride: 0.3, lift: 0.2, armSwing: 0.24, bob: 0.013, run: 'quad', ...(species.gait || {}) };
  const tmp = makePose();

  const clips = {};
  const loop = (name, fn) => { clips[name] = { loop: true, dur: 1, fn }; };
  const shot = (name, keys, extra) => {
    const k = K(keys);
    clips[name] = { loop: false, dur: DURATIONS[name] || 0.5, fn: extra ? (p, t, time, st) => { k.sample(t, p); extra(p, t, time, st); } : (p, t) => k.sample(t, p) };
  };

  const breathe = (p, time, amt = 1) => {
    const br = sin(time * 2.1);
    p[P.hy] += br * 0.006 * amt;
    p[P.crx] += br * 0.028 * amt;
    p[P.srx] -= br * 0.012 * amt;
    p[P.aly] += br * 0.018 * amt;
    p[P.ary] += br * 0.018 * amt;
    p[P.erx] -= br * 0.015 * amt;
  };

  loop('idle', (p, t, time, st) => {
    p.set(stance);
    breathe(p, time);
    p[P.ery] += sin(time * 0.47 + st.seed) * 0.13 + sin(time * 1.13) * 0.03;
    p[P.erz] += sin(time * 0.31 + st.seed * 2) * 0.05;
    p[P.hx] += sin(time * 0.9) * 0.007;
    p[P.hrz] += sin(time * 0.9) * 0.015;
  });

  const walkLegs = (p, ph, stride, lift) => {
    const u = ph / TAU;
    step(u, 0.6, _s);
    p[P.flz] = stance[P.flz] * 0.3 + _s.z * stride; p[P.fly] = _s.y * lift; p[P.flp] = _s.y * 0.55;
    step(u + 0.5, 0.6, _s);
    p[P.frz] = stance[P.frz] * 0.3 + _s.z * stride; p[P.fry] = _s.y * lift; p[P.frp] = _s.y * 0.55;
  };

  loop('walk', (p, t, time, st) => {
    p.set(stance);
    const ph = st.phase, s = sin(ph), c = cos(ph);
    walkLegs(p, ph, gait.stride, gait.lift);
    p[P.hy] += -0.008 + abs(c) * gait.bob;
    p[P.hrz] += s * 0.05;
    p[P.hry] += c * 0.08;
    p[P.cry] -= c * 0.17;
    p[P.crx] += 0.07 + abs(s) * 0.03;
    p[P.alz] -= c * gait.armSwing; p[P.arz] += c * gait.armSwing;
    p[P.aly] += max(0, -c) * 0.08; p[P.ary] += max(0, c) * 0.08;
    p[P.ery] += c * 0.07;
    p[P.erx] += abs(c) * 0.04 - 0.02;
    p[P.tamp] += 0.1; p[P.tspd] = 4;
  });

  // ---- running ----
  const quadRun = (p, ph, time, st) => {
    p.set(stance);
    const u = ph / TAU;
    const g = species.gallop || {};
    p[P.hrx] = g.pitch ?? 1.22;
    p[P.hy] = (g.hipY ?? -0.13) + sin(u * TAU * 1 + 0.6) * 0.025;
    p[P.hz] = g.hipZ ?? -0.1;
    p[P.srx] = sin(u * TAU) * 0.2 - 0.02;
    p[P.crx] = sin(u * TAU + 0.9) * 0.12;
    p[P.cry] = 0;
    p[P.nrx] = -0.55 - p[P.srx] * 0.5;
    p[P.erx] = -0.62 - p[P.crx] * 0.6 - p[P.srx] * 0.4;
    p[P.ery] = 0;
    p[P.alw] = 1; p[P.arw] = 1; p[P.palm] = 1;
    const fx = g.handX ?? 0.15, fz = g.handZ ?? 0.3, reach = g.reach ?? 0.2, hy = g.handY ?? 0.05;
    step(u, 0.42, _s);
    p[P.albx] = fx; p[P.albz] = fz + _s.z * reach; p[P.alby] = hy + _s.y * 0.16;
    step(u + 0.13, 0.42, _s);
    p[P.arbx] = fx; p[P.arbz] = fz + _s.z * reach; p[P.arby] = hy + _s.y * 0.16;
    step(u + 0.52, 0.42, _s);
    p[P.flz] = (g.footZ ?? -0.28) + _s.z * 0.5; p[P.fly] = _s.y * 0.42; p[P.flp] = _s.y * 0.9 - 0.1;
    step(u + 0.64, 0.42, _s);
    p[P.frz] = (g.footZ ?? -0.28) + _s.z * 0.5; p[P.fry] = _s.y * 0.42; p[P.frp] = _s.y * 0.9 - 0.1;
    p[P.flx] = 0.1; p[P.frx] = 0.1;
    p[P.tup] = g.tail ?? -0.35; p[P.tamp] = 0.18; p[P.tspd] = 9;
    p[P.ears] = 0.55;
  };

  const leanRun = (p, ph, time, st) => {
    p.set(stance);
    const s = sin(ph), c = cos(ph);
    walkLegs(p, ph, gait.stride * 1.5, gait.lift * 1.7);
    p[P.hrx] += 0.24; p[P.crx] += 0.2; p[P.erx] -= 0.34;
    p[P.hy] += -0.035 + abs(c) * gait.bob * 2.4;
    p[P.hry] += c * 0.1; p[P.cry] -= c * 0.25;
    p[P.alz] = 0.15 - c * 0.6; p[P.arz] = 0.15 + c * 0.6;
    p[P.aly] = -0.45 + max(0, -c) * 0.35; p[P.ary] = -0.45 + max(0, c) * 0.35;
    p[P.tup] = -0.2; p[P.tamp] = 0.35; p[P.tspd] = 7;
    p[P.jaw] = 0.2;
  };

  /** Both hind feet together, spring, float, land: a run made of hops. */
  const boundRun = (p, ph) => {
    p.set(stance);
    const u = (ph / TAU) % 1, air = max(0, sin(u * TAU)), sq = max(0, -sin(u * TAU));
    p[P.by] = air * 0.24; p[P.hy] = -0.03 - sq * 0.13;
    p[P.hrx] = 0.3 + sq * 0.12; p[P.crx] = 0.16 + sq * 0.2; p[P.erx] = -0.4 - sq * 0.15; p[P.cry] = 0; p[P.ery] = 0;
    p[P.fly] = air * 0.34; p[P.fry] = air * 0.34; p[P.flp] = air * 0.8; p[P.frp] = air * 0.8;
    p[P.flz] = 0.22 - air * 0.5 + sq * 0.1; p[P.frz] = 0.18 - air * 0.5 + sq * 0.1;
    p[P.alx] = 0.25; p[P.arx] = 0.25; p[P.aly] = -0.4 + air * 0.65; p[P.ary] = -0.4 + air * 0.65; p[P.alz] = 0.6 + air * 0.2; p[P.arz] = 0.6 + air * 0.2;
    p[P.ears] = 0.5 - air * 1.1; p[P.tup] = 0.7; p[P.tamp] = 0.4; p[P.tspd] = 9; p[P.jaw] = 0.55; p[P.tongue] = 0.9;
  };

  loop('run', (p, t, time, st) => {
    if (gait.run === 'quad') quadRun(p, st.phase, time, st);
    else if (gait.run === 'bound') boundRun(p, st.phase, time, st);
    else leanRun(p, st.phase, time, st);
  });

  // ---- jumping ----
  shot('jumpStart', [
    [0, {}],
    [1, { hy: -0.15, crx: 0.35, srx: 0.15, erx: -0.2, alz: -0.15, aly: -0.6, arz: -0.15, ary: -0.6, ears: 0.6, tup: -0.3 }, 'out'],
  ]);

  const airPose = makePose({
    hy: 0.0, crx: 0.1, erx: -0.1, alx: 0.55, aly: 0.05, alz: 0.45, arx: 0.55, ary: -0.05, arz: 0.4,
    fly: 0.34, flz: 0.3, flp: 0.5, fry: 0.18, frz: -0.22, frp: 0.8, flx: 0.14, frx: 0.14,
    tup: 0.55, tamp: 0.15, cll: 0.8, clr: 0.8, jaw: 0.25,
  }, stance);
  loop('air', (p, t, time, st) => {
    p.set(airPose);
    const fall = max(0, min(1, -st.vy / 55));
    p[P.alx] += fall * 0.2; p[P.arx] += fall * 0.2;
    p[P.aly] += fall * 0.35; p[P.ary] += fall * 0.35;
    p[P.fly] -= fall * 0.16; p[P.fry] -= fall * 0.08;
    p[P.crx] -= fall * 0.15;
    p[P.alz] += sin(time * 9) * 0.04; p[P.arz] -= sin(time * 9) * 0.04;
  });

  shot('land', [
    [0, { hy: -0.14, crx: 0.3, alx: 0.5, aly: -0.55, arx: 0.5, ary: -0.55, flx: 0.14, frx: 0.14, erx: -0.1 }],
    [0.35, { hy: -0.17, crx: 0.36, alx: 0.4, aly: -0.62, arx: 0.4, ary: -0.62, flx: 0.14, frx: 0.14, ears: 0.4 }, 'out'],
    [1, {}],
  ]);

  // ---- combo ----
  const swipe = (s) => {
    // s = 'l' or 'r'; mirrored twist
    const a = s, b = s === 'l' ? 'r' : 'l';
    const sign = s === 'l' ? 1 : -1;
    const front = s === 'l' ? { flz: 0.26, frz: -0.14 } : { frz: 0.26, flz: -0.14 };
    return [
      [0, {}],
      [0.24, { ['a' + a + 'x']: 0.62, ['a' + a + 'y']: 0.05, ['a' + a + 'z']: -0.05, cry: 0.45 * sign, hry: 0.15 * sign, crx: -0.08, ['cl' + a]: 1, ery: -0.25 * sign, hy: -0.05, ears: 0.3 }, 'out'],
      [HIT_T, { ['a' + a + 'x']: -0.06, ['a' + a + 'y']: -0.08, ['a' + a + 'z']: 1.02, ['a' + b + 'z']: 0.12, ['a' + b + 'x']: 0.3, cry: -0.45 * sign, hry: -0.16 * sign, crx: 0.22, hz: 0.03, hy: -0.06, ery: 0.22 * sign, ['cl' + a]: 1, jaw: 0.4, glare: 0.7, ['w' + a + 'x']: -0.4, ...front }, 'out3'],
      [0.66, { ['a' + a + 'x']: -0.42, ['a' + a + 'y']: -0.4, ['a' + a + 'z']: 0.72, cry: -0.56 * sign, hry: -0.2 * sign, crx: 0.26, hz: 0.035, hy: -0.06, ery: 0.3 * sign, ['cl' + a]: 0.8, jaw: 0.25, ...front }, 'out'],
      [1, {}],
    ];
  };
  shot('light1', swipe('l'));
  shot('light2', swipe('r'));
  shot('light3', [
    [0, {}],
    [0.26, { hy: -0.15, crx: 0.42, srx: 0.12, alx: 0.4, aly: -0.72, alz: -0.12, arx: 0.4, ary: -0.72, arz: -0.12, erx: -0.15, cll: 1, clr: 1, cry: 0, ears: 0.5 }, 'out'],
    [HIT_T, { hy: 0.045, hz: 0.05, crx: -0.22, alx: -0.02, aly: 0.45, alz: 0.9, arx: -0.02, ary: 0.45, arz: 0.9, erx: -0.12, jaw: 0.75, glare: 1, cll: 1, clr: 1, cry: 0, flz: 0.18, frz: -0.16, flp: 0.35, frp: 0.35 }, 'out3'],
    [0.66, { hy: 0.03, hz: 0.04, crx: -0.34, alx: 0.12, aly: 0.82, alz: 0.42, arx: 0.12, ary: 0.82, arz: 0.42, erx: -0.3, jaw: 0.5, cll: 1, clr: 1, cry: 0 }, 'out'],
    [1, {}],
  ]);

  shot('heavy', [
    [0, {}],
    [0.3, { hy: 0.02, hz: -0.04, crx: -0.4, srx: -0.12, erx: 0.18, alx: 0.22, aly: 0.88, alz: -0.28, arx: 0.22, ary: 0.88, arz: -0.28, cry: 0, jaw: 0.3, cll: 1, clr: 1, glare: 0.8, tup: 0.3, fry: 0.05 }, 'out'],
    [HIT_T, { hy: -0.13, hz: 0.07, hrx: 0.14, crx: 0.55, srx: 0.2, erx: -0.3, alx: -0.02, aly: -0.52, alz: 0.86, arx: -0.02, ary: -0.52, arz: 0.86, cry: 0, jaw: 0.95, cll: 1, clr: 1, glare: 1, flx: 0.13, frx: 0.13, flz: 0.2, frz: -0.16 }, 'in'],
    [0.66, { hy: -0.15, hz: 0.07, hrx: 0.16, crx: 0.62, srx: 0.22, erx: -0.36, alx: 0.02, aly: -0.62, alz: 0.76, arx: 0.02, ary: -0.62, arz: 0.76, cry: 0, jaw: 0.7, cll: 1, clr: 1, glare: 1, flx: 0.13, frx: 0.13, flz: 0.2, frz: -0.16, shake: 0.4 }, 'out'],
    [1, {}],
  ]);

  shot('airAttack', [
    [0, { fly: 0.3, flz: 0.2, fry: 0.2, frz: -0.2, aly: 0.2, ary: 0.2 }],
    [0.26, { bpiv: 0.55, brx: -0.3, crx: -0.3, alx: 0.3, aly: 0.82, alz: -0.1, arx: 0.3, ary: 0.82, arz: -0.1, fly: 0.45, flz: 0.3, fry: 0.45, frz: 0.3, flp: 0.6, frp: 0.6, cll: 1, clr: 1, tup: 0.6 }, 'out'],
    [HIT_T, { bpiv: 0.55, brx: 0.66, crx: 0.45, erx: -0.55, alx: 0.0, aly: -0.3, alz: 0.98, arx: 0.0, ary: -0.3, arz: 0.98, fly: 0.34, flz: -0.34, fry: 0.42, frz: -0.5, flp: 1, frp: 1, jaw: 0.9, glare: 1, cll: 1, clr: 1, ears: 0.5 }, 'in'],
    [0.75, { bpiv: 0.55, brx: 0.5, crx: 0.38, erx: -0.45, alx: 0.12, aly: -0.55, alz: 0.72, arx: 0.12, ary: -0.55, arz: 0.72, fly: 0.28, flz: -0.2, fry: 0.32, frz: -0.35, flp: 0.7, frp: 0.7, jaw: 0.6, cll: 1, clr: 1 }, 'out'],
    [1, { bpiv: 0.55, brx: 0.12, fly: 0.2, fry: 0.12, flz: 0.1, frz: -0.1 }],
  ]);

  shot('dashAttack', [
    [0, {}],
    [0.22, { hy: -0.14, hz: -0.05, crx: 0.35, alx: 0.45, aly: -0.45, alz: -0.3, arx: 0.45, ary: -0.45, arz: -0.3, erx: -0.15, ears: 0.6, glare: 1, cll: 1, clr: 1 }, 'out'],
    [HIT_T, { bpiv: 0.3, brx: 0.55, bz: 0.12, by: 0.05, crx: 0.12, erx: -0.55, nrx: -0.2, alx: 0.0, aly: 0.18, alz: 1.0, arx: 0.0, ary: 0.1, arz: 1.0, flz: -0.45, frz: -0.6, fly: 0.2, fry: 0.3, flp: 1.0, frp: 1.0, jaw: 1, glare: 1, cll: 1, clr: 1, ears: 0.8, tup: -0.2 }, 'out3'],
    [0.72, { bpiv: 0.3, brx: 0.48, bz: 0.1, by: 0.02, erx: -0.5, alx: 0.05, aly: 0.0, alz: 0.95, arx: 0.05, ary: -0.05, arz: 0.95, flz: -0.3, frz: -0.45, fly: 0.1, fry: 0.18, flp: 0.6, frp: 0.6, jaw: 0.7, cll: 1, clr: 1, glare: 1 }],
    [1, {}],
  ]);

  // ---- grabs and throws ----
  const holdObj = { alx: -0.02, aly: -0.16, alz: 0.82, arx: -0.02, ary: -0.16, arz: 0.82, crx: 0.12, cry: 0, erx: 0.04, hz: 0.02, hy: -0.05, flz: 0.16, frz: -0.14, flx: 0.1, frx: 0.1, cll: 1, clr: 1, glare: 0.7, jaw: 0.25 };
  shot('grab', [
    [0, {}],
    [0.26, { alx: 0.82, aly: -0.05, alz: 0.34, arx: 0.82, ary: -0.05, arz: 0.34, crx: -0.18, erx: -0.1, hz: -0.02, cll: 1, clr: 1, jaw: 0.5, cry: 0 }, 'out'],
    [HIT_T, { ...holdObj, crx: 0.34, hz: 0.08, jaw: 0.6 }, 'out3'],
    [1, holdObj],
  ]);
  const holdPose = makePose(holdObj, stance);
  loop('grabHold', (p, t, time) => {
    p.set(holdPose);
    const s = sin(time * 9);
    p[P.cry] += s * 0.07; p[P.crx] += abs(s) * 0.04;
    p[P.erz] += s * 0.05; p[P.aly] += s * 0.03; p[P.ary] -= s * 0.03;
    p[P.shake] = 0.3; p[P.tamp] = 0.5; p[P.tspd] = 6;
  });
  shot('throw', [
    [0, holdObj],
    [0.34, { alx: 0.0, aly: 0.7, alz: 0.05, arx: 0.14, ary: 0.6, arz: -0.3, cry: 0.55, hry: 0.2, crx: -0.34, erx: -0.1, ery: -0.3, hy: -0.04, flz: -0.08, frz: 0.02, jaw: 0.5, cll: 1, clr: 1, glare: 1 }, 'out'],
    [RELEASE_T, { alx: 0.05, aly: 0.1, alz: 1.0, arx: 0.05, ary: 0.1, arz: 1.0, cry: -0.35, hry: -0.14, crx: 0.42, srx: 0.14, erx: -0.3, hz: 0.07, hy: -0.08, flz: 0.28, frz: -0.2, jaw: 0.95, glare: 1, cll: 1, clr: 1 }, 'in'],
    [0.76, { alx: -0.2, aly: -0.55, alz: 0.7, arx: -0.1, ary: -0.55, arz: 0.7, cry: -0.55, crx: 0.55, srx: 0.18, erx: -0.4, hz: 0.07, hy: -0.1, flz: 0.28, frz: -0.2, jaw: 0.4 }, 'out'],
    [1, {}],
  ]);

  const carryObj = { alx: 0.46, aly: 0.9, alz: 0.16, arx: 0.46, ary: 0.9, arz: 0.16, crx: -0.06, cry: 0, erx: -0.05, ery: 0, hy: -0.035, flx: 0.09, frx: 0.09, cll: 0.6, clr: 0.6, wlx: 0.5, wrx: 0.5 };
  const carryPose = makePose(carryObj, stance);
  loop('carryIdle', (p, t, time) => {
    p.set(carryPose);
    breathe(p, time, 1.4);
    p[P.ery] += sin(time * 0.6) * 0.15;
  });
  loop('carryWalk', (p, t, time, st) => {
    p.set(carryPose);
    const ph = st.phase, s = sin(ph), c = cos(ph);
    walkLegs(p, ph, gait.stride * 0.85, gait.lift);
    p[P.hy] += -0.02 + abs(c) * gait.bob * 1.3;
    p[P.hrz] += s * 0.07; p[P.cry] -= c * 0.08; p[P.crz] -= s * 0.05;
    p[P.aly] += abs(s) * 0.03; p[P.ary] += abs(s) * 0.03;
  });
  shot('carryThrow', [
    [0, carryObj],
    [0.32, { ...carryObj, alz: -0.45, aly: 0.82, arz: -0.45, ary: 0.82, crx: -0.45, srx: -0.14, erx: 0.1, hz: -0.05, flz: 0.2, frz: -0.14, jaw: 0.5, glare: 1 }, 'out'],
    [RELEASE_T, { alx: 0.1, aly: 0.42, alz: 0.94, arx: 0.1, ary: 0.42, arz: 0.94, crx: 0.45, srx: 0.18, erx: -0.34, hz: 0.08, hy: -0.07, flz: 0.28, frz: -0.2, jaw: 1, glare: 1, cll: 1, clr: 1 }, 'in'],
    [0.76, { alx: 0.06, aly: -0.45, alz: 0.78, arx: 0.06, ary: -0.45, arz: 0.78, crx: 0.6, srx: 0.2, erx: -0.42, hz: 0.08, hy: -0.11, flz: 0.28, frz: -0.2, jaw: 0.5 }, 'out'],
    [1, {}],
  ]);

  // ---- defence and damage ----
  const blockPose = makePose({
    alx: -0.3, aly: 0.16, alz: 0.62, arx: -0.3, ary: -0.06, arz: 0.72, ell: 0.4, elr: 0.4,
    hy: -0.1, crx: 0.26, erx: 0.2, cry: 0, ery: 0, flx: 0.13, frx: 0.13, flz: 0.14, frz: -0.14,
    ears: 1, glare: 1, eyes: 0.75, cll: 0.3, clr: 0.3, wlz: 0.4, wrz: 0.4, tup: -0.4, tcurl: 0.3,
  }, stance);
  loop('block', (p, t, time) => {
    p.set(blockPose);
    p[P.hy] += sin(time * 7) * 0.004;
    p[P.shake] = 0.25;
  });

  shot('hitLight', [
    [0, {}],
    [0.18, { crx: -0.26, cry: 0.3, erx: -0.42, ery: 0.35, erz: 0.22, hz: -0.035, alx: 0.45, aly: -0.3, alz: 0.3, arx: 0.45, ary: -0.35, arz: 0.2, eyes: 0.05, jaw: 0.5, ears: 0.9 }, 'out3'],
    [0.5, { crx: -0.14, erx: -0.18, erz: 0.08, hz: -0.02, eyes: 0.3, jaw: 0.2, ears: 0.6 }],
    [1, {}],
  ]);
  shot('hitHeavy', [
    [0, {}],
    [0.2, { crx: -0.55, srx: -0.2, erx: -0.55, erz: -0.3, cry: -0.35, hz: -0.085, hy: -0.04, alx: 0.82, aly: 0.2, alz: -0.18, arx: 0.75, ary: -0.05, arz: -0.2, eyes: 0, jaw: 0.9, ears: 1, flz: 0.26, fly: 0.12, flp: -0.3, frz: -0.24, tup: 0.5, cll: 1, clr: 1 }, 'out3'],
    [0.55, { crx: 0.3, srx: 0.1, erx: 0.3, hz: -0.06, hy: -0.12, alx: 0.4, aly: -0.6, alz: 0.3, arx: 0.4, ary: -0.6, arz: 0.3, eyes: 0.15, jaw: 0.35, ears: 0.8, flz: 0.1, frz: -0.24 }],
    [1, {}],
  ]);

  const flat = {
    brx: -1.55, by: 0.13, bz: 0.36, alx: 0.82, aly: 0.05, alz: -0.04, arx: 0.82, ary: -0.12, arz: -0.04,
    fly: 0.1, flz: 0.2, fry: 0.04, frz: 0.06, flx: 0.2, frx: 0.2, flp: -0.1, frp: -0.1, crx: 0.0, cry: 0, erx: 0.12, ery: 0.25, erz: 0.22,
    eyes: 0, jaw: 0.55, ears: 0.6, tongue: 0.8, tup: -1.5, tcurl: 0.7, tamp: 0.02, hy: 0,
    wlx: -0.5, wrx: -0.5,
  };
  shot('knockdown', [
    [0, {}],
    [0.18, { brx: -0.3, by: 0.06, bz: 0.02, crx: -0.45, erx: -0.4, alx: 0.6, aly: 0.45, alz: 0.3, arx: 0.6, ary: 0.35, arz: 0.3, fly: 0.2, flz: 0.3, eyes: 0.1, jaw: 0.9, ears: 1, tup: 0.2, cll: 1, clr: 1 }, 'out'],
    [0.55, { ...flat, by: 0.13, alx: 0.55, aly: 0.55, alz: 0.55, arx: 0.55, ary: 0.45, arz: 0.55, fly: 0.45, flz: 0.45, fry: 0.3, frz: 0.3, jaw: 0.95 }, 'in'],
    [0.68, { ...flat, by: 0.19, fly: 0.3, fry: 0.2 }, 'out'],
    [0.82, { ...flat, by: 0.125 }, 'in'],
    [1, flat],
  ]);
  shot('getup', [
    [0, flat],
    [0.34, { brx: -0.85, by: 0.02, bz: 0.22, crx: 0.55, srx: 0.3, erx: 0.2, alx: 0.45, aly: -0.55, alz: -0.3, arx: 0.45, ary: -0.55, arz: -0.3, fly: 0.3, flz: 0.45, fry: 0.2, frz: 0.3, eyes: 0.5, jaw: 0.3, tup: -0.9, tcurl: 0.4 }],
    [0.66, { brx: 0.1, bz: 0.02, hy: -0.2, crx: 0.45, erx: -0.1, alx: 0.35, aly: -0.6, alz: 0.55, arx: 0.35, ary: -0.6, arz: 0.55, flx: 0.14, frx: 0.14, glare: 0.8 }],
    [0.85, { hy: -0.04, crx: -0.1, erx: -0.15, erz: 0.14, jaw: 0.3 }, 'out'],
    [1, {}],
  ]);

  // ---- powers ----
  const fireShake = (p, t) => {
    if (t > CHARGE_T && t < FIRE_END_T) p[P.shake] = max(p[P.shake], 0.6);
  };
  shot('special', [
    [0, {}],
    [CHARGE_T * 0.75, { crx: -0.34, srx: -0.1, erx: -0.3, hy: -0.07, alx: 0.55, aly: -0.3, alz: -0.2, arx: 0.55, ary: -0.3, arz: -0.2, cry: 0, ery: 0, jaw: 0.15, glow: 0.4, ears: 0.6, cll: 1, clr: 1 }, 'out'],
    [CHARGE_T, { crx: 0.26, erx: -0.12, hz: 0.05, hy: -0.09, alx: 0.62, aly: -0.42, alz: 0.05, arx: 0.62, ary: -0.42, arz: 0.05, cry: 0, ery: 0, jaw: 1, glow: 1, ears: 0.8, glare: 1, flx: 0.14, frx: 0.14, flz: 0.2, frz: -0.18, eyes: 1.15 }, 'out3'],
    [FIRE_END_T, { crx: 0.24, erx: -0.12, hz: 0.04, hy: -0.09, alx: 0.62, aly: -0.42, alz: 0.05, arx: 0.62, ary: -0.42, arz: 0.05, cry: 0, ery: 0, jaw: 1, glow: 1, ears: 0.8, glare: 1, flx: 0.14, frx: 0.14, flz: 0.2, frz: -0.18, eyes: 1.15 }],
    [1, {}],
  ], fireShake);

  const nova = { hy: 0.0, crx: -0.36, srx: -0.14, erx: -0.42, alx: 0.86, aly: 0.46, alz: 0.14, arx: 0.86, ary: 0.46, arz: 0.14, cry: 0, ery: 0, jaw: 1, glow: 1, glare: 1, flx: 0.18, frx: 0.18, cll: 1, clr: 1, eyes: 1.2, tup: 0.8, ears: 0.5 };
  shot('ultimate', [
    [0, {}],
    [CHARGE_T * 0.8, { hy: -0.17, crx: 0.55, srx: 0.2, erx: 0.4, alx: -0.25, aly: -0.3, alz: 0.55, arx: -0.25, ary: -0.4, arz: 0.55, cry: 0, eyes: 0.15, glow: 0.6, ears: 1, tup: -0.6, tcurl: 0.6, shake: 0.5 }],
    [CHARGE_T + 0.04, nova, 'out3'],
    [FIRE_END_T, nova],
    [1, {}],
  ], fireShake);

  const roarPose = { hy: -0.07, crx: -0.3, srx: -0.1, erx: -0.4, alx: 0.72, aly: -0.2, alz: 0.28, arx: 0.72, ary: -0.2, arz: 0.28, cry: 0, ery: 0, jaw: 1, glare: 1, flx: 0.17, frx: 0.17, cll: 1, clr: 1, ears: 0.6, glow: 0.8, tup: 0.6 };
  shot('rage', [
    [0, {}],
    [0.22, { hy: -0.14, crx: 0.45, erx: 0.35, alx: 0.1, aly: -0.55, alz: 0.5, arx: 0.1, ary: -0.55, arz: 0.5, ears: 1, glare: 1 }],
    [0.36, roarPose, 'back'],
    [0.82, roarPose],
    [1, {}],
  ], (p, t) => { if (t > 0.3 && t < 0.84) p[P.shake] = 1; });

  // ---- climbing ----
  const climbBase = makePose({
    brx: 0.04, hy: -0.03, hrx: 0.08, crx: 0.02, erx: -0.32, cry: 0, ery: 0,
    alw: 1, arw: 1, albx: 0.2, arbx: 0.2, albz: (wallZ - 2.2) / H, arbz: (wallZ - 2.2) / H, alby: 0.8, arby: 0.66,
    flx: 0.2, frx: 0.2, flz: 0.34, frz: 0.34, fly: 0.3, fry: 0.12, flp: -0.7, frp: -0.7,
    cll: 1, clr: 1, tup: -0.5, tamp: 0.45, tspd: 3.5, ears: 0.3,
  }, stance);
  loop('climb', (p, t, time, st) => {
    p.set(climbBase);
    const s = sin(st.climbPhase), c = cos(st.climbPhase);
    p[P.alby] = 0.76 + s * 0.15; p[P.arby] = 0.76 - s * 0.15;
    p[P.albz] -= max(0, c) * 0.07; p[P.arbz] -= max(0, -c) * 0.07;
    p[P.fly] = 0.24 - s * 0.18; p[P.fry] = 0.24 + s * 0.18;
    p[P.cry] = s * 0.12; p[P.hry] = -s * 0.1; p[P.hrz] = s * 0.05;
    p[P.ery] = s * 0.1;
  });
  const cp = makePose({ alby: 0.84, arby: 0.62, fly: 0.3, fry: 0.14 }, climbBase);
  const climbKeys = new Keys(cp, [
    [0, {}],
    [0.26, { arbx: 0.36, arby: 0.7, arbz: -0.16, cry: 0.35, hry: 0.12, erx: -0.2, ery: -0.2, jaw: 0.4, glare: 1 }, 'out'],
    [HIT_T, { arbx: 0.06, arby: 0.64, arbz: (wallZ - 0.6) / H, cry: -0.35, hry: -0.1, crx: 0.16, bz: 0.025, jaw: 0.8, glare: 1 }, 'in'],
    [0.68, { arbx: 0.08, arby: 0.6, arbz: (wallZ - 1.0) / H, cry: -0.32, jaw: 0.5 }],
    [1, {}],
  ]);
  clips.climbPunch = { loop: false, dur: DURATIONS.climbPunch, fn: (p, t) => climbKeys.sample(t, p) };

  // ---- flavour (species usually override) ----
  loop('victory', (p, t, time) => {
    p.set(stance);
    const s = sin(time * 6);
    p[P.alx] = 0.45; p[P.arx] = 0.45; p[P.aly] = 0.72 + s * 0.16; p[P.ary] = 0.72 - s * 0.16; p[P.alz] = 0.25; p[P.arz] = 0.25;
    p[P.erx] = -0.3; p[P.crx] = -0.15; p[P.jaw] = max(0, sin(time * 3)) * 0.9; p[P.hy] += abs(s) * 0.02;
    p[P.cry] = 0; p[P.tup] = 0.5; p[P.tamp] = 0.6; p[P.tspd] = 5;
  });
  shot('taunt', [
    [0, {}],
    [0.25, roarPose, 'back'],
    [0.75, roarPose],
    [1, {}],
  ]);
  shot('defeat', [
    [0, {}],
    [0.25, { crx: -0.3, erx: -0.3, erz: 0.3, hy: -0.08, eyes: 0.2, jaw: 0.6, ears: 1 }],
    [0.5, { hy: -0.2, crx: 0.4, erx: 0.4, erz: -0.2, alx: 0.3, aly: -0.8, alz: 0.3, arx: 0.3, ary: -0.8, arz: 0.3, eyes: 0, ears: 1, tup: -0.7 }],
    [0.82, { ...flat, by: 0.13, tongue: 1 }, 'in'],
    [0.9, { ...flat, by: 0.16, tongue: 1 }, 'out'],
    [1, { ...flat, tongue: 1 }, 'in'],
  ]);
  shot('intro', [
    [0, { hy: -0.18, crx: 0.45, erx: 0.3, alx: 0.1, aly: -0.6, alz: 0.4, arx: 0.1, ary: -0.6, arz: 0.4, eyes: 0, ears: 0.8 }],
    [0.3, { hy: -0.16, crx: 0.4, erx: 0.2, alx: 0.1, aly: -0.6, alz: 0.4, arx: 0.1, ary: -0.6, arz: 0.4, eyes: 1 }],
    [0.52, roarPose, 'back'],
    [0.82, roarPose],
    [1, {}],
  ], (p, t) => { if (t > 0.5 && t < 0.83) p[P.shake] = 0.8; });

  const lib = { P, stance, clips, K, loop, shot, step, breathe, walkLegs, quadRun, leanRun, wallZ, H, gait, tmp, flat, roarPose, holdObj, carryObj, ease };
  species.clips?.(lib);
  for (const name of LOOPING_ANIMS) if (clips[name]) clips[name].loop = true;
  return lib;
}
