import * as THREE from 'three';
import { createNormalMapFromHeightCanvas } from './owlPlumageShader';
import type { WindowBirdSpeciesId } from './windowBirdMath';
import {
  BIRD_FUR_SPECIES_CONFIG,
  computeFeatherTipShimmerProfile,
  computePlumageIridescenceProfile,
  generateAnatomicalLegSpec,
  patchFeatherBladeTipShimmerShader,
  patchStandardShaderForBirdFurShells,
  type FurShellSpeciesConfig,
  type PlumageMaterialPart,
} from './windowBirdFurMath';
import {
  computeWingFeatherLayerLayout,
  getArticulatedToeSpecs,
  solveArticulatedToePose,
  type ArticulatedToeSpec,
} from './windowBirdSkeletonMath';

export interface BirdFurUniformHandle {
  uFurFluff: { value: number };
  uFurTime: { value: number };
}

export interface AvianToeRig {
  spec: ArticulatedToeSpec;
  root: THREE.Group;
  midPivot: THREE.Group;
  clawPivot: THREE.Group;
}

export interface AvianLegRig {
  side: -1 | 1;
  footGroup: THREE.Group;
  tarsusGroup: THREE.Group;
  ankleMesh: THREE.Mesh;
  tibiGroup: THREE.Group;
  thighShell: THREE.Mesh;
  toes: AvianToeRig[];
}

export interface AvianEyeRig {
  side: -1 | 1;
  eyeballPivot: THREE.Group;
  upperLid: THREE.Group;
  lowerLid: THREE.Group;
  nictitatingLid: THREE.Mesh;
  nictitatingMat: THREE.MeshStandardMaterial;
}

export interface AvianWingRig {
  side: -1 | 1;
  shoulder: THREE.Group;
  forearm: THREE.Group;
  hand: THREE.Group;
  alulaMesh: THREE.Mesh;
  alulaFoldYaw: number;
  covertBlades: THREE.Mesh[];
  covertFoldYaws: number[];
  covertFlyYaws: number[];
  covertBasePitches: number[];
  secondaryBlades: THREE.Mesh[];
  secondaryFoldYaws: number[];
  secondaryFlyYaws: number[];
  secondaryBasePitches: number[];
  primaryBlades: THREE.Mesh[];
  primaryFoldYaws: number[];
  primaryFlyYaws: number[];
  primaryBasePitches: number[];
  foldPitchX: number;
  foldTuckY: number;
  foldDropZ: number;
  restShoulderPos: THREE.Vector3;
}

export interface SculptedBirdParts {
  group: THREE.Group;
  pelvisPivot: THREE.Group;
  bodyPivot: THREE.Group;
  fluffGroup: THREE.Group;
  neckPivot: THREE.Group;
  headPivot: THREE.Group;
  cheekMuffs: THREE.Group;
  upperBeakPivot: THREE.Group;
  lowerJawPivot: THREE.Group;
  tongueMesh: THREE.Mesh;
  throatRuff: THREE.Mesh;
  crestPivot: THREE.Group | null;
  crestFeathers: THREE.Mesh[];
  crestBasePitches: number[];
  tailPivot: THREE.Group;
  tailFeathers: THREE.Mesh[];
  tailBaseYaws: number[];
  leftWing: AvianWingRig;
  rightWing: AvianWingRig;
  leftLeg: AvianLegRig;
  rightLeg: AvianLegRig;
  leftEye: AvianEyeRig;
  rightEye: AvianEyeRig;
  baseBodyScale: THREE.Vector3;
  baseHeadRotY: number;
  restBodyPos: THREE.Vector3;
  restLegHeight: number;
  legSpacingX: number;
  tailRestRotX: number;
  furUniforms: BirdFurUniformHandle[];
}

export interface BirdPlumageFactoryContext {
  maxAnisotropy: number;
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T;
  trackMat: <T extends THREE.Material>(m: T) => T;
  trackTex: <T extends THREE.Texture>(t: T) => T;
}

interface TexturePair {
  map: THREE.CanvasTexture;
  normalMap: THREE.DataTexture;
  roughnessMap?: THREE.CanvasTexture;
  aoMap?: THREE.CanvasTexture;
}

/** Ensures a BufferGeometry exposes a second UV channel (`uv2`) required by Three.js `aoMap`. */
function ensureUv2<T extends THREE.BufferGeometry>(geo: T): T {
  const uv = geo.attributes.uv;
  if (uv && !geo.attributes.uv2) {
    geo.setAttribute('uv2', uv);
  }
  return geo;
}

// ============================================================================
// 1. HIGH-RES (1024x1024) BATCHED PAINTERLY SILKY PLUMAGE & ANATOMY TEXTURES
// ============================================================================

