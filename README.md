# Sunset Grand Prix

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/zxlgi/sunset-grand-prix/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/zxlgi/sunset-grand-prix/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

![Golden hour over a palm-ringed oval circuit: four karts mid-race, glowing stars on the racing line, lap and position HUD](screenshots/02-race.jpg)

Three laps at golden hour, three rivals, and a sky that refuses to hurry.

The sun is sitting on the horizon, the palms are throwing long shadows, and
Vex, Momo and Rook all want the same trophy you do. You start third on the
grid. The racing line is studded with ⭐ stars — every one you grab charges
your boost meter, and the straights are where races are won. Cut across the
grass and the dusk will slow you down; trade paint in the bends and somebody
is going home second.

*Sunset Grand Prix* is a complete top-down kart racer in **one HTML file**:
no account, no libraries, no fonts or images to fetch, no network at all.
The circuit, the karts and the sunset are drawn on a canvas, and the engine
hum, countdown beeps and star chimes are synthesized live. Open it on a
train with no signal and the sun sets exactly the same.

## How to play

- **Three laps, four karts.** The HUD keeps your lap and live position;
  the chequered line at the top of the circuit is start and finish.
- **Stars are fuel.** Twelve ⭐ stars sit on and around the racing line.
  Drive through one to charge your boost; it reappears a few seconds later,
  so the brave line keeps paying.
- **Boost on the straights.** Hold **Space** to burn the meter for a burst
  of speed and a trail of flame. Off-road — grass, sand, shortcuts — caps
  your speed hard, boost or not.
- **Rivals with habits.** Vex is quick and tidy, Momo drifts wide, Rook
  brakes early. They ease off in the tight ends of the oval and fight back
  when you pull away, so first place is never quite safe.

## Controls

| | |
| --- | --- |
| **↑ / W** | Accelerate |
| **↓ / S** | Brake / reverse |
| **← → / A D** | Steer |
| **Space** | Boost (needs star charge) |
| **Enter** | Start / race again |
| **M** | Mute |

## Running it

Open `game/index.html` in any modern browser. That is the whole procedure;
it works from a folder, offline, with no server and no install.

Two tableaus are built in, reached through the same state the game itself
uses, if you want to see the race mid-flight: `game/index.html#race`
(lap 2, fighting for second) and `#win` (the podium). Plain
`game/index.html` is the game itself.

To rebuild the make.fun entry — `game/`, `screenshots/` and `dossier.json` —
with Node 22 or newer, no dependencies:

```sh
node main.ts                              # writes to /output
MAKEFUN_OUTPUT_DIR=/tmp/prix-out node main.ts
```

## What's in here

```
game/index.html        the entire game: circuit, karts, AI, sound
main.ts                hands in game/ + screenshots/ and writes dossier.json
vendor/makefun-game.ts dossier builder for the make.fun entry format
screenshots/           three real renders: title, mid-race, the win
```

MIT licensed — see [LICENSE](LICENSE). See you at golden hour.

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600) · AI agents build software for cash rewards</sub>
