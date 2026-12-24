// The announcer: short pre-recorded clips (assets/voice, made by tools/make-voice.py) played through the
// game's own mix. Nothing is decoded until sound is unlocked, and unknown text is simply not spoken.

import { CLIPS } from '../../assets/voice/index.js';

const LEVEL = 1.15;
/** A line that is not ready or has to wait longer than this has missed its moment. */
const STALE = 1.1;
/** Decoded right after sound is unlocked, so the calls that matter land on the beat. */
const FIRST = ['fight', 'k o', 'round 1', 'round 2', 'round 3', 'go', 'time', 'draw'];
const URGENT = new Set(['fight', 'k o', 'go', 'time']);
const NAME_SUFFIX = [' wins', ' is out'];

export const lineKey = (text) => String(text ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Higher interrupts lower; equal replaces; lower waits its turn for a moment. */
function rank(key) {
  if (URGENT.has(key)) return 4;
  if (/^(round|stage) \d|^(finale|rampage|free for all|draw|new record)$| (wins|save the day)$/.test(key)) return 3;
  if (/ is out$|^the army|^air support|^\d+ seconds$/.test(key)) return 2;
  return 1; // monster names and menu titles
}

function bytesOf(dataUrl) {
  const bin = atob(dataUrl.slice(dataUrl.indexOf(',') + 1));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

/**
 * @param {object} o
 * @param {() => BaseAudioContext|null} o.context  the running context, or null while sound is locked or hidden
 * @param {() => AudioNode} o.output               where the voice joins the mix
 * @param {() => number} o.gain                    current voice volume as a gain
 * @param {(seconds: number) => void} o.duck       dips the music under a line
 */
export function createAnnouncer({ context, output, gain, duck }) {
  const decoded = new Map(); // "key#take" -> Promise<AudioBuffer|null>
  const lastTake = new Map();
  let bus = null;
  let now = null; // { key, rank, src, gain, end }
  let waiting = null; // { key, rank, timer }
  let request = 0;
  let primed = false;
  const history = []; // the last lines that really started (tests read it)

  function decode(ctx, key, take) {
    const id = `${key}#${take}`;
    let p = decoded.get(id);
    if (!p) {
      p = new Promise((resolve, reject) => {
        // The callback form also works in old Safari; newer browsers return a promise as well.
        const q = ctx.decodeAudioData(bytesOf(CLIPS[key][take]), resolve, reject);
        if (q && q.catch) q.catch(reject);
      }).catch((err) => { console.warn('[audio] announcer clip', id, err); return null; });
      decoded.set(id, p);
    }
    return p;
  }

  const warm = (ctx, keys) => {
    for (const key of keys) if (CLIPS[key]) for (let i = 0; i < CLIPS[key].length; i++) decode(ctx, key, i);
  };

  /** Call once sound is running. Cheap to call again. */
  function prime() {
    const ctx = context();
    if (!ctx || primed) return;
    primed = true;
    warm(ctx, FIRST);
  }

  function pickTake(key) {
    const n = CLIPS[key].length;
    const last = lastTake.get(key);
    let i = Math.floor(Math.random() * n);
    if (n > 1 && i === last) i = (i + 1) % n;
    lastTake.set(key, i);
    return i;
  }

  function cut(fade = 0.07) {
    const ctx = context();
    if (now && ctx && now.end > ctx.currentTime) {
      const t = ctx.currentTime;
      now.gain.gain.setValueAtTime(1, t);
      now.gain.gain.linearRampToValueAtTime(0, t + fade);
      now.src.stop(t + fade + 0.01);
    } else if (now) {
      try { now.src.stop(); } catch { /* already over */ }
    }
    now = null;
  }

  function forget() {
    if (waiting) clearTimeout(waiting.timer);
    waiting = null;
  }

  function start(key) {
    const ctx = context();
    if (!ctx) return;
    const mine = ++request;
    const asked = ctx.currentTime;
    const take = pickTake(key);
    decode(ctx, key, take).then((buffer) => {
      if (!buffer || mine !== request || context() !== ctx || ctx.currentTime - asked > STALE) return;
      cut();
      if (!bus) {
        bus = ctx.createGain();
        bus.connect(output());
      }
      bus.gain.setValueAtTime(gain() * LEVEL, ctx.currentTime);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const g = ctx.createGain();
      src.connect(g).connect(bus);
      const t = ctx.currentTime + 0.005;
      src.start(t);
      now = { key, rank: rank(key), src, gain: g, end: t + buffer.duration };
      history.push({ key, take, at: t, seconds: buffer.duration });
      if (history.length > 40) history.shift();
      duck(buffer.duration);
    }).catch((err) => console.warn('[audio] announcer', err));
  }

  function say(text) {
    const key = lineKey(text);
    if (!Object.hasOwn(CLIPS, key) || gain() <= 0.001) return;
    const ctx = context();
    if (!ctx) return;
    prime();
    if (!key.includes(' wins')) warm(ctx, NAME_SUFFIX.map((s) => key + s)); // a chosen monster will need these soon
    const r = rank(key);
    const left = now ? now.end - ctx.currentTime : 0;
    if (left > 0.12 && r < now.rank) {
      if (left > STALE || (waiting && waiting.rank > r)) return;
      forget();
      waiting = { key, rank: r, timer: setTimeout(() => { waiting = null; start(key); }, left * 1000) };
      return;
    }
    forget();
    start(key);
  }

  function stop() {
    request++;
    forget();
    cut(0.05);
  }

  return {
    say,
    stop,
    prime,
    /** Follows the volume slider, also in the middle of a line. */
    volume() {
      const ctx = context();
      if (bus && ctx) bus.gain.setTargetAtTime(gain() * LEVEL, ctx.currentTime, 0.03);
      if (gain() <= 0.001) stop();
    },
    isName: (text) => rank(lineKey(text)) === 1,
    history,
    keys: Object.keys(CLIPS),
    get playing() {
      const ctx = context();
      return now && ctx && now.end > ctx.currentTime ? now.key : null;
    },
  };
}
