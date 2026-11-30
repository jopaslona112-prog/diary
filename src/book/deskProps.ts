import * as THREE from 'three';
import { BOOK_DIMENSIONS, computeBookStackMetrics } from './bookMath';

export interface BookHardware {
  spineGroup: THREE.Group;
  spinePivot: THREE.Group;
  spineBaseThickness: number;
  leftBlock: THREE.Mesh;
  rightBlock: THREE.Mesh;
  ribbonMesh: THREE.Mesh;
  blockBaseHeight: number;
}

/**
 * Builds a C-profile curved book spine mesh spanning y in [-halfH, +halfH] at x = 0,
 * bulging smoothly outward to x = -bulge, and extending along z in [-coverH/2, +coverH/2].
 * Rotating this pivot by 0 (closed front), +PI/2 (open), or +PI (closed back)
 * seals the hardcover binding seamlessly in every book state.
 */
function createCurvedSpineGeometry(
  halfH: number,
  bulge: number,
  coverH: number,
  segments: number = 18,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments; // 0 = bottom (-halfH), 1 = top (+halfH)
    const theta = (t - 0.5) * Math.PI; // -PI/2 .. +PI/2
    const x = -Math.cos(theta) * bulge;
    const y = Math.sin(theta) * halfH;

    // Outward normal along the C-curve
    const dxdt = Math.sin(theta) * bulge;
    const dydt = Math.cos(theta) * halfH;
    let nx = -dydt;
    let ny = dxdt;
    const nLen = Math.hypot(nx, ny) || 1;
    nx /= nLen;
    ny /= nLen;

    // Top-Z and Bottom-Z vertices (u = 1 - t puts letter tops toward +Y when viewed from -X)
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
  radialSegs: number = 8,
  tubularSegs: number = 18,
): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const theta = (t - 0.5) * Math.PI;
    pts.push(new THREE.Vector3(-Math.cos(theta) * bulge, Math.sin(theta) * halfH, 0));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, tubularSegs, tubeRadius, radialSegs, false);
}

/**
 * Creates the composite hinged book spine (plum linen C-shell, raised binding bands,
 * woven cream silk headbands, dynamic stacked page blocks, and satin ribbon bookmark).
 */
