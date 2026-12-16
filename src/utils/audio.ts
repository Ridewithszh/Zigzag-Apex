class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean = false;
  private adMuted: boolean = false;

  private ensureCtx(): AudioContext | null {
    if (this.muted || this.adMuted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setAdMuted(adMuted: boolean) {
    this.adMuted = adMuted;
  }

  private tone(freq: number, duration: number, type: OscillatorType = 'sine', gainVal = 0.08, delay = 0) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playTurn(combo: number = 0) {
    const scale = [392, 440, 493.88, 523.25, 587.33, 659.25, 783.99];
    const freq = scale[combo % scale.length];
    this.tone(freq, 0.11, 'triangle', 0.09);
  }

  public playLaneSwitch() {
    this.tone(520, 0.07, 'sine', 0.06);
    this.tone(680, 0.08, 'sine', 0.05, 0.03);
  }

  public playGem() {
    this.tone(783.99, 0.09, 'sine', 0.07);
    this.tone(1046.5, 0.14, 'triangle', 0.07, 0.045);
  }

  public playSwitchUnlock() {
    this.tone(440, 0.1, 'triangle', 0.08);
    this.tone(659.25, 0.12, 'triangle', 0.08, 0.05);
    this.tone(880, 0.18, 'sine', 0.07, 0.1);
  }

  public playPortalWarp() {
    this.tone(330, 0.12, 'sine', 0.07);
    this.tone(495, 0.14, 'sine', 0.07, 0.04);
    this.tone(740, 0.2, 'triangle', 0.06, 0.08);
  }

  public playBoost() {
    this.tone(293.66, 0.12, 'sawtooth', 0.04);
    this.tone(587.33, 0.22, 'triangle', 0.08, 0.04);
  }

  public playHit() {
    this.tone(150, 0.18, 'sawtooth', 0.09);
    this.tone(110, 0.24, 'square', 0.06, 0.05);
  }

  public playVictory() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.tone(n, 0.22, 'triangle', 0.08, idx * 0.07);
    });
  }
}

export const soundEngine = new SoundEngine();
