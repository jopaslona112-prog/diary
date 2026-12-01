import * as THREE from 'three';
import {
  applyOwlPlumageShader,
  createNormalMapFromHeightCanvas,
  type OwlPlumageUniformHandle,
} from './owlPlumageShader';
import {
  computeOwlCameraLookAngles,
  createInitialOwlInteractionState,
  evaluateTwilightOwlPose,
  resetOwlBookIdle,
  stepOwlInteractionState,
  stepTwilightOwlState,
  triggerOwlInteraction,
  type OwlFlightStateData,
  type OwlInteractionKind,
  type OwlInteractionState,
  type OwlWingFlapSource,
  type TwilightOwlState,
} from './twilightOwlMath';

export interface TwilightOwlRig {
  group: THREE.Group;
  hitProxy: THREE.Mesh;
  setTwilightActive: (active: boolean) => void;
  setHoverState: (
    hovered: boolean,
    pointerYaw?: number,
    pointerPitch?: number,
    directHovered?: boolean,
  ) => void;
  setCameraPosition: (x: number, y: number, z: number) => void;
  notifyBookInteraction: () => void;
  isIdleAttentive: () => boolean;
  isWingFlapping: () => boolean;
  getWingFlapCount: () => number;
  getWingFlapSource: () => OwlWingFlapSource;
  triggerInteraction: () => Exclude<OwlInteractionKind, 'none'> | null;
  getInteractionCount: () => number;
  getActiveInteraction: () => OwlInteractionKind;
  update: (dt: number, elapsedSec: number, idleDt?: number) => TwilightOwlState;
  getState: () => TwilightOwlState;
  disposables: Array<{ dispose: () => void }>;
}

