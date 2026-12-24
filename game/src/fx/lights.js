// Pooled point lights that stay in the scene for the whole match (so shaders never recompile), lent to
// explosions, impacts and beams. Fast attack, smooth decay. The two brightest also light smoke and dust.
import * as THREE from 'three';

const ATTACK = 0.035;

export function createLights(parent, count = 2, shared = null) {
  const slots = [];
  for (let i = 0; i < count; i++) {
    const light = new THREE.PointLight(0xffffff, 0, 130, 1.15);
    parent.add(light);
    slots.push({ light, held: false, peak: 0, duration: 1, t: 0 });
  }
  // a light that only smoke can see: works on every tier, even with no real lights
  const ghosts = Array.from({ length: 4 }, () => ({ pos: new THREE.Vector3(), color: new THREE.Color(), peak: 0, duration: 1, t: 0, now: 0, reach: 40 }));

  const envelope = (t, duration) => {
    if (t < 0 || t >= duration) return 0;
    const k = 1 - t / duration;
    return Math.min(1, 0.45 + t / ATTACK) * k * k * (3 - 2 * k);
  };

  return {
    flash(pos, color, intensity, duration = 0.3, lift = 2, delay = 0) {
      let g = ghosts[0];
      for (const x of ghosts) if (x.now < g.now) g = x;
      if (g.now < intensity) {
        g.pos.set(pos.x, pos.y, pos.z); g.color.copy(color);
        g.peak = intensity; g.duration = duration * 1.3; g.t = -delay; g.now = intensity * 0.5; g.reach = 14 + Math.sqrt(intensity) * 3;
      }
      let best = null;
      for (const s of slots) if (!s.held && (!best || s.light.intensity < best.light.intensity)) best = s;
      if (!best || best.light.intensity > intensity * 1.4) return;
      best.peak = intensity;
      best.duration = duration;
      best.t = -delay;
      best.light.color.copy(color);
      best.light.intensity = delay > 0 ? 0 : intensity * 0.45;
      best.light.position.set(pos.x, pos.y + lift, pos.z);
    },
    /** Reserve a light for a continuous effect; may return null. One slot is always kept for flashes. */
    hold(color) {
      let free = 0, s = null;
      for (const x of slots) if (!x.held) { free++; if (!s || x.light.intensity < s.light.intensity) s = x; }
      if (!s || (free < 2 && slots.length > 1)) return null;
      s.held = true;
      s.light.color.copy(color);
      s.light.intensity = 0;
      return s;
    },
    move(s, pos, intensity) {
      s.light.position.set(pos.x, pos.y + 2, pos.z);
      s.light.intensity = intensity;
    },
    release(s) {
      s.held = false;
      s.peak = 0;
      s.light.intensity = 0;
    },
    update(dt) {
      for (const s of slots) {
        if (s.held || s.peak === 0) continue;
        s.t += dt;
        s.light.intensity = s.peak * envelope(s.t, s.duration);
        if (s.t >= s.duration) s.peak = 0;
      }
      if (!shared) return;
      let a = null, b = null;
      for (const g of ghosts) {
        if (g.peak > 0) {
          g.t += dt;
          g.now = g.peak * envelope(g.t, g.duration);
          if (g.t >= g.duration) g.peak = 0;
        } else g.now = 0;
        if (g.now <= 0) continue;
        if (!a || g.now > a.now) { b = a; a = g; } else if (!b || g.now > b.now) b = g;
      }
      for (let i = 0; i < 2; i++) {
        const g = i ? b : a, c = shared.lampCol.value[i];
        if (!g) { c.setRGB(0, 0, 0); continue; }
        shared.lampPos.value[i].set(g.pos.x, g.pos.y, g.pos.z, g.reach);
        c.copy(g.color).multiplyScalar(Math.min(2.2, g.now * 0.024));
      }
    },
    clear() {
      for (const s of slots) { s.held = false; s.peak = 0; s.light.intensity = 0; }
      for (const g of ghosts) { g.peak = 0; g.now = 0; }
    },
    dispose() {
      for (const s of slots) { s.light.removeFromParent(); s.light.dispose(); }
    },
  };
}
