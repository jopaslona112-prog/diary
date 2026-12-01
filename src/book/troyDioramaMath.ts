import { WINDOW_ROOM_BOUNDS } from './snowMath';

export interface ExtendedDeskMetrics {
  leftWallInnerX: number;
  deskLeftX: number;
  deskRightX: number;
  deskWidth: number;
  deskCenterX: number;
  deskBackZ: number;
  deskFrontZ: number;
  deskDepth: number;
  deskCenterZ: number;
  deskThickness: number;
}

export interface TroyDioramaPlacement {
  centerX: number;
  centerZ: number;
  width: number;
  depth: number;
  baseHeight: number;
  seaLevelY: number;
  horseLocalPos: { x: number; z: number; rotationY: number };
  gateLocalPos: { x: number; z: number };
  cameraPos: [number, number, number];
  cameraTarget: [number, number, number];
}

export type FactionId = 'troy' | 'achaean';

export interface MiniWarriorSpec {
  id: string;
  faction: FactionId;
  role: 'hero' | 'hoplite' | 'archer' | 'defender';
  x: number;
  z: number;
  /** Optional explicit Y override (for defenders perched atop Troy's battlements) */
  yOverride?: number;
  rotationY: number;
  posePhase: number;
  scale: number;
}

export interface ShipPlacementSpec {
  x: number;
  z: number;
  rotationY: number;
  scale: number;
}

const LEFT_RETURN_WALL_HALF_THICK = 0.12;

/**
 * Extended desk geometry stretching seamlessly from the existing right edge (+4.70)
 * all the way leftward flush against the left room wall (-7.28).
 */
export const EXTENDED_DESK_METRICS: ExtendedDeskMetrics = (() => {
  const leftWallInnerX = -WINDOW_ROOM_BOUNDS.roomHalfWidth + LEFT_RETURN_WALL_HALF_THICK;
  const deskRightX = WINDOW_ROOM_BOUNDS.deskWidth * 0.5;
  const deskLeftX = leftWallInnerX;
  const deskWidth = deskRightX - deskLeftX;
  const deskCenterX = (deskLeftX + deskRightX) * 0.5;
  const deskBackZ = WINDOW_ROOM_BOUNDS.deskBackZ;
  const deskDepth = WINDOW_ROOM_BOUNDS.deskDepth;
  const deskFrontZ = deskBackZ + deskDepth;
  const deskCenterZ = deskBackZ + deskDepth * 0.5;
  return {
    leftWallInnerX,
    deskLeftX,
    deskRightX,
    deskWidth,
    deskCenterX,
    deskBackZ,
    deskFrontZ,
    deskDepth,
    deskCenterZ,
    deskThickness: 0.14,
  };
})();

export interface DioramaSkyEnclosure {
  frameHalfW: number;
  frameHalfD: number;
  floorY: number;
  skyTopY: number;
  cloudBaseY: number;
  precipInsetX: number;
  precipInsetZ: number;
}

/**
 * Placement of the handcrafted Battle of Troy miniature diorama on the newly extended
 * left wing of the walnut desk — nestled cozily beside the left wall, cleanly separated
 * from the photo frame (x = -2.84) and gel pen (x = -2.78).
 */
export const TROY_DIORAMA_PLACEMENT: TroyDioramaPlacement = {
  centerX: -5.42,
  centerZ: 0.16,
  width: 2.96,
  depth: 2.58,
  baseHeight: 0.085,
  seaLevelY: 0.095,
  horseLocalPos: { x: -0.22, z: -0.14, rotationY: 0.34 },
  gateLocalPos: { x: -0.78, z: -0.22 },
  cameraPos: [-4.52, 2.04, 3.58],
  cameraTarget: [-5.42, 0.68, 0.12],
};

/**
 * Architectural sky boundary dimensions for the open-front museum diorama frame above Troy,
 * creating dedicated sky headroom for painted horizon backdrops, drifting clouds, and localized weather.
 */
