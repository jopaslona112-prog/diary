import {
  DIORAMA_SKY_ENCLOSURE,
  TROY_DIORAMA_PLACEMENT,
  evaluateTroyTerrainY,
} from './troyDioramaMath';

export type WeatherOverlayMode = 'none' | 'snow' | 'rain';
export type WeatherLightingMood = 'lamp' | 'daylight' | 'twilight';

export interface WeatherBounds {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  zMin: number;
  zMax: number;
}

export interface CloudPuffSpec {
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
  isBelly?: boolean;
}

export interface DioramaCloudClusterSpec {
  id: string;
  baseX: number;
  baseY: number;
  baseZ: number;
  driftAmpX: number;
  driftAmpZ: number;
  driftFreqX: number;
  driftFreqZ: number;
  phase: number;
  canopyRadiusX: number;
  canopyRadiusZ: number;
  puffs: readonly CloudPuffSpec[];
}

export interface WeatherSnowState {
  count: number;
  bounds: WeatherBounds;
  positions: Float32Array;
  speeds: Float32Array;
  driftsX: Float32Array;
  driftsZ: Float32Array;
  phases: Float32Array;
  swayAmps: Float32Array;
  swayFreqs: Float32Array;
  clusterIndex: Uint8Array;
  offsetXNorm: Float32Array;
  offsetZNorm: Float32Array;
}

export interface WeatherRainState {
  count: number;
  bounds: WeatherBounds;
  /** Current drop head positions (x, y, z per drop) in diorama-local space */
  heads: Float32Array;
  /** Interleaved LineSegments vertex positions: 2 vertices (tail, head) = 6 floats per drop */
  segmentPositions: Float32Array;
  /** Interleaved LineSegments vertex colors: 2 vertices (faded tail, bright tip) = 6 floats per drop */
  segmentColors: Float32Array;
  speeds: Float32Array;
  windXs: Float32Array;
  windZs: Float32Array;
  lengths: Float32Array;
  brightness: Float32Array;
  clusterIndex: Uint8Array;
  offsetXNorm: Float32Array;
  offsetZNorm: Float32Array;
}

export interface WeatherMoodPalette {
  snowColorHex: number;
  snowOpacity: number;
  rainRgb: readonly [number, number, number];
  rainOpacity: number;
  mistColorHex: number;
  mistOpacity: number;
  snowCloudTopHex: number;
  snowCloudBellyHex: number;
  rainCloudTopHex: number;
  rainCloudBellyHex: number;
  skyBackdropTint: Record<WeatherOverlayMode, number>;
}

/**
 * Diorama-local 3D precipitation volume strictly inset inside the Battle of Troy
 * museum sky boundary frame so snow and rain never spill out into the study room.
 */
export const WEATHER_OVERLAY_BOUNDS: WeatherBounds = {
  xMin: -(TROY_DIORAMA_PLACEMENT.width * 0.5 - DIORAMA_SKY_ENCLOSURE.precipInsetX),
  xMax: TROY_DIORAMA_PLACEMENT.width * 0.5 - DIORAMA_SKY_ENCLOSURE.precipInsetX,
  yMin: TROY_DIORAMA_PLACEMENT.baseHeight + 0.04,
  yMax: DIORAMA_SKY_ENCLOSURE.cloudBaseY - 0.13,
  zMin: -(TROY_DIORAMA_PLACEMENT.depth * 0.5 - DIORAMA_SKY_ENCLOSURE.precipInsetZ),
  zMax: TROY_DIORAMA_PLACEMENT.depth * 0.5 - DIORAMA_SKY_ENCLOSURE.precipInsetZ,
};

/**
 * Two sculpted miniature cloud clusters ("тучки") drifting softly within the Troy diorama's
 * sky zone with generous sky breathing room around them inside the brass frame.
 */
