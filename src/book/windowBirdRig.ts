import * as THREE from 'three';
import {
  createFeatherActivationState,
  createFloorSeedScatterPool,
  createWindowBirdIdleState,
  DEFAULT_WINDOW_BIRD_CAGE_STYLE,
  evaluateFeatherActivationPose,
  evaluateWindowBirdPose,
  sanitizeBirdCageStyle,
  stepFeatherActivation,
  stepFloorSeedScatter,
  stepWindowBirdIdleState,
  triggerFeatherActivation,
  triggerFloorSeedScatter,
  triggerWindowBirdCareReaction,
  WINDOW_BIRD_PLACEMENT,
  type BirdCageStyleId,
  type WindowBirdCareAction,
  type WindowBirdIdleState,
  type WindowBirdSpeciesId,
} from './windowBirdMath';
import {
  buildAllRealisticWindowBirds,
  type AvianEyeRig,
  type AvianLegRig,
  type AvianWingRig,
  type SculptedBirdParts,
} from './windowBirdPlumage';
import {
  CAGE_SWING_PIVOT_Y,
  CAGE_SWING_PIVOT_Z,
  CAGE_SWING_ROPE_LEN,
  WINDOW_BIRD_ANCHOR_SCALE,
  commandBirdFlightTo,
  createCageFlightState,
  evaluateCageFlightPose,
  nudgeCageSwing,
  stepCageFlightState,
  triggerScenicCageFlight,
  type CageFlightPhase,
  type CagePerchSpotId,
} from './windowBirdFlightMath';
import {
  applyDirectPetStroke,
  createAvianSkeletonAnimState,
  createDirectPettingState,
  endDirectPetStroke,
  evaluateAvianSkeletalPose,
  setAvianCursorLookTarget,
  solveArticulatedToePose,
  solvePerchLegIK,
  stepAvianSkeletonAnim,
  stepDirectPettingState,
  triggerAvianInteractionExpression,
  type BirdPetZone,
  type DirectPetStrokeResult,
  type FootSurfaceMode,
} from './windowBirdSkeletonMath';

export type CageInteractiveZone =
  | 'swing'
  | 'floor'
  | 'floor-feeder'
  | 'floor-water'
  | 'perch'
  | 'door'
  | 'bell'
  | 'treat';

// Module-scope scratch math objects (zero per-frame GC allocation)
const _upAxis = new THREE.Vector3(0, 1, 0);
const _ikFoot = new THREE.Vector3();
const _ikAnkle = new THREE.Vector3();
const _ikHip = new THREE.Vector3();
const _ikSegDir = new THREE.Vector3();
const _localStrokeScratch = new THREE.Vector3();
const _localZoneScratch = new THREE.Vector3();

function applyArticulatedLegIK(
  leg: AvianLegRig,
  restHipY: number,
  spacingX: number,
  pelvisX: number,
  pelvisY: number,
  pelvisZ: number,
  airborneBlend: number,
  torsoPitch: number,
  flatBlend: number,
  stepLiftY: number,
  stepOffsetZ: number,
  surfaceMode: FootSurfaceMode,
  surfacePitch: number,
  sleepLock: number,
  surfaceGripTightness: number,
  surfaceRadiusLocal: number,
): void {
  const ik = solvePerchLegIK(
    leg.side,
    spacingX,
    restHipY,
    pelvisX,
    pelvisY,
    pelvisZ,
    airborneBlend,
    {
      torsoPitch,
      flatBlend,
      stepLiftY,
      stepOffsetZ,
      surfaceMode,
      surfacePitch,
      sleepLock,
    },
  );
  _ikFoot.set(ik.footPos[0], ik.footPos[1], ik.footPos[2]);
  _ikAnkle.set(ik.anklePos[0], ik.anklePos[1], ik.anklePos[2]);
  _ikHip.set(ik.hipPos[0], ik.hipPos[1], ik.hipPos[2]);

  leg.footGroup.position.copy(_ikFoot);
  leg.ankleMesh.position.copy(_ikAnkle);

  _ikSegDir.subVectors(_ikAnkle, _ikFoot);
  const tarsLen = Math.max(0.006, _ikSegDir.length());
  leg.tarsusGroup.position.copy(_ikFoot);
  leg.tarsusGroup.scale.set(1, tarsLen, 1);
  leg.tarsusGroup.quaternion.setFromUnitVectors(_upAxis, _ikSegDir.divideScalar(tarsLen));

  _ikSegDir.subVectors(_ikHip, _ikAnkle);
  const tibiLen = Math.max(0.006, _ikSegDir.length());
  leg.tibiGroup.position.copy(_ikAnkle);
  leg.tibiGroup.scale.set(1, tibiLen, 1);
  leg.tibiGroup.quaternion.setFromUnitVectors(_upAxis, _ikSegDir.divideScalar(tibiLen));

  // Keep feathered thigh cuff cleanly anchored along upper tibiotarsus bone so it never detaches!
  leg.thighShell.position.set(
    ik.hipPos[0] * 0.78 + ik.anklePos[0] * 0.22,
    ik.hipPos[1] * 0.78 + ik.anklePos[1] * 0.22,
    ik.hipPos[2] * 0.78 + ik.anklePos[2] * 0.22,
  );
  leg.thighShell.rotation.x = Math.max(-0.5, Math.min(0.85, 0.24 + ik.thighPitch * 0.55));
  leg.thighShell.rotation.z = ik.thighRoll;

  // Dynamically articulate every toe phalanx: analytic wrap around exact wooden perch/swing/rim radius OR flush flat on floor!
  for (let i = 0; i < leg.toes.length; i++) {
    const toe = leg.toes[i];
    const pose = solveArticulatedToePose(
      toe.spec,
      flatBlend,
      airborneBlend,
      stepLiftY,
      surfaceGripTightness,
      surfaceRadiusLocal,
    );
    toe.root.rotation.y = pose.yaw;
    toe.root.rotation.x = pose.proxPitch;
    toe.midPivot.rotation.x = pose.midPitch;
    toe.clawPivot.rotation.x = pose.clawPitch;
  }
}

/**
 * Smoothly drives the 3-bone sculpted 3D avian wing (`shoulder` -> `forearm` -> `hand` + `alula`)
 * from sleek folded flank resting pose (`unfold = 0`) to wide dynamic figure-8 flapping flight (`unfold = 1`),
 * layering forward/back aerodynamic sweep, pronation/supination twist, perched stretches,
 * silk-smooth activation feather unfurling + swaying ripple, and swing stabilization — while preserving
 * vertical shingle tier clearance so wing feathers never clip into the torso or one another.
 */
function applySculptedWingPose(
  wing: AvianWingRig,
  unfold: number,
  flapAngle: number,
  wingSweep: number,
  wingPronation: number,
  elbowFold: number,
  primaryFan: number,
  idleSpread: number,
  idleExtend: number,
  alulaFlare: number,
  activationUnfurl = 0,
  wingSway = 0,
  featherTipRipple = 0,
  shoulderShrugY = 0,
  fluffAmount = 0,
): void {
  const s = wing.side;
  const u = Math.max(0, Math.min(1, unfold));
  const actU = (1 - u) * Math.max(0, Math.min(0.5, activationUnfurl));
  const sway = (1 - u) * wingSway;
  const foldLift = (1 - u) * Math.min(0.46, idleSpread * 0.62 + actU * 0.48);
  const stretchBlend = (1 - u) * Math.max(0, Math.min(0.8, idleExtend + actU * 0.58));

  // Adaptive lateral fluff clearance + organic shoulder shrug/breathing lift so thick volumetric
  // wings ride smoothly outside puffed chest/flank fur shells without ever detaching from the shoulder!
  const fluffOutX = s * Math.max(0, Math.min(1, fluffAmount)) * 0.0024 * (1 - u * 0.65);
  const shrugY = shoulderShrugY * (1 - u);
  wing.shoulder.position.set(
    wing.restShoulderPos.x + fluffOutX + s * (foldLift * 0.0018 + stretchBlend * 0.0022),
    wing.restShoulderPos.y + shrugY,
    wing.restShoulderPos.z - stretchBlend * 0.0025,
  );

  const foldedRx = wing.foldPitchX - foldLift * 0.16 - stretchBlend * 0.11 + sway * 0.22;
  const foldedRy = -s * (wing.foldTuckY - foldLift * 0.1 - actU * 0.14);
  // Lift cohesively away from flank during activation unfurl & stretch while preserving seamless shoulder contact
  const foldedRz = -s * Math.max(0.84, wing.foldDropZ - foldLift * 0.34 - stretchBlend * 0.18 - sway * 0.42);

  // Authentic figure-8 flight wingbeat: pronation twist (Rx), forward/back sweep (Ry), power elevation (Rz)
  const flyRx = 0.08 + wingPronation * 0.85 + flapAngle * 0.1;
  const flyRy = s * wingSweep;
  const flyRz = s * flapAngle;

  wing.shoulder.rotation.set(
    foldedRx + (flyRx - foldedRx) * u,
    foldedRy + (flyRy - foldedRy) * u,
    foldedRz + (flyRz - foldedRz) * u,
  );

  // Forearm elbow articulation: hugs snugly when perched, gracefully ripples & sways on activation unfurl
  const foldElbowZ = -s * (0.09 * (1 - stretchBlend)) + s * sway * 0.28;
  const foldElbowY = s * (actU * 0.12);
  const flyElbowZ = -s * (elbowFold * 0.62);
  const flyElbowY = s * (elbowFold * 0.26);
  const flyElbowX = wingPronation * 0.42;
  wing.forearm.rotation.set(
    flyElbowX * u + sway * 0.14,
    foldElbowY + (flyElbowY - foldElbowY) * u,
    foldElbowZ + (flyElbowZ - foldElbowZ) * u,
  );

  // Wrist / hand bone: tucks pointed wingtip cleanly toward rump when perched, ripples gently during activation
  const foldHandZ = -s * (0.1 * (1 - stretchBlend)) + s * sway * 0.22;
  const foldHandY = s * (actU * 0.14);
  const flyHandZ = -s * (elbowFold * 0.42);
  const flyHandY = s * ((1 - primaryFan) * 0.24);
  wing.hand.rotation.set(
    wingPronation * 0.24 * u + featherTipRipple * 0.12,
    foldHandY + (flyHandY - foldHandY) * u,
    foldHandZ + (flyHandZ - foldHandZ) * u,
  );

  // Leading-edge alula (thumb feather) flares subtly along wrist leading edge without crossing primaries
  const flare = Math.max(0, Math.min(1, alulaFlare + actU * 0.38));
  wing.alulaMesh.rotation.y = wing.alulaFoldYaw + s * flare * 0.1;
  wing.alulaMesh.rotation.x = 0.03 + flare * 0.09 + featherTipRipple * 0.14;

  // Keep perched coverts, secondaries & primaries tightly shingled along the wing contour (no comb-like gaps!)
  // while still letting the wing lift, sway, and ripple smoothly on activation and fan wide in flight (`u -> 1`).
  const bladeSpread = Math.max(0, Math.min(1, u + stretchBlend * 0.05 + actU * 0.06));
  const rippleScale = (1 - u) * featherTipRipple;
  for (let i = 0; i < wing.covertBlades.length; i++) {
    const f0 = wing.covertFoldYaws[i];
    const phaseShift = Math.cos(i * 0.65);
    wing.covertBlades[i].rotation.y =
      f0 + (wing.covertFlyYaws[i] - f0) * bladeSpread + s * rippleScale * 0.06 * phaseShift;
    wing.covertBlades[i].rotation.x =
      wing.covertBasePitches[i] + rippleScale * 0.28 * (0.65 + 0.35 * phaseShift);
  }
  for (let i = 0; i < wing.secondaryBlades.length; i++) {
    const f0 = wing.secondaryFoldYaws[i];
    const phaseShift = Math.cos(i * 0.58 + 0.45);
    wing.secondaryBlades[i].rotation.y =
      f0 + (wing.secondaryFlyYaws[i] - f0) * bladeSpread + s * rippleScale * 0.07 * phaseShift;
    wing.secondaryBlades[i].rotation.x =
      wing.secondaryBasePitches[i] + rippleScale * 0.34 * (0.6 + 0.4 * phaseShift);
  }
  const primarySpread = Math.max(
    0,
    Math.min(1, u * (0.76 + primaryFan * 0.24) + stretchBlend * 0.08 + actU * 0.09),
  );
  for (let i = 0; i < wing.primaryBlades.length; i++) {
    const f0 = wing.primaryFoldYaws[i];
    const phaseShift = Math.cos(i * 0.52 + 0.9);
    wing.primaryBlades[i].rotation.y =
      f0 + (wing.primaryFlyYaws[i] - f0) * primarySpread + s * rippleScale * 0.08 * phaseShift;
    wing.primaryBlades[i].rotation.x =
      wing.primaryBasePitches[i] + rippleScale * 0.4 * (0.55 + 0.45 * phaseShift);
  }
}

/**
 * Drives live anatomical eyeball micro-saccades, translucent inner nictitating membrane blink,
 * warm smiling lower-eyelid squint during petting/greetings, alert curiosity widening,
 * gaze-coupled upper eyelid follow, and biologically asymmetric upper-led blinking.
 */
function applyAnatomicalEyePose(
  eye: AvianEyeRig,
  blinkAmount: number,
  saccadeYaw: number,
  saccadePitch: number,
  nictitatingBlink: number,
  happyEyeSquint: number,
  eyeAlertOpen: number,
  upperLidFollow = 0,
): void {
  const b = Math.max(0, Math.min(1, blinkAmount));
  const happy = Math.max(0, Math.min(1, happyEyeSquint)) * (1 - b * 0.7);
  const alert = Math.max(0, Math.min(1, eyeAlertOpen)) * (1 - b) * (1 - happy);
  const lidTrack = Math.max(-0.16, Math.min(0.14, upperLidFollow)) * (1 - b);

  // Upper eyelid: tracks vertical gaze naturally, opens wide on curiosity, leads ~70% of closure on crisp blinks
  const upperOpen = -1.08 - alert * 0.14 + happy * 0.24 + lidTrack;
  // Lower eyelid: rises gently into a warm smiling crescent during petting/singing/affectionate greetings,
  // and rises ~30% to meet the upper lid cleanly along the natural lower-mid suture line during a full blink
  const lowerOpen = 0.98 + alert * 0.09 - happy * 0.58 + lidTrack * 0.24;

  const closeSutureUpper = 0.18;
  const closeSutureLower = 0.08;
  eye.upperLid.rotation.x = upperOpen + b * (closeSutureUpper - upperOpen);
  eye.lowerLid.rotation.x = lowerOpen + b * (closeSutureLower - lowerOpen);

  // Subtle independent eyeball gaze tracking inside socket (suppressed when eyelids closed)
  const openWeight = 1 - b;
  eye.eyeballPivot.rotation.y = saccadeYaw * openWeight;
  eye.eyeballPivot.rotation.x = saccadePitch * openWeight;

  // Translucent pearlescent nictitating membrane sweeps diagonally from inner corner with feathered opacity
  const nict = Math.max(0, Math.min(1, nictitatingBlink)) * openWeight;
  if (nict > 0.04) {
    eye.nictitatingLid.visible = true;
    eye.nictitatingLid.rotation.y = -eye.side * (1 - nict) * 0.95;
    eye.nictitatingLid.rotation.x = (1 - nict) * 0.16;
    eye.nictitatingMat.opacity = 0.14 + nict * 0.46;
  } else {
    eye.nictitatingLid.visible = false;
  }
}

function createFloorContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size * 0.5;
  const grad = ctx.createRadialGradient(c, c, size * 0.04, c, c, size * 0.48);
  grad.addColorStop(0.0, 'rgba(12, 8, 5, 0.56)');
  grad.addColorStop(0.45, 'rgba(16, 10, 6, 0.30)');
  grad.addColorStop(0.8, 'rgba(18, 12, 8, 0.09)');
  grad.addColorStop(1.0, 'rgba(18, 12, 8, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface WindowBirdRigOptions {
  initialSpecies: WindowBirdSpeciesId;
  initialCageStyle?: BirdCageStyleId;
  initialCovered?: boolean;
  initialLullabyEnabled?: boolean;
  initialSeedFillLevel?: number;
  initialWaterSparkle?: number;
  maxAnisotropy: number;
  reducedMotion: boolean;
  castShadows?: boolean;
}