export const DIORAMA_SKY_ENCLOSURE: DioramaSkyEnclosure = {
  frameHalfW: TROY_DIORAMA_PLACEMENT.width * 0.5 + 0.032,
  frameHalfD: TROY_DIORAMA_PLACEMENT.depth * 0.5 + 0.032,
  floorY: TROY_DIORAMA_PLACEMENT.baseHeight,
  skyTopY: 1.66,
  cloudBaseY: 1.34,
  precipInsetX: 0.16,
  precipInsetZ: 0.16,
};

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Evaluates the sculpted miniature terrain height (above desk y = 0) at local diorama
 * coordinates (localX, localZ) inside [-width/2, +width/2] x [-depth/2, +depth/2].
 *
 * Topography:
 * - Left / Back-Left (u < 0.38): Elevated Pergamon limestone hill supporting Troy's walls & temple
 * - Center (0.38 <= u <= 0.72): Gently rolling dusty Scamander plain for the Trojan Horse & battle
 * - Right / Front-Right (u > 0.72): Golden beach sloping softly into the shimmering Aegean cove
 */
export function evaluateTroyTerrainY(
  localX: number,
  localZ: number,
  width: number = TROY_DIORAMA_PLACEMENT.width,
  depth: number = TROY_DIORAMA_PLACEMENT.depth,
): number {
  const halfW = width * 0.5;
  const halfD = depth * 0.5;
  const u = clamp01((localX + halfW) / width); // 0 = left wall side (Troy), 1 = right side (Aegean beach)
  const v = clamp01((localZ + halfD) / depth); // 0 = back wall side, 1 = front edge

  const baseTop = TROY_DIORAMA_PLACEMENT.baseHeight;

  // Pergamon acropolis hillside rising smoothly on the left-back flank behind the walls
  const citadelSlope = 1 - smoothstep(0.14, 0.44, u + (v - 0.35) * 0.14);
  const acropolisCrown = (1 - smoothstep(0.0, 0.24, u)) * (1 - smoothstep(0.0, 0.72, v)) * 0.12;

  // Dusty battlefield plain slight organic undulation
  const plainRoll =
    (Math.sin(u * Math.PI * 3.4 + v * 2.2) * 0.014 +
      Math.cos(u * Math.PI * 5.8 - v * 3.4) * 0.008) *
    (1 - smoothstep(0.72, 0.94, u));

  // Right / Front-Right Aegean shoreline cove dipping below seaLevelY
  const coveFactor = smoothstep(0.68, 0.92, u + (v - 0.48) * 0.22);
  const seaDrop = -coveFactor * 0.055;

  const terrainH = 0.045 + citadelSlope * 0.155 + acropolisCrown + plainRoll + seaDrop;
  return baseTop + Math.max(-0.025, terrainH);
}

/**
 * Generates deterministic miniature Trojan & Achaean armies, wall defenders, and duelists
 * (Hector vs. Achilles) facing each other across the Scamander battlefield plain.
 */
