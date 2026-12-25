// Fixed roster data shared by the engine (rules), the monster builder (looks) and the UI (cards).
// All monsters are original characters. The six pets (`pet`) are real family animals.

export const ROSTER = [
  {
    id: 'danzig', name: 'DANZIG', title: 'The Midnight Menace',
    blurb: 'Black cat. Amber eyes. No apologies.', color: '#a86bff', photo: true, pet: 'cat',
    stats: { hp: 1100, speed: 1.2, power: 1.12, weight: 0.9, jump: 1.25, reach: 1.04 },
    height: 22.5, radius: 5.5,
    special: { type: 'beam', name: 'Amber Glare', color: 0xffb020, from: 'eyes' },
    ultimate: { type: 'nova', name: 'Nine Lives Nova', color: 0xa040ff },
  },
  {
    id: 'pumpkin', name: 'PUMPKIN', title: 'The Wiggly Wrecking Ball',
    blurb: 'Pit bull puppy. All love, all demolition.', color: '#ff7a1a', photo: true, pet: 'dog',
    stats: { hp: 1150, speed: 0.98, power: 1.06, weight: 1.25, jump: 0.95, reach: 0.92 },
    height: 28, radius: 8,
    special: { type: 'sonic', name: 'Mega Bark', color: 0xffd070, from: 'mouth' },
    ultimate: { type: 'charge', name: 'The Zoomies', color: 0xff6a00 },
  },
  {
    id: 'kitty', name: 'KITTY', title: 'Known Only as Kitty',
    blurb: 'No last name. No mercy. Black belt in Kitty Fu.', color: '#ff5a3c', photo: true, pet: 'cat',
    stats: { hp: 1100, speed: 1.22, power: 1.1, weight: 0.88, jump: 1.3, reach: 1.02 },
    height: 21.5, radius: 5.5,
    special: { type: 'kittyfu', name: 'Kitty Fu', color: 0xff4a30, from: 'handL' },
    ultimate: { type: 'megabeam', name: 'The Stink Eye', color: 0x9cff70, from: 'eyes' },
  },
  {
    id: 'atreyu', name: 'ATREYU', title: 'Also Known as Addy-Roo',
    blurb: 'Tiny tuxedo. Gigantic ears. Will not drop the ball.', color: '#5a86ff', photo: true, pet: 'dog', spin: 40,
    stats: { hp: 1070, speed: 1.26, power: 1.15, weight: 0.85, jump: 1.12, reach: 0.95 },
    height: 20, radius: 6,
    special: { type: 'fetch', name: 'Fetch!', color: 0xff5048, from: 'handR' },
    ultimate: { type: 'charge', name: 'Addy-Roo Zoomies', color: 0x5a86ff, speed: 136, turn: 8 },
  },
  {
    id: 'shiloh', name: 'SHILOH', title: 'The Snow White Golden',
    blurb: 'Fluffy, friendly, and wanted for toy theft.', color: '#ff7ac0', photo: true, pet: 'dog',
    stats: { hp: 1060, speed: 0.96, power: 0.96, weight: 1.25, jump: 0.95, reach: 1.02 },
    height: 27.5, radius: 8,
    special: { type: 'kiss', name: 'Polite Kisses', color: 0xff7ac0, from: 'mouth' },
    ultimate: { type: 'charge', name: 'Crime Spree', color: 0xff5fae, spree: true },
  },
  {
    id: 'kyla', name: 'KYLA', title: 'The Bouncing Black Lab',
    blurb: 'Lab, retriever, and quite possibly kangaroo.', color: '#ff4040', photo: true, pet: 'dog', hops: true,
    stats: { hp: 1150, speed: 1.08, power: 1.13, weight: 1.05, jump: 1.6, reach: 1.0 },
    height: 27, radius: 7.5,
    special: { type: 'pounce', name: 'Boing Boing Pounce', color: 0xffa040, from: 'chest' },
    ultimate: { type: 'charge', name: 'Couch Commander', color: 0xff4040, ride: 'couch', speed: 128, turn: 4.5 },
  },
  {
    id: 'tessie', name: 'TAHOE TESSIE', title: 'Legend of the Lake',
    blurb: 'Ancient, scaly, and very wet.', color: '#2fd0c0', photo: false,
    stats: { hp: 1100, speed: 0.95, power: 1.05, weight: 1.15, jump: 0.9, reach: 1.15 },
    height: 29, radius: 7,
    special: { type: 'beam', name: 'Lake Blast', color: 0x39c6ff, from: 'mouth' },
    ultimate: { type: 'nova', name: 'Deep Water Surge', color: 0x1e90ff },
  },
  {
    id: 'clawdius', name: 'CLAWDIUS', title: 'Emperor of Compute',
    blurb: 'Half crab, half cloud. The update could not be declined.', color: '#ff5a3c', photo: false,
    stats: { hp: 1200, speed: 0.92, power: 1.1, weight: 1.3, jump: 0.85, reach: 1.2 },
    height: 21, radius: 9,
    special: { type: 'projectile', name: 'Laser Bubbles', color: 0x4dfff0, projectile: 'laserbubble', from: 'mouth' },
    ultimate: { type: 'charge', name: 'Overclocked Stampede', color: 0x2ae8ff },
  },
  {
    id: 'yeti', name: 'MOUNT ROSE YETI', title: 'The Cold Snap',
    blurb: 'Came down the mountain looking for trouble.', color: '#a9dcff', photo: false,
    stats: { hp: 1150, speed: 0.98, power: 1.12, weight: 1.2, jump: 1.0, reach: 1.1 },
    height: 28, radius: 7,
    special: { type: 'projectile', name: 'Avalanche Toss', color: 0xcfeeff, projectile: 'boulder', from: 'handR' },
    ultimate: { type: 'avalanche', name: 'Whiteout Avalanche', color: 0xdff4ff },
  },
  {
    id: 'sucktron', name: 'SUCK-O-TRON 9000', title: 'Every Pet\u2019s Nightmare',
    blurb: 'A vacuum cleaner that learned to walk.', color: '#ff3355', photo: false,
    stats: { hp: 1250, speed: 0.9, power: 1.08, weight: 1.45, jump: 0.8, reach: 1.1 },
    height: 27, radius: 8,
    special: { type: 'vacuum', name: 'Turbo Suction', color: 0xff5577, from: 'mouth' },
    ultimate: { type: 'megabeam', name: 'Deep Clean', color: 0xff2040 },
  },
];

export const rosterById = (id) => ROSTER.find((m) => m.id === id) || ROSTER[0];

/** The playable family pets, in roster order. Any of them can be the story hero. */
export const PETS = ROSTER.filter((m) => m.pet).map((m) => m.id);

/** Who shows up to help in the story finale. */
export const SIDEKICK = { danzig: 'pumpkin', pumpkin: 'danzig', kitty: 'danzig', atreyu: 'shiloh', shiloh: 'atreyu', kyla: 'pumpkin' };
