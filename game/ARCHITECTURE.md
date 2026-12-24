# Danzig & Pumpkin: Biggest Little Monsters

A 3D giant-monster brawler and city smasher that runs from **one HTML file by double-click** (file://, offline).
It is an **original** giant-monster brawler: an arena city, grabs and throws, beams, rage, climbing and collapsing buildings.

## The two stars (real pets; photo cut-outs in assets/)
- **Danzig**: solid black cat, medium-long fluffy fur, golden-amber eyes, tall pointed ears (pink-grey inside),
  long pale whiskers, expression of total contempt. Must stay readable at night: needs rim light and glowing eyes.
- **Pumpkin**: pit bull puppy, grown leggy and chunky. White head with a **blue-grey** patch over her left eye, grey
  back, sides and thighs, white chest and legs, small dark slate eyes, a dark nose, a checkered collar.

## Ground rules
- Three.js r188 via `import * as THREE from 'three'` (addons from `three/addons/...`). No other runtime libraries.
- No network at runtime, no external files: geometry, textures (canvas), sound and music are all made in code.
  The only binary assets are the six pet photos in `assets/` (imported; the build inlines them).
- ES modules. Y is up. 1 unit = 1 m. Monsters are 21-29 units tall. Arena: x,z in [-240, 240].
- Performance: 60 fps at 1080p on an RTX 3060, and usable on a mid laptop at "medium". Keep draw calls under ~500
  and triangles under ~900k. Use InstancedMesh and merged geometry. Do not allocate in per-frame hot loops.

`src/_stubs/*.js` are minimal stand-ins with the exact interfaces below; read them, they are working examples.

---

## monsters/index.js
```js
export function createMonster(id, { variant = 0, quality = 'high' } = {}) // -> MonsterModel, synchronous
export function prewarmMonster(id, quality)                               // build + cache geometry ahead of time
```
MonsterModel:
```
id, def (roster entry), root: THREE.Object3D, height, radius
play(anim, { duration, fade = 0.12 } = {})  // anim from ANIMS. duration (s) = how long a one-shot must take;
                                            // looping anims (LOOPING_ANIMS) ignore it. Calling the same looping
                                            // anim again must not restart it; calling a one-shot again restarts it.
anim                                        // current animation name (getter)
update(dt, { speed = 0, vy = 0, grounded = true } = {})   // speed = horizontal units/s, drives walk/run cadence
getSocket(name, outVec3) -> outVec3 (WORLD space). names: mouth, eyes, head, chest, handL, handR, footL, footR,
                                            carry (above head), grab (where a held victim goes), tail
flash(colorHex, seconds)                    // damage flash
setRage(on)                                 // rage look: pulsing rim/emissive, eyes blaze
setBlink(hidden)                            // invulnerability flicker
dispose()
```
- The engine owns `root.position` (feet on the floor) and `root.rotation.y` (model faces **+Z** at yaw 0; the
  model's LEFT side is +X). All other motion, including falling over, is animation inside the model.
- Upright fighting stance (biped kaiju) for punches and grabs; a monster may go on all fours when running if it
  reads well. Each roster monster gets its own silhouette and its own personality in idle/taunt/victory.
- Timing: contact pose at `HIT_T` of attack/grab/climbPunch; release at `RELEASE_T` for throws; `special` and
  `ultimate` wind up until `CHARGE_T`, hold the firing pose (mouth open / arms out) until `FIRE_END_T`.
  `knockdown` falls onto the back and stays; `getup` rises; `defeat` ends lying down; `climb` hugs a wall that is
  directly in front (+Z), limbs alternating.
- Geometry may be cached per id and shared between instances; materials that flash/rage must be per instance.

## world/index.js
```js
export function createCity(cityId, { scene, bus, fx, quality = 'high' }) // cityId: 'reno' | 'sanfrancisco'
```
City:
```
id, name, group, bounds {minX,maxX,minZ,maxZ}
spawnPoints: Vector3[] (>= 4, in open space, pairs ~70 apart; [0] and [1] face each other)
groundHeight(x, z) -> y
supportHeight(x, z, radius, fromY) -> highest floor (ground or intact roof) under the circle that is <= fromY + 3
collideCircle(pos (mutated), radius, height) -> null | { building }   // push out of intact structures in XZ;
                                                                      // no push when pos.y >= roof - 1
damage(center: Vector3, radius, power, dir?: Vector3) -> { blocks, score, collapsed }
      // light hit power 20 r 6, smash 60 r 10, slam 120 r 22, beam tick 14 r 5, thrown tank 90 r 12
findClimbable(pos, dir, reach) -> null | { id, x, z, nx, nz, topY }   // nearest wall in `dir`; (x,z) on the face,
                                                                      // (nx,nz) outward normal
isStanding(id) -> false once that structure has collapsed below climbing height
pickup(pos, reach) -> null | { object: Object3D (detached, origin at its centre), type, mass, damage }
releaseProp(prop, impactPos)     // engine calls on impact: destroy it with debris
update(dt, { camera, time, focus: Vector3[] })  // focus = monsters that must stay visible: fade structures
                                                // that sit between them and the camera (dithered discard)
destructionPercent() -> 0..100
getPreviewCamera(t) -> { position, target }     // slow flyover for the city-select screen
dispose()                                       // remove everything it added; reset scene.background/fog
```
- The city adds its own lights, sky, fog and background. Shadows: monsters cast, ground and roofs receive.
- Emits `building:collapse {position,size}`, `block:destroy {position,count}`, `prop:destroy {position,type}`,
  and drives collapse dust/debris itself through `fx`.

## fx/index.js
```js
export function createFX(scene, camera)
```
```
update(dt)
dust(pos, size=1)            debris(pos, { count=12, color, size=1, speed=1 })
explosion(pos, size=1)       sparks(pos, dir, color, count)     impact(pos, { heavy, color })
shockwave(pos, { radius=30, color, duration=0.5 })              sonicCone(pos, dir, { length=60, color })
fire(pos, size, duration)    smoke(pos, size, duration)         splash(pos, size)      glass(pos, count)
beam({ color, radius=1.6 }) -> { set(fromVec3, toVec3), stop() }
aura(object3D, { color, height, radius }) -> { stop() }         trail(object3D, { color }) -> { stop() }
projectileMesh(type) -> Object3D   // 'bubble','boulder','dustbomb','shell','missile','hairball'
text(pos, string, { color, size })  // floating damage / score numbers
shake(amount, duration)      getShake(outVec3) -> current camera offset
clear()  dispose()
```
`size` is relative (1 = a punch-sized effect for a 25 m monster). Everything pooled; thousands of particles must
not drop frames. Use additive/emissive materials for glows so the bloom pass catches them.

## audio/index.js
```js
export function createAudio()
```
```
unlock()                                  // first user gesture
sfx(name, { volume=1, pitch=1, pan=0 })   // names: SFX
loop(name, { volume }) -> { stop() }      // beam_loop, vacuum_loop, heli_loop
music(trackName | null)                   // names: MUSIC, crossfades, loops forever
announce(text)                            // big announcer voice (speechSynthesis, fail silently)
setVolumes({ music, sfx, voice })  pause(bool)  update(dt)
```
All synthesized with WebAudio. Must never throw if called before unlock() or if audio is unavailable.

## ui/index.js
```js
export function createUI({ root, bus, audio, input, portraits, settings, saveSettings })
```
`root` is `#ui` (pointer-events none; make panels `pointer-events:auto`). `portraits(monsterId)` returns a data
URL (real photo for Danzig and Pumpkin, a 3D render for the others; may return null early on).
`settings` = `{ music: 0..1, sfx: 0..1, voice: 0..1, quality: 'high'|'medium'|'low', difficulty, shake: bool }`;
`saveSettings(partial)` persists and applies.
```
show(screen, data)   updateHUD(hud)   announce(text, { sub, duration=1.4, style })   damageFlash(slot)
popup(text)          update(dt)       screen (getter: current screen name)
```
Screens: `loading`, `title`, `menu`, `select`, `city`, `storyIntro`, `howto`, `options`, `hud`, `pause`, `results`.
**The UI owns the menu flow** (title -> menu -> mode -> monster select -> city select) and tells the engine what to
do through the bus. The engine calls `show('loading')`, `show('title')` at boot, `show('hud')`, `show('pause')`,
`show('results', data)`, `show('storyIntro', data)`.

Bus events the UI emits:
```
ui:start    config (below)          ui:resume   ui:restart   ui:quit (to main menu)
ui:rematch  ui:next (next story stage / continue from story intro)
ui:screen   { name }                // every time the screen changes, so the engine can react
ui:preview  { slots: [monsterId, ...] } | null     // engine renders those monsters turning in the 3D canvas
ui:previewCity { cityId } | null                   // engine renders a flyover of that city
```
Menus are keyboard, mouse, touch AND gamepad navigable: listen for bus `input:menu`
`{ action: 'up'|'down'|'left'|'right'|'confirm'|'back'|'start', slot: 0|1 }` (input.js emits these from both
keyboards and pads). Do not add your own keydown listeners for navigation.

config:
```
{ mode: 'story'|'versus'|'ffa'|'rampage',
  players: [{ monster: 'danzig', control: 'p1' }, { monster: 'tessie', control: 'cpu' | 'p2' }, ...],
  city: 'reno' | 'sanfrancisco',     // ignored by story
  difficulty: 'easy' | 'normal' | 'hard' }
```
story: one player, monster must be one of the family pets (`PETS`). versus: exactly 2 players. ffa: 3-4, up to 2 human.
rampage: 1 or 2 humans (co-op), no CPU monsters.

hud:
```
{ mode, cityName, timer (seconds left | null), round, roundsToWin,
  fighters: [{ slot, id, name, color, hp, maxHp, energy 0..1, rage 0..1, raging, wins, control, combo, out, team }],
  score, hiScore, destruction 0..100, stage, stageTotal }
```
`show('results', data)`:
```
{ mode, title, sub, winnerId | null, won (did a human win), stats: [{ label, value }],
  canContinue (story has a next stage), canRetry, score, hiScore, newRecord }
```
`show('storyIntro', { title, text, stage, stageTotal, playerId, foeId, allyId | null, city })` -> player presses
continue -> emit `ui:next`. `show('pause', { mode })`.

Touch devices: the UI draws a virtual stick and buttons on the HUD and feeds
`input.setVirtual(0, { x, y, held: { light: true, ... } })` every change.

## core/input.js 
```js
export function createInput(bus)
// -> { update(), get(slot) -> { x, y, held: {...BUTTONS}, pressed: {...BUTTONS}, camX },
//      setVirtual(slot, { x, y, held }), anyGamepad(), dispose() }
```
x = right, y = forward/up, both -1..1. Keys come from `KEYMAP`, pads from `PADMAP`: gamepad 0 drives P1,
gamepad 1 drives P2; keyboard always works too.

## The engine - what the game must do
- Boot: loading screen, prewarm, title with a live 3D attract scene behind it.
- **Versus**: best of 3 rounds, 99 s. **Free-for-all**: 3-4 monsters, last one standing. **Story**: the `STORY`
  ladder with intro cards, retry on loss, finale with the other pet as an ally (team 0). **Rampage**: 120 s of
  demolition for score, 1-2 players, escalating tanks and helicopters, combo multiplier, hi score in localStorage.
- Combat: three-hit light combo, smash (knockdown), air slam, dash attack, block, grab -> pummel -> throw (also
  breaks block), pick up and throw tanks/cars/props, hit-stop and camera shake on hits, knockback that sends
  monsters crashing THROUGH buildings (call city.damage along the path), knockdown + getup invulnerability,
  energy meter for specials, rage meter that fills from dealing and taking damage and unlocks the ultimate.
- Rampage feel: jump at a wall to **climb** it, punch chunks out while hanging on, leap off, ride it down when it
  collapses; stand and fight on rooftops.
- Pickups (bone = heal, fish = energy, catnip = rage) from the sky and from collapsed buildings.
- CPU AI with three difficulties that actually fights: approaches, combos, blocks, grabs, uses specials from
  range, grabs pickups, climbs now and then, and is beatable on normal by a first-timer who mashes a bit.
- Camera: dynamic arena camera that keeps every human-relevant monster in frame and never ends up inside a
  building; Q/E and right stick rotate; movement is camera-relative. Intro and KO cinematics.
- Rendering: ACES tone mapping, sRGB, soft shadows, UnrealBloomPass (on high/medium), quality setting.
- Pause, restart, quit; window resize; tab hidden pauses.
- `portraits(id)`: photos for danzig/pumpkin, offscreen 3D render for the rest.

### Debug hook (engine provides; tests depend on it)
```js
window.__game = {
  ready: Promise,                        // resolves when boot is done
  start(config),                         // same object as ui:start
  setManual(on),                         // stop the rAF loop from advancing the sim
  step(frames = 1, dt = 1/60),           // advance sim + render while manual
  snapshot(),  // { screen, mode, state, time, fighters:[{id,slot,hp,maxHp,x,y,z,action,energy,rage}], destruction, score, fps, errors }
  press(slot, held /* {x,y,light,...} */, frames = 2),  // inject input for N sim frames (works with setManual)
  teleport(slot, x, z), setMeter(slot, { hp, energy, rage }),
}
```
Loading the page with `?autotest=1` must not require any user gesture to reach a playable match through this hook.