export function generateBattlefieldUnits(): MiniWarriorSpec[] {
  const units: MiniWarriorSpec[] = [
    // === HERO DUELISTS (Center Frontline) ===
    {
      id: 'hero-hector',
      faction: 'troy',
      role: 'hero',
      x: -0.10,
      z: 0.44,
      rotationY: Math.PI * 0.44,
      posePhase: 0.2,
      scale: 1.18,
    },
    {
      id: 'hero-achilles',
      faction: 'achaean',
      role: 'hero',
      x: 0.24,
      z: 0.42,
      rotationY: -Math.PI * 0.56,
      posePhase: 1.4,
      scale: 1.20,
    },

    // === TROJAN FRONT LINE & GATE DEFENDERS (Crimson & Gold) ===
    { id: 'troy-1', faction: 'troy', role: 'hoplite', x: -0.44, z: 0.28, rotationY: 1.32, posePhase: 0.4, scale: 1.0 },
    { id: 'troy-2', faction: 'troy', role: 'hoplite', x: -0.34, z: 0.58, rotationY: 1.25, posePhase: 1.1, scale: 1.02 },
    { id: 'troy-3', faction: 'troy', role: 'hoplite', x: -0.20, z: 0.76, rotationY: 1.18, posePhase: 2.0, scale: 0.98 },
    { id: 'troy-4', faction: 'troy', role: 'hoplite', x: -0.52, z: 0.04, rotationY: 1.48, posePhase: 2.8, scale: 1.0 },
    { id: 'troy-5', faction: 'troy', role: 'hoplite', x: -0.46, z: -0.54, rotationY: 1.68, posePhase: 3.5, scale: 0.97 },
    { id: 'troy-6', faction: 'troy', role: 'hoplite', x: -0.26, z: -0.68, rotationY: 1.62, posePhase: 4.1, scale: 1.03 },
    { id: 'troy-7', faction: 'troy', role: 'hoplite', x: -0.58, z: 0.68, rotationY: 1.38, posePhase: 5.0, scale: 0.96 },
    { id: 'troy-8', faction: 'troy', role: 'hoplite', x: -0.02, z: 0.14, rotationY: 1.42, posePhase: 0.9, scale: 1.0 },

    // === TROJAN ARCHERS & WATCHMEN ON THE WALLS ===
    { id: 'troy-wall-1', faction: 'troy', role: 'defender', x: -0.84, z: -0.82, yOverride: 0.565, rotationY: 1.55, posePhase: 0.6, scale: 0.94 },
    { id: 'troy-wall-2', faction: 'troy', role: 'defender', x: -0.78, z: 0.42, yOverride: 0.515, rotationY: 1.45, posePhase: 1.9, scale: 0.94 },
    { id: 'troy-wall-3', faction: 'troy', role: 'defender', x: -0.75, z: 0.78, yOverride: 0.515, rotationY: 1.35, posePhase: 3.1, scale: 0.94 },

    // === ACHAEAN / GREEK PHALANX & BEACHHEAD ASSAULT (Royal Blue & Bronze) ===
    { id: 'ach-1', faction: 'achaean', role: 'hoplite', x: 0.22, z: 0.16, rotationY: -1.62, posePhase: 0.5, scale: 1.02 },
    { id: 'ach-2', faction: 'achaean', role: 'hoplite', x: 0.34, z: 0.68, rotationY: -1.78, posePhase: 1.7, scale: 1.0 },
    { id: 'ach-3', faction: 'achaean', role: 'hoplite', x: 0.46, z: 0.34, rotationY: -1.55, posePhase: 2.3, scale: 0.98 },
    { id: 'ach-4', faction: 'achaean', role: 'hoplite', x: 0.54, z: 0.04, rotationY: -1.48, posePhase: 3.0, scale: 1.03 },
    { id: 'ach-5', faction: 'achaean', role: 'hoplite', x: 0.36, z: -0.26, rotationY: -1.58, posePhase: 3.8, scale: 1.0 },
    { id: 'ach-6', faction: 'achaean', role: 'hoplite', x: 0.20, z: -0.62, rotationY: -1.45, posePhase: 4.5, scale: 0.97 },
    { id: 'ach-7', faction: 'achaean', role: 'hoplite', x: 0.50, z: -0.58, rotationY: -1.52, posePhase: 5.2, scale: 1.01 },
    { id: 'ach-8', faction: 'achaean', role: 'hoplite', x: 0.64, z: 0.56, rotationY: -1.72, posePhase: 0.8, scale: 0.99 },
    { id: 'ach-9', faction: 'achaean', role: 'hoplite', x: 0.74, z: -0.18, rotationY: -1.46, posePhase: 2.6, scale: 0.97 },
    { id: 'ach-10', faction: 'achaean', role: 'hoplite', x: 0.12, z: 0.84, rotationY: -1.85, posePhase: 4.9, scale: 1.0 },
  ];

  return units;
}

/**
 * Placement specs for the two miniature Achaean Greek galleys beached along the Aegean shoreline.
 */
export const ACHAEAN_SHIP_PLACEMENTS: ShipPlacementSpec[] = [
  { x: 1.02, z: -0.44, rotationY: -2.42, scale: 1.0 },
  { x: 1.08, z: 0.36, rotationY: -2.18, scale: 0.92 },
];
