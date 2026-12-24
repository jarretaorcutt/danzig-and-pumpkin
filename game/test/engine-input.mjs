// Real keyboard events, a mocked gamepad and the touch (virtual) path all drive the fighters.
import { launch } from './engine-lib.mjs';

const t = await launch();
let failures = 0;
const check = (name, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`);
  if (!ok) failures++;
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const begin = () => t.game(() => {
  const g = window.__game;
  g.start({ mode: 'versus', players: [{ monster: 'danzig', control: 'p1' }, { monster: 'pumpkin', control: 'p2' }], city: 'reno' });
  g.step(2);
  g.engine.match.startFight();
  g.engine.match.dropT = 1e9;
  g.step(10);
});
const step = (n) => t.game((n) => {
  const g = window.__game;
  const seen = [[], []];
  for (let i = 0; i < n; i++) {
    g.step(1);
    g.engine.match.fighters.forEach((f, k) => { if (seen[k].at(-1) !== f.actionName) seen[k].push(f.actionName); });
  }
  const m = g.engine.match;
  return { seen, state: g.snapshot().state, pos: m.fighters.map((f) => [f.pos.x, f.pos.y, f.pos.z]) };
}, n);
const settle = () => step(90);

await begin();
const keys = [
  [0, ['KeyJ'], 'light1'], [0, ['KeyK'], 'heavy'], [0, ['KeyL'], 'grab'], [0, ['Space'], 'jumpStart'], [0, ['ShiftLeft'], 'dash'],
  [0, ['KeyH'], 'block'], [0, ['KeyU'], 'special'],
  [1, ['KeyN'], 'light1'], [1, ['KeyM'], 'heavy'], [1, ['Comma'], 'grab'], [1, ['Period'], 'jumpStart'], [1, ['ShiftRight'], 'dash'],
  [1, ['Quote'], 'block'], [1, ['Semicolon'], 'special'],
];
for (const [slot, codes, want] of keys) {
  await t.game(() => { const g = window.__game; g.teleport(0, -60, 0); g.teleport(1, 60, 0); g.setMeter(0, { energy: 1 }); g.setMeter(1, { energy: 1 }); });
  for (const c of codes) await t.page.keyboard.down(c);
  const r = await step(12);
  for (const c of codes) await t.page.keyboard.up(c);
  const tail = await settle();
  const seen = [...r.seen[slot], ...tail.seen[slot]];
  check(`keyboard P${slot + 1} ${codes.join('+')} -> ${want}`, seen.includes(want) && tail.state === 'fight', `${seen.join(',')} state ${tail.state}`);
}
// a quick tap between two frames must not be lost
await t.page.keyboard.press('KeyJ');
let r = await step(12);
check('a tap shorter than a frame still attacks', r.seen[0].includes('light1'), r.seen[0].join(','));
await settle();
// movement, both players
for (const [slot, code] of [[0, 'KeyD'], [1, 'ArrowLeft']]) {
  await t.game(() => { const g = window.__game; g.teleport(0, 0, 40); g.teleport(1, 0, -40); g.step(30); });
  const before = (await step(1)).pos[slot];
  await t.page.keyboard.down(code);
  const after = (await step(40)).pos[slot];
  await t.page.keyboard.up(code);
  check(`keyboard P${slot + 1} moves with ${code}`, Math.hypot(after[0] - before[0], after[2] - before[2]) > 15, Math.hypot(after[0] - before[0], after[2] - before[2]).toFixed(1));
}
// Esc / P pause and resume; K is "back" in menus but must never pause mid-fight
await t.page.keyboard.press('KeyP');
r = await step(3);
check('P pauses', r.state === 'paused', r.state);
await wait(350);
await t.page.keyboard.press('Escape');
await wait(100);
r = await step(3);
check('Escape resumes', r.state === 'fight', r.state);

// ---- gamepad -----------------------------------------------------------------------------------
await t.game(() => {
  window.__pad = { connected: true, id: 'mock', index: 0, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  navigator.getGamepads = () => [window.__pad];
});
await begin();
const btn = (i, on) => t.game(([i, on]) => { window.__pad.buttons[i] = { pressed: on, value: on ? 1 : 0 }; }, [i, on]);
for (const [i, want] of [[2, 'light1'], [3, 'heavy'], [1, 'grab'], [0, 'jumpStart'], [7, 'dash'], [4, 'block'], [5, 'special']]) {
  await t.game(() => { const g = window.__game; g.teleport(0, -60, 0); g.teleport(1, 60, 0); g.setMeter(0, { energy: 1 }); });
  await btn(i, true);
  const a = await step(12);
  await btn(i, false);
  const b = await settle();
  const seen = [...a.seen[0], ...b.seen[0]];
  check(`gamepad button ${i} -> ${want}`, seen.includes(want), seen.join(','));
}
const before = (await step(1)).pos[0];
await t.game(() => { window.__pad.axes[0] = 1; });
const moved = (await step(40)).pos[0];
await t.game(() => { window.__pad.axes[0] = 0.12; });
const drift0 = (await step(30)).pos[0];
const drift1 = (await step(30)).pos[0];
await t.game(() => { window.__pad.axes[0] = 0; });
check('gamepad stick moves', Math.hypot(moved[0] - before[0], moved[2] - before[2]) > 15);
check('stick deadzone stops drift', Math.hypot(drift1[0] - drift0[0], drift1[2] - drift0[2]) < 1);
await btn(9, true); r = await step(3); await btn(9, false); await step(3);
check('gamepad start pauses', r.state === 'paused', r.state);
await wait(350);
await btn(9, true); await step(3); await btn(9, false); await wait(60); r = await step(3);
check('gamepad start resumes', r.state === 'fight', r.state);
await t.game(() => { navigator.getGamepads = () => []; });

// ---- touch / virtual ----------------------------------------------------------------------------
await begin();
await t.game(() => window.__game.engine.input.setVirtual(0, { x: 1, y: 0, held: { light: true } }));
r = await step(20);
await t.game(() => window.__game.engine.input.setVirtual(0, null));
check('touch controls move and attack', r.seen[0].includes('light1'), r.seen[0].join(','));

const errs = [...(await t.snap()).errors, ...t.errors];
check('no errors', errs.length === 0, JSON.stringify(errs).slice(0, 1500));
console.log(failures ? `\n${failures} FAILURE(S)` : '\nALL INPUT CHECKS PASSED');
await t.close();
