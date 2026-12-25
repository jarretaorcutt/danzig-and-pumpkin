// The soundtrack. Six pieces were written for this game; the North Pole one is a punk
// medley of traditional, public-domain carols, arranged here.
//
// Notation: one string per bar, split on spaces. The number of tokens sets the grid for that bar
// (8 tokens = eighth notes, 16 = sixteenths). "-" holds the previous note, "." is a rest, "+" stacks a chord.
// Note flags: m palm mute, ! accent, ^ bend into the note, * tremolo pick.
// Drum lanes are 16 characters per bar: x hit, X accent, o ghost. Lanes repeat if shorter than the section.
// Lanes: k kick, s snare, x rim, h hat, o open hat, r ride, c crash, t/m/l toms, p clap, w cowbell, q shaker,
// T timpani.

import { tahoe } from './song-tahoe.js';
import { mountrose } from './song-mountrose.js';

const rep = (n, ...bars) => Array.from({ length: n * bars.length }, (_, i) => bars[i % bars.length]);
const crash1 = (n) => ['X...............', ...rep(n - 1, '................')];

// ---------------------------------------------------------------- TITLE: "Nine Lives After Midnight"
// Horror punk in E minor, 176 bpm. Verse, gang-vocal chorus, half-time crypt bridge.

const punkBeat = { k: 'x.....x.x.x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' };
const punkRush = { k: 'x...x...x...x...', s: '..x...x...x...x.', r: 'x.x.x.x.x.x.x.x.' };

const titleVerseGtr = [
  'E2! E2m E2m E2m E2! E2m G2 -',
  'E2! E2m E2m E2m E2! E2m A#2 -',
  'C3! C3m C3m C3m C3! C3m B2 -',
  'B2! B2m B2m B2m D3 - B2 -',
  'E2! E2m E2m E2m E2! E2m G2 -',
  'E2! E2m E2m E2m E2! E2m A#2 -',
  'C3! - - C3m D3! - - D3m',
  'B2! - - - A#2 - B2 -',
];
const titleVerseDrums = {
  k: rep(3, punkBeat.k, punkBeat.k, punkBeat.k, 'x.....x.x...x.x.').slice(0, 7).concat('x...x...x...x...'),
  s: rep(3, punkBeat.s, punkBeat.s, punkBeat.s, '....x.......x.xx').slice(0, 7).concat('....x...xxxxxxXX'),
  h: rep(7, punkBeat.h).concat('x.x.x.x.........'),
  c: crash1(8),
};
const titleChorusGtr = [
  'E3 - E3 E3 E3 - E3 E3',
  'C3 - C3 C3 C3 - C3 C3',
  'G2 - G2 G2 G2 - G2 G2',
  'D3 - D3 D3 D3 - D3 -',
  'E3 - E3 E3 E3 - E3 E3',
  'C3 - C3 C3 C3 - C3 C3',
  'A2 - A2 A2 A2 - A2 A2',
  'B2 - B2 B2 B2! - - -',
];
const titleWhoa = [
  'G4 - - - A4 - B4 -',
  'C5 - - - - - G4 -',
  'B4 - - - A4 - G4 -',
  'A4 - - - - - . .',
  'G4 - - - A4 - B4 -',
  'E5 - - - - - C5 -',
  'C5 - B4 - A4 - C5 -',
  'B4 - - - D#5 - - -',
];
const titleHook = [
  'E5 . B4 . E5 . G5 F#5',
  'E5 . C5 . E5 . G5 E5',
  'D5 . B4 . D5 . G5 D5',
  'D5 - F#5 - A5 - F#5 -',
  'E5 . B4 . E5 . G5 F#5',
  'E5 . C5 . G5 - E5 -',
  'A5 - E5 - C5 - E5 -',
  'F#5 - - - D#5 - F#5 -',
];
const titleChorusDrums = {
  k: rep(7, punkRush.k).concat('x...x...x.......'),
  s: rep(7, punkRush.s).concat('..x...x.x.xxxxXX'),
  r: rep(7, punkRush.r).concat('x.x.x.x.........'),
  c: ['X...............', '................', '................', '................', 'X...............'],
};

