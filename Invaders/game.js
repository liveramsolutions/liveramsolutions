// Invaders - Classic 2600 Tribute Engine (Classic & Widescreen Variants)
(function () {
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');

  // UI Controls
  const screenModeSelect = document.getElementById('screenModeSelect');
  const gameModeSelect = document.getElementById('gameModeSelect');
  const difficultySelect = document.getElementById('difficultySelect');
  const playerModeSelect = document.getElementById('playerModeSelect');
  const doubleShotToggle = document.getElementById('doubleShotToggle');
  const pauseBtn = document.getElementById('pauseBtn');
  const soundBtn = document.getElementById('soundBtn');
  const resetBtn = document.getElementById('resetBtn');

  // Mobile buttons
  const btnLeft = document.getElementById('btnLeft');
  const btnRight = document.getElementById('btnRight');
  const btnFire = document.getElementById('btnFire');
  const btnFire2 = document.getElementById('btnFire2');
  const optionsBtn = document.getElementById('optionsBtn');
  const optionsCloseBtn = document.getElementById('optionsCloseBtn');
  const optionsPanel = document.querySelector('.atari-switch-panel');
  const padStatus = document.getElementById('gamepadStatus');

  // --- WEB AUDIO SYNTHESIZER (CLASSIC TIA STYLE) ---
  let audioCtx = null;
  let soundEnabled = true;

  function ensureAudio() {
    if (!audioCtx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      audioCtx = new AudioContext();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
  }

  function playTone(freq, duration, type = 'square', volume = 0.12, slideTo = null) {
    if (!soundEnabled) return;
    ensureAudio();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, audioCtx.currentTime + duration);
    }
    gain.gain.setValueAtTime(volume, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  }

  function playNoise(duration, volume = 0.18) {
    if (!soundEnabled) return;
    ensureAudio();
    const bufferSize = audioCtx.sampleRate * duration;
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = audioCtx.createBufferSource();
    noise.buffer = buffer;

    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, audioCtx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(140, audioCtx.currentTime + duration);

    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(volume, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(audioCtx.destination);
    noise.start();
  }

  // Deep sub-bass 4-note descending alien march with harmonic punch
const marchNotes = [110.0, 103.8, 98.0, 92.5];
let marchStep = 0;

function playMarchSound() {
  const f = marchNotes[marchStep % 4];
  playTone(f * 2, 0.12, 'square', 0.22, f * 1.5);
  playTone(f * 3, 0.07, 'sawtooth', 0.1, f * 2);
  playTone(f, 0.14, 'sine', 0.4, f * 0.6);
  playNoise(0.03, 0.08);
  marchStep++;
}

function playShootSound() {
  playTone(1400, 0.1, 'sawtooth', 0.1, 260);
  playNoise(0.05, 0.05);
}

function playInvaderHitSound() {
  playNoise(0.1, 0.16);
  playTone(260, 0.09, 'sawtooth', 0.1, 60);
}

  function playUfoHitSound(tune) {
    playNoise(0.3, 0.28);
    playTone(900, 0.35, 'sawtooth', 0.2, 90);
    let t = 0.12;
    for (const [freq, dur] of tune) {
      setTimeout(() => playTone(freq, dur, 'square', 0.22), t * 1000);
      t += dur;
    }
  }

  function playPlayerExplosion() {
    playNoise(0.65, 0.25);
    playTone(110, 0.6, 'sawtooth', 0.18, 32);
  }

  let siren = null;

  function startUfoSiren(ufo) {
    ensureAudio();
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const lfo = audioCtx.createOscillator();
    const lfoDepth = audioCtx.createGain();
    const gain = audioCtx.createGain();
    osc.type = 'square';
    osc.frequency.value = ufo.pitch;
    lfo.type = 'sine';
    lfo.frequency.value = ufo.warble;
    lfoDepth.gain.value = ufo.pitch * 0.28;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.04, now + 0.05);
    lfo.connect(lfoDepth);
    lfoDepth.connect(osc.frequency);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    lfo.start();
    siren = { osc, lfo, gain, ufo };
  }

  function stopUfoSiren() {
    if (!siren) return;
    const { osc, lfo, gain } = siren;
    siren = null;
    const now = audioCtx.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(Math.max(gain.gain.value, 0.0001), now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
    osc.stop(now + 0.06);
    lfo.stop(now + 0.06);
  }

  function syncUfoSiren() {
    const active = !!state.ufo && soundEnabled && state.started && !state.paused &&
      !state.gameOver && state.respawnTimer <= 0;
    if (siren && (!active || siren.ufo !== state.ufo)) stopUfoSiren();
    if (active && !siren) startUfoSiren(state.ufo);
  }

  // --- PIXEL ART SPRITES ---
  const SPRITES = {
    alienTop: [
      [
        "00011000",
        "00111100",
        "01111110",
        "11011011",
        "11111111",
        "00100100",
        "01011010",
        "10100101"
      ],
      [
        "00011000",
        "00111100",
        "01111110",
        "11011011",
        "11111111",
        "01011010",
        "10000001",
        "01000010"
      ]
    ],
    alienMid: [
      [
        "00100000100",
        "00010001000",
        "00111111100",
        "01101110110",
        "11111111111",
        "10111111101",
        "10100000101",
        "00011011000"
      ],
      [
        "00100000100",
        "10010001001",
        "10111111101",
        "11101110111",
        "11111111111",
        "01111111110",
        "00100000100",
        "01000000010"
      ]
    ],
    alienBot: [
      [
        "000011110000",
        "011111111110",
        "111111111111",
        "111001100111",
        "111111111111",
        "000110011000",
        "001101101100",
        "110000000011"
      ],
      [
        "000011110000",
        "011111111110",
        "111111111111",
        "111001100111",
        "111111111111",
        "001100001100",
        "011001100110",
        "001100001100"
      ]
    ],
    ufo: [
      "0000011111100000",
      "0001111111111000",
      "0011111111111100",
      "0110110110110110",
      "1111111111111111",
      "0011100110011100",
      "0001000000001000"
    ],
    playerNormal: [
      "00000100000",
      "00001110000",
      "00001110000",
      "01111111110",
      "11111111111",
      "11111111111",
      "11111111111"
    ],
    playerWide: [
      "000000010000000",
      "000000111000000",
      "000000111000000",
      "011111111111110",
      "111111111111111",
      "111111111111111",
      "111111111111111"
    ],
    explosion: [
      "010010010010",
      "001010010100",
      "100000000001",
      "010000000010",
      "100000000001",
      "001010010100",
      "010010010010"
    ]
  };

  const ROW_CONFIG = [
    { points: 30, color: '#e65c5c', sprite: 'alienTop' },
    { points: 25, color: '#e68a45', sprite: 'alienMid' },
    { points: 20, color: '#e6b845', sprite: 'alienMid' },
    { points: 15, color: '#99cc47', sprite: 'alienBot' },
    { points: 10, color: '#47b881', sprite: 'alienBot' },
    { points: 5,  color: '#4799cc', sprite: 'alienBot' }
  ];

  const UFO_TYPES = [
    { color: '#e64545', points: 100, speed: 1.0, weight: 0.6, pitch: 540, warble: 7,
      tune: [[523, 0.09], [659, 0.09], [784, 0.16]] },
    { color: '#4fc3f7', points: 200, speed: 1.15, weight: 0.28, pitch: 660, warble: 9,
      tune: [[659, 0.08], [784, 0.08], [988, 0.08], [1319, 0.18]] },
    { color: '#ffd23f', points: 500, speed: 1.4, weight: 0.12, pitch: 820, warble: 12,
      tune: [[784, 0.07], [988, 0.07], [1175, 0.07], [1568, 0.07], [1319, 0.07], [1568, 0.07], [2093, 0.3]] }
  ];

  function pickUfoType() {
    const r = Math.random();
    let acc = 0;
    for (const t of UFO_TYPES) {
      acc += t.weight;
      if (r < acc) return t;
    }
    return UFO_TYPES[0];
  }

  const SHIELD_TEMPLATE = [
    "0001111111111000",
    "0011111111111100",
    "0111111111111110",
    "1111111111111111",
    "1111111111111111",
    "1111111111111111",
    "1111110000111111",
    "1111100000011111",
    "1111000000001111",
    "1111000000001111"
  ];

  // --- SCREEN VARIANT CONFIG ---
  function isWidescreen() {
    return screenModeSelect && screenModeSelect.value === 'widescreen';
  }

  function applyCanvasVariant() {
    if (isWidescreen()) {
      canvas.width = 920;
      canvas.height = 520;
    } else {
      canvas.width = 640;
      canvas.height = 520;
    }
  }

  // --- GAME STATE ---
  let state = {
    started: false,
    paused: false,
    gameOver: false,
    currentPlayer: 0,
    numPlayers: 1,
    players: [],
    movingShields: false,
    zigzagBombs: false,
    fastBombs: false,
    invisibleInvaders: false,
    playerBullets: [],
    enemyBombs: [],
    ufo: null,
    ufoSpawnTimer: 10.0,
    popup: null,
    gameOverAt: 0,
    invaderDir: 1,
    invaderMoveTimer: 0,
    invaderAnimFrame: 0,
    invaderVisibleTimer: 0,
    shieldDir: 1,
    respawnTimer: 0,
    waveClearTimer: 0,
    bombCooldown: 0,
    highScore: parseInt(localStorage.getItem('invaders_2600_highscore') || '0', 10)
  };

  // Input tracking with last-key priority & auto-fire support
  const input = {
    leftHeld: false,
    rightHeld: false,
    fireHeld: false,
    fireCooldown: 0,
    lastDir: 0
  };

  function parseGameVariation(modeNum) {
    const idx = modeNum - 1;
    state.movingShields = (idx & 1) !== 0;
    state.zigzagBombs = (idx & 2) !== 0;
    state.fastBombs = (idx & 4) !== 0;
    state.invisibleInvaders = (idx & 8) !== 0;
  }

  function createShields() {
    const blockSize = 4;
    const shieldW = 16 * blockSize; // 64px
    const shieldCount = isWidescreen() ? 5 : 3;
    const margin = isWidescreen() ? 105 : 110;
    const usableSpan = canvas.width - 2 * margin - shieldW;
    const step = shieldCount > 1 ? usableSpan / (shieldCount - 1) : 0;

    const positions = [];
    for (let i = 0; i < shieldCount; i++) {
      positions.push(Math.round(margin + i * step));
    }

    return positions.map(startX => {
      const blocks = [];
      for (let r = 0; r < SHIELD_TEMPLATE.length; r++) {
        for (let c = 0; c < SHIELD_TEMPLATE[r].length; c++) {
          if (SHIELD_TEMPLATE[r][c] === '1') {
            blocks.push({
              relX: c * blockSize,
              relY: r * blockSize,
              w: blockSize,
              h: blockSize,
              alive: true
            });
          }
        }
      }
      return {
        x: startX,
        y: 395,
        w: shieldW,
        h: 10 * blockSize,
        blocks
      };
    });
  }

  function createInvaderWave(waveNum) {
    const invaders = [];
    const startY = Math.min(82 + (waveNum - 1) * 14, 180);
    const numCols = isWidescreen() ? 7 : 6;
    const colSpacing = isWidescreen() ? 78 : 62;
    const invaderW = 36;
    const totalFormationW = (numCols - 1) * colSpacing + invaderW;
    const startX = Math.round((canvas.width - totalFormationW) / 2);
    const rowSpacing = 34;

    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < numCols; c++) {
        invaders.push({
          row: r,
          col: c,
          x: startX + c * colSpacing,
          y: startY + r * rowSpacing,
          w: invaderW,
          h: 24,
          alive: true,
          points: ROW_CONFIG[r].points,
          color: ROW_CONFIG[r].color,
          sprite: ROW_CONFIG[r].sprite
        });
      }
    }
    return invaders;
  }

  function getDefaultCannonX() {
    const dim = getCannonDimensions();
    return Math.round((canvas.width - dim.w) / 2);
  }

  function createPlayerState() {
    return {
      score: 0,
      lives: 3,
      extraLifeAwarded: false,
      wave: 1,
      x: getDefaultCannonX(),
      y: 458,
      vx: 0,
      invaders: createInvaderWave(1),
      shields: createShields()
    };
  }

  function initGame(autoStart = true) {
    applyCanvasVariant();
    const modeNum = parseInt(gameModeSelect.value, 10);
    parseGameVariation(modeNum);
    state.numPlayers = parseInt(playerModeSelect.value, 10);
    state.currentPlayer = 0;
    state.players = [createPlayerState()];
    if (state.numPlayers === 2) {
      state.players.push(createPlayerState());
    }

    state.playerBullets = [];
    state.enemyBombs = [];
    state.ufo = null;
    state.ufoSpawnTimer = 8.5;
    state.popup = null;
    state.invaderDir = 1;
    state.invaderMoveTimer = 0;
    state.invaderAnimFrame = 0;
    state.invaderVisibleTimer = 0;
    state.shieldDir = 1;
    state.respawnTimer = 0;
    state.waveClearTimer = 0;
    state.bombCooldown = 0.6;
    state.gameOver = false;
    state.paused = false;
    state.started = autoStart;
    marchStep = 0;
    if (pauseBtn) pauseBtn.textContent = 'PAUSE';
  }

  function getActivePlayer() {
    return state.players[state.currentPlayer];
  }

  function getCannonDimensions() {
    const isWide = difficultySelect.value === 'A';
    return isWide
      ? { w: 45, h: 21, sprite: SPRITES.playerWide }
      : { w: 33, h: 21, sprite: SPRITES.playerNormal };
  }

  function addScore(pts) {
    const p = getActivePlayer();
    p.score += pts;
    if (p.score >= 1000 && !p.extraLifeAwarded) {
      p.lives++;
      p.extraLifeAwarded = true;
      playTone(880, 0.25, 'triangle', 0.18, 1320);
    }
    if (p.score > state.highScore) {
      state.highScore = p.score;
      localStorage.setItem('invaders_2600_highscore', String(state.highScore));
    }
  }

  function firePlayerBullet() {
if (!state.started) {
  input.fireLock = true;
  initGame(true);
  return;
}
if (state.gameOver) {
  if (performance.now() - state.gameOverAt > 1000) {
    input.fireLock = true;
    initGame(true);
  }
  return;
}
    if (state.paused || state.respawnTimer > 0 || state.waveClearTimer > 0) return;
    if (input.fireCooldown > 0) return;

    const maxShots = doubleShotToggle.value === 'on' ? 2 : 1;
    if (state.playerBullets.length >= maxShots) return;

    const p = getActivePlayer();
    const dim = getCannonDimensions();
    state.playerBullets.push({
      x: p.x + dim.w / 2 - 2,
      y: p.y - 10,
      w: 4,
      h: 12,
      speed: 520
    });

    input.fireCooldown = 0.14;

    if (state.invisibleInvaders) {
      state.invaderVisibleTimer = 0.58;
    }
    playShootSound();
  }

  function togglePause() {
    if (!state.started || state.gameOver) return;
    state.paused = !state.paused;
    if (pauseBtn) {
      pauseBtn.textContent = state.paused ? 'RESUME' : 'PAUSE';
    }
    input.leftHeld = false;
    input.rightHeld = false;
    input.fireHeld = false;
  }

  function switchTurnIfNeeded() {
    if (state.numPlayers === 1) return;
    const otherIdx = state.currentPlayer === 0 ? 1 : 0;
    if (state.players[otherIdx].lives > 0) {
      state.currentPlayer = otherIdx;
      state.playerBullets = [];
      state.enemyBombs = [];
      state.ufo = null;
      state.invaderDir = 1;
    }
  }

  function damageShieldAt(shield, hitX, hitY, radius) {
    let hitAny = false;
    for (let i = 0; i < shield.blocks.length; i++) {
      const b = shield.blocks[i];
      if (!b.alive) continue;
      const bx = shield.x + b.relX + b.w / 2;
      const by = shield.y + b.relY + b.h / 2;
      if (Math.abs(bx - hitX) <= radius && Math.abs(by - hitY) <= radius) {
        b.alive = false;
        hitAny = true;
      }
    }
    return hitAny;
  }

  function checkRectCollision(a, b) {
    return (
      a.x < b.x + b.w &&
      a.x + a.w > b.x &&
      a.y < b.y + b.h &&
      a.y + a.h > b.y
    );
  }

  // --- DELTA-TIME UPDATE LOOP ---
  function update(dt) {
    if (!state.started || state.paused || state.gameOver) return;

    const p = getActivePlayer();
    const dim = getCannonDimensions();

    // Handle player death pause & respawn
    if (state.respawnTimer > 0) {
      state.respawnTimer -= dt;
      if (state.respawnTimer <= 0) {
        state.respawnTimer = 0;
        p.lives--;
        if (p.lives <= 0) {
          const anyAlive = state.players.some(pl => pl.lives > 0);
          if (!anyAlive) {
            state.gameOver = true;
            state.gameOverAt = performance.now();
            return;
          } else {
            switchTurnIfNeeded();
          }
        } else {
          switchTurnIfNeeded();
        }
        const nextP = getActivePlayer();
        nextP.x = getDefaultCannonX();
        nextP.vx = 0;
        state.playerBullets = [];
        state.enemyBombs = [];
      }
      return;
    }

    // Handle wave cleared pause
    if (state.waveClearTimer > 0) {
      state.waveClearTimer -= dt;
      if (state.waveClearTimer <= 0) {
        state.waveClearTimer = 0;
        p.wave++;
        p.invaders = createInvaderWave(p.wave);
        p.shields = createShields();
        state.playerBullets = [];
        state.enemyBombs = [];
        state.ufo = null;
        state.invaderDir = 1;
      }
      return;
    }

    // Smooth & responsive horizontal movement
    const leftDown = input.leftHeld || pad.left;
    const rightDown = input.rightHeld || pad.right;
    let moveDir = 0;
    if (leftDown && rightDown) {
      moveDir = input.lastDir;
    } else if (leftDown) {
      moveDir = -1;
    } else if (rightDown) {
      moveDir = 1;
    }

    const maxSpeed = isWidescreen() ? 390 : 300;
    const accel = isWidescreen() ? 4500 : 3600;
    const friction = isWidescreen() ? 5000 : 4200;

    if (moveDir !== 0) {
      p.vx += moveDir * accel * dt;
      if (p.vx > maxSpeed) p.vx = maxSpeed;
      if (p.vx < -maxSpeed) p.vx = -maxSpeed;
    } else {
      if (p.vx > 0) {
        p.vx = Math.max(0, p.vx - friction * dt);
      } else if (p.vx < 0) {
        p.vx = Math.min(0, p.vx + friction * dt);
      }
    }

    p.x += p.vx * dt;
    const minX = 36;
    const maxX = canvas.width - 36 - dim.w;
    if (p.x < minX) {
      p.x = minX;
      p.vx = 0;
    } else if (p.x > maxX) {
      p.x = maxX;
      p.vx = 0;
    }

    // Continuous auto-fire while fire button is held
    if (input.fireCooldown > 0) {
      input.fireCooldown = Math.max(0, input.fireCooldown - dt);
    }
const fireDown = input.fireHeld || pad.fire;
if (!fireDown) input.fireLock = false;
if (fireDown && !input.fireLock) firePlayerBullet();

    // Moving Shields (Even-numbered Game Modes)
    if (state.movingShields) {
      const shift = (isWidescreen() ? 86 : 68) * state.shieldDir * dt;
      let hitWall = false;
      p.shields.forEach(s => {
        s.x += shift;
        if (s.x <= 40 || s.x + s.w >= canvas.width - 40) {
          hitWall = true;
        }
      });
      if (hitWall) state.shieldDir *= -1;
    }

    // Update Invisible Invaders visibility timer
    if (state.invaderVisibleTimer > 0) {
      state.invaderVisibleTimer = Math.max(0, state.invaderVisibleTimer - dt);
    }

    // Move Player Bullets
    for (let i = state.playerBullets.length - 1; i >= 0; i--) {
      const b = state.playerBullets[i];
      b.y -= b.speed * dt;
      if (b.y < 52) {
        state.playerBullets.splice(i, 1);
        continue;
      }

      // Shield Collision
      let bulletConsumed = false;
      for (const s of p.shields) {
        if (checkRectCollision(b, s)) {
          if (damageShieldAt(s, b.x + b.w / 2, b.y, 6)) {
            state.playerBullets.splice(i, 1);
            bulletConsumed = true;
            break;
          }
        }
      }
      if (bulletConsumed) continue;

      // Mothership (UFO) Collision
      if (state.ufo && checkRectCollision(b, state.ufo)) {
        const u = state.ufo;
        addScore(u.points);
        playUfoHitSound(u.tune);
        state.popup = { x: u.x + u.w / 2, y: u.y, text: String(u.points), color: u.color, timer: 0.9 };
        state.ufo = null;
        state.playerBullets.splice(i, 1);
        continue;
      }

      // Invader Collision
      for (const inv of p.invaders) {
        if (!inv.alive) continue;
        if (checkRectCollision(b, inv)) {
          inv.alive = false;
          addScore(inv.points);
          playInvaderHitSound();
          if (state.invisibleInvaders) {
            state.invaderVisibleTimer = 0.5;
          }
          state.playerBullets.splice(i, 1);
          bulletConsumed = true;
          break;
        }
      }
      if (bulletConsumed) continue;

      // Bullet vs Enemy Bomb Collision
      for (let j = state.enemyBombs.length - 1; j >= 0; j--) {
        if (checkRectCollision(b, state.enemyBombs[j])) {
          state.enemyBombs.splice(j, 1);
          state.playerBullets.splice(i, 1);
          break;
        }
      }
    }

    // Command Alien Ship (UFO) Logic
    if (state.popup) {
      state.popup.timer -= dt;
      if (state.popup.timer <= 0) state.popup = null;
    }

    if (!state.ufo) {
      state.ufoSpawnTimer -= dt;
      if (state.ufoSpawnTimer <= 0) {
        const type = pickUfoType();
        const fromLeft = Math.random() < 0.5;
        state.ufo = {
          x: fromLeft ? 20 : canvas.width - 68,
          y: 54,
          w: 48,
          h: 21,
          dir: fromLeft ? 1 : -1,
          speed: (isWidescreen() ? 185 : 145) * type.speed,
          points: type.points,
          color: type.color,
          pitch: type.pitch,
          warble: type.warble,
          tune: type.tune
        };
        state.ufoSpawnTimer = 12.5 + Math.random() * 6.5;
      }
    } else {
      state.ufo.x += state.ufo.speed * state.ufo.dir * dt;
      if (state.ufo.x < 10 || state.ufo.x + state.ufo.w > canvas.width - 10) {
        state.ufo = null;
      }
    }

    // Invader March Timing
    const totalInvaders = p.invaders.length;
    const aliveInvaders = p.invaders.filter(inv => inv.alive);
    if (aliveInvaders.length === 0) {
      state.waveClearTimer = 1.25;
      playTone(523, 0.12, 'square', 0.14);
      setTimeout(() => playTone(659, 0.12, 'square', 0.14), 120);
      setTimeout(() => playTone(784, 0.25, 'square', 0.14), 240);
      return;
    }

    const stepInterval = Math.max(0.045, (aliveInvaders.length / totalInvaders) * 0.44);
    state.invaderMoveTimer += dt;
    if (state.invaderMoveTimer >= stepInterval) {
      state.invaderMoveTimer -= stepInterval;
      state.invaderAnimFrame = state.invaderAnimFrame === 0 ? 1 : 0;
      playMarchSound();

      const baseStep = isWidescreen() ? 11 : 8;
      const stepX = aliveInvaders.length === 1 ? baseStep + 4 : baseStep;
      let hitEdge = false;
      for (const inv of aliveInvaders) {
        const nextX = inv.x + stepX * state.invaderDir;
        if (nextX <= 36 || nextX + inv.w >= canvas.width - 36) {
          hitEdge = true;
          break;
        }
      }

      if (hitEdge) {
        state.invaderDir *= -1;
        for (const inv of aliveInvaders) {
          inv.y += 16;
          for (const s of p.shields) {
            if (checkRectCollision(inv, s)) {
              damageShieldAt(s, inv.x + inv.w / 2, inv.y + inv.h, 14);
            }
          }
          if (inv.y + inv.h >= p.y) {
            p.lives = 1;
            state.respawnTimer = 1.1;
            playPlayerExplosion();
            return;
          }
        }
      } else {
        for (const inv of aliveInvaders) {
          inv.x += stepX * state.invaderDir;
          for (const s of p.shields) {
            if (checkRectCollision(inv, s)) {
              damageShieldAt(s, inv.x + inv.w / 2, inv.y + inv.h / 2, 12);
            }
          }
        }
      }
    }

    // Invader Bomb Spawning (up to 3 active bombs in widescreen for 7 columns)
    const maxBombs = isWidescreen() ? 3 : 2;
    state.bombCooldown -= dt;
    if (state.enemyBombs.length < maxBombs && state.bombCooldown <= 0) {
      state.bombCooldown = (isWidescreen() ? 0.45 : 0.55) + Math.random() * 0.5;
      const cols = {};
      for (const inv of aliveInvaders) {
        if (!cols[inv.col] || inv.row > cols[inv.col].row) {
          cols[inv.col] = inv;
        }
      }
      const shooters = Object.values(cols);
      const chosen = shooters[Math.floor(Math.random() * shooters.length)];
      if (chosen) {
        state.enemyBombs.push({
          x: chosen.x + Math.floor(chosen.w / 2) - 2,
          y: chosen.y + chosen.h,
          w: 5,
          h: 12,
          speed: state.fastBombs ? 335 : 210,
          zigTimer: 0,
          zigDir: Math.random() < 0.5 ? 1 : -1
        });
      }
    }

    // Move Enemy Bombs
    const playerHitbox = { x: p.x, y: p.y, w: dim.w, h: dim.h };
    for (let i = state.enemyBombs.length - 1; i >= 0; i--) {
      const bomb = state.enemyBombs[i];
      bomb.y += bomb.speed * dt;

      if (state.zigzagBombs) {
        bomb.zigTimer += dt;
        if (bomb.zigTimer >= 0.13) {
          bomb.zigTimer = 0;
          bomb.zigDir *= -1;
        }
        bomb.x += bomb.zigDir * 125 * dt;
      }

      // Check Shield Collision
      let bombConsumed = false;
      for (const s of p.shields) {
        if (checkRectCollision(bomb, s)) {
          if (damageShieldAt(s, bomb.x + bomb.w / 2, bomb.y + bomb.h, 7)) {
            state.enemyBombs.splice(i, 1);
            bombConsumed = true;
            break;
          }
        }
      }
      if (bombConsumed) continue;

      // Check Player Cannon Hit
      if (checkRectCollision(bomb, playerHitbox)) {
        state.enemyBombs.splice(i, 1);
        state.respawnTimer = 1.1;
        playPlayerExplosion();
        break;
      }

      // Ground Floor Hit
      if (bomb.y > 482) {
        state.enemyBombs.splice(i, 1);
      }
    }
  }

  // --- DRAWING HELPERS ---
  function drawSprite(matrix, x, y, width, height, color) {
    const rows = matrix.length;
    const cols = matrix[0].length;
    const pxW = width / cols;
    const pxH = height / rows;
    ctx.fillStyle = color;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (matrix[r][c] === '1') {
          ctx.fillRect(
            Math.round(x + c * pxW),
            Math.round(y + r * pxH),
            Math.ceil(pxW),
            Math.ceil(pxH)
          );
        }
      }
    }
  }

  function drawHud() {
    const p1 = state.players[0];
    const p2 = state.players[1];
    const centerX = canvas.width / 2;

    ctx.font = 'bold 20px "Courier New", monospace';
    ctx.textBaseline = 'top';

    // Left: Player 1 Score
    ctx.textAlign = 'left';
    ctx.fillStyle = state.currentPlayer === 0 ? '#74d680' : '#4a7a50';
    const p1Text = String(p1.score).padStart(4, '0');
    ctx.fillText(`P1 ${p1Text}`, 34, 14);

    // Center: Game Mode & High Score
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff9933';
    const modeStr = `G${String(gameModeSelect.value).padStart(2, '0')}`;
    const variantTag = isWidescreen() ? 'WIDE' : '4:3';
    ctx.fillText(`${modeStr} (${variantTag})  HI ${String(state.highScore).padStart(4, '0')}`, centerX, 14);

    // Right: Player 2 Score or Lives
    ctx.textAlign = 'right';
    if (state.numPlayers === 2 && p2) {
      ctx.fillStyle = state.currentPlayer === 1 ? '#e6b845' : '#7a6226';
      const p2Text = String(p2.score).padStart(4, '0');
      ctx.fillText(`P2 ${p2Text}`, canvas.width - 34, 14);
    } else {
      ctx.fillStyle = '#74d680';
      ctx.fillText(`LIVES:${Math.max(0, p1.lives)}`, canvas.width - 34, 14);
    }

    // Ground Floor Line
    ctx.fillStyle = '#998052';
    ctx.fillRect(24, 484, canvas.width - 48, 8);

    // Bottom Status & Reserve Life Icons
    ctx.textAlign = 'left';
    const activeP = getActivePlayer();
    ctx.fillStyle = '#d6c59a';
    ctx.font = 'bold 14px "Courier New", monospace';
    ctx.fillText(`PLAYER ${state.currentPlayer + 1}  WAVE ${activeP.wave}`, 34, 498);

    for (let i = 1; i < activeP.lives; i++) {
      drawSprite(SPRITES.playerNormal, canvas.width - 44 - i * 34, 496, 24, 14, '#74d680');
    }
  }

  function draw() {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    drawHud();

    const p = getActivePlayer();
    const dim = getCannonDimensions();
    const centerX = canvas.width / 2;

    // Draw Shields
    ctx.fillStyle = '#c97a34';
    for (const s of p.shields) {
      for (const b of s.blocks) {
        if (b.alive) {
          ctx.fillRect(Math.round(s.x + b.relX), Math.round(s.y + b.relY), b.w, b.h);
        }
      }
    }

    // Draw Invaders
    const shouldShowInvaders = !state.invisibleInvaders || state.invaderVisibleTimer > 0 || state.gameOver;
    if (shouldShowInvaders) {
      for (const inv of p.invaders) {
        if (!inv.alive) continue;
        const spriteFrames = SPRITES[inv.sprite];
        drawSprite(spriteFrames[state.invaderAnimFrame], inv.x, inv.y, inv.w, inv.h, inv.color);
      }
    }

    // Draw UFO
    if (state.ufo) {
      drawSprite(SPRITES.ufo, state.ufo.x, state.ufo.y, state.ufo.w, state.ufo.h, state.ufo.color);
    }
    if (state.popup) {
      ctx.fillStyle = state.popup.color;
      ctx.font = 'bold 18px "Courier New", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(state.popup.text, state.popup.x, state.popup.y - (0.9 - state.popup.timer) * 20);
      ctx.textAlign = 'left';
    }

    // Draw Player Cannon
    if (state.respawnTimer > 0) {
      drawSprite(SPRITES.explosion, p.x, p.y, dim.w, dim.h, '#ff6633');
    } else if (!state.gameOver) {
      const rows = dim.sprite.length;
      const cols = dim.sprite[0].length;
      const pxW = dim.w / cols;
      const pxH = dim.h / rows;
      ctx.fillStyle = '#74d680';
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (dim.sprite[r][c] === '1') {
            ctx.fillRect(p.x + c * pxW, p.y + r * pxH, pxW, pxH);
          }
        }
      }
    }

    // Draw Player Bullets
    ctx.fillStyle = '#fff066';
    for (const b of state.playerBullets) {
      ctx.fillRect(b.x, b.y, b.w, b.h);
    }

    // Draw Enemy Bombs
    ctx.fillStyle = '#ffffff';
    for (const bomb of state.enemyBombs) {
      ctx.fillRect(bomb.x, bomb.y, bomb.w, bomb.h);
    }

    // Centered Overlays
    if (!state.started) {
      const boxW = 460;
      const boxH = 175;
      const boxX = centerX - boxW / 2;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
      ctx.fillRect(boxX, 172, boxW, boxH);
      ctx.strokeStyle = '#ff9933';
      ctx.lineWidth = 3;
      ctx.strokeRect(boxX, 172, boxW, boxH);

      ctx.fillStyle = '#ff9933';
      ctx.font = 'bold 30px "Courier New", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('INVADERS', centerX, 198);

      ctx.fillStyle = '#f4e8c1';
      ctx.font = 'bold 15px "Courier New", monospace';
      ctx.fillText(`MODE: ${isWidescreen() ? 'WIDESCREEN (5 SHIELDS / 7x6)' : 'CLASSIC 4:3 (3 SHIELDS / 6x6)'}`, centerX, 245);
      ctx.fillStyle = '#74d680';
      ctx.fillText('PRESS SPACE OR GAME RESET TO START', centerX, 288);
      ctx.textAlign = 'left';
    } else if (state.paused) {
      const boxW = 340;
      const boxH = 90;
      const boxX = centerX - boxW / 2;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
      ctx.fillRect(boxX, 210, boxW, boxH);
      ctx.strokeStyle = '#ff9933';
      ctx.lineWidth = 2;
      ctx.strokeRect(boxX, 210, boxW, boxH);

      ctx.fillStyle = '#ff9933';
      ctx.font = 'bold 28px "Courier New", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('PAUSED', centerX, 228);
      ctx.fillStyle = '#f4e8c1';
      ctx.font = 'bold 13px "Courier New", monospace';
      ctx.fillText('PRESS P OR RESUME TO CONTINUE', centerX, 268);
      ctx.textAlign = 'left';
    } else if (state.gameOver) {
      const boxW = 420;
      const boxH = 150;
      const boxX = centerX - boxW / 2;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.8)';
      ctx.fillRect(boxX, 185, boxW, boxH);
      ctx.strokeStyle = '#e64545';
      ctx.lineWidth = 3;
      ctx.strokeRect(boxX, 185, boxW, boxH);

      ctx.fillStyle = '#e64545';
      ctx.font = 'bold 32px "Courier New", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('GAME OVER', centerX, 210);

      ctx.fillStyle = '#f4e8c1';
      ctx.font = 'bold 16px "Courier New", monospace';
      ctx.fillText(`FINAL SCORE: ${p.score}`, centerX, 258);
      ctx.fillStyle = '#74d680';
      ctx.fillText('PRESS SPACE OR GAME RESET', centerX, 292);
      ctx.textAlign = 'left';
    }
  }

  const pad = { left: false, right: false, fire: false };
  const padPrev = { left: false, right: false, fire: false, start: false, back: false };
  let padLabel = '';

  function pollGamepad() {
    const list = navigator.getGamepads ? navigator.getGamepads() : [];
    let gp = null;
    for (const g of list) {
      if (g && g.connected) {
        gp = g;
        break;
      }
    }

    const label = gp ? gp.id.slice(0, 22).toUpperCase() : 'NONE';
    if (label !== padLabel) {
      padLabel = label;
      if (padStatus) padStatus.textContent = `GAMEPAD: ${label}`;
    }

    if (!gp) {
      pad.left = pad.right = pad.fire = false;
      Object.keys(padPrev).forEach(k => { padPrev[k] = false; });
      return;
    }

    const down = i => !!(gp.buttons[i] && gp.buttons[i].pressed);
    const axis = gp.axes[0] || 0;

    pad.left = axis < -0.35 || down(14);
    pad.right = axis > 0.35 || down(15);
    pad.fire = down(0) || down(1) || down(2) || down(3) || down(5) || down(7);

    if (pad.left && !padPrev.left) input.lastDir = -1;
    if (pad.right && !padPrev.right) input.lastDir = 1;

    if (pad.fire && !padPrev.fire) {
      ensureAudio();
      firePlayerBullet();
    }

    const start = down(9);
    if (start && !padPrev.start) {
      ensureAudio();
      if (!state.started || state.gameOver) initGame(true);
      else togglePause();
    }

    const back = down(8);
    if (back && !padPrev.back) {
      ensureAudio();
      initGame(true);
    }

    padPrev.left = pad.left;
    padPrev.right = pad.right;
    padPrev.fire = pad.fire;
    padPrev.start = start;
    padPrev.back = back;
  }

  let lastTimestamp = null;
  function gameLoop(timestamp) {
    if (lastTimestamp === null) lastTimestamp = timestamp;
    const dt = Math.min((timestamp - lastTimestamp) / 1000, 0.05);
    lastTimestamp = timestamp;

    pollGamepad();
    update(dt);
    syncUfoSiren();
    syncPhoneUi();
    draw();
    requestAnimationFrame(gameLoop);
  }

  // --- EVENT LISTENERS ---
  document.addEventListener('keydown', e => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'Space'].includes(e.code)) {
      e.preventDefault();
    }

    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      input.leftHeld = true;
      input.lastDir = -1;
    }
    if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      input.rightHeld = true;
      input.lastDir = 1;
    }

    if (e.code === 'Space' || e.code === 'KeyZ' || e.code === 'ArrowUp') {
      input.fireHeld = true;
      if (!e.repeat) firePlayerBullet();
    }
    if (e.code === 'KeyP' && !e.repeat) {
      togglePause();
    }
  });

  document.addEventListener('keyup', e => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      input.leftHeld = false;
    }
    if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      input.rightHeld = false;
    }
    if (e.code === 'Space' || e.code === 'KeyZ' || e.code === 'ArrowUp') {
      input.fireHeld = false;
    }
  });

  window.addEventListener('blur', () => {
    input.leftHeld = false;
    input.rightHeld = false;
    input.fireHeld = false;
  });

  // Switch panel listeners
  if (screenModeSelect) {
    screenModeSelect.addEventListener('change', () => {
      screenModeSelect.blur();
      initGame(state.started);
    });
  }
  gameModeSelect.addEventListener('change', () => {
    gameModeSelect.blur();
    initGame(true);
  });
  difficultySelect.addEventListener('change', () => {
    difficultySelect.blur();
  });
  playerModeSelect.addEventListener('change', () => {
    playerModeSelect.blur();
    initGame(true);
  });
  doubleShotToggle.addEventListener('change', () => {
    doubleShotToggle.blur();
  });

  if (pauseBtn) {
    pauseBtn.addEventListener('click', () => {
      pauseBtn.blur();
      togglePause();
    });
  }

  resetBtn.addEventListener('click', () => {
    resetBtn.blur();
    ensureAudio();
    initGame(true);
  });

  soundBtn.addEventListener('click', () => {
    soundBtn.blur();
    soundEnabled = !soundEnabled;
    soundBtn.textContent = soundEnabled ? 'SOUND: ON' : 'SOUND: OFF';
    if (soundEnabled) ensureAudio();
  });

  // Mobile Touch & Mouse Controls
