import { RIGHT_WINDOW_BOUNDS } from './rightWindowMath';
import { WINDOW_ROOM_BOUNDS } from './snowMath';
import { EXTENDED_DESK_METRICS } from './troyDioramaMath';

export type WindowBirdSpeciesId = 'robin' | 'budgie' | 'cockatiel';
export type WindowBirdCareAction = 'feed' | 'pet' | 'groom';
export type BirdCageStyleId = 'brass-victorian' | 'porcelain-conservatory' | 'walnut-pavilion';

export interface WindowBirdSpeciesMeta {
  id: WindowBirdSpeciesId;
  nameRu: string;
  subtitleRu: string;
  swatchPrimary: string;
  swatchAccent: string;
}

export interface BirdCageStyleMeta {
  id: BirdCageStyleId;
  nameRu: string;
  shortRu: string;
  subtitleRu: string;
  swatchPrimary: string;
  swatchAccent: string;
}

export const DEFAULT_WINDOW_BIRD_SPECIES: WindowBirdSpeciesId = 'robin';
export const DEFAULT_WINDOW_BIRD_CAGE_STYLE: BirdCageStyleId = 'brass-victorian';
export const DEFAULT_WINDOW_BIRD_COVERED = true;
export const WINDOW_BIRD_STORAGE_KEY = 'diary-window-bird-species-v1';
export const WINDOW_BIRD_CAGE_STYLE_STORAGE_KEY = 'diary-window-bird-cage-style-v1';
export const WINDOW_BIRD_COVERED_STORAGE_KEY = 'diary-window-bird-covered-v2';
export const WINDOW_BIRD_CARE_STORAGE_KEY = 'diary-window-bird-care-v1';

export const BIRD_CAGE_STYLE_CATALOG: readonly BirdCageStyleMeta[] = [
  {
    id: 'brass-victorian',
    nameRu: 'Латунная викторианская',
    shortRu: 'Латунь',
    subtitleRu: 'Античная латунь и орех',
    swatchPrimary: '#9d7c46',
    swatchAccent: '#4b2d1b',
  },
  {
    id: 'porcelain-conservatory',
    nameRu: 'Фарфоровая оранжерея',
    shortRu: 'Фарфор',
    subtitleRu: 'Светлая эмаль и золото',
    swatchPrimary: '#e4ddd0',
    swatchAccent: '#cfa858',
  },
  {
    id: 'walnut-pavilion',
    nameRu: 'Ореховый терем',
    shortRu: 'Орех',
    subtitleRu: 'Резной орех и медь',
    swatchPrimary: '#5a3622',
    swatchAccent: '#b86d45',
  },
] as const;

export const WINDOW_BIRD_CATALOG: readonly WindowBirdSpeciesMeta[] = [
  {
    id: 'robin',
    nameRu: 'Зарянка',
    subtitleRu: 'Рыжая грудка',
    swatchPrimary: '#c95b26',
    swatchAccent: '#6b5a46',
  },
  {
    id: 'budgie',
    nameRu: 'Волнистый попугай',
    subtitleRu: 'Голубое оперение',
    swatchPrimary: '#4fa8db',
    swatchAccent: '#f2ecdc',
  },
  {
    id: 'cockatiel',
    nameRu: 'Серая корелла',
    subtitleRu: 'Жёлтый хохолок и щёки',
    swatchPrimary: '#94989d',
    swatchAccent: '#e6b83e',
  },
] as const;

export const WINDOW_BIRD_FLOOR_Y = -1.04;
/** Inward room protrusion of the right oiled-walnut windowsill + bullnose lip from wallInnerX. */
export const RIGHT_WINDOW_SILL_INSET_X = 0.263;

export interface WindowBirdPlacementSpec {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly rotationY: number;
  readonly baseRadius: number;
  readonly standHeight: number;
  readonly cageRadius: number;
  readonly cageHeight: number;
  readonly perchLocalY: number;
  readonly perchHalfSpan: number;
}

/**
 * Grand (~2x scaled) floor-standing domed aviary birdcage positioned on the study floor
 * (Y = -1.04) nestled snugly against the back-right corner wall (Z = -2.06), comfortably
 * clear of the walnut desk (X = 4.70), right-window curtain drape (X ≈ 6.84), and sill.
 */
export const WINDOW_BIRD_PLACEMENT: WindowBirdPlacementSpec = {
  x: 5.96, // Balanced in the back-right corner pocket with wide desk & curtain clearance even at 2x size
  y: WINDOW_BIRD_FLOOR_Y, // -1.04
  z: -1.24, // Snug against the back room wall (Z = -2.06) with 0.18m clearance (0.125m with cover)
  rotationY: -Math.PI * 0.2, // Angled diagonally into the room so door, dishes & bird face the viewer cleanly
  baseRadius: 0.44,
  standHeight: 1.38, // Walnut base tray sits at world Y = 0.34, perch at Y = 1.02, top ring at Y ≈ 2.24
  cageRadius: 0.64,
  cageHeight: 1.72,
  perchLocalY: 1.38 + 0.54, // Local Y = 1.92 -> World Y = 0.88 (frames full bird + crest inside open doorway!)
  perchHalfSpan: 0.3,
} as const;

export interface BirdcageClearanceReport {
  valid: boolean;
  groundedOnFloor: boolean;
  deskClearance: number;
  sillClearance: number;
  backWallClearance: number;
  nearCornerSide: boolean;
}

