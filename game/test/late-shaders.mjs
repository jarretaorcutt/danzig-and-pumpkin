// Fast-forwards whole fights and lists every shader that was not ready when the fight began: each one is a visible
// hitch on somebody's first match.   node test/late-shaders.mjs [city,monster,monster ...]
import { execFileSync } from 'node:child_process';
import { open } from './harness.mjs';

const OUT = 'test/out/late-shaders.html';
execFileSync('node', ['build.mjs', '--entry', 'src/main.js', '--out', OUT], { stdio: 'ignore' });
const fights = process.argv.length > 2 ? process.argv.slice(2) : ['reno,danzig,pumpkin', 'sanfrancisco,kitty,clawdius', 'tahoe,atreyu,tessie', 'mountrose,shiloh,yeti', 'northpole,kyla,sucktron'];
let late = 0;
async function run(fight) {
  const [city, a, b] = fight.split(',');
  const t = await open(OUT, { width: 640, height: 360 });
  try {
    const r = await t.page.evaluate(async (city, a, b) => {
      await window.__game.ready;
      const E = window.__game.engine, R = E.render.renderer, frame = () => new Promise(requestAnimationFrame);
      E.startGame({ mode: 'versus', city, difficulty: 'hard', players: [{ monster: a, control: 'cpu' }, { monster: b, control: 'cpu' }] });
      for (const end = performance.now() + 60000; (E.match?.phase !== 'fight' || E.holding) && performance.now() < end;) await frame();
      const m = E.match, known = new Set(R.info.programs), found = [], seen = [], emit = m.bus.emit;
      m.bus.emit = function (k, ...x) { seen.push(k === 'news' ? `news:${x[0]?.type}` : k); return emit.call(this, k, ...x); };
      const cells = [];
      for (let i = 0; i < 60 * 70 && E.match === m; i++) {
        // knock things over all round the map, so that everything the city can do gets its turn
        if (i % 45 === 0) { const n = i / 45, f = m.fighters[n % 2], q = f.pos.clone(); q.x = Math.sin(n * 2.4) * (30 + (n * 37) % 170); q.z = Math.cos(n * 2.4) * (30 + (n * 37) % 170); m.damageCity(f, q, 24, 400, null); }
        for (const f of m.fighters) { f.hp = Math.max(f.hp, f.maxHp * 0.6 || 500); if (i % 900 === 0) f.rage = 100; }
        E.tick(1 / 60);
        if (i % 3) continue;
        E.draw();
        for (const p of R.info.programs) if (!known.has(p)) {
          known.add(p);
          const who = [];
          m.scene.traverse((o) => { for (const mt of [].concat(o.material || [])) if ([R.properties.get(mt).currentProgram, ...(R.properties.get(mt).programs?.values() || [])].includes(p)) who.push(`${o.name || o.type}<${o.parent?.name || o.parent?.type} ${o.isInstancedMesh ? `x${o.count}` : ''} ${mt.type} #${mt.color?.getHexString()} ${Object.keys(o.geometry.attributes)}`); });
          found.push({ at: +(i / 60).toFixed(1), type: p.type || p.name, uniforms: p.type === 'ShaderMaterial' || p.type === 'MeshDepthMaterial' ? `${Object.keys(p.getAttributes())} | ${p.getUniforms().seq.map((u) => u.id).join().slice(0, 200)}` : undefined, inst: String(p.cacheKey).split(',').slice(4, 9).join(), who: who.slice(0, 2), after: [...new Set(seen.slice(-14))].join(' ') });
        }
        if (i % 30 === 0) await frame();
      }
      return { found, played: seen.length };
    }, city, a, b);
    late += r.found.length;
    console.log(`${r.found.length ? 'LATE' : 'ok  '} ${fight} (${r.played} events)`);
    for (const f of r.found) console.log('     ', JSON.stringify(f));
    if (t.errors.length) { late++; console.log('      errors', t.errors.slice(0, 2)); }
  } finally { await t.close(); }
}
await Promise.all(fights.slice(0, 3).map(run));
await Promise.all(fights.slice(3).map(run));
console.log(late ? `${late} late shaders` : 'ALL SHADERS READY');
process.exit(late ? 1 : 0);
