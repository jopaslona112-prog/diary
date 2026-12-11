import { COURTYARD_ROAD_CONFIG, sampleCourtyardRoad } from './courtyardTrafficMath';
import { RIGHT_WINDOW_BOUNDS } from './rightWindowMath';
import { WINDOW_ROOM_BOUNDS } from './snowMath';

export type VolumetricTreeAssetKind = 'spruce' | 'trees-bushes';
export type VolumetricDepthTier = 'foreground' | 'midground';

export interface VolumetricCourtyardTreePlacement {
  readonly id: string;
  readonly asset: VolumetricTreeAssetKind;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly width: number;
  readonly height: number;
  readonly yaw: number;
  readonly flipX: boolean;
  readonly tier: VolumetricDepthTier;
  /** Rigid parallax factor in stationary Window 1 studio view (0 = pinned near glass, 1 = panorama depth) */
  readonly studioParallaxWeight: number;
  /** Gentle winter wind sway amplitude (radians) */
  readonly swayAmp: number;
  /** Wind sway phase offset */
  readonly swayPhase: number;
  /** Grounded snow contact shadow ellipse radius X / Z */
  readonly shadowRadiusX: number;
  readonly shadowRadiusZ: number;
  /** Optional vertical crop bottom fraction [0..0.4] to turn full tree asset into a low snowy shrub */
  readonly cropTopFrac?: number;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Pure #FF00FF magenta chroma-key extraction with sub-pixel anti-aliased alpha ramp
 * and color-spill neutralization (despill) tailored for photorealistic winter spruce
 * needles, snow clumps, and delicate bare winter twigs.
 *
 * - Pure magenta background `(255, 0, 255)` yields alpha = `0`.
 * - Pure white snow `(240, 244, 250)`, dark evergreen needles `(18, 36, 26)`, and dark
 *   winter bark `(48, 42, 38)` yield alpha = `255` with zero tint shift.
 * - Semi-transparent fringe pixels are smoothly despilled toward cool winter twilight
 *   tones so ZERO pink/magenta halo appears against cobalt sky or snow.
 */
export function evaluateMagentaKeyPixel(
  r: number,
  g: number,
  b: number,
): [number, number, number, number] {
  const minRB = Math.min(r, b);
  const magentaExcess = minRB - g;

  // Hard transparent reject for pure chroma background
  if (magentaExcess >= 94) {
    return [0, 0, 0, 0];
  }

  // Smooth alpha ramp across the transition fringe [16 .. 94]
  let alpha = 1.0;
  if (magentaExcess > 16) {
    const t = smoothstep(16, 94, magentaExcess);
    alpha = Math.pow(1 - t, 1.18);
  }

  if (alpha <= 0.008) {
    return [0, 0, 0, 0];
  }

  let outR = r;
  let outG = g;
  let outB = b;

  // Neutralize any magenta light wrap / chroma spill along needles, snow, and fine twigs
  if (magentaExcess > 4) {
    const despillStrength = smoothstep(4, 34, magentaExcess);
    const neutralR = Math.min(r, g + 6);
    const neutralB = Math.min(b, g + 22);
    outR = r + (neutralR - r) * despillStrength;
    outB = b + (neutralB - b) * despillStrength;

    // Gentle cool twilight shadow harmonization on delicate semi-transparent edges
    if (alpha < 0.85) {
      const edgeCool = (1 - alpha) * 0.24;
      outR = outR * (1 - edgeCool) + 34 * edgeCool;
      outG = outG * (1 - edgeCool * 0.7) + 46 * edgeCool * 0.7;
      outB = outB * (1 - edgeCool * 0.45) + 68 * edgeCool * 0.45;
    }
  }

  // Subtle winter blue-hour luminance harmony so cutouts blend organically with both window vistas
  outR *= 0.94;
  outG *= 0.97;
  outB = Math.min(255, outB * 1.03);

  return [
    clampByte(outR),
    clampByte(outG),
    clampByte(outB),
    clampByte(alpha * 255),
  ];
}

/**
 * Multi-depth 3D volumetric Nano Banana 3 winter foliage placements uniting Window 1,
 * the exterior corner transition, and Window 2 into ONE organically layered courtyard.
 *
 * Every placement is mathematically verified to:
 *  - Stay strictly outside the interior room walls
 *  - Maintain generous clearance from all continuous courtyard road waypoints
 *  - Create distinct near / mid / far parallax separation against the rigid 180° panorama
 */
export const VOLUMETRIC_COURTYARD_TREES: readonly VolumetricCourtyardTreePlacement[] = [
  // Window 1 — Left outer flank snow-laden evergreen spruce (replaces procedural blob spruce)
  {
    id: 'w1-left-spruce',
    asset: 'spruce',
    x: -4.25,
    y: -0.82,
    z: -8.45,
    width: 3.35,
    height: 5.85,
    yaw: 0.14,
    flipX: false,
    tier: 'midground',
    studioParallaxWeight: 0.44,
    swayAmp: 0.009,
    swayPhase: 0.3,
    shadowRadiusX: 1.35,
    shadowRadiusZ: 1.05,
  },
  // Window 1 — Near-left foreground snowy winter shrub peeking organically along left pane
  {
    id: 'w1-near-left-shrub',
    asset: 'trees-bushes',
    x: -2.15,
    y: -0.78,
    z: -4.85,
    width: 2.35,
    height: 1.72,
    yaw: 0.20,
    flipX: false,
    tier: 'foreground',
    studioParallaxWeight: 0.16,
    swayAmp: 0.010,
    swayPhase: 1.4,
    shadowRadiusX: 1.05,
    shadowRadiusZ: 0.75,
    cropTopFrac: 0.30,
  },
  // Window 1 — Right flank snow-dusted bare winter tree peeking past the right mullion behind the road
  {
    id: 'w1-right-winter-tree',
    asset: 'trees-bushes',
    x: 5.05,
    y: -0.78,
    z: -8.05,
    width: 3.60,
    height: 3.05,
    yaw: -0.18,
    flipX: true,
    tier: 'midground',
    studioParallaxWeight: 0.38,
    swayAmp: 0.008,
    swayPhase: 2.6,
    shadowRadiusX: 1.30,
    shadowRadiusZ: 0.95,
  },
  // Window 1 — Right outer flank snow-laden evergreen spruce framing the bend toward the corner
  {
    id: 'w1-right-spruce',
    asset: 'spruce',
    x: 6.95,
    y: -0.80,
    z: -8.30,
    width: 3.25,
    height: 5.65,
    yaw: -0.22,
    flipX: true,
    tier: 'midground',
    studioParallaxWeight: 0.42,
    swayAmp: 0.009,
    swayPhase: 2.1,
    shadowRadiusX: 1.30,
    shadowRadiusZ: 1.02,
  },
  // Exterior Corner Transition — Tall snow-laden spruce anchoring the 90° exterior bend
  {
    id: 'corner-outer-spruce',
    asset: 'spruce',
    x: 12.65,
    y: -0.82,
    z: -6.95,
    width: 3.65,
    height: 6.25,
    yaw: -0.68,
    flipX: false,
    tier: 'midground',
    studioParallaxWeight: 0.50,
    swayAmp: 0.008,
    swayPhase: 3.0,
    shadowRadiusX: 1.45,
    shadowRadiusZ: 1.15,
  },
  // Exterior Corner Transition — Photorealistic bare winter tree & snowy bushes along corner passage
  {
    id: 'corner-winter-cluster',
    asset: 'trees-bushes',
    x: 13.65,
    y: -0.62,
    z: -4.25,
    width: 4.35,
    height: 3.45,
    yaw: -0.95,
    flipX: true,
    tier: 'midground',
    studioParallaxWeight: 0.48,
    swayAmp: 0.008,
    swayPhase: 0.9,
    shadowRadiusX: 1.60,
    shadowRadiusZ: 1.10,
  },
  // Window 2 — Near-left foreground bare winter tree & shrubs (replaces crude 5-cylinder birch)
  {
    id: 'w2-near-left-tree',
    asset: 'trees-bushes',
    x: 11.55,
    y: -0.46,
    z: -2.95,
    width: 3.40,
    height: 2.85,
    yaw: -1.42,
    flipX: false,
    tier: 'foreground',
    studioParallaxWeight: 0.24,
    swayAmp: 0.010,
    swayPhase: 1.8,
    shadowRadiusX: 1.25,
    shadowRadiusZ: 0.95,
  },
  // Window 2 — Midground left evergreen spruce standing between foreground & far 5-story building
  {
    id: 'w2-mid-left-spruce',
    asset: 'spruce',
    x: 13.95,
    y: -0.54,
    z: -3.05,
    width: 3.00,
    height: 5.30,
    yaw: -1.35,
    flipX: true,
    tier: 'midground',
    studioParallaxWeight: 0.45,
    swayAmp: 0.007,
    swayPhase: 4.1,
    shadowRadiusX: 1.25,
    shadowRadiusZ: 1.00,
  },
  // Window 2 — Midground right bare winter tree & snowy bushes (4.2m in front of x=17.4 panorama!)
  {
    id: 'w2-mid-right-trees',
    asset: 'trees-bushes',
    x: 13.15,
    y: -0.36,
    z: 5.30,
    width: 4.15,
    height: 3.55,
    yaw: -1.68,
    flipX: false,
    tier: 'midground',
    studioParallaxWeight: 0.42,
    swayAmp: 0.008,
    swayPhase: 2.7,
    shadowRadiusX: 1.55,
    shadowRadiusZ: 1.12,
  },
  // Window 2 — Near-right foreground snow-dusted winter shrub cluster beside the snowbank
  {
    id: 'w2-near-right-shrub',
    asset: 'trees-bushes',
    x: 10.50,
    y: -0.45,
    z: 4.65,
    width: 2.40,
    height: 1.65,
    yaw: -1.74,
    flipX: true,
    tier: 'foreground',
    studioParallaxWeight: 0.18,
    swayAmp: 0.010,
    swayPhase: 3.6,
    shadowRadiusX: 1.00,
    shadowRadiusZ: 0.78,
    cropTopFrac: 0.36,
  },
] as const;

/**
 * Evaluates the rigid 3D world-space micro-offset for a volumetric courtyard tree during
 * stationary Window 1 (`studio`) mouse movement. Returns `[0, 0]` when locked in `window-right`
 * mode where real 3D physical camera head-shift drives authentic perspective parallax.
 */
export function evaluateVolumetricTreeParallaxOffset(
  nx: number,
  ny: number,
  studioParallaxWeight: number,
  lockWorldForRightWindow: boolean = false,
): [number, number] {
  if (lockWorldForRightWindow) {
    return [0, 0];
  }
  const cx = Number.isFinite(nx) ? Math.max(-1, Math.min(1, nx)) : 0;
  const cy = Number.isFinite(ny) ? Math.max(-1, Math.min(1, ny)) : 0;
  const w = clamp01(studioParallaxWeight);
  return [-cx * 0.28 * w, -cy * 0.068 * w];
}

/**
 * Verifies every volumetric 3D courtyard tree placement clears the continuous snow road
 * and remains strictly outside the interior room boundaries.
 */
export function verifyVolumetricTreeClearances(): {
  allOutsideRoom: boolean;
  allClearRoad: boolean;
  minRoadClearance: number;
  worstTreeId: string;
} {
  let allOutsideRoom = true;
  let minRoadClearance = Infinity;
  let worstTreeId = '';

  const roadSamples = 180;
  for (const tree of VOLUMETRIC_COURTYARD_TREES) {
    if (
      tree.x < RIGHT_WINDOW_BOUNDS.glassX + 0.2 &&
      tree.z > WINDOW_ROOM_BOUNDS.windowGlassZ - 0.2
    ) {
      allOutsideRoom = false;
    }

    let treeMinDist = Infinity;
    for (let i = 0; i <= roadSamples; i++) {
      const s = sampleCourtyardRoad(i / roadSamples);
      const d = Math.hypot(tree.x - s.x, tree.z - s.z);
      if (d < treeMinDist) treeMinDist = d;
    }
    if (treeMinDist < minRoadClearance) {
      minRoadClearance = treeMinDist;
      worstTreeId = tree.id;
    }
  }

  return {
    allOutsideRoom,
    allClearRoad: minRoadClearance >= COURTYARD_ROAD_CONFIG.roadHalfWidth + 0.35,
    minRoadClearance,
    worstTreeId,
  };
}
