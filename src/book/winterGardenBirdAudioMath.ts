import { clampAudioVolume, computePerceptualAudioGain } from './paperAudioMath';
import { computeSpatialStereoPan, type Vec3Tuple } from './troySpatialAudioMath';
import { WINDOW_BIRD_PLACEMENT, type WindowBirdSpeciesId } from './windowBirdMath';

export type WinterGardenBirdAudioState = 'active' | 'lullaby' | 'silent';

export const WINDOW_BIRD_AUDIO_STORAGE_KEY = 'diary-window-bird-audio-enabled-v1';
export const WINDOW_BIRD_LULLABY_STORAGE_KEY = 'diary-window-bird-lullaby-v1';

export const WINTER_GARDEN_BIRD_AUDIO_CONFIG = {
  fadeInTimeSec: 0.95,
  fadeOutTimeSec: 0.55,
  lullabyBirdFadeOutTimeSec: 2.15,
  lullabyFadeInTimeSec: 1.45,
  lullabyFadeOutTimeSec: 1.05,
  baseMasterLevel: 0.68,
  lullabyBaseLevel: 0.52,
  nightGardenBaseLevel: 0.36,
  livingMusicDuckFactor: 0.4,
  windowRightPresence: 1.35,
  winterGardenPresence: 1.22,
  roomAmbientPresence: 0.92,
  airBedDurationSec: 3.5,
  nightBedDurationSec: 4.5,
  minActiveGainForPhrases: 0.012,
} as const;

export const BIRD_CAGE_WORLD_POS: Vec3Tuple = {
  x: WINDOW_BIRD_PLACEMENT.x,
  y: WINDOW_BIRD_PLACEMENT.y + WINDOW_BIRD_PLACEMENT.perchLocalY,
  z: WINDOW_BIRD_PLACEMENT.z,
};

export interface WinterGardenBirdTargetInput {
  snowGlobeOpen: boolean;
  audioEnabled: boolean;
  birdSongEnabled: boolean;
  cageCovered?: boolean;
  lullabyEnabled?: boolean;
  masterVolume: number;
  pageAlive: boolean;
  cameraPreset: string;
  cameraPos: Vec3Tuple;
  cameraRight: Vec3Tuple;
}

export interface WinterGardenBirdTarget {
  active: boolean;
  lullabyActive: boolean;
  state: WinterGardenBirdAudioState;
  targetGain: number;
  lullabyTargetGain: number;
  nightGardenTargetGain: number;
  birdFadeOutTimeSec: number;
  pan: number;
  lowpassHz: number;
  airBedGain: number;
}

export interface BirdSyllableSpec {
  /** Start offset in seconds from phrase start. */
  offsetSec: number;
  /** Syllable duration in seconds. */
  durationSec: number;
  /** Initial fundamental frequency (Hz). */
  startHz: number;
  /** Mid-contour peak/pivot frequency (Hz). */
  peakHz: number;
  /** Final frequency (Hz). */
  endHz: number;
  /** Syrinx vibrato / warble modulation rate (Hz). */
  vibratoHz: number;
  /** Syrinx frequency modulation depth (Hz). */
  vibratoDepthHz: number;
  /** Relative 2nd harmonic warmth (0..0.35). */
  harmonicMix: number;
  /** Peak syllable amplitude (0..1). */
  gain: number;
  /** Soft attack ratio (0.08..0.35 of duration). */
  attackRatio: number;
}

export interface BirdSongPhraseSpec {
  species: WindowBirdSpeciesId;
  motifIndex: number;
  syllables: BirdSyllableSpec[];
  totalDurationSec: number;
  panJitter: number;
  reverbSend: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function nextLcg(state: number): number {
  return (Math.imul(state, 1664525) + 1013904223) >>> 0;
}

export function loadWindowBirdAudioEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(WINDOW_BIRD_AUDIO_STORAGE_KEY);
    if (raw === '0' || raw === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

export function saveWindowBirdAudioEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(WINDOW_BIRD_AUDIO_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage quota or sandbox restrictions
  }
}

export function loadWindowBirdLullabyEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.localStorage.getItem(WINDOW_BIRD_LULLABY_STORAGE_KEY);
    return raw === '1' || raw === 'true';
  } catch {
    return false;
  }
}

export function saveWindowBirdLullabyEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(WINDOW_BIRD_LULLABY_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage quota or sandbox restrictions
  }
}

