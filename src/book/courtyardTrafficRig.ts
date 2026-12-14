import * as THREE from 'three';
import {
  COURTYARD_CAR_PAINTS,
  COURTYARD_CAR_STYLES,
  COURTYARD_ROAD_CONFIG,
  COURTYARD_ROAD_TOTAL_LENGTH,
  createCourtyardTrafficState,
  evaluateCarWorldPose,
  resolveTrafficLightingProfile,
  sampleCourtyardRoad,
  stepCourtyardTrafficState,
  type CourtyardCarStyleId,
  type CourtyardCarStyleSpec,
  type CourtyardRoadZone,
  type CourtyardTrafficMood,
  type CourtyardTrafficSchedulerState,
} from './courtyardTrafficMath';

export interface CourtyardTrafficSnapshot {
  activeCount: number;
  backWindowCount: number;
  rightWindowCount: number;
  cornerCount: number;
  totalSpawned: number;
  leadCarId: number;
  leadCarZone: CourtyardRoadZone | 'none';
}

export interface CourtyardTrafficRig {
  group: THREE.Group;
  update: (dt: number, elapsedSec: number) => void;
  setMood: (mood: CourtyardTrafficMood) => void;
  setBloodMoon: (active: boolean) => void;
  getSnapshot: () => CourtyardTrafficSnapshot;
  /** Deterministic debug helper to advance simulation quickly during automated verification */
  advanceBySeconds: (seconds: number) => void;
  disposables: Array<{ dispose: () => void }>;
}

const _tmpColor = new THREE.Color();
const _bloodTintColor = new THREE.Color(0x6e1a24);
const _winterBlueBounce = new THREE.Color(0x5274a4);

const NANO_SNOW_ROAD_URL = new URL(
  '../assets/images/nano_snow_road_texture_1796930734073.jpg',
  import.meta.url,
).href;

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/** Deterministic fast 2D hash for crisp organic snow & winter tread grain. */
function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Generates a photorealistic Russian winter snow-packed courtyard road texture set:
 *  - `colorMap` (RGBA sRGB): soft compacted snow roadbed with subtle organic grey-slate tire ruts,
 *    powdery snow center & shoulder ridges, and organically feathered alpha edges so the road
 *    melts seamlessly into the snowy courtyard & right-window photo without any hard strip border.
 *  - `bumpMap` (linear): pressed-down tire ruts, snowdrift ripples, and crisp tire-tread micro-relief.
 *  - `roughnessMap` (linear): glossy compacted icy tire tracks contrasted against matte powder snow.
 */
function createWinterSnowRoadTextures(
  anisotropy: number,
  onTextureReady?: () => void,
  isSoftwareGl: boolean = false,
): {
  colorMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const w = isSoftwareGl ? 256 : 512;
  const h = isSoftwareGl ? 512 : 1024;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = w;
  colorCanvas.height = h;
  const cCtx = colorCanvas.getContext('2d')!;
  const colorImg = cCtx.createImageData(w, h);
  const cDst = colorImg.data;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext('2d')!;
  const bumpImg = bCtx.createImageData(w, h);
  const bDst = bumpImg.data;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rCtx = roughCanvas.getContext('2d')!;
  const roughImg = rCtx.createImageData(w, h);
  const rDst = roughImg.data;

  // Four natural tire-track rut centers across the two cozy courtyard lanes
  const rutCenters = [0.275, 0.415, 0.585, 0.725];

  for (let y = 0; y < h; y++) {
    const v = y / h;
    const vRad = v * Math.PI * 2;
    // Gentle tileable organic wander so tire tracks look naturally driven, never laser-straight
    const laneWander = Math.sin(vRad * 2) * 0.008 + Math.cos(vRad * 3 + 0.7) * 0.004;
    const edgeNoiseL = Math.sin(vRad * 4 + 0.5) * 0.018 + Math.cos(vRad * 7) * 0.009;
    const edgeNoiseR = Math.cos(vRad * 4 - 0.8) * 0.018 + Math.sin(vRad * 6 + 1.1) * 0.009;
    // Subtle repeating winter tire tread ripple along V
    const treadWave = Math.sin(vRad * 96) * 0.5 + 0.5;

    for (let x = 0; x < w; x++) {
      const u = x / (w - 1);
      const idx = (y * w + x) * 4;

      // Soft organic alpha feather along left and right snow shoulders (0 at edges -> 1 across carriageway)
      const leftFeather = smoothstep(0.03 + edgeNoiseL, 0.21 + edgeNoiseL * 0.5, u);
      const rightFeather = 1 - smoothstep(0.79 + edgeNoiseR * 0.5, 0.97 + edgeNoiseR, u);
      const shoulderAlpha = leftFeather * rightFeather;

      // Compute combined tire-rut compression depth [0..1]
      let rutDepth = 0;
      for (let r = 0; r < rutCenters.length; r++) {
        const rc = rutCenters[r] + laneWander * (r < 2 ? 1.0 : -0.75);
        const du = (u - rc) / 0.044;
        const g = Math.exp(-du * du);
        if (g > rutDepth) rutDepth = g;
      }

      // Soft powdery snow ridges between ruts & along center spine
      const centerRidge = Math.exp(-Math.pow((u - 0.50 - laneWander * 0.25) / 0.055, 2));
      const leftMidRidge = Math.exp(-Math.pow((u - 0.345 - laneWander) / 0.036, 2));
      const rightMidRidge = Math.exp(-Math.pow((u - 0.655 + laneWander * 0.75) / 0.036, 2));
      const ridgeBoost = Math.min(1, centerRidge * 0.72 + (leftMidRidge + rightMidRidge) * 0.58);

      // Multi-scale organic snow-drift & winter grit micro-noise
      const macroDrift =
        Math.sin(u * Math.PI * 6 + vRad * 2) * 0.5 +
        Math.cos(u * Math.PI * 11 - vRad * 3) * 0.3;
      const grain = hash2(x * 0.5, y * 0.5) - 0.5;
      const fineSparkle = hash2(x * 1.7 + 13, y * 1.7 + 7);

      // Base compacted Russian courtyard snow color (cool clean snow, NOT harsh black asphalt!)
      // Subtle pressed-courtyard-lane tone across inner carriageway so the curved road reads clearly
      const innerCarriage = smoothstep(0.18, 0.28, u) * (1 - smoothstep(0.72, 0.82, u));
      let rCol = 232 - innerCarriage * 18 + ridgeBoost * 18 + macroDrift * 5 + grain * 10;
      let gCol = 237 - innerCarriage * 16 + ridgeBoost * 16 + macroDrift * 4 + grain * 10;
      let bCol = 244 - innerCarriage * 12 + ridgeBoost * 12 + macroDrift * 3 + grain * 8;

      // Pressed winter tire tracks: rich organic compacted slush & faint worn grey tarmac-grit peeking through
      const rutBlend = rutDepth * (0.68 + 0.14 * treadWave + 0.08 * (grain + 0.5));
      const rutR = 66 + grain * 16;
      const rutG = 76 + grain * 16;
      const rutB = 92 + grain * 14;
      rCol = rCol * (1 - rutBlend) + rutR * rutBlend;
      gCol = gCol * (1 - rutBlend) + rutG * rutBlend;
      bCol = bCol * (1 - rutBlend) + rutB * rutBlend;

      // Subtle icy snow crystal glints on powdery ridges
      if (fineSparkle > 0.965 && rutDepth < 0.35) {
        rCol += 18;
        gCol += 18;
        bCol += 20;
      }

      // Soft slightly shadowed lip along outer snowbank shoulders to seat the curving road organically
      const outerBankShade =
        (smoothstep(0.10, 0.19, u) * (1 - smoothstep(0.19, 0.27, u)) +
          smoothstep(0.73, 0.81, u) * (1 - smoothstep(0.81, 0.90, u))) *
        0.15;
      rCol *= 1 - outerBankShade;
      gCol *= 1 - outerBankShade * 0.9;
      bCol *= 1 - outerBankShade * 0.65;

      cDst[idx] = Math.max(0, Math.min(255, Math.round(rCol)));
      cDst[idx + 1] = Math.max(0, Math.min(255, Math.round(gCol)));
      cDst[idx + 2] = Math.max(0, Math.min(255, Math.round(bCol)));
      // Keep core road crisp across tire ruts while feathering outer snow shoulders smoothly
      const coreAlpha = shoulderAlpha * (0.90 + 0.10 * Math.min(1, rutDepth * 1.4 + ridgeBoost * 0.4));
      cDst[idx + 3] = Math.max(0, Math.min(255, Math.round(coreAlpha * 255)));

      // Bump height: depressed tire ruts (lower), snow ridges & shoulder drifts (higher)
      const bumpVal =
        136 +
        ridgeBoost * 46 -
        rutDepth * (58 - treadWave * 16) +
        macroDrift * 10 +
        grain * 18;
      const bByte = Math.max(0, Math.min(255, Math.round(bumpVal)));
      bDst[idx] = bByte;
      bDst[idx + 1] = bByte;
      bDst[idx + 2] = bByte;
      bDst[idx + 3] = 255;

      // Roughness: compacted polished-ice tire tracks (smoother ~0.38 -> 96) vs powdery snow (~0.92 -> 235)
      const roughVal = 234 - rutDepth * 126 + grain * 14;
      const rByte = Math.max(70, Math.min(248, Math.round(roughVal)));
      rDst[idx] = rByte;
      rDst[idx + 1] = rByte;
      rDst[idx + 2] = rByte;
      rDst[idx + 3] = 255;
    }
  }

  cCtx.putImageData(colorImg, 0, 0);
  bCtx.putImageData(bumpImg, 0, 0);
  rCtx.putImageData(roughImg, 0, 0);

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = THREE.ClampToEdgeWrapping;
  colorMap.wrapT = THREE.RepeatWrapping;
  colorMap.anisotropy = Math.min(anisotropy, 8);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.ClampToEdgeWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = Math.min(anisotropy, 4);

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.ClampToEdgeWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = Math.min(anisotropy, 4);

  // Upgrade seamlessly with the Nano Banana 3 photorealistic snow-packed Russian winter road texture
  const roadImg = new Image();
  roadImg.crossOrigin = 'anonymous';
  roadImg.onload = () => {
    const rw = w;
    const rh = h;
    const halfH = rh >> 1;

    // Draw mirrored top/bottom halves so vertical RepeatWrapping along the road is 100% seamless
    cCtx.save();
    cCtx.clearRect(0, 0, rw, rh);
    cCtx.imageSmoothingEnabled = true;
    cCtx.imageSmoothingQuality = 'high';
    cCtx.drawImage(roadImg, 0, 0, roadImg.naturalWidth || roadImg.width, roadImg.naturalHeight || roadImg.height, 0, 0, rw, halfH);
    cCtx.translate(0, rh);
    cCtx.scale(1, -1);
    cCtx.drawImage(roadImg, 0, 0, roadImg.naturalWidth || roadImg.width, roadImg.naturalHeight || roadImg.height, 0, 0, rw, halfH);
    cCtx.restore();

    const photoData = cCtx.getImageData(0, 0, rw, rh);
    const pd = photoData.data;
    const nBump = bCtx.createImageData(rw, rh);
    const nb = nBump.data;
    const nRough = rCtx.createImageData(rw, rh);
    const nr = nRough.data;

    for (let y = 0; y < rh; y++) {
      const v = y / rh;
      const vRad = v * Math.PI * 2;
      const edgeNoiseL = Math.sin(vRad * 4 + 0.5) * 0.018 + Math.cos(vRad * 7) * 0.008;
      const edgeNoiseR = Math.cos(vRad * 4 - 0.8) * 0.018 + Math.sin(vRad * 6 + 1.1) * 0.008;

      for (let x = 0; x < rw; x++) {
        const u = x / (rw - 1);
        const idx = (y * rw + x) * 4;

        // Soft organic horizontal feather so snow shoulders melt invisibly into the 3D courtyard snow!
        const leftFeather = smoothstep(0.03 + edgeNoiseL, 0.22 + edgeNoiseL * 0.5, u);
        const rightFeather = 1 - smoothstep(0.78 + edgeNoiseR * 0.5, 0.97 + edgeNoiseR, u);
        const shoulderAlpha = leftFeather * rightFeather;

        const sr = pd[idx];
        const sg = pd[idx + 1];
        const sb = pd[idx + 2];
        const lum = sr * 0.299 + sg * 0.587 + sb * 0.114;

        // Preserve crisp Nano Banana 3 winter tire-rut contrast while harmonizing with cobalt blue-hour snow
        const contrast = 1.24;
        const cR = Math.max(0, Math.min(255, Math.round((sr - 142) * contrast + 140)));
        const cG = Math.max(0, Math.min(255, Math.round((sg - 142) * contrast + 146)));
        const cB = Math.max(0, Math.min(255, Math.round((sb - 142) * contrast + 158)));
        pd[idx] = cR;
        pd[idx + 1] = cG;
        pd[idx + 2] = cB;
        pd[idx + 3] = Math.max(0, Math.min(255, Math.round(shoulderAlpha * 252)));

        // Derive physical rut relief & compacted-ice sheen directly from the photorealistic tire tracks
        const bumpByte = Math.max(24, Math.min(244, Math.round(lum * 1.05)));
        nb[idx] = bumpByte;
        nb[idx + 1] = bumpByte;
        nb[idx + 2] = bumpByte;
        nb[idx + 3] = 255;

        // Darker pressed tire ruts = sleeker icy specular (~95); bright powder snow = matte (~238)
        const roughByte = Math.max(82, Math.min(246, Math.round(78 + (lum / 255) * 168)));
        nr[idx] = roughByte;
        nr[idx + 1] = roughByte;
        nr[idx + 2] = roughByte;
        nr[idx + 3] = 255;
      }
    }

    cCtx.putImageData(photoData, 0, 0);
    bCtx.putImageData(nBump, 0, 0);
    rCtx.putImageData(nRough, 0, 0);
    colorMap.needsUpdate = true;
    bumpMap.needsUpdate = true;
    roughnessMap.needsUpdate = true;
    onTextureReady?.();
  };
  roadImg.src = NANO_SNOW_ROAD_URL;

  return { colorMap, bumpMap, roughnessMap };
}

