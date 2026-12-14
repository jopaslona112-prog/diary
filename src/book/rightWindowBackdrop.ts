import * as THREE from 'three';
import { resolvePublicAssetUrl } from './assetUrl';
import {
  evaluateRightVistaCurveX,
  RIGHT_WINDOW_BOUNDS,
  type RightWindowMood,
} from './rightWindowMath';
import {
  evaluateHarmonizedBackVistaPixel,
  rgbToHexCss,
  SHARED_EXTERIOR_PALETTE,
} from './windowHarmonyMath';
import { createWindowParallaxMaterial } from './windowParallaxShader';
import { createSnowField, stepSnowField, WINDOW_ROOM_BOUNDS, type SnowFieldData } from './snowMath';
import {
  BUILDING_EXTERIOR_CORNER,
  EXTERIOR_LEDGE_LAYOUT,
  evaluateCornerSafeSnowBankY,
  evaluateWindowSnowHeight,
} from './windowSnowMath';
import { RIGHT_CURTAIN_LAYOUT } from './curtainMath';
import { createWindowCurtainAssembly } from './windowCurtains';
import { BLOOD_MOON_SCENE_PALETTE } from './twilightMoonMath';
import {
  createInitialRightShadeAliveState,
  evaluateRightShadeGeometry,
  resolveRightWindowBloodShadeTarget,
  RIGHT_SHADE_FACE_LANDMARKS,
  RIGHT_WINDOW_SHADE_LAYOUT,
  stepRightShadeAliveState,
  stepRightShadeSpring,
  triggerRightShadeAliveState,
  type RightShadeAliveState,
} from './rightWindowShadeMath';

export interface RightWindowSharedMaterials {
  wallMat: THREE.MeshStandardMaterial;
  woodTrimMat: THREE.MeshStandardMaterial;
  glazingBeadMat: THREE.MeshStandardMaterial;
  sillWoodMat: THREE.MeshStandardMaterial;
  revealMat: THREE.MeshStandardMaterial;
  brassMat: THREE.MeshStandardMaterial;
  darkGoldMat: THREE.MeshStandardMaterial;
  curtainMat: THREE.MeshStandardMaterial;
  tulleMat: THREE.MeshStandardMaterial;
  goldCordMat: THREE.MeshStandardMaterial;
  exteriorLedgeMat: THREE.MeshStandardMaterial;
  exteriorSnowMat: THREE.MeshStandardMaterial;
  glassMat: THREE.MeshStandardMaterial;
  fairyHaloMat: THREE.SpriteMaterial;
  fairyBulbMat: THREE.MeshStandardMaterial;
  fairyWireMat: THREE.MeshStandardMaterial;
  creamWaxMat: THREE.MeshStandardMaterial;
  honeyWaxMat: THREE.MeshStandardMaterial;
  amberJarMat: THREE.MeshStandardMaterial;
  flameMat: THREE.MeshBasicMaterial;
  candleHaloMat: THREE.SpriteMaterial;
  flakeTex: THREE.CanvasTexture;
}

export interface RightWindowRig {
  group: THREE.Group;
  hitProxy: THREE.Mesh;
  curtainHitMeshes: THREE.Mesh[];
  setCurtainFactor: (closeFactor: number, swayOffset: number) => void;
  update: (dt: number, elapsedSec: number) => void;
  setMood: (mood: RightWindowMood) => void;
  setBloodMoon: (active: boolean) => void;
  setParallaxShift: (nx: number, ny: number) => void;
  isBloodShadeActive: () => boolean;
  isBloodShadeAlive: () => boolean;
  getBloodShadeClickCount: () => number;
  triggerBloodShadeAlive: () => { alive: boolean; clickCount: number; isWakeUp: boolean } | null;
  setBloodShadePointer: (hovered: boolean, u?: number, v?: number) => void;
  disposables: Array<{ dispose: () => void }>;
}

const RIGHT_VISTA_ASSET_URL = new URL(
  '../assets/images/window_two_courtyard_hd_1796921860233.jpg',
  import.meta.url,
).href;
const BLOOD_MOON_RIGHT_SHADE_URL = resolvePublicAssetUrl(
  'assets/aistudio/image_3596386d.png',
);

/**
 * Loads the user's Blood Moon artwork onto a high-resolution woven blackout roller-shade
 * CanvasTexture with subtle top/bottom dark crimson hem margins so both top and bottom
 * captions stay 100% legible across the entire right window opening with zero distortion.
 */
function createBloodMoonRightShadeTexture(
  anisotropy: number,
  onReady?: () => void,
): THREE.CanvasTexture {
  const w = 1536;
  const h = 1152;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const paintBackdrop = () => {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0.0, '#140204');
    bgGrad.addColorStop(0.5, '#1d0306');
    bgGrad.addColorStop(1.0, '#090102');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);
  };
  paintBackdrop();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    paintBackdrop();

    const topPad = Math.round(h * RIGHT_WINDOW_SHADE_LAYOUT.topSafePaddingRatio);
    const bottomPad = Math.round(h * RIGHT_WINDOW_SHADE_LAYOUT.bottomSafePaddingRatio);
    const availW = w;
    const availH = Math.max(1, h - topPad - bottomPad);
    const imgW = img.naturalWidth || w;
    const imgH = img.naturalHeight || h;
    const imgAspect = imgW / imgH;
    const availAspect = availW / availH;

    let drawW = availW;
    let drawH = availH;
    if (imgAspect > availAspect) {
      drawW = availW;
      drawH = availW / imgAspect;
    } else {
      drawH = availH;
      drawW = availH * imgAspect;
    }
    const drawX = Math.round((availW - drawW) * 0.5);
    const drawY = Math.round(topPad + (availH - drawH) * 0.5);

    // Subtle edge-extended crimson backdrop fill behind lateral flanks if aspect differs slightly
    if (drawX > 0) {
      ctx.save();
      ctx.globalAlpha = 0.85;
      ctx.drawImage(img, 0, 0, Math.max(4, imgW * 0.04), imgH, 0, drawY, drawX + 4, drawH);
      ctx.drawImage(
        img,
        imgW - Math.max(4, imgW * 0.04),
        0,
        Math.max(4, imgW * 0.04),
        imgH,
        drawX + drawW - 4,
        drawY,
        w - (drawX + drawW) + 4,
        drawH,
      );
      ctx.restore();
    }

    ctx.drawImage(img, drawX, drawY, drawW, drawH);

    // Soft top-roller shadow & subtle matte woven-shade texture so it reads physically in 3D
    const topShadow = ctx.createLinearGradient(0, 0, 0, h * 0.06);
    topShadow.addColorStop(0.0, 'rgba(6, 0, 1, 0.34)');
    topShadow.addColorStop(1.0, 'rgba(6, 0, 1, 0)');
    ctx.fillStyle = topShadow;
    ctx.fillRect(0, 0, w, h * 0.06);

    ctx.fillStyle = 'rgba(255, 220, 220, 0.022)';
    for (let y = 0; y < h; y += 6) {
      ctx.fillRect(0, y, w, 1);
    }

    texture.needsUpdate = true;
    onReady?.();
  };
  img.src = BLOOD_MOON_RIGHT_SHADE_URL;

  return texture;
}

const RIGHT_VISTA_W = 1920;
const RIGHT_VISTA_H = 1080;

/**
 * Builds the ultra-HD 1920×1080 mood-harmonized CanvasTexture for Window 2 directly from the
 * Nano Banana 3 blue-hour Russian winter courtyard panorama (matching the user's real 5-story
 * white panel courtyard with zero static cars, glowing evening windows, and receding streetlamps).
 */
function createRightWindowVistaProcessor(
  anisotropy: number,
  onReady?: () => void,
  isSoftwareGl: boolean = false,
): {
  texture: THREE.CanvasTexture;
  applyMood: (mood: RightWindowMood) => void;
} {
  const vistaW = isSoftwareGl ? 1280 : RIGHT_VISTA_W;
  const vistaH = isSoftwareGl ? 720 : RIGHT_VISTA_H;
  const canvas = document.createElement('canvas');
  canvas.width = vistaW;
  canvas.height = vistaH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;

  let currentMood: RightWindowMood = 'lamp';
  let loadedImg: HTMLImageElement | null = null;
  let gradePixels: Uint8ClampedArray | null = null;
  const gradeW = 1280;
  const gradeH = 720;

  const paintFallback = (mood: RightWindowMood) => {
    const pal = SHARED_EXTERIOR_PALETTE[mood];
    const grad = ctx.createLinearGradient(0, 0, 0, vistaH);
    grad.addColorStop(0, rgbToHexCss(pal.zenith));
    grad.addColorStop(0.32, rgbToHexCss(pal.upper));
    grad.addColorStop(0.62, rgbToHexCss(pal.horizon));
    grad.addColorStop(1, rgbToHexCss(pal.lower));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, vistaW, vistaH);
  };

  paintFallback(currentMood);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;

  const applyFeatherMask = () => {
    ctx.save();
    ctx.globalCompositeOperation = 'destination-in';

    const vAlpha = ctx.createLinearGradient(0, 0, 0, vistaH);
    vAlpha.addColorStop(0.0, 'rgba(0,0,0,0)');
    vAlpha.addColorStop(0.07, 'rgba(0,0,0,1)');
    vAlpha.addColorStop(0.94, 'rgba(0,0,0,1)');
    vAlpha.addColorStop(1.0, 'rgba(0,0,0,0)');
    ctx.fillStyle = vAlpha;
    ctx.fillRect(0, 0, vistaW, vistaH);

    const hAlpha = ctx.createLinearGradient(0, 0, vistaW, 0);
    hAlpha.addColorStop(0.0, 'rgba(0,0,0,0)');
    hAlpha.addColorStop(0.06, 'rgba(0,0,0,1)');
    hAlpha.addColorStop(0.94, 'rgba(0,0,0,1)');
    hAlpha.addColorStop(1.0, 'rgba(0,0,0,0)');
    ctx.fillStyle = hAlpha;
    ctx.fillRect(0, 0, vistaW, vistaH);

    ctx.restore();
  };

  const renderGradedVista = (mood: RightWindowMood) => {
    currentMood = mood;
    if (!loadedImg) {
      paintFallback(mood);
      texture.needsUpdate = true;
      return;
    }

    ctx.clearRect(0, 0, vistaW, vistaH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    if (mood === 'lamp') {
      // Zero-overhead native blue-hour render (instant startup!)
      ctx.drawImage(loadedImg, 0, 0, vistaW, vistaH);
      applyFeatherMask();
      texture.needsUpdate = true;
      return;
    }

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
    ctx.drawImage(gradeCanvas, 0, 0, vistaW, vistaH);
    applyFeatherMask();
    texture.needsUpdate = true;
  };

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    loadedImg = img;
    renderGradedVista(currentMood);
    onReady?.();
  };
  img.src = RIGHT_VISTA_ASSET_URL;

  return {
    texture,
    applyMood: renderGradedVista,
  };
}