/**
 * Evaluates target ambient birdsong level, evening lullaby + nocturnal winter garden soundscape levels,
 * gentle 3D stereo pan toward the window cage, and acoustic brightness across room views.
 * When `lullabyEnabled` is active, daytime birdsong gently fades out to silence while the soothing
 * evening lullaby music and nocturnal winter garden ambiance crossfade in.
 */
export function evaluateWinterGardenBirdTarget(
  input: WinterGardenBirdTargetInput,
): WinterGardenBirdTarget {
  const vol = clampAudioVolume(input.masterVolume);
  const perceptualGain = computePerceptualAudioGain(vol, input.audioEnabled);
  const lullabyRequested = Boolean(input.lullabyEnabled);
  const lullabyActive =
    !input.snowGlobeOpen &&
    input.audioEnabled &&
    lullabyRequested &&
    perceptualGain > 0.0005;

  const active =
    !input.snowGlobeOpen &&
    !input.cageCovered &&
    !lullabyRequested &&
    input.audioEnabled &&
    input.birdSongEnabled &&
    perceptualGain > 0.0005;

  const rawPan = computeSpatialStereoPan(BIRD_CAGE_WORLD_POS, input.cameraPos, input.cameraRight);
  const pan = clamp(rawPan * 0.62, -0.56, 0.56);

  let presence: number = WINTER_GARDEN_BIRD_AUDIO_CONFIG.roomAmbientPresence;
  let lowpassHz = 5600;
  let airBedGain = 0.024;

  if (input.cameraPreset === 'window-right' || input.cameraPreset === 'bird') {
    presence = WINTER_GARDEN_BIRD_AUDIO_CONFIG.windowRightPresence;
    lowpassHz = 8400;
    airBedGain = 0.036;
  } else if (input.cameraPreset === 'garden') {
    presence = WINTER_GARDEN_BIRD_AUDIO_CONFIG.winterGardenPresence;
    lowpassHz = 7000;
    airBedGain = 0.032;
  }

  const musicDuck = input.pageAlive ? WINTER_GARDEN_BIRD_AUDIO_CONFIG.livingMusicDuckFactor : 1;
  const targetGain = active
    ? WINTER_GARDEN_BIRD_AUDIO_CONFIG.baseMasterLevel * perceptualGain * presence * musicDuck
    : 0;

  const lullabyPresence =
    input.cameraPreset === 'bird' || input.cameraPreset === 'window-right' ? 1.12 : 0.94;
  const lullabyTargetGain = lullabyActive
    ? WINTER_GARDEN_BIRD_AUDIO_CONFIG.lullabyBaseLevel * perceptualGain * lullabyPresence * musicDuck
    : 0;
  const nightGardenTargetGain = lullabyActive
    ? WINTER_GARDEN_BIRD_AUDIO_CONFIG.nightGardenBaseLevel * perceptualGain * lullabyPresence
    : 0;

  const state: WinterGardenBirdAudioState = lullabyActive
    ? 'lullaby'
    : active
      ? 'active'
      : 'silent';

  return {
    active,
    lullabyActive,
    state,
    targetGain,
    lullabyTargetGain,
    nightGardenTargetGain,
    birdFadeOutTimeSec: lullabyRequested
      ? WINTER_GARDEN_BIRD_AUDIO_CONFIG.lullabyBirdFadeOutTimeSec
      : WINTER_GARDEN_BIRD_AUDIO_CONFIG.fadeOutTimeSec,
    pan,
    lowpassHz: lullabyActive ? Math.min(lowpassHz, 4800) : lowpassHz,
    airBedGain: active ? airBedGain : 0,
  };
}

/**
 * Smoothly ramps current ambient gain toward targetGain without audio clicks.
 * Accepts optional custom fade-in / fade-out time constants (used for gentle evening birdsong fade-out).
 */
export function stepWinterGardenBirdGain(
  currentGain: number,
  targetGain: number,
  dt: number,
  fadeInSec: number = WINTER_GARDEN_BIRD_AUDIO_CONFIG.fadeInTimeSec,
  fadeOutSec: number = WINTER_GARDEN_BIRD_AUDIO_CONFIG.fadeOutTimeSec,
): number {
  const safeCurrent = Number.isFinite(currentGain) ? Math.max(0, currentGain) : 0;
  const safeTarget = Number.isFinite(targetGain) ? Math.max(0, targetGain) : 0;
  const safeDt = Number.isFinite(dt) ? clamp(dt, 0, 0.25) : 0;
  if (safeDt <= 0) return safeCurrent;

  const tau =
    safeTarget >= safeCurrent
      ? Math.max(0.15, fadeInSec) * 0.36
      : Math.max(0.15, fadeOutSec) * 0.32;
  const alpha = 1 - Math.exp(-safeDt / Math.max(0.05, tau));
  const next = safeCurrent + (safeTarget - safeCurrent) * alpha;

  if (safeTarget === 0 && next < 0.0005) return 0;
  if (Math.abs(safeTarget - next) < 0.0003) return safeTarget;
  return next;
}