export interface WindowBirdRig {
  root: THREE.Group;
  hitProxy: THREE.Mesh;
  birdHitProxy: THREE.Mesh;
  ringHitProxy: THREE.Mesh;
  cageZoneHitProxies: THREE.Mesh[];
  getSpecies: () => WindowBirdSpeciesId;
  setSpecies: (species: WindowBirdSpeciesId) => void;
  getCageStyle: () => BirdCageStyleId;
  setCageStyle: (style: BirdCageStyleId) => void;
  getCovered: () => boolean;
  setCovered: (covered: boolean) => void;
  setLullabyMode: (enabled: boolean) => void;
  triggerFeatherActivation: (intensity?: number) => void;
  toggleCageDoor: () => boolean;
  isCageDoorOpen: () => boolean;
  ringBell: () => void;
  pushSwing: () => void;
  triggerTreat: () => void;
  triggerBath: () => void;
  setHovered: (hovered: boolean) => void;
  setBirdHovered: (hovered: boolean) => void;
  setRingHovered: (hovered: boolean) => void;
  setBirdCursorLook: (normX: number, normY: number, active: boolean) => void;
  getBirdWorldCenter: (target: THREE.Vector3) => THREE.Vector3;
  strokeBird: (worldPoint: THREE.Vector3, deltaDist: number) => DirectPetStrokeResult;
  endBirdStroke: () => void;
  isPettingActive: () => boolean;
  getLastPetZone: () => BirdPetZone;
  setReducedMotion: (reduced: boolean) => void;
  setSingingIntensity: (intensity: number) => void;
  setCareVisuals: (seedFillLevel: number, waterSparkle: number) => void;
  triggerCareAction: (action: WindowBirdCareAction) => void;
  triggerFlight: () => CagePerchSpotId | null;
  commandSpot: (spot: CagePerchSpotId) => boolean;
  interactWithCageZone: (zone: CageInteractiveZone, worldPoint?: THREE.Vector3) => boolean;
  getFlightPhase: () => CageFlightPhase;
  getCurrentPerchSpot: () => CagePerchSpotId;
  getFloorSeedScatterCount: () => number;
  getFloorDishWorldPositions: (feederOut: THREE.Vector3, waterOut: THREE.Vector3) => void;
  update: (dt: number) => void;
  dispose: () => void;
}

function createNaturalPerchWoodTexture(anisotropy: number): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, '#8d6c49');
  grad.addColorStop(0.5, '#a27f58');
  grad.addColorStop(1, '#856544');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(58, 36, 20, 0.28)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let i = 0; i < 40; i++) {
    const x = (i / 40) * w;
    ctx.moveTo(x, 0);
    ctx.quadraticCurveTo(x + Math.sin(i * 1.4) * 5, h * 0.5, x + Math.cos(i) * 3, h);
  }
  ctx.stroke();

  ctx.strokeStyle = 'rgba(218, 188, 146, 0.16)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  for (let i = 0; i < 24; i++) {
    const x = (i / 24) * w + 4;
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
  }
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = anisotropy;
  return tex;
}

function createSeedClusterTexture(anisotropy: number): THREE.CanvasTexture {
  const s = 256;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#9a7838';
  ctx.fillRect(0, 0, s, s);

  const palette = ['#e4c778', '#c9a04e', '#f0d894', '#7e6438', '#423c36', '#d8b664'];
  let seed = 0x51a3f;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 360; i++) {
    const x = rand() * s;
    const y = rand() * s;
    const rx = 2.5 + rand() * 3.8;
    const ry = 4.2 + rand() * 5.2;
    const ang = rand() * Math.PI;
    ctx.fillStyle = palette[Math.floor(rand() * palette.length)];
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, ang, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = anisotropy;
  return tex;
}

function createWalnutWoodTexture(anisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const base = ctx.createLinearGradient(0, 0, w, 0);
  base.addColorStop(0.0, '#3a2215');
  base.addColorStop(0.35, '#4e2e1c');
  base.addColorStop(0.7, '#3d2416');
  base.addColorStop(1.0, '#3a2215');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 48; i++) {
    const y = (i / 48) * h;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(22, 11, 6, 0.4)' : 'rgba(104, 66, 38, 0.22)';
    ctx.lineWidth = 1.5 + (i % 4) * 0.9;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 16) {
      const wave =
        Math.sin((x / w) * Math.PI * 2 + i * 0.45) * 4.5 +
        Math.sin((x / w) * Math.PI * 6 + i * 1.1) * 1.4;
      if (x === 0) ctx.moveTo(x, y + wave);
      else ctx.lineTo(x, y + wave);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = anisotropy;
  return tex;
}

