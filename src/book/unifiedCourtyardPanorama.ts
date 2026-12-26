import * as THREE from 'three';
import { BLOOD_MOON_SCENE_PALETTE } from './twilightMoonMath';
import {
  evaluateHarmonizedBackVistaPixel,
  rgbToHexCss,
  SHARED_EXTERIOR_PALETTE,
  type HarmonizedExteriorMood,
} from './windowHarmonyMath';
import { resolvePublicAssetUrl } from './assetUrl';
import { loadImageWithRecovery } from './imageLoader';
import {
  evaluateUnifiedBackWindowLandmark,
  evaluateUnifiedPanoramaDepth,
  evaluateUnifiedPanoramaPoint,
  evaluateUnifiedPanoramaVertical,
  UNIFIED_PANORAMA_LAYOUT,
} from './unifiedCourtyardPanoramaMath';
import {
  computeNapoleonWindowWorldPosition,
  cycleNapoleonReaction,
  evaluateNapoleonReactionPose,
  extractNapoleonCutoutRgba,
  NAPOLEON_HIT_PROXY_SIZE,
  NAPOLEON_SOURCE_CROP,
  NAPOLEON_WINDOW_PLACEMENT,
  resolveNapoleonWindowMoodStyle,
  type NapoleonReactionKind,
} from './windowNapoleonMath';

const BACK_VISTA_URL = new URL(
  '../assets/images/winter_courtyard_vista_1795998244381.jpg',
  import.meta.url,
).href;

const CORNER_BRIDGE_URL = new URL(
  '../assets/images/courtyard_corner_bridge_1796929819124.jpg',
  import.meta.url,
).href;

const RIGHT_VISTA_URL = new URL(
  '../assets/images/window_two_courtyard_hd_1796921860233.jpg',
  import.meta.url,
).href;

export interface UnifiedCourtyardPanoramaRig {
  group: THREE.Group;
  napoleonHitProxy: THREE.Mesh;
  setMood: (mood: HarmonizedExteriorMood) => void;
  setBloodMoon: (active: boolean) => void;
  setParallaxShift: (nx: number, ny: number, lockWorldForRightWindow?: boolean) => void;
  setNapoleonHovered: (hovered: boolean) => void;
  triggerNapoleonEasterEgg: () => { kind: NapoleonReactionKind; caption: string };
  update: (elapsedSec: number) => void;
  disposables: Array<{ dispose: () => void }>;
}

/**
 * Generates a soft glowing radial sprite texture for distant warm/magenta window blooms.
 */
function createSoftBloomTexture(innerHex: string, midHex: string): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, innerHex);
  grad.addColorStop(0.32, midHex);
  grad.addColorStop(0.68, 'rgba(0,0,0,0.08)');
  grad.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Loads the classroom Napoleon cardboard standee photo, removes the mint classroom wall
 * and top-left blackboard via border-seeded flood-fill, and renders a crisp apartment-window
 * cutout texture with subtle window-glass integration.
 */
function createNapoleonWindowCutoutTexture(
  anisotropy: number,
  onReady?: () => void,
): THREE.CanvasTexture {
  const outW = 288;
  const outH = 464;
  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, outW, outH);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;

  loadImageWithRecovery(resolvePublicAssetUrl('/assets/aistudio/image_cdc3d9bb.png'), (img) => {
    const nw = img.naturalWidth || img.width;
    const nh = img.naturalHeight || img.height;
    const sx = Math.round(nw * NAPOLEON_SOURCE_CROP.u0);
    const sy = Math.round(nh * NAPOLEON_SOURCE_CROP.v0);
    const sw = Math.max(1, Math.round(nw * (NAPOLEON_SOURCE_CROP.u1 - NAPOLEON_SOURCE_CROP.u0)));
    const sh = Math.max(1, Math.round(nh * (NAPOLEON_SOURCE_CROP.v1 - NAPOLEON_SOURCE_CROP.v0)));

    ctx.clearRect(0, 0, outW, outH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);

    const imgData = ctx.getImageData(0, 0, outW, outH);
    const matted = extractNapoleonCutoutRgba(imgData.data, outW, outH);
    imgData.data.set(matted);
    ctx.putImageData(imgData, 0, 0);

    // Subtle oblique window glass sheen over the opaque cutout silhouette
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    const glassSheen = ctx.createLinearGradient(0, 0, outW, outH * 0.85);
    glassSheen.addColorStop(0.0, 'rgba(255, 240, 212, 0.14)');
    glassSheen.addColorStop(0.42, 'rgba(255, 232, 192, 0.03)');
    glassSheen.addColorStop(0.68, 'rgba(180, 208, 245, 0.09)');
    glassSheen.addColorStop(1.0, 'rgba(120, 150, 190, 0.04)');
    ctx.fillStyle = glassSheen;
    ctx.fillRect(0, 0, outW, outH);
    ctx.restore();

    texture.needsUpdate = true;
    onReady?.();
  });

  return texture;
}

