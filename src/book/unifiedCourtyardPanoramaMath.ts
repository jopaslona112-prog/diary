import { RIGHT_WINDOW_BOUNDS } from './rightWindowMath';
import { WINDOW_ROOM_BOUNDS } from './snowMath';
import {
  evaluateBackCourtyardDepth,
  evaluateRightStreetDepth,
} from './windowParallaxShader';

export interface UnifiedPanoramaPoint {
  /** World X coordinate on the continuous 180° rounded-L cyclorama */
  x: number;
  /** World Z coordinate on the continuous 180° rounded-L cyclorama */
  z: number;
  /** Inward-facing unit normal X (pointing toward the cozy room interior) */
  nx: number;
  /** Inward-facing unit normal Z (pointing toward the cozy room interior) */
  nz: number;
  /** Arc distance from u=0 in world units */
  arcS: number;
}

/**
 * Exact architectural & UV stitch layout fusing all three 16:9 winter courtyard views
 * (Window 1 brick house + Seamless corner bridge + Window 2 white 5-story courtyard)
 * into ONE single continuous, distortion-free 4096×900 (GPU) / 2048×450 (SW) panoramic image
 * mapped 1:1 onto ONE single C¹-continuous rounded-L 3D cyclorama wrapping around both windows.
 */
export const UNIFIED_PANORAMA_LAYOUT = {
  /** Unified panoramic texture dimensions (stays strictly <= 4096 for universal WebGL support) */
  widthGpu: 4096,
  heightGpu: 900,
  widthSw: 2048,
  heightSw: 450,
  /** Each native 16:9 panel occupies 1600/4096 = 0.390625 of total panoramic width */
  panelSpanU: 1600 / 4096,
  /** Panel 1 (Window 1: 3-story brick building & tall spruce) occupies u in [0 .. 0.390625] */
  backStartU: 0,
  backEndU: 1600 / 4096,
  backCenterU: 800 / 4096,
  /** Panel 2 (Corner Bridge: brick end -> snowy passage & glowing lamp -> wooden shed) */
  bridgeStartU: 1400 / 4096,
  bridgeEndU: 2780 / 4096,
  /** Normalized horizontal source crop of bridge image [0 .. 0.8625] so white building never duplicates */
  bridgeSourceMaxU: 1380 / 1600,
  /** Smooth cosine crossfade #1 (Window 1 brick wall -> Bridge brick corner) */
  blendBackStartU: 1420 / 4096,
  blendBackEndU: 1595 / 4096,
  /** Smooth cosine crossfade #2 (Bridge wooden shed -> Window 2 wooden shed) */
  blendRightStartU: 2510 / 4096,
  blendRightEndU: 2765 / 4096,
  /** Panel 3 (Window 2: 5-story white Soviet panel building, snow tire ruts & receding streetlamps) */
  rightStartU: 2496 / 4096,
  rightEndU: 1.0,
  rightCenterU: (2496 + 800) / 4096,
  /** World-space C¹ rounded-L cyclorama dimensions (zero gaps, >3m road clearance everywhere!) */
  backCenterX: (WINDOW_ROOM_BOUNDS.windowLeftX + WINDOW_ROOM_BOUNDS.windowRightX) * 0.5 + 0.55, // 1.69
  rightCenterZ: RIGHT_WINDOW_BOUNDS.centerZ, // 1.30
  zBack: -10.30,
  xRight: 17.40,
  cornerRadius: 4.20,
  /** Total panoramic arc length & vertical elevation smoothly matching both camera viewpoints */
  panelWidthWorld: 16.35,
  totalArcLength: 16.35 / (1600 / 4096), // 41.856
  heightY: 10.10,
  centerY: 1.24,
  backHeightY: 9.40,
  backCenterY: 0.74,
  rightHeightY: 10.10,
  rightCenterY: 1.24,
} as const;

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Evaluates a point and inward-facing unit normal on the single continuous C¹ rounded-L
 * exterior panoramic cyclorama for normalized horizontal coordinate `u` in [0..1].
 *
 * Guaranteed geometric properties:
 * - `u = backCenterU` (0.1953) sits dead center behind Window 1 at `(1.69, -10.30)` facing `+Z`.
 * - `u = 0.5000` sits at the smooth 45° exterior corner arc facing inward `(-0.707, +0.707)`.
 * - `u = rightCenterU` (0.8047) sits dead center behind Window 2 at `(17.40, +1.30)` facing `-X`.
 * - Constant world arc-length speed per unit `u` across the entire 180° wrap (zero stretching!).
 */
export function evaluateUnifiedPanoramaPoint(u: number): UnifiedPanoramaPoint {
  const cu = clamp01(u);
  const L = UNIFIED_PANORAMA_LAYOUT;

  const arcS = cu * L.totalArcLength;
  const xStart = L.backCenterX - L.backCenterU * L.totalArcLength; // ~ -6.485
  const xCornerCenter = L.xRight - L.cornerRadius; // 13.20
  const zCornerCenter = L.zBack + L.cornerRadius; // -6.10

  const backStraightLen = xCornerCenter - xStart; // ~ 19.685
  const cornerArcLen = (Math.PI * 0.5) * L.cornerRadius; // ~ 6.5973

  if (arcS <= backStraightLen) {
    // Straight North (-Z) backdrop behind Window 1
    return {
      x: xStart + arcS,
      z: L.zBack,
      nx: 0,
      nz: 1,
      arcS,
    };
  }

  const sAfterBack = arcS - backStraightLen;
  if (sAfterBack <= cornerArcLen) {
    // Smooth quarter-circle 90° wrap around the exterior courtyard corner (+X, -Z)
    const theta = sAfterBack / L.cornerRadius; // 0 (North, facing +Z) .. PI/2 (East, facing -X)
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    return {
      x: xCornerCenter + L.cornerRadius * sinT,
      z: zCornerCenter - L.cornerRadius * cosT,
      nx: -sinT,
      nz: cosT,
      arcS,
    };
  }

  // Straight East (+X) backdrop behind Window 2
  const sRight = sAfterBack - cornerArcLen;
  return {
    x: L.xRight,
    z: zCornerCenter + sRight,
    nx: -1,
    nz: 0,
    arcS,
  };
}

