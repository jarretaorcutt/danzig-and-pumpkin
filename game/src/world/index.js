// World module: builds a destructible city and answers the engine's questions about it.
import * as THREE from 'three';
import { ARENA_HALF } from '../core/constants.js';
import { cityById } from './cities.js';
import { rng, clamp } from './util.js';
import { Parts } from './parts.js';
import { facadeMaterial } from './facade.js';
import { StructureSystem, STATE } from './structures.js';
import { Props } from './props.js';
import { Chunks } from './debris.js';
import { SignAtlas, Riders, registerTrimTypes } from './decor.js';
import { GroundPainter, groundMaterial, terrainMesh, apronTextures, GROUND_EXTENT } from './ground.js';
import { skyMesh, installHeightFog, setHeightFog } from './sky.js';
import { createWeather } from './weather.js';
import { buildReno } from './reno.js';
import { buildNorthPole } from './northpole.js';
import { buildSanFrancisco } from './sanfrancisco.js';
import { buildTahoe } from './tahoe.js';
import { buildMountRose } from './mountrose.js';

installHeightFog(); // before any material compiles

const BUILDERS = { reno: buildReno, sanfrancisco: buildSanFrancisco, tahoe: buildTahoe, mountrose: buildMountRose, northpole: buildNorthPole };
const SEEDS = { reno: 1868, sanfrancisco: 1906, tahoe: 6225, mountrose: 10785, northpole: 1225 };

/** Wrap fx so a missing effect can never break the city. */
function safeFx(fx) {
  const names = ['dust', 'debris', 'explosion', 'sparks', 'impact', 'shockwave', 'fire', 'smoke', 'splash', 'glass', 'shake'];
  const out = {};
  for (const n of names) out[n] = typeof fx?.[n] === 'function' ? (...a) => fx[n](...a) : () => {};
  return out;
}

/** Does the segment p0->p1 cross the box (grown by m)? */
function segmentHitsBox(p0, x1, y1, z1, a, m) {
  let tmin = 0, tmax = 0.96;
  const dx = x1 - p0.x, dy = y1 - p0.y, dz = z1 - p0.z;
  let inv, t0, t1;
  inv = 1 / (dx || 1e-9); t0 = (a.minX - m - p0.x) * inv; t1 = (a.maxX + m - p0.x) * inv;
  if (t0 > t1) { const s = t0; t0 = t1; t1 = s; }
  tmin = Math.max(tmin, t0); tmax = Math.min(tmax, t1);
  if (tmin > tmax) return false;
  inv = 1 / (dy || 1e-9); t0 = (a.minY - p0.y) * inv; t1 = (a.maxY + m - p0.y) * inv;
  if (t0 > t1) { const s = t0; t0 = t1; t1 = s; }
  tmin = Math.max(tmin, t0); tmax = Math.min(tmax, t1);
  if (tmin > tmax) return false;
  inv = 1 / (dz || 1e-9); t0 = (a.minZ - m - p0.z) * inv; t1 = (a.maxZ + m - p0.z) * inv;
  if (t0 > t1) { const s = t0; t0 = t1; t1 = s; }
  tmin = Math.max(tmin, t0); tmax = Math.min(tmax, t1);
  return tmin <= tmax;
}

