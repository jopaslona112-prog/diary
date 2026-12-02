import { generateBattlefieldCombatants, type ClashPointSpec } from './troyBattleEffectsMath';
import { TROY_DIORAMA_PLACEMENT } from './troyDioramaMath';
import {
  DEFAULT_AUDIO_VOLUME,
  clampAudioVolume,
  computePerceptualAudioGain,
} from './paperAudioMath';
import {
  TROY_AUDIO_CONFIG,
  computeDioramaSpatialAudioParams,
  computeSpatialStereoPan,
  detectDuelClashCrossings,
  type DioramaSpatialAudioParams,
  type TroyAudioProximityState,
  type Vec3Tuple,
} from './troySpatialAudioMath';

const _footstepSourcePos: Vec3Tuple = { x: 0, y: 0, z: 0 };

/**
 * Procedural Web Audio spatial soundscape for the miniature Battle of Troy diorama.
 * Synthesizes softly muffled bronze sword clashes (synchronized to the 7 animated melee duels)
 * and rhythmic muffled footsteps / trampling on sand that pan in 3D and grow clearer and richer
 * as the camera approaches or zooms into the diorama.
 */
export class TroyBattleSpatialAudio {
  private readonly clashPoints: readonly ClashPointSpec[];
  private ctx: AudioContext | null = null;
  private muffleFilter: BiquadFilterNode | null = null;
  private masterGain: GainNode | null = null;
  private bedSource: AudioBufferSourceNode | null = null;
  private bedPanner: StereoPannerNode | null = null;
  private bedGain: GainNode | null = null;

  private noiseTransientBuffer: AudioBuffer | null = null;
  private thudNoiseBuffer: AudioBuffer | null = null;

  private enabled = true;
  private masterVolume = DEFAULT_AUDIO_VOLUME;
  private disposed = false;
  private prevElapsedSec = 0;
  private lastClashSoundTime = -1;
  private nextFootstepElapsed = 0.12;
  private stepCounter = 0;
  private lastProximityState: TroyAudioProximityState = 'silent';

