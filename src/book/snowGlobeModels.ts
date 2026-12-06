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
  const geom = new THREE.BoxGeometry(safeWidth, Math.max(0.02, thickness), safeLen, 4, 1, 6);
  const pos = geom.attributes.position as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // Strictly clamp t to [0, 1] so floating-point -1e-17 never makes Math.pow return NaN
    const t = THREE.MathUtils.clamp((z + safeLen * 0.5) / safeLen, 0, 1);
    // Taper cleanly to a pointed feathery spruce frond tip with serrated needle sub-twigs
    const tipTaper = Math.pow(Math.max(0, 1 - t), 0.62);
    const shoulder = Math.sin(Math.pow(t, 0.6) * Math.PI * 0.94);
    const widthEnvelope = Math.max(0.025, shoulder * 0.84 * tipTaper + 0.22 * (1 - t));
    const tuft = 1 + 0.28 * Math.sin(t * Math.PI * 6.0) * (Math.abs(x) > 0.01 ? 1 : 0);
    const newX = x * widthEnvelope * tuft;
    const thicknessEnvelope =
      (1 - t * 0.74) * (1 - Math.min(0.72, (Math.abs(x) / (safeWidth * 0.54)) * 0.72));
    // Natural weighted bough arch with delicate upturned pine tip
    const archY = -Math.sin(t * Math.PI) * safeLen * 0.16 + Math.pow(t, 3.0) * safeLen * 0.085;
    const newY = y * thicknessEnvelope + archY;
    pos.setXYZ(i, newX, newY, t * safeLen);
  }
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
  }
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
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
        if (obj.geometry && (!skipSet || !skipSet.has(obj.geometry))) {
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
  const useBump = !isMini && options?.enableBump !== false;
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
    color: 0x10271b,
    roughness: 0.94,
  });
  const pineMats = [
    new THREE.MeshStandardMaterial({
      map: needleTex,
      ...(useBump ? { bumpMap: needleTex, bumpScale: 0.024 } : {}),
      color: 0x528260,
      roughness: 0.88,
      metalness: 0.02,
    }),
    new THREE.MeshStandardMaterial({
      map: needleTex,
      ...(useBump ? { bumpMap: needleTex, bumpScale: 0.024 } : {}),
      color: 0x679873,
      roughness: 0.85,
      metalness: 0.02,
    }),
  ];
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
        new THREE.Vector2(0.32, 0.0),
        new THREE.Vector2(0.38, 0.16),
        new THREE.Vector2(0.42, 0.34),
        new THREE.Vector2(0.39, 0.36),
        new THREE.Vector2(0.35, 0.34),
      ];
      const basket = new THREE.Mesh(new THREE.LatheGeometry(pts, isMini ? 14 : 24), wickerMat);
      basket.castShadow = !isMini;
      basket.receiveShadow = !isMini;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.40, 0.028, 8, isMini ? 14 : 24), wickerMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.345;
      const snowFill = new THREE.Mesh(new THREE.SphereGeometry(0.36, 14, 8), snowDustMat);
      snowFill.scale.set(1, 0.25, 1);
      snowFill.position.y = 0.31;
      baseGroup.add(basket, rim, snowFill);
    } else if (skirt === 'velvet' && stage > 0) {
      // Draped circular velvet tree skirt with antique gold hem trim
      const skirtMesh = new THREE.Mesh(
        new THREE.ConeGeometry(0.96, 0.14, isMini ? 16 : 32),
        velvetSkirtMat,
      );
      skirtMesh.position.y = 0.055;
      const goldTrim = new THREE.Mesh(
        new THREE.TorusGeometry(0.93, 0.018, 8, isMini ? 16 : 32),
        brassMat,
      );
      goldTrim.rotation.x = Math.PI / 2;
      goldTrim.position.y = 0.018;
      baseGroup.add(skirtMesh, goldTrim);
    } else {
      // Rustic dark walnut cross stand with forged brass collar
      const barA = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.06, 0.115), woodStandMat);
      barA.position.y = 0.03;
      const barB = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.06, 0.68), woodStandMat);
      barB.position.y = 0.03;
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.14, 12), brassMat);
      collar.position.y = 0.09;
      baseGroup.add(barA, barB, collar);
    }
  };

  const rebuildBody = (stage: TreeStage) => {
    disposeGroupChildren(bodyGroup, sharedResources);
    disposeGroupChildren(snowCapsGroup, sharedResources);

    const dims = getTreeDimensions(stage);

    hitProxy.geometry.dispose();
    if (stage === 0) {
      hitProxy.geometry = new THREE.CylinderGeometry(0.45, 0.55, 0.7, 14);
      hitProxy.position.y = 0.35;
    } else {
      const h = dims.foliageTopY - dims.foliageBottomY + 0.16;
      hitProxy.geometry = new THREE.ConeGeometry(dims.baseRadius * 1.05, h, 18);
      hitProxy.position.y = dims.foliageBottomY + h * 0.5 - 0.04;
    }

    // Furrowed natural spruce trunk
    const trunkH = stage === 0 ? 0.32 : dims.foliageTopY * 0.88;
    const trunkRBot = stage === 0 ? 0.12 : 0.10 + stage * 0.014;
    const trunkRTop = stage === 0 ? 0.105 : 0.03;
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(trunkRTop, trunkRBot, trunkH, 12),
      barkMat,
    );
    trunk.position.y = trunkH * 0.5 + 0.02;
    trunk.castShadow = !isMini;
    trunk.receiveShadow = !isMini;
    bodyGroup.add(trunk);

    if (stage === 0) {
      // Fresh cut rings + small fallen snowy sprigs
      const cutTop = new THREE.Mesh(
        new THREE.CylinderGeometry(0.10, 0.10, 0.012, 12),
        new THREE.MeshStandardMaterial({ color: 0xc29868, roughness: 0.84 }),
      );
      cutTop.position.y = trunkH + 0.02;
      bodyGroup.add(cutTop);

      const sprigGeom = createSpruceBoughGeometry(0.26, 0.16, 0.075);
      for (let i = 0; i < 4; i++) {
        const sprig = new THREE.Mesh(sprigGeom, pineMats[i % pineMats.length]);
        const a = i * 1.6 + 0.3;
        sprig.position.set(Math.cos(a) * 0.08, 0.18, Math.sin(a) * 0.08);
        sprig.rotation.set(-0.35, a, 0);
        bodyGroup.add(sprig);
      }
      return;
    }

    // Slim dark interior shadow foliage core so individual feathery spruce boughs define the silhouette
    const foliageSpan = dims.foliageTopY - dims.foliageBottomY;
    const coreCone = new THREE.Mesh(
      new THREE.ConeGeometry(dims.baseRadius * 0.48, foliageSpan * 0.92, 10),
      innerPineMat,
    );
    coreCone.position.y = dims.foliageBottomY + foliageSpan * 0.48;
    bodyGroup.add(coreCone);

    // Radiating whorls of lush overlapping sculpted spruce boughs
    const whorlCount = dims.tierCount + 2;
    for (let t = 0; t < whorlCount; t++) {
      const frac = t / Math.max(1, whorlCount - 1);
      const tierY = dims.foliageBottomY + frac * foliageSpan * 0.92;
      const tierRadius = evaluateTreeOuterRadius(frac * 0.94, stage);
      const boughCount = isMini
        ? Math.max(6, Math.round(9 - frac * 3))
        : Math.max(7, Math.round(13 - frac * 5));
      const boughLen = Math.max(0.20, tierRadius * 1.15);
      const boughW = Math.max(0.16, ((2 * Math.PI * tierRadius) / boughCount) * 1.48);
      const boughThick = Math.max(0.085, 0.16 * (1 - frac * 0.34));

      const boughGeom = createSpruceBoughGeometry(boughLen, boughW, boughThick);
      const snowCapGeom = createSpruceBoughGeometry(boughLen * 0.34, boughW * 0.42, boughThick * 0.22);

      const tierPhase = t * 0.83;
      for (let b = 0; b < boughCount; b++) {
        const angle = tierPhase + (b / boughCount) * Math.PI * 2 + Math.sin(b * 3.1 + t) * 0.12;
        const pitch = 0.28 - frac * 0.16 + Math.sin(b * 2.3 + t) * 0.08;
        const roll = Math.sin(b * 4.7 + t * 1.9) * 0.11;
        const lenScale = 0.92 + Math.abs(Math.sin(b * 1.9 + t * 2.7)) * 0.16;

        const bough = new THREE.Mesh(boughGeom, pineMats[(t + b) % pineMats.length]);
        bough.position.set(0, tierY + (b % 2) * 0.028, 0);
        bough.rotation.set(pitch, angle, roll);
        bough.scale.set(1, 1, lenScale);
        bough.castShadow = !isMini;
        bough.receiveShadow = !isMini;
        bodyGroup.add(bough);

        // Delicate frosted snow dusting perched gently on the outer needle tips so deep green foliage shines
        if ((t + b) % 2 === 0 || frac > 0.62) {
          const snowPatch = new THREE.Mesh(snowCapGeom, snowDustMat);
          const dirX = Math.sin(angle);
          const dirZ = Math.cos(angle);
          const tipOffset = boughLen * lenScale * 0.58;
          snowPatch.position.set(
            dirX * tipOffset,
            tierY + (b % 2) * 0.028 + boughThick * 0.22 - tipOffset * Math.sin(pitch) * 0.55,
            dirZ * tipOffset,
          );
          snowPatch.rotation.set(pitch * 0.72, angle, roll);
          snowCapsGroup.add(snowPatch);
        }
      }
    }

    // Feathered upright leader tip at the very crown of the spruce
    const leader = new THREE.Mesh(
      new THREE.ConeGeometry(0.11, 0.28, 9),
      pineMats[1],
    );
    leader.position.y = dims.foliageTopY - 0.03;
    bodyGroup.add(leader);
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

    // Vintage clip-on European Christmas candles with warm flickering flames!
    if (garland === 'candles') {
      const count = isMini ? 8 + stage * 3 : 10 + stage * 5;
      const waxMat = new THREE.MeshStandardMaterial({ color: 0xfbf3e0, roughness: 0.55 });
      const flameMat = new THREE.MeshStandardMaterial({
        color: 0xffea9a,
        emissive: 0xffa630,
        emissiveIntensity: 2.2,
        roughness: 0.1,
      });
      const candleGeom = new THREE.CylinderGeometry(0.015, 0.016, 0.11, 8);
      const holderGeom = new THREE.CylinderGeometry(0.028, 0.016, 0.02, 8);
      const flameGeom = new THREE.ConeGeometry(0.016, 0.052, 7);

      for (let i = 0; i < count; i++) {
        const u = (i + 0.5) / count;
        const hNorm = 0.14 + u * 0.72;
        const angle = i * 2.39996 + 0.4;
        const r = evaluateTreeOuterRadius(hNorm, stage) + 0.03;
        const y = dims.foliageBottomY + hNorm * (dims.foliageTopY - dims.foliageBottomY) + 0.03;

        const cGroup = new THREE.Group();
        cGroup.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
        const cup = new THREE.Mesh(holderGeom, brassMat);
        const wax = new THREE.Mesh(candleGeom, waxMat);
        wax.position.y = 0.06;
        const flame = new THREE.Mesh(flameGeom, flameMat);
        flame.position.y = 0.135;
        cGroup.add(cup, wax, flame);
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
      const hNorm = 0.08 + u * 0.82;
      const angle = u * Math.PI * 2 * turns + 0.35;
      const r = evaluateTreeOuterRadius(hNorm, stage) + 0.04;
      const y = dims.foliageBottomY + hNorm * (dims.foliageTopY - dims.foliageBottomY);
      const drape = Math.sin(u * Math.PI * 2 * turns * 2) * 0.028;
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

    const wireGeom = new THREE.TubeGeometry(curve, isMini ? 34 : 74, 0.0075, 5, false);
    const wireMat = new THREE.MeshStandardMaterial({ color: 0x16261c, roughness: 0.88 });
    garlandGroup.add(new THREE.Mesh(wireGeom, wireMat));

    const bulbColors =
      garland === 'warm'
        ? [0xffdf94, 0xffc05e, 0xfff0c2]
        : garland === 'ice'
          ? [0x9ad8ff, 0xd8f1ff, 0x6ec3ff]
          : [0xff4b56, 0xffd24c, 0x4de286, 0x5bb8ff, 0xd875ff];

    const bulbCount = isMini ? 16 + stage * 6 : 26 + stage * 12;
    const bulbGeom = new THREE.SphereGeometry(isMini ? 0.042 : 0.031, 8, 8);

    for (let i = 0; i < bulbCount; i++) {
      const u = (i + 0.5) / bulbCount;
      const pt = curve.getPoint(u);
      const col = bulbColors[i % bulbColors.length];
      const mat = new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 1.55,
        roughness: 0.18,
      });
      const bulb = new THREE.Mesh(bulbGeom, mat);
      bulb.position.copy(pt);
      garlandGroup.add(bulb);
      twinklingBulbs.push({ mat, phase: i * 0.87, baseEmissive: 1.45 });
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
      const starGeom = new THREE.ExtrudeGeometry(createStarShape(0.21, 0.088, 5), {
        depth: 0.046,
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
        metalness: 0.8,
        roughness: 0.2,
      });
      const starMesh = new THREE.Mesh(starGeom, starMat);
      starMesh.position.y = 0.17;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.032, 0.14, 8), brassMat);
      stem.position.y = 0.04;
      holder.add(stem, starMesh);
      topperSpinner = starMesh;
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
      holder.add(spire, collar);
    } else if (topper === 'snowflake') {
      const flakeGroup = new THREE.Group();
      flakeGroup.position.y = 0.19;
      const crystalMat = new THREE.MeshStandardMaterial({
        color: 0xe0f5ff,
        emissive: 0x7acbff,
        emissiveIntensity: 0.9,
        roughness: 0.14,
        metalness: 0.34,
      });
      for (let i = 0; i < 3; i++) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.03, 0.024), crystalMat);
        arm.rotation.z = (i * Math.PI) / 3;
        flakeGroup.add(arm);
      }
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), crystalMat);
      flakeGroup.add(gem);
      holder.add(flakeGroup);
      topperSpinner = flakeGroup;
    } else if (topper === 'angel') {
      const robeMat = new THREE.MeshStandardMaterial({
        color: 0xf7efe0,
        emissive: 0x5c4624,
        emissiveIntensity: 0.38,
        roughness: 0.44,
      });
      const wingMat = new THREE.MeshStandardMaterial({
        color: 0xf2d486,
        emissive: 0xd49c36,
        emissiveIntensity: 0.68,
        metalness: 0.68,
        roughness: 0.24,
      });
      const robe = new THREE.Mesh(new THREE.ConeGeometry(0.115, 0.30, 14), robeMat);
      robe.position.y = 0.15;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.054, 12, 12), robeMat);
      head.position.y = 0.33;
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.01, 8, 18), wingMat);
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 0.41;
      const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.12, 0.016), wingMat);
      wingL.position.set(-0.088, 0.24, -0.04);
      wingL.rotation.set(0.1, 0.35, 0.32);
      const wingR = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.12, 0.016), wingMat);
      wingR.position.set(0.088, 0.24, -0.04);
      wingR.rotation.set(0.1, -0.35, -0.32);
      holder.add(robe, head, halo, wingL, wingR);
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
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.026, 0.026, 8), brassMat);
      cap.position.y = 0.074;
      holder.add(ball, cap);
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
        new THREE.Vector3(0, -0.098, 0),
        new THREE.Vector3(0, 0.045, 0),
        new THREE.Vector3(0.024, 0.088, 0),
        new THREE.Vector3(0.058, 0.074, 0),
        new THREE.Vector3(0.064, 0.036, 0),
      ]);
      const caneGeom = new THREE.TubeGeometry(hookCurve, 16, 0.02, 8, false);
      const caneMat = new THREE.MeshStandardMaterial({
        map: getCandyStripeTexture(),
        color: 0xffffff,
        roughness: 0.24,
      });
      const cane = new THREE.Mesh(caneGeom, caneMat);
      cane.rotation.z = -0.25;
      holder.add(cane);
    } else if (kind === 'bell') {
      const pts = [
        new THREE.Vector2(0.015, 0.07),
        new THREE.Vector2(0.036, 0.048),
        new THREE.Vector2(0.048, 0.0),
        new THREE.Vector2(0.076, -0.056),
        new THREE.Vector2(0.07, -0.066),
      ];
      const bellMat = new THREE.MeshStandardMaterial({
        color,
        metalness: 0.8,
        roughness: 0.2,
      });
      const bell = new THREE.Mesh(new THREE.LatheGeometry(pts, 14), bellMat);
      const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.019, 8, 8), brassMat);
      clapper.position.y = -0.06;
      const ribbonMat = new THREE.MeshStandardMaterial({ color: 0xa81f2a, roughness: 0.7 });
      const bow = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.02, 0.022), ribbonMat);
      bow.position.y = 0.068;
      holder.add(bell, clapper, bow);
    } else if (kind === 'lantern') {
      // Miniature glowing antique brass hurricane lantern ornament
      const frameMat = new THREE.MeshStandardMaterial({
        color: color.clone().lerp(new THREE.Color(0xd9ad52), 0.55),
        metalness: 0.78,
        roughness: 0.28,
      });
      const glassMat = new THREE.MeshStandardMaterial({
        color: 0xffe4a0,
        emissive: 0xffae3d,
        emissiveIntensity: 1.7,
        roughness: 0.16,
      });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.024, 8), frameMat);
      base.position.y = -0.062;
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.088, 8), glassMat);
      core.position.y = -0.008;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.056, 0.046, 8), frameMat);
      roof.position.y = 0.056;
      holder.add(base, core, roof);
    } else if (kind === 'gingerbread') {
      // Spiced gingerbread cookie figure with white royal icing buttons
      const cookieMat = new THREE.MeshStandardMaterial({
        color: 0x9b5a2c,
        roughness: 0.86,
      });
      const icingMat = new THREE.MeshStandardMaterial({
        color: 0xfaf4e8,
        roughness: 0.5,
      });
      const head = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.02, 12), cookieMat);
      head.rotation.x = Math.PI / 2;
      head.position.y = 0.046;
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.072, 0.02), cookieMat);
      body.position.y = -0.015;
      const arms = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.024, 0.018), cookieMat);
      arms.position.y = 0.006;
      const legL = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.056, 0.018), cookieMat);
      legL.position.set(-0.022, -0.066, 0);
      legL.rotation.z = 0.18;
      const legR = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.056, 0.018), cookieMat);
      legR.position.set(0.022, -0.066, 0);
      legR.rotation.z = -0.18;
      const dot1 = new THREE.Mesh(new THREE.SphereGeometry(0.009, 6, 6), icingMat);
      dot1.position.set(0, 0.002, 0.012);
      const dot2 = new THREE.Mesh(new THREE.SphereGeometry(0.009, 6, 6), icingMat);
      dot2.position.set(0, -0.026, 0.012);
      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.006, 6, 6), icingMat);
      eyeL.position.set(-0.012, 0.052, 0.012);
      const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.006, 6, 6), icingMat);
      eyeR.position.set(0.012, 0.052, 0.012);
      holder.add(head, body, arms, legL, legR, dot1, dot2, eyeL, eyeR);
    } else if (kind === 'bow') {
      // Plush tied velvet holiday bow with draped tails
      const bowMat = new THREE.MeshStandardMaterial({
        color,
        roughness: 0.72,
        metalness: 0.08,
      });
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), bowMat);
      const loopL = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.014, 7, 14), bowMat);
      loopL.position.set(-0.042, 0.01, 0);
      loopL.scale.set(1.25, 0.85, 0.6);
      const loopR = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.014, 7, 14), bowMat);
      loopR.position.set(0.042, 0.01, 0);
      loopR.scale.set(1.25, 0.85, 0.6);
      const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.082, 0.008), bowMat);
      tailL.position.set(-0.024, -0.048, 0);
      tailL.rotation.z = -0.26;
      const tailR = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.082, 0.008), bowMat);
      tailR.position.set(0.024, -0.048, 0);
      tailR.rotation.z = 0.26;
      holder.add(knot, loopL, loopR, tailL, tailR);
    } else if (kind === 'icicle') {
      // Faceted crystalline glass icicle pendant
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
        new THREE.Vector2(0.022, 0.08),
        new THREE.Vector2(0.032, 0.04),
        new THREE.Vector2(0.02, -0.01),
        new THREE.Vector2(0.012, -0.07),
        new THREE.Vector2(0.002, -0.14),
      ];
      const icicle = new THREE.Mesh(new THREE.LatheGeometry(pts, 7), iceMat);
      holder.add(icicle);
    } else {
      // Frosted natural conifer pinecone
      const pts = [
        new THREE.Vector2(0.008, 0.085),
        new THREE.Vector2(0.048, 0.055),
        new THREE.Vector2(0.062, 0.015),
        new THREE.Vector2(0.056, -0.032),
        new THREE.Vector2(0.034, -0.074),
        new THREE.Vector2(0.006, -0.095),
      ];
      const coneMat = new THREE.MeshStandardMaterial({
        color: color.clone().lerp(new THREE.Color(0x6e4326), 0.58),
        roughness: 0.84,
        metalness: 0.1,
      });
      const cone = new THREE.Mesh(new THREE.LatheGeometry(pts, 10), coneMat);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.02, 8), brassMat);
      cap.position.y = 0.084;
      holder.add(cone, cap);
    }

    // Individual click-to-remove hit proxy sphere tagged with this ornament's ID
    if (!isMini) {
      const hitSphere = new THREE.Mesh(new THREE.SphereGeometry(0.115, 8, 8), ornamentHitMat);
      hitSphere.userData.ornamentId = orn.id;
      hitSphere.name = `OrnamentHit_${orn.id}`;
      holder.add(hitSphere);
      ornamentHitMeshes.push(hitSphere);
    }

    const s = orn.scale * (isMini ? 1.18 : 1.0);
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

    const specs = [
      { pos: [-0.52, 0.13, 0.44], size: [0.32, 0.25, 0.28], rotY: 0.35, box: 0xa0222e, ribbon: 0xe6be5a },
      { pos: [0.46, 0.11, 0.48], size: [0.26, 0.21, 0.24], rotY: -0.45, box: 0x24583f, ribbon: 0xf4e8d1 },
      { pos: [0.58, 0.14, -0.18], size: [0.30, 0.27, 0.24], rotY: 0.22, box: 0x2c4a76, ribbon: 0xe4ebf4 },
      { pos: [-0.56, 0.10, -0.28], size: [0.24, 0.19, 0.26], rotY: -0.28, box: 0xc89a5c, ribbon: 0x8f222c },
    ];

    for (const g of specs) {
      const boxGroup = new THREE.Group();
      const [w, h, d] = g.size;
      const wrapMat = new THREE.MeshStandardMaterial({ color: g.box, roughness: 0.62 });
      const ribMat = new THREE.MeshStandardMaterial({ color: g.ribbon, roughness: 0.3, metalness: 0.36 });

      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wrapMat);
      const bandA = new THREE.Mesh(new THREE.BoxGeometry(w + 0.012, h + 0.012, 0.044), ribMat);
      const bandB = new THREE.Mesh(new THREE.BoxGeometry(0.044, h + 0.012, d + 0.012), ribMat);
      const bowL = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.011, 6, 12), ribMat);
      bowL.position.set(-0.032, h * 0.5 + 0.025, 0);
      bowL.rotation.set(0.4, 0.3, 0.6);
      const bowR = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.011, 6, 12), ribMat);
      bowR.position.set(0.032, h * 0.5 + 0.025, 0);
      bowR.rotation.set(0.4, -0.3, -0.6);

      boxGroup.add(body, bandA, bandB, bowL, bowR);
      boxGroup.position.set(g.pos[0], g.pos[1], g.pos[2]);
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
        rebuildBody(state.stage);
      }
      if (stageChanged || state.skirt !== currentSkirt) {
        currentSkirt = state.skirt;
        rebuildBase(state.skirt, state.stage);
      }
      if (stageChanged || state.snowDusting !== currentSnowDust) {
        currentSnowDust = state.snowDusting;
        snowCapsGroup.visible = state.snowDusting && state.stage > 0;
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
    color: 0xf4f6fb,
    roughness: 0.92,
    metalness: 0.01,
    ...(useBump ? { bumpMap: getSnowSurfaceTexture(), bumpScale: 0.022 } : {}),
  });
  const twigMat = new THREE.MeshStandardMaterial({
    map: getPineBarkTexture(),
    color: 0xa68970,
    roughness: 0.94,
  });
  const coalMat = new THREE.MeshStandardMaterial({ color: 0x1b1a20, roughness: 0.72 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd9b056, metalness: 0.84, roughness: 0.26 });
  const hollyLeafMat = new THREE.MeshStandardMaterial({ color: 0x1e5c35, roughness: 0.62 });
  const hollyBerryMat = new THREE.MeshStandardMaterial({ color: 0xc2202a, roughness: 0.34 });

  const sharedResources = new Set<THREE.BufferGeometry | THREE.Material>([
    snowMat,
    twigMat,
    coalMat,
    brassMat,
    hollyLeafMat,
    hollyBerryMat,
    hitProxyMat,
  ]);

  let lastSig = '';
  let cheerTimer = 0;
  let lanternSwingPivot: THREE.Object3D | null = null;

  const addHollySprig = (parent: THREE.Object3D, pos: [number, number, number], scale = 1) => {
    const sprig = new THREE.Group();
    sprig.position.set(pos[0], pos[1], pos[2]);
    sprig.scale.setScalar(scale);
    for (const side of [-1, 1]) {
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.085, 5), hollyLeafMat);
      leaf.scale.set(1, 1, 0.25);
      leaf.rotation.z = side * 0.82;
      leaf.position.set(side * 0.032, 0.01, 0);
      sprig.add(leaf);
    }
    const berryPositions: Array<[number, number, number]> = [
      [0, 0.01, 0.014],
      [-0.016, -0.008, 0.012],
      [0.016, -0.008, 0.012],
    ];
    for (const bp of berryPositions) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 8), hollyBerryMat);
      b.position.set(bp[0], bp[1], bp[2]);
      sprig.add(b);
    }
    parent.add(sprig);
  };

  const rebuild = (state: SnowmanState) => {
    disposeGroupChildren(bodyPivot, sharedResources);
    lanternSwingPivot = null;
    hitProxy.visible = state.stage > 0;
    if (state.stage === 0) return;

    const segs = isMini ? 14 : 26;

    // Packed snow base apron where the lower snowball settles naturally into the clearing snow
    const snowCollar = new THREE.Mesh(new THREE.SphereGeometry(0.52, segs, 10), snowMat);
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

    // Tier 2: Hand-packed torso snowball
    const midBall = new THREE.Mesh(createOrganicSnowballGeometry(0.33, segs, 3.7), snowMat);
    midBall.position.y = 0.94;
    midBall.castShadow = !isMini;
    midBall.receiveShadow = !isMini;
    bodyPivot.add(midBall);

    // Coat buttons on torso
    const btnMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(state.buttonColor),
      roughness: 0.38,
      metalness: 0.22,
    });
    for (let i = 0; i < 3; i++) {
      const angleY = -0.26 + i * 0.25;
      const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.034, 0.022, 12), btnMat);
      btn.rotation.x = Math.PI / 2 - angleY * 0.65;
      btn.position.set(0, 0.94 + Math.sin(angleY) * 0.295, Math.cos(angleY) * 0.322);
      bodyPivot.add(btn);
    }

    // Optional torso accessories (holly brooch / velvet bow tie / steaming cocoa mug)
    if (state.accessory === 'holly') {
      addHollySprig(bodyPivot, [-0.15, 1.07, 0.29], 1.15);
    } else if (state.accessory === 'bowtie') {
      const tieMat = new THREE.MeshStandardMaterial({ color: 0x9e1f2b, roughness: 0.72 });
      const tieGroup = new THREE.Group();
      tieGroup.position.set(0, 1.14, 0.26);
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), tieMat);
      const wingL = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.09, 5), tieMat);
      wingL.rotation.z = -Math.PI / 2;
      wingL.position.x = -0.055;
      const wingR = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.09, 5), tieMat);
      wingR.rotation.z = Math.PI / 2;
      wingR.position.x = 0.055;
      tieGroup.add(knot, wingL, wingR);
      bodyPivot.add(tieGroup);
    }

    // Realistic curved gnarled birch-branch arms
    const buildGnarledArm = (side: -1 | 1, withMitten: boolean) => {
      const armGroup = new THREE.Group();
      armGroup.position.set(side * 0.28, 1.0, 0.02);

      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(side * 0.16, -0.03, 0.03),
        new THREE.Vector3(side * 0.34, -0.08, 0.06),
        new THREE.Vector3(side * 0.45, -0.04, 0.09),
      ]);
      const branch = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.017, 7, false), twigMat);
      armGroup.add(branch);

      if (withMitten) {
        const scarfPalette =
          state.scarf !== 'none'
            ? SCARF_HEX_MAP[state.scarf]
            : { primary: state.hatColor, stripe: '#f2e8d4' };
        const mitMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(scarfPalette.primary),
          roughness: 0.88,
          bumpMap: getKnitFabricTexture(),
          bumpScale: 0.012,
        });
        const cuffMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(scarfPalette.stripe),
          roughness: 0.9,
        });
        const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.048, 0.06, 10), cuffMat);
        cuff.rotation.z = Math.PI / 2;
        cuff.position.set(side * 0.39, -0.06, 0.075);
        const palm = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 10), mitMat);
        palm.scale.set(1.25, 0.94, 0.78);
        palm.position.set(side * 0.47, -0.04, 0.09);
        const thumb = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 8), mitMat);
        thumb.position.set(side * 0.44, 0.015, 0.11);
        armGroup.add(cuff, palm, thumb);
      } else {
        // Forked natural birch twig fingers
        const f1 = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.012, 0.14, 6), twigMat);
        f1.position.set(side * 0.49, 0.01, 0.105);
        f1.rotation.set(0.1, 0, side * -1.0);
        const f2 = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.011, 0.13, 6), twigMat);
        f2.position.set(side * 0.49, -0.07, 0.085);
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
      const broomGroup = new THREE.Group();
      broomGroup.position.set(0.66, 0.02, 0.12);
      broomGroup.rotation.z = 0.08;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.022, 1.58, 8), twigMat);
      pole.position.y = 0.79;
      const strawMat = new THREE.MeshStandardMaterial({ color: 0xc2984e, roughness: 0.94 });
      const brush = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.36, 14), strawMat);
      brush.position.y = 0.18;
      const twine = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.014, 6, 14), coalMat);
      twine.rotation.x = Math.PI / 2;
      twine.position.y = 0.33;
      broomGroup.add(pole, brush, twine);
      bodyPivot.add(broomGroup);
    } else if (state.arms === 'lantern') {
      buildGnarledArm(-1, false);
      buildGnarledArm(1, false);
      // Warm glowing antique brass storm lantern suspended from the snowman's right twig hand!
      const pivot = new THREE.Group();
      pivot.position.set(0.74, 0.94, 0.11);
      const handle = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.007, 6, 12, Math.PI), brassMat);
      handle.position.y = -0.02;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.075, 8), brassMat);
      roof.position.y = -0.07;
      const glassMat = new THREE.MeshStandardMaterial({
        color: 0xffebb2,
        emissive: 0xffa634,
        emissiveIntensity: 2.1,
        roughness: 0.14,
      });
      const lanternGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.056, 0.15, 8), glassMat);
      lanternGlass.position.y = -0.175;
      const bottomCap = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.082, 0.036, 8), brassMat);
      bottomCap.position.y = -0.265;
      // 4 thin brass corner struts
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + Math.PI / 4;
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.16, 5), brassMat);
        strut.position.set(Math.cos(a) * 0.066, -0.175, Math.sin(a) * 0.066);
        pivot.add(strut);
      }
      pivot.add(handle, roof, lanternGlass, bottomCap);
      bodyPivot.add(pivot);
      lanternSwingPivot = pivot;
    } else {
      buildGnarledArm(-1, false);
      buildGnarledArm(1, false);
    }

    // Steaming ceramic mug of hot cocoa held in left hand
    if (state.accessory === 'cocoa') {
      const mugGroup = new THREE.Group();
      mugGroup.position.set(-0.74, 0.96, 0.12);
      const mugMat = new THREE.MeshStandardMaterial({ color: 0xa62632, roughness: 0.32 });
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.056, 0.115, 14), mugMat);
      const mugHandle = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.009, 6, 12), mugMat);
      mugHandle.position.set(-0.06, 0, 0);
      const cocoa = new THREE.Mesh(
        new THREE.CylinderGeometry(0.056, 0.056, 0.01, 12),
        new THREE.MeshStandardMaterial({ color: 0x3b2114, roughness: 0.4 }),
      );
      cocoa.position.y = 0.05;
      const marshMat = new THREE.MeshStandardMaterial({ color: 0xfbf6ee, roughness: 0.85 });
      const m1 = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.018, 8), marshMat);
      m1.position.set(-0.016, 0.06, 0.01);
      const m2 = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.018, 8), marshMat);
      m2.position.set(0.018, 0.06, -0.012);
      mugGroup.add(cup, mugHandle, cocoa, m1, m2);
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

    // Richly draped knitted or plaid scarf with front knot & fringed tassels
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

      const neckWrap = new THREE.Mesh(new THREE.TorusGeometry(0.222, 0.056, 12, 24), scarfMat);
      neckWrap.rotation.x = Math.PI / 2;
      neckWrap.position.y = 1.20;
      bodyPivot.add(neckWrap);

      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), scarfMat);
      knot.scale.set(1.15, 0.85, 0.95);
      knot.position.set(0.09, 1.18, 0.22);
      bodyPivot.add(knot);

      // Primary draped tail with stripe & individual fringe tassels
      const tailGroup = new THREE.Group();
      tailGroup.position.set(0.13, 1.16, 0.22);
      tailGroup.rotation.set(-0.24, 0.24, -0.14);
      const tailMain = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.36, 0.036), scarfMat);
      tailMain.position.y = -0.17;
      const tailStripe = new THREE.Mesh(new THREE.BoxGeometry(0.118, 0.044, 0.039), stripeMat);
      tailStripe.position.y = -0.27;
      tailGroup.add(tailMain, tailStripe);
      for (let f = -2; f <= 2; f++) {
        const tassel = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.055, 5), stripeMat);
        tassel.position.set(f * 0.022, -0.37, 0);
        tailGroup.add(tassel);
      }
      bodyPivot.add(tailGroup);
    }

    // Face: Eyes, optional vintage brass spectacles, smile & rosy cheeks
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
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 10), eyeMat);
        eye.position.set(sx * 0.084, 0.054, 0.21);
        const glint = new THREE.Mesh(new THREE.SphereGeometry(0.009, 6, 6), glintMat);
        glint.position.set(sx * 0.084 + 0.01, 0.064, 0.234);
        faceGroup.add(eye, glint);
      }
      if (state.eyes === 'glasses') {
        for (const sx of [-1, 1]) {
          const rim = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.007, 8, 18), brassMat);
          rim.position.set(sx * 0.084, 0.054, 0.242);
          faceGroup.add(rim);
        }
        const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.072, 6), brassMat);
        bridge.rotation.z = Math.PI / 2;
        bridge.position.set(0, 0.058, 0.242);
        faceGroup.add(bridge);
      }
    } else {
      for (const sx of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.DodecahedronGeometry(0.027, 0), coalMat);
        eye.position.set(sx * 0.084, 0.054, 0.21);
        faceGroup.add(eye);
      }
    }

    const smileCount = state.eyes === 'cheerful' ? 7 : 5;
    for (let i = 0; i < smileCount; i++) {
      const u = (i / (smileCount - 1)) * 2 - 1;
      const pebble = new THREE.Mesh(new THREE.SphereGeometry(0.014, 7, 7), coalMat);
      pebble.position.set(u * 0.096, -0.074 + u * u * 0.036, 0.218 - Math.abs(u) * 0.024);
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
        const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 8), blushMat);
        cheek.scale.set(1.2, 0.72, 0.32);
        cheek.position.set(sx * 0.128, -0.004, 0.195);
        cheek.rotation.y = sx * 0.42;
        faceGroup.add(cheek);
      }
    }

    // Nose
    if (state.nose === 'carrot') {
      const carrotMat = new THREE.MeshStandardMaterial({ color: 0xe46b20, roughness: 0.72 });
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.22, 12), carrotMat);
      nose.rotation.x = Math.PI / 2 + 0.08;
      nose.position.set(0, 0.008, 0.30);
      faceGroup.add(nose);
    } else if (state.nose === 'twig') {
      const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.018, 0.135, 8), twigMat);
      nose.rotation.x = Math.PI / 2 - 0.12;
      nose.position.set(0, 0.012, 0.27);
      faceGroup.add(nose);
    } else {
      const noseBtn = new THREE.Mesh(
        new THREE.CylinderGeometry(0.027, 0.027, 0.022, 10),
        new THREE.MeshStandardMaterial({ color: 0xb93c36, roughness: 0.45 }),
      );
      noseBtn.rotation.x = Math.PI / 2;
      noseBtn.position.set(0, 0.006, 0.232);
      faceGroup.add(noseBtn);
    }

    bodyPivot.add(faceGroup);

    // 6 Detailed Sculpted Hats
    if (state.hat !== 'none') {
      const hatGroup = new THREE.Group();
      hatGroup.position.set(0, headY + 0.188, 0);
      const hatColor = new THREE.Color(state.hatColor);

      if (state.hat === 'tophat') {
        const feltMat = new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.84 });
        const bandMat = new THREE.MeshStandardMaterial({ color: 0xb42430, roughness: 0.46 });
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.30, 0.028, 22), feltMat);
        const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.178, 0.29, 22), feltMat);
        crown.position.y = 0.155;
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.184, 0.182, 0.058, 22), bandMat);
        band.position.y = 0.05;
        hatGroup.rotation.set(-0.06, 0, -0.09);
        hatGroup.add(brim, crown, band);
        addHollySprig(hatGroup, [0.14, 0.06, 0.15], 0.95);
      } else if (state.hat === 'bucket') {
        const metalMat = new THREE.MeshStandardMaterial({
          color: hatColor.clone().lerp(new THREE.Color(0x98a2ae), 0.38),
          metalness: 0.58,
          roughness: 0.36,
        });
        const pail = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.225, 0.29, 18), metalMat);
        pail.position.y = 0.135;
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.226, 0.016, 8, 20), metalMat);
        rim.rotation.x = Math.PI / 2;
        const bail = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.008, 6, 18, Math.PI), metalMat);
        bail.position.y = 0.04;
        bail.rotation.x = 0.85;
        hatGroup.rotation.set(-0.08, 0.1, 0.24);
        hatGroup.add(pail, rim, bail);
      } else if (state.hat === 'beanie') {
        const knitMat = new THREE.MeshStandardMaterial({
          color: hatColor,
          roughness: 0.9,
          bumpMap: getKnitFabricTexture(),
          bumpScale: 0.015,
        });
        const cuffMat = new THREE.MeshStandardMaterial({ color: 0xf2e9da, roughness: 0.92 });
        const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.208, 0.052, 10, 20), cuffMat);
        cuff.rotation.x = Math.PI / 2;
        cuff.position.y = 0.015;
        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(0.22, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
          knitMat,
        );
        dome.scale.set(1, 1.15, 1);
        const pom = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 10), cuffMat);
        pom.position.y = 0.275;
        hatGroup.rotation.set(-0.1, 0, -0.08);
        hatGroup.add(cuff, dome, pom);
      } else if (state.hat === 'santa') {
        const velvetMat = new THREE.MeshStandardMaterial({
          color: state.hatColor === '#242028' ? 0xb5222c : hatColor,
          roughness: 0.84,
        });
        const furMat = new THREE.MeshStandardMaterial({ color: 0xf8f5ef, roughness: 0.96 });
        const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.214, 0.056, 10, 20), furMat);
        cuff.rotation.x = Math.PI / 2;
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.44, 18), velvetMat);
        cone.position.set(0.04, 0.195, -0.03);
        cone.rotation.set(-0.22, 0, -0.34);
        const pom = new THREE.Mesh(new THREE.SphereGeometry(0.066, 10, 10), furMat);
        pom.position.set(0.17, 0.37, -0.10);
        hatGroup.add(cuff, cone, pom);
        addHollySprig(hatGroup, [-0.14, 0.02, 0.20], 0.9);
      } else if (state.hat === 'ushanka') {
        // Authentic cozy winter fur-lined earflap hat (ушанка) with plush rounded fur panels
        const crownMat = new THREE.MeshStandardMaterial({
          color: hatColor,
          roughness: 0.86,
        });
        const furMat = new THREE.MeshStandardMaterial({
          color: 0xd9ceba,
          roughness: 0.96,
          ...(useBump ? { bumpMap: getSnowSurfaceTexture(), bumpScale: 0.015 } : {}),
        });
        const crown = new THREE.Mesh(
          new THREE.SphereGeometry(0.228, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
          crownMat,
        );
        crown.scale.set(1.03, 1.0, 1.04);
        // Rounded plush fur brow cuff hugging the forehead
        const frontFur = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 10), furMat);
        frontFur.scale.set(1.22, 0.56, 0.46);
        frontFur.position.set(0, 0.078, 0.195);
        // Soft fur collar wrapping around the back brim
        const backCuff = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.044, 8, 18, Math.PI), furMat);
        backCuff.rotation.set(Math.PI / 2, 0, Math.PI);
        backCuff.position.y = 0.01;
        // Rounded fur earflaps hugging gently against the snowman's cheeks
        for (const sx of [-1, 1]) {
          const flap = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.14, 6, 10), furMat);
          flap.scale.set(0.72, 1.0, 1.15);
          flap.position.set(sx * 0.212, -0.058, 0.025);
          flap.rotation.z = sx * 0.12;
          hatGroup.add(flap);
        }
        hatGroup.rotation.set(-0.08, 0, 0);
        hatGroup.add(crown, frontFur, backCuff);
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
    color: 0xf0f4fb,
    roughness: 0.93,
    metalness: 0.01,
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
