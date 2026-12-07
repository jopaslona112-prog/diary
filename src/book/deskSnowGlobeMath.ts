import { SANCTUARY_LAYOUT, SNOWGLOBE_DESK_PLACEMENT, getTreeDimensions } from './snowGlobeMath';

export interface DomeBezelGeometrySpec {
  /** Elevation where the glass dome locks flush into the antique brass bezel */
  seatY: number;
  /** Exact horizontal radius of the glass sphere at seatY */
  seatRadius: number;
  /** SphereGeometry thetaLength from top pole down to seatY (with slight seat overlap) */
  domeThetaLength: number;
  /** Safe outer radius of the interior snow floor mound (strictly inside glass wall) */
  snowRimRadius: number;
  /** Elevation of the interior miniature scene ground plane */
  miniatureGroundY: number;
}

export const DESK_GLOBE_SEAT_Y = 0.278;

/**
 * Computes the exact horizontal radius of a sphere centered at domeCenterY with
 * radius domeRadius at elevation y. Returns 0 if y lies outside the sphere.
 */
export function computeSphereHorizontalRadiusAtY(
  domeRadius: number,
  domeCenterY: number,
  y: number,
): number {
  const dy = y - domeCenterY;
  const rSq = domeRadius * domeRadius - dy * dy;
  return rSq > 0 ? Math.sqrt(rSq) : 0;
}

/**
 * Computes watertight geometric alignment between the blown-glass dome,
 * the antique brass bezel collar, and the interior sculpted snow floor so
 * no snow or wood ever pokes outside the glass wall.
 */
export function computeDomeBezelGeometrySpec(
  domeRadius: number = SNOWGLOBE_DESK_PLACEMENT.domeRadius,
  domeCenterY: number = SNOWGLOBE_DESK_PLACEMENT.domeCenterY,
  seatY: number = DESK_GLOBE_SEAT_Y,
): DomeBezelGeometrySpec {
  const dy = Math.max(0, Math.min(domeRadius * 0.96, domeCenterY - seatY));
  const seatRadius = Math.sqrt(Math.max(0, domeRadius * domeRadius - dy * dy));
  // Extend glass wall 0.04 rad below the top lip of the brass bezel so it seats seamlessly inside
  const polarToSeat = Math.PI - Math.acos(Math.max(-1, Math.min(1, dy / domeRadius)));
  const domeThetaLength = Math.min(Math.PI, polarToSeat + 0.04);
  const snowRimRadius = Math.max(0.05, seatRadius - 0.008);
  const miniatureGroundY = seatY + 0.018;

  return {
    seatY,
    seatRadius,
    domeThetaLength,
    snowRimRadius,
    miniatureGroundY,
  };
}

/**
 * Checks whether the full-stage miniature tree, snowman, and snow mound stay
 * strictly inside the crystal glass sphere with radial clearance margin.
 */
export function evaluateMiniatureDomeClearance(
  spec: DomeBezelGeometrySpec = computeDomeBezelGeometrySpec(),
): { minRadialMargin: number; allInside: boolean } {
  const domeR = SNOWGLOBE_DESK_PLACEMENT.domeRadius;
  const domeY = SNOWGLOBE_DESK_PLACEMENT.domeCenterY;
  const s = SNOWGLOBE_DESK_PLACEMENT.miniatureScale;
  const groundY = spec.miniatureGroundY;
  const treeDims = getTreeDimensions(3);

  const samplePoints: Array<{ x: number; y: number; z: number; pad: number }> = [
    // Miniature tree base outer skirt
    {
      x: SANCTUARY_LAYOUT.miniTreePos[0] * s,
      y: groundY + treeDims.foliageBottomY * s,
      z: SANCTUARY_LAYOUT.miniTreePos[2] * s,
      pad: treeDims.baseRadius * s,
    },
    // Miniature tree apex with topper
    {
      x: SANCTUARY_LAYOUT.miniTreePos[0] * s,
      y: groundY + (treeDims.foliageTopY + 0.45) * s,
      z: SANCTUARY_LAYOUT.miniTreePos[2] * s,
      pad: 0.16 * s,
    },
    // Miniature snowman base collar
    {
      x: SANCTUARY_LAYOUT.miniSnowmanPos[0] * s,
      y: groundY + 0.35 * s,
      z: SANCTUARY_LAYOUT.miniSnowmanPos[2] * s,
      pad: 0.48 * s,
    },
    // Miniature snowman hat top
    {
      x: SANCTUARY_LAYOUT.miniSnowmanPos[0] * s,
      y: groundY + 1.85 * s,
      z: SANCTUARY_LAYOUT.miniSnowmanPos[2] * s,
      pad: 0.28 * s,
    },
    // Miniature snow mound
    {
      x: SANCTUARY_LAYOUT.miniMoundPos[0] * s,
      y: groundY + 0.22 * s,
      z: SANCTUARY_LAYOUT.miniMoundPos[2] * s,
      pad: 0.34 * s,
    },
  ];

  let minRadialMargin = Infinity;
  for (const pt of samplePoints) {
    const allowedR = computeSphereHorizontalRadiusAtY(domeR, domeY, pt.y);
    const radialDist = Math.hypot(pt.x, pt.z) + pt.pad;
    const margin = allowedR - radialDist;
    if (margin < minRadialMargin) {
      minRadialMargin = margin;
    }
  }

  return {
    minRadialMargin,
    allInside: minRadialMargin > 0.01,
  };
}
