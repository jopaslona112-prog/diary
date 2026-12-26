import * as THREE from 'three';
import { loadImageWithRecovery } from './imageLoader';
import { WINDOW_ROOM_BOUNDS } from './snowMath';
import {
  evaluateHarmonizedBackVistaPixel,
  rgbToHexCss,
  SHARED_EXTERIOR_ALIGNMENT,
  SHARED_EXTERIOR_PALETTE,
  type HarmonizedExteriorMood,
} from './windowHarmonyMath';
import {
  BUILDING_EXTERIOR_CORNER,
  EXTERIOR_LEDGE_LAYOUT,
  computeCourtyardGroundBounds,
  evaluateCornerSafeSnowBankY,
  evaluateCourtyardGroundOffsetY,
} from './windowSnowMath';
import { createTwilightOwlRig } from './twilightOwl';
import {
  STREETLAMP_LAYOUT,
  type OwlInteractionKind,
  type OwlWingFlapSource,
  type TwilightOwlState,
} from './twilightOwlMath';
import { createTwilightMoonRig } from './twilightMoon';
import { BLOOD_MOON_SCENE_PALETTE } from './twilightMoonMath';
import { createTwilightStarsRig } from './twilightStars';
import { createTwilightSantaRig } from './twilightSanta';
import { createWindowParallaxMaterial } from './windowParallaxShader';

export type ExteriorLightingMood = HarmonizedExteriorMood;

export interface ExteriorDioramaRig {
  group: THREE.Group;
  owlHitProxy: THREE.Mesh;
  moonHitProxy: THREE.Mesh;
  santaHitProxy: THREE.Mesh;
  setMood: (mood: ExteriorLightingMood) => void;
  setBloodMoon: (active: boolean) => void;
  setMoonHovered: (hovered: boolean) => void;
  setSantaHovered: (hovered: boolean) => void;
  setReducedMotion: (reduced: boolean) => void;
  triggerSantaEasterEgg: () => { caption: string; clickCount: number };
  isSantaVisible: () => boolean;
  setPixelRatio: (pixelRatio: number) => void;
  setParallaxShift: (nx: number, ny: number) => void;
  update: (elapsedSec: number, dt?: number, idleDt?: number) => void;
  getOwlState: () => TwilightOwlState;
  setOwlHover: (
    hovered: boolean,
    pointerYaw?: number,
    pointerPitch?: number,
    directHovered?: boolean,
  ) => void;
  setOwlCameraPosition: (x: number, y: number, z: number) => void;
  notifyBookInteraction: () => void;
  isOwlIdleAttentive: () => boolean;
  isOwlWingFlapping: () => boolean;
  getOwlWingFlapCount: () => number;
  getOwlWingFlapSource: () => OwlWingFlapSource;
  triggerOwlInteraction: () => Exclude<OwlInteractionKind, 'none'> | null;
  getOwlInteractionCount: () => number;
  disposables: Array<{ dispose: () => void }>;
}

const WINTER_VISTA_ASSET_URL = new URL(
  '../assets/images/winter_courtyard_vista_1795998244381.jpg',
  import.meta.url,
).href;

/**
 * Paints a seamless 360-degree twilight winter sky dome texture whose horizon band matches
 * the exact cobalt-indigo evening sky of the adapted Russian courtyard photo (#16386e).
 */