function createDeterministicRand(seed: number): () => number {
  let s = seed >>> 0 || 1337;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

/**
 * Generates a unified high-resolution (1024x512) seamless Snowy Owl head texture + bumpMap
 * mapped onto ONE sculpted head mesh (ZERO separate intersecting facial-disc slabs, ZERO clipping!).
 * Coordinate mapping matches `createSculptedSnowyHeadGeometry()`:
 *   - u = 0.5 (x = 512) is dead-center front (+Z), u in [0.5 - 0.25, 0.5 + 0.25] spans front hemisphere
 *   - v = 1.0 (y = 0) is crown zenith (+Y), v = 0.5 (y = 256) is eye/cheek equator, v = 0.0 (y = 512) is neck
 */
function createUnifiedSnowyHeadTextures(anisotropy: number): {
  albedo: THREE.CanvasTexture;
  height: THREE.CanvasTexture;
  normal: THREE.DataTexture;
} {
  const w = 1024;
  const h = 512;
  const rand = createDeterministicRand(7721);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 512;
  bumpCanvas.height = 256;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Soft natural snow-white to cool-pearl & warm-ivory feather shading (never clipped flat white)
  const baseGrad = ctx.createLinearGradient(0, 0, 0, h);
  baseGrad.addColorStop(0.0, '#f4f3f5');
  baseGrad.addColorStop(0.32, '#eeebe6');
  baseGrad.addColorStop(0.66, '#e7e0d8');
  baseGrad.addColorStop(0.86, '#dbd2c8');
  baseGrad.addColorStop(1.0, '#ccc1b6');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 512, 256);

  // 1. Silky micro-feather strands flowing softly over the entire rounded snowy head & cheeks
  for (let i = 0; i < 4200; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const len = 10 + rand() * 20;
    const sway = (rand() - 0.5) * 6;
    const bright = rand() > 0.42;
    ctx.strokeStyle = bright
      ? `rgba(255, 254, 252, ${0.42 + rand() * 0.26})`
      : `rgba(148, 136, 124, ${0.18 + rand() * 0.16})`;
    ctx.lineWidth = 1.1 + rand() * 0.9;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + sway, y + len);
    ctx.stroke();

    bCtx.strokeStyle = bright ? '#cccccc' : '#4a4a4a';
    bCtx.lineWidth = 1.1;
    bCtx.beginPath();
    bCtx.moveTo(x * 0.5, y * 0.5);
    bCtx.lineTo((x + sway) * 0.5, (y + len) * 0.5);
    bCtx.stroke();
  }

  // 2. Signature crisp tiny dark charcoal-umber crown speckles concentrated across forehead & dome
  for (let i = 0; i < 420; i++) {
    const t = Math.pow(rand(), 1.24);
    const y = 12 + t * (h * 0.29);
    const x = rand() * w;
    const rw = 2.4 + rand() * 3.0;
    const rh = 2.8 + rand() * 4.0;
    const alpha = (1 - t * 0.48) * (0.86 + rand() * 0.14);
    ctx.fillStyle = `rgba(20, 14, 10, ${alpha})`;
    ctx.beginPath();
    ctx.ellipse(x, y, rw, rh, (rand() - 0.5) * 0.45, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Complete 360° heart-shaped velvety snow-white acoustic facial disc centered at front (u = 0.5 -> cx = 512)
  //    Positioned slightly higher (cy = 0.488 * h, ry = 104) so the rounded chin point below the beak
  //    sits 100% cleanly ABOVE the neck & chest collar with ZERO occlusion or clipping!
  const cx = w * 0.5;
  const cy = h * 0.488;
  const rx = 144;
  const ry = 104;

  const traceHeartDisc = (c: CanvasRenderingContext2D, scaleX: number, scaleY: number) => {
    const sx = (nx: number) => cx + nx * rx * scaleX;
    const sy = (ny: number) => cy - ny * ry * scaleY;
    c.beginPath();
    c.moveTo(sx(0), sy(-0.88)); // rounded chin point visibly right beneath the dark hooked beak
    c.bezierCurveTo(sx(0.68), sy(-0.84), sx(1.03), sy(-0.18), sx(0.95), sy(0.46));
    c.bezierCurveTo(sx(0.85), sy(0.96), sx(0.28), sy(0.94), sx(0), sy(0.46)); // twin brow arches -> dip
    c.bezierCurveTo(sx(-0.28), sy(0.94), sx(-0.85), sy(0.96), sx(-0.95), sy(0.46));
    c.bezierCurveTo(sx(-1.03), sy(-0.18), sx(-0.68), sy(-0.84), sx(0), sy(-0.88));
    c.closePath();
  };

  // Soft warm ambient shadow contour immediately framing the outer heart ruff
  ctx.save();
  traceHeartDisc(ctx, 1.04, 1.04);
  ctx.strokeStyle = 'rgba(132, 108, 86, 0.28)';
  ctx.lineWidth = 14;
  ctx.stroke();

  // Clip inside heart disc to paint silky radiating white micro-feathers
  traceHeartDisc(ctx, 1.0, 1.0);
  ctx.clip();

  const discBg = ctx.createRadialGradient(cx, cy - 6, 12, cx, cy, rx * 1.08);
  discBg.addColorStop(0.0, '#fcfbf9');
  discBg.addColorStop(0.58, '#f3efe9');
  discBg.addColorStop(0.84, '#e5dcd0');
  discBg.addColorStop(1.0, '#d5c3ae');
  ctx.fillStyle = discBg;
  ctx.fillRect(cx - rx - 16, cy - ry - 16, (rx + 16) * 2, (ry + 16) * 2);

  // Dual parabolic radiating silky white facial feather barbs centered on left & right eye sockets
  // Eye centers at az = ±0.352 rad -> dx = ±57 px; polar y ≈ 238 px
  for (const side of [-1, 1] as const) {
    const ex = cx + side * 57;
    const ey = cy - 12;

    // Deep sculpted orbital shadow right around each eye (with subtle noble inner brow shadow!)
    const sockGrad = ctx.createRadialGradient(ex - side * 4, ey - 4, 14, ex, ey, 56);
    sockGrad.addColorStop(0.0, 'rgba(48, 30, 18, 0.58)');
    sockGrad.addColorStop(0.42, 'rgba(116, 90, 70, 0.26)');
    sockGrad.addColorStop(1.0, 'rgba(244, 240, 234, 0.0)');
    ctx.fillStyle = sockGrad;
    ctx.beginPath();
    ctx.arc(ex, ey, 56, 0, Math.PI * 2);
    ctx.fill();

    for (let a = 0; a < 280; a++) {
      const ang = (a / 280) * Math.PI * 2 + (rand() - 0.5) * 0.03;
      const r0 = 18;
      const r1 = 82 + rand() * 34;
      const isLight = a % 3 !== 0;
      ctx.strokeStyle = isLight
        ? `rgba(255, 254, 251, ${0.54 + rand() * 0.28})`
        : `rgba(140, 122, 104, ${0.24 + rand() * 0.16})`;
      ctx.lineWidth = 1.1 + rand() * 0.9;
      ctx.beginPath();
      ctx.moveTo(ex + Math.cos(ang) * r0, ey + Math.sin(ang) * r0);
      ctx.lineTo(ex + Math.cos(ang) * r1, ey + Math.sin(ang) * r1);
      ctx.stroke();

      bCtx.strokeStyle = isLight ? '#d6d6d6' : '#4a4a4a';
      bCtx.lineWidth = 1.0;
      bCtx.beginPath();
      bCtx.moveTo((ex + Math.cos(ang) * r0) * 0.5, (ey + Math.sin(ang) * r0) * 0.5);
      bCtx.lineTo((ex + Math.cos(ang) * r1) * 0.5, (ey + Math.sin(ang) * r1) * 0.5);
      bCtx.stroke();
    }
  }

  // Sculpted central vertical snow-white nasal ridge parting between the eyes down to the beak pocket
  const ridgeGrad = ctx.createLinearGradient(cx - 24, 0, cx + 24, 0);
  ridgeGrad.addColorStop(0.0, 'rgba(130, 112, 96, 0.0)');
  ridgeGrad.addColorStop(0.36, 'rgba(100, 80, 64, 0.34)');
  ridgeGrad.addColorStop(0.5, 'rgba(254, 252, 249, 0.92)');
  ridgeGrad.addColorStop(0.64, 'rgba(100, 80, 64, 0.34)');
  ridgeGrad.addColorStop(1.0, 'rgba(130, 112, 96, 0.0)');
  ctx.fillStyle = ridgeGrad;
  ctx.fillRect(cx - 24, cy - 64, 48, 128);

  // Fine inward-curving silky snow-white cheek bristles framing the dark beak pocket
  for (let i = 0; i < 120; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const bx = cx + side * (7 + rand() * 26);
    const by = cy + 6 + rand() * 44;
    ctx.strokeStyle = rand() > 0.36 ? 'rgba(255,254,252,0.85)' : 'rgba(90,74,60,0.40)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(bx - side * (6 + rand() * 10), by + 16 + rand() * 15);
    ctx.stroke();
  }
  ctx.restore();

  // 4. Delicate feathery double-ring heart ruff outline (warm golden-ochre + crisp dark-sepia rim)
  //    100% continuous & completely visible around brow arches, full cheeks, and rounded chin point!
  traceHeartDisc(ctx, 0.99, 0.99);
  ctx.strokeStyle = 'rgba(174, 112, 52, 0.92)';
  ctx.lineWidth = 8.5;
  ctx.stroke();

  traceHeartDisc(ctx, 1.008, 1.008);
  ctx.strokeStyle = 'rgba(48, 28, 14, 0.94)';
  ctx.lineWidth = 3.5;
  ctx.setLineDash([7, 3]);
  ctx.stroke();
  ctx.setLineDash([]);

  traceHeartDisc(ctx, 0.96, 0.96);
  ctx.strokeStyle = 'rgba(255, 253, 250, 0.76)';
  ctx.lineWidth = 4.0;
  ctx.stroke();

  // Raised heart ruff ridge on bump map
  bCtx.save();
  bCtx.scale(0.5, 0.5);
  traceHeartDisc(bCtx, 0.99, 0.99);
  bCtx.strokeStyle = '#f4f4f4';
  bCtx.lineWidth = 10;
  bCtx.stroke();
  bCtx.restore();

  const albedo = new THREE.CanvasTexture(canvas);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = THREE.RepeatWrapping;
  albedo.wrapT = THREE.ClampToEdgeWrapping;
  albedo.anisotropy = anisotropy;

  const height = new THREE.CanvasTexture(bumpCanvas);
  height.wrapS = THREE.RepeatWrapping;
  height.wrapT = THREE.ClampToEdgeWrapping;
  height.anisotropy = anisotropy;

  const normal = createNormalMapFromHeightCanvas(bumpCanvas, 2.2, true, anisotropy);

  return { albedo, height, normal };
}

/**
 * Generates high-resolution (1024x512) photorealistic Snowy Owl torso plumage albedo (SRGB) & bumpMap:
 *  - Upper 40% (neck & plush upper chest collar): lush pure snow-white downy plumage with silky vertical
 *    feather shading and soft under-chin ambient occlusion
 *  - Lower 60% (breast & belly): crisp, dense, tight wavy dark espresso-brown horizontal bars
 *    interwoven with silky white feather barbules.
 */
function createSnowyBodyTextures(anisotropy: number): {
  albedo: THREE.CanvasTexture;
  height: THREE.CanvasTexture;
  normal: THREE.DataTexture;
} {
  const w = 1024;
  const h = 512;
  const rand = createDeterministicRand(4217);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 512;
  bumpCanvas.height = 256;
  const bCtx = bumpCanvas.getContext('2d')!;

  const baseGrad = ctx.createLinearGradient(0, 0, 0, h);
  baseGrad.addColorStop(0.0, '#cfc7c2'); // soft natural ambient shadow tucked under the owl's chin
  baseGrad.addColorStop(0.14, '#f1efec');
  baseGrad.addColorStop(0.38, '#ede8e1');
  baseGrad.addColorStop(0.62, '#e3dcd3');
  baseGrad.addColorStop(0.86, '#d3c8bc');
  baseGrad.addColorStop(1.0, '#b5a699');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 512, 256);

  // 1. Lush vertical silky downy feather strands across the fluffy snow-white upper chest collar
  for (let i = 0; i < 4200; i++) {
    const x = rand() * w;
    const y = rand() * 255;
    const len = 18 + rand() * 34;
    const sway = (rand() - 0.5) * 7;
    const shade = rand();
    ctx.strokeStyle =
      shade > 0.42
        ? `rgba(255, 253, 250, ${0.44 + rand() * 0.30})`
        : `rgba(148, 136, 124, ${0.20 + rand() * 0.16})`;
    ctx.lineWidth = 1.2 + rand() * 1.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + sway, y + len * 0.5, x + sway * 0.6, y + len);
    ctx.stroke();

    bCtx.strokeStyle = shade > 0.48 ? '#d6d6d6' : '#4a4a4a';
    bCtx.lineWidth = 1.2;
    bCtx.beginPath();
    bCtx.moveTo(x * 0.5, y * 0.5);
    bCtx.lineTo((x + sway * 0.6) * 0.5, (y + len) * 0.5);
    bCtx.stroke();
  }

  // 2. Signature photo tight, crisp, wavy dark espresso-brown horizontal belly bars
  const barRows = 23;
  const startY = 206;
  const endY = 496;
  const rowPitch = (endY - startY) / barRows;

  for (let r = 0; r < barRows; r++) {
    const yBase = startY + r * rowPitch;
    const density = Math.min(1, Math.pow((r + 0.4) / 3.8, 1.15));
    const segments = 22;
    const segW = w / segments;

    for (let s = 0; s < segments; s++) {
      if (r < 2 && rand() > 0.45 + r * 0.3) continue;

      const x0 = s * segW + (r % 2) * (segW * 0.48) + (rand() - 0.5) * 9;
      const barLen = segW * (0.66 + rand() * 0.36) * (0.66 + 0.34 * density);
      const yOff = (rand() - 0.5) * 2.6;
      const arch = 2.6 + rand() * 2.8;
      const thick = (2.8 + rand() * 2.4) * (0.56 + 0.44 * density);

      ctx.strokeStyle = `rgba(96, 68, 44, ${0.38 * density})`;
      ctx.lineWidth = thick + 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x0, yBase + yOff + 1.0);
      ctx.quadraticCurveTo(x0 + barLen * 0.5, yBase + yOff + arch + 1.0, x0 + barLen, yBase + yOff + 1.0);
      ctx.stroke();

      ctx.strokeStyle = `rgba(26, 16, 10, ${(0.86 + rand() * 0.12) * density})`;
      ctx.lineWidth = thick;
      ctx.beginPath();
      ctx.moveTo(x0, yBase + yOff);
      ctx.quadraticCurveTo(x0 + barLen * 0.5, yBase + yOff + arch, x0 + barLen, yBase + yOff);
      ctx.stroke();

      if (x0 + barLen > w) {
        ctx.beginPath();
        ctx.moveTo(x0 - w, yBase + yOff);
        ctx.quadraticCurveTo(x0 - w + barLen * 0.5, yBase + yOff + arch, x0 - w + barLen, yBase + yOff);
        ctx.stroke();
      }

      bCtx.strokeStyle = '#dfdfdf';
      bCtx.lineWidth = 2.0;
      bCtx.beginPath();
      bCtx.moveTo(x0 * 0.5, (yBase + yOff - 2.0) * 0.5);
      bCtx.quadraticCurveTo((x0 + barLen * 0.5) * 0.5, (yBase + yOff + arch - 2.0) * 0.5, (x0 + barLen) * 0.5, (yBase + yOff - 2.0) * 0.5);
      bCtx.stroke();

      bCtx.strokeStyle = '#3a3a3a';
      bCtx.lineWidth = 1.6;
      bCtx.beginPath();
      bCtx.moveTo(x0 * 0.5, (yBase + yOff + 1.8) * 0.5);
      bCtx.quadraticCurveTo((x0 + barLen * 0.5) * 0.5, (yBase + yOff + arch + 1.8) * 0.5, (x0 + barLen) * 0.5, (yBase + yOff + 1.8) * 0.5);
      bCtx.stroke();
    }
  }

  // 3. Soft silky white chest-bib feather fringes overlapping the topmost bar transition
  for (let i = 0; i < 650; i++) {
    const x = rand() * w;
    const y = 182 + rand() * 44;
    const len = 18 + rand() * 24;
    ctx.strokeStyle = `rgba(250, 247, 243, ${0.34 + rand() * 0.34})`;
    ctx.lineWidth = 1.6 + rand() * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rand() - 0.5) * 5, y + len);
    ctx.stroke();
  }

  // 4. Fine snow-white barbule grain woven across the barred belly
  for (let i = 0; i < 3600; i++) {
    const px = rand() * w;
    const py = 205 + rand() * (h - 205);
    ctx.strokeStyle = `rgba(250, 246, 240, ${0.18 + rand() * 0.24})`;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + (rand() - 0.5) * 2.5, py + 7 + rand() * 9);
    ctx.stroke();
  }

  const albedo = new THREE.CanvasTexture(canvas);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = THREE.RepeatWrapping;
  albedo.wrapT = THREE.ClampToEdgeWrapping;
  albedo.anisotropy = anisotropy;

  const height = new THREE.CanvasTexture(bumpCanvas);
  height.wrapS = THREE.RepeatWrapping;
  height.wrapT = THREE.ClampToEdgeWrapping;
  height.anisotropy = anisotropy;

  const normal = createNormalMapFromHeightCanvas(bumpCanvas, 2.5, true, anisotropy);

  return { albedo, height, normal };
}