export function validateBirdcageClearance(
  placement: WindowBirdPlacementSpec = WINDOW_BIRD_PLACEMENT,
): BirdcageClearanceReport {
  const maxFootprintRadius = Math.max(placement.baseRadius, placement.cageRadius);
  const sillInnerX = RIGHT_WINDOW_BOUNDS.wallInnerX - RIGHT_WINDOW_SILL_INSET_X;
  const deskClearance = placement.x - maxFootprintRadius - EXTENDED_DESK_METRICS.deskRightX;
  const sillClearance = sillInnerX - (placement.x + maxFootprintRadius);
  const backWallClearance = placement.z - maxFootprintRadius - WINDOW_ROOM_BOUNDS.wallFrontZ;
  const groundedOnFloor = Math.abs(placement.y - WINDOW_BIRD_FLOOR_Y) < 1e-4;
  const nearCornerSide =
    placement.z < RIGHT_WINDOW_BOUNDS.centerZ - 1.5 && backWallClearance >= 0.14;

  return {
    valid:
      groundedOnFloor &&
      deskClearance > 0.25 &&
      sillClearance >= 0.05 &&
      backWallClearance >= 0.14 &&
      nearCornerSide,
    groundedOnFloor,
    deskClearance,
    sillClearance,
    backWallClearance,
    nearCornerSide,
  };
}

export function sanitizeWindowBirdSpecies(value: unknown): WindowBirdSpeciesId {
  if (value === 'robin' || value === 'budgie' || value === 'cockatiel') {
    return value;
  }
  return DEFAULT_WINDOW_BIRD_SPECIES;
}

export function getWindowBirdMeta(species: WindowBirdSpeciesId): WindowBirdSpeciesMeta {
  return WINDOW_BIRD_CATALOG.find((item) => item.id === species) ?? WINDOW_BIRD_CATALOG[0];
}

export function loadWindowBirdSpecies(): WindowBirdSpeciesId {
  if (typeof window === 'undefined') return DEFAULT_WINDOW_BIRD_SPECIES;
  try {
    return sanitizeWindowBirdSpecies(window.localStorage.getItem(WINDOW_BIRD_STORAGE_KEY));
  } catch {
    return DEFAULT_WINDOW_BIRD_SPECIES;
  }
}

export function saveWindowBirdSpecies(species: WindowBirdSpeciesId): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(WINDOW_BIRD_STORAGE_KEY, sanitizeWindowBirdSpecies(species));
  } catch {
    // Ignore storage quota or sandbox restrictions
  }
}

export function sanitizeBirdCageStyle(value: unknown): BirdCageStyleId {
  if (
    value === 'brass-victorian' ||
    value === 'porcelain-conservatory' ||
    value === 'walnut-pavilion'
  ) {
    return value;
  }
  return DEFAULT_WINDOW_BIRD_CAGE_STYLE;
}

export function getBirdCageStyleMeta(style: BirdCageStyleId): BirdCageStyleMeta {
  return BIRD_CAGE_STYLE_CATALOG.find((item) => item.id === style) ?? BIRD_CAGE_STYLE_CATALOG[0];
}

export function loadWindowBirdCageStyle(): BirdCageStyleId {
  if (typeof window === 'undefined') return DEFAULT_WINDOW_BIRD_CAGE_STYLE;
  try {
    return sanitizeBirdCageStyle(window.localStorage.getItem(WINDOW_BIRD_CAGE_STYLE_STORAGE_KEY));
  } catch {
    return DEFAULT_WINDOW_BIRD_CAGE_STYLE;
  }
}

export function saveWindowBirdCageStyle(style: BirdCageStyleId): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(WINDOW_BIRD_CAGE_STYLE_STORAGE_KEY, sanitizeBirdCageStyle(style));
  } catch {
    // Ignore storage quota or sandbox restrictions
  }
}

export function loadWindowBirdCovered(): boolean {
  if (typeof window === 'undefined') return DEFAULT_WINDOW_BIRD_COVERED;
  try {
    const raw = window.localStorage.getItem(WINDOW_BIRD_COVERED_STORAGE_KEY);
    if (raw === '0' || raw === 'false') return false;
    if (raw === '1' || raw === 'true') return true;
    return DEFAULT_WINDOW_BIRD_COVERED;
  } catch {
    return DEFAULT_WINDOW_BIRD_COVERED;
  }
}

export function saveWindowBirdCovered(covered: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(WINDOW_BIRD_COVERED_STORAGE_KEY, covered ? '1' : '0');
  } catch {
    // Ignore storage quota or sandbox restrictions
  }
}

// =========================================================================
// COZY BIRD CARE STATE (FEEDING, PETTING, WATER & GROOMING)
// =========================================================================

export interface WindowBirdCareState {
  satiety: number; // 0..100
  affection: number; // 0..100
  freshness: number; // 0..100
  feedCount: number;
  petCount: number;
  careCount: number;
  lastUpdatedMs: number;
}

export interface WindowBirdMoodSummary {
  labelRu: string;
  overallScore: number; // 0..100
  seedFillLevel: number; // 0.25..1.0
  waterSparkle: number; // 0.25..1.0
}

function clampCareMetric(v: number, min = 0, max = 100): number {
  if (!Number.isFinite(v)) return 68;
  return Math.max(min, Math.min(max, Math.round(v)));
}

export function createDefaultWindowBirdCareState(nowMs = Date.now()): WindowBirdCareState {
  return {
    satiety: 68,
    affection: 64,
    freshness: 74,
    feedCount: 0,
    petCount: 0,
    careCount: 0,
    lastUpdatedMs: nowMs,
  };
}

