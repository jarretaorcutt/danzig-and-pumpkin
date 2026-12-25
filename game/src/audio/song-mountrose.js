// ---------------------------------------------------------------- MOUNT ROSE: "Yodel of Doom"
// Alpine stomp in D, 138 bpm: boots on a wooden floor, a yodel that breaks between chest and head voice,
// an alphorn on its natural notes with an echo off the far side of the valley, and one large slide of snow.
// Same notation as songs.js.

const rep = (n, ...bars) => Array.from({ length: n * bars.length }, (_, i) => bars[i % bars.length]);
const crashes = (n) => ['X...............', ...rep(n - 1, '................')];
const oom = (a, b) => `${a} . ${b} . ${a} . ${b} .`;
const pah = (chord) => `. ${chord} . ${chord} . ${chord} . ${chord}`;

const stompGtr = [
  'D2! - D2m D2m C3 - A2 -',
  'D2! - D2m D2m G#2 - G2 -',
  'D2! - D2m D2m C3 - A2 -',
  'F2! - F2m F2m E2 - C2 -',
  'D2! - D2m D2m C3 - A2 -',
  'D2! - D2m D2m G#2 - G2 -',
  'A#2! - A#2m A#2m A2 - F2 -',
  'G2! - - - A2! - A2 A2',
];
// everybody in the hut: two stamps and a clap
const stompDrums = {
  k: rep(3, 'X...x...x.x.x...', 'X...x...x.x.x...').concat('X...x...x.x.x...', 'X.......X...x.x.'),
  s: rep(7, '....X.......X...').concat('....X...x.x.XXXX'),
  p: ['....x.......x...'],
  h: rep(7, 'x...x...x...x.x.').concat('x...x...........'),
  t: rep(3, '................', '..............x.').concat('................', '............xx..'),
  c: crashes(8),
};
const stompLead = [
  '. . . . . . D5 F5',
  'A5^ - F5 D5 G#4 - . .',
  '. . . . A5 - C6 A5',
  'F5 - - - G5 - E5 -',
  '. . . . . . D5 F5',
  'A5^ - F5 D5 G#4 - C5 -',
  'D5 - F5 - A5 - F5 -',
  'G5 - - - A5* - - -',
];

// the yodel: low note, big leap up, straight back down
const yodelTune = [
  'D5 - A4 F#5 - D5 A5 -',
  'F#5 - D5 A4 D5 - - .',
  'D5 - B4 G5 - D5 B5 -',
  'A5 - E5 C#5 E5 - - .',
  'D5 - A4 F#5 - D5 A5 -',
  'B5 - F#5 D5 F#5 - - .',
  'G5 - D5 B4 - G5 A5 B5',
  'A5 - - - C#5 E5 A5 -',
];
const yodelGtr = [
  'D3 - D3 D3 D3 - D3 D3',
  'D3 - D3 D3 A2 - D3 -',
  'G2 - G2 G2 G2 - G2 G2',
  'A2 - A2 A2 A2 - A2 -',
  'D3 - D3 D3 D3 - D3 D3',
  'B2 - B2 B2 B2 - B2 -',
  'G2 - G2 G2 G2 - G2 G2',
  'A2 - - - A2! A2 A2 A2',
];
const yodelBass = [oom('D2', 'A1'), oom('D2', 'A1'), oom('G1', 'D2'), oom('A1', 'E2'), oom('D2', 'A1'), oom('B1', 'F#2'), oom('G1', 'D2'), 'A1 . E2 . A1 B1 C#2 -'];
const yodelSqueeze = ['D4+F#4+A4', 'D4+F#4+A4', 'D4+G4+B4', 'C#4+E4+A4', 'D4+F#4+A4', 'D4+F#4+B4', 'D4+G4+B4', 'C#4+E4+A4'].map(pah);
const yodelDrums = {
  k: rep(7, 'x...x...x...x...').concat('x...x...x.x.x.x.'),
  s: rep(7, '..x...x...x...x.').concat('..x...x.xxxxXXXX'),
  h: ['x.x.x.x.x.x.x.x.'],
  w: ['x...............', '........x.......'],
  c: crashes(8),
};

const horn = [
  'D4 - - - A4 - - -',
  'F#4 - D4 - A3 - - -',
  'G4 - - - B4 - D5 -',
  'A4 - - - - - . .',
  'F#4 - - - B4 - - -',
  'D5 - B4 - G4 - - -',
  'E4 - - - G4 - B4 -',
  'A4 - - - C#5 - E5 -',
];
const echo = [
  '. . . . . . D5 A5',
  '. . . . . . A4 D5',
  '. . . . . . B4 D5',
  '. . E5 - A5 - - -',
  '. . . . . . B4 D5',
  '. . . . . . G5 D5',
  '. . . . . . B4 E5',
  '. . . . A5 - - -',
];

