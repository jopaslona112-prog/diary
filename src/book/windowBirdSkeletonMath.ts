/**
 * Pure deterministic avian skeletal kinematics, surface-adaptive 2-bone leg IK,
 * articulated multi-phalanx toe posture solver (perched dowel-wrap vs flat floor splay vs airborne tuck),
 * lively multi-behavior animation controller, and direct 3D tactile petting engine.
 *
 * Designed for realistic small cage birds (European Robin, Blue Budgie, Grey Cockatiel)
 * so every joint (toes, ankles, knees, pelvis, spine, neck, head, lower jaw, tongue,
 * eyeballs, eyelids, nictitating membrane, 3-segment wings, tail, crest) moves cohesively
 * with physical weight and zero floating or twisted limbs.
 */

import { evaluateNaturalAvianBlink, type WindowBirdSpeciesId } from './windowBirdMath';

export type BirdPetZone = 'head' | 'cheek' | 'chest' | 'back';

export type AvianFootType = 'anisodactyl' | 'zygodactyl';

export type FootSurfaceMode = 'perch' | 'swing' | 'bowl-rim' | 'floor' | 'flat' | 'airborne';

export interface PerchLegIKOptions {
  /** Current torso pitch (radians, + = leaning forward toward bowls / flight) */
  torsoPitch?: number;
  /** 0 = grasping round wooden perch/rim, 1 = standing flat on horizontal cage floor */
  flatBlend?: number;
  /** Temporary vertical lift of this foot during walking/hopping steps (bird-local meters) */
  stepLiftY?: number;
  /** Temporary forward/back stride offset of this foot during floor walking (bird-local meters) */
  stepOffsetZ?: number;
  /** Current cage surface contact mode for exact foot pad clearance and stability */
  surfaceMode?: FootSurfaceMode;
  /** Surface pitch offset (e.g. hanging swing pendulum angle) so ankles counter-stabilize naturally */
  surfacePitch?: number;
  /** 0..1 deep roosting sleep tendon lock when cage is covered */
  sleepLock?: number;
}

export interface PerchLegIKResult {
  /** Hip pitch (X rotation) angling upper feathered thigh down-and-back toward ankle */
  readonly thighPitch: number;
  /** Hip roll (Z rotation) compensating lateral body weight shift */
  readonly thighRoll: number;
  /** Intertarsal ankle pitch (X rotation) bending forward-down to keep foot locked on surface */
  readonly anklePitch: number;
  /** Ankle world-local position in bird space (behind hip & foot for avian Z-stance) */
  readonly anklePos: readonly [number, number, number];
  /** Pelvis/hip position in bird space */
  readonly hipPos: readonly [number, number, number];
  /** Foot pad anchor locked onto wooden perch top or flat floor surface */
  readonly footPos: readonly [number, number, number];
}

export interface ArticulatedToeSpec {
  readonly isRear: boolean;
  /** Horizontal yaw angle around +Y (0 = straight +Z forward, PI = straight -Z backward) */
  readonly baseYaw: number;
  /** Extra outward splay added when standing on a flat horizontal floor */
  readonly flatExtraYaw: number;
  /** Small radial origin offset on the foot pad so toe bases never clump into one point */
  readonly padOffsetX: number;
  readonly padOffsetZ: number;
  /** Proximal phalanx length (bird-local meters) */
  readonly proxLen: number;
  /** Middle/distal phalanx length (bird-local meters) */
  readonly midLen: number;
  /** Curved keratin claw length */
  readonly clawLen: number;
  /** Toe shaft radius */
  readonly radius: number;
}

export interface ArticulatedToePose {
  readonly yaw: number;
  /** Proximal phalanx downward pitch around local +X (0 = flat horizontal, + = curled down around perch) */
  readonly proxPitch: number;
  /** Middle phalanx downward curl relative to proximal phalanx */
  readonly midPitch: number;
  /** Distal claw downward pitch relative to middle phalanx */
  readonly clawPitch: number;
}

/**
 * Returns anatomical multi-phalanx toe definitions for one foot (`side = -1` left, `+1` right).
 * Medial (inner) toe yaws stay anatomically restrained so left & right feet NEVER touch or cross x = 0,
 * while radial foot-pad origins ensure same-foot toes separate cleanly without clumping.
 * - Anisodactyl (Robin): 3 forward toes (inner, long middle, outer) + 1 rear hallux.
 * - Zygodactyl (Budgie & Cockatiel): 2 forward toes + 2 opposing rear toes.
 */
export function getArticulatedToeSpecs(
  side: -1 | 1,
  footType: AvianFootType,
): readonly ArticulatedToeSpec[] {
  if (footType === 'anisodactyl') {
    return [
      {
        isRear: false,
        baseYaw: -side * 0.31,
        flatExtraYaw: -side * 0.06,
        padOffsetX: -side * 0.0028,
        padOffsetZ: 0.0024,
        proxLen: 0.0112,
        midLen: 0.0102,
        clawLen: 0.0082,
        radius: 0.0019,
      },
      {
        isRear: false,
        baseYaw: side * 0.05,
        flatExtraYaw: side * 0.02,
        padOffsetX: side * 0.0004,
        padOffsetZ: 0.0032,
        proxLen: 0.0138,
        midLen: 0.0122,
        clawLen: 0.0092,
        radius: 0.0021,
      },
      {
        isRear: false,
        baseYaw: side * 0.46,
        flatExtraYaw: side * 0.12,
        padOffsetX: side * 0.003,
        padOffsetZ: 0.0022,
        proxLen: 0.0116,
        midLen: 0.0102,
        clawLen: 0.0082,
        radius: 0.0019,
      },
      {
        isRear: true,
        // Note: sin(PI - side * a) = +side * sin(a) — gentle outward anatomical offset so hallux clears middle toe on thin twigs/swings
        baseYaw: Math.PI - side * 0.28,
        flatExtraYaw: -side * 0.05,
        padOffsetX: side * 0.002,
        padOffsetZ: -0.0028,
        proxLen: 0.0118,
        midLen: 0.0098,
        clawLen: 0.009,
        radius: 0.0021,
      },
    ];
  }

  // Zygodactyl (Parrots: Budgie & Cockatiel): 2 strong forward + 2 strong rear opposing toes
  // Recall x = r * sin(yaw): for side=+1, sin(PI - 0.36) > 0 (outward), sin(PI + 0.20) < 0 (restrained inward).
  return [
    {
      isRear: false,
      baseYaw: -side * 0.21,
      flatExtraYaw: -side * 0.06,
      padOffsetX: -side * 0.0022,
      padOffsetZ: 0.0026,
      proxLen: 0.012,
      midLen: 0.0106,
      clawLen: 0.0086,
      radius: 0.0021,
    },
    {
      isRear: false,
      baseYaw: side * 0.36,
      flatExtraYaw: side * 0.12,
      padOffsetX: side * 0.0024,
      padOffsetZ: 0.0026,
      proxLen: 0.0136,
      midLen: 0.0116,
      clawLen: 0.0092,
      radius: 0.0022,
    },
    {
      isRear: true,
      baseYaw: Math.PI - side * 0.36,
      flatExtraYaw: -side * 0.12,
      padOffsetX: side * 0.0024,
      padOffsetZ: -0.0026,
      proxLen: 0.0124,
      midLen: 0.0108,
      clawLen: 0.0088,
      radius: 0.0021,
    },
    {
      isRear: true,
      baseYaw: Math.PI + side * 0.2,
      flatExtraYaw: side * 0.05,
      padOffsetX: -side * 0.0022,
      padOffsetZ: -0.0026,
      proxLen: 0.011,
      midLen: 0.0096,
      clawLen: 0.0084,
      radius: 0.002,
    },
  ];
}

export interface ToeContactKinematics {
  /** Middle knuckle Y position in bird-local space (surface top = 0.0) */
  readonly midJointY: number;
  /** Middle knuckle signed Z offset perpendicular to perch X axis */
  readonly midJointZPerp: number;
  /** Claw pivot Y position in bird-local space */
  readonly clawJointY: number;
  /** Claw pivot signed Z offset perpendicular to perch X axis */
  readonly clawJointZPerp: number;
  /** Curved keratin claw tip Y position in bird-local space */
  readonly clawTipY: number;
  /** Curved keratin claw tip signed Z offset perpendicular to perch X axis */
  readonly clawTipZPerp: number;
}

/**
 * Pure forward kinematics for one articulated 3-segment avian toe anchored at `(0, footY, footZ)`.
 * Matches the exact `windowBirdPlumage.ts` joint hierarchy & curved claw geometry (`[0, -0.34, 0.96] * clawLen`),
 * allowing deterministic mathematical verification of exact perch-cylinder wrap and flat-floor contact!
 */
export function evaluateToeContactKinematics(
  footY: number,
  spec: ArticulatedToeSpec,
  pose: ArticulatedToePose,
  footZ = 0,
): ToeContactKinematics {
  const cosYaw = Math.cos(pose.yaw);
  const t1 = pose.proxPitch;
  const r1 = spec.proxLen * Math.cos(t1);
  const y1 = footY - spec.proxLen * Math.sin(t1);

  const t2 = t1 + pose.midPitch;
  const r2 = r1 + spec.midLen * Math.cos(t2);
  const y2 = y1 - spec.midLen * Math.sin(t2);

  const t3 = t2 + pose.clawPitch;
  const clawLocalY = -0.34 * spec.clawLen;
  const clawLocalZ = 0.96 * spec.clawLen;
  const rTip = r2 + clawLocalZ * Math.cos(t3) + clawLocalY * Math.sin(t3);
  const yTip = y2 + clawLocalY * Math.cos(t3) - clawLocalZ * Math.sin(t3);

  return {
    midJointY: y1,
    midJointZPerp: footZ + r1 * cosYaw,
    clawJointY: y2,
    clawJointZPerp: footZ + r2 * cosYaw,
    clawTipY: yTip,
    clawTipZPerp: footZ + rTip * cosYaw,
  };
}

/**
 * Solves smooth, mathematically exact articulated toe phalanx joint angles based on
 * the real bird-local cylinder radius (`surfaceRadiusLocal`), ground flatness (`flatBlend`),
 * walking step lift, and flexor-tendon grip tightness:
 * - Perched on main dowel (`R = 0.01026`), swing (`R = 0.00821`), or brass bowl rim (`R = 0.00462`):
 *   solves analytic chord-tangent circle wrap around the cylinder cross-section along each toe's yaw,
 *   so every phalanx hugs the bar cleanly without floating or penetrating.
 * - Flat oiled-walnut tray floor (`flatBlend = 1`): phalanges lie flush horizontally on `y = 0`
 *   and curved claws pitch subtly so tips kiss `y = 0` without sinking below the floor, curling softly
 *   only when lifted during alternating steps.
 * - Mid-flight (`airborneBlend = 1`): toes relax organically half-curled beneath tucked legs.
 */
