import { SHARED_EXTERIOR_ALIGNMENT } from './windowHarmonyMath';

export type TwilightOwlState = 'away' | 'arriving' | 'perched' | 'departing';

export interface StreetlampLayout {
  poleBaseX: number;
  poleBaseY: number;
  poleBaseZ: number;
  poleHeight: number;
  lanternOffsetX: number;
  lanternOffsetY: number;
  lanternOffsetZ: number;
  /** Exact world-space perch point atop the streetlamp's snow-capped lantern hood */
  perchWorldX: number;
  perchWorldY: number;
  perchWorldZ: number;
}

/**
 * Shared placement of the outdoor Russian courtyard cast-iron streetlamp (фонарь) so it stands
 * cleanly visible through the main panoramic window bay (unobstructed by mullions, transom,
 * curtains, or windowsill candles) and gives the twilight owl an exact zero-gap landing perch.
 */
export const STREETLAMP_LAYOUT: StreetlampLayout = (() => {
  const poleBaseX = 2.84;
  const poleBaseY = SHARED_EXTERIOR_ALIGNMENT.courtyardGroundY - 0.04;
  const poleBaseZ = -4.45;
  const poleHeight = 2.12;
  const lanternOffsetX = -0.58;
  const lanternOffsetY = poleHeight + 0.12;
  const lanternOffsetZ = 0.10;
  // Hood sits at lanternOffsetY + 0.07 (cone h=0.14), snow cap sits at +0.11 (cone h=0.08 -> apex at +0.15)
  const perchOffsetY = lanternOffsetY + 0.14;

  return {
    poleBaseX,
    poleBaseY,
    poleBaseZ,
    poleHeight,
    lanternOffsetX,
    lanternOffsetY,
    lanternOffsetZ,
    perchWorldX: poleBaseX + lanternOffsetX,
    perchWorldY: poleBaseY + perchOffsetY,
    perchWorldZ: poleBaseZ + lanternOffsetZ,
  };
})();

export interface OwlFlightStateData {
  state: TwilightOwlState;
  /** Normalized progress 0..1 along current arriving/departing flight trajectory */
  flightProgress: number;
  /** True when the scene lighting mood is twilight and owl should arrive/perch */
  targetTwilight: boolean;
}

export interface TwilightOwlPose {
  visible: boolean;
  state: TwilightOwlState;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  /** 0 = wings spread wide in flight, 1 = wings folded snugly while perched */
  wingFold: number;
  /** Flapping angle while airborne (rad) */
  wingFlapAngle: number;
  /** Expressive perched owl head swivel around Y (rad) */
  headYaw: number;
  /** Subtle inquisitive owl head tilt around Z (rad) */
  headTilt: number;
  /** Luminous glowing golden-amber eye intensity (0 = away, ~1..1.35 = glowing in twilight) */
  eyeGlowIntensity: number;
  /** Natural eyelid openness (1 = open, 0 = brief blink) */
  eyeOpenFactor: number;
}

export const OWL_FLIGHT_CONFIG = {
  /** Flight arrival duration in seconds */
  arriveDurationSec: 1.85,
  /** Flight departure duration in seconds */
  departDurationSec: 1.45,
  /** High snowy twilight approach origin outside the upper-left window */
  arriveStart: { x: -2.45, y: 2.55, z: -6.85 },
  arriveCtrl1: { x: -0.45, y: 2.05, z: -5.55 },
  arriveCtrl2: { x: 1.45, y: 1.25, z: -4.05 },
  /** Graceful upward departure sweep into the upper-right sky */
  departCtrl1: { x: 3.15, y: 1.55, z: -4.65 },
  departCtrl2: { x: 4.95, y: 2.55, z: -6.05 },
  departEnd: { x: 7.45, y: 3.85, z: -7.75 },
  /** Perched yaw angled toward the cozy study window (+Z, slightly -X toward studio camera) */
  perchedYaw: -0.34,
} as const;

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function cubicBezier1D(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const u = 1 - t;
  return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
}

function cubicBezierDeriv1D(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const u = 1 - t;
  return 3 * u * u * (p1 - p0) + 6 * u * t * (p2 - p1) + 3 * t * t * (p3 - p2);
}

/**
 * Advances the twilight owl finite state machine smoothly given `dt` and whether
 * the active lighting mood is `'twilight'`.
 */
