import * as THREE from 'three';
import {
  computeCurtainPanelMetrics,
  evaluateCurtainVertex,
  type CurtainLayoutSpec,
  type CurtainSide,
} from './curtainMath';

export interface WindowCurtainMaterials {
  curtainMat: THREE.MeshStandardMaterial;
  tulleMat: THREE.MeshStandardMaterial;
  brassMat: THREE.MeshStandardMaterial;
  goldCordMat: THREE.MeshStandardMaterial;
  darkGoldMat: THREE.MeshStandardMaterial;
}

export interface WindowCurtainAssemblyOptions {
  windowLeftX: number;
  windowRightX: number;
  windowTopY: number;
  wallFrontZ: number;
  rodZ: number;
  drapeZ: number;
  tulleZ: number;
  layout: CurtainLayoutSpec;
  leftTulleWidth?: number;
  rightTulleWidth?: number;
  materials: WindowCurtainMaterials;
}

export interface WindowCurtainAssembly {
  group: THREE.Group;
  hitMeshes: THREE.Mesh[];
  applyCloseFactor: (closeFactor: number, swayOffset: number) => void;
  disposables: Array<{ dispose: () => void }>;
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
  layout: CurtainLayoutSpec,
  material: THREE.Material,
): {
  mesh: THREE.Mesh;
  geometry: THREE.BufferGeometry;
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
    // Remap texture UVs so embroidered gold border (u -> 1) always faces the window center
    uvAttr.setXY(i, u, rawV);
  }
  uvAttr.needsUpdate = true;

  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  mesh.frustumCulled = false;

  const updateDeform = (closeFactor: number, swayOffset: number) => {
    const metrics = computeCurtainPanelMetrics(side, closeFactor, windowLeftX, windowRightX, layout);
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
  return { mesh, geometry: geo, updateDeform };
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
    const wave = Math.sin(u * Math.PI * 8.5 + (side === -1 ? 0.4 : 2.1)) * 0.022 * (0.45 + 0.55 * v);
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

  const rosette = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.036, 0.036, 0.022, 14)),
    goldMat,
  );
  rosette.rotation.x = Math.PI / 2;
  rosette.position.set(0, 0.02, -0.05);
  group.add(rosette);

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
 * Assembles a complete ornate window curtain suite (antique-brass rod, stepped finial orbs,
 * wall mounting brackets, sliding brass rings, sheer ivory tulle under-curtains, interactive
 * pleated plum-velvet jacquard drapes, and braided golden tiebacks with tassels).
 */
