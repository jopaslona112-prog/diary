import { TROY_DIORAMA_PLACEMENT, evaluateTroyTerrainY, type FactionId } from './troyDioramaMath';

export interface DuelFighterSpec {
  id: string;
  faction: FactionId;
  role: 'hero' | 'swordsman' | 'spearman' | 'archer' | 'defender';
  weapon: 'sword' | 'spear' | 'bow';
  x: number;
  z: number;
  rotationY: number;
  scale: number;
  /** Shared clash phase for paired combatants so strikes & shield blocks synchronize */
  duelPhase: number;
  /** 0 = initiates first strike in cycle, 1 = counters second half of cycle */
  duelTurn: 0 | 1;
  /** Optional combat pair id for generating steel-clash sparks right between fighters */
  pairId?: string;
}

export interface ClashPointSpec {
  pairId: string;
  x: number;
  z: number;
  duelPhase: number;
}

export interface FlamingArrowSpec {
  id: string;
  startX: number;
  startY: number;
  startZ: number;
  endX: number;
  endY: number;
  endZ: number;
  apexHeight: number;
  flightDuration: number;
  cyclePeriod: number;
  phaseOffset: number;
}

export interface ArrowSample {
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
  dz: number;
  active: boolean;
  progress: number;
}

export interface MeleeKinematics {
  torsoLean: number;
  torsoTwist: number;
  weaponPitch: number;
  weaponSwing: number;
  shieldPitch: number;
  shieldGuardY: number;
  lungeForward: number;
  bobY: number;
  clashImpact: number;
}

export interface SmokeSample {
  x: number;
  y: number;
  z: number;
  scale: number;
  opacity: number;
}

export interface SparkSample {
  x: number;
  y: number;
  z: number;
  scale: number;
  active: boolean;
}