export function stepTwilightOwlState(
  prev: OwlFlightStateData,
  isTwilight: boolean,
  dt: number,
): OwlFlightStateData {
  const safeDt = Math.max(0, Math.min(dt, 0.25));
  let { state, flightProgress } = prev;

  if (isTwilight) {
    if (state === 'away') {
      state = 'arriving';
      flightProgress = 0;
    } else if (state === 'departing') {
      // Turn right back toward the lamp cleanly from current altitude progress
      state = 'arriving';
      flightProgress = clamp01(1 - flightProgress);
    }

    if (state === 'arriving') {
      flightProgress = clamp01(flightProgress + safeDt / OWL_FLIGHT_CONFIG.arriveDurationSec);
      if (flightProgress >= 1) {
        state = 'perched';
        flightProgress = 1;
      }
    }
  } else {
    if (state === 'perched') {
      state = 'departing';
      flightProgress = 0;
    } else if (state === 'arriving') {
      state = 'departing';
      flightProgress = clamp01(1 - flightProgress);
    }

    if (state === 'departing') {
      flightProgress = clamp01(flightProgress + safeDt / OWL_FLIGHT_CONFIG.departDurationSec);
      if (flightProgress >= 1) {
        state = 'away';
        flightProgress = 0;
      }
    }
  }

  return {
    state,
    flightProgress,
    targetTwilight: isTwilight,
  };
}

/**
 * Evaluates exact 3D position, flight/perch orientation, wing fold & flap kinematics,
 * inquisitive owl head movement, and glowing golden-amber eye intensity.
 */