export function sanitizeWindowBirdCareState(raw: unknown, nowMs = Date.now()): WindowBirdCareState {
  if (!raw || typeof raw !== 'object') {
    return createDefaultWindowBirdCareState(nowMs);
  }
  const obj = raw as Record<string, unknown>;
  return {
    satiety: clampCareMetric(typeof obj.satiety === 'number' ? obj.satiety : 68, 20, 100),
    affection: clampCareMetric(typeof obj.affection === 'number' ? obj.affection : 64, 20, 100),
    freshness: clampCareMetric(typeof obj.freshness === 'number' ? obj.freshness : 74, 20, 100),
    feedCount: Math.max(0, Math.floor(typeof obj.feedCount === 'number' ? obj.feedCount : 0)),
    petCount: Math.max(0, Math.floor(typeof obj.petCount === 'number' ? obj.petCount : 0)),
    careCount: Math.max(0, Math.floor(typeof obj.careCount === 'number' ? obj.careCount : 0)),
    lastUpdatedMs:
      typeof obj.lastUpdatedMs === 'number' && Number.isFinite(obj.lastUpdatedMs)
        ? obj.lastUpdatedMs
        : nowMs,
  };
}

export function loadWindowBirdCareState(nowMs = Date.now()): WindowBirdCareState {
  if (typeof window === 'undefined') return createDefaultWindowBirdCareState(nowMs);
  try {
    const text = window.localStorage.getItem(WINDOW_BIRD_CARE_STORAGE_KEY);
    if (!text) return createDefaultWindowBirdCareState(nowMs);
    return sanitizeWindowBirdCareState(JSON.parse(text), nowMs);
  } catch {
    return createDefaultWindowBirdCareState(nowMs);
  }
}

export function saveWindowBirdCareState(state: WindowBirdCareState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(WINDOW_BIRD_CARE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or sandbox restrictions
  }
}

export function applyWindowBirdCareAction(
  state: WindowBirdCareState,
  action: WindowBirdCareAction,
  nowMs = Date.now(),
): WindowBirdCareState {
  if (action === 'feed') {
    return {
      ...state,
      satiety: clampCareMetric(state.satiety + 28, 20, 100),
      affection: clampCareMetric(state.affection + 6, 20, 100),
      feedCount: state.feedCount + 1,
      lastUpdatedMs: nowMs,
    };
  }
  if (action === 'pet') {
    return {
      ...state,
      affection: clampCareMetric(state.affection + 26, 20, 100),
      freshness: clampCareMetric(state.freshness + 4, 20, 100),
      petCount: state.petCount + 1,
      lastUpdatedMs: nowMs,
    };
  }
  return {
    ...state,
    freshness: clampCareMetric(state.freshness + 30, 20, 100),
    affection: clampCareMetric(state.affection + 8, 20, 100),
    careCount: state.careCount + 1,
    lastUpdatedMs: nowMs,
  };
}

/**
 * Ultra-gentle time drift while awake (paused while sleeping under the night cloth).
 * Floors softly at 24 so the companion stays cozy and never punitive.
 */
export function decayWindowBirdCareState(
  state: WindowBirdCareState,
  elapsedSec: number,
  covered: boolean,
  nowMs = Date.now(),
): WindowBirdCareState {
  if (covered || !Number.isFinite(elapsedSec) || elapsedSec <= 0) {
    return state;
  }
  const mins = Math.min(60, elapsedSec / 60);
  const nextSatiety = clampCareMetric(state.satiety - mins * 1.4, 24, 100);
  const nextAffection = clampCareMetric(state.affection - mins * 1.0, 24, 100);
  const nextFreshness = clampCareMetric(state.freshness - mins * 0.9, 24, 100);
  if (
    nextSatiety === state.satiety &&
    nextAffection === state.affection &&
    nextFreshness === state.freshness
  ) {
    return state;
  }
  return {
    ...state,
    satiety: nextSatiety,
    affection: nextAffection,
    freshness: nextFreshness,
    lastUpdatedMs: nowMs,
  };
}

export function getWindowBirdMoodSummary(
  state: WindowBirdCareState,
  covered: boolean,
  lullabyEnabled = false,
): WindowBirdMoodSummary {
  const overallScore = Math.round((state.satiety + state.affection + state.freshness) / 3);
  const seedFillLevel = 0.28 + (Math.max(0, Math.min(100, state.satiety)) / 100) * 0.72;
  const waterSparkle = 0.25 + (Math.max(0, Math.min(100, state.freshness)) / 100) * 0.75;

  let labelRu = 'Спокойно отдыхает';
  if (covered) {
    labelRu = lullabyEnabled ? 'Спит под колыбельную' : 'Дремлет под покрывалом';
  } else if (lullabyEnabled) {
    labelRu = 'Слушает колыбельную';
  } else if (overallScore >= 86) {
    labelRu = 'Счастлива и поёт';
  } else if (state.satiety < 45) {
    labelRu = 'Ждёт зёрнышек';
  } else if (state.affection >= 80) {
    labelRu = 'Ласково воркует';
  } else if (state.freshness >= 80) {
    labelRu = 'Довольно чистит пёрышки';
  }

  return {
    labelRu,
    overallScore,
    seedFillLevel,
    waterSparkle,
  };
}

// =========================================================================
// CALM INTERMITTENT IDLE, SLEEP & CARE REACTION STATE MACHINE
// =========================================================================

export type WindowBirdActionKind = 'rest' | 'tilt' | 'hop' | 'peck' | 'pet' | 'preen';

