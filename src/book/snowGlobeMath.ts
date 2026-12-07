export const SNOWGLOBE_STORAGE_KEY = 'diary-snowglobe-state-v1';
export const MAX_TREE_ORNAMENTS = 48;

export type TreeStage = 0 | 1 | 2 | 3;
export type TreeTopperId = 'none' | 'star' | 'spire' | 'snowflake' | 'angel';
export type TreeGarlandId = 'none' | 'warm' | 'multicolor' | 'ice' | 'candles' | 'tinsel';
export type TreeBeadsId = 'none' | 'gold-beads' | 'pearl-beads' | 'red-ribbon' | 'tinsel';
export type TreeSkirtId = 'stand' | 'basket' | 'velvet';
export type OrnamentKind =
  | 'bauble'
  | 'star'
  | 'candy'
  | 'bell'
  | 'pinecone'
  | 'lantern'
  | 'gingerbread'
  | 'bow'
  | 'icicle';

export type SnowmanStage = 0 | 1 | 2 | 3;
export type SnowmanHatId = 'none' | 'tophat' | 'bucket' | 'beanie' | 'santa' | 'ushanka';
export type SnowmanScarfId = 'none' | 'crimson' | 'emerald' | 'gold' | 'sapphire' | 'plum' | 'plaid';
export type SnowmanNoseId = 'carrot' | 'twig' | 'button';
export type SnowmanEyesId = 'coal' | 'buttons' | 'cheerful' | 'glasses';
export type SnowmanArmsId = 'twigs' | 'mittens' | 'broom' | 'lantern';
export type SnowmanAccessoryId = 'none' | 'cocoa' | 'bowtie' | 'holly';

export interface TreeOrnament {
  id: string;
  kind: OrnamentKind;
  color: string;
  heightNorm: number; // 0.08 .. 0.91 along the foliage height
  angleRad: number;   // 0 .. 2*PI around the tree trunk
  scale: number;      // 0.8 .. 1.3
}

export interface TreeState {
  stage: TreeStage;
  topper: TreeTopperId;
  garland: TreeGarlandId;
  beads: TreeBeadsId;
  skirt: TreeSkirtId;
  snowDusting: boolean;
  gifts: boolean;
  ornaments: TreeOrnament[];
}

export interface SnowmanState {
  stage: SnowmanStage;
  hat: SnowmanHatId;
  hatColor: string;
  scarf: SnowmanScarfId;
  nose: SnowmanNoseId;
  eyes: SnowmanEyesId;
  arms: SnowmanArmsId;
  accessory: SnowmanAccessoryId;
  buttonColor: string;
  rosyCheeks: boolean;
}

export interface SnowGlobeState {
  version: 1;
  snowfallEnabled: boolean;
  tree: TreeState;
  snowman: SnowmanState;
}

export interface ColorSwatchOption {
  hex: string;
  label: string;
}

export const ORNAMENT_PALETTE: readonly ColorSwatchOption[] = [
  { hex: '#c42430', label: 'Рубин' },
  { hex: '#e2b44e', label: 'Золото' },
  { hex: '#5daae0', label: 'Лёд' },
  { hex: '#2b8252', label: 'Изумруд' },
  { hex: '#f0e6d6', label: 'Жемчуг' },
  { hex: '#8b46b0', label: 'Слива' },
  { hex: '#d47448', label: 'Медь' },
  { hex: '#d87a98', label: 'Роза' },
];

export const HAT_COLOR_PALETTE: readonly ColorSwatchOption[] = [
  { hex: '#242028', label: 'Графит' },
  { hex: '#98242c', label: 'Бордо' },
  { hex: '#284f3f', label: 'Хвоя' },
  { hex: '#304975', label: 'Индиго' },
  { hex: '#7a4d2a', label: 'Орех' },
  { hex: '#dcd0bc', label: 'Шерсть' },
];

