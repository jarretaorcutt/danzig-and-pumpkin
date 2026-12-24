// Ear-check by arithmetic: parses every song and lists melody notes that rub against the chord under them.
import { SONGS } from '../src/audio/songs.js';
import { compileSong } from '../src/audio/sequencer.js';

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const MELODY = ['lead', 'choir', 'twang', 'mew', 'theremin', 'brass'];
const HARMONY = ['gtr', 'riff', 'stab', 'organ', 'bass'];
for (const [name, song] of Object.entries(SONGS)) {
  const c = compileSong(song);
  const beat = 60 / song.bpm;
  let checked = 0;
  const rubs = [];
  for (const part of [c.intro, c.loop]) {
    const harm = part.events.filter((e) => HARMONY.includes(e.inst));
    for (const m of part.events.filter((e) => MELODY.includes(e.inst))) {
      const onBeat = Math.abs(m.at - Math.round(m.at)) < 1e-6;
      if (!onBeat || m.dur < 0.75) continue;
      const under = harm.filter((h) => h.at <= m.at + 1e-6 && h.at + h.dur > m.at + 1e-6);
      if (!under.length) continue;
      checked++;
      const pcs = new Set();
      for (const h of under) {
        for (const n of h.notes) pcs.add(n % 12);
        if (h.inst === 'gtr' || h.inst === 'riff') pcs.add((h.notes[0] + 7) % 12);
      }
      const pc = m.notes[m.notes.length - 1] % 12;
      if (!pcs.has(pc) && (pcs.has((pc + 11) % 12) || pcs.has((pc + 1) % 12))) {
        rubs.push(`bar ${Math.floor(m.at / 4) + 1} beat ${(m.at % 4) + 1} ${m.inst} ${NAMES[pc]} over ${[...pcs].map((p) => NAMES[p]).join('')} (${m.dur}b)`);
      }
    }
  }
  console.log(`${name}: ${checked} on-beat melody notes, ${rubs.length} semitone rubs; loop ${(c.loop.length).toFixed(1)}s, intro ${c.intro.length.toFixed(1)}s, beat ${beat.toFixed(3)}s`);
  for (const r of rubs.slice(0, 30)) console.log('   ', r);
}
