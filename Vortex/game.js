/* ==========================================================================
   ORBITAL VORTEX - Research-Accurate 1983 Circular Arcade Gameplay Engine
   File: game.js
   Updates in this version:
     - Maximized 1:1 Square Arena (`MODE: SQUARE`) that uses the full available
       viewport height/width with an expanded orbital radius (margin 6.5%)
     - Measured, authentic 1983 arcade pacing (~25% slower enemy deployment,
       swarm dive speeds, and projectile intervals for fair readability)
     - Fixed Outer-Edge Entry Waves (`OUTER_PINCHER`): sweeps inward along
       safe inner arcs (`dist <= 0.86`) inside your player track so incoming
       waves NEVER clash unfairly with your ship on the perimeter
     - Matching Ship Sprite Life Icons rendered directly inside `#livesVal`
   ========================================================================== */

(function () {
  'use strict';

  const PLANETS = [
    { name: 'NEPTUNE', warps: 2, color: '#3b82f6', accent: '#1d4ed8', hasRing: false },
    { name: 'URANUS', warps: 3, color: '#38bdf8', accent: '#0284c7', hasRing: true },
    { name: 'SATURN', warps: 3, color: '#fbbf24', accent: '#b45309', hasRing: true },
    { name: 'JUPITER', warps: 3, color: '#f97316', accent: '#9a3412', hasRing: false },
    { name: 'MARS', warps: 3, color: '#ef4444', accent: '#991b1b', hasRing: false },
    { name: 'EARTH', warps: 3, color: '#22c55e', accent: '#15803d', hasRing: false }
  ];

  const CFG = {
    MAX_ANGULAR_SPEED: 3.15,      // Smooth ~2.0s per full 360° orbit
    ANGULAR_ACCEL: 24.0,
    ANGULAR_FRICTION: 15.0,
    FIRE_COOLDOWN: 0.16,
    MAX_PLAYER_BULLETS: 8,
    BULLET_SPEED: 1.38,
    ENEMY_BULLET_SPEED: 0.44,
    STAR_COUNT: 95
  };

  class OrbitalVortexGame {
    constructor() {
      this.canvas = document.getElementById('game-canvas') || document.getElementById('gameCanvas') || document.querySelector('canvas');
      this.ctx = this.canvas.getContext('2d');

      this.hudScore = document.getElementById('scoreVal') || document.getElementById('score');
      this.hudHigh = document.getElementById('highScoreVal') || document.getElementById('highScore');
      this.hudSector = document.getElementById('sectorVal') || document.getElementById('sector');
      this.hudWarps = document.getElementById('warpsVal') || document.getElementById('warps');
      this.hudLives = document.getElementById('livesVal') || document.getElementById('lives');

      this.startOverlay = document.getElementById('startOverlay') || document.getElementById('startScreen');
      this.gameOverOverlay = document.getElementById('gameOverOverlay') || document.getElementById('gameOverScreen');
      this.finalScoreEl = document.getElementById('finalScoreVal') || document.getElementById('finalScore');

      this.state = 'MENU';
      this.isWidescreen = false;
      this.isModernTheme = false;

      this.width = 800;
      this.height = 800;
      this.cx = 400;
      this.cy = 400;
      this.rx = 340;
      this.ry = 340;

      this.score = 0;
      this.highScore = parseInt(localStorage.getItem('orbital_vortex_hi') || '10000', 10);
      this.nextExtraLife = 20000;
      this.lives = 3;
      this.lastRenderedLives = -1;

      this.planetIndex = 0;
      this.warpsRemaining = PLANETS[0].warps;
      this.stageNumber = 1;
      this.isChanceStage = false;
      this.warpTimer = 0;
      this.bannerText = '';
      this.bannerSubText = '';
      this.bannerTimer = 0;

      this.player = {
        angle: Math.PI / 2,
        angVel: 0,
        bank: 0,
        fireTimer: 0,
        invuln: 0,
        dualLaser: false
      };

      this.keys = { left: false, right: false, fire: false };
      this.pointerActive = false;

      this.stars = [];
      this.bullets = [];
      this.enemyBullets = [];
      this.enemies = [];
      this.powerups = [];
      this.laserTraps = [];
      this.meteors = [];
      this.particles = [];

      this.waveQueue = [];
      this.waveStats = {};
      this.wavesClearedBonusCount = 0;
      this.waveTimer = 0;
      this.ringRotation = 0;
      this.swarmTimer = 4.4;
      this.hazardTimer = 7.5;
      this.satelliteTimer = 9.5;
      this.chanceTotalEnemies = 0;
      this.chanceDestroyed = 0;
      this.timeSec = 0;
      this.lastFrameTime = performance.now();

      this.initStars();
      this.bindEvents();
      this.resize();
      this.updateHUD();

      requestAnimationFrame((t) => this.loop(t));
    }

    initStars() {
      this.stars = [];
      for (let i = 0; i < CFG.STAR_COUNT; i++) {
        this.stars.push({
          angle: Math.random() * Math.PI * 2,
          dist: Math.random(),
          speed: 0.11 + Math.random() * 0.26,
          size: 1 + Math.random() * 1.8,
          hue: Math.floor(Math.random() * 360)
        });
      }
    }

    bindEvents() {
      window.addEventListener('resize', () => this.resize());
      new ResizeObserver(() => this.resize()).observe(this.canvas.parentElement);

      window.addEventListener('keydown', (e) => {
        if (['ArrowLeft', 'ArrowRight', 'a', 'A', 'd', 'D', ' ', 'z', 'Z', 'Enter'].includes(e.key)) this.resume();
        if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', ' '].includes(e.key)) {
          e.preventDefault();
        }
        if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') this.keys.left = true;
        if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') this.keys.right = true;
        if (e.key === ' ' || e.key === 'z' || e.key === 'Z' || e.key === 'Enter') {
          if (this.state === 'MENU' || this.state === 'GAMEOVER') {
            this.startNewGame();
          } else {
            this.keys.fire = true;
          }
        }
        if (e.key === 'p' || e.key === 'P') this.togglePause();
        if (e.key === 'm' || e.key === 'M') this.toggleAudio();
      });

      window.addEventListener('keyup', (e) => {
        if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') this.keys.left = false;
        if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') this.keys.right = false;
        if (e.key === ' ' || e.key === 'z' || e.key === 'Z' || e.key === 'Enter') this.keys.fire = false;
      });

      const bindBtn = (ids, fn) => {
        ids.forEach((id) => {
          const el = document.getElementById(id);
          if (el) el.addEventListener('click', fn);
        });
      };

      bindBtn(['startBtn', 'btnStart', 'playBtn'], () => this.startNewGame());
      bindBtn(['restartBtn', 'btnRestart'], () => this.startNewGame());
      bindBtn(['pauseBtn', 'btnPause'], () => this.togglePause());
      bindBtn(['muteBtn', 'audioBtn', 'btnAudio'], () => this.toggleAudio());
      bindBtn(['modeBtn', 'aspectBtn', 'btnMode'], () => this.toggleScreenMode());
      bindBtn(['themeBtn', 'btnTheme'], () => this.toggleTheme());

      const bindHold = (ids, prop) => {
        ids.forEach((id) => {
          const el = document.getElementById(id);
          if (!el) return;
          const on = (ev) => { ev.preventDefault(); this.resume(); this.keys[prop] = true; };
          const off = (ev) => { ev.preventDefault(); this.keys[prop] = false; };
          el.addEventListener('touchstart', on, { passive: false });
          el.addEventListener('touchend', off, { passive: false });
          el.addEventListener('mousedown', on);
          el.addEventListener('mouseup', off);
          el.addEventListener('mouseleave', off);
        });
      };

      bindHold(['touchFire', 'btnFire'], 'fire');

      this.canvas.addEventListener('pointerdown', (e) => {
        this.resume();
        if (this.state !== 'PLAYING') return;
        this.pointerActive = true;
        this.keys.fire = true;
        this.aimAtPointer(e);
      });
      window.addEventListener('pointermove', (e) => {
        if (this.pointerActive && this.state === 'PLAYING') {
          this.aimAtPointer(e);
        }
      });
      window.addEventListener('pointerup', () => {
        if (!this.pointerActive) return;
        this.pointerActive = false;
        this.keys.fire = false;
      });
    }

    aimAtPointer(e) {
      const rect = this.canvas.getBoundingClientRect();
      const px = (e.clientX - rect.left) * (this.width / rect.width);
      const py = (e.clientY - rect.top) * (this.height / rect.height);
      const targetAngle = Math.atan2((py - this.cy) / this.ry, (px - this.cx) / this.rx);
      let diff = targetAngle - this.player.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.player.angVel = Math.max(-CFG.MAX_ANGULAR_SPEED * 1.4, Math.min(CFG.MAX_ANGULAR_SPEED * 1.4, diff * 12));
    }

    resize() {
      const parent = this.canvas.parentElement || document.body;
      const rect = parent.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      const availW = Math.max(100, (rect.width || window.innerWidth) - 8);
      const availH = Math.max(100, (rect.height || window.innerHeight) - 8);
      const wide = this.isWidescreen && matchMedia('(min-width:1024px) and (pointer:fine)').matches;

      let drawW = availW;
      let drawH = availH;

      if (!wide) {
        // Maximized 1:1 Square Arena that fills the full screen height/width
        const side = Math.min(availW, availH);
        drawW = side;
        drawH = side;
      }

      this.canvas.style.width = `${Math.floor(drawW)}px`;
      this.canvas.style.height = `${Math.floor(drawH)}px`;
      this.canvas.width = Math.floor(drawW * dpr);
      this.canvas.height = Math.floor(drawH * dpr);

      const side = Math.min(drawW, drawH);
      this.u = (Math.max(side * 0.04, Math.min(20, side * 0.056)) * dpr) / 48;
      if (window.ArcadeSprites) window.ArcadeSprites.unit = this.u;

      this.width = this.canvas.width;
      this.height = this.canvas.height;
      this.cx = this.width / 2;
      this.cy = this.height / 2;

      // Tight 6.2% rim margin so the circular orbit track is huge and easy to play
      const margin = Math.min(this.width, this.height) * 0.062;
      if (wide) {
        this.rx = Math.max(100, this.width * 0.5 - margin);
        this.ry = Math.max(100, this.height * 0.5 - margin);
      } else {
        const radius = Math.max(100, Math.min(this.width, this.height) * 0.5 - margin);
        this.rx = radius;
        this.ry = radius;
      }
    }

    toggleScreenMode() {
      this.isWidescreen = !this.isWidescreen;
      document.body.classList.toggle('wide', this.isWidescreen);
      const btn = document.getElementById('modeBtn') || document.getElementById('aspectBtn');
      if (btn) btn.textContent = this.isWidescreen ? 'MODE: WIDE' : 'MODE: SQUARE';
      this.resize();
    }

    toggleTheme() {
      this.isModernTheme = !this.isModernTheme;
      document.body.classList.toggle('theme-modern', this.isModernTheme);
      const btn = document.getElementById('themeBtn');
      if (btn) btn.textContent = this.isModernTheme ? 'UI: MODERN' : 'UI: NEON';
    }

    toggleAudio() {
      if (!window.ArcadeAudio) return;
      const next = !window.ArcadeAudio.enabled;
      window.ArcadeAudio.setEnabled(next);
      const btn = document.getElementById('muteBtn') || document.getElementById('audioBtn');
      if (btn) btn.textContent = next ? 'SFX: ON' : 'SFX: OFF';
      if (next && this.state === 'PLAYING') {
        window.ArcadeAudio.startMusic();
      }
    }

    resume() {
      if (this.state === 'PAUSED') this.togglePause();
    }

    togglePause() {
      if (this.state === 'PLAYING') {
        this.state = 'PAUSED';
        if (window.ArcadeAudio) window.ArcadeAudio.stopMusic();
      } else if (this.state === 'PAUSED') {
        this.state = 'PLAYING';
        this.lastFrameTime = performance.now();
        if (window.ArcadeAudio) window.ArcadeAudio.startMusic();
      }
    }

    startNewGame() {
      if (matchMedia('(min-width:1024px) and (pointer:fine)').matches && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
      this.score = 0;
      this.newHigh = false;
      this.player.shield = 0;
      this.nextExtraLife = 20000;
      this.lives = 3;
      this.lastRenderedLives = -1;
      this.planetIndex = 0;
      this.warpsRemaining = PLANETS[0].warps;
      this.stageNumber = 1;
      this.isChanceStage = false;

      this.player.angle = Math.PI / 2;
      this.player.angVel = 0;
      this.player.bank = 0;
      this.player.invuln = 2.0;
      this.player.dualLaser = false;

      this.bullets = [];
      this.enemyBullets = [];
      this.enemies = [];
      this.powerups = [];
      this.laserTraps = [];
      this.meteors = [];
      this.particles = [];

      if (this.startOverlay) {
        this.startOverlay.classList.remove('active');
        this.startOverlay.classList.add('hidden');
      }
      if (this.gameOverOverlay) {
        this.gameOverOverlay.classList.remove('active');
        this.gameOverOverlay.classList.add('hidden');
      }

      this.state = 'PLAYING';
      this.showBanner(`${this.warpsRemaining} WARPS TO ${PLANETS[this.planetIndex].name}`, 2.4);
      this.spawnStageWaves();
      this.updateHUD();

      if (window.ArcadeAudio) {
        window.ArcadeAudio.init();
        window.ArcadeAudio.startMusic();
      }
    }

    showBanner(text, duration = 2.0, subText = '') {
      this.bannerText = text;
      this.bannerSubText = subText;
      this.bannerTimer = duration;
    }

    addScore(pts) {
      this.score += pts;
      if (this.score > this.highScore) {
        this.highScore = this.score;
        this.newHigh = true;
        localStorage.setItem('orbital_vortex_hi', String(this.highScore));
      }
      if (this.score >= this.nextExtraLife) {
        this.lives++;
        this.nextExtraLife += 30000;
        this.showBanner('1UP! EXTRA SHIP', 2.0);
        if (window.ArcadeAudio) window.ArcadeAudio.playExtraLife();
      }
      this.updateHUD();
    }

    renderLivesIcons() {
      if (!this.hudLives) return;
      const count = Math.max(0, this.lives);
      if (count === this.lastRenderedLives) return;
      this.lastRenderedLives = count;

      this.hudLives.innerHTML = '';
      const spriteCanvas = window.ArcadeSprites && window.ArcadeSprites.cache && window.ArcadeSprites.cache.player;

      for (let i = 0; i < count; i++) {
        if (spriteCanvas) {
          const icon = document.createElement('canvas');
          icon.width = spriteCanvas.width;
          icon.height = spriteCanvas.height;
          icon.className = 'life-ship-icon';
          const ictx = icon.getContext('2d');
          ictx.imageSmoothingEnabled = false;
          ictx.drawImage(spriteCanvas, 0, 0);
          this.hudLives.appendChild(icon);
        } else {
          const span = document.createElement('span');
          span.textContent = '▲';
          this.hudLives.appendChild(span);
        }
      }
    }

    updateHUD() {
      if (this.hudScore) this.hudScore.textContent = String(this.score).padStart(6, '0');
      if (this.hudHigh) this.hudHigh.textContent = String(this.highScore).padStart(6, '0');
      if (this.hudSector) {
        const p = PLANETS[this.planetIndex] || PLANETS[0];
        this.hudSector.textContent = this.isChanceStage ? 'CHANCE' : p.name;
      }
      if (this.hudWarps) this.hudWarps.textContent = String(this.warpsRemaining);
      this.renderLivesIcons();
    }

    /* ----------------------------------------------------------------------
       MEASURED 1983 WAVE CHOREOGRAPHY (NO UNFAIR PERIMETER CLASHES)
       ---------------------------------------------------------------------- */
    spawnStageWaves() {
      this.waveQueue = [];
      this.waveStats = {};
      this.wavesClearedBonusCount = 0;
      this.ringRotation = 0;
      this.satelliteTimer = 8.0;
      this.hazardTimer = Math.max(5.5, 9.5 - this.stageNumber * 0.3);

      const difficulty = 1 + this.planetIndex * 0.14 + (this.stageNumber - 1) * 0.04;

      if (this.isChanceStage) {
        this.chanceTotalEnemies = 32;
        this.chanceDestroyed = 0;

        for (let w = 0; w < 4; w++) {
          const pairs = 4;
          const baseEntry = (w * Math.PI) / 2 - Math.PI / 2;
          for (let i = 0; i < pairs; i++) {
            const delay = 0.5 + w * 2.9 + i * 0.22;
            this.waveQueue.push({
              waveId: w,
              delay,
              pattern: 'CHANCE_RIBBON',
              type: w % 2 === 0 ? 'hornet' : 'saucer',
              hp: 1,
              pts: 200,
              entryAngle: baseEntry,
              spinDir: 1,
              ringDist: 0.36,
              slotAngle: 0,
              speedScale: difficulty
            });
            this.waveQueue.push({
              waveId: w,
              delay,
              pattern: 'CHANCE_RIBBON',
              type: w % 2 === 0 ? 'saucer' : 'hornet',
              hp: 1,
              pts: 200,
              entryAngle: baseEntry,
              spinDir: -1,
              ringDist: 0.36,
              slotAngle: 0,
              speedScale: difficulty
            });
          }
        }
        this.waveTimer = 0;
        return;
      }

      const patternCycle = [
        ['DUAL_SPIRAL', 'SAFE_INWARD_SWEEP', 'DUAL_SPIRAL', 'CROSS_VORTEX'],
        ['SAFE_INWARD_SWEEP', 'DUAL_SPIRAL', 'CROSS_VORTEX', 'DUAL_SPIRAL'],
        ['CROSS_VORTEX', 'DUAL_SPIRAL', 'SAFE_INWARD_SWEEP', 'DUAL_SPIRAL']
      ];
      const stagePatterns = patternCycle[(this.stageNumber - 1) % patternCycle.length];

      let outerIdx = 0;
      let innerIdx = 0;

      for (let w = 0; w < 4; w++) {
        const pattern = stagePatterns[w];
        const waveStart = 0.4 + w * 3.1;
        const pairs = 4;
        this.waveStats[w] = { total: pairs * 2, killedDuringEntry: 0, resolved: 0 };

        for (let i = 0; i < pairs; i++) {
          const delay = waveStart + i * 0.21;
          const isLeader = i === 0;
          const useOuter = (w % 2 === 0);
          const ringDist = useOuter ? 0.36 : 0.22;

          const slotA = useOuter
            ? (outerIdx++ / 16) * Math.PI * 2
            : (innerIdx++ / 16) * Math.PI * 2;
          const slotB = useOuter
            ? (outerIdx++ / 16) * Math.PI * 2
            : (innerIdx++ / 16) * Math.PI * 2;

          const typeA = isLeader ? 'commander' : (i % 2 === 0 ? 'saucer' : 'hornet');
          const typeB = isLeader ? 'commander' : (i % 2 === 0 ? 'hornet' : 'saucer');

          if (pattern === 'DUAL_SPIRAL') {
            const baseA = (w * Math.PI) / 2 - Math.PI / 2;
            this.waveQueue.push({
              waveId: w,
              delay,
              pattern,
              type: typeA,
              hp: isLeader ? 2 : 1,
              pts: isLeader ? 300 : 100,
              entryAngle: baseA,
              spinDir: 1,
              ringDist,
              slotAngle: slotA,
              speedScale: difficulty
            });
            this.waveQueue.push({
              waveId: w,
              delay,
              pattern,
              type: typeB,
              hp: isLeader ? 2 : 1,
              pts: isLeader ? 300 : 100,
              entryAngle: baseA + Math.PI,
              spinDir: -1,
              ringDist,
              slotAngle: slotB,
              speedScale: difficulty
            });
          } else if (pattern === 'SAFE_INWARD_SWEEP') {
            // Enters cleanly inside the player's orbit ring (dist = 0.84) and spirals inward
            // so it never overlaps or collides with the player ship on the rim!
            const rimAngle = (w % 2 === 0) ? 0 : Math.PI / 2;
            this.waveQueue.push({
              waveId: w,
              delay,
              pattern,
              type: typeA,
              hp: isLeader ? 2 : 1,
              pts: isLeader ? 300 : 150,
              entryAngle: rimAngle,
              spinDir: 1,
              ringDist,
              slotAngle: slotA,
              speedScale: difficulty
            });
            this.waveQueue.push({
              waveId: w,
              delay,
              pattern,
              type: typeB,
              hp: isLeader ? 2 : 1,
              pts: isLeader ? 300 : 150,
              entryAngle: rimAngle + Math.PI,
              spinDir: -1,
              ringDist,
              slotAngle: slotB,
              speedScale: difficulty
            });
          } else {
            const crossAngle = (w * Math.PI) / 4;
            this.waveQueue.push({
              waveId: w,
              delay,
              pattern,
              type: typeA,
              hp: isLeader ? 2 : 1,
              pts: isLeader ? 300 : 100,
              entryAngle: crossAngle,
              spinDir: 1,
              ringDist,
              slotAngle: slotA,
              speedScale: difficulty
            });
            this.waveQueue.push({
              waveId: w,
              delay,
              pattern,
              type: typeB,
              hp: isLeader ? 2 : 1,
              pts: isLeader ? 300 : 100,
              entryAngle: crossAngle + Math.PI,
              spinDir: -1,
              ringDist,
              slotAngle: slotB,
              speedScale: difficulty
            });
          }
        }
      }

      this.waveQueue.sort((a, b) => a.delay - b.delay);
      this.waveTimer = 0;
      this.swarmTimer = 4.6;
    }

    projectPoint(angle, dist) {
      return {
        x: this.cx + Math.cos(angle) * this.rx * dist,
        y: this.cy + Math.sin(angle) * this.ry * dist
      };
    }

    /* ----------------------------------------------------------------------
       MAIN UPDATE LOOP
       ---------------------------------------------------------------------- */
    loop(now) {
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
      this.lastFrameTime = now;
      this.timeSec += dt;

      this.update(dt);
      this.render();

      requestAnimationFrame((t) => this.loop(t));
    }

    update(dt) {
      for (let i = 0; i < this.stars.length; i++) {
        const s = this.stars[i];
        const mult = this.state === 'WARPING' ? 3.4 : 1.0;
        s.dist += s.speed * (0.25 + s.dist * 1.35) * dt * mult;
        if (s.dist > 1.08) {
          s.dist = 0.01;
          s.angle = Math.random() * Math.PI * 2;
        }
      }

      if (this.bannerTimer > 0) {
        this.bannerTimer = Math.max(0, this.bannerTimer - dt);
      }

      this.updateParticles(dt);

      if (this.state === 'SCORE') {
        this.scoreTimer -= dt;
        if (this.scoreTimer <= 0) {
          this.state = 'GAMEOVER';
          this.gameOverOverlay?.classList.remove('hidden');
          this.gameOverOverlay?.classList.add('active');
        }
        return;
      }

      if (this.state === 'WARPING') {
        this.warpTimer -= dt;
        if (this.warpTimer <= 0) {
          this.state = 'PLAYING';
          this.spawnStageWaves();
        }
        return;
      }

      if (this.state !== 'PLAYING') return;

      this.updatePlayer(dt);
      this.updateBullets(dt);
      this.updateWaveSpawner(dt);
      this.updateEnemies(dt);
      this.updatePowerups(dt);
      this.updateHazards(dt);
      this.checkWaveCompletion();
    }

    updatePlayer(dt) {
      const p = this.player;
      if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
      if (p.fireTimer > 0) p.fireTimer = Math.max(0, p.fireTimer - dt);

      if (p.shield > 0) p.shield = Math.max(0, p.shield - dt);

      let inputDir = this.padDir || 0;
      if (this.keys.left) inputDir += 1;
      if (this.keys.right) inputDir -= 1;

      if (inputDir !== 0) {
        p.angVel += inputDir * CFG.ANGULAR_ACCEL * dt;
        p.angVel = Math.max(-CFG.MAX_ANGULAR_SPEED, Math.min(CFG.MAX_ANGULAR_SPEED, p.angVel));
      } else if (!this.pointerActive) {
        const friction = Math.exp(-CFG.ANGULAR_FRICTION * dt);
        p.angVel *= friction;
        if (Math.abs(p.angVel) < 0.01) p.angVel = 0;
      }

      if (this.padAim != null) {
        const diff = Math.atan2(Math.sin(this.padAim - p.angle), Math.cos(this.padAim - p.angle));
        p.angVel = Math.max(-CFG.MAX_ANGULAR_SPEED, Math.min(CFG.MAX_ANGULAR_SPEED, diff * 12));
      }

      p.angle += p.angVel * dt;
      const targetBank = -p.angVel / CFG.MAX_ANGULAR_SPEED;
      p.bank += (targetBank - p.bank) * Math.min(1, dt * 14);

      if ((this.keys.fire || this.padFire) && p.fireTimer <= 0) {
        this.firePlayerWeapon();
      }
    }

    firePlayerWeapon() {
      if (this.bullets.length >= CFG.MAX_PLAYER_BULLETS) return;
      const p = this.player;
      p.fireTimer = CFG.FIRE_COOLDOWN;

      if (p.dualLaser) {
        this.bullets.push({ angle: p.angle - 0.038, dist: 0.96, dual: true });
        this.bullets.push({ angle: p.angle + 0.038, dist: 0.96, dual: true });
        if (window.ArcadeAudio) window.ArcadeAudio.playLaser(true);
      } else {
        this.bullets.push({ angle: p.angle, dist: 0.96, dual: false });
        if (window.ArcadeAudio) window.ArcadeAudio.playLaser(false);
      }
    }

    recordWaveEnemyResolution(waveId, killedInDeployment) {
      const st = this.waveStats[waveId];
      if (!st) return;
      st.resolved += 1;
      if (killedInDeployment) st.killedDuringEntry += 1;

      if (st.resolved === st.total && st.killedDuringEntry === st.total) {
        const bonus = 1000 + this.wavesClearedBonusCount * 500;
        this.wavesClearedBonusCount += 1;
        this.addScore(bonus);
        this.showBanner(`WAVE BONUS ${bonus}!`, 1.5);
      }
    }

    updateBullets(dt) {
      for (let i = this.bullets.length - 1; i >= 0; i--) {
        const b = this.bullets[i];
        b.dist -= CFG.BULLET_SPEED * dt;
        if (b.dist <= 0.02) {
          this.bullets.splice(i, 1);
          continue;
        }

        const bPos = this.projectPoint(b.angle, b.dist);
        let hitSomething = false;

        for (let k = this.powerups.length - 1; k >= 0; k--) {
          const pu = this.powerups[k];
          if (Math.hypot(bPos.x - pu.x, bPos.y - pu.y) < 24 * this.u) {
            this.powerups.splice(k, 1);
            this.addScore(1000);
            if (this.player.dualLaser) {
              this.player.shield = 7;
              this.showBanner('SHIELD UP!', 1.8);
            } else {
              this.player.dualLaser = true;
              this.showBanner('DUAL LASER POWER-UP!', 1.8);
            }
            this.spawnExplosion(pu.x, pu.y, '#00f5ff', 20);
            if (window.ArcadeAudio) window.ArcadeAudio.playPowerup();
            hitSomething = true;
            break;
          }
        }
        if (hitSomething) {
          this.bullets.splice(i, 1);
          continue;
        }

        for (let t = this.laserTraps.length - 1; t >= 0; t--) {
          const trap = this.laserTraps[t];
          const pA = this.projectPoint(trap.angleA, trap.dist);
          const pB = this.projectPoint(trap.angleB, trap.dist);
          if (Math.hypot(bPos.x - pA.x, bPos.y - pA.y) < 18 * this.u || Math.hypot(bPos.x - pB.x, bPos.y - pB.y) < 18 * this.u) {
            this.laserTraps.splice(t, 1);
            this.addScore(200);
            this.spawnExplosion(bPos.x, bPos.y, '#38bdf8', 14);
            if (window.ArcadeAudio) window.ArcadeAudio.playExplosion(false);
            hitSomething = true;
            break;
          }
        }
        if (hitSomething) {
          this.bullets.splice(i, 1);
          continue;
        }

        for (let j = this.enemies.length - 1; j >= 0; j--) {
          const e = this.enemies[j];
          const hitRadius = Math.max(15, 25 * e.scale) * this.u;
          if (Math.hypot(bPos.x - e.x, bPos.y - e.y) < hitRadius) {
            e.hp -= 1;
            this.bullets.splice(i, 1);
            if (e.hp <= 0) {
              this.enemies.splice(j, 1);
              if (this.isChanceStage) {
                this.chanceDestroyed++;
              } else if (e.inDeployment) {
                this.recordWaveEnemyResolution(e.waveId, true);
              }
              const earned = e.mode === 'CENTER_RING' ? Math.floor(e.pts * 0.5) : e.pts;
              this.addScore(earned);
              this.spawnExplosion(e.x, e.y, e.type === 'commander' ? '#ff2a85' : '#ffd700', 18);
              if (window.ArcadeAudio) window.ArcadeAudio.playExplosion(false);
            } else {
              this.spawnExplosion(e.x, e.y, '#ffffff', 6);
              if (window.ArcadeAudio) window.ArcadeAudio.playEnemyHit();
            }
            break;
          }
        }
      }

      const pPos = this.projectPoint(this.player.angle, 1.0);
      for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
        const eb = this.enemyBullets[i];
        eb.dist += CFG.ENEMY_BULLET_SPEED * dt;
        if (eb.dist > 1.08) {
          this.enemyBullets.splice(i, 1);
          continue;
        }
        const ebPos = this.projectPoint(eb.angle, eb.dist);
        if (!this.isChanceStage && this.player.invuln <= 0 && Math.hypot(ebPos.x - pPos.x, ebPos.y - pPos.y) < 18 * this.u) {
          this.enemyBullets.splice(i, 1);
          this.damagePlayer();
        }
      }
    }

    updateWaveSpawner(dt) {
      if (this.waveQueue.length === 0) return;
      this.waveTimer += dt;

      while (this.waveQueue.length > 0 && this.waveTimer >= this.waveQueue[0].delay) {
        const spec = this.waveQueue.shift();
        // SAFE_INWARD_SWEEP spawns cleanly inside the player's track (dist = 0.83)
        // so it curves inward toward the center without overlapping the player's rim!
        const startDist = spec.pattern === 'SAFE_INWARD_SWEEP' ? 0.83 : 0.02;
        const startPos = this.projectPoint(spec.entryAngle, startDist);

        this.enemies.push({
          waveId: spec.waveId,
          pattern: spec.pattern,
          type: spec.type,
          hp: spec.hp,
          pts: spec.pts,
          mode: 'DEPLOY',
          inDeployment: true,
          t: 0,
          angle: spec.entryAngle,
          dist: startDist,
          spinDir: spec.spinDir,
          ringDist: spec.ringDist,
          slotAngle: spec.slotAngle,
          speedScale: spec.speedScale,
          attackPasses: 0,
          animOffset: Math.random() * 10,
          x: startPos.x,
          y: startPos.y,
          scale: spec.pattern === 'SAFE_INWARD_SWEEP' ? 0.78 : 0.25,
          heading: spec.entryAngle
        });
      }
    }

    updateEnemies(dt) {
      this.ringRotation += 0.72 * dt;

      if (!this.isChanceStage && this.enemies.length > 0) {
        this.swarmTimer -= dt;
        if (this.swarmTimer <= 0) {
          const orbiters = this.enemies.filter((e) => e.mode === 'CENTER_RING');
          if (orbiters.length > 0) {
            const swarmSize = Math.min(orbiters.length, Math.random() < 0.5 ? 3 : 2);
            const targetBase = this.player.angle;
            for (let s = 0; s < swarmSize; s++) {
              const idx = Math.floor(Math.random() * orbiters.length);
              const diver = orbiters.splice(idx, 1)[0];
              diver.mode = 'SWARM_DIVE';
              diver.swarmDelay = s * 0.26;
              diver.diveTargetAngle = targetBase + (s - (swarmSize - 1) / 2) * 0.26;
              diver.swoopDir = s % 2 === 0 ? 1 : -1;
              diver.hasFired = false;
            }
          }
          this.swarmTimer = Math.max(2.3, 4.1 - this.planetIndex * 0.2);
        }
      }

      const pPos = this.projectPoint(this.player.angle, 1.0);

      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        e.t += dt;

        const prevX = e.x;
        const prevY = e.y;

        if (e.mode === 'DEPLOY') {
          if (e.pattern === 'CHANCE_RIBBON') {
            e.dist += 0.27 * dt;
            e.angle += e.spinDir * Math.cos(e.t * 2.1) * 2.1 * dt;
            if (e.dist > 1.12) {
              this.enemies.splice(i, 1);
              continue;
            }
          } else if (e.pattern === 'SAFE_INWARD_SWEEP') {
            // Sweeps smoothly inward from dist 0.83 to the center holding ring
            e.dist -= 0.26 * dt;
            e.angle += e.spinDir * 2.0 * dt;
            if (e.dist <= e.ringDist) {
              e.dist = e.ringDist;
              e.mode = 'CENTER_RING';
              if (e.inDeployment) {
                e.inDeployment = false;
                this.recordWaveEnemyResolution(e.waveId, false);
              }
            }
          } else if (e.pattern === 'CROSS_VORTEX') {
            const dur = 2.3;
            const prog = Math.min(1, e.t / dur);
            const overshoot = Math.sin(prog * Math.PI) * 0.36;
            e.dist = 0.02 + prog * (e.ringDist - 0.02) + overshoot;
            e.angle += e.spinDir * 2.6 * dt;
            if (prog >= 1) {
              e.mode = 'CENTER_RING';
              if (e.inDeployment) {
                e.inDeployment = false;
                this.recordWaveEnemyResolution(e.waveId, false);
              }
            }
          } else {
            // DUAL_SPIRAL
            e.dist += 0.17 * dt;
            e.angle += e.spinDir * 2.75 * dt;
            if (e.dist >= e.ringDist) {
              e.dist = e.ringDist;
              e.mode = 'CENTER_RING';
              if (e.inDeployment) {
                e.inDeployment = false;
                this.recordWaveEnemyResolution(e.waveId, false);
              }
            }
          }
        } else if (e.mode === 'CENTER_RING') {
          const dir = e.ringDist > 0.3 ? 1 : -1;
          const targetSlotAngle = e.slotAngle + this.ringRotation * dir;
          let diff = targetSlotAngle - e.angle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          e.angle += diff * Math.min(1, dt * 6.0);

          const pulse = Math.sin(this.timeSec * 2.8) * 0.022;
          e.dist += (e.ringDist + pulse - e.dist) * Math.min(1, dt * 6.0);
        } else if (e.mode === 'SWARM_DIVE') {
          if (e.swarmDelay > 0) {
            e.swarmDelay -= dt;
            e.dist += 0.04 * dt;
          } else {
            e.dist += 0.42 * dt * e.speedScale;
            let diff = e.diveTargetAngle - e.angle;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            e.angle += diff * Math.min(1, dt * 1.9) + Math.sin(e.t * 5.0) * 0.45 * e.swoopDir * dt;

            if (!e.hasFired && e.dist > 0.50) {
              e.hasFired = true;
              this.enemyBullets.push({ angle: e.angle, dist: e.dist });
            }

            if (e.dist > 1.12) {
              e.attackPasses += 1;
              if (e.attackPasses >= 3 && this.enemies.length > 3) {
                this.enemies.splice(i, 1);
                continue;
              }
              e.mode = 'CENTER_RING';
              e.dist = 0.04;
            }
          }
        }

        const pos = this.projectPoint(e.angle, e.dist);
        e.x = pos.x;
        e.y = pos.y;
        e.scale = 0.28 + Math.min(1.0, e.dist) * 0.82;

        const vx = e.x - prevX;
        const vy = e.y - prevY;
        if (Math.hypot(vx, vy) > 0.05) {
          e.heading = Math.atan2(vy, vx);
        }

        // Only active SWARM_DIVE attackers can collide with the player ship on the outer rim!
        if (!this.isChanceStage && e.mode === 'SWARM_DIVE' && this.player.invuln <= 0 && e.dist > 0.91 && Math.hypot(e.x - pPos.x, e.y - pPos.y) < 20 * this.u) {
          this.enemies.splice(i, 1);
          this.spawnExplosion(e.x, e.y, '#ff5500', 18);
          this.damagePlayer();
        }
      }
    }

    updatePowerups(dt) {
      if (this.isChanceStage) return;

      this.satelliteTimer -= dt;
      if (this.satelliteTimer <= 0 && this.powerups.length === 0) {
        this.satelliteTimer = 15.0;
        const angle = this.player.angle + (Math.random() < 0.5 ? 1.1 : -1.1);
        const pos = this.projectPoint(angle, 0.06);
        this.powerups.push({
          angle,
          dist: 0.06,
          timer: 10.0,
          x: pos.x,
          y: pos.y,
          scale: 0.35
        });
      }

      for (let i = this.powerups.length - 1; i >= 0; i--) {
        const pu = this.powerups[i];
        pu.timer -= dt;
        pu.dist = Math.min(0.75, pu.dist + 0.12 * dt);
        pu.angle += 1.1 * dt;
        const pos = this.projectPoint(pu.angle, pu.dist);
        pu.x = pos.x;
        pu.y = pos.y;
        pu.scale = 0.45 + pu.dist * 0.65;
        if (pu.timer <= 0) {
          this.powerups.splice(i, 1);
        }
      }
    }

    updateHazards(dt) {
      if (this.isChanceStage || this.stageNumber < 2) return;

      this.hazardTimer -= dt;
      if (this.hazardTimer <= 0) {
        this.hazardTimer = Math.max(6.5, 12.0 - this.planetIndex * 0.6);
        if (Math.random() < 0.55 && this.laserTraps.length === 0) {
          const baseA = Math.random() * Math.PI * 2;
          this.laserTraps.push({
            angleA: baseA - 0.22,
            angleB: baseA + 0.22,
            dist: 0.05,
            rotSpeed: (Math.random() < 0.5 ? 1 : -1) * 0.45
          });
        } else if (this.meteors.length < 2) {
          this.meteors.push({
            angle: Math.random() * Math.PI * 2,
            dist: 0.04,
            spin: Math.random() * Math.PI * 2
          });
        }
      }

      const pPos = this.projectPoint(this.player.angle, 1.0);

      for (let i = this.laserTraps.length - 1; i >= 0; i--) {
        const trap = this.laserTraps[i];
        trap.dist += 0.21 * dt;
        trap.angleA += trap.rotSpeed * dt;
        trap.angleB += trap.rotSpeed * dt;

        if (trap.dist > 1.08) {
          this.laserTraps.splice(i, 1);
          continue;
        }

        if (this.player.invuln <= 0 && trap.dist > 0.90) {
          const pA = this.projectPoint(trap.angleA, trap.dist);
          const pB = this.projectPoint(trap.angleB, trap.dist);
          if (this.distToSegment(pPos, pA, pB) < 16 * this.u) {
            this.laserTraps.splice(i, 1);
            this.damagePlayer();
          }
        }
      }

      for (let i = this.meteors.length - 1; i >= 0; i--) {
        const m = this.meteors[i];
        m.dist += 0.27 * dt;
        m.spin += 3.0 * dt;
        if (m.dist > 1.08) {
          this.meteors.splice(i, 1);
          continue;
        }
        const mPos = this.projectPoint(m.angle, m.dist);
        if (this.player.invuln <= 0 && m.dist > 0.90 && Math.hypot(mPos.x - pPos.x, mPos.y - pPos.y) < 18 * this.u) {
          this.meteors.splice(i, 1);
          this.damagePlayer();
        }
      }
    }

    distToSegment(p, v, w) {
      const l2 = (v.x - w.x) ** 2 + (v.y - w.y) ** 2;
      if (l2 === 0) return Math.hypot(p.x - v.x, p.y - v.y);
      let t = ((p.x - v.x) * (w.x - v.x) + (p.y - v.y) * (w.y - v.y)) / l2;
      t = Math.max(0, Math.min(1, t));
      return Math.hypot(p.x - (v.x + t * (w.x - v.x)), p.y - (v.y + t * (w.y - v.y)));
    }

    damagePlayer() {
      if (this.player.shield > 0) return;
      const pPos = this.projectPoint(this.player.angle, 1.0);
      this.spawnExplosion(pPos.x, pPos.y, '#ff2a4b', 34);
      if (window.ArcadeAudio) window.ArcadeAudio.playExplosion(true);

      this.player.dualLaser = false;
      this.lives -= 1;
      this.updateHUD();

      if (this.lives <= 0) {
        this.state = 'SCORE';
        this.scoreTimer = 4;
        this.bannerTimer = 0;
        if (window.ArcadeAudio) {
          window.ArcadeAudio.stopMusic();
          window.ArcadeAudio.playGameOver();
        }
        if (this.finalScoreEl) this.finalScoreEl.textContent = String(this.score);
      } else {
        this.player.invuln = 2.5;
      }
    }

    checkWaveCompletion() {
      if (this.state !== 'PLAYING' || this.waveQueue.length > 0 || this.enemies.length > 0) return;

      this.laserTraps = [];
      this.meteors = [];
      this.stageNumber += 1;

      if (this.isChanceStage) {
        if (this.chanceTotalEnemies > 0 && this.chanceDestroyed >= this.chanceTotalEnemies) {
          this.addScore(10000);
          this.showBanner('PERFECT! 10,000 BONUS!', 2.4);
        } else {
          const nextPlanet = PLANETS[(this.planetIndex + 1) % PLANETS.length];
          this.showBanner(`WARPING TO ${nextPlanet.name}`, 2.2);
        }
        this.isChanceStage = false;
        this.planetIndex = (this.planetIndex + 1) % PLANETS.length;
        this.warpsRemaining = PLANETS[this.planetIndex].warps;
      } else {
        this.warpsRemaining -= 1;
        if (this.warpsRemaining <= 0) {
          this.isChanceStage = true;
          this.showBanner(`CHANCE STAGE - ${PLANETS[this.planetIndex].name}!`, 2.4, 'NO DAMAGE • SHOOT ALL SHIPS!');
        } else {
          const pName = PLANETS[this.planetIndex].name;
          const label = this.warpsRemaining === 1 ? `1 WARP TO ${pName}` : `${this.warpsRemaining} WARPS TO ${pName}`;
          this.showBanner(label, 2.0);
        }
      }

      this.state = 'WARPING';
      this.warpTimer = 2.0;
      this.updateHUD();
      if (window.ArcadeAudio) window.ArcadeAudio.playWarpFanfare();
    }

    spawnExplosion(x, y, color, count) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = (40 + Math.random() * 190) * this.u;
        this.particles.push({
          x,
          y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          life: 0.35 + Math.random() * 0.35,
          maxLife: 0.7,
          color,
          size: (2 + Math.random() * 2.5) * this.u
        });
      }
    }

    updateParticles(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.life -= dt;
        if (pt.life <= 0) {
          this.particles.splice(i, 1);
        }
      }
    }

    /* ----------------------------------------------------------------------
       RENDERING PIPELINE
       ---------------------------------------------------------------------- */
    render() {
      const ctx = this.ctx;
      ctx.fillStyle = this.isModernTheme ? '#0b0e14' : '#000000';
      ctx.fillRect(0, 0, this.width, this.height);

      for (let i = 0; i < this.stars.length; i++) {
        const s = this.stars[i];
        const pos = this.projectPoint(s.angle, s.dist);
        const sz = s.size * (0.35 + s.dist * 1.15);
        ctx.fillStyle = `hsla(${s.hue}, 85%, 72%, ${Math.min(1, 0.25 + s.dist)})`;
        ctx.fillRect(pos.x - sz * 0.5, pos.y - sz * 0.5, sz, sz);
      }

      ctx.save();
      ctx.strokeStyle = this.isModernTheme ? 'rgba(56, 189, 248, 0.14)' : 'rgba(0, 240, 255, 0.18)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(this.cx, this.cy, this.rx, this.ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      if ((this.state === 'WARPING' || this.isChanceStage) && window.ArcadeSprites) {
        const planet = PLANETS[this.planetIndex] || PLANETS[0];
        const prog = this.state === 'WARPING' ? (1 - this.warpTimer / 2.0) : 0.65;
        const pRadius = Math.max(8, Math.min(this.rx, this.ry) * (0.08 + prog * 0.18));
        window.ArcadeSprites.drawPlanet(ctx, this.cx, this.cy, pRadius, planet);
      }

      if (window.ArcadeSprites) {
        for (let i = 0; i < this.powerups.length; i++) {
          window.ArcadeSprites.drawPowerup(ctx, this.powerups[i], this.timeSec);
        }
      }

      for (let i = 0; i < this.laserTraps.length; i++) {
        const trap = this.laserTraps[i];
        const pA = this.projectPoint(trap.angleA, trap.dist);
        const pB = this.projectPoint(trap.angleB, trap.dist);
        const r = Math.max(3, 8 * trap.dist) * this.u;

        ctx.save();
        ctx.strokeStyle = Math.floor(this.timeSec * 20) % 2 === 0 ? '#ffe600' : '#ff2a85';
        ctx.lineWidth = Math.max(2, 4 * trap.dist) * this.u;
        ctx.beginPath();
        ctx.moveTo(pA.x, pA.y);
        ctx.lineTo(pB.x, pB.y);
        ctx.stroke();

        [pA, pB].forEach((node) => {
          ctx.fillStyle = '#00f0ff';
          ctx.beginPath();
          ctx.arc(node.x, node.y, r, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.restore();
      }

      for (let i = 0; i < this.meteors.length; i++) {
        const m = this.meteors[i];
        const mPos = this.projectPoint(m.angle, m.dist);
        const r = Math.max(4, 13 * m.dist) * this.u;
        ctx.save();
        ctx.translate(mPos.x, mPos.y);
        ctx.rotate(m.spin);
        ctx.fillStyle = '#9ca3af';
        ctx.strokeStyle = '#f97316';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let v = 0; v < 7; v++) {
          const a = (v / 7) * Math.PI * 2;
          const rad = r * (v % 2 === 0 ? 1.0 : 0.72);
          if (v === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
          else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      const sortedEnemies = this.enemies.slice().sort((a, b) => a.dist - b.dist);
      for (let i = 0; i < sortedEnemies.length; i++) {
        const e = sortedEnemies[i];
        if (window.ArcadeSprites) {
          window.ArcadeSprites.drawEnemy(ctx, e, this.isModernTheme, this.timeSec);
        } else {
          ctx.fillStyle = '#ff2a85';
          ctx.beginPath();
          ctx.arc(e.x, e.y, 12 * e.scale, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      for (let i = 0; i < this.bullets.length; i++) {
        const b = this.bullets[i];
        const p1 = this.projectPoint(b.angle, b.dist);
        const p2 = this.projectPoint(b.angle, Math.max(0.01, b.dist - 0.055));
        ctx.strokeStyle = b.dual ? '#00f5ff' : '#ffe600';
        ctx.lineWidth = Math.max(2, 4.2 * b.dist) * this.u;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }

      for (let i = 0; i < this.enemyBullets.length; i++) {
        const eb = this.enemyBullets[i];
        const pos = this.projectPoint(eb.angle, eb.dist);
        const r = Math.max(2.5, 5.5 * eb.dist) * this.u;
        ctx.fillStyle = '#ff3b30';
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, r * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }

      if (this.state === 'PLAYING' || this.state === 'WARPING' || this.state === 'PAUSED') {
        const pPos = this.projectPoint(this.player.angle, 1.0);
        const inwardAngle = Math.atan2(this.cy - pPos.y, this.cx - pPos.x);
        const drawRot = inwardAngle + Math.PI / 2;

        if (window.ArcadeSprites) {
          window.ArcadeSprites.drawPlayer(
            ctx,
            pPos.x,
            pPos.y,
            drawRot + Math.PI / 2,
            this.player.bank,
            this.player.invuln,
            this.isModernTheme,
            this.timeSec
          );
        }
      }

      const shield = this.player.shield;
      if (shield > 0 && this.state !== 'SCORE' && (shield > 1.5 || Math.floor(shield * 8) % 2)) {
        const s = this.projectPoint(this.player.angle, 1.0);
        ctx.save();
        ctx.strokeStyle = '#00f5ff';
        ctx.fillStyle = 'rgba(0,245,255,0.18)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(s.x, s.y, (34 + Math.sin(this.timeSec * 10) * 2) * this.u, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      for (let i = 0; i < this.particles.length; i++) {
        const pt = this.particles[i];
        ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        ctx.fillStyle = pt.color;
        ctx.fillRect(pt.x - pt.size * 0.5, pt.y - pt.size * 0.5, pt.size, pt.size);
      }
      ctx.globalAlpha = 1;

      if (this.bannerTimer > 0 && this.bannerText) {
        ctx.save();
        ctx.font = `bold ${Math.max(16, Math.floor(Math.min(this.width, this.height) * 0.036))}px monospace`;
        ctx.textAlign = 'center';
        ctx.fillStyle = this.isModernTheme ? '#38bdf8' : '#00f5ff';
        ctx.fillText(this.bannerText, this.cx, this.cy - Math.min(this.rx, this.ry) * 0.45);
        if (this.bannerSubText) {
          ctx.font = `bold ${Math.max(12, Math.floor(Math.min(this.width, this.height) * 0.022))}px monospace`;
          ctx.fillStyle = '#ffe600';
          ctx.fillText(this.bannerSubText, this.cx, this.cy - Math.min(this.rx, this.ry) * 0.37);
        }
        ctx.restore();
      }

      if (this.state === 'SCORE') {
        const u = Math.min(this.width, this.height);
        const line = (text, dy, size, color) => {
          ctx.font = `${Math.floor(u * size)}px 'Press Start 2P', monospace`;
          ctx.fillStyle = color;
          ctx.shadowColor = color;
          ctx.shadowBlur = 18;
          ctx.fillText(text, this.cx, this.cy + u * dy);
        };
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.7)';
        ctx.fillRect(0, 0, this.width, this.height);
        ctx.textAlign = 'center';
        line('GAME OVER', -0.18, 0.065, '#ff2a85');
        line('YOUR SCORE', -0.05, 0.035, '#00f5ff');
        line(String(this.score), 0.11, 0.11, '#ffe600');
        if (this.newHigh) line('NEW HIGH SCORE!', 0.23, 0.035, '#ffffff');
        ctx.restore();
      }

      if (this.state === 'PAUSED') {
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fillRect(0, 0, this.width, this.height);
        ctx.font = 'bold 28px monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffffff';
        ctx.fillText('PAUSED', this.cx, this.cy);
        ctx.restore();
      }
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    window.orbitalGame = new OrbitalVortexGame();
  });
})();
