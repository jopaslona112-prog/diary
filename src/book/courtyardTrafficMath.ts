import { RIGHT_WINDOW_BOUNDS } from './rightWindowMath';
import { WINDOW_ROOM_BOUNDS } from './snowMath';
import { STREETLAMP_LAYOUT } from './twilightOwlMath';
import {
  SHARED_EXTERIOR_PALETTE,
  type HarmonizedExteriorMood,
} from './windowHarmonyMath';
import { BLOOD_MOON_SCENE_PALETTE } from './twilightMoonMath';

export type CourtyardTrafficMood = HarmonizedExteriorMood;

export type CourtyardCarStyleId = 'sedan' | 'crossover' | 'wagon' | 'hatchback';

export type CourtyardRoadZone =
  | 'approach-back'
  | 'back-window'
  | 'corner-turn'
  | 'right-window'
  | 'receding-far';

export interface RoadWaypoint {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Relative road & car perspective scale (1.0 in near yard, tapers down the far right street) */
  readonly perspectiveScale: number;
}

export interface RoadSample {
  /** Arc-length normalized parameter [0..1] along the full continuous road */
  t: number;
  x: number;
  y: number;
  z: number;
  /** Unit forward tangent along increasing t (back-window left -> corner -> right-window distance) */
  tx: number;
  ty: number;
  tz: number;
  /** Unit horizontal right normal (to the right of forward travel, pointing outward/away from house) */
  rx: number;
  rz: number;
  /** Yaw angle around Y axis (radians) so local +Z points along forward tangent */
  yaw: number;
  /** Subtle road pitch slope (radians) */
  pitch: number;
  /** Signed horizontal curvature d(yaw)/ds (rad per world unit; positive = turning right around corner) */
  curvature: number;
  /** Perspective scale multiplier [0.16..1.0] matching the receding right-window street */
  perspectiveScale: number;
  zone: CourtyardRoadZone;
}

export interface CourtyardCarPaintSpec {
  readonly id: string;
  readonly nameRu: string;
  readonly bodyHex: number;
  readonly trimHex: number;
  readonly metallic: number;
  readonly roughness: number;
}

export interface CourtyardCarStyleSpec {
  readonly id: CourtyardCarStyleId;
  readonly nameRu: string;
  readonly length: number;
  readonly width: number;
  readonly bodyHeight: number;
  readonly cabinHeight: number;
  readonly wheelRadius: number;
  readonly wheelBase: number;
  readonly hoodRatio: number;
  readonly trunkRatio: number;
  readonly groundClearance: number;
  readonly hasRoofRails: boolean;
}

export interface CourtyardCarInstanceState {
  id: number;
  styleId: CourtyardCarStyleId;
  paintIndex: number;
  /** +1 = drives across back window left->right, turns corner, drives away down right window street; -1 = reverse lane */
  direction: 1 | -1;
  /** Progress along full road [0..1] (always in world spline parameter s: 0 = back-left, 1 = far right street) */
  progress: number;
  /** Base cruising speed in real-world courtyard units/sec (at perspectiveScale = 1.0) */
  speedWorld: number;
  /** Smoothed instantaneous spline-space speed (world spline units/sec) for inertia-free jitterless motion */
  currentSpeedWorld: number;
  /** Smoothed braking intensity [0..1] when gently easing into the corner or behind traffic */
  brakeIntensity: number;
  /** Smoothed front-wheel Ackermann steering angle (radians) */
  steerAngleRad: number;
  /** Smoothed chassis lateral roll angle on bends (radians) */
  bodyRollRad: number;
  /** Smoothed longitudinal squat/dive pitch during gentle speed changes (radians) */
  accelPitchRad: number;
  /** Lateral lane offset along road right vector (+outer lane for forward, -inner lane for oncoming) */
  laneOffset: number;
  /** Accumulated wheel roll angle in radians */
  wheelSpinRad: number;
  /** Subtle individual suspension bounce phase */
  bouncePhase: number;
  /** Current world zone for visibility & diagnostics */
  zone: CourtyardRoadZone;
  /** Effective visibility opacity [0..1] (fades smoothly at far entrance/exit) */
  opacity: number;
  /** Whether this forward car will perform a realistic snowy courtyard U-turn in the Window 2 dead-end */
  willTurnAround: boolean;
  /** Smooth [0..1] turnaround arc progress (0 = normal driving, (0..1) = actively turning 180°, 1 = completed) */
  turnaroundPhase: number;
}

export interface CourtyardTrafficSchedulerState {
  cars: CourtyardCarInstanceState[];
  nextCarId: number;
  timeUntilNextSpawnSec: number;
  prngState: number;
  totalSpawned: number;
  totalCrossWindowCompletions: number;
}

export interface TrafficLightingProfile {
  roadAsphaltHex: number;
  roadSnowShoulderHex: number;
  headlightIntensity: number;
  headlightBeamOpacity: number;
  headlightPoolOpacity: number;
  taillightIntensity: number;
  taillightHaloOpacity: number;
  cabinGlowOpacity: number;
  carBodyBrightness: number;
  carSnowCapHex: number;
}

export const COURTYARD_ROAD_CONFIG = {
  /** Base half-width of the snow-packed winter courtyard lane at scale=1.0 */
  roadHalfWidth: 0.90,
  /** Outer feathered snow shoulder half-width at scale=1.0 */
  bermHalfWidth: 1.48,
  /** Lateral centerline offset for gentle two-way courtyard lanes */
  laneOffsetMagnitude: 0.33,
  /** Maximum concurrent cars active on the exterior road */
  maxActiveCars: 3,
  /** Periodic spawn interval bounds (seconds) */
  minSpawnIntervalSec: 6.2,
  maxSpawnIntervalSec: 10.8,
  /** Calm authentic winter courtyard cruising speed (world units / sec at scale = 1.0) */
  minSpeedWorld: 1.88,
  maxSpeedWorld: 2.38,
} as const;

