import * as THREE from 'three';
import {
  STICK_BUG_LEGS,
  evaluateStickBugPetPose,
  getStickBugPaletteForBonsai,
  getStickBugPetReactionMeta,
  pickRandomStickBugReaction,
  solveStickBugLegIK,
  type StickBugBonsaiSpecies,
  type StickBugCamouflagePalette,
  type StickBugLegSpec,
  type StickBugPetReactionKind,
  type Vec3,
} from './stickBugMath';

export interface StickBugRig {
  root: THREE.Group;
  hitProxy: THREE.Mesh;
  pet: (forcedReaction?: StickBugPetReactionKind) => StickBugPetReactionKind | null;
  triggerExcitement: () => void;
  setHovered: (hovered: boolean) => void;
  getActiveReaction: () => StickBugPetReactionKind | 'idle';
  getPetCount: () => number;
  setBonsaiSpecies: (species: StickBugBonsaiSpecies) => void;
  setVisible: (visible: boolean) => void;
  isVisible: () => boolean;
  update: (dt: number, elapsedSec: number) => void;
  dispose: () => void;
}

interface LegMeshes {
  spec: StickBugLegSpec;
  coxa: THREE.Mesh;
  femur: THREE.Mesh;
  knee: THREE.Mesh;
  tibia: THREE.Mesh;
  tarsus: THREE.Mesh;
  clawPad: THREE.Mesh;
}

const _up = new THREE.Vector3(0, 1, 0);
const _pA = new THREE.Vector3();
const _pB = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _hipLocalVec = new THREE.Vector3();

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

function orientSegment(
  mesh: THREE.Mesh,
  start: Vec3,
  end: Vec3,
  radius: number,
): void {
  _pA.set(start.x, start.y, start.z);
  _pB.set(end.x, end.y, end.z);
  _dir.subVectors(_pB, _pA);
  const len = Math.max(0.002, _dir.length());
  _mid.addVectors(_pA, _pB).multiplyScalar(0.5);
  _dir.divideScalar(len);
  _quat.setFromUnitVectors(_up, _dir);

  mesh.position.copy(_mid);
  mesh.quaternion.copy(_quat);
  mesh.scale.set(radius, len, radius);
}

/**
 * Generates an organic chitin cuticle color map + linear bump map customized to the
 * active bonsai species' natural camouflage palette (subtle longitudinal bark ridges,
 * dorsal lighter keel stripe, delicate intersegmental shading, and micro-mottling).
 */
function createChitinTextures(palette: StickBugCamouflagePalette): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 128;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  const grad = cctx.createLinearGradient(0, 0, size, 0);
  grad.addColorStop(0.0, palette.jointHex);
  grad.addColorStop(0.24, palette.bodyHex);
  grad.addColorStop(0.5, palette.dorsalHex);
  grad.addColorStop(0.76, palette.bodyHex);
  grad.addColorStop(1.0, palette.jointHex);
  cctx.fillStyle = grad;
  cctx.fillRect(0, 0, size, size);

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  const rand = seededRand(71823 + palette.species.length * 97);

  for (let i = 0; i < 42; i++) {
    const x = rand() * size;
    const w = 0.8 + rand() * 1.9;
    cctx.fillStyle = rand() > 0.45 ? 'rgba(255,250,235,0.09)' : 'rgba(18,14,10,0.14)';
    cctx.fillRect(x, 0, w, size);

    const bTone = rand() > 0.5 ? 156 : 102;
    bctx.fillStyle = `rgb(${bTone},${bTone},${bTone})`;
    bctx.fillRect(x, 0, w, size);
  }

  for (let band = 0; band < 4; band++) {
    const y = (band / 4) * size;
    cctx.fillStyle = 'rgba(18,12,8,0.16)';
    cctx.fillRect(0, y, size, 3);
    cctx.fillStyle = 'rgba(255,248,232,0.07)';
    cctx.fillRect(0, y + 3, size, 2);

    bctx.fillStyle = '#5c5c5c';
    bctx.fillRect(0, y, size, 3);
    bctx.fillStyle = '#a0a0a0';
    bctx.fillRect(0, y + 3, size, 2);
  }

  for (let i = 0; i < 190; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.6 + rand() * 2.1;
    cctx.fillStyle = rand() > 0.5 ? 'rgba(245,238,220,0.11)' : 'rgba(24,18,12,0.13)';
    cctx.beginPath();
    cctx.arc(x, y, r, 0, Math.PI * 2);
    cctx.fill();

    const bVal = rand() > 0.5 ? 168 : 96;
    bctx.fillStyle = `rgba(${bVal},${bVal},${bVal},0.45)`;
    bctx.beginPath();
    bctx.arc(x, y, r, 0, Math.PI * 2);
    bctx.fill();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  return { map, bumpMap };
}

function createTaperedFemurGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.01, -0.5),
    new THREE.Vector2(0.86, -0.46),
    new THREE.Vector2(1.18, -0.22),
    new THREE.Vector2(1.06, 0.08),
    new THREE.Vector2(0.84, 0.34),
    new THREE.Vector2(0.68, 0.48),
    new THREE.Vector2(0.01, 0.5),
  ];
  const geo = new THREE.LatheGeometry(pts, 10);
  geo.computeVertexNormals();
  return geo;
}

function createTaperedTibiaGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.01, -0.5),
    new THREE.Vector2(0.96, -0.47),
    new THREE.Vector2(0.86, -0.1),
    new THREE.Vector2(0.72, 0.28),
    new THREE.Vector2(0.58, 0.47),
    new THREE.Vector2(0.01, 0.5),
  ];
  const geo = new THREE.LatheGeometry(pts, 8);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Realistic procedural 3D phasmid (stick insect) rig perched on a bonsai apex twig.
 * Features segmented pro/meso/metathorax, 6-segment tapered abdomen with cerci,
 * prognathous head with compound eyes and curved whip antennae, organic chitin texture
 * camouflaged to match the active bonsai species, and real 2-bone analytical IK across all 6 legs.
 */
export function createStickBugRig(options: {
  castShadow: boolean;
  initialSpecies?: StickBugBonsaiSpecies;
}): StickBugRig {
  const { castShadow, initialSpecies = 'bonsai-pine' } = options;
  const root = new THREE.Group();
  root.name = 'DancingStickBugRig';

  const disposables: Array<{ dispose: () => void }> = [];
  const paletteTextureCache = new Map<
    StickBugBonsaiSpecies,
    { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture }
  >();

  const getTexturesForSpecies = (species: StickBugBonsaiSpecies) => {
    const cached = paletteTextureCache.get(species);
    if (cached) return cached;
    const palette = getStickBugPaletteForBonsai(species);
    const created = createChitinTextures(palette);
    paletteTextureCache.set(species, created);
    disposables.push(created.map, created.bumpMap);
    return created;
  };

  const initialPalette = getStickBugPaletteForBonsai(initialSpecies);
  const initialTex = getTexturesForSpecies(initialSpecies);

  const bugBodyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: initialTex.map,
    bumpMap: initialTex.bumpMap,
    bumpScale: 0.0022,
    emissive: new THREE.Color(initialPalette.emissiveHex),
    emissiveIntensity: 0.16,
    roughness: 0.52,
    metalness: 0.04,
  });
  const bugLegMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(initialPalette.limbHex),
    bumpMap: initialTex.bumpMap,
    bumpScale: 0.0014,
    emissive: new THREE.Color(initialPalette.emissiveHex),
    emissiveIntensity: 0.14,
    roughness: 0.56,
    metalness: 0.03,
  });
  const bugJointMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(initialPalette.jointHex),
    emissive: new THREE.Color(initialPalette.emissiveHex),
    emissiveIntensity: 0.1,
    roughness: 0.34,
    metalness: 0.07,
  });
  const bugDorsalMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(initialPalette.dorsalHex),
    emissive: new THREE.Color(initialPalette.emissiveHex),
    emissiveIntensity: 0.12,
    roughness: 0.48,
    metalness: 0.04,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(initialPalette.eyeHex),
    roughness: 0.14,
    metalness: 0.2,
  });
  const twigMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(initialPalette.twigHex),
    bumpMap: initialTex.bumpMap,
    bumpScale: 0.003,
    roughness: 0.88,
    metalness: 0.02,
  });
  const hitMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });
  disposables.push(
    bugBodyMat,
    bugLegMat,
    bugJointMat,
    bugDorsalMat,
    eyeMat,
    twigMat,
    hitMat,
  );

  // Horizontal bonsai apex perch branch supporting all 6 planted feet at y = 0
  const twigCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, -0.014, -0.108),
    new THREE.Vector3(0.002, -0.006, -0.052),
    new THREE.Vector3(-0.001, -0.005, 0.038),
    new THREE.Vector3(0.001, -0.007, 0.148),
  ]);
  const twigGeo = new THREE.TubeGeometry(twigCurve, 20, 0.0068, 8, false);
  disposables.push(twigGeo);
  const twigMesh = new THREE.Mesh(twigGeo, twigMat);
  twigMesh.castShadow = castShadow;
  twigMesh.receiveShadow = true;
  root.add(twigMesh);

  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.004, -0.135, -0.015),
    new THREE.Vector3(-0.002, -0.072, -0.028),
    new THREE.Vector3(0.0, -0.008, -0.02),
  ]);
  const stemGeo = new THREE.TubeGeometry(stemCurve, 10, 0.0082, 7, false);
  disposables.push(stemGeo);
  const stemConnector = new THREE.Mesh(stemGeo, twigMat);
  stemConnector.castShadow = castShadow;
  root.add(stemConnector);

  const braceCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.002, -0.078, -0.024),
    new THREE.Vector3(0.0, -0.044, 0.02),
    new THREE.Vector3(0.0, -0.007, 0.055),
  ]);
  const braceGeo = new THREE.TubeGeometry(braceCurve, 8, 0.0052, 6, false);
  disposables.push(braceGeo);
  const braceMesh = new THREE.Mesh(braceGeo, twigMat);
  braceMesh.castShadow = castShadow;
  root.add(braceMesh);

  const budGeo = new THREE.SphereGeometry(0.0038, 6, 5);
  disposables.push(budGeo);
  for (const [bx, by, bz] of [
    [0.005, -0.004, -0.088],
    [-0.005, -0.003, 0.086],
    [0.004, -0.005, 0.134],
  ] as const) {
    const bud = new THREE.Mesh(budGeo, twigMat);
    bud.position.set(bx, by, bz);
    bud.scale.set(0.85, 0.75, 1.3);
    root.add(bud);
  }

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const unitSphere = new THREE.SphereGeometry(1, 10, 8);
  const femurGeo = createTaperedFemurGeometry();
  const tibiaGeo = createTaperedTibiaGeometry();
  const ringGeo = new THREE.TorusGeometry(1, 0.17, 6, 12);
  disposables.push(unitSphere, femurGeo, tibiaGeo, ringGeo);

  // 1. Segmented Tapered Abdomen (6 overlapping abdominal tergites tapering toward -Z)
  const abdomenSegments = [
    { z: -0.008, y: -0.001, rFront: 0.0078, rRear: 0.0082, len: 0.015 },
    { z: -0.022, y: -0.0022, rFront: 0.0082, rRear: 0.0078, len: 0.015 },
    { z: -0.036, y: -0.0036, rFront: 0.0078, rRear: 0.0072, len: 0.0145 },
    { z: -0.049, y: -0.0048, rFront: 0.0072, rRear: 0.0063, len: 0.014 },
    { z: -0.061, y: -0.0058, rFront: 0.0063, rRear: 0.0052, len: 0.013 },
    { z: -0.072, y: -0.0065, rFront: 0.0052, rRear: 0.0036, len: 0.012 },
  ];
  for (let i = 0; i < abdomenSegments.length; i++) {
    const seg = abdomenSegments[i];
    const segGeo = new THREE.CylinderGeometry(seg.rFront, seg.rRear, seg.len, 10);
    segGeo.rotateX(Math.PI / 2);
    disposables.push(segGeo);
    const segMesh = new THREE.Mesh(segGeo, bugBodyMat);
    segMesh.position.set(0, seg.y, seg.z);
    segMesh.rotation.x = 0.08;
    segMesh.castShadow = castShadow;
    bodyGroup.add(segMesh);

    const ring = new THREE.Mesh(ringGeo, bugJointMat);
    ring.position.set(0, seg.y - 0.0004, seg.z - seg.len * 0.48);
    ring.scale.set(seg.rRear * 1.03, seg.rRear * 0.96, seg.rRear * 0.85);
    bodyGroup.add(ring);

    if (i % 2 === 1) {
      const ridge = new THREE.Mesh(unitSphere, bugDorsalMat);
      ridge.position.set(0, seg.y + seg.rFront * 0.82, seg.z);
      ridge.scale.set(0.0022, 0.0018, 0.0055);
      bodyGroup.add(ridge);
    }
  }

  // Paired delicate tail cerci filaments at abdomen tip (-Z)
  const cercusGeo = new THREE.ConeGeometry(0.0016, 0.013, 6);
  cercusGeo.rotateX(-Math.PI / 2);
  disposables.push(cercusGeo);
  for (const side of [-1, 1]) {
    const cercus = new THREE.Mesh(cercusGeo, bugJointMat);
    cercus.position.set(side * 0.0026, -0.0068, -0.082);
    cercus.rotation.set(0.14, side * 0.24, 0);
    bodyGroup.add(cercus);
  }

  // 2. Metathorax, Elongated Mesothorax & Prothorax Collar sloping upward toward head (+Z)
  const thoraxSegments = [
    { z: 0.005, y: 0.0028, rFront: 0.0074, rRear: 0.0082, len: 0.022, pitch: -0.22 },
    { z: 0.027, y: 0.0084, rFront: 0.0064, rRear: 0.0075, len: 0.027, pitch: -0.26 },
    { z: 0.045, y: 0.0138, rFront: 0.0058, rRear: 0.0065, len: 0.013, pitch: -0.2 },
  ];
  for (const seg of thoraxSegments) {
    const segGeo = new THREE.CylinderGeometry(seg.rFront, seg.rRear, seg.len, 10);
    segGeo.rotateX(Math.PI / 2);
    disposables.push(segGeo);
    const mesh = new THREE.Mesh(segGeo, bugBodyMat);
    mesh.position.set(0, seg.y, seg.z);
    mesh.rotation.x = seg.pitch;
    mesh.castShadow = castShadow;
    bodyGroup.add(mesh);

    const collar = new THREE.Mesh(ringGeo, bugJointMat);
    collar.position.set(0, seg.y + 0.001, seg.z + seg.len * 0.45);
    collar.scale.set(seg.rFront * 1.05, seg.rFront * 0.98, seg.rFront * 0.85);
    bodyGroup.add(collar);
  }

  const keelGeo = new THREE.CylinderGeometry(0.0016, 0.0022, 0.044, 6);
  keelGeo.rotateX(Math.PI / 2);
  disposables.push(keelGeo);
  const keel = new THREE.Mesh(keelGeo, bugDorsalMat);
  keel.position.set(0, 0.0124, 0.022);
  keel.rotation.x = -0.25;
  bodyGroup.add(keel);

  // 3. Detailed Prognathous Head Capsule, Mouthparts, Compound Eyes & Curved Whip Antennae
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.0172, 0.0565);
  headGroup.rotation.x = -0.1;
  bodyGroup.add(headGroup);

  const headCapsule = new THREE.Mesh(unitSphere, bugBodyMat);
  headCapsule.scale.set(0.0074, 0.0064, 0.0118);
  headCapsule.castShadow = castShadow;
  headGroup.add(headCapsule);

  const vertexCrest = new THREE.Mesh(unitSphere, bugDorsalMat);
  vertexCrest.position.set(0, 0.0038, -0.001);
  vertexCrest.scale.set(0.0046, 0.0032, 0.0072);
  headGroup.add(vertexCrest);

  const mandible = new THREE.Mesh(unitSphere, bugJointMat);
  mandible.position.set(0, -0.0036, 0.0094);
  mandible.scale.set(0.0042, 0.003, 0.0045);
  headGroup.add(mandible);

  for (const side of [-1, 1]) {
    const eyeSocket = new THREE.Mesh(unitSphere, bugJointMat);
    eyeSocket.position.set(side * 0.0056, 0.0018, 0.0036);
    eyeSocket.scale.set(0.0029, 0.0031, 0.0032);
    headGroup.add(eyeSocket);

    const eye = new THREE.Mesh(unitSphere, eyeMat);
    eye.position.set(side * 0.0063, 0.002, 0.0044);
    eye.scale.set(0.0025, 0.0027, 0.0028);
    headGroup.add(eye);
  }

  const antennaPivots: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.0032, 0.0032, 0.0082);

    const scape = new THREE.Mesh(unitSphere, bugJointMat);
    scape.scale.set(0.002, 0.002, 0.0035);
    scape.position.set(0, 0.0005, 0.002);
    pivot.add(scape);

    const antCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.0005, 0.002),
      new THREE.Vector3(side * 0.0055, 0.0085, 0.015),
      new THREE.Vector3(side * 0.0115, 0.013, 0.032),
      new THREE.Vector3(side * 0.016, 0.0115, 0.048),
    ]);
    const antGeo = new THREE.TubeGeometry(antCurve, 12, 0.0011, 5, false);
    disposables.push(antGeo);
    const antMesh = new THREE.Mesh(antGeo, bugLegMat);
    pivot.add(antMesh);

    headGroup.add(pivot);
    antennaPivots.push(pivot);
  }

  // 4. Six Articulated 2-Bone IK Legs
  const legsGroup = new THREE.Group();
  root.add(legsGroup);

  const tarsusGeo = new THREE.CylinderGeometry(0.0018, 0.0024, 0.012, 6);
  tarsusGeo.rotateX(Math.PI / 2);
  disposables.push(tarsusGeo);

  const legMeshes: LegMeshes[] = STICK_BUG_LEGS.map((spec) => {
    const coxa = new THREE.Mesh(unitSphere, bugJointMat);
    coxa.scale.set(0.0046, 0.004, 0.0046);
    legsGroup.add(coxa);

    const femur = new THREE.Mesh(femurGeo, bugLegMat);
    femur.castShadow = castShadow;
    legsGroup.add(femur);

    const knee = new THREE.Mesh(unitSphere, bugJointMat);
    knee.scale.set(0.004, 0.0042, 0.0042);
    legsGroup.add(knee);

    const tibia = new THREE.Mesh(tibiaGeo, bugLegMat);
    tibia.castShadow = castShadow;
    legsGroup.add(tibia);

    const tarsus = new THREE.Mesh(tarsusGeo, bugJointMat);
    const forwardSign = spec.footAnchor.z >= 0 ? 1 : -1;
    tarsus.position.set(
      spec.footAnchor.x * 0.88,
      spec.footAnchor.y + 0.0012,
      spec.footAnchor.z + forwardSign * 0.0038,
    );
    tarsus.rotation.set(0.12 * forwardSign, spec.footAnchor.x > 0 ? -0.35 : 0.35, 0);
    legsGroup.add(tarsus);

    const clawPad = new THREE.Mesh(unitSphere, bugJointMat);
    clawPad.position.set(
      spec.footAnchor.x * 0.78,
      spec.footAnchor.y + 0.0004,
      spec.footAnchor.z + forwardSign * 0.0085,
    );
    clawPad.scale.set(0.0028, 0.0018, 0.0036);
    legsGroup.add(clawPad);

    return { spec, coxa, femur, knee, tibia, tarsus, clawPad };
  });

  // Generous invisible tap/click proxy around the stick bug & apex twig so mobile taps and desktop clicks never miss
  const proxyGeo = new THREE.BoxGeometry(0.32, 0.34, 0.44);
  disposables.push(proxyGeo);
  const hitProxy = new THREE.Mesh(proxyGeo, hitMat);
  hitProxy.position.set(0, 0.075, 0.025);
  hitProxy.userData.isStickBug = true;
  root.add(hitProxy);

  // Subtle 3D floating warm motes rising gently from the stick bug's back when petted (zero per-frame GC)
  interface PetMoteRuntime {
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    age: number;
    life: number;
    startX: number;
    startY: number;
    startZ: number;
    velX: number;
    velY: number;
    velZ: number;
    phase: number;
    baseScale: number;
  }

  const moteGeo = new THREE.OctahedronGeometry(0.0074, 0);
  disposables.push(moteGeo);
  const petMotes: PetMoteRuntime[] = [];
  for (let i = 0; i < 7; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xf4d98c,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    disposables.push(mat);
    const mesh = new THREE.Mesh(moteGeo, mat);
    mesh.visible = false;
    root.add(mesh);
    petMotes.push({
      mesh,
      mat,
      age: 99,
      life: 1,
      startX: 0,
      startY: 0.09,
      startZ: 0,
      velX: 0,
      velY: 0.06,
      velZ: 0,
      phase: i * 1.15,
      baseScale: 0.72 + (i % 3) * 0.24,
    });
  }

  let activeReaction: StickBugPetReactionKind | null = null;
  let lastReaction: StickBugPetReactionKind | null = null;
  let reactionElapsed = 0;
  let reactionDuration = 0;
  let strokePulse = 0;
  let hovered = false;
  let petCount = 0;
  let visibleState = true;
  let currentSpecies: StickBugBonsaiSpecies = initialSpecies;

  const spawnPetMotes = (reaction: StickBugPetReactionKind) => {
    const meta = getStickBugPetReactionMeta(reaction);
    const count = reaction === 'freeze' ? 4 : 7;
    for (let i = 0; i < petMotes.length; i++) {
      const mote = petMotes[i];
      if (i >= count) {
        mote.age = mote.life + 1;
        mote.mesh.visible = false;
        continue;
      }
      const spread = (i - (count - 1) * 0.5) / Math.max(1, count - 1);
      mote.age = -i * 0.045;
      mote.life = reaction === 'freeze' ? 0.75 : 1.08 + (i % 3) * 0.16;
      mote.startX = (i % 2 === 0 ? 1 : -1) * (0.008 + (i % 3) * 0.006);
      mote.startY = 0.092 + (i % 2) * 0.01;
      mote.startZ = spread * 0.088 + 0.01;
      mote.velX = (i % 2 === 0 ? 1 : -1) * 0.014;
      mote.velY = reaction === 'freeze' ? 0.036 : 0.068 + (i % 3) * 0.014;
      mote.velZ = spread * 0.034;
      mote.mat.color.set(meta.moteColorHex);
      mote.mat.opacity = 0;
      mote.mesh.visible = false;
    }
  };

  const setBonsaiSpecies = (species: StickBugBonsaiSpecies) => {
    if (species === currentSpecies) return;
    currentSpecies = species;
    const palette = getStickBugPaletteForBonsai(species);
    const tex = getTexturesForSpecies(species);

    bugBodyMat.map = tex.map;
    bugBodyMat.bumpMap = tex.bumpMap;
    bugBodyMat.emissive.set(palette.emissiveHex);
    bugBodyMat.needsUpdate = true;

    bugLegMat.color.set(palette.limbHex);
    bugLegMat.bumpMap = tex.bumpMap;
    bugLegMat.emissive.set(palette.emissiveHex);

    bugJointMat.color.set(palette.jointHex);
    bugJointMat.emissive.set(palette.emissiveHex);

    bugDorsalMat.color.set(palette.dorsalHex);
    bugDorsalMat.emissive.set(palette.emissiveHex);

    eyeMat.color.set(palette.eyeHex);
    twigMat.color.set(palette.twigHex);
  };

  const setVisible = (visible: boolean) => {
    visibleState = visible;
    root.visible = visible;
    hitProxy.visible = visible;
    if (!visible) {
      hovered = false;
      activeReaction = null;
      strokePulse = 0;
      for (const mote of petMotes) {
        mote.age = mote.life + 1;
        mote.mesh.visible = false;
      }
    }
  };

  const isVisible = () => visibleState;

  const setHovered = (nextHovered: boolean) => {
    hovered = visibleState && nextHovered;
  };

  const pet = (forcedReaction?: StickBugPetReactionKind): StickBugPetReactionKind | null => {
    if (!visibleState) return null;
    const chosen = forcedReaction ?? pickRandomStickBugReaction(lastReaction);
    const meta = getStickBugPetReactionMeta(chosen);
    activeReaction = chosen;
    lastReaction = chosen;
    reactionElapsed = 0;
    reactionDuration = meta.durationSec;
    strokePulse = 1.0;
    petCount += 1;
    spawnPetMotes(chosen);
    return chosen;
  };

  const triggerExcitement = () => {
    pet('happy-wiggle');
  };

  const getActiveReaction = (): StickBugPetReactionKind | 'idle' => activeReaction ?? 'idle';

  const getPetCount = () => petCount;

  const update = (dt: number, elapsedSec: number) => {
    if (!visibleState) return;

    const safeDt = Math.min(dt, 0.05);
    if (strokePulse > 0) {
      strokePulse = Math.max(0, strokePulse - safeDt * 3.1);
    }
    if (activeReaction) {
      reactionElapsed += safeDt;
      if (reactionElapsed >= reactionDuration) {
        activeReaction = null;
        reactionElapsed = 0;
        reactionDuration = 0;
      }
    }

    const pose = evaluateStickBugPetPose(elapsedSec, {
      activeReaction,
      reactionElapsed,
      reactionDuration,
      strokePulse,
      hovered,
    });

    bodyGroup.position.set(pose.bodyOffset.x, pose.bodyOffset.y, pose.bodyOffset.z);
    bodyGroup.rotation.set(pose.bodyPitch - 0.16, pose.bodyYaw, pose.bodyRoll);
    bodyGroup.updateMatrix();

    // Articulated head rotation (smooth curious turn toward viewer, nod, or freeze alignment)
    headGroup.rotation.set(-0.1 + pose.headPitch, pose.headYaw, pose.headRoll);

    antennaPivots[0].rotation.x = pose.antennaLeftX;
    antennaPivots[0].rotation.y = pose.antennaLeftY;
    antennaPivots[1].rotation.x = pose.antennaRightX;
    antennaPivots[1].rotation.y = pose.antennaRightY;

    for (const leg of legMeshes) {
      _hipLocalVec.set(leg.spec.hipLocal.x, leg.spec.hipLocal.y, leg.spec.hipLocal.z);
      _hipLocalVec.applyMatrix4(bodyGroup.matrix);

      const hip: Vec3 = {
        x: _hipLocalVec.x,
        y: _hipLocalVec.y,
        z: _hipLocalVec.z,
      };
      const ik = solveStickBugLegIK(
        hip,
        leg.spec.footAnchor,
        leg.spec.femurLen,
        leg.spec.tibiaLen,
        leg.spec.kneePole,
      );

      leg.coxa.position.set(ik.hip.x, ik.hip.y, ik.hip.z);
      const isFront = leg.spec.id === 'front-left' || leg.spec.id === 'front-right';
      orientSegment(leg.femur, ik.hip, ik.knee, isFront ? 0.0042 : 0.0038);
      orientSegment(leg.tibia, ik.knee, ik.foot, isFront ? 0.0031 : 0.0028);
      leg.knee.position.set(ik.knee.x, ik.knee.y, ik.knee.z);
    }

    // Animate 3D floating pet motes rising smoothly above the stick bug's back
    for (const mote of petMotes) {
      if (mote.age > mote.life) continue;
      mote.age += safeDt;
      if (mote.age < 0) {
        mote.mesh.visible = false;
        continue;
      }
      const t = mote.age / mote.life;
      if (t >= 1) {
        mote.mesh.visible = false;
        continue;
      }
      mote.mesh.visible = true;
      const sway = Math.sin(elapsedSec * 5.2 + mote.phase) * 0.008 * t;
      mote.mesh.position.set(
        mote.startX + mote.velX * mote.age + sway,
        mote.startY + mote.velY * mote.age,
        mote.startZ + mote.velZ * mote.age,
      );
      mote.mesh.rotation.y = elapsedSec * 2.4 + mote.phase;
      mote.mesh.rotation.z = elapsedSec * 1.8;
      const fade = Math.sin(t * Math.PI);
      mote.mat.opacity = 0.85 * fade;
      const s = mote.baseScale * (0.65 + fade * 0.6);
      mote.mesh.scale.setScalar(s);
    }
  };

  update(0, 0.12);

  const dispose = () => {
    for (const d of disposables) {
      d.dispose();
    }
  };

  return {
    root,
    hitProxy,
    pet,
    triggerExcitement,
    setHovered,
    getActiveReaction,
    getPetCount,
    setBonsaiSpecies,
    setVisible,
    isVisible,
    update,
    dispose,
  };
}