export function solveArticulatedToePose(
  spec: ArticulatedToeSpec,
  flatBlend: number,
  airborneBlend: number,
  stepLiftY = 0,
  surfaceGripTightness = 1,
  surfaceRadiusLocal?: number,
): ArticulatedToePose {
  const flat = Math.max(0, Math.min(1, flatBlend));
  const air = Math.max(0, Math.min(1, airborneBlend));
  const stepCurl = Math.max(0, Math.min(1, stepLiftY / 0.014));
  const grip = Math.max(0.75, Math.min(1.45, Number.isFinite(surfaceGripTightness) ? surfaceGripTightness : 1));
  const gripDelta = grip - 1;

  const yaw = spec.baseYaw + spec.flatExtraYaw * flat * (1 - air);

  // Analytic cylinder-tangent wrap for circular perches, swings & curved bowl rims
  const hasRadius = typeof surfaceRadiusLocal === 'number' && Number.isFinite(surfaceRadiusLocal) && surfaceRadiusLocal > 0.001;
  const barR = hasRadius ? surfaceRadiusLocal : 0.01026; // Default = exact main lower perch dowel radius
  // Slightly tighter effective wrap radius for thinner rims & deep covered sleep tendon lock,
  // safely floored so phalanges wrap crisply without self-intersecting on thin brass cup rims.
  const tendonTighten = 1 + Math.max(0, gripDelta) * 0.28;
  const cosPerp = Math.max(0.58, Math.abs(Math.cos(spec.baseYaw)));
  const rContact = Math.max(0.0086, (barR + spec.radius * 0.82) / tendonTighten) / cosPerp;

  const analyticProx = Math.min(0.82, Math.max(0.42, spec.proxLen / (2 * rContact)));
  const analyticMid = Math.min(1.04, Math.max(0.62, (spec.proxLen + spec.midLen) / (2 * rContact)));
  // Keratin claw geometry intrinsically curves downward by ~0.34 rad; add remainder to hug bar underside cleanly
  const analyticClaw = Math.min(
    0.56,
    Math.max(0.24, (spec.midLen + spec.clawLen * 0.45) / (2 * rContact) - 0.14 + Math.max(0, gripDelta) * 0.1),
  );

  // Subtle rear hallux tendon wrap compensation (hallux wraps firmly against front toes)
  const rearBoost = spec.isRear ? 1.03 : 1.0;
  const perchProx = analyticProx * rearBoost;
  const perchMid = analyticMid * rearBoost;
  const perchClaw = analyticClaw * rearBoost;

  // Flat horizontal walnut tray floor:
  // Proximal & middle phalanges rest flush along y = 0; claw tilts slightly up (-0.095 rad) to counter
  // its intrinsic downward curve so the sharp claw tip kisses y = 0.0 without poking through the tray!
  const flatProx = 0.016 + stepCurl * 0.24;
  const flatMid = 0.006 + stepCurl * 0.28;
  const flatClaw = -0.095 + stepCurl * 0.28;

  // Mid-flight tucked pose: relaxed organic half-grip beneath belly feathers
  const airProx = spec.isRear ? 0.46 : 0.5;
  const airMid = 0.6;
  const airClaw = 0.36;

  // Blend perch -> flat first, then blend toward airborne tuck
  const groundedProx = perchProx + (flatProx - perchProx) * flat;
  const groundedMid = perchMid + (flatMid - perchMid) * flat;
  const groundedClaw = perchClaw + (flatClaw - perchClaw) * flat;

  return {
    yaw,
    proxPitch: groundedProx + (airProx - groundedProx) * air,
    midPitch: groundedMid + (airMid - groundedMid) * air,
    clawPitch: groundedClaw + (airClaw - groundedClaw) * air,
  };
}

/**
 * Solves exact hardened 2-bone planar avian Z-stance leg IK in bird-local space so the toes
 * remain firmly anchored on top of either a circular wooden perch, hanging swing, curved bowl rim,
 * or the flat cage tray floor while the pelvis crouches, pitches forward to eat/drink, steps, sways,
 * or tucks into flight.
 *
 * Guarantees strict vertical ordering (`hipY > ankleY > footY`) and bounded bone lengths
 * so legs NEVER twist, invert, stretch awkwardly, or detach from the torso.
 */
export function solvePerchLegIK(
  side: -1 | 1,
  spacingX: number,
  restHipY: number,
  pelvisOffsetX: number,
  pelvisOffsetY: number,
  pelvisOffsetZ: number,
  airborneBlend: number,
  options?: PerchLegIKOptions,
): PerchLegIKResult {
  const safeAir = Math.max(0, Math.min(1, Number.isFinite(airborneBlend) ? airborneBlend : 0));
  const flatBlend = Math.max(0, Math.min(1, options?.flatBlend ?? 0));
  const torsoPitch = Math.max(-0.55, Math.min(0.7, options?.torsoPitch ?? 0));
  const stepLift = Math.max(0, Math.min(0.025, options?.stepLiftY ?? 0)) * (1 - safeAir);
  const stepZ = Math.max(-0.022, Math.min(0.022, options?.stepOffsetZ ?? 0)) * (1 - safeAir);
  const surfaceMode = options?.surfaceMode ?? (flatBlend > 0.5 ? 'floor' : 'perch');
  const surfacePitch = Math.max(-0.35, Math.min(0.35, options?.surfacePitch ?? 0)) * (1 - safeAir);
  const sleepLock = Math.max(0, Math.min(1, options?.sleepLock ?? 0)) * (1 - safeAir);

  // Wider stable stance on flat floor & bowl rims vs snug perch/swing grip,
  // with strict bilateral medial clearance so left & right legs/toes NEVER touch or intersect!
  const stanceExtra =
    surfaceMode === 'floor' || surfaceMode === 'flat'
      ? 0.18
      : surfaceMode === 'bowl-rim'
        ? 0.11
        : surfaceMode === 'swing'
          ? 0.06
          : 0.02;
  const baseSpacing = Math.max(0.0235, spacingX);
  const footSpacing = baseSpacing * (1 + Math.max(flatBlend * 0.18, stanceExtra) * (1 - safeAir));
  const footX = side * footSpacing;

  // Exact bird-local foot-pad vertical seat so pad sole (half-height ~0.00299) kisses y = 0.0 flush
  // on every surface — eliminating air gaps on wooden perch/swing/bowl-rim and walnut tray floor!
  const perchSeatY =
    surfaceMode === 'bowl-rim' ? 0.002 : surfaceMode === 'swing' ? 0.0022 : 0.0024;
  const floorSeatY = 0.0026;
  const baseFootY = perchSeatY + (floorSeatY - perchSeatY) * flatBlend;
  const footY = baseFootY + stepLift + safeAir * 0.026;
  // Center foot pad right over cylinder crown (z ≈ 0.0006) on perches/rims, or natural forward balance on flat floor
  const baseFootZ = 0.0006 + flatBlend * 0.0014;
  const footZ = baseFootZ + stepZ + Math.sin(surfacePitch) * 0.0036 - safeAir * 0.02;

  // Couple hip socket cleanly to torso pitch & covered sleep crouch so thighs stay nested inside belly
  const pitchHipShiftZ = -Math.sin(torsoPitch) * 0.009 * (1 - safeAir * 0.5) - Math.sin(surfacePitch) * 0.005;
  const pitchHipDropY = -(1 - Math.cos(torsoPitch)) * 0.004 - sleepLock * 0.005;

  // Preserve strict medial hip separation even during strong lateral sway/leaning so thighs NEVER collide!
  const clampedPelvisX = Math.max(-0.011, Math.min(0.011, pelvisOffsetX));
  const rawHipX = side * baseSpacing + clampedPelvisX;
  const minMedialHipX = Math.max(0.0165, baseSpacing * 0.68);
  const hipX = side > 0 ? Math.max(minMedialHipX, rawHipX) : Math.min(-minMedialHipX, rawHipX);

  const rawHipY = restHipY + pelvisOffsetY + pitchHipDropY;
  // Strictly keep hip above foot + safe minimum clearance to prevent IK collapse/inversion
  const minHipY = Math.max(0.024, footY + 0.019);
  const hipY = Math.max(minHipY, Math.min(restHipY * 1.18, rawHipY));
  const hipZ = -0.008 + Math.max(-0.016, Math.min(0.016, pelvisOffsetZ)) + pitchHipShiftZ;

  // Two-bone segment lengths derived from rest Z-stance proportions
  const restAnkleY = restHipY * 0.54;
  const restAnkleZ = -0.022;
  const lUpper = Math.hypot(restHipY - restAnkleY, -0.008 - restAnkleZ);
  const lLower = Math.hypot(restAnkleY - 0.0034, restAnkleZ - 0.002);

  // Solve 2D triangle in YZ plane from foot (footZ, footY) to hip (hipZ, hipY),
  // choosing the backward (-Z) ankle solution for authentic avian Z-stance!
  const dz = hipZ - footZ;
  const dy = Math.max(0.012, hipY - footY);
  const rawDist = Math.hypot(dz, dy);
  const minDist = Math.max(0.014, Math.abs(lUpper - lLower) + 0.003);
  const maxDist = lUpper + lLower - 0.002;
  const dist = Math.max(minDist, Math.min(maxDist, rawDist));

  const cosLower = Math.max(
    -0.94,
    Math.min(0.94, (lLower * lLower + dist * dist - lUpper * lUpper) / (2 * lLower * dist)),
  );
  const angleToHip = Math.atan2(dy, dz); // angle in Z-Y plane (0 = +Z, PI/2 = +Y)
  const bendAngle = Math.acos(cosLower);
  // Adding bendAngle swings the ankle toward -Z (backward avian intertarsal joint)
  const ankleAngle = angleToHip + bendAngle;

  let ankleZ = footZ + Math.cos(ankleAngle) * lLower;
  let ankleY = footY + Math.sin(ankleAngle) * lLower;
  // Guarantee strict non-degenerate vertical ordering (footY < ankleY < hipY) so limb quaternions NEVER flip
  const minAnkleY = footY + 0.006;
  const maxAnkleY = hipY - 0.006;
  if (ankleY < minAnkleY) {
    ankleY = minAnkleY;
  } else if (ankleY > maxAnkleY) {
    ankleY = maxAnkleY;
  }
  // Keep ankle subtly behind midpoint in Z for clean avian Z-knee silhouette
  if (ankleZ > Math.min(hipZ, footZ) + 0.002) {
    ankleZ = Math.min(hipZ, footZ) - 0.006;
  }
  const rawAnkleX = (hipX * 0.54 + footX * 0.46) * 0.99;
  const minMedialAnkleX = Math.max(0.0165, baseSpacing * 0.72);
  const ankleX =
    side > 0 ? Math.max(minMedialAnkleX, rawAnkleX) : Math.min(-minMedialAnkleX, rawAnkleX);

  // Compute segment pitch angles relative to straight-down (-Y) rest axis
  const upperDy = Math.max(0.006, hipY - ankleY);
  const upperDz = hipZ - ankleZ;
  const thighPitch = Math.atan2(upperDz, upperDy);

  const lowerDy = Math.max(0.006, ankleY - footY);
  const lowerDz = ankleZ - footZ;
  const anklePitch = Math.atan2(lowerDz, lowerDy) - thighPitch;

  const thighRoll = Math.atan2(hipX - footX, Math.max(0.018, hipY - footY)) * 0.58;

  return {
    thighPitch,
    thighRoll,
    anklePitch,
    anklePos: [ankleX, ankleY, ankleZ],
    hipPos: [hipX, hipY, hipZ],
    footPos: [footX, footY, footZ],
  };
}

export interface BilateralFootClearanceReport {
  /** Minimum surface-to-surface 3D clearance between any left-foot toe joint/tip and right-foot toe joint/tip */
  readonly minBilateralToeClearance: number;
  /** Minimum surface-to-surface 3D clearance between left & right ankle/hip/foot centers */
  readonly minBilateralJointClearance: number;
  /** Minimum surface-to-surface 3D clearance between adjacent toes on the same foot (distal/tip joints) */
  readonly minSameFootToeClearance: number;
  readonly hasInterpenetration: boolean;
}

/**
 * Pure deterministic clearance verifier proving left & right legs, ankles, feet, and toes
 * NEVER touch or interpenetrate across perched, flat-floor, walking, leaning, and airborne states.
 */