/**
 * Generates a smooth 512×128 linear `DataTexture` storing the unified 180° semantic
 * depth field in its R channel for distortion-free volumetric winter haze, edge-aware
 * micro-sharpening, and strictly open-sky-only drift.
 */
function createUnifiedDepthTexture(): THREE.DataTexture {
  const width = 512;
  const height = 128;
  const raw = new Float32Array(width * height);

  for (let y = 0; y < height; y++) {
    const vTop = 1 - y / (height - 1);
    const rowOff = y * width;
    for (let x = 0; x < width; x++) {
      const u = x / (width - 1);
      raw[rowOff + x] = evaluateUnifiedPanoramaDepth(u, vTop);
    }
  }

  // Two-pass separable 5-tap Gaussian blur for silky atmospheric depth transitions
  const tmp = new Float32Array(width * height);
  const smooth = new Float32Array(width * height);
  const weights = [0.12, 0.22, 0.32, 0.22, 0.12];

  for (let y = 0; y < height; y++) {
    const rowOff = y * width;
    for (let x = 0; x < width; x++) {
      let acc = 0;
      for (let k = -2; k <= 2; k++) {
        const sx = Math.max(0, Math.min(width - 1, x + k));
        acc += raw[rowOff + sx] * weights[k + 2];
      }
      tmp[rowOff + x] = acc;
    }
  }

  for (let y = 0; y < height; y++) {
    const rowOff = y * width;
    for (let x = 0; x < width; x++) {
      let acc = 0;
      for (let k = -2; k <= 2; k++) {
        const sy = Math.max(0, Math.min(height - 1, y + k));
        acc += tmp[sy * width + x] * weights[k + 2];
      }
      smooth[rowOff + x] = acc;
    }
  }

  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const byte = Math.max(0, Math.min(255, Math.round(smooth[i] * 255)));
    const o = i * 4;
    data[o] = byte;
    data[o + 1] = byte;
    data[o + 2] = byte;
    data[o + 3] = 255;
  }

  const tex = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds the single C¹-continuous rounded-L 3D panoramic cyclorama `BufferGeometry`
 * wrapping smoothly from Window 1 (-Z) around the exterior corner (+X, -Z) through Window 2 (+X).
 */