const movePad = document.getElementById('movePad');

function bindMovePad() {
  const DEADZONE = 14;
  const RANGE = 30;
  let pointerId = null;
  let anchor = 0;
  let slid = false;

  const setDir = dir => {
    input.leftHeld = dir === -1;
    input.rightHeld = dir === 1;
    if (dir !== 0) input.lastDir = dir;
    btnLeft.classList.toggle('active', dir === -1);
    btnRight.classList.toggle('active', dir === 1);
  };

  movePad.addEventListener('pointerdown', e => {
    if (pointerId !== null) return;
    e.preventDefault();
    pointerId = e.pointerId;
    movePad.setPointerCapture(pointerId);
    const rect = movePad.getBoundingClientRect();
    anchor = e.clientX;
    slid = false;
    setDir(e.clientX < rect.left + rect.width / 2 ? -1 : 1);
  });

  movePad.addEventListener('pointermove', e => {
    if (e.pointerId !== pointerId) return;
    let dx = e.clientX - anchor;
    if (!slid && Math.abs(dx) > DEADZONE) slid = true;
    if (!slid) return;
    if (dx > RANGE) {
      anchor = e.clientX - RANGE;
      dx = RANGE;
    }
    if (dx < -RANGE) {
      anchor = e.clientX + RANGE;
      dx = -RANGE;
    }
    setDir(dx > DEADZONE ? 1 : dx < -DEADZONE ? -1 : 0);
  });

  const end = e => {
    if (e.pointerId !== pointerId) return;
    pointerId = null;
    setDir(0);
  };

  movePad.addEventListener('pointerup', end);
  movePad.addEventListener('pointercancel', end);
}