export function evaluateBilateralFootClearance(
  footType: AvianFootType,
  spacingX: number,
  restHipY: number,
  pelvisOffsetX: number,
  pelvisOffsetY: number,
  pelvisOffsetZ: number,
  airborneBlend: number,
  options?: PerchLegIKOptions & { surfaceRadiusLocal?: number; surfaceGripTightness?: number },
): BilateralFootClearanceReport {
  const leftIK = solvePerchLegIK(-1, spacingX, restHipY, pelvisOffsetX, pelvisOffsetY, pelvisOffsetZ, airborneBlend, options);
  const rightIK = solvePerchLegIK(1, spacingX, restHipY, pelvisOffsetX, pelvisOffsetY, pelvisOffsetZ, airborneBlend, options);

  const dist3 = (a: readonly [number, number, number], b: readonly [number, number, number]) =>
    Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

  // Joint clearance subtracting shaft/joint radii (ankle 0.0049, foot pad 0.0048, thigh 0.014)
  const minBilateralJointClearance = Math.min(
    dist3(leftIK.footPos, rightIK.footPos) - 0.0096,
    dist3(leftIK.anklePos, rightIK.anklePos) - 0.0098,
    dist3(leftIK.hipPos, rightIK.hipPos) - 0.022,
  );

  const sampleFootPoints = (side: -1 | 1, ik: PerchLegIKResult) => {
    const specs = getArticulatedToeSpecs(side, footType);
    const flatBlend = options?.flatBlend ?? 0;
    const stepLift = options?.stepLiftY ?? 0;
    const grip = options?.surfaceGripTightness ?? 1;
    const surfR = options?.surfaceRadiusLocal;

    return specs.map((spec) => {
      const pose = solveArticulatedToePose(spec, flatBlend, airborneBlend, stepLift, grip, surfR);
      const sinYaw = Math.sin(pose.yaw);
      const cosYaw = Math.cos(pose.yaw);
      const ox = ik.footPos[0] + spec.padOffsetX;
      const oy = ik.footPos[1];
      const oz = ik.footPos[2] + spec.padOffsetZ;

      const t1 = pose.proxPitch;
      const r1 = spec.proxLen * Math.cos(t1);
      const p1: [number, number, number] = [ox + r1 * sinYaw, oy - spec.proxLen * Math.sin(t1), oz + r1 * cosYaw];

      const t2 = t1 + pose.midPitch;
      const r2 = r1 + spec.midLen * Math.cos(t2);
      const p2: [number, number, number] = [ox + r2 * sinYaw, p1[1] - spec.midLen * Math.sin(t2), oz + r2 * cosYaw];

      const t3 = t2 + pose.clawPitch;
      const clawLocalY = -0.34 * spec.clawLen;
      const clawLocalZ = 0.96 * spec.clawLen;
      const rTip = r2 + clawLocalZ * Math.cos(t3) + clawLocalY * Math.sin(t3);
      const pTip: [number, number, number] = [
        ox + rTip * sinYaw,
        p2[1] + clawLocalY * Math.cos(t3) - clawLocalZ * Math.sin(t3),
        oz + rTip * cosYaw,
      ];
      return { radius: spec.radius, pts: [p1, p2, pTip] };
    });
  };

  const leftToes = sampleFootPoints(-1, leftIK);
  const rightToes = sampleFootPoints(1, rightIK);

  let minBilateralToeClearance = Infinity;
  for (const lt of leftToes) {
    for (const rt of rightToes) {
      const radSum = lt.radius + rt.radius;
      for (const lp of lt.pts) {
        for (const rp of rt.pts) {
          const c = dist3(lp, rp) - radSum;
          if (c < minBilateralToeClearance) minBilateralToeClearance = c;
        }
      }
    }
  }

  let minSameFootToeClearance = Infinity;
  for (const footToes of [leftToes, rightToes]) {
    for (let i = 0; i < footToes.length; i++) {
      for (let j = i + 1; j < footToes.length; j++) {
        const radSum = footToes[i].radius + footToes[j].radius;
        // Check distal middle joint and claw tips for same-foot separation
        for (let k = 1; k < 3; k++) {
          const c = dist3(footToes[i].pts[k], footToes[j].pts[k]) - radSum;
          if (c < minSameFootToeClearance) minSameFootToeClearance = c;
        }
      }
    }
  }

  return {
    minBilateralToeClearance,
    minBilateralJointClearance,
    minSameFootToeClearance,
    hasInterpenetration:
      minBilateralToeClearance <= 0 ||
      minBilateralJointClearance <= 0 ||
      minSameFootToeClearance <= 0,
  };
}

// ============================================================================
// NON-INTERPENETRATING WING FEATHER SHINGLE LAYER LAYOUT & FLANK CLEARANCE
// ============================================================================

export interface WingFeatherBladePlacement {
  readonly index: number;
  readonly posX: number;
  readonly posY: number;
  readonly posZ: number;
  readonly foldYaw: number;
  readonly flyYaw: number;
  readonly pitchX: number;
  readonly rollZ: number;
  readonly scaleX: number;
  readonly scaleZ: number;
}

export interface WingFeatherLayerLayout {
  readonly coverts: readonly WingFeatherBladePlacement[];
  readonly secondaries: readonly WingFeatherBladePlacement[];
  readonly primaries: readonly WingFeatherBladePlacement[];
  readonly alula: {
    readonly posX: number;
    readonly posY: number;
    readonly posZ: number;
    readonly foldYaw: number;
    readonly pitchX: number;
  };
  /** Minimum normal/Y gap between adjacent feather tiers so zero blades z-fight or slice through each other */
  readonly minTierVerticalGap: number;
  /** Minimum intra-tier normal/Y step between overlapping shingle blades */
  readonly minBladeStepGap: number;
}

/**
 * Computes strictly staggered roof-shingle 3D feather placements across covert (top),
 * secondary (middle), primary (lower), and alula (leading wrist) feather tracts so
 * wing feather textures NEVER clip into one another or z-fight when folded, unfurling, or flapping!
 */
export function computeWingFeatherLayerLayout(
  side: -1 | 1,
  span1: number,
  span2: number,
  chord: number,
): WingFeatherLayerLayout {
  // Strictly separated outward Y-elevation strata in wing-local space (+Y = dorsal/outer flank when folded),
  // densely stacked so volumetric 3D feather blades read as one plush cohesive wing with ZERO air-slat gaps
  // AND strictly >= 0.0024m tier clearance so zero blades ever clip into the torso flank or z-fight:
  //   Alula:       y = +0.0110
  //   Coverts:     y = +0.0092 .. +0.0070 (5 blades, step -0.00055)
  //   Secondaries: y = +0.0044 .. +0.00165 (6 blades, step -0.00055) -> gap = 0.0026 below coverts!
  //   Primaries:   y = -0.00095 .. -0.00425 (7 blades, step -0.00055) -> gap = 0.0026 below secondaries!
  const stepY = 0.00055;

  const coverts: WingFeatherBladePlacement[] = [];
  for (let i = 0; i < 5; i++) {
    const t = i / 4;
    coverts.push({
      index: i,
      posX: side * (0.003 + t * span1 * 0.82),
      posY: 0.0092 - i * stepY,
      posZ: -chord * 0.015 - t * 0.0035,
      foldYaw: -side * (1.44 + t * 0.045),
      flyYaw: -side * (0.08 + t * 0.2),
      pitchX: 0.028 + t * 0.01,
      rollZ: side * (0.02 + t * 0.014),
      scaleX: 0.98 - t * 0.05,
      scaleZ: 0.94 + t * 0.08,
    });
  }

  const secondaries: WingFeatherBladePlacement[] = [];
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    secondaries.push({
      index: i,
      posX: side * (0.0015 + t * span2 * 0.86),
      posY: 0.0044 - i * stepY,
      posZ: -chord * 0.045 - t * 0.0045,
      foldYaw: -side * (1.46 + t * 0.045),
      flyYaw: -side * (0.07 + t * 0.32),
      pitchX: 0.022 + t * 0.01,
      rollZ: side * (0.018 + t * 0.014),
      scaleX: 0.98 - t * 0.04,
      scaleZ: 0.9 + t * 0.14,
    });
  }

  const primaries: WingFeatherBladePlacement[] = [];
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    const lenMul = 0.8 + Math.sin(t * Math.PI * 0.84 + 0.24) * 0.24;
    primaries.push({
      index: i,
      posX: side * (0.001 + t * 0.0085),
      posY: -0.00095 - i * stepY,
      posZ: -chord * 0.025 + t * 0.005,
      foldYaw: -side * (1.49 + t * 0.04),
      flyYaw: -side * (0.44 + t * 1.04),
      pitchX: 0.016 + t * 0.01,
      rollZ: side * (0.016 + t * 0.012),
      scaleX: 0.98 - t * 0.12,
      scaleZ: lenMul,
    });
  }

  const lowestCovertY = coverts[coverts.length - 1].posY;
  const highestSecondaryY = secondaries[0].posY;
  const lowestSecondaryY = secondaries[secondaries.length - 1].posY;
  const highestPrimaryY = primaries[0].posY;

  return {
    coverts,
    secondaries,
    primaries,
    alula: {
      posX: side * 0.0018,
      posY: 0.011,
      posZ: chord * 0.125,
      foldYaw: -side * 1.46,
      pitchX: 0.03,
    },
    minTierVerticalGap: Math.min(lowestCovertY - highestSecondaryY, lowestSecondaryY - highestPrimaryY),
    minBladeStepGap: stepY,
  };
}

export interface WingFlankClearanceReport {
  /** Minimum lateral clearance (meters) between covert inner surface and mid-upper torso flank + fur */
  readonly covertFlankClearance: number;
  /** Minimum lateral clearance (meters) between secondary inner surface and mid-lower torso flank + fur */
  readonly secondaryFlankClearance: number;
  /** Minimum lateral clearance (meters) between primary inner surface and tapered lower rump + fur */
  readonly primaryFlankClearance: number;
  readonly hasTorsoClipping: boolean;
}

/**
 * Pure deterministic geometric clearance verifier proving that folded volumetric 3D wings
 * (coverts, secondaries, primaries) remain strictly outside the sculpted torso flank + fur shell
 * envelope in perched and fluffed states so wing textures never jam or clip into the body.
 */
export function evaluateWingFlankClearance(params: {
  shoulderX: number;
  torsoMidFlankX: number;
  torsoLowerFlankX: number;
  torsoRumpFlankX: number;
  furLength: number;
  fluffAmount: number;
  bladeHalfThickness?: number;
}): WingFlankClearanceReport {
  const layout = computeWingFeatherLayerLayout(1, 0.044, 0.042, 0.055);
  const fluff = Math.max(0, Math.min(1, params.fluffAmount));
  const bladeVentralHalf = params.bladeHalfThickness ?? 0.0014;
  // Adaptive wing outward shift tracks torso fluff lift smoothly (matching windowBirdRig.ts)
  const effectiveShoulderX = Math.abs(params.shoulderX) + fluff * 0.0024;
  const furExt = params.furLength * (1 + fluff * 0.45);

  const lowestCovert = layout.coverts[layout.coverts.length - 1].posY;
  const lowestSecondary = layout.secondaries[layout.secondaries.length - 1].posY;
  const lowestPrimary = layout.primaries[layout.primaries.length - 1].posY;

  const covertFlankClearance =
    effectiveShoulderX + lowestCovert - bladeVentralHalf - (params.torsoMidFlankX + furExt);
  const secondaryFlankClearance =
    effectiveShoulderX + lowestSecondary - bladeVentralHalf - (params.torsoLowerFlankX + furExt);
  const primaryFlankClearance =
    effectiveShoulderX + lowestPrimary - bladeVentralHalf - (params.torsoRumpFlankX + furExt);

  return {
    covertFlankClearance,
    secondaryFlankClearance,
    primaryFlankClearance,
    hasTorsoClipping:
      covertFlankClearance <= 0 || secondaryFlankClearance <= 0 || primaryFlankClearance <= 0,
  };
}

// ============================================================================
// DIRECT 3D TACTILE PETTING ENGINE (CURSOR / FINGER STROKING ON THE BIRD)
// ============================================================================

