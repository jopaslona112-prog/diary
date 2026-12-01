import { WINDOW_ROOM_BOUNDS } from './snowMath';
import { evaluateRightVistaCurveX, RIGHT_WINDOW_BOUNDS } from './rightWindowMath';
import { TWILIGHT_MOON_LAYOUT } from './twilightMoonMath';
import {
  evaluateRightPhotoRooflineV,
  evaluateVistaLandmarkY,
  SHARED_EXTERIOR_ALIGNMENT,
} from './windowHarmonyMath';

export interface TwilightStarFieldData {
  count: number;
  positions: Float32Array;
  sizes: Float32Array;
  phases: Float32Array;
  speeds: Float32Array;
  twinkleDepths: Float32Array;
  colors: Float32Array;
  /** 0 = pinpoint star, 1 = hero star with subtle 4-point scintillation shimmer */
  kinds: Float32Array;
  zoneCounts: {
    backWindow: number;
    rightWindow: number;
    upperDome: number;
  };
}

export interface TwilightStarsVisualState {
  visible: boolean;
  opacity: number;
  bloodBlend: number;
}

export const TWILIGHT_STARS_CONFIG = {
  backWindowCount: 150,
  rightWindowCount: 95,
  upperDomeCount: 115,
  moonClearanceRadius: TWILIGHT_MOON_LAYOUT.radius + 0.24,
  /** Right-window canvas metrics matching rightWindowBackdrop.ts */
  rightCanvasH: 864,
  rightSkyExtH: 120,
  rightPhotoH: 744,
  /** Astronomical winter-night star tint palette (linear-friendly sRGB [0..1]) */
  palette: [
    [0.82, 0.90, 1.0], // cool sapphire-white
    [0.95, 0.97, 1.0], // crisp winter diamond-white
    [0.86, 0.85, 1.0], // soft twilight periwinkle
    [1.0, 0.95, 0.84], // delicate warm champagne starlight
    [0.76, 0.87, 1.0], // icy winter blue star
  ] as readonly (readonly [number, number, number])[],
} as const;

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
 * Evaluates the minimum open-sky world Y elevation above the back panoramic apartment roof
 * ridge and the tall left evergreen spruce spire so stars never overlap solid silhouettes.
 */
export function evaluateBackWindowSkylineY(worldX: number): number {
  const roofRidgeY = evaluateVistaLandmarkY(
    SHARED_EXTERIOR_ALIGNMENT.backVistaCenterY,
    SHARED_EXTERIOR_ALIGNMENT.backVistaHeight,
    SHARED_EXTERIOR_ALIGNMENT.backRoofRidgeV,
  );
  // Base clearance cleanly above the snowy apartment roof cornice (~3.57)
  const baseRoofClearY = roofRidgeY + 0.22;

  // Tall evergreen spruce silhouette centered near u = 0.305 (worldX ~ -1.47)
  const treeCenterX =
    (WINDOW_ROOM_BOUNDS.windowLeftX + WINDOW_ROOM_BOUNDS.windowRightX) * 0.5 +
    0.55 +
    (0.305 - 0.5) * SHARED_EXTERIOR_ALIGNMENT.backVistaWidth;
  const treeDx = (worldX - treeCenterX) / 1.25;
  const spruceCanopyLift = Math.exp(-(treeDx * treeDx)) * 1.18;

  return baseRoofClearY + spruceCanopyLift;
}

/**
 * Evaluates the minimum open-sky world Y elevation above the right-wall apartment parapet
 * and winter courtyard branches using the exact harmonized right-window roofline curve.
 */
export function evaluateRightWindowSkylineY(worldZ: number): number {
  const halfW = RIGHT_WINDOW_BOUNDS.vistaWidthZ * 0.5;
  const u = Math.max(0, Math.min(1, (worldZ - RIGHT_WINDOW_BOUNDS.centerZ + halfW) / RIGHT_WINDOW_BOUNDS.vistaWidthZ));
  const roofVPhoto = evaluateRightPhotoRooflineV(u);
  const roofVFull =
    (TWILIGHT_STARS_CONFIG.rightSkyExtH + roofVPhoto * TWILIGHT_STARS_CONFIG.rightPhotoH) /
    TWILIGHT_STARS_CONFIG.rightCanvasH;
  const roofY = evaluateVistaLandmarkY(
    RIGHT_WINDOW_BOUNDS.vistaCenterY,
    RIGHT_WINDOW_BOUNDS.vistaHeightY,
    roofVFull,
  );
  // Keep stars comfortably above both the concrete parapet and the high bare winter branches on the right
  return Math.max(roofY + 0.44, 3.18);
}

/**
 * Checks whether a back-window sky point clears the circular twilight Moon disc.
 */
