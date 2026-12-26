import { WINDOW_ROOM_BOUNDS } from './snowMath';
import { TROY_DIORAMA_PLACEMENT } from './troyDioramaMath';

export type GarlandEdgeId = 'top' | 'right' | 'bottom' | 'left';
export type GarlandLightingMood = 'lamp' | 'daylight' | 'twilight';
export type GarlandPatternMode = 'cozy-twinkle' | 'golden-wave' | 'starlight' | 'candle-calm';

export const GARLAND_PATTERN_ORDER: readonly GarlandPatternMode[] = [
  'cozy-twinkle',
  'golden-wave',
  'starlight',
  'candle-calm',
];

export const GARLAND_PATTERN_LABELS: Record<GarlandPatternMode, string> = {
  'cozy-twinkle': 'Тёплое мерцание',
  'golden-wave': 'Золотая волна',
  starlight: 'Звёздный иней',
  'candle-calm': 'Спокойный свет',
};

export function cycleBookshelfGarlandMode(current: GarlandPatternMode): GarlandPatternMode {
  const idx = GARLAND_PATTERN_ORDER.indexOf(current);
  return GARLAND_PATTERN_ORDER[(idx + 1) % GARLAND_PATTERN_ORDER.length];
}

export function getGarlandPatternLabel(mode: GarlandPatternMode): string {
  return GARLAND_PATTERN_LABELS[mode] ?? GARLAND_PATTERN_LABELS['cozy-twinkle'];
}

/**
 * Evaluates a playful smooth spring pull-out Z offset (meters) for a clicked shelf volume.
 */
export function evaluateBookPullOffset(elapsedSec: number, durationSec: number = 1.25): number {
  if (durationSec <= 0 || elapsedSec < 0 || elapsedSec >= durationSec) {
    return 0;
  }
  const p = elapsedSec / durationSec;
  const bell = Math.sin(p * Math.PI);
  const elastic = 1 + Math.sin(p * Math.PI * 3) * 0.14 * (1 - p);
  return Math.max(0, bell * elastic * 0.088);
}

export interface StudioBookshelfPlacement {
  centerX: number;
  width: number;
  bottomY: number;
  topY: number;
  height: number;
  depth: number;
  backZ: number;
  frontZ: number;
  shelfThickness: number;
  sideThickness: number;
  corniceHeight: number;
  corniceOverhangX: number;
  corniceOverhangZ: number;
  studioCameraPos: readonly [number, number, number];
  studioCameraTarget: readonly [number, number, number];
}

export interface BookshelfBookSpec {
  id: number;
  /** Local X center relative to bookshelf centerX */
  localX: number;
  /** Local Y center relative to shelf interior floor (0 = resting on shelf top) */
  localY: number;
  /** Local Z offset relative to shelf center Z */
  localZ: number;
  width: number;
  height: number;
  depth: number;
  /** Lean tilt in radians around Z (0 = upright) */
  tiltZ: number;
  /** Whether the book lies horizontally in a small decorative stack */
  horizontal: boolean;
  /** Cover hex color */
  coverHex: number;
  /** Whether to render decorative brass/gold spine bands */
  hasGoldBands: boolean;
}

export interface GarlandBulbSpec {
  index: number;
  edge: GarlandEdgeId;
  /** Normalized progress along the entire perimeter loop [0, 1) */
  perimeterT: number;
  /** World-space position of the glowing bulb center */
  x: number;
  y: number;
  z: number;
  /** Deterministic primary twinkle phase in radians */
  phase: number;
  /** Primary breath frequency (rad/sec) */
  speed: number;
  /** Secondary harmonic frequency (rad/sec) */
  secondarySpeed: number;
  /** Independent sparkle phase in radians */
  sparklePhase: number;
  /** Warm color temperature tint in [0, 1] (0 = honey amber, 0.5 = warm gold, 1 = champagne ivory) */
  colorTemp: number;
  /** Relative bulb size multiplier around 1.0 */
  sizeScale: number;
}

