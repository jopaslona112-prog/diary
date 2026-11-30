import { WINDOW_ROOM_BOUNDS } from './snowMath';

export interface DustBounds {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  zMin: number;
  zMax: number;
}

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface DustFieldData {
  count: number;
  bounds: DustBounds;
  positions: Float32Array;
  /** World-space diameter multiplier for each particle */
  sizes: Float32Array;
  /** Initial oscillation phase [0, 2*PI) */
  phases: Float32Array;
  /** Gentle brightness breathing / glint frequency (rad/s) */
  twinkleFreqs: Float32Array;
  /** 0..1 archetype blend: < 0.5 fine sunlit dust speck, >= 0.5 soft warm bokeh light orb */
  kinds: Float32Array;
  /** Subtle baseline thermal rise/sink velocity (units/sec) */
  riseSpeeds: Float32Array;
  /** Gentle horizontal convection drift X (units/sec) */
  driftX: Float32Array;
  /** Gentle depth convection drift Z (units/sec) */
  driftZ: Float32Array;
  /** Organic sinusoidal sway amplitude (units/sec) */
  swayAmps: Float32Array;
  /** Organic sinusoidal sway frequency (rad/s) */
  swayFreqs: Float32Array;
}

/**
 * Interior air volume strictly inside the cozy study room (in front of the back wall & curtains,
 * above the walnut desk surface, and spanning from the windowsill out toward the viewer for parallax).
 */
export const DUST_ROOM_BOUNDS: DustBounds = {
  xMin: -4.8,
  xMax: 4.9,
  yMin: 0.16,
  yMax: 4.1,
  zMin: WINDOW_ROOM_BOUNDS.wallFrontZ + 0.18, // -1.88: strictly inside the room
  zMax: 4.25,
};

/** Default warm lamp light source & target cone axis used to highlight illuminated motes */
export const LAMP_LIGHT_BEAM = {
  origin: { x: 3.4, y: 2.75, z: 1.45 } satisfies Vec3Tuple,
  target: { x: 0.1, y: 0.35, z: 0.05 } satisfies Vec3Tuple,
  candleLeft: { x: WINDOW_ROOM_BOUNDS.windowLeftX + 0.88, y: 0.72, z: -1.72 } satisfies Vec3Tuple,
  candleRight: { x: WINDOW_ROOM_BOUNDS.windowRightX - 1.48, y: 0.68, z: -1.72 } satisfies Vec3Tuple,
} as const;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Computes a physically inspired warm lamp-beam illumination weight [0..1] for a particle at (x, y, z).
 * Motes drifting inside the diagonal warm lamp cone or rising near the windowsill candles catch
 * rich golden light, while motes in deeper room corners remain softly subdued.
 */
export function computeLampBeamFactor(
  x: number,
  y: number,
  z: number,
  origin: Vec3Tuple = LAMP_LIGHT_BEAM.origin,
  target: Vec3Tuple = LAMP_LIGHT_BEAM.target,
): number {
  const ax = target.x - origin.x;
  const ay = target.y - origin.y;
  const az = target.z - origin.z;
  const axisLenSq = Math.max(1e-5, ax * ax + ay * ay + az * az);

  const px = x - origin.x;
  const py = y - origin.y;
  const pz = z - origin.z;

  // Parametric projection along the lamp cone axis
  const t = clamp((px * ax + py * ay + pz * az) / axisLenSq, 0, 1.25);
  const cx = origin.x + ax * t;
  const cy = origin.y + ay * t;
  const cz = origin.z + az * t;

  const radialDist = Math.hypot(x - cx, y - cy, z - cz);
  const coneRadius = 1.05 + t * 2.15;
  const radialFalloff = 1 - smoothstep(coneRadius * 0.25, coneRadius * 1.45, radialDist);

  // Soft inverse-distance attenuation from the lamp bulb
  const lampDist = Math.hypot(px, py, pz);
  const distAtten = 1 - smoothstep(0.6, 7.2, lampDist);

  const lampCone = radialFalloff * (0.45 + 0.55 * distAtten);

  // Secondary warm thermal glow near the flickering windowsill candle clusters
  const cLeftDist = Math.hypot(
    x - LAMP_LIGHT_BEAM.candleLeft.x,
    y - LAMP_LIGHT_BEAM.candleLeft.y,
    z - LAMP_LIGHT_BEAM.candleLeft.z,
  );
  const cRightDist = Math.hypot(
    x - LAMP_LIGHT_BEAM.candleRight.x,
    y - LAMP_LIGHT_BEAM.candleRight.y,
    z - LAMP_LIGHT_BEAM.candleRight.z,
  );
  const candleWarmth =
    Math.max(1 - smoothstep(0.4, 2.35, cLeftDist), 1 - smoothstep(0.4, 2.35, cRightDist)) * 0.62;

  return clamp(Math.max(lampCone, candleWarmth), 0, 1);
}

