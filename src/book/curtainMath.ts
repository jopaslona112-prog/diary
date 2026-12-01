export type CurtainSide = -1 | 1;

export interface CurtainPanelMetrics {
  side: CurtainSide;
  outerEdgeX: number;
  innerEdgeX: number;
  centerX: number;
  width: number;
  foldAmplitude: number;
  tiebackPinch: number;
  ringXs: number[];
}

export interface CurtainSpringResult {
  value: number;
  velocity: number;
  settled: boolean;
}

export interface CurtainLayoutSpec {
  readonly leftOuterMargin: number;
  readonly rightOuterMargin: number;
  readonly openLeftWidth: number;
  readonly openRightWidth: number;
  readonly centerOverlap: number;
  readonly ringCount: number;
}

/**
 * Curtain layout constants kept in clear Z-space in front of the protruding wooden
 * windowsill (front lip at z = -1.86) and well behind desk props (frame/plush z >= -0.96).
 */
export const CURTAIN_LAYOUT = {
  tulleZ: -1.81,
  drapeZ: -1.72,
  rodZ: -1.72,
  sillFrontLipZ: -1.86,
  leftOuterMargin: 0.36,
  rightOuterMargin: 0.56,
  openLeftWidth: 0.62,
  openRightWidth: 0.78,
  centerOverlap: 0.07,
  ringCount: 8,
} as const;

/**
 * Symmetrical curtain layout constants for the second (right-wall) winter window in
 * local winFrame space (localWallFrontZ = 0, local +Z = into the room, sill bullnose at +0.263).
 * Margins keep the back-side rod & finial cleanly clear of the back room wall corner.
 */
export const RIGHT_CURTAIN_LAYOUT = {
  localTulleZ: 0.29,
  localDrapeZ: 0.38,
  localRodZ: 0.38,
  localSillBullnoseZ: 0.263,
  leftOuterMargin: 0.42,
  rightOuterMargin: 0.42,
  openLeftWidth: 0.68,
  openRightWidth: 0.68,
  centerOverlap: 0.07,
  ringCount: 8,
} as const;

/**
 * Smooth critically-damped spring stepper driving curtain open (0) <-> closed (1).
 * Uses internal fixed sub-stepping so animation duration stays consistent (~0.8s)
 * across both 60fps GPU displays and slower software-WebGL viewports.
 */
export function stepCurtainSpring(
  current: number,
  target: number,
  velocity: number,
  dt: number,
): CurtainSpringResult {
  const safeDt = Math.max(0, Math.min(dt, 0.22));
  const clampedTarget = Math.max(0, Math.min(1, target));
  if (safeDt === 0) {
    const settled = Math.abs(clampedTarget - current) < 0.001 && Math.abs(velocity) < 0.002;
    return { value: current, velocity, settled };
  }

  const stiffness = 62;
  const damping = 15.8;
  const steps = Math.max(1, Math.ceil(safeDt / (1 / 60)));
  const subDt = safeDt / steps;

  let nextVal = current;
  let nextVel = velocity;

  for (let s = 0; s < steps; s++) {
    const accel = (clampedTarget - nextVal) * stiffness - nextVel * damping;
    nextVel += accel * subDt;
    nextVal += nextVel * subDt;

    if (nextVal < 0) {
      nextVal = 0;
      nextVel = Math.max(0, nextVel);
    } else if (nextVal > 1) {
      nextVal = 1;
      nextVel = Math.min(0, nextVel);
    }
  }

  const settled = Math.abs(clampedTarget - nextVal) < 0.002 && Math.abs(nextVel) < 0.004;
  if (settled) {
    return { value: clampedTarget, velocity: 0, settled: true };
  }
  return { value: nextVal, velocity: nextVel, settled: false };
}

/**
 * Computes world-space horizontal span, pleat amplitude, tieback waist pinch, and sliding
 * brass ring coordinates for either the left (-1) or right (+1) curtain panel.
 */
