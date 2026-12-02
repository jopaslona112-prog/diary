import * as THREE from 'three';
import { BOOK_DIMENSIONS, computeBookStackMetrics } from './bookMath';
import type { BookPBRTextureBundle } from './bookPbrTextures';
import {
  BOOK_REALISM_PROFILE,
  computeRibbonSwayOffset,
  computeSignatureBundleOffsets,
  evaluateArchedBlockProfile,
  evaluateSwallowtailNotch,
} from './bookRealismMath';

export interface BookHardware {
  spineGroup: THREE.Group;
  spinePivot: THREE.Group;
  spineBaseThickness: number;
  gutterShadowMesh: THREE.Mesh;
  leftBlock: THREE.Mesh;
  rightBlock: THREE.Mesh;
  ribbonMesh: THREE.Mesh;
  blockBaseHeight: number;
  updatePageBlocks: (
    leftVisible: boolean,
    leftBottomY: number,
    leftHeight: number,
    rightVisible: boolean,
    rightBottomY: number,
    rightHeight: number,
    openFactor: number,
  ) => void;
  updateRibbonSway: (elapsedSec: number, impulseEnergy: number) => void;
}

const BLOCK_SEG_X = 16;

/**
 * Builds a C-profile curved book spine mesh spanning y in [-halfH, +halfH] at x = 0,
 * bulging smoothly outward to x = -bulge, and extending along z in [-coverH/2, +coverH/2].
 */
function createCurvedSpineGeometry(
  halfH: number,
  bulge: number,
  coverH: number,
  segments: number = 22,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const theta = (t - 0.5) * Math.PI;
    const x = -Math.cos(theta) * bulge;
    const y = Math.sin(theta) * halfH;

    const dxdt = Math.sin(theta) * bulge;
    const dydt = Math.cos(theta) * halfH;
    let nx = -dydt;
    let ny = dxdt;
    const nLen = Math.hypot(nx, ny) || 1;
    nx /= nLen;
    ny /= nLen;

    positions.push(x, y, -coverH * 0.5, x, y, coverH * 0.5);
    normals.push(nx, ny, 0, nx, ny, 0);
    uvs.push(1 - t, 0, 1 - t, 1);

    if (i < segments) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

function createCurvedBandGeometry(
  halfH: number,
  bulge: number,
  tubeRadius: number,
  radialSegs: number = 10,
  tubularSegs: number = 20,
): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const theta = (t - 0.5) * Math.PI;
    pts.push(new THREE.Vector3(-Math.cos(theta) * bulge, Math.sin(theta) * halfH, 0));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, tubularSegs, tubeRadius, radialSegs, false);
}

/**
 * Creates a deformable arched-top page block BufferGeometry with separate material groups
 * (0 = stratified page edges on head/tail/fore-edge/spine, 1 = matte cream top/bottom).
 */
