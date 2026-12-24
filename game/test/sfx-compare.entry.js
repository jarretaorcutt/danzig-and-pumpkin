// Renders one effect through the game's real mix chain, synthesized (old) or recorded (new).
import { createAudio } from '../src/audio/index.js';
import { RECIPES } from '../src/audio/sfx.js';

window.__names = Object.keys(RECIPES);
const b64 = (f) => { const b = new Uint8Array(f.buffer); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); };
window.__render = async (names, seconds, real) => {
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * 44100), 44100);
  const audio = createAudio({ context: ctx });
  audio.unlock();
  if (real) await audio._debug.loadSamples();
  audio.setVolumes({ music: 0, sfx: 1, voice: 0 });
  names.forEach(([name, delay = 0]) => (RECIPES[name].loop ? audio.loop(name) : audio.sfx(name, { delay })));
  const buf = await ctx.startRendering();
  return { l: b64(buf.getChannelData(0)), r: b64(buf.getChannelData(1)), plays: audio._debug.samples.plays, failed: [...audio._debug.samples.failed, ...audio._debug.stats.failed] };
};