function makePrng(seedInit: number): () => number {
  let seed = seedInit >>> 0 || 1;
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

/**
 * Paints thousands of ultra-fine silky longitudinal feather-barb hairlines in 3 batched
 * Canvas2D path passes (fast <25ms even at 1024x1024!) so contour plumage reads as velvety,
 * finely combed real feathers with crisp normal micro-relief.
 */
function paintSilkyFeatherBarbStrokes(
  cCtx: CanvasRenderingContext2D,
  hCtx: CanvasRenderingContext2D,
  w: number,
  h: number,
  count: number,
  rand: () => number,
  lightStroke: string,
  darkStroke: string,
  strokeLenMin: number,
  strokeLenMax: number,
  swayAmt = 0.08,
): void {
  const perPass = Math.max(180, Math.round(count * 0.42));
  cCtx.lineCap = 'round';
  hCtx.lineCap = 'round';

  for (let pass = 0; pass < 3; pass++) {
    const isHighlight = pass === 0;
    const isFine = pass === 2;
    cCtx.strokeStyle = isHighlight ? lightStroke : darkStroke;
    cCtx.lineWidth = isFine ? 0.85 : isHighlight ? 1.15 : 1.25;
    hCtx.strokeStyle = isHighlight
      ? 'rgba(162, 162, 162, 0.36)'
      : isFine
        ? 'rgba(138, 138, 138, 0.24)'
        : 'rgba(98, 98, 98, 0.32)';
    hCtx.lineWidth = isFine ? 1.0 : 1.4;

    cCtx.beginPath();
    hCtx.beginPath();
    for (let i = 0; i < perPass; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const len = strokeLenMin + rand() * (strokeLenMax - strokeLenMin);
      const sway = (rand() - 0.5) * len * swayAmt;
      cCtx.moveTo(x, y);
      cCtx.quadraticCurveTo(x + sway * 0.55, y + len * 0.5, x + sway, y + len);
      hCtx.moveTo(x, y);
      hCtx.lineTo(x + sway, y + len);
    }
    cCtx.stroke();
    hCtx.stroke();
  }
}

/**
 * Helper to paint wrapped horizontal ellipses across the u=0 / u=1 texture seam.
 */
function drawWrappedSoftEllipse(
  ctx: CanvasRenderingContext2D,
  w: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  fillStyle: string | CanvasGradient,
): void {
  ctx.fillStyle = fillStyle;
  for (const shift of [-w, 0, w]) {
    const x = cx + shift;
    if (x + rx < 0 || x - rx > w) continue;
    ctx.beginPath();
    ctx.ellipse(x, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Derives a 256x256 linear micro-roughness texture from a plumage height canvas so raised
 * rachis shafts and sunlit feather rims carry silky satin sheen while basal overlaps stay velvety matte.
 */
function createPlumageRoughnessFromHeightCanvas(
  ctxFactory: BirdPlumageFactoryContext,
  hCanvas: HTMLCanvasElement,
  minRoughness: number,
  maxRoughness: number,
  wrapS: THREE.Wrapping = THREE.RepeatWrapping,
): THREE.CanvasTexture {
  const rw = 256;
  const rh = 256;
  const rCanvas = document.createElement('canvas');
  rCanvas.width = rw;
  rCanvas.height = rh;
  const rCtx = rCanvas.getContext('2d')!;
  rCtx.drawImage(hCanvas, 0, 0, rw, rh);
  const img = rCtx.getImageData(0, 0, rw, rh);
  const d = img.data;
  const span = maxRoughness - minRoughness;
  for (let i = 0; i < d.length; i += 4) {
    const hNorm = d[i] / 255;
    // Higher feather ridge / shaft -> smoother satin sheen; lower crevice -> soft matte
    const rough = Math.max(0.2, Math.min(0.98, maxRoughness - hNorm * span));
    const v = Math.round(rough * 255);
    d[i] = v;
    d[i + 1] = v;
    d[i + 2] = v;
    d[i + 3] = 255;
  }
  rCtx.putImageData(img, 0, 0);
  const tex = ctxFactory.trackTex(new THREE.CanvasTexture(rCanvas));
  tex.wrapS = wrapS;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = ctxFactory.maxAnisotropy;
  return tex;
}

/**
 * Derives a 256x256 linear Ambient Occlusion map from the plumage height canvas,
 * enhanced with soft anatomical macro-crevice shadows (under-wing flank pockets, neck collar,
 * orbital eye sockets, and feather quill-base overlaps) so 3D form & shadows read deeply even in close-ups.
 */
function createPlumageAoFromHeightCanvas(
  ctxFactory: BirdPlumageFactoryContext,
  hCanvas: HTMLCanvasElement,
  kind: 'body' | 'head' | 'wing' | 'blade',
  wrapS: THREE.Wrapping = THREE.RepeatWrapping,
): THREE.CanvasTexture {
  const aw = 256;
  const ah = 256;
  const aCanvas = document.createElement('canvas');
  aCanvas.width = aw;
  aCanvas.height = ah;
  const aCtx = aCanvas.getContext('2d')!;
  aCtx.drawImage(hCanvas, 0, 0, aw, ah);

  const img = aCtx.getImageData(0, 0, aw, ah);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    // Micro-crevice occlusion directly from shingle overlap troughs in the heightmap
    const hNorm = d[i] / 255;
    const microAo = Math.max(0.56, Math.min(1.0, 0.72 + (hNorm - 0.42) * 0.62));
    const v = Math.round(microAo * 255);
    d[i] = v;
    d[i + 1] = v;
    d[i + 2] = v;
    d[i + 3] = 255;
  }
  aCtx.putImageData(img, 0, 0);

  aCtx.globalCompositeOperation = 'multiply';
  if (kind === 'body') {
    // Under-neck collar shadow (top) & lower belly / under-tail shadow (bottom)
    const vertG = aCtx.createLinearGradient(0, 0, 0, ah);
    vertG.addColorStop(0.0, 'rgb(184, 184, 184)');
    vertG.addColorStop(0.14, 'rgb(255, 255, 255)');
    vertG.addColorStop(0.76, 'rgb(248, 248, 248)');
    vertG.addColorStop(1.0, 'rgb(162, 162, 162)');
    aCtx.fillStyle = vertG;
    aCtx.fillRect(0, 0, aw, ah);

    // Lateral under-wing shadow pockets along both flanks (u=0.0 & u=0.5) where folded wings hug torso
    for (const flankU of [0.0, 0.5, 1.0]) {
      const fx = flankU * aw;
      const fy = ah * 0.48;
      const g = aCtx.createRadialGradient(fx, fy, 12, fx, fy, aw * 0.16);
      g.addColorStop(0.0, 'rgb(164, 164, 164)');
      g.addColorStop(0.58, 'rgb(212, 212, 212)');
      g.addColorStop(1.0, 'rgb(255, 255, 255)');
      aCtx.fillStyle = g;
      aCtx.beginPath();
      aCtx.ellipse(fx, fy, aw * 0.16, ah * 0.34, 0, 0, Math.PI * 2);
      aCtx.fill();
    }
  } else if (kind === 'head') {
    // Soft sub-beak chin shadow & recessed orbital socket rings
    const chinG = aCtx.createRadialGradient(aw * 0.25, ah * 0.72, 10, aw * 0.25, ah * 0.72, aw * 0.22);
    chinG.addColorStop(0.0, 'rgb(174, 174, 174)');
    chinG.addColorStop(0.65, 'rgb(228, 228, 228)');
    chinG.addColorStop(1.0, 'rgb(255, 255, 255)');
    aCtx.fillStyle = chinG;
    aCtx.beginPath();
    aCtx.ellipse(aw * 0.25, ah * 0.72, aw * 0.22, ah * 0.22, 0, 0, Math.PI * 2);
    aCtx.fill();

    for (const eyeU of [0.135, 0.365]) {
      const ex = eyeU * aw;
      const ey = ah * 0.43;
      const eg = aCtx.createRadialGradient(ex, ey, 8, ex, ey, aw * 0.095);
      eg.addColorStop(0.0, 'rgb(166, 166, 166)');
      eg.addColorStop(0.6, 'rgb(224, 224, 224)');
      eg.addColorStop(1.0, 'rgb(255, 255, 255)');
      aCtx.fillStyle = eg;
      aCtx.beginPath();
      aCtx.arc(ex, ey, aw * 0.095, 0, Math.PI * 2);
      aCtx.fill();
    }
  } else if (kind === 'wing') {
    // Soft covert-step overlap shadow near leading/basal shoulder edge
    const wg = aCtx.createLinearGradient(0, 0, 0, ah);
    wg.addColorStop(0.0, 'rgb(190, 190, 190)');
    wg.addColorStop(0.22, 'rgb(252, 252, 252)');
    wg.addColorStop(0.84, 'rgb(246, 246, 246)');
    wg.addColorStop(1.0, 'rgb(208, 208, 208)');
    aCtx.fillStyle = wg;
    aCtx.fillRect(0, 0, aw, ah);
  } else {
    // Feather blade: basal quill root tucked under coverts is softly shadowed
    const bg = aCtx.createLinearGradient(0, ah, 0, 0);
    bg.addColorStop(0.0, 'rgb(156, 156, 156)');
    bg.addColorStop(0.32, 'rgb(236, 236, 236)');
    bg.addColorStop(1.0, 'rgb(255, 255, 255)');
    aCtx.fillStyle = bg;
    aCtx.fillRect(0, 0, aw, ah);
  }
  aCtx.globalCompositeOperation = 'source-over';

  const tex = ctxFactory.trackTex(new THREE.CanvasTexture(aCanvas));
  tex.wrapS = wrapS;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = ctxFactory.maxAnisotropy;
  return tex;
}

/**
 * Paints organically staggered overlapping contour feathers (soft feathered basal pocket + subtle
 * per-plume tonal/iridescent tint + delicate rachis shaft + dense diagonal chevron barbules)
 * in batched Canvas2D passes so close-up plumage reads as velvety layered real bird feathers
 * rather than uniform geometric scales.
 */
function paintLayeredContourFeatherTiles(
  cCtx: CanvasRenderingContext2D,
  hCtx: CanvasRenderingContext2D,
  centerX: number,
  w: number,
  h: number,
  bandWidthFrac: number,
  startYFrac: number,
  endYFrac: number,
  rows: number,
  cols: number,
  edgeLight: string,
  edgeShadow: string,
  rachisLight: string,
  iridGlint?: string,
): void {
  const bandW = w * bandWidthFrac;
  const startY = h * startYFrac;
  const endY = h * endYFrac;
  const stepX = bandW / cols;
  const stepY = (endY - startY) / rows;
  const rand = makePrng(
    ((Math.round(centerX * 13) ^ (rows * 7919) ^ (cols * 104729)) >>> 0) || 17,
  );

  // Precompute deterministic organically jittered plume centers & dimensions so every pass aligns
  const plumes: Array<{ fx: number; fy: number; rx: number; ry: number; phase: number }> = [];
  for (let r = 0; r < rows; r++) {
    const rowEnv = Math.sin(((r + 0.5) / rows) * Math.PI);
    const activeCols = Math.max(4, Math.round(cols * (0.64 + rowEnv * 0.36)));
    for (let c = 0; c < activeCols; c++) {
      const jitterX = (rand() - 0.5) * stepX * 0.34;
      const jitterY = (rand() - 0.5) * stepY * 0.32;
      const fx = centerX + (c - (activeCols - 1) * 0.5 + (r % 2) * 0.48) * stepX + jitterX;
      const fy = startY + r * stepY + jitterY;
      const rx = stepX * (0.42 + rand() * 0.14);
      const ry = stepY * (0.86 + rand() * 0.24);
      plumes.push({ fx, fy, rx, ry, phase: rand() });
    }
  }

  cCtx.lineCap = 'round';
  hCtx.lineCap = 'round';

  // 0. Subtle per-feather iridescent micro-tint wash on select sunlit plumes
  if (iridGlint) {
    cCtx.fillStyle = iridGlint;
    cCtx.beginPath();
    for (let i = 0; i < plumes.length; i++) {
      const p = plumes[i];
      if (p.phase < 0.52) continue;
      for (const shift of [-w, 0, w]) {
        const px = p.fx + shift;
        if (px + p.rx < 0 || px - p.rx > w) continue;
        cCtx.moveTo(px + p.rx * 0.72, p.fy + p.ry * 0.36);
        cCtx.ellipse(px, p.fy + p.ry * 0.36, p.rx * 0.72, p.ry * 0.54, 0, 0, Math.PI * 2);
      }
    }
    cCtx.fill();
  }

  // 1. Soft feathered basal overlap shadow (gentle V-tapered plume shadow, never stark fish-scale lines)
  cCtx.strokeStyle = edgeShadow;
  cCtx.lineWidth = 1.65;
  hCtx.strokeStyle = 'rgba(64, 64, 64, 0.44)';
  hCtx.lineWidth = 2.4;
  cCtx.beginPath();
  hCtx.beginPath();
  for (let i = 0; i < plumes.length; i++) {
    const p = plumes[i];
    for (const shift of [-w, 0, w]) {
      const px = p.fx + shift;
      if (px + p.rx < 0 || px - p.rx > w) continue;
      cCtx.moveTo(px - p.rx * 0.86, p.fy + p.ry * 0.18);
      cCtx.quadraticCurveTo(px, p.fy + p.ry * 1.18, px + p.rx * 0.86, p.fy + p.ry * 0.18);
      hCtx.moveTo(px - p.rx * 0.86, p.fy + p.ry * 0.18);
      hCtx.quadraticCurveTo(px, p.fy + p.ry * 1.18, px + p.rx * 0.86, p.fy + p.ry * 0.18);
    }
  }
  cCtx.stroke();
  hCtx.stroke();

  // 2. Delicate luminous outer vane fringe right inside each plume tip
  cCtx.strokeStyle = edgeLight;
  cCtx.lineWidth = 1.15;
  hCtx.strokeStyle = 'rgba(204, 204, 204, 0.38)';
  hCtx.lineWidth = 1.8;
  cCtx.beginPath();
  hCtx.beginPath();
  for (let i = 0; i < plumes.length; i++) {
    const p = plumes[i];
    for (const shift of [-w, 0, w]) {
      const px = p.fx + shift;
      if (px + p.rx < 0 || px - p.rx > w) continue;
      cCtx.moveTo(px - p.rx * 0.78, p.fy + p.ry * 0.14);
      cCtx.quadraticCurveTo(px, p.fy + p.ry * 1.06, px + p.rx * 0.78, p.fy + p.ry * 0.14);
      hCtx.moveTo(px - p.rx * 0.78, p.fy + p.ry * 0.14);
      hCtx.quadraticCurveTo(px, p.fy + p.ry * 1.06, px + p.rx * 0.78, p.fy + p.ry * 0.14);
    }
  }
  cCtx.stroke();
  hCtx.stroke();

  // 3. Delicate central rachis quill glints running down each contour feather
  cCtx.strokeStyle = rachisLight;
  cCtx.lineWidth = 0.9;
  hCtx.strokeStyle = 'rgba(220, 220, 220, 0.34)';
  hCtx.lineWidth = 1.25;
  cCtx.beginPath();
  hCtx.beginPath();
  for (let i = 0; i < plumes.length; i++) {
    const p = plumes[i];
    const quillLen = p.ry * 0.95;
    for (const shift of [-w, 0, w]) {
      const px = p.fx + shift;
      if (px < -8 || px > w + 8) continue;
      cCtx.moveTo(px, p.fy - p.ry * 0.08);
      cCtx.lineTo(px, p.fy + quillLen);
      hCtx.moveTo(px, p.fy - p.ry * 0.08);
      hCtx.lineTo(px, p.fy + quillLen);
    }
  }
  cCtx.stroke();
  hCtx.stroke();

  // 4. Dense fine angled chevron barbules fanning outward from each feather's central rachis
  cCtx.strokeStyle = edgeLight;
  cCtx.lineWidth = 0.68;
  hCtx.strokeStyle = 'rgba(180, 180, 180, 0.28)';
  hCtx.lineWidth = 0.88;
  cCtx.beginPath();
  hCtx.beginPath();
  for (let i = 0; i < plumes.length; i++) {
    const p = plumes[i];
    for (const shift of [-w, 0, w]) {
      const px = p.fx + shift;
      if (px + p.rx < 0 || px - p.rx > w) continue;
      for (let b = 0; b < 4; b++) {
        const by = p.fy + b * (p.ry * 0.21);
        const span = p.rx * (0.56 + b * 0.11);
        const drop = p.ry * 0.26;
        cCtx.moveTo(px - span, by + drop);
        cCtx.lineTo(px, by);
        cCtx.lineTo(px + span, by + drop);
        hCtx.moveTo(px - span, by + drop);
        hCtx.lineTo(px, by);
        hCtx.lineTo(px + span, by + drop);
      }
    }
  }
  cCtx.stroke();
  hCtx.stroke();
}

/**
 * Paints subtle overlapping dorsal mantle/scapular contour feather scallops in a single
 * batched pass so the back has genuine layered avian texture while breast stays silky smooth.
 */
function paintSubtleDorsalFeatherScallops(
  cCtx: CanvasRenderingContext2D,
  hCtx: CanvasRenderingContext2D,
  backX: number,
  w: number,
  h: number,
  edgeLight: string,
  edgeShadow: string,
): void {
  paintLayeredContourFeatherTiles(
    cCtx,
    hCtx,
    backX,
    w,
    h,
    0.36,
    0.09,
    0.74,
    16,
    11,
    edgeLight,
    edgeShadow,
    edgeLight,
  );
}

/**
 * Generates a crisp 1024x1024 velvety painterly silky plumage PBR texture pair
 * for the anatomically sculpted torso:
 * - Lathe UV: u=0.75 is front breast (+Z), u=0.25 is back mantle (-Z), y=0 is top neck, y=h is rump/belly.
 */
function createHighResBodyTexturePair(
  ctxFactory: BirdPlumageFactoryContext,
  species: WindowBirdSpeciesId,
): TexturePair {
  const w = 1024;
  const h = 1024;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = w;
  cCanvas.height = h;
  const cCtx = cCanvas.getContext('2d')!;

  const hCanvas = document.createElement('canvas');
  const hw = 384;
  const hh = 384;
  hCanvas.width = hw;
  hCanvas.height = hh;
  const hCtx = hCanvas.getContext('2d')!;
  hCtx.scale(hw / w, hh / h);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, w, h);

  const rand = makePrng(species === 'robin' ? 0x2419a3 : species === 'budgie' ? 0x628c1f : 0x91e42c);
  const frontX = w * 0.75;
  const backX = w * 0.25;

  if (species === 'robin') {
    const baseG = cCtx.createLinearGradient(0, 0, 0, h);
    baseG.addColorStop(0.0, '#64513a');
    baseG.addColorStop(0.54, '#594732');
    baseG.addColorStop(0.77, '#91806a');
    baseG.addColorStop(1.0, '#ddd4c5');
    cCtx.fillStyle = baseG;
    cCtx.fillRect(0, 0, w, h);

    // Sunlit olive-ochre back saddle glow
    const backG = cCtx.createRadialGradient(backX, h * 0.36, 24, backX, h * 0.38, w * 0.28);
    backG.addColorStop(0.0, 'rgba(142, 118, 86, 0.58)');
    backG.addColorStop(1.0, 'rgba(142, 118, 86, 0)');
    drawWrappedSoftEllipse(cCtx, w, backX, h * 0.38, w * 0.28, h * 0.34, backG);

    // Subtle layered scapular/mantle contour scallops on the back
    paintSubtleDorsalFeatherScallops(
      cCtx,
      hCtx,
      backX,
      w,
      h,
      'rgba(182, 158, 122, 0.22)',
      'rgba(34, 24, 14, 0.22)',
    );

    // Authentic powdery slate-blue lateral collar framing the orange breast bib
    const collarG = cCtx.createRadialGradient(frontX, h * 0.32, w * 0.14, frontX, h * 0.34, w * 0.33);
    collarG.addColorStop(0.0, 'rgba(132, 147, 156, 0.94)');
    collarG.addColorStop(0.72, 'rgba(116, 132, 140, 0.8)');
    collarG.addColorStop(1.0, 'rgba(116, 132, 140, 0)');
    drawWrappedSoftEllipse(cCtx, w, frontX, h * 0.34, w * 0.33, h * 0.42, collarG);

    // Soft warm cream-ivory lower belly below the orange breast
    const bellyG = cCtx.createRadialGradient(frontX, h * 0.84, 28, frontX, h * 0.82, w * 0.32);
    bellyG.addColorStop(0.0, '#f3eee4');
    bellyG.addColorStop(0.68, '#e3dbcc');
    bellyG.addColorStop(1.0, 'rgba(227, 219, 204, 0)');
    drawWrappedSoftEllipse(cCtx, w, frontX, h * 0.82, w * 0.34, h * 0.27, bellyG);

    // Luminous velvety rufous-orange European Robin breast bib with fine feathered lower transition
    const bibG = cCtx.createRadialGradient(frontX, h * 0.28, 18, frontX, h * 0.31, w * 0.25);
    bibG.addColorStop(0.0, '#f8802e');
    bibG.addColorStop(0.54, '#e3611d');
    bibG.addColorStop(0.84, '#c44913');
    bibG.addColorStop(1.0, 'rgba(196, 73, 19, 0)');
    drawWrappedSoftEllipse(cCtx, w, frontX, h * 0.31, w * 0.24, h * 0.37, bibG);

    // Softly staggered silky breast & flank plumes so Robin's orange bib & cream belly read as plush down
    paintLayeredContourFeatherTiles(
      cCtx,
      hCtx,
      frontX,
      w,
      h,
      0.58,
      0.1,
      0.88,
      20,
      16,
      'rgba(255, 232, 198, 0.16)',
      'rgba(62, 34, 16, 0.068)',
      'rgba(255, 246, 228, 0.15)',
      'rgba(255, 202, 136, 0.065)',
    );

    paintSilkyFeatherBarbStrokes(
      cCtx,
      hCtx,
      w,
      h,
      7200,
      rand,
      'rgba(255, 242, 222, 0.16)',
      'rgba(34, 22, 12, 0.11)',
      22,
      58,
      0.08,
    );
  } else if (species === 'budgie') {
    const baseG = cCtx.createLinearGradient(0, 0, 0, h);
    baseG.addColorStop(0.0, '#78cef2');
    baseG.addColorStop(0.24, '#50b5e6');
    baseG.addColorStop(0.68, '#2f91ce');
    baseG.addColorStop(1.0, '#1f6aa6');
    cCtx.fillStyle = baseG;
    cCtx.fillRect(0, 0, w, h);

    // Soft bright turquoise chest sheen
    const chestG = cCtx.createRadialGradient(frontX, h * 0.42, 24, frontX, h * 0.44, w * 0.28);
    chestG.addColorStop(0.0, 'rgba(156, 228, 255, 0.5)');
    chestG.addColorStop(1.0, 'rgba(156, 228, 255, 0)');
    drawWrappedSoftEllipse(cCtx, w, frontX, h * 0.44, w * 0.28, h * 0.38, chestG);

    // Cream-white upper throat collar transitioning smoothly from face mask
    const throatG = cCtx.createRadialGradient(frontX, h * 0.06, 16, frontX, h * 0.08, w * 0.24);
    throatG.addColorStop(0.0, '#fcf8eb');
    throatG.addColorStop(0.68, '#f0ead6');
    throatG.addColorStop(1.0, 'rgba(240, 234, 214, 0)');
    drawWrappedSoftEllipse(cCtx, w, frontX, h * 0.08, w * 0.24, h * 0.14, throatG);

    // Cream mantle ground on upper back + crisp slender wavy charcoal budgie shell bars
    const mantleG = cCtx.createRadialGradient(backX, h * 0.26, 24, backX, h * 0.28, w * 0.26);
    mantleG.addColorStop(0.0, '#faf5e4');
    mantleG.addColorStop(0.75, '#ede6d0');
    mantleG.addColorStop(1.0, 'rgba(237, 230, 208, 0)');
    drawWrappedSoftEllipse(cCtx, w, backX, h * 0.28, w * 0.25, h * 0.32, mantleG);

    // Crisp authentic wavy horizontal budgie back bars + delicate cream highlight fringe
    cCtx.lineCap = 'round';
    for (let r = 0; r < 16; r++) {
      const y = h * 0.04 + r * (h * 0.032);
      const halfSpan = w * (0.21 * Math.sin(Math.min(1, (r + 1) / 16) * Math.PI * 0.88 + 0.18));
      cCtx.strokeStyle = 'rgba(255, 252, 240, 0.42)';
      cCtx.lineWidth = 6.2 + (r / 16) * 2.8;
      cCtx.beginPath();
      for (let sx = -halfSpan; sx <= halfSpan; sx += 8) {
        const wave = Math.sin((sx / 34) * Math.PI) * 4.0;
        const px = backX + sx;
        const py = y + wave + 2.2;
        if (sx === -halfSpan) cCtx.moveTo(px, py);
        else cCtx.lineTo(px, py);
      }
      cCtx.stroke();

      cCtx.strokeStyle = 'rgba(20, 24, 34, 0.92)';
      cCtx.lineWidth = 4.2 + (r / 16) * 2.5;
      cCtx.beginPath();
      for (let sx = -halfSpan; sx <= halfSpan; sx += 8) {
        const wave = Math.sin((sx / 34) * Math.PI) * 4.0;
        const px = backX + sx;
        const py = y + wave;
        if (sx === -halfSpan) cCtx.moveTo(px, py);
        else cCtx.lineTo(px, py);
      }
      cCtx.stroke();
    }

    // Shimmering softly staggered sky-blue breast plumes with delicate turquoise-cobalt iridescence
    paintLayeredContourFeatherTiles(
      cCtx,
      hCtx,
      frontX,
      w,
      h,
      0.56,
      0.12,
      0.88,
      20,
      16,
      'rgba(218, 250, 255, 0.18)',
      'rgba(18, 60, 108, 0.072)',
      'rgba(240, 252, 255, 0.17)',
      'rgba(124, 238, 255, 0.085)',
    );

    paintSilkyFeatherBarbStrokes(
      cCtx,
      hCtx,
      w,
      h,
      7000,
      rand,
      'rgba(232, 252, 255, 0.18)',
      'rgba(14, 42, 78, 0.11)',
      22,
      56,
      0.06,
    );
  } else {
    // Grey Cockatiel: silky powdery dove-grey body + pearl chest + subtle dorsal scallops + yellow throat
    const baseG = cCtx.createLinearGradient(0, 0, 0, h);
    baseG.addColorStop(0.0, '#a3a8b2');
    baseG.addColorStop(0.45, '#8c929c');
    baseG.addColorStop(1.0, '#727882');
    cCtx.fillStyle = baseG;
    cCtx.fillRect(0, 0, w, h);

    paintSubtleDorsalFeatherScallops(
      cCtx,
      hCtx,
      backX,
      w,
      h,
      'rgba(224, 228, 236, 0.2)',
      'rgba(48, 52, 60, 0.18)',
    );

    const chestG = cCtx.createRadialGradient(frontX, h * 0.44, 28, frontX, h * 0.46, w * 0.3);
    chestG.addColorStop(0.0, 'rgba(206, 210, 218, 0.46)');
    chestG.addColorStop(1.0, 'rgba(206, 210, 218, 0)');
    drawWrappedSoftEllipse(cCtx, w, frontX, h * 0.46, w * 0.3, h * 0.42, chestG);

    const throatG = cCtx.createRadialGradient(frontX, h * 0.05, 16, frontX, h * 0.07, w * 0.22);
    throatG.addColorStop(0.0, 'rgba(252, 232, 134, 0.92)');
    throatG.addColorStop(0.65, 'rgba(238, 216, 126, 0.52)');
    throatG.addColorStop(1.0, 'rgba(238, 216, 126, 0)');
    drawWrappedSoftEllipse(cCtx, w, frontX, h * 0.07, w * 0.22, h * 0.14, throatG);

    // Soft pearlescent dove-grey breast plumes with subtle opalescent silver-champagne shimmer
    paintLayeredContourFeatherTiles(
      cCtx,
      hCtx,
      frontX,
      w,
      h,
      0.58,
      0.12,
      0.88,
      20,
      16,
      'rgba(246, 249, 255, 0.18)',
      'rgba(44, 48, 58, 0.072)',
      'rgba(255, 255, 255, 0.17)',
      'rgba(248, 244, 224, 0.075)',
    );

    paintSilkyFeatherBarbStrokes(
      cCtx,
      hCtx,
      w,
      h,
      7000,
      rand,
      'rgba(246, 249, 254, 0.17)',
      'rgba(40, 44, 52, 0.11)',
      22,
      56,
      0.06,
    );
  }

  const map = ctxFactory.trackTex(new THREE.CanvasTexture(cCanvas));
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = ctxFactory.maxAnisotropy;

  const normalMap = ctxFactory.trackTex(
    createNormalMapFromHeightCanvas(hCanvas, 1.06, true, ctxFactory.maxAnisotropy),
  );
  const roughnessMap = createPlumageRoughnessFromHeightCanvas(ctxFactory, hCanvas, 0.52, 0.88);
  const aoMap = createPlumageAoFromHeightCanvas(ctxFactory, hCanvas, 'body');
  return { map, normalMap, roughnessMap, aoMap };
}

/**
 * Generates a crisp 1024x1024 silky directional facial & crown plumage map for the sculpted avian skull.
 */
function createHighResHeadTexturePair(
  ctxFactory: BirdPlumageFactoryContext,
  species: WindowBirdSpeciesId,
): TexturePair {
  const w = 1024;
  const h = 1024;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = w;
  cCanvas.height = h;
  const cCtx = cCanvas.getContext('2d')!;

  const hCanvas = document.createElement('canvas');
  const hw = 384;
  const hh = 384;
  hCanvas.width = hw;
  hCanvas.height = hh;
  const hCtx = hCanvas.getContext('2d')!;
  hCtx.scale(hw / w, hh / h);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, w, h);

  const rand = makePrng(species === 'robin' ? 0x55a123 : species === 'budgie' ? 0x77b944 : 0x33c812);
  const frontX = w * 0.25;
  const backX = w * 0.75;

  if (species === 'robin') {
    const crownG = cCtx.createLinearGradient(0, 0, 0, h);
    crownG.addColorStop(0.0, '#5a4732');
    crownG.addColorStop(0.55, '#6b563e');
    crownG.addColorStop(1.0, '#5a4834');
    cCtx.fillStyle = crownG;
    cCtx.fillRect(0, 0, w, h);

    // Soft slate-blue lateral ear-covert border framing the orange face mask
    const collarG = cCtx.createRadialGradient(frontX, h * 0.56, w * 0.14, frontX, h * 0.56, w * 0.29);
    collarG.addColorStop(0.0, 'rgba(132, 146, 154, 0.88)');
    collarG.addColorStop(0.76, 'rgba(118, 133, 142, 0.72)');
    collarG.addColorStop(1.0, 'rgba(118, 133, 142, 0)');
    drawWrappedSoftEllipse(cCtx, w, frontX, h * 0.58, w * 0.29, h * 0.36, collarG);

    // Velvety glowing rufous-orange Robin forehead, lores, cheeks & throat
    const maskG = cCtx.createRadialGradient(frontX, h * 0.56, 24, frontX, h * 0.56, w * 0.23);
    maskG.addColorStop(0.0, '#f67e2f');
    maskG.addColorStop(0.62, '#e1601f');
    maskG.addColorStop(0.86, '#c74c15');
    maskG.addColorStop(1.0, 'rgba(199, 76, 21, 0)');
    drawWrappedSoftEllipse(cCtx, w, frontX, h * 0.56, w * 0.23, h * 0.31, maskG);

    paintSilkyFeatherBarbStrokes(
      cCtx,
      hCtx,
      w,
      h,
      3200,
      rand,
      'rgba(255, 238, 214, 0.11)',
      'rgba(28, 18, 10, 0.10)',
      16,
      38,
      0.12,
    );
  } else if (species === 'budgie') {
    const baseG = cCtx.createLinearGradient(0, 0, 0, h);
    baseG.addColorStop(0.0, '#faf6e6');
    baseG.addColorStop(0.6, '#f5f0de');
    baseG.addColorStop(1.0, '#ede6d1');
    cCtx.fillStyle = baseG;
    cCtx.fillRect(0, 0, w, h);

    // Crisp narrow charcoal-black wavy stripes across crown & nape
    cCtx.strokeStyle = 'rgba(24, 28, 38, 0.86)';
    cCtx.lineCap = 'round';
    for (let r = 0; r < 16; r++) {
      const v = 0.13 + r * 0.05;
      const y = v * h;
      const span = v < 0.36 ? w * 0.38 : w * 0.28;
      cCtx.lineWidth = v < 0.34 ? 3.4 : 4.2;
      cCtx.beginPath();
      for (let sx = -span; sx <= span; sx += 8) {
        const wave = Math.sin((sx / 24) * Math.PI) * 3.0;
        const px = backX + sx;
        const py = y + wave;
        if (sx === -span) cCtx.moveTo(px, py);
        else cCtx.lineTo(px, py);
      }
      cCtx.stroke();
    }

    const foreG = cCtx.createRadialGradient(frontX, h * 0.5, 32, frontX, h * 0.52, w * 0.22);
    foreG.addColorStop(0.0, '#fcf8ea');
    foreG.addColorStop(0.78, '#f6f1df');
    foreG.addColorStop(1.0, 'rgba(246, 241, 223, 0)');
    drawWrappedSoftEllipse(cCtx, w, frontX, h * 0.52, w * 0.23, h * 0.34, foreG);

    // Royal-violet elongated cheek patches below eyes
    for (const cheekU of [0.135, 0.365]) {
      const cx = cheekU * w;
      const cy = 0.61 * h;
      const g = cCtx.createRadialGradient(cx, cy, 4, cx, cy, 36);
      g.addColorStop(0.0, '#2943a4');
      g.addColorStop(0.75, '#3b59b8');
      g.addColorStop(1.0, 'rgba(59, 89, 184, 0)');
      cCtx.fillStyle = g;
      cCtx.beginPath();
      cCtx.ellipse(cx, cy, 38, 24, 0, 0, Math.PI * 2);
      cCtx.fill();
    }
    // 6 crisp velvety black throat necklace spots
    for (const spotU of [0.165, 0.198, 0.23, 0.27, 0.302, 0.335]) {
      const sx = spotU * w;
      const sy = (0.71 + Math.abs(spotU - 0.25) * 0.38) * h;
      cCtx.fillStyle = '#181a22';
      cCtx.beginPath();
      cCtx.ellipse(sx, sy, 10.4, 12.8, 0, 0, Math.PI * 2);
      cCtx.fill();
    }

    paintSilkyFeatherBarbStrokes(
      cCtx,
      hCtx,
      w,
      h,
      3000,
      rand,
      'rgba(255, 255, 250, 0.11)',
      'rgba(48, 44, 38, 0.07)',
      16,
      36,
      0.1,
    );
  } else {
    const baseG = cCtx.createLinearGradient(0, 0, 0, h);
    baseG.addColorStop(0.0, '#999fa8');
    baseG.addColorStop(0.55, '#888e98');
    baseG.addColorStop(1.0, '#787e88');
    cCtx.fillStyle = baseG;
    cCtx.fillRect(0, 0, w, h);

    const faceG = cCtx.createRadialGradient(frontX, h * 0.48, 36, frontX, h * 0.5, w * 0.32);
    faceG.addColorStop(0.0, '#fcee92');
    faceG.addColorStop(0.64, '#f5de74');
    faceG.addColorStop(0.86, '#e0c55c');
    faceG.addColorStop(1.0, 'rgba(224, 197, 92, 0)');
    drawWrappedSoftEllipse(cCtx, w, frontX, h * 0.5, w * 0.31, h * 0.42, faceG);

    // Vibrant tangerine-orange circular cockatiel ear-cheek patches with silky radiating feather strokes
    for (const cheekU of [0.115, 0.385]) {
      const cx = cheekU * w;
      const cy = 0.56 * h;
      const g = cCtx.createRadialGradient(cx, cy, 6, cx, cy, 68);
      g.addColorStop(0.0, '#f45b14');
      g.addColorStop(0.68, '#ea5818');
      g.addColorStop(0.92, 'rgba(234, 92, 28, 0.65)');
      g.addColorStop(1.0, 'rgba(234, 92, 28, 0)');
      cCtx.fillStyle = g;
      cCtx.beginPath();
      cCtx.arc(cx, cy, 68, 0, Math.PI * 2);
      cCtx.fill();

      cCtx.strokeStyle = 'rgba(255, 184, 102, 0.26)';
      cCtx.lineWidth = 1.8;
      cCtx.beginPath();
      for (let a = 0; a < 44; a++) {
        const ang = (a / 44) * Math.PI * 2;
        cCtx.moveTo(cx + Math.cos(ang) * 8, cy + Math.sin(ang) * 8);
        cCtx.lineTo(cx + Math.cos(ang) * 62, cy + Math.sin(ang) * 62);
      }
      cCtx.stroke();
    }

    paintSilkyFeatherBarbStrokes(
      cCtx,
      hCtx,
      w,
      h,
      3000,
      rand,
      'rgba(255, 252, 232, 0.11)',
      'rgba(48, 46, 42, 0.08)',
      16,
      38,
      0.1,
    );
  }

  // Fine crown, lore & auricular micro-feather plumes + tiny rachis glints for close-up portrait realism
  paintLayeredContourFeatherTiles(
    cCtx,
    hCtx,
    w * 0.5,
    w,
    h,
    0.96,
    0.1,
    0.82,
    15,
    22,
    'rgba(255, 250, 238, 0.12)',
    'rgba(28, 22, 16, 0.065)',
    'rgba(255, 252, 244, 0.12)',
  );

  const map = ctxFactory.trackTex(new THREE.CanvasTexture(cCanvas));
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = ctxFactory.maxAnisotropy;

  const normalMap = ctxFactory.trackTex(
    createNormalMapFromHeightCanvas(hCanvas, 0.94, true, ctxFactory.maxAnisotropy),
  );
  const roughnessMap = createPlumageRoughnessFromHeightCanvas(ctxFactory, hCanvas, 0.54, 0.86);
  const aoMap = createPlumageAoFromHeightCanvas(ctxFactory, hCanvas, 'head');
  return { map, normalMap, roughnessMap, aoMap };
}

/**
 * Generates a crisp 256x512 directional flight-feather blade PBR texture pair
 * (glossy central rachis shaft + batched angled interlocking barbs + pale vane margins).
 */
function createSolidFeatherBladeTextures(
  ctxFactory: BirdPlumageFactoryContext,
  palette: {
    baseHex: string;
    midHex: string;
    edgeHex: string;
    shaftHex: string;
    barred?: boolean;
    barDarkHex?: string;
    tipBandHex?: string;
    pearlTipHex?: string;
  },
): TexturePair {
  const w = 384;
  const h = 768;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = w;
  cCanvas.height = h;
  const cCtx = cCanvas.getContext('2d')!;

  const hCanvas = document.createElement('canvas');
  const hw = 192;
  const hh = 384;
  hCanvas.width = hw;
  hCanvas.height = hh;
  const hCtx = hCanvas.getContext('2d')!;
  hCtx.scale(hw / w, hh / h);

  const bg = cCtx.createLinearGradient(0, h, 0, 0);
  bg.addColorStop(0.0, palette.baseHex);
  bg.addColorStop(0.55, palette.midHex);
  bg.addColorStop(0.92, palette.edgeHex);
  bg.addColorStop(1.0, palette.tipBandHex ?? palette.edgeHex);
  cCtx.fillStyle = bg;
  cCtx.fillRect(0, 0, w, h);

  hCtx.fillStyle = '#868686';
  hCtx.fillRect(0, 0, w, h);

  const sideGrad = cCtx.createLinearGradient(0, 0, w, 0);
  sideGrad.addColorStop(0.0, palette.edgeHex);
  sideGrad.addColorStop(0.11, 'rgba(0,0,0,0)');
  sideGrad.addColorStop(0.89, 'rgba(0,0,0,0)');
  sideGrad.addColorStop(1.0, palette.edgeHex);
  cCtx.save();
  cCtx.globalAlpha = 0.42;
  cCtx.fillStyle = sideGrad;
  cCtx.fillRect(0, 0, w, h);
  cCtx.restore();

  // Subtle satin-sheen specular band along outer feather vane for authentic directional iridescence read
  const vaneSheen = cCtx.createLinearGradient(0, 0, w, 0);
  vaneSheen.addColorStop(0.0, 'rgba(255, 252, 245, 0.0)');
  vaneSheen.addColorStop(0.28, 'rgba(255, 250, 238, 0.07)');
  vaneSheen.addColorStop(0.5, 'rgba(0, 0, 0, 0.0)');
  vaneSheen.addColorStop(0.72, 'rgba(255, 250, 238, 0.09)');
  vaneSheen.addColorStop(1.0, 'rgba(255, 252, 245, 0.0)');
  cCtx.fillStyle = vaneSheen;
  cCtx.fillRect(0, 0, w, h);

  if (palette.barred && palette.barDarkHex) {
    cCtx.fillStyle = palette.barDarkHex;
    for (let r = 0; r < 7; r++) {
      const y = h * 0.13 + r * (h * 0.12);
      cCtx.beginPath();
      cCtx.ellipse(w * 0.5, y, w * 0.35, h * 0.038, 0, 0, Math.PI * 2);
      cCtx.fill();
    }
  }

  if (palette.tipBandHex) {
    const tipGrad = cCtx.createLinearGradient(0, 0, 0, h * 0.16);
    tipGrad.addColorStop(0.0, palette.tipBandHex);
    tipGrad.addColorStop(0.58, palette.tipBandHex);
    tipGrad.addColorStop(1.0, 'rgba(0,0,0,0)');
    cCtx.fillStyle = tipGrad;
    cCtx.fillRect(0, 0, w, h * 0.16);
  }

  // Delicate pearlescent mother-of-pearl veil concentrated at the distal feather tip (y=0 -> uv.y=1)
  const pearlTip = cCtx.createLinearGradient(0, 0, 0, h * 0.24);
  pearlTip.addColorStop(0.0, palette.pearlTipHex ?? 'rgba(252, 248, 255, 0.14)');
  pearlTip.addColorStop(0.45, palette.pearlTipHex ?? 'rgba(244, 248, 255, 0.06)');
  pearlTip.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  cCtx.save();
  cCtx.globalAlpha = 0.58;
  cCtx.fillStyle = pearlTip;
  cCtx.fillRect(0, 0, w, h * 0.24);
  cCtx.restore();

  // Soft basal overlap shadow near quill insertion root so overlapping flight feathers show rich depth
  const rootShade = cCtx.createLinearGradient(0, h, 0, h * 0.62);
  rootShade.addColorStop(0.0, 'rgba(10, 8, 6, 0.38)');
  rootShade.addColorStop(1.0, 'rgba(10, 8, 6, 0.0)');
  cCtx.fillStyle = rootShade;
  cCtx.fillRect(0, h * 0.62, w, h * 0.38);

  const cx = w * 0.5;
  const rows = 240;
  for (let pass = 0; pass < 3; pass++) {
    const light = pass === 0;
    const fine = pass === 2;
    cCtx.strokeStyle = light
      ? 'rgba(255, 252, 244, 0.21)'
      : fine
        ? 'rgba(255, 244, 226, 0.11)'
        : 'rgba(12, 9, 6, 0.24)';
    cCtx.lineWidth = fine ? 1.4 : 2.3;
    hCtx.strokeStyle = light ? '#d2d2d2' : fine ? '#a4a4a4' : '#565656';
    hCtx.lineWidth = fine ? 1.8 : 3.0;

    cCtx.beginPath();
    hCtx.beginPath();
    for (let i = pass; i < rows; i += 3) {
      const t = i / (rows - 1);
      const yRoot = h - 10 - t * (h - 24);
      for (const side of [-1, 1] as const) {
        const endX = cx + side * (w * 0.52);
        const endY = yRoot - w * (fine ? 0.31 : 0.36);
        cCtx.moveTo(cx, yRoot);
        cCtx.quadraticCurveTo(cx + side * w * 0.24, yRoot - w * 0.14, endX, endY);
        hCtx.moveTo(cx, yRoot);
        hCtx.lineTo(endX, endY);
      }
    }
    cCtx.stroke();
    hCtx.stroke();
  }

  // Luminous velvety barbule micro-filaments right along the distal feather tip margin
  cCtx.strokeStyle = palette.pearlTipHex ?? 'rgba(255, 250, 245, 0.22)';
  cCtx.lineWidth = 1.25;
  cCtx.beginPath();
  for (let i = 0; i < 42; i++) {
    const t = i / 41;
    const yRoot = h * 0.24 * (1 - t) + 10;
    for (const side of [-1, 1] as const) {
      const startX = cx + side * (w * (0.08 + t * 0.06));
      const endX = cx + side * (w * (0.48 - t * 0.22));
      const endY = Math.max(2, yRoot - w * (0.22 - t * 0.08));
      cCtx.moveTo(startX, yRoot);
      cCtx.quadraticCurveTo((startX + endX) * 0.5, yRoot - w * 0.09, endX, endY);
    }
  }
  cCtx.stroke();

  // Dark rachis shadow groove + glossy pale central quill shaft highlight
  cCtx.strokeStyle = 'rgba(12, 8, 6, 0.34)';
  cCtx.lineWidth = 14.5;
  cCtx.beginPath();
  cCtx.moveTo(cx, h);
  cCtx.lineTo(cx, 18);
  cCtx.stroke();

  cCtx.strokeStyle = palette.shaftHex;
  cCtx.lineWidth = 8.8;
  cCtx.beginPath();
  cCtx.moveTo(cx, h);
  cCtx.lineTo(cx, 18);
  cCtx.stroke();

  cCtx.strokeStyle = 'rgba(255, 252, 245, 0.48)';
  cCtx.lineWidth = 3.0;
  cCtx.beginPath();
  cCtx.moveTo(cx - 2.0, h - 16);
  cCtx.lineTo(cx - 1.4, 24);
  cCtx.stroke();

  hCtx.strokeStyle = '#f2f2f2';
  hCtx.lineWidth = 11.5;
  hCtx.beginPath();
  hCtx.moveTo(cx, h);
  hCtx.lineTo(cx, 18);
  hCtx.stroke();

  const map = ctxFactory.trackTex(new THREE.CanvasTexture(cCanvas));
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = ctxFactory.maxAnisotropy;

  const normalMap = ctxFactory.trackTex(
    createNormalMapFromHeightCanvas(hCanvas, 1.45, false, ctxFactory.maxAnisotropy),
  );
  const roughnessMap = createPlumageRoughnessFromHeightCanvas(
    ctxFactory,
    hCanvas,
    0.42,
    0.82,
    THREE.ClampToEdgeWrapping,
  );
  const aoMap = createPlumageAoFromHeightCanvas(
    ctxFactory,
    hCanvas,
    'blade',
    THREE.ClampToEdgeWrapping,
  );
  return { map, normalMap, roughnessMap, aoMap };
}

/**
 * Generates a sharp 1024x1024 layered wing-covert texture for the 3D sculpted wing shoulder/forearm airfoil.
 */
function createWingCovertTexturePair(
  ctxFactory: BirdPlumageFactoryContext,
  species: WindowBirdSpeciesId,
): TexturePair {
  const w = 768;
  const h = 768;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = w;
  cCanvas.height = h;
  const cCtx = cCanvas.getContext('2d')!;

  const hCanvas = document.createElement('canvas');
  const hw = 256;
  const hh = 256;
  hCanvas.width = hw;
  hCanvas.height = hh;
  const hCtx = hCanvas.getContext('2d')!;
  hCtx.scale(hw / w, hh / h);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, w, h);

  const rand = makePrng(0x9a1c3 ^ species.charCodeAt(0));

  if (species === 'robin') {
    const g = cCtx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0.0, '#5a4733');
    g.addColorStop(0.56, '#6d573e');
    g.addColorStop(0.64, '#cca97a'); // Upper median covert pale buff bar
    g.addColorStop(0.7, '#644f38');
    g.addColorStop(0.87, '#dabc8e'); // Crisp primary greater-covert buff Robin wingbar!
    g.addColorStop(0.94, '#5e4934');
    g.addColorStop(1.0, '#52402d');
    cCtx.fillStyle = g;
    cCtx.fillRect(0, 0, w, h);

    // Rich overlapping lesser/median/greater covert feather shingles with barbule chevrons
    paintLayeredContourFeatherTiles(
      cCtx,
      hCtx,
      w * 0.5,
      w,
      h,
      1.0,
      0.06,
      0.92,
      11,
      9,
      'rgba(218, 188, 146, 0.36)',
      'rgba(24, 16, 10, 0.32)',
      'rgba(238, 214, 178, 0.28)',
    );
  } else if (species === 'budgie') {
    cCtx.fillStyle = '#f6f0dc';
    cCtx.fillRect(0, 0, w, h);
    const rows = 9;
    const cols = 8;
    const stepX = w / cols;
    const stepY = h / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cx = (c + (r % 2) * 0.5) * stepX;
        const cy = (r + 0.5) * stepY;

        // Soft basal shadow pocket beneath each overlapping scalloped budgie wing pearl
        cCtx.fillStyle = 'rgba(18, 22, 32, 0.26)';
        cCtx.beginPath();
        cCtx.ellipse(cx, cy + 5, stepX * 0.4, stepY * 0.38, 0, 0, Math.PI * 2);
        cCtx.fill();

        cCtx.fillStyle = '#191d28';
        cCtx.beginPath();
        cCtx.ellipse(cx, cy, stepX * 0.35, stepY * 0.33, 0, 0, Math.PI * 2);
        cCtx.fill();
        cCtx.strokeStyle = '#fcf8eb';
        cCtx.lineWidth = 10.5;
        cCtx.stroke();

        // Delicate pale central rachis & inner shimmer sheen on dark pearl center
        cCtx.strokeStyle = 'rgba(176, 210, 240, 0.22)';
        cCtx.lineWidth = 2.0;
        cCtx.beginPath();
        cCtx.moveTo(cx, cy - stepY * 0.28);
        cCtx.lineTo(cx, cy + stepY * 0.26);
        cCtx.stroke();

        hCtx.fillStyle = '#a4a4a4';
        hCtx.beginPath();
        hCtx.ellipse(cx, cy, stepX * 0.37, stepY * 0.35, 0, 0, Math.PI * 2);
        hCtx.fill();
        hCtx.strokeStyle = '#4e4e4e';
        hCtx.lineWidth = 4.5;
        hCtx.stroke();
      }
    }
  } else {
    const g = cCtx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0.0, '#727882');
    g.addColorStop(0.55, '#898f9a');
    g.addColorStop(1.0, '#666c76');
    cCtx.fillStyle = g;
    cCtx.fillRect(0, 0, w, h);

    // Rich pearlescent silver-dove overlapping covert feather shingles with chevron barbules
    paintLayeredContourFeatherTiles(
      cCtx,
      hCtx,
      w * 0.5,
      w,
      h,
      1.0,
      0.06,
      0.92,
      11,
      9,
      'rgba(240, 244, 250, 0.32)',
      'rgba(34, 38, 46, 0.28)',
      'rgba(252, 254, 255, 0.26)',
    );
  }

  paintSilkyFeatherBarbStrokes(
    cCtx,
    hCtx,
    w,
    h,
    3400,
    rand,
    'rgba(255, 250, 242, 0.14)',
    'rgba(18, 14, 10, 0.12)',
    26,
    64,
    0.06,
  );

  const map = ctxFactory.trackTex(new THREE.CanvasTexture(cCanvas));
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = ctxFactory.maxAnisotropy;

  const normalMap = ctxFactory.trackTex(
    createNormalMapFromHeightCanvas(hCanvas, 1.12, true, ctxFactory.maxAnisotropy),
  );
  const roughnessMap = createPlumageRoughnessFromHeightCanvas(ctxFactory, hCanvas, 0.48, 0.86);
  const aoMap = createPlumageAoFromHeightCanvas(ctxFactory, hCanvas, 'wing');
  return { map, normalMap, roughnessMap, aoMap };
}

