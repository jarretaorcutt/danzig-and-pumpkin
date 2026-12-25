// Staged pictures of the escalating response in the real cities: everything that comes at each level, in the widest open spot.
//   node test/response-shots.mjs [city ...] [--level 1,2,3,4] [--quality high|medium|low] [--seconds 1.6] [--no-build]
import { launch } from './engine-lib.mjs';

const args = process.argv.slice(2);
const opt = (name, d) => { const i = args.indexOf(`--${name}`); return i < 0 ? d : args.splice(i, 2)[1]; };
const levels = opt('level', '1,2,3,4').split(',').map(Number), quality = opt('quality', 'high'), seconds = +opt('seconds', 1.6), build = !args.includes('--no-build');
const cities = args.filter((a) => !a.startsWith('--'));
const t = await launch({ stubs: '', out: 'test/out/engine-real.html', width: 1100, height: 620, build });
for (const city of cities.length ? cities : ['reno', 'sanfrancisco', 'tahoe', 'mountrose', 'northpole']) {
  await t.game(async ([city, quality]) => {
    const g = window.__game;
    if (g.engine.settings.quality !== quality) g.engine.saveSettings({ quality });
    g.start({ mode: 'rampage', players: [{ monster: 'danzig', control: 'p1' }], city });
    for (let i = 0; i < 400 && g.engine.match.phase !== 'fight'; i++) g.engine.tick(1 / 60);
    const m = g.engine.match, V = m.fighters[0].pos.constructor, p = new V();
    m.fighters[0].takeDamage = () => 0;
    m.fighters[0].react = () => {};
    // the widest open spot, by growing circles
    let best = [0, 0, 0];
    for (let x = -150; x <= 150; x += 10) for (let z = -150; z <= 150; z += 10) {
      let r = 10;
      while (r < 60 && m.city.groundHeight(x, z) > -0.5 && !m.city.collideCircle(p.set(x, 1, z), r, 4)) r += 5;
      if (r > best[2] || (r === best[2] && Math.hypot(x, z) < Math.hypot(best[0], best[1]))) best = [x, z, r];
    }
    window.__spot = best;
  }, [city, quality]);
  for (const level of levels) {
    const info = await t.game(([level, seconds]) => {
      const g = window.__game, m = g.engine.match, f = m.fighters[0], V = f.pos.constructor, [x, z] = window.__spot;
      m.military.clear(); m.projectiles.clear(); m.marks.clear(); m.fx.clear(); m.pickups.clear();
      m.elapsed = 0; m.timer = 100; m.dropT = 99; m.score = 0;
      g.teleport(0, x, z + 16);
      f.yaw = Math.PI;
      const put = (kind, dx, dz, skin) => { const u = m.military.spawn(kind, new V(x + dx, 0, z + dz), skin); u.yaw = Math.atan2(-dx, 16 - dz); u.turretYaw = u.yaw; u.cooldown = 0.5; if (u.kind === 'heli') u.pos.y = 24; if (u.kind === 'boss') { u.lift = 2; } return u; };
      const kinds = m.military.response.flavor.kinds, set = (k, i) => kinds[k][i % kinds[k].length];
      if (level === 1) { put('patrol', -20, -14, set('patrol', 0)); put('patrol', 2, -22, set('patrol', 2)); put('patrol', 22, -12, kinds.patrol.includes('boat') ? 'boat' : set('patrol', 1)); for (const s of [-1, 0, 1]) put('barrier', s * 10, 2).cooldown = 9; }
      if (level === 2) { put('truck', -20, -14); put('van', 2, -20); put('truck', 24, -12); }
      if (level === 3) { put('tank', -20, -14); put('tank', 20, -10); put('heli', 2, -24); }
      if (level === 4) put('boss', 0, -14);
      const hold = m.military.units.map((u) => [u, u.pos.x, u.pos.z]);
      for (let i = 0; i < seconds * 60; i++) { g.engine.tick(1 / 60); for (const [u, ux, uz] of hold) if (u.kind !== 'boss') { u.pos.x = ux; u.pos.z = uz; } }
      document.querySelector('#ui').style.visibility = 'hidden';
      const cam = m.camera, gy = m.city.groundHeight(x, z);
      cam.position.set(x + (level === 4 ? 40 : 12), gy + 17, z + (level === 4 ? 32 : 36)); cam.lookAt(x, gy + (level === 4 ? 11 : 6), z - 12); cam.updateMatrixWorld();
      g.engine.render.render(m.scene, cam);
      const r = g.engine.render.renderer.info.render;
      return { units: m.military.units.map((u) => u.skin).join(' '), calls: r.calls, tris: r.triangles, errors: g.snapshot().errors };
    }, [level, seconds]);
    await t.shot(`test/out/response-${city}-${level}${quality === 'high' ? '' : `-${quality}`}.png`);
    console.log(city, level, JSON.stringify(info));
  }
}
console.log('errors', t.errors.length, t.errors[0] || '');
await t.close();
