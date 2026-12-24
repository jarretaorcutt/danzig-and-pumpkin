// Turns the bar notation in songs.js into timed note events, and names the sample each event needs.

import { noteNumber } from './dsp.js';

const BEATS = 4;
const DRUM_VEL = { x: 1, X: 1.2, o: 0.45 };
const TONAL = ['gtr', 'riff', 'lead', 'twang', 'stab', 'bass', 'organ', 'theremin', 'choir', 'brass', 'mew', 'bell'];

/** One bar string -> [{ at (beats), dur (beats), tok }]. */
function parseBar(str, barStart) {
  const tokens = str.trim().split(/\s+/);
  const step = BEATS / tokens.length;
  const out = [];
  let cur = null;
  tokens.forEach((tok, i) => {
    if (tok === '-') {
      if (cur) cur.dur += step;
      return;
    }
    cur = null;
    if (tok === '.') return;
    cur = { at: barStart + i * step, dur: step, tok };
    out.push(cur);
  });
  return out;
}

function parsePitches(tok) {
  let flags = '';
  const notes = tok.split('+').map((part) => {
    const m = /^([A-G][#b]?-?\d)([m!^*]*)$/.exec(part);
    if (!m) throw new Error(`bad token "${tok}"`);
    flags += m[2];
    return noteNumber(m[1]);
  });
  return { notes, flags };
}

function partEvents(inst, bars, nBars, section, offset) {
  const out = [];
  for (let b = 0; b < nBars; b++) {
    const str = bars[b % bars.length];
    for (const raw of parseBar(str, offset + b * BEATS)) {
      if (inst === 'fx') {
        out.push({ at: raw.at, dur: raw.dur, inst: raw.tok, vel: 1 });
        continue;
      }
      const { notes, flags } = parsePitches(raw.tok);
      const e = { at: raw.at, dur: raw.dur, inst, notes, vel: flags.includes('!') ? 1.18 : 1 };
      if (flags.includes('m')) e.mode = 'mute';
      else if (inst === 'gtr' || inst === 'riff') e.mode = 'ring';
      if (inst === 'choir') e.mode = section.vowel || 'whoa';
      if (flags.includes('^')) e.bend = true;
      if (flags.includes('*')) {
        // Tremolo picking: re-strike every sixteenth for the length of the note.
        const hits = Math.max(1, Math.round(raw.dur / 0.25));
        for (let h = 0; h < hits; h++) {
          out.push({ ...e, at: raw.at + h * 0.25, dur: 0.25, vel: h % 2 ? 0.55 : 0.85, bend: e.bend && h === 0 });
        }
        continue;
      }
      out.push(e);
    }
  }
  return out;
}

/** Bass lines that follow the guitar: 'follow' pumps eighth notes, 'double' copies its rhythm. */
function followBass(guitar, nBars, offset, style) {
  const low = (m) => (m - 12 >= 28 ? m - 12 : m);
  if (style === 'double') {
    return guitar.map((g) => ({ at: g.at, dur: g.dur, inst: 'bass', notes: [low(g.notes[0])], vel: g.vel }));
  }
  const out = [];
  for (let step = 0; step < nBars * 8; step++) {
    const at = offset + step * 0.5;
    const g = guitar.find((e) => at >= e.at - 0.001 && at < e.at + e.dur - 0.001);
    if (!g) continue;
    if (g.dur >= 4 && g.mode === 'ring') {
      if (Math.abs(at - g.at) < 0.001) out.push({ at, dur: 3.5, inst: 'bass', notes: [low(g.notes[0])], vel: 1 });
      continue;
    }
    out.push({ at, dur: 0.5, inst: 'bass', notes: [low(g.notes[0])], vel: step % 2 ? 0.82 : 1 });
  }
  return out;
}

function sectionEvents(sec, offset) {
  const out = [];
  for (const [lane, bars] of Object.entries(sec.drums || {})) {
    for (let b = 0; b < sec.bars; b++) {
      const str = bars[b % bars.length];
      for (let i = 0; i < str.length; i++) {
        const vel = DRUM_VEL[str[i]];
        if (vel) out.push({ at: offset + b * BEATS + (i * BEATS) / str.length, dur: 0.25, inst: 'drum', mode: lane, vel });
      }
    }
  }
  const made = {};
  for (const inst of TONAL) {
    if (inst === 'bass' || !sec[inst]) continue;
    made[inst] = partEvents(inst, sec[inst], sec.bars, sec, offset);
    out.push(...made[inst]);
  }
  if (sec.fx) out.push(...partEvents('fx', sec.fx, sec.bars, sec, offset));
  if (sec.bass === 'follow' || sec.bass === 'double') {
    out.push(...followBass(made.gtr || made.riff || [], sec.bars, offset, sec.bass));
  } else if (sec.bass) {
    out.push(...partEvents('bass', sec.bass, sec.bars, sec, offset));
  }
  return out;
}

function compilePart(song, names) {
  const events = [];
  let beats = 0;
  for (const name of names) {
    const sec = song.sections[name];
    events.push(...sectionEvents(sec, beats));
    beats += sec.bars * BEATS;
  }
  const beat = 60 / song.bpm;
  const swing = (song.swing || 0) * 0.25;
  for (const e of events) {
    // Swing pushes every second sixteenth a little late.
    const q = e.at * 4;
    const odd = Math.abs(q - Math.round(q)) < 1e-6 && Math.round(q) % 2 === 1;
    e.time = (e.at + (odd ? swing : 0)) * beat;
    e.seconds = Math.round(e.dur * beat * 100) / 100;
    e.key = sampleKey(e);
  }
  events.sort((a, b) => a.time - b.time);
  // Palm-muted chugs alternate between two takes so eighth notes do not sound stamped out.
  let chug = 0;
  for (const e of events) {
    if (e.mode === 'mute') {
      e.take = chug++ & 1;
      e.key = sampleKey(e);
    }
  }
  return { events, length: beats * beat };
}

export function sampleKey(e) {
  switch (e.inst) {
    case 'drum': return `drum:${e.mode}`;
    case 'gtr':
    case 'riff': return `${e.inst}:${e.notes[0]}:${e.mode}:${e.take || 0}`;
    case 'twang': return `twang:${e.notes[0]}:${e.bend ? 1 : 0}`;
    case 'bell': return `bell:${e.notes[0]}`;
    case 'stab': return `stab:${e.notes.join('.')}`;
    case 'foghorn':
    case 'wash':
    case 'bling':
    case 'gliss': return e.inst;
    case 'riser': return `riser:${e.seconds}`;
    default: return `${e.inst}:${e.notes.join('.')}:${e.seconds}:${e.mode || ''}:${e.bend ? 1 : 0}`;
  }
}

export function compileSong(song) {
  return { bpm: song.bpm, mix: song.mix, intro: compilePart(song, song.intro), loop: compilePart(song, song.loop) };
}