export const DIORAMA_CLOUD_CLUSTERS: readonly DioramaCloudClusterSpec[] = [
  {
    id: 'cloud-main',
    baseX: -0.10,
    baseY: DIORAMA_SKY_ENCLOSURE.cloudBaseY + 0.02,
    baseZ: -0.10,
    driftAmpX: 0.22,
    driftAmpZ: 0.10,
    driftFreqX: 0.22,
    driftFreqZ: 0.16,
    phase: 0.4,
    canopyRadiusX: 0.62,
    canopyRadiusZ: 0.42,
    puffs: [
      { x: 0.0, y: 0.07, z: 0.0, rx: 0.22, ry: 0.15, rz: 0.18 },
      { x: -0.22, y: 0.03, z: -0.04, rx: 0.19, ry: 0.13, rz: 0.16 },
      { x: 0.23, y: 0.03, z: 0.03, rx: 0.19, ry: 0.12, rz: 0.16 },
      { x: -0.40, y: -0.02, z: 0.03, rx: 0.15, ry: 0.10, rz: 0.13 },
      { x: 0.41, y: -0.02, z: -0.03, rx: 0.15, ry: 0.10, rz: 0.13 },
      { x: 0.10, y: 0.10, z: -0.09, rx: 0.16, ry: 0.12, rz: 0.14 },
      { x: -0.12, y: 0.09, z: 0.08, rx: 0.16, ry: 0.11, rz: 0.13 },
      // Soft darker volumetric underside puffs
      { x: -0.13, y: -0.045, z: 0.01, rx: 0.25, ry: 0.075, rz: 0.17, isBelly: true },
      { x: 0.15, y: -0.045, z: -0.01, rx: 0.24, ry: 0.075, rz: 0.16, isBelly: true },
    ],
  },
  {
    id: 'cloud-flank',
    baseX: 0.48,
    baseY: DIORAMA_SKY_ENCLOSURE.cloudBaseY - 0.04,
    baseZ: -0.48,
    driftAmpX: 0.16,
    driftAmpZ: 0.09,
    driftFreqX: 0.19,
    driftFreqZ: 0.24,
    phase: 2.3,
    canopyRadiusX: 0.38,
    canopyRadiusZ: 0.28,
    puffs: [
      { x: 0.0, y: 0.04, z: 0.0, rx: 0.16, ry: 0.11, rz: 0.13 },
      { x: -0.16, y: 0.01, z: 0.02, rx: 0.13, ry: 0.09, rz: 0.11 },
      { x: 0.16, y: 0.01, z: -0.02, rx: 0.14, ry: 0.09, rz: 0.11 },
      { x: 0.05, y: 0.06, z: -0.04, rx: 0.12, ry: 0.09, rz: 0.10 },
      { x: 0.0, y: -0.035, z: 0.0, rx: 0.20, ry: 0.06, rz: 0.12, isBelly: true },
    ],
  },
];

/**
 * Lighting-mood harmonized palettes for the diorama cloud, falling snow/rain,
 * and painted diorama sky backdrop tint.
 */