export interface BookshelfPerimeterGarlandSpec {
  strands: Record<GarlandEdgeId, Array<[number, number, number]>>;
  cornerPins: Array<[number, number, number]>;
  bulbs: GarlandBulbSpec[];
}

export interface GarlandTwinkleOptions {
  studioActive: boolean;
  reducedMotion: boolean;
  mood: GarlandLightingMood;
  bloodMoon: boolean;
  patternMode?: GarlandPatternMode;
  pulseBoost?: number;
}

export interface GarlandTwinkleSample {
  /** Overall bulb luminous intensity multiplier (~0.35 .. 1.65) */
  brightness: number;
  /** Additive glow halo opacity in [0.08, 0.96] */
  haloOpacity: number;
  /** Additive glow halo world scale */
  haloScale: number;
  /** Subtle pulsing bulb geometry scale */
  bulbScale: number;
  /** Color warmth shift in [0, 1] (higher = brighter warm-ivory sparkle peak) */
  sparkleMix: number;
}

export interface BookshelfClearanceReport {
  clearsMuralTop: boolean;
  clearsWindowLeft: boolean;
  clearsLeftRoomWall: boolean;
  clearsTroyDiorama: boolean;
  allClear: boolean;
}

/**
 * Architectural placement of the handcrafted oiled-walnut studio bookshelf mounted
 * cleanly on the back-left wall above the fox-in-black-star mural and clear of the
 * left window curtain, Troy diorama, and top-left HUD title.
 */
export const STUDIO_BOOKSHELF_PLACEMENT: StudioBookshelfPlacement = (() => {
  const width = 2.04;
  const bottomY = 2.24;
  const height = 0.65;
  const depth = 0.36;
  const backZ = WINDOW_ROOM_BOUNDS.wallFrontZ; // -2.06

  return {
    centerX: -3.44,
    width,
    bottomY,
    topY: bottomY + height, // 2.89
    height,
    depth,
    backZ,
    frontZ: backZ + depth, // -1.70
    shelfThickness: 0.042,
    sideThickness: 0.042,
    corniceHeight: 0.052,
    corniceOverhangX: 0.048,
    corniceOverhangZ: 0.034,
    studioCameraPos: [-0.56, 3.30, 6.84],
    studioCameraTarget: [-0.58, 1.02, -0.24],
  };
})();

/**
 * Deterministic PRNG (Mulberry32) so book proportions, lean angles, and fairy-light
 * twinkle phases remain rich, organic, and 100% reproducible across sessions and tests.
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

const BOOK_PALETTE: readonly number[] = [
  0x5d2029, // deep oxblood burgundy leather
  0x243e3b, // dark evergreen teal cloth
  0x8b5d2b, // antique honey ochre
  0x2a334d, // twilight navy indigo
  0x743728, // burnt sienna terracotta
  0xb9a686, // aged linen parchment
  0x462b4c, // aubergine plum velvet
  0x465233, // deep sage olive buckram
  0x653f28, // rich espresso chestnut
  0x2e4958, // storm slate blue cloth
];

/**
 * Generates an organic, non-overlapping row of hardcover books resting inside the
 * studio bookshelf cavity (left upright cluster, gently leaning companion books,
 * and a cozy horizontal 2-book stack on the right end for a tiny decorative accent).
 */
