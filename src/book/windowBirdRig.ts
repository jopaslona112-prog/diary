import * as THREE from 'three';
import {
  createWindowBirdIdleState,
  evaluateWindowBirdPose,
  stepWindowBirdIdleState,
  triggerWindowBirdCareReaction,
  WINDOW_BIRD_PLACEMENT,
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

export type CageInteractiveZone = 'swing' | 'floor' | 'perch' | 'seed-bowl' | 'water-bowl' | 'door';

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
 * layering forward/back aerodynamic sweep, pronation/supination twist, perched stretches, and swing stabilization.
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
): void {
  const s = wing.side;
  const u = Math.max(0, Math.min(1, unfold));
  const foldLift = (1 - u) * Math.min(0.68, idleSpread * 0.88);
  const stretchBlend = (1 - u) * Math.max(0, Math.min(1, idleExtend));

  const foldedRx = wing.foldPitchX - foldLift * 0.28 - stretchBlend * 0.22;
  const foldedRy = -s * (wing.foldTuckY - foldLift * 0.14);
  const foldedRz = -s * (wing.foldDropZ - foldLift * 0.74 - stretchBlend * 0.26);

  // Authentic figure-8 flight wingbeat: pronation twist (Rx), forward/back sweep (Ry), power elevation (Rz)
  const flyRx = 0.08 + wingPronation * 0.85 + flapAngle * 0.1;
  const flyRy = s * wingSweep;
  const flyRz = s * flapAngle;

  wing.shoulder.rotation.set(
    foldedRx + (flyRx - foldedRx) * u,
    foldedRy + (flyRy - foldedRy) * u,
    foldedRz + (flyRz - foldedRz) * u,
  );

  // Forearm elbow articulation: hugs snugly when perched, tucks & supinates cleanly on flight upstroke
  const foldElbowZ = -s * (0.16 * (1 - stretchBlend));
  const flyElbowZ = -s * (elbowFold * 0.62);
  const flyElbowY = s * (elbowFold * 0.26);
  const flyElbowX = wingPronation * 0.42;
  wing.forearm.rotation.set(
    flyElbowX * u,
    flyElbowY * u,
    foldElbowZ + (flyElbowZ - foldElbowZ) * u,
  );

  // Wrist / hand bone: tucks pointed wingtip cleanly toward rump when perched, slots primaries in flight
  const foldHandZ = -s * (0.18 * (1 - stretchBlend));
  const flyHandZ = -s * (elbowFold * 0.42);
  const flyHandY = s * ((1 - primaryFan) * 0.24);
  wing.hand.rotation.set(
    wingPronation * 0.24 * u,
    flyHandY * u,
    foldHandZ + (flyHandZ - foldHandZ) * u,
  );

  // Leading-edge alula (thumb feather) flares sleekly forward along wrist leading edge without crossing primaries
  const flare = Math.max(0, Math.min(1, alulaFlare));
  wing.alulaMesh.rotation.y = -s * (1.54 - flare * 0.22);
  wing.alulaMesh.rotation.x = 0.03 + flare * 0.16;

  const bladeSpread = Math.max(0, Math.min(1, u + stretchBlend * 0.38));
  for (let i = 0; i < wing.covertBlades.length; i++) {
    const f0 = wing.covertFoldYaws[i];
    wing.covertBlades[i].rotation.y = f0 + (wing.covertFlyYaws[i] - f0) * bladeSpread;
  }
  for (let i = 0; i < wing.secondaryBlades.length; i++) {
    const f0 = wing.secondaryFoldYaws[i];
    wing.secondaryBlades[i].rotation.y = f0 + (wing.secondaryFlyYaws[i] - f0) * bladeSpread;
  }
  const primarySpread = Math.max(0, Math.min(1, u * (0.76 + primaryFan * 0.24) + stretchBlend * 0.44));
  for (let i = 0; i < wing.primaryBlades.length; i++) {
    const f0 = wing.primaryFoldYaws[i];
    wing.primaryBlades[i].rotation.y = f0 + (wing.primaryFlyYaws[i] - f0) * primarySpread;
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
  initialCovered?: boolean;
  initialSeedFillLevel?: number;
  initialWaterSparkle?: number;
  maxAnisotropy: number;
  reducedMotion: boolean;
}

export interface WindowBirdRig {
  root: THREE.Group;
  hitProxy: THREE.Mesh;
  birdHitProxy: THREE.Mesh;
  ringHitProxy: THREE.Mesh;
  cageZoneHitProxies: THREE.Mesh[];
  getSpecies: () => WindowBirdSpeciesId;
  setSpecies: (species: WindowBirdSpeciesId) => void;
  getCovered: () => boolean;
  setCovered: (covered: boolean) => void;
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

  // Brass pull knob on the walnut drawer tray front
  const trayKnob = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.018, 12, 10)),
    bronzeAccentMat,
  );
  trayKnob.position.set(0, trayBottomY + 0.082, cageRadius + 0.03);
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
    bronzeAccentMat,
  );
  latchHook.position.set(doorWidth + 0.009, doorHeight * 0.52, 0.012);
  doorPivot.add(latchHook);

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

  const swingHalfWidth = 0.185;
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

  // Right-side antique bronze seed cup (level rises dynamically when feeding)
  const seedCupPos = new THREE.Vector3(barRadius * 0.66, trayTopY + 0.125, barRadius * 0.14);
  const seedCupGroup = new THREE.Group();
  seedCupGroup.position.copy(seedCupPos);
  const cupBodyGeo = trackGeo(new THREE.CylinderGeometry(0.088, 0.066, 0.095, 20));
  const cupRimGeo = trackGeo(new THREE.TorusGeometry(0.088, 0.009, 8, 24));
  const seedCupBody = new THREE.Mesh(cupBodyGeo, bronzeAccentMat);
  seedCupBody.castShadow = true;
  seedCupBody.receiveShadow = true;
  seedCupGroup.add(seedCupBody);
  const seedCupRim = new THREE.Mesh(cupRimGeo, ringAccentMat);
  seedCupRim.rotation.x = Math.PI / 2;
  seedCupRim.position.y = 0.047;
  seedCupGroup.add(seedCupRim);

  const seedMound = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.076, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56)),
    seedMat,
  );
  seedMound.position.y = 0.024;
  seedMound.receiveShadow = true;
  seedCupGroup.add(seedMound);
  root.add(seedCupGroup);

  // Left-side antique bronze fresh-water dish (shimmers & ripples on care/groom)
  const waterCupPos = new THREE.Vector3(-barRadius * 0.64, trayTopY + 0.125, barRadius * 0.16);
  const waterCupGroup = new THREE.Group();
  waterCupGroup.position.copy(waterCupPos);
  const waterCupBody = new THREE.Mesh(cupBodyGeo, bronzeAccentMat);
  waterCupBody.castShadow = true;
  waterCupBody.receiveShadow = true;
  waterCupGroup.add(waterCupBody);
  const waterCupRim = new THREE.Mesh(cupRimGeo, ringAccentMat);
  waterCupRim.rotation.x = Math.PI / 2;
  waterCupRim.position.y = 0.047;
  waterCupGroup.add(waterCupRim);

  // Subtle ambient contact shadows cast by the raised seed & water cups onto the oiled-walnut tray floor
  const bowlFloorShadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: floorContactShadowTex,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const bowlFloorShadowGeo = trackGeo(new THREE.CircleGeometry(0.11, 18));
  for (const cupPos of [seedCupPos, waterCupPos]) {
    const bowlShadow = new THREE.Mesh(bowlFloorShadowGeo, bowlFloorShadowMat);
    bowlShadow.rotation.x = -Math.PI / 2;
    bowlShadow.position.set(cupPos.x, trayTopY - 0.0348, cupPos.z);
    bowlShadow.renderOrder = 1;
    root.add(bowlShadow);
  }

  const waterSurface = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(0.078, 22)),
    waterMat,
  );
  waterSurface.rotation.x = -Math.PI / 2;
  waterSurface.position.y = 0.036;
  waterCupGroup.add(waterSurface);

  const waterRippleMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xdff5ff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );
  const waterRipple = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(0.024, 0.036, 22)),
    waterRippleMat,
  );
  waterRipple.rotation.x = -Math.PI / 2;
  waterRipple.position.y = 0.039;
  waterRipple.visible = false;
  waterCupGroup.add(waterRipple);
  root.add(waterCupGroup);

  // =========================================================================
  // 4b. CARE FEEDBACK PARTICLES (FALLING SEEDS & FLOATING WARM CARE SPARKLES)
  // =========================================================================
  interface FallingSeedParticle {
    mesh: THREE.Mesh;
    offsetX: number;
    offsetZ: number;
    startY: number;
    delay: number;
    speed: number;
  }
  const fallingSeeds: FallingSeedParticle[] = [];
  const seedPelletGeo = trackGeo(new THREE.SphereGeometry(0.011, 7, 6));
  for (let i = 0; i < 14; i++) {
    const m = new THREE.Mesh(seedPelletGeo, seedMat);
    m.scale.set(0.8, 1.35, 0.8);
    m.visible = false;
    root.add(m);
    const ang = (i / 14) * Math.PI * 2 + i * 0.4;
    const rad = 0.01 + (i % 4) * 0.014;
    fallingSeeds.push({
      mesh: m,
      offsetX: Math.cos(ang) * rad,
      offsetZ: Math.sin(ang) * rad,
      startY: seedCupPos.y + 0.42 + (i % 3) * 0.06,
      delay: i * 0.045,
      speed: 0.72 + (i % 3) * 0.14,
    });
  }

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
  let feedFxTimer = 0;
  let sparkleFxTimer = 0;
  let rippleFxTimer = 0;

  (Object.keys(speciesMap) as WindowBirdSpeciesId[]).forEach((id) => {
    const parts = speciesMap[id];
    parts.group.visible = id === activeSpecies;
    birdAnchor.add(parts.group);
  });

  const applyCareBowlVisuals = () => {
    const clampedSeed = Math.max(0.25, Math.min(1, seedFillLevel));
    seedMound.scale.set(
      0.86 + clampedSeed * 0.16,
      0.22 + clampedSeed * 0.44,
      0.86 + clampedSeed * 0.16,
    );
    seedMound.position.y = 0.01 + clampedSeed * 0.022;

    const clampedWater = Math.max(0.25, Math.min(1, waterSparkle));
    waterMat.opacity = 0.72 + clampedWater * 0.22;
    waterSurface.position.y = 0.024 + clampedWater * 0.015;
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
  const seedCupHitProxy = makeZoneProxy(
    'WindowBirdSeedCupHitProxy',
    'seed-bowl',
    new THREE.SphereGeometry(0.115, 10, 8),
    root,
    seedCupPos.x,
    seedCupPos.y + 0.02,
    seedCupPos.z,
  );
  const waterCupHitProxy = makeZoneProxy(
    'WindowBirdWaterCupHitProxy',
    'water-bowl',
    new THREE.SphereGeometry(0.115, 10, 8),
    root,
    waterCupPos.x,
    waterCupPos.y + 0.02,
    waterCupPos.z,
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
  const cageZoneHitProxies: THREE.Mesh[] = [
    swingHitProxy,
    seedCupHitProxy,
    waterCupHitProxy,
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
  let singingIntensity = 0;
  let covered = Boolean(options.initialCovered);
  let coverProgress = covered ? 1 : 0;
  let ringClickPulse = 0;
  let furElapsedSec = 0;
  let smoothFacingYaw = 0.16;
  let doorSwingOffset = 0;
  let doorSwingVel = 0;

  const applyCoverVisuals = () => {
    const p = Math.max(0, Math.min(1, coverProgress));
    // Smoothly swing ajar bronze door flush shut ahead of the velvet cloth (+ live hinge nudge offset when uncovered)
    const doorCloseT = Math.min(1, p * 2.4);
    const smoothDoor = doorCloseT * doorCloseT * (3 - 2 * doorCloseT);
    doorPivot.rotation.y = (doorOpenAngle + doorSwingOffset * (1 - smoothDoor)) * (1 - smoothDoor);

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
    const active = speciesMap[activeSpecies];
    const vocalPulse = reducedMotion || covered || flight.isAirborne ? 0 : singingIntensity;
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
      skel.spineRoll * perchWeight + flight.flightBodyRoll,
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

    const combinedFluff = flight.isAirborne
      ? 0.04
      : Math.min(1, Math.max(pose.fluffAmount, skel.extraFluff));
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

    // 6) Expressive 6-plume arched cockatiel crest (sweeps sleekly back in flight, fans wide & perks alertly!)
    if (active.crestPivot) {
      const crestVal = flight.isAirborne
        ? -0.34
        : pose.crestRaise + skel.crestRaise;
      active.crestPivot.rotation.x = -crestVal * 0.56;
      const fanSpread = Math.max(-0.2, Math.min(0.42, crestVal * 0.34));
      for (let i = 0; i < active.crestFeathers.length; i++) {
        const norm = active.crestFeathers.length > 1
          ? i / (active.crestFeathers.length - 1) - 0.5
          : 0;
        active.crestFeathers[i].rotation.x = active.crestBasePitches[i] - norm * fanSpread;
      }
    }

    // 7) Articulated 3D fanned tail rudder (spreads wide during flight & braking flare!)
    active.tailPivot.rotation.set(
      active.tailRestRotX + pose.tailPitch * perchWeight + skel.tailPitch * perchWeight + flight.flightTailPitch,
      skel.tailYaw * perchWeight,
      0,
    );
    const tailSpreadMul = 1 + flight.tailSpread * 1.45;
    for (let i = 0; i < active.tailFeathers.length; i++) {
      active.tailFeathers[i].rotation.y = active.tailBaseYaws[i] * tailSpreadMul;
    }

    // 8) Seamless 3-bone sculpted flapping wings + alula flare + swing counter-balance flutter!
    const alulaFlare = Math.max(
      skel.alulaFlare,
      flight.wingUnfold * 0.62,
      flight.swingBalanceWingFlutter * 0.9,
    );
    applySculptedWingPose(
      active.leftWing,
      flight.wingUnfold,
      flight.wingFlapAngle,
      flight.wingSweep,
      flight.wingPronation,
      flight.wingElbowFold,
      flight.wingPrimaryFan,
      pose.wingSpread + skel.leftWingSpread + flight.swingBalanceWingFlutter,
      skel.leftWingExtend,
      alulaFlare,
    );
    applySculptedWingPose(
      active.rightWing,
      flight.wingUnfold,
      flight.wingFlapAngle,
      flight.wingSweep,
      flight.wingPronation,
      flight.wingElbowFold,
      flight.wingPrimaryFan,
      pose.wingSpread + skel.rightWingSpread + flight.swingBalanceWingFlutter,
      skel.rightWingExtend,
      alulaFlare,
    );

    // 9) Recessed anatomical eyes: live micro-saccades + nictitating blink + smiling lower-lid squint + alert open!
    const combinedBlink = flight.isAirborne ? 0 : Math.max(pose.blinkAmount, skel.extraBlink);
    const nictBlink = flight.isAirborne ? 0 : skel.nictitatingBlink;
    const happySquint = flight.isAirborne ? 0 : skel.happyEyeSquint;
    const alertOpen = flight.isAirborne ? 0.35 : skel.eyeAlertOpen;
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
        // Fly directly down to the antique bronze seed cup rim to peck fresh seeds!
        commandBirdFlightTo(flightState, 'seed-bowl', covered, reducedMotion);
      } else if (action === 'groom' && !covered) {
        triggerAvianInteractionExpression(skeletonAnim, 'drink-refresh', reducedMotion);
        // Fly directly down to the fresh water dish rim to dip beak and drink!
        commandBirdFlightTo(flightState, 'water-bowl', covered, reducedMotion);
      }
      if (!reducedMotion) {
        sparkleFxTimer = 1.85;
        if (action === 'feed') {
          feedFxTimer = 1.4;
        } else if (action === 'groom') {
          rippleFxTimer = 1.5;
        }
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

      if (zone === 'seed-bowl') {
        triggerWindowBirdCareReaction(idleState, 'feed');
        triggerAvianInteractionExpression(skeletonAnim, 'feed-excited', reducedMotion);
        commandBirdFlightTo(flightState, 'seed-bowl', covered, reducedMotion);
        if (!reducedMotion) {
          feedFxTimer = 1.4;
          sparkleFxTimer = Math.max(sparkleFxTimer, 1.5);
        }
        applyPose();
        return true;
      }

      if (zone === 'water-bowl') {
        triggerWindowBirdCareReaction(idleState, 'groom');
        triggerAvianInteractionExpression(skeletonAnim, 'drink-refresh', reducedMotion);
        commandBirdFlightTo(flightState, 'water-bowl', covered, reducedMotion);
        if (!reducedMotion) {
          rippleFxTimer = 1.5;
          sparkleFxTimer = Math.max(sparkleFxTimer, 1.5);
        }
        applyPose();
        return true;
      }

      if (zone === 'door') {
        triggerAvianInteractionExpression(skeletonAnim, 'zone-command', reducedMotion);
        // Gently nudge the ajar hinged bronze cage door with damped spring bounce!
        if (!reducedMotion) {
          doorSwingVel += 2.6;
        }
        applyCoverVisuals();
        return true;
      }
      return false;
    },
    getFlightPhase: () => flightState.phase,
    getCurrentPerchSpot: () => flightState.currentSpot,
    update: (dt: number) => {
      const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0;
      if (!reducedMotion && safeDt > 0) {
        furElapsedSec += safeDt;
        // Damped spring motion on the ajar bronze door when nudged
        if (Math.abs(doorSwingOffset) > 0.0005 || Math.abs(doorSwingVel) > 0.001) {
          const dAccel = -28 * doorSwingOffset - 5.2 * doorSwingVel;
          doorSwingVel += dAccel * safeDt;
          doorSwingOffset = Math.max(-0.55, Math.min(0.55, doorSwingOffset + doorSwingVel * safeDt));
          applyCoverVisuals();
        }
      }
      if (petMoteSpawnCooldown > 0) {
        petMoteSpawnCooldown = Math.max(0, petMoteSpawnCooldown - safeDt);
      }

      const pettingNow = directPetState.active || directPetState.bliss > 0.18;

      // Step 3D cage flight & hanging swing pendulum physics
      stepCageFlightState(flightState, safeDt, reducedMotion, covered, pettingNow);
      const liveFlightPose = evaluateCageFlightPose(flightState, reducedMotion, covered);

      // Shortest-angle smooth yaw steering across perch changes & curved 3D flight arcs
      let yawDelta = liveFlightPose.facingYaw - smoothFacingYaw;
      while (yawDelta > Math.PI) yawDelta -= Math.PI * 2;
      while (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
      smoothFacingYaw = reducedMotion
        ? liveFlightPose.facingYaw
        : smoothFacingYaw + yawDelta * (1 - Math.exp(-9.5 * safeDt));

      // Pause autonomous idle hop while stroked or actively flying between perches
      if (!directPetState.active && flightState.phase === 'perched') {
        stepWindowBirdIdleState(idleState, dt, reducedMotion, covered);
      }
      stepDirectPettingState(directPetState, dt, reducedMotion, covered);
      stepAvianSkeletonAnim(
        skeletonAnim,
        dt,
        reducedMotion,
        covered,
        pettingNow || flightState.phase !== 'perched',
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

      // Update falling golden seed pellets when feeding
      if (feedFxTimer > 0) {
        feedFxTimer = Math.max(0, feedFxTimer - safeDt);
        const elapsed = 1.4 - feedFxTimer;
        for (const p of fallingSeeds) {
          const localT = elapsed - p.delay;
          if (localT > 0 && localT < 0.65) {
            const u = localT / 0.65;
            p.mesh.visible = true;
            p.mesh.position.set(
              seedCupPos.x + p.offsetX * (1 - u * 0.35),
              p.startY - u * u * 0.42 * p.speed,
              seedCupPos.z + p.offsetZ * (1 - u * 0.35),
            );
            p.mesh.rotation.x += safeDt * 6;
          } else {
            p.mesh.visible = false;
          }
        }
      } else {
        for (const p of fallingSeeds) {
          p.mesh.visible = false;
        }
      }

      // Update expanding water ripple ring when refreshing water/grooming
      if (rippleFxTimer > 0) {
        rippleFxTimer = Math.max(0, rippleFxTimer - safeDt);
        const elapsed = 1.5 - rippleFxTimer;
        const cycle = (elapsed * 1.45) % 1;
        waterRipple.visible = true;
        const s = 0.45 + cycle * 1.65;
        waterRipple.scale.set(s, s, 1);
        waterRippleMat.opacity = (1 - cycle) * 0.72 * Math.min(1, rippleFxTimer * 2);
      } else {
        waterRipple.visible = false;
        waterRippleMat.opacity = 0;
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
