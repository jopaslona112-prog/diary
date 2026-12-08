import * as THREE from 'three';
import {
  DESK_GARDEN_SLOTS,
  createDefaultDeskGardenState,
  getPotGlazeSpec,
  isBonsaiSpecies,
  type DeskGardenSlotState,
  type DeskGardenState,
  type GardenSlotIndex,
  type PlantSpeciesId,
} from './deskGardenMath';
import {
  createCurvedLeafGeometry,
  createFlutedCactusGeometry,
  createLeafVeinTexture,
  createPetalVeinTexture,
  createSculptedPetalGeometry,
  createSucculentLeafGeometry,
} from './botanicalGeometry';
import { createContactShadowTexture } from './proceduralTextures';
import { createStickBugRig, type StickBugRig } from './stickBugRig';
import type { StickBugPetReactionKind } from './stickBugMath';

export interface DeskGardenRig {
  root: THREE.Group;
  hitProxies: THREE.Mesh[];
  stickBugHitProxy: THREE.Mesh;
  isStickBugActive: () => boolean;
  petStickBug: (forcedReaction?: StickBugPetReactionKind) => StickBugPetReactionKind | null;
  setStickBugHovered: (hovered: boolean) => void;
  getStickBugPetCount: () => number;
  getStickBugReaction: () => StickBugPetReactionKind | 'idle';
  triggerStickBugDance: () => void;
  applyState: (state: DeskGardenState, animateSlotIndex?: GardenSlotIndex | null) => void;
  setSelectedSlot: (slotIndex: GardenSlotIndex | null) => void;
  update: (dt: number, elapsedSec: number) => void;
  dispose: () => void;
}

interface SlotRuntime {
  index: GardenSlotIndex;
  root: THREE.Group;
  vesselAnchor: THREE.Group;
  plantAnchor: THREE.Group;
  swayGroup: THREE.Group;
  hitProxy: THREE.Mesh;
  selectionRing: THREE.Mesh;
  selectionRingMat: THREE.MeshBasicMaterial;
  currentSignature: string;
  bouncePhase: number;
  selectionAlpha: number;
  disposables: Array<{ dispose: () => void }>;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

function createPotteryTexture(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  cctx.fillStyle = '#f2efe9';
  cctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  const rand = seededRand(41901);

  // Subtle wheel-thrown horizontal pottery striations
  for (let y = 0; y < size; y += 2) {
    const wave = Math.sin((y / size) * Math.PI * 22) * 5 + (rand() - 0.5) * 6;
    const tone = Math.max(210, Math.min(252, Math.round(238 + wave)));
    cctx.fillStyle = `rgb(${tone},${tone - 2},${tone - 5})`;
    cctx.fillRect(0, y, size, 2);

    const bTone = Math.max(96, Math.min(168, Math.round(128 + wave * 2.2)));
    bctx.fillStyle = `rgb(${bTone},${bTone},${bTone})`;
    bctx.fillRect(0, y, size, 2);
  }

  // Fine mineral ceramic speckle
  for (let i = 0; i < 650; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.6 + rand() * 1.4;
    const dark = rand() > 0.35;
    cctx.fillStyle = dark ? 'rgba(92,76,64,0.08)' : 'rgba(255,252,245,0.12)';
    cctx.beginPath();
    cctx.arc(x, y, r, 0, Math.PI * 2);
    cctx.fill();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = Math.min(8, maxAnisotropy);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = Math.min(8, maxAnisotropy);

  return { map, bumpMap };
}

function createSoilTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(81234);

  ctx.fillStyle = '#362317';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1 + rand() * 3.4;
    const pick = rand();
    if (pick < 0.45) {
      ctx.fillStyle = 'rgba(34,20,12,0.52)';
    } else if (pick < 0.88) {
      ctx.fillStyle = 'rgba(76,52,34,0.42)';
    } else if (pick < 0.96) {
      ctx.fillStyle = 'rgba(112,84,56,0.38)';
    } else {
      // Tiny pale perlite mineral fleck
      ctx.fillStyle = 'rgba(214,204,186,0.44)';
    }
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

function createMossTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(92817);

  ctx.fillStyle = '#355f2c';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1900; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1.2 + rand() * 3.8;
    const pick = rand();
    if (pick < 0.35) {
      ctx.fillStyle = 'rgba(36,72,28,0.52)';
    } else if (pick < 0.75) {
      ctx.fillStyle = 'rgba(84,132,52,0.45)';
    } else {
      ctx.fillStyle = 'rgba(130,168,68,0.34)';
    }
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

function createBarkTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(55211);

  ctx.fillStyle = '#4e3829';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 140; i++) {
    const x = rand() * size;
    const w = 1.5 + rand() * 4;
    ctx.fillStyle = rand() > 0.45 ? 'rgba(34,22,15,0.46)' : 'rgba(104,80,62,0.34)';
    ctx.fillRect(x, 0, w, size);
  }
  for (let i = 0; i < 240; i++) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.fillStyle = rand() > 0.72 ? 'rgba(128,138,96,0.22)' : 'rgba(26,16,10,0.28)';
    ctx.fillRect(x, y, 2 + rand() * 5, 1 + rand() * 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

function createBonsaiFoliageTexture(maxAnisotropy: number): {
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

  const rand = seededRand(77421);
  cctx.fillStyle = '#dcdcdc';
  cctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#707070';
  bctx.fillRect(0, 0, size, size);

  // Fine dappled needle / micro-leaf botanical stipple
  for (let i = 0; i < 950; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 1.6 + rand() * 3.4;
    const ry = 0.9 + rand() * 2.1;
    const angle = rand() * Math.PI;
    const bright = rand();

    cctx.save();
    cctx.translate(x, y);
    cctx.rotate(angle);
    cctx.fillStyle =
      bright > 0.62
        ? 'rgba(255,255,255,0.42)'
        : bright > 0.28
          ? 'rgba(205,205,205,0.34)'
          : 'rgba(118,118,118,0.38)';
    cctx.beginPath();
    cctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    cctx.fill();
    cctx.restore();

    bctx.save();
    bctx.translate(x, y);
    bctx.rotate(angle);
    const bVal = bright > 0.5 ? 215 : 58;
    bctx.fillStyle = `rgba(${bVal},${bVal},${bVal},0.48)`;
    bctx.beginPath();
    bctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    bctx.fill();
    bctx.restore();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.anisotropy = Math.min(8, maxAnisotropy);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);
  bumpMap.anisotropy = Math.min(8, maxAnisotropy);

  return { map, bumpMap };
}

/**
 * Builds a tapered organic TubeGeometry along a 3D curve so bonsai trunks and branches
 * swell naturally at their base and taper gracefully toward their tips.
 */
function createTaperedTubeGeometry(
  curve: THREE.CatmullRomCurve3,
  tubularSegments: number,
  radiusStart: number,
  radiusEnd: number,
  radialSegments: number,
): THREE.BufferGeometry {
  const geo = new THREE.TubeGeometry(curve, tubularSegments, 1.0, radialSegments, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const ringVerts = radialSegments + 1;
  const center = new THREE.Vector3();
  const v = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, center);
    // Subtle organic bark fluting & root flare near t=0
    const rootFlare = t < 0.18 ? Math.pow(1 - t / 0.18, 2) * radiusStart * 0.36 : 0;
    const r = THREE.MathUtils.lerp(radiusStart, radiusEnd, Math.pow(t, 0.85)) + rootFlare;
    for (let j = 0; j < ringVerts; j++) {
      const idx = i * ringVerts + j;
      v.fromBufferAttribute(pos, idx).sub(center);
      const flute = 1 + Math.sin((j / radialSegments) * Math.PI * 6 + t * 5) * 0.055;
      v.multiplyScalar(r * flute).add(center);
      pos.setXYZ(idx, v.x, v.y, v.z);
    }
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function buildStandardFlowerPot(
  glazeHex: string,
  rimHex: string,
  roughness: number,
  potteryMap: THREE.CanvasTexture,
  potteryBump: THREE.CanvasTexture,
  soilMap: THREE.CanvasTexture,
  castShadow: boolean,
  disposables: Array<{ dispose: () => void }>,
): { group: THREE.Group; soilY: number } {
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(glazeHex),
    map: potteryMap,
    bumpMap: potteryBump,
    bumpScale: 0.005,
    roughness,
    metalness: 0.04,
    envMapIntensity: roughness < 0.4 ? 0.65 : 0.28,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(rimHex),
    map: potteryMap,
    bumpMap: potteryBump,
    bumpScale: 0.004,
    roughness: Math.max(0.22, roughness - 0.05),
    metalness: 0.05,
    envMapIntensity: roughness < 0.4 ? 0.72 : 0.3,
  });
  const soilMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: soilMap,
    roughness: 0.96,
    metalness: 0.0,
  });
  disposables.push(bodyMat, rimMat, soilMat);

  // Ceramic drainage saucer resting cleanly at y = 0
  const saucerPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.168, 0.0),
    new THREE.Vector2(0.205, 0.012),
    new THREE.Vector2(0.218, 0.036),
    new THREE.Vector2(0.206, 0.038),
    new THREE.Vector2(0.172, 0.018),
    new THREE.Vector2(0.0, 0.016),
  ];
  const saucerGeo = new THREE.LatheGeometry(saucerPts, 28);
  disposables.push(saucerGeo);
  const saucer = new THREE.Mesh(saucerGeo, bodyMat);
  saucer.castShadow = castShadow;
  saucer.receiveShadow = true;
  group.add(saucer);

  // Wheel-thrown tapered terracotta / glazed ceramic pot body
  const potPts = [
    new THREE.Vector2(0.0, 0.016),
    new THREE.Vector2(0.142, 0.016),
    new THREE.Vector2(0.162, 0.085),
    new THREE.Vector2(0.188, 0.178),
    new THREE.Vector2(0.204, 0.242),
    new THREE.Vector2(0.204, 0.264),
    new THREE.Vector2(0.184, 0.264),
    new THREE.Vector2(0.174, 0.236),
  ];
  const potGeo = new THREE.LatheGeometry(potPts, 32);
  disposables.push(potGeo);
  const potMesh = new THREE.Mesh(potGeo, bodyMat);
  potMesh.castShadow = castShadow;
  potMesh.receiveShadow = true;
  group.add(potMesh);

  // Sculpted rolled collar rim
  const rimPts = [
    new THREE.Vector2(0.186, 0.242),
    new THREE.Vector2(0.214, 0.246),
    new THREE.Vector2(0.222, 0.266),
    new THREE.Vector2(0.216, 0.286),
    new THREE.Vector2(0.194, 0.290),
    new THREE.Vector2(0.178, 0.278),
    new THREE.Vector2(0.178, 0.252),
  ];
  const rimGeo = new THREE.LatheGeometry(rimPts, 32);
  disposables.push(rimGeo);
  const rimMesh = new THREE.Mesh(rimGeo, rimMat);
  rimMesh.castShadow = castShadow;
  rimMesh.receiveShadow = true;
  group.add(rimMesh);

  // Mounded dark organic potting soil nestled cleanly inside the rim
  const soilGeo = new THREE.SphereGeometry(0.182, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.42);
  soilGeo.scale(1, 0.34, 1);
  disposables.push(soilGeo);
  const soilMesh = new THREE.Mesh(soilGeo, soilMat);
  soilMesh.position.y = 0.246;
  soilMesh.receiveShadow = true;
  group.add(soilMesh);

  return { group, soilY: 0.262 };
}

