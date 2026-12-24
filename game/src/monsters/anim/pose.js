// A pose is a flat array of named numbers. Clips write them, the rig turns them into bone transforms.
//
// Units: body/hip offsets are fractions of monster height; hand targets are fractions of arm length
// from the shoulder (x = outward from the body, y = up, z = forward); body-space hand targets are
// fractions of height; foot offsets are fractions of leg length from the planted position.
// Angles are radians. rx+ leans forward (head/torso) or swings a hanging limb backwards.

export const PARAMS = [
  'bx', 'by', 'bz', 'brx', 'bry', 'brz', 'bpiv',
  'hx', 'hy', 'hz', 'hrx', 'hry', 'hrz',
  'srx', 'sry', 'srz',
  'crx', 'cry', 'crz',
  'nrx', 'nry', 'nrz',
  'erx', 'ery', 'erz',
  'jaw',
  'alx', 'aly', 'alz', 'arx', 'ary', 'arz', 'alw', 'arw',
  'albx', 'alby', 'albz', 'arbx', 'arby', 'arbz',
  'ell', 'elr',
  'wlx', 'wly', 'wlz', 'wrx', 'wry', 'wrz',
  'cll', 'clr',
  'flx', 'fly', 'flz', 'frx', 'fry', 'frz', 'flp', 'frp',
  'tup', 'tcurl', 'tamp', 'tspd', 'tpuff',
  'eyes', 'glare', 'ears', 'tongue', 'glow', 'shake', 'spin', 'palm', 'aux', 'aux2',
];

export const P = Object.freeze(Object.fromEntries(PARAMS.map((n, i) => [n, i])));
export const PN = PARAMS.length;

export function makePose(obj, base) {
  const out = new Float32Array(PN);
  if (base) out.set(base);
  if (obj) {
    for (const k in obj) {
      const i = P[k];
      if (i === undefined) throw new Error(`unknown pose param ${k}`);
      out[i] = obj[k];
    }
  }
  return out;
}

export function lerpPose(a, b, t, out) {
  for (let i = 0; i < PN; i++) out[i] = a[i] + (b[i] - a[i]) * t;
  return out;
}

export const ease = {
  lin: (t) => t,
  in: (t) => t * t,
  in3: (t) => t * t * t,
  out: (t) => 1 - (1 - t) * (1 - t),
  out3: (t) => 1 - (1 - t) ** 3,
  io: (t) => t * t * (3 - 2 * t),
  back: (t) => { const c = 1.9; const u = t - 1; return 1 + (c + 1) * u * u * u + c * u * u; },
};

/**
 * Keyframed clip over normalised time. keys = [[t, {params}, easeName?], ...]; a key lists only what
 * differs from the base stance, so anything it omits returns to the stance at that key.
 */
export class Keys {
  constructor(base, keys) {
    this.t = keys.map((k) => k[0]);
    this.v = keys.map((k) => makePose(k[1], base));
    this.e = keys.map((k) => ease[k[2] || 'io']);
  }

  sample(t, out) {
    const T = this.t;
    let i = 1;
    while (i < T.length - 1 && t > T[i]) i++;
    const a = this.v[i - 1], b = this.v[i];
    const span = T[i] - T[i - 1] || 1e-6;
    let u = (t - T[i - 1]) / span;
    u = u < 0 ? 0 : u > 1 ? 1 : u;
    return lerpPose(a, b, this.e[i](u), out);
  }
}
