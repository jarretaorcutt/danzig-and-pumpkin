// The monster roster's bodies and animation. See ARCHITECTURE.md for the MonsterModel contract.
import { rosterById } from './roster.js';
import { MeshBuilder } from './lib/builder.js';
import { buildShells, FUR_SHELLS } from './lib/fur.js';
import { Monster } from './model.js';
import { outfitFor } from './costumes.js';
import danzig from './species/danzig.js';
import pumpkin from './species/pumpkin.js';
import kitty from './species/kitty.js';
import atreyu from './species/atreyu.js';
import shiloh from './species/shiloh.js';
import kyla from './species/kyla.js';
import tessie from './species/tessie.js';
import clawdius from './species/clawdius.js';
import yeti from './species/yeti.js';
import sucktron from './species/sucktron.js';

const SPECIES = { danzig, pumpkin, kitty, atreyu, shiloh, kyla, tessie, clawdius, yeti, sucktron };

const QUALITY = {
  high: { voxel: 1, tufts: 1 },
  medium: { voxel: 1.14, tufts: 0.7 },
  low: { voxel: 1.36, tufts: 0.4 },
};

const cache = new Map();

export function geometryFor(id, quality) {
  const species = SPECIES[id] || SPECIES.danzig;
  const q = QUALITY[quality] || QUALITY.high;
  const key = `${species.id}:${QUALITY[quality] ? quality : 'high'}`;
  let geo = cache.get(key);
  if (geo) return geo;
  const boneIndex = {};
  species.skeleton.forEach(([name], i) => { boneIndex[name] = i; });
  const ctx = {
    q,
    boneIndex,
    mesh: new MeshBuilder(boneIndex),
    eyes: new MeshBuilder(boneIndex, 'aEye'),
    glass: new MeshBuilder(boneIndex),
  };
  species.build(ctx);
  geo = {
    body: ctx.mesh.build(),
    eyes: ctx.eyes.count ? ctx.eyes.build() : null,
    glass: ctx.glass.count ? ctx.glass.build() : null,
    triangles: ctx.mesh.triangles + ctx.eyes.triangles + ctx.glass.triangles,
    tags: Int8Array.from(ctx.mesh.F), // what each vertex is, for the costumes: 0 hard part, 1 clay, 2 tail, 3 ear, -1 tuft
  };
  geo.fur = buildShells(species, ctx.mesh, geo.body, FUR_SHELLS[quality] ?? FUR_SHELLS.high);
  cache.set(key, geo);
  return geo;
}

export function prewarmMonster(id, quality = 'high') {
  geometryFor(id, quality);
}

/** costume: an id from wardrobe.js, or null for the normal look. */
export function createMonster(id, { variant = 0, quality = 'high', costume = null } = {}) {
  const species = SPECIES[id] || SPECIES.danzig;
  const q = QUALITY[quality] ? quality : 'high';
  const geo = geometryFor(species.id, q);
  const monster = new Monster(species, geo, rosterById(species.id), variant, q, (name) => outfitFor(species, geo, name, q));
  if (costume) monster.setCostume(costume);
  return monster;
}
