import { TROY_DIORAMA_PLACEMENT, evaluateTroyTerrainY } from './troyDioramaMath';

export type BookShadowMood = 'lamp' | 'daylight' | 'twilight';

export interface WarriorShadowMoodStyle {
  /** Base shadow tint hex matching the book spread's ambient/key color temperature */
  colorHex: number;
  /** Peak opacity of the terrain-conforming projected warrior shadow layer */
  opacity: number;
  /** Dedicated Troy SpotLight color matching the active book spread keyLight */
  spotColorHex: number;
  /** Dedicated Troy SpotLight intensity (decay=1.0 at ~4.4m) balanced with diorama firelight */
  spotIntensity: number;
  /** Rebalanced warm firelight intensity so combined exposure harmonizes with the book spread */
  fireLightIntensity: number;
}

export interface WarriorShadowInput {
  mood: BookShadowMood;
  /** Warrior live local X inside Troy diorama root (already including lunge offset) */
  x: number;
  /** Warrior live local Z inside Troy diorama root (already including lunge offset) */
  z: number;
  /** Explicit surface Y (used for rampart defenders standing on flat stone walls) */
  surfaceY?: number;
  /** Warrior uniform scale (e.g. 0.94–1.20) */
  scale: number;
  /** Live vertical bob offset from combat kinematics */
  bobY: number;
  /** Live torso lean angle (radians) from combat kinematics */
  torsoLean: number;
  /** Live weapon swing angle (radians) from combat kinematics */
  weaponSwing: number;
  /** True when the warrior stands on a narrow stone rampart ledge */
  isRampartDefender: boolean;
  /** Optional weapon type subtly affecting cast shadow elongation */
  weapon?: 'sword' | 'spear' | 'bow';
}

export interface WarriorProjectedShadow {
  /** World/local center X of the projected shadow quad */
  x: number;
  /** World/local center Y of the projected shadow quad (safely lifted above surface) */
  y: number;
  /** World/local center Z of the projected shadow quad */
  z: number;
  /** Horizontal cast direction unit vector X (away from key light) */
  dirX: number;
  /** Horizontal cast direction unit vector Z (away from key light) */
  dirZ: number;
  /** Yaw rotation (radians) around surface normal aligning local +Z along shadow cast direction */
  yaw: number;
  /** Lateral width of the shadow quad (local X scale) */
  widthScale: number;
  /** Cast length of the shadow quad (local Z scale) */
  lengthScale: number;
  /** Dynamic per-frame opacity multiplier (0..1) */
  opacity: number;
  /** Terrain/surface unit normal X */
  normalX: number;
  /** Terrain/surface unit normal Y */
  normalY: number;
  /** Terrain/surface unit normal Z */
  normalZ: number;
}

/**
 * Exact key-light world positions shared with the open book spread's LIGHTING_MOODS
 * so every miniature warrior's cast shadow matches the book spread's light direction.
 */
export const BOOK_KEY_LIGHT_POSITIONS: Record<BookShadowMood, readonly [number, number, number]> = {
  lamp: [3.6, 5.8, 3.6],
  daylight: [-2.5, 6.8, 2.8],
  twilight: [4.2, 5.0, 2.6],
};

/**
 * Mood-matched shadow color, opacity, and local SpotLight balance keeping Troy's
 * shadows & exposure harmoniously integrated with the open book spread.
 */
export const WARRIOR_SHADOW_MOOD_STYLE: Record<BookShadowMood, WarriorShadowMoodStyle> = {
  lamp: {
    colorHex: 0x1e1108,
    opacity: 0.72,
    spotColorHex: 0xffd7a8,
    spotIntensity: 1.55,
    fireLightIntensity: 0.72,
  },
  daylight: {
    colorHex: 0x20222a,
    opacity: 0.66,
    spotColorHex: 0xfff6ea,
    spotIntensity: 1.42,
    fireLightIntensity: 0.34,
  },
  twilight: {
    colorHex: 0x120d22,
    opacity: 0.78,
    spotColorHex: 0xf6b97a,
    spotIntensity: 1.38,
    fireLightIntensity: 1.05,
  },
};

/** Anchor position of the warrior's boots along the unit shadow plane's local Z axis (-0.5..+0.5). */
export const SHADOW_BOOT_ANCHOR_OFFSET = 0.32;

/**
 * Computes the local position offset for Troy's dedicated tight-frustum shadow-casting
 * SpotLight so its rays travel parallel to the active book spread keyLight.
 */
export function computeTroyShadowLightOffset(
  mood: BookShadowMood,
  distance = 4.4,
): [number, number, number] {
  const [kx, ky, kz] = BOOK_KEY_LIGHT_POSITIONS[mood];
  const len = Math.hypot(kx, ky, kz) || 1;
  return [(kx / len) * distance, (ky / len) * distance, (kz / len) * distance];
}

/**
 * Evaluates the horizontal shadow projection vector (away from the active key light)
 * and its length ratio `hypot(kx, kz) / ky`.
 */
export function computeKeyLightShadowProjection(mood: BookShadowMood): {
  dirX: number;
  dirZ: number;
  lengthRatio: number;
} {
  const [kx, ky, kz] = BOOK_KEY_LIGHT_POSITIONS[mood];
  const safeY = Math.max(0.5, ky);
  const projX = -kx / safeY;
  const projZ = -kz / safeY;
  const lengthRatio = Math.hypot(projX, projZ);
  if (lengthRatio < 1e-5) {
    return { dirX: 0, dirZ: -1, lengthRatio: 0.1 };
  }
  return {
    dirX: projX / lengthRatio,
    dirZ: projZ / lengthRatio,
    lengthRatio,
  };
}

