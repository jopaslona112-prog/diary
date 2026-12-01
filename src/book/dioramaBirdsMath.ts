import { DIORAMA_SKY_ENCLOSURE, TROY_DIORAMA_PLACEMENT } from './troyDioramaMath';
import type { WeatherLightingMood, WeatherOverlayMode } from './weatherOverlayMath';

export type DioramaBirdSpecies = 'gull' | 'eagle';

export interface DioramaBirdSpec {
  id: string;
  species: DioramaBirdSpecies;
  /** Center of the bird's flight path in diorama-local coordinates */
  centerX: number;
  centerY: number;
  centerZ: number;
  /** Elliptical / figure-8 horizontal radii */
  radiusX: number;
  radiusZ: number;
  /** Frequency multiplier on Z for graceful figure-8 loops (1 = oval, 2 = figure-8) */
  zHarmonic: number;
  /** Gentle vertical thermal undulation amplitude */
  bobAmpY: number;
  /** Orbit angular speed (rad/s) */
  angularSpeed: number;
  /** Direction (+1 CCW, -1 CW) */
  direction: 1 | -1;
  /** Initial orbital phase (rad) */
  phase: number;
  /** Wing flap frequency (rad/s) */
  flapSpeed: number;
  /** Scale relative to base miniature bird size */
  scale: number;
}

export interface DioramaBirdPose {
  x: number;
  y: number;
  z: number;
  /** Forward heading around Y axis (aligned to velocity tangent) */
  yaw: number;
  /** Climb / dive pitch angle (rad) */
  pitch: number;
  /** Centripetal banking roll into turns (rad) */
  roll: number;
  /** Inner wing root flap angle (rad, positive = upstroke) */
  innerWingAngle: number;
  /** Outer wingtip secondary flex angle (rad, phase-lagged behind inner wing) */
  outerWingAngle: number;
  /** Tail pitch counter-balance (rad) */
  tailPitch: number;
}

export interface DioramaBirdBounds {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  zMin: number;
  zMax: number;
}

/**
 * Strict diorama-local sky airspace for miniature soaring birds:
 * safely above Troy's watchtower banners (~0.78), strictly inside the brass sky enclosure,
 * and weaving gracefully beneath the top crown frame (skyTopY = 1.66).
 */
export const DIORAMA_BIRD_BOUNDS: DioramaBirdBounds = {
  xMin: -(TROY_DIORAMA_PLACEMENT.width * 0.5 - 0.16),
  xMax: TROY_DIORAMA_PLACEMENT.width * 0.5 - 0.16,
  yMin: 0.84,
  yMax: DIORAMA_SKY_ENCLOSURE.skyTopY - 0.14,
  zMin: -(TROY_DIORAMA_PLACEMENT.depth * 0.5 - 0.16),
  zMax: TROY_DIORAMA_PLACEMENT.depth * 0.5 - 0.16,
};

export interface DioramaBirdMoodPalette {
  gullBodyHex: number;
  gullWingTipHex: number;
  eagleBodyHex: number;
  eagleWingTipHex: number;
  beakHex: number;
}

export const DIORAMA_BIRD_MOOD_PALETTES: Record<WeatherLightingMood, DioramaBirdMoodPalette> = {
  lamp: {
    gullBodyHex: 0xf6efe6,
    gullWingTipHex: 0x3f4c5e,
    eagleBodyHex: 0x5c412d,
    eagleWingTipHex: 0x2c1d13,
    beakHex: 0xe6a83c,
  },
  daylight: {
    gullBodyHex: 0xffffff,
    gullWingTipHex: 0x45566c,
    eagleBodyHex: 0x694a33,
    eagleWingTipHex: 0x332217,
    beakHex: 0xf0b240,
  },
  twilight: {
    gullBodyHex: 0xd4dcf4,
    gullWingTipHex: 0x2e3954,
    eagleBodyHex: 0x44364a,
    eagleWingTipHex: 0x1f1929,
    beakHex: 0xd99b44,
  },
};

/**
 * Six sculpted Aegean coastal birds & soaring eagles circling across the sky above Troy:
 * white-and-slate Aegean gulls wheeling over the beach/ships & battlefield plain,
 * plus two darker Anatolian eagles soaring high above Pergamon citadel.
 */
