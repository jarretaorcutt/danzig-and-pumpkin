// What costumes there are, how each one is earned, and the saved progress that earns them. Plain data and rules:
// the shapes are made in costumes.js.
import { ROSTER, rosterById } from './roster.js';
import { CITIES, cityById } from '../world/cities.js';
import { STORY, DIFFICULTIES } from '../core/constants.js';
import { moneyWords } from '../core/money.js';

/**
 * monster id -> costumes, in the order the select screen shows them. No `goal` = open from the start.
 * goal kinds: city (win a fight there), stage (clear that story stage), story (finish it on this difficulty or harder),
 * as (win a fight as this monster), buildings / throws / ultimates (running totals), score (in one Rampage).
 */
export const COSTUMES = {
  danzig: [
    { id: 'punk', name: 'Punk Rocker', note: 'Studs, spikes and a pink mohawk. The attitude was already there.' },
    { id: 'elf', name: 'Grumpy Elf', note: 'Santa asked. Danzig said no. Danzig is wearing it anyway.', goal: { city: 'northpole' } },
    { id: 'magician', name: 'The Great Danzini', note: 'Top hat, cape, and a trick where your sandwich vanishes.', goal: { story: 'hard' } },
  ],
  pumpkin: [
    { id: 'puffer', name: 'Puffer Pup', note: 'A puffy jacket for a puffy puppy.' },
    { id: 'showgirl', name: 'Jackpot Showgirl', note: 'Feathers, sparkle and a slot-machine print.', goal: { stage: 1 } },
    { id: 'rodeo', name: 'Reno Rodeo', note: 'This town is big enough for exactly one Pumpkin.', goal: { buildings: 40 } },
  ],
  kitty: [
    { id: 'gi', name: 'Black Belt', note: 'The official uniform of Kitty Fu.' },
    { id: 'hoodie', name: 'Robo Hoodie', note: 'San Francisco start-up casual, with robot goggles.', goal: { city: 'sanfrancisco' } },
    { id: 'luau', name: 'Beach Boss', note: 'On holiday. Still no last name.', goal: { ultimates: 12 } },
  ],
  atreyu: [
    { id: 'super', name: 'Super Addy', note: 'Ears like these were made for flying.' },
    { id: 'patrol', name: 'Ski Patrol', note: 'First on the slopes, last to drop the ball.', goal: { stage: 4 } },
    { id: 'skipper', name: 'Skipper', note: 'Captain of the good ship Addy-Roo.', goal: { city: 'tahoe' } },
  ],
  shiloh: [
    { id: 'flower', name: 'Flower Child', note: 'Peace, love and somebody else\u2019s squeaky toy.' },
    { id: 'burglar', name: 'Toy Burglar', note: 'The sack is full. Nobody saw anything.', goal: { throws: 20 } },
    { id: 'santa', name: 'Santa Paws', note: 'Gives toys back once a year. Most of them.', goal: { score: 30000 } },
  ],
  kyla: [
    { id: 'trail', name: 'Trail Boss', note: 'Bandana, backpack and boundless energy.' },
    { id: 'lifeguard', name: 'Lake Lifeguard', note: 'No running by the lake. Bouncing is fine.', goal: { stage: 3 } },
    { id: 'baller', name: 'Slam Dunk', note: 'Vertical leap: yes.', goal: { buildings: 100 } },
  ],
  tessie: [
    { id: 'ski', name: 'Apr\u00e8s Lake', note: 'A cosy beanie and a scarf for a very long neck.' },
    { id: 'luau', name: 'Luau Legend', note: 'Island life, one lake over.', goal: { city: 'tahoe' } },
    { id: 'floatie', name: 'Pool Floatie', note: 'She can swim. She just likes the duck.', goal: { as: 'tessie' } },
  ],
  clawdius: [
    { id: 'chef', name: 'Chowder Chef', note: 'Today\u2019s special is not crab. It is never crab.' },
    { id: 'pirate', name: 'Captain Claw', note: 'Half emperor, half pirate, all pinch.', goal: { as: 'clawdius' } },
    { id: 'miner', name: 'Gold Rush', note: 'There is gold in those hills, and he can dig sideways.', goal: { stage: 2 } },
  ],
  yeti: [
    { id: 'dealer', name: 'House Dealer', note: 'The house always wins. So does the Yeti.' },
    { id: 'patrol', name: 'Ski Patrol', note: 'He IS the avalanche warning.', goal: { city: 'mountrose' } },
    { id: 'aloha', name: 'Aloha Snowball', note: 'Two weeks in the sun. He melted a little.', goal: { story: 'easy' } },
  ],
  sucktron: [
    { id: 'vacquero', name: 'The Vac-quero', note: 'Dust never settles on this ranch.' },
    { id: 'jingle', name: 'Jingle-Tron', note: 'Cleans up after Christmas. And during.', goal: { as: 'sucktron' } },
    { id: 'jackpot', name: 'Jackpot 9000', note: 'Solid gold. Pays out in lint.', goal: { score: 100000 } },
  ],
};

export const costumesOf = (monster) => COSTUMES[monster] || [];
export const costumeOf = (monster, id) => costumesOf(monster).find((c) => c.id === id) || null;

const title = (s) => s.toLowerCase().replace(/(^|[\s-])[a-z]/g, (m) => m.toUpperCase());

