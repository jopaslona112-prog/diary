export class PaperAudioSynth {
  private ctx: AudioContext | null = null;
  private enabled = true;

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public unlock(): AudioContext | null {
    return this.ensureContext();
  }

  public getContext(): AudioContext | null {
    if (!this.enabled) return null;
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public playPageTurn(isCover: boolean = false): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const duration = isCover ? 0.34 : 0.28;
    const sampleCount = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    // Filtered pink-ish paper friction noise burst
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < sampleCount; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      const t = i / sampleCount;
      // Soft attack, airy swoosh crest, gentle settle
      const env = Math.sin(t * Math.PI) * Math.pow(1 - t, isCover ? 0.6 : 0.35);
      data[i] = (b0 + b1 + b2 + white * 0.14) * env * (isCover ? 0.55 : 0.38);
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.setValueAtTime(isCover ? 420 : 1250, now);
    bandpass.frequency.exponentialRampToValueAtTime(isCover ? 260 : 720, now + duration);
    bandpass.Q.value = isCover ? 1.1 : 1.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(isCover ? 0.32 : 0.24, now + 0.045);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    source.connect(bandpass);
    bandpass.connect(gain);
    gain.connect(ctx.destination);
    source.start(now);
    source.stop(now + duration + 0.02);

    // For hardcover close/open, add a subtle low muted linen board thump
    if (isCover) {
      const osc = ctx.createOscillator();
      const thumpGain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(115, now + 0.14);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.29);
      thumpGain.gain.setValueAtTime(0.0001, now + 0.13);
      thumpGain.gain.linearRampToValueAtTime(0.14, now + 0.155);
      thumpGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.31);
      osc.connect(thumpGain);
      thumpGain.connect(ctx.destination);
      osc.start(now + 0.13);
      osc.stop(now + 0.32);
    }
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
