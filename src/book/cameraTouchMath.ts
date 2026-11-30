export interface TouchPoint2D {
  x: number;
  y: number;
}

export interface CameraControlLimits {
  minAzimuth: number;
  maxAzimuth: number;
  minPolar: number;
  maxPolar: number;
  minDistance: number;
  maxDistanceDesktop: number;
  maxDistancePortrait: number;
  targetXMin: number;
  targetXMax: number;
  targetYMin: number;
  targetYMax: number;
  targetZMin: number;
  targetZMax: number;
  camXMin: number;
  camXMax: number;
  camYMin: number;
  camYMax: number;
  camZMin: number;
  camZMax: number;
}

/**
 * Comfortable interior study-room camera bounds allowing effortless 1-finger and 2-finger
 * rotation across the entire panorama: left Troy diorama, center 3D book, back winter window,
 * plush figurine, and right winter window without clipping through any wall.
 */
export const CAMERA_CONTROL_LIMITS: CameraControlLimits = {
  minAzimuth: -Math.PI * 0.82,
  maxAzimuth: Math.PI * 0.82,
  minPolar: 0.08,
  maxPolar: Math.PI * 0.54,
  minDistance: 1.25,
  maxDistanceDesktop: 9.0,
  maxDistancePortrait: 13.4,
  targetXMin: -6.25,
  targetXMax: 6.85,
  targetYMin: 0.05,
  targetYMax: 2.55,
  targetZMin: -1.45,
  targetZMax: 3.65,
  camXMin: -6.85,
  camXMax: 6.72,
  camYMin: 0.55,
  camYMax: 7.8,
  camZMin: -1.51,
  camZMax: 8.2,
};

/**
 * Wraps an angular difference into [-PI, +PI].
 */
export function normalizeAngleDelta(delta: number): number {
  let d = delta;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Computes the incremental two-finger twist angle (radians) between consecutive pointer frames.
 * Applies a subtle deadzone and minimum finger separation so pure 2-finger panning or straight
 * pinch-zooming remains steady while deliberate two-finger rotation smoothly turns the camera.
 */
export function evaluateTwoFingerTwistDelta(
  prevA: TouchPoint2D,
  prevB: TouchPoint2D,
  currA: TouchPoint2D,
  currB: TouchPoint2D,
  minSpanPx: number = 28,
  deadzoneRad: number = 0.0025,
): number {
  const prevDx = prevB.x - prevA.x;
  const prevDy = prevB.y - prevA.y;
  const currDx = currB.x - currA.x;
  const currDy = currB.y - currA.y;

  const prevSpan = Math.hypot(prevDx, prevDy);
  const currSpan = Math.hypot(currDx, currDy);
  if (prevSpan < minSpanPx || currSpan < minSpanPx) {
    return 0;
  }

  const prevAngle = Math.atan2(prevDy, prevDx);
  const currAngle = Math.atan2(currDy, currDx);
  const rawDelta = normalizeAngleDelta(currAngle - prevAngle);

  // Reject impossible single-frame angle spikes (e.g., pointer ID swap)
  if (Math.abs(rawDelta) > 0.65) {
    return 0;
  }

  if (Math.abs(rawDelta) <= deadzoneRad) {
    return 0;
  }

  // Smoothly subtract deadzone so twist onset feels gentle without snapping
  return rawDelta > 0 ? rawDelta - deadzoneRad : rawDelta + deadzoneRad;
}

/**
 * Orbits a 3D camera position horizontally around a target point by `yawDelta` radians
 * while clamping the resulting Three.js OrbitControls azimuth angle (atan2(dx, dz))
 * cleanly inside [minAzimuth, maxAzimuth].
 */
export function orbitPositionAroundTargetYaw(
  camPos: readonly [number, number, number],
  targetPos: readonly [number, number, number],
  yawDelta: number,
  minAzimuth: number = CAMERA_CONTROL_LIMITS.minAzimuth,
  maxAzimuth: number = CAMERA_CONTROL_LIMITS.maxAzimuth,
): [number, number, number] {
  const dx = camPos[0] - targetPos[0];
  const dy = camPos[1] - targetPos[1];
  const dz = camPos[2] - targetPos[2];
  const horizRadius = Math.hypot(dx, dz);
  if (horizRadius < 1e-5 || Math.abs(yawDelta) < 1e-6) {
    return [camPos[0], camPos[1], camPos[2]];
  }

  const currentAzimuth = Math.atan2(dx, dz);
  const clampedAzimuth = Math.max(minAzimuth, Math.min(maxAzimuth, currentAzimuth + yawDelta));

  return [
    targetPos[0] + Math.sin(clampedAzimuth) * horizRadius,
    targetPos[1] + dy,
    targetPos[2] + Math.cos(clampedAzimuth) * horizRadius,
  ];
}
