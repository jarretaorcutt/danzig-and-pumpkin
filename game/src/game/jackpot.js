// Slot machines that pay out when smashed. The prop breaks (props.js emits slot:smash); a battered double takes its place,
// its reels spin and land one by one, coins burst out and a power-up drops. Three of a kind is a JACKPOT: a rain of coins,
// a bonus and golden power-ups. Symbols come from the match's own random numbers, so a seed always pays the same.
import * as THREE from 'three';
import { once } from './models.js';
import { vehicleMaterial, chaseLights } from './vehicles.js';
import { clamp } from '../core/math.js';

export const SYMBOLS = ['paw', 'seven', 'bone', 'bell', 'fish', 'cherry', 'catnip', 'magnet'];
const ODDS = 0.18; // three of a kind
const STOPS = [0.85, 1.3, 1.8]; // when each reel lands
const SHOWS = 3, HALF = 3.6, SCALE = 1.12;
const BONUS = 3000, COIN = 25;
const P = new THREE.Vector3();
const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const E = new THREE.Euler();
const S = new THREE.Vector3();
const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);

// ---- reels -------------------------------------------------------------------------------------------
/** One symbol, upright, about 100 units across, centred on the origin. */
const DRAW = {
  paw(g) {
    g.fillStyle = '#7a2fd0';
    const blob = (x, y, a, b, r) => { g.beginPath(); g.ellipse(x, y, a, b, r, 0, 7); g.fill(); };
    blob(0, 16, 27, 22, 0); blob(-32, -6, 10, 14, -0.4); blob(-12, -25, 10, 15, -0.1); blob(12, -25, 10, 15, 0.1); blob(32, -6, 10, 14, 0.4);
  },
  seven(g) {
    g.beginPath(); g.moveTo(-32, -42); g.lineTo(34, -42); g.lineTo(34, -24); g.quadraticCurveTo(6, 4, 4, 42); g.lineTo(-20, 42); g.quadraticCurveTo(-16, 4, 8, -20); g.lineTo(-32, -20); g.closePath();
    g.lineWidth = 9; g.strokeStyle = '#f0b020'; g.stroke(); g.fillStyle = '#e0142c'; g.fill();
  },
  bone(g) {
    g.save(); g.rotate(-0.6); g.fillStyle = '#f7e2b4'; g.strokeStyle = '#a8763a'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(-22, -9); g.arc(-32, -12, 13, 0.4, 4.4, true); g.arc(-32, 12, 13, 1.9, 5.9, true); g.lineTo(22, 9); g.arc(32, 12, 13, 3.6, 7.5, true); g.arc(32, -12, 13, 5, 2.7, true); g.closePath();
    g.stroke(); g.fill(); g.restore();
  },
  bell(g) {
    g.fillStyle = '#f0b020'; g.strokeStyle = '#9a5c08'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(-36, 26); g.quadraticCurveTo(-24, 14, -24, -8); g.quadraticCurveTo(-22, -38, 0, -38); g.quadraticCurveTo(22, -38, 24, -8); g.quadraticCurveTo(24, 14, 36, 26); g.closePath(); g.stroke(); g.fill();
    g.fillStyle = '#9a5c08'; g.beginPath(); g.arc(0, 32, 9, 0, 7); g.fill();
    g.fillStyle = '#fff2b8'; g.beginPath(); g.ellipse(-9, -12, 5, 15, 0.2, 0, 7); g.fill();
  },
  fish(g) {
    g.fillStyle = '#1c8ede'; g.beginPath(); g.moveTo(-14, 0); g.lineTo(-42, -22); g.lineTo(-36, 0); g.lineTo(-42, 22); g.closePath(); g.fill();
    g.beginPath(); g.ellipse(8, 0, 32, 21, 0, 0, 7); g.fill();
    g.fillStyle = '#bfeaff'; g.beginPath(); g.ellipse(8, 8, 24, 10, 0, 0, 7); g.fill();
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(24, -6, 7, 0, 7); g.fill(); g.fillStyle = '#081020'; g.beginPath(); g.arc(26, -6, 4, 0, 7); g.fill();
  },
  cherry(g) {
    g.strokeStyle = '#3a8a24'; g.lineWidth = 6; g.beginPath(); g.moveTo(-18, 14); g.quadraticCurveTo(-10, -20, 14, -36); g.quadraticCurveTo(18, -10, 20, 10); g.stroke();
    g.fillStyle = '#46b030'; g.beginPath(); g.ellipse(-4, -34, 19, 9, 0.35, 0, 7); g.fill();
    for (const [x, y] of [[-20, 22], [20, 18]]) { g.fillStyle = '#e8143c'; g.beginPath(); g.arc(x, y, 18, 0, 7); g.fill(); g.fillStyle = '#ffc0c8'; g.beginPath(); g.arc(x - 6, y - 7, 5, 0, 7); g.fill(); }
  },
  catnip(g) {
    g.fillStyle = '#34a82c'; g.strokeStyle = '#156018'; g.lineWidth = 4;
    for (const r of [0, -0.95, 0.95]) { g.save(); g.translate(0, 26); g.rotate(r); g.beginPath(); g.moveTo(0, 6); g.bezierCurveTo(-30, -14, -16, -44, 0, -62); g.bezierCurveTo(16, -44, 30, -14, 0, 6); g.fill(); g.stroke(); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -46); g.stroke(); g.restore(); }
  },
  magnet(g) {
    g.lineWidth = 19; g.strokeStyle = '#7a3ce0'; g.beginPath(); g.moveTo(-24, 22); g.lineTo(-24, -8); g.arc(0, -8, 24, Math.PI, 0); g.lineTo(24, 22); g.stroke();
    g.strokeStyle = '#aeb8c8'; g.beginPath(); g.moveTo(-24, 20); g.lineTo(-24, 38); g.moveTo(24, 20); g.lineTo(24, 38); g.stroke();
  },
};

