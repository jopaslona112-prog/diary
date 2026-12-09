/**
 * Pure deterministic 3D cage flight, multi-perch & cage-floor navigation,
 * ground foraging with alternating walking steps, bowl feeding/drinking,
 * figure-8 aerodynamic wingbeat kinematics, and hanging-swing pendulum physics.
 *
 * All coordinates are expressed in cage-root local space (`WINDOW_BIRD_PLACEMENT`):
 * - Main lower wooden perch: y = 1.94 (dowel top, radius 0.020), z = -0.02
 * - Upper hanging wooden swing: pivot at (0, 2.94, -0.14), bar top at y = 2.416 (radius 0.016)
 * - Right antique-bronze seed cup inner rim: (0.321, 1.701, 0.087) (torus tube radius 0.009)
 * - Left antique-bronze water dish inner rim: (-0.309, 1.701, 0.099) (torus tube radius 0.009)
 * - Flat oiled-walnut cage tray floor: y = 1.484 (trayTopY - 0.036)
 */

import { WINDOW_BIRD_PLACEMENT } from './windowBirdMath';
import type { FootSurfaceMode } from './windowBirdSkeletonMath';

export type CagePerchSpotId =
  | 'main-perch-center'
  | 'main-perch-left'
  | 'main-perch-right'
  | 'swing-perch'
  | 'seed-bowl'
  | 'water-bowl'
  | 'tray-floor-left'
  | 'tray-floor-center'
  | 'tray-floor-right';

export type CageFlightPhase =
  | 'perched'
  | 'floor-walk'
  | 'takeoff-crouch'
  | 'airborne-flight'
  | 'landing-flare';

export interface CagePerchSpotSpec {
  readonly id: CagePerchSpotId;
  readonly kind: 'bar' | 'swing' | 'bowl' | 'floor';
  readonly bowlAction: 'eat' | 'drink' | 'forage' | null;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly facingYaw: number;
}

export const CAGE_SWING_PIVOT_Y = 2.94;
export const CAGE_SWING_PIVOT_Z = -0.14;
export const CAGE_SWING_ROPE_LEN = 0.54;
export const CAGE_SWING_BAR_Y = CAGE_SWING_PIVOT_Y - CAGE_SWING_ROPE_LEN; // 2.40
export const CAGE_TRAY_FLOOR_Y = 1.484; // Matches trayTopY (1.52) - 0.036 in windowBirdRig
export const CAGE_FLIGHT_SAFE_RADIUS = 0.37;
export const CAGE_FLIGHT_MIN_Y = CAGE_TRAY_FLOOR_Y;
export const CAGE_FLIGHT_MAX_Y = 2.58;
export const WINDOW_BIRD_ANCHOR_SCALE = 1.95;

/** Exact bird-local cylindrical contact radii (cage-space radius / birdAnchor.scale) */
export const BIRD_LOCAL_MAIN_PERCH_RADIUS = 0.02 / WINDOW_BIRD_ANCHOR_SCALE; // ~0.01026
export const BIRD_LOCAL_SWING_BAR_RADIUS = 0.016 / WINDOW_BIRD_ANCHOR_SCALE; // ~0.00821
export const BIRD_LOCAL_BOWL_RIM_RADIUS = 0.009 / WINDOW_BIRD_ANCHOR_SCALE; // ~0.00462

const MAIN_PERCH_TOP_Y = WINDOW_BIRD_PLACEMENT.perchLocalY + 0.02; // 1.94

export const CAGE_PERCH_SPOTS: Record<CagePerchSpotId, CagePerchSpotSpec> = {
  'main-perch-center': {
    id: 'main-perch-center',
    kind: 'bar',
    bowlAction: null,
    x: 0.0,
    y: MAIN_PERCH_TOP_Y,
    z: -0.02,
    facingYaw: 0.16,
  },
  'main-perch-left': {
    id: 'main-perch-left',
    kind: 'bar',
    bowlAction: null,
    x: -0.22,
    y: MAIN_PERCH_TOP_Y,
    z: -0.02,
    facingYaw: 0.36,
  },
  'main-perch-right': {
    id: 'main-perch-right',
    kind: 'bar',
    bowlAction: null,
    x: 0.22,
    y: MAIN_PERCH_TOP_Y,
    z: -0.02,
    facingYaw: -0.24,
  },
  'swing-perch': {
    id: 'swing-perch',
    kind: 'swing',
    bowlAction: null,
    x: 0.0,
    y: CAGE_SWING_BAR_Y + 0.016,
    z: CAGE_SWING_PIVOT_Z,
    facingYaw: 0.08,
  },
  'seed-bowl': {
    id: 'seed-bowl',
    kind: 'bowl',
    bowlAction: 'eat',
    x: 0.321,
    y: 1.701,
    z: 0.087,
    facingYaw: 1.32, // Faces +X right into the golden seed mound
  },
  'water-bowl': {
    id: 'water-bowl',
    kind: 'bowl',
    bowlAction: 'drink',
    x: -0.309,
    y: 1.701,
    z: 0.099,
    facingYaw: -1.32, // Faces -X right into the fresh water dish
  },
  'tray-floor-left': {
    id: 'tray-floor-left',
    kind: 'floor',
    bowlAction: 'forage',
    x: -0.17,
    y: CAGE_TRAY_FLOOR_Y,
    z: 0.18,
    facingYaw: 0.52,
  },
  'tray-floor-center': {
    id: 'tray-floor-center',
    kind: 'floor',
    bowlAction: 'forage',
    x: 0.02,
    y: CAGE_TRAY_FLOOR_Y,
    z: 0.21,
    facingYaw: 0.12,
  },
  'tray-floor-right': {
    id: 'tray-floor-right',
    kind: 'floor',
    bowlAction: 'forage',
    x: 0.18,
    y: CAGE_TRAY_FLOOR_Y,
    z: 0.16,
    facingYaw: -0.46,
  },
};