const title = {
  bpm: 176,
  mix: {
    drums: { gain: 0.7, send: 0.07 }, gtr: { gain: 0.86, send: 0.06 }, bass: { gain: 0.68 },
    choir: { gain: 0.85, send: 0.3 }, lead: { gain: 0.72, pan: 0.18, send: 0.24, delay: 0.17 },
    theremin: { gain: 0.6, pan: -0.15, send: 0.5 }, organ: { gain: 0.3, send: 0.35 }, fx: { gain: 0.4, send: 0.5 },
  },
  intro: ['count'],
  loop: ['verse', 'verse2', 'chorus', 'verse2', 'chorus2', 'crypt'],
  sections: {
    count: {
      bars: 4,
      drums: {
        k: ['X...............', 'x...............', 'x...x...x...x...', 'x...x...x...x...'],
        l: ['................', '........x...x.x.', 'x.x.x.x.x.x.x.x.', '........xxxx....'],
        s: ['................', '................', '................', '........x.xxXXXX'],
        c: ['X...............'],
      },
      gtr: ['E2 - - - - - - -', 'F2 - - - - - - -', 'E2m E2m E2m E2m E2m E2m E2m E2m', 'E2m E2m E2m E2m F2 - F#2 G2'],
      organ: ['E4+G4+A#4 - - - - - - -', 'F4+A4+B4 - - - - - - -', '.', '.'],
      theremin: ['B4 - - - - - - -', 'C5 - - - B4 - - -', 'E5 - - - - - - -', '.'],
      bass: 'follow',
    },
    verse: { bars: 8, drums: titleVerseDrums, gtr: titleVerseGtr, bass: 'follow' },
    verse2: {
      bars: 8, drums: titleVerseDrums, gtr: titleVerseGtr, bass: 'follow',
      lead: [
        '. . . . . . E5 F5',
        'E5 - - - . . A#4 -',
        'C5 - - - E5 - D#5 -',
        'B4 - - - - - . .',
        '. . . . . . G5 F#5',
        'E5 - - - . . A#4 -',
        'C5 - - - D5 - - -',
        'D#5 - - - - - - -',
      ],
    },
    chorus: { bars: 8, drums: titleChorusDrums, gtr: titleChorusGtr, bass: 'follow', choir: titleWhoa },
    chorus2: { bars: 8, drums: titleChorusDrums, gtr: titleChorusGtr, bass: 'follow', choir: titleWhoa, lead: titleHook },
    crypt: {
      bars: 8,
      drums: {
        k: ['x.........x.....', 'x.........x.....', 'x.........x.....', 'x.........x.x...', 'x.......x.......', 'x.......x.......', 'x...x...x...x...', 'x...x...x...x...'],
        s: ['........X.......', '........X.......', '........X.......', '........X.......', '....x.......x...', '....x.......x...', 'x.x.x.x.x.x.x.x.', 'xxxxxxxxXXXXXXXX'],
        l: ['..............x.', '............x.x.', '..............x.', '............xxxx'],
        r: ['x...x...x...x...'],
        c: ['X...............', '................', '................', '................'],
      },
      gtr: [
        'E2 - - - - - - -',
        'F2 - - - - - E2m E2m',
        'E2 - - - - - - -',
        'A#2 - - - A2 - G2 F#2',
        'E2m E2m E2m E2m F2m F2m F2m F2m',
        'G2m G2m G2m G2m A2m A2m A2m A2m',
        'A#2m A#2m A#2m A#2m A#2m A#2m A#2m A#2m',
        'B2 - - - B2 B2 B2 B2',
      ],
      bass: 'follow',
      theremin: [
        'E5 - - - - - G5 -',
        'F5 - - - - - E5 -',
        'B5 - - - - - A#5 -',
        'A#5 - - - G5 - F#5 -',
        'G5 - - - - - - -',
        'A5 - - - - - - -',
        'A#5 - - - - - - -',
        'B5 - - - - - - -',
      ],
      organ: ['E4+G4+B4 - - - - - - -', 'F4+A4+C5 - - - - - - -', 'E4+G4+B4 - - - - - - -', 'E4+G4+A#4 - - - - - - -'],
    },
  },
};

// ---------------------------------------------------------------- BOSS: "The Thing That Eats The Rug"
// Faster, meaner horror punk in D with a flat second and a siren of a tritone.

const bossA = [
  'D2! D2m D2m D2! D2m D2m D#2! D2m',
  'D2! D2m D2m D2! D2m D2m G#2 -',
  'D2! D2m D2m D2! D2m D2m D#2! D2m',
  'F2! - F2m - D#2! - - -',
  'D2! D2m D2m D2! D2m D2m D#2! D2m',
  'D2! D2m D2m D2! D2m D2m G#2 -',
  'A#2! A#2m A#2m A#2! A2! A2m A2m A2!',
  'G#2! - - - A2! - - -',
];
const bossDrumsA = {
  k: ['x.x...x.x.x...x.', 'x.x...x.x.x...x.', 'x.x...x.x.x...x.', 'x.....x.x.x.x.xx'],
  s: ['....x.......x...', '....x.......x...', '....x.......x...', '....x.......xxxx'],
  h: ['x.x.x.x.x.x.x.x.'],
  c: ['X...............', '................', '................', '................'],
};
const bossChorusGtr = [
  'D3 - D3 D3 D3 - D3 D3',
  'A#2 - A#2 A#2 A#2 - A#2 A#2',
  'C3 - C3 C3 C3 - C3 C3',
  'A2 - A2 A2 A2! - A2 -',
  'D3 - D3 D3 D3 - D3 D3',
  'A#2 - A#2 A#2 A#2 - A#2 A#2',
  'C3 - C3 C3 C3 - C3 C3',
  'A2 - - - A2 A2 C#3 -',
];
const bossChant = [
  'F4 - - - - - A4 -',
  'A#4 - - - C5 - F4 -',
  'G4 - - - - - E4 -',
  'E4 - - - C#4 - - -',
  'F4 - - - - - A4 -',
  'D5 - - - - - A#4 -',
  'C5 - - - A#4 - G4 -',
  'A4 - - - - - . .',
];
const bossHook = [
  'A5 - F5 - D5 - F5 -',
  'A#5 - F5 - D5 - F5 -',
  'G5 - E5 - C5 - E5 -',
  'E5 - C#5 - A4 - C#5 -',
  'A5 - F5 - D5 - A5 -',
  'A#5 - - - D6 - A#5 -',
  'C6 - - - G5 - E5 -',
  'A5 - G5 - E5 - C#5 -',
];
const bossDrumsB = {
  k: rep(7, punkRush.k).concat('x.x.x.x.x.x.x.x.'),
  s: rep(7, punkRush.s).concat('..x...x.xxxxXXXX'),
  r: ['x.x.x.x.x.x.x.x.'],
  c: ['X...............', '................', '................', '................'],
};

