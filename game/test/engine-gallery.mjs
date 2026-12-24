// Close-up look at the engine-owned meshes: tank, helicopter, pickups, telegraph marks.
import { launch } from './engine-lib.mjs';
const t = await launch({ stubs: '', out: 'test/out/engine-real.html' });
await t.game(() => {
  const g = window.__game;
  g.start({ mode: 'rampage', players: [{ monster: 'danzig', control: 'p1' }], city: 'sanfrancisco' });
  g.step(2);
  const m = g.engine.match; m.startFight(); m.dropT = 1e9;
  g.teleport(0, -48, 6);
  g.step(100);
  m.military.clear(); m.pickups.clear(); m.projectiles.clear(); m.marks.clear(); m.fx.clear();
  const V = m.fighters[0].pos.constructor;
  m.military.spawn('tank', new V(-8, 0, 12));
  m.military.spawn('heli', new V(18, 24, 4));
  m.pickups.spawn('bone', -14, 36, 3); m.pickups.spawn('fish', 2, 38, 3); m.pickups.spawn('catnip', 18, 36, 3);
  g.step(45);
  document.querySelector('#ui') && (document.querySelector('#ui').style.visibility = 'hidden');
  window.__look = (from, at) => {
    const cam = g.engine.match.camera;
    cam.position.set(...from); cam.lookAt(...at); cam.updateMatrixWorld();
    g.engine.render.render(g.engine.match.scene, cam);
  };
});
const info = await t.game(() => ({ units: window.__game.engine.match.military.units.map((u) => [u.kind, u.pos.x, u.pos.y, u.pos.z]), items: window.__game.engine.match.pickups.items.map((i) => [i.type, i.pos.x, i.pos.y, i.pos.z]) }));
console.log(JSON.stringify(info));
const tank = info.units.find((u) => u[0] === 'tank'), heli = info.units.find((u) => u[0] === 'heli');
const views = [
  ['tank', [tank[1] + 22, tank[2] + 12, tank[3] + 26], [tank[1], tank[2], tank[3]]],
  ['heli', [heli[1] + 20, heli[2] + 6, heli[3] + 30], [heli[1], heli[2], heli[3]]],
  ['pickups', [2, 20, 82], [2, 5, 37]],
];
for (const [name, from, at] of views) {
  await t.game(([from, at]) => window.__look(from, at), [from, at]);
  await t.shot(`test/out/engine-gallery-${name}.png`);
}
console.log(t.errors);
await t.close();
