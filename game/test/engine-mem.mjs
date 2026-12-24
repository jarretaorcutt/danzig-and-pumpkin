// Back-to-back matches must not grow GPU memory. With stubs, their (intentionally lazy) dispose is
// patched here so that anything left over belongs to the engine.
import { launch, STUBS } from './engine-lib.mjs';

const real = process.argv.includes('--real');
const t = await launch({ stubs: real ? '' : STUBS, out: real ? 'test/out/engine-real.html' : 'test/out/engine.html' });
const mem = await t.game((shim) => {
  const g = window.__game;
  if (shim) {
    // The stub FX builds a fresh geometry for every projectile mesh; share one like the real FX does.
    const proto = g.engine.fx.projectileMesh('bubble');
    g.engine.fx.projectileMesh = () => new proto.constructor(proto.geometry, proto.material);
    const teardown = g.engine.teardown.bind(g.engine);
    g.engine.teardown = () => {
      const m = g.engine.match;
      if (m) {
        for (const root of [m.city.group, ...m.fighters.map((f) => f.model.root)]) {
          root.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); });
        }
      }
      teardown();
    };
  }
  const ids = ['danzig', 'pumpkin', 'tessie', 'clawdius', 'yeti', 'sucktron'];
  const out = [];
  for (let n = 0; n < 18; n++) {
    const mode = ['versus', 'ffa', 'rampage'][n % 3];
    const count = mode === 'ffa' ? 4 : mode === 'rampage' ? 1 : 2;
    const players = Array.from({ length: count }, (_, i) => ({ monster: ids[(n + i) % 6], control: mode === 'rampage' ? 'p1' : 'cpu' }));
    g.start({ mode, players, city: n % 2 ? 'sanfrancisco' : 'reno', difficulty: 'hard' });
    g.step(2);
    const m = g.engine.match;
    m.startFight();
    m.military.spawn('tank'); m.military.spawn('heli');
    for (const type of ['bone', 'fish', 'catnip']) m.pickups.spawn(type, m.fighters[0].pos.x + 30, 0, 60);
    for (let i = 0; i < m.fighters.length; i++) g.setMeter(i, { energy: 1, rage: 1 });
    if (mode === 'rampage') { g.press(0, { special: true }, 2); g.step(90, 1 / 60, 6); g.setMeter(0, { rage: 1 }); g.press(0, { ultimate: true }, 2); }
    g.step(420, 1 / 60, 6);
    m.military.spawn('tank'); m.military.spawn('heli');
    g.step(60, 1 / 60, 6);
    g.engine.bus.emit('ui:quit');
    g.step(30, 1 / 60, 6);
    const s = g.snapshot();
    out.push({ g: s.memory.geometries, t: s.memory.textures, p: s.memory.programs });
  }
  return out;
}, !real);
console.log(`memory after each match, ${real ? 'REAL modules' : 'stubs'} (geometries/textures/programs):`);
console.log('  ' + mem.map((m) => `${m.g}/${m.t}/${m.p}`).join(' '));
const first = mem.slice(3, 9), later = mem.slice(12);
const max = (list, k) => Math.max(...list.map((m) => m[k]));
const ok = max(later, 'g') <= max(first, 'g') + 4 && max(later, 't') <= max(first, 't') + 1;
console.log(`${ok ? 'PASS' : 'FAIL'}  no growth: geometries ${max(first, 'g')} -> ${max(later, 'g')}, textures ${max(first, 't')} -> ${max(later, 't')}`);
console.log('errors', JSON.stringify([...(await t.snap()).errors, ...t.errors]).slice(0, 2000));
await t.close();