export interface DirectPettingState {
  active: boolean;
  zone: BirdPetZone;
  /** Smoothed bliss intensity 0..1 driving closed eyes, purring fluff & cheek lean */
  bliss: number;
  /** Normalized stroke position on the bird (-1..+1 X, -1..+1 Y) */
  contactX: number;
  contactY: number;
  /** Smoothed stroke velocity (for playful head lean & feather shimmer) */
  strokeSpeed: number;
  /** Accumulated stroke travel distance since last care credit */
  accumulatedStroke: number;
  /** Total petting sessions / credits granted via direct stroking */
  directPetCredits: number;
  /** Cooldown timer (sec) between care stat awards so petting feels generous yet clean */
  creditCooldown: number;
  /** Subtle rhythmic purr/chatter oscillator phase while petted */
  purrPhase: number;
}

export function createDirectPettingState(): DirectPettingState {
  return {
    active: false,
    zone: 'head',
    bliss: 0,
    contactX: 0,
    contactY: 0.4,
    strokeSpeed: 0,
    accumulatedStroke: 0,
    directPetCredits: 0,
    creditCooldown: 0,
    purrPhase: 0,
  };
}

/**
 * Classifies which anatomical zone of the bird the user is stroking based on
 * normalized local hit coordinates on the bird proxy (`localX` in -1..1, `localY` in -1..1).
 */
export function classifyBirdPetZone(localX: number, localY: number): BirdPetZone {
  if (localY >= 0.34) {
    return Math.abs(localX) > 0.36 ? 'cheek' : 'head';
  }
  if (localY >= -0.35) {
    return Math.abs(localX) > 0.48 ? 'back' : 'chest';
  }
  return 'chest';
}

export interface DirectPetStrokeResult {
  /** True when this stroke crossed the threshold to award an affection care boost */
  readonly awardedCareCredit: boolean;
  readonly zone: BirdPetZone;
  readonly bliss: number;
}

/**
 * Feeds a live pointer/touch stroke coordinate on the bird into the tactile petting state.
 * Smoothly raises bliss, updates the lean target, and periodically emits a care-credit signal.
 */
export function applyDirectPetStroke(
  state: DirectPettingState,
  localX: number,
  localY: number,
  deltaDist: number,
): DirectPetStrokeResult {
  const clampedX = Math.max(-1, Math.min(1, Number.isFinite(localX) ? localX : 0));
  const clampedY = Math.max(-1, Math.min(1, Number.isFinite(localY) ? localY : 0));
  const safeDist = Math.max(0, Math.min(0.6, Number.isFinite(deltaDist) ? deltaDist : 0));

  state.active = true;
  state.zone = classifyBirdPetZone(clampedX, clampedY);
  state.contactX = state.contactX * 0.55 + clampedX * 0.45;
  state.contactY = state.contactY * 0.55 + clampedY * 0.45;
  state.strokeSpeed = Math.min(1, state.strokeSpeed * 0.6 + safeDist * 5.2);
  state.bliss = Math.min(1, state.bliss + 0.16 + safeDist * 2.2);
  state.accumulatedStroke += safeDist + 0.025;

  let awardedCareCredit = false;
  if (state.creditCooldown <= 0 && state.accumulatedStroke >= 0.24) {
    state.accumulatedStroke = 0;
    state.creditCooldown = 1.65;
    state.directPetCredits += 1;
    awardedCareCredit = true;
  }

  return {
    awardedCareCredit,
    zone: state.zone,
    bliss: state.bliss,
  };
}

export function endDirectPetStroke(state: DirectPettingState): void {
  state.active = false;
  state.accumulatedStroke = 0;
}

export function stepDirectPettingState(
  state: DirectPettingState,
  dt: number,
  reducedMotion: boolean,
  covered: boolean,
): void {
  if (!Number.isFinite(dt) || dt <= 0) return;
  const safeDt = Math.min(dt, 0.2);

  if (covered) {
    state.active = false;
    state.bliss = 0;
    state.strokeSpeed = 0;
    return;
  }

  if (state.creditCooldown > 0) {
    state.creditCooldown = Math.max(0, state.creditCooldown - safeDt);
  }

  if (state.active) {
    state.purrPhase += safeDt * (reducedMotion ? 0 : 8.5);
    state.bliss = Math.min(1, state.bliss + safeDt * 0.65);
    state.strokeSpeed = Math.max(0, state.strokeSpeed - safeDt * 1.4);
  } else {
    state.bliss = Math.max(0, state.bliss - safeDt * 0.72);
    state.strokeSpeed = Math.max(0, state.strokeSpeed - safeDt * 2.6);
    if (state.bliss > 0.01 && !reducedMotion) {
      state.purrPhase += safeDt * 5.0;
    }
  }
}

// ============================================================================
// LIVELY MULTI-BEHAVIOR AVIAN SKELETON CONTROLLER
// ============================================================================

export type AvianSkeletalGesture =
  | 'idle'
  | 'saccade'
  | 'curious-tilt'
  | 'wing-stretch'
  | 'ruffle-shake'
  | 'preen-wing'
  | 'happy-bounce'
  | 'wing-shrug-settle'
  | 'beak-wipe'
  | 'double-take-listen'
  | 'sing-trill-idle';

export type BirdInteractionKind =
  | 'greet-uncover'
  | 'feed-excited'
  | 'pet-touch'
  | 'drink-refresh'
  | 'zone-command'
  | 'species-hello';

export interface AvianSkeletonAnimState {
  elapsed: number;
  gesture: AvianSkeletalGesture;
  gestureElapsed: number;
  gestureDuration: number;
  gestureCooldown: number;
  /** Side for asymmetric gestures like wing stretch or preening (-1 left, +1 right) */
  gestureSide: -1 | 1;
  /** Immediate user-interaction facial/wing/eye expression burst */
  interactionKind: BirdInteractionKind | null;
  interactionElapsed: number;
  interactionDuration: number;
  /** Crisp bird-like saccade gaze targets */
  gazeYaw: number;
  gazePitch: number;
  gazeRoll: number;
  targetGazeYaw: number;
  targetGazePitch: number;
  targetGazeRoll: number;
  saccadeTimer: number;
  /** Independent live eyeball micro-saccade tracking inside orbital sockets */
  eyeSaccadeYaw: number;
  eyeSaccadePitch: number;
  targetEyeSaccadeYaw: number;
  targetEyeSaccadePitch: number;
  eyeMicroTimer: number;
  /** Periodic quick translucent nictitating-membrane sweep timer */
  nictitatingTimer: number;
  nictitatingElapsed: number;
  /** Biological gaze-shift blink reflex triggered when head snaps to a new angle */
  saccadeBlinkElapsed: number;
  /** Smoothed user cursor look-at offset (-1..+1 X/Y) + active weight 0..1 */
  cursorLookX: number;
  cursorLookY: number;
  cursorLookWeight: number;
  /** Continuous subtle tail flick timer (classic songbird/robin tail flick) */
  tailFlickTimer: number;
  tailFlickElapsed: number;
  rng: number;
  gestureCount: number;
}

export interface AvianSkeletalPose {
  /** Pelvis/root translation offsets (meters in bird-local space) for real crouching & sway */
  readonly pelvisX: number;
  readonly pelvisY: number;
  readonly pelvisZ: number;
  /** Pelvis & spine rotations */
  readonly spinePitch: number;
  readonly spineYaw: number;
  readonly spineRoll: number;
  /** Dedicated cervical neck bone (S-curve bridge between spine and head) */
  readonly neckPitch: number;
  readonly neckYaw: number;
  readonly neckRoll: number;
  /** Head bone rotation relative to neck */
  readonly headPitch: number;
  readonly headYaw: number;
  readonly headRoll: number;
  /** Articulated lower beak jaw opening (radians, 0 = closed, 0.36 = full song/yawn/chatter) */
  readonly beakOpen: number;
  /** Subtle authentic avian cranial kinesis upward tilt of upper beak on wide chirps/yawns (radians) */
  readonly upperBeakMicroTilt: number;
  /** Subtle lateral seed-hulling / contented beak-grinding yaw (radians) */
  readonly jawGrind: number;
  /** Expressive fleshy tongue pulse when singing/chattering (0..1) */
  readonly tongueBob: number;
  /** Subtle throat/chin feather ruff pulse synchronized with vocal syllables (0..1) */
  readonly throatPulse: number;
  /** Subtle facial cheek-muff & lore feather puff during singing & contented cooing (0..1) */
  readonly cheekPuff: number;
  /** Subtle independent eyeball gaze offsets inside socket (radians) */
  readonly eyeSaccadeYaw: number;
  readonly eyeSaccadePitch: number;
  /** Gaze-coupled upper eyelid tracking offset (-0.18 up .. +0.16 down) so eyes never look stiff */
  readonly upperLidFollow: number;
  /** Translucent inner third-eyelid sweep progress (0 = open, 1 = swept across cornea) */
  readonly nictitatingBlink: number;
  /** Warm lower-lid rising smiling eye squint during petting bliss, singing & affectionate greetings (0..1) */
  readonly happyEyeSquint: number;
  /** Alert wide-eyed opening when suddenly noticing cursor or cage command (0..1) */
  readonly eyeAlertOpen: number;
  /** Independent left/right 2-joint wing articulation (shoulder spread + elbow/primary fan) */
  readonly leftWingSpread: number;
  readonly leftWingExtend: number;
  readonly rightWingSpread: number;
  readonly rightWingExtend: number;
  /** Subtle leading-edge alula (thumb feather) flare during flutters & wing stretches (0..1) */
  readonly alulaFlare: number;
  /** Subtle vertical shoulder shrug & breathing micro-lift of folded wings (bird-local meters) */
  readonly wingShrugY: number;
  /** Subtle feather-blade ripple cascade during wing shrugs, ruffles, stretches & trills */
  readonly wingRipple: number;
  /** Tail pitch, lateral wag & dynamic fan spread during stretches, ruffles & bounces */
  readonly tailPitch: number;
  readonly tailYaw: number;
  readonly tailSpreadExtra: number;
  /** Crest raise (-0.4 tucked in sleep/bliss .. +0.75 perked alert) */
  readonly crestRaise: number;
  /** Extra feather fluff 0..1 from petting/ruffling/singing */
  readonly extraFluff: number;
  /** Extra eyelid closure 0..1 (blissful close, gaze-shift blink, or crisp interaction double-blink) */
  readonly extraBlink: number;
  /** Breath chest expansion multiplier */
  readonly chestBreath: number;
}

export interface AvianVocalMimicry {
  readonly beakOpen: number;
  readonly upperBeakMicroTilt: number;
  readonly jawGrind: number;
  readonly tongueBob: number;
  readonly throatPulse: number;
  readonly cheekPuff: number;
  readonly vocalEyeSquint: number;
  readonly vocalTailPump: number;
  readonly vocalHeadLift: number;
  readonly vocalNeckLift: number;
  readonly vocalCrestPulse: number;
  readonly vocalChestPulse: number;
}

/**
 * Generates authentic species-specific singing beak, tongue, cranial-kinesis, throat-ruff,
 * and singing-posture mimicry synchronized to live audio vocal intensity:
 * - `robin`: liquid melodic cascading warbles with expressive open-throat syllables & skyward head lift.
 * - `budgie`: brisk sparkling chatter bursts, agile tongue flicks & playful tiny mandible clicks.
 * - `cockatiel`: clear rounded whistle holds with gentle vibrato, pulsing throat ruff & rhythmic crest lift.
 */