function buildBonsaiBasin(
  glazeHex: string,
  rimHex: string,
  roughness: number,
  potteryMap: THREE.CanvasTexture,
  potteryBump: THREE.CanvasTexture,
  mossMap: THREE.CanvasTexture,
  castShadow: boolean,
  disposables: Array<{ dispose: () => void }>,
): { group: THREE.Group; soilY: number } {
  const group = new THREE.Group();

  const plinthMat = new THREE.MeshStandardMaterial({
    color: 0x2a1a12,
    roughness: 0.54,
    metalness: 0.04,
  });
  const dishMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(glazeHex),
    map: potteryMap,
    bumpMap: potteryBump,
    bumpScale: 0.0045,
    roughness: Math.max(0.22, roughness * 0.9),
    metalness: 0.05,
    envMapIntensity: 0.65,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(rimHex),
    map: potteryMap,
    roughness: Math.max(0.2, roughness * 0.8),
    metalness: 0.06,
    envMapIntensity: 0.72,
  });
  const mossMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: mossMap,
    roughness: 0.94,
    metalness: 0.0,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x4c4a46,
    roughness: 0.72,
    metalness: 0.05,
  });
  disposables.push(plinthMat, dishMat, rimMat, mossMat, stoneMat);

  // Grand museum-scale carved dark walnut Japanese display plinth (jiita stand) resting on desk y = 0
  const footGeo = new THREE.BoxGeometry(0.105, 0.046, 0.105);
  const plinthTopGeo = new THREE.BoxGeometry(0.92, 0.042, 1.24);
  const plinthTrimGeo = new THREE.BoxGeometry(0.84, 0.024, 1.16);
  disposables.push(footGeo, plinthTopGeo, plinthTrimGeo);
  for (const fx of [-0.36, 0.36]) {
    for (const fz of [-0.51, 0.51]) {
      const foot = new THREE.Mesh(footGeo, plinthMat);
      foot.position.set(fx, 0.023, fz);
      foot.castShadow = castShadow;
      group.add(foot);
    }
  }
  const plinthTrim = new THREE.Mesh(plinthTrimGeo, plinthMat);
  plinthTrim.position.y = 0.044;
  group.add(plinthTrim);

  const plinthTop = new THREE.Mesh(plinthTopGeo, plinthMat);
  plinthTop.position.y = 0.068;
  plinthTop.castShadow = castShadow;
  plinthTop.receiveShadow = true;
  group.add(plinthTop);

  // Authentic grand wide Tokoname-style ceramic bonsai basin oriented along Z (facing room)
  const makeRoundedRectShape = (w: number, d: number, r: number): THREE.Shape => {
    const hw = w * 0.5;
    const hd = d * 0.5;
    const s = new THREE.Shape();
    s.moveTo(-hw + r, -hd);
    s.lineTo(hw - r, -hd);
    s.quadraticCurveTo(hw, -hd, hw, -hd + r);
    s.lineTo(hw, hd - r);
    s.quadraticCurveTo(hw, hd, hw - r, hd);
    s.lineTo(-hw + r, hd);
    s.quadraticCurveTo(-hw, hd, -hw, hd - r);
    s.lineTo(-hw, -hd + r);
    s.quadraticCurveTo(-hw, -hd, -hw + r, -hd);
    return s;
  };

  // Sculpted ceramic bonsai pot feet sitting cleanly on the walnut plinth (y = 0.089 .. 0.133)
  const ceramicFootGeo = new THREE.BoxGeometry(0.095, 0.044, 0.1);
  disposables.push(ceramicFootGeo);
  for (const fx of [-0.29, 0.29]) {
    for (const fz of [-0.41, 0.41]) {
      const cf = new THREE.Mesh(ceramicFootGeo, dishMat);
      cf.position.set(fx, 0.111, fz);
      cf.castShadow = castShadow;
      group.add(cf);
    }
  }

  // Grand stepped ceramic bonsai basin body (y = 0.133 .. 0.345)
  const dishShape = makeRoundedRectShape(0.76, 1.08, 0.12);
  const dishGeo = new THREE.ExtrudeGeometry(dishShape, {
    depth: 0.188,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 2,
    curveSegments: 14,
  });
  dishGeo.rotateX(-Math.PI / 2);
  disposables.push(dishGeo);
  const dishMesh = new THREE.Mesh(dishGeo, dishMat);
  dishMesh.position.y = 0.145;
  dishMesh.castShadow = castShadow;
  dishMesh.receiveShadow = true;
  group.add(dishMesh);

  // Decorative stepped horizontal waist molding band around the ceramic bonsai tray
  const bandOuter = makeRoundedRectShape(0.8, 1.12, 0.128);
  const bandInner = makeRoundedRectShape(0.73, 1.05, 0.112);
  bandOuter.holes.push(bandInner);
  const bandGeo = new THREE.ExtrudeGeometry(bandOuter, {
    depth: 0.02,
    bevelEnabled: false,
    curveSegments: 12,
  });
  bandGeo.rotateX(-Math.PI / 2);
  disposables.push(bandGeo);
  const bandMesh = new THREE.Mesh(bandGeo, rimMat);
  bandMesh.position.y = 0.184;
  group.add(bandMesh);

  // Prominent flared overhanging bonsai rim lip
  const rimOuter = makeRoundedRectShape(0.84, 1.16, 0.136);
  const rimInner = makeRoundedRectShape(0.68, 1.0, 0.098);
  rimOuter.holes.push(rimInner);
  const rimGeo = new THREE.ExtrudeGeometry(rimOuter, {
    depth: 0.034,
    bevelEnabled: true,
    bevelThickness: 0.007,
    bevelSize: 0.007,
    bevelSegments: 2,
    curveSegments: 14,
  });
  rimGeo.rotateX(-Math.PI / 2);
  disposables.push(rimGeo);
  const rimMesh = new THREE.Mesh(rimGeo, rimMat);
  rimMesh.position.y = 0.326;
  rimMesh.castShadow = castShadow;
  rimMesh.receiveShadow = true;
  group.add(rimMesh);

  // Lush rolling emerald moss hill inside the grand bonsai tray
  const mossGeo = new THREE.SphereGeometry(0.415, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.48);
  mossGeo.scale(0.84, 0.34, 1.2);
  disposables.push(mossGeo);
  const mossMesh = new THREE.Mesh(mossGeo, mossMat);
  mossMesh.position.y = 0.312;
  mossMesh.receiveShadow = true;
  group.add(mossMesh);

  // Five smooth basalt river accent stones nestled naturally into the rolling moss bed
  const stoneGeo = new THREE.DodecahedronGeometry(0.056, 1);
  disposables.push(stoneGeo);
  const stonePlacements: Array<[number, number, number, number, number, number]> = [
    [0.185, 0.352, 0.285, 1.32, 0.62, 0.98],
    [0.115, 0.344, 0.375, 0.88, 0.54, 0.78],
    [-0.175, 0.35, -0.315, 1.24, 0.58, 0.92],
    [-0.102, 0.34, 0.335, 0.82, 0.48, 0.74],
    [0.145, 0.342, -0.265, 0.95, 0.52, 0.82],
  ];
  for (const [sx, sy, sz, rx, ry, rz] of stonePlacements) {
    const stone = new THREE.Mesh(stoneGeo, stoneMat);
    stone.position.set(sx, sy, sz);
    stone.scale.set(rx, ry, rz);
    stone.rotation.set(sx * 3, sz * 4, 0.2);
    stone.castShadow = castShadow;
    stone.receiveShadow = true;
    group.add(stone);
  }

  return { group, soilY: 0.37 };
}

function buildCurvedStemMesh(
  height: number,
  leanX: number,
  leanZ: number,
  rBottom: number,
  rTop: number,
  mat: THREE.Material,
  castShadow: boolean,
  disposables: Array<{ dispose: () => void }>,
): { mesh: THREE.Mesh; tipPos: THREE.Vector3; tipTangent: THREE.Vector3 } {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.012, 0),
    new THREE.Vector3(leanX * 0.34, height * 0.42, leanZ * 0.34),
    new THREE.Vector3(leanX * 0.76, height * 0.78, leanZ * 0.76),
    new THREE.Vector3(leanX, height, leanZ),
  ]);
  const geo = createTaperedTubeGeometry(curve, 12, rBottom, rTop, 6);
  disposables.push(geo);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  return {
    mesh,
    tipPos: curve.getPointAt(1),
    tipTangent: curve.getTangentAt(1),
  };
}

