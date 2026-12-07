import { CAMERA_CONTROL_LIMITS } from './cameraTouchMath';
import { EXTENDED_DESK_METRICS } from './troyDioramaMath';

export type GardenSlotIndex = 0 | 1 | 2;

export type PlantCategory = 'flower' | 'bonsai' | 'empty';

export type PlantSpeciesId =
  | 'lavender'
  | 'tulip'
  | 'rose'
  | 'daisy'
  | 'sunflower'
  | 'orchid'
  | 'hydrangea'
  | 'succulent'
  | 'fern'
  | 'cactus'
  | 'bonsai-pine'
  | 'bonsai-sakura'
  | 'bonsai-maple'
  | 'bonsai-ficus'
  | 'empty';

export type PotGlazeId = 'terracotta' | 'cream' | 'emerald' | 'cobalt' | 'slate';

export interface PlantSpeciesSpec {
  id: PlantSpeciesId;
  label: string;
  shortLabel: string;
  category: PlantCategory;
  accentHex: string;
  secondaryHex: string;
}

export interface PotGlazeSpec {
  id: PotGlazeId;
  label: string;
  hex: string;
  rimHex: string;
  roughness: number;
}

export interface DeskGardenSlotConfig {
  index: GardenSlotIndex;
  id: 'pot-back' | 'pot-center' | 'pot-front';
  label: string;
  shortLabel: string;
  isCenterBonsai: boolean;
  x: number;
  z: number;
  footprintRadius: number;
  defaultPlant: PlantSpeciesId;
  defaultGlaze: PotGlazeId;
}

export interface DeskGardenSlotState {
  plant: PlantSpeciesId;
  glaze: PotGlazeId;
}

export interface DeskGardenState {
  slots: [DeskGardenSlotState, DeskGardenSlotState, DeskGardenSlotState];
  stickBugEnabled: boolean;
}

export interface CornerWingMetrics {
  wingLeftX: number;
  wingRightX: number;
  wingWidth: number;
  wingCenterX: number;
  wingBackZ: number;
  wingFrontZ: number;
  wingLength: number;
  wingCenterZ: number;
  deskThickness: number;
}

/**
 * Left L-shaped corner extension joining seamlessly onto the Troy-side front edge
 * of the walnut desk and running forward flush along the left study wall.
 */
export const CORNER_WING_METRICS: CornerWingMetrics = (() => {
  const wingLeftX = EXTENDED_DESK_METRICS.deskLeftX; // -7.28 (flush against left return wall)
  const wingWidth = 2.38;
  const wingRightX = Number((wingLeftX + wingWidth).toFixed(4)); // -4.90 (clear of Troy camera X=-4.52)
  const wingCenterX = Number(((wingLeftX + wingRightX) * 0.5).toFixed(4)); // -6.09
  const wingBackZ = EXTENDED_DESK_METRICS.deskFrontZ; // +2.63 (flush butt-joint to main desk)
  const wingLength = 3.63;
  const wingFrontZ = Number((wingBackZ + wingLength).toFixed(4)); // +6.26
  const wingCenterZ = Number(((wingBackZ + wingFrontZ) * 0.5).toFixed(4)); // +4.445
  return {
    wingLeftX,
    wingRightX,
    wingWidth,
    wingCenterX,
    wingBackZ,
    wingFrontZ,
    wingLength,
    wingCenterZ,
    deskThickness: EXTENDED_DESK_METRICS.deskThickness,
  };
})();

/**
 * Three handcrafted desk planters ordered strictly left-to-right as seen from the room/garden camera:
 *   - Slot 0 (left on screen, front of L-wing): Flower pot 1 («Горшок 1»)
 *   - Slot 1 (center, enlarged): Dedicated Bonsai basin & tree («Бонсай»)
 *   - Slot 2 (right on screen, near Troy): Flower pot 3 («Горшок 3»)
 */