export function createWindowCurtainAssembly(
  options: WindowCurtainAssemblyOptions,
): WindowCurtainAssembly {
  const {
    windowLeftX,
    windowRightX,
    windowTopY,
    wallFrontZ,
    rodZ,
    drapeZ,
    tulleZ,
    layout,
    leftTulleWidth = 0.72,
    rightTulleWidth = 0.72,
    materials,
  } = options;

  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };

  // 1. Ornate antique-brass curtain rod, stepped finial orbs & wall-mounting brackets
  const rodY = windowTopY + 0.22;
  const rodLeftX = windowLeftX - layout.leftOuterMargin - 0.14;
  const rodRightX = windowRightX + layout.rightOuterMargin + 0.14;
  const rodLen = rodRightX - rodLeftX;

  const curtainRod = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.026, 0.026, rodLen, 16)),
    materials.brassMat,
  );
  curtainRod.rotation.z = Math.PI / 2;
  curtainRod.position.set((rodLeftX + rodRightX) * 0.5, rodY, rodZ);
  group.add(curtainRod);

  const finialOrbGeo = trackGeo(new THREE.SphereGeometry(0.056, 14, 12));
  const finialCollarGeo = trackGeo(new THREE.CylinderGeometry(0.038, 0.034, 0.045, 14));
  const bracketArmGeo = trackGeo(new THREE.BoxGeometry(0.036, 0.038, Math.abs(rodZ - wallFrontZ) + 0.04));
  const bracketPlateGeo = trackGeo(new THREE.CylinderGeometry(0.048, 0.048, 0.018, 14));

  for (const side of [-1, 1] as const) {
    const fx = side === -1 ? rodLeftX : rodRightX;
    const collar = new THREE.Mesh(finialCollarGeo, materials.brassMat);
    collar.rotation.z = Math.PI / 2;
    collar.position.set(fx + side * 0.02, rodY, rodZ);
    group.add(collar);

    const orb = new THREE.Mesh(finialOrbGeo, materials.brassMat);
    orb.position.set(fx + side * 0.075, rodY, rodZ);
    group.add(orb);

    const bx = side === -1 ? windowLeftX - 0.22 : windowRightX + 0.22;
    const arm = new THREE.Mesh(bracketArmGeo, materials.darkGoldMat);
    arm.position.set(bx, rodY, (rodZ + wallFrontZ) * 0.5);
    group.add(arm);

    const plate = new THREE.Mesh(bracketPlateGeo, materials.brassMat);
    plate.rotation.x = Math.PI / 2;
    plate.position.set(bx, rodY, wallFrontZ + 0.01);
    group.add(plate);
  }

  // 2. Translucent ivory sheer tulle under-curtains flanking the outer edges behind the velvet drapes
  const curtainH = rodY - 0.04;
  const curtainCenterY = curtainH * 0.5 + 0.02;

  const leftTulle = createSheerTulleMesh(leftTulleWidth, curtainH - 0.02, -1, materials.tulleMat);
  trackGeo(leftTulle.geometry);
  leftTulle.position.set(windowLeftX + 0.06, curtainCenterY, tulleZ);
  group.add(leftTulle);

  const rightTulle = createSheerTulleMesh(rightTulleWidth, curtainH - 0.02, 1, materials.tulleMat);
  trackGeo(rightTulle.geometry);
  rightTulle.position.set(windowRightX - 0.06, curtainCenterY, tulleZ);
  group.add(rightTulle);

  // 3. Interactive pleated embroidered plum-velvet jacquard drapes
  const leftDrape = createDynamicCurtainMesh(
    -1,
    curtainH,
    windowLeftX,
    windowRightX,
    layout,
    materials.curtainMat,
  );
  trackGeo(leftDrape.geometry);
  leftDrape.mesh.position.y = curtainCenterY;
  leftDrape.mesh.position.z = drapeZ;
  leftDrape.mesh.userData.isCurtain = true;
  group.add(leftDrape.mesh);

  const rightDrape = createDynamicCurtainMesh(
    1,
    curtainH,
    windowLeftX,
    windowRightX,
    layout,
    materials.curtainMat,
  );
  trackGeo(rightDrape.geometry);
  rightDrape.mesh.position.y = curtainCenterY;
  rightDrape.mesh.position.z = drapeZ;
  rightDrape.mesh.userData.isCurtain = true;
  group.add(rightDrape.mesh);

  // 4. Sliding antique-brass curtain rings riding along the rod in lockstep with each drape
  const ringGeo = trackGeo(new THREE.TorusGeometry(0.042, 0.0095, 8, 16));
  const leftRings: THREE.Mesh[] = [];
  const rightRings: THREE.Mesh[] = [];
  for (let i = 0; i < layout.ringCount; i++) {
    const lr = new THREE.Mesh(ringGeo, materials.brassMat);
    lr.rotation.y = Math.PI / 2;
    lr.position.set(0, rodY - 0.012, rodZ);
    group.add(lr);
    leftRings.push(lr);

    const rr = new THREE.Mesh(ringGeo, materials.brassMat);
    rr.rotation.y = Math.PI / 2;
    rr.position.set(0, rodY - 0.012, rodZ);
    group.add(rr);
    rightRings.push(rr);
  }

  // 5. Braided antique-gold tiebacks with hanging tassels cinching each open curtain waist
  const tiebackY = curtainCenterY - curtainH * 0.08;
  const leftTieback = createGoldTiebackOrnament(-1, materials.goldCordMat, materials.darkGoldMat, trackGeo);
  leftTieback.position.set(windowLeftX - layout.leftOuterMargin + 0.03, tiebackY, drapeZ);
  group.add(leftTieback);

  const rightTieback = createGoldTiebackOrnament(1, materials.goldCordMat, materials.darkGoldMat, trackGeo);
  rightTieback.position.set(windowRightX + layout.rightOuterMargin - 0.03, tiebackY, drapeZ);
  group.add(rightTieback);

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

  const applyCloseFactor = (closeFactor: number, swayOffset: number) => {
    const leftM = leftDrape.updateDeform(closeFactor, swayOffset);
    const rightM = rightDrape.updateDeform(closeFactor, -swayOffset);
    syncRingsAndTiebacks(leftM, rightM, closeFactor);
  };

  applyCloseFactor(0, 0);

  return {
    group,
    hitMeshes: [leftDrape.mesh, rightDrape.mesh],
    applyCloseFactor,
    disposables,
  };
}