const boss = {
  bpm: 188,
  mix: {
    drums: { gain: 0.68, send: 0.07 }, gtr: { gain: 0.86, send: 0.06 }, bass: { gain: 0.68 },
    choir: { gain: 0.78, send: 0.3 }, lead: { gain: 0.64, pan: -0.15, send: 0.22, delay: 0.16 },
    theremin: { gain: 0.56, pan: 0.15, send: 0.5 }, organ: { gain: 0.34, send: 0.35 }, fx: { gain: 0.4, send: 0.35 },
  },
  intro: ['alarm'],
  loop: ['a', 'b', 'a2', 'pit', 'b2'],
  sections: {
    alarm: {
      bars: 2,
      drums: { k: ['x.......x.......', 'x...x...x...x...'], l: ['x.x.x.x.x.x.x.x.', '................'], s: ['................', 'xxxxxxxxXXXXXXXX'], c: ['X...............'] },
      gtr: ['D2 - - - - - - -', 'G#2 - - - - - - -'],
      organ: ['D5 - G#4 - D5 - G#4 -', 'D5 - G#4 - D5 G#4 D5 G#4'],
      bass: 'follow',
    },
    a: {
      bars: 8, drums: bossDrumsA, gtr: bossA, bass: 'follow',
      organ: ['D4+F4+A4 . . . . . . .', '.', 'D#4+G4+A#4 . . . . . . .', '.'],
    },
    a2: {
      bars: 8, drums: bossDrumsA, gtr: bossA, bass: 'follow',
      lead: [
        'D5 F5 A5 F5 D5 F5 G#5 F5',
        'D5 F5 A5 F5 G#5 - - -',
        'D5 F5 A5 F5 D5 F5 A#5 F5',
        'C6 - - - A#5 - - -',
        'D5 F5 A5 F5 D5 F5 G#5 F5',
        'D5 F5 A5 F5 G#5 - - -',
        'A#5 - - - A5 - - -',
        'G#5 - - - A5 - - -',
      ],
    },
    b: { bars: 8, drums: bossDrumsB, gtr: bossChorusGtr, bass: 'follow', choir: bossChant, vowel: 'oh' },
    b2: { bars: 8, drums: bossDrumsB, gtr: bossChorusGtr, bass: 'follow', choir: bossChant, vowel: 'oh', lead: bossHook },
    pit: {
      bars: 8,
      drums: {
        k: ['x.....xx..x.....', 'x.....xx..x.....', 'x.....xx..x.....', 'x.....xx..x.x.x.'],
        s: ['........X.......', '........X.......', '........X.......', '........X.....xx'],
        w: ['x...x...x...x...'],
        l: ['................', '..............xx'],
        c: ['X...............', '................', '................', '................'],
      },
      gtr: [
        'D2 - - - D2m D2m . . D2 . D2m . D#2 - - .',
        'D2 - - - D2m D2m . . G#2 - - - A2 - - -',
        'D2 - - - D2m D2m . . D2 . D2m . D#2 - - .',
        'F2 - - - E2 - - - D#2 - - - D2m D2m D2m D2m',
      ],
      bass: 'follow',
      theremin: [
        'D5 - - - - - - -', 'D#5 - - - - - - -', 'A5 - - - - - G#5 -', 'G5 - - - F5 - E5 -',
        'D5 - - - F5 - - -', 'G#5 - - - - - - -', 'A5 - - - A#5 - - -', 'D6 - - - C#6 - - -',
      ],
      fx: ['.', '.', '.', '.', '.', '.', '.', 'riser - - - - - - -'],
    },
  },
};

// ---------------------------------------------------------------- SELECT: "Alley Strut"
// Swung A dorian groove with a meowing synth hook.

const Am7 = 'C4+E4+G4';
const D9 = 'C4+E4+F#4';
const stabs = (chord) => `. . ${chord} . . . ${chord} . . . . ${chord} . . ${chord} .`;
const grooveDrums = {
  k: ['x.....x...x.....', 'x.....x...x..x..'],
  s: ['....x.......x...', '....x..o....x..o'],
  h: ['x.x.x.x.x.x.x...'],
  o: ['..............x.'],
  q: ['.o.o.o.o.o.o.o.o'],
};
const grooveBass = [
  'A1 - . A1 . . G2 . A1 . C2 . D2 . D#2 .',
  'D2 . . D3 . . C3 . D2 . F#2 . E2 . G2 .',
  'A1 - . A1 . . G2 . A2 . E2 . G2 . A2 .',
  'D2 . . D3 . . C3 . A2 . G2 . E2 . G2 G#2',
];

