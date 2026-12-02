import {
  evaluateThemeStepNotes,
  type LivingPageThemeId,
  type LivingSpreadProfile,
} from './livingPagesMath';
import {
  DEFAULT_AUDIO_VOLUME,
  clampAudioVolume,
  computePerceptualAudioGain,
} from './paperAudioMath';

export type LivingAudioSourceMode = 'silent' | 'spotify-stream' | 'synth' | 'spotify-embed';

export interface LiveAudioFrameMetrics {
  overallEnergy: number;
  bassEnergy: number;
  midEnergy: number;
  highEnergy: number;
  fftBands23: Float32Array;
  waveform64: Float32Array;
  sourceMode: LivingAudioSourceMode;
}

/**
 * Hybrid Authentic Audio & Real-Time FFT Engine for Living Diary Pages:
 *   1. Streams the exact decoded Spotify track audio (`https://p.scdn.co/mp3-preview/...`, CORS `*`)
 *      through Web Audio (`MediaElementAudioSourceNode -> AnalyserNode -> GainNode`) so the actual
 *      recorded vocals and instruments play and drive 23-band FFT + 64-point 3D oscilloscope waves.
 *   2. Provides a polyphonic chamber synthesizer for non-Spotify spreads (e.g. Index/Notes «Бумажные сны»)
 *      and as an automatic offline fallback if network streaming is unavailable.
 */
export class LivingPagesMusicEngine {
  private getAudioContext: () => AudioContext | null;
  private unlockAudioContext: () => AudioContext | null;

  private boundCtx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private streamGain: GainNode | null = null;
  private synthDryBus: GainNode | null = null;
  private delayNode: DelayNode | null = null;
  private delayFilter: BiquadFilterNode | null = null;
  private delayFeedback: GainNode | null = null;
  private delayWet: GainNode | null = null;

  private audioEl: HTMLAudioElement | null = null;
  private mediaElementSource: MediaElementAudioSourceNode | null = null;
  private currentStreamUrl: string | null = null;
  private streamFallbackTimer: number | null = null;
  private streamFailed = false;
  private streamProgressAccum = 0;
  private streamRequestToken = 0;

  private active = false;
  private audioEnabled = true;
  private masterVolume = DEFAULT_AUDIO_VOLUME;
  private externalEmbedActive = false;
  private currentTheme: LivingPageThemeId | null = null;
  private desiredStreamUrl: string | null = null;

  private stepIndex = 0;
  private nextNoteTime = 0;
  private schedulerTimer: number | null = null;

  private liveEnergy = 0;
  private scheduledStepCount = 0;
  private sourceMode: LivingAudioSourceMode = 'silent';
  private onStepScheduled?: (count: number, mode: LivingAudioSourceMode) => void;

  // Pre-allocated zero-GC audio telemetry buffers
  private readonly freqBytes = new Uint8Array(128);
  private readonly timeBytes = new Uint8Array(128);
  private readonly fftBands23 = new Float32Array(23);
  private readonly waveform64 = new Float32Array(64);
  private readonly metricsOut: LiveAudioFrameMetrics;

  constructor(
    getAudioContext: () => AudioContext | null,
    unlockAudioContext: () => AudioContext | null,
  ) {
    this.getAudioContext = getAudioContext;
    this.unlockAudioContext = unlockAudioContext;
    this.metricsOut = {
      overallEnergy: 0,
      bassEnergy: 0,
      midEnergy: 0,
      highEnergy: 0,
      fftBands23: this.fftBands23,
      waveform64: this.waveform64,
      sourceMode: 'silent',
    };
  }

  public setOnStepScheduled(cb?: (count: number, mode: LivingAudioSourceMode) => void): void {
    this.onStepScheduled = cb;
  }

  public getScheduledStepCount(): number {
    return this.scheduledStepCount;
  }

  public getSourceMode(): LivingAudioSourceMode {
    return this.sourceMode;
  }

  private setSourceMode(next: LivingAudioSourceMode): void {
    if (this.sourceMode !== next) {
      this.sourceMode = next;
      this.onStepScheduled?.(this.scheduledStepCount, this.sourceMode);
    }
  }

