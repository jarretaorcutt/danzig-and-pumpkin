// Clawdius's restart in story stage 2: happens once, cannot be skipped by a huge hit, both machine attacks work and can be avoided.
import { launch } from './engine-lib.mjs';

const t = await launch({ out: 'test/out/engine-reboot.html' });
const r = await t.game(() => {
  const g = window.__game, out = {}, news = [];
  g.engine.bus.on('news', (e) => { if (e.type === 'boss') news.push(e.value); });
  const go = (n, each) => { for (let i = 0; i < n; i++) { if (each?.() === true) return true; g.engine.tick(1 / 60); } return false; };
  const begin = (difficulty) => {
    g.start({ mode: 'story', stage: 1, players: [{ monster: 'danzig', control: 'p1' }], difficulty });
    g.engine.bus.emit('ui:next');
    go(900, () => g.engine.match.phase === 'fight');
    const m = g.engine.match;
    return [m, m.fighters[0], m.fighters[1]];
  };
  for (const level of ['easy', 'normal', 'hard']) {
    const [m, me, boss] = begin(level);
    const o = (out[level] = { night: m.night, acts: {}, vents: 0 });
    boss.takeDamage(1e6, me, false);
    o.floor = +(boss.hp / boss.maxHp).toFixed(2);
    o.started = go(600, () => m.reboot.busy);
    o.safe = m.fighters.every((f) => f.invuln > 0);
    go(400, () => m.reboot.on);
    o.red = boss.model.reboot;
    let rest = false, drones = 0;
    go(60 * 45, () => {
      me.hp = me.maxHp; boss.hp = boss.maxHp * 0.4;
      if (m.reboot.act) o.acts[m.reboot.act] = 1;
      if (m.reboot.resting && !rest) o.vents++;
      rest = m.reboot.resting;
      drones = Math.max(drones, m.reboot.drones.length);
      if (m.reboot.busy) o.again = true;
    });
    o.drones = drones;
    boss.invuln = 0;
    boss.takeDamage(1e6, me, false);
    o.down = boss.hp === 0;
  }
  // other fights have none of this
  g.start({ mode: 'story', stage: 0, players: [{ monster: 'danzig', control: 'p1' }], difficulty: 'normal' });
  out.elsewhere = g.engine.match.reboot;
  out.news = news.join(',');
  return out;
});
const bad = [];
for (const level of ['easy', 'normal', 'hard']) {
  const o = r[level];
  console.log(level, JSON.stringify(o));
  if (!(o.night && o.floor === 0.3 && o.started && o.safe && o.red === 1 && o.acts.laser && o.acts.launch && o.vents >= 2 && o.drones >= 2 && !o.again && o.down)) bad.push(level);
}
if (r.elsewhere) bad.push('reboot outside stage 2');
if (r.news !== 'reboot,reboot,reboot') bad.push(`news: ${r.news}`);
if (t.errors.length) bad.push(...t.errors);
await t.close();
console.log(bad.length ? `FAILED: ${bad.join('; ')}` : 'REBOOT OK');
process.exit(bad.length ? 1 : 0);
