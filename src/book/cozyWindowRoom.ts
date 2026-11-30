import * as THREE from 'three';
import {
  computeCurtainPanelMetrics,
  CURTAIN_LAYOUT,
  evaluateCurtainVertex,
  stepCurtainSpring,
  type CurtainSide,
} from './curtainMath';
import { resolvePublicAssetUrl } from './assetUrl';
import { createAmbientDustMotes } from './ambientDust';
import { createExteriorCourtyardDiorama } from './exteriorDiorama';
import { createSnowField, stepSnowField, WINDOW_ROOM_BOUNDS, type SnowFieldData } from './snowMath';

export type RoomLightingMood = 'lamp' | 'daylight' | 'twilight';

export interface CozyWindowRoomRig {
  root: THREE.Group;
  curtainHitMeshes: THREE.Mesh[];
  update: (dt: number, elapsedSec: number) => void;
  setMood: (mood: RoomLightingMood) => void;
  setPixelRatio: (pixelRatio: number) => void;
  setCurtainsClosed: (closed: boolean) => void;
  toggleCurtains: () => boolean;
  isCurtainsClosed: () => boolean;
  isCurtainAnimating: () => boolean;
  disposables: Array<{ dispose: () => void }>;
}

const WALLPAPER_MURAL_ASSET_URL = resolvePublicAssetUrl('assets/aistudio/image_fd1a3d2b.png');

/**
 * Synthesizes an immediate procedural warm silvery-greige vertically striated wallpaper
 * matching the reference photo's embossed silk-bark texture, plus a companion bump map.
 * Once the reference photo loads, the canvas is refreshed directly from the real wallpaper
 * strips in the photo so the room walls and the painted fox mural blend with zero seam.
 */
function createWallpaperTextures(
  anisotropy: number,
  onReady?: () => void,
): {
  wallMap: THREE.CanvasTexture;
  wallBumpMap: THREE.CanvasTexture;
  muralMap: THREE.CanvasTexture;
} {
  const tileSize = 512;
  const wallCanvas = document.createElement('canvas');
  wallCanvas.width = tileSize;
  wallCanvas.height = tileSize;
  const wCtx = wallCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Immediate fallback matching the warm silvery-taupe vertical embossed wallpaper (#b5aba1)
  const paintFallbackWallpaper = () => {
    wCtx.fillStyle = '#b4aaa0';
    wCtx.fillRect(0, 0, tileSize, tileSize);

    for (let x = 0; x < tileSize; x++) {
      const wave =
        Math.sin((x / tileSize) * Math.PI * 22) * 10 +
        Math.sin((x / tileSize) * Math.PI * 54 + 1.3) * 5;
      const baseR = Math.min(255, Math.max(0, Math.round(182 + wave)));
      const baseG = Math.min(255, Math.max(0, Math.round(172 + wave * 0.96)));
      const baseB = Math.min(255, Math.max(0, Math.round(162 + wave * 0.92)));
      wCtx.fillStyle = `rgb(${baseR},${baseG},${baseB})`;
      wCtx.fillRect(x, 0, 1, tileSize);
    }
    for (let i = 0; i < 6000; i++) {
      const px = (i * 97) % tileSize;
      const py = (i * 193) % tileSize;
      wCtx.fillStyle = i % 2 === 0 ? 'rgba(242, 236, 228, 0.09)' : 'rgba(92, 82, 74, 0.08)';
      wCtx.fillRect(px, py, 2, 10 + (i % 14));
    }

    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x++) {
      const ridge =
        Math.sin((x / 256) * Math.PI * 22) * 32 +
        Math.sin((x / 256) * Math.PI * 54 + 1.3) * 14;
      const v = Math.min(255, Math.max(0, Math.round(128 + ridge)));
      bCtx.fillStyle = `rgb(${v},${v},${v})`;
      bCtx.fillRect(x, 0, 1, 256);
    }
  };
  paintFallbackWallpaper();

  const muralCanvas = document.createElement('canvas');
  muralCanvas.width = 1024;
  muralCanvas.height = 768;
  const mCtx = muralCanvas.getContext('2d')!;
  mCtx.clearRect(0, 0, muralCanvas.width, muralCanvas.height);

  const wallMap = new THREE.CanvasTexture(wallCanvas);
  wallMap.colorSpace = THREE.SRGBColorSpace;
  wallMap.wrapS = THREE.RepeatWrapping;
  wallMap.wrapT = THREE.RepeatWrapping;
  wallMap.repeat.set(3.2, 1.8);
  wallMap.anisotropy = anisotropy;

  const wallBumpMap = new THREE.CanvasTexture(bumpCanvas);
  wallBumpMap.wrapS = THREE.RepeatWrapping;
  wallBumpMap.wrapT = THREE.RepeatWrapping;
  wallBumpMap.repeat.set(3.2, 1.8);

  const muralMap = new THREE.CanvasTexture(muralCanvas);
  muralMap.colorSpace = THREE.SRGBColorSpace;
  muralMap.anisotropy = anisotropy;

  // Load the user's real wallpaper + painted fox photo and extract both:
  // 1) A seamless mirrored wallpaper tile from the clean margins of the photo
  // 2) The fox-in-black-star mural with soft feathered edges so it melts seamlessly into the wall
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    const iw = img.naturalWidth || 1280;
    const ih = img.naturalHeight || 960;

    // 1. Build a 100% authentic seamless tile from the clean left & right wallpaper strips
    const stripW = Math.max(16, Math.floor(iw * 0.125));
    const halfTile = tileSize / 2;
    const quarterTile = tileSize / 4;

    // Draw mirrored horizontal quarters from both pure wallpaper edges so horizontal seams vanish
    wCtx.save();
    wCtx.drawImage(img, 0, 0, stripW, ih, 0, 0, quarterTile, tileSize);
    wCtx.translate(halfTile, 0);
    wCtx.scale(-1, 1);
    wCtx.drawImage(img, 0, 0, stripW, ih, 0, 0, quarterTile, tileSize);
    wCtx.restore();

    wCtx.save();
    wCtx.drawImage(img, iw - stripW, 0, stripW, ih, halfTile, 0, quarterTile, tileSize);
    wCtx.translate(tileSize, 0);
    wCtx.scale(-1, 1);
    wCtx.drawImage(img, iw - stripW, 0, stripW, ih, 0, 0, quarterTile, tileSize);
    wCtx.restore();

    // Soften vertical wrap seam at top/bottom with a vertical crossfade band
    const seamH = 56;
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = tileSize;
    tempCanvas.height = seamH;
    const tCtx = tempCanvas.getContext('2d')!;
    tCtx.drawImage(wallCanvas, 0, 0, tileSize, seamH, 0, 0, tileSize, seamH);
    for (let y = 0; y < seamH; y++) {
      wCtx.globalAlpha = y / seamH;
      wCtx.drawImage(tempCanvas, 0, y, tileSize, 1, 0, tileSize - seamH + y, tileSize, 1);
    }
    wCtx.globalAlpha = 1;

    // Derive crisp bump relief map directly from the extracted real wallpaper grain
    bCtx.drawImage(wallCanvas, 0, 0, 256, 256);
    const bData = bCtx.getImageData(0, 0, 256, 256);
    const d = bData.data;
    for (let i = 0; i < d.length; i += 4) {
      const lum = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
      const contrasted = Math.min(255, Math.max(0, Math.round((lum - 165) * 2.1 + 128)));
      d[i] = contrasted;
      d[i + 1] = contrasted;
      d[i + 2] = contrasted;
      d[i + 3] = 255;
    }
    bCtx.putImageData(bData, 0, 0);

    // 2. Paint the full fox-in-black-star mural with soft feathered perimeter transparency
    const mw = muralCanvas.width;
    const mh = muralCanvas.height;
    mCtx.clearRect(0, 0, mw, mh);
    mCtx.drawImage(img, 0, 0, iw, ih, 0, 0, mw, mh);

    // Feather left, right, top, and bottom outer wallpaper edges via destination-in alpha mask
    // while keeping 100% opacity across the entire black star, fox, and botanical foliage.
    mCtx.save();
    mCtx.globalCompositeOperation = 'destination-in';

    const hMask = mCtx.createLinearGradient(0, 0, mw, 0);
    hMask.addColorStop(0.0, 'rgba(0,0,0,0)');
    hMask.addColorStop(0.11, 'rgba(0,0,0,1)');
    hMask.addColorStop(0.89, 'rgba(0,0,0,1)');
    hMask.addColorStop(1.0, 'rgba(0,0,0,0)');
    mCtx.fillStyle = hMask;
    mCtx.fillRect(0, 0, mw, mh);

    const vMask = mCtx.createLinearGradient(0, 0, 0, mh);
    vMask.addColorStop(0.0, 'rgba(0,0,0,0)');
    vMask.addColorStop(0.06, 'rgba(0,0,0,1)');
    vMask.addColorStop(0.95, 'rgba(0,0,0,1)');
    vMask.addColorStop(1.0, 'rgba(0,0,0,0)');
    mCtx.fillStyle = vMask;
    mCtx.fillRect(0, 0, mw, mh);
    mCtx.restore();

    wallMap.needsUpdate = true;
    wallBumpMap.needsUpdate = true;
    muralMap.needsUpdate = true;
    onReady?.();
  };
  img.src = WALLPAPER_MURAL_ASSET_URL;

  return { wallMap, wallBumpMap, muralMap };
}

