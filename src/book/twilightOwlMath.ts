import { SHARED_EXTERIOR_ALIGNMENT } from './windowHarmonyMath';

export type TwilightOwlState = 'away' | 'arriving' | 'perched' | 'departing';

export type OwlInteractionKind = 'none' | 'hoot' | 'wing-stretch' | 'curious-tilt';

export const OWL_INTERACTION_CYCLE: ReadonlyArray<Exclude<OwlInteractionKind, 'none'>> = [
  'hoot',
  'wing-stretch',
  'curious-tilt',
];

export const OWL_INTERACTION_DURATIONS: Record<Exclude<OwlInteractionKind, 'none'>, number> = {
  hoot: 2.05,
  'wing-stretch': 2.35,
  'curious-tilt': 1.9,
};

export type OwlWingFlapSource = 'none' | 'periodic' | 'hover';

export const OWL_WING_FLAP_CONFIG = {
  /** Initial calm delay (real seconds) after perching before the first periodic wing-flap */
  initialPeriodicDelaySec: 5.8,
  /** Base interval (real seconds) between periodic perched wing-flaps */
  periodicIntervalSec: 11.5,
  /** Duration of one lifelike 2-beat wing-flap cycle (seconds) */
  durationSec: 1.55,
  /** Minimum cooldown (real seconds) between hover-triggered wing-flaps */
  hoverCooldownSec: 3.2,
} as const;

export const OWL_IDLE_ATTENTION_CONFIG = {
  /** Seconds without book interaction before the perched owl gently turns toward the camera */
  bookIdleThresholdSec: 6.5,
  /** Smooth ramp duration (seconds) into full camera-gazing & head-sway attentiveness */
  blendInDurationSec: 2.0,
  /** Maximum natural owl neck yaw rotation toward the camera (rad) */
  maxCameraYawRad: 1.08,
  /** Maximum natural owl head pitch lift/nod toward the camera (rad) */
  maxCameraPitchRad: 0.42,
  /** World-space Y offset from streetlamp perch point to the center of the owl's head */
  headHeightOffset: 0.425,
} as const;

export interface StreetlampLayout {
  poleBaseX: number;
  poleBaseY: number;
  poleBaseZ: number;
  poleHeight: number;
  lanternOffsetX: number;
  lanternOffsetY: number;
  lanternOffsetZ: number;
  /** Exact world-space perch point atop the streetlamp's snow-capped lantern hood */
  perchWorldX: number;
  perchWorldY: number;
  perchWorldZ: number;
}

/**
 * Shared placement of the outdoor Russian courtyard cast-iron streetlamp (фонарь) so it stands
 * cleanly visible through the main panoramic window bay (unobstructed by mullions, transom,
 * curtains, or windowsill candles) and gives the twilight owl an exact zero-gap landing perch.
 */
export const STREETLAMP_LAYOUT: StreetlampLayout = (() => {
  const poleBaseX = 2.84;
  const poleBaseY = SHARED_EXTERIOR_ALIGNMENT.courtyardGroundY - 0.04;
  const poleBaseZ = -4.45;
  const poleHeight = 2.12;
  const lanternOffsetX = -0.58;
  const lanternOffsetY = poleHeight + 0.12;
  const lanternOffsetZ = 0.10;
  // Hood sits at lanternOffsetY + 0.07 (cone h=0.14), snow cap sits at +0.11 -> talons clasp snugly at +0.112
  const perchOffsetY = lanternOffsetY + 0.112;

  return {
    poleBaseX,
    poleBaseY,
    poleBaseZ,
    poleHeight,
    lanternOffsetX,
    lanternOffsetY,
    lanternOffsetZ,
    perchWorldX: poleBaseX + lanternOffsetX,
    perchWorldY: poleBaseY + perchOffsetY,
    perchWorldZ: poleBaseZ + lanternOffsetZ,
  };
})();

/**
 * Dedicated close-up interior window vantage framing the perched Eurasian eagle-owl and
 * snowy cast-iron streetlamp hood dead-center through the unobstructed panoramic pane.
 * Collinear ray from `pos` through `target` hits `focalWorld` with zero OrbitControls clamp shift.
 */
export const OWL_CAMERA_PRESET = (() => {
  const focalWorld: [number, number, number] = [
    STREETLAMP_LAYOUT.perchWorldX,
    STREETLAMP_LAYOUT.perchWorldY + 0.30,
    STREETLAMP_LAYOUT.perchWorldZ,
  ];
  const pos: [number, number, number] = [2.10, 0.94, -1.46];
  const targetBlend = 0.56;
  const target: [number, number, number] = [
    pos[0] + (focalWorld[0] - pos[0]) * targetBlend,
    pos[1] + (focalWorld[1] - pos[1]) * targetBlend,
    pos[2] + (focalWorld[2] - pos[2]) * targetBlend,
  ];
  return { pos, target, focalWorld };
})();

export interface OwlFlightStateData {
  state: TwilightOwlState;
  /** Normalized progress 0..1 along current arriving/departing flight trajectory */
  flightProgress: number;
  /** True when the scene lighting mood is twilight and owl should arrive/perch */
  targetTwilight: boolean;
}

