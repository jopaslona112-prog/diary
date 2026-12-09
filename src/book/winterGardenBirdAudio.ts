import { DEFAULT_AUDIO_VOLUME, clampAudioVolume } from './paperAudioMath';
import type { Vec3Tuple } from './troySpatialAudioMath';
import type { WindowBirdSpeciesId } from './windowBirdMath';
import {
  WINTER_GARDEN_BIRD_AUDIO_CONFIG,
  buildBirdSongPhrase,
  computeNextBirdPhraseDelay,
  evaluateWinterGardenBirdTarget,
  generateConservatoryAirSamples,
  stepWinterGardenBirdGain,
  type BirdSyllableSpec,
  type WinterGardenBirdAudioState,
} from './winterGardenBirdAudioMath';

export interface WinterGardenBirdAudioUpdateInput {
  ctx: AudioContext | null;
  dt: number;
  elapsedSec: number;
  cameraPreset: string;
  cameraPos: Vec3Tuple;
  cameraRight: Vec3Tuple;
  pageAlive: boolean;
}

/**
 * Procedural Web Audio winter-garden birdsong synthesizer synchronized with
 * the active bird species in the window cage (robin, blue budgie, grey cockatiel).
 * Runs inside the study room & desk winter garden, gently ducks during living book music,
 * pauses inside the outdoor snow globe, and respects both master volume and its own toggle.
 */
export class WinterGardenBirdAudio {
  private ctx: AudioContext | null = null;
  private outputLimiter: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private warmthFilter: BiquadFilterNode | null = null;
  private voiceBus: GainNode | null = null;
  private reverbDelay: DelayNode | null = null;
  private reverbFilter: BiquadFilterNode | null = null;
  private reverbFeedback: GainNode | null = null;
  private reverbSendGain: GainNode | null = null;
  private airSource: AudioBufferSourceNode | null = null;
  private airFilter: BiquadFilterNode | null = null;
  private airGain: GainNode | null = null;

  private species: WindowBirdSpeciesId;
  private birdSongEnabled: boolean;
  private cageCovered: boolean;
  private audioEnabled = true;
  private snowGlobeOpen = false;
  private masterVolume = DEFAULT_AUDIO_VOLUME;

  private currentGain = 0;
  private lastState: WinterGardenBirdAudioState = 'silent';
  private phraseCountdownSec = 1.65;
  private phraseIndex = 0;
  private phraseCount = 0;
  private pendingGreeting = false;
  private singingUntilElapsed = -1;
  private singingStartedElapsed = -1;
  private disposed = false;

  private onPhraseScheduled?: (count: number, species: WindowBirdSpeciesId) => void;

  constructor(
    initialSpecies: WindowBirdSpeciesId,
    initialBirdSongEnabled = true,
    initialCageCovered = false,
  ) {
    this.species = initialSpecies;
    this.birdSongEnabled = initialBirdSongEnabled;
    this.cageCovered = initialCageCovered;
  }

  public setOnPhraseScheduled(
    cb: (count: number, species: WindowBirdSpeciesId) => void,
  ): void {
    this.onPhraseScheduled = cb;
  }

  public getSpecies(): WindowBirdSpeciesId {
    return this.species;
  }

  public getState(): WinterGardenBirdAudioState {
    return this.lastState;
  }

  public getPhraseCount(): number {
    return this.phraseCount;
  }

  public isBirdSongEnabled(): boolean {
    return this.birdSongEnabled;
  }

  public getSingingIntensity(elapsedSec: number): number {
    if (
      this.lastState !== 'active' ||
      elapsedSec < this.singingStartedElapsed ||
      elapsedSec > this.singingUntilElapsed
    ) {
      return 0;
    }
    const span = Math.max(0.1, this.singingUntilElapsed - this.singingStartedElapsed);
    const u = (elapsedSec - this.singingStartedElapsed) / span;
    const env = Math.sin(Math.min(1, Math.max(0, u)) * Math.PI);
    const flutter = 0.78 + 0.22 * Math.sin(elapsedSec * 16);
    return Math.min(1, Math.pow(env, 0.72) * flutter);
  }