export function createBookHardware(
  spineTexture: THREE.Texture,
  linenBump: THREE.Texture,
  pageEdgeTexture: THREE.Texture,
): BookHardware {
  const { pageWidth, pageHeight, coverOverhangZ, spineBulge } = BOOK_DIMENSIONS;
  const coverH = pageHeight + coverOverhangZ * 2;
  const baseMetrics = computeBookStackMetrics(5);
  const spineBaseThickness = baseMetrics.closedThickness;
  const halfH = spineBaseThickness * 0.5;

  const spineGroup = new THREE.Group();
  const spinePivot = new THREE.Group();
  spineGroup.add(spinePivot);

  // 1. Hinged curved spine outer shell (seals both covers when closed, tucks under gutter when open)
  const spineMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: spineTexture,
    bumpMap: linenBump,
    bumpScale: 0.015,
    roughness: 0.86,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });

  const spineGeo = createCurvedSpineGeometry(halfH, spineBulge, coverH, 20);
  const spineShell = new THREE.Mesh(spineGeo, spineMat);
  spineShell.castShadow = true;
  spineShell.receiveShadow = true;
  spinePivot.add(spineShell);

  // 2. Raised binding ribs along the spine (tactile bookbinding detail)
  const ribMat = new THREE.MeshStandardMaterial({
    color: 0x4b1d63,
    bumpMap: linenBump,
    bumpScale: 0.012,
    roughness: 0.82,
    metalness: 0.06,
  });
  const ribGeo = createCurvedBandGeometry(halfH * 0.96, spineBulge + 0.005, 0.009, 8, 16);
  for (const rz of [-coverH * 0.34, -coverH * 0.12, coverH * 0.12, coverH * 0.34]) {
    const rib = new THREE.Mesh(ribGeo, ribMat);
    rib.position.z = rz;
    spinePivot.add(rib);
  }

  // 3. Top & bottom woven silk headbands (каптал) tucked inside cover overhang
  const headbandMat = new THREE.MeshStandardMaterial({
    color: 0xd9c9a3,
    roughness: 0.78,
    metalness: 0.05,
  });
  const headbandGeo = createCurvedBandGeometry(halfH * 0.68, spineBulge * 0.62, 0.014, 8, 14);
  for (const hz of [-pageHeight * 0.495, pageHeight * 0.495]) {
    const hb = new THREE.Mesh(headbandGeo, headbandMat);
    hb.position.z = hz;
    spinePivot.add(hb);
  }

  // 4. Stacked Page Blocks (inset inside paper width/height so edges never poke past covers)
  const edgeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: pageEdgeTexture,
    roughness: 0.88,
    metalness: 0.0,
  });
  const blockTopMat = new THREE.MeshStandardMaterial({
    color: 0xe9e1d2,
    roughness: 0.92,
    metalness: 0.0,
  });

  const blockMaterials = [edgeMat, edgeMat, blockTopMat, blockTopMat, edgeMat, edgeMat];
  const blockBaseHeight = 1.0; // Unit height scaled dynamically to exact cavity thickness
  const blockW = pageWidth - 0.04;
  const blockD = pageHeight - 0.04;
  const blockGeo = new THREE.BoxGeometry(blockW, blockBaseHeight, blockD);

  const rightBlock = new THREE.Mesh(blockGeo, blockMaterials);
  rightBlock.position.set(blockW * 0.5 + 0.015, baseMetrics.bottomCoverTopY + 0.02, 0);
  rightBlock.castShadow = true;
  rightBlock.receiveShadow = true;
  spineGroup.add(rightBlock);

  const leftBlock = new THREE.Mesh(blockGeo, blockMaterials);
  leftBlock.position.set(-(blockW * 0.5 + 0.015), baseMetrics.bottomCoverTopY + 0.02, 0);
  leftBlock.castShadow = true;
  leftBlock.receiveShadow = true;
  spineGroup.add(leftBlock);

  // 5. Chartreuse Satin Ribbon Bookmark emerging cleanly from the tail edge of the binding
  const ribbonWidth = 0.092;
  const ribbonSegs = 28;
  const ribbonCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, 0.022, pageHeight * 0.47),
    new THREE.Vector3(0.08, 0.016, pageHeight * 0.55),
    new THREE.Vector3(0.28, 0.013, pageHeight * 0.62),
    new THREE.Vector3(0.52, 0.012, pageHeight * 0.68),
    new THREE.Vector3(0.68, 0.011, pageHeight * 0.74),
  ]);

  const ribbonPositions: number[] = [];
  const ribbonIndices: number[] = [];
  const ribbonUvs: number[] = [];

  for (let i = 0; i <= ribbonSegs; i++) {
    const t = i / ribbonSegs;
    const p = ribbonCurve.getPoint(t);
    const tangent = ribbonCurve.getTangent(t).normalize();
    const sideX = -tangent.z;
    const sideZ = tangent.x;
    const taper = i === ribbonSegs ? 0.85 : 1.0;
    const halfW = ribbonWidth * 0.5 * taper;

    ribbonPositions.push(
      p.x - sideX * halfW,
      p.y,
      p.z - sideZ * halfW,
      p.x + sideX * halfW,
      p.y,
      p.z + sideZ * halfW,
    );
    ribbonUvs.push(0, t, 1, t);

    if (i < ribbonSegs) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      ribbonIndices.push(a, c, b, b, c, d);
    }
  }

  const ribbonGeo = new THREE.BufferGeometry();
  ribbonGeo.setAttribute('position', new THREE.Float32BufferAttribute(ribbonPositions, 3));
  ribbonGeo.setAttribute('uv', new THREE.Float32BufferAttribute(ribbonUvs, 2));
  ribbonGeo.setIndex(ribbonIndices);
  ribbonGeo.computeVertexNormals();

  const ribbonMat = new THREE.MeshPhysicalMaterial({
    color: 0x95c623,
    roughness: 0.42,
    metalness: 0.04,
    sheen: 0.8,
    sheenRoughness: 0.35,
    sheenColor: new THREE.Color(0xcff066),
    side: THREE.DoubleSide,
  });

  const ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
  ribbonMesh.castShadow = true;
  ribbonMesh.receiveShadow = true;
  spineGroup.add(ribbonMesh);

  return {
    spineGroup,
    spinePivot,
    spineBaseThickness,
    leftBlock,
    rightBlock,
    ribbonMesh,
    blockBaseHeight,
  };
}

/**
 * Adds brushed brass corner protectors to a hardcover board mesh group.
 */
export function createBrassCornerGuards(coverW: number, coverH: number, thickness: number): THREE.Group {
  const group = new THREE.Group();
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd4ad5a,
    metalness: 0.86,
    roughness: 0.24,
  });

  const size = 0.22;
  const cornerShape = new THREE.Shape();
  cornerShape.moveTo(0, 0);
  cornerShape.lineTo(size, 0);
  cornerShape.lineTo(0, size);
  cornerShape.closePath();

  const cornerGeo = new THREE.ExtrudeGeometry(cornerShape, {
    depth: thickness + 0.012,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 2,
  });
  // Lay flat in XZ plane
  cornerGeo.rotateX(Math.PI / 2);

  // Outer-top corner (u = 1, z = -coverH/2)
  const topCorner = new THREE.Mesh(cornerGeo, brassMat);
  topCorner.position.set(coverW + 0.004, (thickness + 0.012) * 0.5, -coverH * 0.5 - 0.004);
  topCorner.rotation.y = -Math.PI / 2;
  group.add(topCorner);

  // Outer-bottom corner (u = 1, z = +coverH/2)
  const bottomCorner = new THREE.Mesh(cornerGeo, brassMat);
  bottomCorner.position.set(coverW + 0.004, (thickness + 0.012) * 0.5, coverH * 0.5 + 0.004);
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
