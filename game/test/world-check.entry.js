// Behaviour checks for the City interface, run in headless Chrome by world-check.mjs.
import * as THREE from 'three';
import { createCity } from '../src/world/index.js';
import { createFX } from '../src/fx/index.js';
import { createBus } from '../src/core/events.js';

const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
renderer.setSize(640, 360, false);
renderer.shadowMap.enabled = true;

function setup(cityId, quality) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 16 / 9, 1, 4000);
  camera.position.set(0, 120, 190);
  camera.lookAt(0, 20, -30);
  const bus = createBus();
  const events = { collapse: 0, block: 0, blockCount: 0, prop: 0, types: new Set() };
  bus.on('building:collapse', (e) => { events.collapse++; if (!e.position?.isVector3 || !e.size) events.bad = true; });
  bus.on('block:destroy', (e) => { events.block++; events.blockCount += e.count; });
  bus.on('prop:destroy', (e) => { events.prop++; events.types.add(e.type); });
  const fx = createFX({ scene, camera, quality });
  const t0 = performance.now();
  const city = createCity(cityId, { scene, bus, fx, quality });
  const buildMs = performance.now() - t0;
  const run = (seconds, focus = [city.spawnPoints[0], city.spawnPoints[1]]) => {
    let worst = 0;
    for (let i = 0; i < seconds * 30; i++) {
      const a = performance.now();
      city.update(1 / 30, { camera, time: i / 30, focus });
      worst = Math.max(worst, performance.now() - a);
    }
    return worst;
  };
  return { scene, camera, bus, events, fx, city, buildMs, run };
}

const roofAt = (city, x, z) => city.supportHeight(x, z, 0.5, 1000);
const ground = (city, x, z) => city.groundHeight(x, z);

/** Find a tall building by sampling the public supportHeight, then its west wall. */
function findTower(city, minH = 30, skip = 0) {
  let n = 0;
  for (let z = -10; z > -200; z -= 6) {
    for (let x = -130; x <= 130; x += 6) {
      const h = roofAt(city, x, z);
      if (h - ground(city, x, z) < minH) continue;
      let edge = x;
      while (roofAt(city, edge - 0.5, z) - ground(city, edge - 0.5, z) > minH * 0.6 && edge > x - 60) edge -= 0.5;
      const dir = new THREE.Vector3(1, 0, 0);
      const from = new THREE.Vector3(edge - 3, ground(city, edge - 3, z), z);
      const w = city.findClimbable(from, dir, 9);
      if (!w) continue;
      if (n++ < skip) continue;
      return { x, z, h, edge, w, from, dir };
    }
  }
  return null;
}

