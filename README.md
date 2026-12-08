# FLOODLIGHT DERBY

A 4-a-side arcade-tactical night soccer game for the make.fun bounty
"Make the best soccer game" (best-soccer-game-20261207-1600).

Two original night-league clubs — **AZURE VOLTA** (electric cyan) and
**CRIMSON SPURS** (crimson & gold) — meet in the Night Cup quarter-final
under the floodlights.

## Play it

```sh
node serve.ts   # serves game/ at http://localhost:8080
```

Open http://localhost:8080 in a desktop browser and press **Enter**.

## Controls

| Action | Keys |
| --- | --- |
| Move | WASD / Arrow keys |
| Sprint | Shift (drains stamina ring) |
| Ground pass | J / Left click (aim with mouse) |
| Lofted through pass | K |
| Shoot | Hold L / Right click to charge, release to strike |
| Tackle / press | Space |
| Switch player | Q |

## Layout

Everything the game needs lives in `game/` as plain static files
(HTML/CSS/JS ES modules, no build step, no network requests, no
external assets — art, crowd and audio are all procedural canvas and
Web Audio). `main.ts` copies `game/` and `screenshots/` to `/output`
and writes the dossier the judge reads.