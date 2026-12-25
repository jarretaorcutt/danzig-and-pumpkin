// Photographs the news chopper and the reporter in the real game, and measures how often the chopper is on screen, how
// often it had to be hidden, and what it costs to draw.   node test/news-look.mjs [name,name] [--no-build]
import { execFileSync } from 'node:child_process';
import { open } from './harness.mjs';

const args = process.argv.slice(2);
const only = (args.find((a) => !a.startsWith('--')) || '').split(',').filter(Boolean);
const OUT = 'test/out/news-look.html';
if (!args.includes('--no-build')) execFileSync('node', ['build.mjs', '--entry', 'src/main.js', '--out', OUT], { stdio: 'inherit' });
const cpu = (...ids) => ids.map((monster) => ({ monster, control: 'cpu' }));
const LOOKS = {
  'reno-high': [{ mode: 'versus', city: 'reno', difficulty: 'hard', players: cpu('danzig', 'pumpkin') }, 'high'],
  'sf-medium': [{ mode: 'ffa', city: 'sanfrancisco', difficulty: 'normal', players: cpu('kitty', 'shiloh', 'atreyu', 'clawdius') }, 'medium'],
  'tahoe-low': [{ mode: 'versus', city: 'tahoe', difficulty: 'normal', players: cpu('kyla', 'yeti') }, 'low'],
  'northpole-high': [{ mode: 'versus', city: 'northpole', difficulty: 'normal', players: cpu('kitty', 'sucktron') }, 'high'],
};
let failed = 0;
await Promise.all(Object.entries(LOOKS).filter(([n]) => !only.length || only.includes(n)).map(async ([name, [config, quality]]) => {
  const t = await open(OUT, { width: 960, height: 540, query: '?autotest=1' });
  try {
    await t.page.evaluate(() => window.__game.ready);
    await t.page.evaluate(([c, q]) => {
      const g = window.__game;
      g.engine.saveSettings({ quality: q });
      g.setManual(true);
      g.start(c);
    }, [config, quality]);
    const sum = { n: 0, hidden: 0, seen: 0, cover: 0 };
    for (let i = 0; i < 4; i++) {
      const s = await t.page.evaluate((seconds) => {
        const e = window.__game.engine, out = { n: 0, hidden: 0, seen: 0, cover: 0 };
        for (let k = 0; k < seconds * 60; k++) {
          e.tick(1 / 60);
          const m = e.match, c = m?.chopper;
          if (!c || m.phase !== 'fight') continue;
          out.n++;
          if (c.hidden) { out.hidden++; continue; }
          m.camera.updateMatrixWorld();
          const v = c.pos.clone().project(m.camera);
          if (v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1) out.seen++;
        }
        // stop where he is on the air
        for (let k = 0; k < 900 && !document.querySelector('.dp-news.is-on'); k++) e.tick(1 / 60);
        for (let k = 0; k < 90; k++) e.tick(1 / 60);
        e.draw();
        return out;
      }, i ? 9 : 14);
      for (const k in sum) sum[k] += s[k];
      await new Promise((r) => setTimeout(r, 400));
      await t.shot(`test/out/newslook-${name}-${i}.png`);
    }
    // a portrait of the machine, and its cost
    const cost = await t.page.evaluate(() => {
      const e = window.__game.engine, m = e.match, c = m.chopper, r = e.render.renderer, cam = m.camera;
      const measure = () => { r.info.autoReset = false; r.info.reset(); e.draw(); const i = { ...r.info.render }; r.info.autoReset = true; return i; };
      const p = cam.position.clone(), q = cam.quaternion.clone();
      c.group.visible = true;
      const at = c.group.position;
      cam.position.set(at.x + 26, at.y + 7, at.z + 20); cam.lookAt(at); cam.updateMatrixWorld();
      // The shadow map is refreshed only every few frames, so compare the cheapest of several.
      const least = () => [0, 0, 0].map(measure).reduce((x, y) => (y.triangles < x.triangles ? y : x));
      const on = least(); c.group.visible = false; const off = least(); c.group.visible = true; e.draw();
      window.__back = () => { cam.position.copy(p); cam.quaternion.copy(q); };
      return { calls: on.calls - off.calls, triangles: on.triangles - off.triangles };
    });
    await t.shot(`test/out/newslook-${name}-close.png`);
    // the end of the match, with the photograph on the front page
    const page = await t.page.evaluate(() => {
      window.__back();
      const e = window.__game.engine;
      for (let k = 0; k < 60 * 200 && e.ui.screen !== 'results'; k++) { e.tick(1 / 60); if (k % (e.match?.phase === 'ko' ? 25 : 600) === 0) e.draw(); }
      window.__game.setManual(false); // let the results screen play in real time
      const p = e.match?.results?.page;
      return { screen: e.ui.screen, photo: !!p?.photo, caption: p?.caption, headline: p?.headline };
    });
    await new Promise((r) => setTimeout(r, 3500));
    await t.shot(`test/out/newslook-${name}-page.png`);
    const pc = (v) => `${Math.round((v / sum.n) * 100)}%`;
    console.log(`${name.padEnd(16)} on screen ${pc(sum.seen)}, hidden ${pc(sum.hidden)} of ${Math.round(sum.n / 60)} s; costs ${cost.calls} calls, ${cost.triangles} triangles; ${JSON.stringify(page)}`);
    if (page.screen !== 'results' || !page.photo) { failed++; console.log(`FAIL ${name}: no photograph`); }
    if (t.errors.length) { failed++; console.log(`FAIL ${name}`, t.errors.slice(0, 3)); }
  } finally { await t.close(); }
}));
process.exit(failed ? 1 : 0);