export function isClearOfTwilightMoon(
  worldX: number,
  worldY: number,
  clearanceRadius: number = TWILIGHT_STARS_CONFIG.moonClearanceRadius,
): boolean {
  const dx = worldX - TWILIGHT_MOON_LAYOUT.worldX;
  const dy = worldY - TWILIGHT_MOON_LAYOUT.worldY;
  return dx * dx + dy * dy >= clearanceRadius * clearanceRadius;
}

/**
 * Evaluates the soft dual-harmonic pulsating starlight intensity [~0.24..1.18]
 * mirroring the exact GLSL vertex shader formula for deterministic unit testing.
 */
export function evaluateStarTwinkleIntensity(
  elapsedSec: number,
  phase: number,
  speed: number,
  twinkleDepth: number,
): number {
  const waveA = 0.5 + 0.5 * Math.sin(elapsedSec * speed + phase);
  const waveB = 0.5 + 0.5 * Math.sin(elapsedSec * speed * 1.63 + phase * 2.17);
  const smoothWave = waveA * 0.68 + waveB * 0.32;
  // Soft cosine-like swell + subtle peak shimmer
  const shaped = smoothWave * smoothWave * (3 - 2 * smoothWave);
  const peakGlint = Math.pow(smoothWave, 4) * 0.24;
  return (1 - twinkleDepth) + twinkleDepth * shaped + peakGlint;
}

/**
 * Advances the twilight starfield's fade opacity and crimson Blood Moon blend factor
 * with frame-rate-independent exponential damping.
 */
export function stepTwilightStarsVisualState(
  prevOpacity: number,
  prevBloodBlend: number,
  twilightActive: boolean,
  bloodMoonActive: boolean,
  dt: number,
): TwilightStarsVisualState {
  const safeDt = Math.max(0, Math.min(dt, 0.25));
  const targetOpacity = twilightActive ? 1 : 0;
  const targetBlood = twilightActive && bloodMoonActive ? 1 : 0;

  const fadeRate = twilightActive ? 3.2 : 5.5;
  const fadeAlpha = 1 - Math.exp(-fadeRate * safeDt);
  const bloodAlpha = 1 - Math.exp(-4.6 * safeDt);

  const opacity = prevOpacity + (targetOpacity - prevOpacity) * fadeAlpha;
  const bloodBlend = prevBloodBlend + (targetBlood - prevBloodBlend) * bloodAlpha;

  return {
    visible: opacity > 0.002,
    opacity: opacity < 0.001 && !twilightActive ? 0 : opacity,
    bloodBlend,
  };
}

/**
 * Generates a unified deterministic 3D starfield spanning:
 * 1) Back panoramic window open twilight sky (curving smoothly in front of the vista backdrop,
 *    strictly above the apartment roofline & spruce spire, clearing the Moon disc),
 * 2) Right-wall winter window open twilight sky (strictly above its parapet & treeline), and
 * 3) High 360° upper sky dome hemisphere for upward camera orbits.
 */