const select = {
  bpm: 104,
  swing: 0.16,
  mix: {
    drums: { gain: 0.7, send: 0.08 }, bass: { gain: 0.8 }, stab: { gain: 1.1, pan: -0.3, send: 0.18 },
    organ: { gain: 0.26, pan: 0.2, send: 0.3 }, mew: { gain: 0.72, pan: 0.15, send: 0.25, delay: 0.29 },
  },
  intro: [],
  loop: ['a', 'a2', 'b', 'a2'],
  sections: {
    a: {
      bars: 8, drums: grooveDrums, bass: grooveBass,
      stab: [stabs(Am7), stabs(D9)],
      organ: ['A3+C4+E4+G4 - - - - - - -', 'D3+F#4+C4+E4 - - - - - - -'],
    },
    a2: {
      bars: 8, drums: grooveDrums, bass: grooveBass,
      stab: [stabs(Am7), stabs(D9)],
      organ: ['A3+C4+E4+G4 - - - - - - -', 'D3+F#4+C4+E4 - - - - - - -'],
      mew: [
        '. . . . E5 - D5 C5 - . A4 . . . . .',
        '. . . . D5 - C5 A4 - . F#4 - G4 - . .',
        '. . . . E5 - G5 E5 - . D5 . C5 - . .',
        'A4 - - - . . . . . . E4 . G4 . A4 .',
      ],
    },
    b: {
      bars: 8,
      drums: {
        k: ['x.....x...x.....', 'x.....x...x..x..'],
        s: ['....x.......x...'],
        r: ['x.x.x.x.x.x.x.x.'],
        p: ['....x.......x...'],
        c: ['X...............', '................', '................', '................'],
        m: ['................', '................', '................', '................', '................', '................', '................', '..........x.x.xx'],
      },
      bass: [
        'F2 - . F2 . . A2 . C3 . A2 . F2 . E2 .',
        'G2 - . G2 . . B2 . D3 . B2 . G2 . F#2 .',
        'E2 - . E2 . . G2 . B2 . G2 . E2 . G2 .',
        'A2 - . A2 . . C3 . E3 . C3 . A2 . G2 .',
        'F2 - . F2 . . A2 . C3 . A2 . F2 . E2 .',
        'G2 - . G2 . . B2 . D3 . B2 . G2 . F2 .',
        'E2 - . E2 . . G#2 . B2 . D3 . B2 . G#2 .',
        'E2 . E2 . G#2 . B2 . D3 - . . B2 . G#2 .',
      ],
      stab: ['A3+C4+E4', 'B3+D4+G4', 'G3+B3+D4', 'A3+C4+E4', 'A3+C4+E4', 'B3+D4+G4', 'G#3+B3+D4', 'G#3+B3+D4'].map(stabs),
      organ: ['F3+A3+C4+E4 - - - - - - -', 'G3+B3+D4+F4 - - - - - - -', 'E3+G3+B3+D4 - - - - - - -', 'A3+C4+E4+G4 - - - - - - -',
        'F3+A3+C4+E4 - - - - - - -', 'G3+B3+D4+F4 - - - - - - -', 'E3+G#3+B3+D4 - - - - - - -', 'E3+G#3+B3+D4 - - - - - - -'],
      mew: [
        'A4 - - - - - C5 - E5 - - - - - D5 -',
        'D5 - - - B4 - - - G4 - - - - - . .',
        'G4 - - - - - B4 - D5 - - - - - E5 -',
        'C5 - - - - - - - . . . . E5 - G5 -',
        'A5 - - - G5 - E5 - C5 - - - - - E5 -',
        'D5 - - - - - G5 - F5 - - - D5 - - -',
        'E5 - - - G#4 - B4 - D5 - - - C5 - B4 -',
        'G#4 - - - - - - - . . . . E4 F#4 G#4 .',
      ],
    },
  },
};

// ---------------------------------------------------------------- RENO: "Virginia Street Swagger"
// Neon desert rock in E: a fat bent riff, a twanging chorus and a tumbleweed break.

const renoRiff = [
  'E2! - . E2m . G2 . A2 - . A#2 . A2 . G2 .',
  'E2! - . E2m . D2 . E2 - . . . G2 - A2 -',
  'E2! - . E2m . G2 . A2 - . A#2 . A2 . G2 .',
  'E2! - . E2m . G2 . A2 - - - B2 - D3 -',
];
const renoDrums = {
  k: ['x......x.xx.....', 'x......x..x...x.'],
  s: ['....x.......x...', '....x.......x..o'],
  h: ['x.x.x.x.x.x.x.x.'],
  w: ['x...x...x...x...'],
  c: ['X...............', '................', '................', '................'],
};
const push = (n) => `${n} - - ${n} - - ${n} - ${n}m ${n}m ${n} - - ${n} - .`;