  private ensureGraph(ctx: AudioContext): boolean {
    if (this.boundCtx === ctx && this.masterGain && this.analyser && this.synthDryBus && this.streamGain) {
      return true;
    }

    this.boundCtx = ctx;
    this.masterGain = ctx.createGain();
    this.masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 256; // 128 frequency bins
    this.analyser.smoothingTimeConstant = 0.72;

    this.streamGain = ctx.createGain();
    this.streamGain.gain.setValueAtTime(0.92, ctx.currentTime);
    this.streamGain.connect(this.analyser);

    this.synthDryBus = ctx.createGain();
    this.synthDryBus.gain.setValueAtTime(0.84, ctx.currentTime);

    // Warm intimate room echo for chamber synth & scan chimes
    this.delayNode = ctx.createDelay(1.0);
    this.delayNode.delayTime.setValueAtTime(0.265, ctx.currentTime);

    this.delayFilter = ctx.createBiquadFilter();
    this.delayFilter.type = 'lowpass';
    this.delayFilter.frequency.setValueAtTime(1550, ctx.currentTime);

    this.delayFeedback = ctx.createGain();
    this.delayFeedback.gain.setValueAtTime(0.24, ctx.currentTime);

    this.delayWet = ctx.createGain();
    this.delayWet.gain.setValueAtTime(0.22, ctx.currentTime);

    this.synthDryBus.connect(this.analyser);
    this.synthDryBus.connect(this.delayNode);
    this.delayNode.connect(this.delayFilter);
    this.delayFilter.connect(this.delayWet);
    this.delayFilter.connect(this.delayFeedback);
    this.delayFeedback.connect(this.delayNode);
    this.delayWet.connect(this.analyser);

    this.analyser.connect(this.masterGain);
    this.masterGain.connect(ctx.destination);

    // Create persistent CORS-enabled HTMLAudioElement once and bind into Web Audio graph
    if (typeof window !== 'undefined' && typeof Audio !== 'undefined' && !this.audioEl) {
      const el = new Audio();
      el.crossOrigin = 'anonymous';
      el.preload = 'auto';
      el.loop = true;
      el.volume = 0.92;

      el.addEventListener('playing', () => {
        this.clearStreamFallbackTimer();
        if (this.active && !this.externalEmbedActive && this.desiredStreamUrl) {
          this.streamFailed = false;
          this.stopSchedulerLoop();
          this.setSourceMode('spotify-stream');
          this.scheduledStepCount += 1;
          this.onStepScheduled?.(this.scheduledStepCount, this.sourceMode);
        }
      });

      el.addEventListener('error', () => {
        // Only fall back if this error belongs to the currently active stream URL
        if (!this.active || this.externalEmbedActive || !this.desiredStreamUrl) return;
        if (!el.src || el.src !== this.desiredStreamUrl) return;
        this.activateSynthFallback();
      });

      try {
        this.mediaElementSource = ctx.createMediaElementSource(el);
        this.mediaElementSource.connect(this.streamGain);
      } catch {
        // Fallback: if MediaElementAudioSourceNode cannot attach, direct element playback still works
        el.volume = 0.92 * computePerceptualAudioGain(this.masterVolume, this.audioEnabled);
      }
      this.audioEl = el;
    }

    return true;
  }

