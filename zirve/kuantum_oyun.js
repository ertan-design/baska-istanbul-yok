(() => {
  "use strict";
  const cv = document.getElementById("boulder-canvas");
  const hudSkor = document.getElementById("skor-etiket");
  const hudSeviye = document.getElementById("seviye-etiket");
  if (!cv) return;
  const ctx = cv.getContext("2d");

  const COLS = 18, ROWS = 12;
  // Hücre kodları (Her hücrede YALNIZ TEK NESNE — Boulderdash 7. Yasa!)
  // 0: Boş, 1: Çelik Duvar, 2: Kuantum Toprağı, 3: Kaya, 4: Grape Kristali, 5: Oyuncu, 6: Çıkış Kapısı
  let grid = [];
  let px = 1, py = 1, crystalsLeft = 0, score = 0, level = 1, gravDir = 1;
  let shockwaves = [];
  let tickAcc = 0, lastT = performance.now();

  function buildLevel(lv) {
    grid = [];
    crystalsLeft = 0;
    for (let y = 0; y < ROWS; y++) {
      const row = [];
      for (let x = 0; x < COLS; x++) {
        if (x === 0 || y === 0 || x === COLS - 1 || y === ROWS - 1) {
          row.push(1);
        } else if ((x === 1 && y === 1) || (x === 2 && y === 1)) {
          row.push(0);
        } else if (x === COLS - 2 && y === ROWS - 2) {
          row.push(6);
        } else {
          const h = ((x * 37 + y * 91 + lv * 53) % 100);
          if (h < 11 && x > 2 && x < COLS - 3) row.push(1);
          else if (h < 28) row.push(3);
          else if (h < 42) { row.push(4); crystalsLeft++; }
          else if (h < 86) row.push(2);
          else row.push(0);
        }
      }
      grid.push(row);
    }
    px = 1; py = 1;
    grid[py][px] = 5;
    updateHud();
  }

  function updateHud() {
    if (hudSkor) hudSkor.textContent = "Kristal: " + score + " · Kalan: " + crystalsLeft;
    if (hudSeviye) hudSeviye.textContent = "Seviye " + level + " · Yerçekimi: " + (gravDir > 0 ? "Aşağı ↓" : "Ters Kuantum ↑");
  }

  function addWave(gx, gy, color) {
    shockwaves.push({ x: gx, y: gy, r: 0.1, alpha: 1.0, color });
  }

  function tryMove(dx, dy) {
    const nx = px + dx, ny = py + dy;
    if (nx < 1 || ny < 1 || nx >= COLS - 1 || ny >= ROWS - 1) return;
    const target = grid[ny][nx];
    if (target === 0 || target === 2) {
      grid[py][px] = 0;
      px = nx; py = ny;
      grid[py][px] = 5;
    } else if (target === 4) {
      grid[py][px] = 0;
      px = nx; py = ny;
      grid[py][px] = 5;
      score += 10;
      crystalsLeft = Math.max(0, crystalsLeft - 1);
      addWave(px, py, "#C085FD");
      updateHud();
    } else if (target === 3 && dy === 0) {
      // Yatay kaya itme
      const bx = nx + dx;
      if (bx > 0 && bx < COLS - 1 && grid[ny][bx] === 0) {
        grid[ny][bx] = 3;
        grid[py][px] = 0;
        px = nx; py = ny;
        grid[py][px] = 5;
      }
    } else if (target === 6 && crystalsLeft === 0) {
      level += 1;
      addWave(nx, ny, "#00F5D4");
      buildLevel(level);
    }
  }

  // Sabit tarama sırası ile deterministik yerçekimi ve yuvarlanma adımı
  function stepPhysics() {
    const moved = Array.from({ length: ROWS }, () => Array(COLS).fill(false));
    const yStart = gravDir > 0 ? ROWS - 2 : 1;
    const yEnd = gravDir > 0 ? 0 : ROWS - 1;
    const yStep = gravDir > 0 ? -1 : 1;

    for (let y = yStart; y !== yEnd; y += yStep) {
      for (let x = 1; x < COLS - 1; x++) {
        const cell = grid[y][x];
        if ((cell === 3 || cell === 4) && !moved[y][x]) {
          const ny = y + gravDir;
          if (ny > 0 && ny < ROWS - 1) {
            if (grid[ny][x] === 0) {
              grid[ny][x] = cell;
              grid[y][x] = 0;
              moved[ny][x] = true;
            } else if (grid[ny][x] === 3 || grid[ny][x] === 4 || grid[ny][x] === 1) {
              // Yuvarlanma kuralı
              if (grid[y][x - 1] === 0 && grid[ny][x - 1] === 0) {
                grid[ny][x - 1] = cell;
                grid[y][x] = 0;
                moved[ny][x - 1] = true;
              } else if (grid[y][x + 1] === 0 && grid[ny][x + 1] === 0) {
                grid[ny][x + 1] = cell;
                grid[y][x] = 0;
                moved[ny][x + 1] = true;
              }
            }
          }
        }
      }
    }
  }

  window.addEventListener("keydown", (e) => {
    if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") { e.preventDefault(); tryMove(0, -1); }
    else if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") { e.preventDefault(); tryMove(0, 1); }
    else if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") { e.preventDefault(); tryMove(-1, 0); }
    else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") { e.preventDefault(); tryMove(1, 0); }
    else if (e.key === " ") { e.preventDefault(); gravDir *= -1; addWave(px, py, "#00F5D4"); updateHud(); }
  });

  cv.addEventListener("pointerdown", (e) => {
    const rect = cv.getBoundingClientRect();
    const tx = Math.floor(((e.clientX - rect.left) / Math.max(1, rect.width)) * COLS);
    const ty = Math.floor(((e.clientY - rect.top) / Math.max(1, rect.height)) * ROWS);
    const dx = tx - px, dy = ty - py;
    if (Math.abs(dx) > Math.abs(dy)) tryMove(dx > 0 ? 1 : -1, 0);
    else if (dy !== 0) tryMove(0, dy > 0 ? 1 : -1);
  });

  document.querySelectorAll("[data-move]").forEach((btn) => {
    btn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      const m = btn.getAttribute("data-move");
      if (m === "U") tryMove(0, -1);
      if (m === "D") tryMove(0, 1);
      if (m === "L") tryMove(-1, 0);
      if (m === "R") tryMove(1, 0);
    });
  });

  const gravBtn = document.getElementById("grav-btn");
  if (gravBtn) gravBtn.addEventListener("click", () => { gravDir *= -1; addWave(px, py, "#00F5D4"); updateHud(); });
  const resetBtn = document.getElementById("reset-btn");
  if (resetBtn) resetBtn.addEventListener("click", () => { buildLevel(level); });

  function draw(now) {
    const dt = Math.min(0.05, (now - lastT) * 0.001);
    lastT = now;
    tickAcc += dt;
    if (tickAcc >= 0.18) {
      stepPhysics();
      tickAcc = 0;
    }

    const cw = cv.width / COLS, ch = cv.height / ROWS;
    ctx.fillStyle = "#080412";
    ctx.fillRect(0, 0, cv.width, cv.height);

    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const v = grid[y][x];
        const cx = x * cw, cy = y * ch;
        if (v === 1) {
          ctx.fillStyle = "#2E1165";
          ctx.fillRect(cx + 1, cy + 1, cw - 2, ch - 2);
          ctx.strokeStyle = "#6B22A8";
          ctx.strokeRect(cx + 3, cy + 3, cw - 6, ch - 6);
        } else if (v === 2) {
          ctx.fillStyle = "rgba(107, 34, 168, 0.34)";
          ctx.fillRect(cx + 2, cy + 2, cw - 4, ch - 4);
        } else if (v === 3) {
          const g = ctx.createRadialGradient(cx + cw*0.38, cy + ch*0.35, 2, cx + cw*0.5, cy + ch*0.5, cw*0.44);
          g.addColorStop(0, "#BCC3D0");
          g.addColorStop(1, "#3B3054");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(cx + cw*0.5, cy + ch*0.5, Math.min(cw, ch)*0.42, 0, Math.PI*2);
          ctx.fill();
        } else if (v === 4) {
          const pulse = 0.85 + 0.15 * Math.sin(now * 0.007 + x + y);
          ctx.fillStyle = "#9334EA";
          ctx.beginPath();
          ctx.moveTo(cx + cw*0.5, cy + ch*(0.5 - 0.42*pulse));
          ctx.lineTo(cx + cw*(0.5 + 0.38*pulse), cy + ch*0.5);
          ctx.lineTo(cx + cw*0.5, cy + ch*(0.5 + 0.42*pulse));
          ctx.lineTo(cx + cw*(0.5 - 0.38*pulse), cy + ch*0.5);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = "#F4E8FF";
          ctx.stroke();
        } else if (v === 5) {
          ctx.fillStyle = "#00F5D4";
          ctx.beginPath();
          ctx.arc(cx + cw*0.5, cy + ch*0.5, Math.min(cw, ch)*0.40, 0, Math.PI*2);
          ctx.fill();
        } else if (v === 6) {
          ctx.strokeStyle = crystalsLeft === 0 ? "#00F5D4" : "#F5B700";
          ctx.lineWidth = 3;
          ctx.strokeRect(cx + 5, cy + 5, cw - 10, ch - 10);
          ctx.lineWidth = 1;
        }
      }
    }

    shockwaves = shockwaves.filter((w) => w.alpha > 0.03);
    shockwaves.forEach((w) => {
      ctx.strokeStyle = w.color;
      ctx.globalAlpha = w.alpha;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc((w.x + 0.5) * cw, (w.y + 0.5) * ch, w.r * cw, 0, Math.PI * 2);
      ctx.stroke();
      w.r += dt * 5.5;
      w.alpha -= dt * 1.8;
    });
    ctx.globalAlpha = 1.0;
    ctx.lineWidth = 1.0;

    window.requestAnimationFrame(draw);
  }

  buildLevel(1);
  window.requestAnimationFrame(draw);
})();
