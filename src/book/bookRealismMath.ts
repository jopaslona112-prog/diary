import { BOOK_DIMENSIONS, computeBookStackMetrics, evaluatePageCurlVertex } from './bookMath';

export interface BookRealismProfile {
  /** Number of sewn paper signatures (quires) visible along the spine head/tail */
  signatureCount: number;
  /** Raised leather/linen hub Z offsets normalized to cover height */
  hubNormalizedZ: readonly number[];
  /** Gold foil fillet offset from each raised hub */
  filletOffsetZ: number;
  /** Subtle per-leaf fore-edge micro-variation range (world units) */
  deckleJitterAmp: number;
}

export const BOOK_REALISM_PROFILE: BookRealismProfile = {
  signatureCount: 5,
  hubNormalizedZ: [-0.36, -0.18, 0.0, 0.18, 0.36] as const,
  filletOffsetZ: 0.028,
  deckleJitterAmp: 0.0045,
};

/**
 * Computes a smooth, physically grounded top-surface profile for the resting
 * left or right page block so it hugs the resting gutter arch of the open pages
 * without ever poking above the lowest open leaf or outside the cover boards.
 */
export function evaluateArchedBlockProfile(
  u: number,
  stackHeight: number,
  openFactor: number,
  pageWidth: number = BOOK_DIMENSIONS.pageWidth,
): { archRise: number; foreEdgeStep: number } {
  const clampedU = Math.max(0, Math.min(1, u));
  const open = Math.max(0, Math.min(1, openFactor));
  const safeH = Math.max(0, stackHeight);

  const pt = evaluatePageCurlVertex(
    clampedU,
    0.5,
    0,
    pageWidth,
    BOOK_DIMENSIONS.pageHeight,
    false,
    0,
    open,
  );
  const maxSafeArch = Math.min(pt.y * 0.72, safeH * 0.85 + 0.045 * open);
  const archRise = Math.max(0, maxSafeArch);
  const foreEdgeStep = open * 0.018 * Math.pow(clampedU, 2.0);

  return { archRise, foreEdgeStep };
}

/**
 * Deterministic subtle per-leaf fore-edge micro-variation in [-deckleJitterAmp, 0]
 * so stacked paper edges look genuinely hand-bound while staying inside cover bounds.
 */
export function computeLeafForeEdgeTrim(leafIndex: number): number {
  if (leafIndex <= 0) return 0;
  const h = Math.sin(leafIndex * 12.9898 + 78.233) * 43758.5453;
  const frac = h - Math.floor(h);
  return -frac * BOOK_REALISM_PROFILE.deckleJitterAmp;
}

/**
 * Computes physically believable gutter ambient occlusion brightness in [0.68, 1]
 * for a page surface point at normalized spine distance `u` in [0, 1].
 */
export function computeGutterCreaseOcclusion(
  u: number,
  turnProgress: number,
  openFactor: number = 1,
): number {
  const clampedU = Math.max(0, Math.min(1, u));
  const t = Math.max(0, Math.min(1, turnProgress));
  const open = Math.max(0, Math.min(1, openFactor));

  const turnLift = Math.sin(t * Math.PI);
  const creaseFactor = Math.exp(-clampedU * 14.0);
  const strength = 0.28 * open * (1 - 0.65 * turnLift);
  return Math.max(0.68, Math.min(1, 1 - creaseFactor * strength));
}

/**
 * Evaluates a subtle page-turn impulse sway offset for the bookmark ribbon tail.
 */
export function computeRibbonSwayOffset(
  tAlongRibbon: number,
  elapsedSec: number,
  impulseEnergy: number,
): { dx: number; dy: number } {
  const t = Math.max(0, Math.min(1, tAlongRibbon));
  if (t <= 0) return { dx: 0, dy: 0 };
  const clampedEnergy = Math.max(0, Math.min(1.5, impulseEnergy));
  const mobility = t * t;
  const idleBreeze = Math.sin(elapsedSec * 1.15 - t * 2.4) * 0.004;
  const turnRipple = Math.sin(elapsedSec * 7.8 - t * 4.5) * 0.026 * clampedEnergy;
  const lift = Math.abs(Math.sin(elapsedSec * 6.2 - t * 3.1)) * 0.008 * clampedEnergy;

  return {
    dx: (idleBreeze + turnRipple) * mobility,
    dy: lift * mobility,
  };
}

/**
 * Computes exact offsets for the sewn paper signatures (quires) visible at
 * the top and bottom spine cavities behind the woven silk headbands.
 */
export function computeSignatureBundleOffsets(totalLeaves: number): number[] {
  const m = computeBookStackMetrics(totalLeaves);
  const count = BOOK_REALISM_PROFILE.signatureCount;
  const span = Math.max(0.03, (m.lastPaperY - m.firstPaperY) * 0.84);
  const offsets: number[] = [];
  for (let i = 0; i < count; i++) {
    const f = count === 1 ? 0 : i / (count - 1) - 0.5;
    offsets.push(f * span);
  }
  return offsets;
}

/**
 * Evaluates the satin ribbon's swallowtail V-notch cutout at the free tail end.
 */
export function evaluateSwallowtailNotch(s: number, maxNotch: number = 0.075): number {
  const clampedS = Math.max(0, Math.min(1, s));
  const distFromCenter = Math.abs(clampedS - 0.5) * 2;
  return (1 - distFromCenter) * Math.max(0, maxNotch);
}