/**
 * Computes calm, organic pause duration (seconds) between ambient birdsong phrases
 * tailored to each species' natural temperament.
 */
export function computeNextBirdPhraseDelay(
  species: WindowBirdSpeciesId,
  phraseIndex: number,
): number {
  const idx = Math.max(0, Math.floor(phraseIndex));
  const h1 = ((idx * 37 + 13) % 23) / 22;
  const h2 = ((idx * 19 + 5) % 17) / 16;

  if (species === 'budgie') {
    // Cheerful budgerigar: slightly more conversational cadence with occasional quick answer chirp
    if (idx % 4 === 2) return 1.85 + h2 * 0.9;
    return 3.4 + h1 * 3.1;
  }
  if (species === 'cockatiel') {
    // Serene cockatiel: unhurried lyrical whistle phrases
    return 4.8 + h1 * 4.0;
  }
  // European robin: poetic winter garden cascading phrases with peaceful pauses
  if (idx % 5 === 3) return 2.6 + h2 * 1.1;
  return 4.4 + h1 * 3.8;
}

/**
 * Synthesizes an ornithologically distinct, species-matched phrase specification:
 * - robin: silvery, liquid high-register warbles & descending cascades (2.9–5.5 kHz)
 * - budgie: cheerful, bubbly mid-high parakeet chirps & fast FM chatter (1.9–4.1 kHz)
 * - cockatiel: warm, pure melodic whistles with inquisitive upward slides (1.4–3.0 kHz)
 */
