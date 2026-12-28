(function () {
  'use strict';

  window.addEventListener('DOMContentLoaded', () => {
    const game = window.orbitalGame;
    const sprites = window.ArcadeSprites;

        let haptics = localStorage.getItem('orbital_vortex_haptics') !== '0';
    const hapticBtn = document.getElementById('hapticBtn');
    const label = () => { hapticBtn.textContent = haptics ? 'HAPTICS: ON' : 'HAPTICS: OFF'; };
    label();
    hapticBtn.addEventListener('click', () => {
      haptics = !haptics;
      localStorage.setItem('orbital_vortex_haptics', haptics ? '1' : '0');
      label();
    });

    const tap = (pattern) => {
      if (haptics) navigator.vibrate?.(pattern);
    };
    const buzz = (pattern, duration, strength) => {
      if (!haptics) return;
      tap(pattern);
      for (const g of navigator.getGamepads?.() || []) {
        g?.vibrationActuator?.playEffect?.('dual-rumble', {
          duration,
          strongMagnitude: strength,
          weakMagnitude: strength
        }).catch(() => {});
      }
    };

    const damage = game.damagePlayer.bind(game);
    game.damagePlayer = () => {
      const shielded = game.player.shield > 0;
      damage();
      if (shielded) return;
      if (game.state === 'SCORE') buzz([200, 80, 200, 80, 400], 900, 1);
      else buzz(180, 300, 0.9);
    };

    const banner = game.showBanner.bind(game);
    game.showBanner = (text, ...rest) => {
      banner(text, ...rest);
      if (/POWER-UP|SHIELD|1UP/.test(text)) buzz([40, 40, 80], 180, 0.5);
    };

    ['.touch-pad-left', '#touchFire'].forEach((selector) => {
      document.querySelector(selector).addEventListener('pointerdown', () => tap(12));
    });

    if (localStorage.getItem('orbital_vortex_flip') === '1') document.body.classList.add('flipped');
    document.getElementById('flipBtn').addEventListener('click', () => {
      const on = document.body.classList.toggle('flipped');
      localStorage.setItem('orbital_vortex_flip', on ? '1' : '0');
    });
    document.getElementById('backBtn').addEventListener('click', () => {
      window.location.href = '../index.html';
    });

    const art = (panel, first, draw, w, h, label) => {
      const box = document.createElement('div');
      box.className = 'space-art';
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      draw(ctx);
      box.append(c, label);
      document.getElementById(panel)[first ? 'prepend' : 'append'](box);
    };
    const ship = (key) => (ctx) => ctx.drawImage(sprites.cache[key], 0, 0, 72, 54);
    const planet = (color, accent, hasRing) => (ctx) => sprites.drawPlanet(ctx, 70, 40, 30, { color, accent, hasRing });

    art('hud-left', true, planet('#fbbf24', '#b45309', true), 140, 80, '');
    art('hud-left', false, ship('saucer_0'), 72, 48, '100 PTS');
    art('hud-right', true, ship('commander_0'), 72, 48, '300 PTS');
    art('hud-right', true, ship('hornet_0'), 72, 54, '100 PTS');
    art('hud-right', false, planet('#38bdf8', '#0284c7', false), 140, 80, '');

    const pad = document.querySelector('.touch-pad-left');
    const leftBtn = document.getElementById('touchLeft');
    const rightBtn = document.getElementById('touchRight');
    let slideId = null;
    const steer = (left, right) => {
      game.keys.left = left;
      game.keys.right = right;
      leftBtn.classList.toggle('pressed', left);
      rightBtn.classList.toggle('pressed', right);
    };
    const slide = (e) => {
      const a = leftBtn.getBoundingClientRect();
      const b = rightBtn.getBoundingClientRect();
      const isLeft = e.clientX < (a.right + b.left) / 2;
      steer(isLeft, !isLeft);
    };
    pad.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      slideId = e.pointerId;
      pad.setPointerCapture(slideId);
      game.resume();
      slide(e);
    });
    pad.addEventListener('pointermove', (e) => {
      if (e.pointerId === slideId) slide(e);
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((type) => pad.addEventListener(type, (e) => {
      if (e.pointerId !== slideId) return;
      slideId = null;
      steer(false, false);
    }));
    pad.addEventListener('contextmenu', (e) => e.preventDefault());

    let startHeld = false;
    let fireHeld = false;

    const poll = () => {
      let dir = 0;
      let aim = null;
      let fire = false;
      let start = false;

      for (const pad of navigator.getGamepads ? navigator.getGamepads() : []) {
        if (!pad) continue;
        const down = (i) => Boolean(pad.buttons[i] && pad.buttons[i].pressed);
        const x = pad.axes[0] || 0;
        const y = pad.axes[1] || 0;
        if (Math.hypot(x, y) > 0.45) aim = Math.atan2(y, x);
        if (down(14) || down(4)) dir += 1;
        if (down(15)) dir -= 1;
        if (pad.mapping !== 'standard') {
          const hat = pad.axes[9];
          if (hat > 0.6 && hat < 0.85) dir += 1;
          if (hat > -0.55 && hat < -0.3) dir -= 1;
        }
        fire = fire || [0, 1, 2, 5, 7].some(down);
        start = start || down(9);
      }

      const pressed = fire && !fireHeld;
      if ((start && !startHeld) || pressed) {
        if (game.state === 'MENU' || game.state === 'GAMEOVER') game.startNewGame();
        else if (start && !startHeld) game.togglePause();
      }
      if (pressed || dir || aim !== null) game.resume();

      game.padDir = Math.sign(dir);
      game.padAim = dir ? null : aim;
      game.padFire = fire;
      startHeld = start;
      fireHeld = fire;
      requestAnimationFrame(poll);
    };
    poll();
  });
})();
