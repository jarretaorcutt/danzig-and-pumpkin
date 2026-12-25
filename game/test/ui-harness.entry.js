// UI test bench: a tiny stand-in engine behind the real UI. Built with --stubs monsters,world,fx,audio.
import * as THREE from 'three';
import { createBus } from '../src/core/events.js';
import { createUI } from '../src/ui/index.js';
import { createCity } from '../src/world/index.js';
import { createMonster } from '../src/monsters/index.js';
import { createAudio } from '../src/audio/index.js';
import { rosterById } from '../src/monsters/roster.js';
import { writeFrontPage } from '../src/game/frontpage.js';
import { createRng } from '../src/core/rng.js';

const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 1, 3000);
const scene = new THREE.Scene();
const bus = createBus();

const log = [];
for (const name of ['ui:start', 'ui:resume', 'ui:restart', 'ui:quit', 'ui:rematch', 'ui:next', 'ui:screen', 'ui:preview', 'ui:previewCity']) {
  bus.on(name, (p) => log.push([name, p === undefined ? null : JSON.parse(JSON.stringify(p))]));
}

const virtual = [];
const input = { setVirtual: (slot, s) => virtual.push([slot, s]) };
const settings = { music: 0.6, sfx: 0.8, voice: 0.8, quality: 'high', difficulty: 'normal', shake: true, reporter: 'voice' };
const saved = [];
const saveSettings = (partial) => {
  saved.push(partial);
  Object.assign(settings, partial);
};

const sounds = [];
const audio = createAudio();
audio.sfx = (n) => sounds.push(n);

const ui = createUI({
  root: document.getElementById('ui'), bus, audio, input,
  portraits: () => null, settings, saveSettings,
});

let city = null;
function setCity(id) {
  if (city?.id === id) return;
  city?.dispose();
  city = createCity(id, { scene, bus });
}
setCity('reno');

let monsters = [];
function setPreview(ids) {
  monsters.forEach((m) => m.dispose());
  monsters = (ids || []).map((id, i) => {
    const m = createMonster(id);
    const gap = ids.length > 2 ? 22 : 30;
    m.root.position.set((i - (ids.length - 1) / 2) * gap, 0, 40);
    scene.add(m.root);
    return m;
  });
}

let previewing = false;
let previewingCity = false;
bus.on('ui:preview', (p) => {
  previewing = !!p;
  setPreview(p?.slots);
});
bus.on('ui:previewCity', (p) => {
  previewingCity = !!p;
  if (p) setCity(p.cityId);
});

addEventListener('resize', size);
function size() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
size();

let last = performance.now();
let time = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  time += dt;
  if (previewing) {
    camera.position.set(0, 26, 175);
    camera.lookAt(0, 10, 40);
  } else if (previewingCity) {
    const c = city.getPreviewCamera(time);
    camera.position.copy(c.position);
    camera.lookAt(c.target);
  } else {
    camera.position.set(Math.sin(time * 0.05) * 60, 34, 165);
    camera.lookAt(0, 18, 0);
  }
  monsters.forEach((m, i) => {
    m.root.rotation.y = Math.sin(time * 0.6 + i) * 0.6;
  });
  ui.update(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---- helpers the node runners use
function fighter(slot, id, control, extra = {}) {
  const d = rosterById(id);
  return {
    slot, id, name: d.name, color: d.color, hp: d.stats.hp, maxHp: d.stats.hp, energy: 0.3, rage: 0.2,
    raging: false, wins: 0, control, combo: 0, out: false, team: slot, ...extra,
  };
}

// The front page of a made-up match. `photo` stands in for a frame of the fight.
function page(facts, results, seed = 5, photo = false) {
  const p = writeFrontPage({
    mode: 'versus', city: 'reno', night: true, landmarks: [], ultimates: [], combo: null, throws: 0, tanks: 0, helis: 0, boats: 0, climbs: 0, wobbles: 0,
    avalanches: 0, jackpots: 0, comeback: null, quotes: [], collapses: 11, percent: 34, points: 48210, winner: null, loser: null, winnerHp: 0.4, crew: [], stage: 0, ...facts,
  }, results, createRng(seed));
  if (photo) {
    p.photo = Object.assign(document.createElement('canvas'), { width: 720, height: 440 });
    const g = p.photo.getContext('2d'), k = Math.min(canvas.width / 720, canvas.height / 440);
    renderer.render(scene, camera);
    g.drawImage(canvas, (canvas.width - 720 * k) / 2, (canvas.height - 440 * k) / 2, 720 * k, 440 * k, 0, 0, 720, 440);
    p.caption = 'Somebody large redecorates downtown.';
  }
  return p;
}

window.__t = {
  page,
  ui, bus, log, saved, virtual, sounds, settings,
  menu: (action, slot = 0) => bus.emit('input:menu', { action, slot }),
  fighter,
  attract: () => {
    previewing = false;
    previewingCity = false;
    setPreview(null);
    setCity('reno');
  },
  arena(ids, cityId = 'reno') {
    setCity(cityId);
    previewing = false;
    previewingCity = false;
    setPreview(ids);
    previewing = true;
  },
};
window.__ready = true;