function createWinterSkyDomeTexture(mood: ExteriorLightingMood): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  paintSkyDomeCanvas(ctx, w, h, mood);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function paintSkyDomeCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  mood: ExteriorLightingMood,
  bloodMoon: boolean = false,
): void {
  const pal = SHARED_EXTERIOR_PALETTE[mood];
  const isBlood = bloodMoon && mood === 'twilight';
  const stops = isBlood
    ? {
        zenith: rgbToHexCss(BLOOD_MOON_SCENE_PALETTE.skyZenith),
        upper: rgbToHexCss(BLOOD_MOON_SCENE_PALETTE.skyUpper),
        mid: rgbToHexCss(BLOOD_MOON_SCENE_PALETTE.skyMid),
        horizon: rgbToHexCss(BLOOD_MOON_SCENE_PALETTE.skyHorizon),
        lower: rgbToHexCss(BLOOD_MOON_SCENE_PALETTE.skyLower),
        cloud: BLOOD_MOON_SCENE_PALETTE.skyCloudRgba,
        cloudFade: 'rgba(180, 26, 34, 0)',
      }
    : {
        zenith: rgbToHexCss(pal.zenith),
        upper: rgbToHexCss(pal.upper),
        mid: rgbToHexCss(pal.mid),
        horizon: rgbToHexCss(pal.horizon),
        lower: rgbToHexCss(pal.lower),
        cloud: pal.cloudRgba,
        cloudFade: 'rgba(138, 174, 224, 0)',
      };

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, stops.zenith);
  grad.addColorStop(0.28, stops.upper);
  grad.addColorStop(0.46, stops.mid);
  grad.addColorStop(0.56, stops.horizon);
  grad.addColorStop(1.0, stops.lower);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Soft painterly nocturnal winter cloud wisps in the upper hemisphere (radial gradients for instant rendering)
  ctx.save();
  for (let i = 0; i < 18; i++) {
    const cx = (i * 173 + 60) % w;
    const cy = h * (0.14 + ((i * 37) % 30) / 100);
    const rx = 90 + (i % 4) * 38;
    const ry = 22 + (i % 3) * 10;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    const cg = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
    cg.addColorStop(0, stops.cloud);
    cg.addColorStop(0.55, stops.cloud);
    cg.addColorStop(1, stops.cloudFade);
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // Faint winter stars high near the zenith in lamp mode (twilight uses the custom GLSL twinkling starfield)
  if (mood === 'lamp') {
    for (let i = 0; i < 95; i++) {
      const sx = (i * 211 + 31) % w;
      const sy = (i * 71 + 17) % Math.floor(h * 0.42);
      const r = 0.7 + (i % 3) * 0.45;
      ctx.fillStyle = `rgba(232, 242, 255, ${0.22 + (i % 4) * 0.14})`;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/**
 * Generates a lush snow-covered Russian courtyard ground texture with cool twilight-blue
 * snowdrift shadows, crisp snow sparkle, a soft trodden path, and warm golden lantern light pools.
 */
function createCourtyardSnowGroundTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Clean luminous winter twilight snow gradient matching the courtyard vista snow seamlessly
  const baseGrad = ctx.createLinearGradient(0, 0, 0, size);
  baseGrad.addColorStop(0.0, '#7c99c2');
  baseGrad.addColorStop(0.32, '#9eb7db');
  baseGrad.addColorStop(0.68, '#b2c8e6');
  baseGrad.addColorStop(1.0, '#8ba6cc');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  // Soft sculpted snowdrift shadows & bright moonlit crests (radial gradients, zero filter stall)
  ctx.save();
  for (let i = 0; i < 24; i++) {
    const cx = (i * 197 + 45) % size;
    const cy = (i * 139 + 80) % size;
    const rx = 120 + (i % 4) * 48;
    const ry = 42 + (i % 3) * 20;
    const angle = ((i % 5) - 2) * 0.1;
    const isHighlight = i % 2 === 0;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.scale(1, ry / rx);
    const dg = ctx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
    dg.addColorStop(0, isHighlight ? 'rgba(224, 236, 252, 0.30)' : 'rgba(92, 118, 158, 0.16)');
    dg.addColorStop(0.55, isHighlight ? 'rgba(224, 236, 252, 0.15)' : 'rgba(92, 118, 158, 0.08)');
    dg.addColorStop(1, isHighlight ? 'rgba(224, 236, 252, 0)' : 'rgba(92, 118, 158, 0)');
    ctx.fillStyle = dg;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // Warm golden courtyard lantern & window light pools across fresh winter snow
  const glowPools: Array<{ x: number; y: number; r: number; alpha: number }> = [
    { x: size * 0.62, y: size * 0.68, r: size * 0.30, alpha: 0.48 },
    { x: size * 0.34, y: size * 0.62, r: size * 0.26, alpha: 0.38 },
    { x: size * 0.50, y: size * 0.48, r: size * 0.24, alpha: 0.26 },
  ];
  for (const p of glowPools) {
    const lg = ctx.createRadialGradient(p.x, p.y, 12, p.x, p.y, p.r);
    lg.addColorStop(0, `rgba(255, 228, 178, ${p.alpha})`);
    lg.addColorStop(0.48, `rgba(248, 206, 146, ${p.alpha * 0.48})`);
    lg.addColorStop(1, 'rgba(240, 186, 120, 0)');
    ctx.fillStyle = lg;
    ctx.fillRect(0, 0, size, size);
  }

  // Subtle snow crystal sparkle grain
  for (let i = 0; i < 8500; i++) {
    const px = (i * 131) % size;
    const py = (i * 257) % size;
    ctx.fillStyle =
      i % 3 === 0 ? 'rgba(255, 255, 255, 0.28)' : 'rgba(102, 128, 166, 0.08)';
    ctx.fillRect(px, py, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Loads the adapted 16:9 courtyard apartment photo onto a feathered canvas and grades it
 * smoothly across lamp, daylight, and twilight moods so its sky, snow, and facade match
 * the shared 360° sky dome and right-wall winter window seamlessly.
 */
function createFeatheredVistaTexture(
  anisotropy: number,
  onReady?: () => void,
  isSoftwareGl: boolean = false,
): {
  texture: THREE.CanvasTexture;
  applyMood: (mood: ExteriorLightingMood) => void;
} {
  const w = isSoftwareGl ? 1280 : 1920;
  const h = isSoftwareGl ? 720 : 1080;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.clearRect(0, 0, w, h);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;

  let loadedImg: HTMLImageElement | null = null;
  let gradePixels: Uint8ClampedArray | null = null;
  const gradeW = 1280;
  const gradeH = 720;
  let currentMood: ExteriorLightingMood = 'lamp';

  const applyFeatherMask = () => {
    ctx.save();
    ctx.globalCompositeOperation = 'destination-in';

    const vMask = ctx.createLinearGradient(0, 0, 0, h);
    vMask.addColorStop(0.0, 'rgba(0,0,0,0)');
    vMask.addColorStop(0.14, 'rgba(0,0,0,1)');
    vMask.addColorStop(0.76, 'rgba(0,0,0,1)');
    vMask.addColorStop(0.96, 'rgba(0,0,0,0)');
    vMask.addColorStop(1.0, 'rgba(0,0,0,0)');
    ctx.fillStyle = vMask;
    ctx.fillRect(0, 0, w, h);

    const hMask = ctx.createLinearGradient(0, 0, w, 0);
    hMask.addColorStop(0.0, 'rgba(0,0,0,0)');
    hMask.addColorStop(0.06, 'rgba(0,0,0,1)');
    hMask.addColorStop(0.94, 'rgba(0,0,0,1)');
    hMask.addColorStop(1.0, 'rgba(0,0,0,0)');
    ctx.fillStyle = hMask;
    ctx.fillRect(0, 0, w, h);

    ctx.restore();
  };

  const renderFeathered = (mood: ExteriorLightingMood) => {
    currentMood = mood;
    if (!loadedImg) return;

    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    if (mood === 'lamp') {
      // Zero-overhead native 1920×1080 blue-hour render (instant startup!)
      ctx.drawImage(loadedImg, 0, 0, w, h);
      applyFeatherMask();
      texture.needsUpdate = true;
      return;
    }

    // Lazily extract base pixels only when switching to daylight or twilight
    if (!gradePixels) {
      const tmp = document.createElement('canvas');
      tmp.width = gradeW;
      tmp.height = gradeH;
      const tCtx = tmp.getContext('2d', { willReadFrequently: true })!;
      tCtx.drawImage(loadedImg, 0, 0, gradeW, gradeH);
      gradePixels = tCtx.getImageData(0, 0, gradeW, gradeH).data;
    }

    const gradeCanvas = document.createElement('canvas');
    gradeCanvas.width = gradeW;
    gradeCanvas.height = gradeH;
    const gCtx = gradeCanvas.getContext('2d')!;
    const outImg = gCtx.createImageData(gradeW, gradeH);
    const dst = outImg.data;
    const src = gradePixels;

    for (let y = 0; y < gradeH; y++) {
      const vFull = y / (gradeH - 1);
      const rowOff = y * gradeW * 4;
      for (let x = 0; x < gradeW; x++) {
        const u = x / (gradeW - 1);
        const idx = rowOff + x * 4;
        const [gr, gg, gb] = evaluateHarmonizedBackVistaPixel(
          src[idx],
          src[idx + 1],
          src[idx + 2],
          u,
          vFull,
          mood,
        );
        dst[idx] = gr;
        dst[idx + 1] = gg;
        dst[idx + 2] = gb;
        dst[idx + 3] = 255;
      }
    }

    gCtx.putImageData(outImg, 0, 0);
    ctx.drawImage(gradeCanvas, 0, 0, w, h);
    applyFeatherMask();
    texture.needsUpdate = true;
  };

  loadImageWithRecovery(WINTER_VISTA_ASSET_URL, (img) => {
    loadedImg = img;
    renderFeathered(currentMood);
    onReady?.();
  });

  return {
    texture,
    applyMood: renderFeathered,
  };
}

/**
 * Builds a sculpted 3D relief + concave panoramic geometry for the distant apartment building
 * backdrop: pulls the tall left spruce tree slightly forward in Z, gives subtle balcony depth,
 * and sweeps the lower snow ground gently toward the 3D courtyard floor.
 */
function createReliefCourtyardGeometry(
  width: number,
  height: number,
  curveDepth: number,
): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(width, height, 48, 24);
  const pos = geo.attributes.position;
  const halfW = width * 0.5;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const nx = x / halfW;

    // Clean, architecturally rigid concave cyclorama (zero bumpy waves across vertical walls/windows!)
    const z = nx * nx * curveDepth;
    pos.setZ(i, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a soft glowing radial sprite texture for distant warm/magenta window blooms and streetlamp halo.
 */
function createSoftBloomTexture(innerHex: string, midHex: string): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
  g.addColorStop(0.0, innerHex);
  g.addColorStop(0.35, midHex);
  g.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a soft depth-blurred winter mist veil sitting mid-courtyard between the building and snow.
 */
function createDepthMistTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const mist = ctx.createLinearGradient(0, 0, 0, h);
  mist.addColorStop(0.0, 'rgba(26, 56, 104, 0.0)');
  mist.addColorStop(0.42, 'rgba(38, 70, 118, 0.08)');
  mist.addColorStop(0.76, 'rgba(136, 168, 208, 0.20)');
  mist.addColorStop(1.0, 'rgba(196, 214, 238, 0.30)');
  ctx.fillStyle = mist;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Paints a soft, organic, snow-laden evergreen spruce tree silhouette with feathery drooping
 * pine needles and subtle twilight snow highlights (no sharp geometric cone triangles).
 */
function createOrganicSpruceTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 768;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  const cx = w * 0.5;
  ctx.save();

  // Subtle dark pine trunk at lower center
  ctx.fillStyle = 'rgba(22, 20, 22, 0.92)';
  ctx.fillRect(cx - 11, h * 0.72, 22, h * 0.28);

  // Layered feathery organic evergreen boughs with soft radial edges (fast single-pass Canvas2D)
  const drawSoftTuft = (
    tx: number,
    ty: number,
    rx: number,
    ry: number,
    rot: number,
    r: number,
    g: number,
    b: number,
    alpha: number,
  ) => {
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(rot);
    ctx.scale(1, ry / Math.max(1, rx));
    const tg = ctx.createRadialGradient(0, 0, rx * 0.15, 0, 0, rx);
    tg.addColorStop(0, `rgba(${r},${g},${b},${alpha})`);
    tg.addColorStop(0.68, `rgba(${r},${g},${b},${alpha * 0.78})`);
    tg.addColorStop(1, `rgba(${r},${g},${b},0)`);
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  const layers = 26;
  for (let i = 0; i < layers; i++) {
    const t = i / (layers - 1);
    const y = h * (0.06 + t * 0.84);
    const maxSpread = w * (0.04 + Math.pow(t, 0.86) * 0.42);
    const tufts = 5 + Math.floor(t * 7);

    for (let k = 0; k < tufts; k++) {
      const frac = tufts > 1 ? k / (tufts - 1) - 0.5 : 0;
      const jitterX = Math.sin(i * 3.7 + k * 2.1) * 12;
      const jitterY = Math.cos(i * 2.3 + k * 4.1) * 8;
      const bx = cx + frac * 2 * maxSpread + jitterX;
      const by = y + Math.abs(frac) * (18 + t * 24) + jitterY;
      const rx = 24 + t * 28 + (k % 3) * 6;
      const ry = 12 + t * 12;

      if (k % 2 === 0) {
        drawSoftTuft(bx, by, rx, ry, frac * 0.45, 11, 23, 38, 0.92);
      } else {
        drawSoftTuft(bx, by, rx, ry, frac * 0.45, 17, 33, 52, 0.88);
      }

      // Delicate organic twilight snow dusting along upper needle ridges
      if ((i * 3 + k) % 3 === 0 && t > 0.1) {
        const snowJitterX = Math.cos(i * 5.1 + k * 3.3) * 14;
        const snowJitterY = Math.sin(i * 4.3 + k * 1.9) * 5;
        drawSoftTuft(
          bx + snowJitterX * 0.55,
          by - ry * 0.36 + snowJitterY,
          rx * (0.85 + ((i + k) % 3) * 0.12),
          ry * 0.34,
          frac * 0.32,
          164,
          190,
          224,
          0.16 + (1 - t * 0.45) * 0.12,
        );
      }
    }
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds a volumetric 3D snow-laden evergreen spruce tree using 3 intersecting angled
 * painterly foliage planes so it reads lush, feathery, and truly 3D from every orbit angle.
 */
function create3DSnowSpruceTree(
  height: number,
  width: number,
  spruceMat: THREE.Material,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
): THREE.Group {
  const tree = new THREE.Group();
  const planeGeo = trackGeo(new THREE.PlaneGeometry(width, height));

  for (const angle of [0, Math.PI / 3, (Math.PI * 2) / 3]) {
    const card = new THREE.Mesh(planeGeo, spruceMat);
    card.position.y = height * 0.5;
    card.rotation.y = angle;
    card.renderOrder = 2;
    tree.add(card);
  }

  return tree;
}

/**
 * Builds a classic Russian courtyard winter streetlamp (фонарь) with cast-iron post, curved
 * bracket arm, glowing warm amber lantern head, snow cap, and soft volumetric bokeh halo.
 */
function create3DCourtyardStreetlamp(
  height: number,
  poleMat: THREE.Material,
  snowMat: THREE.Material,
  warmBloomTex: THREE.CanvasTexture,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
): { group: THREE.Group; bulbMat: THREE.MeshBasicMaterial; halo: THREE.Sprite } {
  const group = new THREE.Group();

  // Cast-iron tapered lamp post + base plinth
  const plinth = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.11, 0.15, 0.55, 10)),
    poleMat,
  );
  plinth.position.y = 0.275;
  group.add(plinth);

  const pole = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.045, 0.08, height, 10)),
    poleMat,
  );
  pole.position.y = height * 0.5;
  group.add(pole);

  // Curved gooseneck arm reaching slightly inward toward the courtyard
  const armCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, height - 0.05, 0),
    new THREE.Vector3(-0.22, height + 0.24, 0.05),
    new THREE.Vector3(-0.56, height + 0.18, 0.1),
  ]);
  const arm = new THREE.Mesh(
    trackGeo(new THREE.TubeGeometry(armCurve, 14, 0.032, 8, false)),
    poleMat,
  );
  group.add(arm);

  // Lantern hood + snow cap + glowing amber glass globe
  const lanternX = -0.58;
  const lanternY = height + 0.12;
  const lanternZ = 0.1;

  const hood = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.185, 0.14, 28)),
    poleMat,
  );
  hood.position.set(lanternX, lanternY + 0.068, lanternZ);
  group.add(hood);

  // Smooth organically rounded snow pillow resting snugly over the cast-iron lantern hood
  const hoodSnow = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.168, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.56)),
    snowMat,
  );
  hoodSnow.scale.set(1.0, 0.44, 1.0);
  hoodSnow.position.set(lanternX, lanternY + 0.044, lanternZ);
  group.add(hoodSnow);

  const bulbMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffd588,
      fog: false,
    }),
  );
  const bulb = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.10, 20, 14)), bulbMat);
  bulb.position.set(lanternX, lanternY - 0.02, lanternZ);
  group.add(bulb);

  const haloMat = trackMat(
    new THREE.SpriteMaterial({
      map: warmBloomTex,
      color: 0xffba5c,
      transparent: true,
      opacity: 0.54,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    }),
  );
  const halo = new THREE.Sprite(haloMat);
  halo.position.set(lanternX, lanternY - 0.08, lanternZ - 0.04);
  halo.scale.set(1.12, 1.12, 1);
  group.add(halo);

  return { group, bulbMat, halo };
}

