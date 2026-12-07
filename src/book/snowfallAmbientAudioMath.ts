import { clampAudioVolume, computePerceptualAudioGain } from './paperAudioMath';

export type SnowfallAmbientState = 'active' | 'silent';

export const SNOWFALL_AMBIENT_CONFIG = {
  fadeInTimeSec: 1.15,
  fadeOutTimeSec: 0.85,
  baseMasterLevel: 0.44,
  windBufferDurationSec: 4.0,
  crunchBufferDurationSec: 0.34,
  minActiveGainForCrunches: 0.035,
} as const;

export interface SnowfallAmbientTargetInput {
  snowGlobeOpen: boolean;
  snowfallEnabled: boolean;
  audioEnabled: boolean;
  masterVolume: number;
}

export interface SnowfallAmbientTarget {
  active: boolean;
  state: SnowfallAmbientState;
  targetGain: number;
}

export interface WindModulationFrame {
  gustEnvelope: number;
  breezeCutoffHz: number;
  breezeGain: number;
  howlFreqHz: number;
  howlQ: number;
  howlGain: number;
  pan: number;
}

export interface SnowCrunchVoiceParams {
  variantIndex: 0 | 1 | 2;
  playbackRate: number;
  pan: number;
  gain: number;
  bandHz: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function nextLcg(state: number): number {
  return (Math.imul(state, 1664525) + 1013904223) >>> 0;
}

/**
 * Evaluates whether the winter snowfall ambient soundscape should be fading in or out,
 * and computes the perceptual target gain respecting master audio mute and volume.
 */
export function evaluateSnowfallAmbientTarget(
  input: SnowfallAmbientTargetInput,
): SnowfallAmbientTarget {
  const vol = clampAudioVolume(input.masterVolume);
  const perceptualGain = computePerceptualAudioGain(vol, input.audioEnabled);
  const active =
    input.snowGlobeOpen &&
    input.snowfallEnabled &&
    input.audioEnabled &&
    perceptualGain > 0.0005;

  return {
    active,
    state: active ? 'active' : 'silent',
    targetGain: active ? SNOWFALL_AMBIENT_CONFIG.baseMasterLevel * perceptualGain : 0,
  };
}

/**
 * Smoothly eases the current ambient gain toward the target gain using separate
 * exponential fade-in and fade-out time constants so snowfall audio glides in and out.
 */
export function stepSnowfallAmbientGain(
  currentGain: number,
  targetGain: number,
  dt: number,
): number {
  const safeCurrent = Number.isFinite(currentGain) ? Math.max(0, currentGain) : 0;
  const safeTarget = Number.isFinite(targetGain) ? Math.max(0, targetGain) : 0;
  const safeDt = Number.isFinite(dt) ? clamp(dt, 0, 0.25) : 0;
  if (safeDt <= 0) return safeCurrent;

  const tau =
    safeTarget >= safeCurrent
      ? SNOWFALL_AMBIENT_CONFIG.fadeInTimeSec * 0.42
      : SNOWFALL_AMBIENT_CONFIG.fadeOutTimeSec * 0.38;
  const alpha = 1 - Math.exp(-safeDt / Math.max(0.05, tau));
  const next = safeCurrent + (safeTarget - safeCurrent) * alpha;

  if (safeTarget === 0 && next < 0.0006) {
    return 0;
  }
  if (Math.abs(safeTarget - next) < 0.0004) {
    return safeTarget;
  }
  return next;
}

/**
 * Computes smoothly evolving howling winter wind modulation parameters using
 * non-harmonic slow oscillators so gusts swell, whistle softly, and subside organically.
 */
export function evaluateWindModulation(elapsedSec: number): WindModulationFrame {
  const t = Number.isFinite(elapsedSec) ? Math.max(0, elapsedSec) : 0;
  const gustA = 0.5 + 0.5 * Math.sin(t * 0.23 + 0.4);
  const gustB = 0.5 + 0.5 * Math.sin(t * 0.41 + 1.9);
  const gustC = 0.5 + 0.5 * Math.cos(t * 0.13 - 0.7);
  const gustEnvelope = clamp(0.18 + 0.52 * gustA * gustB + 0.30 * gustC, 0, 1);

  const breezeCutoffHz = 310 + gustEnvelope * 255;
  const breezeGain = 0.46 + gustEnvelope * 0.36;

  const whistleDrift = Math.sin(t * 0.67 + 0.3) * 38;
  const howlFreqHz = clamp(275 + gustEnvelope * 355 + whistleDrift, 235, 690);
  const howlQ = 4.4 + gustEnvelope * 3.8;
  const howlGain = 0.07 + Math.pow(gustEnvelope, 1.65) * 0.40;
  const pan = clamp(Math.sin(t * 0.17 + 0.6) * 0.34, -0.4, 0.4);

  return {
    gustEnvelope,
    breezeCutoffHz,
    breezeGain,
    howlFreqHz,
    howlQ,
    howlGain,
    pan,
  };
}

/**
 * Deterministic organic interval (seconds) between ambient crisp snow-crunch sounds.
 * Pairs an occasional gentle 2-step powder crunch with unhurried winter pauses.
 */
export function computeNextSnowCrunchDelay(stepIndex: number): number {
  const idx = Math.max(0, Math.floor(stepIndex));
  const hash = ((idx * 37 + 11) % 19) / 18;
  if (idx % 3 === 1) {
    // Soft second crunch of a calm snowy stride
    return 0.62 + hash * 0.34;
  }
  return 2.15 + hash * 2.35;
}

/**
 * Deterministic voice variation for each ambient snow-crunch event so consecutive
 * crunches sound natural, crisp, and softly spatialized left-to-right.
 */
export function computeSnowCrunchVoiceParams(stepIndex: number): SnowCrunchVoiceParams {
  const idx = Math.max(0, Math.floor(stepIndex));
  const variantIndex = (idx % 3) as 0 | 1 | 2;
  const h1 = ((idx * 29 + 7) % 23) / 22;
  const h2 = ((idx * 53 + 13) % 17) / 16;
  const h3 = ((idx * 19 + 5) % 13) / 12;

  return {
    variantIndex,
    playbackRate: 0.86 + h1 * 0.28,
    pan: -0.44 + h2 * 0.88,
    gain: 0.22 + h3 * 0.14,
    bandHz: 1180 + h1 * 640,
  };
}

/**
 * Synthesizes a seamless looping pink/brown-weighted winter air noise buffer.
 * Crossfades the wrap region so looping produces zero audible clicks or seams.
 */
export function generateWinterWindNoiseSamples(
  sampleRate: number,
  durationSec: number = SNOWFALL_AMBIENT_CONFIG.windBufferDurationSec,
  seed = 0x51a7c3d9,
): Float32Array {
  const sr = Math.max(8000, Math.floor(sampleRate));
  const len = Math.max(64, Math.floor(sr * Math.max(0.5, durationSec)));
  const fadeLen = Math.min(Math.floor(len * 0.08), Math.floor(sr * 0.18));
  const raw = new Float32Array(len + fadeLen);

  let s = seed >>> 0;
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let brown = 0;

  for (let i = 0; i < raw.length; i++) {
    s = nextLcg(s);
    const white = (s / 4294967296) * 2 - 1;
    // Soft Paul Kellet pink-noise approximation + warm brown low-end weight
    b0 = 0.99765 * b0 + white * 0.099046;
    b1 = 0.96300 * b1 + white * 0.2965164;
    b2 = 0.57000 * b2 + white * 1.0526913;
    const pink = (b0 + b1 + b2 + white * 0.1848) * 0.16;
    brown = brown * 0.972 + white * 0.028;
    raw[i] = clamp(pink * 0.65 + brown * 1.35, -0.95, 0.95);
  }

  const out = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    out[i] = raw[i];
  }

