// Can someone who just mashes and walks at the enemy have a good time? Built against stubs.
import { launch } from './engine-lib.mjs';

const t = await launch();
await t.game(() => {
  const g = window.__game;
  window.T = {
    bot(kind, frame) {
      const m = g.engine.match;
      const f = m.fighters[0];
      if (kind === 'idle' || !f || frame % 9) return;
      const foe = f.nearestEnemy(600, 7);
      if (!foe) return;
      const dx = foe.pos.x - f.pos.x, dz = foe.pos.z - f.pos.z, len = Math.hypot(dx, dz) || 1, yaw = g.engine.cameraDir.yaw;
      const held = { x: (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / len, y: (-dx * Math.sin(yaw) - dz * Math.cos(yaw)) / len };
      const near = len < f.radius + foe.radius + 12;
      const r = Math.random();
      if (near) held[r < 0.68 ? 'light' : r < 0.85 ? 'heavy' : r < 0.93 ? 'grab' : 'jump'] = true;
      else if (r < 0.06) held.dash = true;
      if (f.energy > 0.45 && Math.random() < 0.12 && len < 90) held.special = true;
      if (f.raging && len < 60) held.ultimate = true;
      g.press(0, held, 4);
    },
    play(config, kind) {
      g.start(config);
      let frames = 0;
      if (g.engine.match.phase === 'card') g.engine.bus.emit('ui:next');
      while (g.engine.match.phase !== 'ended' && frames < 30000) {
        T.bot(kind, frames);
        g.engine.tick(1 / 60);
        frames++;
        if (frames % 900 === 0) g.engine.draw();
      }
      const m = g.engine.match;
      const me = m.fighters[0];
      return { won: !!m.results?.won || m.results?.winnerId === me.id, seconds: Math.round(frames / 60), hp: Math.max(0, Math.round((100 * me.hp) / me.maxHp)) };
    },
  };
  // fixed pseudo-random stream so runs repeat
  let s = 7;
  Math.random = () => ((s = (s * 48271) % 2147483647) / 2147483647);
});

for (const hero of ['danzig', 'pumpkin']) {
  const r = await t.game((hero) => {
    const g = window.__game;
    g.start({ mode: 'story', players: [{ monster: hero, control: 'p1' }], difficulty: 'normal' });
    const log = [];
    let losses = 0;
    for (let guard = 0; guard < 30; guard++) {
      if (g.engine.match.phase === 'card') g.engine.bus.emit('ui:next');
      let frames = 0;
      while (g.engine.match.phase !== 'ended' && frames < 30000) { T.bot('masher', frames); g.engine.tick(1 / 60); frames++; if (frames % 900 === 0) g.engine.draw(); }
      const res = g.engine.match.results;
      log.push(`S${g.engine.match.stage + 1}:${res.won ? 'W' : 'L'}${Math.round(frames / 60)}s`);
      if (res.won && !res.canContinue) break;
      if (res.won) g.engine.bus.emit('ui:next');
      else { losses++; if (losses > 14) break; g.engine.bus.emit('ui:restart'); }
    }
    return { log: log.join(' '), losses, done: g.engine.match.results.title };
  }, hero);
  console.log(`story normal masher ${hero}: ${r.done} losses ${r.losses}  ${r.log}`);
}
console.log('errors', JSON.stringify([...(await t.snap()).errors, ...t.errors]).slice(0, 1500));
await t.close();