export function generateBookshelfBooks(
  placement: StudioBookshelfPlacement = STUDIO_BOOKSHELF_PLACEMENT,
): BookshelfBookSpec[] {
  const rand = mulberry32(20260419);
  const innerHalfW = placement.width * 0.5 - placement.sideThickness - 0.04;
  const innerHeight = placement.height - placement.shelfThickness - placement.corniceHeight - 0.04;
  const books: BookshelfBookSpec[] = [];

  // Reserve the rightmost ~0.44 units for a neat horizontal stack of 2 books + decor accent
  const uprightMaxX = innerHalfW - 0.48;
  let cursorX = -innerHalfW + 0.04;
  let id = 0;

  while (cursorX < uprightMaxX - 0.14 && id < 15) {
    const w = 0.068 + rand() * 0.044;
    if (cursorX + w > uprightMaxX) break;

    const h = Math.min(innerHeight - 0.05, 0.30 + rand() * 0.16);
    const d = 0.21 + rand() * 0.055;
    const coverHex = BOOK_PALETTE[(id * 3 + Math.floor(rand() * 2)) % BOOK_PALETTE.length];

    books.push({
      id,
      localX: cursorX + w * 0.5,
      localY: h * 0.5,
      localZ: (rand() - 0.5) * 0.025,
      width: w,
      height: h,
      depth: d,
      tiltZ: 0,
      horizontal: false,
      coverHex,
      hasGoldBands: id % 2 === 0 || rand() > 0.45,
    });

    cursorX += w + 0.008 + (id === 6 ? 0.024 : 0);
    id += 1;
  }

  // Add one gently leaning book resting against the rightmost upright book
  if (books.length > 0 && cursorX + 0.13 < uprightMaxX + 0.09) {
    const leanW = 0.072;
    const leanH = Math.min(innerHeight - 0.07, 0.38);
    const leanTilt = 0.22; // tilts top toward -X (leaning onto the upright stack)
    const leanX = cursorX + leanW * 0.5 + Math.sin(leanTilt) * leanH * 0.5 + 0.012;
    books.push({
      id: id++,
      localX: leanX,
      localY: Math.cos(leanTilt) * leanH * 0.5,
      localZ: 0.005,
      width: leanW,
      height: leanH,
      depth: 0.23,
      tiltZ: leanTilt,
      horizontal: false,
      coverHex: 0x7c313b,
      hasGoldBands: true,
    });
  }

  // Horizontal stack of 2 vintage volumes on the right flank (creates breathing room & height variety)
  const stackCenterX = innerHalfW - 0.21;
  const bottomBookThick = 0.074;
  const topBookThick = 0.062;
  books.push({
    id: id++,
    localX: stackCenterX,
    localY: bottomBookThick * 0.5,
    localZ: 0.008,
    width: 0.34,
    height: bottomBookThick,
    depth: 0.24,
    tiltZ: 0,
    horizontal: true,
    coverHex: 0x2f4b46,
    hasGoldBands: true,
  });
  books.push({
    id: id++,
    localX: stackCenterX - 0.014,
    localY: bottomBookThick + topBookThick * 0.5,
    localZ: 0.004,
    width: 0.29,
    height: topBookThick,
    depth: 0.215,
    tiltZ: 0,
    horizontal: true,
    coverHex: 0x9b6e39,
    hasGoldBands: true,
  });

  return books;
}

/**
 * Computes the 4 connected perimeter fairy-light garland strands (top cornice swags,
 * right vertical drape, bottom under-shelf swags, and left vertical drape) along with
 * corner anchor pins and 30 individually phased twinkling micro-bulbs.
 */