/** Generates a crisp procedural pale birch-bark texture with organic horizontal lenticel bands. */
function createBirchBarkTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#d4dce6';
  ctx.fillRect(0, 0, 128, 256);

  for (let y = 0; y < 256; y += 7) {
    const shade = 205 + ((y * 19) % 24);
    ctx.fillStyle = `rgb(${shade}, ${shade + 4}, ${shade + 10})`;
    ctx.fillRect(0, y, 128, 4);
  }
  for (let i = 0; i < 42; i++) {
    const x = (i * 37) % 108;
    const y = (i * 23) % 248;
    const w = 14 + ((i * 13) % 26);
    const h = 2 + (i % 3);
    ctx.fillStyle = i % 3 === 0 ? '#2b323d' : '#4a5362';
    ctx.fillRect(x, y, w, h);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** Generates a soft warm radial glow sprite texture for the 3D courtyard streetlamp lantern & snow pool. */
function createStreetlampGlowTexture(inner: string, mid: string, outer: string): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size * 0.5;
  const grad = ctx.createRadialGradient(half, half, 2, half, half, half);
  grad.addColorStop(0.0, inner);
  grad.addColorStop(0.36, mid);
  grad.addColorStop(1.0, outer);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds the complete right-wall winter window (recessed wall framing, handcrafted oiled-walnut
 * sill, corbels, mullions, transom, brass latch & hinges, cozy fairy lights & sill candles,
 * exterior snow pillow, sculpted 3D under-window snowbank, gently curved perspective-corrected
 * winter courtyard cyclorama, and falling 3D exterior snow).
 */
export function createRightSideWindow(
  materials: RightWindowSharedMaterials,
  anisotropy: number,
  onTextureReady?: () => void,
  isSoftwareGl: boolean = false,
  omitLegacyVista: boolean = false,
  options?: { snowCount?: number; enableFillLight?: boolean },
): RightWindowRig {
  const snowCount = options?.snowCount ?? 220;
  const enableFillLight = options?.enableFillLight ?? true;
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
    wallInnerX,
    wallDepth,
    sillY,
    bottomY,
    topY,
    transomY,
    backZ,
    frontZ,
    centerZ,
    width: windowW,
    height: windowH,
    vistaDistanceX,
    vistaWidthZ,
    vistaHeightY,
    vistaCenterY,
    vistaCurveDepth,
    snowBankNearX,
    snowBankFarX,
    snowBankTopY,
    snowBankFarY,
    snowBounds,
  } = RIGHT_WINDOW_BOUNDS;

  const { wallFrontZ, roomHeight } = WINDOW_ROOM_BOUNDS;
  const windowMidY = (bottomY + topY) * 0.5;
  const wallMidX = wallInnerX + wallDepth * 0.5;

  // 1. Right room return wall carved cleanly into 4 panels around the recessed window opening
  const wallBackExtentZ = wallFrontZ - wallDepth; // -2.50 (meets back wall exterior corner flush)
  const wallFrontExtentZ = wallFrontZ + 10.6; // +8.54

  const backPierLen = Math.max(0.4, backZ - wallBackExtentZ);
  const backPier = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(wallDepth, roomHeight + 1.2, backPierLen)),
    materials.wallMat,
  );
  backPier.position.set(wallMidX, roomHeight * 0.5 - 0.5, wallBackExtentZ + backPierLen * 0.5);
  backPier.receiveShadow = true;
  group.add(backPier);

  const frontPierLen = Math.max(0.4, wallFrontExtentZ - frontZ);
  const frontPier = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(wallDepth, roomHeight + 1.2, frontPierLen)),
    materials.wallMat,
  );
  frontPier.position.set(wallMidX, roomHeight * 0.5 - 0.5, frontZ + frontPierLen * 0.5);
  frontPier.receiveShadow = true;
  group.add(frontPier);

  const apronH = bottomY + 1.4;
  const apronGeo = trackGeo(new THREE.BoxGeometry(wallDepth, apronH, windowW + 0.04));
  // Normalize wallpaper UV density on the wide low apron wall so vertical stripes match the tall side piers seamlessly
  const apronUv = apronGeo.attributes.uv as THREE.BufferAttribute;
  const apronURepeat = (windowW + 0.04) / backPierLen;
  const apronVRepeat = apronH / (roomHeight + 1.2);
  for (let i = 0; i < apronUv.count; i++) {
    apronUv.setXY(i, apronUv.getX(i) * apronURepeat, apronUv.getY(i) * apronVRepeat);
  }
  apronUv.needsUpdate = true;
  const apronWall = new THREE.Mesh(apronGeo, materials.wallMat);
  apronWall.position.set(wallMidX, bottomY - apronH * 0.5, centerZ);
  apronWall.receiveShadow = true;
  group.add(apronWall);

  const headerH = Math.max(1.2, roomHeight - topY);
  const headerGeo = trackGeo(new THREE.BoxGeometry(wallDepth, headerH, windowW + 0.04));
  const headerUv = headerGeo.attributes.uv as THREE.BufferAttribute;
  const headerVRepeat = headerH / (roomHeight + 1.2);
  for (let i = 0; i < headerUv.count; i++) {
    headerUv.setXY(i, headerUv.getX(i) * apronURepeat, headerUv.getY(i) * headerVRepeat);
  }
  headerUv.needsUpdate = true;
  const headerWall = new THREE.Mesh(headerGeo, materials.wallMat);
  headerWall.position.set(wallMidX, topY + headerH * 0.5, centerZ);
  headerWall.receiveShadow = true;
  group.add(headerWall);

  // 2. Local window coordinate frame:
  //    Origin at (wallInnerX, 0, centerZ), rotated -90° around Y so:
  //    local +Z = into the room (-X), local -Z = outside (+X), local +X = viewer's right (+Z)
  const winFrame = new THREE.Group();
  winFrame.position.set(wallInnerX, 0, centerZ);
  winFrame.rotation.y = -Math.PI / 2;
  group.add(winFrame);

  const localWallFrontZ = 0;
  const localGlassZ = -wallDepth;
  const localWallMidZ = -wallDepth * 0.5;
  const localLeftX = -windowW * 0.5;
  const localRightX = windowW * 0.5;

  // Handcrafted oiled-walnut windowsill with bullnose lip, molded apron & carved corbels
  const sillDepth = wallDepth + 0.26;
  const sillW = windowW + 0.44;
  const sillCenterZ = localWallMidZ + 0.09;
  const sillFrontZ = sillCenterZ + sillDepth * 0.5;

  const sillMesh = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(sillW, 0.086, sillDepth)),
    materials.sillWoodMat,
  );
  sillMesh.position.set(0, sillY, sillCenterZ);
  sillMesh.receiveShadow = true;
  sillMesh.castShadow = true;
  winFrame.add(sillMesh);

  const sillBullnose = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.043, 0.043, sillW, 14)),
    materials.sillWoodMat,
  );
  sillBullnose.rotation.z = Math.PI / 2;
  sillBullnose.position.set(0, sillY, sillFrontZ);
  winFrame.add(sillBullnose);

  const sillApron = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(windowW + 0.32, 0.072, 0.058)),
    materials.woodTrimMat,
  );
  sillApron.position.set(0, sillY - 0.074, localWallFrontZ + 0.032);
  winFrame.add(sillApron);

  const sillApronBead = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(windowW + 0.26, 0.022, 0.074)),
    materials.glazingBeadMat,
  );
  sillApronBead.position.set(0, sillY - 0.114, localWallFrontZ + 0.038);
  winFrame.add(sillApronBead);

  const corbelShape = new THREE.Shape();
  corbelShape.moveTo(0, 0);
  corbelShape.lineTo(0.11, 0);
  corbelShape.bezierCurveTo(0.11, -0.06, 0.065, -0.08, 0.06, -0.14);
  corbelShape.bezierCurveTo(0.052, -0.19, 0.025, -0.22, 0, -0.24);
  corbelShape.closePath();
  const corbelGeo = trackGeo(
    new THREE.ExtrudeGeometry(corbelShape, {
      depth: 0.062,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.006,
      bevelSegments: 2,
    }),
  );
  corbelGeo.rotateY(-Math.PI / 2);
  for (const cx of [localLeftX - 0.08, localRightX + 0.14]) {
    const corbel = new THREE.Mesh(corbelGeo, materials.woodTrimMat);
    corbel.position.set(cx, sillY - 0.04, localWallFrontZ + 0.008);
    winFrame.add(corbel);
  }

  // Wood-lined window jambs & soffit reveals
  const revealSideGeo = trackGeo(new THREE.BoxGeometry(0.042, windowH, wallDepth));
  const leftReveal = new THREE.Mesh(revealSideGeo, materials.revealMat);
  leftReveal.position.set(localLeftX + 0.016, windowMidY, localWallMidZ);
  winFrame.add(leftReveal);

  const rightReveal = new THREE.Mesh(revealSideGeo, materials.revealMat);
  rightReveal.position.set(localRightX - 0.016, windowMidY, localWallMidZ);
  winFrame.add(rightReveal);

  const topReveal = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(windowW, 0.042, wallDepth)),
    materials.revealMat,
  );
  topReveal.position.set(0, topY - 0.016, localWallMidZ);
  winFrame.add(topReveal);

  // Classical pilaster casings + 3-tier crowned cornice lintel
  const trimThickness = 0.13;
  const trimDepth = 0.064;
  const sideTrimGeo = trackGeo(new THREE.BoxGeometry(trimThickness, windowH + trimThickness, trimDepth));
  const innerTrimBeadGeo = trackGeo(new THREE.BoxGeometry(0.032, windowH + 0.06, trimDepth + 0.022));

  const leftTrim = new THREE.Mesh(sideTrimGeo, materials.woodTrimMat);
  leftTrim.position.set(localLeftX - trimThickness * 0.46, windowMidY + 0.04, localWallFrontZ + 0.025);
  winFrame.add(leftTrim);

  const leftInnerBead = new THREE.Mesh(innerTrimBeadGeo, materials.glazingBeadMat);
  leftInnerBead.position.set(localLeftX - 0.012, windowMidY + 0.02, localWallFrontZ + 0.034);
  winFrame.add(leftInnerBead);

  const rightTrim = new THREE.Mesh(sideTrimGeo, materials.woodTrimMat);
  rightTrim.position.set(localRightX + trimThickness * 0.46, windowMidY + 0.04, localWallFrontZ + 0.025);
  winFrame.add(rightTrim);

  const rightInnerBead = new THREE.Mesh(innerTrimBeadGeo, materials.glazingBeadMat);
  rightInnerBead.position.set(localRightX + 0.012, windowMidY + 0.02, localWallFrontZ + 0.034);
  winFrame.add(rightInnerBead);

  const topTrimFrieze = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(windowW + trimThickness * 2.3, trimThickness * 1.15, trimDepth + 0.025)),
    materials.woodTrimMat,
  );
  topTrimFrieze.position.set(0, topY + trimThickness * 0.44, localWallFrontZ + 0.034);
  winFrame.add(topTrimFrieze);

  const topTrimBead = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(windowW + trimThickness * 2.55, 0.032, trimDepth + 0.055)),
    materials.glazingBeadMat,
  );
  topTrimBead.position.set(0, topY + trimThickness * 0.96, localWallFrontZ + 0.046);
  winFrame.add(topTrimBead);

  const topTrimCrown = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(windowW + trimThickness * 2.9, 0.056, trimDepth + 0.092)),
    materials.woodTrimMat,
  );
  topTrimCrown.position.set(0, topY + trimThickness * 1.24, localWallFrontZ + 0.062);
  winFrame.add(topTrimCrown);

  // Recessed timber window sash, mullions, transom bar, spandrels & brass casement latch
  const sashZ = localGlassZ + 0.048;
  const sashFrameThick = 0.084;
  const sashDepth = 0.088;

  const sashLeft = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(sashFrameThick, windowH, sashDepth)),
    materials.woodTrimMat,
  );
  sashLeft.position.set(localLeftX + sashFrameThick * 0.5, windowMidY, sashZ);
  winFrame.add(sashLeft);

  const sashRight = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(sashFrameThick, windowH, sashDepth)),
    materials.woodTrimMat,
  );
  sashRight.position.set(localRightX - sashFrameThick * 0.5, windowMidY, sashZ);
  winFrame.add(sashRight);

  const sashBottom = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(windowW, sashFrameThick, sashDepth)),
    materials.woodTrimMat,
  );
  sashBottom.position.set(0, bottomY + sashFrameThick * 0.5, sashZ);
  winFrame.add(sashBottom);

  const sashBottomBead = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(windowW - 0.06, 0.024, sashDepth + 0.022)),
    materials.glazingBeadMat,
  );
  sashBottomBead.position.set(0, bottomY + sashFrameThick + 0.008, sashZ + 0.008);
  winFrame.add(sashBottomBead);

  const sashTop = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(windowW, sashFrameThick, sashDepth)),
    materials.woodTrimMat,
  );
  sashTop.position.set(0, topY - sashFrameThick * 0.5, sashZ);
  winFrame.add(sashTop);

  // Two vertical mullions dividing panoramic center view + two flanking casements
  const mullionGeo = trackGeo(new THREE.BoxGeometry(0.056, windowH - 0.04, 0.078));
  const mullionBeadGeo = trackGeo(new THREE.BoxGeometry(0.026, windowH - 0.06, 0.098));
  const wingW = windowW * 0.25;
  const leftMullionX = localLeftX + wingW;
  const rightMullionX = localRightX - wingW;
  for (const mx of [leftMullionX, rightMullionX]) {
    const mullion = new THREE.Mesh(mullionGeo, materials.woodTrimMat);
    mullion.position.set(mx, windowMidY, sashZ);
    winFrame.add(mullion);

    const mBead = new THREE.Mesh(mullionBeadGeo, materials.glazingBeadMat);
    mBead.position.set(mx, windowMidY, sashZ + 0.01);
    winFrame.add(mBead);
  }

  // Horizontal transom bar matching back window elevation (y = 1.92) + brass rosettes & arched spandrels
  const transom = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(windowW - 0.08, 0.058, 0.076)),
    materials.woodTrimMat,
  );
  transom.position.set(0, transomY, sashZ);
  winFrame.add(transom);

  const transomBead = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(windowW - 0.08, 0.022, 0.096)),
    materials.glazingBeadMat,
  );
  transomBead.position.set(0, transomY + 0.014, sashZ + 0.01);
  winFrame.add(transomBead);

  const upperBarH = topY - transomY;
  const upperBarMidY = transomY + upperBarH * 0.5;
  const slimMuntinGeo = trackGeo(new THREE.BoxGeometry(0.028, upperBarH - 0.04, 0.048));
  const rosetteGeo = trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.014, 10));
  for (const ux of [-windowW * 0.125, windowW * 0.125]) {
    const uBar = new THREE.Mesh(slimMuntinGeo, materials.glazingBeadMat);
    uBar.position.set(ux, upperBarMidY, sashZ);
    winFrame.add(uBar);

    const rosette = new THREE.Mesh(rosetteGeo, materials.brassMat);
    rosette.rotation.x = Math.PI / 2;
    rosette.position.set(ux, transomY, sashZ + 0.05);
    winFrame.add(rosette);
  }

  const makeSpandrelGeo = (size: number) => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(size, 0);
    shape.quadraticCurveTo(size * 0.24, -size * 0.18, 0, -size);
    shape.closePath();
    return trackGeo(
      new THREE.ExtrudeGeometry(shape, {
        depth: 0.036,
        bevelEnabled: true,
        bevelThickness: 0.005,
        bevelSize: 0.004,
        bevelSegments: 2,
      }),
    );
  };
  const centerSpandrelGeo = makeSpandrelGeo(0.22);
  const sideSpandrelGeo = makeSpandrelGeo(0.15);
  const spandrelY = transomY - 0.028;
  const spandrelZ = sashZ - 0.012;
  const addSpandrelPair = (bayLeft: number, bayRight: number, geo: THREE.BufferGeometry) => {
    const leftSp = new THREE.Mesh(geo, materials.glazingBeadMat);
    leftSp.position.set(bayLeft, spandrelY, spandrelZ);
    winFrame.add(leftSp);

    const rightSp = new THREE.Mesh(geo, materials.glazingBeadMat);
    rightSp.scale.x = -1;
    rightSp.position.set(bayRight, spandrelY, spandrelZ);
    winFrame.add(rightSp);
  };
  addSpandrelPair(leftMullionX + 0.026, rightMullionX - 0.026, centerSpandrelGeo);
  addSpandrelPair(localLeftX + sashFrameThick, leftMullionX - 0.026, sideSpandrelGeo);
  addSpandrelPair(rightMullionX + 0.026, localRightX - sashFrameThick, sideSpandrelGeo);

  // Brass casement latch on the right mullion
  const latchGroup = new THREE.Group();
  latchGroup.position.set(rightMullionX, 1.08, sashZ + 0.056);
  const latchPlate = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.018, 0.125, 6, 10)), materials.brassMat);
  latchPlate.scale.set(1.0, 1.0, 0.45);
  latchGroup.add(latchPlate);
  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.008, 0.024),
    new THREE.Vector3(0.004, -0.012, 0.052),
    new THREE.Vector3(0.008, -0.068, 0.056),
    new THREE.Vector3(0.004, -0.118, 0.046),
  ]);
  latchGroup.add(
    new THREE.Mesh(trackGeo(new THREE.TubeGeometry(handleCurve, 12, 0.011, 8, false)), materials.brassMat),
  );
  winFrame.add(latchGroup);

  // Subtle warm fairy light garland draped along the right-window transom bar
  const garlandPoints: THREE.Vector3[] = [];
  const bulbGeo = trackGeo(new THREE.SphereGeometry(0.022, 10, 8));
  const garlandStartX = localLeftX + 0.16;
  const garlandEndX = localRightX - 0.16;
  const segTotal = 30;
  for (let i = 0; i <= segTotal; i++) {
    const t = i / segTotal;
    const x = garlandStartX + t * (garlandEndX - garlandStartX);
    const bayPhase = (t * 3) % 1;
    const sag = Math.sin(bayPhase * Math.PI) * 0.18;
    const y = transomY - 0.03 - sag;
    const z = sashZ + 0.072;
    garlandPoints.push(new THREE.Vector3(x, y, z));

    if (i > 0 && i < segTotal && i % 3 === 0) {
      const bulb = new THREE.Mesh(bulbGeo, materials.fairyBulbMat);
      bulb.position.set(x, y - 0.02, z + 0.008);
      winFrame.add(bulb);

      const halo = new THREE.Sprite(materials.fairyHaloMat);
      halo.position.set(x, y - 0.02, z + 0.016);
      halo.scale.set(0.22, 0.22, 1);
      winFrame.add(halo);
    }
  }
  const garlandWire = new THREE.Mesh(
    trackGeo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(garlandPoints), 36, 0.0055, 6, false)),
    materials.fairyWireMat,
  );
  winFrame.add(garlandWire);

  // Cozy candle trio resting on the oiled-walnut right windowsill
  const sillTopY = sillY + 0.042;
  const animatedCandles: Array<{
    flame: THREE.Mesh;
    halo: THREE.Sprite;
    haloBaseScale: number;
    phase: number;
  }> = [];
  const addSillCandle = (
    lx: number,
    lz: number,
    radius: number,
    height: number,
    style: 'cream' | 'honey' | 'jar',
    phase: number,
  ) => {
    const cg = new THREE.Group();
    cg.position.set(lx, sillTopY, lz);

    const dish = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(radius * 1.18, radius * 1.05, 0.014, 16)),
      materials.brassMat,
    );
    dish.position.y = 0.007;
    cg.add(dish);

    const bodyMat =
      style === 'jar'
        ? materials.amberJarMat
        : style === 'honey'
          ? materials.honeyWaxMat
          : materials.creamWaxMat;
    const body = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(radius, radius * 0.96, height, 16)),
      bodyMat,
    );
    body.position.y = 0.014 + height * 0.5;
    cg.add(body);

    const flameH = Math.max(0.068, Math.min(0.105, radius * 0.92));
    const flame = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(radius * 0.28, flameH, 10)),
      materials.flameMat,
    );
    flame.position.y = 0.014 + height + flameH * 0.44;
    cg.add(flame);

    const haloScale = 0.34 + radius * 1.75;
    const halo = new THREE.Sprite(materials.candleHaloMat);
    halo.position.set(0, 0.014 + height + flameH * 0.5, 0.015);
    halo.scale.set(haloScale, haloScale, 1);
    cg.add(halo);

    winFrame.add(cg);
    animatedCandles.push({ flame, halo, haloBaseScale: haloScale, phase });
  };
  addSillCandle(localLeftX + 0.54, -0.14, 0.086, 0.30, 'cream', 1.1);
  addSillCandle(localLeftX + 0.80, -0.09, 0.084, 0.18, 'jar', 2.8);
  addSillCandle(localRightX - 0.62, -0.12, 0.082, 0.24, 'honey', 4.2);

  // 3. Exterior sloped metal drip sill + lush 3D sculpted snow pillow resting outside the glass
  const exteriorLedgeW = windowW + EXTERIOR_LEDGE_LAYOUT.ledgeOverhangX * 2;
  const exteriorLedgeD = EXTERIOR_LEDGE_LAYOUT.ledgeDepth;
  const exteriorLedge = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(exteriorLedgeW, 0.062, exteriorLedgeD)),
    materials.exteriorLedgeMat,
  );
  exteriorLedge.position.set(0, bottomY - 0.032, localGlassZ - exteriorLedgeD * 0.5 + 0.01);
  exteriorLedge.rotation.x = Math.atan2(EXTERIOR_LEDGE_LAYOUT.ledgeSlopeDrop, exteriorLedgeD);
  winFrame.add(exteriorLedge);

  const snowPillowW = windowW + 0.14;
  const snowPillowD = exteriorLedgeD + 0.06;
  const snowPillowGeo = trackGeo(new THREE.BoxGeometry(snowPillowW, 1, snowPillowD, 40, 2, 12));
  const spPos = snowPillowGeo.attributes.position as THREE.BufferAttribute;
  const spUv = snowPillowGeo.attributes.uv as THREE.BufferAttribute;
  const baseBottomY = bottomY - 0.02;
  for (let i = 0; i < spPos.count; i++) {
    const lx = spPos.getX(i);
    const ly = spPos.getY(i);
    const lz = spPos.getZ(i);
    const u = (lx + snowPillowW * 0.5) / snowPillowW;
    const depthT = 1 - (lz + snowPillowD * 0.5) / snowPillowD;
    const ledgeDrop = depthT * EXTERIOR_LEDGE_LAYOUT.ledgeSlopeDrop;
    const snowH = evaluateWindowSnowHeight(u, depthT) * 0.62;
    const midRound = Math.sin((ly + 0.5) * Math.PI);
    const overhangZ = depthT > 0.82 ? -midRound * 0.034 * ((depthT - 0.82) / 0.18) : 0;
    const yFraction = ly + 0.5;
    spPos.setXYZ(i, lx, baseBottomY - ledgeDrop + yFraction * snowH, lz + overhangZ);
    spUv.setXY(i, u, 1 - depthT);
  }
  spPos.needsUpdate = true;
  spUv.needsUpdate = true;
  snowPillowGeo.computeVertexNormals();

  const outerSnowPillow = new THREE.Mesh(snowPillowGeo, materials.exteriorSnowMat);
  outerSnowPillow.position.set(0, 0, localGlassZ - snowPillowD * 0.5 - 0.015);
  winFrame.add(outerSnowPillow);

  // Delicate snow ribbon nestled along the exterior transom bar
  const transomSnowGeo = trackGeo(new THREE.BoxGeometry(windowW - 0.16, 0.044, 0.064, 24, 1, 3));
  const transomSnow = new THREE.Mesh(transomSnowGeo, materials.exteriorSnowMat);
  transomSnow.position.set(0, transomY + 0.04, localGlassZ - 0.036);
  winFrame.add(transomSnow);

  // Frosted winter glass pane (clear center, delicate icy filigree at corners & bottom rim)
  const glassPane = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(windowW - 0.08, windowH - 0.08)),
    materials.glassMat,
  );
  glassPane.position.set(0, windowMidY, localGlassZ);
  glassPane.renderOrder = 4;
  winFrame.add(glassPane);

  // Dedicated invisible click proxy right over the right window so clicking glides camera to admire the view
  const hitProxy = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(windowW, windowH)),
    trackMat(new THREE.MeshBasicMaterial({ visible: false })),
  );
  hitProxy.position.set(0, windowMidY, localWallFrontZ + 0.02);
  hitProxy.userData.isRightWindow = true;
  winFrame.add(hitProxy);

  // 3b. Matching ornate brass rod, finials, sliding rings, sheer tulle, plum-velvet drapes & gold tiebacks
  const rightCurtains = createWindowCurtainAssembly({
    windowLeftX: localLeftX,
    windowRightX: localRightX,
    windowTopY: topY,
    wallFrontZ: localWallFrontZ,
    rodZ: RIGHT_CURTAIN_LAYOUT.localRodZ,
    drapeZ: RIGHT_CURTAIN_LAYOUT.localDrapeZ,
    tulleZ: RIGHT_CURTAIN_LAYOUT.localTulleZ,
    layout: RIGHT_CURTAIN_LAYOUT,
    leftTulleWidth: 0.72,
    rightTulleWidth: 0.72,
    materials: {
      curtainMat: materials.curtainMat,
      tulleMat: materials.tulleMat,
      brassMat: materials.brassMat,
      goldCordMat: materials.goldCordMat,
      darkGoldMat: materials.darkGoldMat,
    },
  });
  winFrame.add(rightCurtains.group);
  disposables.push(...rightCurtains.disposables);

  // 3c. Blood Moon full-window roller shade ("шторка") tucked cleanly inside the top reveal:
  //     unrolls smoothly from top to sill across 100% of the right window opening when red mode activates.
  //     Clicking the picture brings the red cat portrait to life via custom GLSL facial animation
  //     (live iris gaze tracking, natural blinks, breathing, head sway, smile, ear twitches, ruby glint)
  //     while keeping both Russian white text captions 100% crisp and undistorted.
  const bloodShadeTex = trackTex(createBloodMoonRightShadeTexture(anisotropy, onTextureReady));
  const lm = RIGHT_SHADE_FACE_LANDMARKS;
  const bloodShadeUniforms = {
    uMap: { value: bloodShadeTex },
    uTime: { value: 0 },
    uAlive: { value: 0 },
    uBooPulse: { value: 0 },
    uBlink: { value: 0 },
    uGaze: { value: new THREE.Vector2(0, 0) },
    uHeadTilt: { value: 0 },
    uBreath: { value: 0 },
    uSmile: { value: 0 },
    uEarTwitch: { value: new THREE.Vector2(0, 0) },
    uLeftEye: { value: new THREE.Vector4(lm.leftEye.u, lm.leftEye.v, lm.leftEye.rx, lm.leftEye.ry) },
    uRightEye: { value: new THREE.Vector4(lm.rightEye.u, lm.rightEye.v, lm.rightEye.rx, lm.rightEye.ry) },
    uFaceCenter: { value: new THREE.Vector2(lm.faceCenter.u, lm.faceCenter.v) },
    uMouth: { value: new THREE.Vector4(lm.mouth.u, lm.mouth.v, lm.mouth.rx, lm.mouth.ry) },
    uLeftEar: { value: new THREE.Vector3(lm.leftEar.u, lm.leftEar.v, lm.leftEar.r) },
    uRightEar: { value: new THREE.Vector3(lm.rightEar.u, lm.rightEar.v, lm.rightEar.r) },
  };

  const bloodShadeMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: bloodShadeUniforms,
      side: THREE.FrontSide,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vNormalDir;
        void main() {
          vUv = uv;
          vNormalDir = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform float uTime;
        uniform float uAlive;
        uniform float uBooPulse;
        uniform float uBlink;
        uniform vec2 uGaze;
        uniform float uHeadTilt;
        uniform float uBreath;
        uniform float uSmile;
        uniform vec2 uEarTwitch;
        uniform vec4 uLeftEye;
        uniform vec4 uRightEye;
        uniform vec2 uFaceCenter;
        uniform vec4 uMouth;
        uniform vec3 uLeftEar;
        uniform vec3 uRightEar;

        varying vec2 vUv;
        varying vec3 vNormalDir;

        float isWhiteCaption(vec3 col) {
          // Artwork is crimson-red (low linear G & B); Russian captions are crisp pure white.
          return smoothstep(0.16, 0.36, min(col.g, col.b));
        }

        void main() {
          vec3 rawCol = texture2D(uMap, vUv).rgb;
          float rawTextMask = isWhiteCaption(rawCol);

          // Protect top ("Бу! Испугался?") and bottom ("Не бойся, я друг / Я тебя не обижу") bands
          float topCaptionZone = smoothstep(0.845, 0.885, vUv.y);
          float bottomCaptionZone = 1.0 - smoothstep(0.320, 0.365, vUv.y);
          float captionZone = clamp(topCaptionZone + bottomCaptionZone, 0.0, 1.0);

          vec2 p = vUv;

          if (uAlive > 0.001) {
            // 1. Organic head sway, breathing scale & "Бу!" forward zoom strictly inside caption-safe face band
            vec2 rel = p - uFaceCenter;
            float faceRad = length(vec2(rel.x / 0.37, rel.y / 0.27));
            float faceMask = (1.0 - smoothstep(0.42, 1.06, faceRad)) * (1.0 - captionZone) * uAlive;

            float ang = uHeadTilt * faceMask;
            float ca = cos(ang);
            float sa = sin(ang);
            vec2 rotRel = vec2(rel.x * ca - rel.y * sa, rel.x * sa + rel.y * ca);

            float zoom = 1.0 - (0.020 * uBreath + 0.058 * uBooPulse) * faceMask;
            rotRel *= zoom;
            rotRel.y -= (0.0075 * uBreath + 0.006 * uBooPulse) * faceMask;
            p = uFaceCenter + rotRel;

            // 2. Asymmetric feline ear-tip flicks (masked away from white caption letters)
            vec2 leRel = p - uLeftEar.xy;
            float leMask = (1.0 - smoothstep(0.02, uLeftEar.z, length(leRel))) * (1.0 - rawTextMask) * uAlive;
            p += vec2(0.015, -0.010) * uEarTwitch.x * leMask;

            vec2 reRel = p - uRightEar.xy;
            float reMask = (1.0 - smoothstep(0.02, uRightEar.z, length(reRel))) * (1.0 - rawTextMask) * uAlive;
            p += vec2(-0.015, -0.010) * uEarTwitch.y * reMask;

            // 3. Playful mischievous smile lift at outer mouth corners
            vec2 mRel = vec2((p.x - uMouth.x) / uMouth.z, (p.y - uMouth.y) / uMouth.w);
            float cornerBell = exp(-pow(abs(mRel.x) - 0.62, 2.0) * 3.6) * exp(-mRel.y * mRel.y * 3.0);
            float smileMask = cornerBell * (1.0 - captionZone) * uAlive;
            p.y -= 0.015 * uSmile * smileMask;
            p.x -= sign(mRel.x) * 0.009 * uSmile * smileMask;
          }

          // 4. Live eye iris gaze tracking + velvety feline eyelid blink
          vec2 sampleUv = p;
          float totalLidOverlay = 0.0;
          float totalLashCrease = 0.0;
          float totalEyeGlint = 0.0;

          if (uAlive > 0.001) {
            for (int e = 0; e < 2; e++) {
              vec4 eye = (e == 0) ? uLeftEye : uRightEye;
              vec2 eRel = vec2((p.x - eye.x) / eye.z, (p.y - eye.y) / eye.w);
              float eDist = length(eRel);
              float eyeField = 1.0 - smoothstep(0.76, 1.08, eDist);
              float irisMask = (1.0 - smoothstep(0.20, 0.88, eDist)) * uAlive;

              // Shift pupil smoothly toward gaze direction (negated UV offset moves features along +gaze)
              sampleUv -= uGaze * vec2(0.024, 0.014) * irisMask * (1.0 - uBlink * 0.75);

              // Subtle vertical lid pinch as eyelids descend
              float squash = uBlink * 0.35 * eyeField;
              sampleUv.y = mix(sampleUv.y, eye.y - eye.w * 0.28, squash);

              // Upper eyelid sweeps downward, lower lid meets it slightly below center
              float upperEdge = mix(1.12, -0.26, uBlink);
              float lowerEdge = mix(-1.12, -0.32, uBlink * 0.70);
              float blinkPresence = smoothstep(0.02, 0.11, uBlink);
              float upperLid = smoothstep(upperEdge - 0.16, upperEdge + 0.10, eRel.y);
              float lowerLid = 1.0 - smoothstep(lowerEdge - 0.10, lowerEdge + 0.16, eRel.y);
              float lidCov = clamp(upperLid + lowerLid, 0.0, 1.0) * eyeField * blinkPresence;
              totalLidOverlay = max(totalLidOverlay, lidCov);

              // Crisp dark lash line where upper and lower lids meet
              float creaseLine = exp(-pow((eRel.y - (upperEdge - 0.04)) * 7.5, 2.0)) * eyeField * smoothstep(0.28, 0.75, uBlink);
              totalLashCrease = max(totalLashCrease, creaseLine);

              // Luminous living ruby-amber specular eye catchlight that follows gaze
              vec2 glintCenter = vec2(0.18, 0.22) + uGaze * vec2(0.36, 0.26);
              float gDist = length((eRel - glintCenter) * vec2(2.6, 3.1));
              float glint = exp(-gDist * gDist * 4.5) * (1.0 - lidCov) * eyeField * uAlive;
              // Secondary subtle lower-rim crimson iris radiance
              float irisRing = exp(-pow((eDist - 0.44) * 3.8, 2.0)) * (1.0 - lidCov) * uAlive * (0.22 + 0.45 * uBooPulse);
              totalEyeGlint += glint * (0.68 + 0.65 * uBooPulse) + irisRing * 0.28;
            }
          }

          vec3 col = texture2D(uMap, clamp(sampleUv, 0.002, 0.998)).rgb;

          // Keep captions razor-sharp & unwarped even near edges of ear/smile warps
          float warpedTextMask = isWhiteCaption(col);
          float protectMask = max(rawTextMask, captionZone);
          col = mix(col, rawCol, clamp(protectMask + warpedTextMask * (1.0 - protectMask) * 0.65, 0.0, 1.0));

          // Apply velvety dark-crimson closed eyelids & dark lash crease
          vec3 eyelidTint = vec3(0.10, 0.012, 0.016) * (0.85 + 0.20 * (1.0 - vUv.y));
          col = mix(col, eyelidTint, totalLidOverlay * 0.94);
          col = mix(col, vec3(0.015, 0.002, 0.004), totalLashCrease * 0.92);

          // Add living ruby-amber eye catchlights
          col += vec3(1.15, 0.42, 0.30) * totalEyeGlint;

          // 5. Shimmering ruby-bead necklace sparkle (strictly outside white caption letters)
          if (uAlive > 0.001) {
            float neckBand = smoothstep(0.15, 0.20, vUv.y) * (1.0 - smoothstep(0.28, 0.34, vUv.y));
            float beadSpec = smoothstep(0.20, 0.42, rawCol.r) * (1.0 - rawTextMask);
            float shimmerWave =
              0.5 + 0.5 * sin(vUv.x * 64.0 + uTime * 4.2) * sin(vUv.x * 31.0 - uTime * 2.7 + vUv.y * 24.0);
            float sparkle = pow(shimmerWave, 4.0) * neckBand * beadSpec * uAlive * (0.55 + 0.75 * uBooPulse);
            col += vec3(0.95, 0.22, 0.20) * sparkle;
          }

          // 6. Subtle 3D woven-curtain directional shading + living crimson heartbeat aura on "Бу!" pulse
          float nShade = 0.88 + 0.14 * clamp(dot(normalize(vNormalDir), normalize(vec3(0.18, 0.24, 0.95))), 0.0, 1.0);
          float pulseGlow = 1.0 + uBooPulse * 0.18 * (1.0 - captionZone) + uAlive * 0.04 * sin(uTime * 2.4);
          col *= nShade * pulseGlow;

          // Keep clean text brightness legible without blowing out white letters
          col = mix(col, rawCol * 0.96, rawTextMask * 0.72);

          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    }),
  );

  const shadeW = RIGHT_WINDOW_SHADE_LAYOUT.width;
  const shadeZ = RIGHT_WINDOW_SHADE_LAYOUT.localZ;
  const shadeTopY = RIGHT_WINDOW_SHADE_LAYOUT.topY;

  // Top roller cassette tube & brass end brackets tucked flush under the top soffit reveal
  const shadeRollerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b1218,
      roughness: 0.72,
      metalness: 0.06,
    }),
  );
  const shadeRollerTube = new THREE.Mesh(
    trackGeo(
      new THREE.CylinderGeometry(
        RIGHT_WINDOW_SHADE_LAYOUT.rollerRadius,
        RIGHT_WINDOW_SHADE_LAYOUT.rollerRadius,
        shadeW + 0.02,
        18,
      ),
    ),
    shadeRollerMat,
  );
  shadeRollerTube.rotation.z = Math.PI / 2;
  shadeRollerTube.position.set(0, shadeTopY + 0.012, shadeZ - 0.008);
  winFrame.add(shadeRollerTube);

  const rollerCapGeo = trackGeo(new THREE.CylinderGeometry(0.042, 0.042, 0.024, 14));
  for (const side of [-1, 1] as const) {
    const cap = new THREE.Mesh(rollerCapGeo, materials.brassMat);
    cap.rotation.z = Math.PI / 2;
    cap.position.set(side * (shadeW * 0.5 + 0.012), shadeTopY + 0.012, shadeZ - 0.008);
    winFrame.add(cap);
  }

  // Hanging woven roller-shade fabric with subtle physical bow, dynamic unroll UVs, and 3D living bulge
  const shadeSegX = 20;
  const shadeSegY = 16;
  const shadeGeo = trackGeo(new THREE.PlaneGeometry(shadeW, 1, shadeSegX, shadeSegY));
  const shadePos = shadeGeo.attributes.position as THREE.BufferAttribute;
  const shadeUv = shadeGeo.attributes.uv as THREE.BufferAttribute;
  const shadeBaseU = new Float32Array(shadePos.count);
  const shadeBaseV = new Float32Array(shadePos.count);
  const shadeBaseBowZ = new Float32Array(shadePos.count);
  const shadeFaceBell = new Float32Array(shadePos.count);
  for (let i = 0; i < shadePos.count; i++) {
    const u = shadeUv.getX(i);
    const v = shadeUv.getY(i); // 0 bottom .. 1 top
    shadeBaseU[i] = u;
    shadeBaseV[i] = v;
    // Ultra-gentle woven curtain tension bow (zero text distortion, subtle 3D light catch)
    const bow = Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * 0.012;
    shadeBaseBowZ[i] = bow;
    // Smooth Gaussian bell centered on the cat's face for subtle 3D breathing & "Бу!" lunge bulge
    const du = (u - lm.faceCenter.u) / 0.29;
    const dv = (v - lm.faceCenter.v) / 0.24;
    shadeFaceBell[i] = Math.exp(-(du * du + dv * dv)) * Math.sin(u * Math.PI) * Math.sin(v * Math.PI);
    shadePos.setZ(i, bow);
  }
  shadePos.needsUpdate = true;
  shadeGeo.computeVertexNormals();

  const bloodShadeMesh = new THREE.Mesh(shadeGeo, bloodShadeMat);
  bloodShadeMesh.name = 'RightWindowBloodMoonShade';
  bloodShadeMesh.position.set(0, shadeTopY, shadeZ);
  bloodShadeMesh.visible = false;
  bloodShadeMesh.renderOrder = 3;
  winFrame.add(bloodShadeMesh);

  // Weighted antique-brass bottom hem bar + delicate right-edge pull cord & brass tassel finial
  const shadeHemGroup = new THREE.Group();
  shadeHemGroup.visible = false;
  const shadeHemBar = new THREE.Mesh(
    trackGeo(
      new THREE.CylinderGeometry(
        RIGHT_WINDOW_SHADE_LAYOUT.hemBarRadius,
        RIGHT_WINDOW_SHADE_LAYOUT.hemBarRadius,
        shadeW + 0.02,
        14,
      ),
    ),
    materials.brassMat,
  );
  shadeHemBar.rotation.z = Math.PI / 2;
  shadeHemGroup.add(shadeHemBar);

  const hemEndGeo = trackGeo(new THREE.SphereGeometry(0.024, 10, 8));
  for (const side of [-1, 1] as const) {
    const endOrb = new THREE.Mesh(hemEndGeo, materials.darkGoldMat);
    endOrb.position.set(side * (shadeW * 0.5 + 0.014), 0, 0);
    shadeHemGroup.add(endOrb);
  }

  const cordLen = 0.24;
  const pullCord = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.0045, 0.0045, cordLen, 6)),
    materials.goldCordMat,
  );
  pullCord.position.set(shadeW * 0.5 - 0.14, -cordLen * 0.5 - 0.01, 0.006);
  shadeHemGroup.add(pullCord);

  const pullFinial = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.018, 0.068, 10)),
    materials.brassMat,
  );
  pullFinial.position.set(shadeW * 0.5 - 0.14, -cordLen - 0.036, 0.006);
  shadeHemGroup.add(pullFinial);

  shadeHemGroup.position.set(0, shadeTopY, shadeZ + 0.008);
  winFrame.add(shadeHemGroup);

  // 4. Sculpted 3D under-window exterior snowbank cleanly bounded at the building corner (Z >= -2.62)
  //    so it NEVER juts out or floats in mid-air behind Window 1's exterior corner!
  const bankDepth = Math.abs(snowBankFarX - snowBankNearX);
  const bankMinWorldZ = BUILDING_EXTERIOR_CORNER.backWallNearZ; // -2.62 (meets Window 1's corner bank seamlessly)
  const bankMaxWorldZ = centerZ + windowW * 0.5 + 5.1;
  const bankWidth = bankMaxWorldZ - bankMinWorldZ;
  const bankCenterWorldZ = (bankMinWorldZ + bankMaxWorldZ) * 0.5;
  const bankCenterWorldX = (snowBankNearX + snowBankFarX) * 0.5;
  const bankGeo = trackGeo(new THREE.PlaneGeometry(bankWidth, bankDepth, 44, 18));
  bankGeo.rotateX(-Math.PI / 2);
  const bPos = bankGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < bPos.count; i++) {
    const bx = bPos.getX(i); // local +X in winFrame = world +Z
    const bz = bPos.getZ(i); // local +Z is near window (world -X), local -Z is outward (world +X)
    const worldZ = bankCenterWorldZ + bx;
    const worldX = bankCenterWorldX - bz;
    const u = (bx + bankWidth * 0.5) / bankWidth;
    const depthT = 1 - (bz + bankDepth * 0.5) / bankDepth;
    const elevY = evaluateCornerSafeSnowBankY(
      worldX,
      worldZ,
      'right-window',
      u,
      depthT,
      snowBankTopY,
      snowBankFarY,
    );
    bPos.setY(i, elevY);
  }
  bPos.needsUpdate = true;
  bankGeo.computeVertexNormals();

  const snowBankMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: SHARED_EXTERIOR_PALETTE.lamp.snowBankHex,
      fog: false,
    }),
  );
  const underWindowSnowBank = new THREE.Mesh(bankGeo, snowBankMat);
  underWindowSnowBank.position.set(
    bankCenterWorldZ - centerZ,
    0,
    -(bankCenterWorldX - wallInnerX),
  );
  winFrame.add(underWindowSnowBank);

  // 5. Gently Concave Perspective-Processed Winter Courtyard Cyclorama (skipped completely when unified panorama is active!)
  let vistaProcessor: ReturnType<typeof createRightWindowVistaProcessor> | null = null;
  let vistaParallax: ReturnType<typeof createWindowParallaxMaterial> | null = null;

  if (!omitLegacyVista) {
    vistaProcessor = createRightWindowVistaProcessor(anisotropy, onTextureReady, isSoftwareGl);
    trackTex(vistaProcessor.texture);

    const vistaGeo = trackGeo(new THREE.PlaneGeometry(vistaWidthZ, vistaHeightY, 44, 16));
    const vPos = vistaGeo.attributes.position as THREE.BufferAttribute;
    const baseLocalDepth = vistaDistanceX - wallInnerX;
    for (let i = 0; i < vPos.count; i++) {
      const vx = vPos.getX(i);
      const u = (vx + vistaWidthZ * 0.5) / vistaWidthZ;
      // Curve edges smoothly inward (+Z in winFrame local space = closer to room -X)
      const worldX = evaluateRightVistaCurveX(u, vistaDistanceX, vistaCurveDepth);
      const curveForwardOffset = vistaDistanceX - worldX;
      vPos.setZ(i, curveForwardOffset);
    }
    vPos.needsUpdate = true;
    vistaGeo.computeVertexNormals();

    vistaParallax = createWindowParallaxMaterial({
      kind: 'right-street',
      colorMap: vistaProcessor.texture,
      textureWidth: isSoftwareGl ? 1280 : RIGHT_VISTA_W,
      textureHeight: isSoftwareGl ? 720 : RIGHT_VISTA_H,
      parallaxScale: 0.005,
      sharpenStrength: 0.28,
      clarityBoost: 0.08,
      depthHazeColor: SHARED_EXTERIOR_PALETTE.lamp.mistHex,
      depthHazeStrength: 0.13,
      tintColor: 0xffffff,
      isSoftwareGl,
    });
    trackTex(vistaParallax.depthTexture);
    const vistaMat = trackMat(vistaParallax.material);
    const vistaMesh = new THREE.Mesh(vistaGeo, vistaMat);
    vistaMesh.position.set(0, vistaCenterY, -baseLocalDepth);
    vistaMesh.renderOrder = 0;
    winFrame.add(vistaMesh);
  }

  // 5b. Matching mid-depth translucent winter mist veil & exterior top icicles (echoes back window depth)
  const mistCanvas = document.createElement('canvas');
  mistCanvas.width = 256;
  mistCanvas.height = 128;
  const mCtx = mistCanvas.getContext('2d')!;
  const mGrad = mCtx.createLinearGradient(0, 0, 0, 128);
  mGrad.addColorStop(0.0, 'rgba(255,255,255,0)');
  mGrad.addColorStop(0.48, 'rgba(255,255,255,0.08)');
  mGrad.addColorStop(0.80, 'rgba(255,255,255,0.22)');
  mGrad.addColorStop(1.0, 'rgba(255,255,255,0.34)');
  mCtx.fillStyle = mGrad;
  mCtx.fillRect(0, 0, 256, 128);
  const rightMistTex = trackTex(new THREE.CanvasTexture(mistCanvas));
  rightMistTex.colorSpace = THREE.SRGBColorSpace;

  const rightMistMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: SHARED_EXTERIOR_PALETTE.lamp.mistHex,
      map: rightMistTex,
      transparent: true,
      opacity: SHARED_EXTERIOR_PALETTE.lamp.mistOpacity,
      depthWrite: false,
      fog: false,
    }),
  );
  const rightMistPlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(14.0, 7.6)), rightMistMat);
  rightMistPlane.position.set(0, 0.85, -5.45);
  rightMistPlane.renderOrder = 1;
  winFrame.add(rightMistPlane);

  const icicleMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xdbe9fb,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
      fog: false,
    }),
  );
  const icicleCount = 12;
  for (let i = 0; i < icicleCount; i++) {
    const frac = (i + 0.5) / icicleCount;
    const ix = localLeftX + 0.24 + frac * (windowW - 0.48);
    const len = 0.09 + ((i * 29) % 10) * 0.015;
    const rad = 0.013 + (i % 3) * 0.004;
    const icicle = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(rad, len, 6)), icicleMat);
    icicle.rotation.x = Math.PI;
    icicle.position.set(ix, topY - 0.06 - len * 0.5, localGlassZ - 0.06);
    icicle.renderOrder = 2;
    winFrame.add(icicle);
  }

  // 6. Dedicated falling 3D exterior snow drifting outside the right window between glass & apartment building
  const rightSnowField: SnowFieldData = createSnowField(snowCount, snowBounds, 202699);
  const snowGeo = trackGeo(new THREE.BufferGeometry());
  const snowPosAttr = new THREE.BufferAttribute(rightSnowField.positions, 3);
  snowPosAttr.setUsage(THREE.DynamicDrawUsage);
  snowGeo.setAttribute('position', snowPosAttr);

  const rightSnowMat = trackMat(
    new THREE.PointsMaterial({
      color: 0xf4f8ff,
      map: materials.flakeTex,
      size: 0.135,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.90,
      depthWrite: false,
      blending: THREE.NormalBlending,
      fog: false,
    }),
  );
  const rightSnowPoints = new THREE.Points(snowGeo, rightSnowMat);
  rightSnowPoints.renderOrder = 3;
  group.add(rightSnowPoints);

  // 6b. Multi-Layer 3D Parallax Exterior Courtyard Diorama (X = 9.2 .. 12.4, between glass & panorama)
  //     Creates genuine volumetric depth & foreground occlusion parallax as cars glide past!
  const parallaxDiorama = new THREE.Group();
  group.add(parallaxDiorama);

  const birchBarkTex = trackTex(createBirchBarkTexture());
  const lampHaloTex = trackTex(
    createStreetlampGlowTexture(
      'rgba(255, 240, 196, 0.92)',
      'rgba(255, 198, 118, 0.42)',
      'rgba(255, 176, 86, 0.0)',
    ),
  );
  const snowPoolTex = trackTex(
    createStreetlampGlowTexture(
      'rgba(255, 212, 142, 0.56)',
      'rgba(255, 190, 112, 0.24)',
      'rgba(255, 176, 94, 0.0)',
    ),
  );

  const parallaxSnowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc8daf0,
      emissive: 0x3b567e,
      emissiveIntensity: 0.24,
      roughness: 0.90,
      metalness: 0.02,
      fog: false,
    }),
  );
  const birchBarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc2d4ea,
      map: birchBarkTex,
      emissive: 0x263a5a,
      emissiveIntensity: 0.18,
      roughness: 0.86,
      metalness: 0.02,
      fog: false,
    }),
  );
  const darkTwigMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2b3648,
      roughness: 0.88,
      metalness: 0.04,
      fog: false,
    }),
  );
  const weatheredTimberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x363d4a,
      roughness: 0.86,
      metalness: 0.06,
      fog: false,
    }),
  );
  const ironPoleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e2632,
      roughness: 0.52,
      metalness: 0.72,
      fog: false,
    }),
  );
  const lampBulbMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffe6b0,
      fog: false,
    }),
  );
  const lampHaloMat = trackMat(
    new THREE.SpriteMaterial({
      map: lampHaloTex,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    }),
  );
  const lampSnowPoolMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: snowPoolTex,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    }),
  );

  // Layer A (X=9.28, Z=-2.32): Grounded near-left corner snowdrift seated flush into the snowbank slope
  const leftCornerGroup = new THREE.Group();
  leftCornerGroup.position.set(9.28, -1.10, -2.32);

  const leftDrift = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.95, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5)),
    parallaxSnowMat,
  );
  leftDrift.scale.set(1.15, 0.42, 1.35);
  leftCornerGroup.add(leftDrift);

  if (!omitLegacyVista) {
    const birchTrunk = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.036, 0.062, 3.85, 10)),
      birchBarkMat,
    );
    birchTrunk.position.set(0, 1.90, 0);
    birchTrunk.rotation.z = 0.03;
    leftCornerGroup.add(birchTrunk);

    const limbGeo = trackGeo(new THREE.CylinderGeometry(0.008, 0.020, 1.15, 6));
    const branchSpecs: ReadonlyArray<{ y: number; rotZ: number; rotY: number; scale: number }> = [
      { y: 1.55, rotZ: 0.58, rotY: 0.35, scale: 0.85 },
      { y: 1.95, rotZ: -0.52, rotY: 1.15, scale: 0.92 },
      { y: 2.38, rotZ: 0.46, rotY: -0.45, scale: 1.05 },
      { y: 2.75, rotZ: -0.48, rotY: 0.85, scale: 0.88 },
      { y: 3.12, rotZ: 0.42, rotY: 1.65, scale: 0.72 },
    ];
    for (const br of branchSpecs) {
      const limb = new THREE.Mesh(limbGeo, darkTwigMat);
      limb.position.set(0, br.y, 0);
      limb.rotation.y = br.rotY;
      limb.rotation.z = br.rotZ;
      limb.scale.setScalar(br.scale);
      limb.translateY(0.42 * br.scale);
      leftCornerGroup.add(limb);
    }
  }
  parallaxDiorama.add(leftCornerGroup);

  // Layer B (X=9.55..9.90, Z=+2.68..+3.95): Foreground right snow-capped courtyard timber bollards & iron rail
  // Peeks cleanly above the exterior window snowdrift closer than the receding road for true occlusion parallax!
  const bollardPostGeo = trackGeo(new THREE.CylinderGeometry(0.036, 0.044, 0.56, 10));
  const bollardCapGeo = trackGeo(new THREE.SphereGeometry(0.052, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52));
  const bollardPoints: ReadonlyArray<[number, number, number]> = [
    [9.55, -0.34, 2.68],
    [9.72, -0.32, 3.30],
    [9.90, -0.30, 3.92],
  ];
  for (const [bx, by, bz] of bollardPoints) {
    const postGrp = new THREE.Group();
    postGrp.position.set(bx, by, bz);

    const post = new THREE.Mesh(bollardPostGeo, weatheredTimberMat);
    post.position.y = 0.28;
    postGrp.add(post);

    const snowCap = new THREE.Mesh(bollardCapGeo, parallaxSnowMat);
    snowCap.scale.set(1.06, 0.65, 1.06);
    snowCap.position.y = 0.55;
    postGrp.add(snowCap);

    parallaxDiorama.add(postGrp);
  }

  // Subtle weathered wrought-iron guard rail linking the foreground snow-capped courtyard posts
  const railCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(9.55, 0.08, 2.68),
    new THREE.Vector3(9.72, 0.06, 3.30),
    new THREE.Vector3(9.90, 0.11, 3.92),
  ]);
  const bollardRail = new THREE.Mesh(
    trackGeo(new THREE.TubeGeometry(railCurve, 14, 0.012, 6, false)),
    ironPoleMat,
  );
  parallaxDiorama.add(bollardRail);

  // Layer C (X=11.55, Z=+4.38): Mid-right sculpted 3D cast-iron Russian courtyard streetlamp with warm snow glow
  const rightLampGroup = new THREE.Group();
  rightLampGroup.position.set(11.55, -0.44, 4.38);

  const lampPlinth = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.056, 0.082, 0.44, 12)),
    ironPoleMat,
  );
  lampPlinth.position.y = 0.22;
  rightLampGroup.add(lampPlinth);

  const lampShaft = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.026, 0.046, 2.12, 12)),
    ironPoleMat,
  );
  lampShaft.position.y = 1.44;
  rightLampGroup.add(lampShaft);

  const lampArmCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 2.42, 0),
    new THREE.Vector3(0.03, 2.68, -0.22),
    new THREE.Vector3(0.05, 2.60, -0.52),
  ]);
  const lampArm = new THREE.Mesh(
    trackGeo(new THREE.TubeGeometry(lampArmCurve, 14, 0.017, 8, false)),
    ironPoleMat,
  );
  rightLampGroup.add(lampArm);

  const lampHood = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.135, 0.078, 14)),
    ironPoleMat,
  );
  lampHood.position.set(0.05, 2.58, -0.54);
  rightLampGroup.add(lampHood);

  const lampHoodSnow = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.112, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.44)),
    parallaxSnowMat,
  );
  lampHoodSnow.scale.set(1.0, 0.34, 1.0);
  lampHoodSnow.position.set(0.05, 2.61, -0.54);
  rightLampGroup.add(lampHoodSnow);

  const lampBulb = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.054, 10, 8)), lampBulbMat);
  lampBulb.position.set(0.05, 2.52, -0.54);
  rightLampGroup.add(lampBulb);

  const rightLampHalo = new THREE.Sprite(lampHaloMat);
  rightLampHalo.position.set(0.05, 2.50, -0.54);
  rightLampHalo.scale.set(1.26, 1.26, 1);
  rightLampHalo.renderOrder = 3;
  rightLampGroup.add(rightLampHalo);

  const rightLampSnowPool = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(2.35, 2.10)),
    lampSnowPoolMat,
  );
  rightLampSnowPool.rotation.x = -Math.PI * 0.5;
  rightLampSnowPool.position.set(0.08, 0.08, -0.62);
  rightLampSnowPool.renderOrder = 2;
  rightLampGroup.add(rightLampSnowPool);
  const lampBaseDrift = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.42, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5)),
    parallaxSnowMat,
  );
  lampBaseDrift.scale.set(1.25, 0.34, 1.35);
  lampBaseDrift.position.set(0, -0.02, 0);
  rightLampGroup.add(lampBaseDrift);
  parallaxDiorama.add(rightLampGroup);

  // Subtle cool winter daylight / blue-hour bounce entering through the right window glass
  // Omitted from the scene graph on mobile GPUs to keep PBR fragment PointLight loops lightweight
  const rightWindowFill = new THREE.PointLight(0x98bde8, 1.05, 9.5, 1.6);
  rightWindowFill.position.set(wallInnerX - 0.55, 1.95, centerZ);
  if (enableFillLight) {
    group.add(rightWindowFill);
  }

  let baseRightFillIntensity = 1.08;
  let currentCloseFactor = 0;
  let currentSwayOffset = 0;
  let currentMood: RightWindowMood = 'lamp';
  let bloodMoonActive = false;

  // Dedicated smooth spring state for the Blood Moon full-window roller shade ("шторка")
  let shadeCloseFactor = 0;
  let shadeVelocity = 0;
  let shadeSettled = true;
  let shadeTargetClosed = false;

  // Interactive living-portrait animation state (activated when clicking the Blood Moon picture)
  let shadeAliveState: RightShadeAliveState = createInitialRightShadeAliveState();
  let shadePointerHovered = false;
  let shadePointerU = 0.51;
  let shadePointerV = 0.61;
  let lastAppliedBulge = 0;

  const updateRightFillLight = () => {
    const effectiveOcclusion = Math.max(
      bloodMoonActive && currentMood === 'twilight' ? 0 : currentCloseFactor,
      shadeCloseFactor,
    );
    rightWindowFill.intensity = baseRightFillIntensity * (1 - effectiveOcclusion * 0.78);
  };

  const applyBloodShadeDeformation = (bulge: number) => {
    if (Math.abs(bulge - lastAppliedBulge) < 0.0004) return;
    lastAppliedBulge = bulge;
    for (let i = 0; i < shadeBaseV.length; i++) {
      shadePos.setZ(i, shadeBaseBowZ[i] + shadeFaceBell[i] * bulge);
    }
    shadePos.needsUpdate = true;
    shadeGeo.computeVertexNormals();
  };

  const syncBloodShadeUniforms = (elapsedSec: number) => {
    bloodShadeUniforms.uTime.value = elapsedSec;
    bloodShadeUniforms.uAlive.value = shadeAliveState.aliveBlend;
    bloodShadeUniforms.uBooPulse.value = shadeAliveState.booPulse;
    bloodShadeUniforms.uBlink.value = shadeAliveState.blinkAmount;
    bloodShadeUniforms.uGaze.value.set(shadeAliveState.gazeX, shadeAliveState.gazeY);
    bloodShadeUniforms.uHeadTilt.value = shadeAliveState.headTiltRad;
    bloodShadeUniforms.uBreath.value = shadeAliveState.breathAmount;
    bloodShadeUniforms.uSmile.value = shadeAliveState.smileAmount;
    bloodShadeUniforms.uEarTwitch.value.set(
      shadeAliveState.leftEarTwitch,
      shadeAliveState.rightEarTwitch,
    );
  };

  const applyBloodShadeVisuals = (factor: number) => {
    const geom = evaluateRightShadeGeometry(factor);
    bloodShadeMesh.visible = geom.visible;
    shadeHemGroup.visible = geom.visible;
    shadeRollerTube.rotation.x = geom.rollerRotationRad;

    if (geom.visible) {
      bloodShadeMesh.scale.set(1, geom.dropHeight, 1);
      bloodShadeMesh.position.set(0, geom.centerY, shadeZ);

      const uvSpan = geom.topUvV - geom.bottomUvV;
      for (let i = 0; i < shadeBaseV.length; i++) {
        shadeUv.setY(i, geom.bottomUvV + shadeBaseV[i] * uvSpan);
      }
      shadeUv.needsUpdate = true;

      shadeHemGroup.position.set(0, geom.bottomBarY, shadeZ + 0.008);
    }

    updateRightFillLight();
  };

  const syncRightVelvetDrapes = () => {
    // In Blood Moon mode keep the plum-velvet side drapes parted cleanly so they frame
    // the full-window Blood Moon picture shade rather than covering it up.
    const isBlood = resolveRightWindowBloodShadeTarget(currentMood, bloodMoonActive);
    const effectiveDrapeClose = isBlood ? 0 : currentCloseFactor;
    const effectiveSway = isBlood ? 0 : currentSwayOffset;
    rightCurtains.applyCloseFactor(effectiveDrapeClose, effectiveSway);
    updateRightFillLight();
  };

  const setCurtainFactor = (closeFactor: number, swayOffset: number) => {
    currentCloseFactor = closeFactor;
    currentSwayOffset = swayOffset;
    syncRightVelvetDrapes();
  };

  const applyRightWindowAppearance = () => {
    const mood = currentMood;
    const isBlood = resolveRightWindowBloodShadeTarget(mood, bloodMoonActive);
    const pal = SHARED_EXTERIOR_PALETTE[mood];

    if (shadeTargetClosed !== isBlood) {
      shadeTargetClosed = isBlood;
      shadeSettled = false;
    }

    if (!isBlood && (shadeAliveState.alive || shadeAliveState.clickCount > 0)) {
      shadeAliveState = createInitialRightShadeAliveState();
      shadePointerHovered = false;
      applyBloodShadeDeformation(0);
      syncBloodShadeUniforms(0);
    }

    if (isBlood) {
      vistaParallax?.setTintHex(BLOOD_MOON_SCENE_PALETTE.vistaTint);
      vistaParallax?.setDepthHaze(BLOOD_MOON_SCENE_PALETTE.mistTint, 0.18);
      snowBankMat.color.setHex(BLOOD_MOON_SCENE_PALETTE.snowBankTint);
      parallaxSnowMat.color.setHex(BLOOD_MOON_SCENE_PALETTE.snowBankTint);
      parallaxSnowMat.emissive.setHex(0x4a1824);
      lampHaloMat.opacity = 0.82;
      lampSnowPoolMat.opacity = 0.48;
      lampBulbMat.color.setHex(0xffc88a);
      rightMistMat.color.setHex(BLOOD_MOON_SCENE_PALETTE.mistTint);
      rightMistMat.opacity = BLOOD_MOON_SCENE_PALETTE.mistOpacity;
      rightSnowMat.color.setHex(BLOOD_MOON_SCENE_PALETTE.snowFlakeColor);
      rightSnowMat.opacity = 0.90;
      icicleMat.color.setHex(0xffb0b2);
      rightWindowFill.color.setHex(BLOOD_MOON_SCENE_PALETTE.windowMoonFill);
      baseRightFillIntensity = 2.05;
    } else {
      vistaParallax?.setTintHex(0xffffff);
      vistaParallax?.setDepthHaze(pal.mistHex, mood === 'twilight' ? 0.17 : mood === 'daylight' ? 0.11 : 0.14);
      snowBankMat.color.setHex(pal.snowBankHex);
      parallaxSnowMat.color.setHex(pal.snowBankHex);
      rightMistMat.color.setHex(pal.mistHex);
      rightMistMat.opacity = pal.mistOpacity;
      rightSnowMat.color.setHex(0xf4f8ff);
      icicleMat.color.setHex(0xdbe9fb);
      if (mood === 'daylight') {
        parallaxSnowMat.emissive.setHex(0x9fb2c8);
        parallaxSnowMat.emissiveIntensity = 0.34;
        lampHaloMat.opacity = 0.08;
        lampSnowPoolMat.opacity = 0.04;
        lampBulbMat.color.setHex(0xe8edf4);
        rightWindowFill.color.setHex(0xdceafa);
        baseRightFillIntensity = 1.55;
        rightSnowMat.opacity = 0.92;
      } else if (mood === 'twilight') {
        parallaxSnowMat.emissive.setHex(0x363d6e);
        parallaxSnowMat.emissiveIntensity = 0.22;
        lampHaloMat.opacity = 0.88;
        lampSnowPoolMat.opacity = 0.56;
        lampBulbMat.color.setHex(0xffe09c);
        rightWindowFill.color.setHex(0x8884d8);
        baseRightFillIntensity = 1.15;
        rightSnowMat.opacity = 0.88;
      } else {
        parallaxSnowMat.emissive.setHex(0x3b567e);
        parallaxSnowMat.emissiveIntensity = 0.24;
        lampHaloMat.opacity = 0.78;
        lampSnowPoolMat.opacity = 0.50;
        lampBulbMat.color.setHex(0xffe6b0);
        rightWindowFill.color.setHex(0x8cb5ec);
        baseRightFillIntensity = 1.08;
        rightSnowMat.opacity = 0.92;
      }
    }
    syncRightVelvetDrapes();
  };

  const setMood = (mood: RightWindowMood) => {
    currentMood = mood;
    if (mood !== 'twilight') {
      bloodMoonActive = false;
    }
    vistaProcessor?.applyMood(mood);
    applyRightWindowAppearance();
  };

  const setBloodMoon = (active: boolean) => {
    bloodMoonActive = active && currentMood === 'twilight';
    applyRightWindowAppearance();
  };

  const isBloodShadeActive = () => resolveRightWindowBloodShadeTarget(currentMood, bloodMoonActive);

  const triggerBloodShadeAlive = () => {
    if (!isBloodShadeActive()) return null;
    const res = triggerRightShadeAliveState(shadeAliveState);
    shadeAliveState = res.state;
    syncBloodShadeUniforms(bloodShadeUniforms.uTime.value);
    return {
      alive: shadeAliveState.alive,
      clickCount: shadeAliveState.clickCount,
      isWakeUp: res.isWakeUp,
    };
  };

  const setBloodShadePointer = (hovered: boolean, u?: number, v?: number) => {
    shadePointerHovered = hovered && isBloodShadeActive();
    if (hovered && typeof u === 'number' && typeof v === 'number') {
      shadePointerU = u;
      shadePointerV = v;
    }
  };

  const update = (dt: number, elapsedSec: number) => {
    vistaParallax?.setTime(elapsedSec);
    stepSnowField(rightSnowField, dt, elapsedSec);
    snowPosAttr.needsUpdate = true;

    const shadeTarget = shadeTargetClosed ? 1 : 0;
    if (!shadeSettled || Math.abs(shadeTarget - shadeCloseFactor) > 0.001) {
      const next = stepRightShadeSpring(shadeCloseFactor, shadeTarget, shadeVelocity, dt);
      shadeCloseFactor = next.value;
      shadeVelocity = next.velocity;
      shadeSettled = next.settled;
      applyBloodShadeVisuals(shadeCloseFactor);
    }

    const shadeActive = isBloodShadeActive();
    if (shadeAliveState.alive || shadeAliveState.aliveBlend > 0) {
      shadeAliveState = stepRightShadeAliveState(
        shadeAliveState,
        {
          shadeActive,
          hovered: shadePointerHovered,
          pointerU: shadePointerU,
          pointerV: shadePointerV,
        },
        dt,
        elapsedSec,
      );
      syncBloodShadeUniforms(elapsedSec);
      const effectiveBulge = shadeAliveState.forwardBulge * Math.min(1, shadeCloseFactor * 1.15);
      applyBloodShadeDeformation(effectiveBulge);
    } else if (lastAppliedBulge !== 0) {
      applyBloodShadeDeformation(0);
    }

    for (let i = 0; i < animatedCandles.length; i++) {
      const c = animatedCandles[i];
      const f =
        Math.sin(elapsedSec * 7.2 + c.phase) * 0.09 +
        Math.sin(elapsedSec * 13.1 + c.phase * 1.6) * 0.05;
      c.flame.scale.set(1 + f * 0.35, 1 + f * 0.72, 1 + f * 0.35);
      const hs = c.haloBaseScale * (1 + f * 0.14);
      c.halo.scale.set(hs, hs, 1);
    }
  };

  return {
    group,
    hitProxy,
    curtainHitMeshes: rightCurtains.hitMeshes,
    setCurtainFactor,
    update,
    setMood,
    setBloodMoon,
    setParallaxShift: (nx: number, ny: number) => {
      vistaParallax?.setParallaxShift(nx, ny);
    },
    isBloodShadeActive,
    isBloodShadeAlive: () => shadeAliveState.alive,
    getBloodShadeClickCount: () => shadeAliveState.clickCount,
    triggerBloodShadeAlive,
    setBloodShadePointer,
    disposables,
  };
}
