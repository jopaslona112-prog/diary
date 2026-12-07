import { DEFAULT_AUDIO_VOLUME, clampAudioVolume } from './paperAudioMath';
import {
  SNOWFALL_AMBIENT_CONFIG,
  computeNextSnowCrunchDelay,
  computeSnowCrunchVoiceParams,
  evaluateSnowfallAmbientTarget,
  evaluateWindModulation,
  generateSnowCrunchSamples,
  generateWinterWindNoiseSamples,
  stepSnowfallAmbientGain,
  type SnowfallAmbientState,
} from './snowfallAmbientAudioMath';

/**
 * Procedural Web Audio winter ambient engine for the Snow Globe sanctuary.
 * Layers a smooth dual-formant howling winter wind bed with organic, softly
 * spatialized crystalline snow-crunch bursts. Smoothly fades in when snowfall
 * is enabled inside the snow globe, and fades out gracefully when toggled off,
 * muted, or when returning to the study desk.
 */
export class SnowfallAmbientAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private windSource: AudioBufferSourceNode | null = null;
  private breezeFilter: BiquadFilterNode | null = null;
  private breezeGain: GainNode | null = null;
  private howlFilter: BiquadFilterNode | null = null;
  private howlGain: GainNode | null = null;
  private windPanner: StereoPannerNode | null = null;
  private crunchBus: GainNode | null = null;
  private crunchBuffers: AudioBuffer[] = [];

  private snowGlobeOpen = false;
  private snowfallEnabled = true;
  private audioEnabled = true;
  private masterVolume = DEFAULT_AUDIO_VOLUME;

  private currentGain = 0;
  private lastState: SnowfallAmbientState = 'silent';
  private crunchCountdownSec = 0.75;
  private crunchStepIndex = 0;
  private disposed = false;

  public setSnowGlobeOpen(open: boolean): SnowfallAmbientState {
    const wasActive = this.getTarget().active;
    this.snowGlobeOpen = open;
    const target = this.getTarget();
    if (!wasActive && target.active) {
      // Queue a soft welcoming snow crunch shortly after stepping into the snowfall
      this.crunchCountdownSec = 0.65;
    }
    this.lastState = target.state;
    return this.lastState;
  }

  public setSnowfallEnabled(enabled: boolean): SnowfallAmbientState {
    const wasActive = this.getTarget().active;
    this.snowfallEnabled = enabled;
    const target = this.getTarget();
    if (!wasActive && target.active) {
      this.crunchCountdownSec = 0.55;
    }
    this.lastState = target.state;
    return this.lastState;
  }

  public setAudioEnabled(enabled: boolean): SnowfallAmbientState {
    this.audioEnabled = enabled;
    const target = this.getTarget();
    if (!target.active && this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
    }
    this.lastState = target.state;
    return this.lastState;
  }

  public setVolume(volume: number): SnowfallAmbientState {
    this.masterVolume = clampAudioVolume(volume);
    const target = this.getTarget();
    if (!target.active && this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
    }
    this.lastState = target.state;
    return this.lastState;
  }

  public getState(): SnowfallAmbientState {
    return this.lastState;
  }

  public isFadingOrActive(): boolean {
    return this.getTarget().active || this.currentGain > 0.001;
  }

  private getTarget() {
    return evaluateSnowfallAmbientTarget({
      snowGlobeOpen: this.snowGlobeOpen,
      snowfallEnabled: this.snowfallEnabled,
      audioEnabled: this.audioEnabled,
      masterVolume: this.masterVolume,
    });
  }

  private attachContext(ctx: AudioContext): boolean {
    if (this.disposed) return false;
    if (this.ctx === ctx && this.masterGain && this.windSource) {
      return true;
    }

    this.detachNodes();
    this.ctx = ctx;
    const now = ctx.currentTime;

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0, now);
    masterGain.connect(ctx.destination);

    // 1. Pre-bake seamless looping winter air noise buffer
    const windSamples = generateWinterWindNoiseSamples(
      ctx.sampleRate,
      SNOWFALL_AMBIENT_CONFIG.windBufferDurationSec,
      0x51a7c3d9,
    );
    const windBuffer = ctx.createBuffer(1, windSamples.length, ctx.sampleRate);
    windBuffer.getChannelData(0).set(windSamples);

    const windSource = ctx.createBufferSource();
    windSource.buffer = windBuffer;
    windSource.loop = true;

    const windPanner = ctx.createStereoPanner();
    windPanner.pan.setValueAtTime(0, now);
    windPanner.connect(masterGain);

    // Layer A: Deep sheltered pine-clearing winter breeze (warm lowpass bed)
    const breezeFilter = ctx.createBiquadFilter();
    breezeFilter.type = 'lowpass';
    breezeFilter.frequency.setValueAtTime(380, now);
    breezeFilter.Q.setValueAtTime(0.8, now);

    const breezeGain = ctx.createGain();
    breezeGain.gain.setValueAtTime(0.55, now);

    windSource.connect(breezeFilter);
    breezeFilter.connect(breezeGain);
    breezeGain.connect(windPanner);

    // Layer B: Distant hollow howling gust formant (resonant bandpass sweep)
    const howlFilter = ctx.createBiquadFilter();
    howlFilter.type = 'bandpass';
    howlFilter.frequency.setValueAtTime(420, now);
    howlFilter.Q.setValueAtTime(5.6, now);

    const howlGain = ctx.createGain();
    howlGain.gain.setValueAtTime(0.16, now);

    windSource.connect(howlFilter);
    howlFilter.connect(howlGain);
    howlGain.connect(windPanner);

    windSource.start(now);

    // 2. Pre-bake 3 crisp crystalline snow-crunch variants (zero per-event allocation)
    const crunchBus = ctx.createGain();
    crunchBus.gain.setValueAtTime(0.92, now);
    crunchBus.connect(masterGain);

    const crunchSeeds = [0x2c8f41b7, 0x6f319e25, 0x9b4d7c13];
    this.crunchBuffers = crunchSeeds.map((seed, idx) => {
      const dur = SNOWFALL_AMBIENT_CONFIG.crunchBufferDurationSec + idx * 0.035;
      const samples = generateSnowCrunchSamples(ctx.sampleRate, dur, seed);
      const buf = ctx.createBuffer(1, samples.length, ctx.sampleRate);
      buf.getChannelData(0).set(samples);
      return buf;
    });

    this.masterGain = masterGain;
    this.windSource = windSource;
    this.breezeFilter = breezeFilter;
    this.breezeGain = breezeGain;
    this.howlFilter = howlFilter;
    this.howlGain = howlGain;
    this.windPanner = windPanner;
    this.crunchBus = crunchBus;

    return true;
  }

  /**
   * Advances smooth fade-in/out gain, live howling wind filter sweeps, and
   * intermittent spatialized snow-crunch events.
   */
  public update(
    ctx: AudioContext | null,
    dt: number,
    elapsedSec: number,
  ): SnowfallAmbientState {
    const target = this.getTarget();
    this.lastState = target.state;

    const prevGain = this.currentGain;
    this.currentGain = stepSnowfallAmbientGain(this.currentGain, target.targetGain, dt);

    if (this.disposed || !ctx || ctx.state !== 'running') {
      return this.lastState;
    }

    // Only attach Web Audio graph once snowfall ambient is actually needed (or still fading out)
    if (!target.active && this.currentGain <= 0.0005 && prevGain <= 0.0005 && !this.masterGain) {
      return this.lastState;
    }

    if (!this.attachContext(ctx) || !this.masterGain || !this.breezeFilter || !this.howlFilter) {
      return this.lastState;
    }

    const now = ctx.currentTime;
    const mod = evaluateWindModulation(elapsedSec);

    // Smoothly ramp master gain without clicks
    this.masterGain.gain.setTargetAtTime(this.currentGain, now, 0.09);
    this.breezeFilter.frequency.setTargetAtTime(mod.breezeCutoffHz, now, 0.16);
    this.breezeGain?.gain.setTargetAtTime(mod.breezeGain, now, 0.16);
    this.howlFilter.frequency.setTargetAtTime(mod.howlFreqHz, now, 0.18);
    this.howlFilter.Q.setTargetAtTime(mod.howlQ, now, 0.18);
    this.howlGain?.gain.setTargetAtTime(mod.howlGain, now, 0.18);
    this.windPanner?.pan.setTargetAtTime(mod.pan, now, 0.2);

    // Schedule crisp intermittent snow-crunch sounds while snowfall is actively fading/on
    if (target.active && this.currentGain >= SNOWFALL_AMBIENT_CONFIG.minActiveGainForCrunches) {
      this.crunchCountdownSec -= Math.max(0, Math.min(0.2, dt));
      if (this.crunchCountdownSec <= 0) {
        this.playAmbientSnowCrunch(ctx, now, this.crunchStepIndex);
        this.crunchStepIndex++;
        this.crunchCountdownSec = computeNextSnowCrunchDelay(this.crunchStepIndex);
      }
    }

    return this.lastState;
  }

  private playAmbientSnowCrunch(ctx: AudioContext, startTime: number, stepIndex: number): void {
    if (!this.crunchBus || this.crunchBuffers.length === 0) return;

    const voice = computeSnowCrunchVoiceParams(stepIndex);
    const buffer = this.crunchBuffers[voice.variantIndex % this.crunchBuffers.length];
    if (!buffer) return;

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.setValueAtTime(voice.playbackRate, startTime);

    // Crisp dry-snow mid-high contour with subtle warm snow-pack rolloff
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(voice.bandHz, startTime);
    bp.frequency.exponentialRampToValueAtTime(voice.bandHz * 0.62, startTime + buffer.duration * 0.85);
    bp.Q.setValueAtTime(1.15, startTime);

    const lowShelf = ctx.createBiquadFilter();
    lowShelf.type = 'lowshelf';
    lowShelf.frequency.setValueAtTime(240, startTime);
    lowShelf.gain.setValueAtTime(3.5, startTime);

    const envGain = ctx.createGain();
    envGain.gain.setValueAtTime(0.0001, startTime);
    envGain.gain.linearRampToValueAtTime(voice.gain, startTime + 0.025);
    envGain.gain.exponentialRampToValueAtTime(0.0001, startTime + buffer.duration);

    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(voice.pan, startTime);

    src.connect(bp);
    bp.connect(lowShelf);
    lowShelf.connect(envGain);
    envGain.connect(panner);
    panner.connect(this.crunchBus);

    src.start(startTime);
    src.stop(startTime + buffer.duration + 0.02);
  }

  private detachNodes(): void {
    if (this.windSource) {
      try {
        this.windSource.stop();
      } catch {
        // Ignore already stopped source
      }
      this.windSource.disconnect();
      this.windSource = null;
    }
    this.breezeFilter?.disconnect();
    this.breezeFilter = null;
    this.breezeGain?.disconnect();
    this.breezeGain = null;
    this.howlFilter?.disconnect();
    this.howlFilter = null;
    this.howlGain?.disconnect();
    this.howlGain = null;
    this.windPanner?.disconnect();
    this.windPanner = null;
    this.crunchBus?.disconnect();
    this.crunchBus = null;
    this.masterGain?.disconnect();
    this.masterGain = null;
    this.crunchBuffers = [];
  }

  public dispose(): void {
    this.disposed = true;
    this.detachNodes();
    this.ctx = null;
  }
}
