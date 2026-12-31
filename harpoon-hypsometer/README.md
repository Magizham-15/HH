# Harpoon Hypsometer — Static Release

## Playable Objective
Coordinate winch-tether hypsometer actions to measure elevation steps across vertical shafts in the **Sky-Whale Cloud Docks** before drifting fog obscures the target indicators on the far side.

## Static Release Files (Relative Paths)
- `index.html` — Single-screen `960×540` HTML5 Canvas, HUD, start/completion overlay, and controls bar (`href="style.css"`, `src="game.js"`).
- `style.css` — Responsive viewport-fitting layout with no debug overlays.
- `game.js` — Vanilla JS simulation with custom state variables, sprite-bounds collisions (`rig.h / 2 + 9`), unified keyboard/pointer actions, Web Audio cues, and a single `requestAnimationFrame(loop)`.

## Controls
- `W` / `S` or `↑` / `↓`: Winch up / down
- `A` / `D` or `←` / `→`: Swing horizontally across the shaft
- `B` / `E` or Hold `Click`: Boil barometric tube
- `Space` or `Click` (when snapped): Fire backup harpoon tether
- `R` or `RETRY`: Reset current stage
- `M` or `SOUND`: Toggle mute

## Winning Steps
1. **Level 1 (Guided Starter Stage)**: Winch to each of the 3 target elevation bands (`125`, `290`, `445`) and hold `B` or `Click` until the cyan lock ring completes. Click **NEXT: LEVEL 2**.
2. **Level 2 (Split-Lane Dual-Target)**: Swing (`A`/`D`) into the matching left/right lane for each of the 4 targets, brace during **Crosswind Surge** warnings, fire a backup harpoon (`Space`/`Click`) if tension snaps the cable, and lock all targets before drifting fog reaches the far wall.

## AI Assistance & Team Changes
- Built iteratively with AI assistance: initial `960×540` canvas & physics, contrast-separated sky-whale dock scene, unified keyboard/pointer input + blur cleanup, Level 1 tutorial & Level 2 split-lane surge challenge, Web Audio cues + mute, and static release cleanup.

## Open Issues
- Live browser execution and DevTools console inspection remain **UNRUN** in this environment because `chrome_devtools` MCP and `python`/`npx` are not available. Open `index.html` locally in a browser to verify console output.