/**
 * Generates silky snow-white downy feather texture for the plump feathered snowshoe paws & blink eyelids.
 */
function createSnowyDownTextures(anisotropy: number): {
  albedo: THREE.CanvasTexture;
  height: THREE.CanvasTexture;
  normal: THREE.DataTexture;
} {
  const w = 256;
  const h = 256;
  const rand = createDeterministicRand(3109);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bCtx = bumpCanvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#eeebe6');
  grad.addColorStop(0.55, '#e3ddd6');
  grad.addColorStop(1.0, '#c7bdb2');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 1200; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const len = 10 + rand() * 18;
    const sway = (rand() - 0.5) * 4;
    const isBright = rand() > 0.42;
    ctx.strokeStyle = isBright
      ? `rgba(255, 253, 250, ${0.44 + rand() * 0.28})`
      : `rgba(136, 122, 110, ${0.24 + rand() * 0.18})`;
    ctx.lineWidth = 1.1 + rand() * 1.1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + sway, y + len);
    ctx.stroke();

    bCtx.strokeStyle = isBright ? '#d8d8d8' : '#424242';
    bCtx.lineWidth = 1.4;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + sway, y + len);
    bCtx.stroke();
  }

  const albedo = new THREE.CanvasTexture(canvas);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = THREE.RepeatWrapping;
  albedo.wrapT = THREE.RepeatWrapping;
  albedo.anisotropy = anisotropy;

  const height = new THREE.CanvasTexture(bumpCanvas);
  height.wrapS = THREE.RepeatWrapping;
  height.wrapT = THREE.RepeatWrapping;
  height.anisotropy = anisotropy;

  const normal = createNormalMapFromHeightCanvas(bumpCanvas, 2.2, true, anisotropy);

  return { albedo, height, normal };
}

/**
 * Generates photorealistic broad inner wing (scapulars + coverts + secondaries) texture matching
 * the exact painterly dappled Snowy Owl wing in the reference photo.
 */
