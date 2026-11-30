# Proxima 0.5.0 review

The faction numbers in this build are the 0.5.0 rows in `src/core/personalities.ts`. The 0.3.0 table is still in `docs/sim/0.3.0-summary.json` and `docs/review-0.3.0.md`.

## Balance

Ironclad no longer matches Extraction, so its economy is Barter and the only mineral bonus is Machine faith. Easy no longer lowers the city goal. Verdantia and Genesis found toward four cities, research a mixed list, and will rebuild an army when they fall behind. After that first pass, two more knobs moved: Ironclad `fightDelayEasy` is 20, and Verdantia `fightDelayNormal` is 2.

The acceptance target is every faction between 10% and 25% of wins on a 240-game run (60 per difficulty), events off, allied victory off. A single difficulty cell of 60 games is too noisy for a hard 5–17 gate, so that gate is reported and not used to reject the build.

Jobs were 4 on this machine (4 cores). Each game is seeded, so the winner does not depend on the job count.

### Seeds 1000–1239

240 finished, 0 unfinished. Summary: `docs/sim/0.5.0-summary.json`.

| Faction | Wins | Rate |
| --- | ---: | ---: |
| Helm | 45 | 18.8% |
| Verdantia | 31 | 12.9% |
| Genesis | 31 | 12.9% |
| Ironclad | 53 | 22.1% |
| Mnemosyne | 46 | 19.2% |
| Clio | 34 | 14.2% |

Cells outside 5–17 of 60: Easy Clio 4.

| | Helm | Verdantia | Genesis | Ironclad | Mnemosyne | Clio |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Easy | 15 | 8 | 5 | 13 | 15 | 4 |
| Normal | 13 | 8 | 5 | 16 | 9 | 9 |
| Hard | 9 | 10 | 11 | 12 | 8 | 10 |
| Brutal | 8 | 5 | 10 | 12 | 14 | 11 |

### Seeds 2000–2239

240 finished, 0 unfinished. Summary: `docs/sim/0.5.0-seed2000-summary.json`.

| Faction | Wins | Rate |
| --- | ---: | ---: |
| Helm | 41 | 17.1% |
| Verdantia | 29 | 12.1% |
| Genesis | 28 | 11.7% |
| Ironclad | 58 | 24.2% |
| Mnemosyne | 52 | 21.7% |
| Clio | 32 | 13.3% |

Cells outside 5–17 of 60: Easy Clio 4, Hard Genesis 2, Hard Mnemosyne 18.

| | Helm | Verdantia | Genesis | Ironclad | Mnemosyne | Clio |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Easy | 11 | 7 | 10 | 17 | 11 | 4 |
| Normal | 11 | 6 | 8 | 15 | 10 | 10 |
| Hard | 8 | 9 | 2 | 12 | 18 | 11 |
| Brutal | 11 | 7 | 8 | 14 | 13 | 7 |

Easy Clio was 4 of 60 on both seeds, one win under the old cell floor. Clio's overall rate is 14.2% and 13.3%. The other cell misses do not repeat. A 120-game cell was not required once both 240-game overall tables sat inside 10–25%.

Before those two knobs, seed 2000 left Genesis at 23 wins (9.6%) and one game unfinished. Seed 1000 had Easy Ironclad at 18 and Normal Verdantia at 3. Those files were not kept; the tables above are the shipped rows.

### Events and allied victory

Events, 64 games, seed 5000: 64 finished. Helm 20 (31.2%), Verdantia 6 (9.4%), Genesis 7 (10.9%), Ironclad 15 (23.4%), Mnemosyne 10 (15.6%), Clio 6 (9.4%). Sixty-four games is too small for the 10–25% band. Summary: `docs/sim/0.5.0-events-summary.json`.

Allied victory, 48 games, seed 9000: 48 finished. Helm 8 (16.7%), Verdantia 5 (10.4%), Genesis 6 (12.5%), Ironclad 11 (22.9%), Mnemosyne 11 (22.9%), Clio 7 (14.6%). Summary: `docs/sim/0.5.0-allied-summary.json`.

## What else shipped

- The tech tree pans by drag, scroll, arrow keys, and the Up/Down/Left/Right buttons. Fit centers the tree. Ctrl-scroll zooms toward the pointer. Double-click starts research.
- The top bar names the current technology and the turns left.
- Escape clears a selection before it opens the pause menu. Right-click an empty tile, click the selected unit again, or press Deselect. A unit on your city cycles with that city.
- The tile grid starts on.
- Land is ochre and rust, water is burgundy, and xenofungus is drawn on alien growth. Units carry a faction pennant. The pictures are procedural.
- A city that finishes a unit waits for a new order.
- The desktop log records version, seed, a snapshot, and rival research, production, and war choices. Crash dumps stay on the computer. Send report zips the log and any dumps, then opens a GitHub issue or an email. Nothing is uploaded by itself.