export function evaluateAvianVocalMimicry(
  species: WindowBirdSpeciesId,
  t: number,
  vocalIntensity: number,
): AvianVocalMimicry {
  const vocal = Math.max(0, Math.min(1, Number.isFinite(vocalIntensity) ? vocalIntensity : 0));
  if (vocal <= 0.03) {
    return {
      beakOpen: 0,
      upperBeakMicroTilt: 0,
      jawGrind: 0,
      tongueBob: 0,
      throatPulse: 0,
      cheekPuff: 0,
      vocalEyeSquint: 0,
      vocalTailPump: 0,
      vocalHeadLift: 0,
      vocalNeckLift: 0,
      vocalCrestPulse: 0,
      vocalChestPulse: 0,
    };
  }

  if (species === 'budgie') {
    // Rapid sparkling budgie chatter bursts with crisp syllable pauses, agile tongue flicks & playful mandible clicks
    const burst = 0.22 + 0.78 * Math.pow(Math.max(0, Math.sin(t * 6.8)), 0.55);
    const trill =
      (0.24 + 0.52 * Math.abs(Math.sin(t * 24.0)) + 0.24 * Math.abs(Math.sin(t * 37.5))) * burst;
    const chatter = Math.min(1, trill * Math.pow(vocal, 0.72));
    const tongueFlick = Math.min(1, (0.35 + 0.65 * Math.abs(Math.sin(t * 30.0))) * Math.pow(vocal, 0.75));
    return {
      beakOpen: Math.min(0.44, chatter * 0.42),
      upperBeakMicroTilt: Math.min(0.092, chatter * 0.088),
      jawGrind: Math.sin(t * 21.0) * 0.044 * vocal * (1 - chatter * 0.35),
      tongueBob: tongueFlick,
      throatPulse: Math.min(1, chatter * 1.25),
      cheekPuff: Math.min(1, (0.38 + 0.62 * chatter) * vocal),
      vocalEyeSquint: Math.min(0.42, chatter * 0.34 * vocal),
      vocalTailPump: -chatter * 0.11,
      vocalHeadLift: vocal * (0.12 + 0.07 * Math.sin(t * 11.5)),
      vocalNeckLift: vocal * 0.11,
      vocalCrestPulse: chatter * 0.18,
      vocalChestPulse: chatter * 0.036,
    };
  }

  if (species === 'cockatiel') {
    // Melodic rounded cockatiel whistles: distinct held musical notes + smooth vibrato + rhythmic crest & throat pulse
    const noteGate = Math.pow(0.5 + 0.5 * Math.sin(t * 5.2), 0.65);
    const vibrato = 0.76 + 0.24 * Math.sin(t * 15.5);
    const whistleEnv = Math.min(1, (0.26 + 0.74 * noteGate * vibrato) * Math.pow(vocal, 0.72));
    return {
      beakOpen: Math.min(0.42, whistleEnv * 0.39),
      upperBeakMicroTilt: Math.min(0.086, whistleEnv * 0.082),
      jawGrind: 0,
      tongueBob: Math.min(1, (0.38 + 0.42 * noteGate + 0.2 * Math.abs(Math.sin(t * 15.5))) * Math.pow(vocal, 0.75)),
      throatPulse: Math.min(1, whistleEnv * 1.3),
      cheekPuff: Math.min(1, (0.42 + 0.58 * noteGate) * vocal),
      vocalEyeSquint: Math.min(0.52, noteGate * 0.46 * vocal),
      vocalTailPump: -whistleEnv * 0.12,
      vocalHeadLift: vocal * (0.16 + 0.07 * noteGate),
      vocalNeckLift: vocal * 0.15,
      vocalCrestPulse: whistleEnv * 0.32,
      vocalChestPulse: whistleEnv * 0.044,
    };
  }

  // European Robin: lyrical fluid cascading songbird warbles with wide open-throat syllables, soaring head lift & blissful high notes
  const phraseCadence = 0.28 + 0.72 * Math.pow(Math.abs(Math.sin(t * 4.2 + 0.4)), 0.65);
  const syllable =
    0.22 + 0.52 * Math.pow(Math.abs(Math.sin(t * 14.8)), 0.78) + 0.26 * Math.abs(Math.sin(t * 23.4));
  const warble = Math.min(1, syllable * phraseCadence * Math.pow(vocal, 0.7));
  return {
    beakOpen: Math.min(0.54, warble * 0.52),
    upperBeakMicroTilt: Math.min(0.118, warble * 0.112),
    jawGrind: 0,
    tongueBob: Math.min(1, (0.4 + 0.6 * Math.abs(Math.sin(t * 20.5))) * Math.pow(vocal, 0.74)),
    throatPulse: Math.min(1, warble * 1.35),
    cheekPuff: Math.min(1, (0.36 + 0.64 * warble) * vocal),
    vocalEyeSquint: Math.min(0.48, Math.max(0, warble - 0.35) * 0.72 * vocal),
    vocalTailPump: -warble * 0.14,
    vocalHeadLift: vocal * (0.19 + 0.09 * phraseCadence),
    vocalNeckLift: vocal * 0.16,
    vocalCrestPulse: warble * 0.2,
    vocalChestPulse: warble * 0.048,
  };
}

function nextSkeletonRand(s: AvianSkeletonAnimState): number {
  s.rng = (Math.imul(s.rng, 1664525) + 1013904223) >>> 0;
  return s.rng / 4294967296;
}

function randBetween(s: AvianSkeletonAnimState, a: number, b: number): number {
  return a + (b - a) * nextSkeletonRand(s);
}

