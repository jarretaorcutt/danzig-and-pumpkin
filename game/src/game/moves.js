// Frame data. Durations are seconds; `cancel` is the fraction of the move after which a buffered
// follow-up may interrupt it. Contact happens at HIT_T of the duration (the animation contract).
export const MOVES = {
  light1: {
    name: 'light1', anim: 'light1', dur: 0.34, dmg: 34, kb: 20, lift: 0, stun: 0.42, hitstop: 0.06,
    shake: 0.7, reach: 10, arc: 2.1, cancel: 0.56, lunge: 34, cityPower: 20, cityR: 6, sfx: 'punch',
    next: 'light2',
  },
  light2: {
    name: 'light2', anim: 'light2', dur: 0.34, dmg: 36, kb: 24, lift: 0, stun: 0.42, hitstop: 0.065,
    shake: 0.8, reach: 10, arc: 2.1, cancel: 0.56, lunge: 34, cityPower: 22, cityR: 6, sfx: 'punch',
    next: 'light3',
  },
  light3: {
    name: 'light3', anim: 'light3', dur: 0.52, dmg: 62, kb: 72, lift: 30, stun: 0.6, hitstop: 0.11,
    shake: 1.7, reach: 11, arc: 2.2, cancel: 0.72, lunge: 46, cityPower: 45, cityR: 8, sfx: 'heavy',
    heavyFx: true,
  },
  heavy: {
    name: 'heavy', anim: 'heavy', dur: 0.74, dmg: 112, kb: 122, lift: 46, stun: 0.7, hitstop: 0.15,
    shake: 3.1, reach: 13, arc: 2.3, cancel: 0.8, lunge: 40, cityPower: 70, cityR: 11, sfx: 'heavy',
    knockdown: true, heavyFx: true, windup: 'whoosh',
  },
  dashAttack: {
    name: 'dashAttack', anim: 'dashAttack', dur: 0.6, dmg: 80, kb: 98, lift: 38, stun: 0.6, hitstop: 0.11,
    shake: 2.2, reach: 11, arc: 2.0, cancel: 0.82, lunge: 92, cityPower: 60, cityR: 11, sfx: 'heavy',
    knockdown: true, heavyFx: true, active: 0.2,
  },
  airAttack: {
    name: 'airAttack', anim: 'airAttack', dur: 0.56, dmg: 92, kb: 92, lift: 42, stun: 0.6, hitstop: 0.12,
    shake: 2.4, reach: 10, arc: 2.6, cancel: 2, lunge: 0, cityPower: 60, cityR: 10, sfx: 'heavy',
    knockdown: true, heavyFx: true,
  },
  slam: { name: 'slam', dmg: 74, kb: 84, lift: 52, stun: 0.6, hitstop: 0.12, shake: 3.4, knockdown: true, sfx: 'heavy', heavyFx: true },
};

export const TUNING = {
  run: 50,
  walk: 24,
  accel: 430,
  decel: 560,
  airAccel: 160,
  jumpHeight: 31,
  fallGravity: 1.35,
  dashSpeed: 128,
  dashTime: 0.23,
  dashCooldown: 0.5,
  dashInvuln: 0.16,
  bufferTime: 0.24,
  specialCost: 0.42,
  energyRegen: 0.045,
  rageFromDealt: 1 / 1050,
  rageFromTaken: 1 / 720,
  climbSpeed: 30,
};
