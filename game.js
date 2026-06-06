(() => {
  "use strict";

  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const nextCanvas = document.getElementById("next");
  const nextCtx = nextCanvas.getContext("2d");
  const scoreEl = document.getElementById("score");
  const levelEl = document.getElementById("level");
  const missesEl = document.getElementById("misses");
  const overlay = document.getElementById("overlay");
  const resultLabel = document.getElementById("result-label");
  const resultTitle = document.getElementById("result-title");
  const resultCopy = document.getElementById("result-copy");
  const actionButton = document.getElementById("action-button");
  const restartButton = document.getElementById("restart");
  const musicToggle = document.getElementById("music-toggle");
  const soundToggle = document.getElementById("sound-toggle");

  const WIDTH = canvas.width;
  const HEIGHT = canvas.height;
  const RADIUS = 18;
  const DIAMETER = RADIUS * 2;
  const ROW_HEIGHT = 31;
  const LEFT = 27;
  const TOP = 27;
  const COLS = 14;
  const ROWS = 18;
  const DANGER_Y = 586;
  const SHOOTER = { x: WIDTH / 2, y: 672 };
  const SPEED = 720;
  const MIN_ANGLE = -Math.PI + 0.14;
  const MAX_ANGLE = -0.14;
  const PALETTE = ["#31dcf6", "#ff48aa", "#8b61ff", "#ffbd30", "#47e277", "#ff6247"];

  let board = [];
  let level = 1;
  let score = 0;
  let misses = 0;
  let shotLimit = 5;
  let activeColors = [];
  let loadedColor = PALETTE[0];
  let nextColor = PALETTE[0];
  let projectile = null;
  let falling = [];
  let sparks = [];
  let aimAngle = -Math.PI / 2;
  let status = "playing";
  let lastTime = performance.now();
  const audio = createAudioEngine();

  function createAudioEngine() {
    let audioContext = null;
    let musicEnabled = true;
    let soundEnabled = true;
    let musicTimer = null;
    let musicStep = 0;
    const melody = [262, 330, 392, 523, 392, 330, 294, 392, 494, 587, 494, 392, 330, 294, 262, 196];
    const bass = [131, 131, 147, 147, 110, 110, 98, 98];

    function context() {
      if (!audioContext) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) {
          return null;
        }
        audioContext = new AudioContext();
      }
      if (audioContext.state === "suspended") {
        audioContext.resume();
      }
      return audioContext;
    }

    function tone(frequency, duration, options = {}) {
      const engine = context();
      if (!engine) {
        return;
      }
      const {
        type = "sine",
        volume = 0.08,
        delay = 0,
        endFrequency = frequency
      } = options;
      const start = engine.currentTime + delay;
      const end = start + duration;
      const oscillator = engine.createOscillator();
      const gain = engine.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, start);
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), end);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(volume, start + Math.min(0.018, duration / 3));
      gain.gain.exponentialRampToValueAtTime(0.001, end);
      oscillator.connect(gain).connect(engine.destination);
      oscillator.start(start);
      oscillator.stop(end + 0.02);
    }

    function play(name, detail = 0) {
      if (!soundEnabled) {
        return;
      }
      switch (name) {
        case "shoot":
          tone(420, 0.09, { type: "triangle", volume: 0.1, endFrequency: 690 });
          break;
        case "wall":
          tone(630, 0.035, { type: "square", volume: 0.025, endFrequency: 540 });
          break;
        case "land":
          tone(210, 0.07, { type: "triangle", volume: 0.055, endFrequency: 168 });
          break;
        case "pop":
          tone(520, 0.09, { type: "sine", volume: 0.11, endFrequency: 850 });
          tone(740, 0.13, { type: "triangle", volume: 0.08, delay: 0.03, endFrequency: 1080 });
          if (detail > 3) {
            tone(990, 0.16, { type: "sine", volume: 0.065, delay: 0.07, endFrequency: 1320 });
          }
          break;
        case "drop":
          tone(380, 0.24, { type: "triangle", volume: 0.07, endFrequency: 95 });
          break;
        case "pressure":
          tone(150, 0.18, { type: "sawtooth", volume: 0.07, endFrequency: 105 });
          tone(120, 0.18, { type: "sawtooth", volume: 0.05, delay: 0.1, endFrequency: 82 });
          break;
        case "win":
          [523, 659, 784, 1047].forEach((note, index) => {
            tone(note, 0.19, { type: "triangle", volume: 0.095, delay: index * 0.095, endFrequency: note });
          });
          break;
        case "lose":
          [392, 311, 247, 196].forEach((note, index) => {
            tone(note, 0.19, { type: "sawtooth", volume: 0.065, delay: index * 0.12, endFrequency: note * 0.92 });
          });
          break;
        case "click":
          tone(480, 0.055, { type: "triangle", volume: 0.05, endFrequency: 570 });
          break;
        default:
          break;
      }
    }

    function playMusicStep() {
      if (!musicEnabled) {
        return;
      }
      const lead = melody[musicStep % melody.length];
      const low = bass[Math.floor(musicStep / 2) % bass.length];
      tone(lead, 0.17, { type: "triangle", volume: 0.022, endFrequency: lead });
      if (musicStep % 2 === 0) {
        tone(low, 0.32, { type: "sine", volume: 0.023, endFrequency: low });
      }
      musicStep += 1;
    }

    function startMusic() {
      context();
      if (!musicEnabled || musicTimer) {
        return;
      }
      playMusicStep();
      musicTimer = window.setInterval(playMusicStep, 220);
    }

    function stopMusic() {
      if (musicTimer) {
        window.clearInterval(musicTimer);
        musicTimer = null;
      }
    }

    return {
      unlock() {
        context();
        startMusic();
      },
      play,
      toggleMusic() {
        musicEnabled = !musicEnabled;
        if (musicEnabled) {
          startMusic();
        } else {
          stopMusic();
        }
        return musicEnabled;
      },
      toggleSound() {
        soundEnabled = !soundEnabled;
        return soundEnabled;
      }
    };
  }

  function setToggleState(button, enabled, label) {
    button.classList.toggle("active", enabled);
    button.setAttribute("aria-pressed", String(enabled));
    button.textContent = `${label} ${enabled ? "开" : "关"}`;
  }

  function emptyBoard() {
    return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  }

  function randomFrom(list) {
    return list[Math.floor(Math.random() * list.length)];
  }

  function cellPosition(row, col) {
    return {
      x: LEFT + col * DIAMETER + (row % 2 ? RADIUS : 0),
      y: TOP + row * ROW_HEIGHT
    };
  }

  function validCell(row, col) {
    return row >= 0 && row < ROWS && col >= 0 && col < COLS;
  }

  function neighbors(row, col) {
    const diagonal = row % 2
      ? [[-1, 0], [-1, 1], [1, 0], [1, 1]]
      : [[-1, -1], [-1, 0], [1, -1], [1, 0]];
    return [[0, -1], [0, 1], ...diagonal]
      .map(([dr, dc]) => [row + dr, col + dc])
      .filter(([nextRow, nextCol]) => validCell(nextRow, nextCol));
  }

  function currentBoardColors() {
    const colors = new Set();
    board.forEach((row) => row.forEach((bubble) => bubble && colors.add(bubble)));
    return colors.size ? [...colors] : activeColors;
  }

  function buildLevel(nextLevel, preserveScore) {
    level = nextLevel;
    if (!preserveScore) {
      score = 0;
    }
    activeColors = PALETTE.slice(0, Math.min(6, 4 + Math.floor((level - 1) / 2)));
    shotLimit = Math.max(3, 6 - level);
    misses = 0;
    projectile = null;
    falling = [];
    sparks = [];
    status = "playing";
    board = emptyBoard();
    const startingRows = Math.min(5 + Math.floor((level - 1) / 2), 8);
    for (let row = 0; row < startingRows; row += 1) {
      for (let col = 0; col < COLS; col += 1) {
        if (row === startingRows - 1 && Math.random() < 0.16) {
          continue;
        }
        board[row][col] = randomFrom(activeColors);
      }
    }
    loadedColor = randomFrom(currentBoardColors());
    nextColor = randomFrom(currentBoardColors());
    overlay.classList.add("hidden");
    updateHud();
  }

  function updateHud() {
    scoreEl.textContent = String(score);
    levelEl.textContent = String(level).padStart(2, "0");
    missesEl.textContent = String(Math.max(shotLimit - misses, 0));
    drawNextBubble();
  }

  function drawBubble(target, x, y, color, radius = RADIUS) {
    target.save();
    target.shadowBlur = radius * 0.9;
    target.shadowColor = color;
    const gradient = target.createRadialGradient(
      x - radius * 0.35,
      y - radius * 0.45,
      radius * 0.16,
      x,
      y,
      radius
    );
    gradient.addColorStop(0, "#ffffff");
    gradient.addColorStop(0.15, color);
    gradient.addColorStop(1, shadeColor(color, -34));
    target.fillStyle = gradient;
    target.beginPath();
    target.arc(x, y, radius - 1, 0, Math.PI * 2);
    target.fill();
    target.restore();
  }

  function shadeColor(color, amount) {
    const value = color.replace("#", "");
    const clamp = (channel) => Math.max(0, Math.min(255, channel + amount));
    const red = clamp(parseInt(value.slice(0, 2), 16));
    const green = clamp(parseInt(value.slice(2, 4), 16));
    const blue = clamp(parseInt(value.slice(4, 6), 16));
    return `rgb(${red}, ${green}, ${blue})`;
  }

  function drawNextBubble() {
    nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
    drawBubble(nextCtx, nextCanvas.width / 2, nextCanvas.height / 2, nextColor, 23);
  }

  function pointerAngle(x, y) {
    return Math.max(MIN_ANGLE, Math.min(MAX_ANGLE, Math.atan2(y - SHOOTER.y, x - SHOOTER.x)));
  }

  function shoot() {
    if (status !== "playing" || projectile) {
      return;
    }
    audio.unlock();
    audio.play("shoot");
    projectile = {
      x: SHOOTER.x,
      y: SHOOTER.y - 25,
      vx: Math.cos(aimAngle) * SPEED,
      vy: Math.sin(aimAngle) * SPEED,
      color: loadedColor
    };
    loadedColor = nextColor;
    nextColor = randomFrom(currentBoardColors());
    updateHud();
  }

  function collidesWithBubble(bubble) {
    for (let row = 0; row < ROWS; row += 1) {
      for (let col = 0; col < COLS; col += 1) {
        if (!board[row][col]) {
          continue;
        }
        const point = cellPosition(row, col);
        if (Math.hypot(point.x - bubble.x, point.y - bubble.y) <= DIAMETER - 2) {
          return true;
        }
      }
    }
    return false;
  }

  function findSnapCell(bubble) {
    let nearest = null;
    let nearestDistance = Infinity;
    for (let row = 0; row < ROWS; row += 1) {
      for (let col = 0; col < COLS; col += 1) {
        if (board[row][col]) {
          continue;
        }
        const connected = row === 0 || neighbors(row, col).some(([r, c]) => board[r][c]);
        if (!connected) {
          continue;
        }
        const point = cellPosition(row, col);
        const distance = Math.hypot(point.x - bubble.x, point.y - bubble.y);
        if (distance < nearestDistance) {
          nearestDistance = distance;
          nearest = [row, col];
        }
      }
    }
    return nearest;
  }

  function sameColorGroup(startRow, startCol) {
    const target = board[startRow][startCol];
    const found = [];
    const visited = new Set([`${startRow},${startCol}`]);
    const queue = [[startRow, startCol]];
    while (queue.length) {
      const [row, col] = queue.shift();
      found.push([row, col]);
      neighbors(row, col).forEach(([nextRow, nextCol]) => {
        const key = `${nextRow},${nextCol}`;
        if (!visited.has(key) && board[nextRow][nextCol] === target) {
          visited.add(key);
          queue.push([nextRow, nextCol]);
        }
      });
    }
    return found;
  }

  function burst(cells) {
    cells.forEach(([row, col]) => {
      const point = cellPosition(row, col);
      const color = board[row][col];
      for (let index = 0; index < 7; index += 1) {
        const angle = (index / 7) * Math.PI * 2 + Math.random() * 0.36;
        sparks.push({
          x: point.x,
          y: point.y,
          vx: Math.cos(angle) * (38 + Math.random() * 60),
          vy: Math.sin(angle) * (38 + Math.random() * 60),
          life: 0.35 + Math.random() * 0.22,
          color
        });
      }
      board[row][col] = null;
    });
  }

  function dropDetached() {
    const connected = new Set();
    const queue = [];
    for (let col = 0; col < COLS; col += 1) {
      if (board[0][col]) {
        connected.add(`0,${col}`);
        queue.push([0, col]);
      }
    }
    while (queue.length) {
      const [row, col] = queue.shift();
      neighbors(row, col).forEach(([nextRow, nextCol]) => {
        const key = `${nextRow},${nextCol}`;
        if (board[nextRow][nextCol] && !connected.has(key)) {
          connected.add(key);
          queue.push([nextRow, nextCol]);
        }
      });
    }
    let dropped = 0;
    for (let row = 0; row < ROWS; row += 1) {
      for (let col = 0; col < COLS; col += 1) {
        const key = `${row},${col}`;
        if (board[row][col] && !connected.has(key)) {
          const point = cellPosition(row, col);
          falling.push({
            x: point.x,
            y: point.y,
            vy: 100 + Math.random() * 70,
            color: board[row][col]
          });
          board[row][col] = null;
          dropped += 1;
        }
      }
    }
    return dropped;
  }

  function addPressureRow() {
    board.pop();
    board.unshift(Array.from({ length: COLS }, () => randomFrom(activeColors)));
    misses = 0;
    audio.play("pressure");
  }

  function anyBubbleLeft() {
    return board.some((row) => row.some(Boolean));
  }

  function crossedDangerLine() {
    return board.some((row, rowIndex) =>
      row.some((color, colIndex) => color && cellPosition(rowIndex, colIndex).y + RADIUS >= DANGER_Y)
    );
  }

  function settleProjectile() {
    const cell = findSnapCell(projectile);
    if (!cell) {
      projectile = null;
      finish(false);
      return;
    }
    const [row, col] = cell;
    board[row][col] = projectile.color;
    projectile = null;
    audio.play("land");
    const group = sameColorGroup(row, col);
    let removed = 0;
    if (group.length >= 3) {
      burst(group);
      const dropped = dropDetached();
      removed = group.length + dropped;
      score += group.length * 10 + dropped * 20;
      misses = 0;
      audio.play("pop", group.length);
      if (dropped) {
        audio.play("drop");
      }
    } else {
      misses += 1;
      if (misses >= shotLimit) {
        addPressureRow();
      }
    }
    updateHud();
    if (!anyBubbleLeft()) {
      finish(true);
    } else if (crossedDangerLine()) {
      finish(false);
    } else if (removed > 0) {
      const remainingColors = currentBoardColors();
      if (!remainingColors.includes(loadedColor)) {
        loadedColor = randomFrom(remainingColors);
      }
      nextColor = randomFrom(remainingColors);
      updateHud();
    }
  }

  function finish(won) {
    status = won ? "won" : "lost";
    projectile = null;
    audio.play(won ? "win" : "lose");
    resultLabel.textContent = won ? "CLEAR!" : "GAME OVER";
    resultTitle.textContent = won ? "关卡完成" : "泡泡触底";
    resultCopy.textContent = won ? `本关已清空，当前得分 ${score}。` : `得分 ${score}，再试一次突破本关。`;
    actionButton.textContent = won ? "下一关" : "重新挑战";
    overlay.classList.remove("hidden");
  }

  function update(delta) {
    if (projectile) {
      projectile.x += projectile.vx * delta;
      projectile.y += projectile.vy * delta;
      if (projectile.x - RADIUS <= 8 || projectile.x + RADIUS >= WIDTH - 8) {
        projectile.vx *= -1;
        projectile.x = Math.max(RADIUS + 8, Math.min(WIDTH - RADIUS - 8, projectile.x));
        audio.play("wall");
      }
      if (projectile.y - RADIUS <= 8 || collidesWithBubble(projectile)) {
        settleProjectile();
      }
    }
    falling = falling.filter((bubble) => {
      bubble.vy += 500 * delta;
      bubble.y += bubble.vy * delta;
      return bubble.y < HEIGHT + RADIUS * 2;
    });
    sparks = sparks.filter((spark) => {
      spark.life -= delta;
      spark.x += spark.vx * delta;
      spark.y += spark.vy * delta;
      return spark.life > 0;
    });
  }

  function drawAim() {
    if (status !== "playing" || projectile) {
      return;
    }
    ctx.save();
    ctx.fillStyle = "rgba(126, 224, 251, 0.62)";
    for (let step = 48; step < 245; step += 19) {
      const x = SHOOTER.x + Math.cos(aimAngle) * step;
      const y = SHOOTER.y + Math.sin(aimAngle) * step;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(2.2, 4 - step / 105), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawLauncher() {
    ctx.save();
    ctx.translate(SHOOTER.x, SHOOTER.y);
    ctx.rotate(aimAngle + Math.PI / 2);
    ctx.fillStyle = "#202c58";
    ctx.beginPath();
    ctx.roundRect(-14, -52, 28, 55, 14);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = "#151d46";
    ctx.beginPath();
    ctx.arc(SHOOTER.x, SHOOTER.y + 9, 31, Math.PI, 0);
    ctx.fill();
    if (!projectile) {
      drawBubble(ctx, SHOOTER.x, SHOOTER.y - 26, loadedColor);
    }
  }

  function render() {
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    const backdrop = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    backdrop.addColorStop(0, "#111b43");
    backdrop.addColorStop(0.63, "#09102b");
    backdrop.addColorStop(1, "#080c24");
    ctx.fillStyle = backdrop;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    ctx.strokeStyle = "rgba(66, 214, 235, 0.26)";
    ctx.setLineDash([7, 8]);
    ctx.beginPath();
    ctx.moveTo(16, DANGER_Y);
    ctx.lineTo(WIDTH - 16, DANGER_Y);
    ctx.stroke();
    ctx.setLineDash([]);

    board.forEach((row, rowIndex) => {
      row.forEach((color, colIndex) => {
        if (color) {
          const point = cellPosition(rowIndex, colIndex);
          drawBubble(ctx, point.x, point.y, color);
        }
      });
    });
    falling.forEach((bubble) => drawBubble(ctx, bubble.x, bubble.y, bubble.color));
    sparks.forEach((spark) => {
      ctx.save();
      ctx.globalAlpha = Math.min(1, spark.life * 2.7);
      ctx.fillStyle = spark.color;
      ctx.beginPath();
      ctx.arc(spark.x, spark.y, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
    drawAim();
    drawLauncher();
    if (projectile) {
      drawBubble(ctx, projectile.x, projectile.y, projectile.color);
    }
  }

  function animate(time) {
    const delta = Math.min((time - lastTime) / 1000, 0.03);
    lastTime = time;
    update(delta);
    render();
    requestAnimationFrame(animate);
  }

  canvas.addEventListener("pointermove", (event) => {
    const bounds = canvas.getBoundingClientRect();
    const x = ((event.clientX - bounds.left) / bounds.width) * WIDTH;
    const y = ((event.clientY - bounds.top) / bounds.height) * HEIGHT;
    aimAngle = pointerAngle(x, y);
  });

  canvas.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    const bounds = canvas.getBoundingClientRect();
    aimAngle = pointerAngle(
      ((event.clientX - bounds.left) / bounds.width) * WIDTH,
      ((event.clientY - bounds.top) / bounds.height) * HEIGHT
    );
    shoot();
  });

  document.addEventListener("keydown", (event) => {
    if (event.code === "ArrowLeft") {
      aimAngle = Math.max(MIN_ANGLE, aimAngle - 0.07);
      event.preventDefault();
    }
    if (event.code === "ArrowRight") {
      aimAngle = Math.min(MAX_ANGLE, aimAngle + 0.07);
      event.preventDefault();
    }
    if (event.code === "Space") {
      shoot();
      event.preventDefault();
    }
  });

  restartButton.addEventListener("click", () => buildLevel(1, false));
  actionButton.addEventListener("click", () => {
    audio.unlock();
    audio.play("click");
    if (status === "won") {
      buildLevel(level + 1, true);
    } else {
      buildLevel(level, false);
    }
  });
  restartButton.addEventListener("click", () => {
    audio.unlock();
    audio.play("click");
  });
  musicToggle.addEventListener("click", () => {
    setToggleState(musicToggle, audio.toggleMusic(), "音乐");
  });
  soundToggle.addEventListener("click", () => {
    audio.unlock();
    const enabled = audio.toggleSound();
    setToggleState(soundToggle, enabled, "音效");
    if (enabled) {
      audio.play("click");
    }
  });

  buildLevel(1, false);
  requestAnimationFrame(animate);
})();
