export type PageTurnDirection = -1 | 1;

export interface PageRustleOptions {
  /** Whether the front or back hardcover is moving instead of an inner paper leaf. */
  isCover?: boolean;
  /** +1 when turning forward (right -> left), -1 when turning backward (left -> right). */
  direction?: PageTurnDirection;
  /** Number of leaves turning at once (multi-page jump produces a gentle staggered cascade). */
  pageCount?: number;
  /** Deterministic variation index so consecutive page turns sound organic rather than robotic. */
  variationIndex?: number;
}

export interface PageRustleVoiceProfile {
  /** Start delay relative to trigger time (seconds). */
  delaySec: number;
  /** Total duration of this leaf's muffled paper rustle (seconds). */
  durationSec: number;
  /** Bandpass center frequency at start of the page lift (Hz). */
  bandpassStartHz: number;
  /** Bandpass center frequency as the page arcs and settles (Hz). */
  bandpassEndHz: number;
  /** Bandpass resonance Q factor. */
  bandpassQ: number;
  /** Warm muffling low-pass filter cutoff keeping the rustle soft and never harsh (Hz). */
  lowpassCutoffHz: number;
  /** Soft peak gain for this leaf's rustle layer. */
  peakGain: number;
  /** Stereo pan start (-1 left .. +1 right). */
  panStart: number;
  /** Stereo pan end (-1 left .. +1 right). */
  panEnd: number;
  /** Buffer pool slot index for subtle organic timbre variation. */
  bufferSlot: number;
  /** Subtle playback rate jitter for natural per-turn pitch/fiber variation. */
  playbackRate: number;
  /** Soft low-frequency settle pat gain (gentle cushioned paper landing / linen board thump). */
  settleGain: number;
  /** Settle pat start frequency (Hz). */
  settleStartHz: number;
  /** Settle pat end frequency (Hz). */
  settleEndHz: number;
  /** Settle pat onset ratio within durationSec. */
  settleAtRatio: number;
}

export interface PageRustleSchedule {
  isCover: boolean;
  direction: PageTurnDirection;
  voices: PageRustleVoiceProfile[];
}

export const DEFAULT_AUDIO_VOLUME = 0.75;

/**
 * Clamps normalized master audio volume safely into [0, 1].
 */
export function clampAudioVolume(volume: number): number {
  if (!Number.isFinite(volume)) return DEFAULT_AUDIO_VOLUME;
  return Math.max(0, Math.min(1, volume));
}

/**
 * Maps a linear UI slider position [0..1] to a smooth perceptual loudness multiplier [0..1]
 * so quiet listening levels remain finely controllable instead of dropping off abruptly near 0%.
 */
export function computePerceptualAudioGain(volume: number, enabled: boolean = true): number {
  if (!enabled) return 0;
  const v = clampAudioVolume(volume);
  if (v <= 0.0005) return 0;
  return Math.pow(v, 1.65);
}

export const PAPER_RUSTLE_LIMITS = {
  maxPaperDurationSec: 0.27,
  minPaperDurationSec: 0.17,
  maxCoverDurationSec: 0.34,
  maxPaperLowpassHz: 2350,
  maxCoverLowpassHz: 1480,
  maxCascadeVoices: 3,
} as const;

export interface PageTurnAudioTrigger {
  isCover: boolean;
  direction: PageTurnDirection;
  pageCount: number;
}

/**
 * Resolves whether a spread transition in BookScene is a real page turn that should
 * play the muffled paper-rustling sound, and derives its directional/cover parameters.
 * Returns null when playAudio is false or the clamped spread did not change.
 */
export function resolvePageTurnAudioTrigger(
  prevSpread: number,
  targetSpread: number,
  leafCount: number,
  playAudio: boolean = true,
): PageTurnAudioTrigger | null {
  if (!playAudio || leafCount <= 0) return null;
  const clamped = Math.max(0, Math.min(leafCount, Math.round(targetSpread)));
  if (clamped === prevSpread) return null;

  const direction: PageTurnDirection = clamped > prevSpread ? 1 : -1;
  const pageCount = Math.abs(clamped - prevSpread);
  const isCover =
    clamped === 0 || prevSpread === 0 || clamped === leafCount || prevSpread === leafCount;

  return { isCover, direction, pageCount };
}