function createSnowyInnerWingTextures(anisotropy: number): {
  albedo: THREE.CanvasTexture;
  height: THREE.CanvasTexture;
  normal: THREE.DataTexture;
} {
  const w = 512;
  const h = 512;
  const rand = createDeterministicRand(5531);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bCtx = bumpCanvas.getContext('2d')!;

  // u (x): 0 = shoulder, 1 = carpal wrist; v (y): canvas y=0 -> v=1 leading edge, y=h -> v=0 trailing edge
  const baseGrad = ctx.createLinearGradient(0, 0, w, h);
  baseGrad.addColorStop(0.0, '#f4f2ef');
  baseGrad.addColorStop(0.55, '#ece6de');
  baseGrad.addColorStop(0.85, '#e2d6c6');
  baseGrad.addColorStop(1.0, '#d2ba9e');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 256, 256);

  // 1. Broad barred trailing secondary flight feathers (y = 320..512)
  const secCount = 11;
  const secW = w / secCount;
  for (let i = 0; i < secCount; i++) {
    const sx = i * secW;
    const fGrad = ctx.createLinearGradient(sx, 0, sx + secW, 0);
    fGrad.addColorStop(0.0, '#c6a480');
    fGrad.addColorStop(0.18, '#f5f1ea');
    fGrad.addColorStop(0.82, '#ede6dc');
    fGrad.addColorStop(1.0, '#a6825e');
    ctx.fillStyle = fGrad;
    ctx.fillRect(sx, 316, secW, h - 316);

    for (const by of [356, 408, 462]) {
      ctx.fillStyle = 'rgba(26, 16, 10, 0.90)';
      ctx.beginPath();
      ctx.roundRect(sx + 4, by + (i % 2) * 6, secW - 8, 15, 5);
      ctx.fill();
    }

    ctx.strokeStyle = 'rgba(255, 253, 249, 0.88)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(sx + secW * 0.5, 316);
    ctx.lineTo(sx + secW * 0.5, h);
    ctx.stroke();

    bCtx.strokeStyle = '#343434';
    bCtx.lineWidth = 1.8;
    bCtx.beginPath();
    bCtx.moveTo(sx * 0.5, 158);
    bCtx.lineTo(sx * 0.5, 256);
    bCtx.stroke();
  }

  // 2. Overlapping scalloped snow-white covert feather rows with bold organic dark-espresso blotches
  const cols = 10;
  const rows = 7;
  const cw = w / cols;
  const ch = 345 / rows;

  for (let r = 0; r < rows; r++) {
    const cy = (r + 0.5) * ch;
    for (let c = 0; c < cols; c++) {
      const cx = (c + 0.5) * cw + (r % 2) * (cw * 0.45);
      const fx = cx + (rand() - 0.5) * 8;
      const fy = cy + (rand() - 0.5) * 7;
      const fw = cw * (0.74 + rand() * 0.22);
      const fh = ch * (0.70 + rand() * 0.16);
      const isCleanShoulder = c < 2 && r < 4;

      ctx.fillStyle = '#f5f2ed';
      ctx.beginPath();
      ctx.ellipse(fx, fy, fw, fh, (rand() - 0.5) * 0.14, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(132, 110, 88, 0.36)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(fx, fy, fw * 0.96, fh * 0.94, 0, 0.08 * Math.PI, 0.92 * Math.PI);
      ctx.stroke();

      if (!isCleanShoulder && rand() < 0.88) {
        const sc = 0.74 + rand() * 0.54;
        ctx.fillStyle = 'rgba(146, 98, 52, 0.48)';
        ctx.beginPath();
        ctx.ellipse(fx, fy + fh * 0.10, fw * 0.64 * sc, fh * 0.46 * sc, (rand() - 0.5) * 0.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = `rgba(24, 15, 9, ${0.88 + rand() * 0.10})`;
        ctx.beginPath();
        ctx.moveTo(fx - fw * 0.44 * sc, fy - fh * 0.16 * sc);
        ctx.quadraticCurveTo(fx, fy + fh * 0.38 * sc, fx + fw * 0.44 * sc, fy - fh * 0.12 * sc);
        ctx.quadraticCurveTo(fx + fw * 0.18 * sc, fy + fh * 0.48 * sc, fx, fy + fh * 0.52 * sc);
        ctx.quadraticCurveTo(fx - fw * 0.22 * sc, fy + fh * 0.46 * sc, fx - fw * 0.44 * sc, fy - fh * 0.16 * sc);
        ctx.closePath();
        ctx.fill();

        for (let k = 0; k < 3; k++) {
          ctx.fillStyle = k === 0 ? 'rgba(132, 88, 48, 0.64)' : 'rgba(30, 19, 11, 0.82)';
          ctx.beginPath();
          ctx.ellipse(
            fx + (rand() - 0.5) * fw * 0.85,
            fy + (rand() - 0.3) * fh * 0.8,
            3.4 + rand() * 4.4,
            1.7 + rand() * 2.5,
            (rand() - 0.5) * 0.9,
            0,
            Math.PI * 2,
          );
          ctx.fill();
        }
      }

      const bx = fx * 0.5;
      const by = fy * 0.5;
      const bGrad = bCtx.createRadialGradient(bx, by - 2, 1, bx, by, fw * 0.52);
      bGrad.addColorStop(0, '#e6e6e6');
      bGrad.addColorStop(0.75, '#909090');
      bGrad.addColorStop(1, '#343434');
      bCtx.fillStyle = bGrad;
      bCtx.beginPath();
      bCtx.ellipse(bx, by, fw * 0.48, fh * 0.46, 0, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  const albedo = new THREE.CanvasTexture(canvas);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.anisotropy = anisotropy;

  const height = new THREE.CanvasTexture(bumpCanvas);
  height.anisotropy = anisotropy;

  const normal = createNormalMapFromHeightCanvas(bumpCanvas, 2.8, false, anisotropy);
  return { albedo, height, normal };
}

/**
 * Generates crisp continuous outer primary hand-wing & tail texture with parallel white-and-warm-buff
 * flight feathers, distinct white rachis shafts, and bold dark espresso transverse bars.
 */
function createSnowyPrimaryFanTextures(anisotropy: number): {
  albedo: THREE.CanvasTexture;
  height: THREE.CanvasTexture;
  normal: THREE.DataTexture;
} {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bCtx = bumpCanvas.getContext('2d')!;

  const lanes = 7;
  const laneH = h / lanes;

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 256, 256);

  for (let l = 0; l < lanes; l++) {
    const ly = l * laneH;

    const tipGrad = ctx.createLinearGradient(0, ly, w, ly);
    tipGrad.addColorStop(0.0, '#f4f0ea');
    tipGrad.addColorStop(0.58, '#ede3d5');
    tipGrad.addColorStop(0.84, '#d9be9d');
    tipGrad.addColorStop(1.0, '#ae8256');
    ctx.fillStyle = tipGrad;
    ctx.fillRect(0, ly, w, laneH);

    const edgeGrad = ctx.createLinearGradient(0, ly, 0, ly + laneH);
    edgeGrad.addColorStop(0.0, 'rgba(130, 92, 56, 0.54)');
    edgeGrad.addColorStop(0.18, 'rgba(255, 255, 255, 0.0)');
    edgeGrad.addColorStop(0.82, 'rgba(255, 255, 255, 0.0)');
    edgeGrad.addColorStop(1.0, 'rgba(104, 70, 40, 0.62)');
    ctx.fillStyle = edgeGrad;
    ctx.fillRect(0, ly, w, laneH);

    const barXs = [0.16, 0.34, 0.52, 0.70, 0.87];
    for (let b = 0; b < barXs.length; b++) {
      const bx = (barXs[b] + (l % 2) * 0.025) * w;
      const bw = b === barXs.length - 1 ? 30 : 22;
      ctx.fillStyle = b >= 3 ? 'rgba(26, 16, 10, 0.92)' : 'rgba(34, 21, 13, 0.88)';
      ctx.beginPath();
      ctx.moveTo(bx - bw * 0.45, ly + 5);
      ctx.quadraticCurveTo(bx - bw * 0.15, ly + laneH * 0.5, bx - bw * 0.48, ly + laneH - 5);
      ctx.lineTo(bx + bw * 0.48, ly + laneH - 4);
      ctx.quadraticCurveTo(bx + bw * 0.75, ly + laneH * 0.5, bx + bw * 0.45, ly + 4);
      ctx.closePath();
      ctx.fill();
    }

    ctx.strokeStyle = 'rgba(255, 253, 249, 0.92)';
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.moveTo(0, ly + laneH * 0.5);
    ctx.lineTo(w, ly + laneH * 0.5);
    ctx.stroke();

    bCtx.strokeStyle = '#303030';
    bCtx.lineWidth = 2.4;
    bCtx.beginPath();
    bCtx.moveTo(0, ly * 0.5);
    bCtx.lineTo(256, ly * 0.5);
    bCtx.stroke();

    bCtx.strokeStyle = '#dcdcdc';
    bCtx.lineWidth = 2.0;
    bCtx.beginPath();
    bCtx.moveTo(0, (ly + laneH * 0.5) * 0.5);
    bCtx.lineTo(256, (ly + laneH * 0.5) * 0.5);
    bCtx.stroke();
  }

  const albedo = new THREE.CanvasTexture(canvas);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.anisotropy = anisotropy;

  const height = new THREE.CanvasTexture(bumpCanvas);
  height.anisotropy = anisotropy;

  const normal = createNormalMapFromHeightCanvas(bumpCanvas, 2.4, false, anisotropy);
  return { albedo, height, normal };
}

/**
 * Generates ONE unified photorealistic glossy eyeball texture + selective iris-only emissiveMap
 * (pure obsidian jet-black pupil encircled by vivid fiery burnt-orange striated iris & sky glint).
 */
function createUnifiedOwlEyeTextures(anisotropy: number): {
  albedo: THREE.CanvasTexture;
  emissive: THREE.CanvasTexture;
} {
  const size = 256;
  const c = size * 0.5;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const emCanvas = document.createElement('canvas');
  emCanvas.width = size;
  emCanvas.height = size;
  const eCtx = emCanvas.getContext('2d')!;

  ctx.fillStyle = '#090504';
  ctx.fillRect(0, 0, size, size);

  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, size, size);

  const irisR = size * 0.455;
  const pupilR = size * 0.312;

  const irisGrad = ctx.createRadialGradient(c, c, pupilR * 0.92, c, c, irisR);
  irisGrad.addColorStop(0.0, '#ffbd24');
  irisGrad.addColorStop(0.32, '#ff6804');
  irisGrad.addColorStop(0.74, '#dc3500');
  irisGrad.addColorStop(0.92, '#4a1202');
  irisGrad.addColorStop(1.0, '#0a0402');
  ctx.fillStyle = irisGrad;
  ctx.beginPath();
  ctx.arc(c, c, irisR, 0, Math.PI * 2);
  ctx.fill();

  const emGrad = eCtx.createRadialGradient(c, c, pupilR * 0.95, c, c, irisR);
  emGrad.addColorStop(0.0, '#ffbe30');
  emGrad.addColorStop(0.40, '#ff6806');
  emGrad.addColorStop(0.80, '#d83600');
  emGrad.addColorStop(1.0, '#000000');
  eCtx.fillStyle = emGrad;
  eCtx.beginPath();
  eCtx.arc(c, c, irisR, 0, Math.PI * 2);
  eCtx.fill();

  for (let i = 0; i < 84; i++) {
    const ang = (i / 84) * Math.PI * 2;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255, 214, 92, 0.50)' : 'rgba(98, 16, 0, 0.50)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(ang) * pupilR, c + Math.sin(ang) * pupilR);
    ctx.lineTo(c + Math.cos(ang) * (irisR * 0.94), c + Math.sin(ang) * (irisR * 0.94));
    ctx.stroke();
  }

  // Deep glossy obsidian jet-black pupil
  ctx.fillStyle = '#020203';
  ctx.beginPath();
  ctx.arc(c, c, pupilR, 0, Math.PI * 2);
  ctx.fill();

  eCtx.fillStyle = '#000000';
  eCtx.beginPath();
  eCtx.arc(c, c, pupilR * 0.98, 0, Math.PI * 2);
  eCtx.fill();

  // Razor-crisp curved winter-sky catchlight + delicate lower-right warm reflection
  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.beginPath();
  ctx.ellipse(c - 22, c - 24, 10.5, 7.2, -0.55, 0, Math.PI * 2);
  ctx.fill();

  eCtx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  eCtx.beginPath();
  eCtx.ellipse(c - 22, c - 24, 9.5, 6.5, -0.55, 0, Math.PI * 2);
  eCtx.fill();

  ctx.fillStyle = 'rgba(255, 224, 180, 0.50)';
  ctx.beginPath();
  ctx.arc(c + 24, c + 24, 4.2, 0, Math.PI * 2);
  ctx.fill();

  const albedo = new THREE.CanvasTexture(canvas);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.anisotropy = anisotropy;

  const emissive = new THREE.CanvasTexture(emCanvas);
  emissive.colorSpace = THREE.SRGBColorSpace;
  emissive.anisotropy = anisotropy;

  return { albedo, emissive };
}

/**
 * Generates a HOLLOW RING warm fiery-orange twilight eye glow sprite (alpha = 0 over pupil).
 */