function createArchedPageBlockGeometry(blockW: number, blockD: number, sideSign: 1 | -1): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  // Layout:
  // Group 1 (top + bottom): 2 * (BLOCK_SEG_X + 1) * 2 verts
  // Group 0 (front +Z edge, back -Z edge, outer fore-edge, inner spine-edge)
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const pushVert = (x: number, y: number, z: number, u: number, v: number): number => {
    const idx = positions.length / 3;
    positions.push(x, y, z);
    uvs.push(u, v);
    return idx;
  };

  // Helper to record quad with outward winding
  const pushQuad = (a: number, b: number, c: number, d: number) => {
    indices.push(a, b, c, a, c, d);
  };

  const halfD = blockD * 0.5;
  const xStart = sideSign * 0.015;
  const xAt = (u: number) => xStart + sideSign * u * blockW;

  // --- Group 0: Stratified Edge Faces ---
  const edgeIndexStart = indices.length;

  // 1) Tail edge (+Z)
  const tailBot: number[] = [];
  const tailTop: number[] = [];
  for (let i = 0; i <= BLOCK_SEG_X; i++) {
    const u = i / BLOCK_SEG_X;
    const x = xAt(u);
    tailBot.push(pushVert(x, 0, halfD, u, 0));
    tailTop.push(pushVert(x, 1, halfD, u, 1));
  }
  for (let i = 0; i < BLOCK_SEG_X; i++) {
    if (sideSign === 1) {
      pushQuad(tailBot[i], tailBot[i + 1], tailTop[i + 1], tailTop[i]);
    } else {
      pushQuad(tailBot[i + 1], tailBot[i], tailTop[i], tailTop[i + 1]);
    }
  }

  // 2) Head edge (-Z)
  const headBot: number[] = [];
  const headTop: number[] = [];
  for (let i = 0; i <= BLOCK_SEG_X; i++) {
    const u = i / BLOCK_SEG_X;
    const x = xAt(u);
    headBot.push(pushVert(x, 0, -halfD, u, 0));
    headTop.push(pushVert(x, 1, -halfD, u, 1));
  }
  for (let i = 0; i < BLOCK_SEG_X; i++) {
    if (sideSign === 1) {
      pushQuad(headBot[i + 1], headBot[i], headTop[i], headTop[i + 1]);
    } else {
      pushQuad(headBot[i], headBot[i + 1], headTop[i + 1], headTop[i]);
    }
  }

  // 3) Outer fore-edge (u = 1)
  const fx = xAt(1);
  const f0 = pushVert(fx, 0, -halfD, 0, 0);
  const f1 = pushVert(fx, 0, halfD, 1, 0);
  const f2 = pushVert(fx, 1, halfD, 1, 1);
  const f3 = pushVert(fx, 1, -halfD, 0, 1);
  if (sideSign === 1) {
    pushQuad(f1, f0, f3, f2);
  } else {
    pushQuad(f0, f1, f2, f3);
  }

  // 4) Inner spine edge (u = 0)
  const sx = xAt(0);
  const s0 = pushVert(sx, 0, -halfD, 0, 0);
  const s1 = pushVert(sx, 0, halfD, 1, 0);
  const s2 = pushVert(sx, 1, halfD, 1, 1);
  const s3 = pushVert(sx, 1, -halfD, 0, 1);
  if (sideSign === 1) {
    pushQuad(s0, s1, s2, s3);
  } else {
    pushQuad(s1, s0, s3, s2);
  }

  const edgeIndexCount = indices.length - edgeIndexStart;

  // --- Group 1: Top arched surface & bottom flat surface ---
  const capIndexStart = indices.length;

  const topNegZ: number[] = [];
  const topPosZ: number[] = [];
  for (let i = 0; i <= BLOCK_SEG_X; i++) {
    const u = i / BLOCK_SEG_X;
    const x = xAt(u);
    topNegZ.push(pushVert(x, 1, -halfD, u, 0));
    topPosZ.push(pushVert(x, 1, halfD, u, 1));
  }
  for (let i = 0; i < BLOCK_SEG_X; i++) {
    if (sideSign === 1) {
      pushQuad(topPosZ[i], topPosZ[i + 1], topNegZ[i + 1], topNegZ[i]);
    } else {
      pushQuad(topPosZ[i + 1], topPosZ[i], topNegZ[i], topNegZ[i + 1]);
    }
  }

  const botNegZ: number[] = [];
  const botPosZ: number[] = [];
  for (let i = 0; i <= BLOCK_SEG_X; i++) {
    const u = i / BLOCK_SEG_X;
    const x = xAt(u);
    botNegZ.push(pushVert(x, 0, -halfD, u, 0));
    botPosZ.push(pushVert(x, 0, halfD, u, 1));
  }
  for (let i = 0; i < BLOCK_SEG_X; i++) {
    if (sideSign === 1) {
      pushQuad(botNegZ[i], botNegZ[i + 1], botPosZ[i + 1], botPosZ[i]);
    } else {
      pushQuad(botNegZ[i + 1], botNegZ[i], botPosZ[i], botPosZ[i + 1]);
    }
  }

  const capIndexCount = indices.length - capIndexStart;

  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.clearGroups();
  geo.addGroup(edgeIndexStart, edgeIndexCount, 0);
  geo.addGroup(capIndexStart, capIndexCount, 1);
  geo.computeVertexNormals();

  geo.userData = {
    blockW,
    blockD,
    sideSign,
    tailBot,
    tailTop,
    headBot,
    headTop,
    foreVerts: [f0, f1, f2, f3],
    spineVerts: [s0, s1, s2, s3],
    topNegZ,
    topPosZ,
    botNegZ,
    botPosZ,
  };

  return geo;
}

