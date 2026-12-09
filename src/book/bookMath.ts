export interface CurlPoint {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
}

export interface SpringResult {
  value: number;
  velocity: number;
  settled: boolean;
}

export interface BookStackMetrics {
  bottomCoverBottomY: number;
  bottomCoverY: number;
  bottomCoverTopY: number;
  firstPaperY: number;
  paperPitch: number;
  lastPaperY: number;
  topCoverBottomY: number;
  topCoverY: number;
  topCoverTopY: number;
  closedThickness: number;
  closedMidY: number;
}

export const BOOK_DIMENSIONS = {
  pageWidth: 2.16,
  pageHeight: 2.92,
  coverOverhangX: 0.09,
  coverOverhangZ: 0.10,
  coverThickness: 0.056,
  coverFaceOffset: 0.0018,
  paperHalfThickness: 0.002,
  leafPitch: 0.016,
  coverGap: 0.012,
  deskClearance: 0.012,
  spineBulge: 0.048,
} as const;

export function clampSpread(spread: number, totalLeaves: number): number {
  const maxSpread = Math.max(0, totalLeaves);
  return Math.max(0, Math.min(maxSpread, Math.round(spread)));
}

/**
 * Target normalized turn progress for a given leaf index at a given spread.
 * 0 = resting on right stack, 1 = turned over onto left stack.
 */
export function computeLeafTargetTurn(leafIndex: number, currentSpread: number): number {
  return leafIndex < currentSpread ? 1 : 0;
}

/**
 * Computes exact physical Y coordinates for bottom cover, inner paper stack,
 * and top cover so that neither cover board ever intersects or exposes an inner paper leaf,
 * regardless of how many custom pages are added.
 */