export interface OwlInteractionState {
  activeKind: OwlInteractionKind;
  /** Normalized progress 0..1 of the active click reaction */
  progress: number;
  /** Cumulative number of interactive owl reactions triggered */
  reactionCount: number;
  /** Whether pointer is currently hovering near/over the owl */
  hovered: boolean;
  /** Smoothed hover attentiveness blend 0..1 */
  hoverBlend: number;
  /** Target normalized pointer gaze yaw in [-1, 1] */
  pointerYaw: number;
  /** Target normalized pointer gaze pitch in [-1, 1] */
  pointerPitch: number;
  /** Smoothed live gaze yaw in [-1, 1] */
  currentGazeYaw: number;
  /** Smoothed live gaze pitch in [-1, 1] */
  currentGazePitch: number;
  /** Seconds elapsed since the user last interacted with the book */
  bookIdleSec: number;
  /** Smoothed 0..1 blend of idle camera-gazing & subtle inquisitive head sway */
  idleAttentionBlend: number;
  /** Target local head yaw (rad) facing the current 3D camera position */
  cameraLookYaw: number;
  /** Target local head pitch (rad) facing the current 3D camera elevation */
  cameraLookPitch: number;
  /** Exponentially damped head yaw (rad) toward the camera */
  currentCameraYaw: number;
  /** Exponentially damped head pitch (rad) toward the camera */
  currentCameraPitch: number;
  /** True when pointer directly hovers over the owl silhouette */
  directHovered: boolean;
  /** Previous tick's directHovered flag for clean hover-entry edge detection */
  prevDirectHovered: boolean;
  /** True while a periodic or hover-triggered wing-flap animation is active */
  wingFlapActive: boolean;
  /** Source of the active (or most recent) wing-flap ('none' | 'periodic' | 'hover') */
  wingFlapSource: OwlWingFlapSource;
  /** Normalized progress 0..1 of the current periodic/hover wing-flap */
  wingFlapProgress: number;
  /** Real seconds remaining until the next periodic ambient wing-flap */
  nextPeriodicFlapInSec: number;
  /** Remaining real-second cooldown before another hover-entry can trigger a wing-flap */
  hoverFlapCooldownSec: number;
  /** Cumulative count of periodic & hover wing-flaps triggered */
  wingFlapCount: number;
}

export function createInitialOwlInteractionState(): OwlInteractionState {
  return {
    activeKind: 'none',
    progress: 0,
    reactionCount: 0,
    hovered: false,
    hoverBlend: 0,
    pointerYaw: 0,
    pointerPitch: 0,
    currentGazeYaw: 0,
    currentGazePitch: 0,
    bookIdleSec: 0,
    idleAttentionBlend: 0,
    cameraLookYaw: 0.36,
    cameraLookPitch: 0.03,
    currentCameraYaw: 0.36,
    currentCameraPitch: 0.03,
    directHovered: false,
    prevDirectHovered: false,
    wingFlapActive: false,
    wingFlapSource: 'none',
    wingFlapProgress: 0,
    nextPeriodicFlapInSec: OWL_WING_FLAP_CONFIG.initialPeriodicDelaySec,
    hoverFlapCooldownSec: 0,
    wingFlapCount: 0,
  };
}

export interface TwilightOwlPose {
  visible: boolean;
  state: TwilightOwlState;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  /** 0 = wings spread wide in flight/display, 1 = wings folded snugly while perched */
  wingFold: number;
  /** Shoulder flapping angle while airborne or displaying (rad) */
  wingFlapAngle: number;
  /** Outer hand-wing (elbow/carpal) fold: 0 = extended primary fan, 1 = tucked along flank */
  wingElbowFold: number;
  /** Secondary phase-lagged carpal/wrist flex during active wingbeats (rad) */
  wingWristLag: number;
  /** 0..1 interactive majestic wing-display elevation */
  wingSpreadDisplay: number;
  /** True while a perched periodic or hover-triggered wing-flap is active */
  wingFlapActive: boolean;
  /** 0..1 fanning of the 5 barred tail rectrices (flared on landing, takeoff, and wing display) */
  tailSpread: number;
  /** Tail pitch angle relative to body (rad) */
  tailPitch: number;
  /** Expressive perched owl head swivel around Y (rad) */
  headYaw: number;
  /** Expressive owl head nod / gaze pitch around X (rad) */
  headPitch: number;
  /** Inquisitive owl head cock around Z (rad) */
  headTilt: number;
  /** 0..1 inflatable gular/chest sac puffing during two-syllable hoot + subtle breathing */
  throatInflate: number;
  /** 0..1 lower hooked mandible opening synced with hooting */
  beakOpen: number;
  /** Independent left plumicorn (ear tuft) elevation offset (rad, positive = perked upright) */
  earTuftPerkLeft: number;
  /** Independent right plumicorn (ear tuft) elevation offset (rad, positive = perked upright) */
  earTuftPerkRight: number;
  /** Supraorbital raptor brow angle offset (rad) */
  browFurrow: number;
  /** Pupil dilation scale (smaller = focused pinpoint on hover/curious, larger = calm nocturnal) */
  pupilDilation: number;
  /** 0 = open reaching talons in flight flare, 1 = tightly clasping streetlamp hood */
  talonGrip: number;
  /** 0..1 contour feather ruffle expansion */
  bodyRuffle: number;
  /** Luminous glowing golden-amber eye intensity (0 = away, ~1..1.45 = glowing in twilight) */
  eyeGlowIntensity: number;
  /** Natural eyelid openness (1 = open, 0 = brief blink) */
  eyeOpenFactor: number;
  /** 0..1 strength of idle camera-gazing & gentle inquisitive head sway */
  idleAttentionBlend: number;
}