function syncArchedPageBlockGeometry(
  geo: THREE.BufferGeometry,
  bottomY: number,
  stackHeight: number,
  openFactor: number,
): void {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const meta = geo.userData as {
    blockW: number;
    sideSign: 1 | -1;
    tailBot: number[];
    tailTop: number[];
    headBot: number[];
    headTop: number[];
    foreVerts: number[];
    spineVerts: number[];
    topNegZ: number[];
    topPosZ: number[];
    botNegZ: number[];
    botPosZ: number[];
  };

  const { blockW, sideSign } = meta;
  const xStart = sideSign * 0.015;

  for (let i = 0; i <= BLOCK_SEG_X; i++) {
    const u = i / BLOCK_SEG_X;
    const { archRise, foreEdgeStep } = evaluateArchedBlockProfile(u, stackHeight, openFactor);
    const xTop = xStart + sideSign * u * blockW;
    // Slight realistic fore-edge shingling on lower pages while staying strictly inside cover
    const xBot = xStart + sideSign * (u * blockW + foreEdgeStep);
    const yTop = bottomY + stackHeight + archRise;

    pos.setX(meta.tailBot[i], xBot);
    pos.setY(meta.tailBot[i], bottomY);
    pos.setX(meta.tailTop[i], xTop);
    pos.setY(meta.tailTop[i], yTop);

    pos.setX(meta.headBot[i], xBot);
    pos.setY(meta.headBot[i], bottomY);
    pos.setX(meta.headTop[i], xTop);
    pos.setY(meta.headTop[i], yTop);

    pos.setX(meta.topNegZ[i], xTop);
    pos.setY(meta.topNegZ[i], yTop);
    pos.setX(meta.topPosZ[i], xTop);
    pos.setY(meta.topPosZ[i], yTop);

    pos.setX(meta.botNegZ[i], xBot);
    pos.setY(meta.botNegZ[i], bottomY);
    pos.setX(meta.botPosZ[i], xBot);
    pos.setY(meta.botPosZ[i], bottomY);
  }

  // Update fore-edge (u = 1)
  const foreProfile = evaluateArchedBlockProfile(1, stackHeight, openFactor);
  const foreXBot = xStart + sideSign * (blockW + foreProfile.foreEdgeStep);
  const foreXTop = xStart + sideSign * blockW;
  const foreYTop = bottomY + stackHeight + foreProfile.archRise;
  const [f0, f1, f2, f3] = meta.foreVerts;
  pos.setX(f0, foreXBot);
  pos.setY(f0, bottomY);
  pos.setX(f1, foreXBot);
  pos.setY(f1, bottomY);
  pos.setX(f2, foreXTop);
  pos.setY(f2, foreYTop);
  pos.setX(f3, foreXTop);
  pos.setY(f3, foreYTop);

  // Update inner spine edge (u = 0)
  const [s0, s1, s2, s3] = meta.spineVerts;
  pos.setY(s0, bottomY);
  pos.setY(s1, bottomY);
  pos.setY(s2, bottomY + stackHeight);
  pos.setY(s3, bottomY + stackHeight);

  pos.needsUpdate = true;
  geo.computeVertexNormals();
}

/**
 * Creates a soft dark gutter AO strip nestled along the open book crease.
 */
function createGutterShadowTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 32;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, 'rgba(12, 6, 16, 0)');
  grad.addColorStop(0.32, 'rgba(12, 6, 16, 0.34)');
  grad.addColorStop(0.5, 'rgba(8, 3, 12, 0.72)');
  grad.addColorStop(0.68, 'rgba(12, 6, 16, 0.34)');
  grad.addColorStop(1, 'rgba(12, 6, 16, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  return new THREE.CanvasTexture(canvas);
}

/**
 * Creates the composite hinged book spine (PBR plum linen C-shell with hot-stamped gold foil,
 * 5 raised binding hubs flanked by metallic gold fillets, woven two-tone silk headbands,
 * sewn signature bundles, arched stratified page blocks, and swallowtail satin ribbon).
 */