export const DESK_GARDEN_SLOTS: readonly [
  DeskGardenSlotConfig,
  DeskGardenSlotConfig,
  DeskGardenSlotConfig,
] = [
  {
    index: 0,
    id: 'pot-front',
    label: 'Горшок 1 (слева)',
    shortLabel: 'Горшок 1',
    isCenterBonsai: false,
    x: -5.92,
    z: 5.74,
    footprintRadius: 0.3,
    defaultPlant: 'tulip',
    defaultGlaze: 'cream',
  },
  {
    index: 1,
    id: 'pot-center',
    label: 'Бонсай (центр)',
    shortLabel: 'Бонсай',
    isCenterBonsai: true,
    x: -6.22,
    z: 4.4,
    footprintRadius: 0.68,
    defaultPlant: 'bonsai-pine',
    defaultGlaze: 'cobalt',
  },
  {
    index: 2,
    id: 'pot-back',
    label: 'Горшок 3 (у Трои)',
    shortLabel: 'Горшок 3',
    isCenterBonsai: false,
    x: -5.92,
    z: 3.06,
    footprintRadius: 0.3,
    defaultPlant: 'lavender',
    defaultGlaze: 'terracotta',
  },
] as const;

export const GARDEN_CAMERA_PRESET = {
  pos: [-0.72, 2.04, 4.92] as [number, number, number],
  target: [-6.12, 0.62, 4.4] as [number, number, number],
};

export const PLANT_SPECIES_CATALOG: readonly PlantSpeciesSpec[] = [
  {
    id: 'lavender',
    label: 'Лаванда',
    shortLabel: 'Лаванда',
    category: 'flower',
    accentHex: '#8d6fd1',
    secondaryHex: '#6c8768',
  },
  {
    id: 'tulip',
    label: 'Тюльпаны',
    shortLabel: 'Тюльпаны',
    category: 'flower',
    accentHex: '#e25c4b',
    secondaryHex: '#f0b84d',
  },
  {
    id: 'rose',
    label: 'Розы',
    shortLabel: 'Розы',
    category: 'flower',
    accentHex: '#c92f44',
    secondaryHex: '#3f6e41',
  },
  {
    id: 'daisy',
    label: 'Ромашки',
    shortLabel: 'Ромашки',
    category: 'flower',
    accentHex: '#f6f2e8',
    secondaryHex: '#e4b338',
  },
  {
    id: 'sunflower',
    label: 'Подсолнух',
    shortLabel: 'Подсолнух',
    category: 'flower',
    accentHex: '#f2be2c',
    secondaryHex: '#4f331c',
  },
  {
    id: 'orchid',
    label: 'Орхидея',
    shortLabel: 'Орхидея',
    category: 'flower',
    accentHex: '#e59ac8',
    secondaryHex: '#fff5f9',
  },
  {
    id: 'hydrangea',
    label: 'Гортензия',
    shortLabel: 'Гортензия',
    category: 'flower',
    accentHex: '#7da8df',
    secondaryHex: '#9c8be0',
  },
  {
    id: 'succulent',
    label: 'Суккулент',
    shortLabel: 'Суккулент',
    category: 'flower',
    accentHex: '#5ea182',
    secondaryHex: '#b36b75',
  },
  {
    id: 'fern',
    label: 'Папоротник',
    shortLabel: 'Папоротник',
    category: 'flower',
    accentHex: '#458b4e',
    secondaryHex: '#6eb065',
  },
  {
    id: 'cactus',
    label: 'Кактус',
    shortLabel: 'Кактус',
    category: 'flower',
    accentHex: '#4d8a55',
    secondaryHex: '#e6588c',
  },
  {
    id: 'bonsai-pine',
    label: 'Бонсай Сосна',
    shortLabel: 'Сосна',
    category: 'bonsai',
    accentHex: '#2f6b42',
    secondaryHex: '#5e4431',
  },
  {
    id: 'bonsai-sakura',
    label: 'Бонсай Сакура',
    shortLabel: 'Сакура',
    category: 'bonsai',
    accentHex: '#f2a8be',
    secondaryHex: '#5a3d34',
  },
  {
    id: 'bonsai-maple',
    label: 'Бонсай Клён',
    shortLabel: 'Клён',
    category: 'bonsai',
    accentHex: '#c8472b',
    secondaryHex: '#e08934',
  },
  {
    id: 'bonsai-ficus',
    label: 'Бонсай Фикус',
    shortLabel: 'Фикус',
    category: 'bonsai',
    accentHex: '#3c8045',
    secondaryHex: '#6e523a',
  },
  {
    id: 'empty',
    label: 'Пустой горшок',
    shortLabel: 'Пусто',
    category: 'empty',
    accentHex: '#5c412f',
    secondaryHex: '#3e2b1f',
  },
] as const;