function createOwlEyeRingGlowTexture(): THREE.CanvasTexture {
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size * 0.5;

  const grad = ctx.createRadialGradient(c, c, size * 0.16, c, c, c);
  grad.addColorStop(0.0, 'rgba(255, 110, 10, 0.0)');
  grad.addColorStop(0.28, 'rgba(255, 118, 12, 0.03)');
  grad.addColorStop(0.46, 'rgba(255, 128, 16, 0.56)');
  grad.addColorStop(0.70, 'rgba(232, 74, 4, 0.20)');
  grad.addColorStop(1.0, 'rgba(200, 48, 2, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds ONE unified, seamlessly sculpted Snowy Owl cranium with exact parametric UV alignment
 * (`u = 0.5` -> exact front `+Z` face, `v = 1` -> top crown `+Y`), sculpted twin concave eye cups,
 * central snow-white nasal ridge, full plush cheeks, and smooth rounded snowy dome (ZERO ear tufts!).
 */
function createSculptedSnowyHeadGeometry(): THREE.BufferGeometry {
  const segU = 48;
  const segV = 36;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = 1 - iv / segV;
    const pol = (iv / segV) * Math.PI;
    const sinP = Math.sin(pol);
    const cosP = Math.cos(pol);

    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const az = (u - 0.5) * Math.PI * 2;
      const sinA = Math.sin(az);
      const cosA = Math.cos(az);

      let x = sinP * sinA * 0.118;
      let y = cosP * 0.108;
      let z = sinP * cosA * 0.114;

      const lowerCheek = y < 0 ? 1 + Math.min(0.10, -y * 0.95) : 1;
      const crownSoft = y > 0.060 ? 1 - (y - 0.060) * 0.88 : 1;
      x *= lowerCheek;
      y *= crownSoft;
      z *= lowerCheek;

      // Front acoustic heart-disc subtle contour & sculpted eye socket cups
      if (cosA > 0.25 && sinP > 0.25) {
        const frontFace = Math.pow(Math.max(0, cosA - 0.25) / 0.75, 1.3);
        const vertMask = Math.exp(-Math.pow((y - 0.002) / 0.076, 2));
        z -= frontFace * vertMask * 0.008;

        // Twin concave eye socket cups centered at az = ±0.352 rad, pol = 1.46
        const dLeft = Math.pow(az + 0.352, 2) + Math.pow((pol - 1.46) * 1.05, 2);
        const dRight = Math.pow(az - 0.352, 2) + Math.pow((pol - 1.46) * 1.05, 2);
        const eyeSockets = -0.011 * (Math.exp(-dLeft / 0.040) + Math.exp(-dRight / 0.040));
        z += eyeSockets;

        // Raised snow-white vertical nasal bridge descending cleanly toward beak
        const nasalRidge = Math.exp(-Math.pow(az / 0.13, 2)) * Math.exp(-Math.pow((pol - 1.52) / 0.34, 2)) * 0.0085;
        z += nasalRidge;
      }

      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  const stride = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * stride + iu;
      const b = (iv + 1) * stride + iu;
      const c = (iv + 1) * stride + (iu + 1);
      const d = iv * stride + (iu + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds ONE sleek, gracefully tapered Snowy Owl torso whose upper neck tapers smoothly inward
 * and slightly backward (-Z) so it NEVER pokes through or cuts off the bottom chin of the head's
 * heart-shaped facial disc!
 */
function createSculptedSnowyTorsoGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.002, 0.020),
    new THREE.Vector2(0.058, 0.048),
    new THREE.Vector2(0.094, 0.104),
    new THREE.Vector2(0.112, 0.174), // sleek barred belly
    new THREE.Vector2(0.118, 0.238), // lush pure-white upper chest collar (below chin!)
    new THREE.Vector2(0.108, 0.286), // plush continuous side shoulders flowing smoothly into lower head
    new THREE.Vector2(0.088, 0.324),
    new THREE.Vector2(0.002, 0.340),
  ];
  const geo = new THREE.LatheGeometry(pts, 44);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const chestWeight = Math.exp(-Math.pow((y - 0.232) / 0.075, 2));
    const lowerWeight = Math.exp(-Math.pow((y - 0.112) / 0.078, 2));
    // Keep front upper neck recessed behind the head's heart chin so zero clipping ever occurs!
    const neckRecess = y > 0.248 ? ((y - 0.248) / 0.092) * 0.024 : 0;
    const frontFactor = z > 0 ? z / 0.118 : 0;
    const backFactor = z < 0 ? -z / 0.118 : 0;
    const nz = z * 1.04 + chestWeight * frontFactor * 0.014 - lowerWeight * backFactor * 0.012 - neckRecess;
    const nx = x * (0.98 + chestWeight * 0.04);
    pos.setXYZ(i, nx, y, nz);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a BROAD, deeply cambered, closed avian INNER WING (scapulars + coverts + secondaries)
 * with strictly outward-facing normals for both right (`side = 1`) and left (`side = -1`) wings
 * (ZERO negative-scale normal/tangent inversion artifacts!).
 */
function createInnerWingGeometry(side: 1 | -1): THREE.BufferGeometry {
  const segU = 22;
  const segV = 16;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const evalPt = (u: number, v: number, isTop: boolean): [number, number, number] => {
    const span = 0.255;
    const x = side * u * span;

    // Broad, authentic owl wing chord (rounded leading shoulder + deep scalloped secondary rear chord)
    const leadZ = 0.090 * Math.sin(Math.pow(u, 0.52) * Math.PI * 0.88 + 0.28);
    const trailZ = -0.152 * Math.sin(Math.pow(u, 0.62) * Math.PI * 0.90 + 0.34);
    const z = trailZ + (leadZ - trailZ) * v;

    // Deep body-hugging concave flank curvature + smooth shoulder tuck at u=0 (ZERO floating gap!)
    const chordArch = Math.sin(v * Math.PI);
    const spanArch = Math.sin(u * Math.PI * 0.88 + 0.14);
    const shoulderTuck = -Math.pow(1 - u, 2.6) * 0.024;
    const tipWrap = -u * u * 0.020;
    const camberY = chordArch * spanArch * 0.046 + shoulderTuck + tipWrap;

    const leadThick = Math.pow(v, 0.65) * Math.sin(v * Math.PI);
    const thickness = leadThick * (0.015 * (1 - u * 0.44) + 0.0026);
    const y = camberY + (isTop ? thickness : -thickness * 0.48);

    return [x, y, z];
  };

  for (let iu = 0; iu <= segU; iu++) {
    const u = iu / segU;
    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      const [x, y, z] = evalPt(u, v, true);
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }
  const stride = segV + 1;
  // Top surface outward normal = +Y (for side=1: (+Z)x(+X)=+Y -> (a,d,b); for side=-1: (-X)x(+Z)=+Y -> (a,b,d))
  for (let iu = 0; iu < segU; iu++) {
    for (let iv = 0; iv < segV; iv++) {
      const a = iu * stride + iv;
      const b = (iu + 1) * stride + iv;
      const c = (iu + 1) * stride + (iv + 1);
      const d = iu * stride + (iv + 1);
      if (side === 1) {
        indices.push(a, d, b, b, d, c);
      } else {
        indices.push(a, b, d, b, c, d);
      }
    }
  }

  const baseOffset = (segU + 1) * (segV + 1);
  for (let iu = 0; iu <= segU; iu++) {
    const u = iu / segU;
    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      const [x, y, z] = evalPt(u, v, false);
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }
  // Bottom surface outward normal = -Y
  for (let iu = 0; iu < segU; iu++) {
    for (let iv = 0; iv < segV; iv++) {
      const a = baseOffset + iu * stride + iv;
      const b = baseOffset + (iu + 1) * stride + iv;
      const c = baseOffset + (iu + 1) * stride + (iv + 1);
      const d = baseOffset + iu * stride + (iv + 1);
      if (side === 1) {
        indices.push(a, b, d, b, c, d);
      } else {
        indices.push(a, d, b, b, d, c);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds ONE broad, gracefully rounded, closed 3D OUTER PRIMARY HAND-WING BLADE with strictly
 * outward-facing normals for both right (`side = 1`) and left (`side = -1`) wings, subtly stepped
 * beneath the inner covert lip at its root so coverts imbricate cleanly over primaries (ZERO clipping!).
 */
function createOuterPrimaryFanGeometry(side: 1 | -1): THREE.BufferGeometry {
  const segU = 20;
  const segV = 18;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const evalPt = (u: number, v: number, isTop: boolean): [number, number, number] => {
    const roundTip = Math.sin(v * Math.PI * 0.85 + 0.18);
    const pinionNotch = Math.pow(u, 2.8) * Math.sin(v * Math.PI * 5.0) * 0.014;
    const x = side * (-0.062 + u * (0.264 + roundTip * 0.066) + pinionNotch);

    const leadZ = 0.078 * (1 - Math.pow(u, 1.45) * 0.84);
    const trailZ = -0.146 * Math.sin((1 - u * 0.84) * Math.PI * 0.62 + 0.14);
    const z = trailZ + (leadZ - trailZ) * v;

    // Gentle avian downward tip camber + anatomical ventral step beneath inner covert overlap zone
    const chordArch = Math.sin(v * Math.PI);
    const rootUnderStep = -0.0085 * Math.pow(Math.max(0, 1 - u / 0.34), 1.6);
    const camberY = chordArch * (1 - u * 0.55) * 0.025 - u * u * 0.028 + rootUnderStep;
    const thickness = chordArch * (0.0068 * (1 - u * 0.72) + 0.0014);
    const y = camberY + (isTop ? thickness : -thickness * 0.45);

    return [x, y, z];
  };

  for (let iu = 0; iu <= segU; iu++) {
    const u = iu / segU;
    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      const [x, y, z] = evalPt(u, v, true);
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }
  const stride = segV + 1;
  for (let iu = 0; iu < segU; iu++) {
    for (let iv = 0; iv < segV; iv++) {
      const a = iu * stride + iv;
      const b = (iu + 1) * stride + iv;
      const c = (iu + 1) * stride + (iv + 1);
      const d = iu * stride + (iv + 1);
      if (side === 1) {
        indices.push(a, d, b, b, d, c);
      } else {
        indices.push(a, b, d, b, c, d);
      }
    }
  }

  const baseOffset = (segU + 1) * (segV + 1);
  for (let iu = 0; iu <= segU; iu++) {
    const u = iu / segU;
    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      const [x, y, z] = evalPt(u, v, false);
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }
  for (let iu = 0; iu < segU; iu++) {
    for (let iv = 0; iv < segV; iv++) {
      const a = baseOffset + iu * stride + iv;
      const b = baseOffset + (iu + 1) * stride + iv;
      const c = baseOffset + (iu + 1) * stride + (iv + 1);
      const d = baseOffset + iu * stride + (iv + 1);
      if (side === 1) {
        indices.push(a, b, d, b, c, d);
      } else {
        indices.push(a, d, b, b, d, c);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an individual sleek barred snow-white & warm-buff tail rectrix feather extending downward (-Y).
 */
function createTailRectrixGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.023, 0);
  shape.quadraticCurveTo(-0.034, -0.130, -0.027, -0.230);
  shape.quadraticCurveTo(0, -0.258, 0.027, -0.230);
  shape.quadraticCurveTo(0.034, -0.130, 0.023, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.0028,
    bevelEnabled: true,
    bevelThickness: 0.0008,
    bevelSize: 0.0010,
    bevelSegments: 1,
  });

  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const spanX = Math.max(1e-4, bb.max.x - bb.min.x);
  const spanY = Math.max(1e-4, bb.max.y - bb.min.y);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const uLen = (bb.max.y - pos.getY(i)) / spanY;
    const vWid = ((pos.getX(i) - bb.min.x) / spanX) / 7;
    uv.setXY(i, uLen, vWid);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a sleek, organically hooked glossy dark-horn raptor talon curling gently downward
 * into the smooth snowy streetlamp pillow.
 */
function createCurvedTalonGeometry(): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.005, 0),
    new THREE.Vector3(0, 0.002, 0.011),
    new THREE.Vector3(0, -0.008, 0.016),
    new THREE.Vector3(0, -0.017, 0.009),
  ]);
  const geo = new THREE.TubeGeometry(curve, 12, 0.0048, 8, false);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vy = pos.getY(i);
    const t = Math.max(0, Math.min(1, (0.005 - vy) / 0.022));
    const taper = 1 - t * 0.78;
    pos.setX(i, pos.getX(i) * taper);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds ONE unified smooth front-facing eyeball where planar UV maps (0.5, 0.5) dead-center onto
 * the front (+Z) obsidian pupil pole (ZERO floating discs, ZERO z-fighting!).
 */
function createUnifiedEyeballGeometry(radius: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(radius, 24, 18);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    pos.setZ(i, vz * 0.64);
    const u = vz >= 0 ? 0.5 + vx / (radius * 2.02) : 0.02;
    const v = vz >= 0 ? 0.5 + vy / (radius * 2.02) : 0.02;
    uv.setXY(i, u, v);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Assembles the photorealistic interactive Snowy Owl with zero mesh/texture overlap & broad natural wings:
 *  - Unified sculpted snowy-white head (`1024x512` crown speckles + complete 360° heart facial disc
 *    sitting 100% cleanly above the tapered neck collar -> ZERO chin clipping or texture bleed!)
 *  - Unified glossy 3D eyeballs (vivid fiery burnt-orange iris + pure obsidian jet-black pupil +
 *    selective iris-only twilight glow -> ZERO floating pupil discs or eyelid clipping!)
 *  - Unified seamless sleek teardrop torso (`1024x512` lush snow-white upper chest collar fading
 *    organically into crisp tight dark espresso belly bars!)
 *  - Broad, deeply cambered continuous two-jointed owl wings (flush shoulder tuck hugging the flank
 *    when perched, and wide, arched, majestically broad ~1.1m snowy owl wingspan on `wing-stretch` & flight!)
 *  - Extra-fluffy snow-white feathered paws gripping the smooth snow pillow with hooked dark talons
 *  - Full live gaze tracking + deterministic interactive click reactions (`hoot`, `wing-stretch`, `curious-tilt`)
 */
export function createTwilightOwlRig(anisotropy: number = 4): TwilightOwlRig {
  const group = new THREE.Group();
  group.name = 'twilight-courtyard-owl';
  group.visible = false;

  const maxAniso = Math.max(1, anisotropy);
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

  const { albedo: headTex, height: headHeightTex, normal: headNormalTex } =
    createUnifiedSnowyHeadTextures(maxAniso);
  trackTex(headTex);
  trackTex(headHeightTex);
  trackTex(headNormalTex);

  const { albedo: bodyTex, height: bodyHeightTex, normal: bodyNormalTex } =
    createSnowyBodyTextures(maxAniso);
  trackTex(bodyTex);
  trackTex(bodyHeightTex);
  trackTex(bodyNormalTex);

  const { albedo: downTex, height: downHeightTex, normal: downNormalTex } =
    createSnowyDownTextures(maxAniso);
  trackTex(downTex);
  trackTex(downHeightTex);
  trackTex(downNormalTex);

  const { albedo: innerWingTex, height: innerWingHeightTex, normal: innerWingNormalTex } =
    createSnowyInnerWingTextures(maxAniso);
  trackTex(innerWingTex);
  trackTex(innerWingHeightTex);
  trackTex(innerWingNormalTex);

  const { albedo: primaryFanTex, height: primaryFanHeightTex, normal: primaryFanNormalTex } =
    createSnowyPrimaryFanTextures(maxAniso);
  trackTex(primaryFanTex);
  trackTex(primaryFanHeightTex);
  trackTex(primaryFanNormalTex);

  const { albedo: eyeAlbedoTex, emissive: eyeEmissiveTex } =
    createUnifiedOwlEyeTextures(maxAniso);
  trackTex(eyeAlbedoTex);
  trackTex(eyeEmissiveTex);

  const eyeGlowTex = trackTex(createOwlEyeRingGlowTexture());

  const plumageUniformHandles: OwlPlumageUniformHandle[] = [];

  const headPlumageMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: headTex,
      normalMap: headNormalTex,
      normalScale: new THREE.Vector2(0.95, 0.95),
      emissive: new THREE.Color(0x4c5264),
      emissiveIntensity: 0.14,
      roughness: 0.88,
      metalness: 0.0,
      fog: false,
    }),
  );
  plumageUniformHandles.push(applyOwlPlumageShader(headPlumageMat, 'head', headHeightTex));

  const bodyPlumageMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: bodyTex,
      normalMap: bodyNormalTex,
      normalScale: new THREE.Vector2(1.08, 1.08),
      emissive: new THREE.Color(0x484d5e),
      emissiveIntensity: 0.13,
      roughness: 0.90,
      metalness: 0.0,
      fog: false,
    }),
  );
  plumageUniformHandles.push(applyOwlPlumageShader(bodyPlumageMat, 'torso', bodyHeightTex));

  const snowDownMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: downTex,
      normalMap: downNormalTex,
      normalScale: new THREE.Vector2(0.96, 0.96),
      emissive: new THREE.Color(0x494e5e),
      emissiveIntensity: 0.13,
      roughness: 0.92,
      metalness: 0.0,
      fog: false,
    }),
  );
  plumageUniformHandles.push(applyOwlPlumageShader(snowDownMat, 'down', downHeightTex));

  // Inner covert wing layers strictly above the outer primary root via polygonOffset + custom shader
  const innerWingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: innerWingTex,
      normalMap: innerWingNormalTex,
      normalScale: new THREE.Vector2(1.15, 1.15),
      emissive: new THREE.Color(0x474c5c),
      emissiveIntensity: 0.13,
      roughness: 0.87,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      fog: false,
    }),
  );
  plumageUniformHandles.push(applyOwlPlumageShader(innerWingMat, 'innerWing', innerWingHeightTex));

  const primaryWingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: primaryFanTex,
      normalMap: primaryFanNormalTex,
      normalScale: new THREE.Vector2(1.02, 1.02),
      emissive: new THREE.Color(0x444958),
      emissiveIntensity: 0.12,
      roughness: 0.85,
      metalness: 0.01,
      fog: false,
    }),
  );
  plumageUniformHandles.push(
    applyOwlPlumageShader(primaryWingMat, 'primaryWing', primaryFanHeightTex),
  );

  const tailRectrixMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: primaryFanTex,
      normalMap: primaryFanNormalTex,
      normalScale: new THREE.Vector2(0.95, 0.95),
      emissive: new THREE.Color(0x424654),
      emissiveIntensity: 0.12,
      roughness: 0.86,
      metalness: 0.01,
      fog: false,
    }),
  );
  plumageUniformHandles.push(applyOwlPlumageShader(tailRectrixMat, 'tail', primaryFanHeightTex));

  const slateBeakMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1d2128,
      emissive: new THREE.Color(0x0b0d12),
      emissiveIntensity: 0.14,
      roughness: 0.22,
      metalness: 0.24,
      fog: false,
    }),
  );

  const darkEyelinerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0b0604,
      emissive: new THREE.Color(0x040201),
      emissiveIntensity: 0.08,
      roughness: 0.42,
      metalness: 0.06,
      polygonOffset: true,
      polygonOffsetFactor: -1.5,
      polygonOffsetUnits: -1.5,
      fog: false,
    }),
  );

  const eyeballMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: eyeAlbedoTex,
      emissive: new THREE.Color(0xff9a28),
      emissiveMap: eyeEmissiveTex,
      emissiveIntensity: 1.05,
      roughness: 0.06,
      metalness: 0.12,
      fog: false,
    }),
  );

  const eyeHaloMat = trackMat(
    new THREE.SpriteMaterial({
      map: eyeGlowTex,
      color: 0xff7008,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    }),
  );

  const owlModel = new THREE.Group();
  owlModel.scale.setScalar(1.24);
  group.add(owlModel);

  const hitProxy = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.24, 0.22, 0.60, 12)),
    trackMat(new THREE.MeshBasicMaterial({ visible: false })),
  );
  hitProxy.position.set(0, 0.29, 0.02);
  hitProxy.name = 'TwilightOwlHitProxy';
  hitProxy.visible = false;
  group.add(hitProxy);

  // =========================================================================
  // 1. EXTRA-FLUFFY TEXTURED SNOW-WHITE FEATHERED PAWS & HOOKED DARK TALONS
  // =========================================================================
  const tarsusGeo = trackGeo(new THREE.SphereGeometry(0.042, 16, 12));
  const fluffyToeGeo = trackGeo(new THREE.CapsuleGeometry(0.017, 0.030, 6, 10));
  const curvedTalonGeo = trackGeo(createCurvedTalonGeometry());

  const frontClawPivots: THREE.Group[] = [];
  const rearClawPivots: THREE.Group[] = [];

  for (const side of [-1, 1] as const) {
    const legGroup = new THREE.Group();
    legGroup.position.set(side * 0.046, 0.016, side === 1 ? 0.022 : 0.012);
    legGroup.rotation.y = side * 0.16;

    const tarsus = new THREE.Mesh(tarsusGeo, snowDownMat);
    tarsus.position.set(0, 0.032, -0.004);
    tarsus.scale.set(0.96, 1.02, 1.12);
    legGroup.add(tarsus);

    for (const spread of [-0.46, 0, 0.46]) {
      const toePivot = new THREE.Group();
      toePivot.rotation.y = spread;
      legGroup.add(toePivot);

      const toeMesh = new THREE.Mesh(fluffyToeGeo, snowDownMat);
      toeMesh.rotation.x = Math.PI * 0.52;
      toeMesh.scale.set(1.06, 1.0, 0.86);
      toeMesh.position.set(0, 0.006, 0.020);
      toePivot.add(toeMesh);

      const clawPivot = new THREE.Group();
      clawPivot.position.set(0, 0.002, 0.032);
      clawPivot.add(new THREE.Mesh(curvedTalonGeo, slateBeakMat));
      toePivot.add(clawPivot);
      frontClawPivots.push(clawPivot);
    }

    const halluxPivot = new THREE.Group();
    halluxPivot.rotation.y = Math.PI;
    legGroup.add(halluxPivot);

    const halluxToe = new THREE.Mesh(fluffyToeGeo, snowDownMat);
    halluxToe.rotation.x = Math.PI * 0.52;
    halluxToe.scale.set(0.86, 0.82, 0.82);
    halluxToe.position.set(0, 0.006, 0.015);
    halluxPivot.add(halluxToe);

    const rearClaw = new THREE.Group();
    rearClaw.position.set(0, 0.002, 0.024);
    rearClaw.add(new THREE.Mesh(curvedTalonGeo, slateBeakMat));
    halluxPivot.add(rearClaw);
    rearClawPivots.push(rearClaw);

    owlModel.add(legGroup);
  }

  // =========================================================================
  // 2. UNIFIED SEAMLESS SNOWY TORSO (TAPERED NECK -> ZERO CHIN PENETRATION!)
  // =========================================================================
  const torsoGroup = new THREE.Group();
  owlModel.add(torsoGroup);

  const bodyMesh = new THREE.Mesh(
    trackGeo(createSculptedSnowyTorsoGeometry()),
    bodyPlumageMat,
  );
  torsoGroup.add(bodyMesh);

  // =========================================================================
  // 3. ARTICULATED 5-FEATHER BARRED SNOWY & WARM-BUFF TAIL FAN
  // =========================================================================
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0.010, 0.092, -0.068);
  tailPivot.rotation.x = -0.22;
  torsoGroup.add(tailPivot);

  const tailRectrixGeo = trackGeo(createTailRectrixGeometry());
  const tailFeathers: Array<{ mesh: THREE.Mesh; idx: number }> = [];
  for (const idx of [-2, -1, 0, 1, 2]) {
    const feather = new THREE.Mesh(tailRectrixGeo, tailRectrixMat);
    // Cleanly imbricated Z spacing (> feather thickness) eliminates tail feather intersection
    feather.position.set(idx * 0.013, 0, -Math.abs(idx) * 0.0054 + idx * 0.0007);
    const lenScale = 1 - Math.abs(idx) * 0.05;
    feather.scale.set(1, lenScale, 1);
    tailPivot.add(feather);
    tailFeathers.push({ mesh: feather, idx });
  }

  // =========================================================================
  // 4. BROAD CONTINUOUS TWO-JOINTED CAMBERED OWL WINGS (OUTWARD NORMALS, ZERO MIRROR FLIP!)
  // =========================================================================
  interface WingAssembly {
    side: -1 | 1;
    shoulderPivot: THREE.Group;
    elbowPivot: THREE.Group;
  }
  const wings: WingAssembly[] = [];

  for (const side of [1, -1] as const) {
    const shoulderPivot = new THREE.Group();
    shoulderPivot.position.set(side * 0.078, 0.262, -0.006);
    shoulderPivot.rotation.order = 'YXZ';

    const innerMesh = new THREE.Mesh(trackGeo(createInnerWingGeometry(side)), innerWingMat);
    shoulderPivot.add(innerMesh);

    const elbowPivot = new THREE.Group();
    elbowPivot.position.set(side * 0.228, -0.012, -0.008);
    shoulderPivot.add(elbowPivot);

    const outerMesh = new THREE.Mesh(
      trackGeo(createOuterPrimaryFanGeometry(side)),
      primaryWingMat,
    );
    elbowPivot.add(outerMesh);

    torsoGroup.add(shoulderPivot);
    wings.push({ side, shoulderPivot, elbowPivot });
  }

  // =========================================================================
  // 5. UNIFIED SEAMLESS SCULPTED HEAD (100% VISIBLE HEART DISC!) & GLOSSY EYES
  // =========================================================================
  const headGroup = new THREE.Group();
  // Positioned cleanly proud above the tapered neck so the full heart chin is NEVER cut off!
  headGroup.position.set(0, 0.344, 0.018);
  headGroup.rotation.order = 'YXZ';
  torsoGroup.add(headGroup);

  const headMesh = new THREE.Mesh(
    trackGeo(createSculptedSnowyHeadGeometry()),
    headPlumageMat,
  );
  headGroup.add(headMesh);

  // Sleek glossy dark charcoal-slate hooked beak tucked organically inside the feathered cleft
  const upperBeakCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.008, 0.097),
    new THREE.Vector3(0, -0.014, 0.115),
    new THREE.Vector3(0, -0.028, 0.120),
    new THREE.Vector3(0, -0.042, 0.115),
  ]);
  const upperBeakGeo = trackGeo(new THREE.TubeGeometry(upperBeakCurve, 12, 0.0098, 8, false));
  const ubPos = upperBeakGeo.attributes.position;
  for (let i = 0; i < ubPos.count; i++) {
    const vy = ubPos.getY(i);
    const t = Math.max(0, Math.min(1, (-0.008 - vy) / 0.034));
    const taper = 1 - t * 0.88;
    ubPos.setX(i, ubPos.getX(i) * taper);
  }
  upperBeakGeo.computeVertexNormals();
  const upperBeak = new THREE.Mesh(upperBeakGeo, slateBeakMat);
  headGroup.add(upperBeak);

  const lowerBeakPivot = new THREE.Group();
  lowerBeakPivot.position.set(0, -0.021, 0.096);
  const lowerBeakMesh = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.0072, 0.020, 7)),
    slateBeakMat,
  );
  lowerBeakMesh.rotation.x = Math.PI * 0.56;
  lowerBeakMesh.position.set(0, -0.003, 0.010);
  lowerBeakPivot.add(lowerBeakMesh);
  headGroup.add(lowerBeakPivot);

  // Unified glossy 3D eyeballs seated cleanly inside the head's sculpted orbital cups
  const eyeballGeo = trackGeo(createUnifiedEyeballGeometry(0.0238));
  const lashRimGeo = trackGeo(new THREE.TorusGeometry(0.0240, 0.0038, 8, 26));
  const eyelidGeo = trackGeo(
    new THREE.SphereGeometry(0.0252, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
  );
  eyelidGeo.scale(1.03, 0.93, 0.72);

  interface EyeRig {
    eyeball: THREE.Mesh;
    upperLid: THREE.Mesh;
    lowerLid: THREE.Mesh;
    halo: THREE.Sprite;
    baseHaloSize: number;
  }
  const eyes: EyeRig[] = [];

  for (const side of [-1, 1] as const) {
    const eyeGrp = new THREE.Group();
    eyeGrp.position.set(side * 0.0382, 0.011, 0.095);
    eyeGrp.rotation.y = side * 0.16;

    // Subtle almond-shaped velvety dark lash contour
    const lashRim = new THREE.Mesh(lashRimGeo, darkEyelinerMat);
    lashRim.position.z = 0.0066;
    lashRim.scale.set(1.05, 0.90, 1.0);
    eyeGrp.add(lashRim);

    const eyeball = new THREE.Mesh(eyeballGeo, eyeballMat);
    eyeball.scale.set(1.03, 0.92, 1.0);
    eyeGrp.add(eyeball);

    const upperLid = new THREE.Mesh(eyelidGeo, snowDownMat);
    upperLid.rotation.x = -1.26;
    eyeGrp.add(upperLid);

    const lowerLid = new THREE.Mesh(eyelidGeo, snowDownMat);
    lowerLid.rotation.x = Math.PI + 1.16;
    eyeGrp.add(lowerLid);

    const baseHaloSize = side === -1 ? 0.070 : 0.064;
    const halo = new THREE.Sprite(eyeHaloMat);
    halo.position.set(0, 0, 0.019);
    halo.scale.set(baseHaloSize, baseHaloSize, 1);
    halo.renderOrder = 5;
    eyeGrp.add(halo);

    headGroup.add(eyeGrp);
    eyes.push({ eyeball, upperLid, lowerLid, halo, baseHaloSize });
  }

  // =========================================================================
  // 6. STATE & ANIMATION UPDATE
  // =========================================================================
  let flightState: OwlFlightStateData = {
    state: 'away',
    flightProgress: 0,
    targetTwilight: false,
  };
  let interactionState: OwlInteractionState = createInitialOwlInteractionState();
  let twilightActive = false;
  let lastCamX = Number.NaN;
  let lastCamY = Number.NaN;
  let lastCamZ = Number.NaN;

  const setTwilightActive = (active: boolean) => {
    twilightActive = active;
  };

  const setHoverState = (
    hovered: boolean,
    pointerYaw: number = 0,
    pointerPitch: number = 0,
    directHovered: boolean = hovered,
  ) => {
    interactionState.hovered = hovered;
    interactionState.pointerYaw = pointerYaw;
    interactionState.pointerPitch = pointerPitch;
    interactionState.directHovered = directHovered;
  };

  const setCameraPosition = (x: number, y: number, z: number) => {
    if (
      Math.abs(x - lastCamX) < 1e-4 &&
      Math.abs(y - lastCamY) < 1e-4 &&
      Math.abs(z - lastCamZ) < 1e-4
    ) {
      return;
    }
    lastCamX = x;
    lastCamY = y;
    lastCamZ = z;
    const { yaw, pitch } = computeOwlCameraLookAngles(x, y, z);
    interactionState.cameraLookYaw = yaw;
    interactionState.cameraLookPitch = pitch;
  };

  const notifyBookInteraction = () => {
    interactionState = resetOwlBookIdle(interactionState);
  };

  const isIdleAttentive = (): boolean =>
    flightState.state === 'perched' && interactionState.idleAttentionBlend > 0.35;

  const isWingFlapping = (): boolean =>
    flightState.state === 'perched' && interactionState.wingFlapActive;

  const getWingFlapCount = (): number => interactionState.wingFlapCount;

  const getWingFlapSource = (): OwlWingFlapSource => interactionState.wingFlapSource;

  const triggerInteraction = (): Exclude<OwlInteractionKind, 'none'> | null => {
    const res = triggerOwlInteraction(interactionState, flightState.state);
    interactionState = res.next;
    return res.triggered;
  };

  const update = (dt: number, elapsedSec: number, idleDt?: number): TwilightOwlState => {
    flightState = stepTwilightOwlState(flightState, twilightActive, dt);
    interactionState = stepOwlInteractionState(interactionState, flightState.state, dt, idleDt);
    const pose = evaluateTwilightOwlPose(flightState, elapsedSec, interactionState);

    group.visible = pose.visible;
    hitProxy.visible = pose.visible && pose.state !== 'departing';
    if (!pose.visible) {
      return pose.state;
    }

    group.position.set(pose.x, pose.y, pose.z);
    group.rotation.order = 'YXZ';
    group.rotation.set(pose.pitch, pose.yaw, pose.roll);

    // 1) Seamless organic breathing, contour ruffle & resonant hoot chest expansion
    const ruffle = 1 + pose.bodyRuffle * 0.06;
    const hootSwell = pose.throatInflate * 0.09;
    bodyMesh.scale.set(ruffle + hootSwell * 0.45, 1.0 + hootSwell * 0.12, ruffle + hootSwell);

    // 2) Hooked dark-horn talons clasping naturally into the rounded snow pillow
    const clawCurl = -0.34 * (1 - pose.talonGrip) + 0.14 * pose.talonGrip;
    for (let i = 0; i < frontClawPivots.length; i++) {
      frontClawPivots[i].rotation.x = clawCurl;
    }
    for (let i = 0; i < rearClawPivots.length; i++) {
      rearClawPivots[i].rotation.x = clawCurl * 0.9;
    }

    // 3) Articulated 5-feather barred snowy & warm-buff tail fan
    tailPivot.rotation.x = pose.tailPitch;
    for (let i = 0; i < tailFeathers.length; i++) {
      const { mesh, idx } = tailFeathers[i];
      const fanAngle = idx * (0.045 + pose.tailSpread * 0.22);
      mesh.rotation.z = fanAngle;
      mesh.position.x = idx * (0.011 + pose.tailSpread * 0.009);
    }

    // 4) Broad anatomically accurate Snowy Owl wings (YXZ order: M = Ry * Rx * Rz!)
    const fold = pose.wingFold;
    const elbowFold = pose.wingElbowFold;
    const flap = pose.wingFlapAngle;
    const spreadOpen = 1 - fold;
    const display = pose.wingSpreadDisplay;

    for (let w = 0; w < wings.length; w++) {
      const wing = wings[w];
      const s = wing.side;

      // Folded (fold = 1):
      //   - Flush shoulder tuck wraps curved dappled coverts tightly along the teardrop flank!
      // Spread/Display (fold = 0):
      //   - Graceful wide horizontal-arched gull-wing owl span (NEVER steep V-arms!)
      //   - Broad dappled white-and-espresso feathered surface angled cleanly toward the viewer!
      const foldedZ = -1.56;
      const openZ = 0.10 + flap * 0.45 + display * 0.16;

      wing.shoulderPivot.position.x = s * (0.094 * spreadOpen + 0.078 * fold);
      wing.shoulderPivot.position.y = 0.268 * spreadOpen + 0.260 * fold;
      wing.shoulderPivot.position.z = 0.002 * spreadOpen - 0.006 * fold;

      wing.shoulderPivot.rotation.z = s * (openZ * spreadOpen + foldedZ * fold);
      wing.shoulderPivot.rotation.x = 0.20 * fold + (0.20 + display * 0.86) * spreadOpen;
      wing.shoulderPivot.rotation.y = s * (-0.26 * fold - (0.10 + display * 0.14) * spreadOpen);

      // Seamless carpal hand-wing articulation (mirrored explicitly via `s` with zero negative scale!)
      wing.elbowPivot.position.x = s * (0.214 * (1 - elbowFold) + 0.140 * elbowFold);
      wing.elbowPivot.position.y = -0.010 * (1 - elbowFold) - 0.014 * elbowFold;
      wing.elbowPivot.rotation.y = s * (0.24 * elbowFold - 0.04 * (1 - elbowFold));
      wing.elbowPivot.rotation.z =
        s * (-0.10 * elbowFold + (-0.16 + flap * 0.16 + pose.wingWristLag * 0.55) * (1 - elbowFold));
      wing.elbowPivot.scale.set(
        1 - elbowFold * 0.24,
        1,
        1 - elbowFold * 0.22,
      );
    }

    // 4b) Update custom GLSL plumage shader uniforms (zero allocations)
    const twilightRimStrength = twilightActive ? 1.0 : 0.45;
    for (let i = 0; i < plumageUniformHandles.length; i++) {
      plumageUniformHandles[i].uTime.value = elapsedSec;
      plumageUniformHandles[i].uTwilightStrength.value = twilightRimStrength;
    }

    // 5) Head gaze tracking, curious tilt & hinged dark charcoal-slate beak
    headGroup.rotation.set(pose.headPitch, pose.headYaw, pose.headTilt);
    lowerBeakPivot.rotation.x = pose.beakOpen * 0.44;

    // 6) Soulful fiery burnt-orange & obsidian jet-black eyes with clean non-clipping blinks
    const closeAmt = 1 - pose.eyeOpenFactor;
    const glow = pose.eyeGlowIntensity;
    eyeHaloMat.opacity = Math.min(0.50, glow * 0.30);
    eyeballMat.emissiveIntensity = 0.72 + glow * 0.42;

    for (let i = 0; i < eyes.length; i++) {
      const eye = eyes[i];
      eye.upperLid.rotation.x = -1.26 + closeAmt * 2.44;
      eye.lowerLid.rotation.x = Math.PI + 1.16 - closeAmt * 1.90;

      const hs = (eye.baseHaloSize + glow * 0.012) * (0.25 + 0.75 * pose.eyeOpenFactor);
      eye.halo.scale.set(hs, hs, 1);
    }

    return pose.state;
  };

  return {
    group,
    hitProxy,
    setTwilightActive,
    setHoverState,
    setCameraPosition,
    notifyBookInteraction,
    isIdleAttentive,
    isWingFlapping,
    getWingFlapCount,
    getWingFlapSource,
    triggerInteraction,
    getInteractionCount: () => interactionState.reactionCount,
    getActiveInteraction: () => interactionState.activeKind,
    update,
    getState: () => flightState.state,
    disposables,
  };
}