export function createBookHardware(pbr: BookPBRTextureBundle): BookHardware {
  const { pageWidth, pageHeight, coverOverhangZ, spineBulge } = BOOK_DIMENSIONS;
  const coverH = pageHeight + coverOverhangZ * 2;
  const baseMetrics = computeBookStackMetrics(6);
  const spineBaseThickness = baseMetrics.closedThickness;
  const halfH = spineBaseThickness * 0.5;

  const spineGroup = new THREE.Group();
  const spinePivot = new THREE.Group();
  spineGroup.add(spinePivot);

  // 1. Hinged curved spine outer shell with woven linen normal + hot-stamped gold foil PBR
  const spineMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: pbr.spineMap,
    normalMap: pbr.linenNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    metalnessMap: pbr.spineMetalness,
    metalness: 0.9,
    roughnessMap: pbr.spineRoughness,
    roughness: 1.0,
    sheen: 0.18,
    sheenRoughness: 0.85,
    sheenColor: new THREE.Color(0x6e418a),
    envMapIntensity: 0.68,
    side: THREE.DoubleSide,
  });

  const spineGeo = createCurvedSpineGeometry(halfH, spineBulge, coverH, 24);
  const spineShell = new THREE.Mesh(spineGeo, spineMat);
  spineShell.castShadow = true;
  spineShell.receiveShadow = true;
  spinePivot.add(spineShell);

  // 1b. Inner dark spine hollow lining (kraft/mull backing inside the curved backstrip)
  const hollowMat = new THREE.MeshStandardMaterial({
    color: 0x261231,
    roughness: 0.94,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const hollowGeo = createCurvedSpineGeometry(halfH * 0.88, spineBulge * 0.74, pageHeight + 0.02, 16);
  const hollowMesh = new THREE.Mesh(hollowGeo, hollowMat);
  spinePivot.add(hollowMesh);

  // 2. Five traditional raised binding hubs flanked by gleaming gold-foil fillet bands
  const ribMat = new THREE.MeshPhysicalMaterial({
    color: 0x3a144f,
    normalMap: pbr.linenNormal,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughnessMap: pbr.linenRoughness,
    roughness: 0.92,
    metalness: 0.04,
    sheen: 0.18,
    sheenRoughness: 0.85,
    sheenColor: new THREE.Color(0x6e418a),
    envMapIntensity: 0.3,
  });
  const goldFilletMat = new THREE.MeshPhysicalMaterial({
    color: 0xdfb966,
    metalness: 0.92,
    roughness: 0.22,
    clearcoat: 0.2,
    envMapIntensity: 1.15,
  });

  const ribGeo = createCurvedBandGeometry(halfH * 0.96, spineBulge + 0.006, 0.011, 10, 18);
  const filletGeo = createCurvedBandGeometry(halfH * 0.95, spineBulge + 0.0025, 0.0032, 6, 16);

  for (const normZ of BOOK_REALISM_PROFILE.hubNormalizedZ) {
    const rz = normZ * coverH;
    const rib = new THREE.Mesh(ribGeo, ribMat);
    rib.position.z = rz;
    rib.castShadow = true;
    spinePivot.add(rib);

    for (const dir of [-1, 1]) {
      const fillet = new THREE.Mesh(filletGeo, goldFilletMat);
      fillet.position.z = rz + dir * BOOK_REALISM_PROFILE.filletOffsetZ;
      spinePivot.add(fillet);
    }
  }

  // 3. Top & bottom woven two-tone silk headbands (каптал) + subtle sewn paper signatures (тетради)
  const headbandMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: pbr.headbandMap,
    roughness: 0.7,
    metalness: 0.04,
    sheen: 0.55,
    sheenRoughness: 0.48,
    sheenColor: new THREE.Color(0xf3e4be),
  });
  const headbandGeo = createCurvedBandGeometry(halfH * 0.72, spineBulge * 0.64, 0.016, 10, 16);
  const signatureMat = new THREE.MeshStandardMaterial({
    color: 0xe3d8c4,
    roughness: 0.92,
    metalness: 0.0,
  });
  const signatureOffsets = computeSignatureBundleOffsets(6);
  const sigGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.042, 8);
  sigGeo.rotateX(Math.PI / 2);

  for (const hz of [-pageHeight * 0.494, pageHeight * 0.494]) {
    const hb = new THREE.Mesh(headbandGeo, headbandMat);
    hb.position.z = hz;
    spinePivot.add(hb);

    // Sewn paper signatures nestled just inside each headband
    for (const sy of signatureOffsets) {
      const sig = new THREE.Mesh(sigGeo, signatureMat);
      sig.position.set(-spineBulge * 0.25, sy, hz * 0.985);
      spinePivot.add(sig);
    }
  }

  // 3b. Subtle open-book gutter shadow strip nestled along x = 0 beneath the open crease
  const gutterShadowMat = new THREE.MeshBasicMaterial({
    map: createGutterShadowTexture(),
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const gutterShadowMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.32, pageHeight - 0.04), gutterShadowMat);
  gutterShadowMesh.rotation.x = -Math.PI / 2;
  gutterShadowMesh.position.set(0, baseMetrics.bottomCoverTopY + 0.008, 0);
  spineGroup.add(gutterShadowMesh);

  // 4. Arched & Stratified Page Blocks with normal & roughness relief
  const edgeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: pbr.pageEdgeMap,
    normalMap: pbr.pageEdgeNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: pbr.pageEdgeRoughness,
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.16,
  });
  const blockTopMat = new THREE.MeshStandardMaterial({
    color: 0xeae2d3,
    normalMap: pbr.paperNormal,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.12,
  });

  const blockMaterials = [edgeMat, blockTopMat];
  const blockBaseHeight = 1.0;
  const blockW = pageWidth - 0.045;
  const blockD = pageHeight - 0.04;

  const rightBlockGeo = createArchedPageBlockGeometry(blockW, blockD, 1);
  const rightBlock = new THREE.Mesh(rightBlockGeo, blockMaterials);
  rightBlock.castShadow = true;
  rightBlock.receiveShadow = true;
  spineGroup.add(rightBlock);

  const leftBlockGeo = createArchedPageBlockGeometry(blockW, blockD, -1);
  const leftBlock = new THREE.Mesh(leftBlockGeo, blockMaterials);
  leftBlock.castShadow = true;
  leftBlock.receiveShadow = true;
  spineGroup.add(leftBlock);

  // 5. Woven Chartreuse Satin Ribbon Bookmark (Ляссе) with swallowtail V-notch & live ripple sway
  const ribbonWidth = 0.098;
  const ribbonSegs = 30;
  const ribbonAcross = 4; // 5 vertices across width so swallowtail V-notch forms cleanly
  const ribbonCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, 0.022, pageHeight * 0.46),
    new THREE.Vector3(0.06, 0.014, pageHeight * 0.54),
    new THREE.Vector3(0.26, 0.010, pageHeight * 0.62),
    new THREE.Vector3(0.50, 0.009, pageHeight * 0.68),
    new THREE.Vector3(0.70, 0.0085, pageHeight * 0.75),
  ]);

  const baseRibbonPts: Array<{
    p: THREE.Vector3;
    sideX: number;
    sideZ: number;
    tanX: number;
    tanZ: number;
    t: number;
  }> = [];
  for (let i = 0; i <= ribbonSegs; i++) {
    const t = i / ribbonSegs;
    const p = ribbonCurve.getPoint(t);
    const tangent = ribbonCurve.getTangent(t).normalize();
    baseRibbonPts.push({
      p,
      sideX: -tangent.z,
      sideZ: tangent.x,
      tanX: tangent.x,
      tanZ: tangent.z,
      t,
    });
  }

  const cols = ribbonAcross + 1;
  const ribbonPositions = new Float32Array((ribbonSegs + 1) * cols * 3);
  const ribbonUvs = new Float32Array((ribbonSegs + 1) * cols * 2);
  const ribbonIndices: number[] = [];

  for (let i = 0; i <= ribbonSegs; i++) {
    const t = i / ribbonSegs;
    for (let j = 0; j <= ribbonAcross; j++) {
      const s = j / ribbonAcross;
      const idx = i * cols + j;
      ribbonUvs[idx * 2] = s;
      ribbonUvs[idx * 2 + 1] = t;
    }
    if (i < ribbonSegs) {
      for (let j = 0; j < ribbonAcross; j++) {
        const a = i * cols + j;
        const b = a + 1;
        const c = a + cols;
        const d = c + 1;
        ribbonIndices.push(a, c, b, b, c, d);
      }
    }
  }

  const ribbonGeo = new THREE.BufferGeometry();
  ribbonGeo.setAttribute('position', new THREE.BufferAttribute(ribbonPositions, 3));
  ribbonGeo.setAttribute('uv', new THREE.BufferAttribute(ribbonUvs, 2));
  ribbonGeo.setIndex(ribbonIndices);

  const updateRibbonSway = (elapsedSec: number, impulseEnergy: number) => {
    const posAttr = ribbonGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i <= ribbonSegs; i++) {
      const sample = baseRibbonPts[i];
      const { dx, dy } = computeRibbonSwayOffset(sample.t, elapsedSec, impulseEnergy);
      // Slight gentle lateral arch across ribbon width for realistic fabric stiffness
      const isTail = i >= ribbonSegs - 2;
      const tailFactor = isTail ? (i - (ribbonSegs - 2)) / 2 : 0;

      for (let j = 0; j <= ribbonAcross; j++) {
        const s = j / ribbonAcross;
        const lateral = (s - 0.5) * ribbonWidth;
        const notchBack = tailFactor * evaluateSwallowtailNotch(s, 0.088);
        const crossArch = Math.sin(s * Math.PI) * 0.0028 * (1 - sample.t * 0.4);

        const vx = sample.p.x + sample.sideX * lateral - sample.tanX * notchBack + dx;
        const vy = sample.p.y + crossArch + dy;
        const vz = sample.p.z + sample.sideZ * lateral - sample.tanZ * notchBack;
        posAttr.setXYZ(i * cols + j, vx, vy, vz);
      }
    }
    posAttr.needsUpdate = true;
    ribbonGeo.computeVertexNormals();
  };

  updateRibbonSway(0, 0);

  const ribbonMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: pbr.ribbonMap,
    normalMap: pbr.ribbonNormal,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughness: 0.48,
    metalness: 0.04,
    sheen: 0.42,
    sheenRoughness: 0.45,
    sheenColor: new THREE.Color(0xa8cc4e),
    envMapIntensity: 0.36,
    side: THREE.DoubleSide,
  });

  const ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
  ribbonMesh.castShadow = true;
  ribbonMesh.receiveShadow = true;
  spineGroup.add(ribbonMesh);

  // Soft contact shadow directly underneath the ribbon tail to ground it on the dark walnut desk
  const shadowStripPositions = new Float32Array((ribbonSegs + 1) * 2 * 3);
  const shadowStripUvs = new Float32Array((ribbonSegs + 1) * 2 * 2);
  const shadowStripIndices: number[] = [];
  const shadowHalfW = ribbonWidth * 0.74;
  for (let i = 0; i <= ribbonSegs; i++) {
    const sample = baseRibbonPts[i];
    const leftIdx = i * 2;
    const rightIdx = leftIdx + 1;
    shadowStripPositions[leftIdx * 3] = sample.p.x - sample.sideX * shadowHalfW + 0.012;
    shadowStripPositions[leftIdx * 3 + 1] = 0.0066;
    shadowStripPositions[leftIdx * 3 + 2] = sample.p.z - sample.sideZ * shadowHalfW + 0.01;
    shadowStripPositions[rightIdx * 3] = sample.p.x + sample.sideX * shadowHalfW + 0.012;
    shadowStripPositions[rightIdx * 3 + 1] = 0.0066;
    shadowStripPositions[rightIdx * 3 + 2] = sample.p.z + sample.sideZ * shadowHalfW + 0.01;
    shadowStripUvs[leftIdx * 2] = 0;
    shadowStripUvs[leftIdx * 2 + 1] = sample.t;
    shadowStripUvs[rightIdx * 2] = 1;
    shadowStripUvs[rightIdx * 2 + 1] = sample.t;
    if (i < ribbonSegs) {
      shadowStripIndices.push(leftIdx, leftIdx + 2, rightIdx, rightIdx, leftIdx + 2, rightIdx + 2);
    }
  }
  const ribbonShadowGeo = new THREE.BufferGeometry();
  ribbonShadowGeo.setAttribute('position', new THREE.BufferAttribute(shadowStripPositions, 3));
  ribbonShadowGeo.setAttribute('uv', new THREE.BufferAttribute(shadowStripUvs, 2));
  ribbonShadowGeo.setIndex(shadowStripIndices);
  const ribbonShadowMat = new THREE.MeshBasicMaterial({
    map: createGutterShadowTexture(),
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const ribbonShadowMesh = new THREE.Mesh(ribbonShadowGeo, ribbonShadowMat);
  spineGroup.add(ribbonShadowMesh);

  let lastLeftH = -1;
  let lastLeftBot = -1;
  let lastRightH = -1;
  let lastRightBot = -1;
  let lastOpenF = -1;

  const updatePageBlocks = (
    leftVisible: boolean,
    leftBottomY: number,
    leftHeight: number,
    rightVisible: boolean,
    rightBottomY: number,
    rightHeight: number,
    openFactor: number,
  ) => {
    leftBlock.visible = leftVisible;
    rightBlock.visible = rightVisible;
    const openChanged = Math.abs(openFactor - lastOpenF) > 0.003;

    if (
      leftVisible &&
      (openChanged || Math.abs(leftHeight - lastLeftH) > 0.0005 || Math.abs(leftBottomY - lastLeftBot) > 0.0005)
    ) {
      syncArchedPageBlockGeometry(leftBlockGeo, leftBottomY, leftHeight, openFactor);
      lastLeftH = leftHeight;
      lastLeftBot = leftBottomY;
    }

    if (
      rightVisible &&
      (openChanged || Math.abs(rightHeight - lastRightH) > 0.0005 || Math.abs(rightBottomY - lastRightBot) > 0.0005)
    ) {
      syncArchedPageBlockGeometry(rightBlockGeo, rightBottomY, rightHeight, openFactor);
      lastRightH = rightHeight;
      lastRightBot = rightBottomY;
    }

    if (openChanged) lastOpenF = openFactor;
  };

  return {
    spineGroup,
    spinePivot,
    spineBaseThickness,
    gutterShadowMesh,
    leftBlock,
    rightBlock,
    ribbonMesh,
    blockBaseHeight,
    updatePageBlocks,
    updateRibbonSway,
  };
}

/**
 * Adds ornate sculpted brushed-brass wrap-around corner protectors with concave inner scallop,
 * beveled lip, and domed micro-rivets to a hardcover board mesh group.
 */
export function createBrassCornerGuards(
  coverW: number,
  coverH: number,
  thickness: number,
  pbr?: Pick<BookPBRTextureBundle, 'brassNormal' | 'brassRoughness'>,
): THREE.Group {
  const group = new THREE.Group();
  const brassMat = new THREE.MeshPhysicalMaterial({
    color: 0xc49844,
    metalness: 0.92,
    roughness: pbr ? 1.0 : 0.26,
    roughnessMap: pbr?.brassRoughness ?? null,
    normalMap: pbr?.brassNormal ?? null,
    normalScale: new THREE.Vector2(0.28, 0.28),
    clearcoat: 0.14,
    clearcoatRoughness: 0.32,
    envMapIntensity: 0.95,
  });

  const brassDarkMat = new THREE.MeshStandardMaterial({
    color: 0x8c6826,
    metalness: 0.88,
    roughness: 0.36,
  });

  // Sleek antique sheet-metal scalloped book corner matching the rounded board radius
  const size = 0.175;
  const cornerR = 0.024;
  const cornerShape = new THREE.Shape();
  cornerShape.moveTo(cornerR, 0);
  cornerShape.lineTo(size, 0);
  cornerShape.lineTo(size, 0.032);
  cornerShape.quadraticCurveTo(size * 0.42, size * 0.42, 0.032, size);
  cornerShape.lineTo(0, size);
  cornerShape.lineTo(0, cornerR);
  cornerShape.quadraticCurveTo(0, 0, cornerR, 0);
  cornerShape.closePath();

  const extrudeDepth = thickness + 0.004;
  const cornerGeo = new THREE.ExtrudeGeometry(cornerShape, {
    depth: extrudeDepth,
    bevelEnabled: true,
    bevelThickness: 0.0022,
    bevelSize: 0.002,
    bevelSegments: 2,
    curveSegments: 12,
  });
  cornerGeo.rotateX(Math.PI / 2);

  // Subtle domed brass micro-rivets on top & bottom faces
  const rivetGeo = new THREE.SphereGeometry(0.0065, 10, 8);
  rivetGeo.scale(1, 0.42, 1);

  const buildCornerAssembly = (): THREE.Group => {
    const cg = new THREE.Group();
    const plate = new THREE.Mesh(cornerGeo, brassMat);
    plate.castShadow = true;
    plate.receiveShadow = true;
    cg.add(plate);

    const rivetCoords: Array<[number, number]> = [
      [0.044, 0.044],
      [size * 0.72, 0.026],
      [0.026, size * 0.72],
    ];
    for (const [rx, rz] of rivetCoords) {
      const topRivet = new THREE.Mesh(rivetGeo, brassDarkMat);
      topRivet.position.set(rx, 0.0026, rz);
      cg.add(topRivet);

      const botRivet = new THREE.Mesh(rivetGeo, brassDarkMat);
      botRivet.position.set(rx, -extrudeDepth - 0.0026, rz);
      cg.add(botRivet);
    }
    return cg;
  };

  // Outer-top corner (u = 1, z = -coverH/2) seated flush with the rounded board
  const topCorner = buildCornerAssembly();
  topCorner.position.set(coverW + 0.001, extrudeDepth * 0.5, -coverH * 0.5 - 0.001);
  topCorner.rotation.y = -Math.PI / 2;
  group.add(topCorner);

  // Outer-bottom corner (u = 1, z = +coverH/2) seated flush with the rounded board
  const bottomCorner = buildCornerAssembly();
  bottomCorner.position.set(coverW + 0.001, extrudeDepth * 0.5, coverH * 0.5 + 0.001);
  bottomCorner.rotation.y = Math.PI;
  group.add(bottomCorner);

  return group;
}

/**
 * Composite 7-part 3D teal metal binder clip resting on the walnut desk (direct homage to Photo 5).
 * Pivoted at bottom-center (y = 0) so it sits flush on the table.
 */
export function createTealBinderClip(): THREE.Group {
  const group = new THREE.Group();

  const tealMat = new THREE.MeshStandardMaterial({
    color: 0x0f7589,
    roughness: 0.44,
    metalness: 0.46,
  });
  const darkTealMat = new THREE.MeshStandardMaterial({
    color: 0x094c5a,
    roughness: 0.52,
    metalness: 0.42,
  });
  const wireMat = new THREE.MeshStandardMaterial({
    color: 0xdce2e8,
    metalness: 0.92,
    roughness: 0.16,
  });

  // 1. Folded triangular spring-steel clip body
  const triShape = new THREE.Shape();
  triShape.moveTo(-0.22, 0.0);
  triShape.lineTo(0.22, 0.0);
  triShape.lineTo(0.11, 0.24);
  triShape.lineTo(-0.11, 0.24);
  triShape.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(triShape, {
    depth: 0.44,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 3,
  });
  bodyGeo.translate(0, 0, -0.22);
  const bodyMesh = new THREE.Mesh(bodyGeo, tealMat);
  bodyMesh.position.y = 0.012;
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  group.add(bodyMesh);

  // 2. Inner recessed dark steel mouth
  const innerGeo = new THREE.BoxGeometry(0.18, 0.16, 0.40);
  const innerMesh = new THREE.Mesh(innerGeo, darkTealMat);
  innerMesh.position.set(0, 0.11, 0);
  group.add(innerMesh);

  // 3. Two rolled clamp lip cylinders at the top edges
  const lipGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.45, 14);
  lipGeo.rotateX(Math.PI / 2);
  for (const lx of [-0.11, 0.11]) {
    const lip = new THREE.Mesh(lipGeo, tealMat);
    lip.position.set(lx, 0.24, 0);
    lip.castShadow = true;
    group.add(lip);
  }

  // 4. Two bent chrome wire handles folded back naturally
  const makeWireLoop = (sideSign: number): THREE.Mesh => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sideSign * 0.11, 0.24, -0.14),
      new THREE.Vector3(sideSign * 0.19, 0.28, -0.11),
      new THREE.Vector3(sideSign * 0.36, 0.22, -0.07),
      new THREE.Vector3(sideSign * 0.42, 0.12, 0.0),
      new THREE.Vector3(sideSign * 0.36, 0.22, 0.07),
      new THREE.Vector3(sideSign * 0.19, 0.28, 0.11),
      new THREE.Vector3(sideSign * 0.11, 0.24, 0.14),
    ]);
    const tubeGeo = new THREE.TubeGeometry(curve, 24, 0.012, 8, false);
    const wire = new THREE.Mesh(tubeGeo, wireMat);
    wire.castShadow = true;
    return wire;
  };

  group.add(makeWireLoop(-1));
  group.add(makeWireLoop(1));

  return group;
}

