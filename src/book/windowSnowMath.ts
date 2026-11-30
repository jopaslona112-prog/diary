export interface ExteriorLedgeLayout {
  ledgeOverhangX: number;
  ledgeDepth: number;
  ledgeSlopeDrop: number;
  snowBaseThickness: number;
  snowMaxCrest: number;
  lowerBankNearZ: number;
  lowerBankFarZ: number;
  lowerBankTopY: number;
}

export const EXTERIOR_LEDGE_LAYOUT: ExteriorLedgeLayout = {
  ledgeOverhangX: 0.24,
  ledgeDepth: 0.78,
  ledgeSlopeDrop: 0.06,
  snowBaseThickness: 0.15,
  snowMaxCrest: 0.36,
  lowerBankNearZ: -2.62,
  lowerBankFarZ: -6.25,
  lowerBankTopY: -0.10,
};

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Evaluates the sculpted 3D snowdrift height above the exterior window sill base.
 *
 * @param u Normalized horizontal coordinate across the window width (0 = left jamb, 1 = right jamb)
 * @param depthT Normalized depth outward from the glass (0 = pressed against glass, 1 = outer overhanging snow lip)
 * @returns Non-negative height above the exterior window sill base (world units)
 */
export function evaluateWindowSnowHeight(u: number, depthT: number): number {
  const cu = clamp01(u);
  const cd = clamp01(depthT);

  // Plush wind-blown drifts piled deeper in the left & right jamb corners
  const leftCorner = Math.exp(-Math.pow((cu - 0.06) / 0.14, 2)) * 0.135;
  const rightCorner = Math.exp(-Math.pow((cu - 0.94) / 0.14, 2)) * 0.145;

  // Subtle secondary snow pillows resting against the two vertical window mullions (u ≈ 0.24 & 0.76)
  const leftMullion = Math.exp(-Math.pow((cu - 0.24) / 0.085, 2)) * 0.048;
  const rightMullion = Math.exp(-Math.pow((cu - 0.76) / 0.085, 2)) * 0.052;

  // Gentle organic wind-sculpted rolling crest across the center panoramic bay
  const windWave =
    0.042 * Math.sin(cu * Math.PI * 2.6 + 0.45) +
    0.024 * Math.cos(cu * Math.PI * 5.2 - 0.8) +
    0.014 * Math.sin(cu * Math.PI * 8.4 + 1.3);

  // Soft lateral cushion profile: rises smoothly from glass, peaks pillow-like across the middle,
  // then rounds gently down over the outer ledge lip without ever dropping below base snow cover
  const glassCove = 0.86 + 0.14 * smoothstep(0.0, 0.28, cd);
  const frontRoll = 1.0 - 0.44 * Math.pow(smoothstep(0.56, 1.0, cd), 1.6);
  const depthEnvelope = glassCove * frontRoll;

  // Gentle micro-ripple in depth so snow reads volumetric from high looking-down angles
  const depthRipple = 0.018 * Math.sin(cd * Math.PI * 1.35 + cu * 4.2);

  const rawHeight =
    (EXTERIOR_LEDGE_LAYOUT.snowBaseThickness +
      0.075 +
      leftCorner +
      rightCorner +
      leftMullion +
      rightMullion +
      windWave) *
      depthEnvelope +
    depthRipple;

  return Math.max(0.06, Math.min(EXTERIOR_LEDGE_LAYOUT.snowMaxCrest + 0.06, rawHeight));
}

/**
 * Evaluates the sculpted 3D exterior snowbank slope directly beneath the window ledge
 * extending outward into the snowy winter courtyard. Smoothly masks any harsh lower ground
 * transition or road edge when looking downward through the window from inside the room.
 *
 * @param u Normalized horizontal coordinate across the exterior snowbank span (0..1)
 * @param depthT Normalized depth from beneath the window wall (0) outward to the courtyard floor (1)
 * @param topY Elevation near the underside of the exterior window sill
 * @param groundY Courtyard ground elevation at the far edge
 */
export function evaluateUnderWindowSnowBankY(
  u: number,
  depthT: number,
  topY: number,
  groundY: number,
): number {
  const cu = clamp01(u);
  const cd = clamp01(depthT);

  // High snow shoulder directly beneath the window ledge (cd <= 0.28), then rolling smoothly
  // down into plush courtyard drifts so downward sightlines only meet cohesive soft winter snow
  const slopeT = smoothstep(0.08, 0.96, cd);
  const baseElevation = topY + (groundY - topY) * Math.pow(slopeT, 1.25);

  const driftUndulation =
    (0.19 * Math.sin(cu * Math.PI * 3.2 + cd * 2.1 + 0.5) +
      0.11 * Math.cos(cu * Math.PI * 6.4 - cd * 3.0) +
      0.07 * Math.sin(cd * Math.PI * 2.0)) *
    (1 - 0.55 * cd);

  // Slightly deeper banks along left & right flanks to frame side orbits seamlessly
  const flankPillow = (Math.pow(Math.abs(cu - 0.5) * 2, 2.2) * 0.24) * (1 - 0.35 * cd);

  return baseElevation + driftUndulation + flankPillow;
}

/**
 * Evaluates delicate frost-filigree intensity on the window glass pane.
 * Keeps the central panoramic viewing core crystal clear while framing corners and the
 * snow-chilled bottom glass edge with organic icy winter frost.
 *
 * @param u Normalized horizontal coordinate (0 = left, 1 = right)
 * @param v Normalized vertical coordinate (0 = top, 1 = bottom)
 */
export function evaluateWindowFrostMask(u: number, v: number): number {
  const cu = clamp01(u);
  const cv = clamp01(v);

  // Bottom frost rim rising softly above the exterior snow pillow
  const bottomRim = smoothstep(0.76, 1.0, cv) * 0.72;

  // Four corner frost blooms (stronger at lower corners where snow meets the jamb)
  const cornerDistTL = Math.hypot(cu, cv * 1.15);
  const cornerDistTR = Math.hypot(1 - cu, cv * 1.15);
  const cornerDistBL = Math.hypot(cu, (1 - cv) * 1.05);
  const cornerDistBR = Math.hypot(1 - cu, (1 - cv) * 1.05);

  const topCorners =
    Math.max(1 - smoothstep(0.0, 0.26, cornerDistTL), 1 - smoothstep(0.0, 0.26, cornerDistTR)) *
    0.58;
  const bottomCorners =
    Math.max(1 - smoothstep(0.0, 0.34, cornerDistBL), 1 - smoothstep(0.0, 0.34, cornerDistBR)) *
    0.82;

  // Faint frost whisper along outer left/right wooden jambs
  const sideEdge = (1 - smoothstep(0.0, 0.065, Math.min(cu, 1 - cu))) * 0.32;

  return clamp01(Math.max(bottomRim, topCorners, bottomCorners, sideEdge));
}

/**
 * Projects a sightline ray from an interior camera position grazing just above the lower
 * window sash to verify what Y elevation it intersects at a target exterior Z depth.
 */
export function projectInteriorWindowSightlineY(
  cameraY: number,
  cameraZ: number,
  sashTopY: number,
  sashZ: number,
  targetExteriorZ: number,
): number {
  const dzCamToSash = cameraZ - sashZ;
  if (Math.abs(dzCamToSash) < 1e-6) return sashTopY;
  const slopeDyPerDz = (cameraY - sashTopY) / dzCamToSash;
  return sashTopY - slopeDyPerDz * (sashZ - targetExteriorZ);
}
