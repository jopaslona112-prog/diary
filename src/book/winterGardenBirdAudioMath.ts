import { clampAudioVolume, computePerceptualAudioGain } from './paperAudioMath';
import { computeSpatialStereoPan, type Vec3Tuple } from './troySpatialAudioMath';
import { WINDOW_BIRD_PLACEMENT, type WindowBirdSpeciesId } from './windowBirdMath';

export type WinterGardenBirdAudioState = 'active' | 'silent';

export const WINDOW_BIRD_AUDIO_STORAGE_KEY = 'diary-window-bird-audio-enabled-v1';

export const WINTER_GARDEN_BIRD_AUDIO_CONFIG = {
  fadeInTimeSec: 0.95,
  fadeOutTimeSec: 0.55,
  baseMasterLevel: 0.68,
  livingMusicDuckFactor: 0.4,
  windowRightPresence: 1.35,
  winterGardenPresence: 1.22,
  roomAmbientPresence: 0.92,
  airBedDurationSec: 3.5,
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
  masterVolume: number;
  pageAlive: boolean;
  cameraPreset: string;
  cameraPos: Vec3Tuple;
  cameraRight: Vec3Tuple;
}

export interface WinterGardenBirdTarget {
  active: boolean;
  state: WinterGardenBirdAudioState;
  targetGain: number;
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

/**
 * Evaluates target ambient birdsong level, gentle 3D stereo pan toward the window cage,
 * and acoustic brightness across room views (window-right, winter desk garden, and studio).
 */
export function evaluateWinterGardenBirdTarget(
  input: WinterGardenBirdTargetInput,
): WinterGardenBirdTarget {
  const vol = clampAudioVolume(input.masterVolume);
  const perceptualGain = computePerceptualAudioGain(vol, input.audioEnabled);
  const active =
    !input.snowGlobeOpen &&
    !input.cageCovered &&
    input.audioEnabled &&
    input.birdSongEnabled &&
    perceptualGain > 0.0005;

  const rawPan = computeSpatialStereoPan(BIRD_CAGE_WORLD_POS, input.cameraPos, input.cameraRight);
  const pan = clamp(rawPan * 0.62, -0.56, 0.56);

  let presence: number = WINTER_GARDEN_BIRD_AUDIO_CONFIG.roomAmbientPresence;
  let lowpassHz = 5600;
  let airBedGain = 0.024;

  if (input.cameraPreset === 'window-right') {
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

  return {
    active,
    state: active ? 'active' : 'silent',
    targetGain,
    pan,
    lowpassHz,
    airBedGain: active ? airBedGain : 0,
  };
}

/**
 * Smoothly ramps current ambient gain toward targetGain without audio clicks.
 */
export function stepWinterGardenBirdGain(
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
      ? WINTER_GARDEN_BIRD_AUDIO_CONFIG.fadeInTimeSec * 0.36
      : WINTER_GARDEN_BIRD_AUDIO_CONFIG.fadeOutTimeSec * 0.32;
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