function smooth01(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function expApproach(curr: number, target: number, rate: number, dt: number): number {
  return curr + (target - curr) * (1 - Math.exp(-rate * dt));
}

export function createAvianSkeletonAnimState(seed = 20260917): AvianSkeletonAnimState {
  return {
    elapsed: 0,
    gesture: 'idle',
    gestureElapsed: 0,
    gestureDuration: 0,
    gestureCooldown: 1.2, // Starts feeling alive within ~1.2 seconds!
    gestureSide: 1,
    interactionKind: null,
    interactionElapsed: 0,
    interactionDuration: 0,
    gazeYaw: 0.14,
    gazePitch: -0.02,
    gazeRoll: 0.04,
    targetGazeYaw: 0.14,
    targetGazePitch: -0.02,
    targetGazeRoll: 0.04,
    saccadeTimer: 0.9,
    eyeSaccadeYaw: 0,
    eyeSaccadePitch: 0,
    targetEyeSaccadeYaw: 0,
    targetEyeSaccadePitch: 0,
    eyeMicroTimer: 0.55,
    nictitatingTimer: 2.8,
    nictitatingElapsed: -1,
    saccadeBlinkElapsed: -1,
    cursorLookX: 0,
    cursorLookY: 0,
    cursorLookWeight: 0,
    tailFlickTimer: 2.2,
    tailFlickElapsed: -1,
    rng: seed >>> 0 || 1,
    gestureCount: 0,
  };
}

/**
 * Triggers an immediate, lively facial/wing/eye expression burst when the user interacts with the bird
 * (uncovering the cage, feeding, petting, refreshing water, clicking a cage zone, or switching species).
 */
export function triggerAvianInteractionExpression(
  state: AvianSkeletonAnimState,
  kind: BirdInteractionKind,
  reducedMotion = false,
): void {
  if (reducedMotion) return;
  state.interactionKind = kind;
  state.interactionElapsed = 0;
  if (kind === 'greet-uncover') {
    state.interactionDuration = 1.6;
    state.nictitatingElapsed = 0;
  } else if (kind === 'feed-excited') {
    state.interactionDuration = 1.45;
  } else if (kind === 'pet-touch') {
    state.interactionDuration = 1.3;
    state.nictitatingElapsed = 0;
  } else if (kind === 'drink-refresh') {
    state.interactionDuration = 1.35;
    state.nictitatingElapsed = 0;
  } else if (kind === 'zone-command') {
    state.interactionDuration = 0.9;
  } else {
    state.interactionDuration = 1.35;
    state.nictitatingElapsed = 0;
  }
}

export function setAvianCursorLookTarget(
  state: AvianSkeletonAnimState,
  normX: number,
  normY: number,
  active: boolean,
): void {
  if (active && Number.isFinite(normX) && Number.isFinite(normY)) {
    state.cursorLookX = Math.max(-1, Math.min(1, normX));
    state.cursorLookY = Math.max(-1, Math.min(1, normY));
    state.cursorLookWeight = Math.min(1, state.cursorLookWeight + 0.35);
  } else {
    state.cursorLookWeight = Math.max(0, state.cursorLookWeight - 0.15);
  }
}

/**
 * Steps the continuous living avian animation layer:
 * rapid realistic bird head & eye saccades, nictitating blinks, interaction expression bursts,
 * natural tail flicks, periodic wing-stretches, feather ruffles, wing preening, and subtle body weight-shifts.
 */
export function stepAvianSkeletonAnim(
  state: AvianSkeletonAnimState,
  dt: number,
  reducedMotion: boolean,
  covered: boolean,
  pettingActive: boolean,
): void {
  if (reducedMotion || !Number.isFinite(dt) || dt <= 0) return;
  const safeDt = Math.min(dt, 0.2);
  state.elapsed += safeDt;

  if (covered) {
    state.gesture = 'idle';
    state.gestureElapsed = 0;
    state.interactionKind = null;
    state.interactionElapsed = 0;
    state.interactionDuration = 0;
    state.nictitatingElapsed = -1;
    state.saccadeBlinkElapsed = -1;
    state.cursorLookWeight = expApproach(state.cursorLookWeight, 0, 6, safeDt);
    return;
  }

  // Advance any active interaction expression burst
  if (state.interactionKind !== null && state.interactionDuration > 0) {
    state.interactionElapsed += safeDt;
    if (state.interactionElapsed >= state.interactionDuration) {
      state.interactionKind = null;
      state.interactionElapsed = 0;
      state.interactionDuration = 0;
    }
  }

  // Decay cursor look weight gently if pointer is not actively hovering near bird
  state.cursorLookWeight = Math.max(0, state.cursorLookWeight - safeDt * 0.45);

  // 1) Crisp authentic avian head saccades (real birds snap their gaze cleanly every 1.1–2.8s!)
  if (!pettingActive) {
    state.saccadeTimer -= safeDt;
    if (state.saccadeTimer <= 0) {
      const prevYaw = state.targetGazeYaw;
      state.saccadeTimer = randBetween(state, 0.95, 2.25);
      const roll = nextSkeletonRand(state);
      if (roll < 0.3) {
        // Look intently toward viewer with charming slight cocked head
        state.targetGazeYaw = randBetween(state, -0.18, 0.22);
        state.targetGazePitch = randBetween(state, -0.06, 0.08);
        state.targetGazeRoll = randBetween(state, -0.16, 0.16);
      } else if (roll < 0.72) {
        // Curious glance toward winter window or desk
        const dir = nextSkeletonRand(state) < 0.5 ? -1 : 1;
        state.targetGazeYaw = dir * randBetween(state, 0.26, 0.58);
        state.targetGazePitch = randBetween(state, -0.14, 0.12);
        state.targetGazeRoll = dir * randBetween(state, 0.05, 0.18);
      } else {
        // Quick upward skyward/ceiling glance
        state.targetGazeYaw = randBetween(state, -0.35, 0.35);
        state.targetGazePitch = randBetween(state, -0.24, -0.1);
        state.targetGazeRoll = randBetween(state, -0.12, 0.12);
      }
      // Biological gaze-shift blink reflex: real birds blink naturally during crisp head turns!
      if (Math.abs(state.targetGazeYaw - prevYaw) >= 0.16 && state.saccadeBlinkElapsed < 0) {
        state.saccadeBlinkElapsed = 0;
      }
    }

    // Subtle fast eyeball micro-saccades between head turns
    state.eyeMicroTimer -= safeDt;
    if (state.eyeMicroTimer <= 0) {
      state.eyeMicroTimer = randBetween(state, 0.42, 1.35);
      state.targetEyeSaccadeYaw = randBetween(state, -0.12, 0.12);
      state.targetEyeSaccadePitch = randBetween(state, -0.09, 0.09);
    }
  } else {
    state.targetEyeSaccadeYaw = 0;
    state.targetEyeSaccadePitch = 0;
  }

  // Snappy bird-like saccade speed
  state.gazeYaw = expApproach(state.gazeYaw, state.targetGazeYaw, 16, safeDt);
  state.gazePitch = expApproach(state.gazePitch, state.targetGazePitch, 16, safeDt);
  state.gazeRoll = expApproach(state.gazeRoll, state.targetGazeRoll, 13, safeDt);
  state.eyeSaccadeYaw = expApproach(state.eyeSaccadeYaw, state.targetEyeSaccadeYaw, 24, safeDt);
  state.eyeSaccadePitch = expApproach(state.eyeSaccadePitch, state.targetEyeSaccadePitch, 24, safeDt);

  // Advance biological gaze-shift blink reflex (~160ms crisp asymmetric blink)
  if (state.saccadeBlinkElapsed >= 0) {
    state.saccadeBlinkElapsed += safeDt;
    if (state.saccadeBlinkElapsed >= 0.16) {
      state.saccadeBlinkElapsed = -1;
    }
  }

  // Quick translucent nictitating-membrane sweep (~190ms every 2.4–5.4s)
  if (state.nictitatingElapsed >= 0) {
    state.nictitatingElapsed += safeDt;
    if (state.nictitatingElapsed >= 0.19) {
      state.nictitatingElapsed = -1;
      state.nictitatingTimer = randBetween(state, 2.4, 5.4);
    }
  } else if (!pettingActive) {
    state.nictitatingTimer -= safeDt;
    if (state.nictitatingTimer <= 0) {
      state.nictitatingElapsed = 0;
    }
  }

  // 2) Crisp periodic tail flick (real robins & parrots flick their tail gently every 2–5s)
  if (state.tailFlickElapsed >= 0) {
    state.tailFlickElapsed += safeDt;
    if (state.tailFlickElapsed >= 0.42) {
      state.tailFlickElapsed = -1;
      state.tailFlickTimer = randBetween(state, 2.1, 4.8);
    }
  } else {
    state.tailFlickTimer -= safeDt;
    if (state.tailFlickTimer <= 0) {
      state.tailFlickElapsed = 0;
    }
  }

  // 3) Expressive full-body skeletal gestures (wing-stretch, ruffle-shake, preen-wing, curious-tilt, happy-bounce)
  if (pettingActive) {
    state.gesture = 'idle';
    state.gestureElapsed = 0;
    return;
  }

  if (state.gesture === 'idle') {
    state.gestureCooldown -= safeDt;
    if (state.gestureCooldown <= 0) {
      const r = nextSkeletonRand(state);
      state.gestureElapsed = 0;
      state.gestureSide = nextSkeletonRand(state) < 0.5 ? -1 : 1;
      state.gestureCount += 1;
      if (r < 0.14) {
        state.gesture = 'curious-tilt';
        state.gestureDuration = randBetween(state, 1.45, 2.05);
      } else if (r < 0.27) {
        state.gesture = 'double-take-listen';
        state.gestureDuration = randBetween(state, 1.8, 2.35);
      } else if (r < 0.4) {
        state.gesture = 'wing-shrug-settle';
        state.gestureDuration = randBetween(state, 1.05, 1.4);
      } else if (r < 0.53) {
        state.gesture = 'wing-stretch';
        state.gestureDuration = randBetween(state, 1.85, 2.4);
      } else if (r < 0.65) {
        state.gesture = 'ruffle-shake';
        state.gestureDuration = randBetween(state, 1.35, 1.75);
      } else if (r < 0.77) {
        state.gesture = 'preen-wing';
        state.gestureDuration = randBetween(state, 1.85, 2.45);
      } else if (r < 0.87) {
        state.gesture = 'beak-wipe';
        state.gestureDuration = randBetween(state, 1.45, 1.85);
      } else if (r < 0.94) {
        state.gesture = 'sing-trill-idle';
        state.gestureDuration = randBetween(state, 1.55, 2.1);
      } else {
        state.gesture = 'happy-bounce';
        state.gestureDuration = randBetween(state, 1.15, 1.5);
      }
    }
  } else {
    state.gestureElapsed += safeDt;
    if (state.gestureElapsed >= state.gestureDuration) {
      state.gesture = 'idle';
      state.gestureElapsed = 0;
      state.gestureDuration = 0;
      state.gestureCooldown = randBetween(state, 1.35, 3.1);
    }
  }
}

/**
 * Evaluates the full hierarchical avian skeletal pose combining:
 * - Organic resting S-curve posture & weight-shifting breath
 * - Crisp head & eyeball saccades + translucent nictitating blink + user cursor curiosity tracking
 * - Expressive periodic skeletal gestures (wing stretch, feather ruffle, preen, bounce)
 * - Live vocalization (articulated lower-beak singing, tongue bob, subtle beak grind & throat puff)
 * - Direct tactile 3D petting response (zone-aware cheek lean, crouch, blissful closed eyes, soft chatter)
 */
export function evaluateAvianSkeletalPose(
  anim: AvianSkeletonAnimState,
  petting: DirectPettingState,
  singingIntensity: number,
  hopArcY: number,
  reducedMotion: boolean,
  covered: boolean,
  species: WindowBirdSpeciesId = 'robin',
): AvianSkeletalPose {
  if (reducedMotion) {
    return {
      pelvisX: 0,
      pelvisY: 0,
      pelvisZ: 0,
      spinePitch: 0,
      spineYaw: 0.14,
      spineRoll: 0,
      neckPitch: 0,
      neckYaw: -0.06,
      neckRoll: 0,
      headPitch: 0,
      headYaw: -0.06,
      headRoll: 0,
      beakOpen: 0,
      upperBeakMicroTilt: 0,
      jawGrind: 0,
      tongueBob: 0,
      throatPulse: 0,
      cheekPuff: 0,
      eyeSaccadeYaw: 0,
      eyeSaccadePitch: 0,
      upperLidFollow: 0,
      nictitatingBlink: 0,
      happyEyeSquint: 0,
      eyeAlertOpen: 0,
      leftWingSpread: 0,
      leftWingExtend: 0,
      rightWingSpread: 0,
      rightWingExtend: 0,
      alulaFlare: 0,
      wingShrugY: 0,
      wingRipple: 0,
      tailPitch: 0,
      tailYaw: 0,
      tailSpreadExtra: 0,
      crestRaise: 0,
      extraFluff: 0,
      extraBlink: covered ? 1 : 0,
      chestBreath: 1,
    };
  }

  if (covered) {
    const sleepBreath = Math.sin(anim.elapsed * 1.15);
    return {
      pelvisX: 0,
      pelvisY: -0.011 + sleepBreath * 0.0012,
      pelvisZ: 0.002,
      spinePitch: 0.15,
      spineYaw: 0.16,
      spineRoll: 0.04,
      neckPitch: 0.21,
      neckYaw: 0.25,
      neckRoll: 0.08,
      headPitch: 0.23,
      headYaw: 0.28,
      headRoll: 0.12,
      beakOpen: 0,
      upperBeakMicroTilt: 0,
      jawGrind: 0,
      tongueBob: 0,
      throatPulse: 0,
      cheekPuff: 0.28,
      eyeSaccadeYaw: 0,
      eyeSaccadePitch: 0,
      upperLidFollow: 0,
      nictitatingBlink: 0,
      happyEyeSquint: 0,
      eyeAlertOpen: 0,
      leftWingSpread: 0,
      leftWingExtend: 0,
      rightWingSpread: 0,
      rightWingExtend: 0,
      alulaFlare: 0,
      wingShrugY: sleepBreath * 0.0008,
      wingRipple: 0,
      tailPitch: -0.1,
      tailYaw: 0,
      tailSpreadExtra: 0,
      crestRaise: -0.32,
      extraFluff: 0.48,
      extraBlink: 1,
      chestBreath: 1 + sleepBreath * 0.018,
    };
  }

  const t = anim.elapsed;
  const vocal = Math.max(0, Math.min(1, singingIntensity));

  // Continuous living micro-motion: breathing, gentle perch weight sway, subtle avian alertness
  const breath = Math.sin(t * 2.55);
  const weightSway = Math.sin(t * 0.72) * 0.0045;
  let pelvisX = weightSway;
  let pelvisY = breath * 0.0022 - (hopArcY > 0.001 ? 0 : 0);
  let pelvisZ = Math.cos(t * 1.28) * 0.0018;

  // Natural slight three-quarter perched avian S-stance
  let spinePitch = 0.03 + breath * 0.018;
  let spineYaw = 0.14 + Math.sin(t * 0.62) * 0.055;
  let spineRoll = -weightSway * 5.2;

  // Blend natural avian saccade gaze with subtle user cursor curiosity look-at
  const cw = anim.cursorLookWeight;
  const combinedYaw = anim.gazeYaw * (1 - cw * 0.72) + anim.cursorLookX * 0.48 * cw;
  const combinedPitch = anim.gazePitch * (1 - cw * 0.65) - anim.cursorLookY * 0.26 * cw;
  const combinedRoll = anim.gazeRoll * (1 - cw * 0.5) - anim.cursorLookX * 0.14 * cw;

  // Distribute look direction across the 2-bone cervical neck -> head chain (38% neck, 62% head)
  let neckYaw = combinedYaw * 0.38;
  let neckPitch = combinedPitch * 0.36 - breath * 0.015;
  let neckRoll = combinedRoll * 0.32;

  let headYaw = combinedYaw * 0.62;
  let headPitch = combinedPitch * 0.64;
  let headRoll = combinedRoll * 0.68;

  // Independent eyeball micro-saccade + soft cursor pull inside the socket
  const eyeSaccadeYaw = Math.max(
    -0.16,
    Math.min(0.16, anim.eyeSaccadeYaw * (1 - cw * 0.5) + anim.cursorLookX * 0.11 * cw),
  );
  const eyeSaccadePitch = Math.max(
    -0.12,
    Math.min(0.12, anim.eyeSaccadePitch * (1 - cw * 0.5) - anim.cursorLookY * 0.09 * cw),
  );
  // Subtle biological gaze-coupled upper eyelid tracking (lifts when glancing up, relaxes down when looking down)
  const upperLidFollow = Math.max(-0.16, Math.min(0.14, (combinedPitch * 0.35 + eyeSaccadePitch * 0.9)));
  let nictitatingBlink =
    anim.nictitatingElapsed >= 0 ? evaluateNaturalAvianBlink(anim.nictitatingElapsed / 0.19) : 0;

  // Species-specific singing articulation: multi-syllable beak mimicry, cranial kinesis, tongue, cheek muffs & throat pulse!
  const vocalMimic = evaluateAvianVocalMimicry(species, t, vocal);
  let beakOpen = vocalMimic.beakOpen;
  let upperBeakMicroTilt = vocalMimic.upperBeakMicroTilt;
  let jawGrind = vocalMimic.jawGrind;
  let tongueBob = vocalMimic.tongueBob;
  let throatPulse = vocalMimic.throatPulse;
  let cheekPuff = vocalMimic.cheekPuff;
  neckPitch -= vocalMimic.vocalNeckLift;
  headPitch -= vocalMimic.vocalHeadLift;
  spinePitch -= vocal * 0.075;

  // Subtle continuous breathing micro-lift on folded wings + lively base tail-balance
  let leftWingSpread = Math.max(0, breath) * 0.016;
  let leftWingExtend = 0;
  let rightWingSpread = Math.max(0, breath) * 0.016;
  let rightWingExtend = 0;
  let alulaFlare = 0;
  let wingShrugY = breath * 0.0014;
  let wingRipple = Math.sin(t * 2.55 - 0.5) * 0.014;
  let tailPitch = Math.sin(t * 1.9) * 0.035 + vocalMimic.vocalTailPump;
  let tailYaw = Math.sin(t * 0.95) * 0.04;
  let tailSpreadExtra = vocal * 0.16;
  let crestRaise = 0.08 + vocal * 0.22 + vocalMimic.vocalCrestPulse + cw * 0.16;
  let extraFluff = vocal * 0.28;
  let extraBlink =
    anim.saccadeBlinkElapsed >= 0 ? evaluateNaturalAvianBlink(anim.saccadeBlinkElapsed / 0.16) * 0.92 : 0;
  let happyEyeSquint = vocalMimic.vocalEyeSquint;
  let eyeAlertOpen = cw * 0.45;

  // Crisp periodic songbird tail flick
  if (anim.tailFlickElapsed >= 0) {
    const fu = anim.tailFlickElapsed / 0.42;
    const flick = Math.sin(fu * Math.PI) * Math.sin(fu * Math.PI * 2.2);
    tailPitch += flick * 0.22;
    tailSpreadExtra = Math.max(tailSpreadExtra, Math.sin(fu * Math.PI) * 0.18);
    pelvisY += Math.sin(fu * Math.PI) * 0.0025;
  }

  // Expressive autonomous skeletal gestures
  if (anim.gesture !== 'idle' && anim.gestureDuration > 0) {
    const u = Math.max(0, Math.min(1, anim.gestureElapsed / anim.gestureDuration));
    const side = anim.gestureSide;

    if (anim.gesture === 'curious-tilt') {
      const env = u < 0.22 ? smooth01(u / 0.22) : u < 0.75 ? 1 : 1 - smooth01((u - 0.75) / 0.25);
      pelvisY += env * 0.004;
      spinePitch += env * 0.08;
      neckPitch -= env * 0.08;
      headRoll += side * env * 0.36;
      headYaw += side * env * 0.2;
      crestRaise += env * 0.36;
      eyeAlertOpen = Math.max(eyeAlertOpen, env * 0.55);
    } else if (anim.gesture === 'double-take-listen') {
      // Charming avian listening double-take: crisp cock left -> hold -> snap opposite side -> little inquisitive chirp!
      const phaseA = u < 0.46 ? smooth01(Math.min(1, u / 0.12)) * (1 - smooth01(Math.max(0, (u - 0.38) / 0.08))) : 0;
      const phaseB = u >= 0.42 ? smooth01(Math.min(1, (u - 0.42) / 0.1)) * (1 - smooth01(Math.max(0, (u - 0.84) / 0.16))) : 0;
      const chirpPulse = u > 0.56 && u < 0.74 ? Math.sin(((u - 0.56) / 0.18) * Math.PI) : 0;
      const tiltNet = side * (phaseA * 0.38 - phaseB * 0.34);
      const yawNet = side * (phaseA * 0.24 - phaseB * 0.22);
      const activeEnv = Math.max(phaseA, phaseB);
      pelvisY += activeEnv * 0.0045;
      spinePitch += activeEnv * 0.06;
      neckRoll += tiltNet * 0.35;
      headRoll += tiltNet * 0.82;
      headYaw += yawNet;
      headPitch -= activeEnv * 0.07;
      beakOpen = Math.max(beakOpen, chirpPulse * 0.18);
      upperBeakMicroTilt = Math.max(upperBeakMicroTilt, chirpPulse * 0.032);
      throatPulse = Math.max(throatPulse, chirpPulse * 0.65);
      crestRaise += activeEnv * 0.44;
      eyeAlertOpen = Math.max(eyeAlertOpen, activeEnv * 0.72);
      tailPitch += chirpPulse * 0.12;
    } else if (anim.gesture === 'wing-shrug-settle') {
      // Classic perched bird double wing-hike / shoulder shrug & neat covert tuck settle!
      const doubleHike =
        (u < 0.42 ? Math.sin((u / 0.42) * Math.PI) : 0) +
        (u > 0.36 && u < 0.84 ? Math.sin(((u - 0.36) / 0.48) * Math.PI) * 0.82 : 0);
      const settleEnv = u > 0.75 ? Math.sin(((u - 0.75) / 0.25) * Math.PI) : 0;
      pelvisY -= doubleHike * 0.0038;
      spinePitch += doubleHike * 0.07;
      wingShrugY += doubleHike * 0.0072;
      leftWingSpread += doubleHike * 0.17;
      rightWingSpread += doubleHike * 0.17;
      leftWingExtend += doubleHike * 0.08;
      rightWingExtend += doubleHike * 0.08;
      alulaFlare = Math.max(alulaFlare, doubleHike * 0.42);
      wingRipple += Math.sin(u * Math.PI * 5) * 0.12 * Math.max(doubleHike, settleEnv);
      tailPitch += (doubleHike * 0.15 - settleEnv * 0.08);
      tailSpreadExtra = Math.max(tailSpreadExtra, doubleHike * 0.22);
      extraFluff = Math.max(extraFluff, doubleHike * 0.26);
      crestRaise += doubleHike * 0.18;
    } else if (anim.gesture === 'wing-stretch') {
      const env = u < 0.26 ? smooth01(u / 0.26) : u < 0.72 ? 1 : 1 - smooth01((u - 0.72) / 0.28);
      const settleHike = u > 0.76 ? Math.sin(((u - 0.76) / 0.24) * Math.PI) : 0;
      pelvisY -= env * 0.008;
      pelvisX -= side * env * 0.0065;
      spinePitch += env * 0.17;
      spineRoll -= side * env * 0.15;
      neckPitch -= env * 0.11;
      wingShrugY += settleHike * 0.0048;
      if (side < 0) {
        leftWingSpread += env * 0.62 + settleHike * 0.12;
        leftWingExtend += env * 0.54;
      } else {
        rightWingSpread += env * 0.62 + settleHike * 0.12;
        rightWingExtend += env * 0.54;
      }
      alulaFlare = Math.max(alulaFlare, env * 0.68);
      wingRipple += Math.sin(u * Math.PI * 3.5) * 0.11 * env;
      tailYaw += side * env * 0.3;
      tailPitch += env * 0.16;
      tailSpreadExtra = Math.max(tailSpreadExtra, env * 0.44);
      crestRaise += env * 0.22;
    } else if (anim.gesture === 'ruffle-shake') {
      const puffEnv = u < 0.28 ? smooth01(u / 0.28) : 1 - smooth01((u - 0.28) / 0.72);
      const shakeEnv = u > 0.18 && u < 0.78 ? Math.sin(((u - 0.18) / 0.6) * Math.PI) : 0;
      const settleHike = u > 0.78 ? Math.sin(((u - 0.78) / 0.22) * Math.PI) : 0;
      const buzz = Math.sin(u * Math.PI * 18);
      pelvisY -= puffEnv * 0.0065;
      spineRoll += buzz * 0.16 * shakeEnv;
      headRoll -= buzz * 0.22 * shakeEnv;
      wingShrugY += settleHike * 0.006 + Math.abs(buzz) * 0.0035 * shakeEnv;
      leftWingSpread += (0.16 + Math.abs(buzz) * 0.26) * shakeEnv + settleHike * 0.14;
      rightWingSpread += (0.16 + Math.abs(buzz) * 0.26) * shakeEnv + settleHike * 0.14;
      alulaFlare = Math.max(alulaFlare, shakeEnv * 0.72);
      wingRipple += buzz * 0.18 * shakeEnv;
      tailYaw += buzz * 0.28 * shakeEnv;
      tailSpreadExtra = Math.max(tailSpreadExtra, puffEnv * 0.34);
      extraFluff = Math.max(extraFluff, puffEnv * 0.96);
      cheekPuff = Math.max(cheekPuff, puffEnv * 0.65);
      extraBlink = Math.max(extraBlink, shakeEnv * 0.62);
      crestRaise += puffEnv * 0.32;
    } else if (anim.gesture === 'preen-wing') {
      const env = u < 0.22 ? smooth01(u / 0.22) : u < 0.78 ? 1 : 1 - smooth01((u - 0.78) / 0.22);
      const nibble = Math.abs(Math.sin(u * Math.PI * 10)) * env;
      pelvisY -= env * 0.005;
      spinePitch += env * 0.14;
      spineYaw += side * env * 0.28;
      neckYaw += side * env * 0.42;
      neckPitch += env * 0.24;
      headYaw += side * env * 0.48;
      headPitch += env * 0.28 + nibble * 0.12;
      headRoll -= side * env * 0.2;
      beakOpen = Math.max(beakOpen, nibble * 0.18);
      jawGrind += Math.sin(u * Math.PI * 18) * 0.045 * env;
      if (side < 0) {
        leftWingSpread += env * 0.24;
      } else {
        rightWingSpread += env * 0.24;
      }
      wingRipple += Math.sin(u * Math.PI * 10) * 0.08 * env;
      extraFluff = Math.max(extraFluff, env * 0.38);
    } else if (anim.gesture === 'beak-wipe') {
      // Authentic perch beak-stropping: leans smoothly down to wipe left & right beak sides on the wooden dowel
      const dipEnv = u < 0.18 ? smooth01(u / 0.18) : u < 0.78 ? 1 : 1 - smooth01((u - 0.78) / 0.22);
      const swipeWave = u > 0.16 && u < 0.78 ? Math.sin(((u - 0.16) / 0.62) * Math.PI * 3) : 0;
      const popBlink = u > 0.8 && u < 0.96 ? evaluateNaturalAvianBlink((u - 0.8) / 0.16) : 0;
      pelvisY -= dipEnv * 0.0085;
      spinePitch += dipEnv * 0.32;
      neckPitch += dipEnv * 0.26;
      headPitch += dipEnv * 0.32 + Math.abs(swipeWave) * 0.09;
      headYaw += side * swipeWave * 0.32;
      headRoll += side * swipeWave * 0.44;
      tailPitch += dipEnv * 0.24;
      extraBlink = Math.max(extraBlink, popBlink * 0.9);
      jawGrind += swipeWave * 0.035 * dipEnv;
      crestRaise += dipEnv * 0.16;
    } else if (anim.gesture === 'sing-trill-idle') {
      // Spontaneous cozy idle warble/whistle: lifts chin proudly, puffs throat & cheeks, tiny wing quiver!
      const env = u < 0.18 ? smooth01(u / 0.18) : u < 0.8 ? 1 : 1 - smooth01((u - 0.8) / 0.2);
      const trill = (0.28 + 0.72 * Math.abs(Math.sin(u * Math.PI * 7.5))) * env;
      spinePitch -= env * 0.065;
      neckPitch -= env * 0.13;
      headPitch -= env * 0.15 + trill * 0.05;
      headRoll += side * env * 0.12;
      beakOpen = Math.max(beakOpen, trill * 0.34);
      upperBeakMicroTilt = Math.max(upperBeakMicroTilt, trill * 0.068);
      tongueBob = Math.max(tongueBob, trill * 0.8);
      throatPulse = Math.max(throatPulse, trill * 1.0);
      cheekPuff = Math.max(cheekPuff, env * (0.42 + 0.38 * trill));
      happyEyeSquint = Math.max(happyEyeSquint, env * 0.38);
      leftWingSpread += trill * 0.08;
      rightWingSpread += trill * 0.08;
      wingRipple += Math.sin(u * Math.PI * 10) * 0.06 * env;
      tailPitch -= trill * 0.11;
      tailSpreadExtra = Math.max(tailSpreadExtra, env * 0.18);
      crestRaise += env * (0.24 + 0.16 * trill);
      extraFluff = Math.max(extraFluff, env * 0.34);
    } else if (anim.gesture === 'happy-bounce') {
      const bob = Math.abs(Math.sin(u * Math.PI * 2));
      pelvisY -= (1 - bob) * 0.009 - bob * 0.005;
      spinePitch += (0.5 - bob) * 0.14;
      wingShrugY += bob * 0.005;
      leftWingSpread += bob * 0.24;
      rightWingSpread += bob * 0.24;
      alulaFlare = Math.max(alulaFlare, bob * 0.5);
      wingRipple += Math.sin(u * Math.PI * 4) * 0.1 * bob;
      tailPitch += bob * 0.16;
      tailSpreadExtra = Math.max(tailSpreadExtra, bob * 0.26);
      beakOpen = Math.max(beakOpen, bob * 0.22);
      upperBeakMicroTilt = Math.max(upperBeakMicroTilt, bob * 0.036);
      tongueBob = Math.max(tongueBob, bob * 0.55);
      throatPulse = Math.max(throatPulse, bob * 0.75);
      crestRaise += bob * 0.34;
    }
  }

  // Immediate user-interaction facial/wing/eye expression burst!
  if (anim.interactionKind !== null && anim.interactionDuration > 0) {
    const iu = Math.max(0, Math.min(1, anim.interactionElapsed / anim.interactionDuration));
    const fade = iu < 0.15 ? smooth01(iu / 0.15) : iu > 0.75 ? 1 - smooth01((iu - 0.75) / 0.25) : 1;

    if (anim.interactionKind === 'greet-uncover') {
      // Morning wake-up asymmetric double-blink + joyful welcome chirp/yawn + double wing-shiver!
      const dblBlink =
        (iu < 0.16 ? evaluateNaturalAvianBlink(iu / 0.16) : 0) +
        (iu > 0.22 && iu < 0.36 ? evaluateNaturalAvianBlink((iu - 0.22) / 0.14) : 0);
      const chirp = iu > 0.32 && iu < 0.85 ? Math.sin(((iu - 0.32) / 0.53) * Math.PI) : 0;
      const shiver = Math.abs(Math.sin(iu * Math.PI * 6)) * fade;
      extraBlink = Math.max(extraBlink, Math.min(1, dblBlink));
      happyEyeSquint = Math.max(happyEyeSquint, chirp * 0.48);
      beakOpen = Math.max(beakOpen, chirp * (0.28 + 0.06 * Math.abs(Math.sin(iu * Math.PI * 10))));
      upperBeakMicroTilt = Math.max(upperBeakMicroTilt, chirp * 0.055);
      tongueBob = Math.max(tongueBob, chirp * 0.75);
      throatPulse = Math.max(throatPulse, chirp * 0.9);
      leftWingSpread += shiver * 0.28;
      rightWingSpread += shiver * 0.28;
      leftWingExtend += shiver * 0.18;
      rightWingExtend += shiver * 0.18;
      alulaFlare = Math.max(alulaFlare, shiver * 0.7);
      neckPitch -= chirp * 0.16;
      headPitch -= chirp * 0.14;
      crestRaise += fade * 0.44;
      extraFluff = Math.max(extraFluff, fade * 0.35);
    } else if (anim.interactionKind === 'feed-excited') {
      // Excited 3-syllable food chatter + crisp wing-flutter flicks + bright asymmetric blink!
      const chatter = Math.pow(Math.abs(Math.sin(iu * Math.PI * 5)), 0.8) * fade;
      const flutter = Math.abs(Math.sin(iu * Math.PI * 8)) * fade;
      const blinkPulse = iu < 0.14 ? evaluateNaturalAvianBlink(iu / 0.14) : 0;
      beakOpen = Math.max(beakOpen, chatter * 0.27);
      upperBeakMicroTilt = Math.max(upperBeakMicroTilt, chatter * 0.044);
      tongueBob = Math.max(tongueBob, chatter * 0.85);
      throatPulse = Math.max(throatPulse, chatter * 0.9);
      jawGrind += Math.sin(iu * Math.PI * 14) * 0.04 * fade;
      leftWingSpread += flutter * 0.32;
      rightWingSpread += flutter * 0.32;
      leftWingExtend += flutter * 0.2;
      rightWingExtend += flutter * 0.2;
      alulaFlare = Math.max(alulaFlare, flutter * 0.75);
      extraBlink = Math.max(extraBlink, blinkPulse * 0.92);
      eyeAlertOpen = Math.max(eyeAlertOpen, fade * 0.65);
      crestRaise += fade * 0.42;
      pelvisY += Math.sin(iu * Math.PI * 4) * 0.004 * fade;
    } else if (anim.interactionKind === 'pet-touch') {
      // Immediate protective blink transitioning into warm smiling happy eye squint + contented chatter!
      const initBlink = iu < 0.16 ? evaluateNaturalAvianBlink(iu / 0.16) : 0;
      const warmSquint = iu > 0.12 ? smooth01(Math.min(1, (iu - 0.12) / 0.24)) * fade : 0;
      const softChatter = Math.abs(Math.sin(iu * Math.PI * 6)) * warmSquint;
      extraBlink = Math.max(extraBlink, initBlink * 0.95);
      happyEyeSquint = Math.max(happyEyeSquint, warmSquint * 0.88);
      beakOpen = Math.max(beakOpen, softChatter * 0.12);
      jawGrind += Math.sin(iu * Math.PI * 12) * 0.06 * warmSquint;
      tongueBob = Math.max(tongueBob, softChatter * 0.45);
      throatPulse = Math.max(throatPulse, softChatter * 0.55);
      leftWingSpread += warmSquint * 0.075;
      rightWingSpread += warmSquint * 0.075;
      extraFluff = Math.max(extraFluff, warmSquint * 0.68);
    } else if (anim.interactionKind === 'drink-refresh') {
      // Nictitating eye rinse + brisk refreshing head shake + clean beak smack + wing tidy!
      const shake = iu > 0.2 && iu < 0.72 ? Math.sin(((iu - 0.2) / 0.52) * Math.PI) : 0;
      const buzz = Math.sin(iu * Math.PI * 14);
      nictitatingBlink = Math.max(nictitatingBlink, iu < 0.22 ? evaluateNaturalAvianBlink(iu / 0.22) : 0);
      headRoll += buzz * 0.24 * shake;
      beakOpen = Math.max(beakOpen, Math.abs(Math.sin(iu * Math.PI * 7)) * 0.16 * fade);
      tongueBob = Math.max(tongueBob, fade * 0.5);
      leftWingSpread += (0.1 + Math.abs(buzz) * 0.16) * shake;
      rightWingSpread += (0.1 + Math.abs(buzz) * 0.16) * shake;
      alulaFlare = Math.max(alulaFlare, shake * 0.5);
      happyEyeSquint = Math.max(happyEyeSquint, (1 - shake) * fade * 0.42);
    } else if (anim.interactionKind === 'zone-command') {
      // Snappy alert asymmetric blink + eager anticipatory chirp + tiny pre-flight wing check!
      const quickBlink = iu < 0.18 ? evaluateNaturalAvianBlink(iu / 0.18) : 0;
      const chirp = iu > 0.12 && iu < 0.65 ? Math.sin(((iu - 0.12) / 0.53) * Math.PI) : 0;
      extraBlink = Math.max(extraBlink, quickBlink * 0.92);
      eyeAlertOpen = Math.max(eyeAlertOpen, fade * 0.85);
      beakOpen = Math.max(beakOpen, chirp * 0.2);
      upperBeakMicroTilt = Math.max(upperBeakMicroTilt, chirp * 0.035);
      tongueBob = Math.max(tongueBob, chirp * 0.6);
      throatPulse = Math.max(throatPulse, chirp * 0.7);
      leftWingSpread += chirp * 0.18;
      rightWingSpread += chirp * 0.18;
      alulaFlare = Math.max(alulaFlare, chirp * 0.5);
      crestRaise += fade * 0.36;
    } else if (anim.interactionKind === 'species-hello') {
      // Charming curious tilt + hello double-chirp + crisp asymmetric blink + wing settle!
      const dblBlink = iu < 0.18 ? evaluateNaturalAvianBlink(iu / 0.18) : 0;
      const chirp = Math.abs(Math.sin(iu * Math.PI * 3)) * fade;
      extraBlink = Math.max(extraBlink, dblBlink * 0.9);
      happyEyeSquint = Math.max(happyEyeSquint, fade * 0.32);
      headRoll += fade * 0.24;
      beakOpen = Math.max(beakOpen, chirp * 0.24);
      upperBeakMicroTilt = Math.max(upperBeakMicroTilt, chirp * 0.042);
      tongueBob = Math.max(tongueBob, chirp * 0.7);
      throatPulse = Math.max(throatPulse, chirp * 0.8);
      leftWingSpread += chirp * 0.16;
      rightWingSpread += chirp * 0.16;
      alulaFlare = Math.max(alulaFlare, chirp * 0.45);
      crestRaise += fade * 0.38;
    }
  }

  // Direct tactile 3D petting override — melts seamlessly into the user's stroke!
  const bliss = petting.bliss;
  if (bliss > 0.01) {
    const b = smooth01(bliss);
    const purr = Math.sin(petting.purrPhase);
    const isHeadZone = petting.zone === 'head' || petting.zone === 'cheek';

    pelvisY -= b * 0.011;
    pelvisX += petting.contactX * b * 0.007;
    spinePitch += b * (isHeadZone ? 0.1 : 0.16);
    spineRoll -= petting.contactX * b * 0.12;

    const leanYaw = petting.contactX * 0.38 * b;
    const leanRoll = -petting.contactX * 0.34 * b + purr * 0.045 * b;
    const leanPitch = (isHeadZone ? 0.18 : 0.06) * b - petting.contactY * 0.14 * b;

    neckYaw = neckYaw * (1 - b * 0.85) + leanYaw * 0.42;
    neckPitch = neckPitch * (1 - b * 0.85) + leanPitch * 0.45;
    neckRoll = neckRoll * (1 - b * 0.85) + leanRoll * 0.38;

    headYaw = headYaw * (1 - b * 0.9) + leanYaw * 0.58;
    headPitch = headPitch * (1 - b * 0.9) + leanPitch * 0.55;
    headRoll = headRoll * (1 - b * 0.9) + leanRoll * 0.62;

    extraFluff = Math.max(extraFluff, b * (0.85 + 0.15 * Math.abs(purr)));
    extraBlink = Math.max(extraBlink, b * 0.88);
    // Warm smiling lower-lid squint during petting bliss!
    happyEyeSquint = Math.max(happyEyeSquint, b * 0.96);
    beakOpen = Math.max(beakOpen, b * (0.04 + Math.max(0, purr) * 0.11 * (0.3 + petting.strokeSpeed)));
    upperBeakMicroTilt = Math.max(upperBeakMicroTilt, b * 0.016);
    // Authentic contented parrot/songbird beak grinding while happily stroked!
    jawGrind += Math.sin(petting.purrPhase * 1.4) * 0.06 * b;
    tongueBob = Math.max(tongueBob, b * 0.4 * Math.abs(purr));
    throatPulse = Math.max(throatPulse, b * 0.55 * Math.abs(purr));
    cheekPuff = Math.max(cheekPuff, b * (0.68 + 0.22 * Math.abs(purr)));
    const wingShiver = (0.04 + Math.abs(purr) * 0.065 * (0.4 + petting.strokeSpeed)) * b;
    leftWingSpread = Math.max(leftWingSpread, wingShiver);
    rightWingSpread = Math.max(rightWingSpread, wingShiver);
    alulaFlare = Math.max(alulaFlare, b * 0.25);
    tailYaw += purr * 0.12 * b;
    crestRaise = isHeadZone ? -0.16 * b : 0.22 * b;
  }

  return {
    pelvisX,
    pelvisY,
    pelvisZ,
    spinePitch,
    spineYaw,
    spineRoll,
    neckPitch,
    neckYaw,
    neckRoll,
    headPitch,
    headYaw,
    headRoll,
    beakOpen,
    upperBeakMicroTilt,
    jawGrind,
    tongueBob,
    throatPulse,
    cheekPuff,
    eyeSaccadeYaw,
    eyeSaccadePitch,
    upperLidFollow,
    nictitatingBlink,
    happyEyeSquint,
    eyeAlertOpen,
    leftWingSpread,
    leftWingExtend,
    rightWingSpread,
    rightWingExtend,
    alulaFlare,
    wingShrugY,
    wingRipple,
    tailPitch,
    tailYaw,
    tailSpreadExtra,
    crestRaise,
    extraFluff,
    extraBlink,
    chestBreath: 1 + breath * 0.02 + vocalMimic.vocalChestPulse + bliss * 0.045,
  };
}