function buildFlowerPlant(
  species: PlantSpeciesId,
  slotSeed: number,
  petalTex: THREE.CanvasTexture,
  leafTex: THREE.CanvasTexture,
  castShadow: boolean,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const group = new THREE.Group();
  const rand = seededRand(slotSeed * 7919 + species.length * 313);

  if (species === 'empty') {
    return group;
  }

  const unitSphere = new THREE.SphereGeometry(1, 10, 8);
  const unitCyl = new THREE.CylinderGeometry(1, 1, 1, 8);
  const unitCone = new THREE.ConeGeometry(1, 1, 8);
  disposables.push(unitSphere, unitCyl, unitCone);

  if (species === 'lavender') {
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x5c7a5c, roughness: 0.74 });
    const leafMat = new THREE.MeshStandardMaterial({
      color: 0x6f8e6b,
      map: leafTex,
      roughness: 0.72,
      side: THREE.DoubleSide,
    });
    const calyxMat = new THREE.MeshStandardMaterial({ color: 0x5d4b7c, roughness: 0.7 });
    const bloomMainMat = new THREE.MeshStandardMaterial({
      color: 0x916ee0,
      map: petalTex,
      roughness: 0.56,
      side: THREE.DoubleSide,
    });
    const bloomDeepMat = new THREE.MeshStandardMaterial({
      color: 0x6644ba,
      map: petalTex,
      roughness: 0.58,
      side: THREE.DoubleSide,
    });
    const bloomTipMat = new THREE.MeshStandardMaterial({
      color: 0xbfa5f6,
      map: petalTex,
      roughness: 0.52,
      side: THREE.DoubleSide,
    });
    disposables.push(stemMat, leafMat, calyxMat, bloomMainMat, bloomDeepMat, bloomTipMat);

    // Fountain of slender V-folded silver-sage basal leaves
    const lavBladeGeo = createCurvedLeafGeometry({
      length: 0.145,
      width: 0.017,
      archOut: 0.088,
      tipDroop: 0.025,
      foldDepth: 0.004,
      taper: 1.05,
      lengthSegments: 6,
      widthSegments: 2,
    });
    const floretGeo = createSculptedPetalGeometry({
      length: 0.022,
      width: 0.012,
      cupDepth: 0.004,
      tipCurl: 0.005,
      widthCurve: 0.85,
      lengthSegments: 4,
      widthSegments: 2,
    });
    disposables.push(lavBladeGeo, floretGeo);

    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2 + rand() * 0.2;
      const r = 0.03 + rand() * 0.072;
      const leaf = new THREE.Mesh(lavBladeGeo, leafMat);
      leaf.position.set(Math.cos(a) * r, -0.005, Math.sin(a) * r);
      leaf.rotation.set(0.18 + rand() * 0.26, -a + Math.PI * 0.5, (rand() - 0.5) * 0.18);
      leaf.scale.setScalar(0.85 + rand() * 0.35);
      leaf.castShadow = castShadow;
      group.add(leaf);
    }

    // 17 gracefully arching lavender flower spikes with tapered tiered calyxes & delicate floret lips
    const count = 17;
    for (let i = 0; i < count; i++) {
      const ring = i < 6 ? 0 : 1;
      const a = (i / (ring === 0 ? 6 : 11)) * Math.PI * 2 + ring * 0.42 + (rand() - 0.5) * 0.22;
      const rBase = ring === 0 ? 0.022 + rand() * 0.022 : 0.058 + rand() * 0.038;
      const height = (ring === 0 ? 0.41 : 0.33) + rand() * 0.08;
      const leanDist = (ring === 0 ? 0.05 : 0.125) + rand() * 0.04;

      const stalkGroup = new THREE.Group();
      stalkGroup.position.set(Math.cos(a) * rBase, 0, Math.sin(a) * rBase);

      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.01, 0),
        new THREE.Vector3(Math.cos(a) * leanDist * 0.4, height * 0.48, Math.sin(a) * leanDist * 0.4),
        new THREE.Vector3(Math.cos(a) * leanDist, height, Math.sin(a) * leanDist),
      ]);
      const stemGeo = createTaperedTubeGeometry(curve, 12, 0.0052, 0.0028, 5);
      disposables.push(stemGeo);
      const stem = new THREE.Mesh(stemGeo, stemMat);
      stem.castShadow = castShadow;
      stalkGroup.add(stem);

      // Pair of slender stem bracts halfway up
      const midPt = curve.getPointAt(0.45);
      for (const side of [-1, 1]) {
        const bract = new THREE.Mesh(lavBladeGeo, leafMat);
        bract.position.copy(midPt);
        bract.rotation.set(0.35, a + side * 1.4, 0);
        bract.scale.setScalar(0.38);
        stalkGroup.add(bract);
      }

      // Tapered 7-whorl conical lavender flower head
      const tiers = 7;
      for (let t = 0; t < tiers; t++) {
        const frac = t / (tiers - 1);
        const pt = curve.getPointAt(0.58 + frac * 0.42);
        const whorlGroup = new THREE.Group();
        whorlGroup.position.copy(pt);

        // Tight velvety calyx node
        const calyx = new THREE.Mesh(unitSphere, calyxMat);
        calyx.scale.set(0.011 * (1 - frac * 0.38), 0.015 * (1 - frac * 0.25), 0.011 * (1 - frac * 0.38));
        whorlGroup.add(calyx);

        const petalsInWhorl = t === tiers - 1 ? 3 : 5;
        const mat = t >= tiers - 2 ? bloomTipMat : t % 2 === 0 ? bloomMainMat : bloomDeepMat;
        const scaleF = 1.05 - frac * 0.42;
        for (let b = 0; b < petalsInWhorl; b++) {
          const ba = (b / petalsInWhorl) * Math.PI * 2 + t * 0.72;
          const fl = new THREE.Mesh(floretGeo, mat);
          fl.position.set(Math.cos(ba) * 0.008 * scaleF, 0.002, Math.sin(ba) * 0.008 * scaleF);
          fl.rotation.set(0.58, -ba + Math.PI * 0.5, 0);
          fl.scale.setScalar(scaleF);
          fl.castShadow = castShadow;
          whorlGroup.add(fl);
        }
        stalkGroup.add(whorlGroup);
      }
      group.add(stalkGroup);
    }
    return group;
  }

  if (species === 'tulip') {
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x4b8548, roughness: 0.58 });
    const leafMat = new THREE.MeshStandardMaterial({
      color: 0x3f7b44,
      map: leafTex,
      roughness: 0.54,
      side: THREE.DoubleSide,
    });
    const stamenMat = new THREE.MeshStandardMaterial({ color: 0x2f2014, roughness: 0.65 });
    const pollenMat = new THREE.MeshStandardMaterial({ color: 0xf4c63a, roughness: 0.55 });
    const petalPalette = [
      new THREE.MeshStandardMaterial({ color: 0xe6433e, map: petalTex, roughness: 0.36, side: THREE.DoubleSide }),
      new THREE.MeshStandardMaterial({ color: 0xf5ad34, map: petalTex, roughness: 0.36, side: THREE.DoubleSide }),
      new THREE.MeshStandardMaterial({ color: 0xd42c5c, map: petalTex, roughness: 0.34, side: THREE.DoubleSide }),
      new THREE.MeshStandardMaterial({ color: 0xef6c48, map: petalTex, roughness: 0.36, side: THREE.DoubleSide }),
      new THREE.MeshStandardMaterial({ color: 0xf8c84e, map: petalTex, roughness: 0.36, side: THREE.DoubleSide }),
      new THREE.MeshStandardMaterial({ color: 0xea546d, map: petalTex, roughness: 0.35, side: THREE.DoubleSide }),
    ];
    disposables.push(stemMat, leafMat, stamenMat, pollenMat, ...petalPalette);

    const tulipLeafGeo = createCurvedLeafGeometry({
      length: 0.27,
      width: 0.068,
      archOut: 0.095,
      tipDroop: 0.042,
      foldDepth: 0.015,
      taper: 0.88,
      lengthSegments: 8,
      widthSegments: 4,
    });
    const innerPetalGeo = createSculptedPetalGeometry({
      length: 0.104,
      width: 0.056,
      cupDepth: 0.018,
      tipCurl: 0.004,
      widthCurve: 0.72,
      lengthSegments: 7,
      widthSegments: 4,
    });
    const outerPetalGeo = createSculptedPetalGeometry({
      length: 0.108,
      width: 0.06,
      cupDepth: 0.016,
      tipCurl: 0.012,
      widthCurve: 0.74,
      lengthSegments: 7,
      widthSegments: 4,
    });
    disposables.push(tulipLeafGeo, innerPetalGeo, outerPetalGeo);

    // Sweeping V-folded arching tulip foliage blades clasping the bouquet base
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.18;
      const r = 0.045 + (i % 2) * 0.032;
      const leaf = new THREE.Mesh(tulipLeafGeo, leafMat);
      leaf.position.set(Math.cos(a) * r, -0.008, Math.sin(a) * r);
      leaf.rotation.set(0.08 + (i % 3) * 0.07, -a + Math.PI * 0.5, (rand() - 0.5) * 0.12);
      leaf.scale.setScalar(0.88 + (i % 3) * 0.12);
      leaf.castShadow = castShadow;
      group.add(leaf);
    }

    // 7 sculpted 6-petal chalice tulips on gracefully curving stems
    const specs: Array<[number, number, number, number, number]> = [
      [0.0, 0.0, 0.39, 0.012, 0.015],
      [0.064, 0.038, 0.34, 0.058, 0.038],
      [-0.062, 0.044, 0.35, -0.056, 0.042],
      [0.034, -0.072, 0.32, 0.036, -0.064],
      [-0.044, -0.06, 0.36, -0.045, -0.052],
      [0.078, -0.025, 0.29, 0.078, -0.02],
      [-0.075, -0.014, 0.31, -0.072, -0.012],
    ];
    specs.forEach(([x, z, h, lx, lz], idx) => {
      const tGroup = new THREE.Group();
      tGroup.position.set(x, 0, z);
      const { mesh: stem, tipPos, tipTangent } = buildCurvedStemMesh(
        h,
        lx,
        lz,
        0.0095,
        0.0068,
        stemMat,
        castShadow,
        disposables,
      );
      tGroup.add(stem);

      const cup = new THREE.Group();
      cup.position.copy(tipPos);
      const upQ = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), tipTangent);
      cup.quaternion.copy(upQ);
      cup.rotateY(idx * 1.05);

      // Subtle dark interior stamen & golden pistil nestled inside the tulip chalice
      const pistil = new THREE.Mesh(unitCyl, pollenMat);
      pistil.scale.set(0.005, 0.036, 0.005);
      pistil.position.y = 0.022;
      cup.add(pistil);
      for (let s = 0; s < 6; s++) {
        const sa = (s / 6) * Math.PI * 2;
        const st = new THREE.Mesh(unitSphere, stamenMat);
        st.position.set(Math.cos(sa) * 0.01, 0.026, Math.sin(sa) * 0.01);
        st.scale.set(0.0032, 0.012, 0.0032);
        cup.add(st);
      }

      const pMat = petalPalette[idx % petalPalette.length];
      // 3 inner cupped petals + 3 slightly flared overlapping outer petals
      for (let p = 0; p < 6; p++) {
        const isOuter = p >= 3;
        const pa = ((p % 3) / 3) * Math.PI * 2 + (isOuter ? Math.PI / 3 : 0);
        const pivot = new THREE.Group();
        pivot.rotation.y = pa;
        const petal = new THREE.Mesh(isOuter ? outerPetalGeo : innerPetalGeo, pMat);
        petal.position.set(0, -0.004, isOuter ? 0.012 : 0.008);
        petal.rotation.x = isOuter ? 0.24 : 0.14;
        petal.castShadow = castShadow;
        pivot.add(petal);
        cup.add(pivot);
      }

      tGroup.add(cup);
      group.add(tGroup);
    });
    return group;
  }

  if (species === 'rose') {
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x375f35, roughness: 0.7 });
    const leafMat = new THREE.MeshStandardMaterial({
      color: 0x2c6034,
      map: leafTex,
      roughness: 0.44,
      side: THREE.DoubleSide,
    });
    const roseDeepMat = new THREE.MeshStandardMaterial({
      color: 0x9e1830,
      map: petalTex,
      roughness: 0.42,
      side: THREE.DoubleSide,
    });
    const roseCrimsonMat = new THREE.MeshStandardMaterial({
      color: 0xcf2644,
      map: petalTex,
      roughness: 0.38,
      side: THREE.DoubleSide,
    });
    const roseBlushMat = new THREE.MeshStandardMaterial({
      color: 0xe97184,
      map: petalTex,
      roughness: 0.4,
      side: THREE.DoubleSide,
    });
    disposables.push(stemMat, leafMat, roseDeepMat, roseCrimsonMat, roseBlushMat);

    const roseLeafGeo = createCurvedLeafGeometry({
      length: 0.088,
      width: 0.048,
      archOut: 0.04,
      tipDroop: 0.015,
      foldDepth: 0.007,
      taper: 0.68,
      lengthSegments: 6,
      widthSegments: 4,
    });
    const sepalGeo = createSculptedPetalGeometry({
      length: 0.04,
      width: 0.012,
      cupDepth: -0.004,
      tipCurl: 0.016,
      widthCurve: 1.25,
      lengthSegments: 5,
      widthSegments: 2,
    });
    const innerRosePetalGeo = createSculptedPetalGeometry({
      length: 0.056,
      width: 0.044,
      cupDepth: 0.014,
      tipCurl: 0.01,
      widthCurve: 0.65,
      lengthSegments: 6,
      widthSegments: 4,
    });
    const outerRosePetalGeo = createSculptedPetalGeometry({
      length: 0.068,
      width: 0.056,
      cupDepth: 0.012,
      tipCurl: 0.022,
      widthCurve: 0.62,
      tipNotch: 0.04,
      lengthSegments: 6,
      widthSegments: 4,
    });
    disposables.push(roseLeafGeo, sepalGeo, innerRosePetalGeo, outerRosePetalGeo);

    const stems: Array<[number, number, number, number, number, boolean]> = [
      [0.0, 0.0, 0.39, 0.015, 0.01, false],
      [0.068, 0.044, 0.33, 0.065, 0.045, false],
      [-0.072, 0.036, 0.35, -0.068, 0.032, true],
      [0.025, -0.068, 0.31, 0.028, -0.065, false],
      [-0.046, -0.06, 0.28, -0.048, -0.056, true],
      [0.076, -0.032, 0.26, 0.072, -0.028, true],
    ];

    stems.forEach(([x, z, h, lx, lz, isBlush], idx) => {
      const sGroup = new THREE.Group();
      sGroup.position.set(x, 0, z);
      const { mesh: stem, tipPos, tipTangent } = buildCurvedStemMesh(
        h,
        lx,
        lz,
        0.0085,
        0.006,
        stemMat,
        castShadow,
        disposables,
      );
      sGroup.add(stem);

      // Compound 3-leaflet glossy rose foliage sprigs halfway up the stem
      for (const side of [-1, 1]) {
        const sprig = new THREE.Group();
        sprig.position.set(lx * 0.45, h * (0.44 + (side > 0 ? 0.12 : 0)), lz * 0.45);
        sprig.rotation.y = idx * 1.1 + (side > 0 ? 0.4 : Math.PI + 0.4);
        const mainLeaf = new THREE.Mesh(roseLeafGeo, leafMat);
        mainLeaf.rotation.x = 0.72;
        mainLeaf.castShadow = castShadow;
        sprig.add(mainLeaf);
        for (const sub of [-1, 1]) {
          const subLeaf = new THREE.Mesh(roseLeafGeo, leafMat);
          subLeaf.position.set(sub * 0.018, 0.012, 0.018);
          subLeaf.rotation.set(0.82, sub * 0.75, 0);
          subLeaf.scale.setScalar(0.62);
          sprig.add(subLeaf);
        }
        sGroup.add(sprig);
      }

      // Rich 3-tier spiraling English garden rose head with 5-star calyx
      const head = new THREE.Group();
      head.position.copy(tipPos);
      head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tipTangent);
      head.rotateY(idx * 1.4);

      const heartMat = isBlush ? roseCrimsonMat : roseDeepMat;
      const midMat = isBlush ? roseBlushMat : roseCrimsonMat;
      const outerMat = isBlush ? roseBlushMat : roseDeepMat;

      // Green receptacle & 5 reflexed pointed calyx sepals
      const receptacle = new THREE.Mesh(unitSphere, stemMat);
      receptacle.scale.set(0.018, 0.015, 0.018);
      receptacle.position.y = -0.008;
      head.add(receptacle);
      for (let s = 0; s < 5; s++) {
        const sa = (s / 5) * Math.PI * 2;
        const sp = new THREE.Group();
        sp.rotation.y = sa;
        const sepal = new THREE.Mesh(sepalGeo, leafMat);
        sepal.position.set(0, -0.008, 0.012);
        sepal.rotation.x = 1.25;
        sp.add(sepal);
        head.add(sp);
      }

      // Inner tight spiral core (4 overlapping petals)
      for (let p = 0; p < 4; p++) {
        const pa = (p / 4) * Math.PI * 2 + 0.2;
        const piv = new THREE.Group();
        piv.rotation.y = pa;
        const pet = new THREE.Mesh(innerRosePetalGeo, heartMat);
        pet.position.set(0, 0.0, 0.006);
        pet.rotation.x = 0.06;
        pet.scale.setScalar(0.72);
        piv.add(pet);
        head.add(piv);
      }
      // Middle cupped whorl (6 petals)
      for (let p = 0; p < 6; p++) {
        const pa = (p / 6) * Math.PI * 2 + 0.5;
        const piv = new THREE.Group();
        piv.rotation.y = pa;
        const pet = new THREE.Mesh(innerRosePetalGeo, midMat);
        pet.position.set(0, -0.002, 0.012);
        pet.rotation.x = 0.36;
        pet.castShadow = castShadow;
        piv.add(pet);
        head.add(piv);
      }
      // Outer gracefully unfurled reflexed whorl (8 petals)
      for (let p = 0; p < 8; p++) {
        const pa = (p / 8) * Math.PI * 2 + 0.15;
        const piv = new THREE.Group();
        piv.rotation.y = pa;
        const pet = new THREE.Mesh(outerRosePetalGeo, outerMat);
        pet.position.set(0, -0.005, 0.016);
        pet.rotation.x = 0.72;
        pet.castShadow = castShadow;
        piv.add(pet);
        head.add(piv);
      }

      sGroup.add(head);
      group.add(sGroup);
    });
    return group;
  }

  if (species === 'daisy') {
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x4b8544, roughness: 0.7 });
    const leafMat = new THREE.MeshStandardMaterial({
      color: 0x3d7739,
      map: leafTex,
      roughness: 0.64,
      side: THREE.DoubleSide,
    });
    const petalMat = new THREE.MeshStandardMaterial({
      color: 0xfdfaf2,
      map: petalTex,
      roughness: 0.44,
      side: THREE.DoubleSide,
    });
    const centerMat = new THREE.MeshStandardMaterial({ color: 0xf2bc26, roughness: 0.58 });
    const centerRimMat = new THREE.MeshStandardMaterial({ color: 0xd49218, roughness: 0.64 });
    disposables.push(stemMat, leafMat, petalMat, centerMat, centerRimMat);

    const daisyLeafGeo = createCurvedLeafGeometry({
      length: 0.145,
      width: 0.044,
      archOut: 0.085,
      tipDroop: 0.025,
      foldDepth: 0.007,
      taper: 0.72,
      lengthSegments: 6,
      widthSegments: 4,
    });
    const daisyRayGeo = createSculptedPetalGeometry({
      length: 0.056,
      width: 0.016,
      cupDepth: 0.003,
      tipCurl: 0.008,
      widthCurve: 0.92,
      lengthSegments: 5,
      widthSegments: 2,
    });
    disposables.push(daisyLeafGeo, daisyRayGeo);

    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const leaf = new THREE.Mesh(daisyLeafGeo, leafMat);
      leaf.position.set(Math.cos(a) * 0.055, -0.005, Math.sin(a) * 0.055);
      leaf.rotation.set(0.32 + (i % 2) * 0.14, -a + Math.PI * 0.5, 0);
      leaf.castShadow = castShadow;
      group.add(leaf);
    }

    const heads: Array<[number, number, number, number, number]> = [
      [0.0, 0.0, 0.36, 0.015, 0.01],
      [0.068, 0.048, 0.31, 0.062, 0.046],
      [-0.072, 0.038, 0.32, -0.068, 0.036],
      [0.046, -0.072, 0.29, 0.044, -0.068],
      [-0.054, -0.06, 0.33, -0.052, -0.058],
      [0.014, 0.082, 0.26, 0.018, 0.078],
      [-0.022, -0.085, 0.27, -0.024, -0.082],
      [0.082, -0.015, 0.25, 0.085, -0.012],
      [-0.082, -0.012, 0.27, -0.08, -0.014],
    ];
    for (const [x, z, h, lx, lz] of heads) {
      const sGroup = new THREE.Group();
      sGroup.position.set(x, 0, z);
      const { mesh: stem, tipPos, tipTangent } = buildCurvedStemMesh(
        h,
        lx,
        lz,
        0.0062,
        0.0044,
        stemMat,
        castShadow,
        disposables,
      );
      sGroup.add(stem);

      const bloom = new THREE.Group();
      bloom.position.copy(tipPos);
      bloom.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tipTangent);

      // Green involucre cup + golden domed pollen center
      const calyx = new THREE.Mesh(unitSphere, stemMat);
      calyx.position.y = -0.006;
      calyx.scale.set(0.024, 0.012, 0.024);
      bloom.add(calyx);

      const diskRim = new THREE.Mesh(unitSphere, centerRimMat);
      diskRim.scale.set(0.027, 0.012, 0.027);
      bloom.add(diskRim);

      const disk = new THREE.Mesh(unitSphere, centerMat);
      disk.position.y = 0.004;
      disk.scale.set(0.022, 0.014, 0.022);
      bloom.add(disk);

      // 16 slender arched white sculpted ray petals
      for (let p = 0; p < 16; p++) {
        const pa = (p / 16) * Math.PI * 2;
        const piv = new THREE.Group();
        piv.rotation.y = pa;
        const pet = new THREE.Mesh(daisyRayGeo, petalMat);
        pet.position.set(0, 0.0, 0.022);
        pet.rotation.x = 1.44 + (p % 2) * 0.08;
        pet.castShadow = castShadow;
        piv.add(pet);
        bloom.add(piv);
      }
      sGroup.add(bloom);
      group.add(sGroup);
    }
    return group;
  }

  if (species === 'sunflower') {
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x4b7d38, roughness: 0.72 });
    const leafMat = new THREE.MeshStandardMaterial({
      color: 0x3b6e31,
      map: leafTex,
      roughness: 0.62,
      side: THREE.DoubleSide,
    });
    const seedMat = new THREE.MeshStandardMaterial({ color: 0x341d10, roughness: 0.9 });
    const ringMat = new THREE.MeshStandardMaterial({ color: 0x734219, roughness: 0.82 });
    const pollenRingMat = new THREE.MeshStandardMaterial({ color: 0xd48e1a, roughness: 0.65 });
    const petalMat = new THREE.MeshStandardMaterial({
      color: 0xf8c324,
      map: petalTex,
      roughness: 0.44,
      side: THREE.DoubleSide,
    });
    const petalBackMat = new THREE.MeshStandardMaterial({
      color: 0xe69b18,
      map: petalTex,
      roughness: 0.48,
      side: THREE.DoubleSide,
    });
    disposables.push(stemMat, leafMat, seedMat, ringMat, pollenRingMat, petalMat, petalBackMat);

    const sunLeafGeo = createCurvedLeafGeometry({
      length: 0.16,
      width: 0.108,
      archOut: 0.08,
      tipDroop: 0.038,
      foldDepth: 0.016,
      taper: 0.56,
      lengthSegments: 7,
      widthSegments: 4,
    });
    const sunPetalGeo = createSculptedPetalGeometry({
      length: 0.095,
      width: 0.028,
      cupDepth: 0.005,
      tipCurl: 0.014,
      widthCurve: 0.96,
      lengthSegments: 6,
      widthSegments: 3,
    });
    const sunBractGeo = createSculptedPetalGeometry({
      length: 0.056,
      width: 0.022,
      cupDepth: -0.004,
      tipCurl: 0.012,
      widthCurve: 1.15,
      lengthSegments: 4,
      widthSegments: 2,
    });
    disposables.push(sunLeafGeo, sunPetalGeo, sunBractGeo);

    const buildSunflowerStem = (
      x: number,
      z: number,
      height: number,
      headScale: number,
      yaw: number,
    ) => {
      const sGroup = new THREE.Group();
      sGroup.position.set(x, 0, z);
      sGroup.rotation.y = yaw;

      const { mesh: stem, tipPos } = buildCurvedStemMesh(
        height,
        0.032 * headScale,
        0.01,
        0.016 * headScale,
        0.011 * headScale,
        stemMat,
        castShadow,
        disposables,
      );
      sGroup.add(stem);

      // Broad veined heart-shaped sunflower leaves alternating along stalk
      for (let i = 0; i < 5; i++) {
        const ly = height * (0.22 + i * 0.15);
        const side = i % 2 === 0 ? 1 : -1;
        const leaf = new THREE.Mesh(sunLeafGeo, leafMat);
        leaf.position.set(0.01 * headScale, ly, 0);
        leaf.rotation.set(0.45, side * 1.3 + i * 0.4, 0);
        leaf.scale.setScalar((0.88 - i * 0.08) * headScale);
        leaf.castShadow = castShadow;
        sGroup.add(leaf);
      }

      // Large sunny flower face angled warmly toward the study room (+X)
      const head = new THREE.Group();
      head.position.copy(tipPos);
      head.rotation.z = -1.2;
      head.scale.setScalar(headScale);

      // Green involucre calyx dome & sepal bracts behind flower face
      const backDome = new THREE.Mesh(unitSphere, stemMat);
      backDome.position.y = -0.014;
      backDome.scale.set(0.068, 0.024, 0.068);
      head.add(backDome);
      for (let b = 0; b < 10; b++) {
        const ba = (b / 10) * Math.PI * 2;
        const piv = new THREE.Group();
        piv.rotation.y = ba;
        const bract = new THREE.Mesh(sunBractGeo, leafMat);
        bract.position.set(0, -0.012, 0.056);
        bract.rotation.x = 1.65;
        piv.add(bract);
        head.add(piv);
      }

      // Textured dark chocolate seed disk + amber pollen ring
      const center = new THREE.Mesh(unitSphere, seedMat);
      center.position.y = 0.008;
      center.scale.set(0.056, 0.022, 0.056);
      head.add(center);

      const innerRing = new THREE.Mesh(unitSphere, ringMat);
      innerRing.position.y = 0.002;
      innerRing.scale.set(0.068, 0.018, 0.068);
      head.add(innerRing);

      const pollenHalo = new THREE.Mesh(unitSphere, pollenRingMat);
      pollenHalo.position.y = 0.004;
      pollenHalo.scale.set(0.072, 0.012, 0.072);
      head.add(pollenHalo);

      // Two overlapping lush whorls of 18 sculpted curved golden ray petals
      for (let layer = 0; layer < 2; layer++) {
        const petals = 18;
        const pMat = layer === 0 ? petalMat : petalBackMat;
        for (let p = 0; p < petals; p++) {
          const pa = (p / petals) * Math.PI * 2 + layer * (Math.PI / petals);
          const piv = new THREE.Group();
          piv.rotation.y = pa;
          const pet = new THREE.Mesh(sunPetalGeo, pMat);
          pet.position.set(0, -layer * 0.006, 0.062);
          pet.rotation.x = 1.48 + layer * 0.14;
          pet.castShadow = castShadow;
          piv.add(pet);
          head.add(piv);
        }
      }
      sGroup.add(head);
      group.add(sGroup);
    };

    buildSunflowerStem(-0.022, -0.018, 0.5, 1.08, 0.12);
    buildSunflowerStem(0.048, 0.058, 0.36, 0.84, -0.26);
    buildSunflowerStem(-0.048, 0.065, 0.28, 0.68, 0.34);
    return group;
  }

  if (species === 'orchid') {
    const leafMat = new THREE.MeshStandardMaterial({
      color: 0x2a6136,
      map: leafTex,
      roughness: 0.3,
      side: THREE.DoubleSide,
    });
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x3b713d, roughness: 0.56 });
    const stakeMat = new THREE.MeshStandardMaterial({ color: 0x8b6c46, roughness: 0.78 });
    const petalMat = new THREE.MeshStandardMaterial({
      color: 0xfef4fa,
      map: petalTex,
      roughness: 0.36,
      side: THREE.DoubleSide,
    });
    const blushMat = new THREE.MeshStandardMaterial({
      color: 0xea9ece,
      map: petalTex,
      roughness: 0.38,
      side: THREE.DoubleSide,
    });
    const lipMat = new THREE.MeshStandardMaterial({
      color: 0xc22279,
      map: petalTex,
      roughness: 0.4,
      side: THREE.DoubleSide,
    });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xf2bf36, roughness: 0.38 });
    disposables.push(leafMat, stemMat, stakeMat, petalMat, blushMat, lipMat, goldMat);

    const strapLeafGeo = createCurvedLeafGeometry({
      length: 0.24,
      width: 0.088,
      archOut: 0.12,
      tipDroop: 0.055,
      foldDepth: 0.014,
      taper: 0.62,
      lengthSegments: 8,
      widthSegments: 4,
    });
    const wingPetalGeo = createSculptedPetalGeometry({
      length: 0.056,
      width: 0.052,
      cupDepth: 0.008,
      tipCurl: 0.008,
      widthCurve: 0.6,
      lengthSegments: 6,
      widthSegments: 4,
    });
    const sepalPetalGeo = createSculptedPetalGeometry({
      length: 0.052,
      width: 0.032,
      cupDepth: 0.006,
      tipCurl: 0.012,
      widthCurve: 0.8,
      lengthSegments: 5,
      widthSegments: 3,
    });
    const labellumGeo = createSculptedPetalGeometry({
      length: 0.034,
      width: 0.028,
      cupDepth: 0.012,
      tipCurl: 0.014,
      widthCurve: 0.66,
      tipNotch: 0.16,
      lengthSegments: 5,
      widthSegments: 4,
    });
    disposables.push(strapLeafGeo, wingPetalGeo, sepalPetalGeo, labellumGeo);

    // Glossy arched Phalaenopsis strap basal leaves
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      const leaf = new THREE.Mesh(strapLeafGeo, leafMat);
      leaf.position.set(Math.cos(a) * 0.025, 0.006, Math.sin(a) * 0.025);
      leaf.rotation.set(0.45 + (i % 2) * 0.16, -a + Math.PI * 0.5, 0);
      leaf.scale.setScalar(0.82 + (i % 2) * 0.18);
      leaf.castShadow = castShadow;
      group.add(leaf);
    }

    // Thin bamboo support stake
    const stake = new THREE.Mesh(unitCyl, stakeMat);
    stake.scale.set(0.0055, 0.44, 0.0055);
    stake.position.set(-0.018, 0.21, 0.0);
    group.add(stake);

    const addOrchidSpike = (
      points: THREE.Vector3[],
      bloomTs: number[],
      baseScale: number,
      yawBase: number,
    ) => {
      const curve = new THREE.CatmullRomCurve3(points);
      const spikeGeo = createTaperedTubeGeometry(curve, 22, 0.008, 0.0038, 6);
      disposables.push(spikeGeo);
      const spike = new THREE.Mesh(spikeGeo, stemMat);
      spike.castShadow = castShadow;
      group.add(spike);

      // Cute unopened apical bud at very tip
      const tipPt = curve.getPointAt(1);
      const bud = new THREE.Mesh(unitSphere, blushMat);
      bud.position.copy(tipPt);
      bud.scale.set(0.012, 0.016, 0.012);
      group.add(bud);

      bloomTs.forEach((t, idx) => {
        const pt = curve.getPointAt(t);
        const bGroup = new THREE.Group();
        bGroup.position.copy(pt);
        bGroup.rotation.set(0.16, yawBase + (idx % 2 === 0 ? 0.22 : -0.22), -0.08);
        const sc = baseScale * (1 - idx * 0.07);
        bGroup.scale.setScalar(sc);

        // 2 broad butterfly-wing lateral petals
        for (const side of [-1, 1]) {
          const wing = new THREE.Mesh(wingPetalGeo, petalMat);
          wing.rotation.set(0.12, 0, side * -1.32);
          wing.position.set(side * 0.006, 0.004, 0.002);
          wing.castShadow = castShadow;
          bGroup.add(wing);
        }
        // Top dorsal sepal + 2 lower lateral sepals behind wings
        const dorsal = new THREE.Mesh(sepalPetalGeo, blushMat);
        dorsal.position.set(0, 0.006, -0.005);
        dorsal.rotation.x = -0.14;
        bGroup.add(dorsal);

        for (const side of [-1, 1]) {
          const low = new THREE.Mesh(sepalPetalGeo, blushMat);
          low.position.set(side * 0.004, -0.004, -0.005);
          low.rotation.set(-0.1, 0, side * -2.42);
          bGroup.add(low);
        }

        // Sculpted crimson 3-lobed labellum lip + golden anther column
        const lip = new THREE.Mesh(labellumGeo, lipMat);
        lip.position.set(0, 0.0, 0.01);
        lip.rotation.set(1.12, 0, Math.PI);
        bGroup.add(lip);

        const col = new THREE.Mesh(unitSphere, goldMat);
        col.position.set(0, 0.004, 0.014);
        col.scale.set(0.0085, 0.0085, 0.011);
        bGroup.add(col);

        group.add(bGroup);
      });
    };

    addOrchidSpike(
      [
        new THREE.Vector3(-0.01, 0.0, 0.0),
        new THREE.Vector3(0.0, 0.23, -0.02),
        new THREE.Vector3(0.025, 0.43, -0.065),
        new THREE.Vector3(0.045, 0.47, -0.175),
        new THREE.Vector3(0.06, 0.36, -0.25),
      ],
      [0.48, 0.6, 0.72, 0.84, 0.94],
      1.22,
      1.52,
    );
    addOrchidSpike(
      [
        new THREE.Vector3(0.012, 0.0, 0.015),
        new THREE.Vector3(0.02, 0.18, 0.058),
        new THREE.Vector3(0.038, 0.35, 0.125),
        new THREE.Vector3(0.055, 0.33, 0.21),
      ],
      [0.52, 0.7, 0.88],
      1.05,
      1.58,
    );
    return group;
  }

  if (species === 'hydrangea') {
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x456b3c, roughness: 0.72 });
    const leafMat = new THREE.MeshStandardMaterial({
      color: 0x316234,
      map: leafTex,
      roughness: 0.5,
      side: THREE.DoubleSide,
    });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0xf4f0d8, roughness: 0.48 });
    const floretMats = [
      new THREE.MeshStandardMaterial({ color: 0x76a6e4, map: petalTex, roughness: 0.46, side: THREE.DoubleSide }),
      new THREE.MeshStandardMaterial({ color: 0x95b8f0, map: petalTex, roughness: 0.46, side: THREE.DoubleSide }),
      new THREE.MeshStandardMaterial({ color: 0x9b86e2, map: petalTex, roughness: 0.46, side: THREE.DoubleSide }),
      new THREE.MeshStandardMaterial({ color: 0xbbd0f7, map: petalTex, roughness: 0.44, side: THREE.DoubleSide }),
    ];
    disposables.push(stemMat, leafMat, eyeMat, ...floretMats);

    const hydLeafGeo = createCurvedLeafGeometry({
      length: 0.21,
      width: 0.145,
      archOut: 0.115,
      tipDroop: 0.045,
      foldDepth: 0.018,
      taper: 0.56,
      lengthSegments: 6,
      widthSegments: 4,
    });
    const hydPetalGeo = createSculptedPetalGeometry({
      length: 0.032,
      width: 0.027,
      cupDepth: 0.006,
      tipCurl: 0.005,
      widthCurve: 0.62,
      lengthSegments: 4,
      widthSegments: 3,
    });
    disposables.push(hydLeafGeo, hydPetalGeo);

    // Broad veined foliage collar cascading lushly over the pot rim
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const leaf = new THREE.Mesh(hydLeafGeo, leafMat);
      leaf.position.set(Math.cos(a) * 0.06, 0.042, Math.sin(a) * 0.06);
      leaf.rotation.set(0.62 + (i % 2) * 0.16, -a + Math.PI * 0.5, 0);
      leaf.castShadow = castShadow;
      group.add(leaf);
    }

    // 4 lush spherical hydrangea umbels built from real 4-petal sculpted miniature florets
    const umbels: Array<[number, number, number, number]> = [
      [0.0, 0.31, 0.0, 0.148],
      [0.108, 0.23, 0.075, 0.12],
      [-0.102, 0.24, -0.064, 0.122],
      [-0.022, 0.21, 0.104, 0.106],
    ];
    for (const [ux, uy, uz, ur] of umbels) {
      const stem = new THREE.Mesh(unitCyl, stemMat);
      stem.scale.set(0.011, uy, 0.011);
      stem.position.set(ux * 0.6, uy * 0.5, uz * 0.6);
      group.add(stem);

      const uGroup = new THREE.Group();
      uGroup.position.set(ux, uy, uz);

      // Subtle inner leafy core so there are zero see-through gaps between florets
      const core = new THREE.Mesh(unitSphere, floretMats[0]);
      core.scale.set(ur * 0.72, ur * 0.64, ur * 0.72);
      uGroup.add(core);

      const count = 24;
      const upVec = new THREE.Vector3(0, 1, 0);
      const outDir = new THREE.Vector3();
      for (let i = 0; i < count; i++) {
        const phi = Math.acos(1 - (2 * (i + 0.5)) / count);
        const theta = Math.PI * (1 + Math.sqrt(5)) * i;
        const r = ur * (0.82 + rand() * 0.18);
        const fx = Math.sin(phi) * Math.cos(theta) * r;
        const fy = Math.cos(phi) * r * 0.84;
        const fz = Math.sin(phi) * Math.sin(theta) * r;

        const floret = new THREE.Group();
        floret.position.set(fx, fy, fz);
        outDir.set(fx, fy, fz).normalize();
        floret.quaternion.setFromUnitVectors(upVec, outDir);
        floret.rotateY(rand() * Math.PI);

        const fMat = floretMats[i % floretMats.length];
        for (let p = 0; p < 4; p++) {
          const piv = new THREE.Group();
          piv.rotation.y = (p / 4) * Math.PI * 2;
          const pet = new THREE.Mesh(hydPetalGeo, fMat);
          pet.position.set(0, 0, 0.004);
          pet.rotation.x = 1.28;
          piv.add(pet);
          floret.add(piv);
        }
        const eye = new THREE.Mesh(unitSphere, eyeMat);
        eye.scale.setScalar(0.0048);
        floret.add(eye);
        uGroup.add(floret);
      }
      group.add(uGroup);
    }
    return group;
  }

  if (species === 'succulent') {
    const jadeMat = new THREE.MeshStandardMaterial({ color: 0x579c7e, roughness: 0.42 });
    const sageMat = new THREE.MeshStandardMaterial({ color: 0x76b696, roughness: 0.4 });
    const blushTipMat = new THREE.MeshStandardMaterial({ color: 0xc26576, roughness: 0.46 });
    disposables.push(jadeMat, sageMat, blushTipMat);

    const outerSuccGeo = createSucculentLeafGeometry(0.115, 0.056, 0.022);
    const midSuccGeo = createSucculentLeafGeometry(0.088, 0.044, 0.019);
    const innerSuccGeo = createSucculentLeafGeometry(0.062, 0.032, 0.016);
    disposables.push(outerSuccGeo, midSuccGeo, innerSuccGeo);

    const buildRosette = (cx: number, cy: number, cz: number, scale: number) => {
      const rGroup = new THREE.Group();
      rGroup.position.set(cx, cy, cz);
      rGroup.scale.setScalar(scale);

      const rings = [
        { count: 11, tilt: 1.18, y: 0.014, geo: outerSuccGeo, len: 0.115, mat: jadeMat },
        { count: 9, tilt: 0.78, y: 0.028, geo: midSuccGeo, len: 0.088, mat: sageMat },
        { count: 7, tilt: 0.42, y: 0.042, geo: innerSuccGeo, len: 0.062, mat: sageMat },
        { count: 5, tilt: 0.18, y: 0.052, geo: innerSuccGeo, len: 0.045, mat: jadeMat },
      ];
      rings.forEach((ring, rIdx) => {
        for (let i = 0; i < ring.count; i++) {
          const a = (i / ring.count) * Math.PI * 2 + rIdx * 0.48;
          const leafPivot = new THREE.Group();
          leafPivot.rotation.y = a;
          const leaf = new THREE.Mesh(ring.geo, ring.mat);
          leaf.position.set(0.008, ring.y, 0);
          leaf.rotation.z = -ring.tilt;
          if (rIdx === 3) leaf.scale.setScalar(0.72);
          leaf.castShadow = castShadow;
          leafPivot.add(leaf);

          // Crisp dusty-rose pointed mucro tip on every echeveria leaf
          const tipLen = rIdx === 3 ? ring.len * 0.72 : ring.len;
          const tip = new THREE.Mesh(unitCone, blushTipMat);
          tip.position.set(
            0.008 + Math.sin(ring.tilt) * tipLen * 0.96,
            ring.y + Math.cos(ring.tilt) * tipLen * 0.96,
            0,
          );
          tip.rotation.z = -ring.tilt;
          tip.scale.set(0.0065, 0.014, 0.0065);
          leafPivot.add(tip);
          rGroup.add(leafPivot);
        }
      });
      group.add(rGroup);
    };

    buildRosette(0, 0.004, 0, 1.15);
    buildRosette(0.115, 0.0, 0.07, 0.56);
    buildRosette(-0.102, 0.0, -0.075, 0.5);
    return group;
  }

  if (species === 'fern') {
    const frondDeepMat = new THREE.MeshStandardMaterial({
      color: 0x31733a,
      map: leafTex,
      roughness: 0.56,
      side: THREE.DoubleSide,
    });
    const frondFreshMat = new THREE.MeshStandardMaterial({
      color: 0x57a44a,
      map: leafTex,
      roughness: 0.52,
      side: THREE.DoubleSide,
    });
    disposables.push(frondDeepMat, frondFreshMat);

    const pinnaGeo = createCurvedLeafGeometry({
      length: 0.056,
      width: 0.017,
      archOut: 0.014,
      tipDroop: 0.008,
      foldDepth: 0.003,
      taper: 0.85,
      lengthSegments: 4,
      widthSegments: 2,
    });
    disposables.push(pinnaGeo);

    const frondCount = 14;
    for (let f = 0; f < frondCount; f++) {
      const inner = f < 5;
      const a = (f / (inner ? 5 : 9)) * Math.PI * 2 + (inner ? 0.35 : 0) + (rand() - 0.5) * 0.2;
      const len = inner ? 0.28 : 0.38;
      const arcH = inner ? 0.29 : 0.22;
      const fGroup = new THREE.Group();
      fGroup.rotation.y = a;

      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(len * 0.34, arcH * 0.94, 0),
        new THREE.Vector3(len * 0.76, arcH * 0.76, 0),
        new THREE.Vector3(len, arcH * 0.24, 0),
      ]);
      const rachisGeo = createTaperedTubeGeometry(curve, 14, 0.0046, 0.0016, 5);
      disposables.push(rachisGeo);
      const mat = inner ? frondFreshMat : frondDeepMat;
      const rachis = new THREE.Mesh(rachisGeo, mat);
      rachis.castShadow = castShadow;
      fGroup.add(rachis);

      // Paired sculpted pinnate fern blades tapering gracefully along the arching spine
      const pairs = 11;
      for (let p = 1; p <= pairs; p++) {
        const t = 0.14 + (p / pairs) * 0.82;
        const pt = curve.getPointAt(t);
        const tangent = curve.getTangentAt(t);
        const scaleSpan = Math.sin(t * Math.PI) * 1.15 + 0.26;
        for (const side of [-1, 1]) {
          const pinna = new THREE.Mesh(pinnaGeo, mat);
          pinna.position.copy(pt);
          pinna.rotation.set(
            side * 1.26,
            Math.atan2(-tangent.z, tangent.x) - side * 0.28,
            Math.atan2(tangent.y, tangent.x),
          );
          pinna.scale.setScalar(scaleSpan);
          pinna.castShadow = castShadow;
          fGroup.add(pinna);
        }
      }
      group.add(fGroup);
    }
    return group;
  }

  // 'cactus': authentically fluted radial-ribbed desert barrel/columnar cactus with spines & sculpted crown blooms
  const cactusMat = new THREE.MeshStandardMaterial({ color: 0x43844b, roughness: 0.66 });
  const spineMat = new THREE.MeshStandardMaterial({ color: 0xede2c7, roughness: 0.58 });
  const bloomMat = new THREE.MeshStandardMaterial({
    color: 0xea4989,
    map: petalTex,
    roughness: 0.4,
    side: THREE.DoubleSide,
  });
  const stamenMat = new THREE.MeshStandardMaterial({ color: 0xf8cc38, roughness: 0.44 });
  disposables.push(cactusMat, spineMat, bloomMat, stamenMat);

  const cactusPetalGeo = createSculptedPetalGeometry({
    length: 0.036,
    width: 0.015,
    cupDepth: 0.005,
    tipCurl: 0.008,
    widthCurve: 0.9,
    lengthSegments: 5,
    widthSegments: 2,
  });
  disposables.push(cactusPetalGeo);

  const buildCactusBody = (
    cx: number,
    cy: number,
    cz: number,
    radius: number,
    height: number,
    ribs: number,
    tiltZ = 0,
  ) => {
    const cGroup = new THREE.Group();
    cGroup.position.set(cx, cy, cz);
    cGroup.rotation.z = tiltZ;

    const bodyGeo = createFlutedCactusGeometry(radius, height, ribs);
    disposables.push(bodyGeo);
    const body = new THREE.Mesh(bodyGeo, cactusMat);
    body.castShadow = castShadow;
    body.receiveShadow = true;
    cGroup.add(body);

    // Woolly areole dots & fine radiating spines perched neatly along each fluted rib crest
    for (let r = 0; r < ribs; r++) {
      const a = (r / ribs) * Math.PI * 2;
      for (let k = 0; k < 4; k++) {
        const frac = 0.22 + k * 0.21;
        const barrelR = radius * Math.pow(Math.sin(Math.min(1, frac * 0.94 + 0.04) * Math.PI), 0.42) * 1.15;
        const ay = height * frac;
        const dot = new THREE.Mesh(unitSphere, spineMat);
        dot.position.set(Math.cos(a) * barrelR, ay, Math.sin(a) * barrelR);
        dot.scale.setScalar(0.0052);
        cGroup.add(dot);

        // Two tiny radiating needle spines per areole
        for (const spread of [-0.35, 0.35]) {
          const sp = new THREE.Mesh(unitCone, spineMat);
          sp.position.set(
            Math.cos(a) * (barrelR + 0.007),
            ay + spread * 0.005,
            Math.sin(a) * (barrelR + 0.007),
          );
          sp.rotation.set(Math.sin(a) * (1.4 + spread), 0, -Math.cos(a) * (1.4 + spread));
          sp.scale.set(0.0016, 0.018, 0.0016);
          cGroup.add(sp);
        }
      }
    }
    group.add(cGroup);
  };

  buildCactusBody(0, 0, 0, 0.095, 0.27, 9, 0);
  buildCactusBody(0.105, 0, 0.036, 0.056, 0.155, 7, -0.22);
  buildCactusBody(-0.09, 0, -0.048, 0.05, 0.13, 7, 0.2);

  // Crown of vibrant sculpted magenta desert blossoms atop the main cactus
  for (let b = 0; b < 5; b++) {
    const ba = (b / 5) * Math.PI * 2 + 0.35;
    const fGroup = new THREE.Group();
    fGroup.position.set(Math.cos(ba) * 0.034, 0.258, Math.sin(ba) * 0.034);
    fGroup.rotation.set(Math.sin(ba) * 0.26, 0, -Math.cos(ba) * 0.26);

    const stamen = new THREE.Mesh(unitSphere, stamenMat);
    stamen.position.y = 0.006;
    stamen.scale.setScalar(0.011);
    fGroup.add(stamen);
    for (let p = 0; p < 10; p++) {
      const pa = (p / 10) * Math.PI * 2;
      const piv = new THREE.Group();
      piv.rotation.y = pa;
      const pet = new THREE.Mesh(cactusPetalGeo, bloomMat);
      pet.position.set(0, 0, 0.006);
      pet.rotation.x = p % 2 === 0 ? 0.72 : 1.08;
      piv.add(pet);
      fGroup.add(piv);
    }
    group.add(fGroup);
  }
  return group;
}

