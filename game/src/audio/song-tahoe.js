// LAKE TAHOE: "Something in the Water"
// Surf punk in D minor, 172 bpm. A foghorn and a theremin over black water, then reverb-soaked twang on a
// galloping beat, a gang chorus for whatever just surfaced, a half-time dive to the bottom, and a tom break
// that rolls in like a wave. Same notation as songs.js.

const rep = (n, ...bars) => Array.from({ length: n * bars.length }, (_, i) => bars[i % bars.length]);
const crash1 = (n) => ['X...............', ...rep(n - 1, '................')];

// the gallop: snare answers itself like a paddle slapping the water
const surf = { k: 'x.....x.x.....x.', s: '....x.x.....x...', r: 'x.x.x.x.x.x.x.x.' };
const surfTurn = { k: 'x.....x.x...x...', s: '....x.x.x.x.xxxx', r: 'x.x.x.x.x.......' };
const punk = { k: 'x.....x.x.x.....', s: '....X.......X...', o: 'x.x.x.x.x.x.x.x.' };
const lanes = (n, beat, turn) => Object.fromEntries(Object.keys(beat).map((l) => [l, [...rep(n - 1, beat[l]), (turn ?? beat)[l] ?? beat[l]]]));

const verseGtr = [
  'D2! D2m D2m D2! D2m D2m F2 D2',
  'D2! D2m D2m D2! D2m C2 - D2m',
  'A#1! A#1m A#1m A#1! A#1m A#1m A#1 -',
  'C2! C2m C2m C2! C2m C2m C2 -',
  'D2! D2m D2m D2! D2m D2m F2 D2',
  'D2! D2m D2m D2! D2m C2 - D2m',
  'G2! G2m G2m G2! G2m G2m G2 -',
  'A2! - A2m A2m A2! A2m A2 -',
];

// the hook: a long neck coming up, a look around, and down again
const hook = [
  'D4! . A4 . G4 F4 E4 F4',
  'D4 - - C4 D4 - . A3',
  'A#3 . F4 . G4 F4 D4 C4',
  'C4 - - D4 E4 - - .',
  'A4! . D5 . C5 A4 G4 A4',
  'F4 - - G4 A4 - . A4',
  'A#4 - A4 G4 D4 - F4 G4',
  'E4* - - - C#4* - - -',
];

const chorusGtr = [
  'A#1! A#1 A#1 A#1 A#1 A#1 A#1 A#1', 'C2! C2 C2 C2 C2 C2 C2 C2',
  'D2! D2 D2 D2 D2 D2 D2 D2', 'D2! D2 D2 D2 D2! - C2 -',
  'A#1! A#1 A#1 A#1 A#1 A#1 A#1 A#1', 'C2! C2 C2 C2 C2 C2 C2 C2',
  'F2! F2 F2 F2 F2 F2 F2 F2', 'A2! A2 A2 A2 A2! - A2 -',
];
const chorusVox = [
  'D4 - - - F4 - - -', 'E4 - - - G4 - E4 -', 'F4 - D4 - - - - .', '. . A3 - D4 - E4 -',
  'F4 - - - D4 - F4 -', 'G4 - - - E4 - C4 -', 'A4 - - - C5 - A4 -', 'A4 - - - C#5 - E4 -',
];
// spray over the top of the chorus
const spray = [
  'A#4 F4 D4 F4 A#4 F4 D5 A#4', 'C5 G4 E4 G4 C5 G4 E5 C5', 'D5 A4 F4 A4 D5 A4 F5 D5', 'D5 - - . . . . .',
  'A#4 F4 D4 F4 A#4 F4 D5 A#4', 'C5 G4 E4 G4 C5 G4 E5 C5', 'C5 A4 F4 A4 C5 F5 C5 A4', 'C#5* - - - E5* - - -',
];