/** The goal in words, for the select screen. */
export function goalText(goal) {
  if (!goal) return '';
  if (goal.city) return `Win a fight in ${goal.city === 'northpole' ? 'the ' : ''}${title(cityById(goal.city).name)}`.replace('in the North', 'at the North').replace('in Mount', 'on Mount').replace('in Lake', 'at Lake');
  if (goal.stage) return `Clear story stage ${goal.stage}: ${title(cityById(STORY[goal.stage - 1].city).name)}`;
  if (goal.story) return goal.story === 'easy' ? 'Finish the story' : `Finish the story on ${goal.story}`;
  if (goal.as) return `Win a fight as ${title(rosterById(goal.as).name)}`;
  if (goal.buildings) return `Topple ${goal.buildings} buildings`;
  if (goal.throws) return `Throw ${goal.throws} things`;
  if (goal.ultimates) return `Use ${goal.ultimates} ultimates`;
  if (goal.score) return `Do ${moneyWords(goal.score)} of damage in one Rampage`;
  return '';
}

const COUNTS = ['buildings', 'throws', 'ultimates', 'score'];

/** How far along a counted goal is, e.g. "12 / 40"; '' for the others. */
export function goalProgress(goal, progress) {
  const key = COUNTS.find((k) => goal?.[k]);
  if (!key) return '';
  const f = key === 'score' ? moneyWords : (n) => Math.floor(n).toLocaleString('en-US'); // points are shown in dollars
  return `${f(Math.min(progress?.[key] || 0, goal[key]))} / ${f(goal[key])}`;
}

function reached(goal, p) {
  if (!goal) return true;
  if (goal.city) return p.cities.includes(goal.city);
  if (goal.stage) return p.stages.includes(goal.stage);
  if (goal.story) return p.story >= DIFFICULTIES.indexOf(goal.story) + 1;
  if (goal.as) return p.as.includes(goal.as);
  const key = COUNTS.find((k) => goal[k]);
  return !!key && p[key] >= goal[key];
}

/**
 * Saved progress from any version, or none at all, made whole. Works in place, so the live object stays the same one.
 * { cities, stages, as: lists; story: 0 none, 1 easy, 2 normal, 3 hard; buildings, throws, ultimates, score: numbers;
 *   fresh: 'monster:costume' keys earned in the last match that earned any }
 */
export function cleanProgress(p) {
  if (!p || typeof p !== 'object' || Array.isArray(p)) p = {};
  const list = (key, ok) => { p[key] = Array.isArray(p[key]) ? [...new Set(p[key].filter(ok))] : []; };
  list('cities', (id) => CITIES.some((c) => c.id === id));
  list('stages', (n) => Number.isInteger(n) && n >= 1 && n <= STORY.length);
  list('as', (id) => ROSTER.some((m) => m.id === id));
  list('fresh', (key) => typeof key === 'string' && !!costumeOf(...key.split(':')));
  for (const key of ['story', ...COUNTS]) p[key] = Math.max(0, Number.isFinite(p[key]) ? p[key] : 0);
  return p;
}

/** The costume each monster wore last, { monster: costume id }, without anything that does not exist. */
export function cleanWear(w) {
  const out = {};
  if (w && typeof w === 'object') for (const { id } of ROSTER) if (costumeOf(id, w[id])) out[id] = w[id];
  return out;
}

const EMPTY = cleanProgress(null);

export function isUnlocked(monster, id, progress) {
  if (!id) return true;
  const c = costumeOf(monster, id);
  return !!c && reached(c.goal, progress ? cleanProgress(progress) : EMPTY);
}

const allOpen = (p) => Object.entries(COSTUMES).flatMap(([m, list]) => list.filter((c) => reached(c.goal, p)).map((c) => `${m}:${c.id}`));

/**
 * Add a finished match to the progress. match: { mode, city, stage (1..), won, difficulty, winners: monster ids of the
 * humans who won, buildings, throws, ultimates (by humans), score }. Returns what it unlocked: [{ monster, id, name }].
 */
export function recordMatch(progress, match) {
  const p = cleanProgress(progress), before = new Set(allOpen(p));
  const add = (list, v) => { if (!list.includes(v)) list.push(v); };
  p.buildings += match.buildings || 0;
  p.throws += match.throws || 0;
  p.ultimates += match.ultimates || 0;
  if (match.mode === 'rampage') p.score = Math.max(p.score, match.score || 0);
  else if (match.won) {
    add(p.cities, match.city);
    for (const id of match.winners || []) add(p.as, id);
    if (match.mode === 'story') {
      add(p.stages, match.stage);
      if (match.stage === STORY.length) p.story = Math.max(p.story, DIFFICULTIES.indexOf(match.difficulty) + 1);
    }
  }
  const fresh = allOpen(p).filter((key) => !before.has(key));
  if (fresh.length) p.fresh = fresh;
  return fresh.map((key) => { const [monster, id] = key.split(':'); return { monster, id, name: costumeOf(monster, id).name }; });
}

/** What a computer player turns up in: usually nothing special, sometimes a costume that is already unlocked. */
export function cpuCostume(monster, progress, rand = Math.random) {
  if (rand() > 0.4) return null;
  const open = costumesOf(monster).filter((c) => isUnlocked(monster, c.id, progress));
  return open.length ? open[Math.floor(rand() * open.length)].id : null;
}