/**
 * Continuous 3D world-space winter courtyard road waypoints uniting both windows as ONE
 * sweeping, organic snow-packed Russian courtyard road:
 *  1) Slide 1 (Back Panoramic Window): Enters invisibly from behind the far-left courtyard passage,
 *     sweeps gracefully across the snowy courtyard in front of the spruce tree and brick building,
 *     and visibly curves forward-right toward the house corner.
 *  2) Corner Bend: Wide, fluid C1 arc wrapping around the exterior corner (X=7.72, Z=-2.50).
 *  3) Slide 2 (Right-Wall Window): Emerges smoothly into the left pane and aligns directly with
 *     the real curving snow-packed street in the right-window photograph, receding naturally with
 *     perspective-foreshortened speed past the 5-story white apartment building toward the distant
 *     streetlamps and winter haze.
 */
export const COURTYARD_TURNAROUND_CONFIG = {
  /** Road arc fraction where dead-end turnaround cars initiate their snowy courtyard 180° U-turn */
  anchorProgress: 0.872,
  /** Pre-turn deceleration lead distance along road spline */
  brakeLeadProgress: 0.065,
  /** Total duration (seconds) for a calm, weighty snowy-courtyard 180° U-turn */
  durationSec: 4.1,
  /** Forward elongation ratio of the semi-circular U-turn loop relative to lane half-separation */
  loopForwardRatio: 1.55,
} as const;

export const COURTYARD_ROAD_WAYPOINTS: readonly RoadWaypoint[] = [
  { x: -12.60, y: -0.78, z: -7.32, perspectiveScale: 0.78 }, // Deep hidden left passage strictly beyond Window 1 visibility bounds
  { x:  -4.20, y: -0.76, z: -6.98, perspectiveScale: 0.93 }, // Sweeping smoothly into back window left behind spruce
  { x:   0.35, y: -0.74, z: -6.72, perspectiveScale: 0.98 }, // Center back courtyard arc
  { x:   4.05, y: -0.68, z: -6.22, perspectiveScale: 0.96 }, // Visibly curving toward right corner
  { x:   7.20, y: -0.56, z: -5.12, perspectiveScale: 0.92 }, // Wide graceful sweep around house corner
  { x:   9.42, y: -0.44, z: -3.35, perspectiveScale: 0.88 }, // Exterior corner bend approaching right window
  { x:  10.45, y: -0.06, z: -1.37, perspectiveScale: 0.78 }, // Emerging into Window 2 left pane onto the real snowy tire ruts
  { x:  11.45, y: -0.04, z: -0.72, perspectiveScale: 0.62 }, // Sweeping smoothly around the bend across left mullion on real tracks
  { x:  12.30, y:  0.02, z:  0.32, perspectiveScale: 0.46 }, // Gliding along the snowy courtyard lane past the bushes
  { x:  13.05, y:  0.09, z:  1.65, perspectiveScale: 0.32 }, // Receding past the glowing streetlamps on the snowy lane
  { x:  13.72, y:  0.08, z:  2.87, perspectiveScale: 0.20 }, // Continuing laser-straight down the illuminated streetlamp lane
  { x:  14.22, y:  0.06, z:  3.67, perspectiveScale: 0.11 }, // Tucked cleanly behind right wooden mullion (winZ≈2.52) at far horizon
] as const;

export const COURTYARD_CAR_STYLES: readonly CourtyardCarStyleSpec[] = [
  {
    id: 'sedan',
    nameRu: 'Седан',
    length: 1.22,
    width: 0.52,
    bodyHeight: 0.180,
    cabinHeight: 0.172,
    wheelRadius: 0.102,
    wheelBase: 0.74,
    hoodRatio: 0.29,
    trunkRatio: 0.20,
    groundClearance: 0.068,
    hasRoofRails: false,
  },
  {
    id: 'crossover',
    nameRu: 'Кроссовер',
    length: 1.26,
    width: 0.55,
    bodyHeight: 0.215,
    cabinHeight: 0.194,
    wheelRadius: 0.115,
    wheelBase: 0.78,
    hoodRatio: 0.27,
    trunkRatio: 0.13,
    groundClearance: 0.088,
    hasRoofRails: true,
  },
  {
    id: 'wagon',
    nameRu: 'Универсал',
    length: 1.30,
    width: 0.53,
    bodyHeight: 0.184,
    cabinHeight: 0.180,
    wheelRadius: 0.104,
    wheelBase: 0.81,
    hoodRatio: 0.26,
    trunkRatio: 0.09,
    groundClearance: 0.070,
    hasRoofRails: true,
  },
  {
    id: 'hatchback',
    nameRu: 'Хэтчбек',
    length: 1.10,
    width: 0.50,
    bodyHeight: 0.176,
    cabinHeight: 0.176,
    wheelRadius: 0.098,
    wheelBase: 0.68,
    hoodRatio: 0.25,
    trunkRatio: 0.11,
    groundClearance: 0.068,
    hasRoofRails: false,
  },
] as const;

