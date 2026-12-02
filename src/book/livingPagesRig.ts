import * as THREE from 'three';
import { BOOK_DIMENSIONS } from './bookMath';
import {
  evaluateLivingPresence,
  evaluateSpotifyBarHeights,
  mapPageCanvasUvToBookSurface,
  mapStickerLocalToPageUv,
  resolveLivingSpreadProfile,
  type CinemaTrackVariant,
  type LivingPageThemeId,
  type LivingSpreadProfile,
  type SpotifyCodeLayout,
} from './livingPagesMath';
import type { LiveAudioFrameMetrics } from './livingPagesAudio';

export interface LivingPagesUpdateParams {
  dt: number;
  elapsedSec: number;
  spreadIndex: number;
  totalLeaves: number;
  openFactor: number;
  leftLeafTurn: number;
  rightLeafTurn: number;
  leftLeafHoverLift: number;
  rightLeafHoverLift: number;
  activeLeavesSettled: boolean;
  isPageAlive: boolean;
  cinemaVariant: CinemaTrackVariant;
  leftPageTex: THREE.Texture | null;
  rightPageTex: THREE.Texture | null;
  audioMetrics: LiveAudioFrameMetrics;
}

export interface LivingPagesRig {
  root: THREE.Group;
  spotifyHitProxy: THREE.Mesh;
  vinylHitProxy: THREE.Mesh;
  disposables: Array<{ dispose: () => void }>;
  update: (params: LivingPagesUpdateParams) => void;
  triggerSpotifyScan: () => void;
  setSpotifyHovered: (hovered: boolean) => void;
  setVinylHovered: (hovered: boolean) => void;
  isSpotifyHitActive: () => boolean;
  isVinylHitActive: () => boolean;
  getPresence: () => number;
  getActiveProfile: () => LivingSpreadProfile | null;
}

// Pre-allocated module-scope scratch math objects (zero GC allocations per frame)
const _upVec = new THREE.Vector3();
const _zRef = new THREE.Vector3(0, 0, 1);
const _xAxis = new THREE.Vector3();
const _zAxis = new THREE.Vector3();
const _basisMat = new THREE.Matrix4();
const _tiltQuat = new THREE.Quaternion();
const _rollQuat = new THREE.Quaternion();
const _xUnit = new THREE.Vector3(1, 0, 0);
const _yUnit = new THREE.Vector3(0, 1, 0);
const _zUnit = new THREE.Vector3(0, 0, 1);
const _tmpColorA = new THREE.Color();
const _tmpColorB = new THREE.Color();

function placeOnCurvedPage(
  target: THREE.Object3D,
  side: 'left' | 'right',
  cx: number,
  cy: number,
  leafIndex: number,
  totalLeaves: number,
  openFactor: number,
  normalLift: number,
  yawAroundNormal: number = 0,
  leafTurnOverride?: number,
  leafHoverLift: number = 0,
  pitchRad: number = 0,
  rollRad: number = 0,
): void {
  const pt = mapPageCanvasUvToBookSurface(
    side,
    cx,
    cy,
    leafIndex,
    totalLeaves,
    openFactor,
    leafTurnOverride,
    leafHoverLift,
  );
  target.position.set(
    pt.x + pt.nx * normalLift,
    pt.y + pt.ny * normalLift,
    pt.z + pt.nz * normalLift,
  );

  _upVec.set(pt.nx, pt.ny, pt.nz).normalize();
  _xAxis.crossVectors(_upVec, _zRef);
  if (_xAxis.lengthSq() < 1e-5) {
    _xAxis.set(1, 0, 0);
  } else {
    _xAxis.normalize();
  }
  _zAxis.crossVectors(_xAxis, _upVec).normalize();
  _basisMat.makeBasis(_xAxis, _upVec, _zAxis);
  target.quaternion.setFromRotationMatrix(_basisMat);

  if (yawAroundNormal !== 0) {
    _tiltQuat.setFromAxisAngle(_yUnit, yawAroundNormal);
    target.quaternion.multiply(_tiltQuat);
  }
  if (pitchRad !== 0) {
    _rollQuat.setFromAxisAngle(_xUnit, pitchRad);
    target.quaternion.multiply(_rollQuat);
  }
  if (rollRad !== 0) {
    _rollQuat.setFromAxisAngle(_zUnit, rollRad);
    target.quaternion.multiply(_rollQuat);
  }
}

function createSoftGlowParticleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255, 252, 240, 1)');
    grad.addColorStop(0.32, 'rgba(255, 232, 185, 0.82)');
    grad.addColorStop(0.7, 'rgba(255, 200, 130, 0.24)');
    grad.addColorStop(1, 'rgba(255, 190, 120, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSoftContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 62);
    grad.addColorStop(0, 'rgba(8, 5, 3, 0.68)');
    grad.addColorStop(0.55, 'rgba(10, 6, 4, 0.34)');
    grad.addColorStop(0.85, 'rgba(10, 6, 4, 0.08)');
    grad.addColorStop(1, 'rgba(10, 6, 4, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createVinylGrooveTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0b0a0e';
    ctx.fillRect(0, 0, 256, 256);
    const cx = 128;
    const cy = 128;

    ctx.save();
    ctx.translate(cx, cy);
    for (const baseAngle of [-0.55, Math.PI - 0.55]) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 126, baseAngle - 0.24, baseAngle + 0.24);
      ctx.closePath();
      ctx.fillStyle = 'rgba(248, 228, 198, 0.22)';
      ctx.fill();
    }
    ctx.restore();

    for (let r = 42; r < 124; r += 2.3) {
      ctx.strokeStyle =
        r > 120
          ? 'rgba(225, 200, 155, 0.42)'
          : r % 12 < 2.3
            ? 'rgba(190, 170, 148, 0.22)'
            : 'rgba(4, 3, 6, 0.90)';
      ctx.lineWidth = 1.05;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStarShape(outerR: number, innerR: number, points: number = 5): THREE.Shape {
  const shape = new THREE.Shape();
  const total = points * 2;
  for (let i = 0; i < total; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i / total) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

function createMothWingGeometry(scale: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(
    0.06 * scale,
    0.12 * scale,
    0.26 * scale,
    0.17 * scale,
    0.31 * scale,
    0.06 * scale,
  );
  shape.bezierCurveTo(
    0.34 * scale,
    -0.02 * scale,
    0.22 * scale,
    -0.09 * scale,
    0.16 * scale,
    -0.08 * scale,
  );
  shape.bezierCurveTo(
    0.21 * scale,
    -0.15 * scale,
    0.14 * scale,
    -0.24 * scale,
    0.05 * scale,
    -0.21 * scale,
  );
  shape.bezierCurveTo(0.02 * scale, -0.18 * scale, 0.01 * scale, -0.07 * scale, 0, 0);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.0035,
    bevelEnabled: true,
    bevelThickness: 0.0012,
    bevelSize: 0.0012,
    bevelSegments: 1,
    curveSegments: 10,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();

  // Normalize UVs across wing span [0..0.34*scale] and chord [-0.24*scale..+0.17*scale]
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  if (pos && uv) {
    const invSpan = 1 / (0.34 * scale);
    const invChord = 1 / (0.41 * scale);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const u = Math.max(0, Math.min(1, x * invSpan));
      const v = Math.max(0, Math.min(1, (-z + 0.24 * scale) * invChord));
      uv.setXY(i, u, v);
    }
    uv.needsUpdate = true;
  }
  return geo;
}

function createMothWingPatternTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const baseGrad = ctx.createLinearGradient(0, 48, size, 64);
    baseGrad.addColorStop(0, '#fff9ec');
    baseGrad.addColorStop(0.66, '#f2dcad');
    baseGrad.addColorStop(0.88, '#8a623c');
    baseGrad.addColorStop(1, '#2b1b12');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, size, size);

    const costaGrad = ctx.createLinearGradient(0, 0, 0, 22);
    costaGrad.addColorStop(0, 'rgba(32, 18, 12, 0.82)');
    costaGrad.addColorStop(1, 'rgba(32, 18, 12, 0)');
    ctx.fillStyle = costaGrad;
    ctx.fillRect(0, 0, size, 22);

    ctx.strokeStyle = 'rgba(46, 26, 14, 0.44)';
    ctx.lineWidth = 1.25;
    const veinTargets: Array<[number, number, number, number]> = [
      [52, 22, 122, 14],
      [58, 36, 126, 34],
      [62, 50, 124, 56],
      [54, 66, 114, 76],
      [44, 80, 96, 98],
      [30, 92, 68, 118],
      [18, 98, 38, 124],
    ];
    for (const [cx, cy, tx, ty] of veinTargets) {
      ctx.beginPath();
      ctx.moveTo(2, 52);
      ctx.quadraticCurveTo(cx, cy, tx, ty);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(42, 24, 14, 0.5)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(104, 8);
    ctx.quadraticCurveTo(116, 56, 74, 122);
    ctx.stroke();

    const drawOcellus = (ox: number, oy: number, r: number) => {
      ctx.fillStyle = '#24140e';
      ctx.beginPath();
      ctx.arc(ox, oy, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#e69d38';
      ctx.beginPath();
      ctx.arc(ox, oy, r * 0.72, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#180d09';
      ctx.beginPath();
      ctx.arc(ox + r * 0.08, oy, r * 0.44, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#fff9ec';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(ox - r * 0.08, oy - r * 0.06, r * 0.34, Math.PI * 0.85, Math.PI * 1.65);
      ctx.stroke();
    };
    drawOcellus(72, 42, 12.5);
    drawOcellus(44, 88, 9);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface MothActor {
  group: THREE.Group;
  leftWingPivot: THREE.Group;
  rightWingPivot: THREE.Group;
  shadowMesh: THREE.Mesh;
}

function buildArticulatedMoth(
  wingGeo: THREE.BufferGeometry,
  wingMat: THREE.MeshStandardMaterial,
  bodyMat: THREE.MeshStandardMaterial,
  accentMat: THREE.MeshStandardMaterial,
  shadowGeo: THREE.BufferGeometry,
  shadowMat: THREE.MeshBasicMaterial,
  disposables: Array<{ dispose: () => void }>,
): MothActor {
  const group = new THREE.Group();

  const thoraxGeo = new THREE.CapsuleGeometry(0.013, 0.054, 6, 10);
  thoraxGeo.rotateX(Math.PI / 2);
  disposables.push(thoraxGeo);
  group.add(new THREE.Mesh(thoraxGeo, bodyMat));

  const headGeo = new THREE.SphereGeometry(0.012, 10, 8);
  disposables.push(headGeo);
  const head = new THREE.Mesh(headGeo, bodyMat);
  head.position.set(0, 0.004, -0.036);
  group.add(head);

  const antGeo = new THREE.CylinderGeometry(0.0014, 0.0022, 0.034, 6);
  disposables.push(antGeo);
  for (const sign of [-1, 1]) {
    const ant = new THREE.Mesh(antGeo, accentMat);
    ant.position.set(sign * 0.009, 0.012, -0.048);
    ant.rotation.z = -sign * 0.42;
    ant.rotation.x = 0.55;
    group.add(ant);
  }

  const leftWingPivot = new THREE.Group();
  leftWingPivot.position.set(-0.008, 0.004, -0.006);
  const leftWing = new THREE.Mesh(wingGeo, wingMat);
  leftWing.scale.x = -1;
  leftWingPivot.add(leftWing);
  group.add(leftWingPivot);

  const rightWingPivot = new THREE.Group();
  rightWingPivot.position.set(0.008, 0.004, -0.006);
  const rightWing = new THREE.Mesh(wingGeo, wingMat);
  rightWingPivot.add(rightWing);
  group.add(rightWingPivot);

  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.renderOrder = 3;

  return { group, leftWingPivot, rightWingPivot, shadowMesh };
}

interface FloatingNoteActor {
  group: THREE.Group;
  headMat: THREE.MeshStandardMaterial;
  stemMat: THREE.MeshStandardMaterial;
  phaseOffset: number;
}

function buildCompositeMusicalNote(
  noteHeadGeo: THREE.BufferGeometry,
  stemGeo: THREE.BufferGeometry,
  flagGeo: THREE.BufferGeometry,
  disposables: Array<{ dispose: () => void }>,
  phaseOffset: number,
): FloatingNoteActor {
  const group = new THREE.Group();
  const pitchGroup = new THREE.Group();
  // Tilt back so head, stem & flag are clearly legible from BOTH overhead Reading and Studio views
  pitchGroup.rotation.x = -0.68;
  group.add(pitchGroup);

  const headMat = new THREE.MeshStandardMaterial({
    color: 0xf6c458,
    emissive: 0xc97c1e,
    emissiveIntensity: 0.36,
    roughness: 0.28,
    metalness: 0.35,
    transparent: true,
    opacity: 0.96,
  });
  const stemMat = new THREE.MeshStandardMaterial({
    color: 0xfbe5b2,
    emissive: 0xb5721e,
    emissiveIntensity: 0.26,
    roughness: 0.48,
    metalness: 0.25,
    transparent: true,
    opacity: 0.96,
  });
  disposables.push(headMat, stemMat);

  const head = new THREE.Mesh(noteHeadGeo, headMat);
  head.rotation.z = -0.34;
  head.scale.set(1.28, 0.82, 0.95);
  pitchGroup.add(head);

  const stem = new THREE.Mesh(stemGeo, stemMat);
  stem.position.set(0.019, 0.042, 0);
  pitchGroup.add(stem);

  const flag = new THREE.Mesh(flagGeo, headMat);
  flag.position.set(0.02, 0.078, 0);
  pitchGroup.add(flag);

  return { group, headMat, stemMat, phaseOffset };
}

function createCurvedAuraGrid(segX: number, segZ: number): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const vertCount = (segX + 1) * (segZ + 1);
  const pos = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  for (let iz = 0; iz <= segZ; iz++) {
    for (let ix = 0; ix <= segX; ix++) {
      const idx = iz * (segX + 1) + ix;
      uvs[idx * 2] = ix / segX;
      uvs[idx * 2 + 1] = iz / segZ;
    }
  }
  const indices: number[] = [];
  for (let iz = 0; iz < segZ; iz++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iz * (segX + 1) + ix;
      const b = a + 1;
      const c = a + (segX + 1);
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

function updateCurvedAuraGrid(
  geo: THREE.BufferGeometry,
  side: 'left' | 'right',
  segX: number,
  segZ: number,
  leafIndex: number,
  totalLeaves: number,
  openFactor: number,
  leafTurn: number,
  normalLift: number,
  leafHoverLift: number = 0,
): void {
  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  for (let iz = 0; iz <= segZ; iz++) {
    const cy = iz / segZ;
    for (let ix = 0; ix <= segX; ix++) {
      const cx = ix / segX;
      const idx = iz * (segX + 1) + ix;
      const pt = mapPageCanvasUvToBookSurface(
        side,
        cx,
        cy,
        leafIndex,
        totalLeaves,
        openFactor,
        leafTurn,
        leafHoverLift,
      );
      posAttr.setXYZ(
        idx,
        pt.x + pt.nx * normalLift,
        pt.y + pt.ny * normalLift,
        pt.z + pt.nz * normalLift,
      );
    }
  }
  posAttr.needsUpdate = true;
}

function updateCurvedStickerGrid(
  geo: THREE.BufferGeometry,
  sc: SpotifyCodeLayout,
  widthWorld: number,
  heightWorld: number,
  segX: number,
  segZ: number,
  leafIndex: number,
  totalLeaves: number,
  openFactor: number,
  leafTurn: number,
  leafHoverLift: number,
  normalLift: number,
): void {
  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  for (let iz = 0; iz <= segZ; iz++) {
    const lz = (iz / segZ - 0.5) * heightWorld;
    for (let ix = 0; ix <= segX; ix++) {
      const lx = (ix / segX - 0.5) * widthWorld;
      const idx = iz * (segX + 1) + ix;
      const uv = mapStickerLocalToPageUv(sc, lx, lz);
      const pt = mapPageCanvasUvToBookSurface(
        sc.side,
        uv.cx,
        uv.cy,
        leafIndex,
        totalLeaves,
        openFactor,
        leafTurn,
        leafHoverLift,
      );
      posAttr.setXYZ(
        idx,
        pt.x + pt.nx * normalLift,
        pt.y + pt.ny * normalLift,
        pt.z + pt.nz * normalLift,
      );
    }
  }
  posAttr.needsUpdate = true;
}

const LIVING_PAGE_AURA_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const LIVING_PAGE_AURA_FRAG = `
  uniform float uTime;
  uniform float uPresence;
  uniform float uBass;
  uniform float uHigh;
  uniform float uHasSource;
  uniform vec2 uSourceUv;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  varying vec2 vUv;

  void main() {
    float edgeX = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
    float edgeY = smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.92, vUv.y);
    float pageMask = edgeX * edgeY;

    float w1 = sin(vUv.x * 8.0 + uTime * 1.25 + sin(vUv.y * 5.0 - uTime * 0.85));
    float w2 = cos(vUv.y * 8.5 - uTime * 1.1 + cos(vUv.x * 6.0 + uTime * 0.75));
    float aurora = smoothstep(-0.15, 0.95, (w1 + w2) * 0.5);

    // Subtle concentric soundwave ripples from Spotify Code, Vinyl LP, or Trumpet
    float d = distance(vUv, uSourceUv);
    float ringWave = 0.5 + 0.5 * sin(d * 36.0 - uTime * 6.4);
    float ringEnv = exp(-d * 3.6) * pow(ringWave, 3.5) * uHasSource * (0.35 + uBass * 0.85);

    float borderRim = (1.0 - smoothstep(0.03, 0.18, min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y))));
    float intensity = (aurora * (0.045 + uHigh * 0.05) + borderRim * 0.045 + ringEnv * 0.24) * pageMask * uPresence;

    vec3 col = mix(uColorA, uColorB, clamp(aurora * 0.6 + ringEnv * 0.55, 0.0, 1.0));
    gl_FragColor = vec4(col, clamp(intensity, 0.0, 0.19));
  }
`;

export function createLivingPagesRig(): LivingPagesRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const root = new THREE.Group();
  root.name = 'living-pages-rig';

  // Warm atmospheric point light hovering above the open spread
  const pageGlowLight = new THREE.PointLight(0xf3b85a, 0, 3.6, 1.6);
  pageGlowLight.castShadow = false;
  pageGlowLight.position.set(0, 0.68, 0.04);
  root.add(pageGlowLight);

  const glowSpriteTex = createSoftGlowParticleTexture();
  const shadowTex = createSoftContactShadowTexture();
  const sharedShadowGeo = new THREE.PlaneGeometry(1, 1);
  sharedShadowGeo.rotateX(-Math.PI / 2);
  const sharedMothShadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  disposables.push(glowSpriteTex, shadowTex, sharedShadowGeo, sharedMothShadowMat);

  // ============================================================================
  // 1. CURVED GLSL LIVING-PAGE AURA & SOUNDWAVE RIPPLE SHADER SURFACES
  // ============================================================================
  const AURA_SEG_X = 14;
  const AURA_SEG_Z = 10;
  const leftAuraGeo = createCurvedAuraGrid(AURA_SEG_X, AURA_SEG_Z);
  const rightAuraGeo = createCurvedAuraGrid(AURA_SEG_X, AURA_SEG_Z);

  const createAuraMat = () =>
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPresence: { value: 0 },
        uBass: { value: 0 },
        uHigh: { value: 0 },
        uHasSource: { value: 0 },
        uSourceUv: { value: new THREE.Vector2(0.5, 0.5) },
        uColorA: { value: new THREE.Color(0xf4b660) },
        uColorB: { value: new THREE.Color(0x2ee578) },
      },
      vertexShader: LIVING_PAGE_AURA_VERT,
      fragmentShader: LIVING_PAGE_AURA_FRAG,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

  const leftAuraMat = createAuraMat();
  const rightAuraMat = createAuraMat();
  disposables.push(leftAuraGeo, rightAuraGeo, leftAuraMat, rightAuraMat);

  const leftAuraMesh = new THREE.Mesh(leftAuraGeo, leftAuraMat);
  const rightAuraMesh = new THREE.Mesh(rightAuraGeo, rightAuraMat);
  leftAuraMesh.frustumCulled = false;
  rightAuraMesh.frustumCulled = false;
  leftAuraMesh.renderOrder = 2;
  rightAuraMesh.renderOrder = 2;
  root.add(leftAuraMesh, rightAuraMesh);

  // ============================================================================
  // 2. 3D SPOTIFY CODE SCANNER & 23-BAR REAL-TIME FFT HOLOGRAM
  // ============================================================================
  const spotifyAnchor = new THREE.Group();
  root.add(spotifyAnchor);

  const hitGeo = new THREE.BoxGeometry(1, 1, 1);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  disposables.push(hitGeo, hitMat);
  const spotifyHitProxy = new THREE.Mesh(hitGeo, hitMat);
  spotifyHitProxy.name = 'spotify-code-hit-proxy';
  spotifyAnchor.add(spotifyHitProxy);

  const bracketGeo = new THREE.BufferGeometry();
  bracketGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(16 * 3), 3));
  const bracketMat = new THREE.LineBasicMaterial({
    color: 0x2ee578,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  disposables.push(bracketGeo, bracketMat);
  const spotifyCornerBrackets = new THREE.LineSegments(bracketGeo, bracketMat);
  spotifyCornerBrackets.frustumCulled = false;
  spotifyAnchor.add(spotifyCornerBrackets);

  const FRAME_EDGE_SEGS_X = 10;
  const FRAME_EDGE_SEGS_Z = 2;
  const FRAME_LOOP_VERTS = (FRAME_EDGE_SEGS_X + FRAME_EDGE_SEGS_Z) * 2;
  const frameGeo = new THREE.BufferGeometry();
  frameGeo.setAttribute(
    'position',
    new THREE.BufferAttribute(new Float32Array(FRAME_LOOP_VERTS * 3), 3),
  );
  const frameMat = new THREE.LineBasicMaterial({
    color: 0x2ee578,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  disposables.push(frameGeo, frameMat);
  const spotifyFrameLoop = new THREE.LineLoop(frameGeo, frameMat);
  spotifyFrameLoop.frustumCulled = false;
  spotifyAnchor.add(spotifyFrameLoop);

  // Curved dark smoked-glass plinth & glow conforming dynamically to the lifting/curling paper surface
  const PLINTH_SEG_X = 10;
  const PLINTH_SEG_Z = 2;
  const smokedPlinthGeo = createCurvedAuraGrid(PLINTH_SEG_X, PLINTH_SEG_Z);
  const smokedPlinthMat = new THREE.MeshBasicMaterial({
    color: 0x070a09,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const GLOW_SEG_X = 8;
  const GLOW_SEG_Z = 2;
  const baseGlowGeo = createCurvedAuraGrid(GLOW_SEG_X, GLOW_SEG_Z);
  const baseGlowMat = new THREE.MeshBasicMaterial({
    map: glowSpriteTex,
    color: 0x2ee578,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  disposables.push(smokedPlinthGeo, smokedPlinthMat, baseGlowGeo, baseGlowMat);
  const spotifySmokedPlinth = new THREE.Mesh(smokedPlinthGeo, smokedPlinthMat);
  spotifySmokedPlinth.frustumCulled = false;
  const spotifyBaseGlow = new THREE.Mesh(baseGlowGeo, baseGlowMat);
  spotifyBaseGlow.frustumCulled = false;
  spotifyAnchor.add(spotifySmokedPlinth, spotifyBaseGlow);

  // Sculpted 4-part 3D Spotify acoustic medallion
  const medallionGroup = new THREE.Group();
  const coinGeo = new THREE.CylinderGeometry(0.48, 0.52, 0.014, 24);
  const coinMat = new THREE.MeshStandardMaterial({
    color: 0x0f2619,
    emissive: 0x24b85e,
    emissiveIntensity: 0.38,
    roughness: 0.32,
    metalness: 0.28,
  });
  const waveArcMat = new THREE.MeshStandardMaterial({
    color: 0xfff8eb,
    emissive: 0xf4b848,
    emissiveIntensity: 0.32,
    roughness: 0.26,
    metalness: 0.2,
  });
  disposables.push(coinGeo, coinMat, waveArcMat);
  const coinMesh = new THREE.Mesh(coinGeo, coinMat);
  coinMesh.position.y = 0.007;
  medallionGroup.add(coinMesh);

  const waveArcMeshes: THREE.Mesh[] = [];
  const arcRadii = [0.2, 0.29, 0.38];
  for (let i = 0; i < 3; i++) {
    const arcGeo = new THREE.TorusGeometry(arcRadii[i], 0.032, 8, 16, Math.PI * 0.58);
    arcGeo.rotateX(-Math.PI / 2);
    arcGeo.rotateY(Math.PI * 0.21);
    disposables.push(arcGeo);
    const arcMesh = new THREE.Mesh(arcGeo, waveArcMat);
    arcMesh.position.set(0, 0.016, 0.055 - i * 0.028);
    waveArcMeshes.push(arcMesh);
    medallionGroup.add(arcMesh);
  }
  spotifyAnchor.add(medallionGroup);

  // 23 Sculpted 3D Spotify Barcode Bars (jewel-saturated color, architectural relief)
  const BAR_COUNT = 23;
  const barUnitGeo = new THREE.BoxGeometry(1, 1, 1);
  barUnitGeo.translate(0, 0.5, 0);
  const barCapGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
  barCapGeo.rotateX(Math.PI / 2);
  disposables.push(barUnitGeo, barCapGeo);

  const spotifyBarsGroup = new THREE.Group();
  spotifyAnchor.add(spotifyBarsGroup);

  const spotifyBarMeshes: Array<{
    group: THREE.Group;
    stem: THREE.Mesh;
    cap: THREE.Mesh;
    mat: THREE.MeshStandardMaterial;
  }> = [];

  for (let i = 0; i < BAR_COUNT; i++) {
    const barMat = new THREE.MeshStandardMaterial({
      color: 0x2ee578,
      emissive: 0x188c46,
      emissiveIntensity: 0.34,
      roughness: 0.32,
      metalness: 0.22,
    });
    disposables.push(barMat);

    const g = new THREE.Group();
    const stem = new THREE.Mesh(barUnitGeo, barMat);
    const cap = new THREE.Mesh(barCapGeo, barMat);
    g.add(stem, cap);
    spotifyBarsGroup.add(g);
    spotifyBarMeshes.push({ group: g, stem, cap, mat: barMat });
  }

  // Sweeping razor-crisp optical laser scan beam across the Spotify Code
  const scanBeamGroup = new THREE.Group();
  const scanCoreGeo = new THREE.BoxGeometry(0.0045, 0.024, 1.06);
  const scanCoreMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0,
  });
  const scanSheetGeo = new THREE.PlaneGeometry(0.028, 1.08);
  scanSheetGeo.rotateX(-Math.PI / 2);
  const scanSheetMat = new THREE.MeshBasicMaterial({
    color: 0x80e5ff,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  disposables.push(scanCoreGeo, scanCoreMat, scanSheetGeo, scanSheetMat);
  const scanCore = new THREE.Mesh(scanCoreGeo, scanCoreMat);
  scanCore.position.y = 0.024;
  const scanSheet = new THREE.Mesh(scanSheetGeo, scanSheetMat);
  scanSheet.position.y = 0.008;
  scanBeamGroup.add(scanCore, scanSheet);
  spotifyAnchor.add(scanBeamGroup);

  // ============================================================================
  // 3. FLOATING 3D MUSICAL NOTES POOL (10 composite eighth notes tilted for top & side legibility)
  // ============================================================================
  const notesGroup = new THREE.Group();
  root.add(notesGroup);

  const noteHeadGeo = new THREE.SphereGeometry(0.021, 12, 10);
  const noteStemGeo = new THREE.CylinderGeometry(0.0032, 0.0032, 0.08, 8);
  const flagShape = new THREE.Shape();
  flagShape.moveTo(0, 0);
  flagShape.quadraticCurveTo(0.036, -0.008, 0.032, -0.044);
  flagShape.quadraticCurveTo(0.016, -0.022, 0, -0.016);
  flagShape.closePath();
  const noteFlagGeo = new THREE.ExtrudeGeometry(flagShape, { depth: 0.0032, bevelEnabled: false });
  disposables.push(noteHeadGeo, noteStemGeo, noteFlagGeo);

  const NOTE_POOL_SIZE = 10;
  const noteActors: FloatingNoteActor[] = [];
  for (let i = 0; i < NOTE_POOL_SIZE; i++) {
    const actor = buildCompositeMusicalNote(
      noteHeadGeo,
      noteStemGeo,
      noteFlagGeo,
      disposables,
      i / NOTE_POOL_SIZE,
    );
    notesGroup.add(actor.group);
    noteActors.push(actor);
  }

  // ============================================================================
  // 4. SPREAD-SPECIFIC SIGNATURE 3D DIORAMAS (CLEAN, SCULPTED, ALIGNED)
  // ============================================================================
  const brassAccentMat = new THREE.MeshStandardMaterial({
    color: 0xf0c665,
    emissive: 0x7a5010,
    emissiveIntensity: 0.24,
    roughness: 0.28,
    metalness: 0.65,
  });
  disposables.push(brassAccentMat);

  // Face-up 5-pointed beveled 3D star geometry (rotated into XZ plane so all 5 points show from overhead!)
  const starGeo = new THREE.ExtrudeGeometry(createStarShape(0.056, 0.025, 5), {
    depth: 0.011,
    bevelEnabled: true,
    bevelThickness: 0.0035,
    bevelSize: 0.0025,
    bevelSegments: 1,
  });
  starGeo.center();
  starGeo.rotateX(-Math.PI / 2);
  starGeo.computeVertexNormals();

  const warmStarMat = new THREE.MeshStandardMaterial({
    color: 0xf7be45,
    emissive: 0xa8620e,
    emissiveIntensity: 0.32,
    roughness: 0.34,
    metalness: 0.35,
  });
  const skyStarMat = new THREE.MeshStandardMaterial({
    color: 0x6ac8ff,
    emissive: 0x175a94,
    emissiveIntensity: 0.32,
    roughness: 0.34,
    metalness: 0.32,
  });
  disposables.push(starGeo, warmStarMat, skyStarMat);

  // --- 4A. SPREAD 2 («Кинодневник»): Interactive Dual-Track Vinyl LP + 35mm Film-Gate + Ukulele Ripples ---
  const cinemaGroup = new THREE.Group();
  root.add(cinemaGroup);

  const vinylShadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  disposables.push(vinylShadowMat);
  const vinylShadowMesh = new THREE.Mesh(sharedShadowGeo, vinylShadowMat);
  vinylShadowMesh.renderOrder = 3;
  cinemaGroup.add(vinylShadowMesh);

  const vinylAnchor = new THREE.Group();
  const VINYL_R = 0.145;
  const vinylHitGeo = new THREE.CylinderGeometry(VINYL_R * 1.18, VINYL_R * 1.18, 0.08, 18);
  const vinylHitProxy = new THREE.Mesh(vinylHitGeo, hitMat);
  vinylHitProxy.name = 'cinema-vinyl-hit-proxy';
  vinylHitProxy.position.y = 0.02;
  vinylAnchor.add(vinylHitProxy);

  const vinylTex = createVinylGrooveTexture();
  const vinylDiscGeo = new THREE.CylinderGeometry(VINYL_R, VINYL_R, 0.009, 36);
  const vinylDiscMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: vinylTex,
    roughness: 0.4,
    metalness: 0.16,
  });
  const vinylRimGeo = new THREE.TorusGeometry(VINYL_R, 0.0042, 8, 36);
  vinylRimGeo.rotateX(Math.PI / 2);
  const vinylHoverRingGeo = new THREE.TorusGeometry(VINYL_R * 1.1, 0.0036, 8, 36);
  vinylHoverRingGeo.rotateX(Math.PI / 2);
  const vinylHoverRingMat = new THREE.MeshBasicMaterial({
    color: 0xffdf8e,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const vinylLabelGeo = new THREE.CylinderGeometry(VINYL_R * 0.34, VINYL_R * 0.34, 0.011, 24);
  const vinylLabelMat = new THREE.MeshStandardMaterial({
    color: 0xd44332,
    emissive: 0x6e1b10,
    emissiveIntensity: 0.28,
    roughness: 0.56,
    metalness: 0.08,
  });
  const vinylGoldRingGeo = new THREE.TorusGeometry(VINYL_R * 0.27, 0.0032, 8, 24);
  vinylGoldRingGeo.rotateX(Math.PI / 2);
  const spindleGeo = new THREE.CylinderGeometry(0.007, 0.009, 0.026, 12);
  const armPostGeo = new THREE.CylinderGeometry(0.013, 0.016, 0.03, 12);
  const armTubeGeo = new THREE.CylinderGeometry(0.0032, 0.0032, VINYL_R * 0.92, 8);
  armTubeGeo.rotateZ(Math.PI / 2);
  const headshellGeo = new THREE.BoxGeometry(0.022, 0.009, 0.014);
  disposables.push(
    vinylHitGeo,
    vinylTex,
    vinylDiscGeo,
    vinylDiscMat,
    vinylRimGeo,
    vinylHoverRingGeo,
    vinylHoverRingMat,
    vinylLabelGeo,
    vinylLabelMat,
    vinylGoldRingGeo,
    spindleGeo,
    armPostGeo,
    armTubeGeo,
    headshellGeo,
  );

  const vinylPlatter = new THREE.Group();
  vinylPlatter.add(new THREE.Mesh(vinylDiscGeo, vinylDiscMat));
  vinylPlatter.add(new THREE.Mesh(vinylRimGeo, brassAccentMat));
  vinylPlatter.add(new THREE.Mesh(vinylLabelGeo, vinylLabelMat));
  const labelRing = new THREE.Mesh(vinylGoldRingGeo, brassAccentMat);
  labelRing.position.y = 0.006;
  vinylPlatter.add(labelRing);
  const spindle = new THREE.Mesh(spindleGeo, brassAccentMat);
  spindle.position.y = 0.01;
  vinylPlatter.add(spindle);
  vinylAnchor.add(vinylPlatter);

  const vinylHoverRing = new THREE.Mesh(vinylHoverRingGeo, vinylHoverRingMat);
  vinylHoverRing.position.y = 0.005;
  vinylAnchor.add(vinylHoverRing);

  const tonearmGroup = new THREE.Group();
  tonearmGroup.position.set(VINYL_R * 1.05, 0.01, -VINYL_R * 0.54);
  tonearmGroup.add(new THREE.Mesh(armPostGeo, brassAccentMat));
  const armPivot = new THREE.Group();
  armPivot.rotation.y = -0.56;
  const armTube = new THREE.Mesh(armTubeGeo, brassAccentMat);
  armTube.position.set(-VINYL_R * 0.43, 0.012, 0);
  const headshell = new THREE.Mesh(headshellGeo, vinylLabelMat);
  headshell.position.set(-VINYL_R * 0.86, 0.009, 0.005);
  headshell.rotation.y = 0.28;
  armPivot.add(armTube, headshell);
  tonearmGroup.add(armPivot);
  vinylAnchor.add(tonearmGroup);
  cinemaGroup.add(vinylAnchor);

  // Ukulele soundhole acoustic ripples
  const ukuleleAnchor = new THREE.Group();
  const ukeRingGeo = new THREE.TorusGeometry(0.085, 0.0042, 8, 28);
  ukeRingGeo.rotateX(Math.PI / 2);
  const ukeRingMatA = new THREE.MeshBasicMaterial({
    color: 0xf7ca74,
    transparent: true,
    opacity: 0.45,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const ukeRingMatB = ukeRingMatA.clone();
  disposables.push(ukeRingGeo, ukeRingMatA, ukeRingMatB);
  const ukeRingA = new THREE.Mesh(ukeRingGeo, ukeRingMatA);
  const ukeRingB = new THREE.Mesh(ukeRingGeo, ukeRingMatB);
  ukuleleAnchor.add(ukeRingA, ukeRingB);
  cinemaGroup.add(ukuleleAnchor);

  // Subtle warm golden window halo (no pyramid cone or misaligned wireframe gate)
  const sunsetGlowMat = new THREE.MeshBasicMaterial({
    map: glowSpriteTex,
    color: 0xffcf75,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sunsetGlowMesh = new THREE.Mesh(sharedShadowGeo, sunsetGlowMat);
  sunsetGlowMesh.renderOrder = 3;
  disposables.push(sunsetGlowMat);
  cinemaGroup.add(sunsetGlowMesh);

  // --- 4B. SPREAD 3 («Оборотень»): 3 Patterned Saturniid Moths + Cratered Harvest Moon + Lunar Bracelet ---
  const werewolfGroup = new THREE.Group();
  root.add(werewolfGroup);

  const mothWingGeo = createMothWingGeometry(0.92);
  const mothWingTex = createMothWingPatternTexture();
  const goldMothWingMat = new THREE.MeshStandardMaterial({
    map: mothWingTex,
    color: 0xffdc8a,
    emissive: 0x6b3e0c,
    emissiveIntensity: 0.2,
    roughness: 0.48,
    metalness: 0.16,
    side: THREE.DoubleSide,
  });
  const darkMothWingMat = new THREE.MeshStandardMaterial({
    map: mothWingTex,
    color: 0xa68370,
    emissive: 0x3b210c,
    emissiveIntensity: 0.16,
    roughness: 0.56,
    metalness: 0.12,
    side: THREE.DoubleSide,
  });
  const emeraldMothWingMat = new THREE.MeshStandardMaterial({
    map: mothWingTex,
    color: 0x92f7b8,
    emissive: 0x14522d,
    emissiveIntensity: 0.22,
    roughness: 0.44,
    metalness: 0.16,
    side: THREE.DoubleSide,
  });
  const mothBodyMat = new THREE.MeshStandardMaterial({
    color: 0x241914,
    roughness: 0.88,
    metalness: 0.05,
  });
  disposables.push(
    mothWingGeo,
    mothWingTex,
    goldMothWingMat,
    darkMothWingMat,
    emeraldMothWingMat,
    mothBodyMat,
  );

  const werewolfGoldMoth = buildArticulatedMoth(
    mothWingGeo,
    goldMothWingMat,
    mothBodyMat,
    brassAccentMat,
    sharedShadowGeo,
    sharedMothShadowMat,
    disposables,
  );
  const werewolfDarkMoth = buildArticulatedMoth(
    mothWingGeo,
    darkMothWingMat,
    mothBodyMat,
    brassAccentMat,
    sharedShadowGeo,
    sharedMothShadowMat,
    disposables,
  );
  const werewolfEmeraldMoth = buildArticulatedMoth(
    mothWingGeo,
    emeraldMothWingMat,
    mothBodyMat,
    brassAccentMat,
    sharedShadowGeo,
    sharedMothShadowMat,
    disposables,
  );
  werewolfGroup.add(
    werewolfGoldMoth.group,
    werewolfGoldMoth.shadowMesh,
    werewolfDarkMoth.group,
    werewolfDarkMoth.shadowMesh,
    werewolfEmeraldMoth.group,
    werewolfEmeraldMoth.shadowMesh,
  );

  // Soft amber corona + delicate golden halo framing the printed ochre moon craters (keeps real artwork 100% visible)
  const amberMoonAnchor = new THREE.Group();
  const amberMoonGlowMat = new THREE.MeshBasicMaterial({
    map: glowSpriteTex,
    color: 0xf4b652,
    transparent: true,
    opacity: 0.22,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const moonHaloRingGeo = new THREE.TorusGeometry(0.152, 0.0028, 8, 40);
  moonHaloRingGeo.rotateX(Math.PI / 2);
  disposables.push(amberMoonGlowMat, moonHaloRingGeo);
  const amberMoonGlowMesh = new THREE.Mesh(sharedShadowGeo, amberMoonGlowMat);
  amberMoonGlowMesh.scale.setScalar(0.34);
  amberMoonGlowMesh.position.y = -0.002;
  const amberMoonRing = new THREE.Mesh(moonHaloRingGeo, brassAccentMat);
  amberMoonAnchor.add(amberMoonGlowMesh, amberMoonRing);
  werewolfGroup.add(amberMoonAnchor);

  // --- 4C. SPREAD 4 («Как Борис Виан»): Halo & Orbital Ring framing Painted Azure Planet + Trumpet Acoustic Waves + Staff Shimmer + Face-Up 3D Stars ---
  const borisVianGroup = new THREE.Group();
  root.add(borisVianGroup);

  const azurePlanetAnchor = new THREE.Group();
  const azureHaloMat = new THREE.MeshBasicMaterial({
    map: glowSpriteTex,
    color: 0x6dd2ff,
    transparent: true,
    opacity: 0.2,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const planetRingGeo = new THREE.TorusGeometry(0.188, 0.0042, 8, 44);
  planetRingGeo.rotateX(Math.PI * 0.38);
  const moonletGeo = new THREE.SphereGeometry(0.015, 12, 10);
  const silverPhaseMat = new THREE.MeshStandardMaterial({
    color: 0xe9eef7,
    emissive: 0x5c6e8f,
    emissiveIntensity: 0.28,
    roughness: 0.28,
    metalness: 0.45,
  });
  disposables.push(azureHaloMat, planetRingGeo, moonletGeo, silverPhaseMat);
  const azureHaloMesh = new THREE.Mesh(sharedShadowGeo, azureHaloMat);
  azureHaloMesh.scale.setScalar(0.36);
  azureHaloMesh.position.y = -0.002;
  const azurePlanetRing = new THREE.Mesh(planetRingGeo, brassAccentMat);
  const azureMoonlet = new THREE.Mesh(moonletGeo, silverPhaseMat);
  azurePlanetAnchor.add(azureHaloMesh, azurePlanetRing, azureMoonlet);
  borisVianGroup.add(azurePlanetAnchor);

  const trumpetBellAnchor = new THREE.Group();
  const trumpetWaveMat = new THREE.MeshBasicMaterial({
    color: 0x6dd2ff,
    transparent: true,
    opacity: 0.45,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  disposables.push(trumpetWaveMat);
  const trumpetRingA = new THREE.Mesh(ukeRingGeo, trumpetWaveMat);
  const trumpetRingB = new THREE.Mesh(ukeRingGeo, trumpetWaveMat);
  trumpetBellAnchor.add(trumpetRingA, trumpetRingB);
  borisVianGroup.add(trumpetBellAnchor);

  // 5 Delicate Shimmering Staff Threads strictly following the painted trumpet river on the right page
  const STAFF_LINE_COUNT = 5;
  const STAFF_VERTS = 32;
  const staffLines: Array<{ geo: THREE.BufferGeometry; line: THREE.Line; mat: THREE.LineBasicMaterial }> = [];
  for (let s = 0; s < STAFF_LINE_COUNT; s++) {
    const pos = new Float32Array(STAFF_VERTS * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.LineBasicMaterial({
      color: s % 2 === 0 ? 0x6ae0ff : 0xffd768,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const line = new THREE.Line(geo, mat);
    line.frustumCulled = false;
    borisVianGroup.add(line);
    disposables.push(geo, mat);
    staffLines.push({ geo, line, mat });
  }

  const vianStars: THREE.Mesh[] = [];
  const vianStarCoords: Array<['left' | 'right', number, number]> = [
    ['left', 0.36, 0.06],
    ['right', 0.46, 0.16],
    ['right', 0.33, 0.28],
    ['right', 0.81, 0.65],
  ];
  for (let i = 0; i < vianStarCoords.length; i++) {
    const s = new THREE.Mesh(starGeo, i === 1 ? skyStarMat : warmStarMat);
    borisVianGroup.add(s);
    vianStars.push(s);
  }

  // --- 4D. SPREAD 5 («Я и ты»): Luna Moth + Cratered Blood Moon + Spire Starlight + Face-Up Constellation & Meteors ---
  const youAndIGroup = new THREE.Group();
  root.add(youAndIGroup);

  const lunaMoth = buildArticulatedMoth(
    mothWingGeo,
    goldMothWingMat,
    mothBodyMat,
    brassAccentMat,
    sharedShadowGeo,
    sharedMothShadowMat,
    disposables,
  );
  youAndIGroup.add(lunaMoth.group, lunaMoth.shadowMesh);

  // Soft breathing crimson corona framing the Polaroid's real photographed moon (no harsh wireframe ring!)
  const crimsonMoonAnchor = new THREE.Group();
  const bloodCoronaMat = new THREE.MeshBasicMaterial({
    map: glowSpriteTex,
    color: 0xd93848,
    transparent: true,
    opacity: 0.22,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  disposables.push(bloodCoronaMat);
  const bloodCoronaMesh = new THREE.Mesh(sharedShadowGeo, bloodCoronaMat);
  bloodCoronaMesh.scale.setScalar(0.36);
  crimsonMoonAnchor.add(bloodCoronaMesh);
  youAndIGroup.add(crimsonMoonAnchor);

  // Clean golden starlight beacon in the Gothic tower's upper window (no black cone roof!)
  const spireLanternAnchor = new THREE.Group();
  const beaconOrbGeo = new THREE.SphereGeometry(0.011, 12, 10);
  const beaconOrbMat = new THREE.MeshBasicMaterial({ color: 0xfff1ba });
  const beaconHaloMat = new THREE.MeshBasicMaterial({
    map: glowSpriteTex,
    color: 0xffcf6e,
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  disposables.push(beaconOrbGeo, beaconOrbMat, beaconHaloMat);
  const beaconOrb = new THREE.Mesh(beaconOrbGeo, beaconOrbMat);
  const beaconHalo = new THREE.Mesh(sharedShadowGeo, beaconHaloMat);
  spireLanternAnchor.add(beaconHalo, beaconOrb);
  youAndIGroup.add(spireLanternAnchor);

  const youAndIStars: THREE.Mesh[] = [];
  const youAndIStarCoords: Array<[number, number]> = [
    [0.85, 0.36],
    [0.93, 0.49],
    [0.91, 0.69],
    [0.87, 0.83],
  ];
  for (let i = 0; i < youAndIStarCoords.length; i++) {
    const s = new THREE.Mesh(starGeo, warmStarMat);
    youAndIGroup.add(s);
    youAndIStars.push(s);
  }

  // 3 Horizontal Shooting-Star Streaks gliding parallel to the left page's starry night square
  const METEOR_COUNT = 3;
  const meteorGeo = new THREE.CylinderGeometry(0.0008, 0.0065, 0.16, 6);
  meteorGeo.rotateZ(Math.PI / 2);
  meteorGeo.rotateY(-0.52);
  const meteorMats: THREE.MeshBasicMaterial[] = [];
  const meteorMeshes: THREE.Mesh[] = [];
  disposables.push(meteorGeo);
  for (let m = 0; m < METEOR_COUNT; m++) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xeaf4ff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(meteorGeo, mat);
    youAndIGroup.add(mesh);
    disposables.push(mat);
    meteorMats.push(mat);
    meteorMeshes.push(mesh);
  }

  // --- 4E. SPREAD 1 & 6+ («Прелюдия дневника»): Gentle Face-Up Paper Stars ---
  const preludeGroup = new THREE.Group();
  root.add(preludeGroup);
  const preludeStars: THREE.Mesh[] = [];
  const preludeCoords: Array<['left' | 'right', number, number]> = [
    ['left', 0.34, 0.32],
    ['left', 0.64, 0.68],
    ['right', 0.82, 0.24],
    ['right', 0.84, 0.72],
  ];
  for (let i = 0; i < preludeCoords.length; i++) {
    const s = new THREE.Mesh(starGeo, brassAccentMat);
    preludeGroup.add(s);
    preludeStars.push(s);
  }

  // ============================================================================
  // 5. RISING AUDIO-REACTIVE LUMINOUS FIREFLY MOTES (44 subtle warm particles)
  // ============================================================================
  const SPARKLE_COUNT = 44;
  const sparklePositions = new Float32Array(SPARKLE_COUNT * 3);
  const sparkleColors = new Float32Array(SPARKLE_COUNT * 3);
  const sparkleSeeds = new Float32Array(SPARKLE_COUNT * 4);
  for (let i = 0; i < SPARKLE_COUNT; i++) {
    sparkleSeeds[i * 4] = (i % 2 === 0 ? -1 : 1) * (0.12 + ((i * 37) % 76) / 100);
    sparkleSeeds[i * 4 + 1] = 0.1 + ((i * 53) % 80) / 100;
    sparkleSeeds[i * 4 + 2] = (i * 0.6180339887) % 1;
    sparkleSeeds[i * 4 + 3] = 0.75 + (i % 5) * 0.14;
  }
  const sparkleGeo = new THREE.BufferGeometry();
  sparkleGeo.setAttribute('position', new THREE.BufferAttribute(sparklePositions, 3));
  sparkleGeo.setAttribute('color', new THREE.BufferAttribute(sparkleColors, 3));

  const sparkleMat = new THREE.PointsMaterial({
    size: 0.052,
    map: glowSpriteTex,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
  disposables.push(sparkleGeo, sparkleMat);
  const sparklesPoints = new THREE.Points(sparkleGeo, sparkleMat);
  sparklesPoints.frustumCulled = false;
  root.add(sparklesPoints);

  // Runtime state
  let presence = 0;
  let scanProgress = 1;
  let spotifyHovered = false;
  let vinylHovered = false;
  let spotifyHitActive = false;
  let vinylHitActive = false;
  let activeProfile: LivingSpreadProfile | null = null;
  let lastThemeId: LivingPageThemeId | null = null;

  function triggerSpotifyScan(): void {
    scanProgress = 0.001;
  }

  function setSpotifyHovered(hovered: boolean): void {
    spotifyHovered = hovered;
  }

  function setVinylHovered(hovered: boolean): void {
    vinylHovered = hovered;
  }

  function update(params: LivingPagesUpdateParams): void {
    const {
      dt,
      elapsedSec,
      spreadIndex,
      totalLeaves,
      openFactor,
      leftLeafTurn,
      rightLeafTurn,
      leftLeafHoverLift,
      rightLeafHoverLift,
      activeLeavesSettled,
      isPageAlive,
      cinemaVariant,
      audioMetrics,
    } = params;

    activeProfile = resolveLivingSpreadProfile(spreadIndex, totalLeaves, cinemaVariant);
    const canBloom = Boolean(activeProfile);
    presence = evaluateLivingPresence(
      isPageAlive && canBloom,
      presence,
      openFactor,
      activeLeavesSettled,
      dt,
    );

    if (activeProfile && activeProfile.themeId !== lastThemeId) {
      if (isPageAlive && activeProfile.hasSpotifyCode) {
        scanProgress = 0.002;
      }
      lastThemeId = activeProfile.themeId;
    } else if (!activeProfile) {
      lastThemeId = null;
    }

    if (scanProgress > 0 && scanProgress < 1 && activeLeavesSettled && presence > 0.04) {
      scanProgress = Math.min(1, scanProgress + Math.min(dt, 0.16) * 0.95);
    }

    const leftLeafIdx = Math.max(0, spreadIndex - 1);
    const rightLeafIdx = Math.min(totalLeaves - 1, spreadIndex);
    const leafTurnForSide = (side: 'left' | 'right') =>
      side === 'left' ? leftLeafTurn : rightLeafTurn;
    const hoverLiftForSide = (side: 'left' | 'right') =>
      side === 'left' ? leftLeafHoverLift : rightLeafHoverLift;

    const audioEnergy = audioMetrics.overallEnergy;
    const bassEnergy = audioMetrics.bassEnergy;
    const midEnergy = audioMetrics.midEnergy;
    const highEnergy = audioMetrics.highEnergy;

    // -------------------------------------------------------------------------
    // Update 3D Spotify Code Hit Proxy, Idle Scanner Brackets & 23-Bar Equalizer
    // (Every element conforms vertex-for-vertex to the curved & hover-lifted paper!)
    // -------------------------------------------------------------------------
    const hasSpotify = Boolean(activeProfile?.hasSpotifyCode && activeProfile.spotifyCode);
    spotifyHitActive = Boolean(hasSpotify && openFactor > 0.72 && activeLeavesSettled);

    if (hasSpotify && activeProfile?.spotifyCode) {
      const sc = activeProfile.spotifyCode;
      const leafIdx = sc.side === 'left' ? leftLeafIdx : rightLeafIdx;
      const scLeafTurn = leafTurnForSide(sc.side);
      const scHoverLift = hoverLiftForSide(sc.side);
      const stickerW = sc.widthFrac * BOOK_DIMENSIONS.pageWidth;
      const stickerH = sc.heightFrac * BOOK_DIMENSIONS.pageHeight;

      spotifyAnchor.visible =
        activeLeavesSettled && openFactor > 0.65 && (presence > 0.015 || spotifyHitActive);

      placeOnCurvedPage(
        spotifyHitProxy,
        sc.side,
        sc.centerCx,
        sc.centerCy,
        leafIdx,
        totalLeaves,
        openFactor,
        0.032,
        -sc.tiltRad,
        scLeafTurn,
        scHoverLift,
      );
      spotifyHitProxy.scale.set(stickerW * 1.08, 0.09, stickerH * 1.32);

      const beatHz = activeProfile.bpm / 60;
      const beatWave = 0.5 + 0.5 * Math.sin(elapsedSec * beatHz * Math.PI * 2);

      // Helper to sample a sticker-local (lx, lz) point directly onto the curved lifting page
      const writeStickerPoint = (
        attr: THREE.BufferAttribute,
        vertIdx: number,
        lx: number,
        lz: number,
        lift: number,
      ) => {
        const uv = mapStickerLocalToPageUv(sc, lx, lz);
        const pt = mapPageCanvasUvToBookSurface(
          sc.side,
          uv.cx,
          uv.cy,
          leafIdx,
          totalLeaves,
          openFactor,
          scLeafTurn,
          scHoverLift,
        );
        attr.setXYZ(
          vertIdx,
          pt.x + pt.nx * lift,
          pt.y + pt.ny * lift,
          pt.z + pt.nz * lift,
        );
      };

      // Curved corner scanner brackets conforming to lifted leaf
      const bW = stickerW * 1.04;
      const bH = stickerH * 1.18;
      const bAttr = bracketGeo.attributes.position as THREE.BufferAttribute;
      const bLift = 0.0072;
      writeStickerPoint(bAttr, 0, -0.5 * bW, -0.5 * bH, bLift);
      writeStickerPoint(bAttr, 1, -0.38 * bW, -0.5 * bH, bLift);
      writeStickerPoint(bAttr, 2, -0.5 * bW, -0.5 * bH, bLift);
      writeStickerPoint(bAttr, 3, -0.5 * bW, -0.2 * bH, bLift);
      writeStickerPoint(bAttr, 4, 0.5 * bW, -0.5 * bH, bLift);
      writeStickerPoint(bAttr, 5, 0.38 * bW, -0.5 * bH, bLift);
      writeStickerPoint(bAttr, 6, 0.5 * bW, -0.5 * bH, bLift);
      writeStickerPoint(bAttr, 7, 0.5 * bW, -0.2 * bH, bLift);
      writeStickerPoint(bAttr, 8, 0.5 * bW, 0.5 * bH, bLift);
      writeStickerPoint(bAttr, 9, 0.38 * bW, 0.5 * bH, bLift);
      writeStickerPoint(bAttr, 10, 0.5 * bW, 0.5 * bH, bLift);
      writeStickerPoint(bAttr, 11, 0.5 * bW, 0.2 * bH, bLift);
      writeStickerPoint(bAttr, 12, -0.5 * bW, 0.5 * bH, bLift);
      writeStickerPoint(bAttr, 13, -0.38 * bW, 0.5 * bH, bLift);
      writeStickerPoint(bAttr, 14, -0.5 * bW, 0.5 * bH, bLift);
      writeStickerPoint(bAttr, 15, -0.5 * bW, 0.2 * bH, bLift);
      bAttr.needsUpdate = true;

      bracketMat.color.setHex(sc.accentHex);
      const idleInvite = spotifyHitActive ? 0.36 + 0.22 * Math.sin(elapsedSec * 2.8) : 0;
      const hoverBoost = spotifyHovered && spotifyHitActive ? 0.92 : 0;
      bracketMat.opacity = Math.max(idleInvite, hoverBoost, presence * 0.86);

      // Curved perimeter frame loop conforming to lifted leaf
      const fW = stickerW * 1.01;
      const fH = stickerH * 1.08;
      const fAttr = frameGeo.attributes.position as THREE.BufferAttribute;
      const fLift = 0.0066;
      let fv = 0;
      for (let k = 0; k < FRAME_EDGE_SEGS_X; k++) {
        const t = k / FRAME_EDGE_SEGS_X;
        writeStickerPoint(fAttr, fv++, (-0.5 + t) * fW, -0.5 * fH, fLift);
      }
      for (let k = 0; k < FRAME_EDGE_SEGS_Z; k++) {
        const t = k / FRAME_EDGE_SEGS_Z;
        writeStickerPoint(fAttr, fv++, 0.5 * fW, (-0.5 + t) * fH, fLift);
      }
      for (let k = 0; k < FRAME_EDGE_SEGS_X; k++) {
        const t = k / FRAME_EDGE_SEGS_X;
        writeStickerPoint(fAttr, fv++, (0.5 - t) * fW, 0.5 * fH, fLift);
      }
      for (let k = 0; k < FRAME_EDGE_SEGS_Z; k++) {
        const t = k / FRAME_EDGE_SEGS_Z;
        writeStickerPoint(fAttr, fv++, -0.5 * fW, (0.5 - t) * fH, fLift);
      }
      fAttr.needsUpdate = true;

      frameMat.color.setHex(sc.accentHex);
      frameMat.opacity = Math.max(
        spotifyHovered && spotifyHitActive ? 0.78 : 0,
        presence * (0.45 + 0.28 * beatWave),
      );

      // Curved dark smoked-glass plinth & luminous base glow conforming to lifted leaf
      updateCurvedStickerGrid(
        smokedPlinthGeo,
        sc,
        stickerW * 1.01,
        stickerH * 1.08,
        PLINTH_SEG_X,
        PLINTH_SEG_Z,
        leafIdx,
        totalLeaves,
        openFactor,
        scLeafTurn,
        scHoverLift,
        0.0052,
      );
      smokedPlinthMat.opacity = presence * 0.88;

      updateCurvedStickerGrid(
        baseGlowGeo,
        sc,
        stickerW * 1.12,
        stickerH * 1.5,
        GLOW_SEG_X,
        GLOW_SEG_Z,
        leafIdx,
        totalLeaves,
        openFactor,
        scLeafTurn,
        scHoverLift,
        0.0062,
      );
      baseGlowMat.color.setHex(sc.accentHex);
      baseGlowMat.opacity = presence * (0.22 + 0.18 * Math.max(beatWave, bassEnergy));

      const showHologram = presence > 0.015;
      medallionGroup.visible = showHologram;
      spotifyBarsGroup.visible = showHologram;
      scanBeamGroup.visible = showHologram && scanProgress > 0.001 && scanProgress < 0.995;

      if (showHologram) {
        const medallionR = stickerH * 0.38;
        const medallionX = -stickerW * 0.5 + stickerH * 0.52;
        const medUv = mapStickerLocalToPageUv(sc, medallionX, 0);
        placeOnCurvedPage(
          medallionGroup,
          sc.side,
          medUv.cx,
          medUv.cy,
          leafIdx,
          totalLeaves,
          openFactor,
          0.0072,
          -sc.tiltRad,
          scLeafTurn,
          scHoverLift,
        );
        const medScale = medallionR * 2 * (0.96 + 0.12 * Math.max(beatWave, bassEnergy)) * presence;
        medallionGroup.scale.set(medScale, presence, medScale);
        coinMat.color.setHex(0x0d1f16);
        coinMat.emissive.setHex(sc.accentHex);
        coinMat.emissiveIntensity = 0.38 + 0.28 * Math.max(beatWave, bassEnergy);
        for (let i = 0; i < waveArcMeshes.length; i++) {
          const arcWave = 0.5 + 0.5 * Math.sin(elapsedSec * beatHz * Math.PI * 2 - i * 0.75);
          waveArcMeshes[i].position.y = 0.016 + (arcWave * 0.012 + highEnergy * 0.008);
        }

        const barsStartX = -stickerW * 0.5 + stickerH * 1.06;
        const barsEndX = stickerW * 0.47;
        const barsSpanX = Math.max(0.1, barsEndX - barsStartX);
        const barStepX = barsSpanX / (BAR_COUNT - 1);
        const barThicknessX = barStepX * 0.38;
        // Refined architectural relief height so bars never obscure handwritten titles above!
        const maxBarLiftY = 0.05 + stickerW * 0.036;

        const heights = evaluateSpotifyBarHeights(
          sc.barWeights,
          elapsedSec,
          activeProfile.bpm,
          scanProgress,
          audioEnergy,
          audioMetrics.fftBands23,
        );

        _tmpColorA.setHex(sc.accentHex);
        _tmpColorB.setHex(sc.plateHex);

        for (let i = 0; i < BAR_COUNT; i++) {
          const item = spotifyBarMeshes[i];
          const x = barsStartX + i * barStepX;
          const hNorm = heights[i];
          const barY = Math.max(0.005, hNorm * maxBarLiftY * presence);
          const dynamicZFactor = 0.62 + Math.min(1.25, hNorm) * 0.34;
          const barDepthZ = Math.max(
            stickerH * 0.16,
            sc.barWeights[i] * stickerH * 0.8 * dynamicZFactor,
          );

          const barUv = mapStickerLocalToPageUv(sc, x, 0);
          placeOnCurvedPage(
            item.group,
            sc.side,
            barUv.cx,
            barUv.cy,
            leafIdx,
            totalLeaves,
            openFactor,
            0.0064,
            -sc.tiltRad,
            scLeafTurn,
            scHoverLift,
          );
          item.stem.scale.set(barThicknessX, barY, barDepthZ);
          item.cap.position.y = barY;
          item.cap.scale.set(barThicknessX, barThicknessX * 0.48, barDepthZ);

          const crest = Math.min(1, hNorm / 1.45);
          item.mat.color.copy(_tmpColorA).lerp(_tmpColorB, crest * 0.58);
          item.mat.emissive.copy(_tmpColorA).lerp(_tmpColorB, crest * 0.45);
          // Calibrated emissiveIntensity prevents ACESFilmic white desaturation!
          item.mat.emissiveIntensity = 0.24 + crest * 0.36;
        }

        if (scanBeamGroup.visible) {
          const scanX = -stickerW * 0.5 + scanProgress * stickerW;
          const fadeEdge = Math.sin(scanProgress * Math.PI);
          const scanUv = mapStickerLocalToPageUv(sc, scanX, 0);
          placeOnCurvedPage(
            scanBeamGroup,
            sc.side,
            scanUv.cx,
            scanUv.cy,
            leafIdx,
            totalLeaves,
            openFactor,
            0.008,
            -sc.tiltRad,
            scLeafTurn,
            scHoverLift,
          );
          scanBeamGroup.scale.set(1, 1, stickerH * 1.06);
          scanCoreMat.opacity = 0.78 * fadeEdge * presence;
          scanSheetMat.color.setHex(sc.accentHex);
          scanSheetMat.opacity = 0.28 * fadeEdge * presence;
        }
      }
    } else {
      spotifyAnchor.visible = false;
      spotifyHitActive = false;
    }

    if (presence <= 0.001 || !activeProfile) {
      vinylHitActive = false;
      pageGlowLight.intensity = 0;
      leftAuraMesh.visible = false;
      rightAuraMesh.visible = false;
      notesGroup.visible = false;
      cinemaGroup.visible = false;
      werewolfGroup.visible = false;
      borisVianGroup.visible = false;
      youAndIGroup.visible = false;
      preludeGroup.visible = false;
      sparklesPoints.visible = false;
      return;
    }

    const theme = activeProfile.themeId;
    const beatHz = activeProfile.bpm / 60;
    const beatPulse = 0.5 + 0.5 * Math.sin(elapsedSec * beatHz * Math.PI * 2);
    const livePulse = Math.max(beatPulse * 0.55, Math.min(1.15, bassEnergy * 1.0));

    pageGlowLight.color.setHex(activeProfile.warmGlowHex);
    pageGlowLight.intensity = presence * (0.52 + 0.28 * livePulse);

    // -------------------------------------------------------------------------
    // Update Curved GLSL Living-Page Aura & Soundwave Ripple Surfaces
    // -------------------------------------------------------------------------
    leftAuraMesh.visible = true;
    rightAuraMesh.visible = true;
    updateCurvedAuraGrid(
      leftAuraGeo,
      'left',
      AURA_SEG_X,
      AURA_SEG_Z,
      leftLeafIdx,
      totalLeaves,
      openFactor,
      leftLeafTurn,
      0.0032,
      leftLeafHoverLift,
    );
    updateCurvedAuraGrid(
      rightAuraGeo,
      'right',
      AURA_SEG_X,
      AURA_SEG_Z,
      rightLeafIdx,
      totalLeaves,
      openFactor,
      rightLeafTurn,
      0.0032,
      rightLeafHoverLift,
    );

    const configureAuraUniforms = (mat: THREE.ShaderMaterial, side: 'left' | 'right') => {
      mat.uniforms.uTime.value = elapsedSec;
      mat.uniforms.uPresence.value = presence;
      mat.uniforms.uBass.value = Math.max(bassEnergy, beatPulse * 0.45);
      mat.uniforms.uHigh.value = Math.max(highEnergy, 0.28);
      mat.uniforms.uColorA.value.setHex(activeProfile!.warmGlowHex);
      mat.uniforms.uColorB.value.setHex(activeProfile!.secondaryGlowHex);

      if (activeProfile?.spotifyCode && activeProfile.spotifyCode.side === side) {
        mat.uniforms.uHasSource.value = 1.0;
        mat.uniforms.uSourceUv.value.set(
          activeProfile.spotifyCode.centerCx,
          activeProfile.spotifyCode.centerCy,
        );
      } else if (theme === 'cinema' && side === 'right') {
        mat.uniforms.uHasSource.value = 0.85;
        mat.uniforms.uSourceUv.value.set(0.435, 0.424);
      } else if (theme === 'boris-vian-spotify' && side === 'right') {
        mat.uniforms.uHasSource.value = 0.8;
        mat.uniforms.uSourceUv.value.set(0.34, 0.42);
      } else if (theme === 'you-and-i' && side === 'left') {
        mat.uniforms.uHasSource.value = 0.7;
        mat.uniforms.uSourceUv.value.set(0.430, 0.142);
      } else {
        mat.uniforms.uHasSource.value = 0.0;
      }
    };
    configureAuraUniforms(leftAuraMat, 'left');
    configureAuraUniforms(rightAuraMat, 'right');

    // -------------------------------------------------------------------------
    // Update Shared Floating 3D Eighth-Notes Stream
    // -------------------------------------------------------------------------
    notesGroup.visible = true;
    for (let i = 0; i < NOTE_POOL_SIZE; i++) {
      const actor = noteActors[i];
      const cycle = (elapsedSec * (0.24 + audioEnergy * 0.04) + actor.phaseOffset) % 1;
      const envelope = Math.sin(cycle * Math.PI);
      const noteScale = presence * (0.52 + 0.48 * envelope);

      let side: 'left' | 'right' = i % 2 === 0 ? 'left' : 'right';
      let cx = 0.5;
      let cy = 0.5;
      let lift = 0.05 + cycle * 0.36;

      if (theme === 'werewolf-spotify') {
        side = i < 6 ? 'left' : 'right';
        cx =
          side === 'left'
            ? 0.2 + ((i * 0.075) % 0.44) + Math.sin(elapsedSec * 1.4 + i) * 0.025
            : 0.3 + ((i * 0.14) % 0.36);
        cy = (side === 'left' ? 0.44 : 0.36) - cycle * 0.22;
        lift = 0.055 + cycle * 0.36;
      } else if (theme === 'boris-vian-spotify') {
        if (i < 4) {
          side = 'left';
          cx = 0.11 + (i / 4) * 0.21 + Math.sin(elapsedSec * 1.6 + i) * 0.018;
          cy = 0.36 - cycle * 0.18;
          lift = 0.045 + cycle * 0.32;
        } else {
          // Notes cascade along Boris Vian's painted leftward trumpet music river!
          side = 'right';
          cx =
            0.335 -
            Math.sin(cycle * Math.PI * 0.82) * 0.155 -
            cycle * 0.04 +
            Math.sin(cycle * 8 + i) * 0.02;
          cy = 0.425 + cycle * 0.46;
          lift = 0.058 + Math.sin(cycle * Math.PI) * 0.16;
        }
      } else if (theme === 'cinema') {
        side = 'right';
        cx = (i % 2 === 0 ? 0.435 : 0.635) + Math.cos(elapsedSec * 1.3 + i * 1.4) * 0.05;
        cy = (i % 2 === 0 ? 0.424 : 0.725) - cycle * 0.22;
        lift = 0.065 + cycle * 0.3;
      } else {
        side = i % 2 === 0 ? 'left' : 'right';
        cx = 0.26 + ((i * 0.17) % 0.48);
        cy = 0.62 - cycle * 0.3;
        lift = 0.055 + cycle * 0.32;
      }

      const leafIdx = side === 'left' ? leftLeafIdx : rightLeafIdx;
      placeOnCurvedPage(
        actor.group,
        side,
        cx,
        cy,
        leafIdx,
        totalLeaves,
        openFactor,
        lift * presence,
        Math.sin(elapsedSec * 0.8 + i) * 0.35,
        leafTurnForSide(side),
        hoverLiftForSide(side),
      );
      actor.group.scale.setScalar(Math.max(0.001, noteScale));
      actor.headMat.color.setHex(
        i % 2 === 0 ? activeProfile.warmGlowHex : activeProfile.secondaryGlowHex,
      );
      actor.headMat.emissive.setHex(activeProfile.warmGlowHex);
      actor.headMat.opacity = 0.92 * envelope * presence;
      actor.stemMat.opacity = 0.92 * envelope * presence;
    }

    // -------------------------------------------------------------------------
    // Update Spread-Specific 3D Signature Dioramas
    // -------------------------------------------------------------------------
    cinemaGroup.visible = theme === 'cinema';
    werewolfGroup.visible = theme === 'werewolf-spotify';
    borisVianGroup.visible = theme === 'boris-vian-spotify';
    youAndIGroup.visible = theme === 'you-and-i';
    preludeGroup.visible = theme === 'prelude';
    vinylHitActive = Boolean(theme === 'cinema' && presence > 0.35 && activeLeavesSettled);

    if (theme === 'cinema') {
      // Interactive Dual-Track 33⅓ RPM Vinyl LP aligned directly over the collage vinyl record (100% clear of filmstrip!)
      const vinylLift = (0.036 + Math.sin(elapsedSec * 2.1) * 0.004) * presence;
      placeOnCurvedPage(
        vinylShadowMesh,
        'right',
        0.441,
        0.432,
        rightLeafIdx,
        totalLeaves,
        openFactor,
        0.004,
        0,
        rightLeafTurn,
        rightLeafHoverLift,
      );
      vinylShadowMesh.scale.setScalar(VINYL_R * 2.45 * presence);
      vinylShadowMat.opacity = 0.44 * presence;

      placeOnCurvedPage(
        vinylAnchor,
        'right',
        0.435,
        0.424,
        rightLeafIdx,
        totalLeaves,
        openFactor,
        vinylLift,
        0,
        rightLeafTurn,
        rightLeafHoverLift,
      );
      vinylAnchor.scale.setScalar(presence);
      vinylPlatter.rotation.y = -elapsedSec * 3.49;

      vinylLabelMat.color.setHex(cinemaVariant === 1 ? 0x2c6db8 : 0xd44332);
      vinylLabelMat.emissive.setHex(cinemaVariant === 1 ? 0x10366b : 0x6e1b10);
      armPivot.rotation.y = cinemaVariant === 1 ? -0.44 : -0.58;
      vinylHoverRingMat.opacity = vinylHovered
        ? 0.85 * presence
        : (0.2 + 0.16 * livePulse) * presence;

      // Ukulele soundhole acoustic ripples aligned over the brown ukulele soundhole
      placeOnCurvedPage(
        ukuleleAnchor,
        'right',
        0.635,
        0.725,
        rightLeafIdx,
        totalLeaves,
        openFactor,
        0.02 * presence,
        0,
        rightLeafTurn,
        rightLeafHoverLift,
      );
      const pulseA = (elapsedSec * 0.68) % 1;
      const pulseB = (elapsedSec * 0.68 + 0.5) % 1;
      ukeRingA.scale.setScalar((0.45 + pulseA * 1.1) * presence);
      ukeRingA.position.y = pulseA * 0.1 * presence;
      ukeRingMatA.opacity = (1 - pulseA) * 0.52 * presence;

      ukeRingB.scale.setScalar((0.45 + pulseB * 1.1) * presence);
      ukeRingB.position.y = pulseB * 0.1 * presence;
      ukeRingMatB.opacity = (1 - pulseB) * 0.52 * presence;

      // Subtle warm golden sunset glow on left window silhouette (never washes out!)
      placeOnCurvedPage(
        sunsetGlowMesh,
        'left',
        0.44,
        0.245,
        leftLeafIdx,
        totalLeaves,
        openFactor,
        0.005,
        0,
        leftLeafTurn,
        leftLeafHoverLift,
      );
      sunsetGlowMesh.scale.setScalar(0.46 * (0.95 + 0.08 * livePulse) * presence);
      sunsetGlowMat.opacity = (0.12 + 0.06 * livePulse) * presence;
    } else if (theme === 'werewolf-spotify') {
      const wingAmpBoost = 1 + Math.min(0.3, midEnergy * 0.3);
      const updateMothWithShadow = (
        moth: MothActor,
        side: 'left' | 'right',
        cx: number,
        cy: number,
        lift: number,
        yaw: number,
        scale: number,
        flap: number,
      ) => {
        const lIdx = side === 'left' ? leftLeafIdx : rightLeafIdx;
        const lTurn = leafTurnForSide(side);
        const lHover = hoverLiftForSide(side);
        placeOnCurvedPage(
          moth.group,
          side,
          cx,
          cy,
          lIdx,
          totalLeaves,
          openFactor,
          lift * presence,
          yaw,
          lTurn,
          lHover,
        );
        moth.group.scale.setScalar(scale * presence);
        moth.leftWingPivot.rotation.z = -flap;
        moth.rightWingPivot.rotation.z = flap;

        placeOnCurvedPage(
          moth.shadowMesh,
          side,
          cx + 0.012,
          cy + 0.016,
          lIdx,
          totalLeaves,
          openFactor,
          0.004,
          yaw,
          lTurn,
          lHover,
        );
        moth.shadowMesh.scale.setScalar(0.34 * scale * presence);
      };

      const flapA = (Math.sin(elapsedSec * 9.2) * 0.56 + 0.18) * wingAmpBoost;
      updateMothWithShadow(
        werewolfGoldMoth,
        'left',
        0.19 + Math.sin(elapsedSec * 1.05) * 0.025,
        0.69 + Math.cos(elapsedSec * 0.88) * 0.022,
        0.095 + Math.sin(elapsedSec * 2.3) * 0.016,
        -0.42 + Math.sin(elapsedSec * 0.8) * 0.12,
        0.86,
        flapA,
      );

      const flapB = (Math.sin(elapsedSec * 10.6 + 1.4) * 0.52 + 0.16) * wingAmpBoost;
      updateMothWithShadow(
        werewolfDarkMoth,
        'left',
        0.37 + Math.cos(elapsedSec * 1.2) * 0.024,
        0.79 + Math.sin(elapsedSec * 1.0) * 0.02,
        0.082 + Math.cos(elapsedSec * 2.6) * 0.014,
        0.36 + Math.cos(elapsedSec * 0.9) * 0.1,
        0.74,
        flapB,
      );

      const flapC = (Math.sin(elapsedSec * 11.2 + 2.6) * 0.54 + 0.18) * wingAmpBoost;
      updateMothWithShadow(
        werewolfEmeraldMoth,
        'right',
        0.16 + Math.sin(elapsedSec * 0.9) * 0.035,
        0.36 + Math.cos(elapsedSec * 0.78) * 0.035,
        0.115 + Math.sin(elapsedSec * 2.1) * 0.018,
        0.72 + Math.sin(elapsedSec * 0.7) * 0.18,
        0.7,
        flapC,
      );

      // Warm amber corona & delicate golden halo framing the printed ochre moon craters
      placeOnCurvedPage(
        amberMoonAnchor,
        'right',
        0.242,
        0.148,
        rightLeafIdx,
        totalLeaves,
        openFactor,
        0.012 * presence,
        0,
        rightLeafTurn,
        rightLeafHoverLift,
      );
      amberMoonAnchor.scale.setScalar(presence * (0.98 + 0.04 * livePulse));
      amberMoonGlowMat.opacity = (0.18 + 0.1 * livePulse) * presence;
      amberMoonRing.rotation.z = Math.sin(elapsedSec * 1.1) * 0.22;
      amberMoonRing.rotation.y = elapsedSec * 0.56;
    } else if (theme === 'boris-vian-spotify') {
      // Soft sky halo + tilted Saturn orbital ring + tiny moonlet framing the painted watercolor blue planet
      placeOnCurvedPage(
        azurePlanetAnchor,
        'right',
        0.184,
        0.150,
        rightLeafIdx,
        totalLeaves,
        openFactor,
        0.014 * presence,
        0,
        rightLeafTurn,
        rightLeafHoverLift,
      );
      azurePlanetAnchor.scale.setScalar(presence);
      azureHaloMat.opacity = (0.16 + 0.08 * livePulse) * presence;
      azurePlanetRing.rotation.z = 0.34 + Math.sin(elapsedSec * 0.9) * 0.08;
      azureMoonlet.position.set(
        Math.cos(elapsedSec * 1.7) * 0.21,
        Math.sin(elapsedSec * 1.7) * 0.032,
        Math.sin(elapsedSec * 1.7) * 0.21,
      );

      // Pulsing acoustic rings right at Boris Vian's trumpet bell
      placeOnCurvedPage(
        trumpetBellAnchor,
        'right',
        0.342,
        0.415,
        rightLeafIdx,
        totalLeaves,
        openFactor,
        0.042 * presence,
        0,
        rightLeafTurn,
        rightLeafHoverLift,
      );
      const tA = (elapsedSec * 0.85) % 1;
      const tB = (elapsedSec * 0.85 + 0.5) % 1;
      trumpetRingA.scale.setScalar((0.3 + tA * 0.85) * presence);
      trumpetRingA.position.y = tA * 0.08 * presence;
      trumpetRingB.scale.setScalar((0.3 + tB * 0.85) * presence);
      trumpetRingB.position.y = tB * 0.08 * presence;
      trumpetWaveMat.opacity = (0.28 + 0.24 * livePulse) * presence;

      // 5 Subtle Shimmering Staff Threads curving leftward strictly inside the painted music river
      const waveArr = audioMetrics.waveform64;
      for (let s = 0; s < STAFF_LINE_COUNT; s++) {
        const item = staffLines[s];
        const posAttr = item.geo.attributes.position as THREE.BufferAttribute;
        const laneOffset = (s - 2) * 0.015;

        for (let k = 0; k < STAFF_VERTS; k++) {
          const t = k / (STAFF_VERTS - 1);
          const spreadFactor = 0.24 + t * 0.72;
          const riverCx =
            0.33 -
            Math.sin(t * Math.PI * 0.78) * 0.155 -
            t * 0.065 +
            laneOffset * spreadFactor;
          const riverCy = 0.425 + t * 0.43;
          const sample = waveArr[Math.min(63, Math.floor(t * 63))] ?? 0;
          const waveLift =
            (0.036 * (1 - t * 0.4) +
              Math.sin(t * 10.0 - elapsedSec * 4.8 + s * 0.6) * 0.012 * (0.5 + midEnergy) +
              sample * 0.015) *
            presence;

          const pt = mapPageCanvasUvToBookSurface(
            'right',
            riverCx,
            riverCy,
            rightLeafIdx,
            totalLeaves,
            openFactor,
            rightLeafTurn,
            rightLeafHoverLift,
          );
          posAttr.setXYZ(
            k,
            pt.x + pt.nx * waveLift,
            pt.y + pt.ny * waveLift,
            pt.z + pt.nz * waveLift,
          );
        }
        posAttr.needsUpdate = true;
        item.mat.opacity = (0.2 + 0.16 * livePulse) * presence;
      }

      // Face-up 5-pointed 3D stars aligned over the painted stars
      for (let i = 0; i < vianStars.length; i++) {
        const [side, sx, sy] = vianStarCoords[i];
        const lIdx = side === 'left' ? leftLeafIdx : rightLeafIdx;
        placeOnCurvedPage(
          vianStars[i],
          side,
          sx,
          sy,
          lIdx,
          totalLeaves,
          openFactor,
          (0.075 + Math.sin(elapsedSec * 2.0 + i * 1.6) * 0.016) * presence,
          elapsedSec * (0.45 + i * 0.12),
          leafTurnForSide(side),
          hoverLiftForSide(side),
        );
        vianStars[i].scale.setScalar((i === 2 ? 0.92 : 0.72) * presence);
      }
    } else if (theme === 'you-and-i') {
      const flapLuna = (Math.sin(elapsedSec * 8.2) * 0.58 + 0.18) * (1 + midEnergy * 0.28);
      const mothCx = 0.23 + Math.sin(elapsedSec * 0.9) * 0.02;
      const mothCy = 0.35 + Math.cos(elapsedSec * 0.8) * 0.02;
      placeOnCurvedPage(
        lunaMoth.group,
        'left',
        mothCx,
        mothCy,
        leftLeafIdx,
        totalLeaves,
        openFactor,
        (0.095 + Math.sin(elapsedSec * 2.1) * 0.016) * presence,
        0.48 + Math.sin(elapsedSec * 0.7) * 0.12,
        leftLeafTurn,
        leftLeafHoverLift,
      );
      lunaMoth.group.scale.setScalar(0.92 * presence);
      lunaMoth.leftWingPivot.rotation.z = -flapLuna;
      lunaMoth.rightWingPivot.rotation.z = flapLuna;

      placeOnCurvedPage(
        lunaMoth.shadowMesh,
        'left',
        mothCx + 0.014,
        mothCy + 0.018,
        leftLeafIdx,
        totalLeaves,
        openFactor,
        0.004,
        0.48,
        leftLeafTurn,
        leftLeafHoverLift,
      );
      lunaMoth.shadowMesh.scale.setScalar(0.32 * presence);

      // Soft breathing crimson radial corona framing the Polaroid's real photographed moon
      placeOnCurvedPage(
        crimsonMoonAnchor,
        'left',
        0.430,
        0.142,
        leftLeafIdx,
        totalLeaves,
        openFactor,
        0.006 * presence,
        -0.06,
        leftLeafTurn,
        leftLeafHoverLift,
      );
      crimsonMoonAnchor.scale.setScalar(presence * (0.98 + 0.05 * livePulse));
      bloodCoronaMat.opacity = (0.2 + 0.14 * livePulse) * presence;

      // Warm flickering golden starlight beacon right inside the Gothic tower's upper belfry window
      placeOnCurvedPage(
        spireLanternAnchor,
        'right',
        0.348,
        0.568,
        rightLeafIdx,
        totalLeaves,
        openFactor,
        0.028 * presence,
        0,
        rightLeafTurn,
        rightLeafHoverLift,
      );
      spireLanternAnchor.scale.setScalar(presence);
      const flicker = 0.82 + 0.18 * Math.sin(elapsedSec * 7.5) * Math.cos(elapsedSec * 4.3);
      beaconHalo.scale.setScalar(0.14 * flicker * (1 + livePulse * 0.25));
      beaconHaloMat.opacity = 0.52 * flicker * presence;

      // 4 Delicate face-up 3D golden stars in the starry right margin clear of «Я И ТЫ»
      for (let i = 0; i < youAndIStars.length; i++) {
        const [sx, sy] = youAndIStarCoords[i];
        placeOnCurvedPage(
          youAndIStars[i],
          'right',
          sx,
          sy,
          rightLeafIdx,
          totalLeaves,
          openFactor,
          (0.052 + Math.sin(elapsedSec * 1.9 + i * 1.4) * 0.012) * presence,
          elapsedSec * 0.4 + i,
          rightLeafTurn,
          rightLeafHoverLift,
        );
        youAndIStars[i].scale.setScalar(0.42 * presence);
      }

      // 3 Horizontal Shooting-Star Streaks across the starry square on the left page
      for (let m = 0; m < METEOR_COUNT; m++) {
        const cyc = (elapsedSec * 0.44 + m * 0.33) % 1;
        const activeWindow = cyc < 0.52 ? cyc / 0.52 : -1;
        if (activeWindow < 0) {
          meteorMeshes[m].visible = false;
        } else {
          meteorMeshes[m].visible = true;
          const mCx = 0.19 + activeWindow * 0.15 + m * 0.025;
          const mCy = 0.54 + activeWindow * 0.1 + m * 0.018;
          placeOnCurvedPage(
            meteorMeshes[m],
            'left',
            mCx,
            mCy,
            leftLeafIdx,
            totalLeaves,
            openFactor,
            0.068 * presence,
            0,
            leftLeafTurn,
            leftLeafHoverLift,
          );
          meteorMeshes[m].scale.setScalar(presence);
          meteorMats[m].opacity = Math.sin(activeWindow * Math.PI) * 0.82 * presence;
        }
      }
    } else if (theme === 'prelude') {
      for (let i = 0; i < preludeStars.length; i++) {
        const [side, sx, sy] = preludeCoords[i];
        const lIdx = side === 'left' ? leftLeafIdx : rightLeafIdx;
        placeOnCurvedPage(
          preludeStars[i],
          side,
          sx,
          sy,
          lIdx,
          totalLeaves,
          openFactor,
          (0.068 + Math.sin(elapsedSec * 1.8 + i * 1.3) * 0.015) * presence,
          elapsedSec * 0.45 + i,
          leafTurnForSide(side),
          hoverLiftForSide(side),
        );
        preludeStars[i].scale.setScalar(0.62 * presence);
      }
    }

    // -------------------------------------------------------------------------
    // Update 44 Rising Audio-Reactive Luminous Firefly Motes
    // -------------------------------------------------------------------------
    sparklesPoints.visible = true;
    sparkleMat.opacity = (0.66 + Math.min(0.18, highEnergy * 0.2)) * presence;
    _tmpColorA.setHex(activeProfile.warmGlowHex);
    _tmpColorB.setHex(activeProfile.secondaryGlowHex);

    const posAttr = sparkleGeo.attributes.position as THREE.BufferAttribute;
    const colAttr = sparkleGeo.attributes.color as THREE.BufferAttribute;
    for (let i = 0; i < SPARKLE_COUNT; i++) {
      const rawSideX = sparkleSeeds[i * 4];
      const side: 'left' | 'right' = rawSideX < 0 ? 'left' : 'right';
      const baseCx = Math.min(0.92, Math.max(0.08, Math.abs(rawSideX)));
      const baseCy = sparkleSeeds[i * 4 + 1];
      const phase = sparkleSeeds[i * 4 + 2];
      const speed = sparkleSeeds[i * 4 + 3];

      const cyc = (elapsedSec * 0.22 * speed + phase) % 1;
      const swirlCx = baseCx + Math.sin(elapsedSec * 1.2 + i) * 0.04;
      const swirlCy = baseCy + Math.cos(elapsedSec * 0.95 + i * 0.7) * 0.04;
      const lift = (0.02 + cyc * (0.42 + bassEnergy * 0.12)) * presence;
      const leafIdx = side === 'left' ? leftLeafIdx : rightLeafIdx;

      const pt = mapPageCanvasUvToBookSurface(
        side,
        swirlCx,
        swirlCy,
        leafIdx,
        totalLeaves,
        openFactor,
        leafTurnForSide(side),
        hoverLiftForSide(side),
      );
      posAttr.setXYZ(
        i,
        pt.x + pt.nx * lift,
        pt.y + pt.ny * lift,
        pt.z + pt.nz * lift,
      );

      const mixT = i % 3 === 0 ? 0.75 : 0.25;
      const fade = Math.sin(cyc * Math.PI);
      colAttr.setXYZ(
        i,
        (_tmpColorA.r * (1 - mixT) + _tmpColorB.r * mixT) * (0.56 + 0.44 * fade),
        (_tmpColorA.g * (1 - mixT) + _tmpColorB.g * mixT) * (0.56 + 0.44 * fade),
        (_tmpColorA.b * (1 - mixT) + _tmpColorB.b * mixT) * (0.56 + 0.44 * fade),
      );
    }
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
  }

  return {
    root,
    spotifyHitProxy,
    vinylHitProxy,
    disposables,
    update,
    triggerSpotifyScan,
    setSpotifyHovered,
    setVinylHovered,
    isSpotifyHitActive: () => spotifyHitActive,
    isVinylHitActive: () => vinylHitActive,
    getPresence: () => presence,
    getActiveProfile: () => activeProfile,
  };
}
