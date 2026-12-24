// Plays a list of logged sound calls through the game's real mixer, offline, and returns a WAV.
import { createAudio } from '../src/audio/index.js';
const RATE = 48000;
window.__mix = async (events, seconds) => {
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * RATE), RATE);
  const audio = createAudio({ context: ctx });
  audio.unlock();
  audio.setVolumes({ music: 0, sfx: 1, voice: 1 });
  await audio._debug.loadSamples(); // recorded effects, decoded before the mix starts
  const loops = new Map();
  const run = (e) => {
    if (e.k === 'say') audio.announce(e.n);
    else if (e.k === 'sfx') audio.sfx(e.n, { ...e.o, delay: (e.o?.delay || 0) });
    else if (e.k === 'loop') loops.set(e.id, audio.loop(e.n, e.o || {}));
    else if (e.k === 'set') loops.get(e.id)?.set(e.o);
    else if (e.k === 'stop') { loops.get(e.id)?.stop(); loops.delete(e.id); }
  };
  const Q = 256 / RATE, slots = new Map();
  for (const e of events) { const s = Math.max(1, Math.round(e.t / Q)); if (!slots.has(s)) slots.set(s, []); slots.get(s).push(e); }
  for (const [s, list] of slots) if (s * Q < seconds) ctx.suspend(s * Q).then(() => { for (const e of list) { try { run(e); } catch (err) { console.log('sound', e.n || e.k, err.message); } } setTimeout(() => ctx.resume(), list.some((e) => e.k === 'say') ? 400 : 0); }, (err) => console.log('suspend', s, err.message));
  const buf = await ctx.startRendering();
  const n = buf.length, out = new Int16Array(n * 2), l = buf.getChannelData(0), r = buf.getChannelData(1);
  for (let i = 0; i < n; i++) { out[i * 2] = Math.max(-1, Math.min(1, l[i])) * 32767; out[i * 2 + 1] = Math.max(-1, Math.min(1, r[i])) * 32767; }
  const bytes = new Uint8Array(out.buffer);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
window.__done = true;