const reno = {
  bpm: 118,
  swing: 0.1,
  mix: {
    drums: { gain: 0.72, send: 0.09 }, riff: { gain: 0.78, send: 0.07 }, gtr: { gain: 0.7, send: 0.08 },
    bass: { gain: 0.75 }, twang: { gain: 1.35, pan: 0.12, send: 0.34, delay: 0.127 },
    organ: { gain: 0.24, pan: -0.25, send: 0.3 }, fx: { gain: 0.26, pan: 0.3, send: 0.3 },
  },
  intro: ['ride'],
  loop: ['riff', 'chorus', 'riff2', 'dust', 'chorus'],
  sections: {
    ride: {
      bars: 2,
      drums: { k: ['x.......x.......', 'x......x.xx.....'], w: ['x...x...x...x...'], s: ['................', '............x.xx'] },
      riff: ['E2 - - - - - - - - - - - - - - -', 'E2m . E2m . E2m . E2m . G2 - A2 - A#2 - B2 -'],
      fx: ['bling', '.'],
    },
    riff: { bars: 8, drums: renoDrums, riff: renoRiff, bass: 'double' },
    riff2: {
      bars: 8, drums: renoDrums, riff: renoRiff, bass: 'double',
      twang: [
        '. . . . . . . . E4^ - - - D4 - B3 -',
        'E4 - - - - - - - . . . . . . . .',
        '. . . . . . . . G4^ - - - A4 - A#4 A4',
        'G4 - E4 - - - - - . . . . . . . .',
        '. . . . . . . . B4^ - - - A4 - G4 -',
        'E4 - - - - - - - . . . . D4 - E4 -',
        '. . . . . . . . E5^ - - - D5 - B4 -',
        'A4 - A#4 - B4 - - - - - - - . . . .',
      ],
      fx: ['.', '.', '.', 'bling', '.', '.', '.', '.'],
    },
    chorus: {
      bars: 8,
      drums: {
        k: ['x..x..x.x..x..x.'],
        s: ['....x.......x...'],
        o: ['x...x...x...x...'],
        p: ['............x...'],
        c: ['X...............', '................'],
      },
      gtr: ['G2', 'D3', 'A2', 'E2', 'G2', 'D3', 'A2', 'B2'].map(push),
      bass: 'double',
      organ: ['G3+B3+D4 - - - - - - -', 'D3+F#4+A3+D4 - - - - - - -', 'A3+C#4+E4 - - - - - - -', 'E3+G#3+B3+E4 - - - - - - -',
        'G3+B3+D4 - - - - - - -', 'D3+F#4+A3+D4 - - - - - - -', 'A3+C#4+E4 - - - - - - -', 'B3+D#4+F#4 - - - - - - -'],
      twang: [
        'B4 - - - D5 - - - E5^ - - - D5 - B4 -',
        'A4 - - - - - - - . . F#4 - A4 - D5 -',
        'C#5^ - - - - - E5 - C#5 - - - A4 - - -',
        'B4 - - - - - - - - - - - . . . .',
        'D5 - - - G5 - - - F#5 - E5 - D5 - B4 -',
        'A4 - - - D5 - - - F#5^ - - - - - - -',
        'E5 - C#5 - A4 - C#5 - E5 - - - A5^ - - -',
        'F#5 - - - D#5 - - - B4 - - - - - - -',
      ],
    },
    dust: {
      bars: 8,
      drums: {
        k: ['x.........x.....'],
        x: ['....x.......x...'],
        q: ['x.xxx.xxx.xxx.xx'],
        l: ['................', '................', '................', '..............x.', '................', '................', '................', '........x.x.xxxx'],
      },
      bass: [
        'E2 - - - . . E2 - B1 - - - . . D2 -',
        'E2 - - - . . E2 - B1 - - - . . D2 -',
        'C2 - - - . . C2 - G2 - - - . . C2 -',
        'B1 - - - . . B1 - F#2 - - - D#2 - B1 -',
      ],
      stab: ['. . . . E3+G3+B3 . . . . . . . E3+G3+B3 . . .', '. . . . E3+G3+B3 . . . . . . . E3+G3+B3 . . .',
        '. . . . E3+G3+C4 . . . . . . . E3+G3+C4 . . .', '. . . . D#3+F#3+B3 . . . . . . . D#3+F#3+B3 . . .'],
      twang: [
        'E4* - - - - - - - B4* - - - - - - -',
        'C5 - - - B4 - A4 - G4 - - - - - E4 -',
        'G4* - - - - - - - C5 - - - E5 - - -',
        'D#5 - - - - - - - B4 - - - - - - -',
        'E5* - - - - - G5 - F#5 - - - E5 - D5 -',
        'E5 - - - B4 - - - - - - - . . . .',
        'C5 - - - E5 - - - G5 - - - F#5 - E5 -',
        'F#5* - - - - - D#5 - B4 - - - . . . .',
      ],
    },
  },
};

// ---------------------------------------------------------------- SAN FRANCISCO: "Fog Over The Gate"
// Surf rock in B minor: foghorn, spring-drenched tremolo picking and tom rolls.

const surfDrums = {
  k: ['x.......x.x.....', 'x.......x.x...x.'],
  s: ['....x.......x.x.', '....x.......x...'],
  r: ['x.x.x.x.x.x.x.x.'],
  t: ['................', '................', '................', '............xx..'],
  m: ['................', '................', '................', '..............xx'],
  c: ['X...............', '................', '................', '................', '................', '................', '................', '................'],
};
const chop = (chord) => `. ${chord} . ${chord} . ${chord} . ${chord}`;
const Bm = 'B3+D4+F#4';
const Gch = 'B3+D4+G4';
const Fs = 'A#3+C#4+F#4';
const Dch = 'A3+D4+F#4';
const Ach = 'A3+C#4+E4';
const Em = 'B3+E4+G4';

