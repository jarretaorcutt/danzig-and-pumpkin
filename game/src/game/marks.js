// Ground telegraphs that warn where a big attack is about to land. Pooled for the life of the app.
import { makeMark } from './models.js';

export function createMarks(scene) {
  const pool = { ring: [], line: [] };
  const active = [];

  function acquire(kind, color, duration) {
    const mesh = pool[kind].pop() || makeMark(kind);
    mesh.material.color.set(color);
    mesh.visible = false;
    scene.add(mesh);
    const mark = {
      kind, mesh, age: 0, duration, done: false,
      ring(pos, radius, floor, grow = 1) {
        if (mark.done) return mark;
        const r = radius * (0.35 + 0.65 * Math.min(1, grow));
        mesh.position.set(pos.x, floor + 0.7, pos.z);
        mesh.scale.set(r, 1, r);
        mesh.visible = true;
        return mark;
      },
      line(pos, yaw, length, width, floor) {
        if (mark.done) return mark;
        mesh.position.set(pos.x, floor + 0.8, pos.z);
        mesh.rotation.y = yaw;
        mesh.scale.set(width, 1, length);
        mesh.visible = true;
        return mark;
      },
      release() {
        if (mark.done) return;
        mark.done = true;
        mesh.removeFromParent();
        mesh.visible = false;
        pool[kind].push(mesh);
      },
    };
    active.push(mark);
    return mark;
  }

  return {
    ring: (color, duration) => acquire('ring', color, duration),
    line: (color, duration) => acquire('line', color, duration),
    update(dt) {
      for (let i = active.length - 1; i >= 0; i--) {
        const mark = active[i];
        if (!mark.done) {
          mark.age += dt;
          // Blink faster as the hit approaches.
          const u = Math.min(1, mark.age / mark.duration);
          mark.mesh.material.opacity = 0.55 + 0.45 * Math.abs(Math.sin(mark.age * (7 + u * 16)));
          if (mark.age > mark.duration + 0.08) mark.release();
        }
        if (mark.done) active.splice(i, 1);
      }
    },
    clear() {
      for (const mark of active) mark.release();
      active.length = 0;
    },
  };
}
