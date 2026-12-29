/* ==========================================================================
   CardVault Solitaire — Procedural Web Audio Card Foley Engine (sound-engine.js)
   Synthesizes realistic paper dealing flicks, felt card placement thuds,
   foundation chimes, and victory fanfare with zero external audio files.
   ========================================================================== */

(() => {
  "use strict";

  const MUTE_KEY = "CardVault_Muted_v1";

  class CardSoundEngine {
    constructor() {
      this.ctx = null;
      this.noiseBuffer = null;
      this.muted = this.loadMuteState();
    }

    loadMuteState() {
      try {
        return localStorage.getItem(MUTE_KEY) === "true";
      } catch {
        return false;
      }
    }

    saveMuteState() {
      try {
        localStorage.setItem(MUTE_KEY, String(this.muted));
      } catch {
        // Ignore storage errors
      }
    }

    isMuted() {
      return this.muted;
    }

    setMuted(flag) {
      this.muted = Boolean(flag);
      this.saveMuteState();
      return this.muted;
    }

    toggleMute() {
      return this.setMuted(!this.muted);
    }

    ensureContext() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
        this.noiseBuffer = this.createWhiteNoiseBuffer(this.ctx);
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    createWhiteNoiseBuffer(ctx) {
      const length = Math.floor(ctx.sampleRate * 0.25);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      return buffer;
    }

    /* Crisp paper flick when dealing a card or flipping stock */
    playDeal(delaySec = 0) {
      const ctx = this.ensureContext();
      if (!ctx || !this.noiseBuffer) return;

      const t = ctx.currentTime + delaySec;

      // Filtered noise burst for paper slide
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(1600, t);
      filter.frequency.exponentialRampToValueAtTime(3400, t + 0.045);
      filter.Q.value = 1.8;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.22, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.055);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      src.start(t);
      src.stop(t + 0.06);
    }

    /* Multi-card cascade deal burst (e.g., initial deal or Spider 10-card row) */
    playMultiDeal(count = 5) {
      const capped = Math.min(count, 10);
      for (let i = 0; i < capped; i++) {
        this.playDeal(i * 0.032);
      }
    }

    /* Soft tactile felt thud when dropping/placing a card on tableau */
    playPlace() {
      const ctx = this.ensureContext();
      if (!ctx || !this.noiseBuffer) return;

      const t = ctx.currentTime;

      // Low body tap
      const osc = ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(155, t);
      osc.frequency.exponentialRampToValueAtTime(62, t + 0.048);

      const oscGain = ctx.createGain();
      oscGain.gain.setValueAtTime(0.18, t);
      oscGain.gain.exponentialRampToValueAtTime(0.001, t + 0.052);

      osc.connect(oscGain);
      oscGain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.055);

      // Subtle paper snap
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = "highpass";
      filter.frequency.value = 1900;

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.09, t);
      nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.03);

      src.connect(filter);
      filter.connect(nGain);
      nGain.connect(ctx.destination);
      src.start(t);
      src.stop(t + 0.035);
    }

    /* Bright harmonic chime when scoring to a Foundation or completing a Spider suit */
    playFoundation(rankIndex = 1) {
      const ctx = this.ensureContext();
      if (!ctx) return;

      this.playPlace();

      const t = ctx.currentTime;
      // Pentatonic pitch rises subtly with card rank (Ace -> King)
      const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
      const baseFreq = scale[(Math.max(1, rankIndex) - 1) % scale.length];

      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(baseFreq, t);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.25, t + 0.11);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.19);
    }

    /* Soft muted bump when an action or hint has no valid move */
    playInvalid() {
      const ctx = this.ensureContext();
      if (!ctx) return;

      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(110, t);
      osc.frequency.linearRampToValueAtTime(85, t + 0.08);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.095);
    }

    /* Celebratory 4-note chord arpeggio upon clearing the deck */
    playVictory() {
      const ctx = this.ensureContext();
      if (!ctx) return;

      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, i) => {
        const t = ctx.currentTime + i * 0.09;
        const osc = ctx.createOscillator();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, t);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.16, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.46);
      });
    }
  }

  window.CardSound = new CardSoundEngine();
})();
