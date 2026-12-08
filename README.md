# Floodlight Derby

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/haffezecha99/makefun-soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/haffezecha99/makefun-soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

A 5-a-side (keeper + 4 outfielders) night-stadium arcade-tactical soccer game built for the [make.fun](https://make.fun/bounty/best-soccer-game-20261207-1600) bounty **"Make the best soccer game"** (`best-soccer-game-20261207-1600`).

Two original night-league clubs — **AZURE VOLTA** (Electric Cyan & Neon Mint) and **CRIMSON SPURS** (Crimson & Gold) — clash in the Night Cup Quarter-Final under volumetric stadium floodlights, featuring 4 selectable CPU difficulty levels (**Easy**, **Medium**, **Hard**, **Professional**).

## Run it

```sh
node serve.ts   # serves game/ at http://localhost:8080
```

Open `http://localhost:8080` in a desktop browser, pick your difficulty (**1–4** or click), and **Click Kick Off** or press **Enter** to start.

## Controls

| Action | Keys / Mouse |
| --- | --- |
| **Move & Aim Direction** | `WASD` or `Arrow Keys` |
| **Sprint** | Hold `Shift` (drains stamina ring) |
| **Ground Pass** *(auto-switches to locked receiver)* | `Left-Click`, `E`, `J`, or `X` |
| **Lofted Through-Ball** *(leads runner into space)* | `Middle-Click`, `R`, `K`, or `C` |
| **Power Shot** *(on-ball)* | Hold & release `Right-Click`, `Space`, `F`, `L`, or `Z` |
| **Sliding Tackle Lunge** *(defending)* | Tap `Right-Click`, `Space`, `F`, `L`, or `Z` |
| **Switch Player** | `Q` or `Tab` |

## Build & Verify Dossier

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Everything the game needs lives in `game/` as plain static ES modules (zero build step, zero external assets, zero network requests — Retina 2.5-D stadium graphics, club crests, animated players, four-sided crowd stands and Web Audio are 100% procedural).

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
