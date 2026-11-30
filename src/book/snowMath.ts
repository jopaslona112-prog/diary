import { SHARED_EXTERIOR_ALIGNMENT } from './windowHarmonyMath';

export interface SnowBounds {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  zMin: number;
  zMax: number;
}

export interface SnowFieldData {
  count: number;
  bounds: SnowBounds;
  positions: Float32Array;
  speeds: Float32Array;
  drifts: Float32Array;
  phases: Float32Array;
  swayAmps: Float32Array;
  swayFreqs: Float32Array;
  sizes: Float32Array;
}

/**
 * Shared architectural coordinates for the cozy study room and winter window
 * positioned directly behind the writing desk (-Z).
 */
export const WINDOW_ROOM_BOUNDS = {
  deskBackZ: -2.02,
  wallFrontZ: -2.06,
  windowGlassZ: -2.50,
  windowSillY: 0.26,
  windowBottomY: 0.32,
  windowTopY: 3.88,
  windowLeftX: -1.96,
  windowRightX: 4.24,
  roomHalfWidth: 7.4,
  roomHeight: 5.8,
  deskWidth: 9.4,
  deskDepth: 4.65,
  leftWallMural: {
    centerX: -3.38,
    centerY: 1.24,
    width: 2.48,
    height: 1.86,
  },
  exteriorDiorama: {
    skyDomeRadius: 22,
    groundY: SHARED_EXTERIOR_ALIGNMENT.courtyardGroundY,
    groundNearZ: -2.25,
    groundFarZ: -22.0,
    groundWidth: 44,
    buildingZ: -8.35,
  },
  snowBounds: {
    xMin: -5.4,
    xMax: 7.8,
    yMin: -3.15,
    yMax: 6.8,
    zMin: -7.85,
    zMax: -2.74,
  } satisfies SnowBounds,
} as const;

/**
 * Simple deterministic PRNG (Mulberry32) so snowfall distribution is lush,
 * evenly layered in depth, and reproducible across runs and unit tests.
 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Creates a multi-depth 3D snowfield strictly behind the window glass (z < windowGlassZ).
 */
export function createSnowField(
  count: number = 280,
  bounds: SnowBounds = WINDOW_ROOM_BOUNDS.snowBounds,
  seed: number = 202612,
): SnowFieldData {
  const safeCount = Math.max(1, Math.floor(count));
  const rand = mulberry32(seed);

  const positions = new Float32Array(safeCount * 3);
  const speeds = new Float32Array(safeCount);
  const drifts = new Float32Array(safeCount);
  const phases = new Float32Array(safeCount);
  const swayAmps = new Float32Array(safeCount);
  const swayFreqs = new Float32Array(safeCount);
  const sizes = new Float32Array(safeCount);

  const spanX = bounds.xMax - bounds.xMin;
  const spanY = bounds.yMax - bounds.yMin;
  const spanZ = bounds.zMax - bounds.zMin;

  for (let i = 0; i < safeCount; i++) {
    const depthT = rand(); // 0 = far, 1 = close to window glass
    const x = bounds.xMin + rand() * spanX;
    const y = bounds.yMin + rand() * spanY;
    const z = bounds.zMin + depthT * spanZ;

    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;

    // Closer snowflakes appear slightly larger and fall gently faster for natural parallax
    speeds[i] = 0.34 + depthT * 0.34 + rand() * 0.16;
    drifts[i] = 0.08 + rand() * 0.16;
    phases[i] = rand() * Math.PI * 2;
    swayAmps[i] = 0.08 + rand() * 0.18;
    swayFreqs[i] = 0.7 + rand() * 0.9;
    sizes[i] = 0.65 + depthT * 0.65 + rand() * 0.25;
  }

  return {
    count: safeCount,
    bounds,
    positions,
    speeds,
    drifts,
    phases,
    swayAmps,
    swayFreqs,
    sizes,
  };
}

/**
 * Advances all snowflakes in place with smooth downward fall, gentle winter breeze,
 * sinusoidal flutter, and seamless toroidal wrapping inside the outdoor volume.
 */
export function stepSnowField(field: SnowFieldData, dt: number, elapsedSec: number): void {
  const safeDt = Math.max(0, Math.min(dt, 0.25));
  if (safeDt === 0) return;

  const { count, bounds, positions, speeds, drifts, phases, swayAmps, swayFreqs } = field;
  const spanX = bounds.xMax - bounds.xMin;
  const spanY = bounds.yMax - bounds.yMin;

  for (let i = 0; i < count; i++) {
    const idx = i * 3;
    const sway = Math.cos(elapsedSec * swayFreqs[i] + phases[i]) * swayAmps[i];
    let x = positions[idx] + (drifts[i] + sway) * safeDt;
    let y = positions[idx + 1] - speeds[i] * safeDt;

    if (y < bounds.yMin) {
      y += spanY * Math.ceil((bounds.yMin - y) / spanY);
    } else if (y > bounds.yMax) {
      y = bounds.yMax;
    }

    if (x > bounds.xMax) {
      x -= spanX * Math.ceil((x - bounds.xMax) / spanX);
    } else if (x < bounds.xMin) {
      x += spanX * Math.ceil((bounds.xMin - x) / spanX);
    }

    positions[idx] = x;
    positions[idx + 1] = y;
  }
}