/**
 * Computes a short, warm, muffled acoustic schedule for turning 1 or more journal pages
 * (or opening/closing the velvet hardcover).
 */
export function computePageRustleSchedule(options: PageRustleOptions = {}): PageRustleSchedule {
  const isCover = Boolean(options.isCover);
  const direction: PageTurnDirection = options.direction === -1 ? -1 : 1;
  const rawCount = Math.max(1, Math.round(options.pageCount ?? 1));
  const voiceCount = isCover
    ? 1
    : Math.min(PAPER_RUSTLE_LIMITS.maxCascadeVoices, rawCount);
  const baseVariation = Math.abs(Math.floor(options.variationIndex ?? 0));

  const voices: PageRustleVoiceProfile[] = [];
  for (let i = 0; i < voiceCount; i++) {
    const slot = (baseVariation + i) % 4;
    // Deterministic subtle organic variation in [-1..+1] across consecutive turns
    const jitter = ((slot * 1.37) % 2) - 1;
    const cascadeDecay = Math.pow(0.76, i);
    const delaySec = i * 0.068;

    const durationSec = isCover
      ? 0.29 + jitter * 0.02
      : 0.21 + jitter * 0.02 - i * 0.012;

    const bandpassStartHz = isCover
      ? 420 + jitter * 32
      : 1120 + jitter * 110;

    const bandpassEndHz = isCover
      ? 210 + jitter * 18
      : 560 + jitter * 60;

    const lowpassCutoffHz = isCover
      ? 1180 + jitter * 85
      : 1860 + jitter * 135;

    // Right-to-left sweep on forward turn (+1), left-to-right on backward turn (-1)
    const panSpan = isCover ? 0.18 : 0.26;
    const panStart = direction * panSpan;
    const panEnd = -direction * panSpan;

    voices.push({
      delaySec,
      durationSec,
      bandpassStartHz,
      bandpassEndHz,
      bandpassQ: isCover ? 0.8 : 0.88,
      lowpassCutoffHz,
      peakGain: (isCover ? 0.64 : 0.56) * cascadeDecay,
      panStart,
      panEnd,
      bufferSlot: slot,
      playbackRate: 1 + jitter * 0.065,
      settleGain: (isCover ? 0.16 : 0.075) * cascadeDecay,
      settleStartHz: isCover ? 112 : 168,
      settleEndHz: isCover ? 46 : 72,
      settleAtRatio: isCover ? 0.56 : 0.66,
    });
  }

  return {
    isCover,
    direction,
    voices,
  };
}

/**
 * Synthesizes a short, click-free, muffled organic paper-rustling PCM waveform:
 *  - Stage 1 (0..22%): soft fingertip paper-lift fiber friction
 *  - Stage 2 (16..78%): warm curved-leaf air rustle with subtle cellulose micro-creak ripples
 *  - Stage 3 (70..100%): gentle cushioned page-settle tail
 * Guaranteed zero DC offset, bounded within [-1, 1], and smoothly faded at both ends.
 */
