/* ==========================================================================
 * PCG Visual Lab — Procedural Science ASMR & Cinema Sound Engine
 * 100% offline Web Audio API synthesizer (zero external audio files).
 * Exports a MediaStreamDestination so StudioRecorder muxes live sound
 * directly into exported 1080P 60fps MP4/WebM videos!
 * ========================================================================== */
(function (global) {
  'use strict';
  const PCGLab = (global.PCGLab = global.PCGLab || {});

  // Pentatonic scale frequencies (C5 -> G6) — always harmonious, never clashes
  const PENTATONIC = [
    523.25, 587.33, 659.25, 783.99, 880.0,
    1046.5, 1174.66, 1318.51, 1567.98
  ];

  class SoundEngine {
    constructor() {
      this.enabled = true;
      this.volume = 0.55;
      this.ctx = null;
      this.masterGain = null;
      this.recordDest = null;
      this._lastPluckTime = 0;
      this._lastLaserTime = 0;
      this._lastPingTime = 0;
    }

    ensureContext() {
      if (!this.enabled) return null;
      if (!this.ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtx) return null;
        try {
          this.ctx = new AudioCtx();
          this.masterGain = this.ctx.createGain();
          this.masterGain.gain.value = this.volume;

          // Subtle dynamics compressor so rapid algorithmic events never clip
          this.comp = this.ctx.createDynamicsCompressor();
          this.comp.threshold.value = -16;
          this.comp.ratio.value = 6;
          this.masterGain.connect(this.comp);
          this.comp.connect(this.ctx.destination);

          if (typeof this.ctx.createMediaStreamDestination === 'function') {
            this.recordDest = this.ctx.createMediaStreamDestination();
            this.comp.connect(this.recordDest);
          }
        } catch (err) {
          return null;
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    setEnabled(flag) {
      this.enabled = !!flag;
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(this.enabled ? this.volume : 0, this.ctx.currentTime, 0.03);
      }
    }

    setVolume(v) {
      this.volume = Math.max(0, Math.min(1, v));
      if (this.masterGain && this.ctx && this.enabled) {
        this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.03);
      }
    }

    getRecordStream() {
      if (!this.enabled) return null;
      const ctx = this.ensureContext();
      if (!ctx || !this.recordDest) return null;
      return this.recordDest.stream;
    }

    // Crisp tactile pentatonic marimba/glass pluck (building pop, road draw, WFC collapse)
    playPluck(normPitch = 0.5, gainScale = 0.24) {
      const ctx = this.ensureContext();
      if (!ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      if (now - this._lastPluckTime < 0.055) return; // clean rhythmic spacing
      this._lastPluckTime = now;

      const idx = Math.max(0, Math.min(PENTATONIC.length - 1, Math.floor(normPitch * PENTATONIC.length)));
      const freq = PENTATONIC[idx];

      const osc = ctx.createOscillator();
      const harm = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      harm.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      harm.frequency.setValueAtTime(freq * 2, now);

      const hGain = ctx.createGain();
      hGain.gain.value = 0.14;

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.02, gainScale), now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

      osc.connect(gain);
      harm.connect(hGain);
      hGain.connect(gain);
      gain.connect(this.masterGain);

      osc.start(now);
      harm.start(now);
      osc.stop(now + 0.26);
      harm.stop(now + 0.26);
    }

    // Futuristic crisp laser cut whoosh (OBB split / CGA scan sweep)
    playLaserSlice() {
      const ctx = this.ensureContext();
      if (!ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      if (now - this._lastLaserTime < 0.11) return;
      this._lastLaserTime = now;

      const osc = ctx.createOscillator();
      const filt = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.exponentialRampToValueAtTime(190, now + 0.14);

      filt.type = 'bandpass';
      filt.frequency.setValueAtTime(1600, now);
      filt.frequency.exponentialRampToValueAtTime(420, now + 0.14);
      filt.Q.value = 3.2;

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.16, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

      osc.connect(filt);
      filt.connect(gain);
      gain.connect(this.masterGain);

      osc.start(now);
      osc.stop(now + 0.18);
    }

    // Sparkling crystalline fifth chime (vertex snap / bridge lock / landmark)
    playSnapChime() {
      const ctx = this.ensureContext();
      if (!ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      [1046.5, 1567.98].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.03);
        gain.gain.setValueAtTime(0.0001, now + i * 0.03);
        gain.gain.exponentialRampToValueAtTime(0.16, now + i * 0.03 + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.03 + 0.35);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now + i * 0.03);
        osc.stop(now + i * 0.03 + 0.37);
      });
    }

    // Deep resonant sonar harmonic ping (Space Syntax BFS wave / WFC propagation)
    playWavePing(normDepth = 0.5) {
      const ctx = this.ensureContext();
      if (!ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      if (now - this._lastPingTime < 0.09) return;
      this._lastPingTime = now;

      const freq = 260 + normDepth * 420;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.03, now + 0.32);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.22, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.4);
    }

    // Lush warm major-9th completion swell when 3D city/tower finishes
    playClimaxChord() {
      const ctx = this.ensureContext();
      if (!ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      const notes = [261.63, 329.63, 392.0, 493.88, 587.33]; // Cmaj9
      notes.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = idx < 2 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(f, now + idx * 0.045);
        gain.gain.setValueAtTime(0.0001, now + idx * 0.045);
        gain.gain.linearRampToValueAtTime(0.085, now + idx * 0.045 + 0.14);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.045 + 1.35);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now + idx * 0.045);
        osc.stop(now + idx * 0.045 + 1.4);
      });
    }
  }

  PCGLab.Audio = new SoundEngine();
})(window);