  private clearStreamFallbackTimer(): void {
    if (this.streamFallbackTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.streamFallbackTimer);
      this.streamFallbackTimer = null;
    }
  }

  private getTargetMasterGain(mode: 'stream' | 'synth'): number {
    const vol = computePerceptualAudioGain(this.masterVolume, this.audioEnabled);
    return (mode === 'stream' ? 0.85 : 0.28) * vol;
  }

  private activateSynthFallback(): void {
    this.clearStreamFallbackTimer();
    if (!this.active || !this.currentTheme || !this.audioEnabled || this.externalEmbedActive) {
      return;
    }
    this.streamFailed = true;
    this.pauseStreamElement();
    this.setSourceMode('synth');
    if (this.boundCtx) {
      this.nextNoteTime = Math.max(this.nextNoteTime, this.boundCtx.currentTime + 0.04);
      this.fadeMaster(this.getTargetMasterGain('synth'), 0.16);
      this.startSchedulerLoop();
    }
  }

  private pauseStreamElement(): void {
    this.clearStreamFallbackTimer();
    if (this.audioEl && !this.audioEl.paused) {
      try {
        this.audioEl.pause();
      } catch {
        // ignore
      }
    }
  }

  public setExternalEmbedActive(embedOpen: boolean): void {
    if (this.externalEmbedActive === embedOpen) return;
    this.externalEmbedActive = embedOpen;
    if (embedOpen) {
      this.pauseStreamElement();
      this.stopSchedulerLoop();
      this.fadeMaster(0, 0.08);
      if (this.active) {
        this.setSourceMode('spotify-embed');
      }
    } else if (this.active && this.currentTheme) {
      this.syncPlaybackNow(true);
    }
  }

  public setAudioEnabled(enabled: boolean): void {
    this.audioEnabled = enabled;
    if (this.audioEl && !this.mediaElementSource) {
      this.audioEl.volume = 0.92 * computePerceptualAudioGain(this.masterVolume, this.audioEnabled);
    }
    if (!enabled) {
      this.fadeMaster(0, 0.08);
      this.pauseStreamElement();
      this.stopSchedulerLoop();
      this.setSourceMode('silent');
    } else if (this.active && this.currentTheme) {
      this.syncPlaybackNow(true);
    }
  }

  public setVolume(volume: number): void {
    this.masterVolume = clampAudioVolume(volume);
    if (this.audioEl && !this.mediaElementSource) {
      this.audioEl.volume = 0.92 * computePerceptualAudioGain(this.masterVolume, this.audioEnabled);
    }
    if (this.active && this.audioEnabled && !this.externalEmbedActive) {
      if (this.sourceMode === 'spotify-stream') {
        this.fadeMaster(this.getTargetMasterGain('stream'), 0.03);
      } else if (this.sourceMode === 'synth') {
        this.fadeMaster(this.getTargetMasterGain('synth'), 0.03);
      }
    }
  }

  public setProfileState(
    active: boolean,
    profile: LivingSpreadProfile | null,
    userGesture: boolean = false,
  ): void {
    const nextTheme = profile?.themeId ?? null;
    const nextStreamUrl = profile?.audioStreamUrl ?? null;

    const changed =
      active !== this.active ||
      nextTheme !== this.currentTheme ||
      nextStreamUrl !== this.desiredStreamUrl;
    if (!changed) return;

    const themeOrStreamChanged =
      nextTheme !== this.currentTheme || nextStreamUrl !== this.desiredStreamUrl;

    this.active = active;
    this.currentTheme = nextTheme;
    this.desiredStreamUrl = nextStreamUrl;

    if (!active || !nextTheme) {
      this.fadeMaster(0, 0.12);
      this.pauseStreamElement();
      this.stopSchedulerLoop();
      this.setSourceMode('silent');
      return;
    }

    if (themeOrStreamChanged) {
      this.stepIndex = 0;
      this.streamFailed = false;
    }

    if (this.externalEmbedActive) {
      this.pauseStreamElement();
      this.stopSchedulerLoop();
      this.setSourceMode('spotify-embed');
      return;
    }

    if (!this.audioEnabled) {
      this.setSourceMode('silent');
      return;
    }

    this.syncPlaybackNow(userGesture);
  }

  private syncPlaybackNow(userGesture: boolean): void {
    const ctx = userGesture ? this.unlockAudioContext() : this.getAudioContext();
    if (!ctx) return;

    this.ensureGraph(ctx);

    const launch = () => {
      if (!this.active || !this.currentTheme || !this.audioEnabled || !this.boundCtx) return;
      if (this.externalEmbedActive) {
        this.setSourceMode('spotify-embed');
        return;
      }

      // Prefer real recorded Spotify stream whenever available
      if (this.desiredStreamUrl && this.audioEl && !this.streamFailed) {
        const reqToken = ++this.streamRequestToken;
        const targetUrl = this.desiredStreamUrl;
        this.stopSchedulerLoop();
        this.fadeMaster(this.getTargetMasterGain('stream'), 0.18);

        if (this.currentStreamUrl !== targetUrl) {
          this.currentStreamUrl = targetUrl;
          this.audioEl.src = targetUrl;
          this.audioEl.currentTime = 0;
        }

        this.clearStreamFallbackTimer();
        if (typeof window !== 'undefined') {
          this.streamFallbackTimer = window.setTimeout(() => {
            if (
              reqToken === this.streamRequestToken &&
              this.audioEl &&
              this.audioEl.paused &&
              this.active &&
              !this.externalEmbedActive &&
              this.desiredStreamUrl === targetUrl
            ) {
              this.activateSynthFallback();
            }
          }, 3600);
        }

        const playPromise = this.audioEl.play();
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise
            .then(() => {
              if (reqToken !== this.streamRequestToken) return;
              this.clearStreamFallbackTimer();
              if (this.active && !this.externalEmbedActive) {
                this.setSourceMode('spotify-stream');
              }
            })
            .catch((err: unknown) => {
              if (reqToken !== this.streamRequestToken) return;
              const name = (err as { name?: string } | null)?.name;
              // Switching tracks or flipping spreads rapidly interrupts the prior play() with AbortError;
              // never kill the incoming Spotify stream when an older load was intentionally superseded.
              if (name === 'AbortError') return;
              this.activateSynthFallback();
            });
        } else {
          this.setSourceMode('spotify-stream');
        }
        return;
      }

      // Chamber Web Audio synth for non-stream spreads («Бумажные сны») or offline fallback
      this.pauseStreamElement();
      this.setSourceMode('synth');
      this.nextNoteTime = this.boundCtx.currentTime + 0.05;
      this.fadeMaster(this.getTargetMasterGain('synth'), 0.18);
      this.startSchedulerLoop();
    };

    if (ctx.state === 'suspended') {
      void ctx.resume().then(launch).catch(() => {});
    } else {
      launch();
    }
  }

  /**
   * Samples real-time 23-band FFT & 64-point oscilloscope waveform from the active Web Audio graph
   * with zero per-frame allocations.
   */
  public sampleLiveAudioMetrics(dt: number, elapsedSec: number): LiveAudioFrameMetrics {
    const safeDt = Math.max(0, Math.min(0.25, dt));
    this.liveEnergy = Math.max(0, this.liveEnergy * Math.exp(-3.8 * safeDt));

    if (
      this.active &&
      this.sourceMode === 'spotify-stream' &&
      this.audioEl &&
      !this.audioEl.paused
    ) {
      this.streamProgressAccum += safeDt;
      if (this.streamProgressAccum >= 0.25) {
        this.streamProgressAccum = 0;
        this.scheduledStepCount += 1;
        this.onStepScheduled?.(this.scheduledStepCount, this.sourceMode);
      }
    }

    if (
      this.active &&
      this.analyser &&
      this.boundCtx &&
      this.boundCtx.state === 'running' &&
      (this.sourceMode === 'spotify-stream' || this.sourceMode === 'synth')
    ) {
      this.analyser.getByteFrequencyData(this.freqBytes);
      this.analyser.getByteTimeDomainData(this.timeBytes);

      let bassSum = 0;
      for (let b = 1; b <= 8; b++) bassSum += this.freqBytes[b];
      const bass = Math.min(1.35, (bassSum / (8 * 255)) * 1.65);

      let midSum = 0;
      for (let b = 9; b <= 34; b++) midSum += this.freqBytes[b];
      const mid = Math.min(1.35, (midSum / (26 * 255)) * 1.85);

      let highSum = 0;
      for (let b = 35; b <= 84; b++) highSum += this.freqBytes[b];
      const high = Math.min(1.35, (highSum / (50 * 255)) * 2.15);

      // Populate 23 logarithmic-ish musical frequency bands across bins 1..76
      const smooth = 1 - Math.exp(-16 * safeDt);
      for (let i = 0; i < 23; i++) {
        const t0 = Math.pow(i / 23, 1.48);
        const t1 = Math.pow((i + 1) / 23, 1.48);
        const startBin = Math.max(1, Math.floor(1 + t0 * 74));
        const endBin = Math.max(startBin + 1, Math.ceil(1 + t1 * 74));
        let sum = 0;
        for (let b = startBin; b < endBin && b < this.freqBytes.length; b++) {
          sum += this.freqBytes[b];
        }
        const raw = (sum / (Math.max(1, endBin - startBin) * 255)) * (1.35 + (i / 23) * 0.65);
        this.fftBands23[i] += (Math.min(1.35, raw) - this.fftBands23[i]) * smooth;
      }

      for (let i = 0; i < 64; i++) {
        const sample = (this.timeBytes[i * 2] - 128) / 128;
        this.waveform64[i] += (sample - this.waveform64[i]) * 0.55;
      }

      const overall = Math.max(this.liveEnergy, bass * 0.45 + mid * 0.38 + high * 0.17);
      this.metricsOut.bassEnergy = bass;
      this.metricsOut.midEnergy = mid;
      this.metricsOut.highEnergy = high;
      this.metricsOut.overallEnergy = overall;
      this.metricsOut.sourceMode = this.sourceMode;
      return this.metricsOut;
    }

    // Gentle procedural pulse when Spotify Embed iframe is open or audio is muted
    const fallbackActive = this.active && this.sourceMode === 'spotify-embed';
    const synthPulse = fallbackActive ? 0.45 + 0.3 * Math.sin(elapsedSec * 3.8) : this.liveEnergy;
    for (let i = 0; i < 23; i++) {
      const target = fallbackActive
        ? 0.35 + 0.35 * Math.sin(elapsedSec * 4.2 + i * 0.55)
        : 0;
      this.fftBands23[i] += (target - this.fftBands23[i]) * 0.2;
    }
    for (let i = 0; i < 64; i++) {
      const u = i / 63;
      const target = fallbackActive
        ? Math.sin(u * Math.PI) * Math.sin(elapsedSec * 8.0 + u * 12.0) * 0.35
        : 0;
      this.waveform64[i] += (target - this.waveform64[i]) * 0.25;
    }

    this.metricsOut.overallEnergy = synthPulse;
    this.metricsOut.bassEnergy = synthPulse * 0.85;
    this.metricsOut.midEnergy = synthPulse * 0.75;
    this.metricsOut.highEnergy = synthPulse * 0.55;
    this.metricsOut.sourceMode = this.sourceMode;
    return this.metricsOut;
  }

  /**
   * Plays a delicate luminous scan-beam harmonic sweep when a Spotify code sticker is scanned.
   */
  public playSpotifyScanChime(theme: LivingPageThemeId): void {
    if (!this.audioEnabled) return;
    const ctx = this.unlockAudioContext();
    if (!ctx) return;
    this.ensureGraph(ctx);

    const trigger = () => {
      if (!this.synthDryBus || !this.boundCtx) return;
      const now = this.boundCtx.currentTime;
      const notes =
        theme === 'boris-vian-spotify'
          ? [587.33, 783.99, 987.77, 1174.66]
          : [440.0, 523.25, 659.25, 880.0];

      for (let i = 0; i < notes.length; i++) {
        const t0 = now + i * 0.048;
        const dur = 0.28;
        const osc = this.boundCtx.createOscillator();
        const gain = this.boundCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(notes[i], t0);
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.linearRampToValueAtTime(0.055, t0 + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        osc.connect(gain);
        gain.connect(this.synthDryBus);
        osc.start(t0);
        osc.stop(t0 + dur + 0.02);
      }
    };

    if (ctx.state === 'suspended') {
      void ctx.resume().then(trigger).catch(() => {});
    } else {
      trigger();
    }
  }

  /**
   * Plays a tactile analog vinyl needle-drop cue when switching tracks on the Cinema spread LP.
   */
  public playVinylNeedleDrop(): void {
    if (!this.audioEnabled) return;
    const ctx = this.unlockAudioContext();
    if (!ctx) return;
    this.ensureGraph(ctx);

    const trigger = () => {
      if (!this.synthDryBus || !this.boundCtx) return;
      const now = this.boundCtx.currentTime;
      const osc = this.boundCtx.createOscillator();
      const lp = this.boundCtx.createBiquadFilter();
      const env = this.boundCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(145, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.085);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(420, now);
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.14, now + 0.008);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
      osc.connect(lp);
      lp.connect(env);
      env.connect(this.synthDryBus);
      osc.start(now);
      osc.stop(now + 0.11);
    };

    if (ctx.state === 'suspended') {
      void ctx.resume().then(trigger).catch(() => {});
    } else {
      trigger();
    }
  }

  private fadeMaster(targetGain: number, timeConstant: number): void {
    if (!this.masterGain || !this.boundCtx) return;
    const now = this.boundCtx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(Math.max(0, targetGain), now, timeConstant);
  }

  private startSchedulerLoop(): void {
    if (this.schedulerTimer !== null || typeof window === 'undefined') return;
    this.tickScheduler();
    this.schedulerTimer = window.setInterval(() => {
      this.tickScheduler();
    }, 65);
  }

  private stopSchedulerLoop(): void {
    if (this.schedulerTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
  }

  private tickScheduler(): void {
    if (
      !this.active ||
      !this.audioEnabled ||
      this.externalEmbedActive ||
      this.sourceMode !== 'synth' ||
      !this.currentTheme ||
      !this.boundCtx ||
      !this.synthDryBus
    ) {
      return;
    }
    if (this.boundCtx.state !== 'running') return;

    const now = this.boundCtx.currentTime;
    if (this.nextNoteTime < now - 0.12) {
      this.nextNoteTime = now + 0.02;
    }

    const lookaheadSec = 0.19;
    while (this.nextNoteTime < now + lookaheadSec) {
      const ev = evaluateThemeStepNotes(this.currentTheme, this.stepIndex);
      this.scheduleStepVoices(this.boundCtx, this.synthDryBus, this.currentTheme, this.nextNoteTime, ev);
      this.liveEnergy = Math.max(this.liveEnergy, ev.leadHz ? 0.95 : ev.accent * 0.68);
      this.scheduledStepCount += 1;
      this.onStepScheduled?.(this.scheduledStepCount, this.sourceMode);

      this.nextNoteTime += ev.stepDurationSec;
      this.stepIndex += 1;
    }
  }

  private scheduleStepVoices(
    ctx: AudioContext,
    dest: AudioNode,
    theme: LivingPageThemeId,
    t0: number,
    ev: ReturnType<typeof evaluateThemeStepNotes>,
  ): void {
    if (ev.bassHz !== null) {
      const dur = ev.bassDurationSec;
      const tEnd = t0 + dur;
      const osc = ctx.createOscillator();
      const sub = ctx.createOscillator();
      const subGain = ctx.createGain();
      const lp = ctx.createBiquadFilter();
      const env = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(ev.bassHz, t0);
      sub.type = 'sine';
      sub.frequency.setValueAtTime(ev.bassHz, t0);
      subGain.gain.setValueAtTime(0.55, t0);

      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(theme === 'boris-vian-spotify' ? 320 : 265, t0);
      lp.Q.setValueAtTime(0.75, t0);

      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(0.16 * ev.accent, t0 + 0.035);
      env.gain.exponentialRampToValueAtTime(0.0001, tEnd);

      osc.connect(lp);
      sub.connect(subGain);
      subGain.connect(lp);
      lp.connect(env);
      env.connect(dest);

      osc.start(t0);
      sub.start(t0);
      osc.stop(tEnd + 0.03);
      sub.stop(tEnd + 0.03);
    }

    const isPianoLike = theme === 'cinema' || theme === 'prelude';
    for (let i = 0; i < ev.arpHz.length; i++) {
      const hz = ev.arpHz[i];
      const strumStart = t0 + i * 0.018;
      const dur = ev.stepDurationSec * 1.85;
      const tEnd = strumStart + dur;

      const osc = ctx.createOscillator();
      const harm = ctx.createOscillator();
      const harmGain = ctx.createGain();
      const lp = ctx.createBiquadFilter();
      const env = ctx.createGain();

      osc.type = isPianoLike ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(hz, strumStart);

      harm.type = 'sine';
      harm.frequency.setValueAtTime(hz * (isPianoLike ? 3 : 2), strumStart);
      harmGain.gain.setValueAtTime(isPianoLike ? 0.09 : 0.16, strumStart);
      harmGain.gain.exponentialRampToValueAtTime(0.001, strumStart + dur * 0.45);

      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(isPianoLike ? 1850 : 2250, strumStart);
      lp.frequency.exponentialRampToValueAtTime(isPianoLike ? 620 : 720, tEnd);

      env.gain.setValueAtTime(0.0001, strumStart);
      env.gain.linearRampToValueAtTime(0.125 * ev.accent, strumStart + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0001, tEnd);

      osc.connect(lp);
      harm.connect(harmGain);
      harmGain.connect(lp);
      lp.connect(env);

      if (typeof ctx.createStereoPanner === 'function') {
        const pan = ctx.createStereoPanner();
        pan.pan.setValueAtTime(i % 2 === 0 ? -0.22 : 0.22, strumStart);
        env.connect(pan);
        pan.connect(dest);
      } else {
        env.connect(dest);
      }

      osc.start(strumStart);
      harm.start(strumStart);
      osc.stop(tEnd + 0.025);
      harm.stop(tEnd + 0.025);
    }

    if (ev.leadHz !== null && ev.leadGain > 0.01) {
      const dur = ev.leadDurationSec;
      const tEnd = t0 + dur;

      const lead = ctx.createOscillator();
      const shimmer = ctx.createOscillator();
      const shimmerGain = ctx.createGain();
      const lp = ctx.createBiquadFilter();
      const env = ctx.createGain();

      if (theme === 'boris-vian-spotify') {
        lead.type = 'sawtooth';
        shimmer.type = 'triangle';
        shimmer.detune.setValueAtTime(5, t0);
        shimmerGain.gain.setValueAtTime(0.32, t0);
        lp.type = 'lowpass';
        lp.Q.setValueAtTime(1.85, t0);
        lp.frequency.setValueAtTime(760, t0);
        lp.frequency.linearRampToValueAtTime(1520, t0 + Math.min(0.09, dur * 0.35));
        lp.frequency.exponentialRampToValueAtTime(840, tEnd);
      } else if (theme === 'werewolf-spotify') {
        lead.type = 'triangle';
        shimmer.type = 'sine';
        shimmer.frequency.setValueAtTime(ev.leadHz * 2, t0);
        shimmerGain.gain.setValueAtTime(0.22, t0);
        lp.type = 'lowpass';
        lp.Q.setValueAtTime(1.1, t0);
        lp.frequency.setValueAtTime(1420, t0);
      } else if (theme === 'you-and-i') {
        lead.type = 'triangle';
        shimmer.type = 'triangle';
        shimmer.detune.setValueAtTime(-7, t0);
        shimmerGain.gain.setValueAtTime(0.55, t0);
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1680, t0);
      } else {
        lead.type = 'sine';
        shimmer.type = 'triangle';
        shimmer.frequency.setValueAtTime(ev.leadHz * 2, t0);
        shimmerGain.gain.setValueAtTime(0.16, t0);
        shimmerGain.gain.exponentialRampToValueAtTime(0.002, t0 + dur * 0.5);
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1750, t0);
      }

      lead.frequency.setValueAtTime(ev.leadHz, t0);
      if (theme !== 'werewolf-spotify' && theme !== 'cinema' && theme !== 'prelude') {
        shimmer.frequency.setValueAtTime(ev.leadHz, t0);
      }

      if (dur > 0.28) {
        const vib = ctx.createOscillator();
        const vibGain = ctx.createGain();
        vib.type = 'sine';
        vib.frequency.setValueAtTime(5.2, t0);
        vibGain.gain.setValueAtTime(0.001, t0);
        vibGain.gain.linearRampToValueAtTime(ev.leadHz * 0.0075, t0 + 0.14);
        vib.connect(vibGain);
        vibGain.connect(lead.frequency);
        vib.start(t0);
        vib.stop(tEnd + 0.03);
      }

      const attack = theme === 'boris-vian-spotify' || theme === 'werewolf-spotify' ? 0.038 : 0.016;
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(0.185 * ev.leadGain, t0 + Math.min(attack, dur * 0.3));
      env.gain.exponentialRampToValueAtTime(0.0001, tEnd);

      lead.connect(lp);
      shimmer.connect(shimmerGain);
      shimmerGain.connect(lp);
      lp.connect(env);
      env.connect(dest);

      lead.start(t0);
      shimmer.start(t0);
      lead.stop(tEnd + 0.03);
      shimmer.stop(tEnd + 0.03);
    }
  }

  public dispose(): void {
    this.stopSchedulerLoop();
    this.clearStreamFallbackTimer();
    this.pauseStreamElement();
    if (this.audioEl) {
      this.audioEl.src = '';
      this.audioEl = null;
    }
    if (this.mediaElementSource) {
      try {
        this.mediaElementSource.disconnect();
      } catch {
        // ignore
      }
      this.mediaElementSource = null;
    }
    this.active = false;
    this.currentTheme = null;
    if (this.masterGain) {
      try {
        this.masterGain.disconnect();
      } catch {
        // ignore
      }
      this.masterGain = null;
    }
    this.analyser = null;
    this.streamGain = null;
    this.synthDryBus = null;
    this.delayNode = null;
    this.delayFilter = null;
    this.delayFeedback = null;
    this.delayWet = null;
    this.boundCtx = null;
  }
}