export const BUTTON_COLOR_PALETTE: readonly ColorSwatchOption[] = [
  { hex: '#222026', label: 'Уголь' },
  { hex: '#c22932', label: 'Клюква' },
  { hex: '#d8a944', label: 'Латунь' },
  { hex: '#3876b2', label: 'Сапфир' },
  { hex: '#2c784c', label: 'Хвоя' },
];

export const SCARF_HEX_MAP: Record<
  Exclude<SnowmanScarfId, 'none'>,
  { primary: string; stripe: string; plaid?: boolean }
> = {
  crimson: { primary: '#b5242e', stripe: '#f2d388' },
  emerald: { primary: '#246848', stripe: '#ebd9b4' },
  gold: { primary: '#c89430', stripe: '#fff0c8' },
  sapphire: { primary: '#2c568c', stripe: '#cde2f6' },
  plum: { primary: '#6c357a', stripe: '#e8c4de' },
  plaid: { primary: '#9e212a', stripe: '#22593e', plaid: true },
};

/**
 * Physical placement of the handcrafted glass snow globe on the right side
 * of the walnut desk, clearly separated to the right of the chibi plush figurine
 * (PLUSH_DESK_PLACEMENT: x = 2.66, z = -0.68, footprintRadius = 0.38).
 */
export const SNOWGLOBE_DESK_PLACEMENT = {
  x: 3.58,
  y: 0,
  z: -0.34,
  baseRadius: 0.355,
  baseHeight: 0.21,
  domeRadius: 0.395,
  domeCenterY: 0.56,
  miniatureFloorY: 0.225,
  miniatureScale: 0.145,
  inspectCameraPos: [2.88, 1.06, 1.24] as readonly [number, number, number],
  inspectCameraTarget: [3.58, 0.44, -0.34] as readonly [number, number, number],
  enterDistanceThreshold: 2.38,
} as const;

/**
 * Local layout coordinates shared between the full-scale snowy sanctuary alcove
 * and the live miniature inside the desk snow globe (scaled by miniatureScale).
 */
export const SANCTUARY_LAYOUT = {
  treePos: [-0.88, 0, -0.22] as readonly [number, number, number],
  snowmanPos: [1.06, 0, 0.22] as readonly [number, number, number],
  moundPos: [1.94, 0, 0.74] as readonly [number, number, number],
  miniTreePos: [-0.66, 0, -0.12] as readonly [number, number, number],
  miniSnowmanPos: [0.76, 0, 0.18] as readonly [number, number, number],
  miniMoundPos: [1.26, 0, 0.52] as readonly [number, number, number],
  cameraDefaultPos: [0.16, 2.28, 5.25] as readonly [number, number, number],
  cameraDefaultTarget: [0.06, 1.22, 0.04] as readonly [number, number, number],
} as const;

export interface TreeDimensions {
  totalHeight: number;
  trunkHeight: number;
  foliageBottomY: number;
  foliageTopY: number;
  baseRadius: number;
  tierCount: number;
}

