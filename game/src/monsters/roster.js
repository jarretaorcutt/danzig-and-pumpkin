// Fixed roster data shared by the engine (rules), the monster builder (looks) and the UI (cards).
// All monsters are original characters. Danzig and Pumpkin are the owner's real cat and pit bull.

export const ROSTER = [
  {
    id: 'danzig', name: 'DANZIG', title: 'The Midnight Menace',
    blurb: 'Black cat. Amber eyes. No apologies.', color: '#a86bff', photo: true,
    stats: { hp: 1100, speed: 1.2, power: 1.12, weight: 0.9, jump: 1.25, reach: 1.04 },
    height: 22.5, radius: 5.5,
    special: { type: 'beam', name: 'Amber Glare', color: 0xffb020, from: 'eyes' },
    ultimate: { type: 'nova', name: 'Nine Lives Nova', color: 0xa040ff },
  },
  {
    id: 'pumpkin', name: 'PUMPKIN', title: 'The Wiggly Wrecking Ball',
    blurb: 'Pit bull puppy. All love, all demolition.', color: '#ff7a1a', photo: true,
    stats: { hp: 1150, speed: 0.98, power: 1.06, weight: 1.25, jump: 0.95, reach: 0.92 },
    height: 28, radius: 8,
    special: { type: 'sonic', name: 'Mega Bark', color: 0xffd070, from: 'mouth' },
    ultimate: { type: 'charge', name: 'The Zoomies', color: 0xff6a00 },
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
    id: 'clawdius', name: 'CLAWDIUS', title: 'Emperor of the Wharf',
    blurb: 'A Dungeness crab with imperial ambitions.', color: '#ff4b3e', photo: false,
    stats: { hp: 1200, speed: 0.92, power: 1.1, weight: 1.3, jump: 0.85, reach: 1.2 },
    height: 21, radius: 9,
    special: { type: 'projectile', name: 'Bubble Barrage', color: 0x9fe8ff, projectile: 'bubble', from: 'mouth' },
    ultimate: { type: 'charge', name: 'Sideways Stampede', color: 0xff3020 },
  },
  {
    id: 'yeti', name: 'MOUNT ROSE YETI', title: 'The Cold Snap',
    blurb: 'Came down the mountain looking for trouble.', color: '#a9dcff', photo: false,
    stats: { hp: 1150, speed: 0.98, power: 1.12, weight: 1.2, jump: 1.0, reach: 1.1 },
    height: 28, radius: 7,
    special: { type: 'projectile', name: 'Avalanche Toss', color: 0xcfeeff, projectile: 'boulder', from: 'handR' },
    ultimate: { type: 'nova', name: 'Whiteout', color: 0xdff4ff },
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
