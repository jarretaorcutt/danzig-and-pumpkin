// Two point lights that stay in the scene for the whole match (so shaders never recompile), lent to
// explosions, impacts and beams.
import * as THREE from 'three';

export function createLights(parent, count = 2) {
  const slots = [];
  for (let i = 0; i < count; i++) {
    const light = new THREE.PointLight(0xffffff, 0, 110, 1.15);
    parent.add(light);
    slots.push({ light, held: false, peak: 0, duration: 1, t: 0 });
  }
  return {
    flash(pos, color, intensity, duration = 0.3) {
      let best = null;
      for (const s of slots) if (!s.held && (!best || s.light.intensity < best.light.intensity)) best = s;
      if (!best || best.light.intensity > intensity * 1.4) return;
      best.peak = intensity;
      best.duration = duration;
      best.t = 0;
      best.light.color.copy(color);
      best.light.intensity = intensity;
      best.light.position.set(pos.x, pos.y + 2, pos.z);
    },
    /** Reserve a light for a continuous effect; may return null. */
    hold(color) {
      const s = slots.find((x) => !x.held);
      if (!s) return null;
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
        if (s.held || s.light.intensity === 0) continue;
        s.t += dt;
        const k = 1 - s.t / s.duration;
        s.light.intensity = k > 0 ? s.peak * k * k : 0;
      }
    },
    clear() {
      for (const s of slots) { s.held = false; s.light.intensity = 0; }
    },
    dispose() {
      for (const s of slots) { s.light.removeFromParent(); s.light.dispose(); }
    },
  };
}
