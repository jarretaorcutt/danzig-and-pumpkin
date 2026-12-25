// Navigation test: reaches ui:start for every mode using only input:menu events and checks the config,
// then covers pause / results / story / options events, the mouse path and the touch controls.
//   node test/ui-nav.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { open } from './harness.mjs';

execFileSync('node', ['build.mjs', '--entry', 'test/ui-harness.entry.js', '--out', 'test/out/ui-harness.html', '--stubs', 'monsters,world,fx,audio'], { stdio: 'inherit' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t = await open('test/out/ui-harness.html', { width: 1280, height: 720 });
const { page } = t;
let passed = 0;
const failures = [];

async function fresh() {
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.__ready);
  await page.evaluate(() => window.__t.ui.show('title'));
  await sleep(90);
}
async function press(seq) {
  for (const token of seq.split(/\s+/).filter(Boolean)) {
    const [action, slot] = token.split(':');
    await page.evaluate((a, s) => window.__t.menu(a, s), action, Number(slot || 0));
    await sleep(75);
  }
}
const screen = () => page.evaluate(() => window.__t.ui.screen);
const events = (name) => page.evaluate((n) => window.__t.log.filter((e) => e[0] === n).map((e) => e[1]), name);
const allEvents = () => page.evaluate(() => window.__t.log.map((e) => e[0]));
const show = (name, data) => page.evaluate((n, d) => window.__t.ui.show(n, d), name, data);

async function test(name, fn) {
  try {
    await fresh();
    await fn();
    passed++;
    console.log('  ok  ', name);
  } catch (err) {
    failures.push(name);
    console.log('  FAIL', name, '\n       ', err.message.split('\n').slice(0, 12).join('\n        '));
  }
}

const p = (monster, control) => ({ monster, control });
async function expectStart(expected) {
  const starts = await events('ui:start');
  assert.equal(starts.length, 1, `expected exactly one ui:start, got ${starts.length} (screen: ${await screen()})`);
  // computer players sometimes dress up on their own: that has a case of its own below
  const players = starts[0].players.map(({ costume, ...rest }) => (costume && rest.control !== 'cpu' ? { ...rest, costume } : rest));
  assert.deepEqual({ ...starts[0], players }, expected);
}

await test('story as Danzig (all confirms)', async () => {
  await press('confirm confirm');
  assert.equal(await screen(), 'select');
  await press('confirm confirm');
  assert.equal(await screen(), 'city');
  await press('confirm');
  await expectStart({ mode: 'story', players: [p('danzig', 'p1')], city: 'reno', difficulty: 'normal' });
});

await test('story as Pumpkin, easy; villains cannot be picked', async () => {
  await press('confirm confirm right right right right right right'); // past Kyla, over the villains, back to danzig
  await press('right'); // pumpkin
  await press('confirm confirm');
  await press('up left down confirm');
  await expectStart({ mode: 'story', players: [p('pumpkin', 'p1')], city: 'reno', difficulty: 'easy' });
  const saved = await page.evaluate(() => window.__t.saved);
  assert.deepEqual(saved, [{ difficulty: 'easy' }]);
});

await test('versus against the CPU', async () => {
  await press('confirm down confirm confirm confirm confirm');
  assert.equal(await screen(), 'city');
  await press('confirm confirm');
  await expectStart({ mode: 'versus', players: [p('danzig', 'p1'), p('pumpkin', 'cpu')], city: 'reno', difficulty: 'normal' });
});

await test('versus, two humans, San Francisco, hard', async () => {
  await press('confirm down confirm');
  await press('start:1'); // second player joins
  await press('right right right right right right confirm'); // P1 takes Tessie
  await press('right:1 right:1 right:1 right:1 right:1 right:1 confirm:1'); // P2 moves from Pumpkin to Clawdius
  await press('confirm'); // NEXT
  assert.equal(await screen(), 'city');
  await press('right confirm up right down confirm');
  await expectStart({ mode: 'versus', players: [p('tessie', 'p1'), p('clawdius', 'p2')], city: 'sanfrancisco', difficulty: 'hard' });
});

await test('versus: NEXT waits for a human player 2', async () => {
  await press('confirm down confirm start:1 confirm'); // P1 locks, P2 has not
  await press('confirm'); // P1 presses NEXT
  assert.equal(await screen(), 'select');
  await press('confirm:1 confirm');
  assert.equal(await screen(), 'city');
});

await test('free-for-all, four monsters', async () => {
  await press('confirm down down confirm confirm confirm confirm confirm confirm');
  assert.equal(await screen(), 'city');
  await press('confirm confirm');
  const [cfg] = await events('ui:start');
  assert.equal(cfg.mode, 'ffa');
  assert.equal(cfg.players.length, 4);
  assert.deepEqual(cfg.players.map((x) => x.control), ['p1', 'cpu', 'cpu', 'cpu']);
  assert.equal(new Set(cfg.players.map((x) => x.monster)).size, 4, 'default line-up has no duplicates');
});

await test('free-for-all, three monsters, two humans (toggles via the option row)', async () => {
  await press('confirm down down confirm');
  await press('down left confirm'); // count -> 3
  await press('left confirm'); // player 2 -> human
  await press('up confirm confirm'); // P1 locks self then the CPU
  await press('confirm:1'); // P2 locks
  await press('confirm');
  assert.equal(await screen(), 'city');
  await press('start');
  const [cfg] = await events('ui:start');
  assert.deepEqual(cfg.players.map((x) => x.control), ['p1', 'p2', 'cpu']);
  assert.equal(cfg.mode, 'ffa');
  assert.equal(cfg.city, 'reno');
});

await test('rampage solo', async () => {
  await press('confirm down down down confirm confirm confirm');
  await press('confirm confirm');
  await expectStart({ mode: 'rampage', players: [p('danzig', 'p1')], city: 'reno', difficulty: 'normal' });
});

await test('rampage co-op', async () => {
  await press('confirm down down down confirm start:1 confirm confirm:1 confirm');
  await press('right confirm confirm');
  await expectStart({ mode: 'rampage', players: [p('danzig', 'p1'), p('pumpkin', 'p2')], city: 'sanfrancisco', difficulty: 'normal' });
});

await test('solo player on the arrow keys (slot 1 directions) still drives player 1', async () => {
  await press('confirm down:1 confirm right:1 confirm confirm confirm');
  await press('right:1 confirm confirm');
  await expectStart({ mode: 'versus', players: [p('pumpkin', 'p1'), p('danzig', 'cpu')], city: 'sanfrancisco', difficulty: 'normal' });
});

await test('random card resolves to a real monster', async () => {
  await press('confirm down confirm left confirm confirm confirm confirm confirm');
  const [cfg] = await events('ui:start');
  const ids = ['danzig', 'pumpkin', 'kitty', 'atreyu', 'shiloh', 'kyla', 'tessie', 'clawdius', 'yeti', 'sucktron'];
  assert.ok(ids.includes(cfg.players[0].monster), cfg.players[0].monster);
  assert.notEqual(cfg.players[0].monster, cfg.players[1].monster);
});

await test('back steps out of every level and previews are cleared', async () => {
  await press('confirm down confirm confirm');
  await press('back'); // unlock P1
  assert.equal(await screen(), 'select');
  await press('confirm confirm confirm');
  assert.equal(await screen(), 'city');
  await press('back');
  assert.equal(await screen(), 'select');
  await press('back back back');
  assert.equal(await screen(), 'menu');
  await press('back');
  assert.equal(await screen(), 'title');
  const previews = await events('ui:preview');
  assert.deepEqual(previews[0].slots, ['danzig', 'pumpkin']);
  assert.equal(previews.at(-1), null);
  const cities = await events('ui:previewCity');
  assert.equal(cities[0].cityId, 'reno');
  assert.equal(cities.at(-1), null);
  const screens = (await events('ui:screen')).map((e) => e.name);
  assert.deepEqual(screens, ['title', 'menu', 'select', 'city', 'select', 'menu', 'title']);
});

await test('one press sent as both start and confirm only counts once', async () => {
  await page.evaluate(() => {
    window.__t.menu('start');
    window.__t.menu('confirm');
  });
  assert.equal(await screen(), 'menu');
});

await test('no double ui:start while the engine is still loading', async () => {
  await press('confirm down down down confirm confirm confirm confirm confirm confirm confirm start');
  assert.equal((await events('ui:start')).length, 1);
});

await test('options change and save settings, back returns to the menu', async () => {
  await press('confirm up confirm'); // menu -> options (last item)
  assert.equal(await screen(), 'options');
  await press('left'); // music
  await press('down down down left'); // graphics
  await press('down down confirm'); // screen shake
  await press('back');
  assert.equal(await screen(), 'menu');
  assert.deepEqual(await page.evaluate(() => window.__t.saved), [{ music: 0.5 }, { quality: 'medium' }, { shake: false }]);
});

await test('how to play pages and back', async () => {
  await press('confirm up up confirm');
  assert.equal(await screen(), 'howto');
  await press('right confirm');
  assert.equal(await screen(), 'menu');
});

await test('pause: resume, restart, options round trip, quit', async () => {
  await show('hud');
  await press('back confirm up');
  assert.equal((await allEvents()).filter((n) => n.startsWith('ui:re')).length, 0, 'HUD ignores menu input');
  await show('pause', { mode: 'versus' });
  await page.evaluate(() => window.__t.menu('start'));
  assert.equal(await screen(), 'pause', 'the press that paused cannot instantly resume');
  await sleep(250);
  await press('start');
  assert.equal((await events('ui:resume')).length, 1);
  assert.equal(await screen(), 'hud');
  await show('pause', { mode: 'versus' });
  await sleep(250);
  await press('down down down confirm');
  assert.equal(await screen(), 'options');
  await press('back');
  assert.equal(await screen(), 'pause');
  await sleep(250);
  await press('up up confirm'); // the cursor returned to OPTIONS; two up is RESTART
  assert.equal((await events('ui:restart')).length, 1);
  await show('pause', { mode: 'versus' });
  await sleep(250);
  await press('up confirm'); // wraps to QUIT TO MENU
  assert.equal((await events('ui:quit')).length, 1);
  assert.equal(await screen(), 'menu');
});

await test('story intro: continue emits ui:next', async () => {
  await show('storyIntro', { title: 'Stage 1: Virginia Street', text: 'x', stage: 1, stageTotal: 5, playerId: 'danzig', foeId: 'sucktron', allyId: null, city: 'reno' });
  await press('confirm');
  assert.equal((await events('ui:next')).length, 0, 'too early to skip');
  await sleep(450);
  await press('confirm');
  assert.equal((await events('ui:next')).length, 1);
});

await test('results: mashing is ignored, then next / rematch / menu', async () => {
  const data = { mode: 'story', title: 'STAGE CLEAR', sub: '', winnerId: 'danzig', won: true, stats: [], canContinue: true, canRetry: true, score: 10, hiScore: 20, newRecord: false };
  await show('results', data);
  await press('confirm confirm confirm');
  assert.equal((await events('ui:next')).length, 0);
  await sleep(900);
  await press('confirm');
  assert.equal((await events('ui:next')).length, 1);
  await show('hud');
  await show('results', data);
  await sleep(950);
  await press('right confirm');
  assert.equal((await events('ui:rematch')).length, 1);
  await show('hud');
  await show('results', { ...data, canContinue: false });
  await sleep(950);
  await press('right confirm');
  assert.equal((await events('ui:quit')).length, 1);
  assert.equal(await screen(), 'menu');
});

await test('mouse only: title to FIGHT', async () => {
  const click = async (sel) => {
    await sleep(100);
    await page.click(sel);
  };
  await click('.dp-title');
  await click('.dp-mode[data-id="versus"]');
  await click('.dp-card[data-id="yeti"]');
  await click('.dp-card[data-id="sucktron"]');
  await click('.dp-btn[data-opt="next"]');
  await click('.dp-poster[data-city="sanfrancisco"]');
  await click('.dp-seg[data-diff="hard"]');
  await click('.dp-btn-fight');
  await expectStart({ mode: 'versus', players: [p('yeti', 'p1'), p('sucktron', 'cpu')], city: 'sanfrancisco', difficulty: 'hard' });
});

// ---- costumes
const wearing = () => page.evaluate(() => window.__t.log.filter((e) => e[0] === 'ui:preview' && e[1]).at(-1)[1].costumes);
const row = () => page.$eval('.dp-panel-left', (el) => ({ name: el.querySelector('.dp-wear strong').textContent, shut: el.querySelector('.dp-wear').classList.contains('is-shut'), line: el.querySelector('.dp-blurb').textContent }));
const setup = (progress, wear = {}) => page.evaluate((pr, w) => Object.assign(window.__t.settings, { progress: pr, wear: w }), progress, wear);
const NONE = { cities: [], stages: [], as: [], fresh: [], story: 0, buildings: 0, throws: 0, ultimates: 0, score: 0 };

await test('costume: up dresses the monster, the model shows it at once, one confirm still picks', async () => {
  await press('confirm confirm up');
  assert.deepEqual(await wearing(), [{ id: 'punk', locked: false }]);
  assert.equal((await row()).name, 'Punk Rocker');
  await press('confirm confirm confirm');
  await expectStart({ mode: 'story', players: [{ ...p('danzig', 'p1'), costume: 'punk' }], city: 'reno', difficulty: 'normal' });
  assert.deepEqual(await page.evaluate(() => window.__t.saved), [{ wear: { danzig: 'punk' } }]);
});

await test('costume: a locked one shows as a silhouette with its goal and cannot be worn', async () => {
  await setup({ ...NONE, buildings: 12 });
  await press('confirm down down down confirm right up up up');
  assert.deepEqual(await wearing(), [{ id: 'rodeo', locked: true }]);
  const r = await row();
  assert.ok(r.shut && /Topple 40 buildings/.test(r.line) && /12 \/ 40/.test(r.line), JSON.stringify(r));
  await press('confirm'); // still picks Pumpkin at once, in the last outfit that is open
  assert.deepEqual(await wearing(), [{ id: 'puffer', locked: false }]);
  await press('confirm confirm confirm');
  await expectStart({ mode: 'rampage', players: [{ ...p('pumpkin', 'p1'), costume: 'puffer' }], city: 'reno', difficulty: 'normal' });
});

await test('costume: both players choose their own, also when they are already locked in', async () => {
  await press('confirm down confirm start:1 up up:1 confirm confirm:1');
  assert.deepEqual(await wearing(), [{ id: 'punk', locked: false }, { id: 'puffer', locked: false }]);
  await press('up:1 up:1 up:1'); // P2 waits at NEXT and goes back to the normal look
  assert.deepEqual(await wearing(), [{ id: 'punk', locked: false }, null]);
  assert.equal(await screen(), 'select');
  await press('confirm confirm confirm');
  await expectStart({ mode: 'versus', players: [{ ...p('danzig', 'p1'), costume: 'punk' }, p('pumpkin', 'p2')], city: 'reno', difficulty: 'normal' });
});

await test('costume: remembered next time, except when it is no longer open', async () => {
  await setup(NONE, { danzig: 'punk', pumpkin: 'showgirl' });
  await press('confirm confirm');
  assert.deepEqual(await wearing(), [{ id: 'punk', locked: false }]);
  await press('right');
  assert.deepEqual(await wearing(), [null]);
});

await test('costume: a new one is marked until it has been looked at', async () => {
  await setup({ ...NONE, stages: [1], fresh: ['pumpkin:showgirl'] });
  await press('confirm confirm');
  assert.equal(await page.$eval('.dp-card[data-id="pumpkin"]', (el) => el.classList.contains('has-new')), true);
  await press('right up up');
  assert.deepEqual(await wearing(), [{ id: 'showgirl', locked: false }]);
  assert.equal(await page.$eval('.dp-card[data-id="pumpkin"]', (el) => el.classList.contains('has-new')), false);
});

await test('costume: mouse on the arrows, for either side, without opening the pick again', async () => {
  await press('confirm down confirm');
  await sleep(100);
  await page.click('.dp-panel-left .dp-wear-btn[data-d="1"]');
  await page.click('.dp-panel-left .dp-wear-btn[data-d="-1"]');
  await page.click('.dp-panel-left .dp-wear-btn[data-d="-1"]');
  assert.deepEqual((await wearing())[0], { id: 'magician', locked: true });
  await page.click('.dp-card[data-id="danzig"]');
  await sleep(80);
  await page.click('.dp-panel-left .dp-wear-btn[data-d="1"]');
  await sleep(80);
  assert.deepEqual((await wearing())[0], { id: 'punk', locked: false });
  assert.equal(await page.$eval('.dp-panel-left .dp-state', (el) => el.classList.contains('is-locked')), true);
});

await test('costume: computer players sometimes wear one that is open', async () => {
  await page.evaluate(() => { Math.random = () => 0; });
  await press('confirm down confirm');
  assert.deepEqual((await wearing())[1], { id: 'puffer', locked: false });
  await press('confirm confirm confirm confirm confirm');
  const [cfg] = await events('ui:start');
  assert.deepEqual(cfg.players, [p('danzig', 'p1'), { ...p('pumpkin', 'cpu'), costume: 'puffer' }]);
  assert.deepEqual(await page.evaluate(() => window.__t.saved), [], 'what the computer wears is not remembered');
});

await test('costume: the results name what was unlocked', async () => {
  await show('results', { mode: 'story', title: 'STAGE CLEAR', sub: '', winnerId: 'danzig', won: true, stats: [{ label: 'New costume for PUMPKIN', value: 'Jackpot Showgirl', kind: 'unlock' }], canContinue: true, canRetry: false, score: 0, hiScore: 0 });
  assert.equal(await page.$eval('.dp-result-stats .is-unlock dd', (el) => el.textContent), 'Jackpot Showgirl');
});

await test('announce, popup, flash and a HUD update never throw before or after a match', async () => {
  await page.evaluate(() => {
    const ui = window.__t.ui;
    ui.announce('ROUND 1');
    ui.popup('+100');
    ui.damageFlash(0);
    ui.updateHUD({ mode: 'versus', fighters: [] });
    ui.update(0.016);
  });
});

assert.deepEqual(t.errors, [], 'console errors');
await t.close();

// Touch: a phone-sized page with real touch events.
const m = await open('test/out/ui-harness.html', { width: 844, height: 390, touch: true });
try {
  await m.page.waitForFunction(() => window.__ready);
  await m.page.evaluate(() => {
    const t = window.__t;
    t.ui.show('hud');
    t.ui.updateHUD({ mode: 'versus', timer: 99, round: 1, roundsToWin: 2, fighters: [t.fighter(0, 'danzig', 'p1'), t.fighter(1, 'pumpkin', 'cpu')] });
    t.virtual.length = 0;
  });
  await sleep(200);
  const centre = (sel) => m.page.$eval(sel, (el) => {
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  const cdp = await m.page.createCDPSession();
  const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  const stick = await centre('.dp-stick');
  const claw = await centre('.dp-tb-light');
  await touch('touchStart', [{ x: stick.x, y: stick.y, id: 1 }]);
  await touch('touchMove', [{ x: stick.x + 60, y: stick.y - 60, id: 1 }]);
  await touch('touchStart', [{ x: stick.x + 60, y: stick.y - 60, id: 1 }, { x: claw.x, y: claw.y, id: 2 }]);
  await sleep(120);
  const mid = await m.page.evaluate(() => window.__t.virtual.at(-1));
  assert.equal(mid[0], 0);
  assert.ok(mid[1].x > 0.6 && mid[1].y > 0.6, `stick pushed up-right: ${JSON.stringify(mid[1])}`);
  assert.equal(mid[1].held.light, true, 'second finger holds CLAW while the stick is held');
  await touch('touchEnd', []);
  await sleep(150);
  const end = await m.page.evaluate(() => window.__t.virtual.at(-1));
  assert.equal(end[1].x, 0);
  assert.equal(end[1].y, 0);
  assert.equal(end[1].held.light, false);
  // Pausing hides and releases the controls.
  await m.page.evaluate(() => window.__t.ui.show('pause', { mode: 'versus' }));
  assert.equal(await m.page.$eval('.dp-touch', (el) => getComputedStyle(el).display), 'none');
  // The costume arrows are big enough for a thumb and work with a tap.
  await m.page.evaluate(() => { window.__t.ui.show('menu'); window.__t.ui.show('select', { mode: 'story' }); });
  // The panel slides in, and a busy computer starts that late: measure the arrow once it has stopped moving.
  await m.page.waitForFunction(() => {
    const el = document.querySelector('.dp-panel-left .dp-wear-btn[data-d="1"]'), x = el?.getBoundingClientRect().x ?? -1;
    const still = x > 60 && x === window.__lastX; window.__lastX = x; return still;
  }, { polling: 120, timeout: 8000 });
  const arrow = await m.page.$eval('.dp-panel-left .dp-wear-btn[data-d="1"]', (el) => { const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }; });
  assert.ok(arrow.w >= 34 && arrow.h >= 29, `arrow size ${JSON.stringify(arrow)}`);
  await m.page.touchscreen.tap(arrow.x, arrow.y);
  await sleep(150);
  const shown = await m.page.evaluate(() => window.__t.log.filter((e) => e[0] === 'ui:preview' && e[1]).at(-1)[1].costumes);
  assert.deepEqual(shown, [{ id: 'punk', locked: false }]);
  assert.deepEqual(m.errors, []);
  passed++;
  console.log('  ok   touch stick and buttons feed input.setVirtual');
} catch (err) {
  failures.push('touch');
  console.log('  FAIL touch\n       ', err.message);
}
await m.close();

console.log(`\n${passed} passed, ${failures.length} failed${failures.length ? `: ${failures.join(', ')}` : ''}`);
process.exit(failures.length ? 1 : 0);
