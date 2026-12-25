// The costume rules without a browser: every costume can be earned, old saves survive.
//   node test/wardrobe.mjs
import assert from 'node:assert/strict';
import { COSTUMES, cleanProgress, cleanWear, costumesOf, cpuCostume, goalText, isUnlocked, recordMatch } from '../src/monsters/wardrobe.js';
import { ROSTER } from '../src/monsters/roster.js';
import { STORY } from '../src/core/constants.js';

const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
const { loadSettings, storeSettings } = await import('../src/core/settings.js');

// ---- every monster has at least three, exactly one of them open from the start, each with a goal in words
for (const { id } of ROSTER) {
  const list = costumesOf(id);
  assert.ok(list.length >= 3, `${id} has ${list.length}`);
  assert.equal(list.filter((c) => !c.goal).length, 1, id);
  assert.equal(list.filter((c) => isUnlocked(id, c.id, null)).length, 1, `${id} at the start`);
  for (const c of list) if (c.goal) assert.ok(goalText(c.goal).length > 8, `${id} ${c.id}`);
}

// ---- saves from before 2.1, and broken ones
for (const old of [null, '{"music":0.2,"quality":"low"}', '{"music":0.2,"progress":7,"wear":[1]}', '{"music":0.2,"progress":{"cities":"reno","score":"x","stages":[1,1,99]},"wear":{"danzig":"nope","kitty":"gi"}}', 'not json']) {
  if (old === null) store.clear(); else store.set('dp_settings_v1', old);
  const s = loadSettings();
  assert.ok(Array.isArray(s.progress.cities) && s.progress.score === 0 && !s.wear.danzig, old);
  if (old?.startsWith('{')) assert.equal(s.music, 0.2);
}
store.clear();
const live = loadSettings(), same = live.progress;
recordMatch(live.progress, { mode: 'versus', city: 'northpole', won: true, winners: ['danzig'], buildings: 3 });
storeSettings(live, { progress: live.progress, music: 0.4 });
assert.equal(live.progress, same, 'the live object stays the same one');
assert.deepEqual(loadSettings().progress, live.progress, 'saved and read back');
assert.ok(isUnlocked('danzig', 'elf', loadSettings().progress));

// ---- one family's career unlocks everything, and each costume is announced once
const p = cleanProgress(null), won = [];
const play = (m) => won.push(...recordMatch(p, { won: true, winners: [], buildings: 0, throws: 0, ultimates: 0, score: 0, difficulty: 'normal', ...m }).map((u) => `${u.monster}:${u.id}`));
play({ mode: 'versus', city: 'tahoe', won: false });
assert.equal(won.length, 0, 'losing wins nothing');
play({ mode: 'rampage', city: 'northpole', score: 500 });
assert.equal(won.length, 0, 'a Rampage is not a won fight');
STORY.forEach((s, i) => play({ mode: 'story', city: s.city, stage: i + 1, winners: ['danzig'] }));
play({ mode: 'story', city: 'reno', stage: STORY.length, difficulty: 'hard', winners: ['pumpkin'] });
for (const city of ['reno', 'sanfrancisco', 'tahoe', 'mountrose', 'northpole']) play({ mode: 'versus', city });
for (const { id } of ROSTER) play({ mode: 'versus', city: 'reno', winners: [id] });
play({ mode: 'rampage', city: 'reno', score: 200000, buildings: 150, throws: 40, ultimates: 20 });
const all = Object.entries(COSTUMES).flatMap(([m, list]) => list.filter((c) => c.goal).map((c) => `${m}:${c.id}`));
assert.deepEqual([...won].sort(), all.sort());

// ---- computer players only wear what is open, and mostly nothing
let dressed = 0;
for (let i = 0; i < 4000; i++) {
  const { id } = ROSTER[i % ROSTER.length], c = cpuCostume(id, null);
  if (c) { dressed++; assert.ok(isUnlocked(id, c, null)); }
}
assert.ok(dressed > 1200 && dressed < 2000, `${dressed} of 4000 dressed up`);
assert.deepEqual(cleanWear({ danzig: 'punk', nobody: 'x' }), { danzig: 'punk' });
console.log(`wardrobe: ${Object.values(COSTUMES).flat().length} costumes, all rules ok`);