/**
 * Assembles the complete 360-enclosed, multi-depth 3D winter Russian courtyard diorama
 * outside the panoramic study window: seamless sky dome, 3D undulating snowy courtyard floor,
 * sculpted 3D snowbanks, 3D snow-laden spruce trees, glowing courtyard streetlamp,
 * feathered 3D-relief apartment vista with luminous window blooms, mist veil, and exterior icicles.
 */
export function createExteriorCourtyardDiorama(
  anisotropy: number,
  onReady?: () => void,
  pixelRatio: number = 1,
  isSoftwareGl: boolean = false,
  omitLegacyVista: boolean = false,
): ExteriorDioramaRig {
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

  const {
    windowLeftX,
    windowRightX,
    windowBottomY,
    windowTopY,
    windowGlassZ,
    exteriorDiorama,
  } = WINDOW_ROOM_BOUNDS;
  const windowCenterX = (windowLeftX + windowRightX) * 0.5;
  const windowW = windowRightX - windowLeftX;
  const groundY = exteriorDiorama.groundY;

  // 1. Seamless 360° Exterior Winter Twilight Sky Dome (guarantees ZERO top/bottom/side gaps at ANY camera tilt!)
  const skyTex = trackTex(createWinterSkyDomeTexture('lamp'));
  const skyMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: skyTex,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    }),
  );
  const skyDome = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(exteriorDiorama.skyDomeRadius + 6, 32, 20)),
    skyMat,
  );
  skyDome.position.set(windowCenterX, 1.2, windowGlassZ);
  skyDome.renderOrder = -2;
  group.add(skyDome);

  // 2. Real 3D Horizontal Snow-Covered Courtyard Ground stretching directly from under our window wall to the far building
  //    (cleanly clamped behind the exterior building corner when unified panorama is active so zero hard edge pokes into Window 2)
  const gBounds = computeCourtyardGroundBounds(
    windowCenterX,
    exteriorDiorama.groundWidth,
    exteriorDiorama.groundNearZ,
    exteriorDiorama.groundFarZ,
    omitLegacyVista,
  );
  const actualGroundW = gBounds.maxX - gBounds.minX;
  const actualGroundCenterX = (gBounds.minX + gBounds.maxX) * 0.5;
  const groundDepth = Math.abs(gBounds.farZ - gBounds.nearZ);
  const actualGroundCenterZ = (gBounds.nearZ + gBounds.farZ) * 0.5;
  const groundGeo = trackGeo(new THREE.PlaneGeometry(actualGroundW, groundDepth, 44, 30));
  groundGeo.rotateX(-Math.PI / 2);
  const gPos = groundGeo.attributes.position;
  for (let i = 0; i < gPos.count; i++) {
    const gx = gPos.getX(i);
    const gz = gPos.getZ(i);
    const worldX = actualGroundCenterX + gx;
    const relX = worldX - windowCenterX;
    gPos.setY(i, evaluateCourtyardGroundOffsetY(worldX, relX, gz, omitLegacyVista));
  }
  groundGeo.computeVertexNormals();

  const groundTex = trackTex(createCourtyardSnowGroundTexture(anisotropy));
  const groundMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xe6effc,
      map: groundTex,
      fog: false,
    }),
  );
  const courtyardGround = new THREE.Mesh(groundGeo, groundMat);
  courtyardGround.position.set(actualGroundCenterX, groundY, actualGroundCenterZ);
  group.add(courtyardGround);

  // 2b. Subtle snow-shaded exterior foundation backing far behind the sculpted snowbank terrace
  // (completely hidden by the lush under-window snowbank from all interior views)
  const outerLowerMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x6f8bb2,
      fog: false,
    }),
  );
  const outerLowerMinX = windowLeftX - 3.0;
  const outerLowerMaxX = Math.min(windowRightX + 3.0, BUILDING_EXTERIOR_CORNER.x - 0.02);
  const outerLowerWidth = outerLowerMaxX - outerLowerMinX;
  const outerLowerWall = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(outerLowerWidth, Math.abs(windowBottomY - groundY) + 0.4)),
    outerLowerMat,
  );
  outerLowerWall.position.set(
    (outerLowerMinX + outerLowerMaxX) * 0.5,
    (windowBottomY + groundY) * 0.5,
    windowGlassZ - 0.04,
  );
  group.add(outerLowerWall);

  // 3. Feathered & 3D-Relief Curved Russian Apartment Building Vista (skipped completely when unified panorama is active!)
  const farVistaGroup = new THREE.Group();
  farVistaGroup.visible = !omitLegacyVista;
  group.add(farVistaGroup);

  let vistaProcessor: ReturnType<typeof createFeatheredVistaTexture> | null = null;
  let vistaParallax: ReturnType<typeof createWindowParallaxMaterial> | null = null;
  let warmWindowHaloMat: THREE.SpriteMaterial | null = null;
  let magentaHaloMat: THREE.SpriteMaterial | null = null;
  const windowBlooms: THREE.Sprite[] = [];

  // Soft warm radial bloom texture shared by the 3D courtyard streetlamp halo (and legacy windows if enabled)
  const warmBloomTex = trackTex(
    createSoftBloomTexture('rgba(255, 226, 155, 0.92)', 'rgba(255, 178, 78, 0.34)'),
  );

  if (!omitLegacyVista) {
    vistaProcessor = createFeatheredVistaTexture(anisotropy, onReady, isSoftwareGl);
    const vistaTex = trackTex(vistaProcessor.texture);
    vistaParallax = createWindowParallaxMaterial({
      kind: 'back-courtyard',
      colorMap: vistaTex,
      textureWidth: isSoftwareGl ? 1280 : 1920,
      textureHeight: isSoftwareGl ? 720 : 1080,
      parallaxScale: 0.005,
      sharpenStrength: 0.34,
      clarityBoost: 0.18,
      depthHazeColor: SHARED_EXTERIOR_PALETTE.lamp.mistHex,
      depthHazeStrength: 0.12,
      tintColor: 0xf8faff,
      isSoftwareGl,
    });
    trackTex(vistaParallax.depthTexture);
    const vistaMat = trackMat(vistaParallax.material);
    const backVistaW = SHARED_EXTERIOR_ALIGNMENT.backVistaWidth;
    const backVistaH = SHARED_EXTERIOR_ALIGNMENT.backVistaHeight;
    const backVistaCenterY = SHARED_EXTERIOR_ALIGNMENT.backVistaCenterY;

    const vistaPlane = new THREE.Mesh(
      trackGeo(createReliefCourtyardGeometry(backVistaW, backVistaH, 0.98)),
      vistaMat,
    );
    vistaPlane.position.set(windowCenterX + 0.55, backVistaCenterY, exteriorDiorama.buildingZ);
    vistaPlane.renderOrder = 0;
    farVistaGroup.add(vistaPlane);

    // 3b. Volumetric additive twilight glow halos locked 1:1 to the rigid apartment vista group
    const magentaBloomTex = trackTex(
      createSoftBloomTexture('rgba(255, 118, 240, 0.92)', 'rgba(224, 52, 212, 0.36)'),
    );

    warmWindowHaloMat = trackMat(
      new THREE.SpriteMaterial({
        map: warmBloomTex,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    );
    magentaHaloMat = trackMat(
      new THREE.SpriteMaterial({
        map: magentaBloomTex,
        transparent: true,
        opacity: 0.58,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    );

    const addWindowBloom = (
      u: number,
      vTop: number,
      scale: number,
      mat: THREE.SpriteMaterial,
    ) => {
      const bx = windowCenterX + 0.55 + (u - 0.5) * backVistaW;
      const by = backVistaCenterY + (0.5 - vTop) * backVistaH;
      const sprite = new THREE.Sprite(mat);
      sprite.position.set(bx, by, exteriorDiorama.buildingZ + 0.35);
      sprite.scale.set(scale, scale, 1);
      sprite.renderOrder = 1;
      farVistaGroup.add(sprite);
      windowBlooms.push(sprite);
    };
    addWindowBloom(0.48, 0.44, 1.35, warmWindowHaloMat);
    addWindowBloom(0.48, 0.54, 1.15, warmWindowHaloMat);
    addWindowBloom(0.715, 0.45, 1.25, magentaHaloMat);
    addWindowBloom(0.81, 0.45, 1.25, warmWindowHaloMat);
  }

  // 4. Real 3D Midground Courtyard Architecture & Soft Painterly 3D Spruce Trees on the 3D Snow Floor
  const spruceTex = trackTex(createOrganicSpruceTexture());
  const spruceMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xe4eefb,
      map: spruceTex,
      transparent: true,
      alphaTest: 0.08,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    }),
  );
  const spruceSnowMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xb7cde8,
      fog: false,
    }),
  );
  const ironPoleMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x1a2230,
      fog: false,
    }),
  );

  // Left outer-flank painterly 3D snow-laden spruce tree (hidden when Nano Banana 3 volumetric layers are active)
  const leftSpruce = create3DSnowSpruceTree(6.2, 3.2, spruceMat, trackGeo);
  leftSpruce.position.set(windowLeftX - 2.45, groundY - 0.06, -7.72);
  leftSpruce.visible = !omitLegacyVista;
  group.add(leftSpruce);

  // Right outer-flank painterly 3D snow-laden spruce tree behind the road bend
  const rightSpruce = create3DSnowSpruceTree(5.8, 3.0, spruceMat, trackGeo);
  rightSpruce.position.set(windowRightX + 3.15, groundY - 0.06, -7.82);
  rightSpruce.visible = !omitLegacyVista;
  group.add(rightSpruce);

  // Corner bridging 3D snow-laden spruce framing the outer curve of the courtyard road
  const cornerSpruce = create3DSnowSpruceTree(6.2, 3.2, spruceMat, trackGeo);
  cornerSpruce.position.set(12.85, groundY - 0.08, -6.55);
  cornerSpruce.visible = !omitLegacyVista;
  group.add(cornerSpruce);

  // 3D Russian Courtyard Streetlamp (Фонарь) standing in the snowy yard casting golden light,
  // framed cleanly through the panoramic window so the twilight owl's perch is unmistakably visible
  const streetlamp = create3DCourtyardStreetlamp(
    STREETLAMP_LAYOUT.poleHeight,
    ironPoleMat,
    spruceSnowMat,
    warmBloomTex,
    trackGeo,
    trackMat,
  );
  streetlamp.group.position.set(
    STREETLAMP_LAYOUT.poleBaseX,
    STREETLAMP_LAYOUT.poleBaseY,
    STREETLAMP_LAYOUT.poleBaseZ,
  );
  group.add(streetlamp.group);

  // Nocturnal twilight owl that flies across the snowy yard to perch on the streetlamp with a glowing eye
  const twilightOwl = createTwilightOwlRig(anisotropy);
  group.add(twilightOwl.group);
  disposables.push(...twilightOwl.disposables);

  // Interactive twilight Full Moon rising above the snowy apartment roofline (clickable -> Blood Moon!)
  const twilightMoon = createTwilightMoonRig(anisotropy);
  group.add(twilightMoon.group);
  disposables.push(...twilightMoon.disposables);

  // Custom GLSL shader twinkling stars shimmering across the twilight sky (both windows + upper dome)
  const twilightStars = createTwilightStarsRig(pixelRatio);
  group.add(twilightStars.points);
  disposables.push(...twilightStars.disposables);

  // Flying Santa Claus & 4-reindeer sleigh gliding across the starry twilight sky near the Full Moon
  const twilightSanta = createTwilightSantaRig(anisotropy);
  group.add(twilightSanta.group);
  disposables.push(...twilightSanta.disposables);

  // 4b. Continuous lush sculpted 3D under-window snowbank terrace cascading smoothly from directly
  // beneath our exterior window ledge out into the snowy courtyard (completely screens any awkward
  // lower ground/road edge or dark gap when looking downward through the window from inside)
  const snowbankMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xe6f0fd,
      map: groundTex,
      fog: false,
    }),
  );
  const bankMinX = windowLeftX - 4.7;
  const bankMaxX = BUILDING_EXTERIOR_CORNER.x + BUILDING_EXTERIOR_CORNER.cornerSlopeSpan + 0.05;
  const bankWidth = bankMaxX - bankMinX;
  const bankCenterX = (bankMinX + bankMaxX) * 0.5;
  const bankNearZ = EXTERIOR_LEDGE_LAYOUT.lowerBankNearZ;
  const bankFarZ = EXTERIOR_LEDGE_LAYOUT.lowerBankFarZ;
  const bankDepth = Math.abs(bankFarZ - bankNearZ);
  const bankCenterZ = (bankNearZ + bankFarZ) * 0.5;
  const bankGeo = trackGeo(new THREE.PlaneGeometry(bankWidth, bankDepth, 52, 20));
  bankGeo.rotateX(-Math.PI / 2);
  const bPos = bankGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < bPos.count; i++) {
    const bx = bPos.getX(i); // -bankWidth/2 .. +bankWidth/2
    const bz = bPos.getZ(i); // -bankDepth/2 (far) .. +bankDepth/2 (near window)
    const worldX = bankCenterX + bx;
    const worldZ = bankCenterZ + bz;
    const u = (bx + bankWidth * 0.5) / bankWidth;
    // depthT = 0 directly beneath window ledge (+bankDepth/2), 1 at far courtyard blend (-bankDepth/2)
    const depthT = 1 - (bz + bankDepth * 0.5) / bankDepth;
    const elevY = evaluateCornerSafeSnowBankY(
      worldX,
      worldZ,
      'back-window',
      u,
      depthT,
      EXTERIOR_LEDGE_LAYOUT.lowerBankTopY,
      groundY,
    );
    bPos.setY(i, elevY);
  }
  bPos.needsUpdate = true;
  bankGeo.computeVertexNormals();

  const underWindowSnowBank = new THREE.Mesh(bankGeo, snowbankMat);
  underWindowSnowBank.position.set(bankCenterX, 0, bankCenterZ);
  group.add(underWindowSnowBank);

  // 5. Mid-depth translucent atmospheric winter mist veil separating the building from the 3D trees & snow
  const depthMistTex = trackTex(createDepthMistTexture());
  const depthMistMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xd0e2fa,
      map: depthMistTex,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      fog: false,
    }),
  );
  const depthMistPlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(18.0, 8.4)), depthMistMat);
  depthMistPlane.position.set(windowCenterX + 0.45, 1.15, -7.65);
  depthMistPlane.renderOrder = 1;
  group.add(depthMistPlane);

  // 6. Near-field 3D delicate icy icicles hanging outside the upper transom bar for close-up parallax depth
  const icicleMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xdbe9fb,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      fog: false,
    }),
  );
  const icicleCount = 15;
  for (let i = 0; i < icicleCount; i++) {
    const frac = (i + 0.5) / icicleCount;
    const ix = windowLeftX + 0.28 + frac * (windowW - 0.56);
    const len = 0.10 + ((i * 37) % 10) * 0.017;
    const rad = 0.014 + (i % 3) * 0.004;
    const icicle = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(rad, len, 6)), icicleMat);
    icicle.rotation.x = Math.PI;
    icicle.position.set(ix, windowTopY - 0.06 - len * 0.5, windowGlassZ - 0.06);
    icicle.renderOrder = 2;
    group.add(icicle);
  }

  let baseHaloOpacity = 0.72;
  let currentMood: ExteriorLightingMood = 'lamp';
  let bloodMoonActive = false;

  const applyExteriorAppearance = () => {
    const mood = currentMood;
    const isBlood = bloodMoonActive && mood === 'twilight';
    const pal = SHARED_EXTERIOR_PALETTE[mood];
    const skyCanvas = skyTex.image as HTMLCanvasElement;
    const sCtx = skyCanvas.getContext('2d');
    if (sCtx) {
      paintSkyDomeCanvas(sCtx, skyCanvas.width, skyCanvas.height, mood, isBlood);
      skyTex.needsUpdate = true;
    }

    if (isBlood) {
      vistaParallax?.setTintHex(BLOOD_MOON_SCENE_PALETTE.vistaTint);
      vistaParallax?.setDepthHaze(BLOOD_MOON_SCENE_PALETTE.mistTint, 0.18);
      groundMat.color.setHex(BLOOD_MOON_SCENE_PALETTE.groundTint);
      spruceMat.color.setHex(BLOOD_MOON_SCENE_PALETTE.spruceTint);
      spruceSnowMat.color.setHex(BLOOD_MOON_SCENE_PALETTE.spruceSnowTint);
      snowbankMat.color.setHex(BLOOD_MOON_SCENE_PALETTE.snowBankTint);
      outerLowerMat.color.setHex(BLOOD_MOON_SCENE_PALETTE.outerLowerTint);
      depthMistMat.color.setHex(BLOOD_MOON_SCENE_PALETTE.mistTint);
      depthMistMat.opacity = BLOOD_MOON_SCENE_PALETTE.mistOpacity;
      if (warmWindowHaloMat) {
        warmWindowHaloMat.color.setHex(BLOOD_MOON_SCENE_PALETTE.windowBloomTint);
        warmWindowHaloMat.opacity = 0.56;
      }
      if (magentaHaloMat) {
        magentaHaloMat.color.setHex(BLOOD_MOON_SCENE_PALETTE.windowBloomTint);
        magentaHaloMat.opacity = 0.68;
      }
      streetlamp.halo.material.color.setHex(BLOOD_MOON_SCENE_PALETTE.streetlampHaloTint);
      streetlamp.bulbMat.color.setHex(0xff5246);
      icicleMat.color.setHex(0xffb0b2);
      baseHaloOpacity = 0.90;
    } else if (mood === 'daylight') {
      vistaParallax?.setTintHex(0xffffff);
      vistaParallax?.setDepthHaze(pal.mistHex, 0.12);
      groundMat.color.setHex(0xf6f9fe);
      spruceMat.color.setHex(0xffffff);
      spruceSnowMat.color.setHex(0xeaf0f7);
      snowbankMat.color.setHex(pal.snowBankHex);
      outerLowerMat.color.setHex(0xb8c8da);
      depthMistMat.color.setHex(pal.mistHex);
      depthMistMat.opacity = 0.28;
      if (warmWindowHaloMat) {
        warmWindowHaloMat.color.setHex(0xffffff);
        warmWindowHaloMat.opacity = 0.04;
      }
      if (magentaHaloMat) {
        magentaHaloMat.color.setHex(0xffffff);
        magentaHaloMat.opacity = 0.08;
      }
      streetlamp.halo.material.color.setHex(0xffba5c);
      streetlamp.bulbMat.color.setHex(0xffd588);
      icicleMat.color.setHex(0xdbe9fb);
      baseHaloOpacity = 0.14;
    } else if (mood === 'twilight') {
      vistaParallax?.setTintHex(0xffffff);
      vistaParallax?.setDepthHaze(pal.mistHex, 0.16);
      groundMat.color.setHex(0xc2c6eb);
      spruceMat.color.setHex(0xc4bee8);
      spruceSnowMat.color.setHex(0xaeb4df);
      snowbankMat.color.setHex(pal.snowBankHex);
      outerLowerMat.color.setHex(0x5d6496);
      depthMistMat.color.setHex(pal.mistHex);
      depthMistMat.opacity = 0.36;
      if (warmWindowHaloMat) {
        warmWindowHaloMat.color.setHex(0xffffff);
        warmWindowHaloMat.opacity = 0.48;
      }
      if (magentaHaloMat) {
        magentaHaloMat.color.setHex(0xffffff);
        magentaHaloMat.opacity = 0.64;
      }
      streetlamp.halo.material.color.setHex(0xffba5c);
      streetlamp.bulbMat.color.setHex(0xffd588);
      icicleMat.color.setHex(0xdbe9fb);
      baseHaloOpacity = 0.80;
    } else {
      vistaParallax?.setTintHex(0xf8faff);
      vistaParallax?.setDepthHaze(pal.mistHex, 0.13);
      groundMat.color.setHex(0xe4effc);
      spruceMat.color.setHex(0xe4eefb);
      spruceSnowMat.color.setHex(0xb7cde8);
      snowbankMat.color.setHex(pal.snowBankHex);
      outerLowerMat.color.setHex(0x6f8bb2);
      depthMistMat.color.setHex(pal.mistHex);
      depthMistMat.opacity = 0.30;
      if (warmWindowHaloMat) {
        warmWindowHaloMat.color.setHex(0xffffff);
        warmWindowHaloMat.opacity = 0.42;
      }
      if (magentaHaloMat) {
        magentaHaloMat.color.setHex(0xffffff);
        magentaHaloMat.opacity = 0.58;
      }
      streetlamp.halo.material.color.setHex(0xffba5c);
      streetlamp.bulbMat.color.setHex(0xffd588);
      icicleMat.color.setHex(0xdbe9fb);
      baseHaloOpacity = 0.42;
    }

    twilightOwl.setTwilightActive(mood === 'twilight');
    twilightMoon.setTwilightActive(mood === 'twilight');
    twilightMoon.setBloodMoon(isBlood);
    twilightStars.setTwilightActive(mood === 'twilight');
    twilightStars.setBloodMoon(isBlood);
    twilightSanta.setTwilightActive(mood === 'twilight');
    twilightSanta.setBloodMoon(isBlood);
  };

  const setMood = (mood: ExteriorLightingMood) => {
    currentMood = mood;
    if (mood !== 'twilight') {
      bloodMoonActive = false;
    }
    vistaProcessor?.applyMood(mood);
    applyExteriorAppearance();
  };

  const setBloodMoon = (active: boolean) => {
    bloodMoonActive = active && currentMood === 'twilight';
    applyExteriorAppearance();
  };

  const update = (elapsedSec: number, dt: number = 0.016, idleDt?: number) => {
    vistaParallax?.setTime(elapsedSec);
    // Subtle winter breeze sway on the 3D midground spruce trees
    leftSpruce.rotation.z = Math.sin(elapsedSec * 0.65) * 0.011;
    rightSpruce.rotation.z = Math.cos(elapsedSec * 0.58 + 1.1) * 0.01;
    cornerSpruce.rotation.z = Math.sin(elapsedSec * 0.52 + 2.3) * 0.009;

    // Gentle organic shimmer on the courtyard streetlamp halo & distant window blooms
    const lanternPulse = 1 + Math.sin(elapsedSec * 3.1) * 0.04;
    streetlamp.halo.material.opacity = baseHaloOpacity * lanternPulse;
    const hs = 1.05 * (1 + Math.sin(elapsedSec * 2.4) * 0.03);
    streetlamp.halo.scale.set(hs, hs, 1);

    if (windowBlooms.length > 2) {
      const shimmer = 1 + Math.sin(elapsedSec * 1.9) * 0.04;
      windowBlooms[2].scale.set(1.25 * shimmer, 1.25 * shimmer, 1);
    }

    // Advance twilight owl arrival, streetlamp perch & departure flight
    twilightOwl.update(dt, elapsedSec, idleDt);
    // Advance twilight Moon silver/crimson glow, pulse & hover emphasis
    twilightMoon.update(dt, elapsedSec);
    // Advance custom-shader twinkling twilight starfield pulsation & fade
    twilightStars.update(dt, elapsedSec);
    // Advance flying Santa Claus & reindeer sleigh + shimmering golden stardust trail
    twilightSanta.update(dt, elapsedSec);
  };

  const leftSpruceBaseX = leftSpruce.position.x;
  const rightSpruceBaseX = rightSpruce.position.x;

  const setParallaxShift = (nx: number, ny: number) => {
    const cx = Number.isFinite(nx) ? Math.max(-1, Math.min(1, nx)) : 0;
    const cy = Number.isFinite(ny) ? Math.max(-1, Math.min(1, ny)) : 0;
    // True rigid multi-layer 3D parallax (zero pixel warping on brick walls or rooflines!)
    farVistaGroup.position.set(-cx * 0.22, -cy * 0.055, 0);
    leftSpruce.position.x = leftSpruceBaseX - cx * 0.085;
    rightSpruce.position.x = rightSpruceBaseX - cx * 0.085;
    vistaParallax?.setParallaxShift(cx, cy);
  };

  return {
    group,
    owlHitProxy: twilightOwl.hitProxy,
    moonHitProxy: twilightMoon.hitProxy,
    santaHitProxy: twilightSanta.hitProxy,
    setMood,
    setBloodMoon,
    setMoonHovered: twilightMoon.setHovered,
    setSantaHovered: twilightSanta.setHovered,
    setReducedMotion: twilightSanta.setReducedMotion,
    triggerSantaEasterEgg: twilightSanta.triggerEasterEgg,
    isSantaVisible: twilightSanta.isVisibleNow,
    setPixelRatio: twilightStars.setPixelRatio,
    setParallaxShift,
    update,
    getOwlState: twilightOwl.getState,
    setOwlHover: twilightOwl.setHoverState,
    setOwlCameraPosition: twilightOwl.setCameraPosition,
    notifyBookInteraction: twilightOwl.notifyBookInteraction,
    isOwlIdleAttentive: twilightOwl.isIdleAttentive,
    isOwlWingFlapping: twilightOwl.isWingFlapping,
    getOwlWingFlapCount: twilightOwl.getWingFlapCount,
    getOwlWingFlapSource: twilightOwl.getWingFlapSource,
    triggerOwlInteraction: twilightOwl.triggerInteraction,
    getOwlInteractionCount: twilightOwl.getInteractionCount,
    disposables,
  };
}
