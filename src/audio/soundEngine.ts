// Pure Web Audio API sound synthesizer for Modern E-Jeepney EV hum, jeepney horn, and drift screech

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private evOsc: OscillatorNode | null = null;
  private evGain: GainNode | null = null;
  private hornGain: GainNode | null = null;
  private hornOsc1: OscillatorNode | null = null;
  private hornOsc2: OscillatorNode | null = null;
  private muted = false;
  private initialized = false;

  unlock(): void {
    if (this.initialized) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      // Smooth EV electric motor hum
      const evOsc = ctx.createOscillator();
      evOsc.type = 'triangle';
      evOsc.frequency.value = 110;

      const evFilter = ctx.createBiquadFilter();
      evFilter.type = 'lowpass';
      evFilter.frequency.value = 480;

      const evGain = ctx.createGain();
      evGain.gain.value = 0.0;

      evOsc.connect(evFilter);
      evFilter.connect(evGain);
      evGain.connect(ctx.destination);
      evOsc.start();

      this.evOsc = evOsc;
      this.evGain = evGain;

      // Classic dual-tone Philippine jeepney horn (F4 + A4 harmonic)
      const hornOsc1 = ctx.createOscillator();
      const hornOsc2 = ctx.createOscillator();
      hornOsc1.type = 'sawtooth';
      hornOsc2.type = 'sawtooth';
      hornOsc1.frequency.value = 349.23;
      hornOsc2.frequency.value = 440.0;

      const hornFilter = ctx.createBiquadFilter();
      hornFilter.type = 'bandpass';
      hornFilter.frequency.value = 900;
      hornFilter.Q.value = 1.4;

      const hornGain = ctx.createGain();
      hornGain.gain.value = 0.0;

      hornOsc1.connect(hornFilter);
      hornOsc2.connect(hornFilter);
      hornFilter.connect(hornGain);
      hornGain.connect(ctx.destination);
      hornOsc1.start();
      hornOsc2.start();

      this.hornOsc1 = hornOsc1;
      this.hornOsc2 = hornOsc2;
      this.hornGain = hornGain;

      this.initialized = true;
    } catch {
      // Audio unavailable
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted && this.ctx) {
      if (this.evGain) this.evGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
      if (this.hornGain) this.hornGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  update(speedKmh: number, throttle: number, hornPressed: boolean): void {
    if (!this.initialized || !this.ctx || !this.evOsc || !this.evGain || !this.hornGain) return;
    const now = this.ctx.currentTime;

    if (this.muted) {
      this.evGain.gain.setTargetAtTime(0, now, 0.05);
      this.hornGain.gain.setTargetAtTime(0, now, 0.02);
      return;
    }

    // Futuristic EV hum scales pitch and volume smoothly with speed
    const targetFreq = 95 + speedKmh * 4.8 + throttle * 35;
    const targetVol = Math.min(0.085, 0.006 + (speedKmh / 75) * 0.055 + throttle * 0.022);
    this.evOsc.frequency.setTargetAtTime(targetFreq, now, 0.06);
    this.evGain.gain.setTargetAtTime(targetVol, now, 0.08);

    // Horn
    if (this.hornOsc1 && this.hornOsc2) {
      this.hornGain.gain.setTargetAtTime(hornPressed ? 0.14 : 0.0, now, 0.015);
    }
  }
}
