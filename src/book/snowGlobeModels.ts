import * as THREE from 'three';
import {
  SCARF_HEX_MAP,
  computeOrnamentLocalPosition,
  evaluateTreeOuterRadius,
  getTreeDimensions,
  type OrnamentKind,
  type SnowmanState,
  type TreeBeadsId,
  type TreeGarlandId,
  type TreeOrnament,
  type TreeSkirtId,
  type TreeStage,
  type TreeState,
  type TreeTopperId,
} from './snowGlobeMath';
import {
  getBaubleFiligreeTexture,
  getCandyStripeTexture,
  getFrostedPineNeedleTexture,
  getKnitFabricTexture,
  getPineBarkTexture,
  getPineNeedleTexture,
  getPlaidScarfTexture,
  getSnowSurfaceTexture,
  getSnowflakeSpriteTexture,
  getWickerBasketTexture,
} from './snowGlobeTextures';

export { getSnowSurfaceTexture, getSnowflakeSpriteTexture };

function createStarShape(outerR: number, innerR: number, points = 5): THREE.Shape {
  const shape = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) {
    const angle = (i * Math.PI) / points + Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

/**
 * Builds an individual sculpted arched spruce bough frond extending along +Z
 * with organic feathery needle clusters and slight upturned branch tips.
 */
export function createSpruceBoughGeometry(length: number, width: number, thickness: number): THREE.BufferGeometry {
  const safeLen = Math.max(0.05, length);
  const safeWidth = Math.max(0.04, width);
  const geom = new THREE.BoxGeometry(safeWidth, Math.max(0.02, thickness), safeLen, 4, 2, 7);
  const pos = geom.attributes.position as THREE.BufferAttribute;
  const uv = geom.attributes.uv as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // Strictly clamp t to [0, 1] so floating-point -1e-17 never makes Math.pow return NaN
    const t = THREE.MathUtils.clamp((z + safeLen * 0.5) / safeLen, 0, 1);
    const xNorm = THREE.MathUtils.clamp(x / (safeWidth * 0.5), -1, 1);

    // Organic feathered Norway-spruce frond profile: broad shoulder, scalloped side shoots, soft tapered tip
    const tipTaper = Math.pow(Math.max(0, 1 - t), 0.52);
    const shoulder = Math.sin(Math.pow(t, 0.55) * Math.PI * 0.95);
    const widthEnvelope = Math.max(0.04, shoulder * 0.88 * tipTaper + 0.18 * (1 - t));
    const shootScallop = 1 + 0.24 * Math.sin(t * Math.PI * 6.5) * (Math.abs(xNorm) > 0.12 ? 1 : 0);
    const newX = x * widthEnvelope * shootScallop;

    const edgePinch = 1 - Math.min(0.76, Math.abs(xNorm) * 0.76);
    const thicknessEnvelope = (1 - t * 0.68) * edgePinch;
    // Gentle natural gravity droop in mid-bough, delicately lifted tip, slight crown camber across width
    const crownCamber = (1 - xNorm * xNorm) * thickness * 0.28 * (1 - t * 0.5);
    const archY = -Math.sin(t * Math.PI) * safeLen * 0.11 + Math.pow(t, 2.7) * safeLen * 0.065 + crownCamber;
    const newY = y * thicknessEnvelope + archY;
    pos.setXYZ(i, newX, newY, t * safeLen);

    // Explicit root-to-tip UV mapping: v=1 samples dark trunk root (canvas y=0), v=0 samples frosted tip (canvas y=H)
    uv.setXY(i, 0.5 + xNorm * 0.48, 1 - t);

    // Subtle baked ambient-occlusion shading: deeper interior near trunk & underside, luminous outer upper needles
    const rootAO = 0.52 + 0.48 * Math.pow(t, 0.65);
    const topBoost = y >= 0 ? 1.06 : 0.78;
    const shade = THREE.MathUtils.clamp(rootAO * topBoost, 0.42, 1.08);
    colors[i * 3] = shade;
    colors[i * 3 + 1] = shade;
    colors[i * 3 + 2] = shade;
  }

  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds a slightly irregular hand-packed organic snowball geometry so the snowman
 * feels lovingly rolled from real powdery snow rather than machined billiard spheres.
 */
function createOrganicSnowballGeometry(
  radius: number,
  segs: number,
  seedOffset: number,
): THREE.BufferGeometry {
  const geom = new THREE.SphereGeometry(radius, segs, Math.max(10, Math.round(segs * 0.85)));
  const pos = geom.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const len = Math.hypot(x, y, z) || 1;
    const nx = x / len;
    const ny = y / len;
    const nz = z / len;
    const lump =
      1 +
      0.036 * Math.sin(nx * 4.2 + seedOffset) * Math.cos(ny * 3.8 - seedOffset * 0.7) +
      0.024 * Math.sin(nz * 5.5 + ny * 4.1 + seedOffset * 1.4) +
      0.018 * Math.cos((nx - nz) * 6.2);
    // Slightly flatten bottom & top poles for settled packed weight
    const settleY = 0.935 + 0.025 * (1 - Math.abs(ny));
    pos.setXYZ(i, x * lump, y * lump * settleY, z * lump);

    // Subtle cool-glacier underside to warm-powdery-snow top vertex shading for sculptural 3D depth
    const topFactor = THREE.MathUtils.clamp(ny * 0.5 + 0.5, 0, 1);
    const micro = THREE.MathUtils.clamp((lump - 1) * 0.45, -0.025, 0.025);
    const rCol = THREE.MathUtils.clamp(THREE.MathUtils.lerp(0.83, 1.0, topFactor) + micro, 0.78, 1.0);
    const gCol = THREE.MathUtils.clamp(THREE.MathUtils.lerp(0.88, 0.996, topFactor) + micro, 0.82, 1.0);
    const bCol = THREE.MathUtils.clamp(THREE.MathUtils.lerp(0.97, 0.988, topFactor) + micro * 0.5, 0.90, 1.0);
    colors[i * 3] = rCol;
    colors[i * 3 + 1] = gCol;
    colors[i * 3 + 2] = bCol;
  }
  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geom.computeVertexNormals();
  return geom;
}

function disposeGroupChildren(
  group: THREE.Group,
  skipSet?: Set<THREE.BufferGeometry | THREE.Material>,
): void {
  while (group.children.length > 0) {
    const child = group.children[0];
    group.remove(child);
    child.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.Sprite) {
        if (!(obj instanceof THREE.Sprite) && obj.geometry && (!skipSet || !skipSet.has(obj.geometry))) {
          obj.geometry.dispose();
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m && (!skipSet || !skipSet.has(m))) {
            m.dispose();
          }
        }
      }
    });
  }
}

// ---------------------------------------------------------------------------
// 1. Realistic Layered Nordic Spruce Christmas Tree Rig
// ---------------------------------------------------------------------------

export interface ChristmasTreeRig {
  group: THREE.Group;
  hitProxy: THREE.Mesh;
  getOrnamentHitMeshes(): THREE.Object3D[];
  syncState(state: TreeState): void;
  update(elapsedSec: number): void;
  getLightIntensity(): number;
  dispose(): void;
}