export function computeBookshelfPerimeterGarlandSpec(
  placement: StudioBookshelfPlacement = STUDIO_BOOKSHELF_PLACEMENT,
): BookshelfPerimeterGarlandSpec {
  const rand = mulberry32(20261224);
  const halfW = placement.width * 0.5 + placement.corniceOverhangX * 0.72;
  const leftX = placement.centerX - halfW;
  const rightX = placement.centerX + halfW;
  const topY = placement.topY + 0.012;
  const bottomY = placement.bottomY - 0.01;
  const frontZ = placement.frontZ + placement.corniceOverhangZ + 0.018;

  const cornerPins: Array<[number, number, number]> = [
    [leftX, topY, frontZ - 0.006],
    [rightX, topY, frontZ - 0.006],
    [rightX, bottomY, frontZ - 0.006],
    [leftX, bottomY, frontZ - 0.006],
  ];

  const strands: Record<GarlandEdgeId, Array<[number, number, number]>> = {
    top: [],
    right: [],
    bottom: [],
    left: [],
  };

  const rawBulbs: Array<{ edge: GarlandEdgeId; x: number; y: number; z: number }> = [];

  // 1. Top cornice strand: 3 graceful festoon swags across the crown molding
  const topSegs = 30;
  const topSwags = 3;
  const topSag = 0.068;
  for (let i = 0; i <= topSegs; i++) {
    const t = i / topSegs;
    const x = leftX + (rightX - leftX) * t;
    const bayPhase = (t * topSwags) % 1;
    const sag = Math.sin(bayPhase * Math.PI) * topSag;
    const zOut = Math.sin(bayPhase * Math.PI) * 0.016;
    const y = topY - sag;
    const z = frontZ + zOut;
    strands.top.push([x, y, z]);
    if (i > 0 && i < topSegs && i % 3 === 0) {
      rawBulbs.push({ edge: 'top', x, y: y - 0.012, z: z + 0.01 });
    }
  }

  // 2. Right vertical drape: gentle organic outward bow down the right side cheek
  const sideSegs = 16;
  const sideBow = 0.038;
  for (let i = 0; i <= sideSegs; i++) {
    const t = i / sideSegs;
    const y = topY + (bottomY - topY) * t;
    const bow = Math.sin(t * Math.PI) * sideBow + Math.sin(t * Math.PI * 2) * 0.01;
    const zOut = Math.sin(t * Math.PI) * 0.014;
    const x = rightX + bow;
    const z = frontZ + zOut;
    strands.right.push([x, y, z]);
    if (i > 0 && i < sideSegs && i % 3 === 0) {
      rawBulbs.push({ edge: 'right', x: x + 0.008, y, z: z + 0.01 });
    }
  }

  // 3. Bottom under-shelf strand: 3 cozy draped swags running right to left under the shelf lip
  const bottomSegs = 30;
  const bottomSwags = 3;
  const bottomSag = 0.058;
  for (let i = 0; i <= bottomSegs; i++) {
    const t = i / bottomSegs;
    const x = rightX + (leftX - rightX) * t;
    const bayPhase = (t * bottomSwags) % 1;
    const sag = Math.sin(bayPhase * Math.PI) * bottomSag;
    const zOut = Math.sin(bayPhase * Math.PI) * 0.015;
    const y = bottomY - sag;
    const z = frontZ + zOut;
    strands.bottom.push([x, y, z]);
    if (i > 0 && i < bottomSegs && i % 3 === 0) {
      rawBulbs.push({ edge: 'bottom', x, y: y - 0.012, z: z + 0.01 });
    }
  }

  // 4. Left vertical drape: mirrored organic outward bow running bottom to top up the left cheek
  for (let i = 0; i <= sideSegs; i++) {
    const t = i / sideSegs;
    const y = bottomY + (topY - bottomY) * t;
    const bow = Math.sin(t * Math.PI) * sideBow - Math.sin(t * Math.PI * 2) * 0.01;
    const zOut = Math.sin(t * Math.PI) * 0.014;
    const x = leftX - bow;
    const z = frontZ + zOut;
    strands.left.push([x, y, z]);
    if (i > 0 && i < sideSegs && i % 3 === 0) {
      rawBulbs.push({ edge: 'left', x: x - 0.008, y, z: z + 0.01 });
    }
  }

  const totalBulbs = rawBulbs.length;
  const bulbs: GarlandBulbSpec[] = rawBulbs.map((b, idx) => ({
    index: idx,
    edge: b.edge,
    perimeterT: idx / Math.max(1, totalBulbs),
    x: b.x,
    y: b.y,
    z: b.z,
    phase: rand() * Math.PI * 2,
    speed: 1.55 + rand() * 1.45,
    secondarySpeed: 2.85 + rand() * 2.15,
    sparklePhase: rand() * Math.PI * 2,
    colorTemp: rand(),
    sizeScale: 0.9 + rand() * 0.24,
  }));

  return { strands, cornerPins, bulbs };
}

/**
 * Evaluates smooth, organic multi-harmonic twinkling for a single perimeter garland bulb.
 * - Combines gentle warm breathing, a traveling shimmer wave around the shelf perimeter,
 *   and delicate soft sparkle peaks (never harsh strobing).
 * - Emphasized luminance and twinkle depth when `studioActive === true`.
 * - Steady, calm warm glow when `reducedMotion === true`.
 */
