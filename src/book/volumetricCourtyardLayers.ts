import * as THREE from 'three';
import { BLOOD_MOON_SCENE_PALETTE } from './twilightMoonMath';
import type { HarmonizedExteriorMood } from './windowHarmonyMath';
import {
  evaluateMagentaKeyPixel,
  evaluateVolumetricTreeParallaxOffset,
  VOLUMETRIC_COURTYARD_TREES,
  type VolumetricCourtyardTreePlacement,
  type VolumetricTreeAssetKind,
} from './chromaKeyCutoutMath';

const NANO_SPRUCE_URL = new URL(
  '../assets/images/nano_winter_spruce_1796930733896.jpg',
  import.meta.url,
).href;

const NANO_TREES_BUSHES_URL = new URL(
  '../assets/images/nano_winter_trees_bushes_1796930734836.jpg',
  import.meta.url,
).href;

export interface VolumetricCourtyardLayersRig {
  group: THREE.Group;
  setMood: (mood: HarmonizedExteriorMood) => void;
  setBloodMoon: (active: boolean) => void;
  setParallaxShift: (nx: number, ny: number, lockWorldForRightWindow?: boolean) => void;
  update: (elapsedSec: number) => void;
  disposables: Array<{ dispose: () => void }>;
}

/**
 * Generates a soft elliptical dark-blue winter contact shadow texture placed directly on
 * the snow beneath every 3D tree trunk & shrub base so foliage sits organically IN the snow.
 */
function createSnowTreeShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size * 0.5, size * 0.5, 4, size * 0.5, size * 0.5, size * 0.5);
  g.addColorStop(0.0, 'rgba(20, 36, 62, 0.56)');
  g.addColorStop(0.45, 'rgba(28, 48, 82, 0.30)');
  g.addColorStop(0.80, 'rgba(42, 66, 104, 0.08)');
  g.addColorStop(1.0, 'rgba(42, 66, 104, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Loads a Nano Banana 3 chroma-keyed (#FF00FF) winter tree/shrub asset once, extracts crisp
 * despilled RGBA alpha via `evaluateMagentaKeyPixel`, and optionally crops lower shrub variants.
 */
function createChromaKeyCutoutTexture(
  url: string,
  anisotropy: number,
  maxDim: number,
  cropTopFrac: number = 0,
  onReady?: () => void,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.clearRect(0, 0, 16, 16);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(anisotropy, 8);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    const srcCropY = Math.round(srcH * Math.max(0, Math.min(0.6, cropTopFrac)));
    const croppedSrcH = Math.max(16, srcH - srcCropY);

    const scale = Math.min(1, maxDim / Math.max(srcW, croppedSrcH));
    const dstW = Math.max(32, Math.round(srcW * scale));
    const dstH = Math.max(32, Math.round(croppedSrcH * scale));

    canvas.width = dstW;
    canvas.height = dstH;
    ctx.clearRect(0, 0, dstW, dstH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, srcCropY, srcW, croppedSrcH, 0, 0, dstW, dstH);

    const imgData = ctx.getImageData(0, 0, dstW, dstH);
    const d = imgData.data;

    for (let y = 0; y < dstH; y++) {
      // Softly feather bottom 4% so tree trunks/shrub bottoms blend smoothly into the snowdrifts
      const vBottom = (dstH - 1 - y) / dstH;
      const bottomFeather = vBottom < 0.045 ? vBottom / 0.045 : 1.0;
      const rowOff = y * dstW;

      for (let x = 0; x < dstW; x++) {
        const idx = (rowOff + x) * 4;
        const [or, og, ob, oa] = evaluateMagentaKeyPixel(d[idx], d[idx + 1], d[idx + 2]);
        d[idx] = or;
        d[idx + 1] = og;
        d[idx + 2] = ob;
        d[idx + 3] = Math.round(oa * bottomFeather);
      }
    }

    ctx.putImageData(imgData, 0, 0);
    // WebGL2 allocates immutable texStorage2D for the initial 16x16 placeholder;
    // dispose releases that storage so Three.js cleanly allocates the resized (dstW x dstH) texture.
    texture.dispose();
    texture.needsUpdate = true;
    onReady?.();
  };
  img.src = url;

  return texture;
}

/**
 * Builds a slightly curved volumetric 3D card geometry so photorealistic Nano Banana 3
 * winter trees & shrubs have gentle physical depth from oblique angles without flat-billboard pop.
 */