export function buildBirdSongPhrase(
  species: WindowBirdSpeciesId,
  phraseIndex: number,
  isGreeting = false,
): BirdSongPhraseSpec {
  const idx = Math.max(0, Math.floor(phraseIndex));
  const motifIndex = isGreeting ? 0 : idx % 3;
  const pitchShift = 0.96 + (((idx * 29 + 7) % 19) / 18) * 0.09; // ±4.5% natural pitch variety
  const panJitter = (((idx * 41 + 3) % 17) / 16 - 0.5) * 0.14;

  const syllables: BirdSyllableSpec[] = [];

  if (species === 'robin') {
    // Silvery liquid cascading phrases of a European robin
    if (motifIndex === 0) {
      const notes: Array<[number, number, number, number, number, number]> = [
        // [offset, dur, startHz, peakHz, endHz, gain]
        [0.0, 0.14, 3450, 4420, 3980, 0.24],
        [0.16, 0.12, 4680, 5180, 4120, 0.28],
        [0.31, 0.16, 3950, 4620, 3260, 0.26],
        [0.51, 0.21, 3780, 4340, 2980, 0.22],
      ];
      for (const [offsetSec, durationSec, sHz, pHz, eHz, gain] of notes) {
        syllables.push({
          offsetSec,
          durationSec,
          startHz: sHz * pitchShift,
          peakHz: pHz * pitchShift,
          endHz: eHz * pitchShift,
          vibratoHz: 17,
          vibratoDepthHz: 95,
          harmonicMix: 0.06,
          gain,
          attackRatio: 0.16,
        });
      }
    } else if (motifIndex === 1) {
      const notes: Array<[number, number, number, number, number, number]> = [
        [0.0, 0.11, 3150, 3920, 3600, 0.22],
        [0.13, 0.18, 4120, 5260, 4450, 0.28],
        [0.34, 0.11, 4920, 4650, 3850, 0.25],
        [0.48, 0.13, 4240, 4680, 3540, 0.24],
        [0.64, 0.22, 3620, 3880, 2940, 0.20],
      ];
      for (const [offsetSec, durationSec, sHz, pHz, eHz, gain] of notes) {
        syllables.push({
          offsetSec,
          durationSec,
          startHz: sHz * pitchShift,
          peakHz: pHz * pitchShift,
          endHz: eHz * pitchShift,
          vibratoHz: 19,
          vibratoDepthHz: 115,
          harmonicMix: 0.05,
          gain,
          attackRatio: 0.15,
        });
      }
    } else {
      const notes: Array<[number, number, number, number, number, number]> = [
        [0.0, 0.19, 3600, 4880, 4100, 0.25],
        [0.24, 0.15, 4560, 5350, 3880, 0.27],
        [0.43, 0.24, 3940, 4220, 3040, 0.21],
      ];
      for (const [offsetSec, durationSec, sHz, pHz, eHz, gain] of notes) {
        syllables.push({
          offsetSec,
          durationSec,
          startHz: sHz * pitchShift,
          peakHz: pHz * pitchShift,
          endHz: eHz * pitchShift,
          vibratoHz: 15,
          vibratoDepthHz: 85,
          harmonicMix: 0.06,
          gain,
          attackRatio: 0.18,
        });
      }
    }
  } else if (species === 'budgie') {
    // Cheerful, bubbly parakeet warble-chirps & playful trilled chatter
    if (motifIndex === 0) {
      const notes: Array<[number, number, number, number, number, number, number]> = [
        // [offset, dur, startHz, peakHz, endHz, vibHz, gain]
        [0.0, 0.095, 2240, 3380, 2980, 32, 0.24],
        [0.12, 0.085, 2480, 3760, 3240, 34, 0.27],
        [0.24, 0.16, 2650, 3420, 2360, 30, 0.24],
        [0.43, 0.09, 2520, 3920, 3460, 36, 0.26],
      ];
      for (const [offsetSec, durationSec, sHz, pHz, eHz, vibratoHz, gain] of notes) {
        syllables.push({
          offsetSec,
          durationSec,
          startHz: sHz * pitchShift,
          peakHz: pHz * pitchShift,
          endHz: eHz * pitchShift,
          vibratoHz,
          vibratoDepthHz: 210,
          harmonicMix: 0.18,
          gain,
          attackRatio: 0.12,
        });
      }
    } else if (motifIndex === 1) {
      const notes: Array<[number, number, number, number, number, number, number]> = [
        [0.0, 0.08, 2360, 3540, 3120, 33, 0.23],
        [0.10, 0.08, 2540, 3820, 3340, 35, 0.25],
        [0.20, 0.13, 2860, 3420, 2280, 28, 0.24],
        [0.36, 0.09, 2400, 3680, 3240, 34, 0.25],
        [0.48, 0.14, 2980, 3960, 2680, 31, 0.22],
      ];
      for (const [offsetSec, durationSec, sHz, pHz, eHz, vibratoHz, gain] of notes) {
        syllables.push({
          offsetSec,
          durationSec,
          startHz: sHz * pitchShift,
          peakHz: pHz * pitchShift,
          endHz: eHz * pitchShift,
          vibratoHz,
          vibratoDepthHz: 230,
          harmonicMix: 0.20,
          gain,
          attackRatio: 0.11,
        });
      }
    } else {
      const notes: Array<[number, number, number, number, number, number, number]> = [
        [0.0, 0.12, 2120, 3260, 2640, 29, 0.24],
        [0.15, 0.085, 2720, 3980, 3520, 35, 0.26],
        [0.27, 0.085, 2820, 4050, 3460, 36, 0.26],
        [0.39, 0.15, 2560, 3320, 2180, 28, 0.21],
      ];
      for (const [offsetSec, durationSec, sHz, pHz, eHz, vibratoHz, gain] of notes) {
        syllables.push({
          offsetSec,
          durationSec,
          startHz: sHz * pitchShift,
          peakHz: pHz * pitchShift,
          endHz: eHz * pitchShift,
          vibratoHz,
          vibratoDepthHz: 215,
          harmonicMix: 0.19,
          gain,
          attackRatio: 0.12,
        });
      }
    }
  } else {
    // Cockatiel: pure, resonant, tuneful whistles with inquisitive slides & charming intervals
    if (motifIndex === 0) {
      // Classic inquisitive rising greeting whistle ("whee-oo! whee!")
      const notes: Array<[number, number, number, number, number, number]> = [
        [0.0, 0.24, 1680, 2320, 2680, 0.28],
        [0.29, 0.28, 2540, 2140, 1780, 0.26],
        [0.64, 0.21, 1860, 2480, 2760, 0.25],
      ];
      for (const [offsetSec, durationSec, sHz, pHz, eHz, gain] of notes) {
        syllables.push({
          offsetSec,
          durationSec,
          startHz: sHz * pitchShift,
          peakHz: pHz * pitchShift,
          endHz: eHz * pitchShift,
          vibratoHz: 5.8,
          vibratoDepthHz: 26,
          harmonicMix: 0.10,
          gain,
          attackRatio: 0.22,
        });
      }
    } else if (motifIndex === 1) {
      // Cheerful 4-note tuneful cockatiel melody (pentatonic whistle intervals)
      const notes: Array<[number, number, number, number, number, number]> = [
        [0.0, 0.18, 1760, 1980, 1960, 0.26],
        [0.21, 0.18, 2220, 2440, 2400, 0.27],
        [0.42, 0.16, 1960, 2020, 1980, 0.24],
        [0.62, 0.30, 2340, 2780, 2680, 0.28],
      ];
      for (const [offsetSec, durationSec, sHz, pHz, eHz, gain] of notes) {
        syllables.push({
          offsetSec,
          durationSec,
          startHz: sHz * pitchShift,
          peakHz: pHz * pitchShift,
          endHz: eHz * pitchShift,
          vibratoHz: 6.2,
          vibratoDepthHz: 22,
          harmonicMix: 0.09,
          gain,
          attackRatio: 0.20,
        });
      }
    } else {
      // Gentle two-note curious evening whistle
      const notes: Array<[number, number, number, number, number, number]> = [
        [0.0, 0.26, 1580, 2240, 2460, 0.26],
        [0.34, 0.32, 2380, 2640, 1940, 0.24],
      ];
      for (const [offsetSec, durationSec, sHz, pHz, eHz, gain] of notes) {
        syllables.push({
          offsetSec,
          durationSec,
          startHz: sHz * pitchShift,
          peakHz: pHz * pitchShift,
          endHz: eHz * pitchShift,
          vibratoHz: 5.2,
          vibratoDepthHz: 20,
          harmonicMix: 0.10,
          gain,
          attackRatio: 0.24,
        });
      }
    }
  }

  // Boost individual syllable amplitude cleanly so birdsong carries clearly across the study
  for (const s of syllables) {
    s.gain = Math.min(0.46, Number((s.gain * 1.38).toFixed(3)));
  }

  let totalDurationSec = 0;
  for (const s of syllables) {
    const end = s.offsetSec + s.durationSec;
    if (end > totalDurationSec) totalDurationSec = end;
  }

  return {
    species,
    motifIndex,
    syllables,
    totalDurationSec,
    panJitter,
    reverbSend: species === 'cockatiel' ? 0.32 : species === 'robin' ? 0.36 : 0.26,
  };
}