bindMovePad();

  const pressFire = e => {
    e.preventDefault();
    input.fireHeld = true;
    firePlayerBullet();
  };
  const releaseFire = e => {
    if (e) e.preventDefault();
    input.fireHeld = false;
  };

  [btnFire, btnFire2].forEach(btn => {
  btn.addEventListener('touchstart', pressFire, { passive: false });
  btn.addEventListener('touchend', releaseFire, { passive: false });
  btn.addEventListener('touchcancel', releaseFire, { passive: false });
  btn.addEventListener('mousedown', pressFire);
  btn.addEventListener('mouseup', releaseFire);
  btn.addEventListener('mouseleave', releaseFire);
});

const phoneQuery = window.matchMedia('(max-width: 600px) and (orientation: portrait), (orientation: landscape) and (max-height: 500px)');
let uiLocked = false;

function syncPhoneUi() {
  const playing = state.started && !state.paused && !state.gameOver;
  if (phoneQuery.matches && playing && optionsPanel.classList.contains('is-open')) {
    togglePause();
    return;
  }
  const lock = phoneQuery.matches && playing;
  if (lock !== uiLocked) {
    uiLocked = lock;
    soundBtn.disabled = lock;
    resetBtn.disabled = lock;
    optionsBtn.disabled = lock;
  }
}

