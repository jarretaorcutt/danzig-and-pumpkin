// window.__game: deterministic control of the game for automated tests.

export function createDebugHook(engine, ready, errors) {
  const fighter = (slot) => engine.match?.fighters[slot] || null;
  return {
    ready,
    engine,
    start(config) {
      engine.startGame(config);
      if (engine.match?.phase === 'card' && config.skipCard) engine.next();
    },
    setManual(on) {
      engine.manual = !!on;
      engine.last = performance.now();
    },
    /** Advance the simulation; the last frame (or every `renderEvery`th) is drawn. */
    step(frames = 1, dt = 1 / 60, renderEvery = 0) {
      for (let i = 0; i < frames; i++) {
        engine.tick(dt);
        if (renderEvery && i % renderEvery === 0) engine.draw();
      }
      engine.draw();
    },
    snapshot() {
      const m = engine.match;
      const inMatch = engine.view === 'match' && m;
      const info = engine.render.renderer.info;
      return {
        screen: engine.ui.screen,
        mode: inMatch ? m.mode : engine.view,
        state: engine.paused ? 'paused' : inMatch ? m.phase : engine.view,
        time: m ? +m.elapsed.toFixed(3) : 0,
        fighters: m ? m.snapshot() : [],
        destruction: m ? +m.city.destructionPercent().toFixed(2) : 0,
        score: m ? m.score : 0,
        hiScore: m ? m.hiScore : 0,
        round: m ? m.round : 0,
        timer: m && m.timer !== null ? +m.timer.toFixed(2) : null,
        stage: m && m.mode === 'story' ? m.stage + 1 : 0,
        city: m ? m.cityId : null,
        units: m ? m.military.units.map((u) => ({ kind: u.kind, hp: u.hp, x: u.pos.x, y: u.pos.y, z: u.pos.z })) : [],
        pickups: m ? m.pickups.items.map((i) => ({ type: i.type, x: i.pos.x, y: i.pos.y, z: i.pos.z })) : [],
        projectiles: m ? m.projectiles.live.length : 0,
        results: m ? m.results : null,
        camera: engine.render.camera.position.toArray().map((v) => +v.toFixed(1)),
        memory: { ...info.memory, programs: info.programs?.length || 0 },
        render: { calls: info.render.calls, triangles: info.render.triangles },
        fps: Math.round(engine.fps),
        errors: errors.slice(),
      };
    },
    press(slot, held, frames = 2) {
      engine.input.inject(slot, held, frames);
    },
    teleport(slot, x, z) {
      const f = fighter(slot);
      if (!f) return;
      const city = engine.match.city;
      f.setState('free');
      f.vel.set(0, 0, 0);
      f.pos.set(x, city.groundHeight(x, z), z);
      f.pos.y = city.supportHeight(x, z, f.radius * 0.55, f.pos.y);
      f.grounded = true;
      f.syncModel(0);
    },
    setMeter(slot, { hp, energy, rage } = {}) {
      const f = fighter(slot);
      if (!f) return;
      if (hp !== undefined) f.hp = Math.max(0, Math.min(f.maxHp, hp));
      if (energy !== undefined) f.energy = Math.max(0, Math.min(1, energy));
      if (rage !== undefined) {
        f.setRaging(false);
        f.rage = Math.max(0, Math.min(1, rage));
        if (f.rage >= 1) f.setRaging(true);
      }
    },
  };
}
