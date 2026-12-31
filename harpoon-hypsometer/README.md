# Harpoon Hypsometer — Level 1 Playthrough & Verification

## Overview
**Harpoon Hypsometer** is a single-screen 2D HTML5 Canvas simulation set in the **Sky-Whale Cloud Docks**. Level 1 is a guided, untimed starter stage where the player practices winching a barometric hypsometer rig across a calm vertical shaft, boiling the tube at each target elevation band, and locking all 3 steps.

## Controls
- `W` / `S` or `↑` / `↓`: Winch up / down
- `A` / `D` or `←` / `→`: Swing horizontally across the shaft
- `B` / `E` or Hold `Click`: Boil barometric tube
- `Space` or `Click` (when snapped): Fire backup harpoon tether
- `R` or `RETRY` button: Clean reset to opening arrangement

## Level 1 Playthrough Record

| Step | Input | Observed Result |
| :--- | :--- | :--- |
| **1. Fresh Load & Start** | Open `index.html`, click `START SURVEY` | Overlay hides; rig spawns at `(310, 130)` on `105` px cable; `SHAFT 1 / 4`, `LOCKED 0 / 3`, `TIME 0.0s`; first-interaction hint `"Winch (W/S) to band, hold B/Click to boil"` appears near the first target band (`y = 125`). |
| **2. Incorrect Action (Near Miss / Outside Band)** | Hold `B` or `Click` while rig is outside `±22` px of any target band | `boilTemp` rises and steam particles emit, but `nearTarget` is `null`, `lockProgress` stays `0`, and `LOCKED` remains `0 / 3`. |
| **3. First Hint & Lock** | Winch (`W`/`S`) into the first target band (`y = 125`) and hold `B` or `Click` | Target indicator highlights (`selected`), cyan lock ring fills, target turns cyan (`completed`), `LOCKED` increments to `1 / 3`, first-interaction hint is removed (`firstHintDone = true`), and status shows relative height. |
| **4. Restart (`R` / `RETRY`)** | Press `R` or click `RETRY` | `startGame()` resets `elapsed = 0`, `cablesLeft = 3`, `firstHintDone = false`, `rig` to `(310, 130)`, and all 3 targets to `idle` at `[125, 290, 445]`. |
| **5. Complete Winning Sequence** | Winch to all 3 target bands (`y = 125, 290, 445`) and hold `B` or `Click` at each | All 3 targets lock (`LOCKED 3 / 3`), adjacent step deltas display in `#statusText`, and Level 1 completes cleanly, advancing to Shaft 2 (where drifting fog and cable-snap hazards activate). |