/**
 * Generates authentic high-detail overlapping avian tarsus & toe scales (scutes + reticulate grain).
 */
function createBirdLegScaleTextures(
  ctxFactory: BirdPlumageFactoryContext,
  baseHex: string,
  grooveHex: string,
  highlightHex: string,
): TexturePair {
  const w = 256;
  const h = 512;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = w;
  cCanvas.height = h;
  const cCtx = cCanvas.getContext('2d')!;

  const hCanvas = document.createElement('canvas');
  const hw = 128;
  const hh = 256;
  hCanvas.width = hw;
  hCanvas.height = hh;
  const hCtx = hCanvas.getContext('2d')!;
  hCtx.scale(hw / w, hh / h);

  cCtx.fillStyle = baseHex;
  cCtx.fillRect(0, 0, w, h);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, w, h);

  const scuteRows = 28;
  const rowH = h / scuteRows;
  for (let r = 0; r < scuteRows; r++) {
    const y = r * rowH;
    const g = cCtx.createLinearGradient(0, y, 0, y + rowH);
    g.addColorStop(0.0, grooveHex);
    g.addColorStop(0.2, highlightHex);
    g.addColorStop(0.74, baseHex);
    g.addColorStop(1.0, grooveHex);
    cCtx.fillStyle = g;
    cCtx.fillRect(0, y, w, rowH);

    // Subtle arched anterior tarsal scute bevel highlight
    cCtx.strokeStyle = 'rgba(255, 246, 232, 0.16)';
    cCtx.lineWidth = 1.4;
    cCtx.beginPath();
    cCtx.moveTo(0, y + rowH * 0.28);
    cCtx.quadraticCurveTo(w * 0.5, y + rowH * 0.12, w, y + rowH * 0.28);
    cCtx.stroke();

    const hg = hCtx.createLinearGradient(0, y, 0, y + rowH);
    hg.addColorStop(0.0, '#242424');
    hg.addColorStop(0.26, '#f6f6f6');
    hg.addColorStop(0.78, '#a4a4a4');
    hg.addColorStop(1.0, '#1e1e1e');
    hCtx.fillStyle = hg;
    hCtx.fillRect(0, y, w, rowH);
  }

  // Subtle lateral vertical reticulate podotheca seams + delicate granular highlights (batched)
  cCtx.strokeStyle = 'rgba(20, 14, 10, 0.28)';
  cCtx.lineWidth = 1.6;
  hCtx.strokeStyle = 'rgba(48, 48, 48, 0.5)';
  hCtx.lineWidth = 2.0;
  cCtx.beginPath();
  hCtx.beginPath();
  for (let x = 20; x < w; x += 28) {
    cCtx.moveTo(x, 0);
    cCtx.lineTo(x, h);
    hCtx.moveTo(x, 0);
    hCtx.lineTo(x, h);
  }
  cCtx.stroke();
  hCtx.stroke();

  const map = ctxFactory.trackTex(new THREE.CanvasTexture(cCanvas));
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = ctxFactory.maxAnisotropy;

  const normalMap = ctxFactory.trackTex(
    createNormalMapFromHeightCanvas(hCanvas, 3.1, true, ctxFactory.maxAnisotropy),
  );
  return { map, normalMap };
}

/**
 * Generates a subtle glossy avian keratin beak texture (longitudinal growth lines + darkened culmen tip).
 */
function createKeratinBeakTexturePair(
  ctxFactory: BirdPlumageFactoryContext,
  baseHex: string,
  tipHex: string,
  highlightHex: string,
): TexturePair {
  const w = 256;
  const h = 256;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = w;
  cCanvas.height = h;
  const cCtx = cCanvas.getContext('2d')!;

  const hCanvas = document.createElement('canvas');
  const hw = 128;
  const hh = 128;
  hCanvas.width = hw;
  hCanvas.height = hh;
  const hCtx = hCanvas.getContext('2d')!;
  hCtx.scale(hw / w, hh / h);

  const g = cCtx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0.0, baseHex);
  g.addColorStop(0.54, highlightHex);
  g.addColorStop(1.0, tipHex);
  cCtx.fillStyle = g;
  cCtx.fillRect(0, 0, w, h);

  // Subtle dorsal keratin culmen highlight band + darkened tomium seam along lower margin
  const ridgeG = cCtx.createLinearGradient(0, 0, 0, h);
  ridgeG.addColorStop(0.0, 'rgba(255, 250, 238, 0.16)');
  ridgeG.addColorStop(0.24, 'rgba(255, 250, 238, 0.04)');
  ridgeG.addColorStop(0.76, 'rgba(12, 8, 6, 0.0)');
  ridgeG.addColorStop(1.0, 'rgba(10, 8, 6, 0.26)');
  cCtx.fillStyle = ridgeG;
  cCtx.fillRect(0, 0, w, h);

  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, w, h);

  const rand = makePrng(0x4b12c ^ baseHex.charCodeAt(2));
  cCtx.strokeStyle = 'rgba(255, 250, 240, 0.12)';
  cCtx.lineWidth = 1.2;
  hCtx.strokeStyle = 'rgba(156, 156, 156, 0.34)';
  hCtx.lineWidth = 1.6;
  cCtx.beginPath();
  hCtx.beginPath();
  for (let i = 0; i < 52; i++) {
    const y = rand() * h;
    cCtx.moveTo(0, y);
    cCtx.lineTo(w, y + (rand() - 0.5) * 5);
    hCtx.moveTo(0, y);
    hCtx.lineTo(w, y + (rand() - 0.5) * 5);
  }
  cCtx.stroke();
  hCtx.stroke();

  const map = ctxFactory.trackTex(new THREE.CanvasTexture(cCanvas));
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = ctxFactory.maxAnisotropy;

  const normalMap = ctxFactory.trackTex(
    createNormalMapFromHeightCanvas(hCanvas, 0.8, false, ctxFactory.maxAnisotropy),
  );
  return { map, normalMap };
}

/**
 * Generates a detailed 512x512 painted radial avian iris & velvety deep pupil texture
 * with crisp limbal ring, fibrous radial stroma, inner optical depth glow, and wet lower meniscus.
 */
