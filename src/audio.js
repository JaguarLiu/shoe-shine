/**
 * Velocity-reactive Web Audio API ASMR sound synthesizer
 * Generates tactile brushing, soapy foam lathering, metal blade scraping,
 * warm hairdryer airflow, velvety cream rubbing, and rhythmic buffing sounds.
 */
export class AsmrAudioEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.masterGain = null;
    this.noiseBuffer = null;
    this.pinkBuffer = null;

    // Continuous active sound graph nodes
    this.activeSource = null;
    this.activeFilter = null;
    this.activeFilter2 = null;
    this.activeGain = null;
    this.motorOsc = null;
    this.motorGain = null;

    this.currentTool = null;
    this.targetIntensity = 0;
    this.currentIntensity = 0;
    this.lastBubbleTime = 0;
    this.lastSwishPhase = 0;
  }

  ensureContext() {
    if (!this.enabled) return false;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.55;
      this.masterGain.connect(this.ctx.destination);
      this._createBuffers();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    return true;
  }

  _createBuffers() {
    const sr = this.ctx.sampleRate;
    const len = sr * 2.5;

    // White noise buffer
    const whiteBuf = this.ctx.createBuffer(1, len, sr);
    const wData = whiteBuf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      wData[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = whiteBuf;

    // Pink noise buffer (warmer, smoother for ASMR)
    const pinkBuf = this.ctx.createBuffer(1, len, sr);
    const pData = pinkBuf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      pData[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.06;
      b6 = white * 0.115926;
    }
    this.pinkBuffer = pinkBuf;
  }

  setEnabled(flag) {
    this.enabled = flag;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(flag ? 0.55 : 0.0, this.ctx.currentTime, 0.04);
    }
    if (!flag) {
      this.stopLoop();
    }
  }

  _startToolLoop(toolType) {
    if (!this.ensureContext()) return;
    if (this.currentTool === toolType && this.activeSource) return;
    this.stopLoop();

    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = (toolType === 'scraper' || toolType === 'dryBrush') ? this.noiseBuffer : this.pinkBuffer;
    src.loop = true;

    const filter1 = this.ctx.createBiquadFilter();
    const filter2 = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);

    if (toolType === 'dryBrush') {
      // Crisp horsehair bristle swish
      filter1.type = 'bandpass';
      filter1.frequency.value = 1850;
      filter1.Q.value = 1.4;
      filter2.type = 'highpass';
      filter2.frequency.value = 650;
    } else if (toolType === 'foamBrush') {
      // Soft wet foamy scrub
      filter1.type = 'bandpass';
      filter1.frequency.value = 950;
      filter1.Q.value = 0.9;
      filter2.type = 'lowpass';
      filter2.frequency.value = 2600;
    } else if (toolType === 'scraper') {
      // Crisp metal blade gliding on leather
      filter1.type = 'bandpass';
      filter1.frequency.value = 2600;
      filter1.Q.value = 3.2;
      filter2.type = 'highpass';
      filter2.frequency.value = 900;
    } else if (toolType === 'hairdryer') {
      // Warm smooth airflow + gentle motor hum
      filter1.type = 'bandpass';
      filter1.frequency.value = 520;
      filter1.Q.value = 0.65;
      filter2.type = 'lowpass';
      filter2.frequency.value = 1800;

      const osc = this.ctx.createOscillator();
      const oscGain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = 148;
      oscGain.gain.value = 0.0001;
      osc.connect(oscGain);
      oscGain.connect(this.masterGain);
      osc.start(now);
      this.motorOsc = osc;
      this.motorGain = oscGain;
    } else if (toolType === 'creamDauber') {
      // Velvety creamy leather massage
      filter1.type = 'lowpass';
      filter1.frequency.value = 720;
      filter1.Q.value = 1.2;
      filter2.type = 'highpass';
      filter2.frequency.value = 160;
    } else {
      // buffCloth: brisk rhythmic satin/cloth shine swish
      filter1.type = 'bandpass';
      filter1.frequency.value = 1450;
      filter1.Q.value = 1.6;
      filter2.type = 'highpass';
      filter2.frequency.value = 480;
    }

    src.connect(filter1);
    filter1.connect(filter2);
    filter2.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);

    this.activeSource = src;
    this.activeFilter = filter1;
    this.activeFilter2 = filter2;
    this.activeGain = gain;
    this.currentTool = toolType;
  }

  stopLoop() {
    if (this.activeSource) {
      try { this.activeSource.stop(); } catch (_) {}
      this.activeSource.disconnect();
      this.activeSource = null;
    }
    if (this.motorOsc) {
      try { this.motorOsc.stop(); } catch (_) {}
      this.motorOsc.disconnect();
      this.motorOsc = null;
    }
    this.activeFilter = null;
    this.activeFilter2 = null;
    this.activeGain = null;
    this.motorGain = null;
    this.currentTool = null;
  }

  /**
   * Call every frame with toolType, whether user is actively pressing on shoe, and pointer speed [0..1]
   */
  update(toolType, isTouchingShoe, speedNorm, dt) {
    if (!this.enabled) return;

    if (isTouchingShoe) {
      this._startToolLoop(toolType);
      const minActive = toolType === 'hairdryer' ? 0.72 : 0.08;
      this.targetIntensity = Math.min(1.0, minActive + speedNorm * 0.95);
    } else {
      this.targetIntensity = 0.0;
    }

    this.currentIntensity += (this.targetIntensity - this.currentIntensity) * Math.min(1, dt * 14);

    if (!this.ctx || !this.activeGain || !this.activeFilter) return;
    const now = this.ctx.currentTime;

    const gainScale = {
      dryBrush: 0.24,
      foamBrush: 0.36,
      scraper: 0.22,
      hairdryer: 0.55,
      creamDauber: 0.34,
      buffCloth: 0.42
    }[toolType] ?? 0.28;

    this.activeGain.gain.setTargetAtTime(Math.max(0.0001, this.currentIntensity * gainScale), now, 0.03);

    // Modulate filter cutoff with velocity for tactile realism
    if (toolType === 'dryBrush') {
      this.activeFilter.frequency.setTargetAtTime(1400 + speedNorm * 1600, now, 0.03);
    } else if (toolType === 'foamBrush') {
      this.activeFilter.frequency.setTargetAtTime(750 + speedNorm * 950, now, 0.04);
      // Subtle soapy bubble pops
      if (isTouchingShoe && speedNorm > 0.08 && now - this.lastBubbleTime > 0.09 + Math.random() * 0.14) {
        this.lastBubbleTime = now;
        this._playBubblePop();
      }
    } else if (toolType === 'scraper') {
      this.activeFilter.frequency.setTargetAtTime(1900 + speedNorm * 1900, now, 0.025);
    } else if (toolType === 'hairdryer') {
      this.activeFilter.frequency.setTargetAtTime(480 + speedNorm * 220, now, 0.05);
      if (this.motorGain) {
        this.motorGain.gain.setTargetAtTime(Math.max(0.0001, this.currentIntensity * 0.065), now, 0.05);
      }
    } else if (toolType === 'creamDauber') {
      this.activeFilter.frequency.setTargetAtTime(480 + speedNorm * 580, now, 0.04);
    } else if (toolType === 'buffCloth') {
      this.lastSwishPhase += dt * (8 + speedNorm * 18);
      const swish = 1200 + speedNorm * 1600 + Math.sin(this.lastSwishPhase) * 280;
      this.activeFilter.frequency.setTargetAtTime(swish, now, 0.025);
    }
  }

  _playBubblePop() {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const baseFreq = 580 + Math.random() * 720;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.9, now + 0.035);
    g.gain.setValueAtTime(0.035, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  playDipSound(kind = 'foam') {
    if (!this.ensureContext()) return;
    const now = this.ctx.currentTime;
    if (kind === 'foam') {
      // Soft bubbly bloop-squish when dipping brush into soapy foam bowl
      [420, 610, 880].forEach((f, idx) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        const t0 = now + idx * 0.04;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t0);
        osc.frequency.exponentialRampToValueAtTime(f * 1.65, t0 + 0.065);
        g.gain.setValueAtTime(0.065, t0);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.08);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(t0);
        osc.stop(t0 + 0.09);
      });
    } else {
      // Smooth velvety scoop sound when dipping dauber into cognac polish cream
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(210, now);
      osc.frequency.exponentialRampToValueAtTime(340, now + 0.09);
      g.gain.setValueAtTime(0.09, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.15);
    }
  }

  playStepComplete(isFinal = false) {
    if (!this.ensureContext()) return;
    const now = this.ctx.currentTime;
    const notes = isFinal ? [523.25, 659.25, 783.99, 1046.5] : [587.33, 880.0];
    notes.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const t0 = now + idx * 0.085;
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(isFinal ? 0.14 : 0.10, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + (isFinal ? 0.75 : 0.42));
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + (isFinal ? 0.8 : 0.45));
    });
  }
}
