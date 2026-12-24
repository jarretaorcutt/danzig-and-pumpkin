// Real recordings for the most important effects: short mp3 files made by tools/make-sfx.py, built into the page.
// Nothing here blocks: files are decoded one after another once the audio context exists, and until a sound is
// ready (or if it cannot be decoded) the synthesized recipe in sfx.js plays instead.
// The recordings are licensed separately from the code: see assets/sfx/NOTICE.md.

import punch0 from '../../assets/sfx/punch_0.mp3';
import punch1 from '../../assets/sfx/punch_1.mp3';
import punch2 from '../../assets/sfx/punch_2.mp3';
import punch3 from '../../assets/sfx/punch_3.mp3';
import heavy0 from '../../assets/sfx/heavy_0.mp3';
import heavy1 from '../../assets/sfx/heavy_1.mp3';
import heavy2 from '../../assets/sfx/heavy_2.mp3';
import step0 from '../../assets/sfx/step_0.mp3';
import step1 from '../../assets/sfx/step_1.mp3';
import step2 from '../../assets/sfx/step_2.mp3';
import step3 from '../../assets/sfx/step_3.mp3';
import whoosh0 from '../../assets/sfx/whoosh_0.mp3';
import whoosh1 from '../../assets/sfx/whoosh_1.mp3';
import whoosh2 from '../../assets/sfx/whoosh_2.mp3';
import crumble0 from '../../assets/sfx/crumble_0.mp3';
import crumble1 from '../../assets/sfx/crumble_1.mp3';
import crumble2 from '../../assets/sfx/crumble_2.mp3';
import crumble3 from '../../assets/sfx/crumble_3.mp3';
import crumble4 from '../../assets/sfx/crumble_4.mp3';
import land0 from '../../assets/sfx/land_0.mp3';
import land1 from '../../assets/sfx/land_1.mp3';
import jump0 from '../../assets/sfx/jump_0.mp3';
import block0 from '../../assets/sfx/block_0.mp3';
import block1 from '../../assets/sfx/block_1.mp3';
import grab0 from '../../assets/sfx/grab_0.mp3';
import throw0 from '../../assets/sfx/throw_0.mp3';
import collapse0 from '../../assets/sfx/collapse_0.mp3';
import collapse1 from '../../assets/sfx/collapse_1.mp3';
import collapse2 from '../../assets/sfx/collapse_2.mp3';
import explosion0 from '../../assets/sfx/explosion_0.mp3';
import explosion1 from '../../assets/sfx/explosion_1.mp3';
import explosion2 from '../../assets/sfx/explosion_2.mp3';
import charge0 from '../../assets/sfx/charge_0.mp3';
import roarDanzig0 from '../../assets/sfx/roar_danzig_0.mp3';
import roarPumpkin0 from '../../assets/sfx/roar_pumpkin_0.mp3';
import roarKitty0 from '../../assets/sfx/roar_kitty_0.mp3';
import roarAtreyu0 from '../../assets/sfx/roar_atreyu_0.mp3';
import roarShiloh0 from '../../assets/sfx/roar_shiloh_0.mp3';
import roarKyla0 from '../../assets/sfx/roar_kyla_0.mp3';
import roarTessie0 from '../../assets/sfx/roar_tessie_0.mp3';
import roarClawdius0 from '../../assets/sfx/roar_clawdius_0.mp3';
import roarYeti0 from '../../assets/sfx/roar_yeti_0.mp3';
import roarSucktron0 from '../../assets/sfx/roar_sucktron_0.mp3';
import beamStart0 from '../../assets/sfx/beam_start_0.mp3';
import beamLoop0 from '../../assets/sfx/beam_loop_0.mp3';
import projectile0 from '../../assets/sfx/projectile_0.mp3';
import projectile1 from '../../assets/sfx/projectile_1.mp3';
import sonic0 from '../../assets/sfx/sonic_0.mp3';
import tankFire0 from '../../assets/sfx/tank_fire_0.mp3';
import tankFire1 from '../../assets/sfx/tank_fire_1.mp3';
import heliLoop0 from '../../assets/sfx/heli_loop_0.mp3';
import missile0 from '../../assets/sfx/missile_0.mp3';
import glass0 from '../../assets/sfx/glass_0.mp3';
import glass1 from '../../assets/sfx/glass_1.mp3';
import splash0 from '../../assets/sfx/splash_0.mp3';
import splash1 from '../../assets/sfx/splash_1.mp3';
import vacuumLoop0 from '../../assets/sfx/vacuum_loop_0.mp3';
import rage0 from '../../assets/sfx/rage_0.mp3';
import ko0 from '../../assets/sfx/ko_0.mp3';
import squeak0 from '../../assets/sfx/squeak_0.mp3';
import squeak1 from '../../assets/sfx/squeak_1.mp3';
import carCrush0 from '../../assets/sfx/car_crush_0.mp3';
import carCrush1 from '../../assets/sfx/car_crush_1.mp3';
import ambCity0 from '../../assets/sfx/amb_city_0.mp3';
import ambWinter0 from '../../assets/sfx/amb_winter_0.mp3';