function createAvianIrisTexture(
  ctxFactory: BirdPlumageFactoryContext,
  irisOuterHex: string,
  irisInnerHex: string,
  pupilRadiusFrac: number,
): THREE.CanvasTexture {
  const s = 512;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d')!;
  const cx = s * 0.5;
  const cy = s * 0.5;
  const rMax = s * 0.48;

  ctx.fillStyle = '#0c0908';
  ctx.fillRect(0, 0, s, s);

  // Rich radial iris gradient with crisp dark limbal ring
  const irisGrad = ctx.createRadialGradient(cx, cy, rMax * pupilRadiusFrac * 0.85, cx, cy, rMax);
  irisGrad.addColorStop(0.0, irisInnerHex);
  irisGrad.addColorStop(0.58, irisOuterHex);
  irisGrad.addColorStop(0.84, '#140f0c');
  irisGrad.addColorStop(1.0, '#080605');
  ctx.fillStyle = irisGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, rMax, 0, Math.PI * 2);
  ctx.fill();

  // Delicate batched organic fibrous radial iris striations + golden inner collarette ring
  const rand = makePrng(0x8831a ^ irisOuterHex.charCodeAt(2));
  for (let pass = 0; pass < 3; pass++) {
    ctx.strokeStyle =
      pass === 0
        ? 'rgba(255, 242, 212, 0.22)'
        : pass === 1
          ? 'rgba(10, 6, 4, 0.26)'
          : 'rgba(255, 206, 146, 0.16)';
    ctx.lineWidth = pass === 2 ? 1.4 : 2.1;
    ctx.beginPath();
    for (let i = pass; i < 144; i += 3) {
      const ang = (i / 144) * Math.PI * 2 + (rand() - 0.5) * 0.028;
      const inner = rMax * (pupilRadiusFrac + 0.012);
      const outer = rMax * (0.72 + rand() * 0.18);
      ctx.moveTo(cx + Math.cos(ang) * inner, cy + Math.sin(ang) * inner);
      ctx.lineTo(cx + Math.cos(ang) * outer, cy + Math.sin(ang) * outer);
    }
    ctx.stroke();
  }

  // Subtle luminous peripupillary collarette ring separating pupil from iris stroma
  ctx.strokeStyle = 'rgba(255, 232, 186, 0.26)';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.arc(cx, cy, rMax * (pupilRadiusFrac + 0.032), 0, Math.PI * 2);
  ctx.stroke();

  // Deep optical velvety black pupil
  const pupGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, rMax * pupilRadiusFrac);
  pupGrad.addColorStop(0.0, '#010102');
  pupGrad.addColorStop(0.82, '#040406');
  pupGrad.addColorStop(1.0, '#140f0c');
  ctx.fillStyle = pupGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, rMax * pupilRadiusFrac, 0, Math.PI * 2);
  ctx.fill();

  // Primary cool winter-window optical reflection in upper cornea lens depth
  const winRef = ctx.createRadialGradient(
    cx - rMax * 0.24,
    cy - rMax * 0.26,
    2,
    cx - rMax * 0.22,
    cy - rMax * 0.24,
    rMax * 0.23,
  );
  winRef.addColorStop(0.0, 'rgba(255, 250, 242, 0.86)');
  winRef.addColorStop(0.42, 'rgba(214, 234, 252, 0.32)');
  winRef.addColorStop(1.0, 'rgba(214, 234, 252, 0)');
  ctx.fillStyle = winRef;
  ctx.beginPath();
  ctx.arc(cx - rMax * 0.22, cy - rMax * 0.24, rMax * 0.23, 0, Math.PI * 2);
  ctx.fill();

  // Secondary warm desk-lamp rim reflection on lower-right iris crescent (gives vivid wet liquid life!)
  const lampRef = ctx.createRadialGradient(
    cx + rMax * 0.26,
    cy + rMax * 0.24,
    1,
    cx + rMax * 0.26,
    cy + rMax * 0.24,
    rMax * 0.16,
  );
  lampRef.addColorStop(0.0, 'rgba(255, 214, 148, 0.46)');
  lampRef.addColorStop(1.0, 'rgba(255, 214, 148, 0)');
  ctx.fillStyle = lampRef;
  ctx.beginPath();
  ctx.arc(cx + rMax * 0.26, cy + rMax * 0.24, rMax * 0.16, 0, Math.PI * 2);
  ctx.fill();

  // Delicate wet lower tear-meniscus gleam + tiny secondary glint along bottom limbal arc
  ctx.strokeStyle = 'rgba(238, 248, 255, 0.36)';
  ctx.lineWidth = 4.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy, rMax * 0.84, Math.PI * 0.22, Math.PI * 0.78);
  ctx.stroke();

  // Sharp pinpoint window sparkle dot inside primary reflection for unmistakable sparkling life
  ctx.fillStyle = 'rgba(255, 254, 250, 0.96)';
  ctx.beginPath();
  ctx.arc(cx - rMax * 0.26, cy - rMax * 0.28, rMax * 0.068, 0, Math.PI * 2);
  ctx.fill();

  const tex = ctxFactory.trackTex(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = ctxFactory.maxAnisotropy;
  return tex;
}

// ============================================================================
// 2. SLEEK SATIN PLUMAGE CORE + DELICATE MICRO-DOWN RIM SHELLS
// ============================================================================

function createSatinPlumageMaterial(
  ctx: BirdPlumageFactoryContext,
  texPair: TexturePair,
  sheenHex: number,
  roughness = 0.76,
  species: WindowBirdSpeciesId = 'robin',
  part: PlumageMaterialPart = 'body',
): THREE.MeshPhysicalMaterial {
  const irid = computePlumageIridescenceProfile(species, part);
  const mat = ctx.trackMat(
    new THREE.MeshPhysicalMaterial({
      map: texPair.map,
      normalMap: texPair.normalMap,
      normalScale: new THREE.Vector2(0.94, 0.94),
      roughnessMap: texPair.roughnessMap ?? null,
      aoMap: texPair.aoMap ?? null,
      aoMapIntensity: irid.aoMapIntensity,
      color: 0xffffff,
      roughness: texPair.roughnessMap ? 1.0 : roughness,
      metalness: 0.01,
      specularIntensity: 0.72,
      sheen: irid.sheen,
      sheenRoughness: irid.sheenRoughness,
      sheenColor: new THREE.Color(sheenHex),
      iridescence: irid.iridescence,
      iridescenceIOR: irid.iridescenceIOR,
      iridescenceThicknessMinimum: irid.thicknessRange[0],
      iridescenceThicknessMaximum: irid.thicknessRange[1],
    }),
  );

  // Inject delicate pearlescent & velvety tip shimmer onto sculpted 3D feather tracts (wings, tail, crest)
  if (part !== 'body') {
    const tipProf = computeFeatherTipShimmerProfile(species, part);
    const pearlA = new THREE.Color(tipProf.pearlColorAHex);
    const pearlB = new THREE.Color(tipProf.pearlColorBHex);
    const velvetTint = new THREE.Color(tipProf.velvetTintHex);
    mat.customProgramCacheKey = () => 'window-bird-blade-tip-pearl-v1';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uBladeTipStartV = { value: tipProf.tipStartV };
      shader.uniforms.uBladeTipPearlStrength = { value: tipProf.pearlStrength };
      shader.uniforms.uBladeTipVelvetStrength = { value: tipProf.velvetStrength };
      shader.uniforms.uBladeTipPearlA = { value: pearlA };
      shader.uniforms.uBladeTipPearlB = { value: pearlB };
      shader.uniforms.uBladeVelvetTint = { value: velvetTint };
      const patched = patchFeatherBladeTipShimmerShader(
        shader.vertexShader,
        shader.fragmentShader,
      );
      shader.vertexShader = patched.vertexShader;
      shader.fragmentShader = patched.fragmentShader;
    };
    mat.needsUpdate = true;
  }

  return mat;
}

function createSleekRimDownMesh(
  ctx: BirdPlumageFactoryContext,
  baseGeometry: THREE.BufferGeometry,
  texPair: TexturePair,
  cfg: FurShellSpeciesConfig,
  furLengthScale: number,
  uniformBucket: BirdFurUniformHandle[],
  shellCount = 6,
): THREE.InstancedMesh {
  const geo = ensureUv2(ctx.trackGeo(baseGeometry.clone()));
  const shellHs = new Float32Array(shellCount);
  for (let i = 0; i < shellCount; i++) {
    shellHs[i] = i / Math.max(1, shellCount - 1);
  }
  geo.setAttribute('aShellH', new THREE.InstancedBufferAttribute(shellHs, 1));

  const uFurFluff = { value: 0 };
  const uFurTime = { value: 0 };
  uniformBucket.push({ uFurFluff, uFurTime });

  const mat = ctx.trackMat(
    new THREE.MeshStandardMaterial({
      map: texPair.map,
      normalMap: texPair.normalMap,
      normalScale: new THREE.Vector2(0.78, 0.78),
      roughnessMap: texPair.roughnessMap ?? null,
      aoMap: texPair.aoMap ?? null,
      aoMapIntensity: 0.84,
      color: 0xffffff,
      roughness: texPair.roughnessMap ? 1.0 : 0.72,
      metalness: 0.01,
      side: THREE.FrontSide,
    }),
  );

  const rimColor = new THREE.Color(cfg.rimColorHex);
  const iridPrimary = new THREE.Color(cfg.iridescencePrimaryHex);
  const iridSecondary = new THREE.Color(cfg.iridescenceSecondaryHex);
  const tipPearlA = new THREE.Color(cfg.tipPearlColorA);
  const tipPearlB = new THREE.Color(cfg.tipPearlColorB);
  mat.customProgramCacheKey = () => `window-bird-fur-shell-v4`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uFurLength = { value: cfg.furLength * furLengthScale };
    shader.uniforms.uFurScale = { value: cfg.furScale };
    shader.uniforms.uFurCombGravity = { value: cfg.combGravity };
    shader.uniforms.uFurRootAo = { value: cfg.rootAo };
    shader.uniforms.uFurTipLift = { value: cfg.tipLift };
    shader.uniforms.uFurRimStrength = { value: cfg.rimStrength };
    shader.uniforms.uFurRimColor = { value: rimColor };
    shader.uniforms.uFurIridescenceStrength = { value: cfg.iridescenceStrength };
    shader.uniforms.uFurIridescenceA = { value: iridPrimary };
    shader.uniforms.uFurIridescenceB = { value: iridSecondary };
    shader.uniforms.uFurTipPearlStrength = { value: cfg.tipPearlStrength };
    shader.uniforms.uFurTipPearlA = { value: tipPearlA };
    shader.uniforms.uFurTipPearlB = { value: tipPearlB };
    shader.uniforms.uFurTipVelvetStrength = { value: cfg.tipVelvetStrength };
    shader.uniforms.uFurUnderShadow = { value: cfg.underbodyShadowStrength };
    shader.uniforms.uFurFluff = uFurFluff;
    shader.uniforms.uFurTime = uFurTime;

    const patched = patchStandardShaderForBirdFurShells(
      shader.vertexShader,
      shader.fragmentShader,
    );
    shader.vertexShader = patched.vertexShader;
    shader.fragmentShader = patched.fragmentShader;
  };
  mat.needsUpdate = true;

  const inst = new THREE.InstancedMesh(geo, mat, shellCount);
  const identity = new THREE.Matrix4();
  for (let i = 0; i < shellCount; i++) {
    inst.setMatrixAt(i, identity);
  }
  inst.instanceMatrix.needsUpdate = true;
  inst.frustumCulled = false;
  inst.castShadow = true;
  inst.receiveShadow = true;
  return inst;
}

// ============================================================================
// 3. ANATOMICALLY SCULPTED ASYMMETRIC TORSO, SKULL & 3D FEATHER BLADES
// ============================================================================

function createSculptedAvianTorsoGeometry(
  ctx: BirdPlumageFactoryContext,
  profilePoints: Array<[number, number]>,
  scaleX: number,
  scaleZ: number,
  tiltX: number,
  chestBulge: number,
  rumpSweepBack: number,
): THREE.BufferGeometry {
  const pts = profilePoints.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(pts, 44, Math.PI / 2);
  const pos = geo.attributes.position;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const spanY = Math.max(0.01, maxY - minY);

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i) * scaleX;
    let y = pos.getY(i);
    let z = pos.getZ(i) * scaleZ;
    const t = (y - minY) / spanY;
    const radialXZ = Math.hypot(x, z) || 1;
    const lateralFrac = Math.abs(x) / radialXZ;

    if (z > 0) {
      // Sculpted organic pectoral keel breast fullness visible cleanly from the front
      const chestEnv = Math.sin(Math.pow(Math.max(0, Math.min(1, t)), 0.84) * Math.PI);
      const keelFocus = Math.pow(Math.max(0, z / radialXZ), 1.35);
      z += chestBulge * chestEnv * (0.86 + 0.32 * keelFocus);
      // Soft plush pectoral rounding right above the lower chest
      x *= 1 + chestEnv * (1 - lateralFrac * 0.5) * 0.035;
    } else {
      const backFlat = Math.sin(t * Math.PI) * 0.14;
      z *= 1 - backFlat;
    }

    // Gentle sculpted lateral wing-seat flank tuck so thick volumetric folded wings nestle
    // snugly along the sides with strictly positive clearance & zero texture clipping!
    if (lateralFrac > 0.62 && t > 0.22 && t < 0.84) {
      const sideFactor = Math.pow((lateralFrac - 0.62) / 0.38, 1.35);
      const vertFactor = Math.sin(((t - 0.22) / 0.62) * Math.PI);
      const backBias = z < 0.018 ? 1.0 : Math.max(0.25, 1 - (z - 0.018) * 18);
      x *= 1 - sideFactor * vertFactor * backBias * 0.105;
    }

    const rumpEnv = Math.pow(Math.max(0, 1 - t / 0.45), 1.6);
    const shoulderEnv = Math.pow(Math.max(0, (t - 0.65) / 0.35), 1.4);
    z -= rumpSweepBack * rumpEnv;
    z += 0.012 * shoulderEnv;
    x *= 1 - rumpEnv * 0.21;

    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  geo.rotateX(tiltX);
  geo.computeVertexNormals();
  return ensureUv2(ctx.trackGeo(geo));
}

/**
 * Builds a smoothly flared anatomical avian neck/mantle collar transitioning continuously
 * from the upper pectoral breast into the skull base (eliminates spherical step seams from front view).
 */
function createSculptedAvianNeckGeometry(
  ctx: BirdPlumageFactoryContext,
  radius: number,
  scaleX: number,
  scaleY: number,
  scaleZ: number,
): THREE.BufferGeometry {
  // Smoothly tapered avian neck collar that nests flush INSIDE the upper chest & head fur shells
  // (never protruding outward as a hard lower lip across the breast plumage transition!)
  const pts = [
    new THREE.Vector2(0.0, -radius * 0.92),
    new THREE.Vector2(radius * 0.58, -radius * 0.8),
    new THREE.Vector2(radius * 0.86, -radius * 0.36),
    new THREE.Vector2(radius * 0.94, 0.08 * radius),
    new THREE.Vector2(radius * 0.82, radius * 0.56),
    new THREE.Vector2(radius * 0.54, radius * 0.88),
    new THREE.Vector2(0.0, radius * 0.96),
  ];
  const geo = new THREE.LatheGeometry(pts, 28, Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) * scaleX;
    const y = pos.getY(i) * scaleY;
    let z = pos.getZ(i) * scaleZ;
    // Tuck lower front base gently inward into the upper torso so no sharp rim crosses the chest bib
    if (z > 0 && y < -radius * 0.18 * scaleY) {
      const lowT = Math.min(1, (-y - radius * 0.18 * scaleY) / (radius * 0.74 * scaleY));
      z -= radius * 0.14 * lowT;
    }
    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return ensureUv2(ctx.trackGeo(geo));
}

function createSculptedAvianHeadGeometry(
  ctx: BirdPlumageFactoryContext,
  radius: number,
  scaleX: number,
  scaleY: number,
  scaleZ: number,
  eyeX: number,
  eyeY: number,
  eyeZ: number,
  foreheadSlope: number,
): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(radius, 38, 28);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i) * scaleX;
    let y = pos.getY(i) * scaleY;
    let z = pos.getZ(i) * scaleZ;

    if (z > 0 && y > -radius * 0.18) {
      const frontT = Math.min(1, z / (radius * scaleZ));
      const topT = Math.max(0, (y + radius * 0.1) / (radius * scaleY));
      y -= foreheadSlope * frontT * topT * 0.68;
      // Sleek tapered avian lore/forehead wedge leading cleanly into the beak base from front view
      x *= 1 - frontT * frontT * 0.26;
      z += frontT * (1 - topT * 0.48) * radius * 0.14;
    }

    // Natural plush feathered malar cheeks (full soft curve below eyes without harsh ball edges)
    if (y < radius * 0.08 && z > -radius * 0.35) {
      const cheekEnv = Math.max(0, 1 - Math.abs(y + radius * 0.22) / (radius * 0.56));
      const sideBias = Math.min(1, Math.abs(x) / (radius * 0.65));
      x *= 1 + cheekEnv * (0.075 + sideBias * 0.035);
      if (z > 0) {
        z += cheekEnv * radius * 0.032;
      }
    }

    // Subtle soft throat-to-neck underside taper so head meets neck without pinching
    if (y < -radius * 0.42) {
      const chinT = Math.min(1, (-y - radius * 0.42) / (radius * 0.52));
      z += chinT * radius * 0.05;
    }

    // Contoured orbital socket recess + delicate raised supraorbital brow ridge so eyes sit deep & lifelike
    const distSocket = Math.hypot(Math.abs(x) - eyeX, y - eyeY, z - eyeZ);
    if (distSocket < radius * 0.4) {
      const indent = Math.cos((distSocket / (radius * 0.4)) * Math.PI * 0.5);
      const depth = indent * indent * radius * 0.138;
      const len = Math.hypot(x, y, z) || 1;
      x -= (x / len) * depth;
      y -= (y / len) * depth * 0.34;
      z -= (z / len) * depth * 0.5;
    } else if (distSocket < radius * 0.64 && y > eyeY + radius * 0.04) {
      // Subtle feathered brow arch framing upper eye socket cleanly from front & 3/4 angles
      const browRing = Math.sin(((distSocket - radius * 0.4) / (radius * 0.24)) * Math.PI);
      const browBoost = browRing * radius * 0.042;
      const len = Math.hypot(x, y, z) || 1;
      x += (x / len) * browBoost;
      y += browBoost * 0.55;
      z += (z / len) * browBoost * 0.44;
    }

    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return ensureUv2(ctx.trackGeo(geo));
}

/**
 * Builds a plush, genuinely volumetric 3D avian feather blade with:
 * - Thick rounded beveled outer/inner vane edges (8-point airfoil ring, zero razor-thin knife edges!),
 * - Subtle lateral vane cup curvature so folded wings hug the torso silhouette seamlessly,
 * - Cleanly closed, smoothly rounded distal feather tip cap (no open hollow tube ends!).
 */
function createSculpted3DFeatherBladeGeometry(
  ctx: BirdPlumageFactoryContext,
  length: number,
  maxWidth: number,
  thickness: number,
  archY: number,
  tipDroop = 0.003,
  cupDepth = 0.0012,
): THREE.BufferGeometry {
  const segsV = 9;
  const ringPts = 8;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= segsV; iv++) {
    const v = iv / segsV;
    const z = -v * length;
    const widthEnv =
      v < 0.12
        ? 0.58 + (v / 0.12) * 0.42
        : Math.pow(Math.max(0.05, Math.sin(Math.pow(1 - v, 0.7) * Math.PI * 0.88 + 0.12)), 0.72);
    const halfW = maxWidth * 0.5 * widthEnv;
    // Maintain tangible rounded bevel thickness all the way to the distal vane edges!
    const thick = thickness * (1 - v * 0.52) * Math.min(1, 0.65 + v * 2.4);
    const edgeThick = thick * 0.42;
    const centerY = Math.sin(v * Math.PI) * archY - v * v * tipDroop;
    const cup = cupDepth * widthEnv * Math.sin(v * Math.PI * 0.92 + 0.08);

    // 8-vertex rounded plump airfoil cross-section (thick soft outer & inner margins + rounded belly)
    const profile: Array<[number, number, number]> = [
      [-halfW, centerY - cup * 0.85, 0.0],
      [-halfW * 0.78, centerY + edgeThick * 0.92 - cup * 0.35, 0.14],
      [-halfW * 0.34, centerY + thick * 0.98, 0.34],
      [0, centerY + thick * 1.18, 0.5],
      [halfW * 0.34, centerY + thick * 0.98, 0.66],
      [halfW * 0.78, centerY + edgeThick * 0.92 - cup * 0.35, 0.86],
      [halfW, centerY - cup * 0.85, 1.0],
      [0, centerY - thick * 0.46, 0.5],
    ];

    for (let ir = 0; ir < ringPts; ir++) {
      const [px, py, u] = profile[ir];
      positions.push(px, py, z);
      uvs.push(u, v);
    }
  }

  for (let iv = 0; iv < segsV; iv++) {
    const row0 = iv * ringPts;
    const row1 = (iv + 1) * ringPts;
    for (let ir = 0; ir < ringPts; ir++) {
      const next = (ir + 1) % ringPts;
      const a = row0 + ir;
      const b = row0 + next;
      const c = row1 + ir;
      const d = row1 + next;
      indices.push(a, b, c, b, d, c);
    }
  }

  // Smooth rounded tip cap closing the distal vane cleanly so edge views never look hollow or cut off
  const tipCenterIdx = positions.length / 3;
  const tipY = Math.sin(Math.PI) * archY - tipDroop;
  positions.push(0, tipY + thickness * 0.1, -length * 1.028);
  uvs.push(0.5, 1.0);
  const lastRow = segsV * ringPts;
  for (let ir = 0; ir < ringPts; ir++) {
    const next = (ir + 1) % ringPts;
    indices.push(lastRow + ir, lastRow + next, tipCenterIdx);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return ensureUv2(ctx.trackGeo(geo));
}