function buildBonsaiTree(
  species: 'bonsai-pine' | 'bonsai-sakura' | 'bonsai-maple' | 'bonsai-ficus',
  barkMap: THREE.CanvasTexture,
  foliageTex: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture },
  petalTex: THREE.CanvasTexture,
  castShadow: boolean,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const group = new THREE.Group();
  const rand = seededRand(
    species === 'bonsai-pine'
      ? 1001
      : species === 'bonsai-sakura'
        ? 2002
        : species === 'bonsai-maple'
          ? 3003
          : 4004,
  );

  const barkTint =
    species === 'bonsai-pine'
      ? 0x6b513d
      : species === 'bonsai-sakura'
        ? 0x5c3f37
        : species === 'bonsai-maple'
          ? 0x7b624d
          : 0x7d654d;
  const barkMat = new THREE.MeshStandardMaterial({
    color: barkTint,
    map: barkMap,
    roughness: 0.9,
    metalness: 0.02,
  });
  const deadwoodMat = new THREE.MeshStandardMaterial({
    color: 0xc9beae,
    map: barkMap,
    roughness: 0.86,
    metalness: 0.02,
  });
  disposables.push(barkMat, deadwoodMat);

  // Rich 4-tone palette per bonsai species (deep inner shade, core body, mid sunlit, luminous crown highlight)
  const canopyColors: [number, number, number, number] =
    species === 'bonsai-pine'
      ? [0x1c4529, 0x2a633b, 0x3e7d47, 0x5c9b56]
      : species === 'bonsai-sakura'
        ? [0xdc7d9d, 0xf2adc4, 0xfbc8d9, 0xffe8f0]
        : species === 'bonsai-maple'
          ? [0x8b1e14, 0xc2381c, 0xdf6422, 0xf0922e]
          : [0x1d4f27, 0x2f7038, 0x448b44, 0x63aa56];

  const canopyMats = canopyColors.map(
    (hex) =>
      new THREE.MeshStandardMaterial({
        color: hex,
        map: foliageTex.map,
        bumpMap: foliageTex.bumpMap,
        bumpScale: 0.012,
        roughness: species === 'bonsai-ficus' ? 0.44 : 0.78,
        metalness: 0.02,
      }),
  );
  disposables.push(...canopyMats);

  // Sculpted exposed gnarled surface roots (nebari) gripping the moss bed firmly
  for (let r = 0; r < 7; r++) {
    const a = (r / 7) * Math.PI * 2 + 0.25 + (rand() - 0.5) * 0.2;
    const reach = 0.13 + rand() * 0.045;
    const rootCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a) * 0.028, 0.048, Math.sin(a) * 0.028),
      new THREE.Vector3(Math.cos(a) * reach * 0.56, 0.018, Math.sin(a) * reach * 0.62),
      new THREE.Vector3(Math.cos(a) * reach, -0.018, Math.sin(a) * reach * 1.1),
    ]);
    const rootGeo = createTaperedTubeGeometry(rootCurve, 12, 0.026, 0.0055, 7);
    disposables.push(rootGeo);
    const rootMesh = new THREE.Mesh(rootGeo, barkMat);
    rootMesh.castShadow = castShadow;
    group.add(rootMesh);
  }

  // Grand winding S-curved informal upright (moyogi) ancient trunk
  const leanSign = species === 'bonsai-maple' ? -1 : 1;
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, -0.016, -0.01),
    new THREE.Vector3(0.02, 0.11, -0.072 * leanSign),
    new THREE.Vector3(-0.032, 0.24, 0.068 * leanSign),
    new THREE.Vector3(0.028, 0.38, -0.042 * leanSign),
    new THREE.Vector3(0.008, 0.505, 0.018 * leanSign),
  ]);
  const baseRadius = species === 'bonsai-ficus' ? 0.056 : species === 'bonsai-maple' ? 0.04 : 0.048;
  const trunkGeo = createTaperedTubeGeometry(trunkCurve, 30, baseRadius, 0.014, 12);
  disposables.push(trunkGeo);
  const trunkMesh = new THREE.Mesh(trunkGeo, barkMat);
  trunkMesh.castShadow = castShadow;
  trunkMesh.receiveShadow = true;
  group.add(trunkMesh);

  // Authentic bleached deadwood jin accent spike on Black Pine for museum bonsai character
  if (species === 'bonsai-pine') {
    const jinStart = trunkCurve.getPointAt(0.32);
    const jinCurve = new THREE.CatmullRomCurve3([
      jinStart.clone(),
      new THREE.Vector3(jinStart.x + 0.045, jinStart.y + 0.025, jinStart.z - 0.055),
      new THREE.Vector3(jinStart.x + 0.072, jinStart.y + 0.052, jinStart.z - 0.095),
    ]);
    const jinGeo = createTaperedTubeGeometry(jinCurve, 8, 0.012, 0.0022, 6);
    disposables.push(jinGeo);
    const jinMesh = new THREE.Mesh(jinGeo, deadwoodMat);
    jinMesh.castShadow = castShadow;
    group.add(jinMesh);
  }

  // Ficus gets graceful hanging banyan aerial roots dropping straight back into the moss
  if (species === 'bonsai-ficus') {
    const aerialStarts = [0.3, 0.42, 0.5, 0.58, 0.66];
    aerialStarts.forEach((t, idx) => {
      const start = trunkCurve.getPointAt(t);
      const offsetX = idx % 2 === 0 ? 0.06 : -0.052;
      const offsetZ = (idx - 2) * 0.048;
      const aCurve = new THREE.CatmullRomCurve3([
        start.clone(),
        new THREE.Vector3(start.x + offsetX * 0.62, start.y * 0.54, start.z + offsetZ * 0.62),
        new THREE.Vector3(start.x + offsetX, -0.014, start.z + offsetZ),
      ]);
      const aGeo = createTaperedTubeGeometry(aCurve, 12, 0.007, 0.0045, 6);
      disposables.push(aGeo);
      const aMesh = new THREE.Mesh(aGeo, barkMat);
      aMesh.castShadow = castShadow;
      group.add(aMesh);
    });
  }

  // 7 cantilevered sculptural bonsai limbs supporting layered horizontal kumo foliage clouds
  interface BranchSpec {
    t: number;
    mid: [number, number, number];
    tip: [number, number, number];
    padRadius: number;
    padHeight: number;
    rStart: number;
  }
  const branches: BranchSpec[] = [
    {
      t: 0.36,
      mid: [0.05, 0.2, 0.165 * leanSign],
      tip: [0.078, 0.23, 0.27 * leanSign],
      padRadius: 0.132,
      padHeight: 0.058,
      rStart: 0.022,
    },
    {
      t: 0.49,
      mid: [-0.045, 0.275, -0.145 * leanSign],
      tip: [-0.064, 0.305, -0.255 * leanSign],
      padRadius: 0.128,
      padHeight: 0.056,
      rStart: 0.02,
    },
    {
      t: 0.61,
      mid: [0.105, 0.325, -0.055 * leanSign],
      tip: [0.175, 0.355, -0.088 * leanSign],
      padRadius: 0.104,
      padHeight: 0.048,
      rStart: 0.017,
    },
    {
      t: 0.72,
      mid: [-0.082, 0.38, 0.095 * leanSign],
      tip: [-0.142, 0.41, 0.165 * leanSign],
      padRadius: 0.112,
      padHeight: 0.052,
      rStart: 0.016,
    },
    {
      t: 0.82,
      mid: [0.055, 0.435, 0.115 * leanSign],
      tip: [0.092, 0.46, 0.185 * leanSign],
      padRadius: 0.1,
      padHeight: 0.048,
      rStart: 0.014,
    },
    {
      t: 0.9,
      mid: [-0.032, 0.475, -0.095 * leanSign],
      tip: [-0.045, 0.495, -0.165 * leanSign],
      padRadius: 0.102,
      padHeight: 0.048,
      rStart: 0.013,
    },
    {
      t: 0.99,
      mid: [0.012, 0.525, 0.02 * leanSign],
      tip: [0.016, 0.545, 0.014 * leanSign],
      padRadius: 0.145,
      padHeight: 0.064,
      rStart: 0.014,
    },
  ];

  // Organic ruffled botanical foliage cluster geometry (gently perturbed for leafy micro-silhouette)
  const tuftGeo = new THREE.DodecahedronGeometry(1, 1);
  {
    const tPos = tuftGeo.attributes.position as THREE.BufferAttribute;
    const tv = new THREE.Vector3();
    for (let i = 0; i < tPos.count; i++) {
      tv.fromBufferAttribute(tPos, i);
      const ruffle =
        1 +
        0.13 * Math.sin(tv.x * 5.2 + tv.y * 4.1) * Math.cos(tv.z * 5.8 - tv.y * 3.2) +
        0.06 * Math.sin(tv.z * 7.5 + tv.x * 6.3);
      tv.multiplyScalar(ruffle);
      tPos.setXYZ(i, tv.x, tv.y, tv.z);
    }
    tPos.needsUpdate = true;
    tuftGeo.computeVertexNormals();
  }
  const blossomPetalGeo = createSculptedPetalGeometry({
    length: 0.016,
    width: 0.012,
    cupDepth: 0.0025,
    tipCurl: 0.002,
    tipNotch: 0.14,
    lengthSegments: 4,
    widthSegments: 2,
  });
  const petalDropGeo = new THREE.CircleGeometry(0.011, 5);
  disposables.push(tuftGeo, blossomPetalGeo, petalDropGeo);

  const blossomMat =
    species === 'bonsai-sakura'
      ? new THREE.MeshStandardMaterial({
          color: 0xffeaf2,
          map: petalTex,
          roughness: 0.44,
          side: THREE.DoubleSide,
        })
      : species === 'bonsai-maple'
        ? new THREE.MeshStandardMaterial({
            color: 0xf48426,
            map: petalTex,
            roughness: 0.52,
            side: THREE.DoubleSide,
          })
        : null;
  if (blossomMat) disposables.push(blossomMat);

  for (const b of branches) {
    const startPt = trunkCurve.getPointAt(b.t);
    const bCurve = new THREE.CatmullRomCurve3([
      startPt.clone(),
      new THREE.Vector3(b.mid[0], b.mid[1], b.mid[2]),
      new THREE.Vector3(b.tip[0], b.tip[1], b.tip[2]),
    ]);
    const bGeo = createTaperedTubeGeometry(bCurve, 14, b.rStart, 0.0055, 7);
    disposables.push(bGeo);
    const bMesh = new THREE.Mesh(bGeo, barkMat);
    bMesh.castShadow = castShadow;
    group.add(bMesh);

    // Secondary wood fork twig branching slightly beneath the foliage pad for realistic bonsai ramification
    const forkOrigin = bCurve.getPointAt(0.55);
    const forkCurve = new THREE.CatmullRomCurve3([
      forkOrigin.clone(),
      new THREE.Vector3(
        (forkOrigin.x + b.tip[0]) * 0.5 + (rand() - 0.5) * 0.05,
        b.tip[1] - 0.014,
        (forkOrigin.z + b.tip[2]) * 0.5 + (rand() - 0.5) * 0.07,
      ),
    ]);
    const forkGeo = createTaperedTubeGeometry(forkCurve, 6, b.rStart * 0.48, 0.0038, 5);
    disposables.push(forkGeo);
    const forkMesh = new THREE.Mesh(forkGeo, barkMat);
    group.add(forkMesh);

    // Sculpted layered Japanese kumo foliage pad built from 22 smooth multi-tone botanical clusters
    const padGroup = new THREE.Group();
    padGroup.position.set(b.tip[0], b.tip[1] + 0.014, b.tip[2]);

    const tufts = 22;
    for (let i = 0; i < tufts; i++) {
      const tier = i < 4 ? 3 : i < 10 ? 2 : i < 16 ? 1 : 0;
      const a = (i / (tufts - 4)) * Math.PI * 2 + tier * 0.65 + rand() * 0.32;
      const dist =
        tier === 3
          ? b.padRadius * (0.1 + rand() * 0.24)
          : tier === 2
            ? b.padRadius * (0.36 + rand() * 0.34)
            : tier === 1
              ? b.padRadius * (0.58 + rand() * 0.32)
              : b.padRadius * (0.68 + rand() * 0.26);
      const ty =
        tier === 3
          ? b.padHeight * (0.3 + rand() * 0.24)
          : tier === 2
            ? b.padHeight * (0.08 + rand() * 0.24)
            : tier === 1
              ? -b.padHeight * (0.04 + rand() * 0.16)
              : -b.padHeight * (0.18 + rand() * 0.16);
      const matIdx = tier === 3 ? 3 : tier === 2 ? 2 : tier === 1 ? 1 : 0;
      const tuft = new THREE.Mesh(tuftGeo, canopyMats[matIdx]);
      tuft.position.set(Math.cos(a) * dist, ty, Math.sin(a) * dist);
      const sizeScale = tier === 3 ? 0.31 : tier === 2 ? 0.36 : tier === 1 ? 0.33 : 0.28;
      const sx = (sizeScale + rand() * 0.11) * b.padRadius;
      const sy = (sizeScale * 1.08 + rand() * 0.12) * b.padHeight;
      const sz = (sizeScale + rand() * 0.11) * b.padRadius;
      tuft.scale.set(sx, sy, sz);
      tuft.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
      tuft.castShadow = castShadow;
      tuft.receiveShadow = true;
      padGroup.add(tuft);
    }

    // Crisp micro blossom / autumn leaf accents perched on top edges of Sakura & Maple clouds
    if (blossomMat) {
      for (let f = 0; f < 9; f++) {
        const fa = (f / 9) * Math.PI * 2 + rand() * 0.4;
        const fr = b.padRadius * (0.3 + rand() * 0.56);
        const accent = new THREE.Mesh(blossomPetalGeo, blossomMat);
        accent.position.set(Math.cos(fa) * fr, b.padHeight * (0.28 + rand() * 0.22), Math.sin(fa) * fr);
        accent.rotation.set(0.55 + rand() * 0.4, fa, (rand() - 0.5) * 0.5);
        padGroup.add(accent);
      }
    }

    group.add(padGroup);
  }

  // Scattered fallen cherry petals (sakura) or crimson leaves (maple) on the grand moss bed
  if (species === 'bonsai-sakura' || species === 'bonsai-maple') {
    const dropMat = new THREE.MeshStandardMaterial({
      color: species === 'bonsai-sakura' ? 0xf8c3d4 : 0xd64b27,
      roughness: 0.6,
      side: THREE.DoubleSide,
    });
    disposables.push(dropMat);
    for (let i = 0; i < 18; i++) {
      const a = rand() * Math.PI * 2;
      const r = 0.065 + rand() * 0.125;
      const drop = new THREE.Mesh(petalDropGeo, dropMat);
      drop.rotation.x = -Math.PI * 0.5 + (rand() - 0.5) * 0.25;
      drop.rotation.z = rand() * Math.PI * 2;
      drop.position.set(Math.cos(a) * r * 0.85, 0.012, Math.sin(a) * r * 1.15);
      drop.scale.setScalar(species === 'bonsai-maple' ? 1.25 : 0.95);
      group.add(drop);
    }
  }

  return group;
}

