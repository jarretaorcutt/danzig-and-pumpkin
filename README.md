# Danzig & Pumpkin: Biggest Little Monsters

[![The game logo between the real Danzig, a black cat, and the real Pumpkin, a grey and white pit bull puppy](docs/media/share.jpg)](https://jarretaorcutt.github.io/danzig-and-pumpkin/play/)

**Six real family pets are now the size of buildings. Pick one, then flatten Reno, San Francisco or the North Pole.**

### [Play in your browser](https://jarretaorcutt.github.io/danzig-and-pumpkin/play/) &nbsp;·&nbsp; [Watch the one-minute trailer](https://jarretaorcutt.github.io/danzig-and-pumpkin/media/trailer.mp4) &nbsp;·&nbsp; [Download](https://github.com/jarretaorcutt/danzig-and-pumpkin/releases/latest)

Free, nothing to install. The whole game is one HTML file, so the download also works offline: double-click it.

| | |
|---|---|
| ![Pumpkin blasts Danzig across a Reno street with a bark](docs/media/versus.jpg) | ![Pumpkin wrapped in fire in San Francisco, about to charge](docs/media/zoomies.jpg) |
| ![Pumpkin stands in rubble as a casino comes down](docs/media/rampage.jpg) | ![Clawdius, a giant crab, raises both claws](docs/media/clawdius.jpg) |

### New in 1.1: the family arrives for Christmas

![Shiloh and Kyla face off at the North Pole under the northern lights](docs/media/northpole.jpg)

![The six family pets on the character screen, with Shiloh and Kitty picked](docs/media/family.jpg)

| Pet | Special | Ultimate |
|---|---|---|
| **Danzig**, black cat | Amber Glare | Nine Lives Nova |
| **Pumpkin**, pit bull puppy | Mega Bark | The Zoomies |
| **Kitty**, tortoiseshell cat | Kitty Fu | The Stink Eye |
| **Atreyu**, Boston terrier | Fetch! | Addy-Roo Zoomies |
| **Shiloh**, snow white golden | Polite Kisses | Crime Spree |
| **Kyla**, black lab and retriever mix | Boing Boing Pounce | Couch Commander |

## Why I made it

I love *Rampage* and the old Godzilla fighting games, and I love these two animals. So I made them the main characters.
Then the rest of the family's pets wanted in.
It's a Christmas present for my family, and it's also here to show students what one person can build with AI and a good
idea. Play it, read the code, then make one starring your own pets.

## What you get

- **Ten monsters.** Six are real family pets. Tahoe Tessie, Clawdius, the Mount Rose Yeti and Suck-O-Tron 9000,
  a vacuum cleaner that learned to walk, are not.
- **Three towns that fall down:** Reno, San Francisco and the North Pole. Punch buildings, climb them, or throw somebody through them.
- **Four modes.** Story, Versus, Free for All and Rampage, with one or two players on the same computer.
- **Special attacks and ultimates**, including Mega Bark, Nine Lives Nova and The Zoomies.

## Controls

| | Player 1 | Player 2 | Controller |
|---|---|---|---|
| Move | W A S D | Arrow keys | Left stick |
| Claw / smash | J / K | N / M | X / Y |
| Grab and throw | L | , | B |
| Jump, climb | Space | . | A |
| Dash / block | Left Shift / H | Right Shift / ' | RT / LB |
| Special | U | ; | RB |
| Ultimate, when rage is full | I | / | LT |
| Pause | Esc | | Start |

You need a browser with WebGL 2. If it runs slowly, turn the quality down in Options. It has been tested in desktop
Chrome on Windows. Real controllers and phones have had less testing, so please
[tell me what breaks](https://github.com/jarretaorcutt/danzig-and-pumpkin/issues).

## How it was made

Built and directed by **Jarret Orcutt** with Claude, from Anthropic. The monsters, cities, effects, sounds and music are
all made by code, with [three.js](https://threejs.org) and Web Audio. The only pictures in the game are the six pets'
photos. The North Pole music is a rock medley of traditional, public-domain carols. The trailer was filmed in the game and cut to its title song.

## I teach AI

Want to learn how to make things like this? **AI: Workflows, GPTs, and Intelligent Agents** is a one-day class, 9 AM to
3 PM, $99, through Truckee Meadows Community College.

- [Online, Saturday, February 20, 2027](https://truckee.augusoft.net/connect/ClassInfo/ClassInformation?int_class_id=36526)
- [In person in Reno, Saturday, April 24, 2027](https://truckee.augusoft.net/connect/ClassInfo/ClassInformation?int_class_id=36527)

## Run the code

You need [Node.js](https://nodejs.org) 20 or newer.

```
cd game
npm install
npm run build
```

That writes the game to `docs/play/index.html`. Open it in a browser. `npm test` plays all four modes in headless
Chrome; set `CHROME_PATH` if it can't find yours.

| Folder | What is in it |
|---|---|
| `game/src/` | The game: `monsters`, `world`, `game` (rules and fighting), `fx`, `audio`, `ui` |
| `game/test/` | Test scripts, and the tools that filmed the trailer |
| `docs/` | The website and the built game |
| [`game/ARCHITECTURE.md`](game/ARCHITECTURE.md) | How the parts fit together |

## License

The code is under the [MIT license](LICENSE). The photos of the pets are not: please don't reuse them.
three.js keeps its own MIT license, included in the built game.

This is an original fan-of-the-genre game. It isn't affiliated with or endorsed by the makers of *Rampage*, *Godzilla* or
any other game or film, and uses none of their characters, art or music.