function createCurvedFoliageCardGeometry(
  width: number,
  height: number,
  flipX: boolean,
): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(width, height, 6, 4);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const halfW = width * 0.5;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const nx = halfW > 1e-4 ? x / halfW : 0;
    // Gentle convex foliage canopy bow (~7% of width) for natural silhouette volume
    const bowZ = (1 - nx * nx) * width * 0.065;
    pos.setZ(i, bowZ);
    if (flipX) {
      uv.setX(i, 1 - uv.getX(i));
    }
  }
  pos.needsUpdate = true;
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

interface VolumetricTreeNode {
  spec: VolumetricCourtyardTreePlacement;
  anchorGroup: THREE.Group;
  swayPivot: THREE.Group;
  currentOffsetX: number;
  currentOffsetY: number;
}

/**
 * Assembles the photorealistic multi-depth Nano Banana 3 volumetric winter courtyard layers
 * (snow-laden evergreen spruces, bare winter trees, and snow-dusted courtyard shrubs) across
 * Window 1, the exterior corner transition, and Window 2.
 *
 * All buildings remain 100% geometrically rigid; rich 3D parallax emerges purely from true
 * spatial depth separation between window frame -> foreground shrubs -> midground trees ->
 * streetlamps/road/cars -> rigid 180° courtyard panorama.
 */