export function createChristmasTreeRig(options?: {
  miniature?: boolean;
  enableBump?: boolean;
}): ChristmasTreeRig {
  const isMini = Boolean(options?.miniature);
  const useBump = options?.enableBump !== undefined ? options.enableBump : !isMini;
  const group = new THREE.Group();
  group.name = isMini ? 'MiniatureChristmasTree' : 'SanctuaryChristmasTree';

  const baseGroup = new THREE.Group();
  const bodyGroup = new THREE.Group();
  const snowCapsGroup = new THREE.Group();
  const beadsGroup = new THREE.Group();
  const garlandGroup = new THREE.Group();
  const ornamentsGroup = new THREE.Group();
  const topperGroup = new THREE.Group();
  const giftsGroup = new THREE.Group();

  group.add(
    baseGroup,
    bodyGroup,
    snowCapsGroup,
    beadsGroup,
    garlandGroup,
    ornamentsGroup,
    topperGroup,
    giftsGroup,
  );

  // Conical hit proxy for hanging new ornaments accurately onto outer branches
  const hitProxyMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    colorWrite: false,
  });
  const hitProxy: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> = new THREE.Mesh(
    new THREE.ConeGeometry(1.0, 2.3, 16) as THREE.BufferGeometry,
    hitProxyMat,
  );
  hitProxy.position.y = 1.25;
  hitProxy.name = 'ChristmasTreeHitProxy';
  group.add(hitProxy);

  const snowTex = useBump ? getSnowSurfaceTexture() : null;
  const needleTex = getPineNeedleTexture();
  const frostedNeedleTex = getFrostedPineNeedleTexture();
  const barkTex = getPineBarkTexture();
  const wickerTex = getWickerBasketTexture();

  const barkMat = new THREE.MeshStandardMaterial({
    map: barkTex,
    ...(useBump ? { bumpMap: barkTex, bumpScale: 0.025 } : {}),
    color: 0xb89c86,
    roughness: 0.94,
    metalness: 0.02,
  });
  const woodStandMat = new THREE.MeshStandardMaterial({
    color: 0x54341e,
    roughness: 0.74,
    metalness: 0.05,
  });
  const wickerMat = new THREE.MeshStandardMaterial({
    map: wickerTex,
    ...(useBump ? { bumpMap: wickerTex, bumpScale: 0.022 } : {}),
    color: 0xd9be9e,
    roughness: 0.88,
  });
  const velvetSkirtMat = new THREE.MeshStandardMaterial({
    color: 0x871d26,
    roughness: 0.86,
    ...(useBump ? { bumpMap: getKnitFabricTexture(), bumpScale: 0.008 } : {}),
  });
  const innerPineMat = new THREE.MeshStandardMaterial({
    color: 0x0c1e14,
    roughness: 0.95,
  });
  // Dampen environment map reflection on pine needles so bright study-room IBL never bleaches the miniature tree inside the glass dome
  const pineEnv = isMini ? 0.24 : 0.42;
  const pineMats = [
    new THREE.MeshStandardMaterial({
      map: needleTex,
      ...(useBump ? { bumpMap: needleTex, bumpScale: 0.024 } : {}),
      color: isMini ? 0x6ea67d : 0x76ad84,
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.02,
      envMapIntensity: pineEnv,
    }),
    new THREE.MeshStandardMaterial({
      map: needleTex,
      ...(useBump ? { bumpMap: needleTex, bumpScale: 0.024 } : {}),
      color: isMini ? 0x80ba8d : 0x8bc096,
      vertexColors: true,
      roughness: 0.85,
      metalness: 0.02,
      envMapIntensity: pineEnv,
    }),
  ];
  const frostedPineMats = [
    new THREE.MeshStandardMaterial({
      map: frostedNeedleTex,
      ...(useBump ? { bumpMap: needleTex, bumpScale: 0.024 } : {}),
      color: isMini ? 0x8cb89b : 0x9ac2a7,
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.02,
      envMapIntensity: pineEnv,
    }),
    new THREE.MeshStandardMaterial({
      map: frostedNeedleTex,
      ...(useBump ? { bumpMap: needleTex, bumpScale: 0.024 } : {}),
      color: isMini ? 0x9ec8ab : 0xaed2b9,
      vertexColors: true,
      roughness: 0.85,
      metalness: 0.02,
      envMapIntensity: pineEnv,
    }),
  ];
  const leaderMat = new THREE.MeshStandardMaterial({
    map: needleTex,
    color: 0x679873,
    roughness: 0.86,
    envMapIntensity: pineEnv,
  });
  const frostedLeaderMat = new THREE.MeshStandardMaterial({
    map: frostedNeedleTex,
    color: isMini ? 0x8cb599 : 0x9ac0a6,
    roughness: 0.86,
    envMapIntensity: pineEnv,
  });
  const snowDustMat = new THREE.MeshStandardMaterial({
    color: 0xeef3fa,
    roughness: 0.94,
    metalness: 0.01,
    ...(snowTex ? { bumpMap: snowTex, bumpScale: 0.014 } : {}),
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xdcb358,
    roughness: 0.28,
    metalness: 0.84,
  });
  const ornamentHitMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    colorWrite: false,
  });

  const sharedResources = new Set<THREE.BufferGeometry | THREE.Material>([
    barkMat,
    woodStandMat,
    wickerMat,
    velvetSkirtMat,
    innerPineMat,
    ...pineMats,
    ...frostedPineMats,
    leaderMat,
    frostedLeaderMat,
    snowDustMat,
    brassMat,
    hitProxyMat,
    ornamentHitMat,
  ]);

  let currentStage: TreeStage | -1 = -1;
  let currentSkirt: TreeSkirtId | null = null;
  let currentSnowDust: boolean | null = null;
  let currentGarland: TreeGarlandId | null = null;
  let currentBeads: TreeBeadsId | null = null;
  let currentTopper: TreeTopperId | null = null;
  let currentGifts: boolean | null = null;
  let currentOrnamentSignature = '';

  const boughMeshes: Array<{ mesh: THREE.Mesh; variant: number; isLeader?: boolean }> = [];
  const ornamentHitMeshes: THREE.Object3D[] = [];
  const twinklingBulbs: Array<{ mat: THREE.MeshStandardMaterial; phase: number; baseEmissive: number }> = [];
  const flickeringFlames: Array<{ mesh: THREE.Object3D; phase: number }> = [];
  let topperSpinner: THREE.Object3D | null = null;
  let activeLightLevel = 0;

  const rebuildBase = (skirt: TreeSkirtId, stage: TreeStage) => {
    disposeGroupChildren(baseGroup, sharedResources);

    if (skirt === 'basket' && stage > 0) {
      const pts = [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.30, 0.0),
        new THREE.Vector2(0.35, 0.15),
        new THREE.Vector2(0.38, 0.31),
        new THREE.Vector2(0.35, 0.33),
        new THREE.Vector2(0.31, 0.30),
      ];
      const basket = new THREE.Mesh(new THREE.LatheGeometry(pts, isMini ? 14 : 26), wickerMat);
      basket.castShadow = !isMini;
      basket.receiveShadow = !isMini;
      const topRim = new THREE.Mesh(new THREE.TorusGeometry(0.365, 0.025, 8, isMini ? 14 : 26), wickerMat);
      topRim.rotation.x = Math.PI / 2;
      topRim.position.y = 0.32;
      const baseRim = new THREE.Mesh(new THREE.TorusGeometry(0.305, 0.02, 7, isMini ? 14 : 24), wickerMat);
      baseRim.rotation.x = Math.PI / 2;
      baseRim.position.y = 0.022;
      const snowFill = new THREE.Mesh(new THREE.SphereGeometry(0.33, 14, 8), snowDustMat);
      snowFill.scale.set(1, 0.22, 1);
      snowFill.position.y = 0.285;
      baseGroup.add(basket, topRim, baseRim, snowFill);
    } else if (skirt === 'velvet' && stage > 0) {
      // Gently pleated circular crimson velvet tree skirt sitting cleanly above snow floor (zero Z-fighting)
      const skirtGeom = new THREE.ConeGeometry(0.88, 0.11, isMini ? 20 : 36, 2, true);
      const sPos = skirtGeom.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < sPos.count; i++) {
        const sx = sPos.getX(i);
        const sy = sPos.getY(i);
        const sz = sPos.getZ(i);
        const r = Math.hypot(sx, sz);
        if (r > 0.12) {
          const ang = Math.atan2(sz, sx);
          const pleat = Math.sin(ang * 12) * 0.012 * (r / 0.88);
          sPos.setY(i, sy + pleat);
        }
      }
      skirtGeom.computeVertexNormals();
      const skirtMesh = new THREE.Mesh(skirtGeom, velvetSkirtMat);
      skirtMesh.position.y = 0.072;
      const goldTrim = new THREE.Mesh(
        new THREE.TorusGeometry(0.865, 0.017, 8, isMini ? 20 : 36),
        brassMat,
      );
      goldTrim.rotation.x = Math.PI / 2;
      goldTrim.position.y = 0.022;
      const centerCollar = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.028, 8, 16), velvetSkirtMat);
      centerCollar.rotation.x = Math.PI / 2;
      centerCollar.position.y = 0.125;
      baseGroup.add(skirtMesh, goldTrim, centerCollar);
    } else {
      // Rustic dark walnut cross stand with forged brass trunk collar & thumbscrews
      const barA = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.056, 0.108), woodStandMat);
      barA.position.y = 0.03;
      const barB = new THREE.Mesh(new THREE.BoxGeometry(0.108, 0.056, 0.66), woodStandMat);
      barB.position.y = 0.03;
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.142, 0.165, 0.15, 14), brassMat);
      collar.position.y = 0.095;
      baseGroup.add(barA, barB, collar);
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI * 2) / 3 + 0.5;
        const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.055, 6), brassMat);
        screw.position.set(Math.cos(a) * 0.16, 0.12, Math.sin(a) * 0.16);
        screw.rotation.z = Math.PI / 2;
        screw.rotation.y = -a;
        baseGroup.add(screw);
      }
    }
  };

  const rebuildBody = (stage: TreeStage, frosted: boolean) => {
    disposeGroupChildren(bodyGroup, sharedResources);
    disposeGroupChildren(snowCapsGroup, sharedResources);
    boughMeshes.length = 0;

    const dims = getTreeDimensions(stage);

    hitProxy.geometry.dispose();
    if (stage === 0) {
      hitProxy.geometry = new THREE.CylinderGeometry(0.45, 0.55, 0.7, 14);
      hitProxy.position.y = 0.35;
    } else {
      const h = dims.foliageTopY - dims.foliageBottomY + 0.14;
      hitProxy.geometry = new THREE.ConeGeometry(dims.baseRadius * 1.04, h, 18);
      hitProxy.position.y = dims.foliageBottomY + h * 0.5 - 0.03;
    }

    // Furrowed natural spruce trunk with subtle flared root buttresses at the base
    const trunkH = stage === 0 ? 0.32 : dims.foliageTopY * 0.88;
    const trunkRBot = stage === 0 ? 0.12 : 0.095 + stage * 0.013;
    const trunkRTop = stage === 0 ? 0.105 : 0.026;
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(trunkRTop, trunkRBot, trunkH, 12),
      barkMat,
    );
    trunk.position.y = trunkH * 0.5 + 0.02;
    trunk.castShadow = !isMini;
    trunk.receiveShadow = !isMini;
    bodyGroup.add(trunk);

    if (!isMini) {
      const rootGeom = new THREE.ConeGeometry(trunkRBot * 0.52, 0.24, 7);
      for (let r = 0; r < 4; r++) {
        const ra = (r * Math.PI) / 2 + 0.42;
        const root = new THREE.Mesh(rootGeom, barkMat);
        root.position.set(Math.cos(ra) * trunkRBot * 0.68, 0.085, Math.sin(ra) * trunkRBot * 0.68);
        root.rotation.set(Math.sin(ra) * 0.55, 0, -Math.cos(ra) * 0.55);
        bodyGroup.add(root);
      }
    }

    const activeMats = frosted ? frostedPineMats : pineMats;

    if (stage === 0) {
      const cutTop = new THREE.Mesh(
        new THREE.CylinderGeometry(0.10, 0.10, 0.012, 12),
        new THREE.MeshStandardMaterial({ color: 0xc29868, roughness: 0.84 }),
      );
      cutTop.position.y = trunkH + 0.02;
      bodyGroup.add(cutTop);

      const sprigGeom = createSpruceBoughGeometry(0.24, 0.15, 0.068);
      for (let i = 0; i < 4; i++) {
        const variant = i % pineMats.length;
        const sprig = new THREE.Mesh(sprigGeom, activeMats[variant]);
        const a = i * 1.6 + 0.3;
        sprig.position.set(Math.cos(a) * 0.08, 0.19, Math.sin(a) * 0.08);
        sprig.rotation.set(-0.32, a, 0);
        bodyGroup.add(sprig);
        boughMeshes.push({ mesh: sprig, variant });
      }
      return;
    }

    // Slim dark interior shadow foliage core so lush feathery spruce boughs define the silhouette
    const foliageSpan = dims.foliageTopY - dims.foliageBottomY;
    const coreCone = new THREE.Mesh(
      new THREE.ConeGeometry(dims.baseRadius * 0.44, foliageSpan * 0.90, 10),
      innerPineMat,
    );
    coreCone.position.y = dims.foliageBottomY + foliageSpan * 0.47;
    bodyGroup.add(coreCone);

    // Continuous golden-angle rising spiral of sculpted spruce boughs strictly bounded inside evaluateTreeOuterRadius
    // so ornaments, candles, garlands, and gift boxes NEVER suffer branch interpenetration!
    const whorlCount = dims.tierCount + 3;
    const goldenAngle = 2.3999632;
    let boughIndex = 0;

    for (let t = 0; t < whorlCount; t++) {
      const frac = t / Math.max(1, whorlCount - 1);
      const tierY = dims.foliageBottomY + frac * foliageSpan * 0.91;
      const tierRadius = evaluateTreeOuterRadius(frac * 0.94, stage);
      const boughCount = isMini
        ? Math.max(8, Math.round(12 - frac * 4.5))
        : Math.max(7, Math.round(13 - frac * 5.2));
      // Strictly keep outer bough tips <= 0.95 * tierRadius so beads (+0.04) and ornaments (+0.068) hang cleanly outside
      const boughLen = Math.max(0.16, tierRadius * 0.93);
      const boughW = Math.max(0.15, ((2 * Math.PI * tierRadius) / boughCount) * 1.46);
      const boughThick = Math.max(0.075, 0.145 * (1 - frac * 0.36));

      const boughGeom = createSpruceBoughGeometry(boughLen, boughW, boughThick);
      const whorlRise = (foliageSpan * 0.91) / Math.max(1, whorlCount);

      for (let b = 0; b < boughCount; b++) {
        const bFrac = b / boughCount;
        const angle =
          t * goldenAngle + bFrac * Math.PI * 2 + Math.sin(b * 3.1 + t * 1.7) * 0.10;
        // Keep lowest boughs gently poised above gifts & basket rim (never drooping into floor/gifts)
        const basePitch = frac < 0.18 ? 0.08 + frac * 0.45 : 0.22 - frac * 0.15;
        const pitch = basePitch + Math.sin(b * 2.3 + t) * 0.045;
        const roll = Math.sin(b * 4.1 + t * 2.1) * 0.09;
        const lenScale = 0.94 + Math.abs(Math.sin(b * 1.9 + t * 2.7)) * 0.08;
        const variant = boughIndex % pineMats.length;
        boughIndex++;

        const bough = new THREE.Mesh(boughGeom, activeMats[variant]);
        // Smooth spiral ascent instead of flat pancake rings
        bough.position.set(0, tierY + bFrac * whorlRise * 0.55, 0);
        bough.rotation.set(pitch, angle, roll);
        bough.scale.set(1, 1, lenScale);
        bough.castShadow = !isMini;
        bough.receiveShadow = !isMini;
        bodyGroup.add(bough);
        boughMeshes.push({ mesh: bough, variant });
      }

      // Secondary recessed evergreen filler twigs between whorls for dense botanical depth (strictly inside outer radius)
      if (!isMini && frac < 0.82) {
        const subCount = Math.max(4, Math.round(boughCount * 0.55));
        const subGeom = createSpruceBoughGeometry(
          Math.max(0.12, boughLen * 0.72),
          Math.max(0.10, boughW * 0.68),
          Math.max(0.055, boughThick * 0.78),
        );
        for (let s = 0; s < subCount; s++) {
          const sa = t * goldenAngle + ((s + 0.5) / subCount) * Math.PI * 2 + 0.22;
          const variant = (boughIndex + 1) % pineMats.length;
          boughIndex++;
          const sub = new THREE.Mesh(subGeom, activeMats[variant]);
          sub.position.set(0, tierY + whorlRise * 0.28, 0);
          sub.rotation.set(0.06 - frac * 0.12, sa, Math.sin(s * 2.9 + t) * 0.12);
          sub.receiveShadow = true;
          bodyGroup.add(sub);
          boughMeshes.push({ mesh: sub, variant });
        }
      }
    }

    // Feathered upright leader crown tip with delicate radiating apical shoots
    const leader = new THREE.Mesh(
      new THREE.ConeGeometry(0.088, 0.26, 9),
      frosted ? frostedLeaderMat : leaderMat,
    );
    leader.position.y = dims.foliageTopY - 0.02;
    bodyGroup.add(leader);
    boughMeshes.push({ mesh: leader, variant: 0, isLeader: true });

    const crownSprigGeom = createSpruceBoughGeometry(0.15, 0.095, 0.048);
    for (let c = 0; c < 4; c++) {
      const ca = (c * Math.PI) / 2 + 0.45;
      const variant = c % pineMats.length;
      const shoot = new THREE.Mesh(crownSprigGeom, activeMats[variant]);
      shoot.position.set(0, dims.foliageTopY - 0.13, 0);
      shoot.rotation.set(-0.56, ca, 0);
      bodyGroup.add(shoot);
      boughMeshes.push({ mesh: shoot, variant });
    }
  };

  const rebuildBeads = (beads: TreeBeadsId, stage: TreeStage) => {
    disposeGroupChildren(beadsGroup, sharedResources);
    if (beads === 'none' || stage === 0) return;

    const dims = getTreeDimensions(stage);
    const turns = stage === 1 ? 2.2 : stage === 2 ? 3.2 : 4.2;
    const swagsPerTurn = 6;
    const totalPts = isMini ? 42 : 84;
    const points: THREE.Vector3[] = [];

    for (let i = 0; i <= totalPts; i++) {
      const u = i / totalPts;
      const hNorm = 0.10 + u * 0.78;
      const angle = u * Math.PI * 2 * turns + 1.15;
      const r = evaluateTreeOuterRadius(hNorm, stage) + 0.042;
      const y = dims.foliageBottomY + hNorm * (dims.foliageTopY - dims.foliageBottomY);
      // Graceful scalloped swag droop between pine boughs
      const swag = -Math.abs(Math.sin(u * turns * swagsPerTurn * Math.PI)) * 0.065;
      points.push(new THREE.Vector3(Math.cos(angle) * r, y + swag, Math.sin(angle) * r));
    }

    const curve = new THREE.CatmullRomCurve3(points);

    if (beads === 'red-ribbon') {
      const ribbonGeom = new THREE.TubeGeometry(curve, isMini ? 44 : 96, 0.024, 5, false);
      const ribbonMat = new THREE.MeshStandardMaterial({
        color: 0xa81d29,
        roughness: 0.72,
        metalness: 0.08,
      });
      beadsGroup.add(new THREE.Mesh(ribbonGeom, ribbonMat));
    } else if (beads === 'tinsel') {
      const tinselGeom = new THREE.TubeGeometry(curve, isMini ? 44 : 96, 0.032, 6, false);
      const tinselMat = new THREE.MeshStandardMaterial({
        color: 0xe8c76c,
        emissive: 0x543c12,
        emissiveIntensity: 0.28,
        metalness: 0.86,
        roughness: 0.24,
      });
      beadsGroup.add(new THREE.Mesh(tinselGeom, tinselMat));
    } else {
      // Sculpted string of antique gold or luminous pearl beads
      const isGold = beads === 'gold-beads';
      const beadCount = isMini ? 48 : 108;
      const beadGeom = new THREE.SphereGeometry(isMini ? 0.028 : 0.022, 8, 6);
      const beadMat = new THREE.MeshStandardMaterial({
        color: isGold ? 0xe6be5c : 0xf7f1e6,
        metalness: isGold ? 0.86 : 0.32,
        roughness: isGold ? 0.22 : 0.24,
      });
      const inst = new THREE.InstancedMesh(beadGeom, beadMat, beadCount);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < beadCount; i++) {
        const pt = curve.getPoint(i / (beadCount - 1));
        dummy.position.copy(pt);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
      beadsGroup.add(inst);
    }
  };

  const rebuildGarland = (garland: TreeGarlandId, stage: TreeStage) => {
    disposeGroupChildren(garlandGroup, sharedResources);
    twinklingBulbs.length = 0;
    flickeringFlames.length = 0;

    if (garland === 'none' || stage === 0) return;

    const dims = getTreeDimensions(stage);

    // Vintage clip-on European Christmas candles perched cleanly on outer spruce tips
    if (garland === 'candles') {
      const count = isMini ? 8 + stage * 3 : 10 + stage * 5;
      const waxMat = new THREE.MeshStandardMaterial({ color: 0xfbf3e0, roughness: 0.46 });
      const wickMat = new THREE.MeshStandardMaterial({ color: 0x261d18, roughness: 0.95 });
      const flameMat = new THREE.MeshStandardMaterial({
        color: 0xffefad,
        emissive: 0xffa630,
        emissiveIntensity: 2.35,
        roughness: 0.1,
      });
      const haloMat = new THREE.SpriteMaterial({
        map: getSnowflakeSpriteTexture(),
        color: 0xffcf72,
        transparent: true,
        opacity: isMini ? 0.34 : 0.46,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const candleGeom = new THREE.CylinderGeometry(0.014, 0.0155, 0.115, 8);
      const dripGeom = new THREE.TorusGeometry(0.016, 0.005, 6, 10);
      const saucerGeom = new THREE.CylinderGeometry(0.036, 0.018, 0.014, 10);
      const clipGeom = new THREE.BoxGeometry(0.016, 0.028, 0.032);
      const wickGeom = new THREE.CylinderGeometry(0.0022, 0.0022, 0.014, 5);
      const flameGeom = new THREE.ConeGeometry(0.015, 0.052, 8);

      for (let i = 0; i < count; i++) {
        const u = (i + 0.5) / count;
        const hNorm = 0.14 + u * 0.74;
        const angle = i * 2.39996 + 0.4;
        const r = evaluateTreeOuterRadius(hNorm, stage) + 0.028;
        const y = dims.foliageBottomY + hNorm * (dims.foliageTopY - dims.foliageBottomY) + 0.04;

        const cGroup = new THREE.Group();
        cGroup.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
        const clip = new THREE.Mesh(clipGeom, brassMat);
        clip.position.y = -0.012;
        const saucer = new THREE.Mesh(saucerGeom, brassMat);
        const drip = new THREE.Mesh(dripGeom, waxMat);
        drip.rotation.x = Math.PI / 2;
        drip.position.y = 0.011;
        const wax = new THREE.Mesh(candleGeom, waxMat);
        wax.position.y = 0.062;
        const wick = new THREE.Mesh(wickGeom, wickMat);
        wick.position.y = 0.123;
        const flame = new THREE.Mesh(flameGeom, flameMat);
        flame.position.y = 0.146;
        const halo = new THREE.Sprite(haloMat);
        halo.position.y = 0.150;
        halo.scale.setScalar(isMini ? 0.13 : 0.175);
        cGroup.add(clip, saucer, drip, wax, wick, flame, halo);
        garlandGroup.add(cGroup);
        flickeringFlames.push({ mesh: flame, phase: i * 1.37 });
      }
      return;
    }

    const turns = stage === 1 ? 2.5 : stage === 2 ? 3.6 : 4.8;
    const sampleCount = isMini ? 36 : 74;
    const points: THREE.Vector3[] = [];

    for (let i = 0; i <= sampleCount; i++) {
      const u = i / sampleCount;
      const hNorm = 0.09 + u * 0.81;
      const angle = u * Math.PI * 2 * turns + 0.35;
      const r = evaluateTreeOuterRadius(hNorm, stage) + 0.048;
      const y = dims.foliageBottomY + hNorm * (dims.foliageTopY - dims.foliageBottomY);
      const drape = Math.sin(u * Math.PI * 2 * turns * 2) * 0.024;
      points.push(new THREE.Vector3(Math.cos(angle) * r, y + drape, Math.sin(angle) * r));
    }

    const curve = new THREE.CatmullRomCurve3(points);

    if (garland === 'tinsel') {
      const tubeGeom = new THREE.TubeGeometry(curve, isMini ? 44 : 92, 0.028, 6, false);
      const tinselMat = new THREE.MeshStandardMaterial({
        color: 0xe6be5c,
        emissive: 0x5c3e0e,
        emissiveIntensity: 0.32,
        metalness: 0.85,
        roughness: 0.24,
      });
      garlandGroup.add(new THREE.Mesh(tubeGeom, tinselMat));
      return;
    }

    const wireGeom = new THREE.TubeGeometry(curve, isMini ? 34 : 74, 0.007, 5, false);
    const wireMat = new THREE.MeshStandardMaterial({ color: 0x16261c, roughness: 0.88 });
    garlandGroup.add(new THREE.Mesh(wireGeom, wireMat));

    const bulbColors =
      garland === 'warm'
        ? [0xffdf94, 0xffc05e, 0xfff0c2]
        : garland === 'ice'
          ? [0x9ad8ff, 0xd8f1ff, 0x6ec3ff]
          : [0xff4b56, 0xffd24c, 0x4de286, 0x5bb8ff, 0xd875ff];

    const bulbCount = isMini ? 16 + stage * 6 : 26 + stage * 12;
    const socketGeom = new THREE.CylinderGeometry(0.011, 0.013, 0.018, 6);
    const bulbGeom = new THREE.SphereGeometry(isMini ? 0.036 : 0.027, 8, 8);

    for (let i = 0; i < bulbCount; i++) {
      const u = (i + 0.5) / bulbCount;
      const pt = curve.getPoint(u);
      const col = bulbColors[i % bulbColors.length];
      const mat = new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 1.65,
        roughness: 0.16,
      });
      const sock = new THREE.Mesh(socketGeom, wireMat);
      sock.position.set(pt.x, pt.y + 0.014, pt.z);
      const bulb = new THREE.Mesh(bulbGeom, mat);
      bulb.scale.set(0.88, 1.25, 0.88);
      bulb.position.set(pt.x, pt.y - 0.012, pt.z);
      garlandGroup.add(sock, bulb);
      twinklingBulbs.push({ mat, phase: i * 0.87, baseEmissive: 1.55 });
    }
  };

  const rebuildTopper = (topper: TreeTopperId, stage: TreeStage) => {
    disposeGroupChildren(topperGroup, sharedResources);
    topperSpinner = null;

    if (topper === 'none' || stage === 0) return;

    const dims = getTreeDimensions(stage);
    const holder = new THREE.Group();
    holder.position.y = dims.foliageTopY + 0.05;

    if (topper === 'star') {
      const starPivot = new THREE.Group();
      starPivot.position.y = 0.18;
      const starGeom = new THREE.ExtrudeGeometry(createStarShape(0.22, 0.088, 5), {
        depth: 0.042,
        bevelEnabled: true,
        bevelThickness: 0.02,
        bevelSize: 0.018,
        bevelSegments: 2,
      });
      starGeom.center();
      const starMat = new THREE.MeshStandardMaterial({
        color: 0xf6cf68,
        emissive: 0xe69f28,
        emissiveIntensity: 1.05,
        metalness: 0.82,
        roughness: 0.18,
      });
      const starMesh = new THREE.Mesh(starGeom, starMat);
      const innerStarGeom = new THREE.ExtrudeGeometry(createStarShape(0.115, 0.048, 5), {
        depth: 0.058,
        bevelEnabled: true,
        bevelThickness: 0.012,
        bevelSize: 0.01,
        bevelSegments: 1,
      });
      innerStarGeom.center();
      const innerStarMat = new THREE.MeshStandardMaterial({
        color: 0xfff2c6,
        emissive: 0xffd066,
        emissiveIntensity: 1.5,
        metalness: 0.65,
        roughness: 0.14,
      });
      const innerStar = new THREE.Mesh(innerStarGeom, innerStarMat);
      innerStar.rotation.z = Math.PI / 5;
      const filigreeHalo = new THREE.Mesh(new THREE.TorusGeometry(0.142, 0.0085, 8, 24), brassMat);
      starPivot.add(starMesh, innerStar, filigreeHalo);

      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.034, 0.15, 10), brassMat);
      stem.position.y = 0.04;
      const stemRing = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.007, 6, 12), brassMat);
      stemRing.rotation.x = Math.PI / 2;
      stemRing.position.y = 0.095;
      holder.add(stem, stemRing, starPivot);
      topperSpinner = starPivot;
    } else if (topper === 'spire') {
      const pts = [
        new THREE.Vector2(0.036, 0),
        new THREE.Vector2(0.042, 0.06),
        new THREE.Vector2(0.115, 0.15),
        new THREE.Vector2(0.046, 0.24),
        new THREE.Vector2(0.078, 0.32),
        new THREE.Vector2(0.024, 0.45),
        new THREE.Vector2(0.004, 0.60),
      ];
      const spireMat = new THREE.MeshStandardMaterial({
        color: 0xc92c38,
        emissive: 0x62101a,
        emissiveIntensity: 0.42,
        metalness: 0.58,
        roughness: 0.16,
      });
      const spire = new THREE.Mesh(new THREE.LatheGeometry(pts, 18), spireMat);
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.013, 8, 16), brassMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 0.15;
      const upperCollar = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.009, 6, 14), brassMat);
      upperCollar.rotation.x = Math.PI / 2;
      upperCollar.position.y = 0.32;
      holder.add(spire, collar, upperCollar);
    } else if (topper === 'snowflake') {
      // Sculpted 6-arm branched crystalline dendrite snowflake topper
      const flakeGroup = new THREE.Group();
      flakeGroup.position.y = 0.21;
      const crystalMat = new THREE.MeshStandardMaterial({
        color: 0xe6f7ff,
        emissive: 0x7acbff,
        emissiveIntensity: 0.95,
        roughness: 0.12,
        metalness: 0.38,
      });
      const coreMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xa8e2ff,
        emissiveIntensity: 1.4,
        roughness: 0.08,
        metalness: 0.25,
      });
      const mainSpokeGeom = new THREE.BoxGeometry(0.20, 0.024, 0.022);
      const chevronGeom = new THREE.BoxGeometry(0.075, 0.016, 0.018);
      for (let i = 0; i < 6; i++) {
        const armGroup = new THREE.Group();
        armGroup.rotation.z = (i * Math.PI) / 3;
        const spoke = new THREE.Mesh(mainSpokeGeom, crystalMat);
        spoke.position.x = 0.10;
        const chevUp = new THREE.Mesh(chevronGeom, crystalMat);
        chevUp.position.set(0.135, 0.032, 0);
        chevUp.rotation.z = 0.78;
        const chevDn = new THREE.Mesh(chevronGeom, crystalMat);
        chevDn.position.set(0.135, -0.032, 0);
        chevDn.rotation.z = -0.78;
        const tipGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.024, 0), coreMat);
        tipGem.position.x = 0.205;
        armGroup.add(spoke, chevUp, chevDn, tipGem);
        flakeGroup.add(armGroup);
      }
      const hexRing = new THREE.Mesh(new THREE.TorusGeometry(0.074, 0.010, 6, 6), crystalMat);
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.058, 0), coreMat);
      flakeGroup.add(hexRing, gem);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.026, 0.10, 8), brassMat);
      stem.position.y = 0.02;
      holder.add(stem, flakeGroup);
      topperSpinner = flakeGroup;
    } else if (topper === 'angel') {
      const robeMat = new THREE.MeshStandardMaterial({
        color: 0xf7efe0,
        emissive: 0x5c4624,
        emissiveIntensity: 0.36,
        roughness: 0.44,
      });
      const wingMat = new THREE.MeshStandardMaterial({
        color: 0xf2d486,
        emissive: 0xd49c36,
        emissiveIntensity: 0.68,
        metalness: 0.70,
        roughness: 0.22,
      });
      const robe = new THREE.Mesh(new THREE.ConeGeometry(0.118, 0.30, 16), robeMat);
      robe.position.y = 0.15;
      const sash = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.011, 8, 16), wingMat);
      sash.rotation.x = Math.PI / 2;
      sash.position.y = 0.21;
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.008, 6, 14), wingMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 0.28;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 12), robeMat);
      head.position.y = 0.332;
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.0095, 8, 18), wingMat);
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 0.41;
      holder.add(robe, sash, collar, head, halo);

      // Sculpted layered feathered wings (3 fanned plumes per side instead of flat rectangles)
      const plumeGeom = new THREE.SphereGeometry(0.052, 10, 8);
      for (const side of [-1, 1]) {
        const wingPivot = new THREE.Group();
        wingPivot.position.set(side * 0.045, 0.25, -0.045);
        wingPivot.rotation.set(0.08, side * -0.34, 0);
        const plumes: Array<{ x: number; y: number; sx: number; sy: number; rz: number }> = [
          { x: side * 0.068, y: 0.042, sx: 1.55, sy: 0.50, rz: side * 0.42 },
          { x: side * 0.072, y: 0.004, sx: 1.42, sy: 0.46, rz: side * 0.14 },
          { x: side * 0.052, y: -0.034, sx: 1.15, sy: 0.42, rz: side * -0.18 },
        ];
        for (const p of plumes) {
          const feather = new THREE.Mesh(plumeGeom, wingMat);
          feather.position.set(p.x, p.y, 0);
          feather.scale.set(p.sx, p.sy, 0.18);
          feather.rotation.z = p.rz;
          wingPivot.add(feather);
        }
        holder.add(wingPivot);
      }
    }

    topperGroup.add(holder);
  };

  const buildOrnamentMesh = (orn: TreeOrnament): THREE.Object3D => {
    const holder = new THREE.Group();
    const color = new THREE.Color(orn.color);
    const kind: OrnamentKind = orn.kind;

    // Delicate antique-brass hanging hook loop on top of every ornament
    const hookLoop = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.0035, 6, 10), brassMat);
    hookLoop.position.y = 0.095;
    holder.add(hookLoop);

    if (kind === 'bauble') {
      const mat = new THREE.MeshStandardMaterial({
        color,
        map: getBaubleFiligreeTexture(),
        emissive: color.clone().multiplyScalar(0.16),
        roughness: 0.15,
        metalness: 0.48,
      });
      const ball = new THREE.Mesh(
        new THREE.SphereGeometry(0.075, isMini ? 10 : 18, isMini ? 8 : 14),
        mat,
      );
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.026, 0.024, 10), brassMat);
      cap.position.y = 0.075;
      const crownCollar = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.005, 6, 10), brassMat);
      crownCollar.rotation.x = Math.PI / 2;
      crownCollar.position.y = 0.066;
      holder.add(ball, cap, crownCollar);
    } else if (kind === 'star') {
      const geom = new THREE.ExtrudeGeometry(createStarShape(0.088, 0.04, 5), {
        depth: 0.024,
        bevelEnabled: true,
        bevelThickness: 0.009,
        bevelSize: 0.008,
        bevelSegments: 1,
      });
      geom.center();
      const mat = new THREE.MeshStandardMaterial({
        color,
        emissive: color.clone().multiplyScalar(0.35),
        metalness: 0.72,
        roughness: 0.22,
      });
      holder.add(new THREE.Mesh(geom, mat));
    } else if (kind === 'candy') {
      const hookCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.095, 0),
        new THREE.Vector3(0, 0.042, 0),
        new THREE.Vector3(0.024, 0.084, 0),
        new THREE.Vector3(0.056, 0.070, 0),
        new THREE.Vector3(0.062, 0.034, 0),
      ]);
      const caneGeom = new THREE.TubeGeometry(hookCurve, 18, 0.019, 8, false);
      const caneMat = new THREE.MeshStandardMaterial({
        map: getCandyStripeTexture(),
        color: 0xffffff,
        roughness: 0.22,
      });
      const cane = new THREE.Mesh(caneGeom, caneMat);
      cane.rotation.z = -0.22;
      // Rounded end caps & small satin tie bow
      const endBot = new THREE.Mesh(new THREE.SphereGeometry(0.019, 8, 8), caneMat);
      endBot.position.set(-0.021, -0.092, 0);
      const ribbonMat = new THREE.MeshStandardMaterial({ color: 0xa81f2a, roughness: 0.55 });
      const tieKnot = new THREE.Mesh(new THREE.SphereGeometry(0.016, 7, 7), ribbonMat);
      tieKnot.position.set(0.008, 0.002, 0.016);
      holder.add(cane, endBot, tieKnot);
    } else if (kind === 'bell') {
      const pts = [
        new THREE.Vector2(0.015, 0.072),
        new THREE.Vector2(0.036, 0.050),
        new THREE.Vector2(0.048, 0.0),
        new THREE.Vector2(0.076, -0.056),
        new THREE.Vector2(0.082, -0.064),
        new THREE.Vector2(0.070, -0.066),
      ];
      const bellMat = new THREE.MeshStandardMaterial({
        color,
        metalness: 0.82,
        roughness: 0.18,
      });
      const bell = new THREE.Mesh(new THREE.LatheGeometry(pts, 16), bellMat);
      const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.019, 8, 8), brassMat);
      clapper.position.y = -0.064;
      const ribbonMat = new THREE.MeshStandardMaterial({ color: 0xa81f2a, roughness: 0.65 });
      const bowL = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.008, 6, 10), ribbonMat);
      bowL.position.set(-0.022, 0.072, 0.01);
      const bowR = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.008, 6, 10), ribbonMat);
      bowR.position.set(0.022, 0.072, 0.01);
      holder.add(bell, clapper, bowL, bowR);
    } else if (kind === 'lantern') {
      // Detailed miniature 4-post antique brass hurricane lantern ornament
      const frameMat = new THREE.MeshStandardMaterial({
        color: color.clone().lerp(new THREE.Color(0xd9ad52), 0.55),
        metalness: 0.8,
        roughness: 0.26,
      });
      const glassMat = new THREE.MeshStandardMaterial({
        color: 0xffebb2,
        emissive: 0xffad38,
        emissiveIntensity: 1.85,
        roughness: 0.14,
      });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.050, 0.022, 10), frameMat);
      base.position.y = -0.062;
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.030, 0.086, 10), glassMat);
      core.position.y = -0.008;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.056, 0.046, 10), frameMat);
      roof.position.y = 0.054;
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 8), frameMat);
      finial.position.y = 0.080;
      holder.add(base, core, roof, finial);
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + Math.PI / 4;
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.092, 5), frameMat);
        post.position.set(Math.cos(a) * 0.039, -0.008, Math.sin(a) * 0.039);
        holder.add(post);
      }
    } else if (kind === 'gingerbread') {
      // Sculpted rounded spiced gingerbread biscuit figure with royal icing & red gumdrops
      const cookieMat = new THREE.MeshStandardMaterial({
        color: 0xa4602e,
        roughness: 0.82,
      });
      const icingMat = new THREE.MeshStandardMaterial({
        color: 0xfbf6ec,
        roughness: 0.45,
      });
      const gumdropMat = new THREE.MeshStandardMaterial({
        color: 0xc82430,
        roughness: 0.35,
      });
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.034, 12, 10), cookieMat);
      head.scale.set(1.0, 1.0, 0.44);
      head.position.y = 0.048;
      const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.031, 0.036, 6, 10), cookieMat);
      torso.scale.set(1.02, 1.0, 0.46);
      torso.position.y = -0.012;
      const arms = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.092, 5, 8), cookieMat);
      arms.rotation.z = Math.PI / 2;
      arms.scale.set(1.0, 1.0, 0.52);
      arms.position.y = 0.008;
      const legL = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.038, 5, 8), cookieMat);
      legL.scale.set(1.0, 1.0, 0.52);
      legL.position.set(-0.021, -0.062, 0);
      legL.rotation.z = 0.20;
      const legR = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.038, 5, 8), cookieMat);
      legR.scale.set(1.0, 1.0, 0.52);
      legR.position.set(0.021, -0.062, 0);
      legR.rotation.z = -0.20;
      const dot1 = new THREE.Mesh(new THREE.SphereGeometry(0.009, 7, 7), gumdropMat);
      dot1.position.set(0, 0.002, 0.016);
      const dot2 = new THREE.Mesh(new THREE.SphereGeometry(0.009, 7, 7), gumdropMat);
      dot2.position.set(0, -0.024, 0.016);
      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.0055, 6, 6), icingMat);
      eyeL.position.set(-0.011, 0.054, 0.015);
      const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.0055, 6, 6), icingMat);
      eyeR.position.set(0.011, 0.054, 0.015);
      const cuffL = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0035, 5, 10), icingMat);
      cuffL.rotation.y = Math.PI / 2;
      cuffL.position.set(-0.044, 0.008, 0);
      const cuffR = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0035, 5, 10), icingMat);
      cuffR.rotation.y = Math.PI / 2;
      cuffR.position.set(0.044, 0.008, 0);
      holder.add(head, torso, arms, legL, legR, dot1, dot2, eyeL, eyeR, cuffL, cuffR);
    } else if (kind === 'bow') {
      // Plush tied velvet holiday bow with sculpted pinched loops and angled ribbon tails
      const bowMat = new THREE.MeshStandardMaterial({
        color,
        roughness: 0.68,
        metalness: 0.08,
      });
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), bowMat);
      knot.scale.set(1.0, 0.9, 0.8);
      const loopL = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.013, 8, 16), bowMat);
      loopL.position.set(-0.040, 0.012, 0);
      loopL.rotation.z = 0.16;
      loopL.scale.set(1.22, 0.82, 0.56);
      const loopR = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.013, 8, 16), bowMat);
      loopR.position.set(0.040, 0.012, 0);
      loopR.rotation.z = -0.16;
      loopR.scale.set(1.22, 0.82, 0.56);
      const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.084, 0.007), bowMat);
      tailL.position.set(-0.024, -0.048, -0.004);
      tailL.rotation.z = -0.26;
      const tailR = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.084, 0.007), bowMat);
      tailR.position.set(0.024, -0.048, -0.004);
      tailR.rotation.z = 0.26;
      holder.add(knot, loopL, loopR, tailL, tailR);
    } else if (kind === 'icicle') {
      // Faceted crystalline glass icicle pendant with silver cap
      const iceMat = new THREE.MeshStandardMaterial({
        color: color.clone().lerp(new THREE.Color(0xdcf4ff), 0.62),
        emissive: 0x3a6a8c,
        emissiveIntensity: 0.35,
        roughness: 0.1,
        metalness: 0.35,
        transparent: true,
        opacity: 0.88,
      });
      const pts = [
        new THREE.Vector2(0.018, 0.08),
        new THREE.Vector2(0.030, 0.04),
        new THREE.Vector2(0.019, -0.01),
        new THREE.Vector2(0.012, -0.07),
        new THREE.Vector2(0.002, -0.145),
      ];
      const icicle = new THREE.Mesh(new THREE.LatheGeometry(pts, 7), iceMat);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.020, 0.018, 8), brassMat);
      cap.position.y = 0.082;
      holder.add(icicle, cap);
    } else {
      // Multi-tiered botanical conifer pinecone with layered woody scales
      const coneMat = new THREE.MeshStandardMaterial({
        color: color.clone().lerp(new THREE.Color(0x6e4326), 0.62),
        roughness: 0.84,
        metalness: 0.08,
      });
      const tipMat = new THREE.MeshStandardMaterial({
        color: 0xd9cdb8,
        roughness: 0.9,
      });
      const scaleTiers: Array<{ y: number; r: number; h: number }> = [
        { y: 0.048, r: 0.040, h: 0.045 },
        { y: 0.015, r: 0.056, h: 0.052 },
        { y: -0.022, r: 0.052, h: 0.050 },
        { y: -0.058, r: 0.034, h: 0.042 },
      ];
      for (let t = 0; t < scaleTiers.length; t++) {
        const tier = scaleTiers[t];
        const seg = new THREE.Mesh(new THREE.ConeGeometry(tier.r, tier.h, 8), coneMat);
        seg.position.y = tier.y;
        seg.rotation.x = Math.PI;
        seg.rotation.y = t * 0.4;
        holder.add(seg);
      }
      const frostRing = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.006, 5, 8), tipMat);
      frostRing.rotation.x = Math.PI / 2;
      frostRing.position.y = 0.005;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.021, 0.02, 8), brassMat);
      cap.position.y = 0.078;
      holder.add(frostRing, cap);
    }

    // Individual click-to-remove hit proxy sphere tagged with this ornament's ID
    if (!isMini) {
      const hitSphere = new THREE.Mesh(new THREE.SphereGeometry(0.115, 8, 8), ornamentHitMat);
      hitSphere.userData.ornamentId = orn.id;
      hitSphere.name = `OrnamentHit_${orn.id}`;
      holder.add(hitSphere);
      ornamentHitMeshes.push(hitSphere);
    }

    const s = orn.scale * (isMini ? 1.16 : 1.0);
    holder.scale.setScalar(s);
    return holder;
  };

  const rebuildOrnaments = (ornaments: readonly TreeOrnament[], stage: TreeStage) => {
    disposeGroupChildren(ornamentsGroup, sharedResources);
    ornamentHitMeshes.length = 0;
    if (stage === 0) return;

    for (const orn of ornaments) {
      const pos = computeOrnamentLocalPosition(orn, stage);
      const mesh = buildOrnamentMesh(orn);
      mesh.position.set(pos.x, pos.y, pos.z);
      mesh.rotation.y = Math.atan2(pos.outX, pos.outZ);
      ornamentsGroup.add(mesh);
    }
  };

  const rebuildGifts = (showGifts: boolean) => {
    disposeGroupChildren(giftsGroup, sharedResources);
    if (!showGifts) return;

    // Seated cleanly around r = 0.56..0.72 outside the tree basket & well below foliageBottomY (>= 0.38)
    const specs = [
      { pos: [-0.58, 0, 0.44], size: [0.30, 0.21, 0.26], rotY: 0.34, box: 0xa4222f, ribbon: 0xe6be5a },
      { pos: [0.54, 0, 0.48], size: [0.25, 0.18, 0.23], rotY: -0.44, box: 0x245a40, ribbon: 0xf4e8d1 },
      { pos: [0.64, 0, -0.18], size: [0.28, 0.22, 0.24], rotY: 0.22, box: 0x2b4b78, ribbon: 0xe6edf6 },
      { pos: [-0.62, 0, -0.26], size: [0.24, 0.17, 0.24], rotY: -0.28, box: 0xc69658, ribbon: 0x8f222c },
    ];

    for (const g of specs) {
      const boxGroup = new THREE.Group();
      const [w, h, d] = g.size;
      const wrapMat = new THREE.MeshStandardMaterial({ color: g.box, roughness: 0.58 });
      const lidMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(g.box).multiplyScalar(1.08),
        roughness: 0.54,
      });
      const ribMat = new THREE.MeshStandardMaterial({ color: g.ribbon, roughness: 0.28, metalness: 0.38 });

      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wrapMat);
      body.position.y = h * 0.5;
      // Slightly overhanging separate gift box lid for authentic craftsmanship
      const lidH = 0.042;
      const lid = new THREE.Mesh(new THREE.BoxGeometry(w + 0.022, lidH, d + 0.022), lidMat);
      lid.position.y = h - lidH * 0.35;
      const bandA = new THREE.Mesh(new THREE.BoxGeometry(w + 0.028, h + 0.016, 0.042), ribMat);
      bandA.position.y = h * 0.5 + 0.004;
      const bandB = new THREE.Mesh(new THREE.BoxGeometry(0.042, h + 0.016, d + 0.028), ribMat);
      bandB.position.y = h * 0.5 + 0.004;

      // 4-loop satin bow perched cleanly on top of the lid
      const bowY = h + 0.026;
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), ribMat);
      knot.position.y = bowY;
      boxGroup.add(body, lid, bandA, bandB, knot);
      for (let bi = 0; bi < 4; bi++) {
        const ba = (bi * Math.PI) / 2 + Math.PI / 4;
        const loop = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.01, 6, 12), ribMat);
        loop.position.set(Math.cos(ba) * 0.034, bowY + 0.01, Math.sin(ba) * 0.034);
        loop.rotation.set(0.45, -ba, 0.25);
        boxGroup.add(loop);
      }

      // Delicate ribbon streamers & miniature cream gift tag perched cleanly on the box lid
      if (!isMini) {
        for (const side of [-1, 1]) {
          const tail = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.006, 0.068), ribMat);
          tail.position.set(side * 0.032, h + 0.013, 0.045);
          tail.rotation.y = side * 0.42;
          boxGroup.add(tail);
        }
        const tagMat = new THREE.MeshStandardMaterial({ color: 0xf7efe0, roughness: 0.78 });
        const tag = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.005, 0.034), tagMat);
        tag.position.set(-w * 0.24, h + 0.012, d * 0.22);
        tag.rotation.y = 0.36;
        boxGroup.add(tag);
      }

      boxGroup.position.set(g.pos[0], 0.004, g.pos[2]);
      boxGroup.rotation.y = g.rotY;
      giftsGroup.add(boxGroup);
    }
  };

  return {
    group,
    hitProxy,
    getOrnamentHitMeshes() {
      return ornamentHitMeshes;
    },
    syncState(state: TreeState) {
      const stageChanged = state.stage !== currentStage;
      if (stageChanged) {
        currentStage = state.stage;
        currentSnowDust = state.snowDusting;
        rebuildBody(state.stage, state.snowDusting);
      } else if (state.snowDusting !== currentSnowDust) {
        currentSnowDust = state.snowDusting;
        const activeMats = state.snowDusting ? frostedPineMats : pineMats;
        for (const entry of boughMeshes) {
          entry.mesh.material = entry.isLeader
            ? state.snowDusting
              ? frostedLeaderMat
              : leaderMat
            : activeMats[entry.variant];
        }
      }
      if (stageChanged || state.skirt !== currentSkirt) {
        currentSkirt = state.skirt;
        rebuildBase(state.skirt, state.stage);
      }
      if (stageChanged || state.beads !== currentBeads) {
        currentBeads = state.beads;
        rebuildBeads(state.beads, state.stage);
      }
      if (stageChanged || state.garland !== currentGarland) {
        currentGarland = state.garland;
        rebuildGarland(state.garland, state.stage);
      }
      if (stageChanged || state.topper !== currentTopper) {
        currentTopper = state.topper;
        rebuildTopper(state.topper, state.stage);
      }
      if (state.gifts !== currentGifts) {
        currentGifts = state.gifts;
        rebuildGifts(state.gifts);
      }

      const sig = `${state.stage}|${state.ornaments
        .map(
          (o) =>
            `${o.id}:${o.kind}:${o.color}:${o.heightNorm.toFixed(3)}:${o.angleRad.toFixed(3)}:${o.scale.toFixed(2)}`,
        )
        .join(',')}`;
      if (sig !== currentOrnamentSignature) {
        currentOrnamentSignature = sig;
        rebuildOrnaments(state.ornaments, state.stage);
      }

      const lanternOrnaments = state.ornaments.filter((o) => o.kind === 'lantern').length;
      activeLightLevel =
        state.stage === 0
          ? 0
          : (state.garland !== 'none' && state.garland !== 'tinsel' ? 0.78 : 0.16) +
            (state.topper !== 'none' ? 0.28 : 0) +
            Math.min(0.32, lanternOrnaments * 0.08);
    },
    update(elapsedSec: number) {
      for (const b of twinklingBulbs) {
        const wave = 0.62 + 0.48 * Math.sin(elapsedSec * 2.4 + b.phase);
        b.mat.emissiveIntensity = b.baseEmissive * wave;
      }
      for (const f of flickeringFlames) {
        const flick = 0.86 + 0.24 * Math.sin(elapsedSec * 7.5 + f.phase);
        f.mesh.scale.set(1, flick, 1);
      }
      if (topperSpinner) {
        topperSpinner.rotation.y = Math.sin(elapsedSec * 0.85) * 0.24;
      }
    },
    getLightIntensity() {
      return activeLightLevel;
    },
    dispose() {
      disposeGroupChildren(baseGroup, sharedResources);
      disposeGroupChildren(bodyGroup, sharedResources);
      disposeGroupChildren(snowCapsGroup, sharedResources);
      disposeGroupChildren(beadsGroup, sharedResources);
      disposeGroupChildren(garlandGroup, sharedResources);
      disposeGroupChildren(ornamentsGroup, sharedResources);
      disposeGroupChildren(topperGroup, sharedResources);
      disposeGroupChildren(giftsGroup, sharedResources);
      hitProxy.geometry.dispose();
      sharedResources.forEach((r) => r.dispose());
    },
  };
}

