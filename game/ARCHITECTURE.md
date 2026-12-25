# Danzig & Pumpkin: Biggest Little Monsters

A 3D giant-monster brawler and city smasher that runs from **one HTML file by double-click** (file://, offline).
It is an **original** giant-monster brawler: an arena city, grabs and throws, beams, rage, climbing and collapsing buildings.

Contents: [ground rules](#ground-rules) · [where things are](#where-things-are) · module interfaces
([monsters](#monstersindexjs), [world](#worldindexjs), [fx](#fxindexjs), [audio](#audioindexjs), [ui](#uiindexjs),
[input](#coreinputjs)) · [the graphics](#the-graphics) · [the engine](#the-engine---what-the-game-must-do)

## The stars (real pets; photo cut-outs in assets/)
Six family pets and four villains. Names, colours, stats and moves are in `monsters/roster.js`; `PETS` lists the six.
The two on the title:
- **Danzig**: solid black cat, medium-long fluffy fur, golden-amber eyes, tall pointed ears (pink-grey inside),
  long pale whiskers, expression of total contempt. Must stay readable at night: needs rim light and glowing eyes.
- **Pumpkin**: pit bull puppy, grown leggy and chunky. White head with a **blue-grey** patch over her left eye, grey
  back, sides and thighs, white chest and legs, small dark slate eyes, a dark nose, a checkered collar.

## Ground rules
- Three.js r188 via `import * as THREE from 'three'` (addons from `three/addons/...`). No other runtime libraries.
- No network at runtime, no external files: geometry, textures (canvas), sound and music are all made in code.
  The only binary assets are the six pet photos in `assets/` (imported; the build inlines them).
- ES modules. Y is up. 1 unit = 1 m. Monsters are 21-29 units tall. Arena: x,z in [-240, 240].
- Performance: aim for 60 fps at 1080p on an RTX 3060, and stay usable on a mid laptop at "medium". Keep draw calls under ~500
  and triangles under ~900k. Use InstancedMesh and merged geometry. Do not allocate in per-frame hot loops.

## Where things are
| Folder | What is in it |
|---|---|
| `src/core/` | constants (animation timings, keys, story ladder), settings, input, event bus, maths |
| `src/game/` | engine, match rules, fighters, combat, powers, AI, camera, pickups, military, select-screen `stage.js` |
| `src/game/render.js`, `src/game/post/` | renderer, quality tiers, post chain, adaptive resolution, environment light |
| `src/monsters/` | roster, `species/` (one body each), `lib/` (surface builder, fur, materials), `anim/` (rig and clips) |
| `src/world/` | the five cities, breakable structures, ground, water, sky, weather, facades, props |
| `src/fx/` | particles, beams, rings and decals, auras, chunks, lights, floating text, shake |
| `src/audio/`, `src/ui/` | synthesized sound and music; menus, HUD, touch controls |

`src/_stubs/*.js` are minimal stand-ins with the exact interfaces below; read them, they are working examples.

---

## monsters/index.js
```js
export function createMonster(id, { variant = 0, quality = 'high', costume = null } = {}) // -> MonsterModel, synchronous
export function prewarmMonster(id, quality)                               // build + cache geometry ahead of time
```
MonsterModel:
```
id, def (roster entry), root: THREE.Object3D, height, radius
play(anim, { duration, fade = 0.12 } = {})  // anim from ANIMS. duration (s) = how long a one-shot must take;
                                            // looping anims (LOOPING_ANIMS) ignore it. Calling the same looping
                                            // anim again must not restart it; calling a one-shot again restarts it.
anim                                        // current animation name (getter)
update(dt, { speed = 0, vy = 0, grounded = true, real = dt } = {})   // speed = horizontal units/s, drives walk/run cadence
getSocket(name, outVec3) -> outVec3 (WORLD space). names: mouth, eyes, head, chest, handL, handR, footL, footR,
                                            carry (above head), grab (where a held victim goes), tail
flash(colorHex, seconds, peak = 1)          // whole-body tint (CPU wind-ups)
hurt()                                      // damage flash: short, half strength, at most three a second
setCostume(id | null, { locked = false } = {})   // dress or undress; locked shows the pieces as a silhouette
setRage(on)                                 // rage look: pulsing rim/emissive, eyes blaze
setGuard(level)                             // 0..1 steady glow round the edge: immune after a knockdown. Never hides the body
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

### Costumes
- `monsters/wardrobe.js`: names, notes and goals (no three.js, so the UI can import it) and the rules: `isUnlocked`,
  `goalText`, `recordMatch(progress, facts)` -> what is new, `cpuCostume`. One costume per monster has no goal: it is open
  from the start. A new costume needs an entry here and a tailor's recipe of the same id in `monsters/costumes.js`.
- `monsters/lib/tailor.js` cuts clothes from the finished body: `shell` (cloth a little off the skin, with its bones),
  `ring`/`wrap` (bands), `seat`/`lathe` (hats), `strap`, `cover`/`tuck` (flatten the coat below). Body triangles under
  cloth are left out. The whole costume is one extra SkinnedMesh with one material (`lib/cloth.js`) that shares the flash,
  rage and guard uniforms of the body. It is cached per monster and quality; its buffers go when nobody wears it.
- Look at them: `node test/costumes.mjs [monster] [--faces|--states|--close] [--quality=low]`. Rules, weight and free
  faces: `node test/wardrobe.mjs`. In the real game: `node test/costumes-game.mjs`.

## world/index.js
```js
export function createCity(cityId, { scene, bus, fx, quality = 'high', night = false }) // cityId: an id from world/cities.js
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
- The city adds its own lights, sky, weather, fog and background, and sets `scene.userData.look`
  ([below](#sceneuserdatalook)). Shadows: monsters cast, ground and roofs receive.
- Emits `building:collapse {position,size}`, `block:destroy {position,count}`, `prop:destroy {position,type}`, `slot:smash {position,yaw}`,
  and drives collapse dust/debris itself through `fx`.

## fx/index.js
```js
export function createFX(scene, camera, { quality = 'high', lights } = {})   // lights: overrides the light count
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
Creates `scene.userData.shocks` ([below](#sceneuserdatashocks)) and reads `scene.userData.look`. The amount of
everything scales with quality: 1 on high, 0.7 on medium, 0.45 on low; moving point lights are 4, 2 and 0.

`explosion` runs in stages: flash and pressure ring, fireball, rolling cap and stem, smaller secondary blasts when
`size` is 1.4 or more, burning pieces that trail smoke, a skirt of dust, then scorch and crack marks on the ground.

## audio/index.js
```js
export function createAudio()
```
```
unlock()                                  // first user gesture
sfx(name, { volume=1, pitch=1, pan=0 })   // names: SFX
loop(name, { volume }) -> { stop() }      // beam_loop, vacuum_loop, heli_loop
music(trackName | null)                   // names: MUSIC, crossfades, loops forever
announce(text)                            // big announcer voice (recorded lines, fail silently)
report(text | null) -> bool               // the chopper reporter, read by a voice on the device; false = caption only
announcing()  reporting()                 // who is talking; the announcer always cuts the reporter off
setVolumes({ music, sfx, voice })  pause(bool)  update(dt)
```
All synthesized with WebAudio. Must never throw if called before unlock() or if audio is unavailable.

## ui/index.js
```js
export function createUI({ root, bus, audio, input, portraits, settings, saveSettings })
```
`root` is `#ui` (pointer-events none; make panels `pointer-events:auto`). `portraits(monsterId)` returns a data
URL (real photo for the six pets, a 3D render for the villains; may return null early on).
`settings` = `{ music: 0..1, sfx: 0..1, voice: 0..1, quality: 'high'|'medium'|'low', difficulty, shake: bool,
progress, wear, reporter: 'voice'|'text'|'off' }`; `progress` = what has been won so far, `wear` = `{ monsterId: costumeId }`, the last choice.
`saveSettings(partial)` persists and applies.
```
show(screen, data)   updateHUD(hud)   announce(text, { sub, duration=1.4, style })   damageFlash(slot)
popup(text)          update(dt)       screen (getter: current screen name)
report({ text, mood, cps, city, night } | null)    reportJolt(power)    // the reporter's TV window (ui/news.js)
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
ui:preview  { slots: [monsterId, ...], costumes: [{ id, locked } | null, ...] } | null     // engine renders those monsters turning in the 3D canvas
ui:previewCity { cityId } | null                   // engine renders a flyover of that city
```
Menus are keyboard, mouse, touch AND gamepad navigable: listen for bus `input:menu`
`{ action: 'up'|'down'|'left'|'right'|'confirm'|'back'|'start', slot: 0|1 }` (input.js emits these from both
keyboards and pads). Do not add your own keydown listeners for navigation.

config:
```
{ mode: 'story'|'versus'|'ffa'|'rampage',
  players: [{ monster: 'danzig', control: 'p1' }, { monster: 'tessie', control: 'cpu' | 'p2' }, ...],
                                                   // each may carry costume: an id from monsters/wardrobe.js
  city: an id from world/cities.js,                // ignored by story
  night: true,                                     // optional: only for cities that also have a daytime look
  difficulty: 'easy' | 'normal' | 'hard' }
```
story: one player, monster must be one of the family pets (`PETS`). versus: exactly 2 players. ffa: 3-4, up to 2 human.
rampage: 1 or 2 humans (co-op), no CPU monsters.

hud:
```
{ mode, cityName, timer (seconds left | null), round, roundsToWin,
  fighters: [{ slot, id, name, color, hp, maxHp, energy 0..1, rage 0..1, raging, wins, control, combo, out, team }],
  score, hiScore, bill, destruction 0..100, stage, stageTotal }   // score, hiScore and bill in points
```
`show('results', data)`:
```
{ mode, title, sub, winnerId | null, won (did a human win), stats: [{ label, value, kind: 'unlock' for a new costume }],
  canContinue (story has a next stage), canRetry, score, hiScore, newRecord, unlocked: [{ monster, id, name }],
  page: the newspaper from game/frontpage.js, or null }
```
`show('storyIntro', { title, text, stage, stageTotal, playerId, foeId, allyId | null, city })` -> player presses
continue -> emit `ui:next`. `show('pause', { mode })`.

Touch devices: the UI draws a virtual stick and buttons on the HUD and feeds
`input.setVirtual(0, { x, y, held: { light: true, ... } })` every change.

## The news (`game/news.js`)
One news desk per match (not behind the menus). It compares the fighters with the last frame and emits the fight events
as `news` on the bus, listens to every `news` event and to `building:collapse`, and decides what the reporter says.
- **To get something on the air**: `bus.emit('news', { type, who, position, value })`. Add lines for a new `type` to
  `SCRIPT` in `news-script.js` (its header explains the keys) and give it a `WEIGHT` in `news.js`; 8 and up cuts in.
- A `landmark` event's `value` is a structure name or words that can be said. New landmarks go in `LANDMARKS`.
- The desk, the chopper (`newschopper.js`) and the front page (`frontpage.js`) only read the match and have their own
  random numbers. `node test/news-match.mjs --compare` prints every line with its time and cause and fails if a fight
  differs with the reporter off. `node test/news-look.mjs` photographs the chopper and the front page.
- The window's place on every screen size is at the top of `ui/news.css`; `node test/ui-shots.mjs news` checks that it
  covers no bar, timer, combo or touch control.
- **Money**: the simulation and the saved high scores count points; `core/money.js` turns them into dollars when shown.

## core/input.js 
```js
export function createInput(bus)
// -> { update(), get(slot) -> { x, y, held: {...BUTTONS}, pressed: {...BUTTONS}, camX },
//      setVirtual(slot, { x, y, held }), anyGamepad(), dispose() }
```
x = right, y = forward/up, both -1..1. Keys come from `KEYMAP`, pads from `PADMAP`: gamepad 0 drives P1,
gamepad 1 drives P2; keyboard always works too.

## The graphics

### Quality tiers (`game/render.js`)
| | High | Medium | Low |
|---|---|---|---|
| Most pixels drawn | 3840x2160, starting at 2560x1440 | 1920x1080 | 1280x720 |
| Most pixels per CSS pixel | 2 | 1 | 0.85 |
| Antialiasing (MSAA) | 4 samples | 2 samples | none |
| Post chain | everything | bloom, grade, shock waves | none, drawn straight to the canvas |
| Shadows | up to 4096 maps, softer | yes | none |
| Fur shells | 18 | 8 | none, only tufts of fur blades |
| Mirror reflections | yes | no, painted light streaks | no |
| Rooms behind windows | yes, plus the street in the glass | yes | no |

```js
export function createRenderSystem(canvas, quality) // -> { renderer, camera, governor, quality, bloom, chain,
                                                    //      setQuality(q), resize(), render(scene, camera) }
```
- The default is medium on touch-only devices and high everywhere else (`core/settings.js`).
- A change of quality applies to the renderer at once. Effects, city and monsters follow from the next scene that is
  built (`engine.refreshEffects()`). The select screen is rebuilt in place (`stage.setQuality()`), at once if it is showing.
- With the chain on, only the scene's render target shrinks; the last pass enlarges and sharpens it, so the canvas stays
  at its own size. Low has no chain and shrinks the canvas itself.
- `renderer.compileAsync` is wrapped so warm-up builds the same shader variants the real frames use. If you add a render
  target or change tone mapping, keep that true or the first frame will hitch.

### Post chain (`game/post/chain.js`, all GLSL in `shaders.js`)
`createChain(renderer, { samples, rich })`. `rich` is high only.
```
scene (MSAA, half-float HDR, depth)
  > ambient occlusion     half resolution, depth-aware blur                   rich
  > light shafts          quarter resolution, marched towards look.sunDir     rich
  > bloom                 7 levels down and back up; bloom = { strength .75, threshold 1.05, radius .94 }
  > anamorphic streaks                                                        rich
  > one final pass        shock-wave bending, sharpening, colour fringe, all of the above, vignette, film curve,
                          sRGB, the city's colour grade, dither
```
Colours are HDR until the final pass: anything brighter than the bloom threshold glows. Do not tone-map in a material.

### Adaptive resolution (`game/post/governor.js`)
`createGovernor(gl, onChange)` keeps slow machines smooth by drawing fewer pixels.
- It looks at 500 ms at a time. A frame over 21.5 ms is slow; two bad windows in a row step the scale down by 0.88
  (two steps when frames average over 34 ms), to about 0.6, or lower on very large screens. The last step turns ambient
  occlusion and light shafts off.
- Where the browser offers GPU timers it checks them first. If the GPU has time to spare, the slow part is
  the CPU or a frame cap, so it leaves the resolution alone.
- It steps back up when the GPU time predicts room, or after a wait of 6 s that grows to 2 minutes if stepping up fails.
- If shrinking never helped, it restores the picture and holds for 90 s.
- It is off in manual/test mode, so screenshots are repeatable.

### Environment light (`game/post/environment.js`)
`createEnvironment(renderer).apply(scene)` turns `look.envSky` into a small blurred reflection map, or uses a neutral
studio when there is none. There is always one, so materials never recompile when the scene changes. Not used on low.

### `scene.userData.look`
Set by whoever owns the scene (`createCity`, `createStage`), read every frame by the chain, environment and effects. The
city deletes it on dispose.
```
{ sunDir: Vector3,        // unit, world space, TOWARDS the sun or moon; light shafts and smoke lighting
  sunColor: Color,
  rays: 0..,              // light shaft strength
  envSky: Mesh | null,    // sky dome to light the scene from; null = studio
  envIntensity,
  grade: { lift: [r,g,b], gamma: [r,g,b], gain: [r,g,b], saturation, contrast, vignette },   // applied after sRGB
  snow?: 0 | 1 }          // optional: ground dust looks like snow. Without it fx guesses from the fog colour
```
With no `look` the chain uses a neutral grade. Changing a field takes effect on the next frame, except
that the environment is only rebuilt when `envSky` is a different mesh, and the high shadow maps are only tuned when
`look` is a different object. Give each new scene its own `look`.

### `scene.userData.shocks`
Set once by `createFX`: four fixed objects that are reused and never reallocated. `fx` writes, the chain reads.
```
{ position: Vector3,      // world space
  radius, width,          // metres: how far the wave has travelled, how thick it is
  strength: 0..1 }        // 0 = off
```
Explosions, heavy impacts, large shockwaves and sonic cones claim the weakest slot. The final pass bends the picture
along the ring by at most 1.8% of the screen, and ignores waves within 4 m of the camera. `fx.dispose()` removes the array.

### Fur (`monsters/lib/fur.js`, `createFurMaterial` in `materials.js`)
- `buildShells(species, builder, body, shells)` draws the body mesh again as instanced layers, each pushed further out.
  It shares the body's buffers and adds one attribute, `aFur`: comb direction (xyz) and hair length (w).
- `strandTexture()` is a tiling 64x64x64 3D texture: strand height in R, shade in G. Alpha-to-coverage thins the tips.
- A species opts in with `species.fur`: `length`; optional `body(x, y, z)` that scales it by place; optional
  factors `face`, `head`, `paw`, `tail`, `ear`; look settings `density`, `stand`, `comb`, `clump`, `root`, `tip`, `tint`, `sheen`, `through`,
  `minRough`. All six pets and the Yeti have it.
- The builder tags each part: 0 hard, 1 coat, 2 tail, 3 ear, -1 bare skin. Fur shortens near hard parts so eyes, noses
  and collars stay clear.
- `model.js` draws fewer shells as the monster gets further away, and lets the fur lag behind the body on a spring.
- Tessie, Clawdius and Suck-O-Tron use a clear coat instead of fur (not on low).

### Mirror and water (`world/water.js`)
- `class Mirror`: one 800x450 planar reflection per city, high only, on layer 7. It draws every second frame, or at once
  when the camera jumps. `mirrorFor(U)` returns the city's shared mirror; materials sample it with `mirrorAt(world, bend,
  blur)` from `MIRROR_GLSL`.
- The ground owns it where the streets are wet or icy (Reno, North Pole); the bay owns it in San Francisco.
- Ground, water, points, sprites and see-through materials are left out of the reflection. Set
  `object.userData.reflect = true` on a see-through mesh that should show up in it.
- `waterMaterial(U, options)` and `waterMesh(x0, z0, x1, z1, y, material)` make rivers and the bay.
- `ground.js` paints the streets on a canvas (`GroundPainter`) and shades them with `groundMaterial`, which adds
  puddles or snow from the theme's `wet` and `snow`.

### Weather (`world/weather.js`)
`createWeather({ id, U, quality, theme })` -> `{ group, update(dt, t), dispose() }`. Rain, snow, dust, mist and gulls are
moved in the vertex shader from a shared clock and wrap around the camera, one draw call each, with nothing to update
per particle on the CPU.

| Pieces on high / medium / low | |
|---|---|
| Reno | rain 1500 / 700 / 0, splash rings 520 / 220 / 0, sky beams 6 / 6 / 3, mist, a blimp |
| San Francisco | golden dust 900 / 420 / 0, mist 60 / 28 / 0, gulls 34 / 34 / 14 |
| North Pole | snow 4200 / 1900 / 700, mist 42 / 20 / 0 |

### Sky, fog and windows
- `sky.js`: `skyMesh` (stars, moon or sun, marched clouds, aurora), `mountainRing`, `FogBanks`. `installHeightFog()`
  patches three.js's fog chunks once, before any material compiles; `setHeightFog(theme.mist)` sets it per city.
  On low nothing is marched: clouds, milky way and northern lights come from small pictures made on the CPU, one tap each.
- `facade.js`: one material for every building. Rooms are traced in the window's own shader (interior mapping), so they
  add no geometry.
- `game/stage.js`: the select-screen backdrop, with a mirrored floor on high.

`test/look.mjs` takes pictures of the game from set views, for judging a change to any of this.

## The engine - what the game must do
- Boot: loading screen, prewarm, title with a live 3D attract scene behind it.
- **Versus**: best of 3 rounds, 99 s. **Free-for-all**: 3-4 monsters, last one standing. **Story**: the `STORY`
  ladder with intro cards, retry on loss, finale with the other pet as an ally (team 0). **Rampage**: 120 s of
  demolition for score, 1-2 players, an escalating response, combo multiplier, hi score in localStorage.
- Combat: three-hit light combo, smash (knockdown), air slam, dash attack, block, grab -> pummel -> throw (also
  breaks block), pick up and throw tanks/cars/props, hit-stop and camera shake on hits, knockback that sends
  monsters crashing THROUGH buildings (call city.damage along the path), knockdown + getup invulnerability,
  energy meter for specials, rage meter that fills from dealing and taking damage and unlocks the ultimate.
- Rampage feel: jump at a wall to **climb** it, punch chunks out while hanging on, leap off, ride it down when it
  collapses; stand and fight on rooftops.
- Pickups (bone = heal, fish = energy, catnip = rage) from the sky and from collapsed buildings.
- **The response** (`response.js`): four levels in rampage (patrol cars and barricades, armoured trucks and a van, tanks and
  helicopters, something big and silly), three lighter ones in story stages 3 to 5. Destruction, score and time push it up, never
  faster than one step per 12 s; each step shows a banner, sounds, and emits `news {type:'response', value: level}`.
  `flavors.js` dresses the same seven kinds (`patrol barrier truck van tank heli boss`) for every city: models, banners, sounds and
  the names in the results. `vehicles.js` builds the models, `military.js` makes them fight, break and be thrown. Look at them with
  `node test/vehicles.mjs` (turntable) and `node test/response-shots.mjs` (in the cities).
- **Slot machines** (`jackpot.js`): `C.props.add('slot', x, z, { yaw })` places one, before or after `finalize()`. Smashed or thrown,
  its reels spin and it pays coins and one power-up; three of a kind (18%) is a jackpot: coin rain, 3000 points, two golden
  power-ups, `news {type:'jackpot', who, position, value: symbol}`. The power-ups only machines give live in `buffs.js`: seven
  (double damage), bell (shield), cherry (free special), magnet (rampage only: pulls coins, score x1.5).
  Pictures: `node test/slot-shots.mjs`; rules: `node test/engine-response.mjs`.
- CPU AI with three difficulties that actually fights: approaches, combos, blocks, grabs, uses specials from
  range, grabs pickups, climbs now and then, and is beatable on normal by a first-timer who mashes a bit.
- Camera: dynamic arena camera that keeps every human-relevant monster in frame and never ends up inside a
  building; Q/E and right stick rotate; movement is camera-relative. Intro and KO cinematics.
- Rendering: see [the graphics](#the-graphics).
- Pause, restart, quit; window resize; tab hidden pauses.
- `portraits(id)`: photos for the six pets, offscreen 3D render for the villains.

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