/**
 * Builds a plush, cambered 3D volumetric avian wing airfoil covert/shoulder cushion
 * with a thick rolled rounded leading edge (clearly volumetric from the front view),
 * soft feathered trailing edge thickness, and gentle ventral concavity hugging the flank.
 */
function createWingAirfoilCovertGeometry(
  ctx: BirdPlumageFactoryContext,
  side: -1 | 1,
  span: number,
  chord: number,
  thickness: number,
  startX = 0,
): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 28, 18);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i);
    const uy = pos.getY(i);
    const uz = pos.getZ(i);

    // Preserve strictly positive dx/dux (> 0) for BOTH side = +1 and side = -1 so triangle winding
    // and outward vertex normals NEVER invert inside-out on the left wing (side = -1)!
    const tSpan = side > 0 ? (ux + 1) * 0.5 : (1 - ux) * 0.5;
    const x = startX + side * tSpan * span;
    const chordTaper = 1 - tSpan * 0.2;
    const z = (uz * 0.5 - 0.1) * chord * chordTaper;

    // Plush rounded leading edge (+Z) + generous trailing bevel so edges read thick & soft from every angle
    const camber = (1 - uz * uz) * thickness * 0.46;
    const spanArch = Math.sin(tSpan * Math.PI) * thickness * 0.22;
    const leadWeight = uz > 0 ? 1.12 : 0.78;
    const y =
      uy >= 0
        ? uy * thickness * 0.84 * leadWeight + camber + spanArch
        : uy * thickness * 0.34 * leadWeight + camber * 0.42 + spanArch * 0.45;

    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return ensureUv2(ctx.trackGeo(geo));
}

// ============================================================================
// 4. SEAMLESS 3-BONE SCULPTED FLAPPING WINGS (SCAPULAR -> FOREARM -> HAND)
// ============================================================================

function buildSculptedFlappingWing(
  ctx: BirdPlumageFactoryContext,
  side: -1 | 1,
  covertMat: THREE.Material,
  secondaryMat: THREE.Material,
  primaryMat: THREE.Material,
  whiteMirrorMat: THREE.Material | null,
  spec: {
    span1: number;
    span2: number;
    chord: number;
    foldPitchX: number;
    foldTuckY: number;
    foldDropZ: number;
  },
): AvianWingRig {
  const layout = computeWingFeatherLayerLayout(side, spec.span1, spec.span2, spec.chord);
  const shoulder = new THREE.Group();
  shoulder.rotation.order = 'XYZ';

  // 0) Plush volumetric dorsal scapular cushion + continuous medial shoulder bridge + rounded wing-bow
  //    giving the folded wing rich, cohesive, pillowy 3D volume from the front view with ZERO shoulder gap!
  const scapularGeo = createWingAirfoilCovertGeometry(
    ctx,
    side,
    spec.span1 * 1.64,
    spec.chord * 0.96,
    0.0142,
    -side * 0.015,
  );
  const shoulderMesh = new THREE.Mesh(scapularGeo, covertMat);
  shoulderMesh.position.set(0, 0.0062, spec.chord * 0.11);
  shoulderMesh.castShadow = true;
  shoulderMesh.receiveShadow = true;
  shoulder.add(shoulderMesh);

  // Rounded front wing-bow (carpal bend bolster) bridging smoothly to the flank so edges read plush & continuous!
  const wingBowGeo = createWingAirfoilCovertGeometry(
    ctx,
    side,
    spec.span1 * 1.24,
    spec.chord * 0.46,
    0.0118,
    -side * 0.012,
  );
  const wingBowMesh = new THREE.Mesh(wingBowGeo, covertMat);
  wingBowMesh.position.set(0, 0.0058, spec.chord * 0.29);
  wingBowMesh.castShadow = true;
  wingBowMesh.receiveShadow = true;
  shoulder.add(wingBowMesh);

  if (whiteMirrorMat) {
    const mirrorGeo = createWingAirfoilCovertGeometry(
      ctx,
      side,
      spec.span1 * 1.18,
      spec.chord * 0.38,
      0.0082,
      -side * 0.004,
    );
    const mirrorMesh = new THREE.Mesh(mirrorGeo, whiteMirrorMat);
    mirrorMesh.position.set(0, 0.0104, spec.chord * 0.25);
    mirrorMesh.castShadow = true;
    mirrorMesh.receiveShadow = true;
    shoulder.add(mirrorMesh);
  }

  // Row of 5 plush volumetric shingled lesser/median covert feather blades (wide overlapping vanes, zero gaps!)
  const covertBlades: THREE.Mesh[] = [];
  const covertFoldYaws: number[] = [];
  const covertFlyYaws: number[] = [];
  const covertBasePitches: number[] = [];
  const shoulderCovertBladeGeo = createSculpted3DFeatherBladeGeometry(
    ctx,
    spec.chord * 0.9,
    spec.span1 * 0.72,
    0.0036,
    0.0022,
    0.0014,
    0.0015,
  );
  for (const b of layout.coverts) {
    const cov = new THREE.Mesh(shoulderCovertBladeGeo, covertMat);
    cov.position.set(b.posX, b.posY, b.posZ);
    cov.rotation.order = 'YXZ';
    cov.rotation.y = b.foldYaw;
    cov.rotation.x = b.pitchX;
    cov.rotation.z = b.rollZ;
    cov.scale.set(b.scaleX, 1, b.scaleZ);
    cov.castShadow = true;
    cov.receiveShadow = true;
    shoulder.add(cov);
    covertBlades.push(cov);
    covertFoldYaws.push(b.foldYaw);
    covertFlyYaws.push(b.flyYaw);
    covertBasePitches.push(b.pitchX);
  }

  // 2) Forearm bone (Radius/Ulna): continuously tapered covert cuff overlapping the elbow + 6 secondary blades
  const forearm = new THREE.Group();
  forearm.rotation.order = 'XYZ';
  forearm.position.set(side * spec.span1, -0.0004, -0.0006);
  shoulder.add(forearm);

  const forearmCuffGeo = createWingAirfoilCovertGeometry(
    ctx,
    side,
    spec.span2 * 1.54,
    spec.chord * 0.76,
    0.0094,
    -side * 0.022,
  );
  const forearmCuff = new THREE.Mesh(forearmCuffGeo, covertMat);
  forearmCuff.position.set(0, 0.0038, spec.chord * 0.12);
  forearmCuff.castShadow = true;
  forearmCuff.receiveShadow = true;
  forearm.add(forearmCuff);

  if (whiteMirrorMat) {
    const mirror2Geo = createWingAirfoilCovertGeometry(
      ctx,
      side,
      spec.span2 * 1.06,
      spec.chord * 0.32,
      0.0068,
      -side * 0.008,
    );
    const mirror2 = new THREE.Mesh(mirror2Geo, whiteMirrorMat);
    mirror2.position.set(0, 0.0068, spec.chord * 0.23);
    mirror2.castShadow = true;
    mirror2.receiveShadow = true;
    forearm.add(mirror2);
  }

  const secondaryBlades: THREE.Mesh[] = [];
  const secondaryFoldYaws: number[] = [];
  const secondaryFlyYaws: number[] = [];
  const secondaryBasePitches: number[] = [];
  const secondaryBladeGeo = createSculpted3DFeatherBladeGeometry(
    ctx,
    spec.chord * 1.32,
    spec.span2 * 0.72,
    0.0034,
    0.0022,
    0.0016,
    0.0014,
  );
  for (const b of layout.secondaries) {
    const sec = new THREE.Mesh(secondaryBladeGeo, secondaryMat);
    sec.position.set(b.posX, b.posY, b.posZ);
    sec.rotation.order = 'YXZ';
    sec.rotation.y = b.foldYaw;
    sec.rotation.x = b.pitchX;
    sec.rotation.z = b.rollZ;
    sec.scale.set(b.scaleX, 1, b.scaleZ);
    sec.castShadow = true;
    sec.receiveShadow = true;
    forearm.add(sec);
    secondaryBlades.push(sec);
    secondaryFoldYaws.push(b.foldYaw);
    secondaryFlyYaws.push(b.flyYaw);
    secondaryBasePitches.push(b.pitchX);
  }

  // 3) Hand / wrist bone: sleek tapered carpal wrist cuff overlapping the forearm + 7 overlapping 3D primaries
  const hand = new THREE.Group();
  hand.rotation.order = 'XYZ';
  hand.position.set(side * spec.span2, -0.0005, 0.0014);
  forearm.add(hand);

  const wristCuffGeo = createWingAirfoilCovertGeometry(
    ctx,
    side,
    spec.span2 * 0.62,
    spec.chord * 0.5,
    0.0062,
    -side * 0.014,
  );
  const wristCuff = new THREE.Mesh(wristCuffGeo, secondaryMat);
  wristCuff.position.set(0, 0.0014, spec.chord * 0.07);
  wristCuff.castShadow = true;
  wristCuff.receiveShadow = true;
  hand.add(wristCuff);

  const primaryBlades: THREE.Mesh[] = [];
  const primaryFoldYaws: number[] = [];
  const primaryFlyYaws: number[] = [];
  const primaryBasePitches: number[] = [];
  const primaryBladeGeo = createSculpted3DFeatherBladeGeometry(
    ctx,
    spec.chord * 1.48,
    spec.span2 * 0.56,
    0.003,
    0.002,
    0.0015,
    0.0012,
  );

  for (const b of layout.primaries) {
    const p = new THREE.Mesh(primaryBladeGeo, primaryMat);
    p.position.set(b.posX, b.posY, b.posZ);
    p.rotation.order = 'YXZ';
    p.rotation.y = b.foldYaw;
    p.rotation.x = b.pitchX;
    p.rotation.z = b.rollZ;
    p.scale.set(b.scaleX, 1, b.scaleZ);
    p.castShadow = true;
    p.receiveShadow = true;
    hand.add(p);
    primaryBlades.push(p);
    primaryFoldYaws.push(b.foldYaw);
    primaryFlyYaws.push(b.flyYaw);
    primaryBasePitches.push(b.pitchX);
  }

  // Sculpted volumetric leading-edge alula (bastard wing / thumb feather) cleanly elevated above wrist primaries
  const alulaGeo = createSculpted3DFeatherBladeGeometry(
    ctx,
    spec.chord * 0.38,
    spec.span2 * 0.21,
    0.003,
    0.0016,
    0.0009,
    0.0009,
  );
  const alulaMesh = new THREE.Mesh(alulaGeo, covertMat);
  alulaMesh.position.set(layout.alula.posX, layout.alula.posY, layout.alula.posZ);
  alulaMesh.rotation.order = 'YXZ';
  alulaMesh.rotation.y = layout.alula.foldYaw;
  alulaMesh.rotation.x = layout.alula.pitchX;
  alulaMesh.castShadow = true;
  alulaMesh.receiveShadow = true;
  hand.add(alulaMesh);

  shoulder.rotation.set(spec.foldPitchX, -side * spec.foldTuckY, -side * spec.foldDropZ);
  forearm.rotation.set(0, 0, -side * 0.14);
  hand.rotation.set(0, 0, -side * 0.14);

  return {
    side,
    shoulder,
    forearm,
    hand,
    alulaMesh,
    alulaFoldYaw: layout.alula.foldYaw,
    covertBlades,
    covertFoldYaws,
    covertFlyYaws,
    covertBasePitches,
    secondaryBlades,
    secondaryFoldYaws,
    secondaryFlyYaws,
    secondaryBasePitches,
    primaryBlades,
    primaryFoldYaws,
    primaryFlyYaws,
    primaryBasePitches,
    foldPitchX: spec.foldPitchX,
    foldTuckY: spec.foldTuckY,
    foldDropZ: spec.foldDropZ,
    restShoulderPos: new THREE.Vector3(),
  };
}

// ============================================================================
// 5. RECESSED ANATOMICAL EYES (SACCADE PIVOT + DUAL LIDS + NICTITATING MEMBRANE)
// ============================================================================

function createSlidingEyelidCapGeometry(
  ctx: BirdPlumageFactoryContext,
  radius: number,
  isUpper: boolean,
): THREE.BufferGeometry {
  const segsA = 12;
  const segsB = 18;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let ia = 0; ia <= segsA; ia++) {
    const fa = ia / segsA;
    const alpha = isUpper ? fa * (Math.PI * 0.5) : -(1 - fa) * (Math.PI * 0.5);
    const cosA = Math.cos(alpha);
    const sinA = Math.sin(alpha);

    // Subtle anatomical thickened eyelid margin ridge along the closing suture edge
    const edgeProximity = isUpper ? Math.max(0, 1 - fa * 4.5) : Math.max(0, 1 - (1 - fa) * 4.5);
    const lipBump = Math.sin(edgeProximity * Math.PI) * radius * 0.055;

    for (let ib = 0; ib <= segsB; ib++) {
      const fb = ib / segsB;
      const beta = (fb - 0.5) * Math.PI * 1.14;
      const rLocal = radius + lipBump * Math.cos((fb - 0.5) * Math.PI * 0.85);
      const x = rLocal * cosA * Math.sin(beta);
      const y = rLocal * sinA;
      const z = rLocal * cosA * Math.cos(beta);
      positions.push(x, y, z);
      uvs.push(fb, fa);
    }
  }

  const stride = segsB + 1;
  for (let ia = 0; ia < segsA; ia++) {
    for (let ib = 0; ib < segsB; ib++) {
      const a = ia * stride + ib;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return ctx.trackGeo(geo);
}

function createFrontalIrisEyeballGeometry(
  ctx: BirdPlumageFactoryContext,
  radius: number,
): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(radius, 24, 18);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (z >= 0) {
      uv.setXY(i, 0.5 + (x / radius) * 0.49, 0.5 + (y / radius) * 0.49);
    } else {
      uv.setXY(i, 0.02, 0.02);
    }
  }
  uv.needsUpdate = true;
  return ctx.trackGeo(geo);
}

function addRecessedAnatomicalEyes(
  ctx: BirdPlumageFactoryContext,
  headPivot: THREE.Group,
  eyelidMat: THREE.Material,
  ringMat: THREE.Material,
  irisOuterHex: string,
  irisInnerHex: string,
  pupilRadiusFrac: number,
  eyeX: number,
  eyeY: number,
  eyeZ: number,
  eyeR: number,
  outwardYaw = 1.12,
): { leftEye: AvianEyeRig; rightEye: AvianEyeRig } {
  const irisTex = createAvianIrisTexture(ctx, irisOuterHex, irisInnerHex, pupilRadiusFrac);
  const eyeballMat = ctx.trackMat(
    new THREE.MeshStandardMaterial({
      map: irisTex,
      roughness: 0.14,
      metalness: 0.02,
      envMapIntensity: 0.95,
    }),
  );

  // Genuine glossy clearcoat wet cornea dome catching real scene lamp & winter window highlights
  const corneaMat = ctx.trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.01,
      metalness: 0.0,
      ior: 1.48,
      clearcoat: 1.0,
      clearcoatRoughness: 0.01,
      transparent: true,
      opacity: 0.24,
      envMapIntensity: 3.1,
      depthWrite: false,
    }),
  );

  // Translucent pearlescent nictitating membrane (avian third inner eyelid!)
  const nictitatingMat = ctx.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd9e0e8,
      roughness: 0.38,
      metalness: 0.0,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    }),
  );

  const eyeballGeo = createFrontalIrisEyeballGeometry(ctx, eyeR);
  const corneaGeo = ctx.trackGeo(
    new THREE.SphereGeometry(eyeR * 1.048, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.56),
  );
  corneaGeo.rotateX(Math.PI / 2);

  const nictGeo = ctx.trackGeo(
    new THREE.SphereGeometry(eyeR * 1.062, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
  );
  nictGeo.rotateX(Math.PI / 2);

  // Crisp feathered orbital eye-ring + dark inner lash/sulcus rim + delicate dark eyelid margin lip
  const rimGeo = ctx.trackGeo(new THREE.TorusGeometry(eyeR * 0.98, eyeR * 0.125, 10, 26));
  const innerRimGeo = ctx.trackGeo(new THREE.TorusGeometry(eyeR * 0.91, eyeR * 0.055, 8, 22));
  const innerRimMat = ctx.trackMat(
    new THREE.MeshStandardMaterial({ color: 0x181210, roughness: 0.42, metalness: 0.02 }),
  );
  const lidLipCurvePts: THREE.Vector3[] = [];
  for (let k = 0; k <= 12; k++) {
    const beta = (k / 12 - 0.5) * Math.PI * 1.06;
    const lipR = eyeR * 1.102;
    lidLipCurvePts.push(new THREE.Vector3(lipR * Math.sin(beta), 0, lipR * Math.cos(beta)));
  }
  const lidLipGeo = ctx.trackGeo(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(lidLipCurvePts), 14, eyeR * 0.036, 6, false),
  );
  const upperLidGeo = createSlidingEyelidCapGeometry(ctx, eyeR * 1.092, true);
  const lowerLidGeo = createSlidingEyelidCapGeometry(ctx, eyeR * 1.084, false);

  const buildSide = (sign: -1 | 1): AvianEyeRig => {
    const socket = new THREE.Group();
    socket.rotation.order = 'YXZ';
    socket.position.set(sign * eyeX, eyeY, eyeZ);
    socket.rotation.y = sign * outwardYaw;
    socket.rotation.x = -0.04;
    headPivot.add(socket);

    // Live micro-saccade eyeball pivot rotating eyeball + wet cornea inside the orbital socket
    const eyeballPivot = new THREE.Group();
    eyeballPivot.rotation.order = 'YXZ';
    socket.add(eyeballPivot);

    const eyeball = new THREE.Mesh(eyeballGeo, eyeballMat);
    eyeballPivot.add(eyeball);

    const cornea = new THREE.Mesh(corneaGeo, corneaMat);
    cornea.renderOrder = 2;
    eyeballPivot.add(cornea);

    // Translucent third eyelid hidden at anterior corner until rapid nictitating blink
    const nictitatingLid = new THREE.Mesh(nictGeo, nictitatingMat);
    nictitatingLid.visible = false;
    nictitatingLid.renderOrder = 3;
    socket.add(nictitatingLid);

    const rim = new THREE.Mesh(rimGeo, ringMat);
    rim.position.z = eyeR * 0.16;
    socket.add(rim);

    const innerRim = new THREE.Mesh(innerRimGeo, innerRimMat);
    innerRim.position.z = eyeR * 0.22;
    socket.add(innerRim);

    const upperLid = new THREE.Group();
    const upperMesh = new THREE.Mesh(upperLidGeo, eyelidMat);
    upperLid.add(upperMesh);
    const upperLip = new THREE.Mesh(lidLipGeo, innerRimMat);
    upperLip.position.y = eyeR * 0.01;
    upperLid.add(upperLip);
    upperLid.rotation.x = -1.08;
    socket.add(upperLid);

    const lowerLid = new THREE.Group();
    const lowerMesh = new THREE.Mesh(lowerLidGeo, eyelidMat);
    lowerLid.add(lowerMesh);
    const lowerLip = new THREE.Mesh(lidLipGeo, innerRimMat);
    lowerLip.position.y = -eyeR * 0.01;
    lowerLid.add(lowerLip);
    lowerLid.rotation.x = 0.98;
    socket.add(lowerLid);

    return { side: sign, eyeballPivot, upperLid, lowerLid, nictitatingLid, nictitatingMat };
  };

  return {
    leftEye: buildSide(-1),
    rightEye: buildSide(1),
  };
}

// ============================================================================
// 6. ARTICULATED SURFACE-ADAPTIVE LEGS & MULTI-PHALANX TOES, SCULPTED BEAKS & TAIL
// ============================================================================

/**
 * Builds realistic 2-bone avian Z-stance legs with **articulated 3-segment toes**
 * (`root -> proxPhalanx -> midPivot -> midPhalanx -> clawPivot -> curvedClaw`)
 * so toes wrap tightly around round wooden perches AND splay flat & horizontally on the cage tray floor!
 */