export function computeBookStackMetrics(totalLeaves: number): BookStackMetrics {
  const innerCount = Math.max(1, totalLeaves - 2);
  const coverHalf = BOOK_DIMENSIONS.coverThickness * 0.5 + BOOK_DIMENSIONS.coverFaceOffset;
  const bottomCoverBottomY = BOOK_DIMENSIONS.deskClearance;
  const bottomCoverY = bottomCoverBottomY + coverHalf;
  const bottomCoverTopY = bottomCoverY + coverHalf;

  // Keep total paper block height realistic even with many custom leaves while exceeding paper thickness
  const maxPaperBlockSpan = 0.16;
  const paperPitch =
    innerCount > 1
      ? Math.min(BOOK_DIMENSIONS.leafPitch, Math.max(0.007, maxPaperBlockSpan / (innerCount - 1)))
      : BOOK_DIMENSIONS.leafPitch;

  const firstPaperY = bottomCoverTopY + BOOK_DIMENSIONS.coverGap;
  const lastPaperY = firstPaperY + (innerCount - 1) * paperPitch;

  const topCoverBottomY = lastPaperY + BOOK_DIMENSIONS.coverGap;
  const topCoverY = topCoverBottomY + coverHalf;
  const topCoverTopY = topCoverY + coverHalf;

  return {
    bottomCoverBottomY,
    bottomCoverY,
    bottomCoverTopY,
    firstPaperY,
    paperPitch,
    lastPaperY,
    topCoverBottomY,
    topCoverY,
    topCoverTopY,
    closedThickness: topCoverTopY - bottomCoverBottomY,
    closedMidY: (bottomCoverBottomY + topCoverTopY) * 0.5,
  };
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Returns 0 when either the front cover or back cover is closed (or nearly closed),
 * and smoothly transitions to 1 when the book lies open.
 * Compressing to 0 well before the cover reaches horizontal ensures pages flatten
 * completely beneath the closing hardcover with zero interpenetration.
 */
export function computeBookOpenFactor(frontCoverTurn: number, backCoverTurn: number): number {
  const frontOpen = smoothstep(0.16, 0.86, frontCoverTurn);
  const backOpen = smoothstep(0.16, 0.86, 1 - backCoverTurn);
  return frontOpen * backOpen;
}

/**
 * Horizontal centering shift for the whole book group so that:
 * - Closed front cover (spread 0) centers the book body at x = 0 (spine shifts to -W/2)
 * - Open spreads (1 .. totalLeaves-1) center the spine at x = 0
 * - Closed back cover (spread totalLeaves) centers the closed book at x = 0 (spine shifts to +W/2)
 */
export function computeBookCenterShiftX(
  openProgressFront: number,
  openProgressBack: number,
  pageWidth: number = BOOK_DIMENSIONS.pageWidth,
): number {
  const frontClosedFactor = 1 - Math.max(0, Math.min(1, openProgressFront));
  const backClosedFactor = Math.max(0, Math.min(1, openProgressBack));
  return (-frontClosedFactor + backClosedFactor) * (pageWidth * 0.5);
}

/**
 * Exact resting and mid-turn Y elevation for leaf `leafIndex` at `turnProgress` in [0, 1].
 * Guarantees strict monotonic non-intersecting order across hardcover boards and paper leaves
 * on both left and right stacks.
 */
export function computeLeafStackY(
  leafIndex: number,
  turnProgress: number,
  totalLeaves: number,
): number {
  const t = Math.max(0, Math.min(1, turnProgress));
  const m = computeBookStackMetrics(totalLeaves);
  const isFrontCover = leafIndex === 0;
  const isBackCover = leafIndex === totalLeaves - 1;

  let rightY: number;
  let leftY: number;

  if (isFrontCover) {
    rightY = m.topCoverY;
    leftY = m.bottomCoverY;
  } else if (isBackCover) {
    rightY = m.bottomCoverY;
    leftY = m.topCoverY;
  } else {
    const rightRank = Math.max(0, totalLeaves - 2 - leafIndex);
    const leftRank = Math.max(0, leafIndex - 1);
    rightY = m.firstPaperY + rightRank * m.paperPitch;
    leftY = m.firstPaperY + leftRank * m.paperPitch;
  }

  // Smoothstep blend between right and left stack elevations
  const smooth = t * t * (3 - 2 * t);
  // Subtle lift at mid-turn so the turning leaf clears the spine and resting stacks cleanly
  const liftPeak = isFrontCover || isBackCover ? 0.022 : 0.04;
  const clearanceLift = Math.sin(t * Math.PI) * liftPeak;
  return rightY + (leftY - rightY) * smooth + clearanceLift;
}

/**
 * Evaluates a point and upward surface normal on a 3D turning book leaf.
 *
 * Local book coordinates:
 * - u in [0, 1]: 0 at spine, 1 at outer fore-edge
 * - v in [0, 1]: 0 at bottom edge (+pageHeight/2), 1 at top edge (-pageHeight/2)
 * - turnProgress in [0, 1]: 0 = right page (+X), 1 = left page (-X)
 * - hoverLift in [0, 1]: subtle interactive fore-edge lift when pointer hovers a clickable page
 * - openFactor in [0, 1]: 0 when closed (pages pressed flat beneath cover), 1 when open
 */
export function evaluatePageCurlVertex(
  u: number,
  v: number,
  turnProgress: number,
  pageWidth: number,
  pageHeight: number,
  isCover: boolean,
  hoverLift: number = 0,
  openFactor: number = 1,
): CurlPoint {
  const t = Math.max(0, Math.min(1, turnProgress));
  const open = Math.max(0, Math.min(1, openFactor));
  const z = (0.5 - v) * pageHeight;

  if (isCover) {
    // Hardcover board pivots rigidly around the spine hinge
    const angle = t * Math.PI;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const r = u * pageWidth;
    const x = r * cosA;
    const y = r * sinA;
    const nx = -sinA;
    const ny = cosA;
    return { x, y, z, nx, ny, nz: 0 };
  }

  // Flexible paper leaf physics:
  // 1) Base hinge angle rotates smoothly from 0 (right) to PI (left)
  const baseAngle = t * Math.PI;
  // 2) Turn bell curve peaks at t = 0.5 and vanishes at rest (t = 0, t = 1)
  const turnWave = Math.sin(t * Math.PI);
  // 3) Diagonal corner peel bias: bottom-outer corner leads slightly during a turn
  const cornerLead = (1 - v) * 0.16 * turnWave;
  // 4) Progressive bending along u so the fore-edge trails gracefully behind the spine
  const bendLag = -0.52 * turnWave * Math.pow(u, 1.45) + cornerLead * Math.pow(u, 1.3);
  const localAngle = Math.max(0.0, Math.min(Math.PI, baseAngle + bendLag));

  const r = u * pageWidth;
  // Resting gutter arch only appears when the book is open; when closed, covers press pages flat
  const restWeight = 1 - turnWave;
  const gutterArch =
    open * restWeight * 0.082 * Math.sin(Math.pow(u, 0.72) * Math.PI) * (1 - 0.35 * u);
  // Mid-turn air-resistance belly curve
  const turnBelly = turnWave * 0.15 * Math.sin(u * Math.PI);
  // Subtle corner hover anticipation only when book is open
  const hoverCurl =
    open * hoverLift * restWeight * 0.14 * Math.pow(u, 2.2) * (0.45 + 0.55 * (1 - v));

  const cosA = Math.cos(localAngle);
  const sinA = Math.sin(localAngle);

  const normalOffset = gutterArch + turnBelly;
  const x = r * cosA - normalOffset * sinA * (1 - restWeight * 0.85);
  const y = r * sinA + normalOffset * (restWeight + (1 - restWeight) * Math.abs(cosA)) + hoverCurl;

  // Exact 3D surface normal via (dP/du) x (dP/dv) finite differences so lifted corners pitch & roll accurately
  const du = 0.004;
  const u2 = Math.min(1, u + du);
  const u1 = Math.max(0, u - du);
  const spanU = Math.max(1e-5, u2 - u1);

  const dv = 0.004;
  const v2 = Math.min(1, v + dv);
  const v1 = Math.max(0, v - dv);
  const spanV = Math.max(1e-5, v2 - v1);

  const evalSimple = (uu: number, vv: number): [number, number] => {
    const cLead = (1 - vv) * 0.16 * turnWave;
    const bLag = -0.52 * turnWave * Math.pow(uu, 1.45) + cLead * Math.pow(uu, 1.3);
    const lAng = Math.max(0, Math.min(Math.PI, baseAngle + bLag));
    const rr = uu * pageWidth;
    const gA = open * restWeight * 0.082 * Math.sin(Math.pow(uu, 0.72) * Math.PI) * (1 - 0.35 * uu);
    const tB = turnWave * 0.15 * Math.sin(uu * Math.PI);
    const hC = open * hoverLift * restWeight * 0.14 * Math.pow(uu, 2.2) * (0.45 + 0.55 * (1 - vv));
    const nOff = gA + tB;
    const c = Math.cos(lAng);
    const s = Math.sin(lAng);
    const px = rr * c - nOff * s * (1 - restWeight * 0.85);
    const py = rr * s + nOff * (restWeight + (1 - restWeight) * Math.abs(c)) + hC;
    return [px, py];
  };

  const [x1, y1] = evalSimple(u1, v);
  const [x2, y2] = evalSimple(u2, v);
  const tx = (x2 - x1) / spanU;
  const ty = (y2 - y1) / spanU;

  const [xv1, yv1] = evalSimple(u, v1);
  const [xv2, yv2] = evalSimple(u, v2);
  const vx = (xv2 - xv1) / spanV;
  const vy = (yv2 - yv1) / spanV;
  const vz = -pageHeight;

  let nx = ty * vz;
  let ny = -tx * vz;
  let nz = tx * vy - ty * vx;
  const nLen = Math.hypot(nx, ny, nz) || 1;
  nx /= nLen;
  ny /= nLen;
  nz /= nLen;

  return { x, y, z, nx, ny, nz };
}

/**
 * Critically/slightly-underdamped spring step with sub-stepping stability for variable dt.
 */
export function stepSpring(
  current: number,
  target: number,
  velocity: number,
  stiffness: number,
  damping: number,
  dt: number,
): SpringResult {
  const clampedDt = Math.min(Math.max(dt, 0), 0.55);
  const steps = Math.max(1, Math.ceil(clampedDt / 0.016));
  const subDt = clampedDt / steps;

  let x = current;
  let v = velocity;

  for (let i = 0; i < steps; i++) {
    const force = (target - x) * stiffness;
    const accel = force - v * damping;
    v += accel * subDt;
    x += v * subDt;
  }

  // Clamp softly within [0, 1] physical page hinge bounds
  if (x < 0) {
    x = 0;
    if (v < 0) v = 0;
  } else if (x > 1) {
    x = 1;
    if (v > 0) v = 0;
  }

  const settled = Math.abs(target - x) < 0.0008 && Math.abs(v) < 0.002;
  if (settled) {
    return { value: target, velocity: 0, settled: true };
  }

  return { value: x, velocity: v, settled: false };
}

export type ResponsiveCameraPresetKey =
  | 'studio'
  | 'reading'
  | 'reading-left'
  | 'reading-right'
  | 'binding'
  | 'plush'
  | 'frame'
  | 'troy'
  | 'garden'
  | 'window-right'
  | 'owl'
  | 'bird'
  | 'moon'
  | 'snowglobe';

export interface ResponsiveCameraFrame {
  pos: [number, number, number];
  target: [number, number, number];
  fov: number;
}

export interface MobileReadingStep {
  spread: number;
  preset: ResponsiveCameraPresetKey;
}

/**
 * Detects portrait mobile viewports where single-page reading focus dramatically
 * improves readability compared to squeezing a wide double-page spread horizontally.
 */
export function isPortraitMobileViewport(width: number, height: number): boolean {
  const safeHeight = Math.max(height, 1);
  return width < 768 && width / safeHeight < 0.92;
}

/**
 * Steps page-by-page (Left -> Right -> Next Spread Left) while in single-page reading mode,
 * or full spreads when viewing the whole desk / props.
 */
export function stepMobileReadingPage(
  currentSpread: number,
  totalLeaves: number,
  preset: ResponsiveCameraPresetKey,
  direction: 'next' | 'prev',
): MobileReadingStep {
  const isSinglePageMode = preset === 'reading-left' || preset === 'reading-right';
  if (!isSinglePageMode) {
    const delta = direction === 'next' ? 1 : -1;
    return {
      spread: clampSpread(currentSpread + delta, totalLeaves),
      preset,
    };
  }

  // Closed front cover (spread 0)
  if (currentSpread <= 0) {
    if (direction === 'next') {
      return {
        spread: clampSpread(1, totalLeaves),
        preset: 'reading-left',
      };
    }
    return { spread: 0, preset: 'reading-left' };
  }

  // Closed back cover (spread === totalLeaves)
  if (currentSpread >= totalLeaves) {
    if (direction === 'prev') {
      const prev = clampSpread(totalLeaves - 1, totalLeaves);
      return {
        spread: prev,
        preset: prev > 0 ? 'reading-right' : 'reading-left',
      };
    }
    return { spread: totalLeaves, preset: 'reading-left' };
  }

  // Open two-page spread (1 .. totalLeaves - 1)
  if (direction === 'next') {
    if (preset === 'reading-left') {
      return { spread: currentSpread, preset: 'reading-right' };
    }
    return {
      spread: clampSpread(currentSpread + 1, totalLeaves),
      preset: 'reading-left',
    };
  }

  // direction === 'prev'
  if (preset === 'reading-right') {
    return { spread: currentSpread, preset: 'reading-left' };
  }
  const prevSpread = clampSpread(currentSpread - 1, totalLeaves);
  return {
    spread: prevSpread,
    preset: prevSpread === 0 ? 'reading-left' : 'reading-right',
  };
}

/**
 * Computes a comfortable vertical FOV across desktop and portrait mobile screens.
 */
export function computeResponsiveFov(aspect: number): number {
  const safeAspect = Math.max(0.32, aspect);
  if (safeAspect >= 1.0) return 36;
  return Math.min(52, 36 / Math.pow(safeAspect, 0.34));
}

/**
 * Adapts desktop 3D camera presets smoothly for portrait mobile screens so single-page
 * reading fills ~90% of mobile width with crisp legible handwriting, and the full desk,
 * seated plush figurine, and framed portrait stay centered above the mobile dock.
 */
export function computeResponsiveCameraFrame(
  preset: ResponsiveCameraPresetKey,
  desktopPos: [number, number, number],
  desktopTarget: [number, number, number],
  aspect: number,
  bookClosed: boolean = false,
): ResponsiveCameraFrame {
  const safeAspect = Math.max(0.32, aspect);
  const fov = computeResponsiveFov(safeAspect);

  if (preset === 'reading-left' || preset === 'reading-right') {
    const pageCenterX = bookClosed
      ? 0
      : preset === 'reading-left'
        ? -(BOOK_DIMENSIONS.pageWidth * 0.5 + 0.02)
        : BOOK_DIMENSIONS.pageWidth * 0.5 + 0.02;

    // Fit one full page (2.16 wide x 2.92 tall) with ~10% visual margin horizontally
    // and comfortable clearance for the compact header and bottom dock vertically.
    const fovRad = (fov * Math.PI) / 180;
    const tanHalfFov = Math.tan(fovRad * 0.5);
    const desiredVisibleWidth = BOOK_DIMENSIONS.pageWidth + 0.24; // ~2.40 world units
    const halfHForWidth = (desiredVisibleWidth * 0.5) / safeAspect;
    const halfHForHeight = (BOOK_DIMENSIONS.pageHeight + 1.25) * 0.5;
    const halfH = Math.max(halfHForWidth, halfHForHeight);
    const heightAbovePage = halfH / tanHalfFov;

    // Slight positive Z shift lifts the page cleanly into the optical middle above the mobile dock
    const targetZ = safeAspect < 1.0 ? 0.16 : 0.06;
    const targetY = 0.14;
    // Gentle 6.5° overhead reading angle keeps handwriting distortion-free while showing 3D page depth
    const tiltZ = heightAbovePage * 0.115;

    return {
      pos: [pageCenterX, targetY + heightAbovePage, targetZ + tiltZ],
      target: [pageCenterX, targetY, targetZ],
      fov,
    };
  }

  if (safeAspect >= 1.1) {
    return {
      pos: [...desktopPos],
      target: [...desktopTarget],
      fov,
    };
  }

  // Smooth blend from 0 (landscape/tablet >= 1.1) to 1 (portrait phone ~0.46)
  const blend = Math.max(0, Math.min(1, (1.1 - safeAspect) / (1.1 - 0.46)));

  const distanceMultByPreset: Record<Exclude<ResponsiveCameraPresetKey, 'reading-left' | 'reading-right'>, number> = {
    studio: 1.84,
    reading: 1.96,
    binding: 1.50,
    plush: 1.18,
    frame: 1.26,
    troy: 1.48,
    garden: 1.72,
    'window-right': 1.16,
    owl: 1.18,
    bird: 1.24,
    moon: 1.12,
    snowglobe: 1.24,
  };
  const targetOffsetByPreset: Record<
    Exclude<ResponsiveCameraPresetKey, 'reading-left' | 'reading-right'>,
    [number, number, number]
  > = {
    studio: [0.06, 0.0, 0.34],
    reading: [0.0, 0.0, 0.24],
    binding: [0.0, 0.0, 0.22],
    plush: [0.0, -0.08, 0.0],
    frame: [0.0, -0.07, 0.0],
    troy: [0.02, -0.05, 0.14],
    garden: [0.0, -0.34, 0.0],
    'window-right': [0.0, -0.05, 0.0],
    owl: [0.0, -0.04, 0.0],
    bird: [0.0, -0.05, 0.0],
    moon: [0.0, 0.04, 0.0],
    snowglobe: [0.0, -0.04, 0.0],
  };

  const distScale = 1 + (distanceMultByPreset[preset] - 1) * blend;
  const [ox, oy, oz] = targetOffsetByPreset[preset];

  const tx = desktopTarget[0] + ox * blend;
  const ty = desktopTarget[1] + oy * blend;
  const tz = desktopTarget[2] + oz * blend;

  const dx = desktopPos[0] - desktopTarget[0];
  const dy = desktopPos[1] - desktopTarget[1];
  const dz = desktopPos[2] - desktopTarget[2];

  return {
    pos: [tx + dx * distScale, ty + dy * distScale, tz + dz * distScale],
    target: [tx, ty, tz],
    fov,
  };
}

