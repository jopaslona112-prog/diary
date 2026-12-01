import { DIORAMA_SKY_ENCLOSURE, TROY_DIORAMA_PLACEMENT } from './troyDioramaMath';
import type { ClashPointSpec } from './troyBattleEffectsMath';

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export type TroyAudioProximityState = 'muted' | 'silent' | 'distant' | 'near' | 'inside';

export interface DioramaSpatialAudioParams {
  distance: number;
  /** Normalized 0..1 proximity where 0 = silent across the room, 1 = inside the diorama */
  proximity: number;
  /** Master gain multiplier for diorama battle soundscape (0..1) */
  masterGain: number;
  /** Distance-driven LowPass cutoff (Hz): deeply muffled when distant, warmly clear up close */
  muffleCutoffHz: number;
  /** Stereo pan (-0.88..+0.88) of the diorama center relative to camera orientation */
  centerPan: number;
  /** Semantic proximity bucket for testing & state inspection */
  state: TroyAudioProximityState;
}

export interface DuelClashTrigger {
  pairId: string;
  worldX: number;
  worldY: number;
  worldZ: number;
  isHeroDuel: boolean;
  intensity: number;
}

/**
 * Spatial acoustic boundaries for the miniature Battle of Troy diorama.
 * Outside `silentDistance` (e.g. while reading the open diary at Studio/Reading presets),
 * diorama battle audio fades completely to zero so the study stays peaceful.
 */
export const TROY_AUDIO_CONFIG = {
  centerWorld: {
    x: TROY_DIORAMA_PLACEMENT.centerX,
    y: TROY_DIORAMA_PLACEMENT.baseHeight + 0.28,
    z: TROY_DIORAMA_PLACEMENT.centerZ,
  },
  /** Distance (world units) at or beyond which diorama battle audio is completely silent */
  silentDistance: 6.1,
  /** Distance where audio reaches full intimate miniature clarity (zoomed into diorama) */
  fullClarityDistance: 1.35,
  /** Muffled lowpass cutoff when barely audible from afar */
  minMuffleHz: 520,
  /** Warm miniature lowpass cutoff when zoomed right inside the diorama */
  maxMuffleHz: 2650,
  /** Melee cadence angular speed matching evaluateMeleeDuelKinematics (rad/s) */
  meleeOmega: 4.3,
} as const;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Computes distance from a camera position to the nearest point inside the Troy diorama's
 * 3D sky enclosure box (0 when camera is physically inside the diorama boundary!).
 */
export function computeDistanceToDioramaBox(cameraPos: Vec3Tuple): number {
  const halfW = TROY_DIORAMA_PLACEMENT.width * 0.5;
  const halfD = TROY_DIORAMA_PLACEMENT.depth * 0.5;
  const minX = TROY_DIORAMA_PLACEMENT.centerX - halfW;
  const maxX = TROY_DIORAMA_PLACEMENT.centerX + halfW;
  const minY = TROY_DIORAMA_PLACEMENT.baseHeight;
  const maxY = DIORAMA_SKY_ENCLOSURE.skyTopY;
  const minZ = TROY_DIORAMA_PLACEMENT.centerZ - halfD;
  const maxZ = TROY_DIORAMA_PLACEMENT.centerZ + halfD;

  const dx = Math.max(minX - cameraPos.x, 0, cameraPos.x - maxX);
  const dy = Math.max(minY - cameraPos.y, 0, cameraPos.y - maxY);
  const dz = Math.max(minZ - cameraPos.z, 0, cameraPos.z - maxZ);
  return Math.hypot(dx, dy, dz);
}

/**
 * Projects a 3D sound source position onto the listener's horizontal right axis
 * to compute natural stereo panning in [-0.88, +0.88].
 */
export function computeSpatialStereoPan(
  sourcePos: Vec3Tuple,
  cameraPos: Vec3Tuple,
  cameraRight: Vec3Tuple,
): number {
  const dx = sourcePos.x - cameraPos.x;
  const dy = sourcePos.y - cameraPos.y;
  const dz = sourcePos.z - cameraPos.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 1e-4) return 0;

  const invDist = 1 / dist;
  const dotRight = (dx * cameraRight.x + dy * cameraRight.y + dz * cameraRight.z) * invDist;
  return clamp(dotRight * 0.88, -0.88, 0.88);
}

