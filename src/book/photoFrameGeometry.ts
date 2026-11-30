import { isDeskPropClearOfBook } from './plushGeometry';

export interface DeskFramePlacement {
  x: number;
  z: number;
  footprintRadius: number;
  rotationY: number;
}

/**
 * Grounded placement beside the upper-left corner of the open book,
 * angled gently inward toward the open pages and viewer.
 */
export const FRAME_DESK_PLACEMENT: DeskFramePlacement = {
  x: -2.86,
  z: -0.96,
  footprintRadius: 0.58,
  rotationY: 0.52,
};

export interface FrameStandGeometrySpec {
  outerW: number;
  outerH: number;
  frameDepth: number;
  tiltRad: number;
  hingeLocalY: number;
  hingeWorldY: number;
  hingeWorldZ: number;
  footWorldZ: number;
  legLength: number;
  legAngleX: number;
}

/**
 * Pure trigonometry for a tilted tabletop photo frame + hinged rear easel stand
 * so both the bottom-back rail of the frame and the foot of the easel leg
 * rest flush on the desk surface (y = 0) with zero floating or floor clipping.
 */
export function computeFrameStandSpec(
  outerW: number = 1.18,
  outerH: number = 0.96,
  frameDepth: number = 0.072,
  tiltRad: number = 0.24,
  easelSpread: number = 0.34,
): FrameStandGeometrySpec {
  const hingeLocalY = outerH * 0.64;
  // Frame pivots around its bottom-back edge (y=0, z=0) with rotation.x = -tiltRad
  const hingeWorldY = hingeLocalY * Math.cos(tiltRad);
  const hingeWorldZ = -hingeLocalY * Math.sin(tiltRad);
  const footWorldZ = hingeWorldZ - easelSpread;
  const legLength = Math.hypot(hingeWorldY, easelSpread);
  // Angle around +X so a leg extending from y=0 down to y=-legLength lands at (0, 0, footWorldZ)
  const legAngleX = Math.atan2(easelSpread, hingeWorldY);

  return {
    outerW,
    outerH,
    frameDepth,
    tiltRad,
    hingeLocalY,
    hingeWorldY,
    hingeWorldZ,
    footWorldZ,
    legLength,
    legAngleX,
  };
}

export function isFramePlacementClearOfBook(
  placement: DeskFramePlacement = FRAME_DESK_PLACEMENT,
): boolean {
  return isDeskPropClearOfBook(placement.x, placement.z, placement.footprintRadius);
}