/**
 * Generates a deterministic, multi-layered 3D indoor field of floating dust motes and soft
 * warm light particles distributed across three natural zones:
 *   1. Warm lamp-beam corridor (~45%) catching the diagonal light from the upper-right lamp
 *   2. Gentle thermal updraft above the flickering windowsill candles (~18%)
 *   3. Full-room depth volume (~37%) providing foreground/midground/background parallax
 */
export function createDustField(
  count: number = 190,
  bounds: DustBounds = DUST_ROOM_BOUNDS,
  seed: number = 20261129,
): DustFieldData {
  const safeCount = Math.max(1, Math.floor(count));
  const rand = mulberry32(seed);

  const positions = new Float32Array(safeCount * 3);
  const sizes = new Float32Array(safeCount);
  const phases = new Float32Array(safeCount);
  const twinkleFreqs = new Float32Array(safeCount);
  const kinds = new Float32Array(safeCount);
  const riseSpeeds = new Float32Array(safeCount);
  const driftX = new Float32Array(safeCount);
  const driftZ = new Float32Array(safeCount);
  const swayAmps = new Float32Array(safeCount);
  const swayFreqs = new Float32Array(safeCount);

  const spanX = bounds.xMax - bounds.xMin;
  const spanY = bounds.yMax - bounds.yMin;
  const spanZ = bounds.zMax - bounds.zMin;

  const padX = Math.min(0.18, spanX * 0.05);
  const padY = Math.min(0.14, spanY * 0.05);
  const padZ = Math.min(0.16, spanZ * 0.05);

  for (let i = 0; i < safeCount; i++) {
    const zoneRoll = rand();
    let x: number;
    let y: number;
    let z: number;
    let extraThermalLift = 0;

    if (zoneRoll < 0.46) {
      // Zone 1: Warm diagonal lamp light corridor from upper-right lamp toward the study desk & mid-air
      const t = 0.04 + rand() * 0.94;
      const spread = 0.72 + t * 2.1;
      const angle = rand() * Math.PI * 2;
      const radius = Math.sqrt(rand()) * spread;
      const ox = LAMP_LIGHT_BEAM.origin.x + (LAMP_LIGHT_BEAM.target.x - LAMP_LIGHT_BEAM.origin.x) * t;
      const oy = LAMP_LIGHT_BEAM.origin.y + (LAMP_LIGHT_BEAM.target.y - LAMP_LIGHT_BEAM.origin.y) * t;
      const oz = LAMP_LIGHT_BEAM.origin.z + (LAMP_LIGHT_BEAM.target.z - LAMP_LIGHT_BEAM.origin.z) * t;

      x = clamp(ox + Math.cos(angle) * radius, bounds.xMin + padX, bounds.xMax - padX);
      y = clamp(oy + (rand() - 0.32) * spread * 1.05, bounds.yMin + padY, bounds.yMax - padY);
      z = clamp(oz + Math.sin(angle) * radius, bounds.zMin + padZ, bounds.zMax - padZ);
      extraThermalLift = 0.012;
    } else if (zoneRoll < 0.68) {
      // Zone 2: Warm rising air currents above the flickering windowsill candles & across the window bay
      const nearLeft = rand() < 0.5;
      const anchor = nearLeft ? LAMP_LIGHT_BEAM.candleLeft : LAMP_LIGHT_BEAM.candleRight;
      x = clamp(anchor.x + (rand() - 0.5) * 3.1, bounds.xMin + padX, bounds.xMax - padX);
      y = clamp(0.55 + rand() * 2.95, bounds.yMin + padY, bounds.yMax - padY);
      z = clamp(bounds.zMin + 0.08 + rand() * 1.65, bounds.zMin + padZ, bounds.zMax - padZ);
      extraThermalLift = 0.022;
    } else {
      // Zone 3: Full room atmospheric depth layers (including dreamy foreground bokeh near camera)
      x = bounds.xMin + padX + rand() * (spanX - padX * 2);
      y = bounds.yMin + padY + 0.25 + rand() * (spanY - padY * 2 - 0.25);
      z = bounds.zMin + padZ + rand() * (spanZ - padZ * 2);
    }

    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;

    // ~60% crisp warm dust specks, ~40% dreamy soft bokeh light orbs
    const isBokehOrb = rand() < 0.4;
    kinds[i] = isBokehOrb ? 0.68 + rand() * 0.32 : rand() * 0.38;

    // World-space diameter multiplier: fine sunlit dust specks vs velvety soft air-light orbs
    sizes[i] = isBokehOrb ? 0.19 + rand() * 0.15 : 0.072 + rand() * 0.072;

    phases[i] = rand() * Math.PI * 2;
    twinkleFreqs[i] = 0.42 + rand() * 0.95;

    // Very calm indoor air buoyancy (gentle upward convection or near-weightless hover)
    riseSpeeds[i] = -0.006 + rand() * 0.032 + extraThermalLift;
    driftX[i] = (rand() - 0.48) * 0.036;
    driftZ[i] = (rand() - 0.5) * 0.028;
    swayAmps[i] = 0.022 + rand() * 0.048;
    swayFreqs[i] = 0.22 + rand() * 0.38;
  }

  return {
    count: safeCount,
    bounds,
    positions,
    sizes,
    phases,
    twinkleFreqs,
    kinds,
    riseSpeeds,
    driftX,
    driftZ,
    swayAmps,
    swayFreqs,
  };
}