export interface BurningWreckSpec {
  x: number;
  z: number;
  rotationY: number;
  scale: number;
  phase: number;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

/**
 * Generates realistic close-quarters paired duels across the Scamander battlefield,
 * flanked by archers, spear phalanxes, and wall defenders — every fighter stays strictly
 * inside the dry diorama bounds and faces their opponent directly.
 */
export function generateBattlefieldCombatants(): {
  fighters: DuelFighterSpec[];
  clashPoints: ClashPointSpec[];
} {
  const fighters: DuelFighterSpec[] = [];
  const clashPoints: ClashPointSpec[] = [];

  const addDuelPair = (
    pairId: string,
    cx: number,
    cz: number,
    axisAngle: number,
    separation: number,
    troyWeapon: 'sword' | 'spear',
    achWeapon: 'sword' | 'spear',
    duelPhase: number,
    isHeroDuel = false,
  ) => {
    const dx = Math.cos(axisAngle) * (separation * 0.5);
    const dz = Math.sin(axisAngle) * (separation * 0.5);

    const tx = cx - dx;
    const tz = cz - dz;
    const ax = cx + dx;
    const az = cz + dz;

    // Facing vector in Three.js (+Z forward): atan2(deltaX, deltaZ)
    const troyYaw = Math.atan2(ax - tx, az - tz);
    const achYaw = Math.atan2(tx - ax, tz - az);

    fighters.push({
      id: `${pairId}-troy`,
      faction: 'troy',
      role: isHeroDuel ? 'hero' : troyWeapon === 'sword' ? 'swordsman' : 'spearman',
      weapon: troyWeapon,
      x: tx,
      z: tz,
      rotationY: troyYaw,
      scale: isHeroDuel ? 1.18 : 1.0,
      duelPhase,
      duelTurn: 0,
      pairId,
    });
    fighters.push({
      id: `${pairId}-ach`,
      faction: 'achaean',
      role: isHeroDuel ? 'hero' : achWeapon === 'sword' ? 'swordsman' : 'spearman',
      weapon: achWeapon,
      x: ax,
      z: az,
      rotationY: achYaw,
      scale: isHeroDuel ? 1.20 : 1.0,
      duelPhase,
      duelTurn: 1,
      pairId,
    });
    clashPoints.push({ pairId, x: cx, z: cz, duelPhase });
  };

  // === 1. CENTERPIECE HERO DUEL: HECTOR VS. ACHILLES ===
  addDuelPair('hero-duel', 0.06, 0.44, -0.08, 0.21, 'sword', 'spear', 0.15, true);

  // === 2. INTENSE FRONT-LINE CLOSE-QUARTERS MELEE CLASHES ===
  addDuelPair('clash-north-1', 0.14, -0.58, 0.16, 0.19, 'spear', 'sword', 1.25);
  addDuelPair('clash-north-2', 0.24, -0.26, -0.22, 0.19, 'sword', 'spear', 2.40);
  addDuelPair('clash-mid', 0.10, 0.10, 0.12, 0.20, 'spear', 'sword', 3.55);
  addDuelPair('clash-south-1', -0.02, 0.72, -0.18, 0.19, 'sword', 'sword', 4.70);
  addDuelPair('clash-south-2', 0.28, 0.64, 0.26, 0.20, 'spear', 'spear', 5.45);
  addDuelPair('clash-gate', -0.24, 0.28, 0.14, 0.20, 'sword', 'spear', 0.85);

  // === 3. SUPPORTING SPEAR PHALANX & FLANK CHARGERS ===
  const supportTroops: DuelFighterSpec[] = [
    // Trojan sallying vanguard & archers
    { id: 'troy-sup-1', faction: 'troy', role: 'spearman', weapon: 'spear', x: -0.46, z: 0.12, rotationY: 1.48, scale: 0.98, duelPhase: 1.8, duelTurn: 0 },
    { id: 'troy-sup-2', faction: 'troy', role: 'swordsman', weapon: 'sword', x: -0.42, z: 0.56, rotationY: 1.32, scale: 1.0, duelPhase: 2.9, duelTurn: 0 },
    { id: 'troy-sup-3', faction: 'troy', role: 'archer', weapon: 'bow', x: -0.54, z: -0.56, rotationY: 1.56, scale: 0.96, duelPhase: 0.6, duelTurn: 0 },
    { id: 'troy-sup-4', faction: 'troy', role: 'archer', weapon: 'bow', x: -0.52, z: 0.78, rotationY: 1.28, scale: 0.96, duelPhase: 3.7, duelTurn: 0 },

    // Trojan wall archers & defenders perched on exact stone ramparts
    { id: 'troy-wall-1', faction: 'troy', role: 'defender', weapon: 'bow', x: -0.84, z: -0.82, rotationY: 1.55, scale: 0.94, duelPhase: 0.4, duelTurn: 0 },
    { id: 'troy-wall-2', faction: 'troy', role: 'defender', weapon: 'bow', x: -0.78, z: 0.42, rotationY: 1.45, scale: 0.94, duelPhase: 2.1, duelTurn: 0 },
    { id: 'troy-wall-3', faction: 'troy', role: 'defender', weapon: 'spear', x: -0.75, z: 0.78, rotationY: 1.35, scale: 0.94, duelPhase: 4.2, duelTurn: 0 },

    // Achaean second-line spear phalanx & beachhead archers charging from the ships
    { id: 'ach-sup-1', faction: 'achaean', role: 'spearman', weapon: 'spear', x: 0.48, z: -0.44, rotationY: -1.52, scale: 1.0, duelPhase: 1.1, duelTurn: 1 },
    { id: 'ach-sup-2', faction: 'achaean', role: 'spearman', weapon: 'spear', x: 0.52, z: -0.06, rotationY: -1.58, scale: 1.01, duelPhase: 2.3, duelTurn: 1 },
    { id: 'ach-sup-3', faction: 'achaean', role: 'swordsman', weapon: 'sword', x: 0.48, z: 0.34, rotationY: -1.62, scale: 0.99, duelPhase: 3.4, duelTurn: 1 },
    { id: 'ach-sup-4', faction: 'achaean', role: 'archer', weapon: 'bow', x: 0.64, z: -0.24, rotationY: -1.54, scale: 0.96, duelPhase: 1.5, duelTurn: 1 },
    { id: 'ach-sup-5', faction: 'achaean', role: 'archer', weapon: 'bow', x: 0.56, z: 0.58, rotationY: -1.78, scale: 0.96, duelPhase: 4.6, duelTurn: 1 },
    { id: 'ach-sup-6', faction: 'achaean', role: 'spearman', weapon: 'spear', x: 0.66, z: 0.16, rotationY: -1.60, scale: 0.98, duelPhase: 5.1, duelTurn: 1 },
  ];

  fighters.push(...supportTroops);
  return { fighters, clashPoints };
}

/**
 * Generates deterministic ballistic flaming arrow volleys arcing back and forth
 * between Troy's battlements/archers and the Achaean coastal phalanx.
 */
export function generateArrowVolleySpecs(): FlamingArrowSpec[] {
  const { width, depth } = TROY_DIORAMA_PLACEMENT;
  const rawArcs: Array<{
    id: string;
    sx: number;
    syBonus: number;
    sz: number;
    ex: number;
    ez: number;
    apex: number;
    dur: number;
    period: number;
    phase: number;
  }> = [
    // Trojan wall defenders raining fire arrows onto Achaean phalanx
    { id: 'arr-1', sx: -0.80, syBonus: 0.45, sz: -0.78, ex: 0.44, ez: -0.40, apex: 0.44, dur: 1.15, period: 2.4, phase: 0.0 },
    { id: 'arr-2', sx: -0.76, syBonus: 0.44, sz: 0.40, ex: 0.50, ez: 0.28, apex: 0.46, dur: 1.22, period: 2.6, phase: 0.7 },
    { id: 'arr-3', sx: -0.74, syBonus: 0.56, sz: -0.48, ex: 0.60, ez: -0.18, apex: 0.52, dur: 1.30, period: 2.8, phase: 1.4 },
    { id: 'arr-4', sx: -0.74, syBonus: 0.56, sz: 0.04, ex: 0.36, ez: 0.62, apex: 0.48, dur: 1.18, period: 2.5, phase: 2.1 },
    { id: 'arr-5', sx: -0.54, syBonus: 0.14, sz: -0.56, ex: 0.56, ez: -0.58, apex: 0.36, dur: 1.05, period: 2.3, phase: 0.35 },
    { id: 'arr-6', sx: -0.52, syBonus: 0.14, sz: 0.78, ex: 0.42, ez: 0.52, apex: 0.38, dur: 1.10, period: 2.45, phase: 1.75 },

    // Achaean archers returning fiery volleys toward Troy's walls & gate defenders
    { id: 'arr-7', sx: 0.64, syBonus: 0.14, sz: -0.24, ex: -0.68, ez: -0.34, apex: 0.48, dur: 1.28, period: 2.7, phase: 0.45 },
    { id: 'arr-8', sx: 0.56, syBonus: 0.14, sz: 0.58, ex: -0.68, ez: 0.44, apex: 0.46, dur: 1.24, period: 2.55, phase: 1.15 },
    { id: 'arr-9', sx: 0.62, syBonus: 0.14, sz: 0.14, ex: -0.58, ez: 0.08, apex: 0.54, dur: 1.18, period: 2.35, phase: 1.95 },
    { id: 'arr-10', sx: 0.48, syBonus: 0.14, sz: -0.62, ex: -0.72, ez: -0.74, apex: 0.56, dur: 1.32, period: 2.9, phase: 2.45 },
    { id: 'arr-11', sx: 0.54, syBonus: 0.14, sz: 0.36, ex: -0.44, ez: 0.56, apex: 0.48, dur: 1.12, period: 2.25, phase: 0.95 },
    { id: 'arr-12', sx: 0.66, syBonus: 0.14, sz: -0.06, ex: -0.40, ez: -0.18, apex: 0.56, dur: 1.16, period: 2.65, phase: 1.55 },
  ];

  return rawArcs.map((a) => ({
    id: a.id,
    startX: a.sx,
    startY: evaluateTroyTerrainY(a.sx, a.sz, width, depth) + a.syBonus,
    startZ: a.sz,
    endX: a.ex,
    endY: evaluateTroyTerrainY(a.ex, a.ez, width, depth) + 0.03,
    endZ: a.ez,
    apexHeight: a.apex,
    flightDuration: a.dur,
    cyclePeriod: a.period,
    phaseOffset: a.phase,
  }));
}

/**
 * Evaluates a flaming arrow's 3D parabolic position and tangent direction at `elapsedSec`.
 */
export function evaluateArrowArc(spec: FlamingArrowSpec, elapsedSec: number): ArrowSample {
  const localT = (((elapsedSec + spec.phaseOffset) % spec.cyclePeriod) + spec.cyclePeriod) % spec.cyclePeriod;
  if (localT > spec.flightDuration) {
    return {
      x: spec.endX,
      y: spec.endY,
      z: spec.endZ,
      dx: spec.endX - spec.startX,
      dy: -1,
      dz: spec.endZ - spec.startZ,
      active: false,
      progress: 1,
    };
  }

  const u = clamp01(localT / Math.max(0.01, spec.flightDuration));
  const x = spec.startX + (spec.endX - spec.startX) * u;
  const z = spec.startZ + (spec.endZ - spec.startZ) * u;
  const linearY = spec.startY + (spec.endY - spec.startY) * u;
  const arcY = 4 * spec.apexHeight * u * (1 - u);
  const y = linearY + arcY;

  const dx = spec.endX - spec.startX;
  const dz = spec.endZ - spec.startZ;
  const dy = (spec.endY - spec.startY) + 4 * spec.apexHeight * (1 - 2 * u);
  const len = Math.hypot(dx, dy, dz) || 1;

  return {
    x,
    y,
    z,
    dx: dx / len,
    dy: dy / len,
    dz: dz / len,
    active: true,
    progress: u,
  };
}

/**
 * Evaluates realistic fighting motion for an articulated miniature combatant.
 * Paired combatants (duelTurn 0 vs 1 sharing the same duelPhase) alternate fierce
 * strikes and shield parries, with `clashImpact` spiking sharply at weapon contact.
 */
export function evaluateMeleeDuelKinematics(
  elapsedSec: number,
  duelPhase: number,
  duelTurn: 0 | 1,
  weapon: 'sword' | 'spear' | 'bow',
): MeleeKinematics {
  if (weapon === 'bow') {
    // Rhythmic bow draw -> hold -> release -> nock cycle
    const cycle = (((elapsedSec * 0.55 + duelPhase) % 1) + 1) % 1;
    const draw = cycle < 0.55 ? cycle / 0.55 : cycle < 0.72 ? 1.0 : Math.max(0, 1 - (cycle - 0.72) / 0.14);
    return {
      torsoLean: -0.06 + draw * 0.10,
      torsoTwist: -0.32 - draw * 0.24,
      weaponPitch: -0.35 - draw * 0.18,
      weaponSwing: draw * 0.26,
      shieldPitch: -0.82 - draw * 0.16,
      shieldGuardY: 0.01 * draw,
      lungeForward: 0,
      bobY: Math.sin(elapsedSec * 2.4 + duelPhase) * 0.002,
      clashImpact: 0,
    };
  }

  // Paired alternating melee cadence (~1.45s full back-and-forth exchange)
  const omega = 4.3;
  const theta = elapsedSec * omega + duelPhase;
  const rawWave = Math.sin(theta);
  // Turn 0 strikes when sin(theta) > 0; Turn 1 strikes when sin(theta) < 0
  const myTurnSign = duelTurn === 0 ? 1 : -1;
  const attackDrive = Math.max(0, rawWave * myTurnSign);
  const defendDrive = Math.max(0, -rawWave * myTurnSign);

  // Sharp impact pulse right at peak strike (|sin(theta)| near 0.94..1.0)
  const absWave = Math.abs(rawWave);
  const clashImpact = absWave > 0.86 ? Math.pow((absWave - 0.86) / 0.14, 2) : 0;

  // Quick athletic lunge & weapon swing vs. braced shield parry
  const strikeSnap = Math.pow(attackDrive, 1.35);
  const parrySnap = Math.pow(defendDrive, 1.25);

  const isSpear = weapon === 'spear';
  const torsoLean = 0.08 + strikeSnap * 0.28 - parrySnap * 0.14;
  const torsoTwist = strikeSnap * (isSpear ? 0.28 : 0.48) - parrySnap * 0.34;
  const weaponPitch = isSpear
    ? -0.25 + strikeSnap * 0.72 - parrySnap * 0.22
    : -0.68 + strikeSnap * 1.42 - parrySnap * 0.25;
  const weaponSwing = isSpear ? 0.06 * strikeSnap : -0.35 + strikeSnap * 0.82;
  const shieldPitch = -0.18 + parrySnap * 0.56 - strikeSnap * 0.18;
  const shieldGuardY = parrySnap * 0.016;
  const lungeForward = strikeSnap * 0.022 - parrySnap * 0.010;
  const bobY = Math.abs(Math.sin(theta * 2)) * 0.004;

  return {
    torsoLean,
    torsoTwist,
    weaponPitch,
    weaponSwing,
    shieldPitch,
    shieldGuardY,
    lungeForward,
    bobY,
    clashImpact,
  };
}

/**
 * Evaluates a looping smoke plume puff rising & drifting cleanly from a burning source.
 */
export function evaluateSmokePlumeParticle(
  originX: number,
  originY: number,
  originZ: number,
  elapsedSec: number,
  seed: number,
  maxRise: number,
  baseScale: number,
  windX = 0.16,
  windZ = 0.06,
): SmokeSample {
  const period = 3.2 + (seed % 5) * 0.38;
  const u = (((elapsedSec + seed * 0.67) % period) + period) % period / period;

  const swirlX = Math.sin(u * Math.PI * 2.2 + seed * 3.1) * 0.028 * u;
  const swirlZ = Math.cos(u * Math.PI * 1.8 + seed * 2.3) * 0.024 * u;

  const x = originX + windX * u * u + swirlX;
  const y = originY + maxRise * Math.pow(u, 0.88);
  const z = originZ + windZ * u * u + swirlZ;

  const scale = baseScale * (0.55 + u * 1.85);
  // Smooth fade-in and fade-out bell curve (strictly 0 at u=0 and u=1)
  const fadeIn = clamp01(u / 0.22);
  const fadeOut = clamp01((1 - u) / 0.50);
  const opacity = fadeIn * fadeOut * 0.36;

  return { x, y, z, scale, opacity };
}

/**
 * Evaluates a burst of metallic steel-clash sparks erupting from a melee clash point
 * synchronized directly to the fighters' impact cycle.
 */
export function evaluateClashSparkBurst(
  originX: number,
  originY: number,
  originZ: number,
  elapsedSec: number,
  duelPhase: number,
  sparkIndex: number,
): SparkSample {
  // Two impacts per full 2*PI melee cycle (one for each combatant's strike)
  const omega = 4.3;
  const halfCycle = Math.PI / omega;
  // Impact peaks occur at theta = PI/2 + k*PI -> t = (PI/2 - duelPhase)/omega + k*halfCycle
  const shifted = elapsedSec + (duelPhase - Math.PI * 0.5) / omega;
  const sinceImpact = ((shifted % halfCycle) + halfCycle) % halfCycle;
  const burstLife = 0.24;

  if (sinceImpact > burstLife) {
    return { x: originX, y: originY, z: originZ, scale: 0, active: false };
  }

  const u = sinceImpact / burstLife;
  const azimuth = sparkIndex * 2.39996 + duelPhase * 1.7;
  const speed = 0.28 + (sparkIndex % 3) * 0.11;
  const upVel = 0.32 + ((sparkIndex * 7) % 4) * 0.08;
  const gravity = 1.9;

  const x = originX + Math.cos(azimuth) * speed * sinceImpact;
  const z = originZ + Math.sin(azimuth) * speed * sinceImpact;
  const y = originY + upVel * sinceImpact - 0.5 * gravity * sinceImpact * sinceImpact;
  const scale = (1 - u) * 0.032;

  return { x, y: Math.max(originY - 0.06, y), z, scale, active: true };
}

/**
 * Placement specs for smoldering wooden siege barricades & burning wreckage on the field.
 */
export const BURNING_WRECK_SPECS: BurningWreckSpec[] = [
  { x: -0.14, z: -0.78, rotationY: 0.42, scale: 1.0, phase: 0.5 },
  { x: 0.35, z: 0.82, rotationY: -0.68, scale: 0.92, phase: 2.7 },
];