function checkCity(cityId, quality) {
  const out = { city: cityId, quality, fails: [] };
  const ok = (cond, msg) => { if (!cond) out.fails.push(msg); return !!cond; };
  const S = setup(cityId, quality);
  const { city, events, scene } = S;
  out.buildMs = Math.round(S.buildMs);

  for (const k of ['id', 'name', 'group', 'bounds', 'spawnPoints', 'groundHeight', 'supportHeight', 'collideCircle', 'damage', 'findClimbable', 'isStanding', 'pickup', 'releaseProp', 'update', 'destructionPercent', 'getPreviewCamera', 'dispose']) {
    ok(city[k] !== undefined, `missing ${k}`);
  }
  const sp = city.spawnPoints;
  ok(sp.length >= 4, 'fewer than 4 spawns');
  out.spawnGap = [Math.round(sp[0].distanceTo(sp[1])), Math.round(sp[2].distanceTo(sp[3]))];
  for (const p of sp) {
    const q = p.clone();
    q.y = ground(city, q.x, q.z);
    ok(!city.collideCircle(q, 8, 24), `spawn ${p.x},${p.z} is inside something`);
    ok(Math.abs(roofAt(city, p.x, p.z) - ground(city, p.x, p.z)) < 8, `spawn ${p.x},${p.z} is under a roof`);
  }
  const pv = city.getPreviewCamera(0);
  const a = pv.position.clone();
  const pv2 = city.getPreviewCamera(12);
  ok(pv2.position.distanceTo(a) > 5 && pv2.target.isVector3, 'preview camera does not move');
  S.run(1);
  renderer.render(scene, S.camera);
  ok(city.destructionPercent() === 0, `destruction starts at ${city.destructionPercent()}`);

  // --- collision, roofs, climbing on a real tower
  const T = findTower(city);
  if (ok(T, 'no climbable tower found')) {
    out.tower = { x: T.x, z: T.z, roof: +T.h.toFixed(1), normal: [T.w.nx, T.w.nz], topY: +T.w.topY.toFixed(1) };
    ok(T.w.nx < -0.7, `wall normal should face west, got ${T.w.nx},${T.w.nz}`);
    ok(Math.abs(T.w.topY - roofAt(city, T.w.x + 1, T.w.z)) < 8, 'climb topY does not match roof');
    ok(city.isStanding(T.w.id), 'tower not standing before damage');
    const inside = new THREE.Vector3(T.edge + 1, ground(city, T.edge, T.z), T.z);
    const before = inside.clone();
    const hit = city.collideCircle(inside, 4, 20);
    ok(hit && hit.building !== undefined && inside.distanceTo(before) > 0.5, 'collideCircle did not push out of a building');
    ok(!city.collideCircle(inside.clone(), 3.9, 20), 'still colliding after push-out');
    const onRoof = new THREE.Vector3(T.x, T.h, T.z);
    const roofBefore = onRoof.clone();
    ok(city.collideCircle(onRoof, 4, 20) === null && onRoof.equals(roofBefore), 'collideCircle pushed a monster standing on a roof');
    ok(city.supportHeight(T.x, T.z, 1, T.h) >= T.h - 0.01, 'roof does not support from above');
    ok(city.supportHeight(T.x, T.z, 1, ground(city, T.x, T.z)) <= ground(city, T.x, T.z) + 4, 'roof supports from street level');

    // how many ground-level smashes to topple it
    const c = new THREE.Vector3(), dir = T.dir;
    let hits = 0, blocks = 0, score = 0;
    const depth = [2, 8, 14, 20, 26];
    const g0 = ground(city, T.x, T.z);
    while (city.isStanding(T.w.id) && hits < 80) {
      c.set(T.edge + depth[hits % depth.length], g0 + 6 + (hits % 3) * 6, T.z + ((hits % 3) - 1) * 9);
      const r = city.damage(c, 10, 60, dir);
      blocks += r.blocks;
      score += r.score;
      hits++;
      S.run(0.2);
    }
    ok(!city.isStanding(T.w.id), 'tower never collapsed');
    S.run(12);
    out.smashesToTopple = hits;
    out.topple = { blocks, score, roofAfter: +roofAt(city, T.x, T.z).toFixed(1) };
    ok(roofAt(city, T.x, T.z) < T.h * 0.6, `roof still at ${roofAt(city, T.x, T.z)} after collapse`);
    ok(events.collapse >= 1, 'no building:collapse event');
    ok(events.block > 0 && events.blockCount > 0, 'no block:destroy event');
  }

  // --- a player who only ever punches the front face, from the street
  const T3 = findTower(city, 30, 90) || findTower(city, 30, 40) || findTower(city, 20, 20);
  if (T3) {
    let hits = 0;
    const c3 = new THREE.Vector3(), g3 = ground(city, T3.edge, T3.z);
    while (city.isStanding(T3.w.id) && hits < 120) {
      // walk up to whatever is still standing, like a monster would, then swing
      const z3 = T3.z + ((hits % 3) - 1) * 6;
      let x3 = T3.edge - 8;
      while (x3 < T3.edge + 60 && !city.collideCircle(c3.set(x3 + 0.5, g3, z3), 5, 20)) x3 += 0.5;
      city.damage(c3.set(x3 + 8, g3 + 7 + (hits % 2) * 7, z3), 10, 60, T3.dir);
      hits++;
      S.run(0.2);
    }
    out.faceOnlySmashes = city.isStanding(T3.w.id) ? `still standing after ${hits}` : hits;
    ok(hits < 60, 'a tower cannot be brought down from one side');
    S.run(8);
  }

  // --- a single light hit only breaks what it touches
  const T2 = findTower(city, 30, 60) || findTower(city, 20, 10);
  if (T2) {
    const r = city.damage(new THREE.Vector3(T2.edge + 1, ground(city, T2.edge, T2.z) + 8, T2.z), 6, 20, T2.dir);
    out.lightHitBlocks = r.blocks;
    ok(city.isStanding(T2.w.id), 'one light hit flattened a tower');
  }

  // --- props
  const got = [];
  const V = new THREE.Vector3();
  for (let z = -60; z <= 180 && got.length < 6; z += 12) {
    for (let x = -120; x <= 120 && got.length < 6; x += 12) {
      const p = city.pickup(V.set(x, ground(city, x, z) + 3, z), 10);
      if (p) got.push(p);
    }
  }
  out.pickedUp = got.map((p) => `${p.type}:${p.mass}/${p.damage}`);
  if (ok(got.length >= 3, `only picked up ${got.length} props`)) {
    for (const p of got) {
      ok(p.object?.isObject3D && !p.object.parent, 'picked object is still attached');
      ok(typeof p.type === 'string' && p.mass > 0 && p.damage > 0, 'bad prop fields');
    }
    const before = events.prop;
    const p = got[0];
    scene.add(p.object);
    p.object.position.set(0, 8, 0);
    city.releaseProp(p, new THREE.Vector3(0, 8, 0));
    ok(!p.object.parent, 'releaseProp left the object in the scene');
    ok(events.prop > before, 'no prop:destroy on impact');
  }

  // --- flatten everything with slams
  const meshCountBefore = scene.children.length;
  let worstFrame = 0, damageMs = 0, calls = 0;
  const marks = [];
  const c = new THREE.Vector3();
  for (let pass = 0; pass < 4 && city.destructionPercent() < 99.5; pass++) {
    for (let x = -228; x <= 228; x += 24) {
      for (let z = -232; z <= 236; z += 24) {
        for (let y = 2; y <= 162; y += 22) {
          if (y > 2 && roofAt(city, x, z) < y - 22 && roofAt(city, x + 12, z + 12) < y - 22 && roofAt(city, x - 12, z - 12) < y - 22) break;
          const a0 = performance.now();
          city.damage(c.set(x + pass * 5, ground(city, x, z) + y, z + pass * 3), 22, 120, null);
          damageMs = Math.max(damageMs, performance.now() - a0);
          calls++;
        }
      }
      worstFrame = Math.max(worstFrame, S.run(0.25));
    }
    worstFrame = Math.max(worstFrame, S.run(8));
    marks.push(+city.destructionPercent().toFixed(1));
  }
  out.destructionByPass = marks;
  out.slamCalls = calls;
  out.worstUpdateMs = +worstFrame.toFixed(1);
  out.worstDamageMs = +damageMs.toFixed(1);
  out.final = +city.destructionPercent().toFixed(1);
  out.events = { collapse: events.collapse, blockEvents: events.block, blocks: events.blockCount, prop: events.prop, propTypes: [...events.types] };
  ok(out.final >= 95, `only reached ${out.final}%`);
  ok(events.collapse >= 20, `only ${events.collapse} collapses`);
  ok(!events.bad, 'bad collapse payload');
  ok(scene.children.length <= meshCountBefore + 40, 'scene keeps growing');
  // every spawn still works on a flattened city
  for (const p of sp) ok(Number.isFinite(city.supportHeight(p.x, p.z, 8, 1000)), 'bad support after flattening');

  // --- dispose
  renderer.render(scene, S.camera);
  const mem = { ...renderer.info.memory };
  city.dispose();
  S.fx.dispose?.();
  renderer.render(scene, S.camera);
  out.memory = { before: mem, after: { ...renderer.info.memory } };
  out.sceneChildrenAfterDispose = scene.children.length;
  ok(!scene.children.includes(city.group), 'group still in scene after dispose');
  ok(scene.fog === null && scene.background === null, 'fog/background not restored');
  return out;
}