function addRealisticAvianLegs(
  ctx: BirdPlumageFactoryContext,
  parent: THREE.Group,
  footType: 'anisodactyl' | 'zygodactyl',
  legTex: TexturePair,
  thighMat: THREE.Material,
  clawHex: number,
  legHeight: number,
  spacingX: number,
): { leftLeg: AvianLegRig; rightLeg: AvianLegRig } {
  const legMat = ctx.trackMat(
    new THREE.MeshPhysicalMaterial({
      map: legTex.map,
      normalMap: legTex.normalMap,
      normalScale: new THREE.Vector2(1.25, 1.25),
      color: 0xffffff,
      roughness: 0.58,
      metalness: 0.04,
      clearcoat: 0.24,
      clearcoatRoughness: 0.48,
    }),
  );

  const clawMat = ctx.trackMat(
    new THREE.MeshPhysicalMaterial({
      color: clawHex,
      roughness: 0.2,
      metalness: 0.08,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
    }),
  );

  const localPerchR = 0.01026;
  const ankleGeo = ctx.trackGeo(new THREE.SphereGeometry(0.0049, 10, 8));
  const footPadGeo = ctx.trackGeo(new THREE.SphereGeometry(0.0044, 10, 8));
  const knuckleGeo = ctx.trackGeo(new THREE.SphereGeometry(0.0026, 8, 6));
  const thighCuffGeo = ctx.trackGeo(new THREE.SphereGeometry(0.0172, 14, 10));
  thighCuffGeo.scale(0.95, 1.32, 1.05);

  // Feathered tibiotarsal ankle skirt (natural organic feather-to-scale drumstick transition!)
  const ankleSkirtGeo = ctx.trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0041, 0.18),
        new THREE.Vector2(0.0068, 0.34),
        new THREE.Vector2(0.0094, 0.58),
        new THREE.Vector2(0.0112, 0.82),
        new THREE.Vector2(0.0075, 0.96),
      ],
      14,
    ),
  );

  const tibiUnitGeo = ctx.trackGeo(new THREE.CylinderGeometry(0.0042, 0.0036, 1.0, 10));
  tibiUnitGeo.translate(0, 0.5, 0);
  const tarsUnitGeo = ctx.trackGeo(new THREE.CylinderGeometry(0.0036, 0.003, 1.0, 10));
  tarsUnitGeo.translate(0, 0.5, 0);

  // Unit scaled phalanx shaft extending along +Z from 0..1 (so pitch around +X curls cleanly downward!)
  const phalanxUnitGeo = ctx.trackGeo(new THREE.CylinderGeometry(0.86, 1.0, 1.0, 8));
  phalanxUnitGeo.rotateX(Math.PI / 2);
  phalanxUnitGeo.translate(0, 0, 0.5);

  // Gently curved tapered keratin claw extending along +Z & curving downward (-Y)
  const clawCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, -0.06, 0.48),
    new THREE.Vector3(0, -0.34, 0.96),
  ]);
  const clawUnitGeo = ctx.trackGeo(new THREE.TubeGeometry(clawCurve, 7, 0.72, 6, false));
  const cPos = clawUnitGeo.attributes.position;
  const cUv = clawUnitGeo.attributes.uv;
  const cCenter = new THREE.Vector3();
  const cVert = new THREE.Vector3();
  for (let i = 0; i < cPos.count; i++) {
    const t = Math.max(0, Math.min(1, cUv.getX(i)));
    clawCurve.getPointAt(t, cCenter);
    cVert.fromBufferAttribute(cPos, i).sub(cCenter);
    const taper = Math.max(0.08, 1 - t * 0.92);
    cPos.setXYZ(i, cCenter.x + cVert.x * taper, cCenter.y + cVert.y * taper, cCenter.z + cVert.z * taper);
  }
  cPos.needsUpdate = true;
  clawUnitGeo.computeVertexNormals();

  const buildOneLeg = (side: -1 | 1): AvianLegRig => {
    const spec = generateAnatomicalLegSpec(side, footType, legHeight, spacingX, localPerchR);

    const thighShell = new THREE.Mesh(thighCuffGeo, thighMat);
    thighShell.scale.set(0.82, 1.24, 0.9);
    thighShell.position.set(spec.thighOrigin[0], spec.thighOrigin[1] - 0.004, spec.thighOrigin[2] - 0.003);
    thighShell.rotation.x = 0.28;
    thighShell.castShadow = true;
    parent.add(thighShell);

    const tibiGroup = new THREE.Group();
    const tibiMesh = new THREE.Mesh(tibiUnitGeo, legMat);
    tibiMesh.castShadow = true;
    tibiGroup.add(tibiMesh);
    const ankleSkirtMesh = new THREE.Mesh(ankleSkirtGeo, thighMat);
    ankleSkirtMesh.castShadow = true;
    tibiGroup.add(ankleSkirtMesh);
    parent.add(tibiGroup);

    const ankleMesh = new THREE.Mesh(ankleGeo, legMat);
    ankleMesh.scale.set(0.92, 1.06, 1.1);
    ankleMesh.position.set(spec.ankleJoint[0], spec.ankleJoint[1], spec.ankleJoint[2]);
    parent.add(ankleMesh);

    const tarsusGroup = new THREE.Group();
    const tarsMesh = new THREE.Mesh(tarsUnitGeo, legMat);
    tarsMesh.castShadow = true;
    tarsusGroup.add(tarsMesh);
    parent.add(tarsusGroup);

    const footGroup = new THREE.Group();
    const padX = spec.footPadOrigin[0];
    const padY = spec.footPadOrigin[1];
    const padZ = spec.footPadOrigin[2];
    footGroup.position.set(padX, padY, padZ);
    parent.add(footGroup);

    const pad = new THREE.Mesh(footPadGeo, legMat);
    pad.scale.set(1.18, 0.68, 1.1);
    footGroup.add(pad);

    // Build 4 articulated 3-joint toes that dynamically wrap perches OR splay flat on floor!
    const toeSpecs = getArticulatedToeSpecs(side, footType);
    const toes: AvianToeRig[] = [];

    for (const tSpec of toeSpecs) {
      const root = new THREE.Group();
      root.rotation.order = 'YXZ';
      root.position.set(tSpec.padOffsetX, 0, tSpec.padOffsetZ);
      const initPose = solveArticulatedToePose(tSpec, 0, 0, 0, 1, localPerchR);
      root.rotation.y = initPose.yaw;
      root.rotation.x = initPose.proxPitch;
      footGroup.add(root);

      const proxMesh = new THREE.Mesh(phalanxUnitGeo, legMat);
      proxMesh.scale.set(tSpec.radius, tSpec.radius * 0.94, tSpec.proxLen);
      proxMesh.castShadow = true;
      root.add(proxMesh);

      const midPivot = new THREE.Group();
      midPivot.position.set(0, 0, tSpec.proxLen);
      midPivot.rotation.x = initPose.midPitch;
      root.add(midPivot);

      const kn1 = new THREE.Mesh(knuckleGeo, legMat);
      kn1.scale.setScalar(tSpec.radius / 0.0023);
      midPivot.add(kn1);

      const midMesh = new THREE.Mesh(phalanxUnitGeo, legMat);
      midMesh.scale.set(tSpec.radius * 0.86, tSpec.radius * 0.82, tSpec.midLen);
      midMesh.castShadow = true;
      midPivot.add(midMesh);

      const clawPivot = new THREE.Group();
      clawPivot.position.set(0, 0, tSpec.midLen);
      clawPivot.rotation.x = initPose.clawPitch;
      midPivot.add(clawPivot);

      const kn2 = new THREE.Mesh(knuckleGeo, legMat);
      kn2.scale.setScalar((tSpec.radius * 0.82) / 0.0023);
      clawPivot.add(kn2);

      const clawMesh = new THREE.Mesh(clawUnitGeo, clawMat);
      clawMesh.scale.set(tSpec.radius * 0.92, tSpec.clawLen, tSpec.clawLen);
      clawMesh.castShadow = true;
      clawPivot.add(clawMesh);

      toes.push({ spec: tSpec, root, midPivot, clawPivot });
    }

    const up = new THREE.Vector3(0, 1, 0);
    const footV = new THREE.Vector3(padX, padY, padZ);
    const ankleV = new THREE.Vector3(spec.ankleJoint[0], spec.ankleJoint[1], spec.ankleJoint[2]);
    const hipV = new THREE.Vector3(spec.thighOrigin[0], spec.thighOrigin[1], spec.thighOrigin[2]);

    const tarsDir = new THREE.Vector3().subVectors(ankleV, footV);
    tarsusGroup.position.copy(footV);
    tarsusGroup.scale.set(1, Math.max(0.004, tarsDir.length()), 1);
    tarsusGroup.quaternion.setFromUnitVectors(up, tarsDir.normalize());

    const tibiDir = new THREE.Vector3().subVectors(hipV, ankleV);
    tibiGroup.position.copy(ankleV);
    tibiGroup.scale.set(1, Math.max(0.004, tibiDir.length()), 1);
    tibiGroup.quaternion.setFromUnitVectors(up, tibiDir.normalize());

    return {
      side,
      footGroup,
      tarsusGroup,
      ankleMesh,
      tibiGroup,
      thighShell,
      toes,
    };
  };

  return {
    leftLeg: buildOneLeg(-1),
    rightLeg: buildOneLeg(1),
  };
}

/**
 * Builds a realistic sculpted hooked parrot beak (upper rhinotheca + sculpted cere with nares +
 * cleanly nested curved scoop-shaped lower mandible + articulated soft fleshy tongue).
 */
function addHookedParrotBeak(
  ctx: BirdPlumageFactoryContext,
  headPivot: THREE.Group,
  beakMat: THREE.Material,
  cereMat: THREE.Material,
  nostrilMat: THREE.Material,
  tongueMat: THREE.Material,
  zFront: number,
  yCenter: number,
  scale: number,
): { upperBeakPivot: THREE.Group; lowerJawPivot: THREE.Group; tongueMesh: THREE.Mesh } {
  // Sculpted bilobed parrot cere cushion (subtle central groove between left/right opercula — iconic from front view)
  const cereGeo = ctx.trackGeo(new THREE.SphereGeometry(0.0112 * scale, 18, 12));
  const cerePos = cereGeo.attributes.position;
  for (let i = 0; i < cerePos.count; i++) {
    let cx = cerePos.getX(i) * 1.24;
    let cy = cerePos.getY(i) * 0.66;
    let cz = cerePos.getZ(i) * 0.84;
    const centerDip = Math.exp(-Math.pow(cx / (0.0045 * scale), 2));
    if (cz > 0) {
      cz -= centerDip * 0.0014 * scale;
      cy -= centerDip * 0.0009 * scale;
    }
    cerePos.setXYZ(i, cx, cy, cz);
  }
  cerePos.needsUpdate = true;
  cereGeo.computeVertexNormals();
  const cere = new THREE.Mesh(cereGeo, cereMat);
  cere.position.set(0, yCenter + 0.0098 * scale, zFront - 0.0004 * scale);
  headPivot.add(cere);

  const narisGeo = ctx.trackGeo(new THREE.SphereGeometry(0.0021 * scale, 8, 6));
  const operculumGeo = ctx.trackGeo(new THREE.TorusGeometry(0.0024 * scale, 0.0007 * scale, 6, 12));
  for (const sx of [-1, 1] as const) {
    const naris = new THREE.Mesh(narisGeo, nostrilMat);
    naris.scale.set(1.0, 0.86, 0.6);
    naris.position.set(sx * 0.0052 * scale, yCenter + 0.0112 * scale, zFront + 0.0067 * scale);
    headPivot.add(naris);

    const operculum = new THREE.Mesh(operculumGeo, cereMat);
    operculum.position.set(sx * 0.0052 * scale, yCenter + 0.0112 * scale, zFront + 0.0066 * scale);
    operculum.rotation.y = sx * 0.26;
    headPivot.add(operculum);
  }

  // Deep warm rose-plum inner oral gape palate so wide-open vocal singing never reveals outer head plumage!
  addOralCavityGape(ctx, headPivot, yCenter - 0.0008 * scale, zFront - 0.0005 * scale, scale * 0.94);

  // Articulated upper beak pivot (craniofacial hinge) enabling subtle authentic avian cranial kinesis!
  const upperBeakPivot = new THREE.Group();
  upperBeakPivot.position.set(0, yCenter + 0.0062 * scale, zFront - 0.002 * scale);
  headPivot.add(upperBeakPivot);

  // Sculpted hooked upper rhinotheca with sharp tapered tip & crisp arched dorsal culmen ridge
  const upperCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, -0.0018 * scale, 0.0148 * scale),
    new THREE.Vector3(0, -0.013 * scale, 0.0215 * scale),
    new THREE.Vector3(0, -0.0284 * scale, 0.0168 * scale),
  ]);
  const upperGeo = ctx.trackGeo(new THREE.TubeGeometry(upperCurve, 18, 0.0094 * scale, 12, false));
  const uPos = upperGeo.attributes.position;
  const uUv = upperGeo.attributes.uv;
  const centerPt = new THREE.Vector3();
  const vPt = new THREE.Vector3();
  for (let i = 0; i < uPos.count; i++) {
    const t = Math.max(0, Math.min(1, uUv.getX(i)));
    upperCurve.getPointAt(t, centerPt);
    vPt.fromBufferAttribute(uPos, i);
    const offset = vPt.sub(centerPt);
    const taperX = Math.max(0.05, Math.pow(1 - t, 0.78) * 0.94);
    const taperY = Math.max(0.05, Math.pow(1 - t, 0.68) * 1.12);
    // Crisp dorsal culmen ridge along the top midline + flattened ventral palate for snug lower mandible fit
    const dorsalKeel = offset.y > 0 ? Math.exp(-Math.pow(offset.x / (0.0038 * scale), 2)) * 0.14 : 0;
    const palateFlat = offset.y < 0 ? 0.66 : 1.0 + dorsalKeel;
    offset.x *= taperX;
    offset.y *= taperY * palateFlat;
    offset.z *= taperY;
    uPos.setXYZ(i, centerPt.x + offset.x, centerPt.y + offset.y, centerPt.z + offset.z);
  }
  uPos.needsUpdate = true;
  upperGeo.computeVertexNormals();
  const upperBeak = new THREE.Mesh(upperGeo, beakMat);
  upperBeak.castShadow = true;
  upperBeak.receiveShadow = true;
  upperBeakPivot.add(upperBeak);

  // Articulated lower jaw nested snugly INSIDE the upper beak tomium (zero floating sphere!)
  const lowerJawPivot = new THREE.Group();
  lowerJawPivot.rotation.order = 'YXZ';
  lowerJawPivot.position.set(0, yCenter - 0.0052 * scale, zFront - 0.002 * scale);
  headPivot.add(lowerJawPivot);

  const lowerCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.001 * scale, 0),
    new THREE.Vector3(0, -0.0046 * scale, 0.0072 * scale),
    new THREE.Vector3(0, -0.0028 * scale, 0.0138 * scale),
  ]);
  const lowerGeo = ctx.trackGeo(new THREE.TubeGeometry(lowerCurve, 12, 0.0074 * scale, 10, false));
  const lPos = lowerGeo.attributes.position;
  const lUv = lowerGeo.attributes.uv;
  for (let i = 0; i < lPos.count; i++) {
    const t = Math.max(0, Math.min(1, lUv.getX(i)));
    lowerCurve.getPointAt(t, centerPt);
    vPt.fromBufferAttribute(lPos, i).sub(centerPt);
    const wTaper = Math.max(0.32, 1 - t * 0.52) * 0.88;
    const hTaper = (vPt.y > 0 ? 0.45 : 0.92) * Math.max(0.28, 1 - t * 0.56);
    lPos.setXYZ(i, centerPt.x + vPt.x * wTaper, centerPt.y + vPt.y * hTaper, centerPt.z + vPt.z * hTaper);
  }
  lPos.needsUpdate = true;
  lowerGeo.computeVertexNormals();
  const lowerBeak = new THREE.Mesh(lowerGeo, beakMat);
  lowerBeak.castShadow = true;
  lowerBeak.receiveShadow = true;
  lowerJawPivot.add(lowerBeak);

  // Soft fleshy inner parrot tongue visible during chirping, singing & seed hulling!
  const tongueGeo = ctx.trackGeo(new THREE.SphereGeometry(0.0042 * scale, 10, 8));
  tongueGeo.scale(0.86, 0.52, 1.35);
  const tongueMesh = new THREE.Mesh(tongueGeo, tongueMat);
  tongueMesh.position.set(0, 0.0002 * scale, 0.0064 * scale);
  lowerJawPivot.add(tongueMesh);

  return { upperBeakPivot, lowerJawPivot, tongueMesh };
}

/**
 * Adds a sculpted dorsal rump/upper-tail covert bridge and soft ventral under-tail vent tuft
 * so the torso transitions seamlessly into the fanned tail with rich organic depth.
 */
function addSculptedRumpAndVentBridge(
  ctx: BirdPlumageFactoryContext,
  bodyPivot: THREE.Group,
  dorsalMat: THREE.Material,
  ventMat: THREE.Material,
  posY: number,
  posZ: number,
  tiltX: number,
  scale = 1.0,
): void {
  const rumpGeo = ensureUv2(ctx.trackGeo(new THREE.SphereGeometry(0.028 * scale, 16, 12)));
  rumpGeo.scale(1.06, 0.62, 1.48);
  const rumpMesh = new THREE.Mesh(rumpGeo, dorsalMat);
  rumpMesh.position.set(0, posY + 0.01 * scale, posZ + 0.018 * scale);
  rumpMesh.rotation.x = tiltX;
  rumpMesh.castShadow = true;
  rumpMesh.receiveShadow = true;
  bodyPivot.add(rumpMesh);

  const ventGeo = ensureUv2(ctx.trackGeo(new THREE.SphereGeometry(0.022 * scale, 14, 10)));
  ventGeo.scale(0.92, 0.66, 1.24);
  const ventMesh = new THREE.Mesh(ventGeo, ventMat);
  ventMesh.position.set(0, posY - 0.014 * scale, posZ + 0.024 * scale);
  ventMesh.rotation.x = tiltX - 0.12;
  ventMesh.castShadow = true;
  ventMesh.receiveShadow = true;
  bodyPivot.add(ventMesh);
}

/**
 * Adds a sculpted deep rose-plum oral cavity palate & soft fleshy mouth corner commissures
 * tucked behind the tongue inside the beak base so wide-open vocal singing looks deeply 3D.
 */
function addOralCavityGape(
  ctx: BirdPlumageFactoryContext,
  headPivot: THREE.Group,
  yCenter: number,
  zBase: number,
  scale = 1.0,
): void {
  const gapeMat = ctx.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5c2228,
      roughness: 0.36,
      metalness: 0.02,
    }),
  );
  const palateGeo = ctx.trackGeo(new THREE.SphereGeometry(0.0062 * scale, 10, 8));
  palateGeo.scale(0.95, 0.72, 1.05);
  const palate = new THREE.Mesh(palateGeo, gapeMat);
  palate.position.set(0, yCenter, zBase + 0.0018 * scale);
  headPivot.add(palate);

  const cornerGeo = ctx.trackGeo(new THREE.SphereGeometry(0.0024 * scale, 8, 6));
  const cornerMat = ctx.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9b5550,
      roughness: 0.44,
      metalness: 0.01,
    }),
  );
  for (const sx of [-1, 1] as const) {
    const corner = new THREE.Mesh(cornerGeo, cornerMat);
    corner.scale.set(0.75, 0.68, 1.35);
    corner.position.set(sx * 0.0056 * scale, yCenter - 0.0006 * scale, zBase + 0.0026 * scale);
    headPivot.add(corner);
  }
}

/**
 * Adds textured, sculpted 3D feathered cheek muffs, soft lore bridge cushions, and a subtle
 * beak-root brow feather frame so the front face blends organically with zero solid-color sphere seams!
 */
function addFacialLoreAndCheekMuffs(
  ctx: BirdPlumageFactoryContext,
  headPivot: THREE.Group,
  headTex: TexturePair,
  faceHex: number,
  yBase: number,
  zBase: number,
  spreadX: number,
  scale = 1.0,
): THREE.Group {
  const cheekMuffs = new THREE.Group();
  cheekMuffs.position.set(0, yBase, zBase);
  headPivot.add(cheekMuffs);

  const faceMat = ctx.trackMat(
    new THREE.MeshPhysicalMaterial({
      map: headTex.map,
      normalMap: headTex.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: headTex.roughnessMap ?? null,
      color: new THREE.Color(faceHex).lerp(new THREE.Color(0xffffff), 0.72),
      roughness: headTex.roughnessMap ? 0.96 : 0.72,
      metalness: 0.01,
      sheen: 0.92,
      sheenRoughness: 0.36,
      sheenColor: new THREE.Color(faceHex),
    }),
  );

  // Soft contoured teardrop malar cheek cushion blending smoothly along the jaw/cheek line
  const cheekGeo = ensureUv2(ctx.trackGeo(new THREE.SphereGeometry(0.0112 * scale, 16, 12)));
  const cPos = cheekGeo.attributes.position;
  for (let i = 0; i < cPos.count; i++) {
    const px = cPos.getX(i);
    const py = cPos.getY(i);
    const pz = cPos.getZ(i);
    const backSweep = pz < 0 ? 1.18 : 0.88;
    cPos.setXYZ(i, px * 0.78, py * 0.66, pz * 1.14 * backSweep);
  }
  cPos.needsUpdate = true;
  cheekGeo.computeVertexNormals();

  const loreGeo = ensureUv2(ctx.trackGeo(new THREE.SphereGeometry(0.0072 * scale, 12, 8)));
  loreGeo.scale(0.84, 0.64, 1.16);

  // Subtle beak-root forehead/culmen feather bridge framing the upper beak base naturally
  const bridgeGeo = ensureUv2(ctx.trackGeo(new THREE.SphereGeometry(0.0074 * scale, 12, 8)));
  bridgeGeo.scale(1.18, 0.52, 0.85);
  const bridge = new THREE.Mesh(bridgeGeo, faceMat);
  bridge.position.set(0, 0.0095 * scale, 0.0052 * scale);
  bridge.rotation.x = 0.24;
  bridge.receiveShadow = true;
  cheekMuffs.add(bridge);

  for (const sx of [-1, 1] as const) {
    const muff = new THREE.Mesh(cheekGeo, faceMat);
    muff.position.set(sx * (spreadX * 0.78), -0.0046 * scale, -0.0014 * scale);
    muff.rotation.y = sx * 0.48;
    muff.rotation.x = 0.14;
    muff.receiveShadow = true;
    cheekMuffs.add(muff);

    const lore = new THREE.Mesh(loreGeo, faceMat);
    lore.position.set(sx * (spreadX * 0.54), 0.0034 * scale, 0.0038 * scale);
    lore.rotation.y = sx * 0.36;
    lore.receiveShadow = true;
    cheekMuffs.add(lore);
  }
  return cheekMuffs;
}

