import { DEFAULT_AUDIO_VOLUME, clampAudioVolume } from './paperAudioMath';
import type { Vec3Tuple } from './troySpatialAudioMath';
import type { WindowBirdSpeciesId } from './windowBirdMath';
import {
  WINTER_GARDEN_BIRD_AUDIO_CONFIG,
  buildBirdSongPhrase,
  buildEveningLullabyStep,
  buildJoyfulBirdTrillPhrase,
  buildNocturnalGardenAccent,
  computeNextBirdPhraseDelay,
  evaluateWinterGardenBirdTarget,
  generateConservatoryAirSamples,
  generateNightWinterGardenSamples,
  stepWinterGardenBirdGain,
  type BirdJoyfulTrillKind,
  type BirdSyllableSpec,
  type EveningLullabyStepSpec,
  type NocturnalGardenAccentSpec,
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
 * Procedural Web Audio winter-garden birdsong + evening lullaby + nocturnal winter garden soundscape
 * + interactive birdcage foley synthesizer.
 *
 * - Normal mode: species-matched daytime birdsong (robin, blue budgie, grey cockatiel) + warm conservatory air.
 * - Evening lullaby mode: smoothly fades out daytime birdsong to silence while crossfading in a soothing
 *   3/4 celesta & harp lullaby plus nocturnal winter garden ambiance (frosted night breeze, distant winter
 *   owl coo, and crystalline frost-pane chimes).
 * - Cage foley: hanging brass bell chime, hinged cage door latch click, and water-bath splash droplets.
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

  // Dedicated evening lullaby music & nocturnal winter garden nodes
  private lullabyMasterGain: GainNode | null = null;
  private lullabyFilter: BiquadFilterNode | null = null;
  private nightGardenSource: AudioBufferSourceNode | null = null;
  private nightGardenFilter: BiquadFilterNode | null = null;
  private nightGardenGain: GainNode | null = null;
  private foleyGain: GainNode | null = null;

  private species: WindowBirdSpeciesId;
  private birdSongEnabled: boolean;
  private cageCovered: boolean;
  private lullabyEnabled: boolean;
  private audioEnabled = true;
  private snowGlobeOpen = false;
  private masterVolume = DEFAULT_AUDIO_VOLUME;

  private currentGain = 0;
  private currentLullabyGain = 0;
  private currentNightGain = 0;
  private lastState: WinterGardenBirdAudioState = 'silent';
  private phraseCountdownSec = 1.65;
  private phraseIndex = 0;
  private phraseCount = 0;
  private trillIndex = 0;
  private trillCount = 0;
  private pendingGreeting = false;
  private singingUntilElapsed = -1;
  private singingStartedElapsed = -1;
  private trillStartedElapsed = -1;
  private trillUntilElapsed = -1;
  private lastElapsedSec = 0;

  // Evening lullaby sequencer & nocturnal winter garden accent scheduler
  private lullabyStepCountdownSec = 0.25;
  private lullabyStepIndex = 0;
  private nightAccentCountdownSec = 3.2;
  private nightAccentIndex = 0;

  private disposed = false;

  private onPhraseScheduled?: (count: number, species: WindowBirdSpeciesId) => void;
  private onTrillPlayed?: (
    count: number,
    kind: BirdJoyfulTrillKind,
    species: WindowBirdSpeciesId,
  ) => void;

  constructor(
    initialSpecies: WindowBirdSpeciesId,
    initialBirdSongEnabled = true,
    initialCageCovered = false,
    initialLullabyEnabled = false,
  ) {
    this.species = initialSpecies;
    this.birdSongEnabled = initialBirdSongEnabled;
    this.cageCovered = initialCageCovered;
    this.lullabyEnabled = initialLullabyEnabled;
  }

  public setOnPhraseScheduled(
    cb: (count: number, species: WindowBirdSpeciesId) => void,
  ): void {
    this.onPhraseScheduled = cb;
  }

  public setOnTrillPlayed(
    cb: (count: number, kind: BirdJoyfulTrillKind, species: WindowBirdSpeciesId) => void,
  ): void {
    this.onTrillPlayed = cb;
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

  public getTrillCount(): number {
    return this.trillCount;
  }

  public isBirdSongEnabled(): boolean {
    return this.birdSongEnabled;
  }

  public isLullabyEnabled(): boolean {
    return this.lullabyEnabled;
  }

  public setLullabyEnabled(enabled: boolean): void {
    const next = Boolean(enabled);
    if (this.lullabyEnabled === next) return;
    this.lullabyEnabled = next;
    if (next) {
      // Gently let any in-progress bird song fade out via the smooth gain ramp without abrupt cuts
      this.pendingGreeting = false;
      this.lullabyStepCountdownSec = 0.22;
      this.nightAccentCountdownSec = 2.8;
    } else if (!this.cageCovered && this.birdSongEnabled) {
      this.pendingGreeting = true;
      this.phraseCountdownSec = 0.65;
    }
  }

  public getSingingIntensity(elapsedSec: number): number {
    // Immediate interactive joyful trill drives vibrant beak & throat singing even before ambient gain ramps
    if (
      !this.cageCovered &&
      !this.snowGlobeOpen &&
      elapsedSec >= this.trillStartedElapsed &&
      elapsedSec <= this.trillUntilElapsed
    ) {
      const span = Math.max(0.12, this.trillUntilElapsed - this.trillStartedElapsed);
      const u = (elapsedSec - this.trillStartedElapsed) / span;
      const env = Math.sin(Math.min(1, Math.max(0, u)) * Math.PI);
      const rapidTrill = 0.72 + 0.28 * Math.sin(elapsedSec * 28);
      return Math.min(1, Math.pow(env, 0.6) * rapidTrill);
    }
    if (
      this.lastState !== 'active' ||
      this.currentGain < 0.015 ||
      elapsedSec < this.singingStartedElapsed ||
      elapsedSec > this.singingUntilElapsed
    ) {
      return 0;
    }
    const span = Math.max(0.1, this.singingUntilElapsed - this.singingStartedElapsed);
    const u = (elapsedSec - this.singingStartedElapsed) / span;
    const env = Math.sin(Math.min(1, Math.max(0, u)) * Math.PI);
    const flutter = 0.78 + 0.22 * Math.sin(elapsedSec * 16);
    const gainScale = Math.min(1, this.currentGain / 0.16);
    return Math.min(1, Math.pow(env, 0.72) * flutter * gainScale);
  }

  /**
   * Synchronizes the winter garden birdsong with the chosen bird species in the cage.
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

    if (triggerGreeting && !this.lullabyEnabled) {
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
    } else if (!wasEnabled && enabled && !this.lullabyEnabled) {
      this.pendingGreeting = true;
      this.phraseCountdownSec = 0.25;
    }
  }

  public setAudioEnabled(enabled: boolean): void {
    this.audioEnabled = enabled;
    if (!enabled && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain?.gain.setTargetAtTime(0, now, 0.07);
      this.lullabyMasterGain?.gain.setTargetAtTime(0, now, 0.08);
      this.nightGardenGain?.gain.setTargetAtTime(0, now, 0.08);
      this.singingUntilElapsed = -1;
    }
  }

  public setVolume(volume: number): void {
    this.masterVolume = clampAudioVolume(volume);
    if (this.ctx && (!this.audioEnabled || this.masterVolume <= 0.0005)) {
      const now = this.ctx.currentTime;
      this.masterGain?.gain.setTargetAtTime(0, now, 0.06);
      this.lullabyMasterGain?.gain.setTargetAtTime(0, now, 0.06);
      this.nightGardenGain?.gain.setTargetAtTime(0, now, 0.06);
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
      this.trillUntilElapsed = -1;
      if (this.ctx && this.ctx.state === 'running') {
        const now = this.ctx.currentTime;
        this.voiceBus?.gain.setTargetAtTime(0.0001, now, 0.09);
        this.masterGain?.gain.setTargetAtTime(0, now, 0.12);
      }
    } else if (wasCovered && !covered) {
      if (this.ctx && this.ctx.state === 'running') {
        this.voiceBus?.gain.setTargetAtTime(1.0, this.ctx.currentTime, 0.08);
      }
      if (this.birdSongEnabled && !this.lullabyEnabled) {
        this.pendingGreeting = true;
        this.phraseCountdownSec = 0.55;
      }
    }
  }

  /**
   * Queues a cheerful short species-matched greeting chirp in response to feeding,
   * petting, or refreshing the bird's water (suppressed while covered, muted, or during lullaby).
   */
  public triggerCareChirp(): void {
    if (this.cageCovered || !this.birdSongEnabled || this.snowGlobeOpen || this.lullabyEnabled) return;
    this.pendingGreeting = true;
    this.phraseCountdownSec = Math.min(this.phraseCountdownSec, 0.16);
  }

  public setSnowGlobeOpen(open: boolean): void {
    const wasOpen = this.snowGlobeOpen;
    this.snowGlobeOpen = open;
    if (open && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain?.gain.setTargetAtTime(0, now, 0.09);
      this.lullabyMasterGain?.gain.setTargetAtTime(0, now, 0.09);
      this.nightGardenGain?.gain.setTargetAtTime(0, now, 0.09);
      this.singingUntilElapsed = -1;
    } else if (wasOpen && !open) {
      this.phraseCountdownSec = 1.2;
    }
  }

  /**
   * Plays a delicate procedural antique-brass hanging cage bell chime (inharmonic metallic partials).
   */
  public playCageBellChime(ctxOverride?: AudioContext | null): void {
    const ctx = ctxOverride ?? this.ctx;
    if (!ctx || ctx.state !== 'running' || !this.audioEnabled || this.masterVolume <= 0.005) return;
    if (!this.attachContext(ctx) || !this.foleyGain) return;

    const now = ctx.currentTime + 0.01;
    const baseHz = 1860;
    const partials: Array<[number, number, number]> = [
      [1.0, 0.14, 1.05],
      [2.02, 0.075, 0.68],
      [2.76, 0.042, 0.44],
      [4.07, 0.022, 0.28],
    ];
    for (const [ratio, amp, dur] of partials) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseHz * ratio, now);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(amp * this.masterVolume, now + 0.006);
      env.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(env);
      env.connect(this.foleyGain);
      osc.start(now);
      osc.stop(now + dur + 0.03);
    }
  }

  /**
   * Plays a subtle metallic cage door latch click & soft hinge motion.
   */
  public playCageDoorSound(opening: boolean, ctxOverride?: AudioContext | null): void {
    const ctx = ctxOverride ?? this.ctx;
    if (!ctx || ctx.state !== 'running' || !this.audioEnabled || this.masterVolume <= 0.005) return;
    if (!this.attachContext(ctx) || !this.foleyGain) return;

    const now = ctx.currentTime + 0.008;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(opening ? 620 : 880, now);
    osc.frequency.exponentialRampToValueAtTime(opening ? 940 : 510, now + 0.065);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.08 * this.masterVolume, now + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);

    osc.connect(env);
    env.connect(this.foleyGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  /**
   * Plays gentle sparkling water-bath splash droplets when the bird splashes in its bath dish.
   */
  public playWaterBathSplash(ctxOverride?: AudioContext | null): void {
    const ctx = ctxOverride ?? this.ctx;
    if (!ctx || ctx.state !== 'running' || !this.audioEnabled || this.masterVolume <= 0.005) return;
    if (!this.attachContext(ctx) || !this.foleyGain) return;

    const now = ctx.currentTime + 0.02;
    const droplets = [
      { t: 0.0, f0: 780, f1: 1480, amp: 0.055 },
      { t: 0.08, f0: 920, f1: 1860, amp: 0.05 },
      { t: 0.17, f0: 680, f1: 1320, amp: 0.06 },
      { t: 0.27, f0: 1040, f1: 1940, amp: 0.045 },
      { t: 0.39, f0: 840, f1: 1580, amp: 0.04 },
    ];
    for (const d of droplets) {
      const st = now + d.t;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(d.f0, st);
      osc.frequency.exponentialRampToValueAtTime(d.f1, st + 0.065);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, st);
      env.gain.linearRampToValueAtTime(d.amp * this.masterVolume, st + 0.008);
      env.gain.exponentialRampToValueAtTime(0.0001, st + 0.09);
      osc.connect(env);
      env.connect(this.foleyGain);
      osc.start(st);
      osc.stop(st + 0.11);
    }
  }

  /**
   * Plays delicate organic seed-scatter patter clicks as golden millet & sunflower grains
   * tumble out of the floor feeder and bounce across the cage tray floor.
   */
  public playSeedScatterFoley(ctxOverride?: AudioContext | null): void {
    const ctx = ctxOverride ?? this.ctx;
    if (!ctx || ctx.state !== 'running' || !this.audioEnabled || this.masterVolume <= 0.005) return;
    if (!this.attachContext(ctx) || !this.foleyGain) return;

    const now = ctx.currentTime + 0.012;
    const taps = [
      { t: 0.0, f0: 2150, f1: 1180, amp: 0.045 },
      { t: 0.042, f0: 2560, f1: 1420, amp: 0.04 },
      { t: 0.088, f0: 1920, f1: 1050, amp: 0.046 },
      { t: 0.145, f0: 2740, f1: 1640, amp: 0.036 },
      { t: 0.21, f0: 2290, f1: 1320, amp: 0.032 },
      { t: 0.285, f0: 2480, f1: 1510, amp: 0.024 },
      { t: 0.36, f0: 2040, f1: 1220, amp: 0.018 },
    ];
    for (const tap of taps) {
      const st = now + tap.t;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(tap.f0, st);
      osc.frequency.exponentialRampToValueAtTime(tap.f1, st + 0.024);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, st);
      env.gain.linearRampToValueAtTime(tap.amp * this.masterVolume, st + 0.003);
      env.gain.exponentialRampToValueAtTime(0.0001, st + 0.032);

      osc.connect(env);
      env.connect(this.foleyGain);
      osc.start(st);
      osc.stop(st + 0.04);
    }
  }

  /**
   * Immediately plays a bright, species-matched joyful trill when the user interacts
   * with the cage floor seed feeder or floor water dish, driving synchronized live
   * beak/throat singing animation and notifying listeners.
   */
  public playJoyfulTrill(
    kind: BirdJoyfulTrillKind,
    ctxOverride?: AudioContext | null,
    elapsedSecOverride?: number,
  ): boolean {
    if (this.cageCovered || this.snowGlobeOpen) return false;

    const phrase = buildJoyfulBirdTrillPhrase(this.species, kind, this.trillIndex);
    this.trillIndex += 1;
    this.trillCount += 1;

    const elapsedNow = elapsedSecOverride ?? this.lastElapsedSec;
    this.trillStartedElapsed = elapsedNow;
    this.trillUntilElapsed = elapsedNow + phrase.totalDurationSec + 0.18;
    this.singingStartedElapsed = elapsedNow;
    this.singingUntilElapsed = Math.max(this.singingUntilElapsed, this.trillUntilElapsed);
    this.onTrillPlayed?.(this.trillCount, kind, this.species);

    if (!this.audioEnabled || !this.birdSongEnabled || this.masterVolume <= 0.005) {
      return true;
    }

    const ctx = ctxOverride ?? this.ctx;
    if (!ctx || ctx.state !== 'running') {
      // Queue greeting fallback if audio context has not resumed yet
      this.pendingGreeting = true;
      this.phraseCountdownSec = Math.min(this.phraseCountdownSec, 0.14);
      return true;
    }

    if (!this.attachContext(ctx) || !this.foleyGain) return true;

    const startTime = ctx.currentTime + 0.035;
    const trillFilter = ctx.createBiquadFilter();
    trillFilter.type = 'lowpass';
    trillFilter.frequency.setValueAtTime(7200, startTime);
    trillFilter.Q.setValueAtTime(0.7, startTime);

    const trillLevel = ctx.createGain();
    const volumeScale = Math.max(0.22, Math.min(0.92, this.masterVolume * (this.lullabyEnabled ? 0.42 : 0.88)));
    trillLevel.gain.setValueAtTime(volumeScale, startTime);

    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(Math.max(-0.55, Math.min(0.55, phrase.panJitter)), startTime);

    panner.connect(trillFilter);
    trillFilter.connect(trillLevel);
    trillLevel.connect(this.foleyGain);
    if (this.reverbSendGain) {
      trillLevel.connect(this.reverbSendGain);
    }

    for (const syllable of phrase.syllables) {
      this.playSyllable(ctx, panner, startTime + syllable.offsetSec, syllable);
    }

    // Push ambient chatter slightly back so the joyful trill breathes cleanly without colliding
    this.phraseCountdownSec = Math.max(this.phraseCountdownSec, phrase.totalDurationSec + 0.85);
    return true;
  }

  private attachContext(ctx: AudioContext): boolean {
    if (this.disposed) return false;
    if (this.ctx === ctx && this.masterGain && this.warmthFilter && this.voiceBus && this.lullabyMasterGain) {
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

    // Soft glasshouse early-reflection tail so birdsong & lullaby feel nestled in a cozy winter conservatory
    const reverbDelay = ctx.createDelay(0.45);
    reverbDelay.delayTime.setValueAtTime(0.16, now);

    const reverbFilter = ctx.createBiquadFilter();
    reverbFilter.type = 'lowpass';
    reverbFilter.frequency.setValueAtTime(2900, now);

    const reverbFeedback = ctx.createGain();
    reverbFeedback.gain.setValueAtTime(0.26, now);

    const reverbSendGain = ctx.createGain();
    reverbSendGain.gain.setValueAtTime(0.28, now);

    voiceBus.connect(reverbSendGain);
    reverbSendGain.connect(reverbDelay);
    reverbDelay.connect(reverbFilter);
    reverbFilter.connect(warmthFilter);
    reverbFilter.connect(reverbFeedback);
    reverbFeedback.connect(reverbDelay);

    // Dedicated warm evening lullaby bus (celesta + harp + soft pad + nocturnal accents)
    const lullabyMasterGain = ctx.createGain();
    lullabyMasterGain.gain.setValueAtTime(0, now);
    lullabyMasterGain.connect(outputLimiter);

    const lullabyFilter = ctx.createBiquadFilter();
    lullabyFilter.type = 'lowpass';
    lullabyFilter.frequency.setValueAtTime(3800, now);
    lullabyFilter.Q.setValueAtTime(0.55, now);
    lullabyFilter.connect(lullabyMasterGain);

    // Route lullaby gently into its own soft echo for dreamy evening winter garden depth
    const lullabyEcho = ctx.createDelay(0.6);
    lullabyEcho.delayTime.setValueAtTime(0.28, now);
    const lullabyEchoFb = ctx.createGain();
    lullabyEchoFb.gain.setValueAtTime(0.24, now);
    const lullabyEchoWet = ctx.createGain();
    lullabyEchoWet.gain.setValueAtTime(0.32, now);
    lullabyFilter.connect(lullabyEcho);
    lullabyEcho.connect(lullabyEchoWet);
    lullabyEchoWet.connect(lullabyMasterGain);
    lullabyEcho.connect(lullabyEchoFb);
    lullabyEchoFb.connect(lullabyEcho);

    // Dedicated foley bus (bell chime, door latch, bath splash)
    const foleyGain = ctx.createGain();
    foleyGain.gain.setValueAtTime(0.85, now);
    foleyGain.connect(outputLimiter);

    // Ultra-delicate daytime winter conservatory air bed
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

    // Nocturnal winter garden soundscape bed (hushed frosted wind & serene conservatory night)
    const nightSamples = generateNightWinterGardenSamples(
      ctx.sampleRate,
      WINTER_GARDEN_BIRD_AUDIO_CONFIG.nightBedDurationSec,
      0x3b84c219,
    );
    const nightBuffer = ctx.createBuffer(1, nightSamples.length, ctx.sampleRate);
    nightBuffer.getChannelData(0).set(nightSamples);

    const nightGardenSource = ctx.createBufferSource();
    nightGardenSource.buffer = nightBuffer;
    nightGardenSource.loop = true;

    const nightGardenFilter = ctx.createBiquadFilter();
    nightGardenFilter.type = 'lowpass';
    nightGardenFilter.frequency.setValueAtTime(1350, now);
    nightGardenFilter.Q.setValueAtTime(0.6, now);

    const nightGardenGain = ctx.createGain();
    nightGardenGain.gain.setValueAtTime(0, now);

    nightGardenSource.connect(nightGardenFilter);
    nightGardenFilter.connect(nightGardenGain);
    nightGardenGain.connect(outputLimiter);
    nightGardenSource.start(now);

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
    this.lullabyMasterGain = lullabyMasterGain;
    this.lullabyFilter = lullabyFilter;
    this.nightGardenSource = nightGardenSource;
    this.nightGardenFilter = nightGardenFilter;
    this.nightGardenGain = nightGardenGain;
    this.foleyGain = foleyGain;

    return true;
  }

  /**
   * Advances smooth gain envelopes, spatial room presence, species-matched daytime birdsong,
   * and evening lullaby music + nocturnal winter garden soundscape.
   */
  public update(input: WinterGardenBirdAudioUpdateInput): WinterGardenBirdAudioState {
    this.lastElapsedSec = input.elapsedSec;
    const target = evaluateWinterGardenBirdTarget({
      snowGlobeOpen: this.snowGlobeOpen,
      audioEnabled: this.audioEnabled,
      birdSongEnabled: this.birdSongEnabled,
      cageCovered: this.cageCovered,
      lullabyEnabled: this.lullabyEnabled,
      masterVolume: this.masterVolume,
      pageAlive: input.pageAlive,
      cameraPreset: input.cameraPreset,
      cameraPos: input.cameraPos,
      cameraRight: input.cameraRight,
    });
    this.lastState = target.state;

    const prevGain = this.currentGain;
    const prevLullaby = this.currentLullabyGain;
    const prevNight = this.currentNightGain;

    // Smooth evening fade-out for birdsong when lullaby engages
    this.currentGain = stepWinterGardenBirdGain(
      this.currentGain,
      target.targetGain,
      input.dt,
      WINTER_GARDEN_BIRD_AUDIO_CONFIG.fadeInTimeSec,
      target.birdFadeOutTimeSec,
    );
    this.currentLullabyGain = stepWinterGardenBirdGain(
      this.currentLullabyGain,
      target.lullabyTargetGain,
      input.dt,
      WINTER_GARDEN_BIRD_AUDIO_CONFIG.lullabyFadeInTimeSec,
      WINTER_GARDEN_BIRD_AUDIO_CONFIG.lullabyFadeOutTimeSec,
    );
    this.currentNightGain = stepWinterGardenBirdGain(
      this.currentNightGain,
      target.nightGardenTargetGain,
      input.dt,
      WINTER_GARDEN_BIRD_AUDIO_CONFIG.lullabyFadeInTimeSec * 1.15,
      WINTER_GARDEN_BIRD_AUDIO_CONFIG.lullabyFadeOutTimeSec,
    );

    if (this.disposed || !input.ctx || input.ctx.state !== 'running') {
      return this.lastState;
    }

    const anyActiveOrFading =
      target.active ||
      target.lullabyActive ||
      this.currentGain > 0.0005 ||
      prevGain > 0.0005 ||
      this.currentLullabyGain > 0.0005 ||
      prevLullaby > 0.0005 ||
      this.currentNightGain > 0.0005 ||
      prevNight > 0.0005;

    if (!anyActiveOrFading && !this.masterGain) {
      return this.lastState;
    }

    if (!this.attachContext(input.ctx) || !this.masterGain || !this.warmthFilter) {
      return this.lastState;
    }

    const now = input.ctx.currentTime;
    const birdRampTau = this.lullabyEnabled ? 0.34 : 0.09;
    this.masterGain.gain.setTargetAtTime(this.currentGain, now, birdRampTau);
    this.warmthFilter.frequency.setTargetAtTime(target.lowpassHz, now, 0.16);
    this.airGain?.gain.setTargetAtTime(target.airBedGain, now, 0.22);
    this.lullabyMasterGain?.gain.setTargetAtTime(this.currentLullabyGain, now, 0.22);
    this.nightGardenGain?.gain.setTargetAtTime(this.currentNightGain, now, 0.28);

    const safeDt = Math.max(0, Math.min(0.2, input.dt));

    // 1. Daytime species-matched birdsong scheduler (paused when lullaby smoothly dims birdsong)
    if (target.active && this.currentGain >= WINTER_GARDEN_BIRD_AUDIO_CONFIG.minActiveGainForPhrases) {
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

    // 2. Evening lullaby 3/4 celesta & harp sequencer + nocturnal winter garden sound accents
    if (target.lullabyActive && this.currentLullabyGain >= 0.006 && this.lullabyFilter) {
      this.lullabyStepCountdownSec -= safeDt;
      if (this.lullabyStepCountdownSec <= 0) {
        const step = buildEveningLullabyStep(this.lullabyStepIndex);
        this.scheduleLullabyStep(input.ctx, now + 0.025, step);
        this.lullabyStepIndex += 1;
        this.lullabyStepCountdownSec = step.stepDurationSec;
      }

      this.nightAccentCountdownSec -= safeDt;
      if (this.nightAccentCountdownSec <= 0) {
        const accent = buildNocturnalGardenAccent(this.nightAccentIndex);
        this.scheduleNocturnalAccent(input.ctx, now + 0.03, accent);
        this.nightAccentIndex += 1;
        this.nightAccentCountdownSec = accent.nextDelaySec;
      }
    }

    return this.lastState;
  }

  private scheduleLullabyStep(
    ctx: AudioContext,
    startTime: number,
    step: EveningLullabyStepSpec,
  ): void {
    if (!this.lullabyFilter) return;

    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(step.pan, startTime);
    panner.connect(this.lullabyFilter);

    // Warm celesta / music-box bell melody note
    if (step.melodyHz !== null) {
      const fundamental = ctx.createOscillator();
      fundamental.type = 'sine';
      fundamental.frequency.setValueAtTime(step.melodyHz, startTime);

      const overtone = ctx.createOscillator();
      overtone.type = 'sine';
      overtone.frequency.setValueAtTime(step.melodyHz * 2, startTime);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, startTime);
      env.gain.linearRampToValueAtTime(step.melodyGain, startTime + 0.018);
      env.gain.exponentialRampToValueAtTime(0.0001, startTime + 1.45);

      const ovGain = ctx.createGain();
      ovGain.gain.setValueAtTime(0.18, startTime);
      overtone.connect(ovGain);
      ovGain.connect(env);
      fundamental.connect(env);
      env.connect(panner);

      fundamental.start(startTime);
      overtone.start(startTime);
      fundamental.stop(startTime + 1.52);
      overtone.stop(startTime + 1.52);
    }

    // Soft plucked harp arpeggio accompaniment
    const harpOsc = ctx.createOscillator();
    harpOsc.type = 'triangle';
    harpOsc.frequency.setValueAtTime(step.harpHz, startTime);
    const harpEnv = ctx.createGain();
    harpEnv.gain.setValueAtTime(0.0001, startTime);
    harpEnv.gain.linearRampToValueAtTime(step.harpGain, startTime + 0.022);
    harpEnv.gain.exponentialRampToValueAtTime(0.0001, startTime + 1.15);
    harpOsc.connect(harpEnv);
    harpEnv.connect(panner);
    harpOsc.start(startTime);
    harpOsc.stop(startTime + 1.2);

    // Pillowy warm sustained night pad on bar downbeats
    if (step.padChordHz) {
      const padDur = step.stepDurationSec * 3.1;
      for (const freq of step.padChordHz) {
        const padOsc = ctx.createOscillator();
        padOsc.type = 'sine';
        padOsc.frequency.setValueAtTime(freq, startTime);
        const padEnv = ctx.createGain();
        padEnv.gain.setValueAtTime(0.0001, startTime);
        padEnv.gain.linearRampToValueAtTime(0.036, startTime + 0.42);
        padEnv.gain.exponentialRampToValueAtTime(0.0001, startTime + padDur);
        padOsc.connect(padEnv);
        padEnv.connect(this.lullabyFilter);
        padOsc.start(startTime);
        padOsc.stop(startTime + padDur + 0.06);
      }
    }
  }

  private scheduleNocturnalAccent(
    ctx: AudioContext,
    startTime: number,
    accent: NocturnalGardenAccentSpec,
  ): void {
    if (!this.lullabyFilter) return;

    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(accent.pan, startTime);
    panner.connect(this.lullabyFilter);

    if (accent.kind === 'distant-owl') {
      // Hushed distant winter owl two-note evening coo outside the frosted window
      accent.notesHz.forEach((hz, idx) => {
        const st = startTime + idx * 0.46;
        const dur = idx === 0 ? 0.36 : 0.72;
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(hz * 1.03, st);
        osc.frequency.exponentialRampToValueAtTime(hz * 0.96, st + dur);

        const env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, st);
        env.gain.linearRampToValueAtTime(accent.gain, st + 0.09);
        env.gain.exponentialRampToValueAtTime(0.0001, st + dur);

        osc.connect(env);
        env.connect(panner);
        osc.start(st);
        osc.stop(st + dur + 0.05);
      });
      return;
    }

    // Delicate winter frost-pane crystalline wind chime harmonics
    accent.notesHz.forEach((hz, idx) => {
      const st = startTime + idx * 0.16;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(hz, st);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, st);
      env.gain.linearRampToValueAtTime(accent.gain * (1 - idx * 0.16), st + 0.03);
      env.gain.exponentialRampToValueAtTime(0.0001, st + accent.durationSec);
      osc.connect(env);
      env.connect(panner);
      osc.start(st);
      osc.stop(st + accent.durationSec + 0.05);
    });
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
    if (this.nightGardenSource) {
      try {
        this.nightGardenSource.stop();
      } catch {
        // Ignore already stopped source
      }
      this.nightGardenSource.disconnect();
      this.nightGardenSource = null;
    }
    this.airFilter?.disconnect();
    this.airFilter = null;
    this.airGain?.disconnect();
    this.airGain = null;
    this.nightGardenFilter?.disconnect();
    this.nightGardenFilter = null;
    this.nightGardenGain?.disconnect();
    this.nightGardenGain = null;
    this.lullabyFilter?.disconnect();
    this.lullabyFilter = null;
    this.lullabyMasterGain?.disconnect();
    this.lullabyMasterGain = null;
    this.foleyGain?.disconnect();
    this.foleyGain = null;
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