export const POT_GLAZE_CATALOG: readonly PotGlazeSpec[] = [
  { id: 'terracotta', label: 'Терракота', hex: '#b66344', rimHex: '#c57252', roughness: 0.78 },
  { id: 'cream', label: 'Крем', hex: '#dfd3be', rimHex: '#eae0ce', roughness: 0.36 },
  { id: 'emerald', label: 'Изумруд', hex: '#2e5d4d', rimHex: '#3f7462', roughness: 0.28 },
  { id: 'cobalt', label: 'Кобальт', hex: '#2f4566', rimHex: '#425d86', roughness: 0.26 },
  { id: 'slate', label: 'Сланец', hex: '#3d3c40', rimHex: '#525158', roughness: 0.56 },
] as const;

const VALID_PLANT_IDS = new Set<string>(PLANT_SPECIES_CATALOG.map((p) => p.id));
const VALID_GLAZE_IDS = new Set<string>(POT_GLAZE_CATALOG.map((g) => g.id));

export const DESK_GARDEN_STORAGE_KEY = 'diary-desk-garden-v1';

export function createDefaultDeskGardenState(): DeskGardenState {
  return {
    slots: [
      { plant: DESK_GARDEN_SLOTS[0].defaultPlant, glaze: DESK_GARDEN_SLOTS[0].defaultGlaze },
      { plant: DESK_GARDEN_SLOTS[1].defaultPlant, glaze: DESK_GARDEN_SLOTS[1].defaultGlaze },
      { plant: DESK_GARDEN_SLOTS[2].defaultPlant, glaze: DESK_GARDEN_SLOTS[2].defaultGlaze },
    ],
    stickBugEnabled: true,
  };
}

export function isBonsaiSpecies(plant: PlantSpeciesId): boolean {
  return (
    plant === 'bonsai-pine' ||
    plant === 'bonsai-sakura' ||
    plant === 'bonsai-maple' ||
    plant === 'bonsai-ficus'
  );
}

export function getPlantSpec(plant: PlantSpeciesId): PlantSpeciesSpec {
  return PLANT_SPECIES_CATALOG.find((p) => p.id === plant) ?? PLANT_SPECIES_CATALOG[0];
}

export function getPotGlazeSpec(glaze: PotGlazeId): PotGlazeSpec {
  return POT_GLAZE_CATALOG.find((g) => g.id === glaze) ?? POT_GLAZE_CATALOG[0];
}

export function isPlantAllowedInSlot(slotIndex: GardenSlotIndex, plant: PlantSpeciesId): boolean {
  if (!VALID_PLANT_IDS.has(plant)) return false;
  const isCenter = DESK_GARDEN_SLOTS[slotIndex].isCenterBonsai;
  return isCenter ? isBonsaiSpecies(plant) : !isBonsaiSpecies(plant);
}

export function setGardenSlotPlant(
  state: DeskGardenState,
  slotIndex: GardenSlotIndex,
  plant: PlantSpeciesId,
): DeskGardenState {
  if (!isPlantAllowedInSlot(slotIndex, plant)) return state;
  const nextSlots: [DeskGardenSlotState, DeskGardenSlotState, DeskGardenSlotState] = [
    { ...state.slots[0] },
    { ...state.slots[1] },
    { ...state.slots[2] },
  ];
  nextSlots[slotIndex] = { ...nextSlots[slotIndex], plant };
  return { ...state, slots: nextSlots };
}