export const tahoe = {
  bpm: 172,
  mix: {
    drums: { gain: 0.69, send: 0.12 },
    gtr: { gain: 0.78, send: 0.08 },
    bass: { gain: 0.68 },
    twang: { gain: 1.3, pan: 0.12, send: 0.42, delay: 0.24 },
    organ: { gain: 0.24, pan: -0.3, send: 0.3 },
    choir: { gain: 0.78, send: 0.3 },
    theremin: { gain: 0.56, pan: 0.2, send: 0.5, delay: 0.2 },
    bell: { gain: 0.3, pan: -0.25, send: 0.55 },
    fx: { gain: 0.36, send: 0.5 },
  },
  intro: ['lurk', 'surface'],
  loop: ['verse', 'chorus', 'prowl', 'deep', 'breaker', 'chorusBig', 'undertow'],
  sections: {
    // flat calm. something is not a log.
    lurk: {
      bars: 8,
      drums: { T: ['x...............', '..............o.'], q: ['', '', '', '', ...rep(4, '..x...x...x...x.')].map((b) => b || '................') },
      bass: ['D2 - - -', 'D2 - - C2', 'A#1 - - -', 'A1 - - -', 'D2 - - -', 'D2 - - C2', 'G1 - - -', 'A1 - - -'],
      organ: [...rep(4, '. . . .'), 'D3+F3+A3 - - -', 'D3+F3+A3 - - -', 'D3+G3+A#3 - - -', 'C#3+E3+A3 - - -'],
      theremin: ['. . . .', '. . A4^ -', 'D5 - - A#4', 'A4 - - -', 'F4 - - A4', 'D5 - - -', 'A#4 - G4 -', 'E4 - C#4 -'],
      twang: ['D3 . . . . . A3 .', '. . . . . . . .', 'D3 . . . . . F3 .', 'E3 . . . C#3 . . .', 'D3 . . . . . A3 .', '. . . . . . . .', 'G3 . . . . . D3 .', 'E3 . C#3 . A2 . . .'],
      fx: ['foghorn . . .', '. . . .', 'wash . . .', '. . . .', 'foghorn . . .', '. . . .', 'wash . . .', '. . riser -'],
    },
    // up she comes
    surface: {
      bars: 4,
      drums: { k: ['x...x...x...x...'], t: ['..xx..xx..xx..xx', '..xx..xx..xx..xx', '..xx..xx........', '................'], l: ['................', '................', '........xxxxxxxx', '........x.x.x.x.'], s: ['................', '................', '................', 'x.x.x.x.X.X.X.X.'], c: ['X...............', '................', '................', '................'] },
      gtr: ['D2! - - - - - - -', 'D2m D2m D2m D2m D2m D2m D2m D2m', 'D2m D2m D2m D2m F2 F2 G2 G2', 'A2! - - - A2 A2 A2 A2'],
      bass: 'follow',
      twang: ['D3* - - -', 'D3* - F3* -', 'D3* F3* G3* A3*', 'A3* - A4* -'],
      fx: ['gliss . . .', '. . . .', '. . . .', '. . . .'],
    },
    verse: {
      bars: 16,
      drums: { ...lanes(8, surf, surfTurn), c: crash1(8) },
      gtr: verseGtr, bass: 'follow', twang: hook,
      organ: [...rep(8, '. . . .'), '. D4+F4+A4 . D4+F4+A4', '. D4+F4+A4 . D4+F4+A4', '. D4+F4+A#4 . D4+F4+A#4', '. E4+G4+C5 . E4+G4+C5', '. D4+F4+A4 . D4+F4+A4', '. D4+F4+A4 . D4+F4+A4', '. D4+G4+A#4 . D4+G4+A#4', '. C#4+E4+A4 . C#4+E4+A4'],
      fx: ['wash . . .', ...rep(6, '. . . .'), '. . . gliss', ...rep(8, '. . . .')],
    },
    chorus: {
      bars: 16, vowel: 'whoa',
      drums: { ...lanes(8, punk, { k: 'x.....x.x.x.....', s: '....X...x.x.xxxx', o: 'x.x.x.x.........' }), c: crash1(4) },
      gtr: chorusGtr, bass: 'follow', choir: chorusVox,
      twang: [...rep(8, '. . . .'), ...spray],
    },
    // four eyes above the waterline, twice as close
    prowl: {
      bars: 8,
      drums: { k: ['x...x...x...x...'], t: ['..x...x...x...x.'], q: ['x.x.x.x.x.x.x.x.'], s: [...rep(7, '................'), '........x.x.xxxx'], c: crash1(8) },
      gtr: ['D2! D2m D2m D2m D2m D2m D2m D2m', 'D2m D2m D2m D2m D2m D2m F2 D2', 'A#1! A#1m A#1m A#1m A#1m A#1m A#1m A#1m', 'C2! C2m C2m C2m C2m C2m C2m C2m', 'D2! D2m D2m D2m D2m D2m D2m D2m', 'D2m D2m D2m D2m D2m D2m F2 D2', 'G2! G2m G2m G2m G2m G2m G2m G2m', 'A2! A2 A2 A2 A2! A2 A2 A2'],
      bass: 'follow',
      twang: ['D3 F3 A3 . D3 F3 A3 G3', 'D3 F3 A3 . C4 A3 G3 F3', 'D3 F3 A#3 . D3 F3 A#3 D4', 'E3 G3 C4 . E4 C4 G3 E3', 'D3 F3 A3 . D3 F3 A3 G3', 'D3 F3 A3 . D4 C4 A3 F3', 'G3 A#3 D4 . G4 D4 A#3 G3', 'A3* - C#4* - E4* - A4* -'],
      theremin: ['. . . .', '. . A4^ -', 'A#4 - - -', 'C5 - G4 -', '. . . .', '. . D5^ -', 'D5 - A#4 -', 'A4 - - -'],
    },
    // half time: down among the lost anchors
    deep: {
      bars: 8, vowel: 'oh',
      drums: { k: ['x.........x.....', 'x.....x...x.....'], s: ['........X.......'], r: ['x...x...x...x...'], T: ['..............oo'], c: crash1(4) },
      gtr: ['D2! - - - - - - -', 'G2! - - - - - F2 -', 'A#1! - - - - - - -', 'A2! - - - - - A2m A2m', 'D2! - - - - - - -', 'G2! - - - - - F2 -', 'A#1! - - - C2! - - -', 'A2! - - - A2! - - -'],
      bass: 'double',
      organ: ['D3+F3+A3 - - -', 'D3+G3+A#3 - - .', 'D3+F3+A#3 - - -', 'C#3+E3+A3 - - -', 'D3+F3+A3 - - -', 'D3+G3+A#3 - - .', 'D3+F3+A#3 - E3+G3+C4 -', 'C#3+E3+A3 - - -'],
      theremin: ['A4^ - - D5 - - C5 A4', 'A#4 - - - G4 - - .', 'F4 - - A#4 - - D5 -', 'C#5 - - - A4 - - .', 'A4^ - - F5 - - E5 D5', 'D5 - - - A#4 - - .', 'D5 - - - E5 - - -', 'E5 - - - C#5 - - -'],
      choir: [...rep(4, '. . . .'), 'D3+A3 - - -', 'D3+G3 - - .', 'D3+F3 - E3+G3 -', 'E3+A3 - - -'],
      bell: ['D5 . . . . . A4 .', '. . . . . . . .', 'F5 . . . . . D5 .', '. . . . . . . .'],
      fx: ['foghorn . . .', '. . . .', '. . . .', '. . . .', 'wash . . .', '. . . .', '. . . .', '. . riser -'],
    },
    // the wave: toms and one string, picked as fast as it will go
    breaker: {
      bars: 8,
      drums: {
        k: ['x...x...x...x...'], t: ['x.xxx.xx........', 'x.xxx.xx........', 'x.xxx.xx........', 'xxxxxxxx........'], m: ['........x.xx....', '........x.xx....', '........x.xx....', '........xxxx....'], l: ['............x.xx', '............x.xx', '............x.xx', '............xxxx'],
        s: [...rep(7, '................'), 'X...X...X.X.XXXX'], c: crash1(4),
      },
      gtr: ['. . . . . . . .', '. . . . . . . .', '. . . . . . . .', '. . . . A2! - A2! -', 'D2! - - - D2! - - -', 'F2! - - - G2! - - -', 'A#1! - - - A#1! - - -', 'A2! - A2 A2 A2! A2 A2 A2'],
      bass: ['D2 D2 D2 D2 D2 D2 D2 D2', 'D2 D2 D2 D2 F2 F2 G2 G2', 'A#1 A#1 A#1 A#1 A#1 A#1 A#1 A#1', 'A1 A1 A1 A1 A1 A1 A1 A1', 'D2 D2 D2 D2 D2 D2 D2 D2', 'F2 F2 F2 F2 G2 G2 G2 G2', 'A#1 A#1 A#1 A#1 A#1 A#1 A#1 A#1', 'A1 A1 A1 A1 A1 A1 A1 A1'],
      twang: ['D3* F3* E3* G3*', 'F3* A3* A3* D4*', 'F4* D4* G4* D4*', 'E4* C#4* E4* A3*', 'D4* F4* E4* G4*', 'F4* A4* G4* D5*', 'F5* D5* G5* D5*', 'E5* - C#5* -'],
      fx: ['wash . . .', '. . . .', '. . . .', '. . . .', 'gliss . . .', '. . . .', '. . . .', '. . . .'],
    },
    chorusBig: {
      bars: 16, vowel: 'whoa',
      drums: { ...lanes(8, punk, { k: 'x.....x.x.x.....', s: '....X...x.x.xxxx', o: 'x.x.x.x.........' }), c: ['X...............', '................'] },
      gtr: chorusGtr, bass: 'follow', twang: spray,
      choir: ['A#3+D4 - - - D4+F4 - - -', 'C4+E4 - - - E4+G4 - C4+E4 -', 'D4+F4 - A3+D4 - - - - .', '. . A3 - A3+D4 - E4 -', 'D4+F4 - - - A#3+D4 - D4+F4 -', 'E4+G4 - - - C4+E4 - C4 -', 'F4+A4 - - - F4+C5 - F4+A4 -', 'E4+A4 - - - E4+C#5 - E4 -'],
      organ: ['D4+F4+A#4 - - -', 'E4+G4+C5 - - -', 'D4+F4+A4 - - -', '. . . .', 'D4+F4+A#4 - - -', 'E4+G4+C5 - - -', 'C4+F4+A4 - - -', 'C#4+E4+A4 - - -'],
    },
    // and gone again, leaving a ring on the water
    undertow: {
      bars: 4,
      drums: { k: ['x.....x.x.....x.', 'x.....x.x.....x.', 'x...............', 'x...x...x...x...'], s: ['....x.x.....x...', '....x.x.....x...', '................', '....x...x.x.xxxx'], r: ['x.x.x.x.x.x.x.x.', 'x.x.x.x.x.x.x.x.', '................', '................'], c: ['X...............', '................', 'X...............', '................'] },
      gtr: ['D2! D2m D2m D2! D2m D2m F2 D2', 'D2! D2m D2m D2! D2m D2m G2 F2', 'D2! - - - - - - -', 'A2! - A2m A2m A2! A2 A2 A2'],
      bass: 'follow',
      twang: ['D4! . A4 . G4 F4 E4 F4', 'D4 - - C4 D4 - . A3', 'D3 - - . A3 . F3 .', 'E4* - C#4* - A3* - - -'],
      fx: ['. . . .', '. . . .', 'foghorn . . .', '. . . .'],
    },
  },
};