const sanfrancisco = {
  bpm: 156,
  mix: {
    drums: { gain: 0.7, send: 0.16 }, twang: { gain: 1.05, send: 0.55, delay: 0.19 },
    stab: { gain: 0.75, pan: -0.35, send: 0.4 }, bass: { gain: 0.62 }, fx: { gain: 0.45, send: 0.6 },
    organ: { gain: 0.2, pan: 0.3, send: 0.45 },
  },
  intro: ['fog'],
  loop: ['wave', 'lift', 'wave', 'pier', 'lift'],
  sections: {
    fog: {
      bars: 4,
      drums: {
        r: ['................', '................', 'x...x...x...x...', 'x...x...x...x...'],
        t: ['................', '................', '................', 'x.x.xxxx........'],
        m: ['................', '................', '................', '........xxxx....'],
        l: ['................', '................', '................', '............XXXX'],
      },
      fx: ['foghorn - - - - - - -', 'wash - - - - - - -', 'foghorn - - - - - - -', 'gliss - - - - - - -'],
    },
    wave: {
      bars: 8, drums: surfDrums,
      twang: [
        'F#4* - - - - - E4 F#4',
        'D4* - - - B3 - C#4 D4',
        'G4* - - - - - F#4 G4',
        'F#4* - - - A#3 - C#4 -',
        'B4* - - - - - A4 B4',
        'F#4* - - - D4 - E4 F#4',
        'G4* - - - A#4* - - -',
        'B4 - - - - - . .',
      ],
      stab: [chop(Bm), chop(Bm), chop(Gch), chop(Fs), chop(Bm), chop(Bm), `. ${Em} . ${Em} . ${Fs} . ${Fs}`, chop(Bm)],
      bass: [
        'B1 - F#2 - B2 - F#2 -', 'B1 - F#2 - B2 - A2 F#2', 'G1 - D2 - G2 - D2 -', 'F#2 - C#2 - F#2 - E2 C#2',
        'B1 - F#2 - B2 - F#2 -', 'B1 - F#2 - B2 - A2 F#2', 'E2 - B2 - F#2 - C#2 -', 'B1 - - - B1 A1 B1 -',
      ],
    },
    lift: {
      bars: 8, drums: { ...surfDrums, o: ['..............x.'] },
      twang: [
        'A4 - F#4 - D4 F#4 A4 -',
        'E5* - - - C#5 - A4 -',
        'G4 - B4 - E5 - D5 B4',
        'D5* - - - - - B4 -',
        'A4 - D5 - F#5 - E5 D5',
        'C#5* - - - E5 - C#5 -',
        'B4 - G4 - A#4 - C#5 -',
        'F#4* - - - - - - -',
      ],
      stab: [chop(Dch), chop(Ach), chop(Em), chop(Bm), chop(Dch), chop(Ach), `. ${Gch} . ${Gch} . ${Fs} . ${Fs}`, chop(Fs)],
      bass: [
        'D2 - F#2 - A2 - F#2 -', 'A1 - C#2 - E2 - C#2 -', 'E2 - G2 - B2 - G2 -', 'B1 - D2 - F#2 - D2 -',
        'D2 - F#2 - A2 - F#2 -', 'A1 - C#2 - E2 - G2 -', 'G2 - - - F#2 - - -', 'F#2 F#2 E2 E2 D2 D2 C#2 C#2',
      ],
      organ: ['D4+F#4+A4 - - - - - - -', 'C#4+E4+A4 - - - - - - -', 'B3+E4+G4 - - - - - - -', 'B3+D4+F#4 - - - - - - -',
        'D4+F#4+A4 - - - - - - -', 'C#4+E4+A4 - - - - - - -', 'B3+D4+G4 - - - A#3+C#4+F#4 - - -', 'A#3+C#4+F#4 - - - - - - -'],
    },
    pier: {
      bars: 8,
      drums: {
        k: ['x...x...x...x...'],
        s: ['............x...', '............x...', '............x...', '........x.x.x.xx'],
        l: ['x.xxx.x.x.xxx.x.'],
        t: ['................', '..............xx'],
        c: ['X...............', '................', '................', '................'],
      },
      twang: [
        'B2 . B2 D3 . C#3 B2 A2',
        'B2 . B2 D3 . E3 F3 F#3',
        'B2 . B2 D3 . C#3 B2 A2',
        'F#3 - F3 E3 D3 - C#3 -',
        'B3 . B3 D4 . C#4 B3 A3',
        'B3 . B3 D4 . E4 F4 F#4',
        'G4* - - - F#4* - - -',
        'F#4* - - - . . . .',
      ],
      bass: ['B1 B1 . B1 . B1 B1 A1', 'B1 B1 . B1 . E2 F2 F#2', 'B1 B1 . B1 . B1 B1 A1', 'F#2 - F2 E2 D2 - C#2 -'],
      fx: ['.', '.', '.', '.', '.', '.', '.', 'gliss - - - - - - -'],
    },
  },
};

// ---------------------------------------------------------------- VICTORY: "Good Boy, Best Cat"
// A four-bar brass fanfare that rolls straight into a happy D major party loop.

const partyDrums = {
  k: ['x.....x.x.......'],
  s: ['....x.......x...'],
  p: ['....x.......x...'],
  h: ['x.x.x.x.x.x.x.x.'],
  q: ['.o.o.o.o.o.o.o.o'],
};
const partyStab = (chord) => `. . ${chord} . . . ${chord} . . . ${chord} . . . ${chord} .`;