export const WEATHER_MOOD_PALETTES: Record<WeatherLightingMood, WeatherMoodPalette> = {
  lamp: {
    snowColorHex: 0xffffff,
    snowOpacity: 0.94,
    rainRgb: [0.76, 0.86, 0.98],
    rainOpacity: 0.72,
    mistColorHex: 0xdce7f5,
    mistOpacity: 0.30,
    snowCloudTopHex: 0xf4f0ea,
    snowCloudBellyHex: 0xb7bfd1,
    rainCloudTopHex: 0x45536b,
    rainCloudBellyHex: 0x242e42,
    skyBackdropTint: {
      none: 0xf7dfc4,
      snow: 0xc2d2e8,
      rain: 0x62748f,
    },
  },
  daylight: {
    snowColorHex: 0xffffff,
    snowOpacity: 0.95,
    rainRgb: [0.70, 0.83, 0.98],
    rainOpacity: 0.70,
    mistColorHex: 0xd0e2f7,
    mistOpacity: 0.28,
    snowCloudTopHex: 0xf8fbff,
    snowCloudBellyHex: 0xbfcee3,
    rainCloudTopHex: 0x52647d,
    rainCloudBellyHex: 0x2f3e54,
    skyBackdropTint: {
      none: 0xffffff,
      snow: 0xd6e5f5,
      rain: 0x768ca8,
    },
  },
  twilight: {
    snowColorHex: 0xeaf0ff,
    snowOpacity: 0.94,
    rainRgb: [0.74, 0.84, 1.0],
    rainOpacity: 0.76,
    mistColorHex: 0xc4cef8,
    mistOpacity: 0.34,
    snowCloudTopHex: 0xd0daf4,
    snowCloudBellyHex: 0x7380a8,
    rainCloudTopHex: 0x37415c,
    rainCloudBellyHex: 0x1c2236,
    skyBackdropTint: {
      none: 0x9ea8d4,
      snow: 0x8695c4,
      rain: 0x4b5678,
    },
  },
};

const WEATHER_CYCLE_ORDER: readonly WeatherOverlayMode[] = ['none', 'snow', 'rain'];

