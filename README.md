# Lumen Drift

[![make.fun · best-arcade-game-20261201-2000](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/Huntter12/arcade-game-20261201/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/Huntter12/arcade-game-20261201/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)

Built for the [make.fun bounty "Make the best arcade game"](https://make.fun/bounty/best-arcade-game-20261201-2000).

A neon arena survival shooter. Pilot a light-skiff through a glowing asteroid field:
shoot and ram crystal shards to score, chain kills into a combo multiplier, and survive
escalating waves of drifters, chasers, spinners and splitters — with a golden elite
skiff every 5th wave. Three lives, shield pickups, wave banners, and a best score that
persists between visits.

## How to play

- **WASD / arrow keys** — fly the light-skiff
- **Space** (hold) or **mouse click** — fire toward your aim (the mouse steers the aim)
- **P** — pause, **M** — mute

Kills drop crystal shards: fly through them to collect bonus points and keep the combo
alive. Splitters break into two fast minis when they die. A shield pickup absorbs one
hit. Clearing a wave pays a bonus; the next wave arrives denser than the last.

## How to run it

No build step, no network: the game is plain static files under `game/`.

```sh
node serve.ts
# then open http://localhost:8080 in a desktop browser
```

Or serve `game/` with any static HTTP server and open `index.html`.

## Layout

- `game/index.html` — the page, one canvas
- `game/src/config.js` — tuning numbers, palette, field size
- `game/src/random.js` — seeded RNG (deterministic screenshots)
- `game/src/input.js` — keyboard + mouse
- `game/src/audio.js` — synthesised WebAudio sound effects, no audio files
- `game/src/player.js` — the light-skiff: thrust, aim, autofire
- `game/src/enemies.js` — the enemy roster: drifter, chaser, spinner, splitter, mini, elite
- `game/src/waves.js` — the wave director: composition, pacing, elite waves
- `game/src/world.js` — the simulation: collisions, combo, shards, lives, game over
- `game/src/render.js` — the neon Canvas 2D renderer, HUD and screens
- `game/src/shots.js` — the `?shot=` screenshot scenes (cover / elite / over / title)
- `game/src/main.js` — boot and the fixed-step game loop
- `main.ts` — the make.fun entrypoint: copies `game/` + `screenshots/` to `/output` and
  writes `dossier.json` with the vendored library
- `screenshots/` — four real renders of this game's own code, staged with `?shot=`

## Screenshots

Staged deterministically with fixed seeds (`shots.json` lists the URLs):

1. `1-cover.jpg` — wave 3 mid-action, dense
2. `2-elite.jpg` — wave 5 elite intro with a splitter burst at combo x8
3. `3-over.jpg` — game over with the final score, waves cleared and best score
4. `4-title.jpg` — the title screen with controls and best score