export interface CageFlightState {
  phase: CageFlightPhase;
  currentSpot: CagePerchSpotId;
  targetSpot: CagePerchSpotId;
  phaseElapsed: number;
  phaseDuration: number;
  /** Time remaining until next autonomous flight or floor walk */
  nextFlightTimer: number;
  /** Seconds spent perched/standing at current spot (drives eating/drinking/foraging cycles) */
  perchDwellTime: number;
  /** Quadratic Bézier flight / linear floor-walk control points in cage-root local space */
  startPos: [number, number, number];
  ctrlPos: [number, number, number];
  endPos: [number, number, number];
  flightHeadingYaw: number;
  startYaw: number;
  /** Hanging wooden swing damped pendulum state (radians & rad/s around X axis) */
  swingAngle: number;
  swingVel: number;
  /** Continuous wingbeat phase during flight & landing flare */
  wingbeatPhase: number;
  /** Smooth 0..1 ground foot-flattening blend (0 = grasping dowel/rim, 1 = flat tray floor) */
  flatFootBlend: number;
  /** Total completed cage flights / walks */
  flightCount: number;
  rng: number;
}

export interface CageFlightPose {
  readonly phase: CageFlightPhase;
  readonly spotId: CagePerchSpotId;
  /** Bird anchor position in cage-root local space */
  readonly anchorX: number;
  readonly anchorY: number;
  readonly anchorZ: number;
  /** Bird root facing yaw (radians around +Y) */
  readonly facingYaw: number;
  /** 0 = planted on perch/floor, 1 = airborne (legs tucked beneath belly) */
  readonly airborneBlend: number;
  /** 0 = toes wrap round wooden dowel/rim, 1 = toes splay horizontally flat on cage floor! */
  readonly flatFootBlend: number;
  /** Alternating left/right foot step lift (bird-local meters) while walking on the tray floor */
  readonly leftStepLiftY: number;
  readonly rightStepLiftY: number;
  readonly leftStepOffsetZ: number;
  readonly rightStepOffsetZ: number;
  /** 0 = folded wings hugging flanks, 1 = wide unfolded flapping wings */
  readonly wingUnfold: number;
  /** Wing stroke elevation angle in radians (-downstroke .. +upstroke) */
  readonly wingFlapAngle: number;
  /** Figure-8 forward/backward wing sweep yaw (radians, + forward on power downstroke) */
  readonly wingSweep: number;
  /** Aerodynamic wing twist/pronation (radians, + leading edge down on downstroke, - up on upstroke) */
  readonly wingPronation: number;
  /** Elbow/forearm dynamic lag bend during upstroke recovery (0..1) */
  readonly wingElbowFold: number;
  /** Primary flight feather fan spread (0..1) */
  readonly wingPrimaryFan: number;
  /** Additional body pitch/roll from flight aerodynamics, takeoff crouch, or bowl pecking */
  readonly flightBodyPitch: number;
  readonly flightBodyRoll: number;
  readonly flightPelvisY: number;
  /** Tail steering spread & pitch lift during flight/landing */
  readonly tailSpread: number;
  readonly flightTailPitch: number;
  /** Natural eating/drinking/foraging head/neck/beak/jaw offsets */
  readonly bowlNeckPitch: number;
  readonly bowlHeadPitch: number;
  readonly bowlBeakOpen: number;
  readonly bowlJawGrind: number;
  /** Current hanging swing pendulum angle (radians around X axis) */
  readonly swingAngle: number;
  /** Current cage surface contact mode for exact ankle/toe adaptation */
  readonly surfaceMode: FootSurfaceMode;
  /** Exact bird-local cylinder/rim radius of the contacted perch/swing/bowl (0 for flat floor or airborne) */
  readonly surfaceRadiusLocal: number;
  /** Grip wrap tightness multiplier (0 = flat floor splay, 1 = standard perch, 1.24..1.38 = swing/rim/sleep lock) */
  readonly surfaceGripTightness: number;
  /** Counter-balance ankle pitch when standing on the swaying hanging swing (radians) */
  readonly swingBalancePitch: number;
  /** Subtle wing micro-flutter stabilization when the hanging swing rocks briskly (0..0.3) */
  readonly swingBalanceWingFlutter: number;
  /** Grounded floor contact shadow opacity weight on the oiled-walnut tray (0..1) */
  readonly floorContactShadow: number;
  readonly isAirborne: boolean;
}

function nextFlightRand(s: CageFlightState): number {
  s.rng = (Math.imul(s.rng, 1664525) + 1013904223) >>> 0;
  return s.rng / 4294967296;
}

function randRange(s: CageFlightState, min: number, max: number): number {
  return min + (max - min) * nextFlightRand(s);
}