/**
 * Generates a subtle procedural metallic car-paint micro-flake & clearcoat sheen texture
 * with gentle winter road-frost dusting along the lower panels so car hulls look realistic
 * rather than flat single-color plastic.
 */
function createCarPaintMicroTexture(anisotropy: number): {
  colorMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 256;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = size;
  cCanvas.height = size;
  const cCtx = cCanvas.getContext('2d')!;

  // Clean subtle studio shading variation (brighter upper body reflection, grounded lower rocker)
  const bodyGrad = cCtx.createLinearGradient(0, 0, 0, size);
  bodyGrad.addColorStop(0.0, '#ffffff');
  bodyGrad.addColorStop(0.45, '#f2f5f9');
  bodyGrad.addColorStop(0.78, '#d7dee7');
  bodyGrad.addColorStop(1.0, '#e3eaf2'); // faint winter road-frost mist near lower sill
  cCtx.fillStyle = bodyGrad;
  cCtx.fillRect(0, 0, size, size);

  // Fine metallic paint micro-flake speckle
  for (let i = 0; i < 2400; i++) {
    const px = (i * 97) % size;
    const py = (i * 193) % size;
    cCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(20,28,42,0.05)';
    cCtx.fillRect(px, py, 2, 2);
  }

  // Subtle horizontal door-crease character line
  cCtx.fillStyle = 'rgba(255,255,255,0.14)';
  cCtx.fillRect(0, Math.round(size * 0.34), size, 2);
  cCtx.fillStyle = 'rgba(18,24,34,0.12)';
  cCtx.fillRect(0, Math.round(size * 0.36), size, 2);

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;
  const rGrad = rCtx.createLinearGradient(0, 0, 0, size);
  rGrad.addColorStop(0.0, '#3a3a3a'); // glossy upper clearcoat
  rGrad.addColorStop(0.72, '#4a4a4a');
  rGrad.addColorStop(1.0, '#9c9c9c'); // slightly matte frosty lower rocker
  rCtx.fillStyle = rGrad;
  rCtx.fillRect(0, 0, size, size);

  const colorMap = new THREE.CanvasTexture(cCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = THREE.RepeatWrapping;
  colorMap.wrapT = THREE.ClampToEdgeWrapping;
  colorMap.anisotropy = Math.min(anisotropy, 4);

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.ClampToEdgeWrapping;

  return { colorMap, roughnessMap };
}

/**
 * Generates a realistic smoked automotive window glass texture with subtle sky reflection
 * band, interior depth shading, and clean rubber trim framing.
 */
function createCarGlassTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0.0, '#3a506e');
  grad.addColorStop(0.28, '#23344d');
  grad.addColorStop(0.62, '#131d2e');
  grad.addColorStop(1.0, '#0d1420');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Soft diagonal winter sky reflection glint across glass
  ctx.save();
  ctx.translate(size * 0.5, size * 0.5);
  ctx.rotate(-0.35);
  const glint = ctx.createLinearGradient(0, -40, 0, 40);
  glint.addColorStop(0.0, 'rgba(195, 220, 250, 0.0)');
  glint.addColorStop(0.5, 'rgba(195, 220, 250, 0.24)');
  glint.addColorStop(1.0, 'rgba(195, 220, 250, 0.0)');
  ctx.fillStyle = glint;
  ctx.fillRect(-size, -36, size * 2, 72);
  ctx.restore();

  // Subtle dark B-pillar vertical divider
  ctx.fillStyle = 'rgba(12, 16, 22, 0.85)';
  ctx.fillRect(size * 0.48, 0, size * 0.06, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(anisotropy, 4);
  return tex;
}