export function createCity(cityId, { scene, bus, fx, quality = 'high', night = false } = {}) {
  const meta = cityById(cityId);
  const dark = !meta.day || !!night; // cities without a daytime look are always night
  const low = quality === 'low';
  const high = quality === 'high';
  const effects = safeFx(fx);
  const group = new THREE.Group();
  group.name = `city-${meta.id}`;
  scene.add(group);
  const previous = { background: scene.background, fog: scene.fog };

  const parts = new Parts(1024);
  const U = {
    uParts: parts.uniform,
    uTime: { value: 0 },
    uNight: { value: 1 },
    uSkyTop: { value: new THREE.Color() },
    uSkyHor: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uSunColor: { value: new THREE.Color() },
    uWet: { value: 0 },
    uSnow: { value: 0 },
  };
  const material = facadeMaterial(U);
  const painter = new GroundPainter(high ? 3072 : 2048, 1024);
  const disposables = [material];
  let sys = null;

  const C = {
    id: meta.id, quality, low, night: dark, scene, group, U, parts, material, painter, fx: effects, bus,
    rand: rng(SEEDS[meta.id] ?? 1868),
    groundStatic: () => 0,
    followers: [], anims: [], disposables, lightsDirty: false,
  };
  const groundHeight = (x, z) => {
    const h = C.groundStatic(x, z);
    if (h < -0.5 && sys) {
      const d = sys.deckAt(x, z);
      if (d !== null) return d;
    }
    return h;
  };

  const chunks = new Chunks(group, low ? 280 : 600, groundHeight);
  sys = new StructureSystem({ group, parts, material, groundHeight, fx: effects, bus, chunks, shadows: !low });
  registerTrimTypes(sys, U);
  const props = new Props({
    group, groundHeight, rubbleHeight: (x, z) => sys.rubbleHeight(x, z), fx: effects, bus, chunks, shadows: !low,
  });
  const atlas = new SignAtlas(2048);
  const riders = new Riders({ group, parts, sys, fx: effects, groundHeight });
  Object.assign(C, { sys, props, atlas, riders, chunks });

  const layout = (BUILDERS[meta.id] ?? buildReno)(C);
  const theme = layout.theme;
  U.uWet.value = theme.wet ?? 0;
  U.uSnow.value = theme.snow ?? 0;

  sys.finalize();
  props.finalize();
  atlas.build(group, U);

  // ---- ground
  const tex = painter.textures();
  const groundMat = groundMaterial(tex, {
    lightIntensity: theme.groundLight ?? 1, U, quality, wet: U.uWet.value, snow: U.uSnow.value, night: !!theme.night,
  });
  const ground = terrainMesh(layout.xs, layout.zs, layout.groundHeight, GROUND_EXTENT, groundMat);
  group.add(ground);
  disposables.push(ground.geometry, groundMat, tex.map, tex.light);
  if (layout.apron !== false) {
    // land out to the mountains: a repeating block of streets and lamp dots, so it reads as sprawl
    const E = GROUND_EXTENT, F = 900, TILE = 120;
    const sprawl = apronTextures(theme.night);
    const mat = new THREE.MeshStandardMaterial({
      map: sprawl.map, emissiveMap: sprawl.light, emissive: 0xffffff, emissiveIntensity: theme.night ? 0.9 : 0.25, roughness: 1,
    });
    disposables.push(mat, sprawl.map, sprawl.light);
    for (const [x0, z0, x1, z1] of [[-F, -F, F, -E], [-F, E, F, F], [-F, -E, -E, E], [E, -E, F, E]]) {
      const geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0);
      geo.rotateX(-Math.PI / 2);
      const pos = geo.attributes.position, uv = geo.attributes.uv;
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + cx) / TILE, -(pos.getZ(i) + cz) / TILE);
      const m = new THREE.Mesh(geo, mat);
      m.position.set(cx, -0.05, cz);
      group.add(m);
      disposables.push(geo);
    }
  }

  // ---- sky, fog and light
  U.uNight.value = theme.uNight;
  U.uSkyTop.value.set(theme.skyTop);
  U.uSkyHor.value.set(theme.skyHor);
  U.uSunDir.value.copy(theme.glintDir).normalize();
  U.uSunColor.value.set(theme.glint);
  const sky = skyMesh(U, { night: theme.night, moonDir: theme.moonDir, mid: theme.skyMid, low: theme.skyLow, quality, ...theme.sky });
  group.add(sky);
  disposables.push(sky.geometry, sky.material);
  scene.background = new THREE.Color(theme.skyHor);
  scene.fog = new THREE.Fog(theme.fog[0], theme.fog[1], theme.fog[2]);
  setHeightFog(theme.mist);
  // what the post chain needs to know about this city (read every frame)
  const look = {
    sunDir: (theme.night ? theme.moonDir : theme.glintDir).clone().normalize(),
    sunColor: new THREE.Color(theme.look.sunColor), rays: theme.look.rays,
    envSky: sky, envIntensity: theme.look.envIntensity, grade: theme.look.grade,
  };
  scene.userData.look = look;
  const weather = createWeather({ id: meta.id, U, quality, theme, layout });
  group.add(weather.group);

  const hemi = new THREE.HemisphereLight(theme.hemi[0], theme.hemi[1], theme.hemi[2]);
  group.add(hemi);
  const sunDir = theme.sun.dir.clone().normalize();
  const sun = new THREE.DirectionalLight(theme.sun.color, theme.sun.intensity);
  sun.position.copy(sunDir).multiplyScalar(320);
  sun.castShadow = true;
  const mapSize = high ? 4096 : 2048;
  sun.shadow.mapSize.set(mapSize, mapSize);
  const sc = sun.shadow.camera;
  const span = 125; // half-width of the shadowed area, which follows the fighters
  sc.left = -span; sc.right = span; sc.top = span; sc.bottom = -span; sc.near = 20; sc.far = 760;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = high ? 0.35 : 0.6;
  sun.shadow.radius = high ? 1.6 : 1;
  // light-space axes, to move the map in whole texels so shadow edges never crawl
  const texel = (span * 2) / mapSize;
  const sunX = new THREE.Vector3(0, 1, 0).cross(sunDir).normalize(), sunY = new THREE.Vector3().crossVectors(sunDir, sunX);
  const shadowAt = new THREE.Vector3(0, -1, 0), aim = new THREE.Vector3();
  group.add(sun, sun.target);
  for (const l of [theme.rim, theme.fill]) {
    const d = new THREE.DirectionalLight(l.color, l.intensity);
    d.position.copy(l.dir).normalize().multiplyScalar(200);
    group.add(d);
  }
  // Every city has the same number of lights: a different count would make the browser rebuild every material.
  const points = (theme.points || []).slice(0, low ? 1 : 3);
  while (points.length < (low ? 1 : 3)) points.push([0, 30, 0, 0xffffff, 0, 100]);
  for (const [x, y, z, color, intensity, distance] of points) {
    const p = new THREE.PointLight(color, intensity, distance, 0);
    p.position.set(x, y, z);
    group.add(p);
  }

  // ------------------------------------------------------------------ per-frame

  let time = 0;
  let lightTimer = 0;
  let farChecked = null;
  const splashLast = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];

  function updateFades(dt, camera, focus) {
    const k = Math.min(1, dt * 7);
    for (const s of sys.list) {
      if (s.deck || s.state === STATE.DOWN) continue;
      let target = 0;
      if (camera && focus && s.state === STATE.STANDING) {
        const a = s.aabb;
        if (a.maxY - s.base > 8) {
          const cp = camera.position;
          for (const f of focus) {
            if (!f) continue;
            // a monster standing on this roof is not hidden by it
            if (f.y > a.maxY - 6 && f.x > a.minX && f.x < a.maxX && f.z > a.minZ && f.z < a.maxZ) continue;
            if (segmentHitsBox(cp, f.x, f.y + 16, f.z, a, 2) || segmentHitsBox(cp, f.x, f.y + 4, f.z, a, 2)) {
              target = 0.87;
              break;
            }
          }
        }
      }
      if (s.fade !== target) {
        s.fade += (target - s.fade) * k;
        if (Math.abs(s.fade - target) < 0.01) s.fade = target;
        parts.set(s.partId, 0, s.fade);
      }
    }
  }

  function updateShadow(focus, camera) {
    let n = 0;
    aim.set(0, 0, 0);
    if (focus) for (const f of focus) if (f) { aim.x += f.x; aim.z += f.z; n++; }
    if (n) aim.multiplyScalar(1 / n);
    // lean the map toward what the camera sees behind the fight
    if (camera) {
      const e = camera.matrixWorld.elements, l = Math.hypot(e[8], e[10]) || 1;
      aim.x -= (e[8] / l) * 45;
      aim.z -= (e[10] / l) * 45;
    }
    const u = Math.round(aim.dot(sunX) / texel) * texel, v = Math.round(aim.dot(sunY) / texel) * texel, w = aim.dot(sunDir);
    aim.copy(sunX).multiplyScalar(u).addScaledVector(sunY, v).addScaledVector(sunDir, w);
    if (aim.distanceToSquared(shadowAt) < 1e-6) return;
    shadowAt.copy(aim);
    sun.target.position.copy(aim);
    sun.position.copy(sunDir).multiplyScalar(360).add(aim);
    sun.target.updateMatrixWorld();
  }

  function splashes(focus) {
    if (!focus || !layout.isWater) return;
    for (let i = 0; i < Math.min(4, focus.length); i++) {
      const f = focus[i];
      if (!f) continue;
      const last = splashLast[i];
      if (f.y < 0.5 && layout.isWater(f.x, f.z) && groundHeight(f.x, f.z) < -0.5) {
        const dx = f.x - last.x, dz = f.z - last.z;
        if (dx * dx + dz * dz > 30) {
          last.copy(f);
          effects.splash(new THREE.Vector3(f.x, -1, f.z), 1.4);
        }
      }
    }
  }

  const city = {
    id: meta.id,
    name: meta.name,
    night: dark,
    group,
    props,
    /** Things in this city that take part in the fight (an avalanche, a gondola). Called every step while a round is on. */
    play: layout.play ? (dt, match) => layout.play(dt, match) : null,
    bounds: { minX: -ARENA_HALF, maxX: ARENA_HALF, minZ: -ARENA_HALF, maxZ: ARENA_HALF },
    spawnPoints: layout.spawns,
    groundHeight,

    supportHeight(x, z, radius, fromY) {
      return sys.support(x, z, radius, fromY, groundHeight(x, z));
    },

    collideCircle(pos, radius, height) {
      return sys.collide(pos, radius, height);
    },

    damage(center, radius, power, dir) {
      const result = { blocks: 0, score: 0, collapsed: 0 };
      sys.damage(center, radius, power, dir, result);
      result.score += result.blocks * 10;
      result.score += props.damage(center, radius, power, dir);
      // moving scenery that is not a building or a prop (balloons, cabins, boats) returns the score it was worth
      if (layout.onDamage) result.score += layout.onDamage(center, radius, power, dir) || 0;
      if (result.blocks) bus?.emit('block:destroy', { position: center.clone(), count: result.blocks });
      return result;
    },

    findClimbable(pos, dir, reach) {
      return sys.findClimbable(pos, dir, reach);
    },

    isStanding(id) {
      return sys.isStanding(id);
    },

    pickup(pos, reach) {
      const p = props.pickup(pos, reach);
      if (p) return p;
      const piece = sys.takeRubble(pos, reach);
      return piece ? props.rubbleProp(piece) : null;
    },

    releaseProp(prop, impactPos) {
      props.release(prop, impactPos);
    },

    update(dt, { camera, focus } = {}) {
      dt = clamp(dt || 0, 0, 0.05);
      time += dt;
      U.uTime.value = time;
      if (camera && camera !== farChecked) {
        farChecked = camera;
        // the mountains and bridge sit up to ~1.3 km out
        if (camera.far < 2600) {
          camera.far = 2600;
          camera.updateProjectionMatrix();
        }
      }
      sys.update(dt);
      props.update(dt, focus);
      chunks.update(dt);
      updateFades(dt, camera, focus);
      riders.update(dt);
      for (const f of C.followers) {
        parts.set(f.part, 0, f.s.fade);
        parts.set(f.part, 1, parts.get(f.s.partId, 1));
      }
      for (const fn of C.anims) fn(dt, time, camera, focus);
      // the neon dies with the buildings, so lift the moonlight as Reno comes apart
      if (theme.night) hemi.intensity = theme.hemi[2] * (1 + 0.8 * Math.min(1, sys.percent() / 45));
      updateShadow(focus, camera);
      weather.update(dt, time, camera);
      splashes(focus);
      lightTimer -= dt;
      if (C.lightsDirty && lightTimer <= 0) {
        C.lightsDirty = false;
        lightTimer = 0.4;
        painter.repaintLights();
      }
      parts.flush();
    },

    destructionPercent() {
      return sys.percent();
    },

    getPreviewCamera(t) {
      layout.preview(t, preview.position, preview.target);
      return preview;
    },

    dispose() {
      weather.dispose();
      if (scene.userData.look === look) {
        delete scene.userData.look;
        setHeightFog(null);
      }
      props.dispose();
      riders.dispose();
      atlas.dispose();
      chunks.dispose();
      sys.dispose();
      layout.dispose?.();
      parts.dispose();
      for (const d of disposables) d.dispose?.();
      group.traverse((o) => {
        if (o.isLight) o.dispose?.();
      });
      group.removeFromParent();
      group.clear();
      scene.background = previous.background;
      scene.fog = previous.fog;
    },
  };
  const preview = { position: new THREE.Vector3(), target: new THREE.Vector3() };
  return city;
}
