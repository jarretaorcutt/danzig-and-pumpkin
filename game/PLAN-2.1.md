# Version 2.1: work plan

Several sessions build this at once, each on its own branch cut from `v2.1-levels`. Read `ARCHITECTURE.md` first, then this.

## Rules for everyone
- Branch from `origin/v2.1-levels`. Push only your own branch. Never push to `main` or `v2.1-levels`, never open or merge a pull request,
  never make a release. `docs/` is the live site: do not touch it, and always build with `--out test/out/...`.
- Edit the files you own. In a shared file (marked *shared*) make small, local edits and do not reformat, so that branches merge cleanly.
- Everything is made in code: no image, model or sound files, no network, no new libraries.
- Joke names only. No real company, casino, resort or product names or logos, and nobody's real likeness. Place names (Reno, Emerald Bay) are fine.
- Family friendly: cartoon destruction, no blood, no people hurt.
- It must stay fast: about 500 draw calls and 900k triangles on high, no allocation in per-frame code, and look right on low, medium and high.
- Finished means: it builds, `npm test` passes, the checks named in your piece pass, you have LOOKED at screenshots and fixed what looked wrong,
  the work is committed in small commits and pushed, and your last message says what was built, what was tested and what is unfinished.
- Tests drive Chrome through `test/harness.mjs`. On Linux set `CHROME_PATH` to a Chromium (install one if needed). Without a graphics card
  it draws in software: slow but correct, so use small windows and few frames, and do not report frame rates from it.

## Pieces
| Branch | What | Owns |
|---|---|---|
| `v2.1-reno` | Real Reno landmarks, balloons, classic cars | `src/world/reno.js`, `renoPoster` in `src/ui/art.js` |
| `v2.1-tahoe` | Lake Tahoe, Tessie's home | `src/world/tahoe.js`, `src/audio/song-tahoe.js`, `src/ui/posters/tahoe.js` |
| `v2.1-mountrose` | Ski resort, the Yeti's home, avalanches | `src/world/mountrose.js`, `src/audio/song-mountrose.js`, `src/ui/posters/mountrose.js` |
| `v2.1-sf` | AI San Francisco, cyborg Clawdius and his boss fight | `src/world/sanfrancisco.js`, `src/monsters/species/clawdius.js`, `sfPoster` in `src/ui/art.js`, stage 2 in `STORY` |
| `v2.1-news` | Reporter in a chopper, front page, damage in dollars | new `src/game/news.js`, `src/ui/news.js`, `src/ui/news.css`; the results screen in `src/ui/screens/match.js` |
| `v2.1-response` | Escalating response, robot army, slot-machine jackpots | `src/game/military.js`, `src/game/models.js`, `src/game/pickups.js` |
| `v2.1-costumes` | Unlockable costumes | new `src/monsters/costumes.js`, `src/ui/screens/select.js` |

Shared by all, small edits only: `src/game/match.js`, `src/game/engine.js`, `src/game/powers.js`, `src/world/props.js`, `src/monsters/roster.js`,
`src/core/constants.js`, `src/core/settings.js`, `src/ui/hud.js`, `test/world-shots.mjs` (each city has its own block of views).

## Hooks that are already in place
- **Cities**: `tahoe` and `mountrose` are registered everywhere (menu, music, ambience, story, tests). Their builders are stand-ins to replace.
- **Night**: a city with a `day` label in `cities.js` can be played by day or night. `C.night` tells the builder which; return the matching theme,
  light the windows, signs and lamps, and paint street light only at night. Reno and the North Pole are always night. Story stages may set `night: true`.
- **What a builder returns** (see the end of `reno.js`): `{ xs, zs, groundHeight, isWater, spawns, preview, theme, apron }`, and now optionally
  - `weather(w)`: the city's own weather, with `w = { motes, rain, mist, beams, birds, blimp, add, quads, pick, anims, group, trash }`.
    `motes` and `mist` return their mesh, so a storm can fade `material.uniforms` over time. `w.anims.push((t) => ...)` runs every frame.
  - `play(dt, match)`: runs every simulation step while a round is on, for things that take part in the fight.
  - `onDamage(center, radius, power, dir) -> score`: called for every blow, for moving things that are not structures or props.
  - `C.scene` is the scene, for fog.
- **News**: anything worth a headline calls `bus.emit('news', { type, who, position, value })`; `who` is a monster id. Nobody has to listen.
  Types so far: `ko`, `special`, `ultimate`, `throw`, `combo`, `climb`, `lowHealth`, `rage`, `landmark` (value: its name), `collapse`, `tank`, `heli`,
  `response` (value: the new level), `jackpot`, `avalanche`, `storm`, `boss`, `balloon`, `boat`, `gondola`, `robot`. Add more freely.
  The news piece emits the fight ones itself; each level and system emits its own.
- **Slot machines**: `C.props.add('slot', x, z, { yaw })` is made by the response piece. Levels with casinos should place them once it is merged;
  until then leave a `SLOTS = [[x, z, yaw], ...]` list near the top of the level file.