/**
 * Generates a delicate, seamless looping warm winter-conservatory air room-tone buffer
 * that softly cushions the birdsong inside the quiet glasshouse study.
 */
export function generateConservatoryAirSamples(
  sampleRate: number,
  durationSec: number = WINTER_GARDEN_BIRD_AUDIO_CONFIG.airBedDurationSec,
  seed = 0x61b29f4d,
): Float32Array {
  const sr = Math.max(8000, Math.floor(sampleRate));
  const len = Math.max(64, Math.floor(sr * Math.max(0.5, durationSec)));
  const fadeLen = Math.min(Math.floor(len * 0.1), Math.floor(sr * 0.2));
  const raw = new Float32Array(len + fadeLen);

  let s = seed >>> 0;
  let lp1 = 0;
  let lp2 = 0;

  for (let i = 0; i < raw.length; i++) {
    s = nextLcg(s);
    const white = (s / 4294967296) * 2 - 1;
    lp1 = lp1 * 0.94 + white * 0.06;
    lp2 = lp2 * 0.988 + lp1 * 0.012;
    raw[i] = clamp((lp1 * 0.4 + lp2 * 1.4) * 0.55, -0.85, 0.85);
  }

  const out = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    out[i] = raw[i];
  }
  for (let i = 0; i < fadeLen; i++) {
    const u = i / Math.max(1, fadeLen);
    out[i] = out[i] * Math.sin(u * Math.PI * 0.5) + raw[len + i] * Math.cos(u * Math.PI * 0.5);
  }
  return out;
}

// =========================================================================
// EVENING LULLABY MUSIC & NOCTURNAL WINTER GARDEN SOUNDSCAPE MATH
// =========================================================================

export interface EveningLullabyStepSpec {
  readonly stepIndex: number;
  readonly stepDurationSec: number;
  /** Warm celesta / music-box melody note (Hz), or null on breathing rest beats */
  readonly melodyHz: number | null;
  readonly melodyGain: number;
  /** Gentle harp arpeggio accompaniment note (Hz) */
  readonly harpHz: number;
  readonly harpGain: number;
  /** Soft sustained warm night pad root chord notes (Hz) on bar downbeats */
  readonly padChordHz: readonly number[] | null;
  readonly pan: number;
}

