// Power-ups that last: double damage (seven), a shield (bell), free specials (cherry), and a coin magnet (rampage only).
import * as THREE from 'three';

const P = new THREE.Vector3();
const time = { value: 0 };
let shieldGeo = null, shieldMat = null;
const shieldPool = [];

/** A thin soap-bubble shell: bright at the rim, a slow shimmer over it, and a flash where it is running out. */
export function makeShield() {
  if (!shieldMat) {
    shieldGeo = new THREE.SphereGeometry(1, 32, 20);
    shieldMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: time },
      vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec3 vP; void main() { vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
      fragmentShader: `uniform float uT; varying vec3 vN; varying vec3 vV; varying vec3 vP;
        void main() {
          float rim = pow(1.0 - clamp(abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0), 2.4);
          float band = 0.5 + 0.5 * sin(vP.y * 9.0 - uT * 5.0 + sin(vP.x * 5.0 + uT * 2.0) * 1.2);
          gl_FragColor = vec4((vec3(1.0, 0.72, 0.2) * (0.35 + 0.65 * band) + vec3(0.5, 0.35, 0.1)) * rim * 0.95 + vec3(0.05, 0.035, 0.008), 1.0);
          #include <colorspace_fragment>
        }`,
    });
  }
  const mesh = shieldPool.pop() || new THREE.Mesh(shieldGeo, shieldMat);
  mesh.renderOrder = 24;
  return mesh;
}

function dropShield(f, broken) {
  if (!f.shieldMesh) return;
  f.shieldMesh.removeFromParent();
  shieldPool.push(f.shieldMesh);
  f.shieldMesh = null;
  f.shield = 0;
  if (!broken) return;
  P.set(f.pos.x, f.pos.y + f.height * 0.5, f.pos.z);
  f.m.fx.sparks(P, null, 0xffd060, 30);
  f.m.fx.shockwave(P, { radius: f.height, color: 0xffd060, duration: 0.35 });
  f.m.audio.sfx('glass', { pan: f.m.pan(f.pos) });
}

function dropPower(f) {
  f.powerT = 0;
  f.powerAura?.stop();
  f.powerAura = null;
}

/** A clean slate: every reset, every round. */
export function clearBuffs(f) {
  f.shield = 0;
  dropShield(f, false);
  dropPower(f);
  f.shieldT = 0;
  f.freeSpecials = 0;
  f.magnetT = 0;
}

/** Take a slot-machine power-up. `gold` ones come from a jackpot and last longer. Returns what to shout. */
export function giveBuff(f, type, gold) {
  if (type === 'seven') {
    f.powerT = Math.max(f.powerT, gold ? 11 : 7);
    if (!f.powerAura) f.powerAura = f.m.fx.aura(f.model.root, { color: 0xffb020, height: f.def.height, radius: f.def.radius });
    return 'DOUBLE DAMAGE!';
  }
  if (type === 'bell') {
    f.shield = Math.max(f.shield, gold ? 260 : 160);
    f.shieldT = gold ? 18 : 12;
    if (!f.shieldMesh) f.m.scene.add((f.shieldMesh = makeShield()));
    return 'SHIELD!';
  }
  if (type === 'cherry') {
    f.freeSpecials = Math.min(3, f.freeSpecials + (gold ? 2 : 1));
    f.energy = 1;
    return gold ? 'FREE SPECIALS!' : 'FREE SPECIAL!';
  }
  f.magnetT = gold ? 16 : 10;
  return 'COIN MAGNET!';
}

/** The shield takes the blow first. Returns the damage that gets through. */
export function soak(f, amount) {
  if (!(f.shield > 0)) return amount;
  const taken = Math.min(f.shield, amount);
  f.shield -= taken;
  if (f.shield <= 0) dropShield(f, true);
  else f.m.fx.sparks(P.set(f.pos.x, f.pos.y + f.height * 0.6, f.pos.z), null, 0xffd060, 8);
  return amount - taken;
}

export function tickBuffs(f, dt) {
  if (f.powerT > 0 && (f.powerT -= dt) <= 0) dropPower(f);
  if (f.magnetT > 0) f.magnetT -= dt;
  if (!f.shieldMesh) return;
  time.value = (time.value + dt) % 1000;
  f.shieldT -= dt;
  if (f.shieldT <= 0 || f.hp <= 0) { dropShield(f, false); return; }
  const h = f.height * 0.62;
  f.shieldMesh.position.set(f.pos.x, f.pos.y + f.height * 0.5, f.pos.z);
  f.shieldMesh.scale.set(h, h, h);
  f.shieldMesh.visible = f.shieldT > 2.5 || Math.floor(f.shieldT * 8) % 2 === 0;
}