function createUnifiedCycloramaGeometry(
  segU: number = 144,
  segV: number = 8,
): THREE.BufferGeometry {
  const cols = segU + 1;
  const rows = segV + 1;
  const vertCount = cols * rows;

  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);

  for (let iy = 0; iy < rows; iy++) {
    const v = iy / segV; // 0 bottom .. 1 top
    for (let ix = 0; ix < cols; ix++) {
      const u = ix / segU; // 0 left (Window 1 far left) .. 1 right (Window 2 far right)
      const pt = evaluateUnifiedPanoramaPoint(u);
      const vert = evaluateUnifiedPanoramaVertical(u);
      const y = vert.centerY + (v - 0.5) * vert.heightY;
      const idx = iy * cols + ix;

      positions[idx * 3] = pt.x;
      positions[idx * 3 + 1] = y;
      positions[idx * 3 + 2] = pt.z;

      normals[idx * 3] = pt.nx;
      normals[idx * 3 + 1] = 0;
      normals[idx * 3 + 2] = pt.nz;

      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = v;
    }
  }

  const indices: number[] = [];
  for (let iy = 0; iy < segV; iy++) {
    for (let ix = 0; ix < segU; ix++) {
      const a = iy * cols + ix;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      // Front-facing inward toward the room interior (+Z on back wall, -X on right wall)
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

const UNIFIED_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const UNIFIED_FRAGMENT_SHADER_GPU = /* glsl */ `
  uniform sampler2D uColorMap;
  uniform sampler2D uDepthMap;
  uniform vec2 uTexelSize;
  uniform vec2 uParallaxShift;
  uniform float uSkyDriftScale;
  uniform float uSharpenStrength;
  uniform float uClarityBoost;
  uniform vec3 uTintColor;
  uniform vec3 uDepthHazeColor;
  uniform float uDepthHazeStrength;
  uniform float uTime;

  varying vec2 vUv;

  void main() {
    float depth = texture2D(uDepthMap, vUv).r;

    // Subtle drift strictly in open sky far above roofs (depth < 0.16); buildings stay 100% RIGID!
    float skyOnlyMask = smoothstep(0.16, 0.06, depth);
    float edgeDamp =
      smoothstep(0.0, 0.05, vUv.x) *
      smoothstep(0.0, 0.05, 1.0 - vUv.x) *
      smoothstep(0.0, 0.08, vUv.y) *
      smoothstep(0.0, 0.08, 1.0 - vUv.y);
    vec2 uv = clamp(
      vUv - vec2(uParallaxShift.x, uParallaxShift.y * 0.55) * (uSkyDriftScale * skyOnlyMask * edgeDamp),
      vec2(0.001),
      vec2(0.999)
    );

    vec4 centerSample = texture2D(uColorMap, uv);
    float alpha = centerSample.a;
    if (alpha < 0.004) discard;

    vec3 col = centerSample.rgb;

    // 5-tap Laplacian optical micro-sharpening weighted toward architectural & snow detail
    if (uSharpenStrength > 0.001) {
      vec3 cN = texture2D(uColorMap, clamp(uv + vec2(0.0, uTexelSize.y), vec2(0.001), vec2(0.999))).rgb;
      vec3 cS = texture2D(uColorMap, clamp(uv - vec2(0.0, uTexelSize.y), vec2(0.001), vec2(0.999))).rgb;
      vec3 cE = texture2D(uColorMap, clamp(uv + vec2(uTexelSize.x, 0.0), vec2(0.001), vec2(0.999))).rgb;
      vec3 cW = texture2D(uColorMap, clamp(uv - vec2(uTexelSize.x, 0.0), vec2(0.001), vec2(0.999))).rgb;
      vec3 blur = (cN + cS + cE + cW) * 0.25;
      float detailWeight = mix(0.25, 1.0, smoothstep(0.14, 0.50, depth));
      vec3 detail = clamp(col - blur, vec3(-0.14), vec3(0.14));
      col = max(vec3(0.0), col + detail * (uSharpenStrength * detailWeight));
    }

    // Gentle local micro-contrast & snow highlight crispness
    if (uClarityBoost > 0.001) {
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      vec3 contrastCol = (col - 0.36) * (1.0 + uClarityBoost * 0.45) + 0.36;
      col = max(vec3(0.0), mix(col, contrastCol, 0.68));
      col *= 1.0 + smoothstep(0.45, 0.90, lum) * uClarityBoost * 0.14;
    }

    // Unified volumetric winter atmospheric perspective across the entire 180° horizon
    float farness = clamp(1.0 - depth, 0.0, 1.0);
    col = mix(col, uDepthHazeColor, pow(farness, 1.65) * uDepthHazeStrength);

    // Delicate living shimmer on glowing evening apartment windows & receding streetlamps
    float warmness = max(0.0, (col.r - col.b) * 1.65 - 0.12) * smoothstep(0.22, 0.72, col.r);
    col += vec3(1.0, 0.76, 0.42) * (warmness * uClarityBoost * 0.22);
    col *= 1.0 + sin(uTime * 2.1 + uv.x * 38.0 + uv.y * 11.0) * 0.032 * warmness;
    col *= uTintColor;

    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const UNIFIED_FRAGMENT_SHADER_SW = /* glsl */ `
  uniform sampler2D uColorMap;
  uniform sampler2D uDepthMap;
  uniform vec2 uParallaxShift;
  uniform float uSkyDriftScale;
  uniform float uClarityBoost;
  uniform vec3 uTintColor;
  uniform vec3 uDepthHazeColor;
  uniform float uDepthHazeStrength;
  uniform float uTime;

  varying vec2 vUv;

  void main() {
    float depth = texture2D(uDepthMap, vUv).r;
    float skyOnlyMask = smoothstep(0.16, 0.06, depth);
    float edgeDamp =
      smoothstep(0.0, 0.05, vUv.x) *
      smoothstep(0.0, 0.05, 1.0 - vUv.x) *
      smoothstep(0.0, 0.08, vUv.y) *
      smoothstep(0.0, 0.08, 1.0 - vUv.y);
    vec2 uv = clamp(
      vUv - vec2(uParallaxShift.x, uParallaxShift.y * 0.55) * (uSkyDriftScale * skyOnlyMask * edgeDamp),
      vec2(0.001),
      vec2(0.999)
    );

    vec4 centerSample = texture2D(uColorMap, uv);
    float alpha = centerSample.a;
    if (alpha < 0.004) discard;

    vec3 col = centerSample.rgb;
    if (uClarityBoost > 0.001) {
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      vec3 contrastCol = (col - 0.36) * (1.0 + uClarityBoost * 0.45) + 0.36;
      col = max(vec3(0.0), mix(col, contrastCol, 0.68));
      col *= 1.0 + smoothstep(0.45, 0.90, lum) * uClarityBoost * 0.14;
    }

    float farness = clamp(1.0 - depth, 0.0, 1.0);
    col = mix(col, uDepthHazeColor, pow(farness, 1.65) * uDepthHazeStrength);

    float warmness = max(0.0, (col.r - col.b) * 1.65 - 0.12) * smoothstep(0.22, 0.72, col.r);
    col += vec3(1.0, 0.76, 0.42) * (warmness * uClarityBoost * 0.22);
    col *= 1.0 + sin(uTime * 2.1 + uv.x * 38.0 + uv.y * 11.0) * 0.032 * warmness;
    col *= uTintColor;

    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/**
 * Draws a feathered horizontal strip of a source image onto a target 2D context by
 * masking the source strip with smooth cosine-feathered left and/or right edges.
 */
function drawFeatheredPanel(
  dstCtx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  srcX: number,
  srcY: number,
  srcW: number,
  srcH: number,
  dstX: number,
  dstY: number,
  dstW: number,
  dstH: number,
  leftFeatherPx: number,
  rightFeatherPx: number,
): void {
  const scratch = document.createElement('canvas');
  scratch.width = Math.max(1, Math.round(dstW));
  scratch.height = Math.max(1, Math.round(dstH));
  const sctx = scratch.getContext('2d')!;
  sctx.imageSmoothingEnabled = true;
  sctx.imageSmoothingQuality = 'high';
  sctx.drawImage(img, srcX, srcY, srcW, srcH, 0, 0, scratch.width, scratch.height);

  if (leftFeatherPx > 0 || rightFeatherPx > 0) {
    sctx.globalCompositeOperation = 'destination-in';
    const mask = sctx.createLinearGradient(0, 0, scratch.width, 0);
    const lFrac = Math.min(0.45, Math.max(0, leftFeatherPx / scratch.width));
    const rFrac = Math.min(0.45, Math.max(0, rightFeatherPx / scratch.width));

    if (lFrac > 0.001) {
      mask.addColorStop(0.0, 'rgba(0,0,0,0)');
      mask.addColorStop(lFrac * 0.35, 'rgba(0,0,0,0.28)');
      mask.addColorStop(lFrac * 0.70, 'rgba(0,0,0,0.76)');
      mask.addColorStop(lFrac, 'rgba(0,0,0,1)');
    } else {
      mask.addColorStop(0.0, 'rgba(0,0,0,1)');
    }

    if (rFrac > 0.001) {
      mask.addColorStop(1.0 - rFrac, 'rgba(0,0,0,1)');
      mask.addColorStop(1.0 - rFrac * 0.70, 'rgba(0,0,0,0.76)');
      mask.addColorStop(1.0 - rFrac * 0.35, 'rgba(0,0,0,0.28)');
      mask.addColorStop(1.0, 'rgba(0,0,0,0)');
    } else {
      mask.addColorStop(1.0, 'rgba(0,0,0,1)');
    }

    sctx.fillStyle = mask;
    sctx.fillRect(0, 0, scratch.width, scratch.height);
    sctx.globalCompositeOperation = 'source-over';
  }

  dstCtx.drawImage(scratch, dstX, dstY, dstW, dstH);
}

/**
 * Composites Window 1, the Nano Banana 3 Corner Bridge, and Window 2 into ONE single
 * seamlessly stitched, color-harmonized, feather-masked 180° winter courtyard panorama texture.
 */
function createUnifiedPanoramaTextureProcessor(
  anisotropy: number,
  onReady?: () => void,
  isSoftwareGl: boolean = false,
): {
  texture: THREE.CanvasTexture;
  width: number;
  height: number;
  setMood: (mood: HarmonizedExteriorMood) => void;
} {
  const L = UNIFIED_PANORAMA_LAYOUT;
  const width = isSoftwareGl ? L.widthSw : L.widthGpu;
  const height = isSoftwareGl ? L.heightSw : L.heightGpu;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Smooth cobalt twilight fallback while the 3 HD images stream in
  const paintFallback = (mood: HarmonizedExteriorMood) => {
    const pal = SHARED_EXTERIOR_PALETTE[mood];
    ctx.clearRect(0, 0, width, height);
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0.0, rgbToHexCss(pal.upper));
    sky.addColorStop(0.45, rgbToHexCss(pal.mid));
    sky.addColorStop(0.72, rgbToHexCss(pal.horizon));
    sky.addColorStop(1.0, rgbToHexCss(pal.lower));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);
  };
  paintFallback('lamp');

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;

  let activeMood: HarmonizedExteriorMood = 'lamp';
  const loaded: {
    back: HTMLImageElement | null;
    bridge: HTMLImageElement | null;
    right: HTMLImageElement | null;
  } = { back: null, bridge: null, right: null };

  // Base harmonized 'lamp' composite canvas (reused cleanly for lazy mood grading)
  let baseMasterCanvas: HTMLCanvasElement | null = null;
  const moodCanvasCache: Partial<Record<HarmonizedExteriorMood, HTMLCanvasElement>> = {};

  const applyPerimeterFeathers = (targetCtx: CanvasRenderingContext2D, w: number, h: number) => {
    targetCtx.save();
    targetCtx.globalCompositeOperation = 'destination-in';

    // Top sky & bottom ground alpha feather into 360° sky dome and 3D snowy courtyard floor
    const vMask = targetCtx.createLinearGradient(0, 0, 0, h);
    vMask.addColorStop(0.0, 'rgba(0,0,0,0)');
    vMask.addColorStop(0.075, 'rgba(0,0,0,0.65)');
    vMask.addColorStop(0.16, 'rgba(0,0,0,1)');
    vMask.addColorStop(0.84, 'rgba(0,0,0,1)');
    vMask.addColorStop(0.945, 'rgba(0,0,0,0.45)');
    vMask.addColorStop(1.0, 'rgba(0,0,0,0)');
    targetCtx.fillStyle = vMask;
    targetCtx.fillRect(0, 0, w, h);

    // Subtle outer left/right edge feather far beyond window sightlines
    const hMask = targetCtx.createLinearGradient(0, 0, w, 0);
    hMask.addColorStop(0.0, 'rgba(0,0,0,0)');
    hMask.addColorStop(0.028, 'rgba(0,0,0,1)');
    hMask.addColorStop(0.972, 'rgba(0,0,0,1)');
    hMask.addColorStop(1.0, 'rgba(0,0,0,0)');
    targetCtx.fillStyle = hMask;
    targetCtx.fillRect(0, 0, w, h);

    targetCtx.restore();
  };

  /**
   * Stitches the 3 HD panels into ONE harmonious, unified blue-hour winter panorama:
   * - Harmonizes Window 1's deeper navy sky & warm snow gently toward the unified cobalt palette
   *   shared by the corner bridge & Window 2.
   * - Uses wide cosine alpha feathers across the brick building corner & wooden shed so zero seam exists.
   */
  const buildUnifiedMaster = (): HTMLCanvasElement => {
    const master = document.createElement('canvas');
    master.width = width;
    master.height = height;
    const mctx = master.getContext('2d')!;
    mctx.imageSmoothingEnabled = true;
    mctx.imageSmoothingQuality = 'high';

    const panelW = width * L.panelSpanU; // 1600 (GPU) / 800 (SW)

    // 1. Base sky backdrop across full panorama width so any transparent micro-gap is pure twilight sky
    const pal = SHARED_EXTERIOR_PALETTE.lamp;
    const bgSky = mctx.createLinearGradient(0, 0, 0, height);
    bgSky.addColorStop(0.0, rgbToHexCss(pal.upper));
    bgSky.addColorStop(0.45, rgbToHexCss(pal.mid));
    bgSky.addColorStop(0.70, rgbToHexCss(pal.horizon));
    bgSky.addColorStop(1.0, rgbToHexCss(pal.lower));
    mctx.fillStyle = bgSky;
    mctx.fillRect(0, 0, width, height);

    // 2. Panel 1 — Window 1 (3-story brick apartment house + tall snowy spruce)
    if (loaded.back) {
      mctx.drawImage(loaded.back, 0, 0, panelW, height);

      // Harmonize Window 1's slightly darker navy sky & warmer ground gently into the shared cobalt blue-hour
      mctx.save();
      const skyLift = mctx.createLinearGradient(0, 0, 0, height * 0.42);
      skyLift.addColorStop(0.0, 'rgba(18, 92, 188, 0.24)');
      skyLift.addColorStop(0.65, 'rgba(22, 86, 174, 0.14)');
      skyLift.addColorStop(1.0, 'rgba(22, 86, 174, 0.0)');
      mctx.globalCompositeOperation = 'screen';
      mctx.fillStyle = skyLift;
      mctx.fillRect(0, 0, panelW, height * 0.44);

      // Cool luminous snow harmony along Window 1's foreground snowbank (matches Bridge & Window 2 snow)
      const snowHarmony = mctx.createLinearGradient(0, height * 0.68, 0, height);
      snowHarmony.addColorStop(0.0, 'rgba(128, 172, 232, 0.0)');
      snowHarmony.addColorStop(0.45, 'rgba(128, 172, 232, 0.14)');
      snowHarmony.addColorStop(1.0, 'rgba(136, 178, 236, 0.20)');
      mctx.globalCompositeOperation = 'source-atop';
      mctx.fillStyle = snowHarmony;
      mctx.fillRect(0, height * 0.68, panelW, height * 0.32);
      mctx.restore();
    }

    // 3. Panel 3 — Window 2 (5-story white Soviet panel building, glowing windows & curving snow tire ruts)
    //    Drawn before Bridge's feathered blend so Bridge seamlessly crossfades onto both sides!
    const rightX = width * L.rightStartU;
    if (loaded.right) {
      drawFeatheredPanel(
        mctx,
        loaded.right,
        0,
        0,
        loaded.right.naturalWidth || loaded.right.width,
        loaded.right.naturalHeight || loaded.right.height,
        rightX,
        0,
        panelW,
        height,
        width * (L.blendRightEndU - L.blendRightStartU) * 0.55,
        0,
      );
    }

    // 4. Panel 2 — Seamless Corner Bridge (brick house corner end -> glowing vintage streetlamp -> wooden shed)
    //    Cropped to [0 .. 86.25%] so it merges cleanly over the brick facade on the left and the wooden shed on the right!
    if (loaded.bridge) {
      const bw = loaded.bridge.naturalWidth || loaded.bridge.width;
      const bh = loaded.bridge.naturalHeight || loaded.bridge.height;
      const bridgeDstX = width * L.bridgeStartU;
      const bridgeDstW = width * (L.bridgeEndU - L.bridgeStartU);
      const leftFeather = width * (L.blendBackEndU - L.blendBackStartU);
      const rightFeather = width * (L.blendRightEndU - L.blendRightStartU);

      drawFeatheredPanel(
        mctx,
        loaded.bridge,
        0,
        0,
        bw * L.bridgeSourceMaxU,
        bh,
        bridgeDstX,
        height * 0.015, // Align brick building roofline & ground elevation seamlessly
        bridgeDstW,
        height * 0.985,
        leftFeather,
        rightFeather,
      );
    }

    // 5. Subtle continuous upper-sky atmosphere unification across the entire 180° horizon
    //    so sky tone & winter twilight gradient read as ONE single cohesive winter evening sky!
    mctx.save();
    const unifiedSkyWash = mctx.createLinearGradient(0, 0, 0, height * 0.34);
    unifiedSkyWash.addColorStop(0.0, 'rgba(14, 62, 136, 0.16)');
    unifiedSkyWash.addColorStop(0.55, 'rgba(24, 74, 148, 0.08)');
    unifiedSkyWash.addColorStop(1.0, 'rgba(24, 74, 148, 0.0)');
    mctx.fillStyle = unifiedSkyWash;
    mctx.fillRect(0, 0, width, height * 0.34);
    mctx.restore();

    return master;
  };

  const renderMood = (mood: HarmonizedExteriorMood) => {
    activeMood = mood;
    if (!loaded.back && !loaded.bridge && !loaded.right) {
      paintFallback(mood);
      texture.needsUpdate = true;
      return;
    }

    if (!baseMasterCanvas) {
      baseMasterCanvas = buildUnifiedMaster();
    }

    if (mood === 'lamp') {
      // Zero-loop native GPU Canvas2D blit for crisp instant startup!
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(baseMasterCanvas, 0, 0, width, height);
      applyPerimeterFeathers(ctx, width, height);
      texture.needsUpdate = true;
      return;
    }

    // Lazy-cached unified mood grading for 'daylight' and 'twilight' across the full 180° panorama
    let cached = moodCanvasCache[mood];
    if (!cached) {
      const gradeW = Math.min(width, 2048);
      const gradeH = Math.round((gradeW / width) * height);
      cached = document.createElement('canvas');
      cached.width = gradeW;
      cached.height = gradeH;
      const gctx = cached.getContext('2d')!;
      gctx.drawImage(baseMasterCanvas, 0, 0, gradeW, gradeH);
      const imgData = gctx.getImageData(0, 0, gradeW, gradeH);
      const d = imgData.data;

      for (let y = 0; y < gradeH; y++) {
        const vFull = y / (gradeH - 1);
        const rowOff = y * gradeW;
        for (let x = 0; x < gradeW; x++) {
          const u = x / (gradeW - 1);
          const idx = (rowOff + x) * 4;
          const [r, g, b] = evaluateHarmonizedBackVistaPixel(
            d[idx],
            d[idx + 1],
            d[idx + 2],
            u,
            vFull,
            mood,
          );
          d[idx] = r;
          d[idx + 1] = g;
          d[idx + 2] = b;
        }
      }
      gctx.putImageData(imgData, 0, 0);
      moodCanvasCache[mood] = cached;
    }

    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(cached, 0, 0, width, height);
    applyPerimeterFeathers(ctx, width, height);
    texture.needsUpdate = true;
  };

  const loadPanel = (url: string, slot: 'back' | 'bridge' | 'right') => {
    loadImageWithRecovery(url, (img) => {
      loaded[slot] = img;
      baseMasterCanvas = null;
      delete moodCanvasCache.daylight;
      delete moodCanvasCache.twilight;
      renderMood(activeMood);
      onReady?.();
    });
  };

  loadPanel(BACK_VISTA_URL, 'back');
  loadPanel(CORNER_BRIDGE_URL, 'bridge');
  loadPanel(RIGHT_VISTA_URL, 'right');

  return {
    texture,
    width,
    height,
    setMood: (mood: HarmonizedExteriorMood) => {
      if (mood === activeMood && baseMasterCanvas) return;
      renderMood(mood);
    },
  };
}

/**
 * Assembles ONE single unified, seamlessly stitched 180° Russian winter courtyard cyclorama
 * wrapping continuously from Window 1 (-Z) around the exterior corner (+X, -Z) through Window 2 (+X).
 * Guarantees 100% harmonized sky, snow, lighting, and architecturally rigid buildings with zero seams.
 */
export function createUnifiedCourtyardPanorama(
  anisotropy: number,
  onReady?: () => void,
  isSoftwareGl: boolean = false,
  options?: { useCompactResolution?: boolean; useLightShader?: boolean },
): UnifiedCourtyardPanoramaRig {
  const useCompact = options?.useCompactResolution ?? isSoftwareGl;
  const useLightShader = options?.useLightShader ?? isSoftwareGl;
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const processor = createUnifiedPanoramaTextureProcessor(anisotropy, onReady, useCompact);
  disposables.push(processor.texture);

  const depthTexture = createUnifiedDepthTexture();
  disposables.push(depthTexture);

  const tintColor = new THREE.Color(0xffffff);
  const depthHazeColor = new THREE.Color(SHARED_EXTERIOR_PALETTE.lamp.mistHex);

  const uniforms = {
    uColorMap: { value: processor.texture },
    uDepthMap: { value: depthTexture },
    uTexelSize: { value: new THREE.Vector2(1 / processor.width, 1 / processor.height) },
    uParallaxShift: { value: new THREE.Vector2(0, 0) },
    uSkyDriftScale: { value: 0.0045 },
    uSharpenStrength: { value: 0.30 },
    uClarityBoost: { value: 0.12 },
    uTintColor: { value: tintColor },
    uDepthHazeColor: { value: depthHazeColor },
    uDepthHazeStrength: { value: 0.12 },
    uTime: { value: 0 },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: UNIFIED_VERTEX_SHADER,
    fragmentShader: useLightShader ? UNIFIED_FRAGMENT_SHADER_SW : UNIFIED_FRAGMENT_SHADER_GPU,
    transparent: true,
    depthWrite: false,
    fog: false,
    toneMapped: true,
  });
  disposables.push(material);

  const geo = createUnifiedCycloramaGeometry(useCompact ? 96 : 144, 8);
  disposables.push(geo);

  const mesh = new THREE.Mesh(geo, material);
  mesh.renderOrder = 0;
  group.add(mesh);

  // Volumetric additive twilight glow halos locked 1:1 onto Window 1's iconic glowing windows
  const warmBloomTex = createSoftBloomTexture('rgba(255, 226, 155, 0.90)', 'rgba(255, 178, 78, 0.32)');
  const magentaBloomTex = createSoftBloomTexture('rgba(255, 118, 240, 0.90)', 'rgba(224, 52, 212, 0.34)');
  disposables.push(warmBloomTex, magentaBloomTex);

  const warmWindowHaloMat = new THREE.SpriteMaterial({
    map: warmBloomTex,
    transparent: true,
    opacity: 0.40,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const magentaHaloMat = new THREE.SpriteMaterial({
    map: magentaBloomTex,
    transparent: true,
    opacity: 0.54,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  disposables.push(warmWindowHaloMat, magentaHaloMat);

  const windowBlooms: THREE.Sprite[] = [];
  const addBackBloom = (uBack: number, vTop: number, scale: number, mat: THREE.SpriteMaterial) => {
    const pos = evaluateUnifiedBackWindowLandmark(uBack, vTop, 0.35);
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(pos.x, pos.y, pos.z);
    sprite.scale.set(scale, scale, 1);
    sprite.renderOrder = 1;
    group.add(sprite);
    windowBlooms.push(sprite);
  };
  addBackBloom(0.48, 0.44, 1.42, warmWindowHaloMat);
  addBackBloom(0.48, 0.54, 1.22, warmWindowHaloMat);
  addBackBloom(0.715, 0.45, 1.32, magentaHaloMat);
  addBackBloom(0.81, 0.45, 1.32, warmWindowHaloMat);

  // Easter-egg cardboard Napoleon cutout standing inside the bright 3rd-floor front apartment window
  const napoleonTex = createNapoleonWindowCutoutTexture(anisotropy, onReady);
  const napoleonGeo = new THREE.PlaneGeometry(
    NAPOLEON_WINDOW_PLACEMENT.worldWidth,
    NAPOLEON_WINDOW_PLACEMENT.worldHeight,
  );
  const napoleonMat = new THREE.MeshBasicMaterial({
    map: napoleonTex,
    color: 0xffe4bc,
    transparent: true,
    opacity: 0.94,
    side: THREE.DoubleSide,
    depthWrite: false,
    fog: false,
    toneMapped: true,
  });
  const napoleonPos = computeNapoleonWindowWorldPosition();
  const napoleonMesh = new THREE.Mesh(napoleonGeo, napoleonMat);
  napoleonMesh.position.set(napoleonPos.x, napoleonPos.y, napoleonPos.z);
  napoleonMesh.renderOrder = 0.5;
  group.add(napoleonMesh);

  const napoleonHitGeo = new THREE.PlaneGeometry(
    NAPOLEON_HIT_PROXY_SIZE.width,
    NAPOLEON_HIT_PROXY_SIZE.height,
  );
  const napoleonHitMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    colorWrite: false,
  });
  const napoleonHitProxy = new THREE.Mesh(napoleonHitGeo, napoleonHitMat);
  napoleonHitProxy.name = 'NapoleonWindowHitProxy';
  napoleonHitProxy.position.set(napoleonPos.x, napoleonPos.y, napoleonPos.z + 0.12);
  group.add(napoleonHitProxy);
  disposables.push(napoleonTex, napoleonGeo, napoleonMat, napoleonHitGeo, napoleonHitMat);

  let currentMood: HarmonizedExteriorMood = 'lamp';
  let bloodMoonActive = false;
  let napoleonHovered = false;
  let napoleonClickCount = 0;
  let napoleonReactionKind: NapoleonReactionKind | null = null;
  let napoleonReactionStartSec = -10;
  let napoleonReactionDuration = 0;
  let lastElapsedSec = 0;

  const applyMoodVisuals = () => {
    const pal = SHARED_EXTERIOR_PALETTE[currentMood];
    processor.setMood(currentMood);

    const napStyle = resolveNapoleonWindowMoodStyle(currentMood, bloodMoonActive);
    napoleonMat.color.setHex(napStyle.tintHex);
    napoleonMat.opacity = napStyle.opacity;

    if (bloodMoonActive) {
      uniforms.uTintColor.value.setHex(BLOOD_MOON_SCENE_PALETTE.vistaTint);
      uniforms.uDepthHazeColor.value.setHex(BLOOD_MOON_SCENE_PALETTE.mistTint);
      uniforms.uDepthHazeStrength.value = 0.22;
      warmWindowHaloMat.color.setHex(BLOOD_MOON_SCENE_PALETTE.windowBloomTint);
      warmWindowHaloMat.opacity = 0.54;
      magentaHaloMat.color.setHex(BLOOD_MOON_SCENE_PALETTE.windowBloomTint);
      magentaHaloMat.opacity = 0.64;
    } else if (currentMood === 'daylight') {
      uniforms.uTintColor.value.setHex(0xffffff);
      uniforms.uDepthHazeColor.value.setHex(pal.mistHex);
      uniforms.uDepthHazeStrength.value = 0.11;
      warmWindowHaloMat.color.setHex(0xffffff);
      warmWindowHaloMat.opacity = 0.04;
      magentaHaloMat.color.setHex(0xffffff);
      magentaHaloMat.opacity = 0.08;
    } else if (currentMood === 'twilight') {
      uniforms.uTintColor.value.setHex(0xffffff);
      uniforms.uDepthHazeColor.value.setHex(pal.mistHex);
      uniforms.uDepthHazeStrength.value = 0.15;
      warmWindowHaloMat.color.setHex(0xffffff);
      warmWindowHaloMat.opacity = 0.46;
      magentaHaloMat.color.setHex(0xffffff);
      magentaHaloMat.opacity = 0.60;
    } else {
      uniforms.uTintColor.value.setHex(0xffffff);
      uniforms.uDepthHazeColor.value.setHex(pal.mistHex);
      uniforms.uDepthHazeStrength.value = 0.12;
      warmWindowHaloMat.color.setHex(0xffffff);
      warmWindowHaloMat.opacity = 0.40;
      magentaHaloMat.color.setHex(0xffffff);
      magentaHaloMat.opacity = 0.54;
    }
  };

  // Exterior buildings stay 100% locked in world space — never slide with mouse movement
  const setParallaxShift = (
    _nx: number,
    _ny: number,
    _lockWorldForRightWindow: boolean = false,
  ) => {
    uniforms.uParallaxShift.value.set(0, 0);
    group.position.set(0, 0, 0);
  };

  const update = (elapsedSec: number) => {
    lastElapsedSec = elapsedSec;
    uniforms.uTime.value = elapsedSec;
    if (windowBlooms.length >= 3) {
      const shimmer = 1 + Math.sin(elapsedSec * 1.9) * 0.04;
      windowBlooms[2].scale.set(1.32 * shimmer, 1.32 * shimmer, 1);
    }

    const pose = evaluateNapoleonReactionPose(
      napoleonReactionKind,
      elapsedSec - napoleonReactionStartSec,
      napoleonReactionDuration,
      napoleonHovered,
    );
    napoleonMesh.position.set(napoleonPos.x, napoleonPos.y + pose.offsetY, napoleonPos.z);
    napoleonMesh.rotation.set(0, pose.rotY, pose.rotZ);
    napoleonMesh.scale.set(pose.scaleX, pose.scaleY, 1);

    if (windowBlooms.length > 0) {
      const bloomScale = Math.max(0.85, 1.42 * (1 + pose.windowGlowBoost * 0.45));
      windowBlooms[0].scale.set(bloomScale, bloomScale, 1);
    }
  };

  const triggerNapoleonEasterEgg = (): { kind: NapoleonReactionKind; caption: string } => {
    const meta = cycleNapoleonReaction(napoleonClickCount++);
    napoleonReactionKind = meta.kind;
    napoleonReactionStartSec = lastElapsedSec;
    napoleonReactionDuration = meta.durationSec;
    return { kind: meta.kind, caption: meta.caption };
  };

  return {
    group,
    napoleonHitProxy,
    setMood: (mood: HarmonizedExteriorMood) => {
      currentMood = mood;
      applyMoodVisuals();
    },
    setBloodMoon: (active: boolean) => {
      if (bloodMoonActive === active) return;
      bloodMoonActive = active;
      applyMoodVisuals();
    },
    setParallaxShift,
    setNapoleonHovered: (hovered: boolean) => {
      napoleonHovered = hovered;
    },
    triggerNapoleonEasterEgg,
    update,
    disposables,
  };
}