  // Equal-power seamless loop crossfade between tail overflow and head
  for (let i = 0; i < fadeLen; i++) {
    const u = i / Math.max(1, fadeLen);
    const fadeIn = Math.sin(u * Math.PI * 0.5);
    const fadeOut = Math.cos(u * Math.PI * 0.5);
    out[i] = out[i] * fadeIn + raw[len + i] * fadeOut;
  }

  return out;
}

/**
 * Synthesizes a crisp, powdery snow-crunch PCM buffer:
 * combines micro-crystalline snow-grain snaps (high-density impulses with brief
 * resonant decay) over a soft two-phase heel-press + toe-pack compression envelope.
 */
export function generateSnowCrunchSamples(
  sampleRate: number,
  durationSec: number = SNOWFALL_AMBIENT_CONFIG.crunchBufferDurationSec,
  seed = 0x2c8f41b7,
): Float32Array {
  const sr = Math.max(8000, Math.floor(sampleRate));
  const len = Math.max(64, Math.floor(sr * Math.max(0.12, durationSec)));
  const out = new Float32Array(len);

  let s = seed >>> 0;
  let hpPrev = 0;
  let lp = 0;
  let grainRes = 0;
  let grainVel = 0;

  for (let i = 0; i < len; i++) {
    const t = i / len;

    // Two-phase snow compression contour: initial powdery press + tighter crystal pack
    const phaseA = Math.exp(-Math.pow((t - 0.22) / 0.15, 2));
    const phaseB = Math.exp(-Math.pow((t - 0.56) / 0.21, 2)) * 0.84;
    const edgeFade = Math.sin(Math.min(1, t * 14) * Math.PI * 0.5) * Math.pow(clamp(1 - t, 0, 1), 0.72);
    const macroEnv = (phaseA + phaseB) * edgeFade;

    s = nextLcg(s);
    const white = (s / 4294967296) * 2 - 1;

    // Sparse brittle ice-crystal fracture micro-grains
    s = nextLcg(s);
    const grainRoll = s / 4294967296;
    const grainDensity = 0.08 + macroEnv * 0.14;
    if (grainRoll < grainDensity) {
      s = nextLcg(s);
      const impulse = ((s / 4294967296) * 2 - 1) * (0.45 + 0.55 * macroEnv);
      grainVel += impulse * 0.65;
    }

    // Short damped crystalline grain resonator
    grainVel = grainVel * 0.68 - grainRes * 0.24;
    grainRes += grainVel;

    // Crisp dry-snow mid/high band + gentle cushioned low-frequency snow pack thump
    const hp = white - hpPrev * 0.76;
    hpPrev = white;
    lp = lp * 0.94 + white * 0.06;

    const dryCrunch = (hp * 0.42 + grainRes * 0.95) * macroEnv;
    const snowThump = lp * Math.exp(-Math.pow((t - 0.18) / 0.12, 2)) * 0.55;
    out[i] = clamp(dryCrunch + snowThump, -0.95, 0.95);
  }

  return out;
}
