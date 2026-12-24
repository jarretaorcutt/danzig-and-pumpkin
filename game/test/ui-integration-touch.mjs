// Real game on a phone-sized touch page: tap from title into a fight, then move and attack with the on-screen controls.
//   node test/ui-integration.mjs && node test/ui-integration-touch.mjs
import { open } from './harness.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t = await open('test/out/ui-integration.html', { width: 844, height: 390, touch: true });
const { page } = t;
await page.waitForFunction(() => window.__game?.snapshot().screen === 'title', { timeout: 90000 });
const cdp = await page.createCDPSession();
const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
const centre = (sel) => page.$eval(sel, (el) => {
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
});
const tap = async (sel, wait = 900) => {
  const c = await centre(sel);
  await touch('touchStart', [{ x: c.x, y: c.y, id: 1 }]);
  await sleep(60);
  await touch('touchEnd', []);
  await sleep(wait);
};
const me = () => page.evaluate(() => {
  const s = window.__game.snapshot();
  const f = s.fighters[0];
  return { screen: s.screen, state: s.state, x: f?.x, z: f?.z, action: f?.action };
});

await tap('.dp-title');
await tap('.dp-mode[data-id="versus"]');
await tap('.dp-card[data-id="danzig"]', 500);
await tap('.dp-card[data-id="pumpkin"]', 500);
await tap('.dp-btn[data-opt="next"]');
await tap('.dp-btn-fight', 400);
await page.waitForFunction(() => window.__game.snapshot().state === 'fight', { timeout: 30000 });
await sleep(300);
const before = await me();
const stick = await centre('.dp-stick');
await touch('touchStart', [{ x: stick.x, y: stick.y, id: 1 }]);
await touch('touchMove', [{ x: stick.x - 70, y: stick.y, id: 1 }]);
await sleep(700);
const moving = await me();
await touch('touchEnd', []);
await sleep(400);
const claw = await centre('.dp-tb-light');
await touch('touchStart', [{ x: claw.x, y: claw.y, id: 2 }]);
await sleep(120);
const attacking = await me();
await touch('touchEnd', []);
await t.shot('test/out/ui-int-phone-fight.png');
await tap('.dp-tb-pause', 600).catch((e) => console.log('pause tap failed', e.message));
const paused = await me();
console.log(JSON.stringify({ before, moving, moved: Math.hypot(moving.x - before.x, moving.z - before.z).toFixed(1), attacking, paused }, null, 1));
console.log('errors:', t.errors.length ? t.errors.slice(0, 8) : 'none');
await t.close();
