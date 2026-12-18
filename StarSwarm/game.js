/* ==========================================================================
   STAR SWARM — Complete Arcade Game Engine & Web Audio Synthesizer (v2)
   ========================================================================== */

(() => {
  "use strict";

  // --------------------------------------------------------------------------
  // DOM References
  // --------------------------------------------------------------------------
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");
  const viewportWrapper = document.getElementById("viewport-wrapper");

  const scoreEl = document.getElementById("score");
  const highScoreEl = document.getElementById("high-score");
  const stageNumEl = document.getElementById("stage-num");
  const livesDisplayEl = document.getElementById("lives-display");
  const badgesDisplayEl = document.getElementById("badges-display");

  const overlayEl = document.getElementById("overlay");
  const overlayTitleEl = document.getElementById("overlay-title");
  const overlaySubtitleEl = document.getElementById("overlay-subtitle");
  const selectAspectEl = document.getElementById("select-aspect");
  const btnStart = document.getElementById("btn-start");
  const btnAudio = document.getElementById("btn-audio");
  const btnPause = document.getElementById("btn-pause");
  const stageBannerEl = document.getElementById("stage-banner");

  const touchLeftBtn = document.getElementById("touch-left");
  const touchRightBtn = document.getElementById("touch-right");
  const touchFireBtn = document.getElementById("touch-fire");

  // --------------------------------------------------------------------------
  // Logical Coordinate Systems (Classic 3:4 vs Widescreen 16:9)
  // --------------------------------------------------------------------------
  const MODES = {
    classic: {
      id: "classic",
      label: "MODE: CLASSIC 3:4",
      width: 600,
      height: 800,
      cols: 10,
      spacingX: 52,
      spacingY: 46,
      startY: 112,
      maxBullets: 2
    },
    widescreen: {
      id: "widescreen",
      label: "MODE: WIDE 16:9",
      width: 1280,
      height: 720,
      cols: 16,
      spacingX: 62,
      spacingY: 46,
      startY: 98,
      maxBullets: 2
    }
  };

  // --------------------------------------------------------------------------
  // Retro 16x16 Pixel-Art Sprite Matrices (2-Frame Wing Animation)
  // --------------------------------------------------------------------------
  const SPRITES = {
    // Player Starfighter (White hull, Red wing accents, Blue cockpit)
    player: [
      ".......WW.......",
      ".......WW.......",
      "......WWWW......",
      "......WWWW......",
      "......WBBW......",
      ".....WWBBWW.....",
      ".....WWWWWW.....",
      "..R..WWWWWW..R..",
      "..R.WWWRRWWW.R..",
      "..WWWWWRRWWWWW..",
      ".WWWWWWWWWWWWWW.",
      "WWRWWWWWWWWWWWRW",
      "WWRWW.WWWW.WWRWW",
      "WW....WWWW....WW",
      "......R..R......",
      "................"
    ],
    playerCaptured: [
      ".......RR.......",
      ".......RR.......",
      "......RRRR......",
      "......RRRR......",
      "......RYYR......",
      ".....RRYYRR.....",
      ".....RRRRRR.....",
      "..Y..RRRRRR..Y..",
      "..Y.RRRYYRRR.Y..",
      "..RRRRRYYRRRRR..",
      ".RRRRRRRRRRRRRR.",
      "RRYRRRRRRRRRRYRR",
      "RRYRR.RRRR.RRYRR",
      "RR....RRRR....RR",
      "......Y..Y......",
      "................"
    ],

    // Commander Flagship — Full Health (Green/Teal wings, Yellow crest, Red eyes)
    flagshipFull: [
      [
        "....YY....YY....",
        ".....YY..YY.....",
        "....GGGGGGGG....",
        "...GGRRGGGGRRG...",
        "..GGGGGGGGGGGG..",
        ".GGGGYYGGGGYYGG.",
        "GGGGYYYYGGYYYYGG",
        "GGGGYYYYGGYYYYGG",
        "GGGGGGGGGGGGGGGG",
        ".GGGG.GGGG.GGGG.",
        ".GGG..GGGG..GGG.",
        "..G...G..G...G..",
        "......Y..Y......",
        "................"
      ],
      [
        "....YY....YY....",
        ".....YY..YY.....",
        "....GGGGGGGG....",
        "...GGRRGGGGRRG...",
        "..GGGGGGGGGGGG..",
        "..GGGYYGGGGYYG..",
        "..GGYYYYGGYYYY..",
        "..GGGGGGGGGGGG..",
        "...GGGGGGGGGG...",
        "...GGG.GG.GGG...",
        "....G..GG..G....",
        ".......YY.......",
        "................",
        "................"
      ]
    ],

    // Commander Flagship — Damaged (Blue/Purple hull, Magenta crest, Yellow eyes)
    flagshipDamaged: [
      [
        "....MM....MM....",
        ".....MM..MM.....",
        "....BBBBBBBB....",
        "...BBYYBBBBYYB...",
        "..BBBBBBBBBBBB..",
        ".BBBBMMBBBBMMBB.",
        "BBBBMMMMBBMMMMBB",
        "BBBBMMMMBBMMMMBB",
        "BBBBBBBBBBBBBBBB",
        ".BBBB.BBBB.BBBB.",
        ".BBB..BBBB..BBB.",
        "..B...B..B...B..",
        "......M..M......",
        "................"
      ],
      [
        "....MM....MM....",
        ".....MM..MM.....",
        "....BBBBBBBB....",
        "...BBYYBBBBYYB...",
        "..BBBBBBBBBBBB..",
        "..BBBMMBBBBMMB..",
        "..BBMMMMBBMMMM..",
        "..BBBBBBBBBBBB..",
        "...BBBBBBBBBB...",
        "...BBB.BB.BBB...",
        "....B..BB..B....",
        ".......MM.......",
        "................",
        "................"
      ]
    ],

    // Escort Butterfly (Red/Crimson wings, Yellow inner patterns, Cyan body)
    escort: [
      [
        "...R........R...",
        "....R..CC..R....",
        ".RRRR.CCCC.RRRR.",
        "RRYYRRRRRRRRYYRR",
        "RYYYYRRRRRRYYYYR",
        "RRYYRRRRRRRRYYRR",
        ".RRRRRCCCCRRRRR.",
        "..RRRRCCCCRRRR..",
        "...RR..CC..RR...",
        "..RR...CC...RR..",
        ".RR..........RR.",
        "................"
      ],
      [
        "....R......R....",
        ".....R.CC.R.....",
        "...RRRCCCCRRR...",
        "..RYYRRRRRRYYR..",
        "..RYYYRRRRYYYR..",
        "..RYYRRRRRRYYR..",
        "...RRRCCCCRRR...",
        "....RRCCCCRR....",
        "....R..CC..R....",
        "...R...CC...R...",
        "................",
        "................"
      ]
    ],

    // Wasp Drone (Yellow/Gold wings, Blue thorax, Red eyes)
    drone: [
      [
        ".....Y....Y.....",
        "......Y..Y......",
        ".....BBBBBB.....",
        "....BBRRRBBRB...",
        ".YYYYBBBBBBYYYY.",
        "YYYYYYBBBBYYYYYY",
        "YYYY..BBBB..YYYY",
        ".YY...BBBB...YY.",
        "......B..B......",
        ".....Y....Y.....",
        "................",
        "................"
      ],
      [
        ".....Y....Y.....",
        "......Y..Y......",
        ".....BBBBBB.....",
        "....BBRRRBBRB...",
        "...YYYBBBBYYY...",
        "..YYYYBBBBYYYY..",
        "...YY.BBBB.YY...",
        "......BBBB......",
        "......B..B......",
        ".....Y....Y.....",
        "................",
        "................"
      ]
    ]
  };

  const PALETTE = {
    W: "#f5f8ff", // Crisp White
    R: "#ff3355", // Arcade Red
    B: "#3b8cff", // Royal / Electric Blue
    C: "#38f2ff", // Bright Cyan
    G: "#2ee67a", // Commander Emerald Green
    Y: "#ffd83b", // Arcade Gold Yellow
    M: "#d946ef"  // Damaged Commander Magenta
  };

  // Pre-render crisp offscreen pixel canvases for maximum performance
  const spriteCache = {};

  function buildSpriteCanvas(matrix, pixelSize = 2.4) {
    pixelSize *= 1.2;
    const rows = matrix.length;
    const cols = matrix[0].length;
    const off = document.createElement("canvas");
    off.width = Math.ceil(cols * pixelSize);
    off.height = Math.ceil(rows * pixelSize);
    const octx = off.getContext("2d");

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const ch = matrix[r][c];
        if (ch !== "." && PALETTE[ch]) {
          octx.fillStyle = PALETTE[ch];
          octx.fillRect(
            Math.floor(c * pixelSize),
            Math.floor(r * pixelSize),
            Math.ceil(pixelSize),
            Math.ceil(pixelSize)
          );
        }
      }
    }
    return off;
  }

  function initSpriteCache() {
    spriteCache.player = buildSpriteCanvas(SPRITES.player, 2.5);
    spriteCache.playerCaptured = buildSpriteCanvas(SPRITES.playerCaptured, 2.3);
    spriteCache.flagshipFull = [
      buildSpriteCanvas(SPRITES.flagshipFull[0], 2.3),
      buildSpriteCanvas(SPRITES.flagshipFull[1], 2.3)
    ];
    spriteCache.flagshipDamaged = [
      buildSpriteCanvas(SPRITES.flagshipDamaged[0], 2.3),
      buildSpriteCanvas(SPRITES.flagshipDamaged[1], 2.3)
    ];
    spriteCache.escort = [
      buildSpriteCanvas(SPRITES.escort[0], 2.2),
      buildSpriteCanvas(SPRITES.escort[1], 2.2)
    ];
    spriteCache.drone = [
      buildSpriteCanvas(SPRITES.drone[0], 2.1),
      buildSpriteCanvas(SPRITES.drone[1], 2.1)
    ];
  }

  initSpriteCache();

  const mirror = (half) => half.map((row) => row + [...row].reverse().join(""));
  const flap = (m) => m.map((row, r) => {
    const above = m[(r + m.length - 1) % m.length];
    return above.slice(0, 3) + row.slice(3, -3) + above.slice(-3);
  });
  const VARIANTS = {
    scorpion: mirror(["YY......", "Y.Y.....", "Y..Y...R", "....Y.RR", ".....YYY", "YY..YYYY", "..YYYYBB", "....YYYY", "..YY.YYY", ".Y..Y.YY", "Y......Y", "........"]),
    beetle: mirror(["....G...", ".....G..", "....GGGG", "..GGGRGG", ".GGBGGGG", "GGBBGGGY", "GGBBGGGY", "GGGBGGGY", ".GGGGGGY", "..Y.GGG.", ".Y....Y.", "........"]),
    moth: mirror(["........", "MM......", "MMMM...C", "MWMMM..C", "MWWMMMCC", "MMMMMMCC", ".MMMMMWC", "..MMMMCC", "..MMM.CC", ".MMM...C", ".M......", "........"]),
    ray: mirror([".......C", "......CC", ".....CBC", "....CBBC", "...CBBRR", "..CBBBBR", ".CBBBBBB", "CBBCCBBB", "CC....CB", "C......C", ".......C", "........"])
  };
  const SETS = [
    { escort: null, drone: null },
    { escort: "scorpion", drone: "beetle" },
    { escort: "moth", drone: "ray" }
  ];
  const TINTS = [
    {},
    { R: "#38f2ff", Y: "#ff5ad1", B: "#2ee67a", G: "#ff8a2a", M: "#ffd83b" },
    { R: "#2ee67a", Y: "#ff8a2a", B: "#d946ef", G: "#3b8cff", M: "#ff3355" }
  ];
  const BASE_PALETTE = { ...PALETTE };

  function setSpriteSet(stage) {
    const step = Math.floor((stage - 1) / 2);
    const set = SETS[step % SETS.length];
    Object.assign(PALETTE, BASE_PALETTE, TINTS[Math.floor(step / SETS.length) % TINTS.length]);
    const make = (name, size) => {
      const frames = set[name]
        ? [VARIANTS[set[name]], flap(VARIANTS[set[name]])]
        : SPRITES[name];
      return frames.map((m) => buildSpriteCanvas(m, size));
    };
    spriteCache.escort = make("escort", 2.2);
    spriteCache.drone = make("drone", 2.1);
    spriteCache.flagshipFull = SPRITES.flagshipFull.map((m) => buildSpriteCanvas(m, 2.3));
    spriteCache.flagshipDamaged = SPRITES.flagshipDamaged.map((m) => buildSpriteCanvas(m, 2.3));
    Object.assign(PALETTE, BASE_PALETTE);
  }

  // --------------------------------------------------------------------------
  // Retro Web Audio Chiptune Synthesizer (Zero External Audio Files Needed)
  // --------------------------------------------------------------------------
  class ArcadeAudio {
    constructor() {
      this.ctx = null;
      this.enabled = true;
      this.bgmTimer = null;
      this.bgmStep = 0;
    }

    init() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume();
      }
    }

    toggle() {
      this.enabled = !this.enabled;
      if (!this.enabled) {
        this.stopAmbientPulse();
      } else if (state.running && !state.paused) {
        this.startAmbientPulse();
      }
      return this.enabled;
    }

    playTone(freq, duration, type = "square", volume = 0.12, slideTo = null, delay = 0) {
      if (!this.enabled) return;
      this.init();
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
      }

      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + duration);
    }

    playNoise(duration, volume = 0.18) {
      if (!this.enabled) return;
      this.init();
      const bufferSize = Math.floor(this.ctx.sampleRate * duration);
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = 600;

      const gain = this.ctx.createGain();
      const now = this.ctx.currentTime;
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);

      noise.start(now);
    }

    voice(steps, step, volume = 0.1, delay = 0, duty = 0.25) {
      if (!this.enabled || !this.ctx) return;
      const t = this.ctx.currentTime + delay;
      const real = new Float32Array(16), imag = new Float32Array(16);
      for (let n = 1; n < 16; n++) imag[n] = Math.sin(Math.PI * n * duty) / n;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.setPeriodicWave(this.ctx.createPeriodicWave(real, imag));
      steps.forEach((f, i) => osc.frequency.setValueAtTime(f || 1, t + i * step));
      steps.forEach((f, i) => gain.gain.setValueAtTime(f ? volume : 0, t + i * step));
      gain.gain.setValueAtTime(0, t + steps.length * step);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + steps.length * step + 0.02);
    }

    sweep(from, to, count, wobble = 1) {
      return Array.from({ length: count }, (_, i) =>
        from * Math.pow(to / from, i / count) * (i % 2 ? wobble : 1));
    }

    shoot() {
      if (!this.enabled || !this.ctx) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(980, t);
      osc.frequency.exponentialRampToValueAtTime(260, t + 0.09);
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.11);
    }
    enemyHit() {
      this.voice([523, 784, 523, 784, 1047], 0.028, 0.1, 0, 0.5);
    }
    enemyDestroy() {
      this.voice(this.sweep(1400, 180, 16, 1.9), 0.016, 0.1, 0, 0.125);
      this.playNoise(0.1, 0.07);
    }
    playerExplosion() {
      this.playNoise(0.9, 0.26);
      this.voice(this.sweep(320, 40, 30, 0.6), 0.03, 0.14, 0, 0.5);
    }
    diveSwoop() {
      this.voice(this.sweep(1500, 320, 60, 1.06), 0.018, 0.05, 0, 0.5);
    }
    tractorBeam() {
      for (let i = 0; i < 9; i++) {
        this.voice(this.sweep(280, 760, 10, 1.25), 0.022, 0.07, i * 0.24);
      }
    }
    tune(notes, beat, volume = 0.09) {
      this.voice(notes, beat, volume);
      this.voice(notes.map((n) => n / 2), beat, volume * 0.7, 0, 0.5);
    }
    captureSuccess() {
      this.tune([740, 698, 622, 0, 587, 554, 466, 0, 440, 415, 370, 370], 0.1);
    }
    rescueFanfare() {
      this.tune([587, 740, 880, 740, 880, 1175, 0, 988, 1175, 1480, 1480], 0.09);
    }
    stageStartJingle() {
      this.tune([466, 587, 698, 932, 0, 880, 698, 880, 1047, 0, 932, 1175, 1397, 1175, 1865, 1865], 0.11);
    }
    challengePerfectJingle() {
      this.tune([784, 988, 1175, 988, 1175, 1568, 0, 1319, 1568, 1976, 1976, 1976], 0.08);
    }
    gameOverJingle() {
      this.tune([698, 0, 587, 0, 466, 523, 440, 0, 349, 349, 349], 0.14);
    }
    startAmbientPulse() {}
    stopAmbientPulse() {}
  }

  const audio = new ArcadeAudio();

  // --------------------------------------------------------------------------
  // Game State (Tuned to Authentic Classic Arcade Pacing)
  // --------------------------------------------------------------------------
  const STORAGE_KEY = "star_swarm_high_score_v1";

  const state = {
    mode: MODES.classic,
    running: false,
    paused: false,
    score: 0,
    highScore: parseInt(localStorage.getItem(STORAGE_KEY) || "20000", 10),
    stage: 1,
    lives: 3,
    extraLifeAwarded: false,
    isChallengeStage: false,
    challengeHits: 0,
    challengeTotal: 0,
    stageClearTimer: 0,
    bannerTimer: 0,
    formationTimer: 0,
    attackCooldown: 2.6,
    stars: [],
    bullets: [],
    enemyBullets: [],
    enemies: [],
    particles: [],
    floatingTexts: [],
    capturedFighter: null,
    player: {
      x: 300,
      y: 730,
      width: 36,
      height: 36,
      speed: 280,
      dual: false,
      invulnTimer: 0,
      respawnTimer: 0,
      captured: false,
      fireCooldown: 0
    },
    keys: {
      left: false,
      right: false,
      fire: false
    }
  };

  // --------------------------------------------------------------------------
  // Responsive Canvas Resizing (Maximizes Viewport on All Screens)
  // --------------------------------------------------------------------------
  function resizeCanvas() {
    const rect = viewportWrapper.getBoundingClientRect();
    const availW = Math.max(240, rect.width - 12);
    const availH = Math.max(240, rect.height - 12);

    const targetRatio = state.mode.width / state.mode.height;
    let displayW = availW;
    let displayH = displayW / targetRatio;

    if (displayH > availH) {
      displayH = availH;
      displayW = displayH * targetRatio;
    }

    canvas.width = state.mode.width;
    canvas.height = state.mode.height;
    canvas.style.width = `${Math.floor(displayW)}px`;
    canvas.style.height = `${Math.floor(displayH)}px`;
  }

  window.addEventListener("resize", resizeCanvas);

  // --------------------------------------------------------------------------
  // Starfield Background
  // --------------------------------------------------------------------------
  function initStars() {
    const count = state.mode.id === "widescreen" ? 130 : 80;
    const colors = ["#ffffff", "#7ce8ff", "#ffd86b", "#ff7b9c", "#9daeff"];
    state.stars = [];
    for (let i = 0; i < count; i++) {
      state.stars.push({
        x: Math.random() * state.mode.width,
        y: Math.random() * state.mode.height,
        size: Math.random() < 0.25 ? 2.5 : 1.5,
        speed: 28 + Math.random() * 85,
        color: colors[i % colors.length],
        twinkle: Math.random() * Math.PI * 2
      });
    }
  }

  // --------------------------------------------------------------------------
  // Pixel-Art Sprite Renderer
  // --------------------------------------------------------------------------
  function drawFighter(x, y, isCapturedTint = false, spin = 0) {
    const sprite = isCapturedTint ? spriteCache.playerCaptured : spriteCache.player;
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    ctx.rotate(spin);
    ctx.drawImage(sprite, -sprite.width / 2, -sprite.height / 2);

    // Subtle animated engine exhaust
    if (Math.random() > 0.3) {
      ctx.fillStyle = "#ffd83b";
      ctx.fillRect(-5, sprite.height / 2 - 4, 3, 4);
      ctx.fillRect(2, sprite.height / 2 - 4, 3, 4);
    }
    ctx.restore();
  }

  function drawEnemySprite(enemy, time) {
    const frame = Math.floor(time * 3.5 + enemy.id * 0.5) % 2;
    let sprite;

    if (enemy.type === "flagship") {
      sprite = enemy.hp > 1 ? spriteCache.flagshipFull[frame] : spriteCache.flagshipDamaged[frame];
    } else if (enemy.type === "escort") {
      sprite = spriteCache.escort[frame];
    } else {
      sprite = spriteCache.drone[frame];
    }

    ctx.save();
    ctx.translate(Math.round(enemy.x), Math.round(enemy.y));
    ctx.rotate(enemy.angle);
    ctx.drawImage(sprite, -sprite.width / 2, -sprite.height / 2);
    ctx.restore();
  }

  // --------------------------------------------------------------------------
  // HUD & Score Updates
  // --------------------------------------------------------------------------
  function addScore(points) {
    state.score += points;
    if (state.score > state.highScore) {
      state.highScore = state.score;
      localStorage.setItem(STORAGE_KEY, String(state.highScore));
    }
    if (!state.extraLifeAwarded && state.score >= 20000) {
      state.extraLifeAwarded = true;
      state.lives++;
      audio.rescueFanfare();
      spawnFloatingText(state.player.x, state.player.y - 30, "1UP!", "#3bff88");
    }
    updateHUD();
  }

  function updateHUD() {
    scoreEl.textContent = String(state.score).padStart(6, "0");
    highScoreEl.textContent = String(state.highScore).padStart(6, "0");
    stageNumEl.textContent = String(state.stage).padStart(2, "0");

    const icon = spriteCache.player.toDataURL();
    livesDisplayEl.innerHTML = "SHIPS:" + `<img class="life-icon" src="${icon}" alt="ship">`.repeat(Math.max(0, state.lives));

    const flags = Math.floor(state.stage / 5);
    const stars = state.stage % 5;
    badgesDisplayEl.textContent = `SECTOR RANK: ${"★".repeat(flags)}${"✦".repeat(stars)}`;
  }

  function showBanner(text, duration = 2.0) {
    stageBannerEl.textContent = text;
    stageBannerEl.classList.remove("hidden");
    state.bannerTimer = duration;
  }

  function spawnFloatingText(x, y, text, color = "#ffd83b") {
    state.floatingTexts.push({
      x,
      y,
      text,
      color,
      life: 1.0
    });
  }

  function spawnExplosion(x, y, baseColor = "#ffd83b", count = 18) {
    const palette = [baseColor, "#ffffff", "#ff3b5c", "#38f2ff"];
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 50 + Math.random() * 170;
      state.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0.35 + Math.random() * 0.35,
        maxLife: 0.7,
        size: 2.5 + Math.random() * 2.5,
        color: palette[i % palette.length]
      });
    }
  }

  // --------------------------------------------------------------------------
  // Stage & Wave Builder (Balanced Pacing for Classic & Widescreen)
  // --------------------------------------------------------------------------
  function buildStage(stageNumber) {
    setSpriteSet(stageNumber);
    state.enemies = [];
    state.bullets = [];
    state.enemyBullets = [];
    state.isChallengeStage = stageNumber % 3 === 0;
    state.challengeHits = 0;

    const cols = state.mode.cols;
    const totalW = (cols - 1) * state.mode.spacingX;
    const offsetX = (state.mode.width - totalW) / 2;

    const rows = [
      { type: "flagship", count: Math.max(4, Math.floor(cols * 0.4)), hp: 2, basePts: 150, divePts: 400 },
      { type: "escort", count: Math.max(6, Math.floor(cols * 0.8)), hp: 1, basePts: 80, divePts: 160 },
      { type: "escort", count: Math.max(6, Math.floor(cols * 0.8)), hp: 1, basePts: 80, divePts: 160 },
      { type: "drone", count: cols, hp: 1, basePts: 50, divePts: 100 },
      { type: "drone", count: cols, hp: 1, basePts: 50, divePts: 100 }
    ];

    let idCounter = 1;
    rows.forEach((rowCfg, rIdx) => {
      const rowOffset = ((cols - rowCfg.count) * state.mode.spacingX) / 2;
      for (let c = 0; c < rowCfg.count; c++) {
        const homeX = offsetX + rowOffset + c * state.mode.spacingX;
        const homeY = state.mode.startY + rIdx * state.mode.spacingY;

        const side = (rIdx + c) % 2 === 0 ? -1 : 1;
        const entryStartX = state.mode.width * 0.5 + side * (state.mode.width * 0.45);
        const entryStartY = -40 - (rIdx * 6 + c) * 18;

        state.enemies.push({
          id: idCounter++,
          type: rowCfg.type,
          hp: state.isChallengeStage ? 1 : rowCfg.hp,
          basePts: rowCfg.basePts,
          divePts: rowCfg.divePts,
          homeX,
          homeY,
          x: entryStartX,
          y: entryStartY,
          angle: 0,
          mode: "entering",
          entryProgress: 0,
          entryDelay: rIdx * 0.35 + c * 0.08,
          diveTime: 0,
          diveStartX: 0,
          diveStartY: 0,
          diveTargetX: 0,
          beamTimer: 0,
          hasFiredOnDive: false,
          carryingFighter: false
        });
      }
    });

    if (state.capturedFighter) {
      const flagship = state.enemies.find((e) => e.type === "flagship");
      if (flagship) {
        flagship.carryingFighter = true;
        state.capturedFighter.enemyId = flagship.id;
      } else {
        state.capturedFighter = null;
      }
    }

    state.challengeTotal = state.enemies.length;
    state.attackCooldown = Math.max(1.2, 3.2 - stageNumber * 0.14);

    if (state.isChallengeStage) {
      showBanner(`CHALLENGING STAGE ${stageNumber}`, 2.2);
    } else {
      showBanner(`STAGE ${stageNumber}`, 1.8);
    }
    audio.stageStartJingle();
    updateHUD();
  }

  // --------------------------------------------------------------------------
  // Player Controls & Firing
  // --------------------------------------------------------------------------
  function resetPlayerPosition() {
    state.player.x = state.mode.width / 2;
    state.player.y = state.mode.height - 54;
    state.player.invulnTimer = 2.4;
    state.player.captured = false;
  }

  function firePlayerWeapon() {
    if (!state.running || state.paused || state.player.respawnTimer > 0 || state.player.captured) {
      return;
    }
    if (state.player.fireCooldown > 0) return;

    const shots = state.mode.maxBullets + (state.isChallengeStage ? 2 : 0);
    const maxActive = state.player.dual ? shots * 2 : shots;
    if (state.bullets.length >= maxActive) return;

    const bulletSpeed = 720;
    if (state.player.dual) {
      state.bullets.push(
        { x: state.player.x - 16, y: state.player.y - 18, vy: -bulletSpeed },
        { x: state.player.x + 16, y: state.player.y - 18, vy: -bulletSpeed }
      );
    } else {
      state.bullets.push({
        x: state.player.x,
        y: state.player.y - 20,
        vy: -bulletSpeed
      });
    }

    state.player.fireCooldown = 0.18;
    audio.shoot();
  }

  // --------------------------------------------------------------------------
  // Enemy AI & Attack Patterns (Classic Arcade Rhythm)
  // --------------------------------------------------------------------------
  function launchEnemyAttack() {
    const formationEnemies = state.enemies.filter((e) => e.mode === "formation");
    if (formationEnemies.length === 0) return;

    // Limit maximum simultaneous divers so the screen isn't overwhelming
    const activeDivers = state.enemies.filter((e) => e.mode === "diving" || e.mode === "beam").length;
    const maxDivers = state.mode.id === "widescreen" ? 5 : 3;
    if (activeDivers >= maxDivers) return;

    const attacker = formationEnemies[Math.floor(Math.random() * formationEnemies.length)];

    const canTractorBeam =
      !state.isChallengeStage &&
      attacker.type === "flagship" &&
      !state.player.dual &&
      !state.capturedFighter &&
      !attacker.carryingFighter &&
      Math.random() < 0.32;

    attacker.mode = canTractorBeam ? "beam" : "diving";
    attacker.diveTime = 0;
    attacker.diveStartX = attacker.x;
    attacker.diveStartY = attacker.y;
    attacker.diveTargetX = state.player.x;
    attacker.beamTimer = 0;
    attacker.hasFiredOnDive = false;

    audio.diveSwoop();
  }

  function updateEnemies(dt) {
    state.formationTimer += dt;
    // Gentle, classic horizontal sway & breathing pulse
    const swayX = Math.sin(state.formationTimer * 1.15) * (state.mode.id === "widescreen" ? 36 : 18);
    const pulseScale = 1 + Math.sin(state.formationTimer * 2.1) * 0.022;
    const centerX = state.mode.width / 2;

    if (!state.isChallengeStage) {
      state.attackCooldown -= dt;
      if (state.attackCooldown <= 0) {
        launchEnemyAttack();
        if (state.stage >= 3 && Math.random() < 0.35) {
          launchEnemyAttack();
        }
        state.attackCooldown = Math.max(1.15, 3.0 - state.stage * 0.14);
      }
    }

    for (let i = state.enemies.length - 1; i >= 0; i--) {
      const e = state.enemies[i];
      const targetHomeX = centerX + (e.homeX - centerX) * pulseScale + swayX;
      const targetHomeY = e.homeY;

      if (e.mode === "entering") {
        if (e.entryDelay > 0) {
          e.entryDelay -= dt;
          continue;
        }
        e.entryProgress += dt * (state.isChallengeStage ? 0.85 : 0.95);
        const t = Math.min(1, e.entryProgress);
        const loopOffset = Math.sin(t * Math.PI * 2) * 85;
        e.x = e.x + (targetHomeX + loopOffset * (1 - t) - e.x) * Math.min(1, dt * 4.5);
        e.y = e.y + (targetHomeY - e.y) * Math.min(1, dt * 4.5);
        e.angle = (1 - t) * Math.PI * 2;

        if (t >= 1 && Math.hypot(targetHomeX - e.x, targetHomeY - e.y) < 6) {
          e.x = targetHomeX;
          e.y = targetHomeY;
          e.angle = 0;
          if (state.isChallengeStage) {
            e.mode = "diving";
            e.holdTimer = Math.random() * 2.6;
            e.diveTime = 0;
            e.diveStartX = e.x;
            e.diveStartY = e.y;
            e.diveTargetX = state.mode.width - e.x;
          } else {
            e.mode = "formation";
          }
        }
      } else if (e.mode === "formation") {
        e.x += (targetHomeX - e.x) * Math.min(1, dt * 8);
        e.y += (targetHomeY - e.y) * Math.min(1, dt * 8);
        e.angle = 0;
      } else if (e.mode === "diving") {
        if (e.holdTimer > 0) {
          e.holdTimer -= dt;
          e.x = targetHomeX;
          e.y = targetHomeY;
          continue;
        }
        e.diveTime += dt;
        // Smoother, more readable dive velocity
        const speedY = state.isChallengeStage ? 105 : 175 + state.stage * 11;
        const prevX = e.x;
        const prevY = e.y;

        e.y += speedY * dt;
        e.x =
          e.diveStartX +
          (e.diveTargetX - e.diveStartX) * Math.min(1, e.diveTime * 0.45) +
          Math.sin(e.diveTime * (state.isChallengeStage ? 2.4 : 3.6)) * (state.isChallengeStage ? 45 : 65);

        e.angle = Math.atan2(e.y - prevY, e.x - prevX) - Math.PI / 2;

        if (!state.isChallengeStage && !e.hasFiredOnDive && e.y > state.mode.height * 0.34) {
          e.hasFiredOnDive = true;
          const aimAngle = Math.atan2(state.player.y - e.y, state.player.x - e.x);
          const projSpeed = 215 + state.stage * 9;
          state.enemyBullets.push({
            x: e.x,
            y: e.y + 12,
            vx: Math.cos(aimAngle) * projSpeed,
            vy: Math.sin(aimAngle) * projSpeed
          });
        }

        if (e.y > state.mode.height + 30) {
          if (state.isChallengeStage) {
            state.enemies.splice(i, 1);
            continue;
          } else {
            e.y = -24;
            e.x = targetHomeX;
            e.mode = "formation";
            e.angle = 0;
          }
        }
      } else if (e.mode === "beam") {
        const stopY = state.mode.height - 220;
        if (e.y < stopY && e.beamTimer === 0) {
          e.y += 165 * dt;
          e.x += (e.diveTargetX - e.x) * Math.min(1, dt * 2.5);
        } else {
          if (e.beamTimer === 0) {
            audio.tractorBeam();
          }
          e.beamTimer += dt;
          e.angle = 0;

          if (
            e.beamTimer > 0.4 &&
            e.beamTimer < 2.4 &&
            state.player.respawnTimer <= 0 &&
            state.player.invulnTimer <= 0 &&
            !state.player.dual &&
            !state.player.captured &&
            Math.abs(state.player.x - e.x) < 34
          ) {
            state.player.captured = true;
            e.carryingFighter = true;
            state.capturedFighter = {
              enemyId: e.id,
              x: state.player.x,
              y: state.player.y,
              fromX: state.player.x,
              fromY: state.player.y,
              t: 0,
              spin: 0
            };
            audio.captureSuccess();
            showBanner("FIGHTER CAPTURED!", 1.8);
            state.lives--;
            updateHUD();

            state.captureOver = state.lives <= 0;
            state.player.respawnTimer = 3.4;
          }

          if (state.capturedFighter && state.capturedFighter.enemyId === e.id && state.capturedFighter.t < 1) {
            e.beamTimer = Math.min(e.beamTimer, 1.4);
          }

          if (e.beamTimer >= 2.6) {
            e.mode = "diving";
            e.diveTime = 0.5;
            e.diveStartX = e.x;
            e.diveTargetX = e.x;
          }
        }
      }

      if (e.carryingFighter && state.capturedFighter) {
        const f = state.capturedFighter;
        if (f.t < 1) {
          f.t = Math.min(1, f.t + dt / 2);
          f.x = f.fromX + (e.x - f.fromX) * f.t;
          f.y = f.fromY + (e.y - 34 - f.fromY) * f.t;
          f.spin = f.t * Math.PI * 8;
        } else {
          f.x = e.x;
          f.y = e.y - 34;
          f.spin = 0;
        }
      }
    }
  }

  // --------------------------------------------------------------------------
  // Collision Detection
  // --------------------------------------------------------------------------
  function handleCollisions() {
    for (let b = state.bullets.length - 1; b >= 0; b--) {
      const bullet = state.bullets[b];
      let bulletConsumed = false;

      const captive = state.capturedFighter;
      if (
        captive &&
        captive.t >= 1 &&
        Math.abs(bullet.x - captive.x) < 18 &&
        Math.abs(bullet.y - captive.y) < 18
      ) {
        const idx = state.enemies.findIndex((en) => en.id === captive.enemyId);
        if (idx >= 0) {
          const holder = state.enemies[idx];
          const pts = holder.mode === "formation" ? holder.basePts : holder.divePts;
          addScore(pts + 1000);
          spawnFloatingText(holder.x, holder.y, `+${pts + 1000}`);
          spawnExplosion(holder.x, holder.y, "#2ee67a");
          state.enemies.splice(idx, 1);
          state.capturedFighter = null;
          state.player.dual = true;
          audio.enemyDestroy();
          audio.rescueFanfare();
          showBanner("DUAL FIGHTER RESCUED!", 2.0);
          state.bullets.splice(b, 1);
          continue;
        }
      }

      for (let eIdx = state.enemies.length - 1; eIdx >= 0; eIdx--) {
        const enemy = state.enemies[eIdx];
        if (
          Math.abs(bullet.x - enemy.x) < (state.isChallengeStage ? 26 : 18) &&
          Math.abs(bullet.y - enemy.y) < (state.isChallengeStage ? 24 : 16)
        ) {
          bulletConsumed = true;
          enemy.hp -= state.isChallengeStage ? enemy.hp : 1;

          if (enemy.hp <= 0) {
            const pts = enemy.mode === "formation" ? enemy.basePts : enemy.divePts;
            addScore(pts);
            spawnFloatingText(enemy.x, enemy.y, `+${pts}`);
            spawnExplosion(
              enemy.x,
              enemy.y,
              enemy.type === "flagship" ? "#2ee67a" : enemy.type === "escort" ? "#ff3355" : "#ffd83b"
            );
            audio.enemyDestroy();

            if (state.isChallengeStage) {
              state.challengeHits++;
            }

            if (enemy.carryingFighter && state.capturedFighter) {
              state.capturedFighter = null;
              state.player.dual = true;
              audio.rescueFanfare();
              showBanner("DUAL FIGHTER RESCUED!", 2.0);
              addScore(1000);
            }

            state.enemies.splice(eIdx, 1);
          } else {
            audio.enemyHit();
            spawnExplosion(enemy.x, enemy.y, "#38f2ff", 6);
          }
          break;
        }
      }

      if (bulletConsumed) {
        state.bullets.splice(b, 1);
      }
    }

    if (
      state.player.respawnTimer > 0 ||
      state.player.invulnTimer > 0 ||
      state.player.captured ||
      state.isChallengeStage
    ) {
      return;
    }

    const hitPlayer = () => {
      spawnExplosion(state.player.x, state.player.y, "#38f2ff", 28);
      audio.playerExplosion();

      if (state.player.dual) {
        state.player.dual = false;
        state.player.invulnTimer = 2.0;
        showBanner("WINGMAN LOST", 1.2);
        return;
      }

      state.lives--;
      updateHUD();
      if (state.lives <= 0) {
        triggerGameOver();
      } else {
        state.player.respawnTimer = 1.6;
      }
    };

    const hitWidth = state.player.dual ? 28 : 14;
    for (let i = state.enemyBullets.length - 1; i >= 0; i--) {
      const eb = state.enemyBullets[i];
      if (Math.abs(eb.x - state.player.x) < hitWidth && Math.abs(eb.y - state.player.y) < 16) {
        state.enemyBullets.splice(i, 1);
        hitPlayer();
        return;
      }
    }

    for (let i = state.enemies.length - 1; i >= 0; i--) {
      const en = state.enemies[i];
      if (Math.abs(en.x - state.player.x) < hitWidth + 10 && Math.abs(en.y - state.player.y) < 18) {
        spawnExplosion(en.x, en.y, "#ffd83b", 16);
        state.enemies.splice(i, 1);
        hitPlayer();
        return;
      }
    }
  }

  // --------------------------------------------------------------------------
  // Main Update & Render Loop
  // --------------------------------------------------------------------------
  let lastTimestamp = 0;

  function update(dt) {
    for (const star of state.stars) {
      star.y += star.speed * dt;
      star.twinkle += dt * 4;
      if (star.y > state.mode.height) {
        star.y = 0;
        star.x = Math.random() * state.mode.width;
      }
    }

    if (!state.running || state.paused) return;

    if (state.bannerTimer > 0) {
      state.bannerTimer -= dt;
      if (state.bannerTimer <= 0) {
        stageBannerEl.classList.add("hidden");
      }
    }

    if (state.player.fireCooldown > 0) state.player.fireCooldown -= dt;
    if (state.player.invulnTimer > 0) state.player.invulnTimer -= dt;

    if (state.player.respawnTimer > 0) {
      state.player.respawnTimer -= dt;
      if (state.player.respawnTimer <= 0) {
        resetPlayerPosition();
      }
    } else if (!state.player.captured) {
      const margin = state.player.dual ? 36 : 22;
      if (state.keys.left) {
        state.player.x = Math.max(margin, state.player.x - state.player.speed * dt);
      }
      if (state.keys.right) {
        state.player.x = Math.min(state.mode.width - margin, state.player.x + state.player.speed * dt);
      }
      if (state.keys.fire) {
        firePlayerWeapon();
      }
    }

    for (let i = state.bullets.length - 1; i >= 0; i--) {
      state.bullets[i].y += state.bullets[i].vy * dt;
      if (state.bullets[i].y < -20) {
        state.bullets.splice(i, 1);
      }
    }

    for (let i = state.enemyBullets.length - 1; i >= 0; i--) {
      const eb = state.enemyBullets[i];
      eb.x += eb.vx * dt;
      eb.y += eb.vy * dt;
      if (
        eb.y > state.mode.height + 20 ||
        eb.x < -20 ||
        eb.x > state.mode.width + 20
      ) {
        state.enemyBullets.splice(i, 1);
      }
    }

    updateEnemies(dt);
    if (state.captureOver && (!state.capturedFighter || state.capturedFighter.t >= 1)) {
      state.captureOver = false;
      triggerGameOver();
    }
    handleCollisions();

    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) {
        state.particles.splice(i, 1);
      }
    }

    for (let i = state.floatingTexts.length - 1; i >= 0; i--) {
      const ft = state.floatingTexts[i];
      ft.y -= 32 * dt;
      ft.life -= dt;
      if (ft.life <= 0) {
        state.floatingTexts.splice(i, 1);
      }
    }

    if (state.enemies.length === 0) {
      state.stageClearTimer += dt;
      if (state.stageClearTimer === dt && state.isChallengeStage) {
        const bonus = state.challengeHits * 200;
        addScore(bonus);
        if (state.challengeHits === state.challengeTotal) {
          addScore(10000);
          audio.challengePerfectJingle();
          showBanner(`PERFECT! +${bonus + 10000} PTS`, 2.2);
        } else {
          showBanner(`HITS: ${state.challengeHits}/${state.challengeTotal} (+${bonus})`, 2.0);
        }
      }

      if (state.stageClearTimer >= 2.2) {
        state.stageClearTimer = 0;
        state.stage++;
        buildStage(state.stage);
      }
    }
  }

  function render(timeSeconds) {
    ctx.clearRect(0, 0, state.mode.width, state.mode.height);

    for (const star of state.stars) {
      ctx.globalAlpha = 0.45 + 0.55 * Math.abs(Math.sin(star.twinkle));
      ctx.fillStyle = star.color;
      ctx.fillRect(star.x, star.y, star.size, star.size);
    }
    ctx.globalAlpha = 1;

    for (const enemy of state.enemies) {
      if (enemy.mode === "beam" && enemy.beamTimer > 0.2) {
        const beamH = Math.min(200, enemy.beamTimer * 240);
        const grad = ctx.createLinearGradient(enemy.x, enemy.y + 12, enemy.x, enemy.y + 12 + beamH);
        grad.addColorStop(0, "rgba(56, 242, 255, 0.55)");
        grad.addColorStop(1, "rgba(46, 230, 122, 0.08)");

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(enemy.x - 10, enemy.y + 12);
        ctx.lineTo(enemy.x + 10, enemy.y + 12);
        ctx.lineTo(enemy.x + 36, enemy.y + 12 + beamH);
        ctx.lineTo(enemy.x - 36, enemy.y + 12 + beamH);
        ctx.closePath();
        ctx.fill();
      }
    }

    for (const enemy of state.enemies) {
      drawEnemySprite(enemy, timeSeconds);
    }

    if (state.capturedFighter) {
      drawFighter(state.capturedFighter.x, state.capturedFighter.y, true, state.capturedFighter.spin);
    }

    if (state.running && state.player.respawnTimer <= 0 && !state.player.captured) {
      const blinkSkip =
        state.player.invulnTimer > 0 && Math.floor(state.player.invulnTimer * 14) % 2 === 0;
      if (!blinkSkip) {
        if (state.player.dual) {
          drawFighter(state.player.x - 17, state.player.y, false);
          drawFighter(state.player.x + 17, state.player.y, false);
        } else {
          drawFighter(state.player.x, state.player.y, false);
        }
      }
    }

    ctx.fillStyle = "#38f2ff";
    for (const b of state.bullets) {
      ctx.fillRect(b.x - 2, b.y - 8, 4, 14);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(b.x - 1, b.y - 6, 2, 10);
      ctx.fillStyle = "#38f2ff";
    }

    for (const eb of state.enemyBullets) {
      ctx.fillStyle = "#ff3355";
      ctx.beginPath();
      ctx.arc(eb.x, eb.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffd83b";
      ctx.beginPath();
      ctx.arc(eb.x, eb.y, 2, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;

    ctx.font = "bold 14px 'Courier New', monospace";
    ctx.textAlign = "center";
    for (const ft of state.floatingTexts) {
      ctx.globalAlpha = Math.max(0, ft.life);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;
  }

  function gameLoop(timestamp) {
    const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000 || 0.016);
    lastTimestamp = timestamp;

    update(dt * Number(selectPaceEl.value));
    render(timestamp / 1000);
    requestAnimationFrame(gameLoop);
  }

  // --------------------------------------------------------------------------
  // Game Lifecycle & Mode Switching
  // --------------------------------------------------------------------------
  function setScreenMode(modeKey) {
    state.mode = MODES[modeKey] || MODES.classic;
    selectAspectEl.value = state.mode.id;
    resizeCanvas();
    initStars();

    state.player.x = Math.min(state.mode.width - 36, Math.max(36, state.player.x));
    state.player.y = state.mode.height - 54;

    if (state.enemies.length > 0) {
      const cols = state.mode.cols;
      const totalW = (cols - 1) * state.mode.spacingX;
      const offsetX = (state.mode.width - totalW) / 2;
      state.enemies.forEach((e, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        e.homeX = offsetX + col * state.mode.spacingX;
        e.homeY = state.mode.startY + row * state.mode.spacingY;
      });
    }
  }

  function startNewGame() {
    audio.init();
    setScreenMode(wideAllowed.matches ? selectAspectEl.value : "classic");

    state.score = 0;
    state.stage = 1;
    state.lives = 3;
    state.extraLifeAwarded = false;
    state.capturedFighter = null;
    state.player.dual = false;
    state.player.respawnTimer = 0;
    state.running = true;
    state.paused = false;

    btnPause.textContent = "PAUSE";
    overlayEl.classList.add("hidden");

    resetPlayerPosition();
    buildStage(1);
    audio.startAmbientPulse();
  }

  function triggerGameOver() {
    state.running = false;
    state.gameOverPending = true;
    audio.stopAmbientPulse();
    audio.gameOverJingle();

    stageBannerEl.textContent = "GAME OVER";
    stageBannerEl.style.color = "var(--accent-red)";
    stageBannerEl.classList.remove("hidden");
    state.bannerTimer = 99;

    setTimeout(() => {
      state.gameOverPending = false;
      stageBannerEl.classList.add("hidden");
      stageBannerEl.style.color = "";
      overlayTitleEl.textContent = "GAME OVER";
      overlaySubtitleEl.textContent = `FINAL SCORE: ${String(state.score).padStart(6, "0")} — STAGE ${state.stage}`;
      btnStart.textContent = "PLAY AGAIN";
      overlayEl.classList.remove("hidden");
    }, 4000);
  }

  function togglePause() {
    if (!state.running) return;
    state.paused = !state.paused;
    btnPause.textContent = state.paused ? "RESUME" : "PAUSE";

    if (state.paused) {
      audio.stopAmbientPulse();
      showBanner("PAUSED", 999);
    } else {
      stageBannerEl.classList.add("hidden");
      state.bannerTimer = 0;
      audio.startAmbientPulse();
    }
  }

  // --------------------------------------------------------------------------
  // Input Listeners (Keyboard, HUD Buttons, Touch Buttons & Canvas Drag)
  // --------------------------------------------------------------------------
  window.addEventListener("keydown", (e) => {
    if (e.code === "ArrowLeft" || e.code === "KeyA") {
      state.keys.left = true;
    } else if (e.code === "ArrowRight" || e.code === "KeyD") {
      state.keys.right = true;
    } else if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") {
      e.preventDefault();
      state.keys.fire = true;
      firePlayerWeapon();
    } else if (e.code === "KeyP" || e.code === "Escape") {
      togglePause();
    }
  });

  window.addEventListener("keyup", (e) => {
    if (e.code === "ArrowLeft" || e.code === "KeyA") {
      state.keys.left = false;
    } else if (e.code === "ArrowRight" || e.code === "KeyD") {
      state.keys.right = false;
    } else if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") {
      state.keys.fire = false;
    }
  });

  btnStart.addEventListener("click", startNewGame);

  selectAspectEl.addEventListener("change", () => {
    setScreenMode(selectAspectEl.value);
  });

  btnAudio.addEventListener("click", () => {
    const isOn = audio.toggle();
    btnAudio.textContent = isOn ? "AUDIO: ON" : "AUDIO: OFF";
  });

  btnPause.addEventListener("click", togglePause);

  const bindHoldButton = (btn, keyName, onPress = null) => {
    const start = (e) => {
      e.preventDefault();
      state.keys[keyName] = true;
      btn.classList.add("active");
      if (onPress) onPress();
    };
    const end = (e) => {
      e.preventDefault();
      state.keys[keyName] = false;
      btn.classList.remove("active");
    };
    btn.addEventListener("touchstart", start, { passive: false });
    btn.addEventListener("touchend", end, { passive: false });
    btn.addEventListener("touchcancel", end, { passive: false });
    btn.addEventListener("mousedown", start);
    btn.addEventListener("mouseup", end);
    btn.addEventListener("mouseleave", end);
  };

  const dpad = document.querySelector(".touch-dpad");
  const steer = (e) => {
    const rect = dpad.getBoundingClientRect();
    const goLeft = e.clientX < rect.left + rect.width / 2;
    state.keys.left = goLeft;
    state.keys.right = !goLeft;
    touchLeftBtn.classList.toggle("active", goLeft);
    touchRightBtn.classList.toggle("active", !goLeft);
  };
  const release = () => {
    state.keys.left = false;
    state.keys.right = false;
    touchLeftBtn.classList.remove("active");
    touchRightBtn.classList.remove("active");
  };
  dpad.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    dpad.setPointerCapture(e.pointerId);
    steer(e);
  });
  dpad.addEventListener("pointermove", (e) => {
    if (dpad.hasPointerCapture(e.pointerId)) steer(e);
  });
  dpad.addEventListener("pointerup", release);
  dpad.addEventListener("pointercancel", release);
  bindHoldButton(touchFireBtn, "fire", firePlayerWeapon);

  let activeTouchId = null;

  canvas.addEventListener(
    "touchstart",
    (e) => {
      if (!state.running || state.paused) return;
      e.preventDefault();
      const touch = e.changedTouches[0];
      activeTouchId = touch.identifier;
      movePlayerToClientX(touch.clientX);
      state.keys.fire = true;
      firePlayerWeapon();
    },
    { passive: false }
  );

  canvas.addEventListener(
    "touchmove",
    (e) => {
      if (!state.running || state.paused) return;
      e.preventDefault();
      for (const touch of e.changedTouches) {
        if (touch.identifier === activeTouchId) {
          movePlayerToClientX(touch.clientX);
        }
      }
    },
    { passive: false }
  );

  canvas.addEventListener("touchend", (e) => {
    for (const touch of e.changedTouches) {
      if (touch.identifier === activeTouchId) {
        activeTouchId = null;
        state.keys.fire = false;
      }
    }
  });

  function movePlayerToClientX(clientX) {
    const rect = canvas.getBoundingClientRect();
    const normX = (clientX - rect.left) / rect.width;
    const margin = state.player.dual ? 36 : 22;
    state.player.x = Math.min(
      state.mode.width - margin,
      Math.max(margin, normX * state.mode.width)
    );
  }

  function drawLogo(el, n) {
    const word = (attrs) => `<text x="210" y="82" text-anchor="middle" textLength="370" lengthAdjust="spacingAndGlyphs" ${attrs}>STAR SWARM</text>`;
    el.innerHTML = `<svg viewBox="0 0 420 120" font-family="'Racing Sans One', Impact, sans-serif" font-size="72" stroke-linejoin="round">
      <defs><linearGradient id="logo-fill-${n}" gradientUnits="userSpaceOnUse" x1="0" y1="28" x2="0" y2="90">
        <stop offset="0.15" stop-color="#fff"/><stop offset="0.55" stop-color="#38f2ff"/><stop offset="1" stop-color="#7b3bff"/>
      </linearGradient></defs>
      ${word('fill="none" stroke="#ff2e9a" stroke-width="14"')}
      ${word('fill="none" stroke="#12062b" stroke-width="7"')}
      ${word(`fill="url(#logo-fill-${n})"`)}
      <path d="M30 100Q210 120 390 92" fill="none" stroke="#ffd83b" stroke-width="5" stroke-linecap="round"/>
    </svg>`;
  }

  document.querySelectorAll(".logo").forEach(drawLogo);

  const art = (matrix) => `url(${buildSpriteCanvas(matrix, 8).toDataURL()})`;
  const planet = (ring) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 140"><defs><radialGradient id="p" cx=".35" cy=".3"><stop offset="0" stop-color="#ffc46b"/><stop offset="1" stop-color="#7a1f55"/></radialGradient></defs><circle cx="100" cy="70" r="58" fill="url(#p)"/>${ring ? '<ellipse cx="100" cy="70" rx="95" ry="18" transform="rotate(-16 100 70)" fill="none" stroke="#38f2ff" stroke-width="5"/>' : ""}</svg>`)}")`;
  const hudEl = document.getElementById("hud");
  const statusEl = document.getElementById("status-bar");
  const addDecor = (panel, images) => {
    const decor = document.createElement("div");
    decor.className = "decor";
    decor.setAttribute("aria-hidden", "true");
    decor.style.backgroundImage = images.join();
    panel.append(decor);
  };
  addDecor(hudEl, [planet(true), art(SPRITES.drone[0]), art(SPRITES.escort[0]), art(VARIANTS.beetle)]);
  addDecor(statusEl, [planet(false), art(SPRITES.flagshipFull[0]), art(VARIANTS.moth), art(VARIANTS.scorpion)]);

  const controlsEl = document.querySelector(".hud-controls");
  const sideLayout = window.matchMedia("(orientation: landscape)");
  const placeControls = () => {
    if (sideLayout.matches) statusEl.prepend(controlsEl);
    else hudEl.append(controlsEl);
  };
  sideLayout.addEventListener("change", placeControls);
  placeControls();

  const sideLegend = document.querySelector(".legend").cloneNode(true);
  sideLegend.classList.add("side-legend");
  statusEl.querySelector("#lives-display").after(sideLegend);

  const btnReset = document.getElementById("btn-reset");
  let resetArmed = null;
  btnReset.addEventListener("click", () => {
    if (resetArmed) location.reload();
    btnReset.textContent = "CONFIRM?";
    resetArmed = setTimeout(() => {
      resetArmed = null;
      btnReset.textContent = "RESET";
    }, 2500);
  });

  const btnFullscreen = document.getElementById("btn-fullscreen");
  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen().catch(() => {});
  };
  btnFullscreen.addEventListener("click", toggleFullscreen);
  document.addEventListener("fullscreenchange", () => {
    btnFullscreen.textContent = document.fullscreenElement ? "WINDOWED" : "FULLSCREEN";
  });
  document.getElementById("btn-start").addEventListener("click", () => {
    if (wideAllowed.matches && !document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    }
  });
  window.addEventListener("keydown", (e) => {
    if (e.key === "f" || e.key === "F") toggleFullscreen();
  });

  const btnBack = document.getElementById("btn-back");
  let backArmed = null;
  btnBack.addEventListener("click", () => {
    if (backArmed) {
      if (history.length > 1) history.back();
      else location.href = "../";
      return;
    }
    btnBack.textContent = "CONFIRM?";
    backArmed = setTimeout(() => {
      backArmed = null;
      btnBack.textContent = "BACK";
    }, 2500);
  });

  const appEl = document.getElementById("app");
  try {
    appEl.classList.toggle("swapped", localStorage.getItem("star_swarm_swap") === "1");
  } catch (err) {}
  document.getElementById("btn-swap").addEventListener("click", () => {
    const swapped = appEl.classList.toggle("swapped");
    try {
      localStorage.setItem("star_swarm_swap", swapped ? "1" : "0");
    } catch (err) {}
  });
  const selectPaceEl = document.getElementById("select-pace");
  const wideAllowed = window.matchMedia("(pointer: fine) and (min-width: 821px)");
  new ResizeObserver(resizeCanvas).observe(viewportWrapper);

  // --------------------------------------------------------------------------
  // Boot Initialization
  // --------------------------------------------------------------------------
  updateHUD();
  if (wideAllowed.matches && window.innerWidth >= 1000 && window.innerWidth / window.innerHeight > 1.5) {
    selectAspectEl.value = "widescreen";
  }
  setScreenMode(selectAspectEl.value);
  requestAnimationFrame(gameLoop);

  const padHeld = { left: false, right: false, fire: false, start: false };

  function pollGamepads() {
    const now = { left: false, right: false, fire: false, start: false };
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const pad of pads) {
      if (!pad) continue;
      const standard = pad.mapping === "standard";
      const down = (list) => list.some((i) => pad.buttons[i] && pad.buttons[i].pressed);
      const x = pad.axes[0] || 0;
      now.left = now.left || x < -0.35 || (standard && down([14]));
      now.right = now.right || x > 0.35 || (standard && down([15]));
      now.fire = now.fire || down(standard ? [0, 1, 2, 7] : [0]);
      now.start = now.start || down(standard ? [9] : [6, 7, 8, 9, 10, 11]);
    }

    for (const key of ["left", "right", "fire"]) {
      if (now[key] !== padHeld[key]) state.keys[key] = now[key];
    }
    if (now.fire && !padHeld.fire) firePlayerWeapon();
    if (now.start && !padHeld.start) {
      if (state.running) togglePause();
      else if (!state.gameOverPending) document.getElementById("btn-start").click();
    }
    Object.assign(padHeld, now);
    requestAnimationFrame(pollGamepads);
  }

  requestAnimationFrame(pollGamepads);
})();