/**
 * Evaluates spatial gain, distance muffling cutoff, stereo pan, and semantic proximity state
 * for the Battle of Troy diorama given the live camera position & orientation.
 */
export function computeDioramaSpatialAudioParams(
  cameraPos: Vec3Tuple,
  cameraRight: Vec3Tuple,
  enabled: boolean,
): DioramaSpatialAudioParams {
  const center = TROY_AUDIO_CONFIG.centerWorld;
  const centerDist = Math.hypot(
    cameraPos.x - center.x,
    cameraPos.y - center.y,
    cameraPos.z - center.z,
  );
  const boxDist = computeDistanceToDioramaBox(cameraPos);
  const centerPan = computeSpatialStereoPan(center, cameraPos, cameraRight);

  if (!enabled) {
    return {
      distance: centerDist,
      proximity: 0,
      masterGain: 0,
      muffleCutoffHz: TROY_AUDIO_CONFIG.minMuffleHz,
      centerPan,
      state: 'muted',
    };
  }

  if (centerDist >= TROY_AUDIO_CONFIG.silentDistance) {
    return {
      distance: centerDist,
      proximity: 0,
      masterGain: 0,
      muffleCutoffHz: TROY_AUDIO_CONFIG.minMuffleHz,
      centerPan,
      state: 'silent',
    };
  }

  // Smooth inverse-distance style perceptual rise as camera approaches and enters the diorama
  const linearT = clamp(
    (TROY_AUDIO_CONFIG.silentDistance - centerDist) /
      (TROY_AUDIO_CONFIG.silentDistance - TROY_AUDIO_CONFIG.fullClarityDistance),
    0,
    1,
  );
  // Extra intimate boost once camera approaches close to the diorama showcase box
  const proximity = smoothstep(0, 1, linearT);
  const masterGain = Math.pow(proximity, 1.45);
  const muffleCutoffHz =
    TROY_AUDIO_CONFIG.minMuffleHz +
    (TROY_AUDIO_CONFIG.maxMuffleHz - TROY_AUDIO_CONFIG.minMuffleHz) * Math.pow(proximity, 0.9);

  let state: TroyAudioProximityState;
  if (boxDist <= 0.85 || centerDist <= 2.35) {
    state = 'inside';
  } else if (centerDist <= 4.65) {
    state = 'near';
  } else {
    state = 'distant';
  }

  return {
    distance: centerDist,
    proximity,
    masterGain,
    muffleCutoffHz,
    centerPan,
    state,
  };
}

/**
 * Detects exact visual sword/spear clash peaks crossed by the 7 Troy melee duels
 * between `prevElapsedSec` and `elapsedSec`, returning world-space clash triggers
 * synchronized with the animated fighters and spark bursts.
 */
export function detectDuelClashCrossings(
  clashPoints: readonly ClashPointSpec[],
  prevElapsedSec: number,
  elapsedSec: number,
): DuelClashTrigger[] {
  if (elapsedSec <= prevElapsedSec) return [];

  const omega = TROY_AUDIO_CONFIG.meleeOmega;
  const triggers: DuelClashTrigger[] = [];

  for (let i = 0; i < clashPoints.length; i++) {
    const cp = clashPoints[i];
    // Peak strikes occur where sin(omega * t + phase) = ±1, i.e., theta = pi/2 + k*pi
    const prevIdx = Math.floor((prevElapsedSec * omega + cp.duelPhase - Math.PI * 0.5) / Math.PI);
    const currIdx = Math.floor((elapsedSec * omega + cp.duelPhase - Math.PI * 0.5) / Math.PI);

    if (currIdx > prevIdx) {
      const isHeroDuel = cp.pairId === 'hero-duel';
      triggers.push({
        pairId: cp.pairId,
        worldX: TROY_DIORAMA_PLACEMENT.centerX + cp.x,
        worldY: TROY_DIORAMA_PLACEMENT.baseHeight + 0.16,
        worldZ: TROY_DIORAMA_PLACEMENT.centerZ + cp.z,
        isHeroDuel,
        intensity: isHeroDuel ? 1.0 : 0.72 + ((i * 37) % 25) * 0.01,
      });
    }
  }

  return triggers;
}
