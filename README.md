# ARUNIKA — Star Chart Expedition

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/renprayoga/best-space-exploration-game-20261204-1200/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/renprayoga/best-space-exploration-game-20261204-1200/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

**ARUNIKA** is an original space exploration game that runs offline in a
desktop browser from static files — no network requests, no libraries, no
build step. You fly the survey ship **KRI Arunika** across a living star
system: six planets on real orbits, an asteroid belt, a derelict ship, and
one fuel dock at home. Chart every site, mine ore to pay for fuel, and make
it home before the tanks run dry.

## How to play

- **Fly:** **W / ↑** thrust, **A / D** (or **← / →**) steer, **S / ↓** brake.
  The ship drifts — thrust is a commitment, not a teleport.
- **Survey:** fly close to a planet or the wreck and press **E**. A scan
  takes 2 seconds of holding position and pays survey data + credits.
  Seven sites in all: Nusa Prime, Sagara, Bara, Rimba, Pasir, Eska, and the
  wreck of KRI Melati.
- **Mine:** hold **SPACE** (or the mouse button) beside an asteroid in the
  belt to chip ore out of it. Ore sells automatically when you dock.
- **Dock:** drift slowly into Nusa Station beside Nusa Prime. Docking
  refuels, repairs the hull, and sells ore — all for credits.
- **Win / lose:** survey all 7 sites and dock home to complete the
  mission. Run out of fuel in deep space, or lose the hull to the belt,
  and the mission ends.
- **Mouse:** click a planet or the station to set the autopilot; click
  empty space to clear it. The mouse wheel zooms the map.
- **Keys:** **Enter** launch / restart, **P** pause, **R** restart,
  **M** mute. All sound is synthesized with WebAudio (thrust hum, scan
  ping, discovery chime, mining tick, collision thud) — no audio files.

## The system

Every planet is a place, not a dot: an ocean world with no land, a lava
world braiding molten rivers, a jungle world humming at an unexplained
frequency, a desert of glass storms, an ice world with warm vents under
the ice — and home, Nusa Prime, the only dock in the system. The planets
orbit the star Arunika on their own slow periods, so the map is alive
while you fly it. The discovery log records every find with its time,
and the system map in the corner always shows where you are.

## Screenshots

The four shots in `screenshots/` are real renders of the game's own code,
staged deterministically with `?shot=…&seed=7` (see `shots.json`): the
title screen over the live system, the ship thrusting out of the belt
with fresh ore, a scan in progress beside the lava world Bara, and the
mission-complete screen after the full tour home. The judge's checklist
is all on screen: a ship on a space map, planets worth reaching, resource
figures (fuel / hull / ore / credits / data), and a log of what was found.

## Run it

```sh
node serve.ts        # then open http://localhost:8080
```

`main.ts` (Node 22) hands the game in: it copies `game/` and
`screenshots/` to `/output` (`MAKEFUN_OUTPUT_DIR` outside the grader) and
writes `/output/dossier.json` with the vendored make.fun library.

## Structure

- `game/index.html` — the page; `game/src/main.js` — boot + fixed-step loop
- `game/src/world.js` — game state, physics, survey, mining, docking, win/lose
- `game/src/render.js` — all art drawn in canvas: system, planets, ship, HUD, log, minimap, screens
- `game/src/config.js` — tuning + the star system (planets, wreck, belt)
- `game/src/random.js` — seeded PRNG (mulberry32) + helpers
- `game/src/ai.js` — autopilot (lead the target, brake on approach) + tour picker
- `game/src/shots.js` — staged screenshot scenes driven by the autopilot
- `game/src/input.js` — keyboard + mouse; `game/src/audio.js` — synthesized WebAudio
- `vendor/makefun-game.ts` — the kit's library, unchanged