/**
 * Generates a crisp 5-spoke brushed-silver automotive alloy wheel face texture
 * with dark brake rotor recess, center cap, lug nuts, and matte tire sidewall edge.
 */
function createAlloyWheelTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size * 0.5;

  // Rubber tire sidewall base
  ctx.fillStyle = '#1a1d23';
  ctx.fillRect(0, 0, size, size);

  // Subtle tire sidewall ring highlight
  ctx.strokeStyle = 'rgba(72, 80, 94, 0.45)';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(half, half, half * 0.84, 0, Math.PI * 2);
  ctx.stroke();

  // Dark inner brake-caliper cavity behind spokes
  const innerR = half * 0.64;
  const cavityGrad = ctx.createRadialGradient(half, half, innerR * 0.15, half, half, innerR);
  cavityGrad.addColorStop(0, '#181c22');
  cavityGrad.addColorStop(0.75, '#262c36');
  cavityGrad.addColorStop(1, '#12151b');
  ctx.fillStyle = cavityGrad;
  ctx.beginPath();
  ctx.arc(half, half, innerR, 0, Math.PI * 2);
  ctx.fill();

  // Outer machined alloy rim barrel
  ctx.strokeStyle = '#cfd8e3';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(half, half, innerR, 0, Math.PI * 2);
  ctx.stroke();

  // 5 sculpted brushed-silver twin alloy spokes
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    ctx.save();
    ctx.translate(half, half);
    ctx.rotate(angle);
    const spokeGrad = ctx.createLinearGradient(-12, 0, 12, 0);
    spokeGrad.addColorStop(0, '#8d99a8');
    spokeGrad.addColorStop(0.5, '#e8eff7');
    spokeGrad.addColorStop(1, '#7c8898');
    ctx.fillStyle = spokeGrad;
    ctx.beginPath();
    ctx.moveTo(-7, 10);
    ctx.lineTo(-11, innerR - 4);
    ctx.lineTo(11, innerR - 4);
    ctx.lineTo(7, 10);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Brushed metallic center hub & 5 tiny lug bolts
  ctx.fillStyle = '#aeb9c7';
  ctx.beginPath();
  ctx.arc(half, half, 19, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#333b48';
  ctx.beginPath();
  ctx.arc(half, half, 8, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.31;
    ctx.fillStyle = '#5a6575';
    ctx.beginPath();
    ctx.arc(half + Math.cos(a) * 13, half + Math.sin(a) * 13, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(anisotropy, 4);
  return tex;
}

/** Generates a crisp dark honeycomb radiator grille with subtle horizontal chrome trim slats. */
function createRadiatorGrilleTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 64;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#12161d';
  ctx.fillRect(0, 0, w, h);

  // Dark honeycomb mesh cells
  ctx.fillStyle = '#252c38';
  for (let y = 4; y < h - 4; y += 8) {
    for (let x = 4; x < w - 4; x += 10) {
      ctx.fillRect(x + ((y / 8) % 2) * 4, y, 6, 4);
    }
  }

  // Twin slender brushed chrome horizontal slats & center badge
  ctx.fillStyle = '#c8d3e0';
  ctx.fillRect(8, h * 0.34, w - 16, 3);
  ctx.fillRect(8, h * 0.60, w - 16, 3);

  ctx.fillStyle = '#dfe7f0';
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.48, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1a2230';
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.48, 5, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Soft radial glow sprite texture for car headlights, taillights, and snow spray wisps. */
function createRadialGlowTexture(
  innerColor: string,
  midColor: string,
  outerColor: string,
): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size * 0.5;
  const grad = ctx.createRadialGradient(half, half, 2, half, half, half);
  grad.addColorStop(0.0, innerColor);
  grad.addColorStop(0.35, midColor);
  grad.addColorStop(1.0, outerColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Dual-lobe ground-hugging headlight beam wash projected onto winter snow ahead of the car
 * (eliminates fake geometric floating cones and paints soft warm light over the snowy tracks).
 */
function createHeadlightRoadWashTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  // Two slightly diverging forward headlight beam lobes merging softly ahead of bumper
  for (const cx of [w * 0.34, w * 0.66]) {
    ctx.save();
    ctx.translate(cx, h * 0.88);
    ctx.scale(0.68, 1.45);
    const grad = ctx.createRadialGradient(0, -34, 4, 0, -56, 108);
    grad.addColorStop(0.0, 'rgba(255, 248, 224, 0.82)');
    grad.addColorStop(0.26, 'rgba(255, 232, 178, 0.44)');
    grad.addColorStop(0.60, 'rgba(255, 214, 146, 0.14)');
    grad.addColorStop(1.0, 'rgba(255, 205, 134, 0.0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, -56, 108, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Soft dark radial contact-shadow oval texture placed flush beneath each car. */
function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size * 0.5;
  const grad = ctx.createRadialGradient(half, half, 6, half, half, half);
  grad.addColorStop(0.0, 'rgba(8, 14, 26, 0.72)');
  grad.addColorStop(0.55, 'rgba(12, 19, 34, 0.40)');
  grad.addColorStop(1.0, 'rgba(12, 19, 34, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds the single, silky-smooth continuous winter courtyard road ribbon geometry with:
 *  - 5 smooth cross-section vertices (wide feathered snow shoulders -> subtle crowned snow tracks)
 *  - Per-vertex longitudinal alpha attribute `aRoadAlpha` so the road smoothly fades in from the
 *    left courtyard passage and melts seamlessly into the real curving winter street in Window 2!
 */
function createContinuousRoadGeometry(): THREE.BufferGeometry {
  const segments = 152;
  const cols = 5;
  const repeatV = COURTYARD_ROAD_TOTAL_LENGTH / 2.6;

  const verts = new Float32Array((segments + 1) * cols * 3);
  const uvs = new Float32Array((segments + 1) * cols * 2);
  const alphas = new Float32Array((segments + 1) * cols);
  const indices: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const s = sampleCourtyardRoad(t);
    const outerHalfW = COURTYARD_ROAD_CONFIG.bermHalfWidth * s.perspectiveScale;
    const laneHalfW = COURTYARD_ROAD_CONFIG.roadHalfWidth * s.perspectiveScale;
    const vCoord = t * repeatV;

    // Longitudinal alpha: fades gently in at left courtyard passage and melts cleanly away
    // upon entering Window 2 so the photorealistic snow-packed street panorama shows seamlessly
    const startAlpha = smoothstep(0.0, 0.08, t);
    const rightPhotoBlend = 1.0 - smoothstep(0.54, 0.70, t);
    const endFade = 1.0 - smoothstep(0.92, 0.995, t);
    const rowAlpha = clamp01(startAlpha * rightPhotoBlend * endFade);

    const rowBase = i * cols;
    const offsets = [-outerHalfW, -laneHalfW * 0.62, 0, laneHalfW * 0.62, outerHalfW];
    // Lift the Window 1 & corner road ribbon gently above undulating ground snowdrifts so tire ruts stay razor-clear
    const backSnowClearance = (1 - smoothstep(0.45, 0.62, t)) * 0.036;
    const heights = [
      -0.022 * s.perspectiveScale + backSnowClearance * 0.4,
      0.012 + backSnowClearance,
      0.024 * s.perspectiveScale + backSnowClearance,
      0.012 + backSnowClearance,
      -0.022 * s.perspectiveScale + backSnowClearance * 0.4,
    ];
    const colUs = [0.0, 0.25, 0.5, 0.75, 1.0];

    for (let k = 0; k < cols; k++) {
      const idx = (rowBase + k) * 3;
      verts[idx] = s.x + s.rx * offsets[k];
      verts[idx + 1] = s.y + heights[k];
      verts[idx + 2] = s.z + s.rz * offsets[k];

      const uvIdx = (rowBase + k) * 2;
      uvs[uvIdx] = colUs[k];
      uvs[uvIdx + 1] = vCoord;

      alphas[rowBase + k] = rowAlpha;
    }

    if (i < segments) {
      const a = rowBase;
      const b = rowBase + cols;
      for (let k = 0; k < cols - 1; k++) {
        indices.push(a + k, b + k, a + k + 1, a + k + 1, b + k, b + k + 1);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('aRoadAlpha', new THREE.BufferAttribute(alphas, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an extruded, beveled side-silhouette lower body hull with sculpted hood,
 * front/rear fenders, and lower bumper contour. Centered on X, local +Z is forward.
 */
function createSculptedCarBodyGeometry(spec: CourtyardCarStyleSpec): THREE.BufferGeometry {
  const halfL = spec.length * 0.5;
  const baseY = spec.groundClearance;
  const beltY = baseY + spec.bodyHeight;
  const hoodZ = halfL - spec.length * spec.hoodRatio;
  const trunkZ = -halfL + spec.length * spec.trunkRatio;
  const noseY = baseY + spec.bodyHeight * 0.72;
  const tailY = baseY + spec.bodyHeight * 0.88;

  const shape = new THREE.Shape();
  shape.moveTo(-halfL + 0.04, baseY + 0.025);
  shape.lineTo(halfL - 0.05, baseY + 0.018);
  shape.quadraticCurveTo(halfL + 0.012, baseY + 0.06, halfL, noseY * 0.94);
  shape.quadraticCurveTo(halfL - 0.02, noseY + 0.028, hoodZ, beltY);
  shape.lineTo(trunkZ, beltY + 0.01);
  shape.quadraticCurveTo(-halfL + 0.02, tailY + 0.02, -halfL, tailY * 0.92);
  shape.quadraticCurveTo(-halfL - 0.01, baseY + 0.075, -halfL + 0.04, baseY + 0.025);

  const innerW = spec.width - 0.055;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerW,
    bevelEnabled: true,
    bevelThickness: 0.028,
    bevelSize: 0.022,
    bevelSegments: 3,
    curveSegments: 10,
  });

  geo.translate(0, 0, -innerW * 0.5);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the tapered sculpted cabin greenhouse (sloped windshield, roof, sloped rear window)
 * as a clean beveled ExtrudeGeometry silhouette centered on X.
 */
function createSculptedCabinGeometry(spec: CourtyardCarStyleSpec): THREE.BufferGeometry {
  const halfL = spec.length * 0.5;
  const beltY = spec.groundClearance + spec.bodyHeight - 0.014;
  const roofY = beltY + spec.cabinHeight;
  const frontBaseZ = halfL - spec.length * spec.hoodRatio + 0.03;
  const rearBaseZ = -halfL + spec.length * spec.trunkRatio - 0.02;

  const frontRoofZ = frontBaseZ - spec.length * 0.14;
  const rearRoofZ =
    spec.id === 'wagon' || spec.id === 'crossover'
      ? rearBaseZ + spec.length * 0.065
      : rearBaseZ + spec.length * 0.13;

  const shape = new THREE.Shape();
  shape.moveTo(rearBaseZ, beltY);
  shape.lineTo(frontBaseZ, beltY);
  shape.lineTo(frontRoofZ, roofY - 0.014);
  shape.quadraticCurveTo((frontRoofZ + rearRoofZ) * 0.5, roofY + 0.022, rearRoofZ, roofY - 0.01);
  shape.lineTo(rearBaseZ, beltY);

  const cabinW = spec.width * 0.78;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: cabinW,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.018,
    bevelSegments: 3,
    curveSegments: 10,
  });

  geo.translate(0, 0, -cabinW * 0.5);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

interface CarStyleVariantRig {
  group: THREE.Group;
  wheels: THREE.Group[];
  frontSteerPivots: THREE.Group[];
  headlightHalos: THREE.Sprite[];
  headlightWashMesh: THREE.Mesh;
  taillightWashMesh: THREE.Mesh;
  taillightHalos: THREE.Sprite[];
  cabinGlowMesh: THREE.Mesh;
  sprayPuffs: THREE.Sprite[];
  exhaustPuffs: THREE.Sprite[];
}

interface PooledCarSlot {
  root: THREE.Group;
  bodyBounceGroup: THREE.Group;
  shadowMesh: THREE.Mesh;
  shadowMat: THREE.MeshBasicMaterial;
  bodyMat: THREE.MeshPhysicalMaterial;
  trimMat: THREE.MeshStandardMaterial;
  grilleMat: THREE.MeshStandardMaterial;
  chromeMat: THREE.MeshStandardMaterial;
  plateMat: THREE.MeshBasicMaterial;
  tireMat: THREE.MeshStandardMaterial;
  alloyFaceMat: THREE.MeshStandardMaterial;
  glassMat: THREE.MeshStandardMaterial;
  snowCapMat: THREE.MeshStandardMaterial;
  headlightMat: THREE.MeshBasicMaterial;
  taillightMat: THREE.MeshBasicMaterial;
  fadeableSolidMats: THREE.Material[];
  headlightHaloMat: THREE.SpriteMaterial;
  washMat: THREE.MeshBasicMaterial;
  tailWashMat: THREE.MeshBasicMaterial;
  tailHaloMat: THREE.SpriteMaterial;
  cabinGlowMat: THREE.MeshBasicMaterial;
  sprayMat: THREE.SpriteMaterial;
  exhaustMat: THREE.SpriteMaterial;
  variants: Record<CourtyardCarStyleId, CarStyleVariantRig>;
  assignedCarId: number;
  assignedStyle: CourtyardCarStyleId;
  assignedPaintIndex: number;
  isFadingMode: boolean;
}

interface SharedCarGeometries {
  bodies: Record<CourtyardCarStyleId, THREE.BufferGeometry>;
  cabins: Record<CourtyardCarStyleId, THREE.BufferGeometry>;
  wheelTire: THREE.CylinderGeometry;
  wheelFaceDisc: THREE.CircleGeometry;
  roofSnowDome: THREE.SphereGeometry;
  unitBox: THREE.BoxGeometry;
  planeUnit: THREE.PlaneGeometry;
}

/**
 * Builds one complete sculpted composite car variant with lacquered clearcoat hull,
 * textured automotive glazing, honeycomb radiator grille, front/rear bumpers & wheel-arch flares,
 * smooth organic curved roof snow dusting, 4 spinning 5-spoke alloy wheels (with steering pivots
 * on the front axle), ground-hugging warm headlight snow wash + lens flares, glowing ruby
 * taillights, and winter tire snow spray.
 */
function buildCarStyleVariant(
  spec: CourtyardCarStyleSpec,
  sharedGeo: SharedCarGeometries,
  mats: {
    bodyMat: THREE.MeshPhysicalMaterial;
    trimMat: THREE.MeshStandardMaterial;
    grilleMat: THREE.MeshStandardMaterial;
    chromeMat: THREE.MeshStandardMaterial;
    plateMat: THREE.MeshBasicMaterial;
    glassMat: THREE.MeshStandardMaterial;
    snowCapMat: THREE.MeshStandardMaterial;
    tireMat: THREE.MeshStandardMaterial;
    alloyFaceMat: THREE.MeshStandardMaterial;
    headlightMat: THREE.MeshBasicMaterial;
    taillightMat: THREE.MeshBasicMaterial;
    headlightHaloMat: THREE.SpriteMaterial;
    washMat: THREE.MeshBasicMaterial;
    tailWashMat: THREE.MeshBasicMaterial;
    tailHaloMat: THREE.SpriteMaterial;
    cabinGlowMat: THREE.MeshBasicMaterial;
    sprayMat: THREE.SpriteMaterial;
    exhaustMat: THREE.SpriteMaterial;
  },
): CarStyleVariantRig {
  const group = new THREE.Group();
  const halfL = spec.length * 0.5;
  const halfW = spec.width * 0.5;
  const baseY = spec.groundClearance;
  const beltY = baseY + spec.bodyHeight;
  const roofY = beltY + spec.cabinHeight;
  const axleHalf = spec.wheelBase * 0.5;

  // 1. Primary sculpted beveled lower hull (clearcoat automotive lacquer)
  const hull = new THREE.Mesh(sharedGeo.bodies[spec.id], mats.bodyMat);
  group.add(hull);

  // 2. Sculpted greenhouse cabin (pillars + roof crown)
  const cabin = new THREE.Mesh(sharedGeo.cabins[spec.id], mats.bodyMat);
  group.add(cabin);

  // 3. Textured smoked automotive glass wrap inset cleanly beneath painted roof rails
  const glassWrap = new THREE.Mesh(sharedGeo.cabins[spec.id], mats.glassMat);
  glassWrap.scale.set(1.028, 0.74, 0.94);
  glassWrap.position.y = beltY * 0.22;
  group.add(glassWrap);

  // Warm subtle interior cabin glow visible faintly at twilight/evening
  const cabinGlowMesh = new THREE.Mesh(sharedGeo.unitBox, mats.cabinGlowMat);
  cabinGlowMesh.scale.set(spec.width * 0.60, spec.cabinHeight * 0.48, spec.length * 0.30);
  cabinGlowMesh.position.set(0, beltY + spec.cabinHeight * 0.42, -spec.length * 0.03);
  group.add(cabinGlowMesh);

  // 4. Delicate thin organic winter frost dusting hugging the roof crown (never a bright white slab)
  const roofLen =
    spec.id === 'wagon' || spec.id === 'crossover' ? spec.length * 0.36 : spec.length * 0.25;
  const roofCenterZ =
    spec.id === 'wagon' || spec.id === 'crossover' ? -spec.length * 0.07 : -spec.length * 0.04;
  const snowCap = new THREE.Mesh(sharedGeo.roofSnowDome, mats.snowCapMat);
  snowCap.scale.set(spec.width * 0.25, 0.008, roofLen * 0.44);
  snowCap.position.set(0, roofY + 0.001, roofCenterZ);
  group.add(snowCap);

  // Optional metallic roof rails on crossover & station wagon
  if (spec.hasRoofRails) {
    for (const side of [-1, 1] as const) {
      const rail = new THREE.Mesh(sharedGeo.unitBox, mats.chromeMat);
      rail.scale.set(0.020, 0.024, roofLen * 0.92);
      rail.position.set(side * spec.width * 0.33, roofY + 0.022, roofCenterZ);
      group.add(rail);
    }
  }

  // 5. Front Bumper, Textured Honeycomb Grille & License Plate
  const frontBumper = new THREE.Mesh(sharedGeo.unitBox, mats.trimMat);
  frontBumper.scale.set(spec.width * 1.00, spec.bodyHeight * 0.34, 0.075);
  frontBumper.position.set(0, baseY + spec.bodyHeight * 0.21, halfL + 0.012);
  group.add(frontBumper);

  const frontGrille = new THREE.Mesh(sharedGeo.planeUnit, mats.grilleMat);
  frontGrille.scale.set(spec.width * 0.44, spec.bodyHeight * 0.34, 1);
  frontGrille.position.set(0, baseY + spec.bodyHeight * 0.50, halfL + 0.029);
  group.add(frontGrille);

  const frontPlate = new THREE.Mesh(sharedGeo.unitBox, mats.plateMat);
  frontPlate.scale.set(0.16, 0.038, 0.012);
  frontPlate.position.set(0, baseY + spec.bodyHeight * 0.21, halfL + 0.052);
  group.add(frontPlate);

  // 6. Rear Bumper, Exhaust Tip & Rear License Plate
  const rearBumper = new THREE.Mesh(sharedGeo.unitBox, mats.trimMat);
  rearBumper.scale.set(spec.width * 1.00, spec.bodyHeight * 0.36, 0.075);
  rearBumper.position.set(0, baseY + spec.bodyHeight * 0.23, -halfL - 0.012);
  group.add(rearBumper);

  const rearPlate = new THREE.Mesh(sharedGeo.unitBox, mats.plateMat);
  rearPlate.scale.set(0.16, 0.038, 0.012);
  rearPlate.position.set(0, baseY + spec.bodyHeight * 0.48, -halfL - 0.034);
  group.add(rearPlate);

  const exhaust = new THREE.Mesh(sharedGeo.unitBox, mats.chromeMat);
  exhaust.scale.set(0.042, 0.032, 0.055);
  exhaust.position.set(halfW * 0.52, baseY + 0.036, -halfL - 0.044);
  group.add(exhaust);

  // 7. Side mirrors & sleek rocker sills
  for (const side of [-1, 1] as const) {
    const mirror = new THREE.Mesh(sharedGeo.unitBox, mats.bodyMat);
    mirror.scale.set(0.068, 0.040, 0.048);
    mirror.position.set(side * (halfW + 0.026), beltY + 0.032, halfL - spec.length * spec.hoodRatio - 0.04);
    group.add(mirror);

    const rocker = new THREE.Mesh(sharedGeo.unitBox, mats.trimMat);
    rocker.scale.set(0.026, 0.042, spec.wheelBase * 0.66);
    rocker.position.set(side * (halfW - 0.004), baseY + 0.032, 0);
    group.add(rocker);
  }

  // 8. 4 Spinning 5-Spoke Alloy Wheels with Ackermann steering pivots on front axle
  const wheels: THREE.Group[] = [];
  const frontSteerPivots: THREE.Group[] = [];
  const wheelScale = spec.wheelRadius / 0.145;
  for (const axleZ of [axleHalf, -axleHalf]) {
    const isFrontAxle = axleZ > 0;
    for (const side of [-1, 1] as const) {
      const wheelGrp = new THREE.Group();
      wheelGrp.scale.setScalar(wheelScale);

      const tire = new THREE.Mesh(sharedGeo.wheelTire, mats.tireMat);
      wheelGrp.add(tire);

      const outerFace = new THREE.Mesh(sharedGeo.wheelFaceDisc, mats.alloyFaceMat);
      outerFace.rotation.y = side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      outerFace.position.x = side * 0.052;
      wheelGrp.add(outerFace);

      if (isFrontAxle) {
        const steerPivot = new THREE.Group();
        steerPivot.position.set(side * (halfW - 0.018), spec.wheelRadius, axleZ);
        steerPivot.add(wheelGrp);
        group.add(steerPivot);
        frontSteerPivots.push(steerPivot);
      } else {
        wheelGrp.position.set(side * (halfW - 0.018), spec.wheelRadius, axleZ);
        group.add(wheelGrp);
      }
      wheels.push(wheelGrp);
    }
  }

  // 9. Headlights + Soft Warm Lens Flares + Ground-Hugging Dual-Lobe Snow Light Wash (ZERO rigid cones!)
  const headlightHalos: THREE.Sprite[] = [];
  const headlightY = baseY + spec.bodyHeight * 0.54;
  const headlightOffsetX = halfW * 0.68;

  for (const side of [-1, 1] as const) {
    const lens = new THREE.Mesh(sharedGeo.unitBox, mats.headlightMat);
    lens.scale.set(0.105, 0.048, 0.028);
    lens.position.set(side * headlightOffsetX, headlightY, halfL + 0.020);
    group.add(lens);

    const flare = new THREE.Sprite(mats.headlightHaloMat);
    flare.position.set(side * headlightOffsetX, headlightY, halfL + 0.075);
    flare.scale.set(0.42, 0.34, 1);
    flare.renderOrder = 3;
    group.add(flare);
    headlightHalos.push(flare);
  }

  const headlightWashMesh = new THREE.Mesh(sharedGeo.planeUnit, mats.washMat);
  headlightWashMesh.rotation.x = -Math.PI * 0.5;
  headlightWashMesh.scale.set(spec.width * 2.15, 2.55, 1);
  headlightWashMesh.position.set(0, 0.028, halfL + 1.18);
  headlightWashMesh.renderOrder = 2;
  group.add(headlightWashMesh);

  // 10. Dual Ruby Taillights + Warm Additive Taillight Halos (glowing clearly as car recedes down Window 2!)
  const taillightHalos: THREE.Sprite[] = [];
  const tailY = baseY + spec.bodyHeight * 0.62;

  for (const side of [-1, 1] as const) {
    const tail = new THREE.Mesh(sharedGeo.unitBox, mats.taillightMat);
    tail.scale.set(0.135, 0.056, 0.032);
    tail.position.set(side * halfW * 0.67, tailY, -halfL - 0.022);
    group.add(tail);

    const halo = new THREE.Sprite(mats.tailHaloMat);
    halo.position.set(side * halfW * 0.67, tailY, -halfL - 0.075);
    halo.scale.set(0.38, 0.34, 1);
    halo.renderOrder = 3;
    group.add(halo);
    taillightHalos.push(halo);
  }

  // 10b. Soft ruby taillight snow reflection wash directly behind the rear bumper
  const taillightWashMesh = new THREE.Mesh(sharedGeo.planeUnit, mats.tailWashMat);
  taillightWashMesh.rotation.x = -Math.PI * 0.5;
  taillightWashMesh.scale.set(spec.width * 1.85, 1.32, 1);
  taillightWashMesh.position.set(0, 0.026, -halfL - 0.58);
  taillightWashMesh.renderOrder = 2;
  group.add(taillightWashMesh);

  // 11. Delicate winter powdery snow-dust wisps behind rear tires
  const sprayPuffs: THREE.Sprite[] = [];
  for (const side of [-1, 1] as const) {
    const puff = new THREE.Sprite(mats.sprayMat);
    puff.position.set(side * (halfW - 0.04), spec.wheelRadius * 0.62, -halfL - 0.22);
    puff.scale.set(0.24, 0.14, 1);
    puff.renderOrder = 2;
    group.add(puff);
    sprayPuffs.push(puff);
  }

  // 12. Rising frosty winter exhaust vapor puffs drifting gently behind the tailpipe
  const exhaustPuffs: THREE.Sprite[] = [];
  for (let e = 0; e < 3; e++) {
    const vapor = new THREE.Sprite(mats.exhaustMat);
    vapor.position.set(
      halfW * 0.52,
      baseY + 0.055 + e * 0.055,
      -halfL - 0.14 - e * 0.16,
    );
    vapor.scale.set(0.14 + e * 0.06, 0.12 + e * 0.05, 1);
    vapor.renderOrder = 2;
    group.add(vapor);
    exhaustPuffs.push(vapor);
  }

  // Ensure every car chassis/wheel/window mesh renders strictly AFTER unifiedCourtyardPanorama (renderOrder=0),
  // roadMesh (renderOrder=1), and ground shadows/headlight washes (renderOrder=2), even while fading out
  // at the far vanishing point (preventing the panorama from ever overpainting a transparent car body!).
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.renderOrder === 0) {
      obj.renderOrder = 3;
    }
  });

  return {
    group,
    wheels,
    frontSteerPivots,
    headlightHalos,
    headlightWashMesh,
    taillightWashMesh,
    taillightHalos,
    cabinGlowMesh,
    sprayPuffs,
    exhaustPuffs,
  };
}

/**
 * Creates the complete photorealistic 3D winter courtyard road and continuous cross-window traffic rig.
 * The soft-feathered snow-packed courtyard road curves gracefully across Window 1, sweeps around
 * the exterior corner, and melts seamlessly onto the real curving snowy street in Window 2.
 */
export function createCourtyardTrafficRig(
  anisotropy: number,
  onTextureReady?: () => void,
  isSoftwareGl: boolean = false,
): CourtyardTrafficRig {
  const group = new THREE.Group();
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

  // 1. Single Silky-Feathered Continuous Snow-Packed Winter Courtyard Road (Nano Banana 3 PBR + Alpha Fade)
  const roadSurfaceGeo = trackGeo(createContinuousRoadGeometry());
  const roadTexSet = createWinterSnowRoadTextures(anisotropy, onTextureReady, isSoftwareGl);
  trackTex(roadTexSet.colorMap);
  trackTex(roadTexSet.bumpMap);
  trackTex(roadTexSet.roughnessMap);

  const roadMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc2d6f0,
      emissive: 0x9cb8de,
      emissiveMap: roadTexSet.colorMap,
      emissiveIntensity: 0.62,
      map: roadTexSet.colorMap,
      bumpMap: roadTexSet.bumpMap,
      bumpScale: 0.04,
      roughnessMap: roadTexSet.roughnessMap,
      roughness: 1.0,
      metalness: 0.04,
      transparent: true,
      depthWrite: false,
      fog: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );

  // Inject smooth longitudinal per-vertex alpha fade so the road melts invisibly into the snow
  // at the far left passage and seamlessly onto Window 2's real curving street photograph!
  roadMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aRoadAlpha;\nvarying float vRoadAlpha;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoadAlpha = aRoadAlpha;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vRoadAlpha;')
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a *= vRoadAlpha;');
  };
  roadMat.customProgramCacheKey = () => 'courtyard-winter-snow-road-v2';

  const roadMesh = new THREE.Mesh(roadSurfaceGeo, roadMat);
  roadMesh.renderOrder = 1;
  group.add(roadMesh);

  // 2. Shared Vehicle Geometries & High-Detail Procedural Automotive Textures
  const bodies = {} as Record<CourtyardCarStyleId, THREE.BufferGeometry>;
  const cabins = {} as Record<CourtyardCarStyleId, THREE.BufferGeometry>;
  for (const style of COURTYARD_CAR_STYLES) {
    bodies[style.id] = trackGeo(createSculptedCarBodyGeometry(style));
    cabins[style.id] = trackGeo(createSculptedCabinGeometry(style));
  }

  const wheelTire = trackGeo(new THREE.CylinderGeometry(0.145, 0.145, 0.098, 18));
  wheelTire.rotateZ(Math.PI / 2);

  const wheelFaceDisc = trackGeo(new THREE.CircleGeometry(0.143, 18));
  const roofSnowDome = trackGeo(new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5));
  const unitBox = trackGeo(new THREE.BoxGeometry(1, 1, 1));
  const planeUnit = trackGeo(new THREE.PlaneGeometry(1, 1));

  const sharedGeo: SharedCarGeometries = {
    bodies,
    cabins,
    wheelTire,
    wheelFaceDisc,
    roofSnowDome,
    unitBox,
    planeUnit,
  };

  const paintTexSet = createCarPaintMicroTexture(anisotropy);
  trackTex(paintTexSet.colorMap);
  trackTex(paintTexSet.roughnessMap);

  const glassTex = trackTex(createCarGlassTexture(anisotropy));
  const alloyWheelTex = trackTex(createAlloyWheelTexture(anisotropy));
  const grilleTex = trackTex(createRadiatorGrilleTexture());
  const contactShadowTex = trackTex(createContactShadowTexture());
  const roadWashTex = trackTex(createHeadlightRoadWashTexture());
  const headlightFlareTex = trackTex(
    createRadialGlowTexture(
      'rgba(255, 250, 232, 0.96)',
      'rgba(255, 228, 168, 0.48)',
      'rgba(255, 210, 140, 0.0)',
    ),
  );
  const tailHaloTex = trackTex(
    createRadialGlowTexture(
      'rgba(255, 72, 58, 0.96)',
      'rgba(225, 24, 24, 0.44)',
      'rgba(180, 12, 12, 0.0)',
    ),
  );
  const sprayTex = trackTex(
    createRadialGlowTexture(
      'rgba(225, 236, 250, 0.48)',
      'rgba(200, 218, 240, 0.20)',
      'rgba(190, 210, 236, 0.0)',
    ),
  );
  const tailWashTex = trackTex(
    createRadialGlowTexture(
      'rgba(255, 58, 44, 0.72)',
      'rgba(218, 28, 28, 0.28)',
      'rgba(180, 14, 18, 0.0)',
    ),
  );
  const exhaustTex = trackTex(
    createRadialGlowTexture(
      'rgba(232, 240, 252, 0.42)',
      'rgba(206, 222, 244, 0.18)',
      'rgba(190, 210, 236, 0.0)',
    ),
  );

  // 3. Pre-allocated Car Slot Pool (zero runtime allocations, per-slot seamless mist fade!)
  const pool: PooledCarSlot[] = [];
  for (let i = 0; i < COURTYARD_ROAD_CONFIG.maxActiveCars; i++) {
    const root = new THREE.Group();
    root.visible = false;

    const bodyBounceGroup = new THREE.Group();
    root.add(bodyBounceGroup);

    const shadowMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        opacity: 0.54,
        depthWrite: false,
        fog: false,
      }),
    );
    const shadowMesh = new THREE.Mesh(planeUnit, shadowMat);
    shadowMesh.rotation.x = -Math.PI * 0.5;
    shadowMesh.scale.set(0.96, 1.84, 1);
    shadowMesh.position.y = 0.020;
    shadowMesh.renderOrder = 2;
    root.add(shadowMesh);

    const bodyMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: COURTYARD_CAR_PAINTS[0].bodyHex,
        emissive: COURTYARD_CAR_PAINTS[0].bodyHex,
        emissiveIntensity: 0.16,
        map: paintTexSet.colorMap,
        roughnessMap: paintTexSet.roughnessMap,
        metalness: 0.52,
        roughness: 0.34,
        clearcoat: 0.92,
        clearcoatRoughness: 0.14,
        envMapIntensity: 1.05,
        fog: false,
      }),
    );
    const trimMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x181d25,
        roughness: 0.72,
        metalness: 0.16,
        fog: false,
      }),
    );
    const chromeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xdce4ee,
        metalness: 0.88,
        roughness: 0.18,
        envMapIntensity: 1.05,
        fog: false,
      }),
    );
    const grilleMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: grilleTex,
        roughness: 0.45,
        metalness: 0.55,
        fog: false,
      }),
    );
    const plateMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xeef2f7,
        fog: false,
      }),
    );
    const tireMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x191c22,
        roughness: 0.88,
        metalness: 0.05,
        fog: false,
      }),
    );
    const alloyFaceMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: alloyWheelTex,
        roughness: 0.34,
        metalness: 0.62,
        envMapIntensity: 0.95,
        fog: false,
      }),
    );
    const glassMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: glassTex,
        emissive: 0x17263d,
        emissiveIntensity: 0.16,
        roughness: 0.10,
        metalness: 0.68,
        envMapIntensity: 1.25,
        fog: false,
      }),
    );
    const snowCapMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd8e6f8,
        emissive: 0x6480a8,
        emissiveIntensity: 0.30,
        roughness: 0.92,
        metalness: 0.02,
        fog: false,
      }),
    );
    const headlightMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfff5d8,
        fog: false,
      }),
    );
    const taillightMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xff2c24,
        fog: false,
      }),
    );
    const headlightHaloMat = trackMat(
      new THREE.SpriteMaterial({
        map: headlightFlareTex,
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    );
    const washMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: roadWashTex,
        color: 0xffe4aa,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    );
    const tailWashMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: tailWashTex,
        color: 0xff3b30,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    );
    const tailHaloMat = trackMat(
      new THREE.SpriteMaterial({
        map: tailHaloTex,
        transparent: true,
        opacity: 0.60,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    );
    const cabinGlowMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffca82,
        transparent: true,
        opacity: 0.26,
        depthWrite: false,
        fog: false,
      }),
    );
    const sprayMat = trackMat(
      new THREE.SpriteMaterial({
        map: sprayTex,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
        fog: false,
      }),
    );
    const exhaustMat = trackMat(
      new THREE.SpriteMaterial({
        map: exhaustTex,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
        fog: false,
      }),
    );

    const fadeableSolidMats: THREE.Material[] = [
      bodyMat,
      trimMat,
      grilleMat,
      chromeMat,
      plateMat,
      tireMat,
      alloyFaceMat,
      glassMat,
      snowCapMat,
      headlightMat,
      taillightMat,
    ];
    // Pre-enable transparent=true with depthWrite=true (car meshes sit at renderOrder=3 above panorama/road)
    // so fading cars at entry/exit never triggers mid-frame WebGL shader recompilation stalls on mobile GPUs.
    for (let m = 0; m < fadeableSolidMats.length; m++) {
      fadeableSolidMats[m].transparent = true;
      fadeableSolidMats[m].depthWrite = true;
    }

    const variants = {} as Record<CourtyardCarStyleId, CarStyleVariantRig>;
    for (const style of COURTYARD_CAR_STYLES) {
      const variant = buildCarStyleVariant(style, sharedGeo, {
        bodyMat,
        trimMat,
        grilleMat,
        chromeMat,
        plateMat,
        glassMat,
        snowCapMat,
        tireMat,
        alloyFaceMat,
        headlightMat,
        taillightMat,
        headlightHaloMat,
        washMat,
        tailWashMat,
        tailHaloMat,
        cabinGlowMat,
        sprayMat,
        exhaustMat,
      });
      variant.group.visible = style.id === 'sedan';
      bodyBounceGroup.add(variant.group);
      variants[style.id] = variant;
    }

    group.add(root);
    pool.push({
      root,
      bodyBounceGroup,
      shadowMesh,
      shadowMat,
      bodyMat,
      trimMat,
      grilleMat,
      chromeMat,
      plateMat,
      tireMat,
      alloyFaceMat,
      glassMat,
      snowCapMat,
      headlightMat,
      taillightMat,
      fadeableSolidMats,
      headlightHaloMat,
      washMat,
      tailWashMat,
      tailHaloMat,
      cabinGlowMat,
      sprayMat,
      exhaustMat,
      variants,
      assignedCarId: -1,
      assignedStyle: 'sedan',
      assignedPaintIndex: -1,
      isFadingMode: false,
    });
  }

  // 4. Simulation State & Lighting Mood Synchronization
  const scheduler: CourtyardTrafficSchedulerState = createCourtyardTrafficState();
  let currentMood: CourtyardTrafficMood = 'lamp';
  let bloodMoonActive = false;
  let lightingProfile = resolveTrafficLightingProfile(currentMood, bloodMoonActive);
  const _mistColor = new THREE.Color(0x88a8d4);
  const _snowTmpColor = new THREE.Color();

  const applyMoodMaterials = () => {
    lightingProfile = resolveTrafficLightingProfile(currentMood, bloodMoonActive);
    const isBlood = bloodMoonActive && currentMood === 'twilight';

    // Harmonize the Nano Banana 3 snow-packed courtyard road & atmospheric depth haze directly per mood
    if (isBlood) {
      roadMat.color.setHex(0xb87482);
      roadMat.emissive.setHex(0x9a4c5c);
      roadMat.emissiveIntensity = 0.54;
      _mistColor.setHex(0x7c3a46);
    } else if (currentMood === 'daylight') {
      roadMat.color.setHex(0xf2f6fc);
      roadMat.emissive.setHex(0xdce6f4);
      roadMat.emissiveIntensity = 0.78;
      _mistColor.setHex(0xdce6f2);
    } else if (currentMood === 'twilight') {
      roadMat.color.setHex(0xa2a9d6);
      roadMat.emissive.setHex(0x7e88be);
      roadMat.emissiveIntensity = 0.56;
      _mistColor.setHex(0x747bb2);
    } else {
      // 'lamp': cohesive cobalt winter blue-hour snow with crisp photorealistic Nano Banana 3 tire-rut contrast
      roadMat.color.setHex(0xc2d6f0);
      roadMat.emissive.setHex(0x9cb8de);
      roadMat.emissiveIntensity = 0.62;
      _mistColor.setHex(0x88a8d4);
    }

    for (let i = 0; i < pool.length; i++) {
      const slot = pool[i];
      slot.snowCapMat.color.setHex(lightingProfile.carSnowCapHex);
      slot.snowCapMat.emissive.setHex(lightingProfile.carSnowCapHex);
      slot.snowCapMat.emissiveIntensity = currentMood === 'daylight' ? 0.16 : 0.04;

      if (slot.assignedPaintIndex >= 0) {
        const paint = COURTYARD_CAR_PAINTS[slot.assignedPaintIndex];
        _tmpColor.setHex(paint.bodyHex).multiplyScalar(lightingProfile.carBodyBrightness);
        if (isBlood) {
          _tmpColor.lerp(_bloodTintColor, 0.24);
        }
        slot.bodyMat.color.copy(_tmpColor);
        slot.bodyMat.emissive.copy(_tmpColor);
        slot.bodyMat.emissiveIntensity = currentMood === 'daylight' ? 0.24 : 0.18;
      }
    }
  };

  const setSlotFadeState = (slot: PooledCarSlot, opacity: number) => {
    const wantsFade = opacity < 0.992;
    slot.isFadingMode = wantsFade;
    const clampedOp = wantsFade ? clamp01(opacity) : 1.0;
    const keepDepth = !wantsFade || clampedOp > 0.35;
    for (let m = 0; m < slot.fadeableSolidMats.length; m++) {
      const mat = slot.fadeableSolidMats[m];
      mat.opacity = clampedOp;
      mat.depthWrite = keepDepth;
    }
  };

  const syncVisuals = (elapsedSec: number) => {
    const activeCount = scheduler.cars.length;
    const isBlood = bloodMoonActive && currentMood === 'twilight';

    for (let i = 0; i < pool.length; i++) {
      const slot = pool[i];
      if (i >= activeCount) {
        slot.root.visible = false;
        slot.assignedCarId = -1;
        continue;
      }

      const car = scheduler.cars[i];
      const style =
        COURTYARD_CAR_STYLES.find((s) => s.id === car.styleId) ?? COURTYARD_CAR_STYLES[0];
      const pose = evaluateCarWorldPose(
        car.progress,
        car.direction,
        car.laneOffset,
        style.wheelBase,
        car.turnaroundPhase,
      );
      if (pose.opacity <= 0.008) {
        slot.root.visible = false;
        continue;
      }

      slot.root.visible = true;

      // Reassign style & paint metadata when a new vehicle occupies this slot
      if (slot.assignedCarId !== car.id) {
        slot.assignedCarId = car.id;
        if (slot.assignedStyle !== car.styleId) {
          slot.variants[slot.assignedStyle].group.visible = false;
          slot.variants[car.styleId].group.visible = true;
          slot.assignedStyle = car.styleId;
        }
        if (slot.assignedPaintIndex !== car.paintIndex) {
          slot.assignedPaintIndex = car.paintIndex;
          const paint = COURTYARD_CAR_PAINTS[car.paintIndex];
          slot.bodyMat.metalness = paint.metallic;
          slot.bodyMat.roughness = paint.roughness + 0.10;
          slot.trimMat.color.setHex(paint.trimHex);
        }
      }

      // Apply mood brightness + winter blue-hour ambient sky bounce + subtle atmospheric distance haze
      const paint = COURTYARD_CAR_PAINTS[car.paintIndex];
      const hazeBlend = pose.atmosphericHaze * 0.48;
      _tmpColor.setHex(paint.bodyHex).multiplyScalar(lightingProfile.carBodyBrightness);
      if (isBlood) {
        _tmpColor.lerp(_bloodTintColor, 0.26);
      } else if (currentMood !== 'daylight') {
        _tmpColor.lerp(_winterBlueBounce, 0.14);
      }
      if (hazeBlend > 0.001) {
        _tmpColor.lerp(_mistColor, hazeBlend);
      }
      slot.bodyMat.color.copy(_tmpColor);
      slot.bodyMat.emissive.copy(_tmpColor);
      slot.bodyMat.emissiveIntensity =
        (currentMood === 'daylight' ? 0.22 : 0.15) + hazeBlend * 0.12;

      _snowTmpColor.setHex(lightingProfile.carSnowCapHex);
      if (hazeBlend > 0.001) {
        _snowTmpColor.lerp(_mistColor, hazeBlend * 0.72);
      }
      slot.snowCapMat.color.copy(_snowTmpColor);
      slot.snowCapMat.emissive.copy(_snowTmpColor);

      // Seamless entrance & vanishing-point fade (no hard pop-in or pop-out!)
      const fade = pose.opacity;
      setSlotFadeState(slot, fade);
      slot.shadowMat.opacity = 0.64 * fade * (1 - pose.atmosphericHaze * 0.42);

      // Position & orient along true two-axle curved-lane wheelbase with pure perspective scale
      slot.root.position.set(pose.x, pose.y + 0.014, pose.z);
      slot.root.rotation.order = 'YXZ';
      slot.root.rotation.y = pose.yaw;
      slot.root.rotation.x = pose.pitch;
      slot.root.rotation.z = 0;
      slot.root.scale.setScalar(pose.scale);

      // Realistic winter-road suspension bounce, centripetal cornering roll & braking pitch
      const bounceY = Math.sin(car.bouncePhase) * 0.0055 + Math.cos(car.bouncePhase * 1.7) * 0.0028;
      slot.bodyBounceGroup.position.y = bounceY;
      slot.bodyBounceGroup.rotation.z =
        car.bodyRollRad + Math.sin(car.bouncePhase * 0.6) * 0.008;
      slot.bodyBounceGroup.rotation.x = car.accelPitchRad;

      // Spin all 4 alloy wheels & steer front wheels smoothly into curves (Ackermann geometry)
      const variant = slot.variants[car.styleId];
      for (let w = 0; w < variant.wheels.length; w++) {
        variant.wheels[w].rotation.x = car.wheelSpinRad;
      }
      for (let f = 0; f < variant.frontSteerPivots.length; f++) {
        variant.frontSteerPivots[f].rotation.y = car.steerAngleRad;
      }

      // Mood-adapted headlights, forward & rear snow light wash, corner-braking taillights, spray & cold exhaust vapor
      const showNightBeams = lightingProfile.headlightPoolOpacity > 0.08;
      variant.headlightWashMesh.visible = showNightBeams;
      variant.taillightWashMesh.visible = showNightBeams || car.brakeIntensity > 0.15;

      const distanceAtten = 1 - pose.atmosphericHaze * 0.30;
      slot.washMat.opacity = lightingProfile.headlightPoolOpacity * fade * 0.80 * distanceAtten;
      slot.headlightHaloMat.opacity = (showNightBeams ? 0.62 : 0.14) * fade * distanceAtten;
      const brakeBoost = 1 + car.brakeIntensity * 0.52;
      slot.tailHaloMat.opacity = Math.min(
        1,
        lightingProfile.taillightHaloOpacity * brakeBoost * fade,
      );
      slot.tailWashMat.opacity = Math.min(
        0.58,
        lightingProfile.taillightHaloOpacity * 0.52 * brakeBoost * fade * distanceAtten,
      );
      slot.cabinGlowMat.opacity = lightingProfile.cabinGlowOpacity * fade * distanceAtten;

      const headlightHex = currentMood === 'daylight' ? 0xf6f8fc : 0xfff2ce;
      slot.headlightMat.color.setHex(headlightHex);
      slot.taillightMat.color.setHex(
        car.brakeIntensity > 0.25
          ? 0xff4030
          : currentMood === 'daylight'
            ? 0xb52420
            : 0xff3024,
      );

      const sprayPulse = 0.72 + Math.sin(elapsedSec * 7.5 + car.id * 2.1) * 0.28;
      slot.sprayMat.opacity =
        (currentMood === 'daylight' ? 0.20 : 0.14) * fade * distanceAtten * sprayPulse;
      for (let p = 0; p < variant.sprayPuffs.length; p++) {
        const s = 0.19 + p * 0.045 + Math.sin(elapsedSec * 6.0 + p + car.id) * 0.032;
        variant.sprayPuffs[p].scale.set(s * 1.35, s * 0.85, 1);
      }

      // Subtle rising winter cold-air exhaust vapor behind the tailpipe
      const halfL = style.length * 0.5;
      const halfW = style.width * 0.5;
      const baseY = style.groundClearance;
      slot.exhaustMat.opacity = (currentMood === 'daylight' ? 0.22 : 0.19) * fade * distanceAtten;
      for (let e = 0; e < variant.exhaustPuffs.length; e++) {
        const cycle = (elapsedSec * 1.45 + e / variant.exhaustPuffs.length + car.id * 0.37) % 1;
        const puff = variant.exhaustPuffs[e];
        puff.position.set(
          halfW * 0.52 + Math.sin(cycle * Math.PI * 2 + car.id) * 0.03,
          baseY + 0.04 + cycle * 0.24,
          -halfL - 0.10 - cycle * 0.42,
        );
        const es = (0.09 + cycle * 0.20) * (1 - cycle * 0.35);
        puff.scale.set(es * 1.25, es, 1);
      }
    }
  };

  applyMoodMaterials();
  syncVisuals(0);

  const update = (dt: number, elapsedSec: number) => {
    stepCourtyardTrafficState(scheduler, dt);
    syncVisuals(elapsedSec);
  };

  const setMood = (mood: CourtyardTrafficMood) => {
    currentMood = mood;
    if (mood !== 'twilight') {
      bloodMoonActive = false;
    }
    applyMoodMaterials();
  };

  const setBloodMoon = (active: boolean) => {
    bloodMoonActive = active && currentMood === 'twilight';
    applyMoodMaterials();
  };

  const advanceBySeconds = (seconds: number) => {
    const safeSec = Math.max(0, Math.min(120, seconds));
    const step = 0.05;
    let remaining = safeSec;
    while (remaining > 1e-4) {
      const dt = Math.min(step, remaining);
      stepCourtyardTrafficState(scheduler, dt);
      remaining -= dt;
    }
    syncVisuals(safeSec);
  };

  const getSnapshot = (): CourtyardTrafficSnapshot => {
    let backWindowCount = 0;
    let rightWindowCount = 0;
    let cornerCount = 0;
    for (const car of scheduler.cars) {
      if (car.zone === 'back-window') backWindowCount += 1;
      else if (car.zone === 'right-window' || car.zone === 'receding-far') rightWindowCount += 1;
      else if (car.zone === 'corner-turn') cornerCount += 1;
    }
    const lead = scheduler.cars[0];
    return {
      activeCount: scheduler.cars.length,
      backWindowCount,
      rightWindowCount,
      cornerCount,
      totalSpawned: scheduler.totalSpawned,
      leadCarId: lead ? lead.id : 0,
      leadCarZone: lead ? lead.zone : 'none',
    };
  };

  return {
    group,
    update,
    setMood,
    setBloodMoon,
    getSnapshot,
    advanceBySeconds,
    disposables,
  };
}
