// Contract checks for the monster module: run with `node test/monsters-verify.mjs`.
import * as THREE from 'three';
import { createMonster, prewarmMonster } from '../src/monsters/index.js';
import { costumesOf } from '../src/monsters/wardrobe.js';
import { ROSTER } from '../src/monsters/roster.js';
import { ANIMS, LOOPING_ANIMS, HIT_T, RELEASE_T } from '../src/core/constants.js';

const SOCKETS = ['mouth', 'eyes', 'head', 'chest', 'handL', 'handR', 'footL', 'footR', 'carry', 'grab', 'tail'];
const v = new THREE.Vector3();

/** Lowest skinned vertex height, sampling every `step`th vertex. */
function lowest(m, step = 7) {
  m.root.updateMatrixWorld(true);
  m.skeleton.update();
  let min = Infinity, max = -Infinity, bad = 0, who = '';
  for (const mesh of m.meshes) {
    const pos = mesh.geometry.attributes.position;
    for (let i = 0; i < pos.count; i += step) {
      mesh.getVertexPosition(i, v);
      v.applyMatrix4(mesh.matrixWorld);
      if (!Number.isFinite(v.x + v.y + v.z)) bad++;
      if (v.y < min) {
        min = v.y;
        who = m.skeleton.bones[mesh.geometry.attributes.skinIndex.getX(i)].name;
      }
      if (v.y > max) max = v.y;
    }
  }
  return { min, max, bad, who };
}

const run = (m, seconds, o) => { for (let t = 0; t < seconds - 1e-6; t += 1 / 60) m.update(1 / 60, o); };