export function evaluateTwilightOwlPose(
  flight: OwlFlightStateData,
  elapsedSec: number,
): TwilightOwlPose {
  const perchX = STREETLAMP_LAYOUT.perchWorldX;
  const perchY = STREETLAMP_LAYOUT.perchWorldY;
  const perchZ = STREETLAMP_LAYOUT.perchWorldZ;

  if (flight.state === 'away') {
    return {
      visible: false,
      state: 'away',
      x: OWL_FLIGHT_CONFIG.arriveStart.x,
      y: OWL_FLIGHT_CONFIG.arriveStart.y,
      z: OWL_FLIGHT_CONFIG.arriveStart.z,
      yaw: 0,
      pitch: 0,
      roll: 0,
      wingFold: 0,
      wingFlapAngle: 0,
      headYaw: 0,
      headTilt: 0,
      eyeGlowIntensity: 0,
      eyeOpenFactor: 1,
    };
  }

  // Subtle organic blink once every ~5.4 seconds (brief 0.14s blink)
  const blinkCycle = elapsedSec % 5.4;
  const eyeOpenFactor =
    blinkCycle > 5.26 ? Math.abs(Math.cos(((blinkCycle - 5.26) / 0.14) * Math.PI)) : 1.0;

  if (flight.state === 'perched') {
    const breathBob = Math.sin(elapsedSec * 2.1) * 0.008;
    // Alert, gentle nocturnal owl head scan looking into the window and scanning the yard
    const headYaw =
      Math.sin(elapsedSec * 0.62) * 0.34 + Math.sin(elapsedSec * 1.35 + 0.8) * 0.08;
    const headTilt = Math.sin(elapsedSec * 0.48 + 1.1) * 0.11;
    // Vivid, steady golden-amber eye gleam with subtle magical shimmer
    const eyeGlowIntensity = (1.12 + Math.sin(elapsedSec * 2.8) * 0.12) * (0.25 + 0.75 * eyeOpenFactor);

    return {
      visible: true,
      state: 'perched',
      x: perchX,
      y: perchY + breathBob,
      z: perchZ,
      yaw: OWL_FLIGHT_CONFIG.perchedYaw,
      pitch: 0.02 + Math.sin(elapsedSec * 2.1) * 0.015,
      roll: 0,
      wingFold: 1,
      wingFlapAngle: 0,
      headYaw,
      headTilt,
      eyeGlowIntensity,
      eyeOpenFactor,
    };
  }

  if (flight.state === 'arriving') {
    // Ease-out deceleration for authentic owl landing flare onto the streetlamp
    const rawT = clamp01(flight.flightProgress);
    const t = 1 - Math.pow(1 - rawT, 2.2);
    const p0 = OWL_FLIGHT_CONFIG.arriveStart;
    const p1 = OWL_FLIGHT_CONFIG.arriveCtrl1;
    const p2 = OWL_FLIGHT_CONFIG.arriveCtrl2;

    const x = cubicBezier1D(p0.x, p1.x, p2.x, perchX, t);
    const y = cubicBezier1D(p0.y, p1.y, p2.y, perchY, t);
    const z = cubicBezier1D(p0.z, p1.z, p2.z, perchZ, t);

    const dx = cubicBezierDeriv1D(p0.x, p1.x, p2.x, perchX, t);
    const dy = cubicBezierDeriv1D(p0.y, p1.y, p2.y, perchY, t);
    const dz = cubicBezierDeriv1D(p0.z, p1.z, p2.z, perchZ, t);

    const flightYaw = Math.atan2(dx, dz);
    // Smoothly pivot toward the window during final 28% landing flare
    const landBlend = clamp01((rawT - 0.72) / 0.28);
    const smoothLand = landBlend * landBlend * (3 - 2 * landBlend);
    const yaw = flightYaw + (OWL_FLIGHT_CONFIG.perchedYaw - flightYaw) * smoothLand;

    // Gentle forward pitch in flight, pitching upright for touchdown flare right before landing
    const flightPitch = Math.max(-0.35, Math.min(0.45, -Math.atan2(dy, Math.hypot(dx, dz) || 1) * 0.55));
    const flarePitch = Math.sin(smoothLand * Math.PI) * -0.26;
    const pitch = flightPitch * (1 - smoothLand) + flarePitch;
    const roll = (1 - smoothLand) * -0.18 * Math.sin(rawT * Math.PI);

    // Wide rhythmic silent owl wingbeats that fold snugly as talons touch the lantern
    const wingFold = smoothLand;
    const wingFlapAngle = Math.sin(elapsedSec * 9.5) * 0.72 * (1 - smoothLand * 0.85);
    const eyeGlowIntensity = (0.75 + 0.42 * rawT) * (0.25 + 0.75 * eyeOpenFactor);

    return {
      visible: true,
      state: 'arriving',
      x,
      y,
      z,
      yaw,
      pitch,
      roll,
      wingFold,
      wingFlapAngle,
      headYaw: 0,
      headTilt: 0,
      eyeGlowIntensity,
      eyeOpenFactor,
    };
  }

  // Departing: graceful wing-spread lift-off into the upper-right sky
  const rawT = clamp01(flight.flightProgress);
  const t = rawT * rawT * (3 - 2 * rawT);
  const p1 = OWL_FLIGHT_CONFIG.departCtrl1;
  const p2 = OWL_FLIGHT_CONFIG.departCtrl2;
  const p3 = OWL_FLIGHT_CONFIG.departEnd;

  const x = cubicBezier1D(perchX, p1.x, p2.x, p3.x, t);
  const y = cubicBezier1D(perchY, p1.y, p2.y, p3.y, t);
  const z = cubicBezier1D(perchZ, p1.z, p2.z, p3.z, t);

  const dx = cubicBezierDeriv1D(perchX, p1.x, p2.x, p3.x, t);
  const dy = cubicBezierDeriv1D(perchY, p1.y, p2.y, p3.y, t);
  const dz = cubicBezierDeriv1D(perchZ, p1.z, p2.z, p3.z, t);

  const launchBlend = clamp01(rawT / 0.24);
  const flightYaw = Math.atan2(dx, dz);
  const yaw = OWL_FLIGHT_CONFIG.perchedYaw + (flightYaw - OWL_FLIGHT_CONFIG.perchedYaw) * launchBlend;
  const pitch = Math.max(-0.42, Math.min(0.32, -Math.atan2(dy, Math.hypot(dx, dz) || 1) * 0.55));
  const roll = Math.sin(rawT * Math.PI) * 0.22;
  const wingFold = 1 - launchBlend;
  const wingFlapAngle = Math.sin(elapsedSec * 10.2) * 0.78 * launchBlend;
  const eyeGlowIntensity = Math.max(0, 1 - rawT * 1.4);

  return {
    visible: true,
    state: 'departing',
    x,
    y,
    z,
    yaw,
    pitch,
    roll,
    wingFold,
    wingFlapAngle,
    headYaw: 0,
    headTilt: 0,
    eyeGlowIntensity,
    eyeOpenFactor,
  };
}