/**
 * Computes the unit surface normal of the sculpted Troy battlefield terrain at (localX, localZ)
 * via centered finite differences on `evaluateTroyTerrainY`.
 */
export function evaluateTroyTerrainNormal(
  localX: number,
  localZ: number,
  width: number = TROY_DIORAMA_PLACEMENT.width,
  depth: number = TROY_DIORAMA_PLACEMENT.depth,
): [number, number, number] {
  const eps = 0.035;
  const hL = evaluateTroyTerrainY(localX - eps, localZ, width, depth);
  const hR = evaluateTroyTerrainY(localX + eps, localZ, width, depth);
  const hB = evaluateTroyTerrainY(localX, localZ - eps, width, depth);
  const hF = evaluateTroyTerrainY(localX, localZ + eps, width, depth);

  const dhdx = (hR - hL) / (2 * eps);
  const dhdz = (hF - hB) / (2 * eps);

  // Surface tangent vectors: (1, dhdx, 0) and (0, dhdz, 1) -> cross gives (-dhdx, 1, -dhdz)
  const nx = -dhdx;
  const ny = 1;
  const nz = -dhdz;
  const invLen = 1 / Math.hypot(nx, ny, nz);
  return [nx * invLen, ny * invLen, nz * invLen];
}

/**
 * Evaluates a miniature warrior's live, terrain-conforming projected directional cast shadow
 * synchronized to both the book spread's active key light and per-frame combat kinematics.
 */
export function evaluateWarriorProjectedShadow(
  input: WarriorShadowInput,
  width: number = TROY_DIORAMA_PLACEMENT.width,
  depth: number = TROY_DIORAMA_PLACEMENT.depth,
): WarriorProjectedShadow {
  const proj = computeKeyLightShadowProjection(input.mood);
  const style = WARRIOR_SHADOW_MOOD_STYLE[input.mood];

  // Live combat articulation subtly stretches & tilts the cast shadow silhouette
  const weaponBonus = input.weapon === 'spear' ? 1.09 : input.weapon === 'bow' ? 0.96 : 1.0;
  const leanStretch =
    1 +
    Math.min(0.24, Math.abs(input.torsoLean) * 0.28) +
    Math.min(0.14, Math.abs(input.weaponSwing) * 0.12);
  const bobSoften = Math.max(0.76, 1 - Math.max(0, input.bobY) * 11);

  const yaw = Math.atan2(proj.dirX, proj.dirZ) + Math.max(-0.14, Math.min(0.14, input.weaponSwing * 0.08));

  // Rampart defenders stand on a narrow 0.15m stone wall — clamp footprint so shadow never overhangs air
  if (input.isRampartDefender) {
    const clampedLength = Math.min(0.068, (0.060 + proj.lengthRatio * 0.012) * input.scale);
    const clampedWidth = Math.min(0.066, 0.064 * input.scale);
    const shift = Math.min(0.012, clampedLength * 0.18);
    const baseY =
      input.surfaceY ?? evaluateTroyTerrainY(input.x, input.z, width, depth);
    return {
      x: input.x + proj.dirX * shift,
      y: baseY + 0.0045,
      z: input.z + proj.dirZ * shift,
      dirX: proj.dirX,
      dirZ: proj.dirZ,
      yaw,
      widthScale: clampedWidth,
      lengthScale: clampedLength,
      opacity: style.opacity * 0.88 * bobSoften,
      normalX: 0,
      normalY: 1,
      normalZ: 0,
    };
  }

  // Sculpted warrior height including Corinthian crest & raised weapon arc (~0.235m) projected onto ground
  const warriorHeight = 0.235 * input.scale;
  const castTail = warriorHeight * proj.lengthRatio * leanStretch * weaponBonus;
  // Total quad length includes boot contact pad + cast body/shield/helmet silhouette
  const lengthScale = Math.max(0.145 * input.scale, 0.064 * input.scale + castTail);
  const widthScale = (0.118 + Math.min(0.022, Math.abs(input.weaponSwing) * 0.022)) * input.scale;

  // Offset quad center along cast direction so the boot contact anchor sits right under the warrior's feet
  const centerShift = lengthScale * SHADOW_BOOT_ANCHOR_OFFSET;
  const sx = input.x + proj.dirX * centerShift;
  const sz = input.z + proj.dirZ * centerShift;

  const feetY = evaluateTroyTerrainY(input.x, input.z, width, depth);
  const midY = evaluateTroyTerrainY(sx, sz, width, depth);
  const tipX = input.x + proj.dirX * (lengthScale * 0.72);
  const tipZ = input.z + proj.dirZ * (lengthScale * 0.72);
  const tipY = evaluateTroyTerrainY(tipX, tipZ, width, depth);

  // Subtle lift over convex terrain bumps so the shadow never clips beneath sand undulations
  const avgEndY = (feetY + tipY) * 0.5;
  const convexLift = Math.max(0, avgEndY - midY) * 0.55;
  const y = midY + 0.0055 + convexLift;

  const [normalX, normalY, normalZ] = evaluateTroyTerrainNormal(sx, sz, width, depth);

  return {
    x: sx,
    y,
    z: sz,
    dirX: proj.dirX,
    dirZ: proj.dirZ,
    yaw,
    widthScale,
    lengthScale,
    opacity: style.opacity * bobSoften,
    normalX,
    normalY,
    normalZ,
  };
}