function createAgedBronzeRoughnessTexture(): THREE.CanvasTexture {
  const s = 256;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#707070';
  ctx.fillRect(0, 0, s, s);

  for (let i = 0; i < 180; i++) {
    const x = (i * 73) % s;
    const y = (i * 137) % s;
    const r = 8 + (i % 24);
    const lum = i % 2 === 0 ? 90 : 148;
    const grad = ctx.createRadialGradient(x, y, 1, x, y, r);
    grad.addColorStop(0, `rgba(${lum}, ${lum}, ${lum}, 0.24)`);
    grad.addColorStop(1, `rgba(${lum}, ${lum}, ${lum}, 0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createFloorShadowTexture(): THREE.CanvasTexture {
  const s = 128;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(s / 2, s / 2, 6, s / 2, s / 2, s / 2);
  grad.addColorStop(0, 'rgba(6, 3, 2, 0.74)');
  grad.addColorStop(0.55, 'rgba(6, 3, 2, 0.36)');
  grad.addColorStop(1, 'rgba(6, 3, 2, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);
  return new THREE.CanvasTexture(canvas);
}

/**
 * Procedural woven twilight-plum velvet-linen texture with 16 soft drape pleats
 * and an antique-gold embroidered diamond hem matching the study curtains.
 */
function createCageCoverFabricTexture(anisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0.0, '#4d2a38');
  bg.addColorStop(0.38, '#412330');
  bg.addColorStop(0.84, '#331b25');
  bg.addColorStop(1.0, '#2a151e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Soft vertical pleat light/shadow bands synchronized with 16 geometric pleats
  for (let x = 0; x < w; x += 2) {
    const theta = (x / w) * Math.PI * 2;
    const pleat = Math.sin(theta * 16) * 0.5 + 0.5;
    ctx.fillStyle =
      pleat > 0.5
        ? `rgba(188, 136, 150, ${(pleat - 0.5) * 0.17})`
        : `rgba(12, 5, 9, ${(0.5 - pleat) * 0.34})`;
    ctx.fillRect(x, 0, 2, h);
  }

  // Fine woven velvet-linen texture grain
  ctx.fillStyle = 'rgba(255, 240, 224, 0.034)';
  for (let y = 0; y < h; y += 4) {
    ctx.fillRect(0, y, w, 1);
  }
  ctx.fillStyle = 'rgba(10, 4, 8, 0.048)';
  for (let x = 0; x < w; x += 4) {
    ctx.fillRect(x, 0, 1, h);
  }

  // Embroidered antique-gold hem band along the bottom skirt
  const bandTop = Math.floor(h * 0.875);
  const bandBot = Math.floor(h * 0.942);
  ctx.strokeStyle = 'rgba(218, 182, 108, 0.82)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(0, bandTop);
  ctx.lineTo(w, bandTop);
  ctx.moveTo(0, bandBot);
  ctx.lineTo(w, bandBot);
  ctx.stroke();

  const midY = (bandTop + bandBot) * 0.5;
  const halfH = (bandBot - bandTop) * 0.3;
  const diamonds = 28;
  const stepX = w / diamonds;
  ctx.strokeStyle = 'rgba(228, 194, 122, 0.76)';
  ctx.lineWidth = 1.9;
  for (let i = 0; i < diamonds; i++) {
    const cx = (i + 0.5) * stepX;
    ctx.beginPath();
    ctx.moveTo(cx, midY - halfH);
    ctx.lineTo(cx + stepX * 0.28, midY);
    ctx.lineTo(cx, midY + halfH);
    ctx.lineTo(cx - stepX * 0.28, midY);
    ctx.closePath();
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = anisotropy;
  return tex;
}

export function createWindowBirdRig(options: WindowBirdRigOptions): WindowBirdRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    disposables.push(t);
    return t;
  };

  const root = new THREE.Group();
  root.name = 'WindowBirdcageRoot';
  root.position.set(WINDOW_BIRD_PLACEMENT.x, WINDOW_BIRD_PLACEMENT.y, WINDOW_BIRD_PLACEMENT.z);
  root.rotation.y = WINDOW_BIRD_PLACEMENT.rotationY;

  // Shared PBR materials strictly lit by the existing study scene lighting
  const bronzeRoughMap = trackTex(createAgedBronzeRoughnessTexture());
  const walnutMap = trackTex(createWalnutWoodTexture(options.maxAnisotropy));
  const floorShadowTex = trackTex(createFloorShadowTexture());

  const agedBronzeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x453526,
      metalness: 0.76,
      roughness: 0.44,
      roughnessMap: bronzeRoughMap,
      envMapIntensity: 1.0,
    }),
  );

  const bronzeAccentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x6f5638,
      metalness: 0.8,
      roughness: 0.34,
      roughnessMap: bronzeRoughMap,
      emissive: new THREE.Color(0x000000),
      emissiveIntensity: 0,
      envMapIntensity: 1.15,
    }),
  );

  // Dedicated gleaming brass-bronze material for the clickable top hanging ring
  const ringAccentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x997848,
      metalness: 0.84,
      roughness: 0.26,
      roughnessMap: bronzeRoughMap,
      emissive: new THREE.Color(0x3a260c),
      emissiveIntensity: 0.14,
      envMapIntensity: 1.3,
    }),
  );

  const walnutMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: walnutMap,
      color: 0xffffff,
      roughness: 0.54,
      metalness: 0.04,
    }),
  );

  const darkTrayInnerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x261810,
      roughness: 0.85,
      metalness: 0.05,
    }),
  );

  const perchWoodTex = trackTex(createNaturalPerchWoodTexture(options.maxAnisotropy));
  const seedClusterTex = trackTex(createSeedClusterTexture(options.maxAnisotropy));

  const perchWoodMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: perchWoodTex,
      color: 0xffffff,
      roughness: 0.78,
      metalness: 0.02,
    }),
  );

  const seedMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: seedClusterTex,
      color: 0xffffff,
      roughness: 0.86,
      metalness: 0.02,
    }),
  );

  const waterMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x6da9c8,
      roughness: 0.1,
      metalness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      transparent: true,
      opacity: 0.86,
    }),
  );

  // Additional materials for detailed bowls, hanging bell toy, golden millet sprig & architectural variants
  const cupBodyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x6f5638,
      metalness: 0.78,
      roughness: 0.34,
      roughnessMap: bronzeRoughMap,
      envMapIntensity: 1.15,
    }),
  );

  const bellMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xcfa452,
      metalness: 0.88,
      roughness: 0.22,
      roughnessMap: bronzeRoughMap,
      envMapIntensity: 1.35,
    }),
  );

  const porcelainTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8ea18e,
      roughness: 0.36,
      metalness: 0.08,
      envMapIntensity: 0.9,
    }),
  );

  const timberTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: walnutMap,
      color: 0xd8b496,
      roughness: 0.48,
      metalness: 0.06,
    }),
  );

  const milletStalkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7a8544,
      roughness: 0.8,
      metalness: 0.02,
    }),
  );

  const milletGrainMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6c164,
      roughness: 0.72,
      metalness: 0.04,
      emissive: new THREE.Color(0x2e2006),
      emissiveIntensity: 0.14,
    }),
  );

  const swingBeadWoodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb68452,
      roughness: 0.56,
      metalness: 0.05,
    }),
  );

  // =========================================================================
  // 1. FLOOR CONTACT SHADOW & GRAND ANTIQUE BRONZE FLOOR STAND (~2x SCALE)
  // =========================================================================
  const floorShadow = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.48, 1.48)),
    trackMat(
      new THREE.MeshBasicMaterial({
        map: floorShadowTex,
        transparent: true,
        opacity: 0.68,
        depthWrite: false,
      }),
    ),
  );
  floorShadow.rotation.x = -Math.PI / 2;
  floorShadow.position.y = 0.006;
  root.add(floorShadow);

  const baseR = WINDOW_BIRD_PLACEMENT.baseRadius; // 0.44
  const baseProfile = [
    new THREE.Vector2(0.0, 0.008),
    new THREE.Vector2(baseR * 0.99, 0.008),
    new THREE.Vector2(baseR, 0.032),
    new THREE.Vector2(baseR * 0.91, 0.052),
    new THREE.Vector2(baseR * 0.76, 0.068),
    new THREE.Vector2(baseR * 0.56, 0.106),
    new THREE.Vector2(baseR * 0.3, 0.145),
    new THREE.Vector2(baseR * 0.18, 0.195),
    new THREE.Vector2(baseR * 0.11, 0.245),
    new THREE.Vector2(0.036, 0.28),
  ];
  const standFoot = new THREE.Mesh(
    trackGeo(new THREE.LatheGeometry(baseProfile, 32)),
    agedBronzeMat,
  );
  standFoot.castShadow = true;
  standFoot.receiveShadow = true;
  root.add(standFoot);

  const footRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(baseR * 0.96, 0.011, 10, 36)),
    bronzeAccentMat,
  );
  footRing.rotation.x = Math.PI / 2;
  footRing.position.y = 0.036;
  root.add(footRing);

  const standTopY = WINDOW_BIRD_PLACEMENT.standHeight; // 1.38
  const poleLen = standTopY - 0.24;
  const standPole = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.028, 0.036, poleLen, 18)),
    agedBronzeMat,
  );
  standPole.position.y = 0.24 + poleLen * 0.5;
  standPole.castShadow = true;
  standPole.receiveShadow = true;
  root.add(standPole);

  for (const cy of [0.58, 0.98, standTopY - 0.16]) {
    const collar = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.044, 0.012, 10, 22)),
      bronzeAccentMat,
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.y = cy;
    root.add(collar);
  }

  // 4 sweeping antique bronze scroll brackets cradling the enlarged walnut base
  const cageRadius = WINDOW_BIRD_PLACEMENT.cageRadius; // 0.64
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const scrollCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.032, standTopY - 0.28, 0),
      new THREE.Vector3(0.18, standTopY - 0.19, 0),
      new THREE.Vector3(0.36, standTopY - 0.07, 0),
      new THREE.Vector3(cageRadius * 0.78, standTopY + 0.012, 0),
    ]);
    const scrollMesh = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(scrollCurve, 16, 0.0105, 8, false)),
      agedBronzeMat,
    );
    scrollMesh.rotation.y = angle;
    scrollMesh.castShadow = true;
    root.add(scrollMesh);
  }

  // =========================================================================
  // 2. GRAND OILED-WALNUT BASE TRAY & DOMED DARKENED-BRONZE AVIARY CAGE (~2x)
  // =========================================================================
  const trayBottomY = standTopY - 0.02; // 1.36
  const trayTopY = trayBottomY + 0.16; // 1.52

  const walnutBaseProfile = [
    new THREE.Vector2(0.0, trayBottomY),
    new THREE.Vector2(cageRadius * 0.74, trayBottomY),
    new THREE.Vector2(cageRadius * 0.92, trayBottomY + 0.028),
    new THREE.Vector2(cageRadius + 0.018, trayBottomY + 0.064),
    new THREE.Vector2(cageRadius + 0.024, trayTopY - 0.02),
    new THREE.Vector2(cageRadius + 0.006, trayTopY),
    new THREE.Vector2(cageRadius - 0.036, trayTopY),
    new THREE.Vector2(cageRadius - 0.044, trayTopY - 0.04),
    new THREE.Vector2(0.0, trayTopY - 0.04),
  ];
  const walnutBase = new THREE.Mesh(
    trackGeo(new THREE.LatheGeometry(walnutBaseProfile, 40)),
    walnutMat,
  );
  walnutBase.castShadow = true;
  walnutBase.receiveShadow = true;
  root.add(walnutBase);

  const trayFloor = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(cageRadius - 0.04, 36)),
    darkTrayInnerMat,
  );
  trayFloor.rotation.x = -Math.PI / 2;
  trayFloor.position.y = trayTopY - 0.036;
  trayFloor.receiveShadow = true;
  root.add(trayFloor);

  // Soft dynamic contact-shadow disc on the walnut tray floor directly beneath the bird's splayed feet!
  const floorContactShadowTex = trackTex(createFloorContactShadowTexture());
  const floorBirdShadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: floorContactShadowTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const floorBirdShadow = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(0.115, 24)),
    floorBirdShadowMat,
  );
  floorBirdShadow.rotation.x = -Math.PI / 2;
  floorBirdShadow.position.set(0, trayTopY - 0.0345, 0.18);
  floorBirdShadow.visible = false;
  floorBirdShadow.renderOrder = 1;
  root.add(floorBirdShadow);

  // Scattered tiny millet grains & seed hulls on the oiled-walnut tray floor for natural flat-footed foraging!
  const floorSeedGeo = trackGeo(new THREE.SphereGeometry(0.0075, 6, 5));
  const floorSeedPositions: Array<[number, number, number]> = [
    [-0.19, 0.14, 0.4],
    [-0.14, 0.21, 1.2],
    [-0.08, 0.16, 2.1],
    [0.01, 0.24, 0.8],
    [0.05, 0.19, 1.7],
    [0.14, 0.18, 0.3],
    [0.21, 0.13, 2.5],
    [0.11, 0.25, 1.1],
    [-0.04, 0.28, 0.6],
  ];
  for (const [sx, sz, rot] of floorSeedPositions) {
    const grain = new THREE.Mesh(floorSeedGeo, seedMat);
    grain.scale.set(0.75, 0.48, 1.35);
    grain.position.set(sx, trayTopY - 0.033, sz);
    grain.rotation.y = rot;
    root.add(grain);
  }

  // Sculpted drawer escutcheon front plate & arched brass bail pull handle on the base tray
  const drawerPlate = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.24, 0.078, 0.016)),
    bronzeAccentMat,
  );
  drawerPlate.position.set(0, trayBottomY + 0.082, cageRadius + 0.018);
  root.add(drawerPlate);

  const drawerBail = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.036, 0.0068, 8, 18, Math.PI)),
    ringAccentMat,
  );
  drawerBail.rotation.z = Math.PI;
  drawerBail.position.set(0, trayBottomY + 0.088, cageRadius + 0.032);
  root.add(drawerBail);

  const trayKnob = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.016, 12, 10)),
    ringAccentMat,
  );
  trayKnob.position.set(0, trayBottomY + 0.088, cageRadius + 0.03);
  root.add(trayKnob);

  // Bronze rim bands & slender curved dome bars with generous visual openness
  const barRadius = cageRadius - 0.02; // 0.62
  const eavesY = trayTopY + 0.94; // 2.46
  const domePeakY = eavesY + 0.62; // 3.08
  const crownNeckR = 0.082;

  const doorHalfAngle = 0.42;
  const doorBottomY = trayTopY + 0.08;
  const doorTopY = eavesY - 0.03;
  const lowerMidBandY = trayTopY + 0.26;

  const horizontalBands: Array<{ y: number; r: number; tube: number; accent?: boolean }> = [
    { y: trayTopY + 0.008, r: barRadius + 0.008, tube: 0.016, accent: true },
    { y: lowerMidBandY, r: barRadius + 0.004, tube: 0.0085 },
    { y: eavesY, r: barRadius + 0.008, tube: 0.015, accent: true },
    { y: eavesY + 0.39, r: barRadius * 0.67, tube: 0.0085 },
    { y: domePeakY, r: crownNeckR, tube: 0.015, accent: true },
  ];

  for (const band of horizontalBands) {
    if (Math.abs(band.y - lowerMidBandY) < 0.01) {
      const arcSpan = Math.PI * 2 - doorHalfAngle * 2;
      const bandMesh = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(band.r, band.tube, 8, 48, arcSpan)),
        agedBronzeMat,
      );
      bandMesh.rotation.x = Math.PI / 2;
      bandMesh.rotation.z = Math.PI / 2 + doorHalfAngle;
      bandMesh.position.y = band.y;
      root.add(bandMesh);
    } else {
      const bandMesh = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(band.r, band.tube, 10, 52)),
        band.accent ? bronzeAccentMat : agedBronzeMat,
      );
      bandMesh.rotation.x = Math.PI / 2;
      bandMesh.position.y = band.y;
      root.add(bandMesh);
    }
  }

  // 18 thin vertical bronze ribs curving gracefully into the crown finial
  const ribCount = 18;
  const ribRadius = 0.0062;
  const makeDomeRibCurve = (startY: number) =>
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(barRadius, startY, 0),
      new THREE.Vector3(barRadius, eavesY - 0.03, 0),
      new THREE.Vector3(barRadius * 0.96, eavesY + 0.18, 0),
      new THREE.Vector3(barRadius * 0.72, eavesY + 0.39, 0),
      new THREE.Vector3(barRadius * 0.38, eavesY + 0.53, 0),
      new THREE.Vector3(crownNeckR, domePeakY, 0),
    ]);

  const fullRibGeo = trackGeo(new THREE.TubeGeometry(makeDomeRibCurve(trayTopY), 26, ribRadius, 6, false));
  const upperDoorRibGeo = trackGeo(
    new THREE.TubeGeometry(makeDomeRibCurve(doorTopY), 20, ribRadius, 6, false),
  );

  for (let i = 0; i < ribCount; i++) {
    const angle = (i / ribCount) * Math.PI * 2;
    const normAngle = Math.atan2(Math.sin(angle), Math.cos(angle));
    const insideDoorGap = Math.abs(normAngle) < doorHalfAngle - 0.035;

    const rib = new THREE.Mesh(insideDoorGap ? upperDoorRibGeo : fullRibGeo, agedBronzeMat);
    rib.rotation.y = -Math.PI / 2 + angle;
    rib.castShadow = true;
    root.add(rib);
  }

  // Crown finial cap, finial orb & PROMINENT CLICKABLE TOP RING (toggles the velvet cage cover)
  const crownCap = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.036, 0.088, 0.068, 18)),
    bronzeAccentMat,
  );
  crownCap.position.y = domePeakY + 0.026;
  root.add(crownCap);

  const finialBall = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.034, 16, 14)),
    ringAccentMat,
  );
  finialBall.position.y = domePeakY + 0.078;
  root.add(finialBall);

  const topRingY = domePeakY + 0.165; // Local Y = 3.245 -> World Y = 2.205
  const topRingGroup = new THREE.Group();
  topRingGroup.name = 'WindowBirdcageTopRing';
  topRingGroup.position.set(0, topRingY, 0);
  root.add(topRingGroup);

  const topRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.074, 0.0145, 14, 32)),
    ringAccentMat,
  );
  topRing.castShadow = true;
  topRingGroup.add(topRing);

  // Decorative inner bead ring so the interactive top handle catches warm lamplight clearly
  const topRingCollar = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.024, 0.008, 8, 16)),
    bronzeAccentMat,
  );
  topRingCollar.rotation.x = Math.PI / 2;
  topRingCollar.position.y = -0.072;
  topRingGroup.add(topRingCollar);

  // =========================================================================
  // 2b. THREE ARCHITECTURAL CAGE STYLE ACCENT GROUPS (TOGGLED BY STYLE)
  // =========================================================================
  // Shared delicate seed-guard rail circling the lower tray rim (gap at doorway)
  const seedGuardArcSpan = Math.PI * 2 - doorHalfAngle * 2;
  const seedGuardRail = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(barRadius + 0.005, 0.0065, 8, 44, seedGuardArcSpan)),
    bronzeAccentMat,
  );
  seedGuardRail.rotation.x = Math.PI / 2;
  seedGuardRail.rotation.z = Math.PI / 2 + doorHalfAngle;
  seedGuardRail.position.y = trayTopY + 0.09;
  root.add(seedGuardRail);

  // Variant 1: Brass Victorian — scalloped antique-gold eaves filigree arches & baroque crown rosette
  const victorianFiligreeGroup = new THREE.Group();
  victorianFiligreeGroup.name = 'CageVariantVictorianFiligree';
  const filigreeArchGeo = trackGeo(new THREE.TorusGeometry(0.095, 0.0062, 7, 14, Math.PI));
  const filigreeBeadGeo = trackGeo(new THREE.SphereGeometry(0.011, 8, 7));
  const filigreeCount = 18;
  for (let i = 0; i < filigreeCount; i++) {
    const ang = (i / filigreeCount) * Math.PI * 2;
    const normAng = Math.atan2(Math.sin(ang), Math.cos(ang));
    if (Math.abs(normAng) < doorHalfAngle - 0.05) continue;
    const arch = new THREE.Mesh(filigreeArchGeo, ringAccentMat);
    arch.position.set(Math.sin(ang) * (barRadius + 0.004), eavesY - 0.015, Math.cos(ang) * (barRadius + 0.004));
    arch.rotation.y = ang;
    arch.rotation.z = Math.PI;
    victorianFiligreeGroup.add(arch);

    const dropBead = new THREE.Mesh(filigreeBeadGeo, ringAccentMat);
    dropBead.position.set(
      Math.sin(ang) * (barRadius + 0.006),
      eavesY - 0.112,
      Math.cos(ang) * (barRadius + 0.006),
    );
    victorianFiligreeGroup.add(dropBead);
  }
  const crownRosette = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(barRadius * 0.38, 0.0085, 8, 30)),
    ringAccentMat,
  );
  crownRosette.rotation.x = Math.PI / 2;
  crownRosette.position.y = eavesY + 0.53;
  victorianFiligreeGroup.add(crownRosette);
  root.add(victorianFiligreeGroup);

  // Variant 2: Porcelain Conservatory — botanical double-arch colonnade, sage glazed frieze & leaf crown
  const conservatoryArchGroup = new THREE.Group();
  conservatoryArchGroup.name = 'CageVariantPorcelainConservatory';
  const conservatoryFrieze = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(cageRadius + 0.014, 0.018, 10, 44)),
    porcelainTrimMat,
  );
  conservatoryFrieze.rotation.x = Math.PI / 2;
  conservatoryFrieze.position.y = trayTopY - 0.045;
  conservatoryArchGroup.add(conservatoryFrieze);

  const conservatoryUpperGallery = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(barRadius + 0.011, 0.012, 10, 44)),
    porcelainTrimMat,
  );
  conservatoryUpperGallery.rotation.x = Math.PI / 2;
  conservatoryUpperGallery.position.y = eavesY - 0.095;
  conservatoryArchGroup.add(conservatoryUpperGallery);

  const gothicArchGeo = trackGeo(new THREE.TorusGeometry(0.115, 0.0075, 8, 16, Math.PI));
  for (let i = 0; i < 12; i++) {
    const ang = ((i + 0.5) / 12) * Math.PI * 2;
    const normAng = Math.atan2(Math.sin(ang), Math.cos(ang));
    if (Math.abs(normAng) < doorHalfAngle - 0.04) continue;
    const arch = new THREE.Mesh(gothicArchGeo, ringAccentMat);
    arch.position.set(
      Math.sin(ang) * (barRadius + 0.008),
      eavesY - 0.095,
      Math.cos(ang) * (barRadius + 0.008),
    );
    arch.rotation.y = ang;
    conservatoryArchGroup.add(arch);
  }
  const botanicalCrownLeafGeo = trackGeo(new THREE.SphereGeometry(0.022, 8, 7));
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const leaf = new THREE.Mesh(botanicalCrownLeafGeo, porcelainTrimMat);
    leaf.scale.set(0.65, 1.45, 0.32);
    leaf.position.set(Math.sin(ang) * 0.096, domePeakY + 0.02, Math.cos(ang) * 0.096);
    leaf.rotation.y = ang;
    leaf.rotation.x = 0.42;
    conservatoryArchGroup.add(leaf);
  }
  conservatoryArchGroup.visible = false;
  root.add(conservatoryArchGroup);

  // Variant 3: Walnut Pavilion — 6 carved walnut architectural pilasters, timber eaves cornice & pavilion cupola ribs
  const walnutPavilionGroup = new THREE.Group();
  walnutPavilionGroup.name = 'CageVariantWalnutPavilion';
  const pavilionCornice = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(barRadius + 0.032, barRadius + 0.016, 0.068, 24, 1, true)),
    timberTrimMat,
  );
  pavilionCornice.position.y = eavesY + 0.01;
  walnutPavilionGroup.add(pavilionCornice);

  const pavilionCorniceRim = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(barRadius + 0.032, 0.011, 8, 36)),
    ringAccentMat,
  );
  pavilionCorniceRim.rotation.x = Math.PI / 2;
  pavilionCorniceRim.position.y = eavesY + 0.044;
  walnutPavilionGroup.add(pavilionCorniceRim);

  const pilasterH = eavesY - trayTopY;
  const pilasterGeo = trackGeo(new THREE.CylinderGeometry(0.018, 0.022, pilasterH, 10));
  const pilasterCapGeo = trackGeo(new THREE.CylinderGeometry(0.028, 0.02, 0.032, 10));
  const pilasterAngles = [-2.52, -1.62, -0.78, 0.78, 1.62, 2.52];
  for (const ang of pilasterAngles) {
    const px = Math.sin(ang) * (barRadius + 0.008);
    const pz = Math.cos(ang) * (barRadius + 0.008);
    const pilaster = new THREE.Mesh(pilasterGeo, timberTrimMat);
    pilaster.position.set(px, trayTopY + pilasterH * 0.5, pz);
    pilaster.castShadow = true;
    walnutPavilionGroup.add(pilaster);

    const capTop = new THREE.Mesh(pilasterCapGeo, ringAccentMat);
    capTop.position.set(px, eavesY - 0.02, pz);
    walnutPavilionGroup.add(capTop);

    const capBot = new THREE.Mesh(pilasterCapGeo, ringAccentMat);
    capBot.position.set(px, trayTopY + 0.02, pz);
    walnutPavilionGroup.add(capBot);
  }
  const pavilionCupolaRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(barRadius * 0.675, 0.016, 10, 36)),
    timberTrimMat,
  );
  pavilionCupolaRing.rotation.x = Math.PI / 2;
  pavilionCupolaRing.position.y = eavesY + 0.39;
  walnutPavilionGroup.add(pavilionCupolaRing);
  walnutPavilionGroup.visible = false;
  root.add(walnutPavilionGroup);

  // =========================================================================
  // 3. ARCHED DOORWAY FRAME & AJAR HINGED BRONZE DOOR (приоткрытая дверца)
  // =========================================================================
  const doorJambHeight = doorTopY - trayTopY;
  const doorJambGeo = trackGeo(new THREE.CylinderGeometry(0.0085, 0.0085, doorJambHeight, 8));
  for (const side of [-1, 1] as const) {
    const ang = side * doorHalfAngle;
    const jamb = new THREE.Mesh(doorJambGeo, bronzeAccentMat);
    jamb.position.set(
      Math.sin(ang) * barRadius,
      trayTopY + doorJambHeight * 0.5,
      Math.cos(ang) * barRadius,
    );
    root.add(jamb);
  }

  for (const yBar of [doorBottomY, doorTopY]) {
    const lintel = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(barRadius, 0.0088, 8, 18, doorHalfAngle * 2)),
      bronzeAccentMat,
    );
    lintel.rotation.x = Math.PI / 2;
    lintel.rotation.z = Math.PI / 2 - doorHalfAngle;
    lintel.position.y = yBar;
    root.add(lintel);
  }

  const hingeAngle = -doorHalfAngle;
  const hingeX = Math.sin(hingeAngle) * barRadius;
  const hingeZ = Math.cos(hingeAngle) * barRadius;

  const doorOpenAngle = -1.78;
  const doorPivot = new THREE.Group();
  doorPivot.name = 'AjarCageDoorPivot';
  doorPivot.position.set(hingeX, doorBottomY, hingeZ);
  doorPivot.rotation.y = doorOpenAngle;
  root.add(doorPivot);

  const doorHeight = doorTopY - doorBottomY;
  const doorWidth = 2 * barRadius * Math.sin(doorHalfAngle);

  const doorFrameSideGeo = trackGeo(new THREE.CylinderGeometry(0.0075, 0.0075, doorHeight, 8));
  const doorLeftEdge = new THREE.Mesh(doorFrameSideGeo, bronzeAccentMat);
  doorLeftEdge.position.set(0, doorHeight * 0.5, 0);
  doorPivot.add(doorLeftEdge);

  const doorRightEdge = new THREE.Mesh(doorFrameSideGeo, bronzeAccentMat);
  doorRightEdge.position.set(doorWidth, doorHeight * 0.5, 0);
  doorPivot.add(doorRightEdge);

  const doorHorizGeo = trackGeo(new THREE.CylinderGeometry(0.0075, 0.0075, doorWidth, 8));
  doorHorizGeo.rotateZ(Math.PI / 2);
  for (const dy of [0, doorHeight * 0.5, doorHeight]) {
    const bar = new THREE.Mesh(
      doorHorizGeo,
      dy === doorHeight * 0.5 ? agedBronzeMat : bronzeAccentMat,
    );
    bar.position.set(doorWidth * 0.5, dy, 0);
    doorPivot.add(bar);
  }

  const doorInnerBarGeo = trackGeo(new THREE.CylinderGeometry(0.0052, 0.0052, doorHeight, 6));
  for (const frac of [0.25, 0.5, 0.75]) {
    const innerBar = new THREE.Mesh(doorInnerBarGeo, agedBronzeMat);
    innerBar.position.set(doorWidth * frac, doorHeight * 0.5, 0);
    doorPivot.add(innerBar);
  }

  const latchHook = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.017, 0.0044, 6, 12, Math.PI * 1.2)),
    ringAccentMat,
  );
  latchHook.position.set(doorWidth + 0.009, doorHeight * 0.52, 0.012);
  doorPivot.add(latchHook);

  // Decorative ornate arch & center brass medallion on the interactive hinged cage door
  const doorMedallion = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.058, 0.0065, 8, 20)),
    ringAccentMat,
  );
  doorMedallion.position.set(doorWidth * 0.5, doorHeight * 0.5, 0.002);
  doorPivot.add(doorMedallion);

  const doorUpperArch = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(doorWidth * 0.44, 0.0062, 8, 18, Math.PI)),
    ringAccentMat,
  );
  doorUpperArch.position.set(doorWidth * 0.5, doorHeight - doorWidth * 0.44, 0.001);
  doorPivot.add(doorUpperArch);

  // =========================================================================
  // 4. NATURAL WOODEN PERCH, SEED BOWL & FRESH WATER DISH
  // =========================================================================
  const perchY = WINDOW_BIRD_PLACEMENT.perchLocalY; // 2.06
  const perchLen = barRadius * 1.95;
  const perchMesh = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.019, 0.021, perchLen, 16)),
    perchWoodMat,
  );
  perchMesh.rotation.z = Math.PI / 2;
  perchMesh.position.set(0, perchY, -0.02);
  perchMesh.castShadow = true;
  perchMesh.receiveShadow = true;
  root.add(perchMesh);

  // Soft curved ambient-occlusion contact shadow hugging the top crown of the wooden perch beneath the bird
  const perchBirdShadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: floorContactShadowTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const perchBirdShadow = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.0218, 0.0218, 0.21, 18, 1, true, -Math.PI * 0.14, Math.PI * 1.16)),
    perchBirdShadowMat,
  );
  perchBirdShadow.rotation.z = Math.PI / 2;
  perchBirdShadow.position.set(0, perchY, -0.02);
  perchBirdShadow.visible = false;
  perchBirdShadow.renderOrder = 1;
  root.add(perchBirdShadow);

  const endCapGeo = trackGeo(new THREE.CylinderGeometry(0.026, 0.026, 0.032, 12));
  endCapGeo.rotateZ(Math.PI / 2);
  for (const sx of [-1, 1] as const) {
    const cap = new THREE.Mesh(endCapGeo, bronzeAccentMat);
    cap.position.set(sx * (barRadius - 0.006), perchY, -0.02);
    root.add(cap);
  }

  // Hanging antique-bronze & natural-wood upper swing suspended inside the dome (pendulum physics!)
  const swingPivot = new THREE.Group();
  swingPivot.name = 'WindowBirdcageHangingSwing';
  swingPivot.position.set(0, CAGE_SWING_PIVOT_Y, CAGE_SWING_PIVOT_Z);
  root.add(swingPivot);

  const swingHalfWidth = 0.17;
  const swingHookGeo = trackGeo(new THREE.TorusGeometry(0.015, 0.0042, 8, 16));
  const swingRodGeo = trackGeo(new THREE.CylinderGeometry(0.0042, 0.0042, CAGE_SWING_ROPE_LEN, 8));
  const swingCapGeo = trackGeo(new THREE.CylinderGeometry(0.02, 0.02, 0.022, 12));
  swingCapGeo.rotateZ(Math.PI / 2);

  for (const sx of [-1, 1] as const) {
    const hook = new THREE.Mesh(swingHookGeo, bronzeAccentMat);
    hook.position.set(sx * swingHalfWidth * 0.65, 0, 0);
    swingPivot.add(hook);

    // Gently flared bronze hanger wire from crown loop down to swing wooden bar ends
    const rodStart = new THREE.Vector3(sx * swingHalfWidth * 0.65, -0.008, 0);
    const rodEnd = new THREE.Vector3(sx * swingHalfWidth, -CAGE_SWING_ROPE_LEN, 0);
    const rodVec = new THREE.Vector3().subVectors(rodEnd, rodStart);
    const rodLen = rodVec.length();
    const rod = new THREE.Mesh(swingRodGeo, agedBronzeMat);
    rod.position.copy(rodStart).addScaledVector(rodVec, 0.5);
    rod.scale.set(1, rodLen / CAGE_SWING_ROPE_LEN, 1);
    rod.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), rodVec.normalize());
    rod.castShadow = true;
    swingPivot.add(rod);

    const endCap = new THREE.Mesh(swingCapGeo, bronzeAccentMat);
    endCap.position.set(sx * swingHalfWidth, -CAGE_SWING_ROPE_LEN, 0);
    swingPivot.add(endCap);

    // Decorative turned wood & brass toy beads threaded along the swing hanger rods
    for (let bi = 0; bi < 3; bi++) {
      const frac = 0.24 + bi * 0.22;
      const bead = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(bi === 1 ? 0.014 : 0.011, 10, 8)),
        bi === 1 ? ringAccentMat : swingBeadWoodMat,
      );
      bead.position.set(
        sx * (swingHalfWidth * 0.65 + (swingHalfWidth * 0.35) * frac),
        -0.008 - (CAGE_SWING_ROPE_LEN - 0.008) * frac,
        0,
      );
      swingPivot.add(bead);
    }
  }

  const swingBarMesh = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.0155, 0.0165, swingHalfWidth * 2.04, 16)),
    perchWoodMat,
  );
  swingBarMesh.rotation.z = Math.PI / 2;
  swingBarMesh.position.set(0, -CAGE_SWING_ROPE_LEN, 0);
  swingBarMesh.castShadow = true;
  swingBarMesh.receiveShadow = true;
  swingPivot.add(swingBarMesh);

  // Soft curved contact shadow hugging the hanging swing dowel whenever the bird perches on the swing
  const swingBirdShadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: floorContactShadowTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const swingBirdShadow = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.0174, 0.0174, 0.175, 16, 1, true, -Math.PI * 0.14, Math.PI * 1.16)),
    swingBirdShadowMat,
  );
  swingBirdShadow.rotation.z = Math.PI / 2;
  swingBirdShadow.position.set(0, -CAGE_SWING_ROPE_LEN, 0);
  swingBirdShadow.visible = false;
  swingBirdShadow.renderOrder = 1;
  swingPivot.add(swingBirdShadow);

  // =========================================================================
  // 4.5 INTERACTIVE CAGE-FLOOR SEED FEEDER (SCATTERING 3D GRAINS) & FLOOR WATER SAUCER
  // =========================================================================
  const trayFloorY = trayTopY - 0.036; // 1.484 — exact flush bottom tray surface
  const floorTrayInnerRadius = cageRadius - 0.045;

  // --- A) Sculpted Floor Seed Feeder with arched brass canopy & dynamic 3D scattering grains ---
  const floorFeederPos = new THREE.Vector3(-0.16, trayFloorY, 0.21);
  const floorFeederGroup = new THREE.Group();
  floorFeederGroup.name = 'WindowBirdFloorFeeder';
  floorFeederGroup.position.copy(floorFeederPos);
  root.add(floorFeederGroup);

  const floorDishShadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: floorContactShadowTex,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const floorFeederShadow = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(0.148, 22)),
    floorDishShadowMat,
  );
  floorFeederShadow.rotation.x = -Math.PI / 2;
  floorFeederShadow.position.y = 0.0014;
  floorFeederShadow.renderOrder = 1;
  floorFeederGroup.add(floorFeederShadow);

  // Turned pedestal saucer profile (bottom-center grounded at y = 0)
  const floorFeederProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.092, 0.0),
    new THREE.Vector2(0.098, 0.009),
    new THREE.Vector2(0.086, 0.019),
    new THREE.Vector2(0.106, 0.034),
    new THREE.Vector2(0.118, 0.044),
    new THREE.Vector2(0.106, 0.046),
    new THREE.Vector2(0.092, 0.02),
    new THREE.Vector2(0.0, 0.015),
  ];
  const floorFeederSaucer = new THREE.Mesh(
    trackGeo(new THREE.LatheGeometry(floorFeederProfile, 28)),
    cupBodyMat,
  );
  floorFeederSaucer.castShadow = true;
  floorFeederSaucer.receiveShadow = true;
  floorFeederGroup.add(floorFeederSaucer);

  const floorFeederRim = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.113, 0.0072, 10, 28)),
    ringAccentMat,
  );
  floorFeederRim.rotation.x = Math.PI / 2;
  floorFeederRim.position.y = 0.045;
  floorFeederRim.castShadow = true;
  floorFeederGroup.add(floorFeederRim);

  // Decorative scalloped brass beads around the feeder rim
  const rimBeadGeo = trackGeo(new THREE.SphereGeometry(0.0068, 8, 7));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const bead = new THREE.Mesh(rimBeadGeo, ringAccentMat);
    bead.position.set(Math.cos(a) * 0.115, 0.045, Math.sin(a) * 0.115);
    floorFeederGroup.add(bead);
  }

  // Graceful miniature arched brass handle/canopy over the floor feeder
  const feederArchCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.098, 0.042, 0),
    new THREE.Vector3(-0.088, 0.108, 0),
    new THREE.Vector3(0, 0.138, 0),
    new THREE.Vector3(0.088, 0.108, 0),
    new THREE.Vector3(0.098, 0.042, 0),
  ]);
  const feederArch = new THREE.Mesh(
    trackGeo(new THREE.TubeGeometry(feederArchCurve, 22, 0.0065, 8, false)),
    bronzeAccentMat,
  );
  feederArch.castShadow = true;
  floorFeederGroup.add(feederArch);

  const feederApexFinial = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.0135, 10, 8)),
    ringAccentMat,
  );
  feederApexFinial.position.set(0, 0.145, 0);
  feederApexFinial.castShadow = true;
  floorFeederGroup.add(feederApexFinial);

  // Miniature turned wooden resting lip with brass end-caps along the front of the feeder saucer
  const feederFrontBar = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.0068, 0.0068, 0.092, 10)),
    perchWoodMat,
  );
  feederFrontBar.rotation.z = Math.PI / 2;
  feederFrontBar.position.set(0, 0.046, 0.12);
  feederFrontBar.castShadow = true;
  floorFeederGroup.add(feederFrontBar);

  const barCapGeo = trackGeo(new THREE.SphereGeometry(0.0082, 8, 6));
  for (const sx of [-1, 1]) {
    const cap = new THREE.Mesh(barCapGeo, ringAccentMat);
    cap.position.set(sx * 0.048, 0.046, 0.12);
    floorFeederGroup.add(cap);
  }

  // Heaped golden seed mound inside the floor feeder saucer (scales with seedFillLevel)
  const floorSeedMound = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.094, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52)),
    seedMat,
  );
  floorSeedMound.position.y = 0.022;
  floorSeedMound.receiveShadow = true;
  floorFeederGroup.add(floorSeedMound);

  // Distinct grain materials for the 28 dynamic 3D scattering seeds
  const scatterMilletMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf0c95e,
      roughness: 0.6,
      metalness: 0.04,
      emissive: new THREE.Color(0x3a2605),
      emissiveIntensity: 0.16,
    }),
  );
  const scatterOatMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe9d6a7,
      roughness: 0.68,
      metalness: 0.03,
      emissive: new THREE.Color(0x281f0b),
      emissiveIntensity: 0.1,
    }),
  );
  const scatterSunflowerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b3835,
      roughness: 0.5,
      metalness: 0.08,
      emissive: new THREE.Color(0x141210),
      emissiveIntensity: 0.08,
    }),
  );

  const floorSeedPool = createFloorSeedScatterPool(
    28,
    floorFeederPos.x,
    floorFeederPos.z,
    trayFloorY,
    floorTrayInnerRadius,
    0x7b4c291f,
  );
  const floorScatterSeedGeo = trackGeo(new THREE.SphereGeometry(0.0115, 8, 6));
  const floorScatterSeedMeshes: THREE.Mesh[] = [];
  for (let i = 0; i < floorSeedPool.seeds.length; i++) {
    const s = floorSeedPool.seeds[i];
    const mat =
      s.variant === 'millet'
        ? scatterMilletMat
        : s.variant === 'oat'
          ? scatterOatMat
          : scatterSunflowerMat;
    const mesh = new THREE.Mesh(floorScatterSeedGeo, mat);
    if (s.variant === 'millet') {
      mesh.scale.set(0.88 * s.scale, 0.72 * s.scale, 0.96 * s.scale);
    } else if (s.variant === 'oat') {
      mesh.scale.set(0.68 * s.scale, 0.58 * s.scale, 1.48 * s.scale);
    } else {
      mesh.scale.set(0.76 * s.scale, 0.56 * s.scale, 1.32 * s.scale);
    }
    mesh.position.set(s.x, s.y, s.z);
    mesh.rotation.set(s.rotX, s.rotY, s.rotZ);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
    floorScatterSeedMeshes.push(mesh);
  }

  // --- B) Sculpted Floor Water Dish / Bath Saucer with Concentric Ripples & Splash Droplets ---
  const floorWaterPos = new THREE.Vector3(0.15, trayFloorY, 0.22);
  const floorWaterGroup = new THREE.Group();
  floorWaterGroup.name = 'WindowBirdFloorWaterDish';
  floorWaterGroup.position.copy(floorWaterPos);
  root.add(floorWaterGroup);

  const floorWaterShadow = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(0.154, 22)),
    floorDishShadowMat,
  );
  floorWaterShadow.rotation.x = -Math.PI / 2;
  floorWaterShadow.position.y = 0.0014;
  floorWaterShadow.renderOrder = 1;
  floorWaterGroup.add(floorWaterShadow);

  const floorWaterProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.095, 0.0),
    new THREE.Vector2(0.102, 0.008),
    new THREE.Vector2(0.092, 0.017),
    new THREE.Vector2(0.114, 0.03),
    new THREE.Vector2(0.124, 0.039),
    new THREE.Vector2(0.112, 0.041),
    new THREE.Vector2(0.098, 0.018),
    new THREE.Vector2(0.0, 0.012),
  ];
  const floorWaterSaucer = new THREE.Mesh(
    trackGeo(new THREE.LatheGeometry(floorWaterProfile, 28)),
    cupBodyMat,
  );
  floorWaterSaucer.castShadow = true;
  floorWaterSaucer.receiveShadow = true;
  floorWaterGroup.add(floorWaterSaucer);

  const floorWaterRim = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.119, 0.0072, 10, 28)),
    ringAccentMat,
  );
  floorWaterRim.rotation.x = Math.PI / 2;
  floorWaterRim.position.y = 0.04;
  floorWaterRim.castShadow = true;
  floorWaterGroup.add(floorWaterRim);

  // Sculpted brass twin-leaf ornament nestled along the rim of the floor water saucer
  const rimLeafGeo = trackGeo(new THREE.SphereGeometry(0.015, 8, 6));
  for (const dir of [-1, 1]) {
    const leaf = new THREE.Mesh(rimLeafGeo, ringAccentMat);
    leaf.scale.set(1.5, 0.28, 0.72);
    leaf.position.set(0.118, 0.045, dir * 0.022);
    leaf.rotation.set(dir * 0.25, -dir * 0.5, 0.24);
    floorWaterGroup.add(leaf);
  }
  const rimPearl = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.009, 8, 7)),
    ringAccentMat,
  );
  rimPearl.position.set(0.124, 0.047, 0);
  floorWaterGroup.add(rimPearl);

  // Shimmering aqua water basin surface inside the floor saucer
  const floorWaterSurface = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(0.106, 28)),
    waterMat,
  );
  floorWaterSurface.rotation.x = -Math.PI / 2;
  floorWaterSurface.position.y = 0.03;
  floorWaterGroup.add(floorWaterSurface);

  // Soft translucent depth ring around inner water perimeter for crystalline glass-bowl realism
  const floorWaterDepthRing = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(0.076, 0.105, 28)),
    trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x3b7899,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      }),
    ),
  );
  floorWaterDepthRing.rotation.x = -Math.PI / 2;
  floorWaterDepthRing.position.y = 0.0308;
  floorWaterGroup.add(floorWaterDepthRing);

  // Subtle bright center caustic highlight shimmer on the floor water surface
  const floorWaterGlintMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf4fcff,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    }),
  );
  const floorWaterGlint = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(0.034, 16)),
    floorWaterGlintMat,
  );
  floorWaterGlint.rotation.x = -Math.PI / 2;
  floorWaterGlint.position.set(-0.026, 0.0315, -0.022);
  floorWaterGroup.add(floorWaterGlint);

  // Three staggered concentric expanding ripple rings on the floor water saucer
  interface FloorWaterRippleRing {
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    phaseOffset: number;
  }
  const floorWaterRipples: FloorWaterRippleRing[] = [];
  const floorWaterRippleGeo = trackGeo(new THREE.RingGeometry(0.02, 0.033, 28));
  for (let i = 0; i < 3; i++) {
    const rMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xf4fcff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    );
    const rMesh = new THREE.Mesh(floorWaterRippleGeo, rMat);
    rMesh.rotation.x = -Math.PI / 2;
    rMesh.position.y = 0.0325 + i * 0.0005;
    rMesh.visible = false;
    floorWaterGroup.add(rMesh);
    floorWaterRipples.push({
      mesh: rMesh,
      mat: rMat,
      phaseOffset: i / 3,
    });
  }

  // 14 glistening water splash droplets arcing cleanly out of the floor water dish
  interface FloorWaterDroplet {
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    vx: number;
    vy: number;
    vz: number;
    delay: number;
  }
  const floorWaterDroplets: FloorWaterDroplet[] = [];
  const floorDropGeo = trackGeo(new THREE.SphereGeometry(0.0095, 7, 6));
  for (let i = 0; i < 14; i++) {
    const dMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xe4f7ff : 0x9cdbf8,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    );
    const mesh = new THREE.Mesh(floorDropGeo, dMat);
    mesh.visible = false;
    root.add(mesh);
    const ang = (i / 14) * Math.PI * 2 + 0.45;
    const speedR = 0.14 + (i % 4) * 0.052;
    floorWaterDroplets.push({
      mesh,
      mat: dMat,
      vx: Math.cos(ang) * speedR,
      vy: 0.38 + (i % 3) * 0.11,
      vz: Math.sin(ang) * speedR,
      delay: (i % 5) * 0.075,
    });
  }

  // =========================================================================
  // 4a. INTERACTIVE HANGING BRASS BELL TOY & CLIPPED GOLDEN MILLET TREAT SPRIG
  // =========================================================================
  const bellPivot = new THREE.Group();
  bellPivot.name = 'WindowBirdcageBellToy';
  bellPivot.position.set(0.32, eavesY - 0.02, 0.14);
  root.add(bellPivot);

  const bellTopRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.014, 0.0038, 7, 14)),
    ringAccentMat,
  );
  bellPivot.add(bellTopRing);

  const bellChain = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.0036, 0.0036, 0.18, 7)),
    bronzeAccentMat,
  );
  bellChain.position.y = -0.092;
  bellPivot.add(bellChain);

  for (const by of [-0.055, -0.115]) {
    const chainBead = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.009, 8, 7)),
      ringAccentMat,
    );
    chainBead.position.y = by;
    bellPivot.add(chainBead);
  }

  const bellProfile = [
    new THREE.Vector2(0.0, -0.175),
    new THREE.Vector2(0.015, -0.178),
    new THREE.Vector2(0.025, -0.195),
    new THREE.Vector2(0.032, -0.228),
    new THREE.Vector2(0.044, -0.264),
    new THREE.Vector2(0.051, -0.278),
    new THREE.Vector2(0.045, -0.282),
    new THREE.Vector2(0.037, -0.265),
  ];
  const bellShell = new THREE.Mesh(trackGeo(new THREE.LatheGeometry(bellProfile, 22)), bellMat);
  bellShell.castShadow = true;
  bellPivot.add(bellShell);

  const bellClapperPivot = new THREE.Group();
  bellClapperPivot.position.set(0, -0.21, 0);
  bellPivot.add(bellClapperPivot);
  const bellClapperStem = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.0028, 0.0028, 0.072, 6)),
    bronzeAccentMat,
  );
  bellClapperStem.position.y = -0.036;
  bellClapperPivot.add(bellClapperStem);
  const bellClapperBall = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.0115, 10, 8)),
    ringAccentMat,
  );
  bellClapperBall.position.y = -0.074;
  bellClapperPivot.add(bellClapperBall);

  // Clipped golden millet treat sprig on the left side near the wooden perch
  const milletPivot = new THREE.Group();
  milletPivot.name = 'WindowBirdcageMilletSprig';
  milletPivot.position.set(-barRadius * 0.84, perchY + 0.08, 0.15);
  root.add(milletPivot);

  const milletClip = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.016, 0.0048, 7, 14)),
    ringAccentMat,
  );
  milletClip.rotation.y = Math.PI / 2;
  milletPivot.add(milletClip);

  const milletCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.055, -0.025, 0.01),
    new THREE.Vector3(0.115, -0.082, 0.02),
    new THREE.Vector3(0.155, -0.155, 0.015),
  ]);
  const milletStalk = new THREE.Mesh(
    trackGeo(new THREE.TubeGeometry(milletCurve, 12, 0.0045, 6, false)),
    milletStalkMat,
  );
  milletPivot.add(milletStalk);

  const milletClusterGeo = trackGeo(new THREE.SphereGeometry(0.016, 8, 7));
  for (let i = 0; i < 12; i++) {
    const t = 0.22 + (i / 11) * 0.76;
    const pt = milletCurve.getPoint(t);
    const angle = i * 2.15;
    const lobe = new THREE.Mesh(milletClusterGeo, milletGrainMat);
    const s = 0.76 + Math.sin(t * Math.PI) * 0.42;
    lobe.scale.set(s * 0.9, s * 1.15, s * 0.85);
    lobe.position.set(
      pt.x + Math.cos(angle) * 0.014,
      pt.y + Math.sin(angle * 0.7) * 0.008,
      pt.z + Math.sin(angle) * 0.014,
    );
    lobe.castShadow = true;
    milletPivot.add(lobe);
  }

  // =========================================================================
  // 4b. CARE FEEDBACK PARTICLES (FLOATING WARM CARE SPARKLES)
  // =========================================================================
  interface CareSparkleParticle {
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    baseAngle: number;
    baseRadius: number;
    riseSpeed: number;
    phase: number;
  }
  const careSparkles: CareSparkleParticle[] = [];
  const sparkleGeo = trackGeo(new THREE.OctahedronGeometry(0.018, 0));
  for (let i = 0; i < 10; i++) {
    const sMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xf7d88b : 0xffe9b5,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    );
    const mesh = new THREE.Mesh(sparkleGeo, sMat);
    mesh.visible = false;
    root.add(mesh);
    careSparkles.push({
      mesh,
      mat: sMat,
      baseAngle: (i / 10) * Math.PI * 2,
      baseRadius: 0.14 + (i % 3) * 0.08,
      riseSpeed: 0.24 + (i % 4) * 0.06,
      phase: i * 0.52,
    });
  }

  // =========================================================================
  // 5. THREE SCULPTED REALISTIC FEATHERY/FLUFFY 3D BIRDS (ONE ACTIVE AT A TIME)
  // =========================================================================
  const birdAnchor = new THREE.Group();
  birdAnchor.name = 'WindowBirdAnchor';
  // Scaled cleanly to fill the 2x grand cage with rich readable volumetric plumage & scaled toes
  birdAnchor.position.set(0, perchY + 0.02, -0.02);
  birdAnchor.scale.setScalar(WINDOW_BIRD_ANCHOR_SCALE);
  root.add(birdAnchor);

  const speciesMap: Record<WindowBirdSpeciesId, SculptedBirdParts> = buildAllRealisticWindowBirds({
    maxAnisotropy: options.maxAnisotropy,
    trackGeo,
    trackMat,
    trackTex,
  });

  // Ephemeral tactile petting contact motes spawned directly where user strokes the bird!
  interface PetContactMote {
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    vel: THREE.Vector3;
    age: number;
    life: number;
  }
  const petContactMotes: PetContactMote[] = [];
  let nextPetMoteIdx = 0;
  const petMoteGeo = trackGeo(new THREE.OctahedronGeometry(0.0085, 0));
  for (let i = 0; i < 14; i++) {
    const mMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xffe4a0 : 0xffc994,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    );
    const mesh = new THREE.Mesh(petMoteGeo, mMat);
    mesh.visible = false;
    birdAnchor.add(mesh);
    petContactMotes.push({
      mesh,
      mat: mMat,
      vel: new THREE.Vector3(),
      age: 99,
      life: 0.7,
    });
  }
  let petMoteSpawnCooldown = 0;

  let activeSpecies: WindowBirdSpeciesId = options.initialSpecies;
  let reducedMotion = options.reducedMotion;
  let hovered = false;
  let birdHovered = false;
  let ringHovered = false;
  let hoverGlow = 0;
  let ringHoverGlow = 0;
  let seedFillLevel = options.initialSeedFillLevel ?? 0.78;
  let waterSparkle = options.initialWaterSparkle ?? 0.8;

  // Ephemeral care FX timers
  let sparkleFxTimer = 0;

  (Object.keys(speciesMap) as WindowBirdSpeciesId[]).forEach((id) => {
    const parts = speciesMap[id];
    parts.group.visible = id === activeSpecies;
    birdAnchor.add(parts.group);
  });

  const applyCareBowlVisuals = () => {
    const clampedSeed = Math.max(0.25, Math.min(1, seedFillLevel));
    floorSeedMound.scale.set(
      0.88 + clampedSeed * 0.14,
      0.28 + clampedSeed * 0.44,
      0.88 + clampedSeed * 0.14,
    );
    floorSeedMound.position.y = 0.015 + clampedSeed * 0.016;

    const clampedWater = Math.max(0.25, Math.min(1, waterSparkle));
    waterMat.opacity = 0.72 + clampedWater * 0.22;
    floorWaterSurface.position.y = 0.025 + clampedWater * 0.008;
    floorWaterGlint.position.y = floorWaterSurface.position.y + 0.0014;
    floorWaterGlintMat.opacity = 0.16 + clampedWater * 0.18;
  };
  applyCareBowlVisuals();

  // =========================================================================
  // 5b. TAILORED 3D PLEATED VELVET NIGHT COVER (НАКРЫТЬ КЛЕТКУ ДЛЯ СНА)
  // =========================================================================
  const coverFabricTex = trackTex(createCageCoverFabricTexture(options.maxAnisotropy));
  const coverFabricMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: coverFabricTex,
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.02,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );

  const coverTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc8a45c,
      roughness: 0.58,
      metalness: 0.28,
      transparent: true,
      opacity: 0,
    }),
  );

  // Pivot right below the bronze finial orb so the clickable top ring stays 100% visible & clickable!
  const coverCrownY = domePeakY + 0.055;
  const coverHemY = trayBottomY - 0.068;
  const coverTotalH = coverCrownY - coverHemY;

  const coverGroup = new THREE.Group();
  coverGroup.name = 'WindowBirdcageCover';
  coverGroup.position.set(0, coverCrownY, 0);
  coverGroup.visible = false;
  root.add(coverGroup);

  const coverProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.056, 0.0),
    new THREE.Vector2(0.105, -0.028),
    new THREE.Vector2(barRadius * 0.34, -(coverCrownY - (eavesY + 0.56))),
    new THREE.Vector2(barRadius * 0.56, -(coverCrownY - (eavesY + 0.49))),
    new THREE.Vector2(barRadius * 0.76, -(coverCrownY - (eavesY + 0.39))),
    new THREE.Vector2(barRadius * 0.92, -(coverCrownY - (eavesY + 0.26))),
    new THREE.Vector2(barRadius + 0.026, -(coverCrownY - (eavesY + 0.12))),
    new THREE.Vector2(barRadius + 0.044, -(coverCrownY - eavesY)),
    new THREE.Vector2(barRadius + 0.05, -(coverCrownY - (trayTopY + 0.58))),
    new THREE.Vector2(barRadius + 0.055, -(coverCrownY - (trayTopY + 0.24))),
    new THREE.Vector2(barRadius + 0.062, -(coverCrownY - trayTopY)),
    new THREE.Vector2(barRadius + 0.072, -coverTotalH),
  ];

  const coverShroudGeo = trackGeo(new THREE.LatheGeometry(coverProfile, 56));
  const posAttr = coverShroudGeo.attributes.position;
  const uvAttr = coverShroudGeo.attributes.uv;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vy = posAttr.getY(i);
    const vz = posAttr.getZ(i);
    const r = Math.hypot(vx, vz);
    const theta = Math.atan2(vz, vx);
    const downFrac = Math.max(0, Math.min(1, -vy / Math.max(0.001, coverTotalH)));
    const pleatEnv = Math.pow(Math.max(0, (downFrac - 0.2) / 0.8), 1.18);
    const pleatOffset =
      (Math.sin(theta * 16) * 0.022 + Math.sin(theta * 6 + 0.8) * 0.009) * pleatEnv;
    const hemWave = Math.cos(theta * 16) * 0.012 * Math.pow(downFrac, 3);
    if (r > 0.001) {
      const scaleR = (r + pleatOffset) / r;
      posAttr.setXYZ(i, vx * scaleR, vy + hemWave, vz * scaleR);
    }
    uvAttr.setY(i, 1 - downFrac);
  }
  posAttr.needsUpdate = true;
  uvAttr.needsUpdate = true;
  coverShroudGeo.computeVertexNormals();

  const coverShroudMesh = new THREE.Mesh(coverShroudGeo, coverFabricMat);
  coverShroudMesh.castShadow = true;
  coverShroudMesh.receiveShadow = true;
  coverShroudMesh.renderOrder = 3;
  coverGroup.add(coverShroudMesh);

  // Braided antique-gold collar piping right around the eyelet beneath the clickable top ring
  const crownPiping = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.072, 0.013, 10, 32)),
    coverTrimMat,
  );
  crownPiping.rotation.x = Math.PI / 2;
  crownPiping.position.y = -0.006;
  crownPiping.renderOrder = 3;
  coverGroup.add(crownPiping);

  // =========================================================================
  // 6. DEDICATED TOP RING HIT PROXY + CAGE BODY HIT PROXY
  // =========================================================================
  const hitProxyMat = trackMat(
    new THREE.MeshBasicMaterial({
      visible: false,
      side: THREE.DoubleSide,
    }),
  );

  // Generous invisible sphere centered on the top hanging ring (raycasted BEFORE hitProxy)
  const ringHitProxy = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.165, 14, 12)),
    hitProxyMat,
  );
  ringHitProxy.name = 'WindowBirdcageTopRingHitProxy';
  ringHitProxy.position.set(0, topRingY, 0);
  ringHitProxy.userData.isWindowBirdRing = true;
  root.add(ringHitProxy);

  // Dedicated snug hit proxy directly over the 3D bird so users can stroke/pet it with mouse or finger!
  const birdHitProxy = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.145, 14, 12)),
    hitProxyMat,
  );
  birdHitProxy.name = 'WindowBirdDirectPetHitProxy';
  birdHitProxy.position.set(0, 0.135, 0.005);
  birdHitProxy.scale.set(0.96, 1.34, 1.08);
  birdHitProxy.userData.isWindowBirdDirect = true;
  birdAnchor.add(birdHitProxy);

  // Dedicated clickable 3D cage sub-zones so users can send the bird to the swing, tray floor,
  // wooden perch, seed/water cups, or gently nudge the ajar bronze door!
  const makeZoneProxy = (
    name: string,
    zone: CageInteractiveZone,
    geo: THREE.BufferGeometry,
    parentObj: THREE.Object3D,
    px: number,
    py: number,
    pz: number,
  ): THREE.Mesh => {
    const m = new THREE.Mesh(trackGeo(geo), hitProxyMat);
    m.name = name;
    m.position.set(px, py, pz);
    m.userData.cageZone = zone;
    parentObj.add(m);
    return m;
  };

  const swingHitProxy = makeZoneProxy(
    'WindowBirdSwingHitProxy',
    'swing',
    new THREE.BoxGeometry(swingHalfWidth * 2.25, 0.12, 0.12),
    swingPivot,
    0,
    -CAGE_SWING_ROPE_LEN,
    0,
  );
  const perchHitProxy = makeZoneProxy(
    'WindowBirdPerchHitProxy',
    'perch',
    new THREE.BoxGeometry(perchLen * 0.88, 0.11, 0.11),
    root,
    0,
    perchY,
    -0.02,
  );
  const floorHitProxy = makeZoneProxy(
    'WindowBirdFloorHitProxy',
    'floor',
    new THREE.CylinderGeometry(cageRadius - 0.03, cageRadius - 0.03, 0.09, 20),
    root,
    0,
    trayTopY - 0.015,
    0,
  );
  const doorHitProxy = makeZoneProxy(
    'WindowBirdDoorHitProxy',
    'door',
    new THREE.BoxGeometry(doorWidth + 0.04, doorHeight + 0.04, 0.08),
    doorPivot,
    doorWidth * 0.5,
    doorHeight * 0.5,
    0,
  );
  const bellHitProxy = makeZoneProxy(
    'WindowBirdBellHitProxy',
    'bell',
    new THREE.SphereGeometry(0.11, 10, 8),
    bellPivot,
    0,
    -0.23,
    0,
  );
  const treatHitProxy = makeZoneProxy(
    'WindowBirdTreatHitProxy',
    'treat',
    new THREE.SphereGeometry(0.125, 10, 8),
    milletPivot,
    0.09,
    -0.08,
    0.015,
  );
  const floorFeederHitProxy = makeZoneProxy(
    'WindowBirdFloorFeederHitProxy',
    'floor-feeder',
    new THREE.CylinderGeometry(0.145, 0.145, 0.175, 14),
    root,
    floorFeederPos.x,
    floorFeederPos.y + 0.085,
    floorFeederPos.z,
  );
  const floorWaterHitProxy = makeZoneProxy(
    'WindowBirdFloorWaterHitProxy',
    'floor-water',
    new THREE.CylinderGeometry(0.148, 0.148, 0.135, 14),
    root,
    floorWaterPos.x,
    floorWaterPos.y + 0.065,
    floorWaterPos.z,
  );
  const cageZoneHitProxies: THREE.Mesh[] = [
    floorFeederHitProxy,
    floorWaterHitProxy,
    bellHitProxy,
    treatHitProxy,
    swingHitProxy,
    perchHitProxy,
    doorHitProxy,
    floorHitProxy,
  ];

  // Cage body hit proxy stops just below the top ring so the ring click stays unambiguous
  const hitProxyHeight = domePeakY - trayBottomY + 0.06;
  const hitProxy = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(cageRadius + 0.07, cageRadius + 0.07, hitProxyHeight, 18)),
    hitProxyMat,
  );
  hitProxy.name = 'WindowBirdcageHitProxy';
  hitProxy.position.set(0, trayBottomY + hitProxyHeight * 0.5, 0);
  hitProxy.userData.isWindowBird = true;
  root.add(hitProxy);

  // =========================================================================
  // 7. ARTICULATED SKELETON, DIRECT PETTING, CARE FX & NIGHT COVER CONTROLLER
  // =========================================================================
  const idleState: WindowBirdIdleState = createWindowBirdIdleState(20261208);
  const skeletonAnim = createAvianSkeletonAnimState(20260917);
  const directPetState = createDirectPettingState();
  const flightState = createCageFlightState(20261105);
  const featherActivation = createFeatherActivationState();
  let activeCageStyle: BirdCageStyleId = sanitizeBirdCageStyle(
    options.initialCageStyle ?? DEFAULT_WINDOW_BIRD_CAGE_STYLE,
  );
  let lullabyMode = Boolean(options.initialLullabyEnabled);
  let singingIntensity = 0;
  let covered = Boolean(options.initialCovered);
  let coverProgress = covered ? 1 : 0;
  let doorOpen = true;
  let doorOpenProgress = 1;
  let ringClickPulse = 0;
  let furElapsedSec = 0;
  let smoothFacingYaw = 0.16;
  let doorSwingOffset = 0;
  let doorSwingVel = 0;
  let bellAngle = 0;
  let bellVel = 0;
  let milletSway = 0;
  let milletVel = 0;
  let floorWaterRippleTimer = 0;
  let floorWaterSplashTimer = 0;
  let floorFeederWiggle = 0;
  let floorFeederWiggleVel = 0;

  const syncFloorScatterSeedMeshes = () => {
    for (let i = 0; i < floorSeedPool.seeds.length; i++) {
      const s = floorSeedPool.seeds[i];
      const mesh = floorScatterSeedMeshes[i];
      mesh.position.set(s.x, s.y, s.z);
      mesh.rotation.set(s.rotX, s.rotY, s.rotZ);
    }
  };

  const triggerFloorFeederScatterFx = () => {
    triggerFloorSeedScatter(
      floorSeedPool,
      floorFeederPos.x,
      floorFeederPos.z,
      trayFloorY,
      floorTrayInnerRadius,
      reducedMotion,
    );
    syncFloorScatterSeedMeshes();
    if (!reducedMotion) {
      floorFeederWiggleVel = 4.6;
      sparkleFxTimer = Math.max(sparkleFxTimer, 1.85);
    }
  };

  const triggerFloorWaterSplashFx = () => {
    if (!reducedMotion) {
      floorWaterRippleTimer = 2.2;
      floorWaterSplashTimer = 1.75;
      sparkleFxTimer = Math.max(sparkleFxTimer, 1.85);
    }
  };

  const applyCageStyleVisuals = (style: BirdCageStyleId) => {
    activeCageStyle = sanitizeBirdCageStyle(style);
    victorianFiligreeGroup.visible = activeCageStyle === 'brass-victorian';
    conservatoryArchGroup.visible = activeCageStyle === 'porcelain-conservatory';
    walnutPavilionGroup.visible = activeCageStyle === 'walnut-pavilion';

    if (activeCageStyle === 'porcelain-conservatory') {
      agedBronzeMat.color.setHex(0xbcc6ba);
      agedBronzeMat.metalness = 0.34;
      agedBronzeMat.roughness = 0.34;
      bronzeAccentMat.color.setHex(0xc9ae74);
      bronzeAccentMat.metalness = 0.72;
      bronzeAccentMat.roughness = 0.28;
      ringAccentMat.color.setHex(0xdcc180);
      walnutMat.map = null;
      walnutMat.color.setHex(0xe5ded0);
      walnutMat.roughness = 0.24;
      walnutMat.metalness = 0.04;
      walnutMat.needsUpdate = true;
      darkTrayInnerMat.color.setHex(0x889989);
      darkTrayInnerMat.roughness = 0.48;
      cupBodyMat.color.setHex(0xebe4d6);
      cupBodyMat.metalness = 0.06;
      cupBodyMat.roughness = 0.22;
      bellMat.color.setHex(0xe2c886);
      perchWoodMat.color.setHex(0xf1e7d6);
    } else if (activeCageStyle === 'walnut-pavilion') {
      agedBronzeMat.color.setHex(0x7c4e32);
      agedBronzeMat.metalness = 0.82;
      agedBronzeMat.roughness = 0.34;
      bronzeAccentMat.color.setHex(0xae7245);
      bronzeAccentMat.metalness = 0.84;
      bronzeAccentMat.roughness = 0.28;
      ringAccentMat.color.setHex(0xcf8e56);
      walnutMat.map = walnutMap;
      walnutMat.color.setHex(0xe8ccb2);
      walnutMat.roughness = 0.46;
      walnutMat.metalness = 0.05;
      walnutMat.needsUpdate = true;
      darkTrayInnerMat.color.setHex(0x2a180f);
      darkTrayInnerMat.roughness = 0.78;
      cupBodyMat.color.setHex(0xa86b42);
      cupBodyMat.metalness = 0.82;
      cupBodyMat.roughness = 0.28;
      bellMat.color.setHex(0xd99559);
      perchWoodMat.color.setHex(0xd8bd9e);
    } else {
      // Classic Brass Victorian
      agedBronzeMat.color.setHex(0x453526);
      agedBronzeMat.metalness = 0.76;
      agedBronzeMat.roughness = 0.44;
      bronzeAccentMat.color.setHex(0x6f5638);
      bronzeAccentMat.metalness = 0.8;
      bronzeAccentMat.roughness = 0.34;
      ringAccentMat.color.setHex(0x997848);
      walnutMat.map = walnutMap;
      walnutMat.color.setHex(0xffffff);
      walnutMat.roughness = 0.54;
      walnutMat.metalness = 0.04;
      walnutMat.needsUpdate = true;
      darkTrayInnerMat.color.setHex(0x261810);
      darkTrayInnerMat.roughness = 0.85;
      cupBodyMat.color.setHex(0x6f5638);
      cupBodyMat.metalness = 0.78;
      cupBodyMat.roughness = 0.34;
      bellMat.color.setHex(0xcfa452);
      perchWoodMat.color.setHex(0xffffff);
    }
  };
  applyCageStyleVisuals(activeCageStyle);

  const applyCoverVisuals = () => {
    const p = Math.max(0, Math.min(1, coverProgress));
    // Smoothly swing hinged cage door between open/closed state, and flush-closed whenever night cover drapes over it
    const doorCloseByCover = Math.min(1, p * 2.4);
    const coverSmooth = doorCloseByCover * doorCloseByCover * (3 - 2 * doorCloseByCover);
    const effectiveDoorOpen = Math.max(0, Math.min(1, doorOpenProgress)) * (1 - coverSmooth);
    const smoothDoor = effectiveDoorOpen * effectiveDoorOpen * (3 - 2 * effectiveDoorOpen);
    doorPivot.rotation.y = doorOpenAngle * smoothDoor + doorSwingOffset * (1 - coverSmooth);

    if (p <= 0.004) {
      coverGroup.visible = false;
      return;
    }

    coverGroup.visible = true;
    const ease = p * p * (3 - 2 * p);
    coverGroup.position.y = coverCrownY + (1 - ease) * 0.08;
    coverGroup.scale.set(0.9 + 0.1 * ease, 0.12 + 0.88 * ease, 0.9 + 0.1 * ease);

    const alpha = Math.min(1, ease * 1.45);
    const fullyOpaque = alpha >= 0.98;
    if (coverFabricMat.transparent === fullyOpaque) {
      coverFabricMat.transparent = !fullyOpaque;
      coverFabricMat.needsUpdate = true;
    }
    if (coverTrimMat.transparent === fullyOpaque) {
      coverTrimMat.transparent = !fullyOpaque;
      coverTrimMat.needsUpdate = true;
    }
    coverFabricMat.opacity = fullyOpaque ? 1 : alpha;
    coverFabricMat.depthWrite = alpha >= 0.6;
    coverTrimMat.opacity = fullyOpaque ? 1 : alpha;
  };

  const applyPose = () => {
    const pose = evaluateWindowBirdPose(idleState, reducedMotion, covered);
    const flight = evaluateCageFlightPose(flightState, reducedMotion, covered);
    const actPose = evaluateFeatherActivationPose(featherActivation, reducedMotion, covered);
    const active = speciesMap[activeSpecies];
    const vocalPulse = reducedMotion || covered || flight.isAirborne ? 0 : singingIntensity;
    const calmLullabySway =
      lullabyMode && !covered && !reducedMotion && !flight.isAirborne
        ? Math.sin(furElapsedSec * 1.05) * 0.036
        : 0;
    const skel = evaluateAvianSkeletalPose(
      skeletonAnim,
      directPetState,
      vocalPulse,
      pose.hopY,
      reducedMotion,
      covered,
      activeSpecies,
    );

    // Drive physical hanging wooden swing pendulum angle
    swingPivot.rotation.x = flight.swingAngle;

    // 0) Bird 3D cage position & orientation (flies cleanly across lower perch, hanging swing, bowls & flat walnut floor!)
    const canLocalHop =
      flight.phase === 'perched' &&
      (flight.surfaceMode === 'perch' || flight.surfaceMode === 'floor');
    const perchLocalHopY = canLocalHop ? pose.hopY : 0;
    birdAnchor.position.set(flight.anchorX, flight.anchorY + perchLocalHopY, flight.anchorZ);
    birdAnchor.rotation.y = smoothFacingYaw;

    // Grounded contact shadow disc on the oiled-walnut tray floor tracking the bird cleanly
    const floorShadowAlpha = covered ? 0 : flight.floorContactShadow * (1 - Math.min(1, perchLocalHopY / 0.06));
    if (floorShadowAlpha > 0.015) {
      floorBirdShadow.visible = true;
      floorBirdShadow.position.set(flight.anchorX, trayTopY - 0.0345, flight.anchorZ);
      const shadowStretch = 1.0 + (1 - floorShadowAlpha) * 0.25;
      floorBirdShadow.scale.set(shadowStretch, shadowStretch * 1.12, 1);
      floorBirdShadowMat.opacity = floorShadowAlpha * 0.86;
    } else {
      floorBirdShadow.visible = false;
    }

    // Curved ambient-occlusion contact shadows on the wooden perch & hanging swing directly beneath gripping feet
    const hopFade = 1 - Math.min(1, perchLocalHopY / 0.055);
    const perchShadowAlpha =
      !covered && !flight.isAirborne && flight.surfaceMode === 'perch'
        ? (flight.phase === 'takeoff-crouch' ? 0.58 : 0.92) * hopFade
        : 0;
    if (perchShadowAlpha > 0.02) {
      perchBirdShadow.visible = true;
      perchBirdShadow.position.x = flight.anchorX;
      perchBirdShadowMat.opacity = perchShadowAlpha;
    } else {
      perchBirdShadow.visible = false;
    }

    const swingShadowAlpha =
      !covered && !flight.isAirborne && flight.surfaceMode === 'swing'
        ? (flight.phase === 'takeoff-crouch' ? 0.52 : 0.86)
        : 0;
    if (swingShadowAlpha > 0.02) {
      swingBirdShadow.visible = true;
      swingBirdShadow.position.x = flight.anchorX;
      swingBirdShadowMat.opacity = swingShadowAlpha;
    } else {
      swingBirdShadow.visible = false;
    }

    const flightWeight = flight.isAirborne ? 1 : flight.phase === 'takeoff-crouch' ? 0.5 : 0;
    const perchWeight = 1 - flightWeight;

    // 1) Pelvis translation (crouching before takeoff, weight sway, floor walking bob, melting into petting)
    const pelvX = skel.pelvisX * perchWeight;
    const pelvY = skel.pelvisY * perchWeight + flight.flightPelvisY;
    const pelvZ = skel.pelvisZ * perchWeight;
    active.pelvisPivot.position.set(
      active.restBodyPos.x + pelvX,
      active.restBodyPos.y + pelvY,
      active.restBodyPos.z + pelvZ,
    );

    // 2) Spine / thoracic torso bone (computed before leg IK so hip socket couples cleanly to forward pitch!)
    const totalTorsoPitch =
      pose.bodyPitch * perchWeight + skel.spinePitch * perchWeight + flight.flightBodyPitch;
    active.bodyPivot.rotation.set(
      totalTorsoPitch,
      skel.spineYaw * perchWeight,
      (skel.spineRoll + actPose.bodySwayRoll + calmLullabySway) * perchWeight + flight.flightBodyRoll,
    );

    // 3) Hardened 2-bone surface- & cage-state-adaptive avian leg IK + articulated multi-phalanx toes!
    //    Adapts cleanly across dowel perch, swaying swing, brass bowl rim, flat walnut floor, airborne tuck, and sleep lock.
    const airborneBlend = Math.max(flight.airborneBlend, Math.min(1, perchLocalHopY / 0.035));
    const sleepLock = covered ? 1 : 0;
    applyArticulatedLegIK(
      active.leftLeg,
      active.restLegHeight,
      active.legSpacingX,
      pelvX,
      pelvY,
      pelvZ,
      airborneBlend,
      totalTorsoPitch,
      flight.flatFootBlend,
      flight.leftStepLiftY,
      flight.leftStepOffsetZ,
      flight.surfaceMode,
      flight.swingBalancePitch,
      sleepLock,
      flight.surfaceGripTightness,
      flight.surfaceRadiusLocal,
    );
    applyArticulatedLegIK(
      active.rightLeg,
      active.restLegHeight,
      active.legSpacingX,
      pelvX,
      pelvY,
      pelvZ,
      airborneBlend,
      totalTorsoPitch,
      flight.flatFootBlend,
      flight.rightStepLiftY,
      flight.rightStepOffsetZ,
      flight.surfaceMode,
      flight.swingBalancePitch,
      sleepLock,
      flight.surfaceGripTightness,
      flight.surfaceRadiusLocal,
    );

    const bathRuffle =
      floorWaterSplashTimer > 0 && !covered && !reducedMotion
        ? Math.min(0.65, floorWaterSplashTimer * 0.48)
        : 0;
    const lullabyFluff = lullabyMode && !covered ? 0.18 : 0;
    const combinedFluff = flight.isAirborne
      ? 0.04
      : Math.min(1, Math.max(pose.fluffAmount, skel.extraFluff, actPose.fluffBoost, bathRuffle, lullabyFluff));
    const fluffBoost = combinedFluff * 0.065;
    const chestScale = pose.breatheScale * skel.chestBreath + fluffBoost * 0.48;
    active.bodyPivot.scale.set(
      active.baseBodyScale.x * (chestScale + fluffBoost * 0.3),
      active.baseBodyScale.y * chestScale,
      active.baseBodyScale.z * (1 + vocalPulse * 0.02 + fluffBoost * 0.38),
    );

    // Puff up sleek micro-down rim smoothly when petted or singing
    const downyScale = 1 + combinedFluff * 0.1;
    active.fluffGroup.scale.set(downyScale, 1 + combinedFluff * 0.06, downyScale);
    const shaderFluff = reducedMotion ? 0 : Math.min(1, combinedFluff + vocalPulse * 0.22);
    for (const u of active.furUniforms) {
      u.uFurFluff.value = shaderFluff;
      u.uFurTime.value = reducedMotion ? 0 : furElapsedSec;
    }

    // 4) 2-bone cervical neck -> head S-curve articulation (stabilizes gaze forward in flight, dips at bowls/floor)
    active.neckPivot.rotation.set(
      skel.neckPitch * perchWeight + flight.bowlNeckPitch - flightWeight * 0.24,
      skel.neckYaw * perchWeight,
      skel.neckRoll * perchWeight,
    );
    active.headPivot.rotation.set(
      (pose.headPitch + skel.headPitch) * perchWeight + flight.bowlHeadPitch - flightWeight * 0.2,
      active.baseHeadRotY + (pose.headYawY + skel.headYaw) * perchWeight,
      (pose.headTiltZ + skel.headRoll) * perchWeight,
    );

    // 5) Articulated upper beak cranial kinesis + lower mandible + lateral grind + vocal tongue, throat ruff & cheek muffs!
    const beakAperture = Math.max(skel.beakOpen, flight.bowlBeakOpen);
    active.upperBeakPivot.rotation.x = -Math.max(skel.upperBeakMicroTilt, beakAperture * 0.18);
    active.lowerJawPivot.rotation.x = beakAperture;
    active.lowerJawPivot.rotation.y = (skel.jawGrind + flight.bowlJawGrind) * perchWeight;
    const tonguePulse = Math.max(skel.tongueBob, beakAperture * 1.55);
    active.tongueMesh.rotation.x = -tonguePulse * 0.28;
    active.tongueMesh.scale.set(
      0.95 + tonguePulse * 0.14,
      0.94 + tonguePulse * 0.18,
      0.96 + tonguePulse * 0.16,
    );
    const throatPulse = Math.max(skel.throatPulse, vocalPulse * 0.78, beakAperture * 1.25);
    active.throatRuff.scale.set(
      1 + throatPulse * 0.22,
      1 + throatPulse * 0.15,
      1 + throatPulse * 0.22,
    );
    const cheekFlare = Math.min(1, skel.cheekPuff + combinedFluff * 0.36);
    active.cheekMuffs.scale.set(
      1 + cheekFlare * 0.14,
      1 + cheekFlare * 0.08,
      1 + cheekFlare * 0.1,
    );

    // 6) Expressive 6-plume arched cockatiel crest (sweeps sleekly back in flight, fans wide & perks on activation!)
    if (active.crestPivot) {
      const crestVal = flight.isAirborne
        ? -0.34
        : pose.crestRaise + skel.crestRaise + actPose.crestFan;
      active.crestPivot.rotation.x = -crestVal * 0.56;
      const fanSpread = Math.max(-0.2, Math.min(0.48, crestVal * 0.36));
      for (let i = 0; i < active.crestFeathers.length; i++) {
        const norm = active.crestFeathers.length > 1
          ? i / (active.crestFeathers.length - 1) - 0.5
          : 0;
        active.crestFeathers[i].rotation.x = active.crestBasePitches[i] - norm * fanSpread;
      }
    }

    // 7) Articulated 3D fanned tail rudder (spreads wide during flight, braking flare, stretches, ruffles & activation!)
    active.tailPivot.rotation.set(
      active.tailRestRotX + pose.tailPitch * perchWeight + skel.tailPitch * perchWeight + flight.flightTailPitch,
      (skel.tailYaw + actPose.tailSway + calmLullabySway * 0.8) * perchWeight,
      0,
    );
    const tailSpreadMul =
      1 + Math.max(flight.tailSpread * 1.45, actPose.tailFan * 1.15, skel.tailSpreadExtra * perchWeight);
    for (let i = 0; i < active.tailFeathers.length; i++) {
      active.tailFeathers[i].rotation.y = active.tailBaseYaws[i] * tailSpreadMul;
    }

    // 8) Seamless 3-bone sculpted flapping wings + alula flare + shoulder shrugs + adaptive flank clearance!
    const bathWingFlutter =
      floorWaterSplashTimer > 0 && !covered && !reducedMotion
        ? (0.14 + Math.abs(Math.sin(furElapsedSec * 19)) * 0.24) * Math.min(1, floorWaterSplashTimer * 0.85)
        : 0;
    const alulaFlare = Math.max(
      skel.alulaFlare,
      flight.wingUnfold * 0.62,
      flight.swingBalanceWingFlutter * 0.9,
      actPose.wingUnfurl * 0.9,
    );
    const combinedLeftRipple = actPose.featherTipRipple + skel.wingRipple * perchWeight;
    const combinedRightRipple = -actPose.featherTipRipple * 0.92 - skel.wingRipple * 0.92 * perchWeight;
    applySculptedWingPose(
      active.leftWing,
      flight.wingUnfold,
      flight.wingFlapAngle,
      flight.wingSweep,
      flight.wingPronation,
      flight.wingElbowFold,
      flight.wingPrimaryFan,
      pose.wingSpread + skel.leftWingSpread + flight.swingBalanceWingFlutter + bathWingFlutter,
      skel.leftWingExtend,
      alulaFlare,
      actPose.wingUnfurl,
      actPose.wingSwayLeft,
      combinedLeftRipple,
      skel.wingShrugY * perchWeight,
      combinedFluff,
    );
    applySculptedWingPose(
      active.rightWing,
      flight.wingUnfold,
      flight.wingFlapAngle,
      flight.wingSweep,
      flight.wingPronation,
      flight.wingElbowFold,
      flight.wingPrimaryFan,
      pose.wingSpread + skel.rightWingSpread + flight.swingBalanceWingFlutter + bathWingFlutter,
      skel.rightWingExtend,
      alulaFlare,
      actPose.wingUnfurl,
      actPose.wingSwayRight,
      combinedRightRipple,
      skel.wingShrugY * perchWeight,
      combinedFluff,
    );

    // 9) Recessed anatomical eyes: live micro-saccades + nictitating blink + smiling lower-lid squint + lullaby drowsy gaze!
    const lullabyDrowsy = lullabyMode && !covered && !flight.isAirborne ? 0.34 : 0;
    const combinedBlink = flight.isAirborne
      ? 0
      : Math.max(pose.blinkAmount, skel.extraBlink, lullabyDrowsy);
    const nictBlink = flight.isAirborne ? 0 : skel.nictitatingBlink;
    const happySquint = flight.isAirborne
      ? 0
      : Math.max(skel.happyEyeSquint, lullabyMode && !covered ? 0.26 : 0);
    const alertOpen = flight.isAirborne ? 0.35 : lullabyMode ? 0 : skel.eyeAlertOpen;
    applyAnatomicalEyePose(
      active.leftEye,
      combinedBlink,
      skel.eyeSaccadeYaw,
      skel.eyeSaccadePitch,
      nictBlink,
      happySquint,
      alertOpen,
      skel.upperLidFollow,
    );
    applyAnatomicalEyePose(
      active.rightEye,
      combinedBlink,
      skel.eyeSaccadeYaw,
      skel.eyeSaccadePitch,
      nictBlink,
      happySquint,
      alertOpen,
      skel.upperLidFollow,
    );
  };

  applyCoverVisuals();
  applyPose();

  return {
    root,
    hitProxy,
    birdHitProxy,
    ringHitProxy,
    cageZoneHitProxies,
    getSpecies: () => activeSpecies,
    setSpecies: (nextSpecies: WindowBirdSpeciesId) => {
      if (activeSpecies === nextSpecies) return;
      speciesMap[activeSpecies].group.visible = false;
      activeSpecies = nextSpecies;
      speciesMap[activeSpecies].group.visible = true;
      if (!covered) {
        triggerAvianInteractionExpression(skeletonAnim, 'species-hello', reducedMotion);
        triggerFeatherActivation(featherActivation, 0.96, reducedMotion);
      }
      applyPose();
    },
    getCageStyle: () => activeCageStyle,
    setCageStyle: (nextStyle: BirdCageStyleId) => {
      applyCageStyleVisuals(nextStyle);
      if (!covered) {
        triggerFeatherActivation(featherActivation, 0.72, reducedMotion);
      }
      applyPose();
    },
    getCovered: () => covered,
    setCovered: (nextCovered: boolean) => {
      const changed = covered !== Boolean(nextCovered);
      covered = Boolean(nextCovered);
      if (covered) {
        endDirectPetStroke(directPetState);
      } else if (changed) {
        triggerAvianInteractionExpression(skeletonAnim, 'greet-uncover', reducedMotion);
        triggerFeatherActivation(featherActivation, 1.05, reducedMotion);
      }
      if (changed) {
        ringClickPulse = 1.0;
      }
      if (reducedMotion) {
        coverProgress = covered ? 1 : 0;
        applyCoverVisuals();
      }
      applyPose();
    },
    setLullabyMode: (enabled: boolean) => {
      lullabyMode = Boolean(enabled);
      applyPose();
    },
    triggerFeatherActivation: (intensity = 1.0) => {
      if (covered) return;
      triggerFeatherActivation(featherActivation, intensity, reducedMotion);
      applyPose();
    },
    toggleCageDoor: () => {
      if (covered) return doorOpen;
      doorOpen = !doorOpen;
      if (!reducedMotion) {
        doorSwingVel += doorOpen ? -1.8 : 1.8;
      } else {
        doorOpenProgress = doorOpen ? 1 : 0;
      }
      if (doorOpen) {
        triggerFeatherActivation(featherActivation, 0.82, reducedMotion);
      }
      triggerAvianInteractionExpression(skeletonAnim, 'zone-command', reducedMotion);
      applyCoverVisuals();
      applyPose();
      return doorOpen;
    },
    isCageDoorOpen: () => doorOpen && !covered,
    ringBell: () => {
      if (covered) return;
      if (!reducedMotion) {
        bellVel = bellVel >= 0 ? Math.max(bellVel + 5.6, 6.2) : Math.min(bellVel - 5.6, -6.2);
        sparkleFxTimer = Math.max(sparkleFxTimer, 1.45);
      }
      triggerAvianInteractionExpression(skeletonAnim, 'zone-command', reducedMotion);
      triggerFeatherActivation(featherActivation, 0.78, reducedMotion);
      commandBirdFlightTo(flightState, 'main-perch-right', covered, reducedMotion);
      applyPose();
    },
    pushSwing: () => {
      if (covered) return;
      triggerAvianInteractionExpression(skeletonAnim, 'zone-command', reducedMotion);
      if (flightState.phase === 'perched' && flightState.currentSpot === 'swing-perch') {
        nudgeCageSwing(flightState, 1.45, reducedMotion);
        triggerFeatherActivation(featherActivation, 0.72, reducedMotion);
      } else {
        commandBirdFlightTo(flightState, 'swing-perch', covered, reducedMotion);
        nudgeCageSwing(flightState, 0.95, reducedMotion);
      }
      applyPose();
    },
    triggerTreat: () => {
      if (covered) return;
      if (!reducedMotion) {
        milletVel += 5.4;
        sparkleFxTimer = Math.max(sparkleFxTimer, 1.65);
      }
      triggerWindowBirdCareReaction(idleState, 'feed');
      triggerAvianInteractionExpression(skeletonAnim, 'feed-excited', reducedMotion);
      triggerFeatherActivation(featherActivation, 0.74, reducedMotion);
      commandBirdFlightTo(flightState, 'main-perch-left', covered, reducedMotion);
      applyPose();
    },
    triggerBath: () => {
      if (covered) return;
      triggerWindowBirdCareReaction(idleState, 'groom');
      triggerAvianInteractionExpression(skeletonAnim, 'drink-refresh', reducedMotion);
      triggerFeatherActivation(featherActivation, 0.94, reducedMotion);
      commandBirdFlightTo(flightState, 'tray-floor-right', covered, reducedMotion);
      triggerFloorWaterSplashFx();
      applyPose();
    },
    setHovered: (nextHovered: boolean) => {
      hovered = nextHovered;
    },
    setBirdHovered: (nextHovered: boolean) => {
      birdHovered = nextHovered;
    },
    setRingHovered: (nextHovered: boolean) => {
      ringHovered = nextHovered;
    },
    setBirdCursorLook: (normX: number, normY: number, active: boolean) => {
      setAvianCursorLookTarget(skeletonAnim, normX, normY, active && !covered);
    },
    getBirdWorldCenter: (target: THREE.Vector3) => {
      target.set(0, 0.135, 0.005);
      birdAnchor.localToWorld(target);
      return target;
    },
    strokeBird: (worldPoint: THREE.Vector3, deltaDist: number) => {
      const wasActive = directPetState.active;
      _localStrokeScratch.copy(worldPoint);
      birdAnchor.worldToLocal(_localStrokeScratch);
      const localX = Math.max(-1, Math.min(1, _localStrokeScratch.x / 0.11));
      const localY = Math.max(-1, Math.min(1, (_localStrokeScratch.y - 0.13) / 0.11));
      const result = applyDirectPetStroke(directPetState, localX, localY, deltaDist);
      if (!covered && (!wasActive || result.awardedCareCredit)) {
        triggerAvianInteractionExpression(skeletonAnim, 'pet-touch', reducedMotion);
      }

      if (!reducedMotion && !covered && petMoteSpawnCooldown <= 0) {
        petMoteSpawnCooldown = 0.065;
        const mote = petContactMotes[nextPetMoteIdx % petContactMotes.length];
        nextPetMoteIdx += 1;
        mote.mesh.position.set(
          _localStrokeScratch.x + (Math.random() - 0.5) * 0.025,
          _localStrokeScratch.y + (Math.random() - 0.5) * 0.02,
          _localStrokeScratch.z + 0.025,
        );
        mote.vel.set(
          (Math.random() - 0.5) * 0.055,
          0.075 + Math.random() * 0.065,
          0.02 + Math.random() * 0.035,
        );
        mote.age = 0;
        mote.life = 0.58 + Math.random() * 0.32;
        mote.mesh.visible = true;
      }
      if (result.awardedCareCredit && !reducedMotion) {
        sparkleFxTimer = Math.max(sparkleFxTimer, 1.35);
      }
      applyPose();
      return result;
    },
    endBirdStroke: () => {
      endDirectPetStroke(directPetState);
      applyPose();
    },
    isPettingActive: () => directPetState.active || directPetState.bliss > 0.05,
    getLastPetZone: () => directPetState.zone,
    setReducedMotion: (nextReduced: boolean) => {
      reducedMotion = nextReduced;
      if (reducedMotion) {
        coverProgress = covered ? 1 : 0;
        applyCoverVisuals();
      }
      applyPose();
    },
    setSingingIntensity: (nextIntensity: number) => {
      singingIntensity = Number.isFinite(nextIntensity)
        ? Math.max(0, Math.min(1, nextIntensity))
        : 0;
    },
    setCareVisuals: (nextSeedFill: number, nextWaterSparkle: number) => {
      seedFillLevel = nextSeedFill;
      waterSparkle = nextWaterSparkle;
      applyCareBowlVisuals();
    },
    triggerCareAction: (action: WindowBirdCareAction) => {
      triggerWindowBirdCareReaction(idleState, action);
      if (action === 'pet' && !covered) {
        directPetState.bliss = Math.max(directPetState.bliss, 0.72);
        directPetState.zone = 'head';
        triggerAvianInteractionExpression(skeletonAnim, 'pet-touch', reducedMotion);
      } else if (action === 'feed' && !covered) {
        triggerAvianInteractionExpression(skeletonAnim, 'feed-excited', reducedMotion);
        triggerFeatherActivation(featherActivation, 0.88, reducedMotion);
        // Scatter golden 3D seeds across the cage tray floor and fly down beside the floor feeder!
        triggerFloorFeederScatterFx();
        commandBirdFlightTo(flightState, 'tray-floor-left', covered, reducedMotion);
      } else if (action === 'groom' && !covered) {
        triggerAvianInteractionExpression(skeletonAnim, 'drink-refresh', reducedMotion);
        triggerFeatherActivation(featherActivation, 0.88, reducedMotion);
        // Ripple & splash the sculpted floor water dish and descend beside it!
        triggerFloorWaterSplashFx();
        commandBirdFlightTo(flightState, 'tray-floor-right', covered, reducedMotion);
      }
      if (!reducedMotion && action === 'pet') {
        sparkleFxTimer = 1.85;
      }
      applyPose();
    },
    triggerFlight: () => {
      const dest = triggerScenicCageFlight(flightState, covered, reducedMotion);
      if (dest && !covered) {
        triggerAvianInteractionExpression(skeletonAnim, 'zone-command', reducedMotion);
      }
      applyPose();
      return dest;
    },
    commandSpot: (spot: CagePerchSpotId) => {
      const ok = commandBirdFlightTo(flightState, spot, covered, reducedMotion);
      if (ok && !covered) {
        triggerAvianInteractionExpression(skeletonAnim, 'zone-command', reducedMotion);
      }
      applyPose();
      return ok;
    },
    interactWithCageZone: (zone: CageInteractiveZone, worldPoint?: THREE.Vector3) => {
      if (covered) return false;
      let localX = 0;
      if (worldPoint) {
        _localZoneScratch.copy(worldPoint);
        root.worldToLocal(_localZoneScratch);
        localX = _localZoneScratch.x;
      }

      if (zone === 'swing') {
        triggerAvianInteractionExpression(skeletonAnim, 'zone-command', reducedMotion);
        if (flightState.phase === 'perched' && flightState.currentSpot === 'swing-perch') {
          nudgeCageSwing(flightState, 1.25, reducedMotion);
          applyPose();
          return true;
        }
        const ok = commandBirdFlightTo(flightState, 'swing-perch', covered, reducedMotion);
        applyPose();
        return ok;
      }

      if (zone === 'floor') {
        triggerAvianInteractionExpression(skeletonAnim, 'zone-command', reducedMotion);
        const dest: CagePerchSpotId =
          localX < -0.1 ? 'tray-floor-left' : localX > 0.1 ? 'tray-floor-right' : 'tray-floor-center';
        const ok = commandBirdFlightTo(flightState, dest, covered, reducedMotion);
        applyPose();
        return ok;
      }

      if (zone === 'perch') {
        triggerAvianInteractionExpression(skeletonAnim, 'zone-command', reducedMotion);
        const dest: CagePerchSpotId =
          localX < -0.1 ? 'main-perch-left' : localX > 0.1 ? 'main-perch-right' : 'main-perch-center';
        const ok = commandBirdFlightTo(flightState, dest, covered, reducedMotion);
        applyPose();
        return ok;
      }

      if (zone === 'floor-feeder') {
        triggerWindowBirdCareReaction(idleState, 'feed');
        triggerAvianInteractionExpression(skeletonAnim, 'feed-excited', reducedMotion);
        triggerFeatherActivation(featherActivation, 0.92, reducedMotion);
        triggerFloorFeederScatterFx();
        commandBirdFlightTo(flightState, 'tray-floor-left', covered, reducedMotion);
        applyPose();
        return true;
      }

      if (zone === 'floor-water') {
        triggerWindowBirdCareReaction(idleState, 'groom');
        triggerAvianInteractionExpression(skeletonAnim, 'drink-refresh', reducedMotion);
        triggerFeatherActivation(featherActivation, 0.94, reducedMotion);
        triggerFloorWaterSplashFx();
        commandBirdFlightTo(flightState, 'tray-floor-right', covered, reducedMotion);
        applyPose();
        return true;
      }

      if (zone === 'bell') {
        if (!reducedMotion) {
          bellVel = bellVel >= 0 ? Math.max(bellVel + 5.6, 6.2) : Math.min(bellVel - 5.6, -6.2);
          sparkleFxTimer = Math.max(sparkleFxTimer, 1.45);
        }
        triggerAvianInteractionExpression(skeletonAnim, 'zone-command', reducedMotion);
        triggerFeatherActivation(featherActivation, 0.78, reducedMotion);
        commandBirdFlightTo(flightState, 'main-perch-right', covered, reducedMotion);
        applyPose();
        return true;
      }

      if (zone === 'treat') {
        if (!reducedMotion) {
          milletVel += 5.4;
          sparkleFxTimer = Math.max(sparkleFxTimer, 1.6);
        }
        triggerWindowBirdCareReaction(idleState, 'feed');
        triggerAvianInteractionExpression(skeletonAnim, 'feed-excited', reducedMotion);
        triggerFeatherActivation(featherActivation, 0.74, reducedMotion);
        commandBirdFlightTo(flightState, 'main-perch-left', covered, reducedMotion);
        applyPose();
        return true;
      }

      if (zone === 'door') {
        doorOpen = !doorOpen;
        triggerAvianInteractionExpression(skeletonAnim, 'zone-command', reducedMotion);
        if (!reducedMotion) {
          doorSwingVel += doorOpen ? -1.8 : 1.8;
        } else {
          doorOpenProgress = doorOpen ? 1 : 0;
        }
        if (doorOpen) {
          triggerFeatherActivation(featherActivation, 0.8, reducedMotion);
        }
        applyCoverVisuals();
        applyPose();
        return true;
      }
      return false;
    },
    getFlightPhase: () => flightState.phase,
    getCurrentPerchSpot: () => flightState.currentSpot,
    getFloorSeedScatterCount: () => floorSeedPool.burstCount,
    getFloorDishWorldPositions: (feederOut: THREE.Vector3, waterOut: THREE.Vector3) => {
      feederOut.set(floorFeederPos.x, floorFeederPos.y + 0.055, floorFeederPos.z);
      root.localToWorld(feederOut);
      waterOut.set(floorWaterPos.x, floorWaterPos.y + 0.035, floorWaterPos.z);
      root.localToWorld(waterOut);
    },
    update: (dt: number) => {
      const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0;
      if (!reducedMotion && safeDt > 0) {
        furElapsedSec += safeDt;
        // Smooth door open/close animation + damped spring hinge bounce
        const targetDoorOpen = doorOpen ? 1 : 0;
        let doorDirty = false;
        if (Math.abs(doorOpenProgress - targetDoorOpen) > 0.001) {
          doorOpenProgress = THREE.MathUtils.damp(doorOpenProgress, targetDoorOpen, 7.2, Math.min(dt, 0.25));
          if (Math.abs(doorOpenProgress - targetDoorOpen) < 0.003) {
            doorOpenProgress = targetDoorOpen;
          }
          doorDirty = true;
        }
        if (Math.abs(doorSwingOffset) > 0.0005 || Math.abs(doorSwingVel) > 0.001) {
          const dAccel = -28 * doorSwingOffset - 5.2 * doorSwingVel;
          doorSwingVel += dAccel * safeDt;
          doorSwingOffset = Math.max(-0.45, Math.min(0.45, doorSwingOffset + doorSwingVel * safeDt));
          doorDirty = true;
        }
        if (doorDirty) {
          applyCoverVisuals();
        }

        // Hanging brass bell damped pendulum + secondary clapper swing
        if (Math.abs(bellAngle) > 0.0005 || Math.abs(bellVel) > 0.001) {
          const bAccel = -34 * bellAngle - 2.3 * bellVel;
          bellVel += bAccel * safeDt;
          bellAngle = Math.max(-0.62, Math.min(0.62, bellAngle + bellVel * safeDt));
          bellPivot.rotation.z = bellAngle;
          bellPivot.rotation.x = bellAngle * 0.22;
          bellClapperPivot.rotation.z = -bellAngle * 0.85 - bellVel * 0.04;
        } else {
          bellPivot.rotation.z = 0;
          bellPivot.rotation.x = 0;
          bellClapperPivot.rotation.z = 0;
        }

        // Clipped millet treat sprig damped spring bounce
        if (Math.abs(milletSway) > 0.0005 || Math.abs(milletVel) > 0.001) {
          const mAccel = -26 * milletSway - 3.6 * milletVel;
          milletVel += mAccel * safeDt;
          milletSway = Math.max(-0.42, Math.min(0.42, milletSway + milletVel * safeDt));
          milletPivot.rotation.z = milletSway;
          milletPivot.rotation.x = milletSway * 0.35;
        } else {
          milletPivot.rotation.z = 0;
          milletPivot.rotation.x = 0;
        }

        // Gentle spring wiggle on the sculpted floor seed feeder when clicked or refilled
        if (Math.abs(floorFeederWiggle) > 0.0004 || Math.abs(floorFeederWiggleVel) > 0.001) {
          const fAccel = -42 * floorFeederWiggle - 6.8 * floorFeederWiggleVel;
          floorFeederWiggleVel += fAccel * safeDt;
          floorFeederWiggle = Math.max(-0.14, Math.min(0.14, floorFeederWiggle + floorFeederWiggleVel * safeDt));
          floorFeederGroup.rotation.z = floorFeederWiggle;
          floorFeederGroup.rotation.x = floorFeederWiggle * 0.45;
        } else {
          floorFeederGroup.rotation.z = 0;
          floorFeederGroup.rotation.x = 0;
        }

        // Step 3D bouncing/scattering floor seed grains on the bottom cage tray
        if (stepFloorSeedScatter(floorSeedPool, safeDt, trayFloorY, floorTrayInnerRadius)) {
          syncFloorScatterSeedMeshes();
        }
      }
      if (petMoteSpawnCooldown > 0) {
        petMoteSpawnCooldown = Math.max(0, petMoteSpawnCooldown - safeDt);
      }

      const pettingNow = directPetState.active || directPetState.bliss > 0.18;

      // Step smooth feather-unfurling & gentle swaying activation curve
      stepFeatherActivation(featherActivation, safeDt, reducedMotion, covered);

      // Step 3D cage flight & hanging swing pendulum physics (calmly inhibit spontaneous hops during evening lullaby)
      stepCageFlightState(flightState, safeDt, reducedMotion, covered, pettingNow || lullabyMode);
      const liveFlightPose = evaluateCageFlightPose(flightState, reducedMotion, covered);

      // Shortest-angle smooth yaw steering across perch changes & curved 3D flight arcs
      let yawDelta = liveFlightPose.facingYaw - smoothFacingYaw;
      while (yawDelta > Math.PI) yawDelta -= Math.PI * 2;
      while (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
      smoothFacingYaw = reducedMotion
        ? liveFlightPose.facingYaw
        : smoothFacingYaw + yawDelta * (1 - Math.exp(-9.5 * safeDt));

      // Pause autonomous idle hop while stroked, actively flying, or resting peacefully in lullaby mode
      if (!directPetState.active && flightState.phase === 'perched') {
        stepWindowBirdIdleState(idleState, lullabyMode ? dt * 0.45 : dt, reducedMotion, covered);
      }
      stepDirectPettingState(directPetState, dt, reducedMotion, covered);
      stepAvianSkeletonAnim(
        skeletonAnim,
        lullabyMode ? dt * 0.65 : dt,
        reducedMotion,
        covered,
        pettingNow || flightState.phase !== 'perched' || lullabyMode,
      );
      applyPose();

      // Update floating tactile contact motes spawned during direct 3D stroking
      for (const m of petContactMotes) {
        if (m.age < m.life && !covered) {
          m.age += safeDt;
          const u = Math.min(1, m.age / m.life);
          m.mesh.position.addScaledVector(m.vel, safeDt);
          m.mesh.rotation.y += safeDt * 4.2;
          const fade = Math.sin(u * Math.PI);
          m.mesh.scale.setScalar(0.55 + fade * 0.75);
          m.mat.opacity = 0.9 * fade;
          m.mesh.visible = u < 0.99;
        } else {
          m.mesh.visible = false;
          m.mat.opacity = 0;
        }
      }

      // Smooth fabric cover drape / lift transition (dt up to 0.5s so software WebGL finishes cleanly)
      const targetCover = covered ? 1 : 0;
      if (Math.abs(coverProgress - targetCover) > 0.001) {
        coverProgress = reducedMotion
          ? targetCover
          : THREE.MathUtils.damp(coverProgress, targetCover, 7.8, Math.min(dt, 0.5));
        if (Math.abs(coverProgress - targetCover) < 0.004) {
          coverProgress = targetCover;
        }
        applyCoverVisuals();
      }

      // Gentle swing feedback on the top hanging ring when clicked or hovered
      if (ringClickPulse > 0.001) {
        ringClickPulse = Math.max(0, ringClickPulse - Math.min(dt, 0.1) * 2.2);
        topRingGroup.rotation.z = Math.sin(ringClickPulse * Math.PI * 3) * 0.22 * ringClickPulse;
      } else {
        topRingGroup.rotation.z = 0;
      }

      // Subtle warm bronze highlight on cage body hover (suppressed slightly while directly petting bird)
      const targetGlow = hovered || birdHovered ? 1 : 0;
      hoverGlow = reducedMotion
        ? targetGlow
        : THREE.MathUtils.damp(hoverGlow, targetGlow, 9.0, safeDt);
      if (hoverGlow > 0.005) {
        bronzeAccentMat.emissive.setHex(0x6d4a1e);
        bronzeAccentMat.emissiveIntensity = hoverGlow * 0.28;
      } else {
        bronzeAccentMat.emissiveIntensity = 0;
      }

      // Distinct warm antique-gold gleam on the clickable top hanging ring
      const targetRingGlow = ringHovered ? 1 : 0;
      ringHoverGlow = reducedMotion
        ? targetRingGlow
        : THREE.MathUtils.damp(ringHoverGlow, targetRingGlow, 10.0, safeDt);
      ringAccentMat.emissive.setHex(ringHoverGlow > 0.05 ? 0x9e7127 : 0x3a260c);
      ringAccentMat.emissiveIntensity = 0.14 + ringHoverGlow * 0.65;
      const ringScale = 1 + ringHoverGlow * 0.09;
      topRingGroup.scale.setScalar(ringScale);

      // Update concentric expanding ripple rings on the floor water saucer
      if (floorWaterRippleTimer > 0 && !covered) {
        floorWaterRippleTimer = Math.max(0, floorWaterRippleTimer - safeDt);
        const elapsed = 2.2 - floorWaterRippleTimer;
        const fadeOut = Math.min(1, floorWaterRippleTimer * 1.6);
        for (const ring of floorWaterRipples) {
          const cycle = (elapsed * 1.28 + ring.phaseOffset) % 1;
          ring.mesh.visible = true;
          const s = 0.34 + cycle * 2.75;
          ring.mesh.scale.set(s, s, 1);
          ring.mat.opacity = Math.sin(cycle * Math.PI) * 0.78 * fadeOut;
        }
        floorWaterGlint.scale.setScalar(1.0 + Math.sin(elapsed * 11) * 0.16);
      } else {
        for (const ring of floorWaterRipples) {
          ring.mesh.visible = false;
          ring.mat.opacity = 0;
        }
        if (!reducedMotion && !covered) {
          floorWaterGlint.scale.setScalar(1.0 + Math.sin(furElapsedSec * 2.4) * 0.07);
        }
      }

      // Update sparkling splash droplets arcing out of the floor water dish
      if (floorWaterSplashTimer > 0 && !covered && !reducedMotion) {
        floorWaterSplashTimer = Math.max(0, floorWaterSplashTimer - safeDt);
        const elapsed = 1.75 - floorWaterSplashTimer;
        for (const d of floorWaterDroplets) {
          const localT = (elapsed - d.delay) % 0.68;
          if (elapsed >= d.delay && localT > 0 && localT < 0.58) {
            const u = localT / 0.58;
            d.mesh.visible = true;
            d.mesh.position.set(
              floorWaterPos.x + d.vx * localT,
              floorWaterPos.y + 0.036 + d.vy * localT - 0.5 * 1.25 * localT * localT,
              floorWaterPos.z + d.vz * localT,
            );
            const dropFade = Math.sin(u * Math.PI) * Math.min(1, floorWaterSplashTimer * 2.2);
            d.mesh.scale.setScalar(0.55 + dropFade * 0.72);
            d.mat.opacity = 0.88 * dropFade;
          } else {
            d.mesh.visible = false;
          }
        }
      } else {
        for (const d of floorWaterDroplets) {
          d.mesh.visible = false;
          d.mat.opacity = 0;
        }
      }

      // Update gentle rising golden care sparkles around the bird
      if (sparkleFxTimer > 0 && !covered) {
        sparkleFxTimer = Math.max(0, sparkleFxTimer - safeDt);
        const elapsed = 1.85 - sparkleFxTimer;
        const fade = Math.min(1, elapsed * 3.5) * Math.min(1, sparkleFxTimer * 1.6);
        for (const sp of careSparkles) {
          sp.mesh.visible = true;
          const ang = sp.baseAngle + elapsed * 1.1;
          const r = sp.baseRadius + Math.sin(elapsed * 3.2 + sp.phase) * 0.03;
          sp.mesh.position.set(
            birdAnchor.position.x + Math.cos(ang) * r,
            birdAnchor.position.y + 0.08 + elapsed * sp.riseSpeed + Math.sin(sp.phase) * 0.05,
            birdAnchor.position.z + Math.sin(ang) * r,
          );
          sp.mesh.rotation.y += safeDt * 2.8;
          const pulse = 0.7 + 0.35 * Math.sin(elapsed * 7 + sp.phase);
          sp.mesh.scale.setScalar(pulse * fade);
          sp.mat.opacity = 0.82 * fade;
        }
      } else {
        for (const sp of careSparkles) {
          sp.mesh.visible = false;
          sp.mat.opacity = 0;
        }
      }
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