// Gentle 3/4 evening waltz-lullaby in F major / D minor (8 bars x 3 beats = 24 steps)
// Warm, hushed celesta melody + delicate harp arpeggios + luminous glasshouse pads
const LULLABY_MELODY_HZ: ReadonlyArray<number | null> = [
  // Bar 1 (Fmaj7): A4 - C5 - F5
  440.0, 523.25, 698.46,
  // Bar 2 (Dm9): E5 - D5 - (rest)
  659.25, 587.33, null,
  // Bar 3 (Bbmaj7): D5 - F5 - A5
  587.33, 698.46, 880.0,
  // Bar 4 (C6/9): G5 - E5 - C5
  783.99, 659.25, 523.25,
  // Bar 5 (Dm7): F5 - E5 - D5
  698.46, 659.25, 587.33,
  // Bar 6 (Am7): E5 - C5 - (rest)
  659.25, 523.25, null,
  // Bar 7 (Gm7 -> C9): D5 - C5 - Bb4
  587.33, 523.25, 466.16,
  // Bar 8 (Fmaj7): A4 - (rest) - (rest)
  440.0, null, null,
];

const LULLABY_HARP_HZ: readonly number[] = [
  // Bar 1 (F)
  174.61, 261.63, 349.23,
  // Bar 2 (Dm)
  146.83, 220.0, 329.63,
  // Bar 3 (Bb)
  116.54, 233.08, 349.23,
  // Bar 4 (C)
  130.81, 261.63, 392.0,
  // Bar 5 (Dm)
  146.83, 220.0, 349.23,
  // Bar 6 (Am)
  110.0, 220.0, 329.63,
  // Bar 7 (Gm -> C)
  196.0, 293.66, 261.63,
  // Bar 8 (F)
  174.61, 261.63, 329.63,
];

const LULLABY_PAD_BARS: ReadonlyArray<readonly number[]> = [
  [174.61, 261.63, 329.63], // Fmaj7
  [146.83, 220.0, 329.63],  // Dm9
  [116.54, 233.08, 349.23], // Bbmaj7
  [130.81, 261.63, 392.0],  // C
  [146.83, 220.0, 349.23],  // Dm7
  [110.0, 220.0, 329.63],   // Am7
  [196.0, 293.66, 349.23],  // Gm7
  [174.61, 220.0, 329.63],  // Fmaj7
];

export function buildEveningLullabyStep(stepIndex: number): EveningLullabyStepSpec {
  const totalSteps = LULLABY_MELODY_HZ.length;
  const idx = ((Math.floor(stepIndex) % totalSteps) + totalSteps) % totalSteps;
  const barIdx = Math.floor(idx / 3);
  const beatInBar = idx % 3;

  return {
    stepIndex: idx,
    stepDurationSec: 0.56, // Unhurried serene 3/4 lullaby tempo (~107 eighth / ~36 bars/min)
    melodyHz: LULLABY_MELODY_HZ[idx],
    melodyGain: beatInBar === 0 ? 0.165 : 0.13,
    harpHz: LULLABY_HARP_HZ[idx],
    harpGain: beatInBar === 0 ? 0.12 : 0.085,
    padChordHz: beatInBar === 0 ? LULLABY_PAD_BARS[barIdx] : null,
    pan: Math.sin(idx * 0.48) * 0.24,
  };
}

export interface NocturnalGardenAccentSpec {
  readonly kind: 'frost-chime' | 'distant-owl';
  readonly notesHz: readonly number[];
  readonly durationSec: number;
  readonly gain: number;
  readonly pan: number;
  readonly nextDelaySec: number;
}

/**
 * Generates occasional hushed nocturnal winter garden accents (delicate crystalline frost-pane
 * chimes or a soft, distant winter owl two-note coo outside the conservatory glass).
 */
