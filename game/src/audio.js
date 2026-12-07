// Audio: every sound is synthesized with WebAudio — thrust hum, scan ping,
// discovery chime, mining tick, collision thud, dock clunk, win fanfare.
// No audio files, no network. Silent until the first user gesture.
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.thrustNodes = null;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
    } catch {
      this.ctx = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.thrustNodes) this.setThrust(false);
    return this.muted;
  }

  tone(freq, dur, type = 'sine', gain = 0.12, when = 0, slideTo = null) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  noise(dur, gain = 0.15, filterFreq = 800) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(filter);
    filter.connect(g);
    g.connect(this.ctx.destination);
    src.start(t0);
  }

  scanPing() {
    this.tone(880, 0.35, 'sine', 0.1, 0, 1320);
    this.tone(1320, 0.3, 'sine', 0.06, 0.08);
  }

  discovery() {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.5, 'triangle', 0.11, i * 0.09));
  }

  mineTick() {
    this.tone(1900 + Math.random() * 500, 0.06, 'square', 0.04);
  }

  thud() {
    this.noise(0.18, 0.22, 300);
    this.tone(70, 0.2, 'sine', 0.2, 0, 40);
  }

  dock() {
    this.tone(220, 0.12, 'triangle', 0.12);
    this.tone(330, 0.18, 'triangle', 0.1, 0.1);
  }

  win() {
    [392, 523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.7, 'triangle', 0.12, i * 0.13));
  }

  lose() {
    [330, 262, 196, 131].forEach((f, i) => this.tone(f, 0.6, 'sawtooth', 0.06, i * 0.16));
  }

  setThrust(on) {
    if (!this.ctx || this.muted) {
      if (this.thrustNodes) {
        try { this.thrustNodes.gain.gain.value = 0; } catch { /* gone */ }
      }
      return;
    }
    if (!this.thrustNodes) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 55;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 220;
      const gain = this.ctx.createGain();
      gain.gain.value = 0;
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      this.thrustNodes = { osc, gain };
    }
    const target = on ? 0.05 : 0;
    this.thrustNodes.gain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
  }
}