export const COURTYARD_CAR_PAINTS: readonly CourtyardCarPaintSpec[] = [
  { id: 'midnight-blue', nameRu: 'Полуночно-синий', bodyHex: 0x243e61, trimHex: 0x171c24, metallic: 0.52, roughness: 0.24 },
  { id: 'silver-frost', nameRu: 'Серебристый иней', bodyHex: 0xb6c0cc, trimHex: 0x20262e, metallic: 0.62, roughness: 0.20 },
  { id: 'burgundy', nameRu: 'Вишнёвый бордо', bodyHex: 0x6e202c, trimHex: 0x1c181a, metallic: 0.46, roughness: 0.25 },
  { id: 'slate-graphite', nameRu: 'Графитовый', bodyHex: 0x353c46, trimHex: 0x16191e, metallic: 0.56, roughness: 0.23 },
  { id: 'pearl-ivory', nameRu: 'Жемчужный белый', bodyHex: 0xd2d8e0, trimHex: 0x22262c, metallic: 0.30, roughness: 0.22 },
  { id: 'pine-emerald', nameRu: 'Хвойный изумруд', bodyHex: 0x1f453e, trimHex: 0x181e1d, metallic: 0.48, roughness: 0.25 },
  { id: 'warm-champagne', nameRu: 'Тёплый шампань', bodyHex: 0x8d7b6b, trimHex: 0x201d1a, metallic: 0.50, roughness: 0.24 },
] as const;

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/** Wraps an angle difference cleanly into [-PI, +PI]. */
function wrapAngleDelta(delta: number): number {
  let d = delta;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Deterministic Catmull-Rom 1D interpolation for smooth C1 spline curves. */
function catmullRom1D(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

interface RawSplinePoint {
  x: number;
  y: number;
  z: number;
  perspectiveScale: number;
}

function evaluateRawRoadSpline(u: number): RawSplinePoint {
  const pts = COURTYARD_ROAD_WAYPOINTS;
  const segCount = pts.length - 1;
  const scaled = clamp01(u) * segCount;
  const i = Math.min(segCount - 1, Math.floor(scaled));
  const localT = scaled - i;

  const p0 = pts[Math.max(0, i - 1)];
  const p1 = pts[i];
  const p2 = pts[Math.min(pts.length - 1, i + 1)];
  const p3 = pts[Math.min(pts.length - 1, i + 2)];

  return {
    x: catmullRom1D(p0.x, p1.x, p2.x, p3.x, localT),
    y: catmullRom1D(p0.y, p1.y, p2.y, p3.y, localT),
    z: catmullRom1D(p0.z, p1.z, p2.z, p3.z, localT),
    perspectiveScale: clamp(
      catmullRom1D(p0.perspectiveScale, p1.perspectiveScale, p2.perspectiveScale, p3.perspectiveScale, localT),
      0.15,
      1.02,
    ),
  };
}

// High-resolution arc-length lookup table (480 samples) so vehicles move at silky-smooth physical speed
const ARC_TABLE_STEPS = 480;
const ARC_LENGTH_TABLE = (() => {
  const cumLen = new Float64Array(ARC_TABLE_STEPS + 1);
  let prev = evaluateRawRoadSpline(0);
  cumLen[0] = 0;
  for (let i = 1; i <= ARC_TABLE_STEPS; i++) {
    const u = i / ARC_TABLE_STEPS;
    const curr = evaluateRawRoadSpline(u);
    const dx = curr.x - prev.x;
    const dy = curr.y - prev.y;
    const dz = curr.z - prev.z;
    cumLen[i] = cumLen[i - 1] + Math.hypot(dx, dy, dz);
    prev = curr;
  }
  return {
    cumLen,
    totalLength: cumLen[ARC_TABLE_STEPS],
  };
})();

export const COURTYARD_ROAD_TOTAL_LENGTH = ARC_LENGTH_TABLE.totalLength;

/** Converts uniform arc-length fraction `s` in [0..1] to spline parameter `u` in [0..1]. */
export function arcLengthFractionToSplineU(s: number): number {
  const cs = clamp01(s);
  const target = cs * ARC_LENGTH_TABLE.totalLength;
  const table = ARC_LENGTH_TABLE.cumLen;

  let lo = 0;
  let hi = ARC_TABLE_STEPS;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (table[mid] < target) lo = mid;
    else hi = mid;
  }

  const segLen = table[hi] - table[lo];
  const frac = segLen > 1e-8 ? (target - table[lo]) / segLen : 0;
  return (lo + frac) / ARC_TABLE_STEPS;
}

/**
 * Computes the foreshortened spline-space speed multiplier from local `perspectiveScale`
 * so a car covers consistent real-world distance (car-lengths per second) in both the near
 * back courtyard and the receding perspective street of the right window — never rocketing
 * artificially fast as it shrinks toward the distant streetlamps!
 */
export function evaluatePerspectiveSpeedFactor(perspectiveScale: number): number {
  const s = clamp(perspectiveScale, 0.14, 1.05);
  return 0.12 + 0.88 * Math.pow(s, 0.92);
}

/**
 * Computes a smooth, C1-continuous cornering speed factor from horizontal road curvature `|κ|`
 * (rad / world unit), eliminating any abrupt velocity jump at window/corner boundaries.
 */
export function evaluateCurvatureSpeedFactor(absCurvature: number): number {
  const k = Math.max(0, absCurvature);
  return clamp(1 / (1 + 0.55 * k), 0.76, 1.0);
}

/**
 * Smooth IDM-style following distance speed factor [0.35..1.0] for same-lane traffic spacing
 * with zero sudden step clamping.
 */
export function evaluateFollowingSpeedFactor(progressGap: number): number {
  if (progressGap <= 0) return 1.0;
  return 0.35 + 0.65 * smoothstep(0.06, 0.24, progressGap);
}

/** Classifies a world coordinate on the road into the corresponding architectural window zone. */
export function classifyRoadZone(x: number, z: number): CourtyardRoadZone {
  if (z < -4.5) {
    if (x < WINDOW_ROOM_BOUNDS.windowLeftX - 1.35) return 'approach-back';
    if (x <= WINDOW_ROOM_BOUNDS.windowRightX + 1.95) return 'back-window';
    return 'corner-turn';
  }
  if (z < -0.95) {
    return 'corner-turn';
  }
  if (z <= 3.40 && x <= 13.55) {
    return 'right-window';
  }
  return 'receding-far';
}

function sampleTangentYawAtFraction(t: number): number {
  const u = arcLengthFractionToSplineU(clamp01(t));
  const eps = 0.0018;
  const pPrev = evaluateRawRoadSpline(Math.max(0, u - eps));
  const pNext = evaluateRawRoadSpline(Math.min(1, u + eps));
  return Math.atan2(pNext.x - pPrev.x, pNext.z - pPrev.z);
}

/**
 * Samples the continuous 3D winter courtyard road at uniform arc-length fraction `t` [0..1],
 * returning exact world position, forward tangent, right normal, yaw/pitch orientation,
 * signed horizontal curvature, perspective taper scale, and architectural window zone.
 */
export function sampleCourtyardRoad(t: number): RoadSample {
  const ct = clamp01(t);
  const u = arcLengthFractionToSplineU(ct);
  const eps = 0.0018;
  const p = evaluateRawRoadSpline(u);
  const pPrev = evaluateRawRoadSpline(Math.max(0, u - eps));
  const pNext = evaluateRawRoadSpline(Math.min(1, u + eps));

  let tx = pNext.x - pPrev.x;
  let ty = pNext.y - pPrev.y;
  let tz = pNext.z - pPrev.z;
  const len = Math.hypot(tx, ty, tz) || 1;
  tx /= len;
  ty /= len;
  tz /= len;

  // Horizontal right vector = forward x up = (-tz, 0, tx) normalized
  const horizLen = Math.hypot(tx, tz) || 1;
  const rx = -tz / horizLen;
  const rz = tx / horizLen;

  // Three.js car local +Z is forward -> atan2(tx, tz) rotates +Z to (tx, tz)
  const yaw = Math.atan2(tx, tz);
  // Three.js rotation.x negative tilts local +Z upward toward +Y
  const pitch = -Math.asin(clamp(ty, -0.5, 0.5));

  // Signed horizontal curvature d(yaw)/ds (rad per world unit)
  const dsFrac = 0.012;
  const tA = clamp01(ct - dsFrac);
  const tB = clamp01(ct + dsFrac);
  const arcSpan = Math.max(1e-4, (tB - tA) * COURTYARD_ROAD_TOTAL_LENGTH);
  const yawA = sampleTangentYawAtFraction(tA);
  const yawB = sampleTangentYawAtFraction(tB);
  const curvature = wrapAngleDelta(yawB - yawA) / arcSpan;

  return {
    t: ct,
    x: p.x,
    y: p.y,
    z: p.z,
    tx,
    ty,
    tz,
    rx,
    rz,
    yaw,
    pitch,
    curvature,
    perspectiveScale: p.perspectiveScale,
    zone: classifyRoadZone(p.x, p.z),
  };
}

/**
 * Evaluates a car's world-space position, true two-axle wheelbase orientation (yaw & pitch
 * aligned directly along its curved, perspective-tapered offset lane), Ackermann steering angle,
 * perspective scale, atmospheric distance haze, and seamless entrance/exit fade opacity.
 */
export function evaluateCarWorldPose(
  progress: number,
  direction: 1 | -1,
  laneOffset: number,
  wheelBase: number = 0.74,
  turnaroundPhase: number = 0,
): {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  scale: number;
  steerAngle: number;
  curvature: number;
  atmosphericHaze: number;
  zone: CourtyardRoadZone;
  opacity: number;
} {
  const sample = sampleCourtyardRoad(progress);

  // Smooth C1-continuous 180° winter courtyard turnaround arc in the dead-end pocket
  if (turnaroundPhase > 0.0001 && turnaroundPhase < 0.9999) {
    const u = clamp01(turnaroundPhase);
    // Smooth ease-in/out angle progression [0..PI] so start/end velocity & heading match straight lanes
    const theta = Math.PI * (0.22 * u + 0.78 * (u * u * (3 - 2 * u)));
    const horizLen = Math.hypot(sample.tx, sample.tz) || 1;
    const fx = sample.tx / horizLen;
    const fz = sample.tz / horizLen;
    const rx = sample.rx;
    const rz = sample.rz;

    const halfLane = COURTYARD_ROAD_CONFIG.laneOffsetMagnitude * sample.perspectiveScale;
    const loopFwd = halfLane * COURTYARD_TURNAROUND_CONFIG.loopForwardRatio;

    const fwdDisp = loopFwd * Math.sin(theta);
    const latDisp = halfLane * Math.cos(theta);

    const x = sample.x + fx * fwdDisp + rx * latDisp;
    const z = sample.z + fz * fwdDisp + rz * latDisp;
    // Match road plane elevation cleanly along forward bulge so wheels stay glued to snow
    const bulgeProgress = clamp01(progress + fwdDisp / COURTYARD_ROAD_TOTAL_LENGTH);
    const bulgeSample = sampleCourtyardRoad(bulgeProgress);
    const y = bulgeSample.y;

    // Exact analytical derivative d/d(theta) -> C1 tangent matching +F at theta=0 and -F at theta=PI
    const tanFwd = loopFwd * Math.cos(theta);
    const tanLat = -halfLane * Math.sin(theta);
    const dx = fx * tanFwd + rx * tanLat;
    const dz = fz * tanFwd + rz * tanLat;
    const yaw = Math.atan2(dx, dz);

    // Smooth left-lock Ackermann wheel steering peaking at the U-turn apex
    const steerEnvelope = Math.sin(theta);
    const steerAngle = clamp(0.40 * steerEnvelope, -0.42, 0.42);
    const curvature = steerEnvelope / Math.max(0.18, halfLane);
    const atmosphericHaze = smoothstep(0.68, 0.975, bulgeProgress);

    return {
      x,
      y,
      z,
      yaw,
      pitch: 0,
      scale: bulgeSample.perspectiveScale,
      steerAngle,
      curvature,
      atmosphericHaze,
      zone: bulgeSample.zone,
      opacity: 1.0,
    };
  }

  // Two-axle sampling along the car's actual offset lane eliminates crabbing on bends & perspective taper!
  const halfWheelBaseSpline =
    (0.5 * wheelBase * sample.perspectiveScale) / COURTYARD_ROAD_TOTAL_LENGTH;
  const sFront = clamp01(progress + direction * halfWheelBaseSpline);
  const sRear = clamp01(progress - direction * halfWheelBaseSpline);

  const frontRoad = sampleCourtyardRoad(sFront);
  const rearRoad = sampleCourtyardRoad(sRear);

  const frontLane = laneOffset * frontRoad.perspectiveScale;
  const rearLane = laneOffset * rearRoad.perspectiveScale;

  const fx = frontRoad.x + frontRoad.rx * frontLane;
  const fy = frontRoad.y;
  const fz = frontRoad.z + frontRoad.rz * frontLane;

  const rxPos = rearRoad.x + rearRoad.rx * rearLane;
  const ryPos = rearRoad.y;
  const rzPos = rearRoad.z + rearRoad.rz * rearLane;

  const dx = fx - rxPos;
  const dy = fy - ryPos;
  const dz = fz - rzPos;
  const horizDist = Math.hypot(dx, dz);

  let x: number;
  let y: number;
  let z: number;
  let yaw: number;
  let pitch: number;

  if (horizDist > 1e-4) {
    x = (fx + rxPos) * 0.5;
    y = (fy + ryPos) * 0.5;
    z = (fz + rzPos) * 0.5;
    yaw = Math.atan2(dx, dz);
    // Keep chassis level on the flat perspective-receding Window 2 street instead of pitching nose-up
    const rawPitch = -Math.atan2(dy, horizDist);
    pitch = clamp(rawPitch * 0.16, -0.045, 0.045);
  } else {
    const scaledLane = laneOffset * sample.perspectiveScale;
    x = sample.x + sample.rx * scaledLane;
    y = sample.y;
    z = sample.z + sample.rz * scaledLane;
    yaw = direction === 1 ? sample.yaw : sample.yaw + Math.PI;
    const rawPitch = direction === 1 ? sample.pitch : -sample.pitch;
    pitch = clamp(rawPitch * 0.16, -0.045, 0.045);
  }

  // Signed curvature in the car's travel direction -> Ackermann front wheel steer angle
  // Positive curvature turns car toward +Y yaw (left in local +Z space)
  const signedCurvature = sample.curvature * direction;
  const steerAngle = clamp(
    Math.atan(wheelBase * sample.perspectiveScale * signedCurvature * 1.45),
    -0.42,
    0.42,
  );

  // Subtle winter atmospheric depth haze as the car recedes down the far right-window street
  const atmosphericHaze = smoothstep(0.68, 0.975, progress);

  // Seamless fade strictly beyond left visibility boundary (X < -10.5) & tucked behind far-right wooden mullion
  const startFade = smoothstep(0.0, 0.055, progress);
  const endFade = 1 - smoothstep(0.915, 0.996, progress);
  const opacity = clamp01(Math.min(startFade, endFade));

  return {
    x,
    y,
    z,
    yaw,
    pitch,
    scale: sample.perspectiveScale,
    steerAngle,
    curvature: signedCurvature,
    atmosphericHaze,
    zone: sample.zone,
    opacity,
  };
}

/** Pure deterministic Mulberry32 PRNG step returning [nextState, value01]. */
function nextPrng(state: number): [number, number] {
  const next = (state + 0x6d2b79f5) >>> 0;
  let t = Math.imul(next ^ (next >>> 15), 1 | next);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  const val = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return [next, val];
}

function createSpawnedCar(
  state: CourtyardTrafficSchedulerState,
  forcedDirection?: 1 | -1,
  forcedProgress?: number,
  forcedTurnAround?: boolean,
): CourtyardCarInstanceState {
  let prng = state.prngState;
  let rDir: number;
  let rStyle: number;
  let rPaint: number;
  let rSpeed: number;
  let rPhase: number;
  let rTurn: number;
  [prng, rDir] = nextPrng(prng);
  [prng, rStyle] = nextPrng(prng);
  [prng, rPaint] = nextPrng(prng);
  [prng, rSpeed] = nextPrng(prng);
  [prng, rPhase] = nextPrng(prng);
  [prng, rTurn] = nextPrng(prng);
  state.prngState = prng;

  // 80% spawn behind the completely hidden left courtyard passage (most execute a real dead-end U-turn
  // in Window 2 and drive back out!), 20% emerge from behind the occluded right wooden mullion at horizon.
  const direction: 1 | -1 = forcedDirection ?? (rDir < 0.80 ? 1 : -1);
  let styleIdx = Math.floor(rStyle * COURTYARD_CAR_STYLES.length) % COURTYARD_CAR_STYLES.length;
  let paintIndex = Math.floor(rPaint * COURTYARD_CAR_PAINTS.length) % COURTYARD_CAR_PAINTS.length;
  const lastCar = state.cars[state.cars.length - 1];
  if (lastCar) {
    if (paintIndex === lastCar.paintIndex) {
      paintIndex = (paintIndex + 2) % COURTYARD_CAR_PAINTS.length;
    }
    if (COURTYARD_CAR_STYLES[styleIdx].id === lastCar.styleId) {
      styleIdx = (styleIdx + 1) % COURTYARD_CAR_STYLES.length;
    }
  }
  const speedWorld =
    COURTYARD_ROAD_CONFIG.minSpeedWorld +
    rSpeed * (COURTYARD_ROAD_CONFIG.maxSpeedWorld - COURTYARD_ROAD_CONFIG.minSpeedWorld);

  // Right-hand lane discipline: forward (+1) uses right/outer lane, reverse (-1) uses opposite lane
  const laneOffset =
    direction === 1
      ? COURTYARD_ROAD_CONFIG.laneOffsetMagnitude
      : -COURTYARD_ROAD_CONFIG.laneOffsetMagnitude;

  const style = COURTYARD_CAR_STYLES[styleIdx];
  const progress = forcedProgress ?? (direction === 1 ? 0.002 : 0.998);
  const sample = sampleCourtyardRoad(progress);
  const pose = evaluateCarWorldPose(progress, direction, laneOffset, style.wheelBase, 0);
  const initialSpeed =
    speedWorld *
    evaluateCurvatureSpeedFactor(Math.abs(sample.curvature)) *
    evaluatePerspectiveSpeedFactor(sample.perspectiveScale);

  const willTurnAround =
    forcedTurnAround !== undefined ? forcedTurnAround : direction === 1 && rTurn < 0.65;

  const car: CourtyardCarInstanceState = {
    id: state.nextCarId++,
    styleId: style.id,
    paintIndex,
    direction,
    progress,
    speedWorld,
    currentSpeedWorld: initialSpeed,
    brakeIntensity: 0,
    steerAngleRad: pose.steerAngle,
    bodyRollRad: 0,
    accelPitchRad: 0,
    laneOffset,
    wheelSpinRad: 0,
    bouncePhase: rPhase * Math.PI * 2,
    zone: pose.zone,
    opacity: pose.opacity,
    willTurnAround,
    turnaroundPhase: 0,
  };
  state.totalSpawned += 1;
  return car;
}

/**
 * Creates the initial traffic scheduler with a lead car already visibly cruising through the back
 * window courtyard (which drives all the way around the corner to the occluded far horizon) plus
 * a second car curving into Window 2 that executes a realistic snowy courtyard U-turn and returns.
 */
export function createCourtyardTrafficState(seed: number = 20261209): CourtyardTrafficSchedulerState {
  const state: CourtyardTrafficSchedulerState = {
    cars: [],
    nextCarId: 1,
    timeUntilNextSpawnSec: 6.4,
    prngState: seed >>> 0,
    totalSpawned: 0,
    totalCrossWindowCompletions: 0,
  };

  // Lead car starts inside the back courtyard window and drives smoothly through all zones to the occluded horizon
  const backWindowCar = createSpawnedCar(state, 1, 0.30, false);
  state.cars.push(backWindowCar);

  // Second car curves into Window 2 and performs a realistic dead-end courtyard U-turn near the far lamps
  const rightWindowCar = createSpawnedCar(state, 1, 0.72, true);
  state.cars.push(rightWindowCar);
  return state;
}

/**
 * Advances all active cars along the continuous cross-window road spline with:
 *  - Perspective-foreshortened spline speed so apparent physical speed stays uniform across windows
 *  - Smooth curvature-aware cornering (zero binary speed jumps)
 *  - Exponential velocity damping & IDM-style gentle lane following
 *  - Physically matched wheel rotation, Ackermann steering, and subtle centripetal body roll
 */
export function stepCourtyardTrafficState(
  state: CourtyardTrafficSchedulerState,
  dt: number,
): void {
  const totalDt = Math.max(0, Math.min(0.5, dt));
  if (totalDt <= 0) return;

  // Fine substepping keeps large software-WebGL deltas buttery smooth and wall-clock accurate
  const subSteps = Math.max(1, Math.ceil(totalDt / 0.05));
  const safeDt = totalDt / subSteps;
  const invTotalLen = 1 / COURTYARD_ROAD_TOTAL_LENGTH;
  const speedDampAlpha = 1 - Math.exp(-3.4 * safeDt);
  const dynamicsDampAlpha = 1 - Math.exp(-6.5 * safeDt);

  for (let sub = 0; sub < subSteps; sub++) {
    // 1. Advance active cars & remove those that finished the full road
    for (let i = state.cars.length - 1; i >= 0; i--) {
      const car = state.cars[i];
      const style =
        COURTYARD_CAR_STYLES.find((s) => s.id === car.styleId) ?? COURTYARD_CAR_STYLES[0];

      // Active dead-end courtyard U-turn maneuver (smooth 180° sweep into the return lane)
      if (car.turnaroundPhase > 0 && car.turnaroundPhase < 1) {
        const prevPhase = car.turnaroundPhase;
        car.turnaroundPhase = Math.min(1, car.turnaroundPhase + safeDt / COURTYARD_TURNAROUND_CONFIG.durationSec);

        // At apex (phase >= 0.5), switch logical lane & direction seamlessly while arc stays C1 continuous
        if (prevPhase < 0.5 && car.turnaroundPhase >= 0.5) {
          car.direction = -1;
          car.laneOffset = -COURTYARD_ROAD_CONFIG.laneOffsetMagnitude;
        }

        const sample = sampleCourtyardRoad(car.progress);
        const halfLane = COURTYARD_ROAD_CONFIG.laneOffsetMagnitude * sample.perspectiveScale;
        const arcLengthApprox = Math.PI * halfLane * (0.5 + 0.5 * COURTYARD_TURNAROUND_CONFIG.loopForwardRatio);
        const deltaArc = (car.turnaroundPhase - prevPhase) * arcLengthApprox;
        const effectiveWheelRadius = Math.max(0.022, style.wheelRadius * sample.perspectiveScale);
        car.wheelSpinRad += deltaArc / effectiveWheelRadius;
        car.bouncePhase += safeDt * 7.5;

        // Gentle brake light glow during entry & apex, easing off as car straightens out onto return lane
        const turnBrake = (1 - smoothstep(0.55, 0.95, car.turnaroundPhase)) * 0.68;
        car.brakeIntensity += (turnBrake - car.brakeIntensity) * dynamicsDampAlpha;
        car.currentSpeedWorld = Math.max(0.18, deltaArc / Math.max(1e-4, safeDt));

        if (car.turnaroundPhase >= 1) {
          car.turnaroundPhase = 0;
          car.willTurnAround = false;
          car.direction = -1;
          car.laneOffset = -COURTYARD_ROAD_CONFIG.laneOffsetMagnitude;
          // Nudge slightly into return lane so wheels immediately roll smoothly back toward Window 2
          car.progress = Math.max(0.01, car.progress - 0.0005);
        }

        const pose = evaluateCarWorldPose(
          car.progress,
          car.direction,
          car.laneOffset,
          style.wheelBase,
          car.turnaroundPhase,
        );
        car.zone = pose.zone;
        car.opacity = pose.opacity;
        car.steerAngleRad += (pose.steerAngle - car.steerAngleRad) * dynamicsDampAlpha;
        car.bodyRollRad += (0.018 * Math.sin(car.turnaroundPhase * Math.PI) - car.bodyRollRad) * dynamicsDampAlpha;
        car.accelPitchRad += (0 - car.accelPitchRad) * dynamicsDampAlpha;
        continue;
      }

      const sample = sampleCourtyardRoad(car.progress);
      const curvatureFactor = evaluateCurvatureSpeedFactor(Math.abs(sample.curvature));
      const perspectiveFactor = evaluatePerspectiveSpeedFactor(sample.perspectiveScale);
      let targetSpeed = car.speedWorld * curvatureFactor * perspectiveFactor;

      // Smoothly decelerate into the courtyard dead-end turnaround pocket if scheduled to U-turn
      let turnaroundBrakeIntent = 0;
      if (car.willTurnAround && car.direction === 1) {
        const distToTurn = COURTYARD_TURNAROUND_CONFIG.anchorProgress - car.progress;
        if (distToTurn <= 0.002) {
          // Verify return lane is clear so two cars never overlap during a U-turn
          const returnLaneCrowded = state.cars.some(
            (other) =>
              other.id !== car.id &&
              other.direction === -1 &&
              Math.abs(other.progress - car.progress) < 0.14,
          );
          if (!returnLaneCrowded) {
            car.progress = COURTYARD_TURNAROUND_CONFIG.anchorProgress;
            car.turnaroundPhase = 0.001;
            continue;
          } else {
            // If return lane is occupied right now, continue smoothly to the occluded far horizon exit
            car.willTurnAround = false;
          }
        } else if (distToTurn < COURTYARD_TURNAROUND_CONFIG.brakeLeadProgress) {
          const approachT = clamp01(distToTurn / COURTYARD_TURNAROUND_CONFIG.brakeLeadProgress);
          const turnSlowFactor = 0.38 + 0.62 * smoothstep(0.0, 1.0, approachT);
          targetSpeed *= turnSlowFactor;
          turnaroundBrakeIntent = (1 - approachT) * 0.72;
        }
      }

      // Smooth IDM-style following distance so same-lane cars gently match pace with zero twitch
      let followingFactor = 1.0;
      for (let j = 0; j < state.cars.length; j++) {
        if (i === j) continue;
        const other = state.cars[j];
        if (other.direction !== car.direction) continue;
        const gap = (other.progress - car.progress) * car.direction;
        if (gap > 0 && gap < 0.24) {
          const factor = evaluateFollowingSpeedFactor(gap);
          followingFactor = Math.min(followingFactor, factor);
          const leadCap = other.currentSpeedWorld * (0.76 + 0.24 * smoothstep(0.06, 0.20, gap));
          targetSpeed = Math.min(targetSpeed, leadCap);
        }
      }
      targetSpeed = Math.max(0.18, targetSpeed * followingFactor);

      // Exponentially smooth instantaneous speed for weighty automotive inertia
      const prevSpeed = car.currentSpeedWorld;
      car.currentSpeedWorld += (targetSpeed - car.currentSpeedWorld) * speedDampAlpha;
      const accel = (car.currentSpeedWorld - prevSpeed) / Math.max(1e-4, safeDt);

      // Gentle brake-light intensity when slowing into the bend, turnaround, or behind another car
      const cornerSlowIntent = clamp01((0.93 - curvatureFactor) * 4.5);
      const followBrakeIntent = clamp01((0.92 - followingFactor) * 3.0);
      const decelBrakeIntent = clamp01(-accel * 0.75);
      const targetBrake = clamp01(
        Math.max(cornerSlowIntent * 0.55, followBrakeIntent, decelBrakeIntent, turnaroundBrakeIntent),
      );
      car.brakeIntensity += (targetBrake - car.brakeIntensity) * dynamicsDampAlpha;

      const deltaDist = car.currentSpeedWorld * safeDt;
      car.progress += car.direction * deltaDist * invTotalLen;

      // True rolling wheel spin: spline delta / rendered wheel radius stays physically consistent at all scales!
      const effectiveWheelRadius = Math.max(0.022, style.wheelRadius * sample.perspectiveScale);
      car.wheelSpinRad += deltaDist / effectiveWheelRadius;
      // Suspension micro-bounce frequency scales with real-world speed (in car-lengths/sec), not raw spline speed
      const realSpeedNormalized = car.currentSpeedWorld / Math.max(0.14, perspectiveFactor);
      car.bouncePhase += safeDt * (8.5 + realSpeedNormalized * 1.5);

      if (car.progress > 1.0 || car.progress < 0.0) {
        state.totalCrossWindowCompletions += 1;
        state.cars.splice(i, 1);
        continue;
      }

      const pose = evaluateCarWorldPose(
        car.progress,
        car.direction,
        car.laneOffset,
        style.wheelBase,
        car.turnaroundPhase,
      );
      car.zone = pose.zone;
      car.opacity = pose.opacity;

      // Smooth front-wheel steering, subtle outward centripetal body roll on corners, and subtle dive/squat pitch
      car.steerAngleRad += (pose.steerAngle - car.steerAngleRad) * dynamicsDampAlpha;
      const targetRoll = clamp(
        pose.curvature * realSpeedNormalized * realSpeedNormalized * 0.011,
        -0.045,
        0.045,
      );
      car.bodyRollRad += (targetRoll - car.bodyRollRad) * dynamicsDampAlpha;

      const targetAccelPitch = clamp(-accel * 0.014, -0.022, 0.022);
      car.accelPitchRad += (targetAccelPitch - car.accelPitchRad) * dynamicsDampAlpha;
    }

    // 2. Periodic traffic spawner with safe lane-entry clearance strictly beyond visibility bounds
    state.timeUntilNextSpawnSec -= safeDt;
    if (state.timeUntilNextSpawnSec <= 0) {
      let prng = state.prngState;
      let rWait: number;
      [prng, rWait] = nextPrng(prng);
      state.prngState = prng;
      state.timeUntilNextSpawnSec =
        COURTYARD_ROAD_CONFIG.minSpawnIntervalSec +
        rWait * (COURTYARD_ROAD_CONFIG.maxSpawnIntervalSec - COURTYARD_ROAD_CONFIG.minSpawnIntervalSec);

      if (state.cars.length < COURTYARD_ROAD_CONFIG.maxActiveCars) {
        const candidate = createSpawnedCar(state);
        const entryCrowded = state.cars.some(
          (c) => c.direction === candidate.direction && Math.abs(c.progress - candidate.progress) < 0.24,
        );
        if (!entryCrowded) {
          state.cars.push(candidate);
        } else {
          const altDir: 1 | -1 = candidate.direction === 1 ? -1 : 1;
          const altProgress = altDir === 1 ? 0.002 : 0.998;
          const altCrowded = state.cars.some(
            (c) => c.direction === altDir && Math.abs(c.progress - altProgress) < 0.24,
          );
          if (!altCrowded) {
            const altStyle =
              COURTYARD_CAR_STYLES.find((s) => s.id === candidate.styleId) ?? COURTYARD_CAR_STYLES[0];
            candidate.direction = altDir;
            candidate.progress = altProgress;
            candidate.willTurnAround = altDir === 1;
            candidate.turnaroundPhase = 0;
            candidate.laneOffset =
              altDir === 1
                ? COURTYARD_ROAD_CONFIG.laneOffsetMagnitude
                : -COURTYARD_ROAD_CONFIG.laneOffsetMagnitude;
            const altSample = sampleCourtyardRoad(altProgress);
            const altPose = evaluateCarWorldPose(
              altProgress,
              altDir,
              candidate.laneOffset,
              altStyle.wheelBase,
              0,
            );
            candidate.currentSpeedWorld =
              candidate.speedWorld *
              evaluateCurvatureSpeedFactor(Math.abs(altSample.curvature)) *
              evaluatePerspectiveSpeedFactor(altSample.perspectiveScale);
            candidate.steerAngleRad = altPose.steerAngle;
            candidate.zone = altPose.zone;
            candidate.opacity = altPose.opacity;
            state.cars.push(candidate);
          }
        }
      }
    }
  }
}

/**
 * Resolves harmonized winter road & vehicle lighting parameters for every scene lighting mood
 * (Daylight, Lamp Evening, Twilight, and Blood Moon Twilight).
 */
export function resolveTrafficLightingProfile(
  mood: CourtyardTrafficMood,
  bloodMoon: boolean,
): TrafficLightingProfile {
  const isBlood = bloodMoon && mood === 'twilight';
  if (isBlood) {
    return {
      roadAsphaltHex: 0x9b5a68,
      roadSnowShoulderHex: BLOOD_MOON_SCENE_PALETTE.snowBankTint,
      headlightIntensity: 2.30,
      headlightBeamOpacity: 0.42,
      headlightPoolOpacity: 0.62,
      taillightIntensity: 2.15,
      taillightHaloOpacity: 0.74,
      cabinGlowOpacity: 0.34,
      carBodyBrightness: 0.84,
      carSnowCapHex: BLOOD_MOON_SCENE_PALETTE.snowBankTint,
    };
  }

  const pal = SHARED_EXTERIOR_PALETTE[mood];
  if (mood === 'daylight') {
    return {
      roadAsphaltHex: 0xdce4ee,
      roadSnowShoulderHex: pal.snowBankHex,
      headlightIntensity: 0.55,
      headlightBeamOpacity: 0.03,
      headlightPoolOpacity: 0.04,
      taillightIntensity: 0.55,
      taillightHaloOpacity: 0.14,
      cabinGlowOpacity: 0.04,
      carBodyBrightness: 1.04,
      carSnowCapHex: 0xf4f8fe,
    };
  }

  if (mood === 'twilight') {
    return {
      roadAsphaltHex: 0x858fc0,
      roadSnowShoulderHex: pal.snowBankHex,
      headlightIntensity: 2.25,
      headlightBeamOpacity: 0.42,
      headlightPoolOpacity: 0.58,
      taillightIntensity: 2.05,
      taillightHaloOpacity: 0.70,
      cabinGlowOpacity: 0.36,
      carBodyBrightness: 0.78,
      carSnowCapHex: 0x6772a2,
    };
  }

  // Default 'lamp': luminous cobalt blue-hour snow matching both window photographs seamlessly
  return {
    roadAsphaltHex: 0xa4bce0,
    roadSnowShoulderHex: pal.snowBankHex,
    headlightIntensity: 1.85,
    headlightBeamOpacity: 0.34,
    headlightPoolOpacity: 0.50,
    taillightIntensity: 1.75,
    taillightHaloOpacity: 0.60,
    cabinGlowOpacity: 0.28,
    carBodyBrightness: 0.86,
    carSnowCapHex: 0x7b96b8,
  };
}

/**
 * Verifies road geometry clears the cast-iron courtyard streetlamp pole and interior room walls.
 */
export function verifyRoadSpatialClearances(): {
  minStreetlampDist: number;
  clearsBackGlass: boolean;
  clearsRightGlass: boolean;
  reachesBackWindow: boolean;
  reachesRightWindow: boolean;
} {
  let minStreetlampDist = Infinity;
  let clearsBackGlass = true;
  let clearsRightGlass = true;
  let reachesBackWindow = false;
  let reachesRightWindow = false;

  const steps = 160;
  for (let i = 0; i <= steps; i++) {
    const s = sampleCourtyardRoad(i / steps);
    const distLamp = Math.hypot(s.x - STREETLAMP_LAYOUT.poleBaseX, s.z - STREETLAMP_LAYOUT.poleBaseZ);
    if (distLamp < minStreetlampDist) minStreetlampDist = distLamp;

    // Must never penetrate interior room volume (X < 7.72 AND Z > -2.50)
    if (s.x < RIGHT_WINDOW_BOUNDS.glassX && s.z > WINDOW_ROOM_BOUNDS.windowGlassZ - 0.5) {
      clearsBackGlass = false;
    }
    if (s.z > WINDOW_ROOM_BOUNDS.windowGlassZ && s.x < RIGHT_WINDOW_BOUNDS.glassX + 0.5) {
      clearsRightGlass = false;
    }
    if (s.zone === 'back-window') reachesBackWindow = true;
    if (s.zone === 'right-window') reachesRightWindow = true;
  }

  return {
    minStreetlampDist,
    clearsBackGlass,
    clearsRightGlass,
    reachesBackWindow,
    reachesRightWindow,
  };
}

/**
 * Projects a 3D world point `(x, y, z)` outside Window 2 onto Window 2's glass plane
 * (`X = RIGHT_WINDOW_BOUNDS.glassX`) from the canonical `'window-right'` camera pose,
 * enabling deterministic verification that the 3D car path tracks the photographed snowy road.
 */
export function projectRoadPointToRightWindowGlass(
  x: number,
  y: number,
  z: number,
): { winY: number; winZ: number } {
  const [camX, camY, camZ] = RIGHT_WINDOW_BOUNDS.cameraPos;
  const dx = x - camX;
  const glassDx = RIGHT_WINDOW_BOUNDS.glassX - camX;
  if (Math.abs(dx) < 1e-5) return { winY: y, winZ: z };
  const t = glassDx / dx;
  return {
    winY: camY + (y - camY) * t,
    winZ: camZ + (z - camZ) * t,
  };
}
