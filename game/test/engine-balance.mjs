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
      // even a first-timer presses jump when the other one is up on a roof
      if (foe.pos.y > f.pos.y + 14 && f.grounded && len < 80) held.jump = true;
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

const foes = ['tessie', 'clawdius', 'yeti', 'sucktron', 'pumpkin', 'danzig'];
for (const difficulty of ['easy', 'normal', 'hard']) {
  for (const kind of ['masher', 'idle']) {
    const list = [];
    const n = kind === 'idle' ? 3 : 10;
    for (let i = 0; i < n; i++) {
      const hero = i % 2 ? 'pumpkin' : 'danzig';
      const foe = foes[i % foes.length] === hero ? 'tessie' : foes[i % foes.length];
      list.push(await t.game(([config, kind]) => T.play(config, kind), [{ mode: 'versus', players: [{ monster: hero, control: 'p1' }, { monster: foe, control: 'cpu' }], city: i % 2 ? 'sanfrancisco' : 'reno', difficulty }, kind]));
    }
    const wins = list.filter((r) => r.won).length;
    console.log(`${difficulty.padEnd(6)} ${kind.padEnd(6)} wins ${wins}/${n}  avg match ${Math.round(list.reduce((a, r) => a + r.seconds, 0) / n)}s  per match ${list.map((r) => `${r.won ? 'W' : 'L'}${r.seconds}`).join(' ')}`);
  }
}
console.log('errors', JSON.stringify([...(await t.snap()).errors, ...t.errors]).slice(0, 1500));
await t.close();