/**
 * Composite 6-part matte black gel pen resting on the desk (homage to the Berlingo pen in Photo 3).
 * Pivoted at bottom-center (y = 0) so it rests flush on the table.
 */
export function createGelPen(): THREE.Group {
  const group = new THREE.Group();
  const radius = 0.052;

  const matteBarrelMat = new THREE.MeshStandardMaterial({
    color: 0x1e1d20,
    roughness: 0.72,
    metalness: 0.08,
  });
  const rubberGripMat = new THREE.MeshStandardMaterial({
    color: 0x141416,
    roughness: 0.94,
    metalness: 0.02,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd9dde2,
    metalness: 0.92,
    roughness: 0.18,
  });
  const brassAccentMat = new THREE.MeshStandardMaterial({
    color: 0xc9a359,
    metalness: 0.85,
    roughness: 0.28,
  });

  // Main assembly centered along Z, elevated by radius so bottom touches y = 0
  const penBody = new THREE.Group();
  penBody.position.y = radius;

  // 1. Upper barrel
  const barrelGeo = new THREE.CylinderGeometry(radius, radius * 0.96, 1.32, 18);
  barrelGeo.rotateX(Math.PI / 2);
  const barrel = new THREE.Mesh(barrelGeo, matteBarrelMat);
  barrel.position.z = -0.22;
  barrel.castShadow = true;
  barrel.receiveShadow = true;
  penBody.add(barrel);

  // 2. Rubberized grip sleeve
  const gripGeo = new THREE.CylinderGeometry(radius * 1.03, radius * 0.94, 0.52, 18);
  gripGeo.rotateX(Math.PI / 2);
  const grip = new THREE.Mesh(gripGeo, rubberGripMat);
  grip.position.z = 0.68;
  grip.castShadow = true;
  penBody.add(grip);

  // 3. Center brass ring
  const ringGeo = new THREE.CylinderGeometry(radius * 1.05, radius * 1.05, 0.05, 18);
  ringGeo.rotateX(Math.PI / 2);
  const ring = new THREE.Mesh(ringGeo, brassAccentMat);
  ring.position.z = 0.42;
  penBody.add(ring);

  // 4. Tapered chrome nose cone + fine nib
  const coneGeo = new THREE.CylinderGeometry(radius * 0.92, 0.014, 0.28, 16);
  coneGeo.rotateX(Math.PI / 2);
  const cone = new THREE.Mesh(coneGeo, chromeMat);
  cone.position.z = 1.08;
  cone.castShadow = true;
  penBody.add(cone);

  const nibGeo = new THREE.CylinderGeometry(0.011, 0.006, 0.09, 10);
  nibGeo.rotateX(Math.PI / 2);
  const nib = new THREE.Mesh(nibGeo, chromeMat);
  nib.position.z = 1.25;
  penBody.add(nib);

  // 5. Rear click plunger
  const plungerGeo = new THREE.CylinderGeometry(radius * 0.62, radius * 0.72, 0.16, 14);
  plungerGeo.rotateX(Math.PI / 2);
  const plunger = new THREE.Mesh(plungerGeo, chromeMat);
  plunger.position.z = -0.95;
  penBody.add(plunger);

  // 6. Brushed metal pocket clip
  const clipGeo = new THREE.BoxGeometry(0.026, 0.022, 0.64);
  const clip = new THREE.Mesh(clipGeo, chromeMat);
  clip.position.set(0, radius + 0.018, -0.46);
  clip.castShadow = true;
  penBody.add(clip);

  group.add(penBody);
  return group;
}