export function generateMuffledPaperRustleSamples(
  sampleRate: number,
  durationSec: number,
  isCover: boolean,
  seed: number = 1,
): Float32Array {
  const safeRate = Math.max(8000, Math.floor(sampleRate));
  const safeDuration = Math.max(0.08, Math.min(0.6, durationSec));
  const sampleCount = Math.max(64, Math.floor(safeRate * safeDuration));
  const out = new Float32Array(sampleCount);

  // Deterministic LCG PRNG for reproducible, zero-allocation organic paper texture
  let state = ((Math.abs(Math.floor(seed * 7919)) + 1337) >>> 0) || 1337;
  const nextRand = (): number => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return (state / 0xffffffff) * 2 - 1;
  };

  // Multi-pole pink/brown smoothing filters for warm, muted cellulose grain (never harsh white hiss)
  let p0 = 0;
  let p1 = 0;
  let p2 = 0;
  let lp = 0;
  const lpAlpha = isCover ? 0.14 : 0.24;

  // Organic micro-crinkle modulation frequencies (gives realistic paper-bend character)
  const crinkleFreqA = isCover ? 14 : 26 + (seed % 3) * 5;
  const crinkleFreqB = isCover ? 23 : 47 + (seed % 4) * 7;

  let sum = 0;
  for (let i = 0; i < sampleCount; i++) {
    const t = i / (sampleCount - 1);
    const white = nextRand();

    // Paul Kellet pink-noise approximation for warm paper-fiber spectrum
    p0 = 0.996 * p0 + white * 0.032;
    p1 = 0.982 * p1 + white * 0.044;
    p2 = 0.935 * p2 + white * 0.068;
    const rawPink = p0 + p1 + p2 + white * (isCover ? 0.04 : 0.08);

    // One-pole warm muffling low-pass pre-shaping
    lp += lpAlpha * (rawPink - lp);

    // Three overlapping organic paper-turn envelope phases:
    // 1. Soft edge lift (peaks early around t = 0.14)
    const liftEnv = Math.exp(-Math.pow((t - 0.14) / 0.095, 2)) * (isCover ? 0.42 : 0.58);
    // 2. Main muffled arc swoosh (peaks around t = 0.46)
    const arcEnv = Math.exp(-Math.pow((t - 0.46) / 0.22, 2)) * 1.0;
    // 3. Soft page settle brush (gentle tail around t = 0.80)
    const settleEnv = Math.exp(-Math.pow((t - 0.80) / 0.11, 2)) * (isCover ? 0.55 : 0.34);

    // Subtle organic paper flex micro-modulation during the arc
    const crinkle =
      0.86 +
      0.10 * Math.sin(t * Math.PI * 2 * crinkleFreqA + seed * 1.1) +
      0.04 * Math.cos(t * Math.PI * 2 * crinkleFreqB + seed * 2.3);

    const fadeIn = t < 0.06 ? 0.5 - 0.5 * Math.cos((t / 0.06) * Math.PI) : 1;
    const fadeOut = t > 0.88 ? 0.5 + 0.5 * Math.cos(((t - 0.88) / 0.12) * Math.PI) : 1;
    const win = fadeIn * fadeOut;
    const sample = lp * (liftEnv + arcEnv + settleEnv) * crinkle * win;
    out[i] = sample;
    sum += sample;
  }

  // Exact window-weighted DC removal: preserves strictly zero start/end edges AND exact zero mean
  let winSum = 0;
  for (let i = 0; i < sampleCount; i++) {
    const t = i / (sampleCount - 1);
    const fadeIn = t < 0.06 ? 0.5 - 0.5 * Math.cos((t / 0.06) * Math.PI) : 1;
    const fadeOut = t > 0.88 ? 0.5 + 0.5 * Math.cos(((t - 0.88) / 0.12) * Math.PI) : 1;
    winSum += fadeIn * fadeOut;
  }
  const dcWeighted = winSum > 1e-6 ? sum / winSum : 0;

  let peak = 0;
  for (let i = 0; i < sampleCount; i++) {
    const t = i / (sampleCount - 1);
    const fadeIn = t < 0.06 ? 0.5 - 0.5 * Math.cos((t / 0.06) * Math.PI) : 1;
    const fadeOut = t > 0.88 ? 0.5 + 0.5 * Math.cos(((t - 0.88) / 0.12) * Math.PI) : 1;
    const balanced = out[i] - dcWeighted * fadeIn * fadeOut;
    out[i] = balanced;
    const abs = Math.abs(balanced);
    if (abs > peak) peak = abs;
  }

  const targetPeak = isCover ? 0.68 : 0.65;
  if (peak > 1e-6) {
    const scale = targetPeak / peak;
    for (let i = 0; i < sampleCount; i++) {
      out[i] *= scale;
    }
  }

  return out;
}