/**
 * Adds delicate layered volumetric 3D scapular shoulder plumes draping naturally over the dorsal
 * torso-wing seam + soft lateral breast-side flank plumes overlapping the lower front wing edge
 * so the folded wing shoulder reads plush and completely seamless from front and side views.
 */
function addSculptedScapularShoulderPlumes(
  ctx: BirdPlumageFactoryContext,
  bodyPivot: THREE.Group,
  plumageMat: THREE.Material,
  flankMat: THREE.Material,
  shoulderX: number,
  shoulderY: number,
  shoulderZ: number,
  scale = 1.0,
): void {
  const bladeGeo = createSculpted3DFeatherBladeGeometry(
    ctx,
    0.044 * scale,
    0.0175 * scale,
    0.0032 * scale,
    0.0048 * scale,
    0.003 * scale,
    0.0012 * scale,
  );
  const flankGeo = createSculpted3DFeatherBladeGeometry(
    ctx,
    0.046 * scale,
    0.0185 * scale,
    0.003 * scale,
    0.0044 * scale,
    0.0024 * scale,
    0.0014 * scale,
  );
  for (const sx of [-1, 1] as const) {
    // 3 dorsal scapular plumes draping cleanly over the upper wing shoulder
    for (let i = 0; i < 3; i++) {
      const plume = new THREE.Mesh(bladeGeo, plumageMat);
      plume.position.set(
        sx * (shoulderX - 0.004 * scale + i * 0.0018 * scale),
        shoulderY + 0.015 * scale - i * 0.0048 * scale,
        shoulderZ + 0.003 * scale - i * 0.0062 * scale,
      );
      plume.rotation.order = 'YXZ';
      plume.rotation.x = -0.34 - i * 0.08;
      plume.rotation.y = sx * (0.2 + i * 0.07);
      plume.rotation.z = -sx * (0.62 - i * 0.08);
      plume.scale.set(1 - i * 0.07, 1, 0.94 + i * 0.1);
      plume.castShadow = true;
      plume.receiveShadow = true;
      bodyPivot.add(plume);
    }

    // 2 soft lateral breast-flank contour plumes gently tucking beside the front lower wing bow
    for (let j = 0; j < 2; j++) {
      const flank = new THREE.Mesh(flankGeo, flankMat);
      flank.position.set(
        sx * (shoulderX - 0.0055 * scale + j * 0.0024 * scale),
        shoulderY - 0.012 * scale - j * 0.013 * scale,
        shoulderZ + 0.02 * scale - j * 0.007 * scale,
      );
      flank.rotation.order = 'YXZ';
      flank.rotation.x = -0.44 - j * 0.1;
      flank.rotation.y = sx * (0.28 + j * 0.06);
      flank.rotation.z = -sx * (0.78 - j * 0.05);
      flank.scale.set(0.92 - j * 0.08, 1, 0.95 + j * 0.08);
      flank.castShadow = true;
      flank.receiveShadow = true;
      bodyPivot.add(flank);
    }
  }
}

/**
 * Adds a sculpted tapered chin/throat feather ruff cushion beneath the lower mandible
 * that blends smoothly into the fuzzy neck & pulses subtly in sync with vocal chirps and trills.
 */
function addVocalThroatRuff(
  ctx: BirdPlumageFactoryContext,
  headPivot: THREE.Group,
  mat: THREE.Material,
  y: number,
  z: number,
  scale = 1.0,
): THREE.Mesh {
  const ruffPts = [
    new THREE.Vector2(0.0, -0.0155 * scale),
    new THREE.Vector2(0.0125 * scale, -0.011 * scale),
    new THREE.Vector2(0.0182 * scale, -0.001 * scale),
    new THREE.Vector2(0.0145 * scale, 0.0085 * scale),
    new THREE.Vector2(0.0, 0.013 * scale),
  ];
  const ruffGeo = ensureUv2(ctx.trackGeo(new THREE.LatheGeometry(ruffPts, 20, Math.PI / 2)));
  ruffGeo.scale(1.08, 0.9, 0.96);
  const throatRuff = new THREE.Mesh(ruffGeo, mat);
  throatRuff.position.set(0, y, z);
  throatRuff.rotation.x = 0.24;
  throatRuff.castShadow = true;
  throatRuff.receiveShadow = true;
  headPivot.add(throatRuff);
  return throatRuff;
}

function buildSculptedFannedTail(
  ctx: BirdPlumageFactoryContext,
  rectrixMat: THREE.Material,
  covertMat: THREE.Material,
  length: number,
  featherWidth: number,
  spreadAngle: number,
): { tailPivot: THREE.Group; tailFeathers: THREE.Mesh[]; tailBaseYaws: number[] } {
  const tailPivot = new THREE.Group();
  const featherGeo = createSculpted3DFeatherBladeGeometry(
    ctx,
    length,
    featherWidth,
    0.0022,
    length * 0.04,
    length * 0.03,
  );
  const covertGeo = createSculpted3DFeatherBladeGeometry(
    ctx,
    length * 0.44,
    featherWidth * 1.18,
    0.0028,
    0.006,
    0.003,
  );

  const tailFeathers: THREE.Mesh[] = [];
  const tailBaseYaws: number[] = [];
  const count = 7;
  for (let i = 0; i < count; i++) {
    const norm = (i / (count - 1)) * 2 - 1;
    const f = new THREE.Mesh(featherGeo, rectrixMat);
    // Strict vertical shingle stagger so overlapping tail rectrices never z-fight
    f.position.set(norm * featherWidth * 0.25, -Math.abs(norm) * 0.0026 - (i % 2) * 0.0008, 0);
    const baseYaw = -norm * spreadAngle;
    f.rotation.y = baseYaw;
    f.rotation.z = norm * 0.06;
    const lenScale = 1.0 - Math.abs(norm) * 0.22;
    f.scale.set(1, 1, lenScale);
    f.castShadow = true;
    f.receiveShadow = true;
    tailPivot.add(f);
    tailFeathers.push(f);
    tailBaseYaws.push(baseYaw);
  }

  for (const norm of [-0.62, 0, 0.62]) {
    const cov = new THREE.Mesh(covertGeo, covertMat);
    cov.position.set(norm * featherWidth * 0.26, 0.006 - Math.abs(norm) * 0.0025, 0.006);
    cov.rotation.y = -norm * spreadAngle * 0.6;
    cov.rotation.x = 0.08;
    cov.castShadow = true;
    cov.receiveShadow = true;
    tailPivot.add(cov);
  }

  return { tailPivot, tailFeathers, tailBaseYaws };
}

// ============================================================================
// SPECIES 1: REALISTIC SCULPTED EUROPEAN ROBIN (Зарянка)
// ============================================================================

export function buildRealisticRobin(ctx: BirdPlumageFactoryContext): SculptedBirdParts {
  const group = new THREE.Group();
  group.name = 'Bird_Robin_Realistic';
  const furUniforms: BirdFurUniformHandle[] = [];
  const furCfg = BIRD_FUR_SPECIES_CONFIG.robin;

  const bodyTex = createHighResBodyTexturePair(ctx, 'robin');
  const headTex = createHighResHeadTexturePair(ctx, 'robin');
  const covertTex = createWingCovertTexturePair(ctx, 'robin');
  const legTex = createBirdLegScaleTextures(ctx, '#5a4538', '#2a1f18', '#846958');
  const beakTex = createKeratinBeakTexturePair(ctx, '#3a3028', '#14100d', '#2b241f');

  const secondaryTex = createSolidFeatherBladeTextures(ctx, {
    baseHex: '#463726',
    midHex: '#634f39',
    edgeHex: '#8d7559',
    shaftHex: '#a58d6d',
    tipBandHex: '#ceb186',
    pearlTipHex: 'rgba(255, 240, 222, 0.26)',
  });
  const primaryTex = createSolidFeatherBladeTextures(ctx, {
    baseHex: '#30251a',
    midHex: '#493a29',
    edgeHex: '#766148',
    shaftHex: '#927b5f',
    pearlTipHex: 'rgba(232, 244, 242, 0.22)',
  });

  const bodyMat = createSatinPlumageMaterial(ctx, bodyTex, 0xe8c7a2, 0.72, 'robin', 'body');
  const covertMat = createSatinPlumageMaterial(ctx, covertTex, 0xd8c1a0, 0.74, 'robin', 'covert');
  const secondaryMat = createSatinPlumageMaterial(ctx, secondaryTex, 0xd2bca0, 0.7, 'robin', 'secondary');
  const primaryMat = createSatinPlumageMaterial(ctx, primaryTex, 0xb8a086, 0.66, 'robin', 'primary');

  const eyelidMat = ctx.trackMat(new THREE.MeshStandardMaterial({ color: 0xd96628, roughness: 0.76 }));
  // Iconic delicate pale buff-cream periorbital feather ring framing the European Robin's expressive dark eye
  const eyeRingMat = ctx.trackMat(new THREE.MeshStandardMaterial({ color: 0xe6cdb2, roughness: 0.76 }));
  const beakMat = ctx.trackMat(
    new THREE.MeshPhysicalMaterial({
      map: beakTex.map,
      normalMap: beakTex.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      color: 0xffffff,
      roughness: 0.22,
      metalness: 0.08,
      clearcoat: 0.72,
      clearcoatRoughness: 0.16,
    }),
  );
  const nostrilMat = ctx.trackMat(new THREE.MeshStandardMaterial({ color: 0x100c0a, roughness: 0.85 }));
  const tongueMat = ctx.trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd97d72, roughness: 0.42, metalness: 0.02 }),
  );

  const restLegHeight = 0.056;
  const legSpacingX = 0.0265;
  const { leftLeg, rightLeg } = addRealisticAvianLegs(
    ctx,
    group,
    'anisodactyl',
    legTex,
    bodyMat,
    0x1b1512,
    restLegHeight,
    legSpacingX,
  );

  const restBodyPos = new THREE.Vector3(0, 0.095, 0.002);
  const pelvisPivot = new THREE.Group();
  pelvisPivot.position.copy(restBodyPos);
  group.add(pelvisPivot);

  const bodyPivot = new THREE.Group();
  bodyPivot.rotation.order = 'YXZ';
  pelvisPivot.add(bodyPivot);

  const torsoGeo = createSculptedAvianTorsoGeometry(
    ctx,
    [
      [0.0, -0.072],
      [0.032, -0.064],
      [0.056, -0.038],
      [0.066, -0.002],
      [0.062, 0.036],
      [0.044, 0.064],
      [0.02, 0.079],
      [0.0, 0.084],
    ],
    0.88,
    1.18,
    -0.3,
    0.011,
    0.014,
  );
  const torsoShell = createSleekRimDownMesh(ctx, torsoGeo, bodyTex, furCfg, 1.0, furUniforms, 6);
  bodyPivot.add(torsoShell);

  const neckPivot = new THREE.Group();
  neckPivot.rotation.order = 'YXZ';
  neckPivot.position.set(0, 0.044, 0.03);
  bodyPivot.add(neckPivot);

  const fluffGroup = new THREE.Group();
  neckPivot.add(fluffGroup);
  const neckMat = createSatinPlumageMaterial(ctx, headTex, 0xe8c7a2, 0.72, 'robin', 'body');
  const neckGeo = createSculptedAvianNeckGeometry(ctx, 0.041, 0.88, 0.9, 0.98);
  const neckShell = createSleekRimDownMesh(ctx, neckGeo, headTex, furCfg, 0.4, furUniforms, 3);
  neckShell.position.set(0, 0.008, -0.001);
  fluffGroup.add(neckShell);

  // Seamless volumetric 3-bone flapping wings seated cleanly outside the sculpted flank pocket (zero torso clipping!)
  const wingSpec = {
    span1: 0.043,
    span2: 0.041,
    chord: 0.055,
    foldPitchX: 0.76,
    foldTuckY: 0.26,
    foldDropZ: 1.48,
  };
  const leftWing = buildSculptedFlappingWing(ctx, -1, covertMat, secondaryMat, primaryMat, null, wingSpec);
  leftWing.shoulder.position.set(-0.0532, 0.03, 0.0);
  leftWing.restShoulderPos.copy(leftWing.shoulder.position);
  bodyPivot.add(leftWing.shoulder);

  const rightWing = buildSculptedFlappingWing(ctx, 1, covertMat, secondaryMat, primaryMat, null, wingSpec);
  rightWing.shoulder.position.set(0.0532, 0.03, 0.0);
  rightWing.restShoulderPos.copy(rightWing.shoulder.position);
  bodyPivot.add(rightWing.shoulder);
  addSculptedScapularShoulderPlumes(ctx, bodyPivot, covertMat, bodyMat, 0.0512, 0.033, 0.002, 0.96);

  const tailRestRotX = 0.24;
  const { tailPivot, tailFeathers, tailBaseYaws } = buildSculptedFannedTail(
    ctx,
    primaryMat,
    covertMat,
    0.132,
    0.0185,
    0.16,
  );
  tailPivot.rotation.order = 'YXZ';
  tailPivot.position.set(0, -0.018, -0.082);
  tailPivot.rotation.x = tailRestRotX;
  bodyPivot.add(tailPivot);
  addSculptedRumpAndVentBridge(ctx, bodyPivot, covertMat, bodyMat, -0.018, -0.082, 0.22, 0.96);

  const headPivot = new THREE.Group();
  headPivot.rotation.order = 'YXZ';
  headPivot.position.set(0, 0.024, 0.012);
  neckPivot.add(headPivot);

  const eyeX = 0.0278;
  const eyeY = 0.0086;
  const eyeZ = 0.0276;
  const headGeo = createSculptedAvianHeadGeometry(ctx, 0.046, 0.95, 0.94, 1.08, eyeX, eyeY, eyeZ, 0.01);
  const headShell = createSleekRimDownMesh(ctx, headGeo, headTex, furCfg, 0.72, furUniforms, 5);
  headPivot.add(headShell);
  const cheekMuffs = addFacialLoreAndCheekMuffs(ctx, headPivot, headTex, 0xe76922, -0.004, 0.028, 0.018, 0.92);
  const throatRuff = addVocalThroatRuff(ctx, headPivot, neckMat, -0.0195, 0.012, 0.84);
  addOralCavityGape(ctx, headPivot, 0.0, 0.037, 0.84);

  // Refined two-part sculpted songbird beak with cranial-kinesis upper hinge, recessed nostrils & inner tongue!
  const upperBeakPivot = new THREE.Group();
  upperBeakPivot.position.set(0, 0.0018, 0.038);
  headPivot.add(upperBeakPivot);

  const upperBeakCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, -0.0008, 0.021),
    new THREE.Vector3(0, -0.006, 0.042),
  ]);
  const upperBeakGeo = ctx.trackGeo(new THREE.TubeGeometry(upperBeakCurve, 14, 0.0066, 10, false));
  const ubPos = upperBeakGeo.attributes.position;
  const ubUv = upperBeakGeo.attributes.uv;
  const cTmp = new THREE.Vector3();
  const vTmp = new THREE.Vector3();
  for (let i = 0; i < ubPos.count; i++) {
    const t = Math.max(0, Math.min(1, ubUv.getX(i)));
    upperBeakCurve.getPointAt(t, cTmp);
    vTmp.fromBufferAttribute(ubPos, i).sub(cTmp);
    const k = Math.max(0.05, Math.pow(1 - t, 0.88));
    // Crisp songbird dorsal culmen ridge & clean cutting tomium edge visible from front view
    const culmenKeel = vTmp.y > 0 ? Math.exp(-Math.pow(vTmp.x / 0.0028, 2)) * 0.16 : 0;
    const flatBottom = vTmp.y < 0 ? 0.54 : 0.84 + culmenKeel;
    ubPos.setXYZ(i, cTmp.x + vTmp.x * k, cTmp.y + vTmp.y * k * flatBottom, cTmp.z + vTmp.z * k);
  }
  ubPos.needsUpdate = true;
  upperBeakGeo.computeVertexNormals();
  const upperBeak = new THREE.Mesh(upperBeakGeo, beakMat);
  upperBeak.castShadow = true;
  upperBeak.receiveShadow = true;
  upperBeakPivot.add(upperBeak);

  // Delicate songbird nostrils (nares) near upper culmen base
  const narisGeo = ctx.trackGeo(new THREE.SphereGeometry(0.0012, 6, 5));
  for (const sx of [-1, 1] as const) {
    const naris = new THREE.Mesh(narisGeo, nostrilMat);
    naris.scale.set(0.7, 0.65, 1.5);
    naris.position.set(sx * 0.0036, 0.0016, 0.009);
    upperBeakPivot.add(naris);
  }

  const lowerJawPivot = new THREE.Group();
  lowerJawPivot.rotation.order = 'YXZ';
  lowerJawPivot.position.set(0, -0.0017, 0.038);
  headPivot.add(lowerJawPivot);

  // Sculpted curved tapered songbird lower mandible (gonys) fitting flush against upper tomium
  const lowerBeakCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.0, 0.0),
    new THREE.Vector3(0, -0.0008, 0.019),
    new THREE.Vector3(0, -0.0022, 0.037),
  ]);
  const lowerBeakGeo = ctx.trackGeo(new THREE.TubeGeometry(lowerBeakCurve, 12, 0.0054, 10, false));
  const lbPos = lowerBeakGeo.attributes.position;
  const lbUv = lowerBeakGeo.attributes.uv;
  for (let i = 0; i < lbPos.count; i++) {
    const t = Math.max(0, Math.min(1, lbUv.getX(i)));
    lowerBeakCurve.getPointAt(t, cTmp);
    vTmp.fromBufferAttribute(lbPos, i).sub(cTmp);
    const k = Math.max(0.06, Math.pow(1 - t, 0.9));
    const flatTop = vTmp.y > 0 ? 0.5 : 0.85;
    lbPos.setXYZ(i, cTmp.x + vTmp.x * k * 0.88, cTmp.y + vTmp.y * k * flatTop, cTmp.z + vTmp.z * k);
  }
  lbPos.needsUpdate = true;
  lowerBeakGeo.computeVertexNormals();
  const lowerBeak = new THREE.Mesh(lowerBeakGeo, beakMat);
  lowerBeak.castShadow = true;
  lowerBeak.receiveShadow = true;
  lowerJawPivot.add(lowerBeak);

  const tongueGeo = ctx.trackGeo(new THREE.SphereGeometry(0.0028, 8, 6));
  tongueGeo.scale(0.68, 0.42, 2.2);
  const tongueMesh = new THREE.Mesh(tongueGeo, tongueMat);
  tongueMesh.position.set(0, 0.0005, 0.012);
  lowerJawPivot.add(tongueMesh);

  const { leftEye, rightEye } = addRecessedAnatomicalEyes(
    ctx,
    headPivot,
    eyelidMat,
    eyeRingMat,
    '#3d2412',
    '#744827',
    0.66,
    eyeX,
    eyeY,
    eyeZ,
    0.0086,
    0.94,
  );

  return {
    group,
    pelvisPivot,
    bodyPivot,
    fluffGroup,
    neckPivot,
    headPivot,
    cheekMuffs,
    upperBeakPivot,
    lowerJawPivot,
    tongueMesh,
    throatRuff,
    crestPivot: null,
    crestFeathers: [],
    crestBasePitches: [],
    tailPivot,
    tailFeathers,
    tailBaseYaws,
    leftWing,
    rightWing,
    leftLeg,
    rightLeg,
    leftEye,
    rightEye,
    baseBodyScale: new THREE.Vector3(1, 1, 1),
    baseHeadRotY: 0,
    restBodyPos,
    restLegHeight,
    legSpacingX,
    tailRestRotX,
    furUniforms,
  };
}

// ============================================================================
// SPECIES 2: REALISTIC SCULPTED BLUE BUDGIE (Голубой волнистый попугай)
// ============================================================================