export function cycleWeatherOverlayMode(current: WeatherOverlayMode): WeatherOverlayMode {
  const idx = WEATHER_CYCLE_ORDER.indexOf(current);
  return WEATHER_CYCLE_ORDER[(idx + 1) % WEATHER_CYCLE_ORDER.length];
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Evaluates a diorama cloud cluster's drifting center position strictly within the
 * diorama sky boundary.
 */
export function evaluateCloudClusterPosition(
  cluster: DioramaCloudClusterSpec,
  elapsedSec: number,
  bounds: WeatherBounds = WEATHER_OVERLAY_BOUNDS,
): { x: number; y: number; z: number } {
  const marginX = Math.min(cluster.canopyRadiusX * 0.45, (bounds.xMax - bounds.xMin) * 0.35);
  const marginZ = Math.min(cluster.canopyRadiusZ * 0.45, (bounds.zMax - bounds.zMin) * 0.35);

  const rawX = cluster.baseX + Math.sin(elapsedSec * cluster.driftFreqX + cluster.phase) * cluster.driftAmpX;
  const rawZ = cluster.baseZ + Math.cos(elapsedSec * cluster.driftFreqZ + cluster.phase * 1.3) * cluster.driftAmpZ;
  const rawY = cluster.baseY + Math.sin(elapsedSec * 0.55 + cluster.phase) * 0.022;

  return {
    x: clamp(rawX, bounds.xMin + marginX, bounds.xMax - marginX),
    y: clamp(rawY, bounds.yMax + 0.02, DIORAMA_SKY_ENCLOSURE.skyTopY - 0.14),
    z: clamp(rawZ, bounds.zMin + marginZ, bounds.zMax - marginZ),
  };
}

function sampleCloudSpawnXZ(
  cluster: DioramaCloudClusterSpec,
  elapsedSec: number,
  normX: number,
  normZ: number,
  bounds: WeatherBounds,
): { x: number; y: number; z: number } {
  const center = evaluateCloudClusterPosition(cluster, elapsedSec, bounds);
  return {
    x: clamp(center.x + normX * cluster.canopyRadiusX, bounds.xMin + 0.001, bounds.xMax - 0.001),
    y: clamp(center.y - 0.11, bounds.yMin + 0.001, bounds.yMax - 0.001),
    z: clamp(center.z + normZ * cluster.canopyRadiusZ, bounds.zMin + 0.001, bounds.zMax - 0.001),
  };
}

/**
 * Initializes miniature 3D snowflakes falling exclusively under the diorama clouds inside Troy's sky boundary.
 */
export function createWeatherSnowState(
  count: number = 190,
  bounds: WeatherBounds = WEATHER_OVERLAY_BOUNDS,
  seed: number = 904211,
): WeatherSnowState {
  const safeCount = Math.max(1, Math.floor(count));
  const rand = mulberry32(seed);

  const positions = new Float32Array(safeCount * 3);
  const speeds = new Float32Array(safeCount);
  const driftsX = new Float32Array(safeCount);
  const driftsZ = new Float32Array(safeCount);
  const phases = new Float32Array(safeCount);
  const swayAmps = new Float32Array(safeCount);
  const swayFreqs = new Float32Array(safeCount);
  const clusterIndex = new Uint8Array(safeCount);
  const offsetXNorm = new Float32Array(safeCount);
  const offsetZNorm = new Float32Array(safeCount);

  const spanY = bounds.yMax - bounds.yMin;

  for (let i = 0; i < safeCount; i++) {
    const idx = i * 3;
    const cIdx = rand() < 0.70 ? 0 : 1;
    clusterIndex[i] = cIdx;

    // Soft elliptical distribution underneath the assigned cloud canopy
    const angle = rand() * Math.PI * 2;
    const radial = Math.sqrt(rand());
    offsetXNorm[i] = Math.cos(angle) * radial;
    offsetZNorm[i] = Math.sin(angle) * radial;

    const spawn = sampleCloudSpawnXZ(
      DIORAMA_CLOUD_CLUSTERS[cIdx],
      0,
      offsetXNorm[i],
      offsetZNorm[i],
      bounds,
    );
    const groundY = Math.max(bounds.yMin, evaluateTroyTerrainY(spawn.x, spawn.z) + 0.02);

    positions[idx] = spawn.x;
    positions[idx + 1] = groundY + rand() * Math.max(0.05, spawn.y - groundY || spanY);
    positions[idx + 2] = spawn.z;

    speeds[i] = 0.16 + rand() * 0.16;
    driftsX[i] = 0.02 + rand() * 0.05;
    driftsZ[i] = -0.02 + rand() * 0.04;
    phases[i] = rand() * Math.PI * 2;
    swayAmps[i] = 0.035 + rand() * 0.055;
    swayFreqs[i] = 0.9 + rand() * 1.1;
  }

  return {
    count: safeCount,
    bounds,
    positions,
    speeds,
    driftsX,
    driftsZ,
    phases,
    swayAmps,
    swayFreqs,
    clusterIndex,
    offsetXNorm,
    offsetZNorm,
  };
}

/**
 * Advances diorama snowflakes in place, respawning each flake gently beneath its drifting cloud
 * once it reaches Troy's terrain or approaches the diorama sky boundary.
 */
export function stepWeatherSnowState(
  state: WeatherSnowState,
  dt: number,
  elapsedSec: number,
): void {
  const safeDt = Math.max(0, Math.min(dt, 0.25));
  if (safeDt === 0) return;

  const {
    count,
    bounds,
    positions,
    speeds,
    driftsX,
    driftsZ,
    phases,
    swayAmps,
    swayFreqs,
    clusterIndex,
    offsetXNorm,
    offsetZNorm,
  } = state;

  for (let i = 0; i < count; i++) {
    const idx = i * 3;
    const swayX = Math.cos(elapsedSec * swayFreqs[i] + phases[i]) * swayAmps[i];
    const swayZ = Math.sin(elapsedSec * (swayFreqs[i] * 0.78) + phases[i]) * (swayAmps[i] * 0.55);

    let nx = positions[idx] + (driftsX[i] + swayX) * safeDt;
    let ny = positions[idx + 1] - speeds[i] * safeDt;
    let nz = positions[idx + 2] + (driftsZ[i] + swayZ) * safeDt;

    const floorY = Math.max(bounds.yMin, evaluateTroyTerrainY(nx, nz) + 0.015);
    const outOfBox =
      ny < floorY ||
      ny > bounds.yMax ||
      nx < bounds.xMin ||
      nx > bounds.xMax ||
      nz < bounds.zMin ||
      nz > bounds.zMax;

    if (outOfBox) {
      const cluster = DIORAMA_CLOUD_CLUSTERS[clusterIndex[i]] ?? DIORAMA_CLOUD_CLUSTERS[0];
      const spawn = sampleCloudSpawnXZ(
        cluster,
        elapsedSec,
        offsetXNorm[i],
        offsetZNorm[i],
        bounds,
      );
      nx = spawn.x;
      ny = spawn.y;
      nz = spawn.z;
    }

    positions[idx] = nx;
    positions[idx + 1] = ny;
    positions[idx + 2] = nz;
  }
}

/**
 * Initializes miniature diagonal 3D rain streaks falling exclusively beneath the diorama clouds.
 */
export function createWeatherRainState(
  count: number = 190,
  bounds: WeatherBounds = WEATHER_OVERLAY_BOUNDS,
  seed: number = 517389,
): WeatherRainState {
  const safeCount = Math.max(1, Math.floor(count));
  const rand = mulberry32(seed);

  const heads = new Float32Array(safeCount * 3);
  const segmentPositions = new Float32Array(safeCount * 6);
  const segmentColors = new Float32Array(safeCount * 6);
  const speeds = new Float32Array(safeCount);
  const windXs = new Float32Array(safeCount);
  const windZs = new Float32Array(safeCount);
  const lengths = new Float32Array(safeCount);
  const brightness = new Float32Array(safeCount);
  const clusterIndex = new Uint8Array(safeCount);
  const offsetXNorm = new Float32Array(safeCount);
  const offsetZNorm = new Float32Array(safeCount);

  for (let i = 0; i < safeCount; i++) {
    const hIdx = i * 3;
    const cIdx = rand() < 0.72 ? 0 : 1;
    clusterIndex[i] = cIdx;

    const angle = rand() * Math.PI * 2;
    const radial = Math.sqrt(rand()) * 0.92;
    offsetXNorm[i] = Math.cos(angle) * radial;
    offsetZNorm[i] = Math.sin(angle) * radial;

    const spawn = sampleCloudSpawnXZ(
      DIORAMA_CLOUD_CLUSTERS[cIdx],
      0,
      offsetXNorm[i],
      offsetZNorm[i],
      bounds,
    );
    const groundY = Math.max(bounds.yMin, evaluateTroyTerrainY(spawn.x, spawn.z) + 0.02);

    heads[hIdx] = spawn.x;
    heads[hIdx + 1] = groundY + rand() * Math.max(0.08, spawn.y - groundY);
    heads[hIdx + 2] = spawn.z;

    speeds[i] = 1.65 + rand() * 0.85;
    windXs[i] = 0.24 + rand() * 0.16;
    windZs[i] = -0.05 + rand() * 0.10;
    lengths[i] = 0.068 + rand() * 0.052;
    brightness[i] = 0.62 + rand() * 0.38;
  }

  const state: WeatherRainState = {
    count: safeCount,
    bounds,
    heads,
    segmentPositions,
    segmentColors,
    speeds,
    windXs,
    windZs,
    lengths,
    brightness,
    clusterIndex,
    offsetXNorm,
    offsetZNorm,
  };

  syncRainSegmentGeometry(state);
  applyRainMoodColors(state, 'lamp');
  return state;
}

/**
 * Writes tail & head segment vertices along each drop's diagonal velocity vector,
 * clamping the trailing tail cleanly inside the diorama sky boundary.
 */
export function syncRainSegmentGeometry(state: WeatherRainState): void {
  const { count, bounds, heads, segmentPositions, speeds, windXs, windZs, lengths } = state;
  for (let i = 0; i < count; i++) {
    const hIdx = i * 3;
    const sIdx = i * 6;

    const hx = heads[hIdx];
    const hy = heads[hIdx + 1];
    const hz = heads[hIdx + 2];

    const vx = windXs[i];
    const vy = -speeds[i];
    const vz = windZs[i];
    const invSpeed = 1 / (Math.hypot(vx, vy, vz) || 1);
    const len = lengths[i];

    // Vertex 0: upper trailing tail clamped strictly beneath the cloud belly
    segmentPositions[sIdx] = clamp(hx - vx * invSpeed * len, bounds.xMin, bounds.xMax);
    segmentPositions[sIdx + 1] = clamp(hy - vy * invSpeed * len, bounds.yMin, bounds.yMax);
    segmentPositions[sIdx + 2] = clamp(hz - vz * invSpeed * len, bounds.zMin, bounds.zMax);

    // Vertex 1: glistening lower droplet head
    segmentPositions[sIdx + 3] = hx;
    segmentPositions[sIdx + 4] = hy;
    segmentPositions[sIdx + 5] = hz;
  }
}

/**
 * Updates per-vertex rain streak colors (soft dim tail -> gleaming lower tip)
 * matched to the active lighting mood.
 */
export function applyRainMoodColors(
  state: WeatherRainState,
  mood: WeatherLightingMood,
): void {
  const [r, g, b] = WEATHER_MOOD_PALETTES[mood].rainRgb;
  const { count, segmentColors, brightness } = state;

  for (let i = 0; i < count; i++) {
    const sIdx = i * 6;
    const br = brightness[i];
    // Keep tail soft sky-blue instead of dark charcoal so NormalBlending streaks gleam cleanly
    const tailFade = 0.70 * br;
    segmentColors[sIdx] = r * tailFade;
    segmentColors[sIdx + 1] = g * tailFade;
    segmentColors[sIdx + 2] = b * tailFade;

    // Head catches luminous silver-blue water sheen
    segmentColors[sIdx + 3] = Math.min(1, r * (0.95 + br * 0.14));
    segmentColors[sIdx + 4] = Math.min(1, g * (0.96 + br * 0.12));
    segmentColors[sIdx + 5] = Math.min(1, b * (0.98 + br * 0.10));
  }
}

/**
 * Advances all diorama rain streaks in place and respawns drops cleanly beneath their drifting cloud.
 */
export function stepWeatherRainState(
  state: WeatherRainState,
  dt: number,
  elapsedSec: number = 0,
): void {
  const safeDt = Math.max(0, Math.min(dt, 0.25));
  if (safeDt === 0) return;

  const {
    count,
    bounds,
    heads,
    speeds,
    windXs,
    windZs,
    clusterIndex,
    offsetXNorm,
    offsetZNorm,
  } = state;

  for (let i = 0; i < count; i++) {
    const hIdx = i * 3;
    let nx = heads[hIdx] + windXs[i] * safeDt;
    let ny = heads[hIdx + 1] - speeds[i] * safeDt;
    let nz = heads[hIdx + 2] + windZs[i] * safeDt;

    const floorY = Math.max(bounds.yMin, evaluateTroyTerrainY(nx, nz) + 0.015);
    const outOfBox =
      ny < floorY ||
      ny > bounds.yMax ||
      nx < bounds.xMin ||
      nx > bounds.xMax ||
      nz < bounds.zMin ||
      nz > bounds.zMax;

    if (outOfBox) {
      const cluster = DIORAMA_CLOUD_CLUSTERS[clusterIndex[i]] ?? DIORAMA_CLOUD_CLUSTERS[0];
      const spawn = sampleCloudSpawnXZ(
        cluster,
        elapsedSec,
        offsetXNorm[i],
        offsetZNorm[i],
        bounds,
      );
      nx = spawn.x;
      ny = spawn.y;
      nz = spawn.z;
    }

    heads[hIdx] = nx;
    heads[hIdx + 1] = ny;
    heads[hIdx + 2] = nz;
  }

  syncRainSegmentGeometry(state);
}
