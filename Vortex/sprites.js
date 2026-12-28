/* ==========================================================================
   ORBITAL VORTEX - Authentic 1983 Arcade Pixel-Art & Vector Sprite Engine
   File: sprites.js
   Fixes & Improvements:
     - Bulletproof finite-number guards on all canvas gradients & transforms
       (fixes TypeError: Failed to execute 'createRadialGradient' when radius <= 0)
     - Crisp pixel-art offscreen sprite matrices modeled after the 1983 arcade:
       * Iconic white/red/blue twin-nacelle delta starfighter + animated flames
       * 2-frame flapping crimson-and-gold Hornet/Wasp drones
       * 2-frame spinning UFO Saucers with alternating rim lights
       * 2-HP Armored Commander ships (with damaged hull variant)
       * 3-Orb Satellite power-up & 3D shaded Solar System planets
   ========================================================================== */

(function (global) {
  'use strict';

  const PALETTE = {
    '.': null,
    'W': '#ffffff',
    'S': '#c4d2e8',
    'G': '#6f82a3',
    'R': '#ff2a4b',
    'D': '#9e0b28',
    'B': '#1e90ff',
    'C': '#00f5ff',
    'Y': '#ffd700',
    'O': '#ff7b00',
    'P': '#d946ef',
    'V': '#7e22ce',
    'K': '#111625'
  };

  const ART = {
    player: [
      '.......WW.......',
      '......WWWW......',
      '......WCCW......',
      '.....WWBBWW.....',
      '.....WBBBBW.....',
      '....RWWBBWWR....',
      '...RRWWWWWWWRR..',
      '..RRRWWSSWWWRRR.',
      '.BRRRWWSSWWWRRRB',
      'BBRRRWSSSSWWRRBB',
      'BBRRWWSSSSWWRRBB',
      'BYRRWWSSSSWWRRYB',
      'B.RR.WSSSSW.RR.B',
      '..D..WGGGGW..D..',
      '.....DG..GD.....',
      '................'
    ],
    hornet_0: [
      '....YY....YY....',
      '.....YY..YY.....',
      '....RRRRRRRR....',
      '..RRRRYYYYRRRR..',
      '.RRRRYYKKYYRRRR.',
      'RRRRRYYYYYYRRRRR',
      'RRR.RRRRRRRR.RRR',
      'RR..RRYYYYRR..RR',
      '....RRRRRRRR....',
      '.....RR..RR.....',
      '....YY....YY....',
      '................'
    ],
    hornet_1: [
      '....YY....YY....',
      '.....YY..YY.....',
      '....RRRRRRRR....',
      '...RRRYYYYRRR...',
      '..RRRRYYKKYYRRRR',
      '..RRRRYYYYYYRRRR',
      '...RRRRRRRRRR...',
      '....RRYYYYRR....',
      '....RRRRRRRR....',
      '.....RR..RR.....',
      '.....YY..YY.....',
      '................'
    ],
    saucer_0: [
      '.....CCCCCC.....',
      '....CWWWWWWC....',
      '...CCBBBBBBCC...',
      '..RRRRRRRRRRRR..',
      '.RRYRRRYRRRYRRR.',
      'RRRRRRRRRRRRRRRR',
      '.DDDDDDDDDDDDDD.',
      '...GG..GG..GG...',
      '................',
      '................',
      '................',
      '................'
    ],
    saucer_1: [
      '.....CCCCCC.....',
      '....CWWWWWWC....',
      '...CCBBBBBBCC...',
      '..RRRRRRRRRRRR..',
      '.RYRRRYRRRYRRRY.',
      'RRRRRRRRRRRRRRRR',
      '.DDDDDDDDDDDDDD.',
      '..GG...GG...GG..',
      '................',
      '................',
      '................',
      '................'
    ],
    commander_0: [
      '..YY........YY..',
      '..YY..PPPP..YY..',
      '..PPPPWWWWPPPP..',
      '.PPPPWWCCWWPPPP.',
      'PPPPPPWWWWPPPPPP',
      'PP.PPPPPPPPPP.PP',
      'PP.VVPPPPPPVV.PP',
      'PP..VVYYYYVV..PP',
      '....VV....VV....',
      '...YY......YY...',
      '................',
      '................'
    ],
    commander_1: [
      '..YY........YY..',
      '..YY..PPPP..YY..',
      '..PPPPWWWWPPPP..',
      '.PPPPWWCCWWPPPP.',
      'PPPPPPWWWWPPPPPP',
      'PP..PPPPPPPP..PP',
      'PP..VVPPPPVV..PP',
      'PP...VVYYVV...PP',
      '.....VV..VV.....',
      '....YY....YY....',
      '................',
      '................'
    ],
    commander_dmg: [
      '..YY........YY..',
      '..YY..RRRR..YY..',
      '..RRRRWWWWWRRR..',
      '.RRRRWWYYWWRRRR.',
      'RRRRRRWWWWRRRRRR',
      'RR.RRRRRRRRRR.RR',
      'RR.DDRRRRRRDD.RR',
      'RR..DDYYYYDD..RR',
      '....DD....DD....',
      '...YY......YY...',
      '................',
      '................'
    ]
  };

  class ArcadeSpriteSheet {
    constructor() {
      this.cache = {};
      this.buildAll();
    }

    bakeMatrix(matrix, scale) {
      const h = matrix.length;
      const w = matrix[0].length;
      const canvas = document.createElement('canvas');
      canvas.width = w * scale;
      canvas.height = h * scale;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = false;

      for (let y = 0; y < h; y++) {
        const row = matrix[y];
        for (let x = 0; x < w; x++) {
          const color = PALETTE[row[x]];
          if (color) {
            ctx.fillStyle = color;
            ctx.fillRect(x * scale, y * scale, scale, scale);
          }
        }
      }
      return canvas;
    }

    buildAll() {
      this.cache.player = this.bakeMatrix(ART.player, 3);
      this.cache.hornet_0 = this.bakeMatrix(ART.hornet_0, 3);
      this.cache.hornet_1 = this.bakeMatrix(ART.hornet_1, 3);
      this.cache.saucer_0 = this.bakeMatrix(ART.saucer_0, 3);
      this.cache.saucer_1 = this.bakeMatrix(ART.saucer_1, 3);
      this.cache.commander_0 = this.bakeMatrix(ART.commander_0, 3);
      this.cache.commander_1 = this.bakeMatrix(ART.commander_1, 3);
      this.cache.commander_dmg = this.bakeMatrix(ART.commander_dmg, 3);
    }

    drawPlayer(ctx, x, y, angleRad, bankTilt, invulnTimer, isModern, timeSec) {
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;

      if (invulnTimer > 0 && Math.floor(invulnTimer * 18) % 2 === 0) {
        return;
      }

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angleRad - Math.PI / 2 + (bankTilt || 0) * 0.28);
      ctx.scale(this.unit || 1, this.unit || 1);

      if (!isModern) {
        ctx.shadowColor = '#00f0ff';
        ctx.shadowBlur = 12;
      }

      // Twin thruster flames
      const flicker = 8 + Math.sin(timeSec * 55) * 4;
      ctx.fillStyle = '#ff6a00';
      ctx.fillRect(-9, 16, 4, flicker);
      ctx.fillRect(5, 16, 4, flicker);
      ctx.fillStyle = '#fff066';
      ctx.fillRect(-8, 16, 2, flicker * 0.6);
      ctx.fillRect(6, 16, 2, flicker * 0.6);

      const sprite = this.cache.player;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(sprite, -sprite.width / 2, -sprite.height / 2);

      ctx.restore();
    }

    drawEnemy(ctx, enemy, isModern, timeSec) {
      if (!enemy || !Number.isFinite(enemy.x) || !Number.isFinite(enemy.y)) return;
      const scale = Math.max(0.05, Number.isFinite(enemy.scale) ? enemy.scale : 0.5);
      const frame = Math.floor(timeSec * 8 + (enemy.animOffset || 0)) % 2;

      let key = 'hornet_' + frame;
      if (enemy.type === 'saucer') {
        key = 'saucer_' + frame;
      } else if (enemy.type === 'commander') {
        key = enemy.hp <= 1 ? 'commander_dmg' : 'commander_' + frame;
      }

      const sprite = this.cache[key] || this.cache.hornet_0;

      ctx.save();
      ctx.translate(enemy.x, enemy.y);
      if (enemy.type === 'saucer') {
        ctx.rotate(Math.sin(timeSec * 6 + (enemy.animOffset || 0)) * 0.25);
      } else if (Number.isFinite(enemy.heading)) {
        ctx.rotate(enemy.heading + Math.PI / 2);
      }
      ctx.scale(scale * (this.unit || 1), scale * (this.unit || 1));

      if (!isModern) {
        ctx.shadowColor = enemy.type === 'commander' ? '#ff2a85' : '#ffae00';
        ctx.shadowBlur = 10;
      }

      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(sprite, -sprite.width / 2, -sprite.height / 2);
      ctx.restore();
    }

    drawPowerup(ctx, pu, timeSec) {
      if (!pu || !Number.isFinite(pu.x) || !Number.isFinite(pu.y)) return;
      const scale = Math.max(0.1, Number.isFinite(pu.scale) ? pu.scale : 0.6) * (this.unit || 1);
      const r = Math.max(2, 12 * scale);

      ctx.save();
      ctx.translate(pu.x, pu.y);

      for (let i = 0; i < 3; i++) {
        const a = timeSec * 5 + (i * Math.PI * 2) / 3;
        const ox = Math.cos(a) * r;
        const oy = Math.sin(a) * r;
        const orbR = Math.max(1.5, 4.5 * scale);

        ctx.fillStyle = i === 0 ? '#00f5ff' : i === 1 ? '#ffd700' : '#ff2a85';
        ctx.beginPath();
        ctx.arc(ox, oy, orbR, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ox - orbR * 0.25, oy - orbR * 0.25, orbR * 0.35, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    drawPlanet(ctx, x, y, radius, planetConfig) {
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(radius) || radius <= 0.5) {
        return;
      }

      const r = Math.max(1, radius);
      const primary = (planetConfig && planetConfig.color) || '#3b82f6';
      const secondary = (planetConfig && planetConfig.accent) || '#1d4ed8';

      ctx.save();
      ctx.translate(x, y);

      const ring = (from, to) => {
        if (!planetConfig || !planetConfig.hasRing) return;
        ctx.strokeStyle = 'rgba(255, 224, 150, 0.8)';
        ctx.lineWidth = Math.max(1.5, r * 0.14);
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 1.85, r * 0.45, -0.32, from, to);
        ctx.stroke();
      };
      ring(Math.PI, Math.PI * 2);

      const grad = ctx.createRadialGradient(-r * 0.32, -r * 0.32, r * 0.08, 0, 0, r);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.28, primary);
      grad.addColorStop(0.78, secondary);
      grad.addColorStop(1, '#05070d');

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      ring(0, Math.PI);

      ctx.restore();
    }
  }

  global.ArcadeSprites = new ArcadeSpriteSheet();
})(window);
