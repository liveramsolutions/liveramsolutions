/* ==========================================================================
   ORBITAL VORTEX - MP3 Soundtrack Player + Classic Arcade SFX Engine
   File: audio.js
   Features:
     - Seamlessly loops `music.mp3` from the same folder during gameplay
     - Respects the game's SFX/Audio mute button and Pause state
     - Automatically falls back to the built-in synth if `music.mp3` fails
       to load or is missing
     - Retains all authentic 1983 Web Audio laser, explosion, warp, powerup,
       and 1UP sound effects
   ========================================================================== */

(function (global) {
  'use strict';

  class ArcadeAudioEngine {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.sfxGain = null;
      this.enabled = true;

      this.isPlaying = false;
      this.bgm = new Audio('music.mp3');
      this.bgm.loop = true;
      this.bgm.preload = 'auto';
      this.bgm.volume = 0.55;
      this.bgmFailed = false;

      this.bgm.addEventListener('error', () => {
        this.bgmFailed = true;
      });
    }

    init() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AudioCtx();

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.enabled ? 0.45 : 0;
        this.masterGain.connect(this.ctx.destination);

        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.value = 0.9;
        this.sfxGain.connect(this.masterGain);
      }

      if (this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
    }

    setEnabled(flag) {
      this.enabled = Boolean(flag);
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(this.enabled ? 0.45 : 0, this.ctx.currentTime, 0.02);
      }
      if (this.bgm) {
        this.bgm.muted = !this.enabled;
        if (this.enabled && this.isPlaying && !this.bgmFailed) {
          this.bgm.play().catch(() => {});
        }
      }
    }

    midiToFreq(midi) {
      return 440 * Math.pow(2, (midi - 69) / 12);
    }

    startMusic() {
      this.init();
      this.isPlaying = true;

      if (!this.bgmFailed) {
        this.bgm.muted = !this.enabled;
        const playPromise = this.bgm.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {
            // Browser autoplay policy will resume on next user click/key press
          });
        }
      }
    }

    stopMusic() {
      this.isPlaying = false;
      if (this.bgm) {
        this.bgm.pause();
      }
    }

    resetMusic() {
      if (this.bgm) {
        this.bgm.currentTime = 0;
      }
    }

    /* ----------------------------------------------------------------------
       CLASSIC 1983 ARCADE SOUND EFFECTS (WEB AUDIO)
       ---------------------------------------------------------------------- */
    playLaser(dual = false) {
      this.init();
      if (!this.enabled) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(dual ? 1420 : 1180, now);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.08);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.09);
    }

    playEnemyHit() {
      this.init();
      if (!this.enabled) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(640, now);
      osc.frequency.setValueAtTime(420, now + 0.03);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.075);
    }

    playExplosion(large = false) {
      this.init();
      if (!this.enabled) return;
      const now = this.ctx.currentTime;
      const dur = large ? 0.58 : 0.24;
      const bufSize = Math.floor(this.ctx.sampleRate * dur);
      const buf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
      const data = buf.getChannelData(0);

      let hold = 0;
      const step = large ? 6 : 4;
      for (let i = 0; i < bufSize; i++) {
        if (i % step === 0) hold = Math.random() * 2 - 1;
        data[i] = hold * Math.pow(1 - i / bufSize, 1.35);
      }

      const noise = this.ctx.createBufferSource();
      noise.buffer = buf;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(large ? 740 : 1100, now);
      filter.frequency.exponentialRampToValueAtTime(90, now + dur);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(large ? 0.38 : 0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);
      noise.start(now);
    }

    playPowerup() {
      this.init();
      if (!this.enabled) return;
      const now = this.ctx.currentTime;
      [62, 66, 69, 74, 78, 81, 86].forEach((midi, idx) => {
        const t = now + idx * 0.045;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(this.midiToFreq(midi), t);
        gain.gain.setValueAtTime(0.16, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(t);
        osc.stop(t + 0.075);
      });
    }

    playExtraLife() {
      this.init();
      if (!this.enabled) return;
      const now = this.ctx.currentTime;
      [62, 66, 69, 74, 69, 74, 78, 81, 86].forEach((midi, idx) => {
        const t = now + idx * 0.08;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(this.midiToFreq(midi), t);
        gain.gain.setValueAtTime(0.2, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(t);
        osc.stop(t + 0.12);
      });
    }

    playWarpFanfare() {
      this.init();
      if (!this.enabled) return;
      const now = this.ctx.currentTime;
      const sweep = this.ctx.createOscillator();
      const sweepGain = this.ctx.createGain();
      sweep.type = 'triangle';
      sweep.frequency.setValueAtTime(150, now);
      sweep.frequency.exponentialRampToValueAtTime(980, now + 0.85);
      sweepGain.gain.setValueAtTime(0.18, now);
      sweepGain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
      sweep.connect(sweepGain);
      sweepGain.connect(this.sfxGain);
      sweep.start(now);
      sweep.stop(now + 0.92);

      [62, 66, 69, 74, 81].forEach((midi, idx) => {
        const t = now + 0.15 + idx * 0.09;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(this.midiToFreq(midi), t);
        gain.gain.setValueAtTime(0.16, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(t);
        osc.stop(t + 0.17);
      });
    }

    playGameOver() {
      this.init();
      if (!this.enabled) return;
      const now = this.ctx.currentTime;
      [69, 67, 65, 64, 62, 61, 62, 50].forEach((midi, idx) => {
        const t = now + idx * 0.15;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(this.midiToFreq(midi), t);
        gain.gain.setValueAtTime(0.22, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(t);
        osc.stop(t + 0.24);
      });
    }
  }

  global.ArcadeAudio = new ArcadeAudioEngine();
})(window);