export interface WindowBirdIdleState {
  perchX: number;
  facingSign: 1 | -1;
  blinkTimer: number;
  blinkElapsed: number;
  blinking: boolean;
  doubleBlinkPending: boolean;
  actionKind: WindowBirdActionKind;
  actionCooldown: number;
  actionElapsed: number;
  actionDuration: number;
  tiltTargetZ: number;
  tiltTargetY: number;
  hopFromX: number;
  hopToX: number;
  breathePhase: number;
  rngState: number;
  blinkCount: number;
  doubleBlinkCount: number;
  tiltCount: number;
  hopCount: number;
  careReactionCount: number;
}

export interface WindowBirdPose {
  perchX: number;
  hopY: number;
  bodyPitch: number;
  headPitch: number;
  headTiltZ: number;
  headYawY: number;
  blinkAmount: number;
  wingSpread: number;
  breatheScale: number;
  fluffAmount: number;
  crestRaise: number;
  tailPitch: number;
  facingSign: 1 | -1;
  sleeping: boolean;
}

const BLINK_DURATION_SEC = 0.165;
const HOP_DURATION_SEC = 0.34;
const HOP_MAX_ARC_Y = 0.088;
const PERCH_HOP_LIMIT_X = 0.2;

/**
 * Authentic asymmetric avian blink envelope over normalized progress `u` in [0, 1]:
 * - Rapid crisp lid snap-close over the first 30% (`0..0.30`)
 * - Brief physiological apex closure hold (`0.30..0.40`)
 * - Smooth, softer eyelid reopen over the remaining 60% (`0.40..1.00`)
 */
export function evaluateNaturalAvianBlink(u: number): number {
  const c = Math.max(0, Math.min(1, u));
  if (c <= 0.3) {
    const t = c / 0.3;
    return 1 - Math.pow(1 - t, 2.2);
  }
  if (c <= 0.4) {
    return 1;
  }
  const t = (c - 0.4) / 0.6;
  return 1 - smoothstep01(Math.pow(t, 0.88));
}

function nextRand(state: WindowBirdIdleState): number {
  state.rngState = (Math.imul(state.rngState, 1664525) + 1013904223) >>> 0;
  return state.rngState / 4294967296;
}

function randRange(state: WindowBirdIdleState, min: number, max: number): number {
  return min + (max - min) * nextRand(state);
}