/**
 * Generates a delicate frosted window-glass alpha/color texture: crystal clear center
 * for viewing the falling snow, with soft icy winter frost nestled into the edges and corners.
 */
function createFrostedGlassTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 384;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, w, h);

  const sheen = ctx.createLinearGradient(0, 0, w, h);
  sheen.addColorStop(0, 'rgba(255, 224, 182, 0.07)');
  sheen.addColorStop(0.45, 'rgba(195, 220, 255, 0.03)');
  sheen.addColorStop(1, 'rgba(255, 214, 165, 0.09)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);

  const bottomFrost = ctx.createLinearGradient(0, h * 0.78, 0, h);
  bottomFrost.addColorStop(0, 'rgba(225, 238, 255, 0)');
  bottomFrost.addColorStop(0.65, 'rgba(226, 238, 252, 0.14)');
  bottomFrost.addColorStop(1, 'rgba(240, 246, 255, 0.34)');
  ctx.fillStyle = bottomFrost;
  ctx.fillRect(0, h * 0.78, w, h * 0.22);

  const corners: Array<[number, number]> = [
    [0, 0],
    [w, 0],
    [0, h],
    [w, h],
  ];
  for (const [cx, cy] of corners) {
    const cg = ctx.createRadialGradient(cx, cy, 4, cx, cy, 128);
    cg.addColorStop(0, 'rgba(232, 242, 255, 0.32)');
    cg.addColorStop(0.5, 'rgba(220, 235, 252, 0.10)');
    cg.addColorStop(1, 'rgba(220, 235, 252, 0)');
    ctx.fillStyle = cg;
    ctx.fillRect(0, 0, w, h);
  }

  for (let i = 0; i < 420; i++) {
    const x = (i * 89) % w;
    const t = ((i * 37) % 100) / 100;
    const y = h - t * t * 88;
    const r = 0.8 + (i % 3) * 0.7;
    ctx.fillStyle = `rgba(242, 248, 255, ${(1 - t) * 0.28})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a soft glowing circular snowflake sprite texture for THREE.Points.
 */
function createSnowflakeSpriteTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const c = size * 0.5;
  const grad = ctx.createRadialGradient(c, c, 1, c, c, c);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.32, 'rgba(238, 246, 255, 0.92)');
  grad.addColorStop(0.68, 'rgba(210, 228, 252, 0.36)');
  grad.addColorStop(1, 'rgba(195, 218, 250, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Synthesizes a lush velvet-jacquard drape texture (deep plum-burgundy with woven damask motifs
 * and an antique-gold embroidered inner leading border & bottom hem) plus matching bump relief.
 * UV convention: u = 0 is the outer wall edge, u = 1 is the inner window-facing leading edge.
 */
function createVelvetCurtainTextures(anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 512;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Rich velvet base gradient (warm twilight plum-burgundy with subtle vertical velvet pile sheen)
  const baseGrad = ctx.createLinearGradient(0, 0, w, 0);
  baseGrad.addColorStop(0.0, '#442034');
  baseGrad.addColorStop(0.35, '#592c44');
  baseGrad.addColorStop(0.72, '#62324b');
  baseGrad.addColorStop(0.92, '#4d243a');
  baseGrad.addColorStop(1.0, '#3a1a2b');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle vertical velvet nap sheen
  const vSheen = ctx.createLinearGradient(0, 0, 0, h);
  vSheen.addColorStop(0, 'rgba(255, 215, 200, 0.08)');
  vSheen.addColorStop(0.42, 'rgba(255, 205, 195, 0.03)');
  vSheen.addColorStop(0.82, 'rgba(20, 8, 16, 0.14)');
  vSheen.addColorStop(1, 'rgba(14, 5, 10, 0.24)');
  ctx.fillStyle = vSheen;
  ctx.fillRect(0, 0, w, h);

  // Fine woven velvet micro-grain
  for (let i = 0; i < 9500; i++) {
    const px = (i * 97) % w;
    const py = (i * 193) % h;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 224, 216, 0.045)' : 'rgba(20, 6, 14, 0.06)';
    ctx.fillRect(px, py, 2, 7 + (i % 9));
  }

  // Tone-on-tone botanical star-and-diamond jacquard damask motif across the velvet body
  ctx.save();
  ctx.strokeStyle = 'rgba(214, 174, 114, 0.14)';
  ctx.fillStyle = 'rgba(222, 184, 124, 0.11)';
  ctx.lineWidth = 1.6;
  const cellW = 72;
  const cellH = 96;
  for (let row = 0; row <= Math.ceil(h / cellH); row++) {
    for (let col = 0; col <= Math.ceil((w * 0.86) / cellW); col++) {
      const cx = col * cellW + (row % 2 === 0 ? 0 : cellW * 0.5);
      const cy = row * cellH;
      if (cx > w * 0.85) continue;

      // Subtle diamond trellis
      ctx.beginPath();
      ctx.moveTo(cx, cy - cellH * 0.36);
      ctx.quadraticCurveTo(cx + cellW * 0.18, cy - cellH * 0.14, cx + cellW * 0.34, cy);
      ctx.quadraticCurveTo(cx + cellW * 0.18, cy + cellH * 0.14, cx, cy + cellH * 0.36);
      ctx.quadraticCurveTo(cx - cellW * 0.18, cy + cellH * 0.14, cx - cellW * 0.34, cy);
      ctx.quadraticCurveTo(cx - cellW * 0.18, cy - cellH * 0.14, cx, cy - cellH * 0.36);
      ctx.stroke();

      // Delicate four-pointed embroidered star at each medallion center (echoing the wall star)
      ctx.beginPath();
      ctx.moveTo(cx, cy - 11);
      ctx.quadraticCurveTo(cx + 2, cy - 2, cx + 9, cy);
      ctx.quadraticCurveTo(cx + 2, cy + 2, cx, cy + 11);
      ctx.quadraticCurveTo(cx - 2, cy + 2, cx - 9, cy);
      ctx.quadraticCurveTo(cx - 2, cy - 2, cx, cy - 11);
      ctx.fill();
    }
  }
  ctx.restore();

  // Ornate antique-gold embroidered trim band along the inner leading edge (u near 1.0)
  const trimX = Math.floor(w * 0.89);
  const trimW = w - trimX;
  const trimBg = ctx.createLinearGradient(trimX, 0, w, 0);
  trimBg.addColorStop(0, '#361728');
  trimBg.addColorStop(0.22, '#5a2b42');
  trimBg.addColorStop(0.82, '#472034');
  trimBg.addColorStop(1, '#2b101e');
  ctx.fillStyle = trimBg;
  ctx.fillRect(trimX, 0, trimW, h);

  // Double gold satin piping lines framing the embroidered border
  ctx.fillStyle = '#d4ab63';
  ctx.fillRect(trimX + 2, 0, 4, h);
  ctx.fillRect(trimX + 10, 0, 2, h);
  ctx.fillRect(w - 9, 0, 4, h);

  // Repeating embroidered gold diamond-leaf scrollwork down the leading edge
  ctx.strokeStyle = '#e3be76';
  ctx.fillStyle = '#d8b066';
  ctx.lineWidth = 2;
  const motifCenterX = trimX + trimW * 0.54;
  for (let y = 18; y < h; y += 36) {
    ctx.beginPath();
    ctx.moveTo(motifCenterX, y - 11);
    ctx.lineTo(motifCenterX + 9, y);
    ctx.lineTo(motifCenterX, y + 11);
    ctx.lineTo(motifCenterX - 9, y);
    ctx.closePath();
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(motifCenterX, y, 2.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Matching antique-gold embroidered band along the bottom hem
  const hemY = Math.floor(h * 0.93);
  ctx.fillStyle = 'rgba(42, 17, 30, 0.72)';
  ctx.fillRect(0, hemY, w, h - hemY);
  ctx.fillStyle = '#d4ab63';
  ctx.fillRect(0, hemY + 2, w, 4);
  ctx.fillRect(0, hemY + 11, w, 2);
  ctx.fillRect(0, h - 10, w, 4);
  for (let x = 18; x < trimX - 6; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, hemY + 22);
    ctx.lineTo(x + 8, hemY + 34);
    ctx.lineTo(x, hemY + 46);
    ctx.lineTo(x - 8, hemY + 34);
    ctx.closePath();
    ctx.stroke();
  }

  // Companion bump map (woven fabric grain + raised gold embroidery relief)
  bCtx.fillStyle = '#7e7e7e';
  bCtx.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 4500; i++) {
    const px = (i * 53) % 256;
    const py = (i * 113) % 512;
    const v = i % 2 === 0 ? 148 : 108;
    bCtx.fillStyle = `rgb(${v},${v},${v})`;
    bCtx.fillRect(px, py, 2, 5);
  }
  bCtx.fillStyle = '#c8c8c8';
  bCtx.fillRect(Math.floor(256 * 0.89), 0, 3, 512);
  bCtx.fillRect(0, Math.floor(512 * 0.93), 256, 3);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = Math.min(anisotropy, 4);

  return { map, bumpMap };
}

/**
 * Generates an airy translucent ivory sheer tulle (voile) texture with subtle vertical
 * woven silk threads and a delicate scalloped lace shimmer along the lower edge.
 */
function createSheerTulleTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const base = ctx.createLinearGradient(0, 0, w, 0);
  base.addColorStop(0, 'rgba(248, 240, 228, 0.72)');
  base.addColorStop(0.55, 'rgba(252, 246, 236, 0.56)');
  base.addColorStop(1, 'rgba(245, 236, 224, 0.34)');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);

  // Delicate vertical voile slub threads
  for (let x = 0; x < w; x += 3) {
    const alpha = 0.08 + ((x * 17) % 10) * 0.012;
    ctx.fillStyle = `rgba(255, 250, 242, ${alpha})`;
    ctx.fillRect(x, 0, 1, h);
  }
  for (let y = 0; y < h; y += 6) {
    ctx.fillStyle = 'rgba(245, 235, 220, 0.06)';
    ctx.fillRect(0, y, w, 1);
  }

  // Subtle soft embroidery stripe near bottom hem
  ctx.fillStyle = 'rgba(255, 248, 235, 0.42)';
  ctx.fillRect(0, h - 28, w, 4);
  ctx.fillRect(0, h - 14, w, 6);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds a high-resolution deformable pleated curtain mesh with stored normalized UVs
 * so opening/closing dynamically updates folds, waist pinch, and inertial sway in-place.
 */
function createDynamicCurtainMesh(
  side: CurtainSide,
  height: number,
  windowLeftX: number,
  windowRightX: number,
  material: THREE.Material,
): {
  mesh: THREE.Mesh;
  geometry: THREE.BufferGeometry;
  baseU: Float32Array;
  baseV: Float32Array;
  updateDeform: (closeFactor: number, swayOffset: number) => ReturnType<typeof computeCurtainPanelMetrics>;
} {
  const segX = 28;
  const segY = 18;
  const geo = new THREE.PlaneGeometry(1, height, segX, segY);
  const count = geo.attributes.position.count;
  const baseU = new Float32Array(count);
  const baseV = new Float32Array(count);
  const uvAttr = geo.attributes.uv as THREE.BufferAttribute;

  for (let i = 0; i < count; i++) {
    const rawU = uvAttr.getX(i); // 0..1 left-to-right on base plane
    const rawV = uvAttr.getY(i); // 0..1 bottom-to-top on base plane
    // Normalize u = 0 at outer wall edge, u = 1 at inner window-facing leading edge
    const u = side === -1 ? rawU : 1 - rawU;
    const v = 1 - rawV; // 0 at top rod, 1 at bottom hem
    baseU[i] = u;
    baseV[i] = v;
    // Remap texture UVs so embroidered border (u -> 1) always faces the center window opening
    uvAttr.setXY(i, u, rawV);
  }
  uvAttr.needsUpdate = true;

  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  mesh.frustumCulled = false;

  const updateDeform = (closeFactor: number, swayOffset: number) => {
    const metrics = computeCurtainPanelMetrics(side, closeFactor, windowLeftX, windowRightX);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < count; i++) {
      const pt = evaluateCurtainVertex(baseU[i], baseV[i], metrics, height, swayOffset);
      pos.setXYZ(i, pt.x, pt.y, pt.z);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    mesh.position.x = metrics.centerX;
    return metrics;
  };

  updateDeform(0, 0);
  return { mesh, geometry: geo, baseU, baseV, updateDeform };
}

/**
 * Builds a softly fluted sheer ivory tulle drape panel hanging gracefully behind the velvet drapes.
 */
function createSheerTulleMesh(
  width: number,
  height: number,
  side: CurtainSide,
  material: THREE.Material,
): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(width, height, 18, 12);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const u = x / width + 0.5;
    const v = 0.5 - y / height;
    const wave = Math.sin(u * Math.PI * 8.5 + (side === -1 ? 0.4 : 2.1)) * 0.024 * (0.45 + 0.55 * v);
    pos.setZ(i, wave);
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.renderOrder = 2;
  return mesh;
}

/**
 * Builds a sleek braided antique-gold tieback cord & hanging tassel ornament that wraps
 * neatly around the cinched waist of each open velvet curtain and anchors to the wall edge.
 */
function createGoldTiebackOrnament(
  side: CurtainSide,
  goldMat: THREE.Material,
  darkGoldMat: THREE.Material,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
): THREE.Group {
  const group = new THREE.Group();
  const inward = -side; // +1 for left curtain (toward window center), -1 for right curtain

  // Sleek brass wall tieback rosette anchored near the outer curtain edge
  const rosette = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.036, 0.036, 0.022, 14)),
    goldMat,
  );
  rosette.rotation.x = Math.PI / 2;
  rosette.position.set(0, 0.02, -0.05);
  group.add(rosette);

  // Braided golden cord sweeping smoothly around the front pleats from outer wall edge to waist cinch
  const loopCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.02, -0.04),
    new THREE.Vector3(inward * 0.22, -0.01, 0.075),
    new THREE.Vector3(inward * 0.44, -0.055, 0.072),
    new THREE.Vector3(inward * 0.50, -0.04, -0.03),
  ]);
  const rope = new THREE.Mesh(
    trackGeo(new THREE.TubeGeometry(loopCurve, 24, 0.019, 8, false)),
    goldMat,
  );
  group.add(rope);

  // Delicate double-bead gold tassel draped gracefully at the inner pinched waist edge
  const knotX = inward * 0.45;
  const knot = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.03, 12, 10)), goldMat);
  knot.position.set(knotX, -0.06, 0.075);
  group.add(knot);

  const collar = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.021, 0.026, 0.034, 12)),
    darkGoldMat,
  );
  collar.position.set(knotX, -0.098, 0.075);
  group.add(collar);

  const skirt = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.042, 0.165, 14)),
    goldMat,
  );
  skirt.position.set(knotX, -0.195, 0.075);
  group.add(skirt);

  return group;
}

/**
 * Assembles the cozy warm-lit interior study room with the user's silvery-greige vertically
 * textured wallpaper, hand-painted fox-in-black-star mural on the left wall, recessed snowy
 * wooden window beside it, draped curtains, warm fairy lights, flickering candle, cocoa mug,
 * frosted glass panes, misty winter night vista, and animated 3D snowfall outside.
 */
export function createCozyWindowRoom(
  anisotropy: number,
  onTextureReady?: () => void,
  pixelRatio: number = 1,
): CozyWindowRoomRig {
  const root = new THREE.Group();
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
    wallFrontZ,
    windowGlassZ,
    windowSillY,
    windowBottomY,
    windowTopY,
    windowLeftX,
    windowRightX,
    roomHalfWidth,
    roomHeight,
    leftWallMural,
  } = WINDOW_ROOM_BOUNDS;

  const windowW = windowRightX - windowLeftX;
  const windowCenterX = (windowLeftX + windowRightX) * 0.5;
  const windowH = windowTopY - windowBottomY;
  const windowMidY = (windowBottomY + windowTopY) * 0.5;
  const wallDepth = Math.abs(windowGlassZ - wallFrontZ);

  // Shared materials calibrated to the user's warm silvery-greige embossed wallpaper
  const { wallMap, wallBumpMap, muralMap } = createWallpaperTextures(anisotropy, onTextureReady);
  trackTex(wallMap);
  trackTex(wallBumpMap);
  trackTex(muralMap);

  const wallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd0c6bc,
      map: wallMap,
      bumpMap: wallBumpMap,
      bumpScale: 0.022,
      roughness: 0.88,
      metalness: 0.04,
      envMapIntensity: 0.22,
    }),
  );

  const muralMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd0c6bc,
      map: muralMap,
      bumpMap: wallBumpMap,
      bumpScale: 0.016,
      roughness: 0.88,
      metalness: 0.03,
      envMapIntensity: 0.20,
      transparent: true,
      depthWrite: false,
    }),
  );

  const woodTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4b2f20,
      roughness: 0.72,
      metalness: 0.04,
      envMapIntensity: 0.34,
    }),
  );

  const sillWoodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5c3a27,
      roughness: 0.62,
      metalness: 0.05,
      envMapIntensity: 0.42,
    }),
  );

  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd6b062,
      roughness: 0.32,
      metalness: 0.85,
      envMapIntensity: 0.9,
    }),
  );

  const { map: velvetMap, bumpMap: velvetBump } = createVelvetCurtainTextures(anisotropy);
  trackTex(velvetMap);
  trackTex(velvetBump);

  const curtainMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: velvetMap,
      bumpMap: velvetBump,
      bumpScale: 0.02,
      roughness: 0.86,
      metalness: 0.08,
      envMapIntensity: 0.28,
      side: THREE.DoubleSide,
    }),
  );

  const tulleTex = trackTex(createSheerTulleTexture());
  const tulleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf7eee0,
      map: tulleTex,
      transparent: true,
      opacity: 0.28,
      roughness: 0.92,
      metalness: 0.0,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );

  const goldCordMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdab464,
      roughness: 0.42,
      metalness: 0.62,
      envMapIntensity: 0.72,
    }),
  );
  const darkGoldMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9c7834,
      roughness: 0.46,
      metalness: 0.74,
      envMapIntensity: 0.65,
    }),
  );

  // 1. Interior room walls surrounding the recessed window opening (4 clean panels)
  const wallMidZ = wallFrontZ - wallDepth * 0.5;
  const leftPierW = Math.max(0.5, windowLeftX - -roomHalfWidth);
  const rightPierW = Math.max(0.5, roomHalfWidth - windowRightX);

  const leftWall = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(leftPierW, roomHeight + 1.2, wallDepth)),
    wallMat,
  );
  leftWall.position.set(-roomHalfWidth + leftPierW * 0.5, roomHeight * 0.5 - 0.5, wallMidZ);
  leftWall.receiveShadow = true;
  root.add(leftWall);

  const rightWall = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(rightPierW, roomHeight + 1.2, wallDepth)),
    wallMat,
  );
  rightWall.position.set(windowRightX + rightPierW * 0.5, roomHeight * 0.5 - 0.5, wallMidZ);
  rightWall.receiveShadow = true;
  root.add(rightWall);

  const apronH = windowBottomY + 0.8;
  const apronWall = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(windowW + 0.04, apronH, wallDepth)),
    wallMat,
  );
  apronWall.position.set(windowCenterX, windowBottomY - apronH * 0.5, wallMidZ);
  apronWall.receiveShadow = true;
  root.add(apronWall);

  const headerH = Math.max(1.2, roomHeight - windowTopY);
  const headerWall = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(windowW + 0.04, headerH, wallDepth)),
    wallMat,
  );
  headerWall.position.set(windowCenterX, windowTopY + headerH * 0.5, wallMidZ);
  headerWall.receiveShadow = true;
  root.add(headerWall);

  // Side return walls in the exact same wallpaper so orbiting keeps the cozy room enclosed
  const sideReturnGeo = trackGeo(new THREE.BoxGeometry(0.24, roomHeight + 1.2, 10.6));
  const leftReturn = new THREE.Mesh(sideReturnGeo, wallMat);
  leftReturn.position.set(-roomHalfWidth, roomHeight * 0.5 - 0.5, wallFrontZ + 5.1);
  leftReturn.receiveShadow = true;
  root.add(leftReturn);

  const rightReturn = new THREE.Mesh(sideReturnGeo, wallMat);
  rightReturn.position.set(roomHalfWidth, roomHeight * 0.5 - 0.5, wallFrontZ + 5.1);
  rightReturn.receiveShadow = true;
  root.add(rightReturn);

  // 1b. Hand-painted fox-in-black-star mural seamlessly blended directly onto the left wallpaper
  const muralPlane = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(leftWallMural.width, leftWallMural.height)),
    muralMat,
  );
  muralPlane.position.set(leftWallMural.centerX, leftWallMural.centerY, wallFrontZ + 0.005);
  muralPlane.receiveShadow = true;
  root.add(muralPlane);

  // 2. Deep oiled wooden windowsill with beveled nosing & outer architectural casing
  const sillDepth = wallDepth + 0.24;
  const sillMesh = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(windowW + 0.44, 0.085, sillDepth)),
    sillWoodMat,
  );
  sillMesh.position.set(windowCenterX, windowSillY, wallFrontZ - wallDepth * 0.5 + 0.08);
  sillMesh.receiveShadow = true;
  sillMesh.castShadow = true;
  root.add(sillMesh);

  // Subtle decorative bullnose trim along the front lip of the windowsill
  const sillApron = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(windowW + 0.30, 0.068, 0.055)),
    woodTrimMat,
  );
  sillApron.position.set(windowCenterX, windowSillY - 0.072, wallFrontZ + 0.028);
  root.add(sillApron);

  // Inner wood-lined window jamb reveals so the deep alcove feels warm and crafted
  const revealMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x523424,
      roughness: 0.74,
      metalness: 0.03,
      envMapIntensity: 0.3,
    }),
  );
  const revealSideGeo = trackGeo(new THREE.BoxGeometry(0.04, windowH, wallDepth));
  const leftReveal = new THREE.Mesh(revealSideGeo, revealMat);
  leftReveal.position.set(windowLeftX + 0.015, windowMidY, wallMidZ);
  root.add(leftReveal);
  const rightReveal = new THREE.Mesh(revealSideGeo, revealMat);
  rightReveal.position.set(windowRightX - 0.015, windowMidY, wallMidZ);
  root.add(rightReveal);

  const trimThickness = 0.12;
  const trimDepth = 0.065;
  const sideTrimGeo = trackGeo(new THREE.BoxGeometry(trimThickness, windowH + trimThickness, trimDepth));
  const leftTrim = new THREE.Mesh(sideTrimGeo, woodTrimMat);
  leftTrim.position.set(windowLeftX - trimThickness * 0.45, windowMidY + 0.04, wallFrontZ + 0.025);
  root.add(leftTrim);

  const rightTrim = new THREE.Mesh(sideTrimGeo, woodTrimMat);
  rightTrim.position.set(windowRightX + trimThickness * 0.45, windowMidY + 0.04, wallFrontZ + 0.025);
  root.add(rightTrim);

  const topTrim = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(windowW + trimThickness * 2.4, trimThickness * 1.2, trimDepth + 0.035)),
    woodTrimMat,
  );
  topTrim.position.set(windowCenterX, windowTopY + trimThickness * 0.48, wallFrontZ + 0.038);
  root.add(topTrim);

  // 3. Panoramic recessed timber window sash: wide unobstructed center picture bay + slender side casements
  const sashZ = windowGlassZ + 0.045;
  const sashFrameThick = 0.08;
  const sashDepth = 0.085;

  const sashLeft = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(sashFrameThick, windowH, sashDepth)),
    woodTrimMat,
  );
  sashLeft.position.set(windowLeftX + sashFrameThick * 0.5, windowMidY, sashZ);
  root.add(sashLeft);

  const sashRight = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(sashFrameThick, windowH, sashDepth)),
    woodTrimMat,
  );
  sashRight.position.set(windowRightX - sashFrameThick * 0.5, windowMidY, sashZ);
  root.add(sashRight);

  const sashBottom = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(windowW, sashFrameThick, sashDepth)),
    woodTrimMat,
  );
  sashBottom.position.set(windowCenterX, windowBottomY + sashFrameThick * 0.5, sashZ);
  root.add(sashBottom);

  const sashTop = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(windowW, sashFrameThick, sashDepth)),
    woodTrimMat,
  );
  sashTop.position.set(windowCenterX, windowTopY - sashFrameThick * 0.5, sashZ);
  root.add(sashTop);

  // Slender architectural mullions framing a wide panoramic center picture pane (~50% width) + two side wings
  const mullionGeo = trackGeo(new THREE.BoxGeometry(0.054, windowH - 0.04, 0.075));
  const wingW = windowW * 0.24;
  const leftMullionX = windowLeftX + wingW;
  const rightMullionX = windowRightX - wingW;
  for (const mx of [leftMullionX, rightMullionX]) {
    const mullion = new THREE.Mesh(mullionGeo, woodTrimMat);
    mullion.position.set(mx, windowMidY, sashZ);
    root.add(mullion);
  }

  // Higher panoramic transom bar (y = 1.92) opens up a tall, sweeping view of the winter night & snow
  const transomY = 1.92;
  const transom = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(windowW - 0.08, 0.052, 0.072)),
    woodTrimMat,
  );
  transom.position.set(windowCenterX, transomY, sashZ);
  root.add(transom);

  // Delicate slim French muntin crossbars only in the upper transom lights (adds architectural charm without blocking view)
  const upperBarH = windowTopY - transomY;
  const upperBarMidY = transomY + upperBarH * 0.5;
  const slimMuntinGeo = trackGeo(new THREE.BoxGeometry(0.028, upperBarH - 0.04, 0.045));
  for (const ux of [windowCenterX - windowW * 0.125, windowCenterX + windowW * 0.125]) {
    const uBar = new THREE.Mesh(slimMuntinGeo, woodTrimMat);
    uBar.position.set(ux, upperBarMidY, sashZ);
    root.add(uBar);
  }

  // Exterior sculpted snowdrifts nestled outside the glass along the bottom sill & transom edge
  const exteriorSnowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdce8f8,
      emissive: new THREE.Color(0x3a5478),
      emissiveIntensity: 0.25,
      roughness: 0.9,
      metalness: 0.0,
      fog: false,
    }),
  );
  const snowDriftGeo = trackGeo(new THREE.PlaneGeometry(windowW - 0.16, 0.22, 36, 4));
  const sdPos = snowDriftGeo.attributes.position;
  for (let i = 0; i < sdPos.count; i++) {
    const sx = sdPos.getX(i);
    const sy = sdPos.getY(i);
    if (sy > 0) {
      const mound =
        Math.sin(sx * 1.45 + 0.6) * 0.045 +
        Math.cos(sx * 3.1) * 0.022 +
        Math.sin(sx * 0.7) * 0.03;
      sdPos.setY(i, sy + mound);
    }
  }
  snowDriftGeo.computeVertexNormals();
  const outerSnowDrift = new THREE.Mesh(snowDriftGeo, exteriorSnowMat);
  outerSnowDrift.position.set(windowCenterX, windowBottomY + 0.10, windowGlassZ - 0.05);
  root.add(outerSnowDrift);

  const latchPlate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.034, 0.13, 0.02)), brassMat);
  latchPlate.position.set(rightMullionX, 1.08, sashZ + 0.046);
  root.add(latchPlate);
  const latchHandle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.02, 0.10, 0.048)), brassMat);
  latchHandle.position.set(rightMullionX, 1.03, sashZ + 0.068);
  root.add(latchHandle);

  // 4. Ornate brass curtain rod, wall brackets, sliding rings, sheer ivory tulle & interactive embroidered velvet drapes
  const rodY = windowTopY + 0.22;
  const rodZ = CURTAIN_LAYOUT.rodZ;
  const rodLeftX = windowLeftX - CURTAIN_LAYOUT.leftOuterMargin - 0.14;
  const rodRightX = windowRightX + CURTAIN_LAYOUT.rightOuterMargin + 0.14;
  const rodLen = rodRightX - rodLeftX;

  const curtainRod = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.026, 0.026, rodLen, 16)),
    brassMat,
  );
  curtainRod.rotation.z = Math.PI / 2;
  curtainRod.position.set((rodLeftX + rodRightX) * 0.5, rodY, rodZ);
  root.add(curtainRod);

  // Decorative stepped brass finials & wall-mounting brackets
  const finialOrbGeo = trackGeo(new THREE.SphereGeometry(0.056, 14, 12));
  const finialCollarGeo = trackGeo(new THREE.CylinderGeometry(0.038, 0.034, 0.045, 14));
  const bracketArmGeo = trackGeo(new THREE.BoxGeometry(0.036, 0.038, Math.abs(rodZ - wallFrontZ) + 0.04));
  const bracketPlateGeo = trackGeo(new THREE.CylinderGeometry(0.048, 0.048, 0.018, 14));
  for (const side of [-1, 1] as const) {
    const fx = side === -1 ? rodLeftX : rodRightX;
    const collar = new THREE.Mesh(finialCollarGeo, brassMat);
    collar.rotation.z = Math.PI / 2;
    collar.position.set(fx + side * 0.02, rodY, rodZ);
    root.add(collar);

    const orb = new THREE.Mesh(finialOrbGeo, brassMat);
    orb.position.set(fx + side * 0.075, rodY, rodZ);
    root.add(orb);

    const bx = side === -1 ? windowLeftX - 0.22 : windowRightX + 0.22;
    const arm = new THREE.Mesh(bracketArmGeo, darkGoldMat);
    arm.position.set(bx, rodY, (rodZ + wallFrontZ) * 0.5);
    root.add(arm);

    const plate = new THREE.Mesh(bracketPlateGeo, brassMat);
    plate.rotation.x = Math.PI / 2;
    plate.position.set(bx, rodY, wallFrontZ + 0.01);
    root.add(plate);
  }

  // Translucent ivory sheer tulle under-curtains flanking the outer edges behind the velvet drapes
  const curtainH = rodY - 0.04;
  const curtainCenterY = curtainH * 0.5 + 0.02;
  const leftTulle = createSheerTulleMesh(0.72, curtainH - 0.02, -1, tulleMat);
  trackGeo(leftTulle.geometry);
  leftTulle.position.set(windowLeftX + 0.08, curtainCenterY, CURTAIN_LAYOUT.tulleZ);
  root.add(leftTulle);

  const rightTulle = createSheerTulleMesh(0.84, curtainH - 0.02, 1, tulleMat);
  trackGeo(rightTulle.geometry);
  rightTulle.position.set(windowRightX - 0.06, curtainCenterY, CURTAIN_LAYOUT.tulleZ);
  root.add(rightTulle);

  // Interactive pleated embroidered plum-velvet drapes
  const leftDrape = createDynamicCurtainMesh(-1, curtainH, windowLeftX, windowRightX, curtainMat);
  trackGeo(leftDrape.geometry);
  leftDrape.mesh.position.y = curtainCenterY;
  leftDrape.mesh.position.z = CURTAIN_LAYOUT.drapeZ;
  leftDrape.mesh.userData.isCurtain = true;
  root.add(leftDrape.mesh);

  const rightDrape = createDynamicCurtainMesh(1, curtainH, windowLeftX, windowRightX, curtainMat);
  trackGeo(rightDrape.geometry);
  rightDrape.mesh.position.y = curtainCenterY;
  rightDrape.mesh.position.z = CURTAIN_LAYOUT.drapeZ;
  rightDrape.mesh.userData.isCurtain = true;
  root.add(rightDrape.mesh);

  const curtainHitMeshes: THREE.Mesh[] = [leftDrape.mesh, rightDrape.mesh];

  // Sliding antique-brass curtain rings riding along the rod in lockstep with each drape
  const ringGeo = trackGeo(new THREE.TorusGeometry(0.042, 0.0095, 8, 16));
  const leftRings: THREE.Mesh[] = [];
  const rightRings: THREE.Mesh[] = [];
  for (let i = 0; i < CURTAIN_LAYOUT.ringCount; i++) {
    const lr = new THREE.Mesh(ringGeo, brassMat);
    lr.rotation.y = Math.PI / 2;
    lr.position.set(0, rodY - 0.012, rodZ);
    root.add(lr);
    leftRings.push(lr);

    const rr = new THREE.Mesh(ringGeo, brassMat);
    rr.rotation.y = Math.PI / 2;
    rr.position.set(0, rodY - 0.012, rodZ);
    root.add(rr);
    rightRings.push(rr);
  }

  // Decorative braided gold tiebacks with tassels cinching the waist when open
  const tiebackY = curtainCenterY - curtainH * 0.08;
  const leftTieback = createGoldTiebackOrnament(-1, goldCordMat, darkGoldMat, trackGeo);
  leftTieback.position.set(windowLeftX - CURTAIN_LAYOUT.leftOuterMargin + 0.03, tiebackY, CURTAIN_LAYOUT.drapeZ);
  root.add(leftTieback);

  const rightTieback = createGoldTiebackOrnament(1, goldCordMat, darkGoldMat, trackGeo);
  rightTieback.position.set(windowRightX + CURTAIN_LAYOUT.rightOuterMargin - 0.03, tiebackY, CURTAIN_LAYOUT.drapeZ);
  root.add(rightTieback);

  // Synchronize sliding brass rings and smoothly release tiebacks as the drapes begin to close
  const syncRingsAndTiebacks = (
    leftMetrics: ReturnType<typeof computeCurtainPanelMetrics>,
    rightMetrics: ReturnType<typeof computeCurtainPanelMetrics>,
    closeFactor: number,
  ) => {
    for (let i = 0; i < leftRings.length; i++) {
      leftRings[i].position.x = leftMetrics.ringXs[i] ?? leftMetrics.outerEdgeX;
    }
    for (let i = 0; i < rightRings.length; i++) {
      rightRings[i].position.x = rightMetrics.ringXs[i] ?? rightMetrics.outerEdgeX;
    }
    const tieFactor = Math.max(0, 1 - closeFactor * 3.4);
    leftTieback.visible = tieFactor > 0.04;
    rightTieback.visible = tieFactor > 0.04;
    leftTieback.scale.set(Math.max(0.01, tieFactor), 1, Math.max(0.01, tieFactor));
    rightTieback.scale.set(Math.max(0.01, tieFactor), 1, Math.max(0.01, tieFactor));
  };
  syncRingsAndTiebacks(
    computeCurtainPanelMetrics(-1, 0, windowLeftX, windowRightX),
    computeCurtainPanelMetrics(1, 0, windowLeftX, windowRightX),
    0,
  );

  // 5. Cozy warm glowing fairy lights draped gently along the transom bar with amber glow halos
  const warmGlowCanvas = document.createElement('canvas');
  warmGlowCanvas.width = 64;
  warmGlowCanvas.height = 64;
  const gCtx = warmGlowCanvas.getContext('2d')!;
  const gGrad = gCtx.createRadialGradient(32, 32, 2, 32, 32, 32);
  gGrad.addColorStop(0, 'rgba(255, 240, 195, 1.0)');
  gGrad.addColorStop(0.28, 'rgba(255, 186, 86, 0.72)');
  gGrad.addColorStop(0.65, 'rgba(255, 148, 48, 0.22)');
  gGrad.addColorStop(1, 'rgba(255, 130, 32, 0.0)');
  gCtx.fillStyle = gGrad;
  gCtx.fillRect(0, 0, 64, 64);
  const warmGlowTex = trackTex(new THREE.CanvasTexture(warmGlowCanvas));
  warmGlowTex.colorSpace = THREE.SRGBColorSpace;

  const fairyHaloMat = trackMat(
    new THREE.SpriteMaterial({
      map: warmGlowTex,
      color: 0xffc266,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    }),
  );

  const fairyBulbMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffd794,
      emissive: new THREE.Color(0xff9d38),
      emissiveIntensity: 2.1,
      roughness: 0.25,
      metalness: 0.0,
      fog: false,
    }),
  );
  const fairyWireMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x261a14,
      roughness: 0.85,
      metalness: 0.1,
    }),
  );

  const garlandPoints: THREE.Vector3[] = [];
  const bulbGeo = trackGeo(new THREE.SphereGeometry(0.024, 10, 8));
  const garlandBulbs: THREE.Mesh[] = [];
  const garlandStartX = windowLeftX + 0.16;
  const garlandEndX = windowRightX - 0.16;
  const swagCount = 3;
  const segTotal = 36;
  for (let i = 0; i <= segTotal; i++) {
    const t = i / segTotal;
    const x = garlandStartX + t * (garlandEndX - garlandStartX);
    const bayPhase = (t * swagCount) % 1;
    const sag = Math.sin(bayPhase * Math.PI) * 0.21;
    const y = transomY - 0.03 - sag;
    const z = sashZ + 0.075;
    garlandPoints.push(new THREE.Vector3(x, y, z));

    if (i > 0 && i < segTotal && i % 3 === 0) {
      const bulb = new THREE.Mesh(bulbGeo, fairyBulbMat);
      bulb.position.set(x, y - 0.02, z + 0.008);
      root.add(bulb);
      garlandBulbs.push(bulb);

      const halo = new THREE.Sprite(fairyHaloMat);
      halo.position.set(x, y - 0.02, z + 0.016);
      halo.scale.set(0.24, 0.24, 1);
      root.add(halo);
    }
  }
  const garlandCurve = new THREE.CatmullRomCurve3(garlandPoints);
  const garlandWire = new THREE.Mesh(
    trackGeo(new THREE.TubeGeometry(garlandCurve, 44, 0.006, 6, false)),
    fairyWireMat,
  );
  root.add(garlandWire);

  // 6. Cozy windowsill candle ensembles (layered pillar & amber-glass candles replacing the tiny mug)
  const sillTopY = windowSillY + 0.042;
  const amberJarMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xa86738,
      emissive: new THREE.Color(0xe67b26),
      emissiveIntensity: 0.78,
      roughness: 0.34,
      metalness: 0.05,
      transparent: true,
      opacity: 0.9,
    }),
  );
  const creamWaxMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf4e4c9,
      emissive: new THREE.Color(0xff9f40),
      emissiveIntensity: 0.42,
      roughness: 0.64,
      metalness: 0.0,
    }),
  );
  const honeyWaxMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6bf83,
      emissive: new THREE.Color(0xf28d2e),
      emissiveIntensity: 0.52,
      roughness: 0.58,
      metalness: 0.0,
    }),
  );
  const flameMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffe49c,
      fog: false,
    }),
  );
  const candleHaloMat = trackMat(
    new THREE.SpriteMaterial({
      map: warmGlowTex,
      color: 0xffb347,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    }),
  );

  interface AnimatedCandle {
    flame: THREE.Mesh;
    halo: THREE.Sprite;
    haloBaseScale: number;
    phase: number;
  }
  const animatedCandles: AnimatedCandle[] = [];

  const addCandle = (
    x: number,
    z: number,
    radius: number,
    height: number,
    style: 'cream' | 'honey' | 'jar',
    phase: number,
  ) => {
    const group = new THREE.Group();
    group.position.set(x, sillTopY, z);

    // Subtle brass coaster dish grounding each candle on the oiled wooden sill
    const dish = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(radius * 1.18, radius * 1.05, 0.014, 16)),
      brassMat,
    );
    dish.position.y = 0.007;
    group.add(dish);

    const bodyMat = style === 'jar' ? amberJarMat : style === 'honey' ? honeyWaxMat : creamWaxMat;
    const body = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(radius, radius * 0.96, height, 18)),
      bodyMat,
    );
    body.position.y = 0.014 + height * 0.5;
    group.add(body);

    const flameH = Math.max(0.068, Math.min(0.11, radius * 0.92));
    const flame = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(radius * 0.28, flameH, 10)),
      flameMat,
    );
    flame.position.y = 0.014 + height + flameH * 0.44;
    group.add(flame);

    const haloScale = 0.36 + radius * 1.8;
    const halo = new THREE.Sprite(candleHaloMat);
    halo.position.set(0, 0.014 + height + flameH * 0.5, 0.015);
    halo.scale.set(haloScale, haloScale, 1);
    group.add(halo);

    root.add(group);
    animatedCandles.push({ flame, halo, haloBaseScale: haloScale, phase });
  };

  // Left cozy cluster (3 layered candles)
  addCandle(windowLeftX + 0.58, wallFrontZ - 0.14, 0.088, 0.34, 'cream', 0.2);
  addCandle(windowLeftX + 0.84, wallFrontZ - 0.08, 0.095, 0.21, 'jar', 1.7);
  addCandle(windowLeftX + 1.08, wallFrontZ - 0.14, 0.072, 0.14, 'honey', 3.1);

  // Center-left & center-right warm accent candles across the wide panoramic sill
  addCandle(windowCenterX - 0.38, wallFrontZ - 0.12, 0.078, 0.24, 'honey', 4.4);
  addCandle(windowCenterX + 0.78, wallFrontZ - 0.10, 0.086, 0.18, 'jar', 2.5);

  // Right cozy cluster (2 layered candles — replaces the removed tiny mug)
  addCandle(windowRightX - 1.56, wallFrontZ - 0.13, 0.094, 0.31, 'cream', 5.2);
  addCandle(windowRightX - 1.28, wallFrontZ - 0.08, 0.082, 0.19, 'jar', 0.9);

  // Two warm coordinated candlelight point lights bathing the entire sill & window alcove in golden hygge glow
  const leftCandleGlow = new THREE.PointLight(0xffa64a, 1.55, 5.2, 1.55);
  leftCandleGlow.position.set(windowLeftX + 0.88, sillTopY + 0.42, wallFrontZ + 0.06);
  root.add(leftCandleGlow);

  const rightCandleGlow = new THREE.PointLight(0xffa94f, 1.45, 5.2, 1.55);
  rightCandleGlow.position.set(windowRightX - 1.48, sillTopY + 0.38, wallFrontZ + 0.06);
  root.add(rightCandleGlow);

  // 7. Frosted window glass pane
  const frostTex = trackTex(createFrostedGlassTexture());
  const glassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: frostTex,
      transparent: true,
      opacity: 0.92,
      roughness: 0.18,
      metalness: 0.05,
      depthWrite: false,
      envMapIntensity: 0.45,
      fog: false,
    }),
  );
  const glassPane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(windowW - 0.08, windowH - 0.08)), glassMat);
  glassPane.position.set(windowCenterX, windowMidY, windowGlassZ);
  glassPane.renderOrder = 4;
  root.add(glassPane);

  // 8. Complete 360-enclosed 3D winter courtyard diorama (sky dome, 3D undulating snowy ground,
  //    3D snow-laden spruce trees, 3D courtyard streetlamp, snowbanks, icicles & 3D-relief apartment vista)
  const exteriorDiorama = createExteriorCourtyardDiorama(anisotropy, onTextureReady);
  root.add(exteriorDiorama.group);
  disposables.push(...exteriorDiorama.disposables);

  // 9. Multi-depth animated 3D falling snow strictly outside the panoramic window glass
  const snowField: SnowFieldData = createSnowField(420, WINDOW_ROOM_BOUNDS.snowBounds);
  const snowGeo = trackGeo(new THREE.BufferGeometry());
  const snowPosAttr = new THREE.BufferAttribute(snowField.positions, 3);
  snowPosAttr.setUsage(THREE.DynamicDrawUsage);
  snowGeo.setAttribute('position', snowPosAttr);

  const flakeTex = trackTex(createSnowflakeSpriteTexture());
  const snowMat = trackMat(
    new THREE.PointsMaterial({
      color: 0xf4f8ff,
      map: flakeTex,
      size: 0.145,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
      blending: THREE.NormalBlending,
      fog: false,
    }),
  );
  const snowPoints = new THREE.Points(snowGeo, snowMat);
  snowPoints.renderOrder = 3;
  root.add(snowPoints);

  // 9b. Floating warm indoor dust motes & soft golden air-light particles illuminating room depth
  const ambientDust = createAmbientDustMotes(pixelRatio, 240);
  root.add(ambientDust.points);
  disposables.push(...ambientDust.disposables);

  // 10. Coordinated cozy room lighting accents: warm room lamp bounce + cool winter moonlight through glass
  const warmRoomGlow = new THREE.PointLight(0xffb86a, 2.2, 15.0, 1.45);
  warmRoomGlow.position.set(3.4, 2.65, 1.4);
  root.add(warmRoomGlow);

  const windowMoonFill = new THREE.PointLight(0x8cb5ec, 1.25, 11.5, 1.6);
  windowMoonFill.position.set(windowCenterX, 1.95, windowGlassZ + 0.55);
  root.add(windowMoonFill);

  let baseCandleIntensity = 1.5;
  let baseMoonFillIntensity = 1.25;
  let curtainsClosed = false;
  let curtainCloseFactor = 0;
  let curtainVelocity = 0;
  let curtainSettled = true;

  const applyCurtainFactor = (val: number, vel: number) => {
    const sway = Math.max(-0.12, Math.min(0.12, -vel * 0.045));
    const leftM = leftDrape.updateDeform(val, sway);
    const rightM = rightDrape.updateDeform(val, -sway);
    syncRingsAndTiebacks(leftM, rightM, val);
    // Drawing curtains closed softly dampens the cool exterior moonlight inside the room
    windowMoonFill.intensity = baseMoonFillIntensity * (1 - val * 0.78);
  };

  const setCurtainsClosed = (closed: boolean) => {
    curtainsClosed = closed;
    curtainSettled = false;
  };

  const toggleCurtains = (): boolean => {
    setCurtainsClosed(!curtainsClosed);
    return curtainsClosed;
  };

  const setMood = (mood: RoomLightingMood) => {
    exteriorDiorama.setMood(mood);
    ambientDust.setMood(mood);

    if (mood === 'daylight') {
      warmRoomGlow.color.setHex(0xffe6c2);
      warmRoomGlow.intensity = 1.35;
      windowMoonFill.color.setHex(0xd8e8fa);
      baseMoonFillIntensity = 1.8;
      fairyBulbMat.emissiveIntensity = 1.15;
      baseCandleIntensity = 0.85;
      snowMat.opacity = 0.96;
    } else if (mood === 'twilight') {
      warmRoomGlow.color.setHex(0xffad59);
      warmRoomGlow.intensity = 2.35;
      windowMoonFill.color.setHex(0x8d88e8);
      baseMoonFillIntensity = 1.4;
      fairyBulbMat.emissiveIntensity = 2.4;
      baseCandleIntensity = 1.65;
      snowMat.opacity = 0.94;
    } else {
      warmRoomGlow.color.setHex(0xffb86a);
      warmRoomGlow.intensity = 2.2;
      windowMoonFill.color.setHex(0x8cb5ec);
      baseMoonFillIntensity = 1.25;
      fairyBulbMat.emissiveIntensity = 2.1;
      baseCandleIntensity = 1.5;
      snowMat.opacity = 0.94;
    }
    windowMoonFill.intensity = baseMoonFillIntensity * (1 - curtainCloseFactor * 0.78);
  };

  const update = (dt: number, elapsedSec: number) => {
    stepSnowField(snowField, dt, elapsedSec);
    snowPosAttr.needsUpdate = true;

    ambientDust.update(dt, elapsedSec);
    exteriorDiorama.update(elapsedSec);

    // Smooth spring animation whenever curtains are opening or closing
    const targetClose = curtainsClosed ? 1 : 0;
    if (!curtainSettled || Math.abs(targetClose - curtainCloseFactor) > 0.001) {
      const next = stepCurtainSpring(curtainCloseFactor, targetClose, curtainVelocity, dt);
      curtainCloseFactor = next.value;
      curtainVelocity = next.velocity;
      curtainSettled = next.settled;
      applyCurtainFactor(curtainCloseFactor, curtainVelocity);
    }

    const leftFlicker =
      Math.sin(elapsedSec * 7.1) * 0.08 + Math.sin(elapsedSec * 12.7 + 1.1) * 0.05;
    const rightFlicker =
      Math.sin(elapsedSec * 6.5 + 2.2) * 0.08 + Math.sin(elapsedSec * 11.9 + 0.4) * 0.05;
    leftCandleGlow.intensity = baseCandleIntensity * (1 + leftFlicker);
    rightCandleGlow.intensity = baseCandleIntensity * 0.94 * (1 + rightFlicker);

    for (let i = 0; i < animatedCandles.length; i++) {
      const c = animatedCandles[i];
      const f =
        Math.sin(elapsedSec * 7.4 + c.phase) * 0.09 +
        Math.sin(elapsedSec * 13.5 + c.phase * 1.7) * 0.05;
      c.flame.scale.set(1 + f * 0.35, 1 + f * 0.72, 1 + f * 0.35);
      const hs = c.haloBaseScale * (1 + f * 0.14);
      c.halo.scale.set(hs, hs, 1);
    }

    if (garlandBulbs.length > 0) {
      const shimmer = 1 + Math.sin(elapsedSec * 2.2) * 0.06;
      fairyBulbMat.emissiveIntensity =
        (baseCandleIntensity > 1.0 ? 2.1 : 1.15) * shimmer;
    }
  };

  return {
    root,
    curtainHitMeshes,
    update,
    setMood,
    setPixelRatio: ambientDust.setPixelRatio,
    setCurtainsClosed,
    toggleCurtains,
    isCurtainsClosed: () => curtainsClosed,
    isCurtainAnimating: () => !curtainSettled,
    disposables,
  };
}