  /**
   * Synchronizes the winter garden birdsong with the chosen bird species in the cage.
   * When triggerGreeting is true, smoothly cuts any previous bird tail and queues a short
   * signature greeting phrase of the newly selected species right away.
   */
  public setSpecies(species: WindowBirdSpeciesId, triggerGreeting = true): void {
    const changed = this.species !== species;
    this.species = species;
    if (!changed && !triggerGreeting) return;

    if (this.voiceBus && this.ctx && this.ctx.state === 'running') {
      const now = this.ctx.currentTime;
      this.voiceBus.gain.cancelScheduledValues(now);
      this.voiceBus.gain.setTargetAtTime(0.0001, now, 0.025);
      this.voiceBus.gain.setTargetAtTime(1.0, now + 0.11, 0.03);
    }

    if (triggerGreeting) {
      this.pendingGreeting = true;
      this.phraseCountdownSec = 0.18;
    }
  }

  public setBirdSongEnabled(enabled: boolean): void {
    const wasEnabled = this.birdSongEnabled;
    this.birdSongEnabled = enabled;
    if (!enabled && this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.07);
      this.singingUntilElapsed = -1;
    } else if (!wasEnabled && enabled) {
      this.pendingGreeting = true;
      this.phraseCountdownSec = 0.25;
    }
  }

  public setAudioEnabled(enabled: boolean): void {
    this.audioEnabled = enabled;
    if (!enabled && this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.07);
      this.singingUntilElapsed = -1;
    }
  }

  public setVolume(volume: number): void {
    this.masterVolume = clampAudioVolume(volume);
    if (this.masterGain && this.ctx && (!this.audioEnabled || this.masterVolume <= 0.0005)) {
      this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.06);
    }
  }

  public isCageCovered(): boolean {
    return this.cageCovered;
  }

  public setCageCovered(covered: boolean): void {
    const wasCovered = this.cageCovered;
    this.cageCovered = covered;
    if (covered) {
      this.pendingGreeting = false;
      this.singingUntilElapsed = -1;
      if (this.ctx && this.ctx.state === 'running') {
        const now = this.ctx.currentTime;
        this.voiceBus?.gain.setTargetAtTime(0.0001, now, 0.09);
        this.masterGain?.gain.setTargetAtTime(0, now, 0.12);
      }
    } else if (wasCovered && !covered) {
      if (this.ctx && this.ctx.state === 'running') {
        this.voiceBus?.gain.setTargetAtTime(1.0, this.ctx.currentTime, 0.08);
      }
      if (this.birdSongEnabled) {
        this.pendingGreeting = true;
        this.phraseCountdownSec = 0.55;
      }
    }
  }

  /**
   * Queues a cheerful short species-matched greeting chirp in response to feeding,
   * petting, or refreshing the bird's water (strictly silent while covered or muted).
   */
  public triggerCareChirp(): void {
    if (this.cageCovered || !this.birdSongEnabled || this.snowGlobeOpen) return;
    this.pendingGreeting = true;
    this.phraseCountdownSec = Math.min(this.phraseCountdownSec, 0.16);
  }

  public setSnowGlobeOpen(open: boolean): void {
    const wasOpen = this.snowGlobeOpen;
    this.snowGlobeOpen = open;
    if (open && this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.09);
      this.singingUntilElapsed = -1;
    } else if (wasOpen && !open) {
      this.phraseCountdownSec = 1.2;
    }
  }

  private attachContext(ctx: AudioContext): boolean {
    if (this.disposed) return false;
    if (this.ctx === ctx && this.masterGain && this.warmthFilter && this.voiceBus) {
      return true;
    }

    this.detachNodes();
    this.ctx = ctx;
    const now = ctx.currentTime;

    const outputLimiter = ctx.createDynamicsCompressor();
    outputLimiter.threshold.setValueAtTime(-6, now);
    outputLimiter.knee.setValueAtTime(12, now);
    outputLimiter.ratio.setValueAtTime(4, now);
    outputLimiter.attack.setValueAtTime(0.005, now);
    outputLimiter.release.setValueAtTime(0.12, now);
    outputLimiter.connect(ctx.destination);

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0, now);
    masterGain.connect(outputLimiter);

    // Room acoustic warmth filter (brighter when inspecting the right window or winter garden)
    const warmthFilter = ctx.createBiquadFilter();
    warmthFilter.type = 'lowpass';
    warmthFilter.frequency.setValueAtTime(6400, now);
    warmthFilter.Q.setValueAtTime(0.65, now);
    warmthFilter.connect(masterGain);

    // Dedicated voice bus so switching bird species can crossfade/clear cleanly
    const voiceBus = ctx.createGain();
    voiceBus.gain.setValueAtTime(1.0, now);
    voiceBus.connect(warmthFilter);

    // Soft glasshouse early-reflection tail so birdsong feels nestled in a cozy winter conservatory
    const reverbDelay = ctx.createDelay(0.4);
    reverbDelay.delayTime.setValueAtTime(0.135, now);

    const reverbFilter = ctx.createBiquadFilter();
    reverbFilter.type = 'lowpass';
    reverbFilter.frequency.setValueAtTime(3100, now);

    const reverbFeedback = ctx.createGain();
    reverbFeedback.gain.setValueAtTime(0.22, now);

    const reverbSendGain = ctx.createGain();
    reverbSendGain.gain.setValueAtTime(0.28, now);

    voiceBus.connect(reverbSendGain);
    reverbSendGain.connect(reverbDelay);
    reverbDelay.connect(reverbFilter);
    reverbFilter.connect(warmthFilter);
    reverbFilter.connect(reverbFeedback);
    reverbFeedback.connect(reverbDelay);

    // Ultra-delicate winter conservatory air bed
    const airSamples = generateConservatoryAirSamples(
      ctx.sampleRate,
      WINTER_GARDEN_BIRD_AUDIO_CONFIG.airBedDurationSec,
      0x61b29f4d,
    );
    const airBuffer = ctx.createBuffer(1, airSamples.length, ctx.sampleRate);
    airBuffer.getChannelData(0).set(airSamples);

    const airSource = ctx.createBufferSource();
    airSource.buffer = airBuffer;
    airSource.loop = true;

    const airFilter = ctx.createBiquadFilter();
    airFilter.type = 'bandpass';
    airFilter.frequency.setValueAtTime(520, now);
    airFilter.Q.setValueAtTime(0.75, now);

    const airGain = ctx.createGain();
    airGain.gain.setValueAtTime(0, now);

    airSource.connect(airFilter);
    airFilter.connect(airGain);
    airGain.connect(masterGain);
    airSource.start(now);

    this.outputLimiter = outputLimiter;
    this.masterGain = masterGain;
    this.warmthFilter = warmthFilter;
    this.voiceBus = voiceBus;
    this.reverbDelay = reverbDelay;
    this.reverbFilter = reverbFilter;
    this.reverbFeedback = reverbFeedback;
    this.reverbSendGain = reverbSendGain;
    this.airSource = airSource;
    this.airFilter = airFilter;
    this.airGain = airGain;

    return true;
  }

  /**
   * Advances smooth gain envelopes, spatial room presence, and calm species-matched birdsong phrases.
   */
  public update(input: WinterGardenBirdAudioUpdateInput): WinterGardenBirdAudioState {
    const target = evaluateWinterGardenBirdTarget({
      snowGlobeOpen: this.snowGlobeOpen,
      audioEnabled: this.audioEnabled,
      birdSongEnabled: this.birdSongEnabled,
      cageCovered: this.cageCovered,
      masterVolume: this.masterVolume,
      pageAlive: input.pageAlive,
      cameraPreset: input.cameraPreset,
      cameraPos: input.cameraPos,
      cameraRight: input.cameraRight,
    });
    this.lastState = target.state;

    const prevGain = this.currentGain;
    this.currentGain = stepWinterGardenBirdGain(this.currentGain, target.targetGain, input.dt);

    if (this.disposed || !input.ctx || input.ctx.state !== 'running') {
      return this.lastState;
    }

    if (!target.active && this.currentGain <= 0.0005 && prevGain <= 0.0005 && !this.masterGain) {
      return this.lastState;
    }

    if (!this.attachContext(input.ctx) || !this.masterGain || !this.warmthFilter) {
      return this.lastState;
    }

    const now = input.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.currentGain, now, 0.09);
    this.warmthFilter.frequency.setTargetAtTime(target.lowpassHz, now, 0.14);
    this.airGain?.gain.setTargetAtTime(target.airBedGain, now, 0.2);

    if (target.active && this.currentGain >= WINTER_GARDEN_BIRD_AUDIO_CONFIG.minActiveGainForPhrases) {
      const safeDt = Math.max(0, Math.min(0.2, input.dt));
      this.phraseCountdownSec -= safeDt;
      if (this.phraseCountdownSec <= 0) {
        const isGreeting = this.pendingGreeting;
        this.pendingGreeting = false;
        const phrase = buildBirdSongPhrase(this.species, this.phraseIndex, isGreeting);
        this.schedulePhrase(input.ctx, now + 0.02, target.pan, phrase);
        this.phraseIndex += 1;
        this.phraseCount += 1;
        this.singingStartedElapsed = input.elapsedSec;
        this.singingUntilElapsed = input.elapsedSec + phrase.totalDurationSec + 0.12;
        this.phraseCountdownSec =
          phrase.totalDurationSec + computeNextBirdPhraseDelay(this.species, this.phraseIndex);
        this.onPhraseScheduled?.(this.phraseCount, this.species);
      }
    }

    return this.lastState;
  }

  private schedulePhrase(
    ctx: AudioContext,
    phraseStartTime: number,
    basePan: number,
    phrase: ReturnType<typeof buildBirdSongPhrase>,
  ): void {
    if (!this.voiceBus) return;
    if (this.reverbSendGain) {
      this.reverbSendGain.gain.setTargetAtTime(phrase.reverbSend, phraseStartTime, 0.04);
    }

    const panner = ctx.createStereoPanner();
    const pan = Math.max(-0.68, Math.min(0.68, basePan + phrase.panJitter));
    panner.pan.setValueAtTime(pan, phraseStartTime);
    panner.connect(this.voiceBus);

    for (const syllable of phrase.syllables) {
      this.playSyllable(ctx, panner, phraseStartTime + syllable.offsetSec, syllable);
    }
  }

  private playSyllable(
    ctx: AudioContext,
    destination: AudioNode,
    startTime: number,
    spec: BirdSyllableSpec,
  ): void {
    const dur = Math.max(0.045, spec.durationSec);
    const attackEnd = startTime + dur * spec.attackRatio;
    const peakTime = startTime + dur * 0.44;
    const stopTime = startTime + dur;

    // Fundamental syrinx voice
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(spec.startHz, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(120, spec.peakHz), peakTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(120, spec.endHz), stopTime);

    // Syrinx FM vibrato / warble modulator
    const vibOsc = ctx.createOscillator();
    vibOsc.type = 'sine';
    vibOsc.frequency.setValueAtTime(spec.vibratoHz, startTime);
    const vibGain = ctx.createGain();
    vibGain.gain.setValueAtTime(spec.vibratoDepthHz, startTime);
    vibOsc.connect(vibGain);
    vibGain.connect(osc.frequency);

    // Smooth bell-shaped vocal amplitude envelope (zero clicks)
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(spec.gain, attackEnd);
    env.gain.setValueAtTime(spec.gain * 0.92, startTime + dur * 0.65);
    env.gain.exponentialRampToValueAtTime(0.0001, stopTime);

    osc.connect(env);
    env.connect(destination);

    // Optional soft 2nd harmonic for natural avian timbre warmth
    let harmOsc: OscillatorNode | null = null;
    if (spec.harmonicMix > 0.01) {
      harmOsc = ctx.createOscillator();
      harmOsc.type = 'sine';
      harmOsc.frequency.setValueAtTime(spec.startHz * 2, startTime);
      harmOsc.frequency.exponentialRampToValueAtTime(Math.max(240, spec.peakHz * 2), peakTime);
      harmOsc.frequency.exponentialRampToValueAtTime(Math.max(240, spec.endHz * 2), stopTime);

      const harmGain = ctx.createGain();
      harmGain.gain.setValueAtTime(spec.harmonicMix, startTime);
      harmOsc.connect(harmGain);
      harmGain.connect(env);
    }

    osc.start(startTime);
    vibOsc.start(startTime);
    harmOsc?.start(startTime);

    const cleanupAt = stopTime + 0.025;
    osc.stop(cleanupAt);
    vibOsc.stop(cleanupAt);
    harmOsc?.stop(cleanupAt);
  }

  private detachNodes(): void {
    if (this.airSource) {
      try {
        this.airSource.stop();
      } catch {
        // Ignore already stopped source
      }
      this.airSource.disconnect();
      this.airSource = null;
    }
    this.airFilter?.disconnect();
    this.airFilter = null;
    this.airGain?.disconnect();
    this.airGain = null;
    this.reverbDelay?.disconnect();
    this.reverbDelay = null;
    this.reverbFilter?.disconnect();
    this.reverbFilter = null;
    this.reverbFeedback?.disconnect();
    this.reverbFeedback = null;
    this.reverbSendGain?.disconnect();
    this.reverbSendGain = null;
    this.voiceBus?.disconnect();
    this.voiceBus = null;
    this.warmthFilter?.disconnect();
    this.warmthFilter = null;
    this.masterGain?.disconnect();
    this.masterGain = null;
    this.outputLimiter?.disconnect();
    this.outputLimiter = null;
  }

  public dispose(): void {
    this.disposed = true;
    this.detachNodes();
    this.ctx = null;
  }
}
