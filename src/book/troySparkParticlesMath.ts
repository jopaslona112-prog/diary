import { TROY_DIORAMA_PLACEMENT, evaluateTroyTerrainY } from './troyDioramaMath';
import type { ClashPointSpec } from './troyBattleEffectsMath';

export interface BattleSparkParticleSpec {
  clashIndex: number;
  originX: number;
  originY: number;
  originZ: number;
  duelPhase: number;
  /** Offset within the clash burst (0 = primary burst wave, 0.04 = secondary spray) */
  subDelay: number;
  vx: number;
  vy: number;
  vz: number;
  lifetime: number;
  baseSize: number;
  bounceFactor: number;
}

export interface BattleSparkSample {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Normalized age in [0, 1] */
  age: number;
  /** Temperature-cooled RGB in [0, 1] (white-hot -> molten gold -> fiery orange -> ember red) */
  r: number;
  g: number;
  b: number;
  intensity: number;
  size: number;
}

const MELEE_OMEGA = 4.3;
const HALF_CYCLE = Math.PI / MELEE_OMEGA;
const SPARK_GRAVITY = 2.45;
const SPARK_DRAG = 1.15;

/**
 * Maps normalized spark age [0..1] to physically inspired incandescent steel-spark RGB color:
 * 0.0 -> white-yellow core (#fffbe6)
 * 0.3 -> molten gold (#ffc842)
 * 0.65 -> bright orange (#ff6b1a)
 * 1.0 -> fading deep ember (#8a1a06)
 */
export function evaluateSparkTemperatureColor(age: number): [number, number, number] {
  const u = Math.max(0, Math.min(1, age));
  if (u < 0.22) {
    const t = u / 0.22;
    return [1.0, 0.98 - t * 0.16, 0.92 - t * 0.64];
  }
  if (u < 0.60) {
    const t = (u - 0.22) / 0.38;
    return [1.0, 0.82 - t * 0.46, 0.28 - t * 0.23];
  }
  const t = (u - 0.60) / 0.40;
  return [1.0 - t * 0.38, 0.36 - t * 0.30, 0.05 - t * 0.04];
}

/**
 * Generates deterministic pools of battle-clash spark particles across every active
 * melee duel point so steel-on-steel strikes erupt into lively fountains of sparks.
 */
export function generateBattleSparkSpecs(
  clashPoints: ClashPointSpec[],
  sparksPerClash: number = 32,
): BattleSparkParticleSpec[] {
  const { width, depth } = TROY_DIORAMA_PLACEMENT;
  const specs: BattleSparkParticleSpec[] = [];

  let seed = 0x7a31f4c9;
  const rand = () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  for (let c = 0; c < clashPoints.length; c++) {
    const cp = clashPoints[c];
    const groundY = evaluateTroyTerrainY(cp.x, cp.z, width, depth);
    const originY = groundY + 0.118;

    for (let i = 0; i < sparksPerClash; i++) {
      // Spread sparks across 360° with upward fountain bias & slight micro-jitter
      const azimuth = rand() * Math.PI * 2;
      const elev = 0.28 + rand() * 0.92;
      const speed = 0.32 + rand() * 0.62;
      const cosE = Math.cos(elev);

      specs.push({
        clashIndex: c,
        originX: cp.x + (rand() - 0.5) * 0.024,
        originY: originY + (rand() - 0.5) * 0.020,
        originZ: cp.z + (rand() - 0.5) * 0.024,
        duelPhase: cp.duelPhase,
        subDelay: rand() * 0.09,
        vx: Math.cos(azimuth) * cosE * speed,
        vy: Math.sin(elev) * speed * 1.18 + 0.16,
        vz: Math.sin(azimuth) * cosE * speed,
        lifetime: 0.30 + rand() * 0.34,
        baseSize: 0.72 + rand() * 0.75,
        bounceFactor: 0.34 + rand() * 0.22,
      });
    }
  }

  return specs;
}

/**
 * Evaluates a single battle-clash spark particle at `elapsedSec`, including air drag,
 * parabolic gravity arc, ground bounce off the sculpted battlefield terrain, and
 * incandescent thermal color cooling.
 */
export function evaluateBattleSparkParticle(
  spec: BattleSparkParticleSpec,
  elapsedSec: number,
  groundY: number,
): BattleSparkSample {
  const shifted = elapsedSec + (spec.duelPhase - Math.PI * 0.5) / MELEE_OMEGA;
  const cycleT = ((shifted % HALF_CYCLE) + HALF_CYCLE) % HALF_CYCLE;
  const dt = cycleT - spec.subDelay;

  if (dt < 0 || dt > spec.lifetime) {
    return {
      active: false,
      x: spec.originX,
      y: spec.originY,
      z: spec.originZ,
      vx: 0,
      vy: 0,
      vz: 0,
      age: 1,
      r: 0,
      g: 0,
      b: 0,
      intensity: 0,
      size: 0,
    };
  }

  const age = dt / spec.lifetime;
  const dragExp = Math.exp(-SPARK_DRAG * dt);
  const dispFactor = (1 - dragExp) / SPARK_DRAG;

  const x = spec.originX + spec.vx * dispFactor;
  const z = spec.originZ + spec.vz * dispFactor;
  let vx = spec.vx * dragExp;
  let vz = spec.vz * dragExp;

  // Vertical parabola with realistic single bounce off the sandy terrain floor
  const floorY = groundY + 0.008;
  let y = spec.originY + spec.vy * dt - 0.5 * SPARK_GRAVITY * dt * dt;
  let vy = spec.vy - SPARK_GRAVITY * dt;

  if (y < floorY) {
    // Compute exact impact time tHit solving y0 + vy0*t - 0.5*g*t^2 = floorY
    const h0 = Math.max(0.001, spec.originY - floorY);
    const disc = spec.vy * spec.vy + 2 * SPARK_GRAVITY * h0;
    const tHit = (spec.vy + Math.sqrt(Math.max(0, disc))) / SPARK_GRAVITY;
    const postT = Math.max(0, dt - tHit);
    const impactVy = Math.abs(spec.vy - SPARK_GRAVITY * tHit);
    const bounceVy = impactVy * spec.bounceFactor;
    y = Math.max(floorY, floorY + bounceVy * postT - 0.5 * SPARK_GRAVITY * postT * postT);
    vy = bounceVy - SPARK_GRAVITY * postT;
    vx *= 0.65;
    vz *= 0.65;
  }

  const [r, g, b] = evaluateSparkTemperatureColor(age);
  const fadeOut = Math.pow(1 - age, 0.72);
  const intensity = fadeOut;
  const size = spec.baseSize * (0.38 + 0.75 * fadeOut);

  return {
    active: true,
    x,
    y,
    z,
    vx,
    vy,
    vz,
    age,
    r,
    g,
    b,
    intensity,
    size,
  };
}