/** name -> data URLs, one per variant, in the order they are decoded (most needed first). */
const FILES = {
  punch: [punch0, punch1, punch2, punch3],
  heavy: [heavy0, heavy1, heavy2],
  step: [step0, step1, step2, step3],
  whoosh: [whoosh0, whoosh1, whoosh2],
  crumble: [crumble0, crumble1, crumble2, crumble3, crumble4],
  land: [land0, land1],
  jump: [jump0],
  block: [block0, block1],
  grab: [grab0],
  throw: [throw0],
  collapse: [collapse0, collapse1, collapse2],
  explosion: [explosion0, explosion1, explosion2],
  charge: [charge0],
  roar_danzig: [roarDanzig0],
  roar_pumpkin: [roarPumpkin0],
  roar_kitty: [roarKitty0],
  roar_atreyu: [roarAtreyu0],
  roar_shiloh: [roarShiloh0],
  roar_kyla: [roarKyla0],
  roar_tessie: [roarTessie0],
  roar_clawdius: [roarClawdius0],
  roar_yeti: [roarYeti0],
  roar_sucktron: [roarSucktron0],
  beam_start: [beamStart0],
  beam_loop: [beamLoop0],
  projectile: [projectile0, projectile1],
  sonic: [sonic0],
  tank_fire: [tankFire0, tankFire1],
  heli_loop: [heliLoop0],
  missile: [missile0],
  glass: [glass0, glass1],
  splash: [splash0, splash1],
  vacuum_loop: [vacuumLoop0],
  rage: [rage0],
  ko: [ko0],
  squeak: [squeak0, squeak1],
  car_crush: [carCrush0, carCrush1],
  amb_city: [ambCity0],
  amb_winter: [ambWinter0],
};

/** Loops: seconds between the loop points. Each file repeats itself for LOOP_PAD before the first point. */
const LOOPS = { beam_loop: 2.0, heli_loop: 2.0046, vacuum_loop: 2.0, amb_city: 12.0, amb_winter: 14.0 };
const LOOP_PAD = 0.1;
/**
 * A panner plays a mono file 3 dB quieter than a stereo one. These effects are mono files that replace stereo
 * ones, so they get that back; the others were mono before and keep the level they always had.
 */
const WAS_STEREO = new Set(['heavy', 'crumble', 'land', 'charge', 'beam_start', 'beam_loop', 'sonic', 'tank_fire', 'heli_loop', 'glass',
  'splash', 'vacuum_loop', 'rage', 'car_crush', ...Object.keys(FILES).filter((n) => n.startsWith('roar_'))]);

export const isSampled = (name) => name in FILES;

function bytes(url) {
  // atob, not fetch: works on file:// pages everywhere.
  const s = atob(url.slice(url.indexOf(',') + 1));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out.buffer;
}

/** Some decoders keep the mp3 encoder's silent lead-in (up to 50 ms): find where the sound really starts. */
function leadIn(buffer) {
  const d = buffer.getChannelData(0);
  const end = Math.min(d.length, Math.floor(buffer.sampleRate * 0.08));
  let i = 0;
  while (i < end && Math.abs(d[i]) < 0.0015) i++;
  return i < end ? Math.max(0, i / buffer.sampleRate - 0.001) : 0;
}

/**
 * createSampleBank(): load(ctx, onReady) starts decoding in the background (safe to call again);
 * pick(name) returns { buffer, start, loop: [from, to] | null, pannedGain } for a random decoded variant, or null.
 */
export function createSampleBank() {
  const ready = new Map(); // name -> [{ buffer, start, loop, pannedGain }]
  const last = new Map();
  const stats = { decoded: 0, failed: [], total: Object.values(FILES).reduce((n, f) => n + f.length, 0), plays: {} };
  let loading = null;
  let stopped = false;

  async function run(ctx, onReady) {
    for (const [name, files] of Object.entries(FILES)) {
      const list = [];
      for (const [i, url] of files.entries()) {
        if (stopped) return;
        try {
          const buffer = await ctx.decodeAudioData(bytes(url));
          const loop = LOOPS[name] ? [LOOP_PAD, Math.min(buffer.duration, LOOP_PAD + LOOPS[name])] : null;
          const pannedGain = buffer.numberOfChannels === 1 && WAS_STEREO.has(name) ? Math.SQRT2 : 1;
          list.push({ buffer, start: loop ? LOOP_PAD : leadIn(buffer), loop, pannedGain });
          stats.decoded++;
        } catch (err) {
          stats.failed.push(`${name}_${i}: ${err && err.message}`);
        }
      }
      if (stopped) return;
      if (list.length) {
        ready.set(name, list);
        onReady?.(name);
      }
    }
  }

  return {
    stats,
    load(ctx, onReady) {
      loading ??= run(ctx, onReady).catch((err) => { console.warn('[audio] samples', err); });
      return loading;
    },
    has: (name) => ready.has(name),
    pick(name) {
      const list = ready.get(name);
      if (!list) return null;
      let v = Math.floor(Math.random() * list.length);
      if (list.length > 1 && v === last.get(name)) v = (v + 1) % list.length;
      last.set(name, v);
      stats.plays[name] = (stats.plays[name] || 0) + 1;
      return list[v];
    },
    stop() { stopped = true; ready.clear(); },
  };
}