export function createTwilightStarField(seed: number = 20261201): TwilightStarFieldData {
  const rand = mulberry32(seed);
  const backTarget = TWILIGHT_STARS_CONFIG.backWindowCount;
  const rightTarget = TWILIGHT_STARS_CONFIG.rightWindowCount;
  const domeTarget = TWILIGHT_STARS_CONFIG.upperDomeCount;
  const totalCount = backTarget + rightTarget + domeTarget;

  const positions = new Float32Array(totalCount * 3);
  const sizes = new Float32Array(totalCount);
  const phases = new Float32Array(totalCount);
  const speeds = new Float32Array(totalCount);
  const twinkleDepths = new Float32Array(totalCount);
  const colors = new Float32Array(totalCount * 3);
  const kinds = new Float32Array(totalCount);

  const palette = TWILIGHT_STARS_CONFIG.palette;
  const windowCenterX = (WINDOW_ROOM_BOUNDS.windowLeftX + WINDOW_ROOM_BOUNDS.windowRightX) * 0.5;
  const backVistaCenterX = windowCenterX + 0.55;
  const backVistaHalfW = SHARED_EXTERIOR_ALIGNMENT.backVistaWidth * 0.5;
  const backBaseZ = WINDOW_ROOM_BOUNDS.exteriorDiorama.buildingZ + 0.27; // -8.08 (behind Moon at -7.85, in front of vista at -8.35)

  let idx = 0;
  const writeStar = (x: number, y: number, z: number, sizeScale: number = 1) => {
    const p3 = idx * 3;
    positions[p3] = x;
    positions[p3 + 1] = y;
    positions[p3 + 2] = z;

    const tier = rand();
    const isHero = tier > 0.82;
    kinds[idx] = isHero ? 1.0 : 0.0;
    sizes[idx] = (isHero ? 0.50 + rand() * 0.26 : 0.24 + rand() * 0.24) * sizeScale;
    phases[idx] = rand() * Math.PI * 2;
    speeds[idx] = isHero ? 0.95 + rand() * 1.15 : 1.15 + rand() * 1.55;
    twinkleDepths[idx] = isHero ? 0.44 + rand() * 0.28 : 0.36 + rand() * 0.36;

    const tint = palette[Math.floor(rand() * palette.length) % palette.length];
    const brightness = isHero ? 0.92 + rand() * 0.08 : 0.66 + rand() * 0.30;
    colors[p3] = tint[0] * brightness;
    colors[p3 + 1] = tint[1] * brightness;
    colors[p3 + 2] = tint[2] * brightness;

    idx++;
  };

  // 1. Back panoramic window sky field (x in [-5.2, 7.6], y in [skylineY, 6.75])
  let backPlaced = 0;
  let guard = 0;
  while (backPlaced < backTarget && guard < backTarget * 12) {
    guard++;
    const x = -5.2 + rand() * 12.8;
    const minY = evaluateBackWindowSkylineY(x);
    const maxY = 6.75;
    if (minY >= maxY - 0.08) continue;

    // Bias slightly toward the lower-mid visible upper-pane sky so Moon & studio views feel rich
    const uY = Math.pow(rand(), 1.12);
    const y = minY + uY * (maxY - minY);
    if (!isClearOfTwilightMoon(x, y)) continue;

    const nx = Math.max(-1, Math.min(1, (x - backVistaCenterX) / backVistaHalfW));
    const z = backBaseZ + nx * nx * 0.88 - rand() * 0.14;
    writeStar(x, y, z, 1.0);
    backPlaced++;
  }

  // 2. Right-wall winter window sky field (z in [-4.8, 7.2], y in [skylineY, 6.55])
  let rightPlaced = 0;
  guard = 0;
  while (rightPlaced < rightTarget && guard < rightTarget * 10) {
    guard++;
    const z = -4.8 + rand() * 12.0;
    const minY = evaluateRightWindowSkylineY(z);
    const maxY = 6.55;
    if (minY >= maxY - 0.08) continue;

    const uY = Math.pow(rand(), 1.1);
    const y = minY + uY * (maxY - minY);

    const halfW = RIGHT_WINDOW_BOUNDS.vistaWidthZ * 0.5;
    const u = Math.max(0, Math.min(1, (z - RIGHT_WINDOW_BOUNDS.centerZ + halfW) / RIGHT_WINDOW_BOUNDS.vistaWidthZ));
    const curveX = evaluateRightVistaCurveX(u, RIGHT_WINDOW_BOUNDS.vistaDistanceX, RIGHT_WINDOW_BOUNDS.vistaCurveDepth);
    const x = curveX - 0.42 + rand() * 0.14;
    writeStar(x, y, z, 1.05);
    rightPlaced++;
  }

  // 3. High 360° upper sky dome hemisphere (elevations strictly above the courtyard vistas)
  const domeRadius = WINDOW_ROOM_BOUNDS.exteriorDiorama.skyDomeRadius - 1.1;
  const domeCenterX = windowCenterX;
  const domeCenterY = 1.2;
  const domeCenterZ = WINDOW_ROOM_BOUNDS.windowGlassZ;
  let domePlaced = 0;
  for (let i = 0; i < domeTarget; i++) {
    const theta = rand() * Math.PI * 2;
    // Polar angle from zenith (0.14..1.18 rad -> y roughly 9.2..21.8, strictly in high open sky)
    const cosPhi = 0.34 + rand() * 0.65;
    const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));
    const x = domeCenterX + domeRadius * sinPhi * Math.cos(theta);
    const y = domeCenterY + domeRadius * cosPhi;
    const z = domeCenterZ + domeRadius * sinPhi * Math.sin(theta);
    writeStar(x, y, z, 1.55);
    domePlaced++;
  }

  const finalCount = idx;
  return {
    count: finalCount,
    positions: positions.subarray(0, finalCount * 3),
    sizes: sizes.subarray(0, finalCount),
    phases: phases.subarray(0, finalCount),
    speeds: speeds.subarray(0, finalCount),
    twinkleDepths: twinkleDepths.subarray(0, finalCount),
    colors: colors.subarray(0, finalCount * 3),
    kinds: kinds.subarray(0, finalCount),
    zoneCounts: {
      backWindow: backPlaced,
      rightWindow: rightPlaced,
      upperDome: domePlaced,
    },
  };
}