optionsBtn.addEventListener('click', () => {
  optionsBtn.blur();
  optionsPanel.classList.add('is-open');
});

optionsCloseBtn.addEventListener('click', () => {
  optionsPanel.classList.remove('is-open');
});

const controlSideSelect = document.getElementById('controlSideSelect');

function applyControlSide() {
  document.body.classList.toggle('controls-flipped', controlSideSelect.value === 'flipped');
  try {
    localStorage.setItem('invadersControlSide', controlSideSelect.value);
  } catch (err) {}
}

try {
  const saved = localStorage.getItem('invadersControlSide');
  if (saved === 'normal' || saved === 'flipped') controlSideSelect.value = saved;
} catch (err) {}

controlSideSelect.addEventListener('change', () => {
  controlSideSelect.blur();
  applyControlSide();
});

applyControlSide();

  const portraitQuery = window.matchMedia('(orientation: portrait)');

  function syncScreenOptions() {
    if (!screenModeSelect) return;
    const wideOption = screenModeSelect.querySelector('option[value="widescreen"]');
    const portrait = portraitQuery.matches;
    wideOption.disabled = portrait;
    wideOption.hidden = portrait;
    if (portrait && screenModeSelect.value === 'widescreen') {
      screenModeSelect.value = 'classic';
      initGame(state.started);
    }
  }

  portraitQuery.addEventListener('change', syncScreenOptions);
  syncScreenOptions();

  // Initialize and start loop
  initGame(false);
  requestAnimationFrame(gameLoop);
})();