window.verify = () => {
  const fails = [];
  const report = {};
  const check = (ok, msg) => { if (!ok) fails.push(msg); };

  for (const r of ROSTER) {
    const id = r.id;
    const t0 = performance.now();
    prewarmMonster(id, 'high');
    const buildMs = Math.round(performance.now() - t0);
    const t1 = performance.now();
    const m = createMonster(id);
    const createMs = +(performance.now() - t1).toFixed(1);
    const R = report[id] = { buildMs, createMs, tris: m.triangles, meshes: m.meshes.length };

    check(m.id === id && m.def && m.def.id === id, `${id}: id/def`);
    check(m.root && m.root.isObject3D, `${id}: root`);
    check(m.height === r.height && m.radius === r.radius, `${id}: height/radius ${m.height}/${m.radius}`);
    check(m.triangles <= 70000, `${id}: triangles ${m.triangles}`);

    run(m, 0.5, {});
    const s = {};
    for (const n of SOCKETS) {
      const out = new THREE.Vector3();
      const got = m.getSocket(n, out);
      check(got === out, `${id}: getSocket ${n} did not return out`);
      check(Number.isFinite(out.x + out.y + out.z), `${id}: socket ${n} not finite`);
      s[n] = [+out.x.toFixed(1), +out.y.toFixed(1), +out.z.toFixed(1)];
    }
    R.sockets = s;
    check(s.handL[0] > 0 && s.handR[0] < 0, `${id}: hands on wrong sides`);
    check(s.mouth[2] > 0 && s.eyes[2] > 0, `${id}: mouth/eyes should face +Z`);
    check(s.carry[1] > m.height, `${id}: idle carry below head ${s.carry[1]}`);

    // sockets follow the root transform
    m.root.position.set(100, 20, -50);
    m.root.rotation.y = Math.PI / 2;
    m.getSocket('mouth', v);
    check(v.x > 100 + 1 && v.y > 20, `${id}: socket ignores root transform (${v.x.toFixed(1)},${v.y.toFixed(1)},${v.z.toFixed(1)})`);
    m.root.position.set(0, 0, 0);
    m.root.rotation.y = 0;
    run(m, 0.3, {});

    // play() semantics
    m.play('walk');
    run(m, 0.3, { speed: 14 });
    const before = m.animTime;
    m.play('walk');
    check(m.animTime === before, `${id}: looping anim restarted`);
    m.play('light1', { duration: 0.4 });
    run(m, 0.2, {});
    m.play('light1', { duration: 0.4 });
    check(m.animTime === 0, `${id}: one-shot did not restart`);
    m.play('nonsense');
    check(m.anim === 'idle', `${id}: unknown anim`);

    // every animation: no NaNs, and how far anything sinks below the road
    const sink = {};
    for (const anim of ANIMS) {
      m.play('idle', { fade: 0 });
      run(m, 0.2, {});
      const loop = LOOPING_ANIMS.includes(anim);
      const dur = loop ? 1.2 : 1.0;
      m.play(anim, { duration: loop ? undefined : dur });
      check(m.anim === anim, `${id}: play(${anim}) gave ${m.anim}`);
      let worst = Infinity, bad = 0, who = '';
      const air = anim === 'air' || anim === 'airAttack';
      const o = { speed: anim === 'run' ? 30 : anim === 'walk' || anim === 'carryWalk' ? 14 : 0, vy: anim === 'climb' ? 8 : 0, grounded: !air };
      for (let k = 0; k < 8; k++) {
        run(m, dur / 8, o);
        const b = lowest(m, 11);
        if (b.min < worst) { worst = b.min; who = b.who; }
        bad += b.bad;
      }
      check(!bad, `${id}: ${anim} produced NaN vertices`);
      sink[anim] = +worst.toFixed(1);
      if (worst < -1.5) (R.culprit ??= {})[anim] = who;
    }
    R.sink = sink;

    // knockdown ends lying down, getup ends standing
    m.play('knockdown', { duration: 0.9 });
    run(m, 1.3, {});
    const down = lowest(m);
    R.downTop = +down.max.toFixed(1);
    m.getSocket('chest', v);
    check(v.y < m.height * 0.45, `${id}: knockdown not lying (chest ${v.y.toFixed(1)})`);
    m.play('getup', { duration: 0.9 });
    run(m, 1.2, {});
    m.getSocket('head', v);
    check(v.y > m.height * 0.5, `${id}: getup not standing (head ${v.y.toFixed(1)})`);
    m.play('defeat', { duration: 1.6 });
    run(m, 2.2, {});
    m.getSocket('chest', v);
    check(v.y < m.height * 0.45, `${id}: defeat not lying (chest ${v.y.toFixed(1)})`);

    // contact / release poses: grab socket in front, carried object leaves from above
    m.play('grab', { duration: 0.5 });
    run(m, 0.5 * HIT_T, {});
    m.getSocket('grab', v);
    R.grabAtHit = [+v.x.toFixed(1), +v.y.toFixed(1), +v.z.toFixed(1)];
    check(v.z > m.radius * 0.6, `${id}: grab socket not in front (${v.z.toFixed(1)})`);
    m.play('carryThrow', { duration: 0.7 });
    run(m, 0.7 * RELEASE_T, {});
    m.getSocket('carry', v);
    R.releaseCarry = [+v.x.toFixed(1), +v.y.toFixed(1), +v.z.toFixed(1)];

    // effects
    m.play('idle', { fade: 0 });
    m.flash(0xff0000, 0.2);
    m.update(1 / 60, {});
    check(m.bodyMat.userData.uniforms.uFlash.value > 0.5, `${id}: flash`);
    run(m, 0.4, {});
    check(m.bodyMat.userData.uniforms.uFlash.value === 0, `${id}: flash did not clear`);
    m.setRage(true);
    run(m, 0.6, {});
    check(m.bodyMat.userData.uniforms.uRage.value > 0.2, `${id}: rage`);
    m.setRage(false);
    run(m, 1.2, {});
    check(m.bodyMat.userData.uniforms.uRage.value < 0.01, `${id}: rage did not clear`);
    m.setGuard(1);
    check(m.inner.visible && m.root.visible && m.materials.every((x) => (x.userData.uniforms.uGuard?.value ?? 1) === 1), `${id}: setGuard(1)`);
    m.setGuard(0);
    check(m.bodyMat.userData.uniforms.uGuard.value === 0, `${id}: setGuard(0)`);

    // cost of one update
    m.play('run');
    const t2 = performance.now();
    for (let i = 0; i < 600; i++) m.update(1 / 60, { speed: 30 });
    R.updateMs = +((performance.now() - t2) / 600).toFixed(3);

    // second instance shares geometry, has its own materials, variant differs
    const b = createMonster(id, { variant: 1 });
    check(b.meshes[0].geometry === m.meshes[0].geometry, `${id}: geometry not cached`);
    check(b.bodyMat !== m.bodyMat, `${id}: materials shared`);
    check(!b.bodyMat.userData.uniforms.uRimColor.value.equals(m.bodyMat.userData.uniforms.uRimColor.value), `${id}: variant looks identical`);
    const scene = new THREE.Scene();
    scene.add(b.root);
    b.dispose();
    check(!b.root.parent, `${id}: dispose left root attached`);

    for (const q of ['medium', 'low']) {
      const t3 = performance.now();
      const lm = createMonster(id, { quality: q });
      R[q] = { tris: lm.triangles, ms: Math.round(performance.now() - t3) };
      check(lm.triangles < m.triangles, `${id}: ${q} not lighter`);
      lm.dispose();
    }
    // costumes: an extra piece on the same bones that shares the body's lights, and comes off again without a trace
    const plain = m.meshes.map((x) => x.geometry), idle = m.getSocket('carry').y;
    for (const c of costumesOf(id)) {
      m.setCostume(c.id);
      const cloth = m.meshes.at(-1), cu = cloth.material.userData.uniforms, bu = m.bodyMat.userData.uniforms;
      check(m.meshes.length === plain.length + 1 && cloth.skeleton === m.skeleton, `${id} ${c.id}: cloth not on the skeleton`);
      check(cu.uFlash === bu.uFlash && cu.uRage === bu.uRage && cu.uGuard === bu.uGuard, `${id} ${c.id}: cloth misses the flash, rage or guard light`);
      m.play('carryIdle', { fade: 0 });
      run(m, 0.3);
      check(m.getSocket('carry').y >= m.outfit.top * (m.height / m.species.height) * 0.98 || m.outfit.top <= m.geo.body.boundingBox.max.y, `${id} ${c.id}: a load would sit inside the hat`);
      m.play('idle', { fade: 0 });
    }
    m.setCostume(costumesOf(id)[0].id, { locked: true });
    check(m.meshes.at(-1).material.userData.uniforms.uMask.value === 1, `${id}: locked costume is not a silhouette`);
    m.setCostume(null);
    check(m.meshes.length === plain.length && m.meshes.every((x, i) => x.geometry === plain[i]) && m.getSocket('carry').y === idle, `${id}: taking the costume off left something behind`);
    const again = createMonster(id, { costume: costumesOf(id)[0].id });
    let freed = 0;
    again.outfit.mesh.addEventListener('dispose', () => { freed++; });
    again.dispose();
    check(freed === 1, `${id}: costume not freed on dispose`);
    m.dispose();
  }
  const stray = createMonster('nobody-by-this-name');
  check(stray.id === 'danzig', `unknown id gave ${stray.id}`);
  stray.dispose();
  return { fails, report };
};

/** Lowest point of each hand while standing and walking (negative = into the road). */
window.hands = () => ROSTER.map(({ id }) => {
  const m = createMonster(id);
  const out = { id };
  for (const [anim, speed] of [['idle', 0], ['walk', 14]]) {
    m.play(anim, { fade: 0 });
    let min = Infinity;
    for (let k = 0; k < 12; k++) {
      run(m, 0.1, { speed });
      m.root.updateMatrixWorld(true);
      m.skeleton.update();
      for (const mesh of m.meshes) {
        const { position, skinIndex } = mesh.geometry.attributes;
        for (let i = 0; i < position.count; i += 3) {
          if (!/^(ha|cl)/.test(m.skeleton.bones[skinIndex.getX(i)].name)) continue;
          mesh.getVertexPosition(i, v);
          min = Math.min(min, v.applyMatrix4(mesh.matrixWorld).y);
        }
      }
    }
    out[anim] = +min.toFixed(1);
  }
  m.dispose();
  return out;
});

window.__done = true;