export function evaluateGarlandBulbTwinkle(
  bulb: GarlandBulbSpec,
  elapsedSec: number,
  options: GarlandTwinkleOptions,
): GarlandTwinkleSample {
  const {
    studioActive,
    reducedMotion,
    mood,
    bloodMoon,
    patternMode = 'cozy-twinkle',
    pulseBoost = 0,
  } = options;

  // Mood-aware baseline luminosity (coziest in lamp/twilight, soft warm accent in daylight)
  let moodBase = 1.0;
  if (mood === 'daylight') {
    moodBase = 0.62;
  } else if (mood === 'twilight') {
    moodBase = bloodMoon ? 1.24 : 1.18;
  }

  const studioMult = studioActive ? 1.0 : 0.72;
  const boost = Math.max(0, Math.min(0.65, Number.isFinite(pulseBoost) ? pulseBoost : 0));

  if (reducedMotion || patternMode === 'candle-calm') {
    const steadyBrightness = Math.min(
      1.95,
      moodBase * studioMult * (0.86 + bulb.colorTemp * 0.12) + boost * 0.6,
    );
    return {
      brightness: steadyBrightness,
      haloOpacity: Math.min(0.96, Math.max(0.14, 0.56 * steadyBrightness)),
      haloScale: 0.175 * bulb.sizeScale * (0.88 + 0.16 * moodBase + boost * 0.25),
      bulbScale: bulb.sizeScale * (1 + boost * 0.14),
      sparkleMix: Math.min(1, 0.25 + bulb.colorTemp * 0.25 + boost * 0.35),
    };
  }

  const t = Number.isFinite(elapsedSec) ? elapsedSec : 0;

  // 1. Primary gentle breath oscillation per bulb in [0, 1]
  const breath = 0.5 + 0.5 * Math.sin(t * bulb.speed + bulb.phase);
  // 2. Secondary counter-harmonic shimmer in [0, 1]
  const shimmer = 0.5 + 0.5 * Math.sin(t * bulb.secondarySpeed + bulb.sparklePhase);
  // 3. Soft travelling luminance wave gliding continuously clockwise around the shelf perimeter
  const waveFreq = patternMode === 'golden-wave' ? 3.8 : 1.65;
  const waveRaw = 0.5 + 0.5 * Math.sin(t * waveFreq - bulb.perimeterT * Math.PI * 4.0);
  const wave = patternMode === 'golden-wave' ? Math.pow(waveRaw, 2.2) : waveRaw;
  // 4. Delicate crystalline sparkle crest (raised power curve for soft pinpoint glints)
  const sparkleSpeed = patternMode === 'starlight' ? bulb.speed * 1.15 : bulb.speed * 0.62;
  const sparkleRaw = Math.max(0, Math.sin(t * sparkleSpeed + bulb.sparklePhase * 1.37));
  const sparkle = sparkleRaw * sparkleRaw * sparkleRaw * sparkleRaw;

  const twinkleDepth = studioActive ? 1.0 : 0.55;
  let combined: number;
  if (patternMode === 'golden-wave') {
    combined = 0.22 + (breath * 0.14 + wave * 0.92 + sparkle * 0.26) * twinkleDepth;
  } else if (patternMode === 'starlight') {
    combined = 0.24 + (breath * 0.22 + shimmer * 0.32 + sparkle * 1.05) * twinkleDepth;
  } else {
    combined =
      0.26 +
      (breath * 0.36 + shimmer * 0.24 + wave * 0.20 + sparkle * 0.58) * twinkleDepth;
  }

  const brightness = Math.max(
    0.22,
    Math.min(1.95, moodBase * studioMult * combined + boost * 0.72),
  );
  const haloOpacity = Math.max(0.08, Math.min(0.96, 0.14 + brightness * 0.62));
  const haloScale =
    0.155 * bulb.sizeScale * (0.64 + brightness * 0.50 + sparkle * 0.28 * twinkleDepth + boost * 0.22);
  const bulbScale =
    bulb.sizeScale * (0.90 + brightness * 0.14 + sparkle * 0.10 * twinkleDepth + boost * 0.12);
  const sparkleMix = Math.max(
    0,
    Math.min(
      1,
      (patternMode === 'starlight' ? 0.32 : 0.10) +
        bulb.colorTemp * 0.28 +
        sparkle * 0.64 * twinkleDepth +
        boost * 0.3,
    ),
  );

  return {
    brightness,
    haloOpacity,
    haloScale,
    bulbScale,
    sparkleMix,
  };
}