/**
 * Evaluates the continuous semantic 2.5D nearness/depth field [0..1] across the entire
 * 4096×900 unified panorama (0 = deepest twilight sky, 1 = closest foreground snow).
 * Used exclusively for depth-aware winter atmospheric perspective, edge-aware optical
 * sharpening, and open-sky-only drift (never for warping straight building walls).
 */
export function evaluateUnifiedPanoramaDepth(u: number, vTop: number): number {
  const cu = clamp01(u);
  const cv = clamp01(vTop);
  const L = UNIFIED_PANORAMA_LAYOUT;

  // Back courtyard section (Window 1)
  const backLocalU = clamp01((cu - L.backStartU) / L.panelSpanU);
  const backDepth = evaluateBackCourtyardDepth(backLocalU, cv);

  // Right street section (Window 2)
  const rightLocalU = clamp01((cu - L.rightStartU) / L.panelSpanU);
  const rightDepth = evaluateRightStreetDepth(rightLocalU, cv);

  // Corner bridge open winter courtyard depth (sky < distant passage < brick end / shed < snow road)
  const bridgeLocalU = clamp01((cu - L.bridgeStartU) / (L.bridgeEndU - L.bridgeStartU));
  let bridgeDepth = 0.05 + clamp01(cv / 0.56) * 0.09; // Deep cobalt sky
  // Left brick corner building end (bridgeLocalU < 0.28)
  const leftBrick = (1 - smoothstep(0.22, 0.30, bridgeLocalU)) * smoothstep(0.24, 0.31, cv) * (1 - smoothstep(0.68, 0.74, cv));
  bridgeDepth = Math.max(bridgeDepth, 0.48 * leftBrick);
  // Distant winter trees & courtyard passage
  const passage = smoothstep(0.25, 0.34, bridgeLocalU) * (1 - smoothstep(0.65, 0.74, bridgeLocalU)) * smoothstep(0.46, 0.58, cv);
  bridgeDepth = Math.max(bridgeDepth, 0.28 * passage);
  // Right snow-roofed wooden shed
  const rightShed = smoothstep(0.68, 0.76, bridgeLocalU) * smoothstep(0.38, 0.45, cv) * (1 - smoothstep(0.71, 0.77, cv));
  bridgeDepth = Math.max(bridgeDepth, 0.78 * rightShed);
  // Foreground snow road sweep
  if (cv > 0.66) {
    const gt = clamp01((cv - 0.66) / 0.34);
    bridgeDepth = Math.max(bridgeDepth, 0.46 + gt * 0.50);
  }

  // Smoothly blend depth across both stitched seams so atmospheric haze is 100% continuous
  if (cu <= L.blendBackStartU) return backDepth;
  if (cu < L.blendBackEndU) {
    const t = smoothstep(L.blendBackStartU, L.blendBackEndU, cu);
    return backDepth + (bridgeDepth - backDepth) * t;
  }
  if (cu <= L.blendRightStartU) return bridgeDepth;
  if (cu < L.blendRightEndU) {
    const t = smoothstep(L.blendRightStartU, L.blendRightEndU, cu);
    return bridgeDepth + (rightDepth - bridgeDepth) * t;
  }
  return rightDepth;
}

/**
 * Smoothly blends cyclorama vertical framing across the corner bridge so Window 1's downward
 * studio camera gaze frames the 3-story brick building & lit windows perfectly while Window 2's
 * eye-level gaze frames the 5-story courtyard & receding snow road cleanly.
 */
export function evaluateUnifiedPanoramaVertical(u: number): {
  centerY: number;
  heightY: number;
} {
  const cu = clamp01(u);
  const L = UNIFIED_PANORAMA_LAYOUT;
  const t = smoothstep(L.backEndU, L.rightStartU, cu);
  return {
    centerY: L.backCenterY + (L.rightCenterY - L.backCenterY) * t,
    heightY: L.backHeightY + (L.rightHeightY - L.backHeightY) * t,
  };
}

/**
 * Evaluates a world-space point on the unified panorama for a given Window 1 local `(uBack, vTop)`
 * coordinate so volumetric window glow halos stay locked 1:1 to Window 1's apartment windows.
 */
export function evaluateUnifiedBackWindowLandmark(
  uBack: number,
  vTop: number,
  inwardOffset: number = 0.35,
): { x: number; y: number; z: number } {
  const L = UNIFIED_PANORAMA_LAYOUT;
  const globalU = L.backStartU + clamp01(uBack) * L.panelSpanU;
  const pt = evaluateUnifiedPanoramaPoint(globalU);
  const vert = evaluateUnifiedPanoramaVertical(globalU);
  const y = vert.centerY + (0.5 - clamp01(vTop)) * vert.heightY;
  return {
    x: pt.x + pt.nx * inwardOffset,
    y,
    z: pt.z + pt.nz * inwardOffset,
  };
}
