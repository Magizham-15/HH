(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const startOverlay = document.getElementById("startOverlay");
  const startBtn = document.getElementById("startBtn");
  const statusText = document.getElementById("statusText");
  const hudShaft = document.getElementById("hud-shaft");
  const hudElev = document.getElementById("hud-elev");
  const hudLocked = document.getElementById("hud-locked");
  const hudCables = document.getElementById("hud-cables");

  const W = canvas.width;
  const H = canvas.height;
  const SHAFT_LEFT = 170;
  const SHAFT_RIGHT = 820;
  const FAR_WALL_X = 850;
  const ANCHOR_Y = 38;
  const MAX_SHAFTS = 4;

  const keys = Object.create(null);

  const state = {
    mode: "menu", // menu | playing | won | lost
    shaftIndex: 0,
    cablesLeft: 3,
    time: 0,
    lastTs: 0,
    rig: {
      x: 360,
      y: 160,
      vx: 0,
      vy: 0,
      anchorX: 360,
      cableLen: 140,
      tension: 0, // 0..1
      snapped: false,
      boilTemp: 0, // 0..1
      isBoiling: false,
      lockProgress: 0,
    },
    targets: [],
    fog: {
      x: W + 60,
      speed: 22,
      obscured: false,
    },
    whales: [
      { x: 95, y: 210, phase: 0, scale: 1 },
      { x: 1005, y: 380, phase: 2.1, scale: 0.9 },
    ],
    particles: [],
  };

  function setupShaft(index) {
    state.shaftIndex = index;
    const count = 3;
    const targets = [];
    const minY = 120;
    const maxY = H - 90;
    const step = (maxY - minY) / (count - 1);

    for (let i = 0; i < count; i++) {
      const jitter = (Math.random() - 0.5) * 38;
      const y = Math.round(minY + i * step + jitter);
      const elevMeters = Math.round((H - y) * 1.8);
      targets.push({
        y,
        elevMeters,
        locked: false,
        pulse: Math.random() * Math.PI * 2,
      });
    }

    state.targets = targets;
    state.rig.x = 340;
    state.rig.y = 140;
    state.rig.vx = 0;
    state.rig.vy = 0;
    state.rig.anchorX = 340;
    state.rig.cableLen = 120;
    state.rig.tension = 0.15;
    state.rig.snapped = false;
    state.rig.boilTemp = 0;
    state.rig.lockProgress = 0;

    state.fog.x = W + 40;
    state.fog.speed = 18 + index * 6;
    state.fog.obscured = false;

    statusText.textContent = `Shaft ${index + 1}: Boil barometric tube (B) at each target elevation before fog reaches the far wall!`;
  }

  function startGame() {
    state.mode = "playing";
    state.cablesLeft = 3;
    state.particles = [];
    setupShaft(0);
    startOverlay.classList.add("hidden");
    updateHud();
  }

  function fireBackupHarpoon() {
    if (state.mode !== "playing") return;
    if (!state.rig.snapped) return;
    if (state.cablesLeft <= 0) {
      endGame(false, "No backup harpoon cables left! Rig lost in the cloud abyss.");
      return;
    }

    state.cablesLeft -= 1;
    state.rig.snapped = false;
    state.rig.anchorX = Math.max(SHAFT_LEFT + 40, Math.min(SHAFT_RIGHT - 40, state.rig.x));
    state.rig.cableLen = Math.max(60, state.rig.y - ANCHOR_Y);
    state.rig.tension = 0.25;
    state.rig.vy *= 0.25;
    statusText.textContent = "Backup harpoon anchored! Stabilize and resume boiling.";
  }

  function endGame(won, message) {
    state.mode = won ? "won" : "lost";
    statusText.textContent = message;
    const h2 = startOverlay.querySelector("h2");
    const lead = startOverlay.querySelector(".lead");
    h2.textContent = won ? "SURVEY COMPLETE" : "SURVEY FAILED";
    lead.textContent = message;
    startBtn.textContent = "RESTART SURVEY";
    startOverlay.classList.remove("hidden");
  }

  function spawnSteam(x, y) {
    state.particles.push({
      x: x + (Math.random() - 0.5) * 10,
      y: y - 14,
      vx: (Math.random() - 0.5) * 18,
      vy: -28 - Math.random() * 24,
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

    const rig = state.rig;
    const up = keys["KeyW"] || keys["ArrowUp"];
    const down = keys["KeyS"] || keys["ArrowDown"];
    const left = keys["KeyA"] || keys["ArrowLeft"];
    const right = keys["KeyD"] || keys["ArrowRight"];
    rig.isBoiling = Boolean(keys["KeyB"] || keys["KeyE"]);

    // Winch control
    if (!rig.snapped) {
      if (up) rig.cableLen = Math.max(55, rig.cableLen - 165 * dt);
      if (down) rig.cableLen = Math.min(H - 80, rig.cableLen + 165 * dt);
    }

    // Horizontal thrust
    const accelX = rig.snapped ? 180 : 340;
    if (left) rig.vx -= accelX * dt;
    if (right) rig.vx += accelX * dt;

    // Gravity
    rig.vy += 320 * dt;

    // Integrate
    rig.x += rig.vx * dt;
    rig.y += rig.vy * dt;

    // Shaft bounds
    if (rig.x < SHAFT_LEFT + 20) {
      rig.x = SHAFT_LEFT + 20;
      rig.vx *= -0.35;
    } else if (rig.x > SHAFT_RIGHT - 20) {
      rig.x = SHAFT_RIGHT - 20;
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

        // Remove outward radial velocity
        const radialVel = rig.vx * nx + rig.vy * ny;
        if (radialVel > 0) {
          rig.vx -= radialVel * nx;
          rig.vy -= radialVel * ny;
        }

        // Tension spikes from stretch + lateral swing
        const spike = Math.min(1, stretch * 0.035 + Math.abs(dx) * 0.0012);
        rig.tension = Math.min(1, rig.tension * 0.85 + spike * 0.45 + 0.12 * dt);
      } else {
        rig.tension = Math.max(0.1, rig.tension - 0.35 * dt);
      }

      // Snap check
      if (rig.tension >= 0.98) {
        rig.snapped = true;
        rig.tension = 0;
        statusText.textContent = "WINCH CABLE SNAPPED! Press SPACE to fire a backup harpoon!";
      }
    } else {
      if (rig.y > H + 30) {
        endGame(false, "The hypsometer rig plunged below the cloud deck.");
        return;
      }
    }

    // Damping
    rig.vx *= Math.pow(0.28, dt);
    rig.vy *= Math.pow(0.45, dt);

    // Boiling barometric tube
    if (rig.isBoiling && !rig.snapped) {
      rig.boilTemp = Math.min(1, rig.boilTemp + dt * 0.85);
      if (Math.random() < 0.45) spawnSteam(rig.x, rig.y);
    } else {
      rig.boilTemp = Math.max(0, rig.boilTemp - dt * 0.55);
    }

    // Check target elevation lock
    let nearTarget = null;
    for (const t of state.targets) {
      if (!t.locked && Math.abs(rig.y - t.y) < 26) {
        nearTarget = t;
        break;
      }
    }

    if (nearTarget && rig.boilTemp > 0.72) {
      rig.lockProgress = Math.min(1, rig.lockProgress + dt * 0.95);
      if (rig.lockProgress >= 1) {
        nearTarget.locked = true;
        rig.lockProgress = 0;
        statusText.textContent = `Locked ${nearTarget.elevMeters} m!`;
      }
    } else {
      rig.lockProgress = Math.max(0, rig.lockProgress - dt * 1.4);
    }

    // Drifting fog
    state.fog.x -= state.fog.speed * dt;
    if (state.fog.x <= FAR_WALL_X + 12) {
      state.fog.obscured = true;
      endGame(false, "Drifting fog obscured the far-side target indicators before survey completion!");
      return;
    }

    // Check shaft completion
    if (state.targets.every((t) => t.locked)) {
      if (state.shaftIndex + 1 >= MAX_SHAFTS) {
        endGame(true, "All 4 sky-whale cloud dock shafts surveyed! Barometric chart complete.");
      } else {
        setupShaft(state.shaftIndex + 1);
      }
    }

    updateHud();
  }

  function drawSkyWhale(w) {
    const bob = Math.sin(w.phase) * 8;
    ctx.save();
    ctx.translate(w.x, w.y + bob);
    ctx.scale(w.scale, w.scale);

    ctx.fillStyle = "#1a2d4a";
    ctx.strokeStyle = "#3a5a87";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 72, 34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Bioluminescent dock lamps
    ctx.fillStyle = "#5eead4";
    for (let i = -36; i <= 36; i += 24) {
      ctx.beginPath();
      ctx.arc(i, 6, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function render() {
    // Sky gradient
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, "#0b1628");
    grad.addColorStop(1, "#162947");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Cloud dock walls
    ctx.fillStyle = "#101b2e";
    ctx.fillRect(0, 0, SHAFT_LEFT, H);
    ctx.fillRect(FAR_WALL_X, 0, W - FAR_WALL_X, H);

    ctx.strokeStyle = "#2b4263";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(SHAFT_LEFT, 0);
    ctx.lineTo(SHAFT_LEFT, H);
    ctx.moveTo(FAR_WALL_X, 0);
    ctx.lineTo(FAR_WALL_X, H);
    ctx.stroke();

    // Sky-whales moored on docks
    for (const w of state.whales) {
      drawSkyWhale(w);
    }

    // Target elevation bands & far-side indicators
    for (const t of state.targets) {
      ctx.strokeStyle = t.locked ? "rgba(94, 234, 212, 0.35)" : "rgba(224, 169, 79, 0.22)";
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(SHAFT_LEFT, t.y);
      ctx.lineTo(FAR_WALL_X, t.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Far-side indicator
      ctx.fillStyle = t.locked ? "#5eead4" : "#e0a94f";
      ctx.beginPath();
      ctx.arc(FAR_WALL_X + 26, t.y, 9, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#e6eef8";
      ctx.font = "12px Segoe UI, sans-serif";
      ctx.fillText(`${t.elevMeters} m`, FAR_WALL_X + 44, t.y + 4);
    }

    // Winch cable
    const rig = state.rig;
    if (!rig.snapped) {
      const tensionColor =
        rig.tension > 0.78 ? "#f87171" : rig.tension > 0.5 ? "#fbbf24" : "#93c5fd";
      ctx.strokeStyle = tensionColor;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(rig.anchorX, ANCHOR_Y);
      ctx.lineTo(rig.x, rig.y);
      ctx.stroke();

      // Anchor pulley
      ctx.fillStyle = "#e0a94f";
      ctx.beginPath();
      ctx.arc(rig.anchorX, ANCHOR_Y, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Hypsometer Rig
    ctx.save();
    ctx.translate(rig.x, rig.y);
    ctx.fillStyle = "#c7892b";
    ctx.strokeStyle = "#f3d08a";
    ctx.lineWidth = 2;
    ctx.fillRect(-14, -14, 28, 28);
    ctx.strokeRect(-14, -14, 28, 28);

    // Barometric tube
    ctx.fillStyle = "#0b1320";
    ctx.fillRect(-4, -10, 8, 20);
    const boilH = Math.round(18 * rig.boilTemp);
    ctx.fillStyle = rig.boilTemp > 0.72 ? "#5eead4" : "#f87171";
    ctx.fillRect(-3, 9 - boilH, 6, boilH);

    // Lock progress ring
    if (rig.lockProgress > 0) {
      ctx.strokeStyle = "#5eead4";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 22, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * rig.lockProgress);
      ctx.stroke();
    }
    ctx.restore();

    // Steam particles
    for (const p of state.particles) {
      ctx.fillStyle = `rgba(226, 240, 255, ${p.life * 0.65})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4 + (1 - p.life) * 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Drifting fog bank
    const fogGrad = ctx.createLinearGradient(state.fog.x - 60, 0, state.fog.x + 120, 0);
    fogGrad.addColorStop(0, "rgba(180, 205, 235, 0)");
    fogGrad.addColorStop(0.5, "rgba(180, 205, 235, 0.55)");
    fogGrad.addColorStop(1, "rgba(180, 205, 235, 0.92)");
    ctx.fillStyle = fogGrad;
    ctx.fillRect(state.fog.x - 60, 0, W - (state.fog.x - 60), H);

    // Tension gauge
    ctx.fillStyle = "rgba(9, 15, 26, 0.75)";
    ctx.fillRect(20, 20, 128, 16);
    ctx.fillStyle = rig.tension > 0.78 ? "#f87171" : "#5eead4";
    ctx.fillRect(22, 22, Math.round(124 * rig.tension), 12);
    ctx.fillStyle = "#e6eef8";
    ctx.font = "11px Segoe UI, sans-serif";
    ctx.fillText("CABLE TENSION", 22, 50);
  }

  function loop(ts) {
    if (!state.lastTs) state.lastTs = ts;
    const dt = Math.min(0.05, (ts - state.lastTs) / 1000);
    state.lastTs = ts;

    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  window.addEventListener("keydown", (e) => {
    keys[e.code] = true;
    if (e.code === "Space") {
      e.preventDefault();
      fireBackupHarpoon();
    }
  });

  window.addEventListener("keyup", (e) => {
    keys[e.code] = false;
  });

  startBtn.addEventListener("click", startGame);

  updateHud();
  requestAnimationFrame(loop);
})();