/** Build and dispose repeatedly: GPU resources must not pile up. */
function leakCheck() {
  const seen = [];
  for (const id of ['reno', 'sanfrancisco', 'reno', 'sanfrancisco', 'reno', 'sanfrancisco']) {
    const S = setup(id, 'high');
    S.run(0.2);
    renderer.render(S.scene, S.camera);
    S.city.dispose();
    S.fx.dispose?.();
    renderer.render(S.scene, S.camera);
    seen.push([renderer.info.memory.geometries, renderer.info.memory.textures]);
  }
  return seen;
}

/** For every climbable building found: how many street-level smashes (60/r10) from the west bring it down? */
function toughness(cityId) {
  const probe = setup(cityId, 'low');
  const found = new Map();
  const dir = new THREE.Vector3(1, 0, 0), from = new THREE.Vector3();
  for (let z = -230; z <= 232; z += 4) {
    for (let x = -236; x <= 232; x += 4) {
      const g = ground(probe.city, x, z);
      if (roofAt(probe.city, x, z) - g > 9) continue;
      const w = probe.city.findClimbable(from.set(x, g, z), dir, 5);
      if (!w || w.nx >= 0) continue;
      const e = found.get(w.id);
      if (!e) found.set(w.id, { x: w.x, z0: z, z1: z, h: Math.round(w.topY - g) });
      else { e.x = Math.min(e.x, w.x); e.z0 = Math.min(e.z0, z); e.z1 = Math.max(e.z1, z); }
    }
  }
  probe.city.dispose();
  const rows = [];
  for (const [id, t] of found) {
    t.z = (t.z0 + t.z1) / 2;
    if (t.h < 24) continue;
    const S = setup(cityId, 'low');
    const c = new THREE.Vector3();
    const g = ground(S.city, t.x - 1, t.z);
    let hits = 0;
    while (S.city.isStanding(id) && hits < 40) {
      const z = t.z + ((hits % 3) - 1) * 5;
      let x = t.x - 8;
      while (x < t.x + 60 && !S.city.collideCircle(c.set(x + 0.5, g, z), 5, 20)) x += 0.5;
      S.city.damage(c.set(x + 8, g + 7 + (hits % 2) * 7, z), 10, 60, dir);
      hits++;
      S.run(0.2);
    }
    rows.push([Math.round(t.x), Math.round(t.z), t.h, Math.round(t.z1 - t.z0), S.city.isStanding(id) ? '>40' : hits]);
    S.city.dispose();
  }
  return rows;
}