export function buildNocturnalGardenAccent(eventIndex: number): NocturnalGardenAccentSpec {
  const idx = Math.max(0, Math.floor(eventIndex));
  const isOwl = idx % 3 === 1;
  const pan = (((idx * 29 + 7) % 15) / 14 - 0.5) * 0.62;
  const nextDelaySec = 7.2 + (((idx * 17 + 5) % 11) / 10) * 5.4;

  if (isOwl) {
    return {
      kind: 'distant-owl',
      notesHz: [392.0, 349.23],
      durationSec: 1.55,
      gain: 0.068,
      pan: clamp(pan + 0.18, -0.65, 0.65),
      nextDelaySec,
    };
  }

  const chimeSets: ReadonlyArray<readonly number[]> = [
    [1396.91, 1760.0, 2093.0],
    [1567.98, 2093.0, 2637.02],
    [1318.51, 1760.0, 2349.32],
  ];
  return {
    kind: 'frost-chime',
    notesHz: chimeSets[idx % chimeSets.length],
    durationSec: 2.2,
    gain: 0.042,
    pan,
    nextDelaySec,
  };
}

/**
 * Generates a seamless looping nocturnal winter garden soundscape buffer:
 * hushed frosted night breeze breathing softly outside the conservatory panes +
 * ultra-delicate crystalline ice-hush resonance with zero clicks or loop seams.
 */
export function generateNightWinterGardenSamples(
  sampleRate: number,
  durationSec: number = WINTER_GARDEN_BIRD_AUDIO_CONFIG.nightBedDurationSec,
  seed = 0x3b84c219,
): Float32Array {
  const sr = Math.max(8000, Math.floor(sampleRate));
  const len = Math.max(128, Math.floor(sr * Math.max(1.0, durationSec)));
  const fadeLen = Math.min(Math.floor(len * 0.12), Math.floor(sr * 0.35));
  const raw = new Float32Array(len + fadeLen);

  let s = seed >>> 0;
  let windLp = 0;
  let subLp = 0;
  let frostBp = 0;

  for (let i = 0; i < raw.length; i++) {
    s = nextLcg(s);
    const white = (s / 4294967296) * 2 - 1;
    const t = i / sr;

    // Slow winter night breeze swell (0.22 Hz & 0.37 Hz breathing outside frosted glass)
    const breezeEnv = 0.65 + 0.25 * Math.sin(t * Math.PI * 2 * 0.22) + 0.1 * Math.cos(t * Math.PI * 2 * 0.37);
    windLp = windLp * 0.965 + white * 0.035;
    subLp = subLp * 0.994 + windLp * 0.006;

    // High frosty air shimmer (subtle crystalline snow hush)
    frostBp = frostBp * 0.84 + (white - windLp) * 0.16;
    const shimmer = frostBp * 0.08 * (0.6 + 0.4 * Math.sin(t * Math.PI * 2 * 0.44 + 1.1));

    raw[i] = clamp((windLp * 0.55 + subLp * 1.35) * breezeEnv * 0.52 + shimmer, -0.82, 0.82);
  }

  const out = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    out[i] = raw[i];
  }
  for (let i = 0; i < fadeLen; i++) {
    const u = i / Math.max(1, fadeLen);
    out[i] = out[i] * Math.sin(u * Math.PI * 0.5) + raw[len + i] * Math.cos(u * Math.PI * 0.5);
  }
  return out;
}

export type BirdJoyfulTrillKind = 'feeder' | 'water';

/**
 * Generates an unmistakable, effervescent, species-authentic joyful trill phrase
 * triggered immediately when the user interacts with the cage floor seed feeder
 * or floor water saucer.
 *
 * - `'feeder'` produces bright ascending staccato-cascading gratitude trills.
 * - `'water'` produces bubbly, shimmering liquid-warble celebration trills.
 */
