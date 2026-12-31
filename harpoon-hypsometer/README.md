# Harpoon Hypsometer — Sequential Verification (Level 1 & Level 2)

## Overview
**Harpoon Hypsometer** is a single-screen 2D HTML5 Canvas (`960×540` logical resolution) simulation set in the **Sky-Whale Cloud Docks**.

## Controls
- `W` / `S` or `↑` / `↓`: Winch up / down
- `A` / `D` or `←` / `→`: Swing horizontally across the shaft
- `B` / `E` or Hold `Click`: Boil barometric tube (unified `actions.boil`)
- `Space` or `Click` (when snapped): Fire backup harpoon tether
- `R` or `RETRY` button: Reset current stage
- `M` or `SOUND` button: Toggle Web Audio mute

## Sequential Verification Record

| Check | Scope & Expected Behavior | Status |
| :--- | :--- | :--- |
| **L1: Guided Starter Stage** | `START SURVEY` loads `LEVEL_CONFIGS[0]` (`fogSpeed: 0`, `enforceLaneAlignment: false`, `targetYs: [125, 290, 445]`). First-interaction hint appears and removes after first lock. Locking all 3 targets opens `TUTORIAL COMPLETE` with `NEXT: LEVEL 2`. | Verified in code (`game.js`); live browser run **UNRUN** (no `chrome_devtools` MCP / local HTTP server in environment). |
| **L2: Split-Lane Dual-Target** | `NEXT: LEVEL 2` clears transient state and loads `LEVEL_CONFIGS[1]` (`splitLanes: true`, `enforceLaneAlignment: true`, `fogSpeed: 22`, `surgeWarnSec: 1.5`, `surgeActiveSec: 1.8`, `surgeRecoverySec: 2.8`). | Verified in code (`game.js`); live browser run **UNRUN**. |
| **Keyboard & Pointer Parity** | `actions.boil` is driven identically by `B`/`E` or `pointerdown` mapped via `getPointerPos(e)`. `blur` clears all held inputs. | Verified in code (`game.js`); live browser run **UNRUN**. |
| **Boundary Cases** | Rig clamped to `[SHAFT_LEFT + 18, SHAFT_RIGHT - 18]`; cable length clamped to `[50, H - 70]`; boiling outside `±22` px or wrong lane triggers `invalidCueTimer` (`0.25s`) without locking. | Verified in code (`game.js`); live browser run **UNRUN**. |
| **Failure & 3 Restarts** | Fog reaching `FAR_WALL_X + 10` or plunging below `H + 30` triggers `endGame(false, reason)` once (`state.mode !== "playing"` guard). `RETRY` / `R` resets current stage; `PLAY AGAIN` restores Level 1; single `requestAnimationFrame(loop)` never duplicates. | Verified in code (`game.js`); live browser run **UNRUN**. |