const VALID_TOPPERS = new Set<TreeTopperId>(['none', 'star', 'spire', 'snowflake', 'angel']);
const VALID_GARLANDS = new Set<TreeGarlandId>(['none', 'warm', 'multicolor', 'ice', 'candles', 'tinsel']);
const VALID_BEADS = new Set<TreeBeadsId>(['none', 'gold-beads', 'pearl-beads', 'red-ribbon', 'tinsel']);
const VALID_SKIRTS = new Set<TreeSkirtId>(['stand', 'basket', 'velvet']);
const VALID_ORNAMENT_KINDS = new Set<OrnamentKind>([
  'bauble',
  'star',
  'candy',
  'bell',
  'pinecone',
  'lantern',
  'gingerbread',
  'bow',
  'icicle',
]);
const VALID_HATS = new Set<SnowmanHatId>(['none', 'tophat', 'bucket', 'beanie', 'santa', 'ushanka']);
const VALID_SCARFS = new Set<SnowmanScarfId>([
  'none',
  'crimson',
  'emerald',
  'gold',
  'sapphire',
  'plum',
  'plaid',
]);
const VALID_NOSES = new Set<SnowmanNoseId>(['carrot', 'twig', 'button']);
const VALID_EYES = new Set<SnowmanEyesId>(['coal', 'buttons', 'cheerful', 'glasses']);
const VALID_ARMS = new Set<SnowmanArmsId>(['twigs', 'mittens', 'broom', 'lantern']);
const VALID_ACCESSORIES = new Set<SnowmanAccessoryId>(['none', 'cocoa', 'bowtie', 'holly']);

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function createDefaultSnowGlobeState(): SnowGlobeState {
  return {
    version: 1,
    snowfallEnabled: true,
    tree: {
      stage: 1,
      topper: 'none',
      garland: 'none',
      beads: 'none',
      skirt: 'basket',
      snowDusting: true,
      gifts: false,
      ornaments: [],
    },
    snowman: {
      stage: 0,
      hat: 'tophat',
      hatColor: '#242028',
      scarf: 'crimson',
      nose: 'carrot',
      eyes: 'coal',
      arms: 'twigs',
      accessory: 'none',
      buttonColor: '#222026',
      rosyCheeks: true,
    },
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function sanitizeHex(val: unknown, fallback: string): string {
  return typeof val === 'string' && HEX_COLOR_RE.test(val) ? val : fallback;
}

function sanitizeStage(val: unknown, fallback: 0 | 1 | 2 | 3): 0 | 1 | 2 | 3 {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  const rounded = Math.round(clamp(val, 0, 3));
  return rounded as 0 | 1 | 2 | 3;
}

export function getTreeDimensions(stage: TreeStage): TreeDimensions {
  switch (stage) {
    case 0:
      return {
        totalHeight: 0.36,
        trunkHeight: 0.26,
        foliageBottomY: 0.26,
        foliageTopY: 0.36,
        baseRadius: 0.24,
        tierCount: 0,
      };
    case 1:
      return {
        totalHeight: 1.56,
        trunkHeight: 0.38,
        foliageBottomY: 0.38,
        foliageTopY: 1.52,
        baseRadius: 0.66,
        tierCount: 4,
      };
    case 2:
      return {
        totalHeight: 2.22,
        trunkHeight: 0.42,
        foliageBottomY: 0.42,
        foliageTopY: 2.18,
        baseRadius: 0.90,
        tierCount: 6,
      };
    case 3:
    default:
      return {
        totalHeight: 2.78,
        trunkHeight: 0.46,
        foliageBottomY: 0.46,
        foliageTopY: 2.74,
        baseRadius: 1.06,
        tierCount: 8,
      };
  }
}

/**
 * Evaluates the outer spruce-bough tip radius at normalized foliage height t in [0, 1].
 * Matches the arched layered branch fronds built in snowGlobeModels.ts so ornaments,
 * beaded chains, and fairy lights nestle naturally on the outer pine boughs.
 */
export function evaluateTreeOuterRadius(heightNorm: number, stage: TreeStage): number {
  const dims = getTreeDimensions(stage);
  if (dims.tierCount <= 0) return 0.14;
  const t = clamp(heightNorm, 0, 1);
  const taper = Math.pow(1 - t * 0.91, 1.06);
  const tierWave = 1 + 0.045 * Math.sin(t * dims.tierCount * Math.PI * 2 - Math.PI * 0.45);
  return Math.max(0.08, dims.baseRadius * taper * tierWave);
}

export interface OrnamentLocalPosition {
  x: number;
  y: number;
  z: number;
  outX: number;
  outZ: number;
  radius: number;
}

export function computeOrnamentLocalPosition(
  ornament: Pick<TreeOrnament, 'heightNorm' | 'angleRad'>,
  stage: TreeStage,
): OrnamentLocalPosition {
  const dims = getTreeDimensions(stage);
  const t = clamp(ornament.heightNorm, 0.09, 0.90);
  const y = dims.foliageBottomY + t * (dims.foliageTopY - dims.foliageBottomY);
  const radius = evaluateTreeOuterRadius(t, stage) + 0.068;
  const outX = Math.cos(ornament.angleRad);
  const outZ = Math.sin(ornament.angleRad);
  return {
    x: outX * radius,
    y,
    z: outZ * radius,
    outX,
    outZ,
    radius,
  };
}

/**
 * Projects a raycast hit point in tree-local coordinates into normalized
 * (heightNorm, angleRad) ornament coordinates snapped to the outer branch silhouette.
 */
export function projectLocalHitToOrnament(
  localX: number,
  localY: number,
  localZ: number,
  stage: TreeStage,
): { heightNorm: number; angleRad: number } {
  const dims = getTreeDimensions(stage);
  const span = Math.max(0.05, dims.foliageTopY - dims.foliageBottomY);
  const heightNorm = clamp((localY - dims.foliageBottomY) / span, 0.09, 0.89);
  let angleRad = Math.atan2(localZ, localX);
  if (angleRad < 0) angleRad += Math.PI * 2;
  return { heightNorm, angleRad };
}

/**
 * Removes a single ornament by ID without mutating the source array.
 */
export function removeOrnamentById(
  ornaments: readonly TreeOrnament[],
  id: string,
): TreeOrnament[] {
  return ornaments.filter((o) => o.id !== id);
}

/**
 * Computes a visually well-spaced new ornament coordinate using golden-angle
 * phyllotaxis while nudging away from nearby existing ornaments.
 */
export function generateBalancedOrnamentSlot(
  existing: readonly TreeOrnament[],
  seedIndex: number,
): { heightNorm: number; angleRad: number } {
  const goldenAngle = 2.399963229728653;
  const count = Math.max(0, seedIndex);

  let bestHeight = 0.18 + ((count * 0.61803398875) % 1) * 0.68;
  let bestAngle = (count * goldenAngle + 0.45) % (Math.PI * 2);
  let bestClearance = -1;

  for (let attempt = 0; attempt < 9; attempt++) {
    const idx = count + attempt * 3;
    const u = (idx * 0.38196601125 + 0.17) % 1;
    const h = clamp(0.14 + Math.pow(u, 0.85) * 0.72, 0.12, 0.87);
    const a = (idx * goldenAngle + 0.52) % (Math.PI * 2);

    let minDistSq = 99;
    for (const o of existing) {
      const dh = h - o.heightNorm;
      const dAngleRaw = Math.abs(a - o.angleRad);
      const dAngle = Math.min(dAngleRaw, Math.PI * 2 - dAngleRaw);
      const distSq = dh * dh * 2.2 + dAngle * 0.28 * (dAngle * 0.28);
      if (distSq < minDistSq) minDistSq = distSq;
    }

    if (minDistSq > bestClearance) {
      bestClearance = minDistSq;
      bestHeight = h;
      bestAngle = a;
    }
  }

  return { heightNorm: bestHeight, angleRad: bestAngle };
}

/**
 * Determines whether the desk camera is already zoomed close enough to the
 * glass snow globe that clicking it again should open the snowy alcove portal.
 */
export function isCloseEnoughToEnterSnowGlobe(
  cameraPos: readonly [number, number, number],
  activePreset: string,
): boolean {
  if (activePreset === 'snowglobe') return true;
  const dx = cameraPos[0] - SNOWGLOBE_DESK_PLACEMENT.x;
  const dy = cameraPos[1] - SNOWGLOBE_DESK_PLACEMENT.domeCenterY;
  const dz = cameraPos[2] - SNOWGLOBE_DESK_PLACEMENT.z;
  const dist = Math.hypot(dx, dy, dz);
  return dist <= SNOWGLOBE_DESK_PLACEMENT.enterDistanceThreshold;
}

/**
 * Validates and normalizes persisted JSON into a clean SnowGlobeState.
 */
export function parseSnowGlobeState(raw: string | null | undefined): SnowGlobeState {
  const defaults = createDefaultSnowGlobeState();
  if (!raw || typeof raw !== 'string') return defaults;
  try {
    const parsed = JSON.parse(raw) as Partial<SnowGlobeState> | null;
    if (!parsed || typeof parsed !== 'object') return defaults;

    const rawTree = (parsed.tree ?? {}) as Partial<TreeState>;
    const rawSnowman = (parsed.snowman ?? {}) as Partial<SnowmanState>;

    const rawOrnaments = Array.isArray(rawTree.ornaments) ? rawTree.ornaments : [];
    const ornaments: TreeOrnament[] = [];
    for (let i = 0; i < Math.min(rawOrnaments.length, MAX_TREE_ORNAMENTS); i++) {
      const item = rawOrnaments[i] as Partial<TreeOrnament> | null;
      if (!item || typeof item !== 'object') continue;
      const kind: OrnamentKind =
        typeof item.kind === 'string' && VALID_ORNAMENT_KINDS.has(item.kind as OrnamentKind)
          ? (item.kind as OrnamentKind)
          : 'bauble';
      const heightNorm =
        typeof item.heightNorm === 'number' && Number.isFinite(item.heightNorm)
          ? clamp(item.heightNorm, 0.08, 0.91)
          : 0.45;
      let angleRad =
        typeof item.angleRad === 'number' && Number.isFinite(item.angleRad)
          ? item.angleRad % (Math.PI * 2)
          : 0;
      if (angleRad < 0) angleRad += Math.PI * 2;
      const scale =
        typeof item.scale === 'number' && Number.isFinite(item.scale)
          ? clamp(item.scale, 0.75, 1.35)
          : 1;
      ornaments.push({
        id: typeof item.id === 'string' && item.id.trim().length > 0 ? item.id : `orn-${i}`,
        kind,
        color: sanitizeHex(item.color, ORNAMENT_PALETTE[0].hex),
        heightNorm,
        angleRad,
        scale,
      });
    }

    const tree: TreeState = {
      stage: sanitizeStage(rawTree.stage, defaults.tree.stage),
      topper:
        typeof rawTree.topper === 'string' && VALID_TOPPERS.has(rawTree.topper as TreeTopperId)
          ? (rawTree.topper as TreeTopperId)
          : defaults.tree.topper,
      garland:
        typeof rawTree.garland === 'string' && VALID_GARLANDS.has(rawTree.garland as TreeGarlandId)
          ? (rawTree.garland as TreeGarlandId)
          : defaults.tree.garland,
      beads:
        typeof rawTree.beads === 'string' && VALID_BEADS.has(rawTree.beads as TreeBeadsId)
          ? (rawTree.beads as TreeBeadsId)
          : defaults.tree.beads,
      skirt:
        typeof rawTree.skirt === 'string' && VALID_SKIRTS.has(rawTree.skirt as TreeSkirtId)
          ? (rawTree.skirt as TreeSkirtId)
          : defaults.tree.skirt,
      snowDusting:
        typeof rawTree.snowDusting === 'boolean' ? rawTree.snowDusting : defaults.tree.snowDusting,
      gifts: typeof rawTree.gifts === 'boolean' ? rawTree.gifts : defaults.tree.gifts,
      ornaments,
    };

    const snowman: SnowmanState = {
      stage: sanitizeStage(rawSnowman.stage, defaults.snowman.stage),
      hat:
        typeof rawSnowman.hat === 'string' && VALID_HATS.has(rawSnowman.hat as SnowmanHatId)
          ? (rawSnowman.hat as SnowmanHatId)
          : defaults.snowman.hat,
      hatColor: sanitizeHex(rawSnowman.hatColor, defaults.snowman.hatColor),
      scarf:
        typeof rawSnowman.scarf === 'string' && VALID_SCARFS.has(rawSnowman.scarf as SnowmanScarfId)
          ? (rawSnowman.scarf as SnowmanScarfId)
          : defaults.snowman.scarf,
      nose:
        typeof rawSnowman.nose === 'string' && VALID_NOSES.has(rawSnowman.nose as SnowmanNoseId)
          ? (rawSnowman.nose as SnowmanNoseId)
          : defaults.snowman.nose,
      eyes:
        typeof rawSnowman.eyes === 'string' && VALID_EYES.has(rawSnowman.eyes as SnowmanEyesId)
          ? (rawSnowman.eyes as SnowmanEyesId)
          : defaults.snowman.eyes,
      arms:
        typeof rawSnowman.arms === 'string' && VALID_ARMS.has(rawSnowman.arms as SnowmanArmsId)
          ? (rawSnowman.arms as SnowmanArmsId)
          : defaults.snowman.arms,
      accessory:
        typeof rawSnowman.accessory === 'string' &&
        VALID_ACCESSORIES.has(rawSnowman.accessory as SnowmanAccessoryId)
          ? (rawSnowman.accessory as SnowmanAccessoryId)
          : defaults.snowman.accessory,
      buttonColor: sanitizeHex(rawSnowman.buttonColor, defaults.snowman.buttonColor),
      rosyCheeks:
        typeof rawSnowman.rosyCheeks === 'boolean'
          ? rawSnowman.rosyCheeks
          : defaults.snowman.rosyCheeks,
    };

    const snowfallEnabled =
      typeof parsed.snowfallEnabled === 'boolean'
        ? parsed.snowfallEnabled
        : defaults.snowfallEnabled;

    return { version: 1, snowfallEnabled, tree, snowman };
  } catch {
    return defaults;
  }
}

export function serializeSnowGlobeState(state: SnowGlobeState): string {
  return JSON.stringify(state);
}

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function loadSnowGlobeState(storage?: StorageLike | null): SnowGlobeState {
  const target =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
        ? window.localStorage
        : null;
  if (!target) return createDefaultSnowGlobeState();
  try {
    return parseSnowGlobeState(target.getItem(SNOWGLOBE_STORAGE_KEY));
  } catch {
    return createDefaultSnowGlobeState();
  }
}

export function saveSnowGlobeState(state: SnowGlobeState, storage?: StorageLike | null): void {
  const target =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
        ? window.localStorage
        : null;
  if (!target) return;
  try {
    target.setItem(SNOWGLOBE_STORAGE_KEY, serializeSnowGlobeState(state));
  } catch {
    // Ignore storage quota or sandboxed iframe restrictions
  }
}

/**
 * Pure deterministic snow particle field for both the miniature glass globe
 * (spherical dome bounds + shake swirl) and the shaded snowy alcove clearing.
 */
export interface SnowFlakeField {
  positions: Float32Array;
  speeds: Float32Array;
  phases: Float32Array;
  count: number;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createDomeSnowField(count: number, maxRadius: number, seed = 4201): SnowFlakeField {
  const rand = mulberry32(seed);
  const positions = new Float32Array(count * 3);
  const speeds = new Float32Array(count);
  const phases = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    let x = 0;
    let y = 0;
    let z = 0;
    for (let k = 0; k < 8; k++) {
      x = (rand() * 2 - 1) * maxRadius * 0.88;
      y = (rand() * 1.38 - 0.46) * maxRadius * 0.88;
      z = (rand() * 2 - 1) * maxRadius * 0.88;
      if (x * x + y * y + z * z <= (maxRadius * 0.88) ** 2) break;
    }
    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;
    speeds[i] = 0.08 + rand() * 0.11;
    phases[i] = rand() * Math.PI * 2;
  }

  return { positions, speeds, phases, count };
}

export function stepDomeSnowField(
  field: SnowFlakeField,
  dt: number,
  elapsedSec: number,
  maxRadius: number,
  shakeEnergy: number,
): void {
  const clampedDt = Math.min(Math.max(dt, 0), 0.08);
  const boundR = maxRadius * 0.88;
  const boundRSq = boundR * boundR;
  const floorY = -maxRadius * 0.48;
  const swirl = 0.42 + shakeEnergy * 4.4;

  for (let i = 0; i < field.count; i++) {
    const idx = i * 3;
    let x = field.positions[idx];
    let y = field.positions[idx + 1];
    let z = field.positions[idx + 2];
    const phase = field.phases[i];

    const angleStep = swirl * clampedDt * (0.7 + 0.4 * Math.sin(phase));
    const cosA = Math.cos(angleStep);
    const sinA = Math.sin(angleStep);
    const nx = x * cosA - z * sinA;
    const nz = x * sinA + z * cosA;
    x = nx + Math.sin(elapsedSec * 1.1 + phase) * 0.015 * clampedDt;
    z = nz + Math.cos(elapsedSec * 0.95 + phase) * 0.015 * clampedDt;

    const lift = shakeEnergy > 0.15 ? shakeEnergy * 0.36 * (0.5 + 0.5 * Math.sin(phase * 2)) : 0;
    y += (lift - field.speeds[i]) * clampedDt;

    if (y < floorY) {
      const rHoriz = Math.sqrt((i * 0.6180339) % 1) * boundR * 0.72;
      const theta = phase + elapsedSec * 0.37;
      x = Math.cos(theta) * rHoriz;
      z = Math.sin(theta) * rHoriz;
      y = Math.sqrt(Math.max(0.01, boundRSq - x * x - z * z)) * 0.92;
    }

    const distSq = x * x + y * y + z * z;
    if (distSq > boundRSq) {
      const inv = (boundR * 0.96) / Math.sqrt(distSq);
      x *= inv;
      y *= inv;
      z *= inv;
    }

    field.positions[idx] = x;
    field.positions[idx + 1] = y;
    field.positions[idx + 2] = z;
  }
}

export function createAlcoveSnowField(
  count: number,
  radius: number,
  minY: number,
  maxY: number,
  seed = 9031,
): SnowFlakeField {
  const rand = mulberry32(seed);
  const positions = new Float32Array(count * 3);
  const speeds = new Float32Array(count);
  const phases = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const r = Math.sqrt(rand()) * radius;
    const theta = rand() * Math.PI * 2;
    positions[i * 3] = Math.cos(theta) * r;
    positions[i * 3 + 1] = minY + rand() * (maxY - minY);
    positions[i * 3 + 2] = Math.sin(theta) * r;
    speeds[i] = 0.22 + rand() * 0.3;
    phases[i] = rand() * Math.PI * 2;
  }

  return { positions, speeds, phases, count };
}

export function stepAlcoveSnowField(
  field: SnowFlakeField,
  dt: number,
  elapsedSec: number,
  radius: number,
  minY: number,
  maxY: number,
): void {
  const clampedDt = Math.min(Math.max(dt, 0), 0.08);

  for (let i = 0; i < field.count; i++) {
    const idx = i * 3;
    const phase = field.phases[i];
    let x = field.positions[idx] + Math.sin(elapsedSec * 0.72 + phase) * 0.14 * clampedDt;
    let y = field.positions[idx + 1] - field.speeds[i] * clampedDt;
    let z = field.positions[idx + 2] + Math.cos(elapsedSec * 0.64 + phase * 1.3) * 0.12 * clampedDt;

    if (y < minY) {
      y = maxY;
      const r = Math.sqrt((i * 0.381966 + elapsedSec * 0.03) % 1) * radius;
      const theta = phase + elapsedSec * 0.21;
      x = Math.cos(theta) * r;
      z = Math.sin(theta) * r;
    }

    field.positions[idx] = x;
    field.positions[idx + 1] = y;
    field.positions[idx + 2] = z;
  }
}