function smooth01(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = b - a;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function clampInsideCageFlightVolume(x: number, y: number, z: number): [number, number, number] {
  const r = Math.hypot(x, z);
  let cx = x;
  let cz = z;
  if (r > CAGE_FLIGHT_SAFE_RADIUS) {
    const k = CAGE_FLIGHT_SAFE_RADIUS / r;
    cx *= k;
    cz *= k;
  }
  const cy = Math.max(CAGE_FLIGHT_MIN_Y, Math.min(CAGE_FLIGHT_MAX_Y, y));
  return [cx, cy, cz];
}

function computeSwingAnchoredPos(swingAngle: number): [number, number, number] {
  const spot = CAGE_PERCH_SPOTS['swing-perch'];
  const armLen = CAGE_SWING_PIVOT_Y - spot.y; // ~0.524
  return [
    spot.x,
    CAGE_SWING_PIVOT_Y - Math.cos(swingAngle) * armLen,
    CAGE_SWING_PIVOT_Z + Math.sin(swingAngle) * armLen,
  ];
}

export function isFloorSpot(spotId: CagePerchSpotId): boolean {
  return CAGE_PERCH_SPOTS[spotId].kind === 'floor';
}

export function getSpotFootSurfaceMode(spotId: CagePerchSpotId): FootSurfaceMode {
  const kind = CAGE_PERCH_SPOTS[spotId].kind;
  if (kind === 'floor') return 'floor';
  if (kind === 'swing') return 'swing';
  if (kind === 'bowl') return 'bowl-rim';
  return 'perch';
}

function getSpotGripTightness(spotId: CagePerchSpotId): number {
  const kind = CAGE_PERCH_SPOTS[spotId].kind;
  if (kind === 'floor') return 0;
  if (kind === 'swing') return 1.24;
  if (kind === 'bowl') return 1.3;
  return 1.0;
}

export function getSpotSurfaceRadiusLocal(spotId: CagePerchSpotId): number {
  const kind = CAGE_PERCH_SPOTS[spotId].kind;
  if (kind === 'floor') return 0;
  if (kind === 'swing') return BIRD_LOCAL_SWING_BAR_RADIUS;
  if (kind === 'bowl') return BIRD_LOCAL_BOWL_RIM_RADIUS;
  return BIRD_LOCAL_MAIN_PERCH_RADIUS;
}

export function createCageFlightState(seed = 20261105): CageFlightState {
  const startSpot = CAGE_PERCH_SPOTS['main-perch-center'];
  return {
    phase: 'perched',
    currentSpot: 'main-perch-center',
    targetSpot: 'main-perch-center',
    phaseElapsed: 0,
    phaseDuration: 0,
    nextFlightTimer: 5.5,
    perchDwellTime: 0,
    startPos: [startSpot.x, startSpot.y, startSpot.z],
    ctrlPos: [startSpot.x, startSpot.y + 0.2, startSpot.z],
    endPos: [startSpot.x, startSpot.y, startSpot.z],
    flightHeadingYaw: startSpot.facingYaw,
    startYaw: startSpot.facingYaw,
    swingAngle: 0,
    swingVel: 0,
    wingbeatPhase: 0,
    flatFootBlend: 0,
    flightCount: 0,
    rng: seed >>> 0 || 1,
  };
}

/**
 * Gives the hanging wooden swing a gentle physical push (e.g. when user clicks the swing while bird sits on it).
 */
export function nudgeCageSwing(state: CageFlightState, impulse = 1.15, reducedMotion = false): void {
  if (reducedMotion) return;
  state.swingVel = Math.max(-2.4, Math.min(2.4, state.swingVel + impulse));
}

/**
 * Commands the bird to move to `targetSpot`:
 * - Floor -> Floor: walks/scampers smoothly across the walnut tray floor with alternating flat-footed steps!
 * - Any other pair: takes off and flies smoothly along a curved 3D Bézier trajectory inside the cage dome.
 */
export function commandBirdFlightTo(
  state: CageFlightState,
  targetSpot: CagePerchSpotId,
  covered = false,
  reducedMotion = false,
): boolean {
  if (covered) return false;
  if (state.phase === 'perched' && state.currentSpot === targetSpot) {
    return false;
  }

  const dest = CAGE_PERCH_SPOTS[targetSpot];
  if (reducedMotion) {
    state.phase = 'perched';
    state.currentSpot = targetSpot;
    state.targetSpot = targetSpot;
    state.phaseElapsed = 0;
    state.phaseDuration = 0;
    state.perchDwellTime = 0;
    state.startPos = [dest.x, dest.y, dest.z];
    state.endPos = [dest.x, dest.y, dest.z];
    state.flightHeadingYaw = dest.facingYaw;
    state.startYaw = dest.facingYaw;
    state.flatFootBlend = dest.kind === 'floor' ? 1 : 0;
    return true;
  }

  const curPose = evaluateCageFlightPose(state, false, false);
  const startPos: [number, number, number] = [curPose.anchorX, curPose.anchorY, curPose.anchorZ];
  const endPos: [number, number, number] =
    targetSpot === 'swing-perch'
      ? computeSwingAnchoredPos(state.swingAngle)
      : [dest.x, dest.y, dest.z];

  const dx = endPos[0] - startPos[0];
  const dz = endPos[2] - startPos[2];
  const dist = Math.hypot(dx, endPos[1] - startPos[1], dz);
  const headingYaw = Math.hypot(dx, dz) > 0.025 ? Math.atan2(dx, dz) : dest.facingYaw;

  state.targetSpot = targetSpot;
  state.startPos = startPos;
  state.endPos = endPos;
  state.startYaw = curPose.facingYaw;
  state.flightHeadingYaw = headingYaw;
  state.phaseElapsed = 0;

  // Floor -> Floor transitions use charming alternating flat-footed walking steps!
  if (
    state.phase === 'perched' &&
    isFloorSpot(state.currentSpot) &&
    isFloorSpot(targetSpot)
  ) {
    state.ctrlPos = [(startPos[0] + endPos[0]) * 0.5, CAGE_TRAY_FLOOR_Y, (startPos[2] + endPos[2]) * 0.5];
    state.phase = 'floor-walk';
    state.phaseDuration = Math.max(0.55, Math.min(1.15, 0.35 + dist * 2.1));
    return true;
  }

  // Curved control point lifted above the midpoint and pulled gently inward from the bars
  const midX = (startPos[0] + endPos[0]) * 0.42;
  const midZ = (startPos[2] + endPos[2]) * 0.42;
  const descending = endPos[1] < startPos[1] - 0.06;
  const arcLift = descending
    ? Math.min(0.14, 0.06 + dist * 0.16)
    : Math.min(0.28, 0.12 + dist * 0.3);
  const peakY = Math.max(startPos[1], endPos[1]) + arcLift;
  state.ctrlPos = clampInsideCageFlightVolume(midX, peakY, midZ);

  if (state.phase === 'perched' || state.phase === 'floor-walk') {
    state.phase = 'takeoff-crouch';
    state.phaseDuration = 0.2;
  } else {
    state.phase = 'airborne-flight';
    state.phaseDuration = Math.max(0.48, Math.min(0.86, 0.42 + dist * 0.68));
  }
  return true;
}

/**
 * Picks a scenic varied destination spot (including upper swing, perches, bowls, and flat tray floor!)
 * different from the bird's current spot and immediately commands a 3D flight or floor walk there.
 */
export function triggerScenicCageFlight(
  state: CageFlightState,
  covered = false,
  reducedMotion = false,
): CagePerchSpotId | null {
  if (covered) return null;
  const current = state.phase === 'perched' ? state.currentSpot : state.targetSpot;
  const candidates: CagePerchSpotId[] = [];
  if (current !== 'swing-perch') {
    candidates.push('swing-perch', 'swing-perch');
  }
  if (current !== 'main-perch-left') candidates.push('main-perch-left');
  if (current !== 'main-perch-right') candidates.push('main-perch-right');
  if (current !== 'main-perch-center') candidates.push('main-perch-center');
  if (current !== 'seed-bowl') candidates.push('seed-bowl');
  if (current !== 'water-bowl') candidates.push('water-bowl');
  // Include flat cage floor foraging spots so the bird naturally hops down & walks on flat feet!
  if (current !== 'tray-floor-center') candidates.push('tray-floor-center');
  if (current !== 'tray-floor-left') candidates.push('tray-floor-left');
  if (current !== 'tray-floor-right') candidates.push('tray-floor-right');

  const pick = candidates[Math.floor(nextFlightRand(state) * candidates.length)] ?? 'swing-perch';
  commandBirdFlightTo(state, pick, covered, reducedMotion);
  return pick;
}

/**
 * Advances cage flight state machine, floor walking, autonomous multi-perch wander scheduler,
 * flat-foot surface blend, and damped hanging-swing pendulum physics.
 */
export function stepCageFlightState(
  state: CageFlightState,
  dt: number,
  reducedMotion: boolean,
  covered: boolean,
  pettingActive: boolean,
): void {
  if (!Number.isFinite(dt) || dt <= 0) return;
  const safeDt = Math.min(dt, 0.12);

  // Damped physical pendulum for the hanging wooden swing
  if (reducedMotion) {
    state.swingAngle = 0;
    state.swingVel = 0;
  } else {
    const accel = -18.2 * Math.sin(state.swingAngle) - 1.85 * state.swingVel;
    state.swingVel += accel * safeDt;
    state.swingAngle = Math.max(-0.42, Math.min(0.42, state.swingAngle + state.swingVel * safeDt));
  }

  if (covered) {
    state.phase = 'perched';
    state.currentSpot = 'main-perch-center';
    state.targetSpot = 'main-perch-center';
    state.phaseElapsed = 0;
    state.perchDwellTime = 0;
    state.flatFootBlend = 0;
    state.nextFlightTimer = 4.5;
    return;
  }

  // Smoothly drive flatFootBlend toward current or target surface kind
  const wantFlat =
    state.phase === 'perched'
      ? isFloorSpot(state.currentSpot)
        ? 1
        : 0
      : state.phase === 'floor-walk'
        ? 1
        : isFloorSpot(state.targetSpot)
          ? 1
          : 0;
  if (reducedMotion) {
    state.flatFootBlend = wantFlat;
    state.phase = 'perched';
    state.phaseElapsed = 0;
    return;
  }
  state.flatFootBlend += (wantFlat - state.flatFootBlend) * (1 - Math.exp(-12 * safeDt));

  if (state.phase === 'perched') {
    state.perchDwellTime += safeDt;
    if (state.currentSpot === 'swing-perch') {
      state.swingVel += Math.sin(state.perchDwellTime * 1.4) * 0.03 * safeDt;
    }

    if (pettingActive) {
      state.nextFlightTimer = Math.max(state.nextFlightTimer, 2.5);
      return;
    }

    state.nextFlightTimer -= safeDt;
    if (state.nextFlightTimer <= 0) {
      triggerScenicCageFlight(state, false, false);
    }
    return;
  }

  state.phaseElapsed += safeDt;

  if (state.phase === 'floor-walk') {
    if (state.phaseElapsed >= state.phaseDuration) {
      state.phase = 'perched';
      state.currentSpot = state.targetSpot;
      state.phaseElapsed = 0;
      state.phaseDuration = 0;
      state.perchDwellTime = 0;
      state.flightCount += 1;
      state.nextFlightTimer = randRange(state, 4.8, 8.2);
    }
    return;
  }

  if (state.phase === 'takeoff-crouch') {
    if (state.phaseElapsed >= state.phaseDuration) {
      if (state.currentSpot === 'swing-perch') {
        state.swingVel -= 1.05;
      }
      const dist = Math.hypot(
        state.endPos[0] - state.startPos[0],
        state.endPos[1] - state.startPos[1],
        state.endPos[2] - state.startPos[2],
      );
      state.phase = 'airborne-flight';
      state.phaseElapsed = 0;
      state.phaseDuration = Math.max(0.56, Math.min(0.92, 0.48 + dist * 0.64));
      state.wingbeatPhase = 0;
    }
    return;
  }

  if (state.phase === 'airborne-flight') {
    state.wingbeatPhase += safeDt * Math.PI * 2 * 12.5;
    if (state.targetSpot === 'swing-perch') {
      state.endPos = computeSwingAnchoredPos(state.swingAngle);
    }
    if (state.phaseElapsed >= state.phaseDuration) {
      state.phase = 'landing-flare';
      state.phaseElapsed = 0;
      state.phaseDuration = 0.24;
    }
    return;
  }

  if (state.phase === 'landing-flare') {
    state.wingbeatPhase += safeDt * Math.PI * 2 * 9.5;
    if (state.targetSpot === 'swing-perch') {
      state.endPos = computeSwingAnchoredPos(state.swingAngle);
    }
    if (state.phaseElapsed >= state.phaseDuration) {
      state.phase = 'perched';
      state.currentSpot = state.targetSpot;
      state.phaseElapsed = 0;
      state.phaseDuration = 0;
      state.perchDwellTime = 0;
      state.flightCount += 1;
      state.flatFootBlend = isFloorSpot(state.currentSpot) ? 1 : 0;

      if (state.currentSpot === 'swing-perch') {
        state.swingVel += 1.35;
      }

      const spotKind = CAGE_PERCH_SPOTS[state.currentSpot].kind;
      state.nextFlightTimer =
        spotKind === 'bowl' || spotKind === 'floor'
          ? randRange(state, 4.5, 7.2)
          : randRange(state, 6.5, 11.5);
    }
  }
}

/**
 * Evaluates the instantaneous 3D cage anchor position, facing yaw, figure-8 wingbeat kinematics,
 * flat-vs-perch toe blend, alternating floor walking steps, bowl eating/drinking/foraging pose,
 * and swing pendulum angle.
 */
export function evaluateCageFlightPose(
  state: CageFlightState,
  reducedMotion: boolean,
  covered: boolean,
): CageFlightPose {
  if (covered) {
    const center = CAGE_PERCH_SPOTS['main-perch-center'];
    return {
      phase: 'perched',
      spotId: 'main-perch-center',
      anchorX: center.x,
      anchorY: center.y,
      anchorZ: center.z,
      facingYaw: center.facingYaw,
      airborneBlend: 0,
      flatFootBlend: 0,
      leftStepLiftY: 0,
      rightStepLiftY: 0,
      leftStepOffsetZ: 0,
      rightStepOffsetZ: 0,
      wingUnfold: 0,
      wingFlapAngle: 0,
      wingSweep: 0,
      wingPronation: 0,
      wingElbowFold: 0,
      wingPrimaryFan: 0,
      flightBodyPitch: 0,
      flightBodyRoll: 0,
      flightPelvisY: 0,
      tailSpread: 0,
      flightTailPitch: 0,
      bowlNeckPitch: 0,
      bowlHeadPitch: 0,
      bowlBeakOpen: 0,
      bowlJawGrind: 0,
      swingAngle: 0,
      surfaceMode: 'perch',
      surfaceRadiusLocal: BIRD_LOCAL_MAIN_PERCH_RADIUS,
      surfaceGripTightness: 1.38,
      swingBalancePitch: 0,
      swingBalanceWingFlutter: 0,
      floorContactShadow: 0,
      isAirborne: false,
    };
  }

  const curSpot = CAGE_PERCH_SPOTS[state.currentSpot];

  if (state.phase === 'perched' || reducedMotion) {
    const pos: [number, number, number] =
      state.currentSpot === 'swing-perch'
        ? computeSwingAnchoredPos(state.swingAngle)
        : [curSpot.x, curSpot.y, curSpot.z];

    let bowlNeckPitch = 0;
    let bowlHeadPitch = 0;
    let bowlBeakOpen = 0;
    let bowlJawGrind = 0;
    let flightBodyPitch = 0;
    let flightPelvisY = 0;

    if (!reducedMotion && curSpot.bowlAction === 'eat') {
      // Rhythmic double-peck into seed cup, pause to hull seed with side-to-side lower mandible motion
      const cycle = state.perchDwellTime % 2.4;
      if (cycle < 1.1) {
        const peckWave = Math.pow(Math.max(0, Math.sin((cycle / 1.1) * Math.PI * 2)), 1.6);
        flightBodyPitch = 0.2 + peckWave * 0.24;
        flightPelvisY = -0.004 - peckWave * 0.005;
        bowlNeckPitch = 0.16 + peckWave * 0.24;
        bowlHeadPitch = 0.12 + peckWave * 0.26;
        bowlBeakOpen = peckWave * 0.18;
      } else {
        const chew = Math.abs(Math.sin((cycle - 1.1) * 14));
        flightBodyPitch = 0.07;
        bowlBeakOpen = chew * 0.11;
        bowlJawGrind = Math.sin((cycle - 1.1) * 18) * 0.07;
      }
    } else if (!reducedMotion && curSpot.bowlAction === 'drink') {
      const cycle = state.perchDwellTime % 3.0;
      if (cycle < 1.0) {
        const dip = Math.sin((cycle / 1.0) * Math.PI);
        flightBodyPitch = dip * 0.36;
        flightPelvisY = -dip * 0.007;
        bowlNeckPitch = dip * 0.34;
        bowlHeadPitch = dip * 0.3;
        bowlBeakOpen = dip * 0.11;
      } else if (cycle < 2.2) {
        const swallow = Math.sin(((cycle - 1.0) / 1.2) * Math.PI);
        flightBodyPitch = -swallow * 0.1;
        bowlNeckPitch = -swallow * 0.24;
        bowlHeadPitch = -swallow * 0.32;
        bowlBeakOpen = Math.abs(Math.sin(cycle * 10)) * 0.08 * swallow;
      }
    } else if (!reducedMotion && curSpot.bowlAction === 'forage') {
      // Standing flat-footed on the walnut tray floor: look curiously, then peck at scattered millet seeds!
      const cycle = state.perchDwellTime % 3.2;
      if (cycle > 1.0 && cycle < 2.2) {
        const peckWave = Math.pow(Math.max(0, Math.sin(((cycle - 1.0) / 1.2) * Math.PI * 2)), 1.5);
        flightBodyPitch = 0.24 + peckWave * 0.28;
        flightPelvisY = -0.005 - peckWave * 0.005;
        bowlNeckPitch = 0.2 + peckWave * 0.22;
        bowlHeadPitch = 0.18 + peckWave * 0.24;
        bowlBeakOpen = peckWave * 0.16;
      } else if (cycle >= 2.2) {
        bowlBeakOpen = Math.abs(Math.sin(cycle * 15)) * 0.08;
        bowlJawGrind = Math.sin(cycle * 19) * 0.05;
      }
    } else if (!reducedMotion && state.currentSpot === 'swing-perch') {
      flightBodyPitch = -state.swingAngle * 0.42;
    }

    const isSwing = state.currentSpot === 'swing-perch';
    const swingBalancePitch =
      !reducedMotion && isSwing ? -state.swingAngle * 0.48 - state.swingVel * 0.08 : 0;
    const swingBalanceWingFlutter =
      !reducedMotion && isSwing
        ? Math.min(0.28, Math.abs(state.swingVel) * 0.14 + Math.abs(state.swingAngle) * 0.22)
        : 0;

    return {
      phase: 'perched',
      spotId: state.currentSpot,
      anchorX: pos[0],
      anchorY: pos[1],
      anchorZ: pos[2],
      facingYaw: curSpot.facingYaw,
      airborneBlend: 0,
      flatFootBlend: curSpot.kind === 'floor' ? 1 : 0,
      leftStepLiftY: 0,
      rightStepLiftY: 0,
      leftStepOffsetZ: 0,
      rightStepOffsetZ: 0,
      wingUnfold: 0,
      wingFlapAngle: 0,
      wingSweep: 0,
      wingPronation: 0,
      wingElbowFold: 0,
      wingPrimaryFan: 0,
      flightBodyPitch,
      flightBodyRoll: 0,
      flightPelvisY,
      tailSpread: 0,
      flightTailPitch: isSwing ? state.swingAngle * 0.65 : 0,
      bowlNeckPitch,
      bowlHeadPitch,
      bowlBeakOpen,
      bowlJawGrind,
      swingAngle: state.swingAngle,
      surfaceMode: getSpotFootSurfaceMode(state.currentSpot),
      surfaceRadiusLocal: getSpotSurfaceRadiusLocal(state.currentSpot),
      surfaceGripTightness: getSpotGripTightness(state.currentSpot),
      swingBalancePitch,
      swingBalanceWingFlutter,
      floorContactShadow: curSpot.kind === 'floor' ? 1 : 0,
      isAirborne: false,
    };
  }

  const u = Math.max(0, Math.min(1, state.phaseElapsed / Math.max(0.01, state.phaseDuration)));

  if (state.phase === 'floor-walk') {
    const ease = smooth01(u);
    const dest = CAGE_PERCH_SPOTS[state.targetSpot];
    const ax = state.startPos[0] + (state.endPos[0] - state.startPos[0]) * ease;
    const az = state.startPos[2] + (state.endPos[2] - state.startPos[2]) * ease;
    const stepCycles = 3.0;
    const stride = u * Math.PI * 2 * stepCycles;
    const stepEnv = Math.sin(u * Math.PI);
    const leftLift = Math.max(0, Math.sin(stride)) * 0.011 * stepEnv;
    const rightLift = Math.max(0, -Math.sin(stride)) * 0.011 * stepEnv;
    const leftOffZ = -Math.cos(stride) * 0.01 * stepEnv;
    const rightOffZ = Math.cos(stride) * 0.01 * stepEnv;
    const walkBobY = Math.abs(Math.sin(stride)) * 0.0035 * stepEnv;
    const walkWaddleRoll = Math.sin(stride) * 0.075 * stepEnv;
    const yawNow =
      u < 0.72
        ? lerpAngle(state.startYaw, state.flightHeadingYaw, smooth01(u / 0.35))
        : lerpAngle(state.flightHeadingYaw, dest.facingYaw, smooth01((u - 0.72) / 0.28));

    return {
      phase: 'floor-walk',
      spotId: state.targetSpot,
      anchorX: ax,
      anchorY: CAGE_TRAY_FLOOR_Y,
      anchorZ: az,
      facingYaw: yawNow,
      airborneBlend: 0,
      flatFootBlend: 1,
      leftStepLiftY: leftLift,
      rightStepLiftY: rightLift,
      leftStepOffsetZ: leftOffZ,
      rightStepOffsetZ: rightOffZ,
      wingUnfold: 0,
      wingFlapAngle: 0,
      wingSweep: 0,
      wingPronation: 0,
      wingElbowFold: 0,
      wingPrimaryFan: 0,
      flightBodyPitch: 0.08 * stepEnv,
      flightBodyRoll: walkWaddleRoll,
      flightPelvisY: walkBobY,
      tailSpread: 0.08 * stepEnv,
      flightTailPitch: -0.06 * stepEnv,
      bowlNeckPitch: 0.06 * stepEnv,
      bowlHeadPitch: -0.04 * stepEnv,
      bowlBeakOpen: 0,
      bowlJawGrind: 0,
      swingAngle: state.swingAngle,
      surfaceMode: 'floor',
      surfaceRadiusLocal: 0,
      surfaceGripTightness: 0,
      swingBalancePitch: 0,
      swingBalanceWingFlutter: 0,
      floorContactShadow: 1,
      isAirborne: false,
    };
  }

  if (state.phase === 'takeoff-crouch') {
    const ease = smooth01(u);
    const pos: [number, number, number] =
      state.currentSpot === 'swing-perch'
        ? computeSwingAnchoredPos(state.swingAngle)
        : [state.startPos[0], state.startPos[1], state.startPos[2]];

    return {
      phase: 'takeoff-crouch',
      spotId: state.currentSpot,
      anchorX: pos[0],
      anchorY: pos[1],
      anchorZ: pos[2],
      facingYaw: lerpAngle(state.startYaw, state.flightHeadingYaw, ease * 0.65),
      airborneBlend: 0,
      flatFootBlend: isFloorSpot(state.currentSpot) ? 1 : 0,
      leftStepLiftY: 0,
      rightStepLiftY: 0,
      leftStepOffsetZ: 0,
      rightStepOffsetZ: 0,
      wingUnfold: ease * 0.46,
      wingFlapAngle: ease * 0.52,
      wingSweep: -ease * 0.12,
      wingPronation: -ease * 0.14,
      wingElbowFold: (1 - ease) * 0.35,
      wingPrimaryFan: ease * 0.58,
      flightBodyPitch: ease * 0.3,
      flightBodyRoll: 0,
      flightPelvisY: -ease * 0.012,
      tailSpread: ease * 0.42,
      flightTailPitch: -ease * 0.16,
      bowlNeckPitch: 0,
      bowlHeadPitch: 0,
      bowlBeakOpen: 0,
      bowlJawGrind: 0,
      swingAngle: state.swingAngle,
      surfaceMode: getSpotFootSurfaceMode(state.currentSpot),
      surfaceRadiusLocal: getSpotSurfaceRadiusLocal(state.currentSpot),
      surfaceGripTightness: getSpotGripTightness(state.currentSpot) * (1 - ease * 0.25),
      swingBalancePitch: state.currentSpot === 'swing-perch' ? -state.swingAngle * 0.4 : 0,
      swingBalanceWingFlutter: 0,
      floorContactShadow: isFloorSpot(state.currentSpot) ? 1 - ease * 0.15 : 0,
      isAirborne: false,
    };
  }

  if (state.phase === 'airborne-flight') {
    const omt = 1 - u;
    const rawX =
      omt * omt * state.startPos[0] +
      2 * omt * u * state.ctrlPos[0] +
      u * u * state.endPos[0];
    const rawY =
      omt * omt * state.startPos[1] +
      2 * omt * u * state.ctrlPos[1] +
      u * u * state.endPos[1];
    const rawZ =
      omt * omt * state.startPos[2] +
      2 * omt * u * state.ctrlPos[2] +
      u * u * state.endPos[2];
    const [ax, ay, az] = clampInsideCageFlightVolume(rawX, rawY, rawZ);

    const tx = 2 * omt * (state.ctrlPos[0] - state.startPos[0]) + 2 * u * (state.endPos[0] - state.ctrlPos[0]);
    const ty = 2 * omt * (state.ctrlPos[1] - state.startPos[1]) + 2 * u * (state.endPos[1] - state.ctrlPos[1]);
    const tz = 2 * omt * (state.ctrlPos[2] - state.startPos[2]) + 2 * u * (state.endPos[2] - state.ctrlPos[2]);
    const horizSpeed = Math.hypot(tx, tz);
    const tangentYaw = horizSpeed > 0.02 ? Math.atan2(tx, tz) : state.flightHeadingYaw;

    // Authentic 3-phase avian figure-8 wingbeat:
    // - Power downstroke (c < 0): wings sweep FORWARD (+wingSweep), pronate leading edge DOWN (+wingPronation), wide primaries
    // - Feathered recovery upstroke (c > 0): elbow tucks, wings sweep slightly BACK, supinate leading edge UP (-wingPronation)
    const s = Math.sin(state.wingbeatPhase);
    const c = Math.cos(state.wingbeatPhase);
    const flapAngle = s * 0.94 + Math.sin(state.wingbeatPhase * 2) * 0.14;
    const upstrokeFactor = Math.max(0, c);
    const downstrokeFactor = Math.max(0, -c);
    const wingElbowFold = upstrokeFactor * 0.44;
    const wingSweep = downstrokeFactor * 0.28 - upstrokeFactor * 0.2;
    const wingPronation = downstrokeFactor * 0.34 - upstrokeFactor * 0.28;
    const beatLift = -s * 0.012;

    const climbPitch = Math.max(-0.26, Math.min(0.26, -ty * 0.32));
    const bankRoll = Math.max(-0.26, Math.min(0.26, (state.endPos[0] - state.startPos[0]) * 0.35));

    return {
      phase: 'airborne-flight',
      spotId: state.targetSpot,
      anchorX: ax,
      anchorY: ay + beatLift,
      anchorZ: az,
      facingYaw: lerpAngle(state.flightHeadingYaw, tangentYaw, 0.72),
      airborneBlend: 1,
      flatFootBlend: state.flatFootBlend,
      leftStepLiftY: 0,
      rightStepLiftY: 0,
      leftStepOffsetZ: 0,
      rightStepOffsetZ: 0,
      wingUnfold: 1,
      wingFlapAngle: flapAngle,
      wingSweep,
      wingPronation,
      wingElbowFold,
      wingPrimaryFan: 0.96 - upstrokeFactor * 0.26,
      flightBodyPitch: 0.4 + climbPitch,
      flightBodyRoll: bankRoll * Math.sin(u * Math.PI),
      flightPelvisY: 0,
      tailSpread: 0.88,
      flightTailPitch: -0.22 - climbPitch * 0.4,
      bowlNeckPitch: 0,
      bowlHeadPitch: 0,
      bowlBeakOpen: 0,
      bowlJawGrind: 0,
      swingAngle: state.swingAngle,
      surfaceMode: 'airborne',
      surfaceRadiusLocal: 0,
      surfaceGripTightness: 0.9,
      swingBalancePitch: 0,
      swingBalanceWingFlutter: 0,
      floorContactShadow: Math.max(0, 1 - (ay - CAGE_TRAY_FLOOR_Y) / 0.28) * 0.55,
      isAirborne: true,
    };
  }

  // 'landing-flare': upright aerodynamic brake, synchronized touchdown (airborneBlend hits 0 right as settleArc hits 0!)
  const ease = smooth01(u);
  const dest = CAGE_PERCH_SPOTS[state.targetSpot];
  const destPos: [number, number, number] =
    state.targetSpot === 'swing-perch'
      ? computeSwingAnchoredPos(state.swingAngle)
      : [dest.x, dest.y, dest.z];

  const settleArc = (1 - ease) * 0.042;
  const wingUnfold = Math.max(0, 1 - ease * 1.12);
  const flareFlap = Math.sin(state.wingbeatPhase) * 0.65 * wingUnfold;
  const flareSweep = Math.cos(state.wingbeatPhase) * -0.18 * wingUnfold;

  return {
    phase: 'landing-flare',
    spotId: state.targetSpot,
    anchorX: destPos[0],
    anchorY: destPos[1] + settleArc,
    anchorZ: destPos[2],
    facingYaw: lerpAngle(state.flightHeadingYaw, dest.facingYaw, ease),
    // Locked to 1 - ease so feet extend smoothly down and contact the perch/floor right at touchdown (zero floating!)
    airborneBlend: Math.max(0, 1 - ease),
    flatFootBlend: isFloorSpot(state.targetSpot) ? ease : 0,
    leftStepLiftY: 0,
    rightStepLiftY: 0,
    leftStepOffsetZ: 0,
    rightStepOffsetZ: 0,
    wingUnfold,
    wingFlapAngle: flareFlap,
    wingSweep: flareSweep,
    wingPronation: 0.22 * wingUnfold,
    wingElbowFold: (1 - wingUnfold) * 0.25,
    wingPrimaryFan: wingUnfold * 0.92,
    flightBodyPitch: (1 - ease) * -0.18,
    flightBodyRoll: 0,
    flightPelvisY: -Math.sin(u * Math.PI) * 0.008,
    tailSpread: wingUnfold * 0.95,
    flightTailPitch: (1 - ease) * 0.26,
    bowlNeckPitch: 0,
    bowlHeadPitch: 0,
    bowlBeakOpen: 0,
    bowlJawGrind: 0,
    swingAngle: state.swingAngle,
    surfaceMode: ease > 0.35 ? getSpotFootSurfaceMode(state.targetSpot) : 'airborne',
    surfaceRadiusLocal: ease > 0.2 ? getSpotSurfaceRadiusLocal(state.targetSpot) : 0,
    surfaceGripTightness: isFloorSpot(state.targetSpot)
      ? (1 - ease) * 0.35
      : 0.9 + (getSpotGripTightness(state.targetSpot) - 0.9) * ease,
    swingBalancePitch: state.targetSpot === 'swing-perch' ? -state.swingAngle * 0.45 * ease : 0,
    swingBalanceWingFlutter: 0,
    floorContactShadow: isFloorSpot(state.targetSpot) ? 0.35 + ease * 0.65 : 0,
    isAirborne: wingUnfold > 0.2,
  };
}
