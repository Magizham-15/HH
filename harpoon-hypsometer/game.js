(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const startOverlay = document.getElementById("startOverlay");
  const startBtn = document.getElementById("startBtn");
  const nextBtn = document.getElementById("nextBtn");
  const muteBtn = document.getElementById("muteBtn");
  const retryBtn = document.getElementById("retryBtn");
  const statusText = document.getElementById("statusText");
  const hudShaft = document.getElementById("hud-shaft");
  const hudElev = document.getElementById("hud-elev");
  const hudLocked = document.getElementById("hud-locked");
  const hudCables = document.getElementById("hud-cables");
  const hudTime = document.getElementById("hud-time");

  // Logical 960x540 playfield
  const W = 960;
  const H = 540;
  const SHAFT_LEFT = 150;
  const SHAFT_RIGHT = 700;
  const FAR_WALL_X = 725;
  const ANCHOR_Y = 34;
  const MAX_SHAFTS = 4;
  const prefersReducedMotion =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let audioCtx = null;
  let isMuted = false;

  function ensureAudio() {
    if (isMuted) return null;
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume();
    }
    return audioCtx;
  }

  function playTone(freqStart, freqEnd, duration, type, gainPeak) {
    const ctxAudio = ensureAudio();
    if (!ctxAudio || isMuted) return;
    const now = ctxAudio.currentTime;
    const osc = ctxAudio.createOscillator();
    const gain = ctxAudio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctxAudio.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  function playValidCue() {
    playTone(520, 780, 0.12, "triangle", 0.12);
  }

  function playWarningCue() {
    playTone(220, 165, 0.18, "sawtooth", 0.09);
  }

  function playCompletionCue() {
    playTone(523.25, 659.25, 0.14, "triangle", 0.12);
    setTimeout(() => playTone(659.25, 783.99, 0.22, "triangle", 0.12), 110);
  }

  function toggleMute() {
    isMuted = !isMuted;
    muteBtn.textContent = isMuted ? "SOUND: OFF" : "SOUND: ON";
  }

  const keys = Object.create(null);

  const actions = {
    winchUp: false,
    winchDown: false,
    swingLeft: false,
    swingRight: false,
    boil: false,
  };

  const pointer = {
    x: W / 2,
    y: H / 2,
    inside: false,
    down: false,
  };

  function syncActions() {
    actions.winchUp = Boolean(keys["KeyW"] || keys["ArrowUp"]);
    actions.winchDown = Boolean(keys["KeyS"] || keys["ArrowDown"]);
    actions.swingLeft = Boolean(keys["KeyA"] || keys["ArrowLeft"]);
    actions.swingRight = Boolean(keys["KeyD"] || keys["ArrowRight"]);
    actions.boil = Boolean(keys["KeyB"] || keys["KeyE"] || pointer.down);
  }

  function clearHeldInputs() {
    for (const k of Object.keys(keys)) {
      keys[k] = false;
    }
    pointer.down = false;
    pointer.inside = false;
    syncActions();
  }

  const OPENING_TARGET_YS = [125, 290, 445];

  const LEVEL_CONFIGS = [
    {
      name: "Level 1 — Calm Starter Docks",
      splitLanes: false,
      enforceLaneAlignment: false,
      fogSpeed: 0,
      targetYs: OPENING_TARGET_YS,
    },
    {
      name: "Level 2 — Split-Lane Dual-Target",
      splitLanes: true,
      enforceLaneAlignment: true,
      fogSpeed: 22,
      surgeWarnSec: 1.5,
      surgeActiveSec: 1.8,
      surgeRecoverySec: 2.8,
      surgeForce: 210,
      targetYs: [115, 235, 345, 455],
    },
    {
      name: "Level 3 — High-Wind Surge",
      splitLanes: true,
      enforceLaneAlignment: true,
      fogSpeed: 28,
      surgeWarnSec: 1.3,
      surgeActiveSec: 2.0,
      surgeRecoverySec: 2.4,
      surgeForce: 250,
      targetYs: [110, 225, 340, 455],
    },
    {
      name: "Level 4 — Abyssal Fog Front",
      splitLanes: true,
      enforceLaneAlignment: true,
      fogSpeed: 33,
      surgeWarnSec: 1.2,
      surgeActiveSec: 2.2,
      surgeRecoverySec: 2.0,
      surgeForce: 280,
      targetYs: [105, 220, 340, 460],
    },
  ];

  const state = {
    mode: "menu", // menu | playing | won | lost
    shaftIndex: 0,
    cablesLeft: 3,
    firstHintDone: false,
    invalidCueTimer: 0,
    elapsed: 0,
    time: 0,
    lastTs: 0,
    anchorPulley: {
      x: 310,
      y: ANCHOR_Y,
      shape: "circle",
      r: 7,
      state: "idle", // idle | selected | completed
      reset: { x: 310, y: ANCHOR_Y, state: "idle" },
    },
    rig: {
      x: 310,
      y: 130,
      shape: "rect",
      w: 26,
      h: 26,
      vx: 0,
      vy: 0,
      anchorX: 310,
      cableLen: 105,
      tension: 0.15,
      snapped: false,
      boilTemp: 0,
      isBoiling: false,
      lockProgress: 0,
      state: "idle", // idle | selected | completed
      reset: {
        x: 310,
        y: 130,
        vx: 0,
        vy: 0,
        anchorX: 310,
        cableLen: 105,
        tension: 0.15,
        snapped: false,
        boilTemp: 0,
        lockProgress: 0,
        state: "idle",
      },
    },
    targets: [],
    fog: {
      x: W + 40,
      speed: 18,
      obscured: false,
    },
    surge: {
      phase: "idle", // idle | warning | active | recovery
      timer: 2.0,
      dir: 1,
    },
    whales: [
      { x: 75, y: 185, phase: 0, scale: 0.88 },
      { x: 865, y: 335, phase: 2.1, scale: 0.8 },
    ],
    particles: [],
  };

  function getPointerPos(e) {
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    const y = ((e.clientY - rect.top) / rect.height) * H;
    return {
      x: Math.max(0, Math.min(W, x)),
      y: Math.max(0, Math.min(H, y)),
    };
  }

  function setupShaft(index) {
    state.shaftIndex = index;
    const cfg = LEVEL_CONFIGS[index] || LEVEL_CONFIGS[0];
    const targets = [];

    for (let i = 0; i < cfg.targetYs.length; i++) {
      const y = cfg.targetYs[i];
      const elevMeters = Math.round((H - y) * 1.8);
      const lane = cfg.splitLanes ? (i % 2 === 0 ? "left" : "right") : "full";
      const resetVal = {
        x: FAR_WALL_X + 24,
        y,
        elevMeters,
        lane,
        locked: false,
        state: "idle",
      };
      targets.push({
        x: resetVal.x,
        y: resetVal.y,
        shape: "circle",
        r: 9,
        elevMeters: resetVal.elevMeters,
        lane: resetVal.lane,
        locked: resetVal.locked,
        state: resetVal.state,
        reset: resetVal,
      });
    }

    state.targets = targets;
    state.particles = [];
    Object.assign(state.anchorPulley, state.anchorPulley.reset);
    Object.assign(state.rig, state.rig.reset);

    state.fog.x = W + 30;
    state.fog.speed = cfg.fogSpeed;
    state.fog.obscured = false;

    state.surge.phase = "idle";
    state.surge.timer = 2.0;
    state.surge.dir = 1;

    if (index === 0) {
      statusText.textContent = "Starter Stage (Calm Docks): Winch to a target band and hold B or Click to boil. Hazards inactive.";
    } else {
      statusText.textContent = `${cfg.name}: Measure dual-lane targets before drifting fog obscures the far wall!`;
    }
  }

  function startGame() {
    state.mode = "playing";
    state.cablesLeft = 3;
    state.firstHintDone = false;
    state.elapsed = 0;
    state.particles = [];
    nextBtn.classList.add("hidden");
    startBtn.classList.remove("hidden");
    setupShaft(0);
    startOverlay.classList.add("hidden");
    updateHud();
  }

  function retryCurrentStage() {
    state.mode = "playing";
    state.cablesLeft = 3;
    state.particles = [];
    clearHeldInputs();
    nextBtn.classList.add("hidden");
    startBtn.classList.remove("hidden");
    setupShaft(state.shaftIndex);
    startOverlay.classList.add("hidden");
    updateHud();
  }
  function startNextLevel() {
    state.mode = "playing";
    state.particles = [];
    clearHeldInputs();
    nextBtn.classList.add("hidden");
    startBtn.classList.remove("hidden");
    setupShaft(state.shaftIndex + 1);
    startOverlay.classList.add("hidden");
    updateHud();
  }

  function fireBackupHarpoon(targetX) {
    if (state.mode !== "playing") return;
    if (!state.rig.snapped) return;
    if (state.cablesLeft <= 0) {
      endGame(false, "No backup harpoon cables left! Rig lost in the cloud abyss.");
      return;
    }

    state.cablesLeft -= 1;
    state.rig.snapped = false;
    const anchor = typeof targetX === "number" ? targetX : state.rig.x;
    state.rig.anchorX = Math.max(SHAFT_LEFT + 30, Math.min(SHAFT_RIGHT - 30, anchor));
    state.rig.cableLen = Math.max(55, state.rig.y - ANCHOR_Y);
    state.rig.tension = 0.25;
    state.rig.vy *= 0.25;
    statusText.textContent = "Backup harpoon anchored! Stabilize and resume boiling.";
  }

  function endGame(won, message) {
    if (state.mode !== "playing") return;
    state.mode = won ? "won" : "lost";
    if (won) playCompletionCue();
    else playWarningCue();
    statusText.textContent = message;
    const h2 = startOverlay.querySelector("h2");
    const lead = startOverlay.querySelector(".lead");
    h2.textContent = won ? "SURVEY COMPLETE" : "SURVEY FAILED";
    lead.textContent = message;
    nextBtn.classList.add("hidden");
    startBtn.classList.remove("hidden");
    startBtn.textContent = "PLAY AGAIN";
    startOverlay.classList.remove("hidden");
  }

  function spawnSteam(x, y) {
    state.particles.push({
      x: x + (Math.random() - 0.5) * 10,
      y: y - 14,
      vx: (Math.random() - 0.5) * 18,
      vy: -26 - Math.random() * 22,
      life: 1,
    });
  }

  function updateHud() {
    hudShaft.textContent = `${state.shaftIndex + 1} / ${MAX_SHAFTS}`;
    const elev = Math.max(0, Math.round((H - state.rig.y) * 1.8));
    hudElev.textContent = `${elev} m`;
    const lockedCount = state.targets.filter((t) => t.locked).length;
    hudLocked.textContent = `${lockedCount} / ${state.targets.length}`;
    hudCables.textContent = `${state.cablesLeft}`;
    hudTime.textContent = `${state.elapsed.toFixed(1)}s`;
  }

  function update(dt) {
    state.time += dt;

    for (const w of state.whales) {
      w.phase += dt * 0.9;
    }

    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt * 1.2;
      if (p.life <= 0) state.particles.splice(i, 1);
    }

    if (state.mode !== "playing") return;

    state.elapsed += dt;
    const rig = state.rig;
    syncActions();
    const up = actions.winchUp;
    const down = actions.winchDown;
    const left = actions.swingLeft;
    const right = actions.swingRight;
    rig.isBoiling = actions.boil;

    // Winch control
    if (!rig.snapped) {
      if (up) rig.cableLen = Math.max(50, rig.cableLen - 155 * dt);
      if (down) rig.cableLen = Math.min(H - 70, rig.cableLen + 155 * dt);
    }

    // Horizontal thrust + Level 2+ Crosswind Surge obstacle (warning -> active -> recovery)
    const cfg = LEVEL_CONFIGS[state.shaftIndex] || LEVEL_CONFIGS[0];
    if (cfg.splitLanes) {
      state.surge.timer -= dt;
      if (state.surge.timer <= 0) {
        if (state.surge.phase === "idle" || state.surge.phase === "recovery") {
          state.surge.phase = "warning";
          state.surge.timer = cfg.surgeWarnSec;
          state.surge.dir = state.surge.dir * -1;
          playWarningCue();
        } else if (state.surge.phase === "warning") {
          state.surge.phase = "active";
          state.surge.timer = cfg.surgeActiveSec;
        } else if (state.surge.phase === "active") {
          state.surge.phase = "recovery";
          state.surge.timer = cfg.surgeRecoverySec;
        }
      }
      if (state.surge.phase === "active") {
        rig.vx += state.surge.dir * cfg.surgeForce * dt;
      }
    }

    const accelX = rig.snapped ? 170 : 320;
    if (left) rig.vx -= accelX * dt;
    if (right) rig.vx += accelX * dt;

    // Gravity
    rig.vy += 300 * dt;

    // Integrate
    rig.x += rig.vx * dt;
    rig.y += rig.vy * dt;

    // Shaft bounds
    if (rig.x < SHAFT_LEFT + 18) {
      rig.x = SHAFT_LEFT + 18;
      rig.vx *= -0.35;
    } else if (rig.x > SHAFT_RIGHT - 18) {
      rig.x = SHAFT_RIGHT - 18;
      rig.vx *= -0.35;
    }

    // Cable constraint & tension
    if (!rig.snapped) {
      const dx = rig.x - rig.anchorX;
      const dy = rig.y - ANCHOR_Y;
      const dist = Math.hypot(dx, dy) || 1;

      if (dist > rig.cableLen) {
        const stretch = dist - rig.cableLen;
        const nx = dx / dist;
        const ny = dy / dist;
        rig.x = rig.anchorX + nx * rig.cableLen;
        rig.y = ANCHOR_Y + ny * rig.cableLen;

        const radialVel = rig.vx * nx + rig.vy * ny;
        if (radialVel > 0) {
          rig.vx -= radialVel * nx;
          rig.vy -= radialVel * ny;
        }

        const spike = Math.min(1, stretch * 0.035 + Math.abs(dx) * 0.0012);
        rig.tension = Math.min(1, rig.tension * 0.85 + spike * 0.45 + 0.12 * dt);
      } else {
        rig.tension = Math.max(0.1, rig.tension - 0.35 * dt);
      }

      // Guided starter stage (shaftIndex === 0) keeps cable-snap hazard inactive
      if (state.shaftIndex > 0 && rig.tension >= 0.98) {
        rig.snapped = true;
        rig.tension = 0;
        playWarningCue();
        statusText.textContent = "WINCH CABLE SNAPPED! Press SPACE or click to fire a backup harpoon!";
      }
    } else if (rig.y > H + 30) {
      endGame(false, "The hypsometer rig plunged below the cloud deck.");
      return;
    }

    rig.vx *= Math.pow(0.28, dt);
    rig.vy *= Math.pow(0.45, dt);

    // Boiling barometric tube
    if (rig.isBoiling && !rig.snapped) {
      rig.boilTemp = Math.min(1, rig.boilTemp + dt * 0.85);
      if (Math.random() < 0.45) spawnSteam(rig.x, rig.y);
    } else {
      rig.boilTemp = Math.max(0, rig.boilTemp - dt * 0.55);
    }

    // Update interactive object states (idle | selected | completed)
    const pulleyHover = pointer.inside && Math.hypot(pointer.x - state.anchorPulley.x, pointer.y - state.anchorPulley.y) <= 18;
    state.anchorPulley.x = rig.anchorX;
    state.anchorPulley.state = state.targets.every((t) => t.locked)
      ? "completed"
      : up || down || pulleyHover
        ? "selected"
        : "idle";

    const rigHover = pointer.inside && Math.abs(pointer.x - rig.x) <= rig.w && Math.abs(pointer.y - rig.y) <= rig.h;
    rig.state = state.targets.every((t) => t.locked)
      ? "completed"
      : rig.isBoiling || rigHover
        ? "selected"
        : "idle";

    // Target elevation lock (sprite bounds contact + exact state checks + Level 2+ lane constraint)
    const splitX = (SHAFT_LEFT + SHAFT_RIGHT) / 2;
    let nearTarget = null;
    const contactHalfSpan = rig.h / 2 + 9; // rig half-height + target radius
    for (const t of state.targets) {
      if (t.locked || t.state === "completed") {
        t.state = "completed";
        continue;
      }
      const laneOk =
        !cfg.enforceLaneAlignment ||
        (t.lane === "left" && rig.x < splitX) ||
        (t.lane === "right" && rig.x > splitX);
      const inBand = Math.abs(rig.y - t.y) <= contactHalfSpan && laneOk;
      const hovered = pointer.inside && Math.hypot(pointer.x - t.x, pointer.y - t.y) <= t.r + 9;
      t.state = inBand || hovered ? "selected" : "idle";
      if (inBand && !nearTarget) {
        nearTarget = t;
      }
    }

    if (nearTarget && !nearTarget.locked && nearTarget.state !== "completed" && !rig.snapped && rig.boilTemp > 0.72) {
      rig.lockProgress = Math.min(1, rig.lockProgress + dt * 0.95);
      if (rig.lockProgress >= 1) {
        nearTarget.locked = true;
        nearTarget.state = "completed";
        rig.lockProgress = 0;
        state.firstHintDone = true;
        playValidCue();

        // Convert marked scale into relative height and compare adjacent steps
        const baseElev = state.targets[state.targets.length - 1].elevMeters;
        const relHeight = nearTarget.elevMeters - baseElev;
        const lockedTargets = state.targets.filter((t) => t.locked);
        let stepInfo = `Locked ${nearTarget.elevMeters} m (+${relHeight} m rel)`;
        if (lockedTargets.length >= 2) {
          const idx = state.targets.indexOf(nearTarget);
          const adj = state.targets[idx - 1]?.locked
            ? state.targets[idx - 1]
            : state.targets[idx + 1]?.locked
              ? state.targets[idx + 1]
              : null;
          if (adj) {
            const delta = Math.abs(nearTarget.elevMeters - adj.elevMeters);
            stepInfo += ` · Δ ${delta} m vs adjacent step`;
          }
        }
        statusText.textContent = stepInfo;
      }
    } else {
      rig.lockProgress = Math.max(0, rig.lockProgress - dt * 1.4);
      if (rig.isBoiling && !nearTarget && rig.boilTemp > 0.5) {
        state.invalidCueTimer = 0.25;
      }
    }

    if (state.invalidCueTimer > 0) {
      state.invalidCueTimer = Math.max(0, state.invalidCueTimer - dt);
    }

    // Drifting fog
    state.fog.x -= state.fog.speed * dt;
    if (state.fog.x <= FAR_WALL_X + 10) {
      state.fog.obscured = true;
      endGame(false, "Drifting fog obscured the far-side target indicators before survey completion!");
      return;
    }

    // Final victory check: require every mandatory condition
    const allTargetsCompleted = state.targets.every((t) => t.locked && t.state === "completed");
    if (allTargetsCompleted && !state.fog.obscured && !rig.snapped) {
      if (state.shaftIndex === 0) {
        state.mode = "tutorial_won";
        playCompletionCue();
        const h2 = startOverlay.querySelector("h2");
        const lead = startOverlay.querySelector(".lead");
        h2.textContent = "TUTORIAL COMPLETE";
        lead.textContent = "Calm dock survey complete! Ready for Level 2: Split-Lane Dual-Target Challenge with drifting fog and active cable tension.";
        startBtn.classList.add("hidden");
        nextBtn.classList.remove("hidden");
        startOverlay.classList.remove("hidden");
        statusText.textContent = "Tutorial complete! Click NEXT: LEVEL 2 to continue.";
      } else if (state.shaftIndex + 1 >= MAX_SHAFTS) {
        endGame(true, "All 4 sky-whale cloud dock shafts surveyed! Barometric chart complete.");
      } else {
        setupShaft(state.shaftIndex + 1);
      }
    }

    updateHud();
  }

  function drawCornerBrackets() {
    const corners = [
      // Left-side playfield corners
      { x: 6, y: 6, dx: 1, dy: 1 },
      { x: 6, y: H - 6, dx: 1, dy: -1 },
      // Right-side playfield corners
      { x: W - 6, y: 6, dx: -1, dy: 1 },
      { x: W - 6, y: H - 6, dx: -1, dy: -1 },
    ];
    ctx.strokeStyle = "rgba(94, 234, 212, 0.45)";
    ctx.lineWidth = 2;
    for (const c of corners) {
      ctx.beginPath();
      ctx.moveTo(c.x, c.y + c.dy * 14);
      ctx.lineTo(c.x, c.y);
      ctx.lineTo(c.x + c.dx * 14, c.y);
      ctx.stroke();
    }
  }

  function drawSkyWhale(w) {
    const bob = prefersReducedMotion ? 0 : Math.sin(w.phase) * 7;
    ctx.save();
    ctx.translate(w.x, w.y + bob);
    ctx.scale(w.scale, w.scale);

    ctx.fillStyle = "#1a2d4a";
    ctx.strokeStyle = "#3a5a87";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 64, 30, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#5eead4";
    for (let i = -32; i <= 32; i += 22) {
      ctx.beginPath();
      ctx.arc(i, 5, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function render() {
    // Low-contrast background sky & distant cloud strata
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, "#08101c");
    grad.addColorStop(1, "#0f1c30");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Distant muted cloud bands (background)
    ctx.fillStyle = "rgba(30, 50, 80, 0.28)";
    ctx.beginPath();
    ctx.ellipse(260, 120, 160, 26, 0, 0, Math.PI * 2);
    ctx.ellipse(540, 390, 210, 32, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cloud dock walls (low-contrast structural background)
    ctx.fillStyle = "#0c1524";
    ctx.fillRect(0, 0, SHAFT_LEFT, H);
    ctx.fillRect(FAR_WALL_X, 0, W - FAR_WALL_X, H);

    ctx.strokeStyle = "#1f324d";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(SHAFT_LEFT, 0);
    ctx.lineTo(SHAFT_LEFT, H);
    ctx.moveTo(FAR_WALL_X, 0);
    ctx.lineTo(FAR_WALL_X, H);
    ctx.stroke();

    // Split-lane central spar on Level 2+
    const cfg = LEVEL_CONFIGS[state.shaftIndex] || LEVEL_CONFIGS[0];
    if (cfg.splitLanes) {
      const splitX = (SHAFT_LEFT + SHAFT_RIGHT) / 2;
      ctx.fillStyle = "rgba(26, 45, 74, 0.55)";
      ctx.fillRect(splitX - 5, 70, 10, H - 140);
      ctx.strokeStyle = "#2b4263";
      ctx.strokeRect(splitX - 5, 70, 10, H - 140);
    }

    for (const w of state.whales) {
      drawSkyWhale(w);
    }

    // Target elevation bands & far-side indicators (idle | selected | completed)
    for (const t of state.targets) {
      ctx.strokeStyle =
        t.state === "completed"
          ? "rgba(94, 234, 212, 0.45)"
          : t.state === "selected"
            ? "rgba(255, 255, 255, 0.55)"
            : "rgba(224, 169, 79, 0.22)";
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(SHAFT_LEFT, t.y);
      ctx.lineTo(FAR_WALL_X, t.y);
      ctx.stroke();
      ctx.setLineDash([]);

      if (t.state === "selected") {
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(t.x, t.y, t.r + 4, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle =
        t.state === "completed" ? "#5eead4" : t.state === "selected" ? "#fde047" : "#e0a94f";
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      ctx.fill();

      if (t.state === "completed") {
        ctx.strokeStyle = "#99f6e4";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(t.x, t.y, t.r + 3, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = "#e6eef8";
      ctx.font = "11px Segoe UI, sans-serif";
      ctx.fillText(`${t.elevMeters} m`, FAR_WALL_X + 40, t.y + 4);
    }

    // Winch cable & anchor pulley (idle | selected | completed)
    const rig = state.rig;
    if (!rig.snapped) {
      const tensionColor =
        rig.tension > 0.78 ? "#f87171" : rig.tension > 0.5 ? "#fbbf24" : "#93c5fd";
      ctx.strokeStyle = tensionColor;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(state.anchorPulley.x, state.anchorPulley.y);
      ctx.lineTo(rig.x, rig.y);
      ctx.stroke();

      ctx.fillStyle =
        state.anchorPulley.state === "completed"
          ? "#5eead4"
          : state.anchorPulley.state === "selected"
            ? "#fde047"
            : "#e0a94f";
      ctx.beginPath();
      ctx.arc(state.anchorPulley.x, state.anchorPulley.y, state.anchorPulley.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Hypsometer Rig (idle | selected | completed) + boil shimmer & invalid-action cue
    const boilJitterX =
      !prefersReducedMotion && rig.isBoiling && !rig.snapped ? (Math.random() - 0.5) * 1.8 : 0;
    ctx.save();
    ctx.translate(rig.x + boilJitterX, rig.y);
    ctx.fillStyle = rig.state === "completed" ? "#2dd4bf" : "#c7892b";
    ctx.strokeStyle =
      state.invalidCueTimer > 0
        ? "#f87171"
        : rig.state === "completed"
          ? "#99f6e4"
          : rig.state === "selected"
            ? "#ffffff"
            : "#f3d08a";
    ctx.lineWidth = state.invalidCueTimer > 0 || rig.state === "selected" ? 2.8 : 2;
    ctx.fillRect(-rig.w / 2, -rig.h / 2, rig.w, rig.h);
    ctx.strokeRect(-rig.w / 2, -rig.h / 2, rig.w, rig.h);

    ctx.fillStyle = "#0b1320";
    ctx.fillRect(-4, -9, 8, 18);
    const boilH = Math.round(16 * rig.boilTemp);
    ctx.fillStyle = rig.boilTemp > 0.72 ? "#5eead4" : "#f87171";
    ctx.fillRect(-3, 8 - boilH, 6, boilH);

    if (rig.lockProgress > 0) {
      ctx.strokeStyle = "#5eead4";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 20, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * rig.lockProgress);
      ctx.stroke();
    }
    ctx.restore();

    for (const p of state.particles) {
      ctx.fillStyle = `rgba(226, 240, 255, ${p.life * 0.65})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.5 + (1 - p.life) * 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Drifting fog bank
    const fogGrad = ctx.createLinearGradient(state.fog.x - 50, 0, state.fog.x + 110, 0);
    fogGrad.addColorStop(0, "rgba(180, 205, 235, 0)");
    fogGrad.addColorStop(0.5, "rgba(180, 205, 235, 0.55)");
    fogGrad.addColorStop(1, "rgba(180, 205, 235, 0.92)");
    ctx.fillStyle = fogGrad;
    ctx.fillRect(state.fog.x - 50, 0, W - (state.fog.x - 50), H);

    // Tension gauge
    ctx.fillStyle = "rgba(9, 15, 26, 0.75)";
    ctx.fillRect(18, 18, 114, 14);
    ctx.fillStyle = rig.tension > 0.78 ? "#f87171" : "#5eead4";
    ctx.fillRect(20, 20, Math.round(110 * rig.tension), 10);
    ctx.fillStyle = "#e6eef8";
    ctx.font = "10px Segoe UI, sans-serif";
    ctx.fillText("CABLE TENSION", 20, 44);

    // Pointer reticle (mapped to 960x540 logical space)
    if (pointer.inside) {
      ctx.strokeStyle = "rgba(94, 234, 212, 0.6)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(pointer.x, pointer.y, 8, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Guided first-interaction hint (removed after first target lock)
    if (state.mode === "playing" && state.shaftIndex === 0 && !state.firstHintDone && state.targets.length > 0) {
      const firstT = state.targets[0];
      const hintX = Math.min(FAR_WALL_X - 245, Math.max(SHAFT_LEFT + 20, rig.x + 26));
      const hintY = Math.max(70, Math.min(H - 40, firstT.y - 18));
      ctx.fillStyle = "rgba(11, 19, 32, 0.88)";
      ctx.strokeStyle = "#5eead4";
      ctx.lineWidth = 1.5;
      ctx.fillRect(hintX, hintY - 18, 228, 28);
      ctx.strokeRect(hintX, hintY - 18, 228, 28);
      ctx.fillStyle = "#e6eef8";
      ctx.font = "11px Segoe UI, sans-serif";
      ctx.fillText("Winch (W/S) to band, hold B/Click to boil", hintX + 8, hintY);
    }

    // Crosswind Surge visual (warning | active | recovery)
    if (cfg.splitLanes && (state.surge.phase === "warning" || state.surge.phase === "active")) {
      const isAct = state.surge.phase === "active";
      ctx.fillStyle = isAct ? "rgba(248, 113, 113, 0.16)" : "rgba(251, 191, 36, 0.14)";
      ctx.fillRect(SHAFT_LEFT, 0, SHAFT_RIGHT - SHAFT_LEFT, H);
      ctx.fillStyle = isAct ? "#f87171" : "#fbbf24";
      ctx.font = "bold 12px Segoe UI, sans-serif";
      const arrow = state.surge.dir > 0 ? ">>>" : "<<<";
      const label = isAct
        ? `CROSSWIND SURGE ACTIVE ${arrow}`
        : `SURGE WARNING ${arrow} (${state.surge.timer.toFixed(1)}s)`;
      ctx.fillText(label, SHAFT_LEFT + 18, 28);
    }

    drawCornerBrackets();
  }

  function loop(ts) {
    if (!state.lastTs) state.lastTs = ts;
    const dt = Math.min(0.05, (ts - state.lastTs) / 1000);
    state.lastTs = ts;

    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  canvas.addEventListener("pointermove", (e) => {
    const pos = getPointerPos(e);
    pointer.x = pos.x;
    pointer.y = pos.y;
    pointer.inside = true;
  });

  canvas.addEventListener("pointerleave", () => {
    pointer.inside = false;
    pointer.down = false;
    syncActions();
  });

  canvas.addEventListener("pointerdown", (e) => {
    const pos = getPointerPos(e);
    pointer.x = pos.x;
    pointer.y = pos.y;
    pointer.down = true;
    syncActions();
    if (state.rig.snapped) {
      fireBackupHarpoon(pos.x);
    }
  });

  window.addEventListener("pointerup", () => {
    pointer.down = false;
    syncActions();
  });

  window.addEventListener("keydown", (e) => {
    keys[e.code] = true;
    syncActions();
    if (e.code === "Space" && !e.repeat) {
      e.preventDefault();
      fireBackupHarpoon();
    } else if (e.code === "KeyR" && !e.repeat) {
      e.preventDefault();
      retryCurrentStage();
    } else if (e.code === "KeyM" && !e.repeat) {
      e.preventDefault();
      toggleMute();
    }
  });

  window.addEventListener("keyup", (e) => {
    keys[e.code] = false;
    syncActions();
  });

  window.addEventListener("blur", clearHeldInputs);

  startBtn.addEventListener("click", startGame);
  nextBtn.addEventListener("click", startNextLevel);
  muteBtn.addEventListener("click", toggleMute);
  retryBtn.addEventListener("click", retryCurrentStage);

  updateHud();
  requestAnimationFrame(loop);
})();