  constructor() {
    this.clashPoints = generateBattlefieldCombatants().clashPoints;
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled && this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
      this.lastProximityState = 'muted';
    }
  }

  public setVolume(volume: number): void {
    this.masterVolume = clampAudioVolume(volume);
    if (this.masterGain && this.ctx && (!this.enabled || this.masterVolume <= 0.0005)) {
      this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03);
    }
  }

  public getProximityState(): TroyAudioProximityState {
    return this.lastProximityState;
  }

  /**
   * Lazily initializes the persistent diorama audio bus and pre-baked noise buffers
   * once a shared unlocked AudioContext is available.
   */
  private attachContext(ctx: AudioContext): boolean {
    if (this.disposed) return false;
    if (this.ctx === ctx && this.masterGain && this.muffleFilter) {
      return true;
    }

    this.detachNodes();
    this.ctx = ctx;

    const muffleFilter = ctx.createBiquadFilter();
    muffleFilter.type = 'lowpass';
    muffleFilter.frequency.setValueAtTime(TROY_AUDIO_CONFIG.minMuffleHz, ctx.currentTime);
    muffleFilter.Q.setValueAtTime(0.72, ctx.currentTime);

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0, ctx.currentTime);

    muffleFilter.connect(masterGain);
    masterGain.connect(ctx.destination);

    this.muffleFilter = muffleFilter;
    this.masterGain = masterGain;

    // Pre-bake reusable short buffers once (zero per-event AudioBuffer allocation)
    this.noiseTransientBuffer = this.bakeMetallicScrapeBuffer(ctx);
    this.thudNoiseBuffer = this.bakeSandThudBuffer(ctx);

    // Subtle looping muffled battlefield trampling & distant murmur bed
    const bedBuffer = this.bakeBattleBedBuffer(ctx);
    const bedSource = ctx.createBufferSource();
    bedSource.buffer = bedBuffer;
    bedSource.loop = true;

    const bedPanner = ctx.createStereoPanner();
    bedPanner.pan.setValueAtTime(0, ctx.currentTime);

    const bedGain = ctx.createGain();
    bedGain.gain.setValueAtTime(0.28, ctx.currentTime);

    bedSource.connect(bedPanner);
    bedPanner.connect(bedGain);
    bedGain.connect(muffleFilter);
    bedSource.start(ctx.currentTime);

    this.bedSource = bedSource;
    this.bedPanner = bedPanner;
    this.bedGain = bedGain;

    return true;
  }

  private bakeMetallicScrapeBuffer(ctx: AudioContext): AudioBuffer {
    const duration = 0.065;
    const len = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let seed = 0x4a2f19b3;
    for (let i = 0; i < len; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const white = (seed / 4294967296) * 2 - 1;
      const t = i / len;
      const env = Math.pow(1 - t, 2.6);
      data[i] = white * env;
    }
    return buf;
  }

  private bakeSandThudBuffer(ctx: AudioContext): AudioBuffer {
    const duration = 0.095;
    const len = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let seed = 0x73b91c45;
    let brown = 0;
    for (let i = 0; i < len; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const white = (seed / 4294967296) * 2 - 1;
      brown = brown * 0.86 + white * 0.14;
      const t = i / len;
      // Soft blunt heel-plant attack on sand + fast muted decay
      const env = Math.sin(Math.min(1, t * 5) * Math.PI * 0.5) * Math.pow(1 - t, 2.2);
      data[i] = brown * env * 2.4;
    }
    return buf;
  }

  /**
   * Bakes a seamless 3-second soft, deeply muffled miniature battlefield bed:
   * distant sand scuffing, soft rhythmic marching rumble, and subtle armor rustle.
   */
  private bakeBattleBedBuffer(ctx: AudioContext): AudioBuffer {
    const duration = 3.0;
    const len = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);

    let seed = 0x91e10da5;
    let lp1 = 0;
    let lp2 = 0;
    for (let i = 0; i < len; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const white = (seed / 4294967296) * 2 - 1;
      lp1 = lp1 * 0.94 + white * 0.06;
      lp2 = lp2 * 0.985 + lp1 * 0.015;

      const phase = (i / len) * Math.PI * 2;
      // Gentle rhythmic marching swells (loop-seamless integer harmonics)
      const marchPulse =
        0.65 +
        0.22 * Math.sin(phase * 7) +
        0.13 * Math.sin(phase * 11 + 1.2) +
        0.10 * Math.cos(phase * 5 - 0.6);

      data[i] = (lp2 * 2.1 + lp1 * 0.35) * marchPulse * 0.38;
    }
    return buf;
  }

  /**
   * Advances spatial attenuation, lowpass muffling, 3D stereo panning, and procedural
   * miniature sword clashes + footsteps synced with the diorama battle animation.
   */
  public update(
    ctx: AudioContext | null,
    cameraPos: Vec3Tuple,
    cameraRight: Vec3Tuple,
    elapsedSec: number,
  ): DioramaSpatialAudioParams {
    const params = computeDioramaSpatialAudioParams(cameraPos, cameraRight, this.enabled);
    this.lastProximityState = params.state;

    const prevSec = this.prevElapsedSec;
    this.prevElapsedSec = elapsedSec;

    if (this.disposed || !ctx || ctx.state !== 'running') {
      return params;
    }

    if (!this.attachContext(ctx) || !this.masterGain || !this.muffleFilter) {
      return params;
    }

    const now = ctx.currentTime;
    // Keep overall diorama mix intimate, cozy, and tastefully muffled even up close
    const volGain = computePerceptualAudioGain(this.masterVolume, this.enabled);
    const targetGain = params.masterGain * 0.44 * volGain;
    this.masterGain.gain.setTargetAtTime(targetGain, now, 0.08);
    this.muffleFilter.frequency.setTargetAtTime(params.muffleCutoffHz, now, 0.08);
    if (this.bedPanner) {
      this.bedPanner.pan.setTargetAtTime(params.centerPan, now, 0.08);
    }

    // Do not schedule individual synth events when camera is out of earshot or muted
    if (params.masterGain < 0.018 || volGain <= 0.0005) {
      return params;
    }

    // 1. Trigger 3D spatialized miniature sword & bronze shield clashes synced to duel peaks
    const clashEvents = detectDuelClashCrossings(this.clashPoints, prevSec, elapsedSec);
    let firedClashes = 0;
    for (let i = 0; i < clashEvents.length && firedClashes < 2; i++) {
      if (elapsedSec - this.lastClashSoundTime < 0.14) break;
      const ev = clashEvents[i];
      const pan = computeSpatialStereoPan(
        { x: ev.worldX, y: ev.worldY, z: ev.worldZ },
        cameraPos,
        cameraRight,
      );
      this.playSwordClash(ctx, now + firedClashes * 0.035, pan, ev.isHeroDuel, ev.intensity);
      this.lastClashSoundTime = elapsedSec;
      firedClashes++;
    }

    // 2. Trigger muffled miniature footsteps, marching thuds & chariot hooves on sand
    if (elapsedSec >= this.nextFootstepElapsed) {
      this.stepCounter++;
      const s = this.stepCounter;
      // Deterministic scatter across Trojan (-X) & Achaean (+X) ranks inside the diorama
      const localX = -0.58 + (((s * 43) % 100) / 100) * 1.18;
      const localZ = -0.55 + (((s * 67) % 100) / 100) * 1.25;
      _footstepSourcePos.x = TROY_DIORAMA_PLACEMENT.centerX + localX;
      _footstepSourcePos.y = TROY_DIORAMA_PLACEMENT.baseHeight + 0.06;
      _footstepSourcePos.z = TROY_DIORAMA_PLACEMENT.centerZ + localZ;

      const stepPan = computeSpatialStereoPan(_footstepSourcePos, cameraPos, cameraRight);
      const isChariotHoof = s % 5 === 0;
      this.playFootstepThud(ctx, now, stepPan, isChariotHoof);

      // Organic rhythmic miniature pacing (0.12s..0.24s)
      const jitter = (((s * 29) % 13) / 12) * 0.12;
      this.nextFootstepElapsed = elapsedSec + 0.12 + jitter;
    }

    return params;
  }

  /**
   * Synthesizes a delicate, muffled miniature bronze/steel sword clash panned to the duel's 3D spot.
   */
  private playSwordClash(
    ctx: AudioContext,
    startTime: number,
    pan: number,
    isHeroDuel: boolean,
    intensity: number,
  ): void {
    if (!this.muffleFilter || !this.noiseTransientBuffer) return;

    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(pan, startTime);
    panner.connect(this.muffleFilter);

    // Subtle pitch variety across miniature blades (hero duel rings slightly fuller/deeper)
    const pitchJitter = 0.90 + (((this.stepCounter * 53 + Math.round(startTime * 100)) % 23) / 22) * 0.24;
    const baseFreq = (isHeroDuel ? 1380 : 1780) * pitchJitter;
    const decay = isHeroDuel ? 0.15 : 0.105;

    // Partial 1: Fundamental bronze ring
    const osc1 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(baseFreq, startTime);
    osc1.frequency.exponentialRampToValueAtTime(baseFreq * 0.94, startTime + decay);

    // Partial 2: Inharmonic metallic shimmer overtone (ratio ~1.48)
    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(baseFreq * 1.48, startTime);
    osc2.frequency.exponentialRampToValueAtTime(baseFreq * 1.41, startTime + decay * 0.85);

    const ringGain = ctx.createGain();
    const peakGain = (isHeroDuel ? 0.088 : 0.062) * intensity;
    ringGain.gain.setValueAtTime(0.0001, startTime);
    ringGain.gain.linearRampToValueAtTime(peakGain, startTime + 0.004);
    ringGain.gain.exponentialRampToValueAtTime(0.0001, startTime + decay);

    osc1.connect(ringGain);
    osc2.connect(ringGain);
    ringGain.connect(panner);

    osc1.start(startTime);
    osc2.start(startTime);
    osc1.stop(startTime + decay + 0.015);
    osc2.stop(startTime + decay + 0.015);

    // Crisp metallic blade-edge transient burst
    const scrape = ctx.createBufferSource();
    scrape.buffer = this.noiseTransientBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(baseFreq * 1.65, startTime);
    bp.Q.setValueAtTime(3.6, startTime);

    const scrapeGain = ctx.createGain();
    scrapeGain.gain.setValueAtTime(0.0001, startTime);
    scrapeGain.gain.linearRampToValueAtTime(0.095 * intensity, startTime + 0.003);
    scrapeGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.055);

    scrape.connect(bp);
    bp.connect(scrapeGain);
    scrapeGain.connect(panner);
    scrape.start(startTime);
    scrape.stop(startTime + 0.065);
  }

  /**
   * Synthesizes a soft, muffled miniature footstep or chariot hoof thud on sand inside the diorama.
   */
  private playFootstepThud(
    ctx: AudioContext,
    startTime: number,
    pan: number,
    isChariotHoof: boolean,
  ): void {
    if (!this.muffleFilter || !this.thudNoiseBuffer) return;

    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(pan, startTime);
    panner.connect(this.muffleFilter);

    // Filtered sand-tread thud burst
    const src = ctx.createBufferSource();
    src.buffer = this.thudNoiseBuffer;
    const rate = 0.82 + ((this.stepCounter * 31) % 19) * 0.025;
    src.playbackRate.setValueAtTime(rate, startTime);

    const stepLp = ctx.createBiquadFilter();
    stepLp.type = 'lowpass';
    stepLp.frequency.setValueAtTime(isChariotHoof ? 420 : 340, startTime);

    const thudGain = ctx.createGain();
    thudGain.gain.setValueAtTime(0.0001, startTime);
    thudGain.gain.linearRampToValueAtTime(isChariotHoof ? 0.14 : 0.095, startTime + 0.008);
    thudGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.088);

    src.connect(stepLp);
    stepLp.connect(thudGain);
    thudGain.connect(panner);
    src.start(startTime);
    src.stop(startTime + 0.095);

    // Subtle low muffled tabletop body thump (wood/sand resonance)
    const bodyOsc = ctx.createOscillator();
    bodyOsc.type = 'triangle';
    const startHz = isChariotHoof ? 128 : 96;
    bodyOsc.frequency.setValueAtTime(startHz, startTime);
    bodyOsc.frequency.exponentialRampToValueAtTime(44, startTime + 0.052);

    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.0001, startTime);
    bodyGain.gain.linearRampToValueAtTime(isChariotHoof ? 0.082 : 0.052, startTime + 0.006);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.056);

    bodyOsc.connect(bodyGain);
    bodyGain.connect(panner);
    bodyOsc.start(startTime);
    bodyOsc.stop(startTime + 0.062);
  }

  private detachNodes(): void {
    if (this.bedSource) {
      try {
        this.bedSource.stop();
      } catch {
        // Ignore already stopped source
      }
      this.bedSource.disconnect();
      this.bedSource = null;
    }
    this.bedPanner?.disconnect();
    this.bedPanner = null;
    this.bedGain?.disconnect();
    this.bedGain = null;
    this.muffleFilter?.disconnect();
    this.muffleFilter = null;
    this.masterGain?.disconnect();
    this.masterGain = null;
  }

  public dispose(): void {
    this.disposed = true;
    this.detachNodes();
    this.ctx = null;
  }
}
