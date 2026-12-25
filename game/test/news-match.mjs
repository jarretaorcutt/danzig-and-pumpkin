// Plays scripted matches in the real game and prints every line the reporter says, with its time and cause, so the
// pacing can be judged. Also prints a fingerprint of each fight: it must not change when the reporter is turned off.
//   node test/news-match.mjs [name,name] [--quiet] [--compare] [--no-build]
// --compare plays every match twice, reporter on and off, and fails if the fights differ.
import { execFileSync } from 'node:child_process';
import { open } from './harness.mjs';

const args = process.argv.slice(2);
const only = (args.find((a) => !a.startsWith('--')) || '').split(',').filter(Boolean);
const quiet = args.includes('--quiet'), compare = args.includes('--compare');
const OUT = 'test/out/news-match.html';
if (!args.includes('--no-build')) execFileSync('node', ['build.mjs', '--entry', 'src/main.js', '--out', OUT], { stdio: 'inherit' });

const list = (humans, ...ids) => ids.map((monster, i) => ({ monster, control: i < humans ? `p${i + 1}` : 'cpu' }));
const MATCHES = {
  versus: { mode: 'versus', city: 'reno', difficulty: 'hard', players: list(0, 'danzig', 'pumpkin') },
  villains: { mode: 'versus', city: 'tahoe', difficulty: 'normal', players: list(0, 'tessie', 'yeti') },
  ffa: { mode: 'ffa', city: 'sanfrancisco', difficulty: 'normal', players: list(0, 'kitty', 'shiloh', 'atreyu', 'clawdius') },
  rampage: { mode: 'rampage', city: 'northpole', difficulty: 'easy', players: list(1, 'kyla') },
  story: { mode: 'story', stage: 0, difficulty: 'easy', players: list(1, 'pumpkin'), skipCard: true },
};

async function play(name, reporter) {
  const t = await open(OUT, { width: 480, height: 270, query: '?autotest=1' });
  try {
    await t.page.evaluate(() => window.__game.ready);
    const r = await t.page.evaluate((config, setting) => {
      const g = window.__game;
      g.engine.settings.reporter = setting;
      g.setManual(true);
      g.start(config);
      let hash = 2166136261;
      const mix = (v) => { hash = Math.imul(hash ^ Math.round(v * 100), 16777619) >>> 0; };
      let frames = 0;
      const human = config.players[0].control === 'p1';
      while (g.engine.ui.screen !== 'results' && frames < 60 * 260) {
        if (human) {
          const i = Math.floor(frames / 20), a = i * 0.21;
          g.press(0, { x: Math.sin(a), y: Math.cos(a), light: i % 3 === 0, heavy: i % 5 === 1, grab: i % 17 === 2, jump: i % 11 === 3, special: i % 23 === 4, ultimate: i % 29 === 5 }, 12);
        }
        for (let k = 0; k < 20; k++) g.engine.tick(1 / 60);
        frames += 20;
        for (const f of g.engine.match.fighters) { mix(f.pos.x); mix(f.pos.y); mix(f.pos.z); mix(f.hp); mix(f.rage); }
        mix(g.engine.match.score);
        if (frames % 600 === 0) g.engine.draw();
      }
      g.engine.draw();
      const s = g.snapshot();
      return {
        hash: hash.toString(16), frames, screen: s.screen, time: s.time, score: s.score, errors: s.errors,
        log: g.engine.match?.news?.log || [], page: g.engine.match?.results?.page || null, title: g.engine.match?.results?.title,
        bill: g.engine.match?.results?.bill,
      };
    }, MATCHES[name], reporter);
    r.errors.push(...t.errors);
    return r;
  } finally { await t.close(); }
}

const names = Object.keys(MATCHES).filter((n) => !only.length || only.includes(n));
let failed = 0;
const jobs = names.flatMap((n) => (compare ? [[n, 'voice'], [n, 'off']] : [[n, 'voice']]));
const results = {};
const worker = async () => { for (let j; (j = jobs.shift());) results[j.join(':')] = await play(...j); };
await Promise.all([worker(), worker(), worker(), worker()]);
for (const n of names) {
  const r = results[`${n}:voice`], log = r.log;
  console.log(`\n=== ${n}: ${r.title} after ${(r.frames / 60).toFixed(0)} s, fight ${r.hash}, ${log.length} lines`);
  if (!quiet) for (const e of log) console.log(`${e.t.toFixed(1).padStart(6)} ${('+' + e.wait.toFixed(1)).padStart(6)}  ${`${e.cause}${e.cut ? ' (cut in)' : ''}`.padEnd(26)} ${e.text}`);
  const texts = log.map((e) => e.line), twice = texts.filter((x, i) => texts.indexOf(x) !== i);
  const raw = log.filter((e) => /[{}]|undefined|NaN|null/.test(e.text));
  if (twice.length) { failed++; console.log('FAIL said twice:', twice); }
  if (raw.length) { failed++; console.log('FAIL not filled in:', raw.map((e) => e.text)); }
  if (r.screen !== 'results') { failed++; console.log('FAIL never ended'); }
  if (r.errors.length) { failed++; console.log('FAIL errors', r.errors.slice(0, 4)); }
  if (r.page && !quiet) console.log('front page:', JSON.stringify(r.page, null, 1));
  if (compare) {
    const same = results[`${n}:off`].hash === r.hash && !results[`${n}:off`].log.length;
    if (!same) failed++;
    console.log(same ? 'ok   same fight with the reporter off' : `FAIL differs with the reporter off (${results[`${n}:off`].hash})`);
  }
}
process.exit(failed ? 1 : 0);