// ---------------------------------------------------------------------------
// 2. Realistic Hand-Packed Customizable Snowman Rig
// ---------------------------------------------------------------------------

export interface SnowmanRig {
  group: THREE.Group;
  hitProxy: THREE.Mesh;
  syncState(state: SnowmanState): void;
  triggerCheer(): void;
  update(elapsedSec: number, dt: number): void;
  dispose(): void;
}

export function createSnowmanRig(options?: {
  miniature?: boolean;
  enableBump?: boolean;
}): SnowmanRig {
  const isMini = Boolean(options?.miniature);
  const useBump = !isMini && options?.enableBump !== false;
  const group = new THREE.Group();
  group.name = isMini ? 'MiniatureSnowman' : 'SanctuarySnowman';

  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  const hitProxyMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    colorWrite: false,
  });
  const hitProxy = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.54, 1.72, 14), hitProxyMat);
  hitProxy.position.y = 0.85;
  hitProxy.name = 'SnowmanHitProxy';
  group.add(hitProxy);

  const snowMat = new THREE.MeshStandardMaterial({
    color: 0xf9fbff,
    vertexColors: true,
    roughness: 0.90,
    metalness: 0.01,
    envMapIntensity: isMini ? 0.46 : 0.75,
    ...(useBump ? { bumpMap: getSnowSurfaceTexture(), bumpScale: 0.022 } : {}),
  });
  const twigMat = new THREE.MeshStandardMaterial({
    map: getPineBarkTexture(),
    color: 0xa68970,
    roughness: 0.94,
  });
  const coalMat = new THREE.MeshStandardMaterial({ color: 0x1b1a20, roughness: 0.72 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd9b056, metalness: 0.84, roughness: 0.26 });
  const hollyLeafMat = new THREE.MeshStandardMaterial({ color: 0x1e5c35, roughness: 0.56 });
  const hollyBerryMat = new THREE.MeshStandardMaterial({ color: 0xc2202a, roughness: 0.28, metalness: 0.08 });
  const threadMat = new THREE.MeshStandardMaterial({ color: 0xeae1cf, roughness: 0.86 });

  const sharedResources = new Set<THREE.BufferGeometry | THREE.Material>([
    snowMat,
    twigMat,
    coalMat,
    brassMat,
    hollyLeafMat,
    hollyBerryMat,
    threadMat,
    hitProxyMat,
  ]);

  let lastSig = '';
  let cheerTimer = 0;
  let lanternSwingPivot: THREE.Object3D | null = null;

  const buildFluffyPomPom = (radius: number, mat: THREE.Material): THREE.Group => {
    const pomGroup = new THREE.Group();
    const core = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.84, 10, 8), mat);
    pomGroup.add(core);
    const tuftGeom = new THREE.SphereGeometry(radius * 0.48, 8, 6);
    const tuftDirs: Array<[number, number, number]> = [
      [1, 0.35, 0.2],
      [-1, 0.3, 0.25],
      [0.2, 0.95, 0.15],
      [0.35, -0.45, 0.8],
      [-0.45, -0.35, 0.75],
      [0.5, 0.25, -0.82],
      [-0.48, 0.28, -0.80],
    ];
    for (const [dx, dy, dz] of tuftDirs) {
      const len = Math.hypot(dx, dy, dz) || 1;
      const tuft = new THREE.Mesh(tuftGeom, mat);
      tuft.position.set(
        (dx / len) * radius * 0.56,
        (dy / len) * radius * 0.56,
        (dz / len) * radius * 0.56,
      );
      pomGroup.add(tuft);
    }
    return pomGroup;
  };

  const addHollySprig = (
    parent: THREE.Object3D,
    pos: [number, number, number],
    scale = 1,
    rot: [number, number, number] = [0, 0, 0],
  ) => {
    const sprig = new THREE.Group();
    sprig.position.set(pos[0], pos[1], pos[2]);
    sprig.rotation.set(rot[0], rot[1], rot[2]);
    sprig.scale.setScalar(scale);
    // 3 fanned scalloped holly leaves for an authentic botanical cluster
    const leafSpecs: Array<{ x: number; y: number; rz: number; sx: number }> = [
      { x: -0.040, y: 0.008, rz: -0.38, sx: 1.28 },
      { x: 0.040, y: 0.008, rz: 0.38, sx: 1.28 },
      { x: 0, y: -0.032, rz: Math.PI * 0.5, sx: 1.05 },
    ];
    for (const ls of leafSpecs) {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 6), hollyLeafMat);
      leaf.scale.set(ls.sx, 0.52, 0.20);
      leaf.rotation.z = ls.rz;
      leaf.position.set(ls.x, ls.y, 0);
      sprig.add(leaf);
    }
    const berryPositions: Array<[number, number, number]> = [
      [0, 0.013, 0.016],
      [-0.015, -0.007, 0.015],
      [0.015, -0.007, 0.015],
    ];
    for (const bp of berryPositions) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.0135, 8, 8), hollyBerryMat);
      b.position.set(bp[0], bp[1], bp[2]);
      sprig.add(b);
    }
    parent.add(sprig);
  };

  const buildContouredScarfTail = (
    scarfMat: THREE.Material,
    stripeMat: THREE.Material,
    xOffset = 0,
  ): THREE.Group => {
    const tailGroup = new THREE.Group();
    // Smooth curve draping cleanly OUTSIDE midBall (center y=0.94, r=0.33) with zero clipping and zero segment seams
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.118 + xOffset, 1.158, 0.244),
      new THREE.Vector3(0.142 + xOffset, 1.072, 0.324),
      new THREE.Vector3(0.158 + xOffset, 0.980, 0.362),
      new THREE.Vector3(0.165 + xOffset, 0.884, 0.368),
      new THREE.Vector3(0.169 + xOffset, 0.788, 0.350),
      new THREE.Vector3(0.174 + xOffset, 0.706, 0.328),
    ]);

    const buildRibbonStrip = (
      uStart: number,
      uEnd: number,
      steps: number,
      halfThickness: number,
      widthBoost: number,
    ): THREE.BufferGeometry => {
      const positions: number[] = [];
      const uvs: number[] = [];
      const indices: number[] = [];
      const yawCos = Math.cos(0.32);
      const yawSin = Math.sin(0.32);
      const sideDir = new THREE.Vector3(yawCos, 0, -yawSin);

      for (let i = 0; i <= steps; i++) {
        const frac = i / steps;
        const u = THREE.MathUtils.lerp(uStart, uEnd, frac);
        const pt = curve.getPointAt(u);
        const tan = curve.getTangentAt(u).normalize();
        const normal = new THREE.Vector3().crossVectors(sideDir, tan).normalize();
        if (normal.z < 0) normal.negate();
        const halfW = THREE.MathUtils.lerp(0.054, 0.066, u) + widthBoost;

        // 4-vertex closed cross-section per ring (front-left, front-right, back-right, back-left)
        const fl = pt.clone().addScaledVector(sideDir, -halfW).addScaledVector(normal, halfThickness);
        const fr = pt.clone().addScaledVector(sideDir, halfW).addScaledVector(normal, halfThickness);
        const br = pt.clone().addScaledVector(sideDir, halfW).addScaledVector(normal, -halfThickness);
        const bl = pt.clone().addScaledVector(sideDir, -halfW).addScaledVector(normal, -halfThickness);
        positions.push(
          fl.x, fl.y, fl.z,
          fr.x, fr.y, fr.z,
          br.x, br.y, br.z,
          bl.x, bl.y, bl.z,
        );
        uvs.push(0, u, 1, u, 1, u, 0, u);
      }

      for (let i = 0; i < steps; i++) {
        const a = i * 4;
        const b = (i + 1) * 4;
        for (let f = 0; f < 4; f++) {
          const fn = (f + 1) % 4;
          indices.push(a + f, b + f, b + fn, a + f, b + fn, a + fn);
        }
      }
      // Close bottom hem cap
      const last = steps * 4;
      indices.push(last, last + 2, last + 1, last, last + 3, last + 2);

      const geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geom.setIndex(indices);
      geom.computeVertexNormals();
      return geom;
    };

    const mainRibbon = new THREE.Mesh(buildRibbonStrip(0, 1, 14, 0.015, 0), scarfMat);
    const stripeRibbon = new THREE.Mesh(buildRibbonStrip(0.68, 0.84, 4, 0.0175, 0.002), stripeMat);
    tailGroup.add(mainRibbon, stripeRibbon);

    const end = curve.getPointAt(1);
    for (let f = -2; f <= 2; f++) {
      const fx = end.x + f * 0.023 * Math.cos(0.32);
      const fz = end.z - f * 0.023 * Math.sin(0.32);
      const tassel = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.005, 0.064, 6), stripeMat);
      tassel.position.set(fx, end.y - 0.036, fz - 0.005);
      tassel.rotation.set(0.18, 0, f * 0.04);
      tailGroup.add(tassel);
    }
    return tailGroup;
  };

  const rebuild = (state: SnowmanState) => {
    disposeGroupChildren(bodyPivot, sharedResources);
    lanternSwingPivot = null;
    hitProxy.visible = state.stage > 0;
    if (state.stage === 0) return;

    const segs = isMini ? 14 : 26;

    // Packed snow base apron where the lower snowball settles naturally into the clearing snow
    const snowCollar = new THREE.Mesh(createOrganicSnowballGeometry(0.52, segs, 0.4), snowMat);
    snowCollar.scale.set(1.06, 0.22, 1.06);
    snowCollar.position.y = 0.04;
    bodyPivot.add(snowCollar);

    // Tier 1: Hand-packed organic lower snowball
    const bottomBall = new THREE.Mesh(createOrganicSnowballGeometry(0.45, segs, 1.1), snowMat);
    bottomBall.position.y = 0.37;
    bottomBall.castShadow = !isMini;
    bottomBall.receiveShadow = !isMini;
    bodyPivot.add(bottomBall);

    if (state.stage < 2) return;

    // Soft packed-snow join cushion settling the torso snowball organically into the base
    const waistSeam = new THREE.Mesh(createOrganicSnowballGeometry(0.265, segs, 2.4), snowMat);
    waistSeam.scale.set(1.02, 0.36, 1.02);
    waistSeam.position.y = 0.71;
    bodyPivot.add(waistSeam);

    // Tier 2: Hand-packed torso snowball
    const midBall = new THREE.Mesh(createOrganicSnowballGeometry(0.33, segs, 3.7), snowMat);
    midBall.position.y = 0.94;
    midBall.castShadow = !isMini;
    midBall.receiveShadow = !isMini;
    bodyPivot.add(midBall);

    // Sculpted rimmed vintage coat buttons with crossed linen thread stitches
    const btnMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(state.buttonColor),
      roughness: 0.34,
      metalness: 0.24,
    });
    const buttonAngles = [-0.34, -0.06, 0.22];
    const stitchGeom = new THREE.BoxGeometry(0.022, 0.0045, 0.0045);
    for (const angleY of buttonAngles) {
      const btnGroup = new THREE.Group();
      btnGroup.position.set(0, 0.94 + Math.sin(angleY) * 0.305, Math.cos(angleY) * 0.332);
      btnGroup.rotation.x = -angleY * 0.72;
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.033, 0.018, 14), btnMat);
      disc.rotation.x = Math.PI / 2;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.027, 0.0055, 6, 14), btnMat);
      rim.position.z = 0.008;
      btnGroup.add(disc, rim);
      if (!isMini) {
        const s1 = new THREE.Mesh(stitchGeom, threadMat);
        s1.position.z = 0.011;
        s1.rotation.z = Math.PI / 4;
        const s2 = new THREE.Mesh(stitchGeom, threadMat);
        s2.position.z = 0.011;
        s2.rotation.z = -Math.PI / 4;
        btnGroup.add(s1, s2);
      }
      bodyPivot.add(btnGroup);
    }

    // Optional torso accessories (holly brooch / pillowed velvet bow tie)
    if (state.accessory === 'holly') {
      addHollySprig(bodyPivot, [-0.145, 1.035, 0.298], 1.12, [-0.16, -0.46, 0.08]);
    } else if (state.accessory === 'bowtie') {
      const tieMat = new THREE.MeshStandardMaterial({ color: 0x6f1220, roughness: 0.62 });
      const tieGroup = new THREE.Group();
      // Sit clearly in front of the scarf collar when a scarf is worn
      const bowZ = state.scarf !== 'none' ? 0.308 : 0.272;
      const bowY = state.scarf !== 'none' ? 1.150 : 1.135;
      tieGroup.position.set(0, bowY, bowZ);
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), tieMat);
      knot.scale.set(0.95, 1.12, 0.88);
      const clasp = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), brassMat);
      clasp.position.z = 0.021;
      tieGroup.add(knot, clasp);
      for (const side of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.SphereGeometry(0.046, 12, 10), tieMat);
        wing.scale.set(1.20, 0.76, 0.42);
        wing.position.set(side * 0.050, 0, -0.004);
        wing.rotation.y = side * -0.18;
        wing.rotation.z = side * 0.10;
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.064, 0.012), tieMat);
        tail.position.set(side * 0.022, -0.042, -0.006);
        tail.rotation.z = side * 0.24;
        tieGroup.add(wing, tail);
      }
      bodyPivot.add(tieGroup);
    }

    // Realistic curved gnarled birch-branch arms (end tip sits cleanly at (side * 0.73, 0.96, 0.11))
    const buildGnarledArm = (side: -1 | 1, withMitten: boolean) => {
      const armGroup = new THREE.Group();
      armGroup.position.set(side * 0.28, 1.0, 0.02);

      // Packed-snow shoulder socket rim + woody bark knot where the birch branch presses into the torso
      const snowSocket = new THREE.Mesh(createOrganicSnowballGeometry(0.056, 10, 4.1 + side), snowMat);
      snowSocket.scale.set(0.55, 1.0, 1.0);
      snowSocket.position.set(side * 0.018, 0, 0);
      const barkKnot = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6), twigMat);
      barkKnot.scale.set(1.25, 0.95, 0.95);
      barkKnot.position.set(side * 0.036, -0.005, 0.005);
      armGroup.add(snowSocket, barkKnot);

      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(side * 0.16, -0.03, 0.03),
        new THREE.Vector3(side * 0.34, -0.075, 0.065),
        new THREE.Vector3(side * 0.45, -0.04, 0.09),
      ]);
      const branch = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.017, 7, false), twigMat);
      armGroup.add(branch);

      // Delicate mid-forearm birch offshoot twig for hand-picked woodland authenticity
      if (!isMini) {
        const spur = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0085, 0.078, 6), twigMat);
        spur.position.set(side * 0.24, -0.016, 0.052);
        spur.rotation.set(0.18, 0, side * -0.68);
        armGroup.add(spur);
      }

      if (withMitten) {
        const scarfPalette =
          state.scarf !== 'none'
            ? SCARF_HEX_MAP[state.scarf]
            : { primary: state.hatColor, stripe: '#f2e8d4' };
        const mitMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(scarfPalette.primary),
          roughness: 0.88,
          ...(useBump ? { bumpMap: getKnitFabricTexture(), bumpScale: 0.012 } : {}),
        });
        const cuffMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(scarfPalette.stripe),
          roughness: 0.9,
        });
        const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.049, 0.062, 12), cuffMat);
        cuff.rotation.z = Math.PI / 2;
        cuff.position.set(side * 0.39, -0.056, 0.076);
        const cuffRim = new THREE.Mesh(new THREE.TorusGeometry(0.047, 0.012, 8, 14), cuffMat);
        cuffRim.rotation.y = Math.PI / 2;
        cuffRim.position.set(side * 0.362, -0.062, 0.071);
        const palm = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 10), mitMat);
        palm.scale.set(1.24, 0.94, 0.80);
        palm.position.set(side * 0.468, -0.04, 0.09);
        const thumb = new THREE.Mesh(new THREE.SphereGeometry(0.033, 8, 8), mitMat);
        thumb.position.set(side * 0.436, 0.016, 0.108);
        armGroup.add(cuff, cuffRim, palm, thumb);
      } else if (side === -1 && state.accessory === 'cocoa') {
        // Short curled gripping twigs tucked cleanly around the cocoa mug handle (never poking over the cup rim)
        const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.011, 0.055, 6), twigMat);
        grip.position.set(-0.455, -0.062, 0.092);
        grip.rotation.set(0.1, 0, -0.22);
        armGroup.add(grip);
      } else {
        // Forked natural birch twig fingers
        const f1 = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.012, 0.135, 6), twigMat);
        f1.position.set(side * 0.49, 0.012, 0.105);
        f1.rotation.set(0.1, 0, side * -1.0);
        const f2 = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.011, 0.125, 6), twigMat);
        f2.position.set(side * 0.49, -0.068, 0.086);
        f2.rotation.set(-0.1, 0, side * -2.1);
        armGroup.add(f1, f2);
      }

      bodyPivot.add(armGroup);
    };

    if (state.arms === 'mittens') {
      buildGnarledArm(-1, true);
      buildGnarledArm(1, true);
    } else if (state.arms === 'broom') {
      buildGnarledArm(-1, false);
      buildGnarledArm(1, false);
      // Pivot right at the snowman's right hand grip (0.73, 0.96, 0.11) so the handle passes straight through the fingers and rests flush on y=0
      const broomGroup = new THREE.Group();
      broomGroup.position.set(0.73, 0.96, 0.11);
      broomGroup.rotation.z = -0.075;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 1.56, 10), twigMat);
      pole.position.y = -0.18;
      const strawCoreMat = new THREE.MeshStandardMaterial({ color: 0xb68b42, roughness: 0.94 });
      const strawOuterMat = new THREE.MeshStandardMaterial({ color: 0xcfa458, roughness: 0.92 });
      const brushCore = new THREE.Mesh(new THREE.ConeGeometry(0.145, 0.36, 16), strawCoreMat);
      brushCore.position.y = -0.78;
      const brushOuter = new THREE.Mesh(new THREE.ConeGeometry(0.165, 0.30, 14, 1, true), strawOuterMat);
      brushOuter.position.y = -0.81;
      const twineMat = new THREE.MeshStandardMaterial({ color: 0x5c3e24, roughness: 0.92 });
      const twine1 = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.013, 6, 14), twineMat);
      twine1.rotation.x = Math.PI / 2;
      twine1.position.y = -0.63;
      const twine2 = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.011, 6, 14), twineMat);
      twine2.rotation.x = Math.PI / 2;
      twine2.position.y = -0.675;
      broomGroup.add(pole, brushCore, brushOuter, twine1, twine2);
      bodyPivot.add(broomGroup);
    } else if (state.arms === 'lantern') {
      buildGnarledArm(-1, false);
      buildGnarledArm(1, false);
      // Warm glowing antique brass storm lantern suspended cleanly from the right twig hand (0.73, 0.96, 0.11)
      const pivot = new THREE.Group();
      pivot.position.set(0.73, 0.96, 0.11);
      const hookRing = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.006, 6, 12), brassMat);
      hookRing.position.y = -0.012;
      const handle = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.006, 6, 14, Math.PI), brassMat);
      handle.position.y = -0.048;
      const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.032, 0.036, 10), brassMat);
      chimney.position.y = -0.056;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.094, 0.068, 10), brassMat);
      roof.position.y = -0.095;
      const glassMat = new THREE.MeshStandardMaterial({
        color: 0xffebb2,
        emissive: 0xffa634,
        emissiveIntensity: 2.1,
        roughness: 0.14,
      });
      const lanternGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.052, 0.148, 10), glassMat);
      lanternGlass.position.y = -0.196;
      const bottomCap = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.084, 0.042, 10), brassMat);
      bottomCap.position.y = -0.285;
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + Math.PI / 4;
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.158, 6), brassMat);
        strut.position.set(Math.cos(a) * 0.066, -0.196, Math.sin(a) * 0.066);
        pivot.add(strut);
      }
      pivot.add(hookRing, handle, chimney, roof, lanternGlass, bottomCap);
      bodyPivot.add(pivot);
      lanternSwingPivot = pivot;
    } else {
      buildGnarledArm(-1, false);
      buildGnarledArm(1, false);
    }

    // Steaming ceramic mug of hot cocoa gripped cleanly by its inner handle on the left hand (-0.73, 0.96, 0.11)
    if (state.accessory === 'cocoa') {
      const mugGroup = new THREE.Group();
      mugGroup.position.set(-0.79, 0.955, 0.115);
      const mugMat = new THREE.MeshStandardMaterial({ color: 0xa62632, roughness: 0.30, metalness: 0.06 });
      const porcelainLipMat = new THREE.MeshStandardMaterial({ color: 0xf4ece0, roughness: 0.28 });
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.054, 0.118, 16), mugMat);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.061, 0.006, 8, 18), porcelainLipMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.058;
      // Handle on +X (inner) side so it hooks around the left branch/mitten cleanly without the branch stabbing the cup
      const mugHandle = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.009, 8, 14), mugMat);
      mugHandle.position.set(0.058, 0.002, 0);
      const cocoa = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.055, 0.01, 14),
        new THREE.MeshStandardMaterial({ color: 0x3b2114, roughness: 0.35 }),
      );
      cocoa.position.y = 0.049;
      const marshMat = new THREE.MeshStandardMaterial({ color: 0xfbf6ee, roughness: 0.86 });
      const marshOffsets: Array<[number, number, number, number]> = [
        [-0.018, 0.058, 0.012, 0.22],
        [0.018, 0.058, -0.010, -0.18],
        [-0.002, 0.059, -0.022, 0.14],
      ];
      for (const [mx, my, mz, rz] of marshOffsets) {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.017, 8), marshMat);
        m.position.set(mx, my, mz);
        m.rotation.z = rz;
        mugGroup.add(m);
      }
      // Subtle curling translucent steam wisps rising above the hot cocoa
      const steamMat = new THREE.MeshBasicMaterial({
        color: 0xf4f0e8,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      });
      for (let s = 0; s < 3; s++) {
        const wisp = new THREE.Mesh(new THREE.SphereGeometry(0.018 + s * 0.005, 8, 6), steamMat);
        wisp.scale.set(0.75, 1.35, 0.75);
        wisp.position.set((s - 1) * 0.016, 0.095 + s * 0.042, (s % 2 === 0 ? 1 : -1) * 0.008);
        mugGroup.add(wisp);
      }
      mugGroup.add(cup, rim, mugHandle, cocoa);
      bodyPivot.add(mugGroup);
    }

    if (state.stage < 3) return;

    // Tier 3: Hand-packed head snowball
    const headY = 1.40;
    const headBall = new THREE.Mesh(createOrganicSnowballGeometry(0.235, segs, 6.3), snowMat);
    headBall.position.y = headY;
    headBall.castShadow = !isMini;
    headBall.receiveShadow = !isMini;
    bodyPivot.add(headBall);

    // Richly draped knitted or plaid scarf with contoured outside-belly tail & fringed tassels
    if (state.scarf !== 'none') {
      const palette = SCARF_HEX_MAP[state.scarf];
      const scarfMat = new THREE.MeshStandardMaterial({
        color: palette.plaid ? 0xffffff : new THREE.Color(palette.primary),
        ...(palette.plaid ? { map: getPlaidScarfTexture() } : {}),
        roughness: 0.88,
        ...(useBump ? { bumpMap: getKnitFabricTexture(), bumpScale: 0.014 } : {}),
      });
      const stripeMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(palette.stripe),
        roughness: 0.88,
      });

      const neckWrap = new THREE.Mesh(new THREE.TorusGeometry(0.224, 0.052, 12, 26), scarfMat);
      neckWrap.rotation.x = Math.PI / 2;
      neckWrap.position.y = 1.202;
      // Second subtly tilted upper knit loop for plush double-wrapped winter warmth
      const upperFold = new THREE.Mesh(new THREE.TorusGeometry(0.212, 0.042, 10, 24), scarfMat);
      upperFold.rotation.set(Math.PI / 2 + 0.07, 0, -0.05);
      upperFold.position.y = 1.238;
      bodyPivot.add(neckWrap, upperFold);

      const knotOffset = state.accessory === 'bowtie' ? 0.032 : 0;
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.064, 12, 10), scarfMat);
      knot.scale.set(1.12, 0.84, 0.94);
      knot.position.set(0.115 + knotOffset, 1.185, 0.224);
      bodyPivot.add(knot);

      bodyPivot.add(buildContouredScarfTail(scarfMat, stripeMat, knotOffset));
    }

    // Face: Eyes, optional vintage brass spectacles with side temples, smile & rosy cheeks
    const faceGroup = new THREE.Group();
    faceGroup.position.y = headY;

    if (state.eyes === 'buttons') {
      const eyeMat = new THREE.MeshStandardMaterial({ color: 0x2a2432, roughness: 0.26, metalness: 0.25 });
      for (const sx of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.016, 12), eyeMat);
        eye.rotation.x = Math.PI / 2;
        eye.position.set(sx * 0.084, 0.052, 0.215);
        faceGroup.add(eye);
      }
    } else if (state.eyes === 'cheerful' || state.eyes === 'glasses') {
      const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1a1920, roughness: 0.2 });
      const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      for (const sx of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 10), eyeMat);
        eye.position.set(sx * 0.084, 0.054, 0.212);
        const glint = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 6, 6), glintMat);
        glint.position.set(sx * 0.084 + 0.009, 0.063, 0.235);
        faceGroup.add(eye, glint);
      }
      if (state.eyes === 'glasses') {
        const lensMat = new THREE.MeshStandardMaterial({
          color: 0xdff0ff,
          transparent: true,
          opacity: 0.20,
          roughness: 0.08,
          metalness: 0.15,
          depthWrite: false,
        });
        for (const sx of [-1, 1]) {
          const rim = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.0065, 8, 20), brassMat);
          rim.position.set(sx * 0.084, 0.054, 0.246);
          const lens = new THREE.Mesh(new THREE.CircleGeometry(0.044, 16), lensMat);
          lens.position.set(sx * 0.084, 0.054, 0.245);
          // Delicate brass temple arm curving back along the side of the snowman's head
          const templeCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(sx * 0.130, 0.056, 0.244),
            new THREE.Vector3(sx * 0.212, 0.058, 0.165),
            new THREE.Vector3(sx * 0.242, 0.054, 0.035),
          ]);
          const temple = new THREE.Mesh(new THREE.TubeGeometry(templeCurve, 8, 0.0045, 6, false), brassMat);
          faceGroup.add(rim, lens, temple);
        }
        const bridge = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.0055, 6, 12, Math.PI), brassMat);
        bridge.position.set(0, 0.044, 0.246);
        faceGroup.add(bridge);
      }
    } else {
      for (const sx of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.DodecahedronGeometry(0.026, 0), coalMat);
        eye.position.set(sx * 0.084, 0.054, 0.212);
        faceGroup.add(eye);
      }
    }

    // Gentle expressive twig eyebrows (skipped for glasses so they never touch the brass top rims)
    if (state.eyes !== 'glasses') {
      for (const sx of [-1, 1]) {
        const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.005, 0.034, 4, 6), twigMat);
        brow.position.set(sx * 0.084, 0.095, 0.212);
        brow.rotation.set(0.12, sx * 0.22, Math.PI / 2 - sx * (state.eyes === 'cheerful' ? 0.22 : 0.10));
        faceGroup.add(brow);
      }
    }

    const smileCount = state.eyes === 'cheerful' ? 7 : 5;
    for (let i = 0; i < smileCount; i++) {
      const u = (i / (smileCount - 1)) * 2 - 1;
      const pebble = new THREE.Mesh(new THREE.SphereGeometry(0.0135, 7, 7), coalMat);
      pebble.position.set(u * 0.095, -0.075 + u * u * 0.036, 0.220 - Math.abs(u) * 0.024);
      faceGroup.add(pebble);
    }

    if (state.rosyCheeks) {
      const blushMat = new THREE.MeshStandardMaterial({
        color: 0xe6898e,
        roughness: 0.9,
        transparent: true,
        opacity: 0.56,
      });
      for (const sx of [-1, 1]) {
        const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.033, 10, 8), blushMat);
        cheek.scale.set(1.18, 0.70, 0.30);
        cheek.position.set(sx * 0.128, -0.006, 0.198);
        cheek.rotation.y = sx * 0.44;
        faceGroup.add(cheek);
      }
    }

    // Nose (positioned cleanly below the glasses bridge with zero clipping)
    if (state.nose === 'carrot') {
      const carrotMat = new THREE.MeshStandardMaterial({ color: 0xe46b20, roughness: 0.66 });
      const carrotPts: THREE.Vector2[] = [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.035, 0.008),
        new THREE.Vector2(0.032, 0.036),
        new THREE.Vector2(0.0335, 0.050),
        new THREE.Vector2(0.0285, 0.082),
        new THREE.Vector2(0.0295, 0.098),
        new THREE.Vector2(0.0235, 0.132),
        new THREE.Vector2(0.0242, 0.145),
        new THREE.Vector2(0.014, 0.184),
        new THREE.Vector2(0.005, 0.216),
        new THREE.Vector2(0.0, 0.224),
      ];
      const nose = new THREE.Mesh(new THREE.LatheGeometry(carrotPts, 14), carrotMat);
      nose.rotation.x = Math.PI / 2 + 0.07;
      nose.position.set(0, -0.004, 0.206);
      // Subtle stem collar where the carrot presses cleanly into the snow
      const stemRing = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.0055, 6, 12), hollyLeafMat);
      stemRing.position.set(0, -0.004, 0.216);
      faceGroup.add(nose, stemRing);
    } else if (state.nose === 'twig') {
      const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.017, 0.135, 8), twigMat);
      nose.rotation.x = Math.PI / 2 - 0.10;
      nose.position.set(0, 0.002, 0.270);
      faceGroup.add(nose);
    } else {
      const noseBtn = new THREE.Mesh(
        new THREE.CylinderGeometry(0.026, 0.026, 0.022, 12),
        new THREE.MeshStandardMaterial({ color: 0xb93c36, roughness: 0.44 }),
      );
      noseBtn.rotation.x = Math.PI / 2;
      noseBtn.position.set(0, 0.000, 0.234);
      faceGroup.add(noseBtn);
    }

    bodyPivot.add(faceGroup);

    // 5 Detailed Sculpted Hats seated naturally at headY + 0.175
    if (state.hat !== 'none') {
      const hatGroup = new THREE.Group();
      hatGroup.position.set(0, headY + 0.175, 0);
      const hatColor = new THREE.Color(state.hatColor);

      if (state.hat === 'tophat') {
        const feltMat = new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.82 });
        const bandMat = new THREE.MeshStandardMaterial({ color: 0xb42430, roughness: 0.42 });
        const brimPts = [
          new THREE.Vector2(0.16, 0.002),
          new THREE.Vector2(0.285, 0.002),
          new THREE.Vector2(0.305, 0.018),
          new THREE.Vector2(0.292, 0.032),
          new THREE.Vector2(0.185, 0.022),
        ];
        const brim = new THREE.Mesh(new THREE.LatheGeometry(brimPts, 24), feltMat);
        // Classic gently flared Victorian bell-crown
        const crownPts = [
          new THREE.Vector2(0.176, 0.02),
          new THREE.Vector2(0.172, 0.12),
          new THREE.Vector2(0.188, 0.23),
          new THREE.Vector2(0.205, 0.305),
          new THREE.Vector2(0.195, 0.318),
          new THREE.Vector2(0.0, 0.318),
        ];
        const crown = new THREE.Mesh(new THREE.LatheGeometry(crownPts, 24), feltMat);
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.178, 0.181, 0.056, 24), bandMat);
        band.position.y = 0.054;
        hatGroup.rotation.set(-0.06, 0, -0.09);
        hatGroup.add(brim, crown, band);
        addHollySprig(hatGroup, [0.132, 0.064, 0.142], 0.92, [0, 0.65, 0]);
      } else if (state.hat === 'bucket') {
        const metalMat = new THREE.MeshStandardMaterial({
          color: hatColor.clone().lerp(new THREE.Color(0x98a2ae), 0.38),
          metalness: 0.60,
          roughness: 0.34,
        });
        const pailPts = [
          new THREE.Vector2(0.228, 0.0),
          new THREE.Vector2(0.214, 0.075),
          new THREE.Vector2(0.204, 0.088),
          new THREE.Vector2(0.196, 0.165),
          new THREE.Vector2(0.174, 0.278),
          new THREE.Vector2(0.162, 0.288),
          new THREE.Vector2(0.0, 0.288),
        ];
        const pail = new THREE.Mesh(new THREE.LatheGeometry(pailPts, 22), metalMat);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.230, 0.015, 8, 22), metalMat);
        rim.rotation.x = Math.PI / 2;
        const bail = new THREE.Mesh(new THREE.TorusGeometry(0.236, 0.0075, 6, 20, Math.PI), metalMat);
        bail.position.y = 0.045;
        bail.rotation.x = 0.92;
        hatGroup.rotation.set(-0.08, 0.1, 0.22);
        hatGroup.add(pail, rim, bail);
      } else if (state.hat === 'beanie') {
        const knitMat = new THREE.MeshStandardMaterial({
          color: hatColor,
          roughness: 0.9,
          ...(useBump ? { bumpMap: getKnitFabricTexture(), bumpScale: 0.015 } : {}),
        });
        const cuffMat = new THREE.MeshStandardMaterial({
          color: 0xf2e9da,
          roughness: 0.92,
          ...(useBump ? { bumpMap: getKnitFabricTexture(), bumpScale: 0.012 } : {}),
        });
        const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.210, 0.052, 12, 24), cuffMat);
        cuff.rotation.x = Math.PI / 2;
        cuff.position.y = 0.012;
        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(0.220, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
          knitMat,
        );
        dome.scale.set(1, 1.18, 1);
        const pom = buildFluffyPomPom(0.072, cuffMat);
        pom.position.y = 0.278;
        hatGroup.rotation.set(-0.09, 0, -0.08);
        hatGroup.add(cuff, dome, pom);
      } else if (state.hat === 'santa') {
        const velvetMat = new THREE.MeshStandardMaterial({
          color: state.hatColor === '#242028' ? 0xb5222c : hatColor,
          roughness: 0.82,
        });
        const furMat = new THREE.MeshStandardMaterial({
          color: 0xf8f5ef,
          roughness: 0.96,
          ...(useBump ? { bumpMap: getSnowSurfaceTexture(), bumpScale: 0.012 } : {}),
        });
        const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.216, 0.055, 12, 24), furMat);
        cuff.rotation.x = Math.PI / 2;
        cuff.position.y = 0.01;
        // Soft curved drooping velvet cap built from tapered segments along an arc
        const capPoints = [
          new THREE.Vector3(0.0, 0.02, 0.0),
          new THREE.Vector3(0.015, 0.14, -0.01),
          new THREE.Vector3(0.075, 0.26, -0.03),
          new THREE.Vector3(0.185, 0.31, -0.05),
          new THREE.Vector3(0.275, 0.23, -0.06),
        ];
        const capRadii = [0.215, 0.165, 0.112, 0.060, 0.022];
        const capCurve = new THREE.CatmullRomCurve3(capPoints);
        const ringCount = 12;
        const radialSegs = 16;
        const positions: number[] = [];
        const indices: number[] = [];
        const frames = capCurve.computeFrenetFrames(ringCount, false);
        for (let i = 0; i <= ringCount; i++) {
          const u = i / ringCount;
          const pt = capCurve.getPointAt(u);
          const rIdx = u * (capRadii.length - 1);
          const i0 = Math.floor(rIdx);
          const i1 = Math.min(capRadii.length - 1, i0 + 1);
          const r = THREE.MathUtils.lerp(capRadii[i0], capRadii[i1], rIdx - i0);
          const N = frames.normals[i];
          const B = frames.binormals[i];
          for (let j = 0; j <= radialSegs; j++) {
            const theta = (j / radialSegs) * Math.PI * 2;
            const cosT = Math.cos(theta);
            const sinT = Math.sin(theta);
            positions.push(
              pt.x + r * (cosT * N.x + sinT * B.x),
              pt.y + r * (cosT * N.y + sinT * B.y),
              pt.z + r * (cosT * N.z + sinT * B.z),
            );
          }
        }
        const stride = radialSegs + 1;
        for (let i = 0; i < ringCount; i++) {
          for (let j = 0; j < radialSegs; j++) {
            const a = i * stride + j;
            const b = (i + 1) * stride + j;
            const c = (i + 1) * stride + j + 1;
            const d = i * stride + j + 1;
            indices.push(a, d, b, b, d, c);
          }
        }
        const capGeom = new THREE.BufferGeometry();
        capGeom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        capGeom.setIndex(indices);
        capGeom.computeVertexNormals();
        const capMesh = new THREE.Mesh(capGeom, velvetMat);
        const pom = buildFluffyPomPom(0.064, furMat);
        pom.position.set(0.285, 0.215, -0.062);
        hatGroup.add(cuff, capMesh, pom);
        addHollySprig(hatGroup, [-0.145, 0.025, 0.212], 0.88, [0, -0.58, 0]);
      } else if (state.hat === 'ushanka') {
        // Authentic winter ushanka with seamless plush fleece headband, upturned front fur fold & cheek-hugging earflaps
        const crownMat = new THREE.MeshStandardMaterial({
          color: hatColor,
          roughness: 0.86,
        });
        const furMat = new THREE.MeshStandardMaterial({
          color: 0xd9ceba,
          roughness: 0.96,
          ...(useBump ? { bumpMap: getSnowSurfaceTexture(), bumpScale: 0.015 } : {}),
        });
        const tieMat = new THREE.MeshStandardMaterial({
          color: hatColor.clone().multiplyScalar(0.75),
          roughness: 0.9,
        });
        const crown = new THREE.Mesh(
          new THREE.SphereGeometry(0.222, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.54),
          crownMat,
        );
        crown.scale.set(1.02, 1.04, 1.02);
        crown.position.y = 0.022;
        // Seamless full-perimeter plush fur brow band hugging the head smoothly
        const browBand = new THREE.Mesh(new THREE.TorusGeometry(0.216, 0.046, 12, 26), furMat);
        browBand.rotation.x = Math.PI / 2;
        browBand.position.y = 0.018;
        // Broad upturned front fur visor seated seamlessly into the brow band + tiny antique brass winter-star pin
        const frontVisor = new THREE.Mesh(new THREE.SphereGeometry(0.135, 16, 12), furMat);
        frontVisor.scale.set(1.36, 0.68, 0.34);
        frontVisor.position.set(0, 0.068, 0.198);
        frontVisor.rotation.x = -0.14;
        const badge = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 0), brassMat);
        badge.scale.set(1, 1, 0.45);
        badge.position.set(0, 0.088, 0.244);
        // Cheek-hugging rounded fur earflaps seated outside the head sides + braided tie cords
        for (const sx of [-1, 1]) {
          const flap = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.125, 8, 12), furMat);
          flap.scale.set(0.68, 1.0, 1.12);
          flap.position.set(sx * 0.228, -0.056, 0.020);
          flap.rotation.z = sx * 0.16;
          const tie = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.005, 0.088, 6), tieMat);
          tie.position.set(sx * 0.244, -0.175, 0.026);
          tie.rotation.z = sx * 0.10;
          hatGroup.add(flap, tie);
        }
        hatGroup.rotation.set(-0.07, 0, 0);
        hatGroup.add(crown, browBand, frontVisor, badge);
      }

      bodyPivot.add(hatGroup);
    }
  };

  return {
    group,
    hitProxy,
    syncState(state: SnowmanState) {
      const sig = JSON.stringify(state);
      if (sig === lastSig) return;
      const grew = lastSig !== '' && state.stage > 0;
      lastSig = sig;
      rebuild(state);
      if (grew) cheerTimer = 0.55;
    },
    triggerCheer() {
      cheerTimer = 0.65;
    },
    update(elapsedSec: number, dt: number) {
      if (cheerTimer > 0) {
        cheerTimer = Math.max(0, cheerTimer - dt);
        const p = 1 - cheerTimer / 0.65;
        const wobble = Math.sin(p * Math.PI * 3) * (1 - p) * 0.14;
        const squash = 1 + Math.sin(p * Math.PI * 2) * (1 - p) * 0.08;
        bodyPivot.rotation.z = wobble;
        bodyPivot.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash));
      } else {
        bodyPivot.rotation.z = Math.sin(elapsedSec * 1.15) * 0.015;
        bodyPivot.scale.set(1, 1, 1);
      }
      if (lanternSwingPivot) {
        lanternSwingPivot.rotation.z = Math.sin(elapsedSec * 1.7) * 0.08;
      }
    },
    dispose() {
      disposeGroupChildren(bodyPivot, sharedResources);
      hitProxy.geometry.dispose();
      sharedResources.forEach((r) => r.dispose());
    },
  };
}