export function buildJoyfulBirdTrillPhrase(
  species: WindowBirdSpeciesId,
  kind: BirdJoyfulTrillKind,
  trillIndex: number,
): BirdSongPhraseSpec {
  let s =
    ((Math.max(0, Math.floor(trillIndex)) + 1) * 0x45d9f3b) ^
    (kind === 'feeder' ? 0x19a4c3d1 : 0x52b8e7a5) ^
    (species === 'robin' ? 0x2f1e : species === 'budgie' ? 0x7b3a : 0xd49c);
  const rand = (): number => {
    s = nextLcg(s);
    return s / 4294967296;
  };

  const syllables: BirdSyllableSpec[] = [];
  let cursor = 0;

  if (species === 'robin') {
    // European robin: liquid silver cascading trill — rapid bright notes arcing upward into a celebratory flourish
    const count = kind === 'feeder' ? 8 : 7;
    const baseHz = kind === 'feeder' ? 3150 + rand() * 240 : 3420 + rand() * 220;
    const stepMul = kind === 'feeder' ? [1.0, 1.12, 1.24, 1.18, 1.33, 1.46, 1.38, 1.56] : [1.0, 1.18, 1.06, 1.28, 1.15, 1.42, 1.52];
    for (let i = 0; i < count; i++) {
      const m = stepMul[i % stepMul.length];
      const dur = kind === 'feeder' ? 0.068 + (i === count - 1 ? 0.075 : rand() * 0.022) : 0.078 + (i === count - 1 ? 0.085 : rand() * 0.025);
      const startHz = baseHz * m * (kind === 'water' ? 0.94 : 0.97);
      const peakHz = baseHz * m * (kind === 'water' ? 1.18 : 1.12);
      const endHz = baseHz * m * (i === count - 1 ? 1.06 : 0.99);
      syllables.push({
        offsetSec: cursor,
        durationSec: dur,
        startHz,
        peakHz,
        endHz,
        vibratoHz: kind === 'water' ? 34 + rand() * 8 : 28 + rand() * 8,
        vibratoDepthHz: kind === 'water' ? 115 + rand() * 40 : 78 + rand() * 32,
        gain: (0.145 + (i / count) * 0.035) * (i === count - 1 ? 1.08 : 1.0),
        attackRatio: 0.14,
        harmonicMix: 0.22,
      });
      cursor += dur + (kind === 'feeder' ? 0.018 : 0.024);
    }
  } else if (species === 'budgie') {
    // Budgerigar: bubbly rapid joyful chatter-trill with cheerful upward chirps
    const count = kind === 'feeder' ? 10 : 9;
    const baseHz = kind === 'feeder' ? 2750 + rand() * 260 : 2980 + rand() * 260;
    for (let i = 0; i < count; i++) {
      const alt = i % 2 === 0 ? 1.0 + i * 0.048 : 1.16 + i * 0.042;
      const dur = i === count - 1 ? 0.115 : 0.052 + rand() * 0.018;
      const startHz = baseHz * alt * 0.95;
      const peakHz = baseHz * alt * (kind === 'water' ? 1.24 : 1.17);
      const endHz = baseHz * alt * (i === count - 1 ? 1.14 : 1.02);
      syllables.push({
        offsetSec: cursor,
        durationSec: dur,
        startHz,
        peakHz,
        endHz,
        vibratoHz: kind === 'water' ? 42 + rand() * 10 : 36 + rand() * 9,
        vibratoDepthHz: kind === 'water' ? 140 + rand() * 45 : 105 + rand() * 38,
        gain: 0.135 + (i % 3 === 0 ? 0.025 : 0.01),
        attackRatio: 0.13,
        harmonicMix: 0.26,
      });
      cursor += dur + 0.014;
    }
  } else {
    // Cockatiel: pure sunny melodic whistle-trill ascending in joyful harmonic leaps
    const count = kind === 'feeder' ? 6 : 6;
    const baseHz = kind === 'feeder' ? 2120 + rand() * 160 : 2280 + rand() * 160;
    const intervals = kind === 'feeder' ? [1.0, 1.122, 1.26, 1.335, 1.498, 1.68] : [1.0, 1.26, 1.122, 1.498, 1.335, 1.68];
    for (let i = 0; i < count; i++) {
      const m = intervals[i % intervals.length];
      const dur = i === count - 1 ? 0.165 : 0.092 + rand() * 0.022;
      const startHz = baseHz * m * 0.94;
      const peakHz = baseHz * m * (kind === 'water' ? 1.15 : 1.1);
      const endHz = baseHz * m * (i === count - 1 ? 1.08 : 1.01);
      syllables.push({
        offsetSec: cursor,
        durationSec: dur,
        startHz,
        peakHz,
        endHz,
        vibratoHz: kind === 'water' ? 26 + rand() * 6 : 20 + rand() * 6,
        vibratoDepthHz: kind === 'water' ? 88 + rand() * 28 : 58 + rand() * 24,
        gain: 0.155 + (i === count - 1 ? 0.03 : 0.01),
        attackRatio: 0.16,
        harmonicMix: 0.14,
      });
      cursor += dur + 0.026;
    }
  }

  return {
    species,
    motifIndex: Math.max(0, Math.floor(trillIndex)),
    syllables,
    totalDurationSec: Math.max(0.45, cursor),
    panJitter: (kind === 'feeder' ? -0.07 : 0.07) + (rand() - 0.5) * 0.08,
    reverbSend: kind === 'water' ? 0.24 : 0.19,
  };
}