export const OWL_FLIGHT_CONFIG = {
  /** Flight arrival duration in seconds */
  arriveDurationSec: 1.45,
  /** Flight departure duration in seconds */
  departDurationSec: 1.35,
  /** High snowy twilight approach origin outside the upper-left window */
  arriveStart: { x: -2.45, y: 2.55, z: -6.85 },
  arriveCtrl1: { x: -0.45, y: 2.05, z: -5.55 },
  arriveCtrl2: { x: 1.45, y: 1.25, z: -4.05 },
  /** Graceful upward departure sweep into the upper-right sky */
  departCtrl1: { x: 3.15, y: 1.55, z: -4.65 },
  departCtrl2: { x: 4.95, y: 2.55, z: -6.05 },
  departEnd: { x: 7.45, y: 3.85, z: -7.75 },
  /** Perched 3/4 body yaw matching the reference portrait (shows barred belly + dappled folded wing) */
  perchedYaw: -0.42,
} as const;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(1e-6, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function cubicBezier1D(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const u = 1 - t;
  return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
}

function cubicBezierDeriv1D(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const u = 1 - t;
  return 3 * u * u * (p1 - p0) + 6 * u * t * (p2 - p1) + 3 * t * t * (p3 - p2);
}

/**
 * Triggers the next expressive owl interaction in deterministic rotation (`hoot` -> `wing-stretch` -> `curious-tilt`)
 * whenever the owl is visible and arriving/perched.
 */
export function triggerOwlInteraction(
  prev: OwlInteractionState,
  owlState: TwilightOwlState,
): {
  next: OwlInteractionState;
  triggered: Exclude<OwlInteractionKind, 'none'> | null;
} {
  if (owlState === 'away' || owlState === 'departing') {
    return { next: prev, triggered: null };
  }

  const kind = OWL_INTERACTION_CYCLE[prev.reactionCount % OWL_INTERACTION_CYCLE.length];
  return {
    next: {
      ...prev,
      activeKind: kind,
      progress: 0,
      reactionCount: prev.reactionCount + 1,
    },
    triggered: kind,
  };
}

/**
 * Computes natural local head yaw & pitch (in radians) for the perched owl to look directly
 * toward the given 3D camera world position, compensating for the body's 3/4 perched yaw.
 */
export function computeOwlCameraLookAngles(
  cameraWorldX: number,
  cameraWorldY: number,
  cameraWorldZ: number,
): { yaw: number; pitch: number } {
  const headX = STREETLAMP_LAYOUT.perchWorldX;
  const headY = STREETLAMP_LAYOUT.perchWorldY + OWL_IDLE_ATTENTION_CONFIG.headHeightOffset;
  const headZ = STREETLAMP_LAYOUT.perchWorldZ;

  const dx = cameraWorldX - headX;
  const dy = cameraWorldY - headY;
  const dz = cameraWorldZ - headZ;
  const horizDist = Math.max(1e-4, Math.hypot(dx, dz));

  const worldYaw = Math.atan2(dx, dz);
  let localYaw = worldYaw - OWL_FLIGHT_CONFIG.perchedYaw;
  while (localYaw > Math.PI) localYaw -= Math.PI * 2;
  while (localYaw < -Math.PI) localYaw += Math.PI * 2;

  // Three.js +Z forward right-hand rule: positive X rotation pitches head downward, negative pitches upward
  const localPitch = -Math.atan2(dy, horizDist);

  return {
    yaw: clamp(
      localYaw,
      -OWL_IDLE_ATTENTION_CONFIG.maxCameraYawRad,
      OWL_IDLE_ATTENTION_CONFIG.maxCameraYawRad,
    ),
    pitch: clamp(
      localPitch,
      -OWL_IDLE_ATTENTION_CONFIG.maxCameraPitchRad,
      OWL_IDLE_ATTENTION_CONFIG.maxCameraPitchRad,
    ),
  };
}

/**
 * Resets the book inactivity timer whenever the user turns a page, hovers, or interacts with the book.
 * Existing `idleAttentionBlend` is left untouched so `stepOwlInteractionState` eases it back smoothly.
 */
export function resetOwlBookIdle(prev: OwlInteractionState): OwlInteractionState {
  if (prev.bookIdleSec === 0) return prev;
  return {
    ...prev,
    bookIdleSec: 0,
  };
}

/**
 * Advances live pointer gaze tracking, hover attentiveness, book-inactivity camera attention,
 * and active click reaction progress.
 */
export function stepOwlInteractionState(
  prev: OwlInteractionState,
  owlState: TwilightOwlState,
  dt: number,
  idleDt?: number,
): OwlInteractionState {
  const safeDt = clamp(dt, 0, 0.25);
  const realIdleDt = clamp(idleDt ?? safeDt, 0, 5.0);
  const canAttend = owlState === 'perched';
  const dampFast = 1 - Math.exp(-8.5 * safeDt);
  const dampGaze = 1 - Math.exp(-7.2 * safeDt);
  const dampCamera = 1 - Math.exp(-3.4 * safeDt);

  const targetHover = prev.hovered && canAttend ? 1 : 0;
  const hoverBlend = prev.hoverBlend + (targetHover - prev.hoverBlend) * dampFast;

  const targetYaw = canAttend && prev.hovered ? clamp(prev.pointerYaw, -1, 1) : 0;
  const targetPitch = canAttend && prev.hovered ? clamp(prev.pointerPitch, -1, 1) : 0;
  const currentGazeYaw = prev.currentGazeYaw + (targetYaw - prev.currentGazeYaw) * dampGaze;
  const currentGazePitch = prev.currentGazePitch + (targetPitch - prev.currentGazePitch) * dampGaze;

  const bookIdleSec = Math.min(60, prev.bookIdleSec + realIdleDt);
  const threshold = OWL_IDLE_ATTENTION_CONFIG.bookIdleThresholdSec;
  const rampEnd = threshold + OWL_IDLE_ATTENTION_CONFIG.blendInDurationSec;
  const targetIdleAttention = canAttend ? smoothstep(threshold, rampEnd, bookIdleSec) : 0;
  const idleRate = targetIdleAttention >= prev.idleAttentionBlend ? 2.8 : 5.8;
  const dampIdle = 1 - Math.exp(-idleRate * safeDt);
  const idleAttentionBlend =
    prev.idleAttentionBlend + (targetIdleAttention - prev.idleAttentionBlend) * dampIdle;

  const currentCameraYaw =
    prev.currentCameraYaw + (prev.cameraLookYaw - prev.currentCameraYaw) * dampCamera;
  const currentCameraPitch =
    prev.currentCameraPitch + (prev.cameraLookPitch - prev.currentCameraPitch) * dampCamera;

  let activeKind = prev.activeKind;
  let progress = prev.progress;

  if (owlState === 'away' || owlState === 'departing') {
    activeKind = 'none';
    progress = 0;
  } else if (activeKind !== 'none' && owlState === 'perched') {
    const dur = OWL_INTERACTION_DURATIONS[activeKind];
    progress += safeDt / dur;
    if (progress >= 1) {
      activeKind = 'none';
      progress = 0;
    }
  }

  // Periodic ambient & direct-hover wing-flap state machine (while perched)
  let wingFlapActive = prev.wingFlapActive;
  let wingFlapSource = prev.wingFlapSource;
  let wingFlapProgress = prev.wingFlapProgress;
  let nextPeriodicFlapInSec = prev.nextPeriodicFlapInSec;
  let hoverFlapCooldownSec = Math.max(0, prev.hoverFlapCooldownSec - realIdleDt);
  let wingFlapCount = prev.wingFlapCount;
  let prevDirectHovered = prev.directHovered;

  const nextPeriodicInterval = (count: number) =>
    OWL_WING_FLAP_CONFIG.periodicIntervalSec + ((count % 3) - 1) * 1.6;

  if (!canAttend) {
    wingFlapActive = false;
    wingFlapProgress = 0;
    nextPeriodicFlapInSec = OWL_WING_FLAP_CONFIG.initialPeriodicDelaySec;
    hoverFlapCooldownSec = 0;
    prevDirectHovered = false;
  } else if (activeKind === 'wing-stretch') {
    // Yield cleanly to dramatic click wing-stretch without overlapping or double-flapping
    wingFlapActive = false;
    wingFlapProgress = 0;
    nextPeriodicFlapInSec = nextPeriodicInterval(wingFlapCount);
  } else if (wingFlapActive) {
    wingFlapProgress += safeDt / OWL_WING_FLAP_CONFIG.durationSec;
    if (wingFlapProgress >= 1) {
      wingFlapActive = false;
      wingFlapProgress = 0;
      nextPeriodicFlapInSec = nextPeriodicInterval(wingFlapCount);
    }
  } else {
    nextPeriodicFlapInSec = Math.max(0, nextPeriodicFlapInSec - realIdleDt);
    const hoverEntered = prev.directHovered && !prev.prevDirectHovered;
    if (hoverEntered && hoverFlapCooldownSec <= 0) {
      wingFlapActive = true;
      wingFlapSource = 'hover';
      wingFlapProgress = 0;
      wingFlapCount += 1;
      hoverFlapCooldownSec = OWL_WING_FLAP_CONFIG.hoverCooldownSec;
      nextPeriodicFlapInSec = nextPeriodicInterval(wingFlapCount);
    } else if (nextPeriodicFlapInSec <= 0) {
      wingFlapActive = true;
      wingFlapSource = 'periodic';
      wingFlapProgress = 0;
      wingFlapCount += 1;
      nextPeriodicFlapInSec = nextPeriodicInterval(wingFlapCount);
    }
  }

  return {
    ...prev,
    activeKind,
    progress,
    hoverBlend,
    currentGazeYaw,
    currentGazePitch,
    bookIdleSec,
    idleAttentionBlend,
    currentCameraYaw,
    currentCameraPitch,
    prevDirectHovered,
    wingFlapActive,
    wingFlapSource,
    wingFlapProgress,
    nextPeriodicFlapInSec,
    hoverFlapCooldownSec,
    wingFlapCount,
  };
}

/**
 * Advances the twilight owl finite state machine smoothly given `dt` and whether
 * the active lighting mood is `'twilight'`.
 */
export function stepTwilightOwlState(
  prev: OwlFlightStateData,
  isTwilight: boolean,
  dt: number,
): OwlFlightStateData {
  const safeDt = Math.max(0, Math.min(dt, 0.25));
  let { state, flightProgress } = prev;

  if (isTwilight) {
    if (state === 'away') {
      state = 'arriving';
      flightProgress = 0;
    } else if (state === 'departing') {
      // Turn right back toward the lamp cleanly from current altitude progress
      state = 'arriving';
      flightProgress = clamp01(1 - flightProgress);
    }

    if (state === 'arriving') {
      flightProgress = clamp01(flightProgress + safeDt / OWL_FLIGHT_CONFIG.arriveDurationSec);
      if (flightProgress >= 1) {
        state = 'perched';
        flightProgress = 1;
      }
    }
  } else {
    if (state === 'perched') {
      state = 'departing';
      flightProgress = 0;
    } else if (state === 'arriving') {
      state = 'departing';
      flightProgress = clamp01(1 - flightProgress);
    }

    if (state === 'departing') {
      flightProgress = clamp01(flightProgress + safeDt / OWL_FLIGHT_CONFIG.departDurationSec);
      if (flightProgress >= 1) {
        state = 'away';
        flightProgress = 0;
      }
    }
  }

  return {
    state,
    flightProgress,
    targetTwilight: isTwilight,
  };
}

/**
 * Evaluates exact 3D position, flight/perch orientation, two-jointed wing & 5-feather tail kinematics,
 * live gaze tracking, expressive interactive behaviors (`hoot`, `wing-stretch`, `curious-tilt`),
 * and glowing golden-amber eye intensity.
 */
export function evaluateTwilightOwlPose(
  flight: OwlFlightStateData,
  elapsedSec: number,
  interaction?: OwlInteractionState,
): TwilightOwlPose {
  const perchX = STREETLAMP_LAYOUT.perchWorldX;
  const perchY = STREETLAMP_LAYOUT.perchWorldY;
  const perchZ = STREETLAMP_LAYOUT.perchWorldZ;

  if (flight.state === 'away') {
    return {
      visible: false,
      state: 'away',
      x: OWL_FLIGHT_CONFIG.arriveStart.x,
      y: OWL_FLIGHT_CONFIG.arriveStart.y,
      z: OWL_FLIGHT_CONFIG.arriveStart.z,
      yaw: 0,
      pitch: 0,
      roll: 0,
      wingFold: 0,
      wingFlapAngle: 0,
      wingElbowFold: 0,
      wingWristLag: 0,
      wingSpreadDisplay: 0,
      wingFlapActive: false,
      tailSpread: 0,
      tailPitch: -0.34,
      headYaw: 0,
      headPitch: 0,
      headTilt: 0,
      throatInflate: 0,
      beakOpen: 0,
      earTuftPerkLeft: 0,
      earTuftPerkRight: 0,
      browFurrow: 0,
      pupilDilation: 1,
      talonGrip: 1,
      bodyRuffle: 0,
      eyeGlowIntensity: 0,
      eyeOpenFactor: 1,
      idleAttentionBlend: 0,
    };
  }

  // Subtle organic blink once every ~5.4 seconds (brief 0.14s blink)
  const blinkCycle = elapsedSec % 5.4;
  let eyeOpenFactor =
    blinkCycle > 5.26 ? Math.abs(Math.cos(((blinkCycle - 5.26) / 0.14) * Math.PI)) : 1.0;

  if (flight.state === 'perched') {
    const hover = interaction?.hoverBlend ?? 0;
    const gazeYaw = (interaction?.currentGazeYaw ?? 0) * 0.68;
    const gazePitch = (interaction?.currentGazePitch ?? 0) * 0.36;

    const breathWave = Math.sin(elapsedSec * 2.15);
    const breathBob = breathWave * 0.006;

    // Natural nocturnal owl scan centered facing the viewer (+0.36 counters the 3/4 body angle!)
    const idleAttention = clamp01(interaction?.idleAttentionBlend ?? 0);
    const effectiveIdle = idleAttention * (1 - hover * 0.85);
    const idleScanWeight = (1 - hover * 0.78) * (1 - effectiveIdle * 0.90);
    const saccadePhase = elapsedSec * 0.52;
    const smoothScan =
      Math.sin(saccadePhase) * 0.24 +
      Math.sin(saccadePhase * 2.1 + 0.7) * 0.06;

    let headYaw = 0.36 + smoothScan * idleScanWeight + gazeYaw;
    let headPitch = 0.03 + Math.sin(elapsedSec * 0.78 + 0.5) * 0.045 * idleScanWeight - gazePitch;
    let headTilt = Math.sin(elapsedSec * 0.46 + 1.1) * 0.08 * idleScanWeight + gazeYaw * 0.14;

    // When the user hasn't interacted with the book for a while, the perched owl gently
    // turns its head directly toward the camera with a soft, inquisitive side-to-side sway & bob
    if (effectiveIdle > 0.001) {
      const camYaw = interaction?.currentCameraYaw ?? 0.36;
      const camPitch = interaction?.currentCameraPitch ?? 0.03;
      const idleYawTarget = camYaw + Math.sin(elapsedSec * 0.82) * 0.05;
      const idlePitchTarget = camPitch + Math.sin(elapsedSec * 1.65 + 0.4) * 0.055;
      const idleTiltSway =
        Math.sin(elapsedSec * 1.15) * 0.21 + Math.sin(elapsedSec * 0.48 + 0.9) * 0.08;

      headYaw = headYaw * (1 - effectiveIdle) + idleYawTarget * effectiveIdle;
      headPitch = headPitch * (1 - effectiveIdle) + idlePitchTarget * effectiveIdle;
      headTilt = headTilt * (1 - effectiveIdle) + idleTiltSway * effectiveIdle;
    }

    let bodyPitch = 0.02 + breathWave * 0.012 + effectiveIdle * 0.018;
    let bodyYOffset = breathBob;
    let wingFold = 1.0;
    let wingElbowFold = 1.0;
    let wingWristLag = 0;
    let wingFlapAngle = 0;
    let wingSpreadDisplay = 0;
    let tailSpread = 0.08 + hover * 0.06;
    let tailPitch = -0.34;
    let throatInflate = 0.08 + (breathWave * 0.5 + 0.5) * 0.08;
    let beakOpen = 0;
    let earTuftPerkLeft = hover * 0.24 + effectiveIdle * 0.08 + Math.sin(elapsedSec * 1.7) * 0.03;
    let earTuftPerkRight =
      hover * 0.24 + effectiveIdle * 0.08 + Math.cos(elapsedSec * 1.9 + 0.6) * 0.03;
    let browFurrow = hover * 0.12;
    let pupilDilation = 1.04 - hover * 0.14 - effectiveIdle * 0.06;
    let bodyRuffle = hover * 0.08;
    let extraGlow = hover * 0.22 + effectiveIdle * 0.11;

    const activeKind = interaction?.activeKind ?? 'none';
    const p = clamp01(interaction?.progress ?? 0);
    const ambientFlapActive = Boolean(interaction?.wingFlapActive && activeKind !== 'wing-stretch');

    // Lively periodic or hover-triggered 2-beat wing-flap with delayed primary wrist whip
    if (ambientFlapActive && interaction) {
      const fp = clamp01(interaction.wingFlapProgress);
      const flapEnv = smoothstep(0.0, 0.16, fp) * (1 - smoothstep(0.76, 1.0, fp));
      const strength = interaction.wingFlapSource === 'hover' ? 1.0 : 0.86;
      const strokePhase = clamp01((fp - 0.06) / 0.80) * Math.PI * 4.0;
      const beatWave = Math.sin(strokePhase);
      const wristWave = Math.sin(strokePhase - 0.62);

      wingFold = 1 - flapEnv * 0.88 * strength;
      wingElbowFold = 1 - flapEnv * 0.92 * strength;
      wingSpreadDisplay = flapEnv * 0.62 * strength;
      wingFlapAngle = flapEnv * (0.22 + beatWave * 0.54) * strength;
      wingWristLag = flapEnv * wristWave * 0.34 * strength;

      bodyYOffset += flapEnv * (0.015 + Math.max(0, -beatWave) * 0.014) * strength;
      bodyPitch -= flapEnv * (0.065 + Math.max(0, beatWave) * 0.03) * strength;
      tailSpread = Math.max(tailSpread, flapEnv * 0.68 * strength);
      tailPitch = Math.max(tailPitch, -0.34 + flapEnv * 0.24 * strength);
      bodyRuffle = Math.max(bodyRuffle, flapEnv * 0.36 * strength);
      earTuftPerkLeft += flapEnv * 0.22 * strength;
      earTuftPerkRight += flapEnv * 0.22 * strength;
      extraGlow += flapEnv * 0.18 * strength;
    }

    if (activeKind === 'hoot') {
      // Classic Eurasian eagle-owl two-syllable deep resonant hoot: "У-ух ... у-хууу"
      const syl1 = Math.exp(-Math.pow((p - 0.20) / 0.10, 2));
      const syl2 = Math.exp(-Math.pow((p - 0.62) / 0.18, 2));
      const hootEnv = clamp01(syl1 * 0.92 + syl2 * 1.0);
      const bowEnv = smoothstep(0.0, 0.16, p) * (1 - smoothstep(0.80, 1.0, p));

      throatInflate = clamp01(throatInflate + hootEnv * 0.92);
      beakOpen = clamp01(syl1 * 0.72 + syl2 * 0.95);
      // Owl leans forward slightly and bows head gently as its white-buff throat sac resonates
      bodyPitch += bowEnv * 0.14;
      headPitch += bowEnv * 0.16 - hootEnv * 0.06;
      headYaw *= 1 - bowEnv * 0.65;
      earTuftPerkLeft += bowEnv * 0.34;
      earTuftPerkRight += bowEnv * 0.34;
      tailPitch = -0.34 + hootEnv * 0.18;
      tailSpread = Math.max(tailSpread, hootEnv * 0.32);
      bodyRuffle = Math.max(bodyRuffle, bowEnv * 0.28);
      extraGlow += hootEnv * 0.28;
    } else if (activeKind === 'wing-stretch') {
      // Majestic raptor mantle/wing display: unfolds two-jointed wings & fans barred tail, then settles
      const openArch = smoothstep(0.0, 0.18, p) * (1 - smoothstep(0.72, 1.0, p));
      const crestFlutter = Math.sin(p * Math.PI * 3.0) * 0.16 * openArch;

      wingFold = 1 - openArch * 0.96;
      wingElbowFold = 1 - openArch * 0.98;
      wingSpreadDisplay = openArch;
      wingFlapAngle = 0.34 * openArch + crestFlutter;
      wingWristLag = Math.sin(p * Math.PI * 3.0 - 0.55) * 0.18 * openArch;
      tailSpread = Math.max(tailSpread, openArch * 0.95);
      tailPitch = -0.34 + openArch * 0.28;
      bodyYOffset += openArch * 0.024;
      bodyPitch -= openArch * 0.09;
      headPitch -= openArch * 0.10;
      beakOpen = openArch * 0.34;
      earTuftPerkLeft += openArch * 0.42;
      earTuftPerkRight += openArch * 0.42;
      browFurrow += openArch * 0.28;
      bodyRuffle = Math.max(bodyRuffle, openArch * 0.45);
      extraGlow += openArch * 0.32;
    } else if (activeKind === 'curious-tilt') {
      // Iconic inquisitive owl 36-degree head cock + expressive double blink + asymmetric ear-tuft twitch
      const tiltEnv = smoothstep(0.0, 0.22, p) * (1 - smoothstep(0.76, 1.0, p));
      const blink1 = Math.exp(-Math.pow((p - 0.18) / 0.045, 2));
      const blink2 = Math.exp(-Math.pow((p - 0.56) / 0.045, 2));
      eyeOpenFactor = Math.min(eyeOpenFactor, clamp01(1 - Math.max(blink1, blink2) * 0.96));

      headTilt += tiltEnv * 0.62; // ~35.5° curious head tilt!
      headYaw = headYaw * (1 - tiltEnv * 0.6) + tiltEnv * 0.16;
      headPitch -= tiltEnv * 0.08;
      earTuftPerkLeft += tiltEnv * 0.46;
      earTuftPerkRight -= tiltEnv * 0.18 + Math.sin(p * Math.PI * 4) * 0.14 * tiltEnv;
      pupilDilation = 0.80 + (1 - tiltEnv) * 0.18;
      extraGlow += tiltEnv * 0.26;
    }

    const eyeGlowIntensity =
      (1.14 + Math.sin(elapsedSec * 2.8) * 0.10 + extraGlow) * (0.25 + 0.75 * eyeOpenFactor);

    return {
      visible: true,
      state: 'perched',
      x: perchX,
      y: perchY + bodyYOffset,
      z: perchZ,
      yaw: OWL_FLIGHT_CONFIG.perchedYaw,
      pitch: bodyPitch,
      roll: 0,
      wingFold,
      wingFlapAngle,
      wingElbowFold,
      wingWristLag,
      wingSpreadDisplay,
      wingFlapActive: ambientFlapActive,
      tailSpread,
      tailPitch,
      headYaw,
      headPitch,
      headTilt,
      throatInflate,
      beakOpen,
      earTuftPerkLeft,
      earTuftPerkRight,
      browFurrow,
      pupilDilation,
      talonGrip: 1,
      bodyRuffle,
      eyeGlowIntensity,
      eyeOpenFactor,
      idleAttentionBlend: effectiveIdle,
    };
  }

  if (flight.state === 'arriving') {
    // Ease-out deceleration for authentic owl landing flare onto the streetlamp
    const rawT = clamp01(flight.flightProgress);
    const t = 1 - Math.pow(1 - rawT, 2.2);
    const p0 = OWL_FLIGHT_CONFIG.arriveStart;
    const p1 = OWL_FLIGHT_CONFIG.arriveCtrl1;
    const p2 = OWL_FLIGHT_CONFIG.arriveCtrl2;

    const x = cubicBezier1D(p0.x, p1.x, p2.x, perchX, t);
    const y = cubicBezier1D(p0.y, p1.y, p2.y, perchY, t);
    const z = cubicBezier1D(p0.z, p1.z, p2.z, perchZ, t);

    const dx = cubicBezierDeriv1D(p0.x, p1.x, p2.x, perchX, t);
    const dy = cubicBezierDeriv1D(p0.y, p1.y, p2.y, perchY, t);
    const dz = cubicBezierDeriv1D(p0.z, p1.z, p2.z, perchZ, t);

    const flightYaw = Math.atan2(dx, dz);
    // Smoothly pivot toward the window during final 32% landing flare via shortest angular arc
    const landBlend = clamp01((rawT - 0.68) / 0.32);
    const smoothLand = landBlend * landBlend * (3 - 2 * landBlend);
    let yawDiff = OWL_FLIGHT_CONFIG.perchedYaw - flightYaw;
    while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
    while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
    const yaw = flightYaw + yawDiff * smoothLand;

    // Gentle forward pitch in flight, pitching upright for aerodynamic braking flare right before landing
    const flightPitch = Math.max(-0.35, Math.min(0.45, -Math.atan2(dy, Math.hypot(dx, dz) || 1) * 0.55));
    const flareBell = Math.sin(smoothLand * Math.PI);
    const flarePitch = flareBell * -0.28;
    const pitch = flightPitch * (1 - smoothLand) + flarePitch;
    const roll = (1 - smoothLand) * -0.18 * Math.sin(rawT * Math.PI);

    // Wide silent owl wingbeats that flare forward on braking and fold snugly as talons clasp the lantern
    const wingFold = smoothstep(0.35, 1.0, smoothLand);
    const wingElbowFold = smoothstep(0.25, 1.0, smoothLand);
    const wingFlapAngle = Math.sin(elapsedSec * 9.2) * 0.68 * (1 - smoothLand * 0.85) + flareBell * 0.24;
    // Tail fans wide during aerodynamic landing flare, then tucks neatly on perch
    const tailSpread = clamp01(0.38 * (1 - smoothLand) + flareBell * 0.85);
    const tailPitch = -0.18 - smoothLand * 0.16 + flareBell * 0.25;
    // Talons open forward to catch the snowy hood during landing flare, then clasp tightly at t = 1
    const talonGrip = smoothstep(0.55, 1.0, smoothLand);
    const eyeGlowIntensity = (0.78 + 0.42 * rawT) * (0.25 + 0.75 * eyeOpenFactor);

    return {
      visible: true,
      state: 'arriving',
      x,
      y,
      z,
      yaw,
      pitch,
      roll,
      wingFold,
      wingFlapAngle,
      wingElbowFold,
      wingWristLag: Math.sin(elapsedSec * 9.2 - 0.6) * 0.24 * (1 - smoothLand * 0.85),
      wingSpreadDisplay: flareBell * 0.5,
      wingFlapActive: false,
      tailSpread,
      tailPitch,
      headYaw: 0,
      headPitch: flareBell * 0.12,
      headTilt: 0,
      throatInflate: 0.08,
      beakOpen: 0,
      earTuftPerkLeft: -0.25 * (1 - smoothLand),
      earTuftPerkRight: -0.25 * (1 - smoothLand),
      browFurrow: 0.15,
      pupilDilation: 0.94,
      talonGrip,
      bodyRuffle: flareBell * 0.22,
      eyeGlowIntensity,
      eyeOpenFactor,
      idleAttentionBlend: 0,
    };
  }

  // Departing: graceful wing-spread lift-off into the upper-right sky
  const rawT = clamp01(flight.flightProgress);
  const t = rawT * rawT * (3 - 2 * rawT);
  const p1 = OWL_FLIGHT_CONFIG.departCtrl1;
  const p2 = OWL_FLIGHT_CONFIG.departCtrl2;
  const p3 = OWL_FLIGHT_CONFIG.departEnd;

  const x = cubicBezier1D(perchX, p1.x, p2.x, p3.x, t);
  const y = cubicBezier1D(perchY, p1.y, p2.y, p3.y, t);
  const z = cubicBezier1D(perchZ, p1.z, p2.z, p3.z, t);

  const dx = cubicBezierDeriv1D(perchX, p1.x, p2.x, p3.x, t);
  const dy = cubicBezierDeriv1D(perchY, p1.y, p2.y, p3.y, t);
  const dz = cubicBezierDeriv1D(perchZ, p1.z, p2.z, p3.z, t);

  const launchBlend = clamp01(rawT / 0.24);
  const flightYaw = Math.atan2(dx, dz);
  const yaw = OWL_FLIGHT_CONFIG.perchedYaw + (flightYaw - OWL_FLIGHT_CONFIG.perchedYaw) * launchBlend;
  const pitch = Math.max(-0.42, Math.min(0.32, -Math.atan2(dy, Math.hypot(dx, dz) || 1) * 0.55));
  const roll = Math.sin(rawT * Math.PI) * 0.22;
  const wingFold = 1 - launchBlend;
  const wingElbowFold = 1 - launchBlend;
  const wingFlapAngle = Math.sin(elapsedSec * 10.2) * 0.74 * launchBlend;
  const tailSpread = clamp01(launchBlend * 0.65);
  const eyeGlowIntensity = Math.max(0, 1 - rawT * 1.4);

  return {
    visible: true,
    state: 'departing',
    x,
    y,
    z,
    yaw,
    pitch,
    roll,
    wingFold,
    wingFlapAngle,
    wingElbowFold,
    wingWristLag: Math.sin(elapsedSec * 10.2 - 0.6) * 0.26 * launchBlend,
    wingSpreadDisplay: 0,
    wingFlapActive: false,
    tailSpread,
    tailPitch: -0.16,
    headYaw: 0,
    headPitch: -0.08,
    headTilt: 0,
    throatInflate: 0.05,
    beakOpen: 0,
    earTuftPerkLeft: -0.28 * launchBlend,
    earTuftPerkRight: -0.28 * launchBlend,
    browFurrow: 0.1,
    pupilDilation: 0.95,
    talonGrip: 1 - launchBlend * 0.5,
    bodyRuffle: 0,
    eyeGlowIntensity,
    eyeOpenFactor,
    idleAttentionBlend: 0,
  };
}
