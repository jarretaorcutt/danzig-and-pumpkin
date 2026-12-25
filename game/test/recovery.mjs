// Getting up after a knockdown, frame by frame, with the real monsters, effects and UI on a plain stand-in city:
// the body never disappears, the glow is on exactly while the get-up immunity lasts, and nothing strobes.
//   node test/recovery.mjs
import { launch } from './engine-lib.mjs';

const t = await launch({ stubs: 'world,audio', out: 'test/out/recovery.html', width: 480, height: 270 });
let failures = 0;
const check = (name, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`);
  if (!ok) failures++;
};

await t.game(() => {
  const g = window.__game;
  window.R = {
    f: (i) => g.engine.match.fighters[i],
    duel(a, b) {
      g.start({ mode: 'versus', players: [{ monster: a, control: 'p1' }, { monster: b, control: 'p2' }], city: 'reno' });
      g.step(2);
      const m = g.engine.match;
      m.startFight();
      m.dropT = 1e9;
      g.step(2);
      const p = R.f(0), q = R.f(1);
      g.teleport(0, -20, 0);
      g.teleport(1, -20 + p.radius + q.radius + 3, 0);
      p.yaw = Math.PI / 2; q.yaw = -Math.PI / 2;
      g.step(2);
    },
    look(f) {
      const u = f.model.bodyMat.userData.uniforms;
      let shown = true;
      for (const mesh of f.model.meshes) for (let o = mesh; o; o = o.parent) if (!o.visible) shown = false;
      // the coat is a second mesh: it must carry the same numbers
      const c = f.model.furMat?.userData.uniforms ?? u;
      return { state: f.state, invuln: f.invuln, shown, guard: u.uGuard.value, flash: u.uFlash.value, coat: c.uGuard.value === u.uGuard.value && c.uFlash.value === u.uFlash.value };
    },
    /** One frame of 1/60 s; what fighter `i` looks like after it. */
    frame(i = 1) { g.engine.tick(1 / 60); return R.look(R.f(i)); },
    knockdown() {
      g.press(0, { heavy: true }, 1);
      const log = [];
      let up = 0;
      for (let n = 0; n < 600 && up < 40; n++) {
        const s = R.frame();
        log.push(s);
        if (log.some((x) => x.state === 'getup') && s.state !== 'getup' && !(s.invuln > 0)) up++;
      }
      return log;
    },
    /** How many pixels the glow changes right now. */
    glowPixels() {
      const f = R.f(1), e = g.engine, gl = e.render.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
      const grab = () => { e.draw(); const px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
      const level = f.guard, a = grab();
      f.model.setGuard(0);
      const b = grab();
      f.model.setGuard(level);
      let n = 0;
      for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 40) n++;
      return n;
    },
  };
});

/** The most times a signal brightens (by a tenth or more, after having fallen) within any one second. */
function flashesPerSecond(values, fps = 60) {
  const ups = [];
  let low = values[0], high = values[0], rising = false;
  values.forEach((v, i) => {
    if (rising) { if (v > high) high = v; else if (high - v >= 0.1) { rising = false; low = v; } }
    else if (v < low) low = v;
    else if (v - low >= 0.1) { rising = true; high = v; ups.push(i); }
  });
  return Math.max(0, ...ups.map((a) => ups.filter((b) => b >= a && b < a + fps).length));
}
const brightness = (s) => (s.shown ? 1 + s.guard + s.flash : 0);

// ---- a real smash, the fall and the get-up ---------------------------------------------------------
for (const who of ['danzig', 'shiloh', 'pumpkin']) {
  const log = await t.game((id) => { R.duel(id === 'danzig' ? 'pumpkin' : 'danzig', id); return R.knockdown(); }, who);
  const first = log.findIndex((s) => s.state === 'getup');
  const end = log.findIndex((s, i) => i > first && s.state !== 'getup' && !(s.invuln > 0)); // first frame it can be hit again
  const immune = (i) => i >= first && i < end;
  check(`${who}: goes down and gets up`, first > 0 && end > first && log.length > end + 30, `rises at frame ${first}, can be hit from frame ${end}: ${((end - first) / 60).toFixed(2)} s`);
  check(`${who}: safe for about 1.5 s in total`, Math.abs((end - first) / 60 - 1.55) < 0.04);
  check(`${who}: the body is drawn in every frame`, log.every((s) => s.shown), `${log.filter((s) => !s.shown).length} hidden of ${log.length}`);
  const wrong = log.filter((s, i) => (s.guard > 0) !== immune(i)).length;
  check(`${who}: the glow is on exactly while the get-up immunity lasts`, first > 0 && wrong === 0, `${wrong} wrong frames`);
  const hold = log.slice(first + 15, end - 25).map((s) => s.guard);
  check(`${who}: it holds steady`, hold.length > 30 && hold.every((v) => v === 1), `${hold.length} frames at full strength`);
  const tail = log.slice(end - 25, end + 1).map((s) => s.guard);
  check(`${who}: it fades without a jump`, tail.every((v, i) => !i || (v <= tail[i - 1] && tail[i - 1] - v < 0.08)), tail.filter((_, i) => i % 5 === 0).map((v) => v.toFixed(2)).join(' '));
  check(`${who}: coat and body agree`, log.every((s) => s.coat));
  const rate = flashesPerSecond(log.map(brightness));
  check(`${who}: at most 3 brightness changes a second`, rate <= 3, `${rate}`);
}

// ---- the glow really reaches the screen ------------------------------------------------------------
let r = await t.game(() => {
  R.duel('danzig', 'shiloh');
  window.__game.press(0, { heavy: true }, 1);
  const out = {}, programs = () => window.__game.engine.render.renderer.info.programs.length;
  for (let n = 0; n < 600; n++) {
    const s = R.frame();
    if (s.state === 'down' && out.down === undefined) { out.down = R.glowPixels(); out.before = programs(); }
    if (s.state === 'free' && s.invuln > 0.5 && s.invuln < 0.8 && out.held === undefined) out.held = R.glowPixels();
    if (out.held !== undefined && s.state === 'free' && !(s.invuln > 0)) { out.after = R.glowPixels(); out.programs = programs(); break; }
  }
  return out;
});
check('the glow shows in the picture, and only then', r.down === 0 && r.held > 60 && r.after === 0, JSON.stringify(r));

check('no shader is built for it in the middle of a match', r.before > 0 && r.before === r.programs, `${r.before} -> ${r.programs}`);

// ---- other kinds of immunity -----------------------------------------------------------------------
r = await t.game(() => {
  R.duel('danzig', 'pumpkin');
  const f = R.f(1), log = [];
  f.startDash();
  for (let n = 0; n < 40; n++) log.push(R.frame());
  return log;
});
check('a dash is immune for a moment but does not glow', r.some((s) => s.invuln > 0) && r.every((s) => s.guard === 0));

r = await t.game(() => {
  R.duel('danzig', 'pumpkin');
  window.__game.press(0, { heavy: true }, 1);
  const f = R.f(1), log = [];
  let dashed = false;
  for (let n = 0; n < 600; n++) {
    log.push(R.frame());
    if (!dashed && f.state === 'free' && f.guarded && f.invuln > 0 && f.invuln < 0.08) { f.startDash(); dashed = true; log.length = 0; }
    else if (dashed && log.length > 30) break;
  }
  return { dashed, log };
});
check('a dash as the glow ends never lights it up again, and it still ends with the immunity',
  r.dashed && r.log.every((s, i) => (s.guard > 0) === (s.invuln > 0) && (!i || s.guard <= r.log[i - 1].guard)));

r = await t.game(() => {
  R.duel('danzig', 'pumpkin');
  window.__game.press(0, { heavy: true }, 1);
  const f = R.f(1), log = [];
  for (let n = 0; n < 600 && !(f.state === 'free' && f.guard === 1); n++) R.frame();
  const at = f.guard;
  window.__game.engine.match.endRound([f]);
  for (let n = 0; n < 60; n++) log.push(R.frame());
  return { at, log };
});
check('the glow leaves when the round ends, although nobody can be hit any more', r.at === 1 && r.log.at(-1).guard === 0 && r.log.at(-1).invuln > 0);

// ---- a comeback in Rampage: 2.5 seconds from the moment of the revival, and the glow for just as long ----
for (const who of ['danzig', 'sucktron']) {
  r = await t.game((id) => {
    const g = window.__game;
    g.start({ mode: 'rampage', players: [{ monster: id, control: 'p1' }, { monster: 'pumpkin', control: 'p2' }], city: 'reno' });
    g.step(2);
    const m = g.engine.match, f = R.f(0), log = [];
    m.startFight();
    m.dropT = 1e9;
    g.step(2);
    f.hp = 0;
    let n = 0;
    while (!f.dead && n++ < 60) R.frame(0);
    while (f.dead && n++ < 1200) R.frame(0);
    if (f.dead) return { log };
    // the frame of the revival is frame 0
    log.push({ ...R.look(f), t: 0 });
    for (let i = 1; i <= 210; i++) log.push({ ...R.frame(0), t: i / 60 });
    return { log };
  }, who);
  const safe = (s) => s.state === 'getup' || s.invuln > 0;
  const end = r.log.findIndex((s) => !safe(s));
  check(`${who}: safe for 2.5 s after a comeback in Rampage`, end > 0 && Math.abs(end / 60 - 2.5) < 0.04 && r.log.slice(end).every((s) => !safe(s)), `${(end / 60).toFixed(2)} s`);
  const wrong = r.log.filter((s) => (s.guard > 0) !== safe(s)).length;
  check(`${who}: the comeback glow lasts exactly as long`, end > 0 && wrong === 0, `${wrong} wrong frames`);
}

// ---- a flurry of blows -----------------------------------------------------------------------------
r = await t.game(() => {
  R.duel('kitty', 'danzig'); // twelve jabs a second
  const k = R.f(0), log = [];
  let hits = 0, hp = R.f(1).hp;
  k.energy = 1;
  window.__game.press(0, { special: true }, 1);
  for (let n = 0; n < 150; n++) {
    log.push(R.frame());
    if (R.f(1).hp < hp) { hits++; hp = R.f(1).hp; }
  }
  return { hits, log };
});
let rate = flashesPerSecond(r.log.map((s) => s.flash));
check("Kitty's flurry: at most 3 red flashes a second", r.hits >= 8 && rate <= 3 && rate >= 1, `${r.hits} blows, ${rate} flashes in the busiest second`);
check('the coat stays readable: a flash is never more than half strength', Math.max(...r.log.map((s) => s.flash)) <= 0.5);

// ... while an ordinary combo keeps its punch: every blow of the three has its own flash and its own light
r = await t.game(() => {
  const g = window.__game;
  R.duel('danzig', 'pumpkin');
  for (let i = 0; i < 90; i++) R.frame();
  const at = [], lights = [], flashes = [];
  g.engine.scene.traverse((o) => { if (o.isPointLight) lights.push(o); });
  let hp = R.f(1).hp, lit = 0;
  for (let n = 0; n < 120; n++) {
    if (n % 10 === 0 && n < 60) g.press(0, { light: true }, 1);
    const s = R.frame(), now = Math.max(...lights.map((l) => l.intensity));
    if (R.f(1).hp < hp) { hp = R.f(1).hp; at.push(n); flashes.push(s.flash); lit += now > 10; }
  }
  return { at, flashes, lit };
});
check('a three-hit combo: every blow flashes and lights up', r.at.length >= 3 && r.lit === r.at.length && r.flashes.every((v) => v > 0.4), JSON.stringify(r));

// light hits keep their light, also right after the effects were cleared for a new match (their clock starts over)
r = await t.game(() => {
  const g = window.__game, fx = g.engine.match.fx, lit = () => {
    let best = 0;
    g.engine.scene.traverse((o) => { if (o.isPointLight) best = Math.max(best, o.intensity); });
    return best;
  };
  R.duel('kitty', 'danzig');
  const p = R.f(1).pos.clone().setY(14), rest = (n) => { for (let i = 0; i < n; i++) g.engine.tick(1 / 60); };
  rest(300);
  const dark = lit();
  fx.impact(p, {});
  const hit = lit();
  fx.clear();
  fx.impact(p, {});
  return { dark, hit, again: lit() };
});
check('a light hit lights the scene, and again after a restart', r.hit > r.dark && r.again > r.dark, JSON.stringify(r));

r = await t.game(async () => {
  // the red edge of the screen runs on real time, like its fade
  const el = document.querySelector('.dp-flash');
  let n = 0;
  el.addEventListener('animationstart', () => n++);
  const until = performance.now() + 2000;
  let calls = 0;
  while (performance.now() < until) {
    window.__game.engine.ui.damageFlash(1);
    calls++;
    await new Promise((ok) => setTimeout(ok, 85));
  }
  return { calls, n };
});
check('red screen edge: at most 3 a second under the same flurry', r.n >= 2 && r.n / 2 <= 3, `${r.calls} blows, ${r.n} flashes in 2 s`);

check('no page errors', t.errors.length === 0, t.errors.slice(0, 3).join(' | '));
await t.close?.();
console.log(failures ? `${failures} FAILED` : 'ALL PASS');
process.exit(failures ? 1 : 0);