export function buildRealisticBudgie(ctx: BirdPlumageFactoryContext): SculptedBirdParts {
  const group = new THREE.Group();
  group.name = 'Bird_Budgie_Realistic';
  const furUniforms: BirdFurUniformHandle[] = [];
  const furCfg = BIRD_FUR_SPECIES_CONFIG.budgie;

  const bodyTex = createHighResBodyTexturePair(ctx, 'budgie');
  const headTex = createHighResHeadTexturePair(ctx, 'budgie');
  const covertTex = createWingCovertTexturePair(ctx, 'budgie');
  const legTex = createBirdLegScaleTextures(ctx, '#9c8484', '#635152', '#c4adad');
  const beakTex = createKeratinBeakTexturePair(ctx, '#dfd0ab', '#a8966e', '#d6c59c');

  const barredSecondaryTex = createSolidFeatherBladeTextures(ctx, {
    baseHex: '#d5ceb8',
    midHex: '#efe8d4',
    edgeHex: '#fcf8eb',
    shaftHex: '#e6dfc8',
    barred: true,
    barDarkHex: '#1b1f29',
    pearlTipHex: 'rgba(226, 250, 255, 0.28)',
  });
  const cobaltPrimaryTex = createSolidFeatherBladeTextures(ctx, {
    baseHex: '#183f74',
    midHex: '#2b6cb3',
    edgeHex: '#6eb8e8',
    shaftHex: '#84c6f0',
    pearlTipHex: 'rgba(218, 244, 255, 0.3)',
  });

  const bodyMat = createSatinPlumageMaterial(ctx, bodyTex, 0xbce8ff, 0.68, 'budgie', 'body');
  const covertMat = createSatinPlumageMaterial(ctx, covertTex, 0xf6f2e2, 0.72, 'budgie', 'covert');
  const secondaryMat = createSatinPlumageMaterial(ctx, barredSecondaryTex, 0xf2eedc, 0.7, 'budgie', 'secondary');
  const primaryMat = createSatinPlumageMaterial(ctx, cobaltPrimaryTex, 0x7bc2f5, 0.64, 'budgie', 'primary');

  const cereMat = ctx.trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x5592cb,
      roughness: 0.34,
      metalness: 0.04,
      clearcoat: 0.48,
      clearcoatRoughness: 0.28,
    }),
  );
  const paleBeakMat = ctx.trackMat(
    new THREE.MeshPhysicalMaterial({
      map: beakTex.map,
      normalMap: beakTex.normalMap,
      normalScale: new THREE.Vector2(0.4, 0.4),
      color: 0xffffff,
      roughness: 0.28,
      metalness: 0.04,
      clearcoat: 0.52,
      clearcoatRoughness: 0.2,
    }),
  );
  const nostrilMat = ctx.trackMat(new THREE.MeshStandardMaterial({ color: 0x243040, roughness: 0.8 }));
  const tongueMat = ctx.trackMat(
    new THREE.MeshStandardMaterial({ color: 0xdf8880, roughness: 0.42, metalness: 0.02 }),
  );
  const eyelidMat = ctx.trackMat(new THREE.MeshStandardMaterial({ color: 0xf2ecd9, roughness: 0.76 }));
  const eyeRingMat = ctx.trackMat(new THREE.MeshStandardMaterial({ color: 0xd6cfbc, roughness: 0.78 }));

  const restLegHeight = 0.046;
  const legSpacingX = 0.0245;
  const { leftLeg, rightLeg } = addRealisticAvianLegs(
    ctx,
    group,
    'zygodactyl',
    legTex,
    bodyMat,
    0x4a433e,
    restLegHeight,
    legSpacingX,
  );

  const restBodyPos = new THREE.Vector3(0, 0.098, -0.004);
  const pelvisPivot = new THREE.Group();
  pelvisPivot.position.copy(restBodyPos);
  group.add(pelvisPivot);

  const bodyPivot = new THREE.Group();
  bodyPivot.rotation.order = 'YXZ';
  pelvisPivot.add(bodyPivot);

  const torsoGeo = createSculptedAvianTorsoGeometry(
    ctx,
    [
      [0.0, -0.084],
      [0.026, -0.072],
      [0.046, -0.036],
      [0.054, 0.006],
      [0.052, 0.048],
      [0.038, 0.078],
      [0.018, 0.096],
      [0.0, 0.102],
    ],
    0.92,
    1.04,
    0.2,
    0.012,
    0.012,
  );
  const torsoShell = createSleekRimDownMesh(ctx, torsoGeo, bodyTex, furCfg, 1.0, furUniforms, 6);
  bodyPivot.add(torsoShell);

  const neckPivot = new THREE.Group();
  neckPivot.rotation.order = 'YXZ';
  neckPivot.position.set(0, 0.07, 0.012);
  bodyPivot.add(neckPivot);

  const fluffGroup = new THREE.Group();
  neckPivot.add(fluffGroup);
  const neckMat = createSatinPlumageMaterial(ctx, headTex, 0xf6f2e2, 0.7, 'budgie', 'body');
  const neckGeo = createSculptedAvianNeckGeometry(ctx, 0.0345, 0.89, 0.92, 0.94);
  const neckShell = createSleekRimDownMesh(ctx, neckGeo, headTex, furCfg, 0.4, furUniforms, 3);
  neckShell.position.set(0, 0.007, -0.001);
  fluffGroup.add(neckShell);

  const wingSpec = {
    span1: 0.043,
    span2: 0.042,
    chord: 0.055,
    foldPitchX: 0.46,
    foldTuckY: 0.24,
    foldDropZ: 1.48,
  };
  const leftWing = buildSculptedFlappingWing(ctx, -1, covertMat, secondaryMat, primaryMat, null, wingSpec);
  leftWing.shoulder.position.set(-0.0468, 0.042, -0.002);
  leftWing.restShoulderPos.copy(leftWing.shoulder.position);
  bodyPivot.add(leftWing.shoulder);

  const rightWing = buildSculptedFlappingWing(ctx, 1, covertMat, secondaryMat, primaryMat, null, wingSpec);
  rightWing.shoulder.position.set(0.0468, 0.042, -0.002);
  rightWing.restShoulderPos.copy(rightWing.shoulder.position);
  bodyPivot.add(rightWing.shoulder);

  const tailRestRotX = -0.94;
  const { tailPivot, tailFeathers, tailBaseYaws } = buildSculptedFannedTail(
    ctx,
    primaryMat,
    bodyMat,
    0.215,
    0.0165,
    0.1,
  );
  tailPivot.rotation.order = 'YXZ';
  tailPivot.position.set(0, -0.068, -0.042);
  tailPivot.rotation.x = tailRestRotX;
  bodyPivot.add(tailPivot);
  addSculptedScapularShoulderPlumes(ctx, bodyPivot, covertMat, bodyMat, 0.0448, 0.043, 0.0, 0.92);
  addSculptedRumpAndVentBridge(ctx, bodyPivot, bodyMat, bodyMat, -0.062, -0.042, -0.58, 0.88);

  const headPivot = new THREE.Group();
  headPivot.rotation.order = 'YXZ';
  headPivot.position.set(0, 0.027, 0.006);
  neckPivot.add(headPivot);

  const eyeX = 0.027;
  const eyeY = 0.0095;
  const eyeZ = 0.0232;
  const headGeo = createSculptedAvianHeadGeometry(ctx, 0.042, 0.94, 0.99, 1.06, eyeX, eyeY, eyeZ, 0.012);
  const headShell = createSleekRimDownMesh(ctx, headGeo, headTex, furCfg, 0.72, furUniforms, 5);
  headPivot.add(headShell);
  const cheekMuffs = addFacialLoreAndCheekMuffs(ctx, headPivot, headTex, 0xf5efdc, -0.004, 0.024, 0.017, 0.88);
  const throatRuff = addVocalThroatRuff(ctx, headPivot, neckMat, -0.0185, 0.01, 0.82);

  const { upperBeakPivot, lowerJawPivot, tongueMesh } = addHookedParrotBeak(
    ctx,
    headPivot,
    paleBeakMat,
    cereMat,
    nostrilMat,
    tongueMat,
    0.04,
    -0.004,
    1.0,
  );

  // Authentic adult Budgie eye: pearlescent silver-ivory iris ring framing a deep velvety black pupil!
  const { leftEye, rightEye } = addRecessedAnatomicalEyes(
    ctx,
    headPivot,
    eyelidMat,
    eyeRingMat,
    '#c6c0ac',
    '#e4dfd0',
    0.61,
    eyeX,
    eyeY,
    eyeZ,
    0.008,
    0.98,
  );

  return {
    group,
    pelvisPivot,
    bodyPivot,
    fluffGroup,
    neckPivot,
    headPivot,
    cheekMuffs,
    upperBeakPivot,
    lowerJawPivot,
    tongueMesh,
    throatRuff,
    crestPivot: null,
    crestFeathers: [],
    crestBasePitches: [],
    tailPivot,
    tailFeathers,
    tailBaseYaws,
    leftWing,
    rightWing,
    leftLeg,
    rightLeg,
    leftEye,
    rightEye,
    baseBodyScale: new THREE.Vector3(1, 1, 1),
    baseHeadRotY: 0,
    restBodyPos,
    restLegHeight,
    legSpacingX,
    tailRestRotX,
    furUniforms,
  };
}

// ============================================================================
// SPECIES 3: REALISTIC SCULPTED GREY COCKATIEL (Серая корелла)
// ============================================================================

export function buildRealisticCockatiel(ctx: BirdPlumageFactoryContext): SculptedBirdParts {
  const group = new THREE.Group();
  group.name = 'Bird_Cockatiel_Realistic';
  const furUniforms: BirdFurUniformHandle[] = [];
  const furCfg = BIRD_FUR_SPECIES_CONFIG.cockatiel;

  const bodyTex = createHighResBodyTexturePair(ctx, 'cockatiel');
  const headTex = createHighResHeadTexturePair(ctx, 'cockatiel');
  const covertTex = createWingCovertTexturePair(ctx, 'cockatiel');
  const legTex = createBirdLegScaleTextures(ctx, '#8b7e7c', '#574e4d', '#b8aba9');
  const beakTex = createKeratinBeakTexturePair(ctx, '#68676e', '#323136', '#56555c');

  const doveSecondaryTex = createSolidFeatherBladeTextures(ctx, {
    baseHex: '#5e636c',
    midHex: '#848a94',
    edgeHex: '#b4bac4',
    shaftHex: '#cfd4dc',
    pearlTipHex: 'rgba(246, 250, 255, 0.28)',
  });
  const slatePrimaryTex = createSolidFeatherBladeTextures(ctx, {
    baseHex: '#3c4149',
    midHex: '#5c626b',
    edgeHex: '#888e98',
    shaftHex: '#a5abb4',
    pearlTipHex: 'rgba(242, 246, 255, 0.26)',
  });
  const crestPlumeTex = createSolidFeatherBladeTextures(ctx, {
    baseHex: '#d9ba4c',
    midHex: '#fae06b',
    edgeHex: '#c8ccd4',
    shaftHex: '#fff4b6',
    tipBandHex: '#9ba1ac',
    pearlTipHex: 'rgba(255, 248, 232, 0.34)',
  });

  const bodyMat = createSatinPlumageMaterial(ctx, bodyTex, 0xdce0e8, 0.7, 'cockatiel', 'body');
  const covertMat = createSatinPlumageMaterial(ctx, covertTex, 0xd4d8e0, 0.72, 'cockatiel', 'covert');
  const secondaryMat = createSatinPlumageMaterial(ctx, doveSecondaryTex, 0xd8dce3, 0.68, 'cockatiel', 'secondary');
  const primaryMat = createSatinPlumageMaterial(ctx, slatePrimaryTex, 0xb2b7c0, 0.65, 'cockatiel', 'primary');
  const crestPlumeMat = createSatinPlumageMaterial(ctx, crestPlumeTex, 0xfff0a3, 0.68, 'cockatiel', 'crest');
  const whiteMirrorMat = ctx.trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xfbf8f1,
      roughness: 0.66,
      metalness: 0.01,
      sheen: 0.98,
      sheenRoughness: 0.34,
      sheenColor: new THREE.Color(0xfff6ea),
      iridescence: 0.24,
      iridescenceIOR: 1.32,
      iridescenceThicknessMinimum: 160,
      iridescenceThicknessMaximum: 360,
    }),
  );

  const cereMat = ctx.trackMat(new THREE.MeshStandardMaterial({ color: 0x777376, roughness: 0.56 }));
  const greyBeakMat = ctx.trackMat(
    new THREE.MeshPhysicalMaterial({
      map: beakTex.map,
      normalMap: beakTex.normalMap,
      normalScale: new THREE.Vector2(0.42, 0.42),
      color: 0xffffff,
      roughness: 0.25,
      metalness: 0.08,
      clearcoat: 0.64,
      clearcoatRoughness: 0.18,
    }),
  );
  const nostrilMat = ctx.trackMat(new THREE.MeshStandardMaterial({ color: 0x262528, roughness: 0.82 }));
  const tongueMat = ctx.trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd9807c, roughness: 0.42, metalness: 0.02 }),
  );
  const eyelidMat = ctx.trackMat(new THREE.MeshStandardMaterial({ color: 0xf2db78, roughness: 0.76 }));
  const eyeRingMat = ctx.trackMat(new THREE.MeshStandardMaterial({ color: 0x86817a, roughness: 0.76 }));

  const restLegHeight = 0.05;
  const legSpacingX = 0.026;
  const { leftLeg, rightLeg } = addRealisticAvianLegs(
    ctx,
    group,
    'zygodactyl',
    legTex,
    bodyMat,
    0x333135,
    restLegHeight,
    legSpacingX,
  );

  const restBodyPos = new THREE.Vector3(0, 0.106, -0.004);
  const pelvisPivot = new THREE.Group();
  pelvisPivot.position.copy(restBodyPos);
  group.add(pelvisPivot);

  const bodyPivot = new THREE.Group();
  bodyPivot.rotation.order = 'YXZ';
  pelvisPivot.add(bodyPivot);

  const torsoGeo = createSculptedAvianTorsoGeometry(
    ctx,
    [
      [0.0, -0.094],
      [0.028, -0.08],
      [0.05, -0.04],
      [0.058, 0.008],
      [0.054, 0.055],
      [0.04, 0.088],
      [0.019, 0.106],
      [0.0, 0.112],
    ],
    0.9,
    1.03,
    0.18,
    0.012,
    0.013,
  );
  const torsoShell = createSleekRimDownMesh(ctx, torsoGeo, bodyTex, furCfg, 1.0, furUniforms, 6);
  bodyPivot.add(torsoShell);

  const neckPivot = new THREE.Group();
  neckPivot.rotation.order = 'YXZ';
  neckPivot.position.set(0, 0.078, 0.01);
  bodyPivot.add(neckPivot);

  const fluffGroup = new THREE.Group();
  neckPivot.add(fluffGroup);
  const neckMat = createSatinPlumageMaterial(ctx, headTex, 0xdce0e8, 0.7, 'cockatiel', 'body');
  const neckGeo = createSculptedAvianNeckGeometry(ctx, 0.0365, 0.88, 0.93, 0.94);
  const neckShell = createSleekRimDownMesh(ctx, neckGeo, headTex, furCfg, 0.4, furUniforms, 3);
  neckShell.position.set(0, 0.008, -0.001);
  fluffGroup.add(neckShell);

  const wingSpec = {
    span1: 0.046,
    span2: 0.045,
    chord: 0.059,
    foldPitchX: 0.44,
    foldTuckY: 0.24,
    foldDropZ: 1.48,
  };
  const leftWing = buildSculptedFlappingWing(
    ctx,
    -1,
    covertMat,
    secondaryMat,
    primaryMat,
    whiteMirrorMat,
    wingSpec,
  );
  leftWing.shoulder.position.set(-0.0502, 0.047, -0.002);
  leftWing.restShoulderPos.copy(leftWing.shoulder.position);
  bodyPivot.add(leftWing.shoulder);

  const rightWing = buildSculptedFlappingWing(
    ctx,
    1,
    covertMat,
    secondaryMat,
    primaryMat,
    whiteMirrorMat,
    wingSpec,
  );
  rightWing.shoulder.position.set(0.0502, 0.047, -0.002);
  rightWing.restShoulderPos.copy(rightWing.shoulder.position);
  bodyPivot.add(rightWing.shoulder);

  const tailRestRotX = -0.9;
  const { tailPivot, tailFeathers, tailBaseYaws } = buildSculptedFannedTail(
    ctx,
    primaryMat,
    covertMat,
    0.242,
    0.0175,
    0.095,
  );
  tailPivot.rotation.order = 'YXZ';
  tailPivot.position.set(0, -0.078, -0.044);
  tailPivot.rotation.x = tailRestRotX;
  bodyPivot.add(tailPivot);
  addSculptedScapularShoulderPlumes(ctx, bodyPivot, covertMat, bodyMat, 0.0482, 0.049, 0.0, 0.96);
  addSculptedRumpAndVentBridge(ctx, bodyPivot, covertMat, bodyMat, -0.072, -0.044, -0.56, 0.95);

  const headPivot = new THREE.Group();
  headPivot.rotation.order = 'YXZ';
  headPivot.position.set(0, 0.029, 0.006);
  neckPivot.add(headPivot);

  const eyeX = 0.0278;
  const eyeY = 0.0096;
  const eyeZ = 0.0224;
  const headGeo = createSculptedAvianHeadGeometry(ctx, 0.043, 0.93, 1.0, 1.06, eyeX, eyeY, eyeZ, 0.011);
  const headShell = createSleekRimDownMesh(ctx, headGeo, headTex, furCfg, 0.72, furUniforms, 5);
  headPivot.add(headShell);
  const cheekMuffs = addFacialLoreAndCheekMuffs(ctx, headPivot, headTex, 0xf4de72, -0.004, 0.024, 0.018, 0.92);
  const throatRuff = addVocalThroatRuff(ctx, headPivot, neckMat, -0.0195, 0.011, 0.84);

  // Gracefully arched 6-plume Cockatiel crest (golden base -> silvery-grey delicately recurved tips)
  const crestPivot = new THREE.Group();
  crestPivot.position.set(0, 0.035, 0.012);
  headPivot.add(crestPivot);

  const crestFeathers: THREE.Mesh[] = [];
  const crestBasePitches: number[] = [];
  const plumeSpecs = [
    { xOff: 0, zOff: 0.012, len: 0.102, w: 0.0088, pitch: 1.28, yaw: 0, arch: 0.24, tipCurl: -0.18 },
    { xOff: -0.0038, zOff: 0.007, len: 0.118, w: 0.0096, pitch: 1.12, yaw: 0.07, arch: 0.26, tipCurl: -0.2 },
    { xOff: 0.0038, zOff: 0.007, len: 0.114, w: 0.0096, pitch: 1.1, yaw: -0.07, arch: 0.26, tipCurl: -0.19 },
    { xOff: 0, zOff: 0.0, len: 0.104, w: 0.009, pitch: 0.94, yaw: 0, arch: 0.22, tipCurl: -0.16 },
    { xOff: -0.0046, zOff: -0.006, len: 0.086, w: 0.0084, pitch: 0.78, yaw: 0.1, arch: 0.18, tipCurl: -0.13 },
    { xOff: 0.0046, zOff: -0.006, len: 0.084, w: 0.0084, pitch: 0.76, yaw: -0.1, arch: 0.18, tipCurl: -0.13 },
  ];
  for (const pl of plumeSpecs) {
    const pGeo = createSculpted3DFeatherBladeGeometry(
      ctx,
      pl.len,
      pl.w,
      0.0026,
      pl.len * pl.arch,
      pl.len * pl.tipCurl,
      0.0008,
    );
    const plume = new THREE.Mesh(pGeo, crestPlumeMat);
    plume.position.set(pl.xOff, 0, pl.zOff);
    plume.rotation.order = 'YXZ';
    plume.rotation.x = pl.pitch;
    plume.rotation.y = pl.yaw;
    plume.castShadow = true;
    plume.receiveShadow = true;
    crestPivot.add(plume);
    crestFeathers.push(plume);
    crestBasePitches.push(pl.pitch);
  }

  const { upperBeakPivot, lowerJawPivot, tongueMesh } = addHookedParrotBeak(
    ctx,
    headPivot,
    greyBeakMat,
    cereMat,
    nostrilMat,
    tongueMat,
    0.041,
    -0.004,
    1.1,
  );

  const { leftEye, rightEye } = addRecessedAnatomicalEyes(
    ctx,
    headPivot,
    eyelidMat,
    eyeRingMat,
    '#2e221b',
    '#574033',
    0.66,
    eyeX,
    eyeY,
    eyeZ,
    0.0084,
    0.98,
  );

  return {
    group,
    pelvisPivot,
    bodyPivot,
    fluffGroup,
    neckPivot,
    headPivot,
    cheekMuffs,
    upperBeakPivot,
    lowerJawPivot,
    tongueMesh,
    throatRuff,
    crestPivot,
    crestFeathers,
    crestBasePitches,
    tailPivot,
    tailFeathers,
    tailBaseYaws,
    leftWing,
    rightWing,
    leftLeg,
    rightLeg,
    leftEye,
    rightEye,
    baseBodyScale: new THREE.Vector3(1, 1, 1),
    baseHeadRotY: 0,
    restBodyPos,
    restLegHeight,
    legSpacingX,
    tailRestRotX,
    furUniforms,
  };
}

export function buildAllRealisticWindowBirds(
  ctx: BirdPlumageFactoryContext,
): Record<WindowBirdSpeciesId, SculptedBirdParts> {
  return {
    robin: buildRealisticRobin(ctx),
    budgie: buildRealisticBudgie(ctx),
    cockatiel: buildRealisticCockatiel(ctx),
  };
}
