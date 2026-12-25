// Shared, fixed data. Every module reads this; nobody edits it without changing ARCHITECTURE.md too.

export const GAME_TITLE = 'DANZIG & PUMPKIN';
export const GAME_SUBTITLE = 'BIGGEST LITTLE MONSTERS';

/** World scale: 1 unit = 1 metre. Arena is a square of +/-ARENA_HALF on X and Z. */
export const ARENA_HALF = 240;
export const GRAVITY = 110;

/** Animation names every MonsterModel must support. */
export const ANIMS = [
  'idle', 'walk', 'run', 'jumpStart', 'air', 'land',
  'light1', 'light2', 'light3', 'heavy', 'airAttack', 'dashAttack',
  'grab', 'grabHold', 'throw', 'carryIdle', 'carryWalk', 'carryThrow',
  'block', 'hitLight', 'hitHeavy', 'knockdown', 'getup',
  'special', 'ultimate', 'rage', 'climb', 'climbPunch',
  'victory', 'defeat', 'taunt', 'intro',
];
/** Animations that loop until another is played. All others are one-shots that hold their last pose. */
export const LOOPING_ANIMS = ['idle', 'walk', 'run', 'air', 'grabHold', 'carryIdle', 'carryWalk', 'block', 'climb', 'victory'];
/** Normalised time (0..1) of the contact pose inside attack / grab / climbPunch one-shots. */
export const HIT_T = 0.45;
/** Normalised release time for throw / carryThrow. */
export const RELEASE_T = 0.55;
/** special / ultimate: wind-up is 0..CHARGE_T, the firing pose is held CHARGE_T..FIRE_END_T, then recover. */
export const CHARGE_T = 0.35;
export const FIRE_END_T = 0.85;

export const SFX = [
  'punch', 'heavy', 'whoosh', 'block', 'grab', 'throw', 'jump', 'land', 'step',
  'roar_danzig', 'roar_pumpkin', 'roar_tessie', 'roar_clawdius', 'roar_yeti', 'roar_sucktron',
  'roar_kitty', 'roar_atreyu', 'roar_shiloh', 'roar_kyla', 'boing', 'kiss', 'squeak',
  'beam_start', 'beam_loop', 'sonic', 'projectile', 'vacuum_loop', 'charge',
  'crumble', 'collapse', 'explosion', 'glass', 'splash',
  'tank_fire', 'heli_loop', 'missile',
  'siren', 'robot', 'jingle', 'zap', 'drone_loop', 'slot_spin', 'coins', 'jackpot',
  'pickup', 'heal', 'rage', 'ko',
  'ui_move', 'ui_select', 'ui_back', 'round', 'fight', 'win', 'lose',
];
export const MUSIC = ['title', 'select', 'reno', 'sanfrancisco', 'tahoe', 'mountrose', 'northpole', 'boss', 'victory'];

export const BUTTONS = ['light', 'heavy', 'grab', 'jump', 'dash', 'special', 'block', 'ultimate', 'pause'];

/** The single source of truth for controls. input.js implements it, the How To Play screen prints it. */
export const CONTROLS = [
  // action, P1 keys (KeyboardEvent.code), P2 keys, gamepad button index (standard mapping), labels
  { action: 'move',     label: 'Move',                  p1: 'W A S D',  p2: 'Arrow keys',          pad: 'Left stick' },
  { action: 'light',    label: 'Claw / paw (combo x3)', p1: 'J',        p2: 'N  or Numpad 1',      pad: 'X' },
  { action: 'heavy',    label: 'Smash',                 p1: 'K',        p2: 'M  or Numpad 2',      pad: 'Y' },
  { action: 'grab',     label: 'Grab / pick up / throw', p1: 'L',       p2: ',  or Numpad 3',      pad: 'B' },
  { action: 'jump',     label: 'Jump / climb',          p1: 'Space',    p2: '.  or Numpad 0',      pad: 'A' },
  { action: 'dash',     label: 'Dash',                  p1: 'Left Shift', p2: 'Right Shift or Numpad .', pad: 'RT' },
  { action: 'special',  label: 'Special (uses energy)', p1: 'U',        p2: ';  or Numpad 4',      pad: 'RB' },
  { action: 'block',    label: 'Block',                 p1: 'H',        p2: "'  or Numpad 5",      pad: 'LB' },
  { action: 'ultimate', label: 'Ultimate (full rage)',  p1: 'I',        p2: '/  or Numpad 6',      pad: 'LT' },
  { action: 'camera',   label: 'Turn camera',           p1: 'Q / E',    p2: '-',                   pad: 'Right stick' },
  { action: 'pause',    label: 'Pause',                 p1: 'Esc or P', p2: '-',                   pad: 'Start' },
];

export const KEYMAP = {
  p1: {
    up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'],
    light: ['KeyJ'], heavy: ['KeyK'], grab: ['KeyL'], jump: ['Space'], dash: ['ShiftLeft'],
    special: ['KeyU'], block: ['KeyH'], ultimate: ['KeyI'], pause: ['Escape', 'KeyP'],
    camL: ['KeyQ'], camR: ['KeyE'],
  },
  p2: {
    up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'],
    light: ['KeyN', 'Numpad1'], heavy: ['KeyM', 'Numpad2'], grab: ['Comma', 'Numpad3'], jump: ['Period', 'Numpad0'],
    dash: ['ShiftRight', 'NumpadDecimal'], special: ['Semicolon', 'Numpad4'], block: ['Quote', 'Numpad5'],
    ultimate: ['Slash', 'Numpad6'], pause: [], camL: [], camR: [],
  },
};
export const PADMAP = { jump: 0, grab: 1, light: 2, heavy: 3, block: 4, special: 5, ultimate: 6, dash: 7, pause: 9 };

export const DIFFICULTIES = ['easy', 'normal', 'hard'];

/** Story ladder. The player is any of the family pets; `ally: true` brings a second pet as a CPU partner, `night: true` plays a city after dark,
 *  `reboot: true` gives the foe a second wind at half health (src/game/reboot.js). */
export const STORY = [
  { city: 'reno', foe: 'sucktron', title: 'Stage 1: Virginia Street',
    text: 'A robot vacuum the size of a casino just rolled into Reno. Nobody naps until it stops.' },
  { city: 'sanfrancisco', foe: 'clawdius', night: true, reboot: true, title: 'Stage 2: The Emperor of Compute',
    text: 'Clawdius plugged himself into San Francisco and now runs the whole city. If he freezes, stand back: he is only restarting.' },
  { city: 'tahoe', foe: 'tessie', title: 'Stage 3: Something in the Lake',
    text: 'You are standing on Tahoe Tessie\u2019s beach, next to Tahoe Tessie\u2019s casinos. She would like you to leave.' },
  { city: 'mountrose', foe: 'yeti', title: 'Stage 4: Closed for the Season',
    text: 'The Mount Rose Yeti owns the whole ski resort now. He does not sell day passes.' },
  { city: 'reno', foe: 'sucktron', boss: true, ally: true, title: 'Finale: The Biggest Little Battle',
    text: 'The vacuum is back, and it upgraded. This time, bring a friend.' },
];