export function setGardenSlotGlaze(
  state: DeskGardenState,
  slotIndex: GardenSlotIndex,
  glaze: PotGlazeId,
): DeskGardenState {
  if (!VALID_GLAZE_IDS.has(glaze)) return state;
  const nextSlots: [DeskGardenSlotState, DeskGardenSlotState, DeskGardenSlotState] = [
    { ...state.slots[0] },
    { ...state.slots[1] },
    { ...state.slots[2] },
  ];
  nextSlots[slotIndex] = { ...nextSlots[slotIndex], glaze };
  return { ...state, slots: nextSlots };
}

export function setDeskGardenStickBugEnabled(
  state: DeskGardenState,
  enabled: boolean,
): DeskGardenState {
  if (state.stickBugEnabled === enabled) return state;
  return {
    ...state,
    stickBugEnabled: enabled,
  };
}

export function sanitizeDeskGardenState(raw: unknown): DeskGardenState {
  const defaults = createDefaultDeskGardenState();
  if (!raw || typeof raw !== 'object') return defaults;
  const candidate = raw as { slots?: unknown; stickBugEnabled?: unknown };
  const rawSlots = candidate.slots;
  if (!Array.isArray(rawSlots) || rawSlots.length < 3) return defaults;

  const slots = [0, 1, 2].map((idx) => {
    const slotIdx = idx as GardenSlotIndex;
    const entry = rawSlots[idx] as { plant?: unknown; glaze?: unknown } | null | undefined;
    const def = defaults.slots[idx];
    const plant =
      typeof entry?.plant === 'string' && isPlantAllowedInSlot(slotIdx, entry.plant as PlantSpeciesId)
        ? (entry.plant as PlantSpeciesId)
        : def.plant;
    const glaze =
      typeof entry?.glaze === 'string' && VALID_GLAZE_IDS.has(entry.glaze)
        ? (entry.glaze as PotGlazeId)
        : def.glaze;
    return { plant, glaze };
  }) as [DeskGardenSlotState, DeskGardenSlotState, DeskGardenSlotState];

  const stickBugEnabled =
    typeof candidate.stickBugEnabled === 'boolean' ? candidate.stickBugEnabled : true;

  return { slots, stickBugEnabled };
}

export function loadDeskGardenState(): DeskGardenState {
  if (typeof window === 'undefined') return createDefaultDeskGardenState();
  try {
    const raw = window.localStorage.getItem(DESK_GARDEN_STORAGE_KEY);
    if (!raw) return createDefaultDeskGardenState();
    return sanitizeDeskGardenState(JSON.parse(raw));
  } catch {
    return createDefaultDeskGardenState();
  }
}

export function saveDeskGardenState(state: DeskGardenState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DESK_GARDEN_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or sandbox restrictions
  }
}

/**
 * Pure verification helper checking whether a camera preset lies strictly inside
 * CAMERA_CONTROL_LIMITS (position, target, distance, azimuth, and polar angles).
 */
export function isCameraPresetWithinLimits(
  pos: readonly [number, number, number],
  target: readonly [number, number, number],
): boolean {
  const lim = CAMERA_CONTROL_LIMITS;
  if (
    pos[0] < lim.camXMin ||
    pos[0] > lim.camXMax ||
    pos[1] < lim.camYMin ||
    pos[1] > lim.camYMax ||
    pos[2] < lim.camZMin ||
    pos[2] > lim.camZMax
  ) {
    return false;
  }
  if (
    target[0] < lim.targetXMin ||
    target[0] > lim.targetXMax ||
    target[1] < lim.targetYMin ||
    target[1] > lim.targetYMax ||
    target[2] < lim.targetZMin ||
    target[2] > lim.targetZMax
  ) {
    return false;
  }
  const dx = pos[0] - target[0];
  const dy = pos[1] - target[1];
  const dz = pos[2] - target[2];
  const dist = Math.hypot(dx, dy, dz);
  if (dist < lim.minDistance || dist > lim.maxDistanceDesktop) {
    return false;
  }
  const azimuth = Math.atan2(dx, dz);
  const polar = Math.acos(Math.max(-1, Math.min(1, dy / dist)));
  return (
    azimuth >= lim.minAzimuth &&
    azimuth <= lim.maxAzimuth &&
    polar >= lim.minPolar &&
    polar <= lim.maxPolar
  );
}
