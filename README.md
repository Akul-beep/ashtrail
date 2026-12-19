# Ashtrail

A 75-second dragon arcade game for the AI club stall. Fly an ink-and-ember dragon through a burning canyon, breathe fire at lantern-wards and ash-wraiths, collect ember coins, and chain kills for up to a x5 multiplier.

Everything is drawn in code on a single canvas: the dragon, enemies, coins, parallax canyon, HUD and menus. No image assets.

## Run locally

```bash
npm install
npm run dev
```

Dev server: **http://127.0.0.1:4729**

```bash
npm run build
npm run preview
```

## How to play

| | Mouse / laptop | Touch | Keyboard |
|---|---|---|---|
| Fly | Move the mouse | Drag your finger | WASD / arrows |
| Breathe fire | Hold click (aims at cursor) | Keep touching (auto-aims) | Hold Space |
| Mute | Speaker icon | Speaker icon | M |
| Pause | Pause icon | Pause icon | P / Esc |
| How to play | Pause menu or end screen | Pause menu or end screen | H |

The briefing stays on screen until the player presses **Take Flight** (or Enter). It can be reopened any time from the pause menu during a run, or from the end screen.

- Stall goal: **200 coins**. The HUD tracks coins against 200.
- Hold fire and the dragon builds a **heavy breath** that punches through several targets.
- **Lantern-ward** +150, one hit, drops 4 coins
- **Ash-wraith** +100, two hits, sometimes drops a coin. Slip past one closely and it drops a coin. Costs a life on contact and 50 points if it escapes
- **Ash brute** +600, shows up about every 18 seconds after the 34-second mark, drops 6 coins
- **Ember coin** +25 each, pulled in when you fly close. Coin lines swap high and low. A coin tide rolls in about every 22 seconds.
- A player who flies the coin lines and bursts lanterns can clear 200. Wandering usually will not.

The high score is saved in the browser.

## Code map

- `src/game/AshtrailGame.ts` — game loop, spawning, scoring, screens and HUD
- `src/game/art.ts` — dragon, enemies, coins, fireballs, icons
- `src/game/background.ts` — tiling parallax canyon, sun, ash and embers
- `src/game/ui.ts` — logo, panels, buttons, text
- `src/game/audio.ts` — synthesized sound effects (Web Audio, no files)