export const mountrose = {
  bpm: 138,
  mix: {
    drums: { gain: 0.72, send: 0.1 }, gtr: { gain: 0.84, send: 0.06 }, bass: { gain: 0.7 },
    lead: { gain: 0.7, pan: 0.14, send: 0.3, delay: 0.217 }, choir: { gain: 0.76, send: 0.32 },
    brass: { gain: 0.62, pan: -0.1, send: 0.45, delay: 0.435 }, organ: { gain: 0.3, pan: -0.18, send: 0.16 },
    twang: { gain: 0.5, pan: 0.3, send: 0.45, delay: 0.435 }, theremin: { gain: 0.5, send: 0.45 }, fx: { gain: 0.42, send: 0.4 },
  },
  intro: ['summit'],
  loop: ['stomp', 'stomp2', 'yodel', 'stomp2', 'valley', 'slide', 'yodel2'],
  sections: {
    summit: {
      bars: 4,
      drums: {
        T: ['X...............', 'x.......x.......', 'X...x...x...x...', 'x.x.x.x.........'],
        w: ['x.......x...x...', '....x.......x.x.'],
        k: ['................', '................', '................', '........x...x...'],
        s: ['................', '................', '................', '........x.x.XXXX'],
        c: ['x...............'],
      },
      brass: ['D4 - - - A4 - F#4 -', 'A4 - - - D5 - - -', 'D5 - A4 - F#4 - D4 -', 'A3 - - - - - . .'],
      organ: ['D3+A3+D4 - - - - - - -', 'D3+A3+D4 - - - - - - -', 'D3+A3+D4 - - - - - - -', 'C#3+E3+A3 - - - - - - -'],
      gtr: ['.', '.', '.', 'A2 - - - A2! - A2 A2'],
      bass: 'follow',
    },
    stomp: { bars: 8, drums: stompDrums, gtr: stompGtr, bass: 'follow' },
    stomp2: { bars: 8, drums: stompDrums, gtr: stompGtr, bass: 'follow', lead: stompLead },
    yodel: { bars: 8, drums: yodelDrums, gtr: yodelGtr, bass: yodelBass, organ: yodelSqueeze, lead: yodelTune },
    // half time, and a view: the horn asks, the other side of the valley answers
    valley: {
      bars: 8,
      drums: {
        k: ['x.........x.....'], s: rep(7, '........X.......').concat('........X...x.xx'), r: ['x...x...x...x...'],
        w: ['x.....x.....x...', '..x.....x.......'], l: rep(3, '................', '............x.x.').concat('................', '............xxxx'),
        c: ['X...............', '................', '................', '................'],
      },
      gtr: ['D2 - - - - - - -', 'D2 - - - - - A2 -', 'G2 - - - - - - -', 'A2 - - - - - A2m A2m', 'B2 - - - - - - -', 'G2 - - - - - G2 -', 'E2 - - - - - - -', 'A2 - - - A2! - A2 -'],
      bass: 'follow', brass: horn, twang: echo,
      organ: ['D4+F#4+A4 - - - - - - -', 'D4+F#4+A4 - - - - - - -', 'D4+G4+B4 - - - - - - -', 'C#4+E4+A4 - - - - - - -', 'D4+F#4+B4 - - - - - - -', 'D4+G4+B4 - - - - - - -', 'E4+G4+B4 - - - - - - -', 'C#4+E4+A4 - - - - - - -'],
    },
    // something lets go up there
    slide: {
      bars: 4,
      drums: {
        k: ['x.......x.......', 'x...x...x...x...', 'x.x.x.x.x.x.x.x.', 'xxxxxxxxxxxx....'],
        l: ['x.x.x.x.x.x.x.x.', 'x.x.x.x.x.x.x.x.', 'xxxxxxxxxxxxxxxx', '................'],
        s: ['................', '....x.......x...', '..x...x...x...x.', 'xxxxxxxxXXXXXXXX'],
        c: ['X...............', '................', 'X...............', '................'],
      },
      gtr: ['D2! D2m D2m D2m D2m D2m D2m D2m', 'F2! F2m F2m F2m F2m F2m F2m F2m', 'G2! G2m G2m G2m G#2! G#2m G#2m G#2m', 'A2! A2 A2! A2 A2! A2 A2! -'],
      bass: 'follow',
      theremin: ['D5 - - - - - - -', 'F5 - - - - - - -', 'G5 - - - G#5 - - -', 'A5 - - - - - - -'],
      choir: ['D4 - - - - - - -', 'F4 - - - - - - -', 'G4 - - - G#4 - - -', 'A4 - - - - - - .'],
      fx: ['.', '.', '.', 'riser - - - - - - -'],
    },
    yodel2: {
      bars: 8, drums: yodelDrums, gtr: yodelGtr, bass: yodelBass, organ: yodelSqueeze, lead: yodelTune,
      choir: ['F#4 - - - - - A4 -', 'F#4 - - - D4 - - .', 'G4 - - - - - B4 -', 'A4 - - - E4 - - .', 'F#4 - - - - - A4 -', 'B4 - - - F#4 - - .', 'G4 - - - B4 - D5 -', 'C#5 - - - - - - .'],
      vowel: 'oh',
    },
  },
};