export function createDeskGardenRig(options: {
  maxAnisotropy: number;
  isSoftwareGl: boolean;
  initialState?: DeskGardenState;
}): DeskGardenRig {
  const { maxAnisotropy, isSoftwareGl } = options;
  const castShadow = !isSoftwareGl;

  const root = new THREE.Group();
  root.name = 'DeskGardenRig';

  const sharedDisposables: Array<{ dispose: () => void }> = [];
  const potteryTex = createPotteryTexture(maxAnisotropy);
  const soilTex = createSoilTexture(maxAnisotropy);
  const mossTex = createMossTexture(maxAnisotropy);
  const barkTex = createBarkTexture(maxAnisotropy);
  const bonsaiFoliageTex = createBonsaiFoliageTexture(maxAnisotropy);
  const petalTex = createPetalVeinTexture(maxAnisotropy);
  const leafTex = createLeafVeinTexture(maxAnisotropy);
  const shadowTex = createContactShadowTexture();
  sharedDisposables.push(
    potteryTex.map,
    potteryTex.bumpMap,
    soilTex,
    mossTex,
    barkTex,
    bonsaiFoliageTex.map,
    bonsaiFoliageTex.bumpMap,
    petalTex,
    leafTex,
    shadowTex,
  );

  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });
  const hitProxyMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });
  sharedDisposables.push(shadowMat, hitProxyMat);

  const hitProxies: THREE.Mesh[] = [];
  const slots: SlotRuntime[] = [];
  let selectedSlot: GardenSlotIndex | null = null;

  const initialGardenState = options.initialState ?? createDefaultDeskGardenState();
  const initialCenterPlant = initialGardenState.slots[1].plant;
  const initialBonsaiSpecies = isBonsaiSpecies(initialCenterPlant)
    ? (initialCenterPlant as 'bonsai-pine' | 'bonsai-sakura' | 'bonsai-maple' | 'bonsai-ficus')
    : 'bonsai-pine';

  // Realistic 3D dancing stick bug perched cleanly above the grand bonsai apex pad, color-matched to the bonsai
  const stickBugRig: StickBugRig = createStickBugRig({
    castShadow,
    initialSpecies: initialBonsaiSpecies,
  });
  stickBugRig.root.position.set(0.036, 1.46, 0.025);
  stickBugRig.root.scale.setScalar(1.92);
  stickBugRig.setVisible(initialGardenState.stickBugEnabled);

  for (const cfg of DESK_GARDEN_SLOTS) {
    const slotRoot = new THREE.Group();
    slotRoot.position.set(cfg.x, 0, cfg.z);
    root.add(slotRoot);

    // Soft grounded tabletop contact shadow
    const shadowSize = cfg.isCenterBonsai ? 1.92 : 0.64;
    const shadowGeo = new THREE.PlaneGeometry(
      shadowSize,
      shadowSize * (cfg.isCenterBonsai ? 1.24 : 1.0),
    );
    sharedDisposables.push(shadowGeo);
    const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.y = 0.008;
    slotRoot.add(shadowMesh);

    // Subtle warm brass selection halo ring on desk surface
    const ringRadius = cfg.isCenterBonsai ? 0.74 : 0.255;
    const ringGeo = new THREE.RingGeometry(ringRadius, ringRadius + 0.028, 52);
    sharedDisposables.push(ringGeo);
    const selectionRingMat = new THREE.MeshBasicMaterial({
      color: 0xe6c373,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    sharedDisposables.push(selectionRingMat);
    const selectionRing = new THREE.Mesh(ringGeo, selectionRingMat);
    selectionRing.rotation.x = -Math.PI / 2;
    selectionRing.position.y = 0.012;
    if (cfg.isCenterBonsai) {
      selectionRing.scale.set(0.84, 1.15, 1);
    }
    slotRoot.add(selectionRing);

    const vesselAnchor = new THREE.Group();
    slotRoot.add(vesselAnchor);

    const plantAnchor = new THREE.Group();
    slotRoot.add(plantAnchor);

    const swayGroup = new THREE.Group();
    plantAnchor.add(swayGroup);

    // Generous invisible click/tap proxy enveloping pot + canopy
    const proxyHeight = cfg.isCenterBonsai ? 1.66 : 0.82;
    const proxyGeo = new THREE.CylinderGeometry(
      cfg.isCenterBonsai ? 0.64 : 0.28,
      cfg.isCenterBonsai ? 0.64 : 0.28,
      proxyHeight,
      14,
    );
    sharedDisposables.push(proxyGeo);
    const hitProxy = new THREE.Mesh(proxyGeo, hitProxyMat);
    hitProxy.position.y = proxyHeight * 0.5;
    hitProxy.userData.gardenSlotIndex = cfg.index;
    slotRoot.add(hitProxy);
    hitProxies.push(hitProxy);

    slots.push({
      index: cfg.index,
      root: slotRoot,
      vesselAnchor,
      plantAnchor,
      swayGroup,
      hitProxy,
      selectionRing,
      selectionRingMat,
      currentSignature: '',
      bouncePhase: 1,
      selectionAlpha: 0,
      disposables: [],
    });
  }

  const rebuildSlot = (slot: SlotRuntime, slotState: DeskGardenSlotState, animate: boolean) => {
    const signature = `${slotState.plant}:${slotState.glaze}`;
    if (slot.currentSignature === signature) return;
    slot.currentSignature = signature;

    // Detach stick bug safely before clearing the center bonsai slot so it survives species swaps
    if (slot.index === 1 && stickBugRig.root.parent === slot.swayGroup) {
      slot.swayGroup.remove(stickBugRig.root);
    }

    // Cleanly dispose previous vessel & botanical meshes for this slot
    slot.vesselAnchor.clear();
    slot.swayGroup.clear();
    for (const d of slot.disposables) {
      d.dispose();
    }
    slot.disposables = [];

    const glazeSpec = getPotGlazeSpec(slotState.glaze);
    const isCenterBonsai = DESK_GARDEN_SLOTS[slot.index].isCenterBonsai;
    const useBonsaiDish = isCenterBonsai || isBonsaiSpecies(slotState.plant);

    const vessel = useBonsaiDish
      ? buildBonsaiBasin(
          glazeSpec.hex,
          glazeSpec.rimHex,
          glazeSpec.roughness,
          potteryTex.map,
          potteryTex.bumpMap,
          mossTex,
          castShadow,
          slot.disposables,
        )
      : buildStandardFlowerPot(
          glazeSpec.hex,
          glazeSpec.rimHex,
          glazeSpec.roughness,
          potteryTex.map,
          potteryTex.bumpMap,
          soilTex,
          castShadow,
          slot.disposables,
        );

    slot.vesselAnchor.add(vessel.group);
    slot.plantAnchor.position.y = vessel.soilY;

    const bonsaiSpecies = isBonsaiSpecies(slotState.plant)
      ? (slotState.plant as 'bonsai-pine' | 'bonsai-sakura' | 'bonsai-maple' | 'bonsai-ficus')
      : 'bonsai-pine';

    const botanical = useBonsaiDish
      ? buildBonsaiTree(
          bonsaiSpecies,
          barkTex,
          bonsaiFoliageTex,
          petalTex,
          castShadow,
          slot.disposables,
        )
      : buildFlowerPlant(
          slotState.plant,
          slot.index + 1,
          petalTex,
          leafTex,
          castShadow,
          slot.disposables,
        );

    if (useBonsaiDish) {
      botanical.scale.setScalar(2.22);
    } else {
      botanical.scale.setScalar(1.22);
    }

    slot.swayGroup.add(botanical);
    if (slot.index === 1) {
      stickBugRig.setBonsaiSpecies(bonsaiSpecies);
      slot.swayGroup.add(stickBugRig.root);
    }
    slot.bouncePhase = animate ? 0 : 1;
  };

  const applyState = (state: DeskGardenState, animateSlotIndex: GardenSlotIndex | null = null) => {
    for (let i = 0; i < 3; i++) {
      const idx = i as GardenSlotIndex;
      rebuildSlot(slots[idx], state.slots[idx], animateSlotIndex === idx);
    }
    const centerPlant = state.slots[1].plant;
    if (isBonsaiSpecies(centerPlant)) {
      stickBugRig.setBonsaiSpecies(
        centerPlant as 'bonsai-pine' | 'bonsai-sakura' | 'bonsai-maple' | 'bonsai-ficus',
      );
    }
    stickBugRig.setVisible(state.stickBugEnabled);
  };

  const setSelectedSlot = (slotIndex: GardenSlotIndex | null) => {
    selectedSlot = slotIndex;
    for (const slot of slots) {
      if (slot.index !== selectedSlot) {
        slot.selectionAlpha = 0;
        slot.selectionRingMat.opacity = 0;
        slot.selectionRing.visible = false;
      } else {
        slot.selectionAlpha = 0.68;
        slot.selectionRingMat.opacity = 0.68;
        slot.selectionRing.visible = true;
      }
    }
  };

  const triggerStickBugDance = () => {
    stickBugRig.triggerExcitement();
  };

  const petStickBug = (forcedReaction?: StickBugPetReactionKind) => {
    return stickBugRig.pet(forcedReaction);
  };

  const setStickBugHovered = (hovered: boolean) => {
    stickBugRig.setHovered(hovered);
  };

  const getStickBugPetCount = () => stickBugRig.getPetCount();

  const getStickBugReaction = () => stickBugRig.getActiveReaction();

  const update = (dt: number, elapsedSec: number) => {
    const safeDt = Math.min(dt, 0.05);
    for (const slot of slots) {
      // Gentle living interior draft sway
      const phase = elapsedSec * 1.15 + slot.index * 1.9;
      slot.swayGroup.rotation.z = Math.sin(phase) * 0.018;
      slot.swayGroup.rotation.x = Math.cos(phase * 0.78) * 0.012;

      // Tactile springy planting grow-pop when newly planted
      if (slot.bouncePhase < 1) {
        slot.bouncePhase = Math.min(1, slot.bouncePhase + safeDt * 2.6);
        const t = slot.bouncePhase;
        const overshoot = 1 - Math.exp(-6.5 * t) * Math.cos(t * Math.PI * 2.4);
        const scale = Math.max(0.08, overshoot);
        slot.plantAnchor.scale.set(scale, scale, scale);
      } else if (slot.plantAnchor.scale.x !== 1) {
        slot.plantAnchor.scale.set(1, 1, 1);
      }

      // Warm brass selection halo pulse exclusively for the active slot
      if (selectedSlot === slot.index) {
        slot.selectionAlpha += (0.68 - slot.selectionAlpha) * Math.min(1, safeDt * 12);
        const pulse = 0.86 + Math.sin(elapsedSec * 3.4) * 0.14;
        slot.selectionRingMat.opacity = slot.selectionAlpha * pulse;
        slot.selectionRing.visible = true;
      } else if (slot.selectionRing.visible) {
        slot.selectionAlpha = 0;
        slot.selectionRingMat.opacity = 0;
        slot.selectionRing.visible = false;
      }
    }

    stickBugRig.update(safeDt, elapsedSec);
  };

  const dispose = () => {
    stickBugRig.dispose();
    for (const slot of slots) {
      slot.vesselAnchor.clear();
      slot.swayGroup.clear();
      for (const d of slot.disposables) {
        d.dispose();
      }
      slot.disposables = [];
    }
    for (const d of sharedDisposables) {
      d.dispose();
    }
  };

  applyState(initialGardenState, null);

  return {
    root,
    hitProxies,
    stickBugHitProxy: stickBugRig.hitProxy,
    isStickBugActive: () => stickBugRig.isVisible(),
    petStickBug,
    setStickBugHovered,
    getStickBugPetCount,
    getStickBugReaction,
    triggerStickBugDance,
    applyState,
    setSelectedSlot,
    update,
    dispose,
  };
}