function trace(cityId, wx, wz) {
  const S = setup(cityId, 'low');
  const c = new THREE.Vector3(), dir = new THREE.Vector3(1, 0, 0);
  const g = ground(S.city, wx - 1, wz);
  const w = S.city.findClimbable(c.set(wx - 3, g, wz), dir, 5);
  const log = [];
  for (let hits = 0; hits < 14; hits++) {
    const z = wz + ((hits % 3) - 1) * 5;
    let x = wx - 8;
    while (x < wx + 60 && !S.city.collideCircle(c.set(x + 0.5, g, z), 5, 20)) x += 0.5;
    const r = S.city.damage(c.set(x + 8, g + 7 + (hits % 2) * 7, z), 10, 60, dir);
    log.push([Math.round(x - wx), z - wz, r.blocks, r.collapsed, w && S.city.isStanding(w.id)]);
    S.run(0.2);
  }
  S.city.dispose();
  return log;
}

/** Reno: every named landmark can be brought down and says its name, and a balloon in reach can be popped. */
function landmarks(cityId = 'reno') {
  const S = setup(cityId, 'high'), news = [];
  S.bus.on('news', (e) => news.push(e));
  S.run(0.2);
  // sweep the river for balloons, at the height a leaping monster reaches
  const hit = S.city.damage(new THREE.Vector3(0, 40, 80), 150, 1, new THREE.Vector3(0, 0, 1));
  const balloons = news.filter((e) => e.type === 'balloon').length;
  const again = news.length;
  S.city.damage(new THREE.Vector3(0, 40, 80), 150, 1, new THREE.Vector3(0, 0, 1));
  const twice = news.filter((e) => e.type === 'balloon').length - balloons;
  const spots = { 'the Reno Arch': [-28, -52, 28], 'Giggles the Clown': [50, -56], 'the Silver Legend dome': [-66, -184], 'the Golden Turtle': [64, 174], 'the County Courthouse': [-66, 164],
    'the Space Whale': [36, 54], 'the BELIEVE sign': [80, 55], 'the very first Reno Arch': [122, 54], 'the Bowling Stadium': [183, -88], 'the ballpark': [178, 172] };
  const blows = {};
  for (const [name, [x0, z, x1 = x0]] of Object.entries(spots)) {
    for (let n = 1; n <= 60 && !blows[name]; n++) {
      const a = n * 2.4, r = n % 3 ? (x1 === x0 ? 16 : 4) : 0, x = n % 2 ? x0 : x1;
      S.city.damage(new THREE.Vector3(x + Math.sin(a) * r, 5 + (n % 3) * 4, z + Math.cos(a) * r), 9, 40, new THREE.Vector3(Math.sin(a), 0, Math.cos(a)));
      S.run(0.05);
      if (news.some((e) => e.type === 'landmark' && e.value === name)) blows[name] = n;
    }
    blows[name] ||= 'STILL STANDING';
  }
  S.run(3);
  S.city.dispose();
  return { balloons, twice, score: hit.score, blows, again };
}

window.__check = { checkCity, leakCheck, toughness, trace, landmarks };
window.__ready = true;