const reelMaterial = () => once('mat-reel', () => {
  const N = SYMBOLS.length, cell = 128, canvas = document.createElement('canvas');
  canvas.width = cell * N;
  canvas.height = cell;
  const g = canvas.getContext('2d');
  SYMBOLS.forEach((name, i) => {
    g.fillStyle = i % 2 ? '#fff8e4' : '#fdeccb';
    g.fillRect(i * cell, 0, cell, cell);
    g.fillStyle = '#c89a4a';
    g.fillRect(i * cell, 0, 3, cell);
    g.save();
    // around the reel is up on the strip, so every symbol lies on its side
    g.translate((i + 0.5) * cell, cell / 2);
    g.rotate(Math.PI / 2);
    g.lineJoin = g.lineCap = 'round';
    DRAW[name](g);
    g.restore();
  });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return new THREE.MeshBasicMaterial({ map });
});
const reelGeometry = () => once('geo-reel', () => new THREE.CylinderGeometry(0.9, 0.9, 0.98, 40, 1, true).rotateZ(Math.PI / 2));
const angleOf = (symbol) => ((SYMBOLS.indexOf(symbol) + 0.5) / SYMBOLS.length) * Math.PI * 2;

const coinGeometry = () => once('geo-coin', () => {
  const p = [[0, 0.07], [0.5, 0.07], [0.54, 0.14], [0.72, 0.14], [0.72, -0.14], [0.54, -0.14], [0.5, -0.07], [0, -0.07]].map(([r, y]) => new THREE.Vector2(r, y)).reverse();
  return new THREE.LatheGeometry(p, 14); // a raised rim
});
const coinMaterial = () => once('mat-coin', () => new THREE.MeshStandardMaterial({ color: 0xffd23c, metalness: 0.4, roughness: 0.3, emissive: 0xc88a00, emissiveIntensity: 0.6 }));