// ---------------------------------------------------------------------------
// 3. Organic Sculpted Snow Mound Pile («куча снега»)
// ---------------------------------------------------------------------------

export interface SnowMoundRig {
  group: THREE.Group;
  hitProxy: THREE.Mesh;
  syncSnowmanStage(stage: 0 | 1 | 2 | 3): void;
  triggerScoop(): void;
  update(dt: number): void;
  dispose(): void;
}

export function createSnowMoundRig(options?: { miniature?: boolean }): SnowMoundRig {
  const isMini = Boolean(options?.miniature);
  const group = new THREE.Group();
  group.name = isMini ? 'MiniatureSnowMound' : 'SanctuarySnowMound';

  const pileGroup = new THREE.Group();
  group.add(pileGroup);

  const snowMat = new THREE.MeshStandardMaterial({
    color: 0xf7faff,
    vertexColors: true,
    roughness: 0.91,
    metalness: 0.01,
    envMapIntensity: isMini ? 0.46 : 0.75,
    bumpMap: getSnowSurfaceTexture(),
    bumpScale: 0.022,
  });

  const lobes: Array<{ pos: [number, number, number]; scale: [number, number, number]; seed: number }> = [
    { pos: [0, 0.20, 0], scale: [1.22, 0.72, 1.08], seed: 2.1 },
    { pos: [-0.38, 0.14, 0.18], scale: [0.78, 0.56, 0.76], seed: 4.3 },
    { pos: [0.36, 0.12, -0.16], scale: [0.74, 0.52, 0.70], seed: 6.7 },
    { pos: [0.12, 0.35, 0.08], scale: [0.60, 0.44, 0.58], seed: 8.9 },
  ];

  const trackedGeoms: THREE.BufferGeometry[] = [];
  for (const l of lobes) {
    const g = createOrganicSnowballGeometry(0.46, isMini ? 12 : 20, l.seed);
    trackedGeoms.push(g);
    const m = new THREE.Mesh(g, snowMat);
    m.position.set(l.pos[0], l.pos[1], l.pos[2]);
    m.scale.set(l.scale[0], l.scale[1], l.scale[2]);
    m.receiveShadow = !isMini;
    m.castShadow = !isMini;
    pileGroup.add(m);
  }

  // Pair of freshly hand-rolled starter snowballs resting beside the snow drift
  const starterGeom = createOrganicSnowballGeometry(0.155, 12, 9.2);
  trackedGeoms.push(starterGeom);
  const starterBallA = new THREE.Mesh(starterGeom, snowMat);
  starterBallA.position.set(-0.36, 0.14, 0.46);
  const starterBallB = new THREE.Mesh(starterGeom, snowMat);
  starterBallB.scale.setScalar(0.72);
  starterBallB.position.set(-0.14, 0.11, 0.56);
  pileGroup.add(starterBallA, starterBallB);

  const hitProxyMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    colorWrite: false,
  });
  const hitProxy = new THREE.Mesh(new THREE.SphereGeometry(0.78, 12, 10), hitProxyMat);
  hitProxy.scale.set(1.16, 0.72, 1.08);
  hitProxy.position.y = 0.25;
  hitProxy.name = 'SnowMoundHitProxy';
  group.add(hitProxy);

  let targetScale = 1.0;
  let currentScale = 1.0;
  let scoopPulse = 0;

  return {
    group,
    hitProxy,
    syncSnowmanStage(stage) {
      targetScale = 1.0 - stage * 0.14;
      starterBallA.visible = stage < 3;
      starterBallB.visible = stage < 2;
    },
    triggerScoop() {
      scoopPulse = 0.35;
    },
    update(dt) {
      currentScale += (targetScale - currentScale) * Math.min(1, dt * 6);
      if (scoopPulse > 0) scoopPulse = Math.max(0, scoopPulse - dt);
      const bounce = 1 - Math.sin((scoopPulse / 0.35) * Math.PI) * 0.11;
      pileGroup.scale.set(
        currentScale * (1 / Math.sqrt(bounce)),
        currentScale * bounce,
        currentScale * (1 / Math.sqrt(bounce)),
      );
    },
    dispose() {
      trackedGeoms.forEach((g) => g.dispose());
      snowMat.dispose();
      hitProxy.geometry.dispose();
      hitProxyMat.dispose();
    },
  };
}