/**
 * Validates that the studio bookshelf clears the fox mural, main window opening,
 * left room wall, and Troy diorama enclosure with positive safety margins.
 */
export function validateBookshelfClearance(
  placement: StudioBookshelfPlacement = STUDIO_BOOKSHELF_PLACEMENT,
): BookshelfClearanceReport {
  const halfW = placement.width * 0.5 + placement.corniceOverhangX;
  const leftX = placement.centerX - halfW;
  const rightX = placement.centerX + halfW;

  const muralTopY =
    WINDOW_ROOM_BOUNDS.leftWallMural.centerY + WINDOW_ROOM_BOUNDS.leftWallMural.height * 0.5;
  const troyBackZ = TROY_DIORAMA_PLACEMENT.centerZ - TROY_DIORAMA_PLACEMENT.depth * 0.5;

  const clearsMuralTop = placement.bottomY >= muralTopY + 0.015;
  const clearsWindowLeft = rightX <= WINDOW_ROOM_BOUNDS.windowLeftX - 0.18;
  const clearsLeftRoomWall = leftX >= -WINDOW_ROOM_BOUNDS.roomHalfWidth + 0.5;
  const clearsTroyDiorama = placement.frontZ + placement.corniceOverhangZ <= troyBackZ - 0.35;

  return {
    clearsMuralTop,
    clearsWindowLeft,
    clearsLeftRoomWall,
    clearsTroyDiorama,
    allClear: clearsMuralTop && clearsWindowLeft && clearsLeftRoomWall && clearsTroyDiorama,
  };
}

/**
 * Pure perspective projection helper for unit-testing studio camera visibility
 * of the bookshelf and its perimeter garlands without requiring WebGL.
 */
export function projectPointInStudioView(
  point: readonly [number, number, number],
  camPos: readonly [number, number, number] = STUDIO_BOOKSHELF_PLACEMENT.studioCameraPos,
  camTarget: readonly [number, number, number] = STUDIO_BOOKSHELF_PLACEMENT.studioCameraTarget,
  fovDeg: number = 36,
  aspect: number = 1440 / 900,
): { ndcX: number; ndcY: number; inFront: boolean } {
  const fx = camTarget[0] - camPos[0];
  const fy = camTarget[1] - camPos[1];
  const fz = camTarget[2] - camPos[2];
  const fl = Math.hypot(fx, fy, fz) || 1;
  const F: [number, number, number] = [fx / fl, fy / fl, fz / fl];

  // R = normalize(F x (0, 1, 0)) = normalize(-Fz, 0, Fx)
  const rx = -F[2];
  const ry = 0;
  const rz = F[0];
  const rl = Math.hypot(rx, ry, rz) || 1;
  const R: [number, number, number] = [rx / rl, 0, rz / rl];

  // U = R x F
  const U: [number, number, number] = [
    R[1] * F[2] - R[2] * F[1],
    R[2] * F[0] - R[0] * F[2],
    R[0] * F[1] - R[1] * F[0],
  ];

  const vx = point[0] - camPos[0];
  const vy = point[1] - camPos[1];
  const vz = point[2] - camPos[2];

  const depth = vx * F[0] + vy * F[1] + vz * F[2];
  const tanHalfFov = Math.tan(((fovDeg * Math.PI) / 180) * 0.5);
  const ndcX = (vx * R[0] + vy * R[1] + vz * R[2]) / (depth * tanHalfFov * aspect);
  const ndcY = (vx * U[0] + vy * U[1] + vz * U[2]) / (depth * tanHalfFov);

  return { ndcX, ndcY, inFront: depth > 0.1 };
}
