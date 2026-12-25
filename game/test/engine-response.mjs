// The escalating response and the slot machines.
//   node test/engine-response.mjs [army|slots]     both when no part is named
import { launch } from './engine-lib.mjs';

const only = process.argv[2];
let failures = 0;
const check = (name, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`);
  if (!ok) failures++;
};
const helpers = () => {
  const g = window.__game;
  window.H = {
    g,
    begin(mode, city, seed = 5, extra = {}) {
      g.start({ mode, players: [{ monster: 'danzig', control: 'p1' }, ...(mode === 'versus' ? [{ monster: 'tessie', control: 'p2' }] : [])], city, ...extra });
      if (g.engine.match.phase === 'card') g.engine.next();
      for (let i = 0; i < 400 && g.engine.match.phase !== 'fight'; i++) g.engine.tick(1 / 60);
      const m = g.engine.match;
      m.rng.seed(seed); // startGame picks its own
      m.dropT = 1e9;
      H.news = [];
      H.off?.();
      H.off = m.bus.on('news', (e) => H.news.push(e));
      return m;
    },
    run(s, each) { for (let i = 0; i < s * 60; i++) { each?.(); g.engine.tick(1 / 60); } },
    // Grab whatever is in front, then throw it.
    grabThrow(slot = 0) {
      const m = g.engine.match, f = m.fighters[slot];
      f.invuln = 0;
      g.press(slot, { grab: true }, 2);
      let carried = false;
      for (let i = 0; i < 60 && !carried; i++) { g.engine.tick(1 / 60); carried = f.state === 'carry'; }
      const item = f.carried;
      if (!carried) return null;
      m.projectiles.clear(); // whatever it had already fired
      H.run(0.3);
      g.press(slot, { heavy: true }, 2);
      let live = 0;
      for (let i = 0; i < 240; i++) { g.engine.tick(1 / 60); live = Math.max(live, m.projectiles.live.length); if (live && !m.projectiles.live.length) break; }
      return { item, live, left: m.projectiles.live.length };
    },
  };
};
const CITIES = ['reno', 'sanfrancisco', 'tahoe', 'mountrose', 'northpole'];

async function army() {
  const t = await launch({ out: 'test/out/engine-response.html' });
  await t.game(helpers);

  let r = await t.game(() => {
    const m = H.begin('rampage', 'reno'), f = m.fighters[0];
    f.takeDamage = () => 0;
    const at = [], seen = new Set(), popups = [];
    let last = 0, max = 0;
    const popup = m.ui.popup;
    m.ui.popup = (s) => { popups.push(s); return popup?.call(m.ui, s); };
    H.run(75, () => {
      m.timer = 100; m.score += 140;
      if (m.military.level !== last) { last = m.military.level; at.push(+m.elapsed.toFixed(1)); }
      for (const u of m.military.units) seen.add(u.kind);
      max = Math.max(max, m.military.units.length);
    });
    return { at, news: H.news.filter((n) => n.type === 'response').map((n) => n.value), seen: [...seen], max, popups, lines: m.military.response.flavor.lines };
  });
  check('the response climbs in four steps with news and a banner', r.news.join() === '1,2,3,4' && r.lines.every((l) => r.popups.includes(l)), JSON.stringify([r.at, r.news]));
  check('at least 12 seconds between steps', r.at.every((x, i) => !i || x - r.at[i - 1] > 11.9));
  check('every kind turned up, within the limit', ['patrol', 'barrier', 'truck', 'van', 'tank', 'heli', 'boss'].every((k) => r.seen.includes(k)) && r.max <= 15, JSON.stringify([r.seen, r.max]));

  r = await t.game(() => {
    const m0 = H.g.engine.match, before = [m0.military.level, m0.military.units.length];
    m0.military.clear();
    const cleared = [m0.military.level, m0.military.units.length];
    const m = H.begin('rampage', 'reno');
    const fresh = [m.military.level, m.military.units.length, m.counts.ground, m.counts.helis];
    H.run(7);
    const { level } = m.military;
    const v = H.begin('versus', 'reno');
    v.military.response.force(3); v.military.spawn('tank');
    v.nextRound();
    return { before, cleared, fresh, level, versus: [v.military.level, v.military.units.length] };
  });
  check('nothing carries over between matches or rounds', r.before[0] === 4 && r.cleared.join() === '0,0' && r.fresh.join() === '0,0,0,0' && r.level === 1 && r.versus.join() === '0,0', JSON.stringify(r));

  for (const city of CITIES) {
    r = await t.game((city) => {
      const m = H.begin('rampage', city), f = m.fighters[0], V = f.pos.constructor, { kinds } = m.military.response.flavor, out = [];
      f.takeDamage = () => 0; f.react = () => {};
      m.military.response.update = () => {};
      m.timer = 1e4;
      for (const [kind, skins] of Object.entries(kinds)) for (const skin of skins) {
        for (const how of ['smash', 'throw']) {
          m.military.clear(); m.projectiles.clear(); m.fx.clear();
          H.g.teleport(0, 0, 0); f.yaw = 0; f.setState('free');
          const counts = { ...m.counts }, score = m.score;
          const u = m.military.spawn(kind, new V(0, 0, 60), skin);
          H.run(kind === 'boss' ? 2.4 : 0.5); // it moves, aims and fires
          if (how === 'smash') {
            for (let i = 0; i < 60 && u.alive; i++) { m.military.damage(u, 60, f); H.run(0.2); }
            H.run(0.2);
          } else {
            if (kind === 'heli' || kind === 'barrier') continue; // out of reach, or only fit for smashing
            if (kind === 'boss') { for (let i = 0; i < 40 && !u.grab; i++) { m.military.damage(u, 40, f); H.run(0.2); } }
            H.g.teleport(0, u.pos.x, u.pos.z - f.radius - 7); f.yaw = 0; u.cooldown = 99; u.vel?.set?.(0, 0, 0);
            const g = H.grabThrow();
            if (!g) { out.push(`${skin} not grabbed`); continue; }
            if (g.item.unit !== u || g.left || !g.live) { out.push(`${skin} not thrown`); continue; }
          }
          const ground = m.counts.ground - counts.ground, air = m.counts.helis - counts.helis;
          if (u.alive && how === 'smash') out.push(`${skin} survived`);
          if (kind !== 'barrier' && ground + air < 1) out.push(`${skin} ${how} not counted`);
          if (!(m.score > score)) out.push(`${skin} ${how} no score`);
        }
      }
      H.run(3);
      return { out, skins: Object.values(kinds).flat().length, rows: m.military.response.flavor.stats, errors: H.g.snapshot().errors };
    }, city);
    check(`${city}: all ${r.skins} machines fight, break and fly`, !r.out.length && !r.errors.length, `${JSON.stringify(r.rows)} ${r.out.join('; ')} ${r.errors[0] || ''}`);
  }

  r = await t.game(() => {
    const m = H.begin('story', 'sanfrancisco', 5, { stage: 2 });
    m.fighters[0].takeDamage = () => 0; m.fighters[1].takeDamage = () => 0;
    let max = 0, top = 0;
    H.run(80, () => { m.timer = 60; max = Math.max(max, m.military.units.length); top = Math.max(top, m.military.level); });
    return { stage: m.stage, max, top };
  });
  check('story: a lighter response that stops at step three', r.stage === 2 && r.top === 3 && r.max <= 4, JSON.stringify(r));
  check('no page errors (army)', !t.errors.length, t.errors[0] || '');
  await t.close();
}

async function slots() {
  const t = await launch({ stubs: '', out: 'test/out/engine-response-real.html' });
  await t.game(helpers);
  await t.game(() => {
    // An open street in the real city, quiet but for the slot machines.
    H.casino = (seed, mode = 'rampage') => {
      const m = H.begin(mode, 'reno', seed), f = m.fighters[0], V = f.pos.constructor, p = new V();
      m.military.response.update = () => {};
      m.timer = 1e4;
      let best = [0, 0, 0];
      for (let x = -120; x <= 120; x += 12) for (let z = -120; z <= 120; z += 12) {
        let r = 10;
        while (r < 40 && !m.city.collideCircle(p.set(x, 1, z), r, 4)) r += 5;
        if (r > best[2]) best = [x, z, r];
      }
      H.at = best;
      return m;
    };
    H.smash = (m, dx = 0) => {
      const f = m.fighters[0], V = f.pos.constructor;
      const p = m.city.props.add('slot', H.at[0] + dx, H.at[1], { yaw: 0.4 });
      m.damageCity(f, new V(p.x, p.y, p.z), 3, 50);
      return p;
    };
  });

  const line = (seed) => t.game((seed) => {
    const m = H.casino(seed), lines = [];
    H.g.teleport(0, H.at[0] - 30, H.at[1]);
    const got = [];
    for (let i = 0; i < 5; i++) {
      H.smash(m); lines.push(m.jackpot.shows[0].line.join(' '));
      H.run(2.4);
      got.push(...m.pickups.items.map((it) => it.type + (it.gold ? '!' : '')));
      m.jackpot.clear(); m.pickups.clear();
    }
    return { lines, got, score: m.score };
  }, seed);
  const [a, b, c] = [await line(11), await line(11), await line(12)];
  check('the same seed pays the same, another seed does not', JSON.stringify(a) === JSON.stringify(b) && JSON.stringify(a) !== JSON.stringify(c), JSON.stringify([a, b]));

  let r = await t.game(() => {
    const m = H.casino(3), f = m.fighters[0];
    H.g.teleport(0, H.at[0] - 40, H.at[1]);
    m.jackpot.force = ['paw', 'fish', 'bone'];
    const p = H.smash(m), s0 = m.score;
    H.run(1); const early = m.pickups.items.length;
    H.run(1.4);
    const lose = { alive: p.alive, early, got: m.pickups.items.map((i) => i.type), coins: m.jackpot.coins, gain: m.score - s0, news: H.news.filter((n) => n.type === 'jackpot').length };
    H.run(3); m.pickups.clear(); m.jackpot.clear();
    m.jackpot.force = ['cherry', 'cherry', 'cherry'];
    H.smash(m); const s1 = m.score;
    let most = 0;
    H.run(3, () => { most = Math.max(most, m.jackpot.coins); });
    const win = { got: m.pickups.items.map((i) => i.type + (i.gold ? '!' : '')), most, gain: m.score - s1, count: m.counts.jackpots, news: H.news.filter((n) => n.type === 'jackpot') };
    const s2 = m.score;
    f.magnetT = 5; m.pickups.clear();
    H.run(4);
    const pulled = m.score - s2;
    H.run(12);
    return { lose, win, pulled, coins: m.jackpot.coins, shows: m.jackpot.shows.length };
  });
  check('a smashed machine spins, then pays coins and one power-up', !r.lose.alive && r.lose.early === 0 && r.lose.got.join() === 'fish' && r.lose.coins > 5 && r.lose.gain >= 250 && !r.lose.news, JSON.stringify(r.lose));
  check('three of a kind is a jackpot', r.win.got.join() === 'cherry!,seven!' && r.win.most > 40 && r.win.gain >= 3000 && r.win.count === 1 && r.win.news.length === 1 && r.win.news[0].who === 'danzig', JSON.stringify({ ...r.win, news: r.win.news.length }));
  check('the magnet pulls the coins in for score, and the street is tidy afterwards', r.pulled > 500 && r.coins === 0 && r.shows === 0, JSON.stringify([r.pulled, r.coins, r.shows]));

  r = await t.game(() => {
    const m = H.casino(4), f = m.fighters[0];
    // nothing else within reach of the paws
    H.g.teleport(0, H.at[0], H.at[1]); f.yaw = 0;
    H.run(0.2);
    const p = m.city.props.add('slot', f.pos.x, f.pos.z + f.radius + 4, { yaw: 0 });
    H.run(0.1);
    const g = H.grabThrow();
    const spun = m.jackpot.shows.length;
    H.run(2.4);
    return { type: g?.item.prop?.type, live: g?.live, held: !p.alive, spun, got: m.pickups.items.length };
  });
  check('it can be picked up and thrown, and pays where it lands', r.type === 'slot' && r.live === 1 && r.held && r.spun === 1 && r.got >= 1, JSON.stringify(r));

  r = await t.game(() => {
    const m = H.casino(6, 'versus'), f = m.fighters[0], e = m.fighters[1];
    const give = (type, gold) => { m.pickups.spawn(type, f.pos.x, f.pos.z, f.pos.y + 5, gold); H.run(0.1); };
    const out = {}, p0 = f.powerMul();
    give('seven'); out.power = f.powerMul() / p0; H.run(7.5); out.powerAfter = f.powerMul() / p0;
    f.hp = f.maxHp;
    give('bell'); f.takeDamage(100, e); out.soaked = f.maxHp - f.hp; out.bubble = !!f.shieldMesh;
    f.takeDamage(100, e); out.through = f.maxHp - f.hp; out.popped = !f.shieldMesh;
    f.energy = 0; give('cherry'); out.energy = f.energy; out.free = f.freeSpecials;
    H.g.teleport(1, 60, 60); f.setState('free'); f.vel.set(0, 0, 0);
    H.g.press(0, { special: true }, 2); H.run(0.1); out.state = f.state; out.left = f.energy; out.freeLeft = f.freeSpecials;
    give('bell', true); give('seven', true); f.freeSpecials = 2;
    m.jackpot.force = ['bell', 'bell', 'bell']; H.smash(m); H.run(0.5);
    m.nextRound();
    out.round = [f.powerT, f.shield || 0, !!f.shieldMesh, f.freeSpecials, m.jackpot.shows.length, m.pickups.items.length];
    return out;
  });
  check('double damage lasts, then ends', r.power === 2 && r.powerAfter === 1, JSON.stringify([r.power, r.powerAfter]));
  check('the shield soaks blows, then pops', r.soaked === 0 && r.bubble && r.through > 0 && r.through < 100 && r.popped, JSON.stringify([r.soaked, r.through]));
  check('a free special costs no energy', r.energy === 1 && r.free === 1 && r.state === 'special' && r.left > 0.99 && r.freeLeft === 0, JSON.stringify(r));
  check('power-ups and spinning machines end with the round', JSON.stringify(r.round) === '[0,0,false,0,0,0]', JSON.stringify(r.round));

  r = await t.game(() => {
    const m = H.casino(8), f = m.fighters[0];
    H.g.teleport(0, H.at[0] - 40, H.at[1]);
    for (let i = 0; i < 5; i++) H.smash(m, i * 8);
    H.run(0.5);
    const shows = m.jackpot.shows.length;
    m.addScore(1000, f.pos); const one = m.score; f.magnetT = 5;
    H.g.engine.start?.(H.g.engine.config);
    return { shows, one, errors: H.g.snapshot().errors };
  });
  check('five at once stays within bounds, and leaving mid-spin is clean', r.shows === 3 && !r.errors.length, JSON.stringify(r));
  check('no page errors (slots)', !t.errors.length, t.errors[0] || '');
  await t.close();
}

if (only !== 'slots') await army();
if (only !== 'army') await slots();
console.log(failures ? `${failures} FAILED` : 'ALL PASS');
process.exit(failures ? 1 : 0);