export function createVolumetricCourtyardLayers(
  anisotropy: number,
  onReady?: () => void,
  isSoftwareGl: boolean = false,
  maxCutoutDim?: number,
): VolumetricCourtyardLayersRig {
  const effectiveMaxDim = maxCutoutDim ?? (isSoftwareGl ? 512 : 1024);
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

  // Extract & cache each Nano Banana 3 chroma-keyed texture ONCE
  const spruceTex = trackTex(
    createChromaKeyCutoutTexture(NANO_SPRUCE_URL, anisotropy, effectiveMaxDim, 0, onReady),
  );
  const treesBushesTex = trackTex(
    createChromaKeyCutoutTexture(NANO_TREES_BUSHES_URL, anisotropy, effectiveMaxDim, 0, onReady),
  );
  const lowShrubTex = trackTex(
    createChromaKeyCutoutTexture(NANO_TREES_BUSHES_URL, anisotropy, effectiveMaxDim, 0.35, onReady),
  );
  const shadowTex = trackTex(createSnowTreeShadowTexture());

  const makeFoliageMat = (map: THREE.CanvasTexture, isForeground: boolean) =>
    trackMat(
      new THREE.MeshBasicMaterial({
        color: isForeground ? 0xd2e2f7 : 0xc6daf4,
        map,
        transparent: true,
        alphaTest: 0.06,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: false,
      }),
    );

  const spruceMidMat = makeFoliageMat(spruceTex, false);
  const treesMidMat = makeFoliageMat(treesBushesTex, false);
  const treesNearMat = makeFoliageMat(treesBushesTex, true);
  const shrubNearMat = makeFoliageMat(lowShrubTex, true);

  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: shadowTex,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
      fog: false,
    }),
  );

  const shadowPlaneGeo = trackGeo(new THREE.PlaneGeometry(1, 1));
  const nodes: VolumetricTreeNode[] = [];

  const pickMaterial = (asset: VolumetricTreeAssetKind, spec: VolumetricCourtyardTreePlacement) => {
    if (asset === 'spruce') return spruceMidMat;
    if (spec.cropTopFrac && spec.cropTopFrac > 0.2) return shrubNearMat;
    return spec.tier === 'foreground' ? treesNearMat : treesMidMat;
  };

  for (const spec of VOLUMETRIC_COURTYARD_TREES) {
    const anchorGroup = new THREE.Group();
    anchorGroup.position.set(spec.x, spec.y, spec.z);

    // Grounded elliptical winter snow contact shadow directly beneath the trunk/shrub
    const shadowMesh = new THREE.Mesh(shadowPlaneGeo, shadowMat);
    shadowMesh.rotation.x = -Math.PI * 0.5;
    shadowMesh.scale.set(spec.shadowRadiusX * 2, spec.shadowRadiusZ * 2, 1);
    shadowMesh.position.y = 0.05;
    shadowMesh.renderOrder = 1;
    anchorGroup.add(shadowMesh);

    const swayPivot = new THREE.Group();
    swayPivot.rotation.y = spec.yaw;
    anchorGroup.add(swayPivot);

    const mat = pickMaterial(spec.asset, spec);
    const primaryGeo = trackGeo(createCurvedFoliageCardGeometry(spec.width, spec.height, spec.flipX));
    const primaryCard = new THREE.Mesh(primaryGeo, mat);
    primaryCard.position.y = spec.height * 0.5;
    primaryCard.renderOrder = spec.tier === 'foreground' ? 2 : 1;
    swayPivot.add(primaryCard);

    // Secondary crossed depth fin at a subtle angle for spruces so oblique corner sweeps feel truly 3D
    if (spec.asset === 'spruce') {
      const finGeo = trackGeo(
        createCurvedFoliageCardGeometry(spec.width * 0.86, spec.height * 0.96, !spec.flipX),
      );
      const finCard = new THREE.Mesh(finGeo, mat);
      finCard.position.set(0, spec.height * 0.48, -0.06);
      finCard.rotation.y = 0.58;
      finCard.renderOrder = 1;
      swayPivot.add(finCard);
    }

    group.add(anchorGroup);
    nodes.push({
      spec,
      anchorGroup,
      swayPivot,
      currentOffsetX: 0,
      currentOffsetY: 0,
    });
  }

  let currentMood: HarmonizedExteriorMood = 'lamp';
  let bloodMoonActive = false;

  const applyMood = () => {
    const isBlood = bloodMoonActive && currentMood === 'twilight';
    if (isBlood) {
      spruceMidMat.color.setHex(BLOOD_MOON_SCENE_PALETTE.spruceTint);
      treesMidMat.color.setHex(0xb86874);
      treesNearMat.color.setHex(0xc47682);
      shrubNearMat.color.setHex(0xc47682);
      shadowMat.opacity = 0.62;
    } else if (currentMood === 'daylight') {
      spruceMidMat.color.setHex(0xf4f8fe);
      treesMidMat.color.setHex(0xf2f6fc);
      treesNearMat.color.setHex(0xf8fbff);
      shrubNearMat.color.setHex(0xf6f9fe);
      shadowMat.opacity = 0.36;
    } else if (currentMood === 'twilight') {
      spruceMidMat.color.setHex(0x9ca4d6);
      treesMidMat.color.setHex(0x9ea6d8);
      treesNearMat.color.setHex(0xa8b0de);
      shrubNearMat.color.setHex(0xa6aedc);
      shadowMat.opacity = 0.64;
    } else {
      // 'lamp': cohesive cobalt winter blue-hour tint harmonizing seamlessly with both window vistas
      spruceMidMat.color.setHex(0xc4daf4);
      treesMidMat.color.setHex(0xc2d8f2);
      treesNearMat.color.setHex(0xd0e2f7);
      shrubNearMat.color.setHex(0xcce0f5);
      shadowMat.opacity = 0.56;
    }
  };

  applyMood();

  const setParallaxShift = (
    nx: number,
    ny: number,
    lockWorldForRightWindow: boolean = false,
  ) => {
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      const [targetX, targetY] = evaluateVolumetricTreeParallaxOffset(
        nx,
        ny,
        node.spec.studioParallaxWeight,
        lockWorldForRightWindow,
      );
      node.currentOffsetX += (targetX - node.currentOffsetX) * 0.16;
      node.currentOffsetY += (targetY - node.currentOffsetY) * 0.16;
      node.anchorGroup.position.set(
        node.spec.x + node.currentOffsetX,
        node.spec.y + node.currentOffsetY,
        node.spec.z,
      );
    }
  };

  const update = (elapsedSec: number) => {
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      const { swayAmp, swayPhase } = node.spec;
      node.swayPivot.rotation.z =
        Math.sin(elapsedSec * 0.62 + swayPhase) * swayAmp +
        Math.cos(elapsedSec * 1.15 + swayPhase * 1.7) * swayAmp * 0.32;
    }
  };

  return {
    group,
    setMood: (mood: HarmonizedExteriorMood) => {
      currentMood = mood;
      if (mood !== 'twilight') bloodMoonActive = false;
      applyMood();
    },
    setBloodMoon: (active: boolean) => {
      bloodMoonActive = active && currentMood === 'twilight';
      applyMood();
    },
    setParallaxShift,
    update,
    disposables,
  };
}