function makeShow() {
  const group = new THREE.Group(), body = new THREE.Group();
  const reels = [-1.08, 0, 1.08].map((x) => { const r = new THREE.Mesh(reelGeometry(), reelMaterial()); r.position.set(x, 1.2, 0.62); return r; });
  const bulbs = new THREE.Mesh(chaseLights(), vehicleMaterial());
  body.add(...reels, bulbs);
  group.add(body);
  group.scale.setScalar(SCALE);
  return { group, body, reels, bulbs, cabinet: null, on: false, t: 0, line: [null, null, null], win: false, by: null, paid: false, landed: 0, rain: 0, floor: 0 };
}

/** One of each, for the shader warm-up behind the loading screen. */
export function jackpotSpares() {
  return [makeShow().group, new THREE.InstancedMesh(coinGeometry(), coinMaterial(), 1)];
}

const showPool = [];
const coinPool = new Map(); // by capacity

export function createJackpot(m) {
  const CAP = m.quality === 'low' ? 90 : m.quality === 'medium' ? 150 : 220;
  const shows = [];
  const coins = Array.from({ length: CAP }, () => ({ t: -1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, w: 0, rest: false, delay: 0 }));
  let mesh = null, liveCoins = 0, next = 0, clinkT = 0;

  // ---- coins -----------------------------------------------------------------------------------------
  function toss(x, y, z, vx, vy, vz, delay = 0) {
    const c = coins[next];
    next = (next + 1) % CAP;
    if (c.t < 0) liveCoins++;
    Object.assign(c, { t: 0, x, y, z, vx, vy, vz, delay, rest: false });
    c.spin = m.rng() * 6;
    c.w = 8 + m.rng() * 12;
  }

  function fountain(at, yaw, n, power) {
    for (let i = 0; i < n; i++) {
      const a = yaw + (m.rng() - 0.5) * 2.6, r = 6 + m.rng() * 16 * power;
      toss(at.x + Math.sin(yaw) * 2, at.y + m.rng() * 2, at.z + Math.cos(yaw) * 2, Math.sin(a) * r, 20 + m.rng() * 24 * power, Math.cos(a) * r, i * 0.012);
    }
  }

  function updateCoins(dt) {
    if (!mesh) {
      mesh = coinPool.get(CAP) || new THREE.InstancedMesh(coinGeometry(), coinMaterial(), CAP);
      coinPool.set(CAP, mesh);
      mesh.frustumCulled = false;
      mesh.castShadow = m.quality !== 'low';
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    }
    if (mesh.parent !== m.scene) m.scene.add(mesh);
    clinkT -= dt;
    let got = 0;
    for (let i = 0; i < CAP; i++) {
      const c = coins[i];
      if (c.t >= 0 && c.delay > 0) c.delay -= dt;
      if (c.t < 0 || c.delay > 0) { mesh.setMatrixAt(i, HIDE); continue; }
      c.t += dt;
      let pull = false;
      for (const f of m.fighters) {
        if (!f.alive) continue;
        const dx = f.pos.x - c.x, dz = f.pos.z - c.z, d = Math.hypot(dx, dz) || 1, dy = f.pos.y + 5 - c.y;
        if (f.magnetT > 0 && d < 90 && c.t > 0.5) {
          const s = 95 * dt;
          c.x += (dx / d) * Math.min(d, s); c.z += (dz / d) * Math.min(d, s); c.y += clamp(dy, -s, s);
          pull = true;
        }
        if (c.t < 0.7 || d > f.radius + 3 || dy < -14 || dy > 16) continue;
        c.t = -1;
        got++;
        if (m.mode !== 'rampage') f.energy = Math.min(1, f.energy + 0.004);
        break;
      }
      if (c.t < 0 || c.t > 11) { if (c.t > 11) c.t = -1; liveCoins--; mesh.setMatrixAt(i, HIDE); continue; }
      if (pull) { c.rest = false; c.vy = 0; } else if (!c.rest) {
        c.vy -= 62 * dt;
        c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
        const floor = m.city.groundHeight(c.x, c.z) + 0.2;
        if (c.y <= floor && c.vy < 0) {
          c.y = floor;
          if (c.vy < -14) {
            c.vy *= -0.42; c.vx *= 0.62; c.vz *= 0.62; c.w *= 0.7;
            if (clinkT <= 0) { clinkT = 0.12; m.audio.sfx('coins', { pan: m.pan(c), volume: 0.35 }); }
          } else { c.rest = true; c.y = floor; }
        }
      }
      if (!c.rest) c.spin += c.w * dt;
      const show = c.t < 9 || Math.floor(c.t * 10) % 2 === 0;
      Q.setFromEuler(c.rest ? E.set(0.05, c.spin, 0) : E.set(c.spin, i * 2.4, c.spin * 0.6));
      mesh.setMatrixAt(i, show ? M.compose(P.set(c.x, c.y, c.z), Q, S.setScalar(1.25)) : HIDE);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (got) {
      m.audio.sfx('coins', { volume: 0.55, pitch: 1.2 });
      m.bonusScore(got * COIN);
    }
  }

  // ---- machines --------------------------------------------------------------------------------------
  function smash(e) {
    if (m.phase === 'ended') return;
    const line = spin(), at = e.position, floor = m.city.groundHeight(at.x, at.z);
    const s = showPool.pop() || makeShow();
    while (shows.length >= SHOWS) finish(shows[0], true);
    // the cabinet is the city's own, so it is always the machine that was just hit
    s.cabinet = m.city.props?.geometry ? new THREE.Mesh(m.city.props.geometry('slot'), m.city.props.baseMaterial) : null;
    if (s.cabinet) { s.cabinet.castShadow = m.quality !== 'low'; s.body.add(s.cabinet); }
    s.t = 0; s.landed = 0; s.paid = false; s.rain = 0;
    s.line = line;
    s.win = line[0] === line[1] && line[1] === line[2];
    s.by = m.damager || null;
    s.floor = floor;
    s.group.position.set(at.x, floor + HALF * SCALE, at.z);
    s.group.rotation.set(0, e.yaw || 0, 0);
    m.scene.add(s.group);
    shows.push(s);
    pose(s);
    m.fx.sparks(at, null, 0xff60c0, 26);
    m.audio.sfx('slot_spin', { pan: m.pan(at) });
  }

  /** Three symbols: a jackpot now and then, otherwise never three alike. */
  function spin() {
    const pick = () => SYMBOLS[Math.floor(m.rng() * SYMBOLS.length)];
    const force = api.force;
    api.force = null;
    if (force) return force;
    const a = pick();
    if (m.rng() < ODDS) return [a, a, a];
    const b = pick();
    let c = pick();
    if (a === b && b === c) c = SYMBOLS[(SYMBOLS.indexOf(c) + 1) % SYMBOLS.length];
    return [a, b, c];
  }

  /** What the line pays: a pair wins its symbol, otherwise the middle reel decides. */
  function prize([a, b, c]) {
    let kind = a === c ? a : b;
    if (kind === 'paw' || (kind === 'magnet' && m.mode !== 'rampage')) kind = ['seven', 'bell', 'cherry', 'bone'][Math.floor(m.rng() * 4)];
    return kind;
  }

  function pose(s) {
    const pop = s.t < 0.35 ? Math.sin((s.t / 0.35) * Math.PI) * 3.5 : 0;
    const rattle = s.landed < 3 ? 1 - s.t / 2.4 : s.win ? 1.1 : 0.15;
    s.body.position.y = pop;
    s.body.rotation.set(-0.07 + Math.sin(s.t * 47) * 0.025 * rattle, 0, 0.09 + Math.sin(s.t * 39) * 0.035 * rattle);
    for (let i = 0; i < 3; i++) {
      const k = clamp(s.t / STOPS[i], 0, 1), left = (1 - k) ** 1.7;
      const settle = s.t > STOPS[i] ? Math.sin((s.t - STOPS[i]) * 28) * Math.exp(-(s.t - STOPS[i]) * 11) * 0.16 : 0;
      s.reels[i].rotation.x = angleOf(s.line[i]) - left * (3 + i) * Math.PI * 2 + settle;
    }
  }

  function pay(s) {
    const { group } = s, yaw = group.rotation.y, by = s.by;
    s.paid = true;
    P.set(group.position.x, group.position.y - 1, group.position.z);
    const at = P.clone(), kind = prize(s.line);
    const drop = (type, side, gold) => m.pickups.spawn(type, at.x + Math.sin(yaw) * 7 + Math.cos(yaw) * side, at.z + Math.cos(yaw) * 7 - Math.sin(yaw) * side, s.floor + 12, gold);
    if (!s.win) {
      fountain(at, yaw, m.quality === 'low' ? 14 : 26, 0.7);
      drop(kind, 0, false);
      m.audio.sfx('coins', { pan: m.pan(at) });
      m.audio.sfx('pickup', { pan: m.pan(at), pitch: 0.9 });
      m.addScore(250, at, true);
      return;
    }
    m.counts.jackpots++;
    s.rain = 1.6;
    m.ui.popup('JACKPOT!');
    m.audio.announce('Jackpot!');
    m.audio.sfx('jackpot', { pan: m.pan(at) });
    P.set(at.x, at.y + 19, at.z);
    m.fx.text(P, 'JACKPOT!', { color: 0xffd040, size: 3 });
    m.fx.shockwave(at, { radius: 46, color: 0xffd040, duration: 0.7 });
    m.fx.sparks(at, null, 0xffe080, 60);
    m.shake(2.4, 0.5);
    fountain(at, yaw, Math.round(CAP * 0.3), 1);
    drop(kind, -12, true);
    drop(kind === 'seven' ? 'bell' : 'seven', 12, true);
    m.addScore(BONUS, at, true);
    if (by) { by.energy = 1; by.addRage?.(0.35); }
    m.bus.emit('news', { type: 'jackpot', who: by?.id || null, position: at, value: s.line[0] });
  }

  function finish(s, quick) {
    const i = shows.indexOf(s);
    if (i >= 0) shows.splice(i, 1);
    if (!s.paid && !quick) pay(s);
    P.set(s.group.position.x, s.group.position.y, s.group.position.z);
    if (s.cabinet) { s.cabinet.removeFromParent(); s.cabinet = null; }
    s.group.removeFromParent();
    s.by = null;
    showPool.push(s);
  }

  const api = {
    /** Tests can name the next line, for example ['bell', 'bell', 'bell']. */
    force: null,
    shows,
    smash,
    get coins() { return liveCoins; },
    update(dt) {
      for (let i = shows.length - 1; i >= 0; i--) {
        const s = shows[i], was = s.landed;
        s.t += dt;
        while (s.landed < 3 && s.t >= STOPS[s.landed]) s.landed++;
        if (s.landed > was) m.audio.sfx('pickup', { pan: m.pan(s.group.position), volume: 0.5, pitch: 0.7 + s.landed * 0.14 });
        pose(s);
        if (!s.paid && s.t > STOPS[2] + 0.22) pay(s);
        if (s.rain > 0) {
          s.rain -= dt;
          const { x, z } = s.group.position, n = m.quality === 'low' ? 1 : 2;
          for (let k = 0; k < n; k++) toss(x + (m.rng() - 0.5) * 44, s.floor + 46 + m.rng() * 12, z + (m.rng() - 0.5) * 44, 0, -14, 0);
        }
        if (s.t > (s.win ? 4.6 : 3)) {
          P.copy(s.group.position);
          m.fx.explosion(P, 1.1);
          m.fx.debris(P, { count: 18, color: 0xb8102e, size: 0.9 });
          m.fx.smoke(P, 0.8, 0.8);
          m.audio.sfx('explosion', { pan: m.pan(P), volume: 0.55, pitch: 1.2 });
          finish(s);
        }
      }
      if (liveCoins > 0) updateCoins(dt);
      else if (mesh?.parent) mesh.removeFromParent();
    },
    clear() {
      while (shows.length) finish(shows[0], true);
      for (const c of coins) c.t = -1;
      liveCoins = 0;
      mesh?.removeFromParent();
    },
  };
  return api;
}