const victory = {
  bpm: 126,
  mix: {
    drums: { gain: 0.68, send: 0.12 }, bass: { gain: 0.72 }, brass: { gain: 0.52, send: 0.34 },
    stab: { gain: 0.85, pan: -0.3, send: 0.22 }, mew: { gain: 0.7, pan: 0.2, send: 0.26, delay: 0.238 },
    choir: { gain: 0.52, send: 0.36 }, organ: { gain: 0.24, pan: 0.25, send: 0.3 },
  },
  intro: ['fanfare'],
  loop: ['party', 'sing'],
  sections: {
    fanfare: {
      bars: 4,
      drums: {
        T: ['X.....x.x.......', '............x.x.', 'x.......x.......', 'x.........xxxxxx'],
        s: ['................', '............xxxx', '................', '........ooooxxxx'],
        c: ['X...............', '................', 'X...............', '................'],
        k: ['x.......x.......'],
      },
      brass: [
        'D4+F#4 - - F#4+A4 - - A4+D5 - F#4+D5 - - - - - . .',
        'A4+C#5 - - G4+B4 - - A4+C#5 - C#5+E5 - - - - - . .',
        'B4+D5 - C#5+E5 - D5+F#5 - - - E5+G5 - - - C#5+E5 - A4+C#5 -',
        'D4+F#4+A4+D5 - - - - - - - - - - - . . . .',
      ],
      bass: ['D2 - - - - - - -', 'A1 - - - - - - -', 'G1 - - - A1 - - -', 'D2 - - - - - . .'],
    },
    party: {
      bars: 8, drums: partyDrums,
      bass: [
        'D2 . D3 . D2 . D3 . D2 . A2 . D3 . A2 .',
        'A1 . A2 . A1 . A2 . A1 . E2 . A2 . E2 .',
        'B1 . B2 . B1 . B2 . B1 . F#2 . B2 . F#2 .',
        'G1 . G2 . G1 . G2 . A1 . A2 . A1 . C#2 .',
        'D2 . D3 . D2 . D3 . D2 . A2 . D3 . A2 .',
        'A1 . A2 . A1 . A2 . A1 . E2 . A2 . E2 .',
        'G1 . G2 . G1 . G2 . G1 . D2 . G2 . D2 .',
        'A1 . A2 . A1 . A2 . A1 . E2 . G2 . C#3 .',
      ],
      stab: ['A3+D4+F#4', 'A3+C#4+E4', 'B3+D4+F#4', 'B3+D4+G4', 'A3+D4+F#4', 'A3+C#4+E4', 'B3+D4+G4', 'A3+C#4+E4'].map(partyStab),
      mew: [
        'F#4 . A4 . D5 - A4 . B4 - A4 - F#4 - . .',
        'E4 . A4 . C#5 - A4 . B4 - C#5 - E5 - . .',
        'D5 - - . B4 - . . F#4 - B4 - D5 - . .',
        'B4 - - . G4 - . . C#5 - E5 - C#5 - . .',
        'F#5 . E5 . D5 - A4 . B4 - D5 - F#5 - . .',
        'E5 . C#5 . A4 - . . C#5 - E5 - A5 - . .',
        'G5 - F#5 - E5 - D5 - B4 - - - G4 - B4 -',
        'A4 - - - C#5 - - - E5 - - - . . . .',
      ],
    },
    sing: {
      bars: 8, drums: { ...partyDrums, r: ['x.x.x.x.x.x.x.x.'], h: ['................'], c: ['X...............', '................', '................', '................'] },
      bass: [
        'G1 . G2 . G1 . G2 . G1 . D2 . G2 . D2 .',
        'A1 . A2 . A1 . A2 . A1 . E2 . A2 . E2 .',
        'D2 . D3 . D2 . D3 . D2 . A2 . D3 . A2 .',
        'B1 . B2 . B1 . B2 . B1 . F#2 . B2 . F#2 .',
        'G1 . G2 . G1 . G2 . G1 . D2 . G2 . D2 .',
        'A1 . A2 . A1 . A2 . A1 . E2 . A2 . E2 .',
        'D2 . D3 . D2 . D3 . D2 . A2 . D3 . A2 .',
        'D2 . D3 . D2 . D3 . D2 . F#2 . A2 . C#3 .',
      ],
      stab: ['B3+D4+G4', 'A3+C#4+E4', 'A3+D4+F#4', 'B3+D4+F#4', 'B3+D4+G4', 'A3+C#4+E4', 'A3+D4+F#4', 'A3+D4+F#4'].map(partyStab),
      organ: ['G3+B3+D4 - - - - - - -', 'A3+C#4+E4 - - - - - - -', 'F#3+A3+D4 - - - - - - -', 'F#3+B3+D4 - - - - - - -'],
      choir: [
        'B4 - - - D5 - - -',
        'C#5 - - - E5 - - -',
        'F#5 - - - - - E5 D5',
        'D5 - - - - - . .',
        'B4 - - - D5 - G5 -',
        'E5 - - - C#5 - E5 -',
        'D5 - - - - - - -',
        '. . . . . . . .',
      ],
      vowel: 'whoa',
    },
  },
};

// ---------------------------------------------------------------- NORTH POLE: "Silent Night, Violent Fight"
// Three old carols at punk speed: God Rest Ye Merry, Gentlemen (traditional, E minor), Jingle Bells
// (J. Pierpont, 1857, G major) and Deck the Halls (traditional Welsh, G major).

const chug = (n, turn = n) => `${n}! ${n}m ${n}m ${n}m ${turn}! ${turn}m ${turn}m ${turn}m`;
const ringOut = (n, turn = n) => `${n} - ${n} ${n} ${turn} - ${turn} ${turn}`;
const sleighBeat = { k: 'x.....x.x.x.....', s: '....x.......x...', q: 'x.x.x.x.x.x.x.x.', h: 'x...x...x...x...' };
const sleighRush = { k: 'x...x...x...x...', s: '..x...x...x...x.', q: 'x.x.x.x.x.x.x.x.', r: 'x...x...x...x...' };
const drumsFor = (beat, bars, fill = 'x.x.x.x.xxxxXXXX') => ({
  ...beat, s: rep(bars - 1, beat.s).concat(fill), c: crash1(8),
});
const merryTune = [
  'E4 - B4 - B4 - A4 -', 'G4 - F#4 - E4 - D4 -', 'E4 - F#4 - G4 - A4 -', 'B4 - - - - - E4 -',
  'E4 - B4 - B4 - A4 -', 'G4 - F#4 - E4 - D4 -', 'E4 - F#4 - G4 - A4 -', 'B4 - - - - - B4 -',
  'C5 - A4 - B4 - C5 -', 'D5 - E5 - B4 - A4 -', 'G4 - E4 - F#4 - G4 -', 'A4 - - - G4 - A4 -',
  'B4 - - - C5 - B4 -', 'B4 - A4 - G4 - F#4 -', 'E4 - - - G4 F#4 E4 -', 'A4 - - - G4 - A4 -',
  'B4 - C5 - D5 - E5 -', 'B4 - A4 - G4 - F#4 -', 'E4 - - - - - - -', '. . . . . . . .',
];
const merryChords = [
  chug('E2'), chug('E2', 'D2'), chug('E2', 'C2'), chug('B1'), chug('E2'), chug('E2', 'D2'), chug('E2', 'C2'), chug('B1'),
  chug('A2'), chug('G2'), chug('E2'), chug('D2'), chug('G2'), chug('E2', 'B1'), chug('E2'), chug('D2'),
  chug('G2'), chug('E2', 'B1'), chug('E2'), 'E2! - D2! - C2! - B1! -',
];
const jingleTune = [
  'B4 - B4 - B4 - - -', 'B4 - B4 - B4 - - -', 'B4 - D5 - G4 - - A4', 'B4 - - - - - - -',
  'C5 - C5 - C5 - - C5', 'C5 - B4 - B4 - B4 B4', 'B4 - A4 - A4 - B4 -', 'A4 - - - D5 - - -',
  'B4 - B4 - B4 - - -', 'B4 - B4 - B4 - - -', 'B4 - D5 - G4 - - A4', 'B4 - - - - - - -',
  'C5 - C5 - C5 - - C5', 'C5 - B4 - B4 - B4 B4', 'D5 - D5 - C5 - A4 -', 'G4 - - - - - . .',
];
const jingleChords = [
  ringOut('G2'), ringOut('G2'), ringOut('G2'), ringOut('G2'), ringOut('C3'), ringOut('G2'), ringOut('A2'), ringOut('D3'),
  ringOut('G2'), ringOut('G2'), ringOut('G2'), ringOut('G2'), ringOut('C3'), ringOut('G2'), ringOut('D3'), 'G2 - G2 G2 G2! - - -',
];
const deckTune = [
  'D5 - - C5 B4 - A4 -', 'G4 - A4 - B4 - G4 -', 'A4 B4 C5 A4 B4 - - A4', 'G4 - F#4 - G4 - - -',
  'D5 - - C5 B4 - A4 -', 'G4 - A4 - B4 - G4 -', 'A4 B4 C5 A4 B4 - - A4', 'G4 - F#4 - G4 - - -',
  'A4 - - B4 C5 - A4 -', 'B4 - - C5 D5 - A4 -', 'B4 C#5 D5 - E5 F#5 G5 -', 'F#5 - E5 - D5 - - -',
  'D5 - - C5 B4 - A4 -', 'G4 - A4 - B4 - G4 -', 'E5 E5 E5 E5 D5 - - C5', 'B4 - A4 - G4 - - -',
];
const deckBass = [
  'G1 . G2 . G1 . D2 .', 'G1 . D2 . G1 . G2 .', 'D2 . D2 . G1 . G2 .', 'D2 . D2 . G1 . G2 .',
  'G1 . G2 . G1 . D2 .', 'G1 . D2 . G1 . G2 .', 'D2 . D2 . G1 . G2 .', 'D2 . D2 . G1 . G2 .',
  'D2 . A2 . D2 . F#2 .', 'G1 . D2 . G1 . D2 .', 'G1 . D2 . A1 . E2 .', 'A1 . A2 . D2 . D2 .',
  'G1 . G2 . G1 . D2 .', 'G1 . D2 . G1 . G2 .', 'C2 . C2 . G1 . G2 .', 'D2 . D2 . G1 - - -',
];

