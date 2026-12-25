// Staged pictures of the slot machines: standing, spinning, a jackpot, the new power-ups, the shield.
//   node test/slot-shots.mjs [city] [--quality high|medium|low] [--no-build]
import { launch } from './engine-lib.mjs';

const args = process.argv.slice(2);
const q = args.indexOf('--quality'), quality = q < 0 ? 'high' : args.splice(q, 2)[1], build = !args.includes('--no-build');
const city = args.find((a) => !a.startsWith('--')) || 'reno';
const t = await launch({ stubs: '', out: 'test/out/engine-real.html', width: 1100, height: 620, build });
await t.game(async ([city, quality]) => {
  const g = window.__game;
  if (g.engine.settings.quality !== quality) g.engine.saveSettings({ quality });
  g.start({ mode: 'rampage', players: [{ monster: 'danzig', control: 'p1' }], city });
  for (let i = 0; i < 400 && g.engine.match.phase !== 'fight'; i++) g.engine.tick(1 / 60);
  const m = g.engine.match, f = m.fighters[0], V = f.pos.constructor, p = new V();
  f.takeDamage = () => 0;
  m.military.update = () => {}; m.dropT = 1e9;
  let best = [0, 0, 0];
  for (let x = -150; x <= 150; x += 10) for (let z = -150; z <= 150; z += 10) {
    let r = 10;
    while (r < 60 && m.city.groundHeight(x, z) > -0.5 && !m.city.collideCircle(p.set(x, 1, z), r, 4)) r += 5;
    if (r > best[2] || (r === best[2] && Math.hypot(x, z) < Math.hypot(best[0], best[1]))) best = [x, z, r];
  }
  const [x, z] = best, gy = m.city.groundHeight(x, z);
  document.querySelector('#ui').style.visibility = 'hidden';
  window.S = {
    x, z, gy, m, f, V,
    run(s) { for (let i = 0; i < s * 60; i++) g.engine.tick(1 / 60); },
    look(px, py, pz, tx, ty, tz) {
      const cam = m.camera;
      cam.position.set(x + px, gy + py, z + pz); cam.lookAt(x + tx, gy + ty, z + tz); cam.updateMatrixWorld();
      g.engine.render.render(m.scene, cam);
      const r = g.engine.render.renderer.info.render;
      return { calls: r.calls, tris: r.triangles, errors: g.snapshot().errors };
    },
  };
  g.teleport(0, x - 16, z - 6);
  f.yaw = 1.2;
}, [city, quality]);
const tag = quality === 'high' ? '' : `-${quality}`;
const shot = async (name, fn) => { console.log(name, JSON.stringify(await t.game(fn))); await t.shot(`test/out/slot-${name}${tag}.png`); };
await shot('standing', () => {
  S.a = S.m.city.props.add('slot', S.x, S.z, { yaw: 0 }); S.m.city.props.add('slot', S.x + 9, S.z - 2, { yaw: -0.5 });
  S.run(0.3);
  return S.look(3, 6, 17, 3, 4, 0);
});
await shot('scale', () => S.look(6, 14, 42, -4, 9, 0));
await shot('spinning', () => {
  S.m.jackpot.force = ['bell', 'bell', 'bell'];
  S.m.damageCity(S.f, new S.V(S.x, S.gy + 3, S.z), 3, 60);
  S.run(1.0);
  return S.look(2, 7, 17, 1, 4, 0);
});
await shot('jackpot', () => { S.run(1.35); return S.look(4, 11, 34, 1, 7, 0); });
await shot('landed', () => { S.run(0.9); return S.look(3, 13, 40, 1, 9, 0); });
await shot('coins', () => { S.run(1.2); return S.look(4, 5, 18, 0, 2, 0); });
await shot('powerups', () => {
  S.m.jackpot.clear(); S.m.pickups.clear(); S.m.fx.clear();
  ['seven', 'bell', 'cherry', 'magnet'].forEach((k, i) => S.m.pickups.spawn(k, S.x - 12 + i * 9, S.z + 10, 5));
  S.run(0.6);
  return S.look(2, 8, 34, 2, 5, 10);
});
await shot('shield', () => {
  S.m.pickups.clear();
  const at = S.f.pos;
  S.m.pickups.spawn('bell', at.x, at.z, 5, true); S.run(0.2);
  S.m.pickups.spawn('seven', at.x, at.z, 5, true); S.run(0.9);
  return S.look(6, 14, 34, -14, 11, -6);
});
console.log('errors', t.errors.length, t.errors[0] || '');
await t.close();