/**
 * Wraps a scalar coordinate seamlessly into [min, max) using positive modulo arithmetic.
 */
function wrapRange(v: number, min: number, span: number): number {
  const offset = (((v - min) % span) + span) % span;
  return min + offset;
}

/**
 * Advances all floating indoor dust motes in place using smooth, multi-frequency lazy air currents
 * and seamless toroidal wrapping strictly inside the interior room bounds.
 */
export function stepDustField(field: DustFieldData, dt: number, elapsedSec: number): void {
  const safeDt = Math.max(0, Math.min(dt, 0.25));
  if (safeDt === 0) return;

  const {
    count,
    bounds,
    positions,
    phases,
    riseSpeeds,
    driftX,
    driftZ,
    swayAmps,
    swayFreqs,
  } = field;

  const spanX = bounds.xMax - bounds.xMin;
  const spanY = bounds.yMax - bounds.yMin;
  const spanZ = bounds.zMax - bounds.zMin;

  for (let i = 0; i < count; i++) {
    const idx = i * 3;
    const x0 = positions[idx];
    const y0 = positions[idx + 1];
    const z0 = positions[idx + 2];

    const phase = phases[i];
    const freq = swayFreqs[i];
    const amp = swayAmps[i];

    // Smooth coupled curl-like indoor convection currents (calm, meditative, non-linear trajectories)
    const vx =
      driftX[i] +
      Math.sin(elapsedSec * freq + phase + y0 * 0.65) * amp +
      Math.cos(elapsedSec * freq * 0.57 + z0 * 0.45) * amp * 0.42;
    const vy =
      riseSpeeds[i] +
      Math.cos(elapsedSec * freq * 0.72 + phase * 1.3 + x0 * 0.42) * amp * 0.55;
    const vz =
      driftZ[i] +
      Math.cos(elapsedSec * freq * 0.85 + phase * 0.7 + x0 * 0.5) * amp * 0.8;

    positions[idx] = wrapRange(x0 + vx * safeDt, bounds.xMin, spanX);
    positions[idx + 1] = wrapRange(y0 + vy * safeDt, bounds.yMin, spanY);
    positions[idx + 2] = wrapRange(z0 + vz * safeDt, bounds.zMin, spanZ);
  }
}
