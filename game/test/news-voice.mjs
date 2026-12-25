// The reporter's voice against a stand-in for the browser's speech engine: device voices only, never over the ring
// announcer, silent when paused, muted or set to captions.   node test/news-voice.mjs
import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { open } from './harness.mjs';

const entry = 'test/out/news-voice.entry.js';
writeFileSync(entry, `import { createReporter } from '../../src/audio/reporter.js'; window.__make = createReporter;`);
execFileSync('node', ['build.mjs', '--entry', entry, '--out', 'test/out/news-voice.html'], { stdio: 'inherit' });
const t = await open('test/out/news-voice.html', { width: 320, height: 200 });
const r = await t.page.evaluate(() => {
  const said = [];
  let voices = [{ name: 'Cloud Natural', lang: 'en-US', localService: false }, { name: 'eSpeak', lang: 'en-US', localService: true }, { name: 'Anna', lang: 'de-DE', localService: true }];
  const synth = { speaking: false, getVoices: () => voices, speak(u) { said.push(u); this.speaking = true; }, cancel() { said.push('cancel'); this.speaking = false; } };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  window.SpeechSynthesisUtterance = function (text) { this.text = text; };
  const s = { live: true, volume: 0.8, busy: false };
  const v = window.__make({ live: () => s.live, volume: () => s.volume, busy: () => s.busy, duck() {} });
  const out = {};
  out['no device voice: caption only'] = v.say('Hello') === false && !said.length;
  voices.push({ name: 'Daniel', lang: 'en-GB', localService: true });
  out['a device voice speaks'] = v.say('Hello') === true && said[0].voice.name === 'Daniel' && v.talking;
  v.stop();
  out['stops at once'] = said.at(-1) === 'cancel' && !v.talking;
  s.busy = true; out['waits for the announcer'] = v.say('Hello') === false; s.busy = false;
  s.live = false; out['silent when paused'] = v.say('Hello') === false; s.live = true;
  s.volume = 0; out['silent at volume 0'] = v.say('Hello') === false; s.volume = 0.8;
  v.say('Bye'); said.at(-1).onend(); out['knows when it is done'] = !v.talking;
  return out;
});
for (const [k, ok] of Object.entries(r)) console.log(ok ? 'ok  ' : 'FAIL', k);
console.log('errors:', t.errors.length ? t.errors : 'none');
await t.close();
process.exit(Object.values(r).every(Boolean) && !t.errors.length ? 0 : 1);