function smoothstep01(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

export function createWindowBirdIdleState(seed = 20261208): WindowBirdIdleState {
  return {
    perchX: 0,
    facingSign: 1,
    blinkTimer: 2.6,
    blinkElapsed: 0,
    blinking: false,
    doubleBlinkPending: false,
    actionKind: 'rest',
    actionCooldown: 4.4,
    actionElapsed: 0,
    actionDuration: 0,
    tiltTargetZ: 0,
    tiltTargetY: 0,
    hopFromX: 0,
    hopToX: 0,
    breathePhase: 0,
    rngState: seed >>> 0 || 1,
    blinkCount: 0,
    doubleBlinkCount: 0,
    tiltCount: 0,
    hopCount: 0,
    careReactionCount: 0,
  };
}

/**
 * Triggers an expressive 3D animation reaction in response to feeding, petting, or grooming.
 */
export function triggerWindowBirdCareReaction(
  state: WindowBirdIdleState,
  action: WindowBirdCareAction,
): void {
  state.actionElapsed = 0;
  state.careReactionCount += 1;
  if (action === 'feed') {
    state.actionKind = 'peck';
    state.actionDuration = 2.15;
    state.hopFromX = state.perchX;
    state.hopToX = 0.17; // Hop closer to the right-side seed dish
    state.facingSign = 1;
  } else if (action === 'pet') {
    state.actionKind = 'pet';
    state.actionDuration = 2.35;
    state.tiltTargetZ = 0.27;
    state.tiltTargetY = 0.24;
  } else {
    state.actionKind = 'preen';
    state.actionDuration = 1.95;
    state.hopFromX = state.perchX;
    state.hopToX = -0.14; // Hop briefly near the fresh water dish on the left
    state.facingSign = -1;
  }
}

/**
 * Advances the calm, intermittent bird behavior state machine.
 * Most of the time the bird simply rests quietly on the wooden perch;
 * occasionally it blinks, gently tilts its head, or makes a single crisp hop.
 */
export function stepWindowBirdIdleState(
  state: WindowBirdIdleState,
  dt: number,
  reducedMotion: boolean,
  covered = false,
): void {
  if (reducedMotion || !Number.isFinite(dt) || dt <= 0) {
    return;
  }
  const safeDt = Math.min(dt, 0.2);

  // When the cage is draped with the night cloth, settle calmly into slow-breathing sleep
  if (covered) {
    state.breathePhase += safeDt * 0.72;
    state.blinking = false;
    state.blinkElapsed = 0;
    if (state.actionKind !== 'rest') {
      state.actionKind = 'rest';
      state.actionElapsed = 0;
      state.actionDuration = 0;
      state.actionCooldown = 3.2;
    }
    return;
  }

  state.breathePhase += safeDt * 1.45;

  // 1. Periodic natural asymmetric eye blink with occasional lifelike double-blinks
  if (state.blinking) {
    state.blinkElapsed += safeDt;
    if (state.blinkElapsed >= BLINK_DURATION_SEC) {
      state.blinking = false;
      state.blinkElapsed = 0;
      if (!state.doubleBlinkPending && nextRand(state) < 0.28) {
        state.doubleBlinkPending = true;
        state.blinkTimer = randRange(state, 0.12, 0.18);
      } else {
        state.doubleBlinkPending = false;
        state.blinkTimer = randRange(state, 2.2, 4.8);
      }
    }
  } else {
    state.blinkTimer -= safeDt;
    if (state.blinkTimer <= 0) {
      state.blinking = true;
      state.blinkElapsed = 0;
      state.blinkCount += 1;
      if (state.doubleBlinkPending) {
        state.doubleBlinkCount += 1;
      }
    }
  }

  // 2. Intermittent rest -> occasional head tilt OR single perch hop -> long calm rest
  if (state.actionKind === 'rest') {
    state.actionCooldown -= safeDt;
    if (state.actionCooldown <= 0) {
      const roll = nextRand(state);
      if (roll < 0.65) {
        state.actionKind = 'tilt';
        state.actionElapsed = 0;
        state.actionDuration = randRange(state, 1.4, 2.2);
        const dir = nextRand(state) < 0.5 ? -1 : 1;
        state.tiltTargetZ = dir * randRange(state, 0.16, 0.27);
        state.tiltTargetY = dir * randRange(state, 0.12, 0.24);
        state.tiltCount += 1;
      } else {
        state.actionKind = 'hop';
        state.actionElapsed = 0;
        state.actionDuration = HOP_DURATION_SEC;
        state.hopFromX = state.perchX;
        const hopDir: 1 | -1 =
          state.perchX > 0.08 ? -1 : state.perchX < -0.08 ? 1 : nextRand(state) < 0.5 ? 1 : -1;
        const hopStep = randRange(state, 0.08, 0.15);
        state.hopToX = Math.max(
          -PERCH_HOP_LIMIT_X,
          Math.min(PERCH_HOP_LIMIT_X, state.perchX + hopDir * hopStep),
        );
        state.facingSign = hopDir;
        state.hopCount += 1;
      }
    }
  } else {
    state.actionElapsed += safeDt;
    if (state.actionElapsed >= state.actionDuration) {
      if (
        state.actionKind === 'hop' ||
        state.actionKind === 'peck' ||
        state.actionKind === 'preen'
      ) {
        state.perchX = state.hopToX;
      }
      const wasHop = state.actionKind === 'hop';
      state.actionKind = 'rest';
      state.actionElapsed = 0;
      state.actionDuration = 0;
      state.actionCooldown = wasHop ? randRange(state, 7.5, 13.5) : randRange(state, 4.8, 9.8);
    }
  }
}

export function evaluateWindowBirdPose(
  state: WindowBirdIdleState,
  reducedMotion: boolean,
  covered = false,
): WindowBirdPose {
  if (covered) {
    return {
      perchX: state.perchX,
      hopY: 0,
      bodyPitch: 0.1,
      headPitch: 0.34,
      headTiltZ: 0.14,
      headYawY: 0.28,
      blinkAmount: 1,
      wingSpread: 0,
      breatheScale: reducedMotion ? 1 : 1 + Math.sin(state.breathePhase) * 0.012,
      fluffAmount: 0.35,
      crestRaise: -0.22,
      tailPitch: -0.08,
      facingSign: state.facingSign,
      sleeping: true,
    };
  }

  if (reducedMotion) {
    return {
      perchX: 0,
      hopY: 0,
      bodyPitch: 0,
      headPitch: 0,
      headTiltZ: 0,
      headYawY: 0,
      blinkAmount: 0,
      wingSpread: 0,
      breatheScale: 1,
      fluffAmount: 0,
      crestRaise: 0,
      tailPitch: 0,
      facingSign: 1,
      sleeping: false,
    };
  }

  let blinkAmount = 0;
  if (state.blinking) {
    const u = Math.max(0, Math.min(1, state.blinkElapsed / BLINK_DURATION_SEC));
    blinkAmount = evaluateNaturalAvianBlink(u);
  }

  let perchX = state.perchX;
  let hopY = 0;
  let bodyPitch = 0;
  let headPitch = 0;
  let headTiltZ = 0;
  let headYawY = 0;
  let wingSpread = 0;
  let fluffAmount = 0;
  let crestRaise = 0;
  let tailPitch = Math.sin(state.breathePhase * 0.65) * 0.025;

  if (state.actionKind === 'tilt' && state.actionDuration > 0) {
    const u = Math.max(0, Math.min(1, state.actionElapsed / state.actionDuration));
    let env = 0;
    if (u < 0.25) {
      env = smoothstep01(u / 0.25);
    } else if (u < 0.72) {
      env = 1;
    } else {
      env = 1 - smoothstep01((u - 0.72) / 0.28);
    }
    headTiltZ = state.tiltTargetZ * env;
    headYawY = state.tiltTargetY * env;
    crestRaise = 0.14 * env;
  } else if (state.actionKind === 'hop' && state.actionDuration > 0) {
    const u = Math.max(0, Math.min(1, state.actionElapsed / state.actionDuration));
    const eased = smoothstep01(u);
    perchX = state.hopFromX + (state.hopToX - state.hopFromX) * eased;
    const arc = Math.sin(u * Math.PI);
    hopY = arc * HOP_MAX_ARC_Y;
    bodyPitch = (0.5 - u) * 0.22 * arc;
    wingSpread = arc * 0.28;
    tailPitch = arc * 0.16;
    crestRaise = arc * 0.18;
  } else if (state.actionKind === 'peck' && state.actionDuration > 0) {
    const u = Math.max(0, Math.min(1, state.actionElapsed / state.actionDuration));
    if (u < 0.2) {
      // Brisk happy hop toward the seed bowl
      const hu = u / 0.2;
      perchX = state.hopFromX + (state.hopToX - state.hopFromX) * smoothstep01(hu);
      hopY = Math.sin(hu * Math.PI) * (HOP_MAX_ARC_Y * 0.75);
      wingSpread = Math.sin(hu * Math.PI) * 0.22;
    } else {
      perchX = state.hopToX;
      // 3 crisp cheerful pecking dips followed by a proud happy head lift
      const pu = (u - 0.2) / 0.8;
      if (pu < 0.78) {
        const dip = Math.pow(Math.abs(Math.sin((pu / 0.78) * Math.PI * 3)), 1.35);
        bodyPitch = dip * 0.34;
        headPitch = dip * 0.44;
        headYawY = 0.26;
        tailPitch = dip * 0.28;
        crestRaise = 0.18 + dip * 0.12;
      } else {
        const lift = Math.sin(((pu - 0.78) / 0.22) * Math.PI);
        headPitch = -lift * 0.18;
        crestRaise = lift * 0.32;
        fluffAmount = lift * 0.25;
      }
    }
  } else if (state.actionKind === 'pet' && state.actionDuration > 0) {
    const u = Math.max(0, Math.min(1, state.actionElapsed / state.actionDuration));
    const env =
      u < 0.18
        ? smoothstep01(u / 0.18)
        : u < 0.78
          ? 1
          : 1 - smoothstep01((u - 0.78) / 0.22);
    // Blissful puffed downy feathers, closed eyes, warm side cheek-lean & gentle wing flutter
    fluffAmount = env * 0.92;
    blinkAmount = Math.max(blinkAmount, env * 0.92);
    headTiltZ = state.tiltTargetZ * env + Math.sin(u * Math.PI * 5) * 0.04 * env;
    headYawY = state.tiltTargetY * env;
    headPitch = 0.08 * env;
    bodyPitch = 0.05 * env;
    wingSpread = (0.08 + Math.abs(Math.sin(u * Math.PI * 7)) * 0.07) * env;
    crestRaise = 0.26 * env;
    tailPitch = Math.sin(u * Math.PI * 4) * 0.08 * env;
  } else if (state.actionKind === 'preen' && state.actionDuration > 0) {
    const u = Math.max(0, Math.min(1, state.actionElapsed / state.actionDuration));
    if (u < 0.22) {
      const hu = u / 0.22;
      perchX = state.hopFromX + (state.hopToX - state.hopFromX) * smoothstep01(hu);
      hopY = Math.sin(hu * Math.PI) * (HOP_MAX_ARC_Y * 0.7);
      wingSpread = Math.sin(hu * Math.PI) * 0.22;
    } else {
      perchX = state.hopToX;
      const ru = (u - 0.22) / 0.78;
      const shakeEnv = Math.sin(ru * Math.PI);
      const flutter = Math.sin(ru * Math.PI * 12);
      fluffAmount = shakeEnv * 0.72;
      wingSpread = (0.16 + Math.abs(flutter) * 0.24) * shakeEnv;
      headTiltZ = flutter * 0.18 * shakeEnv;
      headYawY = -0.32 * shakeEnv;
      headPitch = 0.14 * shakeEnv;
      crestRaise = 0.34 * shakeEnv;
      tailPitch = flutter * 0.16 * shakeEnv;
    }
  }

  const breatheScale = 1 + Math.sin(state.breathePhase) * 0.008;

  return {
    perchX,
    hopY,
    bodyPitch,
    headPitch,
    headTiltZ,
    headYawY,
    blinkAmount,
    wingSpread,
    breatheScale,
    fluffAmount,
    crestRaise,
    tailPitch,
    facingSign: state.facingSign,
    sleeping: false,
  };
}

// =========================================================================
// SMOOTH FEATHER-UNFURLING & GENTLE SWAYING ON BIRD WINDOW ACTIVATION
// =========================================================================

export interface FeatherActivationState {
  active: boolean;
  elapsed: number;
  duration: number;
  intensity: number;
  activationCount: number;
}

export interface FeatherActivationPose {
  readonly active: boolean;
  readonly progress: number;
  /** Soft downy plumage lift & shader fluff boost (0..0.85) */
  readonly fluffBoost: number;
  /** Graceful semi-unfurl opening of wings away from torso (0..0.44) */
  readonly wingUnfurl: number;
  /** Gentle phase-offset left/right wing swaying wave (radians) */
  readonly wingSwayLeft: number;
  readonly wingSwayRight: number;
  /** Smooth feather-blade cascade wave rippling through coverts, secondaries & primaries */
  readonly featherTipRipple: number;
  /** Soft tail fan opening (0..0.48) and gentle side-to-side sway (radians) */
  readonly tailFan: number;
  readonly tailSway: number;
  /** Delicate cockatiel crest plume fan & sway (0..0.42) */
  readonly crestFan: number;
  /** Subtle warm torso counter-sway roll (radians) */
  readonly bodySwayRoll: number;
}

export const FEATHER_ACTIVATION_DURATION_SEC = 2.65;

export function createFeatherActivationState(): FeatherActivationState {
  return {
    active: false,
    elapsed: 0,
    duration: FEATHER_ACTIVATION_DURATION_SEC,
    intensity: 0,
    activationCount: 0,
  };
}

/**
 * Triggers a silk-smooth feather-unfurling & gentle swaying greeting sequence whenever the
 * bird is activated at the window (focusing the bird view, uncovering the cage, opening the
 * bird HUD, or switching species).
 */
export function triggerFeatherActivation(
  state: FeatherActivationState,
  intensity = 1.0,
  reducedMotion = false,
): void {
  const safeIntensity = Number.isFinite(intensity) ? Math.max(0.25, Math.min(1.2, intensity)) : 1;
  state.activationCount += 1;
  if (reducedMotion) {
    state.active = false;
    state.elapsed = 0;
    state.intensity = 0;
    return;
  }
  state.active = true;
  state.elapsed = 0;
  state.duration = FEATHER_ACTIVATION_DURATION_SEC;
  state.intensity = safeIntensity;
}

export function stepFeatherActivation(
  state: FeatherActivationState,
  dt: number,
  reducedMotion: boolean,
  covered: boolean,
): void {
  if (reducedMotion || covered) {
    state.active = false;
    state.elapsed = 0;
    state.intensity = 0;
    return;
  }
  if (!state.active || !Number.isFinite(dt) || dt <= 0) return;
  const safeDt = Math.min(dt, 0.12);
  state.elapsed += safeDt;
  if (state.elapsed >= state.duration) {
    state.active = false;
    state.elapsed = state.duration;
    state.intensity = 0;
  }
}

export function evaluateFeatherActivationPose(
  state: FeatherActivationState,
  reducedMotion: boolean,
  covered: boolean,
): FeatherActivationPose {
  if (!state.active || reducedMotion || covered || state.duration <= 0 || state.intensity <= 0) {
    return {
      active: false,
      progress: 0,
      fluffBoost: 0,
      wingUnfurl: 0,
      wingSwayLeft: 0,
      wingSwayRight: 0,
      featherTipRipple: 0,
      tailFan: 0,
      tailSway: 0,
      crestFan: 0,
      bodySwayRoll: 0,
    };
  }

  const u = Math.max(0, Math.min(1, state.elapsed / state.duration));
  // C1-smooth rise (0..0.28), lush buoyant unfurl plateau (0.28..0.64), silk-smooth settle (0.64..1.0)
  const rise = smoothstep01(u / 0.28);
  const settle = u > 0.64 ? 1 - smoothstep01((u - 0.64) / 0.36) : 1;
  const env = rise * settle * state.intensity;

  // Multi-harmonic damped swaying wave for lifelike organic plumage ripple
  const t = state.elapsed;
  const primaryWave = Math.sin(t * 4.6) * 0.72 + Math.sin(t * 8.4 + 0.65) * 0.28;
  const counterWave = Math.sin(t * 4.6 - 0.55) * 0.72 + Math.sin(t * 8.4 + 0.1) * 0.28;
  const breathLift = 0.5 + 0.5 * Math.sin(u * Math.PI);

  return {
    active: true,
    progress: u,
    fluffBoost: Math.min(0.85, env * (0.58 + 0.18 * breathLift)),
    wingUnfurl: Math.min(0.46, env * (0.28 + 0.1 * Math.sin(u * Math.PI))),
    wingSwayLeft: primaryWave * 0.125 * env,
    wingSwayRight: counterWave * 0.125 * env,
    featherTipRipple: Math.sin(t * 5.8) * 0.16 * env,
    tailFan: Math.min(0.5, env * 0.42),
    tailSway: Math.sin(t * 3.8 + 0.35) * 0.11 * env,
    crestFan: Math.min(0.45, env * (0.34 + 0.08 * primaryWave)),
    bodySwayRoll: Math.sin(t * 3.1) * 0.048 * env,
  };
}

// =========================================================================
// INTERACTIVE FLOOR FEEDER SEED-SCATTER PHYSICS (PURE & DETERMINISTIC)
// =========================================================================

export type FloorSeedVariant = 'millet' | 'sunflower' | 'oat';

export interface FloorScatterSeed {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  spinSpeed: number;
  scale: number;
  variant: FloorSeedVariant;
  settled: boolean;
  delay: number;
}

export interface FloorSeedScatterPool {
  readonly seeds: FloorScatterSeed[];
  burstCount: number;
  active: boolean;
  rngState: number;
}

function nextScatterRand(pool: FloorSeedScatterPool): number {
  pool.rngState = (Math.imul(pool.rngState, 1664525) + 1013904223) >>> 0;
  return pool.rngState / 4294967296;
}

/**
 * Creates a deterministic pool of 3D grains (golden millet pearls, striped sunflower seeds,
 * and warm oat kernels) resting organically around the floor feeder lip on the cage tray.
 */
export function createFloorSeedScatterPool(
  count: number,
  originX: number,
  originZ: number,
  trayFloorY: number,
  maxTrayRadius: number,
  seed = 20261209,
): FloorSeedScatterPool {
  const safeCount = Math.max(8, Math.min(64, Math.floor(count)));
  const pool: FloorSeedScatterPool = {
    seeds: [],
    burstCount: 0,
    active: false,
    rngState: seed >>> 0 || 1,
  };

  const variants: readonly FloorSeedVariant[] = ['millet', 'millet', 'oat', 'sunflower'];
  const clampedMaxR = Math.max(0.18, maxTrayRadius - 0.03);

  for (let i = 0; i < safeCount; i++) {
    const ang = nextScatterRand(pool) * Math.PI * 2;
    const dist = 0.085 + nextScatterRand(pool) * 0.155;
    let sx = originX + Math.cos(ang) * dist;
    let sz = originZ + Math.sin(ang) * dist;
    const radial = Math.hypot(sx, sz);
    if (radial > clampedMaxR) {
      const k = clampedMaxR / radial;
      sx *= k;
      sz *= k;
    }
    pool.seeds.push({
      x: sx,
      y: trayFloorY + 0.0045,
      z: sz,
      vx: 0,
      vy: 0,
      vz: 0,
      rotX: (nextScatterRand(pool) - 0.5) * 0.3,
      rotY: nextScatterRand(pool) * Math.PI * 2,
      rotZ: (nextScatterRand(pool) - 0.5) * 0.3,
      spinSpeed: 0,
      scale: 0.85 + nextScatterRand(pool) * 0.35,
      variant: variants[i % variants.length],
      settled: true,
      delay: 0,
    });
  }

  return pool;
}

/**
 * Triggers a lively burst of seeds scattering outward from the floor feeder saucer,
 * tumbling with gravity and settling into a fresh organic scatter across the tray floor.
 */
export function triggerFloorSeedScatter(
  pool: FloorSeedScatterPool,
  originX: number,
  originZ: number,
  trayFloorY: number,
  maxTrayRadius: number,
  reducedMotion = false,
): void {
  pool.burstCount += 1;
  const clampedMaxR = Math.max(0.18, maxTrayRadius - 0.03);
  const rimHeight = trayFloorY + 0.044;

  if (reducedMotion) {
    pool.active = false;
    for (const s of pool.seeds) {
      const ang = nextScatterRand(pool) * Math.PI * 2;
      const dist = 0.08 + nextScatterRand(pool) * 0.22;
      let sx = originX + Math.cos(ang) * dist;
      let sz = originZ + Math.sin(ang) * dist;
      const r = Math.hypot(sx, sz);
      if (r > clampedMaxR) {
        sx = (sx / r) * clampedMaxR;
        sz = (sz / r) * clampedMaxR;
      }
      s.x = sx;
      s.y = trayFloorY + 0.0045;
      s.z = sz;
      s.vx = 0;
      s.vy = 0;
      s.vz = 0;
      s.rotX = 0;
      s.rotY = nextScatterRand(pool) * Math.PI * 2;
      s.rotZ = 0;
      s.spinSpeed = 0;
      s.settled = true;
      s.delay = 0;
    }
    return;
  }

  pool.active = true;
  for (let i = 0; i < pool.seeds.length; i++) {
    const s = pool.seeds[i];
    const ang = (i / pool.seeds.length) * Math.PI * 2 + (nextScatterRand(pool) - 0.5) * 0.55;
    const startR = 0.015 + nextScatterRand(pool) * 0.068;
    const speedR = 0.16 + nextScatterRand(pool) * 0.44;
    s.x = originX + Math.cos(ang) * startR;
    s.y = rimHeight + nextScatterRand(pool) * 0.025;
    s.z = originZ + Math.sin(ang) * startR;
    s.vx = Math.cos(ang) * speedR;
    s.vy = 0.42 + nextScatterRand(pool) * 0.52;
    s.vz = Math.sin(ang) * speedR;
    s.rotX = nextScatterRand(pool) * Math.PI;
    s.rotY = nextScatterRand(pool) * Math.PI * 2;
    s.rotZ = nextScatterRand(pool) * Math.PI;
    s.spinSpeed = 4.5 + nextScatterRand(pool) * 9.5;
    s.settled = false;
    s.delay = (i % 7) * 0.024;
  }
}

/**
 * Advances scattering seed parabolic arcs, tray floor bounces, friction, and cylindrical cage wall containment.
 */
export function stepFloorSeedScatter(
  pool: FloorSeedScatterPool,
  dt: number,
  trayFloorY: number,
  maxTrayRadius: number,
): boolean {
  if (!pool.active || !Number.isFinite(dt) || dt <= 0) return pool.active;
  const safeDt = Math.min(dt, 0.05);
  const gravity = 2.65;
  const floorRestY = trayFloorY + 0.0045;
  const maxR = Math.max(0.18, maxTrayRadius - 0.032);

  let anyMoving = false;
  for (const s of pool.seeds) {
    if (s.settled) continue;
    if (s.delay > 0) {
      s.delay = Math.max(0, s.delay - safeDt);
      anyMoving = true;
      continue;
    }

    s.vy -= gravity * safeDt;
    s.x += s.vx * safeDt;
    s.y += s.vy * safeDt;
    s.z += s.vz * safeDt;
    s.rotX += s.spinSpeed * safeDt;
    s.rotZ += s.spinSpeed * 0.65 * safeDt;

    // Contain strictly inside the circular cage tray rim with gentle elastic deflection
    const r = Math.hypot(s.x, s.z);
    if (r > maxR && r > 1e-5) {
      const nx = s.x / r;
      const nz = s.z / r;
      s.x = nx * maxR;
      s.z = nz * maxR;
      const radialDot = s.vx * nx + s.vz * nz;
      if (radialDot > 0) {
        s.vx -= 1.55 * radialDot * nx;
        s.vz -= 1.55 * radialDot * nz;
        s.vx *= 0.68;
        s.vz *= 0.68;
      }
    }

    // Bounce off the oiled-walnut / porcelain tray floor and settle smoothly
    if (s.y <= floorRestY) {
      s.y = floorRestY;
      if (Math.abs(s.vy) > 0.085) {
        s.vy = -s.vy * 0.34;
        s.vx *= 0.64;
        s.vz *= 0.64;
        s.spinSpeed *= 0.55;
      } else {
        s.vy = 0;
        s.vx *= Math.exp(-9.5 * safeDt);
        s.vz *= Math.exp(-9.5 * safeDt);
        s.spinSpeed *= Math.exp(-10 * safeDt);
        s.rotX *= Math.exp(-10 * safeDt);
        s.rotZ *= Math.exp(-10 * safeDt);
        if (Math.hypot(s.vx, s.vz) < 0.012) {
          s.vx = 0;
          s.vz = 0;
          s.rotX = 0;
          s.rotZ = 0;
          s.spinSpeed = 0;
          s.settled = true;
          continue;
        }
      }
    }
    anyMoving = true;
  }

  pool.active = anyMoving;
  return true;
}
