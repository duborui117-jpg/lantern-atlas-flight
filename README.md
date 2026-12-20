# lantern-atlas-flight

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/duborui117-jpg/lantern-atlas-flight/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/duborui117-jpg/lantern-atlas-flight/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

## LANTERN ATLAS

**28 sorties · 6 aircraft · 36 refits · 48 feats · 7 flood reaches**

Fly night post through terraced river valleys before the advancing flood bore swallows the downstream strips. Thread glowing lantern gates along the canyon line, read crosswinds and rising water on your valley flood chart, and make the call mid-sortie: divert early to the high strip for a safe mail delivery, or press onward through storm-lit gates for a **x1.6** payout before the main strip floods shut.

## How to Fly

- **W / S** or **↑ / ↓** — Pitch climb / descend
- **A / D** or **← / →** (or mouse drag) — Bank & turn
- **Shift / Ctrl**, **+ / -**, or **Mouse Wheel** — Throttle up / down
- **F** — Cycle flaps (0 / 1 / 2 / 3 stages)
- **G** — Toggle landing gear
- **Space** — Airbrake / wheel brake
- **L** — Toggle forward landing lamps
- **1 / 2** — Divert to near strip / Press onward (x1.6)
- **H** — Hangar (aircraft & refits)
- **B** — Feats ledger
- **P** — Pause · **M** — Mute audio · **R** — Retry sortie

## Systems

- **Lantern Gates & Streak**: Fly cleanly through silk-corridor lantern gates to build a score streak and sustain momentum; clipped or missed gates break the chain.
- **Crosswind & Valley Gusts**: Seven flood reaches shift wind direction, gust turbulence, rain intensity, and visibility, shown live on the cockpit wind rose and windsock.
- **Per-Part Damage**: Left wing, right wing, engine, fuselage, and gear track individual integrity, affecting lift, thrust, handling, and sealed post sacks.
- **Fuel & Bingo**: Throttle and climb rate govern fuel burn; watch bingo warnings and reserve enough fuel to reach your chosen strip.
- **Landing Grades**: Touchdowns are graded on sink rate, alignment, gear state, and centerline precision (from Butter down to Rough or Crash).
- **Hangar & Feats**: Earn post credits across 28 sorties to unlock 6 distinct aircraft, rig 36 refits across 6 slots, and complete 48 career feats.

## Run It

Play locally in the browser:

```bash
node serve.ts
```

Build the playable dossier and screenshots:

```bash
MAKEFUN_OUTPUT_DIR=out node main.ts
```