export const DIORAMA_BIRD_SPECS: readonly DioramaBirdSpec[] = [
  {
    id: 'aegean-gull-1',
    species: 'gull',
    centerX: 0.24,
    centerY: 1.12,
    centerZ: -0.02,
    radiusX: 0.72,
    radiusZ: 0.54,
    zHarmonic: 1,
    bobAmpY: 0.065,
    angularSpeed: 0.54,
    direction: 1,
    phase: 0.3,
    flapSpeed: 8.6,
    scale: 1.04,
  },
  {
    id: 'aegean-gull-2',
    species: 'gull',
    centerX: 0.36,
    centerY: 1.02,
    centerZ: 0.14,
    radiusX: 0.62,
    radiusZ: 0.44,
    zHarmonic: 1,
    bobAmpY: 0.055,
    angularSpeed: 0.62,
    direction: 1,
    phase: 2.2,
    flapSpeed: 9.2,
    scale: 0.94,
  },
  {
    id: 'aegean-gull-3',
    species: 'gull',
    centerX: -0.04,
    centerY: 1.18,
    centerZ: -0.18,
    radiusX: 0.84,
    radiusZ: 0.42,
    zHarmonic: 2,
    bobAmpY: 0.058,
    angularSpeed: 0.46,
    direction: -1,
    phase: 4.1,
    flapSpeed: 8.1,
    scale: 0.98,
  },
  {
    id: 'aegean-gull-4',
    species: 'gull',
    centerX: 0.52,
    centerY: 0.96,
    centerZ: -0.26,
    radiusX: 0.48,
    radiusZ: 0.50,
    zHarmonic: 1,
    bobAmpY: 0.05,
    angularSpeed: 0.68,
    direction: -1,
    phase: 5.3,
    flapSpeed: 9.8,
    scale: 0.88,
  },
  {
    id: 'pergamon-eagle-1',
    species: 'eagle',
    centerX: -0.44,
    centerY: 1.32,
    centerZ: -0.10,
    radiusX: 0.66,
    radiusZ: 0.56,
    zHarmonic: 1,
    bobAmpY: 0.055,
    angularSpeed: 0.36,
    direction: 1,
    phase: 1.1,
    flapSpeed: 5.4,
    scale: 1.24,
  },
  {
    id: 'pergamon-eagle-2',
    species: 'eagle',
    centerX: -0.22,
    centerY: 1.26,
    centerZ: 0.16,
    radiusX: 0.74,
    radiusZ: 0.48,
    zHarmonic: 2,
    bobAmpY: 0.048,
    angularSpeed: 0.39,
    direction: -1,
    phase: 3.4,
    flapSpeed: 5.8,
    scale: 1.15,
  },
];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Evaluates a bird's 3D position, flight orientation (yaw, pitch, centripetal banking roll),
 * and organic two-joint wing flap/glide kinematics at `elapsedSec`.
 */
export function evaluateDioramaBirdPose(
  spec: DioramaBirdSpec,
  elapsedSec: number,
  weather: WeatherOverlayMode = 'none',
): DioramaBirdPose {
  const weatherDip = weather === 'none' ? 0 : -0.075;
  const weatherFlapBoost = weather === 'rain' ? 1.22 : weather === 'snow' ? 1.10 : 1.0;

  const w = spec.angularSpeed * spec.direction;
  const theta = elapsedSec * w + spec.phase;
  const hz = spec.zHarmonic;

  // Position along smooth closed orbital or figure-8 thermal curve
  const rawX = spec.centerX + Math.cos(theta) * spec.radiusX;
  const rawZ = spec.centerZ + Math.sin(theta * hz) * spec.radiusZ;
  const bobOmega = spec.angularSpeed * 1.6;
  const rawY =
    spec.centerY +
    weatherDip +
    Math.sin(elapsedSec * bobOmega + spec.phase * 1.7) * spec.bobAmpY;

  const x = clamp(rawX, DIORAMA_BIRD_BOUNDS.xMin, DIORAMA_BIRD_BOUNDS.xMax);
  const y = clamp(rawY, DIORAMA_BIRD_BOUNDS.yMin, DIORAMA_BIRD_BOUNDS.yMax);
  const z = clamp(rawZ, DIORAMA_BIRD_BOUNDS.zMin, DIORAMA_BIRD_BOUNDS.zMax);

  // Analytic velocity tangent (dx/dt, dy/dt, dz/dt) for crisp heading & pitch
  const vx = -Math.sin(theta) * spec.radiusX * w;
  const vz = Math.cos(theta * hz) * spec.radiusZ * w * hz;
  const vy = Math.cos(elapsedSec * bobOmega + spec.phase * 1.7) * spec.bobAmpY * bobOmega;

  // Analytic horizontal acceleration for natural inward banking roll during turns
  const ax = -Math.cos(theta) * spec.radiusX * w * w;
  const az = -Math.sin(theta * hz) * spec.radiusZ * w * w * hz * hz;

  const horizSpeed = Math.hypot(vx, vz) || 1e-4;
  // Local bird model faces +Z, so atan2(vx, vz) rotates +Z directly along velocity
  const yaw = Math.atan2(vx, vz);
  const pitch = clamp(-Math.atan2(vy, horizSpeed) * 0.72, -0.34, 0.34);

  // Signed lateral centripetal acceleration (cross product of forward & accel in XZ)
  const lateralAccel = (vz * ax - vx * az) / horizSpeed;
  const roll = clamp(lateralAccel * 0.58, -0.46, 0.46);

  // Organic alternating active flapping and brief soaring glides
  const glideCycle = Math.sin(elapsedSec * 0.65 + spec.phase * 2.1);
  // Eagles glide longer (~55% of cycle); gulls flap more actively (~75% of cycle)
  const glideThreshold = spec.species === 'eagle' ? -0.05 : -0.42;
  const flapEnvelope =
    glideCycle > glideThreshold
      ? clamp((glideCycle - glideThreshold) / 0.35, 0, 1)
      : 0.14;

  const flapPhase = elapsedSec * spec.flapSpeed * weatherFlapBoost + spec.phase * 3.1;
  const strokeAmp = spec.species === 'eagle' ? 0.52 : 0.64;
  const glideDihedral = spec.species === 'eagle' ? 0.14 : 0.10;

  const innerWingAngle = glideDihedral + Math.sin(flapPhase) * strokeAmp * flapEnvelope;
  // Outer wingtip trails inner wing by ~0.72 rad for lifelike feathered flex
  const outerWingAngle =
    -0.08 + Math.sin(flapPhase - 0.72) * (strokeAmp * 0.62) * flapEnvelope;

  const tailPitch = clamp(pitch * 0.5 - Math.sin(flapPhase) * 0.06 * flapEnvelope, -0.25, 0.25);

  return {
    x,
    y,
    z,
    yaw,
    pitch,
    roll,
    innerWingAngle,
    outerWingAngle,
    tailPitch,
  };
}
