// One key press must move one screen.   node test/enter.mjs [html...]
import { open } from './harness.mjs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0;
await Promise.all((process.argv.length > 2 ? process.argv.slice(2) : ['test/out/rc.html']).map(async (html) => {
  const t = await open(html, { width: 1280, height: 720 });
  await t.page.waitForFunction(() => window.__game?.snapshot().screen === 'title', { timeout: 60000 }); await sleep(1500);
  await t.page.evaluate(() => { window.__log = []; const E = window.__game.engine; E.bus.on('input:menu', (e) => window.__log.push(`${Math.round(performance.now())} ${JSON.stringify(e)} on ${E.ui.screen}`)); for (const k of ['keydown', 'keyup']) window.addEventListener(k, (e) => window.__log.push(`${Math.round(performance.now())} ${k} ${e.code} repeat ${e.repeat}`), true); });
  const seen = [];
  for (const d of [30, 30]) { await t.page.keyboard.press('Enter', { delay: d }); await sleep(900); seen.push(await t.page.evaluate(() => window.__game.engine.ui.screen)); }
  const ok = seen[0] === 'menu' && seen[1] === 'select'; if (!ok) bad++;
  console.log(ok ? 'ok  ' : 'FAIL', html, seen.join(' > '), '\n   ', (await t.page.evaluate(() => window.__log)).slice(0, 8).join('\n    '));
  await t.close();
}));
process.exit(bad ? 1 : 0);