const northpole = {
  bpm: 172,
  mix: {
    drums: { gain: 0.68, send: 0.09 }, gtr: { gain: 0.8, send: 0.07 }, bass: { gain: 0.68 },
    bell: { gain: 0.62, pan: 0.2, send: 0.34, delay: 0.174 }, lead: { gain: 0.62, pan: -0.15, send: 0.24 },
    choir: { gain: 0.6, send: 0.34 }, brass: { gain: 0.42, send: 0.3 }, organ: { gain: 0.24, send: 0.35 },
  },
  intro: ['snowfall'],
  loop: ['merry', 'jingle', 'deck', 'merry2', 'jingle2'],
  sections: {
    snowfall: {
      bars: 4,
      drums: { q: ['x...x...x...x...', 'x...x...x...x...', 'x.x.x.x.x.x.x.x.', 'x.x.x.x.x.x.x.x.'], s: ['................', '................', '................', '........xxxxXXXX'], T: ['x...............', '................', 'x...............', 'x...x...x.x.x.x.'] },
      bell: merryTune.slice(0, 4),
      organ: ['E3+G3+B3 - - - - - - -', 'E3+G3+B3 - - - D3+F#3+A3 - - -', 'E3+G3+B3 - - - C3+E3+G3 - - -', 'B2+D#3+F#3 - - - - - - -'],
    },
    merry: { bars: 20, drums: drumsFor(sleighBeat, 20), gtr: merryChords, bass: 'follow', bell: merryTune },
    jingle: { bars: 16, drums: drumsFor(sleighRush, 16), gtr: jingleChords, bass: 'follow', bell: jingleTune, brass: jingleTune.map((b) => b.replace(/(\d)/g, (d) => d - 1)) },
    deck: {
      bars: 16, drums: { k: ['x.......x.......'], p: ['....x.......x...'], q: ['x.x.x.x.x.x.x.x.'], s: rep(15, '................').concat('x.x.x.x.xxxxXXXX'), c: crash1(8) },
      bass: deckBass, bell: deckTune,
    },
    merry2: { bars: 20, drums: drumsFor(sleighBeat, 20), gtr: merryChords, bass: 'follow', lead: merryTune, bell: Array.from({ length: 20 }, (_, b) => (b === 3 || b === 7 ? 'B5 . F#5 . B5 . D#5 .' : '.')) },
    jingle2: { bars: 16, drums: drumsFor(sleighRush, 16), gtr: jingleChords, bass: 'follow', lead: jingleTune, bell: jingleTune.map((b) => b.replace(/(\d)/g, (d) => +d + 1)), choir: ['G4 - - - - - - -', 'D5 - - - - - - -', 'B4 - - - - - - -', 'G4 - - - - - - -', 'E5 - - - - - - -', 'D5 - - - - - - -', 'C#5 - - - - - - -', 'D5 - - - - - - -', 'G4 - - - - - - -', 'D5 - - - - - - -', 'B4 - - - - - - -', 'G4 - - - - - - -', 'E5 - - - - - - -', 'D5 - - - - - - -', 'F#5 - - - - - - -', 'G5 - - - - - . .'] },
  },
};

export const SONGS = { title, select, reno, sanfrancisco, tahoe, mountrose, northpole, boss, victory };