export function computeCurtainPanelMetrics(
  side: CurtainSide,
  closeFactor: number,
  windowLeftX: number,
  windowRightX: number,
  layout: CurtainLayoutSpec = CURTAIN_LAYOUT,
): CurtainPanelMetrics {
  const t = Math.max(0, Math.min(1, closeFactor));
  const windowCenterX = (windowLeftX + windowRightX) * 0.5;

  const outerEdgeX =
    side === -1
      ? windowLeftX - layout.leftOuterMargin
      : windowRightX + layout.rightOuterMargin;

  const openInnerEdgeX =
    side === -1
      ? outerEdgeX + layout.openLeftWidth
      : outerEdgeX - layout.openRightWidth;

  const closedInnerEdgeX =
    side === -1
      ? windowCenterX + layout.centerOverlap
      : windowCenterX - layout.centerOverlap;

  const innerEdgeX = openInnerEdgeX + (closedInnerEdgeX - openInnerEdgeX) * t;
  const width = Math.abs(innerEdgeX - outerEdgeX);
  const centerX = (outerEdgeX + innerEdgeX) * 0.5;

  // Deep bunched pleats when open, relaxed lush velvet waves when drawn closed
  const foldAmplitude = 0.068 - t * 0.022;
  // Tieback cinches the waist gently outward when open and uncinches smoothly when closed
  const tiebackPinch = Math.pow(1 - t, 1.35);

  const ringXs: number[] = [];
  const count = layout.ringCount;
  const inset = 0.04;
  const startX = outerEdgeX + (side === -1 ? inset : -inset);
  const endX = innerEdgeX - (side === -1 ? inset : -inset);
  for (let i = 0; i < count; i++) {
    const frac = count > 1 ? i / (count - 1) : 0.5;
    ringXs.push(startX + (endX - startX) * frac);
  }

  return {
    side,
    outerEdgeX,
    innerEdgeX,
    centerX,
    width,
    foldAmplitude,
    tiebackPinch,
    ringXs,
  };
}

/**
 * Evaluates a single curtain vertex in local panel coordinates (centered at x = 0, y = 0)
 * given normalized u in [0, 1] (0 = outer wall edge, 1 = inner leading edge) and v in [0, 1]
 * (0 = top rod hem, 1 = bottom hem).
 */
export function evaluateCurtainVertex(
  u: number,
  v: number,
  metrics: CurtainPanelMetrics,
  height: number,
  swayOffset: number = 0,
): { x: number; y: number; z: number } {
  const { side, width, foldAmplitude, tiebackPinch } = metrics;

  // Local X spans from outer edge toward inner leading edge
  const localDir = -side; // left curtain (-1) extends toward +X; right (+1) extends toward -X
  const baseX = (u - 0.5) * width * localDir;
  const y = (0.5 - v) * height;

  // Tieback cinches the waist around v = 0.60 toward the outer wall when open, then releases softly below
  const waistBell = Math.exp(-Math.pow((v - 0.58) / 0.21, 2));
  const pullOutward = waistBell * tiebackPinch * (0.04 + 0.14 * Math.pow(u, 1.2)) * side;

  // Subtle lower bell flare below the tieback when open
  const hemFlare = Math.max(0, v - 0.64) * 0.08 * tiebackPinch * u * localDir;

  // Lush multi-pleat S-wave ripples (6.5 full pleats across width, deeper toward bottom hem)
  const pleatCycles = 6.5;
  const pleatWave = Math.sin(u * Math.PI * 2 * pleatCycles + (side === -1 ? 0 : Math.PI));
  const secondaryRipple = Math.sin(u * Math.PI * 2 * (pleatCycles * 2) + v * 1.4) * 0.12;
  const verticalFullness = 0.42 + 0.58 * Math.pow(v, 0.78);
  const pinchFlatten = 1 - waistBell * tiebackPinch * 0.28;

  // Gentle trailing inertial sway on the bottom hem while sliding
  const dynamicSway = swayOffset * Math.pow(v, 1.4) * (0.3 + 0.7 * u);

  const z = (pleatWave + secondaryRipple) * foldAmplitude * verticalFullness * pinchFlatten;

  return {
    x: baseX + pullOutward + hemFlare + dynamicSway,
    y,
    z,
  };
}
